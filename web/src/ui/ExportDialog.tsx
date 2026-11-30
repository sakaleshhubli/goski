import { useEffect, useRef, useState } from 'react'
import { session } from '../core/bridge'
import { CONTRACT, LIMITS, rampFor, type ThemeName } from '../core/contract'
import { rowsFor } from '../core/convert'
import { settings, type Settings } from '../core/settings'
import { prepareUpload } from '../core/upload'
import { Dialog, Select, Slider, ToggleGroup } from './primitives'

type Format = 'txt' | 'html' | 'png'

// Must match the limits in internal/ascii/render_png.go.
const PNG_CELL = { w: 10, h: 20 }
const PNG_MAX_EDGE = 16000
const PNG_MAX_PIXELS = 80_000_000

function exportCharset(s: Settings) {
  if (s.charset !== 'custom') return { charset: s.charset }
  if (rampFor('custom', s.custom).length < 2) return { charset: 'standard' }
  return { charset: 'custom', custom: s.custom }
}

export function ExportDialog(props: { open: boolean; onClose: () => void }) {
  const source = session.use((s) => s.source)
  const [format, setFormat] = useState<Format>('png')
  const [cols, setCols] = useState(240)
  const [scale, setScale] = useState('1')
  const [theme, setTheme] = useState<ThemeName>('light')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!props.open) return
    const s = settings.getState()
    setCols(Math.min(LIMITS.exportMaxCols, Math.max(LIMITS.minCols, Math.round((s.cols * 2) / 10) * 10)))
    setTheme(s.theme)
    setError(null)
  }, [props.open])

  const rows = source ? rowsFor(cols, source.width, source.height) : 0
  const width = cols * PNG_CELL.w * Number(scale)
  const height = rows * PNG_CELL.h * Number(scale)
  const tooBig = format === 'png' && (width > PNG_MAX_EDGE || height > PNG_MAX_EDGE || width * height > PNG_MAX_PIXELS)

  function close() {
    request.current?.abort()
    request.current = null
    setBusy(false)
    props.onClose()
  }

  async function download() {
    if (!source) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError(null)
    try {
      const s = settings.getState()
      const blob = await prepareUpload(source.file, source.hasAlpha)
      const body = new FormData()
      body.set('params', JSON.stringify({
        cols,
        contrast: s.contrast,
        invert: s.invert,
        color: s.color,
        // Match the preview, including its fallback for a too-short custom set.
        ...exportCharset(s),
        theme,
        scale: Number(scale),
      }))
      body.set('image', blob, blob.type === 'image/png' ? 'upload.png' : 'upload.jpg')
      const res = await fetch(`/api/convert?format=${format}`, { method: 'POST', body, signal: controller.signal })
      if (!res.ok) {
        const detail = await res.json().catch(() => null)
        throw new Error(detail?.error ?? `The server couldn't make the file (error ${res.status}). Try again.`)
      }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = `${source.name.replace(/\.[^.]+$/, '') || 'goski'}-ascii.${format}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      props.onClose()
    } catch (err) {
      if (controller.signal.aborted) return
      setError(err instanceof TypeError
        ? "Couldn't reach the goski server. Check that it's running, then try again."
        : (err as Error).message)
    } finally {
      if (request.current === controller) setBusy(false)
    }
  }

  return (
    <Dialog open={props.open} title="Export" onClose={close}>
      <div className="grid gap-5">
        <ToggleGroup label="File type" value={format} onChange={setFormat}
          options={[{ value: 'png', label: 'PNG' }, { value: 'html', label: 'HTML' }, { value: 'txt', label: 'TXT' }]} />
        <Slider label="Width" display={`${cols} columns`} value={cols} min={LIMITS.minCols} max={LIMITS.exportMaxCols} step={10} detents={13} onChange={setCols} />
        {format === 'png' && (
          <>
            <Select label="Scale" value={scale} onChange={setScale} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n}×` }))} />
            <p className="help field-value m-0">{width.toLocaleString()} × {height.toLocaleString()} pixels</p>
          </>
        )}
        {format !== 'txt' && (
          <ToggleGroup label="File theme" value={theme} onChange={setTheme}
            options={(Object.keys(CONTRACT.themes) as ThemeName[]).map((t) => ({ value: t, label: t === 'light' ? 'Light' : 'Dark' }))} />
        )}
        {tooBig && <p className="alert m-0" role="alert">That PNG is too large. Lower the scale or the width.</p>}
        {error && <p className="alert m-0" role="alert">{error}</p>}
        <div className="flex justify-end gap-4 pr-1 pb-1">
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={download} disabled={busy || tooBig}>
            {busy ? 'Exporting' : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
