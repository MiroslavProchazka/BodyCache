import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronUp, ChevronDown, Trash2, Ellipsis, CheckCircle2 } from 'lucide-react'
import { setsForWorkoutExercise } from '@/evolu/queries'
import type { SessionExerciseRow } from '@/evolu/rows'
import type { ExerciseId, ExercisePhotoId, ExerciseType } from '@/evolu/schema'
import { humanize } from '@/shared/utils/bodyParts'
import { formatSetSummary } from '@/shared/utils/units'
import { useUnits } from '@/shared/units/UnitsContext'
import { bestSet, workingSets } from '@/shared/utils/exerciseStats'
import { ExerciseTile } from '@/features/exercises/ExerciseTile'
import { LinkNextButton } from './SupersetGroup'

/**
 * One exercise inside the active workout as a flat row (SPEC §5.6): photo tile,
 * name, and a `n sets · top W kg × R` recall line. The body taps through to the
 * Log screen; a trailing cluster of up/down chevrons reorders the exercise in
 * place (no drag) and a trash button removes it. A standalone row can also link
 * into a superset with the next exercise.
 */
export function WorkoutEntryCard({
  entry,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onRemove,
  onLinkNext,
}: {
  entry: SessionExerciseRow
  index: number
  total: number
  onMoveUp: () => void
  onMoveDown: () => void
  onRemove: () => void
  onLinkNext?: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const navigate = useNavigate()
  const { unit } = useUnits()
  const type = entry.exerciseType as ExerciseType
  // A plan instantiates its target sets as incomplete "ghost" rows; count only
  // confirmed (completed) sets here so prescribed targets don't read as logged.
  // The targets still pre-fill the logger when the user taps in.
  const all = useQuery(setsForWorkoutExercise(entry.id))
  const sets = all.filter((s) => s.completedAt != null)
  const pending = all.length - sets.length
  const top = bestSet(workingSets(sets), type)

  const meta =
    sets.length > 0
      ? `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}${
          top ? ` · top ${formatSetSummary(top, type, unit)}` : ''
        }`
      : entry.bodyPart
        ? humanize(entry.bodyPart as string)
        : 'No sets yet'

  return (
    <div className="rounded-control bg-surface p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate(`/workout/log/${entry.exerciseId as ExerciseId}/${entry.id}`)}
          className="flex min-h-touch min-w-0 flex-1 items-center gap-[13px] text-left transition-transform active:scale-[0.99]"
        >
          <ExerciseTile
            photoId={entry.primaryPhotoId as ExercisePhotoId | null}
            bodyPart={entry.bodyPart as string | null}
            radius="14px"
            className="h-[42px] w-[42px] flex-none"
            glyphSize={20}
          />
          <div className="min-w-0 flex-1">
            <div className="break-words text-control font-semibold text-white">
              {entry.exerciseName}
            </div>
            <div className="mt-1 text-caption tnum text-muted">{meta}</div>
            {pending > 0 && (
              <div className="mt-1 text-caption font-semibold text-accent">
                {pending} {pending === 1 ? 'target' : 'targets'} left
              </div>
            )}
          </div>
        </button>
        {sets.length > 0 && !pending && (
          <CheckCircle2 size={18} className="shrink-0 text-success" aria-label="Sets logged" />
        )}
        <button
          type="button"
          className="flex h-touch w-touch shrink-0 items-center justify-center rounded-control text-muted"
          aria-label={`Options for ${entry.exerciseName}, block ${index + 1}`}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <Ellipsis size={22} />
        </button>
      </div>
      {expanded && (
        <div className="mt-3 border-t border-divider pt-3">
          <div className="flex items-center justify-between gap-1">
            <MoveBtn onClick={onMoveUp} disabled={index === 0} label="Move up">
              <ChevronUp size={17} strokeWidth={2} />
            </MoveBtn>
            <MoveBtn onClick={onMoveDown} disabled={index === total - 1} label="Move down">
              <ChevronDown size={17} strokeWidth={2} />
            </MoveBtn>
            <MoveBtn onClick={onRemove} disabled={false} label="Remove exercise">
              <Trash2 size={15} strokeWidth={1.85} />
            </MoveBtn>
          </div>
          {onLinkNext && <LinkNextButton onClick={onLinkNext} />}
        </div>
      )}
    </div>
  )
}

function MoveBtn({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick: () => void
  disabled: boolean
  label: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex h-touch w-touch items-center justify-center rounded-[10px] border border-white/10 bg-inset text-soft transition-transform active:scale-[0.95] disabled:opacity-30"
    >
      {children}
    </button>
  )
}
