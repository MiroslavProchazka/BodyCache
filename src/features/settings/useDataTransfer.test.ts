// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { readPhotoBlob } from '@/shared/utils/photos'
import { BACKUP_FORMAT, BACKUP_VERSION, MAX_BACKUP_BYTES } from './backup'

// Mock the Evolu layer so the hook runs without the SQLite/WASM worker:
// `loadQuery` returns canned table rows, `upsert` records its calls.
const { upsertMock, loadQueryMock } = vi.hoisted(() => ({
  upsertMock: vi.fn((_table: string, _row: unknown, options?: { onComplete: () => void }) => {
    options?.onComplete()
    return { ok: true }
  }),
  loadQueryMock: vi.fn(),
}))
vi.mock('@/evolu/evolu', () => ({
  evolu: { loadQuery: loadQueryMock, subscribeError: () => () => {} },
  useEvolu: () => ({ upsert: upsertMock }),
}))
vi.mock('@/evolu/queries', () => ({
  backupExercises: 'q:exercise',
  allExercisePhotos: 'q:exercisePhoto',
  allWorkoutSessions: 'q:workoutSession',
  allWorkoutExercises: 'q:workoutExercise',
  allExerciseSets: 'q:exerciseSet',
  allPlans: 'q:plan',
  allGyms: 'q:gym',
  allPlanExercises: 'q:planExercise',
  allPlanSets: 'q:planSet',
}))

import { useDataTransfer } from './useDataTransfer'

const exerciseId = 'A'.repeat(21) + 'A'
const sessionId = 'B'.repeat(21) + 'A'
const entryId = 'C'.repeat(21) + 'A'
const setId = 'D'.repeat(21) + 'A'
const photoId = 'E'.repeat(21) + 'A'
const sys = {
  createdAt: '2026-06-10T09:00:00.000Z',
  updatedAt: '2026-06-10T09:00:00.000Z',
  isDeleted: null,
  ownerId: 'owner1',
}

const sampleTables: Record<string, unknown[]> = {
  'q:exercise': [
    {
      id: exerciseId,
      name: 'Squat',
      type: 'strength',
      bodyPart: 'legs',
      equipment: 'barbell',
      primaryPhotoId: null,
      notes: 'depth',
      ...sys,
    },
  ],
  'q:exercisePhoto': [],
  'q:workoutSession': [
    {
      id: sessionId,
      startedAt: '2026-06-10T09:00:00.000Z',
      finishedAt: '2026-06-10T10:00:00.000Z',
      date: '2026-06-10T09:00:00.000Z',
      locationName: null,
      notes: null,
      status: 'finished',
      resumedAt: '2026-06-10T09:30:00.000Z',
      pausedTotalSec: 2300,
      ...sys,
    },
  ],
  'q:workoutExercise': [
    {
      id: entryId,
      workoutSessionId: sessionId,
      exerciseId: exerciseId,
      orderIndex: 0,
      notes: null,
      ...sys,
    },
  ],
  'q:exerciseSet': [
    {
      id: setId,
      workoutExerciseId: entryId,
      orderIndex: 0,
      completedAt: '2026-06-10T09:05:00.000Z',
      weightKg: 100,
      reps: 5,
      addedWeightKg: null,
      assistanceWeightKg: null,
      durationSec: null,
      distanceMeters: null,
      elevationMeters: null,
      inclinePercent: null,
      speedKmh: null,
      resistanceLevel: null,
      rpe: 8,
      notes: null,
      setType: 'warmup',
      ...sys,
    },
  ],
}

/** Capture the text of the single Blob handed to URL.createObjectURL. */
const captureDownload = (): { read: () => Promise<string> } => {
  let blob: Blob | null = null
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b: Blob | MediaSource) => {
    blob = b as Blob
    return 'blob:mock'
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  return { read: () => (blob ? blob.text() : Promise.resolve('')) }
}

const hook = () => renderHook(() => useDataTransfer()).result

beforeEach(() => {
  upsertMock.mockClear()
  loadQueryMock.mockReset()
  loadQueryMock.mockImplementation((q: string) => sampleTables[q] ?? [])
})

afterEach(() => vi.restoreAllMocks())

describe('exportBackup', () => {
  it('downloads only encoded backup bytes and reports absent images', async () => {
    const dl = captureDownload()
    loadQueryMock.mockImplementation((q: string) =>
      q === 'q:exercisePhoto'
        ? [{ id: photoId, exerciseId, localUri: 'idb://absent' }]
        : (sampleTables[q] ?? []),
    )
    const encode = vi.fn(async () => new Blob(['encoded']))
    const summary = await hook().current.exportBackup(encode)
    expect(encode).toHaveBeenCalledOnce()
    expect(await dl.read()).toBe('encoded')
    expect(summary.missingPhotos).toBe(1)
  })
  it('produces a valid backup document with every table', async () => {
    const dl = captureDownload()
    await hook().current.exportBackup()

    const file = JSON.parse(await dl.read())
    expect(file.format).toBe(BACKUP_FORMAT)
    expect(file.version).toBe(BACKUP_VERSION)
    expect(file.tables.exercise).toHaveLength(1)
    expect(file.tables.exercise[0]).toMatchObject({ id: exerciseId, name: 'Squat' })
    expect(file.tables.exerciseSet[0]).toMatchObject({ id: setId, weightKg: 100 })
    expect(file.photos).toEqual([])
  })
})

describe('importBackup', () => {
  const backupText = () =>
    JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: '2026-06-11T00:00:00.000Z',
      tables: {
        exercise: sampleTables['q:exercise'],
        exercisePhoto: [
          {
            id: photoId,
            exerciseId: exerciseId,
            localUri: 'idb://p1',
            thumbnailUri: 'idb://p1-thumb',
            caption: null,
            ...sys,
          },
        ],
        workoutSession: sampleTables['q:workoutSession'],
        workoutExercise: sampleTables['q:workoutExercise'],
        exerciseSet: sampleTables['q:exerciseSet'],
        // v2 backups carry the plan tables; this sample simply has no routines.
        plan: [],
        planExercise: [],
        planSet: [],
        gym: [],
      },
      photos: [{ ref: 'idb://p1', mime: 'image/png', base64: btoa('imagedata') }],
    })

  it('upserts every row with its id and key columns preserved', async () => {
    const summary = await hook().current.importBackup(
      new File([backupText()], 'backup.json', { type: 'application/json' }),
    )

    expect(summary.rows).toBe(5) // 1 exercise + 1 photo + 1 session + 1 we + 1 set
    expect(summary.photos).toBe(1)
    expect(summary.missingPhotos).toBe(1)

    expect(upsertMock).toHaveBeenCalledWith(
      'exercise',
      expect.objectContaining({
        id: exerciseId,
        name: 'Squat',
        type: 'strength',
        bodyPart: 'legs',
      }),
    )
    expect(upsertMock).toHaveBeenCalledWith(
      'workoutSession',
      expect.objectContaining({
        id: sessionId,
        status: 'finished',
        resumedAt: '2026-06-10T09:30:00.000Z',
        pausedTotalSec: 2300,
        finishedAt: '2026-06-10T10:00:00.000Z',
      }),
    )
    expect(upsertMock).toHaveBeenCalledWith(
      'workoutExercise',
      expect.objectContaining({
        id: entryId,
        workoutSessionId: sessionId,
        exerciseId: exerciseId,
        orderIndex: 0,
      }),
    )
    // A pre-supersets (v2) backup omits `supersetGroup` → restored as null (standalone).
    expect(upsertMock).toHaveBeenCalledWith(
      'workoutExercise',
      expect.objectContaining({ supersetGroup: null }),
    )
    expect(upsertMock).toHaveBeenCalledWith(
      'exerciseSet',
      expect.objectContaining({
        id: setId,
        workoutExerciseId: entryId,
        weightKg: 100,
        reps: 5,
        rpe: 8,
        setType: 'warmup',
      }),
      expect.objectContaining({ onComplete: expect.any(Function) }),
    )
    expect(upsertMock).toHaveBeenCalledTimes(5)
  })

  it('merges a v2 file without removing a newer setup', async () => {
    const file = JSON.parse(backupText())
    file.version = 2
    delete file.tables.gym
    loadQueryMock.mockImplementation((q: string) =>
      q === 'q:exercise'
        ? [{ id: exerciseId, gymId: sessionId, seat: '5' }]
        : (sampleTables[q] ?? []),
    )
    await hook().current.importBackup(new File([JSON.stringify(file)], 'v2.json'))
    expect(upsertMock).toHaveBeenCalledWith(
      'exercise',
      expect.objectContaining({ gymId: sessionId, seat: '5' }),
    )
  })
  it('rejects a v3 file missing gyms before a write', async () => {
    const file = JSON.parse(backupText())
    delete file.tables.gym
    await expect(
      hook().current.prepareImport(new File([JSON.stringify(file)], 'v3.json')),
    ).rejects.toThrow(/gym/)
    expect(upsertMock).not.toHaveBeenCalled()
  })

  it('rejects oversized files before reading them', async () => {
    const file = new File([], 'large.json')
    Object.defineProperty(file, 'size', { value: MAX_BACKUP_BYTES + 1 })
    const read = vi.spyOn(file, 'text')
    await expect(hook().current.prepareImport(file)).rejects.toThrow(/128 MiB/)
    expect(read).not.toHaveBeenCalled()
  })

  it('previews new and matched rows without writing anything', async () => {
    const { summary } = await hook().current.prepareImport(new File([backupText()], 'backup.json'))
    expect(summary).toMatchObject({ matchingRows: 4, newRows: 1, skippedRows: 0, missingPhotos: 1 })
    expect(upsertMock).not.toHaveBeenCalled()
  })

  it('does not report a rejected database write as restored', async () => {
    upsertMock.mockReturnValueOnce({ ok: false })
    await expect(
      hook().current.importBackup(new File([backupText()], 'backup.json')),
    ).rejects.toThrow(/rejected/)
    expect(upsertMock).toHaveBeenCalledTimes(1)
  })

  it('waits for the worker and rejects an unconfirmed transaction', async () => {
    vi.useFakeTimers()
    try {
      const { apply } = await hook().current.prepareImport(
        new File([JSON.stringify({ ...JSON.parse(backupText()), photos: [] })], 'backup.json'),
      )
      for (let i = 0; i < 5; i++) upsertMock.mockReturnValueOnce({ ok: true })
      const rejected = expect(apply()).rejects.toThrow(/confirm/)
      await vi.advanceTimersByTimeAsync(60001)
      await rejected
    } finally {
      vi.useRealTimers()
    }
  })

  it('validates every row before writing any row or photo', async () => {
    const file = JSON.parse(backupText().replace(/idb:\/\/p1/g, 'idb://preflight'))
    file.tables.exerciseSet[0].reps = -1
    await expect(
      hook().current.importBackup(new File([JSON.stringify(file)], 'invalid.json')),
    ).rejects.toThrow(/reps/)
    expect(upsertMock).not.toHaveBeenCalled()
    expect(await readPhotoBlob('idb://preflight')).toBeNull()
  })

  it('does not persist early photos when a later one is malformed', async () => {
    const file = JSON.parse(backupText().replace(/idb:\/\/p1/g, 'idb://batch'))
    file.photos.push({ ref: 'idb://batch-thumb', mime: 'image/png', base64: 'not base64' })
    await expect(
      hook().current.importBackup(new File([JSON.stringify(file)], 'invalid.json')),
    ).rejects.toThrow(/photo/)
    expect(upsertMock).not.toHaveBeenCalled()
    expect(await readPhotoBlob('idb://batch')).toBeNull()
  })

  it('restores photo binaries to IndexedDB', async () => {
    await hook().current.importBackup(new File([backupText()], 'backup.json'))
    expect(await readPhotoBlob('idb://p1')).not.toBeNull()
  })

  it('rejects an invalid file with a user-facing message', async () => {
    await expect(hook().current.importBackup(new File(['not json {'], 'x.json'))).rejects.toThrow(
      /JSON/,
    )
    expect(upsertMock).not.toHaveBeenCalled()
  })
})

describe('round-trip', () => {
  it('archives referenced deleted exercises on a fresh restore and omits unrelated tombstones', async () => {
    const dl = captureDownload()
    loadQueryMock.mockImplementation((q: string) =>
      q === 'q:exercise'
        ? [
            { id: exerciseId, name: 'Squat', type: 'strength', isDeleted: 1 },
            { id: 'F'.repeat(21) + 'A', name: 'Deadlift', type: 'strength', isDeleted: 1 },
          ]
        : (sampleTables[q] ?? []),
    )
    const result = hook()
    await result.current.exportBackup()
    const exported = await dl.read()
    expect(JSON.parse(exported).tables.exercise).toHaveLength(1)
    loadQueryMock.mockImplementation(() => [])
    await result.current.importBackup(new File([exported], 'fresh.json'))
    expect(upsertMock).toHaveBeenCalledWith(
      'exercise',
      expect.objectContaining({ id: exerciseId, isDeleted: 1 }),
    )
  })

  it('keeps existing active definitions when importing older archived versions', async () => {
    const dl = captureDownload()
    const result = hook()
    await result.current.exportBackup()
    const data = JSON.parse(await dl.read())
    data.tables.exercise[0].isDeleted = 1
    const summary = await result.current.importBackup(
      new File([JSON.stringify(data)], 'merge.json'),
    )
    expect(summary.skippedRows).toBe(1)
    expect(upsertMock).not.toHaveBeenCalledWith('exercise', expect.anything())
  })

  it('export then import upserts the original rows', async () => {
    const dl = captureDownload()
    const result = hook()
    await result.current.exportBackup()
    const exported = await dl.read()

    upsertMock.mockClear()
    await result.current.importBackup(new File([exported], 'rt.json'))

    expect(upsertMock).toHaveBeenCalledWith(
      'exercise',
      expect.objectContaining({ id: exerciseId, name: 'Squat', notes: 'depth' }),
    )
    expect(upsertMock).toHaveBeenCalledTimes(4) // no photo rows in the sample
  })
})

describe('exportCsv', () => {
  it('writes a history CSV with a header and the completed set', async () => {
    const dl = captureDownload()
    await hook().current.exportCsv()

    const csv = await dl.read()
    const lines = csv.split('\r\n')
    expect(lines[0]).toContain('date,exercise,type,body_part,set,weight_kg,reps')
    expect(lines[1]).toBe('2026-06-10,Squat,strength,legs,1,100,5,,,,,,8,')
  })
})
