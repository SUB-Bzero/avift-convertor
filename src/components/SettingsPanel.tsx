import { OUTPUT_FORMATS } from '../lib/formats.ts'
import type { AvifSpeed, OutputChoice, Settings } from '../lib/settings.ts'

const CHOICES: OutputChoice[] = ['auto', 'avif', 'jpeg', 'png', 'webp']

const HINTS: Record<OutputChoice, string> = {
  auto: 'Images become AVIF. AVIF files become JPG, or PNG if they have transparency.',
  avif: 'Smallest files, supported by all current browsers.',
  jpeg: 'Opens everywhere. No transparency.',
  png: 'Lossless with transparency. Files are large.',
  webp: 'Small files with transparency support.',
}

interface Props {
  settings: Settings
  onChange: (settings: Settings) => void
}

function Slider(props: {
  label: string
  value: number
  disabled?: boolean
  onChange: (value: number) => void
}) {
  return (
    <label className="slider">
      <span>{props.label}</span>
      <input
        type="range"
        min={1}
        max={100}
        value={props.value}
        disabled={props.disabled}
        onChange={(event) => props.onChange(Number(event.target.value))}
      />
      <output>{props.disabled ? 'Max' : props.value}</output>
    </label>
  )
}

export function SettingsPanel({ settings, onChange }: Props) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch })
  const { output } = settings
  const makesAvif = output === 'auto' || output === 'avif'

  return (
    <section className="panel settings" aria-label="Conversion settings">
      <fieldset className="segmented">
        <legend>Convert to</legend>
        {CHOICES.map((choice) => (
          <label key={choice}>
            <input
              type="radio"
              name="output"
              value={choice}
              checked={output === choice}
              onChange={() => set({ output: choice })}
            />
            <span>{choice === 'auto' ? 'Auto' : OUTPUT_FORMATS[choice].label}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint">{HINTS[output]}</p>

      {makesAvif && (
        <Slider
          label="AVIF quality"
          value={settings.avifQuality}
          disabled={settings.lossless}
          onChange={(avifQuality) => set({ avifQuality })}
        />
      )}
      {(output === 'auto' || output === 'jpeg') && (
        <Slider
          label="JPG quality"
          value={settings.jpegQuality}
          onChange={(jpegQuality) => set({ jpegQuality })}
        />
      )}
      {output === 'webp' && (
        <Slider
          label="WebP quality"
          value={settings.webpQuality}
          onChange={(webpQuality) => set({ webpQuality })}
        />
      )}

      {makesAvif && (
        <details>
          <summary>Advanced AVIF options</summary>
          <label className="field">
            <span>Compression effort</span>
            <select
              value={settings.avifSpeed}
              onChange={(event) => set({ avifSpeed: Number(event.target.value) as AvifSpeed })}
            >
              <option value={8}>Fast</option>
              <option value={6}>Balanced</option>
              <option value={4}>Maximum (very slow)</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.lossless}
              onChange={(event) => set({ lossless: event.target.checked })}
            />
            <span>
              Lossless
              <small>Keeps every pixel exactly. Much larger files.</small>
            </span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.fullColor || settings.lossless}
              disabled={settings.lossless}
              onChange={(event) => set({ fullColor: event.target.checked })}
            />
            <span>
              Full colour detail (4:4:4)
              <small>Sharper coloured text and line art, slightly larger.</small>
            </span>
          </label>
        </details>
      )}

      {output === 'jpeg' && (
        <label className="field">
          <span>Background for transparent areas</span>
          <input
            type="color"
            value={settings.background}
            onChange={(event) => set({ background: event.target.value })}
          />
        </label>
      )}
    </section>
  )
}
