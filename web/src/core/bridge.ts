// Owns the worker. Sends at most one job per animation frame, never queues
// behind a running job, and drops results that belong to an older image.
import type { Grid } from './convert'
import { type FromWorker, type ToWorker } from './protocol'
import { activeRamp, settings } from './settings'
import { createStore } from './store'

declare const __WORKER_URL__: string

export interface Frame {
  image: number
  grid: Grid
  ramp: string[]
  color: boolean
  theme: 'light' | 'dark'
}

export interface Source {
  id: number
  file: File
  name: string
  url: string
  width: number
  height: number
  hasAlpha: boolean
}

export const session = createStore<{
  source: Source | null
  frame: Frame | null
  loading: boolean
  error: string | null
}>({ source: null, frame: null, loading: false, error: null })

const ACCEPTED = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

let worker: Worker | null = null
let imageSeq = 0
let activeImage = 0
let ready = false
let dirty = false
let scheduled = false
let jobSeq = 0
let inFlight: { job: number; ramp: string[]; color: boolean; theme: 'light' | 'dark' } | null = null
let pending: Source | null = null

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(__WORKER_URL__)
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => receive(data)
  worker.onerror = () => {
    worker?.terminate()
    worker = null
    inFlight = null
    ready = false
    session.setState({ loading: false, error: 'The converter stopped. Drop the image again.' })
  }
  return worker
}

function post(msg: ToWorker, transfer: Transferable[] = []) {
  getWorker().postMessage(msg, transfer)
}

function schedule() {
  dirty = true
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    flush()
  })
}

function flush() {
  if (!dirty || !ready || inFlight) return
  dirty = false
  const s = settings.getState()
  const ramp = activeRamp(s)
  inFlight = { job: ++jobSeq, ramp, color: s.color, theme: s.theme }
  post({
    type: 'convert',
    image: activeImage,
    job: inFlight.job,
    params: { cols: s.cols, contrast: s.contrast, invert: s.invert, color: s.color, theme: s.theme, levels: ramp.length },
  })
}

function receive(msg: FromWorker) {
  if (msg.image !== activeImage) return
  if (msg.type === 'error') {
    inFlight = null
    // A failed load leaves the worker empty, so go back to the drop zone.
    if (pending) {
      pending = null
      const old = session.getState().source
      if (old) URL.revokeObjectURL(old.url)
      session.setState({ source: null, frame: null })
    }
    session.setState({ loading: false, error: msg.message })
  } else if (msg.type === 'loaded') {
    ready = true
    if (pending) {
      const old = session.getState().source
      if (old) URL.revokeObjectURL(old.url)
      session.setState({ source: { ...pending, hasAlpha: msg.hasAlpha }, frame: null })
      pending = null
    }
    schedule()
  } else if (inFlight && msg.job === inFlight.job) {
    const { ramp, color, theme } = inFlight
    inFlight = null
    session.setState({ frame: { image: msg.image, grid: msg.grid, ramp, color, theme }, loading: false })
    if (dirty) schedule()
  }
}

export async function loadFile(file: File) {
  if (!ACCEPTED.includes(file.type)) {
    session.setState({ error: `${file.name} isn't a PNG, JPEG, GIF or WebP image. Choose one of those.` })
    return
  }
  const id = ++imageSeq
  session.setState({ loading: true, error: null })
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    if (id !== imageSeq) return bitmap.close()
    activeImage = id
    ready = false
    inFlight = null
    pending = {
      id,
      file,
      name: file.name,
      url: URL.createObjectURL(file),
      width: bitmap.width,
      height: bitmap.height,
      hasAlpha: false,
    }
    post({ type: 'load', image: id, bitmap }, [bitmap])
  } catch {
    if (id === imageSeq) {
      session.setState({ loading: false, error: `${file.name} couldn't be opened. It may be damaged or too large.` })
    }
  }
}

settings.subscribe(() => schedule())
