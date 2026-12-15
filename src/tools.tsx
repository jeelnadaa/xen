import { api, desktop, pickMedia } from './desktop'
import { useState, useEffect, useRef } from 'react'
import {
  Disc3,
  Camera,
  Network,
  FileOutput,
  Radio,
  Cast,
  MonitorPlay,
  Settings2,
  Download,
  type LucideIcon,
} from 'lucide-react'
import { Modal, Select } from './ui'
import { exportJSON, type Media } from './data'
import { saveRecording } from './extras'
type Tool = [string, LucideIcon, string, Record<string, string[]>]
const tools: Tool[] = [
  [
    'Capture',
    Camera,
    'Choose a source to record locally. Your browser asks for permission before capture.',
    {
      Source: ['Screen', 'Camera', 'Camera with microphone'],
      'Frame rate': ['30 fps', '24 fps', '60 fps'],
    },
  ],
  [
    'Disc & tuner',
    Disc3,
    'Requires a disc drive, mounted image or compatible TV tuner.',
    {
      Source: ['DVD', 'Blu-ray', 'Audio CD', 'VCD', 'ISO image', 'Digital TV', 'Capture card'],
      Navigation: ['Disc menu', 'Main title', 'Title and chapter', 'Program guide'],
      Audio: ['Default', 'Language preference', 'Track number'],
      Subtitles: ['Default', 'Off', 'Language preference'],
    },
  ],
  [
    'Network',
    Network,
    'Discovery requires the desktop network module. Use Open URL for a direct video link.',
    {
      Browse: [
        'Local network',
        'UPnP / DLNA',
        'SMB share',
        'NFS',
        'FTP / SFTP',
        'Podcast feed',
        'Internet radio',
        'SAP announcements',
      ],
      Caching: ['Automatic', 'Low latency', 'Balanced', 'High latency'],
      Connection: ['Automatic', 'TCP', 'UDP', 'Multicast'],
    },
  ],
  [
    'Convert & save',
    FileOutput,
    'Choose how to produce a separate output file with the desktop encoder.',
    {
      Operation: ['Convert', 'Remux', 'Extract audio', 'Merge clips', 'Batch encode', 'Disc extraction'],
      Container: ['MP4', 'MKV', 'WebM', 'Ogg', 'MPEG-TS', 'WAV', 'FLAC'],
      Video: ['H.264', 'H.265', 'VP9', 'AV1', 'Copy', 'Off'],
      Audio: ['AAC', 'Opus', 'Vorbis', 'FLAC', 'MP3', 'Copy', 'Off'],
      Subtitles: ['Copy', 'Burn in', 'Off'],
      Size: ['Source', '2160p', '1080p', '720p', '480p'],
      Overlay: ['None', 'Logo', 'Text', 'Timecode'],
    },
  ],
  [
    'Broadcast',
    Radio,
    'Requires the desktop output module. This preview never opens a listener or contacts a receiver.',
    {
      Mode: [
        'Single source',
        'Playlist',
        'Scheduled broadcast',
        'Video on demand',
        'Mosaic',
        'Multiple destinations',
      ],
      Transport: ['HTTP', 'RTP', 'RTSP', 'UDP', 'Multicast', 'File'],
      Conversion: ['Direct', 'Transcode', 'Remux'],
      'Preview locally': ['Yes', 'No'],
      'SAP announcement': ['Off', 'On'],
    },
  ],
  [
    'Cast & displays',
    Cast,
    'Receiver discovery, remote transport and monitor control require the desktop renderer.',
    {
      Destination: [
        'Local display',
        'Chromecast',
        'Network renderer',
        'Secondary monitor',
        'Desktop wallpaper',
        'Video wall',
      ],
      Playback: ['Direct', 'Convert if needed'],
      Output: ['Embedded', 'Detached', 'Always on top', 'Fullscreen'],
    },
  ],
  [
    'Tracks & effects',
    MonitorPlay,
    'These options need track access or extended filters from the native engine.',
    {
      Video: ['Default', 'Select track', 'Disable'],
      Audio: ['Default', 'External file', 'Select track', 'Disable'],
      Channels: [
        'Original',
        'Stereo',
        'Mono',
        'Reverse stereo',
        'Left',
        'Right',
        'Headphones',
        'Surround',
      ],
      'Audio processing': [
        'Off',
        'Pitch shift',
        'Spatializer',
        'Stereo widening',
        'Passthrough',
        'Replay gain',
      ],
      Visualization: ['Off', 'Spectrum', 'Scope', 'VU meter'],
      Projection: ['Flat', '360°', '3D anaglyph', 'Side by side'],
      Deinterlace: ['Auto', 'Off', 'Blend', 'Bob', 'Yadif'],
      Filter: [
        'Off',
        'Denoise',
        'Motion blur',
        'Edge detection',
        'Posterize',
        'Color extraction',
        'Puzzle',
        'Magnify',
        'Transform',
        'Logo erase',
        'Marquee',
      ],
      Accessibility: ['Default', 'Audio description', 'Teletext', 'Closed captions'],
    },
  ],
  [
    'Interface & add-ons',
    Settings2,
    'These desktop integrations are opt-in. Network access and remote controls default to off.',
    {
      Layout: ['Standard', 'Minimal', 'Compact', 'Custom toolbar', 'Skin'],
      Playlist: ['Docked', 'Detached', 'Tree', 'List', 'Icons'],
      'Remote control': ['Off', 'Media keys', 'Console', 'Web interface', 'Gestures'],
      Extension: ['None', 'Subtitle search', 'Service discovery', 'Media catalog', 'Metadata lookup'],
      'Finish action': ['Stop', 'Continue', 'Exit app', 'Sleep after confirmation'],
      Diagnostics: [
        'Media metadata',
        'Codec details',
        'Statistics',
        'Messages',
        'Plugins',
        'Updates',
        'Licenses',
      ],
    },
  ],
]
function Capture({ options }: { options: Record<string, string> }) {
  const [message, set] = useState(''),
    [active, record] = useState(false),
    [waiting, wait] = useState(false)
  const rec = useRef<MediaRecorder | null>(null),
    alive = useRef(true),
    preview = useRef<HTMLVideoElement>(null)
  function stop() {
    if (rec.current?.state === 'recording') rec.current.stop()
  }
  useEffect(
    () => () => {
      alive.current = false
      stop()
    },
    [],
  )
  async function begin() {
    wait(true)
    let stream: MediaStream | undefined
    try {
      const video = { frameRate: { ideal: parseInt(options['Frame rate']) } }
      stream =
        options.Source === 'Screen'
          ? await navigator.mediaDevices.getDisplayMedia({ video, audio: true })
          : await navigator.mediaDevices.getUserMedia({
              video,
              audio: options.Source === 'Camera with microphone',
            })
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      rec.current = saveRecording(stream, () => {
        record(false)
        set('Recording stopped.')
        if (preview.current) preview.current.srcObject = null
      })
      stream.getVideoTracks()[0].onended = stop
      preview.current!.srcObject = stream
      set('Closing this panel stops and saves the recording.')
      record(true)
    } catch {
      stream?.getTracks().forEach((t) => t.stop())
      set('Capture cancelled or unavailable. Check the selected source and browser permissions.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <video hidden={!active} ref={preview} muted autoPlay playsInline />
      <p role="status">{message}</p>
      <button disabled={waiting} className="primary" onClick={active ? stop : begin}>
        {active ? 'Stop and save' : waiting ? 'Waiting for permission…' : 'Start recording'}
      </button>
    </>
  )
}
function Export({ source }: { source?: Media }) {
  const [media, set] = useState(source?.path ? source : undefined),
    [busy, work] = useState(false),
    [status, report] = useState('')
  const choices = [
    'MP4 · H.264 + AAC',
    'MKV · Copy tracks',
    'Audio · MP3',
    'Audio · FLAC',
    'Audio · WAV',
  ]
  const [mode, choose] = useState(choices[0])
  async function run() {
    if (!media) return
    work(true)
    report('Choose a new filename. Xen keeps the original file.')
    try {
      report(await api<string>('export_media', { id: media.id, mode }))
    } catch (e) {
      report(String(e))
    } finally {
      work(false)
    }
  }
  return (
    <>
      <div className="row setting">
        <span>
          Source<small>{media?.file || 'Select a video or audio file'}</small>
        </span>
        <button
          className="soft"
          disabled={busy}
          onClick={async () => {
            try {
              const [file] = await pickMedia()
              if (file) set(file)
            } catch (e) {
              report(String(e))
            }
          }}
        >
          Browse
        </button>
      </div>
      <div className="row setting">
        <span>Format</span>
        <Select label="Export format" options={choices} value={mode} change={choose} />
      </div>
      <p role="status">{status}</p>
      <button className="primary" disabled={busy || !media} onClick={run}>
        {busy ? 'Preparing export…' : 'Save a copy'}
      </button>
    </>
  )
}
export function MediaTools({ source, close }: { source?: Media; close: () => void }) {
  const [page, select] = useState(0),
    [draft, edit] = useState<Record<number, Record<string, string>>>({})
  const [name, I, note, fields] = tools[page]
  const options = {
    ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v[0]])),
    ...draft[page],
  }
  const visibleFields = Object.entries(fields).filter(([field]) => {
    if (options.Operation === 'Extract audio') return ['Operation', 'Container', 'Audio'].includes(field)
    if (options.Operation === 'Remux') return ['Operation', 'Container'].includes(field)
    return true
  })
  const preset = Object.fromEntries(visibleFields.map(([field]) => [field, options[field]]))
  function change(key: string, value: string) {
    edit({ ...draft, [page]: { ...options, [key]: value } })
  }
  return (
    <Modal title="Media tools" wide close={close}>
      <div className="settings">
        <div className="categories">
          {tools.map(([label, Icon], i) => (
            <button
              className={'item ' + (i === page ? 'selected' : '')}
              key={label}
              onClick={() => select(i)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>
        <section className="studio" key={name}>
          <div className="studioHead">
            <I size={25} />
            <h2>{name}</h2>
            <small>{page && !(desktop && page === 3) ? 'Preset only' : 'Local'}</small>
          </div>
          <p>{note}</p>
          {desktop && page === 3 ? (
            <Export source={source} />
          ) : (
            <>
              {page > 0 && (
                <div className="row setting">
                  <span>Current media</span>
                  <small>{source?.title || 'No media open'}</small>
                </div>
              )}
              {visibleFields.map(([k, values]) => (
                <div className="row setting" key={k}>
                  <span>{k}</span>
                  <Select label={k} options={values} value={options[k]} change={(v) => change(k, v)} />
                </div>
              ))}
              {page === 0 ? (
                <Capture options={options} />
              ) : (
                <>
                  <div className="actions">
                    <button
                      className="soft"
                      onClick={() => exportJSON({ tool: name, options: preset }, 'xen-preset')}
                    >
                      <Download size={16} />
                      Export preset
                    </button>
                    <button className="link" onClick={() => edit({ ...draft, [page]: {} })}>
                      Reset
                    </button>
                  </div>
                  <p>This preset is available for configuration only.</p>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </Modal>
  )
}
