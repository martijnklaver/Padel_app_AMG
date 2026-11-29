// Kleine bouwstenen die op elk scherm terugkomen
import { memo, useEffect, useState, type ReactNode } from 'react'
import type { Player } from '../lib/types'
import { euro, euroSigned } from '../lib/money'
import { useApp } from '../store'

// ─── Profielfoto (verkleind, net als in de padelapp: telefoonfoto's zijn groot) ──
const thumbs = new Map<string, Promise<string | null>>()
const ready = new Map<string, string>()

function makeThumb(url: string): Promise<string | null> {
  if (!thumbs.has(url)) {
    thumbs.set(
      url,
      (async () => {
        try {
          const res = await fetch(url, { cache: 'force-cache' })
          const bmp = await createImageBitmap(await res.blob())
          const side = Math.min(bmp.width, bmp.height)
          const c = document.createElement('canvas')
          c.width = c.height = 160
          c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 160, 160)
          const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85))
          const out = blob ? URL.createObjectURL(blob) : null
          if (out) ready.set(url, out)
          return out
        } catch {
          return null
        }
      })()
    )
  }
  return thumbs.get(url)!
}

export const Avatar = memo(function Avatar({ player, size = 32, ring }: { player?: Player; size?: number; ring?: string }) {
  const url = player?.avatar_url ?? null
  const [src, setSrc] = useState<string | null>(url ? ready.get(url) ?? null : null)
  useEffect(() => {
    if (!url) return
    let alive = true
    makeThumb(url).then((t) => alive && setSrc(t ?? url))
    return () => {
      alive = false
    }
  }, [url])
  const style = { width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }
  if (src) return <img src={src} alt={player?.name} className="rounded-full object-cover shrink-0 bg-primary-light" style={style} />
  return (
    <span
      className="rounded-full shrink-0 inline-flex items-center justify-center font-bold bg-primary-light text-primary"
      style={{ ...style, fontSize: Math.max(10, size * 0.42) }}
    >
      {player?.name?.charAt(0).toUpperCase() ?? '?'}
    </span>
  )
})

// ─── Bedragen ────────────────────────────────────────────────────────────────
export function Money({ cents, signed, className = '' }: { cents: number; signed?: boolean; className?: string }) {
  const color = !signed || cents === 0 ? '' : cents > 0 ? 'text-plus' : 'text-min'
  return <span className={`tabular-nums whitespace-nowrap ${color} ${className}`}>{signed ? euroSigned(cents) : euro(cents)}</span>
}

// Saldo in woorden: "krijgt € 12,50" / "moet € 3,00 betalen" / "quitte"
export function BalanceText({ cents, you }: { cents: number; you?: boolean }) {
  if (cents === 0) return <span className="text-gray-500">{you ? 'Je staat quitte' : 'quitte'}</span>
  return cents > 0 ? (
    <span className="text-plus">
      {you ? 'Je krijgt ' : 'krijgt '}
      <b className="tabular-nums">{euro(cents)}</b>
    </span>
  ) : (
    <span className="text-min">
      {you ? 'Je moet ' : 'moet '}
      <b className="tabular-nums">{euro(-cents)}</b> betalen
    </span>
  )
}

// ─── Opmaak ──────────────────────────────────────────────────────────────────
// left: eigen knop links in plaats van de terugknop
export function TopBar({ title, onBack, left, right, sub }: { title: ReactNode; onBack?: () => void; left?: ReactNode; right?: ReactNode; sub?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 bg-gray-50/95 backdrop-blur border-b border-gray-100" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="max-w-lg mx-auto flex items-center gap-2 px-3 h-14">
        {left}
        {!left && onBack && (
          <button onClick={onBack} className="w-11 h-11 -ml-1.5 rounded-full flex items-center justify-center text-2xl text-gray-700 active:bg-gray-100" aria-label="Terug">
            ←
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="font-extrabold text-lg truncate leading-tight">{title}</h1>
          {sub && <div className="text-xs text-gray-500 truncate">{sub}</div>}
        </div>
        {right}
      </div>
    </header>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <main className="max-w-lg mx-auto px-4 pt-4 pb-32">{children}</main>
}

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={`block w-full text-left bg-white rounded-2xl border border-gray-100 shadow-sm ${onClick ? 'active:scale-[.99] transition-transform' : ''} ${className}`}>
      {children}
    </Tag>
  )
}

export function Fab({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="fixed z-30 right-4 bg-primary hover:bg-primary-hover text-white font-bold rounded-full shadow-lg px-5 py-3.5"
      style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
    >
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  small,
  label,
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  small?: boolean
  label?: string // voor schermlezers
}) {
  return (
    <div className="flex bg-gray-100 rounded-xl p-1 gap-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-lg font-semibold transition-colors min-h-[40px] ${small ? 'text-[13px]' : 'text-sm'} ${o.value === value ? 'bg-white shadow-sm text-gray-900' : 'text-gray-600'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Button({ children, kind = 'primary', className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' }) {
  const styles = {
    primary: 'bg-primary hover:bg-primary-hover text-white',
    ghost: 'bg-white border border-gray-200 text-gray-800',
    danger: 'bg-white border border-red-200 text-min',
  }[kind]
  return (
    <button {...props} className={`rounded-xl font-bold py-3 px-4 disabled:opacity-50 ${styles} ${className}`}>
      {children}
    </button>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5">{children}</div>
}

// Bottom sheet (op desktop: een venster in het midden)
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    // achtergrond niet laten meescrollen
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="sheet-in relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl max-h-[90vh] overflow-y-auto p-5" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
        {/* greep: herkenbaar als schuifpaneel */}
        <div className="sm:hidden mx-auto -mt-2 mb-3 w-10 h-1.5 rounded-full bg-gray-200" aria-hidden />
        <div className="flex items-center mb-4">
          <h2 className="flex-1 text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} className="w-11 h-11 -mr-2 rounded-full text-2xl text-gray-500 active:bg-gray-100" aria-label="Sluiten">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Toasts() {
  const { toasts } = useApp()
  return (
    <div
      className="fixed z-[60] left-0 right-0 flex flex-col items-center gap-2 pointer-events-none px-4"
      style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div key={t.id} className={`rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg max-w-sm ${t.kind === 'error' ? 'bg-min text-white' : 'bg-gray-900 text-white'}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}

export function Empty({ icon, title, children, action }: { icon: string; title: string; children?: ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="text-center py-12 px-6">
      <div className="text-5xl mb-3" aria-hidden>
        {icon}
      </div>
      <p className="font-bold text-gray-800">{title}</p>
      {children && <div className="text-sm text-gray-600 mt-1">{children}</div>}
      {action && (
        <button onClick={action.onClick} className="mt-5 bg-primary text-white font-bold rounded-xl px-5 py-3">
          {action.label}
        </button>
      )}
    </div>
  )
}

// Grijze blokken op de plek van de inhoud tijdens het laden
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-2xl ${className}`} aria-hidden />
}

// Korte trilling bij een geslaagde actie (alleen op telefoons die dat kunnen)
export function haptic(kind: 'ok' | 'warn' = 'ok') {
  navigator.vibrate?.(kind === 'ok' ? 12 : [20, 40, 20])
}

export const EMOJIS = ['💶', '🌲', '🏖️', '🎾', '🍻', '🏠', '🚗', '✈️', '🎉', '🍕', '⛷️', '🎪', '🏕️', '🎳', '⚽', '🎁']

const dateFmt = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'long' })
const dateFmtYear = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
export function niceDate(iso: string, withYear = false) {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  const day = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`
  if (!withYear && day(d) === day(new Date())) return 'Vandaag'
  if (!withYear && day(d) === day(new Date(Date.now() - 864e5))) return 'Gisteren'
  return (withYear ? dateFmtYear : dateFmt).format(d)
}
export function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
