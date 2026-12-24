import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { showToast } from './ui/toast'
import './styles.css'

const container = document.getElementById('root')
if (!container) throw new Error('No #root element to mount into')

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// A press that writes something does not wait for it to land, so a write that
// fails — a full disk, a database the browser took away — has nobody to tell.
// Silence would look exactly like success.
window.addEventListener('unhandledrejection', (event) => {
  const full = event.reason instanceof DOMException && event.reason.name === 'QuotaExceededError'
  showToast(
    full
      ? 'Not saved: this device is out of storage.'
      : 'Something went wrong, and that may not be saved. Try it again.',
    'warning',
  )
})

// Offline support. Registered after load so it never competes with the first
// paint — which, on the critical path between tapping a sticker and logging a
// watering, is the only thing that matters.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    // Refused in some private windows; the app works the same, online only.
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
  })
}
