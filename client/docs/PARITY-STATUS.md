# Parity Build — Status (sarus vs gamma)

> Branch: feat/parity-build. Mục tiêu: port các tính năng tốt từ bản cũ (gamma/feedback-saas) sang sarus — ADDITIVE, không đổi cấu trúc, không merge thẳng main.

## ✅ Đã ship (branch feat/parity-build)

| #   | Tính năng                     | Tóm tắt 1 dòng                                                                        | Ref          |
| --- | ----------------------------- | ------------------------------------------------------------------------------------- | ------------ |
| 1   | Rename "Slug" → "Link Review" | Đổi label i18n (en/vi), giữ nguyên logic auto-generate + sửa tay                      | CHANGELOG §1 |
| 2   | Project card stats            | Dòng "N chưa apply · pin · auto-fix · cần quyết" + status dot từ `project.stats`      | CHANGELOG §2 |
| 3   | Workspace card mosaic         | Lưới 2×2 thumbnail project (Figma-style) từ `workspace.projects`                      | CHANGELOG §3 |
| 4   | Workspace detail header       | Switcher + attach project có sẵn + mời + create project                               | CHANGELOG §4 |
| 5   | Projects sort dropdown        | Sort recent / name / pins (`stats.total`)                                             | CHANGELOG §5 |
| 6   | Project card actions          | Copy review link + rename (dialog → `update`)                                         | CHANGELOG §6 |
| 7   | Paste image vào compose       | Paste clipboard → upload → preview thumbnail → gửi `imageUrl`; render trong PinDrawer | CHANGELOG §7 |
| 8   | Settings MCP Guide            | Prompt cards copy được + tips, custom cho domain feedback/prototype-review            | CHANGELOG §8 |
| 9   | Avatar màu deterministic      | `avatarColorFor(name)` hash → palette 12 màu vivid, bỏ `hue` cố định                  | CHANGELOG §9 |

## ⏳ Sắp làm (planned)

> Cập nhật 2026-06-11: đối chiếu lại với code — phần lớn các mục dưới đã ship từ lâu.

| #   | Việc                                      | Mô tả                                                                | Repo   | Trạng thái                                  |
| --- | ----------------------------------------- | -------------------------------------------------------------------- | ------ | ------------------------------------------- |
| 1   | Global top-bar                            | Đẩy project actions + avatar stack + workspace switcher vào header   | client | ✅ xong (`header-slot.tsx`, CHANGELOG §10)  |
| 2   | Workspace switcher ở global header        | Dropdown "Chuyển workspace" + tick WS hiện tại + "Tạo workspace mới" | client | ✅ xong (`workspace-switcher.tsx`, §10)     |
| 3   | Avatar stack                              | Layout gamma (ring/overlap -space-x, +N overflow)                    | client | ✅ xong (`avatar-stack.tsx`)                |
| 4   | Invites FRONTEND                          | ShareDialog "Link tham gia" + copy link + page `/invite/:token`      | client | ✅ xong (`invite-accept.tsx` + ShareDialog) |
| 5   | Paste-image mở rộng                       | Reply composer + panel project-detail                                | both   | ✅ xong (§13/§30)                           |
| 6   | Prototype URL auto-gen cho Upload/AI flow | From-URL = user nhập; Upload = auto từ host; AI = sinh sau           | both   | chưa làm                                    |
| 7   | Keybinding system                         | Bê từ bản cũ                                                         | client | ✅ xong (§14)                               |
| 8   | Seed project thật                         | Markloop Helpdesk / C2S Dashboard qua gamma MCP `get_source`         | both   | chưa làm                                    |
