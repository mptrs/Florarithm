/** Getting past New's first question, for tests that are about what comes after it. */

import type { Page } from '@playwright/test'

/** New opens on one search line; this is the way past it, to the fields. */
export async function writeNew(page: Page, hash = '#new'): Promise<void> {
  await page.goto(hash)
  await page.getByRole('button', { name: 'Not in the list? Write it yourself' }).click()
}

/** Stand it in a room: one that is there already, or a new one. */
export async function choosePlace(page: Page, place: string): Promise<void> {
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: /^Place/ }).click()
  const known = sheet.getByRole('radio', { name: place, exact: true })
  if ((await known.count()) > 0) {
    await known.click()
    return
  }
  const another = sheet.getByRole('radio', { name: 'New place' })
  if ((await another.count()) > 0) await another.click()
  const name = sheet.getByLabel('Name of the place')
  await name.fill(place)
  await name.press('Enter')
}
