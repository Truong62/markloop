import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';

export const FeatureRequestNotFoundException = new NotFoundException('Feature request not found');

export function featureRequestQuotaException(retryAt: Date | null): HttpException {
  const message = retryAt
    ? `You've reached your plan's feature-request limit. Try again after ${retryAt.toISOString().slice(0, 10)}.`
    : 'Your current plan allows one feature request. Upgrade to submit more.';
  return new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
}
