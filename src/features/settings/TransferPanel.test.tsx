// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TransferPanel } from './TransferPanel'
const apply = vi.fn()
const summary = {
  rows: 3,
  photos: 0,
  missingPhotos: 1,
  skippedRows: 2,
  newRows: 1,
  matchingRows: 2,
}
vi.mock('./useDataTransfer', () => ({
  useDataTransfer: () => ({
    prepareImport: async () => ({ summary, apply }),
    exportBackup: async () => ({ missingPhotos: 3 }),
  }),
}))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
async function chooseFile() {
  const { container } = render(<TransferPanel />)
  fireEvent.change(container.querySelector('input[type=file]')!, {
    target: { files: [new File(['{}'], 'file.json')] },
  })
  return screen.findByRole('button', { name: 'Merge backup' })
}
it('requires explicit merge and reports missing files and skipped rows', async () => {
  apply.mockResolvedValue(summary)
  const button = await chooseFile()
  expect(screen.getByRole('dialog').textContent).toContain('2 matching records')
  expect(apply).not.toHaveBeenCalled()
  fireEvent.click(button)
  expect(await screen.findByText(/Merged 3 records/)).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain(
    'Skipped records: 2. Missing photo files: 1.',
  )
  expect(apply).toHaveBeenCalledTimes(1)
})
it('never merges after cancel', async () => {
  await chooseFile()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(apply).not.toHaveBeenCalled()
})
it('keeps merge failures visible', async () => {
  apply.mockRejectedValue(new Error('Cannot save photos'))
  fireEvent.click(await chooseFile())
  expect(await screen.findByText('Cannot save photos')).toBeTruthy()
})
it('dismisses the password form when leaving the page', () => {
  render(<TransferPanel />)
  fireEvent.click(screen.getByText('Encrypted backup'))
  expect(screen.getByLabelText('Backup password').getAttribute('type')).toBe('password')
  fireEvent(window, new Event('pagehide'))
  expect(screen.queryByRole('dialog')).toBeNull()
})
