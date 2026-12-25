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
import { IconButton } from './Button'

type SheetProps = {
  open: boolean
  onClose: () => void
  /** Announced to screen readers, and shown at the top of the sheet. */
  title: string
  /** Given when this sheet replaced another one's contents rather than opening
   *  on its own: a form swaps in where the action list was, instead of a second
   *  sheet stacking on top of the first. */
  onBack?: () => void
  /** Instead of the title and its cross: the plant itself, on its shelf. */
  head?: ReactNode
  /** The wall and its shelf that a plant's own sheets open on: above the form
   *  on a phone, beside it from `md`. It takes the place of the title. */
  scene?: ReactNode
  /** With a `scene`: the plank, along the whole foot. */
  foot?: ReactNode
  /** Full height on a phone from the start, so a keyboard coming up does not
   *  move what is being typed into. */
  tall?: boolean
  /** Room for a list of plants or drawings rather than a form. */
  wide?: boolean
  children: ReactNode
}

/** The sheets that are up, the one on top last. Escape is for that one only. */
const stack: symbol[] = []

export function Sheet({ open, onClose, title, onBack, head, scene, foot, tall = false, wide = false, children }: SheetProps) {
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
    // Unless a field inside has asked for it already.
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()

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
        className="absolute inset-0 bg-scrim animate-veil-in motion-reduce:animate-none"
      />

      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          'relative w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-paper outline-none',
          scene ? 'sheet-scene' : 'sheet-pad max-h-[90dvh]',
          tall && 'sheet-tall',
          // It rises from the edge it is attached to on a phone, and scales up
          // from the middle once a desktop has centred it.
          'animate-rise-in md:animate-panel-in motion-reduce:animate-none',
          'rounded-t-xl md:rounded-xl md:shadow-xl',
          scene ? 'md:max-w-4xl' : wide ? 'md:max-w-2xl' : 'md:max-w-md',
        )}
      >
        {/* A sheet with a wall at its head has the plant standing where the
            title would be, so its cross lies on the wall. */}
        {scene ? (
          <IconButton
            icon="close"
            label="Close"
            size={22}
            onClick={onClose}
            className="absolute top-2 right-2 z-10 text-ink"
          />
        ) : head ?? (
          <div className="mb-3 flex min-h-touch items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1">
              {onBack ? (
                <IconButton icon="chevronLeft" label="Back" size={22} onClick={onBack} className="-ml-3" />
              ) : null}
              <h2 className="min-w-0 font-display text-[1.625rem] leading-8 font-bold">{title}</h2>
            </div>
            <IconButton icon="close" label="Close" size={22} onClick={onClose} className="-mr-3" />
          </div>
        )}

        {scene ? (
          <>
            <div className="sheet-halves">
              {scene}
              <div className="sheet-form">{children}</div>
            </div>
            {foot}
          </>
        ) : (
          children
        )}
      </div>
    </div>,
    document.body,
  )
}
