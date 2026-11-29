// Overzicht om af te drukken of als PDF te bewaren (via het afdrukmenu van de
// browser: "Bewaar als PDF"). Saldi, betaalplan en alle transacties.
import { useEffect } from 'react'
import { useApp } from '../store'
import { goBack } from '../router'
import { balances, totalSpent } from '../lib/balance'
import { settlePlan } from '../lib/settle'
import { euro, euroSigned } from '../lib/money'
import { Button, Empty, TopBar, niceDate } from '../ui/ui'

export default function PrintScreen({ listId }: { listId: string }) {
  const { data, name, category } = useApp()
  const list = data?.lists.find((l) => l.id === listId)

  useEffect(() => {
    if (list) document.title = `${list.name} — Moneys met de boys`
    return () => {
      document.title = 'Moneys met de boys'
    }
  }, [list])

  if (!data) return null
  if (!list)
    return (
      <>
        <TopBar title="Afdrukken" onBack={() => goBack('/')} />
        <Empty icon="🤷" title="Lijst niet gevonden" />
      </>
    )

  const txs = data.transactions
    .filter((t) => t.list_id === list.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
  const open = txs.filter((t) => !t.settlement_id)
  const bal = balances(open, list.participant_ids)
  const plan = settlePlan(bal, list.participant_ids)
  const settlements = data.settlements.filter((s) => s.list_id === list.id)
  const type = { expense: 'Uitgave', income: 'Inkomst', transfer: 'Overboeking' }

  return (
    <>
      <div className="no-print">
        <TopBar title="Overzicht als PDF" sub={`${list.emoji} ${list.name}`} onBack={() => goBack(`/lijst/${list.id}/instellingen`)} />
        <div className="max-w-3xl mx-auto px-4 pt-4">
          <p className="text-sm text-gray-600 mb-3">Kies in het afdrukmenu bij printer of bestemming voor "Bewaar als PDF".</p>
          <Button className="w-full sm:w-auto" onClick={() => window.print()}>
            🖨️ Afdrukken of bewaren als PDF
          </Button>
        </div>
      </div>

      <article className="max-w-3xl mx-auto px-4 py-6 bg-white text-gray-900 text-sm print:p-0 print:max-w-none">
        <header className="mb-5">
          <p className="text-xs text-gray-500">Moneys met de boys · gemaakt op {niceDate(new Date().toISOString(), true)}</p>
          <h1 className="text-2xl font-bold mt-1">
            {list.emoji} {list.name}
          </h1>
          <p className="text-gray-600">
            {list.participant_ids.map((id) => name(id)).join(', ')} · totaal uitgegeven {euro(totalSpent(txs))}
          </p>
        </header>

        <h2 className="font-bold text-base mb-1.5">Saldi sinds de laatste verrekening</h2>
        <table className="w-full mb-5 border-collapse">
          <tbody>
            {list.participant_ids.map((id) => (
              <tr key={id} className="border-b border-gray-200">
                <td className="py-1.5">{name(id)}</td>
                <td className={`py-1.5 text-right tabular-nums font-semibold ${bal[id] > 0 ? 'text-plus' : bal[id] < 0 ? 'text-min' : ''}`}>{euroSigned(bal[id] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {plan.length > 0 && (
          <>
            <h2 className="font-bold text-base mb-1.5">Zo staat iedereen weer op nul</h2>
            <ul className="mb-5 list-disc pl-5">
              {plan.map((p, i) => (
                <li key={i}>
                  {name(p.from_id)} betaalt <b>{euro(p.amount_cents)}</b> aan {name(p.to_id)}
                </li>
              ))}
            </ul>
          </>
        )}

        {settlements.length > 0 && (
          <>
            <h2 className="font-bold text-base mb-1.5">Eerdere verrekeningen</h2>
            <ul className="mb-5 pl-5 list-disc">
              {settlements.map((s) => (
                <li key={s.id}>
                  {niceDate(s.created_at, true)}:{' '}
                  {s.payments.length
                    ? s.payments.map((p) => `${name(p.from_id)} → ${name(p.to_id)} ${euro(p.amount_cents)}${p.paid_at ? ' ✓' : ' (open)'}`).join('; ')
                    : 'iedereen stond quitte'}
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="font-bold text-base mb-1.5">Transacties ({txs.length})</h2>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-gray-300 text-left">
              <th className="py-1 pr-2">Datum</th>
              <th className="py-1 pr-2">Omschrijving</th>
              <th className="py-1 pr-2">Categorie</th>
              <th className="py-1 pr-2">Wie</th>
              <th className="py-1 text-right">Bedrag</th>
            </tr>
          </thead>
          <tbody>
            {txs.map((t) => (
              <tr key={t.id} className={`border-b border-gray-100 align-top ${t.settlement_id ? 'text-gray-500' : ''}`} style={{ breakInside: 'avoid' }}>
                <td className="py-1 pr-2 whitespace-nowrap">{t.date.split('-').reverse().join('-')}</td>
                <td className="py-1 pr-2">
                  {t.description || type[t.type]}
                  {t.type !== 'expense' && <span className="text-gray-500"> ({type[t.type].toLowerCase()})</span>}
                </td>
                <td className="py-1 pr-2">{t.type === 'transfer' ? '' : category(list.id, t.category).name}</td>
                <td className="py-1 pr-2">{t.type === 'transfer' ? `${name(t.payer_id)} → ${name(t.to_id)}` : name(t.payer_id)}</td>
                <td className="py-1 text-right tabular-nums whitespace-nowrap">{euro(t.type === 'income' ? -t.amount_cents : t.amount_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {settlements.length > 0 && <p className="text-xs text-gray-500 mt-2">Grijs: al verrekend.</p>}
      </article>
    </>
  )
}
