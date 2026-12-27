# CLAUDE.md of kln89

Read the root [CLAUDE.md](../CLAUDE.md) first: the monorepo rules, the commands and what goes into the shared core.

## What this is

A simulation of the Bendix/King **KLN 89B with ORS 02** for Microsoft Flight Simulator 2024, in development. Every
page of the page tree is built and the unit navigates, flies flight plans, SIDs, STARs and approaches, and drives the
outputs the real unit has. It runs under the KLN 90B's identity for now (below, "Temporary").

**This file holds the rules. What the unit does and how it is wired is in reference files; read the one for your area
before you work in it:**

| Read | Before you |
|---|---|
| [docs/features.md](docs/features.md) | change or rely on a behavior: what every page and function does, with the guide's pages |
| [docs/decisions.md](docs/decisions.md) | change what the unit does where a source is unclear, missing or deliberately not followed: every ruling of the maintainer with its reason |
| [docs/architecture-brief.md](docs/architecture-brief.md) | touch the boot, the power, the ticks, the outputs, a page, a control or the settings: the wiring in one pass, by area |
| [docs/architecture.md](docs/architecture.md) | need the full detail of an area the brief names |
| [docs/testing.md](docs/testing.md) | write a test: the stages and what the harness offers |
| [docs/font.md](docs/font.md) | touch the screen, a glyph or the stylesheet |
| [docs/borrowed-identity.md](docs/borrowed-identity.md) | touch a name an aircraft refers to: package paths, H events, LVars, the custom element |
| [docs/aircraft-interface.md](docs/aircraft-interface.md) | change an H event, an LVar, a SimVar the unit writes or a `panel.xml` key; keep it true to the code |
| [docs/roadmap.md](docs/roadmap.md) | start or close a session: its block, "How a session runs" and "Left for later" |

A change of behavior, wiring or a decision is written into its reference file in the same commit.

## The target

[docs/decisions.md](docs/decisions.md) has this section in full, with every deliberate departure. In short:

- **The KLN 89B, ORS 02.** Not the VFR-only KLN 89, and not ORS 01.
- The spec is the *KLN 89/89B Pilot's Guide* (006-08786-0000) and the KLN 89 trainer, whose dated checks are in
  [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md). Page numbers in comments (`3-12`) refer to this
  guide; `IM 2-68` is the Installation Manual.
- The goal is faithful emulation. **The KLN 90B is not the spec for the KLN 89:** an assumption carried over from it
  needs its own evidence in the KLN 89 guide or the trainer.
- **Which source wins:** a real unit (photo, video) beats the trainer, the trainer beats the guide, and the trainer's
  program `Kln89.exe` is the source of every message and scratchpad text. Rev 3 and Rev 4 of the guide differ in
  places; find out which software a figure shows and build ORS 02.
- **What the sim's navdata lacks stays blank,** never filled with a text of our own.
- **What the trainer keeps over a relaunch is a user setting;** what it resets is volatile.
- **Left out on purpose:** the search by name, the take-home mode, the failure system (after the first release) and
  the messages only a failure raises. The Data Base page says `INTERNATIONAL`.
- **From the KLN 90B, beyond the guide:** keyboard input, the EFB route, the mirror of FPL 0 in the sim's flight
  planner, hot swapping, fast GPS acquisition, temporary waypoints of an EFB route.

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
- **A session brainstorms its design with the maintainer first.** **What the Pilot's Guide and the trainer record
  leave open is checked in the KLN 89 trainer first,** before the design builds on it and before it is put to the
  maintainer as a question (the maintainer, 2026-12-18). The trainer is not asked to confirm what they already say.
  The roadmap lists what the trainer cannot show.
- **The trainer during a session.** The trainer runs on the maintainer's PC, and agents start, use and stop it at any
  time, without asking. The virtual machine it ran in until 2026-12-18 is only a backup: the maintainer no longer
  keeps it open, every use of it needs the maintainer's permission first, and agents never start or stop it. The
  root CLAUDE.md has these rules in full, with those for the trainer's data base. A check adds a dated
  block to [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md), and keeps its screenshots out of the
  repository (the root CLAUDE.md).
- **Tests** run with Vitest in the stages `unit` (Node, `test/unit/`), `render` (happy-dom, `test/render/`, reads
  the 23 by 4 screen) and `flight` (happy-dom, `test/flight/`, an aircraft flown over minutes of simulated time). A
  behavior gets its test at the cheapest stage that can see it. [docs/testing.md](docs/testing.md) has the harness:
  how to boot a unit (`poweredUnit()`, `poweredUnitWithoutFix()`, `startedUnit()`), the test databases and worlds,
  and the screen reader. Use what is there before you build a facility or a boot of your own.

## Architecture in ten lines

[docs/architecture-brief.md](docs/architecture-brief.md) has the wiring by area. To find your way:

- `KLN89B.tsx` (a thin `BaseInstrument`) creates `KLN89BCore`, whose `init()` parses `panel.xml`, builds
  everything and publishes `propsReady` with **`PageProps`** (`src/pages/Page.tsx`), the one services bag every page
  and control receives.
- The core's `TickController` runs the display at 250 ms (every fourth tick is the dark phase of a flash), the
  calculations at 1 s through an ordered list of tickables (`InputsTick` first, the message handler last), and the
  signal output at 16 Hz. They run only while the unit is powered and not disabled for hot swapping.
- Input: H event → `KLN89B.onInteractionEvent` → `KLN89BCore` → `PageManager` → `MainPage`, which keeps a page
  stack for the page area and an overlay stack for full-screen pages.
- `PageTrees.ts` has the one tree of page types; `PageTreeController` walks it. Every slot is a class of its own.
  Pages are `FourLinePage` (16 by 4) or `FullScreenPage` (23 by 4); `CursorController` finds their fields.
- The navigation engine, the receiver, the flight plan store, the procedures and the EFB code are the core's
  (`@klncore/…`); the unit passes its sizes, texts and ports.
- Outputs go through `KLN89BNavOutputs` and the ports of `Interconnect`, each write naming its pin and its IM page
  or saying that it is fictional.
- The aircraft configuration is read from the `panel.xml` instrument named `KLN89`
  (`src/settings/KLN89BPlaneSettings.ts`); [cfg/panel.xml](cfg/panel.xml) is the sample, which a test holds. The
  LVars' names are built from its `LVarPrefix` and the flight planner's id is its `FlightPlannerId` (#578): code
  reads them from the plane settings (`lvars`, `flightPlannerId`).

## Conventions

These hold beyond the roadmap.

- **DOM changes happen only inside display ticks** (`tick(blink)`, `redraw()`); input handlers only change state, and
  the next tick draws it. The three exceptions: `PageContainer` swaps the full page (`NullPage`, `PowerOnPage`,
  `MainPage`) at once, because a power-off stops the ticks; the two error pages show at once; and the start-up: the
  Power-On page draws its steps from a timer of its own, because its times of 410 ms do not fit the display tick, and
  `MainPage` renders its first overlay, the Self Test page, at once with the frame hidden, so that no frame shows
  before it.
- **State that survives a page change lives in the volatile memory** (`props.memory`, `data/VolatileMemory.ts`), which
  a power-on resets in place. State the unit keeps over a power cycle is a user setting. Engine state that moves to
  the core follows the pattern in docs/architecture.md (Core 6) and `klncore/CLAUDE.md`.
- **A message's `isConditionValid()` is pure and cheap.** The status column calls it for every listed message in every
  display tick, so that the `M` goes off at once after the message page was read (the trainer, 2026-12-06; a ruling of
  session 8b). A condition that computes, searches or changes state there runs at 4 Hz: a lasting message whose
  condition is costly, as the KLN 90B's messages over a `SustainedCondition`, computes it in a calculation tick and
  answers from a flag.
- **Storage:** every key the unit reads or writes starts with `KLN89.`, and the saved formats are its own.
  `test/render/Storage.test.ts` holds that the KLN 90B's data of the same aircraft stays untouched; each session that
  saves something adds its case.
- **Settings:** code in the core reads the settings of the core's type, `CoreUserSettingsTypes`
  (`klncore/src/settings/CoreUserSettings.ts`). `KLN89BUserSettingsTypes` includes it, and `KLN89BUserSettings`
  defines the settings with their defaults. The unit passes its settings to a core class through a variable typed as
  the SDK's `UserSettingManager<KLN89BUserSettingsTypes>`, because a direct assignment of the class fails on
  `tryGetSetting`.
- **Failure hooks:** a core class takes what can fail from the unit; the KLN 89 passes a source in which nothing
  fails (`batteryFailed: () => false`, `NO_RECEIVER_FAILURES` for the receiver) until its failure system comes after
  the first release.
- **The screen:** every piece of text stands in an element with `data-row` and `data-column` of its first cell.
  Nothing covers: two visible elements never share a cell, and whoever shows something else in a cell hides what is
  there. Hiding is by `d-none` only. An element carries at most one font class (`inverted`, `underlined`,
  `underline-only`), and flashing changes classes on the dark tick, never the text. The screen reader of the
  tests throws on a break of these rules.
- **Special glyph characters are written as `\u` escapes** in source and tests. An edit or write tool may turn an escape
  into the character itself (an edit helper in Python does, unless the backslash is doubled, and the Write tool did
  in session 15); do not trust it, and check after an edit with a search for non-ASCII characters. `grep -P` fails
  in Git Bash's locale on this machine and finds nothing, so search with Node: a few lines that walk `src/` and
  `test/` and print every line of a `.ts` or `.tsx` file with a character above U+007F.
- **The cursor's look depends on the kind of field, not on the page** (`controls/FieldLook.ts`, the trainer): a prompt
  (`Button`) goes dark as a whole on the dark tick, its underline too; a data field (an editor, a select, a cyclic
  field) keeps its underline lit while its characters go dark, on a page of the page area as on a full-screen page.
  A prompt in the page area does the same (the trainer, 2026-12-07: `Use?`, `Delete FPL?`, `Del XXXXX ?`,
  `Continue?`).
- **Text and units:** the unit's text is its own: mixed case, its own abbreviations, prompts and number formats. A
  text carried over from the KLN 90B needs its evidence in the KLN 89 guide or the trainer. Every display and editor
  of a value with a unit takes the unit from SET 8 (3-58, ORS 02) from the day it is written, through
  `props.unitFormat` (`data/UnitFormat.ts`), never from a setting read on its own.

## Bugs while the roadmap is open

Much of the KLN 89 is new at any time during its development, so its bugs are not handled as the root file says.
**No GitHub issue is created for a KLN 89 bug while [docs/roadmap.md](docs/roadmap.md) is open:**

- **A bug that is cheap to fix is fixed on the side,** in the session that finds it.
- **Any other real bug is entered in the roadmap,** in "Left for later" under "Known bugs of the KLN 89".
- **A minor correction of a document or a nitpick is not a bug.** Fix it on the side, and do not list it.

These rules hold only for the KLN 89, and only until the roadmap is done. From then on its bugs go to GitHub issues,
as the root file says, and this section is removed. **The rules for the KLN 90B are unchanged:** a bug found in the
KLN 90B, also one in core code that the KLN 90B runs, goes to a GitHub issue and is not fixed on the side.

**Every GitHub issue names its unit** by the label `KLN 89` or `KLN 90B`, or both for core code both units run (the
root file, "Bugs go to GitHub issues"). That holds already now for any issue that concerns the KLN 89, whatever its
kind, so that the issues are in order when the KLN 89's bugs go there.

## The display and its font

Read **[docs/font.md](docs/font.md)** before you touch the screen, a glyph or the stylesheet;
[docs/architecture-brief.md](docs/architecture-brief.md), "The display and its font", has the summary. What must not
be broken:

- The display is a dot matrix of 23 cells by 4 text rows, DOM text in `<pre>` rows; a lit dot is a round dot of its
  own in the font, on a square pitch. **It has no backdrop and draws only what is lit,** because the sim takes every
  pixel as emitted light. A test holds the list of everything the display's rules paint.
- **The brightness dims the lit layer `.glow` only,** never the instrument or the root.
- **`font/matrix.glyphs` and `font/map.glyphs` are the only source of the glyphs;** no font file is committed. A
  glyph's picture changes only on evidence, written in its header. After a change run `npm run font:sheet`.
- NAV 4's map is a grid of lit pixels painted on a canvas, never `fillText`.
- The size of a dot is in three places, which a test holds together. Keep the dots on whole pixels.
- **The look can only be judged in the sim:** after a change of the stylesheet or the dot outline, ask the maintainer
  for a screenshot of the popped-out panel.

## Temporary: borrowed from the KLN 90B

There is no aircraft with a KLN 89 yet, so the unit borrows what an aircraft built for the KLN 90B refers to: the
package's paths and file names, the H events, the custom element and template id, the LVar names and the panel size.
**The first version is released with this identity** (the maintainer, 2026-12-12); the change to the unit's own is a
GitHub issue. [docs/borrowed-identity.md](docs/borrowed-identity.md) lists every borrowed name, why it is borrowed and
what changes later. The rules:

- **Code uses the constants of `HEvents.ts`, never an event string.**
- **Code uses the constants of `BorrowedIdentity.ts` and the names of `LVars.ts`, never a literal.** Every LVar name
  is built in `LVars.ts` from the prefix of `panel.xml`. The unit reads or writes no setting of the KLN 90B.
- **Not borrowed: the identity `KLN89`,** without the B: the `panel.xml` instrument name, the storage prefix
  `KLN89.<ATC MODEL>.profile_1`, the internal events `KLN89_Internal_*` and the flight planner id `kln89`. File and
  class names keep `KLN89B`.
- **Everything the aircraft does not refer to is the KLN 89's own from the start:** class names, console output, and
  every id the unit registers in the sim.
- **Its own storage.** Every key the KLN 89 saves starts with `KLN89.`; it never reads or writes a key, a setting or
  a saved flight plan of the KLN 90B. A pilot can swap one unit for the other in the same aircraft model, and the
  KLN 90B's data must survive that.
- Only one of the two packages can be in the Community folder at a time.

## No public contract yet

Nothing here is stable until an aircraft uses it: H events, LVars, panel.xml keys and saved data may all still
change. That ends with the first release; from then on the rules of the KLN 90B's public contract apply here too.
