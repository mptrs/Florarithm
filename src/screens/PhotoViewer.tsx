/**
 * Every photograph of one plant, one at a time.
 *
 * Reached by tapping the photograph on a phone, and by "All photos" under it
 * on a desktop. It takes the whole window, the tab bar and the sidebar
 * included: this is a place for looking, and everything that is not the
 * picture only competes with it.
 *
 * The filmstrip runs oldest to newest, so reading it left to right is watching
 * the plant grow — which is the reason to keep photographing one at all. The
 * one decision to make here is which photograph stands for the plant, and it
 * is made against the picture rather than against a row of thumbnails in the
 * edit form.
 *
 * Stepping replaces the address rather than pushing it, so Back — the button,
 * the swipe, Escape — leaves the photographs in one go, however many of them
 * were looked at on the way.
 */

import { useEffect, useRef } from 'react'
import { usePhoto } from '~/data/photos'
import { currentPhotoEvent, findPlant, photoEventsFor } from '~/data/selectors'
import { choosePhoto, describeEvent, useStore, type State } from '~/data/store'
import type { Plant, PlantEvent } from '~/data/types'
import { cn } from '~/lib/cn'
import { daysBetween, formatDayMonth, formatDate, formatLongDate, yearOf } from '~/lib/date'
import { plural } from '~/lib/format'
import { canGoBack, navigate, redirect, routes } from '~/lib/router'
import { Icon } from '~/ui/Icon'
import { TextLink } from '~/ui/shelf'
import { detailOf, frameRatio } from './PlantScreen'

export function PhotoViewer({ code, eventId }: { code: string; eventId: string | null }) {
  const state = useStore()
  const plant = findPlant(state, code)
  // Oldest first: the filmstrip is a growth series, and "3 of 7" counts up
  // through the plant's life rather than back down it.
  const photos = plant && !plant.deleted ? [...photoEventsFor(state, code)].reverse() : []
  const standing = currentPhotoEvent(state, code)
  const found = photos.findIndex((event) => event.id === (eventId ?? standing?.id))
  const index = found === -1 ? photos.length - 1 : found
  const shown = photos[index]

  const close = () => {
    if (canGoBack()) window.history.back()
    else navigate(routes.plant(code))
  }
  const step = (by: number) => {
    const target = photos[index + by]
    if (target) redirect(routes.photos(code, target.id))
  }

  // Read through a ref so the listener is attached once, not once per photo.
  const keys = useRef({ close, step })
  keys.current = { close, step }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') keys.current.close()
      else if (event.key === 'ArrowLeft') keys.current.step(-1)
      else if (event.key === 'ArrowRight') keys.current.step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The last photograph deleted, or an address for a plant that is gone:
  // there is nothing here to look at, so go back to the plant it was about.
  const empty = state.status === 'ready' && !shown
  useEffect(() => {
    if (empty) redirect(routes.plant(code))
  }, [empty, code])

  if (!plant || !shown) return null

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 px-3 pt-3 md:px-6 md:pt-6">
          <WaySign name={plant.name} href={routes.plant(code)} onBack={close} />
          <Position index={index} total={photos.length} className="shrink-0 pr-1 lg:hidden" />
        </header>

        <Stage
          event={shown}
          plant={plant}
          canEarlier={index > 0}
          canLater={index < photos.length - 1}
          onStep={step}
        />

        {/* Under the picture where there is no width to spare for a column
            beside it. */}
        <div className="mt-4 shrink-0 px-4 md:flex md:items-end md:justify-between md:gap-8 md:px-8 lg:hidden">
          <Facts plant={plant} event={shown} state={state} />
          <Choice plant={plant} event={shown} standing={standing} />
        </div>

        <Filmstrip photos={photos} index={index} code={code} />
      </div>

      <aside className="hidden w-80 shrink-0 flex-col border-l border-line p-8 lg:flex">
        <Position index={index} total={photos.length} />
        <div className="mt-2">
          <Facts plant={plant} event={shown} state={state} />
        </div>
        <Choice plant={plant} event={shown} standing={standing} />
        <p className="mt-auto text-label text-ink-muted">Arrow keys step through, Esc goes back.</p>
      </aside>
    </div>
  )
}

/** The pointer back to the plant. A link as well as a button, because these
 *  photographs have an address of their own and can be opened cold. */
function WaySign({ name, href, onBack }: { name: string; href: string; onBack: () => void }) {
  return (
    <a
      href={href}
      aria-label={`Back to ${name}`}
      onClick={(event) => {
        event.preventDefault()
        onBack()
      }}
      className="sign warmwood active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
    >
      <span>
        <span className="truncate">{name}</span>
      </span>
    </a>
  )
}

function Position({ index, total, className }: { index: number; total: number; className?: string }) {
  return (
    <p className={cn('text-ink-muted', className)}>{`Photo ${index + 1} of ${total}`}</p>
  )
}

/**
 * The photograph as large as the window allows, in its own shape.
 *
 * `max-h-full max-w-full` on the picture itself rather than `object-contain`
 * in a fixed box: the white mount then belongs to the photograph's own edges,
 * not to an invisible frame around it.
 */
function Stage({
  event,
  plant,
  canEarlier,
  canLater,
  onStep,
}: {
  event: PlantEvent
  plant: Plant
  canEarlier: boolean
  canLater: boolean
  onStep: (by: number) => void
}) {
  const url = usePhoto(event.id)
  const touch = useRef<{ x: number; y: number } | null>(null)

  return (
    <div
      className="mt-4 flex min-h-0 flex-1 items-center gap-3 px-4 md:px-6"
      // A phone steps by swiping the picture. Only a mostly-sideways swipe
      // counts, so a vertical flick at the edge of the screen stays a flick.
      onTouchStart={(e) => {
        const point = e.touches[0]
        touch.current = point ? { x: point.clientX, y: point.clientY } : null
      }}
      onTouchEnd={(e) => {
        const start = touch.current
        const point = e.changedTouches[0]
        touch.current = null
        if (!start || !point) return
        const dx = point.clientX - start.x
        const dy = point.clientY - start.y
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) onStep(dx < 0 ? 1 : -1)
      }}
    >
      {/* Beside the picture rather than over it, a row step from its edge:
          the picture is the thing being looked at, and nothing sits on it. */}
      <StepButton direction="earlier" disabled={!canEarlier} onClick={() => onStep(-1)} />
      <div className="relative h-full min-w-0 flex-1">
        <div className="absolute inset-0 flex items-center justify-center">
          {url ? (
            <img
              src={url}
              alt={`${plant.name}, photographed ${formatDate(event.date)}`}
              className="framed max-h-full max-w-full"
            />
          ) : null}
        </div>
      </div>
      <StepButton direction="later" disabled={!canLater} onClick={() => onStep(1)} />
    </div>
  )
}

/** Only where there is a pointer and room beside the picture; a phone swipes. */
function StepButton({
  direction,
  disabled,
  onClick,
}: {
  direction: 'earlier' | 'later'
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={direction === 'earlier' ? 'Earlier photo' : 'Later photo'}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'warm hidden size-touch shrink-0 items-center justify-center rounded-md text-ink-muted md:flex',
        'hover:bg-sunk hover:text-ink active:opacity-70 disabled:pointer-events-none disabled:opacity-30',
        'focus-visible:outline-2 focus-visible:outline-leaf',
      )}
    >
      <Icon name={direction} size={24} />
    </button>
  )
}

/** When it was taken, how far into the plant's life that was, and the entry
 *  the photograph belongs to. */
function Facts({ plant, event, state }: { plant: Plant; event: PlantEvent; state: State }) {
  const age = sinceArrival(plant.origin.date ?? plant.createdAt, event.date)
  const detail = detailOf(event, state)
  // A photograph logged as just that has nothing more to say about itself.
  const entry = event.type === 'photo' ? null : describeEvent(event)

  return (
    <div className="min-w-0">
      <h2 className="font-display text-[1.625rem] leading-8 font-bold">{formatLongDate(event.date)}</h2>
      {age ? <p className="text-ink-muted">{age}</p> : null}
      {entry ? <p className="mt-1 font-semibold">{entry}</p> : null}
      {detail ? <p className="line-clamp-3 text-ink-muted">{detail}</p> : null}
    </div>
  )
}

/**
 * The one decision this screen is for.
 *
 * The photograph that already hangs on the plant's page says so rather than
 * offering a button that would do nothing. One you chose can be let go of
 * again, and then the newest hangs there, as it does when nothing was chosen.
 */
function Choice({
  plant,
  event,
  standing,
}: {
  plant: Plant
  event: PlantEvent
  standing: PlantEvent | null
}) {
  if (standing?.id === event.id) {
    return (
      // As high as the link, so choosing a photograph does not move the
      // others under your thumb.
      <div className="flex min-h-touch flex-wrap items-center gap-x-6">
        <p className="flex items-center gap-2 font-semibold">
          <Icon name="check" size={18} />
          On the plant’s page
        </p>
        {plant.photoEventId ? (
          <TextLink onClick={() => void choosePhoto(plant.code, null)}>Use the newest</TextLink>
        ) : null}
      </div>
    )
  }

  return (
    <TextLink strong className="md:shrink-0" onClick={() => void choosePhoto(plant.code, event.id)}>
      Use as the plant’s photo
    </TextLink>
  )
}

/**
 * All of them, oldest first, a year to a group.
 *
 * Each thumbnail keeps the photograph's own shape, within the same bounds as
 * the plant page's frame, so a landscape reads as a landscape at a glance.
 * The one being looked at is kept in view as you step past the edge.
 */
function Filmstrip({ photos, index, code }: { photos: PlantEvent[]; index: number; code: string }) {
  const years: Array<[number, PlantEvent[]]> = []
  for (const event of photos) {
    const year = yearOf(event.date)
    const group = years.at(-1)
    if (group && group[0] === year) group[1].push(event)
    else years.push([year, [event]])
  }

  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [index])

  // Prints on a shelf, a year at a time, with the date in the wood under each.
  return (
    <div
      ref={strip}
      className="prints mt-4"
    >
      {years.map(([year, events]) => (
        <div key={year} className="flex shrink-0 items-end">
          <span className="print-year">{year}</span>
          <div className="flex items-end">
            {events.map((event) => (
              <Thumb
                key={event.id}
                event={event}
                code={code}
                current={photos[index]?.id === event.id}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function Thumb({ event, code, current }: { event: PlantEvent; code: string; current: boolean }) {
  const url = usePhoto(event.id)
  const height = 56

  return (
    <button
      type="button"
      aria-label={`Photographed ${formatDate(event.date)}`}
      aria-current={current}
      onClick={() => redirect(routes.photos(code, event.id))}
      className="print"
    >
      <span className="framed-small" style={{ height, width: Math.round(height * frameRatio(event.photo)) }}>
        {url ? (
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <span className="block size-full bg-sunk" />
        )}
      </span>
      <span className="print-day">{formatDayMonth(event.date)}</span>
    </button>
  )
}

/** `1 year, 4 months after it arrived`. Calendar months, so a photograph taken
 *  on the same date a year on reads as exactly a year. Nothing for a picture
 *  dated before the plant arrived: there is no honest way to say that. */
function sinceArrival(arrived: string, taken: string): string | null {
  const days = daysBetween(arrived, taken)
  if (days < 0) return null
  if (days === 0) return 'The day it arrived'

  const from = new Date(arrived)
  const to = new Date(taken)
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 +
    (to.getMonth() - from.getMonth()) -
    (to.getDate() < from.getDate() ? 1 : 0)
  if (months < 1) return `${plural(days, 'day')} after it arrived`

  const years = Math.floor(months / 12)
  const rest = months % 12
  const span = [years ? plural(years, 'year') : '', rest ? plural(rest, 'month') : '']
    .filter(Boolean)
    .join(', ')
  return `${span} after it arrived`
}
