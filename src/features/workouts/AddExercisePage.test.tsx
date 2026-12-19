// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseRow } from '@/evolu/rows'
import type { CompletedSetIndexRow } from '@/evolu/rows'
import { AddExercisePage } from './AddExercisePage'

const navigateMock = vi.fn()
const useQueryMock = vi.fn()

vi.mock('@/evolu/queries', () => ({
  activeWorkoutSession: 'active-session-query',
  allExercises: 'all-exercises-query',
  completedSetsIndex: 'completed-sets-index-query',
  performedExercises: 'performed-exercises-query',
}))

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
  Navigate: () => <div>redirect</div>,
}))

vi.mock('@evolu/react', () => ({
  useQuery: (...args: unknown[]) => useQueryMock(...args),
}))

vi.mock('@/shared/units/UnitsContext', () => ({ useUnits: () => ({ unit: 'kg' }) }))

vi.mock('@/features/exercises/CatalogResults', () => ({ CatalogResults: () => null }))
vi.mock('@/features/exercises/ExerciseTile', () => ({ ExerciseTile: () => null }))
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 72,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ key: index, index, start: index * 72 })),
    measureElement: () => {},
    options: { scrollMargin: 0 },
  }),
}))

const exercise = (over: Record<string, unknown>): ExerciseRow =>
  ({
    id: 'ex-1',
    name: 'Bench Press',
    type: 'strength',
    bodyPart: 'chest',
    equipment: 'barbell',
    primaryPhotoId: null,
    notes: null,
    ...over,
  }) as ExerciseRow

const indexRow = (over: Record<string, unknown>): CompletedSetIndexRow =>
  ({
    id: 's1',
    orderIndex: 0,
    weightKg: 80,
    reps: 8,
    addedWeightKg: null,
    assistanceWeightKg: null,
    durationSec: null,
    distanceMeters: null,
    elevationMeters: null,
    setType: null,
    rpe: null,
    exerciseId: 'ex-1',
    sessionId: 'sess-1',
    sessionStartedAt: '2026-01-01T00:00:00Z',
    ...over,
  }) as CompletedSetIndexRow

describe('AddExercisePage', () => {
  afterEach(cleanup)
  beforeEach(() => {
    navigateMock.mockReset()
    useQueryMock.mockReset()
  })

  it('renders each row with its last-performance label from the index map', () => {
    useQueryMock.mockImplementation((q: unknown) => {
      if (q === 'active-session-query') return [{ id: 'sess-1' }]
      if (q === 'all-exercises-query') return [exercise({})]
      if (q === 'completed-sets-index-query') return [indexRow({})]
      if (q === 'performed-exercises-query') return []
      return []
    })

    render(<AddExercisePage />)

    // The label is derived from the aggregate index, not a per-row query.
    expect(screen.getByText('1×8 · 80 kg')).toBeTruthy()
    fireEvent.click(screen.getByText('Bench Press'))
    expect(navigateMock).toHaveBeenLastCalledWith('/workout/add/ex-1')
    fireEvent.click(screen.getByRole('button', { name: 'Add Bench Press' }))
    expect(navigateMock).toHaveBeenLastCalledWith('/workout/log/ex-1')
  })

  it('shows "No history yet" for an exercise absent from the index', () => {
    useQueryMock.mockImplementation((q: unknown) => {
      if (q === 'active-session-query') return [{ id: 'sess-1' }]
      if (q === 'all-exercises-query') return [exercise({ id: 'ex-2', name: 'Squat' })]
      if (q === 'completed-sets-index-query') return []
      if (q === 'performed-exercises-query') return []
      return []
    })

    render(<AddExercisePage />)

    expect(screen.getByText('No history yet')).toBeTruthy()
  })

  it('redirects when there is no active session', () => {
    useQueryMock.mockImplementation((q: unknown) => (q === 'active-session-query' ? [] : []))
    render(<AddExercisePage />)
    expect(screen.getByText('redirect')).toBeTruthy()
  })
})
