import { useEffect, useState, type ReactNode } from 'react'
import { AppProvider, useApp } from './store'
import { match, navigate, useLocation } from './router'
import { mostRecentList } from './lib/recent'
import { memoryApi } from './data/memoryApi'
import { supabase, supabaseApi } from './data/supabaseApi'
import { homeUrl } from '../../shared/authStorage'
import { Skeleton, Toasts } from './ui/ui'
import { ConfirmProvider } from './ui/confirm'
import ListsScreen from './screens/ListsScreen'
import ListScreen from './screens/ListScreen'
import TransactionEditor from './screens/TransactionEditor'
import SettleScreen from './screens/SettleScreen'
import ListSettings from './screens/ListSettings'
import PrintScreen from './screens/PrintScreen'
import type { TxType } from './lib/types'

// Demo-modus (nep-data in de browser): alleen tijdens lokaal ontwikkelen, via ?demo
const DEMO =
  import.meta.env.DEV &&
  (new URLSearchParams(window.location.search).has('demo') ? (sessionStorage.setItem('geld-demo', '1'), true) : sessionStorage.getItem('geld-demo') === '1')

export default function App() {
  if (DEMO)
    return (
      <AppProvider api={memoryApi} demo>
        <ConfirmProvider>
          <Routes />
        </ConfirmProvider>
      </AppProvider>
    )
  return (
    <AuthGate>
      <AppProvider api={supabaseApi} demo={false}>
        <ConfirmProvider>
          <Routes />
        </ConfirmProvider>
      </AppProvider>
    </AuthGate>
  )
}

// Alleen voor ingelogde spelers; inloggen gebeurt op de startpagina
function AuthGate({ children }: { children: ReactNode }) {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    const toLogin = () => window.location.replace(`${homeUrl()}/?next=${encodeURIComponent(window.location.href)}`)
    supabase.auth.getSession().then(({ data }) => (data.session ? setOk(true) : toLogin()))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) toLogin()
    })
    return () => sub.subscription.unsubscribe()
  }, [])
  return ok ? <>{children}</> : <Loading />
}

// laad-skelet in de vorm van het lijstenoverzicht (voelt sneller dan "Laden…")
function Loading() {
  return (
    <div className="max-w-lg mx-auto px-4 pt-12" aria-busy="true" aria-label="Laden">
      <Skeleton className="h-4 w-28 mb-3" />
      <Skeleton className="h-8 w-56 mb-6" />
      <Skeleton className="h-28 mb-3" />
      <Skeleton className="h-28 mb-3" />
      <Skeleton className="h-28" />
    </div>
  )
}

function Routes() {
  const { data, loadError, reload } = useApp()
  const { path, query } = useLocation()
  // nieuwe pagina: bovenaan beginnen
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])
  // de app opent in de lijst waar het laatst iets gebeurde; het overzicht staat op /lijsten
  const start = data && path === '/' ? mostRecentList(data.lists, data.transactions, data.settlements) : null
  useEffect(() => {
    if (start) navigate(`/lijst/${start.id}`, { replace: true })
  }, [start])

  if (loadError && !data)
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-4xl">😕</p>
        <p className="font-bold">Laden lukt niet</p>
        <p className="text-sm text-gray-500 max-w-xs">{loadError}</p>
        <button onClick={reload} className="bg-primary text-white font-bold rounded-xl px-4 py-2">
          Opnieuw
        </button>
      </div>
    )
  if (!data) return <Loading />

  let screen: ReactNode
  let m: Record<string, string> | null
  if ((m = match('/lijst/:id/nieuw', path))) screen = <TransactionEditor listId={m.id} fromId={query.get('van') ?? undefined} initialType={(query.get('type') as TxType) ?? undefined} />
  else if ((m = match('/lijst/:id/t/:tx', path))) screen = <TransactionEditor listId={m.id} txId={m.tx} />
  else if ((m = match('/lijst/:id/verrekenen', path))) screen = <SettleScreen listId={m.id} />
  else if ((m = match('/lijst/:id/instellingen', path))) screen = <ListSettings listId={m.id} />
  else if ((m = match('/lijst/:id/afdrukken', path))) screen = <PrintScreen listId={m.id} />
  else if ((m = match('/lijst/:id/saldi', path))) screen = <ListScreen listId={m.id} tab="saldi" />
  else if ((m = match('/lijst/:id/inzichten', path))) screen = <ListScreen listId={m.id} tab="inzichten" />
  else if ((m = match('/lijst/:id/fotos', path))) screen = <ListScreen listId={m.id} tab="fotos" />
  else if ((m = match('/lijst/:id/verrekeningen', path))) screen = <ListScreen listId={m.id} tab="verrekeningen" />
  else if ((m = match('/lijst/:id', path))) screen = <ListScreen listId={m.id} tab="transacties" />
  else if (path === '/lijsten') screen = <ListsScreen />
  else if (start) screen = <ListScreen listId={start.id} tab="transacties" />
  else screen = <ListsScreen />

  return (
    <>
      {screen}
      <Toasts />
    </>
  )
}
