# Parity Build — Status (sarus vs gamma)

> Branch: feat/parity-build. Mục tiêu: port các tính năng tốt từ bản cũ (gamma/feedback-saas) sang sarus — ADDITIVE, không đổi cấu trúc, không merge thẳng main.

## ✅ Đã ship (branch feat/parity-build)

| #   | Tính năng                   | Tóm tắt 1 dòng                                                                                                           | Ref          |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------ |
| 1   | Ops endpoints               | `GET /health` (ping DB) + `GET /auth/me` (authed, strip secret qua `findUniquePublic`)                                   | CHANGELOG §1 |
| 2   | Docker build fix            | Vá Dockerfile (corepack/yarn 4, .dockerignore, copy `generated/`) build EXIT 0; còn blocker prod-run Prisma `.ts` import | CHANGELOG §2 |
| 3   | Project feedback stats      | `statsForProjects` (2 groupBy, không N+1) trả `{open,total,auto,decide}` cho card                                        | CHANGELOG §3 |
| 4   | Workspace project preview   | `GET /workspaces` thêm `projects[]` (≤4, thumbnail) cho mosaic 2×2                                                       | CHANGELOG §4 |
| 5   | MCP suggest_tags + set_tags | 2 MCP tool auto-tag + persist `Pin.intentTags`; `list_feedback` trả `intent_tags`                                        | CHANGELOG §5 |
| 6   | Storage MinIO + upload      | MinIO compose + `POST /upload` (dataUrl→URL) + `Pin/Comment.imageUrl`                                                    | CHANGELOG §6 |
| 7   | Invites backend             | Bảng `Invite` + link tham gia reusable (`/link`, `/accept`, list) + mời bằng email cho user chưa có account              | CHANGELOG §7 |

## ⏳ Sắp làm (planned)

| #   | Việc                                      | Mô tả                                                                                  | Repo   | Trạng thái                       |
| --- | ----------------------------------------- | -------------------------------------------------------------------------------------- | ------ | -------------------------------- |
| 1   | Global top-bar                            | Đẩy project actions + avatar stack + workspace switcher vào header (header đang trống) | client | chưa làm                         |
| 2   | Workspace switcher ở global header        | Dropdown "Chuyển workspace" + tick WS hiện tại + "Tạo workspace mới"                   | client | chưa làm                         |
| 3   | Avatar stack                              | Bê nguyên layout gamma (ring/overlap -space-x, +N overflow)                            | client | màu đã xong (§9), layout pending |
| 4   | Invites FRONTEND                          | ShareDialog "Link tham gia" + copy link + page `/invite/:token` (backend §7 đã xong)   | client | chưa làm                         |
| 5   | Paste-image mở rộng                       | Reply composer + panel project-detail (mới chỉ widget-compose)                         | both   | chưa làm                         |
| 6   | Prototype URL auto-gen cho Upload/AI flow | From-URL = user nhập; Upload = auto từ host; AI = sinh sau                             | both   | chưa làm                         |
| 7   | Keybinding system                         | Bê từ bản cũ                                                                           | client | chưa làm                         |
| 8   | Seed project thật                         | Markloop Helpdesk / C2S Dashboard qua gamma MCP `get_source`                           | both   | chưa làm                         |
