import { desktop, win, nativeFiles, pickMedia, watchFiles, link, transport, discover } from './desktop'
import { PlaylistBar, usePlaylists } from './playlists'
import { Updates } from './updates'
import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutGrid,
  History,
  ListVideo,
  Users,
  FilePlay,
  FolderOpen,
  Link2,
  Command,
  Settings,
  PanelLeft,
  Search,
  EyeOff,
  Ellipsis,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Plus,
  Check,
  Trash2,
  List,
  GripVertical,
  Download,
  ArrowUp,
  ArrowDown,
  FileQuestion,
  ArrowRight,
  MonitorPlay,
  Clapperboard,
  type LucideIcon,
} from 'lucide-react'
import {
  demo,
  available,
  read,
  save,
  localFile,
  mediaFile,
  clock,
  remaining,
  exportJSON,
  persistable,
  type Media,
} from './data'
import { Logo, Tips, Icon, Art, Progress, Bars, Modal, Item, Select, PlayIcon } from './ui'
import { Preferences, defaults, type Prefs } from './settings'
import { Party } from './party'
import { Player } from './player'
import { MediaTools } from './tools'
import { Shuffle } from 'lucide-react'
import { actionFor, bindings, type Action } from './keys'
import './style.css'

function App() {
  const [history, setHistory] = useState(() => read<Media[]>('history', desktop ? [] : demo))
  const store = usePlaylists(toast)
  const { queue, setQueue, playQueue, updateEntries } = store
  const [temporary, setTemporary] = useState<Media[]>([])
  const [shared, setShared] = useState<Media[]>([])
  const [prefs, setPrefs] = useState<Prefs>(() => ({ ...defaults, ...read('prefs', {}) }))
  const [page, go] = useState('Library'),
    [collapsed, collapse] = useState(false),
    [list, setList] = useState(false)
  const [modal, show] = useState(''),
    [query, search] = useState(''),
    [sort, setSort] = useState('Last played'),
    [slide, select] = useState(0)
  const [session, newSession] = useState(0)
  const [active, play] = useState<Media>(),
    [context, menu] = useState<Media>(),
    [url, setUrl] = useState('')
  const [notice, notify] = useState(''),
    [drop, drag] = useState(false),
    [party, setParty] = useState(false)
  const partySeek = useRef<(n: number) => void>(() => {})
  const docked = !!active && modal === 'Watch party' && party
  const files = useRef<HTMLInputElement>(null),
    folder = useRef<HTMLInputElement>(null),
    dragId = useRef(''),
    timer = useRef(0)
  const main = useRef<HTMLElement>(null)
  const privateMode = prefs.Incognito
  function toast(text: string) {
    notify(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 2600)
  }
  useEffect(() => {
    if (!save('history', history.map(persistable))) toast('Storage full. History changes are temporary.')
  }, [history])
  useEffect(() => {
    save('prefs', prefs)
  }, [prefs])
  useEffect(() => {
    main.current?.scrollTo(0, 0)
    search('')
    select(0)
  }, [page])
  useEffect(() => {
    const update = () =>
      document.body.classList.toggle('inactive', document.hidden || !document.hasFocus())
    window.addEventListener('blur', update)
    window.addEventListener('focus', update)
    return () => {
      window.removeEventListener('blur', update)
      window.removeEventListener('focus', update)
    }
  }, [])
  const byId = new Map([...queue, ...history].map((m) => [m.id, m]))
  const items = queue.map((m) => byId.get(m.id)!)
  const home = page === 'Library' && !query,
    playlist = page === 'Playlist'
  const slides = history.filter((m) => available(m) && m.duration > m.pos).slice(0, 4)
  const hero = slides[slide] || slides[0]
  const shown = (playlist ? items : history).filter(
    (m) =>
      (!home || m !== hero) && (m.title + ' ' + m.detail).toLowerCase().includes(query.toLowerCase()),
  )
  if (!playlist && !home && sort === 'Title')
    shown.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
  if (!playlist && !home && sort === 'In progress')
    shown.splice(0, shown.length, ...shown.filter((m) => m.pos > 0 && m.pos < m.duration))
  function close() {
    show('')
    menu(undefined)
  }
  function updateMedia(m: Media) {
    if (privateMode || m.guest || transport.guest) return
    setHistory((h) => [m, ...h.filter((x) => x.id !== m.id)])
    updateEntries([m])
  }
  const opening = useRef(0)
  async function start(m: Media, restart = false) {
    if (transport.guest && !m.guest) {
      toast('The host selects the party video.')
      return
    }
    const ticket = ++opening.current
    if (!m.guest) close()
    if (desktop && m.path && !m.src) {
      const [entry] = await nativeFiles([m.path]).catch(() => [])
      if (ticket !== opening.current) return
      if (!entry || entry.id !== m.id) {
        toast('File moved or changed. Select it again.')
        return
      }
      m = { ...m, src: entry.src }
    }
    if (desktop && m.url) {
      const extract = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|twitch\.tv|dailymotion\.com)$/i.test(
        new URL(m.url).hostname,
      )
      try {
        if (extract) toast('Resolving public stream…')
        const result = await link(m.url, extract)
        if (ticket !== opening.current) return
        m = { ...m, ...result, title: result.title || m.title }
      } catch (e) {
        toast(String(e))
        return
      }
    }
    if (!desktop && m.url) m = { ...m, src: m.url }
    if (!available(m)) {
      toast('Select ' + m.title + ' to reconnect this file.')
      file()
      return
    }
    const next = { ...m, pos: restart || m.pos >= m.duration ? 0 : m.pos, last: Date.now() }
    newSession((n) => n + 1)
    play(next)
    select(0)
    if (!privateMode) updateMedia(next)
  }
  function openFiles(fs: File[]) {
    const added = fs
      .filter(mediaFile)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map((f) => {
        const m = localFile(f),
          old = byId.get(m.id)
        return { ...old, ...m, pos: old?.pos || 0, duration: old?.duration || 0 }
      })
    addMedia(added)
  }
  function addMedia(added: Media[]) {
    if (!added.length) return toast('Choose a video or audio file.')
    added = added.map((m) => ({
      ...m,
      pos: byId.get(m.id)?.pos || 0,
      duration: byId.get(m.id)?.duration || 0,
    }))
    const incoming = new Map(added.map((x) => [x.id, x]))
    const unique = Array.from(incoming.values())
    if (!privateMode) {
      setHistory((h) => h.map((x) => incoming.get(x.id) || x))
      updateEntries(unique)
    }
    if (playlist && !privateMode && !active && unique.length && !context) {
      setQueue((q) => [...q, ...unique.filter((x) => !q.some((m) => m.id === x.id))])
      toast('Added to playlist')
    } else {
      const replace = privateMode ? setTemporary : playQueue
      replace(unique)
      const first = unique[0]
      void start(first)
      const ticket = opening.current
      if (
        desktop &&
        first.path &&
        unique.length === 1 &&
        prefs['Find playlist automatically'] &&
        !party
      ) {
        discover(first.id)
          .then((batch) => {
            if (ticket !== opening.current || !batch.some((m) => m.id === first.id)) return
            const distinct = Array.from(new Map(batch.map((m) => [m.id, m])).values())
            if (distinct.length < 2) return
            replace(distinct.map((m) => (m.id === first.id ? first : m)))
            toast(
              'Found ' +
                distinct.length +
                ' tracks · Playing ' +
                (distinct.findIndex((m) => m.id === first.id) + 1),
            )
          })
          .catch(() => {
            if (ticket === opening.current) toast('Could not read the folder. Playing this file only.')
          })
      }
    }
  }
  function stream(value: string) {
    try {
      const u = new URL(value.trim())
      if (!['http:', 'https:'].includes(u.protocol)) throw Error()
      const old = history.find((m) => m.url === u.href)
      const entry = old || {
        id: u.href,
        title: u.pathname.split('/').pop() || u.hostname,
        url: u.href,
        detail: u.hostname,
        duration: 0,
        pos: 0,
      }
      if (playlist && !active && !privateMode) {
        addMedia([entry])
        close()
      } else start(entry)
    } catch {
      show('Open URL')
      setUrl(value)
    }
  }
  const incoming = useRef(addMedia)
  incoming.current = addMedia
  useEffect(() => watchFiles((batch) => incoming.current(batch), toast), [])
  const choose = (folder: boolean) =>
    pickMedia(folder)
      .then((batch) => {
        if (batch.length) incoming.current(batch)
      })
      .catch((e) => toast(String(e)))
  const file = () => (desktop ? choose(false) : files.current?.click()),
    dir = () => (desktop ? choose(true) : folder.current?.click())
  const navigate = (name: string) => {
    opening.current++
    close()
    if (active) {
      play(undefined)
      if (win) win.setFullscreen(false)
      else if (document.fullscreenElement) document.exitFullscreen()
    }
    go(name)
    search('')
  }
  const commands: [string, LucideIcon, () => void, string?][] = [
    ['Open file', FilePlay, file, 'Ctrl O'],
    ['Open folder', FolderOpen, dir, 'Ctrl Shift O'],
    ['Open URL', Link2, () => show('Open URL'), 'Ctrl U'],
    ['Library', LayoutGrid, () => navigate('Library')],
    ['History', History, () => navigate('History'), 'Ctrl H'],
    ['Playlist', ListVideo, () => navigate('Playlist'), 'Ctrl L'],
    ['Watch party', Users, () => show('Watch party'), 'Ctrl J'],
    ['Settings', Settings, () => show('Settings'), 'Ctrl ,'],
    ['Incognito', EyeOff, () => setPrefs({ ...prefs, Incognito: !privateMode })],
    ['Media tools', Clapperboard, () => show('Media tools')],
    ...history.map<[string, LucideIcon, () => void]>((m) => [m.title, MonitorPlay, () => start(m)]),
  ]
  for (const c of commands.slice(0, 10))
    if (Object.hasOwn(bindings, c[0])) c[3] = prefs.Keys[c[0] as Action]
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (docked && (e.key === 'Escape' || (e.ctrlKey && e.key.toLowerCase() === 'j'))) {
        e.preventDefault()
        close()
        return
      }
      if (modal || context || e.defaultPrevented) return
      const k = e.key.toLowerCase()
      if (k === 'escape' && query) {
        search('')
        return
      }
      if ((e.target as HTMLElement).matches('input,textarea,select,[contenteditable]')) return
      const action = actionFor(e, prefs.Keys)
      const cmd = commands.slice(0, 10).find((c) => c[0] === action)
      if (cmd) {
        e.preventDefault()
        cmd[2]()
      }
      if (action === 'Commands' || ((e.ctrlKey || e.metaKey) && k === 'p' && e.shiftKey)) {
        e.preventDefault()
        show('Commands')
      }
    }
    function paste(e: ClipboardEvent) {
      if (modal || (e.target as HTMLElement).matches('input,textarea')) return
      const t = e.clipboardData?.getData('text') || ''
      if (/^https?:\/\//.test(t)) stream(t)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('paste', paste)
    }
  })
  function nav(label: string, I: LucideIcon, action: () => void, hint?: string) {
    return (
      <button
        key={label}
        aria-current={page === label ? 'page' : undefined}
        aria-label={label}
        data-tip={label + (hint ? '  ·  ' + hint : '')}
        onClick={action}
      >
        <I size={19} />
        <span>{label}</span>
        {label === 'Playlist' && <b>{items.length}</b>}
        {label === 'Commands' && <kbd>{prefs.Keys.Commands}</kbd>}
        {label === 'Watch party' && party && <i className="dot" />}
      </button>
    )
  }
  function move(id: string, to: number) {
    const q = items.slice(),
      from = q.findIndex((x) => x.id === id)
    if (from < 0) return
    q.splice(to, 0, ...q.splice(from, 1))
    setQueue(q)
  }
  function changeQueue(m: Media) {
    const has = items.some((x) => x.id === m.id)
    setQueue(has ? items.filter((x) => x.id !== m.id) : [...items, m])
    toast(has ? 'Removed from playlist' : 'Added to playlist')
    close()
  }
  const has = context && items.some((x) => x.id === context.id)
  const incog = () => commands[8][2]()
  return (
    <div
      className={
        'app ' +
        (collapsed ? 'collapsed ' : '') +
        (prefs['Reduce motion'] ? 'still ' : '') +
        (prefs['High contrast'] ? 'contrast ' : '') +
        (prefs['Opaque overlays'] ? 'opaque ' : '') +
        (prefs.Theme === 'OLED' ? 'oled ' : '')
      }
      style={{ '--accent': prefs.Accent } as React.CSSProperties}
      onDragOver={(e) => {
        e.preventDefault()
        if (!dragId.current) drag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) drag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        drag(false)
        if (dragId.current) return
        if (e.dataTransfer.files.length) openFiles([...e.dataTransfer.files])
        else stream(e.dataTransfer.getData('text'))
      }}
    >
      <input
        hidden
        type="file"
        multiple
        accept="video/*,audio/*,.mkv,.avi"
        ref={files}
        onChange={(e) => {
          openFiles([...e.target.files!])
          e.target.value = ''
        }}
      />
      <input
        hidden
        type="file"
        multiple
        {...{ webkitdirectory: '' }}
        ref={folder}
        onChange={(e) => {
          openFiles([...e.target.files!])
          e.target.value = ''
        }}
      />
      {!active ? (
        <>
          <aside>
            <div className="brand">
              <Logo />
              <Icon
                label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                icon={PanelLeft}
                size={17}
                onClick={() => collapse(!collapsed)}
              />
            </div>
            <nav aria-label="Library navigation">{commands.slice(3, 7).map((c) => nav(...c))}</nav>
            <nav aria-label="Open media">
              <h3>Open</h3>
              {commands.slice(0, 3).map((c) => nav(...c))}
            </nav>
            <nav className="bottom" aria-label="Tools">
              {nav(...commands[9])}
              {nav('Commands', Command, () => show('Commands'), prefs.Keys.Commands)}
              {nav(...commands[7])}
            </nav>
          </aside>
          <main ref={main} key={page}>
            <header>
              <h1>{page}</h1>
              <label className="search">
                <Search size={17} />
                <input
                  type="search"
                  placeholder={'Search ' + page.toLowerCase()}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  aria-label={'Search ' + page}
                />
              </label>
              <Icon
                label={privateMode ? 'Exit incognito' : 'Incognito mode'}
                icon={EyeOff}
                className={privateMode ? 'selected' : ''}
                onClick={incog}
              />
            </header>
            {privateMode && (
              <div className="privacy">
                Incognito is on. New plays stay out of history.<button onClick={incog}>Turn off</button>
              </div>
            )}
            {home && (
              <section className="hero">
                <div key={hero?.id} className="scene">
                  <Art m={hero || demo[0]} live />
                  <div className="heroText">
                    <div className="eyebrow">
                      <Bars />
                      {hero ? 'Continue watching' : 'Xen player'}
                    </div>
                    <h2>{hero?.title || 'Open a video'}</h2>
                    <div className="description">
                      {hero?.detail || 'Drop media here or choose a source.'}
                    </div>
                    {hero && (
                      <div className="watchProgress">
                        <Progress v={hero.pos / hero.duration} />
                        <span>
                          {clock(hero.pos)} <em>/ {clock(hero.duration)}</em>
                        </span>
                        <b>·</b>
                        {remaining(hero)}
                      </div>
                    )}
                    <div className="actions">
                      <button className="primary" onClick={() => (hero ? start(hero) : file())}>
                        <PlayIcon />
                        {hero ? 'Resume' : 'Open file'}
                      </button>
                      {hero ? (
                        <>
                          <Icon label="Start over" icon={RotateCcw} onClick={() => start(hero, true)} />
                          <Icon label="More options" icon={Ellipsis} onClick={() => menu(hero)} />
                        </>
                      ) : (
                        <>
                          <button onClick={dir}>Open folder</button>
                          <button onClick={() => show('Open URL')}>Open URL</button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {slides.length > 1 && (
                  <div className="carousel">
                    <div>
                      {slides.map((m, i) => (
                        <button
                          key={m.id}
                          aria-label={'Show ' + m.title}
                          aria-pressed={hero === m}
                          onClick={() => select(i)}
                        >
                          <i />
                        </button>
                      ))}
                    </div>
                    <Icon
                      icon={ChevronLeft}
                      label="Previous feature"
                      onClick={() => select((slides.indexOf(hero) + slides.length - 1) % slides.length)}
                    />
                    <Icon
                      icon={ChevronRight}
                      label="Next feature"
                      onClick={() => select((slides.indexOf(hero) + 1) % slides.length)}
                    />
                  </div>
                )}
              </section>
            )}
            {(shown.length > 0 || !home) && (
              <>
                <div className="sectionTitle">
                  <h2>
                    {home
                      ? 'Recently played'
                      : query
                        ? 'Results'
                        : playlist
                          ? items.length === 1
                            ? '1 track'
                            : items.length + ' tracks'
                          : 'Watch history'}
                  </h2>
                  {home ? (
                    <button className="link" onClick={() => go('History')}>
                      View all <ChevronRight size={16} />
                    </button>
                  ) : playlist ? (
                    <>
                      <Icon
                        icon={Shuffle}
                        label="Shuffle playlist"
                        onClick={() => {
                          const shuffled = [...items]
                          for (let i = shuffled.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1))
                            ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
                          }
                          setQueue(shuffled)
                        }}
                      />
                      <Icon
                        icon={Download}
                        label="Export playlist"
                        onClick={() => exportJSON(queue.map(persistable), 'playlist')}
                      />
                      <button className="primary" onClick={file}>
                        <Plus size={17} /> Add files
                      </button>
                    </>
                  ) : (
                    <>
                      <Select
                        label="Filter history"
                        options={['Last played', 'Title', 'In progress']}
                        value={sort}
                        change={setSort}
                      />
                      <Icon
                        label={list ? 'Grid view' : 'List view'}
                        icon={list ? LayoutGrid : List}
                        onClick={() => setList(!list)}
                      />
                      <Icon
                        label="Manage history"
                        icon={Ellipsis}
                        onClick={() => show('Manage history')}
                      />
                    </>
                  )}
                </div>
                {playlist && (
                  <PlaylistBar
                    store={store}
                    play={() => start(items[0], true)}
                    clear={() => search('')}
                    auto={prefs['Auto-play next']}
                    toggle={(on) => setPrefs({ ...prefs, 'Auto-play next': on })}
                  />
                )}
                <div className={playlist || (!home && list) ? 'listing' : 'grid'}>
                  {shown.map((m, i) => (
                    <article
                      key={m.id}
                      style={{ animationDelay: Math.min(8, i) * 40 + 'ms' }}
                      draggable={playlist}
                      onDragStart={() => (dragId.current = m.id)}
                      onDragEnd={() => (dragId.current = '')}
                      onDrop={() => move(dragId.current, items.indexOf(m))}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        menu(m)
                      }}
                    >
                      {playlist && <GripVertical className="handle" size={18} />}
                      <button
                        className="card"
                        onClick={() => start(m)}
                        aria-label={(available(m) ? 'Play ' : 'Locate ') + m.title}
                      >
                        <span className="frame">
                          <Art m={m} />
                          <span className="playBadge">
                            {available(m) ? <PlayIcon /> : <FileQuestion />}
                          </span>
                          {m.duration > 0 && (
                            <>
                              <time>{clock(m.duration)}</time>
                              <Progress v={m.pos / m.duration} />
                            </>
                          )}
                        </span>
                        <span className="caption">
                          <strong>{m.title}</strong>
                          <small>{available(m) ? m.detail : 'Unavailable · Locate file'}</small>
                        </span>
                      </button>
                      {playlist && (
                        <>
                          <Icon
                            label="Move up"
                            icon={ArrowUp}
                            disabled={!i}
                            onClick={() => move(m.id, items.indexOf(m) - 1)}
                          />
                          <Icon
                            label="Move down"
                            icon={ArrowDown}
                            disabled={i === shown.length - 1}
                            onClick={() => move(m.id, items.indexOf(m) + 1)}
                          />
                        </>
                      )}
                      <Icon label={'Options for ' + m.title} icon={Ellipsis} onClick={() => menu(m)} />
                    </article>
                  ))}
                </div>
                {!shown.length && (
                  <div className="empty">
                    <Clapperboard size={40} />
                    <h2>
                      {query
                        ? 'No matching titles'
                        : playlist
                          ? 'Your playlist is empty'
                          : 'No watch history'}
                    </h2>
                    <button className="soft" onClick={query ? () => search('') : file}>
                      {query ? 'Clear search' : 'Open file'}
                    </button>
                  </div>
                )}
              </>
            )}
          </main>
        </>
      ) : (
        <Player
          key={session}
          media={active}
          queue={
            party
              ? shared.some((x) => x.id === active.id)
                ? shared
                : [active, ...shared]
              : privateMode && temporary.some((x) => x.id === active.id)
                ? temporary
                : items.some((x) => x.id === active.id)
                  ? items
                  : [active]
          }
          prefs={prefs}
          setPrefs={setPrefs}
          start={start}
          saveProgress={updateMedia}
          back={() => {
            opening.current++
            setTemporary([])
            play(undefined)
            if (win) win.setFullscreen(false)
            else if (document.fullscreenElement) document.exitFullscreen()
          }}
          mediaTools={() => show('Media tools')}
          settings={() => show('Settings')}
          party={() => show(docked ? '' : 'Watch party')}
          docked={docked}
          closeChat={close}
          partySeek={partySeek}
          inParty={party}
          blocked={!!modal}
          toast={toast}
        />
      )}
      {context && (
        <Modal title={context.title} close={close}>
          <div className="summary">
            <Art m={context} />
            <div>
              {context.detail}
              <small>
                {clock(context.pos)} / {clock(context.duration)} · {remaining(context)}
              </small>
              <small>{context.art != null ? 'Motion preview' : context.file || context.url}</small>
            </div>
          </div>
          <Item
            text={available(context) ? 'Play from beginning' : 'Locate file'}
            icon={RotateCcw}
            action={() => start(context, true)}
          />
          <Item
            text={has ? 'Remove from playlist' : 'Add to playlist'}
            icon={ListVideo}
            action={() => changeQueue(context)}
          />
          {history.includes(context) && (
            <Item
              text={context.pos === context.duration ? 'Mark unwatched' : 'Mark watched'}
              icon={Check}
              action={() => {
                setHistory(
                  history.map((m) =>
                    m === context ? { ...context, pos: m.pos === m.duration ? 0 : m.duration } : m,
                  ),
                )
                close()
              }}
            />
          )}
          {history.includes(context) && (
            <Item
              text="Remove from history"
              icon={Trash2}
              action={() => {
                setHistory(history.filter((m) => m !== context))
                close()
              }}
            />
          )}
        </Modal>
      )}
      {modal === 'Manage history' && (
        <Modal title={modal} close={close}>
          <Item
            text="Export history"
            icon={Download}
            action={() => {
              exportJSON(history.map(persistable), 'history')
              close()
            }}
          />
          <Item text="Clear history…" icon={Trash2} action={() => show('Clear history?')} />
          <Item
            text="Restore sample scenes"
            icon={Clapperboard}
            action={() => {
              setHistory([...history.filter((m) => m.art == null), ...demo])
              close()
            }}
          />
        </Modal>
      )}
      {modal === 'Clear history?' && (
        <Modal title={modal} close={close}>
          <p>
            This removes all playback positions from history. Files and playlists stay on your device.
          </p>
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                setHistory([])
                close()
              }}
            >
              Clear history
            </button>
            <button className="soft" onClick={close}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
      {modal === 'Open URL' && (
        <Modal title={modal} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              stream(url)
            }}
          >
            <p>
              {desktop
                ? 'Paste a media link, HLS playlist or supported public video page.'
                : 'Paste a direct HTTP or HTTPS media link supported by your browser.'}
            </p>
            <input
              data-first
              type="url"
              pattern="https?://.+"
              required
              aria-label="Media URL"
              placeholder="https://example.com/video.mp4"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button className="primary">
              Open stream <ArrowRight size={18} />
            </button>
          </form>
        </Modal>
      )}
      {modal === 'Settings' && <Preferences prefs={prefs} set={setPrefs} close={close} />}
      {(modal === 'Watch party' || party) && (
        <Party
          docked={docked}
          seek={(n) => partySeek.current(n)}
          visible={modal === 'Watch party'}
          live={party}
          setLive={(v) => {
            if (!v && active?.guest) {
              play(undefined)
              win?.setFullscreen(false)
            }
            setShared(v ? items : [])
            setParty(v)
          }}
          close={close}
          queue={shared}
          edit={setShared}
          recent={history}
          stopGuest={() => {
            if (active?.guest) play(undefined)
          }}
          active={active}
          start={start}
        />
      )}
      {modal === 'Media tools' && <MediaTools source={active} close={close} />}
      {modal === 'Commands' && <Palette commands={commands} close={close} />}
      {drop && (
        <div className="drop">
          <FolderOpen size={50} />
          Drop to open
        </div>
      )}
      {desktop && <Updates idle={!active && !modal && !context} enabled={prefs['Check for updates']} />}
      <Tips />
      <div role="status" className={'toast ' + (notice ? 'show' : '')}>
        {notice}
      </div>
    </div>
  )
}
function Palette({
  commands,
  close,
}: {
  commands: [string, LucideIcon, () => void, string?][]
  close: () => void
}) {
  const [q, set] = useState('')
  const results = commands.filter(([s]) => s.toLowerCase().includes(q.toLowerCase()))
  function run(action: () => void) {
    close()
    action()
  }
  return (
    <Modal title="Commands" close={close}>
      <input
        data-first
        placeholder="Find a command or title…"
        aria-label="Find a command or title"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results.length) run(results[0][2])
        }}
      />
      <div className="scroll">
        {results.map(([text, I, action, hint], i) => (
          <Item key={i} text={text} icon={I} action={() => run(action)} hint={hint} />
        ))}
        {!results.length && <p>No matches</p>}
      </div>
    </Modal>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
