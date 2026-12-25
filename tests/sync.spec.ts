/**
 * Sync against a fake GitHub, end to end through the real UI.
 *
 * `api.github.com` is intercepted rather than hit for real — this proves the
 * app's own behaviour (bootstrapping an empty repo, surfacing a revoked
 * token) without depending on a real private repo or a real token existing
 * in CI. The real `Florarithm-db` repo is for the manual check instead.
 */

import { expect, test, type Locator, type Page, type Route } from '@playwright/test'
import { png } from './imageFixture'
import { writeNew } from './newPlant'

/** The name plate on the plant page's shelf. */
function plate(page: Page, name: string): Locator {
  return page.locator('.bench-plate').getByText(name, { exact: true })
}

async function clearDatabase(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('florarithm')
      request.onsuccess = resolve
      request.onerror = resolve
      request.onblocked = resolve
    })
  })
}

async function configureSync(page: Page, token = 'github_pat_test123') {
  await page.goto('#settings/sync')
  await page.getByLabel('Private repository').fill('test-owner/test-repo')
  await page.getByLabel('Private repository').blur()
  await page.getByPlaceholder('github_pat_…').fill(token)
  await page.getByRole('button', { name: 'Save token' }).click()
}

/** Add a plant through the UI and photograph it, the way the plant page does. */
async function addPlantWithPhoto(page: Page): Promise<string> {
  await writeNew(page)
  await page.getByLabel('Genus').fill('Monstera')
  await page.getByLabel('Name', { exact: true }).fill('Gruyère')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Gruyère')).toBeVisible()

  // Photographing is one of the things the log sheet does.
  await page.getByRole('button', { name: 'Log activity', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('radio', { name: 'Photo', exact: true }).click()
  await (await chooser).setFiles({ name: 'g.png', mimeType: 'image/png', buffer: png(1200, 1600) })
  await page.getByRole('button', { name: 'Save photo', exact: true }).click()
  await expect(page.getByRole('img', { name: /Gruyère, photographed/ })).toBeVisible()

  return new URL(page.url()).hash.replace('#p=', '')
}

function json(body: unknown) {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) }
}

/**
 * A fake GitHub, small enough to read.
 *
 * `contents` is what the repo already holds; `written` is what the app put
 * there. Writes arrive as a tree, so this understands the handful of Git Data
 * endpoints one commit touches — and counts the commits, which is the thing
 * worth asserting: a round trip is meant to make exactly one.
 */
function interceptGitHub(
  page: Page,
  contents: Record<string, string> = {},
  options: { lagRef?: boolean | number } = {},
) {
  // `commits` counts commit objects created, which a refused round still
  // makes; `pushes` counts the branch actually moving, which is the only
  // thing that means the round landed.
  const state = {
    written: new Map<string, string>(),
    requested: [] as string[],
    commits: 0,
    pushes: 0,
  }
  const blobs = new Map<string, string>()
  const parents = new Map<string, string | null>()
  let head: string | null = null
  // Every head the branch has had, oldest first. A lagging replica serves one
  // of the earlier ones: `lagRef` is how many pushes behind it is (`true` is
  // one), for the first few reads after each push — the way GitHub does for a
  // second or two after a branch moves.
  const heads: (string | null)[] = [null]
  const lagBy = options.lagRef === true ? 1 : options.lagRef || 0
  let refReadsSincePush = 0

  const route = async (r: Route) => {
    const request = r.request()
    const path = new URL(request.url()).pathname.replace('/repos/test-owner/test-repo', '')
    const method = request.method()
    const body = () => request.postDataJSON() as unknown

    if (path === '') {
      await r.fulfill(json({ default_branch: 'main' }))
    } else if (path === '/git/ref/heads/main') {
      // Long enough to outlast the rebuild attempts: a lag of one read is
      // something the retries already absorb, and is not the failure.
      const lagging = lagBy > 0 && refReadsSincePush < 3
      refReadsSincePush += 1
      const reported = lagging ? (heads[Math.max(0, heads.length - 1 - lagBy)] ?? null) : head
      // A repository with no commits answers 409, not 404.
      if (!reported) await r.fulfill({ status: 409, body: '{}' })
      else await r.fulfill(json({ object: { sha: reported } }))
    } else if (path.startsWith('/git/commits/') && method === 'GET') {
      await r.fulfill(json({ tree: { sha: 'base-tree' } }))
    } else if (path === '/git/blobs') {
      const sha = `blob-${blobs.size}`
      blobs.set(sha, (body() as { content: string }).content)
      await r.fulfill(json({ sha }))
    } else if (path === '/git/trees') {
      const entries = (body() as { tree: { path: string; content?: string; sha?: string }[] }).tree
      for (const entry of entries) {
        state.written.set(entry.path, entry.content ?? blobs.get(entry.sha ?? '') ?? '')
      }
      await r.fulfill(json({ sha: 'tree' }))
    } else if (path === '/git/commits') {
      state.commits += 1
      const sha = `commit-${state.commits}`
      parents.set(sha, ((body() as { parents: string[] }).parents ?? [])[0] ?? null)
      await r.fulfill(json({ sha }))
    } else if (path === '/git/refs' || path === '/git/refs/heads/main') {
      const sha = (body() as { sha?: string }).sha ?? `commit-${state.commits}`
      // Git refuses a branch update that is not a fast forward, and so does
      // GitHub — with a 422 and a sentence saying so.
      if (parents.get(sha) !== head) {
        await r.fulfill({ status: 422, body: JSON.stringify({ message: 'Update is not a fast forward' }) })
        return
      }
      head = sha
      heads.push(sha)
      state.pushes += 1
      refReadsSincePush = 0
      await r.fulfill(json({ ref: 'refs/heads/main' }))
    } else if (path.startsWith('/contents/')) {
      const file = path.replace('/contents/', '')
      state.requested.push(file)
      const held = contents[file]
      // A repository with no commits in it answers every Contents request
      // with 409 "This repository is empty", not 404 — the same status a
      // write conflict uses.
      if (!head && Object.keys(contents).length === 0) {
        await r.fulfill({ status: 409, body: JSON.stringify({ message: 'This repository is empty.' }) })
      } else if (held === undefined) await r.fulfill({ status: 404, body: '{}' })
      else await r.fulfill({ status: 200, contentType: 'application/json', body: held })
    } else {
      await r.fulfill({ status: 404, body: '{}' })
    }
  }

  return { state, install: () => page.route('https://api.github.com/**', route) }
}

test.beforeEach(async ({ page }) => {
  await page.goto('')
  await clearDatabase(page)
  await page.reload()
})

test('a completely empty repo bootstraps on the first sync', async ({ page }) => {
  const { state, install } = interceptGitHub(page)
  await install()

  await configureSync(page)

  await expect(page.getByText(/^Synced /)).toBeVisible()
  expect([...state.written.keys()].sort()).toEqual(['meta.json', 'plants.json'])
  // Two files, one commit. This is the whole point of the Git Data transport:
  // a round trip writes once, so it can never race itself onto the branch.
  expect(state.commits).toBe(1)
})

test('a revoked token surfaces the "Fix" state, and Fix reaches Settings', async ({ page }) => {
  await page.route('https://api.github.com/**', async (route: Route) => {
    await route.fulfill({ status: 401, body: '{}' })
  })

  await configureSync(page)

  await expect(page.getByText('Your access token expired. Sync is paused.')).toBeVisible()

  await page.goto('#today')
  const fix = page.getByRole('link', { name: 'Fix' })
  await expect(fix).toBeVisible()
  await fix.click()

  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})

test('a failed sync still says how much is waiting, so an edit never looks lost', async ({
  page,
}) => {
  await page.route('https://api.github.com/**', async (route: Route) => {
    await route.fulfill({ status: 401, body: '{}' })
  })

  await configureSync(page)
  await expect(page.getByText('Your access token expired. Sync is paused.')).toBeVisible()

  await writeNew(page)
  await page.getByLabel('Genus').fill('Monstera')
  await page.getByLabel('Name', { exact: true }).fill('Gruyère')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Gruyère')).toBeVisible()

  await page.goto('#settings/sync')
  await expect(page.getByText(/change(s)? still waiting to sync/)).toBeVisible()
})

test('a repository that keeps refusing is left alone rather than hammered', async ({ page }) => {
  let requests = 0
  await page.route('https://api.github.com/**', async (route: Route) => {
    requests += 1
    await route.fulfill({ status: 401, body: '{}' })
  })

  await configureSync(page)
  await expect(page.getByText('Your access token expired. Sync is paused.')).toBeVisible()

  const afterFirstFailure = requests

  // Three edits in a row, each of which used to start its own round trip.
  // The cooldown a failure leaves behind now swallows all of them.
  for (const name of ['Gruyère', 'Brie', 'Comté']) {
    await writeNew(page)
    await page.getByLabel('Genus').fill('Monstera')
    await page.getByLabel('Name', { exact: true }).fill(name)
    await page.getByRole('button', { name: 'Put it on the shelf' }).click()
    await expect(plate(page, name)).toBeVisible()
  }

  await page.waitForTimeout(2000)
  expect(requests).toBe(afterFirstFailure)

  // The person, on the other hand, is never made to wait.
  await page.goto('#settings/sync')
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect.poll(() => requests).toBeGreaterThan(afterFirstFailure)
})

/** A repository that already holds one plant and one photographed entry — the
 *  other device, as far as this one can tell. */
const REMOTE_PLANT = {
  code: 'MON-1234',
  name: 'Gruyère',
  genus: 'Monstera',
  species: 'deliciosa',
  cross: '',
  cultivar: '',
  variegation: '',
  locationId: null,
  system: 'soil',
  potSize: 15,
  mediumId: null,
  origin: { type: null, from: '', date: null, price: null },
  parent: null,
  status: 'active',
  wish: false,
  wishNote: '',
  createdAt: '2026-09-01T10:00:00.000Z',
  updatedAt: '2026-09-01T10:00:00.000Z',
}

const REMOTE_EVENT = {
  id: '11111111-2222-4333-8444-555555555555',
  plantCode: 'MON-1234',
  type: 'photo',
  date: '2026-09-01T10:05:00.000Z',
  photo: { width: 1200, height: 1600 },
}

const PHOTO_PATH = `photos/2026-09/${REMOTE_EVENT.id}.jpg`

test('a photograph rides up in the same commit as the entry that points at it', async ({
  page,
}) => {
  const { state, install } = interceptGitHub(page)
  await install()

  // Photograph a plant before there is any sync at all, so the upload pass is
  // working from what this device already had rather than from a live edit.
  const code = await addPlantWithPhoto(page)
  await configureSync(page)
  await expect(page.getByText(/^Synced /)).toBeVisible()

  const photoPath = [...state.written.keys()].find((key) => key.startsWith('photos/'))
  expect(photoPath).toMatch(/^photos\/\d{4}-\d{2}\/[0-9a-f-]{36}\.jpg$/)

  // The bytes are the image itself, not JSON with an image inside it.
  const bytes = Buffer.from(state.written.get(photoPath!) ?? '', 'base64')
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]) // JPEG's magic number

  // And the entry that points at it went up in that very same commit — a
  // picture is never in the repo without the log that explains it.
  const eventsFile = [...state.written.keys()].find((key) => key.startsWith('events/'))
  expect(state.written.get(eventsFile!)).toContain('"type": "photo"')
  expect(state.commits).toBe(1)
  expect(code).toMatch(/^[A-Z0-9]{3}-[0-9A-F]{4}$/)
})

test('a photograph the other device took is pulled down and shown', async ({ page }) => {
  const b64 = (value: unknown) =>
    Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64')

  const { state, install } = interceptGitHub(page, {
    'meta.json': JSON.stringify({
      content: b64({ format: 'florarithm', version: 3, vocab: [] }),
      sha: 'm',
    }),
    'plants.json': JSON.stringify({ content: b64([REMOTE_PLANT]), sha: 'p' }),
    events: JSON.stringify([{ name: '2026-09.json', sha: 'e', type: 'file' }]),
    'events/2026-09.json': JSON.stringify({ content: b64([REMOTE_EVENT]), sha: 'e' }),
    [PHOTO_PATH]: JSON.stringify({ content: png(1200, 1600).toString('base64'), sha: 'j' }),
  })
  await install()

  await configureSync(page)
  await expect(page.getByText(/^Synced /)).toBeVisible()

  // It asked for exactly the file the event's id and date point at — nothing
  // was listed or searched for to find it.
  expect(state.requested).toContain(PHOTO_PATH)

  await page.goto(`#p=${REMOTE_PLANT.code}`)
  await expect(page.getByRole('img', { name: /Gruyère, photographed/ })).toBeVisible()
})

test('a branch this device just moved syncs again even while GitHub still reports the old head', async ({
  page,
}) => {
  // Ref reads are not read-your-writes: for a second or two after a push,
  // GitHub can still hand back the previous head. Sync then builds its next
  // commit on a parent that is one behind, and the update is refused as "not
  // a fast forward" — a 422 on an ordinary second edit, on a collection only
  // one device is writing to.
  const { state, install } = interceptGitHub(page, {}, { lagRef: true })
  await install()

  await configureSync(page)
  await expect(page.getByText(/^Synced /)).toBeVisible()

  await writeNew(page)
  await page.getByLabel('Genus').fill('Monstera')
  await page.getByLabel('Name', { exact: true }).fill('Gruyère')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Gruyère')).toBeVisible()

  await page.goto('#settings/sync')
  await page.getByRole('button', { name: 'Sync now' }).click()

  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(2)
  await expect(page.getByText(/refused the request/)).toHaveCount(0)
  expect(state.written.get('plants.json')).toContain('Gruyère')
})

/** Add a plant through the form, the smallest edit that gives sync work. */
async function addPlant(page: Page, name: string): Promise<void> {
  await writeNew(page)
  await page.getByLabel('Genus').fill('Monstera')
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, name)).toBeVisible()
}

test('rounds close together sync even while GitHub reports a head two pushes old', async ({
  page,
}) => {
  // An edit's sync and then "Sync now" straight after it: two pushes inside
  // the window where a replica still lags, so it can be two behind, not one.
  // Remembering only the last push recognised one behind and nothing more.
  const { state, install } = interceptGitHub(page, {}, { lagRef: 2 })
  await install()

  await configureSync(page)
  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(1)

  await addPlant(page, 'Gruyère')
  await page.goto('#settings/sync')
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(2)

  await addPlant(page, 'Emmental')
  await page.goto('#settings/sync')
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(3)

  await expect(page.getByText(/refused the request/)).toHaveCount(0)
  expect(state.written.get('plants.json')).toContain('Emmental')
})

test('a reload right after a push does not forget where the branch went', async ({ page }) => {
  // The record of our own pushes used to live in memory only, so the first
  // round after a reload believed the lagging replica and was refused.
  const { state, install } = interceptGitHub(page, {}, { lagRef: true })
  await install()

  await configureSync(page)
  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(1)

  // Opening the app syncs at once, while the replica still shows the head
  // from before that last push — the round that used to be refused.
  await page.reload()
  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(2)

  await addPlant(page, 'Gruyère')
  await page.goto('#settings/sync')
  await page.getByRole('button', { name: 'Sync now' }).click()

  await expect.poll(() => state.pushes, { timeout: 15000 }).toBe(3)
  await expect(page.getByText(/refused the request/)).toHaveCount(0)
  expect(state.written.get('plants.json')).toContain('Gruyère')
})

/** What a file holds, the way the Contents API hands it over. */
const held = (value: unknown) =>
  JSON.stringify({ content: Buffer.from(JSON.stringify(value)).toString('base64'), sha: 's' })

test('sachets taken down stay down after a sync', async ({ page }) => {
  // The repository says they hang. "None" used to have no date of its own, so
  // the older record won and they were back a few seconds later.
  const stamp = '2026-09-01T10:00:00.000Z'
  const { state, install } = interceptGitHub(page, {
    'meta.json': held({
      format: 'florarithm',
      version: 3,
      vocab: [],
      sachets: { week: 36, hungOn: stamp, updatedAt: stamp },
    }),
  })
  await install()
  await configureSync(page)
  await page.goto('#settings/sachets')
  await expect(page.getByText('week 36', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Take down' }).click()
  await page.getByRole('button', { name: 'Take them down' }).click()
  await expect(page.getByRole('button', { name: 'Sachets are hanging' })).toBeVisible()

  await page.goto('#settings/sync')
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect.poll(() => state.written.get('meta.json') ?? '').toContain('sachetsDownAt')
  await expect(page.getByText(/^Synced /)).toBeVisible()

  await page.goto('#settings/sachets')
  await expect(page.getByText('week 36', { exact: true })).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('button', { name: 'Sachets are hanging' })).toBeVisible()
})

test('typing goes on undisturbed while a sync lands', async ({ page }) => {
  // Every write to the store used to put the focus back on the sheet itself.
  let release = () => {}
  const waiting = new Promise<void>((resolve) => (release = resolve))
  const { install } = interceptGitHub(page, { 'plants.json': held([REMOTE_PLANT]) })
  await install()
  await page.route('https://api.github.com/**/contents/plants.json', async (route) => {
    await waiting
    await route.fallback()
  })
  await configureSync(page)

  await writeNew(page)
  const name = page.getByLabel('Name', { exact: true })
  await name.click()
  await page.keyboard.type('Gru')
  release()
  // The plant from the repository is there: the merge has landed. Its name is
  // the one being typed, so the field says it is taken.
  await page.keyboard.type('yère')
  await expect(page.getByText(/already has this name/)).toBeVisible()
  await expect(name).toBeFocused()
  await page.keyboard.type(' II')
  await expect(name).toHaveValue('Gruyère II')
})

test('a photograph goes up again when the repository changes', async ({ page }) => {
  const { state, install } = interceptGitHub(page)
  await install()
  await addPlantWithPhoto(page)
  await configureSync(page)
  await expect(page.getByText(/^Synced /)).toBeVisible()

  const other: string[] = []
  await page.route('https://api.github.com/repos/test-owner/other/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/git/blobs')) other.push(path)
    await route.fulfill(
      path.includes('/contents/') ? { status: 404, body: '{}' } : json({ sha: 'x', tree: { sha: 't' }, object: { sha: 'h' } }),
    )
  })
  await page.route('https://api.github.com/repos/test-owner/other', (route) =>
    route.fulfill(json({ default_branch: 'main' })),
  )
  expect([...state.written.keys()].some((key) => key.startsWith('photos/'))).toBe(true)

  await page.getByLabel('Private repository').fill('test-owner/other')
  await page.getByLabel('Private repository').blur()
  await expect.poll(() => other.length).toBe(1)
})
