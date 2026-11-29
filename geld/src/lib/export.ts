// Export naar CSV (opent in Excel, Numbers en Google Sheets)
import type { List, Transaction } from './types'
import { balances } from './balance'

const TYPE_NL = { expense: 'Uitgave', income: 'Inkomst', transfer: 'Overboeking' }

// Puntkomma als scheidingsteken en komma als decimaalteken: zo opent Excel het
// in Nederland direct goed. Getallen zijn centen.
const cell = (v: string | number) => {
  const s = typeof v === 'number' ? (v / 100).toFixed(2).replace('.', ',') : v
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const row = (cells: (string | number)[]) => cells.map(cell).join(';')

export function transactionsCsv(
  list: List,
  txs: Transaction[],
  name: (id: string) => string,
  category: (key: string | null) => string
): string {
  const people = list.participant_ids
  const head = ['Datum', 'Soort', 'Omschrijving', 'Categorie', 'Bedrag', 'Betaald door', 'Naar', ...people.map((p) => `Aandeel ${name(p)}`), 'Verrekend', 'Notitie']
  const lines = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
    .map((t) =>
      row([
        t.date,
        TYPE_NL[t.type],
        t.description,
        t.type === 'transfer' ? '' : category(t.category),
        t.type === 'income' ? -t.amount_cents : t.amount_cents,
        name(t.payer_id),
        t.to_id ? name(t.to_id) : '',
        ...people.map((p) => {
          const s = t.shares.find((x) => x.player_id === p)?.amount_cents ?? 0
          return t.type === 'income' ? -s : s
        }),
        t.settlement_id ? 'ja' : 'nee',
        t.note ?? '',
      ])
    )
  // saldi van de lopende periode onderaan
  const open = balances(txs.filter((t) => !t.settlement_id), people)
  const saldo = ['', '', '', '', '', '', 'Saldo open periode', ...people.map((p) => open[p] ?? 0), '', '']
  // BOM zodat Excel het euroteken en accenten goed leest
  return '﻿' + [row(head), ...lines, '', row(saldo)].join('\r\n')
}

export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const safeFilename = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-') || 'lijst'
