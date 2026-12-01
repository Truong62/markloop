# Lemon Squeezy — Notes test mode (cheat-sheet)

> Ghi chú nhanh sau khi setup xong luồng Lemon ở local. Hướng dẫn đầy đủ: `LEMON-SETUP.md`.
> ⚠️ Toàn bộ giá trị dưới đây là **TEST MODE**. Go-live phải tạo lại ở live mode (variant ID + key khác).

## Thẻ test (Stripe — Lemon chạy trên nền Stripe)

Chỉ dùng khi **Test mode đang BẬT**. Tiền giả, không trừ tiền thật.

| Mục                  | Giá trị                                |
| -------------------- | -------------------------------------- |
| Số thẻ (thành công)  | `4242 4242 4242 4242`                  |
| Hết hạn (MM/YY)      | bất kỳ ngày **tương lai** (vd `12/34`) |
| CVC                  | bất kỳ **3 số** (vd `123`)             |
| ZIP/postal (nếu hỏi) | bất kỳ (vd `10000`)                    |

Thẻ test case lỗi:

- `4000 0000 0000 0002` → declined
- `4000 0000 0000 9995` → insufficient funds

Đầy đủ: https://docs.stripe.com/testing

## Config Lemon hiện tại (test mode)

| Thứ                    | Giá trị              | Ghi chú                                         |
| ---------------------- | -------------------- | ----------------------------------------------- |
| Store                  | `Markloop`           |                                                 |
| `LEMON_STORE_ID`       | `410109`             |                                                 |
| `LEMON_VARIANT_PRO`    | `1803963`            | giá $9.99/month                                 |
| `LEMON_VARIANT_MAX`    | `1803974`            | giá $19.99/month                                |
| `LEMON_WEBHOOK_SECRET` | `markloop`           | test-only; phải GIỐNG HỆT trong Lemon dashboard |
| `LEMON_API_KEY`        | **chỉ trong `.env`** | KHÔNG ghi ra docs                               |

> Giá chốt **$9.99 / $19.99** (charm pricing). Đồng bộ ở `src/shared/constants/plan.constants.ts`
> (`Pro=999`, `Max=1999` cents) ↔ giá variant trong Lemon. Lệch là hiển thị sai → phải sửa cả 2 nơi + `yarn db:seed`.

## Webhook (local qua ngrok)

- ngrok free đổi URL mỗi lần restart → mỗi lần đổi phải cập nhật lại Callback URL trong Lemon.
- Callback URL: `https://<ngrok>.ngrok-free.app/billing/webhook/lemon`
- Events tick: `subscription_created` / `subscription_updated` / `subscription_cancelled` / `subscription_resumed` / `subscription_expired`

```bash
ngrok http 3000   # lấy URL public; ngrok config add-authtoken <token> lần đầu
```

## Verify nhanh

```bash
# Subscription đã vào DB chưa (sau khi trả thẻ test)
# Lưu ý: cột là stripeSubscriptionId — Lemon DÙNG CHUNG cột này (không có cột riêng lemon*).
docker exec sarus-postgres psql -U postgres -d sarus -c \
  "select \"entityType\", tier, status, \"stripeSubscriptionId\" from subscriptions order by \"createdAt\" desc limit 3;"

# List variant + giá từ Lemon (dùng API key trong .env)
curl -s -H "Authorization: Bearer $LEMON_API_KEY" -H "Accept: application/vnd.api+json" \
  https://api.lemonsqueezy.com/v1/variants
```

- Webhook log 200 = OK. 400 = sai chữ ký (check `LEMON_WEBHOOK_SECRET` 2 nơi khớp không).
- Không thấy request nào = ngrok URL sai / server chưa chạy.

## ⚠️ Bẫy đã dính 1 lần — đổi `.env` PHẢI restart server

NestJS watch mode (`yarn dev`) chỉ reload khi đổi file `.ts`, **KHÔNG reload `.env`**.
→ Điền `LEMON_WEBHOOK_SECRET` xong mà không restart → server giữ secret rỗng → mọi webhook rớt **400 "Invalid Lemon Squeezy signature"** dù dashboard đã trả tiền thành công.
Triệu chứng: Lemon báo "Thanks for your order" nhưng bảng `subscriptions` rỗng, ngrok log toàn 400.
Cách dò nhanh: ký 1 request giả bằng secret rồi POST thẳng vào `localhost:3000/billing/webhook/lemon` — nếu vẫn 400 là process đang chạy chưa có secret đúng.
Fix: Ctrl+C + `yarn dev` lại, rồi **Resend** event trong Webhook Logs của Lemon.

## Quản lý gói trong app (change plan / cancel / resume)

Endpoint (đều `@ActiveUser` — chỉ tác động sub của CHÍNH user đăng nhập, không nhận id từ client):

- `POST /billing/change-plan { tier: PRO|MAX }` — đổi gói trả phí, PATCH `variant_id` lên Lemon (Lemon prorate). Yêu cầu đang có sub active.
- `POST /billing/cancel` — huỷ cuối kỳ (Lemon `DELETE`): giữ tier tới `ends_at`, hết kỳ webhook `subscription_expired` mới hạ về Free.
- `POST /billing/resume` — bỏ hẹn huỷ (PATCH `cancelled:false`).
- `POST /billing/checkout` — mua mới (Free→trả phí). **Có guard**: nếu đã có sub trả phí active → 400 (tránh tạo sub thứ 2 = bị tính tiền 2 lần).

FE: trang `/subscription` (sidebar "Subscription"/"Gói dịch vụ") + `/pricing` đều plan-aware (đánh dấu gói hiện tại). Đổi/ huỷ có dialog xác nhận.

### 2 quy tắc sync KHÔNG được phá (đã verify bằng webhook thật)

1. **Tier lấy từ `variant_id`**, KHÔNG từ `custom_data.tier`. custom_data.tier giữ nguyên giá trị lúc checkout đầu (vd luôn `PRO`) → nếu dùng nó, đổi Pro→Max xong vẫn hiện Pro. Xem `lemon.service.tierForVariant` + `syncFromLemon`.
2. **Lemon status `cancelled` = vẫn còn quyền tới `ends_at`** → map sang `ACTIVE` (không phải CANCELED) + `cancelAtPeriodEnd=true`. Chỉ `expired` mới CANCELED→Free. Sai chỗ này = mất Pro ngay khi bấm huỷ (hụt thời gian đã trả).

### Bảo mật / quota (đã review)

- Quota luôn resolve **server-side** từ `subscription.tier` qua `PlanService.resolveContext`, chỉ honor khi `status ∈ ACTIVE_STATUSES` (ACTIVE/TRIALING/PAST_DUE), else Free. Client không tự nâng tier được.
- `changePlan` chỉ ghi tier local SAU khi Lemon đổi variant thành công → không leo tier mà chưa trả tiền. Free→trả phí bắt buộc qua `checkout` (Lemon thu tiền), không qua change-plan.
- Webhook verify chữ ký HMAC trước khi xử lý; tier lấy từ payload đã ký, không từ field client sửa được.
- ⚠️ Lệ thuộc webhook `subscription_expired` để hạ Free đúng hạn. Nếu endpoint webhook chết dài ngày, local có thể giữ tier quá `ends_at` (đã lưu `currentPeriodEnd` để sau cron đối soát nếu cần).

### Downgrade khi usage đang vượt limit gói mới (đã verify)

Chính sách: **"giữ mềm data, siết API key"**.

- **Tạo mới** (project/api key/version) khi đã ≥ limit: bị chặn 402 (`checkQuota`: `used+1<=limit`). ✓
- **ai_fixes** (đếm theo tháng): vượt → chặn tới khi reset tháng sau. ✓
- **Project / storage đang có** vượt limit: **giữ nguyên** (không xoá data user) — chỉ chặn tạo thêm. Chuẩn "data retention".
- **API key**: `verify()` không check tier → key dư sẽ auth mãi sau khi hạ gói = **bypass**. Đã vá: `BillingService.enforceApiKeyQuota(userId, tier)` tự revoke key owner-scoped vượt limit (giữ N key **mới nhất** theo `createdAt`), gọi ở `changePlan` (đổi gói ngay) và `syncFromLemon` (bao gồm `expired`→Free và downgrade qua Lemon portal). Verify thật: Max(7 key)→Pro(limit 5) → còn đúng 5 key mới nhất.
- Note: enforce chỉ áp cho **owner-scoped** key (đúng với cách `checkQuota('api_keys')` đếm). Key project-scoped không tính.

## Dev login (liên quan khi test checkout)

Checkout cần đăng nhập. Local chưa có `RESEND_API_KEY` thật → OTP **in ra terminal server**
(`[DEV] ... OTP for <email>: <code>`), copy mã đó nhập vào. Xem `src/shared/service/email.service.ts`.
