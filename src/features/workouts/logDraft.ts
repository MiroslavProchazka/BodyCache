import type { ExerciseSetRow } from '@/evolu/rows'
import { ExerciseId, WorkoutExerciseId, type ExerciseSetId, type SetType } from '@/evolu/schema'
import { workingSets, type HistorySet } from '@/shared/utils/exerciseStats'
import { DEFAULT_VALUES, type SetFieldDef, type SetFieldKey } from './setFields'
import { narrowSetType } from './setTypes'
import { clampRpe } from './rpe'

export type DraftSet = Partial<Record<SetFieldKey, number>>

export interface DraftRow {
  id?: ExerciseSetId
  fields: DraftSet
  setType: SetType | null
  rpe: number | null
  /** Plan and repeat targets stay incomplete until selected. */
  planned?: boolean
}

const prefix = 'bodycache:log:v1:'
export const draftKey = (sessionId: string, exerciseId: string, entryId?: string) =>
  prefix + JSON.stringify([sessionId, exerciseId, entryId ?? null])

/** Include revisions so a restored draft cannot overwrite newly synced sets. */
export const setRevision = (sets: readonly ExerciseSetRow[]) =>
  JSON.stringify(sets.map((s) => [s.id, s.updatedAt]))

export function loadDraft(
  key: string,
  sets: readonly ExerciseSetRow[],
  fields: readonly SetFieldDef[],
): DraftRow[] | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const { rows, revision } = JSON.parse(raw)
    if (!Array.isArray(rows) || !rows.length || revision !== setRevision(sets)) return null
    const remaining = new Map(sets.map((s) => [s.id, s]))
    for (const row of rows) {
      // Only accept IDs from this block, once each, and only its metric fields.
      const saved = remaining.get(row.id)
      if (row.id !== undefined && !remaining.delete(row.id)) return null
      if (
        row.planned !== undefined &&
        (typeof row.planned !== 'boolean' || !saved || saved.completedAt)
      )
        return null
      if (row.setType !== narrowSetType(row.setType) || row.rpe !== clampRpe(row.rpe)) return null
      if (Object.keys(row.fields).length !== fields.length) return null
      for (const f of fields) {
        const value = row.fields[f.key]
        if (!Number.isFinite(value) || value < 0 || (f.integer && !Number.isSafeInteger(value)))
          return null
      }
    }
    return rows
  } catch {
    // Invalid JSON or unavailable local storage must never block the logger.
    return null
  }
}

/** Cache only unsaved changes for the active session, never photos or notes. */
export function storeDraft(key: string, rows: DraftRow[] | null, revision: string): boolean {
  try {
    if (rows) window.localStorage.setItem(key, JSON.stringify({ rows, revision }))
    else window.localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

function sessionDraftKeys(sessionId: string) {
  try {
    const start = prefix + '[' + JSON.stringify(sessionId) + ','
    return Object.keys(window.localStorage).filter((key) => key.startsWith(start))
  } catch {
    return []
  }
}

/** Only route to validated IDs. Corrupt drafts must not break workout navigation. */
export function sessionDrafts(
  sessionId: string,
): { exerciseId: ExerciseId; entryId: WorkoutExerciseId | null }[] {
  const links: { exerciseId: ExerciseId; entryId: WorkoutExerciseId | null }[] = []
  for (const key of sessionDraftKeys(sessionId)) {
    try {
      const parts: unknown = JSON.parse(key.slice(prefix.length))
      if (!Array.isArray(parts) || parts.length !== 3 || parts[0] !== sessionId) continue
      const exercise = ExerciseId.fromUnknown(parts[1])
      const block = parts[2] === null ? null : WorkoutExerciseId.fromUnknown(parts[2])
      if (!exercise.ok || (block && !block.ok)) continue
      const data = JSON.parse(window.localStorage.getItem(key) ?? 'null')
      if (typeof data?.revision !== 'string' || !Array.isArray(data.rows) || !data.rows.length)
        continue
      links.push({ exerciseId: exercise.value, entryId: block?.value ?? null })
    } catch {
      /* Skip just this invalid entry. */
    }
  }
  return links
}

export function hasSessionDrafts(sessionId: string) {
  return sessionDraftKeys(sessionId).length > 0
}

export function clearSessionDrafts(sessionId: string) {
  for (const key of sessionDraftKeys(sessionId)) storeDraft(key, null, '')
}

/** One editable row at the end, unless a plan has outstanding targets. */
export function seedLog(
  sets: readonly ExerciseSetRow[],
  fields: readonly SetFieldDef[],
  previous: readonly HistorySet[],
): DraftRow[] {
  const pick = (source?: Partial<Record<SetFieldKey, number | null>>) => {
    const values: DraftSet = {}
    for (const { key } of fields) values[key] = source?.[key] ?? DEFAULT_VALUES[key]
    return values
  }
  const rows: DraftRow[] = sets.map((s) => ({
    id: s.id,
    fields: pick(s),
    setType: narrowSetType(s.setType),
    rpe: clampRpe(s.rpe),
    planned: s.completedAt == null ? true : undefined,
  }))
  if (!rows.some((r) => r.planned)) {
    const last = workingSets(sets).slice(-1)[0] ?? workingSets(previous).slice(-1)[0]
    const corresponding = previous[sets.length]
    rows.push({
      fields: pick(corresponding ?? last),
      setType: narrowSetType(corresponding?.setType),
      rpe: null,
    })
  }
  return rows
}

export function sameValues(a: DraftRow, b: DraftRow | undefined) {
  return (
    !!b &&
    a.setType === b.setType &&
    a.rpe === b.rpe &&
    Object.keys(a.fields).every((k) => a.fields[k as SetFieldKey] === b.fields[k as SetFieldKey])
  )
}

/** Rebase untouched drafts by ID, never by position. The synthetic next row
 * does not count as a pending edit until the user actually changes it. */
export function overlayDrafts(seed: DraftRow[], changes: DraftRow[]): DraftRow[] {
  const saved = seed
    .filter((r) => r.id)
    .map((r) => {
      const edit = changes.find((c) => c.id === r.id)
      return edit ? { ...edit, planned: r.planned } : r
    })
  const additions = changes.filter((r) => !r.id)
  return [...saved, ...(additions.length ? additions : seed.filter((r) => !r.id))]
}
