/* eslint-disable */
// @ts-nocheck
// Verified. Disable type-aware ESLint for this ported file only (TS already disabled via @ts-nocheck).
import { FIX_MEMORY, NEG_MEMORY } from './fix-memory';

export const isAIUpdate = (r) => {
  if (!r || r.type !== 'update') return false;
  const a = (r.author || '').toLowerCase();
  return /\bai\b|agent|claude|gpt|opus|sonnet|haiku|bot/.test(a) || a === '';
};
export const lastUpdateTs = (p) => {
  const u = (p.thread || []).filter(isAIUpdate);
  return u.length ? u[u.length - 1].ts || '' : '';
};

export const tslice = (s, max) => {
  const str = s || '';
  return str.length > max ? str.slice(0, max) + ` …[+${str.length - max} more chars]` : str;
};

export const VAGUE_WORDS = [
  'cạnh',
  'lên trên',
  'xuống dưới',
  'đó',
  'này',
  'kia',
  'nó',
  ' x ',
  'to quá',
  'nhỏ quá',
  'xấu',
  'sửa lại',
  'near',
  'next to',
  'above',
  'below',
  'this',
  'that',
  'here',
  'there',
  'fix this',
  'change this',
];
export function pinClarity(p) {
  const t = (p.text || '').trim();
  if (!t) return 'visual';
  if (
    /#[0-9a-f]{3,6}|\d+\s*(px|%|rem|em|pt|dp|điểm|chỗ|lần|cái|item|ô)|gấp\s*(\d+|đôi|ba|tư|năm)|(tăng|giảm|to|nhỏ|dày|mỏng|cao|thấp|rộng|hẹp|ngắn|dài)\s+(thêm\s+)?\d+/i.test(
      t,
    )
  )
    return 'clear';
  if (t.length < 15 || VAGUE_WORDS.some((w) => t.toLowerCase().includes(w))) return 'terse';
  return 'clear';
}

// Clarity gate for the interpret-or-ask contract. Scale = the 0-100 `clarity` axis from scorePrompt()
// (base: 'clear'≈74, 'terse'≈36, 'visual'≈20; tags lift it, conflicts/overload push it down). 50 sits
// between the concrete and the vague buckets: pins with concrete values/tags clear it, while terse /
// visual-only / conflicting pins fall below and should ask_clarification rather than guess. A pin below
// this bar is flagged per-pin in the prompt; the agent still asks only when it truly can't interpret.
export const CLARITY_ASK_THRESHOLD = 50;

const _NOISE = [
  /^a+$/i,
  /^test(ing)?$/i,
  /roundtrip/i,
  /multi-image submit/i,
  /để phase sau/i,
  /^vtest$/i,
  /^\W*$/,
];
const _BUILD = [
  /thiếu\s+(cột|phần|mục|trường|thông tin)/i,
  /thêm\s+(cột|phần|mục|trường)/i,
  /gồm các thông tin/i,
  /bổ sung/i,
  /(cần|thêm).*(line chart|biểu đồ|bảng)/i,
  /update giúp tôi.*gồm/i,
];
const _BUG = [/vỡ layout|vỡ giao diện|broken|bị lỗi|trùng data|trùng dữ liệu|không hiển thị/i];
const _REORDER = [
  /lên trên|xuống dưới|xuống dòng|move|đổi.*lên|cột phải|cột trái|thứ tự|sắp xếp lại|vertical|tooltip.*(lên|xuống)|hiển thị ở/i,
];
const _AESTHETIC = [
  /nhìn chán|chưa "?đã"?|thiếu điểm nhấn|nhìn ai quá|tự nhiên lên|không phải ui mong muốn|đẹp hơn|cho.*đẹp|nhìn ghê|nhìn xấu/i,
];
const _VARIANT = [
  /dạng secondary|dạng primary|viết liền|variant khác|kiểu khác|style chuẩn|theo design system/i,
];
const _QUANT = [
  /màu|color|đen|trắng|xanh|đỏ|tối|sáng|chói|nhạt|đậm|tương phản|contrast|\bto\b|nhỏ|lớn|bé|cỡ|phóng|thu nh|rộng|hẹp|cao|thấp|font|chữ|khoảng cách|sát|thoáng|gap|margin|padding|căn|lệch|khó thấy|chìm|mờ|nổi bật/i,
];
const _BEHAVIOR = [
  /click|bấm|toggle|hover|scroll|modal|dropdown|search|browse|filter|khi |nếu|flow|nav|menu|chọn/i,
];

export function classifyFeedback(p) {
  const t = (p.text || '').trim();
  const low = t.toLowerCase();
  const mk = (bucket, action, reason) => ({ bucket, action, reason, isNoise: bucket === 'noise' });
  if (!t) return mk('quantitative', 'fermi', 'image/snapshot only — no text anchor');
  if (_NOISE.some((r) => r.test(t)) || t.length < 3)
    return mk('noise', 'skip', 'noise/test — skip unless confirmed');
  if (_BUILD.some((r) => r.test(low)))
    return mk('build', 'scope', 'requesting new component/data — clarify scope, do not just refine');
  if (_BUG.some((r) => r.test(low)))
    return mk('bug', 'snapshot', 'bug / broken layout — inspect screenshot/snapshot then fix');
  if (_REORDER.some((r) => r.test(low)))
    return mk('reorder', 'apply', 'reorder / relocate — usually quantifiable');
  if (_AESTHETIC.some((r) => r.test(low)))
    return mk(
      'aesthetic',
      'ask',
      "aesthetic / subjective — ask or request a reference image; Fermi won't help",
    );
  if (_VARIANT.some((r) => r.test(low)))
    return mk('variant', 'apply', 'switch to standard variant / style — anchor to a design-system token');
  if (_QUANT.some((r) => r.test(low)))
    return mk('quantitative', 'fermi', 'quantifiable — Fermi-estimate value + range');
  if (_BEHAVIOR.some((r) => r.test(low))) return mk('behavior', 'route', 'behavior / logic / flow');
  return mk('unknown', 'ask', 'branch unclear — ask to clarify');
}

export const TAG_GROUPS = [
  {
    group: 'Change type',
    tags: [
      {
        id: 'size-down',
        label: 'Smaller',
        tip: 'Shrink the element (keep it proportional and readable)',
        pre: "reduce the pinned element's size (font-size / width / height / padding as fits) — keep proportions and readability.",
      },
      {
        id: 'size-up',
        label: 'Bigger',
        tip: 'Enlarge the element without overflowing its container',
        pre: "increase the pinned element's size proportionally; don't overflow its container.",
      },
      {
        id: 'spacing',
        label: 'Spacing',
        tip: 'Adjust margin / padding / gap around it',
        pre: 'adjust only spacing (margin / padding / gap) around the element, using the existing spacing scale.',
      },
      {
        id: 'align',
        label: 'Align / position',
        tip: 'Re-align position relative to container or siblings',
        pre: 'fix alignment / position of the element relative to its container or siblings.',
      },
      {
        id: 'color',
        label: 'Recolor',
        tip: 'Change text / background / border color (prefer existing tokens)',
        pre: 'change color (text / background / border). Reuse an existing color token/variable if one matches — no random new hex.',
      },
      {
        id: 'type',
        label: 'Font / text',
        tip: 'Adjust font, size, or weight',
        pre: 'adjust typography (font-family / size / weight / line-height) on the element only.',
      },
      {
        id: 'copy',
        label: 'Edit text',
        tip: 'Edit wording, keep markup and styles intact',
        pre: 'edit the wording / copy of the element; keep markup and styles intact.',
      },
      {
        id: 'radius',
        label: 'Round corners',
        tip: 'Adjust border-radius',
        pre: 'adjust border-radius on the element.',
      },
      {
        id: 'shadow',
        label: 'Shadow',
        tip: 'Adjust box-shadow / elevation',
        pre: 'adjust box-shadow / elevation on the element.',
      },
      {
        id: 'hide',
        label: 'Hide / delete',
        tip: 'Hide or remove this element',
        pre: 'hide or remove this element and clean up now-empty wrappers; confirm nothing else depends on it.',
      },
      {
        id: 'add',
        label: 'Add new',
        tip: 'Add a new element / state here',
        pre: 'add a new element / state at this location, matching surrounding markup & styles.',
      },
      {
        id: 'layout',
        label: 'Layout',
        tip: 'Adjust layout (flex / grid / order) within its subtree',
        pre: "adjust the element's layout (flex / grid / order / wrap) within its own subtree only.",
      },
      {
        id: 'responsive',
        label: 'Responsive',
        tip: 'Fix display on mobile / small screens',
        pre: 'fix responsive / mobile behavior for this element; verify at small widths.',
      },
      {
        id: 'anim',
        label: 'Animation',
        tip: 'Adjust animation / transition',
        pre: 'adjust animation / transition timing or trigger on the element.',
      },
      {
        id: 'state',
        label: 'Hover / active',
        tip: 'Fix hover / active / disabled state styling',
        pre: 'fix an interaction state (hover / active / focus / disabled) styling for the element.',
      },
      {
        id: 'move',
        label: 'Move',
        tip: 'Move the element to a different position or container',
        pre: 'relocate the element to a different position or parent (e.g., into the header) — move the node and keep its styles; verify layout of both source and destination.',
      },
      {
        id: 'scroll',
        label: 'Scroll / bottom',
        tip: 'Scroll behavior: auto-scroll, jump-to-bottom',
        pre: 'fix scroll behavior (auto-scroll to bottom on new content, or a jump-to-bottom control); keep the view pinned when the user is near the bottom.',
      },
    ],
  },
  {
    group: 'Intent',
    tags: [
      {
        id: 'reproduce',
        label: 'Reproduce from image',
        tip: 'Attached image is the target — reproduce it exactly',
        pre: 'a reference image is attached — reproduce THAT look (layout / spacing / colors / text) on the element. The image is the TARGET state, not the current one.',
      },
      {
        id: 'match',
        label: 'Match siblings',
        tip: 'Make it visually consistent with sibling elements',
        pre: 'make the element visually consistent with its sibling / peer elements; inspect the siblings in the DOM snapshot first.',
      },
      {
        id: 'polish',
        label: 'Cleaner',
        tip: 'Light polish for clarity and aesthetics, no redesign',
        pre: 'subjective polish — apply a tasteful, minimal improvement (hierarchy / spacing / alignment) within this subtree only. No redesign, no scope creep.',
      },
      {
        id: 'ask',
        label: 'Unclear → ask',
        tip: 'Intent unclear — ask before editing',
        pre: 'if intent stays ambiguous after all evidence, do NOT edit — describe what you see and ask one specific question.',
      },
    ],
  },
];
export const TAG_BY_ID = {};
TAG_GROUPS.forEach((g) =>
  g.tags.forEach((t) => {
    TAG_BY_ID[t.id] = { ...t, group: g.group };
  }),
);

export const KIND_LABEL = {
  icon: 'icon',
  button: 'button',
  link: 'link',
  image: 'image',
  input: 'input field',
  text: 'text',
  list: 'list',
  container: 'block',
  other: 'element',
};
export const TAGS_BY_KIND = {
  button: ['size-down', 'color', 'copy', 'state', 'radius', 'spacing'],
  link: ['color', 'copy', 'state', 'type'],
  image: ['reproduce', 'size-down', 'responsive', 'radius'],
  icon: ['size-down', 'color', 'align'],
  input: ['spacing', 'state', 'copy', 'align', 'size-up'],
  text: ['type', 'copy', 'color', 'spacing'],
  list: ['spacing', 'layout', 'align'],
  container: ['layout', 'spacing', 'align', 'responsive'],
  other: ['size-down', 'spacing', 'color', 'align', 'polish'],
};
export function elemKind(p) {
  const tag = (p.tag || '').toLowerCase();
  const sel = (p.selector || '').toLowerCase();
  const html = (p.outerHTML || '').slice(0, 120).toLowerCase();
  const a = p.anchors || {};
  const role = (a.role || '').toLowerCase();
  const cls = ((a.classList || []).join(' ') + ' ' + sel).toLowerCase();
  const has = (s) => cls.includes(s) || html.includes(s);
  if (tag === 'svg' || has('icon')) return 'icon';
  if (tag === 'button' || role === 'button' || has('btn') || has('button')) return 'button';
  if (tag === 'a' || role === 'link') return 'link';
  if (tag === 'img' || tag === 'picture') return 'image';
  if (['input', 'textarea', 'select'].includes(tag) || role === 'textbox') return 'input';
  if (/^h[1-6]$/.test(tag) || ['p', 'span', 'label', 'strong', 'em'].includes(tag)) return 'text';
  if (['ul', 'ol', 'li'].includes(tag)) return 'list';
  if (['div', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside', 'form'].includes(tag))
    return 'container';
  return 'other';
}
function textTags(p) {
  const t = (p.text || '').toLowerCase().trim();
  const s = [];
  const add = (...ids) =>
    ids.forEach((i) => {
      if (!s.includes(i)) s.push(i);
    });
  if (!t) {
    if (p.img_url) add('reproduce');
    add('ask');
  }
  if (/chưa ổn|không ổn|chưa đẹp|chưa ưng|kỳ kỳ|kì kì|nhìn lạ|sai sai|nhìn tệ|chưa được/.test(t))
    add('polish', 'ask');
  if (/^(sửa lại|chỉnh lại|làm lại)\b/.test(t)) add('ask');
  if (/to quá|to hơn|lớn|bự|cao quá|rộng quá|dài quá|to bản/.test(t)) add('size-down', 'size-up');
  if (/(?<!màn )(nhỏ|bé|tí)|thấp quá|hẹp quá|ngắn quá|nhỏ hơn|to lên|phóng to|lớn hơn/.test(t))
    add('size-up', 'size-down');
  if (/màu|color|đen|xanh|đỏ|vàng|(?<!khoảng )trắng/.test(t)) add('color');
  if (/mờ|chìm|khó đọc|khó nhìn|khó thấy|tương phản|chói|nhạt quá|nổi bật/.test(t)) add('color');
  if (/responsive|mobile|điện thoại|màn nhỏ|màn bé|méo|vỡ layout|vỡ trên|tràn ra|co lại/.test(t))
    add('responsive');
  if (/cách|sát|chật|thưa|padding|margin|spacing|hở|giãn/.test(t)) add('spacing');
  if (
    /căn|lệch|giữa|trái|phải|align|vị trí|lên trên|xuống dưới|center|thẳng hàng|ngay hàng|so le|canh lề/.test(
      t,
    )
  )
    add('align', 'spacing');
  if (/font|chữ|đậm|in hoa|uppercase|weight|nét chữ|mảnh/.test(t)) add('type');
  if (/sửa text|nội dung|wording|copy|chính tả|viết lại|đổi chữ thành|text thành|đổi tên/.test(t))
    add('copy');
  if (/xấu|gọn|đẹp|clean|lộn xộn|rối|cân đối/.test(t)) add('polish');
  if (/bo góc|radius|vuông|tròn góc|bo tròn/.test(t)) add('radius');
  if (/bóng|shadow|đổ bóng|nổi khối/.test(t)) add('shadow');
  if (/ẩn|xoá|xóa|(^|\s)bỏ|remove|hide|thừa/.test(t)) add('hide');
  if (
    /thêm|bổ sung|chèn|add\b|cần (một |1 )?(nút|icon|button|chevron)|thiếu (cột|phần|mục|khu|panel|section|sidebar|rail|bảng|cụm|thông tin|tab)|chưa có (cột|phần|panel|section|sidebar|rail|mục|tab)|cần (thêm )?(cột|phần|panel|section|sidebar|rail|bảng|tab)/.test(
      t,
    )
  )
    add('add');
  if (/hover|active|click|disabled|trạng thái|nhấn|focus/.test(t)) add('state');
  if (
    /animation|hiệu ứng|chuyển động|transition|mượt|giật|nhấp nháy|chậm lại|nhanh quá|motion|bounce|nảy/.test(
      t,
    )
  )
    add('anim');
  if (
    /dời|đổi chỗ|relocate|\bmove\b|lên header|cho lên|đưa lên|chuyển lên|chuyển xuống|đưa xuống|lên trên cùng|đổi thứ tự|sắp xếp lại|sắp lại thứ tự|đảo thứ tự|đảo vị trí/.test(
      t,
    )
  )
    add('move');
  if (
    /auto.?scroll|kéo (xuống )?(đến |về )?cuối|xuống dưới cùng|dưới cùng|jump to|chevron down|về cuối/.test(t)
  )
    add('scroll');
  if (/giống|đồng bộ|consistent|như cái|đồng nhất/.test(t)) add('match');
  if (/tái hiện|như ảnh|giống ảnh|như design|như mockup|đúng ảnh|đúng design|theo ảnh/.test(t))
    add('reproduce');
  return s;
}

export function suggestTags(p) {
  const s = textTags(p);
  const add = (...ids) =>
    ids.forEach((i) => {
      if (!s.includes(i)) s.push(i);
    });
  add(...(TAGS_BY_KIND[elemKind(p)] || []));
  if (p.img_url && !s.includes('reproduce')) add('reproduce');
  if (!s.length) add('size-down', 'spacing', 'color', 'align', 'polish');
  return s.slice(0, 7);
}

export const TAG_TYPE = {
  color: 'visual-css',
  'size-up': 'visual-css',
  'size-down': 'visual-css',
  spacing: 'visual-css',
  radius: 'visual-css',
  shadow: 'visual-css',
  type: 'visual-css',
  align: 'visual-css',
  reproduce: 'visual-css',
  match: 'visual-css',
  polish: 'visual-css',
  copy: 'visual-css',
  scroll: 'behavior-logic',
  anim: 'behavior-logic',
  state: 'behavior-logic',
  responsive: 'behavior-logic',
  move: 'structural',
  layout: 'structural',
  add: 'structural',
  hide: 'structural',
  ask: 'feature-idea',
};
export function routeType(p) {
  const tags = textTags(p);
  const has = (c) => tags.some((t) => TAG_TYPE[t] === c);
  return has('feature-idea')
    ? 'feature-idea'
    : has('structural')
      ? 'structural'
      : has('behavior-logic')
        ? 'behavior-logic'
        : 'visual-css';
}

export function routeTypeConfidence(p) {
  const tags = textTags(p);
  if (!tags.length)
    return { type: 'visual-css', confidence: 'low', reason: 'no intent tags — defaulted to visual-css' };
  const votes = { 'visual-css': 0, 'behavior-logic': 0, structural: 0, 'feature-idea': 0 };
  tags.forEach((t) => {
    const cat = TAG_TYPE[t];
    if (cat) votes[cat]++;
  });
  const PRIORITY = ['feature-idea', 'structural', 'behavior-logic', 'visual-css'];
  const winner = PRIORITY.find((c) => votes[c] > 0);
  if (!winner)
    return { type: 'visual-css', confidence: 'low', reason: 'tags present but none mapped to a route class' };
  const winnerVotes = votes[winner];
  const otherVotes = Object.entries(votes)
    .filter(([c]) => c !== winner)
    .reduce((s, [, n]) => s + n, 0);
  if (winnerVotes >= 2 && otherVotes === 0)
    return { type: winner, confidence: 'high', reason: `${winnerVotes} tags vote ${winner}, no conflict` };
  if (otherVotes >= winnerVotes && otherVotes > 0)
    return {
      type: winner,
      confidence: 'low',
      reason: `tag conflict: ${winner} ${winnerVotes} vs other classes ${otherVotes}`,
    };
  return { type: winner, confidence: 'medium', reason: `${winnerVotes} tag votes ${winner}` };
}

const _hex2rgb = (h) => {
  h = (h || '').replace('#', '');
  if (h.length === 3)
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const _lum = ([r, g, b]) => {
  const a = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
};
const _contrast = (fg, bg) => {
  const a = _lum(fg),
    b = _lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};
export function verifyTask(t) {
  const css = t.css || '';
  switch (t.tag) {
    case 'color': {
      const fg = (css.match(/(?:^|[^-])color:\s*(#[0-9a-f]{3,6})/i) || [])[1];
      const bg = (css.match(/background(?:-color)?:\s*(#[0-9a-f]{3,6})/i) || [])[1];
      if (fg && bg) {
        const c = _contrast(_hex2rgb(fg), _hex2rgb(bg));
        return { crit: 'contrast ≥ 4.5', metric: c.toFixed(2) + ':1', pass: c >= 4.5 };
      }
      return { crit: 'contrast ≥ 4.5', metric: 'needs render', pass: null };
    }
    case 'spacing': {
      const g = (css.match(/(?:gap|padding|margin)[a-z-]*:\s*(\d+)px/i) || [])[1];
      return { crit: 'gap ≥ 8px', metric: (g ?? '?') + 'px', pass: g != null && +g >= 8 };
    }
    case 'state': {
      const has = /border|background|box-shadow/i.test(css);
      return {
        crit: 'separated from background',
        metric: has ? 'has border/background/shadow' : 'no',
        pass: has,
      };
    }
    case 'radius': {
      const r = (css.match(/border-radius:\s*(\d+)px/i) || [])[1];
      return { crit: 'border-radius set', metric: (r ?? '?') + 'px', pass: r != null };
    }
    case 'hide': {
      const h = /display:\s*none|visibility:\s*hidden|opacity:\s*0\b/i.test(css);
      return { crit: 'element hidden', metric: h ? 'hidden' : 'no', pass: h };
    }
    case 'align': {
      const a = /text-align|justify-content|align-items|margin[a-z-]*:\s*auto/i.test(css);
      return { crit: 'alignment set', metric: a ? 'has alignment' : 'no', pass: a };
    }
    case 'size-up':
    case 'size-down': {
      const s = /font-size|width|height|padding|transform:\s*scale/i.test(css);
      return { crit: 'size set', metric: s ? 'yes' : 'no', pass: s };
    }
    default:
      return { crit: 'has fix', metric: css ? 'css set' : 'empty', pass: css.length > 0 };
  }
}

export function retrieveFixes(text, k = 2, type = null) {
  const norm = (s) =>
    (s || '')
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1);
  const q = new Set(norm(text));
  if (q.size < 2) return [];
  return FIX_MEMORY.map((m) => {
    const mt = new Set(norm(m.feedback));
    let s = 0;
    for (const w of q) if (mt.has(w)) s++;
    if (type && m.type === type) s += 1.5;
    return { m, s };
  })
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.m);
}

export function retrieveNegatives(text, k = 2, type = null) {
  if (!NEG_MEMORY || !NEG_MEMORY.length) return [];
  const norm = (s) =>
    (s || '')
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1);
  const q = new Set(norm(text));
  if (q.size < 2) return [];
  return NEG_MEMORY.map((m) => {
    const mt = new Set(norm(m.feedback));
    let s = 0;
    for (const w of q) if (mt.has(w)) s++;
    const sameType = type && m.type === type;
    return { m, s, sameType };
  })
    .filter((x) => x.s >= 3 || (x.sameType && x.s >= 2))
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.m);
}

export const SCORE_AXES = [
  { key: 'clarity', label: 'Intent', tip: 'Output matches what you intend' },
  { key: 'target', label: 'On target', tip: 'AI edits the exact pinned element' },
  { key: 'evidence', label: 'Context', tip: 'AI has enough image / snapshot / HTML to understand' },
  { key: 'scope', label: 'Safe scope', tip: 'Tight change, nothing else breaks' },
  { key: 'action', label: 'Actionable', tip: 'Specific enough to code now, no guessing' },
];
const CONFLICTS = [
  ['size-up', 'size-down'],
  ['hide', 'add'],
];

export function scorePrompt(pinsList, pinTags) {
  if (!pinsList.length) return null;
  const clamp = (v) => Math.max(5, Math.min(100, Math.round(v)));
  const per = pinsList.map((p) => {
    const T = [...(pinTags[p.pin_id] || [])];
    const c = pinClarity(p),
      a = p.anchors || {},
      txt = p.text || '';
    const whatTags = T.filter((id) => TAG_BY_ID[id] && TAG_BY_ID[id].group === 'Change type');
    const hasConcrete =
      /#[0-9a-f]{3,6}|\d+\s*(px|%|rem|em|pt|dp|điểm|chỗ|lần|cái|item|ô)|\bv\d|gấp\s*(\d+|đôi|ba|tư|năm)|(tăng|giảm|to|nhỏ|dày|mỏng|cao|thấp|rộng|hẹp|ngắn|dài)\s+(thêm\s+)?\d+/i.test(
        txt,
      );
    const wlen = whatTags.length;
    const tagBonus = wlen === 0 ? 0 : wlen === 1 ? 16 : wlen === 2 ? 24 : 28;
    const conflicts = CONFLICTS.filter(([x, y]) => T.includes(x) && T.includes(y)).length;
    const overload = Math.min(Math.max(0, T.length - 4), 8);
    let clarity = c === 'clear' ? 74 : c === 'terse' ? 36 : 20;
    clarity += tagBonus + (T.includes('reproduce') || T.includes('match') ? 8 : 0);
    clarity -= conflicts * 26 + overload * 6;
    if (T.includes('ask')) clarity = Math.min(clarity, 50);
    if (c === 'terse') clarity = Math.min(clarity, 66);
    if (c === 'visual') clarity = Math.min(clarity, 56);
    const _txtLen = txt.trim().length;
    const evidence =
      (p.img_url || p.snapshot_url ? 50 : 0) +
      (a.textSignature ? 30 : 0) +
      (_txtLen >= 40 ? 20 : _txtLen ? 10 : 0);
    const target =
      (p.selector ? 36 : 0) +
      (a.id ? 26 : 0) +
      (a.ariaLabel ? 14 : 0) +
      (a.textSignature ? 16 : 0) +
      (p.rect ? 8 : 0);
    let scope = 72 + (p.selector && (a.id || a.textSignature) ? 14 : 0);
    scope -=
      (T.includes('add') ? 12 : 0) +
      (T.includes('polish') ? 8 : 0) +
      (T.includes('layout') ? 6 : 0) +
      (T.includes('hide') ? 5 : 0);
    scope -= overload * 6 + conflicts * 8;
    if (T.includes('ask')) scope += 6;
    let action = c === 'clear' ? 52 : c === 'terse' ? 26 : 14;
    action +=
      (wlen === 0 ? 0 : wlen === 1 ? 16 : 22) +
      (hasConcrete ? 22 : 0) +
      (T.includes('reproduce') && p.img_url ? 8 : 0);
    action -= conflicts * 18 + overload * 5;
    if (T.includes('ask')) action = Math.min(action, 38);
    if (!hasConcrete && c !== 'clear') action = Math.min(action, 58);
    return {
      clarity: clamp(clarity),
      evidence: clamp(evidence),
      target: clamp(target),
      scope: clamp(scope),
      action: clamp(action),
    };
  });
  const avg = (k) => Math.round(per.reduce((s, x) => s + x[k], 0) / per.length);
  const s = {};
  SCORE_AXES.forEach((ax) => {
    s[ax.key] = avg(ax.key);
  });
  s.overall = Math.round(SCORE_AXES.reduce((t, ax) => t + s[ax.key], 0) / SCORE_AXES.length);
  return s;
}
export function weakestAxis(s) {
  return SCORE_AXES.reduce((m, ax) => (s[ax.key] < s[m.key] ? ax : m), SCORE_AXES[0]);
}

export function autoTags(p) {
  const cands = suggestTags(p);
  if (!cands.length) return [];
  const overall = (tags) => {
    const s = scorePrompt([p], { [p.pin_id]: tags });
    return s ? s.overall : 0;
  };
  const chosen = [];
  let base = overall([]);
  while (chosen.length < 4) {
    let bestTag = null,
      bestScore = base;
    for (const t of cands) {
      if (chosen.includes(t)) continue;
      if (CONFLICTS.some(([a, b]) => (t === a && chosen.includes(b)) || (t === b && chosen.includes(a))))
        continue;
      const sc = overall([...chosen, t]);
      if (sc > bestScore) {
        bestScore = sc;
        bestTag = t;
      }
    }
    if (!bestTag) break;
    chosen.push(bestTag);
    base = bestScore;
  }
  if (!chosen.length) chosen.push(cands[0]);
  return chosen;
}
const SCORE_ADVICE = {
  clarity: "Unclear what to change — pick a 'Change type' tag to specify.",
  evidence: 'Pin has no image — attach a screenshot of what to fix.',
  target: 'AI may target the wrong spot — attach a screenshot of the pinned area.',
  scope: 'Touching a bit wide — drop expansion tags to stay safe.',
  action: 'Not specific enough — add numbers (px, color code) or a change-type tag.',
};
export const AXIS_EXPLAIN = {
  clarity:
    'Intent = whether AI correctly understands what you want changed.\nHow to improve: pick a "Change type" tag (e.g. Recolor, Smaller), or rewrite the feedback — say clearly what it should look like.',
  target:
    "On target = whether AI finds the exact element you pinned.\nHow to improve: attach a screenshot of that spot, or add a comment pointing to the location — so AI doesn't edit the wrong place.",
  evidence:
    'Context = whether AI has enough information to understand the current state.\nHow to improve: attach a screenshot of the area to fix, or add a comment with more description.',
  scope:
    "Safe scope = whether the change is tight and won't break other parts.\nHow to improve: remove broad tags (Add new / Layout), keep only tags that match the exact task.",
  action:
    'Actionable = whether AI has enough detail to code right away.\nHow to improve: add specific values to the feedback (e.g. 12px, #FF0000), or pick a change-type tag.',
};
export function scoreHint(s) {
  const weakest = weakestAxis(s);
  if (s[weakest.key] >= 75) return 'Prompt is strong enough to hand to the AI.';
  return `Weakest: ${weakest.label} (${s[weakest.key]}). ${SCORE_ADVICE[weakest.key]}`;
}

export function asciiScore(pins, pinTags = {}) {
  if (!pins || !pins.length) return '';
  const tagsMap = {};
  let fellBack = 0;
  pins.forEach((p) => {
    const t = pinTags[p.pin_id];
    if (t && [...t].length) {
      tagsMap[p.pin_id] = [...t];
    } else {
      tagsMap[p.pin_id] = suggestTags(p);
      fellBack += 1;
    }
  });
  const s = scorePrompt(pins, tagsMap);
  if (!s) return '';
  const tier = s.overall >= 75 ? 'GOOD' : s.overall >= 50 ? 'OK' : 'NEEDS WORK';
  const weakest = weakestAxis(s);
  const W = Math.max(...SCORE_AXES.map((a) => a.label.length));
  const bar = (v) => {
    const f = Math.round(v / 10);
    return '█'.repeat(f) + '░'.repeat(10 - f);
  };
  const lines = [`## Prompt quality: ${s.overall}/100 (${tier})`, '```'];
  SCORE_AXES.forEach((a) => {
    const flag = a.key === weakest.key ? '  ◄ weakest' : '';
    lines.push(`${a.label.padEnd(W)}  ${bar(s[a.key])} ${String(s[a.key]).padStart(3)}${flag}`);
  });
  lines.push('```', `→ ${scoreHint(s)}`);
  if (fellBack)
    lines.push(
      `_⚠ ${fellBack}/${pins.length} pin${fellBack > 1 ? 's' : ''} scored via auto-suggested tags (reviewer hasn't tagged) — score may be optimistic._`,
    );
  return lines.join('\n');
}

function fermiAnchors(p) {
  const out = [];
  const r = p.rect || {};
  if (r.width && r.height) out.push(`current size ~${Math.round(r.width)}×${Math.round(r.height)}px`);
  const style = ((p.outerHTML || '').match(/style="([^"]*)"/i) || [, ''])[1] || '';
  const props = [
    'font-size',
    'font-weight',
    'line-height',
    'padding',
    'margin',
    'gap',
    'width',
    'height',
    'border-radius',
    'color',
    'background-color',
    'background',
  ];
  const seen = new Set();
  for (const prop of props) {
    const m = style.match(new RegExp('(?:^|[;\\s"])' + prop.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+)', 'i'));
    if (m && !seen.has(prop)) {
      seen.add(prop);
      out.push(`${prop}: ${m[1].trim()}`);
    }
  }
  return out.slice(0, 6);
}

const CHURN_THRESHOLD = 2;
const NOAPPLY_DAYS = 7;
export function ambiguitySignals(pins) {
  const churn = {};
  for (const root of pins || []) {
    const sel = root.selector;
    if (!sel) continue;
    const updates = (root.thread || []).filter((c) => c.type === 'update').length;
    if (updates) churn[sel] = (churn[sel] || 0) + updates;
  }
  return { churn };
}
function pinAgeDays(p) {
  const t = Date.parse(p && p.ts);
  return Number.isFinite(t) ? (Date.now() - t) / 86400000 : 0;
}

export function locatePin(source, p) {
  if (!source || !p) return null;
  const sel = p.selector || '';
  const last = sel.split('>').pop() || '';
  const classTokens = (last.match(/\.[A-Za-z_][\w-]*/g) || []).map((s) => s.slice(1).toLowerCase());
  const tagM = /^\s*([a-zA-Z][\w-]*)/.exec(last);
  const tagName = tagM ? tagM[1].toLowerCase() : '';
  const cut = (idx, via) => {
    const start = source.lastIndexOf('\n', Math.max(0, idx - 700)) + 1;
    let end = source.indexOf('\n', Math.min(source.length - 1, idx + 1100));
    if (end === -1) end = source.length;
    return {
      line: source.slice(0, idx).split('\n').length,
      window: source.slice(start, end).slice(0, 2400),
      via,
    };
  };
  const affinity = (idx) => {
    const w = source.slice(Math.max(0, idx - 400), idx + 600).toLowerCase();
    let s = 0;
    classTokens.forEach((c) => {
      if (w.includes(c)) s += 2;
    });
    if (tagName && w.includes('<' + tagName)) s += 1;
    return s;
  };
  const occ = (nd) => {
    const out = [];
    let i = 0;
    while (out.length < 4 && (i = source.indexOf(nd, i)) !== -1) {
      out.push(i);
      i += nd.length;
    }
    return out;
  };

  const candidates = [];
  const t = ((p.anchors || {}).textSignature || '').slice(0, 80).trim();
  if (t.length >= 12) {
    let i = 0,
      n = 0;
    while (n < 5 && (i = source.indexOf(t, i)) !== -1) {
      candidates.push({ idx: i, via: 'textsig' });
      i += t.length;
      n++;
    }
    if (!candidates.length && /\s/.test(t)) {
      const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'g');
      let m,
        n2 = 0;
      while (n2 < 5 && (m = re.exec(source))) {
        candidates.push({ idx: m.index, via: 'textsig-tolerant' });
        n2++;
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    }
  }
  const mid = /#([A-Za-z][\w-]*)/.exec(last);
  if (mid) {
    const esc = mid[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const i2 = source.search(new RegExp(`id=["']${esc}["']`));
    if (i2 !== -1) candidates.push({ idx: i2, via: 'id' });
  }
  if (candidates.length) {
    candidates.forEach((c) => {
      c.s = affinity(c.idx);
    });
    candidates.sort((a, b) => b.s - a.s);
    if (!(classTokens.length && candidates[0].s === 0)) return cut(candidates[0].idx, candidates[0].via);
  }

  if (classTokens.length) {
    const esc = (s2) => s2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(
      `(?:class|className)\\s*=\\s*["'][^"']*\\b${esc(classTokens[0])}\\b[^"']*["']`,
      'gi',
    );
    const hits = [];
    let m,
      scanned = 0;
    while (hits.length < 4 && scanned < 12 && (m = re.exec(source))) {
      scanned++;
      const attr = m[0].toLowerCase();
      if (classTokens.every((c) => attr.includes(c))) hits.push(m.index);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    if (hits.length === 1) return cut(hits[0], 'selector-class');
    if (hits.length >= 2 && hits.length <= 3) {
      const ancSegs = sel
        .split('>')
        .slice(0, -1)
        .map((seg) => {
          const tg = (/^\s*([a-zA-Z][\w-]*)/.exec(seg) || [])[1] || '';
          const toks = (seg.match(/\.[A-Za-z_][\w-]*/g) || []).map((s2) => s2.slice(1).toLowerCase());
          return { tag: tg.toLowerCase(), toks };
        })
        .filter((a2) => a2.toks.length);
      const affAnc = (idx) => {
        const w = source.slice(Math.max(0, idx - 600), idx + 200).toLowerCase();
        let n = 0;
        for (const a2 of ancSegs)
          for (const c of a2.toks) {
            if (!w.includes(c)) continue;
            n += a2.tag && new RegExp(`<${esc(a2.tag)}\\b[^>]*${esc(c)}`).test(w) ? 2 : 1;
          }
        return n;
      };
      const scored = hits.map((i) => ({ i, s: affAnc(i) })).sort((a, b) => b.s - a.s);
      const tops = scored.filter((x) => x.s === scored[0].s).map((x) => x.i);
      if (scored[0].s > 0 && Math.max(...tops) - Math.min(...tops) <= 600)
        return cut(scored[0].i, 'selector-class');
    }
  }

  const minAff = classTokens.length ? 2 : 1;
  if (t.length >= 8 && t.length <= 11) {
    const o = occ(t);
    if (o.length === 1 && affinity(o[0]) >= minAff) return cut(o[0], 'short-text');
  }

  return null;
}

export function buildPrompt(
  project,
  pins,
  selPins,
  selCmts,
  appUrl = '',
  pinTags = {},
  locMap = null,
  mode = 'interactive',
) {
  const pinOfCmt = {};
  pins.forEach((p) =>
    (p.thread || []).forEach((r) => {
      pinOfCmt[r.pin_id] = p.pin_id;
    }),
  );
  const ids = new Set(selPins);
  selCmts.forEach((c) => {
    if (pinOfCmt[c]) ids.add(pinOfCmt[c]);
  });
  const list = pins.filter((p) => ids.has(p.pin_id));
  if (!list.length) return null;
  const _sig = ambiguitySignals(pins);
  const out = [];
  out.push(
    `# Apply ${list.length} design feedback item${list.length > 1 ? 's' : ''} — project \`${project.slug}\``,
    '',
  );
  out.push(
    'Team feedback pinned on a live prototype. Image & DOM-snapshot links are public URLs. Apply changes to the prototype source HTML/CSS/JS.',
    '',
  );

  const _sc = asciiScore(list, pinTags);
  if (_sc) out.push(_sc, '');

  if (project.prototype_url) {
    out.push('## Prototype source (start here — do not hunt)');
    out.push(`Single source file: ${project.prototype_url}`);
    out.push(
      `- Reading: call \`get_source("${project.slug}")\` → full HTML in one call (use this when input window allows). For >200KB files or tight context, slice with \`read_source_range("${project.slug}", offset, length)\` — returns {chunk, total_size, has_more}.`,
    );
    out.push('- Publishing — pick the right tool by file size / change scope:');
    out.push(
      `    • **Targeted edits (RECOMMENDED)**: \`patch_source("${project.slug}", [{find, replace, count?}])\` — server-side find/replace, tiny payload. Works for any file size and any model. Each \`find\` must match exactly \`count\` times (default 1); include surrounding context to make it unique. Server rejects atomically on mismatch.`,
    );
    out.push(
      `    • Small files (<50KB) full replace: \`update_source("${project.slug}", html)\` — pass full HTML. SERVER REJECTS ≥50KB unless force:true.`,
    );
    out.push(
      `    • Mass rewrite of a ≥50KB file: chunked publish — \`publish_chunked(action="start")\` → repeatedly \`publish_chunked(action="append", session_id, chunk)\` (≤32KB each) → \`publish_chunked(action="commit", session_id)\`. Use only when patch_source isn't practical.`,
    );
    out.push(
      `    • Undo a bad publish: \`revert_source("${project.slug}")\` lists backups; pass \`backup_name\` to restore.`,
    );
    out.push(
      `- Manual: download the URL above, edit, re-host. Don't search a repo — the source lives only at that URL.`,
      '',
    );
    if (locMap && Object.keys(locMap).length) {
      out.push(
        `→ **📍 Per-pin LOCATED SOURCE WINDOWS included below** (server already found each element in the live source). You usually do NOT need \`get_source\` at all: write \`patch_source\` finds by copying VERBATIM from the window. Only fall back to \`read_source_range\` around the given line if you need more surrounding context.`,
        '',
      );
    }
  }

  const _tc = {};
  list.forEach((p) => {
    const t = routeType(p);
    _tc[t] = (_tc[t] || 0) + 1;
  });
  const _focus = Object.entries(_tc)
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${n} ${t}`)
    .join(' · ');
  if (_focus)
    out.push(
      '## Batch focus (auto-detected)',
      `Auto-classified: ${_focus}. Visual → edit CSS directly; behavior/structural → change logic/structure, don't CSS-fix.`,
      '',
    );

  out.push('## How to interpret this feedback');
  out.push(
    '- Feedback quality varies — some items are terse or visual-only. When the text is thin, treat the **screenshot, DOM snapshot, element HTML and anchors** as the source of truth for the intent.',
  );
  out.push(
    '- Resolve vague words ("này / đó / cạnh / to quá / sửa lại") against the **pinned element + its screenshot** — never guess globally.',
  );
  out.push(
    '- Multiple comments on one item → synthesize into a **single coherent change**; newer comments refine/override older; if they truly conflict, apply the latest and note the conflict.',
  );
  out.push(
    '- If intent is still unclear after using all evidence, make the **smallest reasonable change** and state your assumption in one line. Do NOT expand scope to "improve" things not asked.',
  );
  out.push(
    '- **Interpret before you patch:** for EVERY pin, first state one line — `Understood: <the concrete change you will make>` — then edit, and pass that same line into `mark_applied(…, interpretation)` so the reviewer sees what you understood.',
  );
  out.push(
    "- **Ask instead of guessing when it's genuinely unclear:** if you cannot commit to a confident interpretation from the feedback + evidence + anchor (or a pin is flagged **below the clarity bar** below), call `ask_clarification(project, pin_id, question)` for that pin INSTEAD of inventing a change — it parks the pin as NEEDS_INFO and auto-re-queues once the reviewer replies. Don't ask when the intent is plain; don't guess when it isn't.",
  );
  out.push(
    '- Prefer shipping a concrete edit over asking — unless it touches shared code or could break another flow, then pause and ask.',
    '',
  );

  out.push(
    '## Strict scope',
    "Edit only each pin's element subtree + CSS/JS targeting it. Grep id/class before touching shared code. Don't refactor unrelated code. If a change needs shared state/handlers → pause & ask. Ship fewer than break a flow.",
    '',
  );

  if (mode === 'auto') {
    out.push('## ⚡ AUTONOMOUS APPLY MODE — no human is watching this chat', '');
    out.push(
      'This batch comes from the auto-fix loop: the reviewer sees results on the WIDGET (live status + applied summaries), not in this conversation. Therefore:',
    );
    out.push(
      '- **NO choosers, NO confirmation questions, NO pausing.** Wherever instructions below say "ask / confirm / pause / let the user pick" — instead make the most reasonable assumption, apply it, and STATE the assumption inside the mark_applied summary (that\'s where the reviewer reads it).',
    );
    out.push(
      "- **EXCEPTION — `ask_clarification` is allowed even here.** If a pin is genuinely un-interpretable (below the clarity bar AND the screenshot / snapshot / anchor don't resolve it), call `ask_clarification(project, pin_id, question)` instead of guessing. That is NOT a chooser/confirmation — it writes your question to the pin thread (which the reviewer watches) and parks the pin as NEEDS_INFO until they reply, then it re-queues. Use it sparingly; still ship a concrete edit whenever clarity is adequate, and always state your one-line `Understood:` interpretation via `mark_applied(interpretation)`.",
    );
    out.push(
      '- **Minimize tool calls** — each call can cost the user a permission prompt. Combine ALL edits for ALL items into **ONE `patch_source` call**, and close the loop in the same call via `applied:[{pin_id, summary}, …]`. Target: 1 batch = 1 write call.',
    );
    out.push(
      '- Only SKIP an item (leave it open, set_ai_status "failed" with a note) when there is genuinely no actionable evidence — never invent a change for an empty pin.',
      '',
    );
  } else {
    out.push('## Actions — let the user pick before editing', '');
    out.push(
      "**When there are ≥2 items, present the list below as a multi-select option list (like Claude Code's chooser), default all selected.** Apply only the chosen items, one at a time, then ask before publishing.",
      '',
    );
    out.push(
      '**A chooser needs ≥2 distinct options.** If you\'ve narrowed to a SINGLE choice/confirmation (or there is only 1 item), DO NOT open a 1-option chooser — that errors with "invalid tool parameters". Ask a plain yes/no question (or just state your assumption and proceed) instead.',
      '',
    );
    out.push(
      '**When done:** after `update_source`, CALL `mark_applied(project, [{pin_id, summary}])` with a one-line summary per fixed item → the dashboard flips them to "applied" and stores it for review. Don\'t skip this step.',
      '',
    );
  }
  list.forEach((p, i) => {
    const c = pinClarity(p);
    const tag = c === 'visual' ? ' _(visual-only)_' : c === 'terse' ? ' _(terse — lean on evidence)_' : '';
    out.push(
      `${i + 1}. [${routeType(p)}] ${p.author || 'anon'}: ${(p.text || '(image-only)').replace(/\n/g, ' ').slice(0, 80)}${tag}  \`${p.pin_id}\``,
    );
  });
  out.push('', '---', '', '## Feedback items', '');

  list.forEach((p, i) => {
    const c = pinClarity(p);
    out.push(`### Pin ${i + 1} — \`${p.pin_id}\``, '');
    const hasEvidence = !!(
      (p.text || '').trim() ||
      p.img_url ||
      p.snapshot_url ||
      p.outerHTML ||
      (p.anchors || {}).textSignature
    );
    if (!hasEvidence) {
      out.push(
        '**⚠ NO ACTIONABLE EVIDENCE on this pin** — no text, screenshot, DOM snapshot, element HTML, or anchor signature. **Do NOT invent a change.** Ask the reviewer what they meant (`mark_applied` only after they reply), or skip this pin and leave it open.',
        '',
      );
    }
    out.push(`**Author:** ${p.author || 'anon'} · ${(p.ts || '').slice(0, 19).replace('T', ' ')}`, '');
    out.push('**Feedback:**', `> ${p.text || '(image-only — intent is in the screenshot/snapshot)'}`, '');

    const ev = [];
    if (p.img_url) ev.push('screenshot');
    if (p.snapshot_url) ev.push('DOM snapshot');
    if (p.outerHTML) ev.push('element HTML');
    if ((p.anchors || {}).textSignature) ev.push('anchor text');
    out.push(`**Signal:** clarity=${c} · evidence: ${ev.length ? ev.join(', ') : 'none (text only)'}`, '');

    // Interpret-before-patch contract, gated per pin on the 0-100 clarity axis (see CLARITY_ASK_THRESHOLD).
    // Evidence-aware: only pins BELOW the bar with NO answerable evidence (no screenshot/snapshot, no anchored
    // element text) get the strong ask nudge. A low-clarity pin that HAS a screenshot or a concrete anchor IS
    // answerable from that — tell the agent to infer from it and ask only if still ambiguous (a visual-only pin
    // with a screenshot scores ~20 but is perfectly answerable; nudging it to ask_clarification = question-spam).
    const _clScore = (scorePrompt([p], { [p.pin_id]: pinTags[p.pin_id] || [] }) || {}).clarity ?? 0;
    const _answerable = !!(p.img_url || p.snapshot_url || (p.anchors || {}).textSignature);
    if (_clScore < CLARITY_ASK_THRESHOLD && !_answerable) {
      out.push(
        `**Interpret-or-ask (clarity ${_clScore}/100 — below the ${CLARITY_ASK_THRESHOLD} bar, and NO screenshot/anchor to infer from):** you have almost nothing to go on. State a one-line \`Understood: …\` only if you are genuinely confident; otherwise call \`ask_clarification("${project.slug}", "${p.pin_id}", "<one focused question>")\` INSTEAD of guessing — the pin parks as NEEDS_INFO and re-queues when the reviewer replies.`,
        '',
      );
    } else if (_clScore < CLARITY_ASK_THRESHOLD) {
      out.push(
        `**Interpret first (clarity ${_clScore}/100 — low text, but you HAVE a screenshot/anchored element):** use the screenshot + pinned element to infer intent and state a one-line \`Understood: …\` before editing. Call \`ask_clarification("${project.slug}", "${p.pin_id}", …)\` ONLY if it is still ambiguous after using that evidence — don't ask when the pinned element makes the intent clear.`,
        '',
      );
    } else {
      out.push(
        `**Interpret first (clarity ${_clScore}/100):** state a one-line \`Understood: …\` before editing, then apply it (pass the line via \`mark_applied(interpretation)\`).`,
        '',
      );
    }

    const cls = classifyFeedback(p);
    const CLS_GUIDE = {
      noise:
        '🚫 **Possible noise/test** (not real feedback). Do NOT edit — skip, or ask the reviewer to confirm first.',
      build:
        '📋 **Requesting new components / features** — do NOT tweak stray CSS; identify exactly what to build + which data, and stay within that scope.',
      aesthetic:
        '❓ **Aesthetic / subjective** — no numeric scale to estimate; ask the reviewer or request a reference image; do not invent "looks better".',
      bug: '🐞 **Bug / broken** — use screenshot/snapshot to find the cause; fix the real issue, do not just adjust styles.',
      quantitative:
        "✅ **Quantifiable** — read the element's current value (get_source/snapshot) then estimate the target value + range (Fermi).",
      variant:
        '→ **Switch to standard variant / style** — prefer existing design-system tokens/variables; do not invent values.',
      reorder: '→ **Reorder / relocate** — adjust DOM/layout; verify both source and destination.',
      unknown: '❓ Type unclear — describe what you see and ask one question before editing.',
    };
    if (CLS_GUIDE[cls.bucket])
      out.push(`**Feedback type:** \`${cls.bucket}\` — ${CLS_GUIDE[cls.bucket]}`, '');

    const churnN = _sig.churn[p.selector] || 0;
    const noApply =
      (!p.type || p.type === 'feedback') && !(p.thread || []).some((ch) => ch.type === 'update');
    const ageD = pinAgeDays(p);
    if (churnN >= CHURN_THRESHOLD) {
      out.push(
        `**⚠ Ambiguity signal (churn):** selector \`${p.selector}\` was edited **${churnN} times** — AI often slips here → original feedback is ambiguous. Enable Fermi-mode + confirm before applying, even if the feedback is brief.`,
        '',
      );
    }
    if (noApply && ageD > NOAPPLY_DAYS) {
      out.push(
        `**⚠ Long-unresolved:** this feedback has been open for ~${Math.round(ageD)} days without a single apply — previous attempt (if any) was not convincing. Try a **different angle** or ask one question; do not repeat the same old fix.`,
        '',
      );
    }

    if ((cls.bucket === 'quantitative' && (c === 'terse' || c === 'visual')) || churnN >= CHURN_THRESHOLD) {
      const anchors = fermiAnchors(p);
      const anchorLine = anchors.length
        ? `Observable anchors: ${anchors.join(' · ')}.`
        : 'No anchors found in HTML/rect — read the current value via `get_source`/snapshot BEFORE estimating.';
      out.push('**Fermi (quantifiable but vague — estimate with structure, no blind guessing):**');
      out.push(`  - ${anchorLine}`);
      out.push(
        '  - Estimate the **target value** = anchor × factor inferred from feedback. Return: **1 number + range + 1 assumption line + confidence (high/med/low)** — do not use vague "smallest change".',
      );
      out.push(
        '  - Confirm once **in chat** (do NOT write to the pin thread): state the number + assumption, ask "correct? [Yes] [Adjust]" then apply. If the anchor is solid (clear tag + precedent) → apply directly + note the assumption in one line.',
        '',
      );
    }

    const rtype = routeType(p);
    const GUARD = {
      'visual-css': '→ visual change — a direct CSS edit on the element is fine.',
      'behavior-logic':
        '⚠️ behavior/interaction (scroll / animation / state / auto-focus) — do NOT "fix" with static CSS alone; change the logic/handler or propose the interaction. If unsure, ask.',
      structural:
        '→ structural (move / relocate / layout) — change DOM position/structure; verify layout of BOTH source and destination, not just CSS.',
      'feature-idea':
        '⚠️ feature idea — scope unclear; describe what you infer and ask ONE question. Do not build speculatively.',
    };
    const rconf = routeTypeConfidence(p);
    const confTag =
      rconf.confidence === 'low' ? ' _(LOW confidence — see below)_' : rconf.confidence === 'high' ? '' : '';
    out.push(`**Route:** ${rtype}${confTag} — ${GUARD[rtype]}`);
    if (rconf.confidence === 'low') {
      out.push(
        `  ↳ ⚠ Route uncertain: ${rconf.reason}. Verify intent against the screenshot/snapshot before fixing — if the wrong axis (CSS vs logic), the fix won't land.`,
      );
    }
    out.push('');

    const sim = retrieveFixes(p.text, 2, rtype);
    if (sim.length) {
      out.push("**Similar past fixes (reference — same team, don't copy blindly):**");
      sim.forEach((m) =>
        out.push(
          `  - "${tslice(m.feedback.replace(/\n/g, ' '), 60)}" → \`${tslice(m.fix, 120)}\`${m.reason ? ` ⚠ first attempt was wrong: ${tslice(m.reason, 70)}` : ''}`,
        ),
      );
      out.push('');
    } else if ((p.text || '').trim().length >= 8) {
      out.push(
        "**No similar past fix found** — first attempt for this kind of feedback in our memory. Make the **smallest reasonable change**, state your assumption in one line, and pause if the intent isn't plain from the evidence.",
        '',
      );
    }

    const negs = retrieveNegatives(p.text, 2, rtype);
    if (negs.length) {
      out.push('**⚠ Past similar feedback tripped us — verify intent before applying:**');
      negs.forEach((n) => {
        const lbl =
          n.kind === 'ux_mistake' ? 'past request was a UX mis-flag' : 'past fix approach was rejected';
        out.push(
          `  - ${lbl}: "${tslice((n.feedback || '').replace(/\n/g, ' '), 70)}" — ${tslice((n.reason || '').replace(/\n/g, ' '), 90)}`,
        );
      });
      out.push(
        "  → If this new pin resembles those, ask the reviewer to confirm intent (especially target element + scope) BEFORE implementing. Don't assume.",
        '',
      );
    }

    const tags = [...(pinTags[p.pin_id] || [])];
    if (tags.length) {
      out.push(`**Reviewer intent tags (tap-selected to disambiguate this item — treat as authoritative):**`);
      tags.forEach((t) => {
        const tg = TAG_BY_ID[t];
        out.push(`  - **${tg ? tg.label : t}** — ${tg ? tg.pre : t}`);
      });
      out.push('');
    }

    out.push('**Where:**', `- Selector: \`${p.selector || p.tag || '?'}\``);
    const a = p.anchors || {};
    if (a.id) out.push(`- ID: \`${a.id}\``);
    if (a.ariaLabel) out.push(`- aria-label: \`${a.ariaLabel}\``);
    if (a.textSignature) out.push(`- Visible text: "${a.textSignature.slice(0, 120)}"`);
    if (p.rect) out.push(`- Rect: x=${p.rect.x} y=${p.rect.y} w=${p.rect.w} h=${p.rect.h}`);
    out.push('');

    const lm = p.landmarks || {};
    if ((lm.ancestors || []).length || (lm.siblings || []).length) {
      out.push('**Nearby context:**');
      if ((lm.ancestors || []).length)
        out.push('- Ancestors: ' + lm.ancestors.map((x) => `\`${x.selector || x.tag}\``).join(' → '));
      if ((lm.siblings || []).length)
        out.push(
          '- Siblings: ' +
            lm.siblings
              .map((s) => `\`${s.tag}${s.id ? '#' + s.id : ''}\`${s.textHint ? ' "' + s.textHint + '"' : ''}`)
              .join(', '),
        );
      out.push('');
    }

    if (c === 'visual') {
      out.push(
        '**⚠️ Visual-only — no usable text.** The intended change lives in the screenshot / DOM snapshot. Open them, describe in one line the change you infer, then apply. If nothing is clearly actionable, skip and ask.',
        '',
      );
    } else if (c === 'terse') {
      out.push(
        '**⚠️ Terse / vague.** Resolve against the pinned element + screenshot/snapshot before editing (e.g. "cạnh x"→adjacent control, "lên header"→`<header>`, "to quá"→reduce the pinned element\'s size). State your interpretation in one line, then apply. Don\'t over-interpret into unrelated changes.',
        '',
      );
    }

    if (p.outerHTML) out.push('**Element HTML:**', '```html', tslice(p.outerHTML, 800), '```', '');
    if (p.img_url) out.push(`**Screenshot:** ${p.img_url}`, '');
    if (p.snapshot_url)
      out.push(`**DOM snapshot (open in browser):** ${appUrl}/api/snapshot/${project.slug}/${p.pin_id}`, '');
    else out.push('_(No DOM snapshot — static section; rely on element HTML + screenshot.)_', '');

    const _loc = locMap && locMap[p.pin_id];
    if (_loc) {
      out.push(
        `**📍 LOCATED SOURCE WINDOW (live source, ~line ${_loc.line} — server-matched this pin's element):**`,
        '```html',
        _loc.window,
        '```',
      );
      out.push(
        '→ Build `patch_source` finds by **copying VERBATIM from this window** — do NOT retype from memory (one wrong char = batch abort). Need more context? `read_source_range` around this line. No need to read the whole file.',
        '',
      );
    } else if (locMap) {
      out.push(
        '_(Server could NOT locate this element in the live source — likely rendered dynamically. Use `get_source_outline` → `read_source_range` to find it before editing; verify against the element HTML above.)_',
        '',
      );
    }

    // ask_clarification questions (kind==='question') are agent-authored, so author-based isAIUpdate() would
    // mislabel them as applied "updates". Split them out: render them as QUESTIONS, not as "already applied".
    const questions = (p.thread || []).filter((r) => r.kind === 'question');
    const replies = (p.thread || []).filter((r) => !isAIUpdate(r) && r.kind !== 'question');
    const updates = (p.thread || []).filter((r) => isAIUpdate(r) && r.kind !== 'question');
    const lu = lastUpdateTs(p);
    const isNew = (r) => !!(lu && (r.ts || '') > lu);
    const include = new Set(selCmts);
    replies.forEach((r) => {
      if (isNew(r)) include.add(r.pin_id);
    });
    // Pin returning from NEEDS_INFO: force-surface every reply after the last question, so the reviewer's answer
    // always reaches the agent even when there was no prior applied update to anchor `isNew`.
    const _lastQts = questions.length ? questions[questions.length - 1].ts || '' : '';
    if (_lastQts)
      replies.forEach((r) => {
        if ((r.ts || '') > _lastQts) include.add(r.pin_id);
      });
    const chosen = replies.filter((r) => include.has(r.pin_id));
    const autoNew = chosen.filter((r) => isNew(r) && !selCmts.has(r.pin_id)).length;
    const hasNewAfterApply = updates.length > 0 && chosen.some(isNew);
    if (questions.length) {
      // Only claim "the reviewer's reply is in the comments below" when a human comment actually landed
      // AFTER the last question — otherwise the pin is still awaiting the answer and must not be guessed at.
      const answered = replies.some((r) => (r.ts || '') > _lastQts);
      out.push(
        answered
          ? `**❓ You asked ${questions.length} clarification question${questions.length > 1 ? 's' : ''} earlier (pin was NEEDS_INFO) — the reviewer's reply is in the comments below. Use it to resolve the ORIGINAL feedback; do NOT re-ask the same thing:**`
          : `**❓ You asked ${questions.length} clarification question${questions.length > 1 ? 's' : ''} earlier (pin was NEEDS_INFO) — the reviewer has NOT replied yet. Do NOT guess an answer or edit this pin; leave it parked until the reply arrives (it re-queues automatically):**`,
      );
      questions.forEach((q) =>
        out.push(`  ❔ ${(q.ts || '').slice(0, 19).replace('T', ' ')}: ${tslice(q.text || '', 200)}`),
      );
      out.push('');
    }
    if (chosen.length) {
      const head =
        autoNew > 0
          ? `**Designer comments (${chosen.length}, incl. ${autoNew} 🔔 new after last apply — auto-surfaced) — read these before assuming the pin is done:**`
          : `**Designer comments (${chosen.length} selected) — apply together with the main feedback:**`;
      out.push(head);
      chosen.forEach((r) => {
        out.push(
          `  ↪ **${r.author || 'anon'}** · ${(r.ts || '').slice(0, 19).replace('T', ' ')}${isNew(r) ? ' 🔔 NEW (after last apply)' : ''}: ${r.text || ''}`,
        );
        if (r.img_url) out.push(`     Image (reproduce this look): ${r.img_url}`);
      });
      if (chosen.length >= 2)
        out.push(
          `  → **Reconcile** these ${chosen.length} comments into one coherent change; newer overrides older; flag any real conflict.`,
        );
      out.push('');
    }
    if (updates.length) {
      if (hasNewAfterApply) {
        out.push(
          `**⚠️ Applied before (${updates.length}) — but NEW comments above came AFTER the last apply. "Applied" does NOT mean "done" here: read the 🔔 NEW comments as fresh feedback, decide whether to adjust/redo (don't just skip):**`,
        );
      } else {
        out.push(`**Already applied (${updates.length}) — context, don't redo:**`);
      }
      updates.forEach((r) => out.push(`  ✓ ${r.version || ''}: ${tslice(r.text || '', 120)}`));
      out.push(
        "  ⚠ **Drift check:** if `get_source` shows the changes listed above are NOT actually in the prototype anymore (lost during a later edit/redeploy), say so explicitly and re-apply — don't silently treat this pin as done.",
      );
      out.push('');
    }
    const skipped = replies.length - chosen.length;
    if (skipped > 0) out.push(`_(${skipped} older comment(s) — pre-apply context, excluded.)_`, '');
    out.push(
      '**🔒 Scope:** only this subtree + CSS/JS targeting it. Grep before shared edits. Skip if it affects other flows.',
      '',
      '---',
      '',
    );
  });

  if (list.length > 4) {
    const tooMany =
      list.length > 12
        ? ` ⚠ ${list.length} items is a LOT for one batch — recommend ≤12 per pass: apply + mark_applied these, then fetch the next batch. Large batches bloat context and the AI starts missing items.`
        : '';
    out.push(
      '## Batch note',
      `${list.length} items in this batch — apply each independently. If two pins target the same element, reconcile them; don't double-apply. Work top-to-bottom.${tooMany}`,
      '',
    );
  }

  out.push("## Finish checklist (do these, don't skip)");
  out.push(
    `1. **Publish:** \`update_source("${project.slug}", html)\` for small files, or \`patch_source("${project.slug}", [{find,replace}])\` for files ≥50KB (recommended — avoids output-token truncation). Pushes edits to the live URL.`,
  );
  out.push(
    `2. **Close the loop — for EACH pin you fixed:** call \`mark_applied("${project.slug}", [{pin_id, summary}])\` with a one-line summary. One call can batch multiple pin_ids; skip any pin you couldn't fix and say why instead.`,
  );
  out.push(
    "3. **If you can render** (Playwright/MCP screenshot): capture the changed element before/after the fix. Disagreement vs the pin's screenshot → flag, don't hide.",
  );
  out.push(
    '4. **If you skipped or asked instead of fixing:** say which pin_id and why, so the reviewer can decide.',
    '',
  );

  return out.join('\n');
}
