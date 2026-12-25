import { useEffect, useRef } from 'react'
import { findPlant } from '~/data/selectors'
import { load, useStore, type State } from '~/data/store'
import { requestPersistence } from '~/data/db'
import { initSync } from '~/data/sync'
import { canGoBack, navigate, redirect, routes, useRoute, type Route } from '~/lib/router'
import { useNight } from '~/lib/media'
import { AppShell } from '~/layout/AppShell'
import { CollectionScreen } from '~/screens/CollectionScreen'
import { MilestonesScreen } from '~/screens/MilestonesScreen'
import { PhotoViewer } from '~/screens/PhotoViewer'
import { NewPlantSheet } from '~/screens/PlantSheets'
import { PlantScreen } from '~/screens/PlantScreen'
import { SettingsScreen } from '~/screens/SettingsScreen'
import { TodayScreen } from '~/screens/TodayScreen'
import { WishlistScreen, type OpenWish } from '~/screens/WishlistScreen'
import { Banner } from '~/ui/Banner'
import { ErrorBoundary } from '~/ui/ErrorBoundary'

export function App() {
  const route = useRoute()
  const { status } = useStore()
  // Drawings are pictures, not styles: day and night each have their own, and
  // drawing from the top again is what swaps them.
  useNight()

  useEffect(() => {
    void load()
    // Ask Safari to keep the data rather than sweeping it up after a week
    // unused. Advisory, and a refusal is not an error.
    void requestPersistence()
    initSync()
  }, [])

  return (
    <AppShell route={route}>
      {status === 'error' ? (
        <Banner tone="warning" className="m-4 md:m-8">
          The local database could not be opened. Private browsing blocks storage entirely; in a
          normal window, reloading usually fixes it.
        </Banner>
      ) : (
        <ErrorBoundary place={hashOf(route)}>
          <Screen route={route} />
        </ErrorBoundary>
      )}
    </AppShell>
  )
}

function Screen({ route }: { route: Route }) {
  // The screen New was asked from, which it opens over. A plant with one of
  // its sheets open counts as that plant's page.
  const behind = useRef<Route | null>(null)
  if (route.name === 'edit') behind.current = { name: 'plant', code: route.code }
  else if (route.name !== 'new') behind.current = route

  if (route.name === 'new') {
    // Off a plant, over that plant; straight in from a link, over the list
    // the new record will join.
    const base: Route = route.parentCode
      ? { name: 'plant', code: route.parentCode }
      : (behind.current ?? { name: 'collection', filter: route.wish ? 'wishlist' : 'all' })
    return (
      <>
        <ScreenFor route={base} />
        <NewPlantSheet
          // A fresh start for a wish, a plant or a cutting off another parent.
          key={`new:${String(route.wish)}:${route.parentCode ?? ''}`}
          startAsWish={route.wish}
          parentCode={route.parentCode}
          onClose={() => (canGoBack() ? window.history.back() : redirect(hashOf(base)))}
          // Replaced rather than pushed: the sheet is not somewhere to come
          // back to once the plant exists.
          onAdded={(plant) => redirect(plant.wish ? routes.wishlist() : routes.plant(plant.code))}
        />
      </>
    )
  }

  return <ScreenFor route={route} />
}

/** Where a screen lives, for going back to it when there is no history to
 *  go back through. */
function hashOf(route: Route): string {
  switch (route.name) {
    case 'plant':
      return routes.plant(route.code)
    case 'collection':
      return route.filter === 'wishlist' ? routes.wishlist() : routes.collection(route.filter)
    case 'milestones':
      return routes.milestones()
    case 'settings':
      return routes.settings(route.part ?? undefined)
    case 'photos':
      return routes.photos(route.code, route.eventId ?? undefined)
    case 'edit':
      return routes.plant(route.code)
    case 'today':
      return route.room === null ? routes.today() : `#today/${route.room}`
    default:
      return routes.today()
  }
}

/** A link to one wish opens the wishlist with that packet off the rack: a wish
 *  has no page of its own. Null when the code is not a wish's. */
function wishAt(state: State, route: Route): OpenWish | null {
  if (route.name !== 'plant' && route.name !== 'edit') return null
  const plant = findPlant(state, route.code)
  if (!plant?.wish || plant.deleted) return null
  return {
    code: plant.code,
    as: route.name === 'plant' ? 'packet' : route.part === 'have' ? 'have' : 'edit',
  }
}

/** Closing a sheet a link opened: back to where the link was. */
const leaveWish = () => (canGoBack() ? window.history.back() : redirect(routes.wishlist()))

function ScreenFor({ route }: { route: Route }) {
  const state = useStore()
  const { status } = state
  const opened = useRef<{ at: string; wish: OpenWish } | null>(null)

  // Not read yet is not the same as empty: these would say "nothing here yet,
  // add your first plant" to somebody with a hundred of them. It takes a
  // moment, so there is nothing in its place.
  const lists = route.name === 'today' || route.name === 'collection' || route.name === 'milestones'
  if (status === 'loading' && lists) return null

  // Decided when the link is followed. Its last sheet turns the wish into a
  // plant, and must not have the screen taken from under it while it saves.
  const wish = wishAt(state, route)
  const at = JSON.stringify(route)
  if (opened.current?.at !== at) opened.current = wish ? { at, wish } : null
  if (opened.current) {
    return (
      <WishlistScreen
        key={at}
        opened={opened.current.wish}
        onLeave={leaveWish}
        onArrived={(code) => {
          opened.current = null
          redirect(routes.plant(code))
        }}
      />
    )
  }

  switch (route.name) {
    case 'today':
      return <TodayScreen room={route.room} />
    case 'plant':
      return <PlantScreen code={route.code} />
    case 'photos':
      return <PhotoViewer code={route.code} eventId={route.eventId} />
    case 'collection':
      // A wish and a plant are one record with a flag between them, so they
      // share a route; they stopped sharing a screen the day the collection
      // grew photographs and a wish had none.
      return route.filter === 'wishlist' ? (
        <WishlistScreen onArrived={(code) => navigate(routes.plant(code))} />
      ) : (
        <CollectionScreen filter={route.filter} />
      )
    case 'new':
      return null
    case 'edit':
      return <PlantScreen key={`edit:${route.code}:${route.part}`} code={route.code} part={route.part} />
    case 'milestones':
      return <MilestonesScreen />
    case 'settings':
      return <SettingsScreen part={route.part} />
  }
}
