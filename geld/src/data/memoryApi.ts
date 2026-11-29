// Demo-modus: dezelfde functies als de Supabase-koppeling, maar met nep-data in
// de browser (localStorage). Volgt dezelfde regels als de databasefuncties.

import type { Api, Snapshot } from './api'
import type { Activity, Transaction } from '../lib/types'
import { DEMO_ME, demoSeed } from './seed'
import { balances } from '../lib/balance'
import { euro } from '../lib/money'
import { dueDates, occurrence } from '../lib/recurring'

const KEY = 'geld-demo-v2'
const FILES = 'geld-demo-files-v2' // foto's als data-URL, per pad
const listeners = new Set<() => void>()

type Store = Snapshot & { activity: Activity[] }

function load(): Store {
  const raw = localStorage.getItem(KEY)
  if (raw) {
    // oudere demo-data aanvullen met velden die er later bij kwamen
    const s = JSON.parse(raw) as Store
    s.categories ??= []
    s.recurring ??= []
    s.lists.forEach((l) => Object.assign(l, { cover_path: l.cover_path ?? null, coin_cents: l.coin_cents ?? null, coin_name: l.coin_name ?? null }))
    s.transactions.forEach((t) => Object.assign(t, { category: t.category ?? null, attachments: t.attachments ?? [], reactions: t.reactions ?? [] }))
    return s
  }
  const s = { ...demoSeed(), activity: [] }
  localStorage.setItem(KEY, JSON.stringify(s))
  return s
}
let db = load()

function commit() {
  localStorage.setItem(KEY, JSON.stringify(db))
  setTimeout(() => listeners.forEach((l) => l()), 0)
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2))
const now = () => new Date().toISOString()
const log = (list_id: string, action: string, summary: string) =>
  db.activity.unshift({ id: uid(), list_id, actor_id: DEMO_ME, action, summary, created_at: now() })
const desc = (t: { description: string }) => t.description || 'zonder omschrijving'
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

// foto's in de demo: als data-URL in localStorage (de opslag van de browser)
function files(): Record<string, string> {
  return JSON.parse(localStorage.getItem(FILES) ?? '{}')
}
function storeFile(path: string, dataUrl: string) {
  const f = files()
  f[path] = dataUrl
  try {
    localStorage.setItem(FILES, JSON.stringify(f))
  } catch {
    throw new Error('De demo-opslag in je browser is vol; verwijder eerst een paar foto\'s')
  }
}
function removeFiles(paths: string[]) {
  const f = files()
  paths.forEach((p) => delete f[p])
  localStorage.setItem(FILES, JSON.stringify(f))
}
const toDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(new Error('Foto lezen lukt niet'))
    r.readAsDataURL(b)
  })
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function resetDemo() {
  localStorage.removeItem(FILES)
  localStorage.removeItem(KEY)
  db = load()
  commit()
}

export const memoryApi: Api = {
  async me() {
    return db.players.find((p) => p.id === DEMO_ME) ?? null
  },
  async loadAll() {
    const { activity: _a, ...rest } = db
    return clone(rest)
  },
  async activity(listId) {
    return clone(db.activity.filter((a) => a.list_id === listId))
  },
  async createList(name, emoji, participantIds) {
    if (participantIds.length < 2) throw new Error('Kies minstens twee deelnemers')
    const id = uid()
    db.lists.unshift({ id, name: name.trim(), emoji: emoji || '💶', archived: false, created_by: DEMO_ME, created_at: now(), participant_ids: participantIds, cover_path: null, coin_cents: null, coin_name: null })
    log(id, 'list', 'maakte de lijst aan')
    commit()
    return id
  },
  async updateList(id, name, emoji, archived, participantIds) {
    const l = db.lists.find((x) => x.id === id)
    if (!l) throw new Error('Lijst niet gevonden')
    if (participantIds.length < 2) throw new Error('Een lijst heeft minstens twee deelnemers')
    const removed = l.participant_ids.filter((p) => !participantIds.includes(p))
    const used = removed.filter((p) =>
      db.transactions.some((t) => t.list_id === id && (t.payer_id === p || t.to_id === p || t.shares.some((s) => s.player_id === p)))
    )
    if (used.length) {
      const names = used.map((p) => db.players.find((x) => x.id === p)?.name).join(', ')
      throw new Error(`${names} kan niet uit de lijst: komt voor in transacties`)
    }
    const wasArchived = l.archived
    Object.assign(l, { name: name.trim(), emoji: emoji || '💶', archived, participant_ids: participantIds })
    log(id, 'list', wasArchived !== archived ? (archived ? 'archiveerde de lijst' : 'haalde de lijst uit het archief') : 'wijzigde de lijst')
    commit()
  },
  async saveTransaction(d) {
    const l = db.lists.find((x) => x.id === d.list_id)
    if (!l) throw new Error('Lijst niet gevonden')
    const shares = d.type === 'transfer' ? [] : d.shares
    const sum = shares.reduce((a, s) => a + s.amount_cents, 0)
    if (d.type !== 'transfer' && sum !== d.amount_cents) throw new Error(`De verdeling (${euro(sum)}) klopt niet met het bedrag (${euro(d.amount_cents)})`)
    const people = [d.payer_id, ...(d.type === 'transfer' && d.to_id ? [d.to_id] : []), ...shares.map((s) => s.player_id)]
    if (people.some((p) => !l.participant_ids.includes(p))) throw new Error('Iemand in deze transactie is geen deelnemer van de lijst')
    const base = { ...d, shares, to_id: d.type === 'transfer' ? d.to_id : null, category: d.type === 'transfer' ? null : d.category || null }
    if (!d.id) {
      const t: Transaction = {
        ...base, id: uid(), settlement_id: null, attachments: [], reactions: [],
        created_by: DEMO_ME, updated_by: DEMO_ME, created_at: now(), updated_at: now(),
      }
      db.transactions.unshift(t)
      log(d.list_id, 'add', `voegde "${desc(d)}" toe (${euro(d.amount_cents)})`)
      commit()
      return t.id
    }
    const i = db.transactions.findIndex((t) => t.id === d.id)
    if (i < 0) throw new Error('Transactie niet gevonden')
    if (db.transactions[i].settlement_id) throw new Error('Deze transactie is al verrekend')
    db.transactions[i] = { ...db.transactions[i], ...base, id: d.id, updated_by: DEMO_ME, updated_at: now() }
    log(d.list_id, 'edit', `wijzigde "${desc(d)}" (${euro(d.amount_cents)})`)
    commit()
    return d.id
  },
  async deleteTransaction(id) {
    const t = db.transactions.find((x) => x.id === id)
    if (!t) return
    if (t.settlement_id) throw new Error('Deze transactie is al verrekend')
    removeFiles(t.attachments.map((a) => a.path))
    db.transactions = db.transactions.filter((x) => x.id !== id)
    log(t.list_id, 'delete', `verwijderde "${desc(t)}" (${euro(t.amount_cents)})`)
    commit()
  },
  async settle(listId, payments) {
    const open = db.transactions.filter((t) => t.list_id === listId && !t.settlement_id)
    if (!open.length) throw new Error('Er is niets te verrekenen')
    const l = db.lists.find((x) => x.id === listId)!
    const after = balances(open, l.participant_ids)
    payments.forEach((p) => {
      after[p.from_id] += p.amount_cents
      after[p.to_id] -= p.amount_cents
    })
    if (Object.values(after).some((v) => v !== 0)) throw new Error('Het betaalplan klopt niet meer; ververs de pagina en probeer opnieuw')
    const id = uid()
    db.settlements.unshift({
      id, list_id: listId, created_by: DEMO_ME, created_at: now(),
      payments: payments.map((p) => ({ id: uid(), settlement_id: id, ...p, paid_at: null, paid_by: null })),
    })
    open.forEach((t) => (t.settlement_id = id))
    log(listId, 'settle', `verrekende de lijst (${payments.length} betaling${payments.length === 1 ? '' : 'en'})`)
    commit()
    return id
  },
  async undoSettlement(id) {
    const s = db.settlements.find((x) => x.id === id)
    if (!s) return
    if (s.payments.some((p) => p.paid_at)) throw new Error('Er is al een betaling als betaald gemarkeerd')
    db.transactions.forEach((t) => {
      if (t.settlement_id === id) t.settlement_id = null
    })
    db.settlements = db.settlements.filter((x) => x.id !== id)
    log(s.list_id, 'settle', 'draaide een verrekening terug')
    commit()
  },
  async setPaid(paymentId, paid) {
    const s = db.settlements.find((x) => x.payments.some((p) => p.id === paymentId))
    const p = s?.payments.find((x) => x.id === paymentId)
    if (!s || !p) throw new Error('Betaling niet gevonden')
    p.paid_at = paid ? now() : null
    p.paid_by = paid ? DEMO_ME : null
    const name = (id: string) => db.players.find((x) => x.id === id)?.name
    log(s.list_id, 'paid', `${paid ? 'markeerde als betaald' : 'zette terug op open'}: ${name(p.from_id)} → ${name(p.to_id)} (${euro(p.amount_cents)})`)
    commit()
  },
  async saveTemplate(t) {
    db.templates.push({ ...t, id: uid() })
    commit()
  },
  async deleteTemplate(id) {
    db.templates = db.templates.filter((t) => t.id !== id)
    commit()
  },
  async setCoin(listId, coinCents, coinName) {
    const l = db.lists.find((x) => x.id === listId)
    if (!l) throw new Error('Lijst niet gevonden')
    if (coinCents !== null && !(coinCents > 0)) throw new Error('Een munt moet meer dan € 0 waard zijn')
    l.coin_cents = coinCents
    l.coin_name = coinCents ? coinName?.trim() || 'munt' : null
    commit()
  },
  async setCover(listId, image) {
    const l = db.lists.find((x) => x.id === listId)
    if (!l) throw new Error('Lijst niet gevonden')
    if (l.cover_path) removeFiles([l.cover_path])
    l.cover_path = null
    if (image) {
      const path = `omslag/${listId}/${uid()}.jpg`
      storeFile(path, await toDataUrl(image))
      l.cover_path = path
    }
    commit()
  },
  async saveCategory(c) {
    if (!c.name.trim()) throw new Error('Geef de categorie een naam')
    db.categories.push({ ...c, name: c.name.trim(), id: uid() })
    commit()
  },
  async deleteCategory(id) {
    db.transactions.forEach((t) => {
      if (t.category === id) t.category = null
    })
    db.categories = db.categories.filter((c) => c.id !== id)
    commit()
  },
  async addAttachment(tx, image) {
    const t = db.transactions.find((x) => x.id === tx.id)
    if (!t) throw new Error('Transactie niet gevonden')
    const path = `bon/${tx.list_id}/${tx.id}/${uid()}.jpg`
    storeFile(path, await toDataUrl(image))
    t.attachments.push({ id: uid(), transaction_id: tx.id, path, created_by: DEMO_ME, created_at: now() })
    commit()
  },
  async deleteAttachment(a) {
    const t = db.transactions.find((x) => x.id === a.transaction_id)
    if (t) t.attachments = t.attachments.filter((x) => x.id !== a.id)
    removeFiles([a.path])
    commit()
  },
  async fileUrls(paths) {
    const f = files()
    return Object.fromEntries(paths.filter((p) => f[p]).map((p) => [p, f[p]]))
  },
  async setReaction(transactionId, emoji, on) {
    const t = db.transactions.find((x) => x.id === transactionId)
    if (!t) throw new Error('Transactie niet gevonden')
    t.reactions = t.reactions.filter((r) => !(r.player_id === DEMO_ME && r.emoji === emoji))
    if (on) t.reactions.push({ transaction_id: transactionId, player_id: DEMO_ME, emoji })
    commit()
  },
  async saveRecurring(r) {
    db.recurring.push({ ...r, id: uid(), active: true, created_by: DEMO_ME })
    commit()
  },
  async setRecurringActive(id, active) {
    const r = db.recurring.find((x) => x.id === id)
    if (r) r.active = active
    commit()
  },
  async deleteRecurring(id) {
    db.recurring = db.recurring.filter((x) => x.id !== id)
    commit()
  },
  async runRecurring() {
    let made = 0
    for (const r of db.recurring) {
      const l = db.lists.find((x) => x.id === r.list_id)
      if (!r.active || !l || l.archived || r.next_date > today()) continue
      try {
        for (const date of dueDates(r.start_date, r.every, r.runs, today())) {
          await memoryApi.saveTransaction({ ...r.tx, list_id: r.list_id, date })
          made++
          r.runs++
        }
        r.next_date = occurrence(r.start_date, r.every, r.runs)
      } catch (e) {
        r.active = false
        log(r.list_id, 'recurring', `terugkerende "${r.tx.description || 'transactie'}" gepauzeerd: ${e instanceof Error ? e.message : e}`)
      }
    }
    if (made) commit()
    return made
  },
  subscribe(onChange) {
    listeners.add(onChange)
    return () => {
      listeners.delete(onChange)
    }
  },
}
