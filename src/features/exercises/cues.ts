/** Form cues and personal notes are separate. Older imports copied catalog
 * cues into notes. Recognize only exact matches, preserving edited text. */
import type { StarterExercise } from './starterCatalog'
import { normalizeExerciseName } from './exerciseName'

/** Cues for seeded exercises, keyed by normalized name. */
const CUES: Record<string, readonly string[]> = {
  [normalizeExerciseName('Barbell Bench Press')]: [
    'Lie flat, feet planted, slight arch in your lower back.',
    'Grip just wider than shoulder-width, wrists stacked over elbows.',
    'Unrack and lower the bar to mid-chest under control.',
    'Drive up and slightly back toward your face. Breathe out at the top.',
    'Keep your shoulder blades pinned back the whole set.',
  ],
  [normalizeExerciseName('Lat Pulldown')]: [
    'Set the knee pad snug against your thighs.',
    'Grab the bar slightly wider than shoulder-width, palms forward.',
    'Pull your shoulders back and down before you start.',
    'Drive the bar to your collarbone through your elbows.',
    'Control the bar back up until your arms are fully extended.',
  ],
  [normalizeExerciseName('Leg Press')]: [
    'Sit back with your spine and hips flat against the pad.',
    'Place feet shoulder-width, mid-platform.',
    'Lower until your knees reach about 90°.',
    'Press through your heels — don’t lock the knees out hard.',
    'Keep your lower back glued to the seat throughout.',
  ],
  [normalizeExerciseName('Dumbbell Shoulder Press')]: [
    'Sit tall, dumbbells at shoulder height, palms forward.',
    'Brace your core and keep ribs down.',
    'Press overhead until your arms are nearly straight.',
    'Lower under control back to your shoulders.',
    'Avoid arching your back to push the weight.',
  ],
  [normalizeExerciseName('Seated Cable Row')]: [
    'Sit with a slight knee bend and a tall chest.',
    'Grab the handle, arms extended, shoulders relaxed.',
    'Pull to your stomach, driving your elbows back.',
    'Squeeze your shoulder blades together at the end.',
    'Return slowly until you feel a stretch.',
  ],
  [normalizeExerciseName('Incline Dumbbell Press')]: [
    'Set the bench to about 30°.',
    'Start with dumbbells at upper-chest height.',
    'Press up and slightly together over your chest.',
    'Lower under control to a deep stretch.',
    'Keep your wrists stacked over your elbows.',
  ],
  [normalizeExerciseName('Leg Extension')]: [
    'Adjust the pad to sit on your lower shins.',
    'Sit back fully against the seat.',
    'Extend until your legs are straight, squeeze the quad.',
    'Lower under control — don’t let the stack slam.',
    'Keep your hips down on the seat.',
  ],
  [normalizeExerciseName('Dumbbell Curl')]: [
    'Stand tall, dumbbells at your sides, palms forward.',
    'Keep your elbows pinned to your ribs.',
    'Curl up by contracting your biceps — no swinging.',
    'Squeeze at the top, then lower slowly.',
    'Control the negative for the full count.',
  ],
}

/** Generic fallback cues for user-created exercises (or any unmatched name). */
export const GENERIC_CUES: readonly string[] = [
  'Set up with a stable, neutral spine.',
  'Choose a weight you can move for clean reps.',
  'Move through the full range under control.',
  'Exhale on the effort; keep tension on the target muscle.',
  'Reset your position between reps if needed.',
]

/**
 * Split a free-text instruction blob (the imported dataset cues, stored as an
 * exercise's `notes`) into sentence-sized steps for the numbered "How to" list.
 * Returns `[]` for empty/whitespace-only input.
 *
 * Splits on whitespace that follows sentence punctuation. We mark those
 * boundaries with a newline and split on it rather than using a lookbehind
 * (`(?<=…)`) — iOS Safari / WKWebView before 16.4 don't support regex
 * lookbehind and would throw a SyntaxError, and this app is mobile-first.
 */
export function stepsFromNotes(notes: string): string[] {
  return notes
    .replace(/([.!?])\s+/g, '$1\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function exerciseGuidance(
  exercise: { name?: string | null; notes?: string | null },
  catalog: readonly StarterExercise[] | null,
) {
  const name = normalizeExerciseName(exercise.name ?? '')
  const catalogCues = catalog
    ?.find((entry) => normalizeExerciseName(entry.name) === name)
    ?.cues?.trim()
  const notes = exercise.notes?.trim()
  const steps = catalogCues
    ? stepsFromNotes(catalogCues)
    : Object.hasOwnProperty.call(CUES, name)
      ? CUES[name]
      : GENERIC_CUES
  return { steps, personalNotes: notes && notes !== catalogCues ? notes : null }
}
