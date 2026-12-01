import { Badge } from '@/components/ui/badge'
import type { PinStatus } from '@/services/pinService'
import { useTranslation } from 'react-i18next'

const STATUS_VARIANT: Record<
  PinStatus,
  React.ComponentProps<typeof Badge>['variant']
> = {
  OPEN: 'info',
  IN_PROGRESS: 'warning',
  APPLIED: 'brand',
  VERIFIED: 'success',
  REOPENED: 'destructive',
}

export function PinStatusBadge({ status }: { status: PinStatus }) {
  const { t } = useTranslation()
  return (
    <Badge variant={STATUS_VARIANT[status]}>
      {t(`status.${status.toLowerCase()}`)}
    </Badge>
  )
}
