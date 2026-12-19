import { test as base, expect, type Page } from '@playwright/test'

/** Boot an empty store without inventing a user profile. */
export async function openToday(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible({
    timeout: 30000,
  })
}

/**
 * Shared fixture that (1) forwards browser console errors and uncaught page
 * errors to the test stdout — when the app fails to render (e.g. Evolu /
 * SQLite-WASM init throwing), a failing run shows the *reason* in the terminal
 * without unpacking the Playwright trace — and (2) waits for the local store.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(`[browser console error] ${msg.text()}`)
    })
    page.on('pageerror', (err) => console.log(`[pageerror] ${err.message}`))
    await openToday(page)
    await use(page)
  },
})

export { expect }
