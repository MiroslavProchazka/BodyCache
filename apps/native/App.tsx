import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { Home } from './src/Home'
import { Training } from './src/Training'
import { Button, C } from './src/ui'
import { load, save } from './src/storage'
import { chooseBackup, syncTimer } from './src/platform'
import type { State } from './src/types'

function BodyCache() {
  const [state, setState] = useState<State>()
  const [locked, setLocked] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const [training, setTraining] = useState(false)
  const [importing, setImporting] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const queue = useRef(Promise.resolve())
  const pending = useRef<State | null>(null)
  useEffect(() => {
    let active = true
    load().then(
      (snapshot) => {
        if (active) {
          setState(snapshot)
          setTraining(!!snapshot.active)
        }
      },
      () => {
        if (active) setLocked(true)
      },
    )
    return () => {
      active = false
    }
  }, [attempt])

  const deadline = state?.active?.restUntil
  const ready = !!state
  useEffect(() => {
    if (ready)
      syncTimer(deadline).catch(() => {
        if (deadline && deadline > Date.now())
          Alert.alert('Rest alert unavailable', 'The countdown still works inside the workout.')
      })
  }, [ready, deadline])

  // Serialize saves and collapse edits that arrive while the prior write is in flight.
  // A failed save keeps the latest draft in memory and offers a retry.
  const update = useCallback((next: State) => {
    pending.current = next
    setState(next)
    queue.current = queue.current.then(async () => {
      if (pending.current !== next) return
      try {
        await save(next)
        if (pending.current === next) {
          pending.current = null
          setUnsaved(false)
        }
      } catch {
        setUnsaved(true)
      }
    })
  }, [])
  function start() {
    if (!state) return
    if (!state.active)
      update({ ...state, active: { start: Date.now(), pausedMs: 0, moves: [], index: 0 } })
    setTraining(true)
  }
  async function onImport() {
    if (!state || importing) return
    setImporting(true)
    try {
      const preview = await chooseBackup(state)
      if (!preview) return
      if (!preview.added) return Alert.alert('No new workouts', preview.message)
      Alert.alert('Import history?', preview.message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Import', onPress: () => update(preview.next) },
      ])
    } catch {
      Alert.alert(
        'Cannot import this file',
        'Choose a BodyCache v3 JSON backup up to 16 MiB. Encrypted .bodycache files are not supported. No workouts changed.',
      )
    } finally {
      setImporting(false)
    }
  }
  if (locked)
    return (
      <View style={s.center}>
        <Text style={s.title}>Cannot open workout data</Text>
        <Text style={s.note}>
          Unlock your phone and try again. Your saved workouts have not been reset.
        </Text>
        <Button
          label="Try again"
          onPress={() => {
            setLocked(false)
            setAttempt((i) => i + 1)
          }}
        />
      </View>
    )
  if (!state)
    return (
      <View style={s.center}>
        <ActivityIndicator color={C.accent} size="large" />
      </View>
    )
  return (
    <>
      {unsaved && (
        <View style={s.warning}>
          <Text style={s.note}>Changes are still in memory. Keep the app open.</Text>
          <Button label="Retry saving" variant="danger" onPress={() => update(state)} />
        </View>
      )}
      {training && state.active ? (
        <Training state={state} update={update} close={() => setTraining(false)} />
      ) : (
        <Home state={state} update={update} openWorkout={start} onImport={onImport} />
      )}
      {importing && (
        <View style={[StyleSheet.absoluteFill, s.center]}>
          <ActivityIndicator color={C.accent} />
          <Text style={s.note}>Checking backup…</Text>
        </View>
      )}
    </>
  )
}
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={s.shell}>
        <BodyCache />
      </SafeAreaView>
    </SafeAreaProvider>
  )
}
const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, padding: 28, justifyContent: 'center', gap: 16 },
  title: { fontSize: 24, fontWeight: '700', color: C.text },
  note: { fontSize: 16, color: C.soft },
  warning: { backgroundColor: C.inset, padding: 10, gap: 6 },
})
