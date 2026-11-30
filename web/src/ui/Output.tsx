import { useCallback, useEffect, useRef, useState } from 'react'
import { session } from '../core/bridge'
import { toText } from '../core/convert'
import { draw, fit, FONT_FAMILY } from '../core/render'
import { reducedMotion } from './motion'

const SWEEP_MS = 1100

export function Output(props: { onExport: () => void }) {
  const frame = session.use((s) => s.frame)
  const source = session.use((s) => s.source)
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progress = useRef(1)
  const swept = useRef(0)
  const raf = useRef(0)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [fontReady, setFontReady] = useState(false)
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')

  useEffect(() => {
    document.fonts.load(`16px "${FONT_FAMILY}"`).finally(() => setFontReady(true))
  }, [])

  useEffect(() => {
    const el = boxRef.current!
    const observer = new ResizeObserver(([entry]) => setBox({ w: entry!.contentRect.width, h: entry!.contentRect.height }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The latest paint function, so a running sweep always draws the newest frame.
  const paint = useRef(() => {})
  paint.current = () => {
    const canvas = canvasRef.current
    if (!canvas || !frame || !fontReady || !box.w || !box.h) return
    const layout = fit(frame.grid.cols, frame.grid.rows, box.w, box.h)
    canvas.style.width = `${layout.width}px`
    canvas.style.height = `${layout.height}px`
    draw(canvas, frame, layout, progress.current)
  }

  const sweep = useCallback(() => {
    const start = performance.now()
    progress.current = 0
    const tick = (now: number) => {
      progress.current = Math.min(1, Math.max(0, (now - start) / SWEEP_MS))
      paint.current()
      if (progress.current < 1) raf.current = requestAnimationFrame(tick)
    }
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(tick)
  }, [])

  // Canvas redraws only when something changes. The sweep runs once per image.
  useEffect(() => {
    if (frame && fontReady && box.w && frame.image !== swept.current) {
      swept.current = frame.image
      if (!reducedMotion()) return sweep()
    }
    setCopied('idle')
    paint.current()
  }, [frame, box, fontReady, sweep])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  async function copy() {
    if (!frame) return
    try {
      await navigator.clipboard.writeText(toText(frame.grid, frame.ramp))
      setCopied('done')
    } catch {
      setCopied('failed')
    }
  }

  const label = frame && source
    ? `ASCII rendering of ${source.name}: ${frame.grid.cols} columns by ${frame.grid.rows} rows, in ${frame.color ? 'color' : 'one color'}.`
    : 'ASCII rendering, loading.'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-4 border-fg p-4">
        <p className="field-value m-0 text-sm" aria-live="off">
          {frame ? `${frame.grid.cols} × ${frame.grid.rows} characters` : 'Converting'}
        </p>
        <div className="flex flex-wrap gap-4">
          <button type="button" className="btn" onClick={copy} disabled={!frame}>
            {copied === 'done' ? 'Copied text' : 'Copy text'}
          </button>
          <button type="button" className="btn btn-primary" onClick={props.onExport} disabled={!frame}>Export</button>
        </div>
      </div>
      {copied === 'failed' && <p className="alert m-0" role="alert">The browser blocked copying. Export a TXT file instead.</p>}
      <div className="min-h-0 flex-1 p-3">
        <div ref={boxRef} className="relative h-full w-full overflow-hidden">
          <canvas ref={canvasRef} role="img" aria-label={label} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>
      </div>
    </div>
  )
}
