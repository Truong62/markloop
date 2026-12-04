import { FeatureRequestStatus, ProjectVisibility, UserStatus } from 'generated/prisma/client';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { MS_PER_DAY } from './admin.constants';

const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// Per-endpoint whitelist: sortBy maps straight into Prisma orderBy, so only enum'd fields are accepted.
const sortSchema = <const T extends readonly [string, ...string[]]>(fields: T) =>
  z.object({
    sortBy: z.enum(fields).optional(),
    sortDir: z.enum(['asc', 'desc']).default('desc'),
  });

export class AdminUserListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    query: z.string().optional(),
    status: z.string().optional(),
    roleId: z.string().optional(),
  }).extend(sortSchema(['createdAt', 'email', 'name', 'status']).shape),
) {}

export class AdminProjectListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    query: z.string().optional(),
    ownerId: z.string().optional(),
    workspaceId: z.string().optional(),
    visibility: z.enum(ProjectVisibility).optional(),
    enabled: z.coerce.boolean().optional(),
  }).extend(sortSchema(['createdAt', 'name']).shape),
) {}

export class AdminUpdateUserDTO extends createZodDto(
  z.object({
    status: z.enum(UserStatus).optional(),
    roleId: z.string().optional(),
  }),
) {}

export class AdminUpdateProjectDTO extends createZodDto(
  z.object({
    enabled: z.boolean().optional(),
    visibility: z.enum(ProjectVisibility).optional(),
  }),
) {}

export class AdminWorkspaceListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    query: z.string().optional(),
    ownerId: z.string().optional(),
  }).extend(sortSchema(['createdAt', 'name']).shape),
) {}

export class AdminTransferWorkspaceOwnershipDTO extends createZodDto(
  z.object({
    newOwnerUserId: z.string().uuid(),
  }),
) {}

export class AdminSubscriptionListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    status: z.string().optional(),
    tier: z.string().optional(),
  }).extend(sortSchema(['createdAt', 'status']).shape),
) {}

export class AdminUpdatePlanDTO extends createZodDto(
  z.object({
    name: z.string().optional(),
    priceMonthly: z.number().int().optional(),
    maxProjects: z.number().int().nullable().optional(),
    maxAiFixesMonthly: z.number().int().nullable().optional(),
    // Stored as BigInt; accept only a non-negative integer string so the service's BigInt() can't throw.
    maxStorageBytes: z
      .string()
      .regex(/^\d+$/, 'maxStorageBytes must be a non-negative integer string')
      .nullable()
      .optional(),
    maxApiKeys: z.number().int().nullable().optional(),
    maxSeats: z.number().int().nullable().optional(),
    maxConcurrentWatch: z.number().int().nullable().optional(),
    versionRetention: z.number().int().nullable().optional(),
    features: z.record(z.string(), z.boolean()).optional(),
  }),
) {}

export class AdminAuditListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    action: z.string().optional(),
    actorId: z.string().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }).extend(sortSchema(['createdAt']).shape),
) {}

const MAX_ANALYTICS_SPAN_DAYS = 400;

export class AdminAnalyticsQueryDTO extends createZodDto(
  z
    .object({
      range: z.enum(['30d', '90d', '12m']).default('30d'),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    })
    .refine((q) => (q.from === undefined) === (q.to === undefined), {
      message: 'from and to must be provided together',
    })
    .refine(
      (q) =>
        !q.from ||
        !q.to ||
        (q.from <= q.to && (q.to.getTime() - q.from.getTime()) / MS_PER_DAY <= MAX_ANALYTICS_SPAN_DAYS),
      { message: `from must be <= to and span at most ${MAX_ANALYTICS_SPAN_DAYS} days` },
    ),
) {}

export class AdminCreateDiscountDTO extends createZodDto(
  z
    .object({
      name: z.string().min(1),
      // Lemon requires discount codes to be uppercase.
      code: z
        .string()
        .min(3)
        .max(50)
        .regex(/^[A-Za-z0-9_-]+$/, 'code must be alphanumeric (dashes/underscores allowed)')
        .transform((v) => v.toUpperCase()),
      amountType: z.enum(['percent', 'fixed']),
      // percent: 1-100. fixed: cents.
      amount: z.number().int().positive(),
      duration: z.enum(['once', 'repeating', 'forever']).default('once'),
      durationInMonths: z.number().int().positive().optional(),
      maxRedemptions: z.number().int().positive().optional(),
      expiresAt: z.coerce.date().optional(),
      // Restrict to specific plan tiers (maps to Lemon variant IDs). Omit = valid store-wide.
      tiers: z.array(z.enum(['PRO', 'MAX'])).optional(),
    })
    .superRefine((data, ctx) => {
      // Lemon caps percentage discounts at 100%; a fixed amount is cents with no upper bound.
      if (data.amountType === 'percent' && data.amount > 100) {
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: 'percent amount must be between 1 and 100',
        });
      }
      // Lemon requires duration_in_months when the discount repeats.
      if (data.duration === 'repeating' && data.durationInMonths === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['durationInMonths'],
          message: 'durationInMonths is required when duration is "repeating"',
        });
      }
    }),
) {}

export class AdminFeaturePromoDTO extends createZodDto(
  z.object({
    lemonDiscountId: z.string().min(1),
    code: z.string().min(1),
    title: z.string().min(1),
    message: z.string().min(1),
    // S3 key (uploaded) or a full external URL; keyToPublicUrl resolves both at read time.
    backgroundImage: z.string().max(2048).optional(),
  }),
) {}

export class AdminActivityListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    userId: z.string().optional(),
    action: z.string().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }).extend(sortSchema(['createdAt']).shape),
) {}

export class AdminFeatureRequestListQueryDTO extends createZodDto(
  PaginationQuerySchema.extend({
    status: z.enum(FeatureRequestStatus).optional(),
    published: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
  }).extend(sortSchema(['createdAt', 'votes', 'status']).shape),
) {}

export class AdminCreateFeatureRequestDTO extends createZodDto(
  z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(5000),
    status: z.enum(FeatureRequestStatus).optional(),
    isPublished: z.boolean().optional(),
  }),
) {}

export class AdminUpdateFeatureRequestDTO extends createZodDto(
  z.object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).max(5000).optional(),
    status: z.enum(FeatureRequestStatus).optional(),
    isPublished: z.boolean().optional(),
  }),
) {}
