import { useState, useEffect, useRef } from 'react'
import { Users, Send, LogOut, Copy, X, ArrowUp, ArrowDown, Trash2, Plus, FolderOpen } from 'lucide-react'
import { Modal, Toggle, Choice, Select, Art, Icon } from './ui'
import { type Media, parseTime, available, localFile, mediaFile } from './data'
export function Party({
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
          Local preview<small>No network connection or live invitations.</small>
        </span>
      </div>
      {!live ? (
        <>
          <Choice value={mode} change={choose} options={['Host', 'Join']} />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setLive(true)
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
                    : 'Four guests at 6 Mbps would need 24 Mbps of upload.'}{' '}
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
            <button className="primary">
              <Users size={18} />
              {mode === 'Host' ? 'Preview party' : 'Preview as guest'}
            </button>
          </form>
        </>
      ) : confirm ? (
        <>
          <p>Leave the preview and clear this chat?</p>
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
                      add([...messages, emoji])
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
                  if (text.trim()) add([...messages, text])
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
                  <button className="primary" onClick={() => picker.current?.click()}>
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
                          {!available(m)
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
