import { useCallback } from 'react'
import { evolu } from '@/evolu/evolu'
import { activeWorkoutSession } from '@/evolu/queries'
import { useBodyCacheMutations, type AddSetInput } from '@/evolu/mutations'
import type { ExerciseId, WorkoutSessionId } from '@/evolu/schema'
import { useToast } from '@/shared/components/Toast'
import { selectedWorkout, selectWorkout } from './useActiveWorkout'

interface Block {
  exerciseId: ExerciseId
  supersetGroup: string | null
  sets: AddSetInput[]
}

let starting = false
/** Serialize starts across tabs where supported. All reads and conversions
 * precede the single Evolu microtask so validation rejects the whole batch. */
export function useWorkoutStart() {
  const { startWorkoutSession, addExerciseToWorkout, addSet } = useBodyCacheMutations()
  const { showToast } = useToast()
  return useCallback(
    async (prepare?: () => Promise<Block[]>): Promise<WorkoutSessionId | null> => {
      if (starting) return null
      starting = true
      async function open() {
        const current = async () => selectedWorkout(await evolu.loadQuery(activeWorkoutSession))
        let active = await current()
        const blocks = !active && prepare ? await prepare() : []
        if (!active && prepare) active = await current()
        if (active) {
          if (prepare)
            showToast('Workout already open. Finish or discard it before starting another.', {
              durationMs: 4500,
            })
          return active.id
        }
        if (prepare && (!blocks.length || blocks.some((block) => !block.exerciseId)))
          throw new Error('Empty workout')
        return new Promise<WorkoutSessionId>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Unconfirmed write')), 15000)
          const fail = () => {
            clearTimeout(timeout)
            reject(new Error('Invalid workout'))
          }
          const session = startWorkoutSession(() => {
            clearTimeout(timeout)
            if (session.ok) resolve(session.value.id)
          })
          if (!session.ok) return fail()
          for (const [index, block] of blocks.entries()) {
            const entry = addExerciseToWorkout(
              session.value.id,
              block.exerciseId,
              index,
              block.supersetGroup,
            )
            if (!entry.ok) return fail()
            for (const set of block.sets) if (!addSet(entry.value.id, set).ok) return fail()
          }
        })
      }
      try {
        const id = navigator.locks
          ? await navigator.locks.request('bodycache:start', open)
          : await open()
        selectWorkout(id)
        return id
      } catch {
        showToast('Could not confirm workout start. Check Today before retrying.', {
          durationMs: 4500,
        })
        return null
      } finally {
        starting = false
      }
    },
    [startWorkoutSession, addExerciseToWorkout, addSet, showToast],
  )
}
