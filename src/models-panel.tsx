import { useState } from 'react'
import { desktop } from './desktop'
import { Toggle } from './ui'
import { catalog, downloadModel, uninstall, useModels, recommendation } from './models'
import type { Options } from './enhance'
export function ModelsPanel({ prefs, set }: Options) {
  const installed = useModels()
  const [busy, setBusy] = useState(''),
    [error, report] = useState('')
  const hardware = recommendation()
  return (
    <div className="modelManager">
      <p>{hardware.description}</p>
      <p>
        Suggested for this device ·{' '}
        <strong>
          {hardware.frame} + {hardware.scale}
        </strong>
      </p>
      <p>
        {desktop
          ? 'RIFE and Real-ESRGAN run locally on Vulkan, with CPU fallback. The smaller models use lookup tables.'
          : 'Try the lightweight models here. Install Xen for RIFE and Real-ESRGAN.'}{' '}
        Open Enhance during playback to see the active device.
      </p>
      {desktop && (
        <div className="row setting">
          <span>
            CPU only
            <small>Use if your graphics driver is unstable. Neural processing may be slower.</small>
          </span>
          <Toggle
            label="CPU only"
            on={prefs['CPU only']}
            change={(v) => set({ ...prefs, 'CPU only': v })}
          />
        </div>
      )}
      {(['Frame model', 'Scale preset'] as const).map((kind) => (
        <section key={kind}>
          <h3>{kind === 'Frame model' ? 'Frame generation' : 'Upscaling'}</h3>
          {catalog
            .filter((m) => m.kind === kind)
            .map((model) => {
              const { name, summary } = model
              const active = prefs[kind] === name
              return (
                <div className="row setting" key={name}>
                  <span>
                    {name}
                    {name === (kind === 'Frame model' ? hardware.frame : hardware.scale) && (
                      <strong> · Suggested</strong>
                    )}
                    <small>
                      {summary} · {model.size || '16 KB'}
                    </small>
                  </span>
                  {installed[name] ? (
                    <>
                      <button
                        className="soft"
                        disabled={active}
                        aria-label={'Use ' + name}
                        onClick={() =>
                          set({
                            ...prefs,
                            [kind]: name,
                            [kind === 'Frame model' ? 'Frame generation' : 'Upscaling']: true,
                          })
                        }
                      >
                        {active ? 'Selected' : 'Use'}
                      </button>
                      <button
                        className="link"
                        aria-label={'Remove ' + name}
                        disabled={!!busy}
                        onClick={async () => {
                          report('')
                          setBusy(name)
                          if (active)
                            set({ ...prefs, [kind]: kind === 'Frame model' ? 'Blend' : 'Bilinear' })
                          try {
                            await uninstall(model)
                          } catch (e) {
                            report(name + ' · ' + String(e))
                          } finally {
                            setBusy('')
                          }
                        }}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <button
                      className="soft"
                      disabled={!!busy}
                      aria-label={'Download ' + name}
                      onClick={async () => {
                        report('')
                        setBusy(name)
                        try {
                          await downloadModel(model)
                        } catch (e) {
                          report(name + ' · ' + String(e))
                        } finally {
                          setBusy('')
                        }
                      }}
                    >
                      {busy === name ? 'Downloading…' : 'Download'}
                    </button>
                  )}
                </div>
              )
            })}
        </section>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
