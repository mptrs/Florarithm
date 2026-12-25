/**
 * The app icon: a plant in its pot, on the shelf.
 *
 *   node design/app-icon/build.mjs
 *
 * Writes every icon in `public/`. The leaves come out of the app's own
 * `src/art/leaf.ts` and the colours out of its tokens, so change it here and
 * run it again; never edit the files in `public/` by hand.
 *
 * It is drawn three times, because one drawing does not survive every size:
 *   full   the home screen
 *   tab    16px in a browser tab: no veins, bigger pot, air between the leaves
 *   mask   Android cuts a circle out of it, so everything moves inwards
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { makeLeaf } = await vite.ssrLoadModule('/src/art/leaf.ts')
await vite.close()

const styles = readFileSync(`${root}src/styles.css`, 'utf8')
const color = (name) => {
  const found = styles.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`))
  if (!found) throw new Error(`no --color-${name}`)
  return found[1]
}

const SIZE = 512
const WALL = color('paint-butter')
/** Light half, dark half, veins: the plain Alocasia of the app. */
const FRONT = ['#3f7a52', '#2f6243', '#cfe6c4']
const BACK = ['#4d8a57', '#3a6f49', '#d8ecca']
const STEM = '#5d8a4f'
const POT = { base: '#c9744f', lit: '#d4906f', dark: '#ac6345' }

const round = (n) => Math.round(n * 10) / 10
const path = (points) => 'M' + points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L') + 'Z'
const fill = (d, c) => `<path d="${d}" fill="${c}"/>`

/** A line that starts `from` wide and ends `to` wide, the way a vein does. */
function taper(points, from, to) {
  const left = []
  const right = []
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)]
    const [bx, by] = points[Math.min(points.length - 1, i + 1)]
    const long = Math.hypot(bx - ax, by - ay) || 1
    const half = (from + ((to - from) * i) / (points.length - 1)) / 2
    const [nx, ny] = [(-(by - ay) / long) * half, ((bx - ax) / long) * half]
    left.push([x + nx, y + ny])
    right.push([x - nx, y - ny])
  })
  return path([...left, ...right.reverse()])
}

let leaves = 0
/** `gap` is a rim of wall round the leaf, to lift it off the ones behind. */
function leaf(greens, at, { veins, gap = 0, behind = '' }) {
  const drawn = makeLeaf({ shape: 'heart' }, { width: [1, 1], bend: 0, lit: -1, ...at })
  const [left, right] = drawn.sides
  const outline = path([...left.edge, ...[...right.edge].reverse()])
  const shaded = drawn.sides.find((side) => side.side !== drawn.lit)
  const id = `leaf${++leaves}`

  let svg = gap ? `<path d="${outline}" fill="${WALL}" stroke="${WALL}" stroke-width="${gap}" stroke-linejoin="round"/>` : ''
  svg += behind
  svg += `<clipPath id="${id}"><path d="${outline}"/></clipPath><g clip-path="url(#${id})">`
  svg += fill(outline, greens[0]) + fill(path([...shaded.edge, ...[...drawn.midrib].reverse()]), greens[1])
  if (veins) {
    const ribs = drawn.sides.flatMap((side) => side.veins.slice(1, 6)).map((vein) => {
      // On past the edge, so it is the leaf that cuts it off.
      const [a, b] = vein.slice(-2)
      return taper([...vein, [b[0] + (b[0] - a[0]) * 0.3, b[1] + (b[1] - a[1]) * 0.3]], 6.9, 1.9)
    })
    svg += fill(ribs.join(''), greens[2]) + fill(taper(drawn.midrib, 10.4, 4), greens[2])
  }
  return `${svg}</g>`
}

function pot(top, bottom, width) {
  const mid = SIZE / 2
  const rim = top + (bottom - top) * 0.26
  const [wide, foot, half] = [width * 0.42, width * 0.35, width / 2]
  return (
    fill(`M${mid - wide} ${rim}H${mid + wide}L${mid + foot} ${bottom}H${mid - foot}Z`, POT.base) +
    fill(`M${mid + wide * 0.4} ${rim}H${mid + wide}L${mid + foot} ${bottom}H${mid + foot * 0.4}Z`, POT.dark) +
    fill(`M${mid - wide} ${rim}H${mid + wide}L${mid + wide * 0.97} ${rim + 9}H${mid - wide * 0.97}Z`, POT.dark) +
    fill(`M${mid - half} ${top}H${mid + half}V${rim}H${mid - half}Z`, POT.lit) +
    fill(`M${mid + width * 0.2} ${top}H${mid + half}V${rim}H${mid + width * 0.2}Z`, POT.base)
  )
}

const wall = fill(`M0 0H${SIZE}V${SIZE}H0Z`, WALL)
const shelf = (y) =>
  fill(`M0 ${y}H${SIZE}V${SIZE}H0Z`, color('wood')) + fill(`M0 ${y}H${SIZE}V${y + 16}H0Z`, color('wood-edge'))

const SHELF = 440

function plant(tab) {
  const stem = (d) => `<path d="${d}" fill="none" stroke="${STEM}" stroke-width="${tab ? 20 : 12}" stroke-linecap="round"/>`
  const left = tab ? { x: 128, y: 184, dir: -40, length: 188 } : { x: 142, y: 166, dir: -38, length: 176 }
  const right = tab ? { x: 384, y: 204, dir: 40, length: 184 } : { x: 378, y: 222, dir: 46, length: 148 }
  const front = tab ? { x: 256, y: 104, dir: 0, length: 216 } : { x: 262, y: 92, dir: 5, length: 206 }
  const veins = !tab
  return (
    stem(`M250 330C240 270 190 240 ${left.x} ${left.y + 4}`) +
    stem(`M262 330C272 285 325 262 ${right.x} ${right.y + 4}`) +
    leaf(BACK, left, { veins }) +
    leaf(BACK, right, { veins }) +
    leaf(FRONT, front, {
      veins,
      gap: tab ? 26 : 9,
      behind: stem(`M260 330C286 300 284 260 ${front.x} ${front.y}`),
    }) +
    pot(tab ? 306 : 318, SHELF, tab ? 214 : 198)
  )
}

const svg = (body, radius = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">` +
  (radius
    ? `<clipPath id="corners"><rect width="${SIZE}" height="${SIZE}" rx="${radius}"/></clipPath><g clip-path="url(#corners)">${body}</g>`
    : body) +
  '</svg>\n'

const full = wall + shelf(SHELF) + plant(false)
const tab = wall + shelf(SHELF) + plant(true)
const mask = `${wall}${shelf(396)}<g transform="translate(256 396) scale(.78) translate(-256 ${-SHELF})">${plant(false)}</g>`

const write = (name, data) => writeFileSync(`${root}public/${name}`, data)
write('favicon.svg', svg(tab, 96))
write('icon.svg', svg(full, 96))

const browser = await chromium.launch()
const png = async (name, size, drawing) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const src = `data:image/svg+xml,${encodeURIComponent(drawing)}`
  await page.setContent(`<body style="margin:0"><img src="${src}" width="${size}" height="${size}" style="display:block">`)
  await page.locator('img').evaluate((img) => img.decode())
  write(name, await page.screenshot({ omitBackground: true }))
  await page.close()
}
// For a browser that does not read an SVG here.
await png('favicon-32.png', 32, svg(tab, 96))
// iOS rounds the corners itself and turns anything see-through black.
await png('apple-touch-icon.png', 180, svg(full))
await png('icon-192.png', 192, svg(full, 96))
await png('icon-512.png', 512, svg(full, 96))
await png('icon-maskable-512.png', 512, svg(mask))
await browser.close()
