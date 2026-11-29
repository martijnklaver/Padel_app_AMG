// Scherm 5: lijstinstellingen — naam, icoon, deelnemers, omslagfoto, categorieën,
// sjablonen, munt-modus, terugkerende transacties, exporteren, archiveren
// en het activiteitenlog (wie deed wat, wanneer)
import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { goBack, navigate } from '../router'
import { Avatar, Button, Card, EMOJIS, Empty, Label, Page, TopBar } from '../ui/ui'
import { fmtPct } from '../lib/split'
import { useConfirm } from '../ui/confirm'
import type { Activity, List } from '../lib/types'
import { CategoriesSection, CoinSection, CoverSection, ExportSection, RecurringSection } from './ListExtras'

export default function ListSettings({ listId }: { listId: string }) {
  const { data } = useApp()
  const list = data?.lists.find((l) => l.id === listId)
  if (!data) return null
  if (!list)
    return (
      <>
        <TopBar title="Instellingen" onBack={() => goBack('/')} />
        <Empty icon="🤷" title="Lijst niet gevonden" />
      </>
    )
  return <Settings key={list.id} list={list} />
}

function Settings({ list }: { list: List }) {
  const { data, api, run, player } = useApp()
  const confirm = useConfirm()
  const [name, setName] = useState(list.name)
  const [emoji, setEmoji] = useState(list.emoji)
  const [people, setPeople] = useState(list.participant_ids)
  const [activity, setActivity] = useState<Activity[] | null>(null)
  const templates = data!.templates.filter((t) => t.list_id === list.id)
  const changed = name !== list.name || emoji !== list.emoji || people.join() !== list.participant_ids.join()

  useEffect(() => {
    api.activity(list.id).then(setActivity).catch(() => setActivity([]))
  }, [api, list.id, data])

  const toggle = (id: string) => setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const save = () => run(() => api.updateList(list.id, name, emoji, list.archived, people), 'Opgeslagen')
  const archive = async () =>
    (list.archived ||
      (await confirm({ title: 'Lijst archiveren?', body: 'De lijst verdwijnt uit je overzicht en kan niet meer worden aangevuld. Je kunt hem later terughalen.', confirmLabel: 'Archiveer' }))) &&
    run(() => api.updateList(list.id, list.name, list.emoji, !list.archived, list.participant_ids), list.archived ? 'Uit het archief gehaald' : 'Gearchiveerd')

  const describe = (w: Record<string, number>, method: string) =>
    Object.entries(w)
      .filter(([, v]) => v > 0)
      .map(([id, v]) => (method === 'equal' ? player(id)?.name : method === 'percent' ? `${player(id)?.name} ${fmtPct(v)}` : `${player(id)?.name} ×${v}`))
      .join(', ')

  return (
    <>
      <TopBar title="Instellingen" sub={`${list.emoji} ${list.name}`} onBack={() => goBack(`/lijst/${list.id}`)} />
      <Page>
        <Card className="p-4">
          <Label>Naam</Label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-base mb-4" />
          <Label>Icoon</Label>
          <div className="flex flex-wrap gap-1.5 mb-4">
            {EMOJIS.map((e) => (
              <button key={e} onClick={() => setEmoji(e)} aria-label={`Icoon ${e}`} aria-pressed={e === emoji} className={`w-11 h-11 rounded-xl text-2xl ${e === emoji ? 'bg-primary-light ring-2 ring-primary' : 'bg-gray-50'}`}>
                {e}
              </button>
            ))}
          </div>
          <Label>Deelnemers</Label>
          <div className="grid grid-cols-2 gap-2 mb-4">
            {data!.players.map((p) => {
              const on = people.includes(p.id)
              return (
                <button key={p.id} onClick={() => toggle(p.id)} aria-pressed={on} className={`flex items-center gap-2 rounded-xl px-3 min-h-[48px] border ${on ? 'border-primary bg-primary-light/60' : 'border-gray-200 opacity-60'}`}>
                  <Avatar player={p} size={26} />
                  <span className="font-semibold truncate">{p.name}</span>
                  <span className="ml-auto">{on ? '✓' : ''}</span>
                </button>
              )
            })}
          </div>
          <Button className="w-full" disabled={!changed || !name.trim() || people.length < 2} onClick={save}>
            Wijzigingen opslaan
          </Button>
        </Card>

        <CoverSection list={list} />
        <CategoriesSection list={list} />

        <h2 className="font-bold mt-6 mb-2">Verdeelsjablonen</h2>
        <Card className="divide-y divide-gray-100">
          {templates.length === 0 && <p className="text-sm text-gray-500 p-4">Nog geen sjablonen. Maak er een via "Bewaar als sjabloon" bij een uitgave.</p>}
          {templates.map((t) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold">📋 {t.name}</p>
                <p className="text-xs text-gray-500 truncate">{describe(t.weights, t.method)}</p>
              </div>
              <button
                onClick={async () => (await confirm({ title: `Sjabloon "${t.name}" verwijderen?`, confirmLabel: 'Verwijder', danger: true })) && run(() => api.deleteTemplate(t.id), 'Sjabloon verwijderd')}
                className="text-sm text-min font-semibold px-2 min-h-[44px]"
              >
                Verwijder
              </button>
            </div>
          ))}
        </Card>

        <RecurringSection list={list} />
        <CoinSection list={list} />
        <ExportSection list={list} />

        {/* andere lijsten: bewust hier, de app opent altijd in de laatst gebruikte lijst */}
        <Button kind="ghost" className="w-full mt-8" onClick={() => navigate('/lijsten')}>
          📂 Andere lijsten
        </Button>

        <Button kind={list.archived ? 'primary' : 'ghost'} className="w-full mt-3" onClick={archive}>
          {list.archived ? 'Haal uit het archief' : '🗄️ Archiveer lijst'}
        </Button>

        <h2 className="font-bold mt-8 mb-2">Activiteit</h2>
        <Card className="divide-y divide-gray-100">
          {activity === null && <p className="text-sm text-gray-500 p-4">Laden…</p>}
          {activity?.length === 0 && <p className="text-sm text-gray-500 p-4">Nog geen activiteit.</p>}
          {activity?.map((a) => (
            <div key={a.id} className="flex items-start gap-3 px-4 py-2.5">
              <Avatar player={player(a.actor_id)} size={24} />
              <div className="flex-1 min-w-0 text-sm">
                <b>{player(a.actor_id)?.name ?? 'Iemand'}</b> {a.summary}
                <div className="text-xs text-gray-500">{new Date(a.created_at).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
              </div>
            </div>
          ))}
        </Card>
      </Page>
    </>
  )
}
