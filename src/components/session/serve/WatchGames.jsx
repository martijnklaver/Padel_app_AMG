// Kijk-games: niemand hoeft iets aan te raken, gewoon genieten.
import { useState, useEffect, useRef } from 'react'
import PlayerAvatar from '../../shared/PlayerAvatar'
import { COLORS, PadelBall, beep, boom, luckyPick, shuffle, seatGrid, sleep, useGameGuard } from './common'


// ─── 💣 Bom ──────────────────────────────────────────────────────────────────
// De naamkaartjes zweven door het veld. Er valt een padelbal met een lont; bij
// de knal overleeft alleen het kaartje dat het verst van de bal af ligt.
// Van de bal blijven alleen gele vilt-pluisjes over.
const FLUFF = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  const d = 50 + (i % 3) * 22
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, size: 5 + (i % 4) * 2 }
})
const CARD_W = 104
const CARD_H = 48
const ARENA_H = 420
const BOMB_AT = 1800
const BOOM_AT = 4200

export function BombGame({ candidates, onResult }) {
  const arena = useRef(null)
  const [cards, setCards] = useState([])
  const [bomb, setBomb] = useState(null) // { x, y }
  const [exploded, setExploded] = useState(false)
  const [winner, setWinner] = useState(null)
  const [fuse, setFuse] = useState(null)
  const state = useRef([])
  const { alive, begin } = useGameGuard()

  useEffect(() => {
    const W = arena.current.clientWidth
    const H = ARENA_H
    state.current = candidates.map(() => {
      const speed = 0.12 + Math.random() * 0.1 // px per ms
      const a = Math.random() * Math.PI * 2
      return {
        x: Math.random() * (W - CARD_W),
        y: Math.random() * (H - CARD_H),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
      }
    })
    setCards(state.current.map((c) => ({ ...c })))

    let raf
    let last = performance.now()
    const start = last
    let bombShown = false
    let bombPos = null
    let lastTick = 0

    const loop = (now) => {
      const dt = Math.min(40, now - last)
      last = now
      const t = now - start
      // kaartjes bewegen en stuiteren tegen de randen
      state.current.forEach((c) => {
        c.x += c.vx * dt
        c.y += c.vy * dt
        if (c.x < 0 || c.x > W - CARD_W) { c.vx *= -1; c.x = Math.max(0, Math.min(W - CARD_W, c.x)) }
        if (c.y < 0 || c.y > H - CARD_H) { c.vy *= -1; c.y = Math.max(0, Math.min(H - CARD_H, c.y)) }
        // af en toe een kleine richtingverandering, voor wat chaos
        if (Math.random() < 0.01) {
          const a = Math.atan2(c.vy, c.vx) + (Math.random() - 0.5)
          const s = Math.hypot(c.vx, c.vy)
          c.vx = Math.cos(a) * s
          c.vy = Math.sin(a) * s
        }
      })
      setCards(state.current.map((c) => ({ ...c })))

      if (!bombShown && t > BOMB_AT) {
        bombShown = true
        bombPos = { x: W * (0.2 + Math.random() * 0.6), y: H * (0.2 + Math.random() * 0.6) }
        setBomb(bombPos)
      }
      if (bombShown) {
        const remaining = Math.ceil((BOOM_AT - t) / 800)
        if (remaining !== lastTick && remaining > 0) {
          lastTick = remaining
          setFuse(remaining)
          beep(1000, 60, 'square', 0.08)
        }
      }
      if (t < BOOM_AT) raf = requestAnimationFrame(loop)
      else explode(bombPos)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // b wordt direct doorgegeven: na terugkomen in de app (animatie stond stil)
  // kan de bom in hetzelfde frame verschijnen én ontploffen
  const explode = async (b) => {
    boom()
    navigator.vibrate?.([80, 40, 120])
    setExploded(true)
    setFuse(null)
    const dists = state.current.map((c) => Math.hypot(c.x + CARD_W / 2 - b.x, c.y + CARD_H / 2 - b.y))
    const wIdx = dists.indexOf(Math.max(...dists))
    setWinner(candidates[wIdx])
    await sleep(900)
    if (alive.current) onResult(candidates[wIdx], 'De enige overlevende van de bom!')
  }

  return (
    <div className="w-full max-w-sm">
      <div
        ref={arena}
        className="relative w-full rounded-3xl bg-white/5 border border-white/10 overflow-hidden"
        style={{ height: ARENA_H }}
      >
        {cards.map((c, i) => {
          const p = candidates[i]
          const isWinner = winner?.id === p.id
          const blown = exploded && !isWinner
          // weggeblazen kaartjes vliegen een stukje van de bom af, maar blijven
          // als "lijk" in beeld zodat duidelijk is wie het niet heeft overleefd
          let flyX = 0
          let flyY = 0
          if (blown && bomb) {
            const W = arena.current?.clientWidth ?? 300
            const dx = c.x + CARD_W / 2 - bomb.x
            const dy = c.y + CARD_H / 2 - bomb.y
            const d = Math.hypot(dx, dy) || 1
            const nx = Math.max(0, Math.min(W - CARD_W, c.x + (dx / d) * 70))
            const ny = Math.max(0, Math.min(ARENA_H - CARD_H - 16, c.y + (dy / d) * 70))
            flyX = nx - c.x
            flyY = ny - c.y
          }
          return (
            <div
              key={p.id}
              className="absolute flex items-center gap-2 px-2 rounded-xl font-bold text-sm text-white shadow-lg"
              style={{
                width: CARD_W,
                height: CARD_H,
                left: c.x,
                top: c.y,
                background: isWinner ? '#EF7D2D' : blown ? '#374151' : COLORS[i % COLORS.length],
                transform: blown
                  ? `translate(${flyX}px, ${flyY}px) rotate(${flyX > 0 ? 18 : -18}deg)`
                  : isWinner
                  ? 'scale(1.25)'
                  : 'none',
                filter: blown ? 'grayscale(1)' : 'none',
                opacity: blown ? 0.85 : 1,
                transition: exploded ? 'transform 0.8s cubic-bezier(.2,.8,.3,1), background 0.3s, opacity 0.8s' : 'none',
                zIndex: isWinner ? 5 : 1,
                boxShadow: isWinner ? '0 0 0 3px #fff' : undefined,
              }}
            >
              {blown ? (
                <span className="text-2xl leading-none">💀</span>
              ) : (
                <PlayerAvatar player={p} size={28} />
              )}
              <span className={`truncate ${blown ? 'line-through text-white/70' : ''}`}>{p.name}</span>
              {blown && (
                <span className="absolute -bottom-4 left-0 right-0 text-center text-xs font-black text-red-400 tracking-widest">
                  R.I.P.
                </span>
              )}
            </div>
          )
        })}

        {bomb && (
          <div
            className="absolute pointer-events-none flex items-center justify-center"
            style={{ left: bomb.x, top: bomb.y, transform: 'translate(-50%, -50%)', zIndex: 10 }}
          >
            {exploded ? (
              <>
                <div
                  className="absolute rounded-full"
                  style={{
                    width: 40,
                    height: 40,
                    background: 'radial-gradient(circle, #fff7a8, #ff9f1c 45%, #e63946 70%, transparent 72%)',
                    animation: 'blast 0.7s ease-out forwards',
                  }}
                />
                <span className="text-6xl relative">💥</span>
                {/* gele vilt-pluisjes van de ontplofte padelbal */}
                {FLUFF.map((f, i) => (
                  <span
                    key={i}
                    className="absolute rounded-full"
                    style={{
                      width: f.size,
                      height: f.size,
                      background: '#d4e83a',
                      boxShadow: '0 0 4px #f4ff8a',
                      filter: 'blur(0.5px)',
                      '--dx': `${f.dx}px`,
                      '--dy': `${f.dy}px`,
                      animation: 'fluff 1.1s ease-out forwards',
                    }}
                  />
                ))}
              </>
            ) : (
              <div className="flex flex-col items-center">
                {/* padelbal met een brandende lont */}
                <div className="relative animate-bounce">
                  <svg width="26" height="26" viewBox="0 0 26 26" className="absolute -top-5 left-6 overflow-visible">
                    <path d="M 2 24 Q 10 14 6 4" stroke="#78350f" strokeWidth="3" fill="none" strokeLinecap="round" />
                  </svg>
                  <span className="absolute -top-7 left-9 text-base" style={{ animation: 'craterglow .3s ease-in-out infinite' }}>✨</span>
                  <PadelBall size={52} />
                </div>
                {fuse && <span className="text-xl font-extrabold text-red-400">{fuse}</span>}
              </div>
            )}
          </div>
        )}
      </div>
      <p className="text-center text-white/60 text-sm mt-3">
        {exploded && winner
          ? `💀 R.I.P. ${candidates.filter((c) => c.id !== winner.id).map((c) => c.name).join(', ')}`
          : bomb
          ? 'De lont brandt…'
          : 'Wie overleeft de padelbom?'}
      </p>
    </div>
  )
}

// ─── 🐌 Slakkenrace ──────────────────────────────────────────────────────────
// Vier slakken racen met wisselend tempo naar de finish. De winnaar serveert.
const RACE_MS = 5500

export function SnailRace({ candidates, onResult }) {
  const [pos, setPos] = useState(candidates.map(() => 0))
  const [winner, setWinner] = useState(null)
  const { alive, begin } = useGameGuard()

  useEffect(() => {
    let raf
    const p = candidates.map(() => 0)
    const speed = candidates.map(() => 1)
    let last = performance.now()
    let nextChange = 0
    let done = false
    const base = 100 / RACE_MS

    const loop = (now) => {
      const dt = Math.min(40, now - last)
      last = now
      // elke ~350 ms krijgen slakken een nieuw tempo: spurtjes en dipjes
      if (now > nextChange) {
        nextChange = now + 350
        for (let i = 0; i < speed.length; i++) speed[i] = 0.4 + Math.random() * 1.3
      }
      for (let i = 0; i < p.length; i++) p[i] = Math.min(100, p[i] + base * speed[i] * dt)
      setPos([...p])
      const finished = p.findIndex((x) => x >= 100)
      if (finished !== -1 && !done) {
        done = true
        const w = candidates[finished]
        setWinner(w)
        beep(1320, 200, 'square', 0.1)
        setTimeout(() => alive.current && onResult(w, 'De snelste slak van het park!'), 900)
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="w-full max-w-sm flex flex-col gap-3">
      {candidates.map((c, i) => (
        <div key={c.id} className="relative">
          <div className="flex items-center gap-2 mb-1">
            <PlayerAvatar player={c} size={22} />
            <span className={`text-sm font-bold ${winner?.id === c.id ? 'text-primary' : ''}`}>
              {c.name} {winner?.id === c.id && '🏆'}
            </span>
          </div>
          <div
            className="relative h-14 rounded-2xl overflow-hidden"
            style={{ background: `${COLORS[i % COLORS.length]}33` }}
          >
            {/* geblokte finishlijn */}
            <div
              className="absolute top-0 bottom-0 right-4 w-3"
              style={{ background: 'repeating-conic-gradient(#fff 0 25%, #111827 0 50%) 0 0 / 12px 12px' }}
            />
            {/* bij 100% steekt de kop van de slak (rechterkant) net over de lijn */}
            <span
              className="absolute top-1/2 text-4xl w-10 text-center"
              style={{
                left: `calc((100% - 2.5rem) * ${pos[i] / 100})`,
                transform: 'translateY(-50%) scaleX(-1)',
              }}
            >
              🐌
            </span>
          </div>
        </div>
      ))}
      <p className="text-center text-white/60 text-sm mt-1">{winner ? '' : 'Ze zijn vertrokken!'}</p>
    </div>
  )
}

// Lijfje onder de foto-kop. idle = armen omlaag, panic/cheer = armen omhoog
function StickBody({ mood }) {
  const up = mood !== 'idle'
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" className="-mt-0.5" style={{ overflow: 'visible' }}>
      <g stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none">
        <line x1="17" y1="0" x2="17" y2="18" />
        {up ? (
          <>
            <line x1="17" y1="5" x2="5" y2={mood === 'cheer' ? -6 : -2}>
              {mood === 'panic' && <animate attributeName="y2" values="-2;4;-2" dur="0.25s" repeatCount="indefinite" />}
            </line>
            <line x1="17" y1="5" x2="29" y2={mood === 'cheer' ? -6 : -2}>
              {mood === 'panic' && <animate attributeName="y2" values="4;-2;4" dur="0.25s" repeatCount="indefinite" />}
            </line>
          </>
        ) : (
          <>
            <line x1="17" y1="5" x2="7" y2="14" />
            <line x1="17" y1="5" x2="27" y2="14" />
          </>
        )}
        <line x1="17" y1="18" x2="9" y2="32" />
        <line x1="17" y1="18" x2="25" y2="32" />
      </g>
    </svg>
  )
}

// ─── 🏚️ Aardbeving ───────────────────────────────────────────────────────────
// Vier huisjes met namen. De aarde beeft, drie huizen storten in, één blijft staan.
export function QuakeGame({ candidates, onResult }) {
  const [shaking, setShaking] = useState(false)
  const [fallen, setFallen] = useState({})
  const [winner, setWinner] = useState(null)
  const { alive, begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    ;(async () => {
      await sleep(600)
      if (stale()) return
      setShaking(true)
      navigator.vibrate?.([200, 100, 200, 100, 400])
      const w = luckyPick(candidates)
      const losers = shuffle(candidates.filter((c) => c.id !== w.id))
      await sleep(1600)
      for (const l of losers) {
        if (stale()) return
        boom()
        setFallen((f) => ({ ...f, [l.id]: true }))
        await sleep(700)
      }
      setShaking(false)
      setWinner(w)
      await sleep(700)
      if (!stale()) onResult(w, 'Het enige huis dat de aardbeving overleefde!')
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="w-full max-w-sm flex flex-col items-center">
      <div
        className="gap-x-6 gap-y-8 w-full"
        style={{ ...seatGrid(candidates.length), animation: shaking ? 'quake 0.18s linear infinite' : 'none' }}
      >
        {candidates.map((c, i) => {
          const down = fallen[c.id]
          const isWinner = winner?.id === c.id
          return (
            <div key={c.id} className="flex flex-col items-center">
              <div className="relative h-44 w-full flex items-end justify-center">
                <div
                  className="flex flex-col items-center"
                  style={{
                    transformOrigin: 'bottom center',
                    transform: down
                      ? `rotate(${i % 2 ? 28 : -28}deg) scaleY(0.35) translateY(30px)`
                      : isWinner
                      ? 'scale(1.1)'
                      : 'none',
                    filter: down ? 'grayscale(1) brightness(0.6)' : 'none',
                    transition: 'transform 0.5s cubic-bezier(.5,0,.9,.6), filter 0.5s',
                  }}
                >
                  {/* mannetje met de foto van de speler, staand op het dak */}
                  <div
                    className={`relative z-10 -mb-5 flex flex-col items-center ${isWinner ? 'animate-bounce' : ''}`}
                    style={{
                      transform: down ? `translate(${i % 2 ? 50 : -50}px, 70px) rotate(${i % 2 ? 140 : -140}deg)` : 'none',
                      opacity: down ? 0 : 1,
                      transition: 'transform 0.6s ease-in, opacity 0.6s',
                    }}
                  >
                    <div className="rounded-full ring-2 ring-white">
                      <PlayerAvatar player={c} size={34} />
                    </div>
                    <StickBody mood={isWinner ? 'cheer' : shaking ? 'panic' : 'idle'} />
                  </div>
                  <span className="text-8xl leading-none block">🏠</span>
                </div>
                {down && <span className="absolute bottom-0 text-4xl" style={{ animation: 'dust 0.9s ease-out forwards' }}>💨</span>}
              </div>
              <div
                className="mt-2 px-3 py-1 rounded-full text-sm font-bold"
                style={{ background: isWinner ? '#EF7D2D' : down ? 'rgba(255,255,255,0.1)' : COLORS[i % COLORS.length] }}
              >
                {c.name} {isWinner && '🏆'}
              </div>
            </div>
          )
        })}
      </div>
      <div className="w-full h-2 mt-4 rounded-full bg-amber-900/60" />
      <p className="text-center text-white/60 text-sm mt-4">
        {winner ? '' : shaking ? 'AARDBEVING!' : 'Alles is nog rustig…'}
      </p>
    </div>
  )
}
