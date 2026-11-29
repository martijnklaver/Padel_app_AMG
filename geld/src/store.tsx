// Centrale staat: alle data in één keer geladen (het zijn een paar lijsten van
// vijf vrienden) en opnieuw geladen zodra iemand iets wijzigt.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Api, Snapshot } from './data/api'
import type { Player } from './lib/types'
import { categoriesFor, categoryInfo, type CategoryInfo } from './lib/categories'

type Toast = { id: number; text: string; kind: 'ok' | 'error' }

type Ctx = {
  api: Api
  demo: boolean
  me: Player | null
  data: Snapshot | null
  loadError: string | null
  reload: () => Promise<void>
  player: (id: string | null | undefined) => Player | undefined
  name: (id: string | null | undefined) => string
  // te kiezen categorieën van een lijst, en de gegevens van één categorie
  categories: (listId: string) => CategoryInfo[]
  category: (listId: string, key: string | null) => CategoryInfo
  // voert een wijziging uit, ververst en toont een melding; true = gelukt
  run: (fn: () => Promise<unknown>, okText?: string) => Promise<boolean>
  toasts: Toast[]
}

const AppContext = createContext<Ctx | null>(null)

export function useApp(): Ctx {
  const c = useContext(AppContext)
  if (!c) throw new Error('useApp buiten AppProvider')
  return c
}

export function AppProvider({ api, demo, children }: { api: Api; demo: boolean; children: ReactNode }) {
  const [me, setMe] = useState<Player | null>(null)
  const [data, setData] = useState<Snapshot | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const timer = useRef<number>()

  const reload = useCallback(async () => {
    try {
      const [m, d] = await Promise.all([api.me(), api.loadAll()])
      setMe(m)
      setData(d)
      setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    }
  }, [api])

  // terugkerende transacties die aan de beurt zijn eerst aanmaken, dan laden
  const refresh = useCallback(async () => {
    await api.runRecurring().catch(() => 0)
    await reload()
  }, [api, reload])

  useEffect(() => {
    refresh()
    // wijzigingen van anderen: even wachten (vaak komen er meerdere tegelijk)
    const off = api.subscribe(() => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(reload, 250)
    })
    // terug naar de app na een tijdje: verversen
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      off()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [api, reload, refresh])

  const toast = useCallback((text: string, kind: Toast['kind']) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text, kind }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 5000 : 2200)
  }, [])

  const run = useCallback(
    async (fn: () => Promise<unknown>, okText?: string) => {
      try {
        await fn()
        await reload()
        if (okText) toast(okText, 'ok')
        return true
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Er ging iets mis', 'error')
        return false
      }
    },
    [reload, toast]
  )

  const value = useMemo<Ctx>(() => {
    const byId = new Map((data?.players ?? []).map((p) => [p.id, p]))
    return {
      api,
      demo,
      me,
      data,
      loadError,
      reload,
      run,
      toasts,
      player: (id) => (id ? byId.get(id) : undefined),
      name: (id) => (id ? byId.get(id)?.name ?? 'Onbekend' : 'Onbekend'),
      categories: (listId) => categoriesFor(listId, data?.categories ?? []),
      category: (listId, key) => categoryInfo(key, categoriesFor(listId, data?.categories ?? [])),
    }
  }, [api, demo, me, data, loadError, reload, run, toasts])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
