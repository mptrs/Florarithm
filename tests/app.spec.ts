/**
 * The app, end to end, against the production build.
 *
 * These are the acceptance criteria from the build plan, in order of how much
 * it would hurt to get them wrong. The first one is the whole idea of the app:
 * tap the sticker, land on the plant, log a watering with one tap.
 */

import { expect, test, type Locator, type Page } from '@playwright/test'
import { png } from './imageFixture'

/** Add a plant through the interface and hand back the code it was given.
 *  `species` is "Genus epithet", split across the two fields. */
async function addPlant(page: Page, species: string, name: string, place = 'Living room') {
  await page.goto('#new')
  const [genus, ...rest] = species.split(' ')
  await page.getByLabel('Genus').fill(genus ?? '')
  await page.getByLabel('Species', { exact: true }).fill(rest.join(' '))
  await page.getByLabel('Name', { exact: true }).fill(name)
  await page.getByLabel('Place').fill(place)
  // Leave the line, so its list is not lying over the button.
  await page.getByLabel('Place', { exact: true }).press('Tab')
  await page.getByRole('button', { name: 'Add to the collection' }).click()

  await expect(page.getByRole('heading', { name })).toBeVisible()

  const code = new URL(page.url()).hash.replace('#p=', '')
  expect(code).toMatch(/^[A-Z0-9]{3}-[0-9A-F]{4}$/)
  return code
}

/**
 * One of the plant page's actions, ready to press. A phone shows them as they
 * are — the drop, the tab bar's Log. From `md` Log is on the photograph and
 * Water is one of the log sheet's circles, so this opens the sheet first. The
 * copy this viewport does not show is `display: none`, so each role query
 * only ever finds one.
 */
async function plantAction(page: Page, name: 'Water' | 'Log activity'): Promise<Locator> {
  // A sheet from the press before may still be closing, and its own Water
  // would be the one found.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const button = page.getByRole('button', { name, exact: true })
  if (name === 'Log activity' || (await button.isVisible())) return button
  await page.getByRole('button', { name: 'Log activity', exact: true }).click()
  return page.getByRole('dialog').getByRole('button', { name: 'Water', exact: true })
}

/** Water the plant: one press of the drop, or one circle in the log sheet. */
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

/** Attach a picture and file it as an entry of its own. */
async function addPhoto(page: Page, buffer: Buffer, name = 'plant.png') {
  await openLogSheet(page)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Take a photo' }).click()
  await (await chooser).setFiles({ name, mimeType: 'image/png', buffer })
  await page.getByRole('button', { name: 'Photo only', exact: true }).click()
}

/**
 * Drag a history row far enough left to open its delete, then take it.
 *
 * Matched on the layer SwipeRow makes draggable rather than by walking up from
 * the title: the plant page has a Water button of its own now, so the title is
 * no longer unique and `getByText('Water').first()` found that button instead.
 * Going in through the delete does not work either — it is out of the
 * accessibility tree until the row is open, which is the thing being tested.
 */
async function removeEntry(page: Page, title: string, deleteName: RegExp) {
  const row = main(page).locator('div.relative.bg-surface').filter({ hasText: title }).first()

  // Dragged open on every screen. Scrolled to the middle first: a row at the
  // foot of a phone is under the tab bar, and a box read before scrolling is
  // off by however far the page then moves.
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const box = await row.boundingBox()
  if (!box) throw new Error(`no row to drag for ${title}`)
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width - 24, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 70, y)
  await page.mouse.move(box.x + box.width - 140, y)
  await page.mouse.up()

  await page.getByRole('button', { name: deleteName }).filter({ visible: true }).click()
}

/** A phone tabs between care and history; a desktop shows both at once and has
 *  no tabs to click. */
async function openHistory(page: Page) {
  const tab = page.getByRole('tab', { name: 'history' })
  if (await tab.isVisible()) await tab.click()
}

/** The nav says "Today" too, so anything about a date is scoped to the page. */
function main(page: Page) {
  return page.getByRole('main')
}

/**
 * Which of the two readings this run is looking at.
 *
 * Both list screens collapse by breakpoint rather than by prop, and the place
 * is the one fact whose presence differs: `lg` has a column for it, a phone
 * does not and does without. This suite runs at both sizes, so the assertion
 * has to know which one it is in. 1024 is Tailwind's `lg`.
 */
function isWide(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

/**
 * Whether a row is showing the room, at whichever width this run is.
 *
 * Visibility rather than text, because collapsing by breakpoint means the
 * desktop Place cell is in the DOM on a phone too, merely `display: none` —
 * `toContainText` reads straight through that and would pass a row nobody can
 * see the place in.
 */
async function expectPlaceShown(page: Page, name: RegExp, place: string) {
  const cell = main(page).getByRole('link', { name }).getByText(place, { exact: true })
  if (isWide(page)) await expect(cell).toBeVisible()
  else await expect(cell).toBeHidden()
}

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

  // The drop on a phone; from `md`, Log on the photograph.
  const phone = page.getByRole('button', { name: 'Water', exact: true })
  const action = (await phone.isVisible()) ? phone : page.getByRole('button', { name: 'Log activity', exact: true })
  await expect(action).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Gruyère' })).toBeVisible()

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

  await page.goto('#new')
  await page.getByLabel('Genus').fill('Alocasia')
  const field = page.getByLabel('Name', { exact: true })
  await field.fill(' gruyère ')
  await expect(page.getByText(`Gruyère · ${code} already has this name`)).toBeVisible()
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  const add = page.getByRole('button', { name: 'Add to the collection' })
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

  // No dialog and no save step: the card is already telling you it happened.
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
  await water(page)

  // Watering something twice in one day is still one watering.
  await openHistory(page)
  await expect(page.getByText('1 entry')).toBeVisible()
  // Fertiliser goes in every time, so no row calls it out.
  await expect(page.getByText('with fertiliser')).toHaveCount(0)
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
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Log activity' })).toBeVisible()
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

test('a history entry is removed by dragging it out of the way', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await water(page)

  await openHistory(page)
  await expect(page.getByText('1 entry')).toBeVisible()

  // There is no undo bar behind this any more, so the gesture has to be
  // deliberate: a drag past the halfway point, and then the button under it.
  await removeEntry(page, 'Water', /^Delete water/)
  await expect(page.getByText('Nothing logged yet')).toBeVisible()
})

test('a row that has not been dragged has nothing hidden to press', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Was')
  await page.goto(`#p=${code}`)
  await water(page)
  await openHistory(page)

  // All along the end of the row, where an unseen Delete used to take the click.
  const row = main(page).locator('div.relative.bg-surface').filter({ hasText: 'Water' }).first()
  await row.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const box = await row.boundingBox()
  if (!box) throw new Error('no row to press')
  for (const inset of [20, 38, 60, 84]) {
    await page.mouse.click(box.x + box.width - inset, box.y + box.height / 2)
  }
  await expect(page.getByText('1 entry')).toBeVisible()

  // A keyboard still gets there without a drag.
  if ((page.viewportSize()?.width ?? 0) < 768) return
  await page.getByRole('button', { name: /^Delete water/ }).press('Enter')
  await expect(page.getByText('Nothing logged yet')).toBeVisible()
})

test('deleting a plant forever tombstones it rather than erasing it outright', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Weg')
  await page.goto(`#p=${code}`)
  await water(page)

  // At the foot of the plant's page, on its own: never one slip from a Save.
  await page.goto(`#p=${code}`)
  await page.getByRole('button', { name: 'Delete this plant for good' }).click()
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
  await page.goto('#new')
  await page.getByLabel('Genus').fill('Anthurium')

  // No switch. Typing a plain x is what the keyboard offers; the line makes it
  // a ×, and the × makes the line a cross.
  await page.getByLabel('Species', { exact: true }).fill('papillilaminum x crystallinum')
  await expect(page.getByLabel('Cross', { exact: true })).toHaveValue('papillilaminum × crystallinum')

  await page.getByLabel('Name', { exact: true }).fill('Vlek')
  await page.getByLabel('Place').fill('Living room')
  await page.getByLabel('Place', { exact: true }).press('Tab')
  await page.getByRole('button', { name: 'Add to the collection' }).click()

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
  await expect(page.getByLabel('Genus')).toHaveValue('Monstera')
  await expect(page.getByLabel('Species', { exact: true })).toHaveValue('deliciosa')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Fluweel II')
  // Where it lives is not the parent's: a cutting roots somewhere of its own.
  await expect(page.getByLabel('Place')).toHaveValue('')
  // And it is not a wish: a cutting is in your hand.
  await expect(page.getByRole('radio', { name: 'A wish' })).toHaveCount(0)
})

test('a plant is given its parent from its own Family card', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Fluweel', 'Kitchen')
  const child = await addPlant(page, 'Monstera deliciosa', 'Kaas', 'Kitchen')

  await page.goto(`#p=${child}`)
  await page.getByRole('button', { name: 'Edit family' }).click()
  await page.getByLabel('Propagated from').click()
  await page.getByRole('option', { name: /Fluweel/ }).click()
  await page.getByRole('radio', { name: 'Division' }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(main(page).getByRole('link', { name: /Fluweel/ })).toBeVisible()
  await expect(main(page).getByText(/division off Fluweel/)).toBeVisible()
})

test('a plant page propagates from the log sheet and from its family', async ({ page }) => {
  const parent = await addPlant(page, 'Alocasia zebrina', 'Marla')

  // From the sheet: you have just taken one, and that is where you are.
  await openLogSheet(page)
  await page.getByRole('button', { name: 'Propagate' }).click()
  await expect(page).toHaveURL(new RegExp(`#new/from/${parent}$`))
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Marla II')
  await page.getByRole('button', { name: 'Add to the collection' }).click()
  await expect(page.getByRole('heading', { name: 'Marla II' })).toBeVisible()

  // From the rail: a plant with no family yet still gets the card, with the
  // next one already named where it will hang.
  await page.goto(`#p=${parent}`)
  const next = page.getByRole('link', { name: /Propagate/ })
  await expect(next).toContainText('Marla III')
  await next.click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Marla III')
})

test('a repot can move the plant into another system', async ({ page }) => {
  const code = await addPlant(page, 'Philodendron gloriosum', 'Glory')

  await openLogSheet(page)
  await page.getByRole('button', { name: 'Repot' }).click()
  await page.getByRole('radio', { name: 'Soil' }).click()
  await page.getByRole('button', { name: 'Log repot' }).click()

  await openHistory(page)
  await expect(main(page).getByText('Hydro → Soil').first()).toBeVisible()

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
  await page.getByRole('button', { name: 'Repot', exact: true }).click()
  const intoPon = page.getByRole('checkbox', { name: 'Settle into pon' })
  await page.getByRole('radio', { name: 'Soil' }).click()
  await expect(intoPon).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('button', { name: 'Log repot' }).click()

  // Then off soil into passive hydro: ticked, and unticked again if it goes back.
  await page.goto(`#p=${code}`)
  await openLogSheet(page)
  await page.getByRole('button', { name: 'Repot', exact: true }).click()
  await page.getByRole('radio', { name: 'Passive hydro' }).click()
  await expect(intoPon).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('radio', { name: 'Soil' }).click()
  await expect(intoPon).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('radio', { name: 'Passive hydro' }).click()
  await page.getByRole('button', { name: 'Log repot' }).click()

  await page.goto(`#p=${code}`)
  await expect(main(page).getByText('Water from the top')).toBeVisible()

  // Back out of pon before the weeks are up: Stop ends them.
  await main(page).getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(main(page).getByText('Water from the top')).toBeHidden()
})

test('genus, species and cultivar are offered back off the collection', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Fluweel')
  await addPlant(page, 'Alocasia zebrina', 'Streep')

  await page.goto('#new')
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
  await page.goto('#new')
  await page.getByLabel('Genus').fill('Anthurium')
  await page.getByLabel('Species', { exact: true }).fill('warocqueanum × papillilaminum')
  await page.getByLabel('Name', { exact: true }).fill('Koningin')
  await page.getByLabel('Place').fill('Living room')
  await page.getByLabel('Place', { exact: true }).press('Tab')
  await page.getByRole('button', { name: 'Add to the collection' }).click()
  await expect(page.getByRole('heading', { name: 'Koningin' })).toBeVisible()

  const code = new URL(page.url()).hash.replace('#p=', '')
  await page.goto(`#edit/${code}`)

  // Nothing stores whether it is a cross — the line is read back off the record.
  const line = page.getByLabel('Cross', { exact: true })
  await expect(line).toHaveValue('warocqueanum × papillilaminum')

  // Without a × it is a species, and the cross is gone rather than hidden.
  await line.fill('warocqueanum')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Koningin' })).toBeVisible()
  await expect(page.getByText('Anthurium warocqueanum').first()).toBeVisible()
  await expect(page.getByText('papillilaminum')).toHaveCount(0)
})

test('promoting a wish keeps its code and its history', async ({ page }) => {
  await page.goto('#new/wish')
  await page.getByLabel('Genus').fill('Philodendron')
  await page.getByLabel('Species', { exact: true }).fill('spiritus-sancti')
  await page.getByLabel('Note').fill('One day')
  // A wish is the species and a note, nothing else: there is no name field
  // here, so the name it carries is the one its species makes.
  await page.getByRole('button', { name: 'Add to wishlist' }).click()

  // Saving a wish returns to the Wishlist it was added from — it has no
  // detail page of its own to land on instead.
  await expect(page.getByRole('heading', { name: 'Wishlist' })).toBeVisible()
  const addLink = page.getByRole('link', { name: 'Add to collection' })
  await expect(addLink).toBeVisible()

  // The row's own link carries the wish's code; that link is the one way
  // from here into the collection.
  const code = new URL(await addLink.getAttribute('href') as string, page.url()).hash.replace(
    '#have/',
    '',
  )
  expect(code).toMatch(/^[A-Z0-9]{3}-[0-9A-F]{4}$/)

  // A wish has no name of its own — the species is all it carries until you
  // own it, so naming it is part of taking it into the collection.
  await addLink.click()

  // Promoting is the first moment a name can be typed, and the form opens
  // holding the one the wish already had rather than an empty field.
  const nameField = page.getByLabel('Name', { exact: true })
  await expect(nameField).toHaveValue('Philodendron spiritus-sancti')
  await nameField.fill('Ranker')
  await page.getByRole('button', { name: 'Add to the collection' }).click()

  // Wait for the save to land before reading the URL, or you are asserting on
  // the form you were still standing on.
  // The care card only exists for a plant you actually have.
  await expect(main(page).getByText('Last watered')).toBeVisible()

  // Same record, same code: a promotion is one flag, not a new plant.
  await expect(page).toHaveURL(new RegExp(`#p=${code}$`))
  await expect(page.getByRole('heading', { name: 'Ranker' })).toBeVisible()
})

test('where it came from is written on the page, in its own sheet, once the plant exists', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // New asked only for what a plant needs to exist; the page says what is not
  // written down yet, where it will be read.
  await page.getByRole('button', { name: 'Add where it came from' }).click()
  const from = page.getByLabel('From whom', { exact: true })
  await from.fill('Anna')
  await from.press('Tab')
  // Trade and gift are said; bought is what choosing nothing means.
  await page.getByRole('radio', { name: 'Gift' }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(main(page).getByText('Gift · Anna')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add where it came from' })).toHaveCount(0)
})

test('a place typed once is offered the next time', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Kolos', 'Hallway · floor')

  // The whole list opens on focus — you need not remember how it starts.
  await page.goto('#new')
  await page.getByLabel('Place').click()
  const offered = page.getByRole('option', { name: /Hallway · floor/ })
  await expect(offered).toHaveCount(1)
  await offered.click()
  await expect(page.getByLabel('Place')).toHaveValue('Hallway · floor')

  // Something new is offered as new, rather than silently matching nothing.
  await page.getByLabel('Place').fill('Balkon')
  await expect(page.getByRole('option', { name: /Add as a new place/ })).toBeVisible()
})

test('a plant you have fills in what it is, and only that', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruyère', 'Kitchen')

  await page.goto('#new')
  await page.getByLabel('Genus').fill('Mon')
  await page.getByRole('option', { name: /Gruyère/ }).click()

  await expect(page.getByLabel('Genus')).toHaveValue('Monstera')
  await expect(page.getByLabel('Species', { exact: true })).toHaveValue('deliciosa')
  // Where it lives is the new plant's own, and so is its name.
  await expect(page.getByLabel('Place')).toHaveValue('')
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
  await expect(main(page).getByText('Anthurium', { exact: true })).toBeVisible()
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

  // The one Monstera is not a run. It goes to the drawer at the foot, which is
  // not a genus \u2014 so its row puts the genus back.
  await expect(main(page).getByText('One of each', { exact: true })).toBeVisible()
  await expect(main(page).getByRole('link', { name: /Gruy\u00e8re/ })).toContainText(
    'Monstera deliciosa',
  )

  // Nothing above a row is saying where the plant stands, so the Place column
  // says it.
  await expectPlaceShown(page, /Fluweel/, 'Living room')
})

/** The line under the water that today's waterings fold into. */
function wateredLine(page: Page) {
  return main(page).getByRole('button', { name: /^Watered today/ })
}

/** Picks a room on Today, from the list under the room's name. */
async function pickRoom(page: Page, room: string) {
  await main(page).getByRole('button', { name: /^Room: / }).click()
  await page.getByRole('option', { name: new RegExp(`^${room}`) }).click()
}

test('Today leads with the species, and a room is a filter', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')
  await addPlant(page, 'Alocasia zebrina', 'Zebra', 'Bedroom')

  await page.goto('#today')
  const gruyere = main(page).getByRole('link', { name: /Gruy\u00e8re/ })
  const zebra = main(page).getByRole('link', { name: /Zebra/ })

  // Every room: the species first, the name and the room under it.
  await expect(gruyere).toContainText('Monstera deliciosa')
  await expect(gruyere).toContainText('Gruy\u00e8re \u00b7 Living room')

  // A room picked is that room alone, and the room no longer repeats in it.
  const room = main(page).getByRole('button', { name: /^Room: / })
  await pickRoom(page, 'Bedroom')
  await expect(gruyere).toBeHidden()
  await expect(zebra).toBeVisible()
  await expect(zebra).not.toContainText('Bedroom')

  // Into a plant and back, it is still the round in hand.
  await zebra.click()
  await page.goBack()
  await expect(room).toHaveAccessibleName('Room: Bedroom')
  await expect(gruyere).toBeHidden()

  // The app opened again opens on every room.
  await page.reload()
  await expect(gruyere).toBeVisible()
  await expect(room).toHaveAccessibleName('Room: Every room')

  // The keys go through the list as they would a select's.
  await room.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('listbox', { name: 'Room' })).toBeVisible()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(room).toHaveAccessibleName('Room: Living room')
  await expect(page.getByRole('listbox', { name: 'Room' })).toBeHidden()
})

test('a search on the collection is still there after opening a plant', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')

  await page.goto('#collection')
  await page.getByRole('combobox', { name: 'Search the collection' }).fill('Gruy')
  // The suggestions put away, the way reading on past them does.
  await page.keyboard.press('Escape')
  await main(page).getByRole('link', { name: /Gruy\u00e8re/ }).click()
  await page.goBack()

  await expect(page.getByRole('combobox', { name: 'Search the collection' })).toHaveValue(
    'Gruy',
  )
})

test('a plant watered today shows a mark instead of a nought', async ({ page }) => {
  const code = await addPlant(page, 'Hoya carnosa', 'Nore', 'Living room')
  const figure = main(page).getByRole('button', { name: 'Nore: watered today' })

  // Nothing logged is not the same fact as a long time ago, and says so.
  await page.goto('#today')
  await expect(figure).toContainText('never')
  await expect(figure).toHaveAttribute('aria-pressed', 'false')

  await page.goto(`#p=${code}`)
  await water(page)

  // Watered at the plant, it has left the columns, and carries the same mark
  // under "Watered today".
  await page.goto('#today')
  await expect(wateredLine(page)).toHaveText('Watered today \u00b7 1')
  await expect(figure).toHaveCount(0)
  await wateredLine(page).click()
  await expect(figure).toHaveAttribute('aria-pressed', 'true')
  await expect(figure).not.toContainText('days')
})

/**
 * The round from the list: the figure is the button, the row moves to "Watered
 * today", a press there takes it back, and a room picked goes in one.
 */
test('watering from Today is a press on the figure, and another takes it back', async ({
  page,
}) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')
  await addPlant(page, 'Hoya carnosa', 'Nore', 'Bedroom')
  await addPlant(page, 'Alocasia zebrina', 'Zebra', 'Living room')
  await page.goto('#today')

  const figures = main(page).getByRole('button', { name: /: watered today$/ })
  const gruyere = main(page).getByRole('button', { name: 'Gruy\u00e8re: watered today' })

  // None logged, so all three are due and tie: the bedroom first, then the
  // living room by name.
  await expect(figures.nth(1)).toHaveAccessibleName('Gruy\u00e8re: watered today')

  await gruyere.click()
  // Ticked where it stands first, then gone to the line, which only counts it
  // once it has arrived.
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')
  await expect(wateredLine(page)).toHaveText('Watered today')
  await expect(gruyere).toHaveCount(0)
  await expect(wateredLine(page)).toHaveText('Watered today \u00b7 1')

  // It is a real entry, and the next visit opens with it under the line.
  await page.reload()
  await expect(wateredLine(page)).toHaveAttribute('aria-expanded', 'false')
  // Already there as the screen opens, not travelling there again: asked once,
  // without waiting for it to leave.
  expect(await gruyere.count()).toBe(0)
  await expect(wateredLine(page)).toHaveText('Watered today \u00b7 1')
  await wateredLine(page).click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')

  // Pressed again, it is taken back, to the place it had.
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')
  await expect(figures.nth(1)).toHaveAccessibleName('Gruy\u00e8re: watered today')
  await expect(wateredLine(page)).toHaveCount(0)

  // Every room is not one press; a room picked, with more than one owed, is.
  await expect(main(page).getByRole('button', { name: /^Water \d/ })).toHaveCount(0)
  await pickRoom(page, 'Living room')
  const all = main(page).getByRole('button', { name: 'Water 2' })
  await expect(all).toHaveCount(1)
  await all.click()
  await expect(wateredLine(page)).toHaveText('Watered today \u00b7 2')
  await expect(main(page).getByText('All done')).toBeVisible()
  await wateredLine(page).click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')
  await expect(main(page).getByRole('button', { name: 'Zebra: watered today' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(all).toBeHidden()
  // Nore, in the bedroom, was not in it.
  await pickRoom(page, 'Every room')
  await expect(main(page).getByRole('button', { name: 'Nore: watered today' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

test('a column of Today keeps the plants of a room together', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Brie', 'Living room')
  await addPlant(page, 'Hoya carnosa', 'Comté', 'Bedroom')
  await addPlant(page, 'Alocasia zebrina', 'Zebra', 'Living room')
  await addPlant(page, 'Hoya linearis', 'Nore', 'Bedroom')
  await page.goto('#today')

  // By name alone the two rooms would be shuffled through each other.
  const figures = main(page).getByRole('button', { name: /: watered today$/ })
  await expect(figures).toHaveCount(4)
  expect(await figures.evaluateAll((all) => all.map((each) => each.getAttribute('aria-label')))).toEqual(
    ['Comté', 'Nore', 'Brie', 'Zebra'].map((name) => `${name}: watered today`),
  )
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

  const figure = (name: string) => main(page).getByRole('button', { name: `${name}: watered today` })
  const column = (title: string) =>
    // The innermost section: the whole list is one too, and holds every heading.
    main(page)
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) })
      .last()
  // A phone folds Later into one line under the water; a desktop shows it.
  const openLater = async (count: number) => {
    const line = main(page).getByRole('button', { name: `${count} for later` })
    // Asked of the viewport rather than of the page, so a line not drawn yet
    // is waited for instead of taken for a desktop. 1280 is `xl`.
    if (page.viewportSize()!.width < 1280) await line.click()
  }

  await expect(column('Tomorrow')).toContainText('Gruyère')
  await expect(figure('Gruyère')).toContainText('/7')
  await expect(column('Due')).toContainText('Comté')

  // Not near their gap yet, each with how many days it has to go.
  await openLater(2)
  await expect(figure('Emmentaler')).toContainText('in 3')
  await expect(figure('Brie')).toContainText('in 2')

  // Always, from Settings: a plant with no rhythm yet is due, and Later holds
  // only the one that has one and is not near it.
  await page.goto('#settings')
  await page.getByLabel('A plant without a rhythm yet').selectOption('0')
  await page.goto('#today')
  await expect(column('Due')).toContainText('Brie')
  await openLater(1)
  await expect(figure('Emmentaler')).toContainText('in 3')
})

test('a late plant still wet is dragged right into Later, and taken back from there', async ({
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

  const column = (title: string) =>
    main(page)
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) })
      .last()
  await expect(column('Late')).toContainText('Gruyère')

  // The same drag on a phone and a desktop: a mouse drags a row now too.
  const row = main(page).locator('div.relative.bg-paper').filter({ hasText: 'Gruyère' }).first()
  const box = await row.boundingBox()
  if (!box) throw new Error('no row to drag')
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + 60, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 110, y)
  await page.mouse.move(box.x + 180, y)
  await page.mouse.up()
  await page.getByRole('button', { name: /^Gruyère: still moist, look again in 4 days/ }).click()

  // Out of Late at once, and the drag did not open the plant on its way.
  // A phone drops an emptied column altogether, so it is the row's own figure
  // that is looked for, not the column.
  await expect(page).toHaveURL(/#today/)
  await expect(main(page).getByRole('button', { name: 'Gruyère: watered today' })).toHaveCount(0)
  const line = main(page).getByRole('button', { name: '1 for later' })
  if (page.viewportSize()!.width < 1280) await line.click()
  const check = main(page).getByRole('button', { name: 'Gruyère: still moist today' })
  await expect(check).toContainText('in 4')

  // Not a watering: the history has nothing new, and the days still count on.
  await check.click()
  await expect(column('Late')).toContainText('Gruyère')
  await expect(main(page).getByRole('button', { name: 'Gruyère: watered today' })).toContainText('10')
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
  await expect(main(page).getByRole('img', { name: 'Dormant' })).toBeVisible()

  await page.goto('#collection')
  // Still in the collection, unfiltered — not behind the archive word.
  await expect(main(page).getByRole('link', { name: /Winter/ })).toBeVisible()
  await expect(main(page).getByRole('img', { name: 'Dormant' }).first()).toBeVisible()

  // And out of the list you water from.
  await page.goto('#today')
  await expect(main(page).getByRole('link', { name: /Winter/ })).toBeHidden()
})

test('Settings says which version is running', async ({ page }) => {
  await page.goto('#settings')
  await expect(page.getByText(/^(Version \d+\.\d+\.\d+|Local build) · What changed$/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'What changed' })).toHaveAttribute(
    'href',
    /\/releases$/,
  )
})

test('a new screen starts at its top, not where the last one was left', async ({ page }) => {
  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')

  // Settings is the one screen long enough to scroll at either size.
  await page.goto('#settings')
  await page.evaluate(() => window.scrollTo(0, 400))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

  // A real click on the nav, not page.goto: a browser navigation would not
  // exercise the thing under test.
  await page.getByRole('link', { name: 'Collection' }).first().click()
  await expect(page).toHaveURL(/#collection/)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('going back puts you where you were', async ({ page }) => {
  // Only observable on a phone. The desktop sidebar sits in normal flow, so
  // reaching the nav from halfway down a screen means scrolling up to it
  // first — by the time the link is clicked the page is already at its top,
  // and there is no position left to restore.
  test.skip(isWide(page), 'the desktop nav cannot be reached from a scrolled page')

  await addPlant(page, 'Monstera deliciosa', 'Gruy\u00e8re', 'Living room')

  await page.goto('#settings')
  await page.evaluate(() => window.scrollTo(0, 400))
  const parked = await page.evaluate(() => window.scrollY)

  await page.getByRole('link', { name: 'Collection' }).first().click()
  await expect(page).toHaveURL(/#collection/)

  await page.goBack()
  await expect(page).toHaveURL(/#settings/)
  // Polled: the screen has to mount before the offset is reachable, and
  // WebKit puts the page back at 0 after the handler has already run.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(parked)
})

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

test('logging still works with every request failing', async ({ page, context }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // Writes go to IndexedDB, so nothing about them should touch the network.
  await context.route('**/*', (route) => route.abort())

  await water(page)
  await expect(main(page).getByText('today', { exact: true }).first()).toBeVisible()

  await context.unroute('**/*')
})

test('light and dark are both painted, and neither is transparent', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('#today')

    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    expect(background).not.toBe('rgba(0, 0, 0, 0)')
    expect(background).not.toBe('transparent')
  }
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
  await openHistory(page)
  await expect(main(page).getByText('Photo', { exact: true })).toBeVisible()

  await removeEntry(page, 'Photo', /Delete photo of/)
  await expect(photo).toBeHidden()
})

test('a double tap in the log sheet logs one entry', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  await openLogSheet(page)
  await pressTwiceAtOnce(page.getByRole('button', { name: 'New leaf', exact: true }))

  await openHistory(page)
  await expect(page.getByText('1 entry')).toBeVisible()
})

test('a place added twice at once is one place', async ({ page }) => {
  await page.goto('#settings')
  await page.getByLabel('New place').fill('Balkon')
  await pressTwiceAtOnce(page.getByRole('button', { name: 'Add place' }))

  await expect(page.getByLabel('Rename Balkon')).toHaveCount(1)
})

test('a photo attached to a new leaf is one entry, not two', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // Open the sheet the way this viewport offers it.
  await openLogSheet(page)

  // Attach the photograph first, then say what it was — the sheet treats it as
  // a property of the entry, like the date.
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Take a photo' }).click()
  await (await chooser).setFiles({
    name: 'leaf.png',
    mimeType: 'image/png',
    buffer: png(1200, 1600),
  })

  await page.getByRole('button', { name: 'New leaf', exact: true }).click()

  await openHistory(page)
  await expect(main(page).getByText('New leaf', { exact: true })).toHaveCount(1)
  await expect(main(page).getByRole('img', { name: /Photographed/ })).toBeVisible()

  // One entry carrying a picture, so it is also the plant's picture now.
  await expect(page.getByRole('img', { name: /Gruyère, photographed/ })).toBeVisible()
})

test('a note opens under the photo it belongs to, and is one entry with it', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)
  await openLogSheet(page)

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Take a photo' }).click()
  await (await chooser).setFiles({ name: 'aerial.png', mimeType: 'image/png', buffer: png(1200, 1600) })

  // The form opens in place: the photo is still on screen above it, and the
  // sheet never went anywhere a back arrow would return from.
  await page.getByRole('button', { name: 'Note', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Retake' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Back' })).toHaveCount(0)

  await dialog.getByLabel('Note').fill('First aerial root')
  await dialog.getByRole('button', { name: 'Save note' }).click()

  // A phone lands on History by itself, where the entry just written is.
  const historyTab = page.getByRole('tab', { name: 'history' })
  if (await historyTab.isVisible()) await expect(historyTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('1 entry')).toBeVisible()
  await expect(main(page).getByText('First aerial root')).toBeVisible()
  await expect(main(page).getByRole('img', { name: /Photographed/ })).toBeVisible()
})

test('editing a note has no way back to the actions', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)
  await openLogSheet(page)
  await page.getByRole('button', { name: 'Note', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Note').fill('Moved to the window')
  await page.getByRole('button', { name: 'Save note' }).click()

  await openHistory(page)
  const edit = page.getByRole('button', { name: /^Change note of/ })
  // A phone reaches it by dragging the row; this checks the sheet, not the
  // gesture, so it takes the desktop's keyboard button.
  if ((page.viewportSize()?.width ?? 0) < 768) return
  await edit.press('Enter')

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

  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Take a photo' }).click()
  await (await chooser).setFiles({
    name: 'wet.png',
    mimeType: 'image/png',
    buffer: png(1200, 1600),
  })
  await page.getByRole('dialog').getByRole('button', { name: 'Water', exact: true }).click()

  // Still one watering — and the picture came with it. Photographs are filed
  // under an event id, so the bytes have to move to the entry that stands or
  // the row promises a picture that never loads.
  await openHistory(page)
  await expect(page.getByText('1 entry')).toBeVisible()
  await expect(main(page).getByRole('img', { name: /Photographed/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Gruyère, photographed/ })).toBeVisible()
})

test("the picture that stands for the plant is chosen from the photograph's corner", async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  // Two photographs, taken the same day, told apart by their shape: landscape
  // first, then portrait. Both would print the same date, so the assertion
  // reads the stored pixels instead.
  await addPhotoFromHero(page, png(2400, 1200)) // kept at 1600 × 800
  await addPhotoFromHero(page, png(1200, 2400)) // kept at 800 × 1600

  const hero = page.getByRole('img', { name: /Gruyère, photographed/ })
  const heroWidth = () => hero.evaluate((image) => (image as HTMLImageElement).naturalWidth)

  // The newest wins on its own, with nothing chosen.
  await expect.poll(heroWidth).toBe(800)

  await page.getByRole('button', { name: "Choose the plant's photo" }).filter({ visible: true }).click()
  const choices = page.getByRole('radiogroup', { name: "The plant's photo" }).getByRole('radio')
  await expect(choices).toHaveCount(3) // "Newest", then the two photographs

  // Index 2 is the older, landscape one: the list runs newest first after
  // "Newest" itself.
  await choices.nth(2).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  await expect(hero).toBeVisible()
  await expect.poll(heroWidth).toBe(1600)
})

test('every photograph opens in one viewer, and one of them can be made the plant', async ({ page }) => {
  const code = await addPlant(page, 'Monstera deliciosa', 'Gruyère')
  await page.goto(`#p=${code}`)

  await addPhotoFromHero(page, png(2400, 1200)) // kept at 1600 × 800
  await addPhotoFromHero(page, png(1200, 2400)) // kept at 800 × 1600

  // A desktop says it in words under the photograph; a phone and the size in
  // between make the photograph itself the way in.
  if (isWide(page)) await page.getByRole('link', { name: 'All photos', exact: true }).click()
  else await page.getByRole('link', { name: 'All photos of Gruyère' }).click()

  // It opens at the plant's own photo — the newest — and counts oldest first.
  const picture = page.getByRole('img', { name: /Gruyère, photographed/ })
  const pictureWidth = () => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth)
  await expect.poll(pictureWidth).toBe(800)
  await expect(page.getByText('The plant’s photo').filter({ visible: true })).toBeVisible()

  // Step back to the older one and make it the plant's.
  await page.getByRole('button', { name: /^Photographed/ }).first().click()
  await expect.poll(pictureWidth).toBe(1600)
  await page.getByRole('button', { name: 'Use as the plant’s photo' }).click()
  await expect(page.getByText('The plant’s photo').filter({ visible: true })).toBeVisible()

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
test('the sachets count down on Today, ask to be replaced, and reset in one sheet', async ({
  page,
}) => {
  await page.goto('#settings')
  await page.getByRole('button', { name: 'Sachets are hanging' }).click()
  await page.getByRole('button', { name: 'Hang them' }).click()

  await page.goto('#today')
  await expect(page.getByText(/Sachets from week \d+ · 28 days left/)).toBeVisible()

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
  await openChore(page, 'Sachets')
  await expect(
    page.getByText('Order new sachets: the ones from week 34 run out tomorrow.').filter({ visible: true }),
  ).toBeVisible()

  await hungDaysAgo(31)
  await openChore(page, 'Sachets')
  await expect(
    page
      .getByText('The sachets from week 34 ran out 3 days ago. Hang the next ones.')
      .filter({ visible: true }),
  ).toBeVisible()

  // The reset opens on this week and today, not on what is hanging — the old
  // batch is the thing being replaced.
  await page.getByRole('button', { name: 'New sachets hung' }).click()
  await expect(page.getByRole('dialog', { name: 'New sachets' })).toBeVisible()
  await expect(page.getByLabel('Week on the packet')).not.toHaveValue('34')
  await page.getByRole('button', { name: 'Hang them' }).click()

  await expect(page.getByText(/28 days left/)).toBeVisible()
  await expect(page.getByText('Hang the next ones.')).toBeHidden()

  // Taking them down is what switches the reminder off: there is no second
  // state where a record exists and Today says nothing about it.
  await page.goto('#settings')
  await page.getByRole('button', { name: 'Take down' }).click()
  await page.getByRole('button', { name: 'Take them down' }).click()
  await page.goto('#today')
  await expect(page.getByText(/28 days left/)).toBeHidden()
})

/**
 * Open a chore on Today: a tile that opens its rows in a sheet, under the
 * title on a phone and in the title's row on a desktop.
 */
async function openChore(page: Page, title: string) {
  await page.getByRole('button', { name: new RegExp(`^${title}: `) }).click()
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

  await openChore(page, 'Empty the cachepots')
  const gruyere = page.getByRole('button', { name: 'Gruyère: cachepot emptied' })
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Emmentaler: cachepot emptied' })).toBeVisible()
  // Hydro has no cachepot to empty.
  await expect(page.getByRole('button', { name: 'Brie: cachepot emptied' })).toBeHidden()

  // A tick is written, survives a reload, and stays on its row for the day.
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await openChore(page, 'Empty the cachepots')
  await expect(gruyere).toHaveAttribute('aria-pressed', 'true')

  // Pressed again, it is taken back.
  await gruyere.click()
  await expect(gruyere).toHaveAttribute('aria-pressed', 'false')

  // All of them in one press; done, the chore folds to a line that says so.
  await page.getByRole('button', { name: 'All emptied' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Cachepots done for today' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gruyère: cachepot emptied' })).toBeHidden()

  // The emptying is a chore, not a moment in the plant's life.
  await page.goto('#p=MON-0001')
  await openHistory(page)
  await expect(main(page).getByText('Pot emptied')).toBeHidden()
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
  // The service worker passes these requests on itself, and a request that
  // goes through it never reaches \`page.route\` — so the real iNaturalist
  // would answer instead of the one each test describes.
  test.use({ serviceWorkers: 'block' })

  test('a plant nobody here has yet is found by its common name, and fills in both', async ({ page }) => {
    await answerNames(page, {
      inaturalist: {
        'mini monst': [
          { name: 'Rhaphidophora tetrasperma', rank: 'species', preferred_common_name: 'mini monstera' },
          { name: 'Monsteroideae', rank: 'subfamily' },
        ],
      },
    })

    await page.goto('#new')
    await page.getByLabel('Genus').fill('mini monst')
    const listbox = page.getByRole('listbox', { name: 'Suggestions' })
    await expect(listbox.getByRole('group', { name: 'iNaturalist · fills in what it is' })).toBeVisible()
    // Not a subfamily: nothing a plant is labelled with.
    await expect(listbox.getByText('Monsteroideae')).toHaveCount(0)

    await listbox.getByRole('option', { name: /Rhaphidophora tetrasperma/ }).click()
    await expect(page.getByLabel('Genus')).toHaveValue('Rhaphidophora')
    await expect(page.getByLabel('Species', { exact: true })).toHaveValue('tetrasperma')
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

    await page.goto('#new')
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

    await page.goto('#new')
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

    await page.goto('#new')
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

    await page.goto('#settings')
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
  await expect(page.getByRole('heading', { name: 'Gruyère' })).toBeVisible()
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
  await expect(main(page).getByRole('link', { name: /Gruyère/ })).toBeVisible()
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen.join())
  expect(seen).not.toContain('Nothing here yet')
})
