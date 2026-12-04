import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const LAMBDA_RESERVED_KEYS: ReadonlySet<string> = new Set([
  '_HANDLER',
  '_X_AMZN_TRACE_ID',
  'AWS_DEFAULT_REGION',
  'AWS_REGION',
  'AWS_EXECUTION_ENV',
  'AWS_LAMBDA_FUNCTION_NAME',
  'AWS_LAMBDA_FUNCTION_MEMORY_SIZE',
  'AWS_LAMBDA_FUNCTION_VERSION',
  'AWS_LAMBDA_INITIALIZATION_TYPE',
  'AWS_LAMBDA_LOG_GROUP_NAME',
  'AWS_LAMBDA_LOG_STREAM_NAME',
  'AWS_ACCESS_KEY',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'AWS_LAMBDA_RUNTIME_API',
  'LAMBDA_TASK_ROOT',
  'LAMBDA_RUNTIME_DIR',
  'AWS_LAMBDA_MAX_CONCURRENCY',
  'AWS_LAMBDA_METADATA_API',
  'AWS_LAMBDA_METADATA_TOKEN',
]);

const DOMAIN_KEYS = {
  api: 'API_DOMAINS',
  app: 'APP_DOMAINS',
  admin: 'ADMIN_DOMAINS',
  landing: 'LANDING_DOMAINS',
} as const;

const DATABASE_URL_KEY = 'DATABASE_URL';
const DATABASE_CLUSTER_KEY = 'DB_CLUSTER_RESOURCE_ID';
const UPLOADS_BUCKET_KEY = 'S3_BUCKET';
const ORIGIN_VERIFY_KEY = 'ORIGIN_VERIFY_SECRET';
const CRON_SECRET_KEY = 'CRON_SECRET';
const REALTIME_SECRET_KEY = 'REALTIME_TOKEN_SECRET';
const ALARM_EMAIL_KEY = 'ALARM_EMAIL';

const INFRA_ONLY_KEYS: ReadonlySet<string> = new Set([
  DATABASE_CLUSTER_KEY,
  ALARM_EMAIL_KEY,
  ...Object.values(DOMAIN_KEYS),
]);

export type EnvValues = Readonly<Record<string, string | undefined>>;

type SiteName = keyof typeof DOMAIN_KEYS;

export type DomainNames = Readonly<Record<SiteName, readonly string[]>>;

export interface DeploymentConfig {
  readonly apiEnvironment: Readonly<Record<string, string>>;
  readonly databaseUser: string;
  readonly databaseClusterResourceId: string;
  readonly uploadsBucketName: string;
  readonly originVerifySecret: string;
  readonly cronSecret: string;
  readonly realtimeTokenSecret: string;
  readonly alarmEmail?: string;
  readonly domainNames: DomainNames;
}

const requireValue = (values: EnvValues, key: string): string => {
  const value = values[key]?.trim();
  if (!value) throw new Error(`${key} is required in the env file`);
  return value;
};

const parseList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const readDatabaseUser = (databaseUrl: string): string => {
  const { username, password } = new URL(databaseUrl);
  if (!username) throw new Error(`${DATABASE_URL_KEY} must name the database user`);
  if (password)
    throw new Error(`${DATABASE_URL_KEY} must not contain a password: the function signs in with IAM`);
  return decodeURIComponent(username);
};

const isApiVariable = ([key, value]: [string, string | undefined]): boolean =>
  Boolean(value) && !LAMBDA_RESERVED_KEYS.has(key) && !INFRA_ONLY_KEYS.has(key);

const pickApiEnvironment = (values: EnvValues): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values)
      .filter(isApiVariable)
      .map(([key, value]) => [key, value ?? '']),
  );

const readDomainNames = (values: EnvValues): DomainNames => ({
  api: parseList(values[DOMAIN_KEYS.api]),
  app: parseList(values[DOMAIN_KEYS.app]),
  admin: parseList(values[DOMAIN_KEYS.admin]),
  landing: parseList(values[DOMAIN_KEYS.landing]),
});

export const readEnvFile = (path: string): EnvValues => {
  try {
    return parseEnv(readFileSync(path, 'utf8'));
  } catch (cause) {
    throw new Error(`Cannot read env file ${path}: copy .env.production.example or set ENV_FILE`, { cause });
  }
};

export const buildConfig = (values: EnvValues): DeploymentConfig => ({
  apiEnvironment: pickApiEnvironment(values),
  databaseUser: readDatabaseUser(requireValue(values, DATABASE_URL_KEY)),
  databaseClusterResourceId: requireValue(values, DATABASE_CLUSTER_KEY),
  uploadsBucketName: requireValue(values, UPLOADS_BUCKET_KEY),
  originVerifySecret: requireValue(values, ORIGIN_VERIFY_KEY),
  cronSecret: requireValue(values, CRON_SECRET_KEY),
  realtimeTokenSecret: requireValue(values, REALTIME_SECRET_KEY),
  alarmEmail: values[ALARM_EMAIL_KEY]?.trim() || undefined,
  domainNames: readDomainNames(values),
});

export const listDomainNames = (domainNames: DomainNames): string[] => Object.values(domainNames).flat();
