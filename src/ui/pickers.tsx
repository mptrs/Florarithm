/**
 * Two things chosen by looking rather than by reading: the room, by the colour
 * of its wall, and the variegation, on this plant's own leaves. Both are one
 * row until they are pressed — eleven rooms are a lot to have open for a
 * plant that is staying where it is.
 */

import { useState } from 'react'
import { drawingUrl, kindFor } from '~/art/PlantArt'
import { patternsOf } from '~/art/kinds'
import { nextWall, wallFor } from '~/art/paint'
import { vocabOf } from '~/data/selectors'
import { useStore } from '~/data/store'
import { VARIEGATIONS, type Plant } from '~/data/types'
import { cn } from '~/lib/cn'
import { RowButton, RowInput } from './formRows'

/** The wall of a room by its name, before that room need exist. */
export function wallOfPlace(state: ReturnType<typeof useStore>, place: string): string {
  const wanted = place.trim().toLowerCase()
  if (!wanted) return wallFor(state, null)
  const room = state.vocab.find((item) => item.kind === 'location' && item.name.toLowerCase() === wanted)
  return room ? wallFor(state, room.id) : nextWall(state)
}

export function RoomRow({ value, onChange }: { value: string; onChange: (place: string) => void }) {
  const state = useStore()
  const [open, setOpen] = useState(false)
  const rooms = vocabOf(state, 'location')
  const same = (name: string) => name.toLowerCase() === value.trim().toLowerCase()
  const [adding, setAdding] = useState(() => rooms.length === 0)

  return (
    <div>
      <RowButton label="Place" open={open} onClick={() => setOpen(!open)}>
        <span className={cn(!value.trim() && 'font-medium text-ink-muted')}>{value.trim() || 'Choose'}</span>
      </RowButton>
      {open ? (
        <div className="py-3">
          {rooms.length > 0 ? (
            <div role="radiogroup" aria-label="Place" className="rooms">
              {rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  role="radio"
                  aria-checked={!adding && same(room.name)}
                  onClick={() => {
                    onChange(room.name)
                    setAdding(false)
                    setOpen(false)
                  }}
                  className="room"
                >
                  <span className="room-wall" style={{ background: wallFor(state, room.id) }} />
                  <span className="room-name">{room.name}</span>
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={adding}
                onClick={() => {
                  if (!adding) onChange('')
                  setAdding(true)
                }}
                className="room"
              >
                <span className="room-wall room-new" />
                <span className="room-name">New place</span>
              </button>
            </div>
          ) : null}
          {adding ? (
            <RowInput
              label="Name of the place"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') setOpen(false)
              }}
              placeholder="a room"
              autoFocus
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** The six words, each on a drawing of this very plant. A record that still
 *  carries another word keeps it on offer, so saving something else cannot
 *  silently drop it. */
export function VariegationRow({
  plant,
  value,
  onChange,
}: {
  plant: Plant
  value: string
  onChange: (variegation: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [own] = useState(value)
  const words = ['', ...VARIEGATIONS, ...(own && !VARIEGATIONS.includes(own) ? [own] : [])]

  return (
    <div>
      <RowButton label="Variegation" open={open} onClick={() => setOpen(!open)}>
        {value || 'none'}
      </RowButton>
      {open ? (
        <div role="radiogroup" aria-label="Variegation" className="leaves mt-3">
          {words.map((word) => (
            <button
              key={word}
              type="button"
              role="radio"
              aria-checked={word === value}
              onClick={() => onChange(word)}
              className="room"
            >
              <span className="leaf-stage">
                <img
                  src={drawingUrl({
                    kind: kindFor(plant),
                    patterns: patternsOf({ cultivar: plant.cultivar, variegation: word }),
                    nth: 1,
                    seed: plant.code,
                  })}
                  alt=""
                  width={50}
                  draggable={false}
                />
              </span>
              <span className="room-name">{word || 'none'}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
