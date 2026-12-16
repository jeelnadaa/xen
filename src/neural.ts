import { api } from './desktop'
import type { Processing } from './live'
import { REAL, RIFE } from './models'
import type { FrameSize, Renderer, Source, Prediction } from './renderer'

type Buffered = {
  frame: HTMLCanvasElement
  at: number
  interval: number
  moving: boolean
  pair: boolean
  mid?: Prediction
  enhanced?: Prediction
  shown?: boolean
  inserted?: number
}
type Hooks = {
  device: (path: string, note: string) => void
  presented: (generated: boolean, enhanced?: boolean) => void
  failure: (reason: string) => void
}
function surface(width: number, height: number) {
  return Object.assign(document.createElement('canvas'), { width, height })
}
const sizes = [64, 96, 128, 160, 224, 320, 448, 640, 960, 1280]
// Use the worker's pixel limit. Only RIFE needs 32-pixel alignment.
function inferenceSize({ width, height }: FrameSize, edge: number, flow: boolean) {
  const limit = 1280 * 736
  const ratio = Math.min(1, edge / Math.max(width, height), Math.sqrt(limit / (width * height)))
  const step = flow ? 32 : 1
  const dimension = (n: number) => step * Math.max(1, Math.round((n * ratio) / step))
  let w = dimension(width)
  let h = dimension(height)
  // Rounding can exceed the area limit, particularly for square and portrait video.
  if (w * h > limit) {
    if (w >= h) w = step * Math.floor(limit / h / step)
    else h = step * Math.floor(limit / w / step)
  }
  return { w, h }
}
export function neuralStream(size: FrameSize, renderer: Renderer, prefs: Processing, hooks: Hooks) {
  const flow = prefs['Frame generation'] && prefs['Frame model'] === RIFE
  const scale = prefs.Upscaling && prefs['Scale preset'] === REAL
  const maxEdge = Math.max(size.width, size.height)
  const adaptive = prefs['AI input'] === 'Adaptive'
  const motion =
    flow &&
    renderer.path.includes('WebGL') &&
    maxEdge > (adaptive ? sizes[0] : parseInt(prefs['AI input']))
  const mode = (flow ? 1 : 0) + (scale ? 2 : 0) + (prefs['CPU only'] ? 4 : 0) + (motion ? 8 : 0)
  let usingCPU = prefs['CPU only']
  let level = usingCPU ? 1 : scale ? (flow ? 4 : 5) : 6
  let fast = 0,
    slow = 0,
    completed = 0,
    missed = 0
  const input = surface(1, 1).getContext('2d', { alpha: false, willReadFrequently: true })!
  const pool: HTMLCanvasElement[] = []
  const queue: Buffered[] = []
  let previous: Buffered | undefined,
    busy = false,
    closed = false,
    epoch = 0,
    raf = 0,
    broken = false
  let retryStill: Buffered | undefined
  const recycle = (item: Buffered) => {
    if (pool.length < 5) pool.push(item.frame)
  }
  function reset() {
    epoch++
    for (const item of queue) recycle(item)
    queue.length = 0
    previous = retryStill = undefined
    cancelAnimationFrame(raf)
    raf = 0
  }
  function downsample(source: Source, w: number, h: number) {
    if (input.canvas.width !== w || input.canvas.height !== h)
      Object.assign(input.canvas, { width: w, height: h })
    input.drawImage(source, 0, 0, w, h)
    return input.getImageData(0, 0, w, h)
  }
  function brokenWorker(e: unknown) {
    if (closed) return
    broken = true
    hooks.failure(String(e))
  }
  async function predict(item: Buffered, prev: Buffered | undefined) {
    if (busy) {
      if (!item.moving) retryStill = item
      return
    }
    const generation = epoch
    busy = true
    try {
      const started = performance.now()
      const edge = adaptive ? sizes[level] : parseInt(prefs['AI input'])
      const { w, h } = inferenceSize(size, edge, flow)
      const bytes = w * h * 4
      const packet = new Uint8Array(9 + bytes * (flow ? 2 : 1))
      const header = new DataView(packet.buffer)
      header.setUint32(0, w, true)
      header.setUint32(4, h, true)
      packet[8] = mode
      const low = downsample(item.frame, w, h)
      if (flow) packet.set(prev ? downsample(prev.frame, w, h).data : low.data, 9)
      packet.set(low.data, 9 + (flow ? bytes : 0))
      const data = await api<ArrayBuffer>('neural_frame', packet)
      if (closed || generation !== epoch) return
      const elapsed = performance.now() - started
      const unit = scale ? bytes * 4 : bytes
      const tail = 1 + unit * (flow && scale ? 2 : 1)
      if (data.byteLength !== tail + (motion ? w * h * 9 : 0)) throw Error('Incomplete frame returned')
      const image = (offset: number) =>
        new ImageData(
          new Uint8ClampedArray(data, offset, unit),
          w * (scale ? 2 : 1),
          h * (scale ? 2 : 1),
        )
      if (item.pair && flow) {
        item.mid = { image: image(1) }
        if (motion)
          item.mid.motion = {
            hi: new ImageData(new Uint8ClampedArray(data, tail, bytes), w, h),
            lo: new ImageData(new Uint8ClampedArray(data, tail + bytes, bytes), w, h),
            mask: new Uint8Array(data, tail + bytes * 2, w * h),
          }
      }
      if (scale)
        item.enhanced = {
          image: image(1 + (flow ? unit : 0)),
          input: w < size.width || h < size.height ? low : undefined,
        }
      const cpu = new Uint8Array(data)[0] === 0
      if (cpu && !usingCPU) level = 1
      usingCPU = cpu
      const late = item.moving && performance.now() > item.at
      if (late) missed++
      if (adaptive && item.moving && completed) {
        // Ignore shader compilation and use hysteresis before increasing resolution.
        // A single scheduling hiccup shouldn't permanently reduce picture quality.
        slow = late || elapsed > item.interval ? slow + 1 : Math.max(0, slow - 1)
        if ((slow >= 3 || elapsed > item.interval * 2) && level > 0) {
          level--
          slow = fast = 0
        } else if (
          !late &&
          elapsed < item.interval * 0.62 &&
          sizes[level] < maxEdge &&
          level < sizes.length - 1
        ) {
          if (++fast >= 24) {
            level++
            fast = 0
          }
        } else fast = Math.max(0, fast - 1)
      }
      completed++
      hooks.device(
        cpu ? (prefs['CPU only'] ? 'CPU · ncnn' : 'CPU fallback · ncnn') : 'GPU · Vulkan',
        'AI input ' +
          w +
          ' × ' +
          h +
          ' · ' +
          Math.round(elapsed) +
          ' ms' +
          (missed ? ' · ' + missed + ' late' : ''),
      )
      // Paused frames have no deadline and must be repainted after a seek.
      if (!item.moving && item === previous && scale) {
        renderer.upload(item.frame, item.enhanced)
        renderer.draw(1, prefs.Sharpness)
        hooks.presented(false, !!item.enhanced)
      }
    } catch (e) {
      if (generation === epoch) brokenWorker(e)
    } finally {
      busy = false
      if (retryStill && !closed && !broken) {
        const item = retryStill
        retryStill = undefined
        void predict(item, undefined)
      }
    }
  }
  function draw() {
    raf = 0
    if (closed) return
    const now = performance.now()
    try {
      // Never present a stale prediction after its source frame.
      while (queue.length > 1 && queue[1].at <= now) recycle(queue.shift()!)
      const item = queue[0]
      if (!item) return
      if (now >= item.at) {
        renderer.upload(item.frame, item.enhanced)
        renderer.draw(1, prefs.Sharpness)
        hooks.presented(false, !!item.enhanced)
        queue.shift()
        if (previous !== item) recycle(item)
      } else if (item.pair && prefs['Frame generation']) {
        const phase = 1 - (item.at - now) / item.interval
        if (flow) {
          if (item.mid && !item.shown && phase >= 0.45) {
            renderer.upload(item.frame, item.mid)
            renderer.draw(1, prefs.Sharpness)
            item.shown = true
            hooks.presented(true, scale)
          }
        } else if (phase > 0) {
          const count =
            prefs['Frame mode'] === 'Fixed'
              ? parseInt(prefs.Multiplier)
              : Math.max(
                  1,
                  Math.round(((parseInt(prefs['Target rate']) || 1000) * item.interval) / 1000),
                )
          const index = Math.floor(phase * count)
          if (index > 0 && index < count && index !== (item.inserted || 0)) {
            if (!item.inserted) renderer.upload(item.frame, item.enhanced)
            item.inserted = index
            const t = index / count
            renderer.draw(
              prefs['Frame model'] === 'Smoothstep' ? t * t * (3 - 2 * t) : t,
              prefs.Sharpness,
            )
            hooks.presented(true)
          }
        }
      }
      if (queue.length) raf = requestAnimationFrame(draw)
    } catch (e) {
      brokenWorker(e)
    }
  }
  function push(source: Source, gap: number, moving: boolean) {
    const pair = !!previous && moving && gap >= 4 && gap <= 110
    const interval = pair ? gap : 1000 / 24
    const frame = pool.pop() || surface(size.width, size.height)
    frame.getContext('2d', { alpha: false })!.drawImage(source, 0, 0, size.width, size.height)
    const item: Buffered = {
      frame,
      at: performance.now() + (moving ? (usingCPU ? 135 : flow ? 85 : 65) : 0),
      interval,
      pair,
      moving,
    }
    if (!broken && (pair || scale || !completed)) void predict(item, pair ? previous : undefined)
    if (previous && !queue.includes(previous)) recycle(previous)
    previous = item
    if (queue.length >= 10) recycle(queue.shift()!)
    queue.push(item)
    if (!raf) raf = requestAnimationFrame(draw)
  }
  return {
    push,
    reset,
    close() {
      closed = true
      reset()
      void api('neural_stop').catch(() => {})
    },
  }
}
