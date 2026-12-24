/**
 * The shape of the three file kinds that live in the private repo:
 * `meta.json` (format header plus the growing lists), `plants.json` (a bare
 * array) and one `events/YYYY-MM.json` per month a plant event falls in.
 *
 * Parsing here is defensive the same way `backup.ts`'s `parseBackup` is —
 * refusing anything that isn't recognisably ours — because a merge that
 * silently accepts a malformed remote file corrupts both devices at once.
 */

import { checkEvents, checkPlants, checkVocab, isDate } from './check'
import { migrateEvents, migratePlant, migrateVocab } from './migrate'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  READABLE_BACKUP_VERSIONS,
  type Plant,
  type PlantEvent,
  type Sachets,
  type VocabItem,
} from './types'

export type RemoteMeta = {
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  vocab: VocabItem[]
  /** The sachets hanging, or `null` when none do — which is also what a
   *  repository written before they existed says, by saying nothing. */
  sachets: Sachets | null
  /** When the last ones came down, so that it outlives an older copy. Absent
   *  from a repository written before it existed. */
  sachetsDownAt: string | null
}

export class RemoteParseError extends Error {}

export function buildMetaFile(
  vocab: readonly VocabItem[],
  sachets: Sachets | null,
  sachetsDownAt: string | null = null,
): string {
  const meta: Omit<RemoteMeta, 'sachetsDownAt'> & { sachetsDownAt?: string } = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    vocab: [...vocab],
    sachets,
    ...(sachetsDownAt ? { sachetsDownAt } : {}),
  }
  return JSON.stringify(meta, null, 2)
}

export function parseRemoteMeta(text: string): RemoteMeta {
  const parsed = parseJson(text, 'meta.json')
  const candidate = parsed as Partial<RemoteMeta>

  if (candidate.format !== BACKUP_FORMAT) {
    throw new RemoteParseError('meta.json was not written by Florarithm.')
  }
  // A repository written by version 2 is read and migrated rather than
  // refused: it is the same collection, and the next push rewrites it as 3.
  if (!READABLE_BACKUP_VERSIONS.includes(Number(candidate.version))) {
    throw new RemoteParseError(
      `meta.json is version ${String(candidate.version)}; this app reads ${READABLE_BACKUP_VERSIONS.join(' and ')}.`,
    )
  }
  if (!Array.isArray(candidate.vocab)) {
    throw new RemoteParseError('meta.json is missing its lists.')
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    vocab: migrateVocab(
      checkVocab(candidate.vocab, (problem) => new RemoteParseError(`meta.json: ${problem}`)).map((item) => ({ ...item, updatedAt: item.updatedAt ?? item.createdAt })),
    ),
    sachets: parseSachets(candidate.sachets),
    sachetsDownAt: isDate(candidate.sachetsDownAt) ? candidate.sachetsDownAt : null,
  }
}

/**
 * A malformed record is read as no sachets rather than refused.
 *
 * Unlike a plant or an event, nothing is lost by dropping it: the worst case
 * is that the reminder goes quiet and you fill the two fields in again. That
 * is a far better failure than a whole sync round refusing to run because one
 * week number arrived as a string.
 */
export function parseSachets(value: unknown): Sachets | null {
  if (typeof value !== 'object' || value === null) return null
  const candidate = value as Partial<Sachets>
  if (typeof candidate.week !== 'number' || !Number.isFinite(candidate.week)) return null
  if (candidate.week < 1 || candidate.week > 53) return null
  if (typeof candidate.hungOn !== 'string' || Number.isNaN(Date.parse(candidate.hungOn))) return null
  return {
    week: Math.round(candidate.week),
    hungOn: candidate.hungOn,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : candidate.hungOn,
  }
}

export function buildPlantsFile(plants: readonly Plant[]): string {
  return JSON.stringify(plants, null, 2)
}

export function parsePlantsFile(text: string): Plant[] {
  const parsed = parseJson(text, 'plants.json')
  if (!Array.isArray(parsed)) throw new RemoteParseError('plants.json is not a list.')
  // The repository may have been written by an older build of this same app,
  // which is the one case where a plant arrives with a field simply missing.
  return checkPlants(parsed, (problem) => new RemoteParseError(`plants.json: ${problem}`)).map(migratePlant)
}

export function buildEventsFile(events: readonly PlantEvent[]): string {
  return JSON.stringify(events, null, 2)
}

export function parseEventsFile(text: string, path: string): PlantEvent[] {
  const parsed = parseJson(text, path)
  if (!Array.isArray(parsed)) throw new RemoteParseError(`${path} is not a list.`)
  return migrateEvents(checkEvents(parsed, (problem) => new RemoteParseError(`${path}: ${problem}`)))
}

function parseJson(text: string, path: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new RemoteParseError(`${path} is not valid JSON.`)
  }
}

/** `2026-09` — a plain slice of the UTC ISO timestamp `nowISO()` produces, on
 *  purpose: two devices in different timezones must agree on which file an
 *  event belongs to without doing any timezone reasoning at all. */
export function monthKeyOf(dateIso: string): string {
  return dateIso.slice(0, 7)
}

export function monthFilePath(monthKey: string): string {
  return `events/${monthKey}.json`
}

/**
 * `photos/2026-09/<event id>.jpg`.
 *
 * Sharded by the same month key the event files use, for the same reason a
 * photo library is: a directory listing has a practical ceiling, and one flat
 * folder of several thousand JPEGs is unpleasant to look at in GitHub's own
 * file browser — which is the only viewer this data has besides the app.
 *
 * The name is the event's id, which makes the file immutable and its path
 * unguessable-but-derivable: nothing has to be listed or looked up to know
 * where a photograph belongs, and two devices writing the same photograph
 * write it to the same place.
 */
export function photoFilePath(event: { id: string; date: string }): string {
  return `photos/${monthKeyOf(event.date)}/${event.id}.jpg`
}

export function groupEventsByMonth(
  events: readonly PlantEvent[],
): Map<string, PlantEvent[]> {
  const grouped = new Map<string, PlantEvent[]>()
  for (const event of events) {
    const key = monthKeyOf(event.date)
    const bucket = grouped.get(key)
    if (bucket) bucket.push(event)
    else grouped.set(key, [event])
  }
  return grouped
}
