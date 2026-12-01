export const UploadContext = {
  PROFILE: 'profile', // User.avatar
  FEEDBACK: 'feedback', // Pin.imageUrl / PinComment.imageUrl
} as const;
export type UploadContext = (typeof UploadContext)[keyof typeof UploadContext];

export interface UploadUrlResult {
  uploadUrl: string;
  fields: Record<string, string>;
  fileKey: string;
  fileUrl: string;
  maxSize: number;
}

// Max file sizes per context (bytes)
export const MAX_SIZE: Record<UploadContext, number> = {
  [UploadContext.PROFILE]: 5 * 1024 * 1024, // 5 MB
  [UploadContext.FEEDBACK]: 10 * 1024 * 1024, // 10 MB
};

// Exact MIME allow-list per context. Deliberately excludes image/svg+xml: an SVG opened directly on the CDN
// origin executes embedded scripts (stored XSS). Mirrors StorageService.ALLOWED_IMAGE_TYPES (the data-URL path).
export const ALLOWED_MIME_TYPES: Record<UploadContext, string[]> = {
  [UploadContext.PROFILE]: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'],
  [UploadContext.FEEDBACK]: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'],
};
