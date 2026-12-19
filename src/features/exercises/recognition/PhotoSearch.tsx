import { lazy, Suspense, useState } from 'react'
import { ScanLine } from 'lucide-react'
import type { ExerciseRow } from '@/evolu/rows'
import type { ExerciseId } from '@/evolu/schema'

interface PhotoSearchProps {
  exercises: readonly ExerciseRow[]
  onPick: (id: ExerciseId) => void
}

const PhotoSearchDialog = lazy(() => import('./PhotoSearchDialog'))

export function PhotoSearch({ exercises, onPick }: PhotoSearchProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="inline-flex min-h-touch flex-1 items-center justify-center gap-2 rounded-control bg-surface px-3 text-control font-semibold text-accent"
        onClick={() => setOpen(true)}
      >
        <ScanLine size={19} aria-hidden="true" /> Find by photo
      </button>
      {open && (
        <Suspense
          fallback={
            <p role="status" className="text-caption text-muted">
              Opening photo search…
            </p>
          }
        >
          <PhotoSearchDialog exercises={exercises} onPick={onPick} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  )
}
