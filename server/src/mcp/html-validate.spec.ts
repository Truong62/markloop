import { countElements, tagNamesIn, validateHtml } from './html-validate';

describe('validateHtml — structural balance', () => {
  it('accepts a well-formed document', () => {
    const r = validateHtml(
      '<!doctype html><html><head><title>t</title></head><body><div><p>hi</p></div></body></html>',
    );
    expect(r.balanced).toBe(true);
    expect(r.error).toBeNull();
  });

  it('flags an unclosed element', () => {
    const r = validateHtml('<body><div><span>x</span></body>');
    expect(r.balanced).toBe(false);
    expect(r.error).toMatch(/div/);
  });

  it('flags a stray close tag', () => {
    const r = validateHtml('<body><div>x</div></section></body>');
    expect(r.balanced).toBe(false);
    expect(r.error).toMatch(/section/);
  });

  it('treats void elements as self-contained (no close needed)', () => {
    const r = validateHtml('<body><img src="a.png"><br><input type="text"><hr></body>');
    expect(r.balanced).toBe(true);
  });

  it('accepts XHTML-style self-closing on non-void tags', () => {
    const r = validateHtml('<body><div/><span/></body>');
    expect(r.balanced).toBe(true);
  });

  it('auto-closes optional-close elements (li/td/p)', () => {
    expect(validateHtml('<body><ul><li>a<li>b</ul></body>').balanced).toBe(true);
    expect(validateHtml('<body><table><tr><td>a<td>b</tr></table></body>').balanced).toBe(true);
    expect(validateHtml('<body><p>a<p>b</body>').balanced).toBe(true);
  });
});

describe('validateHtml — raw-text and comments', () => {
  it('does not parse tags inside a <script> (JS operators are safe)', () => {
    const r = validateHtml('<body><script>if (a < b && c > d) { x(); }</script></body>');
    expect(r.balanced).toBe(true);
  });

  it('treats JSX inside <script type="text/babel"> as opaque', () => {
    const html =
      '<body><div id="root"></div><script type="text/babel">const A = () => <div><span>hi</span></div>; ReactDOM.render(<A/>, root);</script></body>';
    const r = validateHtml(html);
    expect(r.balanced).toBe(true);
  });

  it('flags an unterminated <script>', () => {
    const r = validateHtml('<body><div></div><script>const x = 1;</body>');
    expect(r.balanced).toBe(false);
    expect(r.error).toMatch(/script/);
  });

  it('ignores fake tags inside comments', () => {
    const r = validateHtml('<body><!-- <div> not real --><p>x</p></body>');
    expect(r.balanced).toBe(true);
  });

  it('is not fooled by > inside a quoted attribute', () => {
    const r = validateHtml('<body><div title="a > b"><span>x</span></div></body>');
    expect(r.balanced).toBe(true);
  });
});

describe('validateHtml — element count and empty body', () => {
  it('counts skeleton elements outside scripts/comments', () => {
    // html, head, body, div, p = 5 (JSX inside the script is opaque, comment ignored)
    const html =
      '<html><head></head><body><div><p>x</p></div><!-- <a><a> --><script>const j = <b><i/></b>;</script></body></html>';
    // html, head, body, div, p, script = 6
    expect(countElements(html)).toBe(6);
  });

  it('detects an empty body', () => {
    expect(validateHtml('<html><body>   <!-- nothing --> </body></html>').bodyEmpty).toBe(true);
    expect(validateHtml('<html><body><div>x</div></body></html>').bodyEmpty).toBe(false);
  });

  it('does not flag bodyEmpty when there is no body element', () => {
    const r = validateHtml('<div>fragment</div>');
    expect(r.hasBody).toBe(false);
    expect(r.bodyEmpty).toBe(false);
  });
});

// Round-2 adversarial hardening.
describe('validateHtml — empty body via implicit close (finding #3)', () => {
  it('detects an empty body even when </body></html> are omitted', () => {
    expect(validateHtml('<html><body></html>').bodyEmpty).toBe(true);
    expect(validateHtml('<html><body>   </html>').bodyEmpty).toBe(true);
    expect(validateHtml('<html><body>').bodyEmpty).toBe(true); // implicit close at EOF
  });

  it('does not flag a non-empty implicitly-closed body', () => {
    const r = validateHtml('<html><body><div>x</div></html>');
    expect(r.bodyEmpty).toBe(false);
    expect(r.balanced).toBe(true);
  });
});

describe('validateHtml — unterminated constructs are hard errors (finding #4)', () => {
  it('flags an unterminated quoted attribute (does not stop and pass the prefix)', () => {
    const r = validateHtml('<body><div class="x>hello</div></body>');
    expect(r.balanced).toBe(false);
    expect(r.error).toMatch(/unterminated/i);
  });

  it('flags a tag with no closing >', () => {
    expect(validateHtml('<body><div class="x').balanced).toBe(false);
  });

  it('flags an unterminated comment', () => {
    expect(validateHtml('<body><!-- oops <div>').balanced).toBe(false);
  });

  it('flags an unterminated end tag', () => {
    expect(validateHtml('<body><div></div').balanced).toBe(false);
  });
});

describe('validateHtml — valid HTML5 with omitted optional closes (finding #5)', () => {
  it('accepts an omitted </head>', () => {
    expect(validateHtml('<html><head><meta charset="utf-8"><body><p>Hi</p></body></html>').balanced).toBe(
      true,
    );
  });

  it('accepts an omitted </body> before </html>', () => {
    const r = validateHtml('<html><body><main><p>x</p></main></html>');
    expect(r.balanced).toBe(true);
    expect(r.bodyEmpty).toBe(false);
  });

  it('accepts a document that omits </body></html> entirely', () => {
    expect(validateHtml('<!doctype html><html><body><div><p>hi</p></div>').balanced).toBe(true);
  });
});

describe('tagNamesIn', () => {
  it('extracts unique tag names from a find/replace string', () => {
    expect(tagNamesIn('<div class="x"><span>hi</span></div>').sort()).toEqual(['div', 'span']);
    expect(tagNamesIn('plain text, no tags')).toEqual([]);
  });
});
