import { test, expect } from './fixtures'

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [430, 932],
]) {
  test(`page actions, timer, resume and navigation remain clickable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
    await button('Start workout').click()
    await button('Add exercise').click()
    await button('New').click()
    await page.getByPlaceholder('e.g. Chest Press Machine').fill('Leg Press')
    await button('Legs').click()
    await button('Save exercise').click()
    await button('Complete set 1').click()
    await expect(button('Skip rest')).toBeVisible()
    await button('Back to workout').click()
    await button('Pause').click()
    await expect(button('Resume')).toBeVisible()
    await button('Back to home').click()

    const nav = page.getByRole('navigation', { name: 'Main' })
    for (const [tab, action] of [
      ['Plans', 'New plan'],
      ['Library', 'New exercise'],
    ]) {
      await nav.getByRole('link', { name: tab }).click()
      // Wait until the lazy route has supplied its own footer action.
      await expect(button(action)).toBeVisible()
      const targets = [button('Skip rest'), button(action), button(/Workout paused.*Resume/), nav]
      let previousBottom = 0
      for (const target of targets) {
        await expect(target).toBeInViewport({ ratio: 1 })
        const box = await target.boundingBox()
        expect(box!.y).toBeGreaterThanOrEqual(previousBottom)
        expect(box!.height).toBeGreaterThanOrEqual(48)
        previousBottom = box!.y + box!.height
      }
      await button(action).click({ trial: true })
      await button(/Workout paused.*Resume/).click({ trial: true })
    }

    await button('Skip rest').click()
    await button('New exercise').click()
    await expect(page).toHaveURL(/\/library\/new$/)
    await button('Back to library').click()
    await nav.getByRole('link', { name: 'Plans' }).click()
    await button('New plan').click()
    await expect(page.getByRole('heading', { name: 'Edit plan' })).toBeVisible()
    // A reduced viewport models limited space. Real software keyboards
    // and device safe-area insets still need a device check.
    await page.setViewportSize({ width, height: 320 })
    await page.getByRole('textbox', { name: 'Name', exact: true }).focus()
    await expect(button('Done')).toBeInViewport({ ratio: 1 })
    await button('Done').click({ trial: true })
    await page.setViewportSize({ width, height })
    const icons = page.getByRole('group', { name: 'Plan icon' })
    await icons.getByRole('button', { name: 'Fire' }).click()
    await expect(icons.getByRole('button', { name: 'Fire' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
}

test('a saved plan can be found, archived and restored', async ({ page }) => {
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true })
  await page.getByRole('link', { name: 'Plans' }).click()
  await button('New plan').click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Leg day')
  await button('Done').click()
  await expect(page.getByRole('heading', { name: 'Leg day' })).toBeVisible()
  await button('Archive plan').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archive plan' }).click()
  await button(/Archived · 1/).click()
  await button('Restore plan').click()
  await button(/Active · 1/).click()
  await page.getByRole('searchbox', { name: 'Search plans' }).fill('leg')
  await expect(page.getByText('Leg day')).toBeVisible()
})
