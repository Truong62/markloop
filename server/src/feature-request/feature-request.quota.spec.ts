import { checkFeatureRequestQuota } from './feature-request.quota';

const NOW = new Date('2026-07-07T00:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

describe('checkFeatureRequestQuota', () => {
  describe('FREE', () => {
    it('allows the first request, then blocks forever (retryAt null)', () => {
      expect(checkFeatureRequestQuota('FREE', [], NOW)).toEqual({ allowed: true });
      expect(checkFeatureRequestQuota('FREE', [{ createdAt: daysAgo(999) }], NOW)).toEqual({
        allowed: false,
        retryAt: null,
      });
    });
  });

  describe('PRO — 1 per 30 days', () => {
    it('allows when the last request is older than 30 days', () => {
      expect(checkFeatureRequestQuota('PRO', [{ createdAt: daysAgo(31) }], NOW)).toEqual({
        allowed: true,
      });
    });

    it('blocks within 30 days and reports retryAt = last + 30d', () => {
      const last = daysAgo(10);
      const result = checkFeatureRequestQuota('PRO', [{ createdAt: last }], NOW);
      expect(result.allowed).toBe(false);
      if (result.allowed) throw new Error('expected blocked');
      expect(result.retryAt?.getTime()).toBe(last.getTime() + 30 * 24 * 60 * 60 * 1000);
    });

    it('uses the most recent request from history', () => {
      const history = [{ createdAt: daysAgo(40) }, { createdAt: daysAgo(2) }];
      expect(checkFeatureRequestQuota('PRO', history, NOW).allowed).toBe(false);
    });
  });

  describe('MAX — 1 per 7 days', () => {
    it('blocks within 7 days, allows after', () => {
      expect(checkFeatureRequestQuota('MAX', [{ createdAt: daysAgo(3) }], NOW).allowed).toBe(false);
      expect(checkFeatureRequestQuota('MAX', [{ createdAt: daysAgo(8) }], NOW).allowed).toBe(true);
    });
  });
});
