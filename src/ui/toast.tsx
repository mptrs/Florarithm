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

type Toast = { id: string; message: string; tone: 'done' | 'warning' }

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
 *  warning stays longer: it is news, where the rest only confirms. */
export function showToast(message: string, tone: Toast['tone'] = 'done'): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  toasts = [...toasts, { id, message, tone }]
  emit()
  setTimeout(() => {
    toasts = toasts.filter((toast) => toast.id !== id)
    emit()
  }, tone === 'warning' ? 7000 : 2600)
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
            'flex items-center gap-2 rounded-full bg-ink px-4 py-3 text-[0.875rem] font-medium text-paper shadow-lg',
            'animate-toast-in',
          )}
        >
          <Icon name={toast.tone === 'warning' ? 'alert' : 'check'} size={16} className="shrink-0" />
          {toast.message}
        </div>
      ))}
    </div>
  )
}
