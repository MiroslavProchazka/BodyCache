import { useSyncExternalStore } from 'react'
import { useQuery } from '@evolu/react'
import { activeWorkoutSession } from '@/evolu/queries'
import type { WorkoutSessionRow } from '@/evolu/rows'

// Tab-local selection. A sync conflict must never close or delete either workout.
const key = 'bodycache:active-workout'
let selected: string | null = null
try {
  selected = sessionStorage.getItem(key)
} catch {
  /* memory-only mode */
}
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function selectWorkout(id: string) {
  selected = id
  try {
    sessionStorage.setItem(key, id)
  } catch {
    /* memory-only mode */
  }
  for (const listener of listeners) listener()
}
export function selectedWorkout(rows: readonly WorkoutSessionRow[], id = selected) {
  return rows.find((row) => row.id === id) ?? rows[0]
}
export function useActiveWorkout() {
  const id = useSyncExternalStore(subscribe, () => selected)
  return selectedWorkout(useQuery(activeWorkoutSession), id)
}
