import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyState, type Workout } from './types'
import {
  asDraft,
  changeMove,
  clock,
  completeSet,
  finishWorkout,
  parseDraft,
  previousSets,
  selectExercise,
  togglePause,
  undoSet,
} from './trainingModel'

const initial: Workout = { start: 1000, pausedMs: 0, index: 0, moves: [] }
const first = selectExercise({ ...emptyState(), active: initial }, 'Leg Press')
const draft = { kg: '72,5', reps: '12' }

test('group exercises by normalized name, retain drafts when switching', () => {
  const edited = changeMove(first.active!, { ...first.active!.moves[0], draft })
  const next = selectExercise({ ...first, active: edited }, '  Cable    Fly  ')
  const back = selectExercise(next, ' LEG PRESS ')
  assert.deepEqual(next.custom, ['Cable Fly'])
  assert.equal(back.active!.index, 0)
  assert.deepEqual(back.active!.moves[0].draft, draft)
  assert.equal(back.active!.moves.length, 2)
  assert.equal(selectExercise(back, 'cable fly').active!.index, 1)
  assert.equal(selectExercise(back, ' '), back)
  assert.equal(selectExercise(back, 'a'.repeat(81)), back)
})

test('decimal loads, bodyweight and bounded whole reps', () => {
  assert.deepEqual(parseDraft(draft), { kg: 72.5, reps: 12 })
  assert.deepEqual(parseDraft({ kg: '0', reps: '5' }), { kg: 0, reps: 5 })
  assert.deepEqual(parseDraft({ kg: '.125', reps: '999' }), { kg: 0.125, reps: 999 })
  for (const kg of ['', '2.1,', '-1', '1e3', '1.1111', '2000.1'])
    assert.equal(parseDraft({ ...draft, kg }), null)
  for (const reps of ['0', '-1', '5.2', '1000', ''])
    assert.equal(parseDraft({ ...draft, reps }), null)
})

test('recorded sets own absolute rest deadlines and undo yields an editable draft', () => {
  const w = first.active!
  const done = completeSet(w, draft, 90, 6000)
  assert.equal(done.restUntil, 96000)
  assert.deepEqual(done.moves[0].sets, [{ kg: 72.5, reps: 12, at: 6000 }])
  assert.equal(w.moves[0].sets.length, 0)
  const undo = undoSet(done)
  assert.equal(undo.restUntil, undefined)
  assert.equal(undo.moves[0].sets.length, 0)
  assert.deepEqual(undo.moves[0].draft, { kg: '72.5', reps: '12' })
  assert.equal(completeSet(w, draft, 0, 6000).restUntil, undefined)
  const switched = selectExercise({ ...first, active: done }, 'Bench Press')
  const other = completeSet(switched.active!, draft, 30, 12000)
  assert.equal(undoSet({ ...other, index: 0 }).restUntil, 42000)
})

test('pause freezes logging and finish excludes pause time, empty exercises and drafts', () => {
  assert.equal(finishWorkout(first, 2000), first)
  const logged = completeSet(first.active!, draft, 90, 5000)
  const paused = togglePause(logged, 7000)
  assert.equal(paused.restUntil, undefined)
  assert.equal(completeSet(paused, draft, 90, 8000), paused)
  assert.equal(undoSet(paused), paused)
  const resumed = togglePause(paused, 17000)
  const extra = selectExercise({ ...first, active: resumed }, 'Deadlift')
  const partial = changeMove(extra.active!, { name: 'Deadlift', sets: [], draft })
  const result = finishWorkout({ ...extra, active: togglePause(partial, 23000) }, 26000)
  assert.equal(result.active, undefined)
  assert.equal(result.history[0].pausedMs, 13000)
  assert.deepEqual(result.history[0].moves, logged.moves)
  assert.deepEqual(asDraft(previousSets(result.history, 'leg press')[0]), {
    kg: '72.5',
    reps: '12',
  })
  assert.deepEqual(previousSets(result.history, 'deadlift'), [])
  assert.equal(clock(3661), '1:01:01')
  assert.equal(clock(-1), '00:00')
})
