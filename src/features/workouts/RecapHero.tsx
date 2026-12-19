import { Clock, Layers } from 'lucide-react'
import type { WorkoutSessionRow } from '@/evolu/rows'
import { HeroStat } from '@/shared/components/HeroStat'
import { MetaChip, PrChip } from '@/shared/components/Chips'
import { finishedDurationSec, formatDurationSec } from '@/shared/utils/workoutStats'
import { useUnits } from '@/shared/units/UnitsContext'
import {
  activity,
  formatMetric,
  metricLabels,
  metrics,
  primaryMetric,
  type ProgressSet,
} from './progress'

export function RecapHero({
  session,
  sets,
  recordCount,
}: {
  session: WorkoutSessionRow
  sets: readonly ProgressSet[]
  recordCount: number
}) {
  const { unit } = useUnits()
  const totals = activity(sets)
  const key = primaryMetric(totals)
  const duration = finishedDurationSec(session)
  return (
    <HeroStat
      intro={metricLabels[key]}
      value={formatMetric(key, totals[key], unit)}
      size={40}
      chips={
        <>
          {duration != null && (
            <MetaChip icon={<Clock size={14} />}>{formatDurationSec(duration)} active</MetaChip>
          )}
          {metrics
            .filter((k) => k !== key && totals[k] > 0)
            .map((k) => (
              <MetaChip key={k} icon={k === 'sets' ? <Layers size={14} /> : undefined}>
                {formatMetric(k, totals[k], unit)}
                {k === 'seconds' ? ' timed' : ''}
              </MetaChip>
            ))}
          {recordCount > 0 && (
            <PrChip>
              {recordCount} {recordCount === 1 ? 'PR' : 'PRs'}
            </PrChip>
          )}
        </>
      }
    />
  )
}
