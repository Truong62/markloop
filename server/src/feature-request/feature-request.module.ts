import { Module } from '@nestjs/common';
import { FeatureRequestController } from './feature-request.controller';
import { FeatureRequestRepository } from './feature-request.repo';
import { FeatureRequestService } from './feature-request.service';

@Module({
  controllers: [FeatureRequestController],
  providers: [FeatureRequestService, FeatureRequestRepository],
})
export class FeatureRequestModule {}
