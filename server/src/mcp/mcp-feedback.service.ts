import { Injectable, Logger } from '@nestjs/common';
import type { Project } from 'generated/prisma/client';
import { type BillingContext, PlanService } from 'src/billing/plan.service';
import { NotificationService } from 'src/notification/notification.service';
import {
  PinRepository,
  type PinStatusFilter,
  type PinWithComments,
  type SlimPinWithComments,
} from 'src/pin/pin.repo';
import { PrismaService } from 'src/prisma/prisma.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import {
  AGENT_AUTHOR_NAME,
  AI_QUEUED_SWEEP_DELAY_MS,
  AI_WORKING_SWEEP_DELAY_MS,
  AiStatus,
  PinCommentKind,
  PinStatus,
} from 'src/shared/constants/pin.constants';
import { AiSweepScheduler } from 'src/shared/service/ai-sweep-scheduler.service';
import { resolveProjectBilling } from './mcp-apply.service';
import {
  autoFixEligible,
  readIntentTags,
  toFeedbackListItem,
  toPinView,
  toProjectView,
  toWatchItem,
} from './mcp-pin-view';
import { McpSourceService } from './mcp-source.service';
import { formatErrorMessage, PRICING_PATH } from './mcp-text';
import { asciiScore, buildPrompt, locatePin, suggestTags, TAG_BY_ID } from './prompt/prompt';
import { WATCH_MAX_WAIT_SECONDS, WatchSessionService } from './watch-session.service';

const MAX_AI_ATTEMPTS = 3;
const MAX_ATTEMPTS_NOTE = 'Max auto-fix attempts reached — needs human review';
const LIST_FEEDBACK_DEFAULT_LIMIT = 30;
const PROMPT_PINS_PER_PASS = 12;
const WATCH_DEFAULT_WAIT_SECONDS = 45;
const WATCH_POLL_INTERVAL_MS = 2000;
const MILLISECONDS_PER_SECOND = 1000;

export type AiStatusInput = 'queued' | 'working' | 'finishing' | 'applied' | 'failed';
export type PromptMode = 'interactive' | 'auto';

const AI_STATUS_BY_INPUT: Record<AiStatusInput, AiStatus> = {
  queued: AiStatus.QUEUED,
  working: AiStatus.WORKING,
  finishing: AiStatus.FINISHING,
  applied: AiStatus.APPLIED,
  failed: AiStatus.FAILED,
};

const SWEEP_DELAY_MS_BY_AI_STATUS: Partial<Record<AiStatus, number>> = {
  [AiStatus.QUEUED]: AI_QUEUED_SWEEP_DELAY_MS,
  [AiStatus.WORKING]: AI_WORKING_SWEEP_DELAY_MS,
  [AiStatus.FINISHING]: AI_WORKING_SWEEP_DELAY_MS,
};

interface PromptRequest {
  pinIds?: string[];
  status?: PinStatusFilter;
  limit?: number;
  offset?: number;
  mode?: PromptMode;
}

type PromptBatch =
  | { emptyStatus: PinStatusFilter }
  | { pinIds: string[]; remainingCount: number; hasExplicitPinIds: boolean };

interface PromptNotes {
  explicitPinCount: number;
  remainingCount: number;
  nextOffset: number;
  exhaustedIds: string[];
  lostRaceIds: string[];
  preFailedIds: string[];
}

interface AttemptClaim {
  exhausted: Set<string>;
  lostRace: Set<string>;
  hasClaimedPin: boolean;
}

type WatchAggregate = Awaited<ReturnType<PinRepository['findWatchAggregate']>>;
type WatchItem = ReturnType<typeof toWatchItem>;
type PinViews = ReturnType<typeof toPinView>[];

const matchesPromptStatus = (pin: SlimPinWithComments, statusFilter: PinStatusFilter): boolean => {
  if (statusFilter === 'all') return true;
  if (statusFilter === 'resolved') return pin.status === PinStatus.VERIFIED;
  return (
    pin.status !== PinStatus.VERIFIED &&
    pin.aiStatus !== AiStatus.FAILED &&
    pin.aiStatus !== AiStatus.NEEDS_INFO
  );
};

const selectPromptBatch = (pins: SlimPinWithComments[], request: PromptRequest): PromptBatch => {
  if (request.pinIds?.length) {
    return { pinIds: request.pinIds, remainingCount: 0, hasExplicitPinIds: true };
  }
  const statusFilter = request.status || 'open';
  const eligiblePins = pins.filter((pin) => matchesPromptStatus(pin, statusFilter));
  if (!eligiblePins.length) return { emptyStatus: statusFilter };
  const offset = request.offset || 0;
  const limit = request.limit || PROMPT_PINS_PER_PASS;
  const pinIds = eligiblePins.slice(offset, offset + limit).map((pin) => pin.id);
  return {
    pinIds,
    remainingCount: eligiblePins.length - (offset + pinIds.length),
    hasExplicitPinIds: false,
  };
};

const isClaimableForPrompt = (pin: SlimPinWithComments, hasExplicitPinIds: boolean): boolean =>
  hasExplicitPinIds
    ? pin.aiStatus == null || pin.aiStatus === AiStatus.QUEUED
    : pin.aiStatus === AiStatus.QUEUED;

const collectPinTags = (pins: SlimPinWithComments[]): Record<string, string[]> => {
  const pinTags: Record<string, string[]> = {};
  for (const pin of pins) {
    const tags = readIntentTags(pin);
    if (tags.length) pinTags[pin.id] = tags;
  }
  return pinTags;
};

const buildPromptNotes = (notes: PromptNotes): string => {
  const overLimitNote =
    notes.explicitPinCount > PROMPT_PINS_PER_PASS
      ? `\n\n---\n> ⚠ You selected ${notes.explicitPinCount} pins in one call — RECOMMENDED max is **12 per pass** to protect context and keep edits precise. Split into batches (apply + mark_applied each) for a higher hit rate.`
      : '';
  const continueNote =
    notes.remainingCount > 0
      ? `\n\n---\n> ⚠ NOT DONE — ${notes.remainingCount} more pin(s) beyond this batch (capped at 12 to protect context). You MUST continue: apply + mark_applied this batch, then IMMEDIATELY call \`get_prompt(project, offset=${notes.nextOffset})\` for the next batch. REPEAT until empty. Do NOT report "done" while pins remain unapplied.` +
        `\n> 💡 LARGE QUEUE (context hygiene): if your client supports sub-agents/fresh sessions (Claude Code: Task tool), process EACH batch in a FRESH sub-agent/session — state lives server-side (applied/resolved flags), nothing from previous batches needs remembering; a clean context per batch stays accurate to the end of the queue.`
      : '';
  const attemptLimitNote = notes.exhaustedIds.length
    ? `\n\n---\n> ${notes.exhaustedIds.length} pin(s) hit the ${MAX_AI_ATTEMPTS}-attempt limit → marked FAILED for human review (excluded here): ${notes.exhaustedIds.join(', ')}.`
    : '';
  const lostRaceNote = notes.lostRaceIds.length
    ? `\n\n---\n> ${notes.lostRaceIds.length} pin(s) were just claimed by another agent (now WORKING) — skipped here, do NOT edit them: ${notes.lostRaceIds.join(', ')}.`
    : '';
  const preFailedNote = notes.preFailedIds.length
    ? '\n\n---\n' +
      notes.preFailedIds
        .map((id) => `> pin ${id} exhausted auto-fix attempts — the reviewer must press Try again`)
        .join('\n')
    : '';
  return overLimitNote + continueNote + attemptLimitNote + lostRaceNote + preFailedNote;
};

const findClarificationRefusal = (pin: PinWithComments): string | null => {
  if (pin.status === PinStatus.APPLIED || pin.status === PinStatus.VERIFIED) {
    return `(pin ${pin.id} is already ${pin.status} — a human reply reopens it; don't ask_clarification here.)`;
  }
  if (pin.aiStatus === AiStatus.NEEDS_INFO) {
    const previousQuestion = [...pin.comments]
      .reverse()
      .find((comment) => comment.kind === PinCommentKind.QUESTION);
    return `(pin ${pin.id} is already NEEDS_INFO — waiting on the reviewer, no new question posted. Existing question: ${previousQuestion ? JSON.stringify(previousQuestion.text) : '(none found)'}. Wait for the reply; it will re-queue automatically.)`;
  }
  const pickedUpAt = pin.aiStatusAt;
  const hasHumanReplyAfterPickup =
    pickedUpAt != null &&
    pin.comments.some(
      (comment) =>
        comment.kind === PinCommentKind.COMMENT &&
        comment.authorName !== AGENT_AUTHOR_NAME &&
        comment.createdAt > pickedUpAt,
    );
  if (hasHumanReplyAfterPickup) {
    return `(pin ${pin.id}: the reviewer commented AFTER you fetched this pin — their reply may already answer you. Re-read the thread via get_prompt(pinIds:["${pin.id}"]) before asking.)`;
  }
  return null;
};

const parseSinceTimestamp = (since: string | undefined): number => {
  const parsed = since ? new Date(since).getTime() : NaN;
  return Number.isFinite(parsed) ? parsed : Date.now();
};

const readWatchProbe = (aggregate: WatchAggregate, sinceTimestamp: number) => {
  const latestUpdatedTimestamp = aggregate.latestPinUpdatedAt?.getTime() ?? 0;
  const latestCommentTimestamp = aggregate.latestHumanCommentAt?.getTime() ?? 0;
  return {
    cursor: new Date(
      Math.max(sinceTimestamp, aggregate.latestPinCreatedAt?.getTime() ?? 0, latestCommentTimestamp),
    ).toISOString(),
    mayHaveNew:
      latestUpdatedTimestamp > sinceTimestamp ||
      latestCommentTimestamp > sinceTimestamp ||
      aggregate.queuedCount > 0,
    signature: `${latestUpdatedTimestamp}:${latestCommentTimestamp}:${aggregate.queuedCount}`,
  };
};

const describeNewFeedback = (items: WatchItem[], cursor: string) => ({
  event: 'new_feedback',
  count: items.length,
  cursor,
  items,
  note: `${items.length} feedback mới. Xử lý (trong sub-agent MỚI nếu client có — giữ context session này phẳng): get_prompt(pinIds:[${items.map((item) => `"${item.pin_id}"`).join(',')}], mode:"auto") → sửa source (giữ tag balanced, không force) → 1 call patch_source với applied:[]. SAU ĐÓ gọi watch_feedback(project, since:"${cursor}") để tiếp tục.`,
});

const describeWatchTimeout = (maxWaitMs: number, cursor: string) => ({
  event: 'timeout',
  count: 0,
  cursor,
  note: `Không có feedback mới sau ${Math.round(maxWaitMs / MILLISECONDS_PER_SECOND)}s. Gọi LẠI watch_feedback(project, since:"${cursor}") để chờ tiếp (vòng lặp).`,
});

const sleepUnlessAborted = (durationMs: number, abortSignal: AbortSignal | undefined): Promise<void> =>
  new Promise<void>((resolve) => {
    if (abortSignal?.aborted) return resolve();
    const timer = setTimeout(() => {
      abortSignal?.removeEventListener('abort', stopWaiting);
      resolve();
    }, durationMs);
    const stopWaiting = () => {
      clearTimeout(timer);
      resolve();
    };
    abortSignal?.addEventListener('abort', stopWaiting, { once: true });
  });

@Injectable()
export class McpFeedbackService {
  private readonly logger = new Logger(McpFeedbackService.name);

  constructor(
    private readonly pinRepo: PinRepository,
    private readonly source: McpSourceService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly planService: PlanService,
    private readonly notificationService: NotificationService,
    private readonly watchSessions: WatchSessionService,
    private readonly aiSweepScheduler: AiSweepScheduler,
  ) {}

  async listFeedback(
    project: Project,
    request: { status?: PinStatusFilter; limit?: number; offset?: number },
  ) {
    const statusFilter = request.status || 'all';
    const offset = request.offset || 0;
    const limit = request.limit || LIST_FEEDBACK_DEFAULT_LIMIT;
    const [page, total] = await Promise.all([
      this.pinRepo.findManyByProjectSlim(project.id, { statusFilter, skip: offset, take: limit }),
      this.pinRepo.countByProject(project.id, statusFilter),
    ]);
    const remainingCount = total - (offset + page.length);
    const items = page.map((pin) => toFeedbackListItem(pin, project.allowAutoFix));
    return {
      total,
      returned: items.length,
      offset,
      status: statusFilter,
      allow_auto_fix: project.allowAutoFix,
      items,
      ...(remainingCount > 0
        ? {
            note: `${remainingCount} more pin(s) — call again with offset=${offset + page.length} (or change status). For the apply prompt: get_prompt(pinIds:[...]).`,
          }
        : {}),
    };
  }

  async getPrompt(project: Project, request: PromptRequest): Promise<string> {
    const pins = await this.pinRepo.findManyByProjectSlim(project.id);
    const batch = selectPromptBatch(pins, request);
    if ('emptyStatus' in batch) {
      return `(no pins with status="${batch.emptyStatus}" — try status:"all" or list_feedback.)`;
    }
    const preFailedIds = pins
      .filter((pin) => batch.pinIds.includes(pin.id) && pin.aiStatus === AiStatus.FAILED)
      .map((pin) => pin.id);
    const requestedIds = batch.pinIds.filter((id) => !preFailedIds.includes(id));
    const requestedPins = pins.filter((pin) => requestedIds.includes(pin.id));
    const claim = await this.claimPinsForAttempt(
      project.id,
      requestedPins.filter((pin) => isClaimableForPrompt(pin, batch.hasExplicitPinIds)),
    );
    const selectedIds = requestedIds.filter((id) => !claim.exhausted.has(id) && !claim.lostRace.has(id));
    const hasRefreshedWorkingPin = batch.hasExplicitPinIds && (await this.touchWorkingRereads(requestedPins));
    if (claim.hasClaimedPin || hasRefreshedWorkingPin) {
      await this.aiSweepScheduler.scheduleSweep(AI_WORKING_SWEEP_DELAY_MS);
    }
    const prompt = await this.renderPrompt(project, pins, selectedIds, request.mode);
    const notes = buildPromptNotes({
      explicitPinCount: batch.hasExplicitPinIds ? batch.pinIds.length : 0,
      remainingCount: batch.remainingCount,
      nextOffset: (request.offset || 0) + selectedIds.length,
      exhaustedIds: [...claim.exhausted],
      lostRaceIds: [...claim.lostRace],
      preFailedIds,
    });
    return prompt + notes;
  }

  async scorePrompt(project: Project): Promise<string> {
    const pins = await this.pinRepo.findManyByProjectSlim(project.id);
    return asciiScore(pins.map(toPinView), {}) || '(no pins)';
  }

  async suggestTags(project: Project, pinId: string) {
    const pin = await this.findProjectPin(project, pinId);
    if (!pin) return `(pin_id "${pinId}" không thuộc project này.)`;
    return {
      pin_id: pinId,
      suggested: suggestTags(toPinView(pin)).map((id) => ({
        id,
        label: TAG_BY_ID[id]?.label ?? id,
        group: TAG_BY_ID[id]?.group ?? null,
      })),
      note: 'Gọi set_tags để ghi tag đã chọn vào DB (MCP + dashboard dùng chung).',
    };
  }

  async setIntentTags(project: Project, pinId: string, tags: string[]): Promise<string> {
    const pin = await this.findProjectPin(project, pinId);
    if (!pin) return `(pin_id "${pinId}" không thuộc project này.)`;
    const knownTags = tags.filter((tag) => TAG_BY_ID[tag]);
    const updated = await this.pinRepo.setIntentTags(pinId, knownTags);
    await this.realtime.emitPinStatus(project.id, updated);
    const droppedCount = tags.length - knownTags.length;
    return (
      `✓ Đã ghi ${knownTags.length} tag cho pin ${pinId}: ${knownTags.join(', ') || '(none)'}` +
      (droppedCount > 0 ? ` (bỏ ${droppedCount} tag không hợp lệ)` : '')
    );
  }

  async setAiStatus(
    project: Project,
    pinId: string,
    status: AiStatusInput,
    note: string | undefined,
  ): Promise<string> {
    const pin = await this.findProjectPin(project, pinId);
    if (!pin) return `(pin_id "${pinId}" không thuộc project này.)`;
    const aiStatus = AI_STATUS_BY_INPUT[status];
    const updated = await this.pinRepo.setAiStatus(pinId, aiStatus, note ?? null);
    await this.realtime.emitPinStatus(project.id, updated);
    if (aiStatus === AiStatus.FAILED) {
      await this.notificationService.dispatchAiResult(updated, updated.aiRequestedById, false);
    }
    const sweepDelayMs = SWEEP_DELAY_MS_BY_AI_STATUS[aiStatus];
    if (sweepDelayMs !== undefined) await this.aiSweepScheduler.scheduleSweep(sweepDelayMs);
    return `✓ ai_status="${status}" cho ${pinId} (widget đang hiển thị live).`;
  }

  async askClarification(project: Project, pinId: string, question: string): Promise<string> {
    const pin = await this.findProjectPin(project, pinId);
    if (!pin) return `(pin_id "${pinId}" is not in this project.)`;
    const refusal = findClarificationRefusal(pin);
    if (refusal) return refusal;
    const { comment, parkedPin } = await this.prisma.$transaction(async (tx) => {
      const created = await this.pinRepo.createComment(
        { pinId, text: question, authorName: AGENT_AUTHOR_NAME, kind: PinCommentKind.QUESTION },
        tx,
      );
      const parked = await this.pinRepo.setAiStatus(pinId, AiStatus.NEEDS_INFO, null, tx);
      return { comment: created, parkedPin: parked };
    });
    await this.realtime.emitCommentCreated(project.id, comment);
    await this.realtime.emitPinStatus(project.id, parkedPin);
    return `✓ Asked the reviewer on pin ${pinId} → parked as NEEDS_INFO. It will re-queue automatically when they reply; do NOT edit this pin until then.`;
  }

  async watchFeedback(
    project: Project,
    request: { since?: string; maxWaitSeconds?: number },
    abortSignal: AbortSignal | undefined,
  ) {
    const { blocked, billing } = await this.findWatchBlock(project);
    if (blocked) return blocked;
    const watchKey = billing ? `${billing.entityType}:${billing.entityId}` : null;
    const watchLimit = billing?.plan.maxConcurrentWatch ?? null;
    const leaseId = watchKey ? await this.watchSessions.tryAcquire(watchKey, watchLimit) : null;
    if (billing && !leaseId) {
      return `✗ Gói hiện tại (${billing.tier}) chỉ cho phép ${watchLimit} watch_feedback đồng thời — giới hạn đã đầy. Đóng session watch đang chạy rồi gọi lại, hoặc nâng cấp: ${PRICING_PATH}`;
    }
    try {
      const sinceTimestamp = parseSinceTimestamp(request.since);
      const maxWaitMs =
        Math.min(request.maxWaitSeconds || WATCH_DEFAULT_WAIT_SECONDS, WATCH_MAX_WAIT_SECONDS) *
        MILLISECONDS_PER_SECOND;
      return await this.pollForFeedback(project, sinceTimestamp, maxWaitMs, abortSignal);
    } finally {
      if (leaseId) await this.watchSessions.release(leaseId);
    }
  }

  private async findProjectPin(project: Project, pinId: string): Promise<PinWithComments | null> {
    const pin = await this.pinRepo.findById(pinId);
    return pin && pin.projectId === project.id ? pin : null;
  }

  private async claimPinsForAttempt(projectId: string, pins: SlimPinWithComments[]): Promise<AttemptClaim> {
    const exhausted = new Set<string>();
    const lostRace = new Set<string>();
    let hasClaimedPin = false;
    for (const pin of pins) {
      try {
        const attempt = await this.pinRepo.beginAiAttempt(pin.id, MAX_AI_ATTEMPTS, MAX_ATTEMPTS_NOTE);
        if (attempt.claimed) hasClaimedPin = true;
        if (attempt.pin && (attempt.claimed || attempt.exhausted)) {
          await this.realtime.emitPinStatus(projectId, attempt.pin);
        }
        if (attempt.exhausted) exhausted.add(pin.id);
        else if (!attempt.claimed) lostRace.add(pin.id);
      } catch (error) {
        this.logger.warn(
          `claimPinsForAttempt failed for pin ${pin.id} in project ${projectId}: ${formatErrorMessage(error)}`,
        );
      }
    }
    return { exhausted, lostRace, hasClaimedPin };
  }

  private async touchWorkingRereads(requestedPins: SlimPinWithComments[]): Promise<boolean> {
    const workingPinIds = requestedPins
      .filter((pin) => pin.aiStatus === AiStatus.WORKING)
      .map((pin) => pin.id);
    if (!workingPinIds.length) return false;
    try {
      await this.pinRepo.touchWorkingPickup(workingPinIds);
      return true;
    } catch (error) {
      this.logger.warn(
        `touchWorkingPickup failed for pins ${workingPinIds.join(', ')}: ${formatErrorMessage(error)}`,
      );
      return false;
    }
  }

  private async renderPrompt(
    project: Project,
    pins: SlimPinWithComments[],
    selectedIds: string[],
    mode: PromptMode | undefined,
  ): Promise<string> {
    const views = pins.map(toPinView);
    const locations = await this.locatePins(project, views, selectedIds);
    return (
      buildPrompt(
        toProjectView(project),
        views,
        selectedIds,
        new Set(),
        '',
        collectPinTags(pins),
        locations,
        mode === 'auto' ? 'auto' : 'interactive',
      ) || '(no pins)'
    );
  }

  private async locatePins(
    project: Project,
    views: PinViews,
    pinIds: string[],
  ): Promise<Record<string, unknown> | null> {
    let locations: Record<string, unknown> | null = null;
    try {
      const liveHtml = await this.source.getCurrentHtml(project);
      if (!liveHtml) return null;
      locations = {};
      for (const pinId of pinIds.slice(0, PROMPT_PINS_PER_PASS)) {
        const view = views.find((candidate) => candidate.pin_id === pinId);
        const location = view && locatePin(liveHtml, view);
        if (location) locations[pinId] = location;
      }
    } catch (error) {
      this.logger.warn(`locatePins failed for project ${project.id}: ${formatErrorMessage(error)}`);
    }
    return locations;
  }

  private async findWatchBlock(
    project: Project,
  ): Promise<{ blocked: string | null; billing: BillingContext | null }> {
    const billing = await resolveProjectBilling(this.planService, project);
    if (!billing) return { blocked: null, billing: null };
    if (!this.planService.canUseFeature(billing, 'canWatch')) {
      return {
        blocked: `✗ Gói hiện tại (${billing.tier}) không hỗ trợ watch_feedback (cần AI auto-fix). Nâng cấp lên Pro: ${PRICING_PATH}`,
        billing,
      };
    }
    return { blocked: null, billing };
  }

  private async pollForFeedback(
    project: Project,
    sinceTimestamp: number,
    maxWaitMs: number,
    abortSignal: AbortSignal | undefined,
  ) {
    const startedAt = Date.now();
    let scannedSignature: string | null = null;
    for (;;) {
      if (abortSignal?.aborted) return { event: 'aborted', count: 0 };
      const probe = readWatchProbe(await this.pinRepo.findWatchAggregate(project.id), sinceTimestamp);
      if (probe.mayHaveNew && probe.signature !== scannedSignature) {
        scannedSignature = probe.signature;
        const items = await this.surfaceFreshPins(project, sinceTimestamp);
        if (items.length) return describeNewFeedback(items, probe.cursor);
      }
      if (Date.now() - startedAt >= maxWaitMs) return describeWatchTimeout(maxWaitMs, probe.cursor);
      await sleepUnlessAborted(WATCH_POLL_INTERVAL_MS, abortSignal);
    }
  }

  private async surfaceFreshPins(project: Project, sinceTimestamp: number): Promise<WatchItem[]> {
    const freshIds = await this.findFreshPinIds(project, sinceTimestamp);
    if (!freshIds.size) return [];
    const pins = await this.pinRepo.findManyByProjectSlim(project.id);
    const freshPins = pins.filter((pin) => freshIds.has(pin.id));
    const claim = await this.claimPinsForAttempt(
      project.id,
      freshPins.filter((pin) => pin.aiStatus === AiStatus.QUEUED),
    );
    if (claim.hasClaimedPin) await this.aiSweepScheduler.scheduleSweep(AI_WORKING_SWEEP_DELAY_MS);
    return freshPins
      .filter((pin) => !claim.exhausted.has(pin.id) && !claim.lostRace.has(pin.id))
      .map(toWatchItem);
  }

  private async findFreshPinIds(project: Project, sinceTimestamp: number): Promise<Set<string>> {
    const activity = await this.pinRepo.findWatchActivity(project.id);
    const freshIds = new Set<string>();
    for (const pin of activity) {
      const contentTimestamps = [
        pin.createdAt.getTime(),
        ...pin.comments.map((comment) => comment.createdAt.getTime()),
      ];
      const isEligible = autoFixEligible(pin, project.allowAutoFix);
      const isRequeued = pin.aiStatus === AiStatus.QUEUED;
      if ((isEligible && contentTimestamps.some((timestamp) => timestamp > sinceTimestamp)) || isRequeued) {
        freshIds.add(pin.id);
      }
    }
    return freshIds;
  }
}
