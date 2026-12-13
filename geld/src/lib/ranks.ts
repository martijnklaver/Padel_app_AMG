// Rangen bij "Wie moet er betalen?": wie het laagst staat is altijd de Zwerver,
// wie het hoogst staat de Big Spender; de rest krijgt een titel naar hoe diep hij in
// de min staat (of dat hij in de plus staat).

export type Rank = { key: 'zwerver' | 'bank' | 'bijstand' | 'krap' | 'netjes' | 'spaarvarken' | 'quitte'; label: string; icon: string }

const R: Record<Rank['key'], Rank> = {
  zwerver: { key: 'zwerver', label: 'Zwerver', icon: '🧔' },
  bank: { key: 'bank', label: 'Big Spender', icon: '🎩' },
  bijstand: { key: 'bijstand', label: 'Bijstandsgeval', icon: '🥫' },
  krap: { key: 'krap', label: 'Krap bij kas', icon: '🪙' },
  netjes: { key: 'netjes', label: 'Netjes', icon: '👔' },
  spaarvarken: { key: 'spaarvarken', label: 'Spaarvarken', icon: '🐷' },
  quitte: { key: 'quitte', label: 'Quitte', icon: '🤝' },
}

// order: spelers van laag naar hoog saldo (zoals op het scherm)
export function ranks(order: string[], bal: Record<string, number>): Record<string, Rank> {
  const out: Record<string, Rank> = {}
  const lowest = order[0]
  const highest = order[order.length - 1]
  for (const id of order) {
    const v = bal[id] ?? 0
    if (id === lowest && v < 0) out[id] = R.zwerver
    else if (id === highest && v > 0) out[id] = R.bank
    else if (v === 0) out[id] = R.quitte
    else if (v > 0) out[id] = R.spaarvarken
    else if (v <= -5000) out[id] = R.bijstand // € 50 of meer in de min
    else if (v <= -1000) out[id] = R.krap // € 10 – € 50
    else out[id] = R.netjes // minder dan € 10
  }
  return out
}
