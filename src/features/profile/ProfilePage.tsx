import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { ChevronLeft } from 'lucide-react'
import { userProfile } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { ProfileId } from '@/evolu/schema'
import { CircleButton } from '@/shared/components/CircleButton'
import { useToast } from '@/shared/components/Toast'
import { narrowGender } from './profile'
import { ProfileForm, type ProfileFormValues } from './ProfileForm'

/** Profiles are optional. Creating one never blocks logging or recovery. */
export function ProfilePage() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { createProfile, updateProfile } = useBodyCacheMutations()
  const profile = useQuery(userProfile)[0]

  const handleSubmit = (values: ProfileFormValues) => {
    const saved = profile ? updateProfile(profile.id as ProfileId, values) : createProfile(values)
    if (!saved.ok) return showToast('Check the profile fields and try again')
    showToast(profile ? 'Profile updated' : 'Profile created')
    navigate('/settings')
  }

  return (
    <div className="px-[22px] pb-[60px] pt-[14px]">
      <header className="mb-6 flex items-center gap-3">
        <CircleButton onClick={() => navigate('/settings')} label="Back">
          <ChevronLeft size={18} strokeWidth={1.75} />
        </CircleButton>
        <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-semibold tracking-[-0.02em] text-white">
          {profile ? 'Edit profile' : 'Create profile'}
        </h1>
        {profile && (
          <button
            type="button"
            onClick={() => navigate('/settings/avatar')}
            className="flex-none text-[13px] font-semibold text-accent"
          >
            Avatar
          </button>
        )}
      </header>
      <ProfileForm
        submitLabel="Save profile"
        onSubmit={handleSubmit}
        initial={
          profile
            ? {
                name: profile.name ?? '',
                gender: narrowGender(profile.gender),
                weightKg: profile.weightKg ?? undefined,
                heightCm: profile.heightCm ?? undefined,
                age: profile.age ?? undefined,
                avatarSeed: profile.avatarSeed ?? undefined,
              }
            : undefined
        }
      />
    </div>
  )
}
