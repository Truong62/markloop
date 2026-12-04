import { BadRequestException, ForbiddenException } from '@nestjs/common';

export const InvalidUploadContextException = new BadRequestException('Invalid upload context');

export const InvalidImageDataUrlException = new BadRequestException('invalid image dataUrl');

export const UnsupportedImageTypeException = (contentType: string) =>
  new BadRequestException(`unsupported image type: ${contentType}`);

// Presign for the 'profile' (avatar) context requires an authenticated user — no anonymous minting.
export const ProfileUploadRequiresAuthException = new ForbiddenException(
  'Authentication required to upload a profile image',
);

export const UnsupportedContentTypeException = (contentType: string, allowed: string[]) =>
  new BadRequestException(`Unsupported content type "${contentType}". Allowed: ${allowed.join(', ')}`);
