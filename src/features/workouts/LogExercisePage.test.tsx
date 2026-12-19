// @vitest-environment happy-dom
import { Storage } from 'happy-dom'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LogExercisePage } from './LogExercisePage'
import { clearSessionDrafts, draftKey } from './logDraft'

const navigate = vi.fn()
const toast = vi.fn()
const mutations = {
  addExerciseToWorkout: vi.fn(),
  addSet: vi.fn(),
  updateSet: vi.fn(),
  removeSet: vi.fn(),
}
const params: { exerciseId: string; entryId?: string } = { exerciseId: 'press' }
const block = (id: string, orderIndex: number) => ({
  id,
  orderIndex,
  exerciseId: 'press',
  exerciseName: 'Press',
})
const set = (
  id: string,
  weightKg: number,
  completedAt: string | null = '2026-03-01T10:00:00Z',
) => ({
  id,
  weightKg,
  completedAt,
  updatedAt: completedAt,
  reps: 8,
  setType: null,
  rpe: null,
})
let history: unknown[]
let entries: ReturnType<typeof block>[]
let sets: Record<string, ReturnType<typeof set>[]>

vi.mock('react-router-dom', () => ({
  useParams: () => params,
  useNavigate: () => navigate,
  Navigate: () => <div>redirect</div>,
}))
vi.mock('./useActiveWorkout', () => ({
  useActiveWorkout: () => ({ id: 'session', startedAt: '2026-03-01T10:00:00Z' }),
}))
vi.mock('@/evolu/queries', () => ({
  exerciseById: () => [{ type: 'strength', name: 'Press' }],
  sessionExercises: () => entries,
  setsForWorkoutExercise: (id: string) => sets[id] ?? [],
  completedSetsForExercise: () => history,
}))
vi.mock('@/evolu/mutations', () => ({ useBodyCacheMutations: () => mutations }))
vi.mock('@evolu/react', () => ({ useQuery: (rows: unknown) => rows }))
vi.mock('@/shared/units/UnitsContext', () => ({ useUnits: () => ({ unit: 'kg' }) }))
vi.mock('@/shared/components/Toast', () => ({ useToast: () => ({ showToast: toast }) }))
vi.mock('@/shared/rest/RestTimerContext', () => ({ useRestTimer: () => ({}) }))

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const weights = () =>
  screen.getAllByLabelText<HTMLInputElement>('Weight (kg)').map((el) => el.value)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('localStorage', new Storage())
  history = []
  params.entryId = 'second'
  entries = [block('first', 0), block('second', 1)]
  sets = { first: [set('unrelated', 10)], second: [set('a', 20), set('b', 30), set('c', 40)] }
  mutations.addExerciseToWorkout.mockReturnValue({ ok: true, value: { id: 'new' } })
  mutations.addSet.mockReturnValue({ ok: true })
  mutations.updateSet.mockReturnValue({ ok: true })
  mutations.removeSet.mockReturnValue({ ok: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('workout logger', () => {
  it('updates just the second set of the selected block without touching timestamps and waits for acknowledgement', () => {
    render(<LogExercisePage />)
    expect(weights()).toEqual(['20', '30', '40'])
    expect(screen.queryByText('PR')).toBeNull()
    fireEvent.click(screen.getAllByLabelText('Increase Weight')[1])
    click('Save 3 sets')
    click('Saving…')
    expect(mutations.updateSet).toHaveBeenCalledTimes(1)
    expect(mutations.updateSet).toHaveBeenCalledWith('b', { weightKg: 32.5 }, expect.any(Function))
    expect(mutations.addSet).not.toHaveBeenCalled()
    expect(mutations.removeSet).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    act(() => mutations.updateSet.mock.calls[0][2]())
    expect(navigate).toHaveBeenCalledWith('/workout')
    expect(window.localStorage.length).toBe(0)
  })

  it('restores typed draft after history and reload, isolated by session and block', () => {
    const page = render(<LogExercisePage />)
    fireEvent.change(screen.getAllByLabelText('Weight (kg)')[0], { target: { value: '22,5' } })
    click('Add set')
    click('History')
    click('Back')
    expect(navigate).not.toHaveBeenCalled()
    page.unmount()
    params.entryId = 'first'
    const other = render(<LogExercisePage />)
    expect(weights()).toEqual(['10'])
    other.unmount()
    clearSessionDrafts('other')
    params.entryId = 'second'
    render(<LogExercisePage />)
    expect(weights()).toEqual(['22.5', '30', '40', '40'])
    click('Discard changes')
    expect(weights()).toEqual(['20', '30', '40'])
    expect(window.localStorage.length).toBe(0)
  })

  it('refuses stale IDs and offers a choice for ambiguous legacy links', () => {
    params.entryId = 'missing'
    const page = render(<LogExercisePage />)
    expect(screen.getByText('redirect')).toBeTruthy()
    params.entryId = undefined
    page.rerender(<LogExercisePage />)
    click('2. Press')
    expect(navigate).toHaveBeenCalledWith('/workout/log/press/second', { replace: true })
  })

  it('does not silently confirm all plan targets', () => {
    sets.second = [set('a', 20, null), set('b', 30, null)]
    render(<LogExercisePage />)
    fireEvent.click(screen.getByLabelText('Set 2 completed'))
    click('Save changes')
    expect(mutations.updateSet).toHaveBeenCalledTimes(1)
    expect(mutations.updateSet).toHaveBeenCalledWith(
      'b',
      expect.objectContaining({ completedAt: expect.any(String) }),
      expect.any(Function),
    )
  })

  it('retains the unsaved draft if a set mutation fails and deletes only an explicitly removed row', () => {
    mutations.removeSet.mockReturnValueOnce({ ok: false })
    render(<LogExercisePage />)
    click('Remove set 1')
    click('Save 2 sets')
    expect(mutations.removeSet).toHaveBeenCalledWith('a', expect.any(Function))
    expect(screen.getByRole('alert').textContent).toContain('Could not save')
    expect(navigate).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(draftKey('session', 'press', 'second'))).toBeTruthy()
    clearSessionDrafts('session')
    expect(window.localStorage.length).toBe(0)
  })

  it('only shows a saved personal record against previous workouts, never on a draft', () => {
    history = [
      { ...set('before', 25), sessionId: 'older', sessionStartedAt: '2026-02-01T10:00:00Z' },
      { ...set('future', 80), sessionId: 'newer', sessionStartedAt: '2026-04-01T10:00:00Z' },
      ...sets.second.map((row) => ({
        ...row,
        sessionId: 'session',
        sessionStartedAt: '2026-03-01T10:00:00Z',
      })),
    ]
    render(<LogExercisePage />)
    expect(screen.getAllByText('PR')).toHaveLength(1)
    fireEvent.click(screen.getAllByLabelText('Increase Weight')[2])
    expect(screen.queryByText('PR')).toBeNull()
  })

  it('refuses to overwrite a synced set while editing or after reloading', () => {
    const page = render(<LogExercisePage />)
    click('Remove set 1')
    sets.second.push(set('extra', 50))
    page.rerender(<LogExercisePage />)
    click('Save 2 sets')
    expect(screen.getByRole('alert').textContent).toContain('changed elsewhere')
    expect(mutations.removeSet).not.toHaveBeenCalled()
    page.unmount()
    render(<LogExercisePage />)
    expect(weights()).toEqual(['20', '30', '40', '50'])
  })

  it('keeps new exercise logging available and guards against repeated taps', () => {
    params.entryId = undefined
    entries = []
    render(<LogExercisePage />)
    expect(screen.queryByText('PR')).toBeNull()
    click('Save 1 set')
    click('Saving…')
    expect(mutations.addExerciseToWorkout).toHaveBeenCalledTimes(1)
    expect(mutations.addSet).toHaveBeenCalledWith(
      'new',
      expect.objectContaining({ orderIndex: 0, reps: 10 }),
      expect.any(Function),
    )
    expect(mutations.addSet).toHaveBeenCalledTimes(1)
    act(() => mutations.addSet.mock.calls[0][2]())
    expect(navigate).toHaveBeenCalledWith('/workout')
  })
})
