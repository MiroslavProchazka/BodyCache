// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HistoryPage } from './HistoryPage'
import { FinishPage } from './FinishPage'

const data = vi.hoisted(() => {
  const now = new Date()
  const monthAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 35)
  const sessions = [now, monthAgo].map((date, i) => ({
    id: String(i),
    startedAt: date.toISOString(),
    pausedTotalSec: 600,
  }))
  const sets = sessions.map((session, i) => ({
    id: 's' + i,
    sessionId: session.id,
    sessionStartedAt: session.startedAt,
    exerciseId: 'press',
    exerciseName: 'Press',
    exerciseType: 'strength',
    weightKg: 50 - i * 5,
    reps: 5,
    bodyPart: 'chest',
  }))
  return {
    finishedWorkoutSessions: sessions,
    finishedSessionSets: [
      ...sets,
      {
        ...sets[0],
        id: 'run',
        exerciseId: 'run',
        exerciseName: 'Run',
        bodyPart: 'cardio',
        exerciseType: 'distance',
        weightKg: null,
        reps: null,
        distanceMeters: 1500,
        durationSec: 600,
      },
    ],
  }
})
vi.mock('@/evolu/queries', () => ({
  finishedWorkout: () => data.finishedWorkoutSessions,
  progressSessions: ({ start, end }: { start?: string; end?: string }) =>
    data.finishedWorkoutSessions.filter(
      (session) => (!start || session.startedAt >= start) && (!end || session.startedAt < end),
    ),
  scopedFinishedSets: () => data.finishedSessionSets,
  progressExercises: [
    { id: 'press', name: 'Press' },
    { id: 'run', name: 'Run' },
  ],
}))
vi.mock('@evolu/react', () => ({ useQuery: (rows: unknown) => rows }))
vi.mock('@/shared/units/UnitsContext', () => ({ useUnits: () => ({ unit: 'kg' }) }))

describe('Progress and workout recap', () => {
  afterEach(cleanup)
  it('starts on 28 calendar days and describes the workload without relying on colour', () => {
    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>,
    )
    expect((screen.getByLabelText('Period') as HTMLSelectElement).value).toBe('28')
    const map = within(screen.getByRole('region', { name: 'Muscle workload' }))
    expect(map.getByText(/1 of 2 completed working sets mapped/)).toBeTruthy()
    expect(map.getByRole('row', { name: 'Chest 1 1' })).toBeTruthy()
    expect(map.getByRole('row', { name: 'Triceps 0 0.4' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: '0' } })
    expect(map.getByRole('row', { name: 'Chest 2 2' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Exercise'), { target: { value: 'run' } })
    expect(map.queryByRole('table')).toBeNull()
    expect(map.getByText(/without a specific muscle target/)).toBeTruthy()
  })
  it('keeps historical records when filtering dates, then scopes the trend and list to an exercise', () => {
    render(
      <MemoryRouter initialEntries={['/?days=0']}>
        <HistoryPage />
      </MemoryRouter>,
    )
    const trend = within(screen.getByRole('region', { name: 'Training trend' }))
    expect(trend.getByText('+25 kg vs previous workout')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: '7' } })
    expect(screen.getByText('PR · Press')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Exercise'), { target: { value: 'run' } })
    expect(screen.queryByText('PR · Press')).toBeNull()
    expect(screen.getByRole('button', { name: /Run.*1.5 km.*10:00/ })).toBeTruthy()
    expect(screen.queryByText('Volume lifted')).toBeNull()
  })
  it('opens the completed session for corrections and compares it against its previous best set', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/workout/finish', state: { sessionId: '0' } }]}>
        <Routes>
          <Route path="/workout/finish" element={<FinishPage />} />
          <Route path="/history/0/edit" element={<p>Correct sets</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Last time 45 kg × 5 · +5 kg')).toBeTruthy()
    expect(screen.getByText('First performance')).toBeTruthy()
    expect(screen.getByText('1 personal record').classList.contains('sr-only')).toBe(true)
    const visual = screen.getByText('1 personal record').nextElementSibling
    expect(visual?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit workout' }))
    expect(screen.getByText('Correct sets')).toBeTruthy()
  })
})
