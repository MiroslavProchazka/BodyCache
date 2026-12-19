import { describe, it, expect } from 'vitest'
import type { ExerciseRow } from '@/evolu/rows'
import { legacyExercises } from '../exercises/legacyExercises'
import { machineLabel, machinePatch, machineValues } from './machine'

describe('machine setup', () => {
  it('trims settings and clears removed fields', () => {
    expect(machinePatch({ ...machineValues(), seat: ' 4 ', supports: ' ' })).toEqual({
      seat: '4',
      gymId: null,
      rangeOfMotion: null,
      supports: null,
    })
  })
  it('keeps setups out of no-photo cleanup even if a gym is not synced yet', () => {
    const exercise = { gymId: 'id', seat: '3' } as unknown as ExerciseRow
    expect(machineLabel(exercise, [])).toBe('Gym unavailable · Seat 3')
    expect(machineLabel(exercise, [{ id: 'id', name: 'Test gym' }])).toBe('Test gym · Seat 3')
    expect(
      legacyExercises([exercise, { ...exercise, gymId: null }, { ...exercise, seat: null }]),
    ).toEqual([])
  })
})
