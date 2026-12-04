import { Signer, type SignerConfig } from '@aws-sdk/rds-signer';
import type { PoolConfig } from 'pg';

const POOL_LIMITS = { max: 3, idleTimeoutMillis: 1000, connectionTimeoutMillis: 30000 };
const DEFAULT_POSTGRES_PORT = 5432;

export interface DatabaseEnv {
  DATABASE_URL: string;
  DATABASE_IAM_AUTH: boolean;
  AWS_REGION: string;
}

export type AuthTokenSigner = Pick<Signer, 'getAuthToken'>;

const createRdsSigner = (config: SignerConfig): AuthTokenSigner => new Signer(config);

export function buildPoolConfig(
  env: DatabaseEnv,
  createSigner: (config: SignerConfig) => AuthTokenSigner = createRdsSigner,
): PoolConfig {
  if (!env.DATABASE_IAM_AUTH) return { connectionString: env.DATABASE_URL, ...POOL_LIMITS };

  const databaseUrl = new URL(env.DATABASE_URL);
  const host = databaseUrl.hostname;
  const port = Number(databaseUrl.port) || DEFAULT_POSTGRES_PORT;
  const user = decodeURIComponent(databaseUrl.username);
  const signer = createSigner({ hostname: host, port, username: user, region: env.AWS_REGION });

  return {
    host,
    port,
    user,
    database: decodeURIComponent(databaseUrl.pathname.slice(1)),
    ssl: true,
    password: () => signer.getAuthToken(),
    ...POOL_LIMITS,
  };
}
