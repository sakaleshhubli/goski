import { rampFor, type PresetName } from '../core/contract'
import { HowAscii } from './HowAscii'

const STEPS = [
  ['Drop it in', 'Drag a picture anywhere onto the page. Your browser reads it and draws a first version.'],
  ['Rough it up', 'Change the width, contrast and characters. Switch on color, or invert the whole thing.'],
  ['Take it with you', 'Copy the text, or let the Go server make a TXT, HTML or PNG file at up to 800 columns.'],
] as const

const SETS: [PresetName, string, string][] = [
  ['standard', 'Standard', 'Ten characters. A good place to start.'],
  ['detailed', 'Detailed', 'A long ramp for soft shading and faces.'],
  ['blocks', 'Blocks', 'Solid shapes for a poster look.'],
  ['binary', 'Binary', 'Ones, zeros and empty space.'],
]

const FACTS = [
  ['One binary', 'The Go build packs the web app inside the program. Run one file and the whole site is there.'],
  ['Standard library only', 'The Go module has no third-party dependencies. PNG export stamps pre-drawn glyphs with the image packages that ship with Go.'],
  ['Two converters, one rulebook', 'TypeScript draws your live preview and Go makes your exports. Both read the same settings file, and tests compare their output.'],
  ['Careful with uploads', 'Uploads are capped at 10 MB, image size is checked before decoding, and the server does not save your picture.'],
] as const

const CURL = `curl -F image=@photo.jpg \\
     -F 'params={"cols":240,"color":true,"theme":"dark"}' \\
     'http://127.0.0.1:8080/api/convert?format=png' \\
     -o photo-ascii.png`

export function About() {
  return (
    <>
      <section className="band -mx-4 sm:-mx-8" aria-labelledby="go-title">
        <div className="mx-auto max-w-[1100px]">
          <h2 id="go-title" className="m-0 text-[clamp(44px,7vw,96px)] leading-none">Built in Go. Printed in ASCII.</h2>
          <p className="mt-4 mb-0 max-w-[62ch] text-lg leading-relaxed">
            The name is the recipe: go for the language, ski from ASCII. Go serves the site, checks every upload and renders every file you export.
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1100px]" aria-labelledby="how-title">
        <h2 id="how-title" className="panel mt-0 mb-8 inline-block px-5 py-2 text-5xl">How it works</h2>
        <ol className="m-0 grid list-none gap-7 p-0 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="panel p-6">
              <span className="font-display text-7xl leading-none italic" aria-hidden="true">{i + 1}</span>
              <h3 className="mt-3 mb-2 text-lg font-semibold">{title}</h3>
              <p className="m-0 text-[15px] leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel mx-auto w-full max-w-[1100px] p-6 sm:p-10" aria-labelledby="sets-title">
        <h2 id="sets-title" className="mt-0 mb-2 text-5xl">Pick your ink</h2>
        <p className="mt-0 mb-6 max-w-[60ch] leading-relaxed">Characters are ranked by how much ink they put down, from lightest to heaviest. You can also type your own.</p>
        <dl className="m-0">
          {SETS.map(([key, name, text]) => (
            <div key={key} className="grid gap-2 border-t-4 border-fg py-4 md:grid-cols-[260px_1fr] md:items-center">
              <dt>
                <span className="block text-lg font-semibold">{name}</span>
                <span className="help">{text}</span>
              </dt>
              <dd className="m-0 font-ascii text-xl break-all">{rampFor(key, '').join('')}</dd>
            </div>
          ))}
        </dl>
      </section>
      <HowAscii />    
      <section className="mx-auto w-full max-w-[1100px]" aria-labelledby="hood-title">
        <h2 id="hood-title" className="panel mt-0 mb-8 inline-block px-5 py-2 text-5xl">Under the hood</h2>
        <div className="grid gap-7 md:grid-cols-2">
          {FACTS.map(([title, text]) => (
            <article key={title} className="panel p-6">
              <h3 className="mt-0 mb-2 text-lg font-semibold">{title}</h3>
              <p className="m-0 text-[15px] leading-relaxed">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel relative mx-auto w-full max-w-[1100px] p-6 sm:p-10" aria-labelledby="api-title">
        <span className="tape -top-4 right-10 rotate-6" aria-hidden="true" />
        <h2 id="api-title" className="mt-0 mb-2 text-5xl">Use it from your terminal</h2>
        <p className="mt-0 mb-5 max-w-[60ch] leading-relaxed">The same Go server has an HTTP API. If it is running on your computer, this makes a color PNG:</p>
        <pre className="code" tabIndex={0}>{CURL}</pre>
      </section>

      <footer className="panel mx-auto flex w-full max-w-[1100px] flex-wrap items-center justify-between gap-4 p-6">
        <p className="m-0 font-display text-4xl italic">goski</p>
        <p className="help m-0">Go ASCII. An image to ASCII converter, built in Go.</p>
      </footer>
    </>
  )
}
