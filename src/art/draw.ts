import { KINDS, type Green, type Kind, type KindId, type Pattern, type PotName } from './kinds'
import { nightGreen, nightPair } from './night'
import { lerp, makeLeaf, type Leaf, type LeafSpec, type Pt } from './leaf'

/**
 * A plant in its pot, as an SVG.
 *
 * The same request always gives the same drawing: anything that looks like
 * chance — where a fleck falls, which half of a leaf is white — comes out of
 * the plant's own code, so a plant never changes its face between two visits.
 */
export type Drawing = {
  kind: KindId
  patterns: readonly Pattern[]
  /** 1 for the first of its kind, 2 for the next. Turns the leaves, drops one,
   *  and takes the next pot, so two of the same plant can be told apart. */
  nth: number
  /** What the flecks are seeded with: the plant's code. */
  seed: string
  /** Leaves hanging, and greyer: a plant that is late for water. */
  thirsty?: boolean
  /** For the front of a seed packet: only what is above the soil, drawn as
   *  large as the packet allows. */
  packet?: boolean
  /** In the greens that stand out from a dark wall: see `night.ts`. A packet
   *  is printed paper and never is. */
  night?: boolean
}

/** Every drawing has this shape, so a shelf can reserve the room for it. */
export const DRAWING_WIDTH = 380
export const DRAWING_HEIGHT = 470

const POT_COLORS: Record<PotName, string> = {
  terracotta: '#c9744f',
  sand: '#dccdae',
  blue: '#7f98a8',
  ochre: '#d8a13f',
}
const POT_NAMES = Object.keys(POT_COLORS) as PotName[]

const STEM = '#5d8a4f'
const DRY_STEM = '#8a9150'
/** How far the leaves of a thirsty plant hang. */
const DROOP = 0.85

/** Where the stems leave the soil. */
const SOIL: Pt = [200, 340]

type Plant = { stems: Pt[][]; leaves: Leaf[] }

const path = (points: readonly Pt[], closed = false) =>
  'M' + points.map((p) => `${round(p[0])} ${round(p[1])}`).join('L') + (closed ? 'Z' : '')
const round = (n: number) => String(Math.round(n * 10) / 10)

const mix = (from: string, to: string, t: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(lerp(parseInt(from.slice(i, i + 2), 16), parseInt(to.slice(i, i + 2), 16), t))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')

const stemCurve = (from: Pt, via: Pt, to: Pt, steps = 10): Pt[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const on = (j: 0 | 1) => (1 - t) ** 2 * from[j] + 2 * (1 - t) * t * via[j] + t * t * to[j]
    return [on(0), on(1)]
  })

/** The direction a curve runs in at one of its points, in degrees off down. */
function heading(curve: readonly Pt[], i: number): number {
  const before = curve[Math.max(0, i - 1)]!
  const after = curve[Math.min(curve.length - 1, i + 1)]!
  return (Math.atan2(after[0] - before[0], after[1] - before[1]) * 180) / Math.PI
}

function growLeaves(kind: Extract<Kind, { form: 'leaves' }>, look: number, dry: number): Plant {
  const { upright } = kind
  const longest = Math.max(...kind.leaves.map((l) => l[3]))
  let layout = kind.leaves.map((l) => [...l] as [number, number, number, number, number, number, number])
  if (look > 1) {
    layout = layout.map((l, i) => {
      const [x, y, dir, length, left, right, bend] = l
      const turned: typeof l = look % 2 === 0 ? [400 - x, y, -dir, length, right, left, -bend] : l
      if (upright) turned[3] *= [1, 0.86, 0.94, 1.08, 0.9][(i + look) % 5]!
      else if (look >= 3 && length !== longest) {
        turned[1] += 18
        turned[3] *= 0.9
      }
      return turned
    })
    if (layout.length > 3 && !upright) layout.pop()
    else if (!upright) {
      const right = look % 2 === 0
      layout.unshift([right ? 292 : 108, 250, right ? 42 : -42, longest * 0.52, 0.85, 0.9, right ? -0.15 : 0.15])
    }
  }

  const stems: Pt[][] = []
  const leaves = layout.map((l) => {
    let [x, y, dir, , left, right, bend] = l
    if (dry && upright) {
      const side = dir < 0 ? -1 : 1
      const off = 180 - Math.abs(dir)
      if (kind.shape === 'sword' && !kind.cane) bend *= 1 + 3 * dry
      else {
        // Long blades already lean: as much again and they leave the picture.
        const give = kind.shape === 'blade' ? 0.35 : 1
        dir = side * (180 - (off + 22 * dry * give))
        bend = off < 5 ? 0.55 * dry : bend - side * 0.75 * dry * (off > 50 ? 0.4 : 1) * give
      }
    } else if (dry && !kind.potInFront) {
      const side = Math.sign(x - 200) || 1
      x = 200 + (x - 200) * (1 + 0.1 * dry) + side * 8 * dry
      y += (kind.shape === 'round' ? 46 : 70) * dry
      dir = lerp(dir, -side * 4, 0.75 * dry)
      left = lerp(left, 0.72, dry * 0.8)
      right = lerp(right, 0.72, dry * 0.8)
      bend *= 1 - dry
    }
    if (!upright) {
      stems.push(
        stemCurve(
          [SOIL[0] + (x - 200) * 0.12, SOIL[1]],
          [200 + (x - 200) * (dry ? 0.55 : 0.35), lerp(SOIL[1], y, dry ? 1.12 : 0.75)],
          [x, y],
        ),
      )
    }
    return makeLeaf(kind, { x, y, dir, length: l[3], width: [left, right], bend, lit: x < 200 ? -1 : 1 })
  })
  if (kind.cane) {
    for (const o of [-5, -2, 1, 4]) stems.push([[200 + o, 342], [200 + o, 232]])
  }
  return { stems, leaves }
}

/** How much higher the pot of one that hangs stands: on a stool, or its
 *  strings would lie on the shelf. */
const STOOL = 150

/** Where the strings of a hanging plant end, and what they bend round: over
 *  the rim, and straight down. From the back to the front. */
const FALLS = [
  [126, 350, 122, 128],
  [274, 362, 278, 126],
  [92, 384, 94, 130],
  [310, 372, 308, 134],
  [112, 416, 110, 142],
  [290, 410, 292, 144],
  [140, 398, 140, 148],
  [262, 390, 262, 148],
  [170, 276, 172, 140],
  [234, 318, 232, 142],
] as const

/** The same for broad leaves, which fill the room with fewer strings and only
 *  read as leaves with air between them. */
const BROAD_FALLS = [
  [84, 366, 88, 126],
  [318, 404, 316, 128],
  [122, 428, 118, 138],
  [274, 336, 276, 138],
  [166, 262, 166, 136],
] as const

/** In front of the pot. Only on a packet, which has no pot to hide. */
const FRONT = [
  [186, 372, 184, 146],
  [216, 398, 218, 146],
  [201, 336, 203, 150],
] as const

/** Thin leaves down a string, turn by turn and no two at quite the same
 *  angle: in pairs at even steps they read as arrows. */
function needles(string: readonly Pt[], n: number, every: number) {
  const out: ((length: number, width: number, dry: number) => LeafSpec)[] = []
  let gone = 0
  let next = 8
  for (let i = 1; i < string.length; i++) {
    const [x, y] = string[i]!
    gone += Math.hypot(x - string[i - 1]![0], y - string[i - 1]![1])
    if (gone < next && i < string.length - 1) continue
    next = gone + every
    const k = out.length
    const side = (k + n) % 2 ? 1 : -1
    const last = i === string.length - 1
    const open = last ? 4 : 24 + ((k * 7 + n * 5) % 5) * 7
    const along = heading(string, i)
    out.push((length, width, dry) => ({
      x,
      y,
      dir: along + side * open * (1 - 0.5 * dry),
      length: length * (0.86 + ((k * 3 + n) % 4) * 0.09),
      width: [width, width],
      bend: -0.35 * side,
      lit: side,
    }))
  }
  return out
}

/** Broad leaves down a string: two at every joint, a little askew, and one at
 *  the tip. */
function pairs(kind: Extract<Kind, { form: 'trail' }>, string: readonly Pt[], n: number, dry: number): Leaf[] {
  const out: Leaf[] = []
  let gone = 0
  let next = kind.every * (0.5 + (n % 3) * 0.2)
  let joint = 0
  for (let i = 1; i < string.length; i++) {
    const [x, y] = string[i]!
    gone += Math.hypot(x - string[i - 1]![0], y - string[i - 1]![1])
    const last = i === string.length - 1
    if (gone < next && !last) continue
    next = gone + kind.every
    joint++
    const along = heading(string, i)
    // Smaller towards the tip, where the leaves are young.
    const length = kind.length * (1.04 - (0.3 * i) / string.length)
    for (const side of last ? ([1] as const) : ([-1, 1] as const)) {
      const open = last ? 6 : 50 + ((joint * 5 + n * 3 + side) % 4) * 6
      out.push(
        makeLeaf(kind, {
          x,
          y,
          dir: along + side * open * (1 - 0.45 * dry),
          length,
          width: [kind.width, kind.width * (side > 0 ? 0.85 : 1)],
          bend: -0.2 * side,
          lit: side,
        }),
      )
    }
  }
  return out
}

function growTrail(kind: Extract<Kind, { form: 'trail' }>, look: number, dry: number, packet: boolean): Plant {
  const stems: Pt[][] = []
  const leaves: Leaf[] = []
  const falls = kind.needles ? FALLS : BROAD_FALLS
  const strings = packet ? [...falls, ...(kind.needles ? FRONT : FRONT.slice(1))] : falls
  strings.forEach(([ex, ey, cx, cy], n) => {
    // Each next one hangs a little differently: mirrored, and longer or
    // shorter on one side.
    const flip = look % 2 === 0
    const at = (x: number) => (flip ? 400 - x : x)
    const hang = look > 1 && ey > 300 ? ((n + look) % 3) * -16 : 0
    // A broad leaf at the tip reaches further down than a needle.
    const tip = kind.needles ? 0 : 36 - kind.length
    const string = stemCurve(
      [200, 338 - STOOL],
      [at(cx), cy + dry * 14],
      [at(lerp(ex, 200 + (ex - 200) * 0.86, dry)), ey + hang + tip],
      60,
    )
    stems.push(string)
    if (kind.needles) needles(string, n, kind.every).forEach((spec) => leaves.push(makeLeaf(kind, spec(kind.length, kind.width, dry))))
    else leaves.push(...pairs(kind, string, n, dry))
  })
  return { stems, leaves }
}

function growFronds(kind: Extract<Kind, { form: 'feather' | 'hand' }>, look: number, dry: number): Plant {
  const stems: Pt[][] = []
  const leaves: Leaf[] = []
  for (const [fx, fy] of kind.fronds) {
    const x = (look % 2 === 0 ? 400 - fx : fx) + (fx - 200) * 0.12 * dry
    const y = fy + 60 * dry
    const hand = kind.form === 'hand'
    const stem = stemCurve([200 + (x - 200) * 0.08, 338], [200 + (x - 200) * (hand ? 0.3 : 0.12), lerp(338, y, dry ? 1.05 : 0.75)], [x, y], 30)
    stems.push(stem)
    const lean = (x - 200) * 0.1
    if (kind.form === 'hand') {
      for (const spread of [-100, -52, 0, 52, 100]) {
        leaves.push(
          makeLeaf(kind, {
            x,
            y,
            dir: spread * (1 - 0.4 * dry) + lean,
            length: kind.length * (1 - Math.abs(spread) / 420),
            width: [kind.width, kind.width],
            bend: 0,
            lit: x < 200 ? -1 : 1,
          }),
        )
      }
      continue
    }
    for (let i = 0; i < kind.pairs; i++) {
      const at = Math.min(29, Math.round((0.34 + (0.66 * i) / (kind.pairs - 1)) * 30))
      const [px, py] = stem[at]!
      const along = heading(stem, at)
      const length = kind.length * (0.62 + 0.5 * Math.sin(Math.PI * (0.18 + (0.8 * i) / kind.pairs)))
      for (const side of [-1, 1] as const) {
        leaves.push(
          makeLeaf(kind, {
            x: px,
            y: py,
            dir: along + side * (kind.spread - (14 * i) / kind.pairs - 26 * dry),
            length,
            width: [kind.width, kind.width],
            bend: 0.1 * side,
            lit: side,
          }),
        )
      }
    }
  }
  return { stems, leaves }
}

function grow(kind: Kind, look: number, dry: number, packet: boolean): Plant {
  switch (kind.form) {
    case 'leaves':
      return growLeaves(kind, look, dry)
    case 'trail':
      return growTrail(kind, look, dry, packet)
    default:
      return growFronds(kind, look, dry)
  }
}

/** Chance that is the same every time it is asked. */
function chance(seed: string): () => number {
  let n = 7 + [...seed].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 1)
  return () => (n = (n * 16807) % 2147483647) / 2147483647
}

/** The patches of one pattern on one leaf, each a path and its colour. */
function patches(leaf: Leaf, pattern: Pattern, green: Green, nth: number, rnd: () => number): [string, string][] {
  const out: [string, string][] = []
  const pick = (side: number) => {
    const pair = pattern.colors[Math.floor(rnd() * pattern.colors.length)]!
    return side === leaf.lit ? pair[0] : pair[1]
  }
  const lowest = () => (leaf.at(0.5, 0.8, 1)[1] > leaf.at(0.5, 0.8, -1)[1] ? 1 : -1)
  const either = () => (rnd() < 0.5 ? -1 : 1)
  const whole = (side: number) => path([...leaf.sides[side < 0 ? 0 : 1].edge, ...[...leaf.midrib].reverse()], true)
  const band = (q0: number, q1: number, p0: number, p1: number, side: number, n = 9) =>
    path(
      [
        ...Array.from({ length: n }, (_, k) => leaf.at(lerp(q0, q1, k / (n - 1)), p1, side)),
        ...Array.from({ length: n }, (_, k) => leaf.at(lerp(q1, q0, k / (n - 1)), p0, side)),
      ],
      true,
    )
  const fleck = (side: number, size = 1) => {
    const q = 0.12 + rnd() * 0.76
    const p = 0.15 + rnd() * 0.72
    const w = (0.012 + rnd() * 0.03) * size
    const h = (0.05 + rnd() * 0.12) * size
    return path(
      [
        leaf.at(q - w, p, side),
        leaf.at(q, Math.max(0, p - h), side),
        leaf.at(q + w, p + 0.02, side),
        leaf.at(q + w * 0.3, Math.min(0.99, p + h), side),
      ],
      true,
    )
  }

  switch (pattern.as) {
    case 'edge':
      for (const side of [-1, 1]) out.push([band(0.001, 0.999, 0.7, 1, side, 30), pick(side)])
      break
    case 'core':
      for (const side of [-1, 1]) out.push([band(0.1, 0.9, 0, 0.5, side, 20), pick(side)])
      break
    case 'splash':
      for (let k = 0; k < 13; k++) {
        const side = either()
        out.push([fleck(side, 1.35), pick(side)])
      }
      break
    case 'half': {
      const side = nth % 4 === 3 ? -lowest() : lowest()
      const [pale, second = pale] = pattern.colors
      const shade = (pair: typeof pale, on: number) => pair![on === leaf.lit ? 0 : 1]
      out.push([whole(side), shade(pale, side)])
      // Streaks run the length of the leaf, never across it.
      out.push([band(0.34, 0.9, 0.03, 0.2 + rnd() * 0.12, -side, 20), shade(second, -side)])
      if (nth % 2) out.push([band(0.42, 0.78, 0.45, 0.56, -side, 20), shade(second, -side)])
      if (nth % 3 === 0) out.push([band(0.3, 0.5, 0, 0.42, side, 12), side === leaf.lit ? green[0] : green[1]])
      break
    }
    case 'lower': {
      const side = lowest()
      out.push([whole(side), pick(side)])
      // Every other leaf has some green left, in streaks along the veins.
      if (nth % 2 === 1) {
        for (const q of [0.5, 0.6, 0.71]) {
          out.push([band(q, q + 0.006, 0.12, 0.6 + rnd() * 0.3, side), side === leaf.lit ? green[0] : green[1]])
        }
      }
      break
    }
    case 'mottle': {
      // Blotches with a ragged edge, spread over both halves alike.
      for (let k = 0; k < 14; k++) {
        const side = k % 2 ? 1 : -1
        const q = 0.08 + ((k >> 1) / 7) * 0.84 + rnd() * 0.05
        const p = 0.04 + rnd() * 0.6
        const w = 0.045 + rnd() * 0.045
        const h = 0.26 + rnd() * 0.24
        const ring = Array.from({ length: 11 }, (_, i) => {
          const t = (i / 11) * Math.PI * 2
          const r = 0.6 + rnd() * 0.6
          return leaf.at(q + Math.cos(t) * w * r, Math.min(0.97, Math.max(0, p + h / 2 + (Math.sin(t) * h * r) / 1.6)), side)
        })
        out.push([path(ring, true), pick(side)])
      }
      for (let k = 0; k < 16; k++) {
        const side = either()
        out.push([fleck(side, 0.8), pick(side)])
      }
      break
    }
    case 'marble': {
      const pale = lowest()
      out.push([whole(pale), pick(pale)])
      for (let k = 0; k < 9; k++) out.push([fleck(-pale), pick(-pale)])
      for (let k = 0; k < 9; k++) out.push([fleck(pale), pale === leaf.lit ? green[0] : green[1]])
      break
    }
    case 'sector': {
      const look = (nth + Math.floor(rnd() * 2)) % 4
      const side = either()
      if (look === 0 && leaf.midrib.length > 0) out.push([whole(side), pick(side)])
      else {
        for (let k = 0; k < (look === 1 ? 2 : 3); k++) {
          const on = k % 2 ? -side : side
          const from = 0.06 + rnd() * 0.6
          const to = Math.min(0.98, from + 0.12 + rnd() * 0.2)
          out.push([band(from, to, rnd() < 0.6 ? 0 : 0.35, 1, on), pick(on)])
        }
      }
      for (let k = 0; k < 7; k++) {
        const on = either()
        out.push([fleck(on), pick(on)])
      }
      break
    }
    case 'white': {
      for (const side of [-1, 1]) out.push([whole(side), pick(side)])
      // What is left of the green: a streak on one leaf in two, and flecks.
      if (nth % 2 === 1) {
        const side = either()
        const from = 0.2 + rnd() * 0.4
        out.push([band(from, from + 0.09, 0, 0.8, side), side === leaf.lit ? green[0] : green[1]])
      }
      for (let k = 0; k < 4; k++) {
        const on = either()
        out.push([fleck(on), on === leaf.lit ? green[0] : green[1]])
      }
      break
    }
  }
  return out
}

/** How much lower than wide the picture on a packet is. */
export const PACKET_RATIO = 0.93
/** Where it stops: just above the rim of the pot. */
const GROUND = 334
const HANGING_GROUND = 452

/** The window on a packet. A small plant is brought closer and a wide one runs
 *  off the edges a little, so fourteen packets look like one series. */
function packetWindow(leaves: readonly Leaf[], hangs: boolean): string {
  // One that hangs has its leaves below the rim, so its picture goes on down.
  const ground = hangs ? HANGING_GROUND : GROUND
  let half = 0
  let top = ground
  for (const leaf of leaves) {
    for (const [x, y] of leaf.sides.flatMap((side) => side.edge)) {
      if (y > ground) continue
      half = Math.max(half, Math.abs(x - 200))
      top = Math.min(top, y)
    }
  }
  const width = Math.min(390, Math.max(250, half * 2.08, (ground - top + 22) / PACKET_RATIO))
  const height = width * PACKET_RATIO
  // It has no soil to stand on either: it hangs in the middle.
  const foot = hangs ? ground + (height - (ground - top)) / 2 : ground
  return [200 - width / 2, foot - height, width, height].map(round).join(' ')
}

/** The whole drawing, as the text of an SVG file. */
export function draw({ kind: id, patterns, nth, seed, thirsty = false, packet = false, night = false }: Drawing): string {
  const kind = KINDS[id]
  const hangs = kind.form === 'trail'
  const fine = kind.form === 'trail' && kind.needles === true
  const look = ((nth - 1) % 4) + 1
  const plant = grow(kind, look, thirsty ? DROOP : 0, packet)
  const rnd = chance(seed)
  const evening = night && !packet
  const worn = kind.own ? [kind.own, ...patterns] : patterns
  const all = evening ? worn.map((each) => ({ ...each, colors: each.colors.map(nightPair) })) : worn
  const daylight: readonly Green[] = thirsty
    ? kind.greens.map((g) => [mix(g[0], '#8f9150', 0.55), mix(g[1], '#8f9150', 0.55), mix(g[2], '#d8d6a2', 0.55)] as const)
    : kind.greens
  const greens = evening ? daylight.map(nightGreen) : daylight

  let svg = ''
  const fill = (d: string, color: string) => {
    if (d) svg += `<path d="${d}" fill="${color}" fill-rule="evenodd"/>`
  }
  const line = (d: string, color: string, width: number) => {
    if (d) svg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${round(width)}" stroke-linecap="round"/>`
  }

  const pot = () => {
    const base = POT_COLORS[POT_NAMES[(POT_NAMES.indexOf(kind.pot) + look - 1) % POT_NAMES.length]!]
    const dark = mix(base, '#3a2a20', 0.2)
    fill('M152 362H248L238 446H162Z', base)
    fill('M216 362H248L238 446H208Z', dark)
    fill('M142 340H258V362H142Z', mix(base, '#ffffff', 0.18))
    fill('M218 340H258V362H218Z', base)
    fill('M152 362H248L247 369H153Z', dark)
  }

  line(plant.stems.map((stem) => path(stem)).join(''), thirsty ? DRY_STEM : (kind.stem ?? STEM), fine ? 2.6 : hangs ? 3.2 : 4.4)
  if (!packet && hangs) {
    fill('M160 306H172L156 446H146Z', '#8a6242')
    fill('M228 306H240L254 446H244Z', '#75523a')
    fill('M155 384H245V392H155Z', '#75523a')
    fill('M146 296H254V308H146Z', '#a67a54')
    svg += `<g transform="translate(0 ${-STOOL})">`
    pot()
    svg += '</g>'
  } else if (!kind.potInFront && !packet) pot()
  // Hundreds of needles: each in as few points as it can do with, or one
  // plant weighs as much as five.
  const thinned = (points: readonly Pt[]) =>
    fine ? points.filter((_, k) => k % 6 === 0 || k === points.length - 1) : points
  plant.leaves.forEach((leaf, i) => {
    const green = greens[i % greens.length]!
    const [left, right] = leaf.sides
    fill(path([...thinned(left.edge), ...[...thinned(right.edge)].reverse()], true) + leaf.holes.map((h) => path(h, true)).join(''), green[0])
    const shaded = leaf.sides.find((side) => side.side !== leaf.lit)!
    if (leaf.holes.length === 0 && leaf.midrib.length > 0) {
      fill(path([...thinned(shaded.edge), ...[...thinned(leaf.midrib)].reverse()], true), green[1])
    }
    fill(leaf.sides.flatMap((side) => side.bands.map((b) => path(b, true))).join(''), green[1])
    for (const pattern of all) for (const [d, color] of patches(leaf, pattern, green, i, rnd)) fill(d, color)
    const thin = leaf.small ? 0.6 : 1
    // Feathered leaves and needles are too narrow for veins.
    if (fine) return
    if (kind.form !== 'feather' && kind.form !== 'hand') {
      line(leaf.sides.flatMap((side) => side.veins.map((v) => path(v))).join(''), green[2], kind.vein * thin)
    }
    if (leaf.midrib.length > 0) line(path(leaf.midrib), green[2], 2.6 * thin)
  })
  if (kind.potInFront && !packet) pot()

  const view = packet ? packetWindow(plant.leaves, hangs) : `10 -18 ${DRAWING_WIDTH} ${DRAWING_HEIGHT}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${svg}</svg>`
}
