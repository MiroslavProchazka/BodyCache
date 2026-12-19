import { useMemo } from 'react'
import { BodyMap } from '../exercises/BodyMap'
import { muscleWorkload } from './muscleWorkload'
import type { ProgressSet } from './progress'

export function MuscleWorkload({ sets }: { sets: readonly ProgressSet[] }) {
  const { levels, ranking, count, mapped } = useMemo(() => muscleWorkload(sets), [sets])
  if (!count) return null
  return (
    <section aria-labelledby="muscle-workload" className="mt-6 rounded-control bg-surface p-4">
      <h2 id="muscle-workload" className="text-xl font-bold tracking-tight">
        Muscle workload
      </h2>
      <p className="mt-1 text-sm text-muted">
        {mapped} of {count} completed working {count === 1 ? 'set' : 'sets'} mapped. Warm-ups
        excluded.
      </p>
      {mapped > 0 ? (
        <>
          <div className="my-4 flex justify-center" aria-hidden="true">
            <BodyMap levels={levels} captions fw={94} />
          </div>
          <table className="tnum w-full text-right text-sm">
            <caption className="sr-only">Estimated workload by muscle, highest first</caption>
            <thead className="text-muted">
              <tr>
                <th scope="col" className="text-left">
                  Muscle
                </th>
                <th scope="col">Direct sets</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map(({ label, muscle, points, direct }) => (
                <tr key={muscle} className="border-t border-divider">
                  <th scope="row" className="py-2 text-left font-semibold">
                    {label}
                  </th>
                  <td>{direct}</td>
                  <td className="font-bold text-accent">{points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-muted">
            Each set adds 1 point to its main muscle and 0.4 to each secondary muscle, estimated
            from exercise name and body part. Brighter areas have more points in this period. Load
            and duration do not affect the score.
          </p>
        </>
      ) : null}
      {mapped < count && (
        <p className="mt-2 text-sm text-muted">
          Sets without a specific muscle target, such as cardio, stay off the map.
        </p>
      )}
    </section>
  )
}
