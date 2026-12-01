import api from '@/axios'

export type PromptRouteType =
  | 'visual-css'
  | 'behavior-logic'
  | 'structural'
  | 'feature-idea'

export interface PromptSignalPin {
  pin_id: string
  routeType: PromptRouteType
  confidence: 'high' | 'medium' | 'low'
  confidenceReason: string
  clarity: 'clear' | 'terse' | 'visual'
  similar: number
  negatives: number
  suggested: string[]
  auto: string[]
}

export interface PromptTag {
  id: string
  label: string
  tip: string
  pre: string
}

export interface PromptTagGroup {
  group: string
  tags: PromptTag[]
}

export interface PromptSignals {
  tagGroups: PromptTagGroup[]
  pins: PromptSignalPin[]
}

export interface PromptScore {
  clarity: number
  target: number
  evidence: number
  scope: number
  action: number
  overall: number
}

export interface BuildPromptResult {
  prompt: string
  score: PromptScore | null
  perPin: Record<string, number>
  hint: string
  weakest: keyof PromptScore | null
}

export interface BuildPromptPayload {
  pinIds: string[]
  commentIds?: string[]
  pinTags?: Record<string, string[]>
}

export const promptService = {
  async getSignals(projectId: string): Promise<PromptSignals> {
    const { data } = await api.get<PromptSignals>(
      `/projects/${projectId}/prompt/signals`,
    )
    return data
  },

  async build(
    projectId: string,
    payload: BuildPromptPayload,
  ): Promise<BuildPromptResult> {
    const { data } = await api.post<BuildPromptResult>(
      `/projects/${projectId}/prompt/build`,
      payload,
    )
    return data
  },
}
