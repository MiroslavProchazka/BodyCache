import { useState } from 'react'
import { useStartWorkoutFromPlan } from './useStartWorkoutFromPlan'
import { useActiveWorkout } from '@/features/workouts/useActiveWorkout'
import { useToast } from '@/shared/components/Toast'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@evolu/react'
import { Plus, Play, RotateCcw, ClipboardList } from 'lucide-react'
import { activePlans, archivedPlans, planExercises, planSetsForPlan } from '@/evolu/queries'
import { useBodyCacheMutations } from '@/evolu/mutations'
import type { PlanRow } from '@/evolu/rows'
import type { PlanId } from '@/evolu/schema'
import { ListRow } from '@/shared/components/ListRow'
import { Overline } from '@/shared/components/Overline'
import { ActionPill, FloatingAction } from '@/shared/components/FloatingAction'
import { PlanIconTile } from './planIcon'

/**
 * The plan library: the saved routines the user builds before the gym, as flat
 * rows that open to the plan. Creating a plan makes the row immediately and
 * drops into the editor (Hevy-style build flow); the primary action is a
 * floating "New plan" pill.
 */
export function PlanLibraryPage() {
  const navigate = useNavigate()
  const active = useQuery(activePlans)
  const archived = useQuery(archivedPlans)
  const [showArchived, setArchived] = useState(false)
  const [query, setQuery] = useState('')
  const { showToast } = useToast()
  const plans = showArchived ? archived : active
  const filtered = plans.filter((plan) =>
    [plan.name, plan.notes].some((text) =>
      text?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  )
  const { createPlan } = useBodyCacheMutations()

  const handleCreate = () => {
    const created = createPlan({ name: 'New plan' })
    if (!created.ok) return showToast('Could not create plan')
    navigate(`/plans/${created.value.id}/edit`)
  }

  return (
    <>
      <div className="px-gutter pb-6 pt-3.5">
        <h1 className="mb-5 text-3xl font-bold tracking-tight">Plans</h1>
        {(archived.length > 0 || showArchived) && (
          <div className="mb-4 flex gap-1 rounded-control bg-surface p-1">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={showArchived === value}
                className={`min-h-touch flex-1 rounded-xl text-sm font-semibold ${showArchived === value ? 'bg-accent text-ink' : 'text-muted'}`}
                onClick={() => {
                  setArchived(value)
                  setQuery('')
                }}
              >
                {value ? 'Archived' : 'Active'} · {value ? archived.length : active.length}
              </button>
            ))}
          </div>
        )}
        {plans.length > 0 && (
          <input
            type="search"
            aria-label="Search plans"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search names or notes"
            className="mb-4 min-h-touch w-full rounded-control border border-divider bg-surface px-4 text-base placeholder:text-faint"
          />
        )}
        {plans.length === 0 ? (
          <div className="rounded-3xl bg-gradient-to-br from-[#292d53] to-surface p-5">
            <ClipboardList size={32} className="mb-5 text-accent" />
            <h2 className="mb-2 text-xl font-bold">
              {showArchived ? 'No archived plans' : 'Build your routine'}
            </h2>
            <p className="text-sm leading-6 text-muted">
              {showArchived
                ? 'Plans you archive stay here until you restore them.'
                : 'Choose your exercises once. Add target sets and pair exercises into supersets, then start the whole routine in one tap.'}
            </p>
          </div>
        ) : !filtered.length ? (
          <p className="text-sm text-muted" role="status">
            No matching plans.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <Overline>
              {filtered.length} {filtered.length === 1 ? 'routine' : 'routines'}
            </Overline>
            {filtered.map((plan) => (
              <PlanRowView key={plan.id} plan={plan as PlanRow} />
            ))}
          </div>
        )}
      </div>

      <FloatingAction raised>
        <ActionPill
          label="New plan"
          icon={<Plus size={19} strokeWidth={2} />}
          onClick={handleCreate}
        />
      </FloatingAction>
    </>
  )
}

function PlanRowView({ plan }: { plan: PlanRow }) {
  const navigate = useNavigate()
  const exercises = useQuery(planExercises(plan.id as PlanId))
  const sets = useQuery(planSetsForPlan(plan.id as PlanId))
  const active = useActiveWorkout()
  const start = useStartWorkoutFromPlan()
  const { restorePlan } = useBodyCacheMutations()
  const { showToast } = useToast()
  const archived = plan.status === 'archived'
  const edit = () => navigate(`/plans/${plan.id}/edit`)
  async function launch() {
    if (archived) {
      const result = restorePlan(plan.id)
      showToast(result.ok ? 'Plan restored' : 'Could not restore plan')
    } else if (!exercises.length) edit()
    else if (await start(plan.id)) navigate('/workout')
  }
  return (
    <article className="rounded-3xl border border-divider bg-surface p-4">
      <ListRow
        onClick={() => navigate(`/plans/${plan.id}`)}
        titleClassName="text-lg"
        leading={<PlanIconTile icon={plan.icon} />}
        title={plan.name}
        meta={`${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'} · ${sets.length} target ${sets.length === 1 ? 'set' : 'sets'}`}
      />
      {exercises.length > 0 && (
        <p className="mt-3 line-clamp-2 break-words text-sm leading-6 text-muted">
          {exercises.map((e) => e.exerciseName).join(' · ')}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        {exercises.length > 0 && !archived && (
          <button
            type="button"
            onClick={edit}
            className="min-h-touch flex-1 rounded-control bg-inset px-3 text-control font-semibold"
          >
            Edit
          </button>
        )}
        <button
          type="button"
          className="flex min-h-touch flex-[2] items-center justify-center gap-2 rounded-control bg-accent/15 px-3 text-control font-bold text-accent"
          onClick={active && !archived && exercises.length ? () => navigate('/workout') : launch}
        >
          {archived ? (
            <RotateCcw size={16} />
          ) : !exercises.length ? (
            <Plus size={16} />
          ) : (
            <Play size={16} />
          )}
          {archived
            ? 'Restore plan'
            : !exercises.length
              ? 'Add exercises'
              : active
                ? 'Open workout'
                : 'Start plan'}
        </button>
      </div>
    </article>
  )
}
