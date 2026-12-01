import { HttpException, HttpStatus } from '@nestjs/common';
import type { PlanTier } from 'src/shared/constants/plan.constants';

export interface QuotaErrorBody {
  code: 'QUOTA_EXCEEDED' | 'FEATURE_LOCKED';
  metric: string;
  limit: number | null;
  used: number;
  requiredTier: PlanTier | null;
  upgradeUrl: string;
}

export class QuotaExceededException extends HttpException {
  constructor(body: Omit<QuotaErrorBody, 'code' | 'upgradeUrl'>) {
    super(
      { code: 'QUOTA_EXCEEDED', upgradeUrl: '/pricing', ...body } satisfies QuotaErrorBody,
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

export class FeatureLockedException extends HttpException {
  constructor(body: Omit<QuotaErrorBody, 'code' | 'upgradeUrl' | 'limit' | 'used'>) {
    super(
      {
        code: 'FEATURE_LOCKED',
        upgradeUrl: '/pricing',
        limit: 0,
        used: 0,
        ...body,
      } satisfies QuotaErrorBody,
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
