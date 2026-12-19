import { useEffect, useMemo, useState } from 'react'
import {
  AppState,
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Dumbbell,
  FileUp,
  History,
  Home as House,
  Play,
  Plus,
  Settings,
  Timer,
} from 'lucide-react-native'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import { Button, C, IconButton } from './ui'
import type { State, Update, Workout } from './types'

type Props = {
  state: State
  update: Update
  openWorkout: () => void
  onImport: () => void
}

const pages = [
  { title: 'Today', icon: House },
  { title: 'History', icon: History },
  { title: 'Settings', icon: Settings },
] as const
type Page = (typeof pages)[number]['title']

const date = (time: number, year = true) =>
  new Date(time).toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
  })
const clock = (time: number) =>
  new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const weight = (value: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' kg'
const plural = (value: number, unit: string) => value + ' ' + unit + (value === 1 ? '' : 's')
const timer = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')

function stats(work: Workout) {
  let count = 0,
    volume = 0
  for (const move of work.moves) {
    for (const set of move.sets) {
      count++
      volume += set.kg * set.reps
    }
  }
  return { count, volume }
}

function dateKey(ms: number) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function useToday() {
  const [day, setDay] = useState(() => dateKey(Date.now()))
  useEffect(() => {
    const refresh = () => setDay(dateKey(Date.now()))
    const sub = AppState.addEventListener('change', refresh)
    const interval = setInterval(refresh, 60000)
    return () => {
      clearInterval(interval)
      sub.remove()
    }
  }, [])
  return day
}

function Week({ today, history }: { today: number; history: Workout[] }) {
  const days = useMemo(() => {
    const d = new Date(today)
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label) => {
      const item = { label, day: d.getTime(), sets: 0, volume: 0 }
      d.setDate(d.getDate() + 1)
      return item
    })
    for (const workout of history) {
      if (workout.start < days[0].day) break
      const day = days.find((item) => item.day === dateKey(workout.start))
      if (!day) continue
      const { count, volume } = stats(workout)
      day.sets += count
      day.volume += volume
    }
    return days
  }, [history, today])
  const active = days.filter((d) => d.sets > 0).length
  const sets = days.reduce((a, d) => a + d.sets, 0)
  const volume = days.reduce((a, d) => a + d.volume, 0)
  return (
    <View style={s.card}>
      <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
        <Text style={s.heading}>This week</Text>
        <Text style={s.secondary}>{plural(active, 'active day')}</Text>
      </View>
      <View style={s.week}>
        {days.map(({ day, label, sets }) => (
          <View
            key={day}
            accessible
            accessibilityLabel={date(day, false) + ', ' + plural(sets, 'set')}
            style={s.day}
          >
            <Text style={[s.small, day === today && s.accent]}>{label}</Text>
            <View style={[s.dateCircle, day === today && s.today, sets > 0 && s.trained]}>
              {sets > 0 ? (
                <Check size={18} color={C.ink} strokeWidth={3} />
              ) : (
                <Text maxFontSizeMultiplier={1.35} style={[s.dayNumber, day === today && s.accent]}>
                  {new Date(day).getDate()}
                </Text>
              )}
            </View>
          </View>
        ))}
      </View>
      <View style={[s.divider, s.row, { flexWrap: 'wrap', justifyContent: 'space-between' }]}>
        <Text style={s.secondary}>{plural(sets, 'set')}</Text>
        <Text style={s.secondary}>{weight(volume)} lifted</Text>
      </View>
    </View>
  )
}

// Weight plates in the app palette. No downloaded images are needed at startup.
function Plates() {
  return (
    <Svg width={94} height={94} viewBox="0 0 100 100" accessible={false}>
      <Circle cx={50} cy={50} r={45} fill="#393c69" />
      <Circle cx={50} cy={50} r={37} fill="#484c87" />
      <G transform="rotate(-32 50 50)">
        <Rect x={6} y={46} width={88} height={9} rx={3} fill={C.soft} />
        <Rect x={6} y={51} width={88} height={4} rx={2} fill="#8d8dc9" />
        {[14, 76].map((x) => (
          <Rect key={x} x={x} y={33} width={10} height={34} rx={4} fill="#8387e9" />
        ))}
        {[24, 62].map((x) => (
          <G key={x}>
            <Rect x={x} y={24} width={14} height={52} rx={5} fill={C.accent} />
            <Path
              d={'M ' + (x + 4) + ' 30 v 12'}
              stroke="#eceeff"
              strokeWidth={3}
              strokeLinecap="round"
            />
          </G>
        ))}
      </G>
      <Path
        d="M75 26v-14 M68 19h14 M23 88v-10 M18 83h10"
        stroke={C.green}
        strokeWidth={3}
        strokeLinecap="round"
      />
    </Svg>
  )
}

function Intro({ active }: { active?: Workout }) {
  return (
    <View style={[s.card, s.intro]}>
      <View style={s.fill}>
        <Text style={s.tag}>{active ? 'STARTED ' + clock(active.start) : 'BODYCACHE'}</Text>
        <Text style={s.headline}>
          {active ? (active.pausedAt ? 'Workout paused' : 'In progress') : 'Your first workout'}
        </Text>
        <Text style={s.body}>
          {active
            ? [active.moves[active.index]?.name, plural(stats(active).count, 'set') + ' saved']
                .filter(Boolean)
                .join(' · ')
            : 'Log a set. See your numbers next time, even offline.'}
        </Text>
      </View>
      <Plates />
    </View>
  )
}

function WorkoutCard({ work, onOpen }: { work: Workout; onOpen: () => void }) {
  const { count, volume } = stats(work)
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      style={({ pressed }) => [s.card, s.row, pressed && s.pressed]}
    >
      <View style={s.fill}>
        <Text style={s.small}>
          {date(work.start)} · {clock(work.start)}
        </Text>
        <Text numberOfLines={2} style={s.heading}>
          {work.moves
            .filter((move) => move.sets.length)
            .map((move) => move.name)
            .join(' · ') || 'Workout'}
        </Text>
        <Text style={s.secondary}>
          {plural(count, 'set')} · {weight(volume)} lifted
        </Text>
      </View>
      <ChevronRight size={20} color={C.accent} />
    </Pressable>
  )
}

function Detail({ work, back }: { work: Workout; back: () => void }) {
  const { count, volume } = stats(work)
  // A backup may have thousands of entries in one exercise. Virtualize individual sets.
  const sections = work.moves
    .filter((move) => move.sets.length)
    .map((move, index) => ({
      key: String(index),
      name: move.name,
      data: move.sets,
    }))
  const minutes = work.end && Math.round((work.end - work.start - work.pausedMs) / 60000)
  return (
    <View style={s.root}>
      <View style={[s.top, s.row]}>
        <IconButton icon={<ArrowLeft color={C.soft} />} label="Back" onPress={back} />
        <View style={s.fill}>
          <Text style={s.small}>
            {date(work.start)} · {clock(work.start)}
          </Text>
          <Text style={s.headline} accessibilityRole="header">
            Workout details
          </Text>
        </View>
      </View>
      <SectionList
        contentContainerStyle={[s.list, { gap: 0 }]}
        sections={sections}
        stickySectionHeadersEnabled={false}
        keyExtractor={(_, index) => String(index)}
        ListHeaderComponent={
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            <Text style={s.summary}>
              {plural(count, 'set')} · {weight(volume)} lifted
            </Text>
            {minutes != null && minutes > 0 && (
              <View style={[s.row, { gap: 5 }]}>
                <Clock3 size={15} color={C.muted} />
                <Text style={s.secondary}>{minutes} min</Text>
              </View>
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={s.sectionHeading}>
            <Text style={s.heading}>{section.name}</Text>
          </View>
        )}
        renderItem={({ item: set, index, section }) => (
          <View style={[s.row, s.sectionRow, index === section.data.length - 1 && s.sectionEnd]}>
            <Text style={[s.small, s.fill]}>Set {index + 1}</Text>
            <Text style={s.set}>
              {set.kg ? weight(set.kg) + ' × ' : ''}
              {plural(set.reps, 'rep')}
            </Text>
          </View>
        )}
      />
    </View>
  )
}

function Preferences({ state, update, onImport }: Pick<Props, 'state' | 'update' | 'onImport'>) {
  const [beforeImport, setBeforeImport] = useState(state.history.length)
  const added = state.history.length - beforeImport
  return (
    <>
      <View style={s.card}>
        <View style={s.row}>
          <Timer size={21} color={C.accent} />
          <Text style={s.heading}>Rest between sets</Text>
        </View>
        <Text style={s.secondary}>Applies from your next set.</Text>
        <View style={s.choices}>
          {[30, 45, 60, 90, 120, 150, 180, 240, 0].map((seconds) => {
            const selected = seconds === state.restSeconds
            return (
              <Pressable
                key={seconds}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={seconds ? seconds + ' seconds' : 'Off'}
                onPress={() => update({ ...state, restSeconds: seconds })}
                style={({ pressed }) => [s.choice, selected && s.selected, pressed && s.pressed]}
              >
                <Text style={[s.set, selected && { color: C.ink }]}>
                  {seconds ? timer(seconds) : 'Off'}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <FileUp size={21} color={C.accent} />
          <Text style={s.heading}>Import history</Text>
        </View>
        <Text style={s.secondary}>
          In BodyCache on the web, choose Back up now. Select the unencrypted v3 JSON file here (up
          to 16 MiB).
        </Text>
        <Text style={s.secondary}>
          Only finished strength and unassisted bodyweight sets transfer. Photos, plans and notes
          stay on the web.
        </Text>
        {added > 0 && (
          <Text accessibilityLiveRegion="polite" style={[s.summary, { color: C.green }]}>
            {plural(added, 'workout')} added to History.
          </Text>
        )}
        <Button
          label="Choose JSON file"
          variant="secondary"
          onPress={() => {
            setBeforeImport(state.history.length)
            onImport()
          }}
        />
      </View>
      <Text style={s.secondary}>Workouts stay on this device. There’s no cloud sync.</Text>
    </>
  )
}

export function Home({ state, update, openWorkout, onImport }: Props) {
  const [page, setPage] = useState<Page>('Today')
  const [detail, setDetail] = useState<Workout>()
  const today = useToday()
  const history = useMemo(
    () => [...state.history].sort((a, b) => b.start - a.start),
    [state.history],
  )
  const last = history[0]
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (detail) setDetail(undefined)
      else if (page !== 'Today') setPage('Today')
      else return false
      return true
    })
    return () => sub.remove()
  }, [detail, page])
  if (detail) return <Detail work={detail} back={() => setDetail(undefined)} />
  return (
    <View style={s.root}>
      <View style={s.top}>
        <Text style={s.tag}>
          {page === 'Today'
            ? date(today, false).toUpperCase()
            : page === 'History'
              ? plural(history.length, 'workout').toUpperCase()
              : 'BODYCACHE'}
        </Text>
        <Text accessibilityRole="header" style={s.title}>
          {page}
        </Text>
      </View>
      {page === 'History' ? (
        <FlatList
          data={history}
          contentContainerStyle={s.list}
          keyExtractor={(item, index) => item.start + '-' + index}
          renderItem={({ item }) => <WorkoutCard work={item} onOpen={() => setDetail(item)} />}
          ListEmptyComponent={
            <View style={s.card}>
              <Dumbbell size={28} color={C.accent} />
              <Text style={s.heading}>No workouts yet</Text>
              <Text style={s.body}>
                Finish a workout to review each set here, or import history from Settings.
              </Text>
              <Button
                label="Go to Settings"
                variant="secondary"
                onPress={() => setPage('Settings')}
              />
            </View>
          }
        />
      ) : (
        <ScrollView key={page} style={s.fill} contentContainerStyle={s.list}>
          {page === 'Settings' ? (
            <Preferences state={state} update={update} onImport={onImport} />
          ) : (
            <>
              {(!last || state.active) && <Intro active={state.active} />}
              <Week today={today} history={history} />
              {last && (
                <>
                  <View style={[s.row, { justifyContent: 'space-between' }]}>
                    <Text style={s.heading}>Last workout</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPage('History')}
                      style={({ pressed }) => [s.all, pressed && s.pressed]}
                    >
                      <Text style={s.summary}>View all</Text>
                      <ArrowUpRight size={17} color={C.accent} />
                    </Pressable>
                  </View>
                  <WorkoutCard work={last} onOpen={() => setDetail(last)} />
                </>
              )}
            </>
          )}
        </ScrollView>
      )}
      {(page === 'Today' || state.active) && (
        <View style={s.footer}>
          <Button
            label={state.active ? 'Resume workout' : 'Start workout'}
            onPress={openWorkout}
            icon={
              state.active ? (
                <Play size={20} color={C.ink} fill={C.ink} />
              ) : (
                <Plus size={22} color={C.ink} />
              )
            }
            style={s.action}
          />
        </View>
      )}
      <View style={s.nav}>
        {pages.map(({ title, icon: Icon }) => {
          const selected = title === page
          return (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={title}
              accessibilityLabel={title}
              onPress={() => setPage(title)}
              style={({ pressed }) => [s.tab, pressed && s.pressed]}
            >
              <View style={[s.pill, selected && s.current]}>
                <Icon
                  color={selected ? C.accent : C.muted}
                  size={22}
                  strokeWidth={selected ? 2.3 : 1.75}
                />
              </View>
              <Text style={[s.small, selected && s.accent]}>{title}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  fill: { flex: 1 },
  top: { paddingHorizontal: 22, paddingTop: 17, paddingBottom: 16, gap: 3 },
  tag: { color: C.accent, fontSize: 12, letterSpacing: 1.2, fontWeight: '700' },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: -0.85, color: C.text },
  headline: {
    fontSize: 23,
    letterSpacing: -0.5,
    fontWeight: '700',
    color: C.text,
    marginVertical: 6,
  },
  heading: { fontSize: 18, letterSpacing: -0.2, fontWeight: '700', color: C.text, flexShrink: 1 },
  list: { paddingHorizontal: 20, paddingBottom: 20, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionHeading: {
    padding: 17,
    marginTop: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: C.card,
  },
  sectionRow: {
    backgroundColor: C.card,
    paddingHorizontal: 17,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  sectionEnd: { borderBottomLeftRadius: 24, borderBottomRightRadius: 24, paddingBottom: 16 },
  card: { padding: 17, borderRadius: 24, backgroundColor: C.card, gap: 11 },
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#252847',
    borderWidth: 1,
    borderColor: '#363a60',
    paddingVertical: 21,
  },
  body: { fontSize: 15, lineHeight: 22, color: C.soft },
  secondary: { fontSize: 14, lineHeight: 20, color: C.muted, fontVariant: ['tabular-nums'] },
  small: { fontSize: 12, color: C.muted, fontWeight: '500' },
  summary: { fontSize: 14, color: C.accent, fontWeight: '600' },
  set: {
    fontSize: 16,
    fontWeight: '700',
    color: C.text,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  accent: { color: C.accent, fontWeight: '700' },
  week: { flexDirection: 'row', marginVertical: 4, justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 7 },
  dateCircle: {
    width: '94%',
    aspectRatio: 1,
    maxWidth: 38,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#242735',
  },
  today: { borderWidth: 1.5, borderColor: C.accent, backgroundColor: '#2b2e4a' },
  trained: { backgroundColor: C.green, borderColor: C.green },
  dayNumber: { color: C.soft, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  divider: { paddingTop: 11, borderTopWidth: 1, borderTopColor: C.border },
  all: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 48 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexGrow: 1,
    flexBasis: '29%',
    minHeight: 50,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: C.inset,
  },
  selected: { backgroundColor: C.accent },
  pressed: { opacity: 0.72 },
  footer: { paddingHorizontal: 20, paddingVertical: 12 },
  action: { minHeight: 56, borderRadius: 18 },
  nav: { flexDirection: 'row', borderTopColor: C.card, borderTopWidth: 1, paddingHorizontal: 12 },
  tab: { flex: 1, alignItems: 'center', paddingTop: 9, paddingBottom: 10, gap: 4 },
  pill: { width: 58, height: 32, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  current: { backgroundColor: '#272a45' },
})
