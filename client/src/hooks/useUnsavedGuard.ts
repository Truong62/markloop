import { useCallback, useEffect, useState } from 'react'
import { useBlocker } from 'react-router'

/**
 * Block navigation while there are unsaved changes, without a confirm prompt —
 * keep the user on the page and bump `shakeKey` so the caller shakes the save
 * bar to prompt Save/Discard.
 */
export function useUnsavedGuard(dirty: boolean) {
  const [shakeKey, setShakeKey] = useState(0)

  const blocker = useBlocker(
    useCallback(
      ({ currentLocation, nextLocation }) =>
        dirty &&
        (currentLocation.pathname !== nextLocation.pathname ||
          currentLocation.search !== nextLocation.search),
      [dirty],
    ),
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    blocker.reset()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShakeKey((n) => n + 1)
  }, [blocker])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  return { shakeKey }
}
