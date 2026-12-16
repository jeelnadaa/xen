import { useSyncExternalStore } from 'react'
import { hashes } from './model-hashes'
import { api, desktop } from './desktop'
import { read, save } from './data'
type Id = keyof typeof hashes
type Network = 'rife' | 'realesrgan'
export const RIFE = 'RIFE 4.6'
export const REAL = 'Real-ESRGAN'
const networks = { rife: RIFE, realesrgan: REAL }
function neural(id: Id | Network): id is Network {
  return Object.hasOwn(networks, id)
}
export type Kind = 'Frame model' | 'Scale preset'
export const catalog: { id: Id | Network; name: string; kind: Kind; summary: string; size?: string }[] =
  [
    {
      id: 'cinema',
      name: 'Cinema',
      kind: 'Frame model',
      summary: 'Smooth transitions with less blending on strong changes.',
    },
    {
      id: 'action',
      name: 'Action',
      kind: 'Frame model',
      summary: 'Favor sharper transitions for fast cuts and sports.',
    },
    {
      id: 'detail',
      name: 'Detail',
      kind: 'Scale preset',
      summary: 'Recover local contrast in soft footage.',
    },
    {
      id: 'lines',
      name: 'Lines',
      kind: 'Scale preset',
      summary: 'Sharpen drawn edges while suppressing small variations.',
    },
  ]
if (desktop)
  catalog.unshift(
    {
      id: 'rife',
      name: RIFE,
      kind: 'Frame model',
      size: '10.6 MB',
      summary: 'Predict a new midpoint using motion and occlusion between frames.',
    },
    {
      id: 'realesrgan',
      name: REAL,
      kind: 'Scale preset',
      size: '1.25 MB',
      summary: 'AnimeVideo-v3 · 2× neural upscaling for animation and line art.',
    },
  )
type Model = (typeof catalog)[number]
type Library = Record<string, Uint8Array | true>
let installed: Library = {}
const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}
export const useModels = () => useSyncExternalStore(subscribe, () => installed)
function publish(next: Library) {
  installed = next
  listeners.forEach((cb) => cb())
}
const key = (id: Id) => 'weights.' + hashes[id]
async function verify(id: Id, data: Uint8Array<ArrayBuffer>) {
  if (data.length !== 16384) throw Error('Invalid model size.')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  if (Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') !== hashes[id])
    throw Error('Model integrity check failed.')
}
for (const { id, name } of catalog) {
  if (neural(id)) continue
  const cached = read(key(id), '')
  if (cached) {
    try {
      const data = Uint8Array.from(atob(cached), (c) => c.charCodeAt(0))
      verify(id, data)
        .then(() => publish({ ...installed, [name]: data }))
        .catch(() => save(key(id), null))
    } catch {
      save(key(id), null)
    }
  }
}
if (desktop)
  api<Network[]>('neural_installed')
    .then((ids) => {
      const next = { ...installed }
      for (const id of ids) next[networks[id]] = true
      publish(next)
    })
    .catch((e) => console.warn('Could not check neural models', e))
export async function downloadModel({ id, name }: Model) {
  if (neural(id)) {
    await api('neural_install', { id })
    publish({ ...installed, [name]: true })
    return
  }
  const file = id + '-' + hashes[id].slice(0, 12) + '.bin'
  const origin =
    !desktop && location.pathname.startsWith('/demo/')
      ? '/models/'
      : 'https://raw.githubusercontent.com/jeelnadaa/xen/main/website/public/models/'
  const res = await fetch(origin + file, { signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw Error('Download unavailable. Please retry later.')
  const data = new Uint8Array(await res.arrayBuffer())
  await verify(id, data)
  if (!save(key(id), btoa(String.fromCharCode(...data))))
    throw Error('Storage full. Free space and retry.')
  publish({ ...installed, [name]: data })
}
export async function uninstall({ id, name }: Model) {
  if (neural(id)) await api('neural_remove', { id })
  else localStorage.removeItem('xen.' + key(id))
  const next = { ...installed }
  delete next[name]
  publish(next)
}

export function adapter(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  const software = /swiftshader|llvmpipe|softpipe|software|microsoft basic render|lavapipe/i.test(name)
  return { name, software, unknown: !ext || /^(WebKit WebGL|WebGL Renderer)$/i.test(name) }
}
let profile: { description: string; frame: string; scale: string } | undefined
export function recommendation() {
  if (profile) return profile
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', { powerPreference: 'high-performance' })
  const device = gl && adapter(gl)
  const cores = navigator.hardwareConcurrency || 0
  const fast = gl && device && !device.software && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return (profile = {
    description: (device?.name || 'Canvas 2D') + ' · ' + (cores || 'Unknown') + ' logical processors',
    frame: desktop && fast && cores >= 8 ? RIFE : fast ? 'Cinema' : cores >= 8 ? 'Smoothstep' : 'Blend',
    scale:
      desktop && fast && cores >= 8 ? REAL : fast ? 'Detail' : gl && cores >= 8 ? 'Sharp' : 'Bilinear',
  })
}
