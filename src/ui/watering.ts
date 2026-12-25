/**
 * Watering from a shelf: the press, the pour that answers it, and taking it
 * back. One of these per screen, handed to everything on it that waters, so
 * the short sheet and the shelf behind it show the same plant drinking.
 */

import { useRef, useState } from 'react'
import { wateringToday } from '~/data/selectors'
import { removeEvent, takeBackWater, useStore, waterPlants } from '~/data/store'
import type { Plant } from '~/data/types'
import { navigate, routes } from '~/lib/router'
import { announce } from './announce'
import type { Drinking } from './shelf'

/** Seconds between one plant and the next when a shelf is watered at once,
 *  and the longest the last one waits. */
const STAGGER = 0.12
const LONGEST_WAIT = 1.8

export type Watering = {
  water: (codes: readonly string[]) => void
  takeBack: (codes: readonly string[]) => void
  /** Water it, or take today's back. */
  toggle: (plant: Plant) => void
  drinking: (plant: Plant, due: boolean) => Drinking
}

export function useWatering(): Watering {
  const state = useStore()
  // What was watered by a press on this screen, and how long each waits its
  // turn. Every other watering of today is simply there as the screen opens.
  const [poured, setPoured] = useState<ReadonlyMap<string, number>>(() => new Map())
  const writing = useRef(new Set<string>())

  /** One write at a time for a plant: the entry shows a moment after the
   *  press, and a double tap in that moment would log two waterings. */
  const once = async (codes: readonly string[], work: (codes: string[]) => Promise<unknown>) => {
    const free = codes.filter((code) => !writing.current.has(code))
    if (free.length === 0) return
    for (const code of free) writing.current.add(code)
    try {
      await work(free)
    } finally {
      for (const code of free) writing.current.delete(code)
    }
  }

  const water = (codes: readonly string[]) =>
    void once(
      codes.filter((code) => wateringToday(state, code) === null),
      (thirsty) => {
        const gap = Math.min(STAGGER, LONGEST_WAIT / Math.max(1, thirsty.length))
        setPoured((was) => new Map([...was, ...thirsty.map((code, i) => [code, i * gap] as const)]))
        return announce(() => waterPlants(thirsty))
      },
    )

  const forget = (codes: readonly string[]) =>
    setPoured((was) => new Map([...was].filter(([code]) => !codes.includes(code))))

  const takeBack = (codes: readonly string[]) => {
    forget(codes)
    void once(codes, takeBackWater)
  }

  return {
    water,
    takeBack,
    toggle: (plant) => {
      const today = wateringToday(state, plant.code)
      if (!today) water([plant.code])
      // A watering with a photograph on it is more than a tick, so it is not
      // taken back blind from a shelf: the press opens the plant, where the
      // entry and its picture are in view.
      else if (today.photo) navigate(routes.plant(plant.code))
      else {
        forget([plant.code])
        void once([plant.code], () => removeEvent(today.id))
      }
    },
    drinking: (plant, due) => {
      const watered = wateringToday(state, plant.code) !== null
      return {
        thirsty: due,
        watered,
        pouring: poured.has(plant.code),
        wait: poured.get(plant.code) ?? 0,
      }
    },
  }
}
