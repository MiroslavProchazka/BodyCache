// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseRow, ExercisePhotoRow } from '@/evolu/rows'
import { readPhotoBlob } from '@/shared/utils/photos'
import { describe as describeFrame, SIDE, similarity } from './similarity'
import { candidatesFor, matchPhotos, MAX_PHOTOS, type Candidate } from './matchPhotos'

vi.mock('@/shared/utils/photos', () => ({ readPhotoBlob: vi.fn() }))
function frame(pixel: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4)
  for (let i = 0; i < SIDE * SIDE; i++) {
    const v = pixel(i % SIDE, Math.floor(i / SIDE))
    data.set([v, v, v, 255], i * 4)
  }
  return data
}
const bars = frame((x) => ((x > 6 && x < 12) || x === 17 ? 160 : 20))
const rotated = frame((_, y) => ((y > 6 && y < 12) || y === 17 ? 160 : 20))
const exercise = (id: string) => ({ id, name: 'Press ' + id }) as ExerciseRow
const photo = (id: string, ref: string, createdAt: string) =>
  ({ exerciseId: id, localUri: ref, thumbnailUri: null, createdAt }) as ExercisePhotoRow
const saved = (id: string): Candidate => ({
  exercise: exercise(id),
  ref: 'idb://' + id,
  thumbnailRef: null,
})
const input = new File(['local'], 'p.jpg', { type: 'image/jpeg' })

describe('image descriptions', () => {
  it('tolerates brightness and a small camera shift but rejects an unrelated frame', () => {
    const original = describeFrame(bars)!
    const shifted = describeFrame(frame((x) => ((x > 7 && x < 13) || x === 18 ? 225 : 85)))!
    expect(similarity(original, shifted)).toBeGreaterThan(0.9)
    expect(similarity(original, describeFrame(rotated)!)).toBeLessThan(0.5)
    expect(describeFrame(frame(() => 55))).toBeNull()
  })
  it('excludes remote references and inactive exercises, newest first', () => {
    const rows = [
      photo('a', 'idb://old', '2026-02'),
      photo('deleted', 'idb://b', '2026-03'),
      photo('a', 'https://invalid', '2026-01'),
      photo('a', 'idb://new', '2026-03'),
    ]
    expect(candidatesFor([exercise('a')], rows).map((row) => row.ref)).toEqual([
      'idb://new',
      'idb://old',
    ])
  })
})

describe('local photo comparison', () => {
  const decode = vi.fn()
  const close = vi.fn()
  const pixels = vi.fn()
  const progress = vi.fn()
  const read = vi.mocked(readPhotoBlob)
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.stubGlobal('createImageBitmap', decode.mockResolvedValue({ width: 128, height: 192, close }))
    pixels.mockReturnValue({ data: bars })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: pixels,
    } as unknown as CanvasRenderingContext2D)
    read.mockResolvedValue(input)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('ignores GIF previews and missing photos, deduplicates exercises and limits results to three', async () => {
    read
      .mockResolvedValueOnce(new Blob(['demo'], { type: 'image/gif' }))
      .mockResolvedValueOnce(null)
    const rows = [
      { ...saved('gif'), thumbnailRef: 'idb://never' },
      ...['missing', 'a', 'a', 'b', 'c', 'd'].map(saved),
    ]
    const result = await matchPhotos(input, rows, new AbortController().signal, progress)
    expect(result.shortlist.map((match) => match.exercise.id)).toEqual(['a', 'b', 'c'])
    expect(result.checked).toBe(5)
    expect(result.skipped).toBe(1)
    expect(read).not.toHaveBeenCalledWith('idb://never')
    expect(close).toHaveBeenCalledTimes(6)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('returns no matches below threshold and stops after cancellation', async () => {
    pixels.mockReturnValueOnce({ data: bars }).mockReturnValueOnce({ data: rotated })
    const abort = new AbortController()
    const result = await matchPhotos(input, [saved('a'), saved('b')], abort.signal, () =>
      abort.abort(),
    )
    expect(result.shortlist).toEqual([])
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('bounds decoding of large libraries', async () => {
    const rows = Array.from({ length: MAX_PHOTOS + 10 }, (_, i) => saved(String(i)))
    const result = await matchPhotos(input, rows, new AbortController().signal, progress)
    expect(result.limited).toBe(true)
    expect(result.checked).toBe(MAX_PHOTOS)
    expect(decode).toHaveBeenCalledTimes(MAX_PHOTOS + 1)
  })
  it('refuses oversized or animated input before reading local photos', async () => {
    for (const bad of [
      { type: 'image/gif', size: 10 },
      { type: 'image/png', size: 21 * 1024 * 1024 },
    ]) {
      await expect(
        matchPhotos(bad as File, [saved('a')], new AbortController().signal, progress),
      ).rejects.toThrow('still photo')
    }
    expect(read).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })
})
