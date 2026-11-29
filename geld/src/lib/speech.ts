// Voorlezen met een Nederlandse stem (zelfde stemkeuze als de minigames in de padelapp:
// liefst een mannenstem, en een natuurlijk klinkende als die er is).

const MALE_HINTS = ['xander', 'maarten', 'frank', 'guus', 'arnaud', 'bram', 'daan', 'male', 'man', 'nl-nl-x-bmh', 'nl-nl-x-dma', 'nl-nl-x-lfc']
const FEMALE_HINTS = ['claire', 'colette', 'fenna', 'ellen', 'female', 'vrouw']
const QUALITY_HINTS = ['natural', 'online', 'neural', 'enhanced', 'premium', 'siri']

const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function pickDutchVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const dutch = voices.filter((v) => v.lang?.toLowerCase().replace('_', '-').startsWith('nl'))
  if (!dutch.length) return null
  const score = (v: SpeechSynthesisVoice) => {
    const n = `${v.name} ${v.voiceURI}`.toLowerCase()
    let s = 0
    if (MALE_HINTS.some((h) => n.includes(h))) s += 10
    if (FEMALE_HINTS.some((h) => n.includes(h))) s -= 10
    if (QUALITY_HINTS.some((h) => n.includes(h))) s += 3
    if (v.lang?.toLowerCase().includes('nl-nl')) s += 1 // liever Nederlands dan Vlaams
    return s
  }
  return [...dutch].sort((a, b) => score(b) - score(a))[0]
}

// de stemmenlijst komt in veel browsers pas even later binnen
function voices(ms = 1200): Promise<SpeechSynthesisVoice[]> {
  const now = window.speechSynthesis.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => resolve(window.speechSynthesis.getVoices())
    window.speechSynthesis.addEventListener?.('voiceschanged', done, { once: true })
    setTimeout(done, ms)
  })
}

export const canSpeak = supported

export async function speak(text: string) {
  if (!supported()) return
  const synth = window.speechSynthesis
  synth.cancel()
  const voice = pickDutchVoice(await voices())
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang || 'nl-NL'
  if (voice) u.voice = voice
  u.rate = 0.95
  u.pitch = 1.1
  synth.speak(u)
}
