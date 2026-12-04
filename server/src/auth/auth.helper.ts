import envConfig from 'src/shared/config';
import { USER_SECRET_FIELDS, type UserSecretField } from './auth.model';

export function isAdminEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${envConfig.ADMIN_EMAIL_DOMAIN.toLowerCase()}`);
}

export function omitSecrets<T extends object>(user: T): Omit<T, UserSecretField> {
  const safeEntries = Object.entries(user).filter(([field]) => !Object.hasOwn(USER_SECRET_FIELDS, field));
  return Object.fromEntries(safeEntries) as Omit<T, UserSecretField>;
}
