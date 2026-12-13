import { describe, expect, it } from 'vitest'
import { dueDates, occurrence } from './recurring'
import { EMPTY_FILTER, isFiltering, matches } from './filter'
import { transactionsCsv } from './export'
import { categoriesFor, categoryInfo, guessCategory, UNCATEGORIZED } from './categories'
import type { List, Transaction } from './types'

function tx(p: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(36), list_id: 'l', type: 'expense', description: '', amount_cents: 0, date: '2026-11-30',
    payer_id: 'kay', to_id: null, method: 'equal', note: null, category: null, settlement_id: null, shares: [],
    attachments: [], reactions: [], created_by: null, updated_by: null, created_at: '', updated_at: '', ...p,
  }
}
const names: Record<string, string> = { kay: 'Kay', neil: 'Neil', joep: 'Joep' }
const nameOf = (id: string) => names[id] ?? id

describe('terugkerende datums', () => {
  it('elke week', () => {
    expect(occurrence('2026-11-24', 'week', 0)).toBe('2026-11-24')
    expect(occurrence('2026-11-24', 'week', 1)).toBe('2026-12-01')
    expect(occurrence('2026-12-29', 'week', 1)).toBe('2027-01-05')
  })
  it('elke maand: de 31e wordt de laatste dag van kortere maanden, en daarna weer de 31e', () => {
    expect(occurrence('2026-01-31', 'month', 1)).toBe('2026-02-28')
    expect(occurrence('2028-01-31', 'month', 1)).toBe('2028-02-29') // schrikkeljaar
    expect(occurrence('2026-01-31', 'month', 2)).toBe('2026-03-31')
    expect(occurrence('2026-11-15', 'month', 2)).toBe('2027-01-15')
  })
  it('haalt achterstand in tot en met vandaag', () => {
    expect(dueDates('2026-11-01', 'week', 1, '2026-11-29')).toEqual(['2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29'])
    expect(dueDates('2026-11-24', 'week', 1, '2026-11-29')).toEqual([])
  })
  it('maakt er nooit meer dan het maximum per keer', () => {
    expect(dueDates('2000-01-01', 'week', 0, '2026-11-29', 60)).toHaveLength(60)
  })
})

describe('zoeken en filteren', () => {
  const t = tx({
    description: 'Lunch in Bouillon', amount_cents: 8235, payer_id: 'neil', category: 'eten', date: '2026-11-22',
    shares: [{ player_id: 'kay', amount_cents: 4118, weight: 1 }, { player_id: 'neil', amount_cents: 4117, weight: 1 }],
  })
  it('zonder filter is er niets actief', () => {
    expect(isFiltering(EMPTY_FILTER)).toBe(false)
    expect(isFiltering({ ...EMPTY_FILTER, text: '  ' })).toBe(false)
  })
  it('op tekst, zonder hoofdletters of accenten, en op naam', () => {
    expect(matches(t, { ...EMPTY_FILTER, text: 'bouillon' }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, text: 'lunch neil' }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, text: 'diner' }, nameOf)).toBe(false)
    expect(matches(tx({ description: 'Café' }), { ...EMPTY_FILTER, text: 'cafe' }, nameOf)).toBe(true)
  })
  it('op bedrag', () => {
    expect(matches(t, { ...EMPTY_FILTER, text: '82,3' }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, text: '82' }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, text: '83' }, nameOf)).toBe(false)
  })
  it('op categorie, deelnemer en periode', () => {
    expect(matches(t, { ...EMPTY_FILTER, categories: ['eten'] }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, categories: ['vakantie'] }, nameOf)).toBe(false)
    expect(matches(tx({ category: null }), { ...EMPTY_FILTER, categories: [''] }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, people: ['kay'] }, nameOf)).toBe(true) // deelt mee
    expect(matches(t, { ...EMPTY_FILTER, people: ['joep'] }, nameOf)).toBe(false)
    expect(matches(t, { ...EMPTY_FILTER, from: '2026-11-22', to: '2026-11-22' }, nameOf)).toBe(true)
    expect(matches(t, { ...EMPTY_FILTER, from: '2026-11-23' }, nameOf)).toBe(false)
  })
})

describe('CSV-export', () => {
  const list: List = {
    id: 'l', name: 'Test', emoji: '💶', archived: false, created_by: null, created_at: '', participant_ids: ['kay', 'neil'],
    cover_path: null, coin_cents: null, coin_name: null,
  }
  const csv = transactionsCsv(
    list,
    [
      tx({ description: 'Pizza; groot "extra"', amount_cents: 2001, payer_id: 'kay', category: 'eten', shares: [{ player_id: 'kay', amount_cents: 1001, weight: 1 }, { player_id: 'neil', amount_cents: 1000, weight: 1 }] }),
      tx({ type: 'income', description: 'Borg', amount_cents: 1000, payer_id: 'neil', shares: [{ player_id: 'kay', amount_cents: 500, weight: 1 }, { player_id: 'neil', amount_cents: 500, weight: 1 }] }),
    ],
    nameOf,
    (k) => (k === 'eten' ? 'Eten & drinken' : '')
  )
  const lines = csv.replace('﻿', '').split('\r\n')
  it('kop met een kolom per deelnemer', () => {
    expect(lines[0]).toBe('Datum;Soort;Omschrijving;Categorie;Bedrag;Betaald door;Naar;Aandeel Kay;Aandeel Neil;Verrekend;Notitie')
  })
  it('komma als decimaalteken, puntkomma en aanhalingstekens netjes ingepakt, inkomst negatief', () => {
    expect(lines[1]).toBe('2026-11-30;Uitgave;"Pizza; groot ""extra""";Eten & drinken;20,01;Kay;;10,01;10,00;nee;')
    expect(lines[2]).toBe('2026-11-30;Inkomst;Borg;;-10,00;Neil;;-5,00;-5,00;nee;')
  })
  it('saldi onderaan tellen op tot 0', () => {
    const saldo = lines[lines.length - 1].split(';')
    expect(saldo[6]).toBe('Saldo open periode')
    // Kay: betaalde 20,01 − aandeel 10,01 + deel van de borg 5,00 = +15,00
    // Neil: aandeel −10,00, ontving de borg −10,00, deel van de borg +5,00 = −15,00
    expect(saldo.slice(7, 9)).toEqual(['15,00', '-15,00'])
  })
})

describe('categorieën', () => {
  it('raadt de categorie uit de omschrijving', () => {
    expect(guessCategory('Boodschappen Jumbo')).toBe('boodschappen')
    expect(guessCategory('Tanken heen')).toBe('vakantie')
    expect(guessCategory('Huisje Durbuy')).toBe('vakantie')
    expect(guessCategory('Baanhuur')).toBe('padel')
    expect(guessCategory('Padel 29-3')).toBe('padel')
    expect(guessCategory('Pils en bruin fruit')).toBe('eten')
    expect(guessCategory('Cadeau voor Kay')).toBe('cadeau')
    expect(guessCategory('Iets anders')).toBe(null)
  })
  it('oude categorieën vallen onder hun opvolger, ook bij filteren', () => {
    const all = categoriesFor('l', [])
    expect(categoryInfo('uitjes', all).name).toBe('Padel & Play')
    expect(categoryInfo('vervoer', all).key).toBe('vakantie')
    expect(categoryInfo('verblijf', all).key).toBe('vakantie')
    expect(categoryInfo('eten', all).name).toBe('Dinertjes & Drankjes')
    expect(matches(tx({ category: 'uitjes' }), { ...EMPTY_FILTER, categories: ['padel'] }, nameOf)).toBe(true)
    expect(all).toHaveLength(6) // geen eigen categorieën: precies de zes standaard
  })
  it('eigen categorieën van een lijst komen na de standaard; onbekend = geen categorie', () => {
    const all = categoriesFor('l', [{ id: 'c1', list_id: 'l', name: 'Merch', icon: '👕' }, { id: 'c2', list_id: 'x', name: 'Ander', icon: '🏷️' }])
    expect(all.map((c) => c.key).slice(-2)).toEqual(['overig', 'c1'])
    expect(categoryInfo('c1', all).name).toBe('Merch')
    expect(categoryInfo('weg', all)).toBe(UNCATEGORIZED)
  })
})

import { byRecent, mostRecentList } from './recent'

describe('startlijst', () => {
  const L = (id: string, created_at: string, archived = false): List => ({
    id, name: id, emoji: '💶', archived, created_by: null, created_at, participant_ids: [], cover_path: null, coin_cents: null, coin_name: null,
  })
  const lists = [L('oud', '2026-01-01'), L('nieuw', '2026-11-01'), L('archief', '2026-11-20', true)]
  it('zonder transacties: de nieuwste actieve lijst', () => {
    expect(mostRecentList(lists, [], [])?.id).toBe('nieuw')
  })
  it('een nieuwe of gewijzigde transactie maakt een oude lijst weer de recentste', () => {
    expect(mostRecentList(lists, [tx({ list_id: 'oud', created_at: '2026-11-28T10:00:00Z' })], [])?.id).toBe('oud')
    expect(mostRecentList(lists, [tx({ list_id: 'oud', created_at: '2026-02-01', updated_at: '2026-11-29T08:00:00Z' })], [])?.id).toBe('oud')
  })
  it('gearchiveerde lijsten nooit als start, wel in de volgorde', () => {
    const t = [tx({ list_id: 'archief', created_at: '2026-11-29T09:00:00Z' })]
    expect(mostRecentList(lists, t, [])?.id).toBe('nieuw')
    expect(byRecent(lists, t, []).map((l) => l.id)).toEqual(['archief', 'nieuw', 'oud'])
  })
  it('geen actieve lijsten: geen start', () => {
    expect(mostRecentList([L('a', '2026-01-01', true)], [], [])).toBeNull()
  })
})

import { ranks } from './ranks'

describe('rangen bij wie moet er betalen', () => {
  it('laagste is altijd de Zwerver, hoogste Big Spender, de rest naar diepte', () => {
    const bal = { a: -900, b: -6000, c: -2500, d: 0, e: 1200, f: 8200 }
    const order = Object.keys(bal).sort((x, y) => bal[x as keyof typeof bal] - bal[y as keyof typeof bal])
    const r = ranks(order, bal)
    expect(r.b.label).toBe('Zwerver') // laagste, ook al zou hij Bijstandsgeval zijn
    expect(r.f.label).toBe('Big Spender')
    expect(r.c.label).toBe('Krap bij kas')
    expect(r.a.label).toBe('Netjes')
    expect(r.d.label).toBe('Quitte')
    expect(r.e.label).toBe('Spaarvarken')
  })
  it('ook bij weinig min is de laagste de Zwerver; bij iedereen quitte niemand', () => {
    expect(ranks(['a', 'b'], { a: -300, b: 300 }).a.label).toBe('Zwerver')
    const q = ranks(['a', 'b'], { a: 0, b: 0 })
    expect(q.a.label).toBe('Quitte')
    expect(q.b.label).toBe('Quitte')
  })
  it('Bijstandsgeval vanaf € 50 in de min (als je niet de laagste bent)', () => {
    const r = ranks(['a', 'b', 'c'], { a: -9000, b: -5000, c: 14000 })
    expect(r.b.label).toBe('Bijstandsgeval')
  })
})
