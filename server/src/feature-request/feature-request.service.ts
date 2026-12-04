import { Injectable } from '@nestjs/common';
import { PlanService } from 'src/billing/plan.service';
import { FeatureRequestNotFoundException, featureRequestQuotaException } from './feature-request.error';
import type { CreateFeatureRequestBodyType } from './feature-request.model';
import { checkFeatureRequestQuota } from './feature-request.quota';
import { FeatureRequestRepository } from './feature-request.repo';

@Injectable()
export class FeatureRequestService {
  constructor(
    private readonly featureRequestRepository: FeatureRequestRepository,
    private readonly planService: PlanService,
  ) {}

  async list(userId: string) {
    const data = await this.featureRequestRepository.list(userId);
    return { data };
  }

  async get(id: string, userId: string) {
    const request = await this.featureRequestRepository.getById(id, userId);
    if (!request) throw FeatureRequestNotFoundException;
    return request;
  }

  async create(userId: string, body: CreateFeatureRequestBodyType) {
    const [{ tier }, history] = await Promise.all([
      this.planService.resolveContext(userId),
      this.featureRequestRepository.findCreatedAtByUser(userId),
    ]);

    const quota = checkFeatureRequestQuota(tier, history, new Date());
    if (!quota.allowed) throw featureRequestQuotaException(quota.retryAt);

    return this.featureRequestRepository.create(userId, body);
  }

  async toggleVote(id: string, userId: string) {
    if (!(await this.featureRequestRepository.exists(id))) throw FeatureRequestNotFoundException;
    return this.featureRequestRepository.toggleVote(id, userId);
  }

  async addComment(id: string, userId: string, content: string) {
    if (!(await this.featureRequestRepository.exists(id))) throw FeatureRequestNotFoundException;
    return this.featureRequestRepository.addComment(id, userId, content);
  }
}
