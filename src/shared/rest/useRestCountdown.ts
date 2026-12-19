import { createContext, useContext } from 'react'

export const CountdownContext = createContext<{ remaining: number | null; total: number }>({
  remaining: null,
  total: 0,
})
export const useRestCountdown = () => useContext(CountdownContext)
