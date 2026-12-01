# TODO — Lộ trình tính năng

> Thứ tự từ cơ bản → nâng cao, theo phụ thuộc. Tính năng & bảng: xem [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DB-SCHEMA.md](docs/DB-SCHEMA.md).
> Mỗi module thường gồm: Prisma model + migration → repo → service → controller + DTO (zod).

---

## ✅ Phase 0 — Auth & nền tảng (xong)

- [x] RBAC: `users` / `roles`, seed role mặc định
- [x] Đăng ký + OTP email, đăng nhập, refresh token (rotation), logout
- [x] 2FA (TOTP) setup/disable, quên mật khẩu
- [x] Đăng nhập Google (OAuth callback)
- [x] Quản lý phiên theo thiết bị (`devices`, `refresh_tokens`)

**Còn thiếu nhỏ ở auth:**

- [x] `GET /auth/me` — trả thông tin user hiện tại (CHANGELOG §1)
- [ ] Đăng nhập khách (guest) — tạo user role GUEST cho pool dùng chung

---

## 🟢 Phase 1 — Project & Storage (làm trước tiên)

Nền cho mọi thứ sau. Không có project thì không pin/version được.

- [ ] **Model + migration**: `projects` (slug, name, sourceType, prototypeUrl, originalUrl, proxyPassword, thumbnail, enabled, ownerId)
- [ ] **Storage service**: lưu/đọc HTML + ảnh (local trước, S3-compatible sau)
- [ ] **Project CRUD**:
  - [ ] `POST /projects` — tạo từ URL
  - [ ] `POST /projects/from-html` — tạo từ HTML paste/upload (host rồi tạo)
  - [ ] `GET /projects` — list, scope theo owner/role
  - [ ] `GET /projects/:slug` — chi tiết
  - [ ] `PATCH /projects/:id` — sửa
  - [ ] `DELETE /projects/:id` — xoá (cascade pins/versions)
- [ ] **Guard `requireProjectAccess`** — chỉ owner/admin sửa-xoá được

---

## 🟢 Phase 2 — Trang review & Widget

Đưa prototype ra xem được và ghim được.

- [ ] **Proxy review** `GET /review/:slug` — lấy HTML prototype, chèn `<base>`, chèn widget
- [ ] **SSRF guard** cho proxy (chặn fetch nội bộ/localhost)
- [ ] **Password gate**: `POST /projects/probe` — dò trang có khoá
- [ ] **`widget.js`** — script nhúng: bật con trỏ, click element, ghim pin (CORS \*)

---

## 🟢 Phase 3 — Feedback (pin)

- [ ] **Model + migration**: `pins`, `pin_comments`
- [ ] **Pin CRUD**:
  - [ ] `POST /pins` — ghim pin (selector, rect, outerHtml, anchors, landmarks, ảnh/snapshot)
  - [ ] `GET /pins?project=` — list theo project
  - [ ] `PATCH /pins/:id` — đổi `status` (OPEN→IN_PROGRESS→APPLIED→VERIFIED/REOPENED)
  - [ ] `DELETE /pins/:id`
- [ ] **Thread**: `POST /pins/:id/comments`, list comments (lồng theo parentCommentId)
- [ ] **Upload ảnh/snapshot** `POST /upload` → storage
- [ ] **Re-serve snapshot** `GET /snapshot/:project/:pin` (path-traversal guard)
- [ ] **Inbox** `GET /inbox` — gom pin gốc của mọi project user thấy

---

## 🟡 Phase 4 — Vòng đời chỉnh sửa (versioning + source)

- [ ] **Model + migration**: `versions`, `verifications`
- [ ] **Source API** (đọc/ghi HTML prototype):
  - [ ] `GET /source` — lấy source hiện tại
  - [ ] `PATCH /source` — find/replace (payload nhỏ)
  - [ ] `PUT /source` — ghi đè/publish (guard: shrink quá mức, file rỗng…)
  - [ ] `POST /source/restore` — khôi phục bản cũ
  - [ ] `GET /source/outline` — tóm tắt cấu trúc cho file lớn
- [ ] **Versions**: mỗi lần publish/patch tạo 1 version; list, get, đổi status (draft→review→approved/denied)
- [ ] **mark applied** — gắn pin sang trạng thái APPLIED
- [ ] **Verify before/after** — lưu `verifications` (beforeImg/afterImg/metric/pass)

---

## 🟡 Phase 5 — Tích hợp AI (api_keys)

- [ ] **Model + migration**: `api_keys` (hash, prefix, scope, projectId/ownerId)
- [ ] **Quản lý key** `GET/POST/DELETE /api-keys` — tạo (trả raw 1 lần), list, thu hồi
- [ ] **Guard theo scope** — `canWrite()` qua api key (PROJECT/OWNER/MASTER) hoặc cookie
- [ ] **Endpoint cho AI** dùng key: list feedback, get/read source, patch/publish source, mark applied

---

## 🟡 Phase 6 — Admin & hoàn thiện

- [ ] **Admin** `GET/POST/DELETE /admin/users` — quản lý user + project (nhân bản, gán lại, xoá)
- [x] **Health check** `GET /health` (CHANGELOG §1)

---

## 🔴 Hardening (xen kẽ, không chặn tính năng cơ bản)

Từ rà soát code auth — làm dần khi ổn định:

- [ ] `register` / `forgotPassword` chạy trong `prisma.$transaction` (đang là `Promise.all`, không atomic)
- [ ] OTP: giới hạn số lần thử + cân nhắc hash `code` (chống brute-force 6 số)
- [ ] Login: chống user-enumeration qua timing (so dummy hash khi user không tồn tại)
- [ ] Refresh token: phát hiện reuse → thu hồi cả family của device
- [ ] `generateTokens`: bỏ verify thừa, tính `expiresAt` thẳng từ config
- [ ] Index `refresh_tokens.deviceId`; cân nhắc lưu `jti`/hash thay vì cả JWT làm PK

---

## ⬜ Backlog (chưa thiết kế — xem cuối DB-SCHEMA)

- [ ] `notifications` — báo reviewer khi AI apply xong
- [ ] Gom pin theo khu vực (tự động theo selector/landmarks, hoặc `pin_groups` thủ công)
