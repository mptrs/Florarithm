/**
 * The small shared pieces every screen is built from: the page's own margins,
 * a title, and what a screen says when it has nothing to show.
 */

import type { ReactNode } from 'react'
import { cn } from '~/lib/cn'
import { Thing } from './shelf'

/** The margins of a screen that is text and rows rather than a scene. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('w-full px-4 pt-6 pb-8 md:px-8 md:pt-8 md:pb-12 xl:px-12', className)}>{children}</div>
  )
}

export function ScreenTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h1 className={cn('min-w-0 font-display text-[2.25rem] leading-[1.12] font-bold tracking-[-0.01em] break-words md:text-[2.75rem]', className)}>
      {children}
    </h1>
  )
}

export function PartTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('font-display text-title', className)}>{children}</h2>
}

/**
 * What a screen shows when it has nothing to show. Never a blank page: an empty
 * collection is a state, not an error — an empty pot on a shelf, and what to
 * do about it.
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="max-w-md">
      <div className="flex h-28 items-end justify-center rounded-t-lg bg-wall">
        <Thing name="empty" width={64} />
      </div>
      <div className="wood" />
      <h2 className="mt-4 font-display text-title">{title}</h2>
      <p className="mt-1 text-body text-ink-muted text-pretty">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

/** A hairline-separated list. Rows supply their own padding. */
export function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('border-t border-line', className)}>{children}</div>
}
