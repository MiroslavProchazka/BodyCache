import { useEffect, useRef, useState } from 'react'
import { CalendarDays, FileUp, Trash2 } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import {
  fields,
  keys,
  mergeDays,
  summary,
  validDay,
  validMetric,
  type CalendarData,
  type Data,
  type Diary,
  type Reading,
} from './data'
import { card, caption, field, label, heading, type Save } from './ui'

type Preview = { calendar: CalendarData } | { days: Diary; skipped: number }
function Import({ data, save }: { data: Data; save: Save }) {
  const ref = useRef<HTMLInputElement>(null)
  const current = useRef<Worker | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [preview, setPreview] = useState<Preview>()
  const [error, setError] = useState('')
  useEffect(
    () => () => {
      current.current?.terminate()
    },
    [],
  )
  function choose(file?: File) {
    if (!file) return
    setPreview(undefined)
    setError('')
    if (!/\.(csv|ics|json)$/i.test(file.name) || file.size > 5 * 1024 * 1024 || !file.size)
      return setError('Choose a non-empty CSV, JSON or ICS file up to 5 MiB.')
    try {
      const worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' })
      current.current = worker
      setWaiting(true)
      const timeout = setTimeout(() => finish('Import timed out. Export a shorter range.'), 10000)
      function finish(message: string) {
        clearTimeout(timeout)
        worker.terminate()
        if (current.current !== worker) return
        current.current = null
        setWaiting(false)
        setError(message)
      }
      worker.onerror = () => finish('Could not open the importer. Reopen online and try again.')
      worker.onmessage = ({ data: { error, result } }) => {
        finish(error ?? '')
        setPreview(result)
      }
      worker.postMessage(file)
    } catch {
      setWaiting(false)
      setError('Import unavailable in this browser.')
    }
  }
  const dates = preview && 'days' in preview ? Object.keys(preview.days).sort() : []
  const latest = dates[dates.length - 1]
  const replaced =
    preview && 'days' in preview
      ? dates.filter((d) =>
          keys.some((k) => preview.days[d][k] != null && data.days[d]?.[k] != null),
        ).length
      : 0
  function apply() {
    if (!preview) return
    const next =
      'calendar' in preview
        ? { ...data, calendar: preview.calendar }
        : { ...data, days: mergeDays(data.days, preview.days) }
    if (save(next, 'Imported on this device.')) setPreview(undefined)
  }
  return (
    <section className={card}>
      <h2 className={heading}>Import a snapshot</h2>
      <p className={caption + ' mt-1'}>
        Oura sleep or readiness, Withings weight or a calendar. Files stay here. Import again to
        refresh.
      </p>
      <input
        type="file"
        ref={ref}
        aria-label="Import snapshot"
        className="hidden"
        accept=".csv,.json,.ics"
        onChange={(e) => {
          choose(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button
        variant="outline"
        className="mt-3 gap-2"
        fullWidth
        disabled={waiting}
        onClick={() => ref.current?.click()}
      >
        <FileUp size={18} />
        {waiting ? 'Reading…' : 'Choose CSV, JSON or ICS'}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {preview && (
        <div className="mt-3 rounded-control bg-inset p-3 text-sm">
          {'calendar' in preview ? (
            <>
              <strong>{preview.calendar.busy.length} busy blocks · 7 days</strong>
              <p>Replaces your calendar snapshot. Only times will be saved.</p>
            </>
          ) : (
            <>
              <strong>
                {dates.length} days · {dates[0]} to {latest}
              </strong>
              <p className="mt-2">Latest · {summary(preview.days[latest])}</p>
              <p className="mt-2 text-muted">
                Matching values on {replaced} days will be replaced. {preview.skipped} rows skipped.
                Only supported fields and the most recent 366 dates are kept.
              </p>
            </>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={apply}>Save import</Button>
            <Button variant="secondary" onClick={() => setPreview(undefined)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <details className="mt-2 text-sm text-muted">
        <summary className="min-h-touch cursor-pointer py-3 text-accent">Supported files</summary>
        <p>Use YYYY-MM-DD dates. Extract files from ZIP archives first.</p>
        <ul className="mt-2 list-disc space-y-2 pl-4">
          <li>
            Oura · daily CSV with Day, Readiness Score, Total Sleep Duration (seconds) or Average
            HRV. Also accepts Oura v2 sleep and daily readiness JSON arrays.
          </li>
          <li>Withings · weight.csv with Date, Weight (kg), Fat mass (kg) or Muscle mass (kg).</li>
          <li>
            Other devices · CSV with Date and any of Sleep minutes, Readiness, HRV ms, Weight kg,
            Body fat % or Muscle mass kg.
          </li>
          <li>
            Calendar · ICS events including recurrences. Use UTC, local time or embedded time zones.
            Transparent and cancelled events are ignored.
          </li>
        </ul>
      </details>
      {data.calendar && (
        <div className="flex items-center justify-between gap-2 border-t border-divider pt-2 text-sm">
          <CalendarDays size={18} />
          Calendar saved
          <button
            className="min-h-touch px-2 text-accent"
            onClick={() => save({ ...data, calendar: undefined }, 'Calendar removed.')}
          >
            Remove calendar
          </button>
        </div>
      )}
    </section>
  )
}

export function CheckIn({ data, save, today }: { data: Data; save: Save; today: string }) {
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const dates = Object.keys(data.days).sort().reverse()
  return (
    <>
      <p className={caption}>
        Readings, goals and busy times stay in this browser, outside sync and backups. Anyone with
        access to this browser profile can see them.
      </p>
      <Import data={data} save={save} />
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault()
          const values = new FormData(e.currentTarget)
          const reading: Reading = {}
          for (const k of keys) {
            const raw = String(values.get(k) ?? '')
              .trim()
              .replace(',', '.')
            if (!raw) continue
            const n = Number(raw)
            if (!validMetric(k, n) || (k === 'sleep' && !Number.isInteger(n)))
              return setError('Check ' + fields[k][0] + '.')
            reading[k] = n
          }
          if (!validDay(date) || date > today || !Object.keys(reading).length)
            return setError('Select a past or current date and enter at least one reading.')
          const days = mergeDays(data.days, { [date]: reading })
          if (!days[date]) return setError('Only the latest 366 days can be kept.')
          days[date] = reading
          setError('')
          save({ ...data, days }, 'Check-in saved for ' + date + '.')
        }}
      >
        <h2 className={heading}>Daily check-in</h2>
        <p className={caption}>
          Copy readings from Niceboy or any device. Leave unknown values blank.
        </p>
        <label className={label + ' mt-3'}>
          Date
          <input
            className={field}
            type="date"
            required
            max={today}
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              setError('')
            }}
          />
        </label>
        <div key={date + JSON.stringify(data.days[date])} className="my-4 grid grid-cols-2 gap-3">
          {keys.map((k) => (
            <label key={k} className={label}>
              {fields[k][0]}
              <input
                name={k}
                type="number"
                step={k === 'sleep' ? 1 : 'any'}
                inputMode="decimal"
                min={fields[k][1]}
                max={fields[k][2]}
                className={field}
                defaultValue={data.days[date]?.[k] ?? ''}
              />
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="mb-2 text-danger">
            {error}
          </p>
        )}
        <Button fullWidth>Save check-in</Button>
      </form>
      {dates.length > 0 && (
        <details className={card}>
          <summary className="min-h-touch cursor-pointer py-2 font-semibold">
            Saved readings · {dates.length}
          </summary>
          <div className="max-h-64 overflow-auto">
            {dates.map((d) => (
              <div className="border-t border-divider py-3 text-sm" key={d}>
                <strong>{d}</strong>
                <p>{summary(data.days[d])}</p>
              </div>
            ))}
          </div>
        </details>
      )}
      <button
        type="button"
        className="flex min-h-touch items-center gap-2 px-2 text-sm text-danger"
        onClick={() => setConfirm(true)}
      >
        <Trash2 size={16} />
        Clear Coach data
      </button>
      <ConfirmSheet
        open={confirm}
        title="Clear Coach data?"
        body="This removes readings, goals, busy times and Coach preferences on this device. Workouts and exercise progression rules stay intact."
        confirmLabel="Clear data"
        confirmVariant="destructive"
        onClose={() => setConfirm(false)}
        onConfirm={() => {
          save(null, 'Coach data cleared.')
          setConfirm(false)
        }}
      />
    </>
  )
}
