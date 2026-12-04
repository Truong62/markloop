import envConfig from 'src/shared/config';
import { UploadContext } from './upload.model';

const PUBLIC_BASE = (
  envConfig.S3_PUBLIC_URL ?? `https://${envConfig.S3_BUCKET}.s3.${envConfig.AWS_REGION}.amazonaws.com`
).replace(/\/+$/, '');

// Origin (scheme + host) that serves stored objects (CloudFront / S3). Used to scope the prototype CSP.
export function publicStorageOrigin(): string {
  try {
    return new URL(PUBLIC_BASE).origin;
  } catch {
    return PUBLIC_BASE;
  }
}

// Reverse of keyToPublicUrl for objects we uploaded (single key, not the newline-joined form). Returns null
// when the URL isn't served from our storage base — callers then skip deletion rather than touch a foreign URL.
export function publicUrlToKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const prefix = `${PUBLIC_BASE}/`;
  return url.startsWith(prefix) ? url.slice(prefix.length) : null;
}

export function keyToPublicUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  return value
    .split('\n')
    .map((part) => {
      const key = part.trim();
      if (!key) return key;
      if (/^(https?:\/\/|data:)/i.test(key)) return key;
      return `${PUBLIC_BASE}/${key.replace(/^\/+/, '')}`;
    })
    .join('\n');
}

export function ownedFeedbackImageKeys(value: string | null | undefined, authorId: string | null): string[] {
  if (!value) return [];
  const ownerSegments = authorId ? [UploadContext.FEEDBACK, authorId] : [UploadContext.FEEDBACK];
  return value
    .split('\n')
    .map((part) => publicUrlToKey(keyToPublicUrl(part.trim())))
    .filter((key): key is string => {
      if (!key) return false;
      const segments = key.split('/');
      return (
        segments.length === ownerSegments.length + 1 &&
        segments.at(-1) !== '' &&
        ownerSegments.every((segment, index) => segments[index] === segment)
      );
    });
}
