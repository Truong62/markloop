import { Injectable } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { AiStatus, PinStatus } from 'src/shared/constants/pin.constants';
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
type PinCommentWithAuthor = PinWithComments['comments'][number];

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

const statusFilterWhere = (filter: PinStatusFilter): Prisma.PinWhereInput =>
  filter === 'resolved'
    ? { status: PinStatus.VERIFIED }
    : filter === 'open'
      ? { status: { not: PinStatus.VERIFIED } }
      : {};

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

  findManyByProject(projectId: string, tx?: Prisma.TransactionClient): Promise<PinWithComments[]> {
    return (tx ?? this.prismaService).pin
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
        where: { projectId, ...statusFilterWhere(options.statusFilter ?? 'all') },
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
      where: { projectId, ...statusFilterWhere(statusFilter) },
    });
  }

  // Cheapest possible watch_feedback probe (runs every 2s per connected agent): three indexed aggregates
  // instead of loading every pin + human-comment row. latestPinUpdatedAt catches new pins AND aiStatus flips
  // (updatedAt bumps on any pin write); latestHumanCommentAt catches new human replies; queuedCount catches
  // "Try again" re-consent, which must surface regardless of the `since` cursor.
  async findWatchAggregate(projectId: string): Promise<{
    latestPinCreatedAt: Date | null;
    latestPinUpdatedAt: Date | null;
    latestHumanCommentAt: Date | null;
    queuedCount: number;
  }> {
    const [pinAggregate, commentAggregate, queuedCount] = await Promise.all([
      this.prismaService.pin.aggregate({
        where: { projectId },
        _max: { createdAt: true, updatedAt: true },
      }),
      this.prismaService.pinComment.aggregate({
        where: {
          pin: { projectId },
          kind: 'comment',
          // Same NULL-safe author filter as findWatchActivity (logged-in users have authorName null).
          OR: [{ authorName: null }, { authorName: { not: 'Markloop Agent' } }],
        },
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

  // Detail step of the watch_feedback long-poll, run only after findWatchAggregate reports a change: select
  // just the fields needed to DECIDE which pins are fresh/eligible (no comment trees, no author URLs).
  // "Human" comments (kind='comment', not agent) are filtered at the DB. Only the actual fresh pins are then
  // loaded fully (findManyByProjectSlim) to build the response.
  findWatchActivity(projectId: string): Promise<
    {
      id: string;
      createdAt: Date;
      autoFix: boolean | null;
      aiStatus: AiStatus | null;
      comments: { createdAt: Date }[];
    }[]
  > {
    return this.prismaService.pin.findMany({
      where: { projectId },
      select: {
        id: true,
        createdAt: true,
        autoFix: true,
        aiStatus: true,
        comments: {
          // Logged-in users have authorName null — `not: 'Markloop Agent'` alone would exclude those NULL
          // rows (SQL NULL semantics), so watch_feedback would never see their replies.
          where: {
            kind: 'comment',
            OR: [{ authorName: null }, { authorName: { not: 'Markloop Agent' } }],
          },
          select: { createdAt: true },
        },
      },
    });
  }

  create(data: {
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
    aiRequestedById?: string | null;
  }): Promise<PinWithComments> {
    const agentTagged = !!data.aiRequestedById;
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
          // Tagging the agent enables auto-fix + enqueues as QUEUED so watch_feedback picks it up immediately.
          ...(agentTagged
            ? {
                autoFix: true,
                aiStatus: AiStatus.QUEUED,
                aiStatusAt: new Date(),
                aiRequestedById: data.aiRequestedById,
              }
            : {}),
        },
        include: pinInclude,
      })
      .then(resolvePin);
  }

  // Enqueue for agent processing (agent tagged in a reply on an existing pin) + record who tagged.
  // This is an EXPLICIT human action ("Try again" / @tag), so it also RESETS aiAttempts → a fresh attempt
  // budget. Without this, a pin that already hit MAX_AI_ATTEMPTS would be re-queued at aiAttempts=3 and get
  // auto-FAILED again on the very next pickup, silently no-op'ing the user's re-consent.
  queueForAgent(id: string, requestedById: string, tx?: Prisma.TransactionClient): Promise<PinWithComments> {
    return (tx ?? this.prismaService).pin
      .update({
        where: { id },
        data: {
          autoFix: true,
          aiStatus: AiStatus.QUEUED,
          aiStatusAt: new Date(),
          aiAttempts: 0,
          aiRequestedById: requestedById,
        },
        include: pinInclude,
      })
      .then(resolvePin);
  }

  // Re-queue a pin parked NEEDS_INFO once the reviewer answers. Same rationale as queueForAgent: the answer
  // is an explicit human action, so it also RESETS aiAttempts — otherwise a pin that burned attempts before
  // asking would hit "Max auto-fix attempts" right after the human replied, no-op'ing their answer.
  requeueAfterReply(id: string, tx?: Prisma.TransactionClient): Promise<PinWithComments> {
    return (tx ?? this.prismaService).pin
      .update({
        where: { id },
        data: { aiStatus: AiStatus.QUEUED, aiStatusNote: null, aiStatusAt: new Date(), aiAttempts: 0 },
        include: pinInclude,
      })
      .then(resolvePin);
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
    return (tx ?? this.prismaService).pin
      .update({
        where: { id },
        data: { status },
        include: pinInclude,
      })
      .then(resolvePin);
  }

  setAiStatus(
    id: string,
    aiStatus: AiStatus,
    note?: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<PinWithComments> {
    return (tx ?? this.prismaService).pin
      .update({
        where: { id },
        data: { aiStatus, aiStatusNote: note ?? null, aiStatusAt: new Date() },
        include: pinInclude,
      })
      .then(resolvePin);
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
    return this.prismaService.pin
      .update({
        where: { id },
        data: { text },
        include: pinInclude,
      })
      .then(resolvePin);
  }

  setIntentTags(id: string, tags: string[]): Promise<PinWithComments> {
    return this.prismaService.pin
      .update({
        where: { id },
        data: { intentTags: tags },
        include: pinInclude,
      })
      .then(resolvePin);
  }

  delete(id: string): Promise<{ id: string }> {
    return this.prismaService.pin.delete({ where: { id }, select: { id: true } });
  }

  createComment(
    data: {
      pinId: string;
      text: string;
      parentCommentId?: string;
      authorId?: string | null;
      authorName?: string | null;
      imageUrl?: string | null;
      kind?: string;
      versionLabel?: string | null;
      mentions?: MentionType[] | null;
    },
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prismaService).pinComment
      .create({
        data: {
          pinId: data.pinId,
          text: data.text,
          parentCommentId: data.parentCommentId,
          authorId: data.authorId ?? null,
          authorName: data.authorName ?? null,
          imageUrl: data.imageUrl ?? null,
          kind: data.kind ?? 'comment',
          versionLabel: data.versionLabel ?? null,
          mentions: data.mentions ?? undefined,
        },
        include: { author: authorSelect },
      })
      .then(resolveComment);
  }

  findCommentById(id: string) {
    return this.prismaService.pinComment.findUnique({
      where: { id },
      include: { pin: { select: { projectId: true } } },
    });
  }

  async versionBelongsToProject(versionId: string, projectId: string): Promise<boolean> {
    const v = await this.prismaService.version.findUnique({
      where: { id: versionId },
      select: { projectId: true },
    });
    return v?.projectId === projectId;
  }

  async commentBelongsToPin(commentId: string, pinId: string): Promise<boolean> {
    const c = await this.prismaService.pinComment.findUnique({
      where: { id: commentId },
      select: { pinId: true },
    });
    return c?.pinId === pinId;
  }

  updateComment(id: string, text: string) {
    return this.prismaService.pinComment
      .update({
        where: { id },
        data: { text },
        include: { author: authorSelect },
      })
      .then(resolveComment);
  }

  deleteComment(id: string) {
    return this.prismaService.pinComment.delete({ where: { id } });
  }
}
