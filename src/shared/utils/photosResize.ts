/** Only for new captures. Backup imports write bytes directly to IndexedDB. */
const PHOTO_EDGE = 1600
const THUMB_EDGE = 384

async function resize(bitmap: ImageBitmap, edge: number, mime: string, quality: number) {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  try {
    const context = canvas.getContext('2d')
    if (!context) return null
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality))
  } finally {
    canvas.width = canvas.height = 0
  }
}

/**
 * Decode once for both sizes. A File is a user selection, whereas the starter
 * queue supplies a Blob. Keep demos, animations and unknown formats intact.
 * A missing thumbnail uses the main reference, not a second copy of the file.
 */
export async function preparePhoto(file: Blob) {
  let main = file
  let thumbnail: Blob | null = null
  let bitmap: ImageBitmap | undefined
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const edge = Math.max(bitmap.width, bitmap.height)
    const type = file.type.toLowerCase()
    const still = file instanceof File && /^image\/(?:jpe?g|heic|heif|png)$/.test(type)
    // Keep transparency in PNGs. Safari can fall back to PNG when encoding WebP.
    const mime = type === 'image/png' ? 'image/webp' : 'image/jpeg'
    if (still && (edge > PHOTO_EDGE || file.size > 400 * 1024)) {
      const smaller = await resize(bitmap, PHOTO_EDGE, mime, 0.86)
      if (smaller?.size && smaller.size < file.size) main = smaller
    }
    if (edge > THUMB_EDGE || main.size > 80 * 1024 || type === 'image/gif') {
      const preview = await resize(bitmap, THUMB_EDGE, mime, 0.78)
      if (preview?.size && (preview.size < main.size || edge > THUMB_EDGE || type === 'image/gif'))
        thumbnail = preview
    }
  } catch {
    // Older browsers and unsupported codecs still keep the supplied photo.
  } finally {
    bitmap?.close()
  }
  return { main, thumbnail }
}
