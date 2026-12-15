import { useState, useEffect, useRef, type RefObject } from 'react'
import { Plus, Trash2, Play, RotateCcw } from 'lucide-react'
import { Icon, Item, Select, Toggle } from './ui'
import { clock, download, type Media } from './data'
import './extras.css'

type Point = { name: string; time: number }
export function Bookmarks({
  list,
  change,
  seek,
  add,
}: {
  list: Point[]
  change: (list: Point[]) => void
  seek: (t: number) => void
  add: () => void
}) {
  return (
    <>
      <Item icon={Plus} text="Bookmark current time" action={add} />
      {!list.length && <p>Save a moment to jump back to it.</p>}
      {list.map(({ name, time }, i) => (
        <div className="bookmark row" key={i}>
          <button onClick={() => seek(time)}>
            <Play size={13} />
            {clock(time)}
          </button>
          <input
            aria-label={'Bookmark name ' + (i + 1)}
            value={name}
            maxLength={80}
            onChange={(e) => change(list.map((p, j) => (i === j ? { ...p, name: e.target.value } : p)))}
          />
          <Icon
            label={'Remove ' + name}
            icon={Trash2}
            onClick={() => change(list.filter((_, j) => i !== j))}
          />
        </div>
      ))}
    </>
  )
}
type Video = RefObject<HTMLVideoElement | null>
type Toast = (msg: string) => void
const frequencies = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
const curves: Record<string, number[]> = {
  Flat: frequencies.map(() => 0),
  Dialogue: [-4, -3, -2, 0, 2, 4, 5, 3, 0, -1],
  Bass: [6, 5, 4, 2, 1, 0, 0, 0, 0, 0],
  Cinema: [4, 3, 2, 0, 1, 2, 3, 1, 3, 2],
}
function createGraph(video: HTMLVideoElement) {
  const ctx = new AudioContext()
  const eq = frequencies.map((f) => {
    const n = ctx.createBiquadFilter()
    n.type = 'peaking'
    n.frequency.value = f
    return n
  })
  const compressor = ctx.createDynamicsCompressor(),
    pan = ctx.createStereoPanner(),
    gain = ctx.createGain()
  let node: AudioNode = ctx.createMediaElementSource(video)
  for (const filter of eq) node = node.connect(filter)
  node.connect(pan).connect(gain).connect(ctx.destination)
  return { ctx, compressor, pan, gain, eq }
}
export function useSound(video: Video, m: Media, toast: Toast, muted: boolean) {
  const [bands, setBands] = useState(curves.Flat),
    [preset, select] = useState('Flat'),
    [balance, pan] = useState(0),
    [level, gain] = useState(100),
    [night, compress] = useState(false),
    [delay, offset] = useState(0)
  const graph = useRef<ReturnType<typeof createGraph> | null>(null)
  const supported = !!m.src && typeof AudioContext !== 'undefined'
  function activate() {
    if (!supported) {
      toast('Open a local file to apply audio effects.')
      return
    }
    if (!graph.current) graph.current = createGraph(video.current!)
    void graph.current.ctx.resume()
  }
  useEffect(() => {
    const g = graph.current
    if (!g) return
    g.eq.forEach((f, i) => f.gain.setTargetAtTime(bands[i], g.ctx.currentTime, 0.015))
    g.pan.pan.value = balance / 100
    g.gain.gain.value = level / 100
    g.pan.disconnect()
    g.compressor.disconnect()
    if (night) g.pan.connect(g.compressor).connect(g.gain)
    else g.pan.connect(g.gain)
  }, [bands, balance, level, night])
  useEffect(
    () => () => {
      void graph.current?.ctx.close()
    },
    [],
  )
  // Use an independently timed local audio track for signed offsets, including audio leads.
  const auxiliary = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    const v = video.current
    if (!v || !m.src || !delay) return
    const a = auxiliary.current ?? new Audio(m.src)
    auxiliary.current = a
    a.muted = muted
    const start = () => {
      const target = v.currentTime - delay / 1000
      if (target < 0 || target >= v.duration || v.seeking || v.paused) {
        a.pause()
        return
      }
      if (Math.abs(a.currentTime - target) > 0.075) a.currentTime = target
      a.playbackRate = v.playbackRate
      a.volume = v.volume
      if (a.paused)
        a.play().catch((e) => {
          if (e.name !== 'AbortError') {
            offset(0)
            toast('Could not synchronize this audio track.')
          }
        })
    }

    const timer = setInterval(start, 40)
    start()
    return () => {
      clearInterval(timer)
      a.pause()
    }
  }, [delay, muted])
  function adjust(delta: number) {
    if (!m.src) return toast('Audio delay needs a local file.')
    const value = Math.max(-10000, Math.min(10000, delay + delta))
    offset(value)
    toast('Audio delay · ' + value + ' ms')
  }
  function applyPreset(p: string) {
    if (p === 'Custom') return
    activate()
    select(p)
    setBands(curves[p])
  }
  return {
    supported,
    delay,
    adjust,
    auxiliary,
    level,
    balance,
    night,
    bands,
    preset,
    applyPreset,
    change: (i: number, n: number) => {
      activate()
      select('Custom')
      setBands(bands.map((v, j) => (i === j ? n : v)))
    },
    volume: (n: number) => {
      activate()
      gain(n)
    },
    panning: (n: number) => {
      activate()
      pan(n)
    },
    compress: (n: boolean) => {
      activate()
      compress(n)
    },
    reset: () => {
      offset(0)
      pan(0)
      gain(100)
      compress(false)
      select('Flat')
      setBands(curves.Flat)
    },
  }
}
export function SoundPanel({ sound: s }: { sound: ReturnType<typeof useSound> }) {
  return (
    <>
      <div className="row setting">
        <span>Audio delay</span>
        <button className="icon" onClick={() => s.adjust(-50)}>
          −
        </button>
        {s.delay} ms
        <button className="icon" onClick={() => s.adjust(50)}>
          +
        </button>
      </div>
      {!s.supported && <p>Try these settings with a local media file for live audio.</p>}
      {!!s.delay && <p>Using a separate audio clock. Reset delay for equalization.</p>}
      <fieldset disabled={!!s.delay} className="equalizer">
        <div className="row">
          <span>Equalizer</span>
          <Select
            label="Equalizer preset"
            options={s.preset === 'Custom' ? [...Object.keys(curves), 'Custom'] : Object.keys(curves)}
            value={s.preset}
            change={s.applyPreset}
          />
        </div>
        <div className="eq">
          {frequencies.map((f, i) => (
            <label key={f}>
              <small>{s.bands[i]}</small>
              <input
                type="range"
                min="-12"
                max="12"
                aria-label={f + ' Hz'}
                value={s.bands[i]}
                onChange={(e) => s.change(i, +e.target.value)}
              />
              <small>{f >= 1000 ? f / 1000 + 'k' : f}</small>
            </label>
          ))}
        </div>
        <label className="row setting">
          <span>Preamp</span>
          <input
            type="range"
            min="0"
            max="200"
            value={s.level}
            onChange={(e) => s.volume(+e.target.value)}
          />
          {s.level}%
        </label>
        <label className="row setting">
          <span>Balance</span>
          <input
            type="range"
            min="-100"
            max="100"
            value={s.balance}
            onChange={(e) => s.panning(+e.target.value)}
          />
          {s.balance}
        </label>
        <div className="row setting">
          <span>Compressor</span>
          <Toggle label="Compressor" on={s.night} change={s.compress} />
        </div>
      </fieldset>
      <Item icon={RotateCcw} text="Reset audio" action={s.reset} />
    </>
  )
}
export function saveRecording(stream: MediaStream, finish: () => void) {
  const mime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) =>
    MediaRecorder.isTypeSupported(t),
  )
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
  const parts: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data)
  }
  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop())
    finish()
    if (!parts.length) return
    const url = URL.createObjectURL(new Blob(parts, { type: recorder.mimeType }))
    download(url, 'Xen-' + Date.now() + (recorder.mimeType.includes('mp4') ? '.mp4' : '.webm'))
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
  recorder.start(1000)
  return recorder
}
export function useRecorder(ref: Video, toast: Toast) {
  const recorder = useRef<MediaRecorder | null>(null)
  const [recording, set] = useState(false)
  function stop() {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }
  useEffect(() => {
    const v = ref.current
    v?.addEventListener('ended', stop)
    return () => {
      v?.removeEventListener('ended', stop)
      stop()
    }
  }, [])
  function toggle() {
    if (recording) {
      stop()
      return
    }
    const v = ref.current as (HTMLVideoElement & { captureStream: () => MediaStream }) | null
    if (!v?.captureStream || v.paused || !v.videoWidth)
      return toast('Play a local video in a browser with capture support.')
    try {
      recorder.current = saveRecording(v.captureStream(), () => set(false))
      set(true)
    } catch {
      toast('Recording unavailable for this video.')
    }
  }
  return { toggle, recording }
}
