// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { RestTimerProvider, useRestTimer } from './RestTimerContext'
import { RestTimerBar } from './RestTimerBar'
import { WorkoutElapsed } from './WorkoutElapsed'

describe('isolated clocks', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('updates the visible countdown without rendering controls or the page', () => {
    const page = vi.fn()
    function Controls() {
      const { start } = useRestTimer()
      page()
      return <button onClick={() => start(4)}>Rest</button>
    }
    render(
      <RestTimerProvider>
        <Controls />
        <RestTimerBar />
      </RestTimerProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Rest' }))
    expect(screen.getByRole('timer').textContent).toBe('4s')
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByRole('timer').textContent).toBe('2s')
    fireEvent.click(screen.getByLabelText('Add 15 seconds'))
    expect(screen.getByRole('timer').textContent).toBe('17s')
    act(() => {
      vi.advanceTimersByTime(17000)
    })
    expect(screen.getByText('Rest done')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.queryByText('Rest done')).toBeNull()
    expect(page).toHaveBeenCalledTimes(1)
  })
  it('catches up from the absolute deadline when the app returns and cancels auto-hide for a new rest', () => {
    function Controls() {
      const { start } = useRestTimer()
      return <button onClick={() => start(15)}>Start</button>
    }
    render(
      <RestTimerProvider>
        <Controls />
        <RestTimerBar />
      </RestTimerProvider>,
    )
    fireEvent.click(screen.getByText('Start'))
    act(() => {
      vi.setSystemTime(Date.now() + 22000)
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByText('Rest done')).toBeTruthy()
    fireEvent.click(screen.getByText('Start'))
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByRole('timer').textContent).toBe('10s')
    fireEvent.click(screen.getByLabelText('Skip rest'))
    expect(screen.queryByRole('timer')).toBeNull()
  })
  it('shows banked time while paused and does not render the workout page each second', () => {
    const renderParent = vi.fn()
    const startedAt = new Date(Date.now() - 58000).toISOString()
    function Page({ status }: { status: string }) {
      renderParent()
      return <WorkoutElapsed session={{ startedAt, resumedAt: null, status, pausedTotalSec: 0 }} />
    }
    const page = render(<Page status="active" />)
    expect(screen.getByText('58s')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByText('1m')).toBeTruthy()
    act(() => {
      vi.advanceTimersByTime(60000)
    })
    expect(screen.getByText('2m')).toBeTruthy()
    expect(renderParent).toHaveBeenCalledTimes(1)
    page.rerender(<Page status="paused" />)
    act(() => {
      vi.advanceTimersByTime(60000)
    })
    expect(screen.getByText('0s')).toBeTruthy()
  })
})
