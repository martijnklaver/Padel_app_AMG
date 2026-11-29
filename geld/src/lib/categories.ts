// Categorieën: zes vaste standaardcategorieën plus eigen categorieën per lijst.
import type { Category } from './types'

export type CategoryInfo = { key: string; name: string; icon: string; color: string }

// Kleuren: gevalideerd kleurenpalet (ook goed te onderscheiden bij kleurenblindheid),
// in vaste volgorde per categorie. Een categorie houdt altijd dezelfde kleur.
export const DEFAULT_CATEGORIES: CategoryInfo[] = [
  { key: 'boodschappen', name: 'Boodschappen', icon: '🛒', color: '#2a78d6' },
  { key: 'eten', name: 'Eten & drinken', icon: '🍻', color: '#eb6834' },
  { key: 'vervoer', name: 'Vervoer', icon: '🚗', color: '#1baf7a' },
  { key: 'verblijf', name: 'Verblijf', icon: '🏠', color: '#eda100' },
  { key: 'uitjes', name: 'Uitjes', icon: '🎳', color: '#e87ba4' },
  { key: 'overig', name: 'Overig', icon: '📦', color: '#008300' },
]
// eigen categorieën: nog twee kleuren; daarna grijs (in de grafiek samen als 'Overige')
const CUSTOM_COLORS = ['#6250d6', '#e34948']
export const FOLDED_COLOR = '#94a3b8'
export const UNCATEGORIZED: CategoryInfo = { key: '', name: 'Geen categorie', icon: '🧾', color: '#d1d5db' }

// alle categorieën die in een lijst te kiezen zijn
export function categoriesFor(listId: string, custom: Category[]): CategoryInfo[] {
  const own = custom
    .filter((c) => c.list_id === listId)
    .map((c, i) => ({ key: c.id, name: c.name, icon: c.icon, color: CUSTOM_COLORS[i] ?? FOLDED_COLOR }))
  return [...DEFAULT_CATEGORIES, ...own]
}

export function categoryInfo(key: string | null, all: CategoryInfo[]): CategoryInfo {
  if (!key) return UNCATEGORIZED
  return all.find((c) => c.key === key) ?? UNCATEGORIZED
}

// Raad de categorie uit de omschrijving (alleen als voorstel bij een nieuwe uitgave)
const HINTS: [RegExp, string][] = [
  [/boodschap|supermarkt|albert|jumbo|lidl|aldi|delhaize|colruyt|\bah\b/i, 'boodschappen'],
  [/eten|diner|lunch|ontbijt|brood|pizza|friet|snack|restaurant|bier|wijn|drank|borrel|caf[eé]|koffie/i, 'eten'],
  [/tank|benzine|diesel|parkeer|parkeren|trein|\bns\b|taxi|uber|\btol\b|vlucht|\bbus\b/i, 'vervoer'],
  [/huis|hotel|airbnb|camping|overnacht|nacht/i, 'verblijf'],
  [/baan|padel|bowl|kajak|kart|museum|ticket|festival|bioscoop|escape|uitje|activiteit/i, 'uitjes'],
]
export function guessCategory(description: string): string | null {
  for (const [re, key] of HINTS) if (re.test(description)) return key
  return null
}
