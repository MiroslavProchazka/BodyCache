import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import {
  ChevronLeft,
  ChevronDown,
  Check,
  History,
  Undo2,
  Timer,
  Circle,
  Pencil,
} from 'lucide-react'
import { exerciseById, sessionExercises, completedSetsForExercise } from '@/evolu/queries'
import type { ExerciseId, ExerciseType, WorkoutSessionId } from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { Button } from '@/shared/components/Button'
import { FloatingAction } from '@/shared/components/FloatingAction'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { useUnits } from '@/shared/units/UnitsContext'
import { formatRelativeDay } from '@/shared/utils/dates'
import { formatSetSummary, formatDuration } from '@/shared/utils/units'
import {
  groupSessions,
  previousSession,
  bestSet,
  isPersonalRecord,
  workingSets,
} from '@/shared/utils/exerciseStats'
import { MachineSummary } from '@/features/gyms/MachineSummary'
import { BusyMachine } from './BusyMachine'
import { ProgressionControl } from './ProgressionControl'
import { PrBadge } from '@/features/exercises/PrBadge'
import { toHistorySets } from '@/features/exercises/history'
import { draftKey, type DraftRow } from './logDraft'
import { useActiveWorkout } from './useActiveWorkout'
import { useSetEditor } from './useSetEditor'
import { StepperField } from './StepperField'
import { SetTypeTag } from './SetTypeTag'
import { nextSetType, setTypeLabel } from './setTypes'
import { RPE_VALUES, formatRpe } from './rpe'

const summary = ({ fields }: DraftRow) => ({
  weightKg: null,
  reps: null,
  addedWeightKg: null,
  assistanceWeightKg: null,
  durationSec: null,
  distanceMeters: null,
  ...fields,
})
const columns =
  'grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_1.5rem] items-center gap-1 px-2 text-left'

export function LogExercisePage() {
  const active = useActiveWorkout()
  const { exerciseId, entryId } = useParams()
  if (!active) return <Navigate to="/" replace />
  if (!exerciseId) return <Navigate to="/workout" replace />
  return (
    <LogInner
      key={draftKey(active.id, exerciseId, entryId)}
      sessionId={active.id}
      startedAt={active.startedAt}
      exerciseId={exerciseId as ExerciseId}
      requestedId={entryId}
    />
  )
}

function LogInner({
  sessionId,
  exerciseId,
  requestedId,
  startedAt,
}: {
  requestedId?: string
  startedAt: string | null
  sessionId: WorkoutSessionId
  exerciseId: ExerciseId
}) {
  const navigate = useNavigate()
  const { unit } = useUnits()
  const exercise = useQuery(exerciseById(exerciseId))[0]
  const entries = useQuery(sessionExercises(sessionId))
  // Legacy add links have only the exercise ID. Never silently pick the first
  // block if there are two. Pin the selection while a save is in flight.
  const matches = entries.filter((entry) => entry.exerciseId === exerciseId)
  const [initialId] = useState(() =>
    requestedId
      ? matches.find((entry) => entry.id === requestedId)?.id
      : matches.length === 1
        ? matches[0].id
        : undefined,
  )
  const completed = useQuery(completedSetsForExercise(exerciseId))
  const type = (exercise?.type as ExerciseType) ?? 'strength'
  const { prev, record, history } = useMemo(() => {
    const allSets = toHistorySets(completed)
    const cutoff = Date.parse(startedAt ?? '')
    const history = allSets.filter(
      (s) => s.sessionId !== sessionId && Date.parse(s.sessionStartedAt) < cutoff,
    )
    const prev = previousSession(history)
    // Only completed working sets in earlier workouts can establish the baseline.
    const priorSets = workingSets(history)
    const best = bestSet(workingSets(allSets.filter((s) => s.sessionId === sessionId)), type)
    const record =
      best &&
      (best.weightKg ?? 0) > 0 &&
      priorSets.length &&
      isPersonalRecord(best, priorSets, type)
        ? best
        : null
    return { prev, record, history }
  }, [completed, startedAt, sessionId, type])

  const editor = useSetEditor({
    sessionId,
    exerciseId,
    initialId,
    entries,
    previous: prev?.sets ?? [],
    type,
  })
  const { entryId, fields, rows, row, selected, saving, dirty, rest } = editor
  const editing = !!row.id && !row.planned
  const changed = dirty.includes(row)
  const [alternatives, setAlternatives] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const groups = useMemo(() => (historyOpen ? groupSessions(history) : []), [historyOpen, history])
  const [remove, setRemove] = useState(false)
  const [options, setOptions] = useState(false)
  const activeRow = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const button = activeRow.current
    const list = button?.parentElement
    if (!button || !list) return
    const top = button.offsetTop
    if (top < list.scrollTop) list.scrollTop = top
    else if (top + button.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = top + button.offsetHeight - list.clientHeight
  }, [selected, rows.length])

  if ((requestedId && !entryId) || (entryId && !matches.some((e) => e.id === entryId))) {
    return <Navigate to="/workout" replace />
  }
  if (!entryId && matches.length && !saving) {
    return (
      <div className="space-y-3 px-[22px] py-8">
        <h1 className="text-lg font-semibold">Choose a workout block</h1>
        {matches.map((entry) => (
          <Button
            key={entry.id}
            fullWidth
            variant="secondary"
            onClick={() =>
              navigate('/workout/log/' + exerciseId + '/' + entry.id, { replace: true })
            }
          >
            {entries.indexOf(entry) + 1}. {entry.exerciseName}
          </Button>
        ))}
        <Button fullWidth onClick={() => navigate('/workout')}>
          Back to workout
        </Button>
      </div>
    )
  }

  if (!exercise) {
    return (
      <div className="px-[22px] py-16 text-center text-muted">
        <p>Exercise not found.</p>
        <button
          type="button"
          onClick={() => navigate('/workout')}
          className="mt-3 font-semibold text-accent"
        >
          Back to workout
        </button>
      </div>
    )
  }

  const note = matches.find((m) => m.id === entryId)?.notes || exercise.notes
  const count = rows.filter((r) => r.id && !r.planned).length

  return (
    <div className="px-gutter pb-5 pt-3">
      <header className="flex items-center justify-between gap-3">
        <CircleButton label="Back to workout" onClick={() => navigate('/workout')}>
          <ChevronLeft size={22} />
        </CircleButton>
        <div className="min-w-0 flex-1">
          <h1 className="break-words font-display text-lg font-bold leading-tight">
            {exercise.name}
          </h1>
          <p aria-live="polite" className="mt-1 text-caption text-muted">
            {count ? count + ' ' + (count === 1 ? 'set' : 'sets') + ' done' : 'No sets yet'}
            {prev ? ' · ' + formatRelativeDay(prev.startedAt) : ' · First workout'}
          </p>
        </div>
        <button
          type="button"
          className="flex min-h-touch min-w-touch items-center justify-center gap-1 text-sm font-semibold text-accent"
          aria-expanded={historyOpen}
          onClick={() => {
            setAlternatives(false)
            setHistoryOpen(!historyOpen)
          }}
        >
          <History size={17} aria-hidden="true" />
          History
        </button>
      </header>
      <MachineSummary exerciseId={exerciseId} />
      <BusyMachine
        open={alternatives}
        onToggle={() => {
          setHistoryOpen(false)
          setAlternatives(!alternatives)
        }}
        exercise={exercise}
        disabled={saving || editor.storageError}
      />
      {!alternatives && note && (
        <details className="mt-2 break-words text-sm text-muted">
          <summary className="min-h-touch cursor-pointer py-3 font-semibold">
            Exercise notes
          </summary>
          <p className="whitespace-pre-line pb-2">{note}</p>
        </details>
      )}
      {historyOpen && (
        <section
          aria-label="Exercise history"
          className="my-3 max-h-64 overflow-auto rounded-control bg-surface px-4 pt-3 text-sm"
        >
          {!prev && <p>No previous workouts.</p>}
          {groups.map((group) => (
            <div className="mb-3" key={group.sessionId}>
              <h2 className="mb-1 font-semibold text-muted">
                {formatRelativeDay(group.startedAt)}
              </h2>
              {group.sets.map((set) => (
                <p className="tnum" key={set.id}>
                  <SetTypeTag value={set.setType} /> {formatSetSummary(set, type, unit)}
                  {set.rpe ? ' · RPE ' + set.rpe : ''}
                </p>
              ))}
            </div>
          ))}
          <button
            type="button"
            className="min-h-touch font-semibold text-accent"
            onClick={() => setHistoryOpen(false)}
          >
            Close history
          </button>
        </section>
      )}
      <fieldset hidden={alternatives} disabled={saving || alternatives} className="min-w-0">
        <div
          className={
            columns + ' mb-1 mt-1 text-caption font-semibold uppercase tracking-wide text-muted'
          }
        >
          <span>Set</span>
          <span>Previous</span>
          <span>Today</span>
        </div>
        <div className="relative max-h-[10.5rem] overflow-auto rounded-control border border-divider">
          {rows.map((r, i) => {
            const prior = prev?.sets[i]
            const done = r.id && !r.planned && !dirty.includes(r)
            return (
              <button
                type="button"
                key={r.id ?? i}
                ref={i === selected ? activeRow : null}
                aria-label={'Edit set ' + (i + 1)}
                aria-pressed={i === selected}
                onClick={() => editor.select(i)}
                className={
                  columns +
                  ' min-h-touch w-full border-l-[3px] py-2 text-sm tnum ' +
                  (i === selected
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-transparent text-soft')
                }
              >
                <span className="font-bold">{i + 1}</span>
                <span className="break-words text-muted">
                  {prior ? formatSetSummary(prior, type, unit, true) : '—'}
                </span>
                <span className="flex flex-wrap items-center gap-1 break-words font-semibold">
                  <SetTypeTag value={r.setType} />
                  <span className="min-w-0">{formatSetSummary(summary(r), type, unit, true)}</span>
                  {done && record?.id === r.id && <PrBadge />}
                </span>
                {done ? (
                  <Check className="text-success" size={18} aria-label="Completed" />
                ) : dirty.includes(r) ? (
                  <Pencil size={15} aria-label="Draft" />
                ) : (
                  <Circle size={15} aria-label="Not completed" />
                )}
              </button>
            )
          })}
        </div>
        <div className="mt-4 rounded-control bg-surface px-3 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Set {selected + 1}</h2>
            <span className="text-caption font-semibold text-muted">
              {changed
                ? 'Draft'
                : editing
                  ? 'Completed'
                  : row.planned
                    ? 'Plan target'
                    : editor.suggested
                      ? 'Suggested · Progression'
                      : 'Next set'}
            </span>
          </div>
          <div className="divide-y divide-divider">
            {fields.map((f) => (
              <div key={(row.id ?? selected) + f.key} className="py-2">
                <StepperField
                  field={f}
                  value={row.fields[f.key] ?? 0}
                  unit={unit}
                  onCommit={(value) => editor.edit({ fields: { ...row.fields, [f.key]: value } })}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            aria-expanded={options}
            onClick={() => setOptions(!options)}
            className="flex min-h-touch w-full items-center justify-between border-t border-divider text-sm font-semibold"
          >
            <span className="text-muted">Type &amp; RPE</span>
            <span className="flex items-center gap-1 text-accent">
              {setTypeLabel(row.setType)}
              {row.rpe ? ' · ' + formatRpe(row.rpe) : ''}
              <ChevronDown size={16} className={options ? 'rotate-180' : ''} />
            </span>
          </button>
          {options && (
            <div className="pb-3">
              <Button
                fullWidth
                variant="secondary"
                onClick={() => editor.edit({ setType: nextSetType(row.setType) })}
              >
                Set type: {setTypeLabel(row.setType)}
              </Button>
              <p className="mb-2 mt-4 text-caption text-muted">Effort (RPE) · Tap again to clear</p>
              <div className="grid grid-cols-5 gap-1">
                {RPE_VALUES.map((v) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={row.rpe === v}
                    onClick={() => editor.edit({ rpe: row.rpe === v ? null : v })}
                    className={
                      'min-h-touch rounded-xl text-sm font-bold ' +
                      (row.rpe === v ? 'bg-accent text-ink' : 'bg-inset text-soft')
                    }
                  >
                    {v}
                  </button>
                ))}
              </div>
              {row.id && (
                <button
                  type="button"
                  onClick={() => setRemove(true)}
                  className="mt-2 min-h-touch w-full text-sm font-semibold text-danger"
                >
                  Remove set {selected + 1}
                </button>
              )}
            </div>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-sm">
          <label className="flex min-h-touch items-center gap-2 font-semibold text-soft">
            <input
              type="checkbox"
              aria-label="Auto rest"
              className="h-5 w-5 accent-accent"
              checked={editor.autoRest}
              onChange={editor.toggleRest}
            />
            Auto rest · {formatDuration(rest.defaultSec)}
          </label>
          <button
            type="button"
            className="flex min-h-touch items-center gap-1 font-semibold text-accent"
            onClick={() => rest.start()}
          >
            <Timer size={16} aria-hidden="true" />
            Rest now
          </button>
        </div>
        {(type === 'strength' || type === 'bodyweight') && (
          <ProgressionControl
            rule={editor.rule}
            type={type}
            unit={unit}
            onChange={editor.changeRule}
          />
        )}
        {!!dirty.length && (
          <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
            <span className="text-muted">Unsaved draft</span>
            <button
              type="button"
              className="min-h-touch font-semibold text-accent"
              onClick={editor.discard}
            >
              Discard changes
            </button>
          </div>
        )}
      </fieldset>
      {editor.storageError && (
        <p role="alert" className="text-sm text-danger">
          Local draft unavailable. Save before leaving this screen.
        </p>
      )}
      {alternatives ? (
        <FloatingAction>
          <Button fullWidth variant="secondary" onClick={() => setAlternatives(false)}>
            Return to {exercise.name}
          </Button>
        </FloatingAction>
      ) : (
        <FloatingAction className="flex-col">
          {editor.error && (
            <p role="alert" className="text-sm text-danger">
              {editor.error}
            </p>
          )}
          <div className="flex gap-2">
            {editor.undo && (
              <Button
                variant="secondary"
                className="!px-3"
                disabled={saving}
                onClick={() => void editor.commit('undo')}
              >
                <Undo2 size={17} aria-hidden="true" />
                Undo
              </Button>
            )}
            <Button
              className="min-w-0 flex-1 !px-2 !py-4"
              disabled={saving}
              onClick={(event) => {
                // A fast local acknowledgement can enable the next set within a double click.
                if (event.detail > 1) return
                if (editing && !changed) editor.select(rows.findIndex((r) => !r.id || r.planned))
                else {
                  setOptions(false)
                  void editor.commit('save')
                }
              }}
            >
              <Check size={18} aria-hidden="true" />
              {saving
                ? 'Saving…'
                : editing
                  ? changed
                    ? 'Save changes'
                    : 'Next set'
                  : 'Complete set ' + (selected + 1)}
            </Button>
          </div>
        </FloatingAction>
      )}
      <ConfirmSheet
        open={remove}
        title={'Remove set ' + (selected + 1) + '?'}
        confirmLabel="Remove"
        confirmVariant="destructive"
        onClose={() => setRemove(false)}
        onConfirm={() => {
          setRemove(false)
          void editor.commit('remove')
        }}
      />
    </div>
  )
}
