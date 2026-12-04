import { config } from 'dotenv';
import type { StringValue } from 'ms';
import z from 'zod';

config({ path: '.env' });

const durationSchema = z.string().transform((value) => value as StringValue);

const configSchema = z
  .object({
    FRONTEND_URL: z.string(),

    APP_ORIGIN: z.string().default('http://localhost:5173'),
    ADMIN_ORIGIN: z.string().default('http://localhost:5174'),
    ADMIN_EMAIL_DOMAIN: z.string().default('markloop.dev'),

    // Landing page origins allowed by CORS, comma-separated (dev + production).
    // Trailing slashes are stripped — the browser Origin header never has one,
    // so "https://markloop.tech/" would silently never match.
    LANDING_ORIGINS: z
      .string()
      .default('http://localhost:3000,https://markloop.tech')
      .transform((v) =>
        v
          .split(',')
          .map((origin) => origin.trim().replace(/\/$/, ''))
          .filter(Boolean),
      ),

    DATABASE_URL: z.string(),
    PORT: z.string().default('3000'),
    NODE_ENV: z.string().default('development'),

    // Number of trusted reverse-proxy hops in front of the app (e.g. CloudFront → origin = 1). Express uses
    // this to resolve the real client IP from X-Forwarded-For so per-IP throttling/brute-force limits work.
    // Default 0 = don't trust any proxy (correct for local dev; never blanket-true, which lets clients spoof XFF).
    TRUST_PROXY_HOPS: z
      .string()
      .default('0')
      .transform((v) => Number.parseInt(v, 10))
      .pipe(z.number().int().min(0)),

    ACCESS_TOKEN_SECRET: z.string(),
    ACCESS_TOKEN_EXPIRES_IN: durationSchema,
    REFRESH_TOKEN_SECRET: z.string(),
    REFRESH_TOKEN_EXPIRES_IN: durationSchema,

    OTP_EXPIRES_IN: durationSchema,

    COOKIE_DOMAIN: z.string().optional(),
    COOKIE_SECURE: z
      .string()
      .optional()
      .transform((v) => (v === undefined ? process.env.NODE_ENV === 'production' : v === 'true')),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    API_KEY: z.string(),

    GOOGLE_CLIENT_ID: z.string(),
    GOOGLE_CLIENT_SECRET: z.string(),
    GOOGLE_REDIRECT_URI: z.string(),

    RESEND_API_KEY: z.string(),
    RESEND_FROM_EMAIL: z.string(),

    AWS_REGION: z.string(),
    AWS_ACCESS_KEY_ID: z.string().optional(),
    AWS_SECRET_ACCESS_KEY: z.string().optional(),
    S3_BUCKET: z.string(),
    // Endpoint for S3-compatible storage (e.g. local emulator / R2). When set, enables path-style addressing.
    // Leave empty in prod to use real AWS S3 (virtual-hosted-style).
    S3_ENDPOINT: z.string().optional(),
    S3_PUBLIC_URL: z.string().optional(),

    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_PRICE_PRO: z.string().optional(),
    STRIPE_PRICE_MAX: z.string().optional(),

    // Lemon Squeezy (Merchant of Record). Default provider when LEMON_API_KEY is set.
    LEMON_API_KEY: z.string().optional(),
    LEMON_STORE_ID: z.string().optional(),
    LEMON_WEBHOOK_SECRET: z.string().optional(),
    LEMON_VARIANT_PRO: z.string().optional(),
    LEMON_VARIANT_MAX: z.string().optional(),

    DATABASE_IAM_AUTH: z
      .string()
      .optional()
      .transform((value) => value === 'true'),

    ORIGIN_VERIFY_SECRET: z.string().optional(),
    CRON_SECRET: z.string().optional(),
    AI_SWEEP_SCHEDULER_ROLE_ARN: z.string().optional(),
    AI_SWEEP_TARGET_ARN: z.string().optional(),

    REALTIME_TOKEN_SECRET: z.string().optional(),
    APPSYNC_HTTP_DOMAIN: z.string().optional(),
    APPSYNC_REALTIME_DOMAIN: z.string().optional(),
  })
  .superRefine((cfg, ctx) => {
    // These constraints apply only in production (dev allows short secrets / non-secure cookies for convenience).
    if (cfg.NODE_ENV !== 'production') return;
    // COOKIE_SECURE=false in prod → refresh cookie sent over plain HTTP, easily intercepted → fail startup.
    if (cfg.COOKIE_SECURE === false) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must not be false when NODE_ENV=production',
      });
    }
    // The HMAC HS256 signing secret must be long enough to resist signature brute-forcing.
    if (cfg.ACCESS_TOKEN_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['ACCESS_TOKEN_SECRET'],
        message: 'ACCESS_TOKEN_SECRET must be ≥ 32 characters in production',
      });
    }
    if (cfg.REFRESH_TOKEN_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['REFRESH_TOKEN_SECRET'],
        message: 'REFRESH_TOKEN_SECRET must be ≥ 32 characters in production',
      });
    }
  });

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(parsed.error.format());
  process.exit(1);
}

const envConfig = parsed.data;
export default envConfig;
