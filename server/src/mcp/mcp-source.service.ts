import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import type { Project } from 'generated/prisma/client';
import { type BillingContext, PlanService } from 'src/billing/plan.service';
import { fetchHtml } from 'src/shared/fetch-html';
import { StorageService } from 'src/storage/storage.service';
import { type CreateVersionData, VersionRepository } from 'src/version/version.repo';
import { buildOutline } from './html-outline';
import { countElements, tagNamesIn, validateHtml } from './html-validate';

type SourceProject = Pick<Project, 'id' | 'prototypeUrl' | 'cssUrl' | 'scssUrl' | 'cssLang' | 'autoApprove'>;

export interface PatchEdit {
  find: string;
  replace: string;
  count?: number;
}

export class SourceGuardError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
    readonly extra?: { edit_index?: number; occurrences?: number; find_preview?: string },
  ) {
    super(message);
  }
}

const PLACEHOLDER_PATTERNS = [
  /prototype tạm thời không khả dụng/i,
  /prototype temporarily unavailable/i,
  />\s*coming soon\s*</i,
  /\.{3}\s*<\/(?:body|html)>/i,
];

const MAX_CHUNK_BYTES = 32_768;
const MAX_TOTAL_BYTES = 5_000_000;
const LARGE_FILE_BYTES = 50_000;
// Abandoned publish_chunked sessions (agent disconnects between start/commit) must self-expire, otherwise the Map leaks forever.
const CHUNK_SESSION_TTL_MS = 10 * 60 * 1000;
const CHUNK_SWEEP_INTERVAL_MS = 60 * 1000;

@Injectable()
export class McpSourceService implements OnModuleDestroy {
  constructor(
    private readonly storage: StorageService,
    private readonly versionRepo: VersionRepository,
    private readonly planService: PlanService,
  ) {
    // unref → the interval won't keep the process alive (tests/CLI can still exit).
    this.sweepTimer = setInterval(() => this.sweepExpiredSessions(), CHUNK_SWEEP_INTERVAL_MS);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    clearInterval(this.sweepTimer);
  }

  private readonly sweepTimer: ReturnType<typeof setInterval>;

  private readonly chunkSessions = new Map<
    string,
    { projectId: string; parts: string[]; bytes: number; createdAt: number }
  >();

  private sweepExpiredSessions(): void {
    const cutoff = Date.now() - CHUNK_SESSION_TTL_MS;
    for (const [id, s] of this.chunkSessions) {
      if (s.createdAt < cutoff) this.chunkSessions.delete(id);
    }
  }

  async getCurrentHtml(project: Pick<Project, 'prototypeUrl'>): Promise<string | null> {
    if (!project.prototypeUrl) return null;
    return fetchHtml(project.prototypeUrl);
  }

  private hashHtml(html: string): string {
    return createHash('sha256').update(html, 'utf-8').digest('hex');
  }

  async createDraft(project: SourceProject, html: string, name: string) {
    const billing = await this.planService.resolveContextForProject(project.id);
    const htmlUrl = await this.storage.uploadHtml(html, billing ?? undefined);
    try {
      return await this.versionRepo.createNext({
        projectId: project.id,
        name,
        htmlUrl,
        htmlHash: this.hashHtml(html),
        cssUrl: project.cssUrl,
        scssUrl: project.scssUrl,
        cssLang: project.cssLang,
        authorId: null,
        autoApprove: project.autoApprove ? { reviewedById: null } : undefined,
      });
    } catch (e) {
      await this.discardUpload(htmlUrl);
      throw e;
    }
  }

  async createDraftWithStyle(
    project: SourceProject,
    html: string,
    name: string,
    style: { cssUrl: string | null; scssUrl: string | null; cssLang: string | null },
  ) {
    const billing = await this.planService.resolveContextForProject(project.id);
    const htmlUrl = await this.storage.uploadHtml(html, billing ?? undefined);
    try {
      return await this.versionRepo.createNext({
        projectId: project.id,
        name,
        htmlUrl,
        htmlHash: this.hashHtml(html),
        ...style,
        authorId: null,
        autoApprove: project.autoApprove ? { reviewedById: null } : undefined,
      });
    } catch (e) {
      await this.discardUpload(htmlUrl);
      throw e;
    }
  }

  // Prepare a new version WITHOUT writing to the DB: upload the HTML to storage + hash it, and return the row
  // data for VersionRepository.createNextTx to insert inside the caller's transaction (atomic apply). Returns
  // htmlUrl too so the caller can roll back the orphaned object (discardUpload) if that transaction fails.
  // `billing` gates the storage quota (null = guest pool, no gate). Storage write happens here, BEFORE the tx.
  async prepareDraft(
    project: SourceProject,
    html: string,
    name: string,
    billing: BillingContext | null,
  ): Promise<{ data: CreateVersionData; htmlUrl: string }> {
    const htmlUrl = await this.storage.uploadHtml(html, billing ?? undefined);
    const data: CreateVersionData = {
      projectId: project.id,
      name,
      htmlUrl,
      htmlHash: this.hashHtml(html),
      cssUrl: project.cssUrl,
      scssUrl: project.scssUrl,
      cssLang: project.cssLang,
      authorId: null,
      autoApprove: project.autoApprove ? { reviewedById: null } : undefined,
    };
    return { data, htmlUrl };
  }

  // Roll back an orphaned upload after the DB transaction that would have referenced it failed. Best-effort:
  // a leftover object is harmless (unreferenced storage; the storage_bytes counter drift is negligible per
  // recordStorage), so a delete failure must never mask the original error.
  async discardUpload(htmlUrl: string): Promise<void> {
    try {
      await this.storage.deleteByPublicUrl(htmlUrl);
    } catch {
      /* orphan object is harmless — swallow */
    }
  }

  private looksLikePlaceholder(html: string): boolean {
    if (html.length < 1500) return true;
    return PLACEHOLDER_PATTERNS.some((p) => p.test(html));
  }

  // Best-effort internal CAS to prevent lost updates: the agent patches against the baseHtml fetched up front; if a NEW
  // live version appears in between (another agent / the web editor), the patch would overwrite it. Re-fetch live right
  // before writing; if it differs from baseHtml → reject and force the agent to re-fetch.
  // Only applies to auto-approve projects: there publish = change live = change the patch base. Non-auto-approve projects
  // create a DRAFT (prototypeUrl unchanged), so live always == baseHtml and the check is meaningless.
  // Not an absolute lock: the CDN may return a stale version (false negative) → this only narrows the window, doesn't close it.
  async assertNoConcurrentPublish(project: SourceProject, baseHtml: string | null): Promise<void> {
    if (!project.autoApprove || baseHtml == null) return;
    const live = await this.getCurrentHtml(project);
    if (live == null) return;
    if (this.hashHtml(live) !== this.hashHtml(baseHtml)) {
      throw new SourceGuardError(
        'Source live vừa thay đổi (có bản publish khác chen vào giữa) — patch của bạn dựa trên bản cũ.',
        'Fetch lại bằng get_source/get_prompt rồi áp lại patch trên bản mới nhất.',
      );
    }
  }

  assertSafe(
    currentHtml: string | null,
    newHtml: string,
    opts: { force?: boolean; fullUpdate?: boolean } = {},
  ) {
    // Hard floor — runs even with force:true: there's never a legitimate reason to publish a
    // placeholder / truncated document, so force must not be able to bypass this.
    if (this.looksLikePlaceholder(newHtml)) {
      throw new SourceGuardError(
        'New HTML looks like a placeholder / truncated (too small or contains "coming soon" / "...</body>").',
        'Recheck the content — this guard cannot be skipped with force.',
      );
    }
    // Structural integrity — also a hard floor: unbalanced tags or an empty <body> render the page blank,
    // and force must not be able to ship that (same rationale as the placeholder floor above).
    const structure = validateHtml(newHtml);
    if (!structure.balanced) {
      throw new SourceGuardError(
        `New HTML is structurally invalid: ${structure.error}.`,
        'Balance every tag — a stray/unclosed tag renders the page blank. This guard cannot be skipped with force.',
      );
    }
    // No <body> at all is just as blank as an empty one — a ≥1500-byte body-less document must not slip
    // past the placeholder floor above (and force must not be able to ship it either).
    if (!structure.hasBody || structure.bodyEmpty) {
      throw new SourceGuardError(
        structure.hasBody
          ? '<body> is empty after the edit — the page would render blank.'
          : 'New HTML has no <body> element — a valid prototype must have one.',
        'Keep body content — this guard cannot be skipped with force.',
      );
    }
    // Soft guards below are intentional-override warnings → force:true skips them.
    if (opts.force) return;
    // Mass-deletion guard: element count dropping >30% almost always means an edit ate real content.
    // Skip on tiny skeletons (<10 elements — e.g. a page that is mostly JSX inside a Babel <script>).
    if (currentHtml) {
      const prevElements = countElements(currentHtml);
      if (prevElements >= 10 && structure.elementCount < prevElements * 0.7) {
        throw new SourceGuardError(
          `Refusing edit: element count ${prevElements} → ${structure.elementCount} (>30% drop) — likely deleted content by accident.`,
          'Make a smaller patch_source edit, or force:true if the removal is intended.',
        );
      }
    }
    const currentSize = currentHtml?.length ?? 0;
    if (currentSize > 10_000 && newHtml.length < currentSize * 0.5) {
      throw new SourceGuardError(
        `Refusing to shrink prototype ${currentSize} → ${newHtml.length} bytes (>50%). You may have accidentally deleted content.`,
        'Use patch_source for small edits, or force:true if you really want to overwrite.',
      );
    }
    if (opts.fullUpdate && newHtml.length >= LARGE_FILE_BYTES) {
      throw new SourceGuardError(
        `File ${newHtml.length} bytes — too large for a single update_source.`,
        'Use patch_source (find/replace, small payload) or publish_chunked. Or force:true to skip.',
      );
    }
  }

  applyPatch(
    html: string,
    edits: PatchEdit[],
  ): { html: string; results: { replaced: number; delta: number }[] } {
    let out = html;
    const results: { replaced: number; delta: number }[] = [];
    for (let i = 0; i < edits.length; i++) {
      const { find, replace } = edits[i];
      const expected =
        Number.isInteger(edits[i].count) && (edits[i].count as number) > 0 ? (edits[i].count as number) : 1;
      let n = 0;
      let idx = 0;
      while ((idx = out.indexOf(find, idx)) !== -1) {
        n++;
        idx += find.length;
      }
      if (n !== expected) {
        throw new SourceGuardError(
          `Edit ${i + 1}: "find" matched ${n} times, expected ${expected}. Aborting the whole batch (atomic).`,
          'Add surrounding context so "find" is unique, or adjust count.',
          { edit_index: i, occurrences: n, find_preview: find.slice(0, 80) },
        );
      }
      out = out.split(find).join(replace);
      results.push({ replaced: expected, delta: (replace.length - find.length) * expected });
    }
    return { html: out, results };
  }

  // Compact "blast radius" of a patch for the patch_source response: how big was this edit, structurally.
  // Response-only (no persistence). Tag names are best-effort from the find/replace strings.
  blastRadius(
    before: string,
    after: string,
    edits: PatchEdit[],
    results: { replaced: number; delta: number }[],
  ) {
    const tags = new Set<string>();
    for (const e of edits) {
      for (const t of tagNamesIn(e.find)) tags.add(t);
      for (const t of tagNamesIn(e.replace)) tags.add(t);
    }
    const elementsBefore = countElements(before);
    const elementsAfter = countElements(after);
    return {
      ops: edits.length,
      replacements: results.reduce((sum, r) => sum + r.replaced, 0),
      bytes_before: before.length,
      bytes_after: after.length,
      bytes_delta: after.length - before.length,
      elements_before: elementsBefore,
      elements_after: elementsAfter,
      elements_delta: elementsAfter - elementsBefore,
      tags_touched: [...tags].sort(),
    };
  }

  outline(html: string, depth = 4, topClasses = 30) {
    return buildOutline(html, depth, topClasses);
  }

  readRange(html: string, offset = 0, length = MAX_CHUNK_BYTES) {
    const total = Buffer.byteLength(html, 'utf-8');
    const buf = Buffer.from(html, 'utf-8');
    const start = Math.min(Math.max(0, offset), total);
    const end = Math.min(start + Math.min(length, MAX_CHUNK_BYTES), total);
    const chunk = buf.subarray(start, end).toString('utf-8');
    return { offset: start, length: end - start, total_size: total, has_more: end < total, chunk };
  }

  startChunk(projectId: string): string {
    const id = randomUUID();
    this.chunkSessions.set(id, { projectId, parts: [], bytes: 0, createdAt: Date.now() });
    return id;
  }

  appendChunk(sessionId: string, projectId: string, chunk: string) {
    const s = this.getSession(sessionId, projectId);
    const size = Buffer.byteLength(chunk, 'utf-8');
    if (size > MAX_CHUNK_BYTES) throw new SourceGuardError(`Chunk ${size} bytes vượt ${MAX_CHUNK_BYTES}.`);
    if (s.bytes + size > MAX_TOTAL_BYTES) throw new SourceGuardError(`Tổng vượt ${MAX_TOTAL_BYTES} bytes.`);
    s.parts.push(chunk);
    s.bytes += size;
    return { chunks: s.parts.length, total_bytes: s.bytes };
  }

  assembleChunk(sessionId: string, projectId: string): string {
    const s = this.getSession(sessionId, projectId);
    return s.parts.join('');
  }

  cancelChunk(sessionId: string, projectId: string): number {
    const s = this.getSession(sessionId, projectId);
    const n = s.parts.length;
    this.chunkSessions.delete(sessionId);
    return n;
  }

  dropSession(sessionId: string) {
    this.chunkSessions.delete(sessionId);
  }

  chunkLimits() {
    return { max_chunk_bytes: MAX_CHUNK_BYTES, max_total_bytes: MAX_TOTAL_BYTES };
  }

  private getSession(sessionId: string, projectId: string) {
    const s = this.chunkSessions.get(sessionId);
    if (!s)
      throw new SourceGuardError(
        `session_id "${sessionId}" does not exist or has expired (idle > 10 min).`,
        'Bắt đầu lại bằng publish_chunked action:"start".',
      );
    if (s.projectId !== projectId) throw new SourceGuardError('session_id does not belong to this project.');
    return s;
  }
}
