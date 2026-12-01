import { Badge } from '@/components/ui/badge'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { PromptSignalPin } from '@/services/promptService'
import { useTranslation } from 'react-i18next'
import { ROUTE_VARIANT } from './constants'

export function PinSignalBadges({ sig }: { sig: PromptSignalPin }) {
  const { t } = useTranslation()
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant={ROUTE_VARIANT[sig.routeType]}>{sig.routeType}</Badge>
        </TooltipTrigger>
        <TooltipContent>{t('projectDetail.prompt.sig.route')}</TooltipContent>
      </Tooltip>
      {sig.clarity === 'terse' && (
        <Badge variant="warning">{t('projectDetail.prompt.sig.terse')}</Badge>
      )}
      {sig.confidence === 'low' && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline">
              {t('projectDetail.prompt.sig.uncertain')}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>{sig.confidenceReason}</TooltipContent>
        </Tooltip>
      )}
      {sig.similar > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="secondary">📚 {sig.similar}</Badge>
          </TooltipTrigger>
          <TooltipContent>
            {t('projectDetail.prompt.sig.similar')}
          </TooltipContent>
        </Tooltip>
      )}
      {sig.negatives > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="destructive">⚠ {sig.negatives}</Badge>
          </TooltipTrigger>
          <TooltipContent>
            {t('projectDetail.prompt.sig.negatives')}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}
