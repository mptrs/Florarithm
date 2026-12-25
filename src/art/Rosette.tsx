/**
 * What stands beside a plant that got somewhere.
 *
 * A rosette, as pinned on at a flower show: the plant is what won it, and the
 * figure on it is what for. Its ribbon says which kind of thing, never how
 * good. Before a plant's first year there is an enamel marker instead, with
 * the month it came.
 *
 * Decorative on purpose, like the plants: every caller says it in words too.
 */

import type { Ribbon } from '~/data/milestones'
import { cn } from '~/lib/cn'

/** Light, middle and dark of each ribbon. No red, and no blue for water. */
const RIBBONS: Record<Ribbon, readonly [string, string, string]> = {
  plants: ['#b79acb', '#9574b0', '#745590'],
  grown: ['#5fa566', '#3d8a50', '#2b6e42'],
  bloom: ['#efaa98', '#e08a76', '#c56c59'],
  log: ['#f0cb7c', '#dfa941', '#bd8424'],
}

const PLEATS = 20

/** One ring of pleats: the sides that catch the light, and the others. */
function ring(radius: number, turn: number): [string, string] {
  const at = (r: number, angle: number) =>
    `${(50 + r * Math.cos(angle)).toFixed(1)} ${(47 + r * Math.sin(angle)).toFixed(1)}`
  const step = (2 * Math.PI) / PLEATS
  let lit = ''
  let shaded = ''
  for (let i = 0; i < PLEATS; i += 1) {
    const from = i * step + turn
    lit += `M50 47L${at(radius - 2.5, from)}L${at(radius, from + step / 2)}Z`
    shaded += `M50 47L${at(radius, from + step / 2)}L${at(radius - 2.5, from + step)}Z`
  }
  return [lit, shaded]
}

const OUTER = ring(46, 0)
const INNER = ring(35, 0.16)

/** The figure as large as the disc lets it be. */
const figureSize = (length: number) => (length >= 5 ? 19 : length === 4 ? 21 : length === 3 ? 25 : 31)

export function Rosette({
  ribbon,
  figure,
  width,
  className,
}: {
  ribbon: Ribbon
  /** Left out where it is too small to read: on a row, which says it. */
  figure?: string
  width: number
  className?: string
}) {
  const [light, middle, dark] = RIBBONS[ribbon]
  return (
    <svg
      viewBox="0 0 100 128"
      width={width}
      height={Math.round(width * 1.28)}
      aria-hidden="true"
      className={cn('block shrink-0', className)}
    >
      <path d="M37 74L26 122L37.5 116L45 126L52 78Z" fill={middle} />
      <path d="M37 74L31.5 98L49 98L52 78Z" fill={dark} />
      <path d="M63 74L74 122L62.5 116L55 126L48 78Z" fill={light} />
      <path d="M63 74L68.5 98L51 98L48 78Z" fill={middle} />
      <path d={OUTER[0]} fill={light} />
      <path d={OUTER[1]} fill={middle} />
      <circle cx="50" cy="47" r="36" fill={dark} />
      <path d={INNER[0]} fill={middle} />
      <path d={INNER[1]} fill={light} />
      <circle cx="50" cy="47" r="27.5" fill="#c9a25c" />
      <circle cx="50" cy="47" r="26" fill="var(--color-nameplate)" />
      {figure ? (
        <text
          x="50"
          y={47 + figureSize(figure.length) * 0.35}
          textAnchor="middle"
          fontSize={figureSize(figure.length)}
          className="rosette-figure"
        >
          {figure}
        </text>
      ) : null}
    </svg>
  )
}

/** `Since Jun`, on a stick. */
export function PlantMarker({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn('marker', className)} aria-hidden="true">
      <span>{children}</span>
    </span>
  )
}
