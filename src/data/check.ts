/**
 * Whether records from outside — a backup file, the repository — can be read
 * at all.
 *
 * Only what the app cannot do without: what a record is filed under, and the
 * dates everything is counted from. A date that is not one does not fail here
 * and now but on whichever screen formats it, every time it is opened, long
 * after the import that let it in. What is merely missing is filled in by
 * `migratePlant` instead.
 */

import type { Plant, PlantEvent, VocabItem } from './types'

type Refuse = (problem: string) => Error

export function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

export function checkPlants(list: readonly unknown[], refuse: Refuse): Plant[] {
  return check<Plant>(list, 'plant', (plant) => isText(plant.code), refuse)
}

export function checkEvents(list: readonly unknown[], refuse: Refuse): PlantEvent[] {
  return check<PlantEvent>(
    list,
    'entry',
    (event) => isText(event.id) && isText(event.plantCode) && isText(event.type) && isDate(event.date),
    refuse,
  )
}

export function checkVocab(list: readonly unknown[], refuse: Refuse): VocabItem[] {
  return check<VocabItem>(
    list,
    'list item',
    (item) => isText(item.id) && typeof item.name === 'string',
    refuse,
  )
}

function check<T>(
  list: readonly unknown[],
  what: string,
  readable: (record: Partial<Record<keyof T | string, unknown>>) => boolean,
  refuse: Refuse,
): T[] {
  list.forEach((record, index) => {
    if (typeof record !== 'object' || record === null || !readable(record)) {
      throw refuse(`${what} ${index + 1} of ${list.length} is damaged.`)
    }
  })
  return list as T[]
}
