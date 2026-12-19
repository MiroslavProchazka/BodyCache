import { test, expect } from './fixtures'

test('plan offline from a local check-in, keep goals and start with no completed sets', async ({
  page,
  context,
}) => {
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
  await page.getByRole('link', { name: 'Library' }).click()
  await button('Create exercise').click()
  await page.getByPlaceholder('e.g. Chest Press Machine').fill('Leg Press')
  await button('Legs').click()
  await button('Save exercise').click()
  await expect(button('Log today')).toBeVisible()
  await button('Back').click()
  await page.getByRole('link', { name: 'Today' }).click()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await context.setOffline(true)
  try {
    await button(/^Coach/).click()
    await button('Check-in').click()
    const date = await page.locator('input[type=date]').inputValue()
    await page.getByLabel('Import snapshot').setInputFiles({
      name: 'oura.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'Day,Readiness Score,Average HRV,Total Sleep Duration\n' + date + ',82,45,27900',
      ),
    })
    await expect(page.getByLabel('HRV · ms')).toHaveValue('')
    await button('Save import').click()
    await expect(page.getByLabel('HRV · ms')).toHaveValue('45')
    await page.getByLabel('Body fat · %').fill('21')
    await button('Save check-in').click()
    await button('Week & goals').click()
    await expect(page.getByText('Body fat · 21%')).toBeVisible()
    await page.getByLabel('Training days per week').selectOption({ label: '4' })
    await button('Save goals').click()
    await expect(page.getByText('Goals saved.')).toBeVisible()
    await page.reload()
    await expect(button(/Readiness 82.*7h 45m/)).toBeVisible({ timeout: 30000 })
    await button('Week & goals').click()
    await expect(page.getByLabel('Training days per week')).toHaveValue('4')
    await button('Plan').click()
    await button('Start selected · 1').click()
    await expect(page).toHaveURL(/\/workout$/)
    await expect(button(/^Leg Press/)).toBeVisible()
    await expect(page.getByText('0 sets', { exact: true })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
