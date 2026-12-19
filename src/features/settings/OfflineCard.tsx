import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

/** Only report a completed service worker install. Never take over active tabs. */
export function OfflineCard({ online }: { online: boolean }) {
  const [status, setStatus] = useState('Checking offline files…')
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState('')
  const supported = 'serviceWorker' in navigator
  useEffect(() => {
    if (!supported) return
    let closed = false
    let registration: ServiceWorkerRegistration | undefined
    let worker: ServiceWorker | null = null
    const refresh = () => {
      if (closed) return
      if (registration?.installing && worker !== registration.installing) {
        worker?.removeEventListener('statechange', refresh)
        worker = registration.installing
        worker.addEventListener('statechange', refresh)
      }
      setStatus(
        registration?.waiting
          ? 'Update ready. Finish your workout, then close all BodyCache windows and reopen.'
          : registration?.installing
            ? 'Downloading offline files…'
            : registration?.active
              ? 'Offline app installed'
              : 'Offline files not ready. Reopen online to finish installation.',
      )
    }
    const observe = (r?: ServiceWorkerRegistration) => {
      if (closed) return
      registration?.removeEventListener('updatefound', refresh)
      registration = r
      registration?.addEventListener('updatefound', refresh)
      refresh()
    }
    const read = () => {
      void navigator.serviceWorker
        .getRegistration()
        .then(observe)
        .catch(() => observe())
    }
    read()
    navigator.serviceWorker.addEventListener('controllerchange', read)
    window.addEventListener('focus', read)
    return () => {
      closed = true
      navigator.serviceWorker.removeEventListener('controllerchange', read)
      window.removeEventListener('focus', read)
      registration?.removeEventListener('updatefound', refresh)
      worker?.removeEventListener('statechange', refresh)
    }
  }, [supported])
  const check = async () => {
    setChecking(true)
    setMessage('')
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) throw new Error()
      await registration.update()
      if (!registration.installing && !registration.waiting) setMessage('No new update found.')
    } catch {
      setMessage('Update check unavailable. Try again online.')
    } finally {
      setChecking(false)
    }
  }
  return (
    <div className="mb-5 flex items-start gap-3">
      <Download className="mt-1 shrink-0 text-muted" size={22} aria-hidden />
      <div>
        <p className="font-semibold text-white">Offline access</p>
        <p className="text-caption text-muted">
          {supported ? status : 'Offline installation unavailable in this browser.'}
        </p>
        {supported && online && (
          <button
            type="button"
            className="min-h-touch text-caption font-semibold text-accent"
            disabled={checking}
            onClick={() => void check()}
          >
            {checking ? 'Checking…' : 'Check for updates'}
          </button>
        )}
        {message && <p className="text-caption text-muted">{message}</p>}
      </div>
    </div>
  )
}
