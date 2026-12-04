import { Injectable } from '@nestjs/common';
import { ActivityService } from 'src/activity/activity.service';
import { PlanService } from 'src/billing/plan.service';
import { PinNotFoundException } from 'src/pin/pin.error';
import { PinRepository } from 'src/pin/pin.repo';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import { PinStatus } from 'src/shared/constants/pin.constants';
import { StorageService } from 'src/storage/storage.service';
import { VersionRepository } from 'src/version/version.repo';
import { ApiKeyForbiddenException, ApiKeyProjectNotFoundException } from './apikey.error';
import type { AiPushVersionBodyType } from './apikey.model';
import { ApiKeyService, type ApiKeyContext } from './apikey.service';

@Injectable()
export class AiService {
  constructor(
    private readonly pinRepository: PinRepository,
    private readonly versionRepository: VersionRepository,
    private readonly storageService: StorageService,
    private readonly realtime: RealtimeGateway,
    private readonly planService: PlanService,
    private readonly apiKeyService: ApiKeyService,
    private readonly activityService: ActivityService,
  ) {}

  private async authorizeProject(projectId: string, ctx: ApiKeyContext) {
    const project = await this.versionRepository.findProject(projectId);
    if (!project) throw ApiKeyProjectNotFoundException;

    switch (ctx.scope) {
      case ApiKeyScope.PROJECT:
        if (ctx.projectId !== projectId) throw ApiKeyForbiddenException;
        break;
      case ApiKeyScope.OWNER:
        if (project.ownerId !== ctx.ownerId) throw ApiKeyForbiddenException;
        break;
      case ApiKeyScope.MASTER:
        break;
      default:
        throw ApiKeyForbiddenException;
    }
    return project;
  }

  async listFeedback(projectId: string, ctx: ApiKeyContext) {
    await this.authorizeProject(projectId, ctx);
    const pins = await this.pinRepository.findManyByProject(projectId);
    await this.apiKeyService.recordUsage(ctx.keyId, JSON.stringify(pins).length);
    return { data: pins };
  }

  async pushVersion(projectId: string, body: AiPushVersionBodyType, ctx: ApiKeyContext) {
    const project = await this.authorizeProject(projectId, ctx);
    // Same AI-fix feature/quota gate as the MCP publish tools — without it any key (incl. Free) could push
    // unlimited AI versions, bypassing monetization.
    await this.planService.assertCanUseAiFix(projectId);
    const billing = await this.planService.resolveContextForProject(projectId);
    const htmlUrl = await this.storageService.uploadHtml(body.html, billing ?? undefined);
    const version = await this.versionRepository.createNext({
      projectId,
      name: body.name ?? 'AI patch',
      htmlUrl,
      cssUrl: project.cssUrl,
      scssUrl: project.scssUrl,
      cssLang: project.cssLang,
      authorId: null,
      autoApprove: project.autoApprove ? { reviewedById: null } : undefined,
    });
    await this.planService.recordAiFix(projectId);
    await this.apiKeyService.recordUsage(ctx.keyId, Buffer.byteLength(body.html));
    return version;
  }

  async markApplied(pinId: string, ctx: ApiKeyContext) {
    const pin = await this.pinRepository.findById(pinId);
    if (!pin) throw PinNotFoundException;
    await this.authorizeProject(pin.projectId, ctx);
    await this.apiKeyService.recordUsage(ctx.keyId, 0);
    if (pin.status === PinStatus.VERIFIED) return pin;
    const updated = await this.pinRepository.updateStatus(pinId, PinStatus.APPLIED);
    await this.realtime.emitPinStatus(updated.projectId, updated);
    await this.activityService.log(ctx.ownerId, 'ai.fix.applied', {
      targetType: 'pin',
      targetId: pinId,
      metadata: { projectId: updated.projectId },
    });
    return updated;
  }
}
