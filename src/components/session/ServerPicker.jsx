import { useState, useEffect, useRef } from 'react'
import PlayerAvatar from '../shared/PlayerAvatar'
import { TeamNames } from '../shared/PlayerName'
import { COLORS, pick, primeAudio, announce, fanfare, beep, sleep, useGameGuard, luckyIndex, luckyPick, setLuckWeights, pok, BallConfetti, Led, PadelCourt } from './serve/common'
import { ReactionGame, StopwatchGame, TapSprintGame } from './serve/SkillGames'
import { BombGame, SnailRace, QuakeGame } from './serve/WatchGames'
import { CardGame, SlotGame, SuitGame } from './serve/LuckGames'
import { TargetGame, BarGame, MarbleGame, BalloonGame, BallPickGame, VolcanoGame, PresentGame, BandejaGame, PumpGame, WallBallGame } from './serve/MoreGames'

// Alle manieren om de serveerder te kiezen. Serveren is een beloning:
// bij skill-games wint de beste, bij de rest het geluk.
const METHODS = [
  { id: 'wheel', icon: '🎡', label: 'Terug naar De Koning', desc: 'Het rad draait, de tennisbal wijst de serveerder aan.' },
  { id: 'twister', icon: '🌀', label: 'Racket Spin', desc: 'Het padelracket draait. Waar de kop naar wijst, die serveert.' },
  { id: 'finger', icon: '☝️', label: 'Vingerkiezer', desc: 'Iedereen een vinger op het scherm en niet loslaten.' },
  { id: 'reaction', icon: '⚡', label: 'Reactietest', desc: 'Tik op je vak zodra het groen wordt. De snelste serveert!' },
  { id: 'stopwatch', icon: '⏱️', label: 'Stop op 5,00', desc: 'Stop je eigen stopwatch zo dicht mogelijk bij 5 seconden.' },
  { id: 'tapsprint', icon: '👆', label: 'Tik-sprint', desc: 'Tik 3 seconden zo vaak mogelijk op je vak.' },
  { id: 'bomb', icon: '💣', label: 'Bom', desc: 'Kijk maar: wie het verst van de bom ligt, overleeft.' },
  { id: 'snail', icon: '🐌', label: 'Slakkenrace', desc: 'Kijk maar: de snelste slak serveert.' },
  { id: 'quake', icon: '🏚️', label: 'Aardbeving', desc: 'Kijk maar: welk huis blijft er staan?' },
  { id: 'cards', icon: '🃏', label: 'Vier kaarten', desc: 'Kies om de beurt een kaart. Wie de 🎾 heeft, serveert.' },
  { id: 'slot', icon: '🎰', label: 'Gokkast', desc: 'Trek aan de hendel: twee keer dezelfde speler wint, max 3 keer trekken.', selfStart: true },
  { id: 'suits', icon: '♠️', label: 'Kaartsoort', desc: 'Kies schoppen, harten, ruiten of klaveren. Op welke soort stopt het spel?' },
  { id: 'target', icon: '🎯', label: 'Bal in het doel' },
  { id: 'bar', icon: '📏', label: 'Raak de lijn' },
  { id: 'marble', icon: '🔵', label: 'Knikkerbaan' },
  { id: 'pump', icon: '🥫', label: 'Ballen in de koker' },
  { id: 'balloons', icon: '🎈', label: 'Ballonnen' },
  { id: 'pickup', icon: '🧺', label: 'Ballen rapen' },
  { id: 'volcano', icon: '🌋', label: 'Vulkaan' },
  { id: 'presents', icon: '🎁', label: 'Cadeautjes' },
  { id: 'bandeja', icon: '🔝', label: 'Bandeja' },
  { id: 'wallball', icon: '🧱', label: 'Muurballen', ownCourt: true },
]

// ─── Racket Spin ─────────────────────────────────────────────────────────────────
// Het bord staat stil; in het midden draait een padelracket. Waar de kop van
// het racket naar wijst, die serveert.
const SPIN_MS = 4000

function point(cx, cy, r, deg) {
  const a = (deg * Math.PI) / 180
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)]
}

// Padelracket, kop naar boven, draaipunt in (c, c)
function PadelRacket({ c }) {
  const headY = c - 62
  const holes = []
  for (let row = -3; row <= 3; row++) {
    for (let col = -3; col <= 3; col++) {
      const x = c + col * 9 + (row % 2 ? 4.5 : 0)
      const y = headY + row * 10
      // alleen gaatjes binnen de ovale kop
      if (((x - c) / 27) ** 2 + ((y - headY) / 34) ** 2 <= 1) holes.push([x, y])
    }
  }
  return (
    <g style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.5))' }}>
      {/* hals: twee armen met de typische open driehoek */}
      <path
        d={`M ${c - 26} ${c - 34} L ${c - 7} ${c + 4} L ${c + 7} ${c + 4} L ${c + 26} ${c - 34} L ${c + 12} ${c - 26} L ${c} ${c - 8} L ${c - 12} ${c - 26} Z`}
        fill="#111827"
        stroke="#f9fafb"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* kop */}
      <ellipse cx={c} cy={headY} rx="38" ry="46" fill="#111827" stroke="#f9fafb" strokeWidth="4" />
      <ellipse cx={c} cy={headY} rx="31" ry="39" fill="#EF7D2D" />
      {holes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill="#7c2d12" />
      ))}
      {/* tip-markering zodat duidelijk is waar het racket naar wijst */}
      <path d={`M ${c - 9} ${headY - 50} L ${c} ${headY - 64} L ${c + 9} ${headY - 50} Z`} fill="#fff" />
      {/* handvat met grip */}
      <rect x={c - 8} y={c + 2} width="16" height="62" rx="6" fill="#1f2937" stroke="#f9fafb" strokeWidth="2" />
      {[14, 24, 34, 44, 54].map((dy) => (
        <line key={dy} x1={c - 7} y1={c + dy} x2={c + 7} y2={c + dy + 5} stroke="#4b5563" strokeWidth="2" />
      ))}
      <circle cx={c} cy={c} r="4" fill="#f9fafb" />
    </g>
  )
}

function Twister({ candidates, onResult }) {
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [winnerIdx, setWinnerIdx] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const n = candidates.length
  const seg = 360 / n
  const size = 320
  const c = size / 2
  const r = c - 6

  const spin = () => {
    primeAudio()
    setWinnerIdx(null)
    const w = luckyIndex(candidates)
    // Het racket wijst bij rotatie 0 naar boven (vak 0 begint daar). Draai zo
    // dat de kop eindigt op een willekeurig punt binnen het winnende vak.
    const target = w * seg + seg / 2 + (Math.random() - 0.5) * seg * 0.7
    const current = ((rotation % 360) + 360) % 360
    const delta = (target - current + 360) % 360
    setRotation(rotation + 360 * 5 + delta)
    setSpinning(true)
    timer.current = setTimeout(() => {
      setSpinning(false)
      setWinnerIdx(w)
      onResult(candidates[w], 'Het racket heeft gesproken!')
    }, SPIN_MS + 150)
  }

  useEffect(() => {
    spin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative" style={{ width: size, height: size }}>
        {/* stilstaand rad met namen rechtop */}
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="absolute inset-0">
          {candidates.map((p, i) => {
            const [x1, y1] = point(c, c, r, i * seg)
            const [x2, y2] = point(c, c, r, (i + 1) * seg)
            const mid = i * seg + seg / 2
            const [lx, ly] = point(c, c, r * 0.8, mid)
            const isWinner = winnerIdx === i
            return (
              <g key={p.id} opacity={winnerIdx !== null && !isWinner ? 0.35 : 1}>
                <path
                  d={`M ${c} ${c} L ${x1} ${y1} A ${r} ${r} 0 ${seg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`}
                  fill={isWinner ? '#EF7D2D' : COLORS[i % COLORS.length]}
                  stroke="#111827"
                  strokeWidth="3"
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#fff"
                  fontSize="17"
                  fontWeight="800"
                  style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,.35)', strokeWidth: 3 }}
                >
                  {p.name}
                </text>
              </g>
            )
          })}
        </svg>
        {/* draaiend racket */}
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="absolute inset-0"
          style={{
            transformOrigin: '50% 50%',
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.7, 0.1, 1)` : 'none',
          }}
        >
          <PadelRacket c={c} />
        </svg>
      </div>
      <p className="text-white/60 text-sm h-5">{spinning ? 'Het racket draait…' : ''}</p>
    </div>
  )
}

// ─── Rad van fortuin ─────────────────────────────────────────────────────────
// Echt rad: de schijf draait, de tennisbal bovenaan is de pijl.
function TennisBallPointer() {
  return (
    <svg width="52" height="66" viewBox="0 0 52 66" style={{ filter: 'drop-shadow(0 3px 4px rgba(0,0,0,.5))' }}>
      <path d="M 18 44 L 26 64 L 34 44 Z" fill="#fff" />
      <circle cx="26" cy="26" r="23" fill="#d9f24a" stroke="#b5cc2e" strokeWidth="2" />
      <path d="M 9 10 Q 22 26 9 42" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M 43 10 Q 30 26 43 42" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

function Wheel({ candidates, onResult }) {
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [winnerIdx, setWinnerIdx] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const n = candidates.length
  const seg = 360 / n
  const size = 320
  const c = size / 2
  const r = c - 8

  const spin = () => {
    primeAudio()
    const w = luckyIndex(candidates)
    // De bal staat bovenaan. De schijf moet zo eindigen dat een willekeurig
    // punt binnen het winnende vak precies onder de bal staat.
    const target = w * seg + seg / 2 + (Math.random() - 0.5) * seg * 0.7
    const current = ((rotation % 360) + 360) % 360
    const delta = (720 - target - current) % 360
    setRotation(rotation + 360 * 5 + delta)
    setSpinning(true)
    timer.current = setTimeout(() => {
      setSpinning(false)
      setWinnerIdx(w)
      onResult(candidates[w], 'Het rad heeft gesproken!')
    }, SPIN_MS + 150)
  }

  useEffect(() => {
    spin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative" style={{ width: size, height: size }}>
        <div className="absolute left-1/2 -translate-x-1/2 -top-9 z-10">
          <TennisBallPointer />
        </div>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.7, 0.1, 1)` : 'none',
          }}
        >
          <circle cx={c} cy={c} r={r + 6} fill="#f9fafb" />
          {candidates.map((p, i) => {
            const [x1, y1] = point(c, c, r, i * seg)
            const [x2, y2] = point(c, c, r, (i + 1) * seg)
            const mid = i * seg + seg / 2
            const isWinner = winnerIdx === i
            return (
              <g key={p.id} opacity={winnerIdx !== null && !isWinner ? 0.35 : 1}>
                <path
                  d={`M ${c} ${c} L ${x1} ${y1} A ${r} ${r} 0 ${seg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`}
                  fill={isWinner ? '#EF7D2D' : COLORS[i % COLORS.length]}
                  stroke="#f9fafb"
                  strokeWidth="3"
                />
                {/* naam van binnen naar buiten gelezen: de winnaar staat na het
                    draaien bovenaan onder de bal, en is dan rechtop leesbaar */}
                <text
                  x={c}
                  y={c - r * 0.62}
                  transform={`rotate(${mid} ${c} ${c})`}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#fff"
                  fontSize="19"
                  fontWeight="800"
                >
                  {p.name}
                </text>
              </g>
            )
          })}
          {/* pinnetjes op de rand */}
          {candidates.map((_, i) => {
            const [px, py] = point(c, c, r + 1, i * seg)
            return <circle key={i} cx={px} cy={py} r="4" fill="#111827" />
          })}
          <circle cx={c} cy={c} r="24" fill="#111827" stroke="#f9fafb" strokeWidth="3" />
          <text x={c} y={c} textAnchor="middle" dominantBaseline="central" fontSize="22">🎾</text>
        </svg>
      </div>
      <p className="text-white/60 text-sm h-5">{spinning ? 'Het rad draait…' : ''}</p>
    </div>
  )
}

// ─── Vingerkiezer (zoals Chwazi) ─────────────────────────────────────────────
// Iedereen zet een vinger ergens op het scherm; elke vinger krijgt een
// pulserende, draaiende cirkel. De app moet weten wíe een vinger is (voor de
// bijnaam), dus elke speler heeft een eigen hoek: een vinger hoort bij de
// dichtstbijzijnde vrije hoek. Zodra alle vingers liggen, pulseert alles steeds
// sneller en dan kiest het lot één vinger: die kleurt het hele scherm.
const CHARGE_MS = 2400
const CORNERS = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 1 },
]
const CORNER_CLASS = ['top-3 left-3', 'top-3 right-3 flex-row-reverse', 'bottom-3 left-3', 'bottom-3 right-3 flex-row-reverse']

// Klein padelracket in de kleur van de speler, gecentreerd zodat hij om zijn
// midden draait
function MiniRacket({ color, size = 110 }) {
  const holes = []
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const x = 50 + col * 8 + (row % 2 ? 4 : 0)
      const y = 34 + row * 8
      if (((x - 50) / 19) ** 2 + ((y - 34) / 23) ** 2 <= 1) holes.push([x, y])
    }
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ filter: `drop-shadow(0 0 10px ${color})` }}>
      {/* hals met open driehoek */}
      <path d="M 33 52 L 46 72 L 54 72 L 67 52 L 59 57 L 50 66 L 41 57 Z" fill="#111827" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      {/* kop */}
      <ellipse cx="50" cy="34" rx="27" ry="31" fill="#111827" stroke="#fff" strokeWidth="3" />
      <ellipse cx="50" cy="34" rx="22" ry="26" fill={color} />
      {holes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.9" fill="rgba(0,0,0,.35)" />
      ))}
      {/* handvat */}
      <rect x="45" y="71" width="10" height="27" rx="4" fill="#1f2937" stroke="#fff" strokeWidth="1.5" />
    </svg>
  )
}

function FingerPick({ candidates, onResult }) {
  const areaRef = useRef(null)
  const [fingers, setFingers] = useState({}) // pointerKey -> { x, y, pid }
  const fingersRef = useRef({})
  const [phase, setPhase] = useState('waiting') // waiting | charging | done
  const [winner, setWinner] = useState(null)
  const [winPos, setWinPos] = useState(null)
  const { begin } = useGameGuard()

  const update = (next) => {
    fingersRef.current = next
    setFingers(next)
  }
  const colorOf = (pid) => COLORS[candidates.findIndex((c) => c.id === pid) % COLORS.length]
  const heldIds = new Set(Object.values(fingers).map((f) => f.pid))
  const allHeld = candidates.every((p) => heldIds.has(p.id))

  // Alle vingers liggen → spanningsboog; iemand laat los → opnieuw wachten
  useEffect(() => {
    if (phase === 'done') return
    if (!allHeld) {
      begin() // lopende spanningsboog afbreken
      setPhase('waiting')
      return
    }
    const stale = begin()
    setPhase('charging')
    ;(async () => {
      let t = 0
      let gap = 380
      while (t < CHARGE_MS) {
        beep(420 + t / 5, 45, 'triangle', 0.06)
        navigator.vibrate?.(12)
        await sleep(gap)
        if (stale()) return
        t += gap
        gap = Math.max(85, gap * 0.8)
      }
      const w = luckyPick(candidates)
      const f = Object.values(fingersRef.current).find((x) => x.pid === w.id)
      setWinPos(f ? { x: f.x, y: f.y } : null)
      setWinner(w)
      setPhase('done')
      beep(1047, 320, 'square', 0.08)
      navigator.vibrate?.([60, 40, 220])
      await sleep(1300)
      if (!stale()) onResult(w, 'De vinger van het lot!')
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allHeld])

  const rel = (e) => {
    const r = areaRef.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
  }

  // dichtstbijzijnde hoek waarvan de speler nog geen vinger heeft
  const assign = ({ x, y, w, h }, cur) => {
    const taken = new Set(Object.values(cur).map((f) => f.pid))
    const free = candidates.map((p, i) => ({ p, i })).filter(({ p }) => !taken.has(p.id))
    if (!free.length) return null
    const dist = (i) => Math.hypot(x - CORNERS[i % 4].x * w, y - CORNERS[i % 4].y * h)
    free.sort((a, b) => dist(a.i) - dist(b.i))
    return free[0].p.id
  }

  const onDown = (e) => {
    e.preventDefault()
    if (phase === 'done') return
    primeAudio()
    const pos = rel(e)
    const cur = fingersRef.current
    if (e.pointerType === 'mouse') {
      // Muis heeft maar één 'vinger': klikken legt een vinger neer of haalt hem weg (om te testen)
      const hit = Object.entries(cur).find(([k, f]) => k.startsWith('m') && Math.hypot(f.x - pos.x, f.y - pos.y) < 50)
      if (hit) {
        const n = { ...cur }
        delete n[hit[0]]
        update(n)
        return
      }
      const pid = assign(pos, cur)
      if (!pid) return
      update({ ...cur, [`m${Date.now()}`]: { x: pos.x, y: pos.y, pid } })
      beep(620, 60)
      return
    }
    try {
      areaRef.current.setPointerCapture(e.pointerId)
    } catch {
      /* niet elke browser staat dit toe */
    }
    const pid = assign(pos, cur)
    if (!pid) return
    update({ ...cur, [e.pointerId]: { x: pos.x, y: pos.y, pid } })
    beep(620, 60)
  }

  const onMove = (e) => {
    const cur = fingersRef.current
    if (e.pointerType === 'mouse' || !cur[e.pointerId]) return
    const { x, y } = rel(e)
    update({ ...cur, [e.pointerId]: { ...cur[e.pointerId], x, y } })
  }

  const onUp = (e) => {
    if (e.pointerType === 'mouse' || phase === 'done') return
    const cur = fingersRef.current
    if (!cur[e.pointerId]) return
    const n = { ...cur }
    delete n[e.pointerId]
    update(n)
  }

  const count = heldIds.size
  const charging = phase === 'charging'

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-center font-extrabold text-lg h-7">
        {phase === 'done' ? '' : charging ? 'Niet loslaten…' : `Vingers op het scherm! (${count}/${candidates.length})`}
      </p>
      <div
        ref={areaRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
        className="relative w-full max-w-sm h-[440px] rounded-3xl overflow-hidden select-none bg-black/40"
        style={{ touchAction: 'none', WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
      >
        {/* hoeken per speler */}
        {candidates.map((p, i) => {
          const has = heldIds.has(p.id)
          return (
            <div
              key={p.id}
              className={`absolute flex items-center gap-1.5 pointer-events-none transition-opacity duration-300 ${CORNER_CLASS[i % 4]}`}
              style={{ opacity: phase === 'done' ? 0 : has ? 1 : 0.55 }}
            >
              <div className="rounded-full" style={{ boxShadow: `0 0 0 3px ${COLORS[i % COLORS.length]}` }}>
                <PlayerAvatar player={p} size={30} />
              </div>
              <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ background: COLORS[i % COLORS.length] }}>
                {p.name}
              </span>
            </div>
          )
        })}

        {phase === 'waiting' && count === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white/60 pointer-events-none px-10 text-center">
            <span className="text-5xl mb-2" style={{ animation: 'bob 1.6s ease-in-out infinite' }}>☝️</span>
            <span className="text-sm">Iedereen een vinger op het scherm, bij je eigen hoek</span>
          </div>
        )}

        {/* winnaar kleurt het hele scherm vanuit zijn vinger */}
        {winner && (
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              left: winPos?.x ?? '50%',
              top: winPos?.y ?? '50%',
              width: 1200,
              height: 1200,
              marginLeft: -600,
              marginTop: -600,
              background: colorOf(winner.id),
              animation: 'flood 0.9s ease-out both',
            }}
          />
        )}

        {/* vingers */}
        {Object.entries(fingers).map(([k, f]) => {
          const color = colorOf(f.pid)
          const isWin = winner?.id === f.pid
          const gone = phase === 'done' && !isWin
          const name = candidates.find((c) => c.id === f.pid)?.name
          return (
            <div
              key={k}
              className="absolute pointer-events-none"
              style={{
                left: f.x,
                top: f.y,
                transform: `translate(-50%, -50%) scale(${gone ? 0 : isWin ? 1.25 : 1})`,
                opacity: gone ? 0 : 1,
                transition: 'transform .45s, opacity .45s',
              }}
            >
              <div className="relative w-[120px] h-[120px] flex items-center justify-center" style={{ animation: 'fingerin .25s ease-out' }}>
                {/* gloed onder de vinger */}
                <div
                  className="absolute w-[70px] h-[70px] rounded-full"
                  style={{
                    background: color,
                    opacity: 0.35,
                    filter: 'blur(8px)',
                    animation: `fingerpulse ${charging ? 0.3 : 0.9}s ease-in-out infinite`,
                  }}
                />
                {/* draaiend padelracket (de winnaar stopt met draaien) */}
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ animation: isWin ? 'none' : `spin ${charging ? 0.45 : 1.6}s linear infinite` }}
                >
                  <div style={{ animation: `fingerpulse ${charging ? 0.3 : 0.9}s ease-in-out infinite` }}>
                    <MiniRacket color={color} />
                  </div>
                </div>
                <span className="absolute -bottom-6 text-xs font-bold bg-black/50 px-1.5 rounded whitespace-nowrap">{name}</span>
              </div>
            </div>
          )
        })}

        {winner && (
          <div className="absolute inset-x-0 bottom-10 flex flex-col items-center pointer-events-none" style={{ animation: 'fingerin .4s .5s ease-out both' }}>
            <div className="rounded-full ring-4 ring-white">
              <PlayerAvatar player={winner} size={56} />
            </div>
            <span className="mt-2 text-3xl font-black drop-shadow">{winner.name}!</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Opstelling van de wedstrijd ────────────────────────────────────────────
// Zelfde opbouw als op de rondekaart: twee spelers per team, met bijnaam.
function MatchTeam({ team, candidates, nicknames }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col items-center gap-1.5">
      <div className="flex gap-1 justify-center">
        {team.map((p) => (
          <PlayerAvatar key={p.id} player={p} size={36} />
        ))}
      </div>
      <TeamNames
        ids={team.map((p) => p.id)}
        players={candidates}
        nicknames={nicknames}
        className="font-semibold text-sm text-white"
      />
    </div>
  )
}

function MatchUp({ candidates, nicknames, label }) {
  const team = (ps) => ps.map((p) => p.name).join(' / ')
  return (
    <div className="w-full rounded-2xl led-panel p-4">
      {label && <Led as="p" className="text-xs mb-2 text-center block">{label}</Led>}
      {/* lichtkrant met de teams */}
      <div className="flex items-center justify-center gap-2 mb-3 text-sm">
        <Led className="text-right flex-1 min-w-0 truncate">{team(candidates.slice(0, 2))}</Led>
        <span className="text-white/40 font-bold">vs</span>
        <Led className="text-left flex-1 min-w-0 truncate">{team(candidates.slice(2, 4))}</Led>
      </div>
      <div className="flex items-center gap-2">
        <MatchTeam team={candidates.slice(0, 2)} candidates={candidates} nicknames={nicknames} />
        <span className="text-white/40 font-bold shrink-0">vs</span>
        <MatchTeam team={candidates.slice(2, 4)} candidates={candidates} nicknames={nicknames} />
      </div>
    </div>
  )
}

// ─── Hoofdcomponent ─────────────────────────────────────────────────────────
const GAMES = {
  wheel: Wheel,
  twister: Twister,
  finger: FingerPick,
  reaction: ReactionGame,
  stopwatch: StopwatchGame,
  tapsprint: TapSprintGame,
  bomb: BombGame,
  snail: SnailRace,
  quake: QuakeGame,
  cards: CardGame,
  slot: SlotGame,
  suits: SuitGame,
  target: TargetGame,
  bar: BarGame,
  marble: MarbleGame,
  pump: PumpGame,
  balloons: BalloonGame,
  pickup: BallPickGame,
  volcano: VolcanoGame,
  presents: PresentGame,
  bandeja: BandejaGame,
  wallball: WallBallGame,
}

export default function ServerPicker({ candidates, extra, nicknames, roundLabel, weights, autoPick = false, onPicked, onClose }) {
  // serveerbonus voor deze ronde (wie minder vaak serveerde, maakt iets meer kans)
  // (bij elke render gezet, vóór de effects van de spellen; geen opruimen nodig:
  // de gewichten worden alleen binnen de picker gebruikt)
  setLuckWeights(weights)

  // stage: intro (willekeurige game klaar om te starten) | menu (zelf kiezen) | playing | result
  const [stage, setStage] = useState('intro')
  const [method, setMethod] = useState(() => pick(METHODS).id)
  const [result, setResult] = useState(null)
  const [runId, setRunId] = useState(0)
  const decided = useRef(false)
  const resultTimer = useRef(null)

  // Stemmen worden in sommige browsers pas na een moment geladen
  useEffect(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices()
    return () => {
      clearTimeout(resultTimer.current)
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  const callName = (p) => nicknames?.[p.id]?.trim() || p.name

  const handleResult = (p, detail, delay = 1200) => {
    if (decided.current) return
    decided.current = true
    // Fanfare + stem + tril meteen bij de uitslag; het uitslagscherm volgt na
    // een korte pauze zodat je de eindstand van de game nog even ziet.
    // pok-pok (bal op racket) en dan de fanfare
    pok()
    pok(140)
    setTimeout(fanfare, 300)
    announce(callName(p))
    navigator.vibrate?.([100, 50, 100, 50, 300])
    onPicked(p)
    clearTimeout(resultTimer.current)
    resultTimer.current = setTimeout(() => {
      setResult(p)
      setStage('result')
    }, delay)
  }

  const reset = () => {
    clearTimeout(resultTimer.current)
    decided.current = false
    setResult(null)
    setRunId((r) => r + 1)
  }

  // Nieuwe willekeurige game klaarzetten (liefst een andere dan de vorige)
  const newRandom = () => {
    reset()
    setMethod((prev) => pick(METHODS.filter((m) => m.id !== prev)).id)
    setStage('intro')
  }

  const start = (id = method) => {
    primeAudio()
    reset()
    setMethod(id)
    setStage('playing')
  }

  // Geen game: meteen willekeurig iemand aanwijzen
  const direct = () => {
    primeAudio()
    reset()
    setStage('playing')
    setMethod(null)
    handleResult(luckyPick(candidates), '', 0)
  }

  // Automatisch-modus: geen spel, meteen een willekeurige serveerder
  useEffect(() => {
    if (autoPick) direct()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const Game = stage === 'playing' && method ? GAMES[method] : null
  const meta = METHODS.find((m) => m.id === method)
  const smallLink = 'text-sm text-white/50 underline underline-offset-4 py-2 px-3'

  return (
    <div
      className="fixed inset-0 z-[60] bg-gray-900 text-white flex flex-col"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <button
          onClick={stage === 'playing' || stage === 'menu' ? () => { reset(); setStage('intro') } : onClose}
          className="w-11 h-11 -ml-2 flex items-center justify-center text-2xl text-white/70"
          aria-label={stage === 'playing' || stage === 'menu' ? 'Terug' : 'Sluiten'}
        >
          {stage === 'playing' || stage === 'menu' ? '←' : '×'}
        </button>
        {stage === 'playing' && meta ? (
          <h2 className="led-panel rounded-lg px-3 py-1 text-base">
            <span className="mr-1.5">{meta.icon}</span>
            <Led>{meta.label}</Led>
          </h2>
        ) : (
          <h2 className="font-bold text-lg">Wie serveert?</h2>
        )}
        {Game ? (
          <button onClick={direct} className="h-11 px-3 -mr-2 text-sm font-semibold text-white/70">
            Overslaan ⏩
          </button>
        ) : (
          <div className="w-11" />
        )}
      </div>

      <div className="relative flex-1 flex flex-col items-center justify-center px-4 pb-6 overflow-y-auto">
        {/* subtiele padelbaan als achtergrond tijdens een spel */}
        {stage === 'playing' && Game && !meta?.ownCourt && (
          <PadelCourt className="absolute inset-x-2 top-0 bottom-3 pointer-events-none" style={{ opacity: 0.75 }} />
        )}
        {stage === 'result' && result ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <BallConfetti />
            <div className="rounded-full ring-4 ring-primary ring-offset-4 ring-offset-gray-900 animate-bounce">
              <PlayerAvatar player={result} size={120} />
            </div>
            <p className="text-white/70 text-sm uppercase tracking-wide">🎉 De volgende ronde serveert 🎉</p>
            <p className="text-4xl font-extrabold">{result.name}</p>
            {nicknames?.[result.id]?.trim() && nicknames[result.id].trim() !== result.name && (
              <p className="text-xl italic text-white/70">"{nicknames[result.id].trim()}"</p>
            )}
            <div className="flex gap-3 mt-4">
              <button onClick={newRandom} className="px-5 py-3 rounded-full bg-white/10 font-semibold">
                ↻ Opnieuw
              </button>
              <button onClick={onClose} className="btn-primary px-8 py-3 rounded-full">
                Klaar
              </button>
            </div>
          </div>
        ) : Game ? (
          <div className="relative z-10 w-full flex flex-col items-center">
            <Game key={runId} candidates={candidates} extra={extra} onResult={handleResult} />
          </div>
        ) : stage === 'menu' ? (
          <div className="w-full max-w-sm flex flex-col gap-3">
            <p className="text-sm text-white/60 text-center">Kies een spel</p>
            <div className="grid grid-cols-3 gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => { setMethod(m.id); setStage('intro') }}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl px-1 py-3 min-h-[84px] ${
                    m.id === method ? 'bg-primary' : 'bg-white/10 hover:bg-white/15'
                  }`}
                >
                  <span className="text-3xl">{m.icon}</span>
                  <span className="text-xs font-semibold text-center leading-tight">{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : stage === 'intro' && meta ? (
          <div className="w-full max-w-sm flex flex-col items-center text-center gap-3">
            <MatchUp candidates={candidates} nicknames={nicknames} label={roundLabel} />
            {meta.selfStart ? (
              // Spel met eigen startactie (zoals de hendel van de gokkast): geen Start-knop
              (() => {
                const SelfGame = GAMES[method]
                return (
                  <>
                    <h3 className="text-2xl font-extrabold mt-3 mb-1">{meta.icon} {meta.label}</h3>
                    <SelfGame key={runId} candidates={candidates} extra={extra} onResult={handleResult} />
                  </>
                )
              })()
            ) : (
              <>
                <span className="text-8xl leading-none mt-4 mb-1">{meta.icon}</span>
                <h3 className="text-3xl font-extrabold">{meta.label}</h3>
                <button
                  onClick={() => start()}
                  className="btn-primary w-full text-xl py-5 rounded-2xl mt-6 shadow-lg"
                >
                  ▶ Start
                </button>
              </>
            )}
            <div className="flex items-center justify-center gap-1 mt-1">
              <button onClick={() => setStage('menu')} className={smallLink}>
                Kies een ander spel
              </button>
              <span className="text-white/30">·</span>
              <button onClick={direct} className={smallLink}>
                Direct kiezen
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
