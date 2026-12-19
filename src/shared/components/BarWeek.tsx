export interface BarWeekDay {
  readonly label: string
  readonly value: number
  readonly active: boolean
  readonly isToday: boolean
}

interface BarWeekProps {
  days: readonly BarWeekDay[]
  trackPx?: number
  className?: string
}

const REST_PX = 6
const MIN_ACTIVE_PX = 12
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** Monday first. A completed session still counts on a day without lifted weight. */
export function BarWeek({ days, trackPx = 84, className = '' }: BarWeekProps) {
  const max = Math.max(...days.map((d) => d.value), 0)

  return (
    <ol
      aria-label="Weekly training"
      className={['flex items-end justify-between gap-2', className].join(' ')}
    >
      {days.map((d, i) => {
        const height = d.active
          ? MIN_ACTIVE_PX + (max > 0 ? Math.round((d.value / max) * (trackPx - MIN_ACTIVE_PX)) : 0)
          : REST_PX
        return (
          <li
            key={i}
            aria-current={d.isToday ? 'date' : undefined}
            className="flex flex-1 flex-col items-center gap-2"
          >
            <span className="sr-only">
              {weekdays[i]}, {d.active ? 'trained' : 'no workout'}
            </span>
            <div aria-hidden="true" className="flex w-full items-end" style={{ height: trackPx }}>
              <span
                className={[
                  'w-full rounded-lg',
                  d.active ? 'bg-accent' : 'bg-track',
                  d.isToday && !d.active
                    ? 'outline-dashed outline-1 outline-offset-2 outline-faint'
                    : '',
                ].join(' ')}
                style={{ height }}
              />
            </div>
            <span
              aria-hidden="true"
              className={
                d.isToday
                  ? 'text-caption font-bold text-white'
                  : 'text-caption font-semibold text-muted'
              }
            >
              {d.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
