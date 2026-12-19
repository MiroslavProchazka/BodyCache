import { useEffect, useState } from 'react'
import {
  activeElapsedSec,
  formatDurationSec,
  type ElapsableSession,
} from '@/shared/utils/workoutStats'

/** Only this text needs to tick. Once minutes are shown, skip redundant seconds. */
export function WorkoutElapsed({ session }: { session: ElapsableSession }) {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (session.status !== 'active') return
    const start = Date.parse(session.resumedAt ?? session.startedAt ?? '')
    if (!Number.isFinite(start)) return
    let timeout: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timeout)
      const ms = (session.pausedTotalSec ?? 0) * 1000 + Math.max(0, Date.now() - start)
      const step = ms < 60000 ? 1000 : 60000
      timeout = setTimeout(update, step - (ms % step))
      refresh((n) => n + 1)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', update)
    }
  }, [session.status, session.resumedAt, session.startedAt, session.pausedTotalSec])
  return <>{formatDurationSec(activeElapsedSec(session))}</>
}
