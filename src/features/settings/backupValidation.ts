import {
  BODY_PARTS,
  EQUIPMENT,
  EXERCISE_TYPES,
  PLAN_STATUSES,
  SET_TYPES,
  WORKOUT_STATUSES,
  Schema,
} from '@/evolu/schema'
import { base64ToBlob } from '@/shared/utils/photos'
import { TABLE_NAMES, type BackupTables, type SerializedRow, type BackupPhoto } from './backup'

type Table = keyof BackupTables

// These fields use strings in storage, but the app expects a narrower union.
const enums: Partial<Record<Table, Record<string, readonly string[]>>> = {
  exercise: { type: EXERCISE_TYPES, bodyPart: BODY_PARTS, equipment: EQUIPMENT },
  workoutSession: { status: WORKOUT_STATUSES },
  plan: { status: PLAN_STATUSES },
  exerciseSet: { setType: SET_TYPES },
  planSet: { setType: SET_TYPES },
}

/** Copy declared columns only. Older backups lack newly added nullable columns. */
const checkedRows = (table: Table, rows: readonly SerializedRow[]) => {
  const columns = Object.entries(Schema[table])
  const ids = new Set<unknown>()
  return rows.map((row, i) => {
    const where = table + ' row ' + (i + 1)
    const result: SerializedRow = {}
    for (const [name, type] of columns) {
      const value = row[name] ?? null
      const options = enums[table]?.[name]
      if (
        (typeof value === 'number' && !Number.isFinite(value)) ||
        !type.is(value) ||
        (value !== null && options && !options.includes(String(value)))
      ) {
        throw new Error('Invalid ' + name + ' in ' + where + '.')
      }
      result[name] = value
    }
    if (ids.has(row.id)) throw new Error('Duplicate id in ' + where + '.')
    ids.add(row.id)
    if (row.isDeleted != null) {
      if (table !== 'exercise' || row.isDeleted !== 1)
        throw new Error('Invalid deletion flag in ' + where + '.')
      result.isDeleted = 1
    }
    return result
  })
}

const children = (
  parents: readonly SerializedRow[],
  rows: readonly SerializedRow[],
  key: string,
) => {
  const ids = new Set(parents.map((parent) => parent.id))
  return rows.filter((row) => ids.has(row[key]))
}

/**
 * Old snapshots could include descendants of deleted sessions and plans.
 * Keep history and its exercise labels without reviving deleted library entries.
 */
export const prepareTables = (source: BackupTables): BackupTables => {
  const tables = Object.fromEntries(
    TABLE_NAMES.map((name) => [name, checkedRows(name, source[name])]),
  ) as Record<Table, SerializedRow[]>
  const { workoutSession, plan } = tables
  const workoutExercise = children(workoutSession, tables.workoutExercise, 'workoutSessionId')
  const planExercise = children(plan, tables.planExercise, 'planId')
  const referenced = new Set([...workoutExercise, ...planExercise].map((row) => row.exerciseId))
  const exercise = tables.exercise.filter((row) => !row.isDeleted || referenced.has(row.id))
  const gyms = new Set(tables.gym.map((row) => row.id))
  for (const row of exercise) {
    if (row.gymId && !gyms.has(row.gymId)) throw new Error('An exercise refers to a missing gym.')
  }
  const ids = new Set(exercise.map((e) => e.id))
  for (const id of referenced) {
    if (!ids.has(id))
      throw new Error('A workout or plan refers to an exercise missing from this backup.')
  }
  const exercisePhoto = children(
    exercise.filter((e) => !e.isDeleted),
    tables.exercisePhoto,
    'exerciseId',
  )
  const photoOwners = new Map(exercisePhoto.map((row) => [row.id, row.exerciseId]))
  for (const row of exercise) {
    if (row.isDeleted) row.primaryPhotoId = null
    if (row.primaryPhotoId && photoOwners.get(row.primaryPhotoId) !== row.id) {
      throw new Error('Invalid primary photo reference.')
    }
  }
  return {
    gym: tables.gym,
    exercise,
    exercisePhoto,
    workoutSession,
    workoutExercise,
    plan,
    planExercise,
    exerciseSet: children(workoutExercise, tables.exerciseSet, 'workoutExerciseId'),
    planSet: children(planExercise, tables.planSet, 'planExerciseId'),
  }
}

export const photoRefs = (rows: readonly SerializedRow[]) => {
  const refs = new Set<string>()
  for (const row of rows) {
    for (const ref of [row.localUri, row.thumbnailUri]) {
      if (ref == null) continue
      if (typeof ref !== 'string' || !/^idb:\/\/[a-zA-Z0-9_-]+$/.test(ref))
        throw new Error('Invalid photo reference.')
      refs.add(ref)
    }
  }
  return refs
}

export const validPhotoMime = (mime: string) =>
  /^image\/(?:jpe?g|png|gif|webp|avif|heic|heif|bmp)$/i.test(mime)

/** Decode the complete batch before starting either storage transaction. */
export const preparePhotos = (
  photos: readonly BackupPhoto[],
  originalRows: readonly SerializedRow[],
  keptRows: readonly SerializedRow[],
) => {
  const originalRefs = photoRefs(originalRows)
  const refs = photoRefs(keptRows)
  const blobs = new Map<string, Blob>()
  for (const { ref, mime, base64 } of photos) {
    if (!originalRefs.delete(ref)) throw new Error('Duplicate or unrelated photo in this backup.')
    if (!refs.has(ref)) continue
    if (
      !validPhotoMime(mime) ||
      !base64 ||
      base64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
    ) {
      throw new Error('Invalid photo format in this backup.')
    }
    try {
      blobs.set(ref, base64ToBlob(base64, mime))
    } catch {
      throw new Error('Invalid photo data in this backup.')
    }
  }
  return { blobs, missingPhotos: refs.size - blobs.size }
}
