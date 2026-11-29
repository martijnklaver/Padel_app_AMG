// Zoeken en filteren in de transacties van een lijst
import type { Transaction } from './types'
import { canonicalCategory } from './categories'

export type TxFilter = {
  text: string
  categories: string[] // leeg = alle; '' = zonder categorie
  people: string[] // betaald door, ontvangen door of deelnemer in de verdeling
  from: string // JJJJ-MM-DD of ''
  to: string
}

export const EMPTY_FILTER: TxFilter = { text: '', categories: [], people: [], from: '', to: '' }

export function isFiltering(f: TxFilter) {
  return !!(f.text.trim() || f.categories.length || f.people.length || f.from || f.to)
}

// hoofdletters en accenten maken niet uit: "cafe" vindt "Café"
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function matches(t: Transaction, f: TxFilter, nameOf: (id: string) => string): boolean {
  const q = norm(f.text.trim())
  if (q) {
    const hay = norm([t.description, t.note ?? '', nameOf(t.payer_id), t.to_id ? nameOf(t.to_id) : ''].join(' '))
    // ook zoeken op bedrag: "12,5" vindt € 12,50
    const amount = (t.amount_cents / 100).toFixed(2)
    const byText = q.split(/\s+/).every((w) => hay.includes(w))
    const byAmount = /^\d+([.,]\d*)?$/.test(q) && amount.startsWith(q.replace(',', '.'))
    if (!byText && !byAmount) return false
  }
  if (f.categories.length && !f.categories.includes(canonicalCategory(t.category) ?? '')) return false
  if (f.people.length) {
    const involved = [t.payer_id, t.to_id, ...t.shares.filter((s) => s.amount_cents > 0).map((s) => s.player_id)]
    if (!f.people.some((p) => involved.includes(p))) return false
  }
  if (f.from && t.date < f.from) return false
  if (f.to && t.date > f.to) return false
  return true
}
