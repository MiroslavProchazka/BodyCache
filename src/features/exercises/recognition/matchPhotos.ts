import type { ExercisePhotoRow, ExerciseRow } from '@/evolu/rows'
import { readPhotoBlob } from '@/shared/utils/photos'
import { describe, SIDE, similarity, type Features } from './similarity'

export const MAX_PHOTOS = 120
export const MAX_MIB = 20
const MAX_BYTES = MAX_MIB * 1024 * 1024
// Legacy libraries can include more than a thousand GIF demos. Bound even the MIME checks.
const MAX_LOOKUPS = 1500
const MIN_SIMILARITY = 0.76
const stillPhoto = (blob: Blob) => /^image\/(?:jpe?g|png|heic|heif|avif|webp)$/i.test(blob.type)

export interface Candidate {
  exercise: ExerciseRow
  ref: string
  thumbnailRef: string | null
}

export function candidatesFor(
  exercises: readonly ExerciseRow[],
  photos: readonly ExercisePhotoRow[],
) {
  const active = new Map(exercises.map((exercise) => [exercise.id, exercise]))
  const candidates: Candidate[] = []
  for (const photo of [...photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    if (
      photo.caption === 'Catalog demo' ||
      !photo.exerciseId ||
      !photo.localUri?.startsWith('idb://')
    )
      continue
    const exercise = active.get(photo.exerciseId)
    if (exercise)
      candidates.push({ exercise, ref: photo.localUri, thumbnailRef: photo.thumbnailUri })
  }
  return candidates
}

/** Decode down to a small frame, then compare the same central square across aspect ratios. */
export async function readFeatures(blob: Blob) {
  const bitmap = await createImageBitmap(blob, {
    resizeWidth: 128,
    resizeQuality: 'high',
    imageOrientation: 'from-image',
  })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIDE
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Photo comparison is unavailable in this browser.')
    const edge = Math.min(bitmap.width, bitmap.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      bitmap,
      (bitmap.width - edge) / 2,
      (bitmap.height - edge) / 2,
      edge,
      edge,
      0,
      0,
      SIDE,
      SIDE,
    )
    return describe(ctx.getImageData(0, 0, SIDE, SIDE).data)
  } finally {
    bitmap.close()
  }
}

interface Match {
  exercise: ExerciseRow
  preview: string
  score: number
}

export async function matchPhotos(
  file: File,
  candidates: readonly Candidate[],
  signal: AbortSignal,
  onProgress: (count: number) => void,
) {
  if (!file.size || file.size > MAX_BYTES || !stillPhoto(file)) {
    throw new Error('Choose a still photo up to ' + MAX_MIB + ' MiB. Try JPEG or PNG.')
  }
  if (typeof createImageBitmap !== 'function')
    throw new Error('Photo comparison is unavailable in this browser.')
  let query: Features | null
  try {
    query = await readFeatures(file)
  } catch {
    throw new Error('Could not read that photo. Try a JPEG or PNG.')
  }
  if (!query) throw new Error('Too little detail. Center the machine and try better lighting.')

  let lookedUp = 0
  let attempted = 0
  let checked = 0
  let skipped = 0
  let limited = false
  const matches = new Map<string, Match>()
  for (const { exercise, ref, thumbnailRef } of candidates) {
    if (signal.aborted) break
    if (attempted === MAX_PHOTOS || lookedUp === MAX_LOOKUPS) {
      limited = true
      break
    }
    lookedUp++
    const original = await readPhotoBlob(ref)
    // A JPEG thumbnail alone cannot tell a GIF demo from a camera photo.
    if (!original) {
      skipped++
      continue
    }
    if (!stillPhoto(original)) continue
    if (signal.aborted) break
    attempted++
    const thumb = thumbnailRef && thumbnailRef !== ref ? await readPhotoBlob(thumbnailRef) : null
    const useThumb =
      thumbnailRef && thumb && stillPhoto(thumb) && thumb.size > 0 && thumb.size <= MAX_BYTES
    const preview = useThumb ? thumb : original
    if (!preview.size || preview.size > MAX_BYTES) {
      skipped++
      continue
    }
    if (signal.aborted) break
    const features = await readFeatures(preview).catch(() => null)
    if (!features) {
      skipped++
      continue
    }
    const score = similarity(query, features)
    checked++
    if (score >= MIN_SIMILARITY && score > (matches.get(exercise.id)?.score ?? 0)) {
      matches.set(exercise.id, {
        exercise,
        score,
        preview: useThumb ? thumbnailRef : ref,
      })
    }
    if (!signal.aborted) onProgress(checked)
  }
  const shortlist = [...matches.values()].sort((a, b) => b.score - a.score).slice(0, 3)
  return { checked, skipped, limited, shortlist }
}
