import { useEffect, useState } from 'react'
import { ListPlus, Pencil, Trash2, Play, Copy, ChevronDown } from 'lucide-react'
import { demo, persistable, read, save, type Media } from './data'
import { desktop } from './desktop'
import { Icon, Modal, Toggle } from './ui'

type List = { name: string; entries: Media[] }
type Library = { selected: string; lists: List[] }
export function usePlaylists(toast: (s: string) => void) {
  const [library, setLibrary] = useState<Library>(() =>
    read('playlists', {
      selected: 'Up next',
      lists: [{ name: 'Up next', entries: read('queue', desktop ? [] : demo.slice(0, 4)) }],
    }),
  )
  const { lists, selected } = library
  const queue = lists.find((l) => l.name === selected)!.entries
  useEffect(() => {
    const stored = lists.map((l) => ({
      ...l,
      entries: l.entries.map((m) => ({ ...persistable(m), poster: undefined })),
    }))
    if (!save('playlists', { selected, lists: stored }))
      toast('Storage full. Playlist changes are temporary.')
  }, [library])
  function setQueue(next: Media[] | ((old: Media[]) => Media[])) {
    setLibrary((prev) => ({
      ...prev,
      lists: prev.lists.map((l) =>
        l.name === prev.selected
          ? { ...l, entries: typeof next === 'function' ? next(l.entries) : next }
          : l,
      ),
    }))
  }
  function playQueue(entries: Media[]) {
    setLibrary((prev) => ({
      selected: prev.lists[0].name,
      lists: [{ ...prev.lists[0], entries }, ...prev.lists.slice(1)],
    }))
  }
  function updateEntries(batch: Media[]) {
    const changes = new Map(batch.map((m) => [m.id, m]))
    setLibrary((prev) => ({
      ...prev,
      lists: prev.lists.map((l) => ({ ...l, entries: l.entries.map((m) => changes.get(m.id) || m) })),
    }))
  }
  return { queue, setQueue, library, setLibrary, playQueue, updateEntries }
}
export function PlaylistBar({
  store,
  play,
  auto,
  toggle,
  clear,
}: {
  store: ReturnType<typeof usePlaylists>
  play: () => void
  auto: boolean
  toggle: (on: boolean) => void
  clear: () => void
}) {
  const {
    library: { selected, lists },
    setLibrary,
    queue,
  } = store
  const [mode, dialog] = useState('')
  const [name, type] = useState('')
  const current = lists.findIndex((l) => l.name === selected)
  const trimmed = name.trim()
  const duplicate = lists.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())
  const close = () => dialog('')
  const remove = mode === 'Delete playlist'
  const rename = mode === 'Rename playlist'
  function begin(action: string, initial = '') {
    dialog(action)
    type(initial)
  }
  return (
    <div className="playlistBar">
      <div className="select">
        <select
          aria-label="Current playlist"
          value={selected}
          onChange={(e) => {
            setLibrary({ lists, selected: e.target.value })
            clear()
          }}
        >
          {lists.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name} ({l.entries.length})
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </div>
      <button className="soft" onClick={() => begin('New playlist')}>
        <ListPlus size={17} /> New playlist
      </button>
      <Icon
        label="Save a copy"
        icon={Copy}
        disabled={!queue.length}
        onClick={() => begin('Save a copy', selected + ' copy')}
      />
      {current > 0 && (
        <>
          <Icon
            label="Rename playlist"
            icon={Pencil}
            onClick={() => begin('Rename playlist', selected)}
          />
          <Icon label="Delete playlist" icon={Trash2} onClick={() => begin('Delete playlist')} />
        </>
      )}
      <span>Auto-play next</span>
      <Toggle label="Auto-play next" on={auto} change={toggle} />
      <button className="primary" disabled={!queue.length} onClick={play}>
        <Play size={16} fill="currentColor" /> Play from start
      </button>
      {mode && (
        <Modal title={mode} close={close}>
          <form
            className="playlistForm"
            onSubmit={(e) => {
              e.preventDefault()
              if (remove)
                setLibrary({ selected: lists[0].name, lists: lists.filter((l) => l.name !== selected) })
              else if (trimmed && !duplicate) {
                const next = { name: trimmed, entries: mode === 'New playlist' ? [] : queue }
                setLibrary({
                  selected: trimmed,
                  lists: rename ? lists.map((l, i) => (i === current ? next : l)) : [...lists, next],
                })
              } else return
              clear()
              close()
            }}
          >
            {remove ? (
              <p>Delete “{selected}”? Your media files will stay on your device.</p>
            ) : (
              <>
                <input
                  data-first
                  aria-label="Playlist name"
                  placeholder="Playlist name"
                  maxLength={60}
                  value={name}
                  onChange={(e) => type(e.target.value)}
                />
                {duplicate && trimmed !== selected && <small>That name is already taken.</small>}
              </>
            )}
            <button className="primary" disabled={!remove && (!trimmed || duplicate)}>
              {remove ? 'Delete' : rename ? 'Save' : 'Create'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
