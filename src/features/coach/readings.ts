import Papa from 'papaparse'
import { dayKey } from '@/shared/utils/dates'
import { validDay, validMetric, type Diary, type Reading, type Metric } from './data'

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9%]/g, '')
const columns: Record<string, Metric> = {
  readiness: 'readiness',
  readinessscore: 'readiness',
  averagehrv: 'hrv',
  hrv: 'hrv',
  hrvms: 'hrv',
  sleepminutes: 'sleep',
  totalsleepduration: 'sleep',
  sleepseconds: 'sleep',
  weightkg: 'weight',
  musclemasskg: 'muscle',
  'bodyfat%': 'fat',
  'fat%': 'fat',
  bodyfatpercent: 'fat',
}
const num = (n: string) => (/^\d+(?:[.,]\d+)?$/.test(n) ? Number(n.replace(',', '.')) : NaN)
export function parseReadings(input: string, now = new Date()) {
  const text = input.trim()
  let rows: string[][]
  if (text.startsWith('{') || text.startsWith('[')) {
    const json = JSON.parse(text)
    const list = Array.isArray(json) ? json : json.data
    if (!Array.isArray(list)) throw new Error('Expected an Oura JSON data array.')
    rows = [['day', 'readiness', 'total_sleep_duration', 'average_hrv']]
    for (const r of list) {
      if (!r || typeof r !== 'object' || (r.type && r.type !== 'long_sleep')) continue
      const readiness =
        r.readiness_score ??
        (r.contributors && typeof r.contributors === 'object' && 'hrv_balance' in r.contributors
          ? r.score
          : null)
      rows.push(
        [r.day, readiness, r.total_sleep_duration, r.average_hrv].map((v) => String(v ?? '')),
      )
    }
  } else {
    const result = Papa.parse<string[]>(text, {
      skipEmptyLines: 'greedy',
      delimitersToGuess: [',', ';', '\t'],
    })
    if (result.errors.length)
      throw new Error('Could not read the CSV. Use a header and a consistent delimiter.')
    rows = result.data
  }
  const labels = rows.shift()?.map(norm) ?? []
  const dateIndex = labels.findIndex((k) => ['day', 'date', 'datetime'].includes(k))
  const sleepType = labels.includes('totalsleepduration') ? labels.indexOf('type') : -1
  const ouraScore =
    labels.includes('score') &&
    labels.some((k) => k.includes('hrvbalance') || k === 'temperaturedeviation')
  if (dateIndex < 0 || rows.length > 30000 || labels.length > 250)
    throw new Error('Use Date or Day and up to 30,000 rows.')
  const days: Diary = {},
    times: Record<string, string> = {}
  let skipped = 0
  const today = dayKey(now)
  for (const line of rows) {
    const stamp = line[dateIndex]?.trim() ?? ''
    const d = stamp.slice(0, 10)
    if (
      (sleepType >= 0 && line[sleepType]?.trim() && norm(line[sleepType]) !== 'longsleep') ||
      !validDay(d) ||
      d > today ||
      !/^(\d{4}-\d\d-\d\d)($|[ T]\d\d:\d\d)/.test(stamp) ||
      line.length !== labels.length
    ) {
      skipped++
      continue
    }
    const reading: Reading = {}
    let fatKg: number | undefined
    for (const [i, name] of labels.entries()) {
      const value = line[i].trim()
      if (!value) continue
      if (name === 'fatmasskg') {
        fatKg = num(value)
        continue
      }
      const key = name === 'score' && ouraScore ? 'readiness' : columns[name]
      if (!key || (!Object.prototype.hasOwnProperty.call(columns, name) && name !== 'score'))
        continue
      let n = num(value)
      if (key === 'sleep') {
        if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(value)) {
          const [h, m, s = 0] = value.split(':').map(Number)
          n = m < 60 && s < 60 ? h * 60 + m + s / 60 : NaN
        } else if (name !== 'sleepminutes') n /= 60
        n = Math.round(n)
      }
      if (validMetric(key, n)) reading[key] = n
    }
    if (fatKg != null && reading.weight && fatKg >= 0 && fatKg <= reading.weight)
      reading.fat = Math.round((1000 * fatKg) / reading.weight) / 10
    if (!Object.keys(reading).length) {
      skipped++
      continue
    }
    if (times[d] && times[d] > stamp) days[d] = { ...reading, ...days[d] }
    else {
      days[d] = { ...days[d], ...reading }
      times[d] = stamp
    }
  }
  const dates = Object.keys(days).sort()
  if (!dates.length)
    throw new Error('No usable readings. Check the date format, units and headers.')
  return { days, skipped }
}
