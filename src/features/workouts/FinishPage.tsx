import { useMemo } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { Check, Pencil } from 'lucide-react'
import { finishedWorkout, scopedFinishedSets } from '@/evolu/queries'
import type { WorkoutSessionRow } from '@/evolu/rows'
import type { WorkoutSessionId } from '@/evolu/schema'
import { Divider } from '@/shared/components/Divider'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { SplitBar } from '@/shared/components/SplitBar'
import { PrChip } from '@/shared/components/Chips'
import { ActionPill, FloatingAction } from '@/shared/components/FloatingAction'
import { formatSetSummary } from '@/shared/utils/units'
import { useUnits } from '@/shared/units/UnitsContext'
import { muscleSplit } from './weeklyStats'
import { comparison, performanceHistory } from './progress'
import { AnimatedNumber } from './AnimatedNumber'
import { RecapHero } from './RecapHero'

/** Recap the actual workout that was finished, even after backdating a session. */
export function FinishPage() {
  const location = useLocation()
  const stateId = (location.state as { sessionId?: WorkoutSessionId } | null)?.sessionId
  const session = useQuery(finishedWorkout(stateId))[0]
  return session ? <WorkoutRecap session={session} /> : <Navigate to="/" replace />
}

function WorkoutRecap({ session }: { session: WorkoutSessionRow }) {
  const navigate = useNavigate()
  const { unit } = useUnits()
  const query = useMemo(
    () => scopedFinishedSets({ session: session.id, start: session.startedAt ?? undefined }),
    [session.id, session.startedAt],
  )
  const allSets = useQuery(query)
  const history = useMemo(() => performanceHistory(allSets), [allSets])
  const exercises = [...(history.get(session.id)?.values() ?? [])].sort(
    (a, b) => (a.sets[0].exerciseOrder ?? 0) - (b.sets[0].exerciseOrder ?? 0),
  )
  const sets = exercises.flatMap((item) => item.sets)
  const split = muscleSplit(sets)
  const recordCount = exercises.filter((item) => item.record).length

  return (
    <>
      <div className="px-gutter py-6">
        <h1 className="mb-5 flex items-center gap-2 text-xl font-bold tracking-tight">
          <span className="rounded-full bg-success/15 p-2 text-success">
            <Check size={18} aria-hidden="true" />
          </span>
          Workout complete
        </h1>
        <RecapHero
          session={session}
          sets={sets}
          recordCount={recordCount}
          RecordNumber={AnimatedNumber}
        />
        <button
          type="button"
          className="mt-3 flex min-h-touch items-center gap-2 text-control font-semibold text-accent"
          onClick={() => navigate('/history/' + session.id + '/edit')}
        >
          <Pencil size={16} aria-hidden="true" />
          Edit workout
        </button>
        {exercises.length > 0 && (
          <>
            <Divider className="mb-5 mt-2" />
            <SectionHeader>Best working sets · {exercises.length}</SectionHeader>
            <div className="flex flex-col gap-3">
              {exercises.map((item) => (
                <div key={item.id} className="rounded-control bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="min-w-0 break-words font-semibold">{item.name}</h2>
                    {item.record && <PrChip>PR</PrChip>}
                  </div>
                  <div className="tnum mt-1 flex flex-wrap items-baseline gap-x-2">
                    {item.best && (
                      <strong className="text-lg">
                        {formatSetSummary(item.best, item.type, unit)}
                      </strong>
                    )}
                    <span className="text-sm text-muted">
                      {item.sets.length} {item.sets.length === 1 ? 'set' : 'sets'}
                    </span>
                  </div>
                  <p className="tnum mt-1 text-sm text-muted">{comparison(item, unit)}</p>
                </div>
              ))}
            </div>
          </>
        )}
        {split.length > 0 && (
          <>
            <Divider className="my-6" />
            <SectionHeader>Volume by muscle</SectionHeader>
            <div className="flex flex-col gap-3">
              {split.map((s) => (
                <SplitBar key={s.key} label={s.label} percent={s.percent} strong={s.strong} />
              ))}
            </div>
          </>
        )}
      </div>
      <FloatingAction>
        <ActionPill
          label="Done"
          icon={<Check size={19} />}
          onClick={() => navigate('/', { replace: true })}
        />
      </FloatingAction>
    </>
  )
}
