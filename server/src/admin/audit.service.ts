import { Injectable } from '@nestjs/common';
import type { AdminActor } from './admin-actor.decorator';
import { AdminAuditRepo } from './admin-audit.repo';

export type AdminAuditAction =
  | 'user.update'
  | 'user.delete'
  | 'user.impersonate'
  | 'project.update'
  | 'project.delete'
  | 'workspace.transfer_ownership'
  | 'workspace.delete'
  | 'subscription.cancel'
  | 'plan.update'
  | 'discount.create'
  | 'discount.delete'
  | 'promo.feature'
  | 'promo.unfeature'
  | 'featureRequest.create'
  | 'featureRequest.update'
  | 'featureRequest.delete';

export type AdminAuditTargetType =
  | 'user'
  | 'project'
  | 'workspace'
  | 'subscription'
  | 'plan'
  | 'discount'
  | 'featuredPromo'
  | 'featureRequest';

@Injectable()
export class AuditService {
  constructor(private readonly adminAuditRepo: AdminAuditRepo) {}

  log(
    actor: AdminActor,
    action: AdminAuditAction,
    targetType: AdminAuditTargetType,
    targetId: string,
    metadata?: Record<string, unknown>,
  ) {
    const mergedMetadata =
      actor.ip || actor.userAgent
        ? { ...metadata, _ip: actor.ip ?? null, _userAgent: actor.userAgent ?? null }
        : metadata;
    return this.adminAuditRepo.create({
      actorId: actor.id,
      action,
      targetType,
      targetId,
      metadata: mergedMetadata,
    });
  }
}
