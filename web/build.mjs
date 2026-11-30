// Builds web/src into internal/web/dist, which the Go binary embeds.
// esbuild bundles the TypeScript; Tailwind v4's own compiler builds the CSS.
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, watch } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'
import { compile } from 'tailwindcss'

const here = dirname(fileURLToPath(import.meta.url))
const src = join(here, 'src')
const dist = resolve(here, '../internal/web/dist')
const assets = join(dist, 'assets')
const require = createRequire(import.meta.url)
const dev = process.argv.includes('--watch')

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10)

function emit(name, ext, data) {
  const file = `${name}-${hash(data)}.${ext}`
  writeFileSync(join(assets, file), data)
  return `/assets/${file}`
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

async function bundle(entry, define = {}) {
  const out = await esbuild.build({
    entryPoints: [join(src, entry)],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    jsx: 'automatic',
    minify: !dev,
    define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"', ...define },
    legalComments: 'eof',
  })
  return out.outputFiles[0].contents
}

async function css() {
  const compiler = await compile(readFileSync(join(src, 'styles.css'), 'utf8'), {
    base: src,
    loadStylesheet: async (id, base) => {
      const path = id === 'tailwindcss' ? require.resolve('tailwindcss/index.css') : resolve(base, id)
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') }
    },
  })
  const candidates = new Set()
  for (const file of walk(src).filter((f) => /\.(tsx?|html)$/.test(f))) {
    for (const token of readFileSync(file, 'utf8').split(/[\s"'`{}<>;=]+/)) candidates.add(token)
  }
  let out = compiler.build([...candidates])

  // Hash the fonts and point the CSS at the hashed names.
  for (const file of readdirSync(join(src, 'assets/fonts')).filter((f) => f.endsWith('.woff2'))) {
    const url = emit(file.replace('.woff2', ''), 'woff2', readFileSync(join(src, 'assets/fonts', file)))
    out = out.replaceAll(`./assets/fonts/${file}`, url)
  }
  for (const file of readdirSync(join(src, 'assets/img'))) {
    const url = emit(file.replace('.webp', ''), 'webp', readFileSync(join(src, 'assets/img', file)))
    out = out.replaceAll(`./assets/img/${file}`, url)
  }
  return (await esbuild.transform(out, { loader: 'css', minify: !dev })).code
}

async function build() {
  rmSync(dist, { recursive: true, force: true })
  mkdirSync(assets, { recursive: true })
  const worker = emit('worker', 'js', await bundle('core/worker.ts'))
  const app = emit('app', 'js', await bundle('main.tsx', { __WORKER_URL__: JSON.stringify(worker) }))
  const style = emit('app', 'css', await css())
  const html = readFileSync(join(src, 'index.html'), 'utf8').replace('%APP_CSS%', style).replace('%APP_JS%', app)
  writeFileSync(join(dist, 'index.html'), html)
  for (const f of ['NOTICE.txt', 'OFL-IBMPlexMono.txt']) copyFileSync(join(src, 'assets/fonts', f), join(assets, f))
  console.log(`built ${dist}`)
}

await build()

if (dev) {
  let timer
  watch(src, { recursive: true }, () => {
    clearTimeout(timer)
    timer = setTimeout(() => build().catch((e) => console.error(e.message)), 80)
  })
}
