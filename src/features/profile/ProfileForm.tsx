import { useState } from 'react'
import { Shuffle } from 'lucide-react'
import { GENDERS, type Gender } from '@/evolu/schema'
import { Overline } from '@/shared/components/Overline'
import { useUnits } from '@/shared/units/UnitsContext'
import { fromDisplayWeight, toDisplayWeight } from '@/shared/utils/units'
import { randomSeed } from '@/shared/utils/avatar'
import { genderLabel } from './profile'
import { Avatar } from './Avatar'

export interface ProfileFormValues {
  name: string
  gender: Gender
  weightKg: number
  heightCm: number
  age: number
  avatarSeed: string
}

interface ProfileFormProps {
  initial?: Partial<ProfileFormValues>
  submitLabel: string
  onSubmit: (values: ProfileFormValues) => void
}

export function ProfileForm({ initial, submitLabel, onSubmit }: ProfileFormProps) {
  const { unit } = useUnits()
  const [name, setName] = useState(initial?.name ?? '')
  const [gender, setGender] = useState<Gender | ''>(initial?.gender ?? '')
  const [weight, setWeight] = useState(
    initial?.weightKg ? String(toDisplayWeight(initial.weightKg, unit)) : '',
  )
  const [height, setHeight] = useState(initial?.heightCm ? String(initial.heightCm) : '')
  const [age, setAge] = useState(initial?.age ? String(initial.age) : '')
  const [avatarSeed, setAvatarSeed] = useState(initial?.avatarSeed ?? randomSeed())
  const canSave =
    name.trim().length > 0 &&
    gender !== '' &&
    [height, age].every(
      (v) => !v || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v) > 0),
    ) &&
    (!weight || (/^\d+([.,]\d+)?$/.test(weight) && Number(weight.replace(',', '.')) > 0))
  const submit = () => {
    if (!canSave || !gender) return
    // Empty measurements use the existing "unset" zero value. Do not round a
    // stored metric weight just because a profile was opened in pounds.
    const weightKg =
      initial?.weightKg && String(toDisplayWeight(initial.weightKg, unit)) === weight
        ? initial.weightKg
        : fromDisplayWeight(Number(weight.replace(',', '.')), unit)
    onSubmit({
      name: name.trim(),
      gender,
      weightKg,
      heightCm: Number(height),
      age: Number(age),
      avatarSeed,
    })
  }

  return (
    <div className="flex flex-col">
      {/* Avatar + shuffle */}
      <div className="mb-6 flex flex-col items-center">
        <Avatar seed={avatarSeed} gender={gender || undefined} size={92} />
        <button
          type="button"
          onClick={() => setAvatarSeed(randomSeed())}
          className="mt-3 min-h-touch inline-flex items-center gap-2 rounded-full border border-white/10 bg-surface px-[14px] py-2 text-[13px] font-semibold text-soft active:scale-[0.97]"
        >
          <Shuffle size={15} strokeWidth={1.9} />
          Shuffle avatar
        </button>
      </div>

      <Overline className="mb-2">Name</Overline>
      <input
        type="text"
        aria-label="Name"
        maxLength={100}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="What should we call you?"
        autoComplete="name"
        className="mb-[18px] w-full rounded-2xl bg-inset p-[14px] text-[15px] text-white placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-neon"
      />

      <Overline className="mb-2">Gender</Overline>
      <div className="mb-[18px] flex gap-2">
        {GENDERS.map((g) => {
          const active = gender === g
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGender(g)}
              aria-pressed={active}
              className={[
                'flex-1 min-h-touch rounded-full border py-[10px] text-center text-[13.5px] font-semibold transition-colors',
                active ? 'border-neon bg-neon text-white' : 'border-transparent bg-inset text-soft',
              ].join(' ')}
            >
              {genderLabel(g)}
            </button>
          )
        })}
      </div>

      <Overline className="mb-2">Measurements · optional</Overline>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            [`Weight (${unit})`, weight, setWeight],
            ['Height (cm)', height, setHeight],
            ['Age', age, setAge],
          ] as const
        ).map(([label, value, set], index) => (
          <label key={label} className="text-caption font-medium text-muted">
            {label}
            <input
              inputMode={index === 0 ? 'decimal' : 'numeric'}
              maxLength={8}
              value={value}
              onChange={(e) => set(e.target.value)}
              placeholder="–"
              className="mt-2 min-h-touch w-full rounded-control bg-inset px-3 text-base tnum text-white"
            />
          </label>
        ))}
      </div>
      {!canSave && name.trim() && gender && (
        <p role="alert" className="mt-2 text-caption text-danger">
          Use positive numbers and whole years and centimetres, or leave these fields blank.
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={!canSave}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-neon to-brand py-[17px] text-base font-bold text-white shadow-pill transition-transform active:scale-[0.99] disabled:bg-none disabled:bg-surface disabled:text-faint disabled:opacity-60 disabled:shadow-none"
      >
        {submitLabel}
      </button>
    </div>
  )
}
