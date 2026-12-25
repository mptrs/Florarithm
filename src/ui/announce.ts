/**
 * Saying so when something just written down was a milestone.
 *
 * The milestones are read before and after the write, and one that was not
 * there before is news. Around the write itself and not by watching the store,
 * so that a sync or a restored backup, which can bring a hundred at once, does
 * not congratulate anybody.
 */

import { collectionMilestones } from '~/data/milestones'
import { getState } from '~/data/store'
import { routes } from '~/lib/router'
import { showToast } from './toast'

const keys = () => new Set(collectionMilestones(getState()).map((win) => win.key))

/** Does the work, then says the milestone it brought, if any. One at most:
 *  the rest is on the page the toast leads to. `onNews` is for a caller that
 *  would otherwise say something plainer itself. */
export async function announce<T>(work: () => Promise<T>, onNews?: () => void): Promise<T> {
  const before = keys()
  const done = await work()
  const news = collectionMilestones(getState()).find((win) => win.news !== null && !before.has(win.key))
  if (news?.news) {
    showToast(news.news, 'done', undefined, { label: 'See it', href: routes.milestones() })
    onNews?.()
  }
  return done
}
