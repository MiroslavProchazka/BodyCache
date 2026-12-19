import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@evolu/react'
import { evolu } from '@/evolu/evolu'
import { setsForWorkoutExercise } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { SessionExerciseRow, ExerciseSetRow } from '@/evolu/rows'
import type { ExerciseId, ExerciseType, WorkoutExerciseId, WorkoutSessionId } from '@/evolu/schema'
import type { HistorySet } from '@/shared/utils/exerciseStats'
import { useRestTimer } from '@/shared/rest/RestTimerContext'
import { progressSeed, readRule, storeRule, type ProgressionRule } from './progression'
import { SET_FIELDS } from './setFields'
import {
  draftKey,
  loadDraft,
  storeDraft,
  setRevision,
  seedLog,
  overlayDrafts,
  sameValues,
  type DraftRow,
} from './logDraft'
import { saveLog, type UndoSet } from './saveLog'

const autoRestKey = 'bodycache:auto-rest'
const next = (rows: DraftRow[]) =>
  Math.max(
    0,
    rows.findIndex((r) => !r.id || r.planned),
  )
// An explicitly edited new row stays a draft even when a later rule happens
// to suggest exactly those values. Only untouched slots share the seed object.
const changes = (rows: DraftRow[], seed: DraftRow[]) =>
  rows.filter((r, i) => (r.id ? !sameValues(r, seed[i]) : r !== seed[i]))

/**
 * Older editors treat omitted persisted rows as explicit removals. Keep all
 * existing IDs in the v1 draft, but never include an untouched suggestion.
 */
function snapshot(rows: DraftRow[], seed: DraftRow[]) {
  const dirty = changes(rows, seed)
  return dirty.length ? rows.filter((r) => r.id || dirty.includes(r)) : null
}

interface Props {
  sessionId: WorkoutSessionId
  exerciseId: ExerciseId
  initialId?: WorkoutExerciseId
  entries: readonly SessionExerciseRow[]
  previous: readonly HistorySet[]
  type: ExerciseType
}

export function useSetEditor({ sessionId, exerciseId, initialId, entries, previous, type }: Props) {
  const rest = useRestTimer()
  const mutations = useBodyCacheMutations()
  const fields = SET_FIELDS[type]
  const [entryId, setEntryId] = useState(initialId)
  const live = useQuery(setsForWorkoutExercise(entryId ?? ('' as WorkoutExerciseId)))
  const key = draftKey(sessionId, exerciseId, entryId)
  const [rule, setRule] = useState(() => readRule(exerciseId, type))
  const buildSeed = (sets: readonly ExerciseSetRow[], current: ProgressionRule | null) => {
    const base = seedLog(sets, fields, previous)
    const seed = progressSeed(base, previous, current)
    return { seed, suggested: seed !== base }
  }
  const [state, setState] = useState(() => {
    const { seed, suggested } = buildSeed(live, rule)
    const rows = overlayDrafts(seed, loadDraft(key, live, fields) ?? [])
    const dirty = rows.indexOf(changes(rows, seed)[0])
    return {
      rows,
      seed,
      suggested,
      revision: setRevision(live),
      selected: dirty < 0 ? next(rows) : dirty,
    }
  })
  const { rows, seed, revision, selected } = state
  const row = rows[selected]
  const [undo, setUndo] = useState<(UndoSet & { draft: DraftRow }) | null>(null)
  const [autoRest, toggle] = useState(() => {
    try {
      return window.localStorage.getItem(autoRestKey) !== 'off'
    } catch {
      return true
    }
  })
  function toggleRest() {
    toggle(!autoRest)
    try {
      window.localStorage.setItem(autoRestKey, autoRest ? 'off' : 'on')
    } catch {
      /* Tab only. */
    }
  }
  const [error, setError] = useState('')
  const [storageError, setStorageError] = useState(false)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const dirty = changes(rows, seed)
  const changeRule = (updated: ProgressionRule | null) => {
    if (busy.current || revision !== setRevision(live) || !storeRule(exerciseId, updated))
      return false
    const { seed: nextSeed, suggested } = buildSeed(live, updated)
    setRule(updated)
    setState({ ...state, suggested, seed: nextSeed, rows: overlayDrafts(nextSeed, dirty) })
    return true
  }
  const persist = (newRows: DraftRow[]) => {
    setStorageError(!storeDraft(key, snapshot(newRows, seed), revision))
  }
  const select = (index: number) => {
    if (busy.current) return
    setState({ ...state, selected: index })
    setError('')
  }
  const edit = (value: Partial<DraftRow>) => {
    if (busy.current) return
    const updated = rows.map((r, i) => (i === selected ? { ...row, ...value } : r))
    setState({ ...state, rows: updated })
    persist(updated)
    setError('')
  }
  const discard = () => {
    if (busy.current) return
    persist(seed)
    setState({ ...state, rows: seed, selected: next(seed) })
    setError('')
  }

  async function commit(action: 'save' | 'undo' | 'remove') {
    if (busy.current) return
    if (revision !== setRevision(live)) {
      setError('These sets changed elsewhere. Reopen this exercise to review them before saving.')
      return
    }
    const primary =
      type === 'distance' ? 'distanceMeters' : type === 'timed' ? 'durationSec' : 'reps'
    if (action === 'save' && !(Number(row.fields[primary]) > 0)) {
      setError('Enter a positive value for ' + fields.find((f) => f.key === primary)?.label + '.')
      return
    }
    busy.current = true
    setSaving(true)
    setError('')
    let confirmed = false
    const timeout = window.setTimeout(() => {
      if (mounted.current)
        setError('Save not confirmed. Reopen this exercise to check before trying again.')
    }, 15000)
    try {
      let acknowledge!: () => void
      const written = new Promise<void>((resolve) => {
        acknowledge = resolve
      })
      let block = entryId
      let reversal: UndoSet | null = null
      let affected = row.id
      if (action === 'save') {
        const result = saveLog(
          mutations,
          { sessionId, exerciseId, entryId, entries, sets: live, row, fields, autoRest },
          acknowledge,
        )
        if (!result) throw new Error()
        block = result.block
        reversal = result.undo
        affected = result.undo.id
      } else if (action === 'undo' && undo) {
        affected = undo.id
        const result = undo.patch
          ? mutations.updateSet(undo.id, undo.patch, acknowledge)
          : mutations.removeSet(undo.id, acknowledge)
        if (!result.ok) throw new Error()
      } else if (action === 'remove' && affected) {
        if (!mutations.removeSet(affected, acknowledge).ok) throw new Error()
      } else throw new Error()
      if (!block) throw new Error()
      await written
      confirmed = true
      const fresh = await evolu.loadQuery(setsForWorkoutExercise(block))
      // Do not rebase other edits across a concurrent write to another set.
      if (
        setRevision(live.filter((s) => s.id !== affected)) !==
        setRevision(fresh.filter((s) => s.id !== affected))
      ) {
        throw new Error()
      }
      const removed = action === 'remove' || (action === 'undo' && !undo?.patch)
      const position = fresh.findIndex((s) => s.id === affected)
      if ((position === -1) !== removed) throw new Error()
      const { seed: newSeed, suggested } = buildSeed(fresh, rule)
      const pending = dirty.filter((r) => (action === 'undo' ? r.id !== affected : r !== row))
      // Undoing a new set should recover what was typed, unless a newer
      // unsaved set already occupies that slot. Never overwrite the newer draft.
      if (action === 'undo' && undo && !undo.patch && !pending.some((r) => !r.id)) {
        pending.push(undo.draft)
      }
      const newRows = overlayDrafts(newSeed, pending)
      const newRevision = setRevision(fresh)
      const newKey = draftKey(sessionId, exerciseId, block)
      const stored = storeDraft(newKey, snapshot(newRows, newSeed), newRevision)
      if (stored && key !== newKey) storeDraft(key, null, revision)
      if (!mounted.current) return
      setStorageError(!stored)
      setEntryId(block)
      setUndo(reversal ? { ...reversal, draft: row } : null)
      setState({
        rows: newRows,
        seed: newSeed,
        suggested,
        revision: newRevision,
        selected: action === 'undo' && position >= 0 ? position : next(newRows),
      })
      if (reversal?.resting) rest.start()
      if (action === 'undo' && undo?.resting) rest.skip()
      setError('')
    } catch {
      if (!mounted.current) return
      if (confirmed) {
        setError('Sets changed during the save. Reopen this exercise to check the result.')
        return
      }
      setError('Could not save your set. Your changes are still here.')
    } finally {
      window.clearTimeout(timeout)
      busy.current = false
      if (mounted.current) setSaving(false)
    }
  }

  return {
    rule,
    changeRule,
    suggested: state.suggested && !row.id && !dirty.includes(row),
    entryId,
    fields,
    rows,
    row,
    selected,
    select,
    edit,
    discard,
    dirty,
    undo,
    autoRest,
    toggleRest,
    error,
    storageError,
    saving,
    commit,
    rest,
  }
}
