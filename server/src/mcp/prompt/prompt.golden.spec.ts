import {
  asciiScore,
  autoTags,
  locatePin,
  pinClarity,
  routeType,
  routeTypeConfidence,
  scoreHint,
  scorePrompt,
  suggestTags,
  TAG_BY_ID,
  TAG_GROUPS,
  buildPrompt as untypedBuildPrompt,
  retrieveFixes as untypedRetrieveFixes,
  retrieveNegatives as untypedRetrieveNegatives,
  weakestAxis,
} from './prompt';

type PinViewFixture = Record<string, unknown> & { pin_id: string };
type BuildPrompt = (
  project: unknown,
  pins: unknown[],
  selectedPinIds: string[],
  selectedCommentIds: Set<string>,
  appUrl?: string,
  pinTags?: Record<string, string[]>,
  locMap?: Record<string, unknown> | null,
  mode?: 'interactive' | 'auto',
) => string | null;
type Retrieve = (text: string, k?: number, type?: string | null) => unknown[];

const buildPrompt = untypedBuildPrompt as BuildPrompt;
const retrieveFixes = untypedRetrieveFixes as Retrieve;
const retrieveNegatives = untypedRetrieveNegatives as Retrieve;

const FIXED_NOW = new Date('2026-06-15T12:00:00.000Z');
const RECENT = '2026-06-14T09:00:00.000Z';
const OLD = '2026-05-20T09:00:00.000Z';

const pinView = (overrides: PinViewFixture): PinViewFixture => ({
  text: '',
  author: 'Linh',
  ts: RECENT,
  selector: '',
  tag: '',
  outerHTML: '',
  anchors: { textSignature: '', id: '', ariaLabel: '' },
  rect: null,
  img_url: '',
  snapshot_url: '',
  type: 'feedback',
  thread: [],
  ...overrides,
});

const threadItem = (overrides: Record<string, unknown>) => ({
  pin_id: 'comment-x',
  text: '',
  author: 'Linh',
  ts: RECENT,
  type: 'reply',
  kind: 'comment',
  version: '',
  ...overrides,
});

const agentUpdate = (id: string, ts: string, text: string, version: string) =>
  threadItem({ pin_id: id, author: 'Markloop Agent', ts, type: 'update', kind: 'update', text, version });

const PINS: PinViewFixture[] = [
  pinView({
    pin_id: 'pin-clear',
    text: 'Tăng font size lên 18px, màu #333333 cho tiêu đề',
    selector: 'main > section.hero > h1#hero-title.title',
    anchors: { textSignature: 'Welcome to the Markloop demo', id: 'hero-title', ariaLabel: 'Hero title' },
    rect: { x: 10, y: 20, w: 300, h: 48, width: 300, height: 48 },
    img_url: 'https://cdn.test/shot-clear.png',
  }),
  pinView({
    pin_id: 'pin-churn',
    text: 'to quá',
    selector: 'div.card > button.cta',
    outerHTML:
      '<button class="cta" style="font-size: 20px; padding: 12px 24px; color: #fff; background-color: #5b21b6">Buy</button>',
    rect: { x: 5, y: 5, w: 180, h: 56, width: 180, height: 56 },
    anchors: { textSignature: 'Buy now for a limited time', id: '', ariaLabel: '' },
    thread: [
      threadItem({ pin_id: 'c-churn-old', ts: '2026-06-10T08:00:00.000Z', text: 'vẫn to' }),
      agentUpdate('c-churn-u1', '2026-06-11T08:00:00.000Z', 'Reduced padding to 10px 20px', 'v2'),
      agentUpdate('c-churn-u2', '2026-06-12T08:00:00.000Z', 'Reduced font-size to 18px', 'v3'),
      threadItem({
        pin_id: 'c-churn-new',
        ts: '2026-06-13T08:00:00.000Z',
        text: 'vẫn chưa ổn, nhỏ thêm chút',
        img_url: 'https://cdn.test/reply.png',
      }),
      threadItem({ pin_id: 'c-churn-new2', ts: '2026-06-13T09:00:00.000Z', text: 'và bo góc 8px' }),
    ],
  }),
  pinView({
    pin_id: 'pin-visual',
    text: '',
    selector: 'header > img.logo',
    img_url: 'https://cdn.test/shot-visual.png',
  }),
  pinView({ pin_id: 'pin-empty', text: '' }),
  pinView({ pin_id: 'pin-noise', text: 'test' }),
  pinView({
    pin_id: 'pin-build',
    text: 'thêm cột trạng thái vào bảng đơn hàng giúp mình nhé',
    selector: 'table.orders',
  }),
  pinView({ pin_id: 'pin-aesthetic', text: 'nhìn chán quá, làm cho đẹp hơn đi' }),
  pinView({ pin_id: 'pin-bug', text: 'bị lỗi vỡ layout trên mobile, tràn ra ngoài' }),
  pinView({ pin_id: 'pin-variant', text: 'đổi nút sang dạng secondary theo design system' }),
  pinView({ pin_id: 'pin-reorder', text: 'đưa nút này lên trên', selector: 'div.toolbar > button.save' }),
  pinView({ pin_id: 'pin-behavior', text: 'bấm vào thì mở dropdown chọn ngôn ngữ ra' }),
  pinView({ pin_id: 'pin-unknown', text: 'lorem ipsum dolor sit amet consectetur' }),
  pinView({
    pin_id: 'pin-stale',
    text: 'đổi màu nền sang xanh nhạt hơn một chút',
    ts: OLD,
    selector: 'section.banner',
    snapshot_url: 'https://cdn.test/snap.html',
    outerHTML: '<section class="banner"><p>Sale</p></section>',
    landmarks: {
      ancestors: [{ selector: 'main' }, { tag: 'div' }],
      siblings: [
        { tag: 'section', id: 'intro', textHint: 'Intro' },
        { tag: 'footer', id: '', textHint: '' },
      ],
    },
  }),
  pinView({
    pin_id: 'pin-question-answered',
    text: 'sửa lại chỗ này',
    selector: 'nav > a.link',
    thread: [
      threadItem({
        pin_id: 'c-q1',
        author: 'Markloop Agent',
        ts: '2026-06-12T10:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Which link colour do you want?',
      }),
      threadItem({ pin_id: 'c-q1-answer', ts: '2026-06-12T11:00:00.000Z', text: 'màu xanh #0055ff' }),
    ],
  }),
  pinView({
    pin_id: 'pin-question-open',
    text: 'chỉnh lại cho hợp lý',
    thread: [
      threadItem({ pin_id: 'c-pre', ts: '2026-06-11T10:00:00.000Z', text: 'ý là cái viền' }),
      threadItem({
        pin_id: 'c-q2',
        author: 'Markloop Agent',
        ts: '2026-06-12T10:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Do you mean the border or the shadow?',
      }),
    ],
  }),
  pinView({
    pin_id: 'pin-memory',
    text: 'giỏ hàng cho lên trên header, cạnh x',
    selector: 'div.bar > button.bag',
    thread: [
      threadItem({ pin_id: 'c-mem-old', ts: '2026-06-09T08:00:00.000Z', text: 'ghi chú cũ' }),
      agentUpdate('c-mem-u1', '2026-06-10T08:00:00.000Z', 'Moved bag button into the header', 'v5'),
    ],
  }),
  pinView({
    pin_id: 'pin-memory-reason',
    text: 'bỏ nút send đi, click vào field đã mở chat rồi',
    selector: 'form.chat > button.send',
  }),
  { pin_id: 'pin-sparse', text: 'đổi màu nút thành đỏ' },
  {
    pin_id: 'pin-sparse-thread',
    text: 'animation chuyển trang giật quá, làm mượt hơn',
    selector: 'div.page',
    landmarks: { ancestors: [{ selector: 'body > main' }] },
    thread: [
      { pin_id: 'c-sparse-update', type: 'update', kind: 'update', author: '' },
      { pin_id: 'c-sparse-reply', type: 'reply', kind: 'comment' },
      { pin_id: 'c-sparse-question', type: 'update', kind: 'question', author: 'Markloop Agent' },
    ],
  },
  pinView({
    pin_id: 'pin-siblings-only',
    text: 'chữ nhỏ quá khó đọc trên điện thoại, khoảng cách sát quá',
    selector: 'p.caption',
    landmarks: { siblings: [{ tag: 'h2', id: 'heading', textHint: 'Heading' }] },
  }),
  pinView({
    pin_id: 'pin-two-questions-answered',
    text: 'sửa text nút này thành "Mua ngay" giống ảnh',
    selector: 'button.buy',
    thread: [
      threadItem({
        pin_id: 'c-tq1',
        author: 'Markloop Agent',
        ts: '2026-06-10T10:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Which button?',
      }),
      threadItem({
        pin_id: 'c-tq2',
        author: 'Markloop Agent',
        ts: '2026-06-11T10:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Uppercase or sentence case?',
      }),
      threadItem({ pin_id: 'c-tq-answer', ts: '2026-06-12T10:00:00.000Z', text: 'nút ở hero, viết thường' }),
    ],
  }),
  pinView({
    pin_id: 'pin-two-questions-open',
    text: 'auto scroll xuống dưới cùng khi có tin nhắn mới',
    selector: 'div.chat-log',
    thread: [
      threadItem({
        pin_id: 'c-oq1',
        author: 'Markloop Agent',
        ts: '2026-06-10T10:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Always, or only when already at the bottom?',
      }),
      threadItem({
        pin_id: 'c-oq2',
        author: 'Markloop Agent',
        ts: '2026-06-11T10:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Smooth or instant?',
      }),
    ],
  }),
  { pin_id: 'pin-bare' },
  {
    pin_id: 'pin-mixed-thread',
    text: 'đổi icon giỏ hàng sang màu đen',
    selector: 'button.bag > svg',
    thread: [
      agentUpdate('c-mixed-update', '2026-06-10T08:00:00.000Z', 'Changed the bag icon fill to #111', 'v7'),
      threadItem({
        pin_id: 'c-mixed-question',
        author: 'Markloop Agent',
        ts: '2026-06-11T08:00:00.000Z',
        type: 'update',
        kind: 'question',
        text: 'Pure black or the brand ink colour?',
      }),
      { pin_id: 'c-mixed-reply', type: 'reply', kind: 'comment', text: 'ink' },
    ],
  },
  pinView({
    pin_id: 'pin-radius-shadow',
    text: 'bo góc 8px và đổ bóng nhẹ, hiện tại nhìn chưa ổn',
    selector: 'div.card',
  }),
];

const KIND_CASES: PinViewFixture[] = [
  pinView({ pin_id: 'kind-icon', tag: 'svg', text: 'to hơn' }),
  pinView({ pin_id: 'kind-button', tag: 'button', text: 'đậm hơn' }),
  pinView({ pin_id: 'kind-link', tag: 'a', text: 'gạch chân' }),
  pinView({ pin_id: 'kind-image', tag: 'img', text: '' }),
  pinView({ pin_id: 'kind-input', tag: 'input', text: 'rộng hơn' }),
  pinView({ pin_id: 'kind-text', tag: 'h2', text: 'in hoa' }),
  pinView({ pin_id: 'kind-list', tag: 'li', text: 'thưa ra' }),
  pinView({ pin_id: 'kind-container', tag: 'div', text: 'gọn lại' }),
  pinView({ pin_id: 'kind-role', anchors: { role: 'textbox', classList: ['field'] }, text: 'căn giữa' }),
];

const PROJECT = {
  slug: 'demo-shop',
  name: 'Demo shop',
  prototype_url: 'https://cdn.test/html/demo.html',
};

const PIN_TAGS: Record<string, string[]> = {
  'pin-clear': ['type', 'color'],
  'pin-churn': ['size-down', 'size-up', 'unknown-tag'],
  'pin-build': ['add', 'layout', 'polish', 'hide', 'ask', 'match'],
};

const SOURCE = [
  '<!doctype html>',
  '<html>',
  '<head><title>Demo</title></head>',
  '<body>',
  '<main>',
  '  <section class="hero">',
  '    <h1 id="hero-title" class="title">Welcome to the Markloop demo</h1>',
  '  </section>',
  '  <div class="card">',
  '    <button class="cta">Buy   now for a',
  '      limited time</button>',
  '  </div>',
  '  <header><img class="logo" src="logo.png"></header>',
  '  <div class="toolbar"><button class="save primary">Save</button></div>',
  '  <ul class="menu"><li class="item">One</li></ul>',
  '  <ul class="menu"><li class="item">Two</li></ul>',
  '  <nav class="side"><a class="link">Docs</a></nav>',
  '  <footer><a class="link">Terms</a></footer>',
  '  <p class="note">Short text</p>',
  '</main>',
  '</body>',
  '</html>',
].join('\n');

const LOCATE_CASES: PinViewFixture[] = [
  PINS[0],
  PINS[1],
  PINS[2],
  PINS[9],
  pinView({ pin_id: 'loc-multi-class', selector: 'ul.menu > li.item' }),
  pinView({ pin_id: 'loc-ancestor', selector: 'nav.side > a.link' }),
  pinView({
    pin_id: 'loc-single-class',
    selector: 'p.note',
    anchors: { textSignature: 'Short text', id: '', ariaLabel: '' },
  }),
  pinView({
    pin_id: 'loc-short-text',
    selector: 'main > p',
    anchors: { textSignature: 'Short text', id: '', ariaLabel: '' },
  }),
  pinView({ pin_id: 'loc-id-only', selector: 'h1#hero-title' }),
  pinView({ pin_id: 'loc-missing', selector: 'div.absent', anchors: { textSignature: 'nope', id: '' } }),
  pinView({
    pin_id: 'loc-text-wrong-class',
    selector: 'span.absent',
    anchors: { textSignature: 'Welcome to the Markloop demo', id: '', ariaLabel: '' },
  }),
];

const allPinIds = PINS.map((pin) => pin.pin_id);

describe('prompt golden output', () => {
  beforeAll(() => {
    jest.useFakeTimers({ now: FIXED_NOW });
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('buildPrompt — interactive mode, every fixture pin, reviewer tags, no located windows', () => {
    expect(buildPrompt(PROJECT, PINS, allPinIds, new Set(), '', PIN_TAGS)).toMatchSnapshot();
  });

  it('buildPrompt — auto mode with located source windows and a selected comment', () => {
    const selected = ['pin-clear', 'pin-churn', 'pin-visual', 'pin-memory'];
    const locMap = {
      'pin-clear': locatePin(SOURCE, PINS[0]),
      'pin-churn': locatePin(SOURCE, PINS[1]),
    };
    expect(
      buildPrompt(
        PROJECT,
        PINS,
        selected,
        new Set(['c-churn-old', 'c-mem-old', 'c-missing']),
        'https://app.test',
        PIN_TAGS,
        locMap,
        'auto',
      ),
    ).toMatchSnapshot();
  });

  it('buildPrompt — no prototype url, five pins, empty located map, snapshot link', () => {
    const selected = ['pin-stale', 'pin-question-answered', 'pin-question-open', 'pin-noise', 'pin-memory'];
    expect(
      buildPrompt(
        { slug: 'demo-shop', name: 'Demo shop', prototype_url: '' },
        PINS,
        selected,
        new Set(),
        'https://app.test',
        {},
        {},
        'interactive',
      ),
    ).toMatchSnapshot();
  });

  it('buildPrompt — single pin selected through one of its comments', () => {
    expect(buildPrompt(PROJECT, PINS, [], new Set(['c-q1-answer']), '', {})).toMatchSnapshot();
  });

  it('buildPrompt — sparse pins and explicitly selected sparse comments', () => {
    const selected = ['pin-sparse', 'pin-sparse-thread', 'pin-siblings-only', 'pin-bare', 'pin-mixed-thread'];
    expect(
      buildPrompt(
        PROJECT,
        PINS,
        selected,
        new Set(['c-sparse-reply', 'c-mixed-reply']),
        '',
        {},
        null,
        'auto',
      ),
    ).toMatchSnapshot();
  });

  it('buildPrompt — returns null when nothing is selected', () => {
    expect(buildPrompt(PROJECT, PINS, [], new Set())).toBeNull();
    expect(buildPrompt(PROJECT, PINS, ['missing-pin'], new Set())).toBeNull();
  });

  it('asciiScore — suggested tags, reviewer tags and empty input', () => {
    expect(asciiScore(PINS, {})).toMatchSnapshot();
    expect(asciiScore(PINS.slice(0, 3), PIN_TAGS)).toMatchSnapshot();
    expect(asciiScore([PINS[0]], { 'pin-clear': ['type', 'color', 'reproduce'] })).toMatchSnapshot();
    expect(asciiScore([], {})).toBe('');
  });

  it('per-pin signals used by MCP tools and the prompt API', () => {
    const signals = PINS.map((pin) => {
      const tags = suggestTags(pin);
      const score = scorePrompt([pin], { [pin.pin_id]: tags });
      return {
        pin_id: pin.pin_id,
        clarity: pinClarity(pin),
        routeType: routeType(pin),
        routeConfidence: routeTypeConfidence(pin),
        suggested: tags,
        auto: autoTags(pin),
        similarFixes: retrieveFixes(String(pin.text), 5, routeType(pin)).length,
        negatives: retrieveNegatives(String(pin.text), 5, routeType(pin)).length,
        score,
        hint: score ? scoreHint(score) : '',
        weakest: score ? (weakestAxis(score) as { key: string }).key : null,
      };
    });
    expect(signals).toMatchSnapshot();
  });

  it('suggestTags — element kind inferred from tag and role', () => {
    const suggested = KIND_CASES.map((pin) => ({
      pin_id: pin.pin_id,
      suggested: suggestTags(pin),
      routeType: routeType(pin),
      routeConfidence: routeTypeConfidence(pin),
    }));
    expect(suggested).toMatchSnapshot();
  });

  it('scorePrompt — batch scores with and without reviewer tags', () => {
    expect(scorePrompt(PINS, PIN_TAGS)).toMatchSnapshot();
    expect(scorePrompt(PINS, {})).toMatchSnapshot();
    expect(scorePrompt([], {})).toBeNull();
  });

  it('retrieveFixes — ranked matches from the fix memory', () => {
    expect(retrieveFixes('giỏ hàng cho lên trên header, cạnh x', 3, 'behavior-logic')).toMatchSnapshot();
    expect(retrieveFixes('chữ New màu chói quá, đổi tông nhẹ', 2)).toMatchSnapshot();
    expect(retrieveFixes('x', 2)).toEqual([]);
    expect(retrieveNegatives('giỏ hàng cho lên trên header, cạnh x', 3, 'behavior-logic')).toEqual([]);
  });

  it('tag catalogue', () => {
    expect(TAG_GROUPS).toMatchSnapshot();
    expect(TAG_BY_ID).toMatchSnapshot();
  });

  it('locatePin — every matching strategy', () => {
    const located = LOCATE_CASES.map((pin) => ({ pin_id: pin.pin_id, location: locatePin(SOURCE, pin) }));
    expect(located).toMatchSnapshot();
    expect(locatePin('', PINS[0])).toBeNull();
    expect(locatePin(SOURCE, null)).toBeNull();
  });
});

describe('prompt golden output with a negative memory', () => {
  beforeAll(() => {
    jest.useFakeTimers({ now: FIXED_NOW });
  });

  afterAll(() => {
    jest.useRealTimers();
    jest.dontMock('./fix-memory');
    jest.resetModules();
  });

  it('buildPrompt — renders past rejected approaches', () => {
    jest.resetModules();
    jest.doMock('./fix-memory', () => ({
      FIX_MEMORY: [],
      NEG_MEMORY: [
        { feedback: 'giỏ hàng cho lên trên header, cạnh x', type: 'structural', kind: 'rejected_fix' },
        {
          feedback: 'giỏ hàng cho lên trên header cạnh nút đóng',
          type: 'structural',
          kind: 'ux_mistake',
          reason: 'reviewer wanted the bag in the tray,\nnot the header',
        },
        {
          feedback: 'giỏ hàng cho lên trên header ngay cạnh x',
          type: 'visual-css',
          kind: 'rejected_fix',
          reason: 'moving the DOM node broke the badge',
        },
        { feedback: 'unrelated entry about footers', type: 'structural', kind: 'rejected_fix', reason: '' },
      ],
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const isolated = require('./prompt') as { buildPrompt: BuildPrompt; retrieveNegatives: Retrieve };
    expect(
      isolated.retrieveNegatives('giỏ hàng cho lên trên header, cạnh x', 3, 'structural'),
    ).toMatchSnapshot();
    expect(isolated.retrieveNegatives('x', 3)).toEqual([]);
    expect(isolated.buildPrompt(PROJECT, PINS, ['pin-memory'], new Set(), '', {})).toMatchSnapshot();
  });
});
