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

// https://html.spec.whatwg.org/#void-elements
const VOID = new Set([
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

export function validateHtml(html: string): HtmlValidation {
  const stack: { tag: string; contentStart: number }[] = [];
  let elementCount = 0;
  let hasBody = false;
  let bodyEmpty = false;
  let error: string | null = null;
  const fail = (msg: string) => {
    if (!error) error = msg;
  };

  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;

    // Comment — skip its content (may contain fake tags). An unterminated comment swallows the rest of the
    // document → it can't be validated → treat as a hard structural error, not a silent pass.
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      if (end === -1) {
        fail('unterminated comment (<!-- with no -->)');
        break;
      }
      i = end + 3;
      continue;
    }
    // Doctype / CDATA / processing instruction — skip to '>'.
    if (html.startsWith('<!', lt) || html.startsWith('<?', lt)) {
      const end = html.indexOf('>', lt + 2);
      if (end === -1) {
        fail('unterminated declaration (<! or <? with no ">")');
        break;
      }
      i = end + 1;
      continue;
    }

    // End tag.
    if (html.startsWith('</', lt)) {
      const gt = html.indexOf('>', lt);
      if (gt === -1) {
        fail('unterminated end tag (no ">")');
        break;
      }
      const name = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(html.slice(lt + 2, gt).trim());
      i = gt + 1;
      if (!name) continue;
      const tag = name[0].toLowerCase();
      let found = -1;
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].tag === tag) {
          found = k;
          break;
        }
      }
      if (found === -1) {
        // Stray close with no matching open. Tolerate implicitly-closeable tags; flag anything else.
        if (!IMPLIED_CLOSE.has(tag)) fail(`unexpected </${tag}> with no matching open tag`);
        continue;
      }
      // Elements open above the match are implicitly closed here. Optional-close (li/p/…) and structural
      // html/head/body may be implied-closed; anything else was left unclosed (misnesting). A <body> closed
      // this way is still checked for emptiness.
      for (let k = stack.length - 1; k > found; k--) {
        const open = stack[k];
        if (!IMPLIED_CLOSE.has(open.tag)) fail(`<${open.tag}> not closed before </${tag}>`);
        else if (open.tag === 'body' && isEffectivelyEmpty(html.slice(open.contentStart, lt)))
          bodyEmpty = true;
      }
      if (tag === 'body' && isEffectivelyEmpty(html.slice(stack[found].contentStart, lt))) {
        bodyEmpty = true;
      }
      stack.length = found; // pop the match and everything above it
      continue;
    }

    // Start tag — must be '<' + a letter, otherwise it's literal text ("a < b").
    const nameMatch = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(lt, lt + 80));
    if (!nameMatch) {
      i = lt + 1;
      continue;
    }
    const tagEnd = findTagEnd(html, lt);
    if (tagEnd === -1) {
      // No closing '>' before EOF — an unclosed tag or an unterminated quoted attribute. Hard error: without
      // this the tokenizer would stop and validate only the prefix, reporting a broken document as "balanced".
      fail('unterminated tag or attribute (unclosed quote or missing ">")');
      break;
    }
    const tag = nameMatch[1].toLowerCase();
    const selfClosed = /\/\s*>$/.test(html.slice(lt, tagEnd + 1));
    elementCount++;
    if (tag === 'body') hasBody = true;
    i = tagEnd + 1;

    if (VOID.has(tag) || selfClosed) {
      continue; // no close expected
    }
    if (RAW_TEXT.has(tag)) {
      // Consume opaque content up to the matching close tag (handles JSX/JS `<` inside safely).
      const closeRe = new RegExp(`</${tag}(?:\\s[^>]*)?>`, 'i');
      const m = closeRe.exec(html.slice(i));
      if (!m) {
        fail(`unclosed <${tag}>`);
        break;
      }
      i += m.index + m[0].length;
      continue;
    }
    stack.push({ tag, contentStart: i });
  }

  // At EOF, html/head/body (and optional-close tags) may be implicitly closed. Evaluate an implicitly-closed
  // <body> for emptiness too, so omitting </body></html> can't slip an empty body past the floor. Anything
  // else still open was never closed → unbalanced.
  for (const el of stack) {
    if (el.tag === 'body' && isEffectivelyEmpty(html.slice(el.contentStart, n))) bodyEmpty = true;
  }
  if (!error) {
    const stray = stack.find((el) => !IMPLIED_CLOSE.has(el.tag));
    if (stray) fail(`<${stray.tag}> is never closed`);
  }

  return { balanced: error === null, error, elementCount, hasBody, bodyEmpty };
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
