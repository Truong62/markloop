import type { PromptRouteType, PromptScore } from '@/services/promptService'

export const SCORE_AXES: { key: keyof PromptScore; labelKey: string }[] = [
  { key: 'clarity', labelKey: 'projectDetail.prompt.axes.clarity' },
  { key: 'target', labelKey: 'projectDetail.prompt.axes.target' },
  { key: 'evidence', labelKey: 'projectDetail.prompt.axes.evidence' },
  { key: 'scope', labelKey: 'projectDetail.prompt.axes.scope' },
  { key: 'action', labelKey: 'projectDetail.prompt.axes.action' },
]

export const ROUTE_VARIANT: Record<
  PromptRouteType,
  'info' | 'secondary' | 'warning' | 'destructive'
> = {
  'visual-css': 'info',
  'behavior-logic': 'secondary',
  structural: 'warning',
  'feature-idea': 'destructive',
}

function pinTagsKey(projectId: string) {
  return `sarus-pintags-${projectId}`
}

export function readPinTags(projectId: string): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(pinTagsKey(projectId))
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
  } catch {
    return {}
  }
}

export function writePinTags(
  projectId: string,
  tags: Record<string, string[]>,
) {
  try {
    const dump: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(tags)) if (v.length) dump[k] = v
    localStorage.setItem(pinTagsKey(projectId), JSON.stringify(dump))
  } catch {
    /* ignore quota errors */
  }
}
