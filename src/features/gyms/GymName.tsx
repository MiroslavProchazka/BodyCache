import { useQuery } from '@evolu/react'
import { allGyms } from '@/evolu/queries'
import type { GymId } from '@/evolu/schema'

export function GymName({ id }: { id: GymId }) {
  const row = useQuery(allGyms).find((g) => g.id === id)
  return (
    <span className="block truncate text-caption font-medium text-accent">
      {row?.name ?? 'Gym unavailable'}
    </span>
  )
}
