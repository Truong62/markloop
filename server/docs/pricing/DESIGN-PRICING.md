# Thiết kế: Pricing Plan + Payment (Stripe)

> Spec triển khai cho tính năng subscription + giới hạn tính năng tốn cost.
> Billing model: **Hybrid** (User mặc định + Workspace nâng cấp). Payment gateway: **Stripe**.
> Trạng thái: thiết kế đã chốt — chờ code theo từng bước ở §9.

---

## 1. Nguyên tắc cốt lõi — cost thật nằm ở đâu

**LLM/AI cost KHÔNG nằm trên server.** Server chỉ generate prompt (`src/prompt`, `src/mcp/prompt`) và
nhận HTML đã sửa từ agent ngoài (Claude) qua MCP bằng `x-api-key`. Token LLM do agent ngoài tự trả.

→ Plan **không tính theo token**, mà theo **hành vi đo được trên server**:

| Cost driver                            | Nguồn trong code                                                             | Đơn vị đo            |
| -------------------------------------- | ---------------------------------------------------------------------------- | -------------------- |
| S3 storage + CloudFront ⭐⭐⭐         | mỗi version HTML/CSS, mỗi ảnh feedback (`src/storage`)                       | bytes lưu / transfer |
| MCP write calls (= AI auto-fix) ⭐⭐⭐ | `patch_source`, `update_source`, `publish_chunked` (`src/mcp/mcp.server.ts`) | calls/tháng          |
| `watch_feedback` long-poll ⭐⭐        | giữ connection tới 50s (`src/mcp/mcp.server.ts`)                             | session đồng thời    |
| Outbound fetch ⭐⭐                    | `fetchHtml()` khi snapshot/get_source                                        | requests + bandwidth |
| Resend email ⭐                        | OTP (`src/auth/otp.service.ts`) — đã throttle 3/5min                         | emails               |
| DB rows ⭐                             | pins, versions, comments                                                     | row count            |

Trục giá chính: **AI auto-fix (MCP write), tạo version (snapshot S3), storage, số projects, watch sessions, seats**.

---

## 2. Mô hình Hybrid

```
User  ── luôn có 1 "personal plan" (FREE mặc định)
│         quota cá nhân: project độc lập, AI fix, storage, watch
│
Workspace ── tùy chọn, trả phí cho team (theo seat)
              project trong workspace tiêu quota của WORKSPACE, không tiêu của user
```

**Quy tắc resolve quota (mấu chốt):**

- Project độc lập (`workspaceId = null`) → tính vào plan của **User owner**.
- Project trong workspace → tính vào plan của **Workspace** (owner workspace trả tiền).
- Hook song song với `AccessService.resolve()` (đã resolve hierarchy sẵn ở `src/shared`).

---

## 3. Bậc giá

### 3.1 Personal (gắn User) — ĐÃ CHỐT

|                              | **Free**             | **Pro** $9/mo | **Max** $19/mo |
| ---------------------------- | -------------------- | ------------- | -------------- |
| AI auto-fix (MCP write)/mo   | ❌ 0                 | **300**       | ♾️ unlimited   |
| Tạo version / snapshot       | ❌ khóa              | ✓             | ✓              |
| Tạo pin / comment / feedback | ✓                    | ✓             | ✓              |
| Projects độc lập             | 2                    | 20            | 50             |
| Storage                      | 200 MB               | 5 GB          | 20 GB          |
| Version retention / project  | —                    | 100           | unlimited      |
| Image upload                 | base64 inline, 20/mo | S3, 500/mo    | S3, unlimited  |
| API keys                     | 1                    | 5             | 15             |
| `watch_feedback` đồng thời   | 0                    | 3             | 10             |

**Ranh giới Free** = view + comment + tạo pin. Mọi thứ tốn cost thật (AI fix, version snapshot S3, watch)
đều khóa → Free gần như zero-cost cho mình, vẫn đủ mời người ngoài để lại feedback (giá trị cốt lõi).

### 3.2 Team (gắn Workspace, theo seat) — khởi điểm, chỉnh sau

|                             | **Team** $29/seat/mo | **Business** custom |
| --------------------------- | -------------------- | ------------------- |
| Projects trong workspace    | 100                  | unlimited           |
| Seats                       | trả theo seat        | volume              |
| AI auto-fix/mo              | 10,000               | unlimited           |
| Storage                     | 100 GB               | custom              |
| `watch_feedback` đồng thời  | 10                   | custom              |
| SSO / audit / role nâng cao | —                    | ✓                   |

> Con số chỉ là khởi điểm — chỉnh sau khi xem usage thật. Quan trọng là chọn đúng metric để limit.

---

## 4. Schema (Prisma)

Thêm vào `prisma/schema.prisma`. Không phá gì hiện có — chỉ thêm models + relation nullable.

```prisma
enum PlanTier          { FREE PRO MAX TEAM BUSINESS }
enum SubscriptionStatus { ACTIVE TRIALING PAST_DUE CANCELED INCOMPLETE }
enum BillingEntityType   { USER WORKSPACE }

// Định nghĩa quota mỗi tier — seed sẵn; đổi giá/quota không cần migrate data.
model Plan {
  id            String   @id @default(uuid())
  tier          PlanTier @unique
  name          String
  priceMonthly  Int      // cents
  stripePriceId String?

  // quota: null = unlimited, 0 = khóa hẳn
  maxProjects        Int?
  maxAiFixesMonthly  Int?
  maxStorageBytes    BigInt?
  maxApiKeys         Int?
  maxSeats           Int?
  maxConcurrentWatch Int?
  versionRetention   Int?
  // capability flags: { canCreateVersion, canUseAiFix, sso, audit }
  features           Json?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@map("plans")
}

// Subscription gắn vào USER hoặc WORKSPACE (polymorphic, giống Invite hiện có).
model Subscription {
  id         String            @id @default(uuid())
  entityType BillingEntityType

  userId      String?    @unique
  user        User?      @relation(fields: [userId], references: [id], onDelete: Cascade)
  workspaceId String?    @unique
  workspace   Workspace? @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  tier   PlanTier
  status SubscriptionStatus @default(ACTIVE)
  seats  Int                @default(1)

  stripeCustomerId     String?   @unique
  stripeSubscriptionId String?   @unique
  currentPeriodEnd     DateTime?
  cancelAtPeriodEnd    Boolean   @default(false)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@index([stripeCustomerId])
  @@map("subscriptions")
}

// Bộ đếm usage theo chu kỳ tháng — reset bằng cách đổi `period`. Atomic upsert+increment.
model UsageCounter {
  id         String            @id @default(uuid())
  entityType BillingEntityType
  entityId   String            // userId hoặc workspaceId
  metric     String            // "ai_fixes" | "images" | "emails"
  period     String            // "YYYY-MM"
  count      Int               @default(0)
  updatedAt  DateTime          @updatedAt
  @@unique([entityType, entityId, metric, period])
  @@index([entityType, entityId, period])
  @@map("usage_counters")
}
```

Thêm relation ngược (không bắt buộc nhưng tiện):

- `User`: `subscription Subscription?`
- `Workspace`: `subscription Subscription?`

**Storage measurement:** ghi `bytes` lúc upload (rẻ) thay vì gọi S3 list (tốn API). Thêm cột `bytes Int`
vào nơi lưu version/image (hoặc bảng phụ `StorageObject`), cộng dồn vào một `UsageCounter` metric
`storage_bytes` per-entity (không reset theo tháng — đây là tổng tích lũy).

---

## 5. Enforcement

`BillingModule` gồm:

### 5.1 `PlanService`

```ts
// Resolve billing context cho 1 hành động
resolveContext(userId: string, workspaceId?: string): Promise<BillingContext>
//   workspaceId có → subscription của workspace; không → subscription của user (FREE nếu chưa có)
//   trả { entityType, entityId, plan, status }

// Hai loại check tách bạch:
canUseFeature(ctx, feature: 'ai_fix' | 'version' | 'watch'): boolean   // bật/tắt theo tier
checkQuota(ctx, metric, period): Promise<{ ok: boolean; used: number; limit: number|null }>

// Đếm usage atomic (1 query)
increment(ctx, metric, period, by = 1): Promise<void>   // prisma upsert + { increment: by }
```

### 5.2 `QuotaGuard` + decorator

```ts
@RequireFeature('ai_fix')         // chặn nếu tier không có capability → 402
@RequireQuota('ai_fixes')         // chặn nếu vượt số → 402, đồng thời increment sau khi thành công
```

### 5.3 Seam cần gate (đã xác định trong code)

| Hành động                                                | File                                                | Loại check                                                           |
| -------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------- |
| Tạo project                                              | `src/project/project.service.ts create()`           | `checkQuota('projects')` đếm theo entity                             |
| Tạo workspace                                            | `src/workspace/workspace.service.ts create()`       | personal plan cho phép?                                              |
| Invite member                                            | `src/workspace/workspace.service.ts inviteMember()` | `maxSeats` + sync Stripe seat                                        |
| **Tạo version**                                          | `src/version/version.service.ts create()`           | `canUseFeature('version')` — **Free bị khóa**                        |
| **MCP write** (`patch/update_source`, `publish_chunked`) | `src/mcp/mcp.server.ts`                             | `canUseFeature('ai_fix')` **+** `checkQuota('ai_fixes')` + increment |
| `watch_feedback`                                         | `src/mcp/mcp.server.ts`                             | `canUseFeature('watch')` + `maxConcurrentWatch`                      |
| Upload image/version                                     | `src/storage/storage.service.ts`                    | `maxStorageBytes`                                                    |
| Tạo API key                                              | `src/apikey/apikey.service.ts`                      | `maxApiKeys`                                                         |

**Chống lách qua MCP:** key của project thuộc owner Free → guard từ chối `ai_fix`/`watch`/`version`
ngay tại MCP tool handler. Resolve entity từ `project.workspaceId ?? project.ownerId`.

### 5.4 Lỗi trả về

Khi vượt/không có quyền → HTTP `402 Payment Required`, body:

```json
{ "code": "QUOTA_EXCEEDED" | "FEATURE_LOCKED",
  "metric": "ai_fixes", "limit": 300, "used": 300,
  "requiredTier": "PRO", "upgradeUrl": "/pricing" }
```

Frontend bắt code này để show paywall dialog.

---

## 6. Stripe — luồng tích hợp

```
1. Checkout   client → POST /billing/checkout { tier, workspaceId? }
              server tạo Stripe Checkout Session → trả URL → client redirect

2. Webhook    Stripe → POST /billing/webhook   (RAW body, verify signature)
              checkout.session.completed      → tạo/activate Subscription
              customer.subscription.updated    → sync status/seats/currentPeriodEnd
              customer.subscription.deleted    → downgrade về FREE
              invoice.payment_failed           → status=PAST_DUE (grace, không khóa ngay)

3. Portal     client → POST /billing/portal → Stripe Customer Portal URL
              (đổi thẻ, hủy, xem invoice — Stripe lo)
```

**Lưu ý kỹ thuật:**

- Webhook cần **raw body** → đăng ký `express.raw({type:'application/json'})` cho riêng route
  `/billing/webhook` trong `src/main.ts` (hiện đang `express.json` 12MB global).
- **Idempotency:** webhook có thể lặp → check event id / `stripeSubscriptionId` đã xử lý chưa.
- **Source of truth là Stripe** cho trạng thái thanh toán; DB là cache, webhook luôn ghi đè.
- Secrets qua `@nestjs/config`: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`.
- Cài `stripe` (server). Không cần SDK Stripe ở client nếu dùng Checkout + Portal hosted.

---

## 7. Frontend (sarus.client — Vite + React Router + shadcn)

Seam có sẵn, kể cả i18n key `user.upgrade` / `user.billing` đang **chưa dùng**.

1. `/pricing` — public route, bảng so sánh Free/Pro/Max (+Team), nút "Chọn gói" → checkout.
2. `/settings?tab=billing` — tab mới: gói hiện tại, usage meter (progress `used/limit`),
   nút "Quản lý" → Stripe portal.
3. **Upgrade CTA** — khi API trả `402 QUOTA_EXCEEDED`/`FEATURE_LOCKED`, show dialog nâng cấp.
4. `src/services/billingService.ts` — `getSubscription()`, `getUsage()`, `checkout()`, `portal()`.
5. `AuthProvider` — bootstrap fetch subscription lúc login, cache vào context để ẩn nút tốn quota.
6. Bật lại menu item Upgrade/Billing trong `src/components/nav-user.tsx`.

---

## 8. Vấn đề cần lưu ý

- **Grandfathering:** user/project hiện có nhận **FREE** khi chưa có subscription. Gate đặt ở `create`
  (không retroactive) → cái đã tạo vẫn chạy, chỉ chặn tạo mới khi vượt. User đang có >2 project vẫn
  giữ nguyên, không xóa.
- **Storage:** ghi `bytes` lúc upload, không gọi S3 list.
- **Reset usage:** `period = "YYYY-MM"`; sang tháng mới counter coi như 0 (không cần cron xóa).
- **PAST_DUE grace:** không khóa ngay khi payment fail — cho vài ngày grace rồi mới downgrade.

---

## 9. Thứ tự triển khai

1. **Schema + seed Plan** — migrate, seed 5 tier (Free/Pro/Max/Team/Business) với quota §3.
   Không ảnh hưởng app đang chạy.
2. **PlanService + UsageCounter** + resolve hybrid context (chỉ đọc, chưa gate).
3. **QuotaGuard** gate 2 seam dễ nhất: tạo project + MCP write (`ai_fix`). Test bằng cách set tier
   trực tiếp trong DB.
4. **Gate version + watch** (capability check cho Free).
5. **Stripe** checkout + webhook + portal.
6. **Frontend**: pricing page → billing tab → upgrade CTA → bật nav menu.
7. Mở rộng gate storage / seats / api keys.

```

```
