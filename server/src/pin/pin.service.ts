import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { ApiKeyService } from 'src/apikey/apikey.service';
import { PlanService } from 'src/billing/plan.service';
import { NotificationService } from 'src/notification/notification.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import {
  AI_QUEUED_SWEEP_DELAY_MS,
  AiStatus,
  ANONYMOUS_AUTHOR_NAME,
  PinStatus,
} from 'src/shared/constants/pin.constants';
import { AccessService, type ProjectAccess } from 'src/shared/service/access.service';
import { AiSweepScheduler } from 'src/shared/service/ai-sweep-scheduler.service';
import { keyToPublicUrl, ownedFeedbackImageKeys } from 'src/storage/object-url';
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
import { PinRepository, type PinCommentWithAuthor, type PinWithComments } from './pin.repo';

interface ResolvedMentions {
  mentions: MentionType[];
  mentionedUserIds: string[];
  isAgentTagged: boolean;
}

interface PinWithAccess {
  pin: PinWithComments;
  access: ProjectAccess;
  isAuthor: boolean;
}

const PIN_ACCESS_ERRORS = { notFound: PinProjectNotFoundException, forbidden: PinForbiddenException };

const VALID_TRANSITIONS: Record<PinStatus, readonly PinStatus[]> = {
  OPEN: [PinStatus.IN_PROGRESS, PinStatus.APPLIED, PinStatus.VERIFIED],
  IN_PROGRESS: [PinStatus.APPLIED, PinStatus.VERIFIED],
  APPLIED: [PinStatus.VERIFIED, PinStatus.REOPENED],
  VERIFIED: [PinStatus.REOPENED],
  REOPENED: [PinStatus.IN_PROGRESS, PinStatus.APPLIED, PinStatus.VERIFIED],
};

const MANUAL_AI_STATUSES: ReadonlySet<AiStatus> = new Set([AiStatus.QUEUED, AiStatus.FAILED]);

const CLARITY_BASE_SCORE = 30;
const CLARITY_LENGTH_SCORE_CAP = 70;
const CLARITY_ANCHOR_TEXT_BONUS = 15;
const CLARITY_LONG_TEXT_BONUS = 15;
const CLARITY_LONG_TEXT_THRESHOLD = 80;
const CLARITY_MAX_SCORE = 100;

const calculateClarityScore = (text: string, anchor: PinAnchorType): number => {
  const textLength = text.trim().length;
  const lengthScore = Math.min(CLARITY_LENGTH_SCORE_CAP, CLARITY_BASE_SCORE + textLength);
  const anchorTextBonus = anchor.elementText ? CLARITY_ANCHOR_TEXT_BONUS : 0;
  const longTextBonus = textLength > CLARITY_LONG_TEXT_THRESHOLD ? CLARITY_LONG_TEXT_BONUS : 0;
  return Math.min(CLARITY_MAX_SCORE, lengthScore + anchorTextBonus + longTextBonus);
};

const dedupeMentions = (mentions: MentionType[]): MentionType[] => {
  const seenKeys = new Set<string>();
  return mentions.filter((mention) => {
    const key = `${mention.type}:${mention.id}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });
};

@Injectable()
export class PinService {
  private readonly logger = new Logger(PinService.name);

  constructor(
    private readonly pinRepository: PinRepository,
    private readonly accessService: AccessService,
    private readonly realtime: RealtimeGateway,
    private readonly notificationService: NotificationService,
    private readonly apiKeyService: ApiKeyService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
    private readonly storageService: StorageService,
    private readonly aiSweepScheduler: AiSweepScheduler,
  ) {}

  private async cleanupStoredImages(
    records: { imageUrl: string | null; authorId: string | null }[],
  ): Promise<void> {
    const keys = records.flatMap((record) => ownedFeedbackImageKeys(record.imageUrl, record.authorId));
    await Promise.all(
      keys.map((key) =>
        this.storageService.deleteByPublicUrl(keyToPublicUrl(key)!).catch((error) => {
          this.logger.debug(`Failed to delete stored object ${key}: ${String(error)}`);
        }),
      ),
    );
  }

  private async resolveMentions(
    projectId: string,
    access: ProjectAccess,
    requestedMentions: MentionType[] | undefined,
  ): Promise<ResolvedMentions> {
    if (!requestedMentions?.length) return { mentions: [], mentionedUserIds: [], isAgentTagged: false };

    const uniqueMentions = dedupeMentions(requestedMentions);
    const userMentions = uniqueMentions.filter((mention) => mention.type === 'user');
    const agentMentions = uniqueMentions.filter((mention) => mention.type === 'agent');

    let validUserIds: string[] = [];
    if (userMentions.length) {
      const memberIds = await this.accessService.listMemberUserIds(projectId);
      validUserIds = userMentions.map((mention) => mention.id).filter((id) => memberIds.has(id));
    }

    let validAgentIds = new Set<string>();
    if (agentMentions.length) {
      if (!this.accessService.canEdit(access)) throw PinAgentTagForbiddenException;
      await this.planService.assertCanUseAiFix(projectId);
      validAgentIds = await this.apiKeyService.agentIdSetForProject(projectId, access.ownerId);
    }

    const mentions = uniqueMentions.filter((mention) =>
      mention.type === 'user' ? validUserIds.includes(mention.id) : validAgentIds.has(mention.id),
    );
    const isAgentTagged = mentions.some((mention) => mention.type === 'agent');
    return { mentions, mentionedUserIds: validUserIds, isAgentTagged };
  }

  private async loadPinWithAccess(pinId: string, userId: string): Promise<PinWithAccess> {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    const access = await this.accessService.resolve(pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;
    return { pin, access, isAuthor: pin.authorId != null && pin.authorId === userId };
  }

  private assertAuthorOrOwner(isAuthor: boolean, access: ProjectAccess): void {
    if (!isAuthor && !this.accessService.isOwner(access)) throw PinForbiddenException;
  }

  private canSetStatus(
    status: PinStatus,
    pin: PinWithComments,
    access: ProjectAccess,
    isAuthor: boolean,
  ): boolean {
    if (status === PinStatus.VERIFIED) {
      return isAuthor || (pin.authorId == null && this.accessService.isOwner(access));
    }
    if (status === PinStatus.REOPENED) return isAuthor || this.accessService.isOwner(access);
    return this.accessService.canEdit(access);
  }

  async listByProject(projectId: string, userId?: string) {
    await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (access) => this.accessService.canView(access),
      PIN_ACCESS_ERRORS,
    );
    const pins = await this.pinRepository.findManyByProject(projectId);
    return { data: pins };
  }

  async create(projectId: string, body: CreatePinBodyType, userId: string) {
    const access = await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (projectAccess) => this.accessService.canComment(projectAccess),
      PIN_ACCESS_ERRORS,
    );

    if (body.versionId && !(await this.pinRepository.versionBelongsToProject(body.versionId, projectId))) {
      throw PinInvalidReferenceException;
    }

    const resolvedMentions = await this.resolveMentions(projectId, access, body.mentions);

    const pin = await this.pinRepository.create({
      projectId,
      text: body.text,
      anchor: body.anchor,
      url: body.url,
      tag: body.tag,
      versionId: body.versionId,
      authorId: body.anonymous ? null : userId,
      authorName: body.anonymous ? ANONYMOUS_AUTHOR_NAME : null,
      clarityScore: calculateClarityScore(body.text, body.anchor),
      imageUrl: body.imageUrl ?? null,
      autoFix: body.autoFix ?? null,
      mentions: resolvedMentions.mentions.length ? resolvedMentions.mentions : null,
      ...(resolvedMentions.isAgentTagged
        ? { autoFix: true, aiStatus: AiStatus.QUEUED, aiStatusAt: new Date(), aiRequestedById: userId }
        : {}),
    });
    if (resolvedMentions.isAgentTagged) await this.aiSweepScheduler.scheduleSweep(AI_QUEUED_SWEEP_DELAY_MS);
    await this.realtime.emitPinCreated(projectId, pin);
    await this.notificationService.dispatchPinCreated(pin, userId, resolvedMentions.mentionedUserIds);
    await this.notificationService.dispatchMentioned(pin, pin, resolvedMentions.mentionedUserIds, userId);
    await this.activityService.log(userId, 'pin.create', {
      targetType: 'pin',
      targetId: pin.id,
      metadata: { projectId },
    });
    return pin;
  }

  async updateStatus(pinId: string, status: PinStatus, userId: string) {
    const { pin, access, isAuthor } = await this.loadPinWithAccess(pinId, userId);
    if (!VALID_TRANSITIONS[pin.status].includes(status)) throw PinInvalidTransitionException;
    if (!this.canSetStatus(status, pin, access, isAuthor)) throw PinForbiddenException;

    const updated = await this.pinRepository.updateStatus(pinId, status);
    await this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async setAiStatus(pinId: string, userId: string, body: UpdatePinAiStatusBodyType) {
    const { pin, access, isAuthor } = await this.loadPinWithAccess(pinId, userId);
    if (!isAuthor && !this.accessService.canEdit(access)) throw PinForbiddenException;
    if (!MANUAL_AI_STATUSES.has(body.status)) throw PinAiStatusForbiddenException;
    if (body.status === AiStatus.QUEUED) await this.planService.assertCanUseAiFix(pin.projectId);

    const updated = await this.pinRepository.setAiStatus(pinId, body.status, body.note ?? null);
    if (body.status === AiStatus.QUEUED) await this.aiSweepScheduler.scheduleSweep(AI_QUEUED_SWEEP_DELAY_MS);
    await this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async updateText(pinId: string, text: string, userId: string) {
    const { access, isAuthor } = await this.loadPinWithAccess(pinId, userId);
    this.assertAuthorOrOwner(isAuthor, access);

    const updated = await this.pinRepository.updateText(pinId, text);
    await this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async setTags(pinId: string, tags: string[], userId: string) {
    const { access, isAuthor } = await this.loadPinWithAccess(pinId, userId);
    this.assertAuthorOrOwner(isAuthor, access);

    const uniqueTags = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
    const updated = await this.pinRepository.setIntentTags(pinId, uniqueTags);
    await this.realtime.emitPinStatus(updated.projectId, updated);
    return updated;
  }

  async delete(pinId: string, userId: string) {
    const { pin, access } = await this.loadPinWithAccess(pinId, userId);
    if (!this.accessService.isOwner(access)) throw PinForbiddenException;

    await this.pinRepository.delete(pinId);
    await this.cleanupStoredImages([
      pin,
      { imageUrl: pin.snapshotUrl, authorId: pin.authorId },
      ...pin.comments,
    ]);
    await this.realtime.emitPinDeleted(pin.projectId, pinId);
    return { message: 'Pin deleted' };
  }

  async addComment(pinId: string, body: CreateCommentBodyType, userId: string) {
    const { pin, access } = await this.loadPinWithAccess(pinId, userId);
    if (!this.accessService.canComment(access)) throw PinForbiddenException;

    if (
      body.parentCommentId &&
      !(await this.pinRepository.commentBelongsToPin(body.parentCommentId, pinId))
    ) {
      throw PinInvalidReferenceException;
    }

    const resolvedMentions = await this.resolveMentions(pin.projectId, access, body.mentions);

    const { comment, updatedPin } = await this.pinRepository.runInTransaction(async (tx) => {
      const createdComment = await this.pinRepository.createComment(
        {
          pinId,
          text: body.text,
          parentCommentId: body.parentCommentId,
          authorId: body.anonymous ? null : userId,
          authorName: body.anonymous ? ANONYMOUS_AUTHOR_NAME : null,
          imageUrl: body.imageUrl ?? null,
          mentions: resolvedMentions.mentions.length ? resolvedMentions.mentions : null,
        },
        tx,
      );
      const pinAfterComment = await this.applyCommentEffectOnPin(
        pin,
        resolvedMentions.isAgentTagged,
        userId,
        tx,
      );
      return { comment: createdComment, updatedPin: pinAfterComment };
    });

    if (updatedPin?.aiStatus === AiStatus.QUEUED) {
      await this.aiSweepScheduler.scheduleSweep(AI_QUEUED_SWEEP_DELAY_MS);
    }
    await this.announceComment(pin, comment, updatedPin, resolvedMentions.mentionedUserIds, userId);
    return comment;
  }

  private async applyCommentEffectOnPin(
    pin: PinWithComments,
    isAgentTagged: boolean,
    userId: string,
    tx: Prisma.TransactionClient,
  ): Promise<PinWithComments | null> {
    const isAppliedOrVerified = pin.status === PinStatus.APPLIED || pin.status === PinStatus.VERIFIED;

    if (isAgentTagged) {
      const queuedPin = await this.pinRepository.queueForAgent(pin.id, userId, tx);
      if (!isAppliedOrVerified) return queuedPin;
      return this.pinRepository.updateStatus(pin.id, PinStatus.REOPENED, tx);
    }
    if (pin.aiStatus === AiStatus.NEEDS_INFO && !isAppliedOrVerified) {
      return this.pinRepository.requeueAfterReply(pin.id, tx);
    }
    if (isAppliedOrVerified) return this.pinRepository.updateStatus(pin.id, PinStatus.REOPENED, tx);
    return null;
  }

  private async announceComment(
    pin: PinWithComments,
    comment: PinCommentWithAuthor,
    updatedPin: PinWithComments | null,
    mentionedUserIds: string[],
    userId: string,
  ): Promise<void> {
    await this.realtime.emitCommentCreated(pin.projectId, comment);
    if (updatedPin) await this.realtime.emitPinStatus(updatedPin.projectId, updatedPin);
    await this.notificationService.dispatchCommentCreated(pin, comment, userId, mentionedUserIds);
    await this.notificationService.dispatchMentioned(pin, comment, mentionedUserIds, userId);
    await this.activityService.log(userId, 'comment.create', {
      targetType: 'pin',
      targetId: pin.id,
      metadata: { projectId: pin.projectId, commentId: comment.id },
    });
  }

  private async getCommentForWrite(commentId: string, userId: string) {
    const comment = await this.pinRepository.findCommentById(commentId);
    if (!comment) throw PinNotFoundException;
    const access = await this.accessService.resolve(comment.pin.projectId, userId);
    if (!access) throw PinProjectNotFoundException;
    this.assertAuthorOrOwner(comment.authorId != null && comment.authorId === userId, access);
    return comment;
  }

  async updateComment(commentId: string, text: string, userId: string) {
    await this.getCommentForWrite(commentId, userId);
    return this.pinRepository.updateComment(commentId, text);
  }

  async deleteComment(commentId: string, userId: string) {
    const comment = await this.getCommentForWrite(commentId, userId);
    await this.pinRepository.deleteComment(commentId);
    await this.cleanupStoredImages([comment]);
    return { message: 'Comment deleted' };
  }
}
