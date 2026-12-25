/** Where the sentences of a note begin and end, for setting it in type. */

/** Shortened words, which end in a full stop without ending anything. */
const SHORTENED = /^\(?(approx|var|subsp|ssp|syn|etc|incl|excl|max|min|bijv|evt|resp)\.$/i

/** A stop that belongs to the name after it: `St. Pancras`, `Dr. Jansen`. */
const TITLE = /^(St|Mt|Dr|Mr|Mrs|Ms)\.$/

/** A word nobody would stop reading at: "by the…" looks like a mistake. */
const LOOSE =
  /^(a|an|the|and|or|but|so|of|by|to|in|on|at|for|with|if|it|its|is|as|that|de|het|een|en|van|op|bij|met|voor|dat|die|als|te)$/i

/** Whether `word` ends a sentence that `next` goes on from. In doubt it does
 *  not: a sentence too few is not noticed, half of one set as a heading is. */
export function endsSentence(word: string, next: string | undefined): boolean {
  if (!next) return false
  if (/[!?]$/.test(word)) return true
  return /\p{L}{3,}\.$/u.test(word) && !SHORTENED.test(word) && !TITLE.test(word) && /^\p{Lu}/u.test(next)
}

/** The first sentence and the rest, or null when there is only one. */
export function openingOf(text: string): [string, string] | null {
  const words = text.split(' ')
  const end = words.findIndex((word, at) => endsSentence(word, words[at + 1]))
  return end < 0 ? null : [words.slice(0, end + 1).join(' '), words.slice(end + 1).join(' ')]
}

/** The same text with a no-break space where a line had better not end: after
 *  the first word of a sentence, and inside `St. Pancras`. */
export function bindWords(text: string): string {
  const words = text.split(' ')
  return words
    .map((word, at) => {
      if (at === words.length - 1) return word
      const begins = at > 0 && endsSentence(words[at - 1]!, word)
      return word + (begins || TITLE.test(word) ? '\u00a0' : ' ')
    })
    .join('')
}

/** As much of the text as `fits`, stopped at a word one can stop at. */
export function cutWords(text: string, fits: (text: string) => boolean): string {
  const words = text.split(' ')
  while (words.length > 1 && !fits(`${words.join(' ')}…`)) words.pop()
  while (words.length > 1 && LOOSE.test(words.at(-1)!.replace(/[^\p{L}]+$/u, ''))) words.pop()
  // One or two words into a new sentence: stop at the end of the one before.
  const ended = words.reduce((last, word, at) => (endsSentence(word, words[at + 1]) ? at : last), -1)
  if (ended >= 0 && words.length - ended <= 3) words.length = ended + 1
  return `${words.join(' ').replace(/[\s.,;:!?-]+$/, '')}…`
}
