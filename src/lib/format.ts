/** Everything that turns a value into the string you read on screen. */

const money = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
})

export function formatPrice(value: number | null | undefined): string {
  return money.format(value ?? 0)
}

/** What was typed into a number field, read the way it was meant: `12,50`
 *  and `12.50` are the same price, as they are anywhere in the Netherlands.
 *  With both marks in it (`1.234,50`, `1,234.50`) the last one is the decimal
 *  point and the other only groups thousands. Empty or unreadable is null. */
export function parseDecimal(input: string): number | null {
  const text = input.trim().replace(/\s/g, '')
  if (!text) return null
  const point = Math.max(text.lastIndexOf(','), text.lastIndexOf('.'))
  const normalized =
    point === -1
      ? text
      : `${text.slice(0, point).replace(/[.,]/g, '')}.${text.slice(point + 1)}`
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(normalized)) return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

/** `parseDecimal` for a price or a pot, neither of which is ever below zero. */
export function parseAmount(input: string): number | null {
  const value = parseDecimal(input)
  return value !== null && value >= 0 ? value : null
}

/** A stored price put back into the form the way it is written here, with a
 *  decimal comma and both cents: `12.5` comes back as `12,50`. */
export function priceInputValue(value: number | null): string {
  return value === null ? '' : value.toFixed(2).replace('.', ',')
}

export function formatPotSize(cm: number | null): string {
  return cm === null ? '—' : `${cm} cm`
}

/** `Alocasia reginula 'Ninja' albo` from the separate fields — the one place
 *  that puts them back together, so they never get joined two different ways
 *  in two different screens.
 *
 *  A cross stands where the epithet would: `Anthurium papillilaminum ×
 *  crystallinum`. Put a cultivar on top of one and the parentage goes in
 *  brackets — `Anthurium (papillilaminum × crystallinum) 'Dark Mama'` — which
 *  is how that plant is written, and says the quoted name is a selection out
 *  of the cross rather than another parent in it.
 *
 *  The variegation is the only part that stays unquoted, and it trails the
 *  cultivar even when there is no cultivar to trail: `Monstera deliciosa albo`
 *  is how that plant is written and sold. */
export function formatSpecies(plant: SpeciesFields): string {
  const { latin, rest } = speciesParts(plant)
  return [latin, rest].filter(Boolean).join(' ')
}

/** The same name in its two halves, because they are set differently: genus
 *  and epithet are Latin and lean, a cultivar and its variegation stand up. */
export function speciesParts({ genus, species, cross = '', cultivar, variegation = '' }: SpeciesFields): SpeciesParts {
  const epithet = cross ? (cultivar ? `(${cross})` : cross) : species
  return {
    latin: [genus, epithet].filter(Boolean).join(' '),
    rest: [cultivar && `'${cultivar}'`, variegation].filter(Boolean).join(' '),
  }
}

export type SpeciesParts = { latin: string; rest: string }

export type SpeciesFields = {
  genus: string
  species: string
  /** Wins over `species` if some imported record carries both. */
  cross?: string
  cultivar: string
  variegation?: string
}

/** The same name with the genus taken off the front: `deliciosa 'Thai
 *  Constellation'`, `papillilaminum × crystallinum`, `'Birkin'`.
 *
 *  Written as `formatSpecies` minus one field rather than as a second joining
 *  of the same parts, because the parts are joined in exactly one place and
 *  this is not a second one. A plant identified no further than its genus has
 *  nothing left to show and returns the empty string — the name alone, with no
 *  filler under it.
 *
 *  Only ever used under a label that is already saying the genus. */
export function formatEpithet(plant: {
  species: string
  cross?: string
  cultivar: string
  variegation?: string
}): string {
  return formatSpecies({ ...plant, genus: '' })
}

/** A lone `x` between the parents becomes `×`, so one collection is not spelled
 *  two ways and a search for either character finds both. Applied as you type,
 *  which it can be because the swap is one character for one and leaves the
 *  caret where it was. Never touches the `x` inside a word. */
export function normalizeCross(value: string): string {
  return value.replace(/(^|\s)[xX](?=\s|$)/g, '$1×')
}

/** `I`, `II`, `III` … Used by the name generator so a cutting reads as the next
 *  in its line, and nowhere else. Above 39 it gives up and returns the number,
 *  which is the right moment to stop pretending this is a Roman inscription. */
export function toRoman(value: number): string {
  if (value < 1 || value > 39) return String(value)

  const tens = ['', 'X', 'XX', 'XXX']
  const ones = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

  return `${tens[Math.floor(value / 10)] ?? ''}${ones[value % 10] ?? ''}`
}

export function fromRoman(value: string): number | null {
  const numerals: Record<string, number> = { I: 1, V: 5, X: 10 }
  if (!/^[IVX]+$/.test(value)) return null

  let total = 0
  for (let i = 0; i < value.length; i += 1) {
    const current = numerals[value[i] as string] ?? 0
    const next = numerals[value[i + 1] as string] ?? 0
    total += next > current ? -current : current
  }
  return total
}

const LABELS: Record<string, string> = {
  hydro: 'Hydro',
  'passive-hydro': 'Passive hydro',
  soil: 'Soil',
  active: 'Active',
  dormant: 'Dormant',
  died: 'Died',
  'given-away': 'Given away',
  cutting: 'Cutting',
  corm: 'Corm',
  division: 'Division',
  seed: 'Seed',
  nursery: 'Nursery',
  shop: 'Shop',
  trade: 'Trade',
  'own-cutting': 'Own cutting',
  gift: 'Gift',
  water: 'Water',
  repot: 'Repot',
  leaf: 'New leaf',
  bloom: 'Blooming',
  note: 'Note',
  drain: 'Pot emptied',
  location: 'Place',
  medium: 'Medium',
}

/** The single place an enum value becomes English. */
export function label(value: string): string {
  return LABELS[value] ?? value
}

/** Plural without the "1 plants" tell. */
export function plural(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}
