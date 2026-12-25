/**
 * A chronicle: the plant page's Milestones and the collection's.
 *
 * The event leads, alone on the left edge, because it is the news; the date is
 * reference and stands under it, in front of the one figure that makes it mean
 * something. No icons, deliberately. The title already names the thing, half
 * the lines have no glyph that is not invented, and a disc per line is how a
 * cabinet of badges looks.
 */

import type { Milestone } from '~/data/selectors'
import { cn } from '~/lib/cn'
import { formatDate } from '~/lib/date'

export function MilestoneList({ items, className }: { items: readonly Milestone[]; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {items.map((item) => (
        <div key={`${item.title}:${item.date}`}>
          <div className="font-semibold">{item.title}</div>
          <div className="text-label text-ink-muted">
            {formatDate(item.date)}
            {item.detail ? `, ${item.detail}` : null}
          </div>
        </div>
      ))}
    </div>
  )
}
