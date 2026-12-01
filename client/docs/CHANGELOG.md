# CHANGELOG — sarus.client

> Mỗi feature/đợt port từ bản cũ (gamma/feedback-saas) → 1 mục: why · how · file · verify.
> Nguyên tắc: **additive, không đổi cấu trúc**, đúng pattern client hiện tại.

---

## 1. Rename field "Slug" → "Link Review" (2026-06-08)

**Why:** Người dùng không hiểu "Slug"; đây thực chất là link review của project (`/p/<slug>`). Đổi label cho rõ. Hành vi auto-generate + cho sửa tay ĐÃ có sẵn (state `slugTouched` trong `projects.tsx`: tự `slugify(name)` đến khi user gõ tay) → chỉ đổi nhãn, không đổi logic.

**How (chỉ i18n, không đụng form logic):** đổi `projects.dialog.slug` + 2 nơi khác từ "Slug"/"Đường dẫn (slug)" → **"Link Review"** ở `src/i18n/locales/{en,vi}.ts`; copy liên quan ("...slug link..." → "...review link...", "Enter a name and slug" → "...review link").

**Verify:** `yarn build` (tsc -b && vite build) EXIT 0; không còn label "Slug" nào trong locale.

---

## 2. Project card: feedback stats line + status dot (2026-06-08)

**Why:** Port card stats từ gamma — mỗi card hiện "N chưa apply · N pin · N auto-fix · N cần quyết" + chấm trạng thái (xám=chưa có feedback, xanh=done, vàng=còn open).

**How:** `ProjectCard` (`src/pages/projects.tsx`) đọc `project.stats` (do `GET /projects` trả về — xem server CHANGELOG §3) render dòng stats; `empty=!total`, `done=open===0 && total>0`. Thêm field `stats?: ProjectStats` vào type `Project` (`projectService.ts`) + i18n keys `projects.stat.{none,unapplied,pin,autofix,decide}` (en+vi).

**Verify:** `yarn build` EXIT 0. Live: card đọc stats; project chưa có pin → "Chưa có feedback".

---

## 3. Workspace card: 2×2 project mosaic (Figma-style) (2026-06-08)

**Why:** Port workspace card từ gamma — mỗi card hiện lưới 2×2 preview project trong workspace thay vì thanh gradient + icon.

**How:** `WorkspaceCard` (`src/pages/workspaces.tsx`) render mosaic từ `workspace.projects` (server §4): mỗi cell = thumbnail `<img>` nếu có, else gradient + tên project; ô trống = muted; workspace 0 project → giữ placeholder Building2. Thêm `projects?` + type `WorkspaceProjectPreview` vào `Workspace` (workspaceService.ts).

**Verify:** `yarn build` EXIT 0. Live: Demo Workspace hiện 3 ô project (gradient+tên, chưa có thumbnail), ThienAn (0) → Building2.

---

## 4. Workspace detail header: switcher + attach project + invite + create (2026-06-08)

**Why:** Header workspace-detail quá sơ sài so với gamma (chỉ tên + counts). Bổ sung các action gamma có.

**How (client-only, backend đã sẵn):** `src/pages/workspace-detail.tsx`:

- **Switcher**: tên workspace → DropdownMenu liệt kê mọi workspace (fetch `workspaceService.list`) → navigate; có "Tạo workspace mới".
- **Member avatars** (AvatarStack) ở header phải.
- **"Thêm project có sẵn"**: Select các project độc lập (workspaceId=null) → `projectService.update(pid,{workspaceId})` gắn vào (PATCH đã hỗ trợ sẵn).
- **"Mời"** → InviteMemberDialog (đã có). **"Create Project"** → reuse `CreateProjectDialog` (export từ projects.tsx, thêm prop `defaultWorkspaceId` preset workspace hiện tại).
- i18n `workspaceDetail.{switchWorkspace,newWorkspace,attachPlaceholder,attach*,invite,createProject}` (en+vi).

**Verify:** `yarn build` EXIT 0.

---

## 5. Projects: sort dropdown (recent / name / pins) (2026-06-08)

**Why:** Gamma có sort "Mới nhất / Tên / Nhiều pin"; sarus dashboard chỉ filter visibility.

**How (client-only):** `projects.tsx` thêm state `sortBy` + Select; `filtered` memo sort theo recent (updatedAt desc) / name (localeCompare) / pins (`stats.total`). i18n `projects.sort.{recent,name,pins}` (en+vi).

**Verify:** `yarn build` EXIT 0.

---

## 6. Project card actions: copy review link + rename (2026-06-08)

**Why:** Gamma card có "Đổi tên" + copy link; sarus chỉ có Open + Delete.

**How (client-only):** `ProjectActions` (projects.tsx) thêm **Copy review link** (`navigator.clipboard` → `origin/p/<slug>`) + **Rename** (dialog → `projectService.update(id,{name})`). i18n `projects.copyLink/rename/renameTitle` + `projects.toast.copied/renamed/renameFail` (en+vi).

**Verify:** `yarn build` EXIT 0.

---

## 7. Feedback: paste image into compose + render (2026-06-08)

**Why:** Bản cũ cho dán ảnh vào feedback; sarus chưa. Khớp flow gamma (paste → upload → URL).

**How:** `pinService.uploadImage(dataUrl)` → `POST /upload`; `CreatePinPayload.imageUrl` + Pin/PinComment type thêm `imageUrl`. `FeedbackComposer` (public-preview.tsx): `onPaste` đọc ảnh clipboard → FileReader dataURL → upload → preview thumbnail (+ nút xoá) → gửi kèm `imageUrl`. PinDrawer render `pin.imageUrl` (click = mở ảnh full).

**Verify:** `yarn build` EXIT 0; server e2e đã verify upload→MinIO + pin persist (server CHANGELOG §6). Còn lại (follow-up): paste ở reply composer + panel project-detail.

---

## 8. Settings: MCP Guide (prompt cards + tips) (2026-06-08)

**Why:** Port "MCP guide" hữu ích từ bản cũ (Avada Analytics) — nhưng custom cho domain feedback/prototype-review thay vì shop Shopify.

**How (client-only):** `components/mcp-guide.tsx` render dưới AI-keys ở Settings: lệnh connect (`claude mcp add ... ${API}/mcp --header x-api-key`), lưới prompt mẫu copy được (xem/gom feedback · sửa+mark_applied · suggest/set_tags · đọc source lớn · whoami · score_prompt), + tips (dùng slug, triage trước, luôn mark_applied, gắn tag). CopyButton có trạng thái copied.

**Verify:** `yarn build` EXIT 0.

## 9. Avatar: màu deterministic theo tên (hết 1-màu cố định) (2026-06-08)

**Why:** Avatar user/member đang dùng `hue` cố định (hardcode `264` ở nav-user/settings) → mọi avatar 1 màu xanh tím giống nhau, không phân biệt được người. Bản cũ (gamma `LetterAvatar`) hash tên → palette 12 màu vivid, mỗi người đọc 1 màu nhất quán ở mọi nơi.

**How (port gamma, client-only):**

- `lib/utils.ts`: thêm `avatarColorFor(name)` — `hashString(name) % 12` → palette 12 màu vivid (violet/blue/cyan/emerald/lime/amber/orange/red/pink/indigo/teal/purple), legible-on-white ở AA.
- `UserAvatar`: bỏ prop `hue` (breaking nội bộ), tự suy màu từ `name` → `backgroundColor` solid + `text-white`. Tự fix mọi call site.
- `AvatarStack`: đổi từ oklch soft theo `p.hue` sang `avatarColorFor(p.name)` solid + chữ trắng (đồng bộ identity color với UserAvatar).
- Gỡ `hue=` ở 10 call site (nav-user, settings, public-preview, inbox, project-detail, workspace-detail) + biến `authorHue` thừa.

**Verify:** `tsc -b` + lint (file đã sửa) sạch; `yarn build` EXIT 0. Mỗi tên → 1 màu cố định khác nhau.

## 10. Workspace sharing + switcher + global header (parity rebuild) (2026-06-08)

**Why:** Audit phát hiện loạt lỗi FLOW so với bản cũ (gamma): "Tạo workspace mới" chỉ navigate đi (không modal + không mở WS mới); avatar to đè nhau (decor) không click được; thiếu hẳn Share dialog (multi-email + Link tham gia); tên workspace lặp 2 nơi.

**How (theo PORTING-GUARDRAIL — trace full flow trước→sau):**

- **Global header slot** (`header-slot.tsx` + `app-shell.tsx`): portal `HeaderTitle` (trái) + `HeaderActions` (phải) → page bơm nội dung lên top-bar (trước đây trống). project-detail + workspace-detail dùng slot này.
- **`CreateWorkspaceDialog`** (dùng chung): chỉ nhập tên, Enter submit, slug auto + retry hậu tố nếu trùng → tạo xong **navigate thẳng `/workspaces/:newId`** (đúng flow bản cũ).
- **`WorkspaceSwitcher`** (sm/lg): avatar vuông màu theo tên + tên + chevron → list chuyển nhanh + tick + "Tạo workspace mới" (mở modal). Đặt làm **tiêu đề trang (body)**, KHÔNG lặp ở top-bar.
- **`MemberPill`**: pill gọn `[avatars] N` clickable → mở Share (thay AvatarStack to đè nhau).
- **`WorkspaceShareDialog`** ("Chia sẻ «name»"): mời **nhiều email** (cách dấu phẩy) + role (Có thể xem/sửa) + **Link tham gia** (Copy link → `POST /workspaces/:id/link`) + danh sách Thành viên (role badge, đổi role, gỡ) + lời mời pending (copy token). Dùng invites backend (server §7).
- **Page `/invite/:token`** (`invite-accept.tsx`, auth-gated): mở link → `acceptInvite` → vào thẳng workspace.
- Avatar đa màu (§9) dùng chung ở pill/switcher/members.

**Verify:** `tsc -b` 0 lỗi, lint (file đã sửa) sạch, `yarn build` EXIT 0. Backend invites đã e2e xanh (server §7). FE: build + chờ test tay theo screenshot #11/#12/#15.

## 11. Invite consolidation: mọi entry point workspace có Link tham gia (2026-06-09)

**Why:** Tab Members + card menu vẫn dùng dialog mời cũ (1 email, KHÔNG có link gửi). Cậu chủ: mọi chỗ invite phải có link.

**How:** Gộp về 1 nguồn `WorkspaceShareDialog` (multi-email + Link tham gia + members):

- Tab Members (`MembersSection`): nút Invite → mở ShareDialog; gỡ `InviteMemberDialog` cũ + import thừa (Dialog/Input/Label).
- Card menu `/workspaces` (`WorkspaceActions`): thêm "Share workspace" (Share2) → mở ShareDialog.
- Header pill / "Mời" đã dùng ShareDialog từ §10.

**Còn lại:** project-level invite (project-detail) vẫn 1-email-không-link → cần backend `POST /projects/:id/link` (Invite hiện chỉ workspace-scoped) — làm tiếp.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 12. Project sharing + generic ShareDialog + invite-accept by type (2026-06-09)

**Why:** Hoàn tất "mọi chỗ invite có link" — project cũng cần Share (link + members), và FE accept phải redirect đúng workspace/project.

**How:**

- **Generic `ShareDialog`** (adapter-driven): tách UI khỏi service → `WorkspaceShareDialog` + `ProjectShareDialog` thành wrapper mỏng (bind workspaceService / projectService). Hết nhân đôi 200 dòng.
- **project-detail**: header AvatarStack → **MemberPill clickable** → ProjectShareDialog; settings tab "Invite" → ProjectShareDialog; gỡ InviteMemberDialog cũ (1 email, không link).
- **projectService**: `createLink`, `pendingInvites`, `inviteMember` trả `{member, invite}`.
- **`inviteService.accept`** + invite-accept dùng `POST /invites/accept` generic → redirect `/projects/:slug` (project) hoặc `/workspaces/:id` (workspace) theo `type`.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0. Backend project invites đã e2e xanh (server §8).

## 13. Paste-image trong reply composer + render ảnh comment (2026-06-09)

**Why:** §F8 mới cho dán ảnh ở composer feedback mới; ô TRẢ LỜI (reply) + render ảnh trong comment còn thiếu (gamma có đủ).

**How (mirror pattern composer):**

- **project-detail** `DashboardPinDrawer` + **public-preview** `PinDrawer`: ô reply thêm `onPaste` → FileReader dataURL → `pinService.uploadImage` → preview thumbnail + nút X; gửi kèm `imageUrl`; cho gửi khi chỉ có ảnh (không cần text).
- Render `comment.imageUrl` (ảnh đính kèm) trong cả 2 drawer — click mở tab mới.
- i18n `projectDetail.drawer.uploadingImage` + placeholder reply nhắc Cmd+V.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0. (Upload→MinIO đã e2e server §6.)

## 14. Keybindings: C / ? / Esc trên trang review (2026-06-09)

**Why:** Bản cũ có phím tắt C (bật/tắt ghim) · ? (bảng phím tắt) · Esc (thoát). Sarus mới có V/H/⌘↵.

**How (public-preview.tsx):** mở rộng handler keydown — `C` toggle chế độ ghim (edit↔view) · `?` toast bảng phím tắt · `Esc` đóng composer đang mở (nếu có) hoặc thoát chế độ ghim (hoạt động cả khi đang gõ trong field). Bỏ qua khi đang ⌘/ctrl/alt.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 15. Project card: bật/tắt widget feedback (2026-06-09)

**Why:** Bản cũ cho bật/tắt widget nhúng ngay trên card project. Sarus có field `Project.enabled` + backend update đã nhận `enabled`, nhưng UI chưa expose.

**How:** `ProjectActions` (projects.tsx) thêm item "Bật/Tắt widget" (icon Power) → `projectService.update(id, {enabled: !enabled})` + toast. i18n `projects.widgetOn/widgetOff` + `toast.widgetOn/widgetOff/updateFail` (en+vi).

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0. (Backend update enabled đã có sẵn.)

## 16. Workspace-detail: tab Projects dùng card đầy đủ (2026-06-09)

**Why:** Tab Projects trong workspace-detail hiện card tối giản (chỉ tên/slug/visibility/time), thiếu stats + actions so với trang Projects chính.

**How:** Export `ProjectCard` từ projects.tsx, reuse trong workspace-detail (stats feedback + mosaic preview + ProjectActions: copy-link/widget/rename/delete). Gỡ card đơn giản + import thừa. (Stat card copy/màu đã khớp gamma từ trước — không đổi.)

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 17. Create-project: AI publish — MCP connect guide + mint key (2026-06-09)

**Why:** Nguồn "AI publish" trước chỉ 1 dòng note. Bản cũ có hướng dẫn kết nối AI tool qua MCP + mint key.

**How (rút gọn, `ai-publish-guide.tsx`):** nút "Tạo key MCP" → `apiKeyService.create({scope:'OWNER'})` hiện key 1 lần; tab lệnh kết nối Claude Code/Cursor/Codex (CLI `claude mcp add ... x-api-key`) + Claude Desktop (JSON config); copy buttons; gợi ý "bảo AI publish HTML vào project <slug>". i18n `projects.dialog.ai.*` (en+vi).

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 18. Projects: lọc theo trạng thái Cần xử lý / Đã xong (2026-06-09)

**Why:** Bản cũ lọc project theo trạng thái feedback (To do/Done). Sarus đang lọc theo visibility (ít dùng cho luồng feedback).

**How:** Đổi filter `all | PUBLIC | PRIVATE` → `all | todo | done` (todo = còn `stats.open` > 0; done = có feedback nhưng hết open). i18n `projects.filter.todo/done` (en+vi). (Onboarding cards đã có sẵn ở đầu trang — không thêm; mascot thuần trang trí, bỏ.)

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 19. Feedback panel: comment count + list metadata (2026-06-09)

**Why:** Panel cũ hiện "N bình luận" trong detail + card list có comment count/tags. Sarus thiếu các chỉ số này.

**How (FE, additive):** PinDrawer (public + dashboard) thêm header "{{count}} bình luận" trên thread; card trong CommentsDrawer (list view đã có sẵn) thêm dòng meta: comment count + tag chips (tối đa 3). i18n `projectDetail.drawer.commentCount`.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 20. Project card: preview prototype thật (thay gradient placeholder) (2026-06-09)

**Why:** Card project (trang Projects + mosaic workspace) chỉ hiện gradient placeholder; bản cũ render preview thật của prototype.

**How (FE):** `PrototypeThumb` — iframe của bản bridged (`/projects/:id/prototype`), layout desktop (width/height 400%) thu nhỏ `scale(0.25)`, `pointer-events-none` + `loading=lazy` + sandbox. Dùng ở `ProjectCard` (có prototypeUrl) + từng cell mosaic workspace. Gradient giữ làm nền/fallback khi chưa có prototype (AI chưa publish).

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0. (Demo data đã seed → preview hiện ngay.)

## 21. Prompt quality: radar chart + coin badge + auto-pick tags (2026-06-09)

**Why:** Bản cũ hiện điểm prompt bằng **radar pentagon + coin "ĐIỂM PROMPT"** (ảnh gamma), không phải thanh bar; + auto-chọn tag tối ưu điểm.

**How:** `PromptScoreRadar` (SVG pentagon 5 trục VN: Khớp ý/Đúng chỗ/Đủ ngữ cảnh/An toàn/Code được, ring 25/50/75, polygon fill + dots, coin badge bronze theo tier, "N/100 TIER" + hint) thay panel bar trong PromptTab. Nút **"Tự chọn"** mỗi feedback → áp `sig.auto` (tag tối ưu điểm từ server). Scoring đã port y hệt gamma.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 22. Prompt scorecard: port 100% hand-drawn radar + wax seal (2026-06-09)

**Why:** Radar §21 (SVG sạch) chưa giống bản gốc. Bản cũ là **hand-drawn** (nét tay rough) + **wax-seal coin** + font Patrick Hand.

**How (port verbatim từ gamma):** `PromptScoreRadar` dùng `mulberry32` RNG seed cố định + `roughLine/roughPoly` (ring/spoke/data nét tay, dashed `8 5`/`6 4`, stroke `#2A2A28`, fill `#F4C84B`@0.30, dot r4.5) + `WaxSeal` (blob `blobPts/blobPath`, radial gradient, viền `#FFF3D6`, số `#FFD550`, drop-shadow). Tier màu khớp gamma (TỐT `#2E7D4E` · KHÁ `#C0680F` · CẦN SỬA `#D63A2E`). Load font **Patrick Hand** (Google Fonts) trong index.html — chỉ cho scorecard.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 23. Prompt: tự auto-pick tag tối ưu + badge điểm per-pin (2026-06-09)

**Why:** Cậu chủ: bỏ nút "Auto-pick" thủ công — hệ thống tự chọn tag cho điểm cao nhất; + cần thấy rõ tác động khi tag.

**How:** Khi load signals, tự áp `sig.auto` (tag tối ưu greedy từ server) cho pin CHƯA từng set tag (không đè lựa chọn cũ) → điểm cao nhất sẵn. Gỡ nút Auto-pick. Mỗi tag-picker hiện **badge điểm riêng của pin** (`result.perPin[id]`, màu theo ngưỡng) → tag pin nào số pin đó đổi rõ.

**Verify:** `tsc -b` 0, lint sạch, `yarn build` EXIT 0.

## 24. Header: gộp presence vào MemberPill (bỏ avatar trùng) (2026-06-09)

**Why:** Cùng 1 người (vd "PR") hiện 2 lần ở header — avatar viền xanh "Đang xem" tách rời + trong pill member. Phải nằm 1 stack.

**How:** Bỏ block presence riêng. `MemberPill` nhận `onlineIds` (userId của viewer đang present) → member online được viền xanh + đẩy lên đầu stack. 1 stack duy nhất, không trùng.

**Verify:** `tsc -b` 0, `yarn build` EXIT 0.

## 25. Bỏ LOOP/Verify-step card khỏi feedback detail (2026-06-09)

**Why:** Cậu chủ: bỏ card "LOOP — Verify step 4/4" (ring 4 bước) trong feedback detail; gamma không có.

**How:** Gỡ `<PinLifecycle>` ở project-detail + public-preview, xoá component `pin-lifecycle.tsx`. Giữ `NEXT_ACTIONS`/`canDoStatus` (lib) vì nút action vẫn dùng.

**Verify:** `tsc -b` 0, `yarn build` EXIT 0.

## 26. Feedback panel parity với gamma (public-preview) (2026-06-09)

**Why:** Cậu chủ: port nguyên xi feedback panel gamma vào sarus (public prototype preview), không miss case.

**How (public-preview.tsx + bridge):**

- **Filter tabs** kiểu gamma: Tất cả / Chưa apply / Đã apply / Đã resolve + count. Map vào enum sẵn (applied = APPLIED hoặc có comment kind='update'; resolved = VERIFIED), KHÔNG refactor model.
- **Status dot** amber (chưa apply) / green (đã apply/resolve) thay badge ở list; sort mới nhất trước.
- **List meta** "N reply · N image" (reply = comment không phải update).
- **Icon toolbar** trong detail: crosshair (mở snapshot/replay hoặc locate) · check (resolve↔reopen, gated canDoStatus) · trash (xoá pin, owner/author).
- **ReplayOverlay**: "Lúc pin" = ảnh chụp (imageUrl), "Bây giờ" = locate element live trên prototype + đóng. Esc đóng.
- **Banner "Đã apply ở vN"** trên comments (versionLabel của update note cuối).
- **Toggle ẩn/hiện pin dots** (eye) ở panel header → bridge `setDotsVisible`.

**Deferred (thiếu data, flag cậu chủ):** replay DOM-snapshot đầy đủ (pin sarus không capture DOM lúc ghim, chỉ selector + screenshot optional); nút "Sau khi sửa" goto-updated (update comment không lưu selector mới).

**Verify:** `tsc -b` 0, `yarn build` EXIT 0, lint public-preview sạch.

## 27. Feedback detail: back button + Markloop Agent note + fix myRole (2026-06-09)

**Why:** Cậu chủ: (1) detail không quay lại list được — cần nút back; (2) update-note ghi rõ "Markloop Agent đã cập nhật ở vN" + logo Markloop; (3) test phát hiện owner bị myRole=NONE trên /p nên mất nút resolve/delete.

**How:**

- **Back button** "‹ Tất cả phản hồi" đầu detail → về list (setOpenPin null + mode='comment').
- **CommentRow update-note** đổi sang card: avatar logo Markloop (favicon) + "Markloop Agent" + badge "✓ đã cập nhật ở vN" + text (i18n comment.agentName + applied). Export `AgentAvatar`.
- **Fix myRole=NONE**: load effect deps thêm `user?.id` → khi auth resolve/login xong refetch getBySlug kèm token → myRole đúng → owner thấy nút check/trash.

**Verify:** `tsc -b` 0, `yarn build` EXIT 0, lint sạch các file sửa.

## 28. Feedback list: phân biệt resolved + hover-action resolve/xoá (2026-06-09)

**Why:** Cậu chủ: (1) resolved hiện chấm xanh giống đã-apply, không phân biệt được; (2) hover row cần nút Resolve (ẩn khỏi canvas) + xoá ngay trên list.

**How (public-preview.tsx):**

- **Status indicator**: resolved = icon ✓✓ xám; đã apply = chấm xanh; chưa apply = chấm vàng.
- **Hover row** → hiện **Resolve/Mở lại** (tooltip "Đánh dấu đã xong — ẩn khỏi canvas") + **trash**, gated `canDoStatus`/owner-author. Row đổi `<button>`→`<div role=button>` để chứa nút con (stopPropagation).
- **Resolve (→VERIFIED) ẩn dot khỏi canvas**: `postPins` lọc bỏ pin resolved (giữ số thứ tự gốc).

**Verify:** `tsc -b` 0, `yarn build` EXIT 0, lint sạch.

## 29. Feedback: reply ẩn danh + nhiều ảnh + SPA-scope (2026-06-09)

**Why:** Port tiếp gamma (3 món P1 cậu chủ chọn): identity switch ẩn danh, multi-image, ẩn dot mồ côi trên SPA.

**How (public-preview.tsx + shared):**

- **Ẩn danh**: checkbox "Ẩn danh / Trả lời ẩn danh" ở cả composer ghim mới + reply → gửi `anonymous` → server lưu authorId null + "Ẩn danh".
- **Multi-image**: composer dán nhiều ảnh (thumbnail grid + xoá từng cái), nối '\n' khi gửi. Hiển thị qua `ImageGrid` mới (1 ảnh=contain, nhiều=grid 2 cột + lightbox) ở pin detail + CommentRow + ReplayOverlay. Meta list "N image". Helper `splitImages`.
- **SPA-scope**: dot ẩn khi element không còn trên route (bridge), re-eval khi DOM đổi.

**Verify:** `tsc -b` 0, `yarn build` EXIT 0, lint sạch. Smoke server: anon + 2 ảnh OK.

## 30. Restore parity UX bị rơi sau refactor module (2026-06-10)

**Why:** Refactor tách monolith (dev) làm rơi 5 thứ đã được duyệt ở parity-build: ReplayOverlay; status dot/✓✓ trong list (bị thay lại badge); banner "Đã apply ở vN"; multi-image attach (revert về 1 ảnh); và LOOP card (PinLifecycle) bị restore dù đã yêu cầu bỏ.

**How (theo cấu trúc module mới):**

- `public-preview/replay-overlay.tsx` (mới): "Lúc pin" (ảnh) ↔ "Bây giờ" (locate live), Esc đóng. Crosshair trong pin-drawer mở replay khi pin có ảnh, không ảnh thì locate.
- `pin-drawer.tsx`: banner "Đã apply ở vN" (update-note cuối) + reply multi-image (string[], nối '\n') + gỡ PinLifecycle.
- `comments-drawer.tsx`: badge → dot vàng (chưa apply)/xanh (đã apply)/✓✓ xám (resolved) + meta "N reply · N image" + tag chips.
- `feedback-composer.tsx`: multi-image attach.
- Gỡ PinLifecycle ở `project-detail/pin-drawer.tsx`, xoá `components/pin-lifecycle.tsx` (giữ lib NEXT_ACTIONS/canDoStatus).

**Verify:** `tsc -b` 0, `yarn build` EXIT 0, lint sạch các file sửa.

## 31. AI publish guide: tách tab theo từng tool (2026-06-10)

**Why:** Cậu chủ: tab "Claude Code / Cursor / Codex" gộp 3 tool nhưng lệnh `claude mcp add` chỉ đúng cho Claude Code.

**How:** 4 tab riêng, mỗi tool config đúng: Claude Code (`claude mcp add --transport http …`), Cursor (`~/.cursor/mcp.json`), Codex (`~/.codex/config.toml` `[mcp_servers.sarus]` + `http_headers`), Claude Desktop (JSON `type: http`). Data-driven tabs; i18n thêm `configHint` ({{path}}), bỏ `cliTab`/`desktopTab`.

**Verify:** `yarn build` EXIT 0, lint sạch.

## 32. Restore đợt 2 — audit toàn diện parity vs refactor (2026-06-10)

**Why:** Audit từng commit hôm qua (37) vs dev sau refactor → tìm thêm 6 món bị rơi (ngoài 5 đã restore ở §30-31).

**How:**

- Auto-apply optimal tags khi load prompt builder (pin chưa set tag → áp `auto`, persist localStorage).
- Projects filter "Cần xử lý / Đã xong" (todo = còn pin chưa xong).
- MemberPill `onlineIds` ở project header — gộp presence + members 1 stack, member online viền xanh, click mở share.
- ProjectShareDialog (multi-email + join link) thay InviteMemberDialog 1-email ở mọi entry point mời member project.
- WorkspaceSwitcher (đổi workspace + "Tạo workspace mới") + nút Share ngay tại workspace-detail header.
- Workspace projects tab tái dùng ProjectCard đầy đủ (stats + actions) thay Card tự chế.
- i18n hoá các chuỗi hardcoded trong code restore (`publicPreview.*`).

**Verify:** `tsc -b` 0, `yarn build` ✓, lint 0 error (3 warning pre-existing).

## 33. Project card: fallback live preview khi chưa có thumbnail (2026-06-10)

**Why:** Sau refactor, card dùng ảnh tĩnh `thumbnail` — project chưa có ảnh (toàn bộ demo) hiện ô trống, mất live preview của bản hôm trước.

**How:** `ProjectThumbnail`: không có/lỗi ảnh tĩnh → render `PrototypeThumb` (iframe bridged thu nhỏ 0.25) thay placeholder. Có ảnh tĩnh thì giữ nguyên ưu tiên ảnh (theo design owner).

**Verify:** `tsc -b` 0, `yarn build` ✓.

## 34. Restore đợt 3 — diff trực tiếp với worktree bản tối qua (2026-06-10)

**Why:** Cậu chủ phát hiện vẫn thiếu (workspace header actions…). Đợt này diff TRỰC TIẾP cây code a8bcfe7 (bản tối qua) vs tree hiện tại, từng page → 6 gap.

**How:**

- **Workspace-detail action row**: MemberPill avatar stack (→share) + Select "Thêm project có sẵn" (attach project độc lập, owner) + nút "Mời" + nút "+ Create Project" (CreateProjectDialog seed defaultWorkspaceId).
- **Projects**: khôi phục 3 card onboarding "Từ URL / Dán HTML / AI đăng tải" (click → mở dialog preselect source) + Separator + 6 i18n keys.
- **Project-detail**: ô identity gradient cạnh tên; stat Members đếm cả owner (+1).
- **Nav-user**: thêm lại "Nâng cấp Pro / Thanh toán / Thông báo".

**Verify:** `tsc -b` 0, `yarn build` ✓, lint chỉ warning pre-existing.

## 35. Audit toàn diện FE+BE — vá bảo mật + sửa ~35 lỗi (2026-06-11)

**Why:** Cậu chủ yêu cầu đọc docs + check toàn bộ code 2 repo, báo cáo chỗ chưa ổn rồi fix tất cả. 4 agent quét song song (BE security, BE domain, FE core, FE shared/docs) → ~35 finding đã verify, fix toàn bộ trong đợt này.

**How (server):**

- **Realtime**: `project:join` check `AccessService.canView` (trước đây socket nào cũng join được room project PRIVATE và nhận pin/comment/presence); các relay (cursor/pick/typing) yêu cầu đã join.
- **Auth**: thêm `@nestjs/throttler` cho các route nhạy cảm (otp/login/forgot-password/2fa); đoán sai OTP 5 lần → hủy mã; chống email-enumeration ở forgot-password/OTP; refresh-token reuse detection (token đã rotate bị dùng lại → thu hồi toàn bộ phiên); Google OAuth state = nonce ngẫu nhiên + cookie đối chiếu; JWT verify pin `HS256`; `COOKIE_SECURE` mặc định theo NODE_ENV.
- **SSRF**: `fetchHtml` chuyển sang undici Agent với lookup validate IP NGAY TẠI CONNECT (chặn DNS rebinding); `isOwnStorageUrl` so origin bằng URL parse thay vì prefix chuỗi.
- **Upload**: chỉ nhận ảnh raster (chặn SVG = stored XSS trên bucket public); lỗi định dạng trả 400.
- **MCP/AI**: tool đọc/ghi source + mark_applied + set_tags check role EDITOR+ theo `AccessService` (OWNER-scope key của COMMENTER hết publish được); `pushVersion` (x-api-key) mang theo CSS của project (hết bị mất stylesheet khi approve); AI/MCP mutate emit realtime; không hạ pin VERIFIED về APPLIED.
- **Version**: approve/deny atomic (transaction + guard status trong UPDATE — duyệt đôi/duyệt-từ chối đồng thời chỉ 1 bên thắng); `resolveHtml` ném lỗi thay vì snapshot trang trắng khi fetch fail.
- **Pin**: validate transition vòng đời; pin ẩn danh cho OWNER verify; `versionId`/`parentCommentId` phải thuộc đúng project/pin; cho text rỗng khi có ảnh (fix "gửi chỉ ảnh" bị 400 — §13/§30 giờ mới chạy đúng).
- **Invite/member**: invite email chỉ đúng tài khoản được mời dùng được; accept đồng thời không nổ P2002 (upsert); share-link đổi role được (hết "đóng băng" role lần đầu); "owner" thống nhất theo effective role (workspace-OWNER quản lý được project trong workspace, project mồ côi ownerId vẫn quản lý được).
- **Privacy**: endpoint public (by-slug, pins, versions) không trả email của owner/member/author.

**How (client):**

- **postMessage**: pin origin API 2 chiều (origin + source check khi nhận; hết `'*'`).
- **/p/:slug**: reset `loadError` khi refetch thành công (hết kẹt màn lỗi với project PRIVATE mở trực tiếp); guest gõ h/c không bị đá sang /login; đổi ngôn ngữ không refetch.
- **PinDrawer** key theo pin (draft reply/ảnh không dính sang pin khác); editor không mở khi đổi status fail.
- **Xoá project/workspace có ConfirmDialog** (component mới `confirm-dialog.tsx`).
- **Auth**: bootstrap dùng chung promise refresh dedup với interceptor (hết double-refresh lúc load); refresh fail giữa phiên bắn `auth:expired` → clear session về /login; socket auth dạng callback (reconnect lấy token mới).
- **bundle-html**: importer in-memory cho `@import/@use` SCSS nhiều file; partial `_*` không compile riêng; chặn chọn >1 file HTML; strip `<link>` href không nháy/URL-encoded.
- **i18n**: login/sign-up dịch toàn bộ (section `auth.*` en+vi); Public/Private badge, "N feedback/reply/image" (plural), label mode/device, 'anon' → key có sẵn.
- **Dọn**: xoá `mock-data.ts` + `feedback-list-item.tsx` + `status-badge.tsx` (mock chết, type lệch dễ crash), `workspaceService.acceptInvite` (không ai gọi), prop `hue` của UserAvatar (1 người 1 màu theo tên — hoàn tất §9); card API key giả ở Settings; ShareDialog đổi role/gỡ member có toast lỗi; theme 'system' theo dõi OS đổi sáng/tối live.

**Docs:** ARCHITECTURE.md viết lại phần tính năng/quyền cho khớp thực tế (guest chỉ xem, không còn password-gate/Inbox/DOM-snapshot/admin trên giấy; góp ý 1–2 đánh dấu ĐÃ LÀM); PARITY-STATUS đánh dấu 6/8 mục "sắp làm" thực ra đã ship.

**Verify:** cả 2 repo `yarn lint` 0 error + `npx tsc -b --noEmit` sạch.
