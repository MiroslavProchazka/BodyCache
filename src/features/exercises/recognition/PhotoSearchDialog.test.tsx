// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ExerciseRow } from '@/evolu/rows'
import { matchPhotos } from './matchPhotos'
import PhotoSearchDialog from './PhotoSearchDialog'

const photos = vi.hoisted(() => vi.fn())
vi.mock('@evolu/react', () => ({ useQuery: photos }))
vi.mock('@/evolu/queries', () => ({ allExercisePhotos: 'photos' }))
vi.mock('@/shared/utils/usePhotoUrl', () => ({ usePhotoUrl: () => null }))
vi.mock('./matchPhotos', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./matchPhotos')>()),
  matchPhotos: vi.fn(),
}))

const exercise = { id: 'press', name: 'Leg press' } as ExerciseRow
const choose = vi.fn()
const dismiss = vi.fn()
const setup = (withPhotos = true) => {
  photos.mockReturnValue(
    withPhotos
      ? [{ exerciseId: exercise.id, localUri: 'idb://demo', createdAt: '2026-03-15' }]
      : [],
  )
  render(<PhotoSearchDialog exercises={[exercise]} onPick={choose} onClose={dismiss} />)
}
const select = () => {
  const input = screen.getByLabelText('Saved photo') as HTMLInputElement
  fireEvent.change(input, {
    target: { files: [new File(['photo'], 'machine.jpg', { type: 'image/jpeg' })] },
  })
}
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('photo search', () => {
  it('explains the empty state without asking for camera access', () => {
    setup(false)
    expect(screen.getByText(/Save a machine photo/)).toBeTruthy()
    expect(screen.queryByText('Take photo')).toBeNull()
  })
  it('only opens a machine after manual selection', async () => {
    vi.mocked(matchPhotos).mockResolvedValueOnce({
      checked: 1,
      skipped: 0,
      limited: false,
      shortlist: [{ exercise, score: 0.99, preview: 'idb://demo' }],
    })
    setup()
    expect(screen.getByLabelText('Camera photo').getAttribute('capture')).toBe('environment')
    select()
    const result = await screen.findByRole('button', { name: 'Open Leg press' })
    expect(choose).not.toHaveBeenCalled()
    fireEvent.click(result)
    expect(choose).toHaveBeenCalledWith(exercise.id)
    expect(dismiss).toHaveBeenCalledOnce()
  })
  it('shows no match and allows another search', async () => {
    vi.mocked(matchPhotos)
      .mockResolvedValueOnce({ checked: 2, skipped: 0, limited: false, shortlist: [] })
      .mockRejectedValueOnce(new Error('Try better lighting.'))
    setup()
    select()
    expect(await screen.findByText(/No close match/)).toBeTruthy()
    select()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(choose).not.toHaveBeenCalled()
  })
  it('aborts outstanding reads on close', () => {
    vi.mocked(matchPhotos).mockReturnValueOnce(new Promise(() => {}))
    setup()
    select()
    const signal = vi.mocked(matchPhotos).mock.calls[0][2]
    fireEvent.click(screen.getByRole('button', { name: 'Close photo search' }))
    expect(signal.aborted).toBe(true)
  })
})
