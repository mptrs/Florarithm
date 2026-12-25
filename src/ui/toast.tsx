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

/** What can still be done about it. */
type Action = { label: string; onPress: () => void }

type Toast = { id: string; message: string; tone: 'done' | 'warning'; action?: Action; link?: Link }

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
 *  that can be taken back or looked at, because deciding to takes a moment.
 *
 *  When to: something gone that can come back is done at once, with Undo here.
 *  Something gone for good is asked first. A change you cannot see from where
 *  you are is said plainly, and one you can see is not said at all.
 *
 *  A bare function is its Undo. */
export function showToast(
  message: string,
  tone: Toast['tone'] = 'done',
  action?: Action | (() => void),
  link?: Link,
): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const offer = typeof action === 'function' ? { label: 'Undo', onPress: action } : action
  toasts = [...toasts, { id, message, tone, action: offer, link }]
  emit()
  setTimeout(() => dismiss(id), tone === 'warning' || offer || link ? 7000 : 2600)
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
        // Over a sheet as well: one can still be up when the news comes.
        'pointer-events-none fixed inset-x-0 z-60 flex flex-col items-center gap-2 px-4',
        // Above the tab bar on a phone, above nothing in particular on a desktop.
        'bottom-over-bar md:right-6 md:bottom-6 md:left-auto md:items-end md:px-0',
      )}
    >
      {current.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'warning' ? 'alert' : 'status'}
          className={cn(
            'flex items-center gap-2 rounded-md bg-board px-4 py-3 text-body font-medium text-on-board shadow-lg outline outline-board-edge',
            'animate-toast-in',
          )}
        >
          <Icon name={toast.tone === 'warning' ? 'alert' : 'check'} size={16} className="shrink-0" />
          <span className="min-w-0 text-pretty">{toast.message}</span>
          {toast.action ? (
            <button
              type="button"
              onClick={() => {
                toast.action?.onPress()
                dismiss(toast.id)
              }}
              className="pointer-events-auto -my-3 -mr-4 min-h-touch shrink-0 px-4 font-semibold text-sun focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sun"
            >
              {toast.action.label}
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
