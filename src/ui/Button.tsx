/**
 * The button, for the few places that are not a shelf: an empty screen, a form
 * inside a page, a question.
 *
 * Three looks and no boxes. `wood` is a short plank with its two nails, the
 * one thing to do here. `link` is an underlined word, everything else. `danger`
 * is the same word in the brown of a warning, for what cannot be taken back.
 * Look is chosen with `variant` — `className` is for placement only.
 */

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '~/lib/cn'
import { Icon, type IconName } from './Icon'

export type ButtonVariant = 'wood' | 'link' | 'danger'

const LINK =
  'text-body underline decoration-line-strong decoration-[1.5px] underline-offset-[5px] hover:decoration-current'

const VARIANTS: Record<ButtonVariant, string> = {
  wood: 'plank warmwood min-h-control w-auto rounded-sm px-8',
  link: cn(LINK, 'text-ink'),
  danger: cn(LINK, 'font-semibold text-warn'),
}

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf'

export function Button({
  variant = 'link',
  icon,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  icon?: IconName
  children?: ReactNode
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-touch items-center justify-center gap-2 rounded-sm active:opacity-70',
        'disabled:pointer-events-none disabled:opacity-40',
        FOCUS,
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon ? <Icon name={icon} size={18} /> : null}
      {children}
    </button>
  )
}

/** A thin line drawing that looks something up, corrects it or closes it. No
 *  ground of its own, and still 44px to press. */
export function IconButton({
  icon,
  label,
  size = 20,
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: number }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'warm inline-flex size-touch shrink-0 items-center justify-center rounded-md text-ink-muted active:opacity-70',
        'hover:bg-sunk hover:text-ink disabled:pointer-events-none disabled:opacity-40',
        FOCUS,
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  )
}
