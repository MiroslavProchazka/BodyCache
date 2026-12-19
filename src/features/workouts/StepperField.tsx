import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toDisplayWeight, fromDisplayWeight, type Unit } from '@/shared/utils/units'
import type { SetFieldDef } from './setFields'
/** Clamp a canonical field value: ≥0, whole numbers for integer fields, else 0.1. */
const clampFieldValue = (value: number, f: SetFieldDef): number =>
  Math.max(0, f.integer ? Math.round(value) : Math.round(value * 10) / 10)

/**
 * A single set-field control (SPEC steppers + TWEAK T6 typed entry): a −/+
 * stepper on either side of a big, editable value. The value is a real input
 * (`inputmode` decimal/numeric) that selects on focus, shows a neon-outlined
 * inset box while focused, and caches valid values as typed — clamped to ≥0, rounded for
 * integer fields, reverting to the previous value when left empty. Weight is
 * typed in the active unit and stored back in kg; minutes are typed as minutes.
 */
export function StepperField({
  field,
  value,
  unit,
  onCommit,
}: {
  field: SetFieldDef
  /** Canonical stored value (kg for weight, seconds for minute fields). */
  value: number
  unit: Unit
  onCommit: (canonical: number) => void
}) {
  /** Canonical value → the string shown in the active unit. */
  const toDisplay = (v: number): string => {
    if (field.isWeight) return String(toDisplayWeight(v, unit))
    if (field.displayAsMinutes) return String(Number((v / 60).toFixed(2)))
    return String(v)
  }

  const [text, setText] = useState(() => toDisplay(value))
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Keep the field in sync with stepper changes while the user isn't typing.
  useEffect(() => {
    if (!focused) setText(toDisplay(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, unit, focused])

  const change = (raw: string) => {
    setText(raw)
    const t = raw.trim().replace(',', '.')
    const n = Number(t)
    if (t === '' || !Number.isFinite(n)) return
    const canonical = field.isWeight
      ? fromDisplayWeight(n, unit)
      : field.displayAsMinutes
        ? n * 60
        : n
    const clamped = clampFieldValue(canonical, field)
    if (clamped <= Number.MAX_SAFE_INTEGER) onCommit(clamped)
  }

  const label = field.isWeight ? `${field.label} (${unit})` : field.label
  const onStep = (dir: 1 | -1) => onCommit(clampFieldValue(value + dir * field.step, field))

  return (
    <div className="flex items-center gap-3">
      <StepButton onClick={() => onStep(-1)} label={`Decrease ${field.label}`}>
        <Minus size={21} strokeWidth={2} />
      </StepButton>
      <div className="flex min-w-0 flex-1 flex-col items-center">
        <input
          ref={inputRef}
          type="text"
          inputMode={field.integer && !field.displayAsMinutes ? 'numeric' : 'decimal'}
          value={text}
          aria-label={label}
          onFocus={(e) => {
            setFocused(true)
            e.currentTarget.select()
          }}
          onChange={(e) => change(e.target.value)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') inputRef.current?.blur()
          }}
          className="w-full rounded-control bg-transparent text-center font-display text-4xl font-bold tracking-tight tnum text-white outline-none focus:bg-inset focus:ring-2 focus:ring-accent"
        />
        <div className="mt-1 text-caption font-semibold uppercase tracking-[0.08em] text-muted">
          {label}
        </div>
      </div>
      <StepButton onClick={() => onStep(1)} label={`Increase ${field.label}`}>
        <Plus size={21} strokeWidth={2} />
      </StepButton>
    </div>
  )
}

/** Round inset stepper button (− / +), sized to its field's prominence. */
function StepButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void
  label: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-touch w-touch flex-none items-center justify-center rounded-control bg-inset text-white transition-transform active:scale-[0.94]"
    >
      {children}
    </button>
  )
}
