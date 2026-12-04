import { Injectable } from '@nestjs/common';
import { Prisma, type Project } from 'generated/prisma/client';
import { type BillingContext, PlanService } from 'src/billing/plan.service';
import { NotificationService } from 'src/notification/notification.service';
import { PinRepository, type PinWithComments, type SlimPinWithComments } from 'src/pin/pin.repo';
import { PrismaService } from 'src/prisma/prisma.service';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { AGENT_AUTHOR_NAME, PinCommentKind, PinStatus } from 'src/shared/constants/pin.constants';
import { VersionStatus } from 'src/shared/constants/version.constants';
import { fetchHtml } from 'src/shared/fetch-html';
import { type CreateVersionData, VersionRepository, type VersionWithAuthors } from 'src/version/version.repo';
import { z } from 'zod';
import { ChunkSessionService, MAX_TOTAL_BYTES } from './chunk-session.service';
import { readAnchor } from './mcp-pin-view';
import { MAX_CHUNK_BYTES, McpSourceService, type PatchEdit } from './mcp-source.service';
import { describePublishedVersion, describeToolError, PRICING_PATH } from './mcp-text';

const AI_FIX_METRIC = 'ai_fixes';
const PRISMA_UNIQUE_VIOLATION_CODE = 'P2002';
const APPLY_TRANSACTION_TIMEOUT_MS = 15_000;
const APPLY_TRANSACTION_MAX_WAIT_MS = 5_000;
const MAX_VERSION_COLLISION_RETRIES = 4;
const DRIFT_MIN_TEXT_LENGTH = 12;
const LISTED_VERSION_LIMIT = 30;

export const appliedItemSchema = z.object({
  pin_id: z.string().min(1, 'pin_id required'),
  summary: z
    .string()
    .min(10, 'summary quá ngắn — mô tả đã đổi gì, không "ok"/"done"')
    .max(300, 'summary tối đa 300 ký tự'),
  interpretation: z.string().max(300, 'interpretation ≤300 chars').optional(),
});
export type AppliedItem = z.infer<typeof appliedItemSchema>;

export type ChunkedPublishAction = 'start' | 'append' | 'commit' | 'cancel';

type AppliedResult = { pin_id: string; ok: boolean; reason?: string };
type CreatedComment = Awaited<ReturnType<PinRepository['createComment']>>;
type AppliedEmit = { comment: CreatedComment; pin: PinWithComments };
type AppliedOutcome = { results: AppliedResult[]; emits: AppliedEmit[] };
type PinsById = Map<string, SlimPinWithComments>;
type PublishOptions = { force?: boolean; fullUpdate?: boolean };
type PatchResult = { replaced: number; delta: number };
type BlastRadius = ReturnType<McpSourceService['blastRadius']>;
type CommittedVersion = {
  version: VersionWithAuthors;
  applyResult: { pinsById: PinsById; outcome: AppliedOutcome } | null;
};

export const resolveProjectBilling = (
  planService: PlanService,
  project: Project,
): Promise<BillingContext> | null => {
  if (project.workspaceId) return planService.resolveContext('', project.workspaceId);
  if (project.ownerId) return planService.resolveContext(project.ownerId);
  return null;
};

const indexPinsById = (pins: SlimPinWithComments[]): PinsById => new Map(pins.map((pin) => [pin.id, pin]));

const collapseWhitespace = (text: string): string => text.replace(/\s+/g, ' ').trim();

const formatAppliedComment = (item: AppliedItem): string => {
  const interpretation = item.interpretation?.trim() ? collapseWhitespace(item.interpretation) : '';
  return interpretation
    ? `Understood: ${interpretation}\nApplied: ${collapseWhitespace(item.summary)}`
    : collapseWhitespace(item.summary);
};

const findAppliedRejection = (pin: SlimPinWithComments | undefined): string | null => {
  if (!pin) return 'pin_id không thuộc project này';
  if (pin.status === PinStatus.VERIFIED) return 'pin đã VERIFIED — không hạ về APPLIED';
  return null;
};

const summarizeApplied = (results: AppliedResult[], driftedPinIds: Set<string>): string => {
  const appliedCount = results.filter((result) => result.ok).length;
  const failed = results.filter((result) => !result.ok);
  const drifted = results.filter((result) => result.ok && driftedPinIds.has(result.pin_id));
  const lines = [`${appliedCount}/${results.length} pin → APPLIED.`];
  if (failed.length) lines.push(...failed.map((result) => `  ✗ ${result.pin_id} — ${result.reason}`));
  if (drifted.length) {
    lines.push('⚠ Có thể chưa apply (element_text còn nguyên trong source live — kiểm tra/publish lại):');
    lines.push(...drifted.map((result) => `  ⚠ ${result.pin_id}`));
  }
  if (appliedCount) lines.push('Dashboard giờ hiển thị các pin này ở trạng thái "Đã apply".');
  return lines.join('\n');
};

const formatSigned = (value: number): string => `${value >= 0 ? '+' : ''}${value}`;

const pluralSuffix = (count: number): string => (count === 1 ? '' : 's');

const describePatch = (
  currentHtml: string,
  patchedHtml: string,
  results: PatchResult[],
  radius: BlastRadius,
): string => {
  const editLines = results
    .map((result, index) => `  #${index + 1}: ${result.replaced}× (Δ${formatSigned(result.delta)}b)`)
    .join('\n');
  const radiusLine =
    `Blast radius: ${radius.ops} op${pluralSuffix(radius.ops)} · ${radius.replacements} replacement${pluralSuffix(radius.replacements)}` +
    ` · Δ${formatSigned(radius.bytes_delta)}b · elements ${radius.elements_before}→${radius.elements_after}` +
    ` (Δ${formatSigned(radius.elements_delta)}) · tags: ${radius.tags_touched.join(', ') || '—'}`;
  return `  size: ${currentHtml.length} → ${patchedHtml.length} bytes\n${editLines}\n${radiusLine}`;
};

const describeVersionLine = (version: VersionWithAuthors): string =>
  `  v${version.n} · ${version.status} · ${new Date(version.createdAt).toISOString().slice(0, 19).replace('T', ' ')} · ${version.id}${version.name ? ' · ' + version.name : ''}`;

@Injectable()
export class McpApplyService {
  constructor(
    private readonly pinRepo: PinRepository,
    private readonly versionRepo: VersionRepository,
    private readonly source: McpSourceService,
    private readonly chunkSessions: ChunkSessionService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly planService: PlanService,
    private readonly notificationService: NotificationService,
  ) {}

  async findAiFixBlock(project: Project): Promise<string | null> {
    const billing = await resolveProjectBilling(this.planService, project);
    if (!billing) return null;
    if (!this.planService.canUseFeature(billing, 'canUseAiFix')) {
      return `✗ Gói hiện tại (${billing.tier}) không có AI auto-fix. Nâng cấp lên Pro để bật: ${PRICING_PATH}`;
    }
    const quota = await this.planService.checkQuota(billing, AI_FIX_METRIC);
    if (!quota.ok) {
      return `✗ Đã dùng hết ${quota.limit} AI auto-fix tháng này (gói ${billing.tier}). Nâng cấp lên Max để không giới hạn: ${PRICING_PATH}`;
    }
    return null;
  }

  async markApplied(project: Project, items: AppliedItem[]): Promise<string> {
    const pins = await this.pinRepo.findManyByProjectSlim(project.id);
    const pinsById = indexPinsById(pins);
    const versions = await this.versionRepo.findManyByProject(project.id);
    const versionLabel = versions[0] ? `v${versions[0].n}` : null;
    const outcome = await this.prisma.$transaction((tx) =>
      this.markAppliedInTransaction(tx, items, pinsById, versionLabel),
    );
    return this.finishApplied(project, pinsById, outcome);
  }

  async updateSource(
    project: Project,
    request: { html: string; force?: boolean; applied?: AppliedItem[] },
  ): Promise<string> {
    const blocked = await this.findAiFixBlock(project);
    if (blocked) return blocked;
    try {
      const currentHtml = await this.source.getCurrentHtml(project);
      const { version, appliedText } = await this.publishVersion(
        project,
        currentHtml,
        request.html,
        'AI patch',
        { force: request.force, fullUpdate: true },
        request.applied,
      );
      return `✓ Published (${request.html.length} bytes).${describePublishedVersion(version)}${appliedText}`;
    } catch (error) {
      return describeToolError(error);
    }
  }

  async patchSource(
    project: Project,
    request: { edits: PatchEdit[]; dryRun?: boolean; force?: boolean; applied?: AppliedItem[] },
  ): Promise<string> {
    if (!request.dryRun) {
      const blocked = await this.findAiFixBlock(project);
      if (blocked) return blocked;
    }
    try {
      return await this.applyPatchToLiveSource(project, request);
    } catch (error) {
      return describeToolError(error);
    }
  }

  async publishChunked(
    project: Project,
    request: {
      action: ChunkedPublishAction;
      sessionId?: string;
      chunk?: string;
      force?: boolean;
      applied?: AppliedItem[];
    },
  ): Promise<string> {
    try {
      if (request.action === 'start') return await this.startChunkedPublish(project);
      if (!request.sessionId) return '(cần session_id cho append/commit/cancel.)';
      if (request.action === 'append') {
        return await this.appendChunk(project, request.sessionId, request.chunk);
      }
      if (request.action === 'cancel') {
        const removedParts = await this.chunkSessions.cancel(request.sessionId, project.id);
        return `✓ cancelled (bỏ ${removedParts} mảnh)`;
      }
      return await this.commitChunkedPublish(project, request.sessionId, request.force, request.applied);
    } catch (error) {
      return describeToolError(error);
    }
  }

  async revertSource(project: Project, versionId?: string): Promise<string> {
    if (!versionId) return this.listVersions(project);
    const sourceVersion = await this.versionRepo.findById(versionId);
    if (!sourceVersion || sourceVersion.projectId !== project.id) {
      return `(không thấy version "${versionId}" trong project này.)`;
    }
    if (!sourceVersion.htmlUrl) return `(version v${sourceVersion.n} không có HTML.)`;
    const blocked = await this.findAiFixBlock(project);
    if (blocked) return blocked;
    try {
      return await this.restoreVersion(project, sourceVersion, sourceVersion.htmlUrl);
    } catch (error) {
      return describeToolError(error);
    }
  }

  private async applyPatchToLiveSource(
    project: Project,
    request: { edits: PatchEdit[]; dryRun?: boolean; force?: boolean; applied?: AppliedItem[] },
  ): Promise<string> {
    const currentHtml = await this.source.getCurrentHtml(project);
    if (currentHtml == null) return `(project "${project.slug}" chưa có source live để patch.)`;
    const { html: patchedHtml, results } = this.source.applyPatch(currentHtml, request.edits);
    this.source.assertSafe(currentHtml, patchedHtml, { force: request.force });
    const radius = this.source.blastRadius(currentHtml, patchedHtml, request.edits, results);
    const patchReport = describePatch(currentHtml, patchedHtml, results, radius);
    if (request.dryRun) {
      return `✓ DRY-RUN ok — chưa ghi.\n${patchReport}\n→ Gọi lại bỏ dry_run để publish.`;
    }
    const { version, appliedText } = await this.publishVersion(
      project,
      currentHtml,
      patchedHtml,
      `AI patch (${request.edits.length} edits)`,
      { force: request.force },
      request.applied,
    );
    return `✓ Patch applied.\n${patchReport}${describePublishedVersion(version)}${appliedText}`;
  }

  private async startChunkedPublish(project: Project): Promise<string> {
    const blocked = await this.findAiFixBlock(project);
    if (blocked) return blocked;
    const sessionId = await this.chunkSessions.start(project.id);
    return `✓ session_id=${sessionId}\n  max chunk ${MAX_CHUNK_BYTES}b · max total ${MAX_TOTAL_BYTES}b\n→ append (session_id, chunk) rồi commit.`;
  }

  private async appendChunk(project: Project, sessionId: string, chunk: string | undefined): Promise<string> {
    if (typeof chunk !== 'string') return '(append cần chunk.)';
    const appended = await this.chunkSessions.append(sessionId, project.id, chunk);
    return `✓ appended chunk ${appended.chunks} (total ${appended.total_bytes}b)`;
  }

  private async commitChunkedPublish(
    project: Project,
    sessionId: string,
    force: boolean | undefined,
    applied: AppliedItem[] | undefined,
  ): Promise<string> {
    const blocked = await this.findAiFixBlock(project);
    if (blocked) return blocked;
    const html = await this.chunkSessions.assemble(sessionId, project.id);
    const currentHtml = await this.source.getCurrentHtml(project);
    const { version, appliedText } = await this.publishVersion(
      project,
      currentHtml,
      html,
      'AI patch (chunked)',
      { force },
      applied,
    );
    await this.chunkSessions.drop(sessionId);
    return `✓ Committed ${html.length} bytes.${describePublishedVersion(version)}${appliedText}`;
  }

  private async listVersions(project: Project): Promise<string> {
    const versions = await this.versionRepo.findManyByProject(project.id);
    if (!versions.length) return `(project "${project.slug}" chưa có version nào.)`;
    const lines = versions.slice(0, LISTED_VERSION_LIMIT).map(describeVersionLine);
    return `Versions của "${project.slug}":\n${lines.join('\n')}\n\n→ Gọi lại revert_source với version_id để khôi phục.`;
  }

  private async restoreVersion(
    project: Project,
    sourceVersion: VersionWithAuthors,
    versionHtmlUrl: string,
  ): Promise<string> {
    const currentHtml = await this.source.getCurrentHtml(project);
    const versionHtml = await fetchHtml(versionHtmlUrl);
    if (versionHtml == null) return `(không tải được HTML của v${sourceVersion.n}.)`;
    await this.source.assertNoConcurrentPublish(project, currentHtml);
    const restored = await this.source.createDraftWithStyle(
      project,
      versionHtml,
      `Khôi phục từ v${sourceVersion.n}`,
      { cssUrl: sourceVersion.cssUrl, scssUrl: sourceVersion.scssUrl, cssLang: sourceVersion.cssLang },
    );
    if (restored.status === VersionStatus.APPROVED) await this.realtime.emitPrototypeUpdated(project.id);
    return `✓ Khôi phục từ v${sourceVersion.n}.${describePublishedVersion(restored)}`;
  }

  private async publishVersion(
    project: Project,
    currentHtml: string | null,
    html: string,
    name: string,
    options: PublishOptions = {},
    applied?: AppliedItem[],
  ): Promise<{ version: VersionWithAuthors; appliedText: string }> {
    this.source.assertSafe(currentHtml, html, options);
    const billing = await resolveProjectBilling(this.planService, project);
    const { data, htmlUrl } = await this.source.prepareDraft(project, html, name, billing);
    const { version, applyResult } = await this.commitVersion(project, currentHtml, htmlUrl, () =>
      this.createVersionInTransaction(project, data, billing, applied),
    );
    const isLive = version.status === VersionStatus.APPROVED;
    if (isLive) await this.realtime.emitPrototypeUpdated(project.id);
    if (!applyResult) return { version, appliedText: '' };
    const appliedSummary = await this.finishApplied(
      project,
      applyResult.pinsById,
      applyResult.outcome,
      isLive ? html : undefined,
    );
    return { version, appliedText: `\n${appliedSummary}` };
  }

  private async commitVersion(
    project: Project,
    currentHtml: string | null,
    uploadedHtmlUrl: string,
    runTransaction: () => Promise<CommittedVersion>,
  ): Promise<CommittedVersion> {
    try {
      return await this.retryOnVersionCollision(project, currentHtml, runTransaction);
    } catch (error) {
      await this.source.discardUpload(uploadedHtmlUrl);
      throw error;
    }
  }

  private async retryOnVersionCollision(
    project: Project,
    currentHtml: string | null,
    runTransaction: () => Promise<CommittedVersion>,
  ): Promise<CommittedVersion> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await runTransaction();
      } catch (error) {
        const isVersionCollision =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === PRISMA_UNIQUE_VIOLATION_CODE;
        if (attempt >= MAX_VERSION_COLLISION_RETRIES || !isVersionCollision) throw error;
        await this.source.assertNoConcurrentPublish(project, currentHtml);
      }
    }
  }

  private createVersionInTransaction(
    project: Project,
    data: CreateVersionData,
    billing: BillingContext | null,
    applied: AppliedItem[] | undefined,
  ): Promise<CommittedVersion> {
    return this.prisma.$transaction(
      async (tx) => {
        const version = await this.versionRepo.createNextTx(tx, data);
        if (billing) await this.planService.increment(billing, AI_FIX_METRIC, 1, tx);
        if (!applied?.length) return { version, applyResult: null };
        const pins = await this.pinRepo.findManyByProjectSlim(project.id, {}, tx);
        const pinsById = indexPinsById(pins);
        const outcome = await this.markAppliedInTransaction(tx, applied, pinsById, `v${version.n}`);
        return { version, applyResult: { pinsById, outcome } };
      },
      { timeout: APPLY_TRANSACTION_TIMEOUT_MS, maxWait: APPLY_TRANSACTION_MAX_WAIT_MS },
    );
  }

  private async markAppliedInTransaction(
    tx: Prisma.TransactionClient,
    items: AppliedItem[],
    pinsById: PinsById,
    versionLabel: string | null,
  ): Promise<AppliedOutcome> {
    const results: AppliedResult[] = [];
    const commentByPinId = new Map<string, CreatedComment>();
    for (const item of items) {
      const rejection = findAppliedRejection(pinsById.get(item.pin_id));
      if (rejection) {
        results.push({ pin_id: item.pin_id, ok: false, reason: rejection });
        continue;
      }
      const comment = await this.pinRepo.createComment(
        {
          pinId: item.pin_id,
          text: formatAppliedComment(item),
          authorName: AGENT_AUTHOR_NAME,
          kind: PinCommentKind.UPDATE,
          versionLabel,
        },
        tx,
      );
      await this.pinRepo.markApplied(item.pin_id, tx);
      commentByPinId.set(item.pin_id, comment);
      results.push({ pin_id: item.pin_id, ok: true });
    }
    const updatedPins = await this.pinRepo.findManyByIds([...commentByPinId.keys()], tx);
    const emits = updatedPins.map((pin) => ({ comment: commentByPinId.get(pin.id)!, pin }));
    return { results, emits };
  }

  private async finishApplied(
    project: Project,
    pinsById: PinsById,
    outcome: AppliedOutcome,
    publishedHtml?: string,
  ): Promise<string> {
    for (const emit of outcome.emits) {
      await this.realtime.emitCommentCreated(project.id, emit.comment);
      await this.realtime.emitPinStatus(project.id, emit.pin);
      await this.notificationService.dispatchAiResult(emit.pin, emit.pin.aiRequestedById, true);
    }
    const driftedPinIds = await this.findDriftedPinIds(project, pinsById, outcome.results, publishedHtml);
    return summarizeApplied(outcome.results, driftedPinIds);
  }

  private async findDriftedPinIds(
    project: Project,
    pinsById: PinsById,
    results: AppliedResult[],
    publishedHtml?: string,
  ): Promise<Set<string>> {
    const driftedPinIds = new Set<string>();
    if (!project.autoApprove) return driftedPinIds;
    const liveHtml = publishedHtml ?? (await this.source.getCurrentHtml(project));
    if (!liveHtml) return driftedPinIds;
    for (const result of results) {
      if (!result.ok) continue;
      const elementText = (readAnchor(pinsById.get(result.pin_id)!).elementText || '').trim();
      if (elementText.length >= DRIFT_MIN_TEXT_LENGTH && liveHtml.includes(elementText)) {
        driftedPinIds.add(result.pin_id);
      }
    }
    return driftedPinIds;
  }
}
