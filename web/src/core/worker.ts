/// <reference lib="webworker" />
import { convert, downscale, type Pixels } from './convert'
import { PREVIEW_MAX_EDGE, type FromWorker, type ToWorker } from './protocol'

const scope = self as unknown as DedicatedWorkerGlobalScope
let source: Pixels | null = null
let current = 0

const send = (msg: FromWorker, transfer: Transferable[] = []) => scope.postMessage(msg, transfer)

scope.onmessage = ({ data: msg }: MessageEvent<ToWorker>) => {
  try {
    if (msg.type === 'load') {
      source = null
      current = msg.image
      const { width, height } = msg.bitmap
      const canvas = new OffscreenCanvas(width, height)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('This browser could not read the image.')
      // Drawn at its own size, so no engine-specific scaling happens here.
      ctx.drawImage(msg.bitmap, 0, 0)
      msg.bitmap.close()
      const full = ctx.getImageData(0, 0, width, height)
      let hasAlpha = false
      for (let i = 3; i < full.data.length; i += 4) {
        if (full.data[i]! < 255) {
          hasAlpha = true
          break
        }
      }
      source = downscale(full, PREVIEW_MAX_EDGE)
      send({ type: 'loaded', image: msg.image, hasAlpha })
      return
    }
    if (!source || msg.image !== current) return
    const grid = convert(source, msg.params)
    const transfer: Transferable[] = [grid.glyphs.buffer as ArrayBuffer]
    if (grid.rgb) transfer.push(grid.rgb.buffer as ArrayBuffer)
    send({ type: 'result', image: msg.image, job: msg.job, grid }, transfer)
  } catch (err) {
    send({ type: 'error', image: msg.image, message: err instanceof Error ? err.message : String(err) })
  }
}
