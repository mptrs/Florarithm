/**
 * What the rooms are painted.
 *
 * Twelve paints at one strength, so whichever rooms end up under each other
 * on Today still look like one house. A room gets the next paint in line when
 * it is made, and Settings › Places repaints it. The line is counted over
 * every place there has ever been, archived ones included: putting one away
 * must not repaint the rooms made after it.
 */

import type { State } from '~/data/store'
import type { Id, Plant, VocabItem } from '~/data/types'

export const PAINTS = [
  'Moss',
  'Rain',
  'Butter',
  'Apricot',
  'Lilac',
  'Linen',
  'Iris',
  'Clay',
  'Mint',
  'Lichen',
  'Fog',
  'Rose',
] as const
export type Paint = (typeof PAINTS)[number]

/** The wall where no room is meant: the collection, a wish, no place yet. */
export const NEUTRAL_WALL = 'var(--color-wall)'

/** A paint as a CSS colour. The values are tokens, in `styles.css`. */
export const wallOf = (paint: Paint) => `var(--color-paint-${paint.toLowerCase()})`

const cache = new WeakMap<readonly VocabItem[], Map<Id, Paint>>()

function paints(state: State): Map<Id, Paint> {
  let found = cache.get(state.vocab)
  if (!found) {
    found = new Map(
      state.vocab
        .filter((item) => item.kind === 'location')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
        .map((item, index) => [
          item.id,
          PAINTS.find((paint) => paint === item.paint) ?? PAINTS[index % PAINTS.length]!,
        ]),
    )
    cache.set(state.vocab, found)
  }
  return found
}

export function paintOf(state: State, placeId: Id | null): Paint | null {
  return placeId === null ? null : (paints(state).get(placeId) ?? null)
}

/** The paint the next new room will get. */
export function nextWall(state: State): string {
  return wallOf(PAINTS[state.vocab.filter((item) => item.kind === 'location').length % PAINTS.length]!)
}

const packetPaints = new WeakMap<readonly Plant[], Map<string, Paint>>()

/**
 * What a wish's packet is printed on. The next paint in line for every record
 * there has ever been, so packets added one after the other differ, and one
 * keeps its colour however often it is moved.
 */
export function packetWall(state: State, plant: Plant): string {
  let found = packetPaints.get(state.plants)
  if (!found) {
    found = new Map(
      [...state.plants]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.code.localeCompare(b.code))
        .map((each, index) => [each.code, PAINTS[index % PAINTS.length]!]),
    )
    packetPaints.set(state.plants, found)
  }
  return wallOf(found.get(plant.code) ?? PAINTS[state.plants.length % PAINTS.length]!)
}

export function wallFor(state: State, placeId: Id | null): string {
  const paint = paintOf(state, placeId)
  return paint ? wallOf(paint) : NEUTRAL_WALL
}
