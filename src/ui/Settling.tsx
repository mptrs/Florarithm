/**
 * Settling in, on screen: a part of the plant's own page for each of the few
 * weeks of different care it is in, and a job on Today for whatever of it asks
 * for something today. What each kind is and how long it runs is in
 * `settling.ts`; this is only how it reads.
 *
 * What you press is the thing you do: the lid off its box, or the can.
 */

import {
  HARDEN_WEEKS,
  LONGER_DAYS,
  PON_EVERY_DAYS,
  doneToday,
  settlingOf,
  settlingToday,
  type Hardening,
  type IntoPon,
  type Quarantine,
  type Settling,
} from '~/data/settling'
import {
  airPlants,
  logEvent,
  removeEvent,
  settleLonger,
  skipHardening,
  startSettling,
  stopPon,
  useStore,
} from '~/data/store'
import { addDays, formatDayMonth } from '~/lib/date'
import { cn } from '~/lib/cn'
import { plural } from '~/lib/format'
import { navigate, routes } from '~/lib/router'
import { PlantArt } from '~/art/PlantArt'
import { JobRow } from './EmptyPots'
import { PartTitle } from './primitives'
import { Sheet } from './Sheet'
import { Fact, Plank, SpeciesText, TextLink, Thing } from './shelf'
import { announce } from './announce'
import { showToast } from './toast'

// --- the plant page ---------------------------------------------------------

/** One part per kind the plant is in, leading its page while it lasts. */
export function SettlingCards({ code }: { code: string }) {
  const state = useStore()
  const items = settlingOf(state, code)
  if (items.length === 0) return null

  return (
    <div className="flex flex-col gap-6">
      {items.map((item) =>
        item.kind === 'harden' ? (
          <HardeningCard key={item.kind} item={item} />
        ) : item.kind === 'pon' ? (
          <PonCard key={item.kind} item={item} />
        ) : (
          <QuarantineCard key={item.kind} item={item} />
        ),
      )}
    </div>
  )
}

/** A heading, and on its line how far along it is. */
function Head({ title, item }: { title: string; item?: { day: number; length: number } }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <PartTitle>{title}</PartTitle>
      {item ? (
        <span className="shrink-0 text-label text-ink-muted">
          {`day ${Math.min(item.day + 1, item.length)} of ${item.length}`}
        </span>
      ) : null}
    </div>
  )
}

/** What today asks, with the thing that does it. */
function Task({
  thing,
  done,
  title,
  note,
  label,
  onPress,
}: {
  thing: 'can' | 'lid'
  done: boolean
  title: string
  note: string
  label: string
  onPress: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={label}
      onClick={onPress}
      className="grasp mt-2 flex min-h-16 w-full items-center gap-4 rounded-md bg-wall px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-leaf"
    >
      <span className={cn('takes flex w-12 shrink-0 justify-center', done && 'shade')}>
        <Thing name={thing} width={46} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-label text-ink-muted">{note}</span>
      </span>
      {done ? (
        <span className="shrink-0 underline decoration-line-strong decoration-[1.5px] underline-offset-[5px]">
          Undo
        </span>
      ) : null}
    </button>
  )
}

function HardeningCard({ item }: { item: Hardening }) {
  const code = item.plant.code

  if (item.phase === 'waiting') {
    return (
      <section>
        <Head title="Hardening off" />
        <p className="mt-1 text-ink-muted text-pretty">
          Not started. Begin at its first leaf or good roots.
        </p>
        <div className="flex flex-wrap gap-x-6">
          <TextLink strong onClick={() => void startSettling(code, 'harden')}>
            Start today
          </TextLink>
          <TextLink onClick={() => void skip(code)}>Already used to the air</TextLink>
        </div>
      </section>
    )
  }

  const week = HARDEN_WEEKS[item.week]!
  const canTick = item.week < 3 || item.day === 21 || item.airedToday !== null
  const done = item.airedToday !== null
  const next = HARDEN_WEEKS[item.week + 1]

  return (
    <section>
      <Head title="Hardening off" item={item} />
      {canTick ? (
        <Task
          thing="lid"
          done={done}
          title={week.today}
          note={done ? 'Done today' : `Week ${item.week + 1} of ${HARDEN_WEEKS.length}`}
          label={`${item.plant.name}: lid was off`}
          onPress={() => void (item.airedToday ? removeEvent(item.airedToday.id) : airPlants([code]))}
        />
      ) : (
        <p className="mt-1">{week.today}</p>
      )}
      <div className="mt-2">
        <Fact name="Started">{formatDayMonth(item.start.date)}</Fact>
        {next ? <Fact name="Next week">{next.today}</Fact> : null}
      </div>
    </section>
  )
}

function PonCard({ item }: { item: IntoPon }) {
  const done = item.wateredToday !== null
  const when =
    item.nextIn === 0 ? 'today' : item.nextIn === 1 ? 'tomorrow' : `in ${plural(item.nextIn, 'day')}`

  return (
    <section>
      <Head title="Into pon" item={item} />
      <Task
        thing="can"
        done={done}
        title="Water from the top"
        note={done ? 'Done today' : `Next ${when}, not the reservoir`}
        label={`${item.plant.name}: watered from the top`}
        onPress={() => void tick(item)}
      />
      <div className="mt-2">
        <Fact name="Every">{plural(PON_EVERY_DAYS, 'day')}</Fact>
        <Fact name={item.waterings.length > 0 ? 'Watered on' : 'Started'}>
          {item.waterings.length > 0
            ? item.waterings.map((event) => formatDayMonth(event.date)).join(', ')
            : formatDayMonth(item.start.date)}
        </Fact>
      </div>
      <div className="flex items-center justify-between gap-6">
        <span>
          Until{' '}
          <b className="font-semibold">
            {formatDayMonth(addDays(new Date(item.start.date), item.length).toISOString())}
          </b>
        </span>
        <Longer item={item} kind="pon" />
      </div>
      <TextLink className="text-ink-muted" onClick={() => void stop(item)}>
        Stop early
      </TextLink>
    </section>
  )
}

function QuarantineCard({ item }: { item: Quarantine }) {
  const left = item.length - item.day
  return (
    <section>
      <Head title="Quarantine" item={item} />
      <div className="mt-1">
        <Fact name={`In ${item.place.name} since`}>{formatDayMonth(item.since)}</Fact>
        <Fact name="Then" strong={left <= 0}>
          {left > 0 ? `${plural(left, 'day')} to go` : 'it can come down'}
        </Fact>
      </div>
      <Longer item={item} kind="quarantine" />
    </section>
  )
}

/**
 * Offered until it is pressed, and then not again while those two weeks run:
 * a second press on top of the first is more likely a mis-tap than a plan.
 * What stands in its place says it was done.
 */
function Longer({ item, kind }: { item: IntoPon | Quarantine; kind: 'pon' | 'quarantine' }) {
  if (item.extended) {
    return (
      <span className="flex min-h-touch items-center text-ink-muted">Two weeks longer</span>
    )
  }
  return <TextLink onClick={() => void longer(item, kind)}>2 weeks longer</TextLink>
}

/** The weeks of pon end now: the card goes, so the toast says why. */
async function stop(item: IntoPon): Promise<void> {
  const { id } = await stopPon(item.plant.code)
  showToast('Into pon stopped', 'done', () => void removeEvent(id))
}

/** Here too the card goes, and it would not be offered again. */
async function skip(code: string): Promise<void> {
  const { id } = await skipHardening(code)
  showToast('No hardening off', 'done', () => void removeEvent(id))
}

/** Two weeks more, said back with the new last day: the card only changes a
 *  number, which is easy to miss under a thumb. */
async function longer(item: IntoPon | Quarantine, kind: 'pon' | 'quarantine'): Promise<void> {
  const { id } = await settleLonger(item.plant.code, kind)
  const left = item.length + LONGER_DAYS - item.day
  showToast(`Two weeks longer, until ${formatDayMonth(addDays(new Date(), left).toISOString())}`, 'done', () =>
    void removeEvent(id),
  )
}

// --- Today ------------------------------------------------------------------

/** The rows on Today that a single press ticks off, for All done. */
export function tickable(item: Settling): boolean {
  return (item.kind === 'harden' && item.phase === 'running') || item.kind === 'pon'
}

function tick(item: Settling): Promise<unknown> {
  if (item.kind === 'harden' && item.phase === 'running') {
    return item.airedToday ? removeEvent(item.airedToday.id) : airPlants([item.plant.code])
  }
  if (item.kind === 'pon') {
    return item.wateredToday
      ? removeEvent(item.wateredToday.id)
      : announce(() => logEvent({ type: 'water', plantCode: item.plant.code, fertilized: true }))
  }
  return Promise.resolve()
}

/** What each kind is called over its rows, in the order they are shown. */
const KIND_LABELS: readonly (readonly [Settling['kind'], string])[] = [
  ['harden', 'Hardening off'],
  ['pon', 'Into pon'],
  ['quarantine', 'Quarantine'],
]

/** Whatever of settling in asks for something today, cut by kind. */
export function SettlingSheet({ onClose }: { onClose: () => void }) {
  const state = useStore()
  const items = settlingToday(state)
  const waiting = items.filter((item) => tickable(item) && !doneToday(item))

  return (
    <Sheet open onClose={onClose} title="Settling in">
      {items.length === 0 ? <p className="text-ink-muted">Nothing more today.</p> : null}
      {KIND_LABELS.map(([kind, name]) => {
        const members = items.filter((item) => item.kind === kind)
        if (members.length === 0) return null
        return (
          <section key={kind} className="mt-6 first:mt-0">
            <h3 className="font-display text-room">{name}</h3>
            {members.map((item) => (
              <SettlingRow key={item.plant.code} item={item} />
            ))}
          </section>
        )
      })}
      {waiting.length > 1 ? (
        <Plank foot onClick={() => void Promise.all(waiting.map((item) => tick(item)))}>
          {`All ${waiting.length} done`}
        </Plank>
      ) : null}
    </Sheet>
  )
}

/** What today asks, and where in its weeks it is. */
function rowText(item: Settling): string {
  if (item.kind === 'harden') {
    if (item.phase === 'waiting') return `Ready to start? ${plural(Math.floor(item.daysIn / 7), 'week')} in`
    const week = HARDEN_WEEKS[item.week]!
    return `${week.today}, week ${item.week + 1}/${HARDEN_WEEKS.length}`
  }
  if (item.kind === 'pon') {
    return `Water from the top, week ${Math.floor(item.day / 7) + 1}/${Math.ceil(item.length / 7)}`
  }
  return `${plural(Math.round(item.length / 7), 'week')} in ${item.place.name}, can move on`
}

function SettlingRow({ item }: { item: Settling }) {
  const { plant } = item

  if (tickable(item)) {
    return (
      <JobRow
        plant={plant}
        word={rowText(item)}
        done={doneToday(item)}
        thing={item.kind === 'pon' ? 'can' : 'lid'}
        label={item.kind === 'pon' ? `${plant.name}: watered from the top` : `${plant.name}: lid was off`}
        onPress={() => void tick(item)}
      />
    )
  }

  // The two that are not ticks: a beginning, and a move to another room.
  const start = item.kind === 'harden'
  return (
    <div className="flex items-center gap-3 border-b border-line py-2">
      <a href={routes.plant(plant.code)} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-16 w-14 shrink-0 items-end justify-center">
          <PlantArt plant={plant} width={50} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{plant.name}</span>
          <SpeciesText plant={plant} className="truncate" />
          <span className="block text-label text-ink-muted">{rowText(item)}</span>
        </span>
      </a>
      <TextLink
        aria-label={
          item.kind === 'quarantine'
            ? `${plant.name}: move out of ${item.place.name}`
            : `${plant.name}: start hardening off`
        }
        onClick={() =>
          start
            ? void startSettling(plant.code, 'harden')
            : navigate(routes.edit(plant.code, 'lives'))
        }
      >
        {start ? 'Start' : 'Move'}
      </TextLink>
    </div>
  )
}
