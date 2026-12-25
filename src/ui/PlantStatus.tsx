/**
 * How a plant stands today, and the one thing to say back about it: that it is
 * still moist, or that the last press was a slip.
 */

import { recheckAfter, wetToday } from '~/data/selectors'
import { foundWet, removeEvent, useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { nextDay, standing, standingWord } from '~/data/watering'
import { cn } from '~/lib/cn'
import { plural } from '~/lib/format'
import { useTodayAfter } from '~/lib/todayAfter'
import { TextLink } from './shelf'
import type { Watering } from './watering'

export function daysAgo(days: number | null): string {
  if (days === null) return 'never'
  if (days <= 0) return 'today'
  return days === 1 ? 'yesterday' : `${plural(days, 'day')} ago`
}

const NOT_ON_THE_ROUND: Partial<Record<Plant['status'], string>> = {
  dormant: 'Asleep',
  died: 'Died',
  'given-away': 'Given away',
}

export function PlantStatus({
  plant,
  watering,
  className,
}: {
  plant: Plant
  watering: Watering
  className?: string
}) {
  const state = useStore()
  const [fallback] = useTodayAfter()
  const each = standing(state, plant, fallback)
  const wet = wetToday(state, plant.code)
  const resting = NOT_ON_THE_ROUND[plant.status]

  const word = each.watered
    ? 'Watered today'
    : resting
      ? resting
      : wet
        ? `Still moist, look again ${nextDay(each.until)}`
        : !each.due
          ? `Next water ${nextDay(each.until)}`
          : each.late > 0 || each.days === null
            ? standingWord(each)
            : 'Needs water today'
  // The same brown as on Today, and only for the same words.
  const late = !each.watered && !resting && !wet && each.due && each.late > 0

  return (
    <div className={cn('flex min-h-touch flex-wrap items-center justify-between gap-x-6', className)}>
      <p className={cn('text-heading', late && 'text-late')}>{word}</p>
      {each.watered ? (
        <TextLink aria-label={`Undo ${plant.name}'s water`} onClick={() => watering.toggle(plant)}>
          Undo
        </TextLink>
      ) : resting ? null : wet ? (
        <TextLink onClick={() => void removeEvent(wet.id)}>Undo</TextLink>
      ) : each.due ? (
        <TextLink
          title={`Asks again in ${plural(recheckAfter(each.rhythm ?? fallback), 'day')}`}
          onClick={() => void foundWet(plant.code)}
        >
          Not yet, still moist
        </TextLink>
      ) : null}
    </div>
  )
}
