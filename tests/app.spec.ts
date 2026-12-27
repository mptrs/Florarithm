/**
 * The app, end to end, against the production build.
 *
 * These are the acceptance criteria from the build plan, in order of how much
 * it would hurt to get them wrong. The first one is the whole idea of the app:
 * tap the sticker, land on the plant, log a watering with one tap.
 */

import { expect, test, type Locator, type Page } from '@playwright/test'
import { png } from './imageFixture'
import { choosePlace, writeNew } from './newPlant'

/** The name plate on the plant page's shelf. The page's heading is the species. */
function plate(page: Page, name: string): Locator {
  return page.locator('.bench-plate').getByText(name, { exact: true })
}

/** Add a plant through the interface and hand back the code it was given.
 *  `species` is "Genus epithet", split across the two fields. */
async function addPlant(page: Page, species: string, name: string, place = 'Living room') {
  await writeNew(page)
  const [genus, ...rest] = species.split(' ')
  await page.getByLabel('Genus').fill(genus ?? '')
  await page.getByLabel('Species', { exact: true }).fill(rest.join(' '))
  await page.getByLabel('Name', { exact: true }).fill(name)
  await choosePlace(page, place)
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()

  await expect(plate(page, name)).toBeVisible()

  const code = new URL(page.url()).hash.replace('#p=', '')
  expect(code).toMatch(/^[A-Z0-9]{3}-[0-9A-F]{4}$/)
  return code
}

/**
 * One of the plant page's actions, ready to press: the can on the shelf, and
 * the notepad beside it, which on a phone is the middle of the tab bar.
 */
async function plantAction(page: Page, name: 'Water' | 'Log activity'): Promise<Locator> {
  // A sheet from the press before may still be closing.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return page.getByRole('button', { name, exact: true }).filter({ visible: true })
}

/** Water the plant: one press of the can. */
async function water(page: Page) {
  await (await plantAction(page, 'Water')).click()
}

/**
 * Two presses landing before the first has been written — a quick double tap,
 * or a busy phone. Clicked from inside the page, so nothing can happen in
 * between them, which is the case that went wrong.
 */
async function pressTwiceAtOnce(button: Locator) {
  await button.evaluate((element: HTMLElement) => {
    element.click()
    element.click()
  })
}

/** The sheet of everything that is not a plain watering. */
async function openLogSheet(page: Page) {
  await (await plantAction(page, 'Log activity')).click()
}

/** Pick what happened in the log sheet. */
async function pick(page: Page, kind: string) {
  await page.getByRole('dialog').getByRole('radio', { name: kind, exact: true }).click()
}

/**
 * Save a repot, and wait for the sheet to close: that is when all of it is
 * written. Going to the address you are already at loads the page again, and
 * doing that sooner cuts off the plant's new system and its weeks in pon.
 */
async function saveRepot(page: Page) {
  await page.getByRole('button', { name: 'Save repot' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** Attach a picture and file it as an entry of its own. */
async function addPhoto(page: Page, buffer: Buffer, name = 'plant.png') {
  await openLogSheet(page)
  const chooser = page.waitForEvent('filechooser')
  await pick(page, 'Photo')
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer })
  await expect(page.getByAltText('The photo you picked')).toBeVisible()
  await page.getByRole('button', { name: 'Save photo', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** Attach a picture to whatever is being logged. */
async function attachPhoto(page: Page, name: string) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('dialog').getByRole('button', { name: 'Add a photo' }).click()
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer: png(1200, 1600) })
  await expect(page.getByAltText('The photo you picked')).toBeVisible()
}

/** Open an entry in the history and take it out of there. */
async function removeEntry(page: Page, title: string) {
  await entries(page).filter({ hasText: title }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from the history' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** The Undo of the toast, and not of whatever else on the page has one. */
function toastButton(page: Page, name: string): Locator {
  return page.getByRole('status').or(page.getByRole('alert')).getByRole('button', { name, exact: true })
}

/** Every entry, waterings included: without asking, those are only counted. */
async function openHistory(page: Page) {
  await expect(main(page).getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await main(page).getByRole('button', { name: /^(All \d+ entries|Show the entry)$/ }).click()
}

/** The rows of the history that are showing. */
function entries(page: Page): Locator {
  return main(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'History' }) })
    .locator('button:has(> .dots)')
}

/** The nav says "Today" too, so anything about a date is scoped to the page. */
function main(page: Page) {
  return page.getByRole('main')
}

/** Below `md` the plants of Today are shelves under each other; from there on
 *  one room stands beside the list of them. */
function isPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) < 768
}

// The service worker passes requests to other servers on itself, and one that
// goes through it never reaches `page.route`: the real iNaturalist would answer.
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  // Plant names come from iNaturalist and GBIF while typing. Never from the
  // real ones here: a test that passes or fails with somebody else's server
  // is not testing this app. Tests that are about those lists answer for them.
  await page.route(/api\.(inaturalist\.org|gbif\.org)/, (route) => route.abort())
  await page.goto('')
  // Each test starts from an empty collection rather than inheriting one.
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('florarithm')
      request.onsuccess = resolve
      request.onerror = resolve
      request.onblocked = resolve
    })
  })
  await page.reload()
})

test('a scanned sticker opens the plant with the actions already in view', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')

  // Exactly what an NFC tag carries: a cold load straight at the hash.
  await page.goto(`#p=${code}`)

  const action = page.getByRole('button', { name: 'Water', exact: true })
  await expect(action).toBeVisible()
  await expect(plate(page, 'Gruyère')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Monstera deliciosa' })).toBeVisible()

  // "In view" is the point — it must not need a scroll.
  const box = await action.boundingBox()
  const viewport = page.viewportSize()
  expect(box).not.toBeNull()
  expect((box as { y: number; height: number }).y + (box as { height: number }).height).toBeLessThan(
    (viewport as { height: number }).height,
  )
})

test('a name already in the collection is caught before it is saved twice', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')

  await writeNew(page)
  await page.getByLabel('Genus').fill('Alocasia')
  const field = page.getByLabel('Name', { exact: true })
  await field.fill(' gruyère ')
  await expect(page.getByRole('alert').filter({ hasText: 'Gruyère already has this name.' })).toBeVisible()
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  const add = page.getByRole('button', { name: 'Put it on the shelf' })
  await expect(add).toBeDisabled()

  await field.fill('Zebra')
  await expect(page.getByText('already has this name')).toHaveCount(0)
  await expect(add).toBeEnabled()

  // Editing a plant never trips over its own name.
  await page.goto(`#edit/${code}`)
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Gruyère')
  await expect(page.getByText('already has this name')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled()
})

test('an unknown code gets a real page, not an empty list', async ({ page }) => {
  await page.goto('#p=ZZZ-0000')
  await expect(page.getByText('ZZZ-0000')).toBeVisible()
  await expect(page.getByText('No plant with this code')).toBeVisible()
})

test('watering is one press, with no confirmation', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  await expect(main(page).getByText('never').first()).toBeVisible()

  await water(page)

  // No dialog and no save step: the page is already telling you it happened.
  await expect(main(page).getByText('Watered today')).toBeVisible()
  await expect(main(page).getByText('today', { exact: true }).first()).toBeVisible()
})

test('a plant takes water once a day, and a second press folds into the first', async ({
  page,
}) => {
  const code = await addPlant(page, 'Calathea orbifolia', 'Olga')
  await page.goto(`#p=${code}`)

  // The first two before the first is written: each once looked, found no
  // watering yet, and logged one of its own.
  await pressTwiceAtOnce(await plantAction(page, 'Water'))
  await expect(main(page).getByText('Watered today')).toBeVisible()
  // The can has nothing left to give today; the log sheet still takes it.
  await expect(await plantAction(page, 'Water')).toBeDisabled()
  await openLogSheet(page)
  await pick(page, 'Water')
  await page.getByRole('button', { name: 'Save water' }).click()

  // Watering something twice in one day is still one watering.
  await openHistory(page)
  await expect(entries(page)).toHaveCount(1)
})

test('the tab bar adds to what you are looking at', async ({ page }) => {
  const code = await addPlant(page, 'Philodendron gloriosum', 'Velours')
  const bar = page.getByRole('navigation').last()
  // The tab bar is a phone's; a desktop has the sidebar and its own buttons.
  await page.goto('#today')
  if (!(await bar.getByRole('link', { name: 'New', exact: true }).isVisible())) return

  // A plant page: the centre button logs to this plant.
  await page.goto(`#p=${code}`)
  await bar.getByRole('button', { name: 'Log activity' }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Log for Velours' })).toBeVisible()
  await page.keyboard.press('Escape')

  // The wishlist: it adds a wish.
  await page.goto('#wishlist')
  await expect(bar.getByRole('link', { name: 'New', exact: true })).toHaveAttribute('href', '#new/wish')

  // Anywhere else: a plant.
  await page.goto('#collection')
  await expect(bar.getByRole('link', { name: 'New', exact: true })).toHaveAttribute('href', '#new')
})

test('a logged watering survives a reload', async ({ page }) => {
  const code = await addPlant(page, 'Anthurium crystallinum', 'Fluweel')
  await page.goto(`#p=${code}`)
  await water(page)
  await expect(main(page).getByText('today', { exact: true }).first()).toBeVisible()

  await page.reload()
  await expect(main(page).getByText('today', { exact: true }).first()).toBeVisible()
})

test('a history entry is removed from its sheet, and the toast brings it back', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await water(page)
  await openHistory(page)
  await expect(entries(page)).toHaveCount(1)

  await removeEntry(page, 'Water')
  await expect(page.getByText(/^Nothing yet\./)).toBeVisible()
  await expect(page.getByText('Watering removed')).toBeVisible()

  await toastButton(page, 'Undo').click()
  await expect(main(page).getByText('Watered today')).toBeVisible()

  // As a copy: a tombstone may be on the other device already, and wins there.
  const stored = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('florarithm')
      request.onsuccess = () => resolve(request.result)
    })
    const all = await new Promise<{ id: string; deleted?: boolean }[]>((resolve) => {
      const request = database.transaction('events').objectStore('events').getAll()
      request.onsuccess = () => resolve(request.result)
    })
    database.close()
    return all
  })
  expect(stored).toHaveLength(2)
  expect(stored.filter((event) => event.deleted)).toHaveLength(1)

  await page.reload()
  await expect(main(page).getByText('Watered today')).toBeVisible()
})

test('a removed photograph comes back with its picture, and as the picture of the plant', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await addPhoto(page, png(1200, 1600))
  const photo = page.getByRole('img', { name: /Was, photographed/ })
  await expect(photo).toBeVisible()

  await removeEntry(page, 'Photo')
  await expect(photo).toBeHidden()
  await toastButton(page, 'Undo').click()
  await expect(photo).toBeVisible()

  await page.reload()
  await expect.poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
})

test('a row in the history hides nothing: a press anywhere on it opens the entry', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await water(page)
  await openHistory(page)

  const row = entries(page).first()
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const box = await row.boundingBox()
  if (!box) throw new Error('no row to press')
  for (const inset of [4, 60, box.width - 4]) {
    await page.mouse.click(box.x + box.width - inset, box.y + box.height / 2)
    await expect(page.getByRole('dialog', { name: 'Water' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }

  await row.press('Enter')
  await page.getByRole('dialog').getByRole('button', { name: 'Remove from the history' }).press('Enter')
  await expect(page.getByText(/^Nothing yet\./)).toBeVisible()
})

test('the last watering, removed as a slip, can be put back', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await water(page)
  await main(page).getByRole('button', { name: /^Last watered/ }).click()
  await page.getByRole('button', { name: 'It was not watered then, remove it' }).click()
  await expect(main(page).getByText('Watered today')).toHaveCount(0)
  await toastButton(page, 'Undo').click()
  await expect(main(page).getByText('Watered today')).toBeVisible()
})

test('settling in: skipping it and making it longer are both a press back', async ({ page }) => {
  const code = await addPlant(page, 'Alocasia azlanii', 'Kiem')
  await page.goto(`#edit/${code}/came`)
  await page.getByRole('checkbox', { name: 'From tissue culture' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  // Written once the sheet is gone; loading the page before that loses it.
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.goto(`#p=${code}`)
  const skip = main(page).getByRole('button', { name: 'Already used to the air', exact: true })
  await skip.click()
  await expect(skip).toHaveCount(0)
  await toastButton(page, 'Undo').click()
  await expect(skip).toBeVisible()

  await openLogSheet(page)
  await pick(page, 'Repot')
  await page.getByRole('radio', { name: 'Passive hydro' }).click()
  await page.getByRole('checkbox', { name: 'Settle into pon' }).click()
  await page.getByRole('button', { name: 'Save repot' }).click()
  await expect(main(page).getByText('day 1 of 42')).toBeVisible()
  const longer = main(page).getByRole('button', { name: '2 weeks longer' })
  await longer.click()
  await expect(main(page).getByText('day 1 of 56')).toBeVisible()
  await toastButton(page, 'Undo').click()
  await expect(main(page).getByText('day 1 of 42')).toBeVisible()
  await expect(longer).toBeVisible()
})

test('a room put away by mistake is back from the toast', async ({ page }) => {
  await addPlant(page, 'Hoya carnosa', 'Was', 'Bedroom')
  await page.goto('#settings/places')
  await main(page).getByRole('button', { name: /Bedroom/ }).click()
  await page.getByRole('button', { name: 'Put away' }).click()
  await expect(page.getByText('Bedroom is put away')).toBeVisible()
  // It keeps its line, marked, since old entries still name it.
  const row = main(page).getByRole('button', { name: /Bedroom/ })
  await expect(row).toContainText('put away')
  await toastButton(page, 'Undo').click()
  await expect(row).toContainText('1 plant')
})

test('a note closed before it was saved is a press away, with every word', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await openLogSheet(page)
  await attachPhoto(page, 'leaf.png')
  await pick(page, 'Note')
  const field = page.getByRole('dialog').getByRole('textbox', { name: 'Note' })
  await field.fill('A bronze edge')

  // Another look at the shelf does not cost the words.
  await pick(page, 'Bloom')
  await pick(page, 'Note')
  await expect(field).toHaveValue('A bronze edge')

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Your note was not saved')).toBeVisible()

  // Also from another screen, since the toast goes along.
  await page.goto('#collection')
  await toastButton(page, 'Keep writing').click()
  await expect(field).toHaveValue('A bronze edge')
  await expect(page.getByAltText('The photo you picked')).toBeVisible()
  await expect
    .poll(() => page.getByAltText('The photo you picked').evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Save note' }).click()
  await expect(entries(page).filter({ hasText: 'A bronze edge' })).toHaveCount(1)
  await expect(page.getByText('Your note was not saved')).toHaveCount(0)

  // Opened and closed untouched, there is nothing to say.
  await entries(page).filter({ hasText: 'A bronze edge' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Edit note' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Your note was not saved')).toHaveCount(0)

  // A change to it is worth as much as a new one.
  await entries(page).filter({ hasText: 'A bronze edge' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Edit note' }).click()
  await field.fill('A bronze edge, and a second leaf')
  await page.keyboard.press('Escape')
  await toastButton(page, 'Keep writing').click()
  await expect(field).toHaveValue('A bronze edge, and a second leaf')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(entries(page).filter({ hasText: 'a second leaf' })).toHaveCount(1)
})

test('on a phone the rooms fold once the last one is watered, and not before', async ({ page }) => {
  test.skip(!isPhone(page), 'on a desktop the rooms are a list already')
  await addPlant(page, 'Monstera deliciosa', 'Kaas', 'Living room')
  await addPlant(page, 'Hoya carnosa', 'Nore', 'Bedroom')
  await page.goto('#today')

  await main(page).getByRole('button', { name: 'Water Kaas' }).and(page.locator('.grasp:not([aria-pressed])')).click()
  await expect(onShelf(page, 'Kaas')).toHaveAttribute('aria-pressed', 'true')
  // A can is still standing, so nothing may move.
  await page.waitForTimeout(5500)
  await expect(onShelf(page, 'Kaas')).toBeVisible()

  await onShelf(page, 'Nore').click()
  await expect(page.getByRole('heading', { name: 'All watered' })).toBeVisible()
  await expect(onShelf(page, 'Kaas')).toHaveCount(0, { timeout: 8000 })
  await expect(onShelf(page, 'Nore')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Bedroom.*Watered/ })).toBeVisible()

  // Taken back, that shelf stands again with its can; the other stays folded.
  await page.getByRole('button', { name: 'Undo the water in Bedroom' }).click()
  await expect(onShelf(page, 'Nore')).toHaveAttribute('aria-pressed', 'false')
  await expect(onShelf(page, 'Kaas')).toHaveCount(0)

  // Opened again later, a room that is done is folded from the start.
  await page.reload()
  await expect(onShelf(page, 'Nore')).toBeVisible()
  await expect(onShelf(page, 'Kaas')).toHaveCount(0)
})

test('beside the list a room that is done closes, and the next thirsty one opens', async ({ page }) => {
  test.skip(isPhone(page), 'a phone folds its rooms in place')
  await addPlant(page, 'Monstera deliciosa', 'Kaas', 'Living room')
  await addPlant(page, 'Hoya carnosa', 'Nore', 'Bedroom')
  // The waits are skipped over, not sat out: together they are half a minute.
  await page.clock.install()
  await page.goto('#today')
  await main(page).getByRole('link', { name: /^Living room/ }).click()

  const undoLiving = page.getByRole('button', { name: 'Undo the water in Living room' })
  const room = (name: string) => main(page).getByRole('heading', { level: 2, name })
  await onShelf(page, 'Kaas').click()
  await expect(onShelf(page, 'Kaas')).toHaveAttribute('aria-pressed', 'true')

  // Not while the mouse is moving.
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward(2500)
    await page.mouse.move(600 + i * 5, 500)
  }
  await expect(room('Living room')).toBeVisible()

  // Then the round goes on by itself.
  await page.clock.fastForward(5000)
  await expect(room('Bedroom')).toBeVisible()
  await expect(page).not.toHaveURL(/#today$/)
  await expect(undoLiving).toBeVisible()

  // Opened again it stays open, until the page is loaded anew.
  await main(page).getByRole('link', { name: /^Living room.*Watered/ }).click()
  // It has had its water, and does not drink a second time.
  await expect(onShelf(page, 'Kaas')).toBeVisible()
  await expect(page.locator('[data-pouring]')).toHaveCount(0)
  await page.clock.fastForward(6000)
  await expect(room('Living room')).toBeVisible()
  await page.reload()
  await expect(room('Bedroom')).toBeVisible()

  // Water taken back brings it back among the thirsty, and leaves you here.
  await undoLiving.click()
  await expect(page.getByRole('heading', { name: '2 plants need water' })).toBeVisible()
  await expect(room('Bedroom')).toBeVisible()

  // With nobody left, who is next.
  await main(page).getByRole('button', { name: 'Water Kaas' }).click()
  await onShelf(page, 'Nore').click()
  await expect(page.getByRole('heading', { name: 'All watered' })).toBeVisible()
  await page.clock.fastForward(5000)
  await expect(page.getByRole('heading', { name: 'Next in line' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Bedroom.*Watered/ })).toBeVisible()
})

test('deleting a plant forever tombstones it rather than erasing it outright', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Weg')
  await page.goto(`#p=${code}`)
  await water(page)

  // At the foot of the plant's page, on its own: never one slip from a Save.
  await page.goto(`#p=${code}`)
  await page.getByRole('button', { name: 'Delete this plant' }).click()
  // A native confirm() is a silent no-op in an installed, standalone PWA on
  // iOS, so the confirmation is an in-app sheet rather than window.confirm.
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()

  // Gone from the collection...
  await expect(page.getByRole('heading', { name: 'Collection' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No plants yet' })).toBeVisible()

  // ...and its old code reads exactly like one that never existed, not a
  // crash or a page that half-shows the deleted record.
  await page.goto(`#p=${code}`)
  await expect(page.getByText('No plant with this code')).toBeVisible()
})

test('a cross is written on the species line, and a × is what makes it one', async ({ page }) => {
  await writeNew(page)
  await page.getByLabel('Genus').fill('Anthurium')

  // No switch. Typing a plain x is what the keyboard offers; the line makes it
  // a ×, and the × makes the line a cross.
  await page.getByLabel('Species', { exact: true }).fill('papillilaminum x crystallinum')
  await expect(page.getByLabel('Cross', { exact: true })).toHaveValue('papillilaminum × crystallinum')

  await page.getByLabel('Name', { exact: true }).fill('Vlek')
  await choosePlace(page, 'Living room')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()

  // No quotes anywhere: nobody registered this variety.
  await expect(page.getByText('Anthurium papillilaminum × crystallinum')).toBeVisible()

  // And it is findable by the parent, typed with the character on the keyboard.
  await page.goto('#collection')
  await page.getByPlaceholder('Name, species, place or system').fill('papillilaminum x cry')
  await expect(page.getByRole('link', { name: /Vlek/ })).toBeVisible()
})

test('a cutting starts as what its parent is, under the next name in the line', async ({ page }) => {
  const parent = await addPlant(page, 'Monstera deliciosa', 'Fluweel', 'Kitchen')

  await page.goto(`#new/from/${parent}`)
  // What it is and the next name in the line, filled in already.
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: 'A cutting of Fluweel' })).toBeVisible()
  await expect(sheet.getByText('Monstera deliciosa')).toBeVisible()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Fluweel II')
  // Where it lives is not the parent's: a cutting roots somewhere of its own.
  await expect(sheet.getByRole('button', { name: /^Place/ })).toContainText('Choose')
  await sheet.getByRole('radio', { name: 'Seed' }).click()
  await expect(sheet.getByRole('heading', { name: 'A seedling of Fluweel' })).toBeVisible()

  // Still open to be corrected: a sport is not quite its mother.
  await sheet.getByRole('button', { name: 'Change' }).click()
  await expect(page.getByLabel('Genus', { exact: true })).toHaveValue('Monstera')
  await page.getByLabel('Cultivar', { exact: true }).fill('Sport')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Fluweel II')).toBeVisible()
  await expect(main(page).getByRole('link', { name: /Fluweel(?! II)/ })).toBeVisible()
})

test('a plant is given its parent from its own Family card', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Fluweel', 'Kitchen')
  const child = await addPlant(page, 'Monstera deliciosa', 'Kaas', 'Kitchen')

  await page.goto(`#p=${child}`)
  await page.getByRole('button', { name: /^Add parent/ }).click()
  await page.getByLabel('Propagated from').click()
  await page.getByRole('option', { name: /Fluweel/ }).click()
  await page.getByRole('radio', { name: 'Division' }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(main(page).getByRole('link', { name: /Fluweel/ })).toBeVisible()
  await expect(main(page).getByRole('button', { name: 'Change parent' })).toBeVisible()

  // And from the parent's own page it stands beside it, as what it is.
  await main(page).getByRole('link', { name: /Fluweel/ }).click()
  await expect(main(page).getByRole('link', { name: /Kaas/ })).toContainText('division')
})

test('a plant page propagates from the log sheet and from its family', async ({ page }) => {
  const parent = await addPlant(page, 'Alocasia zebrina', 'Marla')

  // From the sheet: you have just taken one, and that is where you are.
  await openLogSheet(page)
  await pick(page, 'Propagate')
  await page.getByRole('button', { name: 'Add the new plant' }).click()
  await expect(page).toHaveURL(new RegExp(`#new/from/${parent}$`))
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Marla II')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Marla II')).toBeVisible()

  // From its family: the jar at the end of the shelf, with the next one
  // already named.
  await page.goto(`#p=${parent}`)
  const next = page.getByRole('link', { name: /Propagate/ })
  await expect(next).toContainText('Marla III')
  await next.click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Marla III')
})

test('a repot can move the plant into another system', async ({ page }) => {
  const code = await addPlant(page, 'Philodendron gloriosum', 'Glory')

  await openLogSheet(page)
  await pick(page, 'Repot')
  await page.getByRole('radio', { name: 'Soil' }).click()
  await page.getByRole('button', { name: 'Save repot' }).click()

  await entries(page).filter({ hasText: 'Repot' }).click()
  await expect(page.getByRole('dialog').getByText('Hydro to soil')).toBeVisible()

  // The plant itself is in soil now, not just the entry that says so.
  await page.goto(`#edit/${code}/lives`)
  await expect(page.getByRole('dialog').getByRole('radio', { name: 'Soil' })).toBeChecked()
})

test('off soil into passive hydro, the weeks of water from the top are ticked for you', async ({
  page,
}) => {
  const code = await addPlant(page, 'Philodendron gloriosum', 'Glory')

  // Into soil first: from hydro, nothing to settle into.
  await openLogSheet(page)
  await pick(page, 'Repot')
  const intoPon = page.getByRole('checkbox', { name: 'Settle into pon' })
  await page.getByRole('radio', { name: 'Soil' }).click()
  await expect(intoPon).toHaveAttribute('aria-checked', 'false')
  await saveRepot(page)

  // Then off soil into passive hydro: ticked, and unticked again if it goes back.
  await page.goto(`#p=${code}`)
  await openLogSheet(page)
  await pick(page, 'Repot')
  await page.getByRole('radio', { name: 'Passive hydro' }).click()
  await expect(intoPon).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('radio', { name: 'Soil' }).click()
  await expect(intoPon).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('radio', { name: 'Passive hydro' }).click()
  await saveRepot(page)

  await page.goto(`#p=${code}`)
  await expect(main(page).getByText('Water from the top')).toBeVisible()

  // Back out of pon before the weeks are up: Stop early ends them.
  await main(page).getByRole('button', { name: 'Stop early' }).click()
  await expect(main(page).getByText('Water from the top')).toBeHidden()

  // One press under another link: a slip is a press back.
  await toastButton(page, 'Undo').click()
  await expect(main(page).getByText('Water from the top')).toBeVisible()
})

test('genus, species and cultivar are offered back off the collection', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Fluweel')
  await addPlant(page, 'Alocasia zebrina', 'Streep')

  await writeNew(page)
  /** What the field's list opens on, by the serif line of each row. */
  const offered = async (field: string) => {
    await page.getByLabel(field, { exact: true }).focus()
    const options = page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option')
    const names = await options.evaluateAll((rows) =>
      rows.map((row) => row.querySelector('span > span')?.textContent ?? ''),
    )
    await page.keyboard.press('Escape')
    return names
  }

  expect(await offered('Genus')).toEqual(['Alocasia', 'Monstera'])
  // Nothing to narrow to yet, so no species are offered at random.
  expect(await offered('Species')).toEqual([])

  // Typed in lower case, it still finds the genus's own species.
  await page.getByLabel('Genus').fill('monstera')
  await page.keyboard.press('Escape')
  expect(await offered('Species')).toEqual(['deliciosa'])
})

test('a cross is read back as a cross, and taking the × out makes it a species', async ({ page }) => {
  await writeNew(page)
  await page.getByLabel('Genus').fill('Anthurium')
  await page.getByLabel('Species', { exact: true }).fill('warocqueanum × papillilaminum')
  await page.getByLabel('Name', { exact: true }).fill('Koningin')
  await choosePlace(page, 'Living room')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Koningin')).toBeVisible()

  const code = new URL(page.url()).hash.replace('#p=', '')
  await page.goto(`#edit/${code}`)

  // Nothing stores whether it is a cross — the line is read back off the record.
  const line = page.getByLabel('Cross', { exact: true })
  await expect(line).toHaveValue('warocqueanum × papillilaminum')

  // Without a × it is a species, and the cross is gone rather than hidden.
  await line.fill('warocqueanum')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(plate(page, 'Koningin')).toBeVisible()
  await expect(page.getByText('Anthurium warocqueanum').first()).toBeVisible()
  await expect(page.getByText('papillilaminum')).toHaveCount(0)
})

test('promoting a wish keeps its code and its history', async ({ page }) => {
  await writeNew(page, '#new/wish')
  await page.getByLabel('Genus').fill('Philodendron')
  await page.getByLabel('Species', { exact: true }).fill('spiritus-sancti')
  await page.getByLabel('Why this one?').fill('One day')
  // A wish has no name of its own, so there is nowhere to type one.
  await expect(page.getByLabel('Name', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Put it in the rack' }).click()

  // It hangs in the rack, as number 1, with the reason beside it.
  await expect(page.getByRole('heading', { name: 'Wishlist' })).toBeVisible()
  await expect(main(page).getByText('One day')).toBeVisible()
  const code = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('florarithm')
        open.onsuccess = () => {
          const read = open.result.transaction('plants').objectStore('plants').getAllKeys()
          read.onsuccess = () => resolve(String(read.result[0]))
        }
      }),
  )
  expect(code).toMatch(/^[A-Z0-9]{3}-[0-9A-F]{4}$/)

  await main(page).getByRole('button', { name: 'Philodendron spiritus-sancti', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('It would be your first Philodendron.')).toBeVisible()
  await page.getByRole('button', { name: 'I have it now' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Ranker')
  await choosePlace(page, 'Kitchen')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()

  // The care facts only exist for a plant you actually have.
  await expect(main(page).getByText('Last watered')).toBeVisible()
  // Same record, same code: a promotion is one flag, not a new plant.
  await expect(page).toHaveURL(new RegExp(`#p=${code}$`))
  await expect(plate(page, 'Ranker')).toBeVisible()
  // Why it was wanted went along, into its history.
  await expect(main(page).getByText('One day')).toBeVisible()
  await page.goto('#wishlist')
  await expect(page.getByRole('heading', { name: 'Which plant would you love to have?' })).toBeVisible()
})

/** Hang wishes in the rack, in this order. */
async function hangWishes(page: Page, genera: readonly string[]) {
  for (const genus of genera) {
    await writeNew(page, '#new/wish')
    await page.getByLabel('Genus').fill(genus)
    await page.getByRole('button', { name: 'Put it in the rack' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(packets(page).filter({ hasText: genus })).toBeVisible()
  }
}

/** The packets in the rack, and what each is, first to last. */
const packets = (page: Page) => main(page).locator('.slot-press')
const rack = (page: Page) =>
  packets(page).evaluateAll((all) => all.map((each) => each.getAttribute('aria-label')))

test('the rack is put in order with the arrow keys, by dragging and from the packet', async ({ page }) => {
  await hangWishes(page, ['Hoya', 'Monstera', 'Alocasia', 'Calathea'])
  expect(await rack(page)).toEqual(['Hoya', 'Monstera', 'Alocasia', 'Calathea'])

  // The number goes along with the packet, so pressing on moves it on.
  await page.getByRole('button', { name: /^Alocasia, number 3 of 4/ }).focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => rack(page)).toEqual(['Alocasia', 'Hoya', 'Monstera', 'Calathea'])
  await expect(page.getByRole('button', { name: /^Alocasia, number 1 of 4/ })).toBeFocused()

  // Dragged by its number, to the place of another.
  const grip = page.getByRole('button', { name: /^Calathea, number 4/ })
  await grip.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const from = (await grip.boundingBox())!
  const to = (await packets(page).nth(1).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 10, from.y - 10, { steps: 3 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 10, { steps: 6 })
  await expect(page.locator('.packet-carried')).toBeVisible()
  await page.mouse.up()
  await expect.poll(() => rack(page)).toEqual(['Alocasia', 'Calathea', 'Hoya', 'Monstera'])

  // From the packet: one place at a time, or straight to the front.
  await packets(page).nth(3).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Want it more' }).click()
  await expect.poll(() => rack(page)).toEqual(['Alocasia', 'Calathea', 'Monstera', 'Hoya'])
  await sheet.getByRole('button', { name: 'Make it number 1' }).click()
  await expect.poll(() => rack(page)).toEqual(['Monstera', 'Alocasia', 'Calathea', 'Hoya'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => rack(page)).toEqual(['Alocasia', 'Calathea', 'Monstera', 'Hoya'])

  await page.reload()
  await expect.poll(() => rack(page)).toEqual(['Alocasia', 'Calathea', 'Monstera', 'Hoya'])
})

test('under a mouse a small packet turns over, and says why you want it', async ({ page }, testInfo) => {
  await page.goto('#wishlist')
  await page.getByRole('heading', { name: 'Which plant would you love to have?' }).waitFor()
  await page.evaluate(async () => {
    const wish = (code: string, wishRank: number, genus: string, name: string, wishNote: string) => ({
      code, name, genus, species: '', cross: '', cultivar: '', variegation: '',
      locationId: null, system: 'soil', potSize: null, mediumId: null,
      origin: { type: null, from: '', date: null, price: null }, parent: null,
      status: 'active', wish: true, wishNote, wishRank,
      createdAt: '2025-09-02T12:00:00.000Z', updatedAt: '2025-09-02T12:00:00.000Z',
    })
    const long = 'It crawls instead of climbs, so it could have the long low planter by the window. '.repeat(4)
    const plants = [
      wish('HOY-0001', 1, 'Hoya', 'Hoya', ''),
      wish('ANT-0001', 2, 'Anthurium', 'Anthurium', 'Those long velvet leaves. Saw one a metre tall in Leiden.'),
      wish('PIL-0001', 3, 'Pilea', 'Pilea', ''),
      wish('PHI-0001', 4, 'Philodendron', 'Philodendron', long),
      wish('XXX-0001', 5, '', 'Tall one', ''),
      { ...wish('ANT-0002', 6, 'Anthurium', 'Vlam', ''), wish: false },
    ]
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('florarithm')
      open.onsuccess = () => {
        const transaction = open.result.transaction(['plants'], 'readwrite')
        for (const one of plants) transaction.objectStore('plants').put(one)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      }
      open.onerror = () => reject(open.error)
    })
  })
  await page.reload()
  await expect(packets(page)).toHaveCount(5)

  // Said whole to who does not see it, on a phone as well.
  await expect(packets(page).nth(1)).toHaveAccessibleDescription(
    'Those long velvet leaves. Saw one a metre tall in Leiden. You have 1 Anthurium. On the list since 2 September 2025.',
  )

  const backs = main(page).locator('.packet-back')
  if (testInfo.project.name !== 'desktop') {
    await expect(backs).toHaveCount(0)
    return
  }
  // Not number 1, which has it beside it, and not the one with nothing to say.
  await expect(backs).toHaveCount(3)
  await expect(backs.nth(0)).toContainText('02 SEP 2025')
  await expect(backs.nth(0).locator('.back-note-led > :first-child')).toHaveText('Those long velvet leaves.')
  await expect(backs.nth(0).locator('.back-own')).toHaveText('You have 1 Anthurium')
  await expect(backs.nth(1)).toContainText('It would be your')
  await expect(backs.nth(2).locator('.back-note-long')).toHaveText(/…$/)
  await expect(backs.nth(2).locator('.back-own')).toHaveCount(0)

  const leaf = packets(page).nth(1).locator('.packet-leaf')
  const turned = () => leaf.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11 < 0)
  expect(await turned()).toBe(false)
  await packets(page).nth(1).hover()
  await expect.poll(turned).toBe(true)
  await packets(page).nth(1).click()
  await expect(page.getByRole('dialog').getByText('Saw one a metre tall in Leiden.')).toBeVisible()
})

test('a wish taken off the list can be put back where it hung', async ({ page }) => {
  await hangWishes(page, ['Hoya', 'Monstera'])

  await packets(page).first().click()
  await page.getByRole('button', { name: 'Remove this wish' }).click()
  await expect.poll(() => rack(page)).toEqual(['Monstera'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => rack(page)).toEqual(['Hoya', 'Monstera'])

  await page.reload()
  await expect.poll(() => rack(page)).toEqual(['Hoya', 'Monstera'])
})

test('a wish can go to the front as it is made, and is corrected on its packet', async ({ page }) => {
  await hangWishes(page, ['Hoya'])
  await writeNew(page, '#new/wish')
  await page.getByLabel('Genus').fill('Monstera')
  await page.getByRole('radio', { name: 'Number 1' }).click()
  await page.getByRole('button', { name: 'Put it in the rack' }).click()
  await expect.poll(() => rack(page)).toEqual(['Monstera', 'Hoya'])

  await packets(page).first().click()
  await page.getByRole('button', { name: 'Write down why you want it' }).click()
  await page.getByLabel('Why this one?').fill('For the big window')
  await page.getByRole('button', { name: /^Variegation/ }).click()
  await page.getByRole('radio', { name: 'albo' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  // Back at the packet, which now says so.
  const sheet = page.getByRole('dialog', { name: 'Monstera albo' })
  await expect(sheet.getByText('For the big window')).toBeVisible()
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(main(page).getByText('For the big window')).toBeVisible()
})

test('a link to a wish opens its packet, and closing it leaves you at the rack', async ({ page }) => {
  await hangWishes(page, ['Hoya'])
  await packets(page).first().waitFor()
  const code = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('florarithm')
        open.onsuccess = () => {
          const read = open.result.transaction('plants').objectStore('plants').getAllKeys()
          read.onsuccess = () => resolve(String(read.result[0]))
        }
      }),
  )
  await page.goto(`#p=${code}`)
  await expect(page.getByRole('dialog').getByRole('button', { name: 'I have it now' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#wishlist/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('New finds what you have by any part of its name, and fills in the rest', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruyère', 'Kitchen')
  await hangWishes(page, ['Hoya'])

  await page.goto('#new')
  const search = page.getByLabel('Genus, species or cultivar')
  await expect(search).toBeFocused()
  const found = page.getByRole('list', { name: 'Plants found' }).getByRole('button')
  await search.fill('hoy')
  await expect(found).toContainText(['On your wishlist, number 1'])
  await search.fill('delic')
  await expect(found).toHaveCount(1)
  await expect(found).toContainText('You have one, Gruyère')
  await search.press('Enter')

  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: 'Monstera deliciosa' })).toBeVisible()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')
  await page.getByLabel('Name', { exact: true }).fill('Kaas')
  await choosePlace(page, 'Kitchen')
  await page.getByRole('button', { name: 'Put it on the shelf' }).click()
  await expect(plate(page, 'Kaas')).toBeVisible()
})

test('what was typed into the search goes along when you write it yourself', async ({ page }) => {
  await page.goto('#new')
  await page.getByLabel('Genus, species or cultivar').fill("anthurium papillilaminum x crystallinum 'Dark Mama'")
  await page.getByRole('button', { name: 'Not in the list? Write it yourself' }).click()
  await expect(page.getByLabel('Genus', { exact: true })).toHaveValue('Anthurium')
  await expect(page.getByLabel('Cross', { exact: true })).toHaveValue('papillilaminum × crystallinum')
  await expect(page.getByLabel('Cultivar', { exact: true })).toHaveValue('Dark Mama')
})

test('where it came from is written on the page, in its own sheet, once the plant exists', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // New asked only for what a plant needs to exist; the page says what is not
  // written down yet, where it will be read.
  await page.getByRole('button', { name: 'Edit where it came from' }).click()
  const from = page.getByLabel('From whom', { exact: true })
  await from.fill('Anna')
  await from.press('Tab')
  // Trade and gift are said; bought is what choosing nothing means.
  await page.getByRole('radio', { name: 'Gift' }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(main(page).getByText('Anna, gift')).toBeVisible()
})

test('a place typed once is a wall to pick the next time', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Kolos', 'Hallway · floor')

  await writeNew(page)
  const row = page.getByRole('dialog').getByRole('button', { name: /^Place/ })
  await row.click()
  await page.getByRole('radio', { name: 'Hallway · floor' }).click()
  // Picking one closes the list, and the row says which it is.
  await expect(row).toContainText('Hallway · floor')
  await expect(page.getByRole('radio', { name: 'New place' })).toHaveCount(0)

  // Another is written in the same place.
  await row.click()
  await page.getByRole('radio', { name: 'New place' }).click()
  await page.getByLabel('Name of the place').fill('Balkon')
  await expect(row).toContainText('Balkon')
})

test('a plant you have fills in what it is, and only that', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruyère', 'Kitchen')

  await writeNew(page)
  await page.getByLabel('Genus').fill('Mon')
  await page.getByRole('option', { name: /Gruyère/ }).click()

  await expect(page.getByLabel('Genus')).toHaveValue('Monstera')
  await expect(page.getByLabel('Species', { exact: true })).toHaveValue('deliciosa')
  // Where it lives is the new plant's own, and so is its name.
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Place/ })).toContainText('Choose')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('')

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Genus')).toHaveValue('Mon')
  await expect(page.getByLabel('Species', { exact: true })).toHaveValue('')
})

test('a place picked from the search becomes a filter', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruyère', 'Kitchen')
  await addPlant(page, 'Alocasia zebrina', 'Kitchenette', 'Bedroom')

  await page.goto('#collection')
  const search = page.getByLabel('Search the collection')
  // Typed, "Kitch" finds both: one stands there, one is called that.
  await search.fill('Kitch')
  await expect(main(page).getByRole('link', { name: /Kitchenette/ })).toBeVisible()

  // Picked, it means the room.
  await page.getByRole('option', { name: /Kitchen\s*Place/ }).click()
  await expect(search).toHaveValue('')
  await expect(main(page).getByRole('link', { name: /Gruyère/ })).toBeVisible()
  await expect(main(page).getByRole('link', { name: /Kitchenette/ })).toBeHidden()

  await page.getByRole('button', { name: 'Stop showing only Kitchen' }).click()
  await expect(main(page).getByRole('link', { name: /Kitchenette/ })).toBeVisible()
})

test('the collection searches on name, species, code and place', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruyère', 'Living room')
  const code = await addPlant(page, 'Alocasia zebrina', 'Drakenkop', 'Bedroom')

  await page.goto('#collection')
  const search = page.getByLabel('Search the collection')

  await search.fill('zebrina')
  await expect(page.getByRole('link', { name: /Drakenkop/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Gruyère/ })).toBeHidden()

  await search.fill('Living')
  await expect(page.getByRole('link', { name: /Gruyère/ })).toBeVisible()

  await search.fill(code)
  await expect(page.getByRole('link', { name: /Drakenkop/ })).toBeVisible()
})

test('a system picked from the search becomes a filter, like a place', async ({ page }) => {
  await addPlant(page, 'Alocasia zebrina', 'Zebra', 'Bedroom')
  const gruyere = await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')

  // Both start in hydro, the form's default; one moves to soil, written
  // straight to the record — this is about the search, not the form.
  await page.evaluate(async (code) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('florarithm')
      open.onsuccess = () => {
        const store = open.result.transaction('plants', 'readwrite').objectStore('plants')
        const read = store.get(code)
        read.onsuccess = () => {
          const write = store.put({ ...read.result, system: 'soil' })
          write.onsuccess = () => resolve()
          write.onerror = () => reject(write.error)
        }
      }
      open.onerror = () => reject(open.error)
    })
  }, gruyere)

  await page.goto('#collection')
  await page.reload()
  const search = page.getByLabel('Search the collection')
  await search.fill('hyd')
  await page.getByRole('option', { name: /Hydro\s*System/ }).click()
  await expect(search).toHaveValue('')
  await expect(main(page).getByRole('link', { name: /Zebra/ })).toBeVisible()
  await expect(main(page).getByRole('link', { name: /Gruy\u00e8re/ })).toBeHidden()

  await page.getByRole('button', { name: 'Stop showing only Hydro' }).click()
  await expect(main(page).getByRole('link', { name: /Gruy\u00e8re/ })).toBeVisible()

  // No switch and no chips beside the search: the search is the only control.
  await expect(page.getByRole('button', { name: 'A\u2013Z' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Soil' })).toHaveCount(0)
})

test('the collection cuts itself into genera, and sweeps up the tail', async ({ page }) => {
  await addPlant(page, 'Anthurium papillilaminum \u00d7 crystallinum', 'Inkt', 'Study')
  await addPlant(page, 'Anthurium clarinervium', 'Fluweel', 'Living room')
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')

  await page.goto('#collection')

  // Two of a genus is a run, and the drawer label says it once for the whole
  // run \u2014 so the row underneath drops the genus and shows the epithet alone.
  await expect(main(page).getByRole('heading', { name: /^Anthurium/ })).toBeVisible()
  const fluweel = main(page).getByRole('link', { name: /Fluweel/ })
  await expect(fluweel).toContainText('clarinervium')
  await expect(fluweel).not.toContainText('Anthurium clarinervium')

  // Inside the run the epithet leads, not the name: clarinervium before
  // papillilaminum, though Inkt was added first and sorts first by name.
  const run = await main(page)
    .getByRole('link')
    .filter({ hasText: /Fluweel|Inkt/ })
    .allInnerTexts()
  expect(run[0]).toContain('Fluweel')

  // A genus of one has a shelf of its own like any other, so its label says
  // the genus and the plant only what kind of it.
  await expect(main(page).getByRole('heading', { name: 'Monstera' })).toBeVisible()
  await expect(main(page).getByRole('link', { name: /Gruy\u00e8re/ })).toContainText('deliciosa')

  // Nothing above a plant is saying where it stands, so it says so itself.
  await expect(fluweel).toContainText('Living room')
})

/** A plant on Today: pressing it waters it, and a second press takes it back. */
function onShelf(page: Page, name: string): Locator {
  // By its state, since a shelf's can has the same name when one plant is left.
  return main(page).getByRole('button', { name: `Water ${name}` }).and(page.locator('[aria-pressed]'))
}

test('Today is the rooms with water owed, and a room is one press away', async ({ page, isMobile }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')
  await addPlant(page, 'Alocasia zebrina', 'Zebra', 'Bedroom')

  await page.goto('#today')
  await expect(page.getByRole('heading', { name: '2 plants need water' })).toBeVisible()
  const living = main(page).getByRole('link', { name: /^Living room/ })
  await expect(living).toContainText('Not watered yet')

  await living.click()
  // Beside the list of rooms it stands under the day's own title.
  await expect(page.getByRole('heading', { name: 'Living room', level: isMobile ? 1 : 2 })).toBeVisible()
  await expect(onShelf(page, 'Gruy\u00e8re')).toBeVisible()
  await expect(onShelf(page, 'Zebra')).toHaveCount(0)

  // Into a plant and back, it is still the round in hand.
  await main(page).getByRole('button', { name: 'About Gruy\u00e8re' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Open plant page' }).click()
  await expect(plate(page, 'Gruy\u00e8re')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Living room', level: isMobile ? 1 : 2 })).toBeVisible()
  await expect(onShelf(page, 'Gruy\u00e8re')).toBeVisible()
})

test('a search on the collection is still there after opening a plant', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')

  await page.goto('#collection')
  await page.getByRole('combobox', { name: 'Search the collection' }).fill('Gruy')
  // The suggestions put away, the way reading on past them does.
  await page.keyboard.press('Escape')
  await main(page).getByRole('link', { name: /Gruy\u00e8re/ }).click()
  await expect(plate(page, 'Gruy\u00e8re')).toBeVisible()
  await page.goBack()

  await expect(page.getByRole('combobox', { name: 'Search the collection' })).toHaveValue(
    'Gruy',
  )
})

test('a first is said when it happens, and stands on the milestones page', async ({ page }) => {
  await addPlant(page, 'Anthurium warocqueanum', 'Fluweel')
  // The first year: since when, and not yet a rosette.
  await expect(page.getByText(/^Here since/)).toBeAttached()

  await openLogSheet(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Save new leaf' }).click()
  await expect(page.getByText('That is the first new leaf in the collection')).toBeVisible()
  await expect(page.getByText('Written down')).toHaveCount(0)
  await page.getByRole('link', { name: 'See it' }).click()

  await expect(page.getByRole('heading', { name: 'Milestones', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'First new leaf' })).toBeVisible()
  await expect(page.getByText('The first plant')).toBeVisible()
})

test('a plant watered on its own page is watered on Today', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Nore', 'Living room')
  await addPlant(page, 'Hoya linearis', 'Olga', 'Living room')

  await page.goto('#today')
  await expect(onShelf(page, 'Nore')).toHaveAttribute('aria-pressed', 'false')

  await page.goto(`#p=${code}`)
  await water(page)
  await expect(main(page).getByText('Watered today')).toBeVisible()

  // It keeps its place on the shelf, in shadow.
  await page.goto('#today')
  await expect(onShelf(page, 'Nore')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: '1 plant needs water' })).toBeVisible()
})

/** The round itself: one plant, one room, and either of them taken back. */
test('watering from Today is a press on the plant or on its can, and can be taken back', async ({
  page,
}) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')
  await addPlant(page, 'Hoya carnosa', 'Nore', 'Bedroom')
  await addPlant(page, 'Alocasia zebrina', 'Zebra', 'Living room')
  await page.goto('#today')

  const gruyere = onShelf(page, 'Gruy\u00e8re')
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')

  // It is a real entry, still there on the next visit.
  await page.reload()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')

  // Pressed again, it is taken back.
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')

  // The whole room in one press, and only that room: a phone has a can on
  // each shelf, and the open room beside the list has a plank at its foot.
  const all = isPhone(page)
    ? main(page).getByRole('button', { name: 'Water all 2 in Living room' })
    : main(page).getByRole('button', { name: 'Water 2', exact: true })
  await all.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')
  await expect(onShelf(page, 'Zebra')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: '1 plant needs water' })).toBeVisible()

  await main(page).getByRole('button', { name: 'Undo the water in Living room' }).click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('heading', { name: '3 plants need water' })).toBeVisible()
})

/**
 * Today holds each plant against its own rhythm. A plant with four weekly
 * waterings comes on the day before its week is up and says what it usually
 * is; one with too little history waits the days set in Settings; one never
 * watered leads Due, since only a plant with a rhythm can be late. The rest
 * is Later, each with the days it has to go.
 */
test('Today holds each plant to its own rhythm, and says how long the rest have to go', async ({
  page,
}) => {
  await page.goto('#today')
  await page.evaluate(async () => {
    const at = (days: number) => {
      const date = new Date()
      date.setDate(date.getDate() - days)
      date.setHours(12, 0, 0, 0)
      return date.toISOString()
    }
    const plant = (code: string, name: string) => ({
      code, name, genus: 'Monstera', species: '', cross: '', cultivar: '', variegation: '',
      locationId: null, system: 'hydro', potSize: null, mediumId: null,
      origin: { type: null, from: '', date: null, price: null }, parent: null,
      status: 'active', wish: false, wishNote: '', createdAt: at(60), updatedAt: at(60),
    })
    // Weekly, last six days ago: due tomorrow, so on. Weekly, last four days
    // ago: not yet. Twice only, last two days ago: no rhythm, under four days.
    const waterings: [string, string, number[]][] = [
      ['MON-0001', 'Gruyère', [6, 13, 20, 27]],
      ['MON-0002', 'Emmentaler', [4, 11, 18, 25]],
      ['MON-0003', 'Brie', [2, 9]],
      ['MON-0004', 'Comté', []],
    ]
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('florarithm')
      open.onsuccess = () => {
        const transaction = open.result.transaction(['plants', 'events', 'meta'], 'readwrite')
        for (const [code, name, days] of waterings) {
          transaction.objectStore('plants').put(plant(code, name))
          for (const day of days) {
            transaction.objectStore('events').put({ id: `w-${code}-${day}`, plantCode: code, type: 'water', date: at(day), fertilized: true })
          }
        }
        transaction.objectStore('meta').put(new Date().toISOString(), 'lastBackupAt')
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      }
      open.onerror = () => reject(open.error)
    })
  })
  await page.reload()

  // Owed: the one nearest its gap is due once its week is up, so only the
  // plant never watered is asking today.
  await expect(page.getByRole('heading', { name: '1 plant needs water' })).toBeVisible()
  await expect(onShelf(page, 'Comté')).toBeVisible()

  // The rest is folded under the room, each with when it is next.
  await main(page).getByRole('link', { name: /^No place/ }).click()
  await main(page).getByRole('button', { name: /^3 others, next due tomorrow/ }).click()
  const about = (name: string) => main(page).getByRole('button', { name: `About ${name}` })
  await expect(about('Gruyère')).toContainText('Tomorrow')
  await expect(about('Brie')).toContainText(weekday(2))
  await expect(about('Emmentaler')).toContainText(weekday(3))

  // Always, from Settings: a plant with no rhythm yet is due, and what waits
  // is only what has one and is not near it.
  await page.goto('#settings/new-plants')
  await page.getByRole('radio', { name: 'Always on Today' }).click()
  await page.goto('#today')
  await expect(page.getByRole('heading', { name: '2 plants need water' })).toBeVisible()
  await expect(onShelf(page, 'Brie')).toBeVisible()
})

/** The name of the day so many from now, as Today says it. */
const weekday = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toLocaleDateString('en-GB', { weekday: 'long' })
}

test('a late plant still moist is left for later, and taken back from there', async ({
  page,
}) => {
  await page.goto('#today')
  await page.evaluate(async () => {
    const at = (days: number) => {
      const date = new Date()
      date.setDate(date.getDate() - days)
      date.setHours(12, 0, 0, 0)
      return date.toISOString()
    }
    const plant = {
      code: 'MON-0001', name: 'Gruyère', genus: 'Monstera', species: '', cross: '', cultivar: '', variegation: '',
      locationId: null, system: 'hydro', potSize: null, mediumId: null,
      origin: { type: null, from: '', date: null, price: null }, parent: null,
      status: 'active', wish: false, wishNote: '', createdAt: at(60), updatedAt: at(60),
    }
    // Weekly, last ten days ago: late, a third over its rhythm.
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('florarithm')
      open.onsuccess = () => {
        const transaction = open.result.transaction(['plants', 'events', 'meta'], 'readwrite')
        transaction.objectStore('plants').put(plant)
        for (const day of [10, 17, 24, 31]) {
          transaction.objectStore('events').put({ id: `w-${day}`, plantCode: plant.code, type: 'water', date: at(day), fertilized: true })
        }
        transaction.objectStore('meta').put(new Date().toISOString(), 'lastBackupAt')
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      }
      open.onerror = () => reject(open.error)
    })
  })
  await page.reload()

  await expect(page.getByRole('heading', { name: '1 plant needs water' })).toBeVisible()
  // From inside its room, which it is the only one to keep open.
  await main(page).getByRole('link', { name: /^No place/ }).click()
  await expect(page).toHaveURL(/#today\/.+/)
  const about = main(page).getByRole('button', { name: 'About Gruyère' })
  await about.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('3 days late')

  // Felt and still moist: not owed any more, and looked at again in half its
  // rhythm.
  await dialog.getByRole('button', { name: 'Not yet, still moist' }).click()
  await expect(dialog).toContainText(`Still moist, look again ${weekday(4)}`)
  // Not a watering: the days still count on.
  await expect(dialog).toContainText('10 days ago')

  // The room is not left empty: the plant stands there with its next day.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(about).toContainText(`Moist, ${weekday(4)}`)

  // Taken back, it is as late as it was.
  await about.click()
  await dialog.getByRole('button', { name: 'Undo' }).click()
  await expect(dialog).toContainText('3 days late')
})

test('an archived plant is out of the way but still findable', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')
  const code = await addPlant(page, 'Calathea orbifolia', 'Wolk', 'Bedroom')

  await page.goto(`#edit/${code}`)
  await page.getByRole('radio', { name: 'Died' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(main(page).getByText('Last watered')).toBeVisible()

  await page.goto('#collection')
  const search = page.getByLabel('Search the collection')

  // Gone from the list you water from...
  await expect(main(page).getByRole('link', { name: /Wolk/ })).toBeHidden()

  // ...reachable by the word...
  await search.fill('archive')
  await expect(main(page).getByRole('link', { name: /Wolk/ })).toBeVisible()
  await expect(main(page).getByRole('link', { name: /Gruy\u00e8re/ })).toBeHidden()

  // ...and by its own name, without knowing there is a word.
  await search.fill('Wolk')
  await expect(main(page).getByRole('link', { name: /Wolk/ })).toContainText('Died')
})

test('a dormant plant stays on the shelf, asleep rather than archived', async ({ page }) => {
  const code = await addPlant(page, 'Caladium bicolor', 'Winter', 'Bedroom')

  await page.goto(`#edit/${code}`)
  await page.getByRole('radio', { name: 'Dormant' }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  // The plant page says it is asleep without saying it is gone.
  await expect(main(page).getByText('Asleep')).toBeVisible()

  await page.goto('#collection')
  // Still in the collection, unfiltered — not behind the archive word.
  await expect(main(page).getByRole('link', { name: /Winter/ })).toContainText('Asleep')

  // And out of the list you water from.
  await page.goto('#today')
  await expect(main(page).getByText('Winter')).toHaveCount(0)
})

test('Settings says which version is running', async ({ page }) => {
  await page.goto('#settings')
  await expect(page.getByText(/^(Version \d+\.\d+\.\d+|Local build), what changed$/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'what changed' })).toHaveAttribute(
    'href',
    /\/releases$/,
  )
})

/** Enough species that the collection is longer than any screen here. */
async function fillCollection(page: Page) {
  await page.evaluate(async () => {
    const at = new Date().toISOString()
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('florarithm')
      open.onsuccess = () => {
        const transaction = open.result.transaction('plants', 'readwrite')
        for (let i = 0; i < 60; i += 1) {
          transaction.objectStore('plants').put({
            code: `MON-${String(i).padStart(4, '0')}`, name: `Plant ${i}`, genus: `Genus${i % 12}`,
            species: '', cross: '', cultivar: '', variegation: '',
            locationId: null, system: 'hydro', potSize: null, mediumId: null,
            origin: { type: null, from: '', date: null, price: null }, parent: null,
            status: 'active', wish: false, wishNote: '', createdAt: at, updatedAt: at,
          })
        }
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      }
      open.onerror = () => reject(open.error)
    })
  })
  await page.reload()
}

test('a new screen starts at its top, not where the last one was left', async ({ page }) => {
  await page.goto('#collection')
  await fillCollection(page)
  await expect(main(page).getByText('Plant 59')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 400))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

  // A real click on the nav, not page.goto: a browser navigation would not
  // exercise the thing under test.
  await page.getByRole('link', { name: 'Wishlist' }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/#wishlist/)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('going back puts you where you were', async ({ page }) => {
  await page.goto('#collection')
  await fillCollection(page)
  await expect(main(page).getByText('Plant 59')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 400))
  const parked = await page.evaluate(() => window.scrollY)

  await page.getByRole('link', { name: 'Wishlist' }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/#wishlist/)

  await page.goBack()
  await expect(page).toHaveURL(/#collection/)
  // Polled: the screen has to mount before the offset is reachable, and
  // WebKit puts the page back at 0 after the handler has already run.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(parked)
})

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' })

  test('the service worker caches what a cold offline start needs', async ({ page }) => {
    await addPlant(page, 'Monstera deliciosa', 'Gruyère')

    /** Everything in the worker's cache, as paths. */
    const cachedPaths = () =>
      page.evaluate(async () => {
        const cache = await caches.open('florarithm-v1')
        return (await cache.keys()).map((request) => new URL(request.url).pathname)
      })

    const holds = (paths: string[], suffix: string) => paths.some((path) => path.endsWith(suffix))

    // Taking control of the page and having finished the precache are two
    // different moments, so wait for the cache to hold what a cold start reads
    // rather than for the controller. `expect.poll` rather than
    // `page.waitForFunction`, because the latter does not await an async
    // predicate — it sees the returned promise, calls it truthy and moves on.
    await expect
      .poll(
        async () => {
          const paths = await cachedPaths()
          return holds(paths, '/Florarithm/') && holds(paths, '.js') && holds(paths, '.css')
        },
        { timeout: 30_000, message: 'the worker never finished precaching the shell' },
      )
      .toBe(true)

    const cached = await cachedPaths()

    expect(holds(cached, '/Florarithm/')).toBe(true)
    expect(holds(cached, '.js')).toBe(true)
    expect(holds(cached, '.css')).toBe(true)
  })
})

test('logging still works with every request failing', async ({ page, context }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // Writes go to IndexedDB, so nothing about them should touch the network.
  await context.route('**/*', (route) => route.abort())

  await water(page)
  await expect(main(page).getByText('today', { exact: true }).first()).toBeVisible()

  await context.unroute('**/*')
})

test('the evening follows the device, drawings and all', async ({ page }) => {
  await addPlant(page, 'Anthurium warocqueanum', 'Fluweel')
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
  const drawing = () => page.locator('.bench .drink > .fresh').getAttribute('src')

  await page.emulateMedia({ colorScheme: 'light' })
  const day = { ground: await ground(), drawing: await drawing() }
  expect(day.ground).not.toBe('rgba(0, 0, 0, 0)')
  expect(await scheme()).toBe('light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(ground).toBe('rgb(23, 26, 21)')
  await expect.poll(drawing).not.toBe(day.drawing)
  expect(await scheme()).toBe('dark')

  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(ground).toBe(day.ground)
  await expect.poll(drawing).toBe(day.drawing)
})

/** Photograph the plant, which is now one of the things the sheet logs. */
async function addPhotoFromHero(page: Page, buffer: Buffer) {
  await addPhoto(page, buffer, 'shot.png')
}

test('a photograph becomes the plant, and is shrunk on the way in', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  const photo = page.getByRole('img', { name: /Gruyère, photographed/ })
  await expect(photo).toBeHidden()

  await addPhoto(page, png(2400, 1200), 'gruyere.png')

  await expect(photo).toBeVisible()

  // 2400 pixels went in and 1600 is what is kept: the long edge is capped
  // before IndexedDB ever sees the file, which is the whole point of resizing.
  await expect
    .poll(() => photo.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBe(1600)

  // Surviving a reload is the difference between a preview and a record.
  await page.reload()
  await expect(photo).toBeVisible()

  // The picture is an entry, not a property: it is in the log, and removing it
  // there is what takes it off the plant.
  await expect(entries(page).getByText('Photo', { exact: true })).toBeVisible()

  await removeEntry(page, 'Photo')
  await expect(photo).toBeHidden()
})

test('a double tap in the log sheet logs one entry', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  await openLogSheet(page)
  await pressTwiceAtOnce(page.getByRole('button', { name: 'Save new leaf', exact: true }))

  await expect(entries(page)).toHaveCount(1)
})

test('a place added twice at once is one place', async ({ page }) => {
  await page.goto('#settings/places')
  await page.getByRole('button', { name: 'Add a place' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Balkon')
  await pressTwiceAtOnce(page.getByRole('button', { name: 'Add place' }))

  await expect(main(page).getByRole('button', { name: /^Balkon/ })).toHaveCount(1)
})

test('a photo attached to a new leaf is one entry, not two', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // Open the sheet the way this viewport offers it.
  await openLogSheet(page)

  // Attach the photograph first, then say what it was — the sheet treats it as
  // a property of the entry, like the date.
  await attachPhoto(page, 'leaf.png')
  await pick(page, 'New leaf')
  await page.getByRole('button', { name: 'Save new leaf' }).click()

  await expect(entries(page)).toHaveCount(1)
  await expect(entries(page).getByText('New leaf', { exact: true })).toBeVisible()
  await entries(page).first().click()
  await expect(page.getByRole('dialog').getByRole('img', { name: /Photographed/ })).toBeVisible()
  await page.keyboard.press('Escape')

  // One entry carrying a picture, so it is also the plant's picture now.
  await expect(page.getByRole('img', { name: /Gruyère, photographed/ })).toBeVisible()
})

test('a note opens under the photo it belongs to, and is one entry with it', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)
  await openLogSheet(page)

  await attachPhoto(page, 'aerial.png')

  // The form opens in place: the photo is still on screen above it, and the
  // sheet never went anywhere a back arrow would return from.
  await pick(page, 'Note')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByAltText('The photo you picked')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Back' })).toHaveCount(0)

  await dialog.getByRole('textbox', { name: 'Note' }).fill('First aerial root')
  await dialog.getByRole('button', { name: 'Save note' }).click()

  await expect(entries(page)).toHaveCount(1)
  await expect(entries(page).getByText('First aerial root')).toBeVisible()
  await entries(page).first().click()
  await expect(page.getByRole('dialog').getByRole('img', { name: /Photographed/ })).toBeVisible()
})

test('editing a note has no way back to the actions', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)
  await openLogSheet(page)
  await pick(page, 'Note')
  await page.getByRole('dialog').getByRole('textbox', { name: 'Note' }).fill('Moved to the window')
  await page.getByRole('button', { name: 'Save note' }).click()

  await entries(page).filter({ hasText: 'Moved to the window' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Edit note' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Edit note' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Back' })).toHaveCount(0)
})

test('a photo on a second watering follows the entry it folds into', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // Today's watering already exists, so the press below has to fold into it.
  await water(page)

  await openLogSheet(page)

  await attachPhoto(page, 'wet.png')
  await pick(page, 'Water')
  await page.getByRole('button', { name: 'Save water' }).click()

  // Still one watering — and the picture came with it. Photographs are filed
  // under an event id, so the bytes have to move to the entry that stands or
  // the row promises a picture that never loads.
  await openHistory(page)
  await expect(entries(page)).toHaveCount(1)
  await expect(page.getByRole('img', { name: /Gruyère, photographed/ })).toBeVisible()
  await entries(page).first().click()
  await expect(page.getByRole('dialog').getByRole('img', { name: /Photographed/ })).toBeVisible()
})

test('every photograph opens in one viewer, and one of them can be made the plant', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  await addPhotoFromHero(page, png(2400, 1200)) // kept at 1600 × 800
  await addPhotoFromHero(page, png(1200, 2400)) // kept at 800 × 1600

  await page.getByRole('link', { name: 'All 2 photos' }).click()

  // It opens at the plant's own photo — the newest — and counts oldest first.
  const picture = page.getByRole('img', { name: /Gruyère, photographed/ })
  const pictureWidth = () => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth)
  await expect.poll(pictureWidth).toBe(800)
  await expect(page.getByText('On the plant’s page').filter({ visible: true })).toBeVisible()

  // Step back to the older one and make it the plant's.
  await page.getByRole('button', { name: /^Photographed/ }).first().click()
  await expect.poll(pictureWidth).toBe(1600)
  await page.getByRole('button', { name: 'Use as the plant’s photo' }).filter({ visible: true }).click()
  await expect(page.getByText('On the plant’s page').filter({ visible: true })).toBeVisible()

  // Escape leaves in one step, however many photographs were looked at.
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(new RegExp(`#p=${code}$`))
  await expect.poll(pictureWidth).toBe(1600)
})

/**
 * The sachets: the one record in the app that belongs to no plant.
 *
 * Both readings of the single line on Today, and the reset that ends the
 * second one. The spent state is reached by writing the record with a date a
 * month back rather than by waiting four weeks, which is the only part of this
 * a test cannot do honestly.
 */
test('the sachets count down in Settings, ask on Today to be replaced, and reset in one sheet', async ({
  page,
}) => {
  await page.goto('#settings/sachets')
  await page.getByRole('button', { name: 'Sachets are hanging' }).click()
  await page.getByRole('button', { name: 'Hang them' }).click()

  await expect(page.getByRole('button', { name: /28 days left/ })).toBeVisible()

  // Nothing to do about them yet, so Today keeps quiet.
  await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto('#today')
  await expect(main(page).getByText('Gruyère').first()).toBeVisible()
  await expect(main(page).getByText(/sachets/)).toHaveCount(0)

  // Written straight to the record rather than through the calendar, so the
  // assertions are about the counting and not about the date picker.
  const hungDaysAgo = async (days: number) => {
    await page.evaluate(async (days) => {
      const hungOn = new Date(Date.now() - days * 86_400_000).toISOString()
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('florarithm')
        open.onsuccess = () => {
          const transaction = open.result.transaction('meta', 'readwrite')
          transaction.objectStore('meta').put({ week: 34, hungOn, updatedAt: hungOn }, 'sachets')
          transaction.oncomplete = () => resolve()
          transaction.onerror = () => reject(transaction.error)
        }
        open.onerror = () => reject(open.error)
      })
    }, days)
    await page.reload()
  }

  // A day before they run out is always inside the order window, whatever
  // weekday the test happens to run on. Owed something now, they are a chore:
  // a tile on a phone, a section beside the water on a desktop.
  await hungDaysAgo(27)
  await expect(main(page).getByRole('button', { name: /^Order sachets.*tomorrow/ })).toBeVisible()

  await hungDaysAgo(31)
  await openChore(page, 'Hang new sachets')
  await expect(page.getByText(/from week 34 ran out 3 days ago/)).toBeVisible()

  // The reset opens on this week and today, not on what is hanging — the old
  // batch is the thing being replaced.
  await expect(page.getByRole('dialog', { name: 'New sachets' })).toBeVisible()
  await expect(page.getByLabel('Week on the packet')).not.toHaveValue('34')
  await page.getByRole('button', { name: 'Hang them' }).click()

  await expect(main(page).getByText(/sachets/)).toHaveCount(0)

  // Taking them down is what switches the reminder off: there is no second
  // state where a record exists and Today says nothing about it.
  await page.goto('#settings/sachets')
  await expect(page.getByRole('button', { name: /28 days left/ })).toBeVisible()
  await page.getByRole('button', { name: 'Take down' }).click()
  await page.getByRole('button', { name: 'Take them down' }).click()
  await expect(page.getByRole('button', { name: 'Sachets are hanging' })).toBeVisible()
})

/** Open one of the other jobs on Today: a line under the water. */
async function openChore(page: Page, title: string) {
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click()
}

/**
 * The cachepots, emptied from Today the day after the round.
 *
 * Two plants on soil watered yesterday and one on hydro, written straight to
 * the database — a watering dated yesterday through the log sheet would be a
 * test of the date picker. Then the round: one pot by its own button, the
 * mis-tap taken back on the same row, the rest in one press, and the block
 * folding to a line that says so.
 */
test('the cachepots are owed the day after, ticked off on Today, and taken back on the row', async ({
  page,
}) => {
  await page.goto('#today')
  await page.evaluate(async () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    yesterday.setHours(12, 0, 0, 0)
    const at = yesterday.toISOString()
    const plant = (code: string, name: string, system: string) => ({
      code, name, genus: 'Monstera', species: '', cross: '', cultivar: '', variegation: '',
      locationId: null, system, potSize: null, mediumId: null,
      origin: { type: null, from: '', date: null, price: null }, parent: null,
      status: 'active', wish: false, wishNote: '', createdAt: at, updatedAt: at,
    })
    const plants = [plant('MON-0001', 'Gruyère', 'soil'), plant('MON-0002', 'Emmentaler', 'soil'), plant('MON-0003', 'Brie', 'hydro')]
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('florarithm')
      open.onsuccess = () => {
        const transaction = open.result.transaction(['plants', 'events'], 'readwrite')
        for (const one of plants) {
          transaction.objectStore('plants').put(one)
          transaction.objectStore('events').put({ id: `w-${one.code}`, plantCode: one.code, type: 'water', date: at, fertilized: true })
        }
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error)
      }
      open.onerror = () => reject(open.error)
    })
  })
  await page.reload()

  await openChore(page, 'Empty cachepots')
  const gruyere = page.getByRole('button', { name: 'Gruyère: cachepot emptied' })
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Emmentaler: cachepot emptied' })).toBeVisible()
  // Hydro has no cachepot to empty.
  await expect(page.getByRole('button', { name: 'Brie: cachepot emptied' })).toBeHidden()

  // A tick is written, survives a reload, and stays on its row for the day.
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await openChore(page, 'Empty cachepots')
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')

  // Pressed again, it is taken back.
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')

  // All of them in one press; done, the chore folds to a line that says so.
  await page.getByRole('button', { name: 'Empty all 2' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Empty cachepots.*done/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gruyère: cachepot emptied' })).toBeHidden()

  // The emptying is a chore, not a moment in the plant's life.
  await page.goto('#p=MON-0001')
  await openHistory(page)
  await expect(entries(page)).toHaveCount(1)
  await expect(main(page).getByText('Pot emptied')).toHaveCount(0)
})

// --- names from outside --------------------------------------------------------

/** iNaturalist and GBIF, answering only what a test tells them to. */
async function answerNames(
  page: Page,
  answers: { inaturalist?: Record<string, unknown[]>; gbif?: Record<string, unknown> },
) {
  const asked: string[] = []
  await page.route(/api\.inaturalist\.org/, (route) => {
    const url = new URL(route.request().url())
    asked.push(url.toString())
    const key = url.searchParams.get('q') ?? url.searchParams.get('taxon_id') ?? ''
    return route.fulfill({ json: { results: answers.inaturalist?.[key] ?? [] } })
  })
  await page.route(/api\.gbif\.org/, (route) => {
    const url = new URL(route.request().url())
    asked.push(url.toString())
    return route.fulfill({ json: answers.gbif?.[url.searchParams.get('name') ?? ''] ?? { matchType: 'NONE' } })
  })
  return asked
}

test.describe('names from outside', () => {
  test('a plant nobody here has yet is found by its common name, and fills in both', async ({ page }) => {
    await answerNames(page, {
      inaturalist: {
        'mini monst': [
          { name: 'Rhaphidophora tetrasperma', rank: 'species', preferred_common_name: 'mini monstera' },
          { name: 'Monsteroideae', rank: 'subfamily' },
        ],
      },
    })

    await writeNew(page)
    await page.getByLabel('Genus').fill('mini monst')
    const listbox = page.getByRole('listbox', { name: 'Suggestions' })
    await expect(listbox.getByRole('group', { name: 'iNaturalist · fills in what it is' })).toBeVisible()
    // Not a subfamily: nothing a plant is labelled with.
    await expect(listbox.getByText('Monsteroideae')).toHaveCount(0)

    await listbox.getByRole('option', { name: /Rhaphidophora tetrasperma/ }).click()
    await expect(page.getByLabel('Genus')).toHaveValue('Rhaphidophora')
    await expect(page.getByLabel('Species', { exact: true })).toHaveValue('tetrasperma')
  })

  test('the search asks outside as well, and a genus alone goes on to the fields', async ({ page }) => {
    await answerNames(page, {
      inaturalist: {
        'mini monst': [
          { name: 'Rhaphidophora tetrasperma', rank: 'species', preferred_common_name: 'mini monstera' },
          { name: 'Rhaphidophora', rank: 'genus' },
        ],
      },
    })

    await page.goto('#new')
    await page.getByLabel('Genus, species or cultivar').fill('mini monst')
    const found = page.getByRole('list', { name: 'Plants found' }).getByRole('button')
    await expect(found.first()).toContainText('mini monstera, from iNaturalist')
    await found.nth(1).click()
    await expect(page.getByLabel('Genus', { exact: true })).toHaveValue('Rhaphidophora')

    await page.getByRole('button', { name: 'Search instead' }).click()
    await page.getByLabel('Genus, species or cultivar').fill('mini monst')
    await found.first().click()
    await expect(page.getByRole('heading', { name: 'Rhaphidophora tetrasperma' })).toBeVisible()
  })

  test('the list of names ends above the plank, however long it is', async ({ page }) => {
    const species = ['deliciosa', 'adansonii', 'obliqua', 'tuberculata', 'siltepecana', 'dubia', 'lechleriana', 'pinnatipartita', 'spruceana', 'standleyana']
    await answerNames(page, {
      inaturalist: { monstera: species.map((name) => ({ name: `Monstera ${name}`, rank: 'species' })) },
    })

    await writeNew(page, '#new/wish')
    await page.getByLabel('Genus').fill('Monstera')
    const list = page.getByRole('listbox')
    await expect(list.getByRole('option', { name: /deliciosa/ })).toBeVisible()
    const plank = page.getByRole('button', { name: 'Put it in the rack' })
    const gap = async () => {
      const [names, wood] = [(await list.boundingBox())!, (await plank.boundingBox())!]
      return wood.y - (names.y + names.height)
    }
    await expect.poll(gap).toBeGreaterThanOrEqual(0)
    // Pressed with the list still open.
    await plank.click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => rack(page)).toEqual(['Monstera'])
  })

  test('a genus already here is not offered a second time from outside', async ({ page }) => {
    await addPlant(page, 'Monstera deliciosa', 'Gruyère')
    await answerNames(page, {
      inaturalist: {
        mons: [
          { name: 'Monstera deliciosa', rank: 'species' },
          { name: 'Monstera adansonii', rank: 'species' },
          { name: 'Monstera', rank: 'genus' },
          { name: 'Monsonia', rank: 'genus' },
        ],
      },
    })

    await writeNew(page)
    await page.getByLabel('Genus').fill('Mons')
    const outside = page.getByRole('group', { name: 'iNaturalist · fills in what it is' })
    await expect(outside.getByRole('option')).toHaveCount(2)
    await expect(outside.getByRole('option', { name: /Monstera adansonii/ })).toBeVisible()
    await expect(outside.getByRole('option', { name: /Monsonia/ })).toContainText('Genus only')
  })

  test('a typo nothing starts like is answered with how GBIF spells it', async ({ page }) => {
    await addPlant(page, 'Anthurium crystallinum', 'Kristal')
    await answerNames(page, {
      gbif: {
        Anthurim: { canonicalName: 'Anthurium', rank: 'GENUS', matchType: 'FUZZY', confidence: 89, family: 'Araceae' },
      },
    })

    await writeNew(page)
    await page.getByLabel('Genus').fill('Anthurim')
    const meant = page.getByRole('group', { name: 'GBIF · did you mean' }).getByRole('option')
    await expect(meant).toContainText('Anthurium')
    await expect(meant).toContainText('1 plant')
    await meant.click()
    await expect(page.getByLabel('Genus')).toHaveValue('Anthurium')
  })

  test('a genus new to the collection opens on its species, most seen first', async ({ page }) => {
    await answerNames(page, {
      inaturalist: {
        rhaphidophora: [{ id: 51, name: 'Rhaphidophora', rank: 'genus' }],
        '51': [
          { name: 'Rhaphidophora hongkongensis', rank: 'species' },
          { name: 'Rhaphidophora hayi', rank: 'species', preferred_common_name: 'shingle plant' },
        ],
      },
    })

    await writeNew(page)
    await page.getByLabel('Genus').fill('Rhaphidophora')
    await page.keyboard.press('Escape')
    await page.getByLabel('Species', { exact: true }).focus()
    const listed = page.getByRole('group', { name: 'iNaturalist · most seen first' }).getByRole('option')
    await expect(listed).toHaveCount(2)
    await expect(listed.first()).toContainText('hongkongensis')
    await listed.nth(1).click()
    await expect(page.getByLabel('Species', { exact: true })).toHaveValue('hayi')
  })

  test('opening a plant to edit it asks nobody anything', async ({ page }) => {
    const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
    const asked = await answerNames(page, {})

    await page.goto(`#edit/${code}`)
    await page.getByLabel('Genus').focus()
    await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible()
    await page.waitForTimeout(500)
    expect(asked).toEqual([])
  })

  test('a genus spelled wrong is put right on every plant, from Settings', async ({ page }) => {
    await addPlant(page, 'Anthurium crystallinum', 'Kristal')
    await addPlant(page, 'Anthurim crystallinum', 'Kleintje')
    await addPlant(page, 'Anthurim', 'Rood blad')
    await answerNames(page, {
      gbif: {
        Anthurim: { canonicalName: 'Anthurium', rank: 'GENUS', matchType: 'FUZZY', confidence: 89 },
      },
    })

    await page.goto('#settings/names')
    await expect(page.getByText('GBIF spells it')).toBeVisible()
    await page.getByRole('button', { name: 'Fix Anthurim' }).click()

    await expect(page.getByLabel(/Genus, now spelled/)).toHaveValue('Anthurium')
    await expect(page.getByText(/is already a genus here, with 1 plant/)).toBeVisible()
    await page.getByRole('button', { name: 'Rename 2 plants' }).click()

    await expect(page.getByText('2 plants renamed')).toBeVisible()
    await expect(page.getByText('GBIF spells it')).toHaveCount(0)
    const anthurium = page.getByRole('button', { name: /^Anthurium 3$/ })
    await expect(anthurium).toBeVisible()

    // A species is renamed inside its genus only.
    await anthurium.click()
    await page.getByRole('button', { name: 'Rename crystallinum' }).click()
    await page.getByLabel(/Species, now spelled/).fill('crystallinum ')
    await expect(page.getByRole('button', { name: 'Rename 2 plants' })).toBeDisabled()
  })

  test('two names merged by mistake come apart again, each plant as it was', async ({ page }) => {
    await addPlant(page, 'Hoya carnosa', 'Was')
    await addPlant(page, 'Anthurium crystallinum', 'Kristal')
    await answerNames(page, {})
    await page.goto('#settings/names')
    await page.getByRole('button', { name: /^Hoya 1$/ }).click()
    await page.getByRole('button', { name: 'Rename Hoya' }).click()
    await page.getByLabel(/Genus, now spelled/).fill('Anthurium')
    await page.getByRole('button', { name: 'Rename 1 plant' }).click()
    await expect(page.getByRole('button', { name: /^Anthurium 2$/ })).toBeVisible()

    await toastButton(page, 'Undo').click()
    await expect(page.getByRole('button', { name: /^Hoya 1$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Anthurium 1$/ })).toBeVisible()
  })
})

test('a record a screen trips over leaves a way out, not a blank page', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')

  // Not something the app writes, or lets in any more: put there by hand.
  await page.evaluate(async (plantCode) => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('florarithm')
      request.onsuccess = () => resolve(request.result)
    })
    const transaction = database.transaction('events', 'readwrite')
    transaction.objectStore('events').put({ id: 'bad', type: 'leaf', plantCode, date: 'soon' })
    await new Promise((resolve) => (transaction.oncomplete = resolve))
    database.close()
  }, code)
  await page.reload()

  await expect(page.getByText('This screen could not be drawn.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export everything' })).toBeVisible()

  // The rest of the app still works.
  await page.goto('#settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})

test('a write that fails says so', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await water(page)
  await expect(page.getByRole('alert')).toContainText('out of storage')
})

test('a word with nowhere to break does not push the plant page sideways', async ({ page }) => {
  const word = 'Rhaphidophorawithoutasinglespaceanywhereinthisremarkablylongname'
  const code = await addPlant(page, `${word} ${word}`, 'Gruyère', word)
  await page.goto(`#p=${code}`)
  await expect(plate(page, 'Gruyère')).toBeVisible()
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(over).toBeLessThanOrEqual(0)
})

test('Today never says it is empty while the collection is still being read', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  // Every text the page shows from its first moment, not only the last one.
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => seen.push(document.body?.innerText ?? '')).observe(document, {
      childList: true,
      subtree: true,
    })
  })
  await page.goto('#today')
  await page.reload()
  await expect(main(page).getByRole('button', { name: 'Water Gruyère' }).first()).toBeVisible()
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen.join())
  expect(seen).not.toContain('Nothing here yet')
})
