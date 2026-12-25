/**
 * Wishlist — a rack of seed packets.
 *
 * Every plant you want and do not have yet hangs here as a packet, in full
 * colour, in the order you want them. Number 1 is the big one, with the reason
 * beside it. Pressing a packet takes it off the rack: why you want it, what it
 * would stand beside, and the plank for the day it comes home.
 *
 * The number on the shelf under a packet is its handle: drag it, or give it
 * focus and use the arrow keys. The places stay where they are and the packets
 * move along them, which is also what keeps a finger on the same element for
 * the whole of a drag.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import wishDrawing from '~/assets/art/n-wish0.svg'
import { NEUTRAL_WALL } from '~/art/paint'
import { PlantArt } from '~/art/PlantArt'
import { findPlant, ownedPlants, wishlist } from '~/data/selectors'
import { moveWish, putBackWish, takeOffWishlist, useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { cn } from '~/lib/cn'
import { formatDayLongMonth } from '~/lib/date'
import { formatSpecies } from '~/lib/format'
import { navigate, routes } from '~/lib/router'
import { IconButton } from '~/ui/Button'
import { Icon } from '~/ui/Icon'
import { Packet } from '~/ui/packet'
import { ScreenTitle } from '~/ui/primitives'
import { Sheet } from '~/ui/Sheet'
import { NamePlate, Plank, TextLink } from '~/ui/shelf'
import { showToast } from '~/ui/toast'
import { EditWishSheet, HaveSheet, SceneWall } from './PlantSheets'

const nameOf = (plant: Plant) => formatSpecies(plant) || plant.name

/** A packet off the rack, and what is being done with it. */
export type OpenWish = { code: string; as: 'packet' | 'edit' | 'have' }

export function WishlistScreen({
  opened = null,
  onLeave,
  onArrived,
}: {
  /** From a link to one wish: its packet is already in your hand. */
  opened?: OpenWish | null
  /** Closing a packet that a link opened. */
  onLeave?: () => void
  /** A wish came home: to its page. */
  onArrived: (code: string) => void
}) {
  const state = useStore()
  const wishes = wishlist(state)
  const [open, setOpen] = useState<OpenWish | null>(opened)
  const plant = open ? findPlant(state, open.code) : undefined

  const close = () => {
    setOpen(null)
    if (opened) onLeave?.()
  }

  return (
    <>
      {wishes.length === 0 ? (
        <EmptyRack />
      ) : (
        <Rack wishes={wishes} onOpen={(code) => setOpen({ code, as: 'packet' })} />
      )}

      {open && plant && !plant.deleted ? (
        open.as === 'edit' ? (
          <EditWishSheet plant={plant} onClose={close} onBack={() => setOpen({ ...open, as: 'packet' })} />
        ) : open.as === 'have' ? (
          <HaveSheet plant={plant} onClose={close} onDone={onArrived} />
        ) : (
          <PacketSheet
            plant={plant}
            wishes={wishes}
            onClose={close}
            onEdit={() => setOpen({ ...open, as: 'edit' })}
            onHave={() => setOpen({ ...open, as: 'have' })}
          />
        )
      ) : null}
    </>
  )
}

function EmptyRack() {
  return (
    <div className="flex flex-1 flex-col bg-wall">
      <ScreenTitle className="px-4 pt-6 md:px-8 md:pt-8 xl:px-12">Wishlist</ScreenTitle>
      <div className="mt-12 flex justify-center">
        <span className="packet-outline rack-hollow">
          <img src={wishDrawing} alt="" width={56} />
        </span>
      </div>
      <div className="wood" />
      <div className="flex flex-1 flex-col items-center px-6 pt-6 pb-8 text-center">
        <h2 className="font-display text-[1.625rem] leading-8 font-semibold text-balance">
          Which plant would you love to have?
        </h2>
        <p className="mt-2 max-w-md text-ink-muted text-pretty">
          Put it in the rack. The day it comes home, it moves to a shelf.
        </p>
      </div>
      <Plank onClick={() => navigate(routes.newWish())}>Add your first wish</Plank>
    </div>
  )
}

// --- the rack -----------------------------------------------------------------

/** The packet being carried: which one, where the pointer is, and the place it
 *  would be put down. */
type Carry = { code: string; from: number; to: number; x: number; y: number }

/** Below this a press on a number is only a press. */
const DRAG_SLOP = 6
/** This close to an edge of the window the page comes along. */
const EDGE = 96

const put = (codes: readonly string[], code: string, to: number) => {
  const rest = codes.filter((each) => each !== code)
  rest.splice(to, 0, code)
  return rest
}

function Rack({ wishes, onOpen }: { wishes: readonly Plant[]; onOpen: (code: string) => void }) {
  const slots = useRef<(HTMLElement | null)[]>([])
  const grips = useRef<(HTMLButtonElement | null)[]>([])
  const press = useRef<{ id: number; x: number; y: number } | null>(null)
  const [carry, setCarry] = useState<Carry | null>(null)
  // The order just made, held until the store has it: the write is a database
  // round trip, and without this the packet would jump back for a frame.
  const [held, setHeld] = useState<readonly string[] | null>(null)

  const codes = wishes.map((plant) => plant.code)
  const order = codes.join(' ')
  useEffect(() => setHeld(null), [order])

  const byCode = new Map(wishes.map((plant) => [plant.code, plant]))
  const standing =
    held && held.length === codes.length && held.every((code) => byCode.has(code)) ? held : codes
  const shown = carry ? put(standing, carry.code, carry.to) : standing

  /** The place nearest to a point on screen. */
  const placeAt = (x: number, y: number) => {
    let nearest = 0
    let least = Infinity
    slots.current.slice(0, codes.length).forEach((slot, index) => {
      const box = slot?.getBoundingClientRect()
      if (!box) return
      const dx = Math.max(box.left - x, 0, x - box.right)
      const dy = Math.max(box.top - y, 0, y - box.bottom)
      const far = Math.hypot(dx, dy)
      if (far < least) {
        least = far
        nearest = index
      }
    })
    return nearest
  }

  const place = (code: string, to: number) => {
    setHeld(put(standing, code, to))
    void moveWish(code, to)
  }

  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (codes.length < 2 || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  const move = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    const start = press.current
    if (!start || event.pointerId !== start.id) return
    const { clientX: x, clientY: y } = event
    if (!carry && Math.hypot(x - start.x, y - start.y) < DRAG_SLOP) return
    // The picture is above the finger, so that is what is held over a place.
    const to = placeAt(x, y - LIFT)
    setCarry((now) => (now ? { ...now, x, y, to } : { code: standing[index]!, from: index, x, y, to }))
  }

  const up = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (event.pointerId !== press.current?.id) return
    press.current = null
    setCarry(null)
    if (carry && !cancelled && carry.to !== carry.from) place(carry.code, carry.to)
  }

  // The page comes along when the packet is held near an edge, and the place
  // under it with that.
  const carrying = carry !== null
  const at = useRef(carry)
  useEffect(() => {
    at.current = carry
  })
  useEffect(() => {
    if (!carrying) return
    let frame = requestAnimationFrame(function step() {
      frame = requestAnimationFrame(step)
      const now = at.current
      if (!now) return
      const above = EDGE - now.y
      const below = now.y - (window.innerHeight - EDGE)
      const by = above > 0 ? -above / 8 : below > 0 ? below / 8 : 0
      if (by === 0) return
      window.scrollBy({ top: by, behavior: 'instant' })
      const to = placeAt(now.x, now.y - LIFT)
      setCarry((current) => (current && current.to !== to ? { ...current, to } : current))
    })
    const stop = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      press.current = null
      setCarry(null)
    }
    window.addEventListener('keydown', stop)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', stop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carrying])

  const key = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = codes.length - 1
    const to = {
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      Home: 0,
      End: last,
    }[event.key]
    if (to === undefined || carry) return
    event.preventDefault()
    if (to < 0 || to > last || to === index) return
    place(shown[index]!, to)
    // The number you hold goes along with the packet.
    grips.current[to]?.focus()
  }

  const slot = (index: number) => {
    const plant = byCode.get(shown[index]!)!
    const lifted = carry?.code === plant.code
    return (
      <Slot
        key={index}
        plant={plant}
        number={index + 1}
        lifted={lifted}
        moved={carry !== null}
        onOpen={() => onOpen(plant.code)}
        slotRef={(element) => {
          slots.current[index] = element
        }}
        grip={
          <button
            ref={(element) => {
              grips.current[index] = element
            }}
            type="button"
            disabled={codes.length < 2}
            aria-label={`${nameOf(plant)}, number ${index + 1} of ${codes.length}. Arrow keys move it.`}
            onPointerDown={down}
            onPointerMove={(event) => move(event, index)}
            onPointerUp={(event) => up(event)}
            onPointerCancel={(event) => up(event, true)}
            onKeyDown={(event) => key(event, index)}
            className="grip rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
          >
            <NamePlate>{String(index + 1)}</NamePlate>
          </button>
        }
      />
    )
  }

  const first = byCode.get(shown[0]!)!
  const carried = carry ? byCode.get(carry.code) : undefined

  return (
    <div className="rack">
      <div className="rack-first">
        <ScreenTitle className="rack-title">Wishlist</ScreenTitle>
        {slot(0)}
        <div className="rack-why">
          <h2 className="font-display text-title md:text-[1.75rem] md:leading-9">Most wanted</h2>
          {first.wishNote ? <p className="mt-2 text-[1.0625rem] text-pretty">{first.wishNote}</p> : null}
          <p className="mt-1 text-label text-ink-muted">Since {formatDayLongMonth(first.createdAt)}</p>
        </div>
      </div>

      <a href={routes.newWish()} className="rack-add group">
        <span className="rack-plus">
          <Icon name="plus" size={20} />
        </span>
        <span className="font-semibold underline decoration-line-strong decoration-[1.5px] underline-offset-[5px] group-hover:decoration-ink">
          Add a wish
        </span>
      </a>

      <div className="rack-rest">
        {codes.length > 1 ? codes.slice(1).map((_, index) => slot(index + 1)) : <div className="bar col-span-full" />}
      </div>

      {carry && carried
        ? createPortal(
            <Packet
              plant={carried}
              className="packet-carried"
              style={{ transform: `translate(${carry.x}px, ${carry.y}px) translate(-50%, -94%) rotate(-4deg)` }}
            />,
            document.body,
          )
        : null}
    </div>
  )
}

/** How far above the finger the middle of a carried packet is. */
const LIFT = 90

/** A place in the rack: a packet, or the gap it left, and its number. */
function Slot({
  plant,
  number,
  lifted,
  moved,
  onOpen,
  slotRef,
  grip,
}: {
  plant: Plant
  number: number
  /** This one is in the hand, so its place is an outline. */
  lifted: boolean
  /** Something is being carried, so a packet that turns up here made way. */
  moved: boolean
  onOpen: () => void
  slotRef: (element: HTMLElement | null) => void
  grip: ReactNode
}) {
  return (
    <div className="slot">
      <div ref={slotRef} className="slot-hold">
        <button
          key={plant.code}
          type="button"
          aria-label={nameOf(plant)}
          onClick={onOpen}
          className={cn(
            'slot-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf',
            moved && 'slot-moved',
            lifted && 'slot-lifted',
          )}
        >
          <Packet plant={plant} whole={number === 1} />
        </button>
      </div>
      <div className={cn('bar', number > 1 && 'bar-long')}>{grip}</div>
    </div>
  )
}

// --- one packet -----------------------------------------------------------------

function PacketSheet({
  plant,
  wishes,
  onClose,
  onEdit,
  onHave,
}: {
  plant: Plant
  wishes: readonly Plant[]
  onClose: () => void
  onEdit: () => void
  onHave: () => void
}) {
  const state = useStore()
  const at = wishes.findIndex((wish) => wish.code === plant.code)
  const name = nameOf(plant)
  const genus = plant.genus.trim().toLowerCase()
  const same = (other: Plant) => Number(other.species !== '' && other.species === plant.species)
  // The nearest first: of the same species, then the rest of the genus.
  const kin = genus
    ? ownedPlants(state).filter(
        (other) => other.status !== 'died' && other.status !== 'given-away' && other.genus.trim().toLowerCase() === genus,
      ).sort((a, b) => same(b) - same(a))
    : []

  const lead = async () => {
    onClose()
    await moveWish(plant.code, 0)
    showToast(`${name} is number\u00a01`, 'done', () => void moveWish(plant.code, at))
  }
  const remove = async () => {
    onClose()
    await takeOffWishlist(plant.code)
    showToast(`${name} is off the list`, 'done', () => void putBackWish(plant))
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={name}
      scene={
        <SceneWall
          wall={NEUTRAL_WALL}
          bar={
            <>
              <IconButton
                icon="chevronLeft"
                label="Want it more"
                size={22}
                disabled={at <= 0}
                onClick={() => void moveWish(plant.code, at - 1)}
                className="text-ink hover:bg-wood-edge"
              />
              <NamePlate large>{String(at + 1)}</NamePlate>
              <IconButton
                icon="chevronRight"
                label="Want it less"
                size={22}
                disabled={at >= wishes.length - 1}
                onClick={() => void moveWish(plant.code, at + 1)}
                className="text-ink hover:bg-wood-edge"
              />
            </>
          }
        >
          <Packet whole plant={plant} className="packet-turned" />
        </SceneWall>
      }
      foot={
        <Plank foot onClick={onHave}>
          I have it now
        </Plank>
      }
    >
      {plant.wishNote ? (
        <p className="text-[1.125rem] leading-[1.625rem] font-semibold text-pretty md:pr-8">{plant.wishNote}</p>
      ) : (
        <TextLink onClick={onEdit}>Write down why you want it</TextLink>
      )}
      <p className="mt-1 text-label text-ink-muted">On the list since {formatDayLongMonth(plant.createdAt)}</p>
      <div className="mt-1 flex gap-6">
        {at > 0 ? <TextLink onClick={() => void lead()}>Make it number 1</TextLink> : null}
        <TextLink className="min-w-touch" onClick={onEdit}>
          Edit
        </TextLink>
      </div>

      {kin.length > 0 ? (
        <>
          <h3 className="mt-3 mb-2 font-display text-[1.25rem] leading-[1.625rem] font-semibold">
            It would stand beside
          </h3>
          <div className="kin-scene bg-wall">
            {kin.slice(0, 3).map((other) => (
              <a
                key={other.code}
                href={routes.plant(other.code)}
                className="kin min-w-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf"
              >
                <span className="kin-stage">
                  <PlantArt plant={other} width={84} />
                </span>
                <span className="kin-wood">
                  <NamePlate>{other.name}</NamePlate>
                </span>
              </a>
            ))}
            <span className="kin">
              <span className="kin-stage">
                <PlantArt plant={plant} width={84} shade />
              </span>
              <span className="kin-wood" />
            </span>
          </div>
          {kin.length > 3 ? <p className="mt-2 text-label text-ink-muted">And {kin.length - 3} more.</p> : null}
        </>
      ) : plant.genus ? (
        <p className="mt-4 text-[1.125rem] font-semibold">It would be your first {plant.genus}.</p>
      ) : null}

      <TextLink className="mt-4 text-ink-muted" onClick={() => void remove()}>
        Remove this wish
      </TextLink>
    </Sheet>
  )
}
