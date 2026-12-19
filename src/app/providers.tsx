import { Suspense } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { EvoluContext } from '@evolu/react'
import { evolu } from '@/evolu/evolu'
import { UnitsProvider } from '@/shared/units/UnitsContext'
import { ToastProvider } from '@/shared/components/Toast'
import { RestTimerProvider } from '@/shared/rest/RestTimerContext'
import { App } from './App'

export function Providers() {
  return (
    <EvoluContext.Provider value={evolu}>
      <UnitsProvider>
        <ToastProvider>
          <RestTimerProvider>
            <BrowserRouter>
              <Suspense
                fallback={
                  <div className="flex min-h-dvh items-center justify-center bg-ink text-faint">
                    Loading…
                  </div>
                }
              >
                <App />
              </Suspense>
            </BrowserRouter>
          </RestTimerProvider>
        </ToastProvider>
      </UnitsProvider>
    </EvoluContext.Provider>
  )
}
