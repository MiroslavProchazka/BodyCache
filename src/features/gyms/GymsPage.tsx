import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { allExercises, allGyms } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { GymId } from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { ExerciseTile } from '@/features/exercises/ExerciseTile'
import { machineLabel } from './machine'

export function GymsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const gyms = useQuery(allGyms)
  const exercises = useQuery(allExercises)
  const gym = gyms.find((g) => g.id === params.get('gym')) ?? gyms[0]
  const { createGym, renameGym, updateExercise } = useBodyCacheMutations()
  const [editing, setEditing] = useState<GymId | null>(null)
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [assign, setAssign] = useState(false)
  const select = (id: string) => {
    setParams({ gym: id }, { replace: true })
    setAssign(false)
    setQuery('')
    setError('')
    setEditing(null)
    setName('')
  }
  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    if (
      gyms.some((g) => g.id !== editing && g.name?.trim().toLowerCase() === trimmed.toLowerCase())
    )
      return setError('That gym is already saved.')
    if (editing) {
      if (!renameGym(editing, trimmed).ok) return setError('Could not rename the gym.')
      select(editing)
    } else {
      const result = createGym(trimmed)
      if (!result.ok) return setError('Could not add the gym.')
      select(result.value.id)
    }
  }
  const machines = gym ? exercises.filter((e) => e.gymId === gym.id) : []
  const available = assign
    ? exercises
        .filter((e) => !e.gymId && e.name?.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 20)
    : []
  const action = 'min-h-touch rounded-control bg-accent px-3 text-sm font-semibold text-ink'
  const input =
    'min-w-0 flex-1 rounded-control bg-inset p-3 text-base text-white placeholder:text-faint'
  return (
    <div className="px-gutter py-4">
      <header className="mb-5 flex items-center gap-3">
        <CircleButton label="Back to library" onClick={() => navigate('/library')}>
          <ChevronLeft size={18} />
        </CircleButton>
        <h1 className="font-display text-2xl font-bold text-white">My gyms</h1>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
        className="rounded-control bg-surface p-3"
      >
        <label htmlFor="gym-name" className="mb-2 block text-caption font-semibold text-soft">
          {editing ? 'Rename gym' : 'Gym name'}
        </label>
        <div className="flex gap-2">
          <input
            id="gym-name"
            className={input}
            placeholder="e.g. Downtown gym"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
          />
          <button className={action + ' disabled:opacity-50'} disabled={!name.trim()}>
            {editing ? 'Save' : 'Add gym'}
          </button>
        </div>
        {editing && (
          <button
            type="button"
            className="min-h-touch text-sm text-accent"
            onClick={() => select(editing)}
          >
            Cancel
          </button>
        )}
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      {!gym ? (
        <p className="mt-5 text-sm text-muted">
          Add your first gym, then save a photo and settings for each machine.
        </p>
      ) : (
        <>
          <div className="my-4 flex flex-wrap gap-2">
            {gyms.map((g) => (
              <button
                type="button"
                key={g.id}
                aria-pressed={g.id === gym.id}
                className="min-h-touch max-w-full break-words rounded-full bg-surface px-4 text-sm font-semibold text-soft aria-pressed:bg-neon aria-pressed:text-white"
                onClick={() => select(g.id)}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">My machines · {machines.length}</h2>
            <button
              type="button"
              className="min-h-touch text-caption font-semibold text-accent"
              onClick={() => {
                setEditing(gym.id)
                setName(gym.name ?? '')
              }}
            >
              Rename gym
            </button>
          </div>
          <div className="my-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={action}
              onClick={() => navigate('/library/new?gym=' + gym.id)}
            >
              New machine
            </button>
            <button
              type="button"
              className="min-h-touch rounded-control bg-surface px-3 text-sm font-semibold text-accent"
              onClick={() => setAssign(!assign)}
            >
              {assign ? 'Close list' : 'Assign existing'}
            </button>
          </div>
          {assign && (
            <section className="mb-4 rounded-control bg-surface p-3">
              <input
                type="search"
                aria-label="Find unassigned exercises"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={input + ' w-full'}
                placeholder="Find unassigned exercises"
              />
              {!available.length && (
                <p className="mt-2 text-caption text-muted">No unassigned exercises found.</p>
              )}
              {available.map((e) => (
                <button
                  type="button"
                  className="flex min-h-touch w-full items-center justify-between gap-2 text-left text-sm text-soft"
                  key={e.id}
                  onClick={() => {
                    if (!updateExercise(e.id, { gymId: gym.id }).ok)
                      return setError('Could not assign this machine.')
                    setAssign(false)
                    setQuery('')
                    setError('')
                  }}
                >
                  <span className="min-w-0 break-words">{e.name}</span>
                  <Plus size={18} className="shrink-0 text-accent" />
                </button>
              ))}
            </section>
          )}
          {machines.map((e) => (
            <button
              type="button"
              className="mb-2 flex w-full items-center gap-3 rounded-control bg-surface p-3 text-left"
              key={e.id}
              onClick={() => navigate('/library/' + e.id + '?gym=' + gym.id)}
            >
              <ExerciseTile
                photoId={e.primaryPhotoId}
                bodyPart={e.bodyPart}
                radius="10px"
                className="size-14 shrink-0"
                glyphSize={24}
              />
              <span className="min-w-0 flex-1 break-words text-sm font-semibold text-white">
                {e.name}
                <span className="mt-1 block text-caption font-normal text-muted">
                  {machineLabel({ ...e, gymId: null }, []) || 'Add setup'}
                </span>
              </span>
              <ChevronRight size={17} className="shrink-0 text-muted" />
            </button>
          ))}
        </>
      )}
    </div>
  )
}
