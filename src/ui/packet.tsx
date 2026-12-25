/**
 * A wish, as a seed packet.
 *
 * A plant you have stands in a pot; one you do not have yet hangs in a rack,
 * in full colour, with what it is on the label. The day it comes it goes from
 * the one to the other.
 */

import type { CSSProperties } from 'react'
import { packetDrawing } from '~/art/PlantArt'
import { packetWall } from '~/art/paint'
import { useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { cn } from '~/lib/cn'
import { formatEpithet, formatSpecies } from '~/lib/format'
import { SpeciesName } from './shelf'

/** What the small label says under the genus: the part that tells it from the
 *  others, so the cultivar wins from the species. */
const shortName = (plant: Plant) => (plant.cultivar ? { ...plant, species: '', cross: '' } : plant)

export function Packet({
  plant,
  whole = false,
  className,
  style,
}: {
  plant: Plant
  /** The whole name on the label, for a packet large enough to take it. */
  whole?: boolean
  className?: string
  style?: CSSProperties
}) {
  const state = useStore()
  const short = shortName(plant)
  return (
    <span className={cn('packet', whole && 'packet-whole', className)} style={style}>
      <span className="packet-paper">
        <span className="packet-front" style={{ background: packetWall(state, plant) }}>
          <span className="packet-flap" />
          <img src={packetDrawing(state, plant)} alt="" draggable={false} />
        </span>
        <span className="packet-label">
          {whole || !plant.genus || !formatEpithet(short) ? (
            <span>{formatSpecies(plant) ? <SpeciesName plant={plant} /> : plant.name}</span>
          ) : (
            <>
              <i>{plant.genus}</i>{' '}
              <b>
                <SpeciesName plant={short} genus={false} />
              </b>
            </>
          )}
        </span>
      </span>
    </span>
  )
}
