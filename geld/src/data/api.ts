// Eén vaste set functies voor de schermen. Daarachter zit Supabase, of in de
// demo-modus (alleen lokaal, ?demo) een nep-database in de browser.

import type {
  Activity,
  List,
  PlannedPayment,
  Player,
  Settlement,
  Template,
  Transaction,
  TransactionDraft,
} from '../lib/types'

export type Snapshot = {
  players: Player[]
  lists: List[]
  transactions: Transaction[]
  settlements: Settlement[]
  templates: Template[]
}

export interface Api {
  me(): Promise<Player | null>
  loadAll(): Promise<Snapshot>
  activity(listId: string): Promise<Activity[]>
  createList(name: string, emoji: string, participantIds: string[]): Promise<string>
  updateList(id: string, name: string, emoji: string, archived: boolean, participantIds: string[]): Promise<void>
  saveTransaction(draft: TransactionDraft): Promise<string>
  deleteTransaction(id: string): Promise<void>
  settle(listId: string, payments: PlannedPayment[]): Promise<string>
  undoSettlement(id: string): Promise<void>
  setPaid(paymentId: string, paid: boolean): Promise<void>
  saveTemplate(t: Omit<Template, 'id'>): Promise<void>
  deleteTemplate(id: string): Promise<void>
  // wordt aangeroepen als iemand anders iets wijzigt
  subscribe(onChange: () => void): () => void
}
