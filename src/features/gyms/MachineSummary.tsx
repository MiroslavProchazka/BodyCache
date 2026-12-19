import { useQuery } from '@evolu/react'
import { exerciseById, allGyms } from '@/evolu/queries'
import type { ExerciseId } from '@/evolu/schema'
import { machineLabel } from './machine'

export function MachineSummary({ exerciseId }: { exerciseId: ExerciseId }) {
  const row = useQuery(exerciseById(exerciseId))[0]
  const gyms = useQuery(allGyms)
  const text = row && machineLabel(row, gyms)
  return text ? (
    <p className="mb-3 break-words rounded-control bg-inset px-3 py-2 text-caption font-medium text-soft">
      {text}
    </p>
  ) : null
}
