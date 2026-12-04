import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Injectable, Logger } from '@nestjs/common';
import type { Project } from 'generated/prisma/client';
import { type ApiKeyContext, ApiKeyService } from 'src/apikey/apikey.service';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import { z } from 'zod';
import { buildOutline } from './html-outline';
import { appliedItemSchema, McpApplyService } from './mcp-apply.service';
import { McpFeedbackService } from './mcp-feedback.service';
import { McpScopeService } from './mcp-scope.service';
import { MAX_CHUNK_BYTES, McpSourceService } from './mcp-source.service';
import {
  buildWatchPromptText,
  describeKey,
  describeOutline,
  editForbiddenText,
  formatErrorMessage,
  missingLiveSourceText,
  NO_OWNED_PROJECTS_TEXT,
  projectNotFoundText,
  SERVER_INSTRUCTIONS,
  type TextResult,
  toTextResult,
} from './mcp-text';
import { WATCH_MAX_WAIT_SECONDS } from './watch-session.service';

type ProjectAccess = { project: Project; denied?: undefined } | { project?: undefined; denied: TextResult };

const toProjectListItem = (project: Project) => ({
  id: project.id,
  slug: project.slug,
  name: project.name,
  prototype_url: project.prototypeUrl,
});

@Injectable()
export class McpServerFactory {
  private readonly logger = new Logger(McpServerFactory.name);

  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly scope: McpScopeService,
    private readonly apply: McpApplyService,
    private readonly feedback: McpFeedbackService,
    private readonly source: McpSourceService,
  ) {}

  create(ctx: ApiKeyContext, abortSignal: AbortSignal): McpServer {
    const server = new McpServer(
      { name: 'sarus-feedback', version: '1.0.0' },
      { instructions: SERVER_INSTRUCTIONS },
    );
    this.recordUsageOnToolCalls(server, ctx);
    this.registerWhoami(server, ctx);
    this.registerListProjects(server, ctx);
    this.registerListFeedback(server, ctx);
    this.registerGetPrompt(server, ctx);
    this.registerScorePrompt(server, ctx);
    this.registerGetSource(server, ctx);
    this.registerGetSourceOutline(server, ctx);
    this.registerReadSourceRange(server, ctx);
    this.registerUpdateSource(server, ctx);
    this.registerPatchSource(server, ctx);
    this.registerPublishChunked(server, ctx);
    this.registerRevertSource(server, ctx);
    this.registerTransferProjectOwnership(server, ctx);
    this.registerMarkApplied(server, ctx);
    this.registerAskClarification(server, ctx);
    this.registerWatchPrompt(server);
    this.registerSetAiStatus(server, ctx);
    this.registerWatchFeedback(server, ctx, abortSignal);
    this.registerSuggestTags(server, ctx);
    this.registerSetTags(server, ctx);
    return server;
  }

  /* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call */
  private recordUsageOnToolCalls(server: McpServer, ctx: ApiKeyContext): void {
    const registerTool = server.registerTool.bind(server);
    server.registerTool = ((name: string, config: any, handler: (...args: any[]) => any) =>
      registerTool(name, config, async (...args: any[]) => {
        const result = await handler(...args);
        try {
          await this.apiKeyService.recordUsage(ctx.keyId, JSON.stringify(result).length);
        } catch (error) {
          this.logger.warn(`recordUsage failed for key ${ctx.keyId}: ${formatErrorMessage(error)}`);
        }
        return result;
      })) as typeof server.registerTool;
  }
  /* eslint-enable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call */

  private async findProject(ctx: ApiKeyContext, input: string): Promise<ProjectAccess> {
    const project = await this.scope.resolveProject(ctx, input);
    return project ? { project } : { denied: toTextResult(projectNotFoundText(ctx, input)) };
  }

  private async findEditableProject(ctx: ApiKeyContext, input: string): Promise<ProjectAccess> {
    const access = await this.findProject(ctx, input);
    if (access.denied) return access;
    const canEdit = await this.scope.canEditProject(ctx, access.project.id);
    return canEdit ? access : { denied: toTextResult(editForbiddenText(access.project.slug)) };
  }

  private registerWhoami(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'whoami',
      {
        description:
          'Cho biết key đang đóng vai user nào + scope (project/owner/master). Dùng để chẩn đoán khi "không thấy project nào".',
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      () => toTextResult(describeKey(ctx)),
    );
  }

  private registerListProjects(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'list_projects',
      {
        description: 'Liệt kê project key này thấy được (id, slug, name, prototype_url).',
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async () => {
        const projects = await this.scope.visibleProjects(ctx);
        if (!projects.length && ctx.scope === ApiKeyScope.OWNER) return toTextResult(NO_OWNED_PROJECTS_TEXT);
        return toTextResult(projects.map(toProjectListItem));
      },
    );
  }

  private registerListFeedback(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'list_feedback',
      {
        description:
          'Liệt kê feedback pin — COMPACT (pin_id, author, text snippet, route, clarity, applied/resolved, #comments, evidence). Dùng để triage, rồi gọi get_prompt(pinIds:[...]) cho đúng các pin sẽ sửa. Args: project (id/slug/tên — fuzzy); status? ("open"=chưa VERIFIED | "resolved"=VERIFIED | "all" [default]); limit? (default 30, max 100); offset? (default 0).',
        inputSchema: {
          project: z.string(),
          status: z.enum(['open', 'resolved', 'all']).optional(),
          limit: z.number().int().positive().max(100).optional(),
          offset: z.number().int().nonnegative().optional(),
        },
        annotations: { readOnlyHint: true },
      },
      async ({ project, status, limit, offset }) => {
        const access = await this.findProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.feedback.listFeedback(access.project, { status, limit, offset }));
      },
    );
  }

  private registerGetPrompt(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'get_prompt',
      {
        description:
          'AI-ready apply-feedback prompt. By DEFAULT returns only UNRESOLVED pins, capped at 12/call so context doesn\'t overflow (projects with many pins). ⚠ TO FIX ALL FEEDBACK: this is a LOOP — handle this batch → mark_applied → then you MUST call get_prompt AGAIN with an increasing offset UNTIL the response starts with "(no pins". Do NOT stop after the first batch if the "total" field/note says more pins remain. Prefer passing pinIds (a specific subset). Does NOT include full source — read via get_source/read_source_range. Args: project; pinIds? (subset — bypasses the filter); status? ("open" [default] | "resolved" | "all"); limit? (default 12, max 50); offset? (default 0); mode? ("interactive" [default] | "auto" — auto-fix loop: NO choosers/confirmations, batch everything into ONE patch_source call with applied:[]; ALWAYS pass mode:"auto" when applying from watch_feedback).',
        inputSchema: {
          project: z.string(),
          pinIds: z.array(z.string()).optional(),
          status: z.enum(['open', 'resolved', 'all']).optional(),
          limit: z.number().int().positive().max(50).optional(),
          offset: z.number().int().nonnegative().optional(),
          mode: z.enum(['interactive', 'auto']).optional(),
        },
        annotations: { readOnlyHint: true },
      },
      async ({ project, pinIds, status, limit, offset, mode }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(
          await this.feedback.getPrompt(access.project, { pinIds, status, limit, offset, mode }),
        );
      },
    );
  }

  private registerScorePrompt(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'score_prompt',
      {
        description: 'Scorecard ASCII chất lượng prompt (5 trục) cho project. Args: project (id/slug/tên).',
        inputSchema: { project: z.string() },
        annotations: { readOnlyHint: true },
      },
      async ({ project }) => {
        const access = await this.findProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.feedback.scorePrompt(access.project));
      },
    );
  }

  private registerGetSource(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'get_source',
      {
        description:
          'HTML source live của prototype (version APPROVED gần nhất). Args: project (id/slug/tên).',
        inputSchema: { project: z.string() },
        annotations: { readOnlyHint: true },
      },
      async ({ project }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        const html = await this.source.getCurrentHtml(access.project);
        return toTextResult(html ?? missingLiveSourceText(access.project.slug));
      },
    );
  }

  private registerGetSourceOutline(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'get_source_outline',
      {
        description:
          'Tóm tắt cấu trúc HTML (tag tree + class index + section byte offsets) — dùng thay get_source khi file lớn, chỉ cần map cấu trúc. Args: project, depth? (1-6, default 4), top_classes? (default 30).',
        inputSchema: {
          project: z.string(),
          depth: z.number().int().min(1).max(6).optional(),
          top_classes: z.number().int().min(0).max(80).optional(),
        },
        annotations: { readOnlyHint: true },
      },
      async ({ project, depth, top_classes }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        const html = await this.source.getCurrentHtml(access.project);
        if (!html) return toTextResult(missingLiveSourceText(access.project.slug));
        return toTextResult(describeOutline(access.project.slug, buildOutline(html, depth, top_classes)));
      },
    );
  }

  private registerReadSourceRange(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'read_source_range',
      {
        description:
          'Đọc 1 byte-slice của source (khi file quá lớn để nạp hết). Args: project, offset? (default 0), length? (default 32768, max 32768). Trả {chunk,total_size,has_more}.',
        inputSchema: {
          project: z.string(),
          offset: z.number().int().nonnegative().optional(),
          length: z.number().int().positive().max(MAX_CHUNK_BYTES).optional(),
        },
        annotations: { readOnlyHint: true },
      },
      async ({ project, offset, length }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        const html = await this.source.getCurrentHtml(access.project);
        if (!html) return toTextResult(missingLiveSourceText(access.project.slug));
        const range = this.source.readRange(html, offset, length);
        return toTextResult(
          `offset=${range.offset} length=${range.length} total=${range.total_size} has_more=${range.has_more}\n---\n${range.chunk}`,
        );
      },
    );
  }

  private registerUpdateSource(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'update_source',
      {
        description:
          'Publish full HTML đã sửa → tạo Version DRAFT mới. PREFER patch_source cho file lớn. Server từ chối placeholder / co file >50% / ≥50KB (trừ khi force). ⚠ CHỐT SỔ: PREFER truyền applied:[{pin_id, summary}] ngay tại đây (publish + mark_applied trong CÙNG 1 call) thay vì gọi mark_applied riêng. Args: project, html, force?, applied?.',
        inputSchema: {
          project: z.string(),
          html: z.string(),
          force: z.boolean().optional(),
          applied: z.array(appliedItemSchema).optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      },
      async ({ project, html, force, applied }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.apply.updateSource(access.project, { html, force, applied }));
      },
    );
  }

  private registerPatchSource(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'patch_source',
      {
        description:
          '**Tool publish mặc định** — find/replace server-side, atomic, payload nhỏ (hợp mọi model). Áp lên source LIVE hiện tại rồi tạo Version DRAFT mới. Mỗi `find` phải khớp đúng `count` (default 1) — kèm ngữ cảnh để duy nhất. dry_run:true để xem trước. ⚠ CHỐT SỔ: PREFER truyền applied:[{pin_id, summary}] ngay tại đây (patch + mark_applied trong CÙNG 1 call, ít prompt hơn) thay vì gọi mark_applied riêng — bỏ qua khi dry_run. Args: project, edits:[{find,replace,count?}], dry_run?, force?, applied?.',
        inputSchema: {
          project: z.string(),
          edits: z
            .array(
              z.object({
                find: z.string().min(1, 'find không được rỗng'),
                replace: z.string(),
                count: z.number().int().positive().optional(),
              }),
            )
            .min(1, 'cần ≥1 edit')
            .max(50, 'tối đa 50 edits/lần'),
          dry_run: z.boolean().optional(),
          force: z.boolean().optional(),
          applied: z.array(appliedItemSchema).optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      },
      async ({ project, edits, dry_run, force, applied }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(
          await this.apply.patchSource(access.project, { edits, dryRun: dry_run, force, applied }),
        );
      },
    );
  }

  private registerPublishChunked(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'publish_chunked',
      {
        description:
          'Publish theo từng mảnh cho file rất lớn (khi patch_source không khả thi). Luồng: start → append (≤32KB mỗi lần) → commit (ghép + tạo DRAFT) / cancel. ⚠ CHỐT SỔ: commit hỗ trợ applied:[{pin_id, summary, interpretation?}] như patch_source — publish + mark_applied trong CÙNG 1 call. Args: project, action, session_id?, chunk?, force?, applied? (chỉ dùng ở commit).',
        inputSchema: {
          project: z.string(),
          action: z.enum(['start', 'append', 'commit', 'cancel']),
          session_id: z.string().optional(),
          chunk: z.string().optional(),
          force: z.boolean().optional(),
          applied: z.array(appliedItemSchema).optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      },
      async ({ project, action, session_id, chunk, force, applied }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(
          await this.apply.publishChunked(access.project, {
            action,
            sessionId: session_id,
            chunk,
            force,
            applied,
          }),
        );
      },
    );
  }

  private registerRevertSource(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'revert_source',
      {
        description:
          'Không có version_id → liệt kê các version của project. Có version_id → tạo DRAFT mới từ HTML+CSS của version đó (khôi phục). Args: project, version_id?.',
        inputSchema: { project: z.string(), version_id: z.string().optional() },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      },
      async ({ project, version_id }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.apply.revertSource(access.project, version_id));
      },
    );
  }

  private registerTransferProjectOwnership(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'transfer_project_ownership',
      {
        description:
          'Chuyển quyền sở hữu project sang user khác (theo email). Chỉ owner hiện tại hoặc master key. Args: project (id/slug/tên), new_owner_email.',
        inputSchema: { project: z.string(), new_owner_email: z.string().email() },
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
      },
      async ({ project, new_owner_email }) => {
        const access = await this.findProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.scope.transferProjectOwnership(ctx, access.project, new_owner_email));
      },
    );
  }

  private registerMarkApplied(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'mark_applied',
      {
        description:
          'Sau khi sửa: đánh dấu các pin đã xong → status APPLIED + lưu tóm tắt thay đổi (comment) + flip live indicator sang "applied". GỌI khi hoàn tất từng feedback — hoặc gọn hơn: truyền applied:[...] ngay trong patch_source/update_source. Each item may carry an optional `interpretation` (one-line "what I understood"); when present the stored comment is formatted EXACTLY as two lines "Understood: <interpretation>" then "Applied: <summary>". Args: project, items:[{pin_id, summary (≥10 chars, concrete — not "ok"/"done"), interpretation? }].',
        inputSchema: {
          project: z.string(),
          items: z.array(appliedItemSchema).min(1, 'items không được rỗng'),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ project, items }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.apply.markApplied(access.project, items));
      },
    );
  }

  private registerAskClarification(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'ask_clarification',
      {
        description:
          'Ask the reviewer ONE focused question when a pin is genuinely ambiguous or below the clarity bar — use this INSTEAD of guessing a change. Posts `question` as a comment on the pin thread and parks the pin as NEEDS_INFO (the live widget shows it is waiting for the reviewer). The stale watchdog leaves NEEDS_INFO pins alone (they wait indefinitely); the moment a human replies, the pin auto-re-queues so watch_feedback / the auto-fix loop surface it again with the answer. Do NOT edit the pin until it comes back. Args: project (id/slug/name), pin_id, question.',
        inputSchema: {
          project: z.string(),
          pin_id: z.string(),
          question: z
            .string()
            .min(5, 'question too short — ask something specific')
            .max(500, 'question ≤500 chars'),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ project, pin_id, question }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.feedback.askClarification(access.project, pin_id, question));
      },
    );
  }

  private registerWatchPrompt(server: McpServer): void {
    server.registerPrompt(
      'watch',
      {
        title: 'Watch feedback & auto-fix',
        description:
          'Start the unattended auto-fix loop: long-poll for new feedback, fix each batch in a fresh sub-agent, repeat. Args: project (slug or name).',
        argsSchema: { project: z.string().describe('Project slug or name') },
      },
      ({ project }) => ({
        messages: [
          { role: 'user' as const, content: { type: 'text' as const, text: buildWatchPromptText(project) } },
        ],
      }),
    );
  }

  private registerSetAiStatus(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'set_ai_status',
      {
        description:
          'Cập nhật trạng thái AI hiển thị LIVE trên widget cho người đang xem (chấm nhấp nháy + text). GỌI NGAY khi bắt đầu nhận 1 pin: set_ai_status(project, pin_id, "working") — để người góp ý thấy AI đang làm trong vài giây thay vì chờ mù. Dùng "finishing" ngay trước khi publish xong. (mark_applied tự set "applied" — KHÔNG BAO GIỜ tự set "applied"; chỉ set "failed" khi bỏ cuộc.) note? = dòng tiến độ thật cho người góp ý (vd "Đang sửa layout…"). Args: project, pin_id, status: queued|working|finishing|applied|failed, note? (≤200).',
        inputSchema: {
          project: z.string(),
          pin_id: z.string(),
          status: z.enum(['queued', 'working', 'finishing', 'applied', 'failed']),
          note: z.string().max(200).optional(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ project, pin_id, status, note }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.feedback.setAiStatus(access.project, pin_id, status, note));
      },
    );
  }

  private registerWatchFeedback(server: McpServer, ctx: ApiKeyContext, abortSignal: AbortSignal): void {
    server.registerTool(
      'watch_feedback',
      {
        description:
          'Long-poll chờ feedback MỚI (vòng lặp auto-fix). Giữ connection tới khi có comment người dùng mới (root pin HOẶC reply, sau cursor `since`) rồi trả về, hoặc hết max_wait → event:"timeout". Workflow: watch_feedback → có items: get_prompt(pinIds:[...]) → sửa source (giữ tag balanced) → mark_applied / applied:[] trong patch_source → gọi LẠI watch_feedback(project, since:<cursor trả về>). LẶP MÃI để comment trên web tự được xử lý, không copy-paste. TIP: xử lý mỗi batch trong sub-agent MỚI (Task tool) nếu client có — context session watch giữ phẳng. LƯU Ý: CHỈ trả về pin AUTO-FIX-ELIGIBLE — project bật allowAutoFix VÀ người ghim đã opt-in (autoFix=true); pin bấm "Thử lại" (aiStatus=queued) cũng vào (re-consent). Pin chưa opt-in KHÔNG được auto-fix. Args: project; since? (ISO ts — bỏ qua = từ BÂY GIỜ, chỉ bắt comment sắp tới); max_wait? (giây giữ connection, default 45, max 50).',
        inputSchema: {
          project: z.string(),
          since: z.string().optional(),
          max_wait: z.number().int().positive().max(WATCH_MAX_WAIT_SECONDS).optional(),
        },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      },
      async ({ project, since, max_wait }) => {
        const access = await this.findProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(
          await this.feedback.watchFeedback(access.project, { since, maxWaitSeconds: max_wait }, abortSignal),
        );
      },
    );
  }

  private registerSuggestTags(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'suggest_tags',
      {
        description:
          'Gợi ý intent-tag (read-only) cho 1 pin từ nội dung feedback + element đã ghim. Args: project (id/slug/tên), pin_id.',
        inputSchema: { project: z.string(), pin_id: z.string() },
        annotations: { readOnlyHint: true },
      },
      async ({ project, pin_id }) => {
        const access = await this.findProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.feedback.suggestTags(access.project, pin_id));
      },
    );
  }

  private registerSetTags(server: McpServer, ctx: ApiKeyContext): void {
    server.registerTool(
      'set_tags',
      {
        description:
          'Ghi intent-tags cho 1 pin vào DB (disambiguation cho AI khi sửa). Args: project (id/slug/tên), pin_id, tags[] (id tag hợp lệ).',
        inputSchema: { project: z.string(), pin_id: z.string(), tags: z.array(z.string()).max(10) },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ project, pin_id, tags }) => {
        const access = await this.findEditableProject(ctx, project);
        if (access.denied) return access.denied;
        return toTextResult(await this.feedback.setIntentTags(access.project, pin_id, tags));
      },
    );
  }
}
