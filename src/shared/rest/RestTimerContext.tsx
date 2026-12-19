import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { CountdownContext } from './useRestCountdown'

export const REST_PRESETS = [60, 90, 120, 180] as const
const STORAGE_KEY = 'bodycache:rest'
const DEFAULT_REST = 90

interface RestTimerValue {
  readonly defaultSec: number
  readonly setDefaultSec: (sec: number) => void
  readonly start: (sec?: number) => void
  readonly skip: () => void
  readonly addTime: (delta: number) => void
}

interface Deadline {
  endsAt: number
  total: number
}
const RestTimerContext = createContext<RestTimerValue | null>(null)

function readDefault() {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY))
    return Number.isSafeInteger(stored) && stored > 0 ? stored : DEFAULT_REST
  } catch {
    return DEFAULT_REST
  }
}

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [defaultSec, setDefault] = useState(readDefault)
  const [timer, setTimer] = useState<Deadline | null>(null)
  const skip = useCallback(() => setTimer(null), [])
  const value = useMemo<RestTimerValue>(
    () => ({
      defaultSec,
      skip,
      setDefaultSec(sec) {
        if (!Number.isSafeInteger(sec) || sec <= 0) return
        setDefault(sec)
        try {
          window.localStorage.setItem(STORAGE_KEY, String(sec))
        } catch {
          /* Tab only. */
        }
      },
      start(sec = defaultSec) {
        if (!Number.isSafeInteger(sec) || sec <= 0) return
        setTimer({ endsAt: Date.now() + sec * 1000, total: sec })
      },
      addTime(delta) {
        const now = Date.now()
        setTimer(
          (current) =>
            current && {
              endsAt: Math.max(now, current.endsAt + delta * 1000),
              total: Math.max(0, current.total + delta),
            },
        )
      },
    }),
    [defaultSec, skip],
  )
  return (
    <RestTimerContext.Provider value={value}>
      <Countdown timer={timer} skip={skip}>
        {children}
      </Countdown>
    </RestTimerContext.Provider>
  )
}

/** Only the bar subscribes to ticks. Use a wall-clock deadline so backgrounding
 * a tab or suspending the phone never extends a rest period. */
function Countdown({
  timer,
  skip,
  children,
}: {
  timer: Deadline | null
  skip: () => void
  children: ReactNode
}) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!timer) return
    let timeout: ReturnType<typeof setTimeout>
    let done = false
    const update = () => {
      if (done) return
      clearTimeout(timeout)
      const ms = timer.endsAt - Date.now()
      if (ms > 0) timeout = setTimeout(update, ms % 1000 || 1000)
      else {
        done = true
        try {
          navigator.vibrate?.([120, 60, 120])
        } catch {
          /* Optional. */
        }
        timeout = setTimeout(skip, 4000)
      }
      tick((n) => n + 1)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', update)
    }
  }, [timer, skip])
  const remaining = timer ? Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000)) : null
  const total = timer?.total ?? 0
  const value = useMemo(() => ({ remaining, total }), [remaining, total])
  return <CountdownContext.Provider value={value}>{children}</CountdownContext.Provider>
}

export const useRestTimer = (): RestTimerValue => {
  const ctx = useContext(RestTimerContext)
  if (!ctx) throw new Error('useRestTimer must be used within a RestTimerProvider')
  return ctx
}
