/**
 * IndexedDB.
 *
 * Used as record storage, not as a query engine: fifty plants and a few
 * thousand events live in memory (see `store.ts`) and are filtered there in
 * microseconds. What this layer has to do well is write **one record at a
 * time** — logging a watering must not rewrite the whole collection — and
 * survive Safari deciding to hand back an error instead of a database.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Plant, PlantEvent, StoredPhoto, VocabItem, VocabKind } from './types'

const DATABASE_NAME = 'florarithm'
const DATABASE_VERSION = 2

interface FlorarithmDB extends DBSchema {
  plants: { key: string; value: Plant }
  events: { key: string; value: PlantEvent; indexes: { 'by-plant': string } }
  vocab: { key: string; value: VocabItem; indexes: { 'by-kind': VocabKind } }
  photos: { key: string; value: StoredPhoto; indexes: { 'by-synced': number } }
  meta: { key: string; value: unknown }
}

type Database = IDBPDatabase<FlorarithmDB>

let connection: Promise<Database> | null = null

function db(): Promise<Database> {
  if (connection) return connection

  const opening: Promise<Database> = openDB<FlorarithmDB>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore('plants', { keyPath: 'code' })

        const events = database.createObjectStore('events', { keyPath: 'id' })
        events.createIndex('by-plant', 'plantCode')

        const vocab = database.createObjectStore('vocab', { keyPath: 'id' })
        vocab.createIndex('by-kind', 'kind')

        database.createObjectStore('meta')
      }

      // Photographs. Their own store rather than a field on an event: events are
      // all read into memory at boot, and a collection's worth of JPEGs is not
      // something to hold there.
      if (oldVersion < 2) {
        const photos = database.createObjectStore('photos', { keyPath: 'eventId' })
        photos.createIndex('by-synced', 'synced')
      }
    },
    // Another tab wants to upgrade or delete the database, and waits for this
    // one to let go of it.
    blocking() {
      forget(opening)
      void opening.then((database) => database.close())
    },
    // The browser closed it from its side, which iOS does to a page that has
    // been in the background. The next read or write opens it again.
    terminated() {
      forget(opening)
    },
  })
  connection = opening
  // A failed open is not remembered either, or one bad moment would last until
  // the page is reloaded.
  opening.catch(() => forget(opening))

  return opening
}

function forget(stale: Promise<Database>): void {
  if (connection === stale) connection = null
}

/** What a dead connection answers. WebKit does not always say it closed one:
 *  every request on it just fails, with one of these. */
function isLostConnection(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false
  return error.name === 'InvalidStateError' || /connection to indexed database server lost/i.test(error.message)
}

/**
 * Every read and write goes through here, so that one made on a connection
 * that died in the background is made again on a fresh one instead of being
 * lost. Once, and safely: everything in this file puts or deletes by key, so
 * doing it twice is doing it once.
 */
async function use<T>(work: (database: Database) => Promise<T>): Promise<T> {
  const current = db()
  try {
    return await work(await current)
  } catch (error) {
    if (!isLostConnection(error)) throw error
    forget(current)
    return work(await db())
  }
}

/**
 * Ask Safari to keep this data. It evicts storage for sites left untouched for
 * seven days, and a granted persistence request turns that off. Best effort:
 * the answer is advisory and a refusal is not an error — from M2 the sync is
 * the real safety net.
 */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  try {
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export type Snapshot = {
  plants: Plant[]
  events: PlantEvent[]
  vocab: VocabItem[]
}

/** Everything, once, at boot. */
export async function readAll(): Promise<Snapshot> {
  return use(async (database) => {
    const [plants, events, vocab] = await Promise.all([
      database.getAll('plants'),
      database.getAll('events'),
      database.getAll('vocab'),
    ])
    return { plants, events, vocab }
  })
}

export async function putPlant(plant: Plant): Promise<void> {
  await use((database) => database.put('plants', plant))
}

export async function putEvent(event: PlantEvent): Promise<void> {
  await use((database) => database.put('events', event))
}

export async function putVocab(item: VocabItem): Promise<void> {
  await use((database) => database.put('vocab', item))
}

/** Only the version 2 fertilizer list uses this. Vocab entries are otherwise
 *  archived rather than deleted, so a reference from 2027 never dangles — but
 *  the field that referenced these is gone, so there is nothing left to dangle
 *  from. */
export async function deleteVocab(id: string): Promise<void> {
  await use((database) => database.delete('vocab', id))
}

// --- photographs ------------------------------------------------------------

/** Read one at a time, on demand — unlike everything above, which is loaded
 *  whole at boot. Only the screen showing a particular entry wants its picture,
 *  and reading a thousand JPEGs to display six would be silly. */
export async function readPhoto(eventId: string): Promise<StoredPhoto | undefined> {
  return use((database) => database.get('photos', eventId))
}

export async function putPhoto(photo: StoredPhoto): Promise<void> {
  await use((database) => database.put('photos', photo))
}

/** Which photographs this device holds. Keys only: the point is to answer
 *  "do I already have this one?" without touching a single byte of image. */
export async function photoIds(): Promise<string[]> {
  return use((database) => database.getAllKeys('photos'))
}

/** The upload queue — everything not yet known to be in the repo. */
export async function unsyncedPhotos(): Promise<StoredPhoto[]> {
  return use((database) => database.getAllFromIndex('photos', 'by-synced', 0))
}

export async function markPhotoSynced(eventId: string): Promise<void> {
  await setPhotoSynced(eventId, 1)
}

/** Back on the upload queue: the repo's copy is filed under a path that no
 *  longer matches its entry. */
export async function markPhotoUnsynced(eventId: string): Promise<void> {
  await setPhotoSynced(eventId, 0)
}

async function setPhotoSynced(eventId: string, synced: 0 | 1): Promise<void> {
  await use(async (database) => {
    const transaction = database.transaction('photos', 'readwrite')
    const photo = await transaction.store.get(eventId)
    if (photo) await transaction.store.put({ ...photo, synced })
    await transaction.done
  })
}

/** Every photograph back on the upload queue, for a repository that has none
 *  of them yet. One at a time, so they are never all in memory at once. */
export async function markAllPhotosUnsynced(): Promise<void> {
  for (const eventId of await photoIds()) await setPhotoSynced(eventId, 0)
}

/** A hard delete, and the only one in this file. The tombstone rule exists so a
 *  merge cannot resurrect a deleted row; a photograph has no row to resurrect —
 *  its event carries the tombstone, and these are the bytes that event was
 *  pointing at. */
export async function deletePhotos(eventIds: readonly string[]): Promise<void> {
  await use(async (database) => {
    const transaction = database.transaction('photos', 'readwrite')
    await Promise.all([...eventIds.map((id) => transaction.store.delete(id)), transaction.done])
  })
}

/** Events belonging to a plant, including tombstones. Only used when deleting a
 *  plant outright; screens read from the in-memory store instead. */
export async function eventsForPlant(code: string): Promise<PlantEvent[]> {
  return use((database) => database.getAllFromIndex('events', 'by-plant', code))
}

export async function deleteEvents(ids: readonly string[]): Promise<void> {
  await use(async (database) => {
    const transaction = database.transaction('events', 'readwrite')
    await Promise.all([...ids.map((id) => transaction.store.delete(id)), transaction.done])
  })
}

/** Wipe and refill in one transaction per store, for importing a backup. Either
 *  the whole import lands or the old collection stays.
 *
 *  Photographs are not touched, because they are not in a backup file. Importing
 *  a backup of your own collection therefore keeps the pictures you already had,
 *  which is the case that actually happens; a photo whose plant did not come
 *  back is left orphaned rather than guessed at. */
export async function replaceAll(snapshot: Snapshot): Promise<void> {
  await write(snapshot, true)
}

/** Write these records and leave every other one alone, all or nothing. What a
 *  merge uses: it only ever adds or updates, so clearing first could only lose
 *  something written since — by a second tab, say. */
export async function putAll(records: Snapshot): Promise<void> {
  await write(records, false)
}

async function write(records: Snapshot, clearFirst: boolean): Promise<void> {
  await use(async (database) => {
    const transaction = database.transaction(['plants', 'events', 'vocab'], 'readwrite')
    const plants = transaction.objectStore('plants')
    const events = transaction.objectStore('events')
    const vocab = transaction.objectStore('vocab')

    await Promise.all([
      ...(clearFirst ? [plants.clear(), events.clear(), vocab.clear()] : []),
      ...records.plants.map((plant) => plants.put(plant)),
      ...records.events.map((event) => events.put(event)),
      ...records.vocab.map((item) => vocab.put(item)),
      transaction.done,
    ])
  })
}

export async function readMeta<T>(key: string): Promise<T | undefined> {
  return (await use((database) => database.get('meta', key))) as T | undefined
}

export async function writeMeta(key: string, value: unknown): Promise<void> {
  await use((database) => database.put('meta', value, key))
}
