import { createClient } from '@supabase/supabase-js'
import { AUTH_OPTIONS } from '../../../shared/authStorage'
import type { Api, Snapshot } from './api'
import type { List, Settlement, Transaction } from '../lib/types'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, AUTH_OPTIONS)

// Supabase-fout -> leesbare fout (de database geeft al Nederlandse meldingen)
function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T // zonder fout is er altijd data (behalve bij maybeSingle)
}

type ListRow = Omit<List, 'participant_ids'> & { geld_participants: { player_id: string; position: number }[] }
type TxRow = Omit<Transaction, 'shares'> & { geld_shares: Transaction['shares'] }
type SettlementRow = Omit<Settlement, 'payments'> & { geld_payments: Settlement['payments'] }

export const supabaseApi: Api = {
  async me() {
    const { data } = await supabase.auth.getSession()
    const uid = data.session?.user.id
    if (!uid) return null
    return check(await supabase.from('players').select('id, name, avatar_url, user_id').eq('user_id', uid).maybeSingle()) ?? null
  },

  async loadAll(): Promise<Snapshot> {
    const [players, lists, txs, settlements, templates] = await Promise.all([
      supabase.from('players').select('id, name, avatar_url, user_id').order('name'),
      supabase.from('geld_lists').select('*, geld_participants(player_id, position)').order('created_at', { ascending: false }),
      supabase.from('geld_transactions').select('*, geld_shares(player_id, amount_cents, weight)').order('date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('geld_settlements').select('*, geld_payments(*)').order('created_at', { ascending: false }),
      supabase.from('geld_templates').select('*').order('created_at'),
    ])
    return {
      players: check(players),
      lists: (check(lists) as ListRow[]).map(({ geld_participants, ...l }) => ({
        ...l,
        participant_ids: [...geld_participants].sort((a, b) => a.position - b.position).map((p) => p.player_id),
      })),
      transactions: (check(txs) as TxRow[]).map(({ geld_shares, ...t }) => ({
        ...t,
        shares: geld_shares.map((s) => ({ ...s, weight: Number(s.weight) })),
      })),
      settlements: (check(settlements) as SettlementRow[]).map(({ geld_payments, ...s }) => ({ ...s, payments: geld_payments })),
      templates: check(templates),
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

  async saveTransaction(draft) {
    return check(await supabase.rpc('geld_save_transaction', { p: draft }))
  },

  async deleteTransaction(id) {
    check(await supabase.rpc('geld_delete_transaction', { p_id: id }))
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

  subscribe(onChange) {
    const tables = ['geld_lists', 'geld_participants', 'geld_transactions', 'geld_shares', 'geld_settlements', 'geld_payments', 'geld_templates']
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
