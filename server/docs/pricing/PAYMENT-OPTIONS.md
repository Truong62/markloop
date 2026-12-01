# Lựa chọn cổng thanh toán — bối cảnh Việt Nam

> Quyết định & lộ trình cho việc nhận tiền thật. Trạng thái triển khai: xem `PROGRESS.md`.

## Vấn đề cốt lõi

**Stripe KHÔNG hỗ trợ đăng ký nhận tiền ở Việt Nam.** Khi activate Stripe account phải chọn
"country of business" — không có Vietnam, và không add được bank VN để payout. MasterCard / VNPay /
ZaloPay / banking VN **không giải quyết** được vì rào nằm ở phía _nhận payout_, không phải phía thẻ.

→ Code Stripe đã viết chỉ dùng **test mode** (demo/dev). Để go-live phải dùng cổng khác.

## Wise có giúp không?

Wise = công cụ **payout** (nhận USD/EUR rồi rút về VND), KHÔNG phải công cụ **đăng ký**. Tự nó không mở
khóa Stripe (vẫn thiếu tư cách pháp nhân/thuế nước ngoài). Wise hữu ích khi đã có MoR/pháp nhân → nhận
payout về Wise rồi rút VND.

## So sánh các cổng

|                                        | **Lemon Squeezy** (MoR) | **Paddle** (MoR)  | **PayOS** (VN)   | Stripe                |
| -------------------------------------- | ----------------------- | ----------------- | ---------------- | --------------------- |
| Đăng ký ở VN                           | ✅ Dễ (indie)           | ✅ nhưng duyệt kỹ | ✅               | ❌                    |
| Khách quốc tế (thẻ toàn cầu)           | ✅                      | ✅                | ❌               | (✅ nếu có pháp nhân) |
| Khách VN nội địa (ATM/ví Momo/ZaloPay) | ❌ chỉ thẻ Visa/MC      | ❌                | ✅               | ❌                    |
| Tự lo thuế/VAT thay bạn                | ✅                      | ✅                | ❌ tự lo         | ❌ tự lo              |
| Payout về VN                           | Wise/Payoneer           | Wise/Payoneer     | Banking VN thẳng | —                     |
| Phí                                    | ~5% + $0.50             | ~5% + $0.50       | ~1–2% + phí nhỏ  | 2.9% + $0.30          |

**Lemon Squeezy vs Paddle**: cùng công ty (Paddle mua Lemon 2024), cùng MoR, phí gần giống. Khác:
Lemon dễ đăng ký cho người mới/nhỏ; Paddle hướng SaaS đã lớn, duyệt kỹ hơn. → Người mới chọn **Lemon**.

**"5% + $0.50" là bao nhiêu**: $0.50 ≈ 12.700đ. Gói Pro $9 mất ~$0.95 phí (~10.5%), thực nhận ~$8.05.
Gói càng rẻ phí cố định càng nặng → cân nhắc khi định giá.

## Lộ trình đã chốt

### Giai đoạn 1 — Lemon Squeezy (ĐANG LÀM)

Phủ **khách quốc tế + khách VN có thẻ Visa/MC**. Đăng ký được ở VN, payout qua Wise. Đủ để go-live.
MasterCard của khách (kể cả khách VN) trả được. Chỉ khách VN dùng ATM nội địa/ví mới chưa trả được.

### Giai đoạn 2 — PayOS (làm sau, khi cần)

Khi có nhiều khách VN muốn trả QR/ATM/ví nội địa → thêm PayOS. Tiền về thẳng banking VN, phí thấp.

### Vì sao làm tuần tự

Mỗi cổng = 1 adapter (checkout + webhook khác nhau). Làm 2 cùng lúc = gấp đôi việc + test. Kiến trúc
đã tách sẵn để thêm cổng KHÔNG đụng business logic:

```
PlanService + quota gate (project/version/MCP/apikey)   ← GIỮ NGUYÊN
        ↑
   BillingService (điều phối, chọn provider)
        ↑
 ┌──────┴───────┬──────────────┐
StripeService  LemonService   PayOSService
(test mode)    (giai đoạn 1)  (giai đoạn 2)
```

## Kết luận

- **Bây giờ**: tích hợp **Lemon Squeezy**. Stripe giữ làm test/tham chiếu.
- **Sau**: thêm **PayOS** cho khách VN nội địa.
- **Wise/Payoneer**: dùng để nhận payout từ Lemon về VN.
