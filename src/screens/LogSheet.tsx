/**
 * Logging anything that is not a plain watering, and correcting anything
 * already logged.
 *
 * One sheet that swaps its contents rather than stacking a second one on top:
 * the six actions, a date picker, a note, a repot. That is the same move the
 * old actions sheet made, kept because the alternative is two dimmed layers and
 * no way back from either.
 *
 * There is no free-text box beside the six buttons. There used to be, and it
 * wrote exactly the same record as the Note button next to it.
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { preparePhoto, storePhoto, type PreparedPhoto } from '~/data/photos'
import { vocabOf, vocabUsage } from '~/data/selectors'
import { PON_DAYS, PON_EVERY_DAYS } from '~/data/settling'
import {
  ensureVocabItem,
  logEvent,
  startSettling,
  updateEvent,
  useStore,
  type EventDraft,
} from '~/data/store'
import {
  SYSTEMS,
  type EventPhoto,
  type NoteEvent,
  type Plant,
  type PlantEvent,
  type RepotEvent,
  type System,
} from '~/data/types'
import { nowISO } from '~/lib/date'
import { newId } from '~/lib/id'
import { Button } from '~/ui/Button'
import { Icon, type IconName } from '~/ui/Icon'
import { DateChip, DatePicker } from '~/ui/DatePicker'
import { label, parseDecimal } from '~/lib/format'
import { LineCheck, LineInput, LineOptions, LineTextArea } from '~/ui/lines'
import { SuggestField, usageGroups } from '~/ui/suggest'
import { Sheet } from '~/ui/Sheet'
import { type ChipTone } from '~/ui/Card'
import { cn } from '~/lib/cn'
import { navigate, routes } from '~/lib/router'

type Action = { icon: IconName; tone: ChipTone; label: string; mode: Mode }

/**
 * What can be logged, in one grid, in the order you reach for them.
 *
 * Watering is one press on the drop, so this sheet is for everything else. The
 * groups it used to have went with the labels over them; five or six circles
 * are few enough to read without them. Water is last, because it is only here
 * for the day you forgot to log it.
 *
 * The photo is not one of them until there is one. Before, the camera tile
 * above the grid is how a picture gets taken; after, every circle logs its
 * entry with that picture, and "Photo only" appears for a picture that is not
 * of anything in particular.
 *
 * Propagate is not an entry in this plant's log but a new plant off it — a
 * cutting, a corm, a division or a seed — so it leaves the sheet for the new
 * plant form, its parent already chosen. It is here because this is where
 * you are standing the moment you have just taken one. With a photograph
 * attached it steps aside: the picture is of this plant, and the form would
 * quietly drop it.
 *
 * Tone follows the history's own mapping, so an entry looks the same here as
 * it will in the record: blue is a watering, green is the plant, ink is
 * bookkeeping.
 */
const ACTIONS: Action[] = [
  { icon: 'leaf', tone: 'leaf', label: 'New leaf', mode: 'leaf' },
  { icon: 'bloom', tone: 'leaf', label: 'Blooming', mode: 'bloom' },
  { icon: 'pot', tone: 'leaf', label: 'Repot', mode: 'repot' },
  { icon: 'scissors', tone: 'leaf', label: 'Propagate', mode: 'propagate' },
  { icon: 'note', tone: 'ink', label: 'Note', mode: 'note' },
  { icon: 'droplet', tone: 'water', label: 'Water', mode: 'water' },
]

const PHOTO_ONLY: Action = { icon: 'image', tone: 'ink', label: 'Photo only', mode: 'photo' }

const FILL: Record<ChipTone, string> = {
  water: 'bg-water text-on-accent',
  leaf: 'bg-leaf text-on-accent',
  ink: 'bg-ink text-paper',
}

type Mode = 'actions' | 'date' | 'water' | 'leaf' | 'bloom' | 'note' | 'repot' | 'photo' | 'propagate'

/** What the sheet was opened to do: pick an action, or fix an existing entry. */
export type LogIntent =
  | { kind: 'new' }
  | { kind: 'edit'; event: PlantEvent }
  /** Straight into a new repot, from the plant's Where it lives sheet: a new
   *  pot is a repot, not a correction. `back` returns to that sheet. */
  | { kind: 'repot'; back?: () => void }

/**
 * A photograph picked before the entry it belongs to exists.
 *
 * It is attached to the sheet rather than to an action, the same way the date
 * is: you took a picture of something, and *what* it was is the button you
 * press next. That is what makes "a photo of the new leaf" one entry instead of
 * a leaf and a photograph filed separately.
 *
 * `claim` draws the id, writes the bytes under it, and hands back the fields
 * the new entry should carry. Bytes first, deliberately: if storing them fails
 * there is simply no entry, where the other order leaves one claiming a picture
 * that will never load. Bytes nobody points at are invisible; a broken promise
 * on a row someone can see is not.
 */
type Pending = { claim: () => Promise<{ id: string; photo: EventPhoto }> }

export function LogSheet({
  plant,
  intent,
  onClose,
  onLogged,
  onShowQr,
  onCopyLink,
}: {
  plant: Plant
  intent: LogIntent | null
  onClose: () => void
  /** A new entry was written — not an edit, which starts from the record. */
  onLogged: () => void
  /** The tag's two halves, offered under the grid from `md` — see `ThePlant`. */
  onShowQr: () => void
  onCopyLink: () => void
}) {
  const [mode, setMode] = useState<Mode>('actions')
  const [date, setDate] = useState(nowISO)
  /** Where `date` should return to — picking a date is a detour, not a step. */
  const [returnTo, setReturnTo] = useState<Mode>('actions')
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null)
  const [photoError, setPhotoError] = useState('')
  /** A note or a repot opened in place, under the grid, so the date and the
   *  photograph above stay part of what is being written. */
  const [open, setOpen] = useState<'note' | 'repot' | null>(null)
  const picker = useRef<HTMLInputElement>(null)

  // Opening on an existing entry lands straight in its form, carrying its date.
  useEffect(() => {
    if (!intent) return
    setPhoto(null)
    setPhotoError('')
    setOpen(null)
    if (intent.kind === 'edit') {
      setDate(intent.event.date)
      setMode(intent.event.type === 'repot' ? 'repot' : 'note')
    } else if (intent.kind === 'repot') {
      setDate(nowISO())
      setMode('repot')
    } else {
      setDate(nowISO())
      setMode('actions')
    }
  }, [intent])

  // The preview outlives neither the pick that replaced it nor the sheet.
  useEffect(() => {
    if (!photo) return
    return () => URL.revokeObjectURL(photo.previewUrl)
  }, [photo])

  // Above the return below: a ref is a hook, and hooks are called every time.
  const logging = useRef(false)

  if (!intent) return null

  const editing = intent.kind === 'edit' ? intent.event : null

  // Never set while editing: the picker is only reachable from the actions
  // view, and opening the sheet on an existing entry lands past it.
  const pending: Pending | null = photo
    ? {
        claim: async () => {
          const id = newId()
          await storePhoto(id, photo)
          return { id, photo: { width: photo.width, height: photo.height } }
        },
      }
    : null

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // An input holds on to its last file, so picking the same one twice would
    // fire no second change event.
    event.target.value = ''
    if (!file) return

    setPhotoError('')
    try {
      setPhoto(await preparePhoto(file))
    } catch {
      setPhotoError('That photo could not be read.')
    }
  }

  const log = oneAtATime(logging, async (draft: EventDraft) => {
    let attached: { id: string; photo: EventPhoto } | undefined
    if (pending) {
      try {
        attached = await pending.claim()
      } catch {
        setPhotoError('That photo could not be saved.')
        return
      }
    }

    await logEvent({ ...draft, date, ...attached })
    onClose()
    onLogged()
  })

  const logged = () => {
    onClose()
    onLogged()
  }

  const openDate = (from: Mode) => {
    setReturnTo(from)
    setMode('date')
  }

  const titles: Record<Mode, string> = {
    actions: 'Log activity',
    date: 'When?',
    water: 'Log activity',
    leaf: 'Log activity',
    bloom: 'Log activity',
    note: editing ? 'Edit note' : 'Note',
    repot: editing ? 'Edit repot' : 'Repot',
    photo: 'Log activity',
    propagate: 'Log activity',
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={titles[mode]}
      // Only the date is a detour with somewhere to go back to. A new note or
      // repot opens in place; an entry being edited has no actions view
      // behind it, so a back arrow there would lead somewhere it never was.
      onBack={
        mode === 'date'
          ? () => setMode(returnTo)
          : intent.kind === 'repot' && mode === 'repot'
            ? intent.back
            : undefined
      }
    >
      <input
        ref={picker}
        type="file"
        accept="image/*"
        onChange={choosePhoto}
        tabIndex={-1}
        aria-hidden
        className="hidden"
      />

      {mode === 'actions' ? (
        <>
          {/* The date first, because it applies to everything under it —
              the photograph included. */}
          <div>
            <DateChip value={date} onClick={() => openDate('actions')} />
          </div>
          <PhotoTile
            photo={photo}
            onPick={() => picker.current?.click()}
            onClear={() => setPhoto(null)}
          />
          {photoError ? (
            <p role="status" className="mt-2 text-center text-[0.8125rem] text-ember">
              {photoError}
            </p>
          ) : null}
          {photo ? (
            <p className="mt-6 text-center text-[0.875rem] text-ink-muted">Tap what it shows</p>
          ) : null}
          <div className={cn('grid grid-cols-3 gap-x-3 gap-y-6', photo ? 'mt-2' : 'mt-6')}>
            {(photo
              ? [...ACTIONS.filter((action) => action.mode !== 'propagate'), PHOTO_ONLY]
              : ACTIONS
            ).map((action) => (
              <button
                key={action.mode}
                type="button"
                onClick={() => {
                  if (action.mode === 'water') void log({ type: 'water', plantCode: plant.code, fertilized: true })
                  else if (action.mode === 'leaf') void log({ type: 'leaf', plantCode: plant.code })
                  else if (action.mode === 'bloom') void log({ type: 'bloom', plantCode: plant.code })
                  // A picture of nothing in particular. Only offered once
                  // there is a picture to log.
                  else if (action.mode === 'photo') void log({ type: 'photo', plantCode: plant.code })
                  else if (action.mode === 'propagate') {
                    onClose()
                    navigate(routes.newFrom(plant.code))
                  }
                  else if (action.mode === 'note' || action.mode === 'repot') {
                    setOpen((was) => (was === action.mode ? null : action.mode as 'note' | 'repot'))
                  }
                }}
                aria-expanded={action.mode === 'note' || action.mode === 'repot' ? open === action.mode : undefined}
                className={cn(
                  'warm group mx-auto flex w-fit flex-col items-center gap-2 active:opacity-70 hover:text-ink',
                  // The one that is open stays lit; the rest step back without
                  // going away, so switching is still one tap.
                  open && open !== action.mode ? 'opacity-40' : '',
                  'transition-opacity duration-200 ease-grow',
                )}
              >
                <span
                  className={cn(
                    'inline-flex size-15 items-center justify-center rounded-full shadow-md',
                    // `translate`, not `transform`: Tailwind v4 puts these
                    // on the standalone property, which a transition list
                    // naming only `transform` would never animate.
                    'transition-[translate,box-shadow] duration-200 ease-grow',
                    'group-hover:-translate-y-0.5 group-hover:shadow-lg',
                    'group-active:translate-y-0',
                    'motion-reduce:transition-none motion-reduce:group-hover:translate-y-0',
                    FILL[action.tone],
                  )}
                >
                  <Icon name={action.icon} size={26} />
                </span>
                <span className="text-[0.8125rem] font-medium">{action.label}</span>
              </button>
            ))}
          </div>
          {open ? (
            <div key={open} className="mt-6 border-t border-line pt-6">
              {open === 'note' ? (
                <NoteForm plant={plant} date={date} editing={null} pending={pending} onDone={logged} />
              ) : (
                <RepotForm plant={plant} date={date} editing={null} pending={pending} onDone={logged} />
              )}
            </div>
          ) : (
            <ThePlant
              onShowQr={() => {
                onClose()
                onShowQr()
              }}
              onCopyLink={() => {
                onClose()
                onCopyLink()
              }}
            />
          )}
        </>
      ) : mode === 'date' ? (
        <DatePicker value={date} onChange={setDate} onDone={() => setMode(returnTo)} />
      ) : mode === 'repot' ? (
        <RepotForm
          plant={plant}
          date={date}
          editing={editing?.type === 'repot' ? editing : null}
          pending={pending}
          onPickDate={() => openDate('repot')}
          onDone={onClose}
        />
      ) : (
        <NoteForm
          plant={plant}
          date={date}
          editing={editing?.type === 'note' ? editing : null}
          pending={pending}
          onPickDate={() => openDate('note')}
          onDone={onClose}
        />
      )}
    </Sheet>
  )
}

/**
 * The plant itself, under what can be logged about it, from `md`.
 *
 * A phone has these on the page — the QR at the foot of the photograph, the
 * link beside the name — and a desktop had them in a small menu on the
 * photograph, with Water, Log and Edit. Edit stayed on the photograph and Log
 * became the way in here, so the two halves of the tag come with it: smaller
 * and outlined, because they write nothing down.
 */
function ThePlant({ onShowQr, onCopyLink }: { onShowQr: () => void; onCopyLink: () => void }) {
  const items: { icon: IconName; label: string; onClick: () => void }[] = [
    { icon: 'qr', label: 'QR code', onClick: onShowQr },
    { icon: 'link', label: 'Copy tag link', onClick: onCopyLink },
  ]

  return (
    <div role="group" aria-labelledby="the-plant" className="mt-6 hidden border-t border-line pt-4 md:block">
      <p id="the-plant" className="text-center text-label uppercase text-ink-faint">
        The plant
      </p>
      <div className="mx-auto mt-3 grid w-2/3 grid-cols-2 gap-x-3">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className="warm group mx-auto flex w-fit flex-col items-center gap-2 text-ink-muted active:opacity-70 hover:text-ink"
          >
            <span className="lift inline-flex size-touch items-center justify-center rounded-full border border-line-strong group-hover:border-ink-faint">
              <Icon name={item.icon} size={20} />
            </span>
            <span className="text-[0.8125rem] font-medium">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** The date's opposite number: what this entry is *of*, next to when it was.
 *  Once a photograph is attached it shows it, because a thumbnail is the only
 *  honest confirmation that the right picture was picked. */
/**
 * The camera, as the first thing under the date.
 *
 * Empty, it is a dashed place to tap; the file input it opens offers the
 * camera on a phone and the library everywhere. Filled, the picture stands in
 * the same box, so the grid below does not jump when it arrives.
 */
function PhotoTile({
  photo,
  onPick,
  onClear,
}: {
  photo: PreparedPhoto | null
  onPick: () => void
  onClear: () => void
}) {
  if (!photo) {
    return (
      <button
        type="button"
        onClick={onPick}
        className={cn(
          'warm mt-6 flex h-44 w-full flex-col items-center justify-center gap-2 rounded-xl',
          'border-[1.5px] border-dashed border-line-strong bg-sunk text-ink-muted',
          'active:opacity-70 hover:border-ink-faint hover:text-ink',
        )}
      >
        <Icon name="camera" size={30} />
        <span className="text-body font-medium text-ink">Take a photo</span>
        <span className="text-[0.8125rem]">or tap below to log without one</span>
      </button>
    )
  }

  return (
    <div className="relative mt-6 h-52 overflow-hidden rounded-xl bg-sunk">
      <img src={photo.previewUrl} alt="" className="size-full object-cover" />
      <button
        type="button"
        onClick={onClear}
        aria-label="Remove this photo"
        className="lift absolute top-4 right-4 flex size-10 items-center justify-center rounded-full bg-floating text-ink shadow-md active:opacity-70"
      >
        <Icon name="close" size={19} />
      </button>
      <button
        type="button"
        onClick={onPick}
        className="lift absolute right-4 bottom-4 inline-flex h-9 items-center gap-1 rounded-md bg-floating px-3 text-[0.875rem] font-semibold text-ink shadow-md active:opacity-70"
      >
        <Icon name="camera" size={16} />
        Retake
      </button>
    </div>
  )
}

// --- note -------------------------------------------------------------------

function NoteForm({
  plant,
  date,
  editing,
  pending,
  onPickDate,
  onDone,
}: {
  plant: Plant
  date: string
  editing: NoteEvent | null
  pending: Pending | null
  /** Only when the form stands alone. Opened under the grid, the date chip
   *  at the top of the sheet already covers it. */
  onPickDate?: () => void
  onDone: () => void
}) {
  const [text, setText] = useState(editing?.text ?? '')

  const saving = useRef(false)
  const save = oneAtATime(saving, async () => {
    const trimmed = text.trim()
    if (!trimmed) return

    if (editing) {
      await updateEvent(editing.id, { text: trimmed, date })
    } else {
      await logEvent({
        type: 'note',
        plantCode: plant.code,
        text: trimmed,
        date,
        ...(await pending?.claim()),
      })
    }
    onDone()
  })

  return (
    <div>
      {onPickDate ? <DateChip value={date} onClick={onPickDate} /> : null}
      <LineTextArea
        aria-label="Note"
        value={text}
        autoFocus={!editing}
        onChange={(event) => setText(event.target.value)}
        placeholder="What happened?"
        fieldClassName={onPickDate ? 'mt-6' : ''}
      />
      <Button
        variant="accent"
        icon="check"
        block
        disabled={!text.trim()}
        onClick={() => void save()}
        className="mt-6"
      >
        {editing ? 'Save changes' : 'Save note'}
      </Button>
    </div>
  )
}

// --- repot ------------------------------------------------------------------

function RepotForm({
  plant,
  date,
  editing,
  pending,
  onPickDate,
  onDone,
}: {
  plant: Plant
  date: string
  editing: RepotEvent | null
  pending: Pending | null
  /** Only when the form stands alone. Opened under the grid, the date chip
   *  at the top of the sheet already covers it. */
  onPickDate?: () => void
  onDone: () => void
}) {
  const state = useStore()
  const mediums = vocabOf(state, 'medium')
  const mediumUsage = vocabUsage(state, 'medium')
  const currentMedium = mediums.find((item) => item.id === (editing?.mediumId ?? plant.mediumId))

  const [toSize, setToSize] = useState(
    String(editing?.toSize ?? (plant.potSize ? plant.potSize + 3 : '')),
  )
  const [medium, setMedium] = useState(currentMedium?.name ?? '')
  const [system, setSystem] = useState<System>(editing?.toSystem ?? plant.system)
  const [reason, setReason] = useState(editing?.reason ?? '')
  const [intoPon, setIntoPon] = useState(false)

  // Opened under the grid, the form starts below the fold of a short phone.
  // A note gets there by focusing its box; a repot has nothing to focus first.
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!onPickDate) top.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [onPickDate])

  const saving = useRef(false)
  const save = oneAtATime(saving, async () => {
    const mediumId = await ensureVocabItem('medium', medium)
    const fields = {
      toSize: parseDecimal(toSize),
      mediumId: mediumId ?? plant.mediumId,
      toSystem: system,
      reason: reason.trim(),
      date,
    }
    if (editing) {
      await updateEvent(editing.id, fields)
    } else {
      await logEvent({
        type: 'repot',
        plantCode: plant.code,
        fromSize: plant.potSize,
        fromSystem: plant.system,
        ...fields,
        ...(await pending?.claim()),
      })
      if (intoPon) await startSettling(plant.code, 'pon', date)
    }
    onDone()
  })

  return (
    <div ref={top} className="flex flex-col gap-6">
      {onPickDate ? <DateChip value={date} onClick={onPickDate} /> : null}

      <p className="text-[0.875rem] text-ink-muted text-pretty">
        Repotting changes the plant itself, not just the log — the system, pot size and medium below
        become the plant&rsquo;s.
      </p>

      <LineOptions
        caption="System"
        options={SYSTEMS.map((value) => ({ value, label: label(value) }))}
        value={system}
        onChange={(next) => {
          if (!next) return
          setSystem(next)
          // Off soil into passive hydro is the move into pon, so the weeks of
          // water from the top are ticked for you — and unticked if the
          // system goes back. The box is still yours to change after.
          if (!editing) setIntoPon(plant.system === 'soil' && next === 'passive-hydro')
        }}
      />

      <div className="flex gap-6">
        <LineInput
          caption="From"
          unit="cm"
          mono
          value={editing?.fromSize ?? plant.potSize ?? ''}
          readOnly
          fieldClassName="w-28"
          className="text-ink-muted"
        />
        <LineInput
          caption="To"
          unit="cm"
          mono
          inputMode="numeric"
          value={toSize}
          onChange={(event) => setToSize(event.target.value)}
          fieldClassName="w-28"
        />
      </div>

      <SuggestField
        face="line"
        label="Medium"
        value={medium}
        onChange={setMedium}
        groups={usageGroups(mediumUsage.all, mediumUsage.recent, medium, 'All mediums')}
        addLabel="Add as a new medium"
        placeholder="medium"
      />

      <LineInput
        caption="Why"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Roots through the bottom"
      />

      {/* Ticked by the system going from soil to passive hydro; otherwise off,
          because the medium is a name typed by hand and the app cannot tell
          that "Pon" means pon. Only on a new repot — correcting an old one is
          not the day it moved. */}
      {editing ? null : (
        <div className="-mt-2">
          <LineCheck label="Settle into pon" checked={intoPon} onChange={setIntoPon} />
          <p className="-mt-1 text-[0.8125rem] leading-5 text-ink-faint text-pretty">
            Water from the top every {PON_EVERY_DAYS} days for {PON_DAYS / 7} weeks, the
            reservoir empty till then.
          </p>
        </div>
      )}

      <Button variant="accent" icon="check" block onClick={() => void save()}>
        {editing ? 'Save changes' : 'Log repot'}
      </Button>
    </div>
  )
}

/**
 * A press that does nothing while the last one is still being written. Each of
 * these closes its sheet or form once the entry has landed, so until then the
 * button is still under the finger, and a double tap logged two of the same
 * leaf, note or repot.
 */
function oneAtATime<A extends unknown[]>(
  busy: { current: boolean },
  run: (...args: A) => Promise<void>,
) {
  return async (...args: A) => {
    if (busy.current) return
    busy.current = true
    try {
      await run(...args)
    } finally {
      busy.current = false
    }
  }
}
