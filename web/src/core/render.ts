// Canvas-only renderer. Monochrome draws one fillText per row. Color draws the
// glyphs as a mask, then fills it from a one-pixel-per-cell color bitmap.
import { CONTRACT } from './contract'
import type { Frame } from './bridge'

export const FONT_FAMILY = 'IBM Plex Mono'
const CELL_W_PER_H = CONTRACT.advanceEm / CONTRACT.lineHeightEm

export interface Layout {
  width: number
  height: number
  cellW: number
  cellH: number
}

/** Largest CSS size with the grid's aspect that fits inside the box. */
export function fit(cols: number, rows: number, boxW: number, boxH: number): Layout {
  const cellW = Math.max(0.5, Math.min(boxW / cols, (boxH / rows) * CELL_W_PER_H))
  const cellH = cellW / CELL_W_PER_H
  return { width: cellW * cols, height: cellH * rows, cellW, cellH }
}

/** Stable pseudo-random value in [0, 1) for a cell. */
function jitter(x: number, y: number): number {
  const h = Math.imul(x * 374761393 + y * 668265263, 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * The line for row y at sweep progress p (0 to 1). Cells settle diagonally from
 * the top left; just before settling, a cell flickers through other glyphs.
 */
function sweepLine(frame: Frame, y: number, p: number): string {
  const { grid, ramp } = frame
  let line = ''
  for (let x = 0; x < grid.cols; x++) {
    const final = grid.glyphs[y * grid.cols + x]!
    if (p >= 1) {
      line += ramp[final]
      continue
    }
    const settle = ((x / grid.cols + y / grid.rows) / 2) * 0.78 + jitter(x, y) * 0.16 + 0.06
    if (p >= settle) line += ramp[final]
    else if (p > settle - 0.12 && final > 0) {
      line += ramp[1 + Math.floor(jitter(x + Math.floor(p * 40), y) * (ramp.length - 1))]
    } else line += ' '
  }
  return line
}

const colorMap = typeof document !== 'undefined' ? document.createElement('canvas') : null

export function draw(canvas: HTMLCanvasElement, frame: Frame, layout: Layout, progress: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.max(1, Math.round(layout.width * dpr))
  const h = Math.max(1, Math.round(layout.height * dpr))
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const { grid } = frame
  const theme = CONTRACT.themes[frame.theme]
  const cellW = w / grid.cols
  const cellH = h / grid.rows
  const em = cellW / CONTRACT.advanceEm

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, w, h)
  ctx.font = `${em}px "${FONT_FAMILY}"`
  ctx.textBaseline = 'alphabetic'
  ctx.fontKerning = 'none'
  ctx.fontVariantCaps = 'normal'
  ctx.fillStyle = theme.ink
  for (let y = 0; y < grid.rows; y++) {
    const line = sweepLine(frame, y, progress)
    // Passing the row width keeps columns aligned despite font hinting.
    const natural = ctx.measureText(line).width
    ctx.save()
    ctx.translate(0, y * cellH + CONTRACT.baselineEm * em)
    if (natural > 0) ctx.scale(w / natural, 1)
    ctx.fillText(line, 0, 0)
    ctx.restore()
  }

  if (frame.color && grid.rgb && colorMap) {
    colorMap.width = grid.cols
    colorMap.height = grid.rows
    const cctx = colorMap.getContext('2d')!
    const img = cctx.createImageData(grid.cols, grid.rows)
    for (let i = 0, n = grid.cols * grid.rows; i < n; i++) {
      img.data[i * 4] = grid.rgb[i * 3]!
      img.data[i * 4 + 1] = grid.rgb[i * 3 + 1]!
      img.data[i * 4 + 2] = grid.rgb[i * 3 + 2]!
      img.data[i * 4 + 3] = 255
    }
    cctx.putImageData(img, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(colorMap, 0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
  }

  // Paper goes underneath, so the color mask above only tints glyphs.
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = theme.paper
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
}
