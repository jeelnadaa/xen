import { win, desktop, api, link, transport, track } from './desktop'
import Hls from 'hls.js'
import { useState, useEffect, useRef, type PointerEvent } from 'react'
import {
  ArrowLeft,
  Users,
  ListVideo,
  Ellipsis,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Captions,
  Maximize,
  Minimize,
  PictureInPicture2,
  SlidersHorizontal,
  Settings,
  Camera,
  Info,
  Activity,
  Repeat,
  Clock,
  Copy,
  Upload,
  X,
  ChevronRight,
  ChevronLeft,
  Timer,
  AudioLines,
  FileWarning,
  Sparkles,
  Blend,
  Expand,
} from 'lucide-react'
import { type Media, clock, download, read, save, parseCues, parseTime } from './data'
import { Art, Icon, Item, Bars, Select, Toggle } from './ui'
import { type Prefs } from './settings'
import './player.css'
import { Sync, Delay, useSync } from './sync'
import { actionFor, type Action } from './keys'
import { useSound, SoundPanel, useRecorder, Bookmarks } from './extras'
import { Bookmark, CircleDot, Clapperboard } from 'lucide-react'
import { Enhancements } from './enhance'
import { useProcessing } from './live'

const clamp = (n: number, max = 1, min = 0) => Math.min(max, Math.max(min, n))
const chapters = ['Opening', 'Departure', 'The crossing', 'Arrival', 'End credits']
const marks = [0, 0.08, 0.31, 0.68, 0.92]
function Timeline({
  m,
  pos,
  duration,
  seek,
  buffer,
  busy,
}: {
  m: Media
  pos: number
  duration: number
  seek: (n: number) => void
  buffer: number
  busy: (v: boolean) => void
}) {
  const [preview, hover] = useState<number>(),
    [drag, set] = useState(false)
  const v = useRef<HTMLVideoElement>(null)
  const fraction = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    return clamp((e.clientX - b.x) / b.width)
  }
  const shown = drag && preview != null ? preview : pos / duration || 0
  const demo = m.art != null
  useEffect(() => {
    if (preview == null || !v.current || !duration) return
    const el = v.current
    const t = setTimeout(() => {
      if (el.readyState) el.currentTime = duration * preview
    }, 60)
    return () => clearTimeout(t)
  }, [preview, duration])
  function stop() {
    set(false)
    busy(false)
    hover(undefined)
  }
  return (
    <div
      className={'timeline ' + (drag ? 'scrubbing' : '')}
      role="slider"
      aria-label="Seek"
      onWheel={(e) => seek(pos - Math.sign(e.deltaY) * (e.shiftKey ? 0.1 : 1))}
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown * duration)}
      aria-valuetext={clock(shown * duration)}
      onPointerDown={(e) => {
        if (e.button || !duration) return
        e.currentTarget.setPointerCapture(e.pointerId)
        hover(fraction(e))
        busy(true)
        set(true)
      }}
      onPointerMove={(e) => hover(fraction(e))}
      onPointerLeave={() => {
        if (!drag) hover(undefined)
      }}
      onPointerUp={(e) => {
        if (drag) {
          seek(fraction(e) * duration)
          stop()
        }
      }}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if (e.key === 'Home') seek(0)
        if (e.key === 'End') seek(duration)
      }}
    >
      <div className="rail">
        <i style={{ width: buffer * 100 + '%' }} />
        <b style={{ width: shown * 100 + '%' }} />
        {demo && marks.slice(1).map((n) => <em key={n} style={{ left: n * 100 + '%' }} />)}
        <span style={{ left: shown * 100 + '%' }} />
      </div>
      {preview != null && (
        <div className="peek glass" style={{ left: 'clamp(84px,' + preview * 100 + '%,100% - 84px)' }}>
          {!m.audio &&
            (demo ? (
              <div className="poster">
                <Art m={m} />
              </div>
            ) : (
              m.src && <video muted src={m.src} preload="metadata" ref={v} />
            ))}
          {clock(preview * duration)}
          {demo && <small>{chapters[marks.findLastIndex((n) => preview >= n)]}</small>}
        </div>
      )}
    </div>
  )
}
type Props = {
  docked: boolean
  closeChat: () => void
  partySeek: React.RefObject<(n: number) => void>
  media: Media
  queue: Media[]
  prefs: Prefs
  setPrefs: (p: Prefs) => void
  start: (m: Media, restart?: boolean) => void
  saveProgress: (m: Media) => void
  back: () => void
  mediaTools: () => void
  settings: () => void
  party: () => void
  inParty: boolean
  blocked: boolean
  toast: (s: string) => void
}
export function Player({
  docked,
  closeChat,
  partySeek,
  media: m,
  queue,
  prefs,
  setPrefs,
  start,
  saveProgress,
  back,
  settings,
  mediaTools,
  party,
  inParty,
  blocked,
  toast,
}: Props) {
  const demo = m.art != null,
    index = queue.findIndex((x) => x.id === m.id)
  const video = useRef<HTMLVideoElement>(null),
    sub = useRef<HTMLInputElement>(null),
    frame = useRef<HTMLDivElement>(null)
  const [topmost, pin] = useState(false)
  useEffect(() => {
    win
      ?.isAlwaysOnTop()
      .then(pin)
      .catch(() => {})
  }, [])
  const [pos, position] = useState(prefs['Resume playback'] ? m.pos : 0),
    [duration, total] = useState(m.duration)
  const [playing, setPlaying] = useState(demo),
    [failed, fail] = useState(false),
    [loading, load] = useState(!demo)
  const [volume, level] = useState<number>(() =>
      prefs['Remember volume'] ? read('volume', 0.72) : 0.72,
    ),
    [muted, mute] = useState(prefs['Start muted'])
  const [speed, setSpeed] = useState(parseFloat(prefs['Default speed'])),
    [menu, open] = useState(''),
    [idle, hide] = useState(false),
    [drag, busy] = useState(false),
    [pressing, hold] = useState(false),
    [navigating, keyboardFocus] = useState(false),
    [full, screen] = useState(!!document.fullscreenElement)
  const [osd, flash] = useState({ key: 0, text: '' }),
    [remaining, left] = useState(false),
    [stats, cycle] = useState(0),
    [loop, repeat] = useState(prefs['Loop file']),
    [ab, mark] = useState<number[]>([]),
    [buffer, cache] = useState(0)
  const [cues, setCues] = useState<ReturnType<typeof parseCues>>([]),
    [subname, setName] = useState(''),
    [captions, caption] = useState(prefs['Show captions'])
  const [effect, filter] = useState('Original'),
    [mirror, flip] = useState(false),
    [crop, trim] = useState('None')
  const [bookmarks, setBookmarks] = useState<{ name: string; time: number }[]>(() =>
    prefs.Incognito ? [] : read('marks.' + m.id, []),
  )
  const saveMarks = (list: typeof bookmarks) => {
    setBookmarks(list)
    if (!prefs.Incognito) save('marks.' + m.id, list)
  }
  function rate(n: number) {
    if (!transport.request({ speed: n })) setSpeed(n)
  }
  const now = () => video.current?.currentTime ?? current.current
  function addMark() {
    const time = now()
    saveMarks(
      [...bookmarks, { name: 'Bookmark ' + (bookmarks.length + 1), time }].sort(
        (a, b) => a.time - b.time,
      ),
    )
    toast('Bookmark saved · ' + clock(time))
  }
  const sync = useSync(cues, now, toast)
  const subRequest = useRef(0)
  const [trackNumber, selectTrack] = useState(1)
  async function nativeCues(index?: number) {
    const ticket = ++subRequest.current
    try {
      const text = await api<string>('subtitles', { id: m.id, index })
      if (ticket !== subRequest.current) return
      const found = parseCues(text)
      if (!found.length) {
        if (index != null) toast('No text cues in this track.')
        return
      }
      sync.reset()
      setCues(found)
      setName(index == null ? 'Sidecar subtitles' : 'Embedded track ' + (index + 1))
      caption(index != null || prefs['Show captions'])
    } catch (e) {
      if (index != null) toast(String(e))
    }
  }
  useEffect(() => {
    if (desktop && m.path) nativeCues()
    return () => {
      subRequest.current++
    }
  }, [])
  const delayStep = parseInt(prefs['Delay step'])
  const [source, setSource] = useState(m.src || m.url),
    [hls, setHls] = useState(!!m.hls || !!m.url?.match(/\.m3u8(?:$|\?)/i)),
    [status, explain] = useState('')
  const tried = useRef(false)
  const sound = useSound(video, { ...m, src: m.src ? source : undefined }, toast, muted)
  async function fallback() {
    if (tried.current || !desktop || (!m.path && (!m.url || m.extracted))) {
      fail(true)
      load(false)
      setPlaying(false)
      return
    }
    tried.current = true
    load(true)
    try {
      if (m.path) {
        explain('Preparing a compatible copy with FFmpeg…')
        setSource(await api<string>('convert', { id: m.id }))
      } else if (m.url) {
        explain('Resolving the public video page…')
        const r = await link(m.url, true)
        setHls(r.hls)
        setSource(r.src)
      }
      explain('')
    } catch (e) {
      explain(String(e))
      load(false)
      fail(true)
    }
  }
  const useHls = hls && Hls.isSupported()
  useEffect(() => {
    const v = video.current
    if (!v || !source || !useHls) return
    const h = new Hls({ enableWorker: false })
    h.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) {
        h.destroy()
        fallback()
      }
    })
    h.loadSource(source)
    h.attachMedia(v)
    return () => h.destroy()
  }, [source, useHls])
  const recorder = useRecorder(video, toast)
  const keys = prefs.Keys
  const label = (s: string, a: Action) => (keys[a] ? s + ' (' + keys[a] + ')' : s)
  const [aspect, fit] = useState(prefs['Aspect ratio']),
    [rotate, turn] = useState(0),
    [picture, adjust] = useState([100, 100, 100, 100])
  const [target, type] = useState(''),
    [sleep, timer] = useState(0),
    [dropped, drops] = useState(0),
    [fps, measure] = useState(0)
  const last = useRef(m),
    idleTimer = useRef(0),
    single = useRef(0),
    pending = useRef(false)
  const current = useRef(pos)
  const [original, compare] = useState(false)
  const processing = prefs['Frame generation'] || prefs.Upscaling
  const { host, metrics, enabled } = useProcessing(
    video,
    m.art,
    prefs,
    playing,
    speed,
    current,
    original || !!m.audio || failed,
    prefs['Reduce motion'] || matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    if (!processing) compare(false)
  }, [processing])
  function changeProcessing(p: Prefs) {
    compare(false)
    setPrefs(p)
  }
  function compareView(v: boolean) {
    compare(v)
    toast(v ? 'Showing original' : 'Enhancements restored')
  }
  const time = remaining ? '−' + clock(Math.max(0, duration - pos)) : clock(pos)
  const chapter = marks.findLastIndex((n) => pos >= n * duration)
  const end = new Date(Date.now() + (Math.max(0, duration - pos) * 1000) / speed).toLocaleTimeString(
    [],
    { hour: 'numeric', minute: '2-digit' },
  )
  function remember() {
    if (!failed && duration > 0) {
      last.current = { ...last.current, pos: current.current, duration }
      saveProgress(last.current)
    }
  }
  function wake() {
    hide(false)
    clearTimeout(idleTimer.current)
    if (prefs['Hide controls'] !== 'Never')
      idleTimer.current = window.setTimeout(
        () => {
          hide(true)
        },
        parseInt(prefs['Hide controls']) * 1000,
      )
  }
  const hidden =
    idle && (playing || full) && !menu && !drag && !pressing && !navigating && !blocked && !failed
  function feedback(text: string) {
    flash((prev) => ({ key: prev.key + 1, text }))
  }
  function seek(n: number, remote = false) {
    if (!remote && transport.request({ time: clamp(n, duration) })) return
    const p = clamp(n, duration)
    if (video.current && duration) video.current.currentTime = p
    current.current = p
    position(p)
    wake()
  }
  function cueJump(dir: number) {
    const { scale, shift } = sync.effective,
      t = now()
    const times = cues.map((c) => c.start * scale + shift)
    const n = dir > 0 ? times.find((v) => v > t + 0.05) : times.findLast((v) => v < t - 0.15)
    if (n != null) seek(n)
    else toast('No matching subtitle line')
  }
  function jump(n: number) {
    seek(pos + n)
    feedback((n > 0 ? '+' : '') + n + 's')
  }
  function setVolume(n: number) {
    const value = clamp(n)
    level(value)
    mute(false)
    feedback(Math.round(value * 100) + '%')
    if (prefs['Remember volume']) save('volume', value)
  }
  function toggle() {
    if (failed) return
    if (menu && menu !== 'Sync subtitles' && menu !== 'Enhance') {
      open('')
      return
    }
    if (transport.request({ playing: !playing })) {
      if (transport.locked) toast('Only the host can control playback.')
      return
    }
    if (pos >= duration && duration) seek(0)
    if (demo) setPlaying(!playing)
    else if (video.current?.paused)
      video.current.play().catch(() => toast('Playback could not start. Try another source.'))
    else video.current?.pause()
    feedback(playing ? 'pause' : 'play')
    wake()
  }
  function fullscreen() {
    if (win) {
      win
        .setFullscreen(!full)
        .then(() => screen(!full))
        .catch(() => toast('Could not change fullscreen.'))
      return
    }
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen is unavailable.'))
  }
  async function pip() {
    if (!video.current || !document.pictureInPictureEnabled || m.audio) {
      toast('Picture-in-picture needs a supported video file.')
      return
    }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture()
      else await video.current.requestPictureInPicture()
    } catch {
      toast('Picture-in-picture is unavailable for this source.')
    }
  }
  function loopPoint() {
    if (!ab.length) {
      mark([pos])
      toast('Loop start · ' + clock(pos))
    } else if (ab.length === 1 && pos > ab[0]) {
      mark([...ab, pos])
      toast('Loop ends at ' + clock(pos))
    } else {
      mark([])
      toast('A–B loop cleared')
    }
  }
  function next(step: number) {
    if (queue[index + step]) {
      remember()
      start(queue[index + step], true)
    } else if (step < 0) seek(0)
    else toast('End of playlist')
  }
  function finish() {
    if (loop || ab.length === 2) {
      seek(ab.length === 2 ? ab[0] : 0)
      video.current?.play()
      return
    }
    setPlaying(false)
    remember()
    if (transport.guest || !prefs['Auto-play next']) return
    if (prefs['Repeat playlist'] && !queue[index + 1] && queue.length) {
      start(queue[0], true)
      return
    }
    if (queue[index + 1]) start(queue[index + 1], true)
  }
  useEffect(() => {
    partySeek.current = seek
    transport.status = () => ({ item: track(m), time: now(), playing: playing && !loading, speed })
    transport.apply = (r) => {
      if (
        r.item?.id !== track(m).id ||
        loading ||
        !Number.isFinite(r.time) ||
        !(r.speed >= 0.25 && r.speed <= 8)
      )
        return
      const drift = r.time - now(),
        hard = Math.abs(drift) > (playing && r.playing ? 0.8 : 0.08)
      if (hard) seek(r.time, true)
      if (speed !== r.speed) setSpeed(r.speed)
      const v = video.current
      if (v) {
        v.playbackRate =
          r.speed *
          (hard || Math.abs(drift) < 0.04 ? 1 : 1 + Math.max(-0.05, Math.min(0.05, drift * 0.2)))
        if (r.playing && v.paused) v.play().catch(() => {})
        if (!r.playing && !v.paused) v.pause()
      } else setPlaying(r.playing)
    }
  })
  useEffect(() => {
    if (docked) open('')
  }, [docked])
  function panel(name: string) {
    if (docked) closeChat()
    open(menu === name ? '' : name)
    wake()
  }
  function capture() {
    const v = video.current
    if (!v?.videoWidth) throw Error()
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    return c
  }
  function shot() {
    try {
      download(capture().toDataURL(), 'Xen-' + Math.floor(pos) + '.png')
      toast('Frame saved')
    } catch {
      toast('Capture requires a local video file.')
    }
  }
  useEffect(() => {
    const v = video.current
    if (v) {
      v.volume = volume
      v.muted = muted || !!sound.delay
      v.playbackRate = speed
    }
  }, [volume, muted, speed, sound.delay])
  useEffect(() => fit(prefs['Aspect ratio']), [prefs['Aspect ratio']])
  useEffect(() => caption(prefs['Show captions']), [prefs['Show captions']])
  useEffect(() => repeat(prefs['Loop file']), [prefs['Loop file']])
  useEffect(() => {
    const release = () => hold(false)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', release)
    const change = () => {
      if (win) win.isFullscreen().then(screen)
      else screen(!!document.fullscreenElement)
    }
    change()
    const resize = win?.onResized(change)
    document.addEventListener('fullscreenchange', change)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
      resize?.then((stop) => stop())
      document.removeEventListener('fullscreenchange', change)
      clearTimeout(single.current)
      clearTimeout(idleTimer.current)
    }
  }, [])
  useEffect(() => {
    wake()
  }, [playing, full, blocked, drag, pressing, navigating, menu, prefs['Hide controls']])
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      if (!demo) return
      const p = Math.min(duration, current.current + 0.25 * speed)
      current.current = p
      position(p)
    }, 250)
    return () => clearInterval(id)
  }, [playing, speed])
  useEffect(() => {
    if (playing && ab.length === 2 && pos >= ab[1]) seek(ab[0])
    else if (demo && playing && pos >= duration) finish()
  }, [pos, playing])
  useEffect(() => {
    const id = setInterval(remember, 5000)
    window.addEventListener('pagehide', remember)
    if (!playing) remember()
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', remember)
    }
  }, [duration, playing, prefs.Incognito, failed])
  useEffect(() => {
    if (!sleep) return
    const t = setTimeout(() => {
      video.current?.pause()
      setPlaying(false)
      timer(0)
      toast('Sleep timer ended')
    }, sleep * 60000)
    return () => clearTimeout(t)
  }, [sleep])
  useEffect(() => {
    if (!stats || !video.current) return
    const v = video.current
    let count = v.getVideoPlaybackQuality?.().totalVideoFrames || 0,
      then = performance.now()
    const id = setInterval(() => {
      const q = v.getVideoPlaybackQuality?.()
      if (!q) return
      const now = performance.now()
      drops(q.droppedVideoFrames)
      measure(Math.round(((q.totalVideoFrames - count) * 1000) / (now - then)))
      count = q.totalVideoFrames
      then = now
    }, 1000)
    return () => clearInterval(id)
  }, [stats])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        keyboardFocus(true)
        wake()
      }
      if (docked && e.key === 'Escape') return
      if ((blocked && !docked) || e.defaultPrevented) return
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        if (menu) open('')
        else if (full && win) fullscreen()
        else if (!full) {
          remember()
          back()
        }
        return
      }
      if (
        (e.target as HTMLElement).matches('input,textarea,select') ||
        ((e.target as HTMLElement).closest('button') && [' ', 'enter'].includes(k))
      )
        return
      const step = parseInt(prefs['Seek step'])
      const syncOpen = () => {
        if (cues.length) open('Sync subtitles')
        else {
          open('Subtitles')
          toast('Load subtitles first.')
        }
      }
      const map: Partial<Record<Action, () => void>> = {
        'Play or pause': toggle,
        Fullscreen: fullscreen,
        Stop: () => {
          video.current?.pause()
          setPlaying(false)
          seek(0)
        },
        Back: () => jump(-step),
        Forward: () => jump(step),
        'Volume up': () => setVolume(volume + 0.05),
        'Volume down': () => setVolume(volume - 0.05),
        Mute: () => mute(!muted),
        'Video info': () => panel('Video info'),
        Performance: () => cycle((stats + 1) % 4),
        Enhance: () => panel('Enhance'),
        'Compare original': () => (processing ? compareView(!original) : panel('Enhance')),
        'A–B loop': loopPoint,
        Captions: () => (cues.length ? caption(!captions) : panel('Subtitles')),
        'Player queue': () => panel('Playlist'),
        'Go to time': () => panel('Go to time'),
        'Previous frame': () => {
          if (!playing) seek(now() - 1 / 24)
        },
        'Next frame': () => {
          if (!playing) seek(now() + 1 / 24)
        },
        'Previous item': () => next(-1),
        'Next item': () => next(1),
        Slower: () => rate(Math.max(0.25, speed - 0.25)),
        Faster: () => rate(Math.min(8, speed + 0.25)),
        'Normal speed': () => rate(1),
        'Open sync': syncOpen,
        'Mark audio': () => sync.mark('audio'),
        'Mark subtitle': () => sync.mark('subtitle'),
        'Sync subtitles': sync.apply,
        'Subtitles earlier': () => sync.adjust(sync.delay - delayStep),
        'Subtitles later': () => sync.adjust(sync.delay + delayStep),
        'Reset timing': () => {
          sync.reset()
          toast('Subtitle timing reset')
        },
        'Previous subtitle': () => cueJump(-1),
        'Next subtitle': () => cueJump(1),
        'Save frame': shot,
        'Add bookmark': addMark,
        Bookmarks: () => panel('Bookmarks'),
        Picture: () => panel('Picture'),
        'Audio effects': () => panel('Audio effects'),
        'Audio earlier': () => sound.adjust(-50),
        'Audio later': () => sound.adjust(50),
        'Record clip': recorder.toggle,
      }
      const action = actionFor(e, keys)
      if (action && map[action]) {
        e.preventDefault()
        if (!e.repeat || /earlier|later|Volume|Back|Forward|frame/.test(action)) map[action]!()
        wake()
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && /^\d$/.test(k))
        seek((duration * +k) / 10)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const { shift, scale } = sync.effective
  const cueTime = (pos - shift) / scale
  const subText = captions ? cues.find((c) => cueTime >= c.start && cueTime < c.end)?.text : null
  const audio = (
    <div
      className="volume"
      onWheel={(e) => setVolume(volume - Math.sign(e.deltaY) * (e.shiftKey ? 0.01 : 0.05))}
    >
      <Icon
        icon={muted || !volume ? VolumeX : Volume2}
        size={22}
        label={label(muted ? 'Unmute' : 'Mute', 'Mute')}
        onClick={() => mute(!muted)}
      />
      <input
        type="range"
        aria-label="Volume"
        value={muted ? 0 : volume}
        min={0}
        max={1}
        step=".01"
        onChange={(e) => setVolume(+e.target.value)}
        style={{ '--value': (muted ? 0 : volume) * 100 + '%' } as React.CSSProperties}
      />
    </div>
  )
  return (
    <div
      className={'player ' + (hidden ? 'hiddenUI ' : '') + (playing ? '' : 'paused')}
      ref={frame}
      onPointerMove={() => {
        keyboardFocus(false)
        wake()
      }}
      onFocus={wake}
      onPointerDown={() => {
        keyboardFocus(false)
        hold(true)
        wake()
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        panel('More')
      }}
    >
      <div
        className="surface"
        onClick={(e) => {
          if (docked) {
            closeChat()
            return
          }
          if (menu && menu !== 'Sync subtitles') {
            open('')
            return
          }
          if (!prefs['Double-click fullscreen']) toggle()
          else if (e.detail < 2) {
            clearTimeout(single.current)
            single.current = window.setTimeout(toggle, 210)
          }
        }}
        onDoubleClick={() => {
          if (prefs['Double-click fullscreen']) {
            clearTimeout(single.current)
            fullscreen()
          }
        }}
        onWheel={(e) => {
          if (prefs['Mouse wheel'] === 'Volume') setVolume(volume - Math.sign(e.deltaY) * 0.05)
          else if (prefs['Mouse wheel'] === 'Seek') jump(-Math.sign(e.deltaY) * 5)
        }}
      >
        <div
          className={'picture ' + (aspect === 'Fill' ? 'fill' : '')}
          style={{
            filter:
              'brightness(' +
              picture[0] +
              '%) contrast(' +
              picture[1] +
              '%) saturate(' +
              picture[2] +
              '%) ' +
              ((
                {
                  Mono: 'grayscale(1)',
                  Sepia: 'sepia(.9)',
                  Negative: 'invert(1)',
                  Warm: 'sepia(.35) saturate(1.4)',
                  Cool: 'hue-rotate(25deg)',
                  Soft: 'blur(2px)',
                } as Record<string, string>
              )[effect] || ''),
            clipPath: crop === 'None' ? undefined : 'inset(' + crop + ')',
            transform:
              (mirror ? 'scaleX(-1) ' : '') +
              'rotate(' +
              rotate +
              'deg) scale(' +
              picture[3] / 100 +
              ')',
            aspectRatio: aspect.replace(':', '/'),
            width: aspect.includes(':')
              ? 'min(100vw,' + (aspect === '4:3' ? 133.33 : 177.78) + 'vh)'
              : '100%',
            height: aspect.includes(':') ? 'auto' : '100%',
          }}
        >
          {demo ? (
            <Art m={m} live />
          ) : (
            <video
              ref={video}
              crossOrigin={desktop && source?.startsWith('http://127.0.0.1:') ? 'anonymous' : undefined}
              src={useHls ? undefined : source}
              autoPlay
              playsInline
              preload={prefs['Network preload'].toLowerCase()}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget
                if (isFinite(v.duration)) {
                  total(v.duration)
                  if (pos < v.duration) v.currentTime = pos
                }
                last.current = {
                  ...m,
                  detail:
                    (m.file ? m.file.split('.').pop()?.toUpperCase() : m.detail) +
                    (v.videoHeight ? '  •  ' + v.videoHeight + 'p' : ''),
                }
              }}
              onPlaying={() => {
                load(false)
                setPlaying(true)
              }}
              onCanPlay={() => load(false)}
              onWaiting={() => load(true)}
              onPause={() => setPlaying(false)}
              onEnded={finish}
              onError={fallback}
              onTimeUpdate={(e) => {
                const v = e.currentTarget
                position(v.currentTime)
                current.current = v.currentTime
                if (v.buffered.length && duration)
                  cache(v.buffered.end(v.buffered.length - 1) / duration)
                if (
                  m.src &&
                  !m.audio &&
                  !last.current.poster &&
                  v.currentTime > 0.3 &&
                  !pending.current
                ) {
                  pending.current = true
                  try {
                    const c = document.createElement('canvas')
                    c.width = 480
                    c.height = 270
                    c.getContext('2d')!.drawImage(v, 0, 0, 480, 270)
                    last.current.poster = c.toDataURL('image/jpeg', 0.72)
                  } catch {}
                }
              }}
              style={{
                objectFit: aspect === 'Fill' ? 'cover' : aspect === 'Original' ? 'contain' : 'fill',
              }}
            />
          )}
          <div
            aria-hidden="true"
            ref={host}
            className={
              'processed ' +
              (demo || aspect === 'Fill' ? 'cover' : aspect === 'Original' ? '' : 'stretch') +
              (m.art === 0 ? ' sunsetFrame' : '')
            }
          />
        </div>
        {m.audio && !failed && (
          <div className="audioArt">
            <Bars />
            <h2>{m.title}</h2>
          </div>
        )}
        {loading && status && (
          <div style={{ position: 'absolute', top: '58%', color: 'white' }}>{status}</div>
        )}
        {loading && <div className="spinner" role="status" aria-label="Buffering" />}
      </div>
      {failed && (
        <div className="failure">
          <FileWarning size={38} />
          <h2>Couldn’t play this source</h2>
          <p>{status || 'Check your connection, file format or media URL.'}</p>
          <button className="primary" onClick={back}>
            Back to library
          </button>
        </div>
      )}
      {subText && (
        <div
          className={'subtitle ' + prefs['Text size'] + (prefs['Caption background'] ? ' boxed' : '')}
        >
          {subText}
        </div>
      )}
      {recorder.recording && (
        <button className="recording" onClick={recorder.toggle}>
          <CircleDot size={15} />
          Stop recording
        </button>
      )}
      {stats > 0 && (
        <div className="stats glass">
          {metrics.path
            ? metrics.source + ' fps → ' + metrics.output + ' fps drawn'
            : demo
              ? 'Motion preview'
              : fps + ' fps · measured'}
          {stats >= 2 && (
            <small>
              {dropped} dropped · {speed}× speed
            </small>
          )}
          {stats === 3 && (
            <small>
              {m.detail}
              <br />
              {metrics.path
                ? metrics.path + ' · ' + metrics.outWidth + ' × ' + metrics.outHeight
                : metrics.note || 'Original'}
              <br />
              {metrics.path && prefs['Frame generation']
                ? metrics.generated + ' generated frames/s'
                : 'Frame generation off'}
              <br />
              Buffered {Math.round(buffer * 100)}%
            </small>
          )}
        </div>
      )}
      {osd.key > 0 && (
        <div key={osd.key} className="feedback">
          {osd.text === 'pause' ? (
            <Pause fill="currentColor" />
          ) : osd.text === 'play' ? (
            <Play fill="currentColor" />
          ) : (
            osd.text
          )}
        </div>
      )}
      <div className="chrome" inert={hidden} onPointerUp={wake}>
        <div className="topbar">
          <Icon
            icon={ArrowLeft}
            label="Back (Esc)"
            size={23}
            onClick={() => {
              remember()
              back()
            }}
          />
          <div>
            <strong>{m.title}</strong>
            <small>
              {m.detail}
              {demo ? '  ·  Motion preview' : ''}
            </small>
          </div>
          <button
            className={'glass boost ' + (enabled && metrics.path ? 'selected' : '')}
            aria-label="Enhance"
            aria-expanded={menu === 'Enhance'}
            data-tip={label('Frame generation and upscaling', 'Enhance')}
            onClick={() => panel('Enhance')}
          >
            <Sparkles size={18} />
            <span>Enhance</span>
          </button>
          <Icon
            icon={Users}
            label="Watch party"
            className={inParty ? 'selected partyButton' : 'partyButton'}
            onClick={party}
          />
          <Icon
            icon={ListVideo}
            label={label('Playlist', 'Player queue')}
            size={22}
            onClick={() => panel('Playlist')}
          />
          <Icon icon={Ellipsis} label="More controls" size={23} onClick={() => panel('More')} />
        </div>
        <div className="bottomBar">
          <div className="timeRow">
            <button onClick={() => left(!remaining)} data-tip="Toggle time remaining">
              {time} <span>/ {clock(duration)}</span>
            </button>
            {demo && (
              <button onClick={() => panel('Chapters')}>
                {chapters[chapter]}
                <ChevronRight size={15} />
              </button>
            )}
            {!!ab.length && (
              <button onClick={loopPoint}>
                A {clock(ab[0])} {ab.length === 2 ? ' – B ' + clock(ab[1]) : ' · Set B'}
              </button>
            )}
            <span>{duration ? 'Ends at ' + end : ''}</span>
          </div>
          <Timeline m={m} pos={pos} duration={duration} seek={seek} buffer={buffer} busy={busy} />
          <div className="controls">
            {audio}
            <div className="transport">
              <Icon icon={SkipBack} label="Previous / restart" size={21} onClick={() => next(-1)} />
              <button aria-label="Back 10 seconds" data-tip="Back 10 seconds" onClick={() => jump(-10)}>
                <RotateCcw size={28} />
                <b>10</b>
              </button>
              <button
                className={'bigPlay ' + (playing ? 'playing' : '')}
                data-tip={label(playing ? 'Pause' : 'Play', 'Play or pause')}
                aria-label={playing ? 'Pause' : 'Play'}
                onClick={toggle}
                disabled={failed}
              >
                <i />
                <i />
              </button>
              <button
                aria-label="Forward 10 seconds"
                data-tip="Forward 10 seconds"
                onClick={() => jump(10)}
              >
                <RotateCw size={28} />
                <b>10</b>
              </button>
              <Icon
                icon={SkipForward}
                label="Next"
                size={21}
                disabled={!queue[index + 1]}
                onClick={() => next(1)}
              />
            </div>
            <div className="tools">
              <Icon
                icon={Captions}
                size={23}
                label={label('Subtitles', 'Captions')}
                onClick={() => panel('Subtitles')}
              />
              <button
                data-tip="Playback speed"
                aria-label="Playback speed"
                onClick={() => panel('Speed')}
              >
                {speed}×
              </button>
              <Icon
                icon={SlidersHorizontal}
                label="Picture"
                size={20}
                onClick={() => panel('Picture')}
              />
              <Icon icon={PictureInPicture2} label="Picture-in-picture" size={22} onClick={pip} />
              <Icon
                icon={full ? Minimize : Maximize}
                label={label('Fullscreen', 'Fullscreen')}
                size={22}
                onClick={fullscreen}
              />
            </div>
          </div>
        </div>
      </div>
      {menu && (
        <section className="pop glass" key={menu} aria-label={menu}>
          <div className="row">
            {menu !== 'More' && (
              <Icon icon={ChevronLeft} label="All controls" onClick={() => panel('More')} />
            )}
            <h2>{menu}</h2>
            <Icon label="Close" icon={X} onClick={() => open('')} />
          </div>
          {menu === 'Enhance' && (
            <Enhancements
              prefs={prefs}
              set={changeProcessing}
              live={{ metrics, bypass: original, compare: compareView, playing, audio: !!m.audio }}
            />
          )}
          {menu === 'More' && (
            <>
              <div className="compactAudio">{audio}</div>
              <Item
                icon={Bookmark}
                text="Bookmarks"
                hint={keys.Bookmarks}
                action={() => panel('Bookmarks')}
              />
              <Item
                icon={AudioLines}
                text="Audio effects"
                hint={keys['Audio effects']}
                action={() => panel('Audio effects')}
              />
              <Item
                icon={CircleDot}
                text={recorder.recording ? 'Stop recording' : 'Record clip'}
                active={recorder.recording}
                action={recorder.toggle}
              />
              <Item icon={Clapperboard} text="Media tools" action={mediaTools} />
              {win && (
                <Item
                  text="Always on top"
                  active={topmost}
                  action={() =>
                    win!
                      .setAlwaysOnTop(!topmost)
                      .then(() => pin(!topmost))
                      .catch(() => toast('Unavailable on this desktop.'))
                  }
                />
              )}
              <Item
                icon={Blend}
                text="Frame generation"
                hint={prefs['Frame generation'] ? prefs['Frame model'] : 'Off'}
                action={() => panel('Enhance')}
              />
              <Item
                icon={Expand}
                text="Upscaling"
                hint={prefs.Upscaling ? prefs['Scale preset'] : 'Off'}
                action={() => panel('Enhance')}
              />
              <Item
                icon={Captions}
                text="Subtitles"
                hint={keys['Captions']}
                action={() => panel('Subtitles')}
              />
              <Item
                icon={AudioLines}
                text="Playback speed"
                hint={speed + '×'}
                action={() => panel('Speed')}
              />
              <Item icon={SlidersHorizontal} text="Picture" action={() => panel('Picture')} />
              <Item icon={PictureInPicture2} text="Picture-in-picture" action={pip} />
              <Item
                icon={Clock}
                text="Go to time"
                hint={keys['Go to time']}
                action={() => panel('Go to time')}
              />
              <Item
                icon={Repeat}
                text={
                  ab.length === 0
                    ? 'Set loop start'
                    : ab.length === 1
                      ? 'Set loop end'
                      : 'Clear A–B loop'
                }
                action={() => {
                  loopPoint()
                  open('')
                }}
                hint={keys['A–B loop']}
              />
              <Item
                icon={Repeat}
                text="Loop video"
                active={loop}
                action={() => setPrefs({ ...prefs, 'Loop file': !loop })}
              />
              <Item
                icon={Timer}
                text="Sleep timer"
                hint={sleep ? sleep + ' min' : 'Off'}
                action={() => panel('Sleep timer')}
              />
              <Item icon={Camera} text="Save frame" action={shot} />
              <Item
                icon={Copy}
                text="Copy timestamp"
                action={async () => {
                  try {
                    await navigator.clipboard.writeText(clock(pos))
                    toast('Timestamp copied')
                  } catch {
                    toast(clock(pos))
                  }
                }}
              />
              <Item
                icon={Info}
                text="Video info"
                hint={keys['Video info']}
                action={() => panel('Video info')}
              />
              <Item
                icon={Activity}
                text="Performance"
                hint={keys['Performance']}
                action={() => cycle((stats + 1) % 4)}
              />
              <Item icon={Users} text="Watch party" action={party} />
              <Item icon={Settings} text="Settings" action={settings} />
            </>
          )}
          {menu === 'Chapters' &&
            marks.map((n, i) => (
              <Item
                key={n}
                text={chapters[i]}
                active={chapter === i}
                hint={clock(n * duration)}
                action={() => {
                  seek(n * duration)
                  open('')
                }}
              />
            ))}
          {menu === 'Speed' &&
            [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3, 4, 8].map((n) => (
              <Item
                text={n + '×'}
                active={n === speed}
                key={n}
                action={() => {
                  rate(n)
                  open('')
                }}
              />
            ))}
          {menu === 'Sleep timer' &&
            [0, 10, 20, 30, 45, 60, 90].map((n) => (
              <Item
                key={n}
                text={n ? n + ' minutes' : 'Off'}
                active={n === sleep}
                action={() => {
                  timer(n)
                  open('')
                }}
              />
            ))}
          {menu === 'Playlist' && !transport.guest && (
            <>
              <div className="row setting">
                <span>Auto-play next</span>
                <Toggle
                  label="Auto-play next"
                  on={prefs['Auto-play next']}
                  change={(v) => setPrefs({ ...prefs, 'Auto-play next': v })}
                />
              </div>
              <div className="row setting">
                <span>Repeat playlist</span>
                <Toggle
                  label="Repeat playlist"
                  on={prefs['Repeat playlist']}
                  change={(v) => setPrefs({ ...prefs, 'Repeat playlist': v })}
                />
              </div>
              <small>
                {index + 1} of {queue.length} ·{' '}
                {loop
                  ? 'Looping this file'
                  : !prefs['Auto-play next']
                    ? 'Stops after this file'
                    : queue[index + 1]
                      ? 'Next · ' + queue[index + 1].title
                      : prefs['Repeat playlist']
                        ? 'Returns to first track'
                        : 'Last track'}
              </small>
            </>
          )}
          {menu === 'Playlist' &&
            queue.map((x, i) => (
              <button
                key={x.id}
                className={'item ' + (i === index ? 'selected' : '')}
                onClick={() => (i === index ? open('') : next(i - index))}
              >
                <span className="mini">
                  <Art m={x} />
                </span>
                <span>{x.title}</span>
                {i === index && <Bars />}
              </button>
            ))}
          {menu === 'Picture' && (
            <>
              <div className="row setting">
                <span>Filter</span>
                <Select
                  label="Video filter"
                  value={effect}
                  options={['Original', 'Mono', 'Sepia', 'Negative', 'Warm', 'Cool', 'Soft']}
                  change={filter}
                />
              </div>
              <div className="row setting">
                <span>Crop edges</span>
                <Select
                  label="Crop edges"
                  value={crop}
                  options={['None', '3%', '5%', '10%', '15%']}
                  change={trim}
                />
              </div>
              <Item text="Mirror" active={mirror} action={() => flip(!mirror)} />
              <Item icon={Sparkles} text="Enhance" hint={keys.Enhance} action={() => panel('Enhance')} />
              <div className="setting row">
                <span>Aspect ratio</span>
                <Select
                  label="Aspect ratio"
                  options={['Original', 'Fill', '4:3', '16:9']}
                  value={aspect}
                  change={fit}
                />
              </div>
              {['Brightness', 'Contrast', 'Saturation', 'Zoom'].map((s, i) => (
                <label key={s} className="setting row">
                  <span>{s}</span>
                  <input
                    type="range"
                    min={i === 3 ? 50 : 0}
                    max="200"
                    value={picture[i]}
                    onChange={(e) => adjust(picture.map((v, j) => (i === j ? +e.target.value : v)))}
                  />
                  {picture[i]}%
                </label>
              ))}
              <Item
                icon={RotateCw}
                text="Rotate"
                hint={(rotate % 360) + '°'}
                action={() => turn(rotate + 90)}
              />
              <Item
                icon={RotateCcw}
                text="Reset picture"
                action={() => {
                  flip(false)
                  trim('None')
                  filter('Original')
                  adjust([100, 100, 100, 100])
                  turn(0)
                  fit('Original')
                }}
              />
            </>
          )}
          {menu === 'Subtitles' && (
            <>
              <input
                type="file"
                ref={sub}
                hidden
                accept=".srt,.vtt"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  subRequest.current++
                  const lines = parseCues(await f.text())
                  if (!lines.length) return toast('No readable SRT or VTT cues found.')
                  sync.reset()
                  setCues(lines)
                  setName(f.name)
                  caption(true)
                }}
              />
              <Item icon={Upload} text="Load SRT or WebVTT" action={() => sub.current?.click()} />
              {desktop && m.path && (
                <div className="row setting">
                  <span>Embedded text</span>
                  <Select
                    label="Embedded track"
                    options={Array.from({ length: 16 }, (_, i) => String(i + 1))}
                    value={String(trackNumber)}
                    change={(v) => selectTrack(+v)}
                  />
                  <button
                    className="soft"
                    onClick={() => {
                      toast('Reading embedded subtitles…')
                      nativeCues(trackNumber - 1)
                    }}
                  >
                    Load
                  </button>
                </div>
              )}
              {subname ? (
                <>
                  <Item text={subname} active={captions} action={() => caption(!captions)} />
                  <Delay state={sync} step={delayStep} />
                  <Item
                    icon={AudioLines}
                    text="Sync subtitles"
                    hint={keys['Open sync']}
                    action={() => panel('Sync subtitles')}
                  />
                  <Item
                    text="Previous subtitle"
                    hint={keys['Previous subtitle']}
                    action={() => cueJump(-1)}
                  />
                  <Item text="Next subtitle" hint={keys['Next subtitle']} action={() => cueJump(1)} />
                  <Item icon={RotateCcw} text="Reset timing" action={sync.reset} />
                </>
              ) : (
                <p>No external subtitles loaded.</p>
              )}
              <Item text="Caption preferences" icon={Settings} action={settings} />
            </>
          )}
          {menu === 'Sync subtitles' && (
            <Sync cues={cues} seek={seek} state={sync} keys={keys} step={delayStep} />
          )}
          {menu === 'Audio effects' && <SoundPanel sound={sound} />}
          {menu === 'Bookmarks' && (
            <Bookmarks list={bookmarks} change={saveMarks} seek={seek} add={addMark} />
          )}
          {menu === 'Video info' && (
            <div className="info">
              {Object.entries({
                Source: m.file || m.url || 'Animated scene',
                Duration: clock(duration),
                Resolution: video.current?.videoWidth
                  ? video.current.videoWidth + ' × ' + video.current.videoHeight
                  : '—',
                Size: m.size ? (m.size / 1048576).toFixed(1) + ' MB' : '—',
                Playback: demo ? 'Preview' : 'Browser',
                Subtitles: subname || 'None',
              }).map(([k, v]) => (
                <div className="row setting" key={k}>
                  <span>{k}</span>
                  <small>{v}</small>
                </div>
              ))}
            </div>
          )}
          {menu === 'Go to time' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const n = parseTime(target)
                if (!(n >= 0 && n <= duration)) return toast('Enter a time within ' + clock(duration))
                seek(n)
                type('')
                open('')
              }}
            >
              <input
                autoFocus
                placeholder="1:23:45 or 83m"
                aria-label="Time"
                value={target}
                onChange={(e) => type(e.target.value)}
              />
              <button className="primary">Jump</button>
            </form>
          )}
        </section>
      )}
    </div>
  )
}
