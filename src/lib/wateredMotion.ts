/**
 * The one movement of "Watered today" on the Today screen: a ticked row
 * leaving its column for the line. The list under the line opens without any.
 *
 * Drawn with the Web Animations API on top of a page that is already laid out,
 * so nothing here decides where a row ends up. With reduced motion asked for,
 * it does not move.
 */

import { useLayoutEffect, type RefObject } from 'react'

/** How long a ticked row stays where it is, so the tick is seen and a slip is
 *  one press to take back. */
const LINGER = 700
const TRAVEL = 450
const EASE = 'cubic-bezier(0.2, 0.8, 0.24, 1)'

/** Marks the line a ticked row travels to. */
export const WATERED_LINE = 'data-watered-line'

function still(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** A copy of the row glides to the line and fades, while the row itself closes
 *  up and the ones under it move into its place. Returns how to call it off. */
function leave(row: HTMLElement, done: () => void): (() => void) | undefined {
  const line = document.querySelector(`[${WATERED_LINE}]`)
  // A row that is folded away has nowhere to travel from.
  if (still() || !line || row.offsetParent === null) {
    done()
    return
  }

  const from = row.getBoundingClientRect()
  const to = line.getBoundingClientRect()
  const ghost = row.cloneNode(true) as HTMLElement
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    margin: '0',
    zIndex: '30',
    pointerEvents: 'none',
  })
  document.body.append(ghost)

  const timing = { duration: TRAVEL, easing: EASE, fill: 'forwards' as const }
  ghost.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px)`, opacity: 0 },
    ],
    timing,
  )
  Object.assign(row.style, { visibility: 'hidden', overflow: 'hidden' })
  const close = row.animate([{ height: `${from.height}px` }, { height: '0px' }], timing)
  close.onfinish = done

  return () => {
    close.onfinish = null
    close.cancel()
    ghost.remove()
    Object.assign(row.style, { visibility: '', overflow: '' })
  }
}

/** Sends a row to "Watered today" a moment after its watering. `entry` is that
 *  watering's id, so one taken back and logged again travels again. */
export function useLeaving(
  row: RefObject<HTMLElement | null>,
  entry: string | null,
  gone: boolean,
  onGone: (entry: string) => void,
): void {
  useLayoutEffect(() => {
    if (entry === null || gone) return
    let callOff: (() => void) | undefined
    const timer = setTimeout(() => {
      if (row.current) callOff = leave(row.current, () => onGone(entry))
    }, LINGER)
    return () => {
      clearTimeout(timer)
      callOff?.()
    }
    // `onGone` is a new function on every render; the wait must not restart.
  }, [entry, gone]) // eslint-disable-line react-hooks/exhaustive-deps
}
