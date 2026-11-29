import { createClient } from '@supabase/supabase-js'
import { AUTH_OPTIONS } from '../../../shared/authStorage'
import type { Api, Snapshot } from './api'
import type { List, Settlement, Transaction } from '../lib/types'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, AUTH_OPTIONS)

const BUCKET = 'geld'

// Supabase-fout -> leesbare fout (de database geeft al Nederlandse meldingen)
function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T // zonder fout is er altijd data (behalve bij maybeSingle)
}

type ListRow = Omit<List, 'participant_ids'> & { geld_participants: { player_id: string; position: number }[] }
type TxRow = Omit<Transaction, 'shares' | 'attachments' | 'reactions'> & {
  geld_shares: Transaction['shares']
  geld_attachments: Transaction['attachments']
  geld_reactions: Transaction['reactions']
}
type SettlementRow = Omit<Settlement, 'payments'> & { geld_payments: Settlement['payments'] }

const uid = () => crypto.randomUUID()

// de speler van het ingelogde account (voor reacties en wie een foto toevoegde)
let mePromise: Promise<string | null> | null = null
async function myPlayerId(): Promise<string | null> {
  mePromise ??= (async () => {
    const { data } = await supabase.auth.getSession()
    const id = data.session?.user.id
    if (!id) return null
    const { data: p } = await supabase.from('players').select('id').eq('user_id', id).maybeSingle()
    return p?.id ?? null
  })()
  return mePromise
}

async function upload(path: string, image: Blob) {
  check(await supabase.storage.from(BUCKET).upload(path, image, { contentType: 'image/jpeg', upsert: false }))
}

// tijdelijke adressen blijven een uur geldig; zolang hergebruiken
const urlCache = new Map<string, { url: string; until: number }>()

export const supabaseApi: Api = {
  async me() {
    const { data } = await supabase.auth.getSession()
    const id = data.session?.user.id
    if (!id) return null
    return check(await supabase.from('players').select('id, name, avatar_url, user_id').eq('user_id', id).maybeSingle()) ?? null
  },

  async loadAll(): Promise<Snapshot> {
    const [players, lists, txs, settlements, templates, categories, recurring] = await Promise.all([
      supabase.from('players').select('id, name, avatar_url, user_id').order('name'),
      supabase.from('geld_lists').select('*, geld_participants(player_id, position)').order('created_at', { ascending: false }),
      supabase
        .from('geld_transactions')
        .select('*, geld_shares(player_id, amount_cents, weight), geld_attachments(*), geld_reactions(transaction_id, player_id, emoji)')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('geld_settlements').select('*, geld_payments(*)').order('created_at', { ascending: false }),
      supabase.from('geld_templates').select('*').order('created_at'),
      supabase.from('geld_categories').select('id, list_id, name, icon').order('created_at'),
      supabase.from('geld_recurring').select('*').order('created_at'),
    ])
    return {
      players: check(players),
      lists: (check(lists) as ListRow[]).map(({ geld_participants, ...l }) => ({
        ...l,
        participant_ids: [...geld_participants].sort((a, b) => a.position - b.position).map((p) => p.player_id),
      })),
      transactions: (check(txs) as TxRow[]).map(({ geld_shares, geld_attachments, geld_reactions, ...t }) => ({
        ...t,
        shares: geld_shares.map((s) => ({ ...s, weight: Number(s.weight) })),
        attachments: [...geld_attachments].sort((a, b) => a.created_at.localeCompare(b.created_at)),
        reactions: geld_reactions,
      })),
      settlements: (check(settlements) as SettlementRow[]).map(({ geld_payments, ...s }) => ({ ...s, payments: geld_payments })),
      templates: check(templates),
      categories: check(categories),
      recurring: check(recurring),
    }
  },

  async activity(listId) {
    return check(await supabase.from('geld_activity').select('*').eq('list_id', listId).order('created_at', { ascending: false }).limit(100))
  },

  async createList(name, emoji, participantIds) {
    return check(await supabase.rpc('geld_create_list', { p_name: name, p_emoji: emoji, p_participants: participantIds }))
  },

  async updateList(id, name, emoji, archived, participantIds) {
    check(await supabase.rpc('geld_update_list', { p_id: id, p_name: name, p_emoji: emoji, p_archived: archived, p_participants: participantIds }))
  },

  async setCoin(listId, coinCents, coinName) {
    check(await supabase.from('geld_lists').update({ coin_cents: coinCents, coin_name: coinCents ? coinName?.trim() || 'munt' : null }).eq('id', listId))
  },

  async setCover(listId, image) {
    const { data: old } = await supabase.from('geld_lists').select('cover_path').eq('id', listId).single()
    let path: string | null = null
    if (image) {
      path = `omslag/${listId}/${uid()}.jpg`
      await upload(path, image)
    }
    check(await supabase.from('geld_lists').update({ cover_path: path }).eq('id', listId))
    if (old?.cover_path) await supabase.storage.from(BUCKET).remove([old.cover_path])
  },

  async saveTransaction(draft) {
    return check(await supabase.rpc('geld_save_transaction', { p: draft }))
  },

  async deleteTransaction(id) {
    // eerst de bonnetjes uit de opslag; de rijen verdwijnen met de transactie mee
    const files = check(await supabase.from('geld_attachments').select('path').eq('transaction_id', id)) as { path: string }[]
    check(await supabase.rpc('geld_delete_transaction', { p_id: id }))
    if (files.length) await supabase.storage.from(BUCKET).remove(files.map((f) => f.path))
  },

  async settle(listId, payments) {
    return check(await supabase.rpc('geld_settle', { p_list: listId, p_payments: payments }))
  },

  async undoSettlement(id) {
    check(await supabase.rpc('geld_undo_settlement', { p_id: id }))
  },

  async setPaid(paymentId, paid) {
    check(await supabase.rpc('geld_set_paid', { p_id: paymentId, p_paid: paid }))
  },

  async saveTemplate(t) {
    check(await supabase.from('geld_templates').insert(t))
  },

  async deleteTemplate(id) {
    check(await supabase.from('geld_templates').delete().eq('id', id))
  },

  async saveCategory(c) {
    check(await supabase.from('geld_categories').insert({ ...c, name: c.name.trim() }))
  },

  async deleteCategory(id) {
    // transacties met deze categorie vallen terug op "geen categorie"
    check(await supabase.from('geld_transactions').update({ category: null }).eq('category', id))
    check(await supabase.from('geld_categories').delete().eq('id', id))
  },

  async addAttachment(tx, image) {
    const path = `bon/${tx.list_id}/${tx.id}/${uid()}.jpg`
    await upload(path, image)
    check(await supabase.from('geld_attachments').insert({ transaction_id: tx.id, path, created_by: await myPlayerId() }))
  },

  async deleteAttachment(a) {
    check(await supabase.from('geld_attachments').delete().eq('id', a.id))
    await supabase.storage.from(BUCKET).remove([a.path])
  },

  async fileUrls(paths) {
    const now = Date.now()
    const out: Record<string, string> = {}
    const missing = paths.filter((p) => {
      const c = urlCache.get(p)
      if (c && c.until > now) out[p] = c.url
      return !out[p]
    })
    if (missing.length) {
      const res = check(await supabase.storage.from(BUCKET).createSignedUrls(missing, 3600))
      res.forEach((r) => {
        if (r.signedUrl && r.path) {
          out[r.path] = r.signedUrl
          urlCache.set(r.path, { url: r.signedUrl, until: now + 50 * 60 * 1000 })
        }
      })
    }
    return out
  },

  async setReaction(transactionId, emoji, on) {
    const me = await myPlayerId()
    if (!me) throw new Error('Je account is nog niet aan een speler gekoppeld')
    if (on) check(await supabase.from('geld_reactions').upsert({ transaction_id: transactionId, player_id: me, emoji }))
    else check(await supabase.from('geld_reactions').delete().match({ transaction_id: transactionId, player_id: me, emoji }))
  },

  async saveRecurring(r) {
    check(await supabase.from('geld_recurring').insert({ ...r, created_by: await myPlayerId() }))
  },

  async setRecurringActive(id, active) {
    check(await supabase.from('geld_recurring').update({ active }).eq('id', id))
  },

  async deleteRecurring(id) {
    check(await supabase.from('geld_recurring').delete().eq('id', id))
  },

  async runRecurring() {
    return check(await supabase.rpc('geld_run_recurring')) as number
  },

  subscribe(onChange) {
    const tables = [
      'geld_lists', 'geld_participants', 'geld_transactions', 'geld_shares', 'geld_settlements', 'geld_payments',
      'geld_templates', 'geld_categories', 'geld_attachments', 'geld_reactions', 'geld_recurring',
    ]
    const channel = tables.reduce(
      (ch, table) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, onChange),
      supabase.channel('geld-all')
    )
    channel.subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  },
}
