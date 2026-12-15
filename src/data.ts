import sunset from './art/sunset.webp'
import films from './art/films.webp'
import stories from './art/stories.webp'
export type Media = {
  path?: string
  hls?: boolean
  extracted?: boolean
  guest?: boolean
  id: string
  title: string
  detail: string
  art?: number
  poster?: string
  duration: number
  pos: number
  src?: string
  file?: string
  url?: string
  size?: number
  last?: number
  audio?: boolean
}
export const demo: Media[] = [
  ['Afterglow', 'S01 E04 • The Long Way Home', 1440, 872],
  ['Interstellar Drift', 'Movie • 4K UHD', 9128, 3232],
  ['Redline', 'Movie • 1080p', 7290, 5319],
  ['The Silent Shrine', 'S01 E06 • 1080p', 1420, 527],
  ['Neon Rain', 'Movie • 4K UHD', 6552, 4234],
  ['Dune Walker', 'Movie • 4K UHD', 8412, 3167],
  ['Blue Planet', 'S02 E03 • 4K UHD', 3053, 744],
  ['Summer Days', 'S01 E02 • 1080p', 1432, 1123],
  ['Hotel Rosé', 'Movie • 1080p', 6075, 2400],
].map(([title, detail, duration, pos], art) => ({
  id: 'scene' + art,
  title: String(title),
  detail: String(detail),
  duration: +duration,
  pos: +pos,
  art,
}))
export const sceneUrl = (index: number) => (!index ? sunset : index <= 4 ? films : stories)
export function artStyle(m: Media) {
  if (m.poster) return { backgroundImage: 'url(' + m.poster + ')' }
  if (m.art == null) return {}
  if (!m.art) return { backgroundImage: 'url(' + sunset + ')' }
  const n = m.art - 1
  return {
    backgroundImage: 'url(' + (n < 4 ? films : stories) + ')',
    backgroundSize: '202% 202%',
    backgroundPosition: (n % 2 ? '100%' : '0') + ' ' + (n % 4 > 1 ? '100%' : '0'),
  }
}
export const available = (m: Media) => !!(m.path || m.src || m.url || m.art != null)
export const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, Math.floor(n) % 60]
    .slice(n >= 3600 ? 0 : 1)
    .map((x, i) => String(x).padStart(!i && n >= 3600 ? 1 : 2, '0'))
    .join(':')
export function remaining(m: Media) {
  const n = Math.ceil((m.duration - m.pos) / 60)
  return n > 0 ? (n >= 60 ? Math.floor(n / 60) + 'h ' : '') + (n % 60) + ' min left' : 'Watched'
}
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('xen.' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, v: unknown) {
  try {
    localStorage.setItem('xen.' + key, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
export function localFile(f: File): Media {
  const audio = f.type.startsWith('audio/')
  return {
    id: f.name + f.size + ':' + f.lastModified,
    file: f.name,
    title: f.name.replace(/\.[^.]+$/, ''),
    detail: f.name.split('.').pop()?.toUpperCase() || 'Local',
    src: URL.createObjectURL(f),
    size: f.size,
    pos: 0,
    duration: 0,
    audio,
  }
}
export const mediaFile = (f: File) =>
  /^(audio|video)\//.test(f.type) || /\.(mkv|m4v|webm|mov|mp4|avi|ogg|flac|mp3|m4a|wav)$/i.test(f.name)
export function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
export function exportJSON(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  download(url, name + '.json')
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export const persistable = (m: Media) => ({ ...m, src: undefined })
export function parseTime(s: string) {
  const t = s.trim()
  if (/^\d+m$/.test(t)) return parseFloat(t) * 60
  if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(t)) return NaN
  return t.split(':').reduce((n, v) => n * 60 + Number(v), 0)
}
export function parseCues(raw: string) {
  return raw
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .flatMap((block) => {
      const lines = block.split('\n'),
        i = lines.findIndex((l) => l.includes('-->'))
      if (i === -1) return []
      const [start, end] = lines[i]
        .split('-->')
        .map((x) => parseTime(x.trim().split(' ')[0].replace(',', '.')))
      return end > start
        ? [
            {
              start,
              end,
              text: lines
                .slice(i + 1)
                .join('\n')
                .replace(/<[^>]*>/g, ''),
            },
          ]
        : []
    })
}
