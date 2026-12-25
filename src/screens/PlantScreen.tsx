/**
 * The plant.
 *
 * This is where a sticker brings you, so it is the most important screen in the
 * app. The plant stands on its shelf, in the colour of the room it is in, with
 * the can beside it: one press waters. Its photographs hang on the wall behind
 * it, framed. Under the shelf is everything written down about it.
 *
 * Fertiliser always goes in with the water, so there is nothing to choose
 * between. Anything else that happens is the notepad: on the shelf from `md`,
 * and the tab bar's centre button on a phone.
 *
 * There is no edit screen. Each part of the page opens the sheet it is written
 * in; see `Part` and `PlantSheets`.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { usePhoto } from '~/data/photos'
import {
  childrenOf,
  countThisYear,
  currentPhotoEvent,
  descendantCodes,
  eventsByMonth,
  findPlant,
  historyFor,
  lastEventOf,
  lastRepot,
  lineageOf,
  photoEventsFor,
  vocabName,
} from '~/data/selectors'
import {
  deletePlantForever,
  describeEvent,
  removeEvent,
  updateEvent,
  useStore,
  type State,
} from '~/data/store'
import type { EventPhoto, Plant, PlantEvent } from '~/data/types'
import { standing } from '~/data/watering'
import { wallFor } from '~/art/paint'
import { PlantArt } from '~/art/PlantArt'
import { cn } from '~/lib/cn'
import { type Milestone, milestonesOf, timeHere } from '~/data/milestones'
import { PlantMarker, Rosette } from '~/art/Rosette'
import { daysSince, formatDate, formatDayMonth, yearOf } from '~/lib/date'
import { formatPotSize, formatPrice, formatSpecies, label, plural } from '~/lib/format'
import { nextInLine } from '~/lib/nameGenerator'
import { canGoBack, navigate, plantUrl, redirect, routes, type SheetPart } from '~/lib/router'
import { useTodayAfter } from '~/lib/todayAfter'
import { Button } from '~/ui/Button'
import { useConfirm } from '~/ui/ConfirmDialog'
import { DatePicker } from '~/ui/DatePicker'
import { Icon } from '~/ui/Icon'
import { onLogRequest } from '~/ui/logRequest'
import { daysAgo, PlantStatus } from '~/ui/PlantStatus'
import { EmptyState, Page, PartTitle } from '~/ui/primitives'
import { QrCodeBox } from '~/ui/QrCode'
import { SettlingCards } from '~/ui/Settling'
import {
  BackSign,
  DrinkingPlant,
  Fact,
  NamePlate,
  Part,
  Plank,
  SpeciesName,
  TextLink,
  Thing,
} from '~/ui/shelf'
import { Sheet } from '~/ui/Sheet'
import { SwipeRow, type SwipeAction } from '~/ui/SwipeRow'
import { showToast } from '~/ui/toast'
import { useWatering, type Watering } from '~/ui/watering'
import { LogSheet, type LogIntent } from './LogSheet'
import { CameFromSheet, FamilySheet, LivesSheet, WhatItIsSheet } from './PlantSheets'

export function PlantScreen({ code, part }: { code: string; part?: SheetPart }) {
  const state = useStore()
  const plant = findPlant(state, code)
  const watering = useWatering()
  const [intent, setIntent] = useState<LogIntent | null>(null)
  const [tag, setTag] = useState(false)
  const [correcting, setCorrecting] = useState(false)
  const [entry, setEntry] = useState<PlantEvent | null>(null)
  const [sheet, setSheet] = useState<SheetPart | null>(part ?? null)

  // A sheet that a link opened (`#edit/…`, `#have/…`) closes back to wherever
  // the link was followed from; one opened from this page just closes.
  const closeSheet = (opened: SheetPart) => {
    setSheet(null)
    if (part === opened) {
      if (canGoBack()) window.history.back()
      else redirect(routes.plant(code))
    }
  }

  // The tab bar's Log asks for the sheet; this page is the one that has it.
  useEffect(() => onLogRequest(() => setIntent({ kind: 'new' })), [])

  // A tombstoned plant reads exactly like a code that never existed — the
  // lookup itself stays unfiltered so an old event can still name it.
  if (!plant || plant.deleted) return <UnknownPlant code={code} ready={state.status === 'ready'} />

  const species = formatSpecies(plant)
  const edit = (event: PlantEvent) => {
    setEntry(null)
    setIntent({ kind: 'edit', event })
  }

  return (
    <div className="flex flex-1 flex-col">
      <Bench
        plant={plant}
        watering={watering}
        onTag={() => setTag(true)}
        onLog={(start) => setIntent({ kind: 'new', start })}
      />

      <Page className="flex flex-1 flex-col gap-6 pt-4 md:gap-8 md:pt-6">
        <div className="flex flex-col gap-1 xl:flex-row xl:items-center xl:justify-between xl:gap-8">
          {/* What it is, what it is called and its status, in one sheet. */}
          <Part label="Edit what it is" onEdit={() => setSheet('what')} className="min-w-0">
            <h1 className="pr-8 font-display text-display font-semibold text-balance break-words md:text-poster">
              {species ? <SpeciesName plant={plant} /> : plant.name}
            </h1>
          </Part>
          <PlantStatus plant={plant} watering={watering} className="xl:shrink-0" />
        </div>

          <div className="plant-parts">
            <div className="flex min-w-0 flex-col gap-8">
              <SettlingCards code={plant.code} />
              <WaterFacts plant={plant} onCorrect={() => setCorrecting(true)} />
              <Lives plant={plant} onEdit={() => setSheet('lives')} />
              <div className="hidden md:block">
                <Family plant={plant} onEdit={() => setSheet('family')} />
              </div>
            </div>
            <div className="min-w-0">
              <History plant={plant} onOpen={setEntry} onEdit={edit} />
            </div>
            <div className="plant-last min-w-0">
              <div className="md:hidden">
                <Family plant={plant} onEdit={() => setSheet('family')} />
              </div>
              <Came plant={plant} onEdit={() => setSheet('came')} />
              <Milestones plant={plant} />
              <DeleteRow plant={plant} />
            </div>
          </div>
      </Page>

      {sheet === 'what' ? <WhatItIsSheet plant={plant} onClose={() => closeSheet('what')} /> : null}
      {sheet === 'lives' ? (
        <LivesSheet
          plant={plant}
          onClose={() => closeSheet('lives')}
          // A new pot is a repot: the log sheet's own form, with Back to here.
          onRepot={() => {
            setSheet(null)
            setIntent({
              kind: 'repot',
              back: () => {
                setIntent(null)
                setSheet('lives')
              },
            })
          }}
        />
      ) : null}
      {sheet === 'came' ? <CameFromSheet plant={plant} onClose={() => closeSheet('came')} /> : null}
      {sheet === 'family' ? <FamilySheet plant={plant} onClose={() => closeSheet('family')} /> : null}
      {tag ? <TagSheet plant={plant} onClose={() => setTag(false)} /> : null}
      {correcting ? <WateredSheet plant={plant} onClose={() => setCorrecting(false)} /> : null}
      {entry ? <EntrySheet event={entry} onClose={() => setEntry(null)} onEdit={edit} /> : null}

      <LogSheet
        plant={plant}
        intent={intent}
        onClose={() => setIntent(null)}
        onLogged={(milestone) => {
          if (!milestone) showToast('Written down')
        }}
      />
    </div>
  )
}

// --- the shelf ----------------------------------------------------------------

/** The plant on its shelf, what you can do for it beside it, and its
 *  photographs on the wall. */
function Bench({
  plant,
  watering,
  onTag,
  onLog,
}: {
  plant: Plant
  watering: Watering
  onTag: () => void
  onLog: (start?: 'photo') => void
}) {
  const state = useStore()
  const [fallback] = useTodayAfter()
  const { due, watered } = standing(state, plant, fallback)
  const gone = plant.status === 'died' || plant.status === 'given-away'
  const thirsty = due && plant.status === 'active'
  const wall = wallFor(state, plant.locationId)

  return (
    <div className="bench" style={{ background: wall }}>
      <BackSign className="bench-sign" />
      <button
        type="button"
        onClick={onTag}
        className="tag bench-tag focus-visible:outline-2 focus-visible:outline-leaf"
        aria-label="Tag: the code on the pot"
      >
        <span style={{ '--color-wall': wall } as CSSProperties}>
          Tag
          <Icon name="qr" size={15} />
        </span>
      </button>

      <Photographs plant={plant} onAdd={() => onLog('photo')} />

      <div className="bench-row">
        {gone ? null : (
          <>
            <button
              type="button"
              aria-label="Log activity"
              onClick={() => onLog()}
              className="grasp hidden md:block"
            >
              <Thing name="note" width={60} />
            </button>
            <button
              type="button"
              aria-label="Water"
              disabled={watered}
              onClick={() => watering.water([plant.code])}
              className="grasp bench-can transition-opacity delay-1000 duration-300 disabled:opacity-30"
            >
              <Thing name="can" width={108} className="h-auto w-full" />
            </button>
          </>
        )}
        <div className="bench-plant">
          {gone ? (
            <PlantArt plant={plant} width={236} shade className="h-auto w-full" />
          ) : (
            <DrinkingPlant
              plant={plant}
              width={236}
              after="stay"
              {...watering.drinking(plant, thirsty)}
            />
          )}
          <TimeHere plant={plant} />
          <span className="bench-plate">
            <NamePlate large>{plant.name}</NamePlate>
          </span>
        </div>
      </div>
      <div className="bench-wood" />
    </div>
  )
}

/**
 * How long it is here, beside its pot: a rosette with its whole years, and in
 * the first one a marker with the month it came. The one thing every plant
 * has, so the one that stands on the shelf; what it did in that time is under
 * Milestones.
 */
function TimeHere({ plant }: { plant: Plant }) {
  const here = timeHere(plant)
  if (!here) return null
  return (
    <span className="bench-years">
      {here.years > 0 ? (
        <Rosette ribbon="plants" figure={`${here.years} yr`} width={76} />
      ) : (
        <PlantMarker>{`Since ${monthOf(here.since)}`}</PlantMarker>
      )}
      <span className="sr-only">
        {here.years > 0 ? `${plural(here.years, 'year')} here` : `Here since ${formatDate(here.since)}`}
      </span>
    </span>
  )
}

const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short' })
const monthOf = (iso: string) => shortMonth.format(new Date(iso)).slice(0, 3)

/** The photograph that stands for the plant, in a frame that opens all of
 *  them, and beside it from `xl` the two before it. Without one the frame
 *  hangs empty and asks for the first. */
function Photographs({ plant, onAdd }: { plant: Plant; onAdd: () => void }) {
  const state = useStore()
  const photos = photoEventsFor(state, plant.code)
  const first = currentPhotoEvent(state, plant.code)
  const others = photos.filter((event) => event.id !== first?.id).slice(0, 2)

  if (!first) {
    return (
      <button type="button" onClick={onAdd} className="framed bench-frame grasp flex flex-col">
        <span className="flex min-h-0 flex-1 items-center justify-center bg-sunk">
          <span className="takes">
            <Thing name="camera" width={46} />
          </span>
        </span>
        <span className="pt-1 text-center text-label font-semibold">Add a photo</span>
      </button>
    )
  }

  return (
    <>
      <div className="framed bench-frame flex flex-col">
        <a
          href={routes.photos(plant.code)}
          aria-label={photos.length === 1 ? `Photo of ${plant.name}` : `All ${photos.length} photos`}
          className="relative block min-h-0 flex-1 focus-visible:outline-2 focus-visible:outline-leaf"
        >
          <Picture event={first} alt={`${plant.name}, photographed ${formatDate(first.date)}`} />
        </a>
        <span className="flex h-6 items-center justify-between gap-2 pt-1">
          <span className="truncate text-label font-semibold">
            {photos.length === 1 ? formatDayMonth(first.date) : `${photos.length} photos`}
          </span>
          <button
            type="button"
            aria-label="Add a photo"
            onClick={onAdd}
            className="grasp relative after:absolute after:-inset-3"
          >
            <Thing name="camera" width={22} />
          </button>
        </span>
      </div>
      {others.length > 0 ? (
        <div className="bench-small">
          {others.map((event) => (
            <a
              key={event.id}
              href={routes.photos(plant.code, event.id)}
              className="framed flex min-h-0 flex-1 flex-col focus-visible:outline-2 focus-visible:outline-leaf"
            >
              <span className="relative block min-h-0 flex-1">
                <Picture event={event} alt="" />
              </span>
              <span className="truncate pt-1 text-center text-label">
                {`${describeEvent(event)}, ${formatDayMonth(event.date)}`}
              </span>
            </a>
          ))}
        </div>
      ) : null}
    </>
  )
}

/** A picture filling its frame. The mount shows until the bytes are here, or
 *  for good when they are still on another device. */
function Picture({ event, alt }: { event: PlantEvent; alt: string }) {
  const url = usePhoto(event.id)
  return (
    <span className="absolute inset-0 bg-sunk">
      {url ? <img src={url} alt={alt} className="size-full object-cover" /> : null}
    </span>
  )
}

/** A frame's shape, as width over height, for a photograph of this shape: no
 *  taller than a phone held upright and no wider than 3:2. */
export function frameRatio(shape: EventPhoto | undefined): number {
  if (!shape?.width || !shape.height) return 4 / 3
  return Math.min(3 / 2, Math.max(3 / 4, shape.width / shape.height))
}

/** The tag on the pot: the code, the QR for a phone, and the link a sticker is
 *  made from. */
function TagSheet({ plant, onClose }: { plant: Plant; onClose: () => void }) {
  const url = plantUrl(plant.code)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      showToast('Tag link copied')
      onClose()
    } catch {
      // Some browsers keep the clipboard shut. The code above is the same
      // address, and so is the text under it.
      showToast('Copying is blocked here. Use the QR code.', 'warning')
    }
  }
  return (
    <Sheet open onClose={onClose} title={`Tag for ${plant.name}`}>
      <div className="flex flex-col items-center gap-3 py-3">
        <QrCodeBox value={url} size={190} />
        <span className="text-code">{plant.code}</span>
      </div>
      <Plank foot onClick={() => void copy()}>
        Copy tag link
      </Plank>
    </Sheet>
  )
}

// --- watering -----------------------------------------------------------------

function WaterFacts({ plant, onCorrect }: { plant: Plant; onCorrect: () => void }) {
  const state = useStore()
  const [fallback] = useTodayAfter()
  const last = lastEventOf(state, plant.code, 'water')
  const { rhythm } = standing(state, plant, fallback)
  const ago = daysAgo(last ? daysSince(last.date) : null)

  return (
    <section>
      <PartTitle>Watering</PartTitle>
      <Fact
        name="Last watered"
        strong
        label={last ? `Last watered ${ago}. Correct the day` : undefined}
        onPress={last ? onCorrect : undefined}
      >
        {ago}
      </Fact>
      <Fact name="Usually">{rhythm === null ? 'not known yet' : `every ${plural(rhythm, 'day')}`}</Fact>
    </section>
  )
}

/** The last watering, on another day than it was logged, or not at all. */
function WateredSheet({ plant, onClose }: { plant: Plant; onClose: () => void }) {
  const state = useStore()
  const last = lastEventOf(state, plant.code, 'water')
  const [date, setDate] = useState(last?.date ?? '')
  if (!last) return null

  return (
    <Sheet open onClose={onClose} title="Last watered">
      <DatePicker value={date} onChange={setDate} />
      <TextLink
        className="mt-3"
        onClick={() => {
          void removeEvent(last.id)
          onClose()
        }}
      >
        It was not watered then, remove it
      </TextLink>
      <Plank
        foot
        onClick={() => {
          void updateEvent(last.id, { date })
          onClose()
        }}
      >
        Save
      </Plank>
    </Sheet>
  )
}

// --- the facts ----------------------------------------------------------------

const known = (value: string) => value !== '' && value !== '—'
const missing = <span className="text-ink-muted">add</span>

function Lives({ plant, onEdit }: { plant: Plant; onEdit: () => void }) {
  const state = useStore()
  const place = vocabName(state, plant.locationId)
  const medium = vocabName(state, plant.mediumId)
  const repot = lastRepot(state, plant.code)
  const size = plant.potSize === null ? null : formatPotSize(plant.potSize)

  return (
    <Part title="Place and pot" label="Edit where it lives" onEdit={onEdit}>
      <Fact name="Place" dotted>
        {known(place) ? place : missing}
      </Fact>
      <Fact name="Grows in" dotted>
        {[known(medium) ? medium : null, label(plant.system).toLowerCase()].filter(Boolean).join(', ')}
      </Fact>
      <Fact name="Pot" dotted>
        {size || repot
          ? [size, repot ? `since ${formatDayMonth(repot.date)}` : null].filter(Boolean).join(', ')
          : missing}
      </Fact>
    </Part>
  )
}

function Came({ plant, onEdit }: { plant: Plant; onEdit: () => void }) {
  const { origin } = plant
  // Trade and gift are said; bought is what saying nothing means.
  const how = origin.type === 'trade' || origin.type === 'gift' ? label(origin.type) : null
  const from = [origin.from, origin.from ? how?.toLowerCase() : how].filter(Boolean).join(', ')

  return (
    <Part title="Where it came from" label="Edit where it came from" onEdit={onEdit}>
      <Fact name="From" dotted>
        {from || missing}
      </Fact>
      {how && origin.price === null ? null : (
        <Fact name="Price" dotted>
          {origin.price === null ? missing : formatPrice(origin.price)}
        </Fact>
      )}
      <Fact name="Arrived" dotted>
        {origin.date ? formatDate(origin.date) : missing}
      </Fact>
      {plant.tissueCulture ? (
        <Fact name="Started in" dotted>
          tissue culture
        </Fact>
      ) : null}
    </Part>
  )
}

/**
 * The few dates that mattered, oldest first, read out of the log each time.
 * One that was a milestone for the whole collection has its rosette before the
 * day, where History has its photograph, and leads to where it stands.
 */
function Milestones({ plant }: { plant: Plant }) {
  const state = useStore()
  const dated = milestonesOf(state, plant.code)
  const leaves = countThisYear(state, plant.code, 'leaf')
  const blooms = countThisYear(state, plant.code, 'bloom')
  const grown = [
    leaves > 0 ? plural(leaves, 'leaf', 'leaves') : null,
    blooms > 0 ? plural(blooms, 'bloom') : null,
  ].filter(Boolean)
  if (dated.length === 0 && grown.length === 0) return null

  return (
    <section>
      <PartTitle>Milestones</PartTitle>
      {grown.length > 0 ? <Fact name="This year">{grown.join(', ')}</Fact> : null}
      {dated.map((item) => (
        <MilestoneRow key={`${item.title}:${item.date}`} item={item} />
      ))}
    </section>
  )
}

function MilestoneRow({ item }: { item: Milestone }) {
  const thisYear = yearOf(item.date) === new Date().getFullYear()
  const parts = (
    <>
      <span className={cn('min-w-0 leading-5', item.ahead ? 'text-ink-muted' : 'font-semibold')}>
        {item.title}
        {item.detail ? (
          <span className="block text-label font-medium text-pretty text-ink-muted">{item.detail}</span>
        ) : null}
      </span>
      {item.ribbon ? <span className="dots" /> : <span className="flex-1" />}
      {item.ribbon ? <Rosette ribbon={item.ribbon} width={30} /> : null}
      <span className="min-w-13 shrink-0 text-right whitespace-nowrap text-ink-muted">
        {thisYear ? formatDayMonth(item.date) : formatDate(item.date)}
      </span>
    </>
  )
  const row = 'flex min-h-touch w-full items-center gap-2 py-1'
  return item.ribbon ? (
    <a
      href={routes.milestones()}
      className={cn(
        row,
        'rounded-sm active:opacity-60 focus-visible:outline-2 focus-visible:outline-leaf [&:hover_.dots]:border-ink-muted',
      )}
    >
      {parts}
    </a>
  ) : (
    <div className={row}>{parts}</div>
  )
}

/**
 * The way out that is almost never the right one, on its own at the foot of
 * the page. Died and given away keep the record and its whole history, under
 * the status; this is for a record that should never have existed, and it
 * still asks.
 */
function DeleteRow({ plant }: { plant: Plant }) {
  const { confirm, dialog } = useConfirm()

  const remove = async () => {
    const confirmed = await confirm({
      title: `Delete ${plant.name}?`,
      message: 'Its whole history goes with it: every watering, photo and note. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!confirmed) return
    const name = plant.name
    await deletePlantForever(plant.code)
    showToast(`${name} deleted`)
    redirect(routes.collection())
  }

  return (
    <div>
      <TextLink className="text-ink-muted" onClick={() => void remove()}>
        Delete this plant
      </TextLink>
      {dialog}
    </div>
  )
}

// --- history ------------------------------------------------------------------

/** How many entries besides the waterings show before the whole of it is asked for. */
const RECENT = 8

/**
 * What happened, by month. The waterings are a count in the month's own line —
 * there are a hundred of them and they all say the same — and what is worth a
 * line gets one. "All entries" lists every one, waterings included, which is
 * where a slip is found and taken out.
 *
 * A row opens its entry. It can also be dragged: left removes it, right
 * rewrites it, the way rows work everywhere.
 */
function History({
  plant,
  onOpen,
  onEdit,
}: {
  plant: Plant
  onOpen: (event: PlantEvent) => void
  onEdit: (event: PlantEvent) => void
}) {
  const state = useStore()
  const [whole, setWhole] = useState(false)
  const all = historyFor(state, plant.code)

  if (all.length === 0) {
    return (
      <section>
        <PartTitle>History</PartTitle>
        <p className="mt-1 text-ink-muted text-pretty">
          Nothing yet. Every watering, leaf, bloom, repot and photograph will be here.
        </p>
      </section>
    )
  }

  const shown: [string, PlantEvent[]][] = []
  let left = RECENT
  for (const month of eventsByMonth(all)) {
    if (!whole && left <= 0) break
    shown.push(month)
    // A month of nothing but water still takes up a line.
    left -= Math.max(1, month[1].filter((event) => event.type !== 'water').length)
  }
  // Nothing held back, nothing to ask for.
  const listed = shown.flatMap(([, events]) => events).filter((event) => event.type !== 'water')
  const more = whole || listed.length < all.length

  return (
    <section>
      <PartTitle>History</PartTitle>
      <div className="mt-1 flex flex-col gap-3">
        {shown.map(([key, events]) => {
          const waterings = events.filter((event) => event.type === 'water').length
          const listed = whole ? events : events.filter((event) => event.type !== 'water')
          return (
            <div key={key}>
              <div className="flex items-baseline justify-between gap-3 pt-1 text-label text-ink-muted">
                <h3>{monthName(events[0]!.date)}</h3>
                {waterings > 0 ? (
                  <span>{`watered ${waterings === 1 ? 'once' : waterings === 2 ? 'twice' : `${waterings} times`}`}</span>
                ) : null}
              </div>
              {listed.map((event) => (
                <EntryRow key={event.id} event={event} onOpen={onOpen} onEdit={onEdit} />
              ))}
            </div>
          )
        })}
      </div>
      {more ? (
        <TextLink className="mt-2" onClick={() => setWhole(!whole)}>
          {whole ? 'Show less' : all.length === 1 ? 'Show the entry' : `All ${all.length} entries`}
        </TextLink>
      ) : null}
    </section>
  )
}

/** `December`, and `December 2025` once that is another year. */
function monthName(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleDateString('en-GB', {
    month: 'long',
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  })
}

/** A note or a repot can be rewritten; a watering is a moment, and there is
 *  nothing in it to correct except the day. */
const isEditable = (event: PlantEvent) => event.type === 'note' || event.type === 'repot'

/** What a line in the history says: the note itself, the pot it went into. */
function entryTitle(event: PlantEvent, state: State): string {
  if (event.type === 'note' && event.text) return event.text
  if (event.type === 'repot' && event.toSize) {
    return event.fromSize ? `Repotted, ${event.fromSize} to ${event.toSize} cm` : `Repotted, ${event.toSize} cm`
  }
  if (event.type === 'note') return detailOf(event, state) || describeEvent(event)
  return describeEvent(event)
}

function EntryRow({
  event,
  onOpen,
  onEdit,
}: {
  event: PlantEvent
  onOpen: (event: PlantEvent) => void
  onEdit: (event: PlantEvent) => void
}) {
  const state = useStore()
  const what = describeEvent(event).toLowerCase()
  const day = formatDayMonth(event.date)
  const start: SwipeAction | undefined = isEditable(event)
    ? { label: 'Edit', ariaLabel: `Change ${what} of ${day}`, icon: 'edit', onPress: () => onEdit(event) }
    : undefined
  const end: SwipeAction = {
    label: 'Delete',
    ariaLabel: `Delete ${what} of ${day}`,
    icon: 'trash',
    onPress: () => void removeEvent(event.id),
  }

  return (
    <SwipeRow start={start} end={end} surface="paper">
      <button
        type="button"
        onClick={() => onOpen(event)}
        className="flex min-h-touch w-full items-center gap-2 text-left active:opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf [&:hover_.dots]:border-ink-muted"
      >
        <span className="line-clamp-2 min-w-0 font-semibold">{entryTitle(event, state)}</span>
        <span className="dots self-center" />
        {event.photo ? <EntryPhoto event={event} /> : null}
        <span className="w-13 shrink-0 text-right whitespace-nowrap text-ink-muted">{day}</span>
      </button>
    </SwipeRow>
  )
}

function EntryPhoto({ event }: { event: PlantEvent }) {
  const url = usePhoto(event.id)
  return (
    <span className="framed-small">
      {url ? <img src={url} alt="" className="size-full object-cover" /> : <span className="block size-full bg-sunk" />}
    </span>
  )
}

/** One entry, opened: its photograph, what it says, and what can be put right
 *  about it. */
function EntrySheet({
  event,
  onClose,
  onEdit,
}: {
  event: PlantEvent
  onClose: () => void
  onEdit: (event: PlantEvent) => void
}) {
  const state = useStore()
  const url = usePhoto(event.photo ? event.id : null)
  const [picking, setPicking] = useState(false)
  const [date, setDate] = useState(event.date)
  const detail = detailOf(event, state)

  const move = (to: string) => {
    setDate(to)
    void updateEvent(event.id, { date: to })
  }

  if (picking) {
    return (
      <Sheet open onClose={onClose} title="When?" onBack={() => setPicking(false)}>
        <DatePicker value={date} onChange={move} onDone={() => setPicking(false)} />
      </Sheet>
    )
  }

  return (
    <Sheet open onClose={onClose} title={describeEvent(event)}>
      {url ? (
        <a href={routes.photos(event.plantCode, event.id)} className="framed mb-3 block">
          <img src={url} alt={`Photographed ${formatDate(date)}`} className="max-h-72 w-full object-cover" />
        </a>
      ) : null}
      {detail ? <p className="mb-2 text-pretty whitespace-pre-line">{detail}</p> : null}
      <Fact name="When" strong onPress={() => setPicking(true)} label={`When: ${formatDate(date)}`}>
        {formatDate(date)}
      </Fact>
      <div className="mt-2 flex flex-wrap gap-x-8">
        {isEditable(event) ? (
          <TextLink strong onClick={() => onEdit(event)}>
            {event.type === 'note' ? 'Edit note' : 'Edit repot'}
          </TextLink>
        ) : null}
        <TextLink
          onClick={() => {
            void removeEvent(event.id)
            onClose()
          }}
        >
          Remove from the history
        </TextLink>
      </div>
    </Sheet>
  )
}

/** What an entry says beyond what it is. */
export function detailOf(event: PlantEvent, state: State): string {
  switch (event.type) {
    case 'repot': {
      // Only a move between systems is news; staying in soil says nothing.
      const system =
        event.toSystem && event.fromSystem && event.toSystem !== event.fromSystem
          ? `${label(event.fromSystem)} to ${label(event.toSystem).toLowerCase()}`
          : ''
      const size = event.toSize
        ? event.fromSize
          ? `${event.fromSize} to ${event.toSize} cm`
          : `${event.toSize} cm`
        : ''
      const medium = event.mediumId ? vocabName(state, event.mediumId) : ''
      return [system, size, medium, event.reason].filter(Boolean).join(', ')
    }
    case 'note': {
      if (event.fromWishlist === undefined) return event.text
      const waited =
        event.fromWishlist === 0
          ? 'Arrived the day it was wished for'
          : `Arrived after ${plural(event.fromWishlist, 'day')} on the wishlist`
      return [waited, event.text].filter(Boolean).join('. ')
    }
    default:
      return ''
  }
}

// --- family -------------------------------------------------------------------

/**
 * The family, on a shelf of its own: what it came off, the plant, and what
 * came off it, in the order they were taken. The jar at the end is where the
 * next one goes.
 *
 * A cutting's own cuttings are counted under it rather than drawn: its page is
 * one press away and has them on its shelf.
 */
function Family({ plant, onEdit }: { plant: Plant; onEdit: () => void }) {
  const state = useStore()
  const { ancestors } = lineageOf(state, plant.code)
  const children = childrenOf(state, plant.code)
  const siblings = plant.parent
    ? childrenOf(state, plant.parent.code).filter((other) => other.code !== plant.code)
    : []
  const parent = ancestors.at(-1)
  const canPropagate = plant.status !== 'died' && plant.status !== 'given-away'
  const next = nextInLine(plant.name, new Set(state.plants.map((other) => other.name)))

  return (
    <section>
      <PartTitle>Family</PartTitle>
      <div className="family mt-2" style={{ background: wallFor(state, plant.locationId) }}>
        {ancestors.length === 0 ? (
          <Kin name="Add parent" word="none yet" onPress={onEdit}>
            <Thing name="empty" width={30} />
          </Kin>
        ) : (
          ancestors.map((ancestor) => (
            <Kin key={ancestor.code} plant={ancestor} word={kinWord(ancestor)} />
          ))
        )}
        <Kin plant={plant} word="this plant" self />
        {children.map((child) => {
          const below = descendantCodes(state, child.code).size
          return (
            <Kin
              key={child.code}
              plant={child}
              word={below > 0 ? `${kinWord(child)}, ${below} more off it` : kinWord(child)}
            />
          )
        })}
        {canPropagate ? (
          <Kin name="Propagate" word={`becomes ${next}`} href={routes.newFrom(plant.code)}>
            <Thing name="cutting" width={38} />
          </Kin>
        ) : null}
      </div>
      {parent && siblings.length > 0 ? (
        <p className="mt-1 text-ink-muted text-pretty">
          {`Also off ${parent.name}: `}
          {siblings.map((sibling, index) => (
            <span key={sibling.code}>
              {index > 0 ? ', ' : ''}
              <a
                href={routes.plant(sibling.code)}
                className="inline-block py-2 text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
              >
                {sibling.name}
              </a>
            </span>
          ))}
        </p>
      ) : null}
      {parent ? <TextLink onClick={onEdit}>Change parent</TextLink> : null}
    </section>
  )
}

/** `cutting, Oct`, `corm, 2025`; what became of it once it is gone. */
function kinWord(plant: Plant): string {
  if (plant.status === 'died') return 'died'
  if (plant.status === 'given-away') return 'given away'
  const date = new Date(plant.origin.date ?? plant.createdAt)
  const when =
    date.getFullYear() === new Date().getFullYear()
      ? date.toLocaleDateString('en-GB', { month: 'short' })
      : String(date.getFullYear())
  return plant.parent ? `${plant.parent.method}, ${when}` : when
}

/** One place on the family's shelf: a relative, this plant, or something to do. */
function Kin({
  plant,
  name,
  word,
  self = false,
  href,
  onPress,
  children,
}: {
  plant?: Plant
  name?: string
  word: string
  self?: boolean
  href?: string
  onPress?: () => void
  children?: ReactNode
}) {
  const gone = plant?.status === 'died' || plant?.status === 'given-away'
  const inside = (
    <>
      <span className="kin-stage">
        <span className="takes">
          {plant ? <PlantArt plant={plant} width={self ? 66 : 56} shade={gone} /> : children}
        </span>
      </span>
      <span className={cn('kin-wood', !plant && 'px-2 text-label font-semibold')}>
        {plant ? <NamePlate>{plant.name}</NamePlate> : name}
      </span>
      <span className="kin-word">{word}</span>
    </>
  )
  const look = 'kin grasp focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf'
  if (self) return <span className="kin">{inside}</span>
  return onPress ? (
    <button type="button" onClick={onPress} className={look}>
      {inside}
    </button>
  ) : (
    <a href={href ?? (plant ? routes.plant(plant.code) : undefined)} className={look}>
      {inside}
    </a>
  )
}

// --- a code that is not yours -------------------------------------------------

/** A scan that lands nowhere is the one moment this app can feel broken. It
 *  gets a real page with the code on it, not an empty list. */
function UnknownPlant({ code, ready }: { code: string; ready: boolean }) {
  if (!ready) return null

  return (
    <Page className="flex flex-col gap-6">
      <p className="text-sheet font-semibold tracking-[0.04em]">{code}</p>
      <EmptyState
        title="No plant with this code"
        description="Either this sticker belongs to someone else, or you have not added this one yet."
        action={
          <Button variant="wood" onClick={() => navigate(routes.new())}>
            Add a plant
          </Button>
        }
      />
    </Page>
  )
}
