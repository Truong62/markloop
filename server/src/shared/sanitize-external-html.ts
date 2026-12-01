import { fetchHtml } from './fetch-html';

function absolutize(value: string, base: string): string {
  try {
    return new URL(value, base).href;
  } catch {
    return value;
  }
}

function absolutizeSrcset(srcset: string, base: string): string {
  return srcset
    .split(',')
    .map((part) => {
      const seg = part.trim();
      if (!seg) return '';
      const sp = seg.indexOf(' ');
      if (sp === -1) return absolutize(seg, base);
      return absolutize(seg.slice(0, sp), base) + seg.slice(sp);
    })
    .filter(Boolean)
    .join(', ');
}

function sanitizeCss(css: string, base: string): string {
  let out = css;
  out = out.replace(/@import\b[^;]*;/gi, '');
  out = out.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (whole, quote: string, ref: string) => {
    const r = ref.trim();
    if (!r || r.startsWith('data:') || r.startsWith('#')) return whole;
    return `url(${quote}${absolutize(r, base)}${quote})`;
  });
  out = out.replace(/<\/(style|script)/gi, '<\\/$1');
  return out;
}

function absolutizeHtmlUrls(html: string, base: string): string {
  let out = html;
  out = out.replace(/\b(href|src)\s*=\s*(["'])(.*?)\2/gi, (whole, attr: string, q: string, val: string) => {
    const v = val.trim();
    if (!v || /^(data:|mailto:|tel:|javascript:|#)/i.test(v)) return whole;
    return `${attr}=${q}${absolutize(v, base)}${q}`;
  });
  out = out.replace(/\bsrcset\s*=\s*(["'])(.*?)\1/gi, (whole, q: string, val: string) => {
    return `srcset=${q}${absolutizeSrcset(val, base)}${q}`;
  });
  out = out.replace(/\bstyle\s*=\s*(["'])([^"']*)\1/gi, (whole, q: string, val: string) => {
    if (!/url\(/i.test(val)) return whole;
    const rewritten = val.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (w, quote: string, ref: string) => {
      const r = ref.trim();
      if (!r || r.startsWith('data:') || r.startsWith('#')) return w;
      return `url(${quote}${absolutize(r, base)}${quote})`;
    });
    return `style=${q}${rewritten}${q}`;
  });
  return out;
}

const MAX_INLINE_STYLESHEETS = 20;

async function inlineStylesheets(html: string, pageUrl: string): Promise<string> {
  const matches: { start: number; end: number; href: string }[] = [];
  const linkRe = /<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html))) {
    const tag = m[0];
    if (!/rel\s*=\s*(["']?)[^"'>]*\bstylesheet\b/i.test(tag)) continue;
    const hrefM = tag.match(/\bhref\s*=\s*(["'])([^"']*)\1/i);
    if (!hrefM) continue;
    const href = absolutize(hrefM[2].trim(), pageUrl);
    if (!/^https?:/i.test(href)) continue;
    matches.push({ start: m.index, end: m.index + tag.length, href });
    if (matches.length >= MAX_INLINE_STYLESHEETS) break;
  }
  if (!matches.length) return html;

  const cssList = await Promise.all(matches.map((x) => fetchHtml(x.href)));

  let out = html;
  for (let i = matches.length - 1; i >= 0; i--) {
    const css = cssList[i];
    if (css == null) continue;
    const replacement = `<style>\n${sanitizeCss(css, matches[i].href)}\n</style>`;
    out = out.slice(0, matches[i].start) + replacement + out.slice(matches[i].end);
  }
  return out;
}

const REVEAL_OVERRIDE_STYLE =
  '<style data-sarus-reveal>' +
  '[data-aos],.wow,.reveal,.scroll-reveal,.animate-on-scroll,.aos-init,' +
  '[style*="opacity:0"],[style*="opacity: 0"]{' +
  'opacity:1!important;filter:none!important;visibility:visible!important;' +
  'transform:none!important;animation:none!important;transition:none!important}</style>';

function injectRevealOverride(html: string): string {
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${REVEAL_OVERRIDE_STYLE}</head>`);
  }
  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/(<body[^>]*>)/i, `${REVEAL_OVERRIDE_STYLE}$1`);
  }
  return `${REVEAL_OVERRIDE_STYLE}${html}`;
}

export function detectEmptyShell(html: string): boolean {
  const bodyM = html.match(/<body[^>]*>([^]*?)<\/body\s*>/i);
  const body = (bodyM ? bodyM[1] : html)
    .replace(/<style\b[^>]*>[^]*?<\/style\s*>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, '')
    .trim();
  return body.length < 8;
}

export interface SanitizedExternal {
  html: string;
  isEmptyShell: boolean;
}

const MAX_HTML_BYTES = 3 * 1024 * 1024;

export async function sanitizeExternalHtml(html: string, pageUrl: string): Promise<SanitizedExternal> {
  let out = html.length > MAX_HTML_BYTES ? html.slice(0, MAX_HTML_BYTES) : html;
  out = out.replace(/<script\b[^>]*>[^]*?<\/script\s*>/gi, '');
  out = out.replace(/<script\b[^>]*>/gi, '');
  out = out.replace(/<(iframe|object|embed|frame|frameset|applet)\b[^>]*>/gi, '');
  out = out.replace(/<\/(iframe|object|embed|frame|frameset|applet)\s*>/gi, '');
  out = out.replace(/<\/?noscript\b[^>]*>/gi, '');
  out = out.replace(/<meta\b[^>]*http-equiv\s*=\s*(["'])\s*refresh\s*\1[^>]*>/gi, '');
  out = out.replace(
    /<meta\b[^>]*http-equiv\s*=\s*(["'])\s*content-security-policy(-report-only)?\s*\1[^>]*>/gi,
    '',
  );
  out = out.replace(/<base\b[^>]*>/gi, '');
  out = out.replace(/[\s/]on[a-z]+\s*=\s*"[^"]*"/gi, ' ');
  out = out.replace(/[\s/]on[a-z]+\s*=\s*'[^']*'/gi, ' ');
  out = out.replace(/[\s/]on[a-z]+\s*=\s*[^\s>]+/gi, ' ');
  out = out.replace(/\b(href|src|xlink:href)\s*=\s*(["'])[^"']*\2/gi, (whole, attr: string) => {
    return /javascript\s*:/i.test(whole.replace(/&#?\w+;?/g, '')) ? `${attr}="#"` : whole;
  });

  out = await inlineStylesheets(out, pageUrl);
  out = absolutizeHtmlUrls(out, pageUrl);
  const empty = detectEmptyShell(out);
  out = injectRevealOverride(out);

  return { html: out, isEmptyShell: empty };
}
