# PROGRESS — Tính năng Pricing + Payment

> File này là **bảng trạng thái sống**. Bất kỳ ai (người hoặc AI) quay lại làm tiếp → ĐỌC FILE NÀY ĐẦU TIÊN.
> Cập nhật mỗi khi hoàn thành một mục. Cập nhật lần cuối: **2026-06-17, chiều (Lemon backend xong)**.

## TL;DR — đang ở đâu

- ✅ **Backend pricing/quota + Stripe**: XONG, build sạch, server boot verified.
- ✅ **Lemon Squeezy backend (Merchant of Record)**: XONG code, tsc+lint sạch, boot verified, webhook reject chữ ký giả OK.
  → CÒN: bạn tự tạo account Lemon + điền env + test checkout thật (xem "VIỆC NGOÀI CODE" bên dưới).
- ⏳ **PayOS (cổng VN nội địa)**: CHƯA — giai đoạn 2, làm sau khi cần khách trả ATM/ví nội địa.
- ✅ **Lemon customer portal + quản lý gói in-app**: XONG — nút "Manage billing" mở Lemon portal; trang `/subscription` cho đổi gói Pro↔Max, huỷ (cuối kỳ), resume; checkout thật đã test end-to-end.

Lý do chọn Lemon Squeezy: Stripe **không cho đăng ký ở VN** để nhận tiền. Lemon là MoR (tự lo thuế/VAT),
đăng ký được ở VN, payout về Wise/Payoneer, phủ khách quốc tế + khách VN có thẻ Visa/MC.
Chi tiết lộ trình: xem `PAYMENT-OPTIONS.md`. Thiết kế gốc: `DESIGN-PRICING.md`.

---

## ✅ ĐÃ XONG

### Backend — pricing & quota (KHÔNG phụ thuộc cổng thanh toán nào)

- [x] Schema Prisma: `Plan`, `Subscription`, `UsageCounter` + enum `PlanTier/SubscriptionStatus/BillingEntityType`.
      Migration `20260617085802_add_billing`. (Cũng đã vá migration hỏng `pin_ai_attempts` + thêm `Pin.aiAttempts`.)
- [x] Seed 5 plan (`prisma/seed.ts` + `src/shared/constants/plan.constants.ts`): Free / Pro $9 / Max $19 / Team $29 / Business.
- [x] `PlanService` (`src/billing/plan.service.ts`): `resolveContext` (hybrid user/workspace), `canUseFeature`, `checkQuota`, `increment`.
- [x] Quota gate (trả HTTP 402 `{code, metric, requiredTier}`):
  - `project.service.create()` → maxProjects
  - `version.service.create()` → canCreateVersion (Free bị khóa)
  - `apikey.service.create()` → maxApiKeys
  - MCP `mcp.server.ts`: `update_source` / `patch_source` / `publish_chunked` → canUseAiFix + checkQuota('ai_fixes') + increment
  - MCP `watch_feedback` → canWatch
- [x] `billing.error.ts`: `QuotaExceededException` / `FeatureLockedException` (402).

### Backend — Stripe (cổng tham chiếu, dùng test mode)

- [x] `StripeService`, `BillingService`, `BillingController` (`/billing/plans|subscription|checkout|portal|webhook`).
- [x] `main.ts` raw-body cho `/billing/webhook`. Config `STRIPE_*` optional.
- [x] Build sạch (tsc + nest build), server boot verified, `/billing/plans` trả đúng.
- ⚠️ **Stripe KHÔNG go-live được ở VN** — chỉ giữ làm test mode / tham chiếu code.

### Frontend

- [x] `src/services/billingService.ts` + `quotaErrorFrom` (bắt 402).
- [x] `src/pages/pricing.tsx` — route `/pricing` (public).
- [x] `src/components/billing-panel.tsx` — tab Billing trong Settings (`?tab=billing`) + usage meter.
- [x] `src/contexts/upgrade-context.tsx` — `UpgradeProvider` bọc App, bắt 402 → dialog nâng cấp.
      Wired vào: create-project, versions-tab, api-keys-card, source-editor-dialog.
- [x] `nav-user.tsx` bật menu Upgrade + Billing. i18n `en`+`vi` khối `billing`.
- [x] Client build sạch (tsc + vite build).

---

## ✅ ĐÃ XONG — Lemon Squeezy backend (giai đoạn 1)

Đã thêm cổng Lemon Squeezy **song song** Stripe, giữ nguyên 100% PlanService + quota gate.

- [x] **(1)** Config env: `LEMON_API_KEY`, `LEMON_STORE_ID`, `LEMON_WEBHOOK_SECRET`, `LEMON_VARIANT_PRO/MAX/TEAM/BUSINESS` (`src/shared/config.ts` + `.env.example`)
- [x] **(2)** Map tier → Lemon variant (`plan.constants.ts` field `lemonVariantEnv`)
- [x] **(3)** `LemonService` (`src/billing/lemon.service.ts`): createCheckout (REST API undici), verifySignature (HMAC SHA256 timing-safe), parseSubscription
- [x] **(4)** `BillingService`: `provider` getter (Lemon ưu tiên nếu có `LEMON_API_KEY`, fallback Stripe), `createCheckout` chọn provider, `handleLemonWebhook` + `syncFromLemon`
- [x] **(5)** `main.ts` raw-body cho cả 2 webhook path, `BillingController` route `POST /billing/webhook/lemon`
- [x] **(6)** Build sạch (tsc + lint), boot verified, route mapped, webhook reject chữ ký giả → 400 đúng
- [x] **(7)** Cập nhật file này + memory

## ✅ ĐÃ XONG — Quản lý gói in-app (Lemon) + chốt 3 gói

- [x] Chỉ còn **3 gói Free/Pro/Max** — xoá sạch Team/Business (enum Prisma + migration `remove_team_business_tiers`, constants, seed, dto, stripe/lemon map, env, client type).
- [x] Giá chốt **$9.99 / $19.99** (charm pricing), đồng bộ `plan.constants.ts` ↔ variant Lemon.
- [x] Trang `/pricing` plan-aware (đánh dấu gói hiện tại); thêm sidebar **Subscription** → trang `/subscription` (gói + usage + đổi/huỷ/resume + manage billing).
- [x] Lemon portal (`getCustomerPortalUrl`), `changePlan` (PATCH variant, prorate), `cancel` (DELETE = cuối kỳ), `resume` (PATCH cancelled:false). Routes `POST /billing/change-plan|cancel|resume`.
- [x] Sửa sync: tier lấy từ `variant_id`; Lemon `cancelled`→ACTIVE+cancelAtPeriodEnd (giữ quyền tới hết kỳ), chỉ `expired`→Free.
- [x] Guard chống tạo subscription thứ 2 ở `checkout`. Review bảo mật/quota OK (xem `LEMON-NOTES.md`).
- [x] Test thật qua Lemon API + webhook: cancel giữ Pro, resume, đổi Pro↔Max tier bám variant — tất cả pass; tsc+lint sạch 2 repo.

### ⚠️ VIỆC NGOÀI CODE bạn phải tự làm (không AI làm thay được) — ĐÃ LÀM XONG

> Account Lemon + store + 2 product (Pro/Max) + API key + webhook + điền `.env` + test checkout: **đã hoàn tất**.
> Lịch sử các bước (giữ lại tham khảo):

- [ ] Tạo tài khoản Lemon Squeezy: https://app.lemonsqueezy.com/register
- [ ] Tạo **Store** → lấy `Store ID`
- [ ] Tạo **Products + Variants** (Pro $9/mo, Max $19/mo recurring) → lấy `Variant ID` mỗi gói
- [ ] Settings → API → tạo **API key** → `LEMON_API_KEY`
- [ ] Settings → Webhooks → tạo endpoint trỏ tới `https://<api>/billing/webhook/lemon`, chọn events
      `subscription_created/updated/cancelled/resumed/expired`, lấy **signing secret** → `LEMON_WEBHOOK_SECRET`
- [ ] Test local webhook: dùng ngrok (`ngrok http 3000`) cho Lemon gọi về máy, HOẶC test trên môi trường deploy.

### ✅ Frontend KHÔNG cần đổi gì cho Lemon

Flow checkout đã trừu tượng: FE gọi `billingService.checkout(tier)` → BE `/billing/checkout` tự chọn
provider (Lemon nếu có `LEMON_API_KEY`, nếu không thì Stripe) → trả về URL → FE redirect. Cùng nút
"Chọn gói" trên `/pricing` chạy được cho cả 2 cổng. Chỉ nút "Manage billing" (portal) hiện chỉ Stripe —
với Lemon nó báo "kiểm tra email đơn hàng" (xem TODO lemon portal).

### Thứ tự test sau khi điền env (tối về)

1. Điền 7 biến `LEMON_*` vào `.env` (ít nhất API_KEY + STORE_ID + WEBHOOK_SECRET + VARIANT_PRO/MAX)
2. `cd sarus.server && yarn db:seed` (map variant id vào DB plan — KHÔNG bắt buộc, checkout đọc từ env trực tiếp, nhưng seed cho nhất quán)
3. `yarn dev` (server) + chạy client `yarn dev`
4. Vào `/pricing` → bấm "Chọn gói" Pro → phải redirect sang trang checkout Lemon Squeezy
5. Thanh toán test (Lemon có test mode riêng — bật trong dashboard) → webhook về → check bảng `subscriptions` trong DB có row tier=PRO status=ACTIVE
6. Vào `/settings?tab=billing` → thấy gói Pro + usage

---

## ⏳ CHƯA LÀM — giai đoạn 2+ (để sau)

- [ ] **PayOS** (cổng VN nội địa: QR/ATM/ví, tiền về banking VN). Thêm `PayOSService` tương tự, route webhook riêng.
- [ ] Gate `storage_bytes`: hiện có constant `maxStorageBytes` nhưng CHƯA wire vào `storage.service` upload.
      Cần ghi `bytes` lúc upload trước (rẻ hơn gọi S3 list).
- [ ] Gate `seats` khi `workspace.inviteMember` (đồng bộ số seat với cổng thanh toán).
- [ ] Đo storage thực tế + hiển thị usage storage trên billing-panel.

---

## Cách verify nhanh sau khi làm tiếp

```bash
# server
cd sarus.server && npx tsc -b --noEmit && yarn lint && yarn dev   # /billing/plans phải trả 5 plan
# client
cd sarus.client && npx tsc -b --noEmit && yarn build
```
