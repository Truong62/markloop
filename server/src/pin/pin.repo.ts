import { Injectable } from '@nestjs/common';
import type { PinComment, Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { AGENT_AUTHOR_NAME, AiStatus, PinCommentKind, PinStatus } from 'src/shared/constants/pin.constants';
import { userBasicSelect } from 'src/shared/repository/select';
import { keyToPublicUrl } from 'src/storage/object-url';
import type { MentionType, PinAnchorType } from './pin.model';

const authorSelect = { select: userBasicSelect };

const pinInclude = {
  author: authorSelect,
  comments: {
    include: { author: authorSelect },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.PinInclude;

export type PinWithComments = Prisma.PinGetPayload<{ include: typeof pinInclude }>;
export type PinCommentWithAuthor = PinWithComments['comments'][number];
type PinCommentWithProjectId = Prisma.PinCommentGetPayload<{
  include: { pin: { select: { projectId: true } } };
}>;

// Slim variant for MCP triage/prompt paths: drops the base64 data-URL imageUrl payloads (pin + comments, up
// to ~8KB each) that those paths never render — toPinView/prompt building only use snapshotUrl + text.
const slimPinInclude = {
  author: authorSelect,
  comments: {
    omit: { imageUrl: true },
    include: { author: authorSelect },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.PinInclude;

export type SlimPinWithComments = Prisma.PinGetPayload<{
  omit: { imageUrl: true };
  include: typeof slimPinInclude;
}>;

export type PinStatusFilter = 'open' | 'resolved' | 'all';

const STATUS_FILTER_WHERE: Record<PinStatusFilter, Prisma.PinWhereInput> = {
  open: { status: { not: PinStatus.VERIFIED } },
  resolved: { status: PinStatus.VERIFIED },
  all: {},
};

const humanCommentWhere = {
  kind: PinCommentKind.COMMENT,
  OR: [{ authorName: null }, { authorName: { not: AGENT_AUTHOR_NAME } }],
} satisfies Prisma.PinCommentWhereInput;

type PinWatchAggregate = {
  latestPinCreatedAt: Date | null;
  latestPinUpdatedAt: Date | null;
  latestHumanCommentAt: Date | null;
  queuedCount: number;
};

type PinWatchActivity = {
  id: string;
  createdAt: Date;
  autoFix: boolean | null;
  aiStatus: AiStatus | null;
  comments: { createdAt: Date }[];
};

type CreatePinData = {
  projectId: string;
  text: string;
  anchor: PinAnchorType;
  url?: string;
  tag?: string;
  versionId?: string;
  authorId?: string | null;
  authorName?: string | null;
  clarityScore?: number | null;
  imageUrl?: string | null;
  autoFix?: boolean | null;
  mentions?: MentionType[] | null;
  aiStatus?: AiStatus;
  aiStatusAt?: Date;
  aiRequestedById?: string;
};

type CreateCommentData = {
  pinId: string;
  text: string;
  parentCommentId?: string;
  authorId?: string | null;
  authorName?: string | null;
  imageUrl?: string | null;
  kind?: string;
  versionLabel?: string | null;
  mentions?: MentionType[] | null;
};

const resolveAuthor = <T extends { avatar: string | null } | null>(author: T): T =>
  author ? { ...author, avatar: keyToPublicUrl(author.avatar) } : author;

const resolveComment = (comment: PinCommentWithAuthor): PinCommentWithAuthor => ({
  ...comment,
  imageUrl: keyToPublicUrl(comment.imageUrl),
  author: resolveAuthor(comment.author),
});

const resolvePin = (pin: PinWithComments): PinWithComments => ({
  ...pin,
  imageUrl: keyToPublicUrl(pin.imageUrl),
  author: resolveAuthor(pin.author),
  comments: pin.comments.map(resolveComment),
});

const resolveSlimPin = (pin: SlimPinWithComments): SlimPinWithComments => ({
  ...pin,
  author: resolveAuthor(pin.author),
  comments: pin.comments.map((comment) => ({ ...comment, author: resolveAuthor(comment.author) })),
});

@Injectable()
export class PinRepository {
  constructor(private readonly prismaService: PrismaService) {}

  runInTransaction<Result>(work: (tx: Prisma.TransactionClient) => Promise<Result>): Promise<Result> {
    return this.prismaService.$transaction(work);
  }

  private updatePin(
    id: string,
    data: Prisma.PinUpdateInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PinWithComments> {
    return (tx ?? this.prismaService).pin
      .update({ where: { id }, data, include: pinInclude })
      .then(resolvePin);
  }

  findManyByProject(projectId: string): Promise<PinWithComments[]> {
    return this.prismaService.pin
      .findMany({
        where: { projectId },
        include: pinInclude,
        orderBy: { createdAt: 'asc' },
      })
      .then((pins) => pins.map(resolvePin));
  }

  // MCP triage/prompt loads: same shape minus the base64 imageUrl payloads, with the status filter and
  // pagination pushed into SQL so list_feedback never loads the whole pin table for one page.
  findManyByProjectSlim(
    projectId: string,
    options: { statusFilter?: PinStatusFilter; skip?: number; take?: number } = {},
    tx?: Prisma.TransactionClient,
  ): Promise<SlimPinWithComments[]> {
    return (tx ?? this.prismaService).pin
      .findMany({
        where: { projectId, ...STATUS_FILTER_WHERE[options.statusFilter ?? 'all'] },
        omit: { imageUrl: true },
        include: slimPinInclude,
        orderBy: { createdAt: 'asc' },
        skip: options.skip,
        take: options.take,
      })
      .then((pins) => pins.map(resolveSlimPin));
  }

  countByProject(projectId: string, statusFilter: PinStatusFilter = 'all'): Promise<number> {
    return this.prismaService.pin.count({
      where: { projectId, ...STATUS_FILTER_WHERE[statusFilter] },
    });
  }

  async findWatchAggregate(projectId: string): Promise<PinWatchAggregate> {
    const [pinAggregate, commentAggregate, queuedCount] = await Promise.all([
      this.prismaService.pin.aggregate({
        where: { projectId },
        _max: { createdAt: true, updatedAt: true },
      }),
      this.prismaService.pinComment.aggregate({
        where: { pin: { projectId }, ...humanCommentWhere },
        _max: { createdAt: true },
      }),
      this.prismaService.pin.count({ where: { projectId, aiStatus: AiStatus.QUEUED } }),
    ]);
    return {
      latestPinCreatedAt: pinAggregate._max.createdAt,
      latestPinUpdatedAt: pinAggregate._max.updatedAt,
      latestHumanCommentAt: commentAggregate._max.createdAt,
      queuedCount,
    };
  }

  findById(id: string): Promise<PinWithComments | null> {
    return this.prismaService.pin
      .findUnique({ where: { id }, include: pinInclude })
      .then((pin) => (pin ? resolvePin(pin) : pin));
  }

  findWatchActivity(projectId: string): Promise<PinWatchActivity[]> {
    return this.prismaService.pin.findMany({
      where: { projectId },
      select: {
        id: true,
        createdAt: true,
        autoFix: true,
        aiStatus: true,
        comments: { where: humanCommentWhere, select: { createdAt: true } },
      },
    });
  }

  async findStaleAiPinIds(statuses: AiStatus[], staleBefore: Date): Promise<string[]> {
    const stalePins = await this.prismaService.pin.findMany({
      where: { aiStatus: { in: statuses }, aiStatusAt: { lt: staleBefore } },
      select: { id: true },
    });
    return stalePins.map((pin) => pin.id);
  }

  create(data: CreatePinData): Promise<PinWithComments> {
    return this.prismaService.pin
      .create({
        data: {
          projectId: data.projectId,
          text: data.text,
          anchor: data.anchor,
          url: data.url,
          tag: data.tag,
          versionId: data.versionId,
          authorId: data.authorId ?? null,
          authorName: data.authorName ?? null,
          clarityScore: data.clarityScore ?? null,
          imageUrl: data.imageUrl ?? null,
          autoFix: data.autoFix ?? null,
          mentions: data.mentions ?? undefined,
          aiStatus: data.aiStatus,
          aiStatusAt: data.aiStatusAt,
          aiRequestedById: data.aiRequestedById,
        },
        include: pinInclude,
      })
      .then(resolvePin);
  }

  queueForAgent(id: string, requestedById: string, tx?: Prisma.TransactionClient): Promise<PinWithComments> {
    return this.updatePin(
      id,
      {
        autoFix: true,
        aiStatus: AiStatus.QUEUED,
        aiStatusAt: new Date(),
        aiAttempts: 0,
        aiRequestedById: requestedById,
      },
      tx,
    );
  }

  requeueAfterReply(id: string, tx?: Prisma.TransactionClient): Promise<PinWithComments> {
    return this.updatePin(
      id,
      { aiStatus: AiStatus.QUEUED, aiStatusNote: null, aiStatusAt: new Date(), aiAttempts: 0 },
      tx,
    );
  }

  // Re-reading a WORKING pin (explicit get_prompt pinIds) counts as agent activity: bump aiStatusAt so the
  // ask_clarification race guard ("reviewer commented after pickup") clears once the agent has re-read the
  // thread, and the WORKING watchdog deadline extends while the agent is demonstrably active.
  touchWorkingPickup(ids: string[]): Promise<{ count: number }> {
    if (!ids.length) return Promise.resolve({ count: 0 });
    return this.prismaService.pin.updateMany({
      where: { id: { in: ids }, aiStatus: AiStatus.WORKING },
      data: { aiStatusAt: new Date() },
    });
  }

  // Mark-applied flip in ONE UPDATE (status + AI indicator together) with a slim payload — the mark-applied
  // batch re-fetches the full comment trees once via findManyByIds for its realtime emits.
  markApplied(id: string, tx?: Prisma.TransactionClient): Promise<{ id: string }> {
    return (tx ?? this.prismaService).pin.update({
      where: { id },
      data: {
        status: PinStatus.APPLIED,
        aiStatus: AiStatus.APPLIED,
        aiStatusNote: null,
        aiStatusAt: new Date(),
      },
      select: { id: true },
    });
  }

  findManyByIds(ids: string[], tx?: Prisma.TransactionClient): Promise<PinWithComments[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return (tx ?? this.prismaService).pin
      .findMany({ where: { id: { in: ids } }, include: pinInclude })
      .then((pins) => pins.map(resolvePin));
  }

  updateStatus(id: string, status: PinStatus, tx?: Prisma.TransactionClient): Promise<PinWithComments> {
    return this.updatePin(id, { status }, tx);
  }

  setAiStatus(
    id: string,
    aiStatus: AiStatus,
    note?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<PinWithComments> {
    return this.updatePin(id, { aiStatus, aiStatusNote: note ?? null, aiStatusAt: new Date() }, tx);
  }

  // Begin one AI-fix attempt on a pin: bump aiAttempts and flip → WORKING. If the pin has already used up
  // maxAttempts, flip → FAILED with `exhaustedNote` instead and report exhausted:true so the caller drops it
  // from the eligible set.
  //
  // Concurrency-safe: the increment is a SINGLE conditional UPDATE (`WHERE aiAttempts < max AND aiStatus IN
  // (NULL, QUEUED)`). Postgres row-locks the pin, so of N concurrent pickups exactly one satisfies the
  // predicate and claims the pin — a second agent racing for the same pin sees claimed:false and must skip it
  // (never flip it FAILED: the winner is legitimately WORKING on it). Only NULL/QUEUED are claimable — those
  // are the only states get_prompt/watch_feedback legitimately pick up. count===0 with the attempt budget
  // spent means the cap is reached → auto-FAIL (conditional too, so it can't clobber a WORKING pin).
  async beginAiAttempt(
    id: string,
    maxAttempts: number,
    exhaustedNote: string,
  ): Promise<{ pin: PinWithComments | null; exhausted: boolean; claimed: boolean }> {
    const { count } = await this.prismaService.pin.updateMany({
      where: {
        id,
        aiAttempts: { lt: maxAttempts },
        OR: [{ aiStatus: null }, { aiStatus: AiStatus.QUEUED }],
      },
      data: { aiAttempts: { increment: 1 }, aiStatus: AiStatus.WORKING, aiStatusAt: new Date() },
    });
    if (count > 0) {
      const pin = await this.findById(id);
      if (pin) return { pin, exhausted: false, claimed: true };
      return { pin: null, exhausted: false, claimed: false };
    }
    const current = await this.findById(id);
    if (!current) return { pin: null, exhausted: false, claimed: false };
    // Budget still available, or another agent holds the pin (WORKING) → lost the claim race. Skip gracefully.
    if (current.aiAttempts < maxAttempts || current.aiStatus === AiStatus.WORKING) {
      return { pin: current, exhausted: false, claimed: false };
    }
    // Exhausted → FAILED for human review, but never overwrite a pin another agent is actively WORKING on.
    await this.prismaService.pin.updateMany({
      where: { id, NOT: { aiStatus: AiStatus.WORKING } },
      data: { aiStatus: AiStatus.FAILED, aiStatusNote: exhaustedNote, aiStatusAt: new Date() },
    });
    const failed = await this.findById(id);
    return { pin: failed ?? current, exhausted: true, claimed: false };
  }

  updateText(id: string, text: string): Promise<PinWithComments> {
    return this.updatePin(id, { text });
  }

  setIntentTags(id: string, tags: string[]): Promise<PinWithComments> {
    return this.updatePin(id, { intentTags: tags });
  }

  delete(id: string): Promise<{ id: string }> {
    return this.prismaService.pin.delete({ where: { id }, select: { id: true } });
  }

  createComment(data: CreateCommentData, tx?: Prisma.TransactionClient): Promise<PinCommentWithAuthor> {
    return (tx ?? this.prismaService).pinComment
      .create({
        data: {
          pinId: data.pinId,
          text: data.text,
          parentCommentId: data.parentCommentId,
          authorId: data.authorId ?? null,
          authorName: data.authorName ?? null,
          imageUrl: data.imageUrl ?? null,
          kind: data.kind ?? PinCommentKind.COMMENT,
          versionLabel: data.versionLabel ?? null,
          mentions: data.mentions ?? undefined,
        },
        include: { author: authorSelect },
      })
      .then(resolveComment);
  }

  findCommentById(id: string): Promise<PinCommentWithProjectId | null> {
    return this.prismaService.pinComment.findUnique({
      where: { id },
      include: { pin: { select: { projectId: true } } },
    });
  }

  async versionBelongsToProject(versionId: string, projectId: string): Promise<boolean> {
    const version = await this.prismaService.version.findUnique({
      where: { id: versionId },
      select: { projectId: true },
    });
    return version?.projectId === projectId;
  }

  async commentBelongsToPin(commentId: string, pinId: string): Promise<boolean> {
    const comment = await this.prismaService.pinComment.findUnique({
      where: { id: commentId },
      select: { pinId: true },
    });
    return comment?.pinId === pinId;
  }

  updateComment(id: string, text: string): Promise<PinCommentWithAuthor> {
    return this.prismaService.pinComment
      .update({
        where: { id },
        data: { text },
        include: { author: authorSelect },
      })
      .then(resolveComment);
  }

  deleteComment(id: string): Promise<PinComment> {
    return this.prismaService.pinComment.delete({ where: { id } });
  }
}
