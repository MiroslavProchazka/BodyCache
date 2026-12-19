import { useRestTimer } from '@/shared/rest/RestTimerContext'
import {
  clearSessionDrafts,
  hasSessionDrafts,
  sessionDrafts,
  draftKey,
  storeDraft,
} from './logDraft'
import { useToast } from '@/shared/components/Toast'
import { useActiveWorkout } from './useActiveWorkout'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { Check, ChevronLeft, Dumbbell, Layers, Pause, Play, Plus } from 'lucide-react'
import { completedSetsForSession, sessionExercises, exerciseById } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { SessionExerciseRow, WorkoutSessionRow } from '@/evolu/rows'
import type { ExerciseId, WorkoutExerciseId, WorkoutSessionId } from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { Button } from '@/shared/components/Button'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { Divider } from '@/shared/components/Divider'
import { HeroStat } from '@/shared/components/HeroStat'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { MetaChip } from '@/shared/components/Chips'
import { FloatingAction, SecondaryPill } from '@/shared/components/FloatingAction'
import { activeElapsedSec, formatDurationSec, totalVolumeKg } from '@/shared/utils/workoutStats'
import { formatVolume } from '@/shared/utils/units'
import { useUnits } from '@/shared/units/UnitsContext'
import { WorkoutEntryCard } from './WorkoutEntryCard'
import { SupersetGroup } from './SupersetGroup'
import { groupExercises, newSupersetKey } from './supersets'
import { MuscleDistributionCard } from './MuscleDistributionCard'

/** The live session: elapsed timer, logged exercises, add, pause, and finish. */
export function ActiveWorkoutPage() {
  const navigate = useNavigate()
  const active = useActiveWorkout()

  // Evolu's WASM worker processes INSERTs asynchronously: the reactive query
  // returns [] on the very first render after navigate('/workout'). Delay the
  // redirect so the worker has time to propagate the just-written session row.
  useEffect(() => {
    if (active) return
    const id = setTimeout(() => navigate('/', { replace: true }), 500)
    return () => clearTimeout(id)
  }, [active, navigate])

  if (!active) return null
  return <ActiveWorkoutInner key={active.id} session={active as WorkoutSessionRow} />
}

function ActiveWorkoutInner({ session }: { session: WorkoutSessionRow }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { unit } = useUnits()
  const { skip } = useRestTimer()
  const {
    finishWorkoutSession,
    discardWorkoutSession,
    pauseWorkoutSession,
    resumeWorkoutSession,
    setWorkoutExerciseOrder,
    setWorkoutExerciseSuperset,
    removeExerciseFromWorkout,
  } = useBodyCacheMutations()
  // Already ordered by `orderIndex` (the query sorts), so grouping folds live.
  const entries = useQuery(sessionExercises(session.id as WorkoutSessionId)) as SessionExerciseRow[]
  const completedSets = useQuery(completedSetsForSession(session.id as WorkoutSessionId))

  const [now, setNow] = useState(() => new Date().toISOString())
  const [confirm, setConfirm] = useState<
    null | { kind: 'finish' } | { kind: 'discard' } | { kind: 'remove'; entry: SessionExerciseRow }
  >(null)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), 1000)
    return () => clearInterval(t)
  }, [])

  const [drafts] = useState(() => sessionDrafts(session.id))
  const visibleDrafts = drafts.filter((d) => !d.entryId || entries.some((e) => e.id === d.entryId))
  const empty = entries.length === 0 && !visibleDrafts.length
  // Finishing requires at least one confirmed set — starting a plan adds
  // exercises (and ghost target sets) but nothing is logged until the user
  // confirms a set, so exercise count alone mustn't unlock Finish.
  const canFinish = completedSets.length > 0
  const paused = session.status === 'paused'
  const elapsedSec = activeElapsedSec(session, now)
  const volumeKg = totalVolumeKg(completedSets)

  const blocks = groupExercises(entries)
  const indexOf = (entry: SessionExerciseRow) =>
    entries.findIndex((e) => String(e.id) === String(entry.id))

  // Reorder by swapping two adjacent rows in the displayed order, then renumber
  // the whole list 0..n-1. Renumbering (vs swapping the two stored values) is
  // resilient: if older data left two rows sharing an `orderIndex`, a plain
  // swap of equal values is a no-op and the move silently fails — this always
  // moves and self-heals any duplicate indices on the way.
  const move = (entry: SessionExerciseRow, dir: -1 | 1) => {
    const i = indexOf(entry)
    const j = i + dir
    if (j < 0 || j >= entries.length) return
    const reordered = [...entries]
    ;[reordered[i], reordered[j]] = [reordered[j], reordered[i]]
    reordered.forEach((e, idx) => {
      if ((e.orderIndex as number) !== idx) {
        setWorkoutExerciseOrder(e.id as WorkoutExerciseId, idx)
      }
    })
  }

  // Link a standalone exercise with the next one: reuse a neighbour's key if it
  // has one, else mint a fresh key, then assign both rows. Adjacency makes them
  // a superset block on the next render.
  const linkNext = (entry: SessionExerciseRow) => {
    const next = entries[indexOf(entry) + 1]
    if (!next) return
    const key = next.supersetGroup ?? entry.supersetGroup ?? newSupersetKey()
    setWorkoutExerciseSuperset(entry.id as WorkoutExerciseId, key)
    setWorkoutExerciseSuperset(next.id as WorkoutExerciseId, key)
  }

  const ungroup = (items: readonly SessionExerciseRow[]) =>
    items.forEach((it) => setWorkoutExerciseSuperset(it.id as WorkoutExerciseId, null))

  // Drop an exercise the user decided to skip. Soft delete cascades nothing —
  // any sets logged under it are filtered out by the session's queries since
  // they join on a live `workoutExercise`.
  const handleRemove = (entry: SessionExerciseRow) => {
    setConfirm({ kind: 'remove', entry })
  }

  const handleFinish = () => {
    if (!canFinish) return
    if (confirm?.kind !== 'finish' && hasSessionDrafts(session.id)) {
      setConfirm({ kind: 'finish' })
      return
    }
    const result = finishWorkoutSession(session.id, elapsedSec, () => {
      skip()
      clearSessionDrafts(session.id)
      navigate('/workout/finish', { state: { sessionId: session.id } })
    })
    if (!result.ok) showToast('Could not finish workout')
  }

  const handlePauseToggle = () => {
    if (paused) resumeWorkoutSession(session.id)
    else pauseWorkoutSession(session.id, elapsedSec)
  }

  const handleDiscard = () => {
    setConfirm({ kind: 'discard' })
  }

  const confirmTitle =
    confirm?.kind === 'finish'
      ? 'Finish without saving drafts?'
      : confirm?.kind === 'remove'
        ? `Remove ${confirm.entry.exerciseName} from this workout?`
        : empty
          ? 'Discard this empty workout?'
          : 'Discard this workout?'
  const confirmBody =
    confirm?.kind === 'finish'
      ? 'Only saved sets will count. Cancel to review unfinished entries, or finish and discard their drafts.'
      : confirm?.kind === 'discard' && !empty
        ? 'Everything you logged will be lost. This can’t be undone.'
        : undefined

  const runConfirmedAction = () => {
    if (!confirm) return
    if (confirm.kind === 'finish') {
      handleFinish()
      setConfirm(null)
      return
    }
    if (confirm.kind === 'remove') {
      const { id, exerciseId } = confirm.entry
      const result = removeExerciseFromWorkout(id as WorkoutExerciseId)
      if (result.ok && exerciseId) storeDraft(draftKey(session.id, exerciseId, id), null, '')
      if (!result.ok) showToast('Could not remove exercise')
      setConfirm(null)
      return
    }
    const result = discardWorkoutSession(session.id, () => {
      skip()
      clearSessionDrafts(session.id)
      navigate('/', { replace: true })
    })
    if (!result.ok) showToast('Could not discard workout')
    setConfirm(null)
  }

  const entry = (e: SessionExerciseRow, linkable: boolean) => (
    <WorkoutEntryCard
      key={e.id}
      entry={e}
      index={indexOf(e)}
      total={entries.length}
      onMoveUp={() => move(e, -1)}
      onMoveDown={() => move(e, 1)}
      onRemove={() => handleRemove(e)}
      onLinkNext={linkable ? () => linkNext(e) : undefined}
    />
  )

  return (
    <>
      <div className="px-gutter pb-6 pt-3.5">
        <header className="mb-6 flex items-center justify-between">
          <CircleButton onClick={() => navigate('/')} label="Back to home">
            <ChevronLeft size={18} strokeWidth={1.75} />
          </CircleButton>
          <button
            type="button"
            onClick={handleDiscard}
            className="min-h-touch text-sm font-semibold text-muted active:scale-[0.97]"
          >
            Discard
          </button>
        </header>

        <section className="rounded-3xl bg-gradient-to-br from-[#292d53] to-surface p-5">
          <HeroStat
            intro={paused ? 'Paused' : 'Workout in progress'}
            value={formatDurationSec(elapsedSec)}
            size={42}
            chips={
              <>
                <MetaChip icon={<Dumbbell size={13} strokeWidth={2} />}>
                  {entries.length} {entries.length === 1 ? 'exercise' : 'exercises'}
                </MetaChip>
                <MetaChip icon={<Layers size={13} strokeWidth={2} />}>
                  {completedSets.length} {completedSets.length === 1 ? 'set' : 'sets'}
                </MetaChip>
                {volumeKg > 0 && (
                  <MetaChip>
                    {formatVolume(volumeKg, unit)} {unit}
                  </MetaChip>
                )}
              </>
            }
          />
        </section>
        {visibleDrafts.length > 0 && (
          <section className="mt-5">
            <SectionHeader>Unsaved changes</SectionHeader>
            {visibleDrafts.map(({ exerciseId, entryId }) => (
              <DraftLink key={entryId ?? exerciseId} exerciseId={exerciseId} entryId={entryId} />
            ))}
          </section>
        )}
        <Divider className="my-6" />
        <SectionHeader>Exercises</SectionHeader>

        {empty ? (
          <p className="mb-2 text-[13.5px] leading-[1.5] text-muted">
            Choose a saved exercise, search the catalog or add your own machine.
          </p>
        ) : (
          <div className="flex flex-col gap-[16px]">
            {(() => {
              let supersetIndex = 0
              return blocks.map((block) => {
                if (block.group === null) {
                  const e = block.items[0]
                  const hasNext = indexOf(e) < entries.length - 1
                  return entry(e, hasNext)
                }
                const sIdx = supersetIndex++
                return (
                  <SupersetGroup
                    key={block.items[0].id}
                    label={String.fromCharCode(65 + sIdx)}
                    onUngroup={() => ungroup(block.items)}
                  >
                    {block.items.map((e) => entry(e, false))}
                  </SupersetGroup>
                )
              })
            })()}
          </div>
        )}

        <button
          type="button"
          onClick={() => navigate('/workout/add')}
          className="mt-[18px] flex min-h-touch w-full items-center gap-[13px] text-left transition-transform active:scale-[0.99]"
        >
          <span className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-[14px] border border-dashed border-white/[0.22] text-accent">
            <Plus size={20} strokeWidth={2} />
          </span>
          <span className="text-[14.5px] font-semibold text-accent">Add exercise</span>
        </button>

        <MuscleDistributionCard sessionId={session.id as WorkoutSessionId} />
      </div>

      <FloatingAction>
        <SecondaryPill
          label={paused ? 'Resume' : 'Pause'}
          icon={
            paused ? (
              <Play size={17} strokeWidth={1.9} fill="currentColor" stroke="none" />
            ) : (
              <Pause size={17} strokeWidth={1.9} />
            )
          }
          onClick={handlePauseToggle}
        />
        <Button
          variant="primary"
          onClick={handleFinish}
          disabled={!canFinish}
          className="pointer-events-auto flex-[1.3] !py-[15px] text-[15px]"
        >
          Finish
          <Check size={17} strokeWidth={2} />
        </Button>
      </FloatingAction>
      <ConfirmSheet
        open={confirm !== null}
        title={confirmTitle}
        body={confirmBody}
        confirmLabel={
          confirm?.kind === 'finish'
            ? 'Finish and discard drafts'
            : confirm?.kind === 'remove'
              ? 'Remove'
              : 'Discard'
        }
        confirmVariant="destructive"
        onConfirm={runConfirmedAction}
        onClose={() => setConfirm(null)}
      />
    </>
  )
}

function DraftLink({
  exerciseId,
  entryId,
}: {
  exerciseId: ExerciseId
  entryId: WorkoutExerciseId | null
}) {
  const navigate = useNavigate()
  const exercise = useQuery(exerciseById(exerciseId))[0]
  return (
    <button
      type="button"
      className="block min-h-touch w-full break-words rounded-control bg-accent/10 px-4 text-left text-sm font-semibold text-accent"
      onClick={() => navigate('/workout/log/' + exerciseId + (entryId ? '/' + entryId : ''))}
    >
      Resume draft · {exercise?.name ?? 'Exercise'}
    </button>
  )
}
