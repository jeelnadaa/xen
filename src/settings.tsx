import { desktop } from './desktop'
import { useState } from 'react'
import {
  Check,
  RotateCcw,
  Monitor,
  SlidersHorizontal,
  Video,
  AudioLines,
  Keyboard,
  Captions,
  Blend,
  Globe,
  Settings2,
  Boxes,
  Cpu,
  Layers,
  Expand,
  Clapperboard,
  type LucideIcon,
} from 'lucide-react'
import { Modal, Toggle, Select, Icon } from './ui'
import { processingDefaults } from './live'
import { bindings, KeyEditor } from './keys'
import { Enhancements } from './enhance'
import { ModelsPanel } from './models-panel'
import './panels.css'
export const defaults = {
  ...processingDefaults,
  Keys: bindings,
  'Check for updates': true,
  Incognito: false,
  'Resume playback': true,
  'Auto-play next': true,
  'Find playlist automatically': true,
  'Double-click fullscreen': true,
  'Seek step': '10s',
  'Mouse wheel': 'Volume',
  'Default speed': '1×',
  'Loop file': false,
  'Repeat playlist': false,
  'Aspect ratio': 'Original',
  'Show captions': true,
  'Delay step': '100 ms',
  'Text size': 'Medium',
  'Caption background': true,
  'Start muted': false,
  'Remember volume': true,
  'Hide controls': '3s',
  Theme: 'Charcoal',
  Accent: '#ff843f',
  'High contrast': false,
  'Reduce motion': false,
  'Opaque overlays': false,
  'Network preload': 'Metadata',
}
export type Prefs = typeof defaults
type Row = [Exclude<keyof Prefs, keyof typeof processingDefaults | 'Keys'>, string, string[]?]
type Group = [string, LucideIcon, Row[], string?]
const groups: Group[] = [
  [
    'General',
    Settings2,
    [
      ['Incognito', 'Keep new plays out of watch history.'],
      ['Resume playback', 'Continue from the last saved position.'],
      ['Check for updates', 'Check GitHub Releases daily when Xen is open.'],
    ],
  ],
  [
    'Playback',
    Clapperboard,
    [
      ['Auto-play next', 'Continue through the current queue.'],
      [
        'Find playlist automatically',
        'When opening one desktop file, use a nearby M3U playlist or queue matching media in the folder.',
      ],
      ['Loop file', 'Repeat the current video.'],
      ['Repeat playlist', 'Return to the first item at the end of the queue.'],
      ['Default speed', 'Applied when opening a file.', ['0.5×', '0.75×', '1×', '1.25×', '1.5×', '2×']],
    ],
  ],
  [
    'Video',
    Video,
    [['Aspect ratio', 'Fit videos to the window.', ['Original', 'Fill', '16:9', '4:3']]],
    'Decoder selection, HDR and display sync require the native video engine.',
  ],
  ['Upscaling', Expand, []],
  ['Frame generation', Blend, []],
  ['Models', Boxes, []],
  [
    'Audio',
    AudioLines,
    [
      ['Start muted', 'Silence audio when playback begins.'],
      ['Remember volume', 'Restore the volume for your next video.'],
    ],
  ],
  [
    'Subtitles',
    Captions,
    [
      ['Show captions', 'Display loaded subtitle tracks.'],
      [
        'Delay step',
        'Use with the subtitle keys and delay controls.',
        ['10 ms', '50 ms', '100 ms', '500 ms', '1000 ms'],
      ],
      ['Text size', 'Adjust the caption scale.', ['Small', 'Medium', 'Large']],
      ['Caption background', 'Add a dark background behind text.'],
    ],
    'Load WebVTT or SRT files from the caption menu during playback.',
  ],
  [
    'Controls',
    Keyboard,
    [
      ['Double-click fullscreen', 'Toggle fullscreen on the video surface.'],
      ['Mouse wheel', 'While pointing at the video.', ['Volume', 'Seek', 'Off']],
      ['Seek step', 'Left and right arrow keys.', ['5s', '10s', '30s', '60s']],
    ],
  ],
  [
    'Interface',
    Monitor,
    [
      ['Theme', 'Player and library surfaces.', ['Charcoal', 'OLED']],
      ['Accent', 'Actions and playback progress.'],
      [
        'Hide controls',
        'Idle time before the player and fullscreen controls fade.',
        ['1s', '2s', '3s', '5s', 'Never'],
      ],
      ['Reduce motion', 'Disable animations throughout Xen.'],
      ['High contrast', 'Increase the contrast of text and dividers.'],
      ['Opaque overlays', 'Use solid backgrounds for player menus.'],
    ],
  ],
  [
    'Streaming',
    Globe,
    [['Network preload', 'Initial loading hint for direct links.', ['Metadata', 'Auto', 'None']]],
    desktop
      ? 'Direct links, HLS and public sites supported by yt-dlp.'
      : 'Direct browser-compatible media links only. Site extraction requires yt-dlp.',
  ],
  [
    'Profiles',
    Layers,
    [],
    'Native profile rules can apply Anime, Movies, Low Power or Streaming presets by folder, display or power source.',
  ],
  [
    'Modules and plugins',
    Boxes,
    [],
    desktop ? 'Built-in tools run locally.' : 'Native modules are unavailable in this design preview.',
  ],
  [
    'Hardware',
    Cpu,
    [],
    desktop
      ? 'System hardware decoding with FFmpeg compatibility fallback.'
      : 'Playback uses the browser decoder.',
  ],
  [
    'Advanced',
    SlidersHorizontal,
    [],
    'Restore the original player preferences without touching your watch history.',
  ],
]
function EnginePreview({ name }: { name: string }) {
  if (name === 'Profiles')
    return (
      <>
        {[
          ['Anime', 'Path contains “anime”', 'Anime4K'],
          ['Movies', 'Manual', 'Quality · Debanding off'],
          ['Low Power', 'On battery', 'Light · Auto decode'],
          ['Streaming', 'Network stream', '500 MB cache'],
        ].map(([s, hint, n]) => (
          <div key={s} className="setting row">
            <span>
              {s}
              <small>{hint}</small>
            </span>
            <small>{n}</small>
          </div>
        ))}
      </>
    )
  if (name === 'Hardware')
    return (
      <>
        {[
          ['Logical processors', navigator.hardwareConcurrency || 'Unknown'],
          ['Display', screen.width + ' × ' + screen.height],
          ['Picture-in-picture', document.pictureInPictureEnabled ? 'Supported' : 'Unavailable'],
          ['Renderer', desktop ? 'GPU first · Canvas fallback' : 'Browser managed'],
        ].map(([s, v]) => (
          <div key={s} className="setting row">
            <span>{s}</span>
            <small>{v}</small>
          </div>
        ))}
      </>
    )
  return null
}

export function Preferences({
  prefs,
  set,
  close,
}: {
  prefs: Prefs
  set: (p: Prefs) => void
  close: () => void
}) {
  const [group, choose] = useState('General'),
    [q, search] = useState('')
  const match = (s: string) => s.toLowerCase().includes(q.toLowerCase())
  const found = groups.filter(([name, , rows]) =>
    q
      ? match(name) ||
        (name === 'Models' &&
          match('download models gpu hardware cpu rife real-esrgan real esrgan ai')) ||
        rows.some(([s]) => match(s)) ||
        (name === 'Controls' &&
          (match('keyboard shortcuts keybinds') || Object.keys(bindings).some(match)))
      : group === name,
  )
  return (
    <Modal title="Settings" close={close} wide>
      <div className="settings">
        <div className="categories">
          <input
            placeholder="Find settings…"
            aria-label="Find settings"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {groups.map(([n, I]) => (
            <button
              key={n}
              className={'item ' + (!q && n === group ? 'selected' : '')}
              onClick={() => {
                choose(n)
                search('')
              }}
            >
              <I size={17} />
              {n}
            </button>
          ))}
        </div>
        <section key={group + q}>
          {!found.length && <p>No matching settings</p>}
          {found.map(([name, , rows, note]) => (
            <div key={name}>
              <h2>{name}</h2>
              {rows
                .filter(
                  ([s]) => (desktop || s !== 'Find playlist automatically') && (match(name) || match(s)),
                )
                .map(([key, hint, options]) => {
                  const value = prefs[key],
                    change = (v: string | boolean) => set({ ...prefs, [key]: v })
                  return (
                    <div className="setting row" key={key}>
                      <span>
                        {key}
                        <small>{hint}</small>
                      </span>
                      {value !== defaults[key] && (
                        <Icon
                          size={15}
                          icon={RotateCcw}
                          label={'Reset ' + key}
                          title={'Reset ' + key}
                          onClick={() => change(defaults[key])}
                        />
                      )}
                      {key === 'Accent' ? (
                        <div className="swatches">
                          {[defaults.Accent, '#ff938f', '#baa3ff', '#82d5f8', '#72debb'].map((c) => (
                            <button
                              key={c}
                              aria-label={'Accent ' + c}
                              style={{ background: c }}
                              onClick={() => change(c)}
                            >
                              {c === value && <Check size={14} />}
                            </button>
                          ))}
                        </div>
                      ) : typeof value === 'boolean' ? (
                        <Toggle on={value} change={change} label={key} />
                      ) : (
                        <Select value={value} change={change} options={options!} label={key} />
                      )}
                    </div>
                  )
                })}
              {note && <p>{note}</p>}
              <EnginePreview name={name} />
              {name === 'Models' && <ModelsPanel prefs={prefs} set={set} />}
              {name === 'General' && desktop && (
                <button
                  className="soft"
                  onClick={() => {
                    close()
                    window.dispatchEvent(new Event('xen-check'))
                  }}
                >
                  Check for updates now
                </button>
              )}
              {(name === 'Frame generation' || name === 'Upscaling') && (
                <Enhancements section={name} prefs={prefs} set={set} />
              )}
              {name === 'Advanced' && (
                <button className="soft" onClick={() => set(defaults)}>
                  Reset preferences
                </button>
              )}
              {name === 'Controls' && (
                <KeyEditor keys={prefs.Keys} change={(Keys) => set({ ...prefs, Keys })} />
              )}
              {name === 'Modules and plugins' &&
                [
                  'Shader presets',
                  'RIFE and Real-ESRGAN',
                  'Whisper transcription',
                  'Subtitle tools',
                  'Online search',
                  'Streaming resolver',
                ].map((s) => (
                  <div key={s} className="setting row">
                    <span>{s}</span>
                    <small>
                      {desktop && s === 'RIFE and Real-ESRGAN'
                        ? 'See Models'
                        : desktop &&
                            ['Subtitle tools', 'Streaming resolver', 'Shader presets'].includes(s)
                          ? 'Built in'
                          : 'Unavailable'}
                    </small>
                  </div>
                ))}
            </div>
          ))}
        </section>
      </div>
    </Modal>
  )
}
