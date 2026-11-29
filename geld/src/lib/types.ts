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
  cover_path: string | null // omslagfoto (pad in de opslag)
  coin_cents: number | null // munt-modus: waarde van één munt, null = uit
  coin_name: string | null // bv. "munt" of "bonnetje"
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
  category: string | null // sleutel van een standaardcategorie of id van een eigen categorie
  settlement_id: string | null // gevuld = verrekend en vastgezet
  shares: Share[]
  attachments: Attachment[]
  reactions: Reaction[]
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

export type Attachment = {
  id: string
  transaction_id: string
  path: string // bestand in de opslag
  created_by: string | null
  created_at: string
}

export type Reaction = { transaction_id: string; player_id: string; emoji: string }

// Eigen categorie van een lijst (de standaardcategorieën staan in lib/categories)
export type Category = { id: string; list_id: string; name: string; icon: string }

// Terugkerende transactie: wordt elke week/maand automatisch aangemaakt
export type Recurring = {
  id: string
  list_id: string
  every: 'week' | 'month'
  start_date: string
  runs: number
  next_date: string
  tx: Omit<TransactionDraft, 'id' | 'date'>
  active: boolean
  created_by: string | null
}

// Wat het scherm opslaat; id leeg = nieuw
export type TransactionDraft = Omit<
  Transaction,
  'id' | 'settlement_id' | 'attachments' | 'reactions' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at'
> & { id?: string }

export type PlannedPayment = { from_id: string; to_id: string; amount_cents: number }
