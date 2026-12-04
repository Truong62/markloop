import dns from 'dns';
import net from 'net';
import { Agent, fetch as undiciFetch, type Response as UndiciResponse } from 'undici';
import envConfig from './config';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 4;

const internalAddresses = new net.BlockList();
internalAddresses.addSubnet('0.0.0.0', 8, 'ipv4');
internalAddresses.addSubnet('10.0.0.0', 8, 'ipv4');
internalAddresses.addSubnet('100.64.0.0', 10, 'ipv4');
internalAddresses.addSubnet('127.0.0.0', 8, 'ipv4');
internalAddresses.addSubnet('169.254.0.0', 16, 'ipv4');
internalAddresses.addSubnet('172.16.0.0', 12, 'ipv4');
internalAddresses.addSubnet('192.168.0.0', 16, 'ipv4');
internalAddresses.addAddress('::', 'ipv6');
internalAddresses.addAddress('::1', 'ipv6');
internalAddresses.addSubnet('fc00::', 7, 'ipv6');
internalAddresses.addSubnet('fe80::', 10, 'ipv6');

function isBlockedIp(ip: string): boolean {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 0) return true;
  return internalAddresses.check(ip, ipVersion === 6 ? 'ipv6' : 'ipv4');
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return isBlockedIp(host);
  const lower = host.toLowerCase();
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
    if (!addresses.length || addresses.some((record) => isBlockedIp(record.address))) {
      return callback(Object.assign(new Error('Blocked by SSRF guard'), { code: 'EACCES' }), '', 4);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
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

export function tryParseUrl(value: string, base?: string): URL | null {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
}

async function fetchOnce(url: string, isOwnStorage: boolean): Promise<UndiciResponse | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await undiciFetch(url, {
      redirect: 'manual',
      signal: controller.signal,
      dispatcher: isOwnStorage ? ownStorageAgent : externalAgent,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHtml(urlStr: string): Promise<string | null> {
  let current = urlStr;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = tryParseUrl(current);
    if (!url || !isSafeScheme(url)) return null;
    const isOwnStorage = OWN_STORAGE_ORIGINS.has(url.origin);
    if (!isOwnStorage && isBlockedHostname(url.hostname)) return null;

    const res = await fetchOnce(current, isOwnStorage);
    if (!res) return null;
    const isRedirect = res.status >= 300 && res.status < 400;
    if (!isRedirect) return res.ok ? readCapped(res) : null;

    const location = res.headers.get('location');
    const nextUrl = location ? tryParseUrl(location, current) : null;
    if (!nextUrl) return null;
    current = nextUrl.href;
  }
  return null;
}
