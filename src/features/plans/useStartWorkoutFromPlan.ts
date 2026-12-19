import { useCallback } from 'react'
import { evolu } from '@/evolu/evolu'
import { planExercises, planSetsForPlan } from '@/evolu/queries'
import { useWorkoutStart } from '@/features/workouts/useWorkoutStart'
import type { ExerciseId, PlanId, WorkoutSessionId } from '@/evolu/schema'
import { byOrderIndex, planSetToSetInput } from './planToSession'

export const useStartWorkoutFromPlan = () => {
  const start = useWorkoutStart()
  return useCallback(
    async (planId: PlanId): Promise<WorkoutSessionId | null> =>
      start(async () => {
        const [exercises, sets] = await Promise.all([
          evolu.loadQuery(planExercises(planId)),
          evolu.loadQuery(planSetsForPlan(planId)),
        ])

        return byOrderIndex(exercises).map((ex) => ({
          exerciseId: ex.exerciseId as ExerciseId,
          supersetGroup: ex.supersetGroup ?? null,
          sets: byOrderIndex(sets.filter((s) => s.planExerciseId === ex.id)).map(planSetToSetInput),
        }))
      }),
    [start],
  )
}
