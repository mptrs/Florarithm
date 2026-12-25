/**
 * The plant, written a part at a time.
 *
 * There is no edit screen. A plant is read on its own page, and each part of
 * that page — what it is, where it stands, where it came from, its family —
 * opens in a sheet of its own, holding that part and nothing else.
 *
 * A sheet about the plant itself opens on its shelf: the wall in the colour of
 * its room, the plant as it will be drawn, its name on the plate where you
 * write it. So New is not a form you fill in to find out afterwards what you
 * made; the plant is there from the moment the app knows what it is.
 *
 * Delete is not in any of these. Under a Save it is one slip away, so it sits
 * at the foot of the plant page, on its own.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { drawingUrl, kindFor, PlantArt } from '~/art/PlantArt'
import { KIND_IDS, KINDS, patternsOf, type KindId } from '~/art/kinds'
import { NEUTRAL_WALL, wallFor } from '~/art/paint'
import {
  ancestorsOf,
  childrenOf,
  descendantCodes,
  findPlant,
  originSources,
  ownedPlants,
  vocabName,
  vocabUsage,
  wishlist,
} from '~/data/selectors'
import {
  ensureVocabItem,
  logEvent,
  moveWish,
  savePlant,
  useStore,
  type PlantDraft,
  type State,
} from '~/data/store'
import {
  PLANT_STATUSES,
  PROPAGATION_METHODS,
  SYSTEMS,
  type OriginType,
  type Plant,
  type PlantStatus,
  type PropagationMethod,
  type System,
} from '~/data/types'
import { cn } from '~/lib/cn'
import { daysBetween, inputValueToISO, isoToInputValue, nowISO, todayInputValue } from '~/lib/date'
import { formatSpecies, label, parseAmount, plural, priceInputValue } from '~/lib/format'
import { nextInLine } from '~/lib/nameGenerator'
import { DatePickerField } from '~/ui/DatePicker'
import { PlateInput, RowCheck, RowInput, RowOptions } from '~/ui/formRows'
import { Packet } from '~/ui/packet'
import { RoomRow, VariegationRow, wallOfPlace } from '~/ui/pickers'
import { PlantThumb } from '~/ui/plantPicture'
import { Sheet } from '~/ui/Sheet'
import { NamePlate, Plank, TextLink, Thing } from '~/ui/shelf'
import { plants as plantCount, SuggestField, usageGroups } from '~/ui/suggest'
import { showToast } from '~/ui/toast'
import {
  drawnFrom,
  FindWhat,
  findNameClash,
  isBlank,
  NOTHING,
  readName,
  whatItIsDraft,
  WhatItIsFields,
  whatItIsOf,
  type WhatItIs,
} from './WhatItIs'

const SYSTEM_OPTIONS = SYSTEMS.map((value) => ({ value, label: label(value) }))
const METHOD_OPTIONS = PROPAGATION_METHODS.map((value) => ({ value, label: label(value) }))
const STATUS_OPTIONS = PLANT_STATUSES.map((value) => ({ value, label: label(value) }))
/** Bought is what an empty choice means, so it is not one of them. */
const NOT_BOUGHT: readonly { value: OriginType; label: string }[] = [
  { value: 'trade', label: 'Trade' },
  { value: 'gift', label: 'Gift' },
]

// --- the shared frame -----------------------------------------------------------

/** One save at a time, and the sheet closes only once it has landed. */
function useSaving(): [boolean, (work: () => Promise<void>) => Promise<void>] {
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const run = async (work: () => Promise<void>) => {
    // A ref, because two presses can land before the first has been drawn.
    if (busy.current) return
    busy.current = true
    setSaving(true)
    try {
      await work()
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  return [saving, run]
}

/** Everything a plant already is, as something `savePlant` takes back. */
function draftOf(plant: Plant): PlantDraft {
  return {
    code: plant.code,
    name: plant.name,
    genus: plant.genus,
    species: plant.species,
    cross: plant.cross,
    cultivar: plant.cultivar,
    variegation: plant.variegation,
    locationId: plant.locationId,
    system: plant.system,
    potSize: plant.potSize,
    mediumId: plant.mediumId,
    origin: plant.origin,
    parent: plant.parent,
    status: plant.status,
    photoEventId: plant.photoEventId ?? null,
    tissueCulture: plant.tissueCulture,
    wish: plant.wish,
    wishNote: plant.wishNote,
    drawing: plant.drawing,
  }
}

/** The wall at the head of a sheet, and the shelf with the name on it. */
export function SceneWall({
  wall,
  bar,
  children,
  className,
}: {
  wall: string
  bar?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('scene-wall', className)} style={{ background: wall }}>
      <div className="scene-stand">{children}</div>
      <div className="scene-bar">{bar}</div>
    </div>
  )
}

/** The plant at that wall. It grows in anew when its drawing changes. */
function Potted({ plant }: { plant: Plant }) {
  return (
    <PlantArt
      key={`${kindFor(plant)}|${plant.variegation}|${plant.cultivar}`}
      plant={plant}
      width={230}
      className="scene-pot grown"
    />
  )
}

function NameTaken({ by }: { by: Plant | undefined }) {
  return by ? (
    <p role="alert" className="sheet-alert">
      <b className="font-semibold">{by.name} already has this name.</b> Pick another, so you never mix them up.
    </p>
  ) : null
}

/** What it is, once it is known: the name, and a way to say it is another. */
function KnownAs({ what, onChange }: { what: WhatItIs; onChange: () => void }) {
  return (
    <div className="flex items-start gap-3 pb-1">
      <h2 className="min-w-0 flex-1 font-display text-[1.5625rem] leading-[1.18] font-semibold text-balance italic md:text-[1.875rem]">
        {formatSpecies(whatItIsDraft(what))}
      </h2>
      <TextLink onClick={onChange}>Change</TextLink>
    </div>
  )
}

const small = 'mt-3 text-label text-ink-muted text-pretty'

// --- new --------------------------------------------------------------------------

type Step = 'find' | 'write' | 'known'

/**
 * A new plant, a new wish or a cutting, over whatever was on screen.
 *
 * Only what it needs to exist and be found again. Pot, medium and where it
 * came from are each a sheet on its page, filled in now or the day the receipt
 * turns up. A wish has no name and no place yet, only why you want it.
 */
export function NewPlantSheet({
  startAsWish,
  parentCode,
  onClose,
  onAdded,
}: {
  startAsWish: boolean
  parentCode: string | null
  onClose: () => void
  /** The record exists: a plant lands on its page, a wish on the wishlist. */
  onAdded: (plant: Plant) => void
}) {
  const state = useStore()
  const parent = parentCode ? findPlant(state, parentCode) : undefined
  const [wish, setWish] = useState(startAsWish)
  const [step, setStep] = useState<Step>(parentCode ? 'known' : 'find')
  const [what, setWhat] = useState<WhatItIs>(NOTHING)
  const [inherited, setInherited] = useState(false)
  const [method, setMethod] = useState<PropagationMethod>('cutting')
  const [note, setNote] = useState('')
  const [first, setFirst] = useState(false)
  const [place, setPlace] = useState('')
  const [system, setSystem] = useState<System>('hydro')
  const [saving, run] = useSaving()

  // A cutting is the same plant as its parent, so what it is and its next
  // name in the line are already on record. Keyed on the parent being
  // *found*: straight after a reload the store can still be loading.
  useEffect(() => {
    if (!parent || inherited) return
    setWhat({
      ...whatItIsOf(parent),
      name: nextInLine(parent.name, new Set(state.plants.map((p) => p.name))),
    })
    setInherited(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parent?.code])

  const taken = wish ? undefined : findNameClash(state.plants, what.name, undefined)
  const finding = step === 'find'
  const blank = isBlank(what)
  const drawn = drawnFrom(what)

  const add = () =>
    run(async () => {
      const locationId = wish ? null : await ensureVocabItem('location', place)
      const identity = whatItIsDraft(what)
      const plant = await savePlant({
        name: (wish ? '' : what.name.trim()) || formatSpecies(identity) || 'Unnamed',
        ...identity,
        locationId,
        system,
        potSize: null,
        mediumId: null,
        origin: { type: null, from: '', date: inputValueToISO(todayInputValue()), price: null },
        parent: parent && !wish ? { code: parent.code, method } : null,
        status: 'active',
        photoEventId: null,
        wish,
        wishNote: wish ? note.trim() : '',
      })
      // The end is said outright as well: a list nobody has put in order yet
      // sorts by name, and a new wish would turn up in the middle of it.
      if (wish) await moveWish(plant.code, first ? 0 : Infinity)
      showToast(wish ? `${plant.name} is in the rack` : `${plant.name} is on the shelf`)
      onAdded(plant)
    })

  const write = (typed: string) => {
    if (typed.trim()) setWhat({ ...NOTHING, name: what.name, ...readName(typed) })
    setStep('write')
  }

  const plate = (
    <PlateInput value={what.name} invalid={taken !== undefined} onChange={(name) => setWhat((now) => ({ ...now, name }))} />
  )
  const wall = wish ? NEUTRAL_WALL : wallOfPlace(state, place)
  const scene = wish ? (
    <SceneWall
      wall={wall}
      className={cn(finding && 'max-md:hidden')}
      bar={<NamePlate large>{String(first ? 1 : wishlist(state).length + 1)}</NamePlate>}
    >
      {blank ? <span className="packet-outline packet-whole" /> : <Packet whole plant={drawn} />}
    </SceneWall>
  ) : parent ? (
    <SceneWall
      wall={wall}
      className={cn(finding && 'max-md:hidden')}
      bar={
        <div className="scene-pair">
          <NamePlate>{parent.name}</NamePlate>
          {plate}
        </div>
      }
    >
      <div className="scene-pair items-end">
        <PlantArt plant={parent} width={150} className="h-auto" />
        <PlantArt plant={drawn} width={96} className="grown h-auto" />
      </div>
    </SceneWall>
  ) : (
    <SceneWall wall={wall} className={cn(finding && 'max-md:hidden')} bar={finding ? null : plate}>
      {blank ? <Thing name="empty" width={92} /> : <Potted plant={drawn} />}
    </SceneWall>
  )

  return (
    <Sheet
      open
      tall
      onClose={onClose}
      title={wish ? 'New wish' : parent ? `New from ${parent.name}` : 'New plant'}
      scene={scene}
      foot={
        finding ? null : (
          <Plank foot disabled={saving || taken !== undefined || (wish && blank)} onClick={() => void add()}>
            {wish ? 'Put it in the rack' : 'Put it on the shelf'}
          </Plank>
        )
      }
    >
      <NameTaken by={taken} />

      {finding ? (
        <>
          <FindWhat
            onPick={(found, whole) => {
              setWhat({ ...found, name: what.name })
              setStep(whole ? 'known' : 'write')
            }}
            onWrite={write}
          />
          {parent ? null : (
            <TextLink className="flex text-ink-muted" onClick={() => setWish(!wish)}>
              {wish ? 'Already have it? Add it as a plant' : 'Do not have it yet? Make it a wish'}
            </TextLink>
          )}
        </>
      ) : (
        <>
          {parent && step === 'known' ? (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[1.625rem] leading-8 font-bold text-balance">
                  {`A ${method === 'seed' ? 'seedling' : method} of ${parent.name}`}
                </h2>
                <p className="font-species text-[1.1875rem] leading-6 font-medium italic">
                  {formatSpecies(whatItIsDraft(what))}
                </p>
              </div>
              <TextLink onClick={() => setStep('write')}>Change</TextLink>
            </div>
          ) : step === 'known' ? (
            <KnownAs what={what} onChange={() => setStep('find')} />
          ) : (
            <>
              <TextLink onClick={() => setStep('find')}>Search instead</TextLink>
              <WhatItIsFields what={what} onChange={setWhat} />
            </>
          )}
          {parent ? (
            <RowOptions
              label="Started as"
              options={METHOD_OPTIONS}
              value={method}
              onChange={(next) => next && setMethod(next)}
            />
          ) : null}
          <VariegationRow
            plant={drawn}
            value={what.variegation}
            onChange={(variegation) => setWhat((now) => ({ ...now, variegation }))}
          />
          {wish ? (
            <>
              <WhyField value={note} onChange={setNote} />
              <RowOptions
                label="In the rack"
                options={[
                  { value: 'last', label: 'At the end' },
                  { value: 'first', label: 'Number 1' },
                ]}
                value={first ? 'first' : 'last'}
                onChange={(next) => setFirst(next === 'first')}
              />
            </>
          ) : (
            <>
              <RoomRow value={place} onChange={setPlace} />
              <RowOptions
                label="Grows in"
                options={SYSTEM_OPTIONS}
                value={system}
                onChange={(next) => next && setSystem(next)}
              />
              <p className={small}>The rest can wait. Pot, medium and where it came from go on its own page.</p>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}

/** Why you want it, in as many words as it takes. */
function WhyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="mt-4 block">
      <span className="text-ink-muted">Why this one?</span>
      <textarea
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Where you saw it, what it costs, why it has to be yours"
        className="field-sizing-content block w-full resize-none border-b border-line-strong bg-transparent pb-1 text-[1.0625rem] leading-7 outline-none placeholder:text-ink-faint focus:border-ink"
      />
    </label>
  )
}

// --- what it is ---------------------------------------------------------------------

/** What it is, what it is called and how it is doing. */
export function WhatItIsSheet({ plant, onClose }: { plant: Plant; onClose: () => void }) {
  const state = useStore()
  const [what, setWhat] = useState<WhatItIs>(() => whatItIsOf(plant))
  const [status, setStatus] = useState<PlantStatus>(plant.status)
  const [drawing, setDrawing] = useState(plant.drawing)
  const [choosing, setChoosing] = useState(false)
  const [saving, run] = useSaving()
  const taken = findNameClash(state.plants, what.name, plant.code)

  const save = () =>
    run(async () => {
      const identity = whatItIsDraft(what)
      await savePlant({
        ...draftOf(plant),
        ...identity,
        name: what.name.trim() || formatSpecies(identity) || plant.name,
        status,
        drawing,
      })
      showToast('Saved')
      onClose()
    })

  // As it would be drawn with what the rows say now, before any of it is saved.
  const drawn: Plant = { ...plant, ...whatItIsDraft(what), drawing }

  if (choosing) {
    return (
      <DrawingSheet
        plant={drawn}
        onClose={onClose}
        onBack={() => setChoosing(false)}
        onChoose={(next) => {
          setDrawing(next)
          setChoosing(false)
        }}
      />
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="What it is"
      scene={
        <SceneWall
          wall={wallFor(state, plant.locationId)}
          bar={
            <PlateInput
              value={what.name}
              invalid={taken !== undefined}
              onChange={(name) => setWhat((now) => ({ ...now, name }))}
            />
          }
        >
          <Potted plant={drawn} />
        </SceneWall>
      }
      foot={
        <Plank foot disabled={saving || taken !== undefined} onClick={() => void save()}>
          Save
        </Plank>
      }
    >
      <NameTaken by={taken} />
      <WhatItIsFields what={what} onChange={setWhat} self={plant.code} />
      <VariegationRow
        plant={drawn}
        value={what.variegation}
        onChange={(variegation) => setWhat((now) => ({ ...now, variegation }))}
      />
      <RowOptions label="Status" options={STATUS_OPTIONS} value={status} onChange={(next) => next && setStatus(next)} />
      {status === 'died' || status === 'given-away' ? (
        <p className={small}>It leaves the shelves. Its page and history stay.</p>
      ) : null}
      <TextLink className="mt-2" onClick={() => setChoosing(true)}>
        Choose another drawing
      </TextLink>
    </Sheet>
  )
}

/** A wish, corrected: what it is, and why you want it. */
export function EditWishSheet({
  plant,
  onClose,
  onBack,
}: {
  plant: Plant
  onClose: () => void
  /** Saved: back to the packet it was opened from. */
  onBack: () => void
}) {
  const state = useStore()
  const [what, setWhat] = useState<WhatItIs>(() => whatItIsOf(plant))
  const [note, setNote] = useState(plant.wishNote)
  const [drawing, setDrawing] = useState(plant.drawing)
  const [choosing, setChoosing] = useState(false)
  const [saving, run] = useSaving()
  const drawn: Plant = { ...plant, ...whatItIsDraft(what), drawing }

  const save = () =>
    run(async () => {
      const identity = whatItIsDraft(what)
      await savePlant({
        ...draftOf(plant),
        ...identity,
        name: formatSpecies(identity) || plant.name,
        wishNote: note.trim(),
        drawing,
      })
      showToast('Saved')
      onBack()
    })

  if (choosing) {
    return (
      <DrawingSheet
        plant={drawn}
        onClose={onClose}
        onBack={() => setChoosing(false)}
        onChoose={(next) => {
          setDrawing(next)
          setChoosing(false)
        }}
      />
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit this wish"
      scene={
        <SceneWall
          wall={NEUTRAL_WALL}
          bar={<NamePlate large>{String(wishlist(state).findIndex((wish) => wish.code === plant.code) + 1)}</NamePlate>}
        >
          <Packet whole plant={drawn} />
        </SceneWall>
      }
      foot={
        <Plank foot disabled={saving} onClick={() => void save()}>
          Save
        </Plank>
      }
    >
      <WhatItIsFields what={what} onChange={setWhat} self={plant.code} />
      <VariegationRow
        plant={drawn}
        value={what.variegation}
        onChange={(variegation) => setWhat((now) => ({ ...now, variegation }))}
      />
      <WhyField value={note} onChange={setNote} />
      <TextLink className="mt-2" onClick={() => setChoosing(true)}>
        Choose another drawing
      </TextLink>
    </Sheet>
  )
}

/**
 * Another drawing for this plant, when the one its name got it is not it.
 *
 * All of them in this plant's own colours: its variegation goes over
 * whichever leaf you pick. "Follow the name" gives the choice back.
 */
function DrawingSheet({
  plant,
  onClose,
  onBack,
  onChoose,
}: {
  plant: Plant
  onClose: () => void
  onBack: () => void
  onChoose: (drawing: KindId | undefined) => void
}) {
  const now = kindFor(plant)
  const patterns = patternsOf(plant)
  // Its own genus first, because the right one is nearly always there.
  const genus = plant.genus.trim().toLowerCase()
  const near = (id: KindId) => genus !== '' && id.startsWith(genus)
  const kinds = [...KIND_IDS].sort((a, b) => Number(near(b)) - Number(near(a)))

  return (
    <Sheet open wide onClose={onClose} onBack={onBack} title="Choose a drawing">
      <TextLink onClick={() => onChoose(undefined)}>Follow the name</TextLink>
      <div role="radiogroup" aria-label="Drawing" className="drawings mt-2">
        {kinds.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === now}
            onClick={() => onChoose(id)}
            className="drawing grasp"
          >
            <span className="drawing-stage">
              <img
                src={drawingUrl({ kind: id, patterns, nth: 1, seed: plant.code })}
                alt=""
                width={76}
                loading="lazy"
                className="takes"
              />
            </span>
            <span className="drawing-name">{KINDS[id].label}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

// --- place and pot --------------------------------------------------------------------

/**
 * Room, system, pot and medium, for setting them right. A new pot is not a
 * correction: Repot already changes these on the plant and keeps the day in
 * the history, so the sheet says so and hands over to it.
 */
export function LivesSheet({
  plant,
  onClose,
  onRepot,
}: {
  plant: Plant
  onClose: () => void
  onRepot: () => void
}) {
  const state = useStore()
  const mediums = vocabUsage(state, 'medium')
  const [place, setPlace] = useState(vocabName(state, plant.locationId).replace('—', ''))
  const [system, setSystem] = useState<System>(plant.system)
  const [pot, setPot] = useState(plant.potSize === null ? '' : String(plant.potSize))
  const [medium, setMedium] = useState(vocabName(state, plant.mediumId).replace('—', ''))
  const [saving, run] = useSaving()

  const save = () =>
    run(async () => {
      const [locationId, mediumId] = await Promise.all([
        ensureVocabItem('location', place),
        ensureVocabItem('medium', medium),
      ])
      await savePlant({ ...draftOf(plant), locationId, system, potSize: parseAmount(pot), mediumId })
      showToast('Saved')
      onClose()
    })

  return (
    <PartSheet
      title="Place and pot"
      plant={plant}
      wall={wallOfPlace(state, place)}
      saving={saving}
      onClose={onClose}
      onSave={() => void save()}
    >
      <RoomRow value={place} onChange={setPlace} />
      <RowOptions
        label="Grows in"
        options={SYSTEM_OPTIONS}
        value={system}
        onChange={(next) => next && setSystem(next)}
      />
      <SuggestField
        face="row"
        label="Medium"
        value={medium}
        onChange={setMedium}
        groups={usageGroups(mediums.all, mediums.recent, medium, 'All mediums')}
        addLabel="Add as a new medium"
        placeholder="what it stands in"
      />
      <RowInput
        label="Pot"
        unit="cm"
        inputMode="decimal"
        value={pot}
        onChange={(event) => setPot(event.target.value)}
      />
      <p className="mt-2 flex flex-wrap items-center gap-x-1 text-label">
        A bigger pot?
        <TextLink className="text-label" onClick={onRepot}>
          Log a repot
        </TextLink>
        Then it is in the history too.
      </p>
    </PartSheet>
  )
}

/** The frame of the sheets that change something about a plant without
 *  changing what it is: a title, and from `md` the plant beside it. */
function PartSheet({
  title,
  plant,
  wall,
  saving,
  onClose,
  onSave,
  children,
}: {
  title: string
  plant: Plant
  wall: string
  saving: boolean
  onClose: () => void
  onSave: () => void
  children: ReactNode
}) {
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      scene={
        <SceneWall className="max-md:hidden" wall={wall} bar={<NamePlate large>{plant.name}</NamePlate>}>
          <PlantArt plant={plant} width={230} className="scene-pot" />
        </SceneWall>
      }
      foot={
        <Plank foot disabled={saving} onClick={onSave}>
          Save
        </Plank>
      }
    >
      <h2 className="flex min-h-touch items-center pr-12 font-display text-[1.625rem] leading-8 font-bold">{title}</h2>
      {children}
    </Sheet>
  )
}

// --- where it came from -----------------------------------------------------------------

/** From whom, what it cost and whether it was bought at all: the same three
 *  rows for a plant that is here and for one that is just arriving. */
function OriginRows({
  from,
  price,
  how,
  onFrom,
  onPrice,
  onHow,
}: {
  from: string
  price: string
  how: OriginType | null
  onFrom: (value: string) => void
  onPrice: (value: string) => void
  onHow: (value: OriginType | null) => void
}) {
  const sources = originSources(useStore())
  return (
    <>
      <SuggestField
        face="row"
        label="From whom"
        value={from}
        onChange={onFrom}
        groups={[
          {
            label: 'Had plants from before',
            items: sources.map((source) => ({
              key: source.name,
              value: source.name,
              meta: plantCount(source.count),
              selected: source.name.toLowerCase() === from.trim().toLowerCase(),
            })),
          },
        ]}
        addLabel="Use as a new name"
        placeholder="a shop or a person"
      />
      <RowInput
        label="Price"
        unit="€"
        inputMode="decimal"
        value={price}
        onChange={(event) => onPrice(event.target.value)}
      />
      <RowOptions label="Not bought" options={NOT_BOUGHT} value={how} onChange={onHow} clearable />
    </>
  )
}

export function CameFromSheet({ plant, onClose }: { plant: Plant; onClose: () => void }) {
  const state = useStore()
  const given = plant.origin.type === 'trade' || plant.origin.type === 'gift' ? plant.origin.type : null
  const [from, setFrom] = useState(plant.origin.from)
  const [price, setPrice] = useState(priceInputValue(plant.origin.price))
  const [how, setHow] = useState<OriginType | null>(given)
  const [date, setDate] = useState(isoToInputValue(plant.origin.date ?? plant.createdAt))
  /** False for a plant whose arrival was never written down: the row shows the
   *  day its record was made, and saving leaves it without one rather than
   *  stamping that day on it as the day it arrived. */
  const [dateKnown, setDateKnown] = useState(plant.origin.date !== null)
  const [tc, setTc] = useState(plant.tissueCulture === true)
  const [saving, run] = useSaving()

  const save = () =>
    run(async () => {
      await savePlant({
        ...draftOf(plant),
        origin: {
          // Trade or gift, or bought. A plant still carrying an older kind —
          // nursery, shop, own cutting — keeps it unless one of these is ticked.
          type: how ?? (given ? null : plant.origin.type),
          from: from.trim(),
          date: dateKnown ? inputValueToISO(date) : null,
          price: parseAmount(price),
        },
        // Only ever written as true: a plant not from tissue culture says so
        // by not carrying the field, as every older record does.
        tissueCulture: tc ? true : undefined,
      })
      showToast('Saved')
      onClose()
    })

  return (
    <PartSheet
      title="Where it came from"
      plant={plant}
      wall={wallFor(state, plant.locationId)}
      saving={saving}
      onClose={onClose}
      onSave={() => void save()}
    >
      <DatePickerField
        row
        label="Arrived"
        value={date}
        onChange={(value) => {
          setDate(value)
          setDateKnown(true)
        }}
      />
      <OriginRows from={from} price={price} how={how} onFrom={setFrom} onPrice={setPrice} onHow={setHow} />
      <RowCheck label="From tissue culture" checked={tc} onChange={setTc} />
    </PartSheet>
  )
}

// --- family ---------------------------------------------------------------------------

export function FamilySheet({ plant, onClose }: { plant: Plant; onClose: () => void }) {
  const state = useStore()
  const offspring = descendantCodes(state, plant.code)
  // Not itself, and nothing already below it: a plant that descends from its
  // own cutting is a loop, and a loop is a family tree that never ends.
  const candidates = ownedPlants(state).filter(
    (other) => other.code !== plant.code && !offspring.has(other.code),
  )
  const [parentCode, setParentCode] = useState(plant.parent?.code ?? '')
  const [method, setMethod] = useState<PropagationMethod>(plant.parent?.method ?? 'cutting')
  const [saving, run] = useSaving()
  const parent = parentCode ? findPlant(state, parentCode) : undefined

  const save = () =>
    run(async () => {
      await savePlant({ ...draftOf(plant), parent: parent ? { code: parent.code, method } : null })
      showToast('Saved')
      onClose()
    })

  return (
    <Sheet open onClose={onClose} title="Family">
      <div className="kin-scene" style={{ background: wallFor(state, plant.locationId) }}>
        {parent ? (
          <span className="kin">
            <span className="kin-stage">
              <PlantArt plant={parent} width={100} className="grown" key={parent.code} />
            </span>
            <span className="kin-wood">
              <NamePlate>{parent.name}</NamePlate>
            </span>
          </span>
        ) : null}
        <span className="kin">
          <span className="kin-stage">
            <PlantArt plant={plant} width={parent ? 74 : 100} />
          </span>
          <span className="kin-wood">
            <NamePlate>{plant.name}</NamePlate>
          </span>
        </span>
      </div>

      <SuggestField
        face="row"
        label="Propagated from"
        value={parent?.name ?? ''}
        placeholder="none of yours"
        groups={[
          {
            label: 'Plants you have',
            items: candidates.map((candidate) => ({
              key: candidate.code,
              value: candidate.name,
              detail: formatSpecies(candidate),
              detailItalic: true,
              meta: candidate.code,
              leading: <PlantThumb plant={candidate} />,
              search: `${formatSpecies(candidate)} ${candidate.code}`,
              selected: candidate.code === parentCode,
              onPick: () => setParentCode(candidate.code),
            })),
          },
        ]}
      />
      {parent ? (
        <>
          <RowOptions
            label="Started as"
            options={METHOD_OPTIONS}
            value={method}
            onChange={(next) => next && setMethod(next)}
          />
          <Lineage state={state} parent={parent} />
        </>
      ) : null}
      {childrenOf(state, plant.code).length > 0 ? (
        <p className={small}>
          {plant.name} has {plural(offspring.size, 'plant')} of its own below it. Moving it to another parent moves
          that whole branch with it.
        </p>
      ) : null}
      {parent ? (
        <TextLink className="mt-2" onClick={() => setParentCode('')}>
          It is not from one of mine
        </TextLink>
      ) : null}
      <Plank foot disabled={saving} onClick={() => void save()}>
        Save
      </Plank>
    </Sheet>
  )
}

/** The line being joined, from the first of it down to this plant. Nothing to
 *  say while the parent is itself the first. */
function Lineage({ state, parent }: { state: State; parent: Plant }) {
  const above = ancestorsOf(state, parent.code)
  if (above.length === 0) return null
  return (
    <p className={small}>The line: {[...above, parent].map((plant) => plant.name).join(', then ')}, then this one.</p>
  )
}

// --- I have it now ----------------------------------------------------------------------

/**
 * A wish arriving: out of its packet and into a pot. It gets a name, a room
 * and the day it came — that day is the one its page reads back, and the wait
 * ends there — and, if you have them, who it came from and what it cost.
 */
export function HaveSheet({
  plant,
  onClose,
  onDone,
}: {
  plant: Plant
  onClose: () => void
  onDone: (code: string) => void
}) {
  const state = useStore()
  const species = formatSpecies(plant) || plant.name
  const [name, setName] = useState('')
  const [place, setPlace] = useState('')
  const [system, setSystem] = useState<System>(plant.system)
  const [date, setDate] = useState(todayInputValue())
  const [from, setFrom] = useState(plant.origin.from)
  const [price, setPrice] = useState(priceInputValue(plant.origin.price))
  const [how, setHow] = useState<OriginType | null>(null)
  const [saving, run] = useSaving()
  const taken = findNameClash(state.plants, name, plant.code)
  const arrived = inputValueToISO(date) ?? nowISO()
  const waited = Math.max(0, daysBetween(plant.createdAt, arrived))

  const save = () =>
    run(async () => {
      const locationId = await ensureVocabItem('location', place)
      const called = name.trim() || species
      await savePlant({
        ...draftOf(plant),
        name: called,
        locationId,
        system,
        origin: { type: how, from: from.trim(), date: arrived, price: parseAmount(price) },
        wish: false,
        // The note moves into the log below rather than staying in a field
        // nothing renders once the plant is yours.
        wishNote: '',
      })
      await logEvent({
        plantCode: plant.code,
        type: 'note',
        date: arrived,
        text: plant.wishNote.trim(),
        fromWishlist: waited,
      })
      showToast(`${called} is on the shelf`)
      onDone(plant.code)
    })

  return (
    <Sheet
      open
      tall
      onClose={onClose}
      title="I have it now"
      scene={
        <SceneWall
          wall={wallOfPlace(state, place)}
          bar={<PlateInput value={name} invalid={taken !== undefined} onChange={setName} />}
        >
          <Packet plant={plant} className="packet-spent" />
          <PlantArt plant={plant} width={230} className="scene-pot grown" />
        </SceneWall>
      }
      foot={
        <Plank foot disabled={saving || taken !== undefined} onClick={() => void save()}>
          Put it on the shelf
        </Plank>
      }
    >
      <NameTaken by={taken} />
      <h2 className="pb-1 font-display text-[1.5625rem] leading-[1.18] font-semibold text-balance italic md:pr-8 md:text-[1.875rem]">
        {species}
      </h2>
      <RoomRow value={place} onChange={setPlace} />
      <RowOptions
        label="Grows in"
        options={SYSTEM_OPTIONS}
        value={system}
        onChange={(next) => next && setSystem(next)}
      />
      <DatePickerField row label="Arrived" value={date} onChange={setDate} />
      <OriginRows from={from} price={price} how={how} onFrom={setFrom} onPrice={setPrice} onHow={setHow} />
      <p className={small}>
        {plant.wishNote.trim() ? 'Why you wanted it goes' : 'It goes'} into its history, with the{' '}
        {plural(waited, 'day')} you waited.
      </p>
    </Sheet>
  )
}
