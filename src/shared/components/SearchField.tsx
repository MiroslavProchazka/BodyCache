import { Search } from 'lucide-react'

interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

/** Full-width search input with a leading icon, on an inset fill (SPEC §5.8). */
export function SearchField({
  value,
  onChange,
  placeholder = 'Search exercises',
}: SearchFieldProps) {
  return (
    <div className="flex min-h-touch items-center gap-3 rounded-control bg-inset px-4 focus-within:ring-2 focus-within:ring-accent">
      <Search size={19} strokeWidth={1.75} className="flex-none text-faint" />
      <input
        type="search"
        inputMode="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-h-touch min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-faint focus:outline-none"
      />
    </div>
  )
}
