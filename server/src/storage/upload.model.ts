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

export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'];

export const ALLOWED_MIME_TYPES: Record<UploadContext, string[]> = {
  [UploadContext.PROFILE]: ALLOWED_IMAGE_MIME_TYPES,
  [UploadContext.FEEDBACK]: ALLOWED_IMAGE_MIME_TYPES,
};
