import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { OptionalAuth } from 'src/shared/decorators/optionalAuth.decorator';
import { StorageService } from './storage.service';
import { PresignUploadBodyDTO, UploadImageBodyDTO } from './upload.dto';
import type { UploadUrlResult } from './upload.model';

// Uploads write to prod storage (served via CDN) → rate-limit to prevent cost abuse / spam, even for anonymous callers.
@Controller('upload')
@Throttle({ default: { limit: 20, ttl: 60_000 } })
export class UploadController {
  constructor(private readonly storageService: StorageService) {}

  @Post()
  async uploadImage(@Body() body: UploadImageBodyDTO): Promise<{ url: string }> {
    const url = await this.storageService.uploadImage(body.dataUrl);
    return { url };
  }

  @Post('presign')
  @OptionalAuth()
  presign(
    @Body() body: PresignUploadBodyDTO,
    @ActiveUser('userId') userId?: string,
  ): Promise<UploadUrlResult> {
    return this.storageService.createPresignedUpload(body.context, body.contentType, {
      fileName: body.fileName,
      ownerId: userId,
    });
  }
}
