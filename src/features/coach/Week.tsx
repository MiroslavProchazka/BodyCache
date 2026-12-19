import { useState } from 'react'
import type { ExerciseRow } from '@/evolu/rows'
import { useUnits } from '@/shared/units/UnitsContext'
import { formatVolume, formatWeight } from '@/shared/utils/units'
import { Button } from '@/shared/components/Button'
import { card, caption, field, label, heading, type Save } from './ui'
import { adjustment, weekReport, type Visit } from './model'
import type { Data } from './data'
import { startOfWeek } from '../workouts/weeklyMomentum'
import { dayKey } from '@/shared/utils/dates'
import { offset } from './data'

export function Week({
  sets,
  now,
  data,
  save,
  exercises,
}: {
  sets: readonly Visit[]
  now: Date
  data: Data
  save: Save
  exercises: readonly ExerciseRow[]
}) {
  const { unit } = useUnits()
  const { current, previous } = weekReport(sets, now)
  const { goal } = data
  const [lift, setLift] = useState(
    (exercises.find((e) => e.id === goal.lift && e.type === 'strength')?.id as string) || '',
  )
  const monday = startOfWeek(now)
  const dates = new Set(
    sets
      .filter((s) => s.sessionStartedAt && s.setType !== 'warmup')
      .map((s) => dayKey(s.sessionStartedAt!)),
  )
  const entries = Object.entries(data.days).sort(([a], [b]) => b.localeCompare(a))
  const trends = (['weight', 'fat', 'muscle'] as const).flatMap((key) => {
    const points = entries.flatMap(([day, row]) =>
      row[key] == null ? [] : [{ day, value: row[key] }],
    )
    const latest = points[0]
    if (!latest && !(key === 'weight' && goal.weight)) return []
    const before =
      points.find((p) => p.day < dayKey(monday) && p.day !== latest.day) ??
      points[points.length - 1]
    const delta = before && before !== latest ? latest.value - before.value : undefined
    return [{ key, latest, before, delta }]
  })
  const availableDays = 7 - ((now.getDay() + 6) % 7) - Number(dates.has(dayKey(now)))
  const light = adjustment(data.days, now).length > 0
  const best = sets.reduce(
    (max, s) =>
      s.exerciseId === goal.lift && s.setType !== 'warmup' ? Math.max(max, s.weightKg ?? 0) : max,
    0,
  )
  const target = exercises.find((e) => e.id === goal.lift)
  const remaining = Math.max(0, goal.days - current.activeDays)
  return (
    <>
      <section className={card}>
        <h2 className={heading}>This week</h2>
        <p className="my-2 text-3xl font-bold tnum">
          {current.activeDays} <span className="text-base text-muted">/ {goal.days} days</span>
        </p>
        <div aria-label="Training days" className="mb-4 grid grid-cols-7 gap-1">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => {
            const d = dayKey(offset(monday, i)),
              done = dates.has(d)
            return (
              <span
                key={d}
                aria-label={d + (done ? ' trained' : '')}
                className={
                  'rounded-xl py-2 text-center text-sm font-bold ' +
                  (done ? 'bg-accent text-ink' : 'bg-inset text-muted')
                }
              >
                {l}
              </span>
            )
          })}
        </div>
        <table className="w-full text-right text-sm tnum">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="text-left">
                Training
              </th>
              <th scope="col">This week</th>
              <th scope="col">Last week</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Days', current.activeDays, previous.activeDays],
              ['Working sets', current.sets, previous.sets],
              [
                'Volume · ' + unit,
                formatVolume(current.volume, unit),
                formatVolume(previous.volume, unit),
              ],
            ].map(([name, a, b]) => (
              <tr key={name} className="border-t border-divider">
                <th scope="row" className="py-2 text-left font-medium text-soft">
                  {name}
                </th>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-sm text-accent">
          {remaining > availableDays
            ? 'The goal exceeds the days left. Pick a schedule for next week.'
            : remaining
              ? remaining +
                ' more training ' +
                (remaining === 1 ? 'day' : 'days') +
                ' to reach your goal.'
              : 'Weekly goal reached.'}
        </p>
        {remaining > 0 && remaining <= availableDays && !dates.has(dayKey(now)) && (
          <p className={caption}>
            {light
              ? 'Try Short & easy if you train today.'
              : 'Use Plan to fit the next workout into your day.'}
          </p>
        )}
      </section>
      {(trends.length > 0 || goal.lift) && (
        <section className={card}>
          <h2 className={heading}>Goal progress</h2>
          {trends.map(({ key, latest, before, delta }) => (
            <div key={key} className="mt-3">
              <p className="font-semibold">
                {{ weight: 'Weight', fat: 'Body fat', muscle: 'Muscle mass' }[key]} ·{' '}
                {latest
                  ? key === 'fat'
                    ? latest.value + '%'
                    : formatWeight(latest.value, unit)
                  : 'No reading'}
                {key === 'weight' && goal.weight ? ' / ' + formatWeight(goal.weight, unit) : ''}
              </p>
              {latest && (
                <p className={caption}>
                  {latest.day}
                  {delta != null &&
                    before &&
                    ' · ' +
                      (delta > 0 ? '+' : '') +
                      (key === 'fat'
                        ? Number(delta.toFixed(2)) + ' percentage points'
                        : formatWeight(delta, unit)) +
                      ' since ' +
                      before.day}
                </p>
              )}
            </div>
          ))}
          {goal.lift && (
            <>
              <p className="mt-3 break-words font-semibold">
                {target?.name ?? 'Exercise unavailable'} ·{' '}
                {best ? formatWeight(best, unit) : 'No result'} / {formatWeight(goal.kg!, unit)}
              </p>
              <p className={caption}>Heaviest working set in 12 weeks</p>
            </>
          )}
        </section>
      )}
      <form
        className={card + ' space-y-3'}
        onSubmit={(e) => {
          e.preventDefault()
          const values = new FormData(e.currentTarget)
          const weight = Number(values.get('weight')) || undefined
          const kg = Number(values.get('kg')) || undefined
          const days = Number(values.get('days'))
          save({ ...data, goal: { days, weight, ...(lift ? { lift, kg } : {}) } }, 'Goals saved.')
        }}
      >
        <h2 className={heading}>Your goals</h2>
        <label className={label}>
          Training days per week
          <select name="days" className={field} defaultValue={goal.days}>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className={label}>
          Target body weight · kg (optional)
          <input
            type="number"
            inputMode="decimal"
            min="1"
            max="1000"
            name="weight"
            step="any"
            className={field}
            defaultValue={goal.weight}
          />
        </label>
        <label className={label}>
          Strength goal
          <select value={lift} className={field} onChange={(e) => setLift(e.target.value)}>
            <option value="">No priority exercise</option>
            {exercises
              .filter((e) => e.type === 'strength')
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </label>
        {lift && (
          <label className={label}>
            Target lift · kg
            <input
              key={lift}
              className={field}
              required
              type="number"
              name="kg"
              min="0.1"
              max="2000"
              step="any"
              inputMode="decimal"
              defaultValue={goal.lift === lift ? goal.kg : undefined}
            />
          </label>
        )}
        <Button fullWidth>Save goals</Button>
      </form>
    </>
  )
}
