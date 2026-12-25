import { useEffect, useState, useMemo } from 'react'
import { useUnits } from '@/shared/units/UnitsContext'
import { useRepeatWorkout } from './useRepeatWorkout'
import { useWorkoutStart } from './useWorkoutStart'
import { useActiveWorkout, selectWorkout } from './useActiveWorkout'
import { clearSessionDrafts } from './logDraft'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import {
  Sparkles,
  ArrowRight,
  ClipboardList,
  Download,
  Library,
  Play,
  Repeat2,
  Trash2,
  User,
} from 'lucide-react'
import {
  activeWorkoutSession,
  latestPlan,
  completedSetsForSession,
  scopedFinishedSets,
  latestFinishedWorkout,
  recentExercises,
  sessionExercises,
  userProfile,
} from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { WorkoutSessionRow } from '@/evolu/rows'
import type { ExerciseId, ExercisePhotoId, ExerciseType, WorkoutSessionId } from '@/evolu/schema'
import {
  activeElapsedSec,
  formatDurationSec,
  isStaleAbandonedSession,
} from '@/shared/utils/workoutStats'
import { formatRelativeDay } from '@/shared/utils/dates'
import { Button } from '@/shared/components/Button'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { Divider } from '@/shared/components/Divider'
import { Overline } from '@/shared/components/Overline'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { IconTile } from '@/shared/components/IconTile'
import { ListRow } from '@/shared/components/ListRow'
import { SplitBar } from '@/shared/components/SplitBar'
import { ActionPill, FloatingAction } from '@/shared/components/FloatingAction'
import { Avatar } from '@/features/profile/Avatar'
import { narrowGender } from '@/features/profile/profile'
import { RecentExerciseCard } from '@/features/exercises/RecentExerciseCard'
import { useLastPerformanceIndex } from '@/features/exercises/useLastPerformanceIndex'
import { LastWorkoutCard } from './LastWorkoutCard'
import { WeeklyMomentumCard } from './WeeklyMomentumCard'
import { startOfWeek } from './weeklyMomentum'
import { muscleSplit7Days } from './weeklyStats'

export function TodayPage() {
  const navigate = useNavigate()
  const start = useWorkoutStart()
  const repeat = useRepeatWorkout()
  const plans = useQuery(latestPlan)
  const { unit, setUnit } = useUnits()
  const active = useActiveWorkout()
  const open = useQuery(activeWorkoutSession)
  const finished = useQuery(latestFinishedWorkout)
  const recent = useQuery(recentExercises)
  const now = new Date()
  const monday = startOfWeek(now)
  monday.setDate(monday.getDate() - 7)
  const startOfLastWeek = monday.toISOString()
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString()
  const weeklyQuery = useMemo(
    () => scopedFinishedSets({ start: startOfLastWeek, end: tomorrow }),
    [startOfLastWeek, tomorrow],
  )
  const weekSets = useQuery(weeklyQuery)
  const profile = useQuery(userProfile)[0]
  const ids = useMemo(() => recent.map((row) => row.id), [recent])
  const performanceIndex = useLastPerformanceIndex(ids)

  const handleStart = async () => {
    if (await start()) navigate('/workout')
  }

  const split = muscleSplit7Days(weekSets)
  const lastSession = finished[0] as WorkoutSessionRow | undefined

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })

  return (
    <>
      <div className="px-gutter pb-6 pt-3.5">
        <header className="mb-5 flex items-center justify-between">
          <div>
            <Overline>{today}</Overline>
            <h1 className="mt-1 text-[30px] font-bold leading-tight tracking-tight">Today</h1>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings/profile')}
            aria-label="Profile"
            className="flex h-touch w-touch flex-none items-center justify-center overflow-hidden rounded-full border border-white/10 bg-surface text-soft"
          >
            {profile?.avatarSeed ? (
              <Avatar
                seed={String(profile.avatarSeed)}
                gender={narrowGender(profile.gender)}
                size={48}
              />
            ) : (
              <User size={20} strokeWidth={1.75} />
            )}
          </button>
        </header>

        {open.length > 1 && (
          <section aria-label="Open workouts" className="mb-5">
            <Overline>Choose an open workout</Overline>
            {open.map((row) => (
              <button
                type="button"
                className="block min-h-touch w-full text-left text-sm text-soft"
                key={row.id}
                aria-pressed={row.id === active?.id}
                onClick={() => {
                  selectWorkout(row.id)
                  navigate('/workout')
                }}
              >
                {row.id === active?.id ? 'Current · ' : ''}
                {row.startedAt ? new Date(row.startedAt).toLocaleString() : 'Unknown date'} ·{' '}
                {row.status}
              </button>
            ))}
          </section>
        )}
        {active && <ActiveSession key={active.id} session={active} />}

        {!active && !lastSession && (
          <>
            <section className="relative mb-5 overflow-hidden rounded-3xl border border-accent/20 bg-gradient-to-br from-[#323470] to-surface p-5">
              <svg
                aria-hidden="true"
                viewBox="0 0 160 148"
                className="pointer-events-none absolute -right-4 -top-2 w-2/5 max-w-32 text-accent"
              >
                <g transform="rotate(-32 80 74)">
                  {[42, 55, 68, 81].map((r) => (
                    <circle
                      key={r}
                      cx="80"
                      cy="74"
                      r={r}
                      stroke="currentColor"
                      fill="none"
                      opacity=".2"
                    />
                  ))}
                  <rect x="11" y="69" width="138" height="10" rx="4" fill="currentColor" />
                  {[22, 38, 104, 121].map((x, i) => (
                    <rect
                      key={x}
                      x={x}
                      y={i === 0 || i === 3 ? 50 : 35}
                      width="15"
                      height={i === 0 || i === 3 ? 48 : 78}
                      rx="6"
                      fill={i === 0 || i === 3 ? '#7478ec' : '#d7dcff'}
                      stroke="#272955"
                      strokeWidth="2"
                    />
                  ))}
                </g>
              </svg>
              <h2 className="relative w-3/5 text-2xl font-bold leading-tight tracking-tight">
                Your first workout
              </h2>
              <p className="relative mb-5 mt-4 w-3/5 text-balance text-sm leading-5 text-soft">
                Log a set. Next time, see your numbers right beside it.
              </p>
              <div
                role="group"
                aria-label="Weight unit"
                className="relative flex gap-1 rounded-control bg-ink/60 p-1"
              >
                {(['kg', 'lb'] as const).map((u) => (
                  <button
                    type="button"
                    key={u}
                    onClick={() => setUnit(u)}
                    aria-pressed={unit === u}
                    className={`min-h-touch flex-1 rounded-xl font-semibold ${unit === u ? 'bg-accent text-ink' : 'text-soft'}`}
                  >
                    {u === 'kg' ? 'Kilograms' : 'Pounds'}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {!active && (
          <button
            type="button"
            className="mb-5 flex min-h-touch w-full items-center gap-3 rounded-control border border-accent/30 bg-accent/10 p-4 text-left"
            onClick={() => navigate('/coach')}
          >
            <Sparkles className="shrink-0 text-accent" size={21} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-white">Coach</span>
              <span className="text-sm text-soft">Plan a session · Check in · Weekly goals</span>
            </span>
            <ArrowRight size={19} className="text-accent" aria-hidden />
          </button>
        )}
        {!active && lastSession && (
          <section className="mb-5 rounded-3xl border border-accent/20 bg-gradient-to-br from-[#2b2e58] to-surface p-4">
            <Overline className="mb-3">
              Last workout ·{' '}
              {lastSession.startedAt ? formatRelativeDay(lastSession.startedAt) : '–'}
            </Overline>
            <LastWorkoutCard session={lastSession} />
            <button
              type="button"
              className="mt-4 flex min-h-touch w-full items-center justify-center gap-2 rounded-control bg-accent/15 text-control font-bold text-accent"
              onClick={async () => {
                if (await repeat(lastSession.id)) navigate('/workout')
              }}
            >
              <Repeat2 size={18} />
              Repeat workout
            </button>
          </section>
        )}
        {!active && plans.length > 0 && (
          <ListRow
            leading={
              <IconTile>
                <ClipboardList size={20} />
              </IconTile>
            }
            title={plans[0].name}
            meta="Latest plan · View routine"
            onClick={() => navigate('/plans/' + plans[0].id)}
          />
        )}
        {!active && !lastSession && (
          <div className="flex flex-col gap-3">
            <ListRow
              onClick={() => navigate('/library')}
              title="Explore exercises"
              meta="Search or add your own machine"
              leading={
                <IconTile>
                  <Library size={20} />
                </IconTile>
              }
            />
            <ListRow
              onClick={() => navigate('/settings?view=restore')}
              title="Restore data"
              meta="Use an existing backup"
              leading={
                <IconTile>
                  <Download size={20} />
                </IconTile>
              }
            />
          </div>
        )}
        {recent.length > 0 && (
          <>
            <Divider className="my-5" />
            <SectionHeader action={{ label: 'All', onClick: () => navigate('/library') }}>
              Recent exercises
            </SectionHeader>
            <div className="flex flex-col gap-[18px]">
              {recent.map((ex) => (
                <RecentExerciseCard
                  key={ex.id}
                  id={ex.id as ExerciseId}
                  name={String(ex.name)}
                  type={ex.type as ExerciseType}
                  bodyPart={ex.bodyPart as string | null}
                  primaryPhotoId={ex.primaryPhotoId as ExercisePhotoId | null}
                  summary={performanceIndex.get(ex.id as ExerciseId)}
                />
              ))}
            </div>
          </>
        )}

        {weekSets.length > 0 && (
          <>
            <Divider className="my-5" />
            <WeeklyMomentumCard sets={weekSets} />
          </>
        )}
        {split.length > 0 && (
          <>
            <Divider className="my-5" />
            <SectionHeader>Muscle split · 7 days</SectionHeader>
            <div className="flex flex-col gap-[10px]">
              {split.map((s) => (
                <SplitBar key={s.key} label={s.label} percent={s.percent} strong={s.strong} />
              ))}
            </div>
          </>
        )}
      </div>

      {!active && (
        <FloatingAction raised>
          <ActionPill
            label="Start workout"
            icon={<Play size={18} fill="currentColor" stroke="none" className="ml-[2px]" />}
            onClick={handleStart}
          />
        </FloatingAction>
      )}
    </>
  )
}

/**
 * The in-progress workout on Home. Normally a "Continue lifting" floating pill
 * with a live exercise count + (pause-aware) elapsed time. If the session was
 * left open for hours with nothing logged, it instead shows a flat stale
 * prompt (in-flow at the top of the page) offering a one-tap discard — so a
 * forgotten empty workout never ticks on forever.
 */
function ActiveSession({ session }: { session: WorkoutSessionRow }) {
  const navigate = useNavigate()
  const { discardWorkoutSession } = useBodyCacheMutations()
  const exercises = useQuery(sessionExercises(session.id))
  const completedSets = useQuery(completedSetsForSession(session.id as WorkoutSessionId))
  const [now, setNow] = useState(() => new Date().toISOString())
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), 1000)
    return () => clearInterval(t)
  }, [])

  const paused = session.status === 'paused'
  const elapsedSec = activeElapsedSec(session, now)
  const stale = isStaleAbandonedSession(elapsedSec, completedSets.length)

  const handleDiscard = () => {
    setConfirmDiscard(true)
  }

  const confirmTitle =
    completedSets.length > 0 ? 'Discard this workout?' : 'Discard this empty workout?'
  const confirmBody =
    completedSets.length > 0
      ? 'Everything you logged will be lost. This can’t be undone.'
      : undefined

  if (stale) {
    return (
      <>
        <div className="mb-7">
          <Overline className="mb-[10px]">
            Workout left open · {formatDurationSec(elapsedSec)}
          </Overline>
          <div className="mb-[6px] font-display text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-white">
            Still going?
          </div>
          <p className="mb-[18px] text-[13.5px] text-muted">
            Nothing was logged. Discard it, or jump back in.
          </p>
          <div className="flex gap-[10px]">
            <Button
              variant="secondary"
              className="flex-1 !py-[14px] text-[14.5px]"
              onClick={handleDiscard}
            >
              <Trash2 size={16} strokeWidth={1.85} />
              Discard
            </Button>
            <Button
              variant="primary"
              className="flex-[1.2] !py-[14px] text-[14.5px]"
              onClick={() => navigate('/workout')}
            >
              Resume
              <ArrowRight size={17} strokeWidth={2} />
            </Button>
          </div>
        </div>
        <Divider className="mb-5" />
        <ConfirmSheet
          open={confirmDiscard}
          title={confirmTitle}
          body={confirmBody}
          confirmLabel="Discard"
          confirmVariant="destructive"
          onConfirm={() => {
            discardWorkoutSession(session.id as WorkoutSessionId, () =>
              clearSessionDrafts(session.id),
            )
            setConfirmDiscard(false)
          }}
          onClose={() => setConfirmDiscard(false)}
        />
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => navigate('/workout')}
        className="mb-5 block w-full rounded-3xl border border-accent/20 bg-gradient-to-br from-[#323470] to-surface p-5 text-left"
      >
        <span className="flex items-center justify-between text-sm font-semibold text-soft">
          {paused ? 'Workout paused' : 'Workout in progress'}
          <ArrowRight size={20} />
        </span>
        <span className="my-2 block text-[38px] font-bold leading-tight tracking-tight tnum">
          {formatDurationSec(elapsedSec)}
        </span>
        <span className="block text-sm text-muted">
          {completedSets.length} {completedSets.length === 1 ? 'set' : 'sets'} logged
        </span>
        <span className="mt-3 block truncate border-t border-white/15 pt-3 font-semibold">
          {exercises.map((e) => e.exerciseName).join(' · ') || 'Add your first exercise'}
        </span>
      </button>
      <FloatingAction raised>
        <ActionPill
          label={paused ? 'Resume lifting' : 'Continue lifting'}
          sublabel={`${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'} · ${formatDurationSec(elapsedSec)}`}
          icon={<ArrowRight size={19} strokeWidth={1.9} />}
          onClick={() => navigate('/workout')}
        />
      </FloatingAction>
    </>
  )
}
