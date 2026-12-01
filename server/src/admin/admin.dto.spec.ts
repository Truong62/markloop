import { AdminAnalyticsQueryDTO, AdminUserListQueryDTO, AdminWorkspaceListQueryDTO } from './admin.dto';

describe('admin list sort params', () => {
  it('accepts whitelisted sortBy with direction', () => {
    const parsed = AdminUserListQueryDTO.schema.parse({ sortBy: 'email', sortDir: 'asc' });
    expect(parsed).toMatchObject({ sortBy: 'email', sortDir: 'asc' });
  });

  it('defaults sortDir to desc and leaves sortBy undefined', () => {
    const parsed = AdminUserListQueryDTO.schema.parse({});
    expect(parsed.sortDir).toBe('desc');
    expect(parsed.sortBy).toBeUndefined();
  });

  it('rejects non-whitelisted sortBy (no orderBy injection)', () => {
    expect(() => AdminUserListQueryDTO.schema.parse({ sortBy: 'password' })).toThrow();
    expect(() => AdminWorkspaceListQueryDTO.schema.parse({ sortBy: 'ownerId' })).toThrow();
  });
});

describe('analytics query from/to', () => {
  it('accepts a valid custom window', () => {
    const parsed = AdminAnalyticsQueryDTO.schema.parse({ from: '2026-01-01', to: '2026-02-01' });
    expect(parsed.from).toBeInstanceOf(Date);
  });

  it('rejects from without to, from > to, and spans over 400 days', () => {
    expect(() => AdminAnalyticsQueryDTO.schema.parse({ from: '2026-01-01' })).toThrow();
    expect(() => AdminAnalyticsQueryDTO.schema.parse({ from: '2026-03-01', to: '2026-01-01' })).toThrow();
    expect(() => AdminAnalyticsQueryDTO.schema.parse({ from: '2024-01-01', to: '2026-01-01' })).toThrow();
  });
});
