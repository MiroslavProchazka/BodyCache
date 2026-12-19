import type { Data } from './data'
export const card = 'rounded-3xl bg-surface p-4'
export const caption = 'text-sm leading-5 text-muted'
export const field =
  'mt-1 block w-full min-w-0 min-h-touch rounded-control border border-divider bg-inset px-3 text-base font-medium text-white'
export const label = 'block min-w-0 text-caption font-medium text-soft'
export const heading = 'text-lg font-bold tracking-tight'
export type Save = (next: Data | null, message: string) => boolean
