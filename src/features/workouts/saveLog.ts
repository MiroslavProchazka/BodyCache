import type { useBodyCacheMutations, UpdateSetPatch } from '@/evolu/mutations'
import type { ExerciseSetRow, SessionExerciseRow } from '@/evolu/rows'
import type { ExerciseId, ExerciseSetId, WorkoutExerciseId, WorkoutSessionId } from '@/evolu/schema'
import { nextOrderIndex } from '@/features/plans/planToSession'
import type { DraftRow, DraftSet } from './logDraft'
import { DEFAULT_VALUES, type SetFieldDef } from './setFields'
import { clampRpe } from './rpe'
import { narrowSetType } from './setTypes'

export interface UndoSet {
  id: ExerciseSetId
  /** A null patch means we inserted a fresh set. */
  patch: UpdateSetPatch | null
  resting: boolean
}

type Mutations = ReturnType<typeof useBodyCacheMutations>

interface LogInput {
  sessionId: WorkoutSessionId
  exerciseId: ExerciseId
  entryId?: WorkoutExerciseId
  entries: readonly SessionExerciseRow[]
  sets: readonly ExerciseSetRow[]
  row: DraftRow
  fields: readonly SetFieldDef[]
  autoRest: boolean
}

/** Insert block + set in the same synchronous Evolu transaction. Completion
 * acknowledges the whole transaction, not just validation of its last row. */
export function saveLog(
  mutations: Mutations,
  { sessionId, exerciseId, entryId, entries, sets, row, fields, autoRest }: LogInput,
  onComplete: () => void,
): { block: WorkoutExerciseId; undo: UndoSet } | null {
  const { id, setType, rpe } = row
  if (id) {
    const saved = sets.find((s) => s.id === id)
    if (!saved || !entryId) return null
    const target = saved.completedAt == null
    const metrics: DraftSet = {}
    const original: Partial<Record<keyof DraftSet, number | null>> = {}
    for (const { key } of fields) {
      if (target || row.fields[key] !== (saved[key] ?? DEFAULT_VALUES[key])) {
        metrics[key] = row.fields[key]
        original[key] = saved[key]
      }
    }
    const changeType = setType !== narrowSetType(saved.setType)
    const changeRpe = rpe !== clampRpe(saved.rpe)
    const patch = {
      ...metrics,
      ...(changeType && { setType }),
      ...(changeRpe && { rpe }),
      ...(target && { completedAt: new Date().toISOString() }),
    }
    if (!Object.keys(patch).length || !mutations.updateSet(id, patch, onComplete).ok) return null
    return {
      block: entryId,
      undo: {
        id,
        resting: target && autoRest,
        patch: {
          ...original,
          ...(changeType && { setType: narrowSetType(saved.setType) }),
          ...(changeRpe && { rpe: saved.rpe }),
          ...(target && { completedAt: null }),
        },
      },
    }
  }
  let block = entryId
  if (!block) {
    const created = mutations.addExerciseToWorkout(sessionId, exerciseId, nextOrderIndex(entries))
    if (!created.ok) return null
    block = created.value.id
  }
  const created = mutations.addSet(
    block,
    {
      ...row.fields,
      orderIndex: nextOrderIndex(sets),
      completedAt: new Date().toISOString(),
      setType,
      rpe,
    },
    onComplete,
  )
  if (!created.ok) return null
  return { block, undo: { id: created.value.id, patch: null, resting: autoRest } }
}
