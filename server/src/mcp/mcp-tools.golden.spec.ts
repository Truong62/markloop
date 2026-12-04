jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));
jest.mock('src/shared/config', () => ({
  __esModule: true,
  default: {
    S3_PUBLIC_URL: 'https://cdn.test',
    S3_BUCKET: 'bucket',
    AWS_REGION: 'us-east-1',
    FRONTEND_URL: 'http://localhost',
  },
}));
jest.mock('src/shared/fetch-html', () => ({ fetchHtml: jest.fn() }));

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { randomUUID } from 'crypto';
import { Prisma } from 'generated/prisma/client';
import type { ApiKeyContext, ApiKeyService } from 'src/apikey/apikey.service';
import type { BillingContext, PlanService } from 'src/billing/plan.service';
import type { NotificationService } from 'src/notification/notification.service';
import type { PinRepository } from 'src/pin/pin.repo';
import type { PrismaService } from 'src/prisma/prisma.service';
import type { ProjectRepository } from 'src/project/project.repo';
import type { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import {
  AI_QUEUED_SWEEP_DELAY_MS,
  AI_WORKING_SWEEP_DELAY_MS,
  AiStatus,
  PinStatus,
} from 'src/shared/constants/pin.constants';
import { BillingEntityType, PlanTier, SubscriptionStatus } from 'src/shared/constants/plan.constants';
import { fetchHtml } from 'src/shared/fetch-html';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import type { AccessService } from 'src/shared/service/access.service';
import type { AiSweepScheduler } from 'src/shared/service/ai-sweep-scheduler.service';
import type { StorageService } from 'src/storage/storage.service';
import type { VersionRepository } from 'src/version/version.repo';
import { ChunkSessionService } from './chunk-session.service';
import { McpApplyService } from './mcp-apply.service';
import type { McpChunkRepository } from './mcp-chunk.repo';
import { McpFeedbackService } from './mcp-feedback.service';
import { McpProjectRepository } from './mcp-project.repo';
import { McpScopeService } from './mcp-scope.service';
import { McpSourceService } from './mcp-source.service';
import type { McpWatchLeaseRepository } from './mcp-watch-lease.repo';
import { McpServerFactory } from './mcp.server';
import { WatchSessionService } from './watch-session.service';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const at = (iso: string) => new Date(iso);
const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const AGENT = 'Markloop Agent';

interface CommentRow {
  id: string;
  pinId: string;
  text: string;
  authorId: string | null;
  authorName: string | null;
  author: { id: string; name: string; avatar: string | null } | null;
  kind: string;
  versionLabel: string | null;
  createdAt: Date;
}

interface PinRow {
  id: string;
  projectId: string;
  text: string;
  status: PinStatus;
  autoFix: boolean | null;
  anchor: { selector?: string; elementText?: string; x?: number; y?: number; w?: number; h?: number } | null;
  tag: string | null;
  snapshotUrl: string | null;
  intentTags: string[] | null;
  authorId: string | null;
  authorName: string | null;
  author: { id: string; name: string; avatar: string | null } | null;
  aiStatus: AiStatus | null;
  aiStatusNote: string | null;
  aiStatusAt: Date | null;
  aiAttempts: number;
  aiRequestedById: string | null;
  comments: CommentRow[];
  createdAt: Date;
  updatedAt: Date;
}

interface ProjectRow {
  id: string;
  slug: string;
  name: string;
  prototypeUrl: string;
  cssUrl: string | null;
  scssUrl: string | null;
  cssLang: string | null;
  allowAutoFix: boolean;
  autoApprove: boolean;
  ownerId: string | null;
  workspaceId: string | null;
  mcpSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface VersionRow {
  id: string;
  projectId: string;
  n: number;
  name: string | null;
  status: 'DRAFT' | 'APPROVED';
  htmlUrl: string | null;
  cssUrl: string | null;
  scssUrl: string | null;
  cssLang: string | null;
  createdAt: Date;
}

type Role = 'OWNER' | 'EDITOR' | 'COMMENTER';

interface World {
  projects: ProjectRow[];
  pins: PinRow[];
  versions: VersionRow[];
  users: { id: string; email: string; name: string }[];
  roles: Record<string, Role>;
  html: Record<string, string | null>;
  plan: {
    tier: PlanTier;
    canUseAiFix: boolean;
    canWatch: boolean;
    quota: { ok: boolean; used: number; limit: number | null };
    maxConcurrentWatch: number | null;
  };
  raceWinners: Set<string>;
  failingAttempts: Set<string>;
  versionCollisions: number;
  htmlAfterCollision: Record<string, string>;
  uploadError: Error | null;
  fetchError: boolean;
  touchError: boolean;
  calls: string[];
  background: string[];
  sequence: number;
}

const buildHtml = (title: string, itemCount = 30): string =>
  [
    '<!doctype html>',
    '<html>',
    '<head><title>Demo</title><style>.card{padding:8px}</style></head>',
    '<body>',
    '<main>',
    `<h1 id="hero-title" class="title">${title}</h1>`,
    '<section class="cards">',
    ...Array.from(
      { length: itemCount },
      (_, index) =>
        `  <div class="card item-${index}"><span class="label">Item number ${index}</span><p class="desc">Mô tả cho mục ${index}</p></div>`,
    ),
    '</section>',
    '<button class="cta primary">Buy now for a limited time</button>',
    '<script>const smaller = 1 < 2;</script>',
    '</main>',
    '</body>',
    '</html>',
  ].join('\n');

const LIVE_URL = 'https://cdn.test/html/live.html';
const LIVE_HTML = buildHtml('Welcome to the Markloop demo');

const project = (
  overrides: Partial<ProjectRow> & { id: string; slug: string; name: string },
): ProjectRow => ({
  prototypeUrl: LIVE_URL,
  cssUrl: null,
  scssUrl: null,
  cssLang: null,
  allowAutoFix: true,
  autoApprove: false,
  ownerId: 'user-owner',
  workspaceId: null,
  mcpSeenAt: null,
  createdAt: at('2026-06-01T00:00:00.000Z'),
  updatedAt: at('2026-06-10T00:00:00.000Z'),
  ...overrides,
});

const pin = (overrides: Partial<PinRow> & { id: string }): PinRow => ({
  projectId: 'project-1',
  text: 'Tăng font size lên 18px cho tiêu đề',
  status: PinStatus.OPEN,
  autoFix: null,
  anchor: null,
  tag: null,
  snapshotUrl: null,
  intentTags: null,
  authorId: null,
  authorName: 'Linh',
  author: null,
  aiStatus: null,
  aiStatusNote: null,
  aiStatusAt: null,
  aiAttempts: 0,
  aiRequestedById: null,
  comments: [],
  createdAt: at('2026-06-14T09:00:00.000Z'),
  updatedAt: at('2026-06-14T09:00:00.000Z'),
  ...overrides,
});

const comment = (overrides: Partial<CommentRow> & { id: string; pinId: string }): CommentRow => ({
  text: 'ok',
  authorId: null,
  authorName: 'Linh',
  author: null,
  kind: 'comment',
  versionLabel: null,
  createdAt: at('2026-06-14T10:00:00.000Z'),
  ...overrides,
});

const version = (overrides: Partial<VersionRow> & { id: string; n: number }): VersionRow => ({
  projectId: 'project-1',
  name: 'AI patch',
  status: 'APPROVED',
  htmlUrl: LIVE_URL,
  cssUrl: null,
  scssUrl: null,
  cssLang: null,
  createdAt: at('2026-06-12T08:30:00.000Z'),
  ...overrides,
});

const createWorld = (overrides: Partial<World> = {}): World => ({
  projects: [
    project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop' }),
    project({
      id: 'project-2',
      slug: 'landing-page',
      name: 'Landing Page',
      ownerId: 'user-other',
      workspaceId: 'workspace-1',
      prototypeUrl: 'https://cdn.test/html/landing.html',
      createdAt: at('2026-06-02T00:00:00.000Z'),
      updatedAt: at('2026-06-11T00:00:00.000Z'),
    }),
    project({
      id: 'project-3',
      slug: 'guest-pool',
      name: 'Guest Pool',
      ownerId: null,
      prototypeUrl: '',
      createdAt: at('2026-06-03T00:00:00.000Z'),
      updatedAt: at('2026-06-09T00:00:00.000Z'),
    }),
  ],
  pins: [],
  versions: [],
  users: [
    { id: 'user-owner', email: 'owner@test.dev', name: 'Owner' },
    { id: 'user-other', email: 'other@test.dev', name: 'Other' },
  ],
  roles: { 'project-1:user-owner': 'OWNER', 'project-2:user-owner': 'COMMENTER' },
  html: { [LIVE_URL]: LIVE_HTML, 'https://cdn.test/html/landing.html': buildHtml('Landing') },
  plan: {
    tier: PlanTier.PRO,
    canUseAiFix: true,
    canWatch: true,
    quota: { ok: true, used: 3, limit: 100 },
    maxConcurrentWatch: 1,
  },
  raceWinners: new Set(),
  failingAttempts: new Set(),
  versionCollisions: 0,
  htmlAfterCollision: {},
  uploadError: null,
  fetchError: false,
  touchError: false,
  calls: [],
  background: [],
  sequence: 0,
  ...overrides,
});

const TX = { transaction: true };

const format = (value: unknown): string => {
  if (value === TX) return 'tx';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
};

const createMocks = (world: World) => {
  const record = (name: string, ...parts: unknown[]) => {
    world.calls.push(`${name}(${parts.map(format).join(', ')})`);
  };
  const copy = <T>(value: T): T => structuredClone(value);
  const findPin = (id: string) => world.pins.find((row) => row.id === id);
  const findProject = (id: string) => world.projects.find((row) => row.id === id);
  const matchesStatus = (row: PinRow, filter?: string) =>
    filter === 'open'
      ? row.status !== PinStatus.VERIFIED
      : filter === 'resolved'
        ? row.status === PinStatus.VERIFIED
        : true;
  const isHuman = (row: CommentRow) => row.kind === 'comment' && row.authorName !== AGENT;
  const latest = (dates: Date[]) =>
    dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null;
  const inScope = (row: ProjectRow, scopeWhere: { OR?: { ownerId?: string }[] }) => {
    const userId = scopeWhere.OR?.[0]?.ownerId;
    return !userId || row.ownerId === userId || !!world.roles[`${row.id}:${userId}`];
  };
  const billingFor = (entityType: BillingEntityType, entityId: string): BillingContext =>
    ({
      entityType,
      entityId,
      tier: world.plan.tier,
      plan: { maxConcurrentWatch: world.plan.maxConcurrentWatch },
      status: SubscriptionStatus.ACTIVE,
      seats: 1,
    }) as unknown as BillingContext;
  const createVersion = (data: {
    projectId: string;
    name?: string;
    htmlUrl: string;
    cssUrl?: string | null;
    scssUrl?: string | null;
    cssLang?: string | null;
    autoApprove?: { reviewedById: string | null };
  }): VersionRow => {
    const siblings = world.versions.filter((row) => row.projectId === data.projectId);
    const n = Math.max(0, ...siblings.map((row) => row.n)) + 1;
    const created: VersionRow = {
      id: `version-${n}`,
      projectId: data.projectId,
      n,
      name: data.name ?? null,
      status: data.autoApprove ? 'APPROVED' : 'DRAFT',
      htmlUrl: data.htmlUrl,
      cssUrl: data.cssUrl ?? null,
      scssUrl: data.scssUrl ?? null,
      cssLang: data.cssLang ?? null,
      createdAt: new Date(),
    };
    world.versions.push(created);
    const owner = findProject(data.projectId);
    if (data.autoApprove && owner) owner.prototypeUrl = data.htmlUrl;
    return copy(created);
  };

  const prisma = {
    project: {
      findMany: (args: unknown) => {
        record('prisma.project.findMany', args);
        return Promise.resolve(
          copy([...world.projects].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())),
        );
      },
      findUnique: (args: { where: { id: string } }) => {
        record('prisma.project.findUnique', args);
        return Promise.resolve(copy(findProject(args.where.id) ?? null));
      },
      findFirst: (args: {
        where: {
          AND: [{ OR?: { ownerId?: string }[] }, { id?: string; slug?: string; name?: { equals: string } }];
        };
      }) => {
        record('prisma.project.findFirst', args);
        const [scopeWhere, match] = args.where.AND;
        const found = world.projects.find(
          (row) =>
            inScope(row, scopeWhere) &&
            (match.id !== undefined
              ? row.id === match.id
              : match.slug !== undefined
                ? row.slug === match.slug
                : row.name.toLowerCase() === (match.name?.equals ?? '').toLowerCase()),
        );
        return Promise.resolve(copy(found ?? null));
      },
      update: (args: { where: { id: string }; data: Partial<ProjectRow> }) => {
        record('prisma.project.update', {
          where: args.where,
          data: Object.fromEntries(
            Object.entries(args.data).map(([key, value]) => [key, value instanceof Date ? '<date>' : value]),
          ),
        });
        const row = findProject(args.where.id);
        if (row) Object.assign(row, args.data);
        return Promise.resolve(copy(row));
      },
    },
    user: {
      findUnique: (args: { where: { email?: string; id?: string } }) => {
        record('prisma.user.findUnique', args);
        return Promise.resolve(
          copy(world.users.find((row) => row.email === args.where.email || row.id === args.where.id) ?? null),
        );
      },
    },
    $transaction: async <T>(run: (tx: unknown) => Promise<T>, options?: unknown): Promise<T> => {
      record('prisma.$transaction:begin', options);
      try {
        const result = await run(TX);
        record('prisma.$transaction:commit');
        return result;
      } catch (error) {
        record('prisma.$transaction:rollback');
        throw error;
      }
    },
  };

  const projectRepo = {
    findManyForUser: (userId: string) => {
      record('projectRepo.findManyForUser', userId);
      return Promise.resolve(
        copy(
          world.projects
            .filter((row) => row.ownerId === userId || !!world.roles[`${row.id}:${userId}`])
            .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
        ),
      );
    },
  };

  const accessService = {
    resolve: (projectId: string, userId: string) => {
      record('accessService.resolve', projectId, userId);
      const role = world.roles[`${projectId}:${userId}`];
      return Promise.resolve(role ? { projectId, role } : null);
    },
    canEdit: (access: { role: Role }) => access.role === 'OWNER' || access.role === 'EDITOR',
  };

  const realtime = {
    emitCommentCreated: (projectId: string, row: CommentRow) =>
      record('realtime.emitCommentCreated', projectId, { id: row.id, kind: row.kind, text: row.text }),
    emitPinStatus: (projectId: string, row: PinRow) =>
      record('realtime.emitPinStatus', projectId, {
        id: row.id,
        status: row.status,
        aiStatus: row.aiStatus,
        aiStatusNote: row.aiStatusNote,
        intentTags: row.intentTags,
      }),
    emitPrototypeUpdated: (projectId: string) => record('realtime.emitPrototypeUpdated', projectId),
    emitAgentSeen: (projectId: string) => {
      world.background.push(`realtime.emitAgentSeen(${projectId})`);
    },
  };

  const notificationService = {
    dispatchAiResult: (row: PinRow, recipientId: string | null, ok: boolean) =>
      record('notificationService.dispatchAiResult', row.id, recipientId, ok),
  };

  const pinRepo = {
    findManyByProjectSlim: (
      projectId: string,
      options: { statusFilter?: string; skip?: number; take?: number } = {},
      tx?: unknown,
    ) => {
      record('pinRepo.findManyByProjectSlim', projectId, options, ...(tx ? [tx] : []));
      const rows = world.pins.filter(
        (row) => row.projectId === projectId && matchesStatus(row, options.statusFilter),
      );
      const start = options.skip ?? 0;
      return Promise.resolve(
        copy(rows.slice(start, options.take === undefined ? undefined : start + options.take)),
      );
    },
    countByProject: (projectId: string, statusFilter?: string) => {
      record('pinRepo.countByProject', projectId, statusFilter);
      return Promise.resolve(
        world.pins.filter((row) => row.projectId === projectId && matchesStatus(row, statusFilter)).length,
      );
    },
    findById: (id: string) => {
      record('pinRepo.findById', id);
      return Promise.resolve(copy(findPin(id) ?? null));
    },
    findManyByIds: (ids: string[], tx?: unknown) => {
      record('pinRepo.findManyByIds', ids, ...(tx ? [tx] : []));
      return Promise.resolve(copy(world.pins.filter((row) => ids.includes(row.id))));
    },
    createComment: (
      data: {
        pinId: string;
        text: string;
        authorName?: string | null;
        kind?: string;
        versionLabel?: string | null;
      },
      tx?: unknown,
    ) => {
      record('pinRepo.createComment', data, ...(tx ? [tx] : []));
      world.sequence += 1;
      const created = comment({
        id: `comment-${world.sequence}`,
        pinId: data.pinId,
        text: data.text,
        authorName: data.authorName ?? null,
        kind: data.kind ?? 'comment',
        versionLabel: data.versionLabel ?? null,
        createdAt: new Date(),
      });
      findPin(data.pinId)?.comments.push(created);
      return Promise.resolve(copy(created));
    },
    markApplied: (id: string, tx?: unknown) => {
      record('pinRepo.markApplied', id, ...(tx ? [tx] : []));
      const row = findPin(id);
      if (row) {
        Object.assign(row, {
          status: PinStatus.APPLIED,
          aiStatus: AiStatus.APPLIED,
          aiStatusNote: null,
          aiStatusAt: new Date(),
          updatedAt: new Date(),
        });
      }
      return Promise.resolve({ id });
    },
    setAiStatus: (id: string, aiStatus: AiStatus, note?: string | null, tx?: unknown) => {
      record('pinRepo.setAiStatus', id, aiStatus, note ?? null, ...(tx ? [tx] : []));
      const row = findPin(id);
      if (row) {
        Object.assign(row, {
          aiStatus,
          aiStatusNote: note ?? null,
          aiStatusAt: new Date(),
          updatedAt: new Date(),
        });
      }
      return Promise.resolve(copy(row));
    },
    setIntentTags: (id: string, tags: string[]) => {
      record('pinRepo.setIntentTags', id, tags);
      const row = findPin(id);
      if (row) Object.assign(row, { intentTags: tags, updatedAt: new Date() });
      return Promise.resolve(copy(row));
    },
    touchWorkingPickup: (ids: string[]) => {
      record('pinRepo.touchWorkingPickup', ids);
      if (world.touchError) return Promise.reject(new Error('touch failed'));
      return Promise.resolve({ count: ids.length });
    },
    beginAiAttempt: (id: string, maxAttempts: number, exhaustedNote: string) => {
      record('pinRepo.beginAiAttempt', id, maxAttempts, exhaustedNote);
      if (world.failingAttempts.has(id)) return Promise.reject(new Error('attempt failed'));
      const row = findPin(id);
      if (!row) return Promise.resolve({ pin: null, exhausted: false, claimed: false });
      if (world.raceWinners.has(id)) row.aiStatus = AiStatus.WORKING;
      const claimable = row.aiStatus === null || row.aiStatus === AiStatus.QUEUED;
      if (row.aiAttempts < maxAttempts && claimable) {
        Object.assign(row, {
          aiAttempts: row.aiAttempts + 1,
          aiStatus: AiStatus.WORKING,
          aiStatusAt: new Date(),
          updatedAt: new Date(),
        });
        return Promise.resolve({ pin: copy(row), exhausted: false, claimed: true });
      }
      if (row.aiAttempts < maxAttempts || row.aiStatus === AiStatus.WORKING) {
        return Promise.resolve({ pin: copy(row), exhausted: false, claimed: false });
      }
      Object.assign(row, {
        aiStatus: AiStatus.FAILED,
        aiStatusNote: exhaustedNote,
        aiStatusAt: new Date(),
        updatedAt: new Date(),
      });
      return Promise.resolve({ pin: copy(row), exhausted: true, claimed: false });
    },
    findWatchAggregate: (projectId: string) => {
      record('pinRepo.findWatchAggregate', projectId);
      const rows = world.pins.filter((row) => row.projectId === projectId);
      return Promise.resolve({
        latestPinCreatedAt: latest(rows.map((row) => row.createdAt)),
        latestPinUpdatedAt: latest(rows.map((row) => row.updatedAt)),
        latestHumanCommentAt: latest(
          rows.flatMap((row) => row.comments.filter(isHuman).map((item) => item.createdAt)),
        ),
        queuedCount: rows.filter((row) => row.aiStatus === AiStatus.QUEUED).length,
      });
    },
    findWatchActivity: (projectId: string) => {
      record('pinRepo.findWatchActivity', projectId);
      return Promise.resolve(
        world.pins
          .filter((row) => row.projectId === projectId)
          .map((row) => ({
            id: row.id,
            createdAt: row.createdAt,
            autoFix: row.autoFix,
            aiStatus: row.aiStatus,
            comments: row.comments.filter(isHuman).map((item) => ({ createdAt: item.createdAt })),
          })),
      );
    },
  };

  const versionRepo = {
    findManyByProject: (projectId: string) => {
      record('versionRepo.findManyByProject', projectId);
      return Promise.resolve(
        copy(world.versions.filter((row) => row.projectId === projectId).sort((a, b) => b.n - a.n)),
      );
    },
    findById: (id: string) => {
      record('versionRepo.findById', id);
      return Promise.resolve(copy(world.versions.find((row) => row.id === id) ?? null));
    },
    createNextTx: (tx: unknown, data: Parameters<typeof createVersion>[0]) => {
      record('versionRepo.createNextTx', tx, data);
      if (world.versionCollisions > 0) {
        world.versionCollisions -= 1;
        Object.assign(world.html, world.htmlAfterCollision);
        return Promise.reject(
          new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
            code: 'P2002',
            clientVersion: 'test',
          }),
        );
      }
      return Promise.resolve(createVersion(data));
    },
    createNext: (data: Parameters<typeof createVersion>[0]) => {
      record('versionRepo.createNext', data);
      return Promise.resolve(createVersion(data));
    },
  };

  const storage = {
    uploadHtml: (html: string, billing?: BillingContext) => {
      record('storage.uploadHtml', html.length, billing ? billing.entityId : 'no-billing');
      if (world.uploadError) return Promise.reject(world.uploadError);
      world.sequence += 1;
      const url = `https://cdn.test/html/upload-${world.sequence}.html`;
      world.html[url] = html;
      return Promise.resolve(url);
    },
    deleteByPublicUrl: (url: string) => {
      record('storage.deleteByPublicUrl', url);
      delete world.html[url];
      return Promise.resolve();
    },
  };

  const planService = {
    resolveContext: (userId: string, workspaceId?: string | null) => {
      record('planService.resolveContext', userId, workspaceId ?? null);
      return Promise.resolve(
        workspaceId
          ? billingFor(BillingEntityType.WORKSPACE, workspaceId)
          : billingFor(BillingEntityType.USER, userId),
      );
    },
    resolveContextForProject: (projectId: string) => {
      record('planService.resolveContextForProject', projectId);
      const row = findProject(projectId);
      if (row?.workspaceId) return Promise.resolve(billingFor(BillingEntityType.WORKSPACE, row.workspaceId));
      if (row?.ownerId) return Promise.resolve(billingFor(BillingEntityType.USER, row.ownerId));
      return Promise.resolve(null);
    },
    canUseFeature: (_billing: BillingContext, feature: 'canUseAiFix' | 'canWatch') => world.plan[feature],
    checkQuota: (billing: BillingContext, metric: string) => {
      record('planService.checkQuota', billing.entityId, metric);
      return Promise.resolve(world.plan.quota);
    },
    increment: (billing: BillingContext, metric: string, by: number, tx?: unknown) => {
      record('planService.increment', billing.entityId, metric, by, ...(tx ? [tx] : []));
      return Promise.resolve();
    },
  };

  (fetchHtml as jest.Mock).mockImplementation((url: string) => {
    record('fetchHtml', url);
    if (world.fetchError) return Promise.reject(new Error('network down'));
    return Promise.resolve(world.html[url] ?? null);
  });

  return {
    record,
    prisma: prisma as unknown as PrismaService,
    projectRepo: projectRepo as unknown as ProjectRepository,
    accessService: accessService as unknown as AccessService,
    realtime: realtime as unknown as RealtimeGateway,
    notificationService: notificationService as unknown as NotificationService,
    pinRepo: pinRepo as unknown as PinRepository,
    versionRepo: versionRepo as unknown as VersionRepository,
    storage: storage as unknown as StorageService,
    planService: planService as unknown as PlanService,
  };
};

const createChunkRepository = (): McpChunkRepository => {
  const sessions = new Map<
    string,
    { projectId: string; bytes: number; createdAt: Date; contents: string[] }
  >();
  const chunkRepository = {
    createSession: (projectId: string) => {
      const sessionId = randomUUID();
      sessions.set(sessionId, { projectId, bytes: 0, createdAt: new Date(), contents: [] });
      return Promise.resolve(sessionId);
    },
    findSession: (sessionId: string) => {
      const session = sessions.get(sessionId);
      if (!session) return Promise.resolve(null);
      const { contents, ...record } = session;
      return Promise.resolve({ ...record, chunkCount: contents.length });
    },
    appendChunk: (sessionId: string, seq: number, content: string, bytes: number) => {
      const session = sessions.get(sessionId);
      if (session) {
        session.contents[seq] = content;
        session.bytes += bytes;
      }
      return Promise.resolve();
    },
    findChunkContents: (sessionId: string) => Promise.resolve([...(sessions.get(sessionId)?.contents ?? [])]),
    deleteSession: (sessionId: string) => {
      sessions.delete(sessionId);
      return Promise.resolve();
    },
  };
  return chunkRepository as unknown as McpChunkRepository;
};

const createWatchLeases = () => {
  const leases = new Map<string, { entityKey: string; expiresAt: Date }>();
  const countActive = (entityKey: string, now: Date) =>
    [...leases.values()].filter((lease) => lease.entityKey === entityKey && lease.expiresAt > now).length;
  const leaseRepository = {
    countActive: (entityKey: string, now: Date) => Promise.resolve(countActive(entityKey, now)),
    create: (entityKey: string, expiresAt: Date) => {
      const leaseId = randomUUID();
      leases.set(leaseId, { entityKey, expiresAt });
      return Promise.resolve(leaseId);
    },
    deleteById: (leaseId: string) => {
      leases.delete(leaseId);
      return Promise.resolve();
    },
  };
  return {
    activeCount: (entityKey: string) => countActive(entityKey, new Date()),
    repository: leaseRepository as unknown as McpWatchLeaseRepository,
  };
};

interface Step {
  call: string;
  result: string;
  effects: string[];
  background: string[];
}

const OWNER_KEY: ApiKeyContext = {
  keyId: 'key-owner',
  ownerId: 'user-owner',
  scope: ApiKeyScope.OWNER,
  projectId: null,
};
const MASTER_KEY: ApiKeyContext = { ...OWNER_KEY, keyId: 'key-master', scope: ApiKeyScope.MASTER };
const PROJECT_KEY: ApiKeyContext = {
  ...OWNER_KEY,
  keyId: 'key-project',
  scope: ApiKeyScope.PROJECT,
  projectId: 'project-1',
};

const openHarness = async (world: World, ctx: ApiKeyContext, abortSignal?: AbortSignal) => {
  const mocks = createMocks(world);
  const scope = new McpScopeService(
    new McpProjectRepository(mocks.prisma),
    mocks.projectRepo,
    mocks.accessService,
    mocks.realtime,
    new SharedUserRepository(mocks.prisma),
  );
  const source = new McpSourceService(mocks.storage, mocks.versionRepo, mocks.planService);
  const chunkSessions = new ChunkSessionService(createChunkRepository());
  const watchLeases = createWatchLeases();
  const watchSessions = new WatchSessionService(watchLeases.repository);
  const sweepDelays: number[] = [];
  const aiSweepScheduler = {
    scheduleSweep: (delayMs: number) => {
      sweepDelays.push(delayMs);
      return Promise.resolve();
    },
  } as unknown as AiSweepScheduler;
  const apply = new McpApplyService(
    mocks.pinRepo,
    mocks.versionRepo,
    source,
    chunkSessions,
    mocks.prisma,
    mocks.realtime,
    mocks.planService,
    mocks.notificationService,
  );
  const feedback = new McpFeedbackService(
    mocks.pinRepo,
    source,
    mocks.prisma,
    mocks.realtime,
    mocks.planService,
    mocks.notificationService,
    watchSessions,
    aiSweepScheduler,
  );
  const apiKeyService = {
    recordUsage: (_keyId: string, bytes: number) => mocks.record('recordUsage', bytes),
  } as unknown as ApiKeyService;
  const factory = new McpServerFactory(apiKeyService, scope, apply, feedback, source);
  const server = factory.create(ctx, abortSignal ?? new AbortController().signal);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'golden-client', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  const transcript: Step[] = [];
  const sanitize = (text: string) => text.replace(UUID_PATTERN, '<uuid>');
  const settle = async () => {
    for (let turn = 0; turn < 5; turn++) await Promise.resolve();
  };
  const abbreviate = (_key: string, value: unknown) =>
    typeof value === 'string' && value.length > 200
      ? `<${value.length} chars: ${value.slice(0, 40)}…>`
      : value;
  const describeCall = (name: string, args: Record<string, unknown>) =>
    sanitize(`${name}(${JSON.stringify(args, abbreviate)})`);
  const finish = async (name: string, args: Record<string, unknown>, pending: Promise<unknown>) => {
    const raw = (await pending) as { content: { type: string; text: string }[]; isError?: boolean };
    await settle();
    const text = raw.content.map((part) => part.text).join('\n---part---\n');
    const step: Step = {
      call: describeCall(name, args),
      result: sanitize(`${raw.isError ? '[isError] ' : ''}${text}`),
      effects: world.calls.splice(0).map(sanitize),
      background: world.background.splice(0),
    };
    transcript.push(step);
    return text;
  };
  const start = (name: string, args: Record<string, unknown> = {}) => {
    const pending = client.callTool({ name, arguments: args });
    return { done: () => finish(name, args, pending) };
  };
  const step = (name: string, args: Record<string, unknown> = {}) => start(name, args).done();
  const close = () => client.close();
  return { client, transcript, step, start, close, world, watchSessions: watchLeases, sweepDelays };
};

type Harness = Awaited<ReturnType<typeof openHarness>>;

const run = async (
  world: World,
  ctx: ApiKeyContext,
  play: (harness: Harness) => Promise<void>,
  abortSignal?: AbortSignal,
) => {
  const harness = await openHarness(world, ctx, abortSignal);
  try {
    await play(harness);
  } finally {
    await harness.close();
  }
  return harness.transcript;
};

const feedbackPins = (): PinRow[] => [
  pin({
    id: 'pin-clear',
    text: 'Tăng font size lên 18px, màu #333333 cho tiêu đề',
    anchor: {
      selector: 'main > h1#hero-title.title',
      elementText: 'Welcome to the Markloop demo',
      w: 300,
      h: 48,
    },
    snapshotUrl: 'https://cdn.test/shot-clear.png',
    autoFix: true,
    intentTags: ['type', 'color'],
    author: { id: 'user-linh', name: 'Linh Nguyen', avatar: null },
    authorId: 'user-linh',
    authorName: null,
  }),
  pin({
    id: 'pin-queued',
    text: 'to quá\nnhỏ lại đi',
    anchor: { selector: 'main > button.cta', elementText: 'Buy now for a limited time' },
    aiStatus: AiStatus.QUEUED,
    aiStatusNote: 'Lần trước vẫn còn to — thử lại',
    aiRequestedById: 'user-linh',
    createdAt: at('2026-06-14T09:10:00.000Z'),
    comments: [
      comment({
        id: 'c-queued-1',
        pinId: 'pin-queued',
        text: 'vẫn to',
        createdAt: at('2026-06-14T09:20:00.000Z'),
      }),
      comment({
        id: 'c-queued-2',
        pinId: 'pin-queued',
        text: 'Reduced padding to 10px 20px',
        authorName: AGENT,
        kind: 'update',
        versionLabel: 'v2',
        createdAt: at('2026-06-14T09:30:00.000Z'),
      }),
    ],
  }),
  pin({
    id: 'pin-applied',
    text: 'đổi màu nền sang xanh nhạt',
    status: PinStatus.APPLIED,
    aiStatus: AiStatus.APPLIED,
    tag: 'section',
    createdAt: at('2026-06-14T09:40:00.000Z'),
  }),
  pin({
    id: 'pin-verified',
    text: 'bo góc 8px',
    status: PinStatus.VERIFIED,
    createdAt: at('2026-06-14T09:50:00.000Z'),
  }),
  pin({
    id: 'pin-failed',
    text: '',
    aiStatus: AiStatus.FAILED,
    aiStatusNote: 'x'.repeat(250),
    aiAttempts: 3,
    autoFix: true,
    authorName: null,
    createdAt: at('2026-06-14T10:00:00.000Z'),
  }),
  pin({
    id: 'pin-needs-info',
    text: 'sửa lại chỗ này',
    aiStatus: AiStatus.NEEDS_INFO,
    autoFix: true,
    createdAt: at('2026-06-14T10:10:00.000Z'),
    comments: [
      comment({
        id: 'c-question',
        pinId: 'pin-needs-info',
        text: 'Which part do you mean?',
        authorName: AGENT,
        kind: 'question',
        createdAt: at('2026-06-14T10:20:00.000Z'),
      }),
    ],
  }),
  pin({ id: 'pin-foreign', projectId: 'project-2', text: 'thuộc project khác' }),
];

const manyOpenPins = (count: number): PinRow[] =>
  Array.from({ length: count }, (_, index) =>
    pin({
      id: `pin-${String(index + 1).padStart(2, '0')}`,
      text: `Giảm padding của thẻ số ${index + 1} xuống ${8 + index}px`,
      anchor: { selector: `section.cards > div.item-${index}`, elementText: `Item number ${index}` },
      createdAt: at(`2026-06-14T09:${String(index).padStart(2, '0')}:00.000Z`),
      updatedAt: at(`2026-06-14T09:${String(index).padStart(2, '0')}:00.000Z`),
    }),
  );

describe('MCP tools golden output', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('server metadata, tool catalogue and watch prompt', async () => {
    const harness = await openHarness(createWorld(), OWNER_KEY);
    try {
      expect(harness.client.getServerVersion()).toMatchSnapshot('server info');
      expect(harness.client.getInstructions()).toMatchSnapshot('instructions');
      expect(await harness.client.listTools()).toMatchSnapshot('tools');
      expect(await harness.client.listPrompts()).toMatchSnapshot('prompts');
      expect(
        await harness.client.getPrompt({ name: 'watch', arguments: { project: 'demo-shop' } }),
      ).toMatchSnapshot('watch prompt');
    } finally {
      await harness.close();
    }
  });

  it('owner key — whoami, project list and project resolution', async () => {
    const transcript = await run(createWorld({ pins: feedbackPins() }), OWNER_KEY, async ({ step }) => {
      await step('whoami');
      await step('list_projects');
      await step('get_source', { project: 'project-1' });
      await step('score_prompt', { project: 'demo-shop' });
      await step('score_prompt', { project: 'DEMO shop' });
      await step('score_prompt', { project: 'emo' });
      await step('score_prompt', { project: 'd' });
      await step('score_prompt', { project: '   ' });
      await step('score_prompt', { project: 'missing-project' });
      await step('get_source', { project: 'landing-page' });
      await step('score_prompt', { project: 'guest-pool' });
      jest.setSystemTime(new Date(NOW.getTime() + 31_000));
      await step('score_prompt', { project: 'demo-shop' });
    });
    expect(transcript).toMatchSnapshot();
  });

  it('project key and master key — scope rules', async () => {
    const projectKey = await run(createWorld(), PROJECT_KEY, async ({ step }) => {
      await step('whoami');
      await step('list_projects');
      await step('get_source', { project: 'demo' });
      await step('get_source', { project: 'Demo Shop' });
      await step('get_source', { project: 'landing-page' });
      await step('transfer_project_ownership', { project: 'demo-shop', new_owner_email: 'other@test.dev' });
    });
    const unboundKey = await run(createWorld(), { ...PROJECT_KEY, projectId: null }, async ({ step }) => {
      await step('list_projects');
      await step('get_source', { project: 'demo-shop' });
    });
    const masterKey = await run(createWorld(), MASTER_KEY, async ({ step }) => {
      await step('whoami');
      await step('list_projects');
      await step('get_source', { project: 'guest-pool' });
      await step('get_source', { project: 'landing page' });
      await step('get_source', { project: 'pool' });
    });
    const emptyOwner = await run(
      createWorld(),
      { ...OWNER_KEY, ownerId: 'user-nobody' },
      async ({ step }) => {
        await step('list_projects');
        await step('get_source', { project: 'demo-shop' });
      },
    );
    expect({ projectKey, unboundKey, masterKey, emptyOwner }).toMatchSnapshot();
  });

  it('list_feedback — triage view, filters and paging', async () => {
    const transcript = await run(createWorld({ pins: feedbackPins() }), OWNER_KEY, async ({ step }) => {
      await step('list_feedback', { project: 'demo-shop' });
      await step('list_feedback', { project: 'demo-shop', status: 'open', limit: 2, offset: 1 });
      await step('list_feedback', { project: 'demo-shop', status: 'resolved' });
      await step('list_feedback', { project: 'demo-shop', status: 'all', offset: 40 });
      await step('list_feedback', { project: 'missing-project' });
    });
    const autoFixOff = await run(
      createWorld({
        pins: feedbackPins(),
        projects: [project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop', allowAutoFix: false })],
      }),
      OWNER_KEY,
      async ({ step }) => {
        await step('list_feedback', { project: 'demo-shop', limit: 3 });
      },
    );
    expect({ transcript, autoFixOff }).toMatchSnapshot();
  });

  it('pin tools — score, tags and ai status', async () => {
    const transcript = await run(createWorld({ pins: feedbackPins() }), OWNER_KEY, async ({ step }) => {
      await step('score_prompt', { project: 'demo-shop' });
      await step('suggest_tags', { project: 'demo-shop', pin_id: 'pin-clear' });
      await step('suggest_tags', { project: 'demo-shop', pin_id: 'pin-foreign' });
      await step('suggest_tags', { project: 'demo-shop', pin_id: 'pin-missing' });
      await step('set_tags', {
        project: 'demo-shop',
        pin_id: 'pin-clear',
        tags: ['color', 'bogus', 'radius'],
      });
      await step('set_tags', { project: 'demo-shop', pin_id: 'pin-clear', tags: [] });
      await step('set_tags', { project: 'demo-shop', pin_id: 'pin-foreign', tags: ['color'] });
      await step('set_tags', { project: 'landing-page', pin_id: 'pin-foreign', tags: ['color'] });
      await step('set_ai_status', {
        project: 'demo-shop',
        pin_id: 'pin-clear',
        status: 'working',
        note: 'Đang sửa layout…',
      });
      await step('set_ai_status', { project: 'demo-shop', pin_id: 'pin-clear', status: 'finishing' });
      await step('set_ai_status', {
        project: 'demo-shop',
        pin_id: 'pin-queued',
        status: 'failed',
        note: 'bỏ cuộc',
      });
      await step('set_ai_status', { project: 'demo-shop', pin_id: 'pin-clear', status: 'queued' });
      await step('set_ai_status', { project: 'demo-shop', pin_id: 'pin-clear', status: 'applied' });
      await step('set_ai_status', { project: 'demo-shop', pin_id: 'pin-foreign', status: 'working' });
      await step('set_ai_status', { project: 'landing-page', pin_id: 'pin-foreign', status: 'working' });
      await step('score_prompt', { project: 'landing-page' });
    });
    const emptyProject = await run(createWorld(), OWNER_KEY, async ({ step }) => {
      await step('score_prompt', { project: 'demo-shop' });
    });
    expect({ transcript, emptyProject }).toMatchSnapshot();
  });

  it('source reading tools', async () => {
    const transcript = await run(createWorld(), MASTER_KEY, async ({ step }) => {
      await step('get_source', { project: 'demo-shop' });
      await step('get_source_outline', { project: 'demo-shop' });
      await step('get_source_outline', { project: 'demo-shop', depth: 2, top_classes: 3 });
      await step('read_source_range', { project: 'demo-shop' });
      await step('read_source_range', { project: 'demo-shop', offset: 100, length: 180 });
      await step('read_source_range', { project: 'demo-shop', offset: 999999 });
      await step('get_source', { project: 'guest-pool' });
      await step('get_source_outline', { project: 'guest-pool' });
      await step('read_source_range', { project: 'guest-pool' });
      await step('get_source_outline', { project: 'missing-project' });
      await step('read_source_range', { project: 'missing-project' });
    });
    const forbidden = await run(createWorld(), OWNER_KEY, async ({ step }) => {
      await step('get_source_outline', { project: 'landing-page' });
      await step('read_source_range', { project: 'landing-page' });
    });
    expect({ transcript, forbidden }).toMatchSnapshot();
  });

  it('get_prompt — default batches, paging and status filters', async () => {
    const pins = [
      ...manyOpenPins(14),
      pin({ id: 'pin-failed', aiStatus: AiStatus.FAILED, aiAttempts: 3 }),
      pin({ id: 'pin-needs-info', aiStatus: AiStatus.NEEDS_INFO }),
      pin({ id: 'pin-verified', status: PinStatus.VERIFIED, text: 'bo góc 8px' }),
    ];
    pins[1].aiStatus = AiStatus.QUEUED;
    pins[2].aiStatus = AiStatus.QUEUED;
    pins[2].aiAttempts = 3;
    pins[3].aiStatus = AiStatus.QUEUED;
    pins[4].aiStatus = AiStatus.WORKING;
    pins[5].intentTags = ['spacing'];
    const world = createWorld({ pins, raceWinners: new Set(['pin-04']) });
    const transcript = await run(world, OWNER_KEY, async ({ step }) => {
      await step('get_prompt', { project: 'demo-shop' });
      await step('get_prompt', { project: 'demo-shop', offset: 12 });
      await step('get_prompt', { project: 'demo-shop', limit: 2, offset: 5, mode: 'auto' });
      await step('get_prompt', { project: 'demo-shop', status: 'resolved' });
      await step('get_prompt', { project: 'demo-shop', status: 'all', limit: 3, offset: 13 });
      await step('get_prompt', { project: 'demo-shop', offset: 50 });
      await step('get_prompt', { project: 'landing-page' });
      await step('get_prompt', { project: 'missing-project' });
    });
    const noPins = await run(createWorld(), OWNER_KEY, async ({ step }) => {
      await step('get_prompt', { project: 'demo-shop' });
      await step('get_prompt', { project: 'demo-shop', status: 'resolved' });
      await step('get_prompt', { project: 'demo-shop', status: 'all' });
    });
    expect({ transcript, noPins }).toMatchSnapshot();
  });

  it('get_prompt — explicit pin ids, claims and notes', async () => {
    const pins = [
      ...feedbackPins(),
      pin({ id: 'pin-exhausted', aiStatus: AiStatus.QUEUED, aiAttempts: 3, text: 'căn giữa nút mua hàng' }),
      pin({ id: 'pin-raced', text: 'đổi icon giỏ hàng sang màu đen' }),
      pin({ id: 'pin-working', aiStatus: AiStatus.WORKING, aiAttempts: 1, text: 'thêm khoảng cách 12px' }),
      pin({ id: 'pin-broken-attempt', text: 'giảm chiều cao header 8px' }),
    ];
    const world = createWorld({
      pins,
      raceWinners: new Set(['pin-raced']),
      failingAttempts: new Set(['pin-broken-attempt']),
    });
    const transcript = await run(world, OWNER_KEY, async ({ step, world: state }) => {
      await step('get_prompt', {
        project: 'demo-shop',
        pinIds: [
          'pin-clear',
          'pin-queued',
          'pin-failed',
          'pin-needs-info',
          'pin-exhausted',
          'pin-raced',
          'pin-working',
          'pin-broken-attempt',
          'pin-foreign',
          'pin-missing',
        ],
        mode: 'auto',
      });
      await step('get_prompt', { project: 'demo-shop', pinIds: ['pin-failed', 'pin-exhausted'] });
      await step('get_prompt', {
        project: 'demo-shop',
        pinIds: ['pin-applied', ...Array.from({ length: 12 }, (_, index) => `pin-ghost-${index}`)],
      });
      state.touchError = true;
      state.fetchError = true;
      await step('get_prompt', { project: 'demo-shop', pinIds: ['pin-working', 'pin-verified'] });
      state.fetchError = false;
      state.html[LIVE_URL] = null;
      await step('get_prompt', { project: 'demo-shop', pinIds: ['pin-verified'] });
    });
    expect(transcript).toMatchSnapshot();
  });

  it('mark_applied — comments, statuses, emits and drift check', async () => {
    const draftProject = await run(
      createWorld({
        pins: feedbackPins(),
        versions: [version({ id: 'version-1', n: 1 }), version({ id: 'version-2', n: 2 })],
      }),
      OWNER_KEY,
      async ({ step }) => {
        await step('mark_applied', {
          project: 'demo-shop',
          items: [
            {
              pin_id: 'pin-clear',
              summary: 'Đã tăng font-size tiêu đề lên 18px',
              interpretation: '  tăng cỡ chữ\n tiêu đề  ',
            },
            { pin_id: 'pin-queued', summary: 'Giảm padding nút\nxuống 8px 16px' },
            { pin_id: 'pin-verified', summary: 'Bo góc 8px cho thẻ' },
            { pin_id: 'pin-foreign', summary: 'Không thuộc project này' },
            { pin_id: 'pin-applied', summary: 'Đổi nền sang #e6f4ff', interpretation: '   ' },
          ],
        });
        await step('mark_applied', {
          project: 'demo-shop',
          items: [{ pin_id: 'pin-missing', summary: 'Không tồn tại trong DB' }],
        });
        await step('mark_applied', {
          project: 'landing-page',
          items: [{ pin_id: 'pin-foreign', summary: 'Không có quyền sửa' }],
        });
        await step('mark_applied', {
          project: 'missing-project',
          items: [{ pin_id: 'pin-clear', summary: 'Không thấy project' }],
        });
      },
    );
    const autoApprove = await run(
      createWorld({
        pins: [
          ...feedbackPins(),
          pin({ id: 'pin-short-anchor', anchor: { elementText: 'Buy now' } }),
          pin({ id: 'pin-gone-anchor', anchor: { elementText: 'Old headline that was removed' } }),
        ],
        projects: [project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop', autoApprove: true })],
      }),
      OWNER_KEY,
      async ({ step, world: state }) => {
        await step('mark_applied', {
          project: 'demo-shop',
          items: [
            { pin_id: 'pin-clear', summary: 'Đã tăng font-size tiêu đề lên 18px' },
            { pin_id: 'pin-queued', summary: 'Giảm padding nút xuống 8px 16px' },
            { pin_id: 'pin-short-anchor', summary: 'Đổi chữ nút thành Mua ngay' },
            { pin_id: 'pin-gone-anchor', summary: 'Thay tiêu đề cũ bằng tiêu đề mới' },
            { pin_id: 'pin-applied', summary: 'Đổi nền sang #e6f4ff' },
          ],
        });
        state.html[LIVE_URL] = null;
        await step('mark_applied', {
          project: 'demo-shop',
          items: [{ pin_id: 'pin-clear', summary: 'Đã tăng font-size tiêu đề lên 20px' }],
        });
      },
    );
    expect({ draftProject, autoApprove }).toMatchSnapshot();
  });

  it('update_source — publish, guards, plan gate and unexpected errors', async () => {
    const edited = buildHtml('Chào mừng đến với Markloop');
    const draftProject = await run(
      createWorld({ pins: feedbackPins() }),
      OWNER_KEY,
      async ({ step, world: state }) => {
        await step('update_source', { project: 'demo-shop', html: edited });
        await step('update_source', {
          project: 'demo-shop',
          html: edited,
          applied: [
            { pin_id: 'pin-clear', summary: 'Đổi tiêu đề sang tiếng Việt', interpretation: 'dịch tiêu đề' },
            { pin_id: 'pin-verified', summary: 'Bo góc 8px cho thẻ' },
          ],
        });
        await step('update_source', { project: 'demo-shop', html: '<html><body>coming soon</body></html>' });
        await step('update_source', { project: 'demo-shop', html: `${edited}<div>` });
        await step('update_source', {
          project: 'demo-shop',
          html: edited.replace(/<body>[\s\S]*<\/body>/, '<body>   </body>') + ' '.repeat(1500),
        });
        await step('update_source', {
          project: 'demo-shop',
          html: edited.replace('<body>', '').replace('</body>', ''),
        });
        await step('update_source', { project: 'demo-shop', html: buildHtml('Ngắn', 12) });
        await step('update_source', { project: 'demo-shop', html: buildHtml('Ngắn', 12), force: true });
        await step('update_source', { project: 'demo-shop', html: buildHtml('Rất dài', 600) });
        await step('update_source', { project: 'demo-shop', html: buildHtml('Rất dài', 600), force: true });
        state.uploadError = new Error('S3 unavailable');
        await step('update_source', { project: 'demo-shop', html: edited });
        state.uploadError = null;
        state.plan.quota = { ok: false, used: 100, limit: 100 };
        await step('update_source', { project: 'demo-shop', html: edited });
        state.plan.canUseAiFix = false;
        await step('update_source', { project: 'demo-shop', html: edited });
        await step('update_source', { project: 'landing-page', html: edited });
        await step('update_source', { project: 'missing-project', html: edited });
      },
    );
    const bigCurrent = await run(
      createWorld({ html: { [LIVE_URL]: buildHtml('Trang rất dài', 200) } }),
      OWNER_KEY,
      async ({ step }) => {
        await step('update_source', { project: 'demo-shop', html: buildHtml('Trang rất dài', 60) });
        await step('update_source', {
          project: 'demo-shop',
          html: `${buildHtml('Trang rất dài', 60)}${'<p>đệm</p>'.repeat(900)}`,
        });
      },
    );
    const autoApprove = await run(
      createWorld({
        pins: feedbackPins(),
        projects: [project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop', autoApprove: true })],
      }),
      OWNER_KEY,
      async ({ step }) => {
        await step('update_source', {
          project: 'demo-shop',
          html: edited,
          applied: [
            { pin_id: 'pin-clear', summary: 'Đổi tiêu đề sang tiếng Việt' },
            { pin_id: 'pin-queued', summary: 'Giữ nguyên nút mua hàng' },
          ],
        });
        await step('get_source', { project: 'demo-shop' });
      },
    );
    const guestPool = await run(
      createWorld({
        projects: [project({ id: 'project-3', slug: 'guest-pool', name: 'Guest Pool', ownerId: null })],
      }),
      MASTER_KEY,
      async ({ step }) => {
        await step('update_source', { project: 'guest-pool', html: edited });
      },
    );
    expect({ draftProject, bigCurrent, autoApprove, guestPool }).toMatchSnapshot();
  });

  it('patch_source — dry run, publish, mismatches and version collisions', async () => {
    const edits = [
      { find: 'Welcome to the Markloop demo', replace: 'Chào mừng đến với Markloop' },
      { find: '<span class="label">', replace: '<span class="label strong">', count: 30 },
    ];
    const transcript = await run(
      createWorld({ pins: feedbackPins() }),
      OWNER_KEY,
      async ({ step, world: state }) => {
        await step('patch_source', { project: 'demo-shop', edits, dry_run: true });
        await step('patch_source', {
          project: 'demo-shop',
          edits,
          applied: [{ pin_id: 'pin-clear', summary: 'Đổi tiêu đề sang tiếng Việt' }],
        });
        await step('patch_source', {
          project: 'demo-shop',
          edits: [{ find: 'class="card', replace: 'class="tile' }],
        });
        await step('patch_source', {
          project: 'demo-shop',
          edits: [
            { find: 'Welcome', replace: 'Hello' },
            {
              find: 'does-not-exist-anywhere-in-the-document-and-is-longer-than-eighty-characters-for-preview',
              replace: 'x',
            },
          ],
        });
        await step('patch_source', {
          project: 'demo-shop',
          edits: [{ find: '</main>', replace: '<div></main>' }],
        });
        await step('patch_source', {
          project: 'demo-shop',
          edits: [{ find: '<section class="cards">', replace: '<section class="cards"><i></i>' }],
          dry_run: true,
        });
        state.plan.canUseAiFix = false;
        await step('patch_source', { project: 'demo-shop', edits, dry_run: true });
        await step('patch_source', { project: 'demo-shop', edits });
        state.plan.canUseAiFix = true;
        state.html[LIVE_URL] = null;
        await step('patch_source', { project: 'demo-shop', edits });
        await step('patch_source', { project: 'landing-page', edits });
        await step('patch_source', { project: 'missing-project', edits });
      },
    );
    const collisions = await run(
      createWorld({
        pins: feedbackPins(),
        projects: [project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop', autoApprove: true })],
      }),
      OWNER_KEY,
      async ({ step, world: state }) => {
        state.versionCollisions = 2;
        await step('patch_source', {
          project: 'demo-shop',
          edits: [edits[0]],
          applied: [{ pin_id: 'pin-clear', summary: 'Đổi tiêu đề sang tiếng Việt' }],
        });
        state.versionCollisions = 1;
        state.htmlAfterCollision = { [state.projects[0].prototypeUrl]: buildHtml('Someone else published') };
        await step('patch_source', {
          project: 'demo-shop',
          edits: [{ find: 'Chào mừng đến với Markloop', replace: 'Xin chào' }],
        });
        state.htmlAfterCollision = {};
        state.versionCollisions = 5;
        await step('patch_source', {
          project: 'demo-shop',
          edits: [{ find: 'Someone else published', replace: 'Xin chào' }],
        });
      },
    );
    const draftCollision = await run(createWorld(), OWNER_KEY, async ({ step, world: state }) => {
      state.versionCollisions = 1;
      await step('patch_source', { project: 'demo-shop', edits: [edits[0]] });
    });
    expect({ transcript, collisions, draftCollision }).toMatchSnapshot();
  });

  it('publish_chunked — session flow, limits, expiry and commit', async () => {
    const edited = buildHtml('Bản chunked');
    const half = Math.floor(edited.length / 2);
    const sessionId = (text: string) => UUID_PATTERN.exec(text)?.[0] ?? '';
    const transcript = await run(
      createWorld({ pins: feedbackPins() }),
      OWNER_KEY,
      async ({ step, world: state }) => {
        UUID_PATTERN.lastIndex = 0;
        const first = sessionId(await step('publish_chunked', { project: 'demo-shop', action: 'start' }));
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'append',
          session_id: first,
          chunk: edited.slice(0, half),
        });
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'append',
          session_id: first,
          chunk: edited.slice(half),
        });
        await step('publish_chunked', { project: 'demo-shop', action: 'append', session_id: first });
        await step('publish_chunked', { project: 'demo-shop', action: 'append', chunk: 'x' });
        await step('publish_chunked', { project: 'demo-shop', action: 'commit' });
        await step('publish_chunked', { project: 'demo-shop', action: 'cancel' });
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'append',
          session_id: first,
          chunk: 'đ'.repeat(20000),
        });
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'append',
          session_id: 'unknown-session',
          chunk: 'x',
        });
        await step('publish_chunked', { project: 'landing-page', action: 'start' });
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'commit',
          session_id: first,
          applied: [{ pin_id: 'pin-clear', summary: 'Đổi tiêu đề thành Bản chunked' }],
        });
        await step('publish_chunked', { project: 'demo-shop', action: 'commit', session_id: first });

        UUID_PATTERN.lastIndex = 0;
        const second = sessionId(await step('publish_chunked', { project: 'demo-shop', action: 'start' }));
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'append',
          session_id: second,
          chunk: '<html>',
        });
        await step('publish_chunked', { project: 'demo-shop', action: 'commit', session_id: second });
        await step('publish_chunked', { project: 'demo-shop', action: 'cancel', session_id: second });
        await step('publish_chunked', { project: 'demo-shop', action: 'cancel', session_id: second });

        UUID_PATTERN.lastIndex = 0;
        const third = sessionId(await step('publish_chunked', { project: 'demo-shop', action: 'start' }));
        await jest.advanceTimersByTimeAsync(9 * 60 * 1000);
        await step('publish_chunked', {
          project: 'demo-shop',
          action: 'append',
          session_id: third,
          chunk: edited,
        });
        state.plan.quota = { ok: false, used: 100, limit: 100 };
        await step('publish_chunked', { project: 'demo-shop', action: 'commit', session_id: third });
        await step('publish_chunked', { project: 'demo-shop', action: 'start' });
        state.plan.quota = { ok: true, used: 3, limit: 100 };
        await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
        await step('publish_chunked', { project: 'demo-shop', action: 'commit', session_id: third });
      },
    );
    const crossProject = await run(createWorld(), MASTER_KEY, async ({ step }) => {
      UUID_PATTERN.lastIndex = 0;
      const session = sessionId(await step('publish_chunked', { project: 'demo-shop', action: 'start' }));
      await step('publish_chunked', {
        project: 'landing-page',
        action: 'append',
        session_id: session,
        chunk: 'x',
      });
      for (let index = 0; index < 153; index++) {
        const pending = await openChunk(step, session, index);
        if (pending.includes('Tổng vượt')) break;
      }
    });
    expect({
      transcript,
      crossProject: crossProject.slice(0, 3).concat(crossProject.slice(-2)),
    }).toMatchSnapshot();
  });

  it('revert_source — listing, restore and guards', async () => {
    const versions = [
      version({
        id: 'version-1',
        n: 1,
        name: null,
        htmlUrl: 'https://cdn.test/html/v1.html',
        status: 'APPROVED',
      }),
      version({
        id: 'version-2',
        n: 2,
        name: 'AI patch (2 edits)',
        htmlUrl: 'https://cdn.test/html/v2.html',
        cssUrl: 'https://cdn.test/css/v2.css',
        scssUrl: 'https://cdn.test/scss/v2.scss',
        cssLang: 'scss',
        status: 'DRAFT',
        createdAt: at('2026-06-13T10:15:30.000Z'),
      }),
      version({ id: 'version-3', n: 3, htmlUrl: null }),
      version({ id: 'version-4', n: 4, htmlUrl: 'https://cdn.test/html/missing.html' }),
      version({ id: 'version-other', n: 1, projectId: 'project-2' }),
    ];
    const html = {
      [LIVE_URL]: LIVE_HTML,
      'https://cdn.test/html/v1.html': buildHtml('Version one'),
      'https://cdn.test/html/v2.html': buildHtml('Version two'),
    };
    const transcript = await run(
      createWorld({ versions, html }),
      OWNER_KEY,
      async ({ step, world: state }) => {
        await step('revert_source', { project: 'demo-shop' });
        await step('revert_source', { project: 'demo-shop', version_id: 'version-2' });
        await step('revert_source', { project: 'demo-shop', version_id: 'version-3' });
        await step('revert_source', { project: 'demo-shop', version_id: 'version-4' });
        await step('revert_source', { project: 'demo-shop', version_id: 'version-other' });
        await step('revert_source', { project: 'demo-shop', version_id: 'version-missing' });
        state.uploadError = new Error('S3 unavailable');
        await step('revert_source', { project: 'demo-shop', version_id: 'version-1' });
        state.uploadError = null;
        state.plan.canUseAiFix = false;
        await step('revert_source', { project: 'demo-shop', version_id: 'version-1' });
        await step('revert_source', { project: 'landing-page' });
        await step('revert_source', { project: 'missing-project' });
      },
    );
    const autoApprove = await run(
      createWorld({
        versions,
        html,
        projects: [project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop', autoApprove: true })],
      }),
      OWNER_KEY,
      async ({ step }) => {
        await step('revert_source', { project: 'demo-shop', version_id: 'version-1' });
      },
    );
    const noVersions = await run(createWorld(), OWNER_KEY, async ({ step }) => {
      await step('revert_source', { project: 'demo-shop' });
    });
    const manyVersions = await run(
      createWorld({
        versions: Array.from({ length: 32 }, (_, index) =>
          version({ id: `version-${index + 1}`, n: index + 1 }),
        ),
      }),
      OWNER_KEY,
      async ({ step }) => {
        await step('revert_source', { project: 'demo-shop' });
      },
    );
    expect({ transcript, autoApprove, noVersions, manyVersions }).toMatchSnapshot();
  });

  it('transfer_project_ownership — owner rule and lookups', async () => {
    const owner = await run(createWorld(), OWNER_KEY, async ({ step }) => {
      await step('transfer_project_ownership', {
        project: 'landing-page',
        new_owner_email: 'owner@test.dev',
      });
      await step('transfer_project_ownership', { project: 'demo-shop', new_owner_email: 'nobody@test.dev' });
      await step('transfer_project_ownership', { project: 'demo-shop', new_owner_email: 'other@test.dev' });
      await step('transfer_project_ownership', { project: 'demo-shop', new_owner_email: 'owner@test.dev' });
      await step('transfer_project_ownership', {
        project: 'missing-project',
        new_owner_email: 'other@test.dev',
      });
    });
    const master = await run(createWorld(), MASTER_KEY, async ({ step }) => {
      await step('transfer_project_ownership', {
        project: 'landing-page',
        new_owner_email: 'owner@test.dev',
      });
    });
    expect({ owner, master }).toMatchSnapshot();
  });

  it('ask_clarification — guards and parking', async () => {
    const pins = [
      ...feedbackPins(),
      pin({
        id: 'pin-picked-up',
        aiStatus: AiStatus.WORKING,
        aiStatusAt: at('2026-06-14T11:00:00.000Z'),
        comments: [
          comment({ id: 'c-before', pinId: 'pin-picked-up', createdAt: at('2026-06-14T10:30:00.000Z') }),
          comment({
            id: 'c-agent-after',
            pinId: 'pin-picked-up',
            authorName: AGENT,
            createdAt: at('2026-06-14T11:10:00.000Z'),
          }),
          comment({
            id: 'c-update-after',
            pinId: 'pin-picked-up',
            kind: 'update',
            createdAt: at('2026-06-14T11:20:00.000Z'),
          }),
        ],
      }),
      pin({
        id: 'pin-answered-meanwhile',
        aiStatus: AiStatus.WORKING,
        aiStatusAt: at('2026-06-14T11:00:00.000Z'),
        comments: [
          comment({
            id: 'c-after',
            pinId: 'pin-answered-meanwhile',
            createdAt: at('2026-06-14T11:30:00.000Z'),
          }),
        ],
      }),
      pin({ id: 'pin-parked-no-question', aiStatus: AiStatus.NEEDS_INFO }),
    ];
    const transcript = await run(createWorld({ pins }), OWNER_KEY, async ({ step }) => {
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-clear',
        question: 'Bạn muốn màu nào cho tiêu đề?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-clear',
        question: 'Hỏi lại lần nữa?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-needs-info',
        question: 'Ý bạn là phần nào?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-parked-no-question',
        question: 'Ý bạn là phần nào?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-applied',
        question: 'Đã áp dụng rồi?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-verified',
        question: 'Đã duyệt rồi?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-answered-meanwhile',
        question: 'Đã có trả lời chưa?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-picked-up',
        question: 'Chỉ agent trả lời sau khi nhận?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-foreign',
        question: 'Pin của project khác?',
      });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-missing',
        question: 'Pin không tồn tại?',
      });
      await step('ask_clarification', {
        project: 'landing-page',
        pin_id: 'pin-foreign',
        question: 'Không có quyền sửa?',
      });
      await step('ask_clarification', {
        project: 'missing-project',
        pin_id: 'pin-clear',
        question: 'Không thấy project?',
      });
    });
    expect(transcript).toMatchSnapshot();
  });

  it('watch_feedback — plan gate, seat limit, polling cadence and timeout', async () => {
    const transcript = await run(
      createWorld({ pins: [pin({ id: 'pin-idle', autoFix: true })] }),
      OWNER_KEY,
      async ({ step, start, world: state, watchSessions }) => {
        const first = start('watch_feedback', { project: 'demo-shop', max_wait: 5 });
        await jest.advanceTimersByTimeAsync(0);
        expect(watchSessions.activeCount('USER:user-owner')).toBe(1);
        await step('watch_feedback', { project: 'demo-shop' });
        await jest.advanceTimersByTimeAsync(6000);
        await first.done();
        expect(watchSessions.activeCount('USER:user-owner')).toBe(0);

        const second = start('watch_feedback', { project: 'demo-shop', since: 'not-a-date' });
        await jest.advanceTimersByTimeAsync(46_000);
        await second.done();

        const third = start('watch_feedback', {
          project: 'demo-shop',
          since: '2026-06-15T12:30:00.000Z',
          max_wait: 1,
        });
        await jest.advanceTimersByTimeAsync(2000);
        await third.done();

        state.plan.canWatch = false;
        await step('watch_feedback', { project: 'demo-shop' });
        await step('watch_feedback', { project: 'missing-project' });
        expect(watchSessions.activeCount('USER:user-owner')).toBe(0);
      },
    );
    const unlimited = await run(
      createWorld({
        plan: {
          tier: PlanTier.MAX,
          canUseAiFix: true,
          canWatch: true,
          quota: { ok: true, used: 0, limit: null },
          maxConcurrentWatch: null,
        },
      }),
      OWNER_KEY,
      async ({ start, watchSessions }) => {
        const first = start('watch_feedback', { project: 'demo-shop', max_wait: 1 });
        const second = start('watch_feedback', { project: 'demo-shop', max_wait: 1 });
        await jest.advanceTimersByTimeAsync(0);
        expect(watchSessions.activeCount('USER:user-owner')).toBe(2);
        await jest.advanceTimersByTimeAsync(2000);
        await first.done();
        await second.done();
        expect(watchSessions.activeCount('USER:user-owner')).toBe(0);
      },
    );
    const guestPool = await run(
      createWorld({
        projects: [project({ id: 'project-3', slug: 'guest-pool', name: 'Guest Pool', ownerId: null })],
      }),
      MASTER_KEY,
      async ({ start }) => {
        const pending = start('watch_feedback', { project: 'guest-pool', max_wait: 1 });
        await jest.advanceTimersByTimeAsync(2000);
        await pending.done();
      },
    );
    const workspace = await run(createWorld(), MASTER_KEY, async ({ start, watchSessions }) => {
      const pending = start('watch_feedback', { project: 'landing-page', max_wait: 1 });
      await jest.advanceTimersByTimeAsync(0);
      expect(watchSessions.activeCount('WORKSPACE:workspace-1')).toBe(1);
      await jest.advanceTimersByTimeAsync(2000);
      await pending.done();
    });
    expect({ transcript, unlimited, guestPool, workspace }).toMatchSnapshot();
  });

  it('watch_feedback — new feedback, claims, dedupe and cursor', async () => {
    const watchPins = (): PinRow[] => [
      pin({
        id: 'pin-old-opted-in',
        autoFix: true,
        createdAt: at('2026-06-15T10:00:00.000Z'),
        updatedAt: at('2026-06-15T10:00:00.000Z'),
      }),
      pin({
        id: 'pin-new-opted-in',
        autoFix: true,
        text: 'đổi màu nút\nsang đỏ',
        anchor: { selector: 'button.cta' },
        createdAt: at('2026-06-15T11:30:00.000Z'),
        updatedAt: at('2026-06-15T11:30:00.000Z'),
      }),
      pin({
        id: 'pin-new-not-opted-in',
        createdAt: at('2026-06-15T11:31:00.000Z'),
        updatedAt: at('2026-06-15T11:31:00.000Z'),
      }),
      pin({
        id: 'pin-replied',
        autoFix: true,
        status: PinStatus.APPLIED,
        tag: 'header',
        authorName: null,
        text: '',
        createdAt: at('2026-06-15T09:00:00.000Z'),
        updatedAt: at('2026-06-15T11:40:00.000Z'),
        comments: [
          comment({
            id: 'c-agent',
            pinId: 'pin-replied',
            authorName: AGENT,
            kind: 'update',
            createdAt: at('2026-06-15T09:30:00.000Z'),
          }),
          comment({ id: 'c-human', pinId: 'pin-replied', createdAt: at('2026-06-15T11:40:00.000Z') }),
        ],
      }),
      pin({
        id: 'pin-queued',
        aiStatus: AiStatus.QUEUED,
        aiStatusNote: 'Thử lại với màu đậm hơn',
        createdAt: at('2026-06-15T08:00:00.000Z'),
        updatedAt: at('2026-06-15T08:00:00.000Z'),
      }),
      pin({
        id: 'pin-queued-exhausted',
        aiStatus: AiStatus.QUEUED,
        aiAttempts: 3,
        createdAt: at('2026-06-15T08:01:00.000Z'),
        updatedAt: at('2026-06-15T08:01:00.000Z'),
      }),
      pin({
        id: 'pin-queued-raced',
        aiStatus: AiStatus.QUEUED,
        createdAt: at('2026-06-15T08:02:00.000Z'),
        updatedAt: at('2026-06-15T08:02:00.000Z'),
      }),
      pin({
        id: 'pin-queued-broken',
        aiStatus: AiStatus.QUEUED,
        aiStatusNote: 'Lỗi DB khi nhận',
        createdAt: at('2026-06-15T08:03:00.000Z'),
        updatedAt: at('2026-06-15T08:03:00.000Z'),
      }),
      pin({
        id: 'pin-failed-new',
        autoFix: true,
        aiStatus: AiStatus.FAILED,
        createdAt: at('2026-06-15T11:45:00.000Z'),
        updatedAt: at('2026-06-15T11:45:00.000Z'),
      }),
    ];
    const immediate = await run(
      createWorld({
        pins: watchPins(),
        raceWinners: new Set(['pin-queued-raced']),
        failingAttempts: new Set(['pin-queued-broken']),
      }),
      OWNER_KEY,
      async ({ step, start, watchSessions }) => {
        await step('watch_feedback', { project: 'demo-shop', since: '2026-06-15T11:00:00.000Z' });
        expect(watchSessions.activeCount('USER:user-owner')).toBe(0);
        const next = start('watch_feedback', {
          project: 'demo-shop',
          since: '2026-06-15T11:40:00.000Z',
          max_wait: 5,
        });
        await jest.advanceTimersByTimeAsync(6000);
        await next.done();
      },
    );
    const allDropped = await run(
      createWorld({
        pins: [
          pin({ id: 'pin-queued-exhausted', aiStatus: AiStatus.QUEUED, aiAttempts: 3 }),
          pin({
            id: 'pin-new-not-opted-in',
            createdAt: at('2026-06-15T11:59:00.000Z'),
            updatedAt: at('2026-06-15T11:59:00.000Z'),
          }),
        ],
      }),
      OWNER_KEY,
      async ({ start }) => {
        const pending = start('watch_feedback', {
          project: 'demo-shop',
          since: '2026-06-15T11:00:00.000Z',
          max_wait: 5,
        });
        await jest.advanceTimersByTimeAsync(6000);
        await pending.done();
      },
    );
    const arrivesLater = await run(
      createWorld({ pins: [pin({ id: 'pin-old', autoFix: true })] }),
      OWNER_KEY,
      async ({ start, world: state }) => {
        const pending = start('watch_feedback', { project: 'demo-shop', max_wait: 30 });
        await jest.advanceTimersByTimeAsync(4500);
        state.pins.push(
          pin({
            id: 'pin-arrived',
            autoFix: true,
            text: 'thêm viền 1px',
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        );
        await jest.advanceTimersByTimeAsync(2000);
        await pending.done();
      },
    );
    const autoFixOff = await run(
      createWorld({
        pins: watchPins(),
        projects: [project({ id: 'project-1', slug: 'demo-shop', name: 'Demo Shop', allowAutoFix: false })],
      }),
      OWNER_KEY,
      async ({ step }) => {
        await step('watch_feedback', { project: 'demo-shop', since: '2026-06-15T11:00:00.000Z' });
      },
    );
    expect({ immediate, allDropped, arrivesLater, autoFixOff }).toMatchSnapshot();
  });

  it('watch_feedback — abort before and during the poll', async () => {
    const aborted = new AbortController();
    aborted.abort();
    const alreadyAborted = await run(
      createWorld(),
      OWNER_KEY,
      async ({ step, watchSessions }) => {
        await step('watch_feedback', { project: 'demo-shop' });
        expect(watchSessions.activeCount('USER:user-owner')).toBe(0);
      },
      aborted.signal,
    );
    const controller = new AbortController();
    const abortedMidSleep = await run(
      createWorld(),
      OWNER_KEY,
      async ({ start, watchSessions }) => {
        const pending = start('watch_feedback', { project: 'demo-shop', max_wait: 30 });
        await jest.advanceTimersByTimeAsync(2500);
        expect(watchSessions.activeCount('USER:user-owner')).toBe(1);
        controller.abort();
        await jest.advanceTimersByTimeAsync(0);
        await pending.done();
        expect(watchSessions.activeCount('USER:user-owner')).toBe(0);
        expect(jest.getTimerCount()).toBe(0);
      },
      controller.signal,
    );
    expect({ alreadyAborted, abortedMidSleep }).toMatchSnapshot();
  });

  it('AI sweep — one schedule per tool call that queues, claims or refreshes a pin', async () => {
    const world = createWorld({
      pins: [
        pin({ id: 'pin-status' }),
        pin({ id: 'pin-new' }),
        pin({ id: 'pin-queued', aiStatus: AiStatus.QUEUED }),
        pin({ id: 'pin-working', aiStatus: AiStatus.WORKING, aiAttempts: 1 }),
        pin({ id: 'pin-exhausted', aiStatus: AiStatus.QUEUED, aiAttempts: 3 }),
        pin({ id: 'pin-requeued', aiStatus: AiStatus.QUEUED }),
      ],
    });
    await run(world, OWNER_KEY, async ({ step, start, sweepDelays, world: state }) => {
      const sweepsOf = async (name: string, args: Record<string, unknown>) => {
        await step(name, { project: 'demo-shop', ...args });
        return sweepDelays.splice(0);
      };
      const statusSweeps = (status: string) => sweepsOf('set_ai_status', { pin_id: 'pin-status', status });
      expect(await statusSweeps('queued')).toEqual([AI_QUEUED_SWEEP_DELAY_MS]);
      expect(await statusSweeps('working')).toEqual([AI_WORKING_SWEEP_DELAY_MS]);
      expect(await statusSweeps('finishing')).toEqual([AI_WORKING_SWEEP_DELAY_MS]);
      expect(await statusSweeps('failed')).toEqual([]);
      expect(await statusSweeps('applied')).toEqual([]);

      expect(await sweepsOf('get_prompt', { pinIds: ['pin-new', 'pin-queued'] })).toEqual([
        AI_WORKING_SWEEP_DELAY_MS,
      ]);
      expect(await sweepsOf('get_prompt', { pinIds: ['pin-working'] })).toEqual([AI_WORKING_SWEEP_DELAY_MS]);
      expect(await sweepsOf('get_prompt', { pinIds: ['pin-exhausted'] })).toEqual([]);
      state.touchError = true;
      expect(await sweepsOf('get_prompt', { pinIds: ['pin-working'] })).toEqual([]);
      state.touchError = false;

      expect(await sweepsOf('watch_feedback', {})).toEqual([AI_WORKING_SWEEP_DELAY_MS]);
      const idleWatch = start('watch_feedback', { project: 'demo-shop', max_wait: 1 });
      await jest.advanceTimersByTimeAsync(2000);
      await idleWatch.done();
      expect(sweepDelays).toEqual([]);
    });
    expect(world.pins.find((row) => row.id === 'pin-requeued')?.aiStatus).toBe(AiStatus.WORKING);
  });

  it('input validation messages', async () => {
    const transcript = await run(createWorld({ pins: feedbackPins() }), OWNER_KEY, async ({ step }) => {
      await step('mark_applied', { project: 'demo-shop', items: [] });
      await step('mark_applied', { project: 'demo-shop', items: [{ pin_id: '', summary: 'ok' }] });
      await step('mark_applied', {
        project: 'demo-shop',
        items: [{ pin_id: 'pin-clear', summary: 's'.repeat(301), interpretation: 'i'.repeat(301) }],
      });
      await step('patch_source', { project: 'demo-shop', edits: [] });
      await step('patch_source', { project: 'demo-shop', edits: [{ find: '', replace: 'x' }] });
      await step('patch_source', {
        project: 'demo-shop',
        edits: Array.from({ length: 51 }, () => ({ find: 'a', replace: 'b' })),
      });
      await step('ask_clarification', { project: 'demo-shop', pin_id: 'pin-clear', question: 'Hả?' });
      await step('ask_clarification', {
        project: 'demo-shop',
        pin_id: 'pin-clear',
        question: 'q'.repeat(501),
      });
      await step('list_feedback', { project: 'demo-shop', limit: 101 });
      await step('get_prompt', { project: 'demo-shop', limit: 51 });
      await step('read_source_range', { project: 'demo-shop', length: 32769 });
      await step('watch_feedback', { project: 'demo-shop', max_wait: 51 });
      await step('set_ai_status', { project: 'demo-shop', pin_id: 'pin-clear', status: 'needs_info' });
      await step('set_tags', {
        project: 'demo-shop',
        pin_id: 'pin-clear',
        tags: Array.from({ length: 11 }, () => 'color'),
      });
      await step('transfer_project_ownership', { project: 'demo-shop', new_owner_email: 'not-an-email' });
      await step('unknown_tool', {});
    });
    expect(transcript).toMatchSnapshot();
  });
});

async function openChunk(
  step: (name: string, args?: Record<string, unknown>) => Promise<string>,
  session: string,
  index: number,
): Promise<string> {
  return step('publish_chunked', {
    project: 'demo-shop',
    action: 'append',
    session_id: session,
    chunk: String(index % 10).repeat(32768),
  });
}
