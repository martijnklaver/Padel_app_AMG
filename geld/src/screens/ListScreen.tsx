// Scherm 2: lijstdetail met tabs Transacties | Saldi | Verrekeningen
import { useState } from 'react'
import { useApp } from '../store'
import { goBack, navigate } from '../router'
import { balances, myShare, netPosition, openPayments, totalSpent } from '../lib/balance'
import { shareText } from '../lib/settle'
import { Avatar, BalanceText, Button, Card, Empty, Fab, Money, Page, Segmented, TopBar, haptic, niceDate } from '../ui/ui'
import { useConfirm } from '../ui/confirm'
import type { List, Settlement, Transaction } from '../lib/types'

type Tab = 'transacties' | 'saldi' | 'verrekeningen'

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
        onBack={() => goBack('/')}
        right={
          <button onClick={() => navigate(`/lijst/${list.id}/instellingen`)} className="w-11 h-11 rounded-full text-xl active:bg-gray-100" aria-label="Instellingen">
            ⚙️
          </button>
        }
      />
      <Page>
        {mine !== null && (
          <div className="text-center mb-4 text-lg">
            <BalanceText cents={mine} you />
          </div>
        )}
        <Segmented<Tab>
          label="Onderdeel van de lijst"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'transacties', label: 'Transacties' },
            { value: 'saldi', label: 'Saldi' },
            {
              value: 'verrekeningen',
              label: (
                <span className="relative">
                  Verrekeningen
                  {openPayments(settlements).length > 0 && (
                    <span className="absolute -top-2 -right-3.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[11px] leading-[18px]" aria-label="open betalingen">
                      {openPayments(settlements).length}
                    </span>
                  )}
                </span>
              ),
            },
          ]}
        />
        <div className="mt-4">
          {tab === 'transacties' && <TransactionsTab list={list} txs={txs} settlements={settlements} />}
          {tab === 'saldi' && <BalancesTab list={list} txs={txs} settlements={settlements} />}
          {tab === 'verrekeningen' && <SettlementsTab list={list} settlements={settlements} />}
        </div>
      </Page>
      {tab === 'transacties' && !list.archived && <Fab onClick={() => navigate(`/lijst/${list.id}/nieuw`)}>+ Toevoegen</Fab>}
    </>
  )
}

// ─── Transacties ─────────────────────────────────────────────────────────────
function TransactionsTab({ list, txs, settlements }: { list: List; txs: Transaction[]; settlements: Settlement[] }) {
  const [openSettled, setOpenSettled] = useState<string | null>(null)
  // nieuwste eerst (op datum, dan op tijd van invoeren)
  const open = txs
    .filter((t) => !t.settlement_id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))

  // per dag groeperen
  const byDate = new Map<string, Transaction[]>()
  open.forEach((t) => byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]))

  return (
    <>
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

const TYPE_ICON = { expense: '🧾', income: '💰', transfer: '↔️' }

function TxRow({ tx }: { tx: Transaction }) {
  const { me, name } = useApp()
  const share = me ? myShare(tx, me.id) : 0
  const sub =
    tx.type === 'transfer' ? `${name(tx.payer_id)} → ${name(tx.to_id)}` : tx.type === 'income' ? `${name(tx.payer_id)} ontving` : `${name(tx.payer_id)} betaalde`
  return (
    <button onClick={() => navigate(`/lijst/${tx.list_id}/t/${tx.id}`)} className="w-full flex items-center gap-3 px-3.5 py-3 text-left active:bg-gray-100">
      <span className="text-xl w-7 text-center">{TYPE_ICON[tx.type]}</span>
      <span className="flex-1 min-w-0">
        <span className="block font-semibold truncate">{tx.description || (tx.type === 'transfer' ? 'Overboeking' : 'Zonder omschrijving')}</span>
        <span className="block text-xs text-gray-500 truncate">{sub}</span>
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

// ─── Saldi ───────────────────────────────────────────────────────────────────
function BalancesTab({ list, txs, settlements }: { list: List; txs: Transaction[]; settlements: Settlement[] }) {
  const { player, me } = useApp()
  const open = txs.filter((t) => !t.settlement_id)
  const bal = balances(open, list.participant_ids)
  const max = Math.max(1, ...Object.values(bal).map(Math.abs))
  const pending = openPayments(settlements)
  const allZero = Object.values(bal).every((v) => v === 0)

  return (
    <>
      <Card className="p-4">
        <p className="text-xs text-gray-500 mb-3">Saldo sinds de laatste verrekening: wat iemand betaalde min zijn aandeel.</p>
        <div className="grid gap-3">
          {list.participant_ids.map((id) => {
            const v = bal[id] ?? 0
            const w = (Math.abs(v) / max) * 50
            return (
              <div key={id}>
                <div className="flex items-center gap-2 mb-1">
                  <Avatar player={player(id)} size={24} />
                  <span className={`font-semibold ${me?.id === id ? 'underline decoration-primary decoration-2' : ''}`}>{player(id)?.name}</span>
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
        Op het tabblad Saldi reken je uit wie wat aan wie moet betalen.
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
