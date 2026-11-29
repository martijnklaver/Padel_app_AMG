// Lijsten op volgorde van laatste activiteit. De app opent in de bovenste.
import type { List, Settlement, Transaction } from './types'

export function byRecent(lists: List[], txs: Transaction[], settlements: Settlement[]): List[] {
  const last = new Map<string, string>()
  const bump = (id: string, at: string) => {
    if (at > (last.get(id) ?? '')) last.set(id, at)
  }
  lists.forEach((l) => bump(l.id, l.created_at))
  txs.forEach((t) => bump(t.list_id, t.updated_at > t.created_at ? t.updated_at : t.created_at))
  settlements.forEach((s) => bump(s.list_id, s.created_at))
  return [...lists].sort((a, b) => (last.get(b.id) ?? '').localeCompare(last.get(a.id) ?? ''))
}

// de actieve lijst waar het laatst iets gebeurde (null = geen actieve lijsten)
export function mostRecentList(lists: List[], txs: Transaction[], settlements: Settlement[]): List | null {
  return byRecent(lists, txs, settlements).find((l) => !l.archived) ?? null
}
