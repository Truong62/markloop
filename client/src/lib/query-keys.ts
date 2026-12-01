export const queryKeys = {
  projects: (params?: unknown) =>
    params === undefined
      ? (['projects'] as const)
      : (['projects', params] as const),
  workspaces: (params?: unknown) =>
    params === undefined
      ? (['workspaces'] as const)
      : (['workspaces', params] as const),
  subscription: () => ['subscription'] as const,
  plans: () => ['plans'] as const,
  promo: () => ['promo'] as const,
  apiKeys: () => ['api-keys'] as const,
  gatewayKey: () => ['api-keys', 'gateway'] as const,
  versions: (projectId: string) => ['versions', projectId] as const,
  hasPassword: () => ['has-password'] as const,
  twoFactor: () => ['two-factor'] as const,
  featureRequests: () => ['feature-requests'] as const,
  featureRequest: (id: string) => ['feature-requests', id] as const,
}
