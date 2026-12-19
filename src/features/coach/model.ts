import { dayKey } from '@/shared/utils/dates'
import { formatWeightReps, type Unit } from '@/shared/utils/units'
import type { ExerciseRow } from '@/evolu/rows'
import type { AddSetInput } from '@/evolu/mutations'
import { activity, type ProgressSet } from '../workouts/progress'
import { startOfWeek } from '../workouts/weeklyMomentum'
import { progressSeed, type ProgressionRule } from '../workouts/progression'
import type { HistorySet } from '@/shared/utils/exerciseStats'
import { offset, type Data, type Diary, type Reading } from './data'

export type Visit = ProgressSet & { position: number | null; rpe: number | null }
type Exercise = Pick<ExerciseRow, 'id' | 'gymId'> & {
  name: string | null
  type: string | null
  bodyPart: string | null
}
export function weekReport(sets: readonly Visit[], now: Date) {
  const monday = startOfWeek(now)
  const period = (lo: number, hi: number) =>
    activity(
      sets.filter((s) => {
        const t = Date.parse(s.sessionStartedAt ?? '')
        return t >= lo && t < hi && s.setType !== 'warmup'
      }),
    )
  return { current: period(+monday, +now + 1), previous: period(+offset(monday, -7), +monday) }
}

export function adjustment(days: Diary, now: Date) {
  const today = days[dayKey(now)]
  if (!today) return []
  const reasons: string[] = []
  const baseline = Object.entries(days).filter(
    ([d]) => d < dayKey(now) && d >= dayKey(offset(now, -28)),
  )
  for (const [key, label, delta] of [
    ['sleep', 'Sleep', 60],
    ['readiness', 'Readiness', 10],
  ] as const) {
    const v = today[key]
    if (v == null) continue
    const past = baseline.flatMap(([, row]) => row[key] ?? [])
    if (past.length >= 3 && v <= past.reduce((a, b) => a + b, 0) / past.length - delta)
      reasons.push(label)
  }
  return reasons
}

// Nearest-neighbour ranking. Missing wearable data adds no evidence. Learn exercise
// preference from the five most similar training days, not from other people's logs.
function distance(a: Reading, b: Reading, now: Date, day: Date) {
  const diff = Math.abs(day.getDay() - now.getDay())
  let sum = Math.min(diff, 7 - diff) / 3,
    n = 1
  for (const [key, scale] of [
    ['sleep', 120],
    ['readiness', 25],
    ['hrv', 35],
  ] as const) {
    const x = a[key],
      y = b[key]
    if (x != null && y != null) {
      sum += Math.min(2, Math.abs(x - y) / scale)
      n++
    }
  }
  return sum / n + Math.max(0, +now - +day) / (86400000 * 168)
}
function neighbors(sets: readonly Visit[], days: Diary, now: Date) {
  const visits = new Map<string, Set<string>>()
  const today = dayKey(now)
  for (const s of sets) {
    if (!s.sessionStartedAt || !s.exerciseId || s.setType === 'warmup') continue
    const d = dayKey(s.sessionStartedAt)
    if (d >= today) continue
    const ids = visits.get(d) ?? new Set<string>()
    ids.add(s.exerciseId)
    visits.set(d, ids)
  }
  const nearest = [...visits]
    .map(([d, ids]) => ({
      ids,
      dist: distance(days[today] ?? {}, days[d] ?? {}, now, new Date(d + 'T12:00:00')),
    }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 5)
  const weights = new Map<string, number>()
  for (const { ids, dist } of nearest)
    for (const id of ids) weights.set(id, (weights.get(id) ?? 0) + 1 / (1 + dist))
  return { weights, count: nearest.length }
}
function target(
  ex: Exercise,
  visits: Visit[][],
  light: boolean,
  rule: ProgressionRule | null,
  unit: Unit,
) {
  const body = ex.type === 'bodyweight'
  const metric = body ? 'addedWeightKg' : 'weightKg'
  const [last = [], prior = []] = visits
  const rows = last.filter(
    (s) => !s.setType && !s.assistanceWeightKg && (s.reps ?? 0) > 0 && (body || s.weightKg != null),
  )
  const previous = prior.filter((s) => !s.setType && !s.assistanceWeightKg)
  const sets: AddSetInput[] = []
  let increased = false
  for (const [i, s] of rows.slice(0, light ? 1 : 3).entries()) {
    const old = previous[i]
    const load = s[metric] ?? 0
    const base = { reps: s.reps!, [metric]: load }
    let fields = base
    // Only progress after repeating a comparable set on two distinct dates.
    if (
      !light &&
      rule &&
      old &&
      dayKey(old.sessionStartedAt!) !== dayKey(s.sessionStartedAt!) &&
      (old[metric] ?? 0) === load &&
      old.reps === base.reps &&
      (s.rpe ?? 0) < 9 &&
      (old.rpe ?? 0) < 9
    ) {
      const history: HistorySet = {
        ...s,
        orderIndex: i,
        sessionId: s.sessionId!,
        sessionStartedAt: s.sessionStartedAt!,
      }
      const [draft] = progressSeed([{ fields: base, rpe: null, setType: null }], [history], rule)
      fields = { reps: draft.fields.reps!, [metric]: draft.fields[metric] ?? load }
      increased ||= fields.reps !== base.reps || fields[metric] !== base[metric]
    }
    sets.push({ ...fields, orderIndex: i, completedAt: null })
  }
  const labels = sets.map((s) =>
    body && !s.addedWeightKg
      ? s.reps + ' reps'
      : (body ? '+' : '') + formatWeightReps(s[metric] ?? 0, s.reps!, unit),
  )
  return { sets, detail: labels.length ? labels.join(' · ') : 'Choose your first set', increased }
}
export function recommend(
  exercises: readonly Exercise[],
  sets: readonly Visit[],
  data: Data,
  now: Date,
  light: boolean,
  part: string,
  unit: Unit,
  ruleFor: (ex: Exercise) => ProgressionRule | null,
) {
  const eligible = exercises.filter(
    (ex) =>
      ex.name &&
      (ex.type === 'strength' || ex.type === 'bodyweight') &&
      (!data.gym || !ex.gymId || ex.gymId === data.gym) &&
      (!part || ex.bodyPart === part),
  )
  const byExercise = new Map<string, Visit[][]>()
  const recent = new Set<string>()
  const today = new Set<string>()
  const scope = sets.filter(
    (s) =>
      s.sessionStartedAt && s.sessionId && s.exerciseId && Date.parse(s.sessionStartedAt) <= +now,
  )
  for (const s of scope) {
    if (s.setType === 'warmup') continue
    const visits = byExercise.get(s.exerciseId!) ?? []
    if (!visits.length || visits[visits.length - 1][0].sessionId !== s.sessionId) visits.push([])
    visits[visits.length - 1].push(s)
    byExercise.set(s.exerciseId!, visits)
    if (s.bodyPart && dayKey(s.sessionStartedAt!) >= dayKey(offset(now, -1))) recent.add(s.bodyPart)
    if (dayKey(s.sessionStartedAt!) === dayKey(now)) today.add(s.exerciseId!)
  }
  const { weights, count } = neighbors(scope, data.days, now)
  const score = (ex: Exercise) =>
    (weights.get(ex.id) ?? 0) +
    (ex.id === data.goal.lift ? 2 : 0) +
    (data.gym && ex.gymId === data.gym ? 1 : 0) -
    (recent.has(ex.bodyPart ?? '') ? 6 : 0) -
    (today.has(ex.id) ? 10 : 0)
  const pool = eligible.sort((a, b) => score(b) - score(a))
  const chosen: Exercise[] = []
  const cap = Math.min(6, Math.floor(data.minutes / (light ? 15 : 10)))
  for (const distinct of [true, false]) {
    for (const ex of pool) {
      if (chosen.length >= cap) break
      if (chosen.includes(ex) || (distinct && chosen.some((c) => c.bodyPart === ex.bodyPart)))
        continue
      chosen.push(ex)
    }
  }
  return {
    count,
    choices: chosen.map((ex) => ({
      exercise: ex,
      ...target(ex, byExercise.get(ex.id) ?? [], light, ruleFor(ex), unit),
      reason: today.has(ex.id)
        ? 'Logged today'
        : recent.has(ex.bodyPart ?? '')
          ? 'Trained recently'
          : ex.id === data.goal.lift
            ? 'Strength goal'
            : weights.has(ex.id)
              ? 'Similar days'
              : (ex.bodyPart?.replace('_', ' ') ?? 'Library'),
    })),
  }
}
