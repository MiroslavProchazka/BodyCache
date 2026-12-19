import { use, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronLeft } from 'lucide-react'
import { evolu } from '@/evolu/evolu'
import { allExercises, coachSets } from '@/evolu/queries'
import { useToast } from '@/shared/components/Toast'
import { CircleButton } from '@/shared/components/CircleButton'
import { dayKey } from '@/shared/utils/dates'
import { empty, offset, readData } from './data'
import { CheckIn } from './CheckIn'
import { Week } from './Week'
import { Plan } from './Plan'
import type { Save } from './ui'

function initial(key: string) {
  try {
    const raw = localStorage.getItem(key)
    return { raw, data: readData(raw), error: '' }
  } catch {
    return {
      raw: null,
      data: empty(),
      error: 'Cannot read local Coach data. Saved data will not be overwritten.',
    }
  }
}
export function CoachPage() {
  const key = 'bodycache:coach:v1:' + use(evolu.appOwner).id
  const [state, setState] = useState(() => initial(key))
  const { showToast } = useToast()
  const [page, setPage] = useState('Plan')
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  const today = dayKey(now)
  const start = offset(now, -83).toISOString()
  const end = offset(now, 1).toISOString()
  const query = useMemo(() => coachSets(start, end), [start, end])
  const sets = useQuery(query)
  const exercises = useQuery(allExercises)
  const navigate = useNavigate()
  const save: Save = (data, note) => {
    try {
      if (data && (state.error || localStorage.getItem(key) !== state.raw)) {
        showToast('Coach data changed or could not be read. Reopen Coach before saving.')
        return false
      }
      const raw = data && JSON.stringify(data)
      if (raw) {
        readData(raw)
        localStorage.setItem(key, raw)
      } else localStorage.removeItem(key)
      setState({ raw, data: data ?? empty(), error: '' })
      showToast(note)
      return true
    } catch {
      showToast('Could not save. Check the values and browser storage.')
      return false
    }
  }
  return (
    <div className="space-y-4 px-gutter pb-8 pt-4">
      <header className="flex items-center gap-3">
        <CircleButton label="Back to Today" onClick={() => navigate('/')}>
          <ChevronLeft size={20} />
        </CircleButton>
        <div>
          <h1 className="font-display text-2xl font-bold">Coach</h1>
          <p className="text-caption text-muted">On this device · {today}</p>
        </div>
      </header>
      <nav aria-label="Coach" className="flex gap-1 rounded-control bg-surface p-1">
        {['Plan', 'Check-in', 'Week & goals'].map((name) => (
          <button
            type="button"
            className="min-h-touch flex-auto rounded-xl px-2 text-sm font-semibold text-muted aria-pressed:bg-accent aria-pressed:text-ink"
            key={name}
            aria-pressed={name === page}
            onClick={() => {
              setPage(name)
              setNow(new Date())
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      {state.error && (
        <p role="alert" className="text-danger">
          {state.error}
        </p>
      )}
      {page === 'Plan' ? (
        <Plan
          key={today}
          exercises={exercises}
          sets={sets}
          now={now}
          data={state.data}
          save={save}
          check={() => setPage('Check-in')}
        />
      ) : page === 'Week & goals' ? (
        <Week sets={sets} data={state.data} save={save} exercises={exercises} now={now} />
      ) : (
        <CheckIn key={today} data={state.data} today={today} save={save} />
      )}
    </div>
  )
}
