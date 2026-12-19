import { createContext } from 'react'

/** One shared destination for route-owned controls, outside the scrolling main. */
export const ActionSlot = createContext<HTMLDivElement | null>(null)
