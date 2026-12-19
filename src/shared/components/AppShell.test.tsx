// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RestTimerProvider, useRestTimer } from '@/shared/rest/RestTimerContext'
import { AppShell } from './AppShell'
import { BarWeek } from './BarWeek'
import { FloatingAction } from './FloatingAction'
import { FilterChips } from './FilterChips'
import { RestoreSyncBanner } from './RestoreSyncBanner'

vi.mock('@/features/workouts/useActiveWorkout', () => ({
  useActiveWorkout: () => ({ status: 'paused', pausedTotalSec: 24 }),
}))

const state = vi.hoisted(() => ({ relayEnabled: false, restored: false }))
vi.mock('@/evolu/evolu', () => state)
vi.mock('@/features/settings/restoreState', () => ({
  isRecentlyRestored: () => state.restored,
  clearRestoreFlag: () => {
    state.restored = false
  },
}))

function Plans() {
  const { start } = useRestTimer()
  return (
    <>
      <button onClick={() => start(90)}>Start timer</button>
      <FloatingAction raised>
        <button>New plan</button>
      </FloatingAction>
    </>
  )
}

describe('Shared navigation', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    state.restored = false
    state.relayEnabled = false
  })

  it('keeps timer, primary action and resume outside the scrollable page and cleans up on navigation', () => {
    render(
      <RestTimerProvider>
        <MemoryRouter initialEntries={['/plans']}>
          <AppShell>
            <Routes>
              <Route path="/plans" element={<Plans />} />
              <Route path="/workout" element={<div>Active workout</div>} />
              <Route path="/" element={<div>Home</div>} />
            </Routes>
          </AppShell>
        </MemoryRouter>
      </RestTimerProvider>,
    )
    fireEvent.click(screen.getByText('Start timer'))
    const controls = within(screen.getByRole('contentinfo'))
    expect(controls.getByRole('timer').textContent).toBe('1:30')
    expect(controls.getByRole('button', { name: 'New plan' })).toBeTruthy()
    expect(controls.getByRole('link', { name: 'Plans' }).getAttribute('aria-current')).toBe('page')
    expect(controls.queryByRole('button', { name: /discard/i })).toBeNull()

    fireEvent.click(controls.getByRole('link', { name: 'Today' }))
    expect(controls.queryByRole('button', { name: /Resume/ })).toBeNull()
    expect(controls.queryByText('New plan')).toBeNull()

    fireEvent.click(controls.getByRole('link', { name: 'Plans' }))
    fireEvent.click(controls.getByRole('button', { name: /Workout paused.*Resume/ }))
    expect(screen.getByText('Active workout')).toBeTruthy()
    expect(controls.queryByRole('navigation')).toBeNull()
    expect(controls.queryByText('New plan')).toBeNull()
    fireEvent.click(controls.getByRole('button', { name: 'Add 15 seconds' }))
    expect(controls.getByRole('timer').textContent).toBe('1:45')
    fireEvent.click(controls.getByRole('button', { name: 'Skip rest' }))
    expect(controls.queryByRole('timer')).toBeNull()
  })

  it('adapts to a smaller visual viewport without resizing on pinch zoom', () => {
    const viewport = Object.assign(new EventTarget(), { height: 640, scale: 1 })
    vi.stubGlobal('visualViewport', viewport)
    render(
      <RestTimerProvider>
        <MemoryRouter>
          <AppShell>Page</AppShell>
        </MemoryRouter>
      </RestTimerProvider>,
    )
    const shell = screen.getByRole('main').parentElement!
    viewport.height = 320
    viewport.dispatchEvent(new Event('resize'))
    expect(shell.style.getPropertyValue('--visible-height')).toBe('320px')
    viewport.scale = 2
    viewport.dispatchEvent(new Event('resize'))
    expect(shell.style.getPropertyValue('--visible-height')).toBe('')
  })

  it('labels body part filters and exposes their state', () => {
    const onChange = vi.fn()
    render(
      <FilterChips
        ariaLabel="Body part"
        allValue="all"
        options={[
          { value: 'all', label: 'All' },
          { value: 'back', label: 'Back' },
        ]}
        value="back"
        onChange={onChange}
      />,
    )
    const group = within(screen.getByRole('group', { name: 'Body part' }))
    fireEvent.click(group.getByRole('button', { name: 'Back', pressed: true }))
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('shows zero-volume exercise days as training even when the entire week has no weight', () => {
    render(
      <BarWeek
        days={[
          { label: 'M', value: 0, active: true, isToday: true },
          { label: 'T', value: 0, active: false, isToday: false },
        ]}
      />,
    )
    const [active, rest] = screen.getAllByRole('listitem')
    expect(active.textContent).toContain('Monday, trained')
    expect(rest.textContent).toContain('Tuesday, no workout')
    expect(active.querySelector('.bg-accent')).toBeTruthy()
    expect(rest.querySelector('.bg-track')).toBeTruthy()
  })

  it('does not imply a download if sync is disabled and can be dismissed', () => {
    state.restored = true
    render(<RestoreSyncBanner />)
    expect(screen.getByRole('status').textContent).toContain('Sync is off')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss recovery notice' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(state.restored).toBe(false)
  })
})
