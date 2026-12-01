# Kiến trúc sản phẩm

> Mô tả sản phẩm ở mức tính năng & luồng. Không đề cập tech/framework/version.
> Last updated: 2026-06-11.

## Sản phẩm là gì

Platform để **review + feedback + sửa HTML prototype** theo vòng lặp khép kín. Reviewer ghim
feedback (pin) lên từng element của prototype; AI assistant (Claude/Cursor/Gemini…) đọc feedback
rồi sửa HTML trực tiếp. Khác biệt cốt lõi: **"Bring Your Own AI"** — không vendor lock-in, AI của
người dùng tự kết nối và làm việc với feedback.

## Tính năng chính

**Quản lý prototype**

- Tạo project từ 3 nguồn: URL đã deploy, dán/upload HTML thô, hoặc AI tự publish.
- HTML thô: CSS/SCSS để **tách riêng** (ô CSS riêng, hoặc upload kèm file `.css/.scss`) — không bắt buộc inline. SCSS được biên dịch sang CSS (hỗ trợ `@import/@use` giữa các file vừa upload); bản CSS sạch tải về được để dùng lại trong dự án thật.
- Mở trang review công khai theo slug; xem, sửa, xoá project.

**Feedback (pin)**

- Ghim pin lên đúng element: lưu selector + vị trí + ngữ cảnh element (text), kèm ảnh đính kèm (paste từ clipboard) nếu muốn; gửi được feedback chỉ-ảnh.
- Thread lồng nhau (trả lời feedback), trả lời ẩn danh được.
- Vòng đời pin tường minh: `OPEN → IN_PROGRESS → APPLIED → VERIFIED` (+ `REOPENED` quay về đầu); server validate bước chuyển (không nhảy lùi tuỳ tiện).

**Vòng đời chỉnh sửa**

- Versioning: bản nháp (DRAFT) → gửi duyệt (REVIEW) → duyệt/từ chối (APPROVED/DENIED), đánh số `n` tăng dần; duyệt là atomic — version APPROVED và prototype live luôn nhất quán.
- AI đọc danh sách feedback, lấy prompt gợi ý, xem/sửa source (cả find-replace lẫn ghi đè), khôi phục bản cũ (rollback = tạo DRAFT mới từ version cũ).
- Đánh dấu "đã apply" để dashboard phản ánh trạng thái (đồng bộ realtime, kể cả khi AI sửa qua MCP/API).
- Khép vòng bằng reviewer: tác giả pin **duyệt (verify)** hoặc owner **mở lại (reopen)** ngay trên pin. Màn review công khai (`/p/:slug`) là màn của reviewer — chỉ có nút Approve; các bước làm việc (Start / Applied / Reopen) thao tác ở màn quản lý project, theo role.

**Tài khoản & phân quyền**

- Đăng ký / đăng nhập (email + OTP, Google OAuth, 2FA TOTP). Guest xem được project PUBLIC; **ghim feedback cần đăng nhập** (có thể gửi ẩn danh sau khi đăng nhập).
- **Workspace**: không gian dùng chung nhiều project cho một team cố định. Chủ workspace mời user vào kèm vai trò — `OWNER` / `EDITOR` (sửa source + feedback) / `COMMENTER` (chỉ feedback); member **thừa kế** quyền xuống mọi project trong workspace. Project có thể thuộc một workspace hoặc đứng độc lập.
- **Chia sẻ project**: chủ project mời user khác vào project kèm vai trò — `EDITOR` (sửa source + feedback) hoặc `COMMENTER` (chỉ feedback). Mời qua email chỉ đúng tài khoản mang email đó dùng được; link tham gia reusable đổi được role. Quyền hiệu lực = quyền cao nhất giữa vai trò ở workspace và ở project (override chỉ nâng, không hạ).
- **Public / Private**: mỗi project đặt được `PRIVATE` (chỉ owner + member thấy) hoặc `PUBLIC` (ai có link `slug` cũng xem được; muốn feedback thì đăng nhập). Owner luôn toàn quyền bất kể chế độ. Trang public không lộ email của owner/member.
- Khoá tích hợp riêng cho AI (x-api-key / MCP), giới hạn phạm vi theo từng project hoặc theo chủ sở hữu; quyền ghi qua MCP theo đúng ma trận role như HTTP.

## Luồng lõi (core loop)

```
1. Tạo project  → từ URL, hoặc dán/upload HTML thô
2. Mở trang review theo slug  → hiển thị prototype kèm công cụ ghim feedback
3. Reviewer  → bật con trỏ → click element → ghim pin (feedback)
4. AI  → đọc feedback → lấy prompt → xem source → sửa source
5. Đánh dấu "đã apply"  → dashboard hiện trạng thái đã xử lý
```

3 cách đưa prototype vào, tất cả đổ về cùng trang review:

- **URL** (prototype đã deploy ở nơi khác) — hệ thống tự lấy nội dung, giữ liên kết gốc cho ảnh/asset.
- **Paste/Upload HTML** — lưu nội dung lên hệ thống, project trỏ vào đó. CSS/SCSS lưu tách riêng và được gắn lại vào prototype khi hiển thị; tải về được bản CSS sạch.
- **AI publish** — AI tự đẩy/sửa nội dung trực tiếp.

## Góp ý cải thiện luồng

Những điểm nên cân nhắc để vòng lặp khép kín hơn:

1. ~~**Trạng thái pin rõ ràng hơn**~~ — ĐÃ LÀM: vòng đời tường minh
   _mở → đang xử lý → đã apply → đã verify / mở lại_, server validate bước chuyển.

2. ~~**Khép vòng bằng xác nhận của reviewer**~~ — ĐÃ LÀM: tác giả pin Approve (verify)
   trên màn review; owner reopen khi phát hiện chưa ổn.

3. **Chặn feedback mơ hồ từ đầu** — nếu pin thiếu thông tin (không rõ yêu cầu), nên cảnh báo/chấm
   điểm độ rõ và nhắc reviewer bổ sung _trước khi_ AI bắt tay vào sửa, tránh sửa sai rồi làm lại.
   (Mới có `clarityScore` thô phía server, chưa có UI nhắc.)

4. **Xử lý pin "mồ côi" khi HTML đổi** — khi prototype lên version mới, element cũ có thể không còn.
   Nên dựa vào ngữ cảnh element đã lưu để tự gắn lại pin, và đánh dấu rõ những pin không tìm thấy
   neo (stale) thay vì âm thầm bỏ qua.

5. **Mỗi lần AI sửa = một version** — gắn mỗi đợt patch vào một bản version để reviewer xem diff và
   rollback dễ. Tránh trường hợp source bị ghi đè mà không có điểm quay lại.

6. **Thông báo thay vì chờ dashboard** — khi AI apply xong, chủ động báo cho reviewer (thay vì họ
   phải tự mở dashboard kiểm tra), giúp vòng review–sửa–duyệt quay nhanh hơn.

7. **Gom feedback theo khu vực** — khi nhiều pin cùng nằm trên một section/element, cho phép AI xử
   lý theo cụm thay vì rời rạc, giảm số lần sửa qua lại và xung đột chỉnh sửa.
