import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import type { Project } from 'generated/prisma/client';
import { type BillingContext, PlanService } from 'src/billing/plan.service';
import { fetchHtml } from 'src/shared/fetch-html';
import { StorageService } from 'src/storage/storage.service';
import { type CreateVersionData, VersionRepository } from 'src/version/version.repo';
import { countElements, type HtmlValidation, tagNamesIn, validateHtml } from './html-validate';
import { formatErrorMessage } from './mcp-text';
import { SourceGuardError } from './mcp.error';

type SourceProject = Pick<Project, 'id' | 'prototypeUrl' | 'cssUrl' | 'scssUrl' | 'cssLang' | 'autoApprove'>;

export interface PatchEdit {
  find: string;
  replace: string;
  count?: number;
}

export interface PatchEditResult {
  replaced: number;
  delta: number;
}

const PLACEHOLDER_PATTERNS = [
  /prototype tạm thời không khả dụng/i,
  /prototype temporarily unavailable/i,
  />\s*coming soon\s*</i,
  /\.{3}\s*<\/(?:body|html)>/i,
];

export const MAX_CHUNK_BYTES = 32_768;
const LARGE_FILE_BYTES = 50_000;
const PLACEHOLDER_MAX_LENGTH = 1500;
const MASS_DELETION_MIN_ELEMENTS = 10;
const MASS_DELETION_KEEP_RATIO = 0.7;
const SHRINK_GUARD_MIN_LENGTH = 10_000;
const SHRINK_GUARD_KEEP_RATIO = 0.5;
const FIND_PREVIEW_LENGTH = 80;

const countOccurrences = (text: string, needle: string): number => {
  let count = 0;
  let position = text.indexOf(needle);
  while (position !== -1) {
    count++;
    position = text.indexOf(needle, position + needle.length);
  }
  return count;
};

@Injectable()
export class McpSourceService {
  private readonly logger = new Logger(McpSourceService.name);

  constructor(
    private readonly storage: StorageService,
    private readonly versionRepo: VersionRepository,
    private readonly planService: PlanService,
  ) {}

  async getCurrentHtml(project: Pick<Project, 'prototypeUrl'>): Promise<string | null> {
    if (!project.prototypeUrl) return null;
    return fetchHtml(project.prototypeUrl);
  }

  private hashHtml(html: string): string {
    return createHash('sha256').update(html, 'utf-8').digest('hex');
  }

  async createDraftWithStyle(
    project: SourceProject,
    html: string,
    name: string,
    style: { cssUrl: string | null; scssUrl: string | null; cssLang: string | null },
  ) {
    const billing = await this.planService.resolveContextForProject(project.id);
    const { data, htmlUrl } = await this.prepareDraft({ ...project, ...style }, html, name, billing);
    try {
      return await this.versionRepo.createNext(data);
    } catch (error) {
      await this.discardUpload(htmlUrl);
      throw error;
    }
  }

  async prepareDraft(
    project: SourceProject,
    html: string,
    name: string,
    billing: BillingContext | null,
  ): Promise<{ data: CreateVersionData; htmlUrl: string }> {
    const htmlUrl = await this.storage.uploadHtml(html, billing);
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

  async discardUpload(htmlUrl: string): Promise<void> {
    try {
      await this.storage.deleteByPublicUrl(htmlUrl);
    } catch (error) {
      this.logger.warn(`discardUpload failed for ${htmlUrl}: ${formatErrorMessage(error)}`);
    }
  }

  private looksLikePlaceholder(html: string): boolean {
    if (html.length < PLACEHOLDER_MAX_LENGTH) return true;
    return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(html));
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
    options: { force?: boolean; fullUpdate?: boolean } = {},
  ): void {
    const structure = this.assertHardFloor(newHtml);
    if (options.force) return;
    this.assertSoftGuards(currentHtml, newHtml, structure, options.fullUpdate);
  }

  private assertHardFloor(newHtml: string): HtmlValidation {
    if (this.looksLikePlaceholder(newHtml)) {
      throw new SourceGuardError(
        'New HTML looks like a placeholder / truncated (too small or contains "coming soon" / "...</body>").',
        'Recheck the content — this guard cannot be skipped with force.',
      );
    }
    const structure = validateHtml(newHtml);
    if (!structure.balanced) {
      throw new SourceGuardError(
        `New HTML is structurally invalid: ${structure.error}.`,
        'Balance every tag — a stray/unclosed tag renders the page blank. This guard cannot be skipped with force.',
      );
    }
    if (!structure.hasBody || structure.bodyEmpty) {
      throw new SourceGuardError(
        structure.hasBody
          ? '<body> is empty after the edit — the page would render blank.'
          : 'New HTML has no <body> element — a valid prototype must have one.',
        'Keep body content — this guard cannot be skipped with force.',
      );
    }
    return structure;
  }

  private assertSoftGuards(
    currentHtml: string | null,
    newHtml: string,
    structure: HtmlValidation,
    isFullUpdate: boolean | undefined,
  ): void {
    if (currentHtml) {
      const previousElementCount = countElements(currentHtml);
      if (
        previousElementCount >= MASS_DELETION_MIN_ELEMENTS &&
        structure.elementCount < previousElementCount * MASS_DELETION_KEEP_RATIO
      ) {
        throw new SourceGuardError(
          `Refusing edit: element count ${previousElementCount} → ${structure.elementCount} (>30% drop) — likely deleted content by accident.`,
          'Make a smaller patch_source edit, or force:true if the removal is intended.',
        );
      }
    }
    const currentSize = currentHtml?.length ?? 0;
    if (currentSize > SHRINK_GUARD_MIN_LENGTH && newHtml.length < currentSize * SHRINK_GUARD_KEEP_RATIO) {
      throw new SourceGuardError(
        `Refusing to shrink prototype ${currentSize} → ${newHtml.length} bytes (>50%). You may have accidentally deleted content.`,
        'Use patch_source for small edits, or force:true if you really want to overwrite.',
      );
    }
    if (isFullUpdate && newHtml.length >= LARGE_FILE_BYTES) {
      throw new SourceGuardError(
        `File ${newHtml.length} bytes — too large for a single update_source.`,
        'Use patch_source (find/replace, small payload) or publish_chunked. Or force:true to skip.',
      );
    }
  }

  applyPatch(html: string, edits: PatchEdit[]): { html: string; results: PatchEditResult[] } {
    let patchedHtml = html;
    const results: PatchEditResult[] = [];
    for (let index = 0; index < edits.length; index++) {
      const { find, replace, count } = edits[index];
      const expectedCount = count !== undefined && Number.isInteger(count) && count > 0 ? count : 1;
      const occurrences = countOccurrences(patchedHtml, find);
      if (occurrences !== expectedCount) {
        throw new SourceGuardError(
          `Edit ${index + 1}: "find" matched ${occurrences} times, expected ${expectedCount}. Aborting the whole batch (atomic).`,
          'Add surrounding context so "find" is unique, or adjust count.',
          { edit_index: index, occurrences, find_preview: find.slice(0, FIND_PREVIEW_LENGTH) },
        );
      }
      patchedHtml = patchedHtml.split(find).join(replace);
      results.push({ replaced: expectedCount, delta: (replace.length - find.length) * expectedCount });
    }
    return { html: patchedHtml, results };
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

  readRange(html: string, offset = 0, length = MAX_CHUNK_BYTES) {
    const total = Buffer.byteLength(html, 'utf-8');
    const buf = Buffer.from(html, 'utf-8');
    const start = Math.min(Math.max(0, offset), total);
    const end = Math.min(start + Math.min(length, MAX_CHUNK_BYTES), total);
    const chunk = buf.subarray(start, end).toString('utf-8');
    return { offset: start, length: end - start, total_size: total, has_more: end < total, chunk };
  }
}
