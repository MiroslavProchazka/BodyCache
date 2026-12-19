import type { Entry, Move, State, Workout } from './types'

export const exercises = [
  'Leg Press',
  'Chest Press',
  'Lat Pulldown',
  'Barbell Squat',
  'Bench Press',
  'Deadlift',
  'Seated Row',
  'Shoulder Press',
  'Biceps Curl',
  'Triceps Pushdown',
  'Leg Extension',
  'Leg Curl',
  'Romanian Deadlift',
  'Hip Thrust',
  'Calf Raise',
  'Lateral Raise',
  'Pull Up',
  'Push Up',
  'Crunch',
]
export const exerciseKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

export function selectExercise(state: State, name: string): State {
  const w = state.active
  const label = name.trim().replace(/\s+/g, ' ')
  if (!w || w.pausedAt != null || !label || label.length > 80) return state
  const matches = (n: string) => exerciseKey(n) === exerciseKey(label)
  const index = w.moves.findIndex((move) => matches(move.name))
  if (index >= 0) return { ...state, active: { ...w, index } }
  const known = [...exercises, ...state.custom].find(matches)
  return {
    ...state,
    custom: known ? state.custom : [label, ...state.custom],
    active: {
      ...w,
      index: w.moves.length,
      moves: [...w.moves, { name: known ?? label, sets: [] }],
    },
  }
}

export function previousSets(history: Workout[], name: string) {
  const key = exerciseKey(name)
  for (const w of history) {
    const sets = w.moves.filter((m) => exerciseKey(m.name) === key).flatMap((m) => m.sets)
    if (sets.length) return sets
  }
  return []
}

export type Draft = NonNullable<Move['draft']>

export function asDraft(entry?: Entry): Draft {
  return entry
    ? { kg: String(Number(entry.kg.toFixed(3))), reps: String(entry.reps) }
    : { kg: '', reps: '' }
}

export function parseDraft(draft: Draft) {
  const kg = Number(draft.kg.replace(',', '.'))
  const reps = Number(draft.reps)
  if (
    !/^(?:\d+(?:[.,]\d{0,3})?|[.,]\d{1,3})$/.test(draft.kg) ||
    kg > 2000 ||
    !/^\d{1,3}$/.test(draft.reps) ||
    reps < 1
  )
    return null
  return { kg, reps }
}

export function changeMove(w: Workout, move: Move): Workout {
  return { ...w, moves: w.moves.map((m, i) => (i === w.index ? move : m)) }
}

export function completeSet(w: Workout, draft: Draft, restSeconds: number, now: number) {
  const m = w.moves[w.index]
  const fields = parseDraft(draft)
  if (!m || !fields || w.pausedAt != null) return w
  const sets = [...m.sets, { ...fields, at: now }]
  return {
    ...changeMove(w, { name: m.name, sets }),
    restUntil: restSeconds > 0 ? now + restSeconds * 1000 : undefined,
  }
}

export function undoSet(w: Workout) {
  const m = w.moves[w.index]
  const last = m?.sets[m.sets.length - 1]
  if (!last || w.pausedAt != null) return w
  const next = changeMove(w, { ...m, sets: m.sets.slice(0, -1), draft: asDraft(last) })
  // A different exercise may own the running timer.
  const newer = w.moves.some((move) => (move.sets[move.sets.length - 1]?.at ?? 0) > last.at)
  return newer ? next : { ...next, restUntil: undefined }
}

export function togglePause(w: Workout, now: number): Workout {
  if (w.pausedAt == null) return { ...w, pausedAt: now, restUntil: undefined }
  return { ...w, pausedAt: undefined, pausedMs: w.pausedMs + Math.max(0, now - w.pausedAt) }
}

export function finishWorkout(state: State, now: number): State {
  const w = state.active
  if (!w) return state
  const moves = w.moves.filter((m) => m.sets.length).map(({ name, sets }) => ({ name, sets }))
  if (!moves.length) return state
  const resumed = w.pausedAt != null ? togglePause(w, now) : w
  const done: Workout = { start: w.start, end: now, pausedMs: resumed.pausedMs, index: 0, moves }
  return { ...state, active: undefined, history: [done, ...state.history] }
}

export function clock(seconds: number) {
  const sec = Math.max(0, Math.floor(seconds))
  const pair = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(sec / 3600)
  return (h ? h + ':' : '') + pair(Math.floor(sec / 60) % 60) + ':' + pair(sec % 60)
}
