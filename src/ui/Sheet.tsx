/**
 * The sheet.
 *
 * It rises from the bottom on a phone, because that is where a thumb is, and
 * becomes a centred panel from `md` up, because a desktop window has no bottom
 * edge worth reaching for. Same component, same content, one breakpoint.
 *
 * Rendered into the body rather than where it is written. A sheet opened from
 * inside another one — new sachets, from the chore that asks for them — was
 * otherwise a child of the first panel, whose entrance animation gives it a
 * transform: a `fixed` box inside a transformed one is fixed to that box, so
 * the second sheet was clipped to the first one's size.
 */

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '~/lib/cn'
import { Icon } from './Icon'

type SheetProps = {
  open: boolean
  onClose: () => void
  /** Announced to screen readers, and shown at the top of the sheet. */
  title: string
  /** Given when this sheet replaced another one's contents rather than opening
   *  on its own: a form swaps in where the action list was, instead of a second
   *  sheet stacking on top of the first. */
  onBack?: () => void
  children: ReactNode
}

/** The sheets that are up, the one on top last. Escape is for that one only. */
const stack: symbol[] = []

export function Sheet({ open, onClose, title, onBack, children }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null)

  // Read through a ref, so the effect below runs when the sheet opens and not
  // whenever the screen behind it draws again. A parent hands over a new
  // function each time, and every write to the store — a sync landing, say —
  // took the focus out of the field being typed in and lost what was typed.
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      // A list open inside the sheet closes first: Escape there is taken, and
      // the sheet — with everything typed into it — stays.
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (stack.at(-1) === self) close.current()
    }

    const self = Symbol(title)
    stack.push(self)

    // Stop the page behind from scrolling while the sheet is up.
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    panel.current?.focus()

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
      stack.splice(stack.indexOf(self), 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-scrim backdrop-blur-sm animate-veil-in motion-reduce:animate-none"
      />

      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          'relative max-h-[88vh] w-full overflow-y-auto bg-surface outline-none',
          // It rises from the edge it is attached to on a phone, and scales up
          // from the middle once a desktop has centred it.
          'animate-rise-in md:animate-panel-in motion-reduce:animate-none',
          // The device inset adds to the resting padding rather than replacing
          // it — `safe-bottom` alone would leave the last row flush with the
          // edge on a phone with no home-indicator inset to speak of.
          'rounded-t-[1.625rem] border-t border-line px-4 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+--spacing(6))]',
          'md:max-w-lg md:rounded-xl md:border md:px-6 md:pb-[calc(env(safe-area-inset-bottom,0px)+--spacing(6))]',
        )}
      >
        <div className="mx-auto h-1 w-9 rounded-full bg-line-strong md:hidden" />

        {/* Back on the left, close on the right, title centred between them —
            so the title stays put as the sheet swaps its contents. */}
        <div className="mt-3 mb-2 flex items-center justify-between gap-2">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="-ml-3 warm flex size-touch items-center justify-center rounded-full text-ink-muted active:opacity-70 hover:bg-sunk hover:text-ink"
            >
              <Icon name="chevronLeft" size={23} />
            </button>
          ) : (
            <span className="size-touch" />
          )}
          <h2 className="font-display text-[1.625rem] leading-8 font-medium">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-3 warm flex size-touch items-center justify-center rounded-full text-ink-muted active:opacity-70 hover:bg-sunk hover:text-ink"
          >
            <Icon name="close" size={22} />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body,
  )
}
