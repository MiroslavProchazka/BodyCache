import ICAL from 'ical.js'
import { offset, type CalendarData } from './data'

type Component = InstanceType<typeof ICAL.Component>
function skipped(c: Component) {
  return (
    c.getFirstPropertyValue('status') === 'CANCELLED' ||
    c.getFirstPropertyValue('transp') === 'TRANSPARENT'
  )
}
// Run in a disposable worker. Never send text, UIDs, attendee lists or locations back to the UI.
export function calendar(text: string, now = new Date()): CalendarData {
  const root = new ICAL.Component(ICAL.parse(text.trim()))
  const events = root.getAllSubcomponents('vevent')
  if (root.name !== 'vcalendar' || !events.length) throw new Error('No calendar events found.')
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone
  const from = +offset(now, 0),
    until = +offset(now, 7)
  const busy: [number, number][] = []
  let count = 0
  const add = (start: number, end: number) => {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
      throw new Error('Invalid calendar dates.')
    if (start < until && end > from && end > start)
      busy.push([Math.max(start, from), Math.min(end, until)])
  }
  const overrides = new Map<string, Component[]>()
  for (const c of events) {
    for (const prop of ['dtstart', 'dtend', 'recurrence-id', 'exdate', 'rdate']) {
      for (const p of c.getAllProperties(prop)) {
        const tz = String(p.getParameter('tzid') || '')
        if (tz && tz !== local && !root.getTimeZoneByID(tz))
          throw new Error('Missing time zone definition. Export as UTC or include time zones.')
      }
    }
    if (c.hasProperty('recurrence-id')) {
      const uid = String(c.getFirstPropertyValue('uid'))
      const list = overrides.get(uid) ?? []
      list.push(c)
      overrides.set(uid, list)
      if (!skipped(c)) {
        const event = new ICAL.Event(c, { exceptions: [] })
        add(+event.startDate.toJSDate(), +event.endDate.toJSDate())
      }
    }
  }
  for (const c of events) {
    if (skipped(c) || c.hasProperty('recurrence-id')) continue
    const event = new ICAL.Event(c, {
      exceptions: overrides.get(String(c.getFirstPropertyValue('uid'))) ?? [],
    })
    if (!event.isRecurring()) {
      add(+event.startDate.toJSDate(), +event.endDate.toJSDate())
      continue
    }
    const iter = event.iterator()
    for (let at = iter.next(); at && +at.toJSDate() < until; at = iter.next()) {
      if (++count > 50000) throw new Error('Too many recurring events. Export a shorter range.')
      const match = event.getOccurrenceDetails(at)
      if (!skipped(match.item.component))
        add(+match.startDate.toJSDate(), +match.endDate.toJSDate())
    }
  }
  busy.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [a, b] of busy) {
    const last = merged[merged.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  return { from, until, busy: merged }
}
