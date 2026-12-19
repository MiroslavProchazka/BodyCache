interface ChipOption {
  readonly value: string
  readonly label: string
}

interface FilterChipsProps {
  options: readonly ChipOption[]
  /** Currently selected value (null = first/"All"). */
  value: string | null
  onChange: (value: string | null) => void
  /** Value that represents "no filter" (rendered as an always-on chip). */
  allValue?: string
  ariaLabel?: string
}

/**
 * Horizontal pill filter row (body parts, etc.).
 * Hides its scrollbar and bleeds to the screen edges.
 */
export function FilterChips({ options, value, onChange, allValue, ariaLabel }: FilterChipsProps) {
  return (
    <div
      role="group"
      className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const isAll = allValue != null && opt.value === allValue
        const active = isAll ? value == null : value === opt.value
        return (
          <button
            key={opt.value}
            aria-pressed={active}
            type="button"
            onClick={() => onChange(isAll ? null : active ? null : opt.value)}
            className={[
              'min-h-touch min-w-touch shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
              active ? 'border-accent bg-accent text-ink' : 'border-transparent bg-inset text-soft',
            ].join(' ')}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
