// "go" set in Instrument Serif, then run through goski's own converter.
import { useEffect, useRef } from 'react'
import { CONTRACT, rampFor, type ThemeName } from '../core/contract'
import { convert, type Grid } from '../core/convert'
import { settings } from '../core/settings'
import { fit, FONT_FAMILY } from '../core/render'

const WORD = 'goski'
// More letters need more columns to stay readable.
const COLS = Math.min(150, Math.max(66, WORD.length * 24))

/**
 * Draws the characters one by one, so they can step aside for the pointer.
 * It only redraws while something is moving. Returns a cleanup function.
 */
function makeWay(canvas: HTMLCanvasElement, grid: Grid, ramp: string[], theme: ThemeName) {
  const ctx = canvas.getContext('2d')!
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const pointer = { x: 0, y: 0 }
  const hole = { x: 0, y: 0, size: 0 } // eases toward the pointer
  let over = false
  let raf = 0
  let last = 0
  // How far each character currently sits from home. This is what makes it fluid.
  const offX = new Float32Array(grid.glyphs.length)
  const offY = new Float32Array(grid.glyphs.length)
  let width = 0
  let height = 0

  // Share of the remaining distance to cover in dt ms. Same speed on any screen.
  const ease = (dt: number, time: number) => 1 - Math.exp(-dt / time)

  /** Draws one frame and returns the largest distance any character still has to go. */
  const paint = (dt = 0) => {
    let unsettled = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cellW = width / grid.cols
    const cellH = height / grid.rows
    const em = cellW / CONTRACT.advanceEm
    const spread = Math.max(36, width * 0.13) // how far the effect reaches
    const push = spread * 0.85 * hole.size // size of the clearing
    const follow = ease(dt, 140) // raise for softer, slower characters

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = CONTRACT.themes[theme].paper
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = CONTRACT.themes[theme].ink
    ctx.font = `${em}px "${FONT_FAMILY}"`
    ctx.textAlign = 'center'

    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const ch = ramp[grid.glyphs[row * grid.cols + col]!]!
        if (ch === ' ') continue
        const i = row * grid.cols + col
        const x = (col + 0.5) * cellW
        const y = (row + 0.5) * cellH
        const dx = x - hole.x
        const dy = y - hole.y
        const dist = Math.max(Math.hypot(dx, dy), 0.001)
        // A bell-shaped push: strongest in the middle, with no hard edge.
        const shove = push * Math.exp(-((dist / spread) ** 2))
        const goalX = (dx / dist) * shove
        const goalY = (dy / dist) * shove
        offX[i]! += (goalX - offX[i]!) * follow
        offY[i]! += (goalY - offY[i]!) * follow
        unsettled = Math.max(unsettled, Math.abs(goalX - offX[i]!), Math.abs(goalY - offY[i]!))
        ctx.fillText(ch, x + offX[i]!, y + offY[i]! - cellH / 2 + CONTRACT.baselineEm * em)
      }
    }
    return unsettled
  }

  const tick = (now: number) => {
    const dt = last ? Math.min(50, now - last) : 16
    last = now
    const goal = over ? 1 : 0
    hole.size += (goal - hole.size) * ease(dt, 220)
    hole.x += (pointer.x - hole.x) * ease(dt, 90)
    hole.y += (pointer.y - hole.y) * ease(dt, 90)
    const unsettled = paint(dt)
    const moving = Math.abs(goal - hole.size) > 0.002 || Math.hypot(pointer.x - hole.x, pointer.y - hole.y) > 0.2 || unsettled > 0.15
    if (!moving) {
      // Snap the last fraction of a pixel into place, then stop drawing.
      hole.size = goal
      if (!over) {
        offX.fill(0)
        offY.fill(0)
        paint()
      }
      last = 0
    }
    raf = moving ? requestAnimationFrame(tick) : 0
  }
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(tick)
  }

  const move = (e: PointerEvent) => {
    if (still.matches) return
    const box = canvas.getBoundingClientRect()
    // Allow for CSS scaling, such as the opening animation.
    pointer.x = ((e.clientX - box.left) / box.width) * width
    pointer.y = ((e.clientY - box.top) / box.height) * height
    if (!over && hole.size === 0) Object.assign(hole, pointer)
    over = true
    wake()
  }
  const leave = () => {
    over = false
    wake()
  }
  const events = { pointermove: move, pointerdown: move, pointerleave: leave, pointercancel: leave }
  for (const [name, fn] of Object.entries(events)) canvas.addEventListener(name, fn as EventListener)

  const resize = () => {
    const box = canvas.parentElement!.getBoundingClientRect()
    const layout = fit(grid.cols, grid.rows, box.width, box.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = layout.width
    height = layout.height
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    offX.fill(0)
    offY.fill(0)
    paint()
    if (over) wake()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas.parentElement!)

  return () => {
    observer.disconnect()
    cancelAnimationFrame(raf)
    for (const [name, fn] of Object.entries(events)) canvas.removeEventListener(name, fn as EventListener)
  }
}

export function Wordmark() {
  const ref = useRef<HTMLCanvasElement>(null)
  const theme = settings.use((s) => s.theme)

  useEffect(() => {
    let cancelled = false
    let stop: (() => void) | undefined
    Promise.all([
      document.fonts.load('italic 400px "Instrument Serif"'),
      document.fonts.load(`16px "${FONT_FAMILY}"`),
    ]).then(() => {
      const canvas = ref.current
      if (cancelled || !canvas) return
      const art = document.createElement('canvas')
      const c = art.getContext('2d', { willReadFrequently: true })!
      const font = 'italic 540px "Instrument Serif"'
      const pad = 30
      c.font = font
      const m = c.measureText(WORD)
      // Size the drawing to the word, so any length fits.
      art.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2
      art.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2
      // Dark letters on light read as dense glyphs in the light theme, and the reverse in dark.
      c.fillStyle = theme === 'dark' ? '#212121' : '#ffffff'
      c.fillRect(0, 0, art.width, art.height)
      c.fillStyle = theme === 'dark' ? '#ffffff' : '#212121'
      c.font = font
      c.fillText(WORD, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent)

      const ramp = rampFor('standard', '')
      const grid = convert(c.getImageData(0, 0, art.width, art.height), {
        cols: COLS, contrast: 20, invert: false, color: false, theme, levels: ramp.length,
      })
      stop = makeWay(canvas, grid, ramp, theme)
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [theme])

  return <canvas ref={ref} role="img" aria-label={`The word ${WORD}, drawn in ASCII characters`} />
}