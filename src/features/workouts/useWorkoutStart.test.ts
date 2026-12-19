// @vitest-environment happy-dom
import { renderHook, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ExerciseId } from '@/evolu/schema'
import { useWorkoutStart } from './useWorkoutStart'
import { selectWorkout } from './useActiveWorkout'

const loadQuery = vi.fn()
const startWorkoutSession = vi.fn()
const addExerciseToWorkout = vi.fn()
const addSet = vi.fn()
const showToast = vi.fn()
vi.mock('@/evolu/evolu', () => ({
  evolu: { loadQuery: (...args: unknown[]) => loadQuery(...args) },
}))
vi.mock('@/evolu/queries', () => ({ activeWorkoutSession: 'open' }))
vi.mock('@/evolu/mutations', () => ({
  useBodyCacheMutations: () => ({ startWorkoutSession, addExerciseToWorkout, addSet }),
}))
vi.mock('@/shared/components/Toast', () => ({ useToast: () => ({ showToast }) }))
const prepare = async () => [
  {
    exerciseId: 'press' as ExerciseId,
    supersetGroup: null,
    sets: [{ orderIndex: 0, completedAt: null }],
  },
]
beforeEach(() => {
  vi.resetAllMocks()
  loadQuery.mockResolvedValue([])
  startWorkoutSession.mockImplementation((done: () => void) => {
    queueMicrotask(done)
    return { ok: true, value: { id: 'new' } }
  })
  addExerciseToWorkout.mockReturnValue({ ok: true, value: { id: 'entry' } })
  addSet.mockReturnValue({ ok: true })
})
afterEach(cleanup)

it('opens the selected paused workout without reading or copying another plan', async () => {
  selectWorkout('older')
  loadQuery.mockResolvedValue([
    { id: 'newer', status: 'active' },
    { id: 'older', status: 'paused' },
  ])
  const { result } = renderHook(useWorkoutStart)
  const read = vi.fn(prepare)
  expect(await result.current(read)).toBe('older')
  expect(read).not.toHaveBeenCalled()
  expect(startWorkoutSession).not.toHaveBeenCalled()
})
it('checks for a synced session after preparing the source', async () => {
  loadQuery.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'other' }])
  const { result } = renderHook(useWorkoutStart)
  expect(await result.current(prepare)).toBe('other')
  expect(startWorkoutSession).not.toHaveBeenCalled()
})
it('leaves no session when reading a source fails', async () => {
  const { result } = renderHook(useWorkoutStart)
  expect(
    await result.current(async () => {
      throw new Error()
    }),
  ).toBeNull()
  expect(startWorkoutSession).not.toHaveBeenCalled()
  expect(showToast).toHaveBeenCalled()
})
it('serializes competing starts through the write confirmation', async () => {
  const { result } = renderHook(useWorkoutStart)
  const [first, second] = await Promise.all([result.current(prepare), result.current(prepare)])
  expect([first, second]).toEqual(['new', null])
  expect(startWorkoutSession).toHaveBeenCalledTimes(1)
  expect(addSet).toHaveBeenCalledWith('entry', { orderIndex: 0, completedAt: null })
})
it('does not navigate on a rejected target set', async () => {
  addSet.mockReturnValue({ ok: false })
  const { result } = renderHook(useWorkoutStart)
  expect(await result.current(prepare)).toBeNull()
  expect(showToast).toHaveBeenCalled()
})
