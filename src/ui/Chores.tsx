/**
 * Everything Today asks of you besides the water: the cachepots, settling in,
 * and the sachets once they need ordering.
 *
 * Water is what Today is opened for, so these are lines under it and not
 * shelves beside it. Each opens its own sheet. A line is only there on a day
 * with work in it, and once the work is done it says so and stays until the
 * day ends, in case a tick was a mis-tap.
 */

import { useState } from 'react'
import { potsToEmpty } from '~/data/selectors'
import { sachetDaysLeft } from '~/data/sachets'
import { doneToday, settlingToday } from '~/data/settling'
import { useStore } from '~/data/store'
import { nextDay } from '~/data/watering'
import { plural } from '~/lib/format'
import { CachepotSheet } from './EmptyPots'
import { PartTitle } from './primitives'
import { sachetsDue, SachetSheet } from './Sachets'
import { SettlingSheet, tickable } from './Settling'
import { Fact } from './shelf'

type Job = 'cachepots' | 'settling' | 'sachets'

export function OtherJobs() {
  const state = useStore()
  const [open, setOpen] = useState<Job | null>(null)
  const close = () => setOpen(null)

  const pots = potsToEmpty(state)
  const full = pots.filter((pot) => pot.emptied === null).length
  const settling = settlingToday(state)
  const waiting = settling.filter((item) => !tickable(item) || !doneToday(item)).length
  const { sachets } = state
  const due = sachetsDue(sachets)

  if (pots.length === 0 && settling.length === 0 && !due && !open) return null

  return (
    <section>
      <PartTitle className="mb-1 text-[1.25rem]">Other jobs</PartTitle>
      {pots.length > 0 ? (
        <Fact name="Empty cachepots" chevron onPress={() => setOpen('cachepots')}>
          {full > 0 ? plural(full, 'plant') : 'done'}
        </Fact>
      ) : null}
      {settling.length > 0 ? (
        <Fact name="Settling in" chevron onPress={() => setOpen('settling')}>
          {waiting > 0 ? plural(waiting, 'plant') : 'done'}
        </Fact>
      ) : null}
      {sachets && due ? (
        <Fact
          name={due === 'spent' ? 'Hang new sachets' : 'Order sachets'}
          chevron
          onPress={() => setOpen('sachets')}
        >
          {due === 'spent'
            ? 'these are spent'
            : `they last until ${nextDay(Math.max(0, sachetDaysLeft(sachets)))}`}
        </Fact>
      ) : null}

      {open === 'cachepots' ? <CachepotSheet onClose={close} /> : null}
      {open === 'settling' ? <SettlingSheet onClose={close} /> : null}
      <SachetSheet mode="hang" open={open === 'sachets'} sachets={sachets} onClose={close} />
    </section>
  )
}
