import api from '@/axios'

export type UserStatus = 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'BLOCKED'

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export type SortDir = 'asc' | 'desc'
export interface SortParams {
  sortBy?: string
  sortDir?: SortDir
}
export interface PresenceInfo {
  online: number
  userIds: string[]
}

export interface AdminUser {
  id: string
  email: string
  name: string
  avatar: string | null
  status: UserStatus
  roleId: string
  roleName: string
  createdAt: string
  updatedAt: string
}

export interface AdminUserDetail extends AdminUser {
  projectCount: number
  workspaceCount: number
  pinCount: number
  commentCount: number
  apiKeyCount: number
  subscriptionTier: string | null
  subscriptionStatus: string | null
  lastSeen: string | null
}

export type FeatureRequestStatus =
  | 'OPEN'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'DONE'
  | 'DECLINED'

export interface AdminFeatureRequest {
  id: string
  title: string
  description: string
  status: FeatureRequestStatus
  isPublished: boolean
  images: string[]
  voteCount: number
  commentCount: number
  author: { id: string; name: string; avatar: string | null }
  createdAt: string
}

export interface AdminFeatureRequestBody {
  title: string
  description: string
  status?: FeatureRequestStatus
  isPublished?: boolean
}

export interface AdminProject {
  id: string
  name: string
  slug: string
  sourceType: string
  visibility: 'PUBLIC' | 'PRIVATE'
  enabled: boolean
  ownerId: string | null
  owner: { id: string; email: string; name: string } | null
  workspaceId: string | null
  workspace: { id: string; name: string } | null
  pinCount: number
  versionCount: number
  createdAt: string
  updatedAt: string
}

export interface AdminStats {
  users: { total: number; active: number; blocked: number; pending: number }
  projects: { total: number; enabled: number }
  workspaces: number
  subscriptions: { active: number; byTier: Record<string, number> }
}

export interface AdminWorkspace {
  id: string
  name: string
  slug: string
  ownerId: string
  owner: { id: string; email: string; name: string }
  memberCount: number
  projectCount: number
  createdAt: string
}

export interface AdminSubscription {
  id: string
  entityType: 'USER' | 'WORKSPACE'
  entityName: string
  tier: string
  status: string
  seats: number
  currentPeriodEnd: string | null
}

export interface AdminPlan {
  id: string
  tier: string
  name: string
  priceMonthly: number
  maxProjects: number | null
  maxAiFixesMonthly: number | null
  maxStorageBytes: string | null
  maxApiKeys: number | null
  maxSeats: number | null
  maxConcurrentWatch: number | null
  versionRetention: number | null
  features: Record<string, boolean> | null
}

export interface AdminDiscount {
  id: string
  name: string
  code: string
  amount: number
  amountType: string
  timesUsed: number
}

export interface AdminFeaturedPromo {
  id: string
  lemonDiscountId: string
  code: string
  title: string
  message: string
  backgroundImage: string | null
  isActive: boolean
  createdAt: string
}

export interface AuditEntry {
  id: string
  actorId: string
  actorName: string
  action: string
  targetType: string
  targetId: string
  metadata: unknown
  createdAt: string
}

export type AnalyticsRange = '30d' | '90d' | '12m'

export interface AnalyticsQuery {
  range: AnalyticsRange
  from?: string // ISO yyyy-mm-dd
  to?: string
}

export interface TimePoint {
  date: string
  count: number
}

export interface RevenuePoint {
  date: string
  amount: number
}

export interface RevenueAnalytics {
  mrr: number
  arr: number
  mrrByTier: Record<string, number>
  payingSubscriptions: number
  newSubscriptions: TimePoint[]
  collectedRevenue: RevenuePoint[]
  collectedTotal: number
  planChanges: {
    upgrades: { tier: string; count: number }[]
    downgrades: number
  }
  estimated: boolean
}

export interface UserAnalytics {
  signups: TimePoint[]
}

export interface EngagementAnalytics {
  pins: TimePoint[]
  comments: TimePoint[]
  versions: TimePoint[]
}

export interface OnboardingAnalytics {
  totalStarted: number
  completed: number
  skipped: number
  inProgress: number
  completionRate: number
  funnel: { step: number; count: number }[]
  teamSize: { key: string; count: number }[]
  roles: { key: string; count: number }[]
  goals: { key: string; count: number }[]
  tools: { key: string; count: number }[]
}

export interface ActivityEntry {
  id: string
  userId: string
  userName: string
  userEmail: string | null
  action: string
  targetType: string | null
  targetId: string | null
  ip: string | null
  metadata: unknown
  createdAt: string
}

export interface UserActivityEntry {
  id: string
  action: string
  targetType: string | null
  targetId: string | null
  createdAt: string
}

export const adminService = {
  async stats(): Promise<AdminStats> {
    const { data } = await api.get<AdminStats>('/admin/stats')
    return data
  },

  async listUsers(
    params: {
      query?: string
      status?: string
      roleId?: string
      page?: number
      pageSize?: number
      sortBy?: string
      sortDir?: SortDir
    } = {},
  ): Promise<Paginated<AdminUser>> {
    const { data } = await api.get<Paginated<AdminUser>>('/admin/users', {
      params,
    })
    return data
  },

  async getUser(id: string): Promise<AdminUserDetail> {
    const { data } = await api.get<AdminUserDetail>(`/admin/users/${id}`)
    return data
  },

  async listProjects(
    params: {
      query?: string
      ownerId?: string
      workspaceId?: string
      visibility?: string
      enabled?: boolean
      page?: number
      pageSize?: number
      sortBy?: string
      sortDir?: SortDir
    } = {},
  ): Promise<Paginated<AdminProject>> {
    const { data } = await api.get<Paginated<AdminProject>>('/admin/projects', {
      params,
    })
    return data
  },

  async getProject(id: string): Promise<AdminProject> {
    const { data } = await api.get<AdminProject>(`/admin/projects/${id}`)
    return data
  },

  async updateUser(
    id: string,
    body: { status?: UserStatus; roleId?: string },
  ): Promise<AdminUser> {
    const { data } = await api.patch<AdminUser>(`/admin/users/${id}`, body)
    return data
  },

  async deleteUser(id: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(`/admin/users/${id}`)
    return data
  },

  async listFeatureRequests(
    params: Record<string, unknown>,
  ): Promise<Paginated<AdminFeatureRequest>> {
    const { data } = await api.get<Paginated<AdminFeatureRequest>>(
      '/admin/feature-requests',
      { params },
    )
    return data
  },

  async createFeatureRequest(
    body: AdminFeatureRequestBody,
  ): Promise<AdminFeatureRequest> {
    const { data } = await api.post<AdminFeatureRequest>(
      '/admin/feature-requests',
      body,
    )
    return data
  },

  async updateFeatureRequest(
    id: string,
    body: Partial<AdminFeatureRequestBody>,
  ): Promise<AdminFeatureRequest> {
    const { data } = await api.patch<AdminFeatureRequest>(
      `/admin/feature-requests/${id}`,
      body,
    )
    return data
  },

  async deleteFeatureRequest(id: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(
      `/admin/feature-requests/${id}`,
    )
    return data
  },

  async updateProject(
    id: string,
    body: { enabled?: boolean; visibility?: 'PUBLIC' | 'PRIVATE' },
  ): Promise<AdminProject> {
    const { data } = await api.patch<AdminProject>(
      `/admin/projects/${id}`,
      body,
    )
    return data
  },

  async deleteProject(id: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(
      `/admin/projects/${id}`,
    )
    return data
  },

  async listWorkspaces(
    params: {
      query?: string
      page?: number
      pageSize?: number
      sortBy?: string
      sortDir?: SortDir
    } = {},
  ): Promise<Paginated<AdminWorkspace>> {
    const { data } = await api.get<Paginated<AdminWorkspace>>(
      '/admin/workspaces',
      { params },
    )
    return data
  },

  async deleteWorkspace(id: string): Promise<{ message: string }> {
    const { data } = await api.delete<{ message: string }>(
      `/admin/workspaces/${id}`,
    )
    return data
  },

  async listSubscriptions(
    params: {
      status?: string
      tier?: string
      page?: number
      pageSize?: number
      sortBy?: string
      sortDir?: SortDir
    } = {},
  ): Promise<Paginated<AdminSubscription>> {
    const { data } = await api.get<Paginated<AdminSubscription>>(
      '/admin/subscriptions',
      { params },
    )
    return data
  },

  async listPlans(): Promise<AdminPlan[]> {
    const { data } = await api.get<AdminPlan[]>('/admin/plans')
    return data
  },

  async updatePlan(
    id: string,
    body: Partial<Omit<AdminPlan, 'id' | 'tier'>>,
  ): Promise<AdminPlan> {
    const { data } = await api.patch<AdminPlan>(`/admin/plans/${id}`, body)
    return data
  },

  async cancelSubscription(id: string): Promise<AdminSubscription> {
    const { data } = await api.post<AdminSubscription>(
      `/admin/subscriptions/${id}/cancel`,
    )
    return data
  },

  async listAudit(
    params: {
      page?: number
      pageSize?: number
      action?: string
      actorId?: string
      from?: string
      to?: string
      sortBy?: string
      sortDir?: SortDir
    } = {},
  ): Promise<Paginated<AuditEntry>> {
    const { data } = await api.get<Paginated<AuditEntry>>('/admin/audit', {
      params,
    })
    return data
  },

  async impersonate(id: string): Promise<{ accessToken: string }> {
    const { data } = await api.post<{ accessToken: string }>(
      `/admin/users/${id}/impersonate`,
    )
    return data
  },

  async revenueAnalytics(query: AnalyticsQuery): Promise<RevenueAnalytics> {
    const { data } = await api.get<RevenueAnalytics>(
      '/admin/analytics/revenue',
      { params: query },
    )
    return data
  },

  async userAnalytics(query: AnalyticsQuery): Promise<UserAnalytics> {
    const { data } = await api.get<UserAnalytics>('/admin/analytics/users', {
      params: query,
    })
    return data
  },

  async engagementAnalytics(
    query: AnalyticsQuery,
  ): Promise<EngagementAnalytics> {
    const { data } = await api.get<EngagementAnalytics>(
      '/admin/analytics/engagement',
      { params: query },
    )
    return data
  },

  async onboardingAnalytics(
    query: AnalyticsQuery,
  ): Promise<OnboardingAnalytics> {
    const { data } = await api.get<OnboardingAnalytics>(
      '/admin/analytics/onboarding',
      { params: query },
    )
    return data
  },

  async presence(): Promise<PresenceInfo> {
    const { data } = await api.get<PresenceInfo>('/admin/presence')
    return data
  },

  async listActivity(
    params: {
      page?: number
      pageSize?: number
      userId?: string
      action?: string
      from?: string
      to?: string
      sortBy?: string
      sortDir?: SortDir
    } = {},
  ): Promise<Paginated<ActivityEntry>> {
    const { data } = await api.get<Paginated<ActivityEntry>>(
      '/admin/activity',
      {
        params,
      },
    )
    return data
  },

  async userActivity(id: string): Promise<UserActivityEntry[]> {
    const { data } = await api.get<UserActivityEntry[]>(
      `/admin/users/${id}/activity`,
    )
    return data
  },

  async listDiscounts(): Promise<AdminDiscount[]> {
    const { data } = await api.get<AdminDiscount[]>('/admin/discounts')
    return data
  },

  async createDiscount(body: {
    name: string
    code: string
    amountType: 'percent' | 'fixed'
    amount: number
    duration: 'once' | 'repeating' | 'forever'
    durationInMonths?: number
    maxRedemptions?: number
    tiers?: ('PRO' | 'MAX')[]
  }): Promise<{ id: string; code: string }> {
    const { data } = await api.post<{ id: string; code: string }>(
      '/admin/discounts',
      body,
    )
    return data
  },

  async deleteDiscount(id: string): Promise<void> {
    await api.delete(`/admin/discounts/${id}`)
  },

  async getFeaturedPromo(): Promise<AdminFeaturedPromo | null> {
    const { data } = await api.get<AdminFeaturedPromo | null>(
      '/admin/promo/featured',
    )
    return data
  },

  async featurePromo(body: {
    lemonDiscountId: string
    code: string
    title: string
    message: string
    backgroundImage?: string
  }): Promise<AdminFeaturedPromo> {
    const { data } = await api.post<AdminFeaturedPromo>(
      '/admin/promo/featured',
      body,
    )
    return data
  },

  async unfeaturePromo(): Promise<void> {
    await api.delete('/admin/promo/featured')
  },
}
