/**
 * Collection: everything you have, a shelf to a genus.
 *
 * Always by genus — what you have, the way a herbarium files it — and the
 * search is the only control. Today already reads the collection room by room,
 * and a name is found faster by typing it than by scrolling an alphabet. A
 * room, a genus or a system is one pick in the search's suggestions, where it
 * sits in the field as a tag.
 *
 * The label over a shelf says the genus, so under each plant stands only its
 * epithet, the way a bench label drops it: `papillilaminum × crystallinum`.
 *
 * What is gone is not on the shelves, but searching for it by name still finds
 * it, in shadow under the rest.
 */

import type { CSSProperties } from 'react'
import {
  archivedMatching,
  collectionCounts,
  filterCollection,
  groupByGenus,
  isArchiveQuery,
  NO_GENUS,
  ownedPlants,
  vocabName,
  vocabOf,
  vocabUsage,
} from '~/data/selectors'
import { useStore } from '~/data/store'
import { SYSTEMS, type Plant, type System } from '~/data/types'
import { cn } from '~/lib/cn'
import { formatEpithet, formatSpecies, label, plural } from '~/lib/format'
import { useHeld, useTyped } from '~/lib/remembered'
import { navigate, routes, type CollectionFilter } from '~/lib/router'
import { Button } from '~/ui/Button'
import { Icon, type IconName } from '~/ui/Icon'
import { plants as plantCount, SuggestField, type SuggestGroup } from '~/ui/suggest'
import { PlantThumb } from '~/ui/plantPicture'
import { EmptyState, Page, ScreenTitle } from '~/ui/primitives'
import { Shelves, SpeciesText, StandingPlant } from '~/ui/shelf'

/**
 * A place, a genus or a system picked out of the search's suggestions: a
 * filter that sits in the field as a tag, rather than words that happen to
 * match. "Plant cabinet" typed also finds a plant named Cabinet; picked, it
 * means the room. One of each at most — a plant stands in one place, is one
 * genus and grows in one system, so two of a kind would only ever show nothing.
 */
type Scope = { kind: 'place' | 'genus' | 'system'; value: string; label: string }

function inScope(plant: Plant, scope: readonly Scope[]): boolean {
  return scope.every((part) =>
    part.kind === 'place'
      ? plant.locationId === part.value
      : part.kind === 'system'
        ? plant.system === part.value
        : plant.genus.trim().toLowerCase() === part.value.toLowerCase(),
  )
}

const SCOPE_ICONS: Record<Scope['kind'], IconName> = { place: 'place', genus: 'leaf', system: 'medium' }

export function CollectionScreen({ filter }: { filter: CollectionFilter }) {
  const state = useStore()
  const counts = collectionCounts(state)
  const [query, setQuery] = useTyped('collection')
  const [scope, setScope] = useHeld<Scope[]>('collection-scope', [])

  const plants = filterCollection(state, filter, query).filter((plant) => inScope(plant, scope))
  // An old `#collection/archive` link still works, and when it is what you are
  // looking at the drawer would only show you the same plants twice.
  const archived =
    filter === 'archive'
      ? []
      : archivedMatching(state, query).filter((plant) => inScope(plant, scope))
  const nothing = plants.length === 0 && archived.length === 0
  const searching = query.trim() !== '' || scope.length > 0

  function narrow(part: Scope) {
    setScope([...scope.filter((other) => other.kind !== part.kind), part])
    setQuery('')
  }

  return (
    <div className="flex flex-1 flex-col bg-wall">
      <Page className="flex flex-col gap-6 md:gap-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-8">
          <div className="min-w-0">
            <ScreenTitle>Collection</ScreenTitle>
            {/* The way to the collection's milestones: at the top, however long
                the shelves under it grow. */}
            <a
              href={routes.milestones()}
              className="inline-flex min-h-touch items-center gap-1 rounded-sm text-body text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-leaf"
            >
              <span>
                <span className="sr-only">Milestones: </span>
                {plural(counts.plants, 'plant')}
                {counts.grown > 0 ? `, ${counts.grown} grown here` : null}
              </span>
              <Icon name="chevronRight" size={16} />
            </a>
          </div>
          <SuggestField
            value={query}
            onChange={setQuery}
            groups={searchSuggestions(state, query, plants, scope, narrow)}
            leading={
              <>
                <Icon name="search" size={18} className="shrink-0 text-ink" />
                {scope.map((part) => (
                  <ScopeTag
                    key={part.kind}
                    part={part}
                    onRemove={() => setScope(scope.filter((other) => other !== part))}
                  />
                ))}
              </>
            }
            onBackspaceEmpty={() => setScope(scope.slice(0, -1))}
            browse={false}
            placeholder={scope.length > 0 ? 'Search within' : 'Name, species, place or system'}
            aria-label="Search the collection"
            fieldClassName="md:w-90"
          />
        </div>

        {nothing ? (
          <EmptyState
            title={searching ? 'Nothing matches' : emptyTitle(filter)}
            description={
              query.trim()
                ? `No plant matches “${query}”.`
                : searching
                  ? `Nothing in ${scope.map((part) => part.label).join(', ')} here.`
                  : emptyDescription(filter)
            }
            action={
              searching ? null : (
                <Button variant="wood" onClick={() => navigate(routes.new())}>
                  Add a plant
                </Button>
              )
            }
          />
        ) : null}

        {plants.length > 0 ? (
          <div className="genera">
            {groupByGenus(plants).map(([genus, members]) => (
              <Genus key={genus} name={genus} plants={members} />
            ))}
          </div>
        ) : null}

        {archived.length > 0 ? <Archive plants={archived} query={query} /> : null}
      </Page>
    </div>
  )
}

/** Past this many a genus has the page's whole width: its shelf runs on. */
const SHARES_A_ROW = 4

/**
 * One genus, on its shelf. The label says the genus once, so under each plant
 * stands only what tells it from its neighbour.
 */
function Genus({ name, plants }: { name: string; plants: readonly Plant[] }) {
  const state = useStore()
  const span = plants.length > SHARES_A_ROW ? '1 / -1' : `span ${Math.max(2, plants.length)}`

  return (
    <section
      className={cn('genus', plants.length === 1 && 'genus-one')}
      style={{ '--span': span } as CSSProperties}
    >
      <h2 className="flex items-baseline gap-2 font-display text-title">
        <span className="truncate">{name}</span>
        {plants.length > 1 ? (
          <span className="font-ui text-body font-medium text-ink-muted">{plants.length}</span>
        ) : null}
      </h2>
      <Shelves cell={106} rise={140} className="gap-y-6">
        {plants.map((plant) => (
          <StandingPlant key={plant.code} plant={plant} width={104}>
            {name === NO_GENUS ? null : (
              <SpeciesText className="mt-1">{formatEpithet(plant)}</SpeciesText>
            )}
            <span className="mt-1 block text-label text-ink-muted">
              {plant.status === 'dormant'
                ? 'Asleep'
                : vocabName(state, plant.locationId).replace('—', 'No place')}
            </span>
          </StandingPlant>
        ))}
      </Shelves>
    </section>
  )
}

/**
 * What the search offers while you type: first what it could narrow the list
 * to — a room, a genus — then the plants themselves to go straight to, and
 * last the plain search, which is what Enter or simply reading on gives you.
 */
function searchSuggestions(
  state: ReturnType<typeof useStore>,
  query: string,
  found: readonly Plant[],
  scope: readonly Scope[],
  narrow: (part: Scope) => void,
): SuggestGroup[] {
  const taken = new Set(scope.map((part) => part.kind))
  const placeCounts = new Map(vocabUsage(state, 'location').all.map((u) => [u.name, u.count]))
  const generaCounts = new Map<string, number>()
  for (const plant of ownedPlants(state)) {
    const genus = plant.genus.trim()
    if (genus) generaCounts.set(genus, (generaCounts.get(genus) ?? 0) + 1)
  }

  const places = taken.has('place')
    ? []
    : vocabOf(state, 'location').map((item) => ({
        key: `place-${item.id}`,
        value: item.name,
        detail: 'Place',
        meta: String(placeCounts.get(item.name) ?? 0),
        leading: <Mark icon="place" />,
        onPick: () => narrow({ kind: 'place', value: item.id, label: item.name }),
      }))
  const systemCounts = new Map<System, number>()
  for (const plant of ownedPlants(state)) {
    systemCounts.set(plant.system, (systemCounts.get(plant.system) ?? 0) + 1)
  }
  const systems = taken.has('system')
    ? []
    : SYSTEMS.filter((system) => systemCounts.has(system)).map((system) => ({
        key: `system-${system}`,
        value: label(system),
        detail: 'System',
        meta: String(systemCounts.get(system)),
        leading: <Mark icon="medium" />,
        onPick: () => narrow({ kind: 'system', value: system, label: label(system) }),
      }))
  const genera = taken.has('genus')
    ? []
    : [...generaCounts].sort(([a], [b]) => a.localeCompare(b)).map(([genus, count]) => ({
        key: `genus-${genus}`,
        value: genus,
        italic: true,
        detail: 'Genus',
        meta: String(count),
        leading: <Mark icon="leaf" />,
        onPick: () => narrow({ kind: 'genus', value: genus, label: genus }),
      }))

  return [
    { label: 'Show only', whileTyping: true, items: [...systems, ...places, ...genera] },
    {
      label: 'Go to plant',
      whileTyping: true,
      items: found.slice(0, 4).map((plant) => ({
        key: plant.code,
        value: plant.name,
        detail: formatSpecies(plant),
        detailItalic: true,
        meta: plant.code,
        // Already matched by the collection's own search, which knows about
        // codes and places, so the row needs no matching of its own.
        always: true,
        leading: <PlantThumb plant={plant} />,
        onPick: () => navigate(routes.plant(plant.code)),
      })),
    },
    {
      label: '',
      whileTyping: true,
      items: [
        {
          key: 'every',
          value: `Every plant matching “${query.trim()}”`,
          muted: true,
          always: true,
          meta: plantCount(found.length),
          // The list under the field already is this search: picking it
          // only puts the suggestions away.
          onPick: () => {},
        },
      ],
    },
  ]
}

function Mark({ icon }: { icon: IconName }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sunk text-ink-muted">
      <Icon name={icon} size={17} />
    </span>
  )
}

/** A filter sitting in the field, with its own way out. */
function ScopeTag({ part, onRemove }: { part: Scope; onRemove: () => void }) {
  return (
    <span className="flex h-8 max-w-[10rem] shrink-0 items-center gap-2 rounded-md bg-leaf-tint pl-3 text-[1rem] text-ink">
      <Icon name={SCOPE_ICONS[part.kind]} size={14} className="shrink-0 text-leaf" />
      <span className={cn('truncate', part.kind === 'genus' && 'font-species text-[1.0625rem] italic')}>
        {part.label}
      </span>
      <button
        type="button"
        aria-label={`Stop showing only ${part.label}`}
        onClick={(event) => {
          event.stopPropagation()
          onRemove()
        }}
        className="warm flex size-8 shrink-0 items-center justify-center rounded-md text-leaf hover:text-leaf-deep"
      >
        <Icon name="close" size={14} />
      </button>
    </span>
  )
}

/**
 * The ones that are gone, under the living. In shadow and saying what became
 * of them, so none can be mistaken for one standing in the next room.
 */
function Archive({ plants, query }: { plants: readonly Plant[]; query: string }) {
  return (
    <section>
      <h2 className="flex items-baseline gap-2 pl-1 font-display text-title">
        Archive
        <span className="font-ui text-body font-medium text-ink-muted">{plants.length}</span>
      </h2>
      <Shelves cell={106} rise={140} className="gap-y-6">
        {plants.map((plant) => (
          <StandingPlant key={plant.code} plant={plant} width={104} shade>
            <SpeciesText className="mt-1">{formatSpecies(plant)}</SpeciesText>
            <span className="mt-1 block text-label text-ink-muted">{label(plant.status)}</span>
          </StandingPlant>
        ))}
      </Shelves>
      <p className="mt-3 max-w-prose text-ink-muted text-pretty">
        {isArchiveQuery(query)
          ? 'Plants that died or were given away. A dormant plant is not here: it is still on its shelf, asleep.'
          : 'No longer here, so out of every list you water from.'}
      </p>
    </section>
  )
}

function emptyTitle(filter: CollectionFilter): string {
  if (filter === 'archive') return 'Nothing archived'
  return 'No plants yet'
}

function emptyDescription(filter: CollectionFilter): string {
  if (filter === 'archive') {
    return 'Plants that died or were given away show up here rather than in the list of things to water.'
  }
  return 'Everything you own, searchable by name, species, code or place.'
}
