// Restyled native controls. Using real inputs keeps keyboard and screen reader
// behavior without a component library.
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'

export function Slider(props: {
  label: string
  value: number
  min: number
  max: number
  step: number
  detents: number
  display?: string
  onChange: (v: number) => void
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="field-label">
        <span>{props.label}</span>
        <span className="field-value">{props.display ?? props.value}</span>
      </label>
      <input
        id={id}
        className="slider"
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      <div className="detents" aria-hidden="true" style={{ '--count': props.detents } as CSSProperties} />
    </div>
  )
}

export function ToggleGroup<T extends string>(props: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const name = useId()
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="field-label mb-2 p-0">{props.label}</legend>
      <div className="toggle-group">
        {props.options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} value={o.value} checked={props.value === o.value} onChange={() => props.onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Switch(props: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <span>{props.label}</span>
      <input type="checkbox" role="switch" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
    </label>
  )
}

export function Select(props: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="field-label mb-2">{props.label}</label>
      <select id={id} className="select" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}

export function Dialog(props: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (props.open && !el.open) el.showModal()
    if (!props.open && el.open) el.close()
  }, [props.open])
  return (
    <dialog ref={ref} className="dialog panel m-auto" aria-labelledby={titleId} onClose={props.onClose}>
      <h2 id={titleId} className="m-0 mb-5 text-4xl">{props.title}</h2>
      {props.children}
    </dialog>
  )
}
