import { NavLink } from 'react-router-dom'
import { Home, LayoutGrid, ChartNoAxesCombined, ClipboardList, Settings } from 'lucide-react'

const tabs = [
  { to: '/', label: 'Today', Icon: Home },
  { to: '/plans', label: 'Plans', Icon: ClipboardList },
  { to: '/history', label: 'Progress', Icon: ChartNoAxesCombined },
  { to: '/library', label: 'Library', Icon: LayoutGrid },
  { to: '/settings', label: 'Settings', Icon: Settings },
] as const

export function BottomNav() {
  return (
    <nav aria-label="Main" className="grid grid-cols-5 border-t border-divider py-1">
      {tabs.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            [
              'flex min-h-touch flex-col items-center justify-center gap-1 rounded-control py-1.5 focus-visible:-outline-offset-2',
              isActive ? 'text-accent' : 'text-faint',
            ].join(' ')
          }
        >
          {({ isActive }) => (
            <>
              <span className={isActive ? 'rounded-full bg-accent/15 px-3 py-1' : 'py-1'}>
                <Icon size={21} strokeWidth={isActive ? 2.3 : 1.8} aria-hidden="true" />
              </span>
              <span className="max-w-full break-words text-center text-caption font-semibold">
                {label}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
