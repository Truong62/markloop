import z from 'zod';
import { keyToPublicUrl } from '../../storage/object-url';
import { UserStatus } from '../constants/auth.constants';

const OnboardingRoleEnum = z.enum(['product', 'design', 'engineering', 'founder', 'other']);
const OnboardingGoalEnum = z.enum(['team-feedback', 'ai-autofix', 'client-review', 'exploring']);
const OnboardingPrototypeToolEnum = z.enum(['figma-make', 'v0', 'lovable', 'framer', 'vercel', 'other']);

export const OnboardingDataSchema = z
  .object({
    role: OnboardingRoleEnum.optional(),
    // Multi-select variants of role/goal for the new wizard; additive, kept alongside the singular fields.
    roles: z.array(OnboardingRoleEnum).max(5).optional(),
    roleOther: z.string().trim().max(120).optional(),
    teamSize: z.enum(['solo', '2-5', '6-20', '21plus']).optional(),
    goal: OnboardingGoalEnum.optional(),
    goals: z.array(OnboardingGoalEnum).max(4).optional(),
    // "Which prototype tool do you use" wizard step.
    prototypeTools: z.array(OnboardingPrototypeToolEnum).max(6).optional(),
    prototypeToolOther: z.string().trim().max(120).optional(),
    skipped: z.boolean().optional(),
    completed: z.boolean().optional(),
    // Which wizard step this update came from — lets activity logging build a view/drop-off funnel.
    step: z.number().int().min(1).max(5).optional(),
  })
  .strict();

export type OnboardingData = z.infer<typeof OnboardingDataSchema>;

export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1).max(100),
  phoneNumber: z.string().min(9).max(16).nullable(),
  avatar: z
    .string()
    .nullable()
    .transform((v) => keyToPublicUrl(v)),
  status: z.enum(UserStatus),
  totpSecret: z.string().nullable(),
  recoveryCodes: z.array(z.string()),
  roleId: z.string().uuid(),
  password: z.string().min(6).max(100).nullable(),
  passwordChangedAt: z.date().nullable(),
  onboarding: OnboardingDataSchema.nullable(),
  onboardingCompletedAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type User = z.infer<typeof UserSchema>;

export const PublicUserSchema = UserSchema.pick({
  id: true,
  name: true,
  avatar: true,
}).extend({
  email: z.string().email().optional(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;
