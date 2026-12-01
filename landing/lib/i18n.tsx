"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Locale = "en" | "vi" | "zh";

export const LOCALES: { code: Locale; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "vi", label: "VI" },
  { code: "zh", label: "中文" },
];

type Dict = Record<string, string>;

const en: Dict = {
  "nav.features": "Features",
  "nav.how": "How it works",
  "nav.agents": "AI Agents",
  "nav.signin": "Sign in",
  "nav.cta": "Get started",
  "nav.pricing": "Pricing",
  "nav.contact": "Contact",

  "hero.badge": "Now with MCP-native agents",
  "hero.title.1": "Design together,",
  "hero.title.2": "in a loop.",
  "hero.sub":
    "Markloop is the collaborative canvas for real HTML. Pin feedback on live elements, discuss in threads, and let AI agents apply the fixes — vibe design, not pixel pushing.",
  "hero.cta.primary": "Start free",
  "hero.cta.secondary": "See how it works",
  "hero.note": "Free for small teams · No credit card",

  "trusted.label": "Trusted by design-forward teams",

  "canvas.kicker": "The canvas",
  "canvas.title": "Feedback lives on the design.",
  "canvas.sub":
    "Pins, threads and AI fixes happen on the live HTML itself — not on a screenshot of it.",

  "loop.kicker": "The Loop",
  "loop.title": "Mark it. Discuss it. Ship it.",
  "loop.sub":
    "Every piece of feedback travels one continuous loop — from a pin on the canvas to verified, shipped code.",
  "loop.1.title": "Mark",
  "loop.1.desc":
    "Click any element on a live HTML prototype and pin your feedback exactly where it belongs.",
  "loop.2.title": "Discuss",
  "loop.2.desc":
    "Threads grow around each pin. Teammates, guests and stakeholders align in context.",
  "loop.3.title": "AI Fix",
  "loop.3.desc":
    "Your AI agent — Claude, Cursor, anything MCP — reads the feedback and rewrites the design as code.",
  "loop.4.title": "Verify",
  "loop.4.desc":
    "Before / after diffs, version history and one-click approval close the loop.",

  "showcase.kicker": "In action",
  "showcase.title": "One canvas, the whole loop.",
  "showcase.tab1": "Review together",
  "showcase.tab2": "Close the loop",
  "showcase.tab3": "Ship with AI",

  "features.kicker": "Everything in one canvas",
  "features.title": "Like Figma, if Figma shipped code.",
  "features.sub":
    "Stop translating mockups into markup. In Markloop the design is the HTML — reviewed, discussed and rewritten in place.",
  "features.1.title": "Pinned feedback",
  "features.1.desc":
    "Comments anchor to real DOM elements and survive markup changes. No more screenshot-and-arrow archaeology.",
  "features.2.title": "Threaded discussion",
  "features.2.desc":
    "Nested replies on every pin. Resolve, reopen, and keep the whole decision trail next to the element it shaped.",
  "features.3.title": "MCP-native agents",
  "features.3.desc":
    "Bring your own AI. Scoped API keys let Claude, Cursor or any MCP client read feedback and push fixes autonomously.",
  "features.4.title": "Git-like versions",
  "features.4.desc":
    "Every AI fix lands as a draft version. Review, approve, deny or roll back — a linear history you can trust.",
  "features.5.title": "Workspaces & roles",
  "features.5.desc":
    "Owners, editors, commenters. Public review links for guests. The right people get exactly the right access.",
  "features.6.title": "Vibe design → HTML",
  "features.6.desc":
    "Describe the change, don't drag it. The output is production-grade HTML and CSS you can ship today.",

  "stats.1.label": "pins resolved by AI",
  "stats.2.label": "faster design iteration",
  "stats.3.label": "versions shipped",
  "stats.4.label": "teams in the loop",

  "cta.title": "Stop pushing pixels.",
  "cta.title2": "Start looping.",
  "cta.sub":
    "Spin up a project from a URL, a paste of HTML, or straight from your AI agent — and close your first loop in minutes.",
  "cta.button": "Get started — it's free",

  "pricing.kicker": "Pricing",
  "pricing.title": "Simple pricing, full loop.",
  "pricing.sub": "Start free. Upgrade when you need AI auto-fix and more.",
  "pricing.perMonth": "/month",
  "pricing.popular": "Most popular",
  "pricing.cta": "Get started",
  "pricing.note": "Prices in USD. Cancel anytime.",
  "pricing.f.projects": "{n} projects",
  "pricing.f.aiFixesNone": "No AI auto-fix",
  "pricing.f.aiFixes": "{n} AI auto-fixes / mo",
  "pricing.f.aiFixesUnlimited": "Unlimited AI auto-fixes",
  "pricing.f.storage": "{size} storage",
  "pricing.f.apiKeyOne": "1 API key",
  "pricing.f.apiKeys": "{n} API keys",
  "pricing.f.versions": "Git-like version history",
  "pricing.f.versionsNone": "No version snapshots",
  "pricing.f.watch": "Live watch ({n} concurrent)",
  "pricing.f.watchUnlimited": "Unlimited live watch",

  "contact.kicker": "Contact",
  "contact.title": "Let's talk.",
  "contact.sub":
    "Questions, feedback or a demo — send us a message and we'll reply within one business day.",
  "contact.name": "Your name",
  "contact.email": "Your email",
  "contact.message": "Message",
  "contact.placeholder": "Tell us what you're building…",
  "contact.send": "Send via Gmail",
  "contact.hint":
    "The button opens Gmail with your message pre-filled — nothing is sent until you hit send there.",
  "contact.direct": "Or email us directly:",

  "footer.tagline": "Design together, in a loop.",
  "footer.product": "Product",
  "footer.company": "Company",
  "footer.resources": "Resources",
  "footer.rights": "All rights reserved.",
};

const vi: Dict = {
  "nav.features": "Tính năng",
  "nav.how": "Cách hoạt động",
  "nav.agents": "AI Agents",
  "nav.signin": "Đăng nhập",
  "nav.cta": "Bắt đầu ngay",
  "nav.pricing": "Bảng giá",
  "nav.contact": "Liên hệ",

  "hero.badge": "Đã hỗ trợ agent chuẩn MCP",
  "hero.title.1": "Thiết kế cùng nhau,",
  "hero.title.2": "trong một vòng lặp.",
  "hero.sub":
    "Markloop là canvas cộng tác cho HTML thật. Ghim feedback lên từng element, thảo luận theo thread, và để AI agent tự áp dụng chỉnh sửa — vibe design, không kéo từng pixel.",
  "hero.cta.primary": "Dùng miễn phí",
  "hero.cta.secondary": "Xem cách hoạt động",
  "hero.note": "Miễn phí cho team nhỏ · Không cần thẻ",

  "trusted.label": "Được tin dùng bởi các team thiết kế hiện đại",

  "canvas.kicker": "Canvas",
  "canvas.title": "Feedback sống ngay trên thiết kế.",
  "canvas.sub":
    "Pin, thread và bản sửa của AI diễn ra trên chính HTML thật — không phải trên một ảnh chụp màn hình.",

  "loop.kicker": "Vòng lặp",
  "loop.title": "Ghim. Thảo luận. Ship.",
  "loop.sub":
    "Mỗi feedback đi trọn một vòng lặp liền mạch — từ chiếc pin trên canvas đến dòng code đã được duyệt và ship.",
  "loop.1.title": "Ghim",
  "loop.1.desc":
    "Click vào bất kỳ element nào trên prototype HTML thật và ghim feedback đúng nơi cần sửa.",
  "loop.2.title": "Thảo luận",
  "loop.2.desc":
    "Thread mọc quanh từng pin. Đồng đội, khách mời và stakeholder thống nhất ngay trong ngữ cảnh.",
  "loop.3.title": "AI sửa",
  "loop.3.desc":
    "AI agent của bạn — Claude, Cursor, hay bất kỳ MCP client nào — đọc feedback và viết lại thiết kế bằng code.",
  "loop.4.title": "Xác nhận",
  "loop.4.desc":
    "So sánh trước / sau, lịch sử phiên bản và duyệt một chạm khép kín vòng lặp.",

  "showcase.kicker": "Thực tế",
  "showcase.title": "Một canvas, trọn vòng lặp.",
  "showcase.tab1": "Review cùng nhau",
  "showcase.tab2": "Khép vòng lặp",
  "showcase.tab3": "Ship cùng AI",

  "features.kicker": "Tất cả trong một canvas",
  "features.title": "Như Figma, nhưng ship ra code.",
  "features.sub":
    "Đừng dịch mockup thành markup nữa. Trong Markloop, thiết kế chính là HTML — được review, thảo luận và viết lại tại chỗ.",
  "features.1.title": "Feedback dạng ghim",
  "features.1.desc":
    "Comment neo vào DOM element thật và sống sót qua các lần đổi markup. Hết thời chụp màn hình vẽ mũi tên.",
  "features.2.title": "Thảo luận theo thread",
  "features.2.desc":
    "Trả lời lồng nhau trên mỗi pin. Resolve, reopen — toàn bộ dấu vết quyết định nằm ngay cạnh element.",
  "features.3.title": "Agent chuẩn MCP",
  "features.3.desc":
    "Mang AI của riêng bạn. API key theo scope cho phép Claude, Cursor hay MCP client bất kỳ đọc feedback và đẩy bản sửa tự động.",
  "features.4.title": "Version kiểu Git",
  "features.4.desc":
    "Mỗi bản sửa của AI là một version nháp. Review, duyệt, từ chối hoặc rollback — lịch sử tuyến tính đáng tin.",
  "features.5.title": "Workspace & phân quyền",
  "features.5.desc":
    "Owner, editor, commenter. Link review công khai cho khách. Đúng người, đúng quyền.",
  "features.6.title": "Vibe design → HTML",
  "features.6.desc":
    "Mô tả thay đổi, đừng kéo thả. Đầu ra là HTML & CSS chuẩn production, ship được ngay.",

  "stats.1.label": "pin được AI xử lý",
  "stats.2.label": "vòng lặp thiết kế nhanh hơn",
  "stats.3.label": "version đã ship",
  "stats.4.label": "team trong vòng lặp",

  "cta.title": "Ngừng kéo pixel.",
  "cta.title2": "Bắt đầu vòng lặp.",
  "cta.sub":
    "Tạo project từ URL, dán HTML, hoặc trực tiếp từ AI agent — và khép vòng lặp đầu tiên chỉ trong vài phút.",
  "cta.button": "Bắt đầu — miễn phí",

  "pricing.kicker": "Bảng giá",
  "pricing.title": "Giá đơn giản, trọn vòng lặp.",
  "pricing.sub": "Bắt đầu miễn phí. Nâng cấp khi cần AI auto-fix và nhiều hơn nữa.",
  "pricing.perMonth": "/tháng",
  "pricing.popular": "Phổ biến nhất",
  "pricing.cta": "Bắt đầu ngay",
  "pricing.note": "Giá tính bằng USD. Hủy bất cứ lúc nào.",
  "pricing.f.projects": "{n} project",
  "pricing.f.aiFixesNone": "Không có AI auto-fix",
  "pricing.f.aiFixes": "{n} lượt AI auto-fix / tháng",
  "pricing.f.aiFixesUnlimited": "AI auto-fix không giới hạn",
  "pricing.f.storage": "{size} lưu trữ",
  "pricing.f.apiKeyOne": "1 API key",
  "pricing.f.apiKeys": "{n} API key",
  "pricing.f.versions": "Lịch sử version kiểu Git",
  "pricing.f.versionsNone": "Không có version snapshot",
  "pricing.f.watch": "Live watch ({n} đồng thời)",
  "pricing.f.watchUnlimited": "Live watch không giới hạn",

  "contact.kicker": "Liên hệ",
  "contact.title": "Cùng trò chuyện.",
  "contact.sub":
    "Câu hỏi, góp ý hay muốn xem demo — gửi lời nhắn và chúng tôi sẽ phản hồi trong một ngày làm việc.",
  "contact.name": "Tên của bạn",
  "contact.email": "Email của bạn",
  "contact.message": "Nội dung",
  "contact.placeholder": "Kể chúng tôi nghe bạn đang xây gì…",
  "contact.send": "Gửi qua Gmail",
  "contact.hint":
    "Nút này mở Gmail với nội dung điền sẵn — thư chỉ được gửi khi bạn bấm gửi trong Gmail.",
  "contact.direct": "Hoặc email trực tiếp:",

  "footer.tagline": "Thiết kế cùng nhau, trong một vòng lặp.",
  "footer.product": "Sản phẩm",
  "footer.company": "Công ty",
  "footer.resources": "Tài nguyên",
  "footer.rights": "Đã đăng ký bản quyền.",
};

const zh: Dict = {
  "nav.features": "功能",
  "nav.how": "工作原理",
  "nav.agents": "AI 代理",
  "nav.signin": "登录",
  "nav.cta": "立即开始",
  "nav.pricing": "定价",
  "nav.contact": "联系我们",

  "hero.badge": "现已支持 MCP 原生代理",
  "hero.title.1": "协同设计，",
  "hero.title.2": "循环不止。",
  "hero.sub":
    "Markloop 是面向真实 HTML 的协作画布。在元素上钉住反馈、在线程中讨论，让 AI 代理自动完成修改——氛围式设计，告别逐像素拖拽。",
  "hero.cta.primary": "免费开始",
  "hero.cta.secondary": "了解工作原理",
  "hero.note": "小团队免费 · 无需信用卡",

  "trusted.label": "深受先锋设计团队信赖",

  "canvas.kicker": "画布",
  "canvas.title": "反馈就在设计之上。",
  "canvas.sub":
    "图钉、线程与 AI 修复都发生在真实 HTML 上——而不是它的截图上。",

  "loop.kicker": "循环",
  "loop.title": "标记、讨论、上线。",
  "loop.sub":
    "每条反馈都走过一条完整闭环——从画布上的图钉，到验证完毕、成功上线的代码。",
  "loop.1.title": "标记",
  "loop.1.desc": "在真实 HTML 原型上点击任意元素，将反馈精准钉在该改的地方。",
  "loop.2.title": "讨论",
  "loop.2.desc": "线程围绕每个图钉展开。队友、访客与利益相关方在上下文中达成一致。",
  "loop.3.title": "AI 修改",
  "loop.3.desc":
    "你的 AI 代理——Claude、Cursor 或任意 MCP 客户端——读取反馈并用代码重写设计。",
  "loop.4.title": "验证",
  "loop.4.desc": "前后对比、版本历史与一键审批，完美闭环。",

  "showcase.kicker": "实战一览",
  "showcase.title": "一块画布，完整闭环。",
  "showcase.tab1": "共同评审",
  "showcase.tab2": "完成闭环",
  "showcase.tab3": "与 AI 上线",

  "features.kicker": "一块画布，应有尽有",
  "features.title": "像 Figma，但直接产出代码。",
  "features.sub":
    "不再把设计稿翻译成标记语言。在 Markloop 中，设计即 HTML——就地评审、讨论与重写。",
  "features.1.title": "钉式反馈",
  "features.1.desc":
    "评论锚定到真实 DOM 元素，标记变更也不会丢失。告别截图加箭头的考古工作。",
  "features.2.title": "线程式讨论",
  "features.2.desc":
    "每个图钉支持嵌套回复。解决、重开——完整决策轨迹就在元素旁边。",
  "features.3.title": "MCP 原生代理",
  "features.3.desc":
    "自带 AI。作用域 API 密钥让 Claude、Cursor 或任意 MCP 客户端自主读取反馈并推送修复。",
  "features.4.title": "类 Git 版本管理",
  "features.4.desc":
    "AI 的每次修改都生成草稿版本。评审、批准、驳回或回滚——值得信赖的线性历史。",
  "features.5.title": "工作区与权限",
  "features.5.desc":
    "所有者、编辑者、评论者。访客可用公开评审链接。合适的人获得恰当的权限。",
  "features.6.title": "氛围设计 → HTML",
  "features.6.desc":
    "描述改动，而非拖拽。产出可直接上线的生产级 HTML 与 CSS。",

  "stats.1.label": "AI 已解决的反馈",
  "stats.2.label": "设计迭代提速",
  "stats.3.label": "已上线版本",
  "stats.4.label": "团队加入循环",

  "cta.title": "别再推像素了。",
  "cta.title2": "开始循环吧。",
  "cta.sub":
    "通过 URL、粘贴 HTML，或直接由 AI 代理创建项目——几分钟内完成你的第一个闭环。",
  "cta.button": "免费开始",

  "pricing.kicker": "定价",
  "pricing.title": "定价简单，闭环完整。",
  "pricing.sub": "免费开始，需要 AI 自动修复等功能时再升级。",
  "pricing.perMonth": "/月",
  "pricing.popular": "最受欢迎",
  "pricing.cta": "立即开始",
  "pricing.note": "价格以美元计，随时可取消。",
  "pricing.f.projects": "{n} 个项目",
  "pricing.f.aiFixesNone": "无 AI 自动修复",
  "pricing.f.aiFixes": "每月 {n} 次 AI 自动修复",
  "pricing.f.aiFixesUnlimited": "无限次 AI 自动修复",
  "pricing.f.storage": "{size} 存储空间",
  "pricing.f.apiKeyOne": "1 个 API 密钥",
  "pricing.f.apiKeys": "{n} 个 API 密钥",
  "pricing.f.versions": "类 Git 版本历史",
  "pricing.f.versionsNone": "无版本快照",
  "pricing.f.watch": "实时预览（{n} 路并发）",
  "pricing.f.watchUnlimited": "无限实时预览",

  "contact.kicker": "联系我们",
  "contact.title": "聊聊吧。",
  "contact.sub": "疑问、反馈或预约演示——给我们留言，一个工作日内回复。",
  "contact.name": "您的姓名",
  "contact.email": "您的邮箱",
  "contact.message": "留言内容",
  "contact.placeholder": "告诉我们您在构建什么…",
  "contact.send": "通过 Gmail 发送",
  "contact.hint": "按钮会打开 Gmail 并预填内容——在 Gmail 中点击发送才会寄出。",
  "contact.direct": "或直接发邮件至：",

  "footer.tagline": "协同设计，循环不止。",
  "footer.product": "产品",
  "footer.company": "公司",
  "footer.resources": "资源",
  "footer.rights": "保留所有权利。",
};

const DICTS: Record<Locale, Dict> = { en, vi, zh };

type I18nContextValue = {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    // read the persisted locale after hydration — reading localStorage in the
    // initial state would mismatch the server-rendered (EN) markup
    const saved = window.localStorage.getItem("markloop-locale");
    if (saved === "en" || saved === "vi" || saved === "zh") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(saved);
      document.documentElement.lang = saved === "zh" ? "zh-CN" : saved;
    }
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    window.localStorage.setItem("markloop-locale", l);
    document.documentElement.lang = l === "zh" ? "zh-CN" : l;
  }, []);

  const t = useCallback(
    (key: string) => DICTS[locale][key] ?? DICTS.en[key] ?? key,
    [locale]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <LocaleProvider>");
  return ctx;
}
