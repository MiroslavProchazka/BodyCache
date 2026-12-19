import { describe, it, expect } from 'vitest'
import { calendar } from './calendar'
import { parseReadings } from './readings'
import { empty, mergeDays, nextSlot, readData } from './data'
const now = new Date(2026, 1, 16, 7, 5)
const day = '2026-02-16'
describe('import without retaining source documents', () => {
  it('uses physical units, skips future dates and rejects missing dates', () => {
    const csv =
      'Day,Readiness Score,Average HRV,Total Sleep Duration,notes\n2026-02-16,82,43,27540,private\n2026-02-17,5,45,23,tomorrow\n2026-02-31,20,20,0,no'
    expect(parseReadings(csv, now)).toEqual({
      days: { [day]: { readiness: 82, hrv: 43, sleep: 459 } },
      skipped: 2,
    })
    expect(() => parseReadings('anonymous,readiness\n2026-01-01,99', now)).toThrow()
  })
  it('accepts v2 sleep and daily readiness and ignores naps and unrelated scores', () => {
    const json = JSON.stringify({
      data: [
        { day, type: 'long_sleep', total_sleep_duration: 25200, average_hrv: 33 },
        { day, type: 'late_nap', total_sleep_duration: 1800 },
        { day, score: 73, contributors: { hrv_balance: 44 } },
        { day, score: 8, contributors: { other: 5 } },
      ],
    })
    expect(parseReadings(json, now).days[day]).toEqual({ readiness: 73, sleep: 420, hrv: 33 })
  })
  it('does not replace the main sleep with a nap in a CSV', () => {
    const { days, skipped } = parseReadings(
      'day,type,total_sleep_duration\n2026-02-16,long_sleep,25200\n2026-02-16,late_nap,900',
      now,
    )
    expect(days[day]).toEqual({ sleep: 420 })
    expect(skipped).toBe(1)
  })
  it('derives fat percentage from the relevant Withings measurement, not row order', () => {
    const csv =
      'Date,"Weight (kg)","Fat mass (kg)","Muscle mass (kg)",Comments\n2026-02-16 09:00:00,80,16,56,"a,b"\n2026-02-16 07:00:00,75,8,45,'
    const data = parseReadings(csv, now)
    expect(data.days[day]).toEqual({ weight: 80, fat: 20, muscle: 56 })
    expect(mergeDays({ [day]: { sleep: 240, weight: 81 } }, data.days)[day]).toEqual({
      weight: 80,
      sleep: 240,
      fat: 20,
      muscle: 56,
    })
  })
  it('supports decimal commas and refuses unknown units and invalid measurements', () => {
    expect(
      parseReadings('Date;Weight kg;Sleep minutes\n2026-02-16;81,4;434', now).days[day],
    ).toEqual({ weight: 81.4, sleep: 434 })
    expect(() => parseReadings('Date,Weight (lb),Readiness\n2026-02-16,155,200', now)).toThrow()
  })
  it('checks local data on load', () => {
    expect(readData(null)).toEqual(empty())
    expect(() => readData(JSON.stringify({ ...empty(), days: [] }))).toThrow()
    expect(() => readData(JSON.stringify({ ...empty(), days: { [day]: { hrv: -1 } } }))).toThrow()
    expect(() => readData(JSON.stringify({ ...empty(), minutes: 0 }))).toThrow()
  })
})
const ics = (items: string[]) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    ...items.flatMap((e, i) => ['BEGIN:VEVENT', 'UID:' + i, 'SUMMARY:private', e, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\r\n')
describe('busy periods', () => {
  it('expands recurrence exceptions, merges overlaps, skips free and cancelled events', () => {
    const c = calendar(
      ics([
        'DTSTART:20260215T070000\nDTEND:20260215T080000\nRRULE:FREQ=DAILY;COUNT=4\nEXDATE:20260217T070000',
        'DTSTART:20260216T073000\nDTEND:20260216T083000',
        'DTSTART:20260216T083000\nDTEND:20260216T093000\nTRANSP:TRANSPARENT',
        'DTSTART:20260216T090000\nDTEND:20260216T100000\nSTATUS:CANCELLED',
      ]),
      now,
    )
    expect(c.busy).toHaveLength(2)
    expect(nextSlot(c, 45, now)).toEqual(new Date(2026, 1, 16, 8, 30))
    expect(JSON.stringify(c)).not.toContain('private')
    expect(nextSlot(c, 45, new Date(2026, 1, 17, 7, 0))).toEqual(new Date(2026, 1, 17, 7, 0))
  })
  it('skips all-day blocks and never suggests past or uncovered time', () => {
    const c = calendar(ics(['DTSTART;VALUE=DATE:20260216\nDTEND;VALUE=DATE:20260217']), now)
    expect(nextSlot(c, 45, now)).toEqual(new Date(2026, 1, 17, 7))
    expect(nextSlot(c, 45, new Date(2026, 1, 17, 20, 30))).toEqual(new Date(2026, 1, 18, 7))
    expect(nextSlot(c, 45, new Date(c.until))).toBeNull()
  })
  it('uses the new time for a moved occurrence', () => {
    const text = ics([
      'DTSTART:20260215T070000\nDTEND:20260215T080000\nRRULE:FREQ=DAILY;COUNT=2',
      'RECURRENCE-ID:20260216T070000\nDTSTART:20260216T090000\nDTEND:20260216T093000',
    ]).replace('UID:1', 'UID:0')
    expect(calendar(text, now).busy).toEqual([
      [+new Date(2026, 1, 16, 9), +new Date(2026, 1, 16, 9, 30)],
    ])
  })
  it('rejects unknown time zones instead of reporting false free time', () => {
    expect(() => calendar(ics(['DTSTART;TZID=Unknown/Area:20260216T070000']), now)).toThrow()
  })
})
