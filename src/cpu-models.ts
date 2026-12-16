import type { FrameSize, Renderer } from './renderer'

// Evaluate at source resolution on software renderers, then scale the result.
// Cache luminance and phase rows once per decoded frame, not per refresh.
export function cpuModels(
  canvas: HTMLCanvasElement,
  { width, height }: FrameSize,
  preset: string,
  temporal?: Uint8Array,
  spatial?: Uint8Array,
): Renderer {
  const surface = document.createElement('canvas')
  Object.assign(surface, { width, height })
  const input = surface.getContext('2d', { alpha: false, willReadFrequently: true })!
  const output = canvas.getContext('2d', { alpha: false })!
  output.imageSmoothingEnabled = preset !== 'Pixel art'
  output.imageSmoothingQuality = preset === 'Bilinear' ? 'low' : 'high'
  const result = input.createImageData(width, height)
  const n = width * height
  const rows = new Uint16Array(n)
  let prevLuma = new Uint8Array(n),
    gray = new Uint8Array(n)
  let prev = result.data,
    curr = result.data
  return {
    path: 'CPU · Canvas 2D',
    upload(source, prediction) {
      if (prediction) {
        const ai = document.createElement('canvas')
        ai.width = prediction.image.width
        ai.height = prediction.image.height
        ai.getContext('2d')!.putImageData(prediction.image, 0, 0)
        source = ai
      }
      input.drawImage(source, 0, 0, width, height)
      prev = curr
      curr = input.getImageData(0, 0, width, height).data
      const old = prevLuma
      prevLuma = gray
      gray = old
      for (let k = 0, i = 0; k < n; k++, i += 4) {
        gray[k] = (curr[i] + 2 * curr[i + 1] + curr[i + 2] + 2) >> 2
        if (temporal) rows[k] = (Math.abs(gray[k] - prevLuma[k]) >> 1) << 7
      }
      if (spatial) {
        for (let y = 1; y < height - 1; y++)
          for (let k = y * width + 1; k < (y + 1) * width - 1; k++) {
            const a = gray[k - 1],
              b = gray[k + 1],
              d = gray[k - width],
              e = gray[k + width]
            const contrast = Math.max(Math.abs(a - b), Math.abs(d - e)) >> 1
            const residual = Math.min(127, Math.max(0, 64 + ((4 * gray[k] - a - b - d - e) >> 3)))
            const correction = (spatial[(contrast << 7) + residual] - 127.5) * 0.5
            const i = k * 4
            curr[i] += correction
            curr[i + 1] += correction
            curr[i + 2] += correction
          }
      }
    },
    draw(value) {
      const dst = result.data
      if (value === 0 || value === 1) dst.set(value ? curr : prev)
      else {
        const phase = Math.round(value * 127)
        for (let k = 0, i = 0; k < n; k++, i += 4) {
          const t = temporal ? temporal[rows[k] + phase] / 255 : value
          dst[i] = prev[i] + t * (curr[i] - prev[i])
          dst[i + 1] = prev[i + 1] + t * (curr[i + 1] - prev[i + 1])
          dst[i + 2] = prev[i + 2] + t * (curr[i + 2] - prev[i + 2])
          dst[i + 3] = 255
        }
      }
      input.putImageData(result, 0, 0)
      output.drawImage(surface, 0, 0, canvas.width, canvas.height)
    },
    close() {
      surface.width = 0
    },
  }
}
