// Tests the TypeScript core against the shared golden file.
//   node test/run.mjs            check
//   node test/run.mjs --update   rewrite fixtures and expected output
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import * as esbuild from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const testdata = resolve(here, '../../internal/ascii/testdata')
const bundled = await esbuild.build({
  stdin: { contents: `export * from './convert'; export * from './contract'`, resolveDir: join(here, '../src/core'), loader: 'ts' },
  bundle: true, write: false, format: 'esm',
})
const core = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)

// Deterministic fixtures: gradients and hard edges, and one with transparency.
function fixture(name, width, height, pixel) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4)
  return { name, width, height, data }
}
const fixtures = [
  fixture('shapes', 317, 211, (x, y) => {
    const inside = (x - 158) ** 2 + (y - 105) ** 2 < 70 ** 2
    return inside ? [(x * 3) % 256, 40, (y * 5) % 256, 255] : [Math.floor((x * 255) / 316), Math.floor((y * 255) / 210), 128, 255]
  }),
  fixture('alpha', 160, 160, (x, y) => {
    const d = Math.hypot(x - 80, y - 80)
    const a = d < 45 ? 255 : d < 65 ? Math.floor(((65 - d) * 255) / 20) : 0
    return [20, (x * 2) % 256, 200, a]
  }),
  fixture('tiny', 7, 5, (x, y) => [x * 40, y * 60, 90, 255]),
]

function png({ width, height, data }) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
    return n >>> 0
  })
  const chunk = (type, body) => {
    const buf = Buffer.concat([Buffer.from(type), body])
    let c = 0xffffffff
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8)
    const out = Buffer.alloc(buf.length + 8)
    out.writeUInt32BE(body.length, 0)
    buf.copy(out, 4)
    out.writeUInt32BE((c ^ 0xffffffff) >>> 0, buf.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 6, 0, 0, 0], 8)
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

const base = { cols: 64, contrast: 0, invert: false, color: false, charset: 'standard', custom: '', theme: 'light' }
const variants = [
  {}, { theme: 'dark' }, { invert: true }, { contrast: 60 }, { contrast: -50, theme: 'dark' },
  { charset: 'detailed', cols: 97 }, { charset: 'blocks', color: true }, { charset: 'binary', theme: 'dark', color: true },
  { charset: 'custom', custom: '@ .oO@xé', cols: 33 }, { cols: 300 }, { cols: 20, contrast: 100, invert: true },
]

const cases = fixtures.flatMap((f) => variants.map((v) => {
  const options = { ...base, ...v }
  const ramp = core.rampFor(options.charset, options.custom)
  const grid = core.convert(f, { ...options, levels: ramp.length })
  return {
    image: `${f.name}.png`, options, ramp: ramp.join(''), rows: grid.rows,
    glyphs: Buffer.from(grid.glyphs).toString('base64'),
    rgb: grid.rgb ? Buffer.from(grid.rgb).toString('base64') : '',
  }
}))
const golden = join(testdata, 'golden.json')

if (process.argv.includes('--update')) {
  for (const f of fixtures) writeFileSync(join(testdata, `${f.name}.png`), png(f))
  writeFileSync(golden, JSON.stringify(cases, null, 1) + '\n')
  console.log(`wrote ${cases.length} golden cases`)
} else {
  assert.deepEqual(cases, JSON.parse(readFileSync(golden, 'utf8')), 'TypeScript output differs from golden.json')
  console.log(`ok: ${cases.length} golden cases`)
}

// Behaviour the golden file can't express.
const clear = { width: 40, height: 40, data: new Uint8Array(40 * 40 * 4) }
for (const theme of ['light', 'dark']) for (const invert of [false, true]) {
  const grid = core.convert(clear, { cols: 20, contrast: 0, invert, color: false, theme, levels: 10 })
  assert.ok(grid.glyphs.every((g) => g === 0), 'fully transparent cells stay blank')
}
assert.deepEqual(core.rampFor('custom', '@@  .é'), [' ', '.', '@'])
assert.equal(core.toText({ cols: 3, rows: 2, glyphs: Uint8Array.from([1, 0, 0, 0, 0, 0]) }, [' ', '#']), '#\n\n')
const small = core.downscale({ width: 4000, height: 2000, data: new Uint8ClampedArray(4000 * 2000 * 4).fill(255) }, 1024)
assert.deepEqual([small.width, small.height, small.data[0], small.data[3]], [1024, 512, 255, 255])
console.log('ok: behaviour checks')
