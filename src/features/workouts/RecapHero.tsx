import type { ComponentType } from 'react'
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

const recordLabel = (n: number) => n + (n === 1 ? ' PR' : ' PRs')

export function RecapHero({
  session,
  sets,
  recordCount,
  RecordNumber,
}: {
  session: WorkoutSessionRow
  sets: readonly ProgressSet[]
  recordCount: number
  RecordNumber?: ComponentType<{ value: number; format: typeof recordLabel }>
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
              <span className="sr-only">
                {recordCount} {recordCount === 1 ? 'personal record' : 'personal records'}
              </span>
              <span aria-hidden="true">
                {RecordNumber ? (
                  <RecordNumber value={recordCount} format={recordLabel} />
                ) : (
                  recordLabel(recordCount)
                )}
              </span>
            </PrChip>
          )}
        </>
      }
    />
  )
}
