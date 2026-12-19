import type { ReactNode } from 'react'
import { FloatingAction } from './FloatingAction'

/** @deprecated Use FloatingAction directly. */
export function StickyAction({ children }: { children: ReactNode }) {
  return (
    <FloatingAction>
      <div className="w-full">{children}</div>
    </FloatingAction>
  )
}
