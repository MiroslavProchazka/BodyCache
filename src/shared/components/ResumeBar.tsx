import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Dumbbell, Pause } from 'lucide-react'
import { useActiveWorkout } from '@/features/workouts/useActiveWorkout'
import { activeElapsedSec, formatDurationSec } from '@/shared/utils/workoutStats'

/** Resume is a single safe target. Discard stays on the workout screen. */
export function ResumeBar() {
  const navigate = useNavigate()
  const session = useActiveWorkout()
  const [now, setNow] = useState(() => new Date().toISOString())
  const running = session?.status === 'active'
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(new Date().toISOString()), 1000)
    return () => clearInterval(t)
  }, [running])

  if (!session) return null
  const paused = session.status === 'paused'
  const Icon = paused ? Pause : Dumbbell

  return (
    <div className="px-gutter py-2">
      <button
        type="button"
        onClick={() => navigate('/workout')}
        className="flex min-h-touch w-full items-center gap-3 rounded-control border border-divider bg-surface px-3 py-2 text-left text-control font-semibold"
      >
        <Icon size={18} aria-hidden="true" className="flex-none text-accent" />
        <span className="min-w-0 flex-1">
          {paused ? 'Workout paused' : 'Workout in progress'}
          <span className="tnum block text-caption font-medium text-muted">
            {formatDurationSec(activeElapsedSec(session, now))}
          </span>
        </span>
        <span className="flex items-center gap-1 text-accent">
          Resume
          <ArrowRight size={17} aria-hidden="true" />
        </span>
      </button>
    </div>
  )
}
