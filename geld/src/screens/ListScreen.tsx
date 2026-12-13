// Scherm 2: lijstdetail met tabs Transacties | Wie moet er betalen? | Inzichten | Verrekeningen | Foto's
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store'
import { goBack, navigate } from '../router'
import { homeUrl } from '../../../shared/authStorage'
import { balances, myShare, netPosition, openPayments, totalSpent } from '../lib/balance'
import { shareText } from '../lib/settle'
import { Avatar, BalanceText, Button, Card, Empty, Fab, Label, Money, Page, Sheet, TopBar, haptic, niceDate } from '../ui/ui'
import { useConfirm } from '../ui/confirm'
import { Chip, Photo, TabBar } from '../ui/media'
import { EMPTY_FILTER, isFiltering, matches, type TxFilter } from '../lib/filter'
import InsightsTab from './InsightsTab'
import { canSpeak, speak } from '../lib/speech'
import { BankAvatar, ZwerverAvatar } from '../ui/Zwerver'
import { ranks } from '../lib/ranks'
import PhotosTab from './PhotosTab'
import type { List, Settlement, Transaction } from '../lib/types'

export type Tab = 'transacties' | 'saldi' | 'verrekeningen' | 'inzichten' | 'fotos'

export default function ListScreen({ listId, tab }: { listId: string; tab: Tab }) {
  const { data, me } = useApp()
  const list = data?.lists.find((l) => l.id === listId)
  if (!data) return null
  if (!list)
    return (
      <>
        <TopBar title="Lijst" onBack={() => goBack('/')} />
        <Empty icon="🤷" title="Deze lijst bestaat niet (meer)" />
      </>
    )

  const txs = data.transactions.filter((t) => t.list_id === list.id)
  const settlements = data.settlements.filter((s) => s.list_id === list.id)
  const mine = me && list.participant_ids.includes(me.id) ? netPosition(txs, settlements, list.participant_ids)[me.id] ?? 0 : null
  const setTab = (t: Tab) => navigate(`/lijst/${list.id}${t === 'transacties' ? '' : `/${t}`}`, { replace: true })

  return (
    <>
      <TopBar
        title={
          <>
            {list.emoji} {list.name}
          </>
        }
        sub={
          <>
            <Money cents={totalSpent(txs)} /> uitgegeven{list.archived ? ' · gearchiveerd' : ''}
          </>
        }
        left={
          // in één tik terug naar de startpagina; andere lijsten staan in de instellingen
          <a href={homeUrl()} className="w-11 h-11 -ml-1.5 rounded-full flex items-center justify-center text-2xl text-gray-700 active:bg-gray-100" aria-label="Terug naar Haarlem Boys" title="Haarlem Boys">
            ←
          </a>
        }
        right={
          <button onClick={() => navigate(`/lijst/${list.id}/instellingen`)} className="w-11 h-11 rounded-full text-xl active:bg-gray-100" aria-label="Instellingen">
            ⚙️
          </button>
        }
      />
      <Page>
        {list.cover_path && <Photo path={list.cover_path} alt={`Omslagfoto ${list.name}`} className="h-36 rounded-2xl mb-4" />}
        {mine !== null && (
          <div className="text-center mb-4 text-lg">
            <BalanceText cents={mine} you />
          </div>
        )}
        <TabBar<Tab>
          label="Onderdeel van de lijst"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'transacties', label: 'Transacties' },
            { value: 'saldi', label: 'Wie moet er betalen?' },
            { value: 'inzichten', label: 'Inzichten' },
            {
              value: 'verrekeningen',
              label: (
                <>
                  Verrekeningen
                  {openPayments(settlements).length > 0 && (
                    <span className="ml-1.5 inline-block min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] leading-5 text-center" aria-label={`${openPayments(settlements).length} open betalingen`}>
                      {openPayments(settlements).length}
                    </span>
                  )}
                </>
              ),
            },
            { value: 'fotos', label: "Foto's" },
          ]}
        />
        <div className="mt-4">
          {tab === 'transacties' && <TransactionsTab list={list} txs={txs} settlements={settlements} />}
          {tab === 'saldi' && <BalancesTab list={list} txs={txs} settlements={settlements} />}
          {tab === 'verrekeningen' && <SettlementsTab list={list} settlements={settlements} />}
          {tab === 'inzichten' && <InsightsTab list={list} txs={txs} />}
          {tab === 'fotos' && <PhotosTab txs={txs} />}
        </div>
      </Page>
      {tab === 'transacties' && !list.archived && <Fab onClick={() => navigate(`/lijst/${list.id}/nieuw`)}>+ Toevoegen</Fab>}
    </>
  )
}

// ─── Transacties ─────────────────────────────────────────────────────────────
function TransactionsTab({ list, txs, settlements }: { list: List; txs: Transaction[]; settlements: Settlement[] }) {
  const { name } = useApp()
  const [openSettled, setOpenSettled] = useState<string | null>(null)
  const [filter, setFilter] = useState<TxFilter>(EMPTY_FILTER)
  const [showFilter, setShowFilter] = useState(false)
  const filtering = isFiltering(filter)
  const extraFilters = filter.categories.length + filter.people.length + (filter.from || filter.to ? 1 : 0)

  const search = (
    <div className="flex gap-2 mb-4">
      <div className="relative flex-1">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" aria-hidden>
          🔍
        </span>
        <input
          type="search"
          value={filter.text}
          onChange={(e) => setFilter((f) => ({ ...f, text: e.target.value }))}
          placeholder="Zoek in transacties"
          aria-label="Zoeken in transacties"
          className="w-full border border-gray-200 rounded-xl pl-10 pr-3 min-h-[44px] bg-white"
        />
      </div>
      <button
        onClick={() => setShowFilter(true)}
        className={`rounded-xl px-3.5 min-h-[44px] font-semibold text-sm border ${extraFilters ? 'bg-primary-light border-primary text-primary' : 'bg-white border-gray-200 text-gray-700'}`}
        aria-label={`Filters${extraFilters ? `, ${extraFilters} actief` : ''}`}
      >
        Filter{extraFilters ? ` · ${extraFilters}` : ''}
      </button>
    </div>
  )
  const sheet = <FilterSheet list={list} open={showFilter} onClose={() => setShowFilter(false)} filter={filter} setFilter={setFilter} />

  // zoeken en filteren: één lijst over alle periodes heen
  if (filtering) {
    const found = txs.filter((t) => matches(t, filter, name)).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    const sum = found.reduce((a, t) => a + (t.type === 'transfer' ? 0 : t.type === 'income' ? -t.amount_cents : t.amount_cents), 0)
    return (
      <>
        {search}
        <div className="flex items-center justify-between text-sm text-gray-600 mb-2 px-1" aria-live="polite">
          <span>
            {found.length} gevonden{found.length > 0 && <> · <Money cents={sum} className="font-semibold text-gray-900" /></>}
          </span>
          <button onClick={() => setFilter(EMPTY_FILTER)} className="font-semibold text-primary min-h-[44px]">
            Wis alles
          </button>
        </div>
        {found.length === 0 ? (
          <Empty icon="🔍" title="Niets gevonden">
            Probeer een ander woord of minder filters.
          </Empty>
        ) : (
          <Card className="divide-y divide-gray-100 overflow-hidden">
            {found.map((t) => (
              <TxRow key={t.id} tx={t} showDate />
            ))}
          </Card>
        )}
        {sheet}
      </>
    )
  }


  // nieuwste eerst (op datum, dan op tijd van invoeren)
  const open = txs
    .filter((t) => !t.settlement_id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))

  // per dag groeperen
  const byDate = new Map<string, Transaction[]>()
  open.forEach((t) => byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]))

  return (
    <>
      {txs.length > 0 && search}
      {sheet}
      {open.length === 0 && (
        <Empty
          icon="🧾"
          title={settlements.length ? 'Alles is verrekend' : 'Nog geen transacties'}
          action={list.archived ? undefined : { label: '+ Eerste uitgave toevoegen', onClick: () => navigate(`/lijst/${list.id}/nieuw`) }}
        >
          {list.archived ? 'Deze lijst is gearchiveerd.' : 'Nieuwe uitgaven beginnen een nieuwe periode.'}
        </Empty>
      )}
      {[...byDate.entries()].map(([date, items]) => (
        <section key={date} className="mb-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5 px-1">{niceDate(date)}</h3>
          <Card className="divide-y divide-gray-100 overflow-hidden">
            {items.map((t) => (
              <TxRow key={t.id} tx={t} />
            ))}
          </Card>
        </section>
      ))}

      {settlements.map((s) => {
        const items = txs.filter((t) => t.settlement_id === s.id)
        const isOpen = openSettled === s.id
        return (
          <section key={s.id} className="mb-3">
            <button onClick={() => setOpenSettled(isOpen ? null : s.id)} className="w-full flex items-center gap-2 text-sm text-gray-500 px-1 py-2">
              <span>{isOpen ? '▾' : '▸'}</span>
              <span className="font-semibold">Verrekend op {niceDate(s.created_at, true)}</span>
              <span className="ml-auto">
                {items.length} · <Money cents={totalSpent(items)} />
              </span>
            </button>
            {isOpen && (
              <Card className="divide-y divide-gray-100 overflow-hidden opacity-70">
                {items.map((t) => (
                  <TxRow key={t.id} tx={t} />
                ))}
              </Card>
            )}
          </section>
        )
      })}
    </>
  )
}

function TxRow({ tx, showDate }: { tx: Transaction; showDate?: boolean }) {
  const { me, name, category } = useApp()
  const share = me ? myShare(tx, me.id) : 0
  const cat = category(tx.list_id, tx.category)
  const icon = tx.type === 'transfer' ? '↔️' : tx.type === 'income' ? '💰' : cat.icon
  const sub =
    tx.type === 'transfer' ? `${name(tx.payer_id)} → ${name(tx.to_id)}` : tx.type === 'income' ? `${name(tx.payer_id)} ontving` : `${name(tx.payer_id)} betaalde`
  const reactions = [...new Set(tx.reactions.map((r) => r.emoji))].join('')
  return (
    <button onClick={() => navigate(`/lijst/${tx.list_id}/t/${tx.id}`)} className="w-full flex items-center gap-3 px-3.5 py-3 text-left active:bg-gray-100">
      <span className="text-xl w-7 text-center" aria-hidden>
        {icon}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold truncate">
          {tx.description || (tx.type === 'transfer' ? 'Overboeking' : 'Zonder omschrijving')}
          {tx.attachments.length > 0 && <span className="ml-1 text-sm" aria-label="met bonnetje">📎</span>}
        </span>
        <span className="block text-xs text-gray-500 truncate">
          {showDate && `${niceDate(tx.date)} · `}
          {sub}
          {reactions && <span className="ml-1.5">{reactions}</span>}
        </span>
      </span>
      <span className="text-right">
        <Money cents={tx.type === 'income' ? -tx.amount_cents : tx.amount_cents} className={`font-bold block ${tx.type === 'income' ? 'text-plus' : ''}`} />
        {share !== 0 && (
          <span className="block text-xs text-gray-500">
            jouw deel <Money cents={share} />
          </span>
        )}
      </span>
    </button>
  )
}

// ─── Wie moet er betalen? ────────────────────────────────────────────────────
function BalancesTab({ list, txs, settlements }: { list: List; txs: Transaction[]; settlements: Settlement[] }) {
  const { player, me, name } = useApp()
  const open = txs.filter((t) => !t.settlement_id)
  const bal = balances(open, list.participant_ids)
  const max = Math.max(1, ...Object.values(bal).map(Math.abs))
  const pending = openPayments(settlements)
  const allZero = Object.values(bal).every((v) => v === 0)
  // van laag naar hoog: wie het meest moet betalen bovenaan (gelijk = volgorde in de lijst)
  const order = [...list.participant_ids].sort((a, b) => (bal[a] ?? 0) - (bal[b] ?? 0))
  const payer = (bal[order[0]] ?? 0) < 0 ? order[0] : null
  const bank = (bal[order[order.length - 1]] ?? 0) > 0 ? order[order.length - 1] : null
  const rank = ranks(order, bal)
  const line = payer ? `${name(payer)} betaalt de schade!` : null

  // bij het openen van dit tabblad één keer omroepen (alleen na een tik: browsers
  // laten spraak niet zomaar afspelen)
  const spoken = useRef(false)
  useEffect(() => {
    if (!line || spoken.current) return
    spoken.current = true
    const active = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true
    if (active) speak(line)
  }, [line])

  return (
    <>
      {/* de Zwerver (laagste) naast de Big Spender (hoogste) */}
      {payer && (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <Card className="relative p-3 pt-4 border-min/30 bg-red-50 flex flex-col items-center text-center">
            {canSpeak() && (
              <button onClick={() => speak(line!)} className="absolute top-1.5 right-1.5 w-11 h-11 rounded-full bg-white/80 border border-red-200 text-lg active:bg-red-100" aria-label={`Lees voor: ${line}`}>
                🔊
              </button>
            )}
            <ZwerverAvatar player={player(payer)} face={56} />
            <p className="text-lg font-black leading-tight mt-1">{name(payer)} moet betalen! <span aria-hidden>💸</span></p>
            <p className="text-sm text-min font-semibold mt-0.5">
              Staat <Money cents={-(bal[payer] ?? 0)} /> in de min
            </p>
          </Card>
          {bank && (
            <Card className="p-3 pt-4 border-plus/30 bg-green-50 flex flex-col items-center text-center">
              <BankAvatar player={player(bank)} face={56} />
              <p className="text-lg font-black leading-tight mt-1">{name(bank)} is de Big Spender <span aria-hidden>🎩</span></p>
              <p className="text-sm text-plus font-semibold mt-0.5">
                Staat <Money cents={bal[bank] ?? 0} /> in de plus
              </p>
            </Card>
          )}
        </div>
      )}
      <Card className="p-4">
        <div className="grid gap-3">
          {order.map((id) => {
            const v = bal[id] ?? 0
            const w = (Math.abs(v) / max) * 50
            return (
              <div key={id}>
                <div className="flex items-center gap-2 mb-1">
                  <Avatar player={player(id)} size={24} />
                  <span className={`font-semibold ${me?.id === id ? 'underline decoration-primary decoration-2' : ''}`}>{player(id)?.name}</span>
                  <span className="text-xs font-semibold text-gray-600 bg-gray-100 rounded-full px-2 py-0.5 whitespace-nowrap">
                    <span aria-hidden>{rank[id].icon}</span> {rank[id].label}
                  </span>
                  <Money cents={v} signed className="ml-auto font-bold" />
                </div>
                {/* staaf vanuit het midden: groen naar rechts, rood naar links */}
                <div className="relative h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="absolute top-0 bottom-0 left-1/2 w-px bg-gray-300" />
                  {v !== 0 && (
                    <div
                      className={`absolute top-0 bottom-0 rounded-full ${v > 0 ? 'bg-plus' : 'bg-min'}`}
                      style={v > 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }}
                    />
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {!list.archived && (
        <Button className="w-full mt-4" disabled={allZero} onClick={() => navigate(`/lijst/${list.id}/verrekenen`)}>
          {allZero ? 'Iedereen staat quitte 🎉' : '🤝 Verreken lijst'}
        </Button>
      )}

      {pending.length > 0 && (
        <button onClick={() => navigate(`/lijst/${list.id}/verrekeningen`, { replace: true })} className="w-full mt-4 text-sm text-primary font-semibold">
          Nog {pending.length} open betaling{pending.length === 1 ? '' : 'en'} uit eerdere verrekeningen →
        </button>
      )}
    </>
  )
}

// ─── Verrekeningen ───────────────────────────────────────────────────────────
function SettlementsTab({ list, settlements }: { list: List; settlements: Settlement[] }) {
  if (!settlements.length)
    return (
      <Empty icon="🤝" title="Nog niet verrekend">
        Op het tabblad "Wie moet er betalen?" reken je uit wie wat aan wie moet betalen.
      </Empty>
    )
  return (
    <div className="grid gap-4">
      {settlements.map((s, i) => (
        <SettlementCard key={s.id} list={list} settlement={s} latest={i === 0} />
      ))}
    </div>
  )
}

export async function shareSettlement(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  await navigator.clipboard?.writeText(text)
  return 'copied'
}

export function SettlementCard({ list, settlement, latest }: { list: List; settlement: Settlement; latest?: boolean }) {
  const { api, run, name, player } = useApp()
  const confirm = useConfirm()
  const [copied, setCopied] = useState(false)
  const done = settlement.payments.every((p) => p.paid_at)
  const anyPaid = settlement.payments.some((p) => p.paid_at)

  const share = async () => {
    const text = shareText(list.name, settlement.payments, name, list.participant_ids)
    if ((await shareSettlement(`Verrekening ${list.name}`, text)) === 'copied') {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1">
          <p className="font-bold">{niceDate(settlement.created_at, true)}</p>
          <p className="text-xs text-gray-500">
            door {name(settlement.created_by)} · {done ? '✅ alles betaald' : `${settlement.payments.filter((p) => !p.paid_at).length} open`}
          </p>
        </div>
        <button onClick={share} className="text-sm font-semibold text-primary px-3 min-h-[44px] rounded-lg active:bg-gray-100">
          {copied ? 'Gekopieerd ✓' : 'Delen ↗'}
        </button>
      </div>
      {settlement.payments.length === 0 && <p className="text-sm text-gray-500">Iedereen stond quitte.</p>}
      <div className="grid gap-2">
        {settlement.payments.map((p) => (
          <div key={p.id} className={`flex items-center gap-2 rounded-xl px-3 py-2.5 ${p.paid_at ? 'bg-green-50' : 'bg-primary-light/50'}`}>
            <Avatar player={player(p.from_id)} size={26} />
            <span className="text-sm min-w-0 flex-1">
              <b>{name(p.from_id)}</b> → <b>{name(p.to_id)}</b>
              <span className="block">
                <Money cents={p.amount_cents} className="font-bold" />
                {p.paid_at && <span className="text-xs text-gray-500"> · betaald {niceDate(p.paid_at)}</span>}
              </span>
            </span>
            <button
              onClick={async () => {
                if (await run(() => api.setPaid(p.id, !p.paid_at), p.paid_at ? 'Weer op open gezet' : 'Gemarkeerd als betaald')) haptic()
              }}
              aria-label={`${name(p.from_id)} aan ${name(p.to_id)}: ${p.paid_at ? 'terug op open zetten' : 'markeer als betaald'}`}
              className={`text-xs font-bold rounded-lg px-3 min-h-[44px] ${p.paid_at ? 'text-gray-600 underline' : 'bg-primary text-white'}`}
            >
              {p.paid_at ? 'Ongedaan' : 'Markeer betaald'}
            </button>
          </div>
        ))}
      </div>
      {latest && !anyPaid && (
        <button
          onClick={async () =>
            (await confirm({ title: 'Verrekening terugdraaien?', body: 'De transacties van deze periode worden weer open en kunnen weer worden aangepast.', confirmLabel: 'Draai terug', danger: true })) &&
            run(() => api.undoSettlement(settlement.id), 'Verrekening teruggedraaid')
          }
          className="mt-2 text-sm text-gray-600 underline min-h-[44px]"
        >
          Verrekening terugdraaien
        </button>
      )}
    </Card>
  )
}

// ─── Filters ─────────────────────────────────────────────────────────────────
function FilterSheet({ list, open, onClose, filter, setFilter }: { list: List; open: boolean; onClose: () => void; filter: TxFilter; setFilter: (f: TxFilter) => void }) {
  const { categories, player } = useApp()
  const toggle = (k: 'categories' | 'people', v: string) =>
    setFilter({ ...filter, [k]: filter[k].includes(v) ? filter[k].filter((x) => x !== v) : [...filter[k], v] })
  return (
    <Sheet open={open} onClose={onClose} title="Filteren">
      <Label>Categorie</Label>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {categories(list.id).map((c) => (
          <Chip key={c.key} on={filter.categories.includes(c.key)} onClick={() => toggle('categories', c.key)}>
            {c.icon} {c.name}
          </Chip>
        ))}
        <Chip on={filter.categories.includes('')} onClick={() => toggle('categories', '')}>
          Geen categorie
        </Chip>
      </div>
      <Label>Wie doet mee</Label>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {list.participant_ids.map((id) => (
          <Chip key={id} on={filter.people.includes(id)} onClick={() => toggle('people', id)}>
            {player(id)?.name}
          </Chip>
        ))}
      </div>
      <Label>Periode</Label>
      <div className="grid grid-cols-2 gap-2 mb-5">
        <label className="text-sm text-gray-600">
          Van
          <input type="date" value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2.5 bg-white" />
        </label>
        <label className="text-sm text-gray-600">
          Tot en met
          <input type="date" value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2.5 bg-white" />
        </label>
      </div>
      <div className="flex gap-2">
        <Button kind="ghost" className="flex-1" onClick={() => setFilter({ ...EMPTY_FILTER, text: filter.text })}>
          Wis filters
        </Button>
        <Button className="flex-1" onClick={onClose}>
          Toon resultaten
        </Button>
      </div>
    </Sheet>
  )
}
