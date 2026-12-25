/**
 * The cachepots to empty — every plant on soil, the day after it had water.
 *
 * A round of the house with the pots tipped over the sink one after another,
 * and walking back to each sticker to say so would turn a two-minute chore
 * into a second round. The watering it follows is ticked off the same way, on
 * the ledger below: one round, one list.
 *
 * Whether a pot is on the list is read out of the log by `potsToEmpty`, so
 * there is nothing to clear: an emptied pot is simply no longer owed. A tick
 * stays on its row for the rest of the day, so pressing it again takes the
 * entry back out — the same correction-where-you-see-it rule as the history,
 * without a history row to do it from.
 *
 * What you press is the thing you do: the pot, tipping. Done, it goes into
 * shadow like a plant that has had its water.
 */

import { emptyPots, removeEvent, useStore, type State } from '~/data/store'
import {
  groupByPlace,
  potsToEmpty,
  UNEMPTIED_AFTER_DAYS,
  type PotToEmpty,
} from '~/data/selectors'
import type { Plant } from '~/data/types'
import { daysSince } from '~/lib/date'
import { cn } from '~/lib/cn'
import { formatSpecies, plural } from '~/lib/format'
import { PlantArt } from '~/art/PlantArt'
import { Sheet } from './Sheet'
import { Plank, SpeciesText, Thing } from './shelf'

/**
 * The pots cut into rooms by the ledger's own `groupByPlace` — because emptying
 * is a round of the house, and a round goes room by room. Grouping keeps the
 * order it is given, so a room stays longest-waiting first.
 */
function potsByPlace(state: State, pots: readonly PotToEmpty[]): [string, PotToEmpty[]][] {
  const byCode = new Map(pots.map((pot) => [pot.plant.code, pot]))
  return groupByPlace(
    state,
    pots.map((pot) => pot.plant),
  ).map(([place, plants]) => [place, plants.map((plant) => byCode.get(plant.code)!)])
}

/** The pots to empty, room by room, and every one still full in one press at
 *  the foot — only with more than one, or it is the same press as the row's. */
export function CachepotSheet({ onClose }: { onClose: () => void }) {
  const state = useStore()
  const pots = potsToEmpty(state)
  const full = pots.filter((pot) => pot.emptied === null)

  return (
    <Sheet open onClose={onClose} title="Empty the cachepots">
      {pots.length === 0 ? <p className="text-ink-muted">Nothing left standing in water.</p> : null}
      {potsByPlace(state, pots).map(([place, members]) => (
        <section key={place} className="mt-6 first:mt-0">
          <h3 className="font-display text-[1.1875rem] leading-7 font-semibold">{place}</h3>
          {members.map((pot) => (
            <PotRow key={pot.plant.code} pot={pot} />
          ))}
        </section>
      ))}
      {full.length > 1 ? (
        <Plank foot onClick={() => void emptyPots(full.map((pot) => pot.plant.code))}>
          {`Empty all ${full.length}`}
        </Plank>
      ) : null}
    </Sheet>
  )
}

function PotRow({ pot }: { pot: PotToEmpty }) {
  const days = daysSince(pot.wateredAt)
  const emptied = pot.emptied !== null
  const forgotten = !emptied && days >= UNEMPTIED_AFTER_DAYS

  return (
    <JobRow
      plant={pot.plant}
      word={emptied ? 'Emptied' : `Watered ${days === 1 ? 'yesterday' : `${plural(days, 'day')} ago`}`}
      strong={forgotten}
      done={emptied}
      thing="tip"
      label={`${pot.plant.name}: cachepot emptied`}
      onPress={() => void (pot.emptied ? removeEvent(pot.emptied.id) : emptyPots([pot.plant.code]))}
    />
  )
}

/**
 * One plant with one job: who it is, where the job stands, and the thing that
 * does it. The whole row presses, because on a round there is nothing else to
 * do with it.
 */
export function JobRow({
  plant,
  word,
  strong = false,
  done,
  thing,
  label,
  onPress,
}: {
  plant: Plant
  word: string
  strong?: boolean
  done: boolean
  thing: 'tip' | 'lid' | 'can'
  label: string
  onPress: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={label}
      title={done ? 'Press to take it back' : undefined}
      onClick={onPress}
      className="grasp flex w-full items-center gap-3 border-b border-line py-2 text-left focus-visible:outline-2 focus-visible:outline-leaf"
    >
      <span className="flex h-16 w-14 shrink-0 items-end justify-center">
        <PlantArt plant={plant} width={50} shade={done} />
      </span>
      <span className={cn('min-w-0 flex-1', done && 'text-ink-faint')}>
        <span className="block truncate font-semibold">{plant.name}</span>
        <SpeciesText className="truncate">{formatSpecies(plant)}</SpeciesText>
        <span className={cn('block text-label', strong ? 'font-semibold' : 'text-ink-muted')}>{word}</span>
      </span>
      {done ? (
        <span className="shrink-0 underline decoration-line-strong decoration-[1.5px] underline-offset-[5px]">
          Undo
        </span>
      ) : (
        <span className="takes flex w-12 shrink-0 justify-center">
          <Thing name={thing} width={44} />
        </span>
      )}
    </button>
  )
}
