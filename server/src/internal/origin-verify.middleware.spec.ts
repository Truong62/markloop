import type { Request, Response } from 'express';
import { createOriginVerifyMiddleware } from './origin-verify.middleware';

const ORIGIN_VERIFY_SECRET = 'origin-secret';

const makeRequest = (method: string, path: string, originVerifyHeader?: string) =>
  ({
    method,
    path,
    get: (name: string) => (name === 'x-origin-verify' ? originVerifyHeader : undefined),
  }) as unknown as Request;

const makeResponse = () => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  return { response: { status } as unknown as Response, status, json };
};

describe('createOriginVerifyMiddleware', () => {
  const middleware = createOriginVerifyMiddleware(ORIGIN_VERIFY_SECRET);

  it('passes a request carrying the matching header', () => {
    const { response, status } = makeResponse();
    const next = jest.fn();

    middleware(makeRequest('GET', '/projects', ORIGIN_VERIFY_SECRET), response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing header', undefined],
    ['a wrong header of the same length', 'origin-secreT'],
    ['a header of a different length', 'origin'],
  ])('rejects %s with 403', (_label, originVerifyHeader) => {
    const { response, status, json } = makeResponse();
    const next = jest.fn();

    middleware(makeRequest('POST', '/auth/login', originVerifyHeader), response, next);

    expect(next).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith({ statusCode: 403, message: 'Forbidden' });
  });

  it('lets POST /internal/events through without the header', () => {
    const { response, status } = makeResponse();
    const next = jest.fn();

    middleware(makeRequest('POST', '/internal/events'), response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
  });

  it('still requires the header for other methods on /internal/events', () => {
    const { response, status } = makeResponse();
    const next = jest.fn();

    middleware(makeRequest('GET', '/internal/events'), response, next);

    expect(next).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(403);
  });
});
