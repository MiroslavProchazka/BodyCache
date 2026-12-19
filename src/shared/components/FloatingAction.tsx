import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ActionSlot } from './actionSlot'

interface FloatingActionProps {
  children: ReactNode
  /** @deprecated AppShell positions actions above navigation automatically. */
  raised?: boolean
  className?: string
}

/** The route owns its controls. The shell owns placement and safe-area space. */
export function FloatingAction({ children, className = '' }: FloatingActionProps) {
  const slot = useContext(ActionSlot)
  const row = <div className={['flex gap-2 px-gutter py-2', className].join(' ')}>{children}</div>
  return slot ? createPortal(row, slot) : row
}

interface ActionPillProps {
  label: string
  /** Optional second line, e.g. "3 exercises · 12:34". */
  sublabel?: ReactNode
  /** Trailing Lucide glyph, rendered inside a dark circle. */
  icon: ReactNode
  onClick: () => void
  ariaLabel?: string
  className?: string
}

/**
 * The primary page action: label (+ optional sublabel) on the left, a
 * dark icon circle on the right.
 */
export function ActionPill({
  label,
  sublabel,
  icon,
  onClick,
  ariaLabel,
  className = '',
}: ActionPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      className={[
        'flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 rounded-control bg-accent py-2 pl-5 pr-2 text-ink transition-transform active:scale-[0.985]',
        className,
      ].join(' ')}
    >
      <span className="flex min-w-0 flex-col break-words text-left">
        <span
          className={[
            'font-display font-bold leading-[1.15] tracking-[-0.01em] text-ink',
            sublabel != null ? 'text-[16px]' : 'text-[17px]',
          ].join(' ')}
        >
          {label}
        </span>
        {sublabel != null && (
          <span className="tnum text-caption font-semibold text-ink/80">{sublabel}</span>
        )}
      </span>
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-ink text-accent">
        {icon}
      </span>
    </button>
  )
}

interface SecondaryPillProps {
  label: string
  icon?: ReactNode
  onClick: () => void
  ariaLabel?: string
  /** Flex-grow ratio next to the primary pill (default 1). */
  className?: string
}

/**
 * The ghost secondary pill for split actions (e.g. Pause | Finish) — surface
 * fill + hairline border, no gradient.
 */
export function SecondaryPill({
  label,
  icon,
  onClick,
  ariaLabel,
  className = '',
}: SecondaryPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      className={[
        'flex min-h-touch flex-1 items-center justify-center gap-2 rounded-control border border-divider bg-surface py-3 text-control font-semibold text-soft transition-transform active:scale-[0.985]',
        className,
      ].join(' ')}
    >
      {icon}
      {label}
    </button>
  )
}
