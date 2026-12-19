import { describe, expect, it } from 'vitest'
import { muscleWorkload } from './muscleWorkload'

const press = { exerciseId: 'press', exerciseName: 'Press', bodyPart: 'chest', setType: null }
const curl = { ...press, exerciseId: 'curl', exerciseName: 'Leg curl', bodyPart: 'legs' }
describe('progress muscle workload', () => {
  it('weights working sets and secondary muscles, without saturating long periods', () => {
    const results = muscleWorkload([
      ...Array(100).fill(press),
      ...Array(20).fill(curl),
      { ...press, setType: 'warmup' },
      { ...press, exerciseId: 'bike', bodyPart: 'cardio' },
    ])
    expect(results.count).toBe(121)
    expect(results.mapped).toBe(120)
    expect(results.ranking[0]).toMatchObject({ muscle: 'chest', direct: 100, points: 100 })
    expect(results.ranking).toContainEqual(
      expect.objectContaining({ muscle: 'triceps', direct: 0, points: 40 }),
    )
    expect(results.levels.chest).toBe(1)
    expect(results.levels.hamstrings).toBeLessThan(1)
    expect(results.levels.hamstrings).toBeGreaterThan(0)
  })
  it('keeps unassigned exercises distinct from warm-ups', () => {
    expect(
      muscleWorkload([
        { ...press, setType: 'warmup' },
        { ...curl, bodyPart: 'other' },
      ]),
    ).toEqual({ count: 1, mapped: 0, levels: {}, ranking: [] })
  })
})
