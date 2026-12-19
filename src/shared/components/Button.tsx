import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'outline'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  fullWidth?: boolean
  children: ReactNode
}

const base =
  'inline-flex min-h-touch items-center justify-center gap-2 rounded-control px-5 py-3 text-base font-bold transition-transform active:scale-[0.99] disabled:pointer-events-none'

const variants: Record<Variant, string> = {
  // Main action (Save, Done, Start).
  primary: 'bg-accent text-ink disabled:bg-inset disabled:text-faint',
  // Surface ghost pill — quieter secondary action.
  secondary: 'border border-divider bg-surface text-soft disabled:opacity-40',
  // Subtle neon-tinted outline — additive actions like "Add exercise".
  outline: 'border border-accent/50 bg-accent/10 text-accent disabled:opacity-40',
}

/** Mobile-first button with a large tap target. */
export function Button({
  variant = 'primary',
  fullWidth = false,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={[base, variants[variant], fullWidth ? 'w-full' : '', className].join(' ')}
      {...rest}
    >
      {children}
    </button>
  )
}
