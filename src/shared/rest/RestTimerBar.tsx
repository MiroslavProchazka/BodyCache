import { Plus, Timer, X } from 'lucide-react'
import { formatDuration } from '@/shared/utils/units'
import { useRestCountdown } from './useRestCountdown'
import { useRestTimer } from './RestTimerContext'

export function RestTimerBar() {
  const { skip, addTime } = useRestTimer()
  const { remaining, total } = useRestCountdown()
  if (remaining == null) return null

  const done = remaining === 0
  const pct = done ? 100 : total > 0 ? Math.min(100, (remaining / total) * 100) : 0

  return (
    <div className="px-gutter py-1">
      <div className="relative flex flex-wrap items-center gap-1 rounded-control bg-surface pl-3 pr-1">
        <div className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-track">
          <div
            className={
              done ? 'h-full bg-success' : 'h-full bg-accent motion-safe:transition-[width]'
            }
            style={{ width: `${pct}%` }}
          />
        </div>
        <span
          role="status"
          className={`flex items-center gap-2 text-control font-semibold ${done ? 'text-success' : 'text-soft'}`}
        >
          <Timer size={17} aria-hidden="true" />
          {done ? 'Rest done' : 'Rest'}
        </span>
        {!done && (
          <span role="timer" className="tnum font-display pl-1 text-lg font-bold">
            {formatDuration(remaining)}
          </span>
        )}
        <div className="ml-auto flex items-center">
          {!done && (
            <button
              type="button"
              aria-label="Add 15 seconds"
              onClick={() => addTime(15)}
              className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-control text-control font-semibold text-accent"
            >
              <Plus size={14} aria-hidden="true" />
              15s
            </button>
          )}
          <button
            type="button"
            onClick={skip}
            aria-label="Skip rest"
            className="flex h-touch w-touch items-center justify-center rounded-control text-muted"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
