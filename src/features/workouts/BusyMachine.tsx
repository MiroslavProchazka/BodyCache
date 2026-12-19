import { lazy, Suspense, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ArrowRight, Shuffle } from 'lucide-react'
import type { ExerciseRow } from '@/evolu/rows'
import type { ExerciseId } from '@/evolu/schema'
import { allExercises } from '@/evolu/queries'
import { humanize } from '@/shared/utils/bodyParts'

const CatalogResults = lazy(() =>
  import('@/features/exercises/CatalogResults').then((m) => ({ default: m.CatalogResults })),
)

type Choice = Pick<ExerciseRow, 'id' | 'name' | 'bodyPart' | 'equipment' | 'type' | 'gymId'>
/** Match the same body part. Prefer a different setup and the same metric
 * type. A match is a browsing aid, not a claim of biomechanical equivalence. */
function alternatives<T extends Choice>(exercise: Choice, library: readonly T[]) {
  if (!exercise.bodyPart || exercise.bodyPart === 'other') return []
  const score = (row: T) =>
    (row.equipment && row.equipment !== 'other' && row.equipment !== exercise.equipment ? 2 : 0) +
    (row.type === exercise.type ? 1 : 0)
  return library
    .filter(
      (row) =>
        row.id !== exercise.id &&
        row.bodyPart === exercise.bodyPart &&
        !!row.name &&
        (!exercise.gymId || !row.gymId || row.gymId === exercise.gymId),
    )
    .sort((a, b) => score(b) - score(a))
    .slice(0, 4)
}

function Choices({ exercise }: { exercise: Choice }) {
  const navigate = useNavigate()
  const exercises = useQuery(allExercises)
  const [catalog, setCatalog] = useState(false)
  const choices = useMemo(() => alternatives(exercise, exercises), [exercise, exercises])
  const pick = (id: ExerciseId) => navigate('/workout/log/' + id)
  const part = exercise.bodyPart
  if (!part || part === 'other')
    return (
      <div className="text-sm text-muted">
        No specific body part saved for this exercise.
        <button
          className="block min-h-touch font-semibold text-accent"
          type="button"
          onClick={() => navigate('/workout/add')}
        >
          Browse exercises
        </button>
      </div>
    )
  return (
    <section aria-label="Alternative exercises" className="pb-2">
      <p className="mb-2 text-sm text-muted">
        {humanize(part)} · Different equipment first. Your original sets and drafts stay intact.
      </p>
      <div className="space-y-2">
        {choices.map((c) => (
          <button
            type="button"
            key={c.id}
            aria-label={'Log ' + c.name}
            className="flex min-h-touch w-full items-center gap-2 rounded-control bg-surface px-3 py-2 text-left"
            onClick={() => pick(c.id)}
          >
            <span className="min-w-0 flex-1">
              <span className="block break-words text-control font-semibold">{c.name}</span>
              <span className="text-caption text-muted">
                {humanize(c.equipment) || 'Equipment not set'}
              </span>
            </span>
            <span className="flex items-center gap-1 text-sm font-semibold text-accent">
              Log <ArrowRight size={16} aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      {!choices.length && (
        <p className="text-sm text-muted">No other saved exercises for this body part.</p>
      )}
      <button
        type="button"
        aria-expanded={catalog}
        className="min-h-touch text-sm font-semibold text-accent"
        onClick={() => setCatalog(!catalog)}
      >
        {catalog ? 'Hide catalog' : 'Browse ' + humanize(part).toLowerCase() + ' catalog'}
      </button>
      {catalog && (
        <Suspense fallback={<p role="status">Loading catalog…</p>}>
          <CatalogResults
            exercises={exercises}
            part={part}
            search=""
            hasLocalResults={false}
            revision={exercise.id}
            onPick={pick}
          />
        </Suspense>
      )}
    </section>
  )
}

export function BusyMachine({
  exercise,
  disabled,
  open,
  onToggle,
}: {
  exercise: Choice
  disabled: boolean
  open: boolean
  onToggle: () => void
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <button
        type="button"
        className="flex min-h-touch items-center gap-2 text-sm font-semibold text-accent"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Shuffle size={16} aria-hidden="true" />
        {open ? 'Close alternatives' : 'Machine busy? Find alternatives'}
      </button>
      {open && (
        <Suspense fallback={<p role="status">Loading exercises…</p>}>
          <Choices exercise={exercise} />
        </Suspense>
      )}
    </fieldset>
  )
}
