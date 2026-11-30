import type { ConvertParams, Grid } from './convert'

export const PREVIEW_MAX_EDGE = 1024

export type ToWorker =
  | { type: 'load'; image: number; bitmap: ImageBitmap }
  | { type: 'convert'; image: number; job: number; params: ConvertParams }

export type FromWorker =
  | { type: 'loaded'; image: number; hasAlpha: boolean }
  | { type: 'result'; image: number; job: number; grid: Grid }
  | { type: 'error'; image: number; message: string }
