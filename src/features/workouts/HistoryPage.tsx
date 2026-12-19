import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronRight, CalendarDays, Dumbbell } from 'lucide-react'
import { progressSessions, progressExercises, scopedFinishedSets } from '@/evolu/queries'
import { Divider } from '@/shared/components/Divider'
import { HeroStat } from '@/shared/components/HeroStat'
import { Overline } from '@/shared/components/Overline'
import { MetaChip, PrChip } from '@/shared/components/Chips'
import { formatRelativeDay, formatMonth, monthKey } from '@/shared/utils/dates'
import { finishedDurationSec, formatDurationSec } from '@/shared/utils/workoutStats'
import { useUnits } from '@/shared/units/UnitsContext'
import { MuscleWorkload } from './MuscleWorkloadCard'
import { summarizeSession } from './sessionSummary'
import {
  activity,
  formatMetric,
  metrics,
  metricLabels,
  performanceHistory,
  primaryMetric,
  type Activity,
  type Metric,
} from './progress'

const periods = [0, 7, 28, 90]
const selectClass =
  'min-h-touch min-w-0 w-full truncate rounded-control border border-divider bg-surface px-3 text-base font-semibold'

export function HistoryPage() {
  const navigate = useNavigate()
  const { unit } = useUnits()
  const [params, setParams] = useSearchParams()
  const exercise = params.get('exercise') ?? ''
  const days = periods.find((n) => n === Number(params.get('days') ?? 28)) ?? 28
  const now = new Date()
  const start = days
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).toISOString()
    : undefined
  const end = days
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString()
    : undefined
  const queries = useMemo(() => {
    const scope = { exercise, start, end }
    return { sessions: progressSessions(scope), sets: scopedFinishedSets(scope) }
  }, [exercise, start, end])
  const sessions = useQuery(queries.sessions)
  const sets = useQuery(queries.sets)
  const exercises = useQuery(progressExercises)
  const history = useMemo(() => performanceHistory(sets), [sets])
  const [limit, setLimit] = useState(30)
  const filter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setLimit(30)
    setParams(next, { replace: true })
  }
  const rows = useMemo(
    () =>
      sessions.flatMap((session) => {
        const results = [...(history.get(session.id)?.values() ?? [])].filter(
          (item) => !exercise || item.id === exercise,
        )
        if (exercise && !results.length) return []
        const completed = results.flatMap((item) => item.sets)
        const name = results.length === 1 ? results[0].name : summarizeSession(completed).name
        return [
          {
            session,
            name,
            completed,
            stats: activity(completed),
            records: results.filter((item) => item.record),
          },
        ]
      }),
    [sessions, history, exercise],
  )
  const completedSets = useMemo(() => rows.flatMap((row) => row.completed), [rows])
  const totals = useMemo(() => activity(completedSets), [completedSets])
  const prCount = rows.reduce((sum, row) => sum + row.records.length, 0)
  const groups = new Map<string, typeof rows>()
  for (const row of rows.slice(0, limit)) {
    const key = row.session.startedAt ? monthKey(row.session.startedAt) : 'unknown'
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }

  return (
    <div className="px-gutter pb-6 pt-3.5">
      <h1 className="mb-5 font-display text-3xl font-bold tracking-tight">Progress</h1>
      {!sessions.length && !exercises.length && !exercise ? (
        <div className="rounded-control bg-surface p-5">
          <CalendarDays className="mb-4 text-accent" aria-hidden="true" />
          <h2 className="text-lg font-semibold">No workouts yet</h2>
          <p className="mt-1 text-sm text-muted">
            Finish your first workout to see your active days and track changes over time.
          </p>
          <button
            type="button"
            className="mt-2 min-h-touch font-semibold text-accent"
            onClick={() => navigate('/')}
          >
            Go to Today
          </button>
        </div>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-1 gap-2 min-[360px]:grid-cols-[minmax(0,1fr)_8.75rem]">
            <label className="min-w-0">
              <Overline className="mb-1">Exercise</Overline>
              <select
                aria-label="Exercise"
                value={exercise}
                onChange={(e) => filter('exercise', e.target.value)}
                className={selectClass}
              >
                <option value="">All exercises</option>
                {exercises.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name ?? 'Exercise'}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              <Overline className="mb-1">Period</Overline>
              <select
                aria-label="Period"
                value={days}
                onChange={(e) => filter('days', e.target.value)}
                className={selectClass}
              >
                {periods.map((n) => (
                  <option key={n} value={n}>
                    {n ? 'Last ' + n + ' days' : 'All time'}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!rows.length ? (
            <div className="rounded-control bg-surface p-4">
              <p role="status">No workouts match these filters.</p>
              <button
                type="button"
                className="min-h-touch font-semibold text-accent"
                onClick={() => {
                  setLimit(30)
                  setParams({ days: '0' }, { replace: true })
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <HeroStat
                value={totals.activeDays}
                unit={totals.activeDays === 1 ? 'active day' : 'active days'}
                size={44}
                chips={
                  <>
                    <MetaChip icon={<Dumbbell size={14} />}>
                      {rows.length} {rows.length === 1 ? 'workout' : 'workouts'}
                    </MetaChip>
                    {prCount > 0 && (
                      <PrChip>
                        {prCount} {prCount === 1 ? 'PR' : 'PRs'}
                      </PrChip>
                    )}
                  </>
                }
              />
              {totals.sets > 0 && <Trend key={exercise + ':' + days} totals={totals} rows={rows} />}
              {completedSets.length > 0 && <MuscleWorkload sets={completedSets} />}
              <h2 className="mt-7 text-xl font-bold tracking-tight">Workout history</h2>
              {[...groups].map(([key, month]) => {
                const date = month[0].session.startedAt
                return (
                  <section key={key} className="mt-4">
                    <Overline>{date ? formatMonth(date) : 'Undated'}</Overline>
                    {month.map(({ session, name, stats, records }) => {
                      const duration = finishedDurationSec(session)
                      const summary = [
                        session.startedAt && formatRelativeDay(session.startedAt),
                        !exercise && duration != null && formatDurationSec(duration),
                        ...metrics
                          .filter((key) => key === 'sets' || stats[key] > 0)
                          .map((key) => formatMetric(key, stats[key], unit)),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                      return (
                        <div key={session.id}>
                          <button
                            type="button"
                            onClick={() =>
                              navigate({
                                pathname: '/history/' + session.id,
                                search: params.toString(),
                              })
                            }
                            className="flex min-h-touch w-full items-center gap-2 py-4 text-left"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block break-words font-semibold">{name}</span>
                              <span className="tnum mt-1 block text-sm text-muted">{summary}</span>
                              {records.length > 0 && (
                                <span className="mt-2 block break-words text-sm text-pr">
                                  PR · {records.map((record) => record.name).join(', ')}
                                </span>
                              )}
                            </span>
                            <ChevronRight
                              className="shrink-0 text-muted"
                              size={18}
                              aria-hidden="true"
                            />
                          </button>
                          <Divider />
                        </div>
                      )
                    })}
                  </section>
                )
              })}
              {rows.length > limit && (
                <button
                  type="button"
                  className="mt-3 min-h-touch w-full rounded-control bg-surface font-semibold text-accent"
                  onClick={() => setLimit((n) => n + 30)}
                >
                  Show older workouts ({rows.length - limit} left)
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

interface TrendRow {
  session: { startedAt: string | null; id: string }
  stats: Activity
}

function Trend({ totals, rows }: { totals: Activity; rows: TrendRow[] }) {
  const { unit } = useUnits()
  const [selected, setSelected] = useState<Metric | null>(null)
  const metric = selected && totals[selected] ? selected : primaryMetric(totals)
  const sample = rows
    .filter((row) => row.stats[metric] > 0)
    .slice(0, 8)
    .reverse()
  const max = Math.max(...sample.map((row) => row.stats[metric]))
  const latest = sample[sample.length - 1]
  const before = sample[sample.length - 2]
  const difference = before ? latest.stats[metric] - before.stats[metric] : null
  return (
    <section className="mt-5 rounded-control bg-surface p-4" aria-label="Training trend">
      <div className="flex flex-wrap gap-x-4">
        {metrics
          .filter((k) => totals[k] > 0)
          .map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={metric === key}
              onClick={() => setSelected(key)}
              className={`min-h-touch border-b-2 py-2 text-left ${metric === key ? 'border-accent text-accent' : 'border-transparent text-muted'}`}
            >
              <span className="block text-caption">{metricLabels[key]}</span>
              <strong className="tnum">{formatMetric(key, totals[key], unit)}</strong>
            </button>
          ))}
      </div>
      {sample.length > 1 ? (
        <>
          <ol
            className="mt-5 flex items-end gap-2"
            aria-label={metricLabels[metric] + ' by workout'}
          >
            {sample.map(({ session, stats }, i) => {
              const label =
                (session.startedAt ? formatRelativeDay(session.startedAt) : 'Undated') +
                ' · ' +
                formatMetric(metric, stats[metric], unit)
              return (
                <li
                  key={session.id}
                  className={`flex-1 rounded-t-md ${i === sample.length - 1 ? 'bg-accent' : 'bg-accent/50'}`}
                  title={label}
                  style={{ height: Math.max(4, Math.round((stats[metric] / max) * 68)) }}
                >
                  <span className="sr-only">{label}</span>
                </li>
              )
            })}
          </ol>
          <p className="mt-2 text-caption text-muted">
            Last {sample.length} workouts with {metricLabels[metric].toLowerCase()}
          </p>
          <p className="tnum mt-3 text-sm font-semibold">
            Latest · {formatMetric(metric, latest.stats[metric], unit)}
          </p>
          <p className="tnum text-sm text-muted">
            {difference
              ? (difference > 0 ? '+' : '−') + formatMetric(metric, Math.abs(difference), unit)
              : 'Unchanged'}{' '}
            vs previous workout
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">Log another workout with this metric to compare.</p>
      )}
    </section>
  )
}
