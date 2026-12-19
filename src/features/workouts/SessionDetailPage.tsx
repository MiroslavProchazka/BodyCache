import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronLeft, RotateCcw } from 'lucide-react'
import { sessionById, sessionSetsDetailed, scopedFinishedSets } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { WorkoutSessionRow, SessionDetailSetRow } from '@/evolu/rows'
import type { ExerciseId, WorkoutSessionId } from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { Divider } from '@/shared/components/Divider'
import { RecapHero } from './RecapHero'
import { comparison, performanceHistory, type ExerciseResult } from './progress'
import { Overline } from '@/shared/components/Overline'
import { PrChip } from '@/shared/components/Chips'
import { ActionPill, FloatingAction } from '@/shared/components/FloatingAction'
import { useRepeatWorkout } from './useRepeatWorkout'
import { formatRelativeDay } from '@/shared/utils/dates'
import { formatSetSummary } from '@/shared/utils/units'
import { useUnits } from '@/shared/units/UnitsContext'
import { summarizeSession } from './sessionSummary'
import { groupExerciseSets, type SessionExerciseGroup } from './historyStats'
import { SetTypeTag } from './SetTypeTag'

/** A finished workout's full recap: hero stats plus the per-exercise breakdown. */
export function SessionDetailPage() {
  const { search } = useLocation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const session = useQuery(sessionById((id ?? '') as WorkoutSessionId))[0] as
    | WorkoutSessionRow
    | undefined

  if (!session || session.status !== 'finished') {
    return (
      <div className="px-[22px] py-16 text-center text-muted">
        <p>Workout not found.</p>
        <button
          type="button"
          onClick={() => navigate('/history' + search)}
          className="mt-3 font-semibold text-accent"
        >
          Back to history
        </button>
      </div>
    )
  }
  return <SessionDetailInner session={session} />
}

function SessionDetailInner({ session }: { session: WorkoutSessionRow }) {
  const navigate = useNavigate()
  const { search } = useLocation()
  const { deleteWorkoutSession } = useBodyCacheMutations()
  const repeatWorkout = useRepeatWorkout()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const rows = useQuery(
    sessionSetsDetailed(session.id as WorkoutSessionId),
  ) as readonly SessionDetailSetRow[]
  const historyQuery = useMemo(
    () => scopedFinishedSets({ session: session.id, start: session.startedAt ?? undefined }),
    [session.id, session.startedAt],
  )
  const allSets = useQuery(historyQuery)

  const summary = summarizeSession(rows)
  const groups = groupExerciseSets(rows)
  const results = useMemo(() => performanceHistory(allSets).get(session.id), [allSets, session.id])
  const prSetIds = new Set<string>()
  for (const item of results?.values() ?? []) {
    if (item.record && item.best) prSetIds.add(String(item.best.id))
  }

  const time = session.startedAt
    ? new Date(session.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null
  const stamp = [session.startedAt ? formatRelativeDay(session.startedAt) : null, time]
    .filter(Boolean)
    .join(' · ')

  const handleDelete = () => {
    setConfirmDelete(true)
  }

  const handleRepeat = async () => {
    const sessionId = await repeatWorkout(session.id as WorkoutSessionId)
    if (sessionId) navigate('/workout')
  }

  return (
    <>
      <div className="px-gutter pb-6 pt-3.5">
        <header className="mb-[22px] flex items-center justify-between">
          <CircleButton onClick={() => navigate('/history' + search)} label="Back">
            <ChevronLeft size={18} strokeWidth={1.75} />
          </CircleButton>
          <button
            type="button"
            onClick={() => navigate(`/history/${session.id as WorkoutSessionId}/edit`)}
            className="min-h-touch min-w-touch font-semibold text-accent"
          >
            Edit
          </button>
        </header>

        <Overline className="mb-[10px]">{stamp || '—'}</Overline>
        <h1 className="mb-4 break-words font-display text-[26px] font-bold tracking-[-0.02em] text-white">
          {summary.name}
        </h1>
        <RecapHero
          session={session}
          sets={allSets.filter((set) => set.sessionId === session.id)}
          recordCount={prSetIds.size}
        />

        {groups.length > 0 ? (
          groups.map((group) => (
            <ExerciseBreakdown
              key={group.workoutExerciseId}
              group={group}
              prSetIds={prSetIds}
              result={group.exerciseId ? results?.get(group.exerciseId) : undefined}
              onOpen={() =>
                group.exerciseId && navigate(`/library/${group.exerciseId as ExerciseId}`)
              }
            />
          ))
        ) : (
          <>
            <Divider className="my-6" />
            <p className="text-[13.5px] text-muted">
              No completed sets were logged in this workout.
            </p>
          </>
        )}

        <Divider className="my-6" />
        <button
          type="button"
          onClick={handleDelete}
          className="min-h-touch font-semibold text-danger active:scale-[0.99]"
        >
          Delete workout
        </button>
      </div>

      {groups.length > 0 && (
        <FloatingAction>
          <ActionPill
            label="Repeat workout"
            icon={<RotateCcw size={18} strokeWidth={2.2} />}
            onClick={handleRepeat}
          />
        </FloatingAction>
      )}
      <ConfirmSheet
        open={confirmDelete}
        title="Delete this workout from history?"
        body="This can’t be undone."
        confirmLabel="Delete workout"
        confirmVariant="destructive"
        onConfirm={() => {
          deleteWorkoutSession(session.id as WorkoutSessionId)
          setConfirmDelete(false)
          navigate('/history' + search, { replace: true })
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  )
}

/**
 * One exercise's contribution: a tappable name overline (→ exercise detail) and
 * its sets as flat `SET n` tabular rows, with a PR chip on the record set.
 */
function ExerciseBreakdown({
  group,
  prSetIds,
  result,
  onOpen,
}: {
  group: SessionExerciseGroup
  result?: ExerciseResult
  prSetIds: Set<string>
  onOpen: () => void
}) {
  const { unit } = useUnits()
  const comparisonText =
    result && group.sets.some((set) => set.id === result.best?.id) ? comparison(result, unit) : null
  return (
    <div>
      <Divider className="my-6" />
      <button
        type="button"
        onClick={onOpen}
        disabled={!group.exerciseId}
        className="block min-h-touch text-left"
      >
        <Overline>{group.name}</Overline>
      </button>
      {comparisonText && <p className="tnum mb-3 text-sm text-muted">{comparisonText}</p>}
      <div className="flex flex-col gap-3">
        {group.sets.map((s, i) => (
          <div key={s.id} className="flex items-center gap-[13px]">
            <span className="w-[44px] flex-none text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">
              Set {i + 1}
            </span>
            <SetTypeTag value={s.setType} />
            <span className="flex-1 text-[14.5px] font-semibold tnum text-white">
              {formatSetSummary(s, group.type, unit)}
            </span>
            {prSetIds.has(String(s.id)) && <PrChip>PR</PrChip>}
          </div>
        ))}
      </div>
    </div>
  )
}
