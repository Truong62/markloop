# DB Schema

> Sơ đồ ER bằng Mermaid (render được trên GitHub / VS Code / Notion / Obsidian).
> Thiết kế bám theo tính năng trong [ARCHITECTURE.md](./ARCHITECTURE.md).
> Quy ước: model PascalCase, field camelCase, tên bảng snake_case (`@@map`). PK mặc định `uuid`.
> Last updated: 2026-06-05.

## Tổng quan các nhóm bảng

| Nhóm                       | Bảng                                                                                  | Vai trò                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tài khoản & phân quyền** | `users`, `roles`, `devices`, `refresh_tokens`, `verification_codes`, `oauth_accounts` | Người dùng, vai trò (admin/client/guest), thiết bị đăng nhập, refresh token, mã OTP, liên kết đăng nhập mạng xã hội                                                  |
| **Workspace**              | `workspaces`, `workspace_members`                                                     | Không gian dùng chung nhiều project; mời user vào kèm vai trò, member thừa kế quyền xuống mọi project trong workspace                                                |
| **Prototype**              | `projects`, `project_members`                                                         | Project chứa prototype HTML (từ URL / paste / AI publish), mở review theo slug; thuộc 1 workspace (nullable) hoặc độc lập; chia sẻ/override quyền riêng từng project |
| **Feedback**               | `pins`, `pin_comments`                                                                | Pin feedback gắn lên element + thread trả lời                                                                                                                        |
| **Vòng đời chỉnh sửa**     | `versions`, `verifications`                                                           | Snapshot kiểu git (draft→review→approved/denied) + verify ảnh before/after                                                                                           |
| **Tích hợp AI**            | `api_keys`                                                                            | Khóa cho AI kết nối (chỉ lưu hash), giới hạn phạm vi theo project/owner                                                                                              |

## Quan hệ chính (đọc nhanh)

- `roles` → nhiều `users`; mỗi `user` có nhiều `devices` (thiết bị đăng nhập), mỗi `device` có nhiều `refresh_tokens`. Refresh token neo theo `(userId, deviceId)`.
- `verification_codes` định danh bằng `email` (không FK cứng tới user) — phục vụ cả luồng đăng ký khi user chưa tồn tại.
- `oauth_accounts` → một `user` có nhiều liên kết OAuth (Google/GitHub…); định danh duy nhất bằng `(provider, providerAccountId)`. User OAuth có `password = NULL`.
- Một `user` sở hữu nhiều `workspaces`; một `workspace` mời nhiều user qua `workspace_members` (`OWNER`/`EDITOR`/`COMMENTER`), `(workspaceId, userId)` duy nhất.
- Một `workspace` chứa nhiều `projects`; `projects.workspaceId` **nullable** → project có thể đứng độc lập (không workspace). Member workspace **thừa kế** quyền xuống mọi project trong workspace; `project_members` để **chia sẻ riêng / nâng quyền** từng project.
- **Luật resolve quyền:** quyền hiệu lực trên một project = **quyền CAO NHẤT** giữa role workspace (nếu project thuộc workspace và user là member) và `project_members` (nếu có). Override chỉ **nâng**, không hạ (`COMMENTER < EDITOR < OWNER`). Project owner (`projects.ownerId`) và workspace `OWNER` luôn toàn quyền bất kể `visibility`.
- Một `user` sở hữu nhiều `projects` (owner **nullable** → guest dùng chung pool `ownerId = NULL`).
- `projects` có `visibility` (`PUBLIC` ai có link cũng xem+feedback / `PRIVATE` chỉ owner + member). Chia sẻ qua `project_members` (`EDITOR` sửa+feedback / `COMMENTER` chỉ feedback); `(projectId, userId)` duy nhất.
- Một `project` chứa nhiều `pins`, `versions`, `api_keys`.
- `pins` là feedback có **neo element**; mỗi pin có nhiều `pin_comments` (thread trả lời, `pin_comments` tự tham chiếu để lồng).
- `versions` là lịch sử **tuyến tính** (v1 → v2 → v3, thứ tự bằng `n`); mỗi version có `author` và `reviewer` (đều là `users`).
- Một `pin` được ghim trên một `version` (nullable); mỗi đợt sửa sinh `verifications` (before/after) gắn vào `pin` + `version`.
- FK lõi (con thuộc cha bắt buộc) dùng **CASCADE**; FK phụ (người tạo, reviewer, version…) **nullable + SET NULL**.

---

## ER Diagram

```mermaid
erDiagram
    roles ||--o{ users : "has"
    users ||--o{ oauth_accounts : "links"
    users ||--o{ devices : "has"
    users ||--o{ refresh_tokens : "has"
    devices ||--o{ refresh_tokens : "issues"

    users |o--o{ workspaces : "owns"
    users |o--o{ workspace_members : "member of"
    workspaces ||--o{ workspace_members : "shared with"
    workspaces |o--o{ projects : "contains"

    users |o--o{ projects : "owns"
    users |o--o{ project_members : "member of"
    projects ||--o{ project_members : "shared with"
    users |o--o{ pins : "authors"
    users |o--o{ pin_comments : "authors"
    users |o--o{ versions : "authors"
    users |o--o{ versions : "reviews"
    users |o--o{ api_keys : "owns"

    projects ||--o{ pins : "contains"
    projects ||--o{ versions : "has"
    projects |o--o{ api_keys : "scopes"

    versions |o--o{ pins : "pinned on"
    versions |o--o{ verifications : "verified by"

    pins ||--o{ pin_comments : "has thread"
    pins |o--o{ verifications : "verified by"
    pin_comments |o--o{ pin_comments : "reply to"

    roles {
        uuid id PK
        varchar name UK "ADMIN | CLIENT | GUEST"
        varchar description
        boolean isActive
        timestamp createdAt
        timestamp updatedAt
    }

    users {
        uuid id PK
        varchar email UK
        varchar name
        varchar password "nullable — null với guest/OAuth"
        varchar phoneNumber "nullable"
        varchar avatar "nullable"
        varchar totpSecret "nullable — bật 2FA TOTP"
        enum status "ACTIVE | INACTIVE | BLOCKED"
        uuid roleId FK
        timestamp createdAt
        timestamp updatedAt
    }

    devices {
        uuid id PK
        uuid userId FK
        varchar userAgent
        varchar ip
        boolean isActive
        timestamp lastActive
        timestamp createdAt
    }

    refresh_tokens {
        varchar token PK "JWT refresh đã ký"
        uuid userId FK
        uuid deviceId FK "thiết bị phát hành token"
        timestamp expiresAt
        timestamp createdAt
    }

    verification_codes {
        uuid id PK
        varchar email "UK cùng type"
        varchar code "OTP"
        enum type "REGISTER | FORGOT_PASSWORD | LOGIN | DISABLE_2FA"
        timestamp expiresAt
        timestamp createdAt
    }

    oauth_accounts {
        uuid id PK
        varchar provider "google | github | ..."
        varchar providerAccountId "sub provider trả về"
        uuid userId FK
        timestamp createdAt
    }

    workspaces {
        uuid id PK
        varchar name
        varchar slug UK "định danh workspace"
        varchar description "nullable"
        uuid ownerId FK "chủ workspace"
        timestamp createdAt
        timestamp updatedAt
    }

    workspace_members {
        uuid id PK
        uuid workspaceId FK
        uuid userId FK
        enum role "OWNER | EDITOR | COMMENTER"
        timestamp createdAt
    }

    projects {
        uuid id PK
        uuid workspaceId FK "nullable — null = project độc lập"
        varchar slug UK "mở review theo slug"
        varchar name
        enum sourceType "URL | HTML | AI"
        varchar prototypeUrl "nơi phục vụ nội dung hiện tại"
        varchar cssUrl "nullable — CSS đã compile, serve qua link tag"
        varchar scssUrl "nullable — SCSS gốc (round-trip editor)"
        varchar cssLang "nullable — css hoặc scss"
        varchar originalUrl "nullable — URL gốc, giữ asset"
        varchar proxyPassword "nullable — password gate"
        varchar thumbnail "nullable"
        boolean enabled
        enum visibility "PUBLIC | PRIVATE"
        uuid ownerId FK "nullable — null = guest pool"
        timestamp createdAt
        timestamp updatedAt
    }

    project_members {
        uuid id PK
        uuid projectId FK
        uuid userId FK
        enum role "EDITOR | COMMENTER"
        timestamp createdAt
    }

    pins {
        uuid id PK
        uuid projectId FK
        uuid versionId FK "nullable — ghim trên version nào"
        uuid authorId FK "nullable"
        varchar authorName "nullable — tên guest"
        varchar text "nội dung feedback"
        enum status "OPEN | IN_PROGRESS | APPLIED | VERIFIED | REOPENED"
        varchar url "nullable — trang được ghim"
        json anchor "nullable — selector/rect/outerHtml + mốc gắn lại khi DOM đổi"
        varchar tag "nullable — loại element"
        varchar snapshotUrl "nullable — snapshot DOM"
        integer clarityScore "nullable — điểm độ rõ feedback"
        timestamp createdAt
        timestamp updatedAt
    }

    pin_comments {
        uuid id PK
        uuid pinId FK
        uuid parentCommentId FK "nullable — reply lồng"
        uuid authorId FK "nullable"
        varchar authorName "nullable — tên guest"
        varchar text
        timestamp createdAt
    }

    versions {
        uuid id PK
        uuid projectId FK
        integer n "thứ tự tuyến tính, unique theo project"
        varchar name "nullable"
        enum status "DRAFT | REVIEW | APPROVED | DENIED"
        varchar htmlUrl "nullable — snapshot HTML"
        varchar htmlHash "nullable — chống ghi đè trùng"
        varchar cssUrl "nullable — CSS đã compile của version"
        varchar scssUrl "nullable — SCSS gốc của version"
        varchar cssLang "nullable — css hoặc scss"
        uuid authorId FK "nullable — user hoặc AI"
        uuid reviewedById FK "nullable"
        timestamp reviewedAt "nullable"
        varchar reviewNote "nullable"
        timestamp createdAt
    }

    verifications {
        uuid id PK
        uuid pinId FK "nullable"
        uuid versionId FK "nullable"
        varchar beforeImg "nullable"
        varchar afterImg "nullable"
        varchar metric "nullable — tiêu chí so sánh"
        boolean pass "nullable"
        varchar note "nullable"
        timestamp verifiedAt
    }

    api_keys {
        uuid id PK
        varchar hash UK "sha256 của raw key"
        varchar prefix "phần hiển thị che bớt"
        varchar label "nullable"
        enum scope "PROJECT | OWNER | MASTER"
        uuid projectId FK "nullable — scope theo project"
        uuid ownerId FK "nullable — scope theo owner"
        timestamp lastUsedAt "nullable"
        timestamp createdAt
    }
```

---

## Chi tiết từng bảng

### Tài khoản & phân quyền

**`roles`** — vai trò RBAC. `name` duy nhất (`ADMIN`/`CLIENT`/`GUEST`), `isActive` để tắt vai trò mà không xoá. Một role gắn nhiều user.

**`users`** — tài khoản. `password` nullable cho guest/đăng nhập mạng xã hội; `totpSecret` có giá trị khi bật 2FA; `status` khoá/mở tài khoản; `roleId` trỏ tới `roles` (CASCADE-restrict: không xoá role còn user).

**`devices`** — thiết bị đăng nhập của user, neo phiên theo từng thiết bị. Lưu `userAgent`, `ip`, `isActive` (revoke từng thiết bị), `lastActive` (cập nhật mỗi lần refresh). Một user có nhiều device; mỗi device phát hành nhiều `refresh_tokens`. Xoá user → CASCADE. Index `userId`.

**`refresh_tokens`** — refresh token đã ký, PK là chính chuỗi token. Gắn `userId` + `deviceId` (neo phiên theo thiết bị); rotation: mỗi lần refresh xoá token cũ, tạo mới. Xoá user hoặc device → CASCADE. Index `userId`, `expiresAt`.

**`verification_codes`** — OTP cho đăng ký / quên mật khẩu / đăng nhập 2FA / tắt 2FA. Khoá nghiệp vụ là `(email, type)` duy nhất (mỗi email-type chỉ 1 mã sống). Không FK cứng tới user vì luồng đăng ký chạy trước khi user tồn tại.

**`oauth_accounts`** — liên kết đăng nhập mạng xã hội. Định danh duy nhất bằng `(provider, providerAccountId)` — login OAuth tìm theo cặp này trước, chưa có thì link vào user sẵn (email đã verified) hoặc tạo user mới với `password = NULL`. Tách bảng để một user gắn được nhiều provider (Google + GitHub). Xoá user → CASCADE.

### Workspace

**`workspaces`** — không gian dùng chung nhiều project cho một team cố định. `slug` duy nhất để định danh/mở. `ownerId` là chủ workspace (người tạo); owner luôn toàn quyền. Xoá workspace → CASCADE xoá `workspace_members`; với `projects` nên dùng **SET NULL** trên `projects.workspaceId` (project trở về độc lập, không mất dữ liệu prototype) thay vì CASCADE.

**`workspace_members`** — mời user vào workspace kèm vai trò. `role` enum `OWNER` / `EDITOR` (sửa source + feedback) / `COMMENTER` (chỉ feedback) — **tái dùng đúng tên role của `project_members`** cho nhất quán. `(workspaceId, userId)` duy nhất (mỗi user 1 vai trò / workspace). Member **thừa kế** quyền xuống mọi project trong workspace. Muốn **nâng** quyền một người trên một project cụ thể thì thêm `project_members`: quyền hiệu lực = **max(role workspace, role project)** — override chỉ nâng, không hạ. Index `userId` để liệt kê "workspace của tôi". Xoá workspace hoặc user → CASCADE.

> **Vì sao role là enum chứ không phải bảng riêng:** giống `users.roleId → roles` là RBAC cấp tài khoản (toàn hệ thống), còn role workspace/project chỉ là _quan hệ thành viên_ trong một không gian — tập giá trị cố định, không CRUD, không bật/tắt. Tách bảng `workspace_roles` chỉ cần khi muốn **custom role do user tự định nghĩa** (xem [Backlog](#backlog-chưa-có-bảng)).

### Prototype

**`projects`** — một prototype. `workspaceId` (nullable) gắn project vào một workspace; `NULL` = project độc lập, chia sẻ thuần qua `project_members` như cũ. `slug` duy nhất để mở trang review công khai. `sourceType` cho biết nguồn (`URL` deploy sẵn / `HTML` paste-upload / `AI` tự publish). `prototypeUrl` là nơi phục vụ nội dung hiện hành; `originalUrl` giữ URL gốc để phân giải asset tương đối. `proxyPassword` cho prototype có password gate. `cssUrl`/`scssUrl`/`cssLang` (đều nullable) cho nguồn `HTML`: CSS/SCSS lưu **tách riêng** thành object MinIO thay vì inline trong HTML — `cssUrl` là CSS đã compile (server inject `<link>` khi serve, người dùng tải về dùng lại), `scssUrl` giữ SCSS gốc để mở lại editor sửa tiếp, `cssLang` (`css`|`scss`) cho editor biết chế độ. `NULL` cả ba = chưa có CSS riêng (project cũ có thể còn CSS inline trong HTML). `visibility`: `PRIVATE` chỉ owner + member của project thấy; `PUBLIC` ai có link `slug` cũng xem & feedback (kiểu guest review). `ownerId` nullable → `NULL` là pool dùng chung cho guest. Xoá project → CASCADE xoá pins/versions/members.

**`project_members`** — chia sẻ project cho user khác kèm phân quyền, **hoặc nâng quyền** một member workspace trên project lẻ. `role`: `EDITOR` (sửa source + feedback) / `COMMENTER` (chỉ feedback). `(projectId, userId)` duy nhất (mỗi user 1 vai trò / project). Owner suy ra từ `projects.ownerId` (không lưu ở đây), nên owner luôn toàn quyền không phụ thuộc `visibility`. Nếu project thuộc workspace, quyền hiệu lực của user = **max(role workspace, role project)** (xem luật resolve ở phần Quan hệ chính). Xoá project hoặc user → CASCADE. Index `userId` để liệt kê "project được chia sẻ với tôi".

### Feedback

**`pins`** — feedback gắn lên một element. `anchor` (JSON) gom mọi dữ liệu định vị element — `selector`/`rect`/`outerHtml` + mốc ngữ cảnh (`landmarks`/`anchors`) — phục vụ **gắn lại pin khi DOM đổi** (xử lý pin "mồ côi"); gom 1 cột để đổi thuật toán re-attach không cần migrate. `snapshotUrl` lưu snapshot DOM để mở lại ngữ cảnh; icon element suy ra từ `tag` ở client (không lưu DB). `status` là vòng đời tường minh `OPEN → IN_PROGRESS → APPLIED → VERIFIED`, có thể `REOPENED`. `clarityScore` chấm độ rõ để chặn feedback mơ hồ trước khi AI xử lý. `versionId` ghi pin được ghim trên version nào. `authorId` nullable + `authorName` cho guest.

**`pin_comments`** — thread trả lời dưới một pin. `parentCommentId` tự tham chiếu để lồng nhiều cấp. Tách khỏi `pins` vì reply không cần dữ liệu neo element. Xoá pin → CASCADE.

### Vòng đời chỉnh sửa

**`versions`** — snapshot prototype theo **lịch sử tuyến tính**; mỗi đợt AI/đối tượng sửa nên tạo một version để diff & rollback. `n` là số thứ tự (unique theo project), version trước = `n-1`. `status` `DRAFT → REVIEW → APPROVED/DENIED`. `htmlUrl` trỏ snapshot, `htmlHash` chống ghi đè trùng. `cssUrl`/`scssUrl`/`cssLang` snapshot CSS/SCSS của version (cùng cơ chế tách file như `projects`); khi **duyệt** thì copy cả ba sang `projects` (always-write, kể cả `NULL`). Khi chỉ sửa HTML (không đụng CSS), version tái dùng URL CSS hiện hành của project; `rollback` mang theo URL CSS của version nguồn. `authorId` (người/AI tạo) và `reviewedById` (người duyệt) đều trỏ `users`, nullable + SET NULL. _(Rẽ nhánh kiểu git — `parentVersionId` — chưa làm; thêm sau nếu cần thử nhiều hướng từ một bản.)_

**`verifications`** — bản ghi verify before/after sau khi sửa, gắn vào `pinId` + `versionId`. `beforeImg`/`afterImg` để so sánh trực quan; `metric` + `pass` cho kiểm tra tự động; phục vụ bước reviewer xác nhận đã đúng để khép vòng.

### Tích hợp AI

**`api_keys`** — khóa cho AI kết nối, **chỉ lưu `hash` (sha256)**, `prefix` để hiển thị che bớt. `scope` quyết định phạm vi: `PROJECT` (gắn `projectId`), `OWNER` (gắn `ownerId`, mọi project của owner), `MASTER` (toàn quyền). `lastUsedAt` để theo dõi/thu hồi.

---

### Ghi chú thiết kế

- **Đồng nhất PK `uuid`** trên toàn bộ bảng (khác schema cũ dùng `pin_id` varchar do client sinh) — nhất quán kiểu khóa, dễ join. Nếu widget cần tạo pin offline trước khi sync, thêm cột `clientId` riêng thay vì đổi kiểu PK.
- **Đã bỏ nhóm CSS-pipeline cũ** (`options`, `option_variants`, `tasks`, `labels`) vì luồng hiện tại là AI sửa source trực tiếp, không qua pipeline biến thể CSS. Khi nào cần lại training data thì thêm bảng `labels` sau.
- **`verification_codes` không hash `code`** và chưa có đếm số lần thử — cân nhắc thêm khi siết brute-force (xem góp ý ở [ARCHITECTURE.md](./ARCHITECTURE.md)).
- **De-normalize có chủ đích**: cân nhắc lặp `projectId` xuống `pin_comments`/`verifications` nếu cần query trực tiếp theo project mà không join qua pin/version.

---

## Backlog (chưa có bảng)

Hai góp ý luồng dưới đây **cố ý chưa thiết kế bảng** — ghi lại để doc đồng bộ rõ ràng, làm sau khi cần:

- **Custom workspace role** — hiện `workspace_members.role` là enum cố định (`OWNER`/`EDITOR`/`COMMENTER`). Khi cần workspace tự định nghĩa role riêng (vd "Designer" với tập quyền tùy chỉnh), thêm bảng `workspace_roles` (per-workspace) + bảng permission, đổi `workspace_members.role` enum thành `roleId` FK. Chưa có nhu cầu.
- **Thông báo cho reviewer** (góp ý #6 ở [ARCHITECTURE.md](./ARCHITECTURE.md)) — khi AI apply xong sẽ chủ động báo thay vì reviewer phải tự mở dashboard. Khi làm: thêm bảng `notifications` (`userId`, `type`, tham chiếu `pinId`/`projectId`, `readAt` nullable, `createdAt`).
- **Gom feedback theo khu vực** (góp ý #7) — gom nhiều pin cùng vùng để AI xử lý theo cụm. Có thể làm tự động theo `selector`/`landmarks` (không cần bảng), hoặc nhóm thủ công (thêm `pin_groups` + cột `groupId` trên `pins`). Chưa quyết hướng.
