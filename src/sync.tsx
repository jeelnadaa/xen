import { useState } from 'react'
import { AudioLines, Check, Download, RotateCcw } from 'lucide-react'
import { clock, download, parseCues } from './data'
import { Item, Toggle } from './ui'

type Cue = ReturnType<typeof parseCues>[number]
export type Timing = { scale: number; shift: number }
export const plain = { scale: 1, shift: 0 }
function timestamp(time: number) {
  const ms = Math.max(0, Math.round(time * 1000))
  return (
    [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':') +
    ',' +
    String(ms % 1000).padStart(3, '0')
  )
}
function exportSrt(cues: Cue[], { scale, shift }: Timing) {
  const lines = cues
    .map(({ start, end, text }, i) =>
      [i + 1, timestamp(start * scale + shift) + ' --> ' + timestamp(end * scale + shift), text].join(
        '\n',
      ),
    )
    .join('\n\n')
  const url = URL.createObjectURL(new Blob([lines], { type: 'text/plain;charset=utf-8' }))
  download(url, 'captions.synced.srt')
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
type Pair = { audio?: number; subtitle?: number }
const ms = (n: number) => Math.round(n * 1000)
export function useSync(cues: Cue[], now: () => number, toast: (text: string) => void) {
  const [pairs, update] = useState<Pair[]>([{}]),
    [selected, pick] = useState<Cue>(),
    [preview, show] = useState(false)
  const [timing, set] = useState(plain),
    [undo, previous] = useState<Timing>(),
    [redo, future] = useState<Timing>()
  const [delay, offset] = useState(0)
  const [a, b] = pairs
  const complete = (p: Pair) => p.audio != null && p.subtitle != null
  const ready = pairs.every(complete)
  const scale = ready && b ? (b.audio! - a.audio!) / (b.subtitle! - a.subtitle!) : 1
  const shift = ready ? a.audio! - a.subtitle! * scale : 0
  const valid = ready && scale > 0 && Number.isFinite(scale)
  const active = preview && valid ? { scale, shift } : timing
  const effective = { scale: active.scale, shift: active.shift + delay / 1000 }
  function clearMarks() {
    show(false)
    update([{}])
    pick(undefined)
  }
  function reset() {
    clearMarks()
    set(plain)
    offset(0)
    previous(undefined)
    future(undefined)
  }
  function mark(which: keyof Pair) {
    if (!cues.length) return toast('Load subtitles first.')
    const value =
      which === 'audio' ? now() : selected ? selected.start : (now() - active.shift) / active.scale
    if (value < 0) return toast('Choose a subtitle line first.')
    show(false)
    update(pairs.map((p, i) => (i === pairs.length - 1 ? { ...p, [which]: value } : p)))
    toast((which === 'audio' ? 'Audio' : 'Subtitle') + ' marked · ' + timestamp(value))
  }
  function apply() {
    if (!valid)
      return toast(
        ready ? 'Mark both pairs in chronological order.' : 'Mark both audio and subtitle first.',
      )
    previous(timing)
    future(undefined)
    set({ scale, shift })
    clearMarks()
    toast('Synced · ' + ms(shift) + ' ms' + (scale !== 1 ? ' · ' + scale.toFixed(4) + '×' : ''))
  }
  function adjust(n: number) {
    const next = Math.max(-3600000, Math.min(3600000, Math.round(n)))
    offset(next)
    toast('Subtitle delay · ' + next + ' ms')
  }
  return {
    pairs,
    selected,
    pick,
    mark,
    preview,
    show,
    ready,
    valid,
    scale,
    shift,
    apply,
    reset,
    delay,
    adjust,
    effective,
    clearMarks,
    second: () => {
      show(false)
      update([a, {}])
      pick(undefined)
    },
    undo: undo
      ? () => {
          future(timing)
          set(undo)
          previous(undefined)
          clearMarks()
        }
      : undefined,
    redo: redo
      ? () => {
          previous(timing)
          set(redo)
          future(undefined)
          clearMarks()
        }
      : undefined,
  }
}
type State = ReturnType<typeof useSync>
export function Delay({ state: s, step }: { state: State; step: number }) {
  const [draft, edit] = useState<string>()
  return (
    <div className="manual">
      <div className="row">
        <span>
          Delay <small>Positive shows later</small>
        </span>
        <button className="icon" aria-label="Subtitles earlier" onClick={() => s.adjust(s.delay - step)}>
          −
        </button>
        <input
          type="number"
          aria-label="Subtitle delay in milliseconds"
          step={step}
          min={-3600000}
          max={3600000}
          value={draft ?? s.delay}
          onChange={(e) => {
            edit(e.target.value)
            if (Number.isFinite(e.target.valueAsNumber)) s.adjust(e.target.valueAsNumber)
          }}
          onBlur={() => edit(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        ms
        <button aria-label="Subtitles later" className="icon" onClick={() => s.adjust(s.delay + step)}>
          +
        </button>
      </div>
    </div>
  )
}
export function Sync({
  cues,
  state: s,
  seek,
  keys,
  step,
}: {
  cues: Cue[]
  state: State
  seek: (n: number) => void
  keys: Record<string, string>
  step: number
}) {
  const [q, filter] = useState('')
  const index = s.pairs.length === 2 ? 'B' : 'A'
  return (
    <div className="sync">
      <p>
        Mark the voice when you hear it. Mark the subtitle when it appears, or select its line below
        first.
      </p>
      <input
        type="search"
        placeholder="Find a subtitle line"
        aria-label="Find a subtitle line"
        value={q}
        onChange={(e) => filter(e.target.value)}
      />
      <div className="scroll">
        {cues
          .filter((c) => c.text.toLowerCase().includes(q.toLowerCase()))
          .map((c, i) => (
            <button
              className={'item ' + (s.selected === c ? 'selected' : '')}
              key={i}
              onClick={() => s.pick(s.selected === c ? undefined : c)}
              onDoubleClick={() => seek(c.start * s.effective.scale + s.effective.shift)}
            >
              <small>{clock(c.start)}</small>
              <span>{c.text}</span>
            </button>
          ))}
      </div>
      {s.pairs.map((p, i) => (
        <div className="marks" key={i}>
          <b>{i ? 'B' : 'A'}</b>
          <span>
            Audio<small>{p.audio == null ? '—' : timestamp(p.audio)}</small>
          </span>
          <span>
            Subtitle<small>{p.subtitle == null ? '—' : timestamp(p.subtitle)}</small>
          </span>
        </div>
      ))}
      <Item
        icon={AudioLines}
        text={'Mark audio ' + index}
        hint={keys['Mark audio']}
        action={() => s.mark('audio')}
      />
      <Item
        text={'Mark subtitle ' + index}
        hint={keys['Mark subtitle']}
        action={() => s.mark('subtitle')}
      />
      {s.ready && !s.valid && <p>Choose different lines in chronological order.</p>}
      {s.valid && (
        <>
          <div className="row setting">
            <span>
              Preview timing
              <small>
                {ms(s.shift)} ms · {s.scale.toFixed(4)}×
              </small>
            </span>
            <Toggle label="Preview timing" on={s.preview} change={s.show} />
          </div>
          {Math.abs(s.scale - 1) > 0.1 && <p>Large drift. Check both pairs before applying.</p>}
          {index === 'A' && <Item text="Add second pair" hint="Correct drift" action={s.second} />}
        </>
      )}
      <button className="primary" onClick={s.apply} disabled={!s.valid}>
        <Check size={16} />
        Sync subtitles {keys['Sync subtitles']}
      </button>
      <div className="row">
        <button className="link" disabled={!s.undo} onClick={s.undo}>
          Undo
        </button>
        <button className="link" disabled={!s.redo} onClick={s.redo}>
          Redo
        </button>
        <button className="link" onClick={s.clearMarks}>
          Clear marks
        </button>
      </div>
      <Delay state={s} step={step} />
      <Item icon={Download} text="Save synced SRT" action={() => exportSrt(cues, s.effective)} />
      <Item icon={RotateCcw} action={s.reset} text="Reset timing" />
    </div>
  )
}
