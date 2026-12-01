import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'crypto';
import { UserStatus } from 'generated/prisma/client';
import { google } from 'googleapis';
import envConfig from 'src/shared/config';
import { AuthRepository } from './auth.repo';
import { AuthService } from './auth.service';
import { RolesService } from './roles.service';

@Injectable()
export class GoogleService {
  private readonly logger = new Logger(GoogleService.name);
  private readonly oAuth2Client: InstanceType<typeof google.auth.OAuth2>;

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly rolesService: RolesService,
    private readonly authService: AuthService,
  ) {
    this.oAuth2Client = new google.auth.OAuth2(
      envConfig.GOOGLE_CLIENT_ID,
      envConfig.GOOGLE_CLIENT_SECRET,
      envConfig.GOOGLE_REDIRECT_URI,
    );
  }

  getAuthorizationUrl({ userAgent, ip }: { userAgent: string; ip: string }): {
    url: string;
    nonce: string;
  } {
    const scopes = [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
    ];
    const nonce = randomBytes(16).toString('hex');
    const state = Buffer.from(JSON.stringify({ userAgent, ip, nonce })).toString('base64');
    const url = this.oAuth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      include_granted_scopes: true,
      state,
    });
    return { url, nonce };
  }

  async googleCallback({
    code,
    state,
    expectedNonce,
  }: {
    code: string;
    state?: string;
    expectedNonce?: string;
  }): Promise<{ accessToken: string; refreshToken: string }> {
    let userAgent = 'Unknown';
    let ip = 'Unknown';
    let nonce: string | undefined;
    if (state) {
      try {
        const decoded = JSON.parse(Buffer.from(state, 'base64').toString('utf-8')) as {
          userAgent?: string;
          ip?: string;
          nonce?: string;
        };
        userAgent = decoded.userAgent ?? 'Unknown';
        ip = decoded.ip ?? 'Unknown';
        nonce = decoded.nonce;
      } catch (e) {
        this.logger.warn(`Failed to parse Google state: ${String(e)}`);
      }
    }
    if (
      !nonce ||
      !expectedNonce ||
      nonce.length !== expectedNonce.length ||
      !timingSafeEqual(Buffer.from(nonce), Buffer.from(expectedNonce))
    ) {
      throw new UnauthorizedException('Invalid OAuth state');
    }

    const { tokens } = await this.oAuth2Client.getToken(code);
    this.oAuth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ auth: this.oAuth2Client, version: 'v2' });
    const { data } = await oauth2.userinfo.get();
    if (!data?.email) throw new Error('Failed to retrieve email from Google account');
    if (data.email.toLowerCase().endsWith(`@${envConfig.ADMIN_EMAIL_DOMAIN.toLowerCase()}`)) {
      throw new UnauthorizedException('email error');
    }

    let user = await this.authRepository.findUniqueUserIncludeRole({
      email: data.email,
    });

    if (!user) {
      const clientRoleId = await this.rolesService.getClientRoleId();
      user = await this.authRepository.createUserIncludeRole({
        email: data.email,
        name: data.name ?? '',
        avatar: data.picture ?? null,
        roleId: clientRoleId,
      });
    } else if (user.status === UserStatus.PENDING) {
      await this.authRepository.updateUser({ id: user.id }, { status: UserStatus.ACTIVE });
      user.status = UserStatus.ACTIVE;
    }

    const device = await this.authRepository.createDevice({
      userId: user.id,
      userAgent,
      ip,
    });

    return this.authService.generateTokens({
      userId: user.id,
      deviceId: device.id,
      roleId: user.roleId,
      roleName: user.role.name,
    });
  }
}
