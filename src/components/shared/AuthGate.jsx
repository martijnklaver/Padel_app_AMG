import { useEffect, useState } from 'react'
import { supabase } from '../../supabaseClient'
import { homeUrl } from '../../../shared/authStorage'

// Stuurt naar de startpagina om in te loggen, en daarna terug naar hier
function toLogin() {
  window.location.replace(`${homeUrl()}/?next=${encodeURIComponent(window.location.href)}`)
}

// De padelapp is alleen voor ingelogde spelers. Inloggen gebeurt op de
// startpagina (haarlemboys.nl); de login is via een cookie gedeeld.
export default function AuthGate({ children }) {
  const [ok, setOk] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setOk(true)
      else toLogin()
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) toLogin()
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!ok)
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400">
        Laden…
      </div>
    )
  return children
}
