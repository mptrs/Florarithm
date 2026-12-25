/**
 * Logging anything that is not a plain watering, and correcting anything
 * already logged.
 *
 * Everything you can write down stands on two shelves. You take one, say when,
 * add a photograph if there is one, and the plank at the foot writes it. A
 * photograph belongs to the entry rather than being one: "a photo of the new
 * leaf" is one line in the history, not two.
 *
 * One sheet that swaps its contents rather than stacking a second one on top:
 * the alternative is two dimmed layers and no way back from either.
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
import { daysSince, formatDate, nowISO } from '~/lib/date'
import { newId } from '~/lib/id'
import { announce } from '~/ui/announce'
import { DatePicker } from '~/ui/DatePicker'
import { label, parseAmount } from '~/lib/format'
import { LineCheck, LineInput, LineOptions, LineTextArea } from '~/ui/lines'
import { SuggestField, usageGroups } from '~/ui/suggest'
import { Sheet } from '~/ui/Sheet'
import { Fact, Plank, TextLink, Thing, type ThingName } from '~/ui/shelf'
import { navigate, routes } from '~/lib/router'
import { keepWriting, type UnsavedNote } from '~/ui/logRequest'
import { showToast } from '~/ui/toast'

type Kind = 'leaf' | 'bloom' | 'repot' | 'propagate' | 'note' | 'water' | 'photo'
type Mode = 'new' | 'date' | 'edit'

/**
 * What can be logged, as things on two shelves, in the order you reach for
 * them. You take one, and the foot of the sheet says what it will write down.
 *
 * Water comes late, because it is only here for the day you forgot to log it.
 *
 * Propagate is not an entry in this plant's log but a new plant off it — a
 * cutting, a corm, a division or a seed — so it leaves for the new plant's own
 * sheet, its parent already chosen. It is here because this is where you are
 * standing the moment you have just taken one.
 */
const KINDS: readonly { kind: Kind; thing: ThingName; width: number; label: string; save: string }[] = [
  { kind: 'leaf', thing: 'leaf', width: 48, label: 'New leaf', save: 'Save new leaf' },
  { kind: 'bloom', thing: 'bloom', width: 48, label: 'Bloom', save: 'Save bloom' },
  { kind: 'repot', thing: 'repot', width: 54, label: 'Repot', save: 'Save repot' },
  { kind: 'propagate', thing: 'cutting', width: 48, label: 'Propagate', save: 'Add the new plant' },
  { kind: 'note', thing: 'sheet', width: 42, label: 'Note', save: 'Save note' },
  { kind: 'photo', thing: 'camera', width: 54, label: 'Photo', save: 'Save photo' },
  { kind: 'water', thing: 'can', width: 60, label: 'Water', save: 'Save water' },
]

/** What the sheet was opened to do: pick an action, or fix an existing entry. */
export type LogIntent =
  | { kind: 'new'; start?: Kind }
  | { kind: 'edit'; event: PlantEvent }
  /** A note that was closed before it was saved, as it was left. */
  | { kind: 'resume'; note: UnsavedNote }
  /** Straight into a new repot, from the plant's Where it lives sheet: a new
   *  pot is a repot, not a correction. `back` returns to that sheet. */
  | { kind: 'repot'; back?: () => void }

/** An entry, and a word about it when it was a milestone: true if there was. */
async function write(draft: EventDraft): Promise<boolean> {
  let told = false
  await announce(() => logEvent(draft), () => (told = true))
  return told
}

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
  onClose: close,
  onLogged,
}: {
  plant: Plant
  intent: LogIntent | null
  onClose: () => void
  /** A new entry was written — not an edit, which starts from the record. */
  /** Told whether the entry was a milestone, which has been said by then. */
  onLogged: (milestone: boolean) => void
}) {
  const [mode, setMode] = useState<Mode>('new')
  const [kind, setKind] = useState<Kind>('leaf')
  const [date, setDate] = useState(nowISO)
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null)
  const [photoError, setPhotoError] = useState('')
  // Held here rather than in its form, so that looking at another thing on the
  // shelf, or at the calendar, does not cost you the words.
  const [text, setText] = useState('')
  const picker = useRef<HTMLInputElement>(null)

  // Opening on an existing entry lands straight in its form, carrying its date.
  useEffect(() => {
    if (!intent) return
    setPhoto(null)
    setPhotoError('')
    if (intent.kind === 'resume') {
      const { note } = intent
      setText(note.text)
      setDate(note.date)
      // The picture is still here, but its preview went with the sheet.
      if (note.photo) {
        const { bytes, type } = note.photo
        setPhoto({ ...note.photo, previewUrl: URL.createObjectURL(new Blob([bytes], { type })) })
      }
      setMode(note.editing ? 'edit' : 'new')
      setKind('note')
      return
    }
    setText(intent.kind === 'edit' && intent.event.type === 'note' ? intent.event.text : '')
    if (intent.kind === 'edit') {
      setDate(intent.event.date)
      setMode('edit')
    } else {
      setDate(nowISO())
      setMode('new')
      setKind(intent.kind === 'repot' ? 'repot' : (intent.start ?? 'leaf'))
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

  const editing = intent.kind === 'edit' ? intent.event : intent.kind === 'resume' ? intent.note.editing : null

  /** Closed by hand, with a tap beside the sheet as easily as on its cross. A
   *  note half written is said to be lost, and is not yet. */
  const onClose = () => {
    close()
    const note = editing?.type === 'note' ? editing : null
    if ((editing && !note) || !text.trim() || text.trim() === note?.text) return
    showToast('Your note was not saved', 'warning', {
      label: 'Keep writing',
      onPress: () => keepWriting({ plantCode: plant.code, text, date, photo, editing: note }),
    })
  }

  // Never set while editing: the picker is only reachable while
  // something new is being written, and opening the sheet on an existing entry lands past it.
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

    const milestone = await write({ ...draft, date, ...attached })
    close()
    onLogged(milestone)
  })

  const logged = (milestone: boolean) => {
    close()
    onLogged(milestone)
  }

  const pick = (next: Kind) => {
    setKind(next)
    // A photograph is the one kind that is nothing without its file.
    if (next === 'photo' && !photo) picker.current?.click()
  }

  const save = () => {
    if (kind === 'propagate') {
      onClose()
      navigate(routes.newFrom(plant.code))
    } else if (kind === 'photo' && !photo) picker.current?.click()
    else if (kind === 'water') void log({ type: 'water', plantCode: plant.code, fertilized: true })
    else if (kind === 'leaf' || kind === 'bloom' || kind === 'photo') {
      void log({ type: kind, plantCode: plant.code })
    }
  }

  const when = (
    <Fact name="When" strong onPress={() => setMode('date')} label={`When: ${dayWord(date)}`}>
      {dayWord(date)}
    </Fact>
  )

  const title =
    mode === 'date'
      ? 'When?'
      : editing
        ? editing.type === 'repot'
          ? 'Edit repot'
          : 'Edit note'
        : `Log for ${plant.name}`

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      // The date is a detour with somewhere to go back to, and so is a repot
      // that was reached from another sheet.
      onBack={
        mode === 'date'
          ? () => setMode(editing ? 'edit' : 'new')
          : intent.kind === 'repot'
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

      {mode === 'date' ? (
        <DatePicker value={date} onChange={setDate} onDone={() => setMode(editing ? 'edit' : 'new')} />
      ) : editing ? (
        <>
          {when}
          {editing.type === 'repot' ? (
            <RepotForm plant={plant} date={date} editing={editing} pending={null} onDone={close} />
          ) : (
            <NoteForm
              plant={plant}
              date={date}
              editing={editing.type === 'note' ? editing : null}
              pending={null}
              text={text}
              onText={setText}
              onDone={close}
            />
          )}
        </>
      ) : (
        <>
          <div role="radiogroup" aria-label="What happened" className="things sheet-bleed">
            {KINDS.map((each) => (
              <button
                key={each.kind}
                type="button"
                role="radio"
                aria-checked={kind === each.kind}
                onClick={() => pick(each.kind)}
                className="thing grasp"
              >
                <span className="thing-stage">
                  <span className="takes">
                    <Thing name={each.thing} width={each.width} />
                  </span>
                </span>
                <span className="thing-name">{each.label}</span>
              </button>
            ))}
          </div>

          {kind === 'propagate' ? (
            <p className="mt-4 text-ink-muted text-pretty">
              {`A cutting, a corm, a division or a seed off ${plant.name} becomes a plant of its own.`}
            </p>
          ) : (
            <div className="mt-3">
              {when}
              {photo ? (
                <PhotoRow
                  photo={photo}
                  onPick={() => picker.current?.click()}
                  onClear={() => setPhoto(null)}
                />
              ) : (
                <Fact name="Photo" strong label="Add a photo" onPress={() => picker.current?.click()}>
                  Add
                </Fact>
              )}
              {photoError ? (
                <p role="status" className="text-warn">
                  {photoError}
                </p>
              ) : null}
            </div>
          )}

          {kind === 'note' ? (
            <NoteForm plant={plant} date={date} editing={null} pending={pending} text={text} onText={setText} onDone={logged} />
          ) : kind === 'repot' ? (
            <RepotForm plant={plant} date={date} editing={null} pending={pending} onDone={logged} />
          ) : (
            <Plank foot onClick={save}>
              {KINDS.find((each) => each.kind === kind)!.save}
            </Plank>
          )}
        </>
      )}
    </Sheet>
  )
}

/** `Today`, `Yesterday`, or the date. */
function dayWord(iso: string): string {
  const days = daysSince(iso)
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : formatDate(iso)
}

/** The picture that goes with the entry, framed: the only honest confirmation
 *  that the right one was picked. */
function PhotoRow({
  photo,
  onPick,
  onClear,
}: {
  photo: PreparedPhoto
  onPick: () => void
  onClear: () => void
}) {
  return (
    <div className="flex items-center gap-6 pt-3">
      <span className="framed w-28 shrink-0">
        <img src={photo.previewUrl} alt="The photo you picked" className="aspect-square w-full object-cover" />
      </span>
      <div className="flex flex-col items-start">
        <TextLink onClick={onPick}>Another photo</TextLink>
        <TextLink aria-label="Remove this photo" onClick={onClear}>
          Remove
        </TextLink>
      </div>
    </div>
  )
}

// --- note -------------------------------------------------------------------

function NoteForm({
  plant,
  date,
  editing,
  pending,
  text,
  onText,
  onDone,
}: {
  plant: Plant
  date: string
  editing: NoteEvent | null
  pending: Pending | null
  text: string
  onText: (text: string) => void
  onDone: (milestone: boolean) => void
}) {
  const saving = useRef(false)
  const save = oneAtATime(saving, async () => {
    const trimmed = text.trim()
    if (!trimmed) return

    let milestone = false
    if (editing) {
      await updateEvent(editing.id, { text: trimmed, date })
    } else {
      milestone = await write({
        type: 'note',
        plantCode: plant.code,
        text: trimmed,
        date,
        ...(await pending?.claim()),
      })
    }
    onDone(milestone)
  })

  return (
    <div>
      <LineTextArea
        aria-label="Note"
        value={text}
        autoFocus={!editing}
        onChange={(event) => onText(event.target.value)}
        placeholder="What happened?"
        fieldClassName="mt-4"
      />
      <Plank foot disabled={!text.trim()} onClick={() => void save()}>
        {editing ? 'Save changes' : 'Save note'}
      </Plank>
    </div>
  )
}

// --- repot ------------------------------------------------------------------

function RepotForm({
  plant,
  date,
  editing,
  pending,
  onDone,
}: {
  plant: Plant
  date: string
  editing: RepotEvent | null
  pending: Pending | null
  onDone: (milestone: boolean) => void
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

  const saving = useRef(false)
  const save = oneAtATime(saving, async () => {
    const mediumId = await ensureVocabItem('medium', medium)
    const fields = {
      toSize: parseAmount(toSize),
      mediumId: mediumId ?? plant.mediumId,
      toSystem: system,
      reason: reason.trim(),
      date,
    }
    let milestone = false
    if (editing) {
      await updateEvent(editing.id, fields)
    } else {
      milestone = await write({
        type: 'repot',
        plantCode: plant.code,
        fromSize: plant.potSize,
        fromSystem: plant.system,
        ...fields,
        ...(await pending?.claim()),
      })
      if (intoPon) await startSettling(plant.code, 'pon', date)
    }
    onDone(milestone)
  })

  return (
    <>
    <div className="mt-4 flex flex-col gap-6">
      <p className="text-ink-muted text-pretty">
        This changes the plant too: the system, pot and medium below become its own.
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
          <p className="-mt-1 text-label text-ink-muted text-pretty">
            Water from the top every {PON_EVERY_DAYS} days for {PON_DAYS / 7} weeks, the
            reservoir empty till then.
          </p>
        </div>
      )}
    </div>
      <Plank foot onClick={() => void save()}>
        {editing ? 'Save changes' : 'Save repot'}
      </Plank>
    </>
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
