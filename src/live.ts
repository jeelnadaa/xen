import { useEffect, useRef, useState, type RefObject } from 'react'
import { canvasRenderer, shaderRenderer, outputSize, type Renderer, type Source } from './renderer'
import { sceneUrl } from './data'
import { useModels, REAL, RIFE } from './models'
import { neuralStream } from './neural'

export const processingDefaults = {
  'AI input': 'Adaptive',
  'CPU only': false,
  'Frame generation': false,
  'Frame model': 'Blend',
  'Frame mode': 'Adaptive',
  'Target rate': 'Display',
  Multiplier: '2×',
  Upscaling: false,
  'Scale preset': 'Sharp',
  'Output size': 'Display',
  Sharpness: 45,
}
export type Processing = typeof processingDefaults
const blank = {
  path: '',
  note: '',
  width: 0,
  height: 0,
  outWidth: 0,
  outHeight: 0,
  source: 0,
  output: 0,
  generated: 0,
  enhanced: 0,
}
export type Metrics = typeof blank

// Render the bundled scenes at 24 fps through the same pipeline used by local video.
function scene(art: number, img: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = art ? 832 : 1376),
    h = (canvas.height = art ? 468 : 500)
  const ctx = canvas.getContext('2d', { alpha: false })!
  const sw = img.width / (art ? 2 : 1) - 2,
    sh = img.height / (art ? 2 : 1) - 2
  const x = art && (art - 1) % 2 ? img.width / 2 + 1 : 1,
    y = art && (art - 1) % 4 >= 2 ? img.height / 2 + 1 : 1
  return (time: number) => {
    const zoom = 1 + 0.025 * (1 - Math.cos(time * 0.15))
    ctx.drawImage(img, x, y, sw, sh, (w * (1 - zoom)) / 2, (h * (1 - zoom)) / 2, w * zoom, h * zoom)
    for (let i = 0; i < 30; i++) {
      const phase = (time / (5 + (i % 6)) + i * 0.37) % 1
      ctx.fillStyle = 'rgba(255,221,160,' + Math.sin(Math.PI * phase) * 0.8 + ')'
      ctx.beginPath()
      ctx.arc(
        (i * 191 + phase * 65) % w,
        h - ((i * 71 + phase * 110) % h),
        1 + (i % 3) * 0.55,
        0,
        2 * Math.PI,
      )
      ctx.fill()
    }
    return canvas
  }
}

export function useProcessing(
  video: RefObject<HTMLVideoElement | null>,
  art: number | undefined,
  prefs: Processing,
  playing: boolean,
  speed: number,
  time: RefObject<number>,
  bypass: boolean,
  still: boolean,
) {
  const host = useRef<HTMLDivElement>(null)
  const [metrics, report] = useState(blank)
  const enabled = !bypass && (prefs.Upscaling || prefs['Frame generation'])
  const models = useModels()
  const frameModel = prefs['Frame generation'] ? models[prefs['Frame model']] : undefined
  const scaleModel = prefs.Upscaling ? models[prefs['Scale preset']] : undefined
  const temporal = frameModel instanceof Uint8Array ? frameModel : undefined
  const spatial = scaleModel instanceof Uint8Array ? scaleModel : undefined
  const wantsAI =
    (prefs['Frame generation'] && prefs['Frame model'] === RIFE) ||
    (prefs.Upscaling && prefs['Scale preset'] === REAL)
  const readyAI =
    (!prefs['Frame generation'] || prefs['Frame model'] !== RIFE || frameModel === true) &&
    (!prefs.Upscaling || prefs['Scale preset'] !== REAL || scaleModel === true)
  const moving = useRef(playing)
  const strength = useRef(prefs.Sharpness)
  const runner = useRef<(() => void) | undefined>(undefined)
  const refresh = useRef<(() => void) | undefined>(undefined)
  moving.current = playing
  useEffect(() => {
    const el = host.current,
      v = video.current
    if (!enabled || !el) {
      report(blank)
      return
    }
    const blend = prefs['Frame generation'],
      fixed = prefs['Frame mode'] === 'Fixed'
    const preset = prefs.Upscaling ? prefs['Scale preset'] : 'Bilinear'
    const target = parseInt(prefs['Target rate']) || Infinity
    const factor = parseInt(prefs.Multiplier)
    let renderer: Renderer | undefined, canvas: HTMLCanvasElement
    let neural: ReturnType<typeof neuralStream> | undefined
    let info = { ...blank },
      fallback = false,
      closed = false
    let drawScene: ReturnType<typeof scene> | undefined
    let anchor = 0,
      sceneTime = -1
    let raf = 0,
      callback = 0,
      lastScene = -1,
      lastPTS = -1,
      lastTime = -1,
      interval = 1000 / 24,
      step = 0
    let pending = false,
      interpolate = false
    let remainder = 0,
      steps = 1
    let measuredAt = performance.now(),
      inputCount = 0,
      drawCount = 0,
      enhanced = 0,
      generated = 0
    function release() {
      neural?.close()
      neural = undefined
      if (!renderer) return
      canvas.removeEventListener('webglcontextlost', lost)
      renderer.close()
      renderer = undefined
      canvas.remove()
    }
    function lost(e: Event) {
      e.preventDefault()
      fallback = true
      release()
      reset()
    }
    function prepare(width: number, height: number) {
      release()
      const size = { width, height }
      const out = prefs.Upscaling ? outputSize(size, prefs['Output size']) : size
      canvas = document.createElement('canvas')
      Object.assign(canvas, out)
      try {
        if (fallback || (v?.currentSrc.startsWith('http') && !v.crossOrigin)) throw Error()
        renderer = shaderRenderer(canvas, size, preset, temporal, spatial)
        canvas.addEventListener('webglcontextlost', lost)
      } catch {
        fallback = true
        canvas = document.createElement('canvas')
        Object.assign(canvas, out)
        const restricted = !!v?.currentSrc.startsWith('http') && !v.crossOrigin
        renderer = canvasRenderer(
          canvas,
          size,
          preset,
          restricted ? undefined : temporal,
          restricted ? undefined : spatial,
        )
      }
      const note =
        fallback && v?.currentSrc.startsWith('http') && !v.crossOrigin && (temporal || spatial)
          ? 'This stream blocks pixel access. Using standard blending and scaling.'
          : fallback && prefs.Upscaling && ['Sharp', 'Bicubic'].includes(preset)
            ? 'Using browser high-quality scaling. WebGL is unavailable for this source.'
            : ''
      info = {
        ...blank,
        width,
        height,
        outWidth: out.width,
        outHeight: out.height,
        path: renderer.path,
        note,
      }
      if (wantsAI) {
        if (!readyAI)
          info.note = 'Using standard processing. Download the selected network in Settings → Models.'
        else if (v?.currentSrc.startsWith('http') && !v.crossOrigin)
          info.note = 'This stream blocks pixel access. Using standard playback.'
        else {
          info.path = 'Starting AI…'
          info.note = 'Playing source frames while the networks load.'
          neural = neuralStream(size, renderer, prefs, {
            device(path, note) {
              const changed = path !== info.path
              info = { ...info, path, note }
              if (!moving.current || changed) report(info)
            },
            presented(mid, upscaled) {
              if (upscaled) enhanced++
              canvas.style.visibility = 'visible'
              drawCount++
              if (mid) generated++
            },
            failure(reason) {
              info = { ...info, path: 'Source', note: 'Neural processing stopped. ' + reason }
              report(info)
            },
          })
        }
      }
      report(info)
      el!.replaceChildren(canvas)
      lastPTS = -1
    }
    function fail() {
      release()
      if (!fallback) {
        fallback = true
        reset()
        return
      }
      closed = true
      report({ ...blank, note: 'Processing failed. Showing the original video.' })
    }
    function capture(frame: Source, pts: number) {
      const width = v ? v.videoWidth : frame.width,
        height = v ? v.videoHeight : frame.height
      if (!width || !height || closed) return
      try {
        if (!renderer || width !== info.width || height !== info.height) prepare(width, height)
        const gap = ((pts - lastPTS) * 1000) / speed
        if (neural) {
          neural.push(frame, lastPTS < 0 ? 0 : gap, moving.current)
          lastPTS = pts
          inputCount++
          return
        }
        interpolate = blend && lastPTS >= 0 && gap >= 4 && gap <= 105 && moving.current
        if (interpolate) {
          interval = gap
          steps = fixed ? factor : Infinity
          if (!fixed && isFinite(target)) {
            // Carry fractional frames forward for noninteger ratios such as 24 → 60.
            const requested = Math.max(1, (interval * target) / 1000) + remainder
            steps = Math.floor(requested)
            remainder = requested - steps
          }
          if (interval * target <= 1000) interpolate = false
        }
        lastPTS = pts
        renderer!.upload(frame)
        inputCount++
        pending = true
      } catch {
        fail()
      }
    }
    function reset() {
      neural?.reset()
      remainder = 0
      lastPTS = -1
      lastScene = -1
      pending = false
      interpolate = false
      lastTime = -1
      if (v && v.readyState >= 2 && !v.seeking) capture(v, v.currentTime)
      schedule()
    }
    function seeking() {
      neural?.reset()
      lastPTS = -1
      pending = false
      interpolate = false
      if (renderer) canvas.style.visibility = 'hidden'
    }
    const hasCallback = !!v && typeof v.requestVideoFrameCallback === 'function'
    function onFrame(_: number, data: VideoFrameCallbackMetadata) {
      if (closed || !v) return
      if (!document.hidden && !v.seeking && v.readyState >= 2) {
        capture(v, data.mediaTime)
        schedule()
      }
      callback = v.requestVideoFrameCallback(onFrame)
    }
    function schedule() {
      if (!closed && !raf && !document.hidden) raf = requestAnimationFrame(tick)
    }
    function tick(now: number) {
      raf = 0
      if (closed || document.hidden) return
      if (drawScene) {
        if (sceneTime !== time.current || !anchor) {
          sceneTime = time.current
          anchor = now
        }
        const n = Math.floor(
          (sceneTime + (moving.current && !still ? ((now - anchor) * speed) / 1000 : 0)) * 24,
        )
        if (lastScene !== n) {
          if (Math.abs(n - lastScene) > 9) lastPTS = -1
          lastScene = n
          capture(drawScene(n / 24), n / 24)
        }
      } else if (v && !hasCallback && !v.seeking && v.readyState >= 2) {
        const n = v.getVideoPlaybackQuality?.().totalVideoFrames ?? Math.floor(v.currentTime * 24)
        if (n !== lastScene) {
          lastScene = n
          capture(v, v.currentTime)
        }
      }
      if (!neural && renderer && (!v || !v.seeking)) {
        let fraction = -1
        if (pending) {
          pending = false
          lastTime = now
          step = 0
          fraction = interpolate ? 0 : 1
        } else if (interpolate && lastTime >= 0) {
          // Vsync is the upper bound. Do not replace a real frame with a late interpolation.
          const elapsed = now - lastTime
          if (!isFinite(steps)) {
            if (elapsed > 0 && elapsed < interval) fraction = elapsed / interval
          } else {
            const next = Math.min(Math.ceil(steps) - 1, Math.round((elapsed * steps) / interval))
            if (next > step && next < steps) {
              step = next
              fraction = step / steps
            }
          }
          if (elapsed >= interval * 1.5) {
            interpolate = false
            fraction = 1
          }
        }
        if (fraction >= 0)
          try {
            renderer.draw(
              prefs['Frame model'] === 'Smoothstep'
                ? fraction * fraction * (3 - 2 * fraction)
                : fraction,
              strength.current,
            )
            canvas.style.visibility = 'visible'
            drawCount++
            if (fraction > 0 && fraction < 1) generated++
          } catch {
            fail()
          }
      }
      if (now - measuredAt >= 1000) {
        const seconds = (now - measuredAt) / 1000
        info = {
          ...info,
          source: Math.round(inputCount / seconds),
          output: Math.round(drawCount / seconds),
          generated: Math.round(generated / seconds),
          enhanced: Math.round(enhanced / seconds),
        }
        report(info)
        measuredAt = now
        enhanced = drawCount = generated = inputCount = 0
      }
      if (moving.current && ((v && (!hasCallback || interpolate)) || (drawScene && !still))) schedule()
    }
    const image = new Image()
    if (art != null) {
      image.onload = () => {
        if (closed) return
        drawScene = scene(art, image)
        schedule()
      }
      image.src = sceneUrl(art)
    }
    if (hasCallback) callback = v!.requestVideoFrameCallback(onFrame)
    v?.addEventListener('seeking', seeking)
    v?.addEventListener('seeked', reset)
    v?.addEventListener('loadeddata', reset)
    v?.addEventListener('pause', reset)
    let resizeTimer = 0
    window.addEventListener('resize', resize)
    function resize() {
      if (prefs.Upscaling && prefs['Output size'] === 'Display') {
        clearTimeout(resizeTimer)
        resizeTimer = window.setTimeout(() => {
          release()
          reset()
        }, 100)
      }
    }
    function visibility() {
      if (!document.hidden) reset()
    }
    document.addEventListener('visibilitychange', visibility)
    reset()
    const run = () => {
      lastPTS = -1
      anchor = 0
      lastScene = -1
      interpolate = false
      schedule()
    }
    runner.current = run
    refresh.current = () => {
      if (!neural && renderer && !moving.current) {
        pending = true
        interpolate = false
        schedule()
      }
    }
    return () => {
      closed = true
      runner.current = undefined
      refresh.current = undefined
      image.onload = null
      cancelAnimationFrame(raf)
      clearTimeout(resizeTimer)
      if (hasCallback) v!.cancelVideoFrameCallback(callback)
      v?.removeEventListener('seeking', seeking)
      v?.removeEventListener('seeked', reset)
      v?.removeEventListener('loadeddata', reset)
      v?.removeEventListener('pause', reset)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
      release()
    }
  }, [
    enabled,
    art,
    speed,
    still,
    prefs.Upscaling,
    prefs['Scale preset'],
    prefs['Output size'],
    prefs['Frame generation'],
    prefs['Frame model'],
    prefs['AI input'],
    prefs['CPU only'],
    readyAI,
    wantsAI,
    temporal,
    spatial,
    prefs['Frame mode'],
    prefs.Multiplier,
    prefs['Target rate'],
  ])
  useEffect(() => {
    strength.current = prefs.Sharpness
    refresh.current?.()
  }, [prefs.Sharpness])
  useEffect(() => {
    runner.current?.()
  }, [playing])
  return { host, metrics, enabled }
}
