import { memo, useEffect, useRef, useState } from 'react'

// Gedeelde bouwstenen voor de "Wie serveert?"-minigames.
// Serveren is een beloning: in elke game wint de beste (of de gelukkigste).

// Kleurenblind-vriendelijk palet (zelfde als de prestatiegrafiek)
export const COLORS = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9']

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
// Eerlijk schudden (Fisher-Yates). Let op: sort(() => Math.random() - 0.5)
// is níet eerlijk en bevoordeelt bepaalde posities.
export function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const formatSec = (ms, digits = 2) =>
  (ms / 1000).toFixed(digits).replace('.', ',')

// ─── Geluid & spraak ────────────────────────────────────────────────────────
let audioCtx = null

// iOS staat geluid/spraak alleen toe als het vanuit een tik is gestart. Bij de
// eerste tik "ontgrendelen" we daarom spraak en audio, zodat de uitslag een
// paar seconden later wél hoorbaar is.
export function primeAudio() {
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (Ctx && !audioCtx) audioCtx = new Ctx()
    audioCtx?.resume?.()
  } catch {
    /* geen audio beschikbaar */
  }
}

// Korte toon, bv. voor aftellen en tikken
export function beep(freq = 880, ms = 90, type = 'sine', volume = 0.15) {
  if (!audioCtx) return
  const t = audioCtx.currentTime
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000)
  osc.connect(gain).connect(audioCtx.destination)
  osc.start(t)
  osc.stop(t + ms / 1000 + 0.02)
}

// Feestelijk fanfaretje voor de winnaar
export function fanfare() {
  if (!audioCtx) return
  const notes = [523, 659, 784, 1047, 784, 1047]
  const lengths = [120, 120, 120, 260, 110, 420]
  let t = 0
  notes.forEach((f, i) => {
    setTimeout(() => beep(f, lengths[i], 'square', 0.08), t)
    t += lengths[i] * 0.9
  })
}

// Ploef/knal voor explosies en instortingen
export function boom() {
  if (!audioCtx) return
  const t = audioCtx.currentTime
  const len = 0.6
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * len, audioCtx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2)
  const src = audioCtx.createBufferSource()
  const filter = audioCtx.createBiquadFilter()
  const gain = audioCtx.createGain()
  src.buffer = buf
  filter.type = 'lowpass'
  filter.frequency.value = 600
  gain.gain.value = 0.6
  src.connect(filter).connect(gain).connect(audioCtx.destination)
  src.start(t)
}

// ─── Omroeper ────────────────────────────────────────────────────────────────
// Bekende Nederlandse mannenstemmen per platform (iOS/macOS: Xander,
// Windows/Edge: Maarten/Frank, Android/Chrome: varianten met 'male').
const MALE_HINTS = ['xander', 'maarten', 'frank', 'guus', 'arnaud', 'bram', 'daan', 'male', 'man', 'nl-nl-x-bmh', 'nl-nl-x-dma', 'nl-nl-x-lfc']
const FEMALE_HINTS = ['claire', 'colette', 'fenna', 'ellen', 'female', 'vrouw']
// Natuurlijker klinkende (neurale) stemmen hebben vaak een van deze woorden in de naam
const QUALITY_HINTS = ['natural', 'online', 'neural', 'enhanced', 'premium', 'siri']

function pickDutchMaleVoice(voices) {
  const dutch = voices.filter((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('nl'))
  if (dutch.length === 0) return null
  const score = (v) => {
    const n = `${v.name} ${v.voiceURI}`.toLowerCase()
    let sc = 0
    if (MALE_HINTS.some((h) => n.includes(h))) sc += 10
    if (FEMALE_HINTS.some((h) => n.includes(h))) sc -= 10
    if (QUALITY_HINTS.some((h) => n.includes(h))) sc += 3
    if (v.lang?.toLowerCase().includes('nl-nl')) sc += 1 // liever Nederlands dan Vlaams
    return sc
  }
  return [...dutch].sort((x, y) => score(y) - score(x))[0]
}

// Stemmenlijst laadt in veel browsers pas later (leeg bij de eerste aanroep).
// Daarom bijhouden zodra hij binnenkomt, en bij het omroepen even wachten.
let cachedVoices = []
function loadVoices() {
  if (!('speechSynthesis' in window)) return []
  const v = window.speechSynthesis.getVoices()
  if (v.length) cachedVoices = v
  return cachedVoices
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
}
function waitForVoices(ms = 1200) {
  if (loadVoices().length) return Promise.resolve(cachedVoices)
  return new Promise((resolve) => {
    const done = () => resolve(loadVoices())
    window.speechSynthesis.addEventListener?.('voiceschanged', done, { once: true })
    setTimeout(done, ms)
  })
}

// Is er op dit toestel een Nederlandse stem? (anders leest een Engelse stem het voor)
export function hasDutchVoice() {
  return loadVoices().some((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('nl'))
}

// "<bijnaam> serveert, gefeliciteerd!" — enthousiaste Nederlandse mannenstem.
// Twee zinnen met elk een eigen intonatie: de naam met nadruk, daarna de felicitatie
// hoger en uitbundiger.
export async function announce(nickname) {
  if (!('speechSynthesis' in window)) return
  const synth = window.speechSynthesis
  synth.cancel()
  const voices = await waitForVoices()
  const voice = pickDutchMaleVoice(voices)
  const isMale = !!voice && MALE_HINTS.some((h) => `${voice.name} ${voice.voiceURI}`.toLowerCase().includes(h))
  // basistoon: mannenstem normaal, anders iets lager zodat het mannelijker klinkt
  const base = isMale ? 1.0 : 0.8

  const say = (text, { pitch, rate }) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = voice?.lang || 'nl-NL'
    if (voice) u.voice = voice
    u.pitch = Math.min(2, pitch)
    u.rate = rate
    u.volume = 1
    synth.speak(u)
  }
  // klein moment voor de fanfare
  setTimeout(() => {
    say(`${nickname} serveert!`, { pitch: base + 0.25, rate: 0.95 })
    say('Gefeliciteerd!!', { pitch: base + 0.45, rate: 1.05 })
  }, 450)
}

// ─── Vakken voor multi-touch games ──────────────────────────────────────────
// Iedere speler heeft een eigen vak; iedereen tikt tegelijk op zijn eigen vak.
// Pointer-events werken met meerdere vingers tegelijk op verschillende vakken.
// Vakken volgen de opstelling van de startpagina: team 1 links (eerste speler
// boven, tweede onder), team 2 rechts. Zo weet iedereen waar hij moet zitten.
export const seatGrid = (n) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gridTemplateRows: `repeat(${Math.max(1, Math.ceil(n / 2))}, auto)`,
  gridAutoFlow: n > 2 ? 'column' : 'row',
})

export function TouchZones({ candidates, onTap, renderZone, zoneStyle, className = '' }) {
  return (
    <div
      className={`gap-3 w-full max-w-sm select-none ${className}`}
      style={{ ...seatGrid(candidates.length), touchAction: 'none', WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {candidates.map((p, i) => (
        <div
          key={p.id}
          onPointerDown={(e) => {
            e.preventDefault()
            onTap(p, i, e)
          }}
          className="aspect-square rounded-3xl flex flex-col items-center justify-center gap-1 transition-colors duration-150 text-white"
          style={{
            touchAction: 'none',
            border: `3px solid ${COLORS[i % COLORS.length]}`,
            background: 'rgba(255,255,255,0.08)',
            ...(zoneStyle?.(p, i) ?? {}),
          }}
        >
          {renderZone(p, i)}
        </div>
      ))}
    </div>
  )
}

// Groot aftel-cijfer met piepjes: 3, 2, 1, GO!
export async function countdown(setLabel, from = 3) {
  for (let n = from; n > 0; n--) {
    setLabel(String(n))
    beep(660, 120)
    await sleep(700)
  }
  setLabel('GO!')
  beep(1320, 220)
}

// Bewaakt async stappen van een game. `alive` is false na het sluiten;
// `begin()` start een nieuwe reeks en geeft een `stale()`-check terug die true
// wordt zodra die reeks achterhaald is (game gesloten of opnieuw gestart).
// Werkt ook met React StrictMode, dat effects in dev dubbel uitvoert.
export function useGameGuard() {
  const alive = useRef(true)
  const gen = useRef(0)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      gen.current++
    }
  }, [])
  const begin = () => {
    const my = ++gen.current
    return () => !alive.current || gen.current !== my
  }
  return { alive, begin }
}

// ─── Instelling: minigames of automatisch kiezen ───────────────────────────
// Per sessie bewaard op dit toestel. 'games' = minigame, 'auto' = meteen
// willekeurig een serveerder aanwijzen.
const serveModeKey = (sessionId) => `padel:serveMode:${sessionId}`

export function getServeMode(sessionId) {
  try {
    return localStorage.getItem(serveModeKey(sessionId)) === 'auto' ? 'auto' : 'games'
  } catch {
    return 'games'
  }
}

export function setServeMode(sessionId, mode) {
  try {
    localStorage.setItem(serveModeKey(sessionId), mode)
  } catch {
    /* opslag niet beschikbaar */
  }
}

// Keuzeschakelaar die zowel bij een nieuwe sessie als tijdens de sessie wordt gebruikt
// compact: kleine variant (tijdens een sessie onderaan de pagina)
export function ServeModeToggle({ value, onChange, dark = false, compact = false }) {
  const opts = [
    { id: 'games', label: '🎮 Met minigames' },
    { id: 'auto', label: '⚡ Automatisch' },
  ]
  return (
    <div className={`flex gap-1 ${compact ? 'rounded-lg p-0.5' : 'rounded-xl p-1'} ${dark ? 'bg-white/10' : 'bg-gray-100'}`}>
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`${compact ? 'px-2.5 py-1 rounded-md text-xs' : 'flex-1 py-2 rounded-lg text-sm'} font-semibold transition-colors ${
            value === o.id
              ? 'bg-primary text-white shadow-sm'
              : dark
              ? 'text-white/70'
              : 'text-gray-600'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ─── Serveerbonus ───────────────────────────────────────────────────────────
// Wie deze sessie minder vaak heeft geserveerd, maakt bij de geluksspellen iets
// meer kans. Per ronde onthouden we wie er serveerde, zodat 'Opnieuw' in
// dezelfde ronde niet dubbel telt. Bron: de database (schedule.server_id, voor
// alle telefoons samen); dit toestel onthoudt het ook, als reserve.
// Bonus: +15% gewicht per keer minder geserveerd dan de koploper, max +45%.
// Met 4 spelers is dat hooguit ~33% kans in plaats van 25%.
const SERVE_BONUS_STEP = 0.15
const SERVE_BONUS_MAX = 0.45
const servesKey = (sessionId) => `padel:serves:${sessionId}`

function readServes(sessionId) {
  try {
    return JSON.parse(localStorage.getItem(servesKey(sessionId)) || '{}')
  } catch {
    return {}
  }
}

export function recordServe(sessionId, round, playerId) {
  try {
    const all = readServes(sessionId)
    all[round] = playerId
    localStorage.setItem(servesKey(sessionId), JSON.stringify(all))
  } catch {
    /* opslag niet beschikbaar */
  }
}

// Gewicht per speler (id -> 1..1.45) voor deze ronde.
// dbServers: { ronde: spelerId } uit de database; gaat vóór wat dit toestel weet.
export function serveWeights(sessionId, candidates, currentRound, dbServers = {}) {
  const all = { ...readServes(sessionId), ...dbServers }
  const count = {}
  Object.entries(all).forEach(([round, pid]) => {
    if (Number(round) !== Number(currentRound)) count[pid] = (count[pid] || 0) + 1
  })
  const max = Math.max(0, ...candidates.map((c) => count[c.id] || 0))
  return Object.fromEntries(
    candidates.map((c) => [c.id, 1 + Math.min(SERVE_BONUS_MAX, SERVE_BONUS_STEP * (max - (count[c.id] || 0)))])
  )
}

// De picker zet de gewichten voor de lopende ronde; de spellen lezen ze hier.
let luckWeights = {}
export function setLuckWeights(weights) {
  luckWeights = weights || {}
}
const weightOf = (p) => luckWeights[p?.id] ?? 1

// Gewogen willekeurige keuze (zonder bonus: gewoon eerlijk)
export function luckyPick(arr) {
  const total = arr.reduce((s, p) => s + weightOf(p), 0)
  let r = Math.random() * total
  for (const p of arr) {
    r -= weightOf(p)
    if (r < 0) return p
  }
  return arr[arr.length - 1]
}

export const luckyIndex = (arr) => arr.indexOf(luckyPick(arr))

// Gewogen volgorde (spelers met bonus staan vaker vooraan)
export function luckyOrder(arr) {
  return arr
    .map((p) => ({ p, key: Math.random() ** (1 / weightOf(p)) }))
    .sort((a, b) => b.key - a.key)
    .map((x) => x.p)
}

// ─── Padel-sfeer ────────────────────────────────────────────────────────────
// "Pok": het geluid van een bal op een racket (korte tik + doffe toon)
export function pok(delay = 0) {
  if (!audioCtx) return
  const t = audioCtx.currentTime + delay / 1000
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(520, t)
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.08)
  gain.gain.setValueAtTime(0.5, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
  osc.connect(gain).connect(audioCtx.destination)
  osc.start(t)
  osc.stop(t + 0.14)
  // korte 'tik' van de snaren
  const len = 0.02
  const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * len), audioCtx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const src = audioCtx.createBufferSource()
  const g2 = audioCtx.createGain()
  g2.gain.value = 0.25
  src.buffer = buf
  src.connect(g2).connect(audioCtx.destination)
  src.start(t)
}

// Getekende padelbal: geel vilt met de witte naad
export const PadelBall = memo(function PadelBall({ size = 24, style, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={style} className={className}>
      <defs>
        <radialGradient id="pbFelt" cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#f4ff8a" />
          <stop offset=".6" stopColor="#d4e83a" />
          <stop offset="1" stopColor="#9fb520" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="url(#pbFelt)" />
      <path d="M 6 8 Q 17 20 6 32" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M 34 8 Q 23 20 34 32" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
})

// Regen van padelballen bij de uitslag
export function BallConfetti({ count = 26 }) {
  const [balls] = useState(() =>
    Array.from({ length: count }, () => ({
      x: Math.random() * 100,
      size: 16 + Math.random() * 18,
      dur: 2.6 + Math.random() * 1.2,
      b1: 14 + Math.random() * 14, // eerste stuiter (vh)
      delay: Math.random() * 0.9,
      spin: (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 360),
      drift: (Math.random() - 0.5) * 80,
    }))
  )
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-[70]">
      {balls.map((b, i) => (
        <div
          key={i}
          className="absolute -top-10"
          style={{
            left: `${b.x}%`,
            '--drift': `${b.drift}px`,
            '--spin': `${b.spin}deg`,
            '--b1': `${b.b1}vh`,
            '--b2': `${b.b1 * 0.35}vh`,
            animation: `ballfall ${b.dur}s ${b.delay}s both`,
          }}
        >
          <PadelBall size={b.size} />
        </div>
      ))}
    </div>
  )
}

// Tekst in de stijl van een digitaal scorebord langs de baan
export function Led({ children, className = '', as: Tag = 'span' }) {
  return <Tag className={`led ${className}`}>{children}</Tag>
}

// Padelbaan van bovenaf (subtiel): donkerblauw, zachte lijnen, glazen
// achterwanden, gaas aan de zijkanten en een net in het midden.
// Wordt gebruikt als achtergrond van de minigames én als speelveld.
export const PadelCourt = memo(function PadelCourt({ className = '', style, children }) {
  return (
    <div className={`overflow-hidden rounded-3xl ${className}`} style={style}>
      <div className="absolute inset-0 rounded-3xl" style={{ background: 'rgba(186,230,253,.18)' }} />
      {/* speelvlak */}
      <div className="absolute rounded-md" style={{ inset: 12, background: '#1e3a8a' }} />
      {/* glas (achterwanden) en gaas (zijkanten) */}
      <div
        className="absolute inset-x-0 top-0 h-3"
        style={{ background: 'linear-gradient(rgba(224,242,254,.45), rgba(186,230,253,.2))' }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-3"
        style={{ background: 'linear-gradient(rgba(186,230,253,.2), rgba(224,242,254,.45))' }}
      />
      {['left-0', 'right-0'].map((side) => (
        <div
          key={side}
          className={`absolute ${side} top-[30%] bottom-[30%] w-3`}
          style={{ background: 'repeating-linear-gradient(45deg, rgba(255,255,255,.22) 0 1px, transparent 1px 6px)' }}
        />
      ))}
      {/* servicelijnen en middenlijn */}
      <div className="absolute h-0.5 bg-white/35" style={{ left: 12, right: 12, top: '24%' }} />
      <div className="absolute h-0.5 bg-white/35" style={{ left: 12, right: 12, bottom: '24%' }} />
      <div className="absolute w-0.5 bg-white/35" style={{ left: 'calc(50% - 1px)', top: '24%', bottom: '24%' }} />
      {/* net */}
      <div
        className="absolute h-2.5"
        style={{
          left: 4,
          right: 4,
          top: 'calc(50% - 5px)',
          opacity: 0.55,
          background: 'repeating-linear-gradient(90deg, rgba(255,255,255,.9) 0 2px, rgba(17,24,39,.85) 2px 6px)',
          borderTop: '2px solid #fff',
          borderBottom: '2px solid #fff',
        }}
      />
      {children}
    </div>
  )
})
