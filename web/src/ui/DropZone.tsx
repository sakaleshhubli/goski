import type { Ref } from 'react'
import { Wordmark } from './Wordmark'

const DESCRIPTION = ['An ASCII art studio written in Go', 'Built out of boredom']

export function DropZone(props: { ref: Ref<HTMLDivElement>; dragging: boolean; loading: boolean; error: string | null; onChoose: () => void; onSample: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      {props.error && <p className="alert m-0" role="alert">{props.error}</p>}
      <div className="relative">
        <span className="tape -top-3 -left-4 -rotate-[24deg]" aria-hidden="true" />
        <span className="tape -right-3 -bottom-2 -rotate-[20deg]" aria-hidden="true" />
        {/* Clicking anywhere opens the picker; keyboard users have the buttons. */}
        <div ref={props.ref} onClick={props.onChoose}
          className={`panel grid min-h-[calc(100dvh-132px)] cursor-pointer gap-6 p-6 sm:px-10 sm:py-6 lg:grid-cols-[1.15fr_1fr] ${props.dragging ? 'translate-x-2 translate-y-2 !shadow-none' : ''}`}>
          <div className="flex flex-col items-start justify-center gap-4">
            <span className="sticker">image to ASCII</span>
            <h2 className="m-0 text-[clamp(52px,min(8.4vw,13dvh),132px)] leading-[0.92]">
              {props.dragging ? 'Let go to convert.' : (
                <>
                  <span className="block">Drop an image,</span>
                  <span className="block">get it back in type.</span>
                </>
              )}
            </h2>
            <p className="word-wave m-0 max-w-[46ch] text-[17px] leading-relaxed">
              {DESCRIPTION.map((line, row) => (
                <span key={row} className="block">
                  {line.split(' ').map((word, i) => (
                    <span key={i} style={{ transitionDelay: `${(row * 7 + i) * 90}ms` }}>{word} </span>
                  ))}
                </span>
              ))}
            </p>
            <div className="flex flex-wrap gap-5" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="btn btn-primary" onClick={props.onChoose}>{props.loading ? 'Opening image' : 'Choose an image'}</button>
              <button type="button" className="btn" onClick={props.onSample} disabled={props.loading}>Try a sample</button>
            </div>
            <p className="help m-0 max-w-[52ch]">PNG, JPEG, GIF or WebP. The preview is made in your browser. Nothing is uploaded until you export a file.</p>
          </div>
          <div className="relative min-h-[280px] overflow-hidden">
            <div className="absolute inset-0 flex items-center justify-center"><Wordmark /></div>
          </div>
        </div>
      </div>
    </div>
  )
}