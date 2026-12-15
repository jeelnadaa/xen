import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { listen } from '@tauri-apps/api/event'
import type { Media } from './data'
export const desktop = isTauri()
export const win = desktop ? getCurrentWindow() : null
export const api = invoke
const sort = (media: Media[]) =>
  media.sort((a, b) => a.file!.localeCompare(b.file!, undefined, { numeric: true }))
export const pickMedia = (folder = false) => invoke<Media[]>('pick', { folder }).then(sort)
export const nativeFiles = (paths: string[]) => invoke<Media[]>('local', { paths }).then(sort)
export const discover = (id: string) =>
  invoke<[Media[], boolean]>('discover', { id }).then(([files, ordered]) =>
    ordered ? files : sort(files),
  )
export function watchFiles(add: (files: Media[]) => void, fail: (s: string) => void) {
  if (!desktop) return
  const open = (paths: string[]) => {
    if (paths.length) nativeFiles(paths).then(add).catch(fail)
  }
  invoke<string[]>('launch_files').then(open).catch(fail)
  const events = [
    getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === 'drop') open(e.payload.paths)
    }),
    listen<string[]>('open-files', (e) => open(e.payload)),
  ]
  return () => {
    for (const event of events) event.then((stop) => stop())
  }
}
export async function link(url: string, extract = false) {
  const r = await invoke<{ src: string; title?: string; hls: boolean }>('resolve', { url, extract })
  return { ...r, extracted: extract }
}
export type Track = Pick<Media, 'id' | 'title' | 'duration' | 'audio'>
export type Clock = { item?: Track | null; time: number; playing: boolean; speed: number }
export type Snapshot = {
  name: string
  clock: Clock
  control?: Clock
  locked: boolean
  queue: Track[]
  chat: string[]
  people: string[]
  src?: string
  streaming: boolean
}
export const track = (m: Media) => ({
  id: m.path || m.art != null || m.guest ? m.id : 'url',
  title: m.title.slice(0, 140),
  duration: m.duration,
  audio: !!m.audio,
})
export const transport = {
  guest: false,
  locked: false,
  status: (): Clock => ({ time: 0, playing: false, speed: 1 }),
  apply: (_clock: Clock) => {},
  action: undefined as Clock | undefined,
  request(patch: Partial<Clock>) {
    if (!this.guest) return false
    if (!this.locked) this.action = { ...this.status(), ...patch }
    return true
  },
}
