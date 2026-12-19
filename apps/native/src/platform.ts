import { requireNativeModule } from 'expo'
import { getDocumentAsync } from 'expo-document-picker'
import { PermissionsAndroid, Platform } from 'react-native'
import { MAX_IMPORT_BYTES, previewImport } from './migrate'
import type { State } from './types'

const android = requireNativeModule<{
  rest(deadline: number): void
  readBackup(source: string, limit: number): Promise<string>
}>('BodyCacheAndroid')

let requested = false
let revision = 0

export async function syncTimer(deadline = 0) {
  const request = ++revision
  if (deadline > Date.now() && Platform.OS === 'android' && Platform.Version >= 33 && !requested) {
    requested = true
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
    if (!(await PermissionsAndroid.check(permission)) && revision === request) {
      await PermissionsAndroid.request(permission)
    }
  }
  if (request === revision) android.rest(deadline)
}

export async function chooseBackup(state: State) {
  const file = await getDocumentAsync({ copyToCacheDirectory: false })
  if (file.canceled) return
  const { uri, name, size } = file.assets[0]
  if (!name.toLowerCase().endsWith('.json') || (size != null && size > MAX_IMPORT_BYTES))
    throw new Error('Unsupported file')
  const text = await android.readBackup(uri, MAX_IMPORT_BYTES)
  return previewImport(state, text)
}
