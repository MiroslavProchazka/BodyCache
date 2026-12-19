// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OfflineCard } from './OfflineCard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function mockWorker() {
  const worker = Object.assign(new EventTarget(), { postMessage: vi.fn() })
  const registration = Object.assign(new EventTarget(), {
    active: worker,
    waiting: null as typeof worker | null,
    installing: null as typeof worker | null,
    update: vi.fn(),
  })
  const serviceWorker = Object.assign(new EventTarget(), {
    getRegistration: vi.fn(async () => registration),
  })
  vi.stubGlobal('navigator', { serviceWorker })
  return { worker, registration }
}
it('notices a pending update without forcing a running session to reload', async () => {
  const { worker, registration } = mockWorker()
  render(<OfflineCard online />)
  await screen.findByText('Offline app installed')
  registration.installing = worker
  registration.dispatchEvent(new Event('updatefound'))
  await screen.findByText(/Downloading offline files/)
  registration.installing = null
  registration.waiting = worker
  worker.dispatchEvent(new Event('statechange'))
  await screen.findByText(/Update ready. Finish your workout/)
  expect(worker.postMessage).not.toHaveBeenCalled()
})
it('reports a failed check and hides it when offline', async () => {
  const { registration } = mockWorker()
  registration.update.mockRejectedValueOnce(new Error('offline'))
  const { rerender } = render(<OfflineCard online />)
  fireEvent.click(await screen.findByRole('button', { name: 'Check for updates' }))
  await screen.findByText(/Update check unavailable/)
  rerender(<OfflineCard online={false} />)
  expect(screen.queryByRole('button')).toBeNull()
})
