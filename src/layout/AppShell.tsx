/**
 * The frame around every screen.
 *
 * A phone gets a tab bar at the bottom, within reach of a thumb while you are
 * standing in front of a plant holding a watering can. From `md` up that
 * becomes a rail down the left edge: the tab bar stood upright, the same
 * drawings over the same words. Both are the painted board the shelves hang
 * on; the place you are is the drawing in colour, standing on its own little
 * ledge.
 *
 * Both navs are rendered and swapped by breakpoint rather than by measuring the
 * viewport in JavaScript: no flash of the wrong layout, nothing to keep in sync.
 *
 * A screen runs edge to edge — walls and shelves do not stop at a margin — so
 * the padding is each screen's own. See `Page`.
 */

import type { ReactNode } from 'react'
import collection from '~/assets/art/n-coll0.svg'
import collectionOn from '~/assets/art/n-coll1.svg'
import settings from '~/assets/art/n-set0.svg'
import settingsOn from '~/assets/art/n-set1.svg'
import today from '~/assets/art/n-today0.svg'
import todayOn from '~/assets/art/n-today1.svg'
import wishlist from '~/assets/art/n-wish0.svg'
import wishlistOn from '~/assets/art/n-wish1.svg'
import { cn } from '~/lib/cn'
import { useStore } from '~/data/store'
import { findPlant } from '~/data/selectors'
import { useSyncStatus } from '~/data/sync'
import { cameFrom, routes, type Route } from '~/lib/router'
import { requestLog } from '~/ui/logRequest'
import { Thing } from '~/ui/shelf'
import { SyncStatusPill } from '~/ui/SyncStatusPill'
import { ToastHost } from '~/ui/toast'

type Place = 'today' | 'collection' | 'wishlist' | 'settings'

/** Four places, with the one action in the middle where a thumb rests. The
 *  widths are the drawings' own: a drop is narrower than two pots. */
const PLACES: Record<Place, { label: string; href: string; off: string; on: string; width: number }> = {
  today: { label: 'Today', href: routes.today(), off: today, on: todayOn, width: 38 },
  collection: { label: 'Collection', href: routes.collection(), off: collection, on: collectionOn, width: 33 },
  wishlist: { label: 'Wishlist', href: routes.wishlist(), off: wishlist, on: wishlistOn, width: 32 },
  settings: { label: 'Settings', href: routes.settings(), off: settings, on: settingsOn, width: 29 },
}

/**
 * Which place lights up.
 *
 * A plant belongs to wherever you opened it from: off Today it is still the
 * round you are on, and the pointer on its page says so too. Straight from
 * the sticker on its pot, it is one of the collection.
 */
export function activePlace(route: Route): Place | null {
  switch (route.name) {
    case 'today':
      return 'today'
    case 'plant':
    case 'photos':
    case 'edit': {
      const from = cameFrom()
      if (from?.name === 'today') return 'today'
      if (from?.name === 'collection' && from.filter === 'wishlist') return 'wishlist'
      return 'collection'
    }
    case 'milestones':
      return 'collection'
    case 'collection':
      return route.filter === 'wishlist' ? 'wishlist' : 'collection'
    case 'new':
      return null
    case 'settings':
      return 'settings'
  }
}

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const active = activePlace(route)

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Rail active={active} />
      <main className="flex min-w-0 flex-1 flex-col pb-[calc(var(--spacing-bar)+env(safe-area-inset-bottom,0px))] md:pb-0">
        {children}
      </main>
      <TabBar route={route} active={active} />
      <ToastHost />
    </div>
  )
}

function PlaceArt({ place, on }: { place: Place; on: boolean }) {
  const { off, on: lit, width } = PLACES[place]
  return (
    <span className="relative flex h-8 items-end justify-center">
      <img src={on ? lit : off} alt="" width={width} className="max-w-none" draggable={false} />
      <span className={cn('absolute -bottom-1 h-1 w-9 rounded-[1px]', on ? 'bg-ledge' : 'bg-transparent')} />
    </span>
  )
}

const STOP =
  'flex flex-col items-center justify-center gap-2 text-micro leading-4 active:opacity-70 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-sun'

function Rail({ active }: { active: Place | null }) {
  const syncStatus = useSyncStatus()

  const stop = (place: Place) => (
    <a
      key={place}
      href={PLACES[place].href}
      aria-current={active === place ? 'page' : undefined}
      className={cn(STOP, 'h-18 w-22 hover:text-sun', active === place && 'font-semibold text-sun')}
    >
      <PlaceArt place={place} on={active === place} />
      {PLACES[place].label}
    </a>
  )

  return (
    <aside className="sticky top-0 hidden h-dvh w-22 shrink-0 flex-col items-center overflow-y-auto bg-board outline -outline-offset-1 outline-board-edge pt-4 pb-4 text-board-ink md:flex">
      <span
        title="Florarithm"
        className="pb-3 font-display text-display font-semibold text-sun italic"
      >
        F
      </span>
      <nav className="flex flex-col items-center">
        {stop('today')}
        {stop('collection')}
        <a href={routes.new()} aria-label="New plant" className={cn(STOP, 'h-18 w-22 hover:text-sun')}>
          <span className="flex h-8 items-end">
            <Thing name="new" width={35} />
          </span>
          New
        </a>
        {stop('wishlist')}
        {stop('settings')}
      </nav>

      {/* Settings already shows its own, larger status — no need for both. */}
      {active === 'settings' || syncStatus.kind === 'unconfigured' ? null : (
        <>
          <div className="flex-1" />
          <SyncStatusPill status={syncStatus} variant="rail" />
        </>
      )}
    </aside>
  )
}

/**
 * What the tab bar's centre does here: add to what you are looking at. A plant
 * to the collection, a wish to the wishlist, and on a plant's page an entry to
 * its record, when the pot of seedlings becomes the notepad. A wish takes no
 * entries, so its page keeps New.
 */
function TabBar({ route, active }: { route: Route; active: Place | null }) {
  const state = useStore()
  const plant = route.name === 'plant' || route.name === 'edit' ? findPlant(state, route.code) : undefined
  const logs = plant !== undefined && !plant.deleted && !plant.wish
  const newHref =
    route.name === 'collection' && route.filter === 'wishlist' ? routes.newWish() : routes.new()

  const stop = (place: Place) => (
    <a
      key={place}
      href={PLACES[place].href}
      aria-current={active === place ? 'page' : undefined}
      className={cn(STOP, active === place && 'font-semibold text-sun')}
    >
      <PlaceArt place={place} on={active === place} />
      {PLACES[place].label}
    </a>
  )

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 bg-board outline outline-board-edge text-board-ink md:hidden">
      <div className="grid h-bar grid-cols-5">
        {stop('today')}
        {stop('collection')}
        {logs ? (
          <button type="button" aria-label="Log activity" onClick={requestLog} className={STOP}>
            <span className="flex h-8 items-end">
              <Thing name="note" width={31} />
            </span>
            Log
          </button>
        ) : (
          <a href={newHref} className={STOP}>
            <span className="flex h-8 items-end">
              <Thing name="new" width={34} />
            </span>
            New
          </a>
        )}
        {stop('wishlist')}
        {stop('settings')}
      </div>
    </nav>
  )
}
