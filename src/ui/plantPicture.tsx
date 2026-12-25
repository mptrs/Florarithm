/** A plant beside its own name in a list you pick from: the drawing, small. */

import { PlantArt } from '~/art/PlantArt'
import type { Plant } from '~/data/types'

export function PlantThumb({ plant }: { plant: Plant }) {
  return (
    <span className="flex size-11 shrink-0 items-end justify-center overflow-hidden rounded-sm bg-wall">
      <PlantArt plant={plant} width={34} />
    </span>
  )
}
