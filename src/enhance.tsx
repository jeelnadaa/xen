import { Blend, Expand, ScanEye } from 'lucide-react'
import { Select, Choice, Toggle } from './ui'
import { presets } from './renderer'
import { catalog, useModels, recommendation, type Kind, RIFE, REAL } from './models'
import type { Metrics } from './live'
import type { Prefs } from './settings'
import './enhance.css'

export type Options = { prefs: Prefs; set: (p: Prefs) => void }
export function Enhancements({
  prefs: p,
  set,
  section,
  live,
}: {
  section?: string
  live?: {
    metrics: Metrics
    bypass: boolean
    compare: (v: boolean) => void
    playing: boolean
    audio: boolean
  }
} & Options) {
  const fg = p['Frame generation'],
    up = p.Upscaling
  const metrics = live?.metrics
  const installed = useModels()
  const hardware = recommendation()
  const rife = p['Frame model'] === RIFE
  const real = p['Scale preset'] === REAL
  const extras = (kind: Kind) =>
    catalog.filter((m) => m.kind === kind && installed[m.name]).map((m) => m.name)
  const change = (k: keyof Prefs) => (value: string | boolean | number) => set({ ...p, [k]: value })
  const mode = p['Frame mode'] === 'Fixed'
  const status = live?.audio
    ? 'Audio only'
    : live?.bypass
      ? 'Original'
      : !fg && !up
        ? 'Off'
        : !metrics?.path
          ? metrics?.note
            ? 'Original'
            : 'Waiting'
          : live?.playing
            ? 'Live'
            : 'Paused'
  return (
    <div className="enhance">
      {live && metrics && (
        <div className="renderReadout">
          <div className="row">
            <span className={'indicator ' + (status === 'Live' ? 'on' : '')}>{status}</span>
            <small>{metrics.path || 'Source'}</small>
          </div>
          {metrics.path && (
            <>
              <strong>
                {metrics.width} × {metrics.height}{' '}
                <span>
                  → {metrics.outWidth} × {metrics.outHeight}
                </span>
              </strong>
              <small>
                {live.playing && metrics.source
                  ? metrics.source +
                    ' fps in · ' +
                    metrics.output +
                    ' fps drawn · ' +
                    metrics.generated +
                    ' generated/s' +
                    (real && up ? ' · ' + metrics.enhanced + ' upscaled/s' : '')
                  : live.playing
                    ? 'Measuring frames…'
                    : 'Playback paused'}
              </small>
            </>
          )}
          {metrics.note && <small>{metrics.note}</small>}
          {up && metrics.path && metrics.width === metrics.outWidth && (
            <small>Already at the requested size or processing limit.</small>
          )}
        </div>
      )}
      {(!section || section === 'Frame generation') && (
        <section>
          <div className="row enhanceTitle">
            <Blend size={18} />
            <span>Frame generation</span>
            <Toggle label="Frame generation" on={fg} change={change('Frame generation')} />
          </div>
          {(fg || section) && (
            <div className="options">
              <div className="row">
                <span>Frame model</span>
                <Select
                  label="Frame model"
                  value={p['Frame model']}
                  options={['Blend', 'Smoothstep', ...extras('Frame model')]}
                  change={change('Frame model')}
                />
              </div>
              <small>
                Suggested · {hardware.frame}
                {!installed[hardware.frame] && catalog.some((m) => m.name === hardware.frame)
                  ? ' in Settings → Models'
                  : ''}
              </small>
              {rife ? (
                <small>
                  2× interpolation · one predicted frame per pair. Late predictions are skipped.
                </small>
              ) : (
                <>
                  <Choice
                    value={p['Frame mode']}
                    options={['Adaptive', 'Fixed']}
                    change={change('Frame mode')}
                  />
                  <div className="row">
                    <span>{mode ? 'Multiplier' : 'Target rate'}</span>
                    {mode ? (
                      <Select
                        label="Multiplier"
                        options={['2×', '3×', '4×', '5×', '6×', '7×', '8×']}
                        value={p.Multiplier}
                        change={change('Multiplier')}
                      />
                    ) : (
                      <Select
                        label="Target rate"
                        options={[
                          'Display',
                          '48 fps',
                          '60 fps',
                          '90 fps',
                          '120 fps',
                          '144 fps',
                          '165 fps',
                        ]}
                        value={p['Target rate']}
                        change={change('Target rate')}
                      />
                    )}
                  </div>
                  <small>Blending adds one frame of delay and may ghost on fast motion.</small>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {(!section || section === 'Upscaling') && (
        <section>
          <div className="row enhanceTitle">
            <Expand size={18} />
            <span>Upscaling</span>
            <Toggle label="Upscaling" on={up} change={change('Upscaling')} />
          </div>
          {(up || section) && (
            <div className="options">
              <div className="row">
                <span>Upscale model</span>
                <Select
                  label="Scale preset"
                  options={[...presets, ...extras('Scale preset')]}
                  value={p['Scale preset']}
                  change={change('Scale preset')}
                />
              </div>
              <small>
                Suggested · {hardware.scale}
                {!installed[hardware.scale] && catalog.some((m) => m.name === hardware.scale)
                  ? ' in Settings → Models'
                  : ''}
              </small>
              <div className="row">
                <span>Output size</span>
                <Select
                  label="Output size"
                  options={['Display', '2×', '3×', '4×']}
                  value={p['Output size']}
                  change={change('Output size')}
                />
              </div>
              {p['Scale preset'] === 'Sharp' && !metrics?.path.includes('Canvas 2D') && (
                <label className="row">
                  <span>Sharpness</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={p.Sharpness}
                    onChange={(e) => change('Sharpness')(+e.target.value)}
                  />
                  {p.Sharpness}%
                </label>
              )}
              {section && (
                <small>
                  Display fits the window at device resolution. Scaling preserves the source aspect ratio
                  and stops at 4K.
                </small>
              )}
            </div>
          )}
        </section>
      )}
      {((rife && fg) || (real && up)) && (
        <section className="options">
          <div className="row">
            <span>AI input</span>
            <Select
              label="AI input"
              value={p['AI input']}
              options={['Adaptive', '320 px', '640 px', '960 px', '1280 px']}
              change={change('AI input')}
            />
          </div>
          <small>
            Adaptive adjusts the longest edge to match playback. Higher inputs can miss frames.{' '}
            {real && up ? 'Real-ESRGAN doubles the AI input before fitting the output.' : ''}
          </small>
        </section>
      )}
      {live && (up || fg) && (
        <button
          className="soft compare"
          aria-pressed={live.bypass}
          onClick={() => live.compare(!live.bypass)}
        >
          <ScanEye size={17} />
          {live.bypass ? 'Show enhanced' : 'Show original'}
          <kbd>V</kbd>
        </button>
      )}
    </div>
  )
}
