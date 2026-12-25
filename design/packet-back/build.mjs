/**
 * A sketch: what is on the back of a small seed packet.
 *
 *   node design/packet-back/build.mjs
 *
 * Writes `index.html` beside it, with the app's own drawings, tokens and
 * packet styles. The app itself does not use any of this.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const read = (path) => readFileSync(root + path, 'utf8')
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { draw } = await vite.ssrLoadModule('/src/art/draw.ts')
const { kindOf, patternsOf } = await vite.ssrLoadModule('/src/art/kinds.ts')
await vite.close()

const styles = read('src/styles.css')
const theme = styles.slice(styles.indexOf('@theme static {'), styles.indexOf('@layer base'))
const tokens = [...theme.matchAll(/^\s*(--[a-z-]+):\s*([^;]+);/gm)].map(([, n, v]) => `${n}:${v};`).join('')
const scene = read('src/scene.css')
const cut = (from, to) => {
  const a = scene.indexOf(from)
  const b = scene.indexOf(to, a)
  if (a < 0 || b < 0) throw new Error(`scene.css changed: ${from}`)
  return scene.slice(a, b)
}
const app = cut('  .plate {', '  .plate-lg {') + cut('  .packet {', '  .bar-long::after')
const face = (family, style, weight, file) =>
  `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(`${root}src/assets/fonts/${file}.woff2`).toString('base64')}) format('woff2')}`

const WISHES = [
  { genus: 'Anthurium', species: 'warocqueanum', paint: 'rain', why: 'Those long velvet leaves. Saw one a metre tall in Leiden.', kin: 3, since: '14 August', about: 'Met notitie' },
  { genus: 'Philodendron', species: 'gloriosum', paint: 'butter', why: 'It crawls instead of climbs, so it could have the long low planter by the window and fill it slowly. Ask at the plant fair in spring if anyone has a cutting of the round form.', kin: 5, since: '2 September', about: 'Lange notitie' },
  { genus: 'Hoya', species: 'obovata', paint: 'rose', why: '', kin: 2, since: '21 October', about: 'Zonder notitie' },
  { genus: 'Rhaphidophora', species: 'cryptantha', paint: 'lilac', why: 'Shingles!', kin: 0, since: '28 September', about: 'Korte notitie, langste genus' },
  { genus: 'Pilea', species: 'peperomioides', paint: 'mint', why: '', kin: 0, since: '3 November', about: 'Zonder notitie, eerste van het genus' },
]
const EDGES = [
  { genus: 'Anthurium', species: 'luxurians', cross: 'crystallinum', paint: 'lichen', why: 'The best of both parents.', kin: 3, since: '6 October', about: 'Lange kruising' },
  { genus: 'Anthurium', species: 'papillilaminum', cross: 'crystallinum', paint: 'iris', why: 'For the dark corner in the bathroom, if it likes it there.', kin: 1, since: '28 September 2025', about: 'Langste kruising, uit een eerder jaar' },
  { genus: 'Alocasia', species: 'baginda', cultivar: 'Dragon Scale', variegation: 'albo', paint: 'apricot', why: '', kin: 1, since: '28 September 2025', about: 'Cultivar, zonder notitie' },
  { genus: '', species: '', name: 'The one from the café', paint: 'linen', why: 'Silver leaves, hung above the bar. Ask what it is.', kin: 0, since: '11 July', about: 'Genus onbekend' },
  { genus: '', species: '', name: 'Tall one at the plant fair', paint: 'fog', why: '', kin: 0, since: '9 December', about: 'Genus onbekend en geen notitie: draait niet om' },
]

const flap = '<span class="packet-flap"></span>'
const front = (w) => {
  const r = { genus: w.genus, species: w.species, cross: w.cross ?? '', cultivar: w.cultivar ?? '', variegation: w.variegation ?? '' }
  const svg = draw({ kind: kindOf(r), patterns: patternsOf(r), nth: 1, seed: w.genus + w.species, packet: true })
  const label = w.genus
    ? `<span><i>${w.genus}</i></span><b>${w.cultivar ? `‘${w.cultivar}’ ${w.variegation}` : `<i>${w.species}${w.cross ? ` × ${w.cross}` : ''}</i>`}</b>`
    : `<b class="two">${w.name}</b>`
  return `<span class="packet-paper"><span class="packet-front" style="background:var(--color-paint-${w.paint})">${flap}<img alt="" src="data:image/svg+xml,${encodeURIComponent(svg)}"></span><span class="label${w.genus ? '' : ' label-one'}">${label}</span></span>`
}
// The date is always at the foot, under a dotted line, like the edge you tear along.
// The field above is set anew for every packet, as large as its words allow.
// Like the date stamped on a packet: always day, month, year, in the same width.
const stamp = (date) => {
  const [day, month, year = '2026'] = date.split(' ')
  return `${day.padStart(2, '0')} ${month.slice(0, 3).toUpperCase()} ${year}`
}
const NUMBERS = 'first one two three four five six seven eight nine ten eleven twelve'.split(' ')
const back = (w) => {
  const field = w.why
    ? `<span class="back-note" data-note="${w.why}">${w.why}</span>${w.genus ? `<span class="back-own"><span class="quiet">${w.kin ? `You have ${w.kin}` : 'It would be your first'}</span> <i class="quiet">${w.genus}</i></span>` : ''}`
    : `<span class="back-lead quiet">${w.kin ? 'You have' : 'It would be your'}</span><span class="back-big">${NUMBERS[w.kin] ?? w.kin}</span><i class="back-genus">${w.genus}</i>`
  return `<span class="packet-paper packet-back"><span class="back-flap" style="background:var(--color-paint-${w.paint})">${flap}</span><span class="back-field">${field}</span><span class="back-date quiet">${stamp(w.since)}</span></span>`
}

const told = (w) => `${w.why} ${w.genus ? (w.kin ? `You have ${w.kin} ${w.genus}.` : `It would be your first ${w.genus}.`) : ''} On the list since ${w.since}.`
const slot = (w, i, inner) => `<div class="slot"><div class="hold">${inner}</div><div class="bar"><span class="plate">${i + 2}</span></div></div>`
const live = (list, from) => list.map((w, i) =>
  slot(w, i + from, `<button type="button" class="${w.why || w.genus ? 'turn' : 'turn turn-not'}"${w.why || w.genus ? ` aria-describedby="back-${i + from}"` : ''} aria-label="${w.genus ? `${w.genus} ${w.species}` : w.name}"><span class="packet lift"><span class="leafs">${front(w)}${w.why || w.genus ? back(w) : ''}</span></span></button><span class="unseen" id="back-${i + from}">${told(w)}</span>`),
).join('')
const flat = (list, from) => list.map((w, i) => slot(w, i + from, `<span class="packet">${w.why || w.genus ? back(w) : front(w)}</span>`)).join('')
const abouts = (list) => `<div class="abouts">${list.map((w) => `<span>${w.about}</span>`).join('')}</div>`

// Runs in the page: what fits is measured, in the letters it is set in.
const fit = async () => {
  await Promise.all(['500 16px Barlow', '600 16px Barlow', 'italic 600 16px Barlow', '600 20px "Playfair Display"', '700 28px "Playfair Display"', 'italic 600 20px "Playfair Display"'].map((f) => document.fonts.load(f)))
  // Not a word to stop on: "by the…" reads as a mistake.
  const loose = /^(a|an|the|and|or|but|so|of|by|to|in|on|at|for|with|if|it|its|is|as|that|de|het|een|en|of|van|in|op|bij|met|voor|dat|die|als|te)$/i
  // Does a sentence end here? "St." and "A." do not end one, "approx." neither.
  const short = /^(approx|var|subsp|ssp|syn|etc|incl|excl|max|min|bijv|evt|ca|nr|resp)\.$/i
  const ends = (word, next) => Boolean(next) && (/[!?]$/.test(word) || (/[\p{L}]{3,}\.$/u.test(word) && !short.test(word) && /^\p{Lu}/u.test(next)))
  // The largest setting the note fits in, and the smallest is where it is cut.
  const settings = [['note-28', 2, 32], ['note-20', 3, 24], ['note-18', 4, 24], ['note-16', 6, 22]]
  for (const note of document.querySelectorAll('.back-note')) {
    const text = note.dataset.note.trim().replace(/\s+/g, ' ')
    const words = text.split(' ')
    const fits = (what, lines, line) => ((note.textContent = what), note.scrollWidth <= note.clientWidth && note.offsetHeight <= lines * line)
    // Two sentences or more: the first one opens, the rest is read.
    const lead = () => {
      const all = text.split(' ')
      const end = all.findIndex((word, at) => ends(word, all[at + 1]))
      if (end < 0) return false
      const first = all.slice(0, end + 1).join(' ')
      const rest = all.slice(end + 1).join(' ')
      note.className = 'back-note note-led'
      note.innerHTML = '<span></span><span></span>'
      const [opening, tale] = note.children
      opening.textContent = first
      tale.textContent = rest
      return opening.offsetHeight <= 48 && note.offsetHeight <= 122 && [...note.children].every((part) => part.scrollWidth <= part.clientWidth)
    }
    let led = false
    const set = settings.some(([name, lines, line]) => {
      if (name === 'note-18' && lead()) return (led = true)
      note.className = `back-note ${name}`
      // A long note gets the whole paper; the front already names the genus.
      if (name === 'note-16') note.nextElementSibling?.remove()
      return words.every((word) => fits(word, 1, line)) && fits(text, lines, line)
    })
    if (set) {
      // The first word of a sentence goes along to the next line, if that costs nothing.
      const height = note.offsetHeight
      if (!led) note.textContent = text.replace(/([.!?]) (\S+) (?=\S)/g, '$1 $2\u00a0')
      const range = document.createRange()
      range.selectNodeContents(note)
      const stub = [...range.getClientRects()].some((line) => line.width < note.clientWidth * 0.4)
      if (!led && (stub || note.offsetHeight > height || note.scrollWidth > note.clientWidth)) note.textContent = text
      // The ownership is one line if it fits. Else two, or none under a full field.
      const own = note.nextElementSibling
      if (own) {
        own.classList.add('own-line')
        if (own.scrollWidth > own.clientWidth) {
          own.classList.remove('own-line')
          if (height > 72) own.remove()
        }
      }
      continue
    }
    if (!words.every((word) => fits(word, 1, 22))) note.classList.add('back-hyphen')
    if (fits(text, 6, 22)) continue
    while (words.length > 1 && !fits(words.join(' ') + '…', 6, 22)) words.pop()
    while (words.length > 1 && loose.test(words.at(-1).replace(/\W+$/, ''))) words.pop()
    // One or two words into a new sentence: stop at the one before.
    const ended = words.slice(0, -1).findLastIndex((word) => /[.!?]$/.test(word))
    if (ended > 0 && words.length - ended <= 3) words.length = ended + 1
    note.textContent = words.join(' ').replace(/[\s.,;:!?-]+$/, '') + '…'
  }
  for (const genus of document.querySelectorAll('.back-genus')) {
    if (genus.scrollWidth > genus.clientWidth) genus.classList.add('genus-long')
  }
  for (const name of document.querySelectorAll('.packet-paper .label b')) {
    if (name.scrollWidth <= name.clientWidth) continue
    name.classList.add('small')
    if (name.scrollWidth > name.clientWidth) name.parentElement.classList.add('label-tight')
  }
}

writeFileSync(
  `${root}design/packet-back/index.html`,
  `<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Schets: achterkant van een zakje</title><style>
${[
  face('Playfair Display', 'normal', 600, 'playfair-display-latin-600-normal'),
  face('Playfair Display', 'italic', 600, 'playfair-display-latin-600-italic'),
  face('Barlow', 'italic', 600, 'barlow-latin-600-italic'),
  face('Playfair Display', 'normal', 700, 'playfair-display-latin-700-normal'),
  face('Barlow', 'normal', 500, 'barlow-latin-500-normal'),
  face('Barlow', 'normal', 600, 'barlow-latin-600-normal'),
  face('Barlow', 'italic', 500, 'barlow-latin-500-italic'),
].join('\n')}
:root{${tokens}}
*{box-sizing:border-box}
body{margin:0;background:var(--color-wall);color:var(--color-ink);font:500 16px/1.4 var(--font-ui)}
h2{margin:0;padding:36px 32px 0;font:700 26px/1.2 var(--font-display)}
p{margin:6px 0 0;padding:0 32px;color:var(--color-ink-muted)}
button{padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
${app}
.packet{--w:152px;--l:64px}
.row{display:grid;grid-template-columns:repeat(5,minmax(164px,1fr));padding-top:26px}
.hold{display:flex;justify-content:center}
.bar{align-items:center}
.abouts{display:grid;grid-template-columns:repeat(5,minmax(164px,1fr));padding:8px 0 40px;font-size:14px;text-align:center;color:var(--color-ink-muted)}
.abouts span{padding:0 12px}

/* --- the label, one setting for front and back --- */
.packet .label{display:block;height:var(--l);border-top:1px solid var(--color-line-strong);padding:7px 5px 9px;font-size:14px;line-height:18px;text-align:center}
.label>*{display:block}
.label b{overflow:hidden;font-weight:600;font-size:16px;line-height:20px;white-space:nowrap}
.label b.small{font-size:14px;line-height:18px}
.label b.two,.label-tight b{white-space:normal;text-wrap:balance}
.packet .label-tight{padding-top:2px;line-height:16px}
.label-tight b.small{line-height:16px}
.packet .label-one{display:flex;padding:3px 5px 13px;align-items:center;justify-content:center}
.quiet{color:var(--color-ink-muted)}

/* --- the back --- */
.back-flap,.back-field>*{display:block}
.back-field{display:flex;height:calc(var(--w) * .93 + var(--l) - 36px);flex-direction:column;justify-content:center;padding:0 10px}
.back-date{display:block;height:36px;background:radial-gradient(circle,var(--color-line-strong) .8px,transparent 1.2px) 50% 0/6px 3px repeat-x;padding-top:9px;font-size:10px;line-height:14px;font-variant-numeric:tabular-nums;letter-spacing:.12em;text-indent:.12em;text-align:center}
.unseen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.back-note{text-wrap:balance}
.note-28{font:700 28px/32px var(--font-display);letter-spacing:-.01em}
.note-20{font:600 20px/24px var(--font-display)}
.note-led>*{display:block;text-wrap:balance}
.note-led>:first-child{margin-bottom:6px;font:600 20px/24px var(--font-display)}
.note-led>:last-child{font-size:16px;line-height:22px}
.note-18{font-size:18px;line-height:24px}
.note-16{overflow-wrap:anywhere;font-size:16px;line-height:22px}
.back-hyphen{hyphens:auto}
.back-own{margin-top:10px;font-size:14px;line-height:18px}
.back-own>*{display:block}
.own-line{margin-inline:-5px;white-space:nowrap}
.own-line>*{display:inline}
.back-lead{margin-bottom:2px;font-size:14px;line-height:18px}
.back-big{font:700 28px/34px var(--font-display);font-variant-numeric:lining-nums;letter-spacing:-.01em}
.back-genus{font:italic 600 20px/26px var(--font-display);white-space:nowrap}
.genus-long{font:italic 600 18px/26px var(--font-ui)}

/* --- the turn: up at once, over after a quarter of a second --- */
.turn .lift{filter:none;perspective:700px}
.leafs{display:grid;transform-style:preserve-3d;transition:transform .45s var(--ease-grow)}
.leafs>*{grid-area:1/1;backface-visibility:hidden;box-shadow:0 3px 5px rgb(20 41 31/.28)}
.leafs>.packet-back{transform:rotateY(180deg)}
.turn:focus-visible .lift{transform:translateY(-6px) rotate(-1deg)}
.turn:not(.turn-not):focus-visible .leafs{transform:rotateY(180deg);transition-delay:.25s}
@media (hover:hover){.turn:hover .lift{transform:translateY(-6px) rotate(-1deg)}.turn:not(.turn-not):hover .leafs{transform:rotateY(180deg);transition-delay:.25s}}
.turn:focus-visible{outline:2px solid var(--color-leaf);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.leafs,.packet{transition-duration:0s}}
</style>
<h2>Houd de muis op een zakje</h2><p>Op ware grootte, zoals op desktop. De notities zijn voorbeelden.</p>
<div class="row">${live(WISHES, 0)}</div>
<h2>Alle achterkanten naast elkaar</h2>
<div class="row">${flat(WISHES, 0)}</div>${abouts(WISHES)}
<h2>De lastige gevallen</h2>
<div class="row">${live(EDGES, 5)}</div>
<div class="row">${flat(EDGES, 5)}</div>${abouts(EDGES)}
<script>(${fit})()</script></html>`,
)
