import { encryptBackup, decryptBackup } from './ageBackup'

export interface TransferJob {
  data: string | File
  password: string
}
self.onmessage = async ({ data: { data, password } }: MessageEvent<TransferJob>) => {
  try {
    const blob =
      typeof data === 'string'
        ? await encryptBackup(data, password)
        : await decryptBackup(data, password)
    self.postMessage(blob)
  } catch {
    // Don't forward library exceptions or any input to the UI.
    self.postMessage(null)
  }
}
