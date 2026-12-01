# Deploy Markloop lên AWS full serverless — Design

Sơ đồ: [`aws-serverless-architecture.drawio`](./aws-serverless-architecture.drawio) (ảnh xem nhanh: [`aws-serverless-architecture.png`](./aws-serverless-architecture.png))

> Ngày: 2026-10-28 · Region: `ap-southeast-1` · Tiêu chí số 1: **không ai dùng ≤ $2/tháng, dùng bao nhiêu trả bấy nhiêu**, 100% hạ tầng AWS.

## 1. Hiện trạng

- Backend: Docker image → ECR → **1 EC2 chạy 24/7** (`docs/deploy.md`). Tốn tiền kể cả khi không ai dùng.
- Frontend (`../client`, Vite SPA + bản admin): đang deploy Vercel.
- Storage: S3 bucket `markloop` + CloudFront (giữ nguyên). Email: Resend (giữ — free tier, không phải hạ tầng). Thanh toán: Lemon Squeezy (giữ).

Những chỗ code giả định "1 process sống mãi" — phải sửa trước khi lên Lambda:

| #   | Chỗ                                                                     | Vấn đề trên Lambda                                             |
| --- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | `src/realtime/realtime.gateway.ts` (Socket.IO)                          | Lambda không giữ WebSocket                                     |
| 2   | `src/mcp/mcp-source.service.ts` `chunkSessions` Map + `setInterval`     | chunk rơi vào instance khác → mất                              |
| 3   | `src/mcp/watch-session.service.ts` Map đếm watch đồng thời              | đếm sai giữa nhiều instance → gate billing hỏng                |
| 4   | `ThrottlerModule` storage in-memory (rate limit login/OTP)              | mỗi instance đếm riêng → brute-force dễ hơn                    |
| 5   | `@Cron` (watchdog mỗi phút, reconcile mỗi giờ, cleanup 4h sáng)         | không có process chạy nền; cron mỗi phút giữ DB thức 24/7      |
| 6   | `storage.service.ts` truyền `credentials` từ `AWS_ACCESS_KEY_ID/SECRET` | Lambda cấp creds tạm có `AWS_SESSION_TOKEN` → S3 báo lỗi token |
| 7   | JSON body limit 12MB                                                    | Lambda nhận tối đa 6MB/request                                 |
| 8   | `admin/presence` đọc socket online từ gateway                           | không còn gateway                                              |

`InMemoryCacheService` (chỉ cache analytics admin, chịu được stale) và `mcpSeenTouchedAt` (throttle ghi DB) **giữ nguyên** — mỗi instance cache riêng chỉ làm giảm hit rate.

## 2. Kiến trúc đích

```
                    ┌───────────── CloudFront (app) ── S3 (SPA app + admin, OAC)
Browser ────────────┤
                    └───────────── CloudFront (api) ── Lambda Function URL (RESPONSE_STREAM)
AI agent / MCP ─────────────────────────┘                 │  container image arm64 + Lambda Web Adapter
Lemon webhook ──────────────────────────┘                 │  (NestJS chạy gần như nguyên vẹn)
                                                           ├── Aurora PG express config (ngoài VPC, internet access
                                                           │   gateway, IAM token; min 0 ACU, auto-pause 5')
EventBridge Scheduler ── invoke ──► Lambda (/internal/events)
                                                           ├── S3 (uploads)
Browser ◄── WebSocket ── AppSync Events ◄── HTTP publish ──┘
                              └── Lambda authorizer (verify realtime token, không chạm DB)
```

## 3. Quyết định (đã chốt theo chi phí)

| Thành phần      | Chọn                                                                                                                                                                                                                | Loại bỏ & lý do                                                                                                                                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compute         | **Lambda container image, arm64, 1024MB, timeout 90s**, Lambda Web Adapter (LWA)                                                                                                                                    | ECS/App Runner: không scale về 0. Zip + serverless-express: phải sửa bootstrap, đụng limit 250MB                                                                                                                                                                                                                                         |
| HTTP vào Lambda | **Function URL (auth NONE) sau CloudFront**                                                                                                                                                                         | API Gateway HTTP API: tính $/request + timeout cứng 30s (watch_feedback 50s, Aurora resume 15s). OAC cho Function URL bắt client gửi `x-amz-content-sha256` với POST → hỏng webhook/MCP                                                                                                                                                  |
| DB              | **Aurora PostgreSQL express configuration** (GA 03/2026): Serverless v2, min 0 / max 2 ACU, auto-pause 300s, **ngoài VPC**, kết nối qua internet access gateway (TLS), **IAM auth** (token 15 phút, không mật khẩu) | Aurora public thường: IPv4 public $3.65/tháng → vượt trần $2. Lambda trong VPC + NAT: ~$45/tháng. Lambda trong VPC + IPv6 egress (free): AppSync, Vercel, GitHub Pages không có AAAA (đã `dig`) → hỏng realtime + fetch prototype. DSQL: chưa có hướng dẫn Prisma, enum/index hạn chế. RDS thường: không về 0. RDS Proxy: tính tiền 24/7 |
| Realtime        | **AppSync Events** + Lambda authorizer                                                                                                                                                                              | API GW WebSocket: phải tự lưu connectionId vào DynamoDB, đắt hơn/connection-minute                                                                                                                                                                                                                                                       |
| Cron            | **EventBridge Scheduler** → invoke Lambda (LWA pass-through)                                                                                                                                                        | `@nestjs/schedule`: không chạy được khi Lambda đóng băng                                                                                                                                                                                                                                                                                 |
| Watchdog AI     | **Lịch one-time theo sự kiện** (đặt lúc pin chuyển QUEUED/WORKING) thay cron mỗi phút                                                                                                                               | Cron mỗi phút/15 phút giữ DB thức → $20–60/tháng                                                                                                                                                                                                                                                                                         |
| Rate limit      | **ThrottlerStorage trên Postgres** (request auth vốn đã chạm DB)                                                                                                                                                    | WAF: $5+/tháng cố định. ElastiCache: đắt                                                                                                                                                                                                                                                                                                 |
| Secrets         | **Lambda env vars** (mã hoá at-rest miễn phí), CDK đọc `infra/.env.production` (gitignore)                                                                                                                          | Secrets Manager $0.40/secret/tháng                                                                                                                                                                                                                                                                                                       |
| IaC             | **AWS CDK (TypeScript) trong `infra/`** — package riêng, không vào image app                                                                                                                                        | SAM: env vars phải khai báo từng Parameter                                                                                                                                                                                                                                                                                               |
| Frontend        | **S3 + CloudFront (OAC)**, deploy bằng `aws s3 sync`                                                                                                                                                                | Vercel: không phải AWS                                                                                                                                                                                                                                                                                                                   |
| DNS             | Giữ DNS hiện tại, CNAME → CloudFront; ACM cert ở `us-east-1` (miễn phí)                                                                                                                                             | Route53: $0.50/zone/tháng — chỉ dùng nếu domain đã ở đó                                                                                                                                                                                                                                                                                  |
| Logs            | CloudWatch, retention 7 ngày                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                        |

## 4. Thay đổi server

Nguyên tắc: giữ nguyên tên class/method public để call site đổi ít nhất. Không comment trong code.

### 4.1 Chạy được trên Lambda

- `Dockerfile` (stage `runner`): thêm `COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:0.9.1 /lambda-adapter /opt/extensions/lambda-adapter`. Ngoài Lambda extension này không chạy → image vẫn dùng được cho EC2/local.
- Env Lambda: `PORT=8080`, `AWS_LWA_INVOKE_MODE=response_stream`, `AWS_LWA_READINESS_CHECK_PATH=/health`, `AWS_LWA_PASS_THROUGH_PATH=/internal/events`.
- `storage.service.ts`: bỏ khối `credentials` → SDK tự dùng default chain (env local / role trên Lambda, có session token). Không set `AWS_REGION`/`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` trong env Lambda (biến reserved, Lambda tự cấp).
- `prisma.service.ts`: pool `max: 3, idleTimeoutMillis: 1000, connectionTimeoutMillis: 30000` — idle ngắn để không giữ connection qua lúc Lambda đóng băng (Aurora mới pause được); timeout 30s đủ chờ Aurora resume (~15s). Khi `DATABASE_IAM_AUTH=true`: tách host/port/user/database từ `DATABASE_URL` (không mật khẩu) bằng `new URL()`, `ssl: true`, `password: () => signer.getAuthToken()` (`@aws-sdk/rds-signer`, ký SigV4 local, không gọi mạng; mỗi connection mới lấy token mới). Local giữ nguyên `DATABASE_URL` có mật khẩu.
- `idle_session_timeout`: express config chỉ dùng default parameter group → đặt bằng `ALTER ROLE postgres SET idle_session_timeout = '60s'` (1 lần, trong migration SQL) để connection mồ côi của Lambda đóng băng không chặn auto-pause.
- `main.ts`: JSON/urlencoded limit `12mb` → `5mb`. Payload lớn hơn đi qua presigned upload / `publish_chunked` (đã có).
- Middleware **origin-verify**: nếu `ORIGIN_VERIFY_SECRET` được set, mọi request (trừ `POST /internal/events`) phải có header `x-origin-verify` khớp (`timingSafeEqual`), không thì 403. CloudFront gắn header này. Chặn gọi thẳng Function URL để giả `X-Forwarded-For` (vô hiệu rate limit).
- `TRUST_PROXY_HOPS`: đặt theo chuỗi CloudFront → Function URL; xác nhận bằng log `req.ip` = IP thật khi verify.

### 4.2 Cron → `/internal/events`

- Bỏ `ScheduleModule` và mọi `@Cron`; giữ nguyên các method job.
- `InternalEventsController` `POST /internal/events`, body `{ job, secret }`; so `secret` với `CRON_SECRET` (`timingSafeEqual`). Dispatch bằng map handler (`{ 'daily-maintenance': ..., 'ai-sweep': ... }`).
- `daily-maintenance` (1 lần/ngày, 04:00 `Asia/Ho_Chi_Minh`): `CleanupService.purgeExpiredRows` + `BillingReconcileService.reconcileExpiredSubscriptions` (hằng giờ → hằng ngày; webhook vẫn là đường chính, grace 6h giữ nguyên) + xoá `ThrottleHit`, `McpWatchLease`, `McpChunkSession` hết hạn.
- `ai-sweep`: chạy `AiWatchdogService.expireStalePins()` (logic giữ nguyên).
- `AiSweepScheduler.scheduleSweep(delayMs)`: tạo schedule one-time `at(...)` trong group `markloop-ai-sweep`, `ActionAfterCompletion: DELETE`, tên `ai-sweep-<phút-epoch>` (trùng tên → bỏ qua ConflictException ⇒ tối đa 1 schedule/phút). Gọi với `QUEUED_STALE_MS + 60s` khi pin chuyển QUEUED, `WORKING_STALE_MS + 60s` khi chuyển WORKING. Điểm gọi: `PinService.setAiStatus` và các method service gọi các hàm repo set QUEUED/WORKING (`pin.repo.ts` ~L216, L237, L254, L339 — tìm caller khi implement). Không có `AI_SWEEP_SCHEDULER_ROLE_ARN` (local) → no-op.
- Dependency mới: `@aws-sdk/client-scheduler`.

### 4.3 State ra khỏi RAM

- **Chunk publish**: `McpSourceService.chunkSessions` → 2 bảng Postgres `McpChunkSession { id, projectId, bytes, createdAt }` + `McpChunk { sessionId, seq, content }` (cascade delete), truy cập qua `McpChunkRepository`. Các method `startChunk/appendChunk/assembleChunk/cancelChunk/dropSession` thành `async` (5 call site trong `publish_chunked` thêm `await`). Bỏ `setInterval` sweep; giữ check TTL 10 phút bằng `createdAt`; session hết hạn bị xoá trong `daily-maintenance`. (Chọn DB thay S3: DB đang thức trong lúc MCP chạy, không cần lifecycle rule, test được qua repo.)
- **Watch lease**: model mới `McpWatchLease { id, entityKey, expiresAt }` (index `entityKey, expiresAt`). `tryAcquire(key, limit)`: đếm lease còn hạn → `< limit` thì insert với `expiresAt = now + maxWait + 30s`; `release` = delete theo id. Race 2 acquire cùng lúc có thể vượt 1 slot — chấp nhận (gate mềm).
- **Rate limit**: model `ThrottleHit { key (PK), hits, expiresAt }` + `PostgresThrottlerStorage implements ThrottlerStorage` (1 câu `INSERT … ON CONFLICT DO UPDATE … RETURNING` trong repo). Đăng ký qua `ThrottlerModule.forRoot({ throttlers, storage })`.
- Migration Prisma: `add_serverless_state` (4 bảng: `McpChunkSession`, `McpChunk`, `McpWatchLease`, `ThrottleHit`).

### 4.4 Realtime → AppSync Events

Kênh (namespace `markloop`):

- `/markloop/project/<projectId>` — **chỉ server publish**: `pin:created|status|deleted`, `comment:created`, `prototype:updated`, `agent:seen`.
- `/markloop/peers/<projectId>` — client publish/subscribe: `cursor:move`, `comment:typing`, `presence:ping`, `presence:leave`.
- `/markloop/user/<userId>` — chỉ server publish: `notification:created`.

Auth:

- `POST /realtime/token` (optional auth, giống quyền xem project hiện tại) body `{ projectId? }` → validate user đầy đủ như `handleConnection` cũ (block/đổi mật khẩu/role) + quyền xem project → trả `{ token, httpDomain, realtimeDomain }`. Token = JWT HS256 ký bằng `REALTIME_TOKEN_SECRET`, exp 1h, claim `ch: string[]` (kênh được subscribe) và `pub: string[]` (kênh được publish = chỉ `peers/<id>`).
- Lambda authorizer (`infra/realtime-authorizer.ts`, không dependency, `node:crypto`): verify chữ ký + `exp`; `EVENT_CONNECT` → hợp lệ là cho; `EVENT_SUBSCRIBE` → channel ∈ `ch`; `EVENT_PUBLISH` → channel ∈ `pub`, hoặc `role: 'server'`. Không chạm DB.
- Server publish: `RealtimeGateway` giữ tên + tên method, đổi thân thành `fetch POST https://<httpDomain>/event` với token `role: 'server'` (tự ký, cache tới gần hết hạn). Method thành `async` và **mọi call site `await`** (21 chỗ) — Lambda đóng băng ngay sau response, promise không await có thể không bao giờ gửi. Lỗi publish chỉ log, không làm hỏng request.
- Event > 240KB (giới hạn AppSync): gửi bản rút gọn `{ id }`, client tự refetch. Kiểm tra kích thước `PinWithComments` khi implement.
- Bỏ `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`.
- Revocation: như hiện tại (chỉ kiểm khi connect/subscribe), token sống tối đa 1h.

Admin presence: `GET /admin/presence` → user có `UserActivityLog` trong 5 phút gần nhất (xấp xỉ). Nếu log quá thưa, ghi thêm activity `realtime_connect` khi cấp token.

## 5. Thay đổi client (`../client`)

- Module `src/lib/realtime-client.ts`: WebSocket thuần theo protocol AppSync Events (`connection_init`, `subscribe`, `publish`, `ka`, `data`), tự reconnect + refresh token. Không thêm dependency (bỏ `socket.io-client`).
- `useRealtime.ts`: subscribe `project/<id>` + `peers/<id>`; presence = client ping 20s, peer coi offline sau 45s không ping, gửi `presence:leave` khi unload. Danh sách presence hiện sau ≤1 nhịp ping (thay cho response `project:join`). Cursor throttle ≤5 event/s (AppSync tính tiền theo event × người nhận).
- `notifications-context.tsx`: subscribe `user/<id>`.
- `useAdminRealtime.ts`: bỏ socket, poll `GET /admin/presence` mỗi 30s.
- Hosting: build → `aws s3 sync dist s3://<app-bucket> --delete` + invalidation `/index.html`. SPA fallback: CloudFront trả `/index.html` cho 403/404. Bản admin (`dist-admin`) = bucket/distribution thứ hai. Bỏ `vercel.json` sau cutover.

## 6. Hạ tầng (`infra/`, CDK TypeScript, 1 stack `MarkloopStack` + 1 stack cert `us-east-1` nếu dùng domain riêng)

- **Không VPC nào cả**: Lambda chạy ngoài VPC, Aurora express nằm ngoài VPC.
- **Aurora**: tạo 1 lần bằng `infra/scripts/create-db.sh` (CloudFormation/CDK chưa xác nhận hỗ trợ express config): `aws rds create-db-cluster --with-express-configuration --engine aurora-postgresql --db-cluster-identifier markloop --serverless-v2-scaling-configuration MinCapacity=0,MaxCapacity=2,SecondsUntilAutoPause=300` (AWS CLI ≥ 2.34.16; tên flag scaling kiểm lại bằng `aws rds create-db-cluster help` lúc chạy). Bật `--deletion-protection`, backup 1 ngày. Script in ra endpoint + `DbClusterResourceId` → ghi vào `infra/.env.production` (`DATABASE_URL=postgresql://postgres@<endpoint>:5432/postgres?sslmode=require`, `DB_CLUSTER_RESOURCE_ID=...`).
- **Lambda API**: `DockerImageFunction` từ `../Dockerfile`, `Platform.LINUX_ARM64`, 1024MB, timeout 90s, env từ `.env.production` (lọc biến reserved) + biến LWA + `DATABASE_IAM_AUTH=true`, Function URL `InvokeMode.RESPONSE_STREAM`, quyền `rds-db:connect` trên `arn:aws:rds-db:<region>:<account>:dbuser:<DB_CLUSTER_RESOURCE_ID>/postgres`, quyền S3 bucket uploads, `scheduler:CreateSchedule` trên group + `iam:PassRole` cho scheduler role, log retention 7 ngày.
- **CloudFront API**: origin `FunctionUrlOrigin` + custom header `x-origin-verify`, `CachePolicy.CACHING_DISABLED`, `OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER`, mọi method, origin read timeout 60s.
- **CloudFront + S3 frontend**: 2 bucket private (app, admin) + OAC, error response 403/404 → `/index.html` 200.
- **AppSync Events**: `EventApi` auth `AWS_LAMBDA` (connection/subscribe/publish), namespace `markloop`, authorizer `NodejsFunction` (`infra/realtime-authorizer.ts`), cache kết quả authorizer 300s.
- **Scheduler**: schedule `daily-maintenance` `cron(0 4 * * ? *)` tz `Asia/Ho_Chi_Minh`, input `{ job, secret }`; schedule group `markloop-ai-sweep`; role cho Scheduler invoke Lambda.
- **S3 uploads bucket**: import bucket `markloop` có sẵn, chỉ cấp quyền cho role Lambda.
- Outputs: API domain CloudFront, app/admin domain + bucket, AppSync http/realtime domain, Aurora endpoint.

## 7. Deploy & cutover

1. `infra/scripts/create-db.sh` (1 lần) → `cdk bootstrap` (1 lần) → `cdk deploy`.
2. `prisma migrate deploy` từ máy local: `DATABASE_URL` có mật khẩu = token từ `aws rds generate-db-auth-token --hostname <endpoint> --port 5432 --username postgres` (URL-encode, sống 15 phút). Không cần mở cổng/bật public gì thêm.
3. Dữ liệu: `pg_dump -Fc` từ DB hiện tại (xác định DB đang ở đâu) → `pg_restore` vào Aurora (cùng cách lấy token, `PGPASSWORD=<token> PGSSLMODE=require`). Freeze ghi (tắt container EC2) trong lúc dump để không mất dữ liệu.
4. Cập nhật cấu hình ngoài: Google OAuth redirect URI, Lemon webhook URL, `FRONTEND_URL/APP_ORIGIN/ADMIN_ORIGIN`, `VITE_API_URL` → domain mới (nếu đổi domain).
5. DNS CNAME → CloudFront. Deploy frontend lên S3.
6. Verify (mục 9). OK → terminate EC2, release Elastic IP (nếu có), xoá DB cũ sau 1 tuần giữ snapshot, xoá image cũ trên ECR repo `markloop`.

## 8. Chi phí ước tính (Singapore; giá Aurora/ACU cần xác nhận trên trang giá AWS)

**Không ai dùng (DB đang ngủ):**

| Hạng mục                                                          | ~$/tháng                                                    |
| ----------------------------------------------------------------- | ----------------------------------------------------------- |
| Aurora compute khi ngủ (0 ACU)                                    | 0                                                           |
| Internet access gateway / IPv4                                    | 0 (AWS không công bố phí riêng — xác nhận bằng bill, mục 9) |
| Aurora storage (~1–2GB) + backup (trong mức free = dung lượng DB) | 0.1–0.3                                                     |
| Daily maintenance đánh thức DB ~6 phút/ngày                       | ~0.3                                                        |
| ECR image (~0.5GB), S3 SPA, CloudWatch Logs                       | < 0.2                                                       |
| Lambda, CloudFront, EventBridge Scheduler, AppSync Events         | 0 (free tier)                                               |
| **Tổng**                                                          | **≈ $0.5–1** (trần $2)                                      |

Không tính: dung lượng S3 uploads hiện có (đang trả sẵn), domain/Route53 (nếu dùng: +$0.50).

**Khi dùng:**

- Aurora thức: 0.5 ACU × ~$0.12–0.20/ACU-giờ ≈ **$0.06–0.10/giờ**, ngủ lại sau 5 phút không query. Ví dụ dùng 4h/ngày ≈ $8–13/tháng.
- Lambda: free 1M request + 400k GB-s/tháng (≈ 110 giờ chạy ở 1GB). Một agent chạy `watch_feedback` liên tục tốn ~3.600 GB-s/giờ (Lambda tính cả lúc chờ) → hết free tier sau ~110 giờ watch/tháng, sau đó ~$0.05/giờ watch.
- AppSync Events: ~$1/triệu operations sau free tier; cursor là nguồn tốn chính → throttle ≤5/s.

## 9. Kiểm chứng trước khi tắt EC2

- `yarn lint`, `yarn format`, `npx tsc -b --noEmit`, `yarn test` xanh (test mới cho: `PostgresThrottlerStorage`, watch lease, chunk DB, internal events secret, authorizer, cấu hình pool IAM).
- Smoke qua CloudFront: login (cookie refresh set đúng domain), tạo project, ghim pin, comment, upload ảnh, MCP `list_feedback` + `publish_chunked` (≥2 chunk) + `watch_feedback`, Lemon webhook test event, Google OAuth.
- Realtime: 2 trình duyệt cùng project thấy pin/comment/cursor/presence của nhau; notification tới đúng user; user không có quyền bị từ chối subscribe.
- Rate limit: gọi `/auth/login` 6 lần/phút qua CloudFront → lần 6 bị 429; gọi thẳng Function URL → 403.
- Scale-to-zero: không request 10 phút → metric `ServerlessDatabaseCapacity` = 0; request tiếp theo thành công (đo thời gian, kỳ vọng < 20s). Nếu thấy lỗi "Connection terminated" sau khi Lambda thức dậy → thêm retry 1 lần trong `PrismaService`.
- `ai-sweep`: tag agent không ai nhận → sau ~16 phút pin thành FAILED + có notification.
- Billing: để idle 3 ngày → Cost Explorer lọc service RDS + VPC (Public IPv4) phải ≈ chỉ còn storage. Nếu thấy phí gateway/IPv4 làm vượt $2 → báo lại để cân nhắc DSQL.

## 10. Đánh đổi đã chấp nhận

- Request đầu tiên sau ≥5 phút không ai dùng: chờ ~15s (Aurora resume) + ~2s cold start Lambda.
- Aurora truy cập được từ internet qua gateway, bảo vệ bằng TLS + IAM token 15 phút (không có mật khẩu để lộ).
- Express config: không gắn VPC được về sau, chỉ default parameter group, chỉ KMS key mặc định. Muốn chuyển sang cấu hình đầy đủ = tạo cluster mới + restore.
- Body request tối đa ~5MB (trước 12MB).
- `watch_feedback` gọi đúng lúc DB đang ngủ có thể vượt 60s timeout của CloudFront (15s resume + 50s chờ) → agent nhận 504 một lần và gọi lại.
- Danh sách presence hiện chậm ≤20s khi vào project; admin presence là xấp xỉ.
- Subscription hết hạn bị hạ gói trễ tới ~24h nếu webhook bị rơi (trước ~1h).
- Local dev không còn cron tự chạy; gọi tay `POST /internal/events` khi cần.

## 11. Ngoài phạm vi

- Đổi Resend → SES, đổi Lemon → provider khác.
- CI/CD tự động (deploy tay bằng `cdk deploy` + `aws s3 sync` trước; thêm pipeline khi deploy thường xuyên).
- Multi-AZ / replica / WAF.
