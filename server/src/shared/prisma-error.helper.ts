const UNIQUE_VIOLATION_CODE = 'P2002';

export const isUniqueViolation = (error: unknown): boolean =>
  !!error &&
  typeof error === 'object' &&
  'code' in error &&
  (error as { code?: string }).code === UNIQUE_VIOLATION_CODE;
