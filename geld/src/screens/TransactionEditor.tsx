// Scherm 3: transactie toevoegen/bewerken. Bovenaan een groot bedragveld (met
// rekenmachine en munt-modus), dan categorie, wie betaalde, voor wie (met
// verdeelmethode en per persoon meteen het aandeel), bonnetjes, herhalen en reacties.
import { useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { goBack, navigate } from '../router'
import { centsToInput, euro, evalAmount, isExpression } from '../lib/money'
import { fmtPct, split } from '../lib/split'
import { Avatar, Button, Card, Empty, Label, Money, Page, Segmented, TopBar, haptic, todayIso } from '../ui/ui'
import { useConfirm } from '../ui/confirm'
import { Chip, Lightbox, Photo, PhotoButton, REACTIONS } from '../ui/media'
import { canonicalCategory, guessCategory } from '../lib/categories'
import { EVERY_LABEL, occurrence } from '../lib/recurring'
import type { List, SplitMethod, Template, Transaction, TxType } from '../lib/types'

type Repeat = 'none' | 'week' | 'month'

const METHODS: { value: SplitMethod; label: string }[] = [
  { value: 'equal', label: 'Gelijk' },
  { value: 'shares', label: 'Delen' },
  { value: 'exact', label: 'Bedragen' },
  { value: 'percent', label: '%' },
]

type Inputs = {
  equal: Record<string, number> // 1 = doet mee
  shares: Record<string, number>
  exact: Record<string, string> // invoertekst per persoon
  percent: Record<string, string>
}

function initialInputs(order: string[], tx?: Transaction): Inputs {
  const all = (v: number) => Object.fromEntries(order.map((id) => [id, v]))
  const inputs: Inputs = { equal: all(1), shares: all(1), exact: {}, percent: {} }
  if (!tx || tx.type === 'transfer') return inputs
  const w = (id: string) => tx.shares.find((s) => s.player_id === id)
  if (tx.method === 'equal') inputs.equal = Object.fromEntries(order.map((id) => [id, w(id) ? 1 : 0]))
  if (tx.method === 'shares') inputs.shares = Object.fromEntries(order.map((id) => [id, w(id)?.weight ?? 0]))
  if (tx.method === 'exact') inputs.exact = Object.fromEntries(order.map((id) => [id, w(id) ? centsToInput(w(id)!.amount_cents) : '']))
  if (tx.method === 'percent') inputs.percent = Object.fromEntries(order.map((id) => [id, w(id) ? String(w(id)!.weight).replace('.', ',') : '']))
  return inputs
}

export default function TransactionEditor({ listId, txId, fromId, initialType }: { listId: string; txId?: string; fromId?: string; initialType?: TxType }) {
  const { data } = useApp()
  const list = data?.lists.find((l) => l.id === listId)
  const existing = txId ? data?.transactions.find((t) => t.id === txId) : undefined
  const source = fromId ? data?.transactions.find((t) => t.id === fromId) : undefined
  if (!data) return null
  if (!list || (txId && !existing))
    return (
      <>
        <TopBar title="Transactie" onBack={() => goBack(`/lijst/${listId}`)} />
        <Empty icon="🤷" title="Niet gevonden" />
      </>
    )
  // sleutel: bij wisselen van transactie het formulier opnieuw opbouwen
  return <Editor key={txId ?? `new-${fromId ?? ''}`} list={list} existing={existing} source={source} initialType={initialType} />
}

function Editor({ list, existing, source, initialType }: { list: List; existing?: Transaction; source?: Transaction; initialType?: TxType }) {
  const { api, run, me, data, player, categories } = useApp()
  const confirm = useConfirm()
  const order = list.participant_ids
  const coin = list.coin_cents // munt-modus: waarde van één munt
  const base = existing ?? source // dupliceren = kopie van de bron, met datum vandaag
  const readOnly = !!existing?.settlement_id || list.archived
  const defaultPayer = me && order.includes(me.id) ? me.id : order[0]

  const [type, setType] = useState<TxType>(base?.type ?? initialType ?? 'expense')
  const [amountText, setAmountText] = useState(base ? centsToInput(base.amount_cents) : '')
  const [description, setDescription] = useState(base?.description ?? '')
  const [date, setDate] = useState(existing?.date ?? todayIso())
  const [payer, setPayer] = useState(base?.payer_id ?? defaultPayer)
  const [to, setTo] = useState<string>(base?.to_id ?? order.find((id) => id !== (base?.payer_id ?? defaultPayer)) ?? order[0])
  const [method, setMethod] = useState<SplitMethod>(base && base.type !== 'transfer' ? base.method : 'equal')
  const [inputs, setInputs] = useState<Inputs>(() => initialInputs(order, base))
  const [note, setNote] = useState(base?.note ?? '')
  // categorie: bij een nieuwe uitgave raden we hem uit de omschrijving, tot je zelf kiest
  const [category, setCategory] = useState<string | null>(canonicalCategory(base?.category ?? null))
  const [catChosen, setCatChosen] = useState(!!base)
  // munt-modus: nieuwe bedragen standaard in munten
  const [unit, setUnit] = useState<'euro' | 'coin'>(coin && !base ? 'coin' : 'euro')
  const [repeat, setRepeat] = useState<Repeat>('none')
  const [pending, setPending] = useState<{ blob: Blob; url: string }[]>([]) // foto's bij een nieuwe transactie
  const [viewing, setViewing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [templateName, setTemplateName] = useState<string | null>(null)
  const amountRef = useRef<HTMLInputElement>(null)

  const typed = evalAmount(amountText) // in centen; in munt-modus: aantal munten × 100
  const total = typed === null ? 0 : unit === 'coin' && coin ? Math.round((typed * coin) / 100) : typed
  const coins = unit === 'coin' && coin && typed !== null ? typed / 100 : null
  const expression = isExpression(amountText)
  const cats = categories(list.id)
  const effectiveCategory = type === 'transfer' ? null : catChosen ? category : guessCategory(description)
  const templates = (data?.templates ?? []).filter((t) => t.list_id === list.id)

  const weights = useMemo<Record<string, number>>(() => {
    if (method === 'equal') return inputs.equal
    if (method === 'shares') return inputs.shares
    if (method === 'exact') return Object.fromEntries(order.map((id) => [id, evalAmount(inputs.exact[id] ?? '') ?? 0]))
    return Object.fromEntries(order.map((id) => [id, Number((inputs.percent[id] ?? '').replace(',', '.')) || 0]))
  }, [method, inputs, order])
  const result = split({ method, total, order, weights })
  const shareOf = (id: string) => result.shares.find((s) => s.player_id === id)?.amount_cents ?? 0

  const set = <K extends keyof Inputs>(k: K, id: string, v: Inputs[K][string]) => setInputs((s) => ({ ...s, [k]: { ...s[k], [id]: v } }))

  const applyTemplate = (t: Template) => {
    setMethod(t.method)
    const w = (id: string) => t.weights[id] ?? 0
    if (t.method === 'equal') setInputs((s) => ({ ...s, equal: Object.fromEntries(order.map((id) => [id, w(id) ? 1 : 0])) }))
    if (t.method === 'shares') setInputs((s) => ({ ...s, shares: Object.fromEntries(order.map((id) => [id, w(id)])) }))
    if (t.method === 'percent') setInputs((s) => ({ ...s, percent: Object.fromEntries(order.map((id) => [id, w(id) ? String(w(id)).replace('.', ',') : ''])) }))
  }

  const error =
    total <= 0
      ? amountText.trim() && evalAmount(amountText) === null
        ? 'Dit bedrag snap ik niet.'
        : 'Vul een bedrag in.'
      : type === 'transfer'
        ? payer === to
          ? 'Kies twee verschillende mensen.'
          : null
        : result.ok
          ? null
          : result.error

  const save = async () => {
    if (error) return
    setBusy(true)
    const draft = {
      list_id: list.id,
      type,
      description: description.trim(),
      amount_cents: total,
      payer_id: payer,
      to_id: type === 'transfer' ? to : null,
      method: type === 'transfer' ? ('equal' as const) : method,
      note: note.trim() || null,
      category: effectiveCategory,
      shares: type === 'transfer' ? [] : result.shares,
    }
    const ok = await run(async () => {
      const id = await api.saveTransaction({ ...draft, id: existing?.id, date })
      // foto's die je bij een nieuwe transactie al koos
      for (const p of pending) await api.addAttachment({ id, list_id: list.id }, p.blob)
      if (!existing && repeat !== 'none') {
        await api.saveRecurring({ list_id: list.id, every: repeat, start_date: date, runs: 1, next_date: occurrence(date, repeat, 1), tx: draft })
        // ligt de startdatum in het verleden, dan de gemiste keren meteen aanmaken
        await api.runRecurring()
      }
    }, existing ? 'Opgeslagen' : repeat !== 'none' ? `Toegevoegd · ${EVERY_LABEL[repeat as 'week' | 'month'].toLowerCase()} herhaald` : 'Toegevoegd')
    setBusy(false)
    if (ok) {
      haptic()
      goBack(`/lijst/${list.id}`)
    }
  }

  const remove = async () => {
    if (!existing) return
    const sure = await confirm({
      title: 'Transactie verwijderen?',
      body: `"${existing.description || 'Zonder omschrijving'}" verdwijnt voor iedereen. In het activiteitenlog blijft zichtbaar dat hij is verwijderd.`,
      confirmLabel: 'Verwijder',
      danger: true,
    })
    if (sure && (await run(() => api.deleteTransaction(existing.id), 'Verwijderd'))) goBack(`/lijst/${list.id}`)
  }

  const saveTemplate = async () => {
    if (!templateName?.trim() || method === 'exact') return
    const w =
      method === 'equal' ? inputs.equal : method === 'shares' ? inputs.shares : Object.fromEntries(order.map((id) => [id, weights[id]]))
    if (await run(() => api.saveTemplate({ list_id: list.id, name: templateName.trim(), method, weights: w }), 'Sjabloon bewaard')) setTemplateName(null)
  }

  // na het rekenen het uitkomstbedrag in het veld zetten
  const settleAmount = () => {
    if (expression && typed !== null) setAmountText(unit === 'coin' ? centsToInput(typed).replace(/,00$/, '') : centsToInput(typed))
  }
  // bonnetje toevoegen: bij een bestaande transactie meteen opslaan, anders bij "Toevoegen"
  const addPhoto = async (blob: Blob) => {
    if (existing) await api.addAttachment(existing, blob)
    else setPending((xs) => [...xs, { blob, url: URL.createObjectURL(blob) }])
  }
  // wisselen tussen euro's en munten: hetzelfde bedrag, andere eenheid
  const switchUnit = (u: 'euro' | 'coin') => {
    if (u === unit || !coin) return
    if (total > 0) setAmountText(u === 'euro' ? centsToInput(total) : centsToInput(Math.round((total / coin) * 100)).replace(/,00$/, ''))
    setUnit(u)
  }
  const addOp = (op: string) => {
    setAmountText((t) => (t.trim() ? t.replace(/[+\-×÷]\s*$/, '') + op : t))
    amountRef.current?.focus()
  }

  const title = existing ? (readOnly ? 'Transactie' : 'Bewerken') : type === 'expense' ? 'Nieuwe uitgave' : type === 'income' ? 'Nieuwe inkomst' : 'Nieuwe overboeking'
  const who = type === 'expense' ? 'Betaald door' : type === 'income' ? 'Ontvangen door' : 'Van'

  return (
    <>
      <TopBar
        title={title}
        onBack={() => goBack(`/lijst/${list.id}`)}
        right={
          !readOnly && (
            <button onClick={save} disabled={!!error || busy} className="bg-primary text-white font-bold rounded-xl px-4 min-h-[44px] disabled:opacity-40">
              {busy ? '…' : 'Bewaar'}
            </button>
          )
        }
      />
      <Page>
        {readOnly && (
          <p className="text-sm bg-gray-100 rounded-xl px-3 py-2 mb-4 text-gray-600">
            {list.archived ? 'Deze lijst is gearchiveerd.' : 'Deze transactie is verrekend en staat vast.'} Je kunt hem wel dupliceren.
          </p>
        )}
        <fieldset disabled={readOnly} className="contents">
          <Segmented<TxType>
            value={type}
            onChange={setType}
            label="Soort transactie"
            options={[
              { value: 'expense', label: '🧾 Uitgave' },
              { value: 'income', label: '💰 Inkomst' },
              { value: 'transfer', label: '↔️ Overboeking' },
            ]}
          />

          {/* groot bedragveld met rekenmachine */}
          <div className="mt-5 text-center">
            <div className="flex items-center justify-center gap-1">
              <span className="text-3xl font-bold text-gray-500" aria-hidden>
                {unit === 'coin' ? '🪙' : '€'}
              </span>
              <input
                ref={amountRef}
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                onBlur={settleAmount}
                onKeyDown={(e) => e.key === 'Enter' && settleAmount()}
                inputMode="decimal"
                enterKeyHint="done"
                placeholder={unit === 'coin' ? '0' : '0,00'}
                autoFocus={!existing && !source}
                aria-describedby="bedrag-uitleg"
                className="w-full max-w-[16rem] text-5xl font-black text-center bg-transparent focus:outline-none placeholder:text-gray-300 tabular-nums"
                aria-label={unit === 'coin' ? `Aantal ${list.coin_name ?? 'munten'}` : 'Bedrag'}
              />
            </div>
            <div id="bedrag-uitleg" className="min-h-5 text-sm text-gray-600" aria-live="polite">
              {expression && typed === null
                ? 'onvolledige som'
                : coins !== null && coin
                  ? total > 0 && <>{String(coins).replace('.', ',')} × {euro(coin)} = <b>{euro(total)}</b></>
                  : expression && <>= {euro(total)}</>}
            </div>
            {coin && !readOnly && (
              <div className="flex justify-center mt-2">
                <div className="w-48">
                  <Segmented<'euro' | 'coin'>
                    small
                    label="Eenheid"
                    value={unit}
                    onChange={switchUnit}
                    options={[
                      { value: 'coin', label: `🪙 ${list.coin_name ?? 'munt'}en` },
                      { value: 'euro', label: '€ euro' },
                    ]}
                  />
                </div>
              </div>
            )}
            {!readOnly && (
              <div className="flex justify-center gap-2 mt-1">
                {['+', '−', '×', '÷'].map((op) => (
                  <button key={op} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => addOp(op)} aria-label={{ '+': 'plus', '−': 'min', '×': 'keer', '÷': 'gedeeld door' }[op]} className="w-12 h-11 rounded-xl bg-white border border-gray-200 text-lg font-bold text-gray-700 active:bg-gray-100">
                    {op}
                  </button>
                ))}
              </div>
            )}
          </div>

          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={type === 'expense' ? 'Waarvoor? bv. Boodschappen' : type === 'income' ? 'bv. Borg terug' : 'bv. Terugbetaling'}
            className="w-full mt-4 border border-gray-200 rounded-xl px-3 py-3 text-base focus:outline-none focus:ring-2 focus:ring-primary/30 bg-white"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full mt-2 border border-gray-200 rounded-xl px-3 py-2.5 text-base bg-white"
          />

          {type !== 'transfer' && (
            <div className="mt-5">
              <Label>Categorie{!catChosen && effectiveCategory ? ' · voorstel' : ''}</Label>
              <div className="flex flex-wrap gap-1.5">
                {cats.map((c) => (
                  <Chip
                    key={c.key}
                    on={effectiveCategory === c.key}
                    onClick={() => {
                      setCatChosen(true)
                      setCategory(effectiveCategory === c.key ? null : c.key)
                    }}
                  >
                    {c.icon} {c.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5">
            <Label>{who}</Label>
            <PersonPicker order={order} value={payer} onChange={setPayer} />
          </div>

          {type === 'transfer' ? (
            <div className="mt-4">
              <Label>Naar</Label>
              <PersonPicker order={order} value={to} onChange={setTo} disabled={payer} />
              {total > 0 && payer !== to && (
                <p className="text-sm text-gray-600 mt-3">
                  {player(payer)?.name} betaalt <b>{euro(total)}</b> terug aan {player(to)?.name}.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <Label>Voor wie</Label>
                {!readOnly && method !== 'exact' && templateName === null && (
                  <button type="button" onClick={() => setTemplateName('')} className="text-sm font-semibold text-primary mb-1.5 min-h-[36px]">
                    Bewaar als sjabloon
                  </button>
                )}
              </div>
              <Segmented<SplitMethod> small label="Verdeelmethode" value={method} onChange={setMethod} options={METHODS} />

              {templates.length > 0 && !readOnly && (
                <div className="flex gap-1.5 flex-wrap mt-2">
                  {templates.map((t) => (
                    <button key={t.id} type="button" onClick={() => applyTemplate(t)} className="text-sm font-semibold bg-white border border-gray-200 rounded-full px-3.5 min-h-[40px]">
                      📋 {t.name}
                    </button>
                  ))}
                </div>
              )}

              {templateName !== null && (
                <div className="flex gap-2 mt-2">
                  <input
                    autoFocus
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder='Naam, bv. "Huis 60/40"'
                    className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm"
                  />
                  <Button className="py-2 text-sm" onClick={saveTemplate} disabled={!templateName.trim() || !result.ok}>
                    Bewaar
                  </Button>
                  <Button kind="ghost" className="py-2 text-sm" onClick={() => setTemplateName(null)}>
                    ×
                  </Button>
                </div>
              )}

              <Card className="mt-3 divide-y divide-gray-100">
                {order.map((id) => (
                  <div key={id} className="flex items-center gap-3 px-3 py-2.5">
                    <Avatar player={player(id)} size={30} />
                    <span className="flex-1 font-semibold truncate">{player(id)?.name}</span>
                    <SplitControl
                      method={method}
                      id={id}
                      inputs={inputs}
                      set={set}
                      remaining={!result.ok && method === 'exact' && 'remaining' in result ? result.remaining ?? 0 : 0}
                    />
                    <Money cents={shareOf(id)} className={`w-[4.5rem] text-right text-sm ${shareOf(id) ? 'font-bold' : 'text-gray-500'}`} />
                  </div>
                ))}
              </Card>
              <SplitFooter method={method} total={total} result={result} weights={weights} />
            </div>
          )}

          <div className="mt-5">
            <Label>Notitie</Label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Optioneel" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-base bg-white" />
          </div>

          {!existing && type !== 'transfer' && (
            <div className="mt-5">
              <Label>Herhalen</Label>
              <Segmented<Repeat>
                small
                label="Herhalen"
                value={repeat}
                onChange={setRepeat}
                options={[
                  { value: 'none', label: 'Niet' },
                  { value: 'week', label: 'Elke week' },
                  { value: 'month', label: 'Elke maand' },
                ]}
              />
              {repeat !== 'none' && (
                <p className="text-xs text-gray-600 mt-1.5">
                  Wordt automatisch opnieuw toegevoegd
                  {occurrence(date, repeat, 1) <= todayIso()
                    ? '. De keren tussen de gekozen datum en vandaag komen er meteen bij.'
                    : `, de volgende keer op ${occurrence(date, repeat, 1).split('-').reverse().join('-')}.`}{' '}
                  Stoppen kan via de instellingen van de lijst.
                </p>
              )}
            </div>
          )}
        </fieldset>

        {type !== 'transfer' && (
          <div className="mt-5">
            <Label>Bonnetjes</Label>
            <div className="grid grid-cols-4 gap-2">
              {existing?.attachments.map((a) => (
                <div key={a.id} className="relative">
                  <Photo path={a.path} alt="Bonnetje" className="aspect-square rounded-xl w-full" onClick={() => setViewing(a.path)} />
                  {!readOnly && (
                    <button
                      onClick={async () => (await confirm({ title: 'Bonnetje verwijderen?', confirmLabel: 'Verwijder', danger: true })) && run(() => api.deleteAttachment(a), 'Bonnetje verwijderd')}
                      className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-white shadow border border-gray-200 text-gray-700 font-bold"
                      aria-label="Bonnetje verwijderen"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              {pending.map((p, i) => (
                <div key={p.url} className="relative">
                  <img src={p.url} alt="Nieuw bonnetje" className="aspect-square rounded-xl w-full object-cover" />
                  <button
                    onClick={() => setPending((xs) => xs.filter((_, j) => j !== i))}
                    className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-white shadow border border-gray-200 text-gray-700 font-bold"
                    aria-label="Bonnetje weghalen"
                  >
                    ×
                  </button>
                </div>
              ))}
              {!readOnly && (
                <>
                  <PhotoButton
                    camera
                    className="aspect-square rounded-xl border-2 border-dashed border-gray-300 text-gray-600 text-sm font-semibold flex flex-col items-center justify-center gap-0.5 active:bg-gray-100"
                    onPick={addPhoto}
                  >
                    <span className="text-2xl" aria-hidden>📷</span>
                    Maak foto
                  </PhotoButton>
                  <PhotoButton
                    className="aspect-square rounded-xl border-2 border-dashed border-gray-300 text-gray-600 text-sm font-semibold flex flex-col items-center justify-center gap-0.5 active:bg-gray-100"
                    onPick={addPhoto}
                  >
                    <span className="text-2xl" aria-hidden>🖼️</span>
                    Galerij
                  </PhotoButton>
                </>
              )}
            </div>
            {readOnly && !existing?.attachments.length && <p className="text-sm text-gray-500">Geen bonnetjes.</p>}
          </div>
        )}

        {existing && <Reactions tx={existing} />}



        {existing && (
          <div className="flex gap-2 mt-6">
            <Button kind="ghost" className="flex-1" onClick={() => navigate(`/lijst/${list.id}/nieuw?van=${existing.id}`)}>
              Dupliceren
            </Button>
            {!readOnly && (
              <Button kind="danger" className="flex-1" onClick={remove}>
                Verwijderen
              </Button>
            )}
          </div>
        )}
        {existing && (
          <p className="text-xs text-gray-500 mt-4 text-center">
            Toegevoegd door {player(existing.created_by)?.name ?? 'onbekend'}
            {existing.updated_at !== existing.created_at && <> · gewijzigd door {player(existing.updated_by)?.name ?? 'onbekend'}</>}
          </p>
        )}
      </Page>

      <Lightbox path={viewing} alt="Bonnetje" onClose={() => setViewing(null)} />

      {/* opslaan onderin, binnen bereik van je duim; met de reden als het nog niet kan */}
      {!readOnly && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-gray-100" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
            <p className={`flex-1 text-sm leading-tight ${error ? 'text-min font-semibold' : 'text-gray-600'}`} aria-live="polite">
              {error ?? (total > 0 ? <>Totaal <b className="text-gray-900">{euro(total)}</b></> : '')}
            </p>
            <Button onClick={save} disabled={!!error || busy} className="min-w-[8rem]">
              {busy ? 'Even geduld…' : existing ? 'Opslaan' : 'Toevoegen'}
            </Button>
          </div>
        </div>
      )}
    </>
  )
}

function PersonPicker({ order, value, onChange, disabled }: { order: string[]; value: string; onChange: (id: string) => void; disabled?: string }) {
  const { player } = useApp()
  return (
    // raster: tot 5 naast elkaar, daarna een nieuwe rij (geen scrollbalk)
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(5, Math.max(order.length, 3))}, minmax(0, 1fr))` }}>
      {order.map((id) => (
        <button
          key={id}
          type="button"
          disabled={id === disabled}
          onClick={() => onChange(id)}
          aria-pressed={id === value}
          className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 border ${id === disabled ? 'opacity-30' : ''} ${id === value ? 'border-primary bg-primary-light/70' : 'border-transparent bg-white'}`}
        >
          <Avatar player={player(id)} size={36} />
          <span className="text-xs font-semibold truncate max-w-full">{player(id)?.name}</span>
        </button>
      ))}
    </div>
  )
}

function SplitControl({
  method,
  id,
  inputs,
  set,
  remaining,
}: {
  method: SplitMethod
  id: string
  inputs: Inputs
  set: <K extends keyof Inputs>(k: K, id: string, v: Inputs[K][string]) => void
  remaining: number
}) {
  if (method === 'equal') {
    const on = inputs.equal[id] > 0
    return (
      // hele vlak van 44px is tikbaar; het vinkje zelf is kleiner
      <button type="button" role="checkbox" aria-checked={on} onClick={() => set('equal', id, on ? 0 : 1)} className="w-11 h-11 flex items-center justify-center" aria-label="Doet mee">
        <span className={`w-7 h-7 rounded-lg border-2 font-bold flex items-center justify-center ${on ? 'bg-primary border-primary text-white' : 'border-gray-400 text-transparent'}`}>✓</span>
      </button>
    )
  }
  if (method === 'shares') {
    const v = inputs.shares[id] ?? 0
    const step = (d: number) => set('shares', id, Math.max(0, Math.round((v + d) * 2) / 2))
    return (
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => step(-0.5)} className="w-10 h-10 rounded-full bg-gray-100 font-bold text-lg active:bg-gray-200" aria-label="Half deel minder">
          −
        </button>
        <span className="w-9 text-center font-bold tabular-nums" aria-live="polite">×{String(v).replace('.', ',')}</span>
        <button type="button" onClick={() => step(0.5)} className="w-10 h-10 rounded-full bg-gray-100 font-bold text-lg active:bg-gray-200" aria-label="Half deel meer">
          +
        </button>
      </div>
    )
  }
  if (method === 'exact') {
    const cur = evalAmount(inputs.exact[id] ?? '') ?? 0
    return (
      <div className="flex items-center gap-1">
        {remaining > 0 && (
          <button type="button" onClick={() => set('exact', id, centsToInput(cur + remaining))} className="text-xs font-bold text-primary bg-primary-light rounded-lg px-2 min-h-[36px]" aria-label="Geef het restbedrag aan deze persoon">
            +rest
          </button>
        )}
        <input
          value={inputs.exact[id] ?? ''}
          onChange={(e) => set('exact', id, e.target.value)}
          inputMode="decimal"
          placeholder="0,00"
          aria-label="Bedrag voor deze persoon"
          className="w-20 border border-gray-300 rounded-lg px-2 py-2 text-right text-sm tabular-nums"
        />
      </div>
    )
  }
  return (
    <div className="flex items-center gap-1">
      <input
        value={inputs.percent[id] ?? ''}
        onChange={(e) => set('percent', id, e.target.value)}
        inputMode="decimal"
        placeholder="0"
        aria-label="Percentage voor deze persoon"
        className="w-14 border border-gray-300 rounded-lg px-2 py-2 text-right text-sm tabular-nums"
      />
      <span className="text-sm text-gray-500">%</span>
    </div>
  )
}

function SplitFooter({ method, total, result, weights }: { method: SplitMethod; total: number; result: ReturnType<typeof split>; weights: Record<string, number> }) {
  if (total <= 0) return null
  if (method === 'exact') {
    const rem = !result.ok && 'remaining' in result ? result.remaining ?? 0 : 0
    return (
      <p className={`text-sm mt-2 font-semibold ${rem === 0 ? 'text-plus' : 'text-min'}`}>
        {rem === 0 ? '✓ Precies verdeeld' : rem > 0 ? `Nog te verdelen: ${euro(rem)}` : `${euro(-rem)} te veel verdeeld`}
      </p>
    )
  }
  if (method === 'percent') {
    const sum = Object.values(weights).reduce((a, b) => a + b, 0)
    const ok = Math.round(sum * 100) === 10000
    return <p className={`text-sm mt-2 font-semibold ${ok ? 'text-plus' : 'text-min'}`}>Totaal {fmtPct(sum)}{ok ? ' ✓' : ` · ${result.ok ? '' : result.error}`}</p>
  }
  const n = result.shares.length
  return n ? <p className="text-sm mt-2 text-gray-500">Verdeeld over {n} {n === 1 ? 'persoon' : 'personen'}</p> : null
}

// Emoji-reacties onder een transactie (ook op verrekende transacties)
function Reactions({ tx }: { tx: Transaction }) {
  const { api, run, me, name } = useApp()
  return (
    <div className="mt-6">
      <Label>Reacties</Label>
      <div className="flex flex-wrap gap-1.5">
        {REACTIONS.map((e) => {
          const who = tx.reactions.filter((r) => r.emoji === e)
          const mine = !!me && who.some((r) => r.player_id === me.id)
          return (
            <button
              key={e}
              type="button"
              disabled={!me}
              onClick={() => run(() => api.setReaction(tx.id, e, !mine))}
              aria-pressed={mine}
              aria-label={`${e} ${who.length ? `van ${who.map((r) => name(r.player_id)).join(', ')}` : ''}`}
              title={who.map((r) => name(r.player_id)).join(', ')}
              className={`rounded-full px-3 min-h-[40px] border text-lg ${mine ? 'bg-primary-light border-primary' : 'bg-white border-gray-200'} disabled:opacity-50`}
            >
              {e}
              {who.length > 0 && <span className="text-sm font-bold text-gray-700 ml-1 tabular-nums">{who.length}</span>}
            </button>
          )
        })}
      </div>
      {tx.reactions.length > 0 && (
        <p className="text-xs text-gray-500 mt-1.5">
          {[...new Set(tx.reactions.map((r) => r.player_id))].map((id) => `${name(id)} ${tx.reactions.filter((r) => r.player_id === id).map((r) => r.emoji).join('')}`).join(' · ')}
        </p>
      )}
    </div>
  )
}
