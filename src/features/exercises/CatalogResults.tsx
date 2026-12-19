import { useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { Demo } from './Demo'
import { stepsFromNotes } from './cues'
import { Plus, BookOpen } from 'lucide-react'
import { useEvolu } from '@/evolu/evolu'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { ExerciseId } from '@/evolu/schema'
import type { ExerciseRow } from '@/evolu/rows'
import { metaLine } from '@/shared/utils/bodyParts'
import { useScrollParent } from '@/shared/utils/useScrollParent'
import { useListScrollMargin } from './useListScrollMargin'
import { enqueueStarterMedia } from './starterMedia'
import type { StarterExercise } from './starterCatalog'
import { normalizeExerciseName } from './exerciseName'
import { matchesExerciseFilter } from './exerciseFilter'
import { useStarterCatalog } from './useStarterCatalog'

interface CatalogProps {
  exercises: readonly ExerciseRow[]
  search: string
  part: string | null
  hasLocalResults: boolean
  revision: string
  onPick: (id: ExerciseId) => void
}

export function CatalogResults({
  exercises,
  search,
  part,
  hasLocalResults,
  revision,
  onPick,
}: CatalogProps) {
  const { catalog, failed, retry } = useStarterCatalog()
  const { insert } = useEvolu()
  const { attachDemo } = useBodyCacheMutations()
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const pending = useRef<symbol | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      pending.current = null
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const candidates = useMemo(() => {
    const seen = new Set(exercises.map((row) => normalizeExerciseName(row.name ?? '')))
    return (
      catalog?.filter((row) => {
        const key = normalizeExerciseName(row.name)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      }) ?? []
    )
  }, [exercises, catalog])
  const matches = useMemo(
    () => candidates.filter((row) => matchesExerciseFilter(row, search, part)),
    [candidates, search, part],
  )

  const add = (entry: StarterExercise) => {
    if (pending.current) return
    const { name, type, bodyPart, equipment, animation } = entry
    const local = exercises.find(
      (row) => normalizeExerciseName(row.name ?? '') === normalizeExerciseName(name),
    )
    if (local) return onPick(local.id)
    const request = Symbol(name)
    pending.current = request
    setSaving(name)
    setError('')
    // Navigate only when the logger's exercise query can see the new row.
    const result = insert(
      'exercise',
      { name, type, bodyPart, equipment, notes: null },
      {
        onComplete: () => {
          if (!result.ok || pending.current !== request) return
          pending.current = null
          if (timer.current) clearTimeout(timer.current)
          const id = result.value.id
          if (animation)
            enqueueStarterMedia([{ exerciseId: id, animationUrl: animation }], {
              attachPrimaryPhoto: attachDemo,
            })
          onPick(id)
        },
      },
    )
    if (!result.ok) {
      pending.current = null
      setSaving(null)
      setError('Could not save this exercise. Try again.')
      return
    }
    timer.current = setTimeout(() => {
      pending.current = null
      setSaving(null)
      setError('Save not confirmed. Check your library before trying again.')
    }, 15000)
  }

  if (failed)
    return (
      <div
        role="status"
        className="mt-4 rounded-control bg-surface px-4 pt-3 text-caption text-soft"
      >
        The catalog is unavailable. You can still use saved exercises.
        <button
          type="button"
          className="block min-h-touch font-semibold text-accent"
          onClick={retry}
        >
          Retry catalog
        </button>
      </div>
    )
  if (!catalog)
    return (
      <p role="status" className="py-4 text-caption text-muted">
        Loading catalog…
      </p>
    )
  if (!matches.length && !error && !saving)
    return hasLocalResults ? null : (
      <p role="status" className="py-10 text-center text-sm text-muted">
        No exercises match.
      </p>
    )
  return (
    <section aria-label="Catalog" className="mt-4">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-white">Catalog</h2>
        <span className="tnum text-caption text-muted">{matches.length} available</span>
      </div>
      <p className="mb-2 text-caption text-muted" role="status">
        {saving ? 'Saving ' + saving + '…' : 'Tap an exercise to save it to your library.'}
      </p>
      {error && (
        <p role="alert" className="py-2 text-caption text-danger">
          {error}
        </p>
      )}
      <CatalogList
        entries={matches}
        disabled={!!saving}
        onAdd={add}
        revision={revision + error + String(saving)}
      />
    </section>
  )
}

function CatalogList({
  entries,
  disabled,
  onAdd,
  revision,
}: {
  entries: readonly StarterExercise[]
  disabled: boolean
  onAdd: (entry: StarterExercise) => void
  revision: string
}) {
  const [preview, setPreview] = useState<StarterExercise | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const parent = useScrollParent(listRef)
  const scrollMargin = useListScrollMargin(listRef, parent, true, revision)
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parent,
    estimateSize: () => 78,
    getItemKey: (index) => entries[index].name,
    overscan: 5,
    scrollMargin,
  })
  return (
    <>
      {preview && (
        <ConfirmSheet
          open
          title={preview.name}
          body={
            <>
              <p className="mb-3 text-caption">{metaLine(preview.bodyPart, preview.equipment)}</p>
              {preview.animation && <Demo src={preview.animation} />}
              {preview.cues && (
                <ol className="ml-5 list-decimal space-y-2 text-soft">
                  {stepsFromNotes(preview.cues).map((text, index) => (
                    <li key={index}>{text}</li>
                  ))}
                </ol>
              )}
            </>
          }
          confirmLabel="Add exercise"
          cancelLabel="Close preview"
          onClose={() => setPreview(null)}
          onConfirm={() => {
            setPreview(null)
            onAdd(preview)
          }}
        />
      )}
      <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => {
          const entry = entries[row.index]
          return (
            <div
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className="absolute left-0 top-0 flex w-full items-stretch gap-1 pb-2"
              style={{ transform: 'translateY(' + (row.start - scrollMargin) + 'px)' }}
            >
              <button
                type="button"
                onClick={() => onAdd(entry)}
                disabled={disabled}
                aria-label={'Add ' + entry.name}
                className="flex min-h-touch min-w-0 flex-1 items-center gap-2 rounded-control bg-surface px-3 py-3 text-left disabled:opacity-60"
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-control font-semibold text-white">
                    {entry.name}
                  </span>
                  <span className="block text-caption text-muted">
                    {metaLine(entry.bodyPart, entry.equipment)}
                  </span>
                </span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-inset text-accent">
                  <Plus size={19} aria-hidden="true" />
                </span>
              </button>
              {(entry.cues || entry.animation) && (
                <button
                  type="button"
                  aria-label={'Preview ' + entry.name}
                  aria-haspopup="dialog"
                  className="grid min-h-touch w-12 shrink-0 place-items-center rounded-control bg-surface text-accent"
                  disabled={disabled}
                  onClick={() => setPreview(entry)}
                >
                  <BookOpen size={19} />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
