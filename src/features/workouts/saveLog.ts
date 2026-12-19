import type { useBodyCacheMutations } from '@/evolu/mutations'
import type { ExerciseSetRow, SessionExerciseRow } from '@/evolu/rows'
import type { ExerciseId, WorkoutExerciseId, WorkoutSessionId } from '@/evolu/schema'
import { nextOrderIndex } from '@/features/plans/planToSession'
import type { DraftRow, DraftSet } from './logDraft'
import { DEFAULT_VALUES, type SetFieldDef } from './setFields'
import { clampRpe } from './rpe'
import { narrowSetType } from './setTypes'

interface LogInput {
  sessionId: WorkoutSessionId
  exerciseId: ExerciseId
  entryId?: WorkoutExerciseId
  entries: readonly SessionExerciseRow[]
  sets: readonly ExerciseSetRow[]
  draft: readonly DraftRow[]
  fields: readonly SetFieldDef[]
}

/**
 * Evolu batches synchronous mutations into one transaction, aborting it on
 * a validation failure. Attach one completion callback to the first set
 * mutation. A successful return alone only means the data passed validation.
 */
export function saveLog(
  mutations: Pick<
    ReturnType<typeof useBodyCacheMutations>,
    'addExerciseToWorkout' | 'addSet' | 'updateSet' | 'removeSet'
  >,
  { sessionId, exerciseId, entryId, entries, sets, draft, fields }: LogInput,
  onComplete: () => void,
): 'failed' | 'pending' | 'unchanged' {
  let block = entryId
  if (!block) {
    const created = mutations.addExerciseToWorkout(sessionId, exerciseId, nextOrderIndex(entries))
    if (!created.ok) return 'failed'
    block = created.value.id
  }

  const remaining = new Map(sets.map((set) => [set.id, set]))
  const now = new Date().toISOString()
  let complete: (() => void) | undefined = onComplete
  let orderIndex = nextOrderIndex(sets)
  for (const row of draft) {
    const { id, setType, rpe } = row
    if (!id) {
      if (
        !mutations.addSet(
          block,
          {
            ...row.fields,
            orderIndex: orderIndex++,
            completedAt: now,
            setType,
            rpe,
          },
          complete,
        ).ok
      )
        return 'failed'
    } else {
      const current = remaining.get(id)!
      remaining.delete(id)
      const metrics: DraftSet = {}
      for (const { key } of fields) {
        // Do not write defaults to previously empty metrics on an unrelated edit.
        if (
          row.fields[key] !== (current[key] ?? DEFAULT_VALUES[key]) ||
          (current.completedAt == null && row.planned === false)
        ) {
          metrics[key] = row.fields[key]
        }
      }
      const patch = {
        ...metrics,
        ...(setType !== narrowSetType(current.setType) && { setType }),
        ...(rpe !== clampRpe(current.rpe) && { rpe }),
        ...(current.completedAt == null && row.planned === false && { completedAt: now }),
      }
      if (!Object.keys(patch).length) continue
      if (!mutations.updateSet(id, patch, complete).ok) return 'failed'
    }
    complete = undefined
  }
  for (const id of remaining.keys()) {
    if (!mutations.removeSet(id, complete).ok) return 'failed'
    complete = undefined
  }
  return complete ? 'unchanged' : 'pending'
}
