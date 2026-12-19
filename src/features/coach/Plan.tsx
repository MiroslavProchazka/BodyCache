import { useMemo, useState } from 'react'
import { useQuery } from '@evolu/react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, ChevronRight, TrendingUp } from 'lucide-react'
import { allGyms } from '@/evolu/queries'
import type { ExerciseRow } from '@/evolu/rows'
import { BODY_PARTS, type ExerciseType } from '@/evolu/schema'
import { humanize } from '@/shared/utils/bodyParts'
import { dayKey } from '@/shared/utils/dates'
import { useUnits } from '@/shared/units/UnitsContext'
import { Button } from '@/shared/components/Button'
import { useActiveWorkout } from '../workouts/useActiveWorkout'
import { useWorkoutStart } from '../workouts/useWorkoutStart'
import { readRule } from '../workouts/progression'
import { nextSlot, summary, type Data } from './data'
import { adjustment, recommend, type Visit } from './model'
import { card, caption, field, label, heading, type Save } from './ui'

export function Plan({
  data,
  save,
  sets,
  exercises,
  now,
  check,
}: {
  data: Data
  save: Save
  sets: readonly Visit[]
  exercises: readonly ExerciseRow[]
  now: Date
  check: () => void
}) {
  const gyms = useQuery(allGyms)
  const { unit } = useUnits()
  const active = useActiveWorkout()
  const navigate = useNavigate()
  const start = useWorkoutStart()
  const [starting, setStarting] = useState(false)
  const [part, setPart] = useState('')
  const [gym, setGym] = useState(data.gym)
  const [minutes, setMinutes] = useState(data.minutes)
  const reasons = adjustment(data.days, now)
  const [light, setLight] = useState(reasons.length > 0)
  const [hidden, setHidden] = useState<string[]>([])
  const reading = data.days[dayKey(now)]
  const missingGym = gym && !gyms.some((g) => g.id === gym)
  const { choices, count } = useMemo(
    () =>
      recommend(exercises, sets, { ...data, gym, minutes }, now, light, part, unit, (ex) =>
        readRule(ex.id, ex.type as ExerciseType),
      ),
    [exercises, sets, data, gym, minutes, now, light, part, unit],
  )
  const selected = choices.filter((c) => !hidden.includes(c.exercise.id))
  const slot = data.calendar && nextSlot(data.calendar, minutes, now)
  async function begin() {
    if (!selected.length || starting) return
    setStarting(true)
    const id = await start(async () =>
      selected.map((c) => ({ exerciseId: c.exercise.id, supersetGroup: null, sets: c.sets })),
    )
    if (id) navigate('/workout')
    else setStarting(false)
  }
  return (
    <>
      <button
        className="flex min-h-touch w-full items-center justify-between gap-2 rounded-control bg-accent/10 p-3 text-left"
        onClick={check}
      >
        <span>
          <span className="block text-caption font-bold text-accent">
            {reading ? 'Today’s check-in' : 'Add a check-in'}
          </span>
          <span className="text-sm text-soft">
            {reading ? summary(reading) : 'Use sleep, readiness or calendar data'}
          </span>
        </span>
        <ChevronRight className="shrink-0 text-accent" size={18} />
      </button>
      <section className={card + ' space-y-3'}>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Time available
            <select
              className={field}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
            >
              {[15, 30, 45, 60, 75, 90].map((t) => (
                <option key={t} value={t}>
                  {t} min
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Focus
            <select
              className={field}
              value={part}
              onChange={(e) => {
                setPart(e.target.value)
                setHidden([])
              }}
            >
              <option value="">Mixed</option>
              {BODY_PARTS.map((p) => (
                <option key={p} value={p}>
                  {humanize(p)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {gyms.length > 0 || gym ? (
          <label className={label}>
            Gym
            <select
              className={field}
              value={gym}
              onChange={(e) => {
                setGym(e.target.value)
                setHidden([])
              }}
            >
              <option value="">All locations</option>
              {missingGym && <option value={gym}>Unavailable</option>}
              {gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {(gym !== data.gym || minutes !== data.minutes) && (
          <button
            className="min-h-touch text-sm font-bold text-accent"
            onClick={() => save({ ...data, gym, minutes }, 'Time and gym saved.')}
          >
            Remember time and gym
          </button>
        )}
        {data.calendar && (
          <div className="flex items-start gap-2 rounded-control bg-inset p-3 text-sm">
            <CalendarDays className="shrink-0 text-accent" size={18} />
            <div>
              {slot
                ? 'Next gap · ' +
                  slot.toLocaleString('en-GB', {
                    weekday: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : data.calendar.until <= +now
                  ? 'Calendar expired. Import a new snapshot.'
                  : 'No matching gap before the snapshot ends.'}
              <p className={caption}>
                07:00–21:00 · Snapshot from {dayKey(new Date(data.calendar.from))}. Nothing booked.
              </p>
            </div>
          </div>
        )}
        <div className="flex rounded-control bg-inset p-1">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              className="min-h-touch flex-1 rounded-xl text-sm font-semibold text-muted aria-pressed:bg-surface aria-pressed:text-white"
              aria-pressed={light === value}
              onClick={() => setLight(value)}
            >
              {value ? 'Short & easy' : 'Standard'}
            </button>
          ))}
        </div>
        {reasons.length > 0 && (
          <p className={caption}>
            {reasons.join(' and ')} below your recent average. Short &amp; easy starts with one set
            per exercise and holds increases.
          </p>
        )}
      </section>
      <section className={card + ' space-y-3'}>
        <h2 className={heading}>Suggested workout</h2>
        {missingGym ? (
          <p>Choose an available gym.</p>
        ) : choices.length ? (
          <>
            <p className={caption}>
              {count
                ? 'Based on ' +
                  count +
                  ' similar training ' +
                  (count === 1 ? 'day' : 'days') +
                  ' in 12 weeks.'
                : 'Starting from your saved exercises.'}{' '}
              {part ? 'Your focus comes first.' : 'Recently trained areas come later.'} Uncheck
              anything to skip it.
            </p>
            {choices.map(({ exercise: ex, reason, detail, increased }) => (
              <label
                key={ex.id}
                className="flex min-h-touch items-center gap-3 border-t border-divider pt-3"
              >
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-accent"
                  checked={!hidden.includes(ex.id)}
                  onChange={(e) =>
                    setHidden(
                      e.target.checked ? hidden.filter((x) => x !== ex.id) : [...hidden, ex.id],
                    )
                  }
                />
                <span className="min-w-0 break-words">
                  <span className="block font-bold">{ex.name}</span>
                  <span className="block text-sm tnum text-soft">{detail}</span>
                  <span className="text-caption text-muted">
                    {[gyms.find((g) => g.id === ex.gymId)?.name, reason]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {increased && (
                    <span className="flex items-center gap-1 text-caption text-accent">
                      <TrendingUp size={14} />
                      Your progression rule
                    </span>
                  )}
                </span>
              </label>
            ))}
            <details className={caption}>
              <summary className="min-h-touch cursor-pointer py-3 font-semibold text-accent">
                How this works
              </summary>
              Training days are matched by weekday, recency and available sleep, HRV and readiness.
              Short &amp; easy is suggested when sleep is at least 60 minutes or readiness at least
              10 points below your 28-day average, with at least three readings. Standard uses up to
              three normal sets and only increases targets after two comparable visits under your
              saved progression rule. Duration is an estimate. Review targets before logging.
            </details>
          </>
        ) : (
          <>
            <p className={caption}>
              No saved strength or bodyweight exercises match. Change the focus or add exercises
              from the library.
            </p>
            <Button fullWidth variant="outline" onClick={() => navigate('/library')}>
              Open library
            </Button>
          </>
        )}
        {active ? (
          <Button fullWidth onClick={() => navigate('/workout')}>
            Resume current workout
          </Button>
        ) : !missingGym && choices.length > 0 ? (
          <Button fullWidth disabled={starting || !selected.length} onClick={begin}>
            {starting ? 'Starting…' : 'Start selected · ' + selected.length}
          </Button>
        ) : null}
      </section>
    </>
  )
}
