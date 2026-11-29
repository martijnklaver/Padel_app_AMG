// Alle bedragen zijn hele centen (integers). Nooit met euro-kommagetallen rekenen.

export type Player = {
  id: string
  name: string
  avatar_url: string | null
  user_id: string | null
}

export type List = {
  id: string
  name: string
  emoji: string
  archived: boolean
  created_by: string | null
  created_at: string
  participant_ids: string[] // spelers in deze lijst (vaste volgorde)
}

// Uitgave: één betaler, verdeeld. Inkomst: één ontvanger, verdeeld (negatieve
// uitgave, bv. borg terug). Overboeking: payer_id betaalt to_id direct terug.
export type TxType = 'expense' | 'income' | 'transfer'
export type SplitMethod = 'equal' | 'shares' | 'exact' | 'percent'

export type Share = {
  player_id: string
  amount_cents: number // uitgerekend aandeel
  weight: number // invoer: 1/0 (gelijk), delen, centen (bedragen) of procent
}

export type Transaction = {
  id: string
  list_id: string
  type: TxType
  description: string
  amount_cents: number
  date: string // JJJJ-MM-DD
  payer_id: string
  to_id: string | null // alleen bij overboeking
  method: SplitMethod
  note: string | null
  settlement_id: string | null // gevuld = verrekend en vastgezet
  shares: Share[]
  created_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

export type Payment = {
  id: string
  settlement_id: string
  from_id: string
  to_id: string
  amount_cents: number
  paid_at: string | null
  paid_by: string | null
}

export type Settlement = {
  id: string
  list_id: string
  created_by: string | null
  created_at: string
  payments: Payment[]
}

export type Template = {
  id: string
  list_id: string
  name: string
  method: Exclude<SplitMethod, 'exact'>
  weights: Record<string, number>
}

export type Activity = {
  id: string
  list_id: string
  actor_id: string | null
  action: string
  summary: string
  created_at: string
}

// Wat het scherm opslaat; id leeg = nieuw
export type TransactionDraft = Omit<
  Transaction,
  'id' | 'settlement_id' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at'
> & { id?: string }

export type PlannedPayment = { from_id: string; to_id: string; amount_cents: number }
