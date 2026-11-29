// Verrekenen: zo min mogelijk betalingen om iedereen op 0 te krijgen.
//
// Gulzig: koppel steeds de grootste schuldenaar aan de grootste schuldeiser en
// laat de kleinste van de twee bedragen overmaken. Na elke betaling staat
// minstens één van beiden op 0, dus er zijn hooguit n−1 betalingen.

import type { PlannedPayment } from './types'
import { euro } from './money'

export function settlePlan(balances: Record<string, number>, order: string[] = Object.keys(balances)): PlannedPayment[] {
  // vaste volgorde bij gelijke bedragen: zoals in `order`
  const rank = (id: string) => {
    const i = order.indexOf(id)
    return i === -1 ? order.length : i
  }
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }))
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }))
  const byBiggest = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || rank(a.id) - rank(b.id)

  const plan: PlannedPayment[] = []
  for (;;) {
    creditors.sort(byBiggest)
    debtors.sort(byBiggest)
    const c = creditors[0]
    const d = debtors[0]
    if (!c || !d || c.v === 0 || d.v === 0) break
    const amount = Math.min(c.v, d.v)
    plan.push({ from_id: d.id, to_id: c.id, amount_cents: amount })
    c.v -= amount
    d.v -= amount
    if (c.v === 0) creditors.shift()
    if (d.v === 0) debtors.shift()
  }
  return plan
}

// Tekst om te delen (WhatsApp, sms, mail): per persoon wat hij moet doen
export function shareText(
  title: string,
  plan: PlannedPayment[],
  name: (id: string) => string,
  order: string[]
): string {
  const lines = [`💶 Verrekening ${title}`, '']
  if (!plan.length) return [...lines, 'Iedereen staat quitte. 🎉'].join('\n')
  order.forEach((id) => {
    const pays = plan.filter((p) => p.from_id === id)
    const gets = plan.filter((p) => p.to_id === id)
    if (!pays.length && !gets.length) return
    lines.push(`*${name(id)}*`)
    pays.forEach((p) => lines.push(`  betaalt ${euro(p.amount_cents)} aan ${name(p.to_id)}`))
    gets.forEach((p) => lines.push(`  krijgt ${euro(p.amount_cents)} van ${name(p.from_id)}`))
  })
  return lines.join('\n')
}
