export type Entry = { kg: number; reps: number; at: number }
export type Move = { name: string; sets: Entry[]; draft?: { kg: string; reps: string } }
export type Workout = {
  start: number
  end?: number
  pausedAt?: number
  pausedMs: number
  moves: Move[]
  restUntil?: number
  index: number
}
export type State = {
  version: 1
  active?: Workout
  history: Workout[]
  restSeconds: number
  custom: string[]
}
export const emptyState = (): State => ({ version: 1, history: [], custom: [], restSeconds: 90 })
export type Update = (next: State) => void
