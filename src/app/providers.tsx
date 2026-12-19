import { Suspense } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { EvoluContext } from '@evolu/react'
import { evolu } from '@/evolu/evolu'
import { UnitsProvider } from '@/shared/units/UnitsContext'
import { ToastProvider } from '@/shared/components/Toast'
import { RestTimerProvider } from '@/shared/rest/RestTimerContext'
import { RootGate } from './RootGate'

export function Providers() {
  return (
    <EvoluContext.Provider value={evolu}>
      <UnitsProvider>
        <ToastProvider>
          <RestTimerProvider>
            <BrowserRouter>
              {/* The root gate reads the profile (a Suspense-suspending query),
                  so it needs a boundary above it before the app shell mounts. */}
              <Suspense
                fallback={
                  <div className="flex min-h-dvh items-center justify-center bg-ink text-faint">
                    Loading…
                  </div>
                }
              >
                <RootGate />
              </Suspense>
            </BrowserRouter>
          </RestTimerProvider>
        </ToastProvider>
      </UnitsProvider>
    </EvoluContext.Provider>
  )
}
