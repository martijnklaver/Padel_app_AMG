// Scherm 1: overzicht van lijsten, met jouw saldo per lijst
import { useState } from 'react'
import { useApp } from '../store'
import { navigate } from '../router'
import { netPosition, totalSpent } from '../lib/balance'
import { homeUrl } from '../../../shared/authStorage'
import { Avatar, BalanceText, Button, Card, Empty, EMOJIS, Fab, Label, Money, Page, Sheet } from '../ui/ui'
import type { List } from '../lib/types'
import { Photo } from '../ui/media'
import { byRecent } from '../lib/recent'

export default function ListsScreen() {
  const { data, me, demo } = useApp()
  const [showNew, setShowNew] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  if (!data) return null

  // laatst gebruikte lijst bovenaan
  const sorted = byRecent(data.lists, data.transactions, data.settlements)
  const active = sorted.filter((l) => !l.archived)
  const archived = sorted.filter((l) => l.archived)

  return (
    <>
      <header className="max-w-lg mx-auto px-4 pt-6" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
        <a href={demo ? '#' : homeUrl()} className="text-sm font-semibold text-primary">
          ← Haarlem Boys
        </a>
        <div className="flex items-center gap-3 mt-1">
          <h1 className="flex-1 text-2xl font-bold">Moneys met de boys</h1>
          {me && <Avatar player={me} size={36} />}
        </div>
        {demo && <p className="mt-2 text-xs font-semibold text-primary bg-primary-light rounded-lg px-2.5 py-1.5">Demo-modus: nep-data, alleen in deze browser</p>}
        {!me && !demo && (
          <p className="mt-2 text-xs text-gray-600 bg-yellow-100 rounded-lg px-2.5 py-1.5">Je account is nog niet aan een speler gekoppeld. Je kunt alles zien, maar "jouw saldo" ontbreekt.</p>
        )}
      </header>

      <Page>
        {active.length === 0 ? (
          <Empty icon="💶" title="Nog geen lijsten" action={{ label: '+ Maak je eerste lijst', onClick: () => setShowNew(true) }}>
            Voor een weekend, een etentje of de padelbaan.
          </Empty>
        ) : (
          <div className="grid gap-3">
            {active.map((l) => (
              <ListCard key={l.id} list={l} />
            ))}
          </div>
        )}

        {archived.length > 0 && (
          <div className="mt-8">
            <button className="text-sm font-semibold text-gray-600 min-h-[44px]" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
              {showArchived ? '▾' : '▸'} Gearchiveerd ({archived.length})
            </button>
            {showArchived && (
              <div className="grid gap-3 mt-3 opacity-75">
                {archived.map((l) => (
                  <ListCard key={l.id} list={l} />
                ))}
              </div>
            )}
          </div>
        )}
      </Page>

      <Fab onClick={() => setShowNew(true)}>+ Nieuwe lijst</Fab>
      <NewListSheet open={showNew} onClose={() => setShowNew(false)} />
    </>
  )
}

function ListCard({ list }: { list: List }) {
  const { data, me, player } = useApp()
  const txs = data!.transactions.filter((t) => t.list_id === list.id)
  const settlements = data!.settlements.filter((s) => s.list_id === list.id)
  const mine = me && list.participant_ids.includes(me.id) ? netPosition(txs, settlements, list.participant_ids)[me.id] ?? 0 : null

  return (
    <Card onClick={() => navigate(`/lijst/${list.id}`)} className="p-4">
      <div className="flex items-center gap-3">
        {list.cover_path ? (
          <Photo path={list.cover_path} alt="" className="w-12 h-12 rounded-xl shrink-0" />
        ) : (
          <span className="text-4xl leading-none w-12 text-center shrink-0" aria-hidden>
            {list.emoji}
          </span>
        )}
        <div className="flex-1 min-w-0">
          <p className="font-bold text-lg leading-tight">{list.name}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            <Money cents={totalSpent(txs)} /> uitgegeven · {list.participant_ids.length} deelnemers
          </p>
        </div>
        <div className="flex -space-x-1.5 shrink-0">
          {list.participant_ids.map((id) => (
            <Avatar key={id} player={player(id)} size={24} ring="#fff" />
          ))}
        </div>
      </div>
      {mine !== null && (
        <div className="mt-3 pt-3 border-t border-gray-100 text-sm">
          <BalanceText cents={mine} you />
        </div>
      )}
    </Card>
  )
}

export function NewListSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, me, api, run } = useApp()
  const players = data?.players ?? []
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState(EMOJIS[0])
  const [picked, setPicked] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  // standaard iedereen geselecteerd
  const selected = picked ?? players.map((p) => p.id)
  const toggle = (id: string) => setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  const create = async () => {
    setBusy(true)
    let id = ''
    // volgorde: jij eerst, dan de rest op naam
    const order = players.map((p) => p.id).filter((pid) => selected.includes(pid))
    const sorted = me && order.includes(me.id) ? [me.id, ...order.filter((x) => x !== me.id)] : order
    const ok = await run(async () => {
      id = await api.createList(name, emoji, sorted)
    }, 'Lijst aangemaakt')
    setBusy(false)
    if (ok) {
      onClose()
      setName('')
      setPicked(null)
      navigate(`/lijst/${id}`)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Nieuwe lijst">
      <Label>Naam</Label>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="bv. Weekend Ardennen"
        className="w-full border border-gray-200 rounded-xl px-3 py-3 text-base mb-4 focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
      <Label>Icoon</Label>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {EMOJIS.map((e) => (
          <button key={e} onClick={() => setEmoji(e)} aria-label={`Icoon ${e}`} aria-pressed={e === emoji} className={`w-11 h-11 rounded-xl text-2xl ${e === emoji ? 'bg-primary-light ring-2 ring-primary' : 'bg-gray-50'}`}>
            {e}
          </button>
        ))}
      </div>
      <Label>Wie doen er mee?</Label>
      <div className="grid grid-cols-2 gap-2 mb-5">
        {players.map((p) => {
          const on = selected.includes(p.id)
          return (
            <button key={p.id} onClick={() => toggle(p.id)} aria-pressed={on} className={`flex items-center gap-2 rounded-xl px-3 min-h-[48px] border ${on ? 'border-primary bg-primary-light/60' : 'border-gray-200 opacity-60'}`}>
              <Avatar player={p} size={28} />
              <span className="font-semibold truncate">{p.name}</span>
              <span className="ml-auto">{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>
      <Button className="w-full" disabled={busy || !name.trim() || selected.length < 2} onClick={create}>
        {selected.length < 2 ? 'Kies minstens twee deelnemers' : 'Maak lijst'}
      </Button>
    </Sheet>
  )
}
