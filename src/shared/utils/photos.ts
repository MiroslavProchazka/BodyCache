/**
 * Local image storage for BodyCache.
 *
 * Per the product spec, image binaries must NOT live in Evolu. We keep the
 * `Blob` in IndexedDB keyed by a generated id, and store only a reference
 * string (`idb://<key>`) plus metadata in the Evolu `exercisePhoto` table.
 *
 * `resolvePhotoUrl` turns a stored reference back into a short-lived object URL
 * for `<img src>`. Callers should revoke URLs they create when done (see the
 * `usePhotoUrl` hook in components if needed).
 */

const DB_NAME = 'bodycache-photos'
const STORE = 'photos'
const REF_PREFIX = 'idb://'

let dbPromise: Promise<IDBDatabase> | null = null

const openDb = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

const tx = async <T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = run(t.objectStore(STORE))
    t.oncomplete = () => resolve(req.result)
    t.onabort = () => reject(t.error ?? new Error('Photo transaction aborted.'))
  })
}

const randomKey = (): string =>
  crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** A stored photo reference + its generated thumbnail reference. */
export interface StoredPhoto {
  /** Reference for the full-size image, e.g. `idb://abc`. Store as `localUri`. */
  readonly ref: string
  /** Reference for the thumbnail. Store as `thumbnailUri`. */
  readonly thumbnailRef: string
}

/**
 * Persist a captured/selected image. Stores the original plus a downscaled
 * thumbnail in IndexedDB and returns their reference strings.
 */
export const storePhoto = async (file: Blob): Promise<StoredPhoto> => {
  const key = randomKey()
  const thumbKey = `${key}-thumb`
  const thumbnail = await makeThumbnail(file)
  await writePhotoBatch(
    new Map([
      [REF_PREFIX + key, file],
      [REF_PREFIX + thumbKey, thumbnail],
    ]),
  )
  return { ref: `${REF_PREFIX}${key}`, thumbnailRef: `${REF_PREFIX}${thumbKey}` }
}

/** Resolve a stored reference (`idb://…`) to an object URL, or null. */
export const resolvePhotoUrl = async (ref: string | null | undefined): Promise<string | null> => {
  // Only `idb://` references are resolvable; anything else is treated as
  // "no image" rather than handed straight to <img src>.
  if (!ref || !ref.startsWith(REF_PREFIX)) return null
  const key = ref.slice(REF_PREFIX.length)
  const blob = await tx<Blob | undefined>('readonly', (s) => s.get(key))
  return blob ? URL.createObjectURL(blob) : null
}

/** Read the raw `Blob` for a stored reference (`idb://…`), or null. */
export const readPhotoBlob = async (ref: string | null | undefined): Promise<Blob | null> => {
  if (!ref || !ref.startsWith(REF_PREFIX)) return null
  const blob = await tx<Blob | undefined>('readonly', (s) => s.get(ref.slice(REF_PREFIX.length)))
  return blob ?? null
}

/**
 * Write a `Blob` back to IndexedDB at an exact reference. Used when restoring a
 * backup so the restored `exercisePhoto` rows resolve to real images again.
 */
export const writePhotoBlob = async (ref: string, blob: Blob): Promise<void> => {
  if (!ref.startsWith(REF_PREFIX)) return
  await tx('readwrite', (s) => s.put(blob, ref.slice(REF_PREFIX.length)))
}

/**
 * Commit all missing photos together. Keys are immutable in BodyCache.
 * A merge must never replace a file already referenced by local records.
 */
export const writePhotoBatch = async (photos: ReadonlyMap<string, Blob>): Promise<void> => {
  if (!photos.size) return
  const db = await openDb()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Photo transaction aborted.'))
    const store = transaction.objectStore(STORE)
    try {
      for (const [ref, blob] of photos) {
        const key = ref.slice(REF_PREFIX.length)
        if (!ref.startsWith(REF_PREFIX) || !key) throw new Error('Invalid photo reference.')
        const existing = store.getKey(key)
        existing.onsuccess = () => {
          if (existing.result === undefined) store.add(blob, key)
        }
      }
    } catch (error) {
      transaction.abort()
      reject(error)
    }
  })
}

/** Encode a `Blob` as a base64 string (no data-URL prefix). */
export const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      // Strip the `data:<mime>;base64,` prefix, keeping only the payload.
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

/** Decode a base64 string back into a `Blob` of the given mime type. */
export const base64ToBlob = (base64: string, mime: string): Blob => {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

/** Delete a stored image and its thumbnail by their references. */
export const deletePhoto = async (...refs: (string | null | undefined)[]): Promise<void> => {
  for (const ref of refs) {
    if (!ref || !ref.startsWith(REF_PREFIX)) continue
    await tx('readwrite', (s) => s.delete(ref.slice(REF_PREFIX.length)))
  }
}

/** Downscale an image Blob to a JPEG thumbnail (max 400px), best-effort. */
const makeThumbnail = async (file: Blob, max = 400): Promise<Blob> => {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.8),
    )
    return blob ?? file
  } catch {
    // If decoding fails (e.g. unsupported format), fall back to the original.
    return file
  }
}
