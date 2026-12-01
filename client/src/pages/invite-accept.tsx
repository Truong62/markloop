import { apiErrorMessage } from '@/lib/utils'
import { inviteService } from '@/services/inviteService'
import { Loader2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

export default function InviteAccept() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const done = useRef(false)

  useEffect(() => {
    if (done.current || !token) return
    done.current = true
    inviteService
      .accept(token)
      .then((res) => {
        toast.success(t('invite.joined'))
        if (res.type === 'project' && res.slug) {
          navigate(`/projects/${res.slug}`, { replace: true })
        } else {
          navigate(`/workspaces/${res.workspaceId}`, { replace: true })
        }
      })
      .catch((err) => {
        toast.error(apiErrorMessage(err, t('invite.failed')))
        navigate('/', { replace: true })
      })
  }, [token, navigate, t])

  return (
    <div className="text-muted-foreground flex min-h-screen items-center justify-center gap-2 text-sm">
      <Loader2 className="size-4 animate-spin" />
      {t('invite.accepting')}
    </div>
  )
}
