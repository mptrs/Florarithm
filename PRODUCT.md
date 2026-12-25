# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The builder themself (and possibly a partner sharing the same household), tending a personal collection of houseplants. Used in the moment of watering or caring for a plant, standing in front of the pot with a phone in hand. Not built or positioned for other households to adopt as a product.

## Product Purpose

A plant logbook you open by tapping an NFC tag stuck to the pot. It exists so that logging care (watering, fertilizing, repotting, new leaves, blooming, notes) is as close to zero-friction as possible — tap the tag, tap the watering can, done, with no confirmation step. A watering just given is taken back with the Undo that stands where the can stood; any other wrong entry is corrected or removed on the row it is written on. Success is a complete, trustworthy history of each plant's care without the app ever feeling like a chore to update.

## Positioning

Most plant-care apps push notifications and try to predict when a plant needs water next. Florarithm deliberately does not: watering happens on fixed days regardless of the plant, so a prediction would just be echoing the user's own calendar back at them. Instead it shows the historical average interval and its spread, looking backward only; where Today says a plant comes up "in 3", that is the days left to the user's own usual gap, not a forecast of the plant's need. The other differentiator is the physical trigger — an NFC tag on the pot opens straight to that plant's page, no search, no account, no server.

## Operating Context

- Physical NFC tags stuck to pots, each encoding a URL like `…/Florarithm/#p=MON-8F3A` that opens directly to that plant.
- Used standing near the plant, one-handed, phone in the other hand — hence one-tap logging with no confirmation dialogs.
- Runs as a static web app (GitHub Pages), phone as the primary surface and desktop as a secondary one (same markup, breakpoint-driven layout).
- No account and no server. Data lives on-device (IndexedDB); from M2 onward, a private GitHub repo syncs two devices for the same person.
- Backup is a single JSON file shared out via the OS share sheet (e.g. into iCloud Drive on iOS).
- Tags are written externally via NFC Tools; the app can only read NFC (via the URL), not write it, since Web NFC write support is Chrome/Android only.

## Capabilities and Constraints

- Logs watering, fertilizing, repotting (updates the plant's pot/medium), new leaves, blooming, and free-form notes.
- Settling in: fixed few-week schedules with a due list on Today — hardening off a plant from tissue culture, watering from the top after a move into pon, and a quarantine that is a place rather than a status.
- Wishlist entries live in the same table as owned plants; "I have it now" flips a flag and preserves code/name/date.
- Family lineage: cuttings and corms point at a parent plant; a name generator continues the line (Fluweel, Fluweel II, Fluweel III) so the family tree reads without a diagram.
- Milestones are read out of the log and never stored: round numbers, firsts and whole years, each won by the plant that reached it and shown as a rosette. Records can change hands; coming up lists anniversaries only. No goals, no counting down, nothing to unlock. One that has just been reached is said in a toast; Today shows none.
- Events are append-only (soft-deleted via a `deleted` flag, never removed) so multi-device sync can merge by union safely.
- No derived values are ever stored — days since watering, average rhythm, leaves this year, collection value are all computed at render time from the event log, to avoid the log and a cached value disagreeing.
- A wrong entry is corrected in place: press a history row to open the entry, and change or remove it there. Removing leaves a tombstone, which survives a reload and merges correctly with another device; Undo in the toast writes the entry back as a copy under a new id.
- Photographs are attached to log entries rather than kept as a gallery of their own, capped at a 1600px JPEG, stored in their own IndexedDB store and synced as one file per event.
- Four runtime dependencies: React, ReactDOM, `idb` and `qrcode-generator`.
- Roadmap: M1 (done) single device; M2 (done) private-repo sync; M3 (done) photos + QR fallback for a dead sticker; M4 (under way) multi-generation family tree (done), a collection-wide reminder for the predatory-mite sachets (done), milestones on each plant and for the collection (done), per-plant pest tracking with repeat treatments (still to come).

## Brand Commitments

Name: Florarithm. Voice is dry, precise, and understated rather than cheerful or gamified — e.g. "always an undo," "the day the sticker gives up." No decorative copy beyond what's functionally true. A rosette is the one celebration there is, and it states a fact: which plant, what for, and when.

## Evidence on Hand

- Live app: https://mptrs.github.io/Florarithm/
- README.md documents the full feature set, architecture, and conventions in detail.
- `DESIGN.md` is the design system of record, derived from the shipped code (`src/styles.css` for tokens, `src/ui/` for components). Design canvases under `design/` are a historical record of how each screen was arrived at, not a spec — where they and the code disagree, the code is right. The exception is `design/system/`: a script that draws the living design system page from the code itself.
- No user testimonials, benchmarks, or third-party evidence exist or should be fabricated — this is a personal project with one (or two) real users.

## Product Principles

- Frictionless logging beats complete logging: one tap, no confirmation, and a correction made on the row where the mistake is visible instead of "are you sure?".
- Show history, don't predict it — the app reflects the user's own fixed watering schedule back at them rather than guessing.
- No derived state is ever the source of truth; the event log is, always.
- No account, no server, no dependency the user didn't choose — data stays on-device with an opt-in private sync.
- One app serves phone, tablet and desktop. Layout goes by breakpoint; only Today and Settings, where the two layouts are different trees, ask for the width in code.

## Accessibility & Inclusion

No specific accessibility requirement has been established beyond the general practices already in code: 44px minimum touch targets for anything that writes data (filter chips the one documented exception at 36px), 16px+ inputs to avoid iOS zoom, token-driven colour by day and in the evening, following the device, a visible `leaf` focus ring on every control, and `prefers-reduced-motion` honoured throughout — no state ever depends on movement to read. A history row is one button, for a finger and a keyboard alike.
