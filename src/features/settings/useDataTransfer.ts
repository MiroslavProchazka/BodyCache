import { useCallback } from 'react'
import { evolu, useEvolu } from '@/evolu/evolu'
import {
  backupExercises,
  allExercisePhotos,
  allWorkoutSessions,
  allWorkoutExercises,
  allExerciseSets,
  allPlans,
  allGyms,
  allPlanExercises,
  allPlanSets,
} from '@/evolu/queries'
import { blobToBase64, readPhotoBlob, writePhotoBatch } from '@/shared/utils/photos'
import {
  MAX_BACKUP_BYTES,
  TABLE_NAMES,
  buildBackupFile,
  countRows,
  parseBackupFile,
  toHistoryCsv,
  type BackupPhoto,
  type BackupTables,
} from './backup'
import { photoRefs, preparePhotos, prepareTables, validPhotoMime } from './backupValidation'

const download = (filename: string, blob: Blob): void => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const stamp = (): string => new Date().toISOString().slice(0, 10)

const checkSize = (bytes: number) => {
  if (bytes > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the 128 MiB limit.')
}

export interface RestoreSummary {
  readonly rows: number
  readonly photos: number
  readonly missingPhotos: number
  readonly skippedRows: number
}

const loadTables = async () => {
  // Submit reads in one turn, so Evolu can batch the snapshot.
  const [
    exercise,
    exercisePhoto,
    workoutSession,
    workoutExercise,
    exerciseSet,
    plan,
    planExercise,
    planSet,
    gym,
  ] = await Promise.all([
    evolu.loadQuery(backupExercises),
    evolu.loadQuery(allExercisePhotos),
    evolu.loadQuery(allWorkoutSessions),
    evolu.loadQuery(allWorkoutExercises),
    evolu.loadQuery(allExerciseSets),
    evolu.loadQuery(allPlans),
    evolu.loadQuery(allPlanExercises),
    evolu.loadQuery(allPlanSets),
    evolu.loadQuery(allGyms),
  ])
  return {
    exercise,
    exercisePhoto,
    workoutSession,
    workoutExercise,
    exerciseSet,
    plan,
    planExercise,
    planSet,
    gym,
  }
}

const exportBackup = async (encode?: (text: string) => Promise<Blob>) => {
  const tables = prepareTables(await loadTables())
  const refs = photoRefs(tables.exercisePhoto)
  const photos: BackupPhoto[] = []
  let bytes = 0
  for (const ref of refs) {
    const blob = await readPhotoBlob(ref)
    if (!blob?.size || (blob.type && !validPhotoMime(blob.type))) continue
    bytes += Math.ceil(blob.size / 3) * 4
    checkSize(bytes)
    photos.push({ ref, mime: blob.type || 'image/jpeg', base64: await blobToBase64(blob) })
  }
  const text = JSON.stringify(buildBackupFile(tables, photos))
  checkSize(new Blob([text]).size)
  const blob = encode ? await encode(text) : new Blob([text], { type: 'application/json' })
  download('bodycache-backup-' + stamp() + (encode ? '.bodycache' : '.json'), blob)
  return { missingPhotos: refs.size - photos.length }
}

const exportCsv = async () => {
  const [exercises, sessions, workoutExercises, sets] = await Promise.all([
    evolu.loadQuery(backupExercises),
    evolu.loadQuery(allWorkoutSessions),
    evolu.loadQuery(allWorkoutExercises),
    evolu.loadQuery(allExerciseSets),
  ])
  const csv = toHistoryCsv({ exercises, sessions, workoutExercises, sets })
  download('bodycache-history-' + stamp() + '.csv', new Blob([csv], { type: 'text/csv' }))
}

type Upsert = typeof evolu.upsert

/** Keep mutations synchronous: Evolu commits one microtask queue as a unit. */
const writeRows = async (upsert: Upsert, tables: BackupTables, rows: number) => {
  if (!rows) return
  let unsubscribe: (() => void) | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () =>
        reject(
          new Error('Could not confirm the database restore. Check your data before retrying.'),
        )
      unsubscribe = evolu.subscribeError(fail)
      timeout = setTimeout(fail, 60000)
      let remaining = rows
      for (const table of TABLE_NAMES) {
        for (const row of tables[table]) {
          // prepareTables has checked every column against Schema[table].
          const props = row as Parameters<Upsert>[1]
          const result =
            --remaining === 0 ? upsert(table, props, { onComplete: resolve }) : upsert(table, props)
          if (!result.ok)
            throw new Error('Could not restore ' + table + '. The database rejected a row.')
        }
      }
    })
  } finally {
    clearTimeout(timeout)
    unsubscribe?.()
  }
}

export const useDataTransfer = () => {
  const { upsert } = useEvolu()

  const prepareImport = useCallback(
    async (file: File) => {
      checkSize(file.size)
      const result = parseBackupFile(await file.text())
      if (!result.ok) throw new Error(result.error)
      const source = result.value.tables
      const checked = prepareTables(source)
      const { blobs, missingPhotos } = preparePhotos(
        result.value.photos,
        source.exercisePhoto,
        checked.exercisePhoto,
      )
      const local = await loadTables()
      // An older backup must not archive an existing live exercise on merge.
      const liveIds = new Set<unknown>(
        local.exercise.filter((row) => !row.isDeleted).map((row) => row.id),
      )
      // Files from before gyms existed must not clear current machine preferences.
      if (result.value.version < 3) {
        const byId = new Map<unknown, (typeof local.exercise)[number]>(
          local.exercise.map((row) => [row.id, row]),
        )
        for (const row of checked.exercise) {
          const old = byId.get(row.id)
          if (old)
            for (const key of ['gymId', 'seat', 'supports', 'rangeOfMotion'] as const)
              row[key] = old[key] ?? null
        }
      }
      const tables = {
        ...checked,
        exercise: checked.exercise.filter((row) => !row.isDeleted || !liveIds.has(row.id)),
      }
      let matchingRows = 0
      for (const table of TABLE_NAMES) {
        const ids = new Set<unknown>(local[table].map((row) => row.id))
        for (const row of tables[table]) {
          if (ids.has(row.id)) matchingRows++
        }
      }
      const rows = countRows(tables)
      const summary = {
        rows,
        photos: blobs.size,
        missingPhotos,
        skippedRows: countRows(source) - rows,
        newRows: rows - matchingRows,
        matchingRows,
      }
      const apply = async (): Promise<RestoreSummary> => {
        // IndexedDB and SQLite cannot share a transaction. Stage missing immutable
        // blobs first so a quota failure leaves every existing row untouched.
        try {
          await writePhotoBatch(blobs)
        } catch {
          throw new Error('Could not save photos. No rows were changed. Check available storage.')
        }
        await writeRows(upsert, tables, rows)
        return summary
      }
      return { summary, apply }
    },
    [upsert],
  )

  const importBackup = useCallback(
    async (file: File) => (await prepareImport(file)).apply(),
    [prepareImport],
  )
  return { exportBackup, exportCsv, prepareImport, importBackup }
}

export type DataTransfer = ReturnType<typeof useDataTransfer>
export type { BackupFile } from './backup'
