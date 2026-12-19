import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useKeepAwake } from 'expo-keep-awake'
import * as Haptics from 'expo-haptics'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Dumbbell,
  Pause,
  Play,
  Plus,
  Search,
  Undo2,
  X,
} from 'lucide-react-native'
import { Button, C, IconButton } from './ui'
import type { State, Update, Workout, Entry } from './types'
import {
  asDraft,
  changeMove,
  clock,
  completeSet,
  exerciseKey,
  exercises,
  finishWorkout,
  parseDraft,
  previousSets,
  selectExercise,
  togglePause,
  undoSet,
} from './trainingModel'

function useTime(running = true, until?: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!running) return
    const refresh = () => {
      const t = Date.now()
      setNow(t)
      if (until != null && t >= until) clearInterval(timer)
    }
    const timer = setInterval(refresh, 1000)
    refresh()
    const listener = AppState.addEventListener('change', (status) => {
      if (status === 'active') refresh()
    })
    return () => {
      clearInterval(timer)
      listener.remove()
    }
  }, [running, until])
  return now
}

function Elapsed({ workout: w }: { workout: Workout }) {
  const now = useTime(w.pausedAt == null)
  return <Text style={s.elapsed}>{clock(((w.pausedAt ?? now) - w.start - w.pausedMs) / 1000)}</Text>
}

function Rest({ until, change }: { until: number; change: (until?: number) => void }) {
  const now = useTime(true, until)
  if (now >= until) return null
  return (
    <View style={s.rest}>
      <View style={s.flex}>
        <Text style={s.mini}>REST</Text>
        <Text style={[s.elapsed, { color: C.green }]}>
          {clock(Math.ceil((until - now) / 1000))}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add 30 seconds"
        style={s.extra}
        onPress={() => change(Math.max(until, Date.now()) + 30000)}
      >
        <Text style={s.link}>+30s</Text>
      </Pressable>
      <Button label="Skip rest" variant="secondary" onPress={() => change()} />
    </View>
  )
}

function Picker({ state, onChoose }: { state: State; onChoose: (name: string) => void }) {
  const [query, setQuery] = useState('')
  const names = useMemo(() => {
    const all = new Map<string, string>()
    for (const name of [
      ...state.custom,
      ...exercises,
      ...state.history.flatMap((w) => w.moves.map((m) => m.name)),
    ]) {
      const key = exerciseKey(name)
      if (!all.has(key)) all.set(key, name)
    }
    return [...all.values()]
  }, [state.custom, state.history])
  const key = exerciseKey(query)
  const filtered = names.filter((name) => exerciseKey(name).includes(key))
  const create = key && !filtered.some((name) => exerciseKey(name) === key)
  return (
    <View style={[s.flex, { gap: 12 }]}>
      <Text style={s.title}>
        {state.active?.moves.length ? 'Add exercise' : 'Choose your first exercise'}
      </Text>
      <View style={s.search}>
        <Search size={20} color={C.muted} />
        <TextInput
          allowFontScaling
          style={s.searchInput}
          placeholder="Search or name an exercise"
          accessibilityLabel="Search exercises"
          value={query}
          onChangeText={setQuery}
          maxLength={80}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          placeholderTextColor={C.muted}
          selectionColor={C.accent}
        />
        {query.length > 0 && (
          <IconButton
            label="Clear search"
            variant="ghost"
            icon={<X color={C.text} size={18} />}
            onPress={() => setQuery('')}
          />
        )}
      </View>
      <FlatList
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={filtered}
        keyExtractor={exerciseKey}
        contentContainerStyle={{ paddingBottom: 16, gap: 7 }}
        ListHeaderComponent={
          create ? (
            <Button label={'Add “' + query.trim() + '”'} onPress={() => onChoose(query)} />
          ) : null
        }
        renderItem={({ item }) => {
          const used = state.active?.moves.some((m) => exerciseKey(m.name) === exerciseKey(item))
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item}
              onPress={() => onChoose(item)}
              style={({ pressed }) => [s.option, pressed && { backgroundColor: C.inset }]}
            >
              <Dumbbell size={19} color={C.accent} />
              <Text style={[s.body, s.flex]}>{item}</Text>
              {used ? (
                <ChevronRight color={C.muted} size={20} />
              ) : (
                <Plus color={C.muted} size={20} />
              )}
            </Pressable>
          )
        }}
      />
    </View>
  )
}

const describe = (entry: Entry) => asDraft(entry).kg + ' kg × ' + entry.reps

function Editor({
  workout: w,
  history,
  restSeconds,
  save,
}: {
  workout: Workout
  history: Workout[]
  restSeconds: number
  save: (workout: Workout) => void
}) {
  const m = w.moves[w.index]
  const n = m.sets.length
  const previous = useMemo(() => previousSets(history, m.name), [history, m.name])
  const last = previous[n] ?? previous[previous.length - 1]
  const input = m.draft ?? asDraft(m.sets[n - 1] ?? last)
  const repsRef = useRef<TextInput>(null)
  const lastTap = useRef(0)
  function edit(field: 'kg' | 'reps', value: string) {
    save(changeMove(w, { ...m, draft: { ...input, [field]: value } }))
  }
  function submit() {
    const now = Date.now()
    if (now - lastTap.current < 400) return
    const next = completeSet(w, input, restSeconds, now)
    if (next === w) return
    lastTap.current = now
    Keyboard.dismiss()
    save(next)
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
  }
  function undo() {
    const remove = () => save(undoSet(w))
    if (m.draft)
      Alert.alert('Replace your draft?', 'Undo will put the last set back in the editor.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Undo', onPress: remove },
      ])
    else remove()
  }
  const valid = parseDraft(input)
  return (
    <>
      <View style={s.card}>
        <Text style={s.title} numberOfLines={2}>
          {m.name}
        </Text>
        <Text style={s.caption}>
          {last ? 'Last time  ·  ' + describe(last) : 'First visit  ·  Use 0 kg for bodyweight'}
        </Text>
        <View style={s.row}>
          <View style={s.flex}>
            <Text style={s.mini}>WEIGHT · KG</Text>
            <TextInput
              accessibilityLabel="Weight (kg)"
              keyboardType="decimal-pad"
              maxLength={8}
              selectTextOnFocus
              value={input.kg}
              onChangeText={(v) => edit('kg', v)}
              style={s.input}
              placeholder="kg"
              placeholderTextColor={C.muted}
              returnKeyType="next"
              onSubmitEditing={() => repsRef.current?.focus()}
            />
          </View>
          <View style={s.flex}>
            <Text style={s.mini}>REPS</Text>
            <TextInput
              ref={repsRef}
              accessibilityLabel="Reps"
              keyboardType="number-pad"
              maxLength={3}
              selectTextOnFocus
              value={input.reps}
              onChangeText={(v) => edit('reps', v)}
              style={s.input}
              placeholder="reps"
              placeholderTextColor={C.muted}
              returnKeyType="done"
            />
          </View>
        </View>
        {!valid && input.kg && input.reps ? (
          <Text style={{ color: C.red }}>Use 0–2,000 kg and 1–999 reps.</Text>
        ) : null}
        <Button
          label={'Complete set ' + (n + 1)}
          icon={<Check color={C.ink} size={20} />}
          disabled={!valid}
          onPress={submit}
        />
      </View>
      {n > 0 && (
        <View style={s.card}>
          <View style={s.row}>
            <Text style={[s.flex, s.body]}>Logged sets</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undo last set"
              style={s.action}
              onPress={undo}
            >
              <Undo2 color={C.accent} size={17} />
              <Text style={s.link}>Undo</Text>
            </Pressable>
          </View>
          {m.sets.map((set, index) => (
            <View key={index} style={s.row}>
              <CircleCheck size={18} color={C.green} />
              <Text style={[s.caption, s.flex]}>Set {index + 1}</Text>
              <Text style={s.body}>{describe(set)}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  )
}

function Awake() {
  useKeepAwake('training', { suppressDeactivateWarnings: true })
  return null
}

type Props = { state: State; update: Update; close: () => void }
export function Training({ state, update, close }: Props) {
  const w = state.active!
  const [choose, setChoose] = useState(false)
  const paused = w.pausedAt != null
  const picking = !paused && (choose || !w.moves.length)
  const count = w.moves.reduce((total, m) => total + m.sets.length, 0)
  const save = (active: Workout) => update({ ...state, active })
  const [keyboard, setKeyboard] = useState(Keyboard.isVisible())
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true))
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  const selectors = useRef<ScrollView>(null)
  function back() {
    Keyboard.dismiss()
    if (choose) setChoose(false)
    else close()
  }
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      back()
      return true
    })
    return () => handler.remove()
  }, [choose, close])
  function end(finish: boolean) {
    Keyboard.dismiss()
    const summary = count + ' ' + (count === 1 ? 'set' : 'sets') + ' will be saved to History.'
    const warning = w.moves.some((m) => m.draft) ? ' Unfinished entries will be discarded.' : ''
    Alert.alert(
      finish ? 'Finish workout?' : 'Discard workout?',
      finish
        ? summary + warning
        : 'This will remove this session and its sets. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: finish ? 'Save workout' : 'Discard',
          style: finish ? 'default' : 'destructive',
          onPress: () => {
            update(finish ? finishWorkout(state, Date.now()) : { ...state, active: undefined })
            close()
          },
        },
      ],
    )
  }

  return (
    <View style={s.root}>
      {!paused && <Awake />}
      <View style={s.row}>
        <IconButton
          label={choose ? 'Back to workout' : 'Back to Today'}
          icon={<ChevronLeft color={C.text} />}
          onPress={back}
        />
        <View style={s.flex}>
          <Text style={s.mini}>
            {paused ? 'PAUSED' : 'WORKOUT'} · {count} {count === 1 ? 'SET' : 'SETS'}
          </Text>
          <Elapsed workout={w} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Discard"
          style={s.action}
          onPress={() => end(false)}
        >
          <Text style={[s.link, { color: C.red }]}>Discard</Text>
        </Pressable>
      </View>
      {paused ? (
        <View style={[s.flex, { justifyContent: 'center' }]}>
          <View style={s.card}>
            <Pause color={C.accent} size={30} />
            <Text style={s.title}>Workout paused</Text>
            <Text style={s.caption}>Resume when you’re ready.</Text>
          </View>
        </View>
      ) : picking ? (
        <Picker
          state={state}
          onChoose={(name) => {
            Keyboard.dismiss()
            update(selectExercise(state, name))
            setChoose(false)
          }}
        />
      ) : (
        <ScrollView
          style={s.flex}
          contentContainerStyle={{ gap: 14, paddingBottom: 16 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={[s.row, keyboard && { display: 'none' }]}>
            <ScrollView
              horizontal
              ref={selectors}
              contentContainerStyle={{ gap: 8 }}
              showsHorizontalScrollIndicator={false}
              onContentSizeChange={() => {
                if (w.index === w.moves.length - 1)
                  selectors.current?.scrollToEnd({ animated: false })
              }}
            >
              {w.moves.map((move, i) => (
                <Pressable
                  accessibilityLabel={move.name}
                  accessibilityRole="button"
                  key={i}
                  accessibilityState={{ selected: w.index === i }}
                  onPress={() => {
                    Keyboard.dismiss()
                    save({ ...w, index: i })
                  }}
                  style={[
                    s.chip,
                    w.index === i && { borderColor: C.accent, backgroundColor: '#262940' },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[s.link, { color: w.index === i ? C.accent : C.soft }]}
                  >
                    {move.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <IconButton
              label="Add exercise"
              icon={<Plus color={C.text} />}
              onPress={() => {
                Keyboard.dismiss()
                setChoose(true)
              }}
            />
          </View>
          <Editor
            key={w.index}
            workout={w}
            save={save}
            history={state.history}
            restSeconds={state.restSeconds}
          />
        </ScrollView>
      )}
      {!keyboard && w.restUntil != null && (
        <Rest
          key={w.restUntil}
          until={w.restUntil}
          change={(restUntil) => save({ ...w, restUntil })}
        />
      )}
      {!keyboard && !picking && (
        <View style={s.row}>
          <Button
            label={paused ? 'Resume' : 'Pause'}
            style={s.flex}
            variant="secondary"
            icon={paused ? <Play size={18} color={C.text} /> : <Pause size={18} color={C.text} />}
            onPress={() => {
              Keyboard.dismiss()
              save(togglePause(w, Date.now()))
            }}
          />
          <Button
            label="Finish"
            style={s.flex}
            variant="secondary"
            disabled={!count}
            icon={<Check size={18} color={C.green} />}
            onPress={() => end(true)}
          />
        </View>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 18, paddingVertical: 12, gap: 14, backgroundColor: C.bg },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  elapsed: { color: C.text, fontWeight: '700', fontSize: 24, fontVariant: ['tabular-nums'] },
  mini: { fontSize: 11, color: C.muted, fontWeight: '700', letterSpacing: 1.2 },
  link: { fontSize: 15, color: C.accent, fontWeight: '700' },
  action: {
    minHeight: 48,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  title: { fontSize: 23, color: C.text, fontWeight: '700', letterSpacing: -0.35 },
  body: { fontSize: 16, color: C.text, fontWeight: '600' },
  caption: { fontSize: 14, color: C.muted, lineHeight: 20 },
  card: { padding: 17, borderRadius: 24, gap: 13, backgroundColor: C.card },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderRadius: 16,
    gap: 14,
    paddingHorizontal: 18,
    minHeight: 60,
    paddingVertical: 10,
  },
  chip: {
    minHeight: 48,
    borderRadius: 18,
    maxWidth: 190,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  input: {
    marginTop: 8,
    color: C.text,
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minHeight: 64,
    paddingHorizontal: 10,
    textAlign: 'center',
    borderRadius: 16,
    backgroundColor: C.inset,
  },
  search: {
    flexDirection: 'row',
    gap: 10,
    paddingLeft: 14,
    alignItems: 'center',
    backgroundColor: C.inset,
    borderRadius: 16,
  },
  searchInput: { flex: 1, fontSize: 16, minHeight: 54, color: C.text },
  rest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: 20,
    backgroundColor: '#182927',
  },
  extra: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 6 },
})
