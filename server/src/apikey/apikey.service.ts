import { Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import type { ApiKey } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { QuotaExceededException } from 'src/billing/billing.error';
import { PlanService } from 'src/billing/plan.service';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import { isUniqueViolation } from 'src/shared/prisma-error.helper';
import { AccessService } from 'src/shared/service/access.service';
import {
  ApiKeyForbiddenException,
  ApiKeyNotFoundException,
  ApiKeyProjectNotFoundException,
  InvalidApiKeyException,
} from './apikey.error';
import type { CreateApiKeyBodyType } from './apikey.model';
import { ApiKeyRepository } from './apikey.repo';

export interface ApiKeyContext {
  keyId: string;
  ownerId: string;
  scope: ApiKeyScope;
  projectId: string | null;
}

// Agent is "online" if its key was used recently (each watch_feedback loop ~50s re-verifies the key).
const AGENT_ONLINE_WINDOW_MS = 120_000;

const API_KEY_PREFIX = 'sk_';
const API_KEY_RANDOM_BYTES = 24;
const API_KEY_DISPLAY_PREFIX_LENGTH = 12;
const GATEWAY_KEY_LABEL = 'MCP Gateway';

const API_KEY_ACCESS_ERRORS = {
  notFound: ApiKeyProjectNotFoundException,
  forbidden: ApiKeyForbiddenException,
};

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);

  constructor(
    private readonly apiKeyRepository: ApiKeyRepository,
    private readonly accessService: AccessService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
  ) {}

  private hashKey(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private generateKey() {
    const raw = `${API_KEY_PREFIX}${randomBytes(API_KEY_RANDOM_BYTES).toString('hex')}`;
    return { raw, prefix: raw.slice(0, API_KEY_DISPLAY_PREFIX_LENGTH), hash: this.hashKey(raw) };
  }

  private toPublicApiKey(key: ApiKey) {
    return {
      id: key.id,
      prefix: key.prefix,
      label: key.label,
      scope: key.scope,
      projectId: key.projectId,
      isGateway: key.isGateway,
      toolCalls: key.toolCalls,
      bytesProcessed: Number(key.bytesProcessed),
      lastUsedAt: key.lastUsedAt,
      createdAt: key.createdAt,
    };
  }

  async list(ownerId: string) {
    const keys = await this.apiKeyRepository.findManyByOwner(ownerId);
    return { data: keys.map((key) => this.toPublicApiKey(key)) };
  }

  async create(body: CreateApiKeyBodyType, ownerId: string) {
    if (body.scope === ApiKeyScope.PROJECT) {
      await this.accessService.resolveOrThrow(
        body.projectId!,
        ownerId,
        (access) => this.accessService.isOwner(access),
        API_KEY_ACCESS_ERRORS,
      );
    }

    const billing = await this.planService.resolveContext(ownerId);
    const quota = await this.planService.checkQuota(billing, 'api_keys');
    if (!quota.ok) {
      throw new QuotaExceededException({
        metric: 'api_keys',
        limit: quota.limit,
        used: quota.used,
        requiredTier: null,
      });
    }

    const { raw, prefix, hash } = this.generateKey();
    const created = await this.apiKeyRepository.create({
      hash,
      prefix,
      label: body.label,
      scope: body.scope,
      projectId: body.scope === ApiKeyScope.PROJECT ? body.projectId : undefined,
      ownerId,
    });
    await this.activityService.log(ownerId, 'apikey.create', {
      targetType: 'apikey',
      targetId: created.id,
      metadata: { scope: body.scope },
    });

    return { ...this.toPublicApiKey(created), key: raw };
  }

  // User's MCP gateway key (null if not yet created) — for the MCP page to render the command.
  // Does NOT return the raw secret: the gateway is now reveal-once (full key shown only on create/rotate).
  async getGateway(ownerId: string) {
    const gateway = await this.apiKeyRepository.findGateway(ownerId);
    return { gateway: gateway ? this.toPublicApiKey(gateway) : null };
  }

  // Create-if-absent gateway key (scope OWNER, isGateway). Secret is returned ONLY on creation (reveal-once).
  // No quota check — each user is guaranteed exactly one gateway.
  async ensureGateway(ownerId: string) {
    const existing = await this.apiKeyRepository.findGateway(ownerId);
    if (existing) return { ...this.toPublicApiKey(existing), key: null, created: false };

    const { raw, prefix, hash } = this.generateKey();
    try {
      const created = await this.apiKeyRepository.create({
        hash,
        prefix,
        label: GATEWAY_KEY_LABEL,
        scope: ApiKeyScope.OWNER,
        ownerId,
        isGateway: true,
      });
      return { ...this.toPublicApiKey(created), key: raw, created: true };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.apiKeyRepository.findGateway(ownerId);
      if (!winner) throw error;
      return { ...this.toPublicApiKey(winner), key: null, created: false };
    }
  }

  // Rotate the gateway secret (old key dies immediately) — returns the new key exactly once. No gateway yet → create one.
  async rotateGateway(ownerId: string) {
    const existing = await this.apiKeyRepository.findGateway(ownerId);
    if (!existing) return this.ensureGateway(ownerId);

    const { raw, prefix, hash } = this.generateKey();
    const rotated = await this.apiKeyRepository.rotate(existing.id, hash, prefix);
    return { ...this.toPublicApiKey(rotated), key: raw, created: false };
  }

  async listProjectAgents(projectId: string, userId: string) {
    const access = await this.accessService.resolveOrThrow(
      projectId,
      userId,
      (projectAccess) => this.accessService.canEdit(projectAccess),
      API_KEY_ACCESS_ERRORS,
    );

    const keys = await this.apiKeyRepository.findAgentsForProject(projectId, access.ownerId);
    const now = Date.now();
    return {
      data: keys.map((key) => ({
        id: key.id,
        label: key.label,
        prefix: key.prefix,
        lastUsedAt: key.lastUsedAt,
        online: !!key.lastUsedAt && now - key.lastUsedAt.getTime() < AGENT_ONLINE_WINDOW_MS,
      })),
    };
  }

  async agentIdSetForProject(projectId: string, projectOwnerId: string | null): Promise<Set<string>> {
    const keys = await this.apiKeyRepository.findAgentsForProject(projectId, projectOwnerId);
    return new Set(keys.map((key) => key.id));
  }

  async revoke(id: string, ownerId: string) {
    const key = await this.apiKeyRepository.findById(id);
    if (!key || key.ownerId !== ownerId) throw ApiKeyNotFoundException;
    await this.apiKeyRepository.delete(id);
    return { message: 'API key revoked' };
  }

  async verify(raw: string): Promise<ApiKeyContext> {
    if (!raw) throw InvalidApiKeyException;
    const key = await this.apiKeyRepository.findByHash(this.hashKey(raw));
    if (!key || !key.ownerId) throw InvalidApiKeyException;
    await this.apiKeyRepository.touch(key.id).catch((error) => {
      this.logger.debug(`Failed to record last use of API key ${key.id}: ${String(error)}`);
    });
    return { keyId: key.id, ownerId: key.ownerId, scope: key.scope, projectId: key.projectId };
  }

  async recordUsage(keyId: string, bytes: number): Promise<void> {
    await this.apiKeyRepository.recordUsage(keyId, bytes).catch((error) => {
      this.logger.debug(`Failed to record usage of API key ${keyId}: ${String(error)}`);
    });
  }
}
