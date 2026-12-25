/**
 * A wish, as a seed packet.
 *
 * A plant you have stands in a pot; one you do not have yet hangs in a rack,
 * in full colour, with what it is on the label. The day it comes it goes from
 * the one to the other.
 */

import { useLayoutEffect, useState, type CSSProperties } from 'react'
import { packetDrawing } from '~/art/PlantArt'
import { packetWall } from '~/art/paint'
import { kinOf } from '~/data/selectors'
import { useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { cn } from '~/lib/cn'
import { formatDayLongMonth, formatStamp } from '~/lib/date'
import { formatEpithet, formatSpecies, speciesParts } from '~/lib/format'
import { useMedia, useWide } from '~/lib/media'
import { fitLabel, fitNote, longGenus, useFaces, type LabelFit, type NoteFit } from './packetFit'
import { SpeciesName } from './shelf'

/** What the small label says under the genus: the part that tells it from the
 *  others, so the cultivar wins from the species. */
const shortName = (plant: Plant) => (plant.cultivar ? { ...plant, species: '', cross: '' } : plant)

type PacketProps = {
  plant: Plant
  /** The whole name on the label, for a packet large enough to take it. */
  whole?: boolean
  className?: string
  style?: CSSProperties
}

export function Packet({ plant, whole = false, className, style }: PacketProps) {
  return (
    <span className={cn('packet', whole && 'packet-whole', className)} style={style}>
      <Front plant={plant} whole={whole} />
    </span>
  )
}

function Front({ plant, whole = false, fit = 'full' }: { plant: Plant; whole?: boolean; fit?: LabelFit }) {
  const state = useStore()
  const short = shortName(plant)
  return (
    <span className="packet-paper">
      <span className="packet-front" style={{ background: packetWall(state, plant) }}>
        <span className="packet-flap" />
        <img src={packetDrawing(state, plant)} alt="" draggable={false} />
      </span>
      <span className="packet-label" data-fit={fit}>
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
  )
}

// --- the back -----------------------------------------------------------------

/** Written out on its own, like the "first" it stands in the place of. */
const COUNTS = ['first', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

const noteOf = (plant: Plant) => plant.wishNote.trim().replace(/\s+/g, ' ')
const haveOf = (kin: number) => (kin > 0 ? `You have ${kin}` : 'It would be your first')

/** All that is on the back, whole, for who does not see it. */
export function useBackInWords(plant: Plant): string {
  const state = useStore()
  const genus = plant.genus.trim()
  return [
    noteOf(plant),
    genus && `${haveOf(kinOf(state, plant).length)} ${genus}.`,
    `On the list since ${formatDayLongMonth(plant.createdAt)}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * A small packet in the rack, which a mouse turns over.
 *
 * The date is always at the foot, stamped under the line you would tear along.
 * What is above it is set anew for every packet, as large as its words allow:
 * your note, or without one how many of the genus you have.
 */
export function TurningPacket({ plant, still }: { plant: Plant; /** One is being carried, so none turns. */ still: boolean }) {
  const state = useStore()
  const wide = useWide()
  const mouse = useMedia('(hover: hover)')
  const faces = useFaces()
  const [label, setLabel] = useState<LabelFit>('full')
  const [note, setNote] = useState<NoteFit | null>(null)
  const [long, setLong] = useState(false)

  const text = noteOf(plant)
  const genus = plant.genus.trim()
  const kin = kinOf(state, plant).length
  const { latin, rest } = speciesParts({ ...shortName(plant), genus: '' })
  const have = haveOf(kin)
  // With no note and no genus there is nothing to say.
  const turns = wide && mouse && faces && (text !== '' || genus !== '')

  useLayoutEffect(() => {
    if (wide && faces) setLabel(fitLabel({ latin, rest }))
  }, [wide, faces, latin, rest])

  useLayoutEffect(() => {
    if (!turns) return
    setNote(text ? fitNote(text, have, genus) : null)
    setLong(!text && longGenus(genus))
  }, [turns, text, have, genus])

  return (
    <span className={cn('packet', turns && 'packet-turns', turns && !still && 'packet-free')}>
      <span className="packet-leaf">
        <Front plant={plant} fit={wide ? label : 'full'} />
        {turns ? (
          <span className="packet-paper packet-back">
            <span className="block" style={{ background: packetWall(state, plant) }}>
              <span className="packet-flap" />
            </span>
            <span className="back-field">
              {!text ? (
                <>
                  <span className="back-lead">{kin > 0 ? 'You have' : 'It would be your'}</span>
                  <span className="back-count">{COUNTS[kin] ?? kin}</span>
                  <i className={cn('back-genus', long && 'back-genus-long')}>{genus}</i>
                </>
              ) : note ? (
                <>
                  <span className={`back-note back-note-${note.setting}`}>
                    {note.opening ? (
                      <>
                        <span>{note.opening}</span> <span>{note.text}</span>
                      </>
                    ) : (
                      note.text
                    )}
                  </span>
                  {note.own !== 'none' ? (
                    <span className={cn('back-own', note.own === 'line' && 'back-own-line')}>
                      <span>{have}</span> <i>{genus}</i>
                    </span>
                  ) : null}
                </>
              ) : null}
            </span>
            <span className="back-stamp">{formatStamp(plant.createdAt)}</span>
          </span>
        ) : null}
      </span>
    </span>
  )
}
