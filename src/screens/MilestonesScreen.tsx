/**
 * The collection's milestones, one level under Collection.
 *
 * A page of its own rather than a card at the foot of the grid, because a
 * collection of three hundred plants would bury anything placed after it. The
 * way in is the counts in Collection's header, which are always at the top.
 *
 * The chronicle first — the latest of each kind of moment, oldest first, in
 * the same card as a plant's — then each year the log has something in, looked
 * back on. A desktop sets the two side by side as the plant page sets its
 * columns; a phone stacks them.
 */

import { collectionCounts, collectionMilestones, yearsInReview } from '~/data/selectors'
import { useStore } from '~/data/store'
import { plural } from '~/lib/format'
import { routes } from '~/lib/router'
import { MilestoneList } from '~/ui/MilestoneList'
import { EmptyState, Page, PartTitle, ScreenTitle } from '~/ui/primitives'
import { BackSign, Fact } from '~/ui/shelf'

export function MilestonesScreen() {
  const state = useStore()
  const counts = collectionCounts(state)
  const dated = collectionMilestones(state)
  const years = yearsInReview(state)
  const thisYear = new Date().getFullYear()

  return (
    <Page className="flex flex-col gap-6">
      <div>
        <BackSign className="mb-4" to={{ name: 'Collection', href: routes.collection() }} />
        <ScreenTitle>Milestones</ScreenTitle>
        <p className="mt-1 text-ink-muted">
          {`${plural(counts.plants, 'plant')}, ${counts.grown} grown here, ${plural(counts.genera, 'genus', 'genera')}`}
        </p>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <section className="min-w-0 lg:flex-1">
          <PartTitle className="sr-only">So far</PartTitle>
          {dated.length > 0 ? (
            <MilestoneList items={dated} className="mt-2" />
          ) : (
            <div className="mt-2">
              <EmptyState
                title="Nothing marked yet"
                description="Milestones appear here as the log grows, each one read straight out of it."
              />
            </div>
          )}
        </section>

        {years.length > 0 ? (
          <div className="flex flex-col gap-8 lg:w-[21rem] lg:shrink-0">
            {years.map((year) => (
              <section key={year.year}>
                <div className="flex items-baseline justify-between gap-3">
                  <PartTitle>{String(year.year)}</PartTitle>
                  {year.year === thisYear ? (
                    <span className="text-[0.9375rem] text-ink-faint">the year so far</span>
                  ) : null}
                </div>
                <div className="mt-1">
                  <Fact name="New leaves">{year.leaves}</Fact>
                  <Fact name="Blooms">{year.blooms}</Fact>
                  <Fact name="Plants added">
                    {year.grown > 0 ? `${year.added}, ${year.grown} grown here` : year.added}
                  </Fact>
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </div>
    </Page>
  )
}
