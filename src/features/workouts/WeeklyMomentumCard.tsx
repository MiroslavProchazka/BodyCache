import type { ReactNode } from 'react'
import type { FinishedSessionSetRow } from '@/evolu/rows'
import { HeroStat } from '@/shared/components/HeroStat'
import { BarWeek, type BarWeekDay } from '@/shared/components/BarWeek'
import { PrChip, StreakChip, TrendChip } from '@/shared/components/Chips'
import { formatVolume } from '@/shared/utils/units'
import { useUnits } from '@/shared/units/UnitsContext'
import { weeklyMomentum } from './weeklyMomentum'
import { prsThisWeek, weekOverWeek } from './weeklyStats'

// Today passes two calendar weeks plus prior records for the PR comparison.
export function WeeklyMomentumCard({ sets }: { sets: readonly FinishedSessionSetRow[] }) {
  const { unit } = useUnits()
  const week = weeklyMomentum(sets)
  const wow = weekOverWeek(sets)
  const prCount = prsThisWeek(sets)

  const days: BarWeekDay[] = week.days.map((d) => ({
    label: d.label,
    value: d.volumeKg,
    active: d.active,
    isToday: d.isToday,
  }))

  if (!week.activeDays) return null
  const chips: ReactNode[] = []
  if (wow.pct != null) {
    chips.push(
      <TrendChip key="wow" dir={wow.pct < 0 ? 'down' : 'up'}>
        {`${wow.pct > 0 ? '+' : ''}${wow.pct}% vs last week`}
      </TrendChip>,
    )
  }
  if (prCount > 0) {
    chips.push(<PrChip key="pr">{`${prCount} PR${prCount === 1 ? '' : 's'}`}</PrChip>)
  }
  if (week.totalKg > 0) {
    chips.push(
      <StreakChip key="streak">
        {`${week.activeDays} ${week.activeDays === 1 ? 'day' : 'days'}`}
      </StreakChip>,
    )
  }

  return (
    <section className="mb-7">
      <HeroStat
        intro={week.totalKg > 0 ? 'This week you’ve lifted' : 'This week'}
        value={week.totalKg > 0 ? formatVolume(week.totalKg, unit) : week.activeDays}
        unit={week.totalKg > 0 ? unit : week.activeDays === 1 ? 'active day' : 'active days'}
        chips={chips.length > 0 ? chips : undefined}
      />
      <BarWeek days={days} className="mt-7" />
    </section>
  )
}
