import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyState } from './types'
import { previewImport } from './migrate'
import { checkState } from './vault'

const startedAt = '2026-12-19T13:00:00.000Z'
const finishedAt = '2026-12-19T13:12:00.000Z'
function example() {
  const block = { workoutSessionId: 'one', orderIndex: 0 }
  const set = {
    workoutExerciseId: 'a',
    orderIndex: 0,
    reps: 9,
    weightKg: 75,
    completedAt: finishedAt,
  }
  const session = { startedAt, finishedAt, status: 'finished', pausedTotalSec: 600 }
  return {
    format: 'bodycache-backup',
    version: 3,
    exportedAt: finishedAt,
    tables: {
      gym: [],
      plan: [],
      planSet: [],
      planExercise: [],
      exercisePhoto: [],
      exercise: [
        { id: 'x', name: 'Leg Press', type: 'strength', notes: 'private' },
        { id: 'y', name: 'Chin Up', type: 'bodyweight' },
        { id: 'z', name: 'Run', type: 'distance' },
      ],
      workoutSession: [
        { ...session, id: 'one' },
        { ...session, id: 'two', status: 'active' },
      ],
      workoutExercise: [
        { ...block, id: 'b', exerciseId: 'y', orderIndex: 1 },
        { ...block, id: 'a', exerciseId: 'x' },
        { ...block, id: 'c', exerciseId: 'z', orderIndex: 2 },
      ],
      exerciseSet: [
        { ...set, id: '1', orderIndex: 1 },
        { ...set, id: '2', reps: 12 },
        { ...set, id: '3', completedAt: null },
        { ...set, id: '4', workoutExerciseId: 'b', weightKg: null, addedWeightKg: 10 },
        { ...set, id: '5', workoutExerciseId: 'b', assistanceWeightKg: 5 },
        { ...set, id: '6', workoutExerciseId: 'c' },
      ],
    },
    photos: [{ ref: 'private' }],
  }
}

test('migrates completed sets in exercise order without retaining source documents', () => {
  const state = {
    ...emptyState(),
    custom: ['Existing'],
    active: { start: Date.parse(finishedAt), moves: [], pausedMs: 0, index: 0 },
  }
  const file = JSON.stringify(example())
  const { next, added, skipped } = previewImport(state, file)
  assert.equal(added, 1)
  assert.equal(skipped, 1)
  assert.equal(next.active, state.active)
  assert.equal(state.history.length, 0)
  assert.deepEqual(next.custom, ['Existing'])
  assert.deepEqual(
    next.history[0].moves.map((m) => [m.name, m.sets.map((s) => [s.kg, s.reps])]),
    [
      [
        'Leg Press',
        [
          [75, 12],
          [75, 9],
        ],
      ],
      ['Chin Up', [[10, 9]]],
    ],
  )
  assert.equal(next.history[0].pausedMs, 120000)
  assert.ok(!JSON.stringify(next).includes('private'))
  checkState(next)
  assert.equal(previewImport(next, file).next, next)
})

test('never overwrites same-start history or an active session', () => {
  const file = example()
  const state = {
    ...emptyState(),
    active: { start: Date.parse(startedAt), moves: [], pausedMs: 0, index: 0 },
  }
  assert.equal(previewImport(state, JSON.stringify(file)).added, 0)
  file.tables.workoutSession.push({ ...file.tables.workoutSession[0], id: 'three' })
  file.tables.workoutExercise.push({
    id: 'extra',
    exerciseId: 'x',
    workoutSessionId: 'three',
    orderIndex: 0,
  })
  file.tables.exerciseSet.push({
    ...file.tables.exerciseSet[0],
    id: 'extra-set',
    workoutExerciseId: 'extra',
  })
  assert.equal(previewImport(emptyState(), JSON.stringify(file)).added, 1)
})

test('invalid data cannot replace a local log', () => {
  const file = example()
  const parse = () => previewImport(emptyState(), JSON.stringify(file))
  assert.throws(() => previewImport(emptyState(), 'age-encryption.org/v1'))
  file.version = 4
  assert.throws(parse)
  file.version = 3
  file.tables.workoutSession[0].startedAt = '2026-02-31T13:00:00.000Z'
  assert.equal(parse().added, 0)
  file.tables.workoutSession[0].startedAt = startedAt
  for (const s of file.tables.exerciseSet) s.reps = -1
  assert.equal(parse().added, 0)
  file.tables.exerciseSet.push(file.tables.exerciseSet[0])
  assert.throws(parse)
})

test('retains partial drafts and rejects malformed native records', () => {
  const active = {
    start: Date.parse(startedAt),
    pausedMs: 0,
    index: 0,
    moves: [{ name: 'Press', sets: [], draft: { kg: '37,', reps: '' } }],
  }
  const state = { ...emptyState(), active }
  checkState(JSON.parse(JSON.stringify(state)))
  assert.throws(() => checkState({ ...state, active: { ...active, index: 1 } }))
  assert.throws(() => checkState({ ...state, history: [active] }))
  assert.throws(() => checkState({ ...state, restSeconds: NaN }))
})
