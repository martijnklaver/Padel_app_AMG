// Gedeelde login voor alle Haarlem Boys-apps.
//
// Supabase bewaart de login standaard per adres (localStorage). Wij bewaren hem
// in een cookie voor heel .haarlemboys.nl, zodat je na één keer inloggen op de
// startpagina ook in padel.haarlemboys.nl en moneys.haarlemboys.nl bent ingelogd.
//
// Een cookie mag maar ~4 KB zijn en een Supabase-sessie is soms groter, dus de
// waarde wordt over meerdere cookies verdeeld: hb-auth.0, hb-auth.1, …
//
// Dit bestand gebruikt bewust geen packages: elke app maakt zelf zijn
// Supabase-client en geeft deze opslag mee (zie AUTH_OPTIONS).

const CHUNK = 3000 // tekens per cookie (na encoderen), ruim onder de 4 KB
const MAX_AGE = 60 * 60 * 24 * 400 // 400 dagen: het maximum dat browsers toestaan

function cookieDomain() {
  const host = window.location.hostname
  return host === 'haarlemboys.nl' || host.endsWith('.haarlemboys.nl') ? '; Domain=.haarlemboys.nl' : ''
}

function writeCookie(name, value, maxAge) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${cookieDomain()}${secure}`
}

function readCookies() {
  const out = {}
  document.cookie.split('; ').forEach((part) => {
    if (!part) return
    const i = part.indexOf('=')
    out[part.slice(0, i)] = part.slice(i + 1)
  })
  return out
}

function chunkNames(key, all) {
  return Object.keys(all).filter((n) => n === key || n.startsWith(`${key}.`))
}

export const cookieStorage = {
  getItem(key) {
    const all = readCookies()
    if (all[key] !== undefined) return decodeURIComponent(all[key])
    let value = ''
    for (let i = 0; all[`${key}.${i}`] !== undefined; i++) value += all[`${key}.${i}`]
    return value ? decodeURIComponent(value) : null
  },
  setItem(key, value) {
    this.removeItem(key)
    const encoded = encodeURIComponent(value)
    for (let i = 0; i * CHUNK < encoded.length; i++) {
      writeCookie(`${key}.${i}`, encoded.slice(i * CHUNK, (i + 1) * CHUNK), MAX_AGE)
    }
  },
  removeItem(key) {
    chunkNames(key, readCookies()).forEach((n) => writeCookie(n, '', 0))
  },
}

// Opties voor createClient(url, key, AUTH_OPTIONS) in elke app
export const AUTH_OPTIONS = {
  auth: {
    storage: cookieStorage,
    storageKey: 'hb-auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // 'implicit': de link uit de mail (uitnodiging of wachtwoord vergeten) werkt
    // ook als je hem in een andere browser opent dan waar je hem aanvroeg
    flowType: 'implicit',
  },
}

// Adres van de startpagina (inloggen) — lokaal draait die op poort 5180
export function homeUrl() {
  const { hostname, protocol } = window.location
  if (hostname === 'haarlemboys.nl' || hostname.endsWith('.haarlemboys.nl')) return 'https://haarlemboys.nl'
  return `${protocol}//${hostname}:5180`
}

// Alleen terugsturen naar onze eigen apps (geen open redirect)
export function isSafeNext(url) {
  try {
    const u = new URL(url)
    const h = u.hostname
    return h === 'haarlemboys.nl' || h.endsWith('.haarlemboys.nl') || h === 'localhost' || h === '127.0.0.1'
  } catch {
    return false
  }
}
