/* eslint-disable */
// @ts-nocheck
export const FIX_MEMORY = [
  {
    feedback: 'Sửa UI của suggest question theo ảnh',
    type: 'behavior-logic',
    fix: 'Converted .list-row from icon+text full-width rows to outlined chip pills (rounded 999px, border 1px solid var(--line), padding 10px 16px, content-width, no icons). Vertical stack giữ nguyên với gap 8px. Hover state: bg cream + border ink-muted.',
    reason: null,
    src: 'corpus',
  },
  {
    feedback: 'giỏ hàng cho lên trên header, cạnh x',
    type: 'behavior-logic',
    fix: 'Moved bag button từ bar-tray xuống panel-header next to close X. Markup: .ph-actions container wrapping .ph-bag (32px round, hover cream-tint) + .ph-close. Red-dot badge giữ behavior (display khi has-bag).',
    reason: null,
    src: 'corpus',
  },
  {
    feedback: 'đã có track order ở trên rồi thì bỏ ở đây đi',
    type: 'structural',
    fix: 'REFINED: trayDots ẩn ONLY in resting state (via .ai-mode.state-resting #trayDots { display: none }), still visible khi panel expanded (focused/response/detail/aftercat). Track order item bỏ khỏi tray-menu vì đã có ở Commonly Asked chips. Kept Attach + Emoji items.',
    reason:
      'REFINED: trayDots ẩn ONLY in resting state (via .ai-mode.state-resting #trayDots { display: none }), still visible khi panel expanded (focused/response/detail/aftercat). Track order item bỏ khỏi tray-',
    src: 'corpus',
  },
  {
    feedback: 'bỏ nút send đi, click vào field đã mở chat rồi',
    type: 'behavior-logic',
    fix: 'BUGFIX: huge SVG icon in typeahead dropdown. Root cause: pin1 implementation removed .list-icon CSS (set width/height) — but renderTypeahead() at line 3243 emits <svg class="list-icon"> without inline width/height attributes → defaults to 100% container width. Fix: added inline width=18 height=18 + ',
    reason:
      'REFINED: sendBtn ẩn ONLY in resting state, show khi panel expanded. Color: default neutral cream (--send-resting), turn primary purple (--ai-purple) khi .ai-mode.has-text (user typed text). Existing C',
    src: 'corpus',
  },
  {
    feedback: 'có thể thêm motion bounce khi scroll xuống dưới, hoặc sau bao nhiêu giây',
    type: 'behavior-logic',
    fix: 'REFINED: bounce CHỈ trigger khi bar collapsed thành FAB (.bar.compact mode — auto-triggered khi scroll xuống >80px qua existing scroll handler). Apply: .ai-mode.state-resting .bar.compact { animation: barBounce 6s ease-in-out 2s infinite }. Khi bar full pill state (top page), không bounce. Removed c',
    reason:
      'REFINED: bounce CHỈ trigger khi bar collapsed thành FAB (.bar.compact mode — auto-triggered khi scroll xuống >80px qua existing scroll handler). Apply: .ai-mode.state-resting .bar.compact { animation:',
    src: 'corpus',
  },
  {
    feedback: 'cho fit width với text, đang thừa khoảng trắng',
    type: 'structural',
    fix: 'REVISED per feedback: không fit tight to text mà chỉ giảm fixed width. Rollback syncBarTextWidth JS + flex:0 0 auto. Now: .ai-mode.state-resting .bar { width: 280px } (was 320) + .has-bag .bar { width: 340px } (was 390). .bar-text-area giữ flex: 1. Bar có 1 chút padding sau text dài nhất nhưng không',
    reason:
      'REVISED per feedback: không fit tight to text mà chỉ giảm fixed width. Rollback syncBarTextWidth JS + flex:0 0 auto. Now: .ai-mode.state-resting .bar { width: 280px } (was 320) + .has-bag .bar { width',
    src: 'corpus',
  },
  {
    feedback:
      'Khi đoạn chat tin nhắn kéo dài xuống phía dưới out khỏi box chat như là khi select recommend similar thì cần focus vào việc kéo đến cuối đoạn tin nhắn giống trải nghiệm của AI conversation',
    type: 'behavior-logic',
    fix: 'REVISED to ChatGPT pattern (per Thienan flow clarification): unified floating button thay vì force auto-scroll. While AI streaming → button shows ••• dots (generating indicator) via isStreaming flag set in streamText start/end. Removed forced auto-scroll pinning. Button click → smooth scroll to bott',
    reason:
      'REVISED to ChatGPT pattern (per Thienan flow clarification): unified floating button thay vì force auto-scroll. While AI streaming → button shows ••• dots (generating indicator) via isStreaming flag s',
    src: 'corpus',
  },
  {
    feedback:
      'Khi đoạn conversation dài mà khi kéo lên trên thì cần một icon chevolet down để xuống dứoi cùng của conversation (bắt được last messenger ở dứoi cùng) trải nghiệm ux || [làm rõ thêm]: Giống như trải nghiệm của Chatgpt, khi đang scroll ngược lên tầm 30-40% viewport của ô chat thì sẽ có button icon để kéo xuống dứoi last messenger lại',
    type: 'behavior-logic',
    fix: "FIX bug 'chạy theo text' + notch artifact: (1) Moved #chatJumpDown OUT of scrollable .panel-body → vào .chat-col (non-scroll parent) as sibling. (2) position: absolute, bottom 16px, left 50% + translateX(-50%) → anchored fixed bottom-center, KHÔNG scroll theo content. (3) .chat-col thêm position: re",
    reason:
      'REVISED: same unified button. Khi generate xong (isStreaming=false) + content below viewport OR user scroll lên ≥30% viewport (clientHeight*0.3) → button shows ↓ chevron. At bottom + not streaming → h',
    src: 'corpus',
  },
  {
    feedback:
      'Ô input này hơi bé về chiều rộng từ trên xuống, kham khảo các ô input khác. Ví dụ như hình. Không thêm button send như để avatar brand store bên trái phù hợp như layout của fin như này',
    type: 'structural',
    fix: 'Tăng brand avatar size 32→40px (+ icon 16→20px) trong resting pill. Scoped .ai-mode.state-resting .bar:not(.compact) .bar-sparkle — KHÔNG ảnh hưởng compact FAB avatar (giữ 36px). Adjusted padding-left 10→8px để avatar lớn hơn vẫn cân đối. Bar height ~60px.',
    reason:
      'REFINED to match Fin screenshot: .ai-mode.state-resting .bar:not(.compact) { padding: 12px 12px 12px 10px; border-radius: 999px }. (1) Full pill bo tròn đầy (999px) như Fin button. (2) Avatar/sparkle ',
    src: 'corpus',
  },
  {
    feedback:
      'logic của việc history dropdown này nữa, khi nào thì sẽ tạo session mới khi nào cũ, có update thêm logic cho add session mới hay không?',
    type: 'behavior-logic',
    fix: "Chốt mô hình: 1 conversation 'open' / session, đa lượt (append), KHÔNG xoá thread mỗi query. Tạo MỚI khi: chưa có conversation open / bấm New chat (+) / auto-resolve hết hạn. Thêm nút New chat. Tái sử dụng lifecycle codebase (getConversationBySessionId / getLatestOpenConversation / createConversatio",
    reason: null,
    src: 'corpus',
  },
  {
    feedback: 'Tiêu đề thread có thể không dùng AI sinh được không?',
    type: 'behavior-logic',
    fix: 'Tiêu đề thread = deterministic: tên sản phẩm (thread gắn 1 SP) / câu user đầu cắt gọn / field title nếu store có. KHÔNG dùng AI.',
    reason: null,
    src: 'corpus',
  },
  {
    feedback: 'sao tôi xem không thấy phần bag và phần [history dropdown] này nhỉ?',
    type: 'structural',
    fix: 'Bổ sung History dropdown (icon đồng hồ header → list nhiều cuộc hội thoại đã lưu, tiêu đề + thời gian) vào spec chat-history; phân biệt rõ với Recent panel (Recent = hoạt động phiên; History dropdown = các conversation đã lưu, vào từ header bất cứ lúc nào).',
    reason: null,
    src: 'corpus',
  },
  {
    feedback:
      'ở task này có cho back lại recent trên desktop không? tôi nhớ ở trong prototype đã có rồi. Còn cái này trên mobile những cái này đã được define ở task nào chưa?',
    type: 'structural',
    fix: 'Recent = 1 panel/store chung: desktop hiện ở cột trái state-detail khi chat trống; mobile ở cuối panel focused. Bổ sung screenshot cả desktop + mobile. Sở hữu: C own store + product row, A render/query, B continue-logic.',
    reason: null,
    src: 'corpus',
  },
  {
    feedback: 'lấy nguyên màn hình mobile đi cho đủ context do nhìn cái này vẫn giống web quá',
    type: 'visual-css',
    fix: 'Screenshot mobile trong tài liệu = chụp NGUYÊN màn hình device (full viewport, có header/input/context), KHÔNG clip riêng element (clip nhìn giống web, mất context mobile).',
    reason: null,
    src: 'corpus',
  },
  {
    feedback:
      "Sản phẩm chưa chat → openDetail; sản phẩm đã chat → vào thẳng chat (continue). [các cái 'món' này là sản phẩm gì vậy → đổi 'món' thành 'sản phẩm']",
    type: 'behavior-logic',
    fix: "Thuật ngữ: 'món' → 'sản phẩm' cho rõ. Logic chip: sản phẩm chưa có chat (productChatThreads trống) → 'Ask about it' → openDetail + seed advisor; sản phẩm đã có chat → 'Continue conversation' → continueProductChat (vào thẳng chat, không mở lại detail).",
    reason: null,
    src: 'corpus',
  },
  {
    feedback: 'chữ New màu chói quá, đổi tông nhẹ giống các nhãn khác',
    type: 'visual-css',
    fix: '.mode-card.ai .mode-card-status.new{background:#fff;color:#5f6b76;border:1px solid #d9dde2}',
    reason: null,
    src: 'task',
  },
  {
    feedback: 'nút Manage chìm quá, khó thấy là nút bấm',
    type: 'visual-css',
    fix: '.mode-card.ai .mode-card-btn{border:1px solid #c9ccd1;box-shadow:0 1px 2px rgba(0,0,0,.14)}',
    reason: null,
    src: 'task',
  },
  {
    feedback:
      'pin applied + comment MỚI sau apply → prompt cũ im lặng loại trừ ("excluded on purpose") → AI ngu hơn đọc "applied, không redo" và bỏ qua',
    type: 'structural',
    fix: 'Comment với ts > lastApplyTs tự surface (kể cả không tick); gắn 🔔 NEW (after last apply); block Applied reframe thành ⚠️ Applied ≠ done — đọc NEW comments (5c2300c)',
    reason: null,
    src: 'live',
  },
  {
    feedback: 'click vào input thì focus ring bị cắt cạnh trái — overflow-y-auto clip cả trục ngang',
    type: 'behavior-logic',
    fix: 'Symmetric horizontal padding (-mx-1 + px-1) trên scrollable parent để ring có chỗ render đều cả 2 mép (a18cf8b)',
    reason: null,
    src: 'live',
  },
  {
    feedback: 'Logo đang bị dính vào chữ',
    type: 'visual-css',
    fix: 'Fix logo dính chữ ở detail-panel header: thêm .gap10{gap:10px} (class dùng nhưng chưa định nghĩa trong CSS → avatar sát tên).',
    reason: null,
    src: 'live',
  },
  {
    feedback: 'phần này nhìn AI quá, làm tự nhiên lên giống các design system khác',
    type: 'visual-css',
    fix: 'v3: giữ v2 (ai-suggest box đã trung tính, eyebrow slate, CTA primary đen). Không redo.',
    reason: null,
    src: 'live',
  },
  {
    feedback:
      'phần này đẩy lên 12 comments nó giống động thread quá nhiều thứ được cập nhật, người dùng không focus được',
    type: 'behavior-logic',
    fix: 'Applied inline note: dim single line (text-muted-foreground), no emerald bg/box. Wall of green gone at 12+ applied items (e50100f)',
    reason: null,
    src: 'live',
  },
  {
    feedback: 'với 13 pins, 13 trash + 13 before/after luôn-hiện thành noise, scroll mất focus',
    type: 'behavior-logic',
    fix: 'Pin-row Trash + Before/after: opacity-0 group-hover:opacity-100, chỉ hiện khi rê chuột vào row. Card project cũng hover-only footer (e50100f + b206456)',
    reason: null,
    src: 'live',
  },
  {
    feedback: 'default filter Tất cả → user thấy wall 12 applied + 1 open, mất focus vào việc cần làm',
    type: 'behavior-logic',
    fix: 'Smart default: reopen > open > all (theo bucket non-empty đầu tiên). User click chip thì lock choice — không tự override (e50100f)',
    reason: null,
    src: 'live',
  },
  {
    feedback:
      '4 stat cards (Pins/Open/Applied/Version) chunky, full row, equal weight — như dashboard chrome',
    type: 'visual-css',
    fix: 'Collapse stats 1 dòng dim text dưới title: "13 pin · 0 chưa apply · 13 đã apply · v7". Classification rolls in same line, no colored bg (c27958e)',
    reason: null,
    src: 'live',
  },
  {
    feedback: 'badge auto-fix (emerald) / cần quyết (amber) với bg màu nhìn rất AI-tooling chrome',
    type: 'visual-css',
    fix: 'Bỏ colored bg, chuyển thành small dim text inline với stats line — không pill màu (c27958e)',
    reason: 'tốt hơn rồi',
    src: 'live',
  },
  {
    feedback:
      'Các tag liên quan đến AI đừng dùng màu mè, sử dụng cách nào vẫn nổi bật nhưng đừng dùng các label màu tím xanh nó quá giống AI',
    type: 'visual-css',
    fix: "v3: giữ v2 (.chip.magic nền trung tính + slate + viền). Comment 'màu khác nhẹ nhàng hơn' không selected trong batch này → chưa apply.",
    reason:
      'Tạm oke nhưng mà nếu không dùng màu mè có thể dùng màu khác nhẹ nhàng hơn để diễn đạt. Nhưng respond tạm chấp nhận được',
    src: 'live',
  },
  {
    feedback: 'Background màu tím, chữ màu tím nhìn quá AI',
    type: 'visual-css',
    fix: 'AI bar (AI Agent handled...) bỏ nền tím + chữ tím: re-tone token --bg-magic/--text-magic/--icon-magic sang slate trung tính (light + dark mode).',
    reason: null,
    src: 'live',
  },
  {
    feedback:
      'Animation thu hút chú ý (bounce/nudge/proactive) phải idle-gated + tắt khi user active — KHÔNG loop vô hạn',
    type: 'behavior-logic',
    fix: '- Spec: trigger = idle ≥ N giây (đề xuất con số nhưng để **TBD/configurable/A/B**, đừng hardcode như final — [[feedback-no-auto-priority]]). - Mỗi lần chạm ngưỡng → 1 đợt ngắn; có thể lặp sau mỗi chu kỳ idle kế, nhưng từng đợt, không liên tục. - Reset idle timer + hủy animation NGAY khi có bất kỳ ac',
    reason:
      '2026-05-22, SRS Bar+Panel — em spec FAB bounce `6s infinite` (copy y prototype). Cậu chủ sửa: "không nên lặp vô hạn, chỉ rung khi user ở trên màn quá lâu; họ click/scroll/chuyển trang thì không rung".',
    src: 'chat-correction',
  },
  {
    feedback:
      'Use black/dark buttons (not green), minimize color usage in UI designs — only use accent color when truly needed',
    type: 'visual-css',
    fix: 'In all Markloop UI designs, primary buttons = black. Checkboxes, toggles, selected states = dark neutral. Only use brand color sparingly for status indicators, not for interactive controls.',
    reason:
      'Green buttons and excessive green accents look too colorful. Reference: "Create proactive chat" button style = black rounded button with white text.',
    src: 'chat-correction',
  },
  {
    feedback:
      'Compare design/prototype output vs reference pixel-perfect before presenting. Applies to .pen designs AND HTML prototypes.',
    type: 'visual-css',
    fix: '1. **Design (.pen):** - Screenshot output → đặt cạnh reference - Check: same sections? same layout? same data/labels? same hierarchy? - Chạy qa-design.md checklist + self-critique TRƯỚC khi show DRAFT - LUÔN design entry screen đầu tiên (buyer input/context → AI response) - Khi có reference visual →',
    reason:
      'Nhiều sessions bị rework vì rush present: thiếu sections, sai layout, gradient thay vì solid, badge shape sai. User phải chỉ ra nhiều lần cùng 1 lỗi.',
    src: 'chat-correction',
  },
  {
    feedback:
      '"\\"Looks too AI\\" feedback → de-magic recipe: re-tone magic tokens to neutral slate (token-level, light+dark), keep ONLY the CTA in primary, soften don\'t strip semantic color"',
    type: 'visual-css',
    fix: 'Any design-fix where feedback flags purple/violet/"magic" theming as feeling artificial. Grep for the magic tokens, re-tone globally, verify light+dark, keep CTA primary. Related: [[feedback_black_button_neutral]], [[feedback_widget_minimal_style]], [[feedback_no_gradients_hierarchy]].',
    reason:
      'Confirmed across a full helpdesk review round (2026-05-26) — user verdict "khá tốt, prompt 1 phát ăn ngay". User explicitly praised the token-level re-tone + CTA-only-primary logic, and refined that g',
    src: 'chat-correction',
  },
  {
    feedback:
      '"When applying design feedback from the widget, scope changes strictly to the pinned element subtree — past sessions broke unrelated UX flows"',
    type: 'visual-css',
    fix: "1. Before editing per pin: grep the file for the element's id/class/data-* — any other reference is a risk zone. 2. If a feedback requires touching shared code (state machine, scroll handler, parent layout) → **pause and ask user** before proceeding. Better ship 3 of 5 pins than break working flows.",
    reason:
      'Anh Sẻ session 2026-05-19 — applied 4 design feedback pins in one batch (move trayBag, remove trayDots, remove sendBtn, add bar bounce). Several touched shared state/scroll handlers → broke unrelated ',
    src: 'chat-correction',
  },
  {
    feedback:
      '"Images attached in feedback pin replies are designer mockups (intended UI), not screenshots of current state — implementer should reproduce, not just reference"',
    type: 'visual-css',
    fix: '- Khi đọc pin có image attachment → mặc định coi như designer\'s intended design, reproduce as close as possible - Khi gửi prompt sang AI dev (send-to-claude.py) → phải highlight rõ "designer mockup attached — implement to match this image" thay vì coi như reference screenshot - Không hỏi lại "đây là',
    reason:
      'Trong session 2026-05-19 anh Sẻ làm rõ về pin `mpc46uh55jry` (text: "Sửa UI của suggest question theo ảnh") — ảnh đính kèm là proposed redesign của AI panel (Aurelie Recommend for you + Commonly Asked',
    src: 'chat-correction',
  },
  {
    feedback:
      "Compare design output against reference screenshot carefully before presenting to user — don't rush",
    type: 'visual-css',
    fix: 'Sau khi design xong, đặt screenshot cạnh reference và check: (1) same sections? (2) same layout structure? (3) same data/labels? (4) same visual hierarchy? Chỉ present khi tất cả match.',
    reason:
      'Session Export KPI — Before frame thiếu Customer feedback section, thiếu charts, thiếu comparison arrows (↓ 100%), card layout sai (individual cards thay vì card container). User phải chỉ ra nhiều lần',
    src: 'chat-correction',
  },
  {
    feedback:
      '"Trong feedback-saas, chạy `next build` khi `next dev` đang chạy làm hỏng .next cache → \\"Cannot find module \'./NNN.js\'\\". Stop dev trước khi build."',
    type: 'visual-css',
    fix: 'Trước khi `next build` để verify, **dừng dev server trước** (hoặc chấp nhận phải clear `.next` + restart dev sau build). Đừng để build và dev chạy chồng trên cùng `.next`. Liên quan: [[feedback-check-before-present]] (build-before-push của feedback-saas).',
    reason:
      'Standing rule của tôi là "luôn `next build` trước khi push để verify compile". Nhưng nếu dev server đang chạy song song, build clobber `.next` của dev → corrupt cache. Đây là lỗi vận hành, KHÔNG phải ',
    src: 'chat-correction',
  },
  {
    feedback:
      'Remove gradient fills from widget concepts — they look AI-generated. Use solid colors + icons/images instead. Order tracking screens too monotone with single-color repeating.',
    type: 'visual-css',
    fix: 'When designing widget screens, default to solid color backgrounds (white, light gray, brand accent as flat fill). Use icons (lucide/material) and stock/AI images for visual interest. Hierarchy comes from typography scale, spacing, and color contrast — not from gradient decoration.',
    reason:
      'Gradients are a telltale sign of AI-generated design. Real product design is often simpler — solid colors + well-chosen icons/images create better hierarchy than decorative gradients.',
    src: 'chat-correction',
  },
  {
    feedback: 'Rules for organizing .pen wireframe files — zones, headers, flow structure',
    type: 'visual-css',
    fix: '- Khi tạo section mới: thêm white header text (fontSize ≥48) + description (fontSize ≥24) - Spacing giữa zones: ≥100px - Label format: "── SECTION NAME ──" - Flow descriptions bên dưới header: mô tả trigger → action → result Bổ sung thêm: 5. **Deprecated screens** — đánh dấu rõ "DEPRECATED" trong he',
    reason:
      'Dark canvas background → text màu khác khó đọc khi zoom out. White headers visible ở mọi zoom level. Zone labels giúp navigate file nhanh khi có nhiều screens.',
    src: 'chat-correction',
  },
  {
    feedback:
      '.pen files must have clear zone headers, screen labels, annotations for dev — not just raw screens',
    type: 'visual-css',
    fix: 'Mỗi .pen file phải có structure: Zone Header → Screens + Labels → Annotations. Tham khảo Proactive_chat_Productpage.pen (có section headers, numbered flows, component library riêng).',
    reason:
      'Anh Sẻ review file design OOS recommendations bị loạn vì screens không có context, không chia zone, không chú thích.',
    src: 'chat-correction',
  },
  {
    feedback:
      'Canonical pattern for proactive chat in Markloop AI Mode — unified single card (image + eyebrow chip + product info / divider / bar with question + CTA). Confirmed Evg76 in Design/chatty-ai-mode-bar.pen',
    type: 'visual-css',
    fix: 'Khi build mới bất kỳ proactive chat case nào trong AI Mode (size picker, color dropdown, cart return, recommendation, restock, cross-sell, gift guide, etc.) → dùng cấu trúc này. KHÔNG dùng separate floater above bar (rejected V1 transparent overlay). KHÔNG dùng AI accent purple (anti-pattern per [[f',
    reason:
      'Anh Sẻ đã evaluate 4 variants (V1 transparent / V2 soft card / V3 unified / V4 inline). Pick V3 unified vì: visual coherent như "expanded bar", clear interaction zone, product context + AI question đề',
    src: 'chat-correction',
  },
  {
    feedback:
      "Remove Entry 2, auto-dismiss hardcoded not in settings, merchant settings must be lean — automate what users don't need to think about",
    type: 'behavior-logic',
    fix: 'When designing merchant-facing config for any Markloop feature, default to automation. Only add a setting if there\'s a clear merchant use case for customizing it. Ask: "Would a merchant actually change this?" If not → hardcode it.',
    reason:
      'Team feedback — fewer options = less friction for merchant, faster setup, fewer support tickets. Only expose settings that merchants genuinely need to control.',
    src: 'chat-correction',
  },
  {
    feedback:
      'Prototype must pixel-perfect match design, each task gets separate file, check before presenting',
    type: 'visual-css',
    fix: 'Sau khi build prototype → screenshot → compare with .pen design → fix → THEN present.',
    reason:
      'Nhiều lần prototype bị sai style (gradient border, button layout, badge shape) mà chỉ phát hiện khi anh Sẻ review → waste time iterating.',
    src: 'chat-correction',
  },
  {
    feedback:
      'For simple feature requests with clear before/after — ask for real screenshots first, match real layout, keep SRS minimal',
    type: 'visual-css',
    fix: 'Khi nhận task FE/UI đơn giản → hỏi screenshot thật TRƯỚC → match layout → After mockup → SRS gọn → Notion. Tối đa 2 iterations.',
    reason:
      'Session TASK-018 tốn 5+ iterations vì không thu thập đủ context trước khi bắt tay làm. Mỗi lần anh Ân phải gửi thêm screenshot và chỉnh sửa.',
    src: 'chat-correction',
  },
  {
    feedback:
      "Don't over-engineer with external services — pick the simplest solution that works (e.g. code blocks > file hosting)",
    type: 'behavior-logic',
    fix: 'Khi cần share file/data, ưu tiên: (1) inline content (code block, table) → (2) local files → (3) external hosting. Chỉ dùng external service khi inline không khả thi.',
    reason:
      'Session Export KPI — thử paste.rs, transfer.sh, file.io đều fail, mất thời gian. Cuối cùng dùng code block trong Notion — cách đơn giản nhất và reliable nhất.',
    src: 'chat-correction',
  },
  {
    feedback:
      '"SRS từ prototype phải quét HẾT animation/micro-interaction của component (keyframes, delay, trigger, điều kiện dừng), không tả tĩnh"',
    type: 'visual-css',
    fix: '- Trước khi viết mỗi SRS surface: `grep -nE "@keyframes|animation:|transition:|setTimeout" prototype` cho component đó → liệt kê từng cái. - Tả: trigger (sự kiện/điều kiện), delay, duration, iteration (1 lần / infinite), easing, **điều kiện dừng/pause** (hover, scroll, state change, reduced-motion).',
    reason:
      '2026-05-22, SRS pilot Bar+Panel bị cậu chủ flag thiếu **2 lần liên tiếp**: (1) alignment + animation anchor theo vị trí, (2) **bounce nhẹ của compact FAB** (`barBounce 6s ease-in-out 2s infinite`, pau',
    src: 'chat-correction',
  },
  {
    feedback:
      "\"SRS: phân biệt IN-SCOPE vs OUT-OF-SCOPE — KHÔNG phải 'có UI/có trong prototype hay không'. In-scope (kể cả no-UI, chưa có trong prototype) → giữ + DEFINE, tag **(Optional)** nếu chưa dựng UI; chỉ out",
    type: 'visual-css',
    fix: '- Hỏi đúng câu: "cái này có nằm trong scope task không?" (không phải "có UI chưa?"). - In-scope no-UI (logic: debounce, fuzzy, session persistence, search history, recovery rules) → define rõ behavior, tag **(Optional)** nếu chưa dựng UI. - Chỉ thứ thật sự defer → mục cuối doc. Liên quan [[feedback-',
    reason:
      '2026-05-22, SRS Search states. Lần đầu cậu chủ nói "cái chưa có trong prototype đừng list / flag Phase 2" → em đẩy recovery/trending/per-page/search-history xuống Phase 2. Cậu chủ sửa: "ý tôi không ph',
    src: 'chat-correction',
  },
  {
    feedback:
      '"User UI/copy prefs (feedback-saas) — tooltips big & actionable & plain (no jargon), (!) icon for long help, no internal labels in UI, show before/after to review."',
    type: 'visual-css',
    fix: 'Mọi UI/copy trong feedback-saas (và các deliverable cho cậu chủ) theo các nguyên tắc trên. Liên quan [[feedback-handdrawn-jitter-palette]] [[feedback-presentation-scannable]].',
    reason:
      'Cậu chủ liên tục chỉnh đúng các điểm này trong 1 session, chê thẳng khi vi phạm (jargon, tooltip bé, nhạt màu, không thấy UI).',
    src: 'chat-correction',
  },
  {
    feedback: 'Border/color/text hierarchy must be applied in .pen designs — no flat same-weight styling',
    type: 'visual-css',
    fix: '1. **Border hierarchy:** Container border lightest (#F1F5F9) → Section border medium (#E2E8F0) → Input border visible (#CBD5E1) → Focus border darkest (primary color) 2. **Text hierarchy:** Title 600 weight + dark → Active tab 500 + dark → Labels 400 + #64748B → Hint/placeholder 400 + #94A3B8 3. **C',
    reason:
      'Correction AI design used same border weight, same text color (all black) across panel/tabs/inputs → looked unprofessional, no visual structure. User flagged multiple times.',
    src: 'chat-correction',
  },
  {
    feedback:
      '"Animation rời rạc / \'icon nhảy vào giữa rồi 2 bên thụt sau\' → fix bằng SYNC timing, không đổi vị trí cuối"',
    type: 'visual-css',
    fix: '- Fix = cho tất cả property liên quan (width, padding, radius, avatar resize) DÙNG CHUNG 1 duration + 1 easing; bỏ stagger delay trên opacity để text mờ đồng bộ lúc co. - Easing mượt 2 đầu = easeInOutCubic `cubic-bezier(0.65,0,0.35,1)`. Đối xứng cho cả mở lẫn đóng (collapse ↔ expand). - Text fade-IN',
    reason:
      '2026-05-20, transition resting bar → compact FAB. Em hiểu nhầm là phải neo avatar sang trái (đổi vị trí cuối) → cậu chủ phản đối "compact FAB nó vẫn ở giữa thôi, bạn không hiểu ý tôi". Ý thật: FAB giữ',
    src: 'chat-correction',
  },
  {
    feedback:
      'Widget cards use only 1 accent color (primary CTA), everything else neutral gray hierarchy. No colorful icons, no colored badges, no multi-accent.',
    type: 'visual-css',
    fix: 'Mọi widget card dùng cùng 1 visual language — gray icon, gray divider, gray text, chỉ CTA indigo.',
    reason: 'Nhiều màu nhìn rối, không professional, không đồng bộ với Markloop style hiện tại.',
    src: 'chat-correction',
  },
  {
    feedback:
      'User prefers layered artifact system — canvas (L0 overview) → L1 (mermaid diagrams) → L2 (detailed specs), all linked',
    type: 'behavior-logic',
    fix: '- Canvas đặt ở `vault/ai-workspace/canvas/` - L1, L2 files đặt trong subfolder cùng tên (e.g., `canvas/smart-chat/`) - Mỗi file có `## Links` section trỏ lên zoom out và xuống zoom in - Obsidian wikilinks `[[filename]]` để navigate - Mermaid diagrams cho flows, sequences, quadrant charts, gantt - Us',
    reason:
      'User muốn thấy toàn cảnh trước (canvas), rồi drill down vào chi tiết. Giúp review ở mọi level depth.',
    src: 'chat-correction',
  },
];

export const NEG_MEMORY = [];
