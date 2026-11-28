// Skill-games: iedereen tikt tegelijk op zijn eigen vak. De beste serveert.
import { useState, useEffect, useRef } from 'react'
import PlayerAvatar from '../../shared/PlayerAvatar'
import { COLORS, TouchZones, beep, countdown, formatSec, pick, sleep, useGameGuard } from './common'


function ZoneLabel({ p, children }) {
  return (
    <>
      <PlayerAvatar player={p} size={36} />
      <span className="font-bold text-base">{p.name}</span>
      {children}
    </>
  )
}

// ─── ⚡ Reactietest ──────────────────────────────────────────────────────────
// Rood → (willekeurig moment) → groen. Wie het snelst tikt, serveert.
// Te vroeg getikt = uitgeschakeld voor deze poging.
export function ReactionGame({ candidates, onResult }) {
  const [phase, setPhase] = useState('wait') // wait | go | done
  const [out, setOut] = useState({}) // id -> true (te vroeg)
  const [winner, setWinner] = useState(null)
  const [time, setTime] = useState(null)
  const goAt = useRef(0)
  const timer = useRef(null)
  const { alive, begin } = useGameGuard()

  const start = () => {
    setPhase('wait')
    setOut({})
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (!alive.current) return
      goAt.current = performance.now()
      setPhase('go')
      beep(1200, 150, 'square', 0.1)
    }, 1800 + Math.random() * 2500)
  }

  useEffect(() => {
    start()
    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tap = (p) => {
    if (phase === 'done' || out[p.id]) return
    if (phase === 'wait') {
      beep(180, 200, 'sawtooth', 0.1)
      const next = { ...out, [p.id]: true }
      setOut(next)
      // Iedereen te vroeg? Dan opnieuw.
      if (candidates.every((c) => next[c.id])) setTimeout(() => alive.current && start(), 900)
      return
    }
    const ms = performance.now() - goAt.current
    setPhase('done')
    setWinner(p)
    setTime(ms)
    onResult(p, `Met een bliksemsnelle reactie van ${formatSec(ms)} seconde!`)
  }

  const bg = phase === 'go' ? '#16a34a' : phase === 'done' ? 'transparent' : '#b91c1c'

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <p className="text-2xl font-extrabold h-8">
        {phase === 'wait' ? 'Wacht op groen…' : phase === 'go' ? 'TIK!' : `${formatSec(time)} s ⚡`}
      </p>
      <TouchZones
        candidates={candidates}
        onTap={tap}
        zoneStyle={(p) => ({
          background: out[p.id] ? 'rgba(255,255,255,0.05)' : winner?.id === p.id ? '#EF7D2D' : bg,
          opacity: out[p.id] || (winner && winner.id !== p.id) ? 0.35 : 1,
        })}
        renderZone={(p) => (
          <ZoneLabel p={p}>
            {out[p.id] && <span className="text-xs font-semibold">Te vroeg!</span>}
          </ZoneLabel>
        )}
      />
    </div>
  )
}

// ─── ⏱️ Stop op 5,00 ─────────────────────────────────────────────────────────
// Iedereen start tegelijk en stopt zijn eigen stopwatch. Na 1 seconde wordt de
// tijd verborgen. Wie het dichtst bij 5,00 komt, serveert.
const TARGET = 5000
const VISIBLE_MS = 1000
const MAX_MS = 7500

export function StopwatchGame({ candidates, onResult }) {
  const [label, setLabel] = useState('')
  const [running, setRunning] = useState(false)
  const [now, setNow] = useState(0)
  const [stops, setStops] = useState({}) // id -> ms
  const [winner, setWinner] = useState(null)
  const startAt = useRef(0)
  const stopsRef = useRef({})
  const raf = useRef(null)
  const { alive, begin } = useGameGuard()

  const finish = () => {
    begin() // maakt lopende timers van deze ronde (zoals 'Tijd verborgen') ongeldig
    cancelAnimationFrame(raf.current)
    setRunning(false)
    const entries = Object.entries(stopsRef.current)
    if (entries.length === 0) {
      setLabel('Niemand gestopt… nog een keer!')
      setTimeout(() => alive.current && run(), 1500)
      return
    }
    const best = Math.min(...entries.map(([, ms]) => Math.abs(ms - TARGET)))
    const bestIds = entries.filter(([, ms]) => Math.abs(ms - TARGET) === best).map(([id]) => id)
    const w = candidates.find((c) => String(c.id) === String(pick(bestIds)))
    const ms = stopsRef.current[w.id]
    setWinner(w)
    setLabel(Math.round(ms) === TARGET ? 'PRECIES 5,00!' : `${formatSec(ms)} s 🎯`)
    onResult(
      w,
      Math.abs(ms - TARGET) < 10
        ? 'Precies vijf seconden, wat een gevoel voor tijd!'
        : `Met ${formatSec(ms)} seconden, het dichtst bij de vijf!`
    )
  }

  const run = async () => {
    const stale = begin()
    stopsRef.current = {}
    setStops({})
    setWinner(null)
    await countdown(setLabel, 3)
    if (stale()) return
    startAt.current = performance.now()
    setRunning(true)
    const tick = () => {
      const t = performance.now() - startAt.current
      if (t < VISIBLE_MS + 50) setNow(t) // daarna staat er '?,??': niets te verversen
      if (t > MAX_MS) return finish()
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    setTimeout(() => !stale() && setLabel('Tijd verborgen… 🤫'), VISIBLE_MS)
  }

  useEffect(() => {
    run()
    return () => cancelAnimationFrame(raf.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tap = (p) => {
    if (!running || stopsRef.current[p.id] !== undefined) return
    const ms = performance.now() - startAt.current
    stopsRef.current = { ...stopsRef.current, [p.id]: ms }
    setStops(stopsRef.current)
    beep(990, 80)
    if (candidates.every((c) => stopsRef.current[c.id] !== undefined)) finish()
  }

  const allDone = !running && Object.keys(stops).length > 0

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <p className="text-2xl font-extrabold h-8 text-center">{label}</p>
      <p className="led led-panel rounded-xl px-4 text-5xl tabular-nums h-16 flex items-center">
        {running ? (now < VISIBLE_MS ? formatSec(now) : '?,??') : allDone ? '' : '0,00'}
      </p>
      <TouchZones
        candidates={candidates}
        onTap={tap}
        zoneStyle={(p, i) => ({
          background:
            winner?.id === p.id ? '#EF7D2D' : stops[p.id] !== undefined ? COLORS[i % COLORS.length] : undefined,
          opacity: winner && winner.id !== p.id ? 0.4 : 1,
        })}
        renderZone={(p) => (
          <ZoneLabel p={p}>
            <span className="font-mono text-sm">
              {stops[p.id] === undefined ? (running ? 'Tik = stop' : '') : allDone ? `${formatSec(stops[p.id])} s` : 'Gestopt ✓'}
            </span>
          </ZoneLabel>
        )}
      />
    </div>
  )
}

// ─── 👆 Tik-sprint ───────────────────────────────────────────────────────────
// Aftellen 3-2-1, dan 3 seconden zo vaak mogelijk tikken. Meeste tikken serveert.
const SPRINT_MS = 3000

export function TapSprintGame({ candidates, onResult }) {
  const [label, setLabel] = useState('')
  const [running, setRunning] = useState(false)
  const [counts, setCounts] = useState({})
  const [winner, setWinner] = useState(null)
  const [left, setLeft] = useState(SPRINT_MS)
  const countsRef = useRef({})
  const { alive, begin } = useGameGuard()

  useEffect(() => {
    let raf
    ;(async () => {
      const stale = begin()
      await countdown(setLabel, 3)
      if (stale()) return
      setRunning(true)
      const start = performance.now()
      const tick = () => {
        const l = SPRINT_MS - (performance.now() - start)
        setLeft((prev) => (Math.ceil(prev / 100) === Math.ceil(Math.max(0, l) / 100) ? prev : Math.max(0, l)))
        if (l > 0) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
      await sleep(SPRINT_MS)
      if (stale()) return
      setRunning(false)
      beep(440, 300, 'square', 0.1)
      const best = Math.max(0, ...candidates.map((c) => countsRef.current[c.id] || 0))
      const w = pick(candidates.filter((c) => (countsRef.current[c.id] || 0) === best))
      setWinner(w)
      setLabel(`${best} tikken! 🔥`)
      onResult(w, best > 0 ? `Met maar liefst ${best} tikken!` : '')
    })()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tap = (p) => {
    if (!running) return
    countsRef.current = { ...countsRef.current, [p.id]: (countsRef.current[p.id] || 0) + 1 }
    setCounts(countsRef.current)
  }

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <p className="led led-panel rounded-xl px-4 text-3xl h-12 flex items-center">{running ? formatSec(left, 1) : label || '…'}</p>
      <TouchZones
        candidates={candidates}
        onTap={tap}
        zoneStyle={(p, i) => ({
          background: winner?.id === p.id ? '#EF7D2D' : running ? COLORS[i % COLORS.length] : undefined,
          opacity: winner && winner.id !== p.id ? 0.4 : 1,
        })}
        renderZone={(p) => (
          <ZoneLabel p={p}>
            <span className="text-3xl font-extrabold tabular-nums">{counts[p.id] || 0}</span>
          </ZoneLabel>
        )}
      />
    </div>
  )
}
