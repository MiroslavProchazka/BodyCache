import type { ExerciseSetRow } from '@/evolu/rows'
import type { ExerciseSetId, SetType } from '@/evolu/schema'
import type { SetFieldDef, SetFieldKey } from './setFields'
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

export function hasSessionDrafts(sessionId: string) {
  return sessionDraftKeys(sessionId).length > 0
}

export function clearSessionDrafts(sessionId: string) {
  for (const key of sessionDraftKeys(sessionId)) storeDraft(key, null, '')
}
