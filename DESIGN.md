---
name: Florarithm
description: A plant logbook opened by tapping the tag on the pot.
colors:
  paper: "#f7f7f1"
  surface: "#ffffff"
  sunk: "#e9ece0"
  line: "#dcded2"
  line-strong: "#9aa596"
  ink: "#14291f"
  ink-muted: "#3f4c43"
  ink-faint: "#59655c"
  leaf: "#1b3a2b"
  leaf-deep: "#10251b"
  leaf-tint: "#dfe6d0"
  warn: "#7d4f14"
  warn-tint: "#f8f0dc"
  late: "#7a3f06"
  on-accent: "#f7f7f1"
  ink-deep: "#0b1812"
  board: "#1b3a2b"
  board-ink: "#c9d6c9"
  sun: "#f4dc95"
  wood: "#d2a26c"
  wood-edge: "#e4be90"
  nail: "#a8752f"
  nameplate: "#f8f0dc"
  wall: "#e6eadb"
  paint-moss: "#cfe0bd"
  paint-rain: "#b9d9e6"
  paint-butter: "#f4dc95"
  paint-apricot: "#f5c3a4"
  paint-lilac: "#dac8ea"
  paint-linen: "#e8dfcd"
  paint-iris: "#bfcbee"
  paint-clay: "#dfc4ad"
  paint-mint: "#b5e0d1"
  paint-lichen: "#d6d9a0"
  paint-fog: "#d5dadb"
  paint-rose: "#f3c8d3"
  scrim: "rgb(20 41 31 / 0.5)"
  floating: "rgb(247 247 241 / 0.94)"
  veil-strong: "rgb(247 247 241 / 0.96)"
typography:
  poster:
    fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: "1.12"
    letterSpacing: "-0.01em"
  display:
    fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: "1.12"
    letterSpacing: "-0.01em"
  sheet:
    fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: "2.125rem"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif"
    fontSize: "1.4375rem"
    fontWeight: 600
    lineHeight: "1.75rem"
    letterSpacing: "-0.01em"
  room:
    fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: "1.75rem"
  heading:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.5rem"
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: "1.5rem"
  label:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: "1.25rem"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "14px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "6": "1.5rem"
  "8": "2rem"
  "12": "3rem"
  "16": "4rem"
  touch: "2.75rem"
  control: "3rem"
---

# Design System: Florarithm

Derived from the shipped app: `src/styles.css` holds every token, `src/scene.css`
the geometry of the shelves, `src/art/` the plants, `src/ui/` every component.
Where this document and the code disagree, the code is right and this document
is the bug.

To see it rather than read it, run `node design/system/build.mjs` and open
`design/system/index.html`. It makes that page and `.impeccable/design.json`
from the app's own tokens and drawings; run it again after changing one of them.

## Overview

**Creative North Star: "The shelf by the window"**

Your plants stand on wooden shelves against a painted wall, each with its name
on a plate in the plank. What you do to a plant is a thing on that shelf: a
watering can, a notepad, a camera. You do not press a button that says water;
you take the can.

Everything else is quiet paper, so the shelf is what the eye goes to.

**Key characteristics**
- One question per screen. Today answers who needs water, and nothing on it
  competes with that.
- Things act, words explain. No boxed or pill-shaped button near a plant.
- A plant is drawn in every list. Its real photograph hangs framed on its own
  page, and only there.
- No red for late and no blue for water. A late plant hangs its leaves, and its
  days are written in the brown of dry earth.
- No progress counts, no charts.
- The same wall by day and in the evening, as the device asks.

## Colors

- **Paper** (`paper`, `surface`, `sunk`) and three inks (`ink`, `ink-muted`,
  `ink-faint`), all readable on paper and on every wall.
- **Board** (`board`, `board-ink`, `sun`): the painted navigation, with one lit
  word on it. The same green, as `leaf`, is the focus ring.
- **Wood** (`wood`, `wood-edge`, `nail`) and the cream `nameplate`.
- **Warn** (`warn`, `warn-tint`): the brown of the nails, for the few things
  that are about losing data or a sync that stopped. Never for a plant.
- **Late** (`late`): dry earth, for the days a plant is late: on Today, in its
  short sheet and on its own page. Nothing else there has coloured words, so it
  is what the eye finds first.
- **Twelve wall paints** (`paint-*`, listed in `src/art/paint.ts`), at one
  strength so any room can hang above any other. A new room takes the next
  paint in line; Settings › Places repaints it. There is no free colour picker,
  because that is what keeps them together.

Tailwind's stock palette is cleared, so a colour that is not a token does not
exist.

### The evening

`src/night.css` gives the same tokens their values for the evening, and follows
the device; there is no switch. The rules behind the values:

- **Walls go deep, wood and brass stay.** Every paint has its evening version,
  so a room keeps its colour.
- **Paper is paper at any hour.** Name plates, the tag, photo frames, rosettes
  and seed packets stay light and are written on in dark ink. A packet is
  printed, so its drawing stays in the colours of the day too.
- **What lies on top is lighter.** Page, wall, sheet, open list, in that order.
- **The darkest greens are lifted** to a floor, in `src/art/night.ts`, so a
  velvet Anthurium does not sink into its wall. The rest of a drawing is as it
  is by day.
- A plant that has had its water is a shadow by day and a chalk mark by night.
- A QR code is black on white, always. A page that is printed is printed by day.

A colour that must differ at night gets a token. `tests/logic.spec.ts` checks
that every paint has its evening, that ink reads on it, and that no leaf goes
under in any wall.

## Typography

Two faces, and size decides between them. From 20px up it is Playfair, and
that is a heading. Under that it is Barlow, and that is something you read.

| Step | Size | Face | For |
|---|---|---|---|
| `poster` | 44 | Playfair 700 | the title of a screen from 768, and the species on a plant's page (600) |
| `display` | 36 | Playfair 700 | the same on a phone |
| `sheet` | 28 | Playfair 700 | the title of a sheet; a species at the head of one (600) |
| `title` | 23 | Playfair 600 | a genus, a part of a page |
| `room` | 20 | Playfair 600 | a room, a heading inside a part |
| `heading` | 18 | Barlow 600, or 500 | how a plant stands; a species in a row |
| `body` | 16 | Barlow 500 | everything else, a species in a list included |
| `label` | 15 | Barlow 500 | the line under a name, a name on its plate |
| `micro` | 14 | Barlow 500 | navigation, a small packet |

**Italic means Latin, and nothing else.** Genus and epithet lean, a cross
included; a cultivar and its variegation stand up: *Alocasia baginda*
'Dragon Scale' albo. `SpeciesName` sets it, at every size; never put `italic` on
a whole name. The F in the rail is the one exception.

**Under a pot on Today** size stays level and tone does the ranking. How a plant
stands is `body`, 600 when it is due and in `late` when it is late, figure and
words alike. The species is not said there: the name plate opens the short sheet,
which leads with it. What can wait is folded into one `micro` line, no wider than
its words.

A size in brackets or off this table fails `tests/logic.spec.ts`. Nothing is set
under 14px but the date stamped on the back of a packet (10, in capitals, with
the date to read in its sheet), and nothing you can type into under 16px, or Safari zooms in on
focus. Both faces are self-hosted under the Open Font License, which ships
beside them in `src/assets/fonts/OFL.txt`.

## Layout

| Width | Navigation | Today | Plant page | Settings |
|---|---|---|---|---|
| under 768 | bar at the foot | a shelf per room | one column | index, then a part |
| 768 | rail | rooms beside the open room | two columns | index, then a part |
| 1024 | rail | the same, wider | two columns | index beside the part |
| 1280 and up | rail | the same | three columns | index beside the part |

Every screen has to hold from 390 to 1920 wide. Shelves are auto-fill grids
(`Shelves`, with the least width a plant needs as `cell`), so a plant's name
always has its own room, and a longer row simply takes more plants.

Breakpoints decide the layout. Only Today and Settings ask for the width in
code (`lib/media.ts`), because there the two layouts are different trees: a
list of rooms, or a room open beside it.

## Spacing

Eight steps of Tailwind's own 4px unit, and each one has a job. A space in this
app is never "whatever looked right": it is the step that belongs to the
relationship between the two things it separates, so the same relationship is
the same distance on every screen.

| Step | px | What it separates |
|---|---|---|
| `1` | 4 | The parts of one thing: an icon and its word, a name and the mark after it, the cells of the calendar. |
| `2` | 8 | A thing and what it belongs to: a label and its field, a heading and what it heads (section, sheet title, tabs and the panel they switch), a caption and what it captions, a list and the button that adds to it, chips in a row, the controls of one filter bar, a menu and its trigger. |
| `3` | 12 | A row: its padding, the gap between its parts, and anything laid side by side as equals — two fields, two buttons, tiles in a grid. |
| `4` | 16 | An inset: a card's or a tile's sides, a callout's sides, a sheet, the phone's page edge, a button's sides. |
| `6` | 24 | Blocks: a screen's header and what follows it, banners, the groups of a list, the blocks of a sheet or a form, and the button that commits them. |
| `8` | 32 | Sections, and columns side by side. |
| `12` | 48 | The parts of a screen; the desktop page edge. |
| `16` | 64 | The largest. |

The same relationship is the same distance on every screen and at every
width: a screen's header is 24 above its content on a phone and on a desktop,
and a callout is 16 by 12 whether it is a `Banner` or a warning written inline
in a form.

**A gap belongs to the relationship, not to one of the two things.** Groups in
a list are spaced by the group, so the first one adds nothing on top of the
page's own gap; a heading's 8 is set by the section, so content does not add a
margin of its own above it. When a component carries a margin, the first time
it lands under something else that already spaced it, the two add up.

`0`, and `1px` — which is a hairline and never a nudge. Lines of one label
stack on their own leading with nothing added between them, and an icon beside
text sits in a box exactly one line of that text tall (`h-5` beside
`leading-5`) rather than being pushed down by two pixels until it looks right.

Sizes are not spacing. A 44px touch target, a 40px round button, an 80px date column are measurements of a thing; the scale governs the
distances between things.

### Derived, not chosen

- `bar` is the tab bar's height, `over-bar` the bar and one inset, where the
  toast sits.
- The geometry of a scene (how high a wall is, how deep a plank) is measured in
  pixels in `scene.css`. It is the drawing, not the spacing between parts of an
  interface, so it does not follow the scale.

**The One Scale Rule.** A gap, padding, margin or offset is a step, a named
token, or a sum of those. `tests/logic.spec.ts` reads every class the app
writes and fails on anything else.

## Elevation & Depth

Shadow is for what hangs or lies on something: a photo frame, a name plate, a
sheet, the toast. Paper casts none.

## Shapes

Corners are 4 to 8px, 14 for a sheet. Nothing with a word on it is a pill.

## Motion

One curve, `--ease-grow`: quick off the mark, a long settle, no spring.
Watering is the one real animation: the can comes to the plant, pours, and the
leaves lift. In a room it goes along the shelf one plant after the other. Under
`prefers-reduced-motion` the end state is simply there.

## Components

### What presses, and how you can tell

| It looks like | It does | Where |
|---|---|---|
| a drawn thing on the shelf | acts on the plant now | `Thing`: can, notepad, camera |
| a plank with two nails | commits; one per sheet or screen | `Plank`, `Button variant="wood"` |
| a cream name plate | is the plant; a press opens it | `NamePlate` |
| a wooden pointer | goes back, and says where to | `BackSign` |
| a seed packet in the rack | is a wish; a mouse turns it over, a press takes it off the rack | `Packet`, `TurningPacket` |
| a number on the shelf under it | is its place, and the handle to move it | `.grip` |
| a painted swatch over wood | is a room, to stand a plant in | `RoomRow` |
| a paper label on a string | the tag on the pot | `.tag` on the plant page |
| a rosette beside a plant | says what it won; the plant is what presses | `Rosette` |
| an enamel marker beside a pot | says since when, in the first year | `PlantMarker` |
| a dotted leader | a row that opens something | `Fact` |
| an underlined word | a quiet choice | `TextLink`, `Button` |
| a thin line icon | looks up, corrects or closes | `IconButton` |

A row without dots only says something. A thing on the shelf has no caption;
its name is there for a screen reader.

**Editing.** A `Part` is a block that opens its own sheet when pressed anywhere.
Its pen shows on hover and on keyboard focus, so a page at rest is calm and a
phone, which has no hover, presses the block.

**Undo over asking.** Watering is one press and `Undo` stands where the can
stood. Whatever else goes away and can come back does so at once, with `Undo` in
the toast: an entry, a wish, the weeks of pon, a renamed genus. What cannot come
back is asked first, in a sheet: deleting a plant, putting back a backup.

**When a toast speaks.** After something that can be undone, and after a change
you cannot see from where you are. Not after one you can see, like watering. A
note closed before it was saved gets one too, with `Keep writing`.

**Saying a milestone.** A toast says it once, when the entry that reached it is
written, with `See it` to the page (`announce`). It takes the place of "Written
down". A sync or a restored backup says nothing, and Today shows no rosette.

**Rows open.** A row in the history opens its entry, and there it is changed or
removed. Nothing hides behind a row. Only the packets on the wishlist drag,
because there the order is the point.

**Reach.** Anything that writes data is at least 44px. A row can look 36px and
still press at 44, by the invisible edge `Fact` puts around itself.

### Plants (`src/art/`)

Nobody has to pick a drawing. The species decides the leaf, the cultivar its
colour, the variegation the pattern over it, and a species that is not known
falls back to its genus. `kinds.ts` is that list, `leaf.ts` the shapes,
`draw.ts` the drawing. A choice made in "What it is" is stored as `drawing` and
wins; "Follow the name" lets go of it again.

- **Thirsty**: the leaves hang and the green dulls.
- **Watered today**: a shadow in lists, so what is left stands out. On its own
  page a plant keeps its colour.
- **Asleep or gone**: a shadow, and a word that says which.
- **One that hangs** (`trail` in `kinds.ts`, every Hoya): its pot stands on a
  stool, so the strings have somewhere to fall.
- **A wish**: in full colour on the front of a seed packet, without a pot
  (`packet` in `draw.ts`). Its paper is the next paint in line and never
  changes, whatever its place. It is a shadow only beside plants you have.

### Rosettes (`src/art/Rosette.tsx`)

The ribbon says which kind of milestone, never how good: plum for plants, years
and genera, green for growing, terracotta for blooms, ochre for what was logged.
The figure is what for. Beside a pot on its own page stand its whole years, and
in the first year a marker with the month it came. In a row the rosette is small
and has no figure, because the row says it. No goals and nothing left to unlock.

The four ribbons are colours of a drawing, like the greens of a leaf, so they
live with it and are not tokens.

### Screens

- **Today** counts who needs water, then shows the rooms that owe any, latest
  first. The order does not change while you water. The plant drinks on a
  press; the can takes the room; a room with many has a plank, "Water 14".
  On a phone a room that is done folds to one line with its `Undo`, but only
  once no can is left standing, so that nothing moves under a thumb.
  From 768 it closes to one line under the thirsty rooms, 5 seconds after the
  last press or movement of the mouse, and the next thirsty room opens at the
  right; with none left, "Next in line". After a reload it is closed at once.
  Other work, such as cachepots and settling in, is a line under the water. A
  name opens the short sheet (`PeekSheet`) with the way to the plant's page.
- **Collection** is by genus, with search as the only control.
- **Milestones** is a flower show: every milestone is the plant that reached it.
  The newest has the wall of its room, with Records and Coming up under it, and
  the others stand on a wall per year. From 1088 the newest is a column of its
  own on the left. Nothing makes way for a later one.
- **Wishlist** is a rack of packets in the order you want them. Number 1 is the
  large one with the reason beside it; from 1088 it has a wall of its own. The
  places stay put and the packets move along them, by dragging the number, with
  the arrow keys, or with ‹ › on the open packet. A wish has no page: a link to
  one opens its packet over the rack.
  From 768, under a mouse or keyboard focus, a small packet turns over. Its foot
  never changes: the date it was put on the list, as a stamp under a dotted line
  to tear along. The field above is set anew for every packet, as large as its
  words allow (`packetFit.ts`): a few words in Playfair 28, a line in 20, an
  opening sentence in 20 over the rest in 16, then Barlow 18 and 16. What you
  have of the genus is a small line under it, and gives way to a long note.
  Without a note it is the subject: "You have / two / *Hoya*", "It would be your
  / first / *Pilea*". With neither a note nor a genus a packet does not turn.
- **New** asks one question first, "What is it?", and the answer fills in every
  name. Then the plant stands on its wall and you write its name on the plate.
- **The plant page** is a shelf with the plant, its photographs and what you can
  do for it, over its facts. Beside the pot stands how long it is here. History
  counts the waterings in the month's line and gives everything else a line of
  its own; "All entries" lists every one.
  Milestones is the plant's own chronicle, with a small rosette on what counted
  for the whole collection. With only its arrival to tell, it adds the day it
  will be a year here.
- **Sheets** (`Sheet`) rise from the foot on a phone and are a centred panel from
  768. One plank commits. A sheet about the plant itself opens on its wall
  (`SceneWall`), above the form on a phone and beside it from 768. Its rows have
  the name left and the value right (`formRows.tsx`); a room and a variegation
  are chosen by looking (`pickers.tsx`).
- **Settings** is an index that says what each thing is set to. Every part has
  its own address, `#settings/places`.

## Do's and Don'ts

### Do
- **Do** give every action on a plant a thing on its shelf.
- **Do** say it in words a person would use: "3 days late", not "17 / 14".
- **Do** keep a name plate under its own pot, with room for the whole name.
- **Do** put the plant's own name wherever the plant is.
- **Do** say in words what a rosette is for.

### Don't
- **Don't** use red, or blue for water.
- **Don't** put a filled or outlined button on or beside a plant.
- **Don't** put a photograph in a list.
- **Don't** show a milestone that is still to be reached as a goal.
- **Don't** give two choices on one line the same weight.
- **Don't** pass utility classes to change how a component looks. `className` is
  for placement; `cn` joins and does not merge.
