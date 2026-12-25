/**
 * The collection's milestones, one level under Collection.
 *
 * A flower show: every milestone is the plant that reached it, on the shelf
 * with its rosette. The newest has a wall of its own, the others stand by the
 * year they were won in, and none of them ever makes way for a later one.
 * Under the newest the records, which do change hands, and the birthdays that
 * are coming. No goals: a plant to go until the hundredth would make buying
 * one an assignment.
 *
 * A page of its own rather than a card at the foot of the shelves, because a
 * collection of three hundred plants would bury anything placed after it. The
 * way in is the counts in Collection's header, which are always at the top.
 */

import { NEUTRAL_WALL, PAINTS, wallFor, wallOf } from '~/art/paint'
import { PlantArt } from '~/art/PlantArt'
import { Rosette } from '~/art/Rosette'
import { collectionMilestones, comingUp, recordsOf, type Win, type Year, yearsInReview } from '~/data/milestones'
import { findPlant, isArchived } from '~/data/selectors'
import { useStore } from '~/data/store'
import type { Plant } from '~/data/types'
import { formatDayLongMonth, formatLongDate, yearOf } from '~/lib/date'
import { plural } from '~/lib/format'
import { routes } from '~/lib/router'
import { EmptyState, Page, PartTitle, ScreenTitle } from '~/ui/primitives'
import { BackSign, Fact, NamePlate, Shelves, Stand } from '~/ui/shelf'

const BACK = { name: 'Collection', href: routes.collection() }

export function MilestonesScreen() {
  const state = useStore()
  const [newest, ...others] = collectionMilestones(state)
  const years = yearsInReview(state)

  if (!newest) {
    return (
      <Page className="flex flex-col gap-6">
        <div>
          <BackSign className="mb-4" to={BACK} />
          <ScreenTitle>Milestones</ScreenTitle>
        </div>
        <EmptyState
          title="No rosettes yet"
          description="The first plant wins the first one. The rest are read out of your log as it grows."
        />
      </Page>
    )
  }

  return (
    <div className="show">
      <div className="show-first">
        <Newest win={newest} />
      </div>
      <div className="show-facts">
        <div>
          <h2 className="font-display text-sheet">{newest.title}</h2>
          <p className="mt-1 text-ink-muted">
            {[formatLongDate(newest.date), newest.detail].filter(Boolean).join(', ')}
          </p>
        </div>
        <Records />
        <Coming />
      </div>
      <div className="show-years">
        {years.map((year, index) => (
          <YearWall
            key={year.year}
            year={year}
            wins={others.filter((win) => yearOf(win.date) === year.year)}
            // The newest year on the plain wall, and every year before it in a
            // paint that stays its own.
            wall={index === 0 ? NEUTRAL_WALL : wallOf(PAINTS[year.year % PAINTS.length]!)}
          />
        ))}
      </div>
    </div>
  )
}

function Newest({ win }: { win: Win }) {
  const state = useStore()
  const plant = findPlant(state, win.code)
  if (!plant) return null
  return (
    <div className="show-wall" style={{ background: wallFor(state, plant.locationId) }}>
      <div className="px-4 pt-4 md:px-8 md:pt-8">
        <BackSign className="mb-4" to={BACK} />
        <ScreenTitle>Milestones</ScreenTitle>
      </div>
      <a
        href={routes.plant(plant.code)}
        className="grasp block pt-6 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-leaf"
      >
        <span className="show-stage">
          <span className="won won-large">
            <PlantArt plant={plant} width={220} shade={isArchived(plant)} className="takes" />
            <Rosette ribbon={win.ribbon} figure={win.figure} width={130} />
          </span>
        </span>
        <span className="wood show-wood">
          <NamePlate large>{plant.name}</NamePlate>
        </span>
      </a>
    </div>
  )
}

/** One year: what it added up to, and who won something in it. */
function YearWall({ year, wins, wall }: { year: Year; wins: readonly Win[]; wall: string }) {
  return (
    <section style={{ background: wall }}>
      <div className="px-4 pt-6 pb-2 md:px-8 md:pt-8">
        <h2 className="font-display text-sheet">{year.year}</h2>
        <p className="text-pretty">{yearLine(year)}</p>
      </div>
      {wins.length > 0 ? (
        <Shelves cell={168} rise={176} className="show-shelves">
          {wins.map((win) => (
            <Winner key={win.key} win={win} />
          ))}
        </Shelves>
      ) : (
        <div className="pb-4" />
      )}
    </section>
  )
}

/** `84 plants added, 13 of them grown here. 23 new leaves and 3 blooms.` */
function yearLine({ added, grown, leaves, blooms }: Year): string {
  const came =
    added === 0
      ? null
      : `${plural(added, 'plant')} added${grown === 0 ? '' : grown === added ? ', grown here' : `, ${grown} of them grown here`}.`
  const grew = [
    leaves > 0 ? plural(leaves, 'new leaf', 'new leaves') : null,
    blooms > 0 ? plural(blooms, 'bloom') : null,
  ].filter(Boolean)
  return [came, grew.length > 0 ? `${grew.join(' and ')}.` : null].filter(Boolean).join(' ')
}

function Winner({ win }: { win: Win }) {
  const state = useStore()
  const plant = findPlant(state, win.code)
  if (!plant) return null
  const gone = isArchived(plant)
  return (
    <Stand>
      <a
        href={routes.plant(plant.code)}
        className="grasp block rounded-sm pb-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-leaf"
      >
        <span className="stage">
          <span className="won">
            <PlantArt plant={plant} width={116} shade={gone} className="takes" />
            <Rosette ribbon={win.ribbon} figure={win.figure} width={66} />
          </span>
        </span>
        <span className="plate-row">
          <NamePlate>{plant.name}</NamePlate>
        </span>
        <span className="mt-2 block leading-5 font-semibold text-balance">{win.title}</span>
        <span className="block text-label text-balance text-ink-muted">
          {dayOf(win.date)}
          {win.detail ? <span className="block">{win.detail}</span> : null}
          {gone ? <GoneWord plant={plant} /> : null}
        </span>
      </a>
    </Stand>
  )
}

/** The year stands over the shelf already. */
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const dayOf = (iso: string) => day.format(new Date(iso))

/** A shadow says a plant is gone; this says which way it went. */
function GoneWord({ plant }: { plant: Plant }) {
  return <span className="block">{plant.status === 'died' ? 'Died since' : 'Given away since'}</span>
}

function Records() {
  const state = useStore()
  const records = recordsOf(state)
  if (records.length === 0) return null
  return (
    <section>
      <PartTitle>Records</PartTitle>
      <div className="mt-1">
        {records.map((record) => (
          <Fact
            key={record.name}
            name={record.name}
            href={record.code ? routes.plant(record.code) : undefined}
            label={record.code ? `${record.name}: ${record.value}` : undefined}
          >
            {record.genus ? <i>{record.genus}</i> : null}
            {record.value}
          </Fact>
        ))}
      </div>
    </section>
  )
}

function Coming() {
  const state = useStore()
  const days = comingUp(state)
  if (days.length === 0) return null
  return (
    <section>
      <PartTitle>Coming up</PartTitle>
      <div className="mt-1">
        {days.map(({ date, plants, title }) => (
          <Fact key={`${date}${title}`} name={formatDayLongMonth(date)}>
            {`${together(plants)}, ${title}`}
          </Fact>
        ))}
      </div>
    </section>
  )
}

/** `Rio and Samba`, `Baltic, Baltic II and 2 others`. */
function together(plants: readonly Plant[]): string {
  const names = plants.map((plant) => plant.name)
  if (names.length === 1) return names[0]!
  if (names.length === 2) return names.join(' and ')
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`
}

