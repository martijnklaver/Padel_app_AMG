// Inzichten: totaal uitgegeven, verdeling per categorie en per deelnemer wat hij
// betaalde tegenover zijn aandeel. Overboekingen tellen niet mee (geen uitgave);
// inkomsten tellen negatief (borg terug maakt een uitgave kleiner).
import { useState } from 'react'
import { useApp } from '../store'
import { FOLDED_COLOR } from '../lib/categories'
import { Avatar, Card, Empty, Money, Segmented } from '../ui/ui'
import type { List, Transaction } from '../lib/types'

type Scope = 'open' | 'all'

const sign = (t: Transaction) => (t.type === 'income' ? -1 : 1)

export default function InsightsTab({ list, txs }: { list: List; txs: Transaction[] }) {
  const { category, player } = useApp()
  const [scope, setScope] = useState<Scope>('open')
  const hasSettled = txs.some((t) => t.settlement_id)
  const items = txs.filter((t) => t.type !== 'transfer' && (scope === 'all' || !t.settlement_id))
  const total = items.reduce((a, t) => a + sign(t) * t.amount_cents, 0)

  // per categorie (vaste kleur per categorie); eigen categorieën zonder eigen kleur samen als "Overige"
  const byCat = new Map<string, { name: string; icon: string; color: string; cents: number }>()
  items.forEach((t) => {
    const c = category(list.id, t.category)
    const key = c.color === FOLDED_COLOR ? '__overige' : c.key
    const cur = byCat.get(key) ?? (key === '__overige' ? { name: 'Overige eigen', icon: '🏷️', color: FOLDED_COLOR, cents: 0 } : { name: c.name, icon: c.icon, color: c.color, cents: 0 })
    cur.cents += sign(t) * t.amount_cents
    byCat.set(key, cur)
  })
  const cats = [...byCat.values()].filter((c) => c.cents > 0).sort((a, b) => b.cents - a.cents)
  const catTotal = cats.reduce((a, c) => a + c.cents, 0)

  // per deelnemer: betaald en aandeel
  const people = list.participant_ids.map((id) => {
    let paid = 0
    let share = 0
    items.forEach((t) => {
      if (t.payer_id === id) paid += sign(t) * t.amount_cents
      share += sign(t) * (t.shares.find((s) => s.player_id === id)?.amount_cents ?? 0)
    })
    return { id, paid, share }
  })
  const maxPerson = Math.max(1, ...people.flatMap((p) => [p.paid, p.share]))

  return (
    <>
      {hasSettled && (
        <div className="mb-4">
          <Segmented<Scope>
            small
            label="Periode"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'open', label: 'Sinds laatste verrekening' },
              { value: 'all', label: 'Alles' },
            ]}
          />
        </div>
      )}

      {items.length === 0 ? (
        <Empty icon="📊" title="Nog niets om te laten zien">
          Voeg uitgaven toe, dan zie je hier waar het geld heen gaat.
        </Empty>
      ) : (
        <>
          {/* het hoofdgetal */}
          <Card className="p-4 text-center">
            <p className="text-sm text-gray-600">Totaal uitgegeven</p>
            <Money cents={total} className="block text-4xl font-black mt-1" />
            <p className="text-xs text-gray-500 mt-1">
              {items.length} transactie{items.length === 1 ? '' : 's'} · gemiddeld <Money cents={Math.round(total / list.participant_ids.length)} /> per persoon
            </p>
          </Card>

          {/* per categorie: dunne verdeelbalk met de lijst eronder (naam, bedrag en aandeel per rij) */}
          <h2 className="font-bold mt-6 mb-2">Per categorie</h2>
          <Card className="p-4">
            <div className="flex h-3 rounded-full overflow-hidden gap-[2px] bg-white" role="img" aria-label="Verdeling per categorie, zie de lijst hieronder">
              {cats.map((c) => (
                <div key={c.name} style={{ width: `${(c.cents / catTotal) * 100}%`, background: c.color }} title={`${c.name}: ${Math.round((c.cents / catTotal) * 100)}%`} />
              ))}
            </div>
            <ul className="mt-4 grid gap-3">
              {cats.map((c) => {
                const pct = Math.round((c.cents / catTotal) * 100)
                return (
                  <li key={c.name}>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: c.color }} aria-hidden />
                      <span className="flex-1 min-w-0 truncate">
                        <span aria-hidden>{c.icon}</span> {c.name}
                      </span>
                      <span className="text-gray-500 tabular-nums w-10 text-right">{pct}%</span>
                      <Money cents={c.cents} className="font-semibold w-[5.5rem] text-right" />
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>

          {/* per deelnemer: betaald tegenover aandeel, op één schaal */}
          <h2 className="font-bold mt-6 mb-1">Per deelnemer</h2>
          <div className="flex gap-4 text-xs text-gray-600 mb-2" aria-hidden>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#2a78d6]" /> Betaald
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#eb6834]" /> Aandeel
            </span>
          </div>
          <Card className="p-4 grid gap-4">
            {people.map((p) => (
              <div key={p.id}>
                <div className="flex items-center gap-2 mb-1.5">
                  <Avatar player={player(p.id)} size={24} />
                  <span className="font-semibold flex-1">{player(p.id)?.name}</span>
                </div>
                <Bar label="Betaald" cents={p.paid} max={maxPerson} color="#2a78d6" />
                <Bar label="Aandeel" cents={p.share} max={maxPerson} color="#eb6834" />
              </div>
            ))}
          </Card>
        </>
      )}
    </>
  )
}

function Bar({ label, cents, max, color }: { label: string; cents: number; max: number; color: string }) {
  const w = Math.max(0, (cents / max) * 100)
  return (
    <div className="flex items-center gap-2 text-xs mt-1" title={`${label}: € ${(cents / 100).toFixed(2).replace('.', ',')}`}>
      <span className="w-14 text-gray-600">{label}</span>
      <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${w}%`, background: color }} />
      </div>
      <Money cents={cents} className="w-[4.75rem] text-right font-semibold text-gray-800" />
    </div>
  )
}
