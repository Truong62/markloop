import type { PinStatus } from '@/services/pinService'

export const LIFECYCLE: { status: PinStatus; label: string }[] = [
  { status: 'OPEN', label: 'lifecycle.open' },
  { status: 'IN_PROGRESS', label: 'lifecycle.in_progress' },
  { status: 'APPLIED', label: 'lifecycle.applied' },
  { status: 'VERIFIED', label: 'lifecycle.verified' },
]

export type PinAction = {
  to: PinStatus
  label: string
  variant: 'default' | 'outline'
  className?: string
}

export const NEXT_ACTIONS: Record<PinStatus, PinAction[]> = {
  OPEN: [
    {
      to: 'IN_PROGRESS',
      label: 'projectDetail.actions.start',
      variant: 'default',
    },
  ],
  IN_PROGRESS: [
    {
      to: 'APPLIED',
      label: 'projectDetail.actions.markApplied',
      variant: 'default',
    },
  ],
  APPLIED: [
    {
      to: 'VERIFIED',
      label: 'projectDetail.actions.approveCorrect',
      variant: 'default',
      className:
        'bg-success/15 text-success hover:bg-success/25 border-transparent',
    },
    {
      to: 'REOPENED',
      label: 'projectDetail.actions.reopen',
      variant: 'outline',
    },
  ],
  VERIFIED: [
    {
      to: 'REOPENED',
      label: 'projectDetail.actions.reopen',
      variant: 'outline',
    },
  ],
  REOPENED: [
    {
      to: 'IN_PROGRESS',
      label: 'projectDetail.actions.start',
      variant: 'default',
    },
  ],
}

export interface PinPerms {
  isOwner: boolean
  canEditWork: boolean
  isAuthor: boolean
  // True when the pin has no author account (guest pin, pin.authorId == null).
  isGuestPin: boolean
}
// Mirrors the server's pin.service updateStatus rules — keep consistent.
export function canDoStatus(to: PinStatus, p: PinPerms): boolean {
  // VERIFIED: the author signs off; for guest pins (no author account) the owner may.
  if (to === 'VERIFIED') return p.isAuthor || (p.isGuestPin && p.isOwner)
  if (to === 'REOPENED') return p.isAuthor || p.isOwner
  return p.canEditWork
}

export type FeedbackFilter = 'all' | 'unapplied' | 'applied' | 'resolved'

export const isUnapplied = (s: PinStatus) =>
  s === 'OPEN' || s === 'IN_PROGRESS' || s === 'REOPENED'
export const isResolved = (s: PinStatus) => s === 'VERIFIED'

export function matchFeedbackFilter(status: PinStatus, f: FeedbackFilter) {
  if (f === 'all') return true
  if (f === 'unapplied') return isUnapplied(status)
  if (f === 'applied') return status === 'APPLIED'
  return isResolved(status)
}
