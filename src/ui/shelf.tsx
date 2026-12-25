/**
 * The shelf, and the things that stand on it.
 *
 * Every screen with a plant on it is the same picture: a painted wall, a
 * plank, pots on the plank, each with its name on a plate. What you can do to
 * a plant is a thing standing beside it — the watering can, the notepad — and
 * not a button under it.
 *
 * One order of weight, from loud to quiet, for the whole app:
 *
 *   a thing on the shelf   does something to the plant, now
 *   the plank at the foot  finishes a sheet or a whole room; one per screen
 *   a name plate           is the plant, and opens it
 *   the wooden pointer     goes back, and says where to
 *   an underlined word     a quiet choice
 *   a dotted row           opens or changes that one fact
 *
 * The look is in `scene.css`, drawn in pixels.
 */

import { type SpeciesFields, speciesParts } from '~/lib/format'
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import bloom from '~/assets/art/o-bloom.svg'
import camera from '~/assets/art/o-cam.svg'
import cutting from '~/assets/art/o-cut.svg'
import empty from '~/assets/art/o-empty.svg'
import leaf from '~/assets/art/o-leaf.svg'
import lid from '~/assets/art/o-lid.svg'
import newPlant from '~/assets/art/o-new.svg'
import note from '~/assets/art/o-note.svg'
import repot from '~/assets/art/o-repot.svg'
import sheet from '~/assets/art/o-sheet.svg'
import tip from '~/assets/art/o-tip.svg'
import can from '~/assets/art/can.svg'
import { PlantArt, plantDrawing } from '~/art/PlantArt'
import { useStore } from '~/data/store'
import { findPlant, vocabName } from '~/data/selectors'
import type { Plant } from '~/data/types'
import { cn } from '~/lib/cn'
import { cameFrom, canGoBack, navigate, NO_ROOM, routes, type Route } from '~/lib/router'
import { Icon } from './Icon'

const THINGS = {
  can,
  bloom,
  camera,
  cutting,
  empty,
  leaf,
  lid,
  new: newPlant,
  /** The notepad on the shelf: opens the log. */
  note,
  repot,
  /** A single sheet off it: writing a note. */
  sheet,
  tip,
} as const
export type ThingName = keyof typeof THINGS

/** One of the drawn objects, `width` pixels wide. */
export function Thing({ name, width, className }: { name: ThingName; width: number; className?: string }) {
  return (
    <img src={THINGS[name]} alt="" width={width} draggable={false} className={cn('max-w-none shrink-0', className)} />
  )
}

type Press = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf'

/** A plant's name on its plate. The plate is what shows; whatever wraps it is
 *  what presses. */
export function NamePlate({ children, large = false }: { children: string; large?: boolean }) {
  return (
    <span className={cn('plate', large && 'plate-lg')} title={children}>
      {children}
    </span>
  )
}

/**
 * The plank that finishes something: Save, Water 14, Empty 6. There is one on
 * a screen at most, which is what lets it be this big.
 */
export function Plank({
  children,
  foot = false,
  className,
  ...rest
}: Press & {
  /** Runs the full width of a sheet along its foot, and stays in view while
   *  the sheet scrolls. */
  foot?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        'plank warmwood active:brightness-95 disabled:pointer-events-none disabled:text-ink/45',
        'focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink',
        foot && 'plank-foot',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** A quiet choice, underlined. Never two of the same weight side by side. */
export function TextLink({
  children,
  strong = false,
  className,
  ...rest
}: Press & { strong?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex min-h-touch shrink-0 items-center text-left text-body text-ink active:opacity-60',
        'underline decoration-line-strong decoration-[1.5px] underline-offset-[5px] hover:decoration-ink',
        'disabled:opacity-40 rounded-sm',
        FOCUS,
        strong && 'font-semibold',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/**
 * A fact: its name, and what it is. Given something to do it runs dots from
 * one to the other, which is how a row says it can be pressed; without, it is
 * there to be read.
 */
export function Fact({
  name,
  children,
  strong = false,
  onPress,
  href,
  label,
  chevron = false,
  dotted = false,
}: {
  name: ReactNode
  children?: ReactNode
  strong?: boolean
  onPress?: () => void
  href?: string
  /** For a screen reader, when the two halves do not say what a press does. */
  label?: string
  /** A row that leads somewhere, rather than opening on the spot. */
  chevron?: boolean
  /** Dots without a press of its own, for a row inside a `Part`: the whole
   *  part is what opens. */
  dotted?: boolean
}) {
  const pressable = onPress !== undefined || href !== undefined
  const parts = (
    <>
      <span className={cn('max-w-2/3 shrink-0', chevron ? 'text-ink' : 'text-ink-muted')}>{name}</span>
      {pressable || dotted ? <span className="dots" /> : <span className="flex-1" />}
      <span
        className={cn(
          'min-w-0 text-right text-pretty',
          strong ? 'font-semibold' : '',
          chevron ? 'text-ink-muted' : 'text-ink',
        )}
      >
        {children}
      </span>
      {chevron ? <Icon name="chevronRight" size={16} className="self-center text-ink-muted" /> : null}
    </>
  )
  const row = 'flex w-full items-baseline gap-2 py-1 text-left text-body leading-7'
  // 36px to look at, like the rows that only say something, and 44 to press.
  const press = cn(
    row,
    'relative rounded-sm before:absolute before:-inset-y-1 before:inset-x-0 active:opacity-60 [&:hover_.dots]:border-ink-muted',
    FOCUS,
  )

  if (href !== undefined) {
    return (
      <a href={href} aria-label={label} className={press}>
        {parts}
      </a>
    )
  }
  return onPress ? (
    <button type="button" onClick={onPress} aria-label={label} className={press}>
      {parts}
    </button>
  ) : (
    <div className={row}>{parts}</div>
  )
}

/** Where a screen is called from, in a word: what the pointer says. */
function useWayBack(): string {
  const state = useStore()
  const from = cameFrom()
  const name = (route: Route): string => {
    switch (route.name) {
      case 'today':
        return route.room === null
          ? 'Today'
          : route.room === NO_ROOM
            ? 'No place'
            : vocabName(state, route.room).replace('—', 'Today')
      case 'collection':
        return route.filter === 'wishlist' ? 'Wishlist' : 'Collection'
      case 'plant':
      case 'edit':
      case 'photos':
        return findPlant(state, route.code)?.name ?? 'Collection'
      case 'milestones':
        return 'Milestones'
      case 'settings':
        return 'Settings'
      case 'new':
        return 'Collection'
    }
  }
  return from ? name(from) : 'Collection'
}

/**
 * The way back, saying where it leads.
 *
 * A tapped sticker opens a fresh tab with nothing of ours behind it, and a
 * back button that does nothing is worse than none. `canGoBack` tells the two
 * apart; with nothing behind it the pointer leads to Collection, because a
 * plant found by its own sticker is a plant you own, not one off today's list.
 */
export function BackSign({ className, to }: { className?: string; to?: { name: string; href: string } }) {
  const back = useWayBack()
  const name = to?.name ?? back
  return (
    <button
      type="button"
      aria-label={`Back to ${name}`}
      onClick={() => {
        if (to) navigate(to.href)
        else if (canGoBack()) window.history.back()
        else navigate(routes.collection())
      }}
      className={cn('sign warmwood active:opacity-80', FOCUS, className)}
    >
      <span>
        <span className="truncate">{name}</span>
      </span>
    </button>
  )
}

/** How a plant on a shelf stands: owed water, drinking right now, or done. */
export type Drinking = {
  thirsty: boolean
  watered: boolean
  /** Watered by a press just now, so it is seen to drink. */
  pouring: boolean
  /** Seconds before its turn, when a whole shelf is watered at once. */
  wait?: number
}

/** A plant that can be watered where it stands. `after` is what is left once
 *  it has drunk: a shadow on Today, where done means step back, and the plant
 *  itself on its own page. */
export function DrinkingPlant({
  plant,
  width,
  thirsty,
  watered,
  pouring,
  wait = 0,
  after = 'shade',
}: Drinking & { plant: Plant; width: number; after?: 'shade' | 'stay' }) {
  const state = useStore()
  const upright = plantDrawing(state, plant)
  return (
    <span
      className="drink"
      style={{ width, '--wait': `${wait}s` } as CSSProperties}
      data-watered={watered ? after : undefined}
      data-pouring={watered && pouring ? '' : undefined}
    >
      <img className="dry" src={thirsty ? plantDrawing(state, plant, true) : upright} alt="" draggable={false} />
      <img className="fresh" src={upright} alt="" draggable={false} />
      {watered && pouring ? (
        <>
          <img className="pour" src={can} alt="" />
          <span className="drops" />
        </>
      ) : null}
    </span>
  )
}

/**
 * Rows of plants, each row on its own plank, as many to a row as fit.
 * `cell` is the least a plant needs, `rise` the height of the wall behind it.
 */
export function Shelves({
  cell,
  rise,
  children,
  className,
}: {
  cell: number
  rise: number
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn('shelves', className)}
      style={{ '--cell': `${cell}px`, '--rise': `${rise}px` } as CSSProperties}
    >
      {children}
    </div>
  )
}

/** One place on a shelf. */
export function Stand({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('stand px-1', className)}>{children}</div>
}

/** A plant standing in a list, that opens its page. */
export function StandingPlant({
  plant,
  width,
  shade,
  children,
}: {
  plant: Plant
  width: number
  shade?: boolean
  /** What is said under the shelf. */
  children?: ReactNode
}) {
  return (
    <Stand>
      <a href={routes.plant(plant.code)} className={cn('grasp block rounded-sm', FOCUS)}>
        <span className="stage">
          <PlantArt plant={plant} width={width} shade={shade} className="takes" />
        </span>
        <span className="plate-row">
          <NamePlate>{plant.name}</NamePlate>
        </span>
        {children}
      </a>
    </Stand>
  )
}

/**
 * What a plant botanically is. Genus and epithet in italic, a cultivar and its
 * variegation upright, at every size: the one place that sets it, so it never
 * leans on one screen and stands on the next.
 */
export function SpeciesName({ plant, genus = true }: { plant: SpeciesFields; genus?: boolean }) {
  const { latin, rest } = speciesParts(genus ? plant : { ...plant, genus: '' })
  return (
    <>
      {latin ? <i>{latin}</i> : null}
      {latin && rest ? ' ' : null}
      {rest ? <span>{rest}</span> : null}
    </>
  )
}

/** That name as the line under a plant. */
export function SpeciesText({
  plant,
  genus,
  quiet = false,
  className,
}: {
  plant: SpeciesFields
  genus?: boolean
  /** Smaller and softer, where something else about the plant comes first. */
  quiet?: boolean
  className?: string
}) {
  return (
    <span className={cn('species-line block leading-5 text-balance', quiet ? 'text-label text-ink-muted' : 'text-body', className)}>
      <SpeciesName plant={plant} genus={genus} />
    </span>
  )
}

/**
 * A part of a page that is written in a sheet of its own. The whole part is
 * the button: a phone presses anywhere on it, and under a pointer it warms and
 * its pen appears, so a page being read has no pens on it.
 */
export function Part({
  title,
  label,
  onEdit,
  children,
  className,
}: {
  title?: string
  /** What the press does, for a screen reader. */
  label: string
  onEdit: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('part relative', className)}>
      <button type="button" aria-label={label} title={label} onClick={onEdit} className={cn('part-press', FOCUS)}>
        <span className="part-pen">
          <Icon name="edit" size={17} />
        </span>
      </button>
      <div className="pointer-events-none relative">
        {title ? <h2 className="font-display text-title">{title}</h2> : null}
        {children}
      </div>
    </section>
  )
}
