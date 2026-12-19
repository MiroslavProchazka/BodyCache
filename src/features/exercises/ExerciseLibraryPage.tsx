import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { Camera, Plus, ListPlus, MapPin } from 'lucide-react'
import { allExercises } from '@/evolu/queries'
import type { ExerciseId } from '@/evolu/schema'
import { ActionPill, FloatingAction } from '@/shared/components/FloatingAction'
import { PhotoSearch } from './recognition/PhotoSearch'
import { ExercisePickerList } from './ExercisePickerList'

export function ExerciseLibraryPage() {
  const navigate = useNavigate()
  const exercises = useQuery(allExercises)
  const open = useCallback((id: ExerciseId) => navigate('/library/' + id), [navigate])
  const create = () => navigate('/library/new')
  const bulk = () => navigate('/library/starter')
  return (
    <>
      <div className="px-gutter py-4">
        <header className="mb-4 flex items-center justify-between gap-2">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">Library</h1>
          <button
            type="button"
            onClick={bulk}
            aria-label="Add from starter library"
            className="inline-flex min-h-touch items-center gap-2 rounded-control bg-surface px-3 text-caption font-semibold text-accent"
          >
            <ListPlus size={19} aria-hidden="true" />
            Add several
          </button>
        </header>
        <div className="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex min-h-touch items-center gap-2 rounded-control bg-surface px-3 text-caption font-semibold text-accent"
            onClick={() => navigate('/library/gyms')}
          >
            <MapPin size={17} aria-hidden="true" />
            My gyms
          </button>
          <PhotoSearch exercises={exercises} onPick={open} />
        </div>
        <ExercisePickerList
          exercises={exercises}
          onPick={open}
          library
          header={
            exercises.length ? null : (
              <div className="rounded-control bg-surface p-4">
                <h2 className="font-display text-base font-semibold text-white">
                  No exercises yet
                </h2>
                <p className="my-1 text-caption text-muted">
                  Save a machine with a photo or pick from the catalog.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4">
                  <button
                    type="button"
                    onClick={create}
                    className="inline-flex min-h-touch items-center gap-2 rounded-control bg-accent px-3 text-control font-semibold text-ink"
                  >
                    <Camera size={18} aria-hidden="true" /> Create exercise
                  </button>
                  <button
                    type="button"
                    onClick={bulk}
                    className="min-h-touch text-caption font-semibold text-accent"
                  >
                    Add starter exercises
                  </button>
                </div>
              </div>
            )
          }
        />
      </div>
      {exercises.length > 0 && (
        <FloatingAction raised>
          <ActionPill label="New exercise" icon={<Plus size={19} />} onClick={create} />
        </FloatingAction>
      )}
    </>
  )
}
