import type { GymId } from '@/evolu/schema'
import type { MachinePatch } from '@/evolu/mutations'

export const controls = [
  ['seat', 'Seat', 'Height / position'],
  ['supports', 'Pads & supports', 'Backrest / pad setting'],
  ['rangeOfMotion', 'Range of motion', 'Start and stop marks'],
] as const

export const machineValues = (row: MachinePatch = {}) => ({
  gymId: row.gymId ?? '',
  seat: row.seat ?? '',
  supports: row.supports ?? '',
  rangeOfMotion: row.rangeOfMotion ?? '',
})
export type MachineValues = ReturnType<typeof machineValues>
export function machinePatch(values: MachineValues): MachinePatch {
  return {
    gymId: (values.gymId || null) as GymId | null,
    seat: values.seat.trim() || null,
    supports: values.supports.trim() || null,
    rangeOfMotion: values.rangeOfMotion.trim() || null,
  }
}
export function machineLabel(
  row: MachinePatch,
  gyms: readonly { id: string; name: string | null }[],
) {
  return [
    row.gymId ? (gyms.find((g) => g.id === row.gymId)?.name ?? 'Gym unavailable') : null,
    ...controls.map(([key, label]) => (row[key] ? label + ' ' + row[key] : null)),
  ]
    .filter(Boolean)
    .join(' · ')
}
