/**
 * The one place the app's data lives while it is running.
 *
 * A module-level snapshot plus `useSyncExternalStore`. Everything is loaded at
 * boot and kept in memory — at fifty plants and a few thousand events that is a
 * couple of megabytes and a filter costs microseconds — while every write goes
 * to IndexedDB one record at a time.
 *
 * Nothing here hands back an undo closure. A logged entry is corrected or
 * removed from the row it is written on, which is visible for as long as the
 * record exists rather than for three seconds — and, unlike a hard delete
 * behind an undo bar, a tombstone merges correctly with another device.
 */

import { useSyncExternalStore } from 'react'
import { isoToInputValue, nowISO } from '~/lib/date'
import { newId } from '~/lib/id'
import { generatePlantCode } from '~/lib/plantCode'
import * as db from './db'
import { wishlist } from './selectors'
import { rankForNewWish, ranksForMove } from './wishOrder'
import { migrateEvents, migratePlant, migrateVocab, needsMigration, tidyEvent, tidyPlant } from './migrate'
import { dropPhotos, refilePhoto } from './photos'
import { monthKeyOf } from './remoteFormat'
import type {
  Id,
  Origin,
  Parent,
  Plant,
  PlantEvent,
  PlantStatus,
  Sachets,
  SettleKind,
  System,
  VocabItem,
  VocabKind,
  WaterEvent,
} from './types'

export type State = {
  status: 'loading' | 'ready' | 'error'
  plants: readonly Plant[]
  events: readonly PlantEvent[]
  vocab: readonly VocabItem[]
  lastBackupAt: string | null
  /** The sachets hanging right now, or `null` when none do. */
  sachets: Sachets | null
  /** When the last ones came down without new ones going up. Kept so that
   *  taking them down can win from an older copy that says they still hang. */
  sachetsDownAt: string | null
}

const LAST_BACKUP_KEY = 'lastBackupAt'
const SACHETS_KEY = 'sachets'
const SACHETS_DOWN_KEY = 'sachetsDownAt'

let state: State = {
  status: 'loading',
  plants: [],
  events: [],
  vocab: [],
  lastBackupAt: null,
  sachets: null,
  sachetsDownAt: null,
}

const listeners = new Set<() => void>()

function commit(patch: Partial<State>): void {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

/** Exported for `sync.ts`, which watches the store the same way a component
 *  does rather than `store.ts` knowing sync exists at all. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getState(): State {
  return state
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, getState, getState)
}

// --- boot -------------------------------------------------------------------

// Set synchronously, before the first await, so StrictMode's double-invoked
// effect can't start a second read: `sync.ts` counts every post-boot commit
// as a real change, and a second `load()` racing the first would otherwise
// land one extra "change" that nobody made.
let loadStarted = false

export async function load(): Promise<void> {
  if (loadStarted) return
  loadStarted = true

  try {
    const [snapshot, lastBackupAt, sachets, sachetsDownAt] = await Promise.all([
      db.readAll(),
      db.readMeta<string>(LAST_BACKUP_KEY),
      db.readMeta<Sachets>(SACHETS_KEY),
      db.readMeta<string>(SACHETS_DOWN_KEY),
    ])

    const plants = snapshot.plants.map(migratePlant)
    const migrated = plants.filter((plant, index) => plant !== snapshot.plants[index])
    if (migrated.length > 0) await Promise.all(migrated.map((plant) => db.putPlant(plant)))

    // Version 2 waterings and the fertilizer list, corrected on the way in and
    // written straight back so the next boot has nothing to do.
    const events = migrateEvents(snapshot.events)
    const vocab = migrateVocab(snapshot.vocab)
    if (needsMigration(snapshot.events, snapshot.vocab)) {
      const changed = events.filter((event, index) => event !== snapshot.events[index])
      const dropped = snapshot.vocab.filter(
        (item) => !vocab.some((kept) => kept.id === item.id),
      )
      const renamed = vocab.filter((item) => !snapshot.vocab.includes(item))
      await Promise.all([
        ...changed.map((event) => db.putEvent(event)),
        ...renamed.map((item) => db.putVocab(item)),
        ...dropped.map((item) => db.deleteVocab(item.id)),
      ])
    }

    commit({
      ...snapshot,
      plants,
      events,
      vocab,
      lastBackupAt: lastBackupAt ?? null,
      sachets: sachets ?? null,
      sachetsDownAt: sachetsDownAt ?? null,
      status: 'ready',
    })
  } catch {
    commit({ status: 'error' })
  }
}

// --- one at a time ----------------------------------------------------------

/**
 * Every write to the collection runs one at a time. Each looks at what is
 * already there — does this plant have a watering today, what does the rest of
 * this record say — and what it writes only shows up once it has landed on
 * disk. Two started together both looked before either had: a double tap on
 * the drop logged two waterings, a place added twice was two places, and an
 * entry logged while a sync was writing its merge was written over by it.
 *
 * Nothing queued here may wait on something else queued here, or neither
 * would ever run. So the exported functions queue, and the ones they are built
 * from (`writeEvent`, `changeEvent`, `patchPlant`, `patchVocabItem`) do not.
 */
let writing: Promise<unknown> = Promise.resolve()

function serially<T>(write: () => Promise<T>): Promise<T> {
  const next = writing.then(write)
  writing = next.catch(() => undefined)
  // A promise of its own: the `catch` above counts as somebody having dealt
  // with `next`, and a write that failed with no one waiting on it would then
  // go by in silence — see the listener in `main.tsx`.
  return next.then((value) => value)
}

// --- plants -----------------------------------------------------------------

export type PlantDraft = {
  /** Set when editing; absent means a code gets drawn on save. */
  code?: string
  name: string
  genus: string
  species: string
  cross: string
  cultivar: string
  variegation: string
  locationId: Id | null
  system: System
  potSize: number | null
  mediumId: Id | null
  origin: Origin
  parent: Parent | null
  status: PlantStatus
  photoEventId?: Id | null
  tissueCulture?: boolean
  drawing?: string
  wish: boolean
  wishNote: string
}

export function savePlant(typed: PlantDraft): Promise<Plant> {
  return serially(() => writePlant(typed))
}

async function writePlant(typed: PlantDraft): Promise<Plant> {
  // Trimmed here, not only in the form: whatever calls this, no record goes
  // to disk with spaces around what was typed.
  const draft = tidyPlant(typed)
  const existing = draft.code ? findPlant(draft.code) : undefined
  const timestamp = nowISO()

  const code =
    existing?.code ??
    (await generatePlantCode(
      draft.genus,
      draft.name,
      new Set(state.plants.map((plant) => plant.code)),
    ))

  // A wish keeps its place on the list through every edit; a new one goes to
  // the bottom; a plant that has arrived has no place on it at all.
  const wishRank = draft.wish
    ? existing?.wish
      ? existing.wishRank
      : rankForNewWish(state.plants.filter((plant) => plant.wish && !plant.deleted))
    : undefined

  const plant: Plant = {
    ...draft,
    ...(wishRank === undefined ? {} : { wishRank }),
    code,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  }

  await db.putPlant(plant)
  commit({
    plants: existing
      ? state.plants.map((current) => (current.code === code ? plant : current))
      : [...state.plants, plant],
  })

  // Into a quarantine, the count starts — the day it arrived for a plant that
  // is new, today for one carried up there. Moving it out needs nothing
  // written: it is no longer standing in a quarantine, and that is the end.
  if (
    !plant.wish &&
    plant.locationId !== null &&
    plant.locationId !== existing?.locationId &&
    isQuarantinePlace(plant.locationId)
  ) {
    await writeEvent({
      type: 'settle',
      kind: 'quarantine',
      step: 'start',
      plantCode: code,
      date: existing ? nowISO() : (plant.origin.date ?? nowISO()),
    })
  }

  return plant
}

/**
 * Put a wish at `toIndex` on the wishlist, counted as the list stands now.
 * Usually writes the one wish that moved — see `wishOrder.ts` for when it
 * numbers them all. Not undoable: moving it back is the same gesture.
 */
export function moveWish(code: string, toIndex: number): Promise<void> {
  return serially(() => writeWishOrder(code, toIndex))
}

async function writeWishOrder(code: string, toIndex: number): Promise<void> {
  const ranks = ranksForMove(wishlist(state), code, toIndex)
  if (ranks.size === 0) return

  const timestamp = nowISO()
  const changed = state.plants
    .filter((plant) => ranks.has(plant.code))
    .map((plant) => ({ ...plant, wishRank: ranks.get(plant.code)!, updatedAt: timestamp }))

  await Promise.all(changed.map((plant) => db.putPlant(plant)))
  const byCode = new Map(changed.map((plant) => [plant.code, plant]))
  commit({ plants: state.plants.map((plant) => byCode.get(plant.code) ?? plant) })
}

function isQuarantinePlace(id: Id): boolean {
  const place = state.vocab.find((item) => item.id === id)
  return place !== undefined && !place.archived && (place.quarantineWeeks ?? 0) > 0
}

/**
 * Removing a plant removes its history too, as far as anyone can see — but
 * both land as tombstones, not a row deletion. Once sync exists, a plant or
 * event that is simply gone from local storage looks to a merge exactly like
 * "never got here yet," and the other device hands it straight back. Not
 * undoable, so the screen asks first.
 */
export function deletePlantForever(code: string): Promise<void> {
  return serially(() => tombstonePlant(code))
}

async function tombstonePlant(code: string): Promise<void> {
  const existing = findPlant(code)
  if (!existing) return

  const timestamp = nowISO()
  const events = await db.eventsForPlant(code)

  const tombstonedEvents = events
    .filter((event) => !event.deleted)
    .map((event) => ({ ...event, deleted: true }) as PlantEvent)
  await Promise.all(tombstonedEvents.map((event) => db.putEvent(event)))

  const plant: Plant = { ...existing, deleted: true, updatedAt: timestamp }
  await db.putPlant(plant)

  // The bytes go for real; the events keep their tombstones. See `dropPhotos`.
  await dropPhotos(events.filter((event) => event.photo).map((event) => event.id))

  const tombstonedById = new Map(tombstonedEvents.map((event) => [event.id, event]))
  commit({
    plants: state.plants.map((current) => (current.code === code ? plant : current)),
    events: state.events.map((event) => tombstonedById.get(event.id) ?? event),
  })
}

/**
 * A wish off the list. The same tombstone as any plant, but this one can be
 * put back for as long as its toast is up: a wish has no history to lose.
 */
export function takeOffWishlist(code: string): Promise<void> {
  return serially(() => tombstonePlant(code))
}

/** Back where it hung. Written as a new edit, so on every device it wins from
 *  the removal it takes back. */
export function putBackWish(wish: Plant): Promise<void> {
  return serially(async () => {
    const current = findPlant(wish.code)
    if (!current?.deleted) return
    const { deleted: _, ...rest } = current
    const plant: Plant = { ...rest, updatedAt: nowISO() }
    await db.putPlant(plant)
    commit({ plants: state.plants.map((each) => (each.code === plant.code ? plant : each)) })
  })
}

/**
 * Spell a genus, or one species of a genus, differently on every plant that
 * carries it — wishes included, since a wish is spelled the same way it will
 * be once it arrives. Matched exactly, capitals and all: "anthurium" and
 * "Anthurium" are two spellings, and fixing one is the point.
 *
 * Renaming onto a name that is already here merges the two, which is how a
 * typo is put right. The plant code stays: it goes on a sticker, and was
 * only ever drawn from the genus as it stood that day.
 *
 * Hands back how many plants changed, and the way back for exactly those. A
 * merge cannot be told apart afterwards, so this is the only moment to know.
 */
export type Renamed = { count: number; undo: () => Promise<void> }

export function renameName(
  target: { genus: string; species?: string },
  to: string,
): Promise<Renamed> {
  return serially(() => respellPlants(target, to))
}

async function respellPlants(
  target: { genus: string; species?: string },
  to: string,
): Promise<Renamed> {
  const nothing: Renamed = { count: 0, undo: () => Promise.resolve() }
  const spelled = to.trim()
  if (!spelled) return nothing
  const field = target.species === undefined ? 'genus' : 'species'

  const timestamp = nowISO()
  const before = state.plants.filter(
    (plant) =>
      !plant.deleted &&
      plant.genus.trim() === target.genus &&
      (target.species === undefined || plant.species.trim() === target.species) &&
      plant[field] !== spelled,
  )
  if (before.length === 0) return nothing
  await putPlants(before.map((plant) => ({ ...plant, [field]: spelled, updatedAt: timestamp })))

  const was = new Map(before.map((plant) => [plant.code, plant[field]]))
  return {
    count: before.length,
    undo: () =>
      serially(() =>
        putPlants(
          state.plants
            // One respelled again since is left as it was last written.
            .filter((plant) => was.has(plant.code) && !plant.deleted && plant[field] === spelled)
            .map((plant) => ({ ...plant, [field]: was.get(plant.code)!, updatedAt: nowISO() })),
        ),
      ),
  }
}

async function putPlants(changed: readonly Plant[]): Promise<void> {
  if (changed.length === 0) return
  await Promise.all(changed.map((plant) => db.putPlant(plant)))
  const byCode = new Map(changed.map((plant) => [plant.code, plant]))
  commit({ plants: state.plants.map((plant) => byCode.get(plant.code) ?? plant) })
}

async function patchPlant(code: string, patch: Partial<Plant>): Promise<Plant | null> {
  const existing = findPlant(code)
  if (!existing) return null

  const plant: Plant = { ...existing, ...patch, updatedAt: nowISO() }
  await db.putPlant(plant)
  commit({ plants: state.plants.map((current) => (current.code === code ? plant : current)) })

  return plant
}

/** Which photograph stands for the plant. `null` goes back to the default,
 *  which is whichever is newest — see `Plant.photoEventId`. */
export async function choosePhoto(code: string, eventId: Id | null): Promise<void> {
  await serially(() => patchPlant(code, { photoEventId: eventId }))
}

function findPlant(code: string): Plant | undefined {
  return state.plants.find((plant) => plant.code === code)
}

// --- events -----------------------------------------------------------------

/** What a caller supplies: the type-specific fields, and optionally a date.
 *  The timestamp is the store's business, and so is the id — except for the one
 *  caller that has to know it in advance, because it wrote a photograph under
 *  it before deciding the entry was worth keeping.
 *
 *  Distributed over the union on purpose — a plain `Omit` on a union keeps only
 *  the keys every member shares, which would silently drop `text`, `fertilized`
 *  and the rest. */
type DraftOf<T> = T extends unknown
  ? Omit<T, 'id' | 'date' | 'deleted'> & { id?: string; date?: string }
  : never
export type EventDraft = DraftOf<PlantEvent>

/**
 * The watering already on the books for that plant on that day, if there is one.
 *
 * The day is the local calendar day the entry is *dated*, not the day it was
 * typed — back-dating a watering in the log sheet has to meet the same rule as
 * pressing the drop, or the sheet quietly becomes the way around it.
 */
function wateringThatDay(plantCode: string, iso: string): WaterEvent | null {
  const day = isoToInputValue(iso)
  const found = state.events.find(
    (event) =>
      event.type === 'water' &&
      !event.deleted &&
      event.plantCode === plantCode &&
      isoToInputValue(event.date) === day,
  )
  return (found as WaterEvent | undefined) ?? null
}

/**
 * Hands back the record it wrote, because a photograph has to be filed under
 * the id this just drew.
 *
 * A plant is watered once a day. Fertiliser is not a second thing you do to it
 * — it is something that was in the water — so the two cannot both stand on one
 * day as separate entries. A second press folds into the first and restates
 * what that day's watering was: press fertiliser and the entry carries it,
 * press water again and it does not. The last press is the correction, which is
 * what makes a mis-tap fixable without going into the log to edit a row.
 *
 * A picture the folded press was carrying moves to the entry that stands, bytes
 * and all — they are filed under an event id, so the record alone would be a
 * promise of a photograph that never loads. If that entry already had one, the
 * new picture replaces it, for the same reason the fertiliser flag follows the
 * last press: one watering a day means one row to look at, and a second
 * photograph filed beside it as an entry of its own would be the duplicate this
 * rule exists to prevent.
 *
 * This lives here rather than in the two buttons that call it, so the drop and
 * the log sheet cannot drift into disagreeing about the rule.
 */
export function logEvent(draft: EventDraft): Promise<PlantEvent> {
  return serially(() => writeEvent(draft))
}

async function writeEvent(draft: EventDraft): Promise<PlantEvent> {
  const event = tidyEvent({ ...draft, id: draft.id ?? newId(), date: draft.date ?? nowISO() } as PlantEvent)

  if (event.type === 'water') {
    const standing = wateringThatDay(event.plantCode, event.date)
    if (standing) {
      const patch: Partial<WaterEvent> = {}
      if (event.fertilized !== standing.fertilized) patch.fertilized = event.fertilized

      // Moving the bytes onto the standing entry's key also overwrites whatever
      // was filed there before, so replacing a picture leaves nothing stranded.
      if (event.photo && (await refilePhoto(event.id, standing.id))) {
        patch.photo = event.photo
      }

      if (Object.keys(patch).length > 0) await changeEvent(standing.id, patch)
      return state.events.find((current) => current.id === standing.id) ?? standing
    }
  }

  await db.putEvent(event)
  commit({ events: [...state.events, event] })

  // Repotting changes the plant itself, not just the log.
  if (event.type === 'repot') {
    const before = findPlant(event.plantCode)
    if (before) {
      await patchPlant(event.plantCode, {
        potSize: event.toSize ?? before.potSize,
        mediumId: event.mediumId ?? before.mediumId,
        system: event.toSystem ?? before.system,
      })
    }
  }

  return event
}

/**
 * Change an entry that is already in the log.
 *
 * Editing is not undoable the way logging is — you are looking straight at the
 * thing you changed, and the form you changed it in is still on screen. The
 * record keeps its id and its place, so a merge sees one row, not two.
 */
export function updateEvent(id: string, patch: Partial<PlantEvent>): Promise<void> {
  return serially(() => changeEvent(id, patch))
}

async function changeEvent(id: string, patch: Partial<PlantEvent>): Promise<void> {
  const event = state.events.find((candidate) => candidate.id === id)
  if (!event || event.deleted) return

  const next = tidyEvent({ ...event, ...patch } as PlantEvent)
  await db.putEvent(next)
  // The repo files a photograph by its entry's month, so one that moves month
  // has to go up again under the path the entry now points at.
  if (next.photo && monthKeyOf(next.date) !== monthKeyOf(event.date)) {
    await db.markPhotoUnsynced(id)
  }
  commit({ events: state.events.map((current) => (current.id === id ? next : current)) })

  // Correcting the latest repot corrects the plant it changed, the same way
  // logging it did.
  if (next.type === 'repot' && latestRepotOf(next.plantCode)?.id === id) {
    const before = findPlant(next.plantCode)
    if (before) {
      await patchPlant(next.plantCode, {
        potSize: next.toSize ?? before.potSize,
        mediumId: next.mediumId ?? before.mediumId,
        system: next.toSystem ?? before.system,
      })
    }
  }
}

function latestRepotOf(plantCode: string): PlantEvent | undefined {
  return state.events
    .filter((event) => event.type === 'repot' && !event.deleted && event.plantCode === plantCode)
    .sort((a, b) => b.date.localeCompare(a.date))[0]
}

/** A deletion is a tombstone, never a removal: an append-only log that forgets
 *  a row will have it handed straight back by the next merge. */
export function removeEvent(id: string): Promise<void> {
  return serially(() => tombstoneEvent(id))
}

async function tombstoneEvent(id: string): Promise<void> {
  const event = state.events.find((candidate) => candidate.id === id)
  if (!event || event.deleted) return

  const tombstone = { ...event, deleted: true } as PlantEvent
  await db.putEvent(tombstone)
  commit({ events: state.events.map((current) => (current.id === id ? tombstone : current)) })
}

/**
 * Put a removed entry back: the Undo behind every "removed".
 *
 * As a copy under an id of its own. The tombstone may already be on the other
 * device, and there it wins from anything that says otherwise, so the old id
 * is spent. Its photograph moves along, and so does being the plant's picture.
 */
export function restoreEvent(id: string): Promise<void> {
  return serially(async () => {
    const gone = state.events.find((candidate) => candidate.id === id)
    if (!gone?.deleted) return
    // Watered again since: that day has its one watering already.
    if (gone.type === 'water' && wateringThatDay(gone.plantCode, gone.date)) return

    const back = { ...gone, id: newId() } as PlantEvent
    delete back.deleted
    // A picture this device never had cannot come along, and an entry must not
    // promise one that will not load.
    if (back.photo && !(await refilePhoto(id, back.id))) delete back.photo

    await db.putEvent(back)
    commit({ events: [...state.events, back] })
    if (back.photo && findPlant(back.plantCode)?.photoEventId === id) {
      await patchPlant(back.plantCode, { photoEventId: back.id })
    }
  })
}

/**
 * Water a whole room from Today in one press.
 *
 * Each one goes through `logEvent`, so a plant in the room that already had
 * water today folds into that entry rather than gaining a second.
 */
export async function waterPlants(plantCodes: readonly string[]): Promise<void> {
  for (const plantCode of plantCodes) {
    await logEvent({ type: 'water', plantCode, fertilized: true })
  }
}

/**
 * Say these cachepots have been emptied, all in one go.
 *
 * Written straight to the log with no folding: Today only offers a pot that has
 * nothing of this kind after its watering, so a second press on the same pot
 * is the row's own undo — `removeEvent` on the entry this wrote. The one way
 * round that is a second press landing before the first has committed, which
 * `emptying` drops: a pot emptied twice would need taking back twice.
 */
const emptying = new Set<string>()

export async function emptyPots(plantCodes: readonly string[]): Promise<void> {
  const codes = plantCodes.filter((code) => !emptying.has(code))
  if (codes.length === 0) return
  for (const code of codes) emptying.add(code)

  try {
    const date = nowISO()
    const written: PlantEvent[] = codes.map((plantCode) => ({
      id: newId(),
      type: 'drain',
      plantCode,
      date,
    }))

    await serially(async () => {
      await Promise.all(written.map((event) => db.putEvent(event)))
      commit({ events: [...state.events, ...written] })
    })
  } finally {
    for (const code of codes) emptying.delete(code)
  }
}

// --- settling in ------------------------------------------------------------

/**
 * Begin one of the few weeks of different care — see `settling.ts`. Dated the
 * way any entry is, so the repot sheet can start pon on the day of the repot.
 */
export function startSettling(plantCode: string, kind: SettleKind, date?: string): Promise<PlantEvent> {
  return logEvent({ type: 'settle', kind, step: 'start', plantCode, date })
}

/** Two weeks more, for a plant that is not ready when its weeks are up. */
export function settleLonger(plantCode: string, kind: SettleKind): Promise<PlantEvent> {
  return logEvent({ type: 'settle', kind, step: 'longer', plantCode })
}

/** A plant from tissue culture that came already used to the air: stop
 *  offering to harden it off. */
export function skipHardening(plantCode: string): Promise<PlantEvent> {
  return logEvent({ type: 'settle', kind: 'harden', step: 'skip', plantCode })
}

/** Out of pon before its weeks are up — back into soil, say, at a repot that
 *  was not into passive hydro. */
export function stopPon(plantCode: string): Promise<PlantEvent> {
  return logEvent({ type: 'settle', kind: 'pon', step: 'skip', plantCode })
}

/**
 * The lid was off today. Once a day, like emptying a cachepot: a second press
 * is the row's own undo, which takes this entry back out with `removeEvent`.
 */
const airing = new Set<string>()

export async function airPlants(plantCodes: readonly string[]): Promise<void> {
  const today = isoToInputValue(nowISO())
  const codes = plantCodes.filter(
    (code) =>
      !airing.has(code) &&
      !state.events.some(
        (event) =>
          event.type === 'aired' &&
          !event.deleted &&
          event.plantCode === code &&
          isoToInputValue(event.date) === today,
      ),
  )
  if (codes.length === 0) return
  for (const code of codes) airing.add(code)

  try {
    const date = nowISO()
    const written: PlantEvent[] = codes.map((plantCode) => ({
      id: newId(),
      type: 'aired',
      plantCode,
      date,
    }))
    await serially(async () => {
      await Promise.all(written.map((event) => db.putEvent(event)))
      commit({ events: [...state.events, ...written] })
    })
  } finally {
    for (const code of codes) airing.delete(code)
  }
}

/**
 * Felt the soil, and it was still wet — see `WetEvent`. Once a day, like an
 * airing: a plant already found wet today is left as it is, and the row's own
 * undo takes the entry back out with `removeEvent`.
 */
export function foundWet(plantCode: string): Promise<PlantEvent | null> {
  return serially(async () => {
    const today = isoToInputValue(nowISO())
    const already = state.events.some(
      (event) =>
        event.type === 'wet' &&
        !event.deleted &&
        event.plantCode === plantCode &&
        isoToInputValue(event.date) === today,
    )
    if (already) return null
    return writeEvent({ type: 'wet', plantCode })
  })
}

/**
 * Which place is the quarantine, and for how many weeks — or `null` for none.
 * There is one: marking a place clears whichever was marked before, so two
 * attics can never disagree about how long a newcomer stays.
 */
export function setQuarantinePlace(id: Id | null, weeks: number): Promise<void> {
  return serially(() => markQuarantinePlace(id, weeks))
}

async function markQuarantinePlace(id: Id | null, weeks: number): Promise<void> {
  for (const item of state.vocab) {
    if (item.kind !== 'location') continue
    const next = item.id === id ? weeks : null
    if ((item.quarantineWeeks ?? null) !== next) await patchVocabItem(item.id, { quarantineWeeks: next })
  }
}

/** Paint a room. One write to the place, so it follows the place through a
 *  rename and reaches every plant standing in it. */
export function paintPlace(id: Id, paint: string): Promise<void> {
  return serially(() => patchVocabItem(id, { paint }))
}

/** Take today's watering of these plants back out: the undo on a room's shelf.
 *  One with a photograph on it is more than a tick and stays, to be removed
 *  from the plant's own history, where the picture is in view. */
export async function takeBackWater(plantCodes: readonly string[]): Promise<void> {
  const codes = new Set(plantCodes)
  const today = isoToInputValue(nowISO())
  const waterings = state.events.filter(
    (event) =>
      event.type === 'water' &&
      !event.deleted &&
      !event.photo &&
      codes.has(event.plantCode) &&
      isoToInputValue(event.date) === today,
  )
  await Promise.all(waterings.map((event) => removeEvent(event.id)))
}

const SETTLE_NAMES: Record<SettleKind, string> = {
  harden: 'Hardening off',
  pon: 'Into pon',
  quarantine: 'Into quarantine',
}

/** One sentence describing what happened, without the plant's name. */
export function describeEvent(event: PlantEvent): string {
  switch (event.type) {
    case 'water':
      return 'Water'
    case 'repot':
      return 'Repot'
    case 'leaf':
      return 'New leaf'
    case 'bloom':
      return 'Blooming'
    case 'note':
      return 'Note'
    case 'photo':
      return 'Photo'
    case 'drain':
      return 'Pot emptied'
    case 'settle':
      if (event.step === 'skip') {
        return event.kind === 'pon' ? 'Into pon stopped' : 'Already used to the air'
      }
      if (event.step === 'longer') return `${SETTLE_NAMES[event.kind]}: two weeks longer`
      return SETTLE_NAMES[event.kind]
    case 'aired':
      return 'Lid off'
    case 'wet':
      return 'Still moist'
  }
}

// --- growing lists ----------------------------------------------------------

/** Look a name up, or add it. This is what makes places, mediums and
 *  mediums lists you pick from instead of text you retype. */
export function ensureVocabItem(kind: VocabKind, name: string): Promise<Id | null> {
  return serially(() => findOrAddVocabItem(kind, name))
}

async function findOrAddVocabItem(kind: VocabKind, name: string): Promise<Id | null> {
  const trimmed = name.trim()
  if (!trimmed) return null

  const existing = state.vocab.find(
    (item) => item.kind === kind && item.name.toLowerCase() === trimmed.toLowerCase(),
  )
  if (existing) return existing.id

  const timestamp = nowISO()
  const item: VocabItem = {
    id: newId(),
    kind,
    name: trimmed,
    archived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  await db.putVocab(item)
  commit({ vocab: [...state.vocab, item] })

  return item.id
}

export async function renameVocabItem(id: Id, name: string): Promise<void> {
  await serially(() => patchVocabItem(id, { name: name.trim() }))
}

/** Archived, never deleted, so a plant or an event from years back keeps
 *  resolving to something readable. */
export async function setVocabArchived(id: Id, archived: boolean): Promise<void> {
  await serially(() => patchVocabItem(id, { archived }))
}

async function patchVocabItem(id: Id, patch: Partial<VocabItem>): Promise<void> {
  const existing = state.vocab.find((item) => item.id === id)
  if (!existing) return

  const item: VocabItem = { ...existing, ...patch, updatedAt: nowISO() }
  await db.putVocab(item)
  commit({ vocab: state.vocab.map((current) => (current.id === id ? item : current)) })
}

// --- backup -----------------------------------------------------------------

export function replaceEverything(snapshot: db.Snapshot): Promise<void> {
  return serially(async () => {
    await db.replaceAll(snapshot)
    commit(snapshot)
  })
}

// --- merging ----------------------------------------------------------------

/** What a merge makes of the collection as it stands. */
export type Merged = db.Snapshot & Pick<State, 'sachets' | 'sachetsDownAt'>

/**
 * Take in what `merge` makes of the collection, for `sync.ts`.
 *
 * It is handed the state at the moment its turn comes, not the state when the
 * round began, and no other write runs until it has landed — so something
 * logged in the middle of a sync is either in the merge or comes after it.
 * Only the records the merge changed are written.
 */
export function applyMerge(merge: (current: State) => Merged): Promise<Merged> {
  return serially(async () => {
    const before = state
    const merged = merge(before)

    const changed = {
      plants: changedIn(merged.plants, before.plants),
      events: changedIn(merged.events, before.events),
      vocab: changedIn(merged.vocab, before.vocab),
    }
    const records = changed.plants.length + changed.events.length + changed.vocab.length
    const sachets =
      merged.sachets !== before.sachets || merged.sachetsDownAt !== before.sachetsDownAt
    if (records === 0 && !sachets) return merged

    if (records > 0) await db.putAll(changed)
    if (sachets) await writeSachets(merged.sachets, merged.sachetsDownAt)
    commit(merged)
    return merged
  })
}

function changedIn<T>(merged: readonly T[], before: readonly T[]): T[] {
  const known = new Set(before)
  return merged.filter((record) => !known.has(record))
}

// --- sachets ----------------------------------------------------------------

/**
 * Hang a new batch. There is one record, so this overwrites the old one rather
 * than appending: the sachets that came down answer no question anybody asks.
 *
 * `null` takes them down entirely, which is also how the reminder is switched
 * off — a written record and a silent screen would be two truths.
 */
export function hangSachets(sachets: { week: number; hungOn: string } | null): Promise<void> {
  return serially(async () => {
    const timestamp = nowISO()
    const next = sachets === null ? null : { ...sachets, updatedAt: timestamp }
    const downAt = sachets === null ? timestamp : null
    await writeSachets(next, downAt)
    commit({ sachets: next, sachetsDownAt: downAt })
  })
}

async function writeSachets(sachets: Sachets | null, downAt: string | null): Promise<void> {
  await db.writeMeta(SACHETS_KEY, sachets)
  await db.writeMeta(SACHETS_DOWN_KEY, downAt)
}

export async function markBackedUp(): Promise<void> {
  const timestamp = nowISO()
  await db.writeMeta(LAST_BACKUP_KEY, timestamp)
  commit({ lastBackupAt: timestamp })
}
