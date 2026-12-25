/**
 * The short sheet: a plant off the shelf, without leaving the room.
 *
 * On a round you want one of three things from a plant — water it, say it is
 * still moist, write something down — and then the next one. So its name
 * opens this and not its page; the page is the last line of it.
 */

import { useState } from 'react'
import { useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { standing } from '~/data/watering'
import { wallFor } from '~/art/paint'
import { formatSpecies, plural } from '~/lib/format'
import { routes } from '~/lib/router'
import { useTodayAfter } from '~/lib/todayAfter'
import { LogSheet, type LogIntent } from '~/screens/LogSheet'
import { IconButton } from './Button'
import { Icon } from './Icon'
import { daysAgo, PlantStatus } from './PlantStatus'
import { Sheet } from './Sheet'
import { DrinkingPlant, Fact, NamePlate, Thing } from './shelf'
import type { Watering } from './watering'

export function PeekSheet({
  plant,
  watering,
  onClose,
}: {
  plant: Plant
  watering: Watering
  onClose: () => void
}) {
  const state = useStore()
  const [fallback] = useTodayAfter()
  const [logging, setLogging] = useState<LogIntent | null>(null)
  const each = standing(state, plant, fallback)
  const species = formatSpecies(plant)
  const drinking = watering.drinking(plant, each.due)

  if (logging) {
    return (
      <LogSheet
        plant={plant}
        intent={logging}
        onClose={() => setLogging(null)}
        onLogged={() => setLogging(null)}
      />
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={plant.name}
      head={
        <div className="sheet-wall relative" style={{ background: wallFor(state, plant.locationId) }}>
          <IconButton
            icon="close"
            label="Close"
            size={22}
            onClick={onClose}
            className="absolute top-2 right-2 z-10 text-ink"
          />
          <div className="flex h-42 items-end gap-6 pr-16 pl-6">
            <button
              type="button"
              aria-label={each.watered ? `Take back ${plant.name}'s water` : `Water ${plant.name}`}
              onClick={() => watering.toggle(plant)}
              className="flex w-29 justify-center"
            >
              <DrinkingPlant plant={plant} width={112} after="stay" {...drinking} />
            </button>
            <button
              type="button"
              aria-label="Water"
              aria-hidden={each.watered}
              disabled={each.watered}
              onClick={() => watering.water([plant.code])}
              className="grasp transition-opacity delay-500 duration-300 disabled:opacity-30"
            >
              <Thing name="can" width={78} />
            </button>
            <button
              type="button"
              aria-label="Log activity"
              onClick={() => setLogging({ kind: 'new' })}
              className="grasp"
            >
              <Thing name="note" width={50} />
            </button>
          </div>
          <div className="wood flex items-center pl-6">
            <span className="flex w-29 justify-center">
              <NamePlate>{plant.name}</NamePlate>
            </span>
          </div>
        </div>
      }
    >
      <div className="pt-4">
        <h2 className="font-display text-[1.625rem] leading-8 font-semibold text-balance italic">
          {species || plant.name}
        </h2>
        <PlantStatus plant={plant} watering={watering} />
        <Fact name="Last watered" strong>
          {each.watered ? 'today' : daysAgo(each.days)}
        </Fact>
        <Fact name="Usually" strong>
          {each.rhythm === null ? 'not known yet' : `every ${plural(each.rhythm, 'day')}`}
        </Fact>
        <a
          href={routes.plant(plant.code)}
          className="mt-3 flex min-h-control items-center justify-between border-t border-line pt-1 font-display text-[1.1875rem] font-semibold active:opacity-60"
        >
          Open plant page
          <Icon name="chevronRight" size={19} />
        </a>
      </div>
    </Sheet>
  )
}
