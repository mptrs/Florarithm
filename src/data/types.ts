/**
 * The whole data model.
 *
 * Two kinds of thing: `Plant` records, which change, and `PlantEvent` records,
 * which never do. Anything you see on a screen — days since water, leaves this
 * year, collection value, average rhythm — is derived from these at render time
 * and stored nowhere. Never persist a derived value.
 *
 * Places and mediums are entities with ids rather than free text,
 * so renaming one moves every plant and every logged event with it instead of
 * leaving three spellings behind.
 */

export type Id = string

/** Passive hydro was stored as `semi-hydro` until December 2026; `migrate.ts`
 *  renames it on the way in. */
export type System = 'hydro' | 'passive-hydro' | 'soil'
export const SYSTEMS: readonly System[] = ['hydro', 'passive-hydro', 'soil']

/**
 * The trade terms a label actually carries.
 *
 * A plain select, because that is the control the rest of the app uses for a
 * short fixed set and a browser's own suggest popup is not that control. Six
 * covers the labels you meet; a plant already carrying something else keeps
 * it, and the field offers it back rather than quietly dropping it.
 */
export const VARIEGATIONS: readonly string[] = [
  'albo',
  'aurea',
  'mint',
  'variegata',
  'splash',
  'tricolor',
]

export type PlantStatus = 'active' | 'dormant' | 'died' | 'given-away'
export const PLANT_STATUSES: readonly PlantStatus[] = ['active', 'dormant', 'died', 'given-away']

export type PropagationMethod = 'cutting' | 'corm' | 'division' | 'seed'
export const PROPAGATION_METHODS: readonly PropagationMethod[] = [
  'cutting',
  'corm',
  'division',
  'seed',
]

/** `own-cutting` is no longer offered — a plant off one of yours says so in its
 *  `parent` — but it stays readable for a plant recorded before that, whose
 *  parent was never in the app. */
export type OriginType = 'nursery' | 'shop' | 'trade' | 'own-cutting' | 'gift'
export const ORIGIN_TYPES: readonly OriginType[] = [
  'nursery',
  'shop',
  'trade',
  'gift',
]

export type Origin = {
  type: OriginType | null
  /** Shop, nursery or person. Free text on purpose: it is a fact about one
   *  purchase, not a list you pick from twice. */
  from: string
  /** ISO date. When it entered the collection, not when the record was made. */
  date: string | null
  price: number | null
}

export type Parent = {
  code: string
  method: PropagationMethod
}

export type Plant = {
  /** `MON-8F3A`. The primary key, and the thing printed on the sticker. */
  code: string
  name: string
  /** Almost always present — it is what the plant code is drawn from. */
  genus: string
  /** The specific epithet alone, e.g. `deliciosa`. Often blank: not every
   *  plant on a windowsill has been identified past its genus. */
  species: string
  /**
   * The parentage of a hybrid, written the way the label writes it:
   * `papillilaminum × crystallinum`. Takes the place of `species`, never sits
   * beside it — a plant is a species or it is a cross, and the form enforces
   * that by greying out whichever one you did not start typing in.
   *
   * Its own field rather than a value in `species` because it is not an
   * epithet, and rather than a value in `cultivar` because quoting it would
   * claim a bred, named variety that nobody registered. Most collector
   * Anthuriums are exactly this: a cross with no cultivar at all.
   *
   * One string and not a seed/pollen pair. Parentage in a collection is often
   * a chain — `(papillilaminum × crystallinum) × papillilaminum` — or half
   * known, and two boxes would only mean the whole thing gets typed into the
   * first one anyway. The `×` is the real multiplication sign; a lone `x` is
   * turned into one as you type, so the collection does not end up spelled two
   * ways. See `normalizeCross`.
   */
  cross: string
  /** No quotes — those are added wherever this is displayed. A cultivar on a
   *  cross is a selection out of that cross, and is displayed as one. */
  cultivar: string
  /**
   * `albo`, `aurea`, `tricolor`. The bit that comes after the cultivar on the
   * label, unquoted, because it names a mutation rather than a bred variety.
   *
   * Its own field and not part of `cultivar` for two reasons. Quoting it would
   * be wrong — 'Ninja albo' is not the name of anything — and a collection full
   * of albos is a thing you look for, which a term buried in someone else's
   * spelling inside a free-text field can never answer.
   *
   * Where the line falls is a judgement the app does not make: 'Tricolor' is a
   * registered cultivar on a Hoya and a description on a Stromanthe, and no
   * rule tells the two apart. Whichever field it is typed into is the one it
   * belongs in.
   */
  variegation: string
  locationId: Id | null
  system: System
  /** Diameter in cm. */
  potSize: number | null
  mediumId: Id | null
  origin: Origin
  parent: Parent | null
  status: PlantStatus
  /**
   * Which photograph stands for the plant, by the id of the entry carrying it.
   *
   * Absent means "the newest one", which is the right answer almost always and
   * needs no upkeep. This is set only when you disagree with it — a close-up of
   * one leaf is a true record and a poor portrait. A choice, not a cached
   * value, which is why storing it does not break the rule next door: if the
   * entry it names is deleted, the newest picture quietly takes over again.
   */
  photoEventId?: Id | null
  /**
   * Came out of a lab jar rather than off another plant. A fact about where it
   * came from, true for good — like variegation, not a stage it passes
   * through. What it does change is that the plant has to get used to the air
   * once it is growing, which is `SettleEvent` with kind `harden`; ticking
   * this starts nothing by itself.
   *
   * Optional, and absent means no: every plant written before it existed is
   * simply not from tissue culture, so there is nothing to migrate.
   */
  tissueCulture?: boolean
  /**
   * Which drawing stands for the plant in every list, when you disagree with
   * the one its name gives it. The id of a kind in `art/kinds.ts`.
   *
   * Absent means "read it off the name", which needs no upkeep: fix a species
   * and the drawing follows. A choice, not a cached value, the same way
   * `photoEventId` is; an id the app does not know falls back to the name.
   */
  drawing?: string
  /** On the wishlist, not in your possession yet. A flag rather than a separate
   *  table, so "I have this now" is one field change and the record keeps its
   *  code, its name and its history. */
  wish: boolean
  wishNote: string
  /**
   * Where this wish stands on the wishlist: lower comes first, so the one you
   * want most is at the top. A number between its neighbours rather than a
   * position, so moving one wish writes that one record and nothing else —
   * see `wishOrder.ts`.
   *
   * Optional, and absent means "not placed yet": wishes written before the
   * order existed sort by name until the first one is moved, and the first
   * move writes the whole order down.
   */
  wishRank?: number
  createdAt: string
  /** Bumped on every write. Sync uses it to pick a winner between two devices. */
  updatedAt: string
  /** Tombstone, same reasoning as `PlantEvent.deleted`: a removed plant still
   *  has to be visible to a merge, or the other device just brings it back. */
  deleted?: boolean
}

export type EventType =
  | 'water'
  | 'repot'
  | 'leaf'
  | 'bloom'
  | 'note'
  | 'photo'
  | 'drain'
  | 'settle'
  | 'aired'
  | 'wet'
export const EVENT_TYPES: readonly EventType[] = [
  'water',
  'repot',
  'leaf',
  'bloom',
  'note',
  'photo',
  'drain',
  'settle',
  'aired',
  'wet',
]

/**
 * The mark left on an event by a photograph. Present means "there is a picture
 * for this entry"; the pixels themselves live in IndexedDB locally and, once
 * synced, as their own file in the repo — see `photoFilePath`.
 *
 * Only the shape is here, and only as a hint for reserving the right box before
 * the bytes arrive. Nothing is derived from it and nothing breaks if it turns
 * out to disagree with the file by a pixel.
 */
export type EventPhoto = {
  width: number
  height: number
}

type EventBase = {
  id: Id
  plantCode: string
  /** ISO timestamp. */
  date: string
  /** Set when a photograph was taken for this entry. Any kind of event can
   *  carry one: the new leaf you photographed, the note with a picture in it,
   *  the plant as it looked the day it was repotted. */
  photo?: EventPhoto
  /** Tombstone. Events are append-only, so a deletion is a flag and never a
   *  removal — otherwise a merge would resurrect it. */
  deleted?: boolean
}

export type WaterEvent = EventBase & {
  type: 'water'
  /** Whether fertiliser went in with the water. This used to be a reference to
   *  a named brand, plus a "flushed the pot first" flag. Both were written
   *  often and read back never, so they are one boolean now. */
  fertilized: boolean
}

export type RepotEvent = EventBase & {
  type: 'repot'
  fromSize: number | null
  toSize: number | null
  mediumId: Id | null
  /** Moving a plant from soil into pon happens at a repot, so the system
   *  changes the way the pot and the medium do. Absent on entries logged
   *  before the repot asked. */
  fromSystem?: System
  toSystem?: System
  reason: string
}

/** New leaf: the date and nothing else. Deliberate. */
export type LeafEvent = EventBase & { type: 'leaf' }

/** Blooming: one moment, same as a new leaf. */
export type BloomEvent = EventBase & { type: 'bloom' }

export type NoteEvent = EventBase & {
  type: 'note'
  text: string
  /**
   * Days this plant stood on the wishlist, set once when the wish became a
   * plant and never afterwards.
   *
   * A field rather than words inside `text`, and a note rather than a type of
   * its own: what got written down is an ordinary note in your own words — the
   * wait is the one thing the app knows and you did not type, so it is the one
   * thing it stores separately and draws its own mark for. Keeping it out of
   * `text` also means editing the note cannot silently rewrite the count.
   */
  fromWishlist?: number
}

/** Just a picture: nothing happened to the plant, this is what it looks like
 *  now. The one event type that is meaningless without its `photo`. */
export type PhotoEvent = EventBase & { type: 'photo' }

/**
 * The water that ran through a plant on soil, poured out of the cachepot the
 * day after. Nothing but the moment, like a new leaf.
 *
 * An event rather than a flag on the watering it follows, because events are
 * never edited: a flag would be a write to an old record, and a merge would
 * have to decide whose copy of that watering wins. Whether a pot still needs
 * emptying is read back out of the log — soil, watered before today, nothing
 * of this type since — the same way days-since-water is.
 *
 * A chore, not something that happened to the plant, so the history leaves it
 * out: a row under every watering would say nothing that the watering above it
 * had not already said.
 */
export type DrainEvent = EventBase & { type: 'drain' }

/**
 * The few weeks a plant needs looking after differently: getting used to the
 * air after the lab, watered from the top after the move from soil to pon,
 * kept apart in a quarantine.
 *
 * Only the moments are written. How long each one lasts and what it asks for
 * on a given day is fixed in `settling.ts` and read off the date, the same
 * way days-since-water is — so there is no "week 2" stored anywhere to fall
 * out of step with the calendar, and nothing to clear when it is over.
 *
 * `start` begins one. `longer` adds two weeks, for a plant that is not ready
 * yet. `skip` says a plant from tissue culture never needs it — bought already
 * used to the air — so it stops being offered.
 */
export type SettleKind = 'harden' | 'pon' | 'quarantine'
export const SETTLE_KINDS: readonly SettleKind[] = ['harden', 'pon', 'quarantine']

export type SettleEvent = EventBase & {
  type: 'settle'
  kind: SettleKind
  step: 'start' | 'longer' | 'skip'
}

/**
 * The lid was off today, while hardening off. Nothing but the moment, and a
 * chore rather than something that happened to the plant, so it stays out of
 * the history the way an emptied cachepot does.
 */
export type AiredEvent = EventBase & { type: 'aired' }

/**
 * Felt the soil and it was still wet: the plant was owed water by its rhythm,
 * and did not need it. Nothing but the moment.
 *
 * Not a watering, so the rhythm never reads it — `waterRhythm` counts only
 * water, and the longer gaps a winter brings pull the rhythm up on their own.
 * What it changes is Today: a plant checked after its last watering waits
 * half its rhythm from the check (see `RECHECK`), then is owed again. A
 * chore rather than something that happened to the plant, so the history
 * leaves it out, the way it does an emptied cachepot.
 */
export type WetEvent = EventBase & { type: 'wet' }

export type PlantEvent =
  | WaterEvent
  | RepotEvent
  | LeafEvent
  | BloomEvent
  | NoteEvent
  | PhotoEvent
  | DrainEvent
  | SettleEvent
  | AiredEvent
  | WetEvent

/**
 * The sachets of predatory mites hanging in the collection.
 *
 * Not an event, and not a list. Nothing about a sachet belongs to one plant —
 * they hang through the whole collection at once — and nothing is ever asked
 * of the ones that came down, so the record is a single pair that the next
 * batch overwrites: the week printed on the packet, and the day it went up.
 *
 * `null` means none hang, which is also how the reminder is switched off.
 * How long they last is `SACHET_DAYS` and not a field: it is what the packet
 * claims, and it is the same claim on every packet.
 */
export type Sachets = {
  /** ISO week, as printed. 1–53, and not derived from `hungOn` — a packet
   *  that sat in a drawer says a week that has already passed. */
  week: number
  /** ISO timestamp of the day they went up. */
  hungOn: string
  /** Bumped on every write, so two devices can pick a winner. */
  updatedAt: string
}

/** How long a sachet releases predatory mites. Four weeks, per Rootsum. */
export const SACHET_DAYS = 28

export type VocabKind = 'location' | 'medium'
export const VOCAB_KINDS: readonly VocabKind[] = ['location', 'medium']

/** A growing list: what you type once is there to pick the next time. Entries
 *  are archived, never deleted, so a reference from 2027 never dangles. */
export type VocabItem = {
  id: Id
  kind: VocabKind
  name: string
  archived: boolean
  /**
   * A place that is a quarantine, and how many weeks a newcomer stays there.
   * Places only. Absent or `null` means an ordinary place — which is every
   * place written before this existed.
   *
   * On the place rather than on the plant: "in quarantine" is where a plant
   * stands, not something it is, so moving it out is all it takes to end it.
   */
  quarantineWeeks?: number | null
  /**
   * What the room is painted: one of the names in `art/paint.ts`. Places only.
   * Absent means nobody picked one, and the room gets the next paint in line —
   * see `paintOf`.
   */
  paint?: string
  createdAt: string
  /** Bumped on every write. Sync uses it to pick a winner between two devices. */
  updatedAt: string
}

/**
 * What IndexedDB holds for one photograph, keyed by the id of the event it
 * belongs to.
 *
 * Local only. It is in neither `Backup` nor `plants.json`: the bytes travel to
 * the private repo as their own file, and the event's `photo` field is what
 * says the file should exist. That keeps a hundred megabytes of JPEG out of a
 * document that is read and rewritten in full on every sync.
 */
export type StoredPhoto = {
  eventId: Id
  /**
   * The JPEG's bytes, and not a `Blob`, which is what this obviously wants to
   * be. WebKit fails a `Blob` put into IndexedDB with "Error preparing
   * Blob/File data to be stored in object store" — a long-standing bug, and
   * WebKit is the engine this app has to work on. Bytes go in without
   * complaint, and a `Blob` is reassembled on the way out, where the mime type
   * below is what makes that lossless.
   */
  bytes: ArrayBuffer
  type: string
  width: number
  height: number
  /**
   * Whether the repo already has this file. `0`/`1` rather than a boolean
   * because IndexedDB will not index one: a boolean is not a valid key, and
   * this is indexed so the upload pass can find its work without reading every
   * photograph's bytes off disk to look at a flag.
   */
  synced: 0 | 1
}

/** The export file, and in M2 the shape that goes to the private repo. */
export type Backup = {
  format: 'florarithm'
  version: 3
  exportedAt: string
  plants: Plant[]
  events: PlantEvent[]
  vocab: VocabItem[]
  /** Absent in every file written before the sachets existed, and absent
   *  again once none hang — which is why it is optional rather than a
   *  version bump: an old file read as a new one is simply a collection
   *  with no sachets in it. */
  sachets?: Sachets | null
}

export const BACKUP_FORMAT = 'florarithm' as const
/** Bumped when a plant's shape changes in a way that would corrupt an old
 *  file if it were read as the new shape — the genus/species/cultivar split
 *  being the reason for 2. */
export const BACKUP_VERSION = 3 as const
/** Versions this app can still read. A 2 is migrated on the way in — see
 *  `migrate.ts` — because the sync repo and every backup on disk are 2. */
export const READABLE_BACKUP_VERSIONS: readonly number[] = [2, 3]
