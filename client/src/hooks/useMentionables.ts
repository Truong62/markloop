import type { MentionAgent, MentionUser } from '@/lib/mentions'
import { agentService } from '@/services/agentService'
import type { Project } from '@/services/projectService'
import { useEffect, useState } from 'react'

// Source for the @mention popover: members (from project) + agents (fetched if taggable).
export function useMentionables({
  project,
  currentUserId,
  canTagAgent,
}: {
  project: Pick<Project, 'id' | 'members' | 'owner'> | null
  currentUserId?: string
  canTagAgent: boolean
}): { users: MentionUser[]; agents: MentionAgent[] } {
  // Store projectId alongside so we don't show the previous project's agents while switching projects.
  const [fetched, setFetched] = useState<{
    projectId: string
    list: MentionAgent[]
  }>({ projectId: '', list: [] })

  useEffect(() => {
    if (!project || !canTagAgent) return
    let active = true
    agentService
      .list(project.id)
      .then((list) => {
        if (active)
          setFetched({
            projectId: project.id,
            list: list.map((a) => ({
              id: a.id,
              label: a.label || a.prefix,
              online: a.online,
            })),
          })
      })
      .catch(() => active && setFetched({ projectId: project.id, list: [] }))
    return () => {
      active = false
    }
  }, [project, canTagAgent])

  const agents =
    project && canTagAgent && fetched.projectId === project.id
      ? fetched.list
      : []

  const users: MentionUser[] = []
  const seen = new Set<string>()
  const add = (u: {
    id: string
    name: string
    avatar: string | null
    email?: string
  }) => {
    if (seen.has(u.id) || u.id === currentUserId) return
    seen.add(u.id)
    users.push({ id: u.id, name: u.name, avatar: u.avatar, sublabel: u.email })
  }
  if (project?.owner) add(project.owner)
  for (const m of project?.members ?? []) add(m.user)

  return { users, agents }
}
