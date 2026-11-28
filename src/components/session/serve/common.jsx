import { useEffect, useRef } from 'react'

// Gedeelde bouwstenen voor de "Wie serveert?"-minigames.
// Serveren is een beloning: in elke game wint de beste (of de gelukkigste).

// Kleurenblind-vriendelijk palet (zelfde als de prestatiegrafiek)
export const COLORS = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9']

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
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

// Superenthousiaste omroeper (hoge, snelle stem)
export function announce(nickname) {
  if (!('speechSynthesis' in window)) return
  const synth = window.speechSynthesis
  synth.cancel()
  const text = `${nickname} serveert, gefeliciteerd!`
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'nl-NL'
  u.pitch = 1.5
  u.rate = 1.12
  u.volume = 1
  const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('nl'))
  if (voice) u.voice = voice
  // klein moment voor de fanfare
  setTimeout(() => synth.speak(u), 350)
}

// ─── Vakken voor multi-touch games ──────────────────────────────────────────
// Iedere speler heeft een eigen vak; iedereen tikt tegelijk op zijn eigen vak.
// Pointer-events werken met meerdere vingers tegelijk op verschillende vakken.
export function TouchZones({ candidates, onTap, renderZone, zoneStyle, className = '' }) {
  return (
    <div
      className={`grid grid-cols-2 gap-3 w-full max-w-sm select-none ${className}`}
      style={{ touchAction: 'none', WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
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
