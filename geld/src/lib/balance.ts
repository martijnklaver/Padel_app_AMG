// Saldo per deelnemer = wat hij betaalde − zijn aandeel. Positief: krijgt geld.
// De som van alle saldi is altijd 0.

import type { Payment, Settlement, Transaction } from './types'

// Wat één transactie met ieders saldo doet
export function effects(tx: Transaction): Map<string, number> {
  const m = new Map<string, number>()
  const add = (id: string, v: number) => m.set(id, (m.get(id) ?? 0) + v)
  if (tx.type === 'transfer') {
    // A betaalt B terug: A heeft betaald (+), B heeft ontvangen (−)
    if (tx.to_id) {
      add(tx.payer_id, tx.amount_cents)
      add(tx.to_id, -tx.amount_cents)
    }
    return m
  }
  const sign = tx.type === 'expense' ? 1 : -1 // inkomst = negatieve uitgave
  add(tx.payer_id, sign * tx.amount_cents)
  tx.shares.forEach((s) => add(s.player_id, -sign * s.amount_cents))
  return m
}

// Saldi over een set transacties (bv. alleen de nog niet verrekende)
export function balances(txs: Transaction[], participantIds: string[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(participantIds.map((id) => [id, 0]))
  txs.forEach((tx) => effects(tx).forEach((v, id) => (out[id] = (out[id] ?? 0) + v)))
  return out
}

// Nog niet betaalde betalingen uit eerdere verrekeningen
export function openPayments(settlements: Settlement[]): Payment[] {
  return settlements.flatMap((s) => s.payments.filter((p) => !p.paid_at))
}

// Totale stand: saldo van de lopende periode + wat je nog moet betalen/krijgen
// uit eerdere verrekeningen
export function netPosition(
  txs: Transaction[],
  settlements: Settlement[],
  participantIds: string[]
): Record<string, number> {
  const out = balances(
    txs.filter((t) => !t.settlement_id),
    participantIds
  )
  openPayments(settlements).forEach((p) => {
    out[p.from_id] = (out[p.from_id] ?? 0) - p.amount_cents
    out[p.to_id] = (out[p.to_id] ?? 0) + p.amount_cents
  })
  return out
}

// Totaal uitgegeven in een lijst (uitgaven min inkomsten; overboekingen tellen niet)
export function totalSpent(txs: Transaction[]): number {
  return txs.reduce((sum, t) => sum + (t.type === 'expense' ? t.amount_cents : t.type === 'income' ? -t.amount_cents : 0), 0)
}

// Jouw aandeel in één transactie (positief = kost jou geld)
export function myShare(tx: Transaction, me: string): number {
  if (tx.type === 'transfer') return 0
  const s = tx.shares.find((x) => x.player_id === me)?.amount_cents ?? 0
  return tx.type === 'expense' ? s : -s
}
