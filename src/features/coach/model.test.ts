import { describe, it, expect } from 'vitest'
import { dayKey } from '@/shared/utils/dates'
import type { ExerciseId, GymId } from '@/evolu/schema'
import { empty, offset } from './data'
import { adjustment, recommend, weekReport, type Visit } from './model'

const now = new Date(2026, 1, 18, 12)
const date = (n: number) => dayKey(offset(now, n))
const make = (n: number, opts: Partial<Visit> = {}): Visit => ({
  id: 's' + n,
  exerciseId: 'press',
  exerciseName: 'Press',
  exerciseType: 'strength',
  exerciseOrder: 0,
  bodyPart: 'chest',
  sessionStartedAt: offset(now, n).toISOString(),
  sessionId: 'session' + n,
  setType: null,
  reps: 10,
  weightKg: 20,
  addedWeightKg: null,
  assistanceWeightKg: null,
  durationSec: null,
  distanceMeters: null,
  elevationMeters: null,
  rpe: 7,
  position: 0,
  ...opts,
})
const press = {
  id: 'press' as ExerciseId,
  bodyPart: 'chest',
  name: 'Press',
  type: 'strength',
  gymId: 'home' as GymId,
}
const rule = () => ({
  type: 'strength' as const,
  minReps: 8,
  maxReps: 10,
  step: 2.5,
  unit: 'kg' as const,
})
const suggest = (sets: Visit[], light = false) =>
  recommend([press], sets, empty(), now, light, '', 'kg', rule).choices[0]
describe('local coaching', () => {
  it('does not invent new weights or mark sets completed', () => {
    expect(suggest([]).sets).toEqual([])
    expect(suggest([make(-3)]).sets).toEqual([
      { weightKg: 20, reps: 10, orderIndex: 0, completedAt: null },
    ])
    expect(suggest([make(-3), make(-6)]).sets[0]).toMatchObject({
      reps: 8,
      weightKg: 22.5,
      completedAt: null,
    })
  })
  it('requires repeated comparable work, regular effort and the standard option', () => {
    for (const old of [
      { rpe: 10 },
      { reps: 12 },
      { reps: 8 },
      { weightKg: 40 },
      { setType: 'drop' },
      { setType: 'warmup' },
      { assistanceWeightKg: 1 },
    ])
      expect(suggest([make(-3), make(-6, old)]).increased).toBe(false)
    expect(suggest([make(-3), make(-6)], true).increased).toBe(false)
    expect(suggest([make(-3, { reps: 9 }), make(-6, { reps: 9 })]).sets[0].reps).toBe(10)
  })
  it('compares with earlier readings only and needs three values', () => {
    const history = {
      [date(-1)]: { readiness: 80, sleep: 450 },
      [date(-2)]: { readiness: 83, sleep: 460 },
      [date(0)]: { readiness: 65, sleep: 380 },
    }
    expect(adjustment(history, now)).toEqual([])
    expect(adjustment({ ...history, [date(-3)]: { readiness: 83, sleep: 450 } }, now)).toEqual([
      'Sleep',
      'Readiness',
    ])
    expect(adjustment({ ...history, [date(-31)]: { readiness: 100, sleep: 455 } }, now)).toEqual([])
  })
  it('counts completed local days, excludes warmups, separates Monday from Sunday', () => {
    const w = weekReport(
      [make(-2), make(-2), make(-1, { setType: 'warmup' }), make(-3), make(1)],
      now,
    )
    expect(w.current).toMatchObject({ activeDays: 1, sets: 2, volume: 400 })
    expect(w.previous).toMatchObject({ activeDays: 1, sets: 1 })
  })
  it('learns from similar days and respects gym, focus and time', () => {
    const row = { ...press, id: 'row' as ExerciseId, bodyPart: 'back', gymId: null }
    const exercises = [row, press]
    const sets = [make(-7), make(-6, { exerciseId: 'row', bodyPart: 'back' })]
    const pick = (gym: string, part = '') =>
      recommend(
        exercises,
        sets,
        { ...empty(), gym, minutes: 15 },
        now,
        false,
        part,
        'kg',
        rule,
      ).choices.map((c) => c.exercise.id)
    expect(pick('')).toEqual(['press'])
    expect(pick('away')).toEqual(['row'])
    expect(pick('home', 'back')).toEqual(['row'])
    expect(pick('away', 'chest')).toEqual([])
  })
})
