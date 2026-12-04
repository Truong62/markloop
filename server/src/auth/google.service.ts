import { Injectable, Logger } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'crypto';
import type { Role, User } from 'generated/prisma/client';
import { UserStatus } from 'generated/prisma/client';
import { google } from 'googleapis';
import envConfig from 'src/shared/config';
import {
  AdminEmailNotAllowedException,
  GoogleEmailUnavailableError,
  InvalidOAuthStateException,
} from './auth.error';
import { isAdminEmail } from './auth.helper';
import { AuthRepository } from './auth.repo';
import { RolesService } from './roles.service';
import { SessionService } from './session.service';

const UNKNOWN_CLIENT = 'Unknown';

type OAuthState = { userAgent: string; ip: string; nonce?: string };

type GoogleProfile = { email: string; name: string; avatar: string | null };

@Injectable()
export class GoogleService {
  private readonly logger = new Logger(GoogleService.name);
  private readonly oAuth2Client: InstanceType<typeof google.auth.OAuth2>;

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly rolesService: RolesService,
    private readonly sessionService: SessionService,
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
    const { userAgent, ip, nonce } = this.parseOAuthState(state);
    this.assertNonceMatches(nonce, expectedNonce);

    const profile = await this.fetchGoogleProfile(code);
    if (isAdminEmail(profile.email)) throw AdminEmailNotAllowedException;

    const user = await this.findOrCreateUser(profile);
    const device = await this.authRepository.createDevice({ userId: user.id, userAgent, ip });

    return this.sessionService.generateTokens({
      userId: user.id,
      deviceId: device.id,
      roleId: user.roleId,
      roleName: user.role.name,
    });
  }

  private parseOAuthState(state?: string): OAuthState {
    const unknownClientState: OAuthState = { userAgent: UNKNOWN_CLIENT, ip: UNKNOWN_CLIENT };
    if (!state) return unknownClientState;

    try {
      const decoded = JSON.parse(Buffer.from(state, 'base64').toString('utf-8')) as Partial<OAuthState>;
      return {
        userAgent: decoded.userAgent ?? UNKNOWN_CLIENT,
        ip: decoded.ip ?? UNKNOWN_CLIENT,
        nonce: decoded.nonce,
      };
    } catch (error) {
      this.logger.warn(`Failed to parse Google state: ${String(error)}`);
      return unknownClientState;
    }
  }

  private assertNonceMatches(nonce: string | undefined, expectedNonce: string | undefined): void {
    if (
      !nonce ||
      !expectedNonce ||
      nonce.length !== expectedNonce.length ||
      !timingSafeEqual(Buffer.from(nonce), Buffer.from(expectedNonce))
    ) {
      throw InvalidOAuthStateException;
    }
  }

  private async fetchGoogleProfile(code: string): Promise<GoogleProfile> {
    const { tokens } = await this.oAuth2Client.getToken(code);
    this.oAuth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ auth: this.oAuth2Client, version: 'v2' });
    const { data } = await oauth2.userinfo.get();
    if (!data?.email) throw GoogleEmailUnavailableError;

    return { email: data.email, name: data.name ?? '', avatar: data.picture ?? null };
  }

  private async findOrCreateUser(profile: GoogleProfile): Promise<User & { role: Role }> {
    const existingUser = await this.authRepository.findUniqueUserIncludeRole({ email: profile.email });
    if (!existingUser) {
      const clientRoleId = await this.rolesService.getClientRoleId();
      return this.authRepository.createUserIncludeRole({ ...profile, roleId: clientRoleId });
    }

    if (existingUser.status === UserStatus.PENDING) {
      await this.authRepository.updateUser({ id: existingUser.id }, { status: UserStatus.ACTIVE });
    }
    return existingUser;
  }
}
