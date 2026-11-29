import { useEffect, useState } from 'react'
import { supabase, linkType } from './supabase'
import { isSafeNext } from '../../shared/authStorage'

// ─── De apps op de startpagina ───────────────────────────────────────────────
const local = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
const APPS = [
  {
    id: 'padel',
    icon: '🎾',
    name: 'Padel met de boys',
    desc: 'Sessies, uitslagen en minigames',
    url: local ? `http://${window.location.hostname}:5175` : 'https://padel.haarlemboys.nl',
  },
  {
    id: 'moneys',
    icon: '💶',
    name: 'Moneys met de boys',
    desc: 'Wie betaalt wat: uitgaven delen en verrekenen',
    url: local ? `http://${window.location.hostname}:5181` : 'https://moneys.haarlemboys.nl',
  },
]

// Waar je na het inloggen heen gaat: ?next=… (alleen onze eigen apps)
function nextUrl() {
  const next = new URLSearchParams(window.location.search).get('next')
  return next && isSafeNext(next) ? next : null
}

// Foutmeldingen van Supabase in begrijpelijk Nederlands
function nlError(error) {
  const m = (error?.message || '').toLowerCase()
  if (m.includes('invalid login credentials')) return 'E-mail of wachtwoord klopt niet.'
  if (m.includes('email not confirmed')) return 'Je account is nog niet bevestigd. Kijk in je mail.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Te vaak geprobeerd. Wacht even en probeer het opnieuw.'
  if (m.includes('should be different')) return 'Kies een ander wachtwoord dan je huidige.'
  if (m.includes('password should be at least')) return 'Je wachtwoord is te kort.'
  if (m.includes('expired') || m.includes('invalid')) return 'Deze link is verlopen. Vraag een nieuwe aan.'
  if (m.includes('fetch') || m.includes('network')) return 'Geen verbinding. Probeer het opnieuw.'
  return 'Er ging iets mis. Probeer het opnieuw.'
}

export default function App() {
  const [session, setSession] = useState(undefined) // undefined = nog aan het laden
  // via een mail-link binnengekomen: eerst een (nieuw) wachtwoord kiezen
  const [mustSetPassword, setMustSetPassword] = useState(linkType === 'invite' || linkType === 'recovery')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setMustSetPassword(true)
      setSession(s ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // ingelogd en een app vroeg om terug te keren: direct door
  useEffect(() => {
    if (session && !mustSetPassword) {
      const next = nextUrl()
      if (next) window.location.replace(next)
    }
  }, [session, mustSetPassword])

  if (session === undefined) return <Shell><p className="text-center text-gray-400">Laden…</p></Shell>
  if (session && mustSetPassword)
    return (
      <Shell>
        <SetPassword
          isInvite={linkType === 'invite'}
          onDone={() => {
            setMustSetPassword(false)
            // de gegevens uit de mail-link uit het adres halen
            window.history.replaceState(null, '', window.location.pathname + window.location.search)
          }}
        />
      </Shell>
    )
  if (!session) return <Shell><LoginFlow /></Shell>
  return <Shell><Home session={session} /></Shell>
}

// ─── Opmaak ──────────────────────────────────────────────────────────────────
function Shell({ children }) {
  return (
    <div className="min-h-full flex flex-col items-center px-5 py-10" style={{ paddingTop: 'max(2.5rem, env(safe-area-inset-top))' }}>
      <div className="flex items-center gap-3 mb-8">
        <img src="/hb.svg" alt="" className="w-11 h-11" />
        <h1 className="text-2xl font-bold tracking-tight">Haarlem Boys</h1>
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  )
}

function Card({ title, children }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
      {title && <h2 className="text-lg font-bold mb-4">{title}</h2>}
      {children}
    </div>
  )
}

function Field({ label, ...props }) {
  return (
    <label className="block mb-3">
      <span className="block text-sm font-medium text-gray-700 mb-1">{label}</span>
      <input
        {...props}
        className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
    </label>
  )
}

function Button({ busy, children, ...props }) {
  return (
    <button
      {...props}
      disabled={busy || props.disabled}
      className="w-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white font-bold rounded-xl py-3 mt-1"
    >
      {busy ? 'Even geduld…' : children}
    </button>
  )
}

function ErrorText({ children }) {
  return children ? <p className="text-sm text-red-600 mb-3">{children}</p> : null
}

// ─── Inloggen en wachtwoord vergeten ─────────────────────────────────────────
function LoginFlow() {
  const [mode, setMode] = useState('login') // login | forgot | sent
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const login = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(nlError(error))
  }

  const forgot = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/`,
    })
    setBusy(false)
    // ook bij een onbekend adres dezelfde melding: verraad niet wie er een account heeft
    if (error && !/user|not found/i.test(error.message)) setError(nlError(error))
    else setMode('sent')
  }

  if (mode === 'sent')
    return (
      <Card title="Check je mail">
        <p className="text-gray-600 mb-4">
          Als <b>{email.trim()}</b> bij ons bekend is, krijg je zo een mail met een link om een nieuw wachtwoord te kiezen.
        </p>
        <button className="text-primary font-semibold" onClick={() => setMode('login')}>
          ← Terug naar inloggen
        </button>
      </Card>
    )

  if (mode === 'forgot')
    return (
      <Card title="Wachtwoord vergeten">
        <form onSubmit={forgot}>
          <p className="text-sm text-gray-600 mb-4">Vul je e-mailadres in. Je krijgt een link om een nieuw wachtwoord te kiezen.</p>
          <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <ErrorText>{error}</ErrorText>
          <Button busy={busy} type="submit">Stuur link</Button>
        </form>
        <button className="text-sm text-gray-500 mt-4" onClick={() => { setError(''); setMode('login') }}>
          ← Terug naar inloggen
        </button>
      </Card>
    )

  return (
    <Card title="Inloggen">
      <form onSubmit={login}>
        <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Wachtwoord"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <Button busy={busy} type="submit">Inloggen</Button>
      </form>
      <button className="text-sm text-primary font-semibold mt-4" onClick={() => { setError(''); setMode('forgot') }}>
        Wachtwoord vergeten?
      </button>
    </Card>
  )
}

// ─── Nieuw wachtwoord kiezen (na uitnodiging of 'wachtwoord vergeten') ───────
function SetPassword({ isInvite, onDone }) {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (e) => {
    e.preventDefault()
    if (password.length < 8) return setError('Kies minstens 8 tekens.')
    if (password !== repeat) return setError('De wachtwoorden zijn niet hetzelfde.')
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(nlError(error))
    else onDone()
  }

  return (
    <Card title={isInvite ? 'Welkom! Kies je wachtwoord' : 'Kies een nieuw wachtwoord'}>
      <form onSubmit={save}>
        <Field label="Nieuw wachtwoord" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Field label="Nog een keer" type="password" autoComplete="new-password" required value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        <ErrorText>{error}</ErrorText>
        <Button busy={busy} type="submit">Opslaan</Button>
      </form>
    </Card>
  )
}

// ─── Startpagina met de apps ─────────────────────────────────────────────────
function Home({ session }) {
  const [player, setPlayer] = useState(null)

  useEffect(() => {
    // welke speler hoort bij dit account (kolom players.user_id)
    supabase
      .from('players')
      .select('id, name, avatar_url')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => setPlayer(data ?? null))
  }, [session.user.id])

  const name = player?.name ?? session.user.email

  return (
    <>
      <div className="flex items-center gap-3 mb-5">
        {player?.avatar_url ? (
          <img src={player.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover" />
        ) : (
          <div className="w-12 h-12 rounded-full bg-primary-light text-primary font-bold flex items-center justify-center text-lg">
            {name.charAt(0).toUpperCase()}
          </div>
        )}
        <div>
          <p className="text-sm text-gray-500">Ingelogd als</p>
          <p className="font-bold text-lg leading-tight">{name}</p>
        </div>
      </div>

      <div className="grid gap-3">
        {APPS.map((app) =>
          app.url ? (
            <a
              key={app.id}
              href={app.url}
              className="flex items-center gap-4 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 active:scale-[.98] transition-transform"
            >
              <span className="text-4xl">{app.icon}</span>
              <span className="flex-1">
                <span className="block font-bold text-lg">{app.name}</span>
                <span className="block text-sm text-gray-500">{app.desc}</span>
              </span>
              <span className="text-primary text-2xl">›</span>
            </a>
          ) : (
            <div key={app.id} className="flex items-center gap-4 bg-white/60 rounded-2xl border border-dashed border-gray-200 p-4 opacity-70">
              <span className="text-4xl grayscale">{app.icon}</span>
              <span className="flex-1">
                <span className="block font-bold text-lg">{app.name}</span>
                <span className="block text-sm text-gray-500">{app.desc}</span>
              </span>
            </div>
          )
        )}
      </div>

      <button className="w-full text-sm text-gray-500 mt-8" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
        Uitloggen
      </button>
    </>
  )
}
