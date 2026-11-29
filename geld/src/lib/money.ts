// Bedragen tonen en invoeren. Intern altijd hele centen.

const fmt = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })

export function euro(cents: number): string {
  return fmt.format(cents / 100)
}

// Met teken: +€ 12,50 / −€ 3,00 (voor saldi)
export function euroSigned(cents: number): string {
  if (cents === 0) return euro(0)
  return `${cents > 0 ? '+' : '−'}${euro(Math.abs(cents))}`
}

// Eén getal zoals een Nederlander het typt: "12,50", "12.50", "1.250,50", "€ 8"
function parseNumber(raw: string): number | null {
  let s = raw.replace(/[€\s]/g, '')
  if (!s) return null
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.') // 1.250,50
  else s = s.replace(',', '.')
  if (!/^\d*\.?\d*$/.test(s) || s === '.') return null
  return Number(s)
}

// Rekenmachine in het bedragveld: "12,50+8,20", "3×4,50", "(10+5)/2".
// Geeft centen terug, of null als het geen geldige som is.
export function evalAmount(input: string): number | null {
  const src = input.replace(/×|x|X|\*/g, '*').replace(/÷|:/g, '/').replace(/−|–/g, '-')
  // opsplitsen in getallen, operatoren en haakjes
  const tokens = src.match(/[\d.,€\s]+|[+\-*/()]/g)
  if (!tokens || tokens.join('') !== src) return null
  const parts = tokens.map((t) => t.trim()).filter((t) => t !== '')
  let pos = 0

  // recursieve afdaling: expr = term (('+'|'-') term)*, term = factor (('*'|'/') factor)*
  const factor = (): number | null => {
    const t = parts[pos]
    if (t === '(') {
      pos++
      const v = expr()
      if (parts[pos] !== ')') return null
      pos++
      return v
    }
    if (t === '-') {
      pos++
      const v = factor()
      return v === null ? null : -v
    }
    if (t === undefined || '+-*/()'.includes(t)) return null
    pos++
    return parseNumber(t)
  }
  const term = (): number | null => {
    let v = factor()
    while (v !== null && (parts[pos] === '*' || parts[pos] === '/')) {
      const op = parts[pos++]
      const r = factor()
      if (r === null) return null
      if (op === '/' && r === 0) return null
      v = op === '*' ? v * r : v / r
    }
    return v
  }
  const expr = (): number | null => {
    let v = term()
    while (v !== null && (parts[pos] === '+' || parts[pos] === '-')) {
      const op = parts[pos++]
      const r = term()
      if (r === null) return null
      v = op === '+' ? v + r : v - r
    }
    return v
  }

  const value = expr()
  if (value === null || pos !== parts.length || !Number.isFinite(value)) return null
  return Math.round(value * 100)
}

// Staat er een som in (en niet alleen één getal)?
export function isExpression(input: string): boolean {
  return /\d\s*[+\-*/×x÷−–]\s*[\d(]/.test(input)
}

// Centen terug naar invoertekst: 1250 -> "12,50"
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}
