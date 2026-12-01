import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import type { StringValue } from 'ms';
import { v4 as uuidv4 } from 'uuid';
import envConfig from '../config';
import { UserStatus } from '../constants/auth.constants';
import { SharedUserRepository } from '../repository/sharedUser.repo';
import type {
  AccessTokenPayload,
  RefreshTokenPayload,
  RefreshTokenPayloadCreate,
  TokenPayload,
} from '../types/auth';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly sharedUserRepository: SharedUserRepository,
  ) {}

  signAccessToken(payload: TokenPayload, expiresIn?: StringValue): string {
    return this.jwtService.sign(
      { ...payload, uuid: uuidv4() },
      {
        secret: envConfig.ACCESS_TOKEN_SECRET,
        expiresIn: expiresIn ?? (envConfig.ACCESS_TOKEN_EXPIRES_IN as StringValue),
        algorithm: 'HS256',
      },
    );
  }

  signRefreshToken(payload: RefreshTokenPayloadCreate): string {
    return this.jwtService.sign(
      { ...payload, uuid: uuidv4() },
      {
        secret: envConfig.REFRESH_TOKEN_SECRET,
        expiresIn: envConfig.REFRESH_TOKEN_EXPIRES_IN as StringValue,
        algorithm: 'HS256',
      },
    );
  }

  verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwtService.verifyAsync<AccessTokenPayload>(token, {
      secret: envConfig.ACCESS_TOKEN_SECRET,
      algorithms: ['HS256'],
    });
  }

  // Verify the JWT AND re-check the DB so stateless tokens honour block / password-change / role-change
  // revocation (a stolen or stale token can't outlive its TTL). Throws on any failure; callers that allow
  // guests (optional-auth, socket) catch and fall back to guest. One DB query per call, Bearer routes only.
  async validateAccessToken(token: string): Promise<AccessTokenPayload> {
    const decoded = await this.verifyAccessToken(token);
    const user = await this.sharedUserRepository.findUniqueWithRole({ id: decoded.userId });
    if (!user || user.status !== UserStatus.ACTIVE) throw new Error('user not active');
    if (user.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime()) {
      throw new Error('token issued before password change');
    }
    if (decoded.roleName !== user.role.name) throw new Error('role changed');
    return decoded;
  }

  verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
    return this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
      secret: envConfig.REFRESH_TOKEN_SECRET,
      algorithms: ['HS256'],
    });
  }

  // Store only the refresh token hash (never the raw token) so leaking the refresh_tokens table is not reusable.
  // The token has high entropy (signed JWT), so unsalted sha256 is sufficient; hash lookups still use the index.
  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
