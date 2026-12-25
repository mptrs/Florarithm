/**
 * A label over a control, and a line under it that explains a rule. For the
 * boxed face of `SuggestField`; everything written in a sheet is on a line, in
 * `lines.tsx`.
 */

import type { ReactNode } from 'react'
import { cn } from '~/lib/cn'

export function Label({
  children,
  htmlFor,
  id,
}: {
  children: ReactNode
  htmlFor?: string
  id?: string
}) {
  return (
    <label id={id} htmlFor={htmlFor} className="text-label text-ink-muted">
      {children}
    </label>
  )
}

export function Field({
  label,
  hint,
  htmlFor,
  labelId,
  className,
  children,
}: {
  label?: string
  /** One line under the control explaining a rule, not repeating the label. */
  hint?: ReactNode
  htmlFor?: string
  /** For a control `<label for>` cannot reach — a button, say — which names
   *  itself with `aria-labelledby` pointing back here instead. */
  labelId?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? <Label id={labelId} htmlFor={htmlFor}>{label}</Label> : null}
      {children}
      {hint ? <p className="text-[0.9375rem] leading-5 text-ink-muted">{hint}</p> : null}
    </div>
  )
}
