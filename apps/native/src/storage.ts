import { getRandomBytesAsync } from 'expo-crypto'
import { File, Paths } from 'expo-file-system'
import { getItemAsync, setItemAsync } from 'expo-secure-store'
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite'
import { emptyState, type State, type Workout } from './types'
import { checkState } from './vault'

const keyName = 'bodycache.workouts.key.v1'
const filename = 'workouts.db'
const file = new File(Paths.document, 'SQLite', filename)

async function databaseKey() {
  let key = await getItemAsync(keyName)
  if (key === null) {
    if (file.exists) throw new Error('The local workout key is unavailable.')
    key = Array.from(await getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, '0')).join('')
    await setItemAsync(keyName, key)
    if ((await getItemAsync(keyName)) !== key) throw new Error('Could not retain the workout key.')
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid local workout key.')
  return key
}

async function openVault() {
  const key = await databaseKey()
  const db = await openDatabaseAsync(filename, { useNewConnection: true }, file.parentDirectory.uri)
  try {
    // PRAGMA does not accept a bound parameter. Only the exact random hex key can reach it.
    await db.execAsync(`PRAGMA key = "x'${key}'"`)
    const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version')
    if (!cipher?.cipher_version) throw new Error('Encrypted storage is unavailable.')
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
    if (version?.user_version === 0) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(`
          CREATE TABLE current (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
          CREATE TABLE history (start INTEGER PRIMARY KEY, body TEXT NOT NULL);
          PRAGMA user_version = 1;
        `)
        const { history: _, ...initial } = emptyState()
        await db.runAsync('INSERT INTO current VALUES (1, ?)', JSON.stringify(initial))
      })
    } else if (version?.user_version !== 1) throw new Error('Unsupported workout database version.')
    return db
  } catch (error) {
    await db.closeAsync()
    throw error
  }
}

let opening: Promise<SQLiteDatabase> | undefined
let persisted: Workout[] | undefined

export async function load(): Promise<State> {
  const db = await (opening ??= openVault().catch((error) => {
    opening = undefined
    throw error
  }))
  const row = await db.getFirstAsync<{ body: string }>('SELECT body FROM current WHERE id=1')
  if (!row) throw new Error('Missing workout data.')
  const records = await db.getAllAsync<{ start: number; body: string }>(
    'SELECT start, body FROM history ORDER BY start DESC',
  )
  const history = records.map(({ start, body }) => {
    const workout: Workout = JSON.parse(body)
    if (workout.start !== start) throw new Error('Invalid workout entry.')
    return workout
  })
  const state: State = { ...JSON.parse(row.body), history }
  checkState(state)
  persisted = history
  return state
}

// The application serializes saves. Draft edits write only the small current row.
// Finishing and importing append history atomically on the same keyed connection.
export async function save(state: State): Promise<void> {
  if (!opening || !persisted) throw new Error('Load the workout database before saving.')
  const db = await opening
  const { history, ...current } = state
  checkState(state, history !== persisted)
  if (history === persisted) {
    await writeCurrent(db, current)
    return
  }
  const known = new Map(persisted.map((w) => [w.start, w]))
  const additions: Workout[] = []
  for (const w of history) {
    const old = known.get(w.start)
    if (!old) additions.push(w)
    else if (old !== w) throw new Error('Conflicting workout history.')
    known.delete(w.start)
  }
  if (known.size > 0) throw new Error('Missing saved workouts.')
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < additions.length; i += 100) {
      const batch = additions.slice(i, i + 100)
      await db.runAsync(
        'INSERT INTO history VALUES ' + batch.map(() => '(?,?)').join(','),
        batch.flatMap((w) => [w.start, JSON.stringify(w)]),
      )
    }
    await writeCurrent(db, current)
  })
  persisted = history
}

async function writeCurrent(db: SQLiteDatabase, current: Omit<State, 'history'>) {
  const result = await db.runAsync('UPDATE current SET body=? WHERE id=1', JSON.stringify(current))
  if (result.changes !== 1) throw new Error('Unable to persist the workout.')
}
