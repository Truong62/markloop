import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { BillingContext } from 'src/billing/plan.service';
import { PlanService } from 'src/billing/plan.service';
import envConfig from 'src/shared/config';
import { keyToPublicUrl, publicUrlToKey } from './object-url';
import {
  InvalidImageDataUrlException,
  InvalidUploadContextException,
  ProfileUploadRequiresAuthException,
  UnsupportedContentTypeException,
  UnsupportedImageTypeException,
} from './upload.error';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_MIME_TYPES,
  MAX_SIZE,
  UploadContext,
  type UploadUrlResult,
} from './upload.model';

const PRESIGNED_POST_EXPIRES_SECONDS = 300;
const IMAGE_DATA_URL_PATTERN = /^data:(image\/[a-zA-Z+.-]+);base64,(.+)$/;
const DEFAULT_IMAGE_EXTENSION = 'png';

@Injectable()
export class StorageService {
  private readonly client: S3Client;
  private readonly bucket = envConfig.S3_BUCKET;

  constructor(private readonly planService: PlanService) {
    this.client = new S3Client({
      region: envConfig.AWS_REGION,
      // S3-compatible (MinIO local / R2): endpoint + path-style are required to WRITE.
      // Without them the SDK targets real AWS → publish fails with "bucket must be addressed using the specified endpoint".
      ...(envConfig.S3_ENDPOINT ? { endpoint: envConfig.S3_ENDPOINT, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: envConfig.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: envConfig.AWS_SECRET_ACCESS_KEY || '',
      },
    });
  }

  private publicUrl(objectName: string): string {
    return keyToPublicUrl(objectName)!;
  }

  private async putObject(
    objectName: string,
    body: Buffer,
    contentType: string,
    billing?: BillingContext | null,
  ): Promise<string> {
    if (billing) await this.planService.recordStorage(billing, body.length);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectName,
        Body: body,
        ContentType: contentType,
      }),
    );
    return this.publicUrl(objectName);
  }

  private uploadText(
    content: string,
    prefix: string,
    extension: string,
    contentType: string,
    billing?: BillingContext | null,
  ): Promise<string> {
    const objectName = `${prefix}/${randomUUID()}.${extension}`;
    return this.putObject(objectName, Buffer.from(content, 'utf-8'), contentType, billing);
  }

  async uploadImage(dataUrl: string): Promise<string> {
    const match = IMAGE_DATA_URL_PATTERN.exec(dataUrl);
    if (!match) throw InvalidImageDataUrlException;
    const contentType = match[1].toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(contentType)) throw UnsupportedImageTypeException(contentType);
    const extension = contentType.split('/')[1] || DEFAULT_IMAGE_EXTENSION;
    const objectName = `images/${randomUUID()}.${extension}`;
    return this.putObject(objectName, Buffer.from(match[2], 'base64'), contentType);
  }

  uploadHtml(html: string, billing?: BillingContext | null): Promise<string> {
    return this.uploadText(html, 'html', 'html', 'text/html; charset=utf-8', billing);
  }

  // Delete a stored object by its public URL. Used to roll back an orphaned upload when the DB transaction
  // that would have referenced it fails. Skips URLs not served from our storage base.
  async deleteByPublicUrl(url: string): Promise<void> {
    const key = publicUrlToKey(url);
    if (!key) return;
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  uploadCss(css: string, billing?: BillingContext | null): Promise<string> {
    return this.uploadText(css, 'css', 'css', 'text/css; charset=utf-8', billing);
  }

  uploadScss(scss: string, billing?: BillingContext | null): Promise<string> {
    return this.uploadText(scss, 'scss', 'scss', 'text/x-scss; charset=utf-8', billing);
  }

  async createPresignedUpload(
    context: UploadContext,
    contentType: string,
    options: { fileName?: string; ownerId?: string } = {},
  ): Promise<UploadUrlResult> {
    const allowedTypes = ALLOWED_MIME_TYPES[context];
    if (!allowedTypes) throw InvalidUploadContextException;

    // PROFILE (avatar) is tied to a specific user → login required. FEEDBACK allows guests (public review).
    if (context === UploadContext.PROFILE && !options.ownerId) throw ProfileUploadRequiresAuthException;

    const normalizedType = contentType.trim().toLowerCase();
    if (!allowedTypes.includes(normalizedType)) {
      throw UnsupportedContentTypeException(contentType, allowedTypes);
    }

    const maxSize = MAX_SIZE[context];
    const fileKey = this.buildFileKey(context, normalizedType, options);

    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.bucket,
      Key: fileKey,
      Conditions: [
        ['content-length-range', 1, maxSize],
        ['eq', '$Content-Type', normalizedType],
      ],
      Fields: { 'Content-Type': normalizedType },
      Expires: PRESIGNED_POST_EXPIRES_SECONDS,
    });

    return { uploadUrl: url, fields, fileKey, fileUrl: this.publicUrl(fileKey), maxSize };
  }

  private buildFileKey(
    context: UploadContext,
    contentType: string,
    options: { fileName?: string; ownerId?: string },
  ): string {
    const ext = this.fileExtension(contentType, options.fileName);
    const segments = [context, options.ownerId, `${randomUUID()}${ext}`].filter(Boolean);
    return segments.join('/');
  }

  private fileExtension(contentType: string, fileName?: string): string {
    if (fileName) {
      const dot = fileName.lastIndexOf('.');
      if (dot > 0 && dot < fileName.length - 1) {
        return fileName
          .slice(dot)
          .toLowerCase()
          .replace(/[^.a-z0-9]/g, '');
      }
    }
    const subtype = contentType.split('/')[1];
    if (subtype && /^[a-z0-9.+-]+$/.test(subtype) && !subtype.includes('.')) {
      return `.${subtype.replace(/\+.*$/, '')}`;
    }
    return '';
  }
}
