import { test, expect } from './fixtures'

test('open a saved machine from a local photo and resume a set without network', async ({
  page,
  context,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByRole('link', { name: 'Library' }).click()
  await button('My gyms').click()
  await page.getByLabel('Gym name').fill('Test gym')
  await button('Add gym').click()
  await button('New machine').click()
  await page.getByPlaceholder('e.g. Chest Press Machine').fill('Leg Press')
  await button('Legs').click()
  await page.getByLabel('Seat', { exact: true }).fill('4')
  await page.locator('input[type=file]').setInputFiles('public/icon-512.png')
  await button('Save exercise').click()
  await expect(page.getByText('Test gym · Seat 4')).toBeVisible()
  await button('Back').click()
  await expect(page.getByText('My machines · 1')).toBeVisible()
  await button('Back to library').click()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await context.setOffline(true)
  try {
    await button('Find by photo').click()
    await page.getByLabel('Saved photo', { exact: true }).setInputFiles('public/icon-512.png')
    await button('Open Leg Press').click()
    await button('Log today').click()
    await expect(page.getByText('Test gym · Seat 4')).toBeVisible()
    await page.getByLabel('Weight (kg)', { exact: true }).fill('42')
    await button('Complete set 1').click()
    await expect(button('Complete set 2')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Test gym · Seat 4')).toBeVisible({ timeout: 30000 })
    await expect(button('Edit set 1')).toContainText('42')
    await expect(button('Complete set 2')).toBeVisible()
    await button('Machine busy? Find alternatives').click()
    await button('Browse legs catalog').click()
    await expect(page.getByRole('region', { name: 'Catalog' })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
