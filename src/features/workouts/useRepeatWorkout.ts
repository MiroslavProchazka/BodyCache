import { useCallback } from 'react'
import { evolu } from '@/evolu/evolu'
import { sessionExercises, sessionSetsForRepeat } from '@/evolu/queries'
import { useWorkoutStart } from '@/features/workouts/useWorkoutStart'
import type { ExerciseId, WorkoutSessionId } from '@/evolu/schema'
import { byOrderIndex } from '@/features/plans/planToSession'
import { repeatSetToSetInput } from './sessionToSession'

export const useRepeatWorkout = () => {
  const start = useWorkoutStart()
  return useCallback(
    async (sourceSessionId: WorkoutSessionId): Promise<WorkoutSessionId | null> =>
      start(async () => {
        const [exercises, sets] = await Promise.all([
          evolu.loadQuery(sessionExercises(sourceSessionId)),
          evolu.loadQuery(sessionSetsForRepeat(sourceSessionId)),
        ])

        return byOrderIndex(exercises).map((ex) => ({
          exerciseId: ex.exerciseId as ExerciseId,
          supersetGroup: ex.supersetGroup ?? null,
          sets: byOrderIndex(sets.filter((s) => s.workoutExerciseId === ex.id)).map(
            repeatSetToSetInput,
          ),
        }))
      }),
    [start],
  )
}
