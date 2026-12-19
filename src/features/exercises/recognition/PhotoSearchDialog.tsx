import { GymName } from '@/features/gyms/GymName'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useQuery } from '@evolu/react'
import { Camera, ImagePlus, ChevronRight, X } from 'lucide-react'
import { allExercisePhotos } from '@/evolu/queries'
import type { ExerciseRow } from '@/evolu/rows'
import type { ExerciseId } from '@/evolu/schema'
import { Button } from '@/shared/components/Button'
import { metaLine } from '@/shared/utils/bodyParts'
import { usePhotoUrl } from '@/shared/utils/usePhotoUrl'
import { candidatesFor, matchPhotos, MAX_PHOTOS, MAX_MIB } from './matchPhotos'

type Results = Awaited<ReturnType<typeof matchPhotos>>
interface Props {
  exercises: readonly ExerciseRow[]
  onPick: (id: ExerciseId) => void
  onClose: () => void
}

export default function PhotoSearchDialog({ exercises, onPick, onClose }: Props) {
  const photos = useQuery(allExercisePhotos)
  const candidates = useMemo(() => candidatesFor(exercises, photos), [exercises, photos])
  const dialog = useRef<HTMLDialogElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  const [results, setResults] = useState<Results | null>(null)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => {
      active.current?.abort()
      panel.close()
    }
  }, [])
  const dismiss = () => {
    active.current?.abort()
    onClose()
  }
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setProgress(0)
    setResults(null)
    setError('')
    try {
      const data = await matchPhotos(file, candidates, controller.signal, setProgress)
      if (!controller.signal.aborted) setResults(data)
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error && !(cause instanceof DOMException)
            ? cause.message
            : 'Could not read saved photos on this device.',
        )
    } finally {
      if (!controller.signal.aborted) setProgress(null)
    }
  }

  return (
    <dialog
      ref={dialog}
      onCancel={dismiss}
      aria-labelledby="photo-search-title"
      className="m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-divider bg-surface p-5 text-white backdrop:bg-black/70"
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <h2 id="photo-search-title" className="font-display text-xl font-bold">
          Find by photo
        </h2>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close photo search"
          className="grid size-touch shrink-0 place-items-center rounded-full bg-inset"
        >
          <X size={20} />
        </button>
      </header>
      {!candidates.length ? (
        <p role="status" className="text-sm text-soft">
          Save a machine photo in the exercise setup first. Catalog animations are excluded.
        </p>
      ) : (
        <>
          <p className="text-sm text-soft">
            Center the machine from the same angle as your saved photo. BodyCache compares up to{' '}
            {MAX_PHOTOS} recent still photos on this device. It never saves or uploads your search
            photo.
          </p>
          <input
            type="file"
            ref={camera}
            hidden
            capture="environment"
            accept="image/*"
            aria-label="Camera photo"
            onChange={choose}
          />
          <input
            type="file"
            ref={picker}
            hidden
            accept="image/*"
            aria-label="Saved photo"
            onChange={choose}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              className="min-w-[9rem] flex-1"
              disabled={progress !== null}
              onClick={() => camera.current?.click()}
            >
              <Camera size={19} aria-hidden="true" />
              Take photo
            </Button>
            <Button
              type="button"
              className="min-w-[9rem] flex-1"
              disabled={progress !== null}
              variant="secondary"
              onClick={() => picker.current?.click()}
            >
              <ImagePlus size={19} aria-hidden="true" />
              Choose photo
            </Button>
          </div>
          <p className="mt-2 text-caption text-muted">
            Still photos up to {MAX_MIB} MiB. Catalog animations are excluded.
          </p>
          {progress !== null && (
            <p role="status" className="mt-4 text-sm text-accent">
              Comparing photos… {progress} checked
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {error}
            </p>
          )}
          {results && (
            <section className="mt-4 border-t border-divider pt-4">
              <p role="status" className="font-semibold">
                {!results.checked
                  ? 'No usable photos found. Save a machine photo in the exercise setup.'
                  : results.shortlist.length
                    ? 'Similar photos. Choose a match.'
                    : 'No close match. Try a similar angle.'}
              </p>
              <p className="mt-1 text-caption text-muted">
                {results.checked} checked{results.limited ? ' (limit reached)' : ''}
                {results.skipped ? ' · ' + results.skipped + ' unavailable' : ''}
              </p>
              {results.shortlist.map(({ exercise, preview }) => (
                <button
                  type="button"
                  key={exercise.id}
                  aria-label={'Open ' + exercise.name}
                  className="mt-2 flex min-h-touch w-full items-center gap-3 rounded-control bg-inset p-2 text-left"
                  onClick={() => {
                    dismiss()
                    onPick(exercise.id)
                  }}
                >
                  <Preview reference={preview} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold">{exercise.name}</span>
                    <span className="block text-caption text-muted">
                      {exercise.gymId && <GymName id={exercise.gymId} />}
                      {metaLine(exercise.bodyPart, exercise.equipment)}
                    </span>
                  </span>
                  <ChevronRight className="shrink-0 text-accent" size={18} aria-hidden="true" />
                </button>
              ))}
            </section>
          )}
        </>
      )}
      <button
        type="button"
        onClick={dismiss}
        className="mt-3 min-h-touch w-full rounded-control text-control font-semibold text-accent"
      >
        Close
      </button>
    </dialog>
  )
}

function Preview({ reference }: { reference: string }) {
  const url = usePhotoUrl(reference)
  return url ? <img className="size-16 shrink-0 rounded-xl object-cover" alt="" src={url} /> : null
}
