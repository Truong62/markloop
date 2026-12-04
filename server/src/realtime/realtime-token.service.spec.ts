import { HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ActivityService } from 'src/activity/activity.service';
import { ProjectForbiddenException } from 'src/project/project.error';
import envConfig from 'src/shared/config';
import type { AccessRepository } from 'src/shared/repository/access.repo';
import { AccessService, EffectiveRole, type ProjectAccess } from 'src/shared/service/access.service';
import { RealtimeTokenService } from './realtime-token.service';
import { RealtimeNotConfiguredException } from './realtime.error';

const TOKEN_SECRET = 'realtime-test-secret';
const HTTP_DOMAIN = 'example.appsync-api.ap-southeast-1.amazonaws.com';
const REALTIME_DOMAIN = 'example.appsync-realtime-api.ap-southeast-1.amazonaws.com';
const PROJECT_ID = 'p1';
const USER_ID = 'u1';
const PROJECT_CHANNEL = `/markloop/project/${PROJECT_ID}`;
const PEERS_CHANNEL = `/markloop/peers/${PROJECT_ID}`;
const USER_CHANNEL = `/markloop/user/${USER_ID}`;
const HOUR_SECONDS = 60 * 60;

const ORIGINAL_REALTIME_ENV = {
  REALTIME_TOKEN_SECRET: envConfig.REALTIME_TOKEN_SECRET,
  APPSYNC_HTTP_DOMAIN: envConfig.APPSYNC_HTTP_DOMAIN,
  APPSYNC_REALTIME_DOMAIN: envConfig.APPSYNC_REALTIME_DOMAIN,
};
const CONFIGURED_REALTIME_ENV = {
  REALTIME_TOKEN_SECRET: TOKEN_SECRET,
  APPSYNC_HTTP_DOMAIN: HTTP_DOMAIN,
  APPSYNC_REALTIME_DOMAIN: REALTIME_DOMAIN,
};

interface RealtimeTokenClaims {
  sub: string | null;
  ch: string[];
  pub: string[];
  iat: number;
  exp: number;
}

describe('RealtimeTokenService', () => {
  const jwtService = new JwtService();
  let resolveAccess: jest.Mock<Promise<ProjectAccess | null>, [string, string?]>;
  let logActivity: jest.Mock<Promise<void>, [string, string]>;
  let service: RealtimeTokenService;

  const givenAccess = (visibility: ProjectAccess['visibility'], role: EffectiveRole) =>
    resolveAccess.mockResolvedValue({ projectId: PROJECT_ID, visibility, ownerId: 'owner-1', role });
  const verifyClaims = (token: string) =>
    jwtService.verify<RealtimeTokenClaims>(token, { secret: TOKEN_SECRET, algorithms: ['HS256'] });

  beforeEach(() => {
    Object.assign(envConfig, CONFIGURED_REALTIME_ENV);
    resolveAccess = jest.fn<Promise<ProjectAccess | null>, [string, string?]>();
    logActivity = jest.fn<Promise<void>, [string, string]>().mockResolvedValue(undefined);
    service = new RealtimeTokenService(
      jwtService,
      Object.assign(new AccessService({} as AccessRepository), { resolve: resolveAccess }),
      { log: logActivity } as unknown as ActivityService,
    );
  });

  afterEach(() => {
    Object.assign(envConfig, ORIGINAL_REALTIME_ENV);
  });

  it('lets a guest subscribe to a public project and publish only to its peers channel', async () => {
    givenAccess('PUBLIC', EffectiveRole.NONE);

    const issued = await service.issueToken(undefined, PROJECT_ID);

    const claims = verifyClaims(issued.token);
    expect(claims).toEqual({
      sub: null,
      ch: [PROJECT_CHANNEL, PEERS_CHANNEL],
      pub: [PEERS_CHANNEL],
      iat: expect.any(Number) as number,
      exp: claims.iat + HOUR_SECONDS,
    });
    expect(issued).toEqual({
      token: issued.token,
      httpDomain: HTTP_DOMAIN,
      realtimeDomain: REALTIME_DOMAIN,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    });
    expect(resolveAccess).toHaveBeenCalledWith(PROJECT_ID, undefined);
    expect(logActivity).not.toHaveBeenCalled();
  });

  it('adds the personal channel for a logged-in member of a private project and logs the connect', async () => {
    givenAccess('PRIVATE', EffectiveRole.COMMENTER);

    const issued = await service.issueToken(USER_ID, PROJECT_ID);

    expect(verifyClaims(issued.token)).toMatchObject({
      sub: USER_ID,
      ch: [PROJECT_CHANNEL, PEERS_CHANNEL, USER_CHANNEL],
      pub: [PEERS_CHANNEL],
    });
    expect(resolveAccess).toHaveBeenCalledWith(PROJECT_ID, USER_ID);
    expect(logActivity).toHaveBeenCalledWith(USER_ID, 'realtime.connect');
  });

  it('grants only the personal channel when no project is requested', async () => {
    const issued = await service.issueToken(USER_ID, undefined);

    expect(verifyClaims(issued.token)).toMatchObject({ sub: USER_ID, ch: [USER_CHANNEL], pub: [] });
    expect(resolveAccess).not.toHaveBeenCalled();
    expect(logActivity).toHaveBeenCalledWith(USER_ID, 'realtime.connect');
  });

  it.each([
    ['a guest on a private project', undefined, () => givenAccess('PRIVATE', EffectiveRole.NONE)],
    ['a user without a role on a private project', USER_ID, () => givenAccess('PRIVATE', EffectiveRole.NONE)],
    ['a project that does not exist', USER_ID, () => resolveAccess.mockResolvedValue(null)],
  ])('refuses %s', async (_case, userId, arrange) => {
    arrange();

    await expect(service.issueToken(userId, PROJECT_ID)).rejects.toBe(ProjectForbiddenException);
    expect(logActivity).not.toHaveBeenCalled();
  });

  it.each(Object.keys(CONFIGURED_REALTIME_ENV))('answers 503 when %s is missing', async (key) => {
    Object.assign(envConfig, { [key]: undefined });

    await expect(service.issueToken(USER_ID, PROJECT_ID)).rejects.toBe(RealtimeNotConfiguredException);
    expect(RealtimeNotConfiguredException.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(RealtimeNotConfiguredException.message).toBe('Realtime is not configured');
    expect(resolveAccess).not.toHaveBeenCalled();
    expect(logActivity).not.toHaveBeenCalled();
  });
});
