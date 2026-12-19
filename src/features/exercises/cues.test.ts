import { describe, expect, it } from 'vitest'
import { exerciseGuidance, stepsFromNotes, GENERIC_CUES } from './cues'

describe('stepsFromNotes', () => {
  it('splits an instruction blob into one step per sentence', () => {
    const steps = stepsFromNotes(
      'Adjust the machine to your desired weight. Place your hands on the bars. Pull your body up!',
    )
    expect(steps).toEqual([
      'Adjust the machine to your desired weight.',
      'Place your hands on the bars.',
      'Pull your body up!',
    ])
  })

  it('returns an empty array for blank input', () => {
    expect(stepsFromNotes('')).toEqual([])
    expect(stepsFromNotes('   ')).toEqual([])
  })

  it('only breaks on punctuation followed by whitespace, so decimals stay intact', () => {
    expect(stepsFromNotes('Load 2.5kg plates. Then press.')).toEqual([
      'Load 2.5kg plates.',
      'Then press.',
    ])
  })
})

describe('exerciseGuidance', () => {
  const entry = {
    name: 'Assisted Pull-up',
    type: 'strength',
    bodyPart: 'back',
    equipment: 'machine',
    cues: 'Grip the parallel bars. Pull up.',
  } as const
  it('keeps personal notes separate from catalog cues', () => {
    const result = exerciseGuidance({ name: '  assisted   pull-up', notes: 'Seat 4' }, [entry])
    expect(result.steps).toEqual(['Grip the parallel bars.', 'Pull up.'])
    expect(result.personalNotes).toBe('Seat 4')
  })
  it('recognizes exact legacy cues but retains edited text', () => {
    expect(
      exerciseGuidance({ name: entry.name, notes: entry.cues }, [entry]).personalNotes,
    ).toBeNull()
    const edited = entry.cues + ' Seat 4'
    expect(exerciseGuidance({ name: entry.name, notes: edited }, [entry]).personalNotes).toBe(
      edited,
    )
  })
  it('retains the curated and generic fallbacks when offline', () => {
    expect(exerciseGuidance({ name: '  Barbell  Bench Press ' }, null).steps[0]).toMatch(
      /lie flat/i,
    )
    expect(exerciseGuidance({ name: 'My machine', notes: 'Pin 4' }, null)).toEqual({
      steps: GENERIC_CUES,
      personalNotes: 'Pin 4',
    })
    expect(exerciseGuidance({ name: 'constructor' }, []).steps).toBe(GENERIC_CUES)
  })
})
