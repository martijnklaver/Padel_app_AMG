// Extra minigames voor "Wie serveert?".
import { memo, useState, useEffect, useRef } from 'react'
import PlayerAvatar from '../../shared/PlayerAvatar'
import { COLORS, PadelBall, PadelCourt, TouchZones, beep, boom, countdown, pok, formatSec, luckyIndex, luckyOrder, luckyPick, pick, primeAudio, shuffle, sleep, useGameGuard } from './common'


// ════════════════════════════════════════════════════════════════════════════
// 🎯 Bal in het doel — om de beurt een hoofd met een veeg naar de roos schieten.
// Elke beurt is de bal het hoofd van een andere speler (nooit je eigen), ook
// dat van wie op de bank zit. Wie het dichtst bij het midden komt, serveert.

// Per schutter een ander hoofd als bal: nooit zichzelf, en zo veel mogelijk
// steeds een ander (de bankspeler doet ook mee).
function assignBallHeads(order, extra) {
  const pool = shuffle([...order, ...(extra ? [extra] : [])])
  const used = new Set()
  return order.map((shooter) => {
    const options = pool.filter((p) => p.id !== shooter.id)
    const fresh = options.filter((p) => !used.has(p.id))
    const head = (fresh.length ? fresh : options)[0]
    used.add(head.id)
    return head
  })
}
// ════════════════════════════════════════════════════════════════════════════
const FIELD_H = 430
const BALL = 44
const TARGET_Y = 95

export function TargetGame({ candidates, extra, onResult }) {
  const field = useRef(null)
  const [order] = useState(() => shuffle(candidates))
  const [heads] = useState(() => assignBallHeads(order, extra))
  const [turnIdx, setTurnIdx] = useState(0)
  const [ball, setBall] = useState(null) // {x, y}
  const [flying, setFlying] = useState(false)
  const [shots, setShots] = useState([]) // {player, x, y, dist}
  const [hint, setHint] = useState('')
  const [winner, setWinner] = useState(null)
  const drag = useRef(null)
  const raf = useRef(null)
  const { begin } = useGameGuard()
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const W = () => field.current?.clientWidth ?? 340
  const startPos = () => ({ x: W() / 2, y: FIELD_H - 50 })

  useEffect(() => {
    setBall(startPos())
  }, [])

  const current = order[turnIdx]

  const down = (e) => {
    if (flying || winner || !current) return
    primeAudio()
    e.preventDefault()
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* niet kritiek */ }
    drag.current = { pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }] }
  }
  const move = (e) => {
    if (!drag.current) return
    drag.current.pts.push({ x: e.clientX, y: e.clientY, t: performance.now() })
    if (drag.current.pts.length > 6) drag.current.pts.shift()
  }
  const up = (e) => {
    if (!drag.current) return
    const pts = [...drag.current.pts, { x: e.clientX, y: e.clientY, t: performance.now() }]
    drag.current = null
    const a = pts[0]
    const b = pts[pts.length - 1]
    const dt = Math.max(16, b.t - a.t)
    let vx = (b.x - a.x) / dt
    let vy = (b.y - a.y) / dt
    const speed = Math.hypot(vx, vy)
    if (vy > -0.15 || speed < 0.3) {
      setHint('Veeg harder omhoog! ⬆️')
      return
    }
    // maximale snelheid begrenzen
    const max = 2.2
    if (speed > max) { vx = (vx / speed) * max; vy = (vy / speed) * max }
    setHint('')
    shoot(vx, vy)
  }

  const shoot = (vx0, vy0) => {
    const stale = begin()
    setFlying(true)
    beep(500, 80, 'triangle', 0.08)
    let { x, y } = startPos()
    let vx = vx0
    let vy = vy0
    let last = performance.now()
    const w = W()
    const loop = (now) => {
      if (stale()) return
      const dt = Math.min(32, now - last)
      last = now
      x += vx * dt
      y += vy * dt
      // stuiteren tegen de randen
      if (x < BALL / 2) { x = BALL / 2; vx = -vx * 0.6 }
      if (x > w - BALL / 2) { x = w - BALL / 2; vx = -vx * 0.6 }
      if (y < BALL / 2) { y = BALL / 2; vy = -vy * 0.6 }
      if (y > FIELD_H - BALL / 2) { y = FIELD_H - BALL / 2; vy = -vy * 0.6 }
      // wrijving
      const f = Math.pow(0.9965, dt)
      vx *= f
      vy *= f
      setBall({ x, y })
      if (Math.hypot(vx, vy) > 0.02) raf.current = requestAnimationFrame(loop)
      else landed(x, y, stale)
    }
    raf.current = requestAnimationFrame(loop)
  }

  const landed = async (x, y, stale) => {
    const dist = Math.hypot(x - W() / 2, y - TARGET_Y)
    beep(dist < 25 ? 1320 : 700, 120, 'square', 0.08)
    const next = [...shots, { player: current, head: heads[turnIdx], x, y, dist }]
    setShots(next)
    await sleep(700)
    if (stale()) return
    setFlying(false)
    if (next.length >= order.length) {
      const best = next.reduce((a, b) => (b.dist < a.dist ? b : a))
      setWinner(best.player)
      await sleep(900)
      if (!stale()) onResult(best.player)
      return
    }
    setTurnIdx((i) => i + 1)
    setBall(startPos())
  }

  const w = field.current?.clientWidth ?? 340
  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-xl font-extrabold h-7 text-center">
        {winner ? `🎯 ${winner.name}!` : current ? `${current.name}, schiet ${heads[turnIdx]?.name} naar de roos!` : ''}
      </p>
      <div
        ref={field}
        className="relative w-full max-w-sm rounded-3xl overflow-hidden select-none"
        style={{ height: FIELD_H, background: 'linear-gradient(#1e3a5f, #1e40af)', touchAction: 'none' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { drag.current = null }}
      >
        {/* baanlijnen */}
        <div className="absolute inset-x-6 top-1/2 h-0.5 bg-white/30" />
        {/* doel: roos */}
        {[60, 44, 28, 12].map((r, i) => (
          <div
            key={r}
            className="absolute rounded-full"
            style={{
              width: r * 2, height: r * 2, left: w / 2 - r, top: TARGET_Y - r,
              background: ['#f9fafb', '#ef4444', '#f9fafb', '#ef4444'][i],
            }}
          />
        ))}
        {/* eerdere schoten: dezelfde bal (hoofd van de 5e speler), met de
            kleur en naam van wie hem schoot */}
        {shots.map((s) => {
          const idx = candidates.findIndex((c) => c.id === s.player.id)
          const isWin = winner?.id === s.player.id
          return (
            <div
              key={s.player.id}
              className="absolute flex flex-col items-center"
              style={{ left: s.x - 14, top: s.y - 14, zIndex: isWin ? 6 : 3, opacity: winner && !isWin ? 0.4 : 1 }}
            >
              <div
                className="rounded-full w-7 h-7 flex items-center justify-center"
                style={{ boxShadow: `0 0 0 3px ${isWin ? '#EF7D2D' : COLORS[idx % COLORS.length]}` }}
              >
                <PlayerAvatar player={s.head} size={28} />
              </div>
              <span className="text-xs font-bold text-white bg-black/40 px-1 rounded mt-0.5">{s.player.name}</span>
            </div>
          )
        })}
        {/* de bal: hoofd van de 5e speler */}
        {ball && !winner && (
          <div
            className="absolute rounded-full shadow-xl"
            style={{ left: ball.x - BALL / 2, top: ball.y - BALL / 2, width: BALL, height: BALL, zIndex: 5 }}
          >
            <div className="rounded-full ring-2 ring-white">
              <PlayerAvatar player={heads[turnIdx] ?? heads[0]} size={BALL} />
            </div>
          </div>
        )}
      </div>
      <p className="text-yellow-300 text-sm font-semibold h-5">{hint}</p>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 📏 Raak de lijn — in ieders eigen strook padelbaan stuitert een bal heen en
// weer. Tik op je baan om hem te stoppen. Dichtst bij de servicelijn serveert.
// ════════════════════════════════════════════════════════════════════════════
export function BarGame({ candidates, onResult }) {
  const [pos, setPos] = useState(candidates.map(() => 0))
  const [stops, setStops] = useState({})
  const [winner, setWinner] = useState(null)
  const stopsRef = useRef({})
  const posRef = useRef(candidates.map(() => 0))
  const [speeds] = useState(() => candidates.map(() => 0.0018 + Math.random() * 0.0012))
  const [phases] = useState(() => candidates.map(() => Math.random() * Math.PI * 2))
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    const t0 = performance.now()
    let raf
    const loop = (now) => {
      if (stale()) return
      const t = now - t0
      const p = candidates.map((c, i) =>
        stopsRef.current[c.id] !== undefined ? stopsRef.current[c.id] : Math.sin(t * speeds[i] + phases[i])
      )
      posRef.current = p
      setPos(p)
      if (t > 7000) return finish(stale)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const finish = async (stale) => {
    if (winner) return
    // wie niet stopte, telt met de stand van dat moment
    const final = {}
    candidates.forEach((c, i) => { final[c.id] = stopsRef.current[c.id] ?? posRef.current[i] })
    stopsRef.current = final
    setStops(final)
    const best = candidates.reduce((a, b) => (Math.abs(final[b.id]) < Math.abs(final[a.id]) ? b : a))
    setWinner(best)
    beep(1320, 200, 'square', 0.08)
    await sleep(1000)
    if (!stale()) onResult(best)
  }

  const tap = (p) => {
    if (winner || stopsRef.current[p.id] !== undefined) return
    const i = candidates.findIndex((c) => c.id === p.id)
    stopsRef.current = { ...stopsRef.current, [p.id]: posRef.current[i] }
    setStops(stopsRef.current)
    beep(900, 60)
    if (candidates.every((c) => stopsRef.current[c.id] !== undefined)) finish(begin())
  }

  return (
    <div className="flex flex-col gap-3 w-full max-w-sm select-none" style={{ touchAction: 'none' }}>
      <p className="text-xl font-extrabold h-7 text-center">{winner ? `📏 ${winner.name}!` : 'Stop de bal op de lijn!'}</p>
      {candidates.map((c, i) => {
        const stopped = stops[c.id] !== undefined
        const isWin = winner?.id === c.id
        return (
          <div
            key={c.id}
            onPointerDown={(e) => { e.preventDefault(); primeAudio(); tap(c) }}
            className="relative h-20 rounded-2xl overflow-hidden"
            style={{
              background: '#2f6fd6',
              border: `3px solid ${isWin ? '#EF7D2D' : COLORS[i % COLORS.length]}`,
              opacity: winner && !isWin ? 0.4 : 1,
              touchAction: 'none',
            }}
          >
            {/* strook padelbaan: zijlijnen + servicelijn in het midden */}
            <div className="absolute inset-x-0 bottom-1.5 h-0.5 bg-white/70" />
            <div className="absolute top-0 bottom-1.5 left-1/2 w-1 -translate-x-1/2 bg-white" />
            <div className="absolute top-0 bottom-1.5 left-1/2 w-10 -translate-x-1/2 bg-white/10" />
            <div className="absolute left-2 top-1.5 flex items-center gap-1.5 z-10">
              <PlayerAvatar player={c} size={20} />
              <span className="text-xs font-bold drop-shadow">{c.name}</span>
            </div>
            {/* stuiterende bal; gestopt = ligt stil op de lijn */}
            <div className="absolute bottom-2" style={{ left: `calc(${50 + pos[i] * 45}% - 14px)` }}>
              <div style={{ animation: stopped ? 'none' : 'hop .32s ease-out infinite alternate' }}>
                <PadelBall
                  size={28}
                  style={{ filter: isWin ? 'drop-shadow(0 0 8px #EF7D2D)' : 'drop-shadow(0 3px 3px rgba(0,0,0,.4))' }}
                />
              </div>
            </div>
          </div>
        )
      })}
      <p className="text-center text-white/60 text-sm">Tik op je eigen baan</p>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🔵 Knikkerbaan — vier ballen met spelersfoto's vallen door een pinnenveld en
// rollen een zigzagbaan af. Ze botsen tegen pinnen en tegen elkaar, dus het
// blijft tot het eind onvoorspelbaar. Wie als eerste over de finish rolt, serveert.
// ════════════════════════════════════════════════════════════════════════════
const MB_H = 470
const MB_R = 15 // straal van een knikker
const MB_G = 1150 // zwaartekracht (px/s²)
const MB_FINISH = MB_H - 34
const MB_RAILS = [165, 235, 305, 375] // hoogte waar elke rail begint
const MB_FUNNEL = 52 // opening van de trechter
const MB_DRAG = 0.8 // extra remming voor de koploper (per seconde)
const MB_PUSH = 100 // extra versnelling voor de laatste (px/s²)
const MB_DROP = 34 // hoe veel een rail daalt over zijn lengte
const MB_GAP = 46 // opening aan het einde van een rail
// luiken: op welke rail en tussen welke fracties van de rail
const MB_DOORS = [
  { rail: 1, t1: 0.42, t2: 0.6 },
  { rail: 2, t1: 0.3, t2: 0.48 },
  { rail: 3, t1: 0.45, t2: 0.63 },
]

// voortgang langs de baan: rail-niveau + positie op die rail (voor 'voorop' en de spanning)
function marbleProgress(b, zig, width) {
  const level = zig.findIndex((r) => b.y < Math.max(r.y1, r.y2) + MB_R)
  const lv = level === -1 ? zig.length : level
  const r = zig[Math.min(lv, zig.length - 1)]
  const along = lv < zig.length ? (r.x2 > r.x1 ? b.x : width - b.x) / width : b.y / MB_H
  return lv + along
}

function marbleLayout(W) {
  const zig = MB_RAILS.map((y, i) =>
    i % 2 === 0
      ? { x1: 0, y1: y, x2: W - MB_GAP, y2: y + MB_DROP } // naar rechts aflopend
      : { x1: W, y1: y, x2: MB_GAP, y2: y + MB_DROP } // naar links aflopend
  )
  // trechter: iedereen komt in het midden op de baan, ongeacht waar hij begon
  const funnel = [
    { x1: 0, y1: 105, x2: W / 2 - MB_FUNNEL / 2, y2: 135 },
    { x1: W, y1: 105, x2: W / 2 + MB_FUNNEL / 2, y2: 135 },
  ]
  // luiken: een stuk rail dat af en toe openklapt. Wie er net op rolt, valt
  // een verdieping lager en maakt een flinke inhaalslag.
  const doors = MB_DOORS.map(({ rail, t1, t2 }) => {
    const r = zig[rail]
    const at = (t) => ({ x: r.x1 + (r.x2 - r.x1) * t, y: r.y1 + (r.y2 - r.y1) * t })
    const a = at(t1)
    const b = at(t2)
    return { rail, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  })
  // rails opgeknipt in vaste stukken + luikstukken (door = index van het luik)
  const segs = funnel.map((r) => ({ ...r, door: -1 }))
  zig.forEach((r, i) => {
    const di = doors.findIndex((d) => d.rail === i)
    if (di === -1) return segs.push({ ...r, door: -1 })
    const d = doors[di]
    segs.push({ x1: r.x1, y1: r.y1, x2: d.x1, y2: d.y1, door: -1 })
    segs.push({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, door: di })
    segs.push({ x1: d.x2, y1: d.y2, x2: r.x2, y2: r.y2, door: -1 })
  })
  const rails = [...funnel, ...zig]
  const pegs = []
  // pinnenveld bovenin
  // (ruim genoeg uit elkaar dat een knikker er altijd tussendoor past)
  ;[38, 72].forEach((y, row) => {
    for (let x = row ? 30 : 60; x < W - 12; x += 60) pegs.push({ x, y, r: 5 })
  })
  return { rails, zig, pegs, doors, segs }
}

// punt-tot-lijnstuk botsing: duwt de bal eruit en kaatst hem (zacht) terug
function collideSegment(b, s, e) {
  const dx = s.x2 - s.x1
  const dy = s.y2 - s.y1
  const t = Math.max(0, Math.min(1, ((b.x - s.x1) * dx + (b.y - s.y1) * dy) / (dx * dx + dy * dy)))
  const cx = s.x1 + t * dx
  const cy = s.y1 + t * dy
  return collideCircle(b, cx, cy, 0, e)
}

function collideCircle(b, cx, cy, r, e, jitter = 0) {
  const dx = b.x - cx
  const dy = b.y - cy
  const d = Math.hypot(dx, dy)
  const min = MB_R + r
  if (d >= min || d === 0) return false
  const nx = dx / d
  const ny = dy / d
  b.x = cx + nx * min
  b.y = cy + ny * min
  const vn = b.vx * nx + b.vy * ny
  if (vn < 0) {
    b.vx -= (1 + e) * vn * nx
    b.vy -= (1 + e) * vn * ny
    if (jitter) b.vx += (Math.random() - 0.5) * jitter
  }
  return true
}

export function MarbleGame({ candidates, onResult }) {
  const boardRef = useRef(null)
  const [W, setW] = useState(0)
  const [balls, setBalls] = useState([])
  const [lead, setLead] = useState(null)
  const [doorsOpen, setDoorsOpen] = useState([])
  const [winner, setWinner] = useState(null)
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    const width = boardRef.current?.clientWidth || 340
    setW(width)
    const { zig, pegs, doors, segs } = marbleLayout(width)
    // startposities over de breedte verdeeld. De middelste plekken zijn iets
    // gunstiger: spelers met serveerbonus krijgen die vaker.
    const n = candidates.length
    const slotPref = [...Array(n).keys()].sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2))
    const slotOf = {}
    luckyOrder(candidates).forEach((c, k) => { slotOf[c.id] = slotPref[k] })
    const bs = candidates.map((c) => ({
      id: c.id,
      x: ((slotOf[c.id] + 0.5) / n) * width + (Math.random() - 0.5) * 14,
      y: MB_R + 2,
      vx: (Math.random() - 0.5) * 60,
      vy: 0,
      rot: 0,
      done: false,
    }))
    setBalls(bs.map((b) => ({ ...b })))

    let raf
    let last = null
    const t0 = performance.now()
    let finished = false
    let finishedAt = 0
    let lastClick = 0

    // ── simulatie ──
    let simT = 0
    // elk luik gaat op willekeurige momenten even open
    const doorState = doors.map(() => ({ open: false, next: 1.2 + Math.random() * 2, until: 0 }))
    const step = (dt) => {
      simT += dt
      for (const d of doorState) {
        if (!d.open && simT >= d.next) { d.open = true; d.until = simT + 0.55 + Math.random() * 0.3 }
        if (d.open && simT >= d.until) { d.open = false; d.next = simT + 0.9 + Math.random() * 1.6 }
      }
      // spanning: de koploper rolt iets stroever, de achterste krijgt een duwtje
      const ranked = [...bs].sort((a, b) => marbleProgress(b, zig, width) - marbleProgress(a, zig, width))
      const leaderId = ranked[0].id
      const lastId = ranked[ranked.length - 1].id
      for (const b of bs) {
        if (b.done) continue
        b.vy += MB_G * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        let hit = false
        for (const r of segs) {
          if (r.door !== -1 && doorState[r.door].open) continue
          hit = collideSegment(b, r, 0.25) || hit
        }
        for (const p of pegs) {
          if (collideCircle(b, p.x, p.y, p.r, 0.55, 90)) {
            const now = performance.now()
            if (now - lastClick > 60) {
              beep(1200 + Math.random() * 500, 15, 'triangle', 0.04)
              lastClick = now
            }
          }
        }
        // zijwanden
        if (b.x < MB_R) { b.x = MB_R; b.vx = Math.abs(b.vx) * 0.4 }
        if (b.x > width - MB_R) { b.x = width - MB_R; b.vx = -Math.abs(b.vx) * 0.4 }
        // rolweerstand op een rail
        if (hit) {
          b.vx *= 0.9995
          if (b.id === leaderId) b.vx *= 1 - MB_DRAG * dt
          if (b.id === lastId) b.vx += Math.sign(b.vx) * MB_PUSH * dt
        }
        // maximale snelheid zodat niets door een rail heen schiet
        const sp = Math.hypot(b.vx, b.vy)
        if (sp > 650) { b.vx *= 650 / sp; b.vy *= 650 / sp }
        b.rot += (b.vx * dt) / MB_R
      }
      // knikkers botsen tegen elkaar (gelijke massa)
      for (let i = 0; i < bs.length; i++) {
        for (let j = i + 1; j < bs.length; j++) {
          const a = bs[i]
          const c = bs[j]
          if (a.done || c.done) continue
          const dx = c.x - a.x
          const dy = c.y - a.y
          const d = Math.hypot(dx, dy)
          if (d === 0 || d >= MB_R * 2) continue
          const nx = dx / d
          const ny = dy / d
          const push = (MB_R * 2 - d) / 2
          a.x -= nx * push; a.y -= ny * push
          c.x += nx * push; c.y += ny * push
          const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny
          if (rel > 0) {
            const k = rel * 0.9
            a.vx -= k * nx; a.vy -= k * ny
            c.vx += k * nx; c.vy += k * ny
          }
        }
      }
    }

    const frame = (now) => {
      if (stale()) return
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000)
      last = now
      const sub = 6
      for (let k = 0; k < sub; k++) step(dt / sub)

      // finish
      if (!finished) {
        const over = bs.filter((b) => b.y > MB_FINISH)
        const timeout = now - t0 > 14000
        if (over.length || timeout) {
          finished = true
          finishedAt = now
          const first = (over.length ? over : bs).sort((a, b) => b.y - a.y)[0]
          const w = candidates.find((c) => c.id === first.id)
          setWinner(w)
          beep(1047, 260, 'square', 0.08)
          navigator.vibrate?.([60, 40, 200])
          setTimeout(() => {
            if (!stale()) onResult(w)
          }, 1300)
        }
      }
      // wie ligt er voor? (verst langs de baan: eerst rail-niveau, dan positie op de rail)
      const leader = [...bs].sort((a, b) => marbleProgress(b, zig, width) - marbleProgress(a, zig, width))[0]
      // alleen opnieuw tekenen als er echt iets verandert
      const doorsNow = doorState.map((d) => d.open)
      setDoorsOpen((prev) => (prev.length === doorsNow.length && prev.every((v, k) => v === doorsNow[k]) ? prev : doorsNow))
      setLead(leader.id)
      setBalls(bs.map((b) => ({ ...b })))
      // na de finish nog even doorrollen, daarna stoppen (spaart de batterij)
      if (!finished || now - finishedAt < 1500) raf = requestAnimationFrame(frame)
    }
    const startTimer = setTimeout(() => {
      if (!stale()) raf = requestAnimationFrame(frame)
    }, 500)
    return () => {
      clearTimeout(startTimer)
      cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const layout = W ? marbleLayout(W) : { rails: [], pegs: [], doors: [], segs: [] }
  const leadName = candidates.find((c) => c.id === lead)?.name

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-xl font-extrabold h-7 text-center">
        {winner ? `🏁 ${winner.name}!` : leadName ? `Voorop: ${leadName}` : 'Klaar voor de start…'}
      </p>
      <div
        ref={boardRef}
        className="relative w-full max-w-sm rounded-3xl overflow-hidden"
        style={{ height: MB_H, background: 'linear-gradient(#1e3a5f, #0f172a)' }}
      >
        <svg className="absolute inset-0" width={W} height={MB_H}>
          <defs>
            <linearGradient id="mbRail" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fde68a" />
              <stop offset="1" stopColor="#b45309" />
            </linearGradient>
            <radialGradient id="mbPeg" cx=".35" cy=".35">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#64748b" />
            </radialGradient>
            <pattern id="mbChecker" width="16" height="16" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#fff" />
              <rect x="8" y="8" width="8" height="8" fill="#fff" />
            </pattern>
          </defs>
          {/* finish */}
          <rect x="0" y={MB_FINISH} width={W} height={MB_H - MB_FINISH} fill="#111" />
          <rect x="0" y={MB_FINISH} width={W} height={MB_H - MB_FINISH} fill="url(#mbChecker)" />
          {/* rails: houten goot met een glimrand */}
          {layout.segs.filter((r) => r.door === -1).map((r, i) => (
            <g key={i}>
              <line x1={r.x1} y1={r.y1 + 4} x2={r.x2} y2={r.y2 + 4} stroke="rgba(0,0,0,.45)" strokeWidth="8" strokeLinecap="round" />
              <line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke="url(#mbRail)" strokeWidth="7" strokeLinecap="round" />
            </g>
          ))}
          {/* luiken: rood-wit gestreept, klappen naar beneden open */}
          {layout.doors.map((d, i) => {
            const open = doorsOpen[i]
            const goesRight = d.x2 > d.x1
            return (
              <g
                key={`d${i}`}
                style={{
                  transformOrigin: `${d.x1}px ${d.y1}px`,
                  transform: `rotate(${open ? (goesRight ? 70 : -70) : 0}deg)`,
                  transition: 'transform .15s',
                }}
              >
                <line x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke="#dc2626" strokeWidth="7" strokeLinecap="round" />
                <line x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke="#fff" strokeWidth="7" strokeDasharray="6 6" />
              </g>
            )
          })}
          {layout.pegs.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="url(#mbPeg)" />
          ))}
        </svg>

        {/* knikkers */}
        {balls.map((b) => {
          const idx = candidates.findIndex((c) => c.id === b.id)
          const c = candidates[idx]
          const isWin = winner?.id === b.id
          const isLead = !winner && lead === b.id
          return (
            <div
              key={b.id}
              className="absolute left-0 top-0 rounded-full"
              style={{
                transform: `translate3d(${b.x - MB_R}px, ${b.y - MB_R}px, 0)`,
                willChange: 'transform',
                width: MB_R * 2,
                height: MB_R * 2,
                boxShadow: `0 0 0 3px ${COLORS[idx % COLORS.length]}${isWin || isLead ? ', 0 0 14px 4px rgba(253,224,71,.8)' : ''}`,
                zIndex: isLead || isWin ? 3 : 2,
              }}
            >
              <div className="w-full h-full rounded-full overflow-hidden" style={{ transform: `rotate(${b.rot}rad)` }}>
                <PlayerAvatar player={c} size={MB_R * 2} />
              </div>
              {(isLead || isWin) && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-sm">👑</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🎈 Ballonnen — vier ballonnen met foto's. Pijltjes laten ze één voor één
// knallen. De laatste ballon serveert.
// ════════════════════════════════════════════════════════════════════════════
export function BalloonGame({ candidates, onResult }) {
  const [popped, setPopped] = useState({})
  const [dart, setDart] = useState(null) // {to: idx, flying}
  const [winner, setWinner] = useState(null)
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    ;(async () => {
      const w = luckyPick(candidates)
      const losers = shuffle(candidates.filter((c) => c.id !== w.id))
      await sleep(900)
      for (const l of losers) {
        if (stale()) return
        const idx = candidates.findIndex((c) => c.id === l.id)
        setDart({ to: idx, flying: false })
        await sleep(30)
        setDart({ to: idx, flying: true })
        beep(1400, 60, 'triangle', 0.05)
        await sleep(450)
        if (stale()) return
        boom()
        setPopped((p) => ({ ...p, [l.id]: true }))
        setDart(null)
        await sleep(550)
      }
      setWinner(w)
      await sleep(900)
      if (!stale()) onResult(w)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-xl font-extrabold h-7">{winner ? `🎈 ${winner.name}!` : 'Pas op voor de pijltjes…'}</p>
      <div className="relative w-full max-w-sm h-[420px]">
        <div className="grid grid-cols-2 gap-y-6 h-full">
          {candidates.map((c, i) => {
            const gone = popped[c.id]
            const isWin = winner?.id === c.id
            return (
              <div key={c.id} className="flex flex-col items-center justify-start pt-2">
                <div
                  className="relative flex flex-col items-center"
                  style={{
                    animation: gone ? 'none' : `bob ${1.6 + i * 0.2}s ease-in-out infinite`,
                    transform: isWin ? 'scale(1.15)' : 'none',
                    transition: 'transform .4s',
                  }}
                >
                  {gone ? (
                    <div className="h-[118px] w-[92px] flex items-center justify-center">
                      <span className="text-5xl" style={{ animation: 'dust 0.8s ease-out forwards' }}>💥</span>
                    </div>
                  ) : (
                    <div
                      className="relative w-[92px] h-[110px] flex items-center justify-center"
                      style={{
                        borderRadius: '50% 50% 48% 48% / 55% 55% 45% 45%',
                        background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,.55), ${isWin ? '#EF7D2D' : COLORS[i % COLORS.length]} 45%)`,
                        boxShadow: '0 8px 18px rgba(0,0,0,.35)',
                      }}
                    >
                      <div className="rounded-full ring-2 ring-white/80">
                        <PlayerAvatar player={c} size={46} />
                      </div>
                      <div
                        className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0"
                        style={{ borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: `9px solid ${isWin ? '#EF7D2D' : COLORS[i % COLORS.length]}` }}
                      />
                    </div>
                  )}
                  {/* touwtje (of gevallen foto) */}
                  {gone ? (
                    <div style={{ transform: 'translateY(40px) rotate(25deg)', opacity: 0.6 }}>
                      <PlayerAvatar player={c} size={30} />
                    </div>
                  ) : (
                    <svg width="20" height="60" className="-mt-0.5">
                      <path d="M10 0 Q 2 15 10 30 T 10 60" stroke="#e5e7eb" strokeWidth="1.5" fill="none" />
                    </svg>
                  )}
                </div>
                <span className={`text-sm font-bold mt-1 ${gone ? 'line-through text-white/40' : ''}`}>{c.name}</span>
              </div>
            )
          })}
        </div>
        {/* pijltje vliegt van onder naar de ballon */}
        {dart && (
          <div
            className="absolute text-3xl"
            style={{
              left: dart.flying ? `${(dart.to % 2) * 50 + 25}%` : '50%',
              top: dart.flying ? `${Math.floor(dart.to / 2) * 50 + 14}%` : '105%',
              transform: 'translate(-50%, -50%) rotate(-45deg)',
              transition: dart.flying ? 'left .42s ease-in, top .42s ease-in' : 'none',
              zIndex: 10,
            }}
          >
            🗡️
          </div>
        )}
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🧺 Ballen rapen — een ballenmand vol padelballen; vier ballen hebben een naam.
// Een hand zweeft boven de mand, twijfelt boven een paar ballen (en duikt soms
// al half), grijpt dan met open hand de echte bal en trekt hem eruit.
// ════════════════════════════════════════════════════════════════════════════
// vier plekken verspreid door de mand (procent van het speelveld)
const PICK_SLOTS = [
  { x: 23, y: 66 },
  { x: 42, y: 58 },
  { x: 60, y: 71 },
  { x: 78, y: 60 },
]
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

// Route van de hand: [x, y, duur in ms vanaf het vorige punt, vorm]
function handRoute(slots, target) {
  const route = [[50, 8, 0, 'hover']]
  // elke keer anders: soms meteen raak, soms één of twee keer twijfelen,
  // en per twijfel soms een halve duik naar de verkeerde bal
  const r = Math.random()
  const nDecoys = r < 0.25 ? 0 : r < 0.65 ? 1 : 2
  const decoys = shuffle(slots.map((_, i) => i).filter((i) => i !== target)).slice(0, nDecoys)
  decoys.forEach((d) => {
    const s = slots[d]
    route.push([s.x, 22, 520 + Math.random() * 200, 'hover']) // erheen zweven
    if (Math.random() < 0.5) route.push([s.x, s.y - 24, 330, 'open'], [s.x, 24, 300, 'hover']) // halve duik en terug
    else route.push([s.x + (Math.random() < 0.5 ? -3 : 3), 20, 380 + Math.random() * 200, 'hover']) // even stilhangen
  })
  // zonder twijfel eerst even rustig boven de mand zweven
  if (!nDecoys) route.push([50 + (Math.random() - 0.5) * 30, 16, 700, 'hover'])
  const t = slots[target]
  route.push([t.x, 20, 600, 'hover']) // naar de echte bal
  route.push([t.x, t.y - 22, 260, 'open']) // open hand, iets boven de bal…
  route.push([t.x, t.y - 11, 220, 'open']) // …en erop
  route.push([t.x, t.y - 11, 160, 'grab']) // knijpen
  route.push([t.x, -30, 950, 'lift']) // omhoog met de bal
  return route
}

const FillerBalls = memo(function FillerBalls({ filler }) {
  return filler.map((f, i) => (
    <div key={i} className="absolute" style={{ left: `${f.x}%`, top: `${f.y}%`, transform: 'translate(-50%, -50%)', opacity: 0.85 }}>
      <PadelBall size={f.s} />
    </div>
  ))
})

export function BallPickGame({ candidates, onResult }) {
  const [slots] = useState(() => shuffle(PICK_SLOTS).slice(0, candidates.length))
  const [filler] = useState(() =>
    Array.from({ length: 18 }, () => ({ x: 18 + Math.random() * 64, y: 52 + Math.random() * 30, s: 24 + Math.random() * 10 }))
  )
  const [hand, setHand] = useState({ x: 50, y: 8, form: 'hover', tilt: 0 })
  const [caught, setCaught] = useState(null)
  const [winner, setWinner] = useState(null)
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    const ti = luckyIndex(candidates)
    const route = handRoute(slots, ti)
    // absolute starttijden van elk routepunt
    const at = []
    route.reduce((acc, p, i) => { at[i] = acc + p[2]; return at[i] }, 0)
    const total = at[at.length - 1]
    let raf
    let t0 = null
    let grabbed = false
    let done = false
    let lastX = 50
    const frame = (now) => {
      if (stale()) return
      if (t0 === null) t0 = now
      const t = Math.min(total, now - t0)
      let i = at.findIndex((v) => v >= t)
      if (i <= 0) i = 1
      const [x0, y0] = route[i - 1]
      const [x1, y1, dur, form] = route[i]
      const f = dur ? easeInOut(Math.min(1, (t - at[i - 1]) / dur)) : 1
      // klein beetje zweven/trillen zolang de hand zoekt
      const wobble = form === 'hover' ? Math.sin(now / 160) * 0.8 : 0
      const x = x0 + (x1 - x0) * f
      const y = y0 + (y1 - y0) * f + wobble
      const tilt = Math.max(-18, Math.min(18, (x - lastX) * 9)) // kantelen in de beweegrichting
      lastX = x
      setHand({ x, y, form, tilt })
      if (!grabbed && (form === 'grab' || form === 'lift')) {
        grabbed = true
        setCaught(ti)
        beep(900, 90, 'square', 0.07)
        navigator.vibrate?.(30)
      }
      if (t >= total && !done) {
        done = true
        setWinner(candidates[ti])
        setTimeout(() => { if (!stale()) onResult(candidates[ti]) }, 900)
        return
      }
      raf = requestAnimationFrame(frame)
    }
    const start = setTimeout(() => { if (!stale()) raf = requestAnimationFrame(frame) }, 400)
    return () => {
      clearTimeout(start)
      cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const emoji = hand.form === 'hover' ? '🫳' : hand.form === 'open' ? '🖐️' : '✊'
  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-xl font-extrabold h-7">{winner ? `🧺 ${winner.name}!` : 'Welke bal wordt er gepakt?'}</p>
      <div className="relative w-full max-w-sm h-[420px] rounded-3xl overflow-hidden" style={{ background: 'linear-gradient(#1e3a8a, #2f6fd6)' }}>
        {/* baanlijnen op de achtergrond */}
        <div className="absolute inset-x-0 top-[30%] h-0.5 bg-white/40" />
        <div className="absolute top-[30%] bottom-0 left-1/2 w-0.5 bg-white/30" />

        {/* ballenmand: metalen gaas */}
        <div
          className="absolute left-[10%] right-[10%] top-[44%] bottom-[6%] rounded-b-[36px] rounded-t-lg"
          style={{
            border: '4px solid #cbd5e1',
            background:
              'repeating-linear-gradient(90deg, rgba(203,213,225,.55) 0 2px, transparent 2px 22px), repeating-linear-gradient(0deg, rgba(203,213,225,.55) 0 2px, transparent 2px 22px), rgba(15,23,42,.35)',
          }}
        />
        {/* naamloze ballen in de mand (vaste tekening, niet per frame) */}
        <FillerBalls filler={filler} />
        {/* de vier ballen met namen */}
        {candidates.map((c, i) => {
          const slot = slots[i]
          const taken = caught === i
          const isWin = winner?.id === c.id
          // de gegrepen bal hangt in de hand en wiebelt een beetje mee
          const left = taken ? hand.x : slot.x
          const top = taken ? hand.y + 11 : slot.y
          return (
            <div
              key={c.id}
              className="absolute flex flex-col items-center"
              style={{
                left: `${left}%`,
                top: `${top}%`,
                transform: `translate(-50%, -50%) rotate(${taken ? hand.tilt * 0.6 : 0}deg)`,
                zIndex: taken ? 6 : 3,
                opacity: winner && !isWin ? 0.5 : 1,
                animation: taken ? 'none' : `bob ${1.4 + i * 0.25}s ease-in-out infinite`,
              }}
            >
              <PadelBall size={50} style={{ filter: isWin || taken ? 'drop-shadow(0 0 10px #EF7D2D)' : 'drop-shadow(0 3px 4px rgba(0,0,0,.45))' }} />
              <span
                className="text-xs font-bold px-1.5 rounded-full text-white -mt-1"
                style={{ background: isWin ? '#EF7D2D' : COLORS[i % COLORS.length] }}
              >
                {c.name}
              </span>
            </div>
          )
        })}
        {/* schaduw van de hand op de ballen */}
        <div
          className="absolute rounded-full bg-black/30"
          style={{ left: `${hand.x}%`, top: '58%', width: 46, height: 14, transform: 'translate(-50%, -50%)', filter: 'blur(3px)', opacity: hand.y > 0 ? 0.3 + (hand.y / 60) * 0.5 : 0, zIndex: 2 }}
        />
        {/* de hand */}
        <div
          className="absolute text-5xl"
          style={{
            left: `${hand.x}%`,
            top: `${hand.y}%`,
            transform: `translate(-50%, -50%) rotate(${hand.tilt}deg) scale(${hand.form === 'grab' ? 0.88 : 1})`,
            zIndex: 7,
          }}
        >
          {emoji}
        </div>
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🌋 Vulkaan — iedereen staat op een eigen eiland, allemaal even hoog. De
// vulkaan barst uit: lavastromen vloeien de helling af, lavabommen vliegen
// rond en de lavazee stijgt. Eilanden zakken één voor één gloeiend weg.
// ════════════════════════════════════════════════════════════════════════════
const LAVA_STREAMS = [
  'M165 114 C150 150 160 180 135 215 S 110 270 92 330',
  'M195 114 C205 160 195 190 222 225 S 250 280 266 330',
  'M180 116 C183 160 171 200 182 250 S 177 300 180 335',
]

const makeBombs = () =>
  Array.from({ length: 9 }, () => ({
    dx: (Math.random() - 0.5) * 340,
    up: -(90 + Math.random() * 120),
    down: 220 + Math.random() * 90,
    dur: 1 + Math.random() * 0.6,
    delay: Math.random() * 0.35,
    size: 8 + Math.random() * 8,
  }))

export function VolcanoGame({ candidates, onResult }) {
  const [sunk, setSunk] = useState({})
  const [lava, setLava] = useState(8)
  const [erupt, setErupt] = useState(false)
  const [bombs, setBombs] = useState({ id: 0, list: [] })
  const [shaking, setShaking] = useState(false)
  const [wobble, setWobble] = useState(null)
  const [winner, setWinner] = useState(null)
  const [embers] = useState(() =>
    Array.from({ length: 16 }, () => ({
      x: Math.random() * 100,
      dur: 2 + Math.random() * 2.5,
      delay: Math.random() * 3,
      size: 2 + Math.random() * 3,
    }))
  )
  const [bubbles] = useState(() =>
    Array.from({ length: 7 }, () => ({ x: 5 + Math.random() * 90, y: 20 + Math.random() * 50, dur: 1.4 + Math.random() * 1.6, delay: Math.random() * 2 }))
  )
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    const blast = async () => {
      setBombs((b) => ({ id: b.id + 1, list: makeBombs() }))
      setShaking(true)
      boom()
      await sleep(450)
      setShaking(false)
    }
    ;(async () => {
      await sleep(700)
      if (stale()) return
      setErupt(true)
      navigator.vibrate?.([150, 80, 300])
      blast()
      const w = luckyPick(candidates)
      const losers = shuffle(candidates.filter((c) => c.id !== w.id))
      let level = 8
      const gone = new Set()
      await sleep(1000)
      for (const l of losers) {
        if (stale()) return
        // spanning: een willekeurig eiland (soms een overlevende) wiebelt eerst
        setWobble(pick(candidates.filter((c) => !gone.has(c.id))).id)
        await sleep(450)
        setWobble(l.id)
        await sleep(500)
        if (stale()) return
        level += 6
        setLava(level)
        blast()
        gone.add(l.id)
        setSunk((s) => ({ ...s, [l.id]: true }))
        setWobble(null)
        await sleep(700)
      }
      setErupt(false)
      setWinner(w)
      await sleep(1000)
      if (!stale()) onResult(w)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const flowing = erupt || !!winner
  const cooled = !!winner

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-xl font-extrabold h-7">
        {winner ? `🏝️ ${winner.name} overleeft!` : erupt ? '🌋 UITBARSTING!' : 'Rustig op het eiland…'}
      </p>
      <div
        className="relative w-full max-w-sm h-[420px] rounded-3xl overflow-hidden"
        style={{
          background: erupt
            ? 'linear-gradient(#1c0a05, #7c2d12 45%, #9a3412)'
            : 'linear-gradient(#0f172a, #3b1d13 55%, #7c2d12)',
          transition: 'background 1s',
          animation: shaking ? 'quake 0.12s linear infinite' : 'none',
        }}
      >
        {/* sterren */}
        {!erupt &&
          [12, 30, 55, 72, 88, 20, 64].map((x, i) => (
            <span key={i} className="absolute w-0.5 h-0.5 bg-white rounded-full opacity-70" style={{ left: `${x}%`, top: `${4 + ((i * 7) % 18)}%` }} />
          ))}

        {/* rook uit de krater */}
        {[0, 1, 2, 3].map((k) => (
          <div
            key={k}
            className="absolute rounded-full"
            style={{
              left: 'calc(50% - 22px)',
              top: '10%',
              width: 44,
              height: 44,
              background: erupt ? 'rgba(68,64,60,.9)' : 'rgba(168,162,158,.5)',
              filter: 'blur(4px)',
              '--sx': `${(k % 2 ? 1 : -1) * (15 + k * 8)}px`,
              animation: `smoke ${erupt ? 1.8 : 3.2}s ${k * 0.7}s ease-out infinite`,
            }}
          />
        ))}

        {/* vulkaan */}
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 360 420" preserveAspectRatio="xMidYMax slice">
          <defs>
            <linearGradient id="vRock" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#57534e" />
              <stop offset="1" stopColor="#1c1917" />
            </linearGradient>
            <radialGradient id="vGlow">
              <stop offset="0" stopColor="#fef08a" />
              <stop offset=".35" stopColor="#f97316" stopOpacity=".9" />
              <stop offset="1" stopColor="#f97316" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g transform="translate(0,-45)">
          {/* bergen op de achtergrond */}
          <path d="M0 260 L55 205 L105 240 L160 195 L235 245 L300 200 L360 245 V480 H0 Z" fill="#1c1917" opacity=".55" />
          {/* gloed boven de krater */}
          <ellipse
            cx="180"
            cy="108"
            rx={erupt ? 95 : 45}
            ry={erupt ? 70 : 25}
            fill="url(#vGlow)"
            style={{ transition: 'all .6s', animation: 'craterglow 1.2s ease-in-out infinite' }}
          />
          {/* kegel */}
          <path d="M20 340 C75 305 118 205 150 113 Q180 103 210 113 C242 205 285 305 340 340 L 360 480 H 0 Z" fill="url(#vRock)" />
          <path d="M150 113 C135 170 110 240 70 320" stroke="#78716c" strokeWidth="2" fill="none" opacity=".4" />
          <path d="M215 125 C230 190 255 250 300 325" stroke="#0c0a09" strokeWidth="3" fill="none" opacity=".4" />
          {/* krater */}
          <ellipse cx="180" cy="113" rx="30" ry="7" fill={erupt ? '#fde047' : '#ea580c'} style={{ transition: 'fill .4s' }} />
          {/* lavastromen langs de helling */}
          {flowing &&
            LAVA_STREAMS.map((d, i) => (
              <g key={i} style={{ filter: cooled ? 'grayscale(.7) brightness(.6)' : 'none', transition: 'filter 1s' }}>
                <path
                  d={d}
                  pathLength="100"
                  stroke="#7f1d1d"
                  strokeWidth="13"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray="100"
                  style={{ animation: `lavareveal 1.6s ${i * 0.25}s ease-out both` }}
                />
                <path
                  d={d}
                  pathLength="100"
                  stroke="#f97316"
                  strokeWidth="8"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray="100"
                  style={{ animation: `lavareveal 1.6s ${i * 0.25}s ease-out both`, filter: 'drop-shadow(0 0 4px #f97316)' }}
                />
                <path
                  d={d}
                  stroke="#fde68a"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray="5 16"
                  style={{ opacity: 0, animation: `lavaflow ${cooled ? 2.5 : 0.7}s linear infinite, fadein .4s ${1.4 + i * 0.25}s forwards` }}
                />
              </g>
            ))}
          </g>
        </svg>

        {/* lavabommen: elk een eigen boog */}
        {bombs.list.map((b, i) => (
          <div
            key={`${bombs.id}-${i}`}
            className="absolute"
            style={{ left: '50%', top: '16%', zIndex: 6, '--dx': `${b.dx}px`, animation: `bombx ${b.dur}s ${b.delay}s linear both` }}
          >
            <div
              className="rounded-full"
              style={{
                width: b.size,
                height: b.size,
                background: 'radial-gradient(circle at 35% 35%, #fef9c3, #f97316 50%, #991b1b)',
                boxShadow: '0 0 10px 3px rgba(249,115,22,.8)',
                '--up': `${b.up}px`,
                '--down': `${b.down}px`,
                animation: `bomby ${b.dur}s ${b.delay}s both`,
              }}
            />
          </div>
        ))}

        {/* eilanden */}
        <div className="absolute inset-x-0 bottom-0 flex justify-around items-end px-1" style={{ height: '60%' }}>
          {candidates.map((c) => {
            const down = sunk[c.id]
            const isWin = winner?.id === c.id
            const scared = wobble === c.id
            const hot = scared || down
            return (
              <div key={c.id} className="relative flex flex-col items-center">
                {/* stoomwolkjes waar het eiland in de lava verdwijnt */}
                {down &&
                  [0, 1, 2].map((k) => (
                    <span
                      key={k}
                      className="absolute rounded-full bg-white/70"
                      style={{
                        width: 26,
                        height: 26,
                        bottom: 112,
                        left: `calc(50% + ${(k - 1) * 18}px - 13px)`,
                        filter: 'blur(3px)',
                        zIndex: 6,
                        animation: `steam 1.3s ${k * 0.15}s ease-out both`,
                      }}
                    />
                  ))}
                <div
                  className="flex flex-col items-center"
                  style={{
                    transform: down ? 'translateY(330px) rotate(14deg)' : 'none',
                    transition: 'transform 1s ease-in',
                    animation: scared ? 'quake 0.15s linear infinite' : 'none',
                  }}
                >
                  <span className="text-xs font-bold mb-1 bg-black/50 px-1.5 rounded">{c.name}</span>
                  <div className="relative">
                    {scared && <span className="absolute -top-12 left-1/2 -translate-x-1/2 text-xl">😱</span>}
                    {isWin && <span className="absolute -top-14 left-1/2 -translate-x-1/2 text-2xl animate-bounce">🏆</span>}
                    <div className={`rounded-full ring-2 ${isWin ? 'ring-yellow-300' : 'ring-white'}`}>
                      <PlayerAvatar player={c} size={34} />
                    </div>
                  </div>
                  <svg width="30" height="20" viewBox="0 0 30 20" className="-mt-0.5 overflow-visible">
                    <g stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
                      <line x1="15" y1="0" x2="15" y2="10" />
                      <line x1="15" y1="4" x2={isWin || scared ? 5 : 8} y2={isWin || scared ? -3 : 10} />
                      <line x1="15" y1="4" x2={isWin || scared ? 25 : 22} y2={isWin || scared ? -3 : 10} />
                      <line x1="15" y1="10" x2="9" y2="20" />
                      <line x1="15" y1="10" x2="21" y2="20" />
                    </g>
                  </svg>
                  {/* rotseiland met gras, gloeiende scheuren als het heet wordt */}
                  <svg width="78" height="58" viewBox="0 0 78 58" className="-mt-1">
                    <path d="M3 18 Q9 6 21 8 Q30 0 42 5 Q56 2 64 10 Q76 12 75 20 L64 58 H14 Z" fill="#57534e" />
                    <path d="M3 18 Q9 6 21 8 Q30 0 42 5 Q56 2 64 10 Q76 12 75 20 Q58 15 40 18 Q20 14 3 18 Z" fill={hot ? '#a16207' : '#65a30d'} style={{ transition: 'fill .4s' }} />
                    <path
                      d="M18 26 L27 36 L22 47 M52 25 L47 37 L55 49 M38 30 L40 42"
                      stroke="#fb923c"
                      strokeWidth="2.5"
                      fill="none"
                      strokeLinecap="round"
                      style={{ opacity: hot ? 1 : 0, transition: 'opacity .3s', filter: 'drop-shadow(0 0 3px #f97316)' }}
                    />
                  </svg>
                  {/* rotspilaar tot in de lavazee */}
                  <div
                    className="-mt-1 w-[52px] h-[112px]"
                    style={{
                      background: 'linear-gradient(90deg, #292524, #57534e 45%, #1c1917)',
                      clipPath: 'polygon(4% 0, 96% 0, 82% 100%, 18% 100%)',
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>

        {/* lavazee: golvend oppervlak, kolkende vlekken, bubbels en vonken */}
        <div
          className="absolute inset-x-0 bottom-0"
          style={{
            height: `${lava}%`,
            transition: 'height 0.9s ease-out, filter 1s',
            zIndex: 5,
            filter: cooled ? 'saturate(.6) brightness(.55)' : 'none',
          }}
        >
          <div className="absolute inset-x-0 -top-3 h-4 overflow-hidden">
            <svg className="absolute top-0 left-0 h-full" style={{ width: '200%', animation: 'lavawave 2.4s linear infinite' }} viewBox="0 0 200 16" preserveAspectRatio="none">
              <path d="M0 8 Q12.5 0 25 8 T50 8 T75 8 T100 8 T125 8 T150 8 T175 8 T200 8 V16 H0 Z" fill="#fb923c" />
            </svg>
          </div>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 30% 40%, rgba(254,240,138,.55) 0 18%, transparent 30%), radial-gradient(ellipse at 70% 60%, rgba(254,215,170,.4) 0 14%, transparent 26%), linear-gradient(#fb923c, #ea580c 18%, #b91c1c 60%, #450a0a)',
              backgroundSize: '110px 60px, 80px 50px, 100% 100%',
              backgroundRepeat: 'repeat, repeat, no-repeat',
              boxShadow: '0 -10px 30px rgba(251,146,60,.6)',
              animation: `lavaswirl ${cooled ? 12 : 4}s linear infinite`,
            }}
          />
          {bubbles.map((b, i) => (
            <span
              key={i}
              className="absolute rounded-full border-2 border-yellow-200"
              style={{ left: `${b.x}%`, top: `${b.y}%`, width: 10, height: 10, background: 'rgba(253,224,71,.5)', animation: `bubble ${b.dur}s ${b.delay}s ease-out infinite` }}
            />
          ))}
          {!cooled &&
            embers.map((e, i) => (
              <span
                key={i}
                className="absolute rounded-full bg-yellow-300"
                style={{
                  left: `${e.x}%`,
                  top: 0,
                  width: e.size,
                  height: e.size,
                  boxShadow: '0 0 6px 2px rgba(251,146,60,.9)',
                  animation: `ember ${e.dur}s ${e.delay}s ease-out infinite`,
                }}
              />
            ))}
        </div>
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🎁 Cadeautjes — om de beurt een cadeau kiezen. Daarna gaan ze één voor één
// open (allemaal troep), als laatste het cadeau met het gouden racket.
// ════════════════════════════════════════════════════════════════════════════
const DUDS = ['🧦', '🍅', '🐟', '🧻', '🪨', '🥾', '🦴', '🗑️']
const WRAP = ['#dc2626', '#2563eb', '#16a34a', '#9333ea']
const REVEAL_MS = 5000 // hele uitpak-animatie

// Gouden padelracket (svg)
function GoldRacket({ size = 64 }) {
  const holes = []
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const x = 50 + col * 9 + (row % 2 ? 4.5 : 0)
      const y = 38 + row * 10
      if (((x - 50) / 22) ** 2 + ((y - 38) / 27) ** 2 <= 1) holes.push([x, y])
    }
  }
  return (
    <svg width={size} height={size * 1.35} viewBox="0 0 100 135" style={{ filter: 'drop-shadow(0 0 10px rgba(253,224,71,.9))' }}>
      <defs>
        <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset=".5" stopColor="#eab308" />
          <stop offset="1" stopColor="#a16207" />
        </linearGradient>
      </defs>
      <path d="M 28 62 L 44 92 L 56 92 L 72 62 L 60 68 L 50 82 L 40 68 Z" fill="url(#goldGrad)" stroke="#713f12" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="50" cy="38" rx="32" ry="37" fill="url(#goldGrad)" stroke="#713f12" strokeWidth="3" />
      {holes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#854d0e" />)}
      <rect x="43" y="90" width="14" height="42" rx="5" fill="#a16207" stroke="#713f12" strokeWidth="2" />
      {[100, 110, 120].map((y) => <line key={y} x1="44" y1={y} x2="56" y2={y + 4} stroke="#713f12" strokeWidth="2" />)}
    </svg>
  )
}

export function PresentGame({ candidates, onResult }) {
  const [order] = useState(() => shuffle(candidates))
  const [owners, setOwners] = useState({}) // giftIdx -> player
  const [opened, setOpened] = useState([]) // giftIdx's die al open zijn, in volgorde
  const [revealing, setRevealing] = useState(false)
  const [goldIdx, setGoldIdx] = useState(null) // pas bekend bij het uitpakken
  const [duds] = useState(() => shuffle(DUDS))
  const { begin } = useGameGuard()

  const turn = order.find((c) => !Object.values(owners).some((o) => o.id === c.id))
  const done = opened.includes(goldIdx)
  const lastDud = opened.length > 0 && !done ? opened[opened.length - 1] : null

  const choose = async (idx) => {
    if (revealing || owners[idx] || !turn) return
    primeAudio()
    beep(700, 70)
    const next = { ...owners, [idx]: turn }
    setOwners(next)
    if (Object.keys(next).length !== candidates.length) return

    // Uitpakken: eerst alle troep in willekeurige volgorde, het gouden racket als laatste
    const stale = begin()
    const lucky = luckyPick(Object.values(next))
    const gi = Number(Object.keys(next).find((k) => next[k].id === lucky.id))
    setGoldIdx(gi)
    setRevealing(true)
    const seq = [...shuffle(candidates.map((_, i) => i).filter((i) => i !== gi)), gi]
    const step = (REVEAL_MS - 600) / seq.length
    await sleep(400)
    for (let k = 0; k < seq.length; k++) {
      const isGold = seq[k] === gi
      // laatste cadeau: iets langer spanning (de doos trilt dan)
      await sleep(isGold ? step * 0.9 : step * 0.6)
      if (stale()) return
      setOpened((o) => [...o, seq[k]])
      if (isGold) beep(1047, 260, 'square', 0.09)
      else beep(220 - k * 30, 160, 'sawtooth', 0.06)
      if (!isGold) await sleep(step * 0.4)
    }
    await sleep(200)
    if (!stale()) onResult(next[gi])
  }

  const ownerName = (idx) => owners[idx]?.name
  const headline = !revealing
    ? turn ? `${turn.name}, kies een cadeautje!` : ''
    : done
    ? `🏆 ${ownerName(goldIdx)} heeft het gouden racket!`
    : lastDud !== null
    ? `${ownerName(lastDud)}: ${duds[lastDud]} troep!`
    : 'Uitpakken…'
  const lastOneLeft = revealing && !done && opened.length === candidates.length - 1

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      <p className="text-xl font-extrabold min-h-7 text-center">{headline}</p>
      <div className="grid grid-cols-2 gap-5 w-full max-w-xs">
        {candidates.map((_, idx) => {
          const owner = owners[idx]
          const isGold = idx === goldIdx
          const open = opened.includes(idx)
          return (
            <button key={idx} onClick={() => choose(idx)} className="relative aspect-square">
              {/* inhoud */}
              <div
                className="absolute inset-0 flex flex-col items-center justify-center"
                style={{
                  opacity: open ? (isGold || !done ? 1 : 0.45) : 0,
                  transform: open ? (isGold ? 'translateY(-14px) scale(1.15)' : 'translateY(-6px)') : 'scale(.5)',
                  transition: 'all .45s .15s',
                  zIndex: 2,
                }}
              >
                {isGold ? <GoldRacket size={58} /> : <span className="text-6xl">{duds[idx]}</span>}
              </div>
              {/* doos */}
              <div
                className="absolute inset-x-2 bottom-2 top-8 rounded-xl"
                style={{
                  background: WRAP[idx % WRAP.length],
                  opacity: open ? 0.25 : 1,
                  transition: 'opacity .45s',
                  boxShadow: owner ? `0 0 0 4px ${COLORS[candidates.findIndex((c) => c.id === owner.id) % COLORS.length]}` : 'none',
                  animation: lastOneLeft && isGold ? 'quake .25s infinite' : 'none',
                }}
              >
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-3 bg-yellow-300" />
              </div>
              {/* deksel */}
              <div
                className="absolute inset-x-0 top-4 h-6 rounded-lg"
                style={{
                  background: WRAP[idx % WRAP.length],
                  filter: 'brightness(1.15)',
                  transform: open ? 'translateY(-70px) rotate(-35deg)' : 'none',
                  opacity: open ? 0 : 1,
                  transition: 'transform .45s, opacity .45s .25s',
                }}
              >
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-3 bg-yellow-300" />
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl">🎀</span>
              </div>
              {owner && (
                <span className={`absolute -bottom-5 left-0 right-0 text-center text-sm font-bold ${open && !isGold ? 'line-through opacity-50' : ''}`}>
                  {owner.name}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🔝 Bandeja — in ieders vak komt dezelfde lob omhoog. Tik precies op het
// hoogste punt om hem weg te slaan. Wie het dichtst bij het hoogste punt tikt,
// serveert. Niet getikt voor de bal landt = gemist.
// ════════════════════════════════════════════════════════════════════════════
export function BandejaGame({ candidates, onResult }) {
  const [label, setLabel] = useState('')
  const [lob, setLob] = useState(null) // { T } duur van de lob in ms
  const [t, setT] = useState(0)
  const [hits, setHits] = useState({}) // id -> ms afwijking (getekend: - te vroeg, + te laat)
  const [winner, setWinner] = useState(null)
  const hitsRef = useRef({})
  const lobRef = useRef(null) // { start, T }
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    let raf
    ;(async () => {
      for (;;) {
        hitsRef.current = {}
        setHits({})
        setT(0)
        setLob(null)
        await countdown(setLabel, 3)
        if (stale()) return
        // elke ronde een andere lob: hoger/langzamer of juist snel
        const T = 1800 + Math.random() * 900
        lobRef.current = { start: performance.now(), T }
        setLob({ T })
        setLabel('Tik op het hoogste punt!')
        const tick = () => {
          if (stale()) return
          const el = performance.now() - lobRef.current.start
          setT(Math.min(el, T))
          if (el < T) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        await sleep(T + 150)
        if (stale()) return
        lobRef.current = null

        const entries = candidates.filter((c) => hitsRef.current[c.id] !== undefined)
        if (!entries.length) {
          setLabel('Iedereen gemist! Nog een lob…')
          await sleep(1400)
          if (stale()) return
          continue
        }
        const best = Math.min(...entries.map((c) => Math.abs(hitsRef.current[c.id])))
        const w = pick(entries.filter((c) => Math.abs(hitsRef.current[c.id]) === best))
        setWinner(w)
        setLabel(best < 25 ? `🔝 Perfecte bandeja van ${w.name}!` : `🔝 ${w.name} sloeg hem het mooist weg!`)
        await sleep(1000)
        if (!stale())
          onResult(w, best < 25 ? 'Een perfecte bandeja, precies op het hoogste punt!' : `Op ${formatSec(best)} seconde van het hoogste punt!`)
        return
      }
    })()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tap = (p) => {
    const l = lobRef.current
    if (!l || hitsRef.current[p.id] !== undefined) return
    const el = performance.now() - l.start
    if (el > l.T) return
    hitsRef.current = { ...hitsRef.current, [p.id]: el - l.T / 2 }
    setHits(hitsRef.current)
    pok()
    navigator.vibrate?.(20)
  }

  // hoogte van de lob (0..1) op moment ms
  const height = (ms) => (lob ? 4 * (ms / lob.T) * (1 - ms / lob.T) : 0)

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <p className="led led-panel rounded-xl px-4 text-lg h-11 flex items-center text-center">{label || '…'}</p>
      <TouchZones
        candidates={candidates}
        onTap={(p) => { primeAudio(); tap(p) }}
        zoneStyle={(p) => ({
          background: winner?.id === p.id ? 'rgba(239,125,45,.45)' : '#2f6fd6',
          opacity: winner && winner.id !== p.id ? 0.4 : 1,
          position: 'relative',
          overflow: 'hidden',
        })}
        renderZone={(p) => {
          const hit = hits[p.id]
          const done = hit !== undefined
          // getikt: bal blijft hangen waar je hem raakte; anders volgt hij de lob
          const h = done ? height(lob.T / 2 + hit) : lob ? height(t) : 0
          const landed = lob && t >= lob.T && !done
          return (
            <div className="absolute inset-0 pointer-events-none">
              {/* baanlijn + 'hoogste punt'-lijntje */}
              <div className="absolute inset-x-0 bottom-[14%] h-0.5 bg-white/60" />
              <div className="absolute inset-x-3 top-[12%] h-px border-t border-dashed border-white/40" />
              {/* schaduw van de bal op de grond */}
              <div
                className="absolute left-1/2 bottom-[12%] -translate-x-1/2 rounded-full bg-black/40"
                style={{ width: 26 - h * 12, height: 6, filter: 'blur(1px)' }}
              />
              {/* de bal */}
              <div
                className="absolute left-1/2 -translate-x-1/2"
                style={{ bottom: `calc(14% + ${h * 62}%)` }}
              >
                <PadelBall size={30} style={{ filter: done ? 'drop-shadow(0 0 8px #fde047)' : 'none' }} />
              </div>
              {done && <span className="absolute right-2 top-1.5 led text-sm">Pok!</span>}
              {/* naam + uitslag */}
              <div className="absolute left-2 bottom-1 flex items-center gap-1">
                <PlayerAvatar player={p} size={20} />
                <span className="text-xs font-bold">{p.name}</span>
              </div>
              <span className="absolute left-2 top-1.5 text-xs font-bold">
                {done ? `${hit < 0 ? '−' : '+'}${formatSec(Math.abs(hit))} s` : landed ? 'Gemist!' : ''}
              </span>
            </div>
          )
        }}
      />
      <p className="text-white/60 text-sm">Tik als de bal op het hoogste punt is</p>
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🥫 Ballen in de koker — ieders koker zit vol ballen. Iedereen pompt tegelijk
// druk in zijn eigen koker door te tikken (drukmeter ernaast). Op een geheim
// moment knalt de dop eraf en vliegen de ballen eruit. Na 6 seconden wint de
// koker met de meeste druk die nog heel is. Gaat hij trillen? Dan zit je dicht bij de knal…
// ════════════════════════════════════════════════════════════════════════════
const PUMP_MS = 6000
const TUBE_BALLS = 5 // zoveel ballen passen er in een volle koker

export function PumpGame({ candidates, onResult }) {
  const [label, setLabel] = useState('')
  const [running, setRunning] = useState(false)
  const [size, setSize] = useState({}) // id -> 0..100: opgebouwde druk
  const [popped, setPopped] = useState({}) // id -> true
  const [left, setLeft] = useState(PUMP_MS)
  const [winner, setWinner] = useState(null)
  const sizeRef = useRef({})
  const poppedRef = useRef({})
  const limitRef = useRef({})
  const runningRef = useRef(false)
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    let raf
    ;(async () => {
      for (let round = 1; ; round++) {
        // geheime knalgrens per speler
        limitRef.current = Object.fromEntries(candidates.map((c) => [c.id, 40 + Math.random() * 60]))
        sizeRef.current = {}
        poppedRef.current = {}
        setSize({})
        setPopped({})
        setLeft(PUMP_MS)
        await countdown(setLabel, 3)
        if (stale()) return
        runningRef.current = true
        setRunning(true)
        const start = performance.now()
        const tick = () => {
          const l = PUMP_MS - (performance.now() - start)
          // alleen verversen als het getoonde getal (tienden) verandert
          setLeft((prev) => (Math.ceil(prev / 100) === Math.ceil(Math.max(0, l) / 100) ? prev : Math.max(0, l)))
          if (l > 0 && !stale()) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        await sleep(PUMP_MS)
        if (stale()) return
        runningRef.current = false
        setRunning(false)
        beep(440, 300, 'square', 0.1)

        const alive = candidates.filter((c) => !poppedRef.current[c.id])
        if (alive.length) {
          const best = Math.max(...alive.map((c) => sizeRef.current[c.id] || 0))
          const w = pick(alive.filter((c) => (sizeRef.current[c.id] || 0) === best))
          setWinner(w)
          setLabel(`🥫 ${w.name} heeft de meeste druk!`)
          await sleep(900)
          if (!stale()) onResult(w, 'Meeste druk op de koker zonder dat de dop eraf vloog!')
          return
        }
        // iedereen geknald: nog een keer
        setLabel('Allemaal geknald! Nog een keer…')
        await sleep(1600)
        if (stale()) return
      }
    })()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pump = (p) => {
    if (!runningRef.current || poppedRef.current[p.id]) return
    const prev = sizeRef.current[p.id] || 0
    const next = Math.min(100, prev + 3 + Math.random() * 2.5)
    if (next >= limitRef.current[p.id]) {
      poppedRef.current = { ...poppedRef.current, [p.id]: true }
      setPopped(poppedRef.current)
      boom()
      navigator.vibrate?.(120)
      return
    }
    sizeRef.current = { ...sizeRef.current, [p.id]: next }
    setSize(sizeRef.current)
    beep(300 + next * 6, 30, 'sine', 0.05)
  }

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <p className="text-2xl font-extrabold h-9 text-center">
        {running ? `Oppompen! ${formatSec(left, 1)}` : label}
      </p>
      <TouchZones
        candidates={candidates}
        onTap={pump}
        zoneStyle={(p) => ({
          opacity: winner && winner.id !== p.id ? 0.35 : 1,
          background: winner?.id === p.id ? 'rgba(239,125,45,.35)' : undefined,
          overflow: 'hidden',
        })}
        renderZone={(p, i) => {
          const s = size[p.id] || 0
          const isPopped = popped[p.id]
          // dicht bij de knalgrens: de koker gaat trillen
          const nervous = running && !isPopped && s > limitRef.current[p.id] - 12
          // drukmeter: groen → oranje → rood naarmate er meer druk op staat
          const gauge = s < 45 ? '#22c55e' : s < 75 ? '#f59e0b' : '#ef4444'
          return (
            <div className="flex flex-col items-center justify-end h-full w-full pb-2 pointer-events-none">
              <div className="flex-1 flex items-end justify-center">
                <div className="relative flex flex-col items-center" style={{ animation: nervous ? 'quake .12s linear infinite' : 'none' }}>
                  {/* dop: vliegt eraf bij een knal */}
                  <div
                    className="w-[52px] h-3 rounded-t-md"
                    style={{
                      background: COLORS[i % COLORS.length],
                      transform: isPopped ? 'translate(18px, -70px) rotate(70deg)' : 'none',
                      opacity: isPopped ? 0 : 1,
                      transition: 'transform .5s ease-out, opacity .5s .2s',
                    }}
                  />
                  {/* doorzichtige koker met ballen */}
                  <div
                    className="relative w-[46px] rounded-b-xl overflow-hidden flex flex-col-reverse items-center"
                    style={{
                      height: TUBE_BALLS * 24 + 6,
                      background: 'linear-gradient(90deg, rgba(255,255,255,.22), rgba(255,255,255,.06) 40%, rgba(255,255,255,.18))',
                      border: '2px solid rgba(255,255,255,.55)',
                      borderTop: 'none',
                    }}
                  >
                    {!isPopped &&
                      Array.from({ length: TUBE_BALLS }).map((_, k) => (
                        <PadelBall key={k} size={23} style={{ marginBottom: 1 }} />
                      ))}
                  </div>
                  {/* drukmeter naast de koker */}
                  <div className="absolute -right-4 bottom-0 w-2 rounded-full bg-white/15 overflow-hidden" style={{ height: TUBE_BALLS * 24 + 6 }}>
                    <div
                      className="absolute inset-x-0 bottom-0 rounded-full"
                      style={{ height: `${isPopped ? 0 : s}%`, background: gauge, transition: 'height .08s, background .2s' }}
                    />
                  </div>
                  {isPopped && (
                    <>
                      <span className="absolute -top-8 text-4xl" style={{ animation: 'blast .4s ease-out' }}>💥</span>
                      {/* ballen springen eruit */}
                      {[-34, -12, 12, 34].map((dx, k) => (
                        <span key={k} className="absolute top-0" style={{ '--dx': `${dx}px`, '--dy': `${-40 - (k % 2) * 25}px`, animation: 'fluff .9s ease-out forwards' }}>
                          <PadelBall size={18} />
                        </span>
                      ))}
                    </>
                  )}
                </div>
              </div>
              <span className={`text-sm font-bold ${isPopped ? 'line-through text-white/50' : ''}`}>{p.name}</span>
            </div>
          )
        }}
      />
    </div>
  )
}

// ════════════════════════════════════════════════════════════════════════════
// 🧱 Muurballen — padelbaan van bovenaf, elke hoek is van één speler. Vanaf het
// net wordt een bal hard weggeslagen; hij kaatst tegen de glazen wanden en
// rolt uit. In wiens hoek de bal stil komt te liggen, die serveert.
// ════════════════════════════════════════════════════════════════════════════
const WB_H = 440
const WB_R = 13 // straal van de bal
const WB_EDGE = 12 + WB_R // glas/gaas aan de rand
const WB_DT = 1 / 120 // vaste tijdstap: elke worp is exact af te spelen

// Hele baan vooraf uitrekenen voor één slag; geeft de punten + wandtikken terug
function wallPath(W, angle, speed) {
  let x = W / 2
  let y = WB_H / 2
  let vx = Math.cos(angle) * speed
  let vy = Math.sin(angle) * speed
  const pts = []
  const hits = [] // { i, side }
  for (let i = 0; i < 12 / WB_DT; i++) {
    x += vx * WB_DT
    y += vy * WB_DT
    if (x < WB_EDGE) { x = WB_EDGE; vx = Math.abs(vx) * 0.78; hits.push({ i, side: 'left' }) }
    if (x > W - WB_EDGE) { x = W - WB_EDGE; vx = -Math.abs(vx) * 0.78; hits.push({ i, side: 'right' }) }
    if (y < WB_EDGE) { y = WB_EDGE; vy = Math.abs(vy) * 0.78; hits.push({ i, side: 'top' }) }
    if (y > WB_H - WB_EDGE) { y = WB_H - WB_EDGE; vy = -Math.abs(vy) * 0.78; hits.push({ i, side: 'bottom' }) }
    // rolweerstand: eerst vooral luchtweerstand, op het eind een vaste rem
    const sp = Math.hypot(vx, vy)
    const ns = Math.max(0, sp - (sp * 0.55 + 22) * WB_DT)
    if (sp > 0) { vx *= ns / sp; vy *= ns / sp }
    pts.push([x, y])
    if (ns < 4) break
  }
  return { pts, hits }
}

// hoek 0 = linksboven, 1 = rechtsboven, 2 = linksonder, 3 = rechtsonder
const quadrantOf = (W, [x, y]) => (y < WB_H / 2 ? 0 : 2) + (x < W / 2 ? 0 : 1)

export function WallBallGame({ candidates, onResult }) {
  const boxRef = useRef(null)
  const [W, setW] = useState(0)
  const [ball, setBall] = useState(null) // { x, y, h } h = stuiterhoogte
  const [flash, setFlash] = useState(null) // { side, key }
  const [winnerIdx, setWinnerIdx] = useState(null)
  const { begin } = useGameGuard()

  useEffect(() => {
    const stale = begin()
    const width = boxRef.current?.clientWidth || 340
    setW(width)
    setBall({ x: width / 2, y: WB_H / 2, h: 0 })
    const n = Math.min(4, candidates.length)
    // serveerbonus: kies eerst de hoek, zoek dan een slag die daar eindigt
    const target = luckyIndex(candidates.slice(0, n))
    let path = null
    for (let k = 0; k < 400; k++) {
      const p = wallPath(width, Math.random() * Math.PI * 2, 900 + Math.random() * 500)
      const dur = p.pts.length * WB_DT
      const end = p.pts[p.pts.length - 1]
      // niet vlak op een lijn eindigen en niet te kort/lang
      const clear = Math.abs(end[0] - width / 2) > 18 && Math.abs(end[1] - WB_H / 2) > 18
      path = p
      if (quadrantOf(width, end) === target && clear && dur > 3.5 && dur < 7.5) break
    }
    const { pts, hits } = path
    let raf
    let t0 = null
    let nextHit = 0
    const total = pts.length
    ;(async () => {
      await sleep(700) // even de bal op het net laten zien
      if (stale()) return
      pok()
      const frame = (now) => {
        if (stale()) return
        if (t0 === null) t0 = now
        const i = Math.min(total - 1, Math.floor((now - t0) / 1000 / WB_DT))
        // stuiteren op de vloer: steeds lager en sneller
        const travelled = i / total
        const h = Math.abs(Math.sin(i * WB_DT * 7)) * 26 * Math.max(0, 1 - travelled * 1.3)
        setBall({ x: pts[i][0], y: pts[i][1], h })
        while (nextHit < hits.length && hits[nextHit].i <= i) {
          setFlash({ side: hits[nextHit].side, key: nextHit })
          pok()
          nextHit++
        }
        if (i < total - 1) {
          raf = requestAnimationFrame(frame)
          return
        }
        const q = quadrantOf(width, pts[total - 1])
        setWinnerIdx(q)
        beep(1047, 220, 'square', 0.08)
        setTimeout(() => { if (!stale()) onResult(candidates[q], 'De bal koos jouw hoek!') }, 1100)
      }
      raf = requestAnimationFrame(frame)
    })()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const winner = winnerIdx !== null ? candidates[winnerIdx] : null
  const quadStyle = [
    { left: 12, top: 12, right: '50%', bottom: '50%' },
    { left: '50%', top: 12, right: 12, bottom: '50%' },
    { left: 12, top: '50%', right: '50%', bottom: 12 },
    { left: '50%', top: '50%', right: 12, bottom: 12 },
  ]
  const labelPos = ['top-4 left-4', 'top-4 right-4 flex-row-reverse', 'bottom-4 left-4', 'bottom-4 right-4 flex-row-reverse']
  const flashStyle = {
    top: { left: 0, right: 0, top: 0, height: 12 },
    bottom: { left: 0, right: 0, bottom: 0, height: 12 },
    left: { top: 0, bottom: 0, left: 0, width: 12 },
    right: { top: 0, bottom: 0, right: 0, width: 12 },
  }

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <p className="text-xl font-extrabold h-7">{winner ? `🧱 ${winner.name}!` : 'Tegen het glas…'}</p>
      <div ref={boxRef} className="relative w-full max-w-sm" style={{ height: WB_H }}>
        <PadelCourt className="absolute inset-0">
          {/* hoeken van de spelers */}
          {candidates.slice(0, 4).map((c, i) => (
            <div
              key={c.id}
              className="absolute transition-colors duration-500"
              style={{ ...quadStyle[i], background: winnerIdx === i ? `${COLORS[i % COLORS.length]}88` : 'transparent' }}
            />
          ))}
          {candidates.slice(0, 4).map((c, i) => (
            <div
              key={`l${c.id}`}
              className={`absolute flex items-center gap-1.5 ${labelPos[i]}`}
              style={{ opacity: winner && winnerIdx !== i ? 0.4 : 1, zIndex: 3 }}
            >
              <div className="rounded-full" style={{ boxShadow: `0 0 0 3px ${COLORS[i % COLORS.length]}` }}>
                <PlayerAvatar player={c} size={28} />
              </div>
              <span className="text-xs font-bold px-1.5 py-0.5 rounded" style={{ background: COLORS[i % COLORS.length] }}>
                {c.name}
              </span>
            </div>
          ))}
          {/* glas licht op bij een tik */}
          {flash && (
            <div
              key={flash.key}
              className="absolute"
              style={{ ...flashStyle[flash.side], background: '#e0f2fe', boxShadow: '0 0 18px 6px rgba(224,242,254,.8)', animation: 'fadeout .45s ease-out forwards', zIndex: 4 }}
            />
          )}
          {/* bal + schaduw */}
          {ball && W > 0 && (
            <>
              <div
                className="absolute rounded-full bg-black/45"
                style={{ left: 0, top: 0, transform: `translate3d(${ball.x - 11}px, ${ball.y + 6}px, 0)`, width: 22, height: 8, filter: 'blur(1.5px)', zIndex: 5 }}
              />
              <div className="absolute left-0 top-0" style={{ transform: `translate3d(${ball.x - WB_R}px, ${ball.y - WB_R - ball.h}px, 0)`, willChange: 'transform', zIndex: 6 }}>
                <PadelBall size={WB_R * 2 + ball.h * 0.25} />
              </div>
            </>
          )}
        </PadelCourt>
      </div>
    </div>
  )
}
