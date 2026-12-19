import { useEffect, useState } from 'react'
import { loadStarterCatalog, type StarterExercise } from './starterCatalog'

/** Keep the catalog in its own precached chunk. Local rows never depend on it. */
export function useStarterCatalog() {
  const [catalog, setCatalog] = useState<readonly StarterExercise[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void loadStarterCatalog().then(
      (entries) => {
        if (active) setCatalog(entries)
      },
      () => {
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
    }
  }, [attempt])
  const retry = () => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }
  return { catalog, failed, retry }
}
