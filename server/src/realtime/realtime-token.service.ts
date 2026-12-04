import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ActivityService } from 'src/activity/activity.service';
import { ProjectForbiddenException } from 'src/project/project.error';
import { AccessService } from 'src/shared/service/access.service';
import { MS_PER_SECOND, REALTIME_TOKEN_TTL_SECONDS, resolveRealtimeConfig } from './realtime.config';
import type { RealtimeTokenResType } from './realtime.dto';
import { RealtimeNotConfiguredException } from './realtime.error';
import { peersChannel, projectChannel, userChannel } from './realtime.events';

const REALTIME_CONNECT_ACTION = 'realtime.connect';
const PROJECT_ACCESS_ERRORS = { notFound: ProjectForbiddenException, forbidden: ProjectForbiddenException };

@Injectable()
export class RealtimeTokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly accessService: AccessService,
    private readonly activityService: ActivityService,
  ) {}

  async issueToken(userId: string | undefined, projectId: string | undefined): Promise<RealtimeTokenResType> {
    const config = resolveRealtimeConfig();
    if (!config) throw RealtimeNotConfiguredException;

    if (projectId) {
      await this.accessService.resolveOrThrow(
        projectId,
        userId,
        (access) => this.accessService.canView(access),
        PROJECT_ACCESS_ERRORS,
      );
    }

    const issuedAtSeconds = Math.floor(Date.now() / MS_PER_SECOND);
    const expiresAtSeconds = issuedAtSeconds + REALTIME_TOKEN_TTL_SECONDS;
    const token = this.jwtService.sign(
      {
        sub: userId ?? null,
        ch: [
          ...(projectId ? [projectChannel(projectId), peersChannel(projectId)] : []),
          ...(userId ? [userChannel(userId)] : []),
        ],
        pub: projectId ? [peersChannel(projectId)] : [],
        iat: issuedAtSeconds,
        exp: expiresAtSeconds,
      },
      { secret: config.tokenSecret, algorithm: 'HS256' },
    );
    if (userId) await this.activityService.log(userId, REALTIME_CONNECT_ACTION);

    return {
      token,
      httpDomain: config.httpDomain,
      realtimeDomain: config.realtimeDomain,
      expiresAt: new Date(expiresAtSeconds * MS_PER_SECOND).toISOString(),
    };
  }
}
