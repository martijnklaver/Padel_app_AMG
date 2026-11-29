// Eén vaste set functies voor de schermen. Daarachter zit Supabase, of in de
// demo-modus (alleen lokaal, ?demo) een nep-database in de browser.

import type {
  Activity,
  Attachment,
  Category,
  List,
  PlannedPayment,
  Player,
  Recurring,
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
  categories: Category[]
  recurring: Recurring[]
}

export interface Api {
  me(): Promise<Player | null>
  loadAll(): Promise<Snapshot>
  activity(listId: string): Promise<Activity[]>
  createList(name: string, emoji: string, participantIds: string[]): Promise<string>
  updateList(id: string, name: string, emoji: string, archived: boolean, participantIds: string[]): Promise<void>
  // munt-modus aan/uit (coinCents null = uit)
  setCoin(listId: string, coinCents: number | null, coinName: string | null): Promise<void>
  // omslagfoto (null = weghalen)
  setCover(listId: string, image: Blob | null): Promise<void>
  saveTransaction(draft: TransactionDraft): Promise<string>
  deleteTransaction(id: string): Promise<void>
  settle(listId: string, payments: PlannedPayment[]): Promise<string>
  undoSettlement(id: string): Promise<void>
  setPaid(paymentId: string, paid: boolean): Promise<void>
  saveTemplate(t: Omit<Template, 'id'>): Promise<void>
  deleteTemplate(id: string): Promise<void>
  saveCategory(c: Omit<Category, 'id'>): Promise<void>
  deleteCategory(id: string): Promise<void>
  // bonnetjes
  addAttachment(tx: { id: string; list_id: string }, image: Blob): Promise<void>
  deleteAttachment(a: Attachment): Promise<void>
  // tijdelijke adressen om opgeslagen foto's te tonen (pad -> url)
  fileUrls(paths: string[]): Promise<Record<string, string>>
  setReaction(transactionId: string, emoji: string, on: boolean): Promise<void>
  saveRecurring(r: Omit<Recurring, 'id' | 'active' | 'created_by'>): Promise<void>
  setRecurringActive(id: string, active: boolean): Promise<void>
  deleteRecurring(id: string): Promise<void>
  // maakt terugkerende transacties aan die aan de beurt zijn; geeft het aantal terug
  runRecurring(): Promise<number>
  // wordt aangeroepen als iemand anders iets wijzigt
  subscribe(onChange: () => void): () => void
}
