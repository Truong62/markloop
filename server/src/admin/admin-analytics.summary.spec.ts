import { summarizeMrr, summarizeOnboarding, summarizePlanChanges } from './admin-analytics.summary';

describe('summarizeMrr', () => {
  it('sums plan price times seats per tier and treats a tier without a plan as zero', () => {
    const plans = [
      { tier: 'FREE', priceMonthly: 0 },
      { tier: 'PRO', priceMonthly: 999 },
      { tier: 'MAX', priceMonthly: 1999 },
    ];
    const subscriptions = [
      { tier: 'PRO', seats: 1 },
      { tier: 'MAX', seats: 2 },
      { tier: 'PRO', seats: 3 },
      { tier: 'LEGACY', seats: 5 },
    ];

    expect(summarizeMrr(subscriptions, plans)).toEqual({
      mrr: 7994,
      mrrByTier: { PRO: 3996, MAX: 3998, LEGACY: 0 },
    });
  });
});

describe('summarizePlanChanges', () => {
  it('counts upgrades by destination tier, most frequent first, and counts downgrades separately', () => {
    const events = [
      { action: 'subscription.upgrade', metadata: { from: 'FREE', to: 'PRO' } },
      { action: 'subscription.upgrade', metadata: { from: 'PRO', to: 'MAX' } },
      { action: 'subscription.upgrade', metadata: { from: 'FREE', to: 'MAX' } },
      { action: 'subscription.downgrade', metadata: { from: 'MAX', to: 'FREE' } },
      { action: 'subscription.upgrade', metadata: null },
      { action: 'subscription.upgrade', metadata: { to: 5 } },
    ];

    expect(summarizePlanChanges(events)).toEqual({
      upgrades: [
        { tier: 'MAX', count: 2 },
        { tier: 'PRO', count: 1 },
      ],
      downgrades: 1,
    });
  });
});

describe('summarizeOnboarding', () => {
  const completedAt = new Date('2026-01-15T00:00:00.000Z');
  const users = [
    {
      onboarding: {
        step: 4,
        teamSize: 'solo',
        roles: ['designer', 'pm'],
        role: 'ignored',
        goals: ['feedback'],
        prototypeTools: ['v0', 'figma'],
      },
      onboardingCompletedAt: completedAt,
    },
    {
      onboarding: { step: 2, teamSize: '2-10', roles: [], role: 'designer', goal: 'handoff' },
      onboardingCompletedAt: null,
    },
    {
      onboarding: { skipped: true, step: 1 },
      onboardingCompletedAt: completedAt,
    },
    {
      onboarding: {
        step: 3,
        teamSize: 'solo',
        roles: ['pm'],
        goals: ['feedback', 'handoff'],
        prototypeTools: ['figma', 42],
      },
      onboardingCompletedAt: completedAt,
    },
    { onboarding: null, onboardingCompletedAt: null },
  ];

  it('counts completion, skip and progress, with skipped taking precedence over completed', () => {
    expect(summarizeOnboarding(users)).toMatchObject({
      totalStarted: 5,
      completed: 2,
      skipped: 1,
      inProgress: 2,
      completionRate: 0.4,
    });
  });

  it('builds a cumulative funnel of users who reached at least each step', () => {
    expect(summarizeOnboarding(users).funnel).toEqual([
      { step: 1, count: 4 },
      { step: 2, count: 3 },
      { step: 3, count: 2 },
      { step: 4, count: 1 },
    ]);
  });

  it('tallies answers, falling back to the single role and goal when the list is empty or missing', () => {
    expect(summarizeOnboarding(users)).toMatchObject({
      teamSize: [
        { key: 'solo', count: 2 },
        { key: '2-10', count: 1 },
      ],
      roles: [
        { key: 'designer', count: 2 },
        { key: 'pm', count: 2 },
      ],
      goals: [
        { key: 'feedback', count: 2 },
        { key: 'handoff', count: 2 },
      ],
      tools: [
        { key: 'figma', count: 2 },
        { key: 'v0', count: 1 },
      ],
    });
  });

  it('returns a zero completion rate when nobody started', () => {
    expect(summarizeOnboarding([])).toMatchObject({ totalStarted: 0, completionRate: 0, inProgress: 0 });
  });
});
