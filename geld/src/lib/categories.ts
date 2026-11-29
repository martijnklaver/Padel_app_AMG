// Categorieën: zes vaste standaardcategorieën plus eigen categorieën per lijst.
import type { Category } from './types'

export type CategoryInfo = { key: string; name: string; icon: string; color: string }

// Kleuren: gevalideerd kleurenpalet (ook goed te onderscheiden bij kleurenblindheid),
// in vaste volgorde per categorie. Een categorie houdt altijd dezelfde kleur.
export const DEFAULT_CATEGORIES: CategoryInfo[] = [
  { key: 'eten', name: 'Dinertjes & Drankjes', icon: '🍻', color: '#2a78d6' },
  { key: 'padel', name: 'Padel & Play', icon: '🎾', color: '#eb6834' },
  { key: 'vakantie', name: 'Vakantie & Vervoer', icon: '✈️', color: '#1baf7a' },
  { key: 'cadeau', name: "Kado's & Kaartjes", icon: '🎁', color: '#eda100' },
  { key: 'boodschappen', name: 'Boodschappen & Bites', icon: '🛒', color: '#e87ba4' },
  { key: 'overig', name: 'Overig & Ongein', icon: '📦', color: '#008300' },
]
// eigen categorieën: nog twee kleuren; daarna grijs (in de grafiek samen als 'Overige')
const CUSTOM_COLORS = ['#6250d6', '#e34948']
export const FOLDED_COLOR = '#94a3b8'
export const UNCATEGORIZED: CategoryInfo = { key: '', name: 'Geen categorie', icon: '🧾', color: '#d1d5db' }

// Oudere categorieën (van vóór de zes van nu) vallen onder hun nieuwe opvolger,
// zodat bestaande transacties niets hoeven te veranderen in de database.
const RENAMED: Record<string, string> = { uitjes: 'padel', vervoer: 'vakantie', verblijf: 'vakantie' }
export const canonicalCategory = (key: string | null): string | null => (key ? RENAMED[key] ?? key : key)

// alle categorieën die in een lijst te kiezen zijn
export function categoriesFor(listId: string, custom: Category[]): CategoryInfo[] {
  const own = custom
    .filter((c) => c.list_id === listId)
    .map((c, i) => ({ key: c.id, name: c.name, icon: c.icon, color: CUSTOM_COLORS[i] ?? FOLDED_COLOR }))
  return [...DEFAULT_CATEGORIES, ...own]
}

export function categoryInfo(key: string | null, all: CategoryInfo[]): CategoryInfo {
  const k = canonicalCategory(key)
  if (!k) return UNCATEGORIZED
  return all.find((c) => c.key === k) ?? UNCATEGORIZED
}

// Raad de categorie uit de omschrijving (alleen als voorstel bij een nieuwe uitgave)
const HINTS: [RegExp, string][] = [
  [/padel|baan|ballen|racket|tennis|squash|bowl|kart|escape|spel|game/i, 'padel'],
  [/cadeau|kado|kadootje|verjaardag|bloemen|kaart(je)?\b|felicit/i, 'cadeau'],
  [/vakantie|weekend|hotel|airbnb|huisje|camping|overnacht|vlucht|tank|benzine|diesel|parkeer|parkeren|trein|\bns\b|taxi|uber|\btol\b|\bbus\b/i, 'vakantie'],
  [/boodschap|supermarkt|albert|jumbo|lidl|aldi|delhaize|colruyt|\bah\b|chips|snack/i, 'boodschappen'],
  [/eten|diner|lunch|ontbijt|brood|pizza|friet|restaurant|bier|pils|wijn|drank|borrel|caf[eé]|koffie|kroeg|ronde|sushi|burger/i, 'eten'],
]
export function guessCategory(description: string): string | null {
  for (const [re, key] of HINTS) if (re.test(description)) return key
  return null
}
