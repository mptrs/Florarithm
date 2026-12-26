/**
 * Today: who needs water, room by room.
 *
 * That is the only question it answers. Each room with water owed is a shelf
 * in the colour of its own wall, the plants that want it standing on it and a
 * can beside them. Press the can and the whole shelf drinks; press one plant
 * and it does. A plant that has had its water steps back into shadow and stays
 * where it was, so what is left stands out by itself and a slip is taken back
 * on the spot it was made.
 *
 * A name opens the short sheet, for a plant you want to look at without losing
 * your place in the round.
 *
 * On a phone a room that is done folds to one line, once no can is left
 * standing: until then nothing moves under your thumb. From `md` it folds a
 * few seconds after its last plant drank, and the next thirsty room opens.
 *
 * What is not due is out of the way: folded under each room, and the rooms
 * with nothing owed folded under the lot. Everything else that is owed today —
 * cachepots, settling in, sachets — is a line under "Other jobs".
 *
 * A phone lists the rooms, and a room with a lot in it opens as a screen of
 * its own. From `md` the rooms stay listed at the left and the one you are in
 * fills the rest.
 */

import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { livePlants } from '~/data/selectors'
import { useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { useSyncStatus } from '~/data/sync'
import {
  nextDay,
  roomsToday,
  roomWord,
  standingWord,
  stillDue,
  type Room,
  type Standing as Stood,
} from '~/data/watering'
import { NEUTRAL_WALL, wallFor } from '~/art/paint'
import { PlantArt } from '~/art/PlantArt'
import { cn } from '~/lib/cn'
import { daysSince } from '~/lib/date'
import { plural } from '~/lib/format'
import { useWide } from '~/lib/media'
import { useHeld } from '~/lib/remembered'
import { canGoBack, navigate, NO_ROOM, redirect, routes } from '~/lib/router'
import { useToday } from '~/lib/today'
import { useTodayAfter } from '~/lib/todayAfter'
import { Banner } from '~/ui/Banner'
import { Button } from '~/ui/Button'
import { OtherJobs } from '~/ui/Chores'
import { Icon } from '~/ui/Icon'
import { PeekSheet } from '~/ui/PeekSheet'
import { EmptyState, Page, PartTitle, ScreenTitle } from '~/ui/primitives'
import {
  BackSign,
  DrinkingPlant,
  Fact,
  NamePlate,
  Shelves,
  Stand,
  TextLink,
  Thing,
} from '~/ui/shelf'
import { SyncStatusPill } from '~/ui/SyncStatusPill'
import { useWatering, type Watering } from '~/ui/watering'

/** After this long without an export, the reminder appears and stays. */
const BACKUP_REMINDER_DAYS = 14

/** What a room's shelf holds on a phone before it says how many more. */
const ON_A_PHONE_SHELF = 4

const roomKey = (room: Room) => room.id ?? NO_ROOM

type Acts = { watering: Watering; onPeek: (plant: Plant) => void }

export function TodayScreen({ room: wanted }: { room: string | null }) {
  const state = useStore()
  // Everything below counts days from now; this redraws it when now is a new day.
  useToday()
  const wide = useWide()
  const [fallback] = useTodayAfter()
  const watering = useWatering()
  const [peeked, setPeeked] = useState<string | null>(null)
  const peek = peeked === null ? undefined : state.plants.find((plant) => plant.code === peeked)
  const acts: Acts = { watering, onPeek: (plant) => setPeeked(plant.code) }

  const rooms = roomsToday(state, fallback)
  const found = rooms.find((room) => roomKey(room) === wanted)

  const screen =
    rooms.length === 0 ? (
      <Page className="flex flex-col gap-6">
        <ScreenTitle>Today</ScreenTitle>
        <Notices />
        <EmptyState
          title="Nothing here yet"
          description="Add your first plant and it will stand here on the day it needs water."
          action={
            <Button variant="wood" onClick={() => navigate(routes.new())}>
              Add a plant
            </Button>
          }
        />
      </Page>
    ) : wide ? (
      <WideToday rooms={rooms} open={found} {...acts} />
    ) : found ? (
      <RoomScreen key={roomKey(found)} room={found} {...acts} />
    ) : (
      <PhoneToday rooms={rooms} {...acts} />
    )

  return (
    <>
      {screen}
      {peek ? <PeekSheet plant={peek} watering={watering} onClose={() => setPeeked(null)} /> : null}
    </>
  )
}

/** The one line that says how the day stands. */
function headline(rooms: readonly Room[]): string {
  const left = rooms.reduce((sum, room) => sum + stillDue(room).length, 0)
  if (left > 0) return left === 1 ? '1 plant needs water' : `${left} plants need water`
  return rooms.some((room) => room.due.length > 0) ? 'All watered' : 'Nobody needs water'
}

// --- a phone -----------------------------------------------------------------

function PhoneToday({ rooms, ...acts }: { rooms: readonly Room[] } & Acts) {
  const folded = useFolded(rooms)
  const done = rooms.filter((room) => folded.has(roomKey(room)))
  const owed = rooms.filter((room) => room.due.length > 0 && !folded.has(roomKey(room)))
  const quiet = rooms.filter((room) => room.due.length === 0)
  // Rooms with one plant pair up, two to a row. An odd one out takes the
  // whole width, so no shelf ever stands beside a gap.
  const single = owed.filter((room) => room.due.length === 1)
  const alone = single.length % 2 === 1 ? single.at(-1) : undefined

  return (
    <Page className="flex flex-col gap-6">
      <h1 className="font-display text-display text-balance">
        {headline(rooms)}
      </h1>
      <Notices />

      {owed.length > 0 ? (
        <div className="grid grid-flow-dense grid-cols-2 gap-x-4 gap-y-6">
          {owed.map((room) => (
            <RoomShelf
              key={roomKey(room)}
              room={room}
              wide={room.due.length > 1 || room === alone}
              {...acts}
            />
          ))}
        </div>
      ) : null}

      {done.length > 0 ? (
        <div className="flex flex-col gap-3">
          {done.map((room) => (
            <FoldedRoom key={roomKey(room)} room={room} watering={acts.watering} />
          ))}
        </div>
      ) : null}

      <OtherJobs />
      <QuietRooms rooms={quiet} />
    </Page>
  )
}

const isDone = (room: Room) => room.due.length > 0 && stillDue(room).length === 0

/** Long enough for the last plant to have drunk and stepped back. */
const FOLD_AFTER_MS = 4800

/**
 * The rooms that have had their water and are down to one line.
 *
 * Never while a can is still standing somewhere: a shelf that shrinks moves the
 * next one under the thumb on its way to it, and waters the wrong room. So it
 * waits for the last of them, or for the next time Today is opened.
 */
function useFolded(rooms: readonly Room[]): ReadonlySet<string> {
  const done = rooms.filter(isDone).map(roomKey)
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set(done))
  const all = done.length > 0 && rooms.every((room) => room.due.length === 0 || isDone(room))
  const key = JSON.stringify(done)

  useEffect(() => {
    const now = JSON.parse(key) as string[]
    // Water taken back opens the shelf, and it stays open.
    setFolded((was) => new Set(now.filter((each) => was.has(each))))
    if (!all) return
    const timer = setTimeout(() => setFolded(new Set(now)), FOLD_AFTER_MS)
    return () => clearTimeout(timer)
  }, [key, all])

  // Read against the rooms as they are now, not as the effect left them.
  return new Set(done.filter((each) => folded.has(each)))
}

/** A room that is done for today: what stood there, and the way back. */
function FoldedRoom({ room, watering }: { room: Room; watering: Watering }) {
  return (
    <section className="flex items-center gap-3 animate-veil-in motion-reduce:animate-none">
      <a href={routes.room(room.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-sm active:opacity-60">
        <RoomThumb room={room} />
        <span className="min-w-0">
          <h2 className="truncate font-display text-room">{room.name}</h2>
          <RoomCaption room={room} />
        </span>
      </a>
      <UndoRoom room={room} watering={watering} />
    </section>
  )
}

/**
 * How a plant stands, under its plate. One size for all of them, so a shelf
 * reads as one row; weight says it is due, and the brown of dry earth that it
 * is late. A plant that needs nothing is quiet.
 */
function Standing({ each }: { each: Stood }) {
  const waiting = each.due && !each.watered
  return (
    <span
      className={cn(
        'mt-2 block text-body leading-5',
        waiting ? 'font-semibold' : 'text-ink-muted',
        waiting && each.late > 0 && 'text-late',
      )}
    >
      {standingWord(each)}
    </span>
  )
}

/** How a room stands, under its name. What is late in it has the same brown. */
function RoomCaption({ room }: { room: Room }) {
  const [, before, late] = /^(.*?)((?:up to )?\d+ days? late)$/.exec(roomWord(room)) ?? []
  return (
    <span className="block text-label text-ink-muted">
      {late ? (
        <>
          {before}
          <span className="font-semibold text-late">{late}</span>
        </>
      ) : (
        roomWord(room)
      )}
    </span>
  )
}

/** A room at the size of a stamp: its wall, and the first few standing in it. */
function RoomThumb({ room, className }: { room: Room; className?: string }) {
  const wall = wallFor(useStore(), room.id)
  return (
    <span className={cn('thumb', className)} style={{ '--wall': wall } as CSSProperties}>
      <span>
        {room.due.slice(0, 3).map((each) => (
          <PlantArt
            key={each.plant.code}
            plant={each.plant}
            width={room.due.length === 1 ? 40 : room.due.length === 2 ? 32 : 25}
            thirsty={!each.watered}
            shade={each.watered}
          />
        ))}
      </span>
    </span>
  )
}

/** One room on a phone's Today: its name, how it stands, and its shelf. */
function RoomShelf({ room, wide, watering, onPeek }: { room: Room; wide: boolean } & Acts) {
  const state = useStore()
  const left = stillDue(room)
  const done = left.length === 0
  const crowded = room.due.length > ON_A_PHONE_SHELF
  const shown = crowded ? room.due.slice(0, 3) : room.due
  const more = room.due.slice(shown.length)
  const href = routes.room(room.id)
  const wall = wallFor(state, room.id)
  const width = crowded ? 60 : room.due.length === 4 ? 66 : 82

  return (
    <section className={cn('min-w-0', wide && 'col-span-2')}>
      <div className="flex items-end justify-between gap-2">
        <a href={href} className="block min-h-touch min-w-0 rounded-sm active:opacity-60">
          <h2 className="flex items-center gap-1 font-display text-room">
            <span className="truncate">{room.name}</span>
            <Icon name="chevronRight" size={17} className="text-ink-muted" />
          </h2>
          <RoomCaption room={room} />
        </a>
        {done ? <UndoRoom room={room} watering={watering} /> : null}
      </div>

      <div
        className="mt-2 overflow-hidden rounded-t-md transition-colors delay-1000 duration-1000"
        style={{ background: done ? `color-mix(in srgb, ${wall} 45%, var(--color-paper))` : wall }}
      >
        <div className="scene-row">
          {shown.map((each) => (
            <div key={each.plant.code} className="scene-cell">
              <PlantOnShelf each={each} width={width} watering={watering} className="h-28" />
              <button
                type="button"
                aria-label={`About ${each.plant.name}`}
                onClick={() => onPeek(each.plant)}
                className="plate-row h-touch"
              >
                <NamePlate>{each.plant.name}</NamePlate>
              </button>
            </div>
          ))}
          {crowded ? (
            <a href={href} className="scene-cell" aria-label={`${more.length} more in ${room.name}`}>
              <span className="flex h-28 items-end justify-center -space-x-2">
                {more.slice(0, 2).map((each) => (
                  <PlantArt
                    key={each.plant.code}
                    plant={each.plant}
                    width={30}
                    thirsty={!each.watered}
                    shade={each.watered}
                  />
                ))}
              </span>
              <span className="flex h-8 items-center justify-center gap-px text-label font-semibold whitespace-nowrap">
                {more.length} more
                <Icon name="chevronRight" size={14} />
              </span>
            </a>
          ) : null}
          <Can room={room} watering={watering} width={58} className="h-28 w-15 shrink-0" />
        </div>
      </div>
    </section>
  )
}

/** The can on a shelf: water for everyone on it who is still waiting. */
function Can({
  room,
  watering,
  width,
  className,
}: {
  room: Room
  watering: Watering
  width: number
  className?: string
}) {
  const left = stillDue(room)
  const what =
    left.length === 1 ? left[0]!.plant.name : `all ${left.length} in ${room.name}`
  return (
    <button
      type="button"
      aria-label={left.length > 0 ? `Water ${what}` : `${room.name} is watered`}
      disabled={left.length === 0}
      onClick={() => watering.water(left.map((each) => each.plant.code))}
      className={cn(
        'grasp flex items-end justify-center rounded-sm transition-opacity duration-300',
        'focus-visible:outline-2 focus-visible:outline-leaf disabled:pointer-events-none disabled:opacity-0 disabled:delay-700',
        className,
      )}
    >
      <Thing name="can" width={width} />
    </button>
  )
}

/** A plant where it stands: a press waters it, a second one takes it back. */
function PlantOnShelf({
  each,
  width,
  watering,
  className,
}: {
  each: Stood
  width: number
  watering: Watering
  className?: string
}) {
  const { plant } = each
  return (
    <button
      type="button"
      aria-label={`Water ${plant.name}`}
      aria-pressed={each.watered}
      onClick={() => watering.toggle(plant)}
      className={cn(
        'grasp flex w-full items-end justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-leaf',
        className,
      )}
    >
      <span className="takes">
        <DrinkingPlant plant={plant} width={width} {...watering.drinking(plant, each.due)} />
      </span>
    </button>
  )
}

function UndoRoom({ room, watering }: { room: Room; watering: Watering }) {
  return (
    <TextLink
      aria-label={`Undo the water in ${room.name}`}
      onClick={() => watering.takeBack(room.due.map((each) => each.plant.code))}
    >
      Undo
    </TextLink>
  )
}

/** The rooms nothing is owed in, in one line until you ask. */
function QuietRooms({ rooms }: { rooms: readonly Room[] }) {
  const [open, setOpen] = useHeld('today-quiet-rooms', false)
  if (rooms.length === 0) return null
  const next = Math.min(...rooms.map((room) => room.rest[0]?.until ?? Infinity))

  return (
    <div>
      <Fold open={open} onToggle={() => setOpen(!open)}>
        {`${plural(rooms.length, 'other room')}, next due ${nextDay(next)}`}
      </Fold>
      {open
        ? rooms.map((room) => (
            <Fact key={roomKey(room)} name={room.name} href={routes.room(room.id)} chevron>
              {nextDay(room.rest[0]?.until ?? 0)}
            </Fact>
          ))
        : null}
    </div>
  )
}

/** What can wait: the quietest line on the screen, no wider than its words. */
function Fold({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex min-h-touch items-center gap-1 rounded-sm text-left text-micro text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-leaf"
    >
      {children}
      <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
    </button>
  )
}

// --- one room ----------------------------------------------------------------

/** A room with the phone to itself. */
function RoomScreen({ room, ...acts }: { room: Room } & Acts) {
  const state = useStore()
  return (
    <div className="flex flex-1 flex-col" style={{ background: wallFor(state, room.id) }}>
      <div className="px-3 pt-3">
        <BackSign to={{ name: 'Today', href: routes.today() }} />
      </div>
      <RoomBody room={room} cell={112} rise={122} width={100} {...acts} />
    </div>
  )
}

/**
 * Everyone in the room: who wants water first, the rest folded under them, and
 * once there are more than fit in one look, a plank at the foot that waters
 * the lot.
 */
function RoomBody({
  room,
  cell,
  rise,
  width,
  beside = false,
  watering,
  onPeek,
}: {
  room: Room
  cell: number
  rise: number
  width: number
  /** Next to the list of rooms, where the day's headline is the title. */
  beside?: boolean
} & Acts) {
  const left = stillDue(room)
  const [open, setOpen] = useState(false)
  // Nothing owed, nothing to fold the rest under. Read as the room is now: the
  // last plant found still moist leaves while you are standing in it.
  const restShown = open || room.due.length === 0
  const many = room.due.length > 1

  const shelf = (members: readonly Stood[], more?: ReactNode) => (
    <Shelves cell={cell} rise={rise} className="gap-y-4">
      {members.map((each) => (
        <Stand key={each.plant.code}>
          <PlantOnShelf each={each} width={width} watering={watering} className="stage" />
          <button
            type="button"
            aria-label={`About ${each.plant.name}`}
            onClick={() => onPeek(each.plant)}
            className="block w-full rounded-sm pb-1 focus-visible:outline-2 focus-visible:outline-leaf"
          >
            <span className="plate-row">
              <NamePlate>{each.plant.name}</NamePlate>
            </span>
            <Standing each={each} />
          </button>
        </Stand>
      ))}
      {more}
    </Shelves>
  )

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-end justify-between gap-4 px-4 pt-4 md:px-8 md:pt-6">
        <div className="min-w-0">
          {beside ? (
            <h2 className="font-display text-sheet break-words">{room.name}</h2>
          ) : (
            <ScreenTitle>{room.name}</ScreenTitle>
          )}
          {/* While plants wait, each says so under its own pot and the plank
              counts them. The line keeps its height, so nothing moves when the
              last one has drunk. */}
          <p className="mt-1 min-h-6 text-body text-ink-muted">{left.length === 0 ? roomWord(room) : null}</p>
        </div>
        {room.due.length > 0 && left.length === 0 ? <UndoRoom room={room} watering={watering} /> : null}
      </div>

      <div className={cn('mt-3 flex flex-1 flex-col gap-4', many && left.length > 0 ? 'pb-16' : 'pb-6')}>
        {room.due.length > 0
          ? shelf(
              room.due,
              // One plant has the can standing next to it; more have the plank.
              many ? null : (
                <Stand>
                  <Can room={room} watering={watering} width={width * 0.62} className="stage" />
                </Stand>
              ),
            )
          : null}

        {room.rest.length > 0 && room.due.length > 0 ? (
          <div className="px-4 md:px-8">
            <Fold open={open} onToggle={() => setOpen(!open)}>
              {`${plural(room.rest.length, 'other')}, next due ${nextDay(room.rest[0]!.until)}`}
            </Fold>
          </div>
        ) : null}
        {restShown && room.rest.length > 0 ? shelf(room.rest) : null}
      </div>

      {many && left.length > 0 ? (
        <div className="sticky bottom-[calc(var(--spacing-bar)+env(safe-area-inset-bottom,0px))] z-10 md:bottom-0">
          <button
            type="button"
            onClick={() => watering.water(left.map((each) => each.plant.code))}
            className="grasp warmwood group relative block w-full focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink"
          >
            <span className="pointer-events-none absolute inset-x-0 bottom-full flex justify-center">
              <span className="takes">
                <Thing name="can" width={62} />
              </span>
            </span>
            <span className="plank">{`Water ${left.length}`}</span>
          </button>
        </div>
      ) : null}
    </div>
  )
}

// --- from md: the rooms beside the room --------------------------------------

/** How long a room that is done stays open, counted from the last thing you did. */
const CLOSE_AFTER_MS = 5000

/** Anything that says somebody is still busy here. */
const BUSY = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const

/**
 * The rooms beside the list that are done and closed.
 *
 * Closing moves the rows under it and changes the room at the right, so it
 * waits until the mouse has been still for a while and no sheet is open. Then
 * the round goes on by itself: the room you were in makes way for the next one
 * that wants water. One you open again afterwards stays open.
 */
function useClosed(rooms: readonly Room[], open: Room | undefined): ReadonlySet<string> {
  const done = rooms.filter(isDone).map(roomKey)
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(done))
  const openKey = open ? roomKey(open) : null
  const thirsty = rooms.find((room) => stillDue(room).length > 0)
  const next = thirsty ? routes.room(thirsty.id) : routes.today()
  const key = JSON.stringify(done)

  // The address still names the room you were in when the page was reloaded.
  // Coming back to it from a plant is a choice, and that one is kept.
  useEffect(() => {
    if (!canGoBack() && openKey !== null && done.includes(openKey)) redirect(next)
    // Only as the page loads.
  }, [])

  useEffect(() => {
    const now = JSON.parse(key) as string[]
    // Water taken back opens the room again.
    if ([...closed].some((each) => !now.includes(each))) {
      setClosed(new Set(now.filter((each) => closed.has(each))))
      return
    }
    if (now.every((each) => closed.has(each))) return

    let timer: ReturnType<typeof setTimeout>
    const wait = () => {
      clearTimeout(timer)
      timer = setTimeout(close, CLOSE_AFTER_MS)
    }
    const close = () => {
      if (document.querySelector('[role="dialog"], dialog[open]')) return wait()
      setClosed(new Set(now))
      if (openKey !== null && now.includes(openKey) && !closed.has(openKey)) redirect(next)
    }
    wait()
    for (const each of BUSY) window.addEventListener(each, wait, { passive: true })
    return () => {
      clearTimeout(timer)
      for (const each of BUSY) window.removeEventListener(each, wait)
    }
  }, [key, closed, openKey, next])

  // Read against the rooms as they are now, not as the effect left them.
  return new Set(done.filter((each) => closed.has(each)))
}

function WideToday({ rooms, open, ...acts }: { rooms: readonly Room[]; open: Room | undefined } & Acts) {
  const state = useStore()
  const closed = useClosed(rooms, open)
  const owed = rooms.filter((room) => room.due.length > 0 && !closed.has(roomKey(room)))
  const done = rooms.filter((room) => closed.has(roomKey(room)))
  const quiet = rooms.filter((room) => room.due.length === 0)
  const room = open ?? owed[0]

  return (
    <div className="flex flex-1 items-stretch">
      <div className="sticky top-0 h-dvh w-66 shrink-0 overflow-y-auto pt-6 pb-8 lg:w-92 xl:w-103">
        <h1 className="px-4 font-display text-sheet text-balance lg:px-6 lg:text-display">
          {headline(rooms)}
        </h1>
        <div className="mt-4 px-4 lg:px-6">
          <Notices />
        </div>
        <ul className="mt-3 flex flex-col px-2 lg:px-4">
          {owed.map((each) => (
            <RoomRow key={roomKey(each)} room={each} selected={each === room} watering={acts.watering} />
          ))}
          {done.map((each) => (
            <ClosedRow key={roomKey(each)} room={each} selected={each === room} watering={acts.watering} />
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-4 px-4 lg:px-6">
          <OtherJobs />
          <QuietList rooms={quiet} selected={room} />
        </div>
      </div>

      <div
        className="flex min-w-0 flex-1 flex-col"
        style={{ background: room ? wallFor(state, room.id) : NEUTRAL_WALL }}
      >
        {room ? (
          <RoomBody key={roomKey(room)} room={room} cell={126} rise={176} width={118} beside {...acts} />
        ) : (
          <Resting rooms={rooms} />
        )}
      </div>
    </div>
  )
}

/** Looking into another room is not a step to go back through. */
const lookInto = (room: Room) => (event: MouseEvent) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return
  event.preventDefault()
  redirect(routes.room(room.id))
}

/** A room that is done, in one line under the ones that are not. */
function ClosedRow({ room, selected, watering }: { room: Room; selected: boolean; watering: Watering }) {
  const wall = wallFor(useStore(), room.id)
  return (
    <li
      className="flex min-h-touch items-center gap-2 rounded-md pr-2 animate-veil-in motion-reduce:animate-none"
      style={{ background: selected ? wall : undefined }}
    >
      <a
        href={routes.room(room.id)}
        aria-current={selected ? 'true' : undefined}
        onClick={lookInto(room)}
        className={cn(
          'flex min-h-touch min-w-0 flex-1 items-center gap-2 rounded-md px-2 focus-visible:outline-2 focus-visible:outline-leaf',
          !selected && 'hover:bg-sunk',
        )}
      >
        <span className="truncate text-body">{room.name}</span>
        <span className="shrink-0 text-label text-ink-muted">{roomWord(room)}</span>
      </a>
      {/* The open room has its own at the right. */}
      {selected ? null : <UndoRoom room={room} watering={watering} />}
    </li>
  )
}

function RoomRow({ room, selected, watering }: { room: Room; selected: boolean; watering: Watering }) {
  const state = useStore()
  const wall = wallFor(state, room.id)
  const left = stillDue(room)
  return (
    <li
      className="flex items-center gap-1 rounded-md pr-1"
      style={{ background: selected ? wall : undefined }}
    >
      <a
        href={routes.room(room.id)}
        aria-current={selected ? 'true' : undefined}
        onClick={lookInto(room)}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 focus-visible:outline-2 focus-visible:outline-leaf',
          !selected && 'hover:bg-sunk',
        )}
      >
        <RoomThumb room={room} className="hidden lg:block" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-room">{room.name}</span>
          <RoomCaption room={room} />
        </span>
      </a>
      {left.length > 0 && !selected ? (
        <Can room={room} watering={watering} width={38} className="size-touch items-center" />
      ) : null}
    </li>
  )
}

function QuietList({ rooms, selected }: { rooms: readonly Room[]; selected: Room | undefined }) {
  const [open, setOpen] = useHeld('today-quiet-rooms', false)
  if (rooms.length === 0) return null
  // A quiet room you are standing in keeps the list open, or the panel beside
  // it would show a room the list does not name.
  const shown = open || (selected !== undefined && rooms.includes(selected))
  const next = Math.min(...rooms.map((room) => room.rest[0]?.until ?? Infinity))
  return (
    <div>
      <Fold open={shown} onToggle={() => setOpen(!shown)}>
        {`${plural(rooms.length, 'other room')}, next due ${nextDay(next)}`}
      </Fold>
      {shown
        ? rooms.map((room) => (
            <Fact
              key={roomKey(room)}
              name={<span className={cn(room === selected && 'font-semibold')}>{room.name}</span>}
              href={routes.room(room.id)}
              chevron
            >
              {nextDay(room.rest[0]?.until ?? 0)}
            </Fact>
          ))
        : null}
    </div>
  )
}

/** A day nobody is owed anything: who is up next, standing in the light. */
function Resting({ rooms }: { rooms: readonly Room[] }) {
  const next = rooms
    .flatMap((room) => room.rest)
    .sort((a, b) => a.until - b.until)
    .slice(0, 12)
  return (
    <div className="flex flex-1 flex-col gap-3 pt-6">
      <PartTitle className="px-8">Next in line</PartTitle>
      <Shelves cell={126} rise={176} className="gap-y-4">
        {next.map((each) => (
          <Stand key={each.plant.code}>
            <a href={routes.plant(each.plant.code)} className="grasp block">
              <span className="stage">
                <PlantArt plant={each.plant} width={118} className="takes" />
              </span>
              <span className="plate-row">
                <NamePlate>{each.plant.name}</NamePlate>
              </span>
              <Standing each={each} />
            </a>
          </Stand>
        ))}
      </Shelves>
    </div>
  )
}

// --- what the app itself has to say -------------------------------------------

/** The two things that are about the record and not the plants: a sync that
 *  has stopped, and a collection that lives on one device. Nothing when all is
 *  well. */
function Notices() {
  const state = useStore()
  const sync = useSyncStatus()
  const stuck = sync.kind === 'error' || sync.kind === 'offline-pending'
  const backup = sync.kind === 'unconfigured' && livePlants(state).length > 0
  const days = state.lastBackupAt === null ? null : daysSince(state.lastBackupAt)

  if (stuck) return <SyncStatusPill status={sync} className="md:hidden" />
  if (!backup || (days !== null && days < BACKUP_REMINDER_DAYS)) return null
  return (
    <Banner
      tone="warning"
      action={
        <Button variant="danger" onClick={() => navigate(routes.settings('backup'))}>
          Back up
        </Button>
      }
    >
      {days === null
        ? 'Your collection has never been backed up. It lives only on this device.'
        : `No backup for ${plural(days, 'day')}. Your collection lives only on this device.`}
    </Banner>
  )
}
