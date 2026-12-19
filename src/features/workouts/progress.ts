import type { ExerciseType } from '@/evolu/schema'
import { dayKey } from '@/shared/utils/dates'
import { bestSet, compareSets, workingSets } from '@/shared/utils/exerciseStats'
import {
  formatDistance,
  formatDuration,
  formatSetSummary,
  formatWeight,
  formatVolume,
  type Unit,
} from '@/shared/utils/units'
import { totalVolumeKg } from '@/shared/utils/workoutStats'
import type { PrSetInput } from './sessionPrs'

export interface ProgressSet extends PrSetInput {
  readonly id: string
  readonly bodyPart: string | null
  readonly exerciseOrder: number | null
}

export interface ExerciseResult {
  id: string
  name: string
  type: ExerciseType
  sets: ProgressSet[]
  best: ProgressSet | null
  previous: ProgressSet | null
  record: boolean
}

/** One exercise per session even when the workout contains multiple blocks.
 * Compare against earlier starts only, before applying any date filter.
 * A new best is counted once per exercise, following the weighted PR rule. */
export function performanceHistory(sets: readonly ProgressSet[]) {
  const sessions = new Map<string, Map<string, ExerciseResult>>()
  for (const set of sets) {
    if (!set.sessionId || !set.exerciseId) continue
    let exercises = sessions.get(set.sessionId)
    if (!exercises) {
      exercises = new Map()
      sessions.set(set.sessionId, exercises)
    }
    let item = exercises.get(set.exerciseId)
    if (!item) {
      item = {
        id: set.exerciseId,
        name: set.exerciseName || 'Exercise',
        type: (set.exerciseType ?? 'strength') as ExerciseType,
        sets: [],
        best: null,
        previous: null,
        record: false,
      }
      exercises.set(item.id, item)
    }
    item.sets.push(set)
  }

  const timeline = []
  for (const exercises of sessions.values()) {
    for (const item of exercises.values()) {
      item.best = bestSet(workingSets(item.sets), item.type)
      const time = Date.parse(item.best?.sessionStartedAt ?? '')
      if (item.best && Number.isFinite(time)) timeline.push({ item, best: item.best, time })
    }
  }
  timeline.sort((a, b) => a.time - b.time)
  const records = new Map<string, ProgressSet>()
  const latest = new Map<string, ProgressSet>()
  for (let start = 0; start < timeline.length; ) {
    let end = start
    // Resolve every result at the same timestamp against the same baselines.
    while (end < timeline.length && timeline[end].time === timeline[start].time) {
      const { item, best } = timeline[end++]
      const prior = records.get(item.id)
      item.previous = latest.get(item.id) ?? null
      item.record = !!prior && (best.weightKg ?? 0) > 0 && compareSets(best, prior, item.type) > 0
    }
    for (let i = start; i < end; i++) {
      const { item, best } = timeline[i]
      const prior = records.get(item.id)
      if (!prior || compareSets(best, prior, item.type) > 0) records.set(item.id, best)
      latest.set(item.id, best)
    }
    start = end
  }
  return sessions
}

/** Rolling calendar days in local time, including today. 0 means all time. */
export function inPeriod(iso: string | null, days: number, now: Date) {
  if (!days) return true
  const date = Date.parse(iso ?? '')
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return date >= start.getTime() && date < end.getTime()
}

export function activity(sets: readonly ProgressSet[]) {
  let reps = 0
  let seconds = 0
  let meters = 0
  const days = new Set<string>()
  for (const set of sets) {
    if (set.sessionStartedAt) days.add(dayKey(set.sessionStartedAt))
    if (!set.weightKg || set.exerciseType === 'bodyweight') reps += set.reps ?? 0
    seconds += set.durationSec ?? 0
    meters += set.distanceMeters ?? 0
  }
  return {
    volume: totalVolumeKg(sets),
    meters,
    seconds,
    reps,
    sets: sets.length,
    activeDays: days.size,
  }
}

export type Activity = ReturnType<typeof activity>
export const metrics = ['volume', 'meters', 'seconds', 'reps', 'sets'] as const
export type Metric = (typeof metrics)[number]
export const metricLabels: Record<Metric, string> = {
  volume: 'Volume lifted',
  meters: 'Distance',
  seconds: 'Timed effort',
  reps: 'Unweighted reps',
  sets: 'Completed sets',
}

export function primaryMetric(stats: Activity): Metric {
  return metrics.find((key) => stats[key] > 0) ?? 'sets'
}

export function formatMetric(key: Metric, value: number, unit: Unit) {
  switch (key) {
    case 'volume':
      return formatVolume(value, unit) + ' ' + unit
    case 'meters':
      return formatDistance(value)
    case 'seconds':
      return formatDuration(value)
    case 'reps':
      return value.toLocaleString() + (value === 1 ? ' rep' : ' reps')
    case 'sets':
      return value.toLocaleString() + (value === 1 ? ' set' : ' sets')
  }
}

/** Compare best working sets, never promote a first logged result to a PR. */
export function comparison(result: ExerciseResult, unit: Unit) {
  const { previous, best, type } = result
  if (!best) return 'No working sets'
  if (!previous) return 'First performance'
  const prior = formatSetSummary(previous, type, unit)
  let change = (best.reps ?? 0) - (previous.reps ?? 0)
  let delta = formatMetric('reps', Math.abs(change), unit)
  const weightChange = (best.weightKg ?? 0) - (previous.weightKg ?? 0)
  if (type === 'distance') {
    change = (best.distanceMeters ?? 0) - (previous.distanceMeters ?? 0)
    delta = formatDistance(Math.abs(change))
  } else if (type === 'timed') {
    change = (best.durationSec ?? 0) - (previous.durationSec ?? 0)
    delta = formatDuration(Math.abs(change))
  } else if ((type === 'strength' || type === 'freeform') && weightChange) {
    change = weightChange
    delta = formatWeight(Math.abs(change), unit)
  }
  const previousLabel = 'Last time ' + prior
  if (!change || delta.startsWith('0 ')) return previousLabel
  return previousLabel + ' · ' + (change > 0 ? '+' : '−') + delta
}
