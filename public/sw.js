/**
 * Florarithm's service worker.
 *
 * Network first, cache as the safety net. The other way round — cache first —
 * serves a stale app for a day after every deploy, and there is no version
 * checker here to talk you out of it.
 *
 * The catch with network-first is that it only ever caches what it has already
 * served, so a brand-new install that loses signal before its second visit has
 * nothing to fall back on. Hence the precache on install: fetch the shell, read
 * the asset URLs straight out of it, and store those. No build-time manifest to
 * keep in step with the bundler — the shell is the manifest.
 *
 * Two things keep the network from being worse than none. A connection that is
 * there but does nothing gets a few seconds, after which the cache answers. And
 * a new shell only replaces the old one once everything it points at is stored
 * too, so losing signal halfway through an update leaves the previous version
 * whole rather than two halves.
 *
 * The one cache-first exception is fonts. They are vendored and built with a
 * content hash in the filename (same as every other asset Vite emits), so a
 * given URL never changes — re-fetching it every load buys nothing and costs
 * a round trip on the path between tapping a sticker and logging a watering.
 */

const CACHE = 'florarithm-v1'
const SHELL = new URL('./', self.location).toString()

/** How long the network may take when the cache has an answer waiting. */
const PATIENCE_MS = 4000

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (/\.woff2?$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request))
    return
  }

  event.respondWith(networkFirst(event))
})

/** Store the shell and everything it references, so the first offline start
 *  works even if it is also the second time the app has ever been opened. */
async function precacheShell() {
  const response = await fetch(SHELL, { cache: 'reload' })
  if (response.ok) await storeShell(response)
}

/** The assets first and the shell last: whatever shell is in the cache, what
 *  it asks for is there with it. Then the files of the version before go. */
async function storeShell(response) {
  const cache = await caches.open(CACHE)
  const html = await response.clone().text()

  const known = await cache.match(SHELL)
  if (known && (await known.text()) === html) return

  const assets = new Set()
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(match[1], SHELL)
    if (url.origin === self.location.origin) assets.add(url.toString())
  }

  // One at a time rather than addAll: a single missing icon should not throw
  // away the whole precache.
  const stored = await Promise.all(
    Array.from(assets, async (asset) => {
      if (await cache.match(asset)) return true
      try {
        const assetResponse = await fetch(asset, { cache: 'reload' })
        if (assetResponse.ok) await cache.put(asset, assetResponse)
        return assetResponse.ok || !isBuilt(asset)
      } catch {
        return !isBuilt(asset)
      }
    }),
  )
  // Without its script or stylesheet a shell is a blank page. The one that is
  // there stays, and the next load tries again.
  if (stored.includes(false)) return

  await cache.put(SHELL, response)

  for (const request of await cache.keys()) {
    const old = isBuilt(request.url) && !/\.woff2?$/.test(request.url) && !assets.has(request.url)
    if (old) await cache.delete(request)
  }
}

/** A file from the bundler, with its content's hash in the name. */
function isBuilt(url) {
  return new URL(url).pathname.includes('/assets/')
}

async function networkFirst(event) {
  const { request } = event
  const cached = await fromCache(request)

  const network = fetch(request).then((response) => {
    if (response.ok) event.waitUntil(store(request, response.clone()))
    return response
  })
  // Still wanted once the cache has answered: it brings the next version in.
  event.waitUntil(network.catch(() => undefined))
  if (!cached) return network

  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, cached))
  try {
    const response = await Promise.race([network, patience])
    // A file the last deploy took away, or a server having a moment.
    return response.ok ? response : cached
  } catch {
    return cached
  }
}

async function fromCache(request) {
  const cached = await caches.match(request)
  // Every hash route is the same document, so the shell answers all of them.
  return cached ?? (request.mode === 'navigate' ? caches.match(SHELL) : undefined)
}

/** Best effort: a full disk must not cost the page the answer it already has. */
async function store(request, response) {
  try {
    if (request.mode === 'navigate' && request.url.split(/[?#]/)[0] === SHELL) {
      await storeShell(response)
    } else {
      const cache = await caches.open(CACHE)
      await cache.put(request, response)
    }
  } catch {
    // Not stored this time.
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached

  const response = await fetch(request)
  if (response.ok) await store(request, response.clone())
  return response
}
