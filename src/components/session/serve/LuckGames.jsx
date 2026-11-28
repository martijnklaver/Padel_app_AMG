// Geluks-games: kaarten, gokkast en muntjes.
import { useState, useEffect, useRef } from 'react'
import PlayerAvatar from '../../shared/PlayerAvatar'
import { COLORS, beep, luckyPick, primeAudio, shuffle, sleep, useGameGuard } from './common'


// ─── 🃏 Vier kaarten ─────────────────────────────────────────────────────────
// Om de beurt kiest iedere speler een dichte kaart. Daarna gaan ze allemaal
// tegelijk open: wie de 🎾 heeft, serveert.
export function CardGame({ candidates, onResult }) {
  const [owners, setOwners] = useState({}) // cardIdx -> player
  const [flipped, setFlipped] = useState(false)
  const [ballIdx, setBallIdx] = useState(null) // pas bekend bij het omdraaien
  // willekeurige volgorde wie als eerste een kaart mag kiezen
  const [order] = useState(() => shuffle(candidates))
  const { alive, begin } = useGameGuard()

  const turn = order.find((c) => !Object.values(owners).some((o) => o.id === c.id))

  const choose = async (idx) => {
    if (flipped || owners[idx] || !turn) return
    beep(700, 70)
    const next = { ...owners, [idx]: turn }
    setOwners(next)
    if (Object.keys(next).length === candidates.length) {
      const winner = luckyPick(Object.values(next))
      const bi = Number(Object.keys(next).find((k) => next[k].id === winner.id))
      setBallIdx(bi)
      await sleep(600)
      if (!alive.current) return
      setFlipped(true)
      beep(1047, 200, 'square', 0.08)
      await sleep(1100)
      if (alive.current) onResult(next[bi], 'Die trok de gouden kaart!')
    }
  }

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      <p className="text-xl font-extrabold h-7 text-center">
        {turn && !flipped ? `${turn.name}, kies een kaart!` : flipped ? '' : 'Omdraaien…'}
      </p>
      <div className="grid grid-cols-2 gap-4 w-full max-w-xs" style={{ perspective: 800 }}>
        {candidates.map((_, idx) => {
          const owner = owners[idx]
          const ownerIdx = owner ? candidates.findIndex((c) => c.id === owner.id) : -1
          const isBall = idx === ballIdx
          return (
            <button
              key={idx}
              onClick={() => choose(idx)}
              className="relative aspect-[3/4] w-full"
              style={{
                transformStyle: 'preserve-3d',
                transition: 'transform 0.7s',
                transform: flipped ? 'rotateY(180deg)' : 'none',
                transitionDelay: `${idx * 0.12}s`,
              }}
            >
              {/* achterkant */}
              <div
                className="absolute inset-0 rounded-2xl flex flex-col items-center justify-center gap-2 border-4"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  borderColor: owner ? COLORS[ownerIdx % COLORS.length] : 'rgba(255,255,255,0.2)',
                  background: 'repeating-linear-gradient(45deg, #1f2937, #1f2937 10px, #374151 10px, #374151 20px)',
                }}
              >
                {owner ? (
                  <>
                    <PlayerAvatar player={owner} size={40} />
                    <span className="font-bold text-white">{owner.name}</span>
                  </>
                ) : (
                  <span className="text-4xl">❓</span>
                )}
              </div>
              {/* voorkant */}
              <div
                className="absolute inset-0 rounded-2xl flex flex-col items-center justify-center gap-1"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                  background: isBall ? '#EF7D2D' : '#e5e7eb',
                  boxShadow: isBall ? '0 0 0 4px #fff' : 'none',
                }}
              >
                <span className="text-5xl">{isBall ? '🎾' : '💨'}</span>
                <span className={`font-bold ${isBall ? 'text-white' : 'text-gray-500'}`}>{owner?.name}</span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─── 🎰 Gokkast ──────────────────────────────────────────────────────────────
// Trek de hendel over (naar beneden slepen) om de rollen te laten draaien.
// Drie dezelfde = JACKPOT, anders wint de middelste rol.
const LEVER_TRAVEL = 96
const LEVER_TRIGGER = 60

function Lever({ disabled, onPull }) {
  const [dy, setDy] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [hint, setHint] = useState(false)
  const startY = useRef(0)

  const down = (e) => {
    if (disabled) return
    e.preventDefault()
    primeAudio()
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* niet kritiek */ }
    startY.current = e.clientY
    setDragging(true)
    setHint(false)
  }
  const move = (e) => {
    if (!dragging) return
    setDy(Math.max(0, Math.min(LEVER_TRAVEL, e.clientY - startY.current)))
  }
  const up = () => {
    if (!dragging) return
    setDragging(false)
    if (dy >= LEVER_TRIGGER) {
      setDy(LEVER_TRAVEL)
      beep(180, 120, 'square', 0.12)
      onPull()
      setTimeout(() => setDy(0), 250) // veert terug
    } else {
      setDy(0)
      setHint(true)
    }
  }

  return (
    <div className="relative flex flex-col items-center select-none" style={{ width: 44, height: 170 }}>
      {/* geleiding */}
      <div className="absolute top-6 bottom-2 w-2 rounded-full bg-gray-700" />
      {/* stang + knop */}
      <div
        className="absolute top-0 flex flex-col items-center"
        style={{
          transform: `translateY(${dy}px)`,
          transition: dragging ? 'none' : 'transform 0.35s cubic-bezier(.3,1.6,.5,1)',
          touchAction: 'none',
          cursor: disabled ? 'default' : 'grab',
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <div
          className={`w-11 h-11 rounded-full ${disabled ? '' : 'animate-pulse'}`}
          style={{ background: 'radial-gradient(circle at 35% 30%, #ff8a8a, #e11d48 55%, #881337)', boxShadow: '0 4px 8px rgba(0,0,0,.5)' }}
        />
        <div className="w-3 h-14 -mt-1 rounded-b bg-gradient-to-r from-gray-300 to-gray-500" />
      </div>
      {hint && !disabled && (
        <span className="absolute -bottom-6 whitespace-nowrap text-xs text-yellow-300 font-semibold">Verder trekken!</span>
      )}
    </div>
  )
}

const MAX_PULLS = 3

// Uitkomst van één trek voor de (vooraf gekozen) winnaar `who`. Een paar komt
// even vaak als bij echt willekeurige rollen (62,5% bij 4 spelers); bij de
// laatste toegestane trek altijd, zodat het spel nooit langer duurt.
const PAIR_CHANCE = 1 - (4 * 3 * 2) / 4 ** 3
function rollReels(n, who, forcePair) {
  if (forcePair || Math.random() < PAIR_CHANCE) {
    const other = Math.floor(Math.random() * n) // kan ook dezelfde zijn: jackpot
    const odd = Math.floor(Math.random() * 3) // welke rol de "andere" krijgt
    return [0, 1, 2].map((i) => (i === odd ? other : who))
  }
  // geen paar: drie verschillende spelers
  return shuffle([...Array(n).keys()]).slice(0, 3)
}

// Speler die minstens 2 keer op de rollen staat (of null)
function pairOf(final) {
  const counts = {}
  final.forEach((v) => { counts[v] = (counts[v] || 0) + 1 })
  const hit = Object.keys(counts).find((k) => counts[k] >= 2)
  return hit === undefined ? null : Number(hit)
}

export function SlotGame({ candidates, onResult }) {
  const [reels, setReels] = useState([0, 1, 2].map((i) => i % candidates.length))
  const [stopped, setStopped] = useState([true, true, true])
  const [pulled, setPulled] = useState(false)
  const [attempt, setAttempt] = useState(0) // aantal keer getrokken
  const [winnerIdx, setWinnerIdx] = useState(null)
  const [miss, setMiss] = useState(false)
  const [jackpot, setJackpot] = useState(false)
  const { begin } = useGameGuard()
  const iv = useRef(null)
  useEffect(() => () => clearInterval(iv.current), [])
  // winnaar ligt vooraf vast (met serveerbonus); de rollen bepalen wannéér
  const [chosen] = useState(() => candidates.indexOf(luckyPick(candidates)))

  const spin = async () => {
    if (pulled) return
    const thisAttempt = attempt + 1
    setAttempt(thisAttempt)
    setPulled(true)
    setMiss(false)
    const stale = begin()
    const final = rollReels(candidates.length, chosen, thisAttempt >= MAX_PULLS)
    const isStopped = [false, false, false]
    setStopped([false, false, false])
    iv.current = setInterval(() => {
      setReels((r) => r.map((v, i) => (isStopped[i] ? final[i] : (v + 1) % candidates.length)))
      beep(500 + Math.random() * 200, 25, 'square', 0.03)
    }, 85)
    for (const [i, at] of [[0, 1300], [1, 600], [2, 700]]) {
      await sleep(at)
      if (stale()) return
      isStopped[i] = true
      setStopped([...isStopped])
      setReels((r) => r.map((v, j) => (j === i ? final[i] : v)))
      beep(300, 120, 'square', 0.1)
    }
    clearInterval(iv.current)

    const w = pairOf(final)
    if (w === null) {
      // geen twee dezelfde: opnieuw trekken
      beep(200, 300, 'sawtooth', 0.08)
      setMiss(true)
      setPulled(false)
      return
    }
    const jp = final[0] === final[1] && final[1] === final[2]
    setWinnerIdx(w)
    setJackpot(jp)
    await sleep(jp ? 1300 : 900)
    if (!stale()) onResult(candidates[w])
  }

  const title = jackpot
    ? '💰 JACKPOT! 💰'
    : winnerIdx !== null
    ? `2× ${candidates[winnerIdx].name}!`
    : miss
    ? 'Geen paar… trek opnieuw! 👉'
    : pulled
    ? '🎰'
    : 'Trek aan de hendel! 👉'

  return (
    <div className="flex flex-col items-center gap-5 w-full select-none">
      <p className={`text-2xl font-extrabold h-8 text-center ${jackpot ? 'text-yellow-300 animate-bounce' : ''}`}>
        {title}
      </p>
      <div className="flex items-center gap-1">
        <div className="flex gap-2 p-3 rounded-3xl bg-gradient-to-b from-yellow-500 to-amber-700 shadow-xl">
          {reels.map((idx, i) => {
            const p = candidates[idx]
            const isWin = winnerIdx !== null && idx === winnerIdx
            return (
              <div
                key={i}
                className="w-[76px] h-32 rounded-xl bg-white flex flex-col items-center justify-center gap-1 overflow-hidden"
                style={{
                  boxShadow: isWin ? 'inset 0 0 0 4px #EF7D2D' : 'inset 0 4px 10px rgba(0,0,0,.25)',
                  opacity: winnerIdx !== null && !isWin ? 0.45 : 1,
                }}
              >
                <div style={{ filter: stopped[i] ? 'none' : 'blur(1.5px)' }} className="flex flex-col items-center gap-1">
                  <PlayerAvatar player={p} size={44} />
                  <span className="text-xs font-bold text-gray-800">{p.name}</span>
                </div>
              </div>
            )
          })}
        </div>
        <Lever disabled={pulled} onPull={spin} />
      </div>
      {/* pogingen: max 3 keer trekken */}
      <div className="flex gap-2">
        {Array.from({ length: MAX_PULLS }).map((_, i) => (
          <span key={i} className={`w-3 h-3 rounded-full ${i < attempt ? 'bg-primary' : 'bg-white/20'}`} />
        ))}
      </div>
    </div>
  )
}

// ─── ♠️ Kaartsoort ───────────────────────────────────────────────────────────
// Iedere speler kiest om de beurt (willekeurige volgorde) een kaartsoort.
// Daarna gaat het spel kaarten razendsnel voorbij en vertraagt tot er één
// blijft liggen: wie die soort heeft, serveert.
const SUITS = [
  { id: 'S', sym: '♠', name: 'schoppen', red: false },
  { id: 'H', sym: '♥', name: 'harten', red: true },
  { id: 'D', sym: '♦', name: 'ruiten', red: true },
  { id: 'C', sym: '♣', name: 'klaveren', red: false },
]
const RANKS = [
  ['2', 'twee'], ['3', 'drie'], ['4', 'vier'], ['5', 'vijf'], ['6', 'zes'], ['7', 'zeven'], ['8', 'acht'],
  ['9', 'negen'], ['10', 'tien'], ['B', 'boer'], ['V', 'vrouw'], ['H', 'heer'], ['A', 'aas'],
]
// Een echt geschud kaartspel (52 kaarten), eventueel herhaald, met alleen de
// soorten die gekozen zijn (bij minder dan 4 spelers).
function buildStrip(own, length) {
  const deck = []
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank })
  const strip = []
  while (strip.length < length) {
    const shuffled = shuffle(deck).filter((c) => own[c.suit.id])
    strip.push(...shuffled)
  }
  return strip.slice(0, length)
}

const CARD_SIZES = {
  md: { box: 'w-16 h-24', corner: 'text-sm', center: 'text-4xl' },
  lg: { box: 'w-44 h-64', corner: 'text-2xl', center: 'text-8xl' },
  pile: { box: 'w-28 h-40', corner: 'text-lg', center: 'text-6xl' },
}

function PlayingCard({ card, size = 'md', highlight, dim }) {
  const color = card.suit.red ? '#dc2626' : '#111827'
  const z = CARD_SIZES[size]
  return (
    <div
      className={`relative shrink-0 rounded-xl bg-white flex items-center justify-center transition-all duration-300 ${z.box}`}
      style={{
        color,
        boxShadow: highlight ? '0 0 0 4px #EF7D2D, 0 10px 25px rgba(0,0,0,.6)' : '0 4px 10px rgba(0,0,0,.4)',
        opacity: dim ? 0.35 : 1,
        transform: highlight ? 'scale(1.25) translateY(-6px)' : 'none',
        zIndex: highlight ? 5 : 1,
      }}
    >
      <span className={`absolute top-1 left-1.5 font-extrabold leading-none text-center ${z.corner}`}>
        {card.rank[0]}
        <br />
        {card.suit.sym}
      </span>
      <span className={z.center}>{card.suit.sym}</span>
      <span className={`absolute bottom-1 right-1.5 font-extrabold leading-none text-center rotate-180 ${z.corner}`}>
        {card.rank[0]}
        <br />
        {card.suit.sym}
      </span>
    </div>
  )
}

// Het kaartspel wordt kaart voor kaart omgeflapt: van de stapel (dicht) naar
// de aflegstapel (open). Eerst razendsnel, dan steeds langzamer; de laatste
// omgedraaide kaart bepaalt welke soort wint.
const DECK = 52 // een volledig kaartspel; het stopt ergens middenin
const MAX_FLIPS = 46 // nooit dieper dan dit, zodat er altijd kaarten overblijven

// wachttijd vóór kaart k van n: razendsnel, dan steeds trager; de laatste
// paar kaarten gaan heel langzaam (spanning!). Totaal ±4,5–6 s.
const flipDelay = (k, n) => {
  const base = 25 + 380 * (k / (n - 1)) ** 3.2
  const left = n - 1 - k // hoeveel kaarten er nog komen
  return left === 0 ? base + 420 : left === 1 ? base + 220 : left === 2 ? base + 90 : base
}

function CardBack({ style }) {
  return (
    <div
      className="absolute inset-0 rounded-xl border-4 border-white"
      style={{
        background: 'repeating-linear-gradient(45deg, #1e3a8a 0 6px, #1d4ed8 6px 12px)',
        boxShadow: '0 2px 6px rgba(0,0,0,.5)',
        ...style,
      }}
    />
  )
}

export function SuitGame({ candidates, onResult }) {
  const [order] = useState(() => shuffle(candidates))
  const [owners, setOwners] = useState({}) // suitId -> player
  const [cards, setCards] = useState(null)
  const [shown, setShown] = useState(0) // aantal omgedraaide kaarten
  const [final, setFinal] = useState(false)
  // op welke kaart het spel stopt: ergens in het deck (30e–46e van 52)
  const [flips] = useState(() => 30 + Math.floor(Math.random() * (MAX_FLIPS - 30 + 1)))
  const [tilts] = useState(() => Array.from({ length: MAX_FLIPS }, () => (Math.random() - 0.5) * 14))
  const { begin } = useGameGuard()

  const taken = Object.values(owners)
  const turn = order.find((c) => !taken.some((o) => o.id === c.id))

  const runDeck = async (own) => {
    const stale = begin()
    const deck = buildStrip(own, flips)
    // serveerbonus: wissel een kaart van de soort van de gelukkige naar achteren
    const lucky = luckyPick(Object.values(own))
    const luckySuit = Object.keys(own).find((k) => own[k].id === lucky.id)
    if (deck[flips - 1].suit.id !== luckySuit) {
      const j = deck.findIndex((c, i) => i < flips - 1 && c.suit.id === luckySuit)
      if (j !== -1) [deck[j], deck[flips - 1]] = [deck[flips - 1], deck[j]]
    }
    setCards(deck)
    setShown(0)
    await sleep(450) // eerst de dichte stapel tonen
    for (let k = 0; k < flips; k++) {
      await sleep(flipDelay(k, flips))
      if (stale()) return
      setShown(k + 1)
      beep(900 + Math.random() * 300, 18, 'triangle', 0.05)
    }
    await sleep(250)
    if (stale()) return
    setFinal(true)
    beep(1047, 220, 'square', 0.08)
    const c = deck[flips - 1]
    await sleep(1100)
    if (!stale()) onResult(own[c.suit.id], `Het werd ${c.suit.name} ${c.rank[1]}!`)
  }

  const choose = (suit) => {
    if (!turn || owners[suit.id]) return
    beep(700, 70)
    const next = { ...owners, [suit.id]: turn }
    setOwners(next)
    if (Object.keys(next).length === candidates.length) runDeck(next)
  }

  const picking = !!turn
  const top = cards && shown > 0 ? cards[shown - 1] : null
  const finalCard = final ? top : null
  const winnerSuit = finalCard?.suit.id
  // de dichte stapel loopt nooit leeg: het spel stopt ergens in het deck
  const remaining = cards ? DECK - shown : 0
  // flip-snelheid volgt het tempo: snel in het begin, rustig aan het eind
  const flipMs = Math.min(320, Math.max(70, flipDelay(Math.max(shown - 1, 0), flips) * 0.8))

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      <p className="text-xl font-extrabold h-7 text-center">
        {picking
          ? `${turn.name}, kies een soort!`
          : finalCard
          ? `${finalCard.suit.sym} ${owners[finalCard.suit.id]?.name}!`
          : 'De kaarten worden omgedraaid…'}
      </p>

      {cards && !picking && (
        <div className="flex items-center justify-center gap-6 h-48 w-full" style={{ perspective: 800 }}>
          {/* dichte stapel: wordt zichtbaar dunner */}
          <div className="relative w-28 h-40" style={{ opacity: final ? 0.35 : 1, transition: 'opacity .3s' }}>
            {remaining > 0 &&
              Array.from({ length: Math.min(8, Math.max(2, Math.ceil(remaining / 6))) }).map((_, i) => (
                <CardBack key={i} style={{ transform: `translate(${-i * 2}px, ${-i * 2}px)` }} />
              ))}
            {remaining === 0 && <div className="absolute inset-0 rounded-xl border-2 border-dashed border-white/20" />}
          </div>

          {/* aflegstapel: de vorige kaarten liggen er scheef onder */}
          <div className="relative w-28 h-40">
            {shown === 0 && <div className="absolute inset-0 rounded-xl border-2 border-dashed border-white/20" />}
            {cards.slice(Math.max(0, shown - 3), shown).map((card, j, arr) => {
              const i = shown - arr.length + j
              const isTop = i === shown - 1
              return (
                <div
                  key={i}
                  className="absolute inset-0"
                  style={{
                    transform: `rotate(${isTop ? 0 : tilts[i]}deg)`,
                    animation: isTop ? `deckflip ${flipMs}ms ease-out` : 'none',
                    transformOrigin: 'left center',
                    zIndex: j,
                  }}
                >
                  <PlayingCard card={card} size="pile" highlight={final && isTop} />
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className={`grid gap-3 w-full max-w-xs ${picking ? 'grid-cols-2' : 'grid-cols-4'}`}>
        {SUITS.map((suit) => {
          const owner = owners[suit.id]
          const ownerIdx = owner ? candidates.findIndex((c) => c.id === owner.id) : -1
          const isWinner = winnerSuit === suit.id
          const isShowing = !final && top?.suit.id === suit.id
          return (
            <button
              key={suit.id}
              onClick={() => choose(suit)}
              disabled={!picking || !!owner}
              className={`rounded-2xl flex flex-col items-center justify-center gap-1 transition-all ${
                picking ? 'aspect-square bg-white' : 'py-2 bg-white'
              } ${winnerSuit && !isWinner ? 'opacity-30' : ''}`}
              style={{
                color: suit.red ? '#dc2626' : '#111827',
                transform: isShowing ? 'scale(1.08)' : 'none',
                boxShadow: isWinner
                  ? '0 0 0 4px #EF7D2D'
                  : owner
                  ? `0 0 0 4px ${COLORS[ownerIdx % COLORS.length]}`
                  : 'none',
              }}
            >
              <span className={picking ? 'text-6xl leading-none' : 'text-2xl leading-none'}>{suit.sym}</span>
              {owner ? (
                <span className="text-xs font-bold text-gray-800 truncate max-w-full px-1">{owner.name}</span>
              ) : (
                picking && <span className="text-xs text-gray-400 capitalize">{suit.name}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
