/**
 * Settings: a list of what can be set, each with what it is set to now.
 *
 * Reading the list is most of what this screen is for: when the sachets run
 * out, whether sync is up to date. A phone opens a row as a page of its own;
 * from `lg` the list stays on the left and the row opens beside it. Every row
 * has an address, so a link can point at one.
 *
 * Sync is the real safety net: a repository somewhere else, kept current
 * automatically. The manual export is a copy to hold yourself, last in line.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { NEUTRAL_WALL, PAINTS, paintOf, wallFor, wallOf, type Paint } from '~/art/paint'
import { PlantArt } from '~/art/PlantArt'
import { buildBackup, BackupParseError, readBackupFile, shareBackup } from '~/data/backup'
import {
  allVocabOf,
  nameIndex,
  ownedPlants,
  RHYTHM_AFTER_WATERINGS,
  type GenusName,
} from '~/data/selectors'
import {
  ensureVocabItem,
  hangSachets,
  markBackedUp,
  paintPlace,
  renameName,
  type Renamed,
  renameVocabItem,
  replaceEverything,
  setQuarantinePlace,
  setVocabArchived,
  useStore,
  type State,
} from '~/data/store'
import { configureSync, getSyncConfig, syncNow, useSyncStatus, type SyncStatus } from '~/data/sync'
import { ORDER_WORKDAYS, sachetOrderBy, sachetRunOut } from '~/data/sachets'
import { DEFAULT_QUARANTINE_WEEKS } from '~/data/settling'
import { SACHET_DAYS, type Plant, type VocabItem, type VocabKind } from '~/data/types'
import { cn } from '~/lib/cn'
import { daysSince, formatDate, formatDayMonth, formatRelative } from '~/lib/date'
import { plural } from '~/lib/format'
import { useMedia } from '~/lib/media'
import { routes, SETTINGS_PARTS, type SettingsPart } from '~/lib/router'
import { respell } from '~/lib/taxa'
import { APP_VERSION, RELEASES_URL } from '~/lib/version'
import { TODAY_AFTER_OPTIONS, useTodayAfter } from '~/lib/todayAfter'
import { Banner } from '~/ui/Banner'
import { Button, IconButton } from '~/ui/Button'
import { useConfirm } from '~/ui/ConfirmDialog'
import { Icon } from '~/ui/Icon'
import { LineInput, LineOptions } from '~/ui/lines'
import { Page, ScreenTitle } from '~/ui/primitives'
import { SachetSheet, sachetSummary, sachetsDue } from '~/ui/Sachets'
import { Sheet } from '~/ui/Sheet'
import { BackSign, Fact, Plank, SpeciesName, TextLink } from '~/ui/shelf'
import { SyncStatusPill } from '~/ui/SyncStatusPill'
import { showToast } from '~/ui/toast'

const PARTS: Record<SettingsPart, { title: string; body: () => ReactNode }> = {
  sachets: { title: 'Sachets', body: () => <SachetsPart /> },
  'new-plants': { title: 'New plants', body: () => <NewPlantsPart /> },
  quarantine: { title: 'Quarantine', body: () => <QuarantinePart /> },
  places: { title: 'Places', body: () => <PlacesPart /> },
  mediums: { title: 'Mediums', body: () => <MediumsPart /> },
  names: { title: 'Names', body: () => <NamesList /> },
  sync: { title: 'Sync', body: () => <SyncSection /> },
  backup: { title: 'Backup', body: () => <BackupSection /> },
}

export function SettingsScreen({ part }: { part: SettingsPart | null }) {
  const beside = useMedia('(min-width: 64rem)')
  // Beside the list something is always open, and the rooms are what it is
  // for most.
  const shown = part ?? (beside ? 'places' : null)

  const opened = shown ? (
    <section key={shown} className="max-w-2xl">
      <h2 className="mb-3 font-display text-sheet">{PARTS[shown].title}</h2>
      {PARTS[shown].body()}
    </section>
  ) : null

  if (beside) {
    return (
      <div className="grid flex-1 grid-cols-[minmax(24rem,2fr)_3fr]">
        <div className="bg-wall px-8 py-8 xl:px-12">
          <ScreenTitle className="mb-4">Settings</ScreenTitle>
          <Index shown={shown} />
        </div>
        <div className="min-w-0 px-8 py-8 xl:px-12">{opened}</div>
      </div>
    )
  }

  return opened ? (
    <Page>
      <BackSign to={{ name: 'Settings', href: routes.settings() }} className="mb-6" />
      {opened}
    </Page>
  ) : (
    <Page className="max-w-2xl">
      <ScreenTitle className="mb-4">Settings</ScreenTitle>
      <Index shown={null} />
    </Page>
  )
}

/** What can be set, and what it is set to. */
function Index({ shown }: { shown: SettingsPart | null }) {
  const state = useStore()
  const sync = useSyncStatus()
  const [after] = useTodayAfter()

  const now: Record<SettingsPart, string> = {
    sachets: sachetsNow(state),
    'new-plants': after === 0 ? 'always on Today' : `on Today after ${plural(after, 'day')}`,
    quarantine: quarantineNow(state),
    places: plural(allVocabOf(state, 'location').filter((item) => !item.archived).length, 'room'),
    mediums: plural(allVocabOf(state, 'medium').filter((item) => !item.archived).length, 'medium'),
    names: plural(nameIndex(state.plants).length, 'genus', 'genera'),
    sync: syncWord(sync),
    backup: state.lastBackupAt ? formatDayMonth(state.lastBackupAt) : 'never',
  }

  return (
    <nav aria-label="Settings">
      {SETTINGS_PARTS.map((id) => (
        <a
          key={id}
          href={routes.settings(id)}
          aria-current={id === shown ? 'page' : undefined}
          className={cn(
            '-mx-3 flex min-h-14 items-center gap-2 rounded-md px-3',
            'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf',
            '[&:hover_.dots]:border-ink-muted active:opacity-60',
            id === shown && 'bg-paint-moss',
          )}
        >
          <span className="shrink-0 font-display text-title">{PARTS[id].title}</span>
          <span className="dots" />
          <span className="min-w-0 text-right">{now[id]}</span>
          <Icon name="chevronRight" size={16} className="shrink-0 text-ink-muted" />
        </a>
      ))}
      <p className="mt-6 text-label text-ink-muted">
        {APP_VERSION ? `Version ${APP_VERSION}` : 'Local build'},{' '}
        <a href={RELEASES_URL} target="_blank" rel="noreferrer" className="inline-block py-2 text-ink underline">
          what changed
        </a>
      </p>
    </nav>
  )
}

function syncWord(status: SyncStatus): string {
  switch (status.kind) {
    case 'unconfigured':
      return 'not set up'
    case 'idle':
      return status.lastSyncedAt ? formatRelative(status.lastSyncedAt) : 'not yet'
    case 'syncing':
      return 'syncing'
    case 'offline-pending':
      return 'waiting, offline'
    case 'error':
      return 'needs you'
  }
}

function Explain({ children }: { children: ReactNode }) {
  return <p className="max-w-prose text-ink-muted text-pretty">{children}</p>
}

// --- sachets ------------------------------------------------------------------

function sachetsNow({ sachets }: State): string {
  if (!sachets) return 'none hanging'
  const due = sachetsDue(sachets)
  if (due === 'order') return 'order the next ones'
  if (due === 'spent') return 'run out'
  return `order by ${formatDayMonth(sachetOrderBy(sachets).toISOString())}`
}

/**
 * Which week is hanging, and since when. There is no switch: an empty record
 * is off and a filled one is on, because a reminder that is configured but
 * silent is two states saying one thing.
 */
function SachetsPart() {
  const { sachets } = useStore()
  const [open, setOpen] = useState(false)
  const { confirm, dialog } = useConfirm()

  const takeDown = async () => {
    const confirmed = await confirm({
      title: 'No sachets hanging?',
      message: 'Today stops mentioning them until you hang new ones.',
      confirmLabel: 'Take them down',
      danger: true,
    })
    if (!confirmed) return
    await hangSachets(null)
    showToast('Sachets taken down')
  }

  return (
    <>
      <Explain>
        {`Predatory mites against thrips, hung through the whole collection. They stop releasing after ${SACHET_DAYS} days, and Today asks you to order the next ones ${ORDER_WORKDAYS} working days before that.`}
      </Explain>
      {sachets ? (
        <div className="mt-3 max-w-md">
          <Fact name="Week on the packet" strong label={`Change: ${sachetSummary(sachets)}`} onPress={() => setOpen(true)}>
            {`week ${sachets.week}`}
          </Fact>
          <Fact name="Hung on" strong label="Change the day they were hung" onPress={() => setOpen(true)}>
            {formatDate(sachets.hungOn)}
          </Fact>
          <Fact name="Order by">{formatDate(sachetOrderBy(sachets).toISOString())}</Fact>
          <Fact name="Run out">{formatDate(sachetRunOut(sachets).toISOString())}</Fact>
          <TextLink className="mt-3" onClick={() => void takeDown()}>
            Take down
          </TextLink>
        </div>
      ) : (
        <Button variant="wood" className="mt-4" onClick={() => setOpen(true)}>
          Sachets are hanging
        </Button>
      )}
      {/* Correcting what is written down, not hanging a batch, so the fields
          open on the record rather than on today. */}
      <SachetSheet
        mode={sachets ? 'correct' : 'hang'}
        open={open}
        sachets={sachets}
        onClose={() => setOpen(false)}
      />
      {dialog}
    </>
  )
}

// --- new plants ---------------------------------------------------------------

/** When a plant with no rhythm of its own yet comes onto Today. See
 *  `waterRhythm` and `todayAfter`. */
function NewPlantsPart() {
  const [after, setAfter] = useTodayAfter()
  return (
    <>
      <Explain>
        {`A plant comes onto Today by its own rhythm, read from its history. Until it has had water ${RHYTHM_AFTER_WATERINGS} times it has none, and waits for this instead.`}
      </Explain>
      <LineOptions
        className="mt-4"
        caption="Days without water"
        options={TODAY_AFTER_OPTIONS.map((option) => ({
          value: option,
          label: option === '0' ? 'Always on Today' : option,
        }))}
        value={TODAY_AFTER_OPTIONS.find((option) => option === String(after)) ?? '4'}
        onChange={(next) => next && setAfter(next)}
      />
      <p className="mt-4 text-label text-ink-muted">A plant never watered is always on Today.</p>
    </>
  )
}

// --- quarantine ---------------------------------------------------------------

const quarantineOf = (state: State) =>
  allVocabOf(state, 'location').find((item) => !item.archived && (item.quarantineWeeks ?? 0) > 0) ?? null

function quarantineNow(state: State): string {
  const place = quarantineOf(state)
  return place ? `${place.name}, ${plural(place.quarantineWeeks ?? 0, 'week')}` : 'no place'
}

/**
 * The one place that is a quarantine, and how many weeks a newcomer stays
 * there. A place, because quarantine is where a plant stands rather than
 * something it is: carry it out and that is the end of it. See `settling.ts`.
 */
function QuarantinePart() {
  const state = useStore()
  const places = allVocabOf(state, 'location').filter((item) => !item.archived)
  const chosen = quarantineOf(state)
  const weeks = chosen?.quarantineWeeks ?? DEFAULT_QUARANTINE_WEEKS

  return (
    <>
      <Explain>
        A plant standing there is counted from the day it came in, and Today says when it can join
        the others.
      </Explain>
      <LineOptions
        className="mt-4"
        caption="Quarantine place"
        options={[
          { value: '', label: 'None' },
          ...places.map((item) => ({ value: item.id, label: item.name })),
        ]}
        value={chosen?.id ?? ''}
        onChange={(next) => void setQuarantinePlace(next || null, weeks)}
      />
      {chosen ? (
        <LineOptions
          className="mt-6"
          caption="Weeks in quarantine"
          options={[1, 2, 3, 4, 5, 6, 8].map((count) => ({ value: String(count), label: String(count) }))}
          value={String(weeks)}
          onChange={(next) => next && void setQuarantinePlace(chosen.id, Number(next))}
        />
      ) : null}
    </>
  )
}

// --- places and mediums -------------------------------------------------------

/** The plants a place or medium is written on now, gone ones aside. */
const usedBy = (state: State, item: VocabItem) =>
  ownedPlants(state).filter(
    (plant) =>
      plant.status !== 'died' &&
      plant.status !== 'given-away' &&
      (item.kind === 'location' ? plant.locationId : plant.mediumId) === item.id,
  )

function PlacesPart() {
  const state = useStore()
  const items = allVocabOf(state, 'location')
  // By id and not by record, so the sheet follows what is saved in it.
  const [open, setOpen] = useState<string | null>(null)
  const item = items.find((each) => each.id === open)

  return (
    <>
      <Explain>The wall colour shows on Today and behind each plant on its own page.</Explain>
      <div className="mt-3">
        {items.map((each) => (
          <ListRow
            key={each.id}
            item={each}
            count={usedBy(state, each).length}
            onPress={() => setOpen(each.id)}
            leading={<span className="swatch" style={{ background: wallFor(state, each.id) }} />}
          />
        ))}
      </div>
      <TextLink strong className="mt-3" onClick={() => setOpen('new')}>
        Add a place
      </TextLink>
      {open === 'new' ? <NameSheet kind="location" onClose={() => setOpen(null)} /> : null}
      {item ? <PlaceSheet item={item} onClose={() => setOpen(null)} /> : null}
    </>
  )
}

function MediumsPart() {
  const state = useStore()
  const items = allVocabOf(state, 'medium')
  const [open, setOpen] = useState<string | null>(null)
  const item = items.find((each) => each.id === open)

  return (
    <>
      <Explain>What the pots are filled with. The first one you type into a plant lands here.</Explain>
      <div className="mt-3">
        {items.map((each) => (
          <ListRow
            key={each.id}
            item={each}
            count={usedBy(state, each).length}
            onPress={() => setOpen(each.id)}
          />
        ))}
      </div>
      <TextLink strong className="mt-3" onClick={() => setOpen('new')}>
        Add a medium
      </TextLink>
      {open === 'new' || item ? (
        <NameSheet kind="medium" item={item} onClose={() => setOpen(null)} />
      ) : null}
    </>
  )
}

function ListRow({
  item,
  count,
  leading,
  onPress,
}: {
  item: VocabItem
  count: number
  leading?: ReactNode
  onPress: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="flex min-h-14 w-full items-center gap-3 rounded-sm text-left active:opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf [&:hover_.dots]:border-ink-muted"
    >
      {leading}
      <span className={cn('min-w-0 font-display text-room', item.archived && 'text-ink-muted')}>
        {item.name}
      </span>
      <span className="dots self-center" />
      <span className="shrink-0 text-ink-muted">{item.archived ? 'put away' : plural(count, 'plant')}</span>
      <Icon name="chevronRight" size={16} className="shrink-0 text-ink-muted" />
    </button>
  )
}

/** The name of a place or a medium: a new one, or one to put right. */
function NameSheet({ kind, item, onClose }: { kind: VocabKind; item?: VocabItem; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const what = kind === 'location' ? 'place' : 'medium'

  const save = async () => {
    const next = name.trim()
    if (!next) return
    if (!item) await ensureVocabItem(kind, next)
    else if (next !== item.name) await renameVocabItem(item.id, next)
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={item ? item.name : `New ${what}`}>
      <LineInput
        caption="Name"
        size="mid"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void save()
        }}
      />
      {item ? <PutAway item={item} onClose={onClose} /> : null}
      <Plank foot disabled={!name.trim()} onClick={() => void save()}>
        {item ? 'Save' : `Add ${what}`}
      </Plank>
    </Sheet>
  )
}

/** Never deleted, only put away: an event from years back still has to say
 *  something readable. */
function PutAway({ item, onClose }: { item: VocabItem; onClose: () => void }) {
  return (
    <TextLink
      className="mt-3"
      onClick={() => {
        void setVocabArchived(item.id, !item.archived)
        onClose()
        showToast(item.archived ? `${item.name} is back` : `${item.name} is put away`, 'done', () =>
          void setVocabArchived(item.id, item.archived),
        )
      }}
    >
      {item.archived ? 'Take it back out' : 'Put away'}
    </TextLink>
  )
}

/** A room: what it is called, and the wall behind its plants, seen with the
 *  plants that stand there before it is painted. */
function PlaceSheet({ item, onClose }: { item: VocabItem; onClose: () => void }) {
  const state = useStore()
  const now = paintOf(state, item.id)
  const [name, setName] = useState(item.name)
  const [paint, setPaint] = useState<Paint | null>(now)
  const plants = usedBy(state, item).slice(0, 5)
  const rooms = allVocabOf(state, 'location').filter((each) => !each.archived && each.id !== item.id)

  const save = async () => {
    const next = name.trim()
    if (next && next !== item.name) await renameVocabItem(item.id, next)
    if (paint && paint !== now) await paintPlace(item.id, paint)
    onClose()
  }

  return (
    <Sheet open wide onClose={onClose} title={item.name}>
      <div className="painted" style={{ background: paint ? wallOf(paint) : NEUTRAL_WALL }}>
        {plants.map((plant) => (
          <PlantArt key={plant.code} plant={plant} width={96} />
        ))}
      </div>
      <div className="wood" />
      <LineInput
        fieldClassName="mt-4"
        caption="Name"
        size="mid"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div role="radiogroup" aria-label="Wall colour" className="paints mt-6">
        {PAINTS.map((each) => {
          const others = rooms.filter((room) => paintOf(state, room.id) === each)
          return (
            <button
              key={each}
              type="button"
              role="radio"
              aria-checked={each === paint}
              aria-label={each}
              onClick={() => setPaint(each)}
              className="paint"
            >
              <span className="paint-chip" style={{ background: wallOf(each) }}>
                {each === paint ? <Icon name="check" size={20} /> : null}
              </span>
              <span className="block font-semibold">{each}</span>
              <span className="block truncate text-ink-muted">
                {others.length === 0
                  ? each === now
                    ? 'this room'
                    : 'free'
                  : others.length === 1
                    ? others[0]!.name
                    : `${others.length} rooms`}
              </span>
            </button>
          )
        })}
      </div>
      <PutAway item={item} onClose={onClose} />
      <Plank foot disabled={!name.trim()} onClick={() => void save()}>
        Save
      </Plank>
    </Sheet>
  )
}

// --- names --------------------------------------------------------------------

/**
 * Every genus and species the plants carry, renamed in one place.
 *
 * Not a list of its own the way places are: a genus is written on each plant,
 * so a typo made once is a genus of its own — its own drawer in the
 * collection, one more genus counted. Renaming here rewrites it on every
 * plant that carries it, and renaming onto a name already here merges them.
 *
 * Online, each name is checked against GBIF, and one spelled differently
 * there says so, with the fix one tap away. Offline the list is the same,
 * just without the hints.
 */
function NamesList() {
  const state = useStore()
  const genera = nameIndex(state.plants)
  const spellings = useSpellings(genera)
  const [open, setOpen] = useState<string | null>(null)

  if (genera.length === 0) return <Explain>No plant here has a genus yet.</Explain>

  return (
    <>
      <Explain>
        Every genus and species your plants carry. Fix one here and every plant with it follows.
        Checked against{' '}
        <a href="https://www.gbif.org" target="_blank" rel="noreferrer" className="text-ink underline">
          GBIF
        </a>{' '}
        when you are online.
      </Explain>
      <div className="mt-3">
        {genera.map((genus) => (
          <GenusEntry
            key={genus.name}
            genus={genus}
            genera={genera}
            spellings={spellings}
            open={open === genus.name}
            onToggle={() => setOpen((current) => (current === genus.name ? null : genus.name))}
          />
        ))}
      </div>
    </>
  )
}

/** Keyed `Genus` or `Genus epithet`, holding how GBIF spells the part that
 *  is spelled differently. */
type Spellings = ReadonlyMap<string, string>

function GenusEntry({
  genus,
  genera,
  spellings,
  open,
  onToggle,
}: {
  genus: GenusName
  genera: readonly GenusName[]
  spellings: Spellings
  open: boolean
  onToggle: () => void
}) {
  const [renaming, setRenaming] = useState<{ species?: string; to: string } | null>(null)
  const fix = spellings.get(genus.name)

  if (renaming && renaming.species === undefined) {
    return (
      <RenameName
        kind="Genus"
        from={genus.name}
        initial={renaming.to}
        plants={genus.plants}
        existing={(to) => genera.find((other) => other.name === to && other !== genus)?.plants}
        onRename={(to) => renameName({ genus: genus.name }, to)}
        onDone={() => setRenaming(null)}
      />
    )
  }

  return (
    <>
      <div className="flex min-h-13 items-center gap-3 border-b border-line py-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="warm flex min-w-0 flex-1 items-center gap-3 self-stretch text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-heading font-medium italic">{genus.name}</span>
            {fix ? <SpelledAs name={fix} /> : null}
          </span>
          <span className="shrink-0 tabular-nums text-micro text-ink-muted">{genus.plants.length}</span>
          {fix ? null : (
            <Icon
              name="chevronDown"
              size={18}
              className={cn('shrink-0 text-ink-muted transition-transform', open && 'rotate-180')}
            />
          )}
        </button>
        {fix ? (
          <Button aria-label={`Fix ${genus.name}`} onClick={() => setRenaming({ to: fix })}>
            Fix
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="border-b border-line pl-4">
          {genus.species.map((species) => (
            <SpeciesEntry
              key={species.name}
              genus={genus}
              species={species.name}
              plants={species.plants}
              fix={spellings.get(`${genus.name} ${species.name}`)}
              renaming={renaming?.species === species.name ? renaming.to : null}
              onRename={(to) => setRenaming({ species: species.name, to })}
              onDone={() => setRenaming(null)}
            />
          ))}
          {genus.unnamed > 0 ? (
            <div className="flex min-h-13 items-center gap-3 border-b border-line py-2 last:border-b-0">
              <span className="flex-1 text-body text-ink-muted">Crosses and unnamed</span>
              <span className="tabular-nums text-micro text-ink-muted">{genus.unnamed}</span>
              {/* Where the other rows have their button, so the counts line up. */}
              <span aria-hidden className="w-control shrink-0" />
            </div>
          ) : null}
          <div className="py-2">
            <Button variant="link" onClick={() => setRenaming({ to: genus.name })}>
              Rename {genus.name}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  )
}

function SpeciesEntry({
  genus,
  species,
  plants,
  fix,
  renaming,
  onRename,
  onDone,
}: {
  genus: GenusName
  species: string
  plants: readonly Plant[]
  fix: string | undefined
  renaming: string | null
  onRename: (to: string) => void
  onDone: () => void
}) {
  if (renaming !== null) {
    return (
      <RenameName
        kind="Species"
        from={species}
        initial={renaming}
        plants={plants}
        existing={(to) => genus.species.find((other) => other.name === to && other.name !== species)?.plants}
        within={genus.name}
        onRename={(to) => renameName({ genus: genus.name, species }, to)}
        onDone={onDone}
      />
    )
  }

  return (
    <div className="flex min-h-13 items-center gap-3 border-b border-line py-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body italic">{species}</span>
        {fix ? <SpelledAs name={fix} /> : null}
      </span>
      <span className="shrink-0 tabular-nums text-micro text-ink-muted">{plants.length}</span>
      {fix ? (
        <Button aria-label={`Fix ${species}`} onClick={() => onRename(fix)}>
          Fix
        </Button>
      ) : (
        <IconButton icon="edit" label={`Rename ${species}`} onClick={() => onRename(species)} />
      )}
    </div>
  )
}

function SpelledAs({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2 text-label text-warn">
      <Icon name="pencil" size={13} />
      <span>
        GBIF spells it <i>{name}</i>
      </span>
    </span>
  )
}

/**
 * The row turned into its own editor. What happens is said before it is
 * done — and most of all when the new spelling is a name already here,
 * because that merges two groups into one and is not taken back by renaming
 * again.
 */
function RenameName({
  kind,
  from,
  initial,
  plants,
  existing,
  within,
  onRename,
  onDone,
}: {
  kind: 'Genus' | 'Species'
  from: string
  initial: string
  plants: readonly Plant[]
  existing: (to: string) => readonly Plant[] | undefined
  /** The genus a species is renamed inside. */
  within?: string
  onRename: (to: string) => Promise<Renamed>
  onDone: () => void
}) {
  const id = useId()
  const [to, setTo] = useState(initial)
  const spelled = to.trim()
  const joins = spelled ? existing(spelled) : undefined
  const unchanged = !spelled || spelled === from

  const rename = async () => {
    const { count, undo } = await onRename(spelled)
    showToast(`${plural(count, 'plant')} renamed`, 'done', () => void undo())
    onDone()
  }

  return (
    <div className="flex flex-col gap-4 border-b border-line py-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-label text-ink-muted">
          {kind}, now spelled{' '}
          <i>{from}</i>
        </label>
        <input
          id={id}
          autoFocus
          value={to}
          onChange={(event) => setTo(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !unchanged) void rename()
            if (event.key === 'Escape') onDone()
          }}
          spellCheck={false}
          autoComplete="off"
          className="h-touch w-full border-b border-field-line bg-transparent text-heading font-medium text-ink italic focus:border-leaf focus:outline-none"
        />
      </div>

      {unchanged ? null : (
        <div className="flex flex-col gap-3 py-1">
          <p className="text-body text-ink text-pretty">
            {joins ? (
              <>
                <i>{spelled}</i> is already{' '}
                {within ? (
                  <>
                    a species of <i>{within}</i>
                  </>
                ) : (
                  'a genus'
                )}{' '}
                here, with {plural(joins.length, 'plant')}.{' '}
                {plants.length === 1 ? 'This one joins it.' : `These ${plants.length} join it.`}
              </>
            ) : plants.length === 1 ? (
              'This plant changes.'
            ) : (
              `These ${plants.length} plants change.`
            )}
          </p>
          <div className="flex flex-col border-t border-line">
            {plants.map((plant) => (
              <div
                key={plant.code}
                className="flex items-baseline gap-3 border-b border-line py-2 last:border-b-0"
              >
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {plant.name || plant.code}
                </span>
                <span className="shrink-0 text-ink-muted">
                  <SpeciesName plant={plant} />
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
        <Button variant="wood" disabled={unchanged} onClick={() => void rename()}>
          {`Rename ${plural(plants.length, 'plant')}`}
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </div>
  )
}

/**
 * GBIF's spelling of each genus and species here that it spells differently.
 * One question per name, two at a time, and only about names not asked about
 * this month (see `KEPT` in taxa.ts); nothing is asked offline, and a name
 * GBIF is unsure of gets no hint.
 */
function useSpellings(genera: readonly GenusName[]): Spellings {
  const [spellings, setSpellings] = useState<Spellings>(new Map())
  const asked = genera
    .flatMap((genus) => [genus.name, ...genus.species.map((species) => `${genus.name} ${species.name}`)])
    .join('|')

  useEffect(() => {
    if (!navigator.onLine || !asked) return
    let current = true
    const names = asked.split('|')

    void (async () => {
      const found = new Map<string, string>()
      // A few failures and it is down or blocked, and asking about every
      // other name will not change that.
      let failed = 0
      for (let i = 0; i < names.length && current && failed < 4; i += 2) {
        await Promise.all(
          names.slice(i, i + 2).map(async (name) => {
            const [genus = '', species = ''] = name.split(' ')
            const spelling = await respell(genus, species).catch(() => {
              failed += 1
              return null
            })
            if (!spelling) return
            // A species is only flagged for its own epithet: a genus spelled
            // wrong is flagged on the genus, once, not again on every species.
            const fix = species ? spelling.species : spelling.genus
            if (fix && fix !== (species || genus)) found.set(name, fix)
          }),
        )
        if (current) setSpellings(new Map(found))
      }
    })()

    return () => {
      current = false
    }
  }, [asked])

  return spellings
}

// --- sync ---------------------------------------------------------------------

/** `owner/repo`, optionally pasted as a full github.com URL. */
function parseOwnerRepo(value: string): { owner: string; repo: string } | null {
  const cleaned = value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '')

  const [owner, repo, ...rest] = cleaned.split('/')
  // Only what GitHub allows in a name: the two go straight into the address
  // the token is sent to.
  const named = (part: string | undefined): part is string =>
    part !== undefined && /^[\w.-]+$/.test(part) && !/^\.+$/.test(part)
  return named(owner) && named(repo) && rest.length === 0 ? { owner, repo } : null
}

/** `github_pat_·······7Qa` — enough to recognise it, never enough to use it. */
function maskToken(token: string): string {
  // `github_pat_` and `ghp_` are the two prefixes GitHub actually issues —
  // matched as up to two underscore-delimited segments so the mask still
  // reads as recognisably a GitHub token rather than just its first word.
  const prefix = /^([a-z0-9]+_){1,2}/i.exec(token)?.[0] ?? token.slice(0, 4)
  return `${prefix}·······${token.slice(-3)}`
}

function SyncSection() {
  const status = useSyncStatus()
  const config = getSyncConfig()

  const [repoInput, setRepoInput] = useState(config ? `${config.owner}/${config.repo}` : '')
  const [tokenInput, setTokenInput] = useState('')
  const [replacingToken, setReplacingToken] = useState(!config)
  const [error, setError] = useState<string | null>(null)

  // On a cold page load, `config` is still `null` at this first render — it
  // only finishes reading from IndexedDB moments later. Without this, a
  // reload with sync already set up would show empty fields even though
  // sync itself keeps working fine in the background. The repository field
  // below is deliberately uncontrolled (`defaultValue`, like the vocab
  // rename fields), so `configLoaded` doubles as a `key` to force it to
  // remount with the now-known value once loading catches up.
  const [configLoaded, setConfigLoaded] = useState(!!config)
  useEffect(() => {
    if (configLoaded || !config) return
    setRepoInput(`${config.owner}/${config.repo}`)
    setReplacingToken(false)
    setConfigLoaded(true)
  }, [config, configLoaded])

  const saveRepo = async (value: string) => {
    const trimmed = value.trim()
    setRepoInput(trimmed)

    const unchanged = config && trimmed === `${config.owner}/${config.repo}`
    if (!trimmed || unchanged) return

    const owned = parseOwnerRepo(trimmed)
    if (!owned) {
      setError('Use the owner/repo shown on github.com, e.g. mptrs/florarithm-data.')
      return
    }
    if (!config?.token) {
      setError('Add a fine-grained access token first.')
      return
    }

    setError(null)
    await configureSync({ ...owned, token: config.token })
  }

  const saveToken = async () => {
    const token = tokenInput.trim()
    if (!token) return

    const owned = parseOwnerRepo(repoInput)
    if (!owned) {
      setError('Add the private repository first, as owner/repo.')
      return
    }

    setError(null)
    await configureSync({ ...owned, token })
    setTokenInput('')
    setReplacingToken(false)
  }

  return (
    <>
      {status.kind === 'unconfigured' ? (
        <Explain>
          Keeps a copy of everything in a private repository of yours on GitHub, and brings it back
          on another device.
        </Explain>
      ) : (
        <SyncStatusPill status={status} variant="detailed" />
      )}

      <div className="mt-6 flex max-w-md flex-col gap-6">
        <LineInput
          key={configLoaded ? 'loaded' : 'loading'}
          caption="Private repository"
          placeholder="owner/repo"
          defaultValue={repoInput}
          onBlur={(event) => void saveRepo(event.target.value)}
        />

        {replacingToken ? (
          <div>
            <LineInput
              caption="Access token"
              type="password"
              autoComplete="off"
              placeholder="github_pat_…"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void saveToken()
              }}
              hint="Reaches this one repository and nothing else. Lose the phone and you revoke it on github.com; every other device carries on."
            />
            <Button variant="wood" className="mt-4" onClick={() => void saveToken()}>
              Save token
            </Button>
          </div>
        ) : (
          <Fact name="Access token" label="Replace the access token" strong onPress={() => setReplacingToken(true)}>
            <span className="text-code">{maskToken(config?.token ?? '')}</span>
          </Fact>
        )}

        {error ? <Banner tone="warning">{error}</Banner> : null}
      </div>

      {config ? (
        <TextLink className="mt-3" disabled={status.kind === 'syncing'} onClick={() => syncNow()}>
          Sync now
        </TextLink>
      ) : null}
    </>
  )
}

// --- backup -------------------------------------------------------------------

function BackupSection() {
  const state = useStore()
  const syncStatus = useSyncStatus()
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { confirm, dialog: confirmDialog } = useConfirm()

  // A repository is attached the moment `kind` leaves `unconfigured` — but
  // attached isn't the same as working: `error` means sync stopped reaching
  // it, so it's no longer a safety net even though a repo is configured.
  // `trustworthy` is the one that should decide what this section says and
  // how urgent the export button looks.
  const configured = syncStatus.kind !== 'unconfigured'
  const trustworthy = configured && syncStatus.kind !== 'error'
  const days = state.lastBackupAt === null ? null : daysSince(state.lastBackupAt)

  const exportNow = async () => {
    setBusy(true)
    setError(null)
    try {
      // Only record a backup that actually left the app — a cancelled share
      // sheet must not reset the clock.
      if (await shareBackup(buildBackup(state))) await markBackedUp()
    } finally {
      setBusy(false)
    }
  }

  const importFrom = async (file: File) => {
    setBusy(true)
    setError(null)
    try {
      const backup = await readBackupFile(file)

      // Counted without what was deleted, which the file still carries.
      const live = (list: readonly { deleted?: boolean }[]) =>
        list.filter((record) => !record.deleted).length

      const confirmed = await confirm({
        title: 'Replace everything on this device?',
        message:
          `In the file: ${live(backup.plants)} plants, ${live(backup.events)} events.\n` +
          `Here now: ${live(state.plants)} plants, ${live(state.events)} events.\n\n` +
          `This cannot be undone.`,
        confirmLabel: 'Replace',
        danger: true,
      })
      if (!confirmed) return

      await replaceEverything({
        plants: backup.plants,
        events: backup.events,
        vocab: backup.vocab,
      })
      // The sachets ride in the same file. Written as a local change rather
      // than restored quietly, so the other device's copy is compared against
      // the moment of the import and not against a stamp from the export.
      await hangSachets(
        backup.sachets ? { week: backup.sachets.week, hungOn: backup.sachets.hungOn } : null,
      )
      showToast('Replaced')
    } catch (cause) {
      setError(cause instanceof BackupParseError ? cause.message : 'That file could not be read.')
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <>
      {syncStatus.kind === 'error' ? (
        <Banner tone="warning" icon="alert">
          Sync isn&rsquo;t reaching your repository right now, so this export is the up-to-date
          copy until that&rsquo;s fixed.
        </Banner>
      ) : trustworthy ? (
        <Explain>
          Sync already keeps a live copy in your private repository. An export is a copy you hold
          yourself: handy before a risky change.
        </Explain>
      ) : (
        <Banner tone={days === null || days >= 14 ? 'warning' : 'info'} icon="clock">
          {state.lastBackupAt === null
            ? 'Never backed up. Without sync this browser is the only place your collection exists, and Safari clears storage for sites left untouched for seven days.'
            : `Last backup ${formatDate(state.lastBackupAt)}, ${plural(days ?? 0, 'day')} ago. Still the only copy, until sync is set up.`}
        </Banner>
      )}

      <p className="mt-4 max-w-prose text-ink-muted text-pretty">
        One JSON file with every plant, every logged event and the lists. On iPhone the share sheet
        offers &ldquo;Save to Files&rdquo;, which is how it reaches iCloud Drive.
      </p>
      <Button variant="wood" className="mt-4" disabled={busy} onClick={exportNow}>
        Export everything
      </Button>

      <h3 className="mt-8 font-display text-title">Bring a file back</h3>
      <p className="mt-1 max-w-prose text-ink-muted text-pretty">
        Replaces everything on this device, plants, events and lists, with what&rsquo;s in the file.
      </p>
      <TextLink disabled={busy} onClick={() => fileInput.current?.click()}>
        Import from a file
      </TextLink>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void importFrom(file)
        }}
      />
      {error ? <Banner tone="warning">{error}</Banner> : null}
      {confirmDialog}
    </>
  )
}
