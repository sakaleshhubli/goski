// The conversion core. internal/ascii/convert.go mirrors this line for line;
// the golden tests fail if the two drift apart.
import { CONTRACT, hexToRgb, type ThemeName } from './contract'

export interface Pixels {
  width: number
  height: number
  /** Straight (not premultiplied) RGBA. */
  data: Uint8Array | Uint8ClampedArray
}

export interface ConvertParams {
  cols: number
  contrast: number
  invert: boolean
  color: boolean
  theme: ThemeName
  /** Number of glyphs in the ranked ramp. */
  levels: number
}

export interface Grid {
  cols: number
  rows: number
  /** Index into the ranked ramp, row by row. */
  glyphs: Uint8Array
  /** Three bytes per cell, present when color is on. */
  rgb?: Uint8Array
}

export function rowsFor(cols: number, width: number, height: number): number {
  return Math.max(1, Math.round(((cols * height) / width) * CONTRACT.cellAspect))
}

/** First and one-past-last source pixel covered by cell i. Always at least one pixel. */
function span(i: number, cells: number, size: number): [number, number] {
  const start = Math.floor((i * size) / cells)
  return [start, Math.max(start + 1, Math.floor(((i + 1) * size) / cells))]
}

export function convert(src: Pixels, p: ConvertParams): Grid {
  const { width, height, data } = src
  const cols = p.cols
  const rows = rowsFor(cols, width, height)
  const paper = hexToRgb(CONTRACT.themes[p.theme].paper)
  const lum = CONTRACT.luminance
  const k = CONTRACT.contrast
  const factor = (k.numerator * (p.contrast + k.range)) / (k.range * (k.numerator - p.contrast))
  const glyphs = new Uint8Array(cols * rows)
  const rgb = p.color ? new Uint8Array(cols * rows * 3) : undefined

  for (let y = 0; y < rows; y++) {
    const [y0, y1] = span(y, rows, height)
    for (let x = 0; x < cols; x++) {
      const [x0, x1] = span(x, cols, width)
      let r = 0
      let g = 0
      let b = 0
      let alpha = 0
      for (let sy = y0; sy < y1; sy++) {
        let o = (sy * width + x0) * 4
        for (let sx = x0; sx < x1; sx++, o += 4) {
          const a = data[o + 3]!
          const inv = 255 - a
          // Composite each pixel onto the paper color, rounding to nearest.
          r += ((data[o]! * a + paper[0] * inv + 127) / 255) | 0
          g += ((data[o + 1]! * a + paper[1] * inv + 127) / 255) | 0
          b += ((data[o + 2]! * a + paper[2] * inv + 127) / 255) | 0
          alpha += a
        }
      }
      const n = (x1 - x0) * (y1 - y0)
      const half = Math.floor(n / 2)
      r = Math.floor((r + half) / n)
      g = Math.floor((g + half) / n)
      b = Math.floor((b + half) / n)

      const cell = y * cols + x
      if (rgb) {
        rgb[cell * 3] = r
        rgb[cell * 3 + 1] = g
        rgb[cell * 3 + 2] = b
      }
      // A fully transparent cell is bare paper: leave it blank in both themes.
      if (alpha === 0) continue

      const l = lum.r * r + lum.g * g + lum.b * b
      const v = Math.min(1, Math.max(0, (factor * (l - k.pivot) + k.pivot) / 255))
      let density = p.theme === 'dark' ? v : 1 - v
      if (p.invert) density = 1 - density
      glyphs[cell] = Math.min(p.levels - 1, Math.floor(density * p.levels))
    }
  }
  return { cols, rows, glyphs, rgb }
}

/** Manual box-average resize, used to cap the preview source. */
export function downscale(src: Pixels, maxEdge: number): Pixels {
  const scale = maxEdge / Math.max(src.width, src.height)
  if (scale >= 1) return src
  const width = Math.max(1, Math.round(src.width * scale))
  const height = Math.max(1, Math.round(src.height * scale))
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const [y0, y1] = span(y, height, src.height)
    for (let x = 0; x < width; x++) {
      const [x0, x1] = span(x, width, src.width)
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = y0; sy < y1; sy++) {
        let o = (sy * src.width + x0) * 4
        for (let sx = x0; sx < x1; sx++, o += 4) {
          // Weight color by alpha so hidden pixels don't bleed into edges.
          const pa = src.data[o + 3]!
          r += src.data[o]! * pa
          g += src.data[o + 1]! * pa
          b += src.data[o + 2]! * pa
          a += pa
        }
      }
      const t = (y * width + x) * 4
      if (a > 0) {
        data[t] = Math.round(r / a)
        data[t + 1] = Math.round(g / a)
        data[t + 2] = Math.round(b / a)
        data[t + 3] = Math.max(1, Math.round(a / ((x1 - x0) * (y1 - y0))))
      }
    }
  }
  return { width, height, data }
}

export function toLines(grid: Grid, ramp: string[]): string[] {
  const lines: string[] = []
  for (let y = 0; y < grid.rows; y++) {
    let line = ''
    for (let x = 0; x < grid.cols; x++) line += ramp[grid.glyphs[y * grid.cols + x]!]
    lines.push(line)
  }
  return lines
}

export function toText(grid: Grid, ramp: string[]): string {
  return toLines(grid, ramp).map((l) => l.replace(/ +$/, '')).join('\n') + '\n'
}
