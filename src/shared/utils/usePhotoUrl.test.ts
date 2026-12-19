// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { resolvePhotoUrl } from './photos'
import { usePhotoUrl } from './usePhotoUrl'

vi.mock('./photos', () => ({ resolvePhotoUrl: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('releases late URLs without showing another exercise’s photo', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  let resolveFirst!: (value: string) => void
  vi.mocked(resolvePhotoUrl)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve
      }),
    )
    .mockResolvedValueOnce('blob:current')
  const { result, rerender, unmount } = renderHook((ref: string) => usePhotoUrl(ref), {
    initialProps: 'idb://first',
  })
  rerender('idb://current')
  await waitFor(() => expect(result.current).toBe('blob:current'))
  await act(async () => resolveFirst('blob:late'))
  expect(revoke).toHaveBeenCalledWith('blob:late')
  expect(result.current).toBe('blob:current')
  unmount()
  expect(revoke).toHaveBeenCalledWith('blob:current')
})

it('drops the previous preview immediately when storage fails', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.mocked(resolvePhotoUrl)
    .mockResolvedValueOnce('blob:previous')
    .mockRejectedValueOnce(new Error('Storage unavailable'))
  const { result, rerender } = renderHook((ref: string) => usePhotoUrl(ref), {
    initialProps: 'idb://previous',
  })
  await waitFor(() => expect(result.current).toBe('blob:previous'))
  rerender('idb://other')
  expect(result.current).toBeNull()
  expect(revoke).toHaveBeenCalledWith('blob:previous')
})
