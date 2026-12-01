import { fetchHtml } from './fetch-html';

function absolutize(value: string, base: string): string | null {
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

export function extractOgImage(html: string, baseUrl: string): string | null {
  const metaRe = /<meta\b[^>]*>/gi;
  let twitter: string | null = null;
  let tag: RegExpExecArray | null;
  while ((tag = metaRe.exec(html))) {
    const which = tag[0].match(/(?:property|name)\s*=\s*(["'])\s*(og:image|twitter:image(?::src)?)\s*\1/i);
    if (!which) continue;
    const content = tag[0].match(/content\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
    if (!content) continue;
    const abs = absolutize(content, baseUrl);
    if (!abs || !/^https?:/i.test(abs)) continue;
    if (/^og:image$/i.test(which[2])) return abs;
    twitter = twitter ?? abs;
  }
  return twitter;
}

export async function fetchOgImage(url: string): Promise<string | null> {
  try {
    const html = await fetchHtml(url);
    return html ? extractOgImage(html, url) : null;
  } catch {
    return null;
  }
}
