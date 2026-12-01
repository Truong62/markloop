import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodSerializerDto } from 'nestjs-zod';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import {
  CreateCommentBodyDTO,
  CreateFeatureRequestBodyDTO,
  FeatureRequestCommentDTO,
  FeatureRequestDetailResDTO,
  FeatureRequestItemDTO,
  FeatureRequestListResDTO,
  VoteResDTO,
} from './feature-request.dto';
import { FeatureRequestService } from './feature-request.service';

@Controller('feature-requests')
export class FeatureRequestController {
  constructor(private readonly featureRequestService: FeatureRequestService) {}

  @Get()
  @ZodSerializerDto(FeatureRequestListResDTO)
  list(@ActiveUser('userId') userId: string) {
    return this.featureRequestService.list(userId);
  }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ZodSerializerDto(FeatureRequestItemDTO)
  create(@ActiveUser('userId') userId: string, @Body() body: CreateFeatureRequestBodyDTO) {
    return this.featureRequestService.create(userId, body);
  }

  @Get(':id')
  @ZodSerializerDto(FeatureRequestDetailResDTO)
  get(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.featureRequestService.get(id, userId);
  }

  @Post(':id/vote')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ZodSerializerDto(VoteResDTO)
  vote(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.featureRequestService.toggleVote(id, userId);
  }

  @Post(':id/comments')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ZodSerializerDto(FeatureRequestCommentDTO)
  addComment(
    @Param('id') id: string,
    @ActiveUser('userId') userId: string,
    @Body() body: CreateCommentBodyDTO,
  ) {
    return this.featureRequestService.addComment(id, userId, body.content);
  }
}
