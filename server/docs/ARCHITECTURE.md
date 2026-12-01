# Kiến trúc sản phẩm

> Mô tả sản phẩm ở mức tính năng & luồng. Không đề cập tech/framework/version.
> Tiến độ: xem `../TODO.md`.
> Last updated: 2026-06-05.

## Sản phẩm là gì

Platform để **review + feedback + sửa HTML prototype** theo vòng lặp khép kín. Reviewer ghim
feedback (pin) lên từng element của prototype; AI assistant (Claude/Cursor/Gemini…) đọc feedback
rồi sửa HTML trực tiếp. Khác biệt cốt lõi: **"Bring Your Own AI"** — không vendor lock-in, AI của
người dùng tự kết nối và làm việc với feedback.

## Tính năng chính

**Quản lý prototype**

- Tạo project từ 3 nguồn: URL đã deploy, dán/upload HTML thô, hoặc AI tự publish.
- HTML thô: CSS/SCSS để **tách riêng** (ô CSS riêng, hoặc upload kèm file `.css/.scss`) — không bắt buộc inline. SCSS được biên dịch sang CSS; bản CSS sạch tải về được để dùng lại trong dự án thật.
- Mở trang review công khai theo slug; xem, sửa, xoá project.
- Dò & mở khoá prototype có đặt mật khẩu (password gate).

**Feedback (pin)**

- Ghim pin lên đúng element: lưu vị trí, ngữ cảnh element, ảnh/snapshot DOM tại thời điểm ghim.
- Thread lồng nhau (trả lời feedback).
- Inbox: gom các feedback gốc của mọi project mà người dùng thấy được.

**Vòng đời chỉnh sửa**

- Versioning kiểu git: bản nháp → review → duyệt/từ chối, có version cha để truy vết.
- AI đọc danh sách feedback, lấy prompt gợi ý, xem/sửa source (cả find-replace lẫn ghi đè), khôi phục bản cũ.
- Đánh dấu "đã apply" để dashboard phản ánh trạng thái.
- Verify before/after: so sánh ảnh trước–sau khi sửa.

**Tài khoản & phân quyền**

- Đăng ký / đăng nhập, hỗ trợ khách (guest) dùng chung pool project.
- Vai trò admin: quản lý người dùng & project (nhân bản, gán lại, xoá).
- **Workspace**: không gian dùng chung nhiều project cho một team cố định. Chủ workspace mời user vào kèm vai trò — `OWNER` / `EDITOR` (sửa source + feedback) / `COMMENTER` (chỉ feedback); member **thừa kế** quyền xuống mọi project trong workspace. Project có thể thuộc một workspace hoặc đứng độc lập.
- **Chia sẻ project**: chủ project mời user khác vào project kèm vai trò — `EDITOR` (sửa source + feedback) hoặc `COMMENTER` (chỉ feedback). Dùng để chia sẻ project độc lập, hoặc **nâng quyền** một thành viên workspace trên project lẻ. Quyền hiệu lực = quyền cao nhất giữa vai trò ở workspace và ở project (override chỉ nâng, không hạ).
- **Public / Private**: mỗi project đặt được `PRIVATE` (chỉ owner + member thấy) hoặc `PUBLIC` (ai có link `slug` cũng xem & feedback như guest review). Owner luôn toàn quyền bất kể chế độ.
- Khoá tích hợp riêng cho AI, có thể giới hạn phạm vi theo từng project hoặc theo chủ sở hữu.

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

1. **Trạng thái pin rõ ràng hơn** — hiện luồng nhảy thẳng từ "ghim feedback" sang "đã apply".
   Nên có vòng đời tường minh: _mở → đang xử lý → đã apply → đã verify / mở lại_. Reviewer cần
   biết feedback đang ở bước nào mà không phải đoán.

2. **Khép vòng bằng xác nhận của reviewer** — sau khi AI sửa và đánh dấu apply, mới chỉ có ảnh
   before/after. Nên thêm bước reviewer **duyệt hoặc mở lại** ngay trên pin đó, để "đã apply"
   không bị hiểu nhầm là "đã đúng".

3. **Chặn feedback mơ hồ từ đầu** — nếu pin thiếu thông tin (không rõ yêu cầu), nên cảnh báo/chấm
   điểm độ rõ và nhắc reviewer bổ sung _trước khi_ AI bắt tay vào sửa, tránh sửa sai rồi làm lại.

4. **Xử lý pin "mồ côi" khi HTML đổi** — khi prototype lên version mới, element cũ có thể không còn.
   Nên dựa vào ngữ cảnh element đã lưu để tự gắn lại pin, và đánh dấu rõ những pin không tìm thấy
   neo (stale) thay vì âm thầm bỏ qua.

5. **Mỗi lần AI sửa = một version** — gắn mỗi đợt patch vào một bản version để reviewer xem diff và
   rollback dễ. Tránh trường hợp source bị ghi đè mà không có điểm quay lại.

6. **Thông báo thay vì chờ dashboard** — khi AI apply xong, chủ động báo cho reviewer (thay vì họ
   phải tự mở dashboard kiểm tra), giúp vòng review–sửa–duyệt quay nhanh hơn.

7. **Gom feedback theo khu vực** — khi nhiều pin cùng nằm trên một section/element, cho phép AI xử
   lý theo cụm thay vì rời rạc, giảm số lần sửa qua lại và xung đột chỉnh sửa.
