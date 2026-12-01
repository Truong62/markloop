import { Injectable } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import { ApiKeyService } from 'src/apikey/apikey.service';
import { PlanService } from 'src/billing/plan.service';
import { NotificationService } from 'src/notification/notification.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { AiStatus, PinStatus } from 'src/shared/constants/pin.constants';
import { AccessService, type ProjectAccess } from 'src/shared/service/access.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import { StorageService } from 'src/storage/storage.service';
import {
  PinAgentTagForbiddenException,
  PinAiStatusForbiddenException,
  PinForbiddenException,
  PinInvalidReferenceException,
  PinInvalidTransitionException,
  PinNotFoundException,
  PinProjectNotFoundException,
} from './pin.error';
import type {
  CreateCommentBodyType,
  CreatePinBodyType,
  MentionType,
  PinAnchorType,
  UpdatePinAiStatusBodyType,
} from './pin.model';
import { PinRepository, type PinWithComments } from './pin.repo';

interface ResolvedMentions {
  mentions: MentionType[];
  mentionedUserIds: string[];
  agentTagged: boolean;
}

const PIN_ERR = { notFound: PinProjectNotFoundException, forbidden: PinForbiddenException };

const VALID_TRANSITIONS: Record<PinStatus, readonly PinStatus[]> = {
  OPEN: [PinStatus.IN_PROGRESS, PinStatus.APPLIED, PinStatus.VERIFIED],
  IN_PROGRESS: [PinStatus.APPLIED, PinStatus.VERIFIED],
  APPLIED: [PinStatus.VERIFIED, PinStatus.REOPENED],
  VERIFIED: [PinStatus.REOPENED],
  REOPENED: [PinStatus.IN_PROGRESS, PinStatus.APPLIED, PinStatus.VERIFIED],
};

@Injectable()
export class PinService {
  constructor(
    private readonly pinRepository: PinRepository,
    private readonly accessService: AccessService,
    private readonly realtime: RealtimeGateway,
    private readonly notificationService: NotificationService,
    private readonly apiKeyService: ApiKeyService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
    private readonly prismaService: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  // Best-effort S3 cleanup after a pin/comment delete — otherwise the objects orphan forever. Values may be
  // raw keys or full URLs; keyToPublicUrl normalizes, and deleteByPublicUrl skips anything not served from
  // our storage (data-URLs, foreign hosts). Failures are swallowed: an orphan object is harmless.
  private cleanupStoredObjects(candidates: (string | null | undefined)[]): void {
    for (const candidate of candidates) {
      const url = keyToPublicUrl(candidate);
      if (!url) continue;
      void this.storageService.deleteByPublicUrl(url).catch(() => undefined);
    }
  }

  // Validate @mention server-side (guard against forged IDs / direct API calls bypassing the UI):
  //  - user mention: keep only IDs that are real project members.
  //  - agent mention: keep only valid keys; tagging an agent requires EDITOR+ and a plan with AI-fix quota left.
  private async resolveMentions(
    projectId: string,
    access: ProjectAccess,
    raw: MentionType[] | undefined,
  ): Promise<ResolvedMentions> {
    if (!raw?.length) return { mentions: [], mentionedUserIds: [], agentTagged: false };

    const seen = new Set<string>();
    const deduped = raw.filter((m) => {
      const key = `${m.type}:${m.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const userMentions = deduped.filter((m) => m.type === 'user');
    const agentMentions = deduped.filter((m) => m.type === 'agent');

    let validUserIds: string[] = [];
    if (userMentions.length) {
      const memberIds = await this.accessService.listMemberUserIds(projectId);
      validUserIds = userMentions.map((m) => m.id).filter((id) => memberIds.has(id));
    }

    let validAgentIds = new Set<string>();
    if (agentMentions.length) {
      if (!this.accessService.canEdit(access)) throw PinAgentTagForbiddenException;
      await this.planService.assertCanUseAiFix(projectId);
      validAgentIds = await this.apiKeyService.agentIdSetForProject(projectId);
    }

    const mentions = deduped.filter((m) =>
      m.type === 'user' ? validUserIds.includes(m.id) : validAgentIds.has(m.id),
    );
    const agentTagged = mentions.some((m) => m.type === 'agent');
    return { mentions, mentionedUserIds: validUserIds, agentTagged };
  }

  private clarityScore(text: string, anchor: PinAnchorType): number {
    let score = Math.min(70, 30 + text.trim().length);
    if (anchor.elementText) score += 15;
    if (text.trim().length > 80) score += 15;
    return Math.min(100, score);
  }

  async listByProject(projectId: string, userId?: string) {
    await this.accessService.resolveOrThrow(projectId, userId, (a) => this.accessService.canView(a), PIN_ERR);
    const pins = await this.pinRepository.findManyByProject(projectId);
    return { data: pins };
  }

  async create(projectId: string, body: CreatePinBodyType, userId: string) {
    const access = await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (a) => this.accessService.canComment(a),
      PIN_ERR,
    );

    if (body.versionId && !(await this.pinRepository.versionBelongsToProject(body.versionId, projectId))) {
      throw PinInvalidReferenceException;
    }

    const resolved = await this.resolveMentions(projectId, access, body.mentions);

    const pin = await this.pinRepository.create({
      projectId,
      text: body.text,
      anchor: body.anchor,
      url: body.url,
      tag: body.tag,
      versionId: body.versionId,
      authorId: body.anonymous ? null : userId,
      authorName: body.anonymous ? 'Ẩn danh' : null,
      clarityScore: this.clarityScore(body.text, body.anchor),
      imageUrl: body.imageUrl ?? null,
      autoFix: body.autoFix ?? null,
      mentions: resolved.mentions.length ? resolved.mentions : null,
      aiRequestedById: resolved.agentTagged ? userId : null,
    });
    this.realtime.emitPinCreated(projectId, pin);
    this.notificationService.dispatchPinCreated(pin, userId, resolved.mentionedUserIds);
    this.notificationService.dispatchMentioned(pin, pin, resolved.mentionedUserIds, userId);
    this.activityService.log(userId, 'pin.create', {
      targetType: 'pin',
      targetId: pin.id,
      metadata: { projectId },
    });
    return pin;
  }

  async updateStatus(pinId: string, status: PinStatus, userId: string) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    const access = await this.accessService.resolve(pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;

    if (!VALID_TRANSITIONS[pin.status].includes(status)) throw PinInvalidTransitionException;

    const isAuthor = pin.authorId != null && pin.authorId === userId;
    let allowed: boolean;
    if (status === PinStatus.VERIFIED) {
      allowed = isAuthor || (pin.authorId == null && this.accessService.isOwner(access));
    } else if (status === PinStatus.REOPENED) {
      allowed = isAuthor || this.accessService.isOwner(access);
    } else {
      allowed = this.accessService.canEdit(access);
    }
    if (!allowed) throw PinForbiddenException;

    const updated = await this.pinRepository.updateStatus(pinId, status);
    this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  // Statuses a human reviewer may set by hand. WORKING/FINISHING/APPLIED are reported by the agent only.
  private static readonly MANUAL_AI_STATUSES: ReadonlySet<AiStatus> = new Set([
    AiStatus.QUEUED,
    AiStatus.FAILED,
  ]);

  async setAiStatus(pinId: string, userId: string, body: UpdatePinAiStatusBodyType) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    const access = await this.accessService.resolve(pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;

    const isAuthor = pin.authorId != null && pin.authorId === userId;
    if (!isAuthor && !this.accessService.canEdit(access)) throw PinForbiddenException;
    if (!PinService.MANUAL_AI_STATUSES.has(body.status)) throw PinAiStatusForbiddenException;

    // "Try again" (manual re-queue) must hit the same plan gate as every other AI-fix entry point — otherwise
    // the user queues a pin their plan can't process and only learns via the watchdog. Upfront 402 instead.
    if (body.status === AiStatus.QUEUED) await this.planService.assertCanUseAiFix(pin.projectId);

    const updated = await this.pinRepository.setAiStatus(pinId, body.status, body.note ?? null);
    this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async updateText(pinId: string, text: string, userId: string) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    const access = await this.accessService.resolve(pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;

    const isAuthor = pin.authorId != null && pin.authorId === userId;
    if (!isAuthor && !this.accessService.isOwner(access)) throw PinForbiddenException;

    const updated = await this.pinRepository.updateText(pinId, text);
    this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async setTags(pinId: string, tags: string[], userId: string) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    const access = await this.accessService.resolve(pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;
    const isAuthor = pin.authorId != null && pin.authorId === userId;
    if (!isAuthor && !this.accessService.isOwner(access)) throw PinForbiddenException;

    const clean = [...new Set(tags.map((s) => s.trim()).filter(Boolean))];
    const updated = await this.pinRepository.setIntentTags(pinId, clean);
    this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async delete(pinId: string, userId?: string) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    await this.accessService.resolveOrThrow(
      pin.projectId,
      userId,
      (a) => this.accessService.isOwner(a),
      PIN_ERR,
    );
    await this.pinRepository.delete(pinId);
    this.cleanupStoredObjects([pin.imageUrl, pin.snapshotUrl, ...pin.comments.map((c) => c.imageUrl)]);
    this.realtime.emitPinDeleted(pin.projectId, pinId);
    return { message: 'Pin deleted' };
  }

  async addComment(pinId: string, body: CreateCommentBodyType, userId: string) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    const access = await this.accessService.resolveOrThrow(
      pin.projectId,
      userId,
      (a) => this.accessService.canComment(a),
      PIN_ERR,
    );

    if (
      body.parentCommentId &&
      !(await this.pinRepository.commentBelongsToPin(body.parentCommentId, pinId))
    ) {
      throw PinInvalidReferenceException;
    }

    const resolved = await this.resolveMentions(pin.projectId, access, body.mentions);

    const wasAppliedOrVerified = pin.status === PinStatus.APPLIED || pin.status === PinStatus.VERIFIED;
    // Comment + the status flip it triggers must land atomically — a comment without its queue/reopen flip
    // (or vice versa) leaves the pin inconsistent. Realtime emits stay AFTER commit.
    const { comment, statusPin } = await this.prismaService.$transaction(async (tx) => {
      const created = await this.pinRepository.createComment(
        {
          pinId,
          text: body.text,
          parentCommentId: body.parentCommentId,
          authorId: body.anonymous ? null : userId,
          authorName: body.anonymous ? 'Ẩn danh' : null,
          imageUrl: body.imageUrl ?? null,
          mentions: resolved.mentions.length ? resolved.mentions : null,
        },
        tx,
      );

      let updatedPin: PinWithComments | null = null;
      // Tagging an agent in a reply re-arms the pin so watch_feedback picks it up again (takes priority over REOPENED).
      if (resolved.agentTagged) {
        updatedPin = await this.pinRepository.queueForAgent(pinId, userId, tx);
        // Tagging the agent on an already-applied/verified pin is a re-open request: without this the pin
        // stays APPLIED/VERIFIED while queued, and markAppliedTx later refuses VERIFIED pins — the agent's
        // work would strand the pin as WORKING with the live HTML already edited.
        if (wasAppliedOrVerified) {
          updatedPin = await this.pinRepository.updateStatus(pinId, PinStatus.REOPENED, tx);
        }
      } else if (pin.aiStatus === AiStatus.NEEDS_INFO && !wasAppliedOrVerified) {
        // The agent had parked this pin via ask_clarification, waiting for the reviewer. This comment (addComment is
        // the human path — the MCP agent writes via pinRepo.createComment, bypassing this) is that answer → re-queue
        // so watch_feedback / the auto-fix loop surface it again with the new context. aiStatusAt resets, so the 15-min
        // watchdog now counts from the answer, not from when the question was asked. requeueAfterReply also resets
        // aiAttempts — the answer is a fresh consent, so it gets a fresh attempt budget (see repo rationale).
        // Guard: only when the pin is NOT already applied/verified. An APPLIED/VERIFIED pin must fall through to the
        // reopen branch below — a signed-off (VERIFIED) pin must never be silently re-queued to an agent, and an
        // APPLIED pin's reply is a reopen, not a resume. (ask_clarification also refuses APPLIED/VERIFIED, so this is
        // a defensive belt-and-suspenders for any legacy/raced pin that already carries NEEDS_INFO.)
        updatedPin = await this.pinRepository.requeueAfterReply(pinId, tx);
      } else if (wasAppliedOrVerified) {
        updatedPin = await this.pinRepository.updateStatus(pinId, PinStatus.REOPENED, tx);
      }
      return { comment: created, statusPin: updatedPin };
    });

    this.realtime.emitCommentCreated(pin.projectId, comment);
    if (statusPin) this.realtime.emitPinStatus(statusPin.projectId, statusPin);
    this.notificationService.dispatchCommentCreated(pin, comment, userId, resolved.mentionedUserIds);
    this.notificationService.dispatchMentioned(pin, comment, resolved.mentionedUserIds, userId);
    this.activityService.log(userId, 'comment.create', {
      targetType: 'pin',
      targetId: pinId,
      metadata: { projectId: pin.projectId, commentId: comment.id },
    });
    return comment;
  }

  private async getCommentForWrite(commentId: string, userId: string) {
    const comment = await this.pinRepository.findCommentById(commentId);
    if (!comment) throw PinNotFoundException;
    const access = await this.accessService.resolve(comment.pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;
    const isAuthor = comment.authorId != null && comment.authorId === userId;
    if (!isAuthor && !this.accessService.isOwner(access)) throw PinForbiddenException;
    return comment;
  }

  async updateComment(commentId: string, text: string, userId: string) {
    await this.getCommentForWrite(commentId, userId);
    return this.pinRepository.updateComment(commentId, text);
  }

  async deleteComment(commentId: string, userId: string) {
    const comment = await this.getCommentForWrite(commentId, userId);
    await this.pinRepository.deleteComment(commentId);
    this.cleanupStoredObjects([comment.imageUrl]);
    return { message: 'Comment deleted' };
  }
}
