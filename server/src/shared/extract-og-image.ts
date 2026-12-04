import { fetchHtml, tryParseUrl } from './fetch-html';

export function extractOgImage(html: string, baseUrl: string): string | null {
  const metaRe = /<meta\b[^>]*>/gi;
  let twitter: string | null = null;
  let tag: RegExpExecArray | null;
  while ((tag = metaRe.exec(html))) {
    const which = tag[0].match(/(?:property|name)\s*=\s*(["'])\s*(og:image|twitter:image(?::src)?)\s*\1/i);
    if (!which) continue;
    const content = tag[0].match(/content\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
    if (!content) continue;
    const imageUrl = tryParseUrl(content, baseUrl)?.href;
    if (!imageUrl || !/^https?:/i.test(imageUrl)) continue;
    if (/^og:image$/i.test(which[2])) return imageUrl;
    twitter = twitter ?? imageUrl;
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
