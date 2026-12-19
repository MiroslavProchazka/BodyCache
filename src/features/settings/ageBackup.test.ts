import { it, expect } from 'vitest'
import { encryptBackup, decryptBackup } from './ageBackup'

it('round trips a binary age backup and refuses the wrong password or damaged contents', async () => {
  const password = crypto.randomUUID()
  const text = JSON.stringify({ name: 'Činky', notes: 'private workout' })
  const file = await encryptBackup(text, password)
  expect(await file.text()).not.toContain('private workout')
  expect(await (await decryptBackup(file, password)).text()).toBe(text)
  await expect(decryptBackup(file, crypto.randomUUID())).rejects.toThrow()
  await expect(decryptBackup(file.slice(0, -1), password)).rejects.toThrow()
}, 90000)
