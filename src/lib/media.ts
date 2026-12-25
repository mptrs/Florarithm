import { useCallback, useSyncExternalStore } from 'react'

/** Whether a media query holds, kept up as the window changes. For the screens
 *  whose phone and desktop are two arrangements, not one that stretches. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

/** `md` and up: the rail instead of the tab bar. */
export const useWide = () => useMedia('(min-width: 48rem)')
