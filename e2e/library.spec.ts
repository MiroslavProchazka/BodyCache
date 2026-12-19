import { test, expect } from './fixtures'

/** Create an exercise from the library and confirm it persists in the list. */
test('create an exercise and find it in the library', async ({ page }) => {
  await page.goto('/library')

  // Empty state and header both expose a "Create exercise" control; take the first.
  await page.getByRole('button', { name: 'Create exercise' }).first().click()

  await page.getByPlaceholder('e.g. Chest Press Machine').fill('Bench Press')
  await page.getByRole('button', { name: 'Chest', exact: true }).click()
  await page.getByRole('button', { name: 'Save exercise' }).click()

  // Lands on the new exercise's detail page.
  await expect(page).toHaveURL(/\/library\/[\w-]+$/)
  await expect(page.getByText('Bench Press')).toBeVisible()

  // And it shows up back in the library grid.
  // The detail page has no bottom nav (not a tab root); use the header Back button.
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('Bench Press')).toBeVisible()
})

test('one catalog result becomes one saved exercise, available for logging', async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort())
  const name = 'Archer Push Up'
  await page.getByRole('button', { name: 'Start workout' }).click()
  await page.getByRole('button', { name: 'Add exercise', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill(name)
  await page.getByRole('button', { name: 'Add ' + name, exact: true }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Complete set 1' })).toBeVisible()
  await page.goto('/library')
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill(name)
  await expect(page.getByText(name, { exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Add ' + name, exact: true })).toHaveCount(0)
})
