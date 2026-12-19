import { dayKey } from '@/shared/utils/dates'

export const fields = {
  readiness: ['Readiness · 0–100', 0, 100],
  sleep: ['Sleep · minutes', 0, 1440],
  hrv: ['HRV · ms', 0, 2000],
  weight: ['Weight · kg', 1, 1000],
  fat: ['Body fat · %', 0, 100],
  muscle: ['Muscle mass · kg', 0, 1000],
} as const
export type Metric = keyof typeof fields
export const keys = Object.keys(fields) as Metric[]
export type Reading = Partial<Record<Metric, number>>
export type Diary = Record<string, Reading>
export type CalendarData = { from: number; until: number; busy: [number, number][] }
export interface Data {
  days: Diary
  calendar?: CalendarData
  goal: { days: number; weight?: number; lift?: string; kg?: number }
  gym: string
  minutes: number
}
export function empty(): Data {
  return { days: {}, goal: { days: 3 }, gym: '', minutes: 45 }
}
export function offset(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}
export function validDay(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && dayKey(new Date(day + 'T12:00:00')) === day
}
export function validMetric(k: Metric, v: number) {
  const [, a, b] = fields[k]
  return Number.isFinite(v) && v >= a && v <= b
}
export function mergeDays(current: Diary, additions: Diary) {
  const next = { ...current }
  for (const [d, row] of Object.entries(additions)) {
    if (!validDay(d)) throw new Error('Invalid date.')
    next[d] = { ...next[d], ...row }
  }
  return Object.fromEntries(
    Object.keys(next)
      .sort()
      .slice(-366)
      .map((d) => [d, next[d]]),
  )
}
export function readData(raw: string | null): Data {
  if (raw === null) return empty()
  const data: Data = JSON.parse(raw)
  const { days, minutes, goal, gym, calendar } = data
  const invalid = () => {
    throw new Error('Invalid Coach data')
  }
  if (
    !days ||
    typeof days !== 'object' ||
    Array.isArray(days) ||
    Object.keys(days).length > 366 ||
    ![15, 30, 45, 60, 75, 90].includes(minutes) ||
    typeof gym !== 'string' ||
    Boolean(goal.lift) !== (goal.kg != null) ||
    !Number.isInteger(goal.days) ||
    goal.days < 1 ||
    goal.days > 7 ||
    (goal.weight != null && !validMetric('weight', goal.weight)) ||
    (goal.lift != null && typeof goal.lift !== 'string') ||
    (goal.kg != null && !(Number.isFinite(goal.kg) && goal.kg > 0 && goal.kg <= 2000))
  )
    invalid()
  if (
    calendar &&
    (!Number.isFinite(calendar.from) ||
      !Number.isFinite(calendar.until) ||
      !(calendar.until > calendar.from) ||
      !Array.isArray(calendar.busy) ||
      calendar.busy.some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b) || a >= b))
  )
    invalid()
  for (const [date, row] of Object.entries(days)) {
    if (
      !validDay(date) ||
      !row ||
      typeof row !== 'object' ||
      Array.isArray(row) ||
      Object.keys(row).some(
        (k) => !keys.includes(k as Metric) || !validMetric(k as Metric, row[k as Metric]!),
      )
    )
      invalid()
  }
  return data
}
export function sleepText(min: number) {
  return Math.floor(min / 60) + 'h ' + (min % 60) + 'm'
}
export function summary(row: Reading) {
  return keys
    .flatMap((k) =>
      row[k] == null
        ? []
        : [
            k === 'sleep'
              ? sleepText(row[k])
              : k === 'readiness'
                ? 'Readiness ' + row[k]
                : k === 'hrv'
                  ? 'HRV ' + row[k] + ' ms'
                  : k === 'fat'
                    ? row[k] + '% fat'
                    : row[k] + ' kg ' + k,
          ],
    )
    .join(' · ')
}

// Search local wall-clock hours. An imported calendar is a snapshot, never a booking.
export function nextSlot(calendar: CalendarData, minutes: number, now: Date) {
  for (let d = 0; d < 7; d++) {
    const start = offset(now, d),
      end = offset(now, d)
    start.setHours(7)
    end.setHours(21)
    const step = 15 * 60000
    for (
      let t = Math.ceil(Math.max(+now, +start, calendar.from) / step) * step;
      t + minutes * 60000 <= Math.min(+end, calendar.until);
      t += step
    ) {
      if (!calendar.busy.some(([a, b]) => a < t + minutes * 60000 && t < b)) return new Date(t)
    }
  }
  return null
}
