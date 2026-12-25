/**
 * What there is to be proud of, read straight out of the log.
 *
 * Three readings of the same entries: the collection's milestones, each of
 * them won by one plant and worth a rosette; a plant's own chronicle, with the
 * rosettes it won among its dates; and the records, which can pass from one
 * plant to another. Nothing here is stored, unlocked or counted down to.
 */

import { daysBetween, formatDayLongMonth, formatMonthYear, isoToInputValue, yearOf } from '~/lib/date'
import { plural } from '~/lib/format'
import {
  ancestorsOf,
  arrivalOf,
  childrenOf,
  eventsFor,
  findPlant,
  genusKey,
  isArchived,
  isGrownHere,
  livePlants,
  memo,
} from './selectors'
import { settledMilestones } from './settling'
import type { State } from './store'
import type { EventType, Plant, PlantEvent } from './types'

/** What a rosette is for, which is the colour of its ribbon. */
export type Ribbon = 'plants' | 'grown' | 'bloom' | 'log'

/** One dated line in a plant's chronicle: what happened, and where it is worth
 *  saying, the one figure that makes it mean something. */
export type Milestone = {
  /** ISO date. */
  date: string
  title: string
  detail: string | null
  /** Set when this line won the plant a rosette. */
  ribbon?: Ribbon
  /** A date still to come: the first year, for a plant with nothing else yet. */
  ahead?: boolean
}

/** A milestone of the whole collection, and the plant that reached it. */
export type Win = {
  /** The same for as long as the milestone is the same one, whichever plant
   *  and day it turns out to be: how a new one is told from the rest. */
  key: string
  code: string
  date: string
  /** What stands on the rosette: `50`, `1st`, `1 yr`. */
  figure: string
  ribbon: Ribbon
  title: string
  detail: string | null
  /** The kind of line on the plant's own page this belongs to. */
  of: 'arrival' | 'leaf' | 'bloom' | 'year' | null
  /** What that line says about it. */
  also: string
  /** Said the moment it happens; null for what no press brings about. */
  news: string | null
}

// --- the marks --------------------------------------------------------------

/**
 * The last round number a running count has passed: one of `marks`, then
 * every `every` past the last of them. `lastMark(214, [50, 100], 100)` is 200.
 *
 * One rule for every count the app marks, so a leaf, a watering and a plant
 * all become worth a line the same way. The marks start low and spread out:
 * the first few come while a count is still news, the rest rarely enough to
 * stay worth one.
 */
export function lastMark(count: number, marks: readonly number[], every: number): number | null {
  const top = marks.at(-1)
  if (top === undefined) return null
  if (count >= top) return top + Math.floor((count - top) / every) * every
  for (let index = marks.length - 1; index >= 0; index -= 1) {
    const mark = marks[index] as number
    if (count >= mark) return mark
  }
  return null
}

/** Every mark a count has passed, lowest first. */
export function marksUpTo(count: number, marks: readonly number[], every: number): number[] {
  const passed = marks.filter((mark) => mark <= count)
  for (let mark = (marks.at(-1) ?? 0) + every; mark <= count; mark += every) passed.push(mark)
  return passed
}

/** Leaves come ten or so a year on a plant doing well; water every week. */
const LEAF_MARKS = [[10, 25, 50], 50] as const
const WATER_MARKS = [[50, 100], 100] as const

/** Small numbers as words, so the one prose line in the card reads as prose
 *  and not as a second figure beside the date. */
const WORDS = [
  'One', 'Two', 'Three', 'Four', 'Five', 'Six',
  'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
]

function inWords(count: number): string {
  return WORDS[count - 1] ?? String(count)
}

/** Indexed by repots so far, so the pot after the second repot is `third`. */
const ORDINALS = [
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth',
  'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth',
]

/** `1,000`: a figure in a title, with the thousands marked. */
const figure = (count: number) => count.toLocaleString('en-GB')

/** `1st`, `2nd`, `12th`, `23rd`. */
function ordinal(count: number): string {
  const tens = count % 100
  const suffix =
    tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[count % 10] ?? 'th'
  return `${figure(count)}${suffix}`
}

/** Oldest first, and on one day in the order they were read: arriving, then
 *  what the plant did. Not by the hour, because an arrival is kept at noon and
 *  would come after a leaf written down that morning. */
const byDay = (a: { date: string }, b: { date: string }) =>
  isoToInputValue(a.date).localeCompare(isoToInputValue(b.date))

/** A title in the middle of a line. */
const lowered = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)

/** `1st`, and from there on just the figure: what fits on a rosette. */
const onRosette = (mark: number) => (mark === 1 ? '1st' : figure(mark))

// --- how long a plant is here -------------------------------------------------

const isGone = isArchived

/** Whole years by the calendar day: dates are kept at noon, and a plant is a
 *  year here from that morning. */
function wholeYears(from: string, to: Date = new Date()): number {
  const start = new Date(from)
  let years = to.getFullYear() - start.getFullYear()
  if (daysBetween(anniversary(from, years), to) < 0) years -= 1
  return Math.max(0, years)
}

/** The day a plant is `years` here. The 29th of February is kept on the 28th. */
function anniversary(from: string, years: number): Date {
  const start = new Date(from)
  const day = new Date(start)
  day.setFullYear(start.getFullYear() + years)
  if (day.getMonth() !== start.getMonth()) day.setDate(0)
  return day
}

/**
 * How long a plant is here, for the thing that stands beside its pot: whole
 * years, and before the first one only since when.
 *
 * Null without a day it arrived, and for a plant that died or was given away:
 * the log does not know when that was, so its years would be a guess.
 */
export function timeHere(plant: Plant): { years: number; since: string } | null {
  const since = plant.origin.date
  if (!since || plant.wish || isGone(plant) || daysBetween(since) < 0) return null
  return { years: wholeYears(since), since }
}

const yearsWord = (count: number) => `${inWords(count)} ${count === 1 ? 'year' : 'years'} here`

// --- the collection -----------------------------------------------------------

const PLANT_MARKS = [[1, 10, 25, 50], 50] as const
const GROWN_MARKS = [[1, 5, 10, 25], 25] as const
const GENUS_MARKS = [[5], 5] as const
const FAMILY_MARKS = [[5, 10, 25], 25] as const
const BLOOMER_MARKS = [[5, 10, 25], 25] as const
const ALL_LEAF_MARKS = [[1, 10, 25, 50, 100, 250, 500], 500] as const
const ALL_WATER_MARKS = [[500, 1000], 1000] as const
const PHOTO_MARKS = [[50, 100], 100] as const

/** A bloom this long after the last one is a second bloom, and not the same
 *  one written down twice. */
const BLOOM_AGAIN_DAYS = 14

/** Everything that ever came in, in the order it did. */
const everOwned = memo((state) =>
  livePlants(state)
    .filter((plant) => !plant.wish)
    .sort((a, b) => arrivalOf(a).localeCompare(arrivalOf(b))),
)

/** Everything that ever happened to them, oldest first. */
const everLogged = memo((state) =>
  everOwned(state)
    .flatMap((plant) => eventsFor(state, plant.code))
    .sort((a, b) => a.date.localeCompare(b.date)),
)

const rootOf = (state: State, plant: Plant) => ancestorsOf(state, plant.code)[0] ?? plant

const METHOD_WORDS = { cutting: 'a cutting', corm: 'a corm', division: 'a division', seed: 'a seedling' } as const

/** Every plant that came in after a first bloom, each on the day it first did. */
function firstBlooms(events: readonly PlantEvent[]): PlantEvent[] {
  const seen = new Set<string>()
  return events.filter((event) => {
    if (event.type !== 'bloom' || seen.has(event.plantCode)) return false
    seen.add(event.plantCode)
    return true
  })
}

/** The first bloom of a plant that had bloomed before. */
function firstReturn(events: readonly PlantEvent[]): PlantEvent | null {
  const last = new Map<string, string>()
  for (const event of events) {
    if (event.type !== 'bloom') continue
    const before = last.get(event.plantCode)
    if (before && daysBetween(before, event.date) >= BLOOM_AGAIN_DAYS) return event
    last.set(event.plantCode, event.date)
  }
  return null
}

/**
 * Every milestone the whole collection has passed, newest first, each with the
 * plant that reached it.
 *
 * All of them and not the latest of a kind: the 25th plant is not less of a
 * milestone because there is a 50th by now.
 *
 * Every plant that ever came in counts here — one that died or was given away
 * did arrive, and a record that forgets it would be flattering, not true.
 * Deleted records and wishes do not: one was a mistake, the other never came.
 */
export const collectionMilestones = memo((state): Win[] => {
  const plants = everOwned(state)
  const events = everLogged(state)
  const nameOf = (code: string) => findPlant(state, code)?.name ?? code
  const wins: Win[] = []

  // Round numbers of plants.
  for (const mark of marksUpTo(plants.length, ...PLANT_MARKS)) {
    const plant = plants[mark - 1]!
    const title = mark === 1 ? 'The first plant' : `The ${ordinal(mark)} plant`
    wins.push({
      key: `plant-${mark}`,
      code: plant.code,
      date: arrivalOf(plant),
      figure: onRosette(mark),
      ribbon: 'plants',
      title,
      detail: null,
      of: 'arrival',
      also: title,
      // Somebody's very first plant is on its shelf in front of them.
      news: mark === 1 ? null : `${plant.name} is the ${ordinal(mark)} plant`,
    })
  }

  // Grown here.
  const grown = plants.filter(isGrownHere)
  for (const mark of marksUpTo(grown.length, ...GROWN_MARKS)) {
    const plant = grown[mark - 1]!
    const title = mark === 1 ? 'First plant grown here' : `The ${ordinal(mark)} grown here`
    const parent = plant.parent ? findPlant(state, plant.parent.code) : undefined
    wins.push({
      key: `grown-${mark}`,
      code: plant.code,
      date: arrivalOf(plant),
      figure: onRosette(mark),
      ribbon: 'grown',
      title,
      detail: parent && plant.parent ? `${METHOD_WORDS[plant.parent.method]} of ${parent.name}` : null,
      of: 'arrival',
      also: title,
      news: mark === 1 ? `${plant.name} is the first plant grown here` : `${plant.name} is the ${ordinal(mark)} plant grown here`,
    })
  }

  // Lines getting longer, from a third generation on: a second is the first
  // plant grown here, which already has its rosette on the same day.
  let deepest = 2
  // And families getting larger, the first one to each size.
  const families = new Map<string, number>()
  let family = 0
  // And a new genus, every fifth.
  const genera = new Set<string>()
  for (const plant of plants) {
    const date = arrivalOf(plant)
    const ancestors = ancestorsOf(state, plant.code)
    const root = ancestors[0] ?? plant
    if (ancestors.length + 1 > deepest) {
      deepest = ancestors.length + 1
      const title = `A ${ORDINALS[deepest - 1] ?? ordinal(deepest)} generation`
      wins.push({
        key: `generation-${deepest}`,
        code: plant.code,
        date,
        figure: ordinal(deepest),
        ribbon: 'grown',
        title,
        detail: `from a line started in ${yearOf(arrivalOf(root))}`,
        of: 'arrival',
        also: title,
        news: `${plant.name} is a ${ORDINALS[deepest - 1] ?? ordinal(deepest)} generation`,
      })
    }

    const size = (families.get(root.code) ?? 0) + 1
    families.set(root.code, size)
    if (size > family) {
      family = size
      if (lastMark(size, ...FAMILY_MARKS) === size) {
        wins.push({
          key: `family-${size}`,
          code: root.code,
          date,
          figure: figure(size),
          ribbon: 'grown',
          title: `A family of ${size}`,
          detail: `with ${plant.name}`,
          of: null,
          also: '',
          news: `${root.name}\u2019s family is ${size} plants now`,
        })
      }
    }

    const key = genusKey(plant)
    if (key && !genera.has(key)) {
      genera.add(key)
      const count = genera.size
      if (lastMark(count, ...GENUS_MARKS) === count) {
        const title = `The ${ordinal(count)} genus`
        wins.push({
          key: `genus-${count}`,
          code: plant.code,
          date,
          figure: figure(count),
          ribbon: 'plants',
          title,
          detail: `the first ${plant.genus.trim()}`,
          of: 'arrival',
          also: title,
          news: `${plant.genus.trim()} is the ${ordinal(count)} genus here`,
        })
      }
    }
  }

  // Blooms: the first there was, the first to come back, and how many plants
  // have by now.
  const bloomers = firstBlooms(events)
  const first = bloomers[0]
  if (first) {
    wins.push({
      key: 'bloom-1',
      code: first.plantCode,
      date: first.date,
      figure: '1st',
      ribbon: 'bloom',
      title: 'First bloom',
      detail: null,
      of: 'bloom',
      also: 'the first in the collection',
      news: 'That is the first bloom in the collection',
    })
  }
  const again = firstReturn(events)
  if (again) {
    wins.push({
      key: 'bloom-again',
      code: again.plantCode,
      date: again.date,
      figure: '2nd',
      ribbon: 'bloom',
      title: 'Bloomed again',
      detail: 'the first plant to do so',
      of: null,
      also: '',
      news: `${nameOf(again.plantCode)} is the first to bloom again`,
    })
  }
  for (const mark of marksUpTo(bloomers.length, ...BLOOMER_MARKS)) {
    const event = bloomers[mark - 1]!
    wins.push({
      key: `bloomers-${mark}`,
      code: event.plantCode,
      date: event.date,
      figure: figure(mark),
      ribbon: 'bloom',
      title: `The ${ordinal(mark)} plant to bloom`,
      detail: null,
      of: 'bloom',
      also: `the ${ordinal(mark)} plant to bloom here`,
      news: `${nameOf(event.plantCode)} is the ${ordinal(mark)} plant to bloom here`,
    })
  }

  // Round numbers of leaves, waterings and photographs across everything.
  const tallies: [string, string, Ribbon, PlantEvent[], readonly number[], number][] = [
    ['leaf', 'new leaf', 'grown', events.filter((event) => event.type === 'leaf'), ...ALL_LEAF_MARKS],
    ['water', 'watering', 'log', events.filter((event) => event.type === 'water'), ...ALL_WATER_MARKS],
    ['photo', 'photograph', 'log', events.filter((event) => event.photo), ...PHOTO_MARKS],
  ]
  for (const [kind, noun, ribbon, list, marks, every] of tallies) {
    for (const mark of marksUpTo(list.length, marks, every)) {
      const event = list[mark - 1]!
      const title = mark === 1 ? `First ${noun}` : `The ${ordinal(mark)} ${noun}`
      const days = daysBetween(list[0]!.date, event.date)
      wins.push({
        key: `${kind}-${mark}`,
        code: event.plantCode,
        date: event.date,
        figure: onRosette(mark),
        ribbon,
        title,
        detail: mark > 1 && days > 0 ? `${plural(days, 'day')} after the first` : null,
        of: kind === 'leaf' ? 'leaf' : null,
        also: mark === 1 ? 'the first in the collection' : `the ${ordinal(mark)} of all plants`,
        news: mark === 1 ? `That is the first ${noun} in the collection` : `That was the ${ordinal(mark)} ${noun}`,
      })
    }
  }

  // The years, each on the day the plant that is here longest got there.
  const eldest = plants.find((plant) => timeHere(plant))
  const here = eldest && timeHere(eldest)
  if (eldest && here) {
    for (let count = 1; count <= here.years; count += 1) {
      wins.push({
        key: `year-${count}`,
        code: eldest.code,
        date: anniversary(here.since, count).toISOString(),
        figure: `${count} yr`,
        ribbon: 'plants',
        title: yearsWord(count),
        detail: null,
        of: 'year',
        also: '',
        news: null,
      })
    }
  }

  return wins.sort(byDay).reverse()
})

// --- one plant ------------------------------------------------------------------

/**
 * The few dates that mattered to one plant, oldest first, with a rosette on
 * the ones that were a milestone for the whole collection.
 *
 * Every line is a reading of the log, true whenever it is asked. A plant with
 * nothing but the day it arrived is given the day it will be a year here, so
 * that there is always something to read; it is a date, not a goal.
 */
export function milestonesOf(state: State, code: string): Milestone[] {
  const plant = findPlant(state, code)
  if (!plant) return []
  // Newest first, which is why the earliest of a kind is the last match.
  const events = eventsFor(state, code)
  const earliest = (type: EventType) => events.filter((event) => event.type === type).at(-1) ?? null
  const wins = collectionMilestones(state).filter((win) => win.code === code)
  const told = new Set<Win>()

  /** A line of its own, with what it won said on it. */
  const line = (date: string, title: string, detail: string | null, of: Win['of']): Milestone => {
    const won = wins.filter((win) => win.of === of && win.date === date)
    for (const win of won) told.add(win)
    const said = [detail, ...won.map((win) => lowered(win.also))].filter(Boolean).join(', ')
    return { date, title, detail: said || null, ribbon: won[0]?.ribbon }
  }

  const arrival = plant.origin.date
  const dated: Milestone[] = []

  if (arrival) {
    // The wait was written down once, when the wish became a plant. Nothing
    // else here knows a number the log did not record.
    const wait = events.find((event) => event.type === 'note' && event.fromWishlist !== undefined)
    const days = wait?.type === 'note' ? wait.fromWishlist : undefined
    dated.push(
      line(
        arrival,
        'Arrived',
        days !== undefined
          ? `after ${plural(days, 'day')} on the wishlist`
          : plant.tissueCulture
            ? 'from tissue culture'
            : null,
        'arrival',
      ),
    )
  }

  const leaf = earliest('leaf')
  if (leaf) dated.push(line(leaf.date, 'First new leaf', null, 'leaf'))

  // The latest round number of leaves.
  const leaves = events.filter((event) => event.type === 'leaf').reverse()
  const leafMark = lastMark(leaves.length, ...LEAF_MARKS)
  const nthLeaf = leafMark ? leaves[leafMark - 1] : undefined
  if (leafMark && nthLeaf) {
    dated.push({ date: nthLeaf.date, title: `The ${ordinal(leafMark)} new leaf`, detail: null })
  }

  const bloom = earliest('bloom')
  if (bloom) {
    // The one detail line worth the room. A first leaf arrives weeks after a
    // plant does and surprises nobody; a first bloom is the fact you would
    // have to work out by hand, so it is the fact that gets counted for you.
    const waited = arrival ? daysBetween(arrival, bloom.date) : 0
    dated.push(
      line(bloom.date, 'First bloom', waited > 0 ? `${plural(waited, 'day')} after it arrived` : null, 'bloom'),
    )
  }

  const here = timeHere(plant)
  if (here && here.years > 0) {
    const day = anniversary(here.since, here.years).toISOString()
    // Every plant has its rosette for this, not only the first to get there:
    // it is the one that stands beside its pot.
    dated.push({ ...line(day, yearsWord(here.years), null, 'year'), ribbon: 'plants' })
  }

  // A running total is not a moment, but the day it crossed a round number
  // is. The latest one only, for the same reason there is one anniversary.
  const waterings = events.filter((event) => event.type === 'water').reverse()
  const round = lastMark(waterings.length, ...WATER_MARKS)
  const crossed = round ? waterings[round - 1] : undefined
  if (round && crossed) {
    dated.push({ date: crossed.date, title: `Watered for the ${round}th time`, detail: null })
  }

  const pot = latestPot(events)
  if (pot) dated.push(pot)

  const child = childrenOf(state, code)
    .filter((each) => !each.wish)
    .sort((a, b) => arrivalOf(a).localeCompare(arrivalOf(b)))[0]
  if (child?.parent) {
    dated.push({
      date: arrivalOf(child),
      title: child.parent.method === 'seed' ? 'First seedling' : `First ${child.parent.method} taken`,
      detail: child.name,
    })
  }

  for (const record of [leafRecord(state), familyRecord(state)]) {
    if (record?.code !== code) continue
    dated.push({
      date: record.date,
      title: record.name === 'Most new leaves' ? record.name : `The ${record.name.toLowerCase()}`,
      detail: record.name === 'Most new leaves' ? `of all plants, ${record.count} so far` : plural(record.count, 'plant'),
      ribbon: 'grown',
    })
  }

  dated.push(...settledMilestones(events))

  // What the plant won and no line above has said yet. The years before the
  // latest are not said again, here as little as anywhere.
  for (const win of wins) {
    if (told.has(win) || win.of === 'year') continue
    const ofAll = /^(leaf|water|photo)-/.test(win.key)
    dated.push({
      date: win.date,
      title: win.title,
      detail: ofAll ? 'of all plants together' : win.detail,
      ribbon: win.ribbon,
    })
  }

  if (dated.length === 1 && here && here.years === 0) {
    dated.push({ date: anniversary(here.since, 1).toISOString(), title: 'One year here', detail: 'coming up', ahead: true })
  }

  return dated.sort(byDay)
}

/**
 * `Into its third pot`, on the day of the latest repot, with the sizes it
 * climbed through as the detail: `12 → 15 → 19 cm`.
 *
 * From the second repot on. A first one is exactly what Care's Last repot row
 * already says, date and sizes both, and the same fact twice on one screen is
 * not a milestone.
 */
function latestPot(events: readonly PlantEvent[]): Milestone | null {
  const repots = events.filter((event) => event.type === 'repot').reverse()
  const last = repots.at(-1)
  if (repots.length < 2 || !last) return null

  const sizes: number[] = []

  for (const repot of repots) {
    if (repot.type !== 'repot') continue
    for (const size of [repot.fromSize, repot.toSize]) {
      if (size === null) continue
      if (sizes.at(-1) === size) continue
      sizes.push(size)
    }
  }

  return {
    date: last.date,
    title: `Into its ${ORDINALS[repots.length] ?? `${repots.length + 1}th`} pot`,
    detail: sizes.length < 2 ? null : `${sizes.join(' → ')} cm`,
  }
}

// --- records --------------------------------------------------------------------

type Held = { name: string; code: string; date: string; count: number }

/** Who has the most of something, on the day it took the lead for good. */
function leaderOf(steps: readonly { code: string; date: string }[]): Omit<Held, 'name'> | null {
  const counts = new Map<string, number>()
  let leader: { code: string; date: string } | null = null
  for (const step of steps) {
    const count = (counts.get(step.code) ?? 0) + 1
    counts.set(step.code, count)
    if (leader?.code !== step.code && count > (leader ? counts.get(leader.code)! : 0)) leader = step
  }
  return leader && { code: leader.code, date: leader.date, count: counts.get(leader.code)! }
}

/** From three on: with one or two there is no telling it from chance. */
const leafRecord = memo((state): Held | null => {
  const held = leaderOf(
    everLogged(state)
      .filter((event) => event.type === 'leaf')
      .map((event) => ({ code: event.plantCode, date: event.date })),
  )
  return held && held.count >= 3 ? { name: 'Most new leaves', ...held } : null
})

const familyRecord = memo((state): Held | null => {
  const held = leaderOf(
    everOwned(state).map((plant) => ({ code: rootOf(state, plant).code, date: arrivalOf(plant) })),
  )
  return held && held.count >= 3 ? { name: 'Largest family', ...held } : null
})

/** One record: what for, who holds it, and the plant that opens. */
export type RecordLine = { name: string; value: string; genus?: string; code: string | null }

/** Who holds what. Unlike a milestone, a record can be taken over. */
export const recordsOf = memo((state): RecordLine[] => {
  const plants = everOwned(state)
  const events = everLogged(state)
  const nameOf = (code: string) => findPlant(state, code)?.name ?? code
  const lines: RecordLine[] = []

  const eldest = plants.find((plant) => timeHere(plant))
  if (eldest && plants.length > 1) {
    lines.push({
      name: 'Longest here',
      value: `${eldest.name}, since ${formatMonthYear(arrivalOf(eldest))}`,
      code: eldest.code,
    })
  }

  const leaves = leafRecord(state)
  if (leaves) lines.push({ name: leaves.name, value: `${nameOf(leaves.code)}, ${leaves.count}`, code: leaves.code })

  const family = familyRecord(state)
  if (family) {
    lines.push({ name: family.name, value: `${nameOf(family.code)}, ${family.count} plants`, code: family.code })
  }

  // The genus there is most of now, so without the plants that are gone.
  const genera = new Map<string, { name: string; count: number }>()
  for (const plant of plants) {
    const key = genusKey(plant)
    if (!key || isGone(plant)) continue
    const found = genera.get(key)
    if (found) found.count += 1
    else genera.set(key, { name: plant.genus.trim(), count: 1 })
  }
  const largest = [...genera.values()].sort((a, b) => b.count - a.count)[0]
  if (largest && genera.size > 1 && largest.count >= 3) {
    lines.push({ name: 'Largest genus', genus: largest.name, value: `, ${largest.count} plants`, code: null })
  }

  const waterings = events.filter((event) => event.type === 'water')
  const thirstiest = leaderOf(waterings.map((event) => ({ code: event.plantCode, date: event.date })))
  if (thirstiest && thirstiest.count >= 10) {
    lines.push({
      name: 'Thirstiest',
      value: `${nameOf(thirstiest.code)}, ${thirstiest.count} waterings`,
      code: thirstiest.code,
    })
  }

  let wait: { code: string; days: number } | null = null
  for (const event of events) {
    if (event.type !== 'note' || !event.fromWishlist) continue
    if (!wait || event.fromWishlist > wait.days) wait = { code: event.plantCode, days: event.fromWishlist }
  }
  if (wait) {
    lines.push({ name: 'Longest on the wishlist', value: `${nameOf(wait.code)}, ${plural(wait.days, 'day')}`, code: wait.code })
  }

  const days = new Map<string, { date: string; plants: Set<string> }>()
  for (const event of waterings) {
    const day = isoToInputValue(event.date)
    const found = days.get(day) ?? { date: event.date, plants: new Set<string>() }
    found.plants.add(event.plantCode)
    days.set(day, found)
  }
  const busiest = [...days.values()].sort((a, b) => b.plants.size - a.plants.size)[0]
  if (busiest && busiest.plants.size >= 5) {
    lines.push({ name: 'Busiest day', value: `${formatDayLongMonth(busiest.date)}, ${busiest.plants.size} watered`, code: null })
  }

  return lines
})

/** The next days somebody is a whole year here again, nearest first. Three:
 *  it is something to look forward to and not an agenda. */
export function comingUp(state: State): { date: string; plants: Plant[]; title: string }[] {
  const days = new Map<string, { date: string; plants: Plant[]; title: string }>()
  for (const plant of everOwned(state)) {
    const here = timeHere(plant)
    if (!here) continue
    const years = here.years + 1
    const date = anniversary(here.since, years).toISOString()
    const key = `${isoToInputValue(date)} ${years}`
    const found = days.get(key)
    if (found) found.plants.push(plant)
    else days.set(key, { date, plants: [plant], title: yearsWord(years).toLowerCase() })
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
}

// --- the years --------------------------------------------------------------------

/**
 * Each year the log has something in, newest first: what it added up to.
 *
 * Losses are not here, and not by choice. A plant's status changes without a
 * date — the log records the plant dying no more than it records it being
 * given away — so a year cannot be told what it lost without guessing.
 */
export type Year = { year: number; leaves: number; blooms: number; added: number; grown: number }

export const yearsInReview = memo((state): Year[] => {
  const years = new Map<number, { leaves: number; blooms: number; added: number; grown: number }>()
  const at = (year: number) => {
    const found = years.get(year)
    if (found) return found
    const fresh = { leaves: 0, blooms: 0, added: 0, grown: 0 }
    years.set(year, fresh)
    return fresh
  }
  const everOwned = livePlants(state).filter((plant) => !plant.wish)
  for (const plant of everOwned) {
    const year = at(yearOf(arrivalOf(plant)))
    year.added += 1
    if (isGrownHere(plant)) year.grown += 1
    for (const event of eventsFor(state, plant.code)) {
      if (event.type === 'leaf') at(yearOf(event.date)).leaves += 1
      if (event.type === 'bloom') at(yearOf(event.date)).blooms += 1
    }
  }
  return [...years.entries()].sort((a, b) => b[0] - a[0]).map(([year, figures]) => ({ year, ...figures }))
})
