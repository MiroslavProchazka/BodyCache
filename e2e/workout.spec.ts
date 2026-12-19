import { test, expect } from './fixtures'

/**
 * The core journey BodyCache exists for: start a workout, create an exercise on
 * the spot, log a set, finish, and see it remembered. Exercises the full stack
 * — routing, Evolu writes, and the derived "recent" rail.
 */
test('log a workout from an on-the-fly exercise', async ({ page }) => {
  await page.goto('/')

  // Start an empty session.
  await page.getByRole('button', { name: 'Start workout' }).click()
  await expect(page).toHaveURL(/\/workout$/)

  // Add → create a new exercise (carries the active session).
  await page.getByRole('button', { name: 'Add exercise' }).click()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByPlaceholder('e.g. Chest Press Machine').fill('Leg Press')
  await page.getByRole('button', { name: 'Legs', exact: true }).click()
  await page.getByRole('button', { name: 'Save exercise' }).click()

  // Start without a profile, resume an unsaved draft, then undo one saved set.
  await expect(page).toHaveURL(/\/workout\/log\//)
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
  await page.getByLabel('Weight (kg)', { exact: true }).fill('72,5')
  await button('Back to workout').click()
  await expect(button(/Resume draft.*Leg Press/)).toBeVisible()
  await page.reload()
  await button(/Resume draft.*Leg Press/).click()
  await expect(page.getByLabel('Weight (kg)', { exact: true })).toHaveValue('72.5')
  await button('Complete set 1').click()
  await expect(button('Complete set 2')).toBeVisible()
  await button('Undo').click()
  await expect(button('Complete set 1')).toBeVisible()
  await expect(button('Skip rest')).toHaveCount(0)
  await expect(page.getByLabel('Weight (kg)', { exact: true })).toHaveValue('72.5')
  await button('Complete set 1').click()
  await expect(button('Complete set 2')).toBeVisible()
  await button('Back to workout').click()
  await expect(page).toHaveURL(/\/workout$/)

  // Finish and confirm the recap.
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
  await expect(page.getByText('Workout complete')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()

  // Home now surfaces the exercise in the "Recent exercises" rail.
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('Leg Press')).toBeVisible()
  await button('Repeat workout').click()
  // The recent exercise on Today is also named Leg Press until the async
  // repeat transaction commits. Open the unconfirmed target, not its detail.
  await expect(page).toHaveURL(/\/workout$/)
  await expect(button('Finish')).toBeDisabled()
  await button(/^Leg Press.*1 target left/).click()
  await expect(page).toHaveURL(/\/workout\/log\//)
  await expect(page.getByLabel('Weight (kg)', { exact: true })).toHaveValue('72.5')
  await expect(button('Complete set 1')).toBeVisible()
})

test('an empty workout can be discarded', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start workout' }).click()

  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: 'Discard this empty workout?' })
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Discard', exact: true }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('button', { name: 'Start workout' })).toBeVisible()
})
