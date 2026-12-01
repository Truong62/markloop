export interface TokenPayload {
  userId: string;
  deviceId: string;
  roleId: string;
  roleName: string;
}

export interface AccessTokenPayload extends TokenPayload {
  uuid: string;
  iat: number;
  exp: number;
}

export interface RefreshTokenPayloadCreate {
  userId: string;
}

export interface RefreshTokenPayload extends RefreshTokenPayloadCreate {
  uuid: string;
  iat: number;
  exp: number;
}
