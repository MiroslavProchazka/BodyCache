import { useActiveWorkout } from './useActiveWorkout'
import { useCallback } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronLeft, Dumbbell } from 'lucide-react'
import { allExercises } from '@/evolu/queries'
import type { WorkoutSessionRow } from '@/evolu/rows'
import type { ExerciseId } from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { WorkoutElapsed } from '@/shared/rest/WorkoutElapsed'
import { PhotoSearch } from '@/features/exercises/recognition/PhotoSearch'
import { ExercisePickerList } from '@/features/exercises/ExercisePickerList'

/**
 * In-workout exercise picker (TWEAK T3): the full library browsing experience
 * (search, chips, grid/list, Favorites) in selection mode. A trailing plus logs
 * the pick immediately; tapping a card body opens the exercise detail in
 * selection mode. A live session chip keeps the workout context. Needs an
 * active session.
 */
export function AddExercisePage() {
  const active = useActiveWorkout()
  if (!active) return <Navigate to="/" replace />
  return <AddExerciseInner session={active as WorkoutSessionRow} />
}

function AddExerciseInner({ session }: { session: WorkoutSessionRow }) {
  const navigate = useNavigate()
  const exercises = useQuery(allExercises)
  // Plus → log the pick immediately (existing behavior). Body → open detail in
  // selection mode. Both keep the active session alive (Evolu row untouched).
  const pick = useCallback(
    (exerciseId: ExerciseId) => navigate(`/workout/log/${exerciseId}`),
    [navigate],
  )
  const open = useCallback(
    (exerciseId: ExerciseId) => navigate(`/workout/add/${exerciseId}`),
    [navigate],
  )

  return (
    <div className="px-gutter py-4">
      <header className="mb-[14px] flex items-center gap-3">
        <CircleButton onClick={() => navigate('/workout')} label="Back">
          <ChevronLeft size={18} strokeWidth={1.75} />
        </CircleButton>
        <div className="min-w-0 flex-1 text-center">
          <div className="truncate font-display text-[17px] font-semibold tracking-[-0.01em] text-white">
            Add exercise
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/library/new?session=${session.id}`)}
          className="min-h-touch min-w-touch flex-none rounded-control bg-surface px-3 text-control font-semibold text-accent"
        >
          New
        </button>
      </header>

      <div className="mb-[14px] flex justify-center">
        <SessionChip session={session} />
      </div>

      {exercises.some((e) => e.primaryPhotoId) && (
        <div className="mb-3 flex">
          <PhotoSearch exercises={exercises} onPick={pick} />
        </div>
      )}
      <ExercisePickerList exercises={exercises} onPick={pick} onOpen={open} />
    </div>
  )
}

/** Accent chip with the live elapsed time, so the workout context stays visible. */
export function SessionChip({ session }: { session: WorkoutSessionRow }) {
  return (
    <span className="inline-flex items-center gap-[6px] whitespace-nowrap rounded-full bg-neon/[0.16] px-[12px] py-[6px] text-[12px] font-bold text-accent">
      <Dumbbell size={13} strokeWidth={2} />
      Adding to workout ·{' '}
      <span className="tnum">
        <WorkoutElapsed session={session} />
      </span>
    </span>
  )
}
