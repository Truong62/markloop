import { useTranslation } from 'react-i18next'

export function PageTitle({ title }: { title?: string | null }) {
  const { t } = useTranslation()
  const appName = t('common.appName')
  return <title>{title ? `${title} · ${appName}` : appName}</title>
}
