import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { loadFile, session } from '../core/bridge'
import { settings } from '../core/settings'
import { makeSample } from '../core/sample'
import { About } from './About'
import { Controls } from './Controls'
import { DropZone } from './DropZone'
import { ExportDialog } from './ExportDialog'
import { flipFrom } from './motion'
import { Output } from './Output'
import { followSystemTheme, toggleTheme } from './theme'

export function App() {
  const source = session.use((s) => s.source)
  const loading = session.use((s) => s.loading)
  const error = session.use((s) => s.error)
  const theme = settings.use((s) => s.theme)
  const [dragging, setDragging] = useState(false)
  const [exporting, setExporting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const dropRef = useRef<HTMLDivElement>(null)
  const outputRef = useRef<HTMLElement>(null)
  const dropRect = useRef<DOMRect | null>(null)
  const hasSource = source !== null

  const choose = () => fileInput.current?.click()

  const open = (file: File | undefined) => {
    if (!file) return
    dropRect.current = dropRef.current?.getBoundingClientRect() ?? null
    // The split view starts at the top, even if someone dropped while reading below.
    window.scrollTo(0, 0)
    void loadFile(file)
  }

  const trySample = () => void makeSample().then(open)

  useEffect(followSystemTheme, [])

  // The drop zone becomes the output panel.
  useLayoutEffect(() => {
    if (hasSource && outputRef.current && dropRect.current) flipFrom(outputRef.current, dropRect.current)
  }, [hasSource])

  // The whole window accepts drops, in both views.
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const leave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) { depth = 0; setDragging(false) }
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      open(e.dataTransfer?.files[0])
    }
    const events = { dragenter: enter, dragover: over, dragleave: leave, drop } as const
    for (const [name, fn] of Object.entries(events)) window.addEventListener(name, fn as EventListener)
    return () => {
      for (const [name, fn] of Object.entries(events)) window.removeEventListener(name, fn as EventListener)
    }
  }, [])

  return (
    <div className={`flex min-h-dvh flex-col ${hasSource ? 'lg:h-dvh' : ''}`}>
      
<header className="site-header flex items-center justify-between gap-4 px-4 py-3 sm:px-8"
  onPointerMove={(e) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
  }}>     
        <h1 className="m-0 min-w-0">
  <a href="/" className="brand" aria-label="goski home">
    <span className="brand-name">goski</span>
    <span className="brand-tag">go ASCII</span>
  </a>
</h1>
        <button type="button" className="btn theme-btn" onClick={toggleTheme}>
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
      </header>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden
        onChange={(e) => { open(e.target.files?.[0]); e.target.value = '' }} />

      {!source ? (
        <main className="flex flex-col gap-20 overflow-x-clip px-4 pt-2 pb-10 sm:px-8">
          <DropZone ref={dropRef} dragging={dragging} loading={loading} error={error} onChoose={choose} onSample={trySample} />
          <About />
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-6 px-4 pb-8 sm:px-8 lg:min-h-0 lg:flex-row lg:gap-0">
          {/* On narrow screens the output comes first. */}
          <aside className="order-2 flex flex-col lg:order-1 lg:w-[380px] lg:flex-none lg:overflow-y-auto lg:pt-1 lg:pr-3 lg:pb-3 lg:pl-1">
            <section className="panel relative mr-8 p-3" aria-label="Source image">
              <div className="checker mx-auto w-fit max-w-full">
                <img src={source.url} alt={`Source image: ${source.name}`} className="mx-auto block max-h-[clamp(96px,17dvh,240px)] max-w-full" />
              </div>
              <p className="help field-value mt-2 mb-3 truncate">{source.name}, {source.width} × {source.height}</p>
            </section>
            <section className="panel relative z-10 -mt-4 ml-4 grid gap-3 p-4" aria-label="Settings">
              <Controls />
              <button type="button" className="btn mr-1" onClick={choose}>{loading ? 'Opening image' : 'New image'}</button>
            </section>
          </aside>
          <section ref={outputRef} aria-label="ASCII output"
            className="panel relative z-20 order-1 flex h-[70dvh] min-w-0 flex-col lg:order-2 lg:mt-8 lg:mr-2 lg:mb-2 lg:ml-1 lg:h-auto lg:flex-1">
            {error && <p className="alert m-0" role="alert">{error}</p>}
            {dragging && <p className="alert m-0">Let go to replace the image.</p>}
            <Output onExport={() => setExporting(true)} />
          </section>
          <ExportDialog open={exporting} onClose={() => setExporting(false)} />
        </main>
      )}
    </div>
  )
}
