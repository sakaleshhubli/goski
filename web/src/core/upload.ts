// Prepares the HD export upload from the original file: oriented, at most
// 2048px on the longest edge. Opaque images go as JPEG. Images with
// transparency go as PNG, because flattening them would turn empty areas into
// paper-colored cells, which the dark theme draws as glyphs.
const MAX_EDGE = 2048
const MAX_BYTES = 9.5 * 1024 * 1024

export async function prepareUpload(file: File, hasAlpha: boolean): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    for (let edge = MAX_EDGE; edge >= 256; edge = Math.round(edge * 0.75)) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
      const canvas = new OffscreenCanvas(
        Math.max(1, Math.round(bitmap.width * scale)),
        Math.max(1, Math.round(bitmap.height * scale)),
      )
      const ctx = canvas.getContext('2d')
      if (!ctx) break
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const blob = await canvas.convertToBlob(hasAlpha ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.92 })
      if (blob.size <= MAX_BYTES) return blob
    }
    throw new Error("This image couldn't be prepared for upload.")
  } finally {
    bitmap.close()
  }
}
