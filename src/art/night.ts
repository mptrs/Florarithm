import type { Green } from './kinds'

/**
 * The greens a plant has in the evening.
 *
 * On a dark wall a dark leaf is gone: half the Anthuriums are drawn in greens
 * no lighter than the paint behind them. So the darkest ones are lifted to a
 * floor and the rest follow in order, which keeps a velvet leaf the darkest on
 * its shelf without losing it. Lightness is measured in OKLab, where equal
 * steps look equal. A green that is light already is left alone, and so are
 * the veins, the stems and the pot.
 */

/** Everything at least this light keeps its own colour. */
const LIGHT = 0.62
/** Where the darkest green there is ends up. */
const FLOOR = 0.46
/** The darkest green in the drawings. */
const DARKEST = 0.25
/** The two halves of a leaf stay this far apart, or its fold is gone. */
const FOLD = 0.045

type Lab = readonly [lightness: number, a: number, b: number]

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toByte = (c: number) => {
  const encoded = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
  return Math.round(255 * Math.min(1, Math.max(0, encoded)))
}

function labOf(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function hexOf([lightness, a, b]: Lab): string {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return (
    '#' +
    [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
      .map((c) => toByte(c).toString(16).padStart(2, '0'))
      .join('')
  )
}

/** How light a colour looks, from 0 to 1. */
export const lightness = (hex: string) => labOf(hex)[0]

const lift = (light: number) =>
  light >= LIGHT ? light : FLOOR + Math.max(0, light - DARKEST) * ((LIGHT - FLOOR) / (LIGHT - DARKEST))

/** The colour at another lightness, a little richer with it but not candied. */
function at(hex: string, light: number): string {
  const [was, a, b] = labOf(hex)
  if (Math.abs(light - was) < 0.001) return hex
  const richer = Math.min(1.15, light / was)
  return hexOf([light, a * richer, b * richer])
}

/** The two halves of a leaf, or of a patch on it. */
export function nightPair([lit, shaded]: readonly [string, string]): [string, string] {
  const dark = lift(lightness(shaded))
  const light = lift(lightness(lit))
  return [at(lit, light < LIGHT ? Math.max(light, dark + FOLD) : light), at(shaded, dark)]
}

export function nightGreen([lit, shaded, vein]: Green): Green {
  return [...nightPair([lit, shaded]), vein]
}
