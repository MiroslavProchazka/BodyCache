import type { ExerciseType } from '@/evolu/schema'
import type { HistorySet } from '@/shared/utils/exerciseStats'
import { fromDisplayWeight, toDisplayWeight, type Unit } from '@/shared/utils/units'
import type { DraftRow } from './logDraft'

export interface ProgressionRule {
  type: 'strength' | 'bodyweight'
  minReps: number
  maxReps: number
  step: number
  unit: Unit
}

const key = (id: string) => 'bodycache:progression:v1:' + id
export const isValidRule = (rule: ProgressionRule) =>
  (rule.type === 'strength' || rule.type === 'bodyweight') &&
  (rule.unit === 'lb' || rule.unit === 'kg') &&
  Number.isSafeInteger(rule.minReps) &&
  rule.minReps > 0 &&
  Number.isSafeInteger(rule.maxReps) &&
  rule.maxReps >= rule.minReps &&
  Number.isFinite(rule.step) &&
  rule.step > 0 &&
  Number.isSafeInteger(rule.step * (rule.unit === 'lb' ? 1 : 10))

export function readRule(id: string, type: ExerciseType): ProgressionRule | null {
  try {
    const rule = JSON.parse(window.localStorage.getItem(key(id)) ?? 'null')
    return rule && rule.type === type && isValidRule(rule) ? rule : null
  } catch {
    return null
  }
}

export function storeRule(id: string, rule: ProgressionRule | null) {
  try {
    if (rule === null) window.localStorage.removeItem(key(id))
    else if (isValidRule(rule)) window.localStorage.setItem(key(id), JSON.stringify(rule))
    else return false
    return true
  } catch {
    return false
  }
}

/** Apply exactly once to the next empty slot based on the same slot last
 * workout. Never chain increments within today's workout or use warmups,
 * failure/drop sets, assisted sets or missing measurements as a baseline. */
export function progressSeed(
  seed: DraftRow[],
  previous: readonly HistorySet[],
  rule: ProgressionRule | null,
): DraftRow[] {
  const index = seed.length - 1
  const row = seed[index]
  const last = previous[index]
  if (
    !rule ||
    !isValidRule(rule) ||
    !row ||
    row.id ||
    row.planned ||
    row.setType ||
    !last ||
    last.setType ||
    !last.reps ||
    last.reps < 1 ||
    !Number.isSafeInteger(last.reps) ||
    last.assistanceWeightKg
  )
    return seed
  const key = rule.type === 'strength' ? 'weightKg' : 'addedWeightKg'
  const kg = last[key] ?? (rule.type === 'bodyweight' ? 0 : null)
  if (kg === null || !Number.isFinite(kg) || kg < 0) return seed
  const fields = { ...row.fields, reps: last.reps + 1 }
  if (last.reps >= rule.maxReps) {
    fields.reps = rule.minReps
    const weight = toDisplayWeight(kg, rule.unit) + rule.step
    if (!Number.isSafeInteger(Math.round(weight * 10))) return seed
    fields[key] = Math.round(fromDisplayWeight(weight, rule.unit) * 10) / 10
  }
  return [...seed.slice(0, index), { ...row, fields }]
}
