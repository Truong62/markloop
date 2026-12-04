import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { json, raw, urlencoded, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { ZodValidationPipe } from 'nestjs-zod';
import { AppModule } from './app.module';
import { createOriginVerifyMiddleware } from './internal/origin-verify.middleware';
import envConfig from './shared/config';

// Payment webhooks need the raw body to verify signatures (Stripe stripe-signature, Lemon x-signature HMAC).
const RAW_BODY_PATHS = ['/billing/webhook', '/billing/webhook/lemon'];
const BODY_SIZE_LIMIT = '5mb';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  // Trust the configured number of proxy hops (e.g. CloudFront) so req.ip is the real client, not the proxy
  // socket — otherwise per-IP throttling/brute-force limits all share one bucket. 0 = trust none (dev).
  if (envConfig.TRUST_PROXY_HOPS > 0) {
    app.set('trust proxy', envConfig.TRUST_PROXY_HOPS);
  }
  if (envConfig.ORIGIN_VERIFY_SECRET) {
    app.use(createOriginVerifyMiddleware(envConfig.ORIGIN_VERIFY_SECRET));
  }
  // Security headers. Disabled sub-middlewares would break the prototype flow:
  //   - contentSecurityPolicy: /projects/:id/prototype hand-crafts its own per-response CSP (nonce'd scripts);
  //     helmet's blanket CSP would override/conflict with it.
  //   - crossOriginResourcePolicy/-EmbedderPolicy: the prototype HTML + its storage assets are loaded
  //     cross-origin from the frontend; CORP "same-origin" would block them.
  //   - frameguard: the frontend iframes the prototype from a different origin — X-Frame-Options: SAMEORIGIN
  //     would blank it out.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    }),
  );
  const jsonParser = json({ limit: BODY_SIZE_LIMIT });
  const rawParser = raw({ type: 'application/json' });
  for (const path of RAW_BODY_PATHS) app.use(path, rawParser);
  app.use((req: Request, res: Response, next: NextFunction) => {
    // Match on pathname only — req.originalUrl includes the query string, so ?x=1 would skip the raw mount
    // and run the JSON parser, breaking webhook signature verification.
    if (RAW_BODY_PATHS.includes(req.path)) return next();
    return jsonParser(req, res, next);
  });
  app.use(urlencoded({ extended: true, limit: BODY_SIZE_LIMIT }));
  app.use(cookieParser());
  app.enableCors({
    origin: [
      ...new Set([
        envConfig.FRONTEND_URL,
        envConfig.APP_ORIGIN,
        envConfig.ADMIN_ORIGIN,
        ...envConfig.LANDING_ORIGINS,
      ]),
    ],
    credentials: true,
  });
  app.useGlobalPipes(new ZodValidationPipe());
  await app.listen(envConfig.PORT);
}
void bootstrap();
