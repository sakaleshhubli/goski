import { LIMITS, rampFor, type CharsetName } from '../core/contract'
import { settings } from '../core/settings'
import { Slider, Switch, ToggleGroup } from './primitives'

const CHARSETS: readonly { value: CharsetName; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'detailed', label: 'Detailed' },
  { value: 'blocks', label: 'Blocks' },
  { value: 'binary', label: 'Binary' },
  { value: 'custom', label: 'Custom' },
]

export function Controls() {
  const s = settings.use((x) => x)
  const customRamp = rampFor('custom', s.custom)
  const skipped = [...new Set(s.custom)].filter((c) => !customRamp.includes(c))
  return (
    <div className="grid gap-3">
      <Slider label="Width" display={`${s.cols} columns`} value={s.cols} min={LIMITS.minCols} max={LIMITS.previewMaxCols} step={4} detents={14}
        onChange={(cols) => settings.setState({ cols })} />
      <Slider label="Contrast" display={s.contrast > 0 ? `+${s.contrast}` : String(s.contrast)} value={s.contrast} min={-100} max={100} step={10} detents={10}
        onChange={(contrast) => settings.setState({ contrast })} />
      <ToggleGroup label="Characters" value={s.charset} options={CHARSETS} onChange={(charset) => settings.setState({ charset })} />
      {s.charset === 'custom' && (
        <div>
          <label htmlFor="custom-chars" className="field-label mb-2">Your characters</label>
          <input id="custom-chars" className="input" value={s.custom} maxLength={LIMITS.customMaxChars} spellCheck={false} autoComplete="off"
            onChange={(e) => settings.setState({ custom: e.target.value })} />
          <p className="help mt-2 mb-0" role="status">
            {customRamp.length < 2
              ? 'Type at least two different characters. Showing Standard until then.'
              : 'They are sorted from lightest to heaviest, so any order works.'}
            {skipped.length > 0 && ` Not supported: ${skipped.join(' ')}`}
          </p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-6">
        <Switch label="Color" checked={s.color} onChange={(color) => settings.setState({ color })} />
        <Switch label="Invert" checked={s.invert} onChange={(invert) => settings.setState({ invert })} />
      </div>
    </div>
  )
}
