import { useRef, useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { X, Film, Play, Music2, Check, ChevronDown, type LucideIcon } from 'lucide-react'
import { artStyle, type Media } from './data'

export function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 38 34" width="37" aria-hidden="true">
        <defs>
          <linearGradient id="orange" x2="1" y2="1">
            <stop stopColor="#ffb060" />
            <stop offset=".55" stopColor="#ff782f" />
            <stop offset="1" stopColor="#fe4713" />
          </linearGradient>
        </defs>
        <path
          fill="url(#orange)"
          d="M1 2h9q4 0 6.5 4L36 32h-9q-4 0-6.5-4ZM1 32l11-15 6 8-2 3q-2 4-7 4ZM19 9l2-3q3-4 7-4h9L25 17Z"
        />
      </svg>
      <span>Xen</span>
    </div>
  )
}

export function Icon({
  icon: I,
  label,
  size = 19,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; size?: number }) {
  return (
    <button type="button" className={'icon ' + className} aria-label={label} data-tip={label} {...rest}>
      <I size={size} />
    </button>
  )
}
export function Tips() {
  const [tip, set] = useState<{ text: string; x: number; y: number; side: boolean } | null>(null)
  useEffect(() => {
    let timer = 0,
      current: Element | null = null
    function clear() {
      clearTimeout(timer)
      current = null
      set(null)
    }
    function enter(e: Event) {
      const el = (e.target as Element).closest<HTMLElement>('[data-tip]')
      if (el === current) return
      clear()
      if (
        !el ||
        !el.dataset.tip ||
        el.closest('dialog') ||
        (e.type === 'focusin' && !el.matches(':focus-visible'))
      )
        return
      current = el
      timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect(),
          side = !!el.closest('aside') && r.width < 80
        set({
          text: el.dataset.tip!,
          x: side ? r.right + 10 : r.x + r.width / 2,
          y: side ? r.y + r.height / 2 : r.top < 52 ? r.bottom + 22 : r.top - 23,
          side,
        })
      }, 400)
    }
    const entries = ['pointerover', 'focusin'],
      exits = ['pointerdown', 'keydown', 'focusout', 'scroll', 'blur']
    entries.forEach((k) => window.addEventListener(k, enter))
    exits.forEach((k) => window.addEventListener(k, clear, true))
    return () => {
      clearTimeout(timer)
      entries.forEach((k) => window.removeEventListener(k, enter))
      exits.forEach((k) => window.removeEventListener(k, clear, true))
    }
  }, [])
  return tip ? (
    <div
      className={'tooltip ' + (tip.side ? 'side' : '')}
      style={{ left: tip.x, top: tip.y }}
      ref={(el) => {
        if (el) {
          const r = el.getBoundingClientRect()
          el.style.left = tip.x + Math.max(0, 8 - r.left) - Math.max(0, r.right + 8 - innerWidth) + 'px'
        }
      }}
    >
      {tip.text}
    </div>
  ) : null
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('[data-first]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      className={wide ? 'wide' : ''}
    >
      <div className="modal">
        <div className="row">
          <h2>{title}</h2>
          <Icon icon={X} label="Close" onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Toggle({
  on,
  change,
  label,
}: {
  on: boolean
  change: (v: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      role="switch"
      aria-checked={on}
      onClick={() => change(!on)}
      className="toggle"
    >
      <i />
    </button>
  )
}
export function Select({
  value,
  options,
  change,
  label,
}: {
  value: string
  options: string[]
  change: (v: string) => void
  label: string
}) {
  return (
    <span className="select">
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <ChevronDown size={15} />
    </span>
  )
}
export function Choice({
  options,
  value,
  change,
}: {
  options: string[]
  value: string
  change: (v: string) => void
}) {
  return (
    <div className="choice">
      {options.map((o) => (
        <button key={o} aria-pressed={value === o} onClick={() => change(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}
export function Bars() {
  return (
    <span className="bars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} />
      ))}
    </span>
  )
}
export function Art({ m, live = false }: { m: Media; live?: boolean }) {
  const F = m.audio ? Music2 : Film
  const sheet = !!m.art && live && !m.poster
  return (
    <span
      className={'art ' + (live ? 'live ' : '') + (m.art === 0 ? 'sunset' : '')}
      style={sheet ? undefined : artStyle(m)}
    >
      {sheet && <span className="filmArt" style={artStyle(m)} />}
      {m.art == null && !m.poster && <F size={32} />}
      {live && m.art === 0 && (
        <span className="ripples" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <i
              key={i}
              style={{
                left: 50 + Math.sin(i * 25) * i * 1.7 + '%',
                top: i * 4 + '%',
                width: 4 + (i % 7) * 2 + '%',
                animationDelay: -i * 0.34 + 's',
                animationDuration: 1 + (i % 7) * 0.41 + 's',
              }}
            />
          ))}
        </span>
      )}
      {live && m.art != null && (
        <span className="dust" aria-hidden="true">
          {Array.from({ length: 27 }, (_, i) => (
            <i
              key={i}
              style={{
                left: 15 + ((i * 47) % 84) + '%',
                top: 22 + ((i * 37) % 78) + '%',
                animationDelay: -i * 0.71 + 's',
                animationDuration: 5 + (i % 6) + 's',
              }}
            />
          ))}
        </span>
      )}
    </span>
  )
}
export function Progress({ v }: { v: number }) {
  return (
    <span className="progress">
      <i style={{ width: Math.min(100, v * 100) + '%' }} />
    </span>
  )
}
export function PlayIcon() {
  return <Play fill="currentColor" strokeWidth={2.6} size={17} />
}
export function Item({
  icon: I,
  text,
  action,
  active,
  hint,
}: {
  icon?: LucideIcon
  text: string
  action: () => void
  active?: boolean
  hint?: string
}) {
  return (
    <button aria-label={text} className={'item ' + (active ? 'selected' : '')} onClick={action}>
      {I && <I size={18} />}
      <span>{text}</span>
      {hint && <small>{hint}</small>}
      {active && <Check size={16} />}
    </button>
  )
}
