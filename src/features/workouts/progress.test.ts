import { describe, expect, it } from 'vitest'
import {
  activity,
  comparison,
  formatMetric,
  inPeriod,
  performanceHistory,
  primaryMetric,
  type ProgressSet,
} from './progress'
import { sessionPersonalRecords } from './sessionPrs'

const makeSet = (
  sessionId: string,
  day: number,
  weightKg: number | null,
  fields: Partial<ProgressSet> = {},
): ProgressSet => ({
  id: sessionId + '-1',
  exerciseId: 'press',
  exerciseName: 'Press',
  exerciseType: 'strength',
  exerciseOrder: 0,
  bodyPart: 'chest',
  sessionId,
  sessionStartedAt: new Date(2026, 1, day, 10).toISOString(),
  weightKg,
  reps: 5,
  addedWeightKg: null,
  assistanceWeightKg: null,
  setType: null,
  durationSec: null,
  distanceMeters: null,
  elevationMeters: null,
  ...fields,
})

describe('Progress', () => {
  it('distinguishes a new record from a gain over the previous session, even in unordered history', () => {
    const sets = [
      makeSet('c', 3, 55),
      makeSet('b', 2, 45),
      makeSet('a', 1, 50),
      makeSet('d', 4, 60),
      makeSet('b', 2, 80, { setType: 'warmup' }),
      makeSet('e', 5, 52),
      makeSet('f', 6, 58),
      makeSet('f', 6, 30, { exerciseOrder: 3 }),
    ]
    const history = performanceHistory(sets)
    const result = (id: string) => history.get(id)!.get('press')!
    expect(comparison(result('a'), 'kg')).toBe('First performance')
    expect(comparison(result('c'), 'kg')).toContain('+10 kg')
    expect(result('c').record).toBe(true)
    expect(result('f').record).toBe(false)
    expect(comparison(result('f'), 'kg')).toContain('+6 kg')
    expect(result('f').sets).toHaveLength(2)
    for (const id of history.keys())
      expect(result(id).record).toBe(sessionPersonalRecords(id, sets).length > 0)
  })

  it('never counts simultaneous starts as prior records or warmups as baselines', () => {
    const history = performanceHistory([
      makeSet('a', 1, 40, { setType: 'warmup' }),
      makeSet('b', 2, 50),
      makeSet('c', 2, 60),
    ])
    for (const result of history.values()) expect(result.get('press')?.record).toBe(false)
  })

  it('counts unique active dates and preserves reps, time and distance separately', () => {
    const sets = [
      makeSet('a', 1, null, { exerciseType: 'bodyweight', reps: 16 }),
      makeSet('b', 1, null, { exerciseType: 'timed', reps: null, durationSec: 45 }),
      makeSet('c', 2, null, {
        exerciseType: 'distance',
        reps: null,
        durationSec: 240,
        distanceMeters: 1500,
      }),
    ]
    expect(activity(sets)).toEqual({
      activeDays: 2,
      sets: 3,
      volume: 0,
      meters: 1500,
      seconds: 285,
      reps: 16,
    })
    expect(sets.map((s) => primaryMetric(activity([s])))).toEqual(['reps', 'seconds', 'meters'])
    expect(formatMetric('meters', 1500, 'lb')).toBe('1.5 km')
    expect(formatMetric('seconds', 285, 'kg')).toBe('4:45')
  })

  it('includes the full first and last local day of the selected period across daylight saving', () => {
    const now = new Date(2026, 2, 30, 7)
    const match = (d: Date) => inPeriod(d.toISOString(), 7, now)
    expect(match(new Date(2026, 2, 23, 23, 59))).toBe(false)
    expect(match(new Date(2026, 2, 24, 0))).toBe(true)
    expect(match(new Date(2026, 2, 30, 23, 59))).toBe(true)
    expect(match(new Date(2026, 2, 31, 0))).toBe(false)
    expect(inPeriod(null, 0, now)).toBe(true)
  })
})
