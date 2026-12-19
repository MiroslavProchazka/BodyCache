import { describe, it, expect } from 'vitest'
import { Schema } from '@/evolu/schema'
import { TABLE_NAMES, type BackupTables } from './backup'
import { prepareTables, preparePhotos } from './backupValidation'

const id = (n: number) => String(n).padStart(21, 'A') + 'A'
const date = '2026-01-01T22:30:00.000Z'

const tables: BackupTables = {
  gym: [{ id: id(9), name: 'Downtown' }],
  exercise: [
    {
      id: id(1),
      gymId: id(9),
      seat: '2',
      supports: '3',
      rangeOfMotion: 'A',
      type: 'strength',
      name: 'Bench',
      primaryPhotoId: id(2),
      ownerId: 'ignored',
    },
  ],
  exercisePhoto: [{ id: id(2), exerciseId: id(1), localUri: 'idb://a' }],
  workoutSession: [{ id: id(3), date, startedAt: date, status: 'paused', pausedTotalSec: 42 }],
  workoutExercise: [
    { id: id(4), workoutSessionId: id(3), exerciseId: id(1), orderIndex: 0, supersetGroup: 'a' },
  ],
  exerciseSet: [
    { id: id(5), workoutExerciseId: id(4), orderIndex: 0, setType: 'drop', weightKg: 75, reps: 8 },
  ],
  plan: [{ id: id(6), name: 'Upper', status: 'archived', icon: '⭐' }],
  planExercise: [
    { id: id(7), planId: id(6), exerciseId: id(1), orderIndex: 0, supersetGroup: 'b' },
  ],
  planSet: [{ id: id(8), planExerciseId: id(7), orderIndex: 0, setType: 'warmup' }],
}

describe('backup row validation', () => {
  it('preserves all schema columns across two restores and strips owner metadata', () => {
    const checked = prepareTables(tables)
    for (const table of TABLE_NAMES) {
      expect(Object.keys(checked[table][0])).toEqual(Object.keys(Schema[table]))
      for (const field of Object.keys(Schema[table])) {
        expect(checked[table][0][field]).toBe(tables[table][0][field] ?? null)
      }
    }
    expect(prepareTables(checked)).toEqual(checked)
  })

  it('prunes orphaned branches left by legacy deletes', () => {
    const checked = prepareTables({ ...tables, plan: [], workoutSession: [] })
    for (const table of ['workoutExercise', 'exerciseSet', 'planExercise', 'planSet'] as const) {
      expect(checked[table]).toEqual([])
    }
  })

  it('rejects dangling exercise references in a live workout or plan', () => {
    expect(() => prepareTables({ ...tables, exercise: [] })).toThrow(/exercise missing/)
  })

  it('rejects references to missing gyms', () => {
    expect(() => prepareTables({ ...tables, gym: [] })).toThrow(/missing gym/)
  })
  it('rejects duplicate IDs, wrong primary photos, and invalid ID encodings', () => {
    expect(() => prepareTables({ ...tables, plan: [...tables.plan, ...tables.plan] })).toThrow(
      /Duplicate/,
    )
    expect(() => prepareTables({ ...tables, exercisePhoto: [] })).toThrow(/primary photo/)
    expect(() =>
      prepareTables({ ...tables, exercise: [{ ...tables.exercise[0], id: 'invalid' }] }),
    ).toThrow(/Invalid id/)
  })

  it.each([
    { weightKg: Infinity },
    { reps: 0.1 },
    { setType: 'unknown' },
    { completedAt: '2026-04-31T12:00:00.000Z' },
  ])('rejects invalid set data %o', (fields) => {
    expect(() =>
      prepareTables({ ...tables, exerciseSet: [{ ...tables.exerciseSet[0], ...fields }] }),
    ).toThrow(/Invalid/)
  })
})

describe('backup photo validation', () => {
  const row = { ref: 'idb://a', base64: 'AAAA', mime: 'image/jpeg' }
  const { exercisePhoto } = tables
  it('rejects unknown binaries, repeated photos and invalid media types', () => {
    expect(() => preparePhotos([row], [], [])).toThrow(/unrelated/)
    expect(() => preparePhotos([row, row], exercisePhoto, exercisePhoto)).toThrow(/Duplicate/)
    expect(() =>
      preparePhotos([{ ...row, mime: 'text/html' }], exercisePhoto, exercisePhoto),
    ).toThrow(/Invalid photo/)
  })
  it('does not stage photos for deleted exercises', () => {
    expect(preparePhotos([row], exercisePhoto, []).blobs.size).toBe(0)
  })
})
