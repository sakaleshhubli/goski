import contract from '../../../internal/ascii/contract.json'

export type ThemeName = 'light' | 'dark'
export type PresetName = 'standard' | 'detailed' | 'blocks' | 'binary'
export type CharsetName = PresetName | 'custom'

export const CONTRACT = contract
export const LIMITS = contract.limits
const coverage: Record<string, number> = contract.coverage

export const isSupportedGlyph = (ch: string) => Object.hasOwn(coverage, ch)

/** Unique supported glyphs, ordered from least to most ink. Mirrors Ramp in Go. */
export function rankByCoverage(chars: string): string[] {
  const unique = [...new Set(chars)].filter(isSupportedGlyph)
  return unique.sort((a, b) => coverage[a]! - coverage[b]! || a.codePointAt(0)! - b.codePointAt(0)!)
}

export function rampFor(charset: CharsetName, custom: string): string[] {
  return rankByCoverage(charset === 'custom' ? custom : contract.charsets[charset])
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
