import { HttpStatus } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { isSecretMatch } from './secret-match.helper';

export const ORIGIN_VERIFY_HEADER = 'x-origin-verify';
export const INTERNAL_EVENTS_PATH = '/internal/events';
const INTERNAL_EVENTS_METHOD = 'POST';

export function createOriginVerifyMiddleware(originVerifySecret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const isInternalEvent = req.method === INTERNAL_EVENTS_METHOD && req.path === INTERNAL_EVENTS_PATH;
    if (isInternalEvent || isSecretMatch(req.get(ORIGIN_VERIFY_HEADER), originVerifySecret)) {
      next();
      return;
    }

    res.status(HttpStatus.FORBIDDEN).json({ statusCode: HttpStatus.FORBIDDEN, message: 'Forbidden' });
  };
}
