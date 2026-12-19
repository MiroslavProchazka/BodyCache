import { GymName } from '@/features/gyms/GymName'
import { useQuery } from '@evolu/react'
import { performedExercises } from '@/evolu/queries'
import type { ExerciseType } from '@/evolu/schema'
import { useUnits } from '@/shared/units/UnitsContext'
import { ExerciseCard } from './ExerciseCard'
import { CatalogResults } from './CatalogResults'
import { useLastPerformanceIndex } from './useLastPerformanceIndex'
import { summaryLabel } from './lastPerformance'
import {
  memo,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Plus } from 'lucide-react'
import type { ExerciseRow } from '@/evolu/rows'
import { BODY_PARTS } from '@/evolu/schema'
import type { ExerciseId, ExercisePhotoId } from '@/evolu/schema'
import { SearchField } from '@/shared/components/SearchField'
import { FilterChips } from '@/shared/components/FilterChips'
import { ViewToggle } from '@/shared/components/ViewToggle'
import { humanize } from '@/shared/utils/bodyParts'
import { useDebouncedValue } from '@/shared/utils/useDebouncedValue'
import { useScrollParent } from '@/shared/utils/useScrollParent'
import { chunk } from '@/shared/utils/chunk'
import { ExerciseTile } from './ExerciseTile'
import { VirtualizedExerciseGroups } from './VirtualizedExerciseGroups'
import { useListScrollMargin } from './useListScrollMargin'
import { useLibraryView, type LibraryView } from './useLibraryView'
import { matchesExerciseFilter } from './exerciseFilter'

const CHIP_OPTIONS = [
  { value: 'all', label: 'All' },
  ...BODY_PARTS.map((p) => ({ value: p, label: humanize(p) })),
]

const ROW_ESTIMATE = 72
const GRID_ROW_ESTIMATE = 236

interface ExercisePickerListProps {
  /** The full candidate list (already query-filtered, e.g. non-deleted). */
  exercises: readonly ExerciseRow[]
  /** Library cards open details, picker cards also offer a direct add. */
  library?: boolean
  /** The trailing-plus action — logs/adds the pick immediately. Keep stable. */
  onPick: (id: ExerciseId) => void
  /**
   * Optional body-tap handler (TWEAK T3 selection mode): when set, tapping a
   * row/card body opens it (e.g. exercise detail) while the plus still picks.
   * When omitted, the whole row is a single pick target (the classic picker).
   */
  onOpen?: (id: ExerciseId) => void
  /** Secondary line for a row (last-performance summary, meta line, …). */
  subtitleFor?: (exercise: ExerciseRow) => string
  /** Optional slot rendered between the filters and the list (e.g. a "Create new" CTA). */
  header?: ReactNode
}

/**
 * The shared, virtualized exercise picker used by every "Add exercise" flow.
 * Owns search (debounced), body-part chips, a grid/list toggle (TWEAK T1) and
 * windowing so only on-screen items mount. A trailing plus picks; an optional
 * `onOpen` splits the body tap for the in-workout selection mode (T3).
 */
export function ExercisePickerList({
  exercises,
  library = false,
  onPick,
  onOpen,
  subtitleFor,
  header,
}: ExercisePickerListProps) {
  const [search, setSearch] = useState('')
  const [part, setPart] = useState<string | null>(null)
  const [view, setView] = useLibraryView()
  const [favoriteTotalSize, setFavoriteTotalSize] = useState(0)
  const [, startTransition] = useTransition()

  const debouncedSearch = useDebouncedValue(search)

  const [localSize, setLocalSize] = useState(0)
  const performed = useQuery(performedExercises)
  const performance = useLastPerformanceIndex()
  const { unit } = useUnits()

  const { filtered, visibleFavorites } = useMemo(() => {
    const matching = exercises.filter((row) => matchesExerciseFilter(row, debouncedSearch, part))
    const remaining = new Map<string, ExerciseRow>(matching.map((row) => [row.id, row]))
    const visibleFavorites: ExerciseRow[] = []
    for (const row of performed) {
      const exercise = remaining.get(row.id)
      if (!exercise) continue
      visibleFavorites.push(exercise)
      remaining.delete(row.id)
    }
    const filtered = [...remaining.values()].sort(
      (a, b) => Number(!!b.primaryPhotoId) - Number(!!a.primaryPhotoId),
    )
    return { filtered, visibleFavorites }
  }, [exercises, performed, debouncedSearch, part])

  const renderItem = useCallback(
    (exercise: ExerciseRow) => {
      const summary = performance.get(exercise.id)
      if (library)
        return <ExerciseCard key={exercise.id} exercise={exercise} summary={summary} view={view} />
      const subtitle =
        !summary && subtitleFor
          ? subtitleFor(exercise)
          : summaryLabel(summary, exercise.type as ExerciseType, unit)
      return (
        <PickerItem
          key={exercise.id}
          exercise={exercise}
          subtitle={subtitle}
          view={view}
          onPick={onPick}
          onOpen={onOpen}
        />
      )
    },
    [library, performance, view, subtitleFor, unit, onPick, onOpen],
  )
  const favoriteGroups = useMemo(() => {
    const byPart = new Map<string, ExerciseRow[]>()
    for (const exercise of visibleFavorites) {
      const part = BODY_PARTS.includes(exercise.bodyPart as (typeof BODY_PARTS)[number])
        ? exercise.bodyPart!
        : 'other'
      const group = byPart.get(part)
      if (group) group.push(exercise)
      else byPart.set(part, [exercise])
    }
    return BODY_PARTS.flatMap((part) => {
      const exercises = byPart.get(part)
      return exercises ? [{ part, exercises }] : []
    })
  }, [visibleFavorites])

  const changePart = (next: string | null) => startTransition(() => setPart(next))

  return (
    <>
      <div className="mb-[14px]">
        <SearchField value={search} onChange={setSearch} />
      </div>

      <div className="mb-4 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <FilterChips
            options={CHIP_OPTIONS}
            value={part}
            onChange={changePart}
            allValue="all"
            ariaLabel="Filter by body part"
          />
        </div>
        {exercises.length > 0 && <ViewToggle view={view} onChange={setView} />}
      </div>

      {header ??
        (!exercises.length && !debouncedSearch && !part && (
          <p className="mb-2 text-caption text-muted">
            Your library is empty. Choose a catalog exercise to get started.
          </p>
        ))}

      {visibleFavorites.length > 0 && (
        <section aria-label="Previously logged" className="mb-[18px]">
          <h2 className="mb-[10px] font-display text-[17px] font-semibold tracking-tight text-white">
            Previously logged
          </h2>
          <VirtualizedExerciseGroups
            groups={favoriteGroups}
            view={view}
            headingClassName="pb-[8px] font-display text-[14px] font-semibold text-soft"
            headingGapClassName="pt-[18px]"
            itemRowClassName={(currentView) =>
              currentView === 'grid'
                ? 'grid grid-cols-2 gap-x-3 pb-[18px]'
                : 'flex flex-col gap-[10px] pb-[10px]'
            }
            estimateItemRow={(currentView) =>
              currentView === 'grid' ? GRID_ROW_ESTIMATE : ROW_ESTIMATE
            }
            estimateHeading={(first) => (first ? 25 : 43)}
            overscan={6}
            renderItem={renderItem}
            onTotalSizeChange={setFavoriteTotalSize}
          />
        </section>
      )}

      {filtered.length > 0 && (
        <>
          <h2 className="mb-3 font-display text-lg font-semibold text-white">
            {visibleFavorites.length ? 'More from your library' : 'Your library'}
          </h2>
          <VirtualizedPickerRows
            exercises={filtered}
            view={view}
            renderItem={renderItem}
            onSize={setLocalSize}
            revision={view + ':' + (visibleFavorites.length ? favoriteTotalSize : 0)}
          />
        </>
      )}
      <CatalogResults
        exercises={exercises}
        onPick={onPick}
        search={debouncedSearch}
        part={part}
        hasLocalResults={filtered.length + visibleFavorites.length > 0}
        revision={[
          view,
          visibleFavorites.length ? favoriteTotalSize : 0,
          filtered.length ? localSize : 0,
          part,
          debouncedSearch,
        ].join(':')}
      />
    </>
  )
}

const VirtualizedPickerRows = memo(function VirtualizedPickerRows({
  exercises,
  view,
  renderItem,
  onSize,
  revision,
}: {
  exercises: readonly ExerciseRow[]
  view: LibraryView
  renderItem: (exercise: ExerciseRow) => ReactNode
  onSize: (size: number) => void
  revision: unknown
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const scrollParent = useScrollParent(listRef)
  const scrollMargin = useListScrollMargin(listRef, scrollParent, exercises.length > 0, revision)
  const cols = view === 'grid' ? 2 : 1
  const rows = useMemo(() => chunk(exercises, cols), [exercises, cols])
  const virtualizer = useVirtualizer({
    count: rows.length,
    getItemKey: (index) => view + ':' + rows[index].map((row) => row.id).join(','),
    getScrollElement: () => scrollParent,
    estimateSize: () => (view === 'grid' ? GRID_ROW_ESTIMATE : ROW_ESTIMATE),
    overscan: 6,
    scrollMargin,
  })

  const size = virtualizer.getTotalSize()
  useEffect(() => onSize(size), [onSize, size])
  return (
    <div ref={listRef}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((v) => (
          <div
            key={v.key}
            data-index={v.index}
            ref={virtualizer.measureElement}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              transform: `translateY(${v.start - virtualizer.options.scrollMargin}px)`,
            }}
          >
            <div
              className={
                view === 'grid' ? 'grid grid-cols-2 gap-x-3 gap-y-[18px] pb-[18px]' : 'pb-[10px]'
              }
            >
              {rows[v.index].map(renderItem)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
})

/**
 * A picker entry. With no `onOpen` it's a single button that picks (classic
 * picker). With `onOpen`, the body opens the detail and the trailing plus picks
 * — rendered as sibling buttons (can't nest buttons).
 */
const PickerItem = memo(function PickerItem({
  exercise,
  subtitle,
  view,
  onPick,
  onOpen,
}: {
  exercise: ExerciseRow
  subtitle: string
  view: LibraryView
  onPick: (id: ExerciseId) => void
  onOpen?: (id: ExerciseId) => void
}) {
  const id = exercise.id as ExerciseId
  const tile = (
    <ExerciseTile
      photoId={exercise.primaryPhotoId as ExercisePhotoId | null}
      bodyPart={exercise.bodyPart}
      radius={view === 'grid' ? '16px 16px 16px 5px' : '14px'}
      className={view === 'grid' ? 'h-[150px] w-full' : 'h-[46px] w-[46px] flex-none'}
      glyphSize={view === 'grid' ? 34 : 23}
      fit="cover"
    />
  )
  const plus = (
    <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full bg-neon/[0.16] text-accent">
      <Plus size={18} strokeWidth={2} />
    </span>
  )
  const name = (
    <div className="break-words text-control font-semibold text-white">{exercise.name}</div>
  )
  const meta = (
    <div className="mt-0.5 text-caption text-muted tnum">
      {exercise.gymId && <GymName id={exercise.gymId} />}
      {subtitle}
    </div>
  )

  if (view === 'grid') {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <button
          type="button"
          onClick={() => (onOpen ?? onPick)(id)}
          className="w-full text-left transition-transform active:scale-[0.99]"
        >
          {tile}
          <div className="mt-2">
            {name}
            {meta}
          </div>
        </button>
        {onOpen && (
          <button
            type="button"
            aria-label={`Add ${exercise.name}`}
            onClick={() => onPick(id)}
            className="mt-auto flex min-h-touch items-center justify-center gap-1 rounded-control bg-surface text-control font-semibold text-accent"
          >
            <Plus aria-hidden="true" size={18} /> Add
          </button>
        )}
      </div>
    )
  }

  // List row.
  if (onOpen) {
    return (
      <div className="flex items-center gap-[13px]">
        <button
          type="button"
          onClick={() => onOpen(id)}
          className="flex min-h-touch min-w-0 flex-1 items-center gap-[13px] text-left transition-transform active:scale-[0.99]"
        >
          {tile}
          <div className="min-w-0 flex-1">
            {name}
            {meta}
          </div>
        </button>
        <button
          className="grid size-touch place-items-center rounded-full"
          type="button"
          aria-label={`Add ${exercise.name}`}
          onClick={() => onPick(id)}
        >
          {plus}
        </button>
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={() => onPick(id)}
      className="flex min-h-touch w-full items-center gap-[13px] text-left transition-transform active:scale-[0.99]"
    >
      {tile}
      <div className="min-w-0 flex-1">
        {name}
        {meta}
      </div>
      {plus}
    </button>
  )
})
