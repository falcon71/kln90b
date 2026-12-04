# CLAUDE.md of kln89

Read the root [CLAUDE.md](../CLAUDE.md) first: the monorepo rules, the commands and what goes into the shared core.

## What this is

A simulation of the Bendix/King **KLN 89B with ORS 02** for Microsoft Flight Simulator 2024. It is at its very
beginning: a hello world that shows one static screen in the unit's dot matrix font and prints the H events it
receives to the console. It exists to prove the project structure and the look of the display.

**[docs/roadmap.md](docs/roadmap.md) is the plan from here to the first release:** the sessions, their order, what
each one builds, and what the first release holds. Read the block of your session before you start, and bring the
roadmap up to date when you close. It is a living document until its last session, the final review, is done; then
it is filed as a dated plan and no longer updated. What must be known beyond that belongs in this file or in a
document of `docs/`, not only in the roadmap.

## The target

- **The KLN 89B, ORS 02.** Not the VFR-only KLN 89, and not ORS 01. Where the Pilot's Guide describes ORS 01 and
  ORS 02 differently, ORS 02 holds; where it describes the KLN 89 and the KLN 89B differently, the KLN 89B holds.
- The spec is the *KLN 89/89B Pilot's Guide* (006-08786-0000) and the KLN 89 trainer, whose dated checks are in
  [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md). Page numbers in comments (`3-12`) refer to this
  guide. The trainer has known limits, recorded with the checks; its VNAV is not reliable.
- The goal is faithful emulation, as for the KLN 90B. **The KLN 90B is not the spec for the KLN 89:** the units share
  much, but an assumption carried over from the KLN 90B needs its own evidence in the KLN 89 guide or the trainer.
- **No take-home mode** (4-48), neither its warning page nor the speed and heading fields of SET 1. The KLN 90B
  needed it only while there was no aircraft to fly it in.
- **From the KLN 90B, beyond the guide:** keyboard input, the EFB import and export of the route, the mirror of FPL 0
  in the sim's flight planner, hot swapping, and fast GPS acquisition on a page of fictitious settings.
- **The failure system of the KLN 90B comes after the first release.** Engine code in the core keeps its failure
  hooks; until then the KLN 89 passes in a source in which nothing fails.

## How it is developed

- Work forks from the branch `kln89` and merges back into it.
- **The work follows [docs/roadmap.md](docs/roadmap.md),** one session per block. Its section "How a session runs"
  has the steps of a session, from the reading to the close.
- **The KLN 89's code roughly follows the code structure of the KLN 90B:** the same folders, the same kinds of
  classes with matching names (`KLN89BCore`, `MainPage`, `PageTreeController`, `CursorController`, `Nav1Page`), and
  the same wiring between them. This is for development speed and for maintenance: whoever knows one unit finds
  their way in the other, and a fix in one is easy to carry to the other. Leave the KLN 90B's structure only where
  the units are truly different in an area, so that its structure would not fit (one page area instead of two half
  pages, for example), and say in the design why.
- Take from the KLN 90B what the KLN 89 needs, when it needs it, by the rules of the root file: move it to `klncore`
  when it is the same or nearly the same in both units, otherwise subclass, pass a strategy, or copy the class here
  and change it.
- **A session brainstorms its design with the maintainer first,** and may check the KLN 89 trainer at its start.
  **Check the trainer only when there is a need:** when the Pilot's Guide and the trainer record leave open what the
  unit does, not to confirm what they already say. The roadmap lists what the trainer cannot show.
- **The trainer during a session.** The maintainer keeps the virtual machine and the trainer open while a session
  works, so an agent can be sent for a quick check at any time. Agents have the maintainer's standing permission to
  start, use and stop the KLN 89 trainer at will. They never start or stop the virtual machine. A check adds a dated
  block to [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md).
- The KLN 89 has no test harness of its own yet. The KLN 90B's harness (`kln90b/test/harness/`) moves to
  `klncore/testing/` piece by piece as the KLN 89 needs it; the sim fakes are already there.

## Bugs while the roadmap is open

Much of the KLN 89 is new at any time during its development, so its bugs are not handled as the root file says.
**No GitHub issue is created for a KLN 89 bug while [docs/roadmap.md](docs/roadmap.md) is open:**

- **A bug that is cheap to fix is fixed on the side,** in the session that finds it.
- **Any other real bug is entered in the roadmap,** in "Left for later" under "Known bugs of the KLN 89".
- **A minor correction of a document or a nitpick is not a bug.** Fix it on the side, and do not list it.

These rules hold only for the KLN 89, and only until the roadmap is done. From then on its bugs go to GitHub issues,
as the root file says, and this section is removed. **The rules for the KLN 90B are unchanged:** a bug found in the
KLN 90B, also one in core code that the KLN 90B runs, goes to a GitHub issue and is not fixed on the side.

## The display and its font

Read **[docs/font.md](docs/font.md)** before you touch the screen, a glyph or the stylesheet. In brief:

- The display is a dot matrix: 23 cells by 4 text rows, a cell is 7 dot columns by 9 dot rows, and the page bar lies
  below the text rows. The screen is DOM text in `<pre>` rows (`src/Screen.ts`); **a lit dot is an ellipse of its own
  in the font**, and `KLN89B.scss` makes the dots glow.
- **`font/matrix.glyphs` and `font/map.glyphs` are the only source of the glyphs.** The build writes the font files
  from them (`tools/font/`); no font file is committed.
- **A glyph's picture changes only on evidence, and the evidence is written in its header:** a photo of a real unit
  beats the KLN 89 trainer, which beats the figures of the Pilot's Guide. The guide's figures are not exact.
- After a change of a glyph, run `npm run font:sheet`: it draws `docs/font-glyphs.svg` again, and a test fails until
  it is run.
- One character is one cell. A glyph of two cells has two characters, and special glyphs have named code points
  (docs/font.md lists them).
- The size of a dot in pixels is in three places, `KLN89B.scss`, `src/Screen.ts` and `tools/font/font.mts`, and a
  test holds them together. Keep the dots on whole pixels: a dot that falls between pixels blurs.
- **The look can only be judged in the sim.** Coherent GT draws the dots of the font and the glow (the maintainer's
  check of 2026-12-04), but softer than Chromium: a blur in the filter ran the dots together there, so the glow has
  none. After a change of the stylesheet or the dot outline, ask the maintainer for a screenshot of the popped-out
  panel.

## Temporary: borrowed from the KLN 90B

There is no aircraft with a KLN 89 yet. So that the maintainer can load and operate the unit in an aircraft built
for the KLN 90B, the unit borrows what such an aircraft refers to:

- **The package content.** The community folder is `falcon71-kln89`, but inside it the instrument has the KLN 90B's
  path and file names (`…/NavSystems/GPS/KLN90B/KLN90B.html`, `KLN90B.js`). Only one of the two packages can be in
  the Community folder at a time.
- **The H events.** `src/HEvents.ts` has one constant per control of the KLN 89B, named for the KLN 89B, and each
  holds a KLN 90B event string. The single knob pair and the CRSR button are the KLN 90B's right ones. OBS is on
  `KLN90B_LeftLargeKnob_Left` and NRST on `KLN90B_LeftLargeKnob_Right`.
- **The names in the sim** (`src/BorrowedIdentity.ts`): the custom element `kln-90b` and the template id `KLN90B`.
  Many aircraft do not load the unit's template file but bring a bridge page of their own (the KLN 90B wiki, "Hot
  Swapping and Package Detection"). It holds the template itself, loads only `KLN90B.js` and expects that script to
  register `kln-90b`.
- **For that bridge page:** `Assets/gps_ephemeris.json`, an empty object, because the bridge page takes this file as
  the sign that the package is installed and shows "package not found" without it; and the unit's stylesheet is built
  as `KLN90B.css`, the name the bridge page links (`tools/packageFiles.mts` has the borrowed folder and file names of
  the build).
- **The panel.** The aircraft's panel has the size of the KLN 90B's screen, 860 by 388 pixels. The KLN 89B's display
  has another shape, so it sits in the middle of the panel at 5 by 6 pixels per dot and is not stretched: a
  stretched dot is an oval. The panel size and the dot size are variables of `KLN89B.scss`.

Once there is a KLN 89 aircraft, the event strings in `HEvents.ts`, the names in `BorrowedIdentity.ts` and
`tools/packageFiles.mts`, the folder and file names in `resources/`, and the panel size and the dot size change, the
ephemeris file goes, and nothing else should have to. So:

- **Code uses the constants of `HEvents.ts`, never an event string.**
- **Code uses the constants of `BorrowedIdentity.ts`, never the names.**
- **Everything the aircraft does not refer to is the KLN 89's own from the start:** class names, console output, and
  every id the unit will register in the sim (a flight planner id, LVars of its own).
- **Its own storage.** The KLN 89 never reads or writes a storage key, a setting or a saved flight plan of the
  KLN 90B. Every key the KLN 89 saves starts with `KLN89B.`; the KLN 90B's keys start with the aircraft's ATC model.
  A pilot can swap one unit for the other in the same aircraft model, and the KLN 90B data must survive that.

## No public contract yet

Nothing here is stable until an aircraft uses it: H events, LVars, panel.xml keys and saved data may all still
change. That ends with the first release; from then on the rules of the KLN 90B's public contract apply here too.
