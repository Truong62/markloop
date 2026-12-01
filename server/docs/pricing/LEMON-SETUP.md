# Hướng dẫn setup Lemon Squeezy (làm theo từng bước)

> Mục tiêu: test được luồng checkout thật ở local. Code backend đã xong (xem PROGRESS.md).
> Setup của bạn: server `localhost:3000`, client `localhost:5173`, đã có sẵn `ngrok`.

---

## BƯỚC 0 — Hiểu vấn đề webhook (đọc 30 giây)

Lemon Squeezy sau khi khách thanh toán sẽ **gọi webhook về server bạn** để báo "đã trả tiền".
Nhưng `localhost:3000` thì internet không thấy được. → Dùng **ngrok** tạo 1 URL public tạm
(vd `https://abc123.ngrok-free.app`) trỏ vào máy bạn. Lemon gọi URL đó → ngrok chuyển về `localhost:3000`.

→ Nên thứ tự đúng là: **chạy ngrok TRƯỚC, lấy URL, rồi mới tạo webhook trong Lemon.**

---

## BƯỚC 1 — Tạo tài khoản + Store

1. Vào https://app.lemonsqueezy.com/register → đăng ký (email hoặc Google).
2. Lemon sẽ bắt tạo **Store** đầu tiên: đặt tên bất kỳ (vd "Markloop"), chọn loại "Software/SaaS".
3. **BẬT TEST MODE**: góc trên bên phải dashboard có toggle **"Test mode"** → bật lên.
   (Test mode = thanh toán giả, không mất tiền, dùng thẻ test. Y như Stripe.)
4. Lấy **Store ID**:
   - Settings (⚙) → **Stores** → click vào store → URL hoặc trang sẽ hiện **Store ID** (một con số, vd `12345`).
   - Đây là `LEMON_STORE_ID`.

> Lưu ý VN: Lemon sẽ hỏi thông tin payout (Wise/Payoneer/bank) khi muốn nhận tiền THẬT (live mode).
> Test mode KHÔNG cần — cứ test thoải mái trước.

---

## BƯỚC 2 — Tạo Products + Variants (để lấy Variant ID)

Mỗi gói trả phí của app = 1 **Variant** trong Lemon. Cần tạo cho Pro và Max (Team/Business để sau).

1. Dashboard → **Products** → **+ New Product**.
2. Tạo product **"Pro"**:
   - Name: `Pro`
   - Pricing: chọn **Subscription** → **Monthly** → giá **$9.00**
   - Lưu (Publish).
3. Lấy **Variant ID** của Pro:
   - Vào product Pro → tab **Variants** (hoặc click vào pricing đã tạo).
   - Mỗi variant có 1 ID (con số, vd `67890`). Copy → đây là `LEMON_VARIANT_PRO`.
   - (Nếu product chỉ có 1 giá, Lemon vẫn tạo 1 variant mặc định — lấy ID của nó.)
4. Lặp lại tạo product **"Max"** giá **$19.00/month** → lấy `LEMON_VARIANT_MAX`.

> Mẹo tìm Variant ID nếu UI giấu: Settings → API (bước 3) tạo key trước, rồi gọi
> `curl -H "Authorization: Bearer <API_KEY>" https://api.lemonsqueezy.com/v1/variants`
> → trả JSON list, mỗi variant có `"id"`.

> ⚠️ Giá trong Lemon ($9, $19) PHẢI khớp số trong code (`plan.constants.ts`: Pro=900, Max=1900 cents).

---

## BƯỚC 3 — Tạo API key

1. Settings (⚙) → **API**.
2. **+ Create API key** → đặt tên (vd "markloop-server") → tạo.
3. Copy chuỗi key (dài, dạng `eyJ0eXAi...`). **Chỉ hiện 1 lần** → lưu ngay.
   - Đây là `LEMON_API_KEY`.

---

## BƯỚC 4 — Chạy ngrok để có URL public

Mở 1 terminal RIÊNG (để nguyên đó, đừng tắt):

```bash
ngrok http 3000
```

ngrok in ra dòng `Forwarding  https://<random>.ngrok-free.app -> http://localhost:3000`.
Copy phần `https://<random>.ngrok-free.app` — đây là **NGROK_URL**.

> Lần đầu dùng ngrok có thể cần đăng nhập: `ngrok config add-authtoken <token>`
> (lấy token free tại https://dashboard.ngrok.com).

---

## BƯỚC 5 — Tạo Webhook trong Lemon

1. Settings (⚙) → **Webhooks** → **+ Add endpoint**.
2. **Callback URL**: dán `NGROK_URL` + `/billing/webhook/lemon`
   → ví dụ: `https://abc123.ngrok-free.app/billing/webhook/lemon`
3. **Signing secret**: Lemon cho bạn tự đặt 1 chuỗi bí mật (hoặc nó tạo sẵn). Copy/đặt chuỗi này
   → đây là `LEMON_WEBHOOK_SECRET`. (Nhớ giống hệt cái điền vào .env.)
4. **Events**: tick các event:
   - `subscription_created`
   - `subscription_updated`
   - `subscription_cancelled`
   - `subscription_resumed`
   - `subscription_expired`
   - `subscription_paused` (nếu có)
5. Save.

---

## BƯỚC 6 — Điền .env

Mở `sarus.server/.env`, thêm (thay giá trị thật vào):

```env
LEMON_API_KEY=eyJ0eXAi...          # bước 3
LEMON_STORE_ID=12345               # bước 1
LEMON_WEBHOOK_SECRET=<chuỗi bí mật> # bước 5, GIỐNG HỆT trong Lemon
LEMON_VARIANT_PRO=67890            # bước 2
LEMON_VARIANT_MAX=67891            # bước 2
# LEMON_VARIANT_TEAM=              # để trống nếu chưa tạo
# LEMON_VARIANT_BUSINESS=
```

> Có `LEMON_API_KEY` = backend tự động dùng Lemon làm cổng mặc định (ưu tiên hơn Stripe).

---

## BƯỚC 7 — Chạy & test

Mở các terminal:

```bash
# Terminal 1: ngrok (đã chạy ở bước 4, để nguyên)

# Terminal 2: server
cd sarus.server && yarn dev

# Terminal 3: client
cd sarus.client && yarn dev
```

Test:

1. Mở http://localhost:5173/pricing
2. Đăng nhập (checkout cần user).
3. Bấm **"Chọn gói"** ở gói **Pro**.
4. → Phải redirect sang trang **checkout của Lemon Squeezy**.
5. Thanh toán bằng **thẻ test** (Lemon test mode):
   - Số thẻ: `4242 4242 4242 4242`
   - Hết hạn: bất kỳ tương lai (vd `12/34`), CVC `123`.
6. Sau khi "trả tiền" → Lemon gọi webhook → bạn quay về `/settings?tab=billing` thấy **gói Pro + usage**.

---

## BƯỚC 8 — Kiểm tra webhook đã chạy đúng

Sau khi thanh toán test, kiểm tra DB có subscription chưa:

```bash
docker exec sarus-postgres psql -U postgres -d sarus -c \
  "select \"entityType\", tier, status, \"stripeSubscriptionId\" from subscriptions order by \"createdAt\" desc limit 3;"
```

Phải thấy 1 dòng `USER | PRO | ACTIVE | <id>`. Nếu CHƯA có:

- Xem tab **Logs** trong Webhook của Lemon dashboard → nó hiện request gửi đi + response code.
  Phải là **200**. Nếu 400 = sai chữ ký (check `LEMON_WEBHOOK_SECRET` 2 nơi có khớp không).
  Nếu không thấy request nào = ngrok URL sai hoặc server chưa chạy.
- Xem terminal server có log lỗi không.

---

## Lỗi thường gặp

| Triệu chứng                          | Nguyên nhân                       | Cách sửa                                                 |
| ------------------------------------ | --------------------------------- | -------------------------------------------------------- |
| Bấm "Chọn gói" báo "chưa có variant" | `LEMON_VARIANT_PRO` trống/sai     | Điền đúng Variant ID (bước 2)                            |
| Redirect lỗi / 503                   | `LEMON_API_KEY` sai               | Tạo lại key (bước 3)                                     |
| Webhook log 400                      | `LEMON_WEBHOOK_SECRET` không khớp | Đảm bảo .env == Lemon dashboard                          |
| Trả tiền xong nhưng gói không đổi    | Webhook không tới                 | Check ngrok còn chạy + URL đúng `/billing/webhook/lemon` |
| ngrok URL đổi sau khi restart        | ngrok free đổi URL mỗi lần        | Cập nhật lại Callback URL trong Lemon mỗi lần đổi        |

---

## Khi go-live thật (sau khi test OK)

1. Tắt Test mode trong Lemon, điền thông tin payout (Wise/Payoneer của bạn).
2. Tạo lại Products/Variants ở **live mode** (variant ID khác test) → cập nhật `LEMON_VARIANT_*`.
3. Webhook trỏ vào domain thật (không phải ngrok): `https://api-cua-ban.com/billing/webhook/lemon`.
4. Dùng `LEMON_API_KEY` của live mode.
