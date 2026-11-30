// "How a picture becomes text": one small picture shown at each step, made with
// the same converter the app uses.
import { useEffect, useRef, useState } from 'react'
import { CONTRACT, hexToRgb, rampFor, type ThemeName } from '../core/contract'
import { convert } from '../core/convert'
import { draw, fit, FONT_FAMILY } from '../core/render'
import { settings } from '../core/settings'

const W = 400
const H = 300
const COLS = 32

type Kind = 'grid' | 'average' | 'brightness' | 'letters'

const STEPS: { kind: Kind; title: string; text: string }[] = [
  {
    kind: 'grid',
    title: 'Cut the picture into boxes',
    text: 'Each box will become one character. Characters are tall and thin, so each box is twice as tall as it is wide. This keeps the picture from looking stretched.',
  },
  {
    kind: 'average',
    title: 'Find one color for each box',
    text: 'A box covers many pixels. goski takes the average of their red, green and blue values, which leaves one color per box.',
  },
  {
    kind: 'brightness',
    title: 'Measure how bright it is',
    text: 'The color becomes a single brightness value. Green counts the most and blue the least, because that is closer to how our eyes see light.',
  },
  {
    kind: 'letters',
    title: 'Swap each box for a character',
    text: 'Characters are lined up from least ink to most ink. On a light background, darker boxes get heavier characters. On a dark background, brighter boxes do.',
  },
]

/** A shaded ball on a gradient: easy to recognise, with many levels of light. */
function examplePicture(theme: ThemeName): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  const back = c.createLinearGradient(0, 0, W, H)
  // The backdrop matches the theme, so the ball stands out in the final step.
  back.addColorStop(0, theme === 'dark' ? '#212121' : '#ffffff')
  back.addColorStop(1, theme === 'dark' ? '#263238' : '#b0bec5')
  c.fillStyle = back
  c.fillRect(0, 0, W, H)
  const ball = c.createRadialGradient(160, 105, 10, 200, 150, 125)
  ball.addColorStop(0, '#ffffff')
  ball.addColorStop(0.35, '#ffab40')
  ball.addColorStop(1, '#212121')
  c.fillStyle = ball
  c.beginPath()
  c.arc(200, 150, 120, 0, Math.PI * 2)
  c.fill()
  return canvas
}

function Picture({ kind, label }: { kind: Kind; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const theme = settings.use((s) => s.theme)
  const [fontReady, setFontReady] = useState(false)

  useEffect(() => {
    document.fonts.load(`16px "${FONT_FAMILY}"`).finally(() => setFontReady(true))
  }, [])

  useEffect(() => {
    const canvas = ref.current!
    const art = examplePicture(theme)
    const pixels = art.getContext('2d')!.getImageData(0, 0, W, H)
    const ramp = rampFor('standard', '')
    const grid = convert(pixels, { cols: COLS, contrast: 0, invert: false, color: true, theme, levels: ramp.length })

    if (kind === 'letters') {
      if (!fontReady) return
      const paint = () => {
        const width = canvas.parentElement!.clientWidth
        const layout = fit(grid.cols, grid.rows, width, (width * H) / W)
        canvas.style.width = `${layout.width}px`
        canvas.style.height = `${layout.height}px`
        draw(canvas, { image: 0, grid, ramp, color: false, theme }, layout, 1)
      }
      const observer = new ResizeObserver(paint)
      observer.observe(canvas.parentElement!)
      return () => observer.disconnect()
    }

    canvas.width = W * 2
    canvas.height = H * 2
    const c = canvas.getContext('2d')!
    c.setTransform(2, 0, 0, 2, 0, 0)
    if (kind === 'grid') c.drawImage(art, 0, 0)

    const boxW = W / grid.cols
    const boxH = H / grid.rows
    const { r, g, b } = CONTRACT.luminance
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        const i = (y * grid.cols + x) * 3
        const [red, green, blue] = [grid.rgb![i]!, grid.rgb![i + 1]!, grid.rgb![i + 2]!]
        if (kind === 'grid') {
          c.strokeStyle = 'rgb(33 33 33 / 0.55)'
          c.lineWidth = 0.75
          c.strokeRect(x * boxW, y * boxH, boxW, boxH)
        } else {
          const light = Math.round(r * red + g * green + b * blue)
          c.fillStyle = kind === 'average' ? `rgb(${red} ${green} ${blue})` : `rgb(${light} ${light} ${light})`
          // A hair of overlap hides seams between boxes.
          c.fillRect(x * boxW, y * boxH, boxW + 0.5, boxH + 0.5)
        }
      }
    }
  }, [kind, theme, fontReady])

  return (
    <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-4 border-fg">
      <canvas ref={ref} role="img" aria-label={label} className={kind === 'letters' ? '' : 'h-full w-full'} />
    </div>
  )
}

/** One orange box worked through by hand, using the same numbers as the app. */
function WorkedExample() {
  const ramp = rampFor('standard', '')
  const [red, green, blue] = hexToRgb('#ffab40')
  const { r, g, b } = CONTRACT.luminance
  const brightness = (r * red + g * green + b * blue) / 255
  const pick = (amount: number) => Math.min(ramp.length - 1, Math.floor(amount * ramp.length))
  const onLight = pick(1 - brightness)
  const onDark = pick(brightness)

  return (
    <div className="panel p-6 sm:p-8">
      <h3 className="mt-0 mb-4 text-lg font-semibold">An example with one orange box</h3>
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <span className="block h-24 w-12 flex-none border-4 border-fg bg-accent" aria-hidden="true" />
        <div className="max-w-[68ch] text-[15px] leading-relaxed">
          <p className="mt-0">Its color is red {red}, green {green} and blue {blue}. Its brightness is about {Math.round(brightness * 100)}%.</p>
          <p>
            The Standard set has {ramp.length} characters. The first one is a blank space. From least ink to most, the rest are{' '}
            <span className="font-ascii break-all">{ramp.slice(1).join(' ')}</span>
          </p>
          <p className="mb-0">
            On a light background this box gets <strong className="font-ascii text-xl">{ramp[onLight]}</strong>, because it is fairly bright and needs little ink.
            On a dark background it gets <strong className="font-ascii text-xl">{ramp[onDark]}</strong>.
          </p>
        </div>
      </div>
    </div>
  )
}

export function HowAscii() {
  return (
    <section className="mx-auto w-full max-w-[1100px]" aria-labelledby="ascii-title">
      <h2 id="ascii-title" className="panel mt-0 mb-8 inline-block px-5 py-2 text-5xl">How a picture becomes text</h2>
      <ol className="m-0 mb-7 grid list-none gap-7 p-0 md:grid-cols-2">
        {STEPS.map((step, i) => (
          <li key={step.kind} className="panel flex flex-col gap-4 p-5">
            <Picture kind={step.kind} label={`Example picture, step ${i + 1}: ${step.title}`} />
            <div>
              <h3 className="mt-0 mb-2 text-lg font-semibold">{i + 1}. {step.title}</h3>
              <p className="m-0 text-[15px] leading-relaxed">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <WorkedExample />
      <p className="panel mt-7 mb-0 p-5 text-[15px] leading-relaxed">
        The settings change this process. Width sets how many boxes go across, and contrast pushes light and dark further apart.
        Invert reverses which boxes get heavy characters. Color paints each character with its box's color. Fully see-through boxes stay blank.
      </p>
    </section>
  )
}
