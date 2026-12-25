/**
 * What fits on a small packet, measured in the letters it is set in.
 *
 * The measuring is done in a box of its own beside the page, never on the
 * packet: that one lifts and turns, and React owns what is in it. The outcome
 * is remembered by its text, so a rack that is put in another order measures
 * nothing twice.
 */

import { useEffect, useState } from 'react'
import { bindWords, cutWords, openingOf } from '~/lib/sentences'
import type { SpeciesParts } from '~/lib/format'

/** How the note is set, from a word or two to a whole story. */
export type NoteSetting = 'cry' | 'line' | 'led' | 'text' | 'long'
export type NoteFit = {
  setting: NoteSetting
  /** The note as it is printed; of a `led` one, what follows the opening. */
  text: string
  opening: string
  /** What you have of the genus: on one line, on two, or left out. */
  own: 'line' | 'two' | 'none'
}
/** The second line of the front label: 16px, 14px, or 14px on two lines. */
export type LabelFit = 'full' | 'small' | 'tight'

/** The most lines each setting may take, and how high a line of it is. */
const SETTINGS = [
  ['cry', 2, 32],
  ['line', 3, 24],
  ['text', 4, 24],
  ['long', 6, 22],
] as const
const LONG = SETTINGS[3]
/** An opening of two lines, and with the rest under it. */
const OPENING_HIGH = 48
const LED_HIGH = 122
/** A note no higher than this leaves room for two lines under it. */
const ROOM_FOR_TWO = 72
/** A line this much of the width, or less, is a scrap. */
const SCRAP = 0.4

const FACES = [
  '500 16px Barlow',
  '600 16px Barlow',
  'italic 500 14px Barlow',
  'italic 600 16px Barlow',
  '600 20px "Playfair Display"',
  '700 28px "Playfair Display"',
  'italic 600 20px "Playfair Display"',
]

let loaded = false

/** Whether the letters are there. Before that a measurement is of others. */
export function useFaces(): boolean {
  const [ready, setReady] = useState(loaded)
  useEffect(() => {
    if (loaded) return
    let gone = false
    void Promise.allSettled(FACES.map((face) => document.fonts.load(face))).then(() => {
      loaded = true
      if (!gone) setReady(true)
    })
    return () => {
      gone = true
    }
  }, [])
  return ready
}

/** Builds `className` around `parts` out of sight, and asks it something. */
function measure<T>(className: string, parts: readonly (string | HTMLElement)[], ask: (element: HTMLElement) => T): T {
  const box = document.createElement('div')
  box.className = 'packet-measure'
  box.setAttribute('aria-hidden', 'true')
  const element = document.createElement('span')
  element.className = className
  element.append(...parts)
  box.append(element)
  document.body.append(box)
  try {
    return ask(element)
  } finally {
    box.remove()
  }
}

const part = (tag: 'i' | 'span', text: string) => {
  const element = document.createElement(tag)
  element.textContent = text
  return element
}

const withinWidth = (element: HTMLElement) => element.scrollWidth <= element.clientWidth

const once = <T>(work: (key: string) => T) => {
  const known = new Map<string, T>()
  return (key: string): T => {
    if (!known.has(key)) known.set(key, work(key))
    return known.get(key)!
  }
}

const noteFit = once((key): NoteFit => {
  const [text, have, genus] = JSON.parse(key) as [string, string, string]
  const words = text.split(' ')

  const ownUnder = (high: number): NoteFit['own'] => {
    if (!genus) return 'none'
    const line = measure('back-own back-own-line', [part('span', have), ' ', part('i', genus)], withinWidth)
    return line ? 'line' : high <= ROOM_FOR_TWO ? 'two' : 'none'
  }

  for (const [setting, lines, line] of SETTINGS) {
    if (setting === 'text') {
      const split = openingOf(text)
      const high =
        split &&
        measure('back-note back-note-led', [part('span', split[0]), part('span', split[1])], (note) => {
          const [opening, rest] = [...note.children] as HTMLElement[]
          return opening!.offsetHeight <= OPENING_HIGH && note.offsetHeight <= LED_HIGH && withinWidth(opening!) && withinWidth(rest!)
            ? note.offsetHeight
            : 0
        })
      if (split && high) return { setting: 'led', opening: split[0], text: split[1], own: ownUnder(high) }
    }

    const className = `back-note back-note-${setting}`
    // A word broken in two only happens at the smallest, when nothing else will.
    const whole = words.every((word) => measure(className, [word], (note) => withinWidth(note) && note.offsetHeight <= line))
    if (!whole && setting !== 'long') continue
    const high = measure(className, [text], (note) => note.offsetHeight)
    if (high > lines * line) continue

    // Lines that end at a better word, if that takes no more of them and
    // leaves no scrap of one.
    const bound = bindWords(text)
    const better =
      bound !== text &&
      measure(className, [bound], (note) => {
        const range = document.createRange()
        range.selectNodeContents(note)
        const scrap = [...range.getClientRects()].some((each) => each.width < note.clientWidth * SCRAP)
        return !scrap && note.offsetHeight <= high && withinWidth(note)
      })
    // A long note has the whole paper: the front names the genus already.
    return { setting, opening: '', text: better ? bound : text, own: setting === 'long' ? 'none' : ownUnder(high) }
  }

  const [setting, lines, line] = LONG
  const fits = (cut: string) => measure(`back-note back-note-${setting}`, [cut], (note) => note.offsetHeight <= lines * line)
  return { setting, opening: '', text: cutWords(text, fits), own: 'none' }
})

/** How a note is set, with `have` and the genus under it if there is room. */
export const fitNote = (text: string, have: string, genus: string) => noteFit(JSON.stringify([text, have, genus]))

/** Whether a genus is too long for a line of Playfair. */
export const longGenus = once((genus) => !measure('back-genus', [genus], withinWidth))

const labelFit = once((key): LabelFit => {
  const { latin, rest } = JSON.parse(key) as SpeciesParts
  const fits = (className: string) =>
    measure(className, [part('i', latin), latin && rest ? ' ' : '', part('span', rest)], withinWidth)
  return fits('label-line') ? 'full' : fits('label-line label-line-small') ? 'small' : 'tight'
})

export const fitLabel = ({ latin, rest }: SpeciesParts) => labelFit(JSON.stringify({ latin, rest }))
