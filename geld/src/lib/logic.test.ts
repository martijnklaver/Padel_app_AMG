import { describe, expect, it } from 'vitest'
import { distribute, split } from './split'
import { balances, effects, netPosition, totalSpent } from './balance'
import { settlePlan, shareText } from './settle'
import { evalAmount, euro, isExpression } from './money'
import type { Settlement, Transaction } from './types'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const P = ['kay', 'laurens', 'neil', 'joep']

function tx(p: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(36),
    list_id: 'l',
    type: 'expense',
    description: '',
    amount_cents: 0,
    date: '2026-11-30',
    payer_id: 'kay',
    to_id: null,
    method: 'equal',
    note: null,
    category: null,
    settlement_id: null,
    shares: [],
    attachments: [],
    reactions: [],
    created_by: null,
    updated_by: null,
    created_at: '',
    updated_at: '',
    ...p,
  }
}

// kleine willekeurige generator met vaste seed, zodat tests herhaalbaar zijn
function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
}

describe('verdelen: gelijk', () => {
  it('verdeelt restcenten deterministisch op volgorde', () => {
    const r = split({ method: 'equal', total: 1000, order: ['a', 'b', 'c'], weights: { a: 1, b: 1, c: 1 } })
    expect(r.ok).toBe(true)
    expect(r.shares.map((s) => s.amount_cents)).toEqual([334, 333, 333])
  })
  it('alleen geselecteerde deelnemers', () => {
    const r = split({ method: 'equal', total: 900, order: P, weights: { kay: 1, laurens: 0, neil: 1, joep: 0 } })
    expect(r.shares).toEqual([
      { player_id: 'kay', amount_cents: 450, weight: 1 },
      { player_id: 'neil', amount_cents: 450, weight: 1 },
    ])
  })
  it('niemand gekozen geeft een fout', () => {
    const r = split({ method: 'equal', total: 900, order: P, weights: {} })
    expect(r.ok).toBe(false)
  })
  it('geen bedrag geeft een fout', () => {
    expect(split({ method: 'equal', total: 0, order: P, weights: { kay: 1 } }).ok).toBe(false)
  })
})

describe('verdelen: delen (gewichten)', () => {
  it('Jan x2', () => {
    const r = split({ method: 'shares', total: 1200, order: ['jan', 'piet', 'klaas'], weights: { jan: 2, piet: 1, klaas: 1 } })
    expect(r.shares.map((s) => s.amount_cents)).toEqual([600, 300, 300])
  })
  it('halve delen en afronding', () => {
    const r = split({ method: 'shares', total: 1001, order: ['a', 'b', 'c'], weights: { a: 1.5, b: 1, c: 0.5 } })
    expect(sum(r.shares.map((s) => s.amount_cents))).toBe(1001)
    expect(r.shares.map((s) => s.amount_cents)).toEqual([500, 334, 167]) // 500,5 · 333,67 · 166,83: restcenten naar grootste rest
  })
})

describe('verdelen: exacte bedragen', () => {
  it('klopt als de som gelijk is', () => {
    const r = split({ method: 'exact', total: 2000, order: P, weights: { kay: 1250, neil: 750 } })
    expect(r.ok).toBe(true)
    expect(r.shares.map((s) => s.amount_cents)).toEqual([1250, 750])
  })
  it('toont het resterende bedrag', () => {
    const r = split({ method: 'exact', total: 2000, order: P, weights: { kay: 1250 } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.remaining).toBe(750)
  })
  it('te veel gaat ook fout', () => {
    const r = split({ method: 'exact', total: 1000, order: P, weights: { kay: 800, neil: 300 } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.remaining).toBe(-100)
  })
})

describe('verdelen: procenten', () => {
  it('60/40', () => {
    const r = split({ method: 'percent', total: 1999, order: ['a', 'b'], weights: { a: 60, b: 40 } })
    expect(r.ok).toBe(true)
    expect(r.shares.map((s) => s.amount_cents)).toEqual([1199, 800])
  })
  it('33,33 + 33,33 + 33,34 = 100', () => {
    const r = split({ method: 'percent', total: 10000, order: ['a', 'b', 'c'], weights: { a: 33.33, b: 33.33, c: 33.34 } })
    expect(r.ok).toBe(true)
    expect(sum(r.shares.map((s) => s.amount_cents))).toBe(10000)
  })
  it('som moet 100% zijn', () => {
    const r = split({ method: 'percent', total: 1000, order: ['a', 'b'], weights: { a: 60, b: 30 } })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('10%')
  })
})

describe('verdelen: de som klopt altijd exact', () => {
  it('1000 willekeurige verdelingen', () => {
    const rand = rng(42)
    for (let k = 0; k < 1000; k++) {
      const n = 1 + Math.floor(rand() * 7)
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      const total = 1 + Math.floor(rand() * 100000)
      const method = (['equal', 'shares'] as const)[k % 2]
      const weights = Object.fromEntries(ids.map((id) => [id, 1 + Math.floor(rand() * 4) * 0.5]))
      const r = split({ method, total, order: ids, weights })
      expect(r.ok).toBe(true)
      expect(sum(r.shares.map((s) => s.amount_cents))).toBe(total)
      r.shares.forEach((s) => expect(Number.isInteger(s.amount_cents)).toBe(true))
    }
  })
  it('distribute is deterministisch', () => {
    expect(distribute(10, ['a', 'b', 'c'], [1, 1, 1])).toEqual(distribute(10, ['a', 'b', 'c'], [1, 1, 1]))
    expect(distribute(2, ['a', 'b', 'c'], [1, 1, 1])).toEqual([1, 1, 0])
  })
})

describe('saldi', () => {
  it('uitgave: betaler krijgt, anderen betalen', () => {
    const t = tx({ amount_cents: 900, shares: split({ method: 'equal', total: 900, order: ['kay', 'neil', 'joep'], weights: { kay: 1, neil: 1, joep: 1 } }).shares })
    expect(Object.fromEntries(effects(t))).toEqual({ kay: 600, neil: -300, joep: -300 })
  })
  it('inkomst werkt als negatieve uitgave', () => {
    const t = tx({ type: 'income', payer_id: 'neil', amount_cents: 400, shares: [{ player_id: 'kay', amount_cents: 200, weight: 1 }, { player_id: 'neil', amount_cents: 200, weight: 1 }] })
    expect(Object.fromEntries(effects(t))).toEqual({ neil: -200, kay: 200 })
  })
  it('overboeking', () => {
    const t = tx({ type: 'transfer', payer_id: 'neil', to_id: 'kay', amount_cents: 500 })
    expect(Object.fromEntries(effects(t))).toEqual({ neil: 500, kay: -500 })
  })
  it('som van alle saldi is altijd 0', () => {
    const rand = rng(7)
    const txs: Transaction[] = []
    for (let k = 0; k < 300; k++) {
      const type = (['expense', 'expense', 'income', 'transfer'] as const)[k % 4]
      const total = 1 + Math.floor(rand() * 20000)
      const payer = P[Math.floor(rand() * 4)]
      if (type === 'transfer') {
        const to = P.filter((p) => p !== payer)[Math.floor(rand() * 3)]
        txs.push(tx({ type, payer_id: payer, to_id: to, amount_cents: total }))
      } else {
        const weights = Object.fromEntries(P.map((p) => [p, rand() < 0.7 ? 1 + Math.floor(rand() * 3) : 0]))
        weights[payer] = weights[payer] || 1
        const r = split({ method: 'shares', total, order: P, weights })
        txs.push(tx({ type, payer_id: payer, amount_cents: total, shares: r.shares }))
      }
      expect(sum(Object.values(balances(txs, P)))).toBe(0)
    }
  })
  it('totaal uitgegeven: uitgaven min inkomsten', () => {
    expect(totalSpent([tx({ amount_cents: 1000 }), tx({ type: 'income', amount_cents: 300 }), tx({ type: 'transfer', amount_cents: 999 })])).toBe(700)
  })
})

describe('verrekenen', () => {
  it('eenvoudig plan', () => {
    const plan = settlePlan({ kay: 3000, laurens: -1000, neil: -1000, joep: -1000 }, P)
    expect(plan).toEqual([
      { from_id: 'laurens', to_id: 'kay', amount_cents: 1000 },
      { from_id: 'neil', to_id: 'kay', amount_cents: 1000 },
      { from_id: 'joep', to_id: 'kay', amount_cents: 1000 },
    ])
  })
  it('iedereen quitte: geen betalingen', () => {
    expect(settlePlan({ a: 0, b: 0 })).toEqual([])
  })
  it('maximaal n−1 betalingen en daarna staat iedereen op 0', () => {
    const rand = rng(99)
    for (let k = 0; k < 2000; k++) {
      const n = 2 + Math.floor(rand() * 9)
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      const bal: Record<string, number> = {}
      let rest = 0
      ids.slice(0, -1).forEach((id) => {
        bal[id] = Math.floor(rand() * 40000) - 20000
        rest += bal[id]
      })
      bal[ids[n - 1]] = -rest // som = 0
      const plan = settlePlan(bal, ids)
      expect(plan.length).toBeLessThanOrEqual(n - 1)
      const after = { ...bal }
      plan.forEach((p) => {
        expect(p.amount_cents).toBeGreaterThan(0)
        after[p.from_id] += p.amount_cents
        after[p.to_id] -= p.amount_cents
      })
      Object.values(after).forEach((v) => expect(v).toBe(0))
    }
  })
  it('netto stand telt open betalingen mee', () => {
    const s: Settlement[] = [
      { id: 's', list_id: 'l', created_by: null, created_at: '', payments: [{ id: 'p', settlement_id: 's', from_id: 'neil', to_id: 'kay', amount_cents: 500, paid_at: null, paid_by: null }] },
    ]
    const settled = tx({ amount_cents: 1000, settlement_id: 's', shares: [{ player_id: 'neil', amount_cents: 500, weight: 1 }, { player_id: 'kay', amount_cents: 500, weight: 1 }] })
    expect(netPosition([settled], s, ['kay', 'neil'])).toEqual({ kay: 500, neil: -500 })
    s[0].payments[0].paid_at = '2026-11-30'
    expect(netPosition([settled], s, ['kay', 'neil'])).toEqual({ kay: 0, neil: 0 })
  })
  it('deeltekst per persoon', () => {
    const text = shareText('Weekend', [{ from_id: 'neil', to_id: 'kay', amount_cents: 1250 }], (id) => id.toUpperCase(), ['kay', 'neil'])
    expect(text).toContain('*KAY*')
    expect(text).toContain(`krijgt ${euro(1250)} van NEIL`)
    expect(text).toContain(`betaalt ${euro(1250)} aan KAY`)
  })
})

describe('bedragveld met rekenmachine', () => {
  it.each([
    ['12,50', 1250],
    ['12.50', 1250],
    ['€ 8', 800],
    ['1.250,50', 125050],
    ['12,50+8,20', 2070],
    ['3×4,50', 1350],
    ['3x4,50', 1350],
    ['(10+5)/2', 750],
    ['20 - 2,5', 1750],
    ['10/3', 333],
    ['-5+10', 500],
  ])('%s = %i cent', (input, cents) => {
    expect(evalAmount(input)).toBe(cents)
  })
  it.each(['', 'abc', '12,50+', '5/0', '((3', '1,2,3'])('ongeldig: "%s"', (input) => {
    expect(evalAmount(input)).toBeNull()
  })
  it('herkent een som', () => {
    expect(isExpression('12,50+8')).toBe(true)
    expect(isExpression('12,50')).toBe(false)
  })
})
