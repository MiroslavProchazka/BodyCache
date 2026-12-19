import { useMemo } from 'react'
import { useQuery } from '@evolu/react'
import type { ExerciseId } from '@/evolu/schema'
import { completedSetsIndex, recentSetsIndex } from '@/evolu/queries'
import { buildLastPerformanceIndex, type ExercisePerformanceSummary } from './lastPerformance'

/**
 * The per-exercise last-performance map, computed once per page from a single
 * `completedSetsIndex` query. Pages call this and hand each card/row its summary
 * as a prop, so no card runs a query of its own (see `lastPerformance.ts`).
 */
export const useLastPerformanceIndex = (
  ids?: readonly ExerciseId[],
): ReadonlyMap<string, ExercisePerformanceSummary> => {
  const query = useMemo(() => (ids ? recentSetsIndex(ids) : completedSetsIndex), [ids])
  const rows = useQuery(query)
  return useMemo(() => buildLastPerformanceIndex(rows), [rows])
}
