import { ChevronRight, Loader2, type LucideIcon } from 'lucide-react'

export function DataRow({
  Icon,
  label,
  onClick,
  loading = false,
  disabled = false,
  last = false,
}: {
  Icon: LucideIcon
  label: string
  onClick: () => void
  loading?: boolean
  disabled?: boolean
  last?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={[
        'flex min-h-[44px] w-full items-center gap-[13px] py-[13px] text-left transition-opacity disabled:opacity-50',
        last ? '' : 'border-b border-divider',
      ].join(' ')}
    >
      <Icon size={20} strokeWidth={1.75} className="text-muted" />
      <span className="flex-1 text-[14.5px] font-medium text-white">{label}</span>
      {loading ? (
        <Loader2 size={18} strokeWidth={2} className="animate-spin text-[#8b90f7]" />
      ) : (
        <ChevronRight size={17} strokeWidth={1.75} className="text-faint" />
      )}
    </button>
  )
}
