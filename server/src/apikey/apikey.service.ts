import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import type { ApiKey } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { QuotaExceededException } from 'src/billing/billing.error';
import { PlanService } from 'src/billing/plan.service';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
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

@Injectable()
export class ApiKeyService {
  constructor(
    private readonly apiKeyRepository: ApiKeyRepository,
    private readonly accessService: AccessService,
    private readonly planService: PlanService,
    private readonly activityService: ActivityService,
  ) {}

  private hashKey(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  // Generate raw key + prefix + hash. The raw secret is returned only once (DB stores the hash).
  private genKey() {
    const raw = `sk_${randomBytes(24).toString('hex')}`;
    return { raw, prefix: raw.slice(0, 12), hash: this.hashKey(raw) };
  }

  private toPublic(key: ApiKey) {
    return {
      id: key.id,
      prefix: key.prefix,
      label: key.label,
      scope: key.scope,
      projectId: key.projectId,
      isGateway: key.isGateway,
      // BigInt → number (safe below 2^53 at any realistic scale).
      toolCalls: key.toolCalls,
      bytesProcessed: Number(key.bytesProcessed),
      lastUsedAt: key.lastUsedAt,
      createdAt: key.createdAt,
    };
  }

  async list(ownerId: string) {
    const keys = await this.apiKeyRepository.findManyByOwner(ownerId);
    return { data: keys.map((k) => this.toPublic(k)) };
  }

  async create(body: CreateApiKeyBodyType, ownerId: string) {
    if (body.scope === ApiKeyScope.PROJECT) {
      const project = await this.apiKeyRepository.findProject(body.projectId!);
      if (!project) throw ApiKeyProjectNotFoundException;
      const access = await this.accessService.resolve(body.projectId!, ownerId);
      if (!access || !this.accessService.isOwner(access)) throw ApiKeyForbiddenException;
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

    const { raw, prefix, hash } = this.genKey();
    const created = await this.apiKeyRepository.create({
      hash,
      prefix,
      label: body.label,
      scope: body.scope,
      projectId: body.scope === ApiKeyScope.PROJECT ? body.projectId : undefined,
      ownerId,
    });
    this.activityService.log(ownerId, 'apikey.create', {
      targetType: 'apikey',
      targetId: created.id,
      metadata: { scope: body.scope },
    });

    return { ...this.toPublic(created), key: raw };
  }

  // User's MCP gateway key (null if not yet created) — for the MCP page to render the command.
  // Does NOT return the raw secret: the gateway is now reveal-once (full key shown only on create/rotate).
  async getGateway(ownerId: string) {
    const gateway = await this.apiKeyRepository.findGateway(ownerId);
    return { gateway: gateway ? this.toPublic(gateway) : null };
  }

  // Create-if-absent gateway key (scope OWNER, isGateway). Secret is returned ONLY on creation (reveal-once).
  // No quota check — each user is guaranteed exactly one gateway.
  async ensureGateway(ownerId: string) {
    const existing = await this.apiKeyRepository.findGateway(ownerId);
    if (existing) return { ...this.toPublic(existing), key: null, created: false };

    const { raw, prefix, hash } = this.genKey();
    try {
      const created = await this.apiKeyRepository.create({
        hash,
        prefix,
        label: 'MCP Gateway',
        scope: ApiKeyScope.OWNER,
        ownerId,
        isGateway: true,
      });
      return { ...this.toPublic(created), key: raw, created: true };
    } catch (e) {
      // Concurrent ensureGateway: the "one gateway per owner" partial unique index rejected the duplicate →
      // return the winner's key (its secret was revealed to the winning request only).
      if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002') {
        const winner = await this.apiKeyRepository.findGateway(ownerId);
        if (winner) return { ...this.toPublic(winner), key: null, created: false };
      }
      throw e;
    }
  }

  // Rotate the gateway secret (old key dies immediately) — returns the new key exactly once. No gateway yet → create one.
  async rotateGateway(ownerId: string) {
    const existing = await this.apiKeyRepository.findGateway(ownerId);
    if (!existing) return this.ensureGateway(ownerId);

    const { raw, prefix, hash } = this.genKey();
    const rotated = await this.apiKeyRepository.rotate(existing.id, hash, prefix);
    return { ...this.toPublic(rotated), key: raw, created: false };
  }
  // List of agents (keys) that can act on the project plus their online status — for the @agent popover (EDITOR+ only).
  async listProjectAgents(projectId: string, userId: string) {
    const project = await this.apiKeyRepository.findProject(projectId);
    if (!project) throw ApiKeyProjectNotFoundException;
    const access = await this.accessService.resolve(projectId, userId);
    if (!access || !this.accessService.canEdit(access)) throw ApiKeyForbiddenException;

    const keys = await this.apiKeyRepository.findAgentsForProject(projectId, project.ownerId);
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

  // Set of valid key ids for the project — to validate @agent mentions (no access check; caller gates it).
  async agentIdSetForProject(projectId: string): Promise<Set<string>> {
    const project = await this.apiKeyRepository.findProject(projectId);
    if (!project) return new Set();
    const keys = await this.apiKeyRepository.findAgentsForProject(projectId, project.ownerId);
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
    // Fire-and-forget lastUsedAt bump — don't add a blocking write to the hot path on every /ai and /mcp call.
    void this.apiKeyRepository.touch(key.id).catch(() => {});
    return { keyId: key.id, ownerId: key.ownerId, scope: key.scope, projectId: key.projectId };
  }

  // Fire-and-forget: accumulate usage after each MCP tool call. A DB error must not break the response.
  recordUsage(keyId: string, bytes: number): void {
    void this.apiKeyRepository.recordUsage(keyId, bytes).catch(() => {});
  }
}
