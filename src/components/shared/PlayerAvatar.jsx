import { memo, useEffect, useState } from 'react'

function Initials({ player, size }) {
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 font-bold"
      style={{
        width: size,
        height: size,
        backgroundColor: 'rgba(239, 125, 45, 0.18)',
        color: '#EF7D2D',
        fontSize: Math.max(10, Math.round(size * 0.42)),
      }}
    >
      {player?.name?.charAt(0)?.toUpperCase() ?? '?'}
    </div>
  )
}

// ─── Kleine versie van een profielfoto ──────────────────────────────────────
// Profielfoto's zijn vaak volledige telefoonfoto's (12 megapixel, ~4 MB). Die
// telkens verkleind tonen (zeker draaiend of bewegend in een minigame) maakt
// de app traag. Daarom maken we per foto één keer een vierkante versie van
// 256 px en gebruiken we alleen die. Per sessie in het geheugen bewaard.
const THUMB = 256
const thumbCache = new Map() // url -> Promise<string | null>
const thumbReady = new Map() // url -> string (al klaar, voor direct tonen)

function makeThumb(url) {
  if (thumbCache.has(url)) return thumbCache.get(url)
  const p = (async () => {
    try {
      const res = await fetch(url, { cache: 'force-cache' })
      if (!res.ok) throw new Error(String(res.status))
      const bmp = await createImageBitmap(await res.blob())
      // midden van de foto, vierkant uitsnijden
      const side = Math.min(bmp.width, bmp.height)
      const sx = (bmp.width - side) / 2
      const sy = (bmp.height - side) / 2
      const canvas = document.createElement('canvas')
      canvas.width = THUMB
      canvas.height = THUMB
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bmp, sx, sy, side, side, 0, 0, THUMB, THUMB)
      bmp.close?.()
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
      const out = blob ? URL.createObjectURL(blob) : null
      if (out) thumbReady.set(url, out)
      return out
    } catch {
      return null // lukt het niet (bv. CORS), dan gewoon de originele foto
    }
  })()
  thumbCache.set(url, p)
  return p
}

function useThumb(url) {
  const [thumb, setThumb] = useState(() => (url ? thumbReady.get(url) ?? null : null))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!url) return
    const ready = thumbReady.get(url)
    if (ready) {
      setThumb(ready)
      return
    }
    let alive = true
    makeThumb(url).then((t) => {
      if (!alive) return
      if (t) setThumb(t)
      else setFailed(true)
    })
    return () => {
      alive = false
    }
  }, [url])
  // kleine versie als die er is; bij een fout de originele foto
  return thumb ?? (failed ? url : null)
}

function PlayerAvatar({ player, size = 32 }) {
  const src = useThumb(player?.avatar_url)
  const [loaded, setLoaded] = useState(false)

  if (!player?.avatar_url) return <Initials player={player} size={size} />

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {/* Altijd zichtbaar tot de foto geladen is — nooit een lege plek */}
      {!loaded && (
        <div className="absolute inset-0">
          <Initials player={player} size={size} />
        </div>
      )}
      {src && (
        <img
          src={src}
          alt={player.name}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
          className="rounded-full object-cover absolute inset-0 transition-opacity duration-150"
          style={{ width: size, height: size, opacity: loaded ? 1 : 0 }}
        />
      )}
    </div>
  )
}

// memo: in minigames wordt er per frame opnieuw getekend; een avatar met
// dezelfde speler en grootte hoeft dan niet opnieuw
export default memo(PlayerAvatar)
