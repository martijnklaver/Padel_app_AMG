// Foto's (bonnetjes en omslagfoto's), tabbladen, filterknoppen en reacties
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { shrinkImage } from '../lib/image'

// ─── Tijdelijke adressen van opgeslagen foto's ───────────────────────────────
export function useFileUrls(paths: string[]): Record<string, string> {
  const { api } = useApp()
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = paths.join('|')
  useEffect(() => {
    if (!paths.length) return
    let alive = true
    api
      .fileUrls(paths)
      .then((u) => alive && setUrls(u))
      .catch(() => {})
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key])
  return urls
}

export function Photo({ path, alt, className = '', onClick }: { path: string; alt: string; className?: string; onClick?: () => void }) {
  const url = useFileUrls([path])[path]
  const img = url ? <img src={url} alt={alt} className="w-full h-full object-cover" loading="lazy" /> : <div className="skeleton w-full h-full" aria-hidden />
  if (!onClick) return <div className={`overflow-hidden bg-gray-100 ${className}`}>{img}</div>
  return (
    <button type="button" onClick={onClick} className={`overflow-hidden bg-gray-100 ${className}`} aria-label={`${alt} groot bekijken`}>
      {img}
    </button>
  )
}

// Foto op volledige grootte, over het scherm heen
export function Lightbox({ path, alt, onClose, children }: { path: string | null; alt: string; onClose: () => void; children?: ReactNode }) {
  const url = useFileUrls(path ? [path] : [])[path ?? '']
  useEffect(() => {
    if (!path) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [path, onClose])
  if (!path) return null
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label={alt}>
      <div className="flex items-center justify-end gap-2 p-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        {children}
        <button onClick={onClose} className="w-11 h-11 rounded-full text-3xl text-white active:bg-white/10" aria-label="Sluiten">
          ×
        </button>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center p-3" onClick={onClose}>
        {url ? <img src={url} alt={alt} className="max-w-full max-h-full object-contain" /> : <p className="text-white/70">Laden…</p>}
      </div>
    </div>
  )
}

// Knop die de camera of de fotobibliotheek opent en de foto verkleind teruggeeft
// camera: opent direct de camera (achterkant) in plaats van de fotobibliotheek
export function PhotoButton({ onPick, children, className = '', disabled, camera }: { onPick: (image: Blob) => void; children: ReactNode; className?: string; disabled?: boolean; camera?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const { run } = useApp()
  return (
    <>
      <button type="button" disabled={disabled || busy} onClick={() => ref.current?.click()} className={className}>
        {busy ? 'Foto verwerken…' : children}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // dezelfde foto nog eens kiezen moet ook kunnen
          if (!file) return
          setBusy(true)
          await run(async () => onPick(await shrinkImage(file)))
          setBusy(false)
        }}
      />
    </>
  )
}

// ─── Tabbladen (horizontaal scrollbaar als ze niet passen) ───────────────────
export function TabBar<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  const active = useRef<HTMLButtonElement>(null)
  // het gekozen tabblad altijd in beeld (ook als je via een link op een latere tab binnenkomt)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [value])
  return (
    <div className="-mx-4 px-4 overflow-x-auto no-scrollbar">
      <div className="flex gap-1.5 w-max" role="tablist" aria-label={label}>
        {tabs.map((t) => (
          <button
            key={t.value}
            ref={t.value === value ? active : undefined}
            role="tab"
            aria-selected={t.value === value}
            onClick={() => onChange(t.value)}
            className={`whitespace-nowrap rounded-full px-4 min-h-[40px] text-sm font-semibold transition-colors ${
              t.value === value ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-700 active:bg-gray-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// Aan/uit-knop in een rij filters of keuzes
export function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className={`rounded-full px-3 min-h-[40px] text-sm font-semibold border transition-colors ${
        on ? 'bg-primary-light border-primary text-primary' : 'bg-white border-gray-200 text-gray-700'
      }`}
    >
      {children}
    </button>
  )
}

export const REACTIONS = ['👍', '😂', '😋', '🍻', '😱', '💸']
