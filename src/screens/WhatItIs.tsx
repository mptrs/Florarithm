/**
 * What a plant is, asked twice over.
 *
 * First as one question: you type any part of a name — genus, species,
 * cultivar, or what a shop calls it — and pick the plant from what comes up,
 * which fills in every field at once. Behind that, for the plant no list has,
 * the fields themselves.
 */

import { useState, type Dispatch, type SetStateAction } from 'react'
import { PlantArt } from '~/art/PlantArt'
import { isArchived, ownedPlants, wishlist } from '~/data/selectors'
import { useStore, type State } from '~/data/store'
import type { Plant } from '~/data/types'
import { formatSpecies, normalizeCross, plural } from '~/lib/format'
import { respell, searchTaxa, speciesOf, useLookup, type Taxon } from '~/lib/taxa'
import { Icon } from '~/ui/Icon'
import { ROW_FACE, ROW_SPECIES } from '~/ui/formRows'
import { PlantThumb } from '~/ui/plantPicture'
import { TextLink } from '~/ui/shelf'
import { plants as plantCount, SuggestField, type Usage } from '~/ui/suggest'
import { cn } from '~/lib/cn'

/** The species and the cross share one line: a × in it is what makes it a
 *  cross. The name on the plate is here because one save writes both. */
export type WhatItIs = {
  genus: string
  epithet: string
  cultivar: string
  variegation: string
  name: string
}

export const NOTHING: WhatItIs = { genus: '', epithet: '', cultivar: '', variegation: '', name: '' }

export function whatItIsOf(plant: Plant): WhatItIs {
  return {
    genus: plant.genus,
    epithet: plant.cross || plant.species,
    cultivar: plant.cultivar,
    variegation: plant.variegation,
    name: plant.name,
  }
}

/** A line with a × in it is a cross, and the species stays empty; without
 *  one it is a species. So a record can never be both. */
function splitEpithet(value: string): { species: string; cross: string } {
  const trimmed = value.trim()
  return trimmed.includes('×') ? { species: '', cross: trimmed } : { species: trimmed, cross: '' }
}

export function whatItIsDraft(what: WhatItIs) {
  return {
    genus: what.genus.trim(),
    ...splitEpithet(what.epithet),
    cultivar: what.cultivar.trim(),
    variegation: what.variegation.trim(),
  }
}

/** The plant as it would stand there, before there is a record of it. */
export function drawnFrom(what: WhatItIs): Plant {
  return {
    code: 'new',
    name: what.name,
    ...whatItIsDraft(what),
    locationId: null,
    system: 'hydro',
    potSize: null,
    mediumId: null,
    origin: { type: null, from: '', date: null, price: null },
    parent: null,
    status: 'active',
    wish: false,
    wishNote: '',
    createdAt: '',
    updatedAt: '',
  }
}

export const isBlank = (what: WhatItIs) => !what.genus.trim() && !what.epithet.trim() && !what.cultivar.trim()

// --- finding it ---------------------------------------------------------------

/**
 * What was typed into the one search line, as fields: the first word is the
 * genus, what stands in quotes the cultivar, the rest the species.
 */
export function readName(typed: string): Pick<WhatItIs, 'genus' | 'epithet' | 'cultivar'> {
  const quoted = typed.match(/['‘"]([^'’"]+)['’"]?/)
  const words = typed.replace(quoted?.[0] ?? '', ' ').trim().split(/\s+/)
  const [genus = '', ...rest] = words
  return {
    genus: genus.charAt(0).toUpperCase() + genus.slice(1),
    epithet: normalizeCross(rest.join(' ')),
    cultivar: quoted?.[1]?.trim() ?? '',
  }
}

type Found = { key: string; what: WhatItIs; say: string }

/** Every different plant on record that answers to all the words typed. */
function foundHere(state: State, query: string): Found[] {
  const plain = (text: string) => normalizeCross(text).toLowerCase().replace(/['‘’"]/g, '')
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []

  const owned = ownedPlants(state)
  const wishes = wishlist(state)
  const kinds = new Map<string, Plant[]>()
  for (const plant of state.plants) {
    const species = formatSpecies(plant)
    if (plant.deleted || !species) continue
    const text = `${plain(species)} ${plain(plant.name)}`
    if (!words.every((word) => text.includes(word))) continue
    const key = species.toLowerCase()
    kinds.set(key, [...(kinds.get(key) ?? []), plant])
  }

  return [...kinds]
    .map(([key, plants]) => {
      const here = plants.filter((plant) => owned.includes(plant) && !isArchived(plant))
      const wish = wishes.findIndex((plant) => plants.includes(plant))
      return {
        key,
        what: { ...whatItIsOf(plants[0]!), name: '' },
        say:
          here.length > 1
            ? `You have ${here.length}, ${here[0]!.name} and ${plural(here.length - 1, 'other')}`
            : here.length === 1
              ? `You have one, ${here[0]!.name}`
              : wish >= 0
                ? `On your wishlist, number ${wish + 1}`
                : `You had one, ${plants[0]!.name}`,
        first: key.startsWith(words[0]!),
      }
    })
    .sort((a, b) => Number(b.first) - Number(a.first) || a.key.localeCompare(b.key))
    .slice(0, 8)
}

export function FindWhat({
  onPick,
  onWrite,
}: {
  /** `whole` is false when only the genus is known and the rest is still to
   *  be written. */
  onPick: (what: WhatItIs, whole: boolean) => void
  /** Not on any list. With what was typed so far, if anything. */
  onWrite: (typed: string) => void
}) {
  const state = useStore()
  const [query, setQuery] = useState('')
  const { genus, epithet } = readName(query)
  const online = useOnlineNames(state.plants, genus, knownNames(state.plants, genus, epithet))

  const spelled = online.genusSpelling
  const rows: Found[] = [
    ...foundHere(state, query),
    ...(spelled
      ? [
          {
            key: `spelling ${spelled.genus}`,
            what: { ...NOTHING, genus: spelled.genus },
            say: spelled.count ? `Did you mean this? You have ${plural(spelled.count, 'plant')}` : 'Did you mean this?',
          },
        ]
      : []),
    ...online.taxa.map((taxon) => ({
      key: `outside ${taxon.genus} ${taxon.species}`,
      what: { ...NOTHING, genus: taxon.genus, epithet: taxon.species },
      say: [taxon.common, taxon.species ? 'from iNaturalist' : 'the genus, from iNaturalist']
        .filter(Boolean)
        .join(', '),
    })),
  ]
  const pick = (row: Found) => onPick(row.what, row.what.epithet !== '' || row.what.cultivar !== '')

  return (
    <div>
      <h2 className="pr-12 font-display text-[1.625rem] leading-8 font-bold">What is it?</h2>
      <div className={cn(ROW_FACE, 'mt-1')}>
        <Icon name="search" size={22} className="shrink-0" />
        <input
          autoFocus
          aria-label="Genus, species or cultivar"
          value={query}
          placeholder="Genus, species or cultivar"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            online.setGenusQuery(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !query.trim()) return
            event.preventDefault()
            if (rows[0]) pick(rows[0])
            else onWrite(query)
          }}
          className={cn('min-h-touch min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-faint', ROW_SPECIES)}
        />
      </div>

      <ul aria-label="Plants found">
        {rows.map((row) => (
          <li key={row.key} className="border-b border-line">
            <button
              type="button"
              onClick={() => pick(row)}
              className="grasp flex min-h-19 w-full items-center gap-4 py-1 text-left active:opacity-60 focus-visible:outline-2 focus-visible:outline-leaf"
            >
              <span className="found-stage">
                <PlantArt plant={drawnFrom(row.what)} width={46} />
              </span>
              <span className="min-w-0">
                <span className="block font-species text-[1.125rem] leading-[1.4rem] font-medium italic">
                  {formatSpecies(whatItIsDraft(row.what))}
                </span>
                <span className="block text-label text-ink-muted">{row.say}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <TextLink className="mt-2" onClick={() => onWrite(query)}>
        Not in the list? Write it yourself
      </TextLink>
    </div>
  )
}

// --- writing it -----------------------------------------------------------------

/**
 * What it is, written by hand: genus, species or cross, cultivar. Each row
 * still opens on the names already here, and on the ones from outside.
 */
export function WhatItIsFields({
  what,
  onChange,
  self,
}: {
  what: WhatItIs
  onChange: Dispatch<SetStateAction<WhatItIs>>
  /** The plant being edited: never offered as its own copy. */
  self?: string
}) {
  const state = useStore()
  const set = (patch: Partial<WhatItIs>) => 
    onChange((current) => ({ ...current, ...patch }))
  const { species, cross } = splitEpithet(what.epithet)
  const isCross = cross !== ''
  const known = knownNames(state.plants, what.genus, species)
  const online = useOnlineNames(state.plants, what.genus, known)
  /** The plant "What it is" was just copied from, and what the lines held
   *  before, so the copy can be taken back in one tap. */
  const [copied, setCopied] = useState<{ from: string; was: WhatItIs } | null>(
    null,
  )

  const copy = (source: Plant) => {
    setCopied({ from: source.name, was: what })
    onChange({
      ...what,
      genus: source.genus,
      epithet: source.cross || source.species,
      cultivar: source.cultivar,
      variegation: source.variegation,
    })
  }

  return (
    <div>
      {copied ? (
        <div className="flex items-center gap-3">
          <p className="flex-1 text-pretty">
            What it is, from <b className="font-semibold">{copied.from}</b>.
          </p>
          <TextLink
            onClick={() => {
              onChange({ ...copied.was, name: what.name })
              setCopied(null)
            }}
          >
            Undo
          </TextLink>
        </div>
      ) : null}

      <SuggestField
        face="row"
        species
        label="Genus"
        value={what.genus}
        onChange={(genus) => set({ genus })}
        placeholder="Monstera"
        onQuery={online.setGenusQuery}
        groups={[
          {
            label: 'Genus · fills in the genus',
            items: known.genera.map((usage) =>
              nameRow(usage, what.genus, true),
            ),
          },
          {
            label: 'A plant you have · fills in what it is',
            whileTyping: true,
            items: ownedPlants(state)
              .filter((plant) => plant.code !== self && plant.genus)
              .map((plant) => ({
                key: plant.code,
                value: plant.name,
                detail: formatSpecies(plant),
                detailItalic: true,
                meta: plant.code,
                leading: <PlantThumb plant={plant} />,
                search: `${formatSpecies(plant)} ${plant.code}`,
                onPick: () => copy(plant),
              })),
          },
          {
            label: 'iNaturalist · fills in what it is',
            whileTyping: true,
            items: online.taxa.map((taxon) => ({
              key: `${taxon.genus} ${taxon.species}`,
              value: taxon.species
                ? `${taxon.genus} ${taxon.species}`
                : taxon.genus,
              italic: true,
              detail: taxon.species ? taxon.common : 'Genus only',
              always: true,
              onPick: () =>
                set({
                  genus: taxon.genus,
                  ...(taxon.species ? { epithet: taxon.species } : {}),
                }),
            })),
          },
          {
            label: 'GBIF · did you mean',
            whileTyping: true,
            items: online.genusSpelling
              ? [
                  {
                    key: online.genusSpelling.genus,
                    value: online.genusSpelling.genus,
                    italic: true,
                    detail: online.genusSpelling.family,
                    meta: online.genusSpelling.count
                      ? plantCount(online.genusSpelling.count)
                      : undefined,
                    always: true,
                  },
                ]
              : [],
          },
        ]}
      />

      {/* One line for a species or a cross. A lone x between two parents
          becomes × as you type, and the × is what makes it a cross: the list
          then offers the crosses already here, and stops asking iNaturalist,
          which has none. */}
      <SuggestField
        face="row"
        species
        label={isCross ? 'Cross' : 'Species'}
        value={what.epithet}
        onChange={(epithet) => set({ epithet: normalizeCross(epithet) })}
        placeholder="or a × cross"
        onQuery={online.setSpeciesQuery}
        onOpen={online.lookForSpecies}
        groups={
          isCross
            ? [
                {
                  label: what.genus.trim()
                    ? `Crosses of ${what.genus.trim()}`
                    : 'Crosses',
                  items: known.crosses.map((usage) =>
                    nameRow(usage, what.epithet, false),
                  ),
                },
              ]
            : [
                {
                  label: what.genus.trim()
                    ? `Of ${what.genus.trim()}`
                    : 'Species',
                  items: known.species.map((usage) =>
                    nameRow(usage, species, true),
                  ),
                },
                {
                  label: 'iNaturalist · most seen first',
                  items: online.species.map((taxon) => ({
                    key: taxon.species,
                    value: taxon.species,
                    italic: true,
                    detail: taxon.common || undefined,
                    selected:
                      taxon.species.toLowerCase() === species.toLowerCase(),
                  })),
                },
                {
                  label: 'GBIF · did you mean',
                  whileTyping: true,
                  items: online.speciesSpelling
                    ? [
                        {
                          key: online.speciesSpelling,
                          value: online.speciesSpelling,
                          italic: true,
                          always: true,
                        },
                      ]
                    : [],
                },
              ]
        }
      />

      <SuggestField
        face="row"
        species
        label="Cultivar"
        value={what.cultivar}
        onChange={(cultivar) => set({ cultivar })}
        placeholder="if it has one"
        groups={[
          {
            label: 'Cultivar',
            items: known.cultivars.map((usage) => nameRow(usage, what.cultivar, false)),
          },
        ]}
      />
    </div>
  )
}

// --- names ------------------------------------------------------------------

/** The other plant in the collection already called `name`, ignoring case and
 *  surrounding spaces. `self` may keep its own. Wishes carry no name of their
 *  own yet, so they are left out on both sides. */
export function findNameClash(
  plants: readonly Plant[],
  name: string,
  self: string | undefined,
) {
  const wanted = name.trim().toLocaleLowerCase()
  if (!wanted) return undefined
  return plants.find(
    (plant) =>
      !plant.wish &&
      plant.code !== self &&
      plant.name.trim().toLocaleLowerCase() === wanted,
  )
}

/**
 * What the genus and species lists add from outside the collection: names
 * nobody here has used yet, from iNaturalist, and a spelling from GBIF when
 * what is typed matches nothing at all. Asked only about what is being typed,
 * never about a value a line opened holding, so opening a plant sends nothing.
 */
function useOnlineNames(
  plants: readonly Plant[],
  genus: string,
  known: ReturnType<typeof knownNames>,
) {
  const [genusQuery, setGenusQuery] = useState<string | null>(null)
  const [speciesQuery, setSpeciesQuery] = useState<string | null>(null)
  const [speciesWanted, setSpeciesWanted] = useState(false)

  const lower = (value: string) => value.trim().toLowerCase()
  const g = lower(genusQuery ?? '')
  const s = lower(speciesQuery ?? '')
  const ownGenera = new Set(known.genera.map((usage) => lower(usage.name)))
  const ownSpecies = new Set(known.species.map((usage) => lower(usage.name)))
  const owned = new Set(
    plants
      .filter((p) => !p.deleted && p.species)
      .map((p) => `${lower(p.genus)} ${lower(p.species)}`),
  )

  // Three letters before asking: "Mo" is half the plant kingdom.
  const found = useLookup(g.length >= 3 ? g : null, () => searchTaxa(g))
  const taxa = (found ?? []).filter((taxon: Taxon) =>
    taxon.species
      ? !owned.has(`${lower(taxon.genus)} ${lower(taxon.species)}`)
      : !ownGenera.has(lower(taxon.genus)),
  )

  // A typo is what nothing else starts like. Four letters, or every short
  // start is a typo.
  const unmatched =
    g.length >= 4 &&
    found?.length === 0 &&
    ![...ownGenera].some((name) => name.includes(g))
  const genusFix = useLookup(unmatched ? g : null, () => respell(g))
  const genusSpelling = genusFix
    ? {
        ...genusFix,
        count:
          known.genera.find(
            (usage) => lower(usage.name) === lower(genusFix.genus),
          )?.count ?? 0,
      }
    : null

  const forGenus = lower(genus)
  // Not while a cross is being written: iNaturalist has no crosses to give.
  const crossing = s.includes('×')
  const listed = useLookup(
    speciesWanted && forGenus && !crossing ? forGenus : null,
    () => speciesOf(forGenus),
  )
  const speciesList = (listed ?? []).filter(
    (taxon) => !ownSpecies.has(lower(taxon.species)),
  )

  const speciesUnmatched =
    forGenus !== '' &&
    !crossing &&
    s.length >= 4 &&
    listed !== undefined &&
    ![...ownSpecies, ...speciesList.map((taxon) => lower(taxon.species))].some(
      (name) => name.includes(s),
    )
  const speciesFix = useLookup(
    speciesUnmatched ? `${forGenus} ${s}` : null,
    () => respell(genus, s),
  )
  // Only a species of the genus already on the line: anything else would
  // quietly move the plant to another genus from the species line.
  const speciesSpelling =
    speciesFix && lower(speciesFix.genus) === forGenus && speciesFix.species
      ? speciesFix.species
      : null

  return {
    taxa,
    genusSpelling,
    species: speciesList,
    speciesSpelling,
    setGenusQuery,
    setSpeciesQuery,
    lookForSpecies: () => setSpeciesWanted(true),
  }
}

/**
 * The genera, species, crosses and cultivars already in the collection, for
 * the lists. Species and crosses are the typed genus's own, cultivars that
 * species's (or, with no species yet, the genus's), compared without case.
 * Plants no longer in the collection count: a name once spelled right is
 * still spelled right.
 */
function knownNames(plants: readonly Plant[], genus: string, species: string) {
  const same = (a: string, b: string) =>
    a.trim().toLowerCase() === b.trim().toLowerCase()
  const counted = (values: string[]): Usage[] => {
    const counts = new Map<string, number>()
    for (const value of values.map((v) => v.trim()).filter(Boolean)) {
      counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    return [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const live = plants.filter((p) => !p.deleted)
  const ofGenus = genus.trim() ? live.filter((p) => same(p.genus, genus)) : []
  const ofSpecies = species.trim()
    ? ofGenus.filter((p) => same(p.species, species))
    : ofGenus

  return {
    genera: counted(live.map((p) => p.genus)),
    species: counted(ofGenus.map((p) => p.species)),
    crosses: counted((ofGenus.length ? ofGenus : live).map((p) => p.cross)),
    cultivars: counted(ofSpecies.map((p) => p.cultivar)),
  }
}

/** A genus, species or cultivar on the list, with how many plants carry it. */
function nameRow(usage: Usage, current: string, italic: boolean) {
  return {
    key: usage.name,
    value: usage.name,
    italic,
    meta: plantCount(usage.count),
    selected: usage.name.toLowerCase() === current.trim().toLowerCase(),
  }
}
