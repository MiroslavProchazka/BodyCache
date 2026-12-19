import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import type { Mnemonic } from '@evolu/common'
import { Cloud, CloudOff, Eraser, ChevronRight } from 'lucide-react'
import { relayEnabled, useEvolu } from '@/evolu/evolu'
import { allExercises, userProfile } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { ExerciseId } from '@/evolu/schema'
import { legacyExercises } from '@/features/exercises/legacyExercises'
import { Overline } from '@/shared/components/Overline'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { Divider } from '@/shared/components/Divider'
import { useToast } from '@/shared/components/Toast'
import { useUnits } from '@/shared/units/UnitsContext'
import { useRestTimer, REST_PRESETS } from '@/shared/rest/RestTimerContext'
import { formatDuration } from '@/shared/utils/units'
import { useOnlineStatus } from '@/shared/utils/useOnlineStatus'
import { Avatar } from '@/features/profile/Avatar'
import { formatProfileMeta, narrowGender } from '@/features/profile/profile'
import { parseRestoreMnemonic } from './mnemonic'
import { clearRestoreFlag, markJustRestored } from './restoreState'
import { DataRow } from './DataRow'
import { OfflineCard } from './OfflineCard'
import { TransferPanel } from './TransferPanel'

type SettingsConfirm =
  | { kind: 'restorePhrase'; mnemonic: Mnemonic }
  | { kind: 'resetPhrase' }
  | { kind: 'removeLegacy'; count: number }

/** Settings — storage status, display units, and data management. */
export function SettingsPage() {
  const [params] = useSearchParams()
  const restoring = params.get('view') === 'restore'
  const evolu = useEvolu()
  const { unit, setUnit } = useUnits()
  const { defaultSec, setDefaultSec } = useRestTimer()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const profile = useQuery(userProfile)[0]
  const { showToast } = useToast()
  const { softDeleteExercise } = useBodyCacheMutations()
  const [cleaning, setCleaning] = useState(false)
  const [confirm, setConfirm] = useState<SettingsConfirm | null>(null)

  // "Legacy" exercises are the old-design ones that render the purple muscle-map
  // placeholder because they have no demo photo/GIF. Removing them leaves only
  // the GIF-style entries.
  const exercises = useQuery(allExercises)
  const legacy = useMemo(() => legacyExercises(exercises), [exercises])
  const [currentMnemonic, setCurrentMnemonic] = useState('')
  const request = useRef(0)
  const showMnemonic = Boolean(currentMnemonic)
  const [mnemonicInput, setMnemonicInput] = useState('')
  const [mnemonicError, setMnemonicError] = useState('')
  const [mnemonicBusy, setMnemonicBusy] = useState<null | 'restore' | 'reset'>(null)

  useEffect(() => {
    const invalidate = () => {
      request.current++
    }
    const hide = () => {
      invalidate()
      setCurrentMnemonic('')
      setMnemonicInput('')
      setMnemonicError('')
      setConfirm((value) => (value?.kind === 'restorePhrase' ? null : value))
    }
    function onVisibilityChange() {
      if (document.hidden) hide()
    }
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      invalidate()
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])
  useEffect(() => {
    if (!currentMnemonic) return
    const timer = setTimeout(() => setCurrentMnemonic(''), 60000)
    return () => clearTimeout(timer)
  }, [currentMnemonic])
  const toggleMnemonic = async () => {
    const id = ++request.current
    if (showMnemonic) {
      setCurrentMnemonic('')
      return
    }
    try {
      const owner = await evolu.appOwner
      if (id !== request.current || document.hidden) return
      if (!owner.mnemonic) throw new Error()
      setCurrentMnemonic(owner.mnemonic)
    } catch {
      if (id === request.current) showToast('Unable to reveal recovery phrase')
    }
  }

  const copyMnemonic = async () => {
    if (!currentMnemonic) {
      showToast('Recovery phrase is not ready yet')
      return
    }
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard) {
        throw new Error('clipboard_unavailable')
      }
      await navigator.clipboard.writeText(currentMnemonic)
      showToast('Recovery phrase copied')
    } catch {
      showToast('Copy failed - copy the phrase manually')
    }
  }

  const handleMnemonicInputChange = (value: string) => {
    setMnemonicInput(value)
    if (mnemonicError) setMnemonicError('')
  }

  const restoreFromMnemonic = async () => {
    if (mnemonicBusy) return

    const id = ++request.current
    const owner = await evolu.appOwner.catch(() => null)
    if (id !== request.current || document.hidden) return
    if (!owner) {
      setMnemonicError('Could not verify the current owner.')
      return
    }
    const parsed = parseRestoreMnemonic(owner.mnemonic ?? '', mnemonicInput)
    if (!parsed.ok) {
      setMnemonicError(parsed.error)
      return
    }

    setMnemonicInput('')
    setCurrentMnemonic('')
    setConfirm({ kind: 'restorePhrase', mnemonic: parsed.value })
  }

  const confirmRestoreMnemonic = async (mnemonic: Mnemonic) => {
    setMnemonicBusy('restore')
    // Stamp before restore: `restoreAppOwner` reloads the app, and the boot
    // after reload reads this to show the "still syncing" banner.
    markJustRestored()
    try {
      await evolu.restoreAppOwner(mnemonic)
    } catch {
      // Restore didn't start — don't show the post-reload "syncing" banner.
      clearRestoreFlag()
      setMnemonicBusy(null)
      setMnemonicError('Restore failed. Check the phrase and try again.')
    }
  }

  const generateNewMnemonic = async () => {
    if (mnemonicBusy) return
    setConfirm({ kind: 'resetPhrase' })
  }

  const confirmGenerateNewMnemonic = async () => {
    setMnemonicBusy('reset')
    try {
      await evolu.resetAppOwner()
    } catch {
      setMnemonicBusy(null)
      showToast('Could not generate a new phrase')
    }
  }

  /**
   * Soft-delete the legacy (no-photo, purple-placeholder) exercises, keeping
   * only the GIF-style ones. Past workouts still render — the history queries
   * join on the exercise regardless of its `isDeleted` flag — and any of these
   * can be re-added with its animation from the starter library.
   */
  const removeLegacy = () => {
    if (cleaning || legacy.length === 0) return
    const n = legacy.length
    setConfirm({ kind: 'removeLegacy', count: n })
  }

  const confirmRemoveLegacy = (n: number) => {
    setCleaning(true)
    try {
      for (const e of legacy) softDeleteExercise(e.id as ExerciseId)
      showToast(`Removed ${n} exercise${n === 1 ? '' : 's'}`)
    } catch {
      showToast('Something went wrong')
    } finally {
      setCleaning(false)
    }
  }

  const confirmTitle =
    confirm?.kind === 'restorePhrase'
      ? 'Restore this recovery phrase?'
      : confirm?.kind === 'resetPhrase'
        ? 'Generate a new recovery phrase?'
        : confirm?.kind === 'removeLegacy'
          ? `Remove ${confirm.count} exercise${confirm.count === 1 ? '' : 's'} with no demo image?`
          : ''

  const confirmBody =
    confirm?.kind === 'restorePhrase'
      ? 'Back up your current workouts first. Switching owners replaces this local database. Only data available on the relay can return. Photos stay on this device.'
      : confirm?.kind === 'resetPhrase'
        ? 'Back up your workouts first. This replaces your local database with an empty one and reloads the app.'
        : confirm?.kind === 'removeLegacy'
          ? 'This also hides custom exercises without a photo. Previous workouts stay in your history.'
          : undefined

  const confirmLabel =
    confirm?.kind === 'restorePhrase'
      ? 'Restore phrase'
      : confirm?.kind === 'resetPhrase'
        ? 'Generate phrase'
        : 'Remove'

  const confirmSettingsAction = async () => {
    if (!confirm) return
    const action = confirm
    setConfirm(null)
    switch (action.kind) {
      case 'restorePhrase':
        await confirmRestoreMnemonic(action.mnemonic)
        break
      case 'resetPhrase':
        await confirmGenerateNewMnemonic()
        break
      case 'removeLegacy':
        confirmRemoveLegacy(action.count)
        break
    }
  }

  return (
    <div className="px-gutter pb-6 pt-3.5">
      <h1 className="mb-5 font-display text-[30px] font-bold tracking-[-0.02em] text-white">
        Settings
      </h1>

      {/* Profile — tap to edit name, body metrics and avatar. */}
      {profile ? (
        <button
          type="button"
          onClick={() => navigate('/settings/profile')}
          className="mb-6 flex w-full rounded-control bg-surface p-4 items-center gap-[13px] text-left transition-transform active:scale-[0.99]"
        >
          <Avatar
            seed={profile.avatarSeed ?? profile.id}
            gender={narrowGender(profile.gender)}
            size={52}
            className="flex-none"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[16px] font-semibold text-white">{profile.name}</div>
            <div className="mt-[2px] truncate text-[12.5px] text-muted">
              {formatProfileMeta(profile, unit)}
            </div>
          </div>
          <ChevronRight size={18} strokeWidth={1.75} className="flex-none text-faint" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => navigate('/settings/profile')}
          className="mb-6 flex min-h-touch w-full items-center justify-between rounded-control bg-surface p-4 text-left"
        >
          <span className="font-semibold">
            Create profile <span className="ml-1 text-caption text-muted">Optional</span>
          </span>
          <ChevronRight size={18} />
        </button>
      )}

      {/* Device connectivity cannot confirm relay delivery. */}
      <SyncStatusCard online={online} />
      <OfflineCard online={online} />

      <Divider className="mb-6" />
      {restoring && (
        <div className="mb-6">
          <TransferPanel />
        </div>
      )}

      <Overline className="mb-[10px]">Units</Overline>
      <div className="mb-6 flex rounded-full bg-inset p-1">
        <Segment label="Kilograms" active={unit === 'kg'} onClick={() => setUnit('kg')} />
        <Segment label="Pounds" active={unit === 'lb'} onClick={() => setUnit('lb')} />
      </div>

      <Overline className="mb-[10px]">Default rest timer</Overline>
      <div className="mb-6 flex gap-1 rounded-full bg-inset p-1">
        {REST_PRESETS.map((sec) => (
          <Segment
            key={sec}
            label={formatDuration(sec)}
            active={defaultSec === sec}
            onClick={() => setDefaultSec(sec)}
          />
        ))}
      </div>

      {!restoring && (
        <>
          <Divider className="mb-6" />
          <TransferPanel />
        </>
      )}

      <details
        className="my-4 border-y border-divider"
        onToggle={(event) => {
          if (!event.currentTarget.open) {
            request.current++
            setCurrentMnemonic('')
            setMnemonicInput('')
            setMnemonicError('')
            setConfirm((value) => (value?.kind === 'restorePhrase' ? null : value))
          }
        }}
      >
        <summary className="cursor-pointer min-h-touch py-4 text-control font-semibold">
          Recovery phrase
        </summary>
        <div className="mb-6">
          <p className="text-[13px] leading-relaxed text-muted">
            Keep your phrase private. It hides after a minute. Copying leaves it on the clipboard,
            where other apps may read it.
          </p>

          <div className="mt-3 rounded-[14px] border border-white/[0.08] bg-inset p-3">
            {showMnemonic ? (
              <p className="select-text break-words font-mono text-[13px] leading-relaxed text-soft">
                {currentMnemonic}
              </p>
            ) : (
              <p className="text-[12.5px] text-faint">
                Hidden for safety. Reveal it only when you need to restore another device.
              </p>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleMnemonic}
              className="min-h-touch rounded-[12px] border border-white/[0.09] bg-inset px-3 py-[10px] text-[13.5px] font-semibold text-soft disabled:opacity-50"
            >
              {showMnemonic ? 'Hide phrase' : 'Reveal phrase'}
            </button>
            <button
              type="button"
              onClick={copyMnemonic}
              disabled={!showMnemonic}
              className="min-h-touch rounded-[12px] border border-neon/30 bg-neon/10 px-3 py-[10px] text-[13.5px] font-semibold text-accent disabled:opacity-50"
            >
              Copy phrase
            </button>
          </div>

          {relayEnabled ? (
            <div className="mt-4 border-t border-white/[0.06] pt-4">
              <label
                htmlFor="mnemonic-restore"
                className="mb-2 block text-[12px] font-semibold text-faint"
              >
                Restore from phrase
              </label>
              <textarea
                id="mnemonic-restore"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={mnemonicInput}
                onChange={(e) => handleMnemonicInputChange(e.target.value)}
                rows={2}
                placeholder="word1 word2 ... word12"
                className="w-full rounded-[12px] border border-white/[0.08] bg-inset px-3 py-[10px] text-base leading-relaxed text-soft placeholder:text-faint"
              />
              {mnemonicError ? (
                <p className="mt-2 text-[12px] font-medium text-[#F5B45A]">{mnemonicError}</p>
              ) : null}

              <button
                type="button"
                onClick={restoreFromMnemonic}
                disabled={mnemonicBusy !== null || !mnemonicInput.trim()}
                className="mt-3 w-full rounded-full bg-gradient-to-br from-neon to-brand px-4 py-[12px] text-[13.5px] font-semibold text-white disabled:opacity-50"
              >
                {mnemonicBusy === 'restore' ? 'Restoring...' : 'Restore phrase'}
              </button>

              <p className="mt-3 text-[12px] leading-relaxed text-faint">
                Restoring from a phrase requires a relay. Photos are local. Use a file backup to
                transfer them.
              </p>
            </div>
          ) : (
            <p className="mt-3 text-caption text-muted">
              Sync is disabled. Restore from a file instead.
            </p>
          )}

          <button
            type="button"
            onClick={generateNewMnemonic}
            disabled={mnemonicBusy !== null}
            className="mt-3 w-full rounded-[12px] border border-white/[0.09] bg-transparent px-4 py-[11px] text-[13px] font-semibold text-faint disabled:opacity-50"
          >
            {mnemonicBusy === 'reset' ? 'Generating...' : 'Generate new phrase'}
          </button>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer min-h-touch py-3 text-control font-semibold">
          Library cleanup
        </summary>
        <div className="flex flex-col">
          <DataRow
            Icon={Eraser}
            label={
              legacy.length > 0
                ? `Remove ${legacy.length} exercise${legacy.length === 1 ? '' : 's'} without photos`
                : 'No photo-free exercises to clean up'
            }
            loading={cleaning}
            disabled={cleaning || legacy.length === 0}
            onClick={removeLegacy}
            last
          />
        </div>
        <p className="mt-[10px] text-[12px] leading-relaxed text-faint">
          Excludes exercises with a gym or machine settings. Includes other custom exercises without
          photos. Removing them hides them from your library. Past workouts are kept.
        </p>
      </details>

      <ConfirmSheet
        open={confirm !== null}
        title={confirmTitle}
        body={confirmBody}
        confirmLabel={confirmLabel}
        confirmVariant="destructive"
        onConfirm={confirmSettingsAction}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

function SyncStatusCard({ online }: { online: boolean }) {
  const Icon = relayEnabled && online ? Cloud : CloudOff
  return (
    <div className="mb-6 flex items-center gap-3">
      <Icon aria-hidden size={22} className="shrink-0 text-muted" />
      <div>
        <p className="font-semibold text-white">Saved on this device</p>
        <p className="text-caption text-muted">
          {!relayEnabled
            ? 'Sync disabled'
            : online
              ? 'Sync enabled · delivery unconfirmed'
              : 'Offline · sync enabled'}{' '}
          · Photos stay local
        </p>
      </div>
    </div>
  )
}

function Segment({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        'flex-1 min-h-touch rounded-full py-[11px] text-[14.5px] font-semibold transition-colors',
        active ? 'bg-accent text-ink' : 'bg-transparent text-muted',
      ].join(' ')}
    >
      {label}
    </button>
  )
}
