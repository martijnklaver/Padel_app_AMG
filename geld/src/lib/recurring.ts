// Datums van terugkerende transacties. Keer n valt op start + n × interval
// (dus niet "vorige + 1 maand"), zodat de 31e in februari de 28e wordt en in
// maart weer de 31e. Zelfde regel als geld_run_recurring in de database.

const pad = (n: number) => String(n).padStart(2, '0')
const fmt = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

export function occurrence(start: string, every: 'week' | 'month', n: number): string {
  const [y, m, d] = start.split('-').map(Number)
  if (every === 'week') {
    const dt = new Date(Date.UTC(y, m - 1, d + 7 * n))
    return fmt(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
  }
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
  return fmt(ny, nm, Math.min(d, last))
}

// alle datums die aan de beurt zijn (t/m vandaag), vanaf keer "runs"
export function dueDates(start: string, every: 'week' | 'month', runs: number, today: string, max = 60): string[] {
  const out: string[] = []
  for (let n = runs; out.length < max; n++) {
    const d = occurrence(start, every, n)
    if (d > today) break
    out.push(d)
  }
  return out
}

export const EVERY_LABEL = { week: 'Elke week', month: 'Elke maand' } as const
