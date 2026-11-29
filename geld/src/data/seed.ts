// Demo-data: "Weekend Ardennen" (4 deelnemers, 15 transacties) en een kleine
// padel-lijst met een eerdere verrekening. Alleen voor de demo-modus.

import { split } from '../lib/split'
import { balances } from '../lib/balance'
import { settlePlan } from '../lib/settle'
import type { Snapshot } from './api'
import type { SplitMethod, Transaction, TxType } from '../lib/types'

export const DEMO_ME = 'p-kay'

export function demoSeed(): Snapshot {
  const players = [
    { id: 'p-kay', name: 'Kay', avatar_url: null, user_id: 'u-kay' },
    { id: 'p-laurens', name: 'Laurens', avatar_url: null, user_id: 'u-laurens' },
    { id: 'p-neil', name: 'Neil', avatar_url: null, user_id: 'u-neil' },
    { id: 'p-joep', name: 'Joep', avatar_url: null, user_id: 'u-joep' },
    { id: 'p-wouter', name: 'Wouter', avatar_url: null, user_id: 'u-wouter' },
  ]
  const ard = ['p-kay', 'p-laurens', 'p-neil', 'p-joep']
  const padel = ['p-kay', 'p-laurens', 'p-neil', 'p-joep', 'p-wouter']
  const lists = [
    { id: 'l-ard', name: 'Weekend Ardennen', emoji: '🌲', archived: false, created_by: 'p-kay', created_at: '2026-11-20T10:00:00Z', participant_ids: ard },
    { id: 'l-padel', name: 'Padel november', emoji: '🎾', archived: false, created_by: 'p-neil', created_at: '2026-11-01T10:00:00Z', participant_ids: padel },
  ]

  let n = 0
  const tx = (
    list_id: string,
    order: string[],
    date: string,
    type: TxType,
    description: string,
    amount_cents: number,
    payer_id: string,
    method: SplitMethod = 'equal',
    weights: Record<string, number> = Object.fromEntries(order.map((id) => [id, 1])),
    to_id: string | null = null
  ): Transaction => {
    const shares = type === 'transfer' ? [] : split({ method, total: amount_cents, order, weights }).shares
    const at = `${date}T${String(10 + (n % 10)).padStart(2, '0')}:00:00Z`
    n++
    return {
      id: `t-${n}`, list_id, type, description, amount_cents, date, payer_id, to_id, method, note: null,
      settlement_id: null, shares, created_by: payer_id, updated_by: payer_id, created_at: at, updated_at: at,
    }
  }

  const A = (...a: Parameters<typeof tx> extends [string, string[], ...infer R] ? R : never) => tx('l-ard', ard, ...a)
  const transactions: Transaction[] = [
    A('2026-11-21', 'expense', 'Huisje Durbuy (2 nachten)', 64000, 'p-kay'),
    A('2026-11-21', 'expense', 'Tanken heen', 7840, 'p-neil'),
    A('2026-11-21', 'expense', 'Boodschappen Delhaize', 11265, 'p-laurens'),
    A('2026-11-21', 'expense', 'Bier en wijn', 6450, 'p-joep', 'shares', { 'p-kay': 1, 'p-laurens': 2, 'p-neil': 1, 'p-joep': 2 }),
    A('2026-11-21', 'expense', 'Frietkot', 3720, 'p-kay'),
    A('2026-11-22', 'expense', 'Kajakverhuur', 9600, 'p-laurens', 'equal', { 'p-kay': 1, 'p-laurens': 1, 'p-neil': 1, 'p-joep': 0 }),
    A('2026-11-22', 'expense', 'Lunch in Bouillon', 8235, 'p-neil'),
    A('2026-11-22', 'expense', 'Parkeren', 1200, 'p-joep'),
    A('2026-11-22', 'expense', 'Diner restaurant', 18450, 'p-kay', 'exact', { 'p-kay': 4200, 'p-laurens': 5100, 'p-neil': 4650, 'p-joep': 4500 }),
    A('2026-11-22', 'expense', 'Brood en ontbijt', 2380, 'p-joep'),
    A('2026-11-22', 'transfer', 'Voorschot huisje', 10000, 'p-neil', 'equal', {}, 'p-kay'),
    A('2026-11-23', 'expense', 'Bowling', 6000, 'p-laurens', 'percent', { 'p-kay': 25, 'p-laurens': 25, 'p-neil': 25, 'p-joep': 25 }),
    A('2026-11-23', 'expense', 'Tanken terug', 6915, 'p-neil'),
    A('2026-11-23', 'income', 'Borg huisje terug', 15000, 'p-kay'),
    A('2026-11-23', 'expense', 'Snacks voor onderweg', 1890, 'p-joep'),
  ]

  // padel: een oude periode die al verrekend is (één betaling al betaald) en een nieuwe
  const P = (...a: Parameters<typeof tx> extends [string, string[], ...infer R] ? R : never) => tx('l-padel', padel, ...a)
  const old = [P('2026-11-03', 'expense', 'Baanhuur 3 nov', 6000, 'p-neil'), P('2026-11-10', 'expense', 'Baanhuur 10 nov', 6000, 'p-kay'), P('2026-11-10', 'expense', 'Ballen', 1499, 'p-wouter')]
  const plan = settlePlan(balances(old, padel), padel)
  old.forEach((t) => (t.settlement_id = 's-1'))
  const settlements = [
    {
      id: 's-1', list_id: 'l-padel', created_by: 'p-neil', created_at: '2026-11-11T21:00:00Z',
      payments: plan.map((p, i) => ({
        id: `pay-${i}`, settlement_id: 's-1', ...p,
        paid_at: i === 0 ? '2026-11-12T09:00:00Z' : null, paid_by: i === 0 ? p.to_id : null,
      })),
    },
  ]
  transactions.push(...old, P('2026-11-24', 'expense', 'Baanhuur 24 nov', 6000, 'p-laurens'), P('2026-11-24', 'expense', 'Drankjes na afloop', 2450, 'p-joep'))

  const templates = [
    { id: 'tpl-1', list_id: 'l-ard', name: 'Zonder Joep', method: 'equal' as const, weights: { 'p-kay': 1, 'p-laurens': 1, 'p-neil': 1, 'p-joep': 0 } },
  ]
  return { players, lists, transactions, settlements, templates }
}
