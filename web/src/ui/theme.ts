import { flushSync } from 'react-dom'
import type { ThemeName } from '../core/contract'
import { settings } from '../core/settings'
import { reducedMotion } from './motion'

const KEY = 'goski-theme'

function stored(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function apply(theme: ThemeName) {
  const swap = () => {
    document.documentElement.dataset.theme = theme
    flushSync(() => settings.setState({ theme }))
  }
  if (!reducedMotion() && 'startViewTransition' in document) document.startViewTransition(swap)
  else swap()
}

export function toggleTheme() {
  const next: ThemeName = settings.getState().theme === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* The choice just won't be remembered. */
  }
  apply(next)
}

/** Follows the OS setting until the person picks a theme themselves. */
export function followSystemTheme(): () => void {
  const query = matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (!stored()) apply(query.matches ? 'dark' : 'light')
  }
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
