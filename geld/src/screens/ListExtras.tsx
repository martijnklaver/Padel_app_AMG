// Extra onderdelen van de lijstinstellingen: omslagfoto, categorieën,
// munt-modus, terugkerende transacties en exporteren.
import { useState } from 'react'
import { useApp } from '../store'
import { navigate } from '../router'
import { DEFAULT_CATEGORIES } from '../lib/categories'
import { EVERY_LABEL } from '../lib/recurring'
import { centsToInput, euro, evalAmount } from '../lib/money'
import { download, safeFilename, transactionsCsv } from '../lib/export'
import { Button, Card, Label, Money, niceDate } from '../ui/ui'
import { Photo, PhotoButton } from '../ui/media'
import { useConfirm } from '../ui/confirm'
import type { List } from '../lib/types'

const CATEGORY_EMOJIS = ['🏷️', '👕', '🎟️', '⛽', '🍷', '☕', '🎁', '🧴', '🎮', '🐶', '💊', '🛠️']

export function CoverSection({ list }: { list: List }) {
  const { api, run } = useApp()
  return (
    <>
      <h2 className="font-bold mt-6 mb-2">Omslagfoto</h2>
      <Card className="p-4">
        {list.cover_path && <Photo path={list.cover_path} alt={`Omslagfoto ${list.name}`} className="h-32 rounded-xl mb-3" />}
        <div className="flex gap-2">
          <PhotoButton className="flex-1 rounded-xl font-bold py-3 px-4 bg-white border border-gray-200 text-gray-800" onPick={(img) => api.setCover(list.id, img)}>
            📷 {list.cover_path ? 'Andere foto' : 'Kies een foto'}
          </PhotoButton>
          {list.cover_path && (
            <Button kind="danger" onClick={() => run(() => api.setCover(list.id, null), 'Omslagfoto weggehaald')}>
              Weghalen
            </Button>
          )}
        </div>
      </Card>
    </>
  )
}

export function CategoriesSection({ list }: { list: List }) {
  const { data, api, run } = useApp()
  const confirm = useConfirm()
  const own = data!.categories.filter((c) => c.list_id === list.id)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState(CATEGORY_EMOJIS[0])
  const add = async () => {
    if (await run(() => api.saveCategory({ list_id: list.id, name, icon }), 'Categorie toegevoegd')) setName('')
  }
  return (
    <>
      <h2 className="font-bold mt-6 mb-2">Categorieën</h2>
      <Card className="p-4">
        <p className="text-sm text-gray-600 mb-3">
          Standaard: {DEFAULT_CATEGORIES.map((c) => `${c.icon} ${c.name}`).join(', ')}.
        </p>
        {own.length > 0 && (
          <ul className="divide-y divide-gray-100 mb-3 border-y border-gray-100">
            {own.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1.5">
                <span className="text-xl" aria-hidden>
                  {c.icon}
                </span>
                <span className="flex-1 font-semibold">{c.name}</span>
                <button
                  onClick={async () =>
                    (await confirm({ title: `Categorie "${c.name}" verwijderen?`, body: 'Transacties in deze categorie krijgen geen categorie meer.', confirmLabel: 'Verwijder', danger: true })) &&
                    run(() => api.deleteCategory(c.id), 'Categorie verwijderd')
                  }
                  className="text-sm text-min font-semibold px-2 min-h-[44px]"
                >
                  Verwijder
                </button>
              </li>
            ))}
          </ul>
        )}
        <Label>Eigen categorie toevoegen</Label>
        <div className="flex flex-wrap gap-1 mb-2">
          {CATEGORY_EMOJIS.map((e) => (
            <button key={e} onClick={() => setIcon(e)} aria-label={`Icoon ${e}`} aria-pressed={e === icon} className={`w-11 h-11 rounded-xl text-xl ${e === icon ? 'bg-primary-light ring-2 ring-primary' : 'bg-gray-50'}`}>
              {e}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && name.trim() && add()}
            placeholder="bv. Merch"
            aria-label="Naam van de categorie"
            className="flex-1 min-w-0 border border-gray-200 rounded-xl px-3 min-h-[44px]"
          />
          <Button onClick={add} disabled={!name.trim()}>
            Voeg toe
          </Button>
        </div>
      </Card>
    </>
  )
}

export function CoinSection({ list }: { list: List }) {
  const { api, run } = useApp()
  const [value, setValue] = useState(list.coin_cents ? centsToInput(list.coin_cents) : '')
  const [coinName, setCoinName] = useState(list.coin_name ?? 'munt')
  const cents = evalAmount(value)
  const on = !!list.coin_cents
  return (
    <>
      <h2 className="font-bold mt-6 mb-2">Munt-modus</h2>
      <Card className="p-4">
        <p className="text-sm text-gray-600 mb-3">
          Voor festivals en kermissen: voer bedragen in als aantal munten. De app rekent ze om naar euro's.
          {on && (
            <b className="block text-gray-900 mt-1">
              Aan: 1 {list.coin_name} = {euro(list.coin_cents!)}
            </b>
          )}
        </p>
        <div className="grid grid-cols-2 gap-2 mb-3">
          <label className="text-sm text-gray-600">
            Naam
            <input value={coinName} onChange={(e) => setCoinName(e.target.value)} className="mt-1 w-full border border-gray-200 rounded-xl px-3 min-h-[44px]" />
          </label>
          <label className="text-sm text-gray-600">
            Waarde in €
            <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" placeholder="3,20" className="mt-1 w-full border border-gray-200 rounded-xl px-3 min-h-[44px] tabular-nums" />
          </label>
        </div>
        <div className="flex gap-2">
          <Button className="flex-1" disabled={!cents || cents <= 0} onClick={() => run(() => api.setCoin(list.id, cents, coinName), 'Munt-modus aan')}>
            {on ? 'Opslaan' : 'Zet aan'}
          </Button>
          {on && (
            <Button kind="ghost" onClick={() => run(() => api.setCoin(list.id, null, null), 'Munt-modus uit')}>
              Zet uit
            </Button>
          )}
        </div>
      </Card>
    </>
  )
}

export function RecurringSection({ list }: { list: List }) {
  const { data, api, run, name } = useApp()
  const confirm = useConfirm()
  const items = data!.recurring.filter((r) => r.list_id === list.id)
  return (
    <>
      <h2 className="font-bold mt-6 mb-2">Terugkerende transacties</h2>
      <Card className="divide-y divide-gray-100">
        {items.length === 0 && <p className="text-sm text-gray-500 p-4">Nog geen. Kies bij een nieuwe uitgave "Herhalen: elke week" of "elke maand".</p>}
        {items.map((r) => (
          <div key={r.id} className="px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate">🔁 {r.tx.description || 'Zonder omschrijving'}</span>
                <span className="block text-xs text-gray-500">
                  <Money cents={r.tx.amount_cents} /> · {EVERY_LABEL[r.every].toLowerCase()} · {name(r.tx.payer_id)} betaalt ·{' '}
                  {r.active ? <>volgende {niceDate(r.next_date)}</> : <b className="text-min">gepauzeerd</b>}
                </span>
              </span>
            </div>
            <div className="flex gap-2 mt-2">
              <button onClick={() => run(() => api.setRecurringActive(r.id, !r.active), r.active ? 'Gepauzeerd' : 'Hervat')} className="text-sm font-semibold text-primary px-2 min-h-[44px]">
                {r.active ? 'Pauzeer' : 'Hervat'}
              </button>
              <button
                onClick={async () =>
                  (await confirm({ title: 'Herhaling stoppen?', body: 'Er worden geen nieuwe transacties meer aangemaakt. Wat al is toegevoegd blijft staan.', confirmLabel: 'Stop', danger: true })) &&
                  run(() => api.deleteRecurring(r.id), 'Herhaling gestopt')
                }
                className="text-sm font-semibold text-min px-2 min-h-[44px]"
              >
                Stop
              </button>
            </div>
          </div>
        ))}
      </Card>
    </>
  )
}

export function ExportSection({ list }: { list: List }) {
  const { data, name, category } = useApp()
  const txs = data!.transactions.filter((t) => t.list_id === list.id)
  const csv = () => download(`${safeFilename(list.name)}.csv`, transactionsCsv(list, txs, name, (k) => category(list.id, k).name))
  return (
    <>
      <h2 className="font-bold mt-6 mb-2">Exporteren</h2>
      <div className="grid grid-cols-2 gap-2">
        <Button kind="ghost" onClick={csv} disabled={!txs.length}>
          📄 CSV (Excel)
        </Button>
        <Button kind="ghost" onClick={() => navigate(`/lijst/${list.id}/afdrukken`)} disabled={!txs.length}>
          🖨️ PDF
        </Button>
      </div>
    </>
  )
}
