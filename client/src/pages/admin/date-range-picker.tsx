import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { CalendarIcon, X } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

export function DateRangePicker({
  value,
  onChange,
}: {
  value: DateRange | undefined
  onChange: (range: DateRange | undefined) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const label =
    value?.from && value?.to
      ? `${value.from.toLocaleDateString()} – ${value.to.toLocaleDateString()}`
      : t('admin.dateRange.placeholder')

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="font-normal">
            <CalendarIcon className="size-4" />
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            numberOfMonths={2}
            selected={value}
            onSelect={(range) => {
              onChange(range)
              if (range?.from && range?.to) setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {value?.from && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('admin.dateRange.clear')}
          onClick={() => onChange(undefined)}>
          <X className="size-4" />
        </Button>
      )}
    </div>
  )
}

/** yyyy-mm-dd for API params; undefined until both ends picked. */
// eslint-disable-next-line react-refresh/only-export-components -- helper colocated with the picker it serves
export function rangeToParams(range: DateRange | undefined): {
  from?: string
  to?: string
} {
  if (!range?.from || !range?.to) return {}
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  return { from: iso(range.from), to: iso(range.to) }
}
