// Mini-router: echte adressen (/lijst/…), zodat de terugknop van je telefoon werkt
import { useEffect, useState } from 'react'

const EVENT = 'geld:navigate'

export function navigate(path: string, opts: { replace?: boolean } = {}) {
  if (path === window.location.pathname + window.location.search) return
  const depth = (history.state?.depth ?? 0) + (opts.replace ? 0 : 1)
  if (opts.replace) history.replaceState({ depth }, '', path)
  else history.pushState({ depth }, '', path)
  window.dispatchEvent(new Event(EVENT))
  window.scrollTo(0, 0)
}

// Terug binnen de app; kwam je hier direct binnen, dan naar `fallback`
export function goBack(fallback = '/') {
  if ((history.state?.depth ?? 0) > 0) history.back()
  else navigate(fallback, { replace: true })
}

export function useLocation() {
  const read = () => ({ path: window.location.pathname, query: new URLSearchParams(window.location.search) })
  const [loc, setLoc] = useState(read)
  useEffect(() => {
    const update = () => setLoc(read())
    window.addEventListener('popstate', update)
    window.addEventListener(EVENT, update)
    return () => {
      window.removeEventListener('popstate', update)
      window.removeEventListener(EVENT, update)
    }
  }, [])
  return loc
}

// "/lijst/:id/t/:tx" tegen "/lijst/abc/t/123" -> { id: 'abc', tx: '123' }
export function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean)
  const b = path.split('/').filter(Boolean)
  if (a.length !== b.length) return null
  const out: Record<string, string> = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) out[a[i].slice(1)] = decodeURIComponent(b[i])
    else if (a[i] !== b[i]) return null
  }
  return out
}
