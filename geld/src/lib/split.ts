// Verdeellogica. Alles in hele centen; het totaal van de aandelen klopt altijd
// exact met het bedrag.
//
// Afronding (grootste-rest-methode): iedereen krijgt eerst het naar beneden
// afgeronde deel. De overgebleven centen gaan één voor één naar wie het grootste
// afgeronde stukje miste; bij gelijkspel naar wie eerder in de lijst staat.
// Zo is de uitkomst altijd hetzelfde (deterministisch).

import type { Share, SplitMethod } from './types'

export type SplitInput = {
  method: SplitMethod
  total: number // centen
  order: string[] // deelnemers in vaste volgorde
  weights: Record<string, number> // zie Share.weight
}

export type SplitResult =
  | { ok: true; shares: Share[] }
  | { ok: false; error: string; shares: Share[]; remaining?: number }

// Verdeel `total` centen naar verhouding van `weights` (alle >= 0)
export function distribute(total: number, ids: string[], weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum <= 0 || ids.length === 0) return ids.map(() => 0)
  const exact = weights.map((w) => (total * w) / sum)
  const base = exact.map((v) => Math.floor(v + 1e-9))
  let rest = total - base.reduce((a, b) => a + b, 0)
  // indices op volgorde van grootste rest; gelijke rest: eerdere positie eerst
  const order = exact
    .map((v, i) => ({ i, frac: v - base[i] }))
    .filter((x) => weights[x.i] > 0)
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (let k = 0; rest > 0 && order.length; k = (k + 1) % order.length) {
    base[order[k].i] += 1
    rest--
  }
  return base
}

const toShares = (ids: string[], amounts: number[], weights: number[]): Share[] =>
  ids.map((id, i) => ({ player_id: id, amount_cents: amounts[i], weight: weights[i] }))

// Procenten naar hele honderdsten (basispunten), zodat 33,33 + 33,33 + 33,34 exact 100 is
const toBasisPoints = (p: number) => Math.round(p * 100)

export function split({ method, total, order, weights }: SplitInput): SplitResult {
  const w = (id: string) => Math.max(0, Number(weights[id]) || 0)

  if (total <= 0) return { ok: false, error: 'Vul een bedrag in.', shares: [] }

  if (method === 'equal' || method === 'shares') {
    const ids = order.filter((id) => w(id) > 0)
    if (!ids.length) return { ok: false, error: 'Kies voor wie deze uitgave is.', shares: [] }
    // gelijk = iedereen gewicht 1; delen = het opgegeven aantal delen
    const ws = ids.map((id) => (method === 'equal' ? 1 : w(id)))
    return { ok: true, shares: toShares(ids, distribute(total, ids, ws), ws) }
  }

  if (method === 'percent') {
    const ids = order.filter((id) => w(id) > 0)
    const bp = ids.map((id) => toBasisPoints(w(id)))
    const sum = bp.reduce((a, b) => a + b, 0)
    const shares = toShares(ids, distribute(total, ids, bp), ids.map(w))
    if (!ids.length) return { ok: false, error: 'Verdeel 100% over de deelnemers.', shares: [] }
    if (sum !== 10000) {
      const left = (10000 - sum) / 100
      return {
        ok: false,
        error: left > 0 ? `Nog ${fmtPct(left)} te verdelen.` : `${fmtPct(-left)} te veel.`,
        shares,
      }
    }
    return { ok: true, shares }
  }

  // exacte bedragen: weights zijn centen per persoon
  const ids = order.filter((id) => w(id) > 0)
  const amounts = ids.map((id) => Math.round(w(id)))
  const remaining = total - amounts.reduce((a, b) => a + b, 0)
  const shares = toShares(ids, amounts, amounts)
  if (!ids.length) return { ok: false, error: 'Vul per persoon een bedrag in.', shares: [], remaining }
  if (remaining !== 0) {
    return {
      ok: false,
      error: remaining > 0 ? 'Er is nog een bedrag niet verdeeld.' : 'De bedragen zijn samen meer dan het totaal.',
      shares,
      remaining,
    }
  }
  return { ok: true, shares }
}

export function fmtPct(p: number): string {
  return `${p.toLocaleString('nl-NL', { maximumFractionDigits: 2 })}%`
}
