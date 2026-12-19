import type { State, Workout } from './types'

const timestamp = (t: number) => Number.isSafeInteger(t) && t > 0 && t <= 8640000000000000
const name = (s: string) => typeof s === 'string' && !!s.trim() && s.length <= 1000

// Reject unknown snapshots. A read or upgrade error must never reset a user's log.
function validWorkout(w: Workout, finished: boolean) {
  return (
    !!w &&
    timestamp(w.start) &&
    (finished ? w.end != null && timestamp(w.end) : w.end == null) &&
    (w.restUntil == null || timestamp(w.restUntil)) &&
    (w.pausedAt == null || timestamp(w.pausedAt)) &&
    Number.isFinite(w.pausedMs) &&
    w.pausedMs >= 0 &&
    Array.isArray(w.moves) &&
    Number.isInteger(w.index) &&
    w.index >= 0 &&
    w.index < Math.max(1, w.moves.length) &&
    w.moves.every(
      (m) =>
        !!m &&
        name(m.name) &&
        (m.draft == null || (typeof m.draft.kg === 'string' && typeof m.draft.reps === 'string')) &&
        Array.isArray(m.sets) &&
        m.sets.every(
          (e) =>
            !!e &&
            timestamp(e.at) &&
            Number.isFinite(e.kg) &&
            e.kg >= 0 &&
            Number.isSafeInteger(e.reps) &&
            e.reps > 0,
        ),
    )
  )
}

export function checkState(state: State, checkHistory = true) {
  if (
    !state ||
    state.version !== 1 ||
    !Array.isArray(state.custom) ||
    !state.custom.every(name) ||
    !Number.isInteger(state.restSeconds) ||
    state.restSeconds < 0 ||
    state.restSeconds > 86400 ||
    (state.active != null && !validWorkout(state.active, false)) ||
    !Array.isArray(state.history) ||
    (checkHistory && !state.history.every((w) => validWorkout(w, true)))
  )
    throw new Error('Unsupported or invalid workout data.')
}
