# PARITY-GAP — sarus official vs gamma (feedback-saas)

> So sánh **đọc code 2 bên** (không crawl site). Reference = `feedback-saas` (Next.js+Supabase, deploy `feedback-project-gamma.vercel.app`). Official = repo này (NestJS+Prisma) + `sarus.client` (React/Vite).
> **Nguyên tắc port:** chỉ **additive — không đổi cấu trúc hiện tại**; bê cái tốt từ bản cũ theo đúng pattern sarus. Mỗi feature port xong ghi vào [`CHANGELOG.md`](./CHANGELOG.md).
> Phân tích đầy đủ + bảng map commit/migration: `vault/ai-workspace/reports/sarus-vs-gamma-parity-gap.md`.

## ⚠️ Caveat

Doc `PORT-TO-OFFICIAL.md` (bên feedback-saas) viết cho giả định official = Next.js/Supabase → "copy file". Sarus là **stack khác** → **re-implement** logic sang NestJS/Prisma; migration viết lại thành Prisma (cùng ý đồ schema). **Google (avada-only) KHÔNG port.**

## Trạng thái: ~80% parity. Lõi + phần lớn moat đã có. Gap còn lại (≈20 mục, đa số S/M)

### Nặng (L) — đúng giá trị lõi

- **Anonymous / guest reviewers** + `link_access=anyone`/`link_role` + invites/join-link (sarus bắt login mới ghim).
- **Compare "Lúc pin vs Bây giờ"** (snapshot↔live replay) — có field, thiếu UI.

### Vừa (M)

- **Constitution L0–L4** trong prompt (sarus có router/tag/scorer giống gamma nhưng THIẾU constitution).
- **MCP scale §14**: `list_feedback` compact + `get_prompt` pagination/limit (sarus sẽ tràn context khi nhiều pin).
- MCP tools thiếu: `suggest_tags`, `set_tags`, `claim_project` (14/17).
- Comment identity (anon↔account switch) + sửa comment của mình · paste-image reply.
- Inbox aggregate · Labels · Snapshot re-serve endpoint · Version parent-tree · pending-invite.
- error-reports + admin · host-ping · rendered-verify flow.

### Nhẹ (S) — vá nhanh

- ✅ **`GET /auth/me` + `GET /health`** — DONE (CHANGELOG §1).
- Pin.resolved/resolved_at/resolved_by + `mark_applied` flip resolved · tight-loop `applied:[]` · emoji avatar picker · scorecard vẽ tay · Pin.landmarks · Pin.intent_tags persist.

### Bug-class cần kiểm (không phải feature)

- §18 HIGH: `POST /pins` upsert ownership guard. §19: mcp-keys race · enumeration. → kiểm sarus có dính cùng lỗ không.

## Sarus HƠN gamma (giữ)

2FA TOTP · device-session · refresh rotation · realtime WebSocket (cursor/presence/typing) · viewport presets · design tokens (Tailwind v4 OkLCH Geist — giống hệt).

## KHÔNG cần đuổi (gamma cũng vision)

CSS-pipeline · Edit Mode · version-tree UI đầy đủ · Google avada-only (§12/§13).

## Thứ tự port đề xuất

1. **S-batch**: /me+/health (done) → Pin.resolved + mark_applied → scorecard.
2. **Constitution L0–L4** (phục hồi moat).
3. **Anonymous + link sharing** (L) + **Compare replay** (M).
4. **MCP scale §14 + 3 tool + inbox/labels/snapshot**.
5. **Ops** (error-reports/admin/host/rendered-verify) + kiểm bug-class §18/§19.

> Quy trình mỗi feature: code (additive, đúng pattern) → docs → `yarn lint && format && tsc -b && build` → **docker build (preview)** → push branch → PR vào `main`. Test adversarial độc lập trước push (bài học: bản đầu `/auth/me` leak password → đã bắt+vá).
