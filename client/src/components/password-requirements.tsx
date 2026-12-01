import { passwordRules } from '@/lib/password'
import { cn } from '@/lib/utils'
import { Check, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type PasswordRequirementsProps = {
  password: string
  showUnmet?: boolean
}

export function PasswordRequirements({
  password,
  showUnmet = false,
}: PasswordRequirementsProps) {
  const { t } = useTranslation()

  return (
    <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
      {passwordRules.map((rule) => {
        const isMet = rule.test(password)
        return (
          <li
            key={rule.key}
            className={cn(
              'flex items-center gap-1.5 transition-colors',
              isMet
                ? 'text-green-600 dark:text-green-500'
                : showUnmet
                  ? 'text-destructive'
                  : 'text-muted-foreground',
            )}>
            {isMet ? (
              <Check className="size-3.5 shrink-0" />
            ) : (
              <X className="size-3.5 shrink-0" />
            )}
            {t(`auth.passwordRules.${rule.key}`)}
          </li>
        )
      })}
    </ul>
  )
}
