// @vitest-environment happy-dom
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useReducedMotion } from 'motion/react'
import { AnimatedNumber } from './AnimatedNumber'

vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: vi.fn(() => false),
}))

afterEach(cleanup)

it('counts from zero and follows corrections without restarting on unrelated renders', async () => {
  const { getByText, rerender } = render(<AnimatedNumber value={4} />)
  expect(getByText('0')).toBeTruthy()
  await waitFor(() => expect(getByText('4')).toBeTruthy())
  rerender(<AnimatedNumber value={4} />)
  expect(getByText('4')).toBeTruthy()
  rerender(<AnimatedNumber value={1} />)
  await waitFor(() => expect(getByText('1')).toBeTruthy())
})

it('shows the final number immediately with reduced motion', () => {
  vi.mocked(useReducedMotion).mockReturnValueOnce(true)
  const { getByText } = render(<AnimatedNumber value={12} />)
  expect(getByText('12')).toBeTruthy()
})
