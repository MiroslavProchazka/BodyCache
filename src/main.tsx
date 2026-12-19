import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Providers } from './app/providers'

if (typeof window !== 'undefined') {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .getRegistration()
        .then((registration) => registration?.update())
        .catch(() => undefined)
    })
  }

  // After a new deploy, a tab with an older app shell can reference removed
  // lazy chunks. Reload once to fetch the fresh index + chunk map. Skip the
  // reload when offline: the chunk isn't coming back over the network, so
  // reloading would only loop into a blank screen instead of letting the
  // cached shell render.
  window.addEventListener('vite:preloadError', (event) => {
    if (!navigator.onLine || window.location.pathname.startsWith('/workout')) return
    try {
      const key = 'bodycache:preload-retry'
      const last = Number(sessionStorage.getItem(key))
      if (Date.now() - last < 60000) return
      sessionStorage.setItem(key, String(Date.now()))
    } catch {
      return
    }
    event.preventDefault()
    window.location.reload()
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers />
  </StrictMode>,
)
