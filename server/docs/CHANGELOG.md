# CHANGELOG — sarus.server

> Mỗi feature/đợt port từ bản cũ (feedback-saas / gamma) → ghi 1 mục ở đây: **why · how · file · verify**.
> Phân tích parity tổng thể: [`PARITY-GAP.md`](./PARITY-GAP.md). Mục tiêu: **chỉ additive — không đổi cấu trúc hiện tại**, bê cái tốt từ bản cũ theo đúng pattern sarus.

---

## 1. Ops endpoints: `GET /health` + `GET /auth/me` (2026-06-08)

**Why:** Hai gap so với gamma (xem PARITY-GAP §Ops): (1) chưa có healthcheck cho deploy/docker/uptime; (2) chưa có `/auth/me` — widget/client cần để biết "đang đăng nhập là ai" (tiền đề cho comment-identity B2/B3 sau này).

**How (additive, đúng pattern):**

- `GET /health` — `@isPublish()`, ping DB bằng `SELECT 1` → `{status:'ok', db:'up'|'down'}`. File: `src/app.controller.ts`, `src/app.service.ts` (inject `PrismaService`, đã `@Global`).
- `GET /auth/me` — authed (global `AuthenticationGuard`), `@ActiveUser('userId')` → `authService.getMe`. File: `src/auth/auth.controller.ts`, `src/auth/auth.service.ts`.
- **Strip secret đúng pattern repo:** thêm `SharedUserRepository.findUniquePublic` dùng Prisma `omit:{password,totpSecret}` (giống `createUser`). KHÔNG dựa vào `@ZodSerializerDto` — **`ZodSerializerInterceptor` chưa đăng ký global** nên DTO không strip (đã verify: bản đầu leak `password` hash + `totpSecret`, đã vá).

**Verify:**

- `yarn lint` / `yarn format` / `npx tsc -b --noEmit` EXIT 0 · `yarn build` EXIT 0.
- Live (:3100): `GET /health` → `200 {status:ok,db:up}`; `GET /auth/me` Bearer → `200`, response **chỉ 9 field công khai** (không password/totpSecret); no-token → `401`.

**Migration:** không cần.

---

## 2. Docker: vá để image build được + phát hiện blocker prod-build (2026-06-08)

**Why:** Bật "preview bản docker" → `docker build` fail. Điều tra: 3 bug **pre-existing** trong Dockerfile/build (không liên quan feature §1).

**Fix (Dockerfile + .dockerignore):**

- `RUN corepack enable` ở stage `base` — repo dùng **yarn 4.16 qua corepack**, container trước chạy yarn 1.22 → chết ở field `packageManager`.
- `yarn install --frozen-lockfile` → `--immutable` (cú pháp yarn 4); COPY thêm `.yarnrc.yml` (nodeLinker).
- Thêm **`.dockerignore`** (loại `node_modules`, `.git`, `dist`, `generated`, `.env`) — trước thiếu nên `COPY . .` đè `node_modules` darwin của host vào alpine.
- Runner COPY thêm `generated/` (Prisma client) — trước thiếu → runtime không tìm thấy client.
- Kết quả: `docker build` **EXIT 0**.

**⚠ BLOCKER còn lại (pre-existing, repo-wide — chưa vá):**

- Container **crash khi chạy**: `Cannot find module './internal/class.ts'` từ `dist/generated/prisma/client.js`.
- Gốc: generator `provider = "prisma-client"` (Prisma 7 mới) emit TS với import đuôi `.ts`; nest tsc compile `generated/` vào `dist/` nhưng **không rewrite `.ts`→`.js`** (thiếu `rewriteRelativeImportExtensions`, hoặc generator cần `importFileExtension`).
- Hệ quả: **mọi `yarn start:prod` / docker run đều hỏng** (kể cả trước feature này). `yarn dev` (ts watch) KHÔNG dính nên dev local vẫn chạy.
- **Hướng fix (cần chốt):** (a) prisma generator `importFileExtension="js"`, hoặc (b) tsconfig `rewriteRelativeImportExtensions: true`, hoặc (c) loại `generated/` khỏi tsc build + `prisma generate` ở runtime. Đụng build config → để follow-up riêng, không gộp vào PR feature.

**Verify:** `docker build` EXIT 0; `docker run` → crash (blocker trên). Dev local (:3100) chạy bình thường.

---

## 3. Project list: feedback stats per project (2026-06-08)

**Why:** Card project ở gamma hiện "N chưa apply · N pin · N auto-fix · N cần quyết". Sarus `GET /projects` trước chỉ trả project + relations, không có số liệu → card không hiện được. Bổ sung stats (additive).

**How:** `ProjectRepository.statsForProjects(ids)` — 2 query `groupBy` (KHÔNG N+1): pin theo `[projectId, status]` + version `status=REVIEW` theo `projectId`. Bucket sarus-native: `open`=pin∈{OPEN,IN_PROGRESS,REOPENED} · `total`=mọi pin · `auto`=pin∈{APPLIED,VERIFIED} · `decide`=version REVIEW. `ProjectService.list` gắn `stats` vào mỗi project. `ProjectWithRelationsSchema` thêm field `stats` (optional — chỉ list tính).

**Files:** `src/project/project.repo.ts` (statsForProjects), `project.service.ts` (list), `project.model.ts` (schema).
**Verify:** `npx tsc -b --noEmit` EXIT 0; `GET /projects` trả `stats:{open,total,auto,decide}` cho từng project (live :3100). Không cần migration.

---

## 4. Workspace list: project preview for mosaic card (2026-06-08)

**Why:** Workspace card kiểu Figma cần lưới 2×2 thumbnail project. `GET /workspaces` trước chỉ trả `projectCount` → client không có project để render mosaic.

**How (additive):** `workspaceInclude` (workspace.repo.ts) thêm `projects: { select:{id,slug,name,thumbnail}, orderBy:{updatedAt:desc}, take:4 }`. `toResponse` đã spread `...rest` nên `projects` tự chảy ra. `WorkspaceWithMembersSchema` thêm field `projects` (optional). Không cần migration.

**Verify:** `tsc -b` EXIT 0; `GET /workspaces` trả `projects[]` (≤4) mỗi workspace.

---

## 5. MCP moat: suggest_tags + set_tags + persist intent_tags (2026-06-08)

**Why:** Gamma có 17 MCP tool; sarus 14 — thiếu `suggest_tags`/`set_tags` (auto-tag để AI fix trúng) + chưa persist tag (MCP & dashboard không chung nguồn). `claim_project` skip (sarus project luôn có owner, không có orphan).

**How:** Migration `Pin.intentTags Json?` (`add_pin_intent_tags`). `pinRepo.setIntentTags`. 2 MCP tool (mcp.server.ts) dùng `suggestTags`/`TAG_BY_ID` đã có trong prompt: `suggest_tags(project,pin_id)` read-only trả gợi ý (id+label+group); `set_tags(project,pin_id,tags[])` lọc tag hợp lệ → ghi DB. `list_feedback` thêm `intent_tags`.

**Verify:** `tsc -b`/`yarn build` EXIT 0; MCP SDK client e2e (OWNER key): tools/list có suggest_tags+set_tags; set_tags ghi ["size-up","color"] (bỏ tag lạ); list_feedback persist. 16/17 tool (claim_project N/A).

---

## 6. Storage: MinIO + image upload + Pin/Comment imageUrl (2026-06-08)

**Why:** Paste-image feedback (gamma widget) cần upload ảnh → URL lưu trên pin/comment. Sarus thiếu: object storage chạy (MinIO intended nhưng thiếu trong compose), `uploadImage`, endpoint upload, field ảnh.

**How (khớp contract bản cũ `/api/upload`):**

- **docker-compose**: thêm `minio` (9000/9001) + `minio-init` (mc tạo bucket `sarus` + public-read).
- **StorageService**: hỗ trợ `S3_ENDPOINT`+`forcePathStyle` (MinIO) + `uploadImage(dataUrl)` decode base64 → PutObject → public URL.
- **`POST /upload` {dataUrl}→{url}** (`storage/upload.controller.ts`). `main.ts` nâng body limit 12mb cho ảnh base64.
- Migration `add_image_url_to_pin_comment`: `Pin.imageUrl` + `PinComment.imageUrl`. DTO `CreatePin/CreateComment` nhận `imageUrl`; service+repo persist; PinSchema/PinCommentSchema trả về.

**Verify (e2e local):** `docker compose up` tạo bucket; `POST /upload` (1px png) → MinIO URL, fetch URL = 200 (public); tạo pin `imageUrl` → persist + trả về. `tsc -b`/`yarn build` EXIT 0.

## 7. Invites: link tham gia reusable + mời bằng email (2026-06-08)

**Why:** Bản cũ (gamma) có "Mời bằng email" cho cả user CHƯA có account + "Link tham gia / Copy link" reusable. Sarus thiếu hẳn bảng invites; `inviteMember` còn THROW nếu user chưa tồn tại → không mời được người mới.

**How (khớp cơ chế gamma `invites` table + `/invite/<token>`):**

- **Prisma `Invite`** (model + migration `add_invites`): `email?` (null cho link), `role`, `status` (pending|accepted|revoked), `token @unique`, `isLink`, `invitedBy?`, `acceptedAt?`, `acceptedUserId?`. Relation `Workspace.invites`.
- **`inviteMember`** (sửa, additive): user đã có account → thêm member ngay; CHƯA có → tạo invite pending (chống trùng email → 422). Response đổi sang `{ member, invite }` (đúng 1 non-null).
- **`POST /workspaces/:id/link` {role?}** → get-or-create 1 invite `isLink=true`, trả `{token, url, role}` (URL = `FRONTEND_URL/invite/<token>`). Owner-only.
- **`POST /workspaces/invites/accept` {token}** → link invite: reusable, idempotent (không đánh dấu accepted, không tạo member trùng); email invite: thêm member + `status=accepted`. Trả `{workspaceId}` để client redirect.
- **`GET /workspaces/:id/invites`** → list email-invite đang pending. Owner-only.
- Token = `randomBytes(18).hex`. Role link mặc định `COMMENTER`.

**Verify (e2e local, script + psql):** 2 user thật (register qua OTP) → A tạo link (gọi 2 lần = cùng token ✓) → B accept → thành COMMENTER member; re-accept idempotent (memberCount=2); A mời ghost email (chưa account) → `member:null` + pending invite; mời lại = 422; ghost register + accept email-invite → thành member, invite `status=accepted`; stranger GET workspace = 403; token sai = 404. `tsc -b`/lint EXIT 0.

## 8. Invites polymorphic: project-level join-link + generic accept (2026-06-09)

**Why:** Mọi chỗ invite member phải có Link tham gia (cậu chủ). Trước chỉ workspace có; project invite vẫn throw nếu user chưa có account + không có link.

**How:**

- **Invite polymorphic**: `workspaceId` → nullable, thêm `projectId?` + relation `Project.invites` (migration `invite_polymorphic_project`). 1 invite scope theo workspace HOẶC project.
- **InviteModule** (`src/invite/`): `POST /invites/accept` generic — token → branch workspace/project, thêm member đúng nơi, trả `{type, workspaceId?, projectId?, slug?}` cho client redirect. Dùng PrismaService trực tiếp (không coupling module). Link reusable idempotent; email 1 lần.
- **Project**: mirror workspace — `inviteMember` (có account → member; chưa → pending invite, trả `{member, invite}`), `POST /projects/:id/link` (get-or-create), `GET /projects/:id/invites`. ProjectMemberRole ⊂ WorkspaceRole nên dùng chung role.
- workspace `acceptInvite` cũ guard null (giữ back-compat); client chuyển sang `/invites/accept`.

**Verify (e2e script + psql):** project link get-or-create same token; user B accept → COMMENTER member; ghost email (chưa account) → member:null + pending; ghost register + accept → member + status=accepted; bad token 404. `tsc -b` 0 + lint sạch.

## 9. Edit feedback text (author/owner) (2026-06-09)

**Why:** Bản cũ cho tác giả/owner sửa nội dung feedback ("Sửa"). Sarus chỉ có đổi status + xoá, không sửa text.

**How:** `PATCH /pins/:id {text}` → `PinService.updateText` (quyền: tác giả pin hoặc OWNER project, mirror updateStatus) → `PinRepository.updateText` + broadcast realtime. Schema `UpdatePinTextBodySchema` (1–2000 ký tự).

**Verify:** `tsc -b` 0 + lint sạch; route live (401 khi chưa auth).

## 10. Comment sửa + xoá (feedback panel parity) (2026-06-09)

**Why:** Feedback panel bản cũ cho mỗi comment có nút sửa/xoá; sarus chỉ thêm + hiển thị.

**How (additive trên pin module):** `PATCH /comments/:id {text}` + `DELETE /comments/:id` → `PinService.updateComment`/`deleteComment` (quyền: tác giả comment hoặc OWNER project, qua `findCommentById` + AccessService). Repo thêm `findCommentById`/`updateComment`/`deleteComment`. Reuse `UpdatePinTextBodyDTO`.

**Verify:** `tsc -b` 0 + lint sạch; route live (401 chưa auth).

## 11. Pin tags (chips) qua REST (feedback panel parity) (2026-06-09)

**Why:** Panel bản cũ có TAGS chips (Remove + Add tag). Sarus có `Pin.intentTags` (MCP set_tags) nhưng REST không expose + không sửa được từ dashboard.

**How (additive):** `PinSchema` expose `intentTags`; `PATCH /pins/:id/tags {tags[]}` → `PinService.setTags` (chuẩn hoá trim/unique, quyền tác giả pin hoặc OWNER) reuse `pinRepository.setIntentTags` + broadcast realtime.

**Verify:** `tsc -b` 0 + lint sạch; route live (401).

## 12. Comment "update" note: ✓ applied ở v{n} (feedback panel parity) (2026-06-09)

**Why:** Panel cũ hiện note "✓ applied v1 · <tóm tắt>" khi AI/editor apply feedback ở 1 version. Sarus chỉ có comment thường.

**How:** `PinComment.kind` ('comment'|'update') + `versionLabel` (migration `comment_kind_update`). MCP `mark_applied` đã tạo comment "AI agent" → giờ `kind='update'` + `versionLabel=v{n}` (version mới nhất). PinCommentSchema + repo.createComment expose kind/versionLabel.

**Verify:** `tsc -b` 0 + lint sạch.

## 13. Prompt signals: auto-pick tags (tối ưu điểm) (2026-06-09)

**Why:** Dashboard cần "auto-select tag để điểm prompt tốt nhất". Server đã có `autoTags()` (greedy maximize) nhưng chưa expose.

**How:** `GET /projects/:id/prompt/signals` thêm field `auto` mỗi pin = `autoTags(v)` (chọn ≤4 tag tăng overall, tránh cặp xung đột). Scoring 5 chiều (clarity/target/evidence/scope/action) + taxonomy đã là port y hệt gamma từ trước → coverage đầy đủ.

**Verify:** `tsc -b` 0.

## 14. Prompt build: per-pin score (UX dễ thấy tác động tag) (2026-06-09)

**Why:** Overall là trung bình các pin chọn → tag 1 pin trong nhiều pin nhúc rất ít, trông như "không đổi". Cần điểm riêng từng pin.

**How:** `build` trả thêm `perPin: {pinId: overall}` (scorePrompt từng pin). Dashboard hiện badge điểm mỗi pin trong tag-picker → gắn tag pin nào, số pin đó nhảy rõ.

**Verify:** `tsc -b` 0 + lint sạch.

## 15. Prototype bridge: ẩn/hiện pin dots (2026-06-09)

**Why:** Feedback panel cần toggle "Ẩn các pin dots trên trang (để xem prototype sạch)" như gamma.

**How:** Bridge thêm `dotsHidden` + message `setDotsVisible {value}` → set `display` mọi marker; marker mới tạo lúc đang ẩn cũng tôn trọng state.

**Verify:** `tsc -b` 0, eslint bridge sạch.

## 16. mark_applied: tên agent = "Markloop Agent" (2026-06-09)

**Why:** Update-note nên ghi rõ "Markloop Agent", không phải "AI agent".

**How:** `mark_applied` set `authorName: 'Markloop Agent'` cho comment kind='update'.

**Verify:** `tsc -b` 0.

## 17. Pin/comment: ẩn danh + nhiều ảnh + SPA-scope dot (2026-06-09)

**Why:** Port tiếp gamma: gửi feedback/reply ẩn danh dù đã đăng nhập; đính nhiều ảnh/pin&comment; ẩn pin dot khi element không còn trên route (SPA).

**How:**

- Schema create-pin + create-comment: thêm `anonymous?: boolean`; relax `imageUrl` (bỏ `.url()`, max 8000) để chứa nhiều URL nối '\n'. Service: anonymous → authorId=null, authorName='Ẩn danh'.
- Bridge `positionPin`: element không resolve → ẩn dot (orphan-scope); thêm MutationObserver(body) re-eval khi DOM swap (SPA route).

**Verify:** `tsc -b` 0. Smoke: anon pin/comment → authorId null + "Ẩn danh"; imageUrl 2 dòng OK.

## 18. fetchHtml: cho phép URL storage của chính app (2026-06-10)

**Why:** SSRF guard chặn `localhost` làm MỌI project nguồn HTML (MinIO local, S3_PUBLIC_URL=localhost:9000) hiện "Không tải được prototype từ nguồn" ở local dev.

**How:** `isOwnStorageUrl` — URL prefix khớp `S3_PUBLIC_URL` thì bỏ qua guard (vẫn giữ timeout + size cap + redirect validate). URL ngoài giữ nguyên guard.

**Verify:** `tsc -b` 0; prototype HTML-source từ MinIO trả 406KB đủ script thay vì trang lỗi.

## 19. CSP: nonce cho script của prototype HTML chính chủ (2026-06-10)

**Why:** CSP `script-src 'nonce-…'` chỉ cho bridge chạy → mọi prototype nguồn HTML/AI có JS (kể cả flow upload/paste/AI-publish của chính app) đều trắng trang.

**How:** `getPrototypeHtml`: nguồn ≠ URL → gắn nonce vào mọi `<script>` của prototype (regex, bỏ qua tag đã có nonce) trước khi injectBridge. Nguồn URL ngoài giữ nguyên (sanitize gỡ script + CSP chặn).

**Verify:** `tsc -b` 0; prototype demo 6/6 script tag có nonce khớp CSP header, render đủ nội dung.
