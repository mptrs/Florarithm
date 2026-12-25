/**
 * One leaf, as geometry.
 *
 * A shape is half an outline, from where the stem meets the blade to the tip,
 * in a space where the blade is one unit long. Everything on a leaf — its
 * veins, its holes, the pale patches of a variegated one — is placed by two
 * numbers: how far along that outline (`q`, 0 to 1) and how far out from the
 * midrib (`p`, 0 to 1). So a patch follows the leaf it is on, whatever shape
 * that leaf is and however it bends.
 */

export type Pt = readonly [x: number, y: number]

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

type Shape = {
  edge: Pt[]
  /** How much of the outline runs back above the stem: the lobes of a heart. */
  notch: number
  /** Where along the outline each side vein ends. */
  veins: number[]
}

const SHAPES = {
  heart: {
    edge: [[0, 0], [0.05, -0.13], [0.17, -0.25], [0.33, -0.26], [0.45, -0.12], [0.47, 0.08], [0.4, 0.34], [0.25, 0.63], [0.1, 0.86], [0, 1]],
    notch: 0.42,
    veins: [0.16, 0.3, 0.42, 0.53, 0.64, 0.75, 0.86],
  },
  long: {
    edge: [[0, 0], [0.03, -0.07], [0.1, -0.13], [0.18, -0.11], [0.215, 0], [0.21, 0.2], [0.18, 0.45], [0.12, 0.72], [0.05, 0.91], [0, 1]],
    notch: 0.26,
    veins: [0.12, 0.22, 0.31, 0.4, 0.49, 0.58, 0.67, 0.76, 0.85, 0.93],
  },
  arrow: {
    edge: [[0, 0], [0.06, -0.16], [0.14, -0.36], [0.2, -0.4], [0.25, -0.24], [0.29, 0.02], [0.26, 0.3], [0.17, 0.62], [0.07, 0.88], [0, 1]],
    notch: 0.5,
    veins: [0.22, 0.4, 0.52, 0.62, 0.72, 0.82, 0.91],
  },
  oval: {
    edge: [[0, 0], [0.1, 0.03], [0.2, 0.14], [0.26, 0.33], [0.26, 0.55], [0.19, 0.78], [0.08, 0.95], [0, 1]],
    notch: 0.02,
    veins: [0.12, 0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82, 0.91],
  },
  leafy: {
    edge: [[0, 0], [0.13, 0.04], [0.23, 0.2], [0.25, 0.45], [0.17, 0.75], [0.06, 0.95], [0, 1]],
    notch: 0.02,
    veins: [0.25, 0.45, 0.65, 0.83],
  },
  // Long, with high lobes that nearly close over the stem.
  cloak: {
    edge: [[0, 0], [0.025, -0.18], [0.1, -0.35], [0.24, -0.39], [0.38, -0.26], [0.45, -0.02], [0.43, 0.28], [0.32, 0.58], [0.14, 0.86], [0, 1]],
    notch: 0.46,
    veins: [0.27, 0.42, 0.58, 0.76],
  },
  // As wide as it is long, with round lobes and only a few veins.
  plump: {
    edge: [[0, 0], [0.05, -0.16], [0.18, -0.3], [0.38, -0.32], [0.56, -0.18], [0.62, 0.06], [0.56, 0.32], [0.42, 0.58], [0.2, 0.81], [0, 1]],
    notch: 0.42,
    veins: [0.2, 0.38, 0.55, 0.73],
  },
  // A stalk that opens into a long blade.
  blade: {
    edge: [[0, 0], [0.013, 0.02], [0.013, 0.2], [0.035, 0.32], [0.085, 0.48], [0.1, 0.62], [0.075, 0.8], [0.03, 0.94], [0, 1]],
    notch: 0.02,
    veins: [],
  },
  sword: {
    edge: [[0, 0], [0.05, 0.03], [0.065, 0.25], [0.075, 0.5], [0.065, 0.75], [0.03, 0.93], [0, 1]],
    notch: 0.02,
    veins: [],
  },
  round: {
    edge: [[0, -0.42], [0.2, -0.38], [0.4, -0.2], [0.47, 0.05], [0.4, 0.32], [0.2, 0.52], [0, 0.56]],
    notch: 1,
    veins: [0.1, 0.28, 0.46, 0.64, 0.82],
  },
  tear: {
    edge: [[0, -0.2], [0.2, -0.17], [0.36, -0.04], [0.41, 0.14], [0.35, 0.38], [0.2, 0.68], [0.07, 0.9], [0, 1]],
    notch: 0.12,
    veins: [0.2, 0.33, 0.46, 0.59, 0.72, 0.85],
  },
  wide: {
    edge: [[0, 0], [0.06, -0.15], [0.2, -0.29], [0.4, -0.29], [0.54, -0.12], [0.55, 0.1], [0.45, 0.38], [0.27, 0.68], [0.1, 0.89], [0, 1]],
    notch: 0.42,
    veins: [0.14, 0.27, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
  },
  slim: {
    edge: [[0, 0], [0.04, -0.13], [0.13, -0.25], [0.25, -0.25], [0.33, -0.1], [0.33, 0.1], [0.27, 0.38], [0.16, 0.68], [0.06, 0.9], [0, 1]],
    notch: 0.4,
    veins: [0.2, 0.36, 0.5, 0.62, 0.74, 0.86],
  },
  strap: {
    edge: [[0, 0], [0.04, 0.02], [0.07, 0.12], [0.085, 0.35], [0.08, 0.6], [0.05, 0.85], [0, 1]],
    notch: 0.02,
    veins: [0.2, 0.4, 0.6, 0.8],
  },
  shield: {
    edge: [[0, -0.12], [0.13, -0.2], [0.27, -0.14], [0.35, 0.04], [0.35, 0.3], [0.26, 0.6], [0.12, 0.87], [0, 1]],
    notch: 0.12,
    veins: [0.2, 0.34, 0.48, 0.62, 0.76, 0.88],
  },
  ray: {
    edge: [[0, 0], [0.05, -0.1], [0.18, -0.24], [0.36, -0.2], [0.44, 0.0], [0.36, 0.18], [0.21, 0.34], [0.1, 0.48], [0.045, 0.64], [0.025, 0.85], [0, 1.1]],
    notch: 0.4,
    veins: [0.2, 0.34, 0.46, 0.56, 0.66],
  },
  fish: {
    edge: [[0, 0], [0.1, 0.06], [0.2, 0.25], [0.31, 0.52], [0.36, 0.78], [0.24, 0.9], [0.1, 0.9], [0, 0.98]],
    notch: 0.02,
    veins: [0.2, 0.34, 0.48, 0.62, 0.74],
  },
  paddle: {
    edge: [[0, 0], [0.12, 0.02], [0.21, 0.16], [0.24, 0.4], [0.22, 0.66], [0.13, 0.88], [0, 1]],
    notch: 0.02,
    veins: [0.14, 0.24, 0.34, 0.44, 0.54, 0.64, 0.74, 0.84],
  },
  // Six fingers a side, cut nearly to the midrib. The outline here only
  // places the patches; the fingers themselves are drawn in `fingers`.
  flame: {
    edge: [[0, 0], [0.1, 0.02], [0.3, 0.1], [0.36, 0.3], [0.32, 0.55], [0.2, 0.8], [0, 1]],
    notch: 0.02,
    veins: [],
  },
} satisfies Record<string, Shape>

export type ShapeName = keyof typeof SHAPES

export type LeafSpec = {
  x: number
  y: number
  /** Degrees off straight down. */
  dir: number
  length: number
  /** How wide each half is, left then right: a leaf seen at an angle. */
  width: readonly [number, number]
  bend: number
  /** Which half catches the light. */
  lit: -1 | 1
}

export type LeafStyle = {
  shape: ShapeName
  /** Cut in from the edge between the veins, like a Monstera. */
  split?: boolean
  /** Holes along the midrib. */
  holes?: boolean
  /** Darker bands between the veins. */
  ribbed?: boolean
}

export type Side = {
  side: -1 | 1
  edge: Pt[]
  veins: Pt[][]
  bands: Pt[][]
}

export type Leaf = {
  sides: [Side, Side]
  midrib: Pt[]
  holes: Pt[][]
  small: boolean
  lit: -1 | 1
  /** The point `q` along the outline and `p` out from the midrib. */
  at: (q: number, p: number, side: number) => Pt
}

/** A smooth line through every point. */
function smooth(points: readonly Pt[], steps = 10): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const b = points[i]!
    const c = points[i + 1]!
    const a = points[i - 1] ?? b
    const d = points[i + 2] ?? c
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const on = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
      out.push([on(0), on(1)])
    }
  }
  out.push(points[points.length - 1]!)
  return out
}

const OUTLINES = Object.fromEntries(
  Object.entries(SHAPES).map(([name, shape]) => [name, smooth(shape.edge)]),
) as Record<ShapeName, Pt[]>

const CUTS = [0.36, 0.47, 0.58, 0.69, 0.8]

/** A Burle Marx Flame: long fingers that leave the midrib, widen, and curl
 *  towards the tip, with more air between them than leaf. */
function fingers(): { edge: Pt[]; veins: Pt[][] } {
  const edge: Pt[] = [[0, 0]]
  const veins: Pt[][] = []
  const n = 6
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const root = 0.05 + t * 0.7
    const reach = 0.47 * Math.sin(Math.PI * (0.34 + 0.5 * t))
    const drop = lerp(-0.1, 0.24, t)
    const half = lerp(0.05, 0.038, t)
    const tip: Pt = [reach, root + drop + 0.07]
    const elbow: Pt = [reach * 0.62, root + drop * 0.35 - 0.015]
    const up = smooth([[0.028, root - half * 0.75], [elbow[0], elbow[1] - half], [reach * 0.93, tip[1] - half * 1.1], tip], 6)
    const down = smooth([tip, [reach * 0.8, tip[1] - half * 0.1], [elbow[0] * 0.8, elbow[1] + half], [0.028, root + half * 0.75]], 6)
    edge.push(...up, ...down)
    veins.push(smooth([[0, root - 0.01], [elbow[0] * 0.9, elbow[1]], [reach * 0.94, tip[1] - half * 0.3]], 5))
  }
  edge.push(...smooth([[0.028, 0.84], [0.05, 0.9], [0, 1.04]], 6))
  return { edge, veins }
}
const FINGERS = fingers()

export function makeLeaf(style: LeafStyle, spec: LeafSpec): Leaf {
  const { x, y, length, width, bend, lit } = spec
  const { notch, veins } = SHAPES[style.shape]
  const outline = OUTLINES[style.shape]
  const last = outline.length - 1

  const edgeAt = (q: number): Pt => {
    const i = Math.min(last - 1e-6, Math.max(0, q * last))
    const k = Math.floor(i)
    const a = outline[k]!
    const b = outline[k + 1]!
    return [lerp(a[0], b[0], i - k), lerp(a[1], b[1], i - k)]
  }
  /** On the flat leaf, following a vein's curve from midrib to edge. */
  const flat = (q: number, p: number): Pt => {
    const e = edgeAt(q)
    const root = q <= notch ? 0 : ((q - notch) / (1 - notch)) * 0.95
    const via: Pt = [e[0] * 0.6, lerp(root, e[1], 0.32)]
    return [
      2 * (1 - p) * p * via[0] + p * p * e[0],
      (1 - p) ** 2 * root + 2 * (1 - p) * p * via[1] + p * p * e[1],
    ]
  }
  const angle = (spec.dir * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  /** Off the flat leaf onto the plant: bent, scaled, turned and put in place. */
  const place = (pt: Pt, side: number): Pt => {
    const across = pt[0] * side * (side > 0 ? width[1] : width[0])
    let bx = across
    let by = pt[1]
    if (Math.abs(bend) >= 0.01) {
      const turn = bend * pt[1]
      bx = (1 - Math.cos(turn)) / bend + across * Math.cos(turn)
      by = Math.sin(turn) / bend - across * Math.sin(turn)
    }
    bx *= length
    by *= length
    return [x + bx * cos + by * sin, y - bx * sin + by * cos]
  }

  const flame = style.shape === 'flame'
  const half = (side: -1 | 1): Side => {
    let edge: Pt[]
    if (flame) edge = FINGERS.edge
    else if (style.split) {
      edge = []
      for (let i = 0; i <= 60; i++) {
        const q = i / 60
        const cut = CUTS.find((c) => Math.abs(c - q) < 0.012)
        if (cut === undefined) {
          edge.push(edgeAt(q))
          continue
        }
        const depth = cut > 0.75 ? 0.62 : 0.44
        edge.push(
          flat(cut - 0.018, 1),
          flat(cut - 0.012, 0.8),
          flat(cut - 0.006, depth + 0.06),
          flat(cut, depth),
          flat(cut + 0.006, depth + 0.06),
          flat(cut + 0.012, 0.8),
          flat(cut + 0.018, 1),
        )
      }
    } else edge = outline

    const lines = flame
      ? FINGERS.veins
      : veins.map((q) => Array.from({ length: 7 }, (_, i) => flat(q, (i / 6) * 0.97)))

    const bands: Pt[][] = []
    if (style.ribbed || style.shape === 'oval') {
      for (let j = 0; j < veins.length - 1; j++) {
        const mid = (veins[j]! + veins[j + 1]!) / 2
        const wide = (veins[j + 1]! - veins[j]!) * 0.27
        const run = (i: number, s: number) =>
          place(flat(mid + s * wide * Math.sin((i / 6) * 2.6 + 0.4), 0.08 + (i / 6) * 0.78), side)
        bands.push([
          ...Array.from({ length: 7 }, (_, i) => run(i, -1)),
          ...Array.from({ length: 7 }, (_, i) => run(6 - i, 1)),
        ])
      }
    }
    return {
      side,
      edge: edge.map((p) => place(p, side)),
      veins: lines.map((line) => line.map((p) => place(p, side))),
      bands,
    }
  }

  const holes: Pt[][] = []
  if (style.split || style.holes) {
    for (const side of [-1, 1]) {
      for (const q of [0.42, 0.53, 0.64]) {
        holes.push(
          Array.from({ length: 10 }, (_, i) => {
            const t = (i / 10) * Math.PI * 2
            return place(flat(q + Math.cos(t) * 0.016, 0.24 + Math.sin(t) * 0.09), side)
          }),
        )
      }
    }
  }

  return {
    sides: [half(-1), half(1)],
    midrib:
      style.shape === 'round'
        ? []
        : Array.from({ length: 10 }, (_, i) => place([0, (i / 9) * 0.985], 1)),
    holes,
    small: length < 70,
    lit,
    at: (q, p, side) => place(flat(Math.min(0.999, Math.max(0, q)), p), side),
  }
}
