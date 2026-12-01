import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface HeaderSlots {
  left: HTMLElement | null
  right: HTMLElement | null
}

const HeaderSlotContext = createContext<HeaderSlots>({
  left: null,
  right: null,
})

export function HeaderSlotProvider({
  value,
  children,
}: {
  value: HeaderSlots
  children: ReactNode
}) {
  return (
    <HeaderSlotContext.Provider value={value}>
      {children}
    </HeaderSlotContext.Provider>
  )
}

export function HeaderTitle({ children }: { children: ReactNode }) {
  const { left } = useContext(HeaderSlotContext)
  return left ? createPortal(children, left) : null
}

export function HeaderActions({ children }: { children: ReactNode }) {
  const { right } = useContext(HeaderSlotContext)
  return right ? createPortal(children, right) : null
}
