/**
 * Where every plant stands today, and the rooms they stand in.
 *
 * Each is measured against its own rhythm — the gap you usually leave between
 * its waterings, read back out of its log (see `waterRhythm`) — and a plant
 * past that gap is owed water. Late is how many days past. Only a plant with a
 * rhythm can be late: late is a claim about a habit, and one watered once has
 * none yet, so it is simply due once the days set in Settings are up.
 *
 * All of it is read as it stood this morning. A plant watered today is still
 * due today and done, which is what lets its shadow stay on the shelf, and an
 * undo find everything where it was.
 */

import type { State } from './store'
import {
  eventsFor,
  recheckAfter,
  todayList,
  vocabName,
  waterRhythm,
  wateringToday,
  wetSinceWater,
} from './selectors'
import type { Id, Plant } from './types'
import { addDays, daysSince, formatDayMonth, isoToInputValue, todayInputValue } from '~/lib/date'
import { plural } from '~/lib/format'

export type Standing = {
  plant: Plant
  /** Days since the last watering before today's; null when there is none. */
  days: number | null
  rhythm: number | null
  /** Owed water as the day began, whether or not it has had it since. */
  due: boolean
  /** Days past its usual gap, 0 when it is not. */
  late: number
  /** For a plant that is not due: days until it is. */
  until: number
  watered: boolean
  /** Felt today and still moist. */
  wet: boolean
}

export function standing(state: State, plant: Plant, fallback: number): Standing {
  const today = todayInputValue()
  const before = eventsFor(state, plant.code).find(
    (event) => event.type === 'water' && isoToInputValue(event.date) !== today,
  )
  const days = before ? daysSince(before.date) : null
  const rhythm = waterRhythm(state, plant.code, true)
  const gap = rhythm ?? fallback
  const wetAt = wetSinceWater(state, plant.code)
  const base = {
    plant,
    days,
    rhythm,
    watered: wateringToday(state, plant.code) !== null,
    wet: wetAt !== null && isoToInputValue(wetAt) === today,
  }

  // Found still moist since its last watering: not owed until it is worth
  // feeling again, then by its days as before.
  if (wetAt !== null) {
    const left = recheckAfter(gap) - daysSince(wetAt)
    if (left > 0) return { ...base, due: false, late: 0, until: left }
  }
  if (days === null) return { ...base, due: true, late: 0, until: 0 }
  return {
    ...base,
    due: days >= gap,
    late: rhythm === null ? 0 : Math.max(0, days - rhythm),
    until: Math.max(0, gap - days),
  }
}

export type Room = {
  /** Null for the plants that stand nowhere yet. */
  id: Id | null
  name: string
  /** Owed water today, longest past its gap first. */
  due: Standing[]
  /** Everything else in it, soonest first. */
  rest: Standing[]
}

/** The whole house: the rooms with water owed first, the latest leading, and
 *  then the rest by when they are next. Nothing here changes order as you
 *  water, so the round you started is the round you finish. */
export function roomsToday(state: State, fallback: number): Room[] {
  const rooms = new Map<Id | null, Room>()
  for (const plant of todayList(state)) {
    const name = vocabName(state, plant.locationId)
    const id = name && name !== '—' ? plant.locationId : null
    let room = rooms.get(id)
    if (!room) {
      room = { id, name: id === null ? 'No place' : name, due: [], rest: [] }
      rooms.set(id, room)
    }
    const each = standing(state, plant, fallback)
    ;(each.due ? room.due : room.rest).push(each)
  }

  const byName = (a: Standing, b: Standing) => a.plant.name.localeCompare(b.plant.name)
  // Never watered is infinitely long ago; compared rather than subtracted,
  // since infinity minus itself is not a number.
  const age = (each: Standing) => each.days ?? Infinity
  for (const room of rooms.values()) {
    room.due.sort(
      (a, b) => b.late - a.late || (age(a) === age(b) ? byName(a, b) : age(b) > age(a) ? 1 : -1),
    )
    room.rest.sort((a, b) => a.until - b.until || byName(a, b))
  }

  return [...rooms.values()].sort((a, b) => {
    if ((a.due.length > 0) !== (b.due.length > 0)) return a.due.length > 0 ? -1 : 1
    const first =
      a.due.length > 0
        ? (b.due[0]?.late ?? 0) - (a.due[0]?.late ?? 0) || b.due.length - a.due.length
        : (a.rest[0]?.until ?? 0) - (b.rest[0]?.until ?? 0)
    return first || a.name.localeCompare(b.name)
  })
}

export const stillDue = (room: Room) => room.due.filter((each) => !each.watered)

/** `tomorrow`, `Sunday`, `14 Jan`. */
export function nextDay(until: number): string {
  if (until <= 0) return 'today'
  if (until === 1) return 'tomorrow'
  const day = addDays(new Date(), until)
  return until < 7
    ? day.toLocaleDateString('en-GB', { weekday: 'long' })
    : formatDayMonth(day.toISOString())
}

/** What is said under a plant: `3 days late`, `Today`, `Sunday`. */
export function standingWord(each: Standing): string {
  if (each.watered) return 'Watered'
  if (each.due) {
    if (each.days === null) return 'Not watered yet'
    return each.late > 0 ? `${plural(each.late, 'day')} late` : 'Today'
  }
  const next = nextDay(each.until)
  return each.wet ? `Moist, ${next}` : next.charAt(0).toUpperCase() + next.slice(1)
}

/** The same for a whole room: `3 plants, up to 4 days late`. */
export function roomWord(room: Room): string {
  const left = stillDue(room)
  if (room.due.length === 0) {
    const next = room.rest[0]
    return next ? `Next due ${nextDay(next.until)}` : ''
  }
  if (left.length === 0) return 'Watered'
  if (left.length === 1) return standingWord(left[0]!)
  const late = Math.max(...left.map((each) => each.late))
  return `${left.length} plants, ${late > 0 ? `up to ${plural(late, 'day')} late` : 'today'}`
}
