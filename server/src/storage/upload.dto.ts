import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UploadContext } from './upload.model';

export const UploadImageBodySchema = z.object({
  dataUrl: z.string().min(1).startsWith('data:image/', 'dataUrl must be a base64 image'),
});

export class UploadImageBodyDTO extends createZodDto(UploadImageBodySchema) {}

export const PresignUploadBodySchema = z.object({
  context: z.enum(Object.values(UploadContext) as [UploadContext, ...UploadContext[]]),
  contentType: z.string().min(1).max(255),
  fileName: z.string().min(1).max(255).optional(),
});

export class PresignUploadBodyDTO extends createZodDto(PresignUploadBodySchema) {}
