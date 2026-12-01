import dns from 'dns';
import net from 'net';
import { Agent, fetch as undiciFetch, type Response as UndiciResponse } from 'undici';
import envConfig from './config';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 4;

function isBlockedIp(ip: string): boolean {
  const v = net.isIP(ip);
  if (v === 4) {
    const p = ip.split('.').map(Number);
    if (p[0] === 10) return true;
    if (p[0] === 127) return true;
    if (p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    return false;
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80')) return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    const m = lower.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (m) return isBlockedIp(m[1]);
    return false;
  }
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  if (net.isIP(hostname)) return isBlockedIp(hostname);
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower.endsWith('.localhost');
}

const ssrfGuardedLookup = (
  hostname: string,
  options: dns.LookupOptions,
  callback: (
    err: NodeJS.ErrnoException | null,
    address: string | dns.LookupAddress[],
    family?: number,
  ) => void,
): void => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 4);
    const records = addresses;
    if (!records.length || records.some((r) => isBlockedIp(r.address))) {
      return callback(Object.assign(new Error('Blocked by SSRF guard'), { code: 'EACCES' }), '', 4);
    }
    if (options.all) return callback(null, records);
    callback(null, records[0].address, records[0].family);
  });
};

const externalAgent = new Agent({ connect: { lookup: ssrfGuardedLookup } });
const ownStorageAgent = new Agent({});

function isSafeScheme(url: URL): boolean {
  return url.protocol === 'http:' || url.protocol === 'https:';
}

async function readCapped(res: UndiciResponse): Promise<string | null> {
  const body = res.body as import('stream/web').ReadableStream<Uint8Array> | null;
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.length;
        if (total > MAX_BYTES) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks).toString('utf-8');
}

// Exact origins (scheme+host+port) of the app's OWN object storage, parsed once from operator-set env:
// S3_PUBLIC_URL (public/CDN base) and S3_ENDPOINT (S3-compatible API, e.g. local MinIO). Security reasoning:
// these origins come from the operator's config, never from user input, so a prototype URL whose origin is
// exactly one of them is trusted to skip the private-IP/localhost block — self-hosted storage legitimately
// lives on localhost:9000. Every non-matching (user-supplied) URL still gets the full guard, and redirects
// are re-checked per hop below, so this bypass cannot be pivoted to reach any other internal host.
const OWN_STORAGE_ORIGINS: ReadonlySet<string> = new Set(
  [envConfig.S3_PUBLIC_URL, envConfig.S3_ENDPOINT].flatMap((raw) => {
    const value = raw?.trim();
    if (!value) return [];
    try {
      return [new URL(value).origin];
    } catch {
      return []; // ignore an unparseable storage URL rather than crash the fetch path
    }
  }),
);

function isOwnStorageUrl(urlStr: string): boolean {
  if (OWN_STORAGE_ORIGINS.size === 0) return false;
  try {
    return OWN_STORAGE_ORIGINS.has(new URL(urlStr).origin);
  } catch {
    return false;
  }
}

export async function fetchHtml(urlStr: string): Promise<string | null> {
  let current = urlStr;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      return null;
    }
    if (!isSafeScheme(url)) return null;
    const ownStorage = isOwnStorageUrl(current);
    if (!ownStorage && isBlockedHostname(url.hostname)) return null;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    let res: UndiciResponse;
    try {
      res = await undiciFetch(current, {
        redirect: 'manual',
        signal: ctrl.signal,
        dispatcher: ownStorage ? ownStorageAgent : externalAgent,
      });
    } catch {
      clearTimeout(timer);
      return null;
    }
    clearTimeout(timer);

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return null;
      try {
        current = new URL(loc, current).href;
      } catch {
        return null;
      }
      continue;
    }
    if (!res.ok) return null;
    return readCapped(res);
  }
  return null;
}
