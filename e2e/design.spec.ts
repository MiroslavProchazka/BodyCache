import { test, expect } from './fixtures'

// CSS viewport probes, not hardware profiles. Resize in place to preserve state.
for (const [mode, width, height] of [
  ['compact', 320, 568],
  ['phone', 390, 844],
  ['cover', 360, 800],
  ['open', 840, 900],
  ['tablet', 768, 1024],
  ['desktop', 1440, 900],
] as const) {
  test('design: ' + mode, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height })
    const nav = page.getByRole('navigation', { name: 'Main' })
    for (const [tab, label] of [
      ['Today', 'Start workout'],
      ['Plans', 'New plan'],
      ['Library', 'Create exercise'],
    ]) {
      if (tab !== 'Today') await nav.getByRole('link', { name: tab }).click()
      const action = page.getByRole('button', { name: label, exact: true })
      await expect(action).toBeVisible()
      await page.evaluate(() => document.fonts.ready.then(() => true))
      const shot = info.outputPath(tab + '.png')
      await page.screenshot({ path: shot, animations: 'disabled', scale: 'css' })
      await info.attach(tab, { path: shot, contentType: 'image/png' })
      if (tab === 'Library') await action.scrollIntoViewIfNeeded()
      if (tab === 'Today') {
        const card = page
          .locator('section')
          .filter({ has: page.getByRole('heading', { name: 'Your first workout' }) })
          .last()
        const art = (await card.locator('svg[aria-hidden="true"]').first().boundingBox())!
        for (const text of [card.locator('h2'), card.locator('p')]) {
          const bounds = (await text.boundingBox())!
          expect
            .soft(bounds.x + bounds.width, 'Keep copy clear of the illustration')
            .toBeLessThanOrEqual(art.x)
        }
        const units = (await page.getByRole('group', { name: 'Weight unit' }).boundingBox())!
        expect.soft(art.y + art.height).toBeLessThanOrEqual(units.y)
      }
      const overflow = await page.evaluate(() =>
        [
          document.documentElement,
          document.querySelector('main')!,
          document.querySelector('footer')!,
        ].map((e) => e.scrollWidth - e.clientWidth),
      )
      expect.soft(Math.max(...overflow), tab + ' horizontal overflow').toBeLessThanOrEqual(1)
      const bar = (await nav.boundingBox())!
      expect.soft(Math.abs(bar.x * 2 + bar.width - width)).toBeLessThanOrEqual(2)
      expect.soft(bar.width).toBeLessThanOrEqual(448)
      const links = nav.getByRole('link')
      await expect(links).toHaveCount(5)
      for (const target of [action, ...(await links.all())]) {
        await expect(target).toBeInViewport({ ratio: 1 })
        const box = (await target.boundingBox())!
        expect.soft(Math.min(box.width, box.height), tab + ' target').toBeGreaterThanOrEqual(48)
        await target.click({ trial: true })
      }
      const contrast = await action.evaluate((el) => {
        const luminance = (color: string) => {
          const rgb = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
          if (!rgb) throw new Error('Review translucent or non-sRGB action manually')
          const [r, g, b] = rgb.slice(1).map((value) => {
            const c = Number(value) / 255
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const style = getComputedStyle(el)
        const a = luminance(style.color)
        const b = luminance(style.backgroundColor)
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      })
      expect.soft(contrast, tab + ' action contrast').toBeGreaterThanOrEqual(4.5)
      const box = (await action.boundingBox())!
      if (tab !== 'Library') expect.soft(Math.abs(box.x - bar.x - 22)).toBeLessThanOrEqual(1)
      expect.soft(box.y + box.height).toBeLessThanOrEqual(bar.y + 1)
      if (mode === 'cover' && tab === 'Plans') {
        for (const w of [840, 360]) {
          await page.setViewportSize({ width: w, height: 900 })
          await expect(page).toHaveURL(/\/plans$/)
          await expect(action).toBeInViewport({ ratio: 1 })
          await action.click({ trial: true })
        }
        await page.setViewportSize({ width, height })
      }
    }
  })
}

test('preserve the plan draft while unfolding and folding', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Plans' }).click()
  await page.getByRole('button', { name: 'New plan', exact: true }).click()
  const name = page.getByRole('textbox', { name: 'Name', exact: true })
  await name.fill('Fold check')
  for (const [width, height] of [
    [840, 900],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(name).toHaveValue('Fold check')
    await page.getByRole('button', { name: 'Done', exact: true }).click({ trial: true })
  }
})
