import { api, desktop, pickMedia, transport, track, type Snapshot, type Track } from './desktop'
import { useState, useEffect, useRef } from 'react'
import { Users, Send, LogOut, Copy, X, ArrowUp, ArrowDown, Trash2, Plus, FolderOpen } from 'lucide-react'
import { Modal, Toggle, Choice, Select, Art, Icon } from './ui'
import { type Media, parseTime, available, localFile, mediaFile } from './data'
export function Party({
  stopGuest,
  visible,
  live,
  setLive,
  close,
  queue,
  recent,
  active,
  edit,
  start,
  docked,
  seek,
}: {
  stopGuest: () => void
  docked: boolean
  seek: (time: number) => void
  visible: boolean
  live: boolean
  setLive: (v: boolean) => void
  close: () => void
  queue: Media[]
  recent: Media[]
  active?: Media
  edit: (q: Media[]) => void
  start: (m: Media) => void
}) {
  const [mode, choose] = useState('Host'),
    [name, setName] = useState('Movie night'),
    [nick, setNick] = useState('You'),
    [tab, view] = useState('Chat'),
    [messages, add] = useState<string[]>([]),
    [text, type] = useState(''),
    [code, setCode] = useState(''),
    [stream, setStream] = useState('Sync only'),
    [wait, toggle] = useState(true),
    [confirm, ask] = useState(false),
    [copied, copy] = useState(false)
  const [burst, react] = useState({ emoji: '', id: 0 })
  const log = useRef<HTMLDivElement>(null)
  const [adding, setAdding] = useState(false),
    [notice, say] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const host = mode === 'Host'
  const [snapshot, receive] = useState<Snapshot>(),
    [locked, restrict] = useState(false),
    [busy, pending] = useState(false)
  const [invite, share] = useState(''),
    [error, warn] = useState('')
  const outgoing = useRef<string[]>([])
  const incoming = useRef(''),
    busyJoin = useRef(false)
  const [matches, match] = useState<Media[]>([])
  function send(s: string) {
    if (desktop) outgoing.current.push(s)
    else add([...messages, s])
  }
  async function begin() {
    if (!desktop) {
      setLive(true)
      return
    }
    if (busyJoin.current) return
    busyJoin.current = true
    pending(true)
    warn('')
    try {
      if (!nick.trim()) throw Error('Choose a nickname.')
      if (host) {
        share(await api<string>('host', { title: name, nick, streaming: stream === 'Host streams' }))
      } else {
        const s = await api<Snapshot>('join', { code, nick })
        receive(s)
        setName(s.name)
        setStream(s.streaming ? 'Host streams' : 'Sync only')
      }
      transport.guest = !host
      setLive(true)
    } catch (e) {
      warn(String(e))
    } finally {
      pending(false)
      busyJoin.current = false
    }
  }
  const latest = useRef({ queue, active, recent, matches, locked, start, stopGuest, edit })
  latest.current = { queue, active, recent, matches, locked, start, stopGuest, edit }
  useEffect(() => {
    if (!live || !desktop) return
    let ended = false,
      timer = 0,
      drops = 0,
      queueKey = ''
    async function poll() {
      const state = latest.current
      const begin = performance.now()
      const clock = state.active ? transport.status() : { time: 0, playing: false, speed: 1 }
      const list = state.queue.map(track)
      const key = JSON.stringify(list)
      const message = outgoing.current[0] || ''
      const packet = host
        ? { clock, locked: state.locked, queue: key === queueKey ? undefined : list, chat: message }
        : { chat: message, control: transport.action }
      transport.action = undefined
      try {
        const snap = await api<Snapshot>('exchange', { packet })
        if (ended) return
        if (message) outgoing.current.shift()
        queueKey = key
        receive(snap)
        add(snap.chat)
        drops = 0
        if (host) {
          if (snap.control && !state.locked) transport.apply(snap.control)
          warn('')
        } else {
          transport.locked = snap.locked
          const clock = snap.clock,
            item = clock.item
          const find = (m: Track) =>
            [...state.matches, ...state.recent].find(
              (x) => x.id === m.id && m.id !== 'url' && available(x),
            )
          state.edit(snap.queue.map((m) => ({ ...m, detail: 'Watch party', pos: 0, guest: true })))
          if (!item) {
            warn('Waiting for the host to open a video.')
            incoming.current = ''
            state.stopGuest()
          } else if (item.id !== state.active?.id || !state.active?.guest) {
            const local = find(item)
            if (!snap.src && !local) {
              warn('Open the matching local file for ' + item.title + '.')
              state.stopGuest()
            } else if (incoming.current !== item.id) {
              warn('')
              incoming.current = item.id
              state.start({
                ...item,
                detail: 'Watch party',
                ...local,
                src: snap.src || local?.src,
                pos: clock.time,
                guest: true,
              })
            }
          } else {
            incoming.current = ''
            warn('')
            if (clock.playing)
              clock.time += Math.min(1, (performance.now() - begin) / 2000) * clock.speed
            transport.apply(clock)
          }
        }
      } catch {
        if (ended) return
        warn('Connection interrupted. Reconnecting…')
        if (++drops >= 8) {
          setLive(false)
          warn('Connection lost. Check that the host is still online.')
          return
        }
      }
      if (!ended) timer = window.setTimeout(poll, drops ? 1500 : 300)
    }
    poll()
    return () => {
      ended = true
      clearTimeout(timer)
      transport.guest = false
      transport.locked = false
      transport.action = undefined
      api('leave').catch(() => {})
    }
  }, [live, host])
  async function pick(matching = false) {
    try {
      const batch = await pickMedia()
      if (batch.length) {
        if (matching) {
          incoming.current = ''
          match(batch)
        } else append(batch)
      }
    } catch (e) {
      warn(String(e))
    }
  }
  function append(batch: Media[]) {
    if (!host) return
    const unique = new Map(queue.map((m) => [m.id, m]))
    for (const m of batch) unique.set(m.id, m)
    edit([...unique.values()])
    say(
      !batch.length
        ? 'Choose playable media.'
        : unique.size === queue.length
          ? 'Already in queue.'
          : 'Added ' + (unique.size - queue.length) + ' to queue.',
    )
    setAdding(false)
  }
  function move(from: number, to: number) {
    if (!host) return
    const q = queue.slice()
    q.splice(to, 0, ...q.splice(from, 1))
    edit(q)
    say('')
  }
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, tab, visible])
  if (!visible) return null
  const content = (
    <>
      <div className="partyNote">
        <Users size={21} />
        <span>
          {desktop ? (
            <>
              {live ? name : 'Watch together'}
              <small>
                {live
                  ? stream + ' · ' + (snapshot?.people.length || 1) + ' connected'
                  : 'Direct encrypted connection · LAN or private VPN'}
              </small>
            </>
          ) : (
            <>
              Local preview<small>No network connection or live invitations.</small>
            </>
          )}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      {desktop && live && !host && (
        <button className="soft" onClick={() => pick(true)}>
          Match local files
        </button>
      )}
      {desktop && live && host && (
        <button
          className="item"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(invite)
              copy(true)
            } catch {
              warn('Select the invitation in People to copy it.')
            }
          }}
        >
          <Copy size={16} />
          {copied ? 'Invitation copied' : 'Copy invitation'}
        </button>
      )}
      {!live ? (
        <>
          <Choice value={mode} change={choose} options={['Host', 'Join']} />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              begin()
            }}
          >
            <label>
              Nickname
              <input required maxLength={24} value={nick} onChange={(e) => setNick(e.target.value)} />
            </label>
            {mode === 'Host' ? (
              <>
                <label>
                  Party name
                  <input
                    required
                    maxLength={48}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <div className="row setting">
                  <span>Watch mode</span>
                  <Select
                    label="Watch mode"
                    value={stream}
                    change={setStream}
                    options={['Sync only', 'Host streams']}
                  />
                </div>
                <p>
                  {stream === 'Sync only'
                    ? 'Each guest needs a matching copy of the video.'
                    : 'Guests can access the current local file while it plays. Share only media you have permission to share.'}{' '}
                  In a live party, guests can see the host’s IP address.
                </p>
              </>
            ) : (
              <label>
                Invitation code
                <input
                  required
                  placeholder="Paste a code or xen:// link"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
            <button className="primary" disabled={busy}>
              <Users size={18} />
              {busy
                ? 'Connecting…'
                : desktop
                  ? host
                    ? 'Start party'
                    : 'Join party'
                  : mode === 'Host'
                    ? 'Preview party'
                    : 'Preview as guest'}
            </button>
          </form>
        </>
      ) : confirm ? (
        <>
          <p>
            {desktop
              ? host
                ? 'End this party for everyone?'
                : 'Leave this party?'
              : 'Leave the preview and clear this chat?'}
          </p>
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                setLive(false)
                close()
              }}
            >
              Leave party
            </button>
            <button className="soft" onClick={() => ask(false)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <Choice value={tab} options={['Chat', 'People', 'Queue']} change={view} />
          {tab === 'Chat' ? (
            <>
              <div ref={log} className="chat">
                <small>{nick} joined the party</small>
                {messages.map((msg, i) => (
                  <p key={i}>
                    {docked
                      ? msg.split(/(\b(?:\d+:)?\d{1,3}:\d{2}\b)/).map((part, j) =>
                          j % 2 ? (
                            <button key={j} className="stamp" onClick={() => seek(parseTime(part))}>
                              {part}
                            </button>
                          ) : (
                            part
                          ),
                        )
                      : msg}
                  </p>
                ))}
              </div>
              <div className="reactions">
                {['🔥', '❤️', '👏', '😂', '🤯'].map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => {
                      send(emoji)
                      react({ emoji, id: burst.id + 1 })
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (text.trim()) send(text.trim())
                  type('')
                }}
              >
                <input
                  placeholder="Write a message…"
                  aria-label="Message"
                  maxLength={500}
                  value={text}
                  onChange={(e) => type(e.target.value)}
                />
                <button aria-label="Send" className="icon">
                  <Send size={18} />
                </button>
              </form>
            </>
          ) : tab === 'People' && desktop ? (
            <>
              {snapshot?.people.map((person, i) => (
                <div key={i} className="setting row">
                  <i className="dot" />
                  {person}
                  <kbd>{i ? 'Guest' : 'Host'}</kbd>
                </div>
              ))}
              {host ? (
                <>
                  <div className="setting row">
                    <span>Host-only playback</span>
                    <Toggle label="Host-only playback" on={locked} change={restrict} />
                  </div>
                  <label>
                    Invitation
                    <input readOnly value={invite} onFocus={(e) => e.target.select()} />
                  </label>
                  <small>Share only with people you trust. Anyone with the invitation can join.</small>
                </>
              ) : (
                <p>
                  {snapshot?.locked ? 'Host controls playback.' : 'Everyone can play, pause and seek.'}
                </p>
              )}
            </>
          ) : tab === 'People' ? (
            <>
              <div className="setting row">
                <i className="dot" />
                {nick} · {mode === 'Host' ? 'Host' : 'Guest'}
                <kbd>Local</kbd>
              </div>
              <div className="setting row">
                <span>Wait for everyone</span>
                <Toggle label="Wait for everyone" on={wait} change={toggle} />
              </div>
              <button
                className="item"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText('XEN-PREVIEW')
                    copy(true)
                  } catch {
                    copy(false)
                  }
                }}
              >
                <Copy size={16} />
                {copied ? 'Copied sample code' : 'XEN-PREVIEW'}
              </button>
            </>
          ) : (
            <div className="shared">
              {host ? (
                <div className="row">
                  <input
                    hidden
                    type="file"
                    ref={picker}
                    multiple
                    accept="video/*,audio/*,.mkv"
                    aria-label="Party files"
                    onChange={(e) => {
                      append(
                        [...e.target.files!]
                          .filter(mediaFile)
                          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
                          .map(localFile),
                      )
                      e.target.value = ''
                    }}
                  />
                  <button
                    className="primary"
                    onClick={() => (desktop ? pick() : picker.current?.click())}
                  >
                    <FolderOpen size={16} />
                    Add files
                  </button>
                  <button className="soft" onClick={() => setAdding(!adding)}>
                    <Plus size={16} />
                    {adding ? 'Done' : 'From library'}
                  </button>
                </div>
              ) : (
                <small>Only the host can edit this queue.</small>
              )}
              {host && adding && (
                <div className="scroll choices">
                  {recent
                    .filter((m) => available(m) && !queue.some((x) => x.id === m.id))
                    .map((m) => (
                      <button key={m.id} className="item" onClick={() => append([m])}>
                        <Plus size={16} />
                        {m.title}
                      </button>
                    ))}
                  {!recent.some((m) => available(m) && !queue.some((x) => x.id === m.id)) && (
                    <p>No more playable titles.</p>
                  )}
                </div>
              )}
              <small role="status">{notice}</small>
              <div className="scroll">
                {!queue.length && <p>The party queue is empty.</p>}
                {queue.map((m, i) => (
                  <div className="row" key={m.id}>
                    <button
                      className="item"
                      disabled={!available(m) || m.id === active?.id}
                      onClick={() => start(m)}
                    >
                      <span className="mini">
                        <Art m={m} />
                      </span>
                      <span>
                        {m.title}
                        <small>
                          {!available(m) && !m.guest
                            ? 'Unavailable'
                            : m.id === active?.id
                              ? 'Now playing'
                              : '#' + (i + 1)}
                        </small>
                      </span>
                    </button>
                    {host && (
                      <>
                        <Icon
                          icon={ArrowUp}
                          size={15}
                          label={'Move up ' + m.title}
                          disabled={i === 0}
                          onClick={() => move(i, i - 1)}
                        />
                        <Icon
                          icon={ArrowDown}
                          size={15}
                          label={'Move down ' + m.title}
                          disabled={i === queue.length - 1}
                          onClick={() => move(i, i + 1)}
                        />
                        <Icon
                          icon={Trash2}
                          size={15}
                          label={'Remove ' + m.title + ' from queue'}
                          onClick={() => {
                            edit(queue.filter((x) => x.id !== m.id))
                            say(
                              m.id === active?.id
                                ? 'Removed. Current playback continues.'
                                : 'Removed from queue.',
                            )
                          }}
                        />
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          <button className="link" onClick={() => ask(true)}>
            <LogOut size={15} /> Leave party
          </button>
        </>
      )}
    </>
  )
  if (docked)
    return (
      <>
        {burst.id > 0 && (
          <div key={burst.id} className="burst" aria-hidden="true">
            {burst.emoji}
          </div>
        )}
        <section
          className="partyDock glass modal"
          aria-label="Party chat"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              close()
            }
          }}
        >
          <div className="row">
            <h2>{name}</h2>
            <Icon label="Close party chat" icon={X} onClick={close} />
          </div>
          {content}
        </section>
      </>
    )
  return (
    <Modal
      title={live ? name : 'Watch party'}
      close={() => {
        ask(false)
        close()
      }}
    >
      {content}
    </Modal>
  )
}
