import { useState } from 'react'
import { ChevronDown, TrendingUp } from 'lucide-react'
import type { Unit } from '@/shared/utils/units'
import { Button } from '@/shared/components/Button'
import { isValidRule, type ProgressionRule } from './progression'

export function ProgressionControl({
  rule,
  type,
  unit,
  onChange,
}: {
  rule: ProgressionRule | null
  type: ProgressionRule['type']
  unit: Unit
  onChange: (rule: ProgressionRule | null) => boolean
}) {
  const [open, setOpen] = useState(false)
  const [min, setMin] = useState(String(rule?.minReps ?? ''))
  const [max, setMax] = useState(String(rule?.maxReps ?? ''))
  const [step, setStep] = useState(String(rule?.step ?? ''))
  const [error, setError] = useState('')
  const stepUnit = rule?.unit ?? unit
  function save(enabled: boolean) {
    const value = {
      minReps: Number(min),
      maxReps: Number(max),
      step: Number(step.replace(',', '.')),
      type,
      unit: stepUnit,
    }
    if (enabled && !isValidRule(value)) {
      setError(
        'Use positive whole reps, a maximum at least as high as the minimum and a positive increase in ' +
          (stepUnit === 'lb' ? 'whole lb.' : 'steps of 0.1 kg.'),
      )
      return
    }
    if (!onChange(enabled ? value : null)) {
      setError('Could not update this rule. Check local storage or reopen this exercise.')
      return
    }
    if (!enabled) setStep('')
    setOpen(false)
    setError('')
  }

  return (
    <section className="mt-1 border-t border-divider py-1">
      <button
        type="button"
        className="flex min-h-touch w-full items-center gap-2 text-sm font-semibold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <TrendingUp className="text-accent" size={17} aria-hidden="true" />
        <span>Progression</span>
        <span className="ml-auto text-right text-caption text-muted">
          {rule
            ? rule.minReps + '–' + rule.maxReps + ' reps · +' + rule.step + ' ' + rule.unit
            : 'Off'}
        </span>
        <ChevronDown aria-hidden="true" size={16} className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div className="space-y-3 pb-3">
          <p className="text-sm text-muted">
            Add one rep to the matching set from your last workout. At the maximum, increase{' '}
            {type === 'bodyweight' ? 'added weight' : 'weight'} and return to the minimum. Only new
            sets get suggestions. Plans and drafts stay unchanged.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Min reps', text: min, set: setMin },
              { label: 'Max reps', text: max, set: setMax },
              { label: 'Add ' + stepUnit, text: step, set: setStep },
            ].map(({ label, text, set }, i) => (
              <label key={label} className="text-caption font-medium text-muted">
                {label}
                <input
                  type="text"
                  inputMode={i === 2 && stepUnit === 'kg' ? 'decimal' : 'numeric'}
                  value={text}
                  onChange={(event) => set(event.target.value)}
                  className="mt-1 min-h-touch w-full rounded-xl border border-divider bg-surface px-2 text-center text-base font-semibold text-white tnum"
                />
              </label>
            ))}
          </div>
          <p className="text-caption text-muted">
            For this exercise on this device. Review before completing each set.
          </p>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            {rule && (
              <Button variant="secondary" onClick={() => save(false)}>
                Turn off
              </Button>
            )}
            <Button className="flex-1" onClick={() => save(true)}>
              {rule ? 'Save rule' : 'Enable progression'}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
