import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { test, expect, openToday } from './fixtures'

const id = (n: number) => String(n).padStart(21, 'A') + 'A'
const date = '2026-01-01T22:30:00.000Z'
const sample = {
  format: 'bodycache-backup',
  version: 2,
  exportedAt: date,
  photos: [],
  tables: {
    exercise: [{ id: id(1), name: 'Press demo', type: 'strength' }],
    exercisePhoto: [],
    workoutSession: [
      {
        id: id(2),
        status: 'finished',
        date,
        startedAt: date,
        finishedAt: '2026-01-01T22:54:00.000Z',
        pausedTotalSec: 600,
      },
    ],
    workoutExercise: [{ id: id(3), workoutSessionId: id(2), exerciseId: id(1), orderIndex: 0 }],
    exerciseSet: [
      {
        id: id(4),
        workoutExerciseId: id(3),
        orderIndex: 0,
        weightKg: 20,
        reps: 5,
        setType: 'drop',
        completedAt: date,
      },
    ],
    plan: [{ id: id(5), name: 'Double demo', status: 'active' }],
    planExercise: [0, 1].map((orderIndex) => ({
      id: id(6 + orderIndex),
      orderIndex,
      planId: id(5),
      exerciseId: id(1),
    })),
    planSet: [0, 1].map((i) => ({
      id: id(8 + i),
      planExerciseId: id(6 + i),
      orderIndex: 0,
      weightKg: 30 + 10 * i,
      reps: 6,
    })),
  },
}

async function restore(page: Page, buffer: Buffer, rows: number) {
  await page.goto('/settings')
  await expect(page.getByText(/Sync disabled/)).toBeVisible()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'demo.json', mimeType: 'application/json', buffer })
  await expect(page.getByRole('dialog')).toContainText(rows + ' new records')
  await page.getByRole('button', { name: 'Merge backup' }).click()
  await expect(page.getByRole('status')).toContainText('Merged ' + rows + ' records')
}

async function backup(page: Page) {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Back up now' }).click()
  return readFile(await (await download).path())
}

test('round trip a workout and duplicate plan blocks through clean local databases', async ({
  page,
  browser,
  baseURL,
}) => {
  await restore(page, Buffer.from(JSON.stringify(sample)), 9)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByRole('link', { name: 'Plans' }).click()
  await page.getByText('Double demo').click()
  await button('Start this workout').click()
  await page
    .getByRole('button', { name: /Press demo No sets yet/ })
    .nth(1)
    .click()
  await expect(page.getByRole('textbox', { name: 'Weight (kg)' })).toHaveValue('40')
  await button('Increase Reps').click()
  await button('History').click()
  await button('Close history').click()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Reps' })).toHaveValue('7')
  await button('Complete set 1').click()
  await expect(button('Undo')).toBeVisible()
  await button('Back to workout').click()
  await expect(page.getByRole('button', { name: /Press demo No sets yet/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Press demo.*40 kg × 7/ })).toBeVisible()
  await button('Finish').click()
  await button('Done').click()
  await page.getByRole('link', { name: 'Settings' }).click()
  const original = await backup(page)

  const other = await browser.newContext({ baseURL })
  try {
    const fresh = await other.newPage()
    await openToday(fresh)
    await restore(fresh, original, 14)
    const tables = JSON.parse(original.toString()).tables
    const copy = JSON.parse((await backup(fresh)).toString()).tables
    for (const table of Object.keys(tables)) {
      expect(copy[table]).toHaveLength(tables[table].length)
      expect(copy[table]).toEqual(expect.arrayContaining(tables[table]))
    }
    await fresh.getByRole('link', { name: 'Progress' }).click()
    await fresh.getByLabel('Period').selectOption({ label: 'All time' })
    await expect(fresh.getByRole('button', { name: /10m.*100 kg/ })).toBeVisible()
    await expect(fresh.getByRole('button', { name: /280 kg/ })).toBeVisible()
  } finally {
    await other.close()
  }
})

test('backup moves the gym, settings and a local photo to a fresh database', async ({
  page,
  browser,
  baseURL,
}) => {
  const image = await readFile('public/icon-192.png')
  const fixture = {
    ...sample,
    version: 3,
    tables: {
      ...sample.tables,
      gym: [{ id: id(10), name: 'North gym' }],
      exercise: [
        {
          ...sample.tables.exercise[0],
          primaryPhotoId: id(11),
          gymId: id(10),
          seat: '2',
          supports: 'C',
          rangeOfMotion: 'A',
        },
      ],
      exercisePhoto: [{ id: id(11), exerciseId: id(1), localUri: 'idb://demo' }],
    },
    photos: [{ ref: 'idb://demo', mime: 'image/png', base64: image.toString('base64') }],
  }
  await restore(page, Buffer.from(JSON.stringify(fixture)), 11)
  const original = await backup(page)
  const other = await browser.newContext({ baseURL })
  try {
    const fresh = await other.newPage()
    await openToday(fresh)
    await restore(fresh, original, 11)
    const restored = JSON.parse((await backup(fresh)).toString())
    expect(restored.photos).toEqual(fixture.photos)
    expect(restored.tables.gym).toEqual(fixture.tables.gym)
    expect(restored.tables.exercise[0]).toMatchObject(fixture.tables.exercise[0])
  } finally {
    await other.close()
  }
})
