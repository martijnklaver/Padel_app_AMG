// Scherm 4: verrekenen. Toont het betaalplan met zo min mogelijk betalingen;
// na bevestigen worden alle open transacties vastgezet en kun je per betaling
// "betaald" aanvinken en het overzicht delen.
import { useState } from 'react'
import { useApp } from '../store'
import { goBack, navigate } from '../router'
import { balances } from '../lib/balance'
import { settlePlan, shareText } from '../lib/settle'
import { Avatar, Button, Card, Empty, Money, Page, TopBar, haptic } from '../ui/ui'
import { SettlementCard, shareSettlement } from './ListScreen'

export default function SettleScreen({ listId }: { listId: string }) {
  const { data, api, run, name, player } = useApp()
  const [busy, setBusy] = useState(false)
  const [doneId, setDoneId] = useState<string | null>(null)
  const list = data?.lists.find((l) => l.id === listId)
  if (!data) return null
  if (!list)
    return (
      <>
        <TopBar title="Verrekenen" onBack={() => goBack('/')} />
        <Empty icon="🤷" title="Lijst niet gevonden" />
      </>
    )

  // klaar: toon de zojuist gemaakte verrekening met betaal- en deelknoppen
  const done = doneId ? data.settlements.find((s) => s.id === doneId) : undefined
  if (done)
    return (
      <>
        <TopBar title="Verrekend 🎉" onBack={() => navigate(`/lijst/${list.id}/verrekeningen`, { replace: true })} />
        <Page>
          <p className="text-gray-600 mb-4">De transacties staan nu vast. Deel het overzicht in de groep en vink betalingen af zodra ze binnen zijn.</p>
          <SettlementCard list={list} settlement={done} latest />
          <Button
            className="w-full mt-4"
            onClick={() => shareSettlement(`Verrekening ${list.name}`, shareText(list.name, done.payments, name, list.participant_ids))}
          >
            Deel in de groep ↗
          </Button>
          <Button kind="ghost" className="w-full mt-2" onClick={() => navigate(`/lijst/${list.id}/verrekeningen`, { replace: true })}>
            Naar de lijst
          </Button>
        </Page>
      </>
    )

  const open = data.transactions.filter((t) => t.list_id === list.id && !t.settlement_id)
  const bal = balances(open, list.participant_ids)
  const plan = settlePlan(bal, list.participant_ids)

  const confirm = async () => {
    setBusy(true)
    let id = ''
    const ok = await run(async () => {
      id = await api.settle(list.id, plan)
    })
    setBusy(false)
    if (ok) {
      haptic()
      setDoneId(id)
    }
  }

  return (
    <>
      <TopBar title="Verreken lijst" sub={`${list.emoji} ${list.name}`} onBack={() => goBack(`/lijst/${list.id}/saldi`)} />
      <Page>
        {open.length === 0 ? (
          <Empty icon="✅" title="Er is niets te verrekenen" />
        ) : (
          <>
            <p className="text-gray-600 mb-4">
              {plan.length === 0
                ? 'Iedereen staat al quitte. Je kunt de periode toch afsluiten.'
                : `Met ${plan.length} betaling${plan.length === 1 ? '' : 'en'} staat iedereen weer op nul.`}
            </p>
            <Card className="divide-y divide-gray-100">
              {plan.map((p, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <Avatar player={player(p.from_id)} size={34} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">
                      {name(p.from_id)} <span className="text-gray-500" aria-label="aan">→</span> {name(p.to_id)}
                    </p>
                  </div>
                  <Money cents={p.amount_cents} className="font-black text-lg" />
                </div>
              ))}
            </Card>
            <p className="text-xs text-gray-500 mt-3">
              Na het verrekenen staan de {open.length} transacties van deze periode vast en begint een nieuwe periode. Nieuwe uitgaven tellen dan apart.
            </p>
            <Button className="w-full mt-5" disabled={busy} onClick={confirm}>
              {busy ? 'Even geduld…' : '🤝 Verreken nu'}
            </Button>
          </>
        )}
      </Page>
    </>
  )
}
