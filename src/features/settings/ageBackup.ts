import { Decrypter, Encrypter } from 'age-encryption'

/** Standard binary age file, passphrase recipient. Leave the library's
 * default scrypt work factor in place. Run off the UI thread on phones. */
export async function encryptBackup(text: string, password: string) {
  const age = new Encrypter()
  age.setPassphrase(password)
  const data = await age.encrypt(text)
  return new Blob([data.slice().buffer], { type: 'application/octet-stream' })
}

export async function decryptBackup(file: Blob, password: string) {
  // Accept the exact recipient format we emit. Don't let an untrusted
  // header request a larger memory allocation than our own backups use.
  const header = await file.slice(0, 128).text()
  if (!/^age-encryption.org\/v1\n-> scrypt [A-Za-z0-9+/]{22} 18\n/.test(header))
    throw new Error('Unsupported encrypted backup')
  const age = new Decrypter()
  age.addPassphrase(password)
  const data = await age.decrypt(new Uint8Array(await file.arrayBuffer()))
  return new Blob([data.slice().buffer], { type: 'application/json' })
}
