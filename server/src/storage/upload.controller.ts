import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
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
    try {
      const url = await this.storageService.uploadImage(body.dataUrl);
      return { url };
    } catch (e) {
      if (e instanceof Error && /dataUrl|image type/.test(e.message)) {
        throw new BadRequestException(e.message);
      }
      throw e;
    }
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
