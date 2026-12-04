// Self-contained structural HTML validator for the safe-apply guard. No dependencies — a single-pass,
// stack-based tokenizer that answers three questions the apply chain needs:
//   1. are the real DOM tags balanced (every non-void element eventually closed, no stray closes)?
//   2. how many elements does the document have (to detect a mass-deletion patch)?
//   3. is <body> empty after the edit (a blank page)?
//
// Scope note: content inside raw-text elements (script/style/textarea/title) is treated as OPAQUE —
// including <script type="text/babel"> blocks. JSX/JS `<` operators inside those are NOT parsed as
// tags (that would false-positive on `a < b`), so this validates the HTML SKELETON, not the JSX inside
// a Babel block. Validating JSX balance would need a real JS/JSX parser (a new dependency); an
// unterminated <script>/<style> IS still caught here. Void elements and self-closing syntax are handled,
// and the common optional-close elements (li/p/td/…) are auto-closed so valid markup is not rejected.

export interface HtmlValidation {
  balanced: boolean;
  error: string | null;
  // Count of element start tags outside comments/raw-text (void + normal + self-closing each count once).
  elementCount: number;
  hasBody: boolean;
  // true only when a <body> exists AND its content is whitespace/comments only.
  bodyEmpty: boolean;
}

export const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

// Raw-text / escapable-raw-text elements: their content is not parsed as markup until the matching close.
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);

// Elements whose end tag HTML allows to be omitted — auto-closed during mismatch recovery so valid markup
// (e.g. <ul><li>a<li>b</ul>) is not flagged as unbalanced.
const OPTIONAL_CLOSE = new Set([
  'li',
  'dt',
  'dd',
  'p',
  'option',
  'optgroup',
  'td',
  'th',
  'tr',
  'thead',
  'tbody',
  'tfoot',
  'caption',
  'colgroup',
  'rp',
  'rt',
]);

// Tags that may be implicitly closed — by an ancestor's end tag OR at EOF. HTML lets you omit </html>,
// </head>, </body> and the optional-close tags, so leaving these open is NOT an error (unlike a stray <div>).
const IMPLIED_CLOSE = new Set<string>([...OPTIONAL_CLOSE, 'html', 'head', 'body']);

// Index of the '>' that ends the tag opening at `start`, respecting quoted attribute values (so a '>' inside
// title="a>b" doesn't end the tag early). -1 if the tag is never closed.
function findTagEnd(html: string, start: number): number {
  let quote: string | null = null;
  for (let j = start + 1; j < html.length; j++) {
    const c = html[j];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '>') {
      return j;
    }
  }
  return -1;
}

function isEffectivelyEmpty(s: string): boolean {
  return s.replace(/<!--[\s\S]*?-->/g, '').trim().length === 0;
}

interface OpenElement {
  tag: string;
  contentStart: number;
}

interface ScanState {
  html: string;
  stack: OpenElement[];
  elementCount: number;
  hasBody: boolean;
  bodyEmpty: boolean;
  error: string | null;
}

const STOP_SCAN = -1;
const TAG_NAME_LOOKAHEAD = 80;

const recordError = (state: ScanState, message: string): void => {
  if (!state.error) state.error = message;
};

const failScan = (state: ScanState, message: string): number => {
  recordError(state, message);
  return STOP_SCAN;
};

function skipComment(state: ScanState, tokenStart: number): number {
  const commentEnd = state.html.indexOf('-->', tokenStart + 4);
  if (commentEnd === -1) return failScan(state, 'unterminated comment (<!-- with no -->)');
  return commentEnd + 3;
}

function skipDeclaration(state: ScanState, tokenStart: number): number {
  const declarationEnd = state.html.indexOf('>', tokenStart + 2);
  if (declarationEnd === -1) return failScan(state, 'unterminated declaration (<! or <? with no ">")');
  return declarationEnd + 1;
}

function closeElement(state: ScanState, tokenStart: number): number {
  const { html, stack } = state;
  const tagEnd = html.indexOf('>', tokenStart);
  if (tagEnd === -1) return failScan(state, 'unterminated end tag (no ">")');
  const nameMatch = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(html.slice(tokenStart + 2, tagEnd).trim());
  if (!nameMatch) return tagEnd + 1;
  const tag = nameMatch[0].toLowerCase();
  const matchIndex = stack.findLastIndex((open) => open.tag === tag);
  if (matchIndex === -1) {
    if (!IMPLIED_CLOSE.has(tag)) recordError(state, `unexpected </${tag}> with no matching open tag`);
    return tagEnd + 1;
  }
  for (let index = stack.length - 1; index > matchIndex; index--) {
    const open = stack[index];
    if (!IMPLIED_CLOSE.has(open.tag)) recordError(state, `<${open.tag}> not closed before </${tag}>`);
    else if (open.tag === 'body' && isEffectivelyEmpty(html.slice(open.contentStart, tokenStart))) {
      state.bodyEmpty = true;
    }
  }
  if (tag === 'body' && isEffectivelyEmpty(html.slice(stack[matchIndex].contentStart, tokenStart))) {
    state.bodyEmpty = true;
  }
  stack.length = matchIndex;
  return tagEnd + 1;
}

function skipRawText(state: ScanState, tag: string, contentStart: number): number {
  const closeMatch = new RegExp(`</${tag}(?:\\s[^>]*)?>`, 'i').exec(state.html.slice(contentStart));
  if (!closeMatch) return failScan(state, `unclosed <${tag}>`);
  return contentStart + closeMatch.index + closeMatch[0].length;
}

function openElement(state: ScanState, tokenStart: number): number {
  const { html } = state;
  const nameMatch = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(tokenStart, tokenStart + TAG_NAME_LOOKAHEAD));
  if (!nameMatch) return tokenStart + 1;
  const tagEnd = findTagEnd(html, tokenStart);
  if (tagEnd === -1) {
    return failScan(state, 'unterminated tag or attribute (unclosed quote or missing ">")');
  }
  const tag = nameMatch[1].toLowerCase();
  const isSelfClosed = /\/\s*>$/.test(html.slice(tokenStart, tagEnd + 1));
  state.elementCount++;
  if (tag === 'body') state.hasBody = true;
  const contentStart = tagEnd + 1;
  if (VOID_ELEMENTS.has(tag) || isSelfClosed) return contentStart;
  if (RAW_TEXT.has(tag)) return skipRawText(state, tag, contentStart);
  state.stack.push({ tag, contentStart });
  return contentStart;
}

function readToken(state: ScanState, tokenStart: number): number {
  const { html } = state;
  if (html.startsWith('<!--', tokenStart)) return skipComment(state, tokenStart);
  if (html.startsWith('<!', tokenStart) || html.startsWith('<?', tokenStart)) {
    return skipDeclaration(state, tokenStart);
  }
  if (html.startsWith('</', tokenStart)) return closeElement(state, tokenStart);
  return openElement(state, tokenStart);
}

function closeRemainingElements(state: ScanState): void {
  for (const open of state.stack) {
    if (open.tag === 'body' && isEffectivelyEmpty(state.html.slice(open.contentStart))) {
      state.bodyEmpty = true;
    }
  }
  if (state.error) return;
  const stray = state.stack.find((open) => !IMPLIED_CLOSE.has(open.tag));
  if (stray) recordError(state, `<${stray.tag}> is never closed`);
}

export function validateHtml(html: string): HtmlValidation {
  const state: ScanState = {
    html,
    stack: [],
    elementCount: 0,
    hasBody: false,
    bodyEmpty: false,
    error: null,
  };
  let cursor = 0;
  while (cursor < html.length) {
    const tokenStart = html.indexOf('<', cursor);
    if (tokenStart === -1) break;
    const nextCursor = readToken(state, tokenStart);
    if (nextCursor === STOP_SCAN) break;
    cursor = nextCursor;
  }
  closeRemainingElements(state);
  return {
    balanced: state.error === null,
    error: state.error,
    elementCount: state.elementCount,
    hasBody: state.hasBody,
    bodyEmpty: state.bodyEmpty,
  };
}

export function countElements(html: string): number {
  return validateHtml(html).elementCount;
}

// Best-effort tag names referenced by a find/replace edit (for the blast-radius summary). Reads tag names
// out of both strings; not a parse — just "which elements did this edit mention".
export function tagNamesIn(text: string): string[] {
  const out = new Set<string>();
  const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out.add(m[1].toLowerCase());
  return [...out];
}
