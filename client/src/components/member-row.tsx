import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { UserAvatar } from '@/components/user-avatar'
import { Crown, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type ManageableRole = 'EDITOR' | 'COMMENTER'

export function MemberRow({
  name,
  email,
  avatar,
  role,
  isYou,
  canManage,
  onRoleChange,
  onRemove,
  onTransfer,
  transferTitle,
}: {
  name: string
  email: string
  avatar?: string | null
  role: 'OWNER' | ManageableRole
  isYou?: boolean
  canManage: boolean
  onRoleChange?: (role: ManageableRole) => void
  onRemove?: () => void
  /** Owner-only action to hand ownership to this member; label via transferTitle. */
  onTransfer?: () => void
  transferTitle?: string
}) {
  const { t } = useTranslation()

  return (
    <div className="flex items-center gap-3 py-2.5">
      <UserAvatar name={name} src={avatar} className="size-8" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {name}
          {isYou && (
            <span className="text-muted-foreground font-normal">
              {' '}
              {t('projectDetail.members.you')}
            </span>
          )}
        </p>
        <p className="text-muted-foreground truncate text-xs">{email}</p>
      </div>
      {role === 'OWNER' ? (
        <Badge variant="brand">{t('projectDetail.members.owner')}</Badge>
      ) : canManage ? (
        <div className="flex items-center gap-1">
          <Select
            value={role}
            onValueChange={(v) => onRoleChange?.(v as ManageableRole)}>
            <SelectTrigger size="sm" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EDITOR">
                {t('projectDetail.members.editor')}
              </SelectItem>
              <SelectItem value="COMMENTER">
                {t('projectDetail.members.commenter')}
              </SelectItem>
            </SelectContent>
          </Select>
          {onTransfer && (
            <Button
              variant="ghost"
              size="icon-sm"
              title={transferTitle}
              onClick={onTransfer}>
              <Crown />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            title={t('projectDetail.members.removeTitle')}
            onClick={onRemove}>
            <X />
          </Button>
        </div>
      ) : (
        <Badge variant="secondary">
          {role === 'EDITOR'
            ? t('projectDetail.members.editor')
            : t('projectDetail.members.commenter')}
        </Badge>
      )}
    </div>
  )
}
