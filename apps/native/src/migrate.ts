import type { Entry, Move, State, Workout } from './types'

export const MAX_IMPORT_BYTES = 16 * 1024 * 1024
type Row = Record<string, unknown>
type RecordRow = Row & { id: string }
const isRow = (x: unknown): x is Row => !!x && typeof x === 'object' && !Array.isArray(x)
const id = (x: unknown): x is string => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x)
const count = (x: unknown): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= 0

function timestamp(x: unknown) {
  if (typeof x !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(x)) return null
  const t = Date.parse(x)
  if (!(t > 0) || new Date(t).toISOString() !== x.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z'))
    return null
  return t
}

function parse(text: string) {
  // The picker enforces the byte limit before decoding. Also bound direct calls.
  if (text.length > MAX_IMPORT_BYTES) throw new Error('Choose a JSON backup up to 16 MiB.')
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    throw new Error('Choose a readable BodyCache v3 JSON backup.')
  }
  if (
    !isRow(root) ||
    root.format !== 'bodycache-backup' ||
    root.version !== 3 ||
    !isRow(root.tables) ||
    !Array.isArray(root.photos)
  ) {
    throw new Error('Expected a BodyCache v3 JSON backup.')
  }
  const tables = root.tables
  function read(name: string) {
    const rows = tables[name]
    if (!Array.isArray(rows) || rows.length > 100000)
      throw new Error('Missing or oversized backup table.')
    const ids = new Set<string>()
    for (const row of rows) {
      if (!isRow(row) || !id(row.id) || ids.has(row.id))
        throw new Error('Invalid or duplicate backup record.')
      ids.add(row.id)
    }
    return rows as RecordRow[]
  }
  return {
    exercises: read('exercise'),
    sessions: read('workoutSession'),
    blocks: read('workoutExercise'),
    sets: read('exerciseSet'),
  }
}

function children(rows: RecordRow[], key: string) {
  const groups = new Map<string, RecordRow[]>()
  for (const row of rows) {
    const parent = row[key]
    if (!id(parent) || row.isDeleted || !count(row.orderIndex)) continue
    const list = groups.get(parent) ?? []
    list.push(row)
    groups.set(parent, list)
  }
  for (const list of groups.values())
    list.sort((a, b) => Number(a.orderIndex) - Number(b.orderIndex))
  return groups
}

function entry(row: Row, type: unknown): Entry | null {
  const at = timestamp(row.completedAt)
  const kg = type === 'bodyweight' ? (row.addedWeightKg ?? 0) : row.weightKg
  if (
    at == null ||
    typeof kg !== 'number' ||
    !Number.isFinite(kg) ||
    kg < 0 ||
    kg > 2000 ||
    !count(row.reps) ||
    row.reps < 1 ||
    row.reps > 999 ||
    (row.assistanceWeightKg != null && row.assistanceWeightKg !== 0)
  )
    return null
  return { kg, reps: row.reps, at }
}

// Project a web backup onto the subset this client can represent. Never retain
// raw rows, photos, free-text notes or unrelated fields in the resulting state.
export function previewImport(state: State, json: string) {
  const { exercises, sessions, blocks, sets } = parse(json)
  const byId = new Map(exercises.map((ex) => [ex.id, ex]))
  const movesFor = children(blocks, 'workoutSessionId')
  const setsFor = children(sets, 'workoutExerciseId')
  const existing = new Set(state.history.map((w) => w.start))
  if (state.active) existing.add(state.active.start)
  const additions: Workout[] = []
  let accepted = 0
  for (const session of sessions) {
    if (session.status !== 'finished' || session.isDeleted) continue
    const start = timestamp(session.startedAt)
    const end = timestamp(session.finishedAt)
    if (start == null || end == null || end < start || existing.has(start)) continue
    const moves: Move[] = []
    for (const block of movesFor.get(session.id) ?? []) {
      if (!id(block.exerciseId)) continue
      const exercise = byId.get(block.exerciseId)
      // A deleted exercise may remain as a historical label in the web backup.
      if (
        !exercise ||
        typeof exercise.name !== 'string' ||
        exercise.name.length > 1000 ||
        (exercise.type !== 'strength' && exercise.type !== 'bodyweight')
      )
        continue
      const name = exercise.name.trim().replace(/\s+/g, ' ')
      if (!name || name.length > 80 || /[\u0000-\u001f]/.test(name)) continue
      const entries: Entry[] = []
      for (const set of setsFor.get(block.id) ?? []) {
        const value = entry(set, exercise.type)
        if (value) entries.push(value)
      }
      if (entries.length) {
        moves.push({ name, sets: entries })
        accepted += entries.length
      }
    }
    if (!moves.length) continue
    // Despite its name, pausedTotalSec on a finished web session holds active time.
    const pausedMs = count(session.pausedTotalSec)
      ? Math.max(0, end - start - session.pausedTotalSec * 1000)
      : 0
    additions.push({ start, end, pausedMs, moves, index: 0 })
    existing.add(start)
  }
  const added = additions.length
  const skipped = sessions.length - added
  const history = [...state.history, ...additions].sort((a, b) => b.start - a.start)
  const message = [
    `Workouts to add: ${added}. Sets: ${accepted}.`,
    `Skipped: ${skipped} workouts and ${sets.length - accepted} sets, including duplicates, drafts and unsupported entries.`,
    'Only strength and unassisted bodyweight history. Bodyweight uses added kg. No photos, plans, notes or set tags. Existing workouts stay unchanged.',
  ].join('\n\n')
  return { next: added ? { ...state, history } : state, added, skipped, message }
}
