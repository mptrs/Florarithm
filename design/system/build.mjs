/**
 * The design system, as a page to look at and a file for tools.
 *
 *   node design/system/build.mjs
 *
 * Writes `design/system/index.html` and `.impeccable/design.json`. Nothing in
 * either is copied by hand: the tokens are read from `src/styles.css`, the
 * shelf and its fittings from `src/scene.css`, the plants from `src/art/`. So
 * run it again after changing one of those, and the page says what the app
 * does. The words about when to use what live in DESIGN.md, and in short here.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../../', import.meta.url))
const read = (path) => readFileSync(root + path, 'utf8')

// Vite reads the app's own TypeScript, so there is no second copy of a plant.
const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { draw } = await vite.ssrLoadModule('/src/art/draw.ts')
const { KINDS, KIND_IDS, kindOf, patternsOf } = await vite.ssrLoadModule('/src/art/kinds.ts')
const { PAINTS } = await vite.ssrLoadModule('/src/art/paint.ts')
const { Rosette, PlantMarker } = await vite.ssrLoadModule('/src/art/Rosette.tsx')
const rosette = (ribbon, figure, width) => renderToStaticMarkup(createElement(Rosette, { ribbon, figure, width }))
const marker = (words) => renderToStaticMarkup(createElement(PlantMarker, null, words))
await vite.close()

// --- what the app says -------------------------------------------------------

const styles = read('src/styles.css')
const scene = read('src/scene.css')
const theme = styles.slice(styles.indexOf('@theme static {'), styles.indexOf('@layer base'))
const token = Object.fromEntries(
  [...theme.matchAll(/^\s*(--[a-z-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.replace(/\s+/g, ' ').trim()]),
)
const color = (name) => token[`--color-${name}`]
for (const name of ['paper', 'ink', 'wood', 'wall', 'board']) if (!color(name)) throw new Error(`no --color-${name}`)

const uri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`
const art = (name) => read(`src/assets/art/${name}.svg`)
const font = (file) => `data:font/woff2;base64,${readFileSync(`${root}src/assets/fonts/${file}.woff2`).toString('base64')}`

const plant = (genus, species = '', cultivar = '', variegation = '', nth = 1) => {
  const record = { genus, species, cross: '', cultivar, variegation }
  return { kind: kindOf(record), patterns: patternsOf(record), nth, seed: `${genus}${species}${cultivar}${variegation}` }
}

// --- pieces ------------------------------------------------------------------

const FACES = [
  ['Playfair Display', 'normal', 600, 'playfair-display-latin-600-normal'],
  ['Playfair Display', 'normal', 700, 'playfair-display-latin-700-normal'],
  ['Playfair Display', 'italic', 600, 'playfair-display-latin-600-italic'],
  ['Barlow', 'normal', 500, 'barlow-latin-500-normal'],
  ['Barlow', 'normal', 600, 'barlow-latin-600-normal'],
  ['Barlow', 'italic', 500, 'barlow-latin-500-italic'],
]
const faces = FACES.map(
  ([family, style, weight, file]) =>
    `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};font-display:swap;src:url(${font(file)}) format('woff2')}`,
).join('\n')

/** A plant that drinks when it is pressed, with the app's own markup. */
const drinking = (name, drawing) => `
  <div class="stand">
    <button class="stage grasp" type="button" data-water aria-pressed="false" aria-label="Water ${name}">
      <span class="takes"><span class="drink">
        <img class="dry" src="${uri(draw({ ...drawing, thirsty: true }))}" alt="">
        <img class="fresh" src="${uri(draw(drawing))}" alt="">
      </span></span>
    </button>
    <span class="plate-row"><span class="plate">${name}</span></span>
  </div>`

const still = (drawing, extra = '') => `<span class="art ${extra}">${draw(drawing)}</span>`
const thing = (name, width) => `<img src="${uri(art(name))}" width="${width}" alt="">`

const swatch = (name, what, dark = false) => `
  <li><span class="chip${dark ? ' chip-dark' : ''}" style="background:var(--color-${name})"></span>
  <b>${name}</b><code>${color(name)}</code><span>${what}</span></li>`

const fact = (name, value, dots = true) =>
  `<div class="fact"><span>${name}</span>${dots ? '<span class="dots"></span>' : '<span class="gap"></span>'}<b>${value}</b></div>`

const PLAIN_GREENS = [
  plant('Alocasia', 'cucullata'),
  plant('Monstera', 'deliciosa'),
  plant('Hoya', 'linearis'),
]

const hero = [
  ['Marla', plant('Alocasia', 'baginda', 'Dragon Scale', 'aurea')],
  ['Gruyère', plant('Monstera', 'deliciosa', 'Thai Constellation')],
  ['Velours', plant('Philodendron', 'gloriosum', '', '', 2)],
  ['Rio', plant('Monstera', '', 'Burle Marx Flame')],
  ['Blush', plant('Alocasia', 'reginula', 'Black Velvet Pink', '', 2)],
  ['Olga', plant('Calathea', 'orbifolia', '', '', 3)],
]

const paintPlants = ['Alocasia', 'Monstera', 'Hoya', 'Anthurium', 'Calathea', 'Philodendron', 'Scindapsus', 'Dracaena', 'Pilea', 'Epipremnum', 'Strelitzia', 'Aglaonema']

const patterns = [
  ['none', ''], ['albo', 'albo'], ['aurea', 'aurea'], ['mint', 'mint'], ['tricolor', 'tricolor'], ['variegata', 'variegata'], ['splash', 'splash'],
]

const THINGS = [
  ['can', 74, 'Water'], ['o-note', 54, 'Log activity'], ['o-cam', 58, 'Add a photo'], ['o-leaf', 50, 'New leaf'],
  ['o-bloom', 50, 'Bloom'], ['o-repot', 56, 'Repot'], ['o-cut', 48, 'Propagate'], ['o-sheet', 44, 'Note'],
  ['o-tip', 56, 'Empty the cachepot'], ['o-lid', 54, 'Take the lid off'],
]

const GRAMMAR = [
  [`<span class="on-shelf">${thing('can', 70)}</span>`, 'A thing on the shelf', 'Does it to the plant, now. No caption: its name is there for a screen reader.'],
  ['<span class="plank">Save new leaf</span>', 'A plank with two nails', 'Finishes what you are doing. One to a sheet or a screen.'],
  ['<span class="plate">Gruyère</span>', 'A cream name plate', 'Is the plant. Press it to open the plant.'],
  ['<span class="sign"><span>Collection</span></span>', 'A wooden pointer', 'Goes back, and says where to.'],
  ['<span class="tag"><span>Tag</span></span>', 'A paper label', 'The tag on the pot: its code, the QR and the link.'],
  [rosette('plants', '50', 70), 'A rosette', 'Says what the plant beside it won. The plant is what you press.'],
  [fact('Place', 'Living room'), 'A dotted leader', 'A row that opens something. Without dots it only tells you.'],
  ['<span class="link">Not yet, still moist</span>', 'An underlined word', 'A quiet choice, never as loud as the thing beside it.'],
]

const PRIZES = [
  ['plants', '1 yr', plant('Philodendron', 'gloriosum'), 'Velours', 'One year here', 'Plum: plants, genera and years'],
  ['grown', '10', plant('Monstera', 'deliciosa', '', '', 2), 'Gruyère', 'The 10th new leaf', 'Green: leaves, families, grown here'],
  ['bloom', '1st', plant('Hoya', 'carnosa', '', '', 3), 'Oma', 'First bloom', 'Terracotta: blooms'],
  ['log', '1,000', plant('Alocasia', 'baginda', 'Dragon Scale'), 'Marla', 'The 1,000th watering', 'Ochre: waterings and photographs'],
]

const step = (name) => token[`--text-${name}`]
const line = (name) => token[`--text-${name}--line-height`]

const TYPE = [
  ['display', 'font-display', `Playfair Display 700, ${step('display')} / ${line('display')}`, '29 plants need water', 'The title of a screen; 44px where there is width for it.'],
  ['sheet', 'font-display', `Playfair Display 700, ${step('sheet')} / ${line('sheet')}`, 'Where it came from', 'The title of a sheet.'],
  ['title', 'font-display', `Playfair Display 600, ${step('title')} / ${line('title')}`, 'The Green Sanctuary', 'Genera, the parts of a page.'],
  ['room', 'font-display', `Playfair Display 600, ${step('room')} / ${line('room')}`, 'Living room', 'Rooms, a heading inside a part.'],
  ['species', 'font-ui', `Barlow italic 500, ${step('body')} / ${line('body')}`, "Alocasia baginda <span style='font-style:normal'>'Dragon Scale' albo</span>", 'Latin leans, a cultivar and its variegation stand up.'],
  ['heading', 'font-ui', `Barlow 600, ${step('heading')} / ${line('heading')}`, 'Needs water today', 'How a plant stands.'],
  ['body', 'font-ui', `Barlow 500, ${step('body')} / ${line('body')}`, 'Water from the top every few days, the reservoir empty till then.', 'Everything else, figures included. 16px is the floor for what you type into.'],
  ['label', 'font-ui', `Barlow 500, ${step('label')} / ${line('label')}`, '6 plants, up to 3 days late', 'The line under a name.'],
]

const SPACE = [
  [4, 'the parts of one thing'], [8, 'a thing and what belongs to it'], [12, 'a row, and the gap between its parts'], [16, 'an inset, the page edge on a phone'],
  [24, 'between blocks'], [32, 'between sections and columns'], [48, 'between the parts of a screen'], [64, 'the largest'],
]

// --- the page ----------------------------------------------------------------

const vars = Object.entries(token).filter(([name]) => !name.includes('*')).map(([name, value]) => `${name}:${value.replace('--spacing(', '(')}`).join(';')

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Florarithm Design System</title>
<meta name="claude:search" content="The design system of the Florarithm plant logbook: its colours, twelve wall paints, typefaces, plant drawings, shelf fittings, spacing and rules, shown as working specimens. Plants stand on wooden shelves against painted walls and drink when you press them. Also known as a style guide or component library.">
<!-- Made by design/system/build.mjs. Change the app, then run that. -->
<style>
${faces}
:root{color-scheme:light;${vars}}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:64px}
body{margin:0;background:var(--color-paper);color:var(--color-ink);font:500 16px/1.5 var(--font-ui);overflow-x:clip;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
button:focus-visible,a:focus-visible{outline:2px solid var(--color-leaf);outline-offset:2px}
h1,h2,h3{font-family:var(--font-display);margin:0;text-wrap:balance}
h1{font-size:clamp(2.25rem,5vw,3.25rem);line-height:1.05;font-weight:700;letter-spacing:-.01em}
h2{font-size:clamp(1.75rem,3.4vw,2.25rem);line-height:1.12;font-weight:700;letter-spacing:-.01em}
h3{font-size:1.4375rem;line-height:1.75rem;font-weight:600;letter-spacing:-.01em}
p{margin:0;max-width:62ch;text-wrap:pretty}
ul{list-style:none;margin:0;padding:0}
code{font:600 15px/1.35 var(--font-ui);color:var(--color-ink-muted);overflow-wrap:anywhere}
.in{max-width:1240px;margin-inline:auto;padding-inline:clamp(16px,4vw,48px)}
section{padding-block:clamp(40px,6vw,72px)}
section>.in>p{margin-top:8px;color:var(--color-ink-muted)}
.wall{background:var(--color-wall)}
.note{color:var(--color-ink-muted);font-size:15px;line-height:20px}
nav{position:sticky;top:0;z-index:20;background:var(--color-board);color:var(--color-board-ink)}
nav .in{display:flex;gap:24px;overflow-x:auto;scrollbar-width:none}
nav a{flex:none;color:inherit;text-decoration:none;line-height:48px;font-weight:600}
nav a:hover{color:var(--color-sun)}
.art{display:block;line-height:0}.art svg{display:block;width:100%;height:auto}
.drink{display:block}
.hero{background:var(--color-paint-apricot);padding-block:clamp(28px,5vw,56px) 0}
.hero p{margin-top:12px;font-size:1.125rem}
.hero .shelves{margin-top:32px;--rise:150px;grid-template-columns:repeat(3,minmax(0,1fr))}.hero .drink{width:min(100%,108px)}
@media(min-width:768px){.hero .shelves{--rise:clamp(180px,19vw,270px);grid-template-columns:repeat(6,minmax(0,1fr))}.hero .drink{width:clamp(110px,14vw,200px)}}
.hero .foot{background:var(--color-paper);padding-block:12px}
.stand .plate-row{position:relative}
.grammar{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,236px),1fr));gap:40px 32px;margin-top:32px}
.specimen{display:flex;height:96px;align-items:center}
.specimen>.plank{width:220px}.specimen>.fact{width:100%}
.on-shelf{display:flex;align-items:flex-end;justify-content:center;width:150px;height:92px;line-height:0;border-bottom:16px solid var(--color-wood);background:var(--color-paint-moss)}
.grammar h3{font-size:1.25rem}.grammar p{margin-top:4px;color:var(--color-ink-muted)}
.fact{display:flex;align-items:baseline;gap:8px;line-height:28px;padding-block:4px}
.fact>span:first-child{color:var(--color-ink-muted)}.fact b{font-weight:600;text-align:right}.gap{flex:1}
.prize{align-items:center}.prize .dots{align-self:center}
.link{text-decoration:underline;text-decoration-color:var(--color-line-strong);text-decoration-thickness:1.5px;text-underline-offset:5px}
.paints{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(46%,180px),1fr));gap:24px 0;margin-top:32px}
.paints li>span{display:flex;height:164px;align-items:flex-end;justify-content:center;border-bottom:18px solid var(--color-wood)}
.paints .art{width:104px}
.paints div{padding:8px 8px 0}.paints b{display:block}
.chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:16px 32px;margin-top:16px}
.chips li{display:grid;grid-template-columns:56px 1fr auto;column-gap:12px;align-items:baseline}
.chip{grid-row:span 2;align-self:stretch;min-height:48px;border-radius:4px;box-shadow:inset 0 0 0 1px rgb(20 41 31/.14)}
.chips li>span:last-child{grid-column:2/-1;color:var(--color-ink-muted);font-size:15px;line-height:20px}
.sub{margin-top:32px}
.type li{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:4px 32px;align-items:baseline;padding-block:20px;border-bottom:1px solid var(--color-line)}
.type{margin-top:16px}
@media(max-width:640px){.type li{grid-template-columns:1fr}}
.states{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:32px;margin-top:32px}
.trio{display:flex;align-items:flex-end;justify-content:space-around;height:172px;border-bottom:20px solid var(--color-wood);background:var(--color-paint-linen)}
.trio .art{width:112px}
.states h3{margin-top:12px;font-size:1.25rem}.states p{color:var(--color-ink-muted)}
.kinds{--cell:124px;--rise:150px;margin-top:24px;row-gap:16px}
.kinds .art{width:104px}
.kinds i,.paints i{display:block;padding:8px 6px 0;font:italic 500 1rem/1.25rem var(--font-ui)}
.kinds .plate-row{height:30px}
@media(max-width:640px){.kinds{--cell:104px;--rise:122px}.kinds .art{width:88px}.kinds i{font-size:.9375rem}}
.prizes{--cell:168px;--rise:176px;margin-top:24px;row-gap:16px}.prizes .art{width:116px}
.prizes .name{display:block;padding:0 6px;margin-top:8px;font-weight:600;line-height:20px}
.tools{--cell:112px;--rise:96px;margin-top:24px;row-gap:16px}
.tools .name{display:block;padding:38px 4px 0;font-size:15px;line-height:20px}
.tools .stand>.stage{line-height:0}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:48px;margin-top:32px}
.sheet{overflow:hidden;border-radius:14px;background:var(--color-paper);box-shadow:0 20px 40px -12px rgb(20 41 31/.35)}
.sheet .body{padding:20px 24px 16px}
.sheet .things{margin:0}.thing{padding:0;text-align:center}.thing img{line-height:0}
.space li{display:grid;grid-template-columns:72px 40px 1fr;gap:12px;align-items:center;min-height:36px}
.space i{display:block;height:12px;background:var(--color-wood)}
.shapes{display:flex;flex-wrap:wrap;gap:24px;margin-top:16px}
.shapes span{display:block;width:72px;height:56px;background:var(--color-sunk);border:1px solid var(--color-line-strong)}
.do{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:32px 64px;margin-top:24px}
.do li{padding-block:12px;border-bottom:1px solid rgb(201 214 201/.25)}
.board{background:var(--color-board);color:var(--color-paper)}.board h3{color:var(--color-sun)}
${scene}
</style>
</head>
<body>
<header class="hero">
  <div class="in">
    <h1>Florarithm Design System</h1>
    <p>Your plants stand on a shelf against a painted wall, each with its name on the plank. What you do to a plant is a thing on that shelf. Press a plant to water it.</p>
  </div>
  <div class="shelves">${hero.map(([name, drawing]) => drinking(name, drawing)).join('')}</div>
  <div class="foot"><p class="in note">Press it again to take the water back. A thirsty plant hangs its leaves. Its days late are written in brown.</p></div>
</header>
<nav aria-label="Parts"><div class="in">
  <a href="#press">What you press</a><a href="#walls">Walls</a><a href="#colour">Colour</a><a href="#type">Type</a><a href="#plants">Plants</a><a href="#rosettes">Rosettes</a><a href="#things">Things</a><a href="#sheets">Sheets and rows</a><a href="#measure">Measure</a><a href="#rules">Rules</a>
</div></nav>

<section id="press"><div class="in">
  <h2>You can tell what a thing does by what it is made of</h2>
  <p>${['Seven', 'Eight', 'Nine'][GRAMMAR.length - 7]} looks, and each means one thing on every screen. There is no filled or outlined button beside a plant.</p>
  <div class="grammar">${GRAMMAR.map(([show, name, what]) => `<div><div class="specimen">${show}</div><h3>${name}</h3><p>${what}</p></div>`).join('')}</div>
</div></section>

<section id="walls" class="wall"><div class="in">
  <h2>Twelve wall paints, one for each room</h2>
  <p>All at one strength, so any room can hang above any other. A new room takes the next one in line, and Settings repaints it. There is no free colour picker.</p>
  <ul class="paints">${PAINTS.map((name, i) => {
    const key = `paint-${name.toLowerCase()}`
    return `<li><span style="background:var(--color-${key})">${still(plant(paintPlants[i % paintPlants.length], '', '', '', (i % 4) + 1))}</span><div><b>${name}</b><code>${color(key)}</code></div></li>`
  }).join('')}</ul>
</div></section>

<section id="colour"><div class="in">
  <h2>No red for late, no blue for water</h2>
  <p>Paper, ink and wood do nearly everything. The green is the navigation and the focus ring. The brown is for losing data, never for a plant. There is one theme, daylight.</p>
  <h3 class="sub">Paper and ink</h3>
  <ul class="chips">${[
    ['paper', 'the page'], ['surface', 'a photo mount, a field'], ['sunk', 'under the pointer'], ['wall', 'a shelf that belongs to no room'],
    ['line', 'a hairline'], ['line-strong', 'an underline, a dotted row'], ['ink', 'text'], ['ink-muted', 'the second line'], ['ink-faint', 'a placeholder, something done'],
  ].map(([name, what]) => swatch(name, what)).join('')}</ul>
  <h3 class="sub">Wood and paint</h3>
  <ul class="chips">${[
    ['wood', 'shelves, planks, pointers'], ['wood-edge', 'where the light falls on it'], ['nail', 'nails, the ring of a tag'], ['nameplate', 'names and tags'],
    ['board', 'the navigation'], ['board-ink', 'words on it'], ['sun', 'the word you are at'], ['leaf', 'focus, a check'], ['leaf-tint', 'a filter in the search'],
    ['warn', 'losing data, a sync that stopped'], ['warn-tint', 'the ground of such a line'], ['late', 'the days a plant is late'],
  ].map(([name, what]) => swatch(name, what)).join('')}</ul>
</div></section>

<section id="type" class="wall"><div class="in">
  <h2>Two voices</h2>
  <p>From 20px up it is Playfair Display, and that is a heading. Under that it is Barlow, and that is something you read. Italic means Latin and nothing else. Nothing is set under 14px.</p>
  <ul class="type">${TYPE.map(([name, family, spec, sample, what]) => {
    const look = name === 'species' ? 'font-style:italic;font-size:1rem;line-height:1.5rem' : `font-size:var(--text-${name});line-height:var(--text-${name}--line-height);font-weight:${token[`--text-${name}--font-weight`] ?? 500}`
    return `<li><span style="font-family:var(--${family});${look}">${sample}</span><div><b>${name}</b><div class="note">${spec}</div><div class="note">${what}</div></div></li>`
  }).join('')}</ul>
</div></section>

<section id="plants"><div class="in">
  <h2>Nobody has to pick a drawing</h2>
  <p>The species decides the leaf, the cultivar its colour, and the variegation the pattern over it. A species that is not known falls back to its genus. A drawing chosen by hand wins.</p>
  <div class="states">
    <div><div class="trio">${PLAIN_GREENS.map((d) => still({ ...d, thirsty: true })).join('')}</div><h3>Thirsty</h3><p>The leaves hang and the green dulls.</p></div>
    <div><div class="trio">${PLAIN_GREENS.map((d) => still(d)).join('')}</div><h3>Itself</h3><p>In the collection, and on its own page after water.</p></div>
    <div><div class="trio">${PLAIN_GREENS.map((d) => still(d, 'shade')).join('')}</div><h3>In shadow</h3><p>Watered today, asleep, gone, or still a wish. A word says which.</p></div>
  </div>
  <h3 class="sub">One plant, by its variegation</h3>
  <div class="shelves kinds">${patterns.map(([name, word]) => `<div class="stand"><span class="stage">${still(plant('Monstera', 'deliciosa', '', word))}</span><span class="plate-row"><span class="plate">${name}</span></span></div>`).join('')}</div>
  <h3 class="sub">All ${KIND_IDS.length} drawings</h3>
  <div class="shelves kinds">${KIND_IDS.map((id) => `<div class="stand"><span class="stage">${still({ kind: id, patterns: [], nth: 1, seed: id })}</span><span class="plate-row"></span><i>${KINDS[id].label}</i></div>`).join('')}</div>
</div></section>

<section id="rosettes"><div class="in">
  <h2>A rosette says what a plant won, never how well</h2>
  <p>Every milestone is the plant that reached it. The ribbon is the kind, the figure is what for, and the words say it as well. There are no goals, and none makes way for a later one.</p>
  <div class="shelves prizes">${PRIZES.map(([ribbon, figure, drawing, name, title, what]) => `<div class="stand"><span class="stage"><span class="won">${still(drawing)}${rosette(ribbon, figure, 66)}</span></span><span class="plate-row"><span class="plate">${name}</span></span><span class="name">${title}</span><span class="note">${what}</span></div>`).join('')}</div>
  <div class="two">
    <div><h3>Before the first year</h3><p class="note">Beside its pot a plant has its whole years. Until there is one, a marker says since when, so there is always something.</p><div class="specimen">${marker('Since Jun')}</div></div>
    <div><h3>In a row</h3><p class="note">Small and without a figure: the row says it.</p><div class="fact prize"><b>First bloom</b><span class="dots"></span>${rosette('bloom', undefined, 30)}<span>29 Sept</span></div></div>
  </div>
</div></section>

<section id="things" class="wall"><div class="in">
  <h2>What stands beside a plant is what you can do for it</h2>
  <p>Each is drawn like the can: flat shapes, light from the left, one shaded side. Under a pointer it lifts a hair off the shelf.</p>
  <div class="shelves tools">${THINGS.map(([file, width, name]) => `<div class="stand"><button type="button" class="stage grasp" aria-label="${name}">${thing(file, width)}</button><span class="name">${name}</span></div>`).join('')}</div>
</div></section>

<section id="sheets"><div class="in">
  <h2>Work happens in a sheet, and one plank ends it</h2>
  <p>It rises from the foot on a phone and is a panel in the middle from 768px. Only a delete asks whether you are sure. Watering and the wishlist have an Undo; an entry is changed on its own row.</p>
  <div class="two">
    <div class="sheet">
      <div class="body"><h3>Log for Gruyère</h3></div>
      <div class="things" role="radiogroup" aria-label="What happened">${[['o-leaf', 48, 'New leaf'], ['o-bloom', 48, 'Bloom'], ['o-repot', 54, 'Repot'], ['o-cut', 48, 'Propagate'], ['o-sheet', 42, 'Note'], ['o-cam', 54, 'Photo'], ['can', 60, 'Water']]
        .map(([file, width, name], i) => `<button type="button" class="thing grasp" role="radio" aria-checked="${i === 0}" data-pick="${name.toLowerCase()}"><span class="thing-stage"><span class="takes">${thing(file, width)}</span></span><span class="thing-name">${name}</span></button>`).join('')}</div>
      <div class="body">${fact('When', 'Today')}${fact('Photo', 'Add')}</div>
      <div class="plank" id="save">Save new leaf</div>
    </div>
    <div>
      <h3>Watering</h3>${fact('Last watered', '4 days ago')}${fact('Usually', 'every 4 days', false)}
      <h3 class="sub">Place and pot</h3>${fact('Place', 'Living room')}${fact('Grows in', 'Lechuza Pon, passive hydro')}${fact('Pot', '14 cm, since 25 Oct')}
      <p class="note" style="margin-top:16px">A part of a page opens its own sheet when you press it anywhere. Its pen shows on hover and on keyboard focus, so a page at rest is calm and a phone needs no icon.</p>
    </div>
  </div>
</div></section>

<section id="measure" class="wall"><div class="in">
  <h2>Eight distances, and each has a job</h2>
  <div class="two">
    <ul class="space">${SPACE.map(([px, what]) => `<li><i style="width:${px}px"></i><b>${px}</b><span class="note">${what}</span></li>`).join('')}</ul>
    <div>
      <h3>Reach</h3>
      ${fact('Least you can press', '44px', false)}${fact('Standard control', '48px', false)}
      <h3 class="sub">Corners</h3>
      <div class="shapes">${['sm', 'md', 'lg', 'xl'].map((r) => `<div><span style="border-radius:var(--radius-${r})"></span><b>${r}</b> <code>${token[`--radius-${r}`]}</code></div>`).join('')}</div>
      <h3 class="sub">Widths</h3>
      ${fact('Phone', 'bar at the foot, one column', false)}${fact('768px', 'rail, two columns', false)}${fact('1024px', 'Settings beside its parts', false)}${fact('1280px', 'plant page in three columns', false)}
      <h3 class="sub">Motion</h3>
      <p class="note">One curve, <code>${token['--ease-grow']}</code>: quick off the mark, a long settle, no spring. Pouring water is the only real animation. With reduced motion the end state is simply there.</p>
    </div>
  </div>
</div></section>

<section id="rules" class="board"><div class="in">
  <h2>What keeps it calm</h2>
  <div class="do">
    <div><h3>Do</h3><ul><li>Give every action on a plant a thing on its shelf.</li><li>Write “3 days late”, not “17 / 14”.</li><li>Keep a name plate under its own pot, with room for the whole name.</li><li>Put the plant’s own name wherever the plant is.</li><li>Say in words what a rosette is for.</li></ul></div>
    <div><h3>Don’t</h3><ul><li>Use red, or blue for water.</li><li>Put a boxed button on or beside a plant.</li><li>Put a photograph in a list. It hangs framed on the plant’s own page.</li><li>Show a milestone still to be reached as a goal.</li><li>Give two choices on one line the same weight.</li></ul></div>
  </div>
</div></section>
<script>
{
  const can = ${JSON.stringify(uri(art('can')))}
  for (const button of document.querySelectorAll('[data-water]')) {
    button.addEventListener('click', () => {
      const drink = button.querySelector('.drink')
      const on = button.getAttribute('aria-pressed') !== 'true'
      button.setAttribute('aria-pressed', String(on))
      drink.querySelectorAll('.pour, .drops').forEach((part) => part.remove())
      if (!on) { delete drink.dataset.watered; delete drink.dataset.pouring; return }
      const pour = Object.assign(new Image(), { className: 'pour', src: can, alt: '' })
      const drops = Object.assign(document.createElement('span'), { className: 'drops' })
      drink.append(pour, drops)
      drink.dataset.watered = 'stay'
      drink.dataset.pouring = ''
    })
  }
  const picks = [...document.querySelectorAll('[data-pick]')]
  for (const pick of picks) pick.addEventListener('click', () => {
    for (const other of picks) other.setAttribute('aria-checked', String(other === pick))
    document.getElementById('save').textContent = pick.dataset.pick === 'propagate' ? 'Add the new plant' : 'Save ' + pick.dataset.pick
  })
}
</script>
</body>
</html>
`
writeFileSync(`${root}design/system/index.html`, page)

// --- the same for tools ------------------------------------------------------

/** `#d2a26c` as OKLCH, for the ramps. */
function oklch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [Math.hypot(A, B).toFixed(3), ((Math.atan2(B, A) * 180) / Math.PI + 360).toFixed(0) % 360]
}
const ramp = (hex) => {
  const [c, h] = oklch(hex)
  return [0.15, 0.264, 0.379, 0.493, 0.607, 0.721, 0.836, 0.95].map((l) => `oklch(${l} ${c} ${h})`)
}
const meta = (name, role, displayName) => [name, { role, displayName, canonical: color(name), tonalRamp: ramp(color(name)) }]

/** The rules of `scene.css` whose selector starts with one of these classes,
 *  with every token written out, so a snippet stands on its own. */
const resolve = (css) => css.replace(/var\((--[a-z-]+)\)/g, (whole, name) => token[name] ?? whole)
function rules(...classes) {
  const found = [...scene.matchAll(/^ {2}(\.[^{}@/]+) \{([^{}]*)\}/gm)].filter(([, selector]) =>
    classes.some((name) => new RegExp(`^\\.${name}(?![\\w-])`).test(selector)),
  )
  if (found.length === 0) throw new Error(`no rules for ${classes}`)
  return resolve(`${found.map(([, selector, body]) => `${selector} {${body.replace(/\s+/g, ' ')}}`).join(' ')} :host { color: var(--color-ink); font: 500 16px/1.5 Barlow, system-ui, sans-serif; }`)
}
const component = (name, kind, refersTo, description, html, css) => ({ name, kind, refersTo, description, html, css })

const doc = read('DESIGN.md')
const list = (heading) => [...doc.slice(doc.indexOf(`\n### ${heading}\n`)).split(/\n##+ /)[1].matchAll(/^- ([\s\S]*?)(?=\n- |\n*$(?![\s\S]))/gm)].map(([, text]) => text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim())

const sidecar = {
  schemaVersion: 2,
  generatedAt: new Date().toISOString(),
  title: 'Design System: Florarithm',
  extensions: {
    colorMeta: Object.fromEntries([
      meta('leaf', 'primary', 'Board Green'),
      meta('wood', 'secondary', 'Shelf Wood'),
      meta('sun', 'tertiary', 'Lit Word'),
      meta('warn', 'tertiary', 'Nail Brown'),
      meta('nameplate', 'neutral', 'Name Plate Cream'),
      meta('wall', 'neutral', 'Neutral Wall'),
      meta('paper', 'neutral', 'Paper'),
      meta('ink', 'neutral', 'Ink'),
      ...PAINTS.map((name) => meta(`paint-${name.toLowerCase()}`, 'neutral', `Wall paint: ${name}`)),
    ]),
    typographyMeta: Object.fromEntries(TYPE.map(([name, , , , purpose]) => [name, { displayName: name[0].toUpperCase() + name.slice(1), purpose }])),
    shadows: [
      { name: 'frame', value: '0 6px 12px -6px rgb(20 41 31 / 0.4)', purpose: 'A photograph hanging on the wall.' },
      { name: 'plate', value: '0 1px 1px rgb(80 48 16 / 0.5)', purpose: 'A name plate screwed to the plank.' },
    ],
    breakpoints: [{ name: 'md', value: '768px' }, { name: 'lg', value: '1024px' }, { name: 'xl', value: '1280px' }],
    motion: [
      { name: 'ease-grow', value: token['--ease-grow'], purpose: 'One curve for the whole app: quick off the mark, a long settle, no spring.' },
      { name: 'pour', value: '2.6s ease-in-out', purpose: 'The can comes to the plant, pours, and the leaves lift. Off under prefers-reduced-motion.' },
      { name: 'grasp', value: `200ms ${token['--ease-grow']}`, purpose: 'A thing on the shelf lifts a hair under a pointer.' },
    ],
  },
  components: [
    component('Plank', 'button', 'plank', 'Finishes a sheet or a round. One to a screen.', '<button class="plank">Save new leaf</button>', `${rules('plank')} .plank { border-width: 4px 0 0; font-family: inherit; }`),
    component('Name plate', 'custom', 'name-plate', 'The plant’s own name, screwed to the shelf under its pot.', '<span class="plate">Gruyère</span>', rules('plate')),
    component('Back sign', 'nav', 'back-sign', 'A wooden pointer that goes back and says where to.', '<a class="sign"><span>Collection</span></a>', rules('sign')),
    component('Tag', 'button', 'tag', 'The paper label on the pot: code, QR and link.', '<span class="tag"><span>Tag</span></span>', rules('tag')),
    component('Fact row', 'custom', 'fact', 'A name and its value. Dots mean the row opens something.', '<div class="fact"><span>Place</span><span class="dots"></span><b>Living room</b></div>', `${rules('dots')} .fact { display: flex; align-items: baseline; gap: 8px; line-height: 28px; } .fact b { font-weight: 600; }`),
    component('Rosette', 'custom', 'rosette', 'What the plant beside it won. The ribbon is the kind, the figure what for.', rosette('plants', '50', 76), rules('rosette-figure')),
    component('Plant marker', 'custom', 'plant-marker', 'Since when a plant is here, in its first year.', marker('Since Jun'), rules('marker')),
    component('Watering can', 'button', 'thing', 'A thing on the shelf acts on the plant at once.', `<button class="thing-can" aria-label="Water">${art('can')}</button>`, '.thing-can { width: 74px; border: 0; padding: 0; background: none; cursor: pointer; } .thing-can svg { display: block; width: 100%; height: auto; }'),
  ],
  narrative: {
    northStar: 'The shelf by the window',
    overview: 'Your plants stand on wooden shelves against a painted wall, each with its name on a plate in the plank. What you do to a plant is a thing on that shelf. Everything else is quiet paper.',
    keyCharacteristics: ['One question per screen.', 'Things act, words explain.', 'A plant is drawn in every list; its photograph hangs framed on its own page.', 'No red for late and no blue for water.', 'No progress counts, no charts.', 'One theme, daylight.'],
    rules: GRAMMAR.map(([, name, body]) => ({ name, body })),
    dos: list('Do'),
    donts: list("Don't"),
  },
}
if (sidecar.narrative.dos.length === 0 || sidecar.narrative.donts.length === 0) throw new Error('no rules read from DESIGN.md')
writeFileSync(`${root}.impeccable/design.json`, `${JSON.stringify(sidecar, null, 2)}\n`)
console.log(`index.html ${(page.length / 1e6).toFixed(1)} MB, ${KIND_IDS.length} plants, ${sidecar.narrative.dos.length} dos, ${sidecar.narrative.donts.length} don'ts`)
