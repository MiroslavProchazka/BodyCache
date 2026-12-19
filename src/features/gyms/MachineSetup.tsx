import { useState } from 'react'
import { useQuery } from '@evolu/react'
import { allGyms } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { ExerciseRow } from '@/evolu/rows'
import { storePhoto } from '@/shared/utils/photos'
import { controls, machineValues, machinePatch, machineLabel, type MachineValues } from './machine'

const field =
  'mt-1 block w-full min-w-0 rounded-control bg-inset p-3 text-base font-normal text-white placeholder:text-faint'
export function MachineFields({
  value,
  onChange,
}: {
  value: MachineValues
  onChange: (v: MachineValues) => void
}) {
  const gyms = useQuery(allGyms)
  return (
    <div className="grid min-w-0 gap-3 text-caption font-medium text-soft">
      <label className="min-w-0">
        Gym
        <select
          className={field}
          value={value.gymId}
          onChange={(e) => onChange({ ...value, gymId: e.target.value })}
        >
          <option value="">Unassigned</option>
          {gyms.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      {!gyms.length && (
        <p className="text-muted">
          Add a gym in Library → My gyms. You can assign this machine later.
        </p>
      )}
      {controls.map(([key, label, hint]) => (
        <label key={key} className="min-w-0">
          {label}
          <input
            className={field}
            value={value[key]}
            placeholder={hint}
            maxLength={100}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          />
        </label>
      ))}
    </div>
  )
}

export function MachineSetup({ exercise }: { exercise: ExerciseRow }) {
  const gyms = useQuery(allGyms)
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState(() => machineValues(exercise))
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { updateExercise, addExercisePhoto } = useBodyCacheMutations()
  const text = machineLabel(exercise, gyms)
  const save = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const patch = machinePatch(values)
      let cover: ExerciseRow['primaryPhotoId'] = null
      if (photo) {
        const stored = await storePhoto(photo)
        const row = addExercisePhoto(exercise.id, {
          localUri: stored.ref,
          thumbnailUri: stored.thumbnailRef,
          caption: 'Machine photo',
        })
        if (!row.ok) throw new Error()
        cover = row.value.id
      }
      const result = updateExercise(
        exercise.id,
        cover ? { ...patch, primaryPhotoId: cover } : patch,
      )
      if (!result.ok) throw new Error()
      setPhoto(null)
      setEditing(false)
    } catch {
      setError('Could not save your setup. Check the image and storage space.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="mb-5 rounded-control bg-surface px-4 py-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">Machine setup</h2>
        <button
          type="button"
          className="min-h-touch text-caption font-semibold text-accent"
          disabled={busy}
          onClick={() => {
            setPhoto(null)
            setValues(machineValues(exercise))
            setError('')
            setEditing(!editing)
          }}
        >
          {editing ? 'Cancel' : text ? 'Edit setup' : 'Add setup'}
        </button>
      </div>
      {!editing && text && <p className="break-words pb-2 text-sm text-soft">{text}</p>}
      {editing && (
        <fieldset disabled={busy} className="min-w-0 pb-2">
          <MachineFields value={values} onChange={setValues} />
          <label className="mt-4 block text-caption font-semibold text-soft">
            New machine photo (optional)
            <input
              type="file"
              accept="image/*"
              className="mt-1 block min-h-touch w-full text-caption text-muted file:mr-2 file:min-h-touch file:rounded-control file:border-none file:bg-inset file:px-3 file:text-accent"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            />
          </label>
          <p className="mt-1 text-caption text-muted">
            A new photo becomes the cover on this device. Include photos in a file backup to
            transfer them.
          </p>
          {error && (
            <p role="alert" className="mt-2 text-caption text-danger">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => void save()}
            className="mt-3 min-h-touch w-full rounded-control bg-accent text-sm font-semibold text-ink"
          >
            {busy ? 'Saving…' : 'Save setup'}
          </button>
        </fieldset>
      )}
    </section>
  )
}
