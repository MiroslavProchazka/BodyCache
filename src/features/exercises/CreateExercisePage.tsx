import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Camera, Check, ChevronLeft, X } from 'lucide-react'
import { useQuery } from '@evolu/react'
import { allGyms } from '@/evolu/queries'
import { machinePatch, machineValues } from '@/features/gyms/machine'
import { MachineFields } from '@/features/gyms/MachineSetup'
import { evolu } from '@/evolu/evolu'
import { planExercises } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import {
  BODY_PARTS,
  EQUIPMENT,
  type BodyPart,
  type Equipment,
  type PlanId,
  type WorkoutSessionId,
} from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { Overline } from '@/shared/components/Overline'
import { ActionPill, FloatingAction } from '@/shared/components/FloatingAction'
import { humanize } from '@/shared/utils/bodyParts'
import { nextOrderIndex } from '@/features/plans/planToSession'
import { storePhoto } from '@/shared/utils/photos'

/**
 * Create a reusable exercise. Photo-first: the capture/upload control leads, so
 * you recognise the machine next time. Created exercises default to the
 * strength (weight × reps) type — the common gym-machine case.
 */
export function CreateExercisePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const gyms = useQuery(allGyms)
  const gym = gyms.find((g) => g.id === searchParams.get('gym'))
  const [values, setValues] = useState(() => machineValues({ gymId: gym?.id }))
  const sessionId = searchParams.get('session') as WorkoutSessionId | null
  // When launched from a plan's exercise picker, the new exercise is appended
  // to that plan and we return to its editor.
  const planId = searchParams.get('plan') as PlanId | null
  const { createExercise, addExercisePhoto, setPrimaryPhoto, addExerciseToPlan } =
    useBodyCacheMutations()
  const fileRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [bodyPart, setBodyPart] = useState<BodyPart | ''>('')
  const [equipment, setEquipment] = useState<Equipment | ''>(gym ? 'machine' : '')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const canSave = name.trim().length > 0 && !saving
  const goBack = () =>
    navigate(
      planId
        ? `/plans/${planId}/add-exercise`
        : sessionId
          ? '/workout/add'
          : gym
            ? '/library/gyms?gym=' + gym.id
            : '/library',
    )

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )

  const onPickPhoto = (file: File | null) => {
    setPhotoFile(file)
    setPreviewUrl(file ? URL.createObjectURL(file) : null)
  }

  const handleSubmit = async () => {
    if (!canSave) return
    setSaving(true)
    setError('')
    try {
      const existing = planId ? await evolu.loadQuery(planExercises(planId)) : []
      const stored = photoFile ? await storePhoto(photoFile) : null
      const result = createExercise({
        ...machinePatch(values),
        name: name.trim(),
        notes: notes.trim() || null,
        type: 'strength',
        bodyPart: bodyPart || null,
        equipment: equipment || null,
      })
      if (!result.ok) {
        setError('Could not save this exercise. Check its name and notes.')
        setSaving(false)
        return
      }
      const exerciseId = result.value.id

      if (stored) {
        const photo = addExercisePhoto(exerciseId, {
          localUri: stored.ref,
          thumbnailUri: stored.thumbnailRef,
        })
        if (!photo.ok || !setPrimaryPhoto(exerciseId, photo.value.id).ok) {
          setError('Could not attach the photo. Try a different image.')
          setSaving(false)
          return
        }
      }

      // From a plan: append to the plan and return to its editor. From the
      // workout picker: jump straight into logging. Otherwise land on the
      // exercise's detail page. Navigation unmounts this page, so we don't
      // reset `saving` on the happy path.
      if (planId) {
        if (!addExerciseToPlan(planId, exerciseId, nextOrderIndex(existing)).ok) {
          setError('Could not add this exercise to the plan.')
          setSaving(false)
          return
        }
        navigate(`/plans/${planId}/edit`, { replace: true })
        return
      }
      navigate(
        sessionId
          ? `/workout/log/${exerciseId}`
          : `/library/${exerciseId}` + (values.gymId ? '?gym=' + values.gymId : ''),
        {
          replace: true,
        },
      )
    } catch {
      setError('Could not save. Check the photo and your storage, then try again.')
      setSaving(false)
    }
  }

  return (
    <>
      <div className="px-gutter pb-6 pt-3.5">
        <header className="mb-[22px] flex items-center gap-3">
          <CircleButton
            onClick={goBack}
            label={planId ? 'Back to plan' : sessionId ? 'Back to workout' : 'Back to library'}
          >
            <ChevronLeft size={18} strokeWidth={1.75} />
          </CircleButton>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-white">
            New exercise
          </h1>
        </header>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onPickPhoto(e.target.files?.[0] ?? null)}
        />
        {previewUrl ? (
          <div
            className="relative mb-[18px] h-[150px] w-full overflow-hidden"
            style={{ borderRadius: '20px' }}
          >
            <img src={previewUrl} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onPickPhoto(null)}
              aria-label="Remove photo"
              className="absolute right-2 top-2 grid size-touch place-items-center rounded-full bg-black/60 text-white"
            >
              <X size={18} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mb-[18px] flex h-[150px] w-full flex-col items-center justify-center gap-[10px] border-[1.5px] border-dashed border-white/[0.18] bg-surface"
            style={{ borderRadius: '20px' }}
          >
            <div className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-inset text-accent">
              <Camera size={26} strokeWidth={1.75} />
            </div>
            <div className="text-[14.5px] font-semibold text-soft">Add a photo of the machine</div>
            <div className="text-xs text-faint">Helps you recognise it next time</div>
          </button>
        )}

        <Overline className="mb-2">Name</Overline>
        <input
          type="text"
          maxLength={1000}
          aria-label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Chest Press Machine"
          autoFocus
          className="mb-[18px] w-full rounded-2xl bg-inset p-[14px] text-base text-white placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-neon"
        />

        <Overline className="mb-[10px]">Body part</Overline>
        <SelectChips
          options={BODY_PARTS}
          value={bodyPart}
          onChange={(v) => setBodyPart((v === bodyPart ? '' : v) as BodyPart | '')}
        />

        <div className="h-[18px]" />

        <Overline className="mb-[10px]">Equipment</Overline>
        <SelectChips
          options={EQUIPMENT}
          value={equipment}
          onChange={(v) => setEquipment((v === equipment ? '' : v) as Equipment | '')}
        />
        <details
          open={!!gym || equipment === 'machine'}
          className="mt-5 rounded-control bg-surface px-3 pb-2"
        >
          <summary className="cursor-pointer py-3 text-sm font-semibold text-accent">
            Machine setup (optional)
          </summary>
          <MachineFields value={values} onChange={setValues} />
        </details>
        <label className="mt-5 block text-caption font-semibold text-soft">
          My notes (optional)
          <textarea
            maxLength={1000}
            rows={2}
            placeholder="Personal notes…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-2 block w-full rounded-control bg-inset p-3 text-base font-normal text-white placeholder:text-faint"
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 text-caption text-danger">
            {error}
          </p>
        )}
      </div>

      <FloatingAction>
        <ActionPill
          label={saving ? 'Saving…' : 'Save exercise'}
          icon={<Check size={19} strokeWidth={2} />}
          onClick={handleSubmit}
          className={!canSave ? 'pointer-events-none opacity-60 grayscale' : ''}
        />
      </FloatingAction>
    </>
  )
}

/** Single-select pill group (deselect by tapping the active chip). */
function SelectChips({
  options,
  value,
  onChange,
}: {
  options: readonly string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = value === opt
        return (
          <button
            key={opt}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt)}
            className={[
              'min-h-touch rounded-full border px-[15px] py-[9px] text-[13.5px] font-semibold transition-colors',
              active ? 'border-accent bg-accent text-ink' : 'border-transparent bg-inset text-soft',
            ].join(' ')}
          >
            {humanize(opt)}
          </button>
        )
      })}
    </div>
  )
}
