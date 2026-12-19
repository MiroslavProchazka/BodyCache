// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseRow } from '@/evolu/rows'
import { ExercisePickerList } from './ExercisePickerList'

// happy-dom has no layout, so a real virtualizer renders nothing. Render every
// row instead — these assertions are about filtering + pick callbacks, not
// windowing.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 72,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ key: index, index, start: index * 72 })),
    measureElement: () => {},
    options: { scrollMargin: 0 },
  }),
}))

vi.mock('@/evolu/schema', () => ({ BODY_PARTS: ['chest', 'legs'] }))

vi.mock('./ExerciseTile', () => ({ ExerciseTile: () => <div data-testid="tile" /> }))

const performed = vi.fn()
const insert = vi.fn()
const loadCatalog = vi.fn()
vi.mock('@evolu/react', () => ({ useQuery: () => performed() }))
vi.mock('@/evolu/queries', () => ({ performedExercises: 'performed' }))
vi.mock('@/evolu/evolu', () => ({ useEvolu: () => ({ insert }) }))
vi.mock('@/evolu/mutations', () => ({ useBodyCacheMutations: () => ({}) }))
vi.mock('@/shared/units/UnitsContext', () => ({ useUnits: () => ({ unit: 'kg' }) }))
vi.mock('./useLastPerformanceIndex', () => ({ useLastPerformanceIndex: () => new Map() }))
vi.mock('./starterCatalog', () => ({ loadStarterCatalog: () => loadCatalog() }))
vi.mock('./ExerciseCard', () => ({ ExerciseCard: () => null }))

const makeExercise = (over: Record<string, unknown>): ExerciseRow =>
  ({
    id: 'id',
    name: 'Bench Press',
    type: 'strength',
    bodyPart: 'chest',
    equipment: 'barbell',
    primaryPhotoId: null,
    notes: null,
    ...over,
  }) as ExerciseRow

const subtitleFor = (e: ExerciseRow) => `sub-${e.name}`

describe('ExercisePickerList', () => {
  afterEach(cleanup)
  beforeEach(() => {
    vi.clearAllMocks()
    performed.mockReturnValue([])
    loadCatalog.mockResolvedValue([])
  })

  it('shares search and filters across both sources, hiding normalized duplicates', async () => {
    loadCatalog.mockResolvedValue([
      { name: '  BENCH   press ', bodyPart: 'chest' },
      { name: 'Incline Press', bodyPart: 'chest' },
      { name: 'Leg Press', bodyPart: 'legs' },
    ])
    render(
      <ExercisePickerList
        exercises={[makeExercise({ id: '1' })]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )
    await screen.findByText('Leg Press')
    expect(screen.getByText('Bench Press')).toBeTruthy()
    expect(screen.getByText('2 available')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Chest' }))
    await waitFor(() => expect(screen.queryByText('Leg Press')).toBeNull())
    fireEvent.change(screen.getByPlaceholderText('Search exercises'), {
      target: { value: 'incline' },
    })
    await waitFor(() => expect(screen.queryByText('Bench Press')).toBeNull())
    expect(screen.getByText('Incline Press')).toBeTruthy()
    expect(insert).not.toHaveBeenCalled()
  })

  it('shows cues without downloading media or adding the entry until requested', async () => {
    loadCatalog.mockResolvedValue([
      {
        name: 'Press',
        bodyPart: 'chest',
        equipment: 'machine',
        cues: 'Step one. Step two.',
        animation: 'https://example.test/press.gif',
      },
    ])
    render(<ExercisePickerList exercises={[]} onPick={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Preview Press' }))
    expect(screen.getByText('Step two.')).toBeTruthy()
    expect(screen.queryByAltText('Exercise demonstration')).toBeNull()
    expect(insert).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('orders local photos ahead of unlogged text-only rows and then catalog entries', async () => {
    loadCatalog.mockResolvedValue([{ name: 'Plank', bodyPart: 'core' }])
    render(
      <ExercisePickerList
        exercises={[
          makeExercise({ id: '1' }),
          makeExercise({ id: '2', name: 'My machine', primaryPhotoId: 'photo' }),
        ]}
        onPick={vi.fn()}
      />,
    )
    const catalog = await screen.findByText('Plank')
    const picture = screen.getByText('My machine')
    const other = screen.getByText('Bench Press')
    expect(picture.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(other.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('adds only the selected entry once, then picks it after commit', async () => {
    loadCatalog.mockResolvedValue([
      {
        name: 'Incline Press',
        bodyPart: 'chest',
        type: 'strength',
        equipment: 'barbell',
        cues: 'Tip',
      },
      { name: 'Squat', bodyPart: 'legs' },
    ])
    insert.mockReturnValue({ ok: true, value: { id: 'saved' } })
    const onPick = vi.fn()
    render(<ExercisePickerList exercises={[]} onPick={onPick} />)
    const button = await screen.findByRole('button', { name: 'Add Incline Press' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(insert).toHaveBeenCalledTimes(1)
    expect(insert).toHaveBeenCalledWith(
      'exercise',
      expect.objectContaining({ name: 'Incline Press', notes: null }),
      expect.anything(),
    )
    expect(onPick).not.toHaveBeenCalled()
    insert.mock.calls[0][2].onComplete()
    expect(onPick).toHaveBeenCalledWith('saved')
  })

  it('keeps local exercises available after catalog failure and supports retry', async () => {
    loadCatalog
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([{ name: 'Plank', bodyPart: 'core' }])
    const onPick = vi.fn()
    render(<ExercisePickerList exercises={[makeExercise({ id: '1' })]} onPick={onPick} />)
    const retry = await screen.findByRole('button', { name: 'Retry catalog' })
    fireEvent.click(screen.getByText('Bench Press'))
    expect(onPick).toHaveBeenCalledWith('1')
    fireEvent.click(retry)
    expect(await screen.findByText('Plank')).toBeTruthy()
  })

  it('surfaces save rejection without leaving the picker', async () => {
    loadCatalog.mockResolvedValue([{ name: 'Plank', bodyPart: 'core' }])
    insert.mockReturnValue({ ok: false })
    const onPick = vi.fn()
    render(<ExercisePickerList exercises={[]} onPick={onPick} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add Plank' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('renders each exercise with its subtitle', () => {
    render(
      <ExercisePickerList
        exercises={[
          makeExercise({ id: '1', name: 'Bench Press' }),
          makeExercise({ id: '2', name: 'Squat', bodyPart: 'legs' }),
        ]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )
    expect(screen.getByText('Bench Press')).toBeTruthy()
    expect(screen.getByText('sub-Bench Press')).toBeTruthy()
    expect(screen.getByText('Squat')).toBeTruthy()
  })

  it('filters by debounced search', async () => {
    render(
      <ExercisePickerList
        exercises={[
          makeExercise({ id: '1', name: 'Bench Press' }),
          makeExercise({ id: '2', name: 'Squat', bodyPart: 'legs' }),
        ]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search exercises'), {
      target: { value: 'squat' },
    })
    await waitFor(() => expect(screen.queryByText('Bench Press')).toBeNull())
    expect(screen.getByText('Squat')).toBeTruthy()
  })

  it('filters by body-part chip', async () => {
    render(
      <ExercisePickerList
        exercises={[
          makeExercise({ id: '1', name: 'Bench Press', bodyPart: 'chest' }),
          makeExercise({ id: '2', name: 'Squat', bodyPart: 'legs' }),
        ]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Legs' }))
    await waitFor(() => expect(screen.queryByText('Bench Press')).toBeNull())
    expect(screen.getByText('Squat')).toBeTruthy()
  })

  it('calls onPick with the exercise id when a row is tapped', () => {
    const onPick = vi.fn()
    render(
      <ExercisePickerList
        exercises={[makeExercise({ id: 'ex-9', name: 'Bench Press' })]}
        onPick={onPick}
        subtitleFor={subtitleFor}
      />,
    )
    fireEvent.click(screen.getByText('Bench Press').closest('button') as HTMLButtonElement)
    expect(onPick).toHaveBeenCalledWith('ex-9')
  })

  it('shows the empty-library message when there are no exercises', () => {
    render(<ExercisePickerList exercises={[]} onPick={vi.fn()} subtitleFor={subtitleFor} />)
    expect(screen.getByText(/library is empty/i)).toBeTruthy()
  })

  it('shows the no-match message when a search filters everything out', async () => {
    render(
      <ExercisePickerList
        exercises={[makeExercise({ id: '1', name: 'Bench Press' })]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search exercises'), { target: { value: 'zzz' } })
    await waitFor(() => expect(screen.getByText('No exercises match.')).toBeTruthy())
  })

  it('renders a header slot between filters and the list', () => {
    render(
      <ExercisePickerList
        exercises={[makeExercise({ id: '1', name: 'Bench Press' })]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
        header={<div>Create new exercise</div>}
      />,
    )
    expect(screen.getByText('Create new exercise')).toBeTruthy()
  })

  it('renders each favorite only once, above the rest of the library', () => {
    performed.mockReturnValue([{ id: '2' }])
    render(
      <ExercisePickerList
        exercises={[
          makeExercise({ id: '1', name: 'Bench Press' }),
          makeExercise({ id: '2', name: 'Squat', bodyPart: 'legs' }),
        ]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Previously logged' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'More from your library' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Previously logged' }).textContent).toContain('Squat')
  })

  it('groups all favorites by body part without a maximum', () => {
    const favorites = Array.from({ length: 14 }, (_, index) =>
      makeExercise({
        id: String(index),
        name: `Exercise ${index + 1}`,
        bodyPart: index === 13 ? 'legs' : 'chest',
      }),
    )

    performed.mockReturnValue(favorites)
    render(<ExercisePickerList exercises={favorites} onPick={vi.fn()} subtitleFor={subtitleFor} />)

    const section = screen.getByRole('region', { name: 'Previously logged' })
    expect(Array.from(section.querySelectorAll('h3')).map((el) => el.textContent)).toEqual([
      'Chest',
      'Legs',
    ])
    expect(section.textContent).toContain('Exercise 14')
  })

  it('filters favorites with the same search and chips', async () => {
    performed.mockReturnValue([{ id: '1' }, { id: '2' }])
    render(
      <ExercisePickerList
        exercises={[
          makeExercise({ id: '1', name: 'Bench Press', bodyPart: 'chest' }),
          makeExercise({ id: '2', name: 'Squat', bodyPart: 'legs' }),
        ]}
        onPick={vi.fn()}
        subtitleFor={subtitleFor}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Legs' }))
    await waitFor(() => {
      const favorites = screen.getByRole('region', { name: 'Previously logged' })
      expect(favorites.textContent).toContain('Squat')
      expect(favorites.textContent).not.toContain('Bench Press')
    })

    fireEvent.change(screen.getByPlaceholderText('Search exercises'), {
      target: { value: 'bench' },
    })
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Previously logged' })).toBeNull(),
    )
  })
})
