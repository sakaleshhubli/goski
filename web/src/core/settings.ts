import { rampFor, type CharsetName, type ThemeName } from './contract'
import { createStore } from './store'

export interface Settings {
  cols: number
  contrast: number
  invert: boolean
  color: boolean
  charset: CharsetName
  custom: string
  theme: ThemeName
}

export const settings = createStore<Settings>({
  cols: 120,
  contrast: 0,
  invert: false,
  color: false,
  charset: 'standard',
  custom: ' .oO@',
  theme: typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
})

/** The ranked ramp, or the standard one while a custom set is still too short. */
export function activeRamp(s: Settings): string[] {
  const ramp = rampFor(s.charset, s.custom)
  return ramp.length >= 2 ? ramp : rampFor('standard', '')
}
