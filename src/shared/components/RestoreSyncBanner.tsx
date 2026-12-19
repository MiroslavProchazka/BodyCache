import { useState } from 'react'
import { Info, X } from 'lucide-react'
import { relayEnabled } from '@/evolu/evolu'
import { clearRestoreFlag, isRecentlyRestored } from '@/features/settings/restoreState'
import { useOnlineStatus } from '@/shared/utils/useOnlineStatus'

/** Connectivity is a hint. Evolu doesn't report relay delivery or completion. */
export function RestoreSyncBanner() {
  const online = useOnlineStatus()
  const [visible, setVisible] = useState(() => isRecentlyRestored())

  if (!visible) return null

  const dismiss = () => {
    clearRestoreFlag()
    setVisible(false)
  }

  return (
    <div className="mx-auto w-full max-w-md px-gutter pt-3">
      <div className="flex items-start gap-2 rounded-control border border-divider bg-surface p-3">
        <Info size={18} aria-hidden="true" className="mt-0.5 flex-none text-accent" />
        <div role="status" className="min-w-0 flex-1">
          <div className="text-control font-semibold">Recovery phrase applied</div>
          <p className="mt-1 text-sm text-muted">
            {!relayEnabled
              ? 'Sync is off. To restore your exercises and history, import a backup from Settings.'
              : online
                ? 'Keep BodyCache open. Data available on the relay may appear here. Sync cannot be verified.'
                : 'You’re offline. Reconnect and keep BodyCache open to retrieve any data available on the relay.'}{' '}
            Photos stay on their original device.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss recovery notice"
          className="-mr-2 -mt-2 flex h-touch w-touch flex-none items-center justify-center rounded-full text-muted active:text-white"
        >
          <X size={18} />
        </button>
      </div>
    </div>
  )
}
