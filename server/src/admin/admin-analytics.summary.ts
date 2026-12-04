type JsonObject = Record<string, unknown>;

type RevenueSubscription = { tier: string; seats: number };
type PlanPrice = { tier: string; priceMonthly: number };
type PlanChangeEvent = { action: string; metadata: unknown };
type OnboardingUser = { onboarding: unknown; onboardingCompletedAt: Date | null };

const ONBOARDING_STEPS = [1, 2, 3, 4];

const countStrings = (values: unknown[]): Record<string, number> => {
  const counts: Record<string, number> = {};
  for (const value of values) {
    if (typeof value === 'string') counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
};

const toSortedEntries = (counts: Record<string, number>) =>
  Object.entries(counts)
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);

const pickListOrSingle = (list: unknown, single: unknown): unknown[] =>
  Array.isArray(list) && list.length ? list : [single];

const buildFunnel = (reachedSteps: number[]) =>
  ONBOARDING_STEPS.map((step) => ({
    step,
    count: reachedSteps.filter((reachedStep) => reachedStep >= step).length,
  }));

export const summarizeMrr = (subscriptions: RevenueSubscription[], plans: PlanPrice[]) => {
  const priceByTier = new Map(plans.map((plan) => [plan.tier, plan.priceMonthly]));

  let mrr = 0;
  const mrrByTier: Record<string, number> = {};
  for (const subscription of subscriptions) {
    const price = (priceByTier.get(subscription.tier) ?? 0) * subscription.seats;
    mrr += price;
    mrrByTier[subscription.tier] = (mrrByTier[subscription.tier] ?? 0) + price;
  }
  return { mrr, mrrByTier };
};

export const summarizePlanChanges = (events: PlanChangeEvent[]) => {
  const upgradeEvents = events.filter((event) => event.action !== 'subscription.downgrade');
  const upgradesByTier = countStrings(
    upgradeEvents.map((event) => (event.metadata as JsonObject | null)?.to),
  );

  return {
    upgrades: Object.entries(upgradesByTier)
      .map(([tier, count]) => ({ tier, count }))
      .sort((a, b) => b.count - a.count),
    downgrades: events.length - upgradeEvents.length,
  };
};

export const summarizeOnboarding = (users: OnboardingUser[]) => {
  const startedUsers = users.flatMap((user) => {
    const answers = user.onboarding as JsonObject | null;
    return answers ? [{ answers, isCompleted: Boolean(user.onboardingCompletedAt) }] : [];
  });
  const answersList = startedUsers.map(({ answers }) => answers);

  const totalStarted = users.length;
  const skipped = startedUsers.filter(({ answers }) => answers.skipped === true).length;
  const completed = startedUsers.filter(
    ({ answers, isCompleted }) => answers.skipped !== true && isCompleted,
  ).length;
  const reachedSteps = answersList
    .map((answers) => answers.step)
    .filter((step): step is number => typeof step === 'number');
  const tools = answersList.flatMap((answers): unknown[] =>
    Array.isArray(answers.prototypeTools) ? answers.prototypeTools : [],
  );

  return {
    totalStarted,
    completed,
    skipped,
    inProgress: totalStarted - completed - skipped,
    completionRate: totalStarted ? completed / totalStarted : 0,
    funnel: buildFunnel(reachedSteps),
    teamSize: toSortedEntries(countStrings(answersList.map((answers) => answers.teamSize))),
    roles: toSortedEntries(
      countStrings(answersList.flatMap((answers) => pickListOrSingle(answers.roles, answers.role))),
    ),
    goals: toSortedEntries(
      countStrings(answersList.flatMap((answers) => pickListOrSingle(answers.goals, answers.goal))),
    ),
    tools: toSortedEntries(countStrings(tools)),
  };
};
