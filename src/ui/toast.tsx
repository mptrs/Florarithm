/**
 * A word after the fact.
 *
 * Saving a plant navigates away immediately — back to the page it belongs
 * on, same as every other confirm-and-leave action here — so the confirmation
 * can't live in the screen that triggered it; that component is gone a
 * moment later. It lives at the shell instead, the one thing that survives
 * every route change, and outlives whichever screen asked for it.
 */

import { useSyncExternalStore } from 'react'
import { cn } from '~/lib/cn'
import { Icon } from './Icon'

/** Where the news can be seen. */
type Link = { label: string; href: string }

type Toast = { id: string; message: string; tone: 'done' | 'warning'; undo?: () => void; link?: Link }

let toasts: readonly Toast[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Up on screen for a couple of seconds, then gone — nothing to dismiss. A
 *  warning stays longer: it is news, where the rest only confirms. So does one
 *  that can be taken back or looked at, because deciding to takes a moment. */
export function showToast(message: string, tone: Toast['tone'] = 'done', undo?: () => void, link?: Link): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  toasts = [...toasts, { id, message, tone, undo, link }]
  emit()
  setTimeout(() => dismiss(id), tone === 'warning' || undo || link ? 7000 : 2600)
}

function dismiss(id: string): void {
  toasts = toasts.filter((toast) => toast.id !== id)
  emit()
}

export function ToastHost() {
  const current = useSyncExternalStore(subscribe, () => toasts)

  if (current.length === 0) return null

  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4',
        // Above the tab bar on a phone, above nothing in particular on a desktop.
        'bottom-over-bar md:right-6 md:bottom-6 md:left-auto md:items-end md:px-0',
      )}
    >
      {current.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'warning' ? 'alert' : 'status'}
          className={cn(
            'flex items-center gap-2 rounded-md bg-board px-4 py-3 text-body font-medium text-paper shadow-lg',
            'animate-toast-in',
          )}
        >
          <Icon name={toast.tone === 'warning' ? 'alert' : 'check'} size={16} className="shrink-0" />
          <span className="min-w-0 text-pretty">{toast.message}</span>
          {toast.undo ? (
            <button
              type="button"
              onClick={() => {
                toast.undo?.()
                dismiss(toast.id)
              }}
              className="pointer-events-auto -my-3 -mr-4 min-h-touch px-4 font-semibold text-sun focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sun"
            >
              Undo
            </button>
          ) : null}
          {toast.link ? (
            <a
              href={toast.link.href}
              onClick={() => dismiss(toast.id)}
              className="pointer-events-auto -my-3 -mr-4 flex min-h-touch shrink-0 items-center px-4 font-semibold text-sun focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sun"
            >
              {toast.link.label}
            </a>
          ) : null}
        </div>
      ))}
    </div>
  )
}
