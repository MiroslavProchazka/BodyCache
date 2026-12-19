import type { MuscleLevels } from '../exercises/BodyMap'
import { muscleDistribution, type DistInput } from '../exercises/muscleDistribution'
import { MUSCLE_LABELS, type Muscle } from '../exercises/muscleMap'
import type { ProgressSet } from './progress'

type Completed = Pick<ProgressSet, 'exerciseId' | 'exerciseName' | 'bodyPart' | 'setType'>

/** Resolve the same muscle targets as the live workout, once per exercise.
 * Scale relative to the selected period so long windows don't saturate every region.
 */
export function muscleWorkload(sets: readonly Completed[]) {
  const groups = new Map<string, DistInput>()
  let count = 0
  for (const set of sets) {
    if (set.setType === 'warmup') continue
    count++
    if (!set.exerciseId) continue
    const entry = groups.get(set.exerciseId)
    if (entry) entry.sets++
    else groups.set(set.exerciseId, { name: set.exerciseName, bodyPart: set.bodyPart, sets: 1 })
  }
  const { pts, direct } = muscleDistribution([...groups.values()])
  const ranking = (Object.keys(pts) as Muscle[])
    .map((muscle) => ({
      muscle,
      label: MUSCLE_LABELS[muscle],
      points: Math.round((pts[muscle] ?? 0) * 10) / 10,
      direct: direct[muscle] ?? 0,
    }))
    .sort((a, b) => b.points - a.points || a.label.localeCompare(b.label))
  const levels: MuscleLevels = {}
  let mapped = 0
  for (const entry of ranking) {
    mapped += entry.direct
    levels[entry.muscle] = 0.25 + (0.75 * entry.points) / ranking[0].points
  }
  return { levels, ranking, count, mapped }
}
