# Florarithm

A plant logbook you open by tapping the tag on the pot. Stick an NFC tag on a
plant, hold your phone against it, and the app opens on that plant, ready to
log a watering.

Live at **https://mptrs.github.io/Florarithm/**

Everything lives on your own device. There is no account, no server and no
database; a private GitHub repository can keep a copy in sync if you want one.

<p>
  <img src="docs/screenshots/phone-today.png" alt="Today on a phone" width="240">
  <img src="docs/screenshots/phone-plant.png" alt="A plant page on a phone" width="240">
  <img src="docs/screenshots/phone-collection.png" alt="The collection on a phone" width="240">
</p>

<img src="docs/screenshots/desktop-today.png" alt="Today on a desktop" width="760">

## What it does

- **Today.** Who needs water, room by room, standing on a shelf. A plant comes
  onto it when its own usual gap between waterings is up. Press the plant to
  water it, or the can to water the room. Other jobs are a line under it:
  cachepots to empty the day after a soil plant was watered, plants settling
  in, and the predatory-mite sachets.
- **Every plant is drawn.** The drawing follows from the species, the cultivar
  and the variegation, and can be changed by hand. Real photographs hang framed
  on the plant's own page.
- **A tag opens the plant.** The sticker carries `…/Florarithm/#p=MON-8F3A`,
  which lands on that plant with the watering can in reach. One tap waters it, with
  fertiliser, because that is how every watering goes. Every plant page also
  carries a QR code for the day the sticker gives up.
- **A log, not a form.** Watering, repotting (which updates the pot, medium
  and system of the plant itself), new leaves, blooming, notes and
  photographs, each of them datable. Press a wrong entry to change or
  remove it; the toast has an Undo.
- **No edit screen.** Press a part of a plant's page and just that part opens
  in a sheet. New starts with one search over your own plants and iNaturalist,
  then asks only its name and its room.
- **The collection reads by genus.** Search is the only control: type a name,
  or pick a place, genus or system as a tag. Inside a genus the epithet leads,
  so a cross and the cultivar selected out of it land next to each other.
- **Family.** Cuttings and divisions point at their parent, and names continue
  the line: Fluweel, Fluweel II, Fluweel III.
- **Settling in.** A few weeks of different care on a fixed schedule:
  hardening off a plant from tissue culture, the first weeks in pon, or a
  stay in quarantine.
- **Wishlist.** Plants you want hang in a rack of seed packets, in the order you
  want them. They sit in the same table as plants you have; "I have it now"
  flips one flag.
- **Milestones.** The 50th plant, the first bloom, the 1,000th watering: each is
  a rosette beside the plant that reached it, and none makes way for a later
  one. They are read straight out of the log, with nothing to unlock. The page
  also has the records and the coming anniversaries. A plant's own page shows
  how many whole years it is here, and a watering or a leaf that is a milestone
  is said when you log it.
- **Sync and backup.** A private GitHub repository, reached with a
  fine-grained token, keeps the data and photographs. A single JSON export goes
  through the share sheet into Files.

<img src="docs/screenshots/desktop-milestones.png" alt="Milestones on a desktop" width="760">

<img src="docs/screenshots/desktop-wishlist.png" alt="The wishlist on a desktop" width="760">

What it deliberately does **not** do is predict when a plant needs water. It
shows each plant's own rhythm, looking backwards, and stops there.

<img src="docs/screenshots/desktop-plant.png" alt="A plant page on a desktop" width="760">

## Running it

```bash
npm install
npm run dev        # http://localhost:5173/Florarithm/
npm run build      # typecheck, then a static build into dist/
npm test           # Playwright: logic, then the app on WebKit and Chromium
```

Pushing to `main` runs the tests and, if they pass, deploys to GitHub Pages.

### Releases

Every deploy is a release. The workflow raises the version itself, from the
last release and what was merged since (`scripts/next-version.sh`):

- **patch**: the branch starts with `fix/`, `docs/` or `chore/`.
- **minor**: any other branch.
- **major**: the pull request has the label `major`. For when data or backups
  from before no longer carry over by themselves.

After the deploy it makes the tag and a GitHub release, with the merged pull
requests as its notes. The running version is shown at the foot of Settings.

## How it is put together

```
src/
  lib/         pure helpers: plant codes, hash routing, dates, images, names
  data/        the model, IndexedDB, the store, selectors, milestones, sync and
               backup
  art/         the plants: which drawing a record gets, and how it is drawn;
               the rosettes
  ui/          the design system as components (see DESIGN.md)
  layout/      the shell: tab bar on a phone, a rail on a desktop
  screens/     one file per screen
```

Dependencies run one way: `screens` use `ui`, `data` and `lib`; `ui` uses
`lib`; `lib` uses nothing. Runtime dependencies are React, `idb` and
`qrcode-generator`.

### Conventions

- **Never store a derived value.** Days since water, rhythm, leaves this year:
  all of it is computed at render time, in `selectors.ts` and, for what there is
  to be proud of, `milestones.ts`.
- **Events are append-only.** Deleting one sets `deleted: true`, so a sync
  merge cannot bring it back.
- **Colour, type, spacing and motion come from tokens.** `src/styles.css`
  clears Tailwind's stock palette; every colour is a token like `bg-wood`.
  `src/night.css` holds their values for the evening, which follows the device.
  `DESIGN.md` is the full system.
- **Components choose their look with variant props.** `className` is for
  placement only. See `lib/cn.ts`.
- **Layout goes by breakpoint.** Only Today and Settings ask for the width in
  code (`lib/media.ts`), because there the two layouts are different trees.
- **Anything that writes data is at least 44px tall**, and inputs never go
  below 16px, or Safari zooms in on focus.

## Writing a tag

1. Add the plant. It gets a code like `MON-8F3A`.
2. On the plant page, open the tag and copy its link.
3. Paste it into NFC Tools and write the sticker.
4. Write the code on the pot in marker too, and print the QR code alongside
   it. Both outlast the sticker.

The app cannot write tags itself: that needs Web NFC, which only exists in
Chrome on Android. Reading works everywhere, because the tag just holds a URL.
