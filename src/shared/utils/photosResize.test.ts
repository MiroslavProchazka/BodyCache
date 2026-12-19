// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { preparePhoto } from './photosResize'

function canvasMock(width: number, height: number) {
  const close = vi.fn()
  const drawImage = vi.fn()
  const decode = vi.fn().mockResolvedValue({ width, height, close })
  vi.stubGlobal('createImageBitmap', decode)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
    callback(new Blob(['encoded'], { type })),
  )
  return { close, drawImage, decode }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('preparePhoto', () => {
  it('decodes once and scales a camera portrait for storage and cards', async () => {
    const mock = canvasMock(3000, 4000)
    const file = new File(['a longer jpeg input'], 'portrait.jpg', { type: 'image/jpeg' })
    const { main, thumbnail } = await preparePhoto(file)
    expect(mock.decode).toHaveBeenCalledTimes(1)
    expect(mock.drawImage.mock.calls.map((args) => args.slice(-2))).toEqual([
      [1200, 1600],
      [288, 384],
    ])
    expect(main.size).toBeLessThan(file.size)
    expect(main.type).toBe('image/jpeg')
    expect(thumbnail?.type).toBe('image/jpeg')
    expect(mock.close).toHaveBeenCalledTimes(1)
  })
  it('preserves animation bytes and fetched media', async () => {
    const mock = canvasMock(2500, 1000)
    for (const input of [
      new File(['gif'], 'demo.gif', { type: 'image/gif' }),
      new Blob(['original jpeg'], { type: 'image/jpeg' }),
    ]) {
      const { main, thumbnail } = await preparePhoto(input)
      expect(main).toBe(input)
      expect(thumbnail).not.toBeNull()
    }
    expect(mock.drawImage).toHaveBeenCalledTimes(2)
  })
  it('avoids enlarging main images and duplicating small files', async () => {
    canvasMock(120, 200)
    const small = new File(['x'], 'photo.png', { type: 'image/png' })
    expect(await preparePhoto(small)).toEqual({ main: small, thumbnail: null })
  })
  it('releases the bitmap and retains the original on encode failure', async () => {
    const mock = canvasMock(2400, 1600)
    mock.drawImage.mockImplementation(() => {
      throw new Error('canvas unavailable')
    })
    const file = new File(['raw'], 'camera.jpg', { type: 'image/jpeg' })
    const result = await preparePhoto(file)
    expect(result.main).toBe(file)
    expect(result.thumbnail).toBeNull()
    expect(mock.close).toHaveBeenCalledTimes(1)
  })
})
