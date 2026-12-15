import { useState, useEffect, useRef } from 'react'
import { RotateCcw, X, Upload, Download } from 'lucide-react'
import { Icon } from './ui'
import { exportJSON } from './data'

export const bindings = {
  'Mark audio': 'Shift+H',
  'Mark subtitle': 'Shift+J',
  'Sync subtitles': 'Shift+K',
  'Open sync': 'Y',
  'Subtitles earlier': 'G',
  'Subtitles later': 'H',
  'Reset timing': 'Shift+R',
  'Previous subtitle': '[',
  'Next subtitle': ']',
  Captions: 'C',
  'Play or pause': 'Space',
  Fullscreen: 'Enter',
  Stop: 'S',
  Back: 'ArrowLeft',
  Forward: 'ArrowRight',
  'Previous item': 'P',
  'Next item': 'N',
  'Previous frame': ',',
  'Next frame': '.',
  'Go to time': 'T',
  'A–B loop': 'B',
  Slower: '-',
  Faster: '=',
  'Normal speed': 'Shift+=',
  'Volume up': 'ArrowUp',
  'Volume down': 'ArrowDown',
  Mute: 'M',
  'Audio effects': 'A',
  'Audio earlier': 'J',
  'Audio later': 'K',
  Picture: 'D',
  Enhance: 'E',
  'Compare original': 'V',
  Performance: 'F',
  'Video info': 'I',
  'Player queue': 'L',
  'Add bookmark': 'Ctrl+B',
  Bookmarks: 'Shift+B',
  'Save frame': 'Ctrl+Alt+S',
  'Record clip': 'Shift+C',
  'Open file': 'Ctrl+O',
  'Open folder': 'Ctrl+Shift+O',
  'Open URL': 'Ctrl+U',
  History: 'Ctrl+H',
  Playlist: 'Ctrl+L',
  'Watch party': 'Ctrl+J',
  Settings: 'Ctrl+,',
  Commands: 'Ctrl+K',
  'Media tools': 'Ctrl+Shift+M',
}
export type Action = keyof typeof bindings
const actions = Object.keys(bindings) as Action[]
export function chord(e: KeyboardEvent) {
  if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'Tab', 'Escape'].includes(e.key) || e.isComposing)
    return ''
  const punctuation: Record<string, string> = {
    BracketLeft: '[',
    BracketRight: ']',
    Period: '.',
    Comma: ',',
    Minus: '-',
    Equal: '=',
    Slash: '/',
    Semicolon: ';',
    Backslash: '\\',
    Backquote: '`',
    Quote: "'",
  }
  const key =
    punctuation[e.code] ??
    (e.key === ' '
      ? 'Space'
      : e.code.startsWith('Digit')
        ? e.code.slice(5)
        : e.key.length === 1
          ? e.key.toUpperCase()
          : e.key)
  return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', key]
    .filter(Boolean)
    .join('+')
}
export function actionFor(e: KeyboardEvent, keys: typeof bindings) {
  const key = chord(e)
  if (!key) return undefined
  return actions.find((a) => keys[a] === key)
}
export function KeyEditor({
  keys,
  change,
}: {
  keys: typeof bindings
  change: (k: typeof bindings) => void
}) {
  const [listen, record] = useState<Action>(),
    [q, filter] = useState(''),
    [notice, say] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  function assign(action: Action, key: string) {
    const used = key && actions.find((a) => a !== action && keys[a] === key)
    if (used) {
      say(key + ' is assigned to ' + used + '. Clear that binding first.')
      record(undefined)
      return
    }
    if (/^\d$/.test(key) || key === 'Ctrl+Shift+P') {
      say('Reserved for percentage jumps or the command palette.')
      record(undefined)
      return
    }
    change({ ...keys, [action]: key })
    record(undefined)
    say(key ? action + ' · ' + key : action + ' cleared')
  }
  useEffect(() => {
    if (!listen) return
    function key(e: KeyboardEvent) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape' || e.key === 'Tab') {
        record(undefined)
        return
      }
      const k = chord(e)
      if (k && !e.repeat) assign(listen!, k)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  const list = actions.filter((a) => (a + ' ' + keys[a]).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="keyEditor">
      <div className="row">
        <h2>Keyboard shortcuts</h2>
        <Icon
          icon={Upload}
          label="Import shortcuts"
          title="Import shortcuts"
          onClick={() => picker.current?.click()}
        />
        <Icon
          icon={Download}
          label="Export shortcuts"
          title="Export shortcuts"
          onClick={() => exportJSON(keys, 'xen-keys')}
        />
        <input
          type="file"
          hidden
          ref={picker}
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              const data = JSON.parse(await file.text())
              const values = actions.map((a) => data[a])
              const mapped = values.filter(Boolean)
              if (
                values.some(
                  (v) =>
                    typeof v !== 'string' || v.length > 50 || /^\d$/.test(v) || v === 'Ctrl+Shift+P',
                ) ||
                new Set(mapped).size !== mapped.length
              )
                throw Error()
              change(Object.fromEntries(actions.map((a) => [a, data[a]])) as typeof bindings)
              say('Imported shortcuts.')
            } catch {
              say('Choose an exported Xen keymap without conflicts.')
            }
          }}
        />
      </div>
      <p>Select a shortcut and press the new keys. Esc cancels.</p>
      <input
        type="search"
        aria-label="Search shortcuts"
        placeholder="Search actions or keys"
        value={q}
        onChange={(e) => filter(e.target.value)}
      />
      <small role="status">{listen ? 'Listening for ' + listen + '…' : notice}</small>
      {list.map((a) => (
        <div className="row" key={a}>
          <span>{a}</span>
          <button
            aria-label={'Rebind ' + a}
            className={listen === a ? 'selected binding' : 'binding'}
            onClick={() => record(a)}
          >
            {listen === a ? 'Press keys…' : keys[a] || 'Unbound'}
          </button>
          <Icon icon={X} label={'Clear ' + a} title="Clear" size={14} onClick={() => assign(a, '')} />
          <Icon
            icon={RotateCcw}
            label={'Reset ' + a}
            title="Reset"
            size={14}
            disabled={keys[a] === bindings[a]}
            onClick={() => assign(a, bindings[a])}
          />
        </div>
      ))}
      {!list.length && <p>No matching shortcuts.</p>}
      <button
        className="soft"
        onClick={() => {
          change(bindings)
          say('Shortcuts reset.')
          record(undefined)
        }}
      >
        Reset all shortcuts
      </button>
    </div>
  )
}
