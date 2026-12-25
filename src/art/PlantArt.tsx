/**
 * A plant, drawn.
 *
 * Every list shows the drawing and never the photograph: ninety pictures taken
 * in ninety kinds of light are ninety things to look at, and a drawing says
 * "the narrow velvet one" at 60px, which a photograph does not. The photograph
 * hangs framed on the plant's own page.
 *
 * Which drawing is read off the name (`kinds.ts`) and coloured by the cultivar
 * and the variegation. The second of the same plant is turned round and gets
 * another pot. Nothing about it is stored, unless you chose another yourself.
 */

import type { State } from '~/data/store'
import { useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { cn } from '~/lib/cn'
import { isNight } from '~/lib/media'
import { draw, DRAWING_HEIGHT, DRAWING_WIDTH, type Drawing } from './draw'
import { isKind, kindOf, patternsOf, type KindId } from './kinds'

/** Drawings already made, as addresses an `<img>` can load. Never let go of:
 *  a collection has a few hundred of them at most, 40 kB each. */
const made = new Map<string, string>()

/** In the greens of the hour: `App` draws everything again when it changes. */
export function drawingUrl(drawing: Omit<Drawing, 'night'>): string {
  const night = !drawing.packet && isNight()
  const key = JSON.stringify([
    drawing.kind,
    drawing.patterns,
    drawing.nth,
    // Only the flecks are seeded, so without a pattern two plants share one.
    drawing.patterns.length > 0 ? drawing.seed : '',
    drawing.thirsty ?? false,
    drawing.packet ?? false,
    night,
  ])
  let url = made.get(key)
  if (!url) {
    url = URL.createObjectURL(new Blob([draw({ ...drawing, night })], { type: 'image/svg+xml' }))
    made.set(key, url)
  }
  return url
}

export const kindFor = (plant: Plant): KindId =>
  isKind(plant.drawing) ? plant.drawing : kindOf(plant)

/** What two plants share when they would get the same drawing. */
const lookOf = (plant: Plant) =>
  `${kindFor(plant)}|${plant.cultivar.toLowerCase()}|${plant.variegation}`

const ranks = new WeakMap<readonly Plant[], Map<string, number>>()

/** 1 for the first plant that would get this same drawing, 2 for the next.
 *  Counted over plants that are gone as well, or the day one dies every later
 *  one of its kind would turn round. */
function nthOfKind(state: State, plant: Plant): number {
  let found = ranks.get(state.plants)
  if (!found) {
    found = new Map()
    const counts = new Map<string, number>()
    const inOrder = [...state.plants].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.code.localeCompare(b.code),
    )
    for (const each of inOrder) {
      const look = lookOf(each)
      const nth = (counts.get(look) ?? 0) + 1
      counts.set(look, nth)
      found.set(each.code, nth)
    }
    ranks.set(state.plants, found)
  }
  // One still being written down is the next of its kind.
  return found.get(plant.code) ?? 1 + state.plants.filter((each) => lookOf(each) === lookOf(plant)).length
}

export function plantDrawing(state: State, plant: Plant, thirsty = false): string {
  return drawingUrl({
    kind: kindFor(plant),
    patterns: patternsOf(plant),
    nth: nthOfKind(state, plant),
    seed: plant.code,
    thirsty,
  })
}

/** The picture on the front of a wish's packet. */
export function packetDrawing(state: State, plant: Plant): string {
  return drawingUrl({
    kind: kindFor(plant),
    patterns: patternsOf(plant),
    nth: nthOfKind(state, plant),
    seed: plant.code,
    packet: true,
  })
}

/**
 * The drawing, `width` pixels wide, standing on whatever is under it.
 *
 * Decorative on purpose: every caller puts it inside something that already
 * says the plant's name.
 */
export function PlantArt({
  plant,
  width,
  thirsty = false,
  shade = false,
  className,
}: {
  plant: Plant
  width: number
  thirsty?: boolean
  /** In shadow: here, and nothing owed. */
  shade?: boolean
  className?: string
}) {
  const state = useStore()
  return (
    <img
      src={plantDrawing(state, plant, thirsty)}
      alt=""
      width={width}
      height={Math.round((width * DRAWING_HEIGHT) / DRAWING_WIDTH)}
      draggable={false}
      // The drawing keeps its size when the cell is narrower than it: the
      // leaves may lean over a neighbour, a pot must not shrink.
      className={cn('max-w-none shrink-0', shade && 'shade', className)}
    />
  )
}
