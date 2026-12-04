import { buildPoolConfig } from './pool-config';

const POOL_LIMITS = { max: 3, idleTimeoutMillis: 1000, connectionTimeoutMillis: 30000 };

describe('buildPoolConfig', () => {
  it('keeps the connection string and never builds a signer when IAM auth is off', () => {
    const createSigner = jest.fn();
    const databaseUrl = 'postgresql://app:local-password@localhost:5432/markloop';

    const poolConfig = buildPoolConfig(
      { DATABASE_URL: databaseUrl, DATABASE_IAM_AUTH: false, AWS_REGION: 'ap-southeast-1' },
      createSigner,
    );

    expect(poolConfig).toEqual({ connectionString: databaseUrl, ...POOL_LIMITS });
    expect(createSigner).not.toHaveBeenCalled();
  });

  it('connects over TLS with a signed token instead of a password when IAM auth is on', async () => {
    const getAuthToken = jest.fn().mockResolvedValueOnce('token-1').mockResolvedValueOnce('token-2');
    const createSigner = jest.fn().mockReturnValue({ getAuthToken });

    const { password, ...poolConfig } = buildPoolConfig(
      {
        DATABASE_URL: 'postgresql://postgres@db.example.com:6543/app_db?sslmode=require',
        DATABASE_IAM_AUTH: true,
        AWS_REGION: 'ap-southeast-1',
      },
      createSigner,
    );

    expect(poolConfig).toEqual({
      host: 'db.example.com',
      port: 6543,
      user: 'postgres',
      database: 'app_db',
      ssl: true,
      ...POOL_LIMITS,
    });
    expect(createSigner).toHaveBeenCalledWith({
      hostname: 'db.example.com',
      port: 6543,
      username: 'postgres',
      region: 'ap-southeast-1',
    });
    const requestPassword = password as () => Promise<string>;
    await expect(requestPassword()).resolves.toBe('token-1');
    await expect(requestPassword()).resolves.toBe('token-2');
  });

  it('falls back to the default Postgres port when the URL has none', () => {
    const createSigner = jest.fn().mockReturnValue({ getAuthToken: jest.fn() });

    const poolConfig = buildPoolConfig(
      {
        DATABASE_URL: 'postgresql://postgres@db.example.com/postgres',
        DATABASE_IAM_AUTH: true,
        AWS_REGION: 'ap-southeast-1',
      },
      createSigner,
    );

    expect(poolConfig.port).toBe(5432);
  });
});
