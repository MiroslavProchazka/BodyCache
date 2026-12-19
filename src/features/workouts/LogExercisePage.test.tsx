// @vitest-environment happy-dom
import { Storage } from 'happy-dom'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LogExercisePage } from './LogExercisePage'
import { clearSessionDrafts, draftKey, sessionDrafts, storeDraft } from './logDraft'

const navigate = vi.fn()
const rest = { start: vi.fn(), skip: vi.fn(), defaultSec: 90 }
let unit = 'kg'
let type = 'strength'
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
vi.mock('@/features/gyms/MachineSummary', () => ({ MachineSummary: () => null }))
vi.mock('@/evolu/queries', () => ({
  allExercises: [
    { id: 'press', name: 'Press', type: 'strength', bodyPart: 'chest', equipment: 'machine' },
    {
      id: 'another',
      name: 'Another press',
      type: 'strength',
      bodyPart: 'chest',
      equipment: 'machine',
    },
    {
      id: 'away',
      name: 'Away press',
      type: 'strength',
      bodyPart: 'chest',
      equipment: 'cable',
      gymId: 'away',
    },
    { id: 'leg', name: 'Leg curl', type: 'strength', bodyPart: 'legs', equipment: 'machine' },
    { id: 'cable', name: 'Cable cross', type: 'strength', bodyPart: 'chest', equipment: 'cable' },
  ],
  exerciseById: () => [
    { id: 'press', gymId: 'home', type, name: 'Press', bodyPart: 'chest', equipment: 'machine' },
  ],
  sessionExercises: () => entries,
  setsForWorkoutExercise: (id: string) => sets[id] ?? [],
  completedSetsForExercise: () => history,
}))
vi.mock('@/evolu/mutations', () => ({ useBodyCacheMutations: () => mutations }))
vi.mock('@evolu/react', () => ({ useQuery: (rows: unknown) => rows }))
vi.mock('@/shared/units/UnitsContext', () => ({ useUnits: () => ({ unit }) }))
vi.mock('@/evolu/evolu', () => ({ evolu: { loadQuery: async (rows: unknown) => rows } }))
vi.mock('@/shared/rest/RestTimerContext', () => ({ useRestTimer: () => rest }))

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const weights = () =>
  screen.getAllByLabelText<HTMLInputElement>('Weight (kg)').map((el) => el.value)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('localStorage', new Storage())
  history = []
  unit = 'kg'
  type = 'strength'
  params.entryId = 'second'
  entries = [block('first', 0), block('second', 1)]
  sets = { first: [set('unrelated', 10)], second: [set('a', 20), set('b', 30), set('c', 40)] }
  mutations.addExerciseToWorkout.mockReturnValue({ ok: true, value: { id: 'new' } })
  mutations.addSet.mockReturnValue({ ok: true, value: { id: 'inserted' } })
  mutations.updateSet.mockReturnValue({ ok: true })
  mutations.removeSet.mockReturnValue({ ok: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('links only valid local drafts from the selected workout, ignoring corrupt data and unsafe IDs', () => {
  const ex = 'A'.repeat(22)
  const entry = 'B'.repeat(21) + 'A'
  const values = [{ fields: { reps: 8 }, setType: null, rpe: null }]
  storeDraft(draftKey('session', ex, entry), values, '[]')
  storeDraft(draftKey('session', ex), values, '[]')
  storeDraft(draftKey('other', ex), values, '[]')
  storeDraft(draftKey('session', '../../x'), values, '[]')
  storeDraft(draftKey('session', ex, '../'), values, '[]')
  window.localStorage.setItem(draftKey('session', entry), '{')
  window.localStorage.setItem(draftKey('session', entry).slice(0, -1), '{}')
  const links = sessionDrafts('session')
  expect(links).toHaveLength(2)
  expect(links).toContainEqual({ exerciseId: ex, entryId: entry })
  expect(links).toContainEqual({ exerciseId: ex, entryId: null })
})

describe('workout logger', () => {
  it('updates just the second set of the selected block without touching timestamps and waits for acknowledgement', async () => {
    render(<LogExercisePage />)
    expect(weights()).toEqual(['40'])
    expect(screen.queryByText('PR')).toBeNull()
    click('Edit set 2')
    click('Increase Weight')
    click('Save changes')
    click('Saving…')
    expect(mutations.updateSet).toHaveBeenCalledTimes(1)
    expect(mutations.updateSet).toHaveBeenCalledWith('b', { weightKg: 32.5 }, expect.any(Function))
    expect(mutations.addSet).not.toHaveBeenCalled()
    expect(mutations.removeSet).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(rest.start).not.toHaveBeenCalled()
    sets.second = [sets.second[0], set('b', 32.5), sets.second[2]]
    await act(async () => mutations.updateSet.mock.calls[0][2]())
    expect(navigate).not.toHaveBeenCalled()
    expect(rest.start).not.toHaveBeenCalled()
    click('Undo')
    expect(mutations.updateSet).toHaveBeenLastCalledWith(
      'b',
      { weightKg: 30 },
      expect.any(Function),
    )
    expect(window.localStorage.length).toBe(0)
  })

  it('restores typed draft after history and reload, isolated by session and block', () => {
    const page = render(<LogExercisePage />)
    click('Edit set 1')
    fireEvent.change(screen.getAllByLabelText('Weight (kg)')[0], { target: { value: '22,5' } })
    click('History')
    click('Close history')
    expect(navigate).not.toHaveBeenCalled()
    page.unmount()
    params.entryId = 'first'
    const other = render(<LogExercisePage />)
    expect(weights()).toEqual(['10'])
    other.unmount()
    clearSessionDrafts('other')
    params.entryId = 'second'
    render(<LogExercisePage />)
    expect(weights()).toEqual(['22.5'])
    click('Discard changes')
    expect(weights()).toEqual(['40'])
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
    click('Edit set 2')
    click('Complete set 2')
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
    click('Edit set 1')
    click('Increase Weight')
    click(/Type & RPE/)
    click('Remove set 1')
    click('Remove')
    expect(mutations.removeSet).toHaveBeenCalledWith('a', expect.any(Function))
    expect(screen.getByRole('alert').textContent).toContain('Could not save')
    expect(navigate).not.toHaveBeenCalled()
    expect(rest.start).not.toHaveBeenCalled()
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
    click('Edit set 3')
    click('Increase Weight')
    expect(screen.queryByText('PR')).toBeNull()
  })

  it('refuses to overwrite a synced set while editing or after reloading', () => {
    const page = render(<LogExercisePage />)
    click('Increase Weight')
    sets.second.push(set('extra', 50))
    page.rerender(<LogExercisePage />)
    click('Complete set 4')
    expect(screen.getByRole('alert').textContent).toContain('changed elsewhere')
    expect(mutations.removeSet).not.toHaveBeenCalled()
    page.unmount()
    render(<LogExercisePage />)
    expect(weights()).toEqual(['50'])
  })

  it('keeps new exercise logging available and guards against repeated taps', async () => {
    params.entryId = undefined
    entries = []
    render(<LogExercisePage />)
    expect(screen.queryByText('PR')).toBeNull()
    click('Increase Weight')
    click('Complete set 1')
    click('Saving…')
    expect(mutations.addExerciseToWorkout).toHaveBeenCalledTimes(1)
    expect(mutations.addSet).toHaveBeenCalledWith(
      'new',
      expect.objectContaining({ orderIndex: 0, reps: 10 }),
      expect.any(Function),
    )
    expect(mutations.addSet).toHaveBeenCalledTimes(1)
    expect(rest.start).not.toHaveBeenCalled()
    entries = [block('new', 0)]
    sets.new = [set('inserted', 22.5)]
    await act(async () => mutations.addSet.mock.calls[0][2]())
    expect(navigate).not.toHaveBeenCalled()
    expect(rest.start).toHaveBeenCalledTimes(1)
    const second = screen.getByRole('button', { name: 'Complete set 2' })
    fireEvent.click(second, { detail: 2 })
    expect(mutations.addSet).toHaveBeenCalledTimes(1)
    click('Undo')
    expect(mutations.removeSet).toHaveBeenCalledWith('inserted', expect.any(Function))
    sets.new = []
    await act(async () => mutations.removeSet.mock.calls[0][1]())
    expect(weights()).toEqual(['22.5'])
    expect(rest.skip).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Complete set 1' })).toBeTruthy()
    click('Back to workout')
    expect(navigate).toHaveBeenCalledWith('/workout')
  })
  it('prefills the corresponding prior row then the last working weight, without starting rest if disabled', async () => {
    sets.second = []
    history = [20, 25].map((kg, i) => ({
      ...set('old' + i, kg),
      sessionId: 'old',
      sessionStartedAt: '2026-02-01T10:00:00Z',
      orderIndex: i,
    }))
    render(<LogExercisePage />)
    expect(weights()).toEqual(['20'])
    fireEvent.click(screen.getByLabelText('Auto rest'))
    click('Complete set 1')
    sets.second = [set('inserted', 20)]
    await act(async () => mutations.addSet.mock.calls[0][2]())
    expect(rest.start).not.toHaveBeenCalled()
    expect(weights()).toEqual(['25'])
    click('Increase Weight')
    mutations.addSet.mockReturnValueOnce({ ok: true, value: { id: 'another' } })
    click('Complete set 2')
    sets.second = [...sets.second, set('another', 27.5)]
    await act(async () => mutations.addSet.mock.calls[1][2]())
    expect(weights()).toEqual(['27.5'])
    expect(rest.start).not.toHaveBeenCalled()
  })

  it('keeps unsaved changes in another target through completion and undo', async () => {
    sets.second = [set('a', 20, null), set('b', 30, null)]
    const page = render(<LogExercisePage />)
    click('Increase Weight')
    click('Edit set 2')
    click('Complete set 2')
    sets.second = [sets.second[0], set('b', 30)]
    await act(async () => mutations.updateSet.mock.calls[0][2]())
    expect(weights()).toEqual(['22.5'])
    click('Undo')
    expect(mutations.updateSet).toHaveBeenLastCalledWith(
      'b',
      expect.objectContaining({ completedAt: null }),
      expect.any(Function),
    )
    sets.second = [sets.second[0], set('b', 30, null)]
    await act(async () => mutations.updateSet.mock.calls[1][2]())
    page.unmount()
    render(<LogExercisePage />)
    expect(weights()).toEqual(['22.5'])
    expect(screen.getByRole('button', { name: 'Complete set 1' })).toBeTruthy()
  })

  it('converts typed pounds and saves RPE and type only for the selected set', () => {
    unit = 'lb'
    render(<LogExercisePage />)
    fireEvent.change(screen.getByLabelText('Weight (lb)'), { target: { value: '110' } })
    click(/Type & RPE/)
    click('Set type: Normal')
    click('8')
    click('Complete set 4')
    expect(mutations.addSet).toHaveBeenCalledWith(
      'second',
      expect.objectContaining({ weightKg: 49.9, rpe: 8, setType: 'warmup' }),
      expect.any(Function),
    )
  })

  it('requires positive duration and preserves fractional minutes in seconds', () => {
    type = 'timed'
    sets.second = []
    render(<LogExercisePage />)
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '0' } })
    click('Complete set 1')
    expect(mutations.addSet).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '2,5' } })
    click('Complete set 1')
    expect(mutations.addSet).toHaveBeenCalledWith(
      'second',
      expect.objectContaining({ durationSec: 150 }),
      expect.any(Function),
    )
  })
})

describe('gym choices', () => {
  const reps = () => screen.getByLabelText<HTMLInputElement>('Reps').value
  const enter = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const rule = (unit = 'kg', step = '2,5') => {
    click(/Progression/)
    enter('Min reps', '6')
    enter('Max reps', '9')
    enter('Add ' + unit, step)
    click('Enable progression')
  }
  beforeEach(() => {
    sets.second = []
    history = [{ ...set('prior', 20), sessionId: 'old', sessionStartedAt: '2026-02-01T10:00:00Z' }]
  })

  it('starts disabled and progresses only the matching set from last time, with an explicit opt-out', () => {
    const page = render(<LogExercisePage />)
    expect(reps()).toEqual('8')
    rule()
    expect(reps()).toEqual('9')
    expect(screen.getByText('Suggested · Progression')).toBeTruthy()
    expect(mutations.addSet).not.toHaveBeenCalled()
    page.unmount()
    render(<LogExercisePage />)
    expect(reps()).toEqual('9')
    click(/Progression/)
    click('Turn off')
    expect(reps()).toEqual('8')
    expect(screen.queryByText('Suggested · Progression')).toBeNull()
  })
  it('adds weight when the threshold is reached and converts pounds back to kg', () => {
    unit = 'lb'
    history = [
      { ...set('prior', 20), reps: 9, sessionId: 'old', sessionStartedAt: '2026-02-01T10:00:00Z' },
    ]
    render(<LogExercisePage />)
    rule('lb', '5')
    expect(screen.getByLabelText<HTMLInputElement>('Weight (lb)').value).toBe('49')
    expect(reps()).toEqual('6')
    click('Complete set 1')
    expect(mutations.addSet).toHaveBeenCalledWith(
      'second',
      expect.objectContaining({ reps: 6, weightKg: 22.2 }),
      expect.any(Function),
    )
  })
  it('never applies a rule to saved rows, plan targets, or a restored manual draft', () => {
    sets.second = [set('target', 22, null), set('saved', 33)]
    const page = render(<LogExercisePage />)
    rule()
    expect(weights()).toEqual(['22'])
    expect(reps()).toBe('8')
    click('Edit set 2')
    expect(weights()).toEqual(['33'])
    expect(reps()).toBe('8')
    expect(mutations.updateSet).not.toHaveBeenCalled()
    page.unmount()
    sets.second = []
    const next = render(<LogExercisePage />)
    enter('Reps', '11')
    next.unmount()
    render(<LogExercisePage />)
    click(/Progression/)
    click('Turn off')
    expect(reps()).toBe('11')
  })
  it('preserves a draft even if a new rule happens to suggest identical reps', () => {
    const page = render(<LogExercisePage />)
    enter('Reps', '9')
    rule()
    page.unmount()
    render(<LogExercisePage />)
    click(/Progression/)
    click('Turn off')
    expect(reps()).toEqual('9')
    expect(screen.getByText('Unsaved draft')).toBeTruthy()
    click('Discard changes')
    expect(reps()).toEqual('8')
  })
  it('adds weight to bodyweight sets at the threshold and does not compound the next set', async () => {
    type = 'bodyweight'
    history = [
      {
        ...set('prior', 0),
        reps: 9,
        addedWeightKg: null,
        sessionId: 'old',
        sessionStartedAt: '2026-02-01T10:00:00Z',
      },
    ]
    render(<LogExercisePage />)
    rule()
    expect(reps()).toBe('6')
    click('Complete set 1')
    expect(mutations.addSet).toHaveBeenCalledWith(
      'second',
      expect.objectContaining({ reps: 6, addedWeightKg: 2.5 }),
      expect.any(Function),
    )
    sets.second = [{ ...set('inserted', 0), reps: 6 }]
    await act(async () => mutations.addSet.mock.calls[0][2]())
    expect(reps()).toBe('6')
    expect(screen.queryByText('Suggested · Progression')).toBeNull()
  })
  it('rejects invalid rules and ignores special sets', () => {
    history = [
      {
        ...set('prior', 20),
        setType: 'warmup',
        sessionId: 'old',
        sessionStartedAt: '2026-02-01T10:00:00Z',
      },
    ]
    render(<LogExercisePage />)
    rule('kg', '-2')
    expect(screen.getByRole('alert')).toBeTruthy()
    enter('Add kg', '2.5')
    click('Enable progression')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(reps()).toBe('8')
  })
  it('offers same-part alternatives, routes to quick logging and leaves the original draft intact', () => {
    render(<LogExercisePage />)
    click('Increase Weight')
    click(/Machine busy/)
    expect(screen.queryByText('Leg curl')).toBeNull()
    expect(screen.queryByText('Away press')).toBeNull()
    expect(
      screen.getAllByRole('button', { name: /^Log / }).map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Log Cable cross', 'Log Another press'])
    expect(screen.queryByRole('button', { name: 'Log Press' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Complete set 1' })).toBeNull()
    click('Return to Press')
    expect(weights()).toEqual(['22.5'])
    click(/Machine busy/)
    click('Log Cable cross')
    expect(navigate).toHaveBeenCalledWith('/workout/log/cable')
    expect(mutations.addExerciseToWorkout).not.toHaveBeenCalled()
    expect(mutations.removeSet).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(draftKey('session', 'press', 'second'))).toContain('22.5')
  })
})
