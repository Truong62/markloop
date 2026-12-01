import { cn } from '@/lib/utils'
import { useRef } from 'react'

const OTP_LENGTH = 6

interface OtpInputProps {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  autoFocus?: boolean
}

export function OtpInput({
  value,
  onChange,
  disabled,
  autoFocus,
}: OtpInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])

  const focusIndex = (index: number) => {
    inputsRef.current[Math.min(Math.max(index, 0), OTP_LENGTH - 1)]?.focus()
  }

  const setDigit = (index: number, digit: string) => {
    const next = value
      .padEnd(index, ' ')
      .split('')
      .slice(0, OTP_LENGTH) as string[]
    next[index] = digit
    onChange(next.join('').replace(/\s/g, '').slice(0, OTP_LENGTH))
  }

  const handleChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, '')
    if (!digits) return
    if (digits.length > 1) {
      onChange(
        (value.slice(0, index) + digits)
          .replace(/\D/g, '')
          .slice(0, OTP_LENGTH),
      )
      focusIndex(index + digits.length)
      return
    }
    setDigit(index, digits)
    focusIndex(index + 1)
  }

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (value[index]) {
        onChange(value.slice(0, index) + value.slice(index + 1))
      } else if (index > 0) {
        onChange(value.slice(0, index - 1) + value.slice(index))
        focusIndex(index - 1)
      }
    } else if (e.key === 'ArrowLeft') {
      focusIndex(index - 1)
    } else if (e.key === 'ArrowRight') {
      focusIndex(index + 1)
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const digits = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, OTP_LENGTH)
    if (!digits) return
    onChange(digits)
    focusIndex(digits.length)
  }

  return (
    <div className="flex justify-center gap-2">
      {Array.from({ length: OTP_LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(el) => {
            inputsRef.current[index] = el
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          autoFocus={autoFocus && index === 0}
          maxLength={OTP_LENGTH}
          disabled={disabled}
          value={value[index] ?? ''}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          aria-label={`Digit ${index + 1}`}
          className={cn(
            'border-input text-foreground size-11 rounded-md border bg-transparent text-center text-lg font-semibold shadow-xs transition-colors outline-none',
            'focus:border-ring focus:ring-ring/50 focus:ring-[3px]',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        />
      ))}
    </div>
  )
}
