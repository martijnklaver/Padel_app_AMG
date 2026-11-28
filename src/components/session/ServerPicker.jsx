import { useState, useEffect, useRef } from 'react'
import PlayerAvatar from '../shared/PlayerAvatar'
import { TeamNames } from '../shared/PlayerName'
import { COLORS, pick, primeAudio, announce, fanfare } from './serve/common'
import { ReactionGame, StopwatchGame, TapSprintGame } from './serve/SkillGames'
import { BombGame, SnailRace, QuakeGame } from './serve/WatchGames'
import { CardGame, SlotGame, SuitGame } from './serve/LuckGames'

// Alle manieren om de serveerder te kiezen. Serveren is een beloning:
// bij skill-games wint de beste, bij de rest het geluk.
const METHODS = [
  { id: 'wheel', icon: '🎡', label: 'Terug naar De Koning', desc: 'Het rad draait, de tennisbal wijst de serveerder aan.' },
  { id: 'twister', icon: '🌀', label: 'Twister', desc: 'Het padelracket draait. Waar de kop naar wijst, die serveert.' },
  { id: 'finger', icon: '☝️', label: 'Vingerkiezer', desc: 'Iedereen een vinger op zijn eigen vak en niet loslaten.' },
  { id: 'reaction', icon: '⚡', label: 'Reactietest', desc: 'Tik op je vak zodra het groen wordt. De snelste serveert!' },
  { id: 'stopwatch', icon: '⏱️', label: 'Stop op 5,00', desc: 'Stop je eigen stopwatch zo dicht mogelijk bij 5 seconden.' },
  { id: 'tapsprint', icon: '👆', label: 'Tik-sprint', desc: 'Tik 3 seconden zo vaak mogelijk op je vak.' },
  { id: 'bomb', icon: '💣', label: 'Bom', desc: 'Kijk maar: wie het verst van de bom ligt, overleeft.' },
  { id: 'snail', icon: '🐌', label: 'Slakkenrace', desc: 'Kijk maar: de snelste slak serveert.' },
  { id: 'quake', icon: '🏚️', label: 'Aardbeving', desc: 'Kijk maar: welk huis blijft er staan?' },
  { id: 'cards', icon: '🃏', label: 'Vier kaarten', desc: 'Kies om de beurt een kaart. Wie de 🎾 heeft, serveert.' },
  { id: 'slot', icon: '🎰', label: 'Gokkast', desc: 'Trek aan de hendel! De middelste rol wint, drie dezelfde is jackpot!', selfStart: true },
  { id: 'suits', icon: '♠️', label: 'Kaartsoort', desc: 'Kies schoppen, harten, ruiten of klaveren. Op welke soort stopt het spel?' },
]

// ─── Twister ─────────────────────────────────────────────────────────────────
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
    const w = Math.floor(Math.random() * n)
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
    const w = Math.floor(Math.random() * n)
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

// ─── Vingerkiezer (Chwazi-variant) ───────────────────────────────────────────
// Echte Chwazi kiest "een vinger", maar de app moet weten wíe dat is om de
// bijnaam om te roepen. Daarom heeft iedere speler een eigen vak: iedereen
// houdt een vinger op zijn eigen vak, en na een korte spanningsboog wint er één.
const HOLD_MS = 2000

function FingerPick({ candidates, onResult }) {
  const [held, setHeld] = useState({}) // playerId -> pointerId
  const [phase, setPhase] = useState('waiting') // waiting | countdown | done
  const [winner, setWinner] = useState(null)
  const timer = useRef(null)

  const allHeld = candidates.every((p) => held[p.id] !== undefined)

  useEffect(() => {
    if (phase === 'done') return
    clearTimeout(timer.current)
    if (allHeld) {
      setPhase('countdown')
      timer.current = setTimeout(() => {
        const w = pick(candidates)
        setWinner(w)
        setPhase('done')
        onResult(w, 'De vinger van het lot!')
      }, HOLD_MS)
    } else {
      setPhase('waiting')
    }
    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allHeld])

  const down = (id) => (e) => {
    e.preventDefault()
    if (phase === 'done') return
    primeAudio()
    if (e.pointerType === 'mouse') {
      // Muis kan maar één ding tegelijk: klikken zet een vak aan/uit (handig om te testen)
      setHeld((h) => {
        const n = { ...h }
        if (n[id] !== undefined) delete n[id]
        else n[id] = 'mouse'
        return n
      })
      return
    }
    setHeld((h) => ({ ...h, [id]: e.pointerId }))
  }

  const up = (id) => (e) => {
    if (e.pointerType === 'mouse' || phase === 'done') return
    setHeld((h) => {
      if (h[id] !== e.pointerId) return h
      const n = { ...h }
      delete n[id]
      return n
    })
  }

  const heldCount = Object.keys(held).length

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <p className="text-center text-white/80 text-sm h-5">
        {phase === 'done'
          ? ''
          : phase === 'countdown'
          ? 'Niet loslaten…'
          : `Iedereen een vinger op zijn vak (${heldCount}/${candidates.length})`}
      </p>
      <div
        className="grid grid-cols-2 gap-3 w-full max-w-sm select-none"
        style={{ touchAction: 'none', WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {candidates.map((p, i) => {
          const isHeld = held[p.id] !== undefined
          const isWinner = winner?.id === p.id
          const isLoser = phase === 'done' && !isWinner
          return (
            <div
              key={p.id}
              onPointerDown={down(p.id)}
              onPointerUp={up(p.id)}
              onPointerCancel={up(p.id)}
              onPointerLeave={up(p.id)}
              className={`aspect-square rounded-3xl flex flex-col items-center justify-center gap-2 transition-all duration-300 ${
                isWinner ? 'scale-105 ring-4 ring-white' : ''
              } ${isLoser ? 'opacity-20 scale-90' : ''} ${
                phase === 'countdown' ? 'animate-pulse' : ''
              }`}
              style={{
                touchAction: 'none',
                background: isHeld || isWinner ? COLORS[i % COLORS.length] : 'rgba(255,255,255,0.08)',
                border: `3px solid ${COLORS[i % COLORS.length]}`,
              }}
            >
              <PlayerAvatar player={p} size={44} />
              <span className="font-bold text-white text-base">{p.name}</span>
              {!isHeld && phase === 'waiting' && <span className="text-xs text-white/60">Houd vast</span>}
            </div>
          )
        })}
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
  return (
    <div className="w-full rounded-2xl bg-white/5 border border-white/10 p-4">
      {label && <p className="text-xs uppercase tracking-widest text-white/50 mb-3 text-center">{label}</p>}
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
}

export default function ServerPicker({ candidates, nicknames, roundLabel, onPicked, onClose }) {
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
    fanfare()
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
    handleResult(pick(candidates), '', 0)
  }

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
        <h2 className="font-bold text-lg">
          {stage === 'playing' && meta ? `${meta.icon} ${meta.label}` : 'Wie serveert?'}
        </h2>
        {Game ? (
          <button onClick={direct} className="h-11 px-3 -mr-2 text-sm font-semibold text-white/70">
            Overslaan ⏩
          </button>
        ) : (
          <div className="w-11" />
        )}
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 pb-6 overflow-y-auto">
        {stage === 'result' && result ? (
          <div className="flex flex-col items-center gap-4 text-center">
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
          <Game key={runId} candidates={candidates} onResult={handleResult} />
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
                    <SelfGame key={runId} candidates={candidates} onResult={handleResult} />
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
