export const ROLE_NAME = {
  ADMIN: 'admin',
  CLIENT: 'client',
} as const;
export type RoleName = (typeof ROLE_NAME)[keyof typeof ROLE_NAME];
