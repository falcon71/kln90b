# KLN 89B roadmap

The plan that takes the KLN 89B from its hello world to the first release. It names the sessions, their order, what
each one builds and what it needs from the sessions before it. It is a living document: a session marks its block as
done, writes down what it left for a later block, and corrects the plan where it turned out wrong.

**It lives until the final review (session 23) is done.** Then it is moved to `docs/superpowers/plans/` as a dated
document and never updated again, and GitHub issues take over. So nothing that must still be known after that may
live only here: it goes to CLAUDE.md or to a document in `docs/`.

Written on 2026-12-04 on the branch `kln89-roadmap`. The scope of the first release and the final review session are
the maintainer's decisions of that day; the order follows the order in which the maintainer built the KLN 90B.

Read [CLAUDE.md](../CLAUDE.md) of this project first. Page numbers like `3-12` are pages of the *KLN 89/89B Pilot's
Guide* (006-08786-0000). A file named without a project (`NavCalculator.ts`) is a file of the KLN 90B in
`kln90b/src/`.

## The first release

**In the first release:**

- Everything the Pilot's Guide describes for the KLN 89B with ORS 02, as far as a sim can offer it: the operation of
  chapters 3 to 5, the messages of appendices B and C, the database contents of chapter 2 with the abbreviations of
  appendix D, and what the configuration module of 1-2 permits or disables.
- What the KLN 90B has and the guide does not describe: **keyboard input**, the **EFB import and export** of the
  route, the **mirror of FPL 0 in the sim's flight planner**, **hot swapping**, and **fast GPS acquisition** on a page
  of fictitious settings like the KLN 90B's.
- The outputs an aircraft needs to fly with the unit: the GPS SimVars, the deviation, flag and TO/FROM signals, the
  RMI bearing and the annunciators. No roll steering: the KLN 89 has no ARINC 429, and an autopilot couples to it on
  the analog deviation (1-1; the maintainer, 2026-12-07, session 9).
- What a sim needs and a real unit does not: a unit that is ready at once when the flight starts with the engine
  running (sessions 2 and 3).

**Not in the first release:**

- **The failure system** of the KLN 90B (failures by MTBF, jamming and spoofing, the FLR pages). It follows after the
  first release. "Failure hooks" below says what this means for code that moves to the core.

**Not planned at all:**

- The VFR-only KLN 89 and ORS 01 (see CLAUDE.md).
- **Take-home mode** (4-48): neither its warning page nor the speed and heading fields of SET 1. The KLN 90B needed
  it only while there was no aircraft to fly it in; the KLN 89 has the test suite and an aircraft with the KLN 90B's
  bezel (the maintainer, 2026-12-04).

A session that finds a part of the guide a sim cannot offer (the data loader of SET 3, for example) decides with the
maintainer how far the unit shows it, and writes the decision into its design.

## Why this order

Three orders were possible:

1. **The order of the Pilot's Guide,** as the KLN 90B was built: turn-on, waypoint pages, navigation and Direct To,
   flight plans, the auxiliary pages, then approaches and procedures. Every session ends with pages the maintainer
   can operate, and the guide is read once from front to back. **Chosen** by the maintainer.
2. *The engine first:* move GPS, navigation, flight plans and navdata to the core in a few large sessions, then build
   all pages. Rejected: it moves code in advance, which the root CLAUDE.md forbids, and for weeks nothing can be seen
   or checked in the sim.
3. *A thin slice to a flyable unit first* (Direct To and NAV 1 with outputs), then everything else. Rejected: the
   slice would need a throwaway frame, data entry and waypoint confirmation, and all three would be built twice.

The chosen order has four deliberate departures from the guide's page order:

- **A frame session comes first.** No turn-on page can be built before the boot, the ticks, the screen frame, the
  input path and a test harness for the screen exist.
- **The GPS receiver comes right after turn-on,** with OTH 1 and OTH 2, although these are auxiliary pages. Every
  waypoint page shows a bearing and a distance from the present position, so the position is needed early, and the
  two pages are how the receiver is seen.
- **The NAV 4 map comes after the flight plans.** It draws FPL 0, so before the flight plans it could only be built
  half.
- **A SET page is built with the function it configures** (SET 6 with the nearest lists, SET 9 with the altitude
  alert). "Where each page is built" at the end has the full list.

## What holds in every session

- **The code follows the structure of the KLN 90B** (CLAUDE.md, "How it is developed"). The expected layout:

  ```
  kln89/src/
    KLN89B.tsx  KLN89BCore.ts  KLN89BPlatform.ts  HEvents.ts  LVars.ts  BorrowedIdentity.ts
    controls/   displays/  editors/  selects/
    data/       services/  settings/
    pages/      one page area, so no left/ and right/ folders
  ```

  The same holds for the wiring: one services bag for every page and control, a page stack with an overlay stack for
  full-screen pages, a page tree the knobs walk, a cursor controller that finds the fields, state that survives a
  page change in the volatile memory, and DOM changes only in display ticks. Session 1 decided the details and wrote
  them into CLAUDE.md and `docs/architecture.md`.
- **Engine code moves to `klncore` when a session needs it,** never before, and by the rules of the root CLAUDE.md:
  a move is a commit of its own that changes no behavior, the tests move with the code, and the KLN 90B's tests pass
  unchanged. A session does its moves first and builds on them. "Starts from" in each block names the KLN 90B files
  a session will probably meet; it is a hint for the reading, not a list of what to move.
- **A block says what a session builds for the pilot. Which files reach the core in which session follows from the
  imports** and is not planned here, because the engine is tightly connected: `Sensors.ts` imports the receiver, the
  message handler, the audio and the output filter; `NavCalculator.ts` imports the flight plan, the mode controller
  and the sequencing geometry; `Flightplan.ts` imports `SidStar.ts`. A session that needs a file has two ways, and
  chooses per import:
    - **Move what it imports too,** when that is engine code that is the same in both units. The flight plan model,
      the mode controller and the sequencing geometry will then reach the core in session 8 with the navigation
      calculation, although their pages and their operation come in sessions 10, 11 and 13. Such a block then builds
      the KLN 89's use of code that is already in the core.
    - **Cut the import,** when it leads to something that belongs to a unit: its settings, its volatile memory, its
      pages, its message texts. The core declares what it needs (an interface, an event without a text), and each
      unit supplies it. A cut is a commit in `kln90b` that changes no behavior, made before the move.

  Expect sessions 2, 3 and 8 to carry most of the moves. That is still on demand: nothing moves before a KLN 89
  page needs it.
- **The two cuts every later move depends on** (session 1; `klncore/CLAUDE.md` has both patterns):
    - *Settings.* Many engine files read the KLN 90B's user settings and plane settings. The KLN 89 has its own
      settings with its own keys. The core declares the settings it reads as a type,
      `klncore/src/settings/CoreUserSettings.ts`, and a core class takes the SDK's `UserSettingManager` of that type;
      each unit defines the settings in its own class and keeps its own storage. A move adds the settings of its class
      to the type. The power supply was the first case (`powercycles`); session 2 added `barosetting` with `Airdata`.
      The plane settings a core class reads are declared the same way, as a type the unit's settings satisfy: session
      2's `InputSettings` (`klncore/src/inputs/InputSettings.ts`) for the inputs. The panel.xml reader is in the core
      as well (`klncore/src/settings/PanelXmlReader.ts`); each unit's parser holds its keys. **The GPS receiver is
      exempt from the input ports** (the maintainer, 2026-12-05): it reads the sim's time, position, velocity, altitude
      and attitude directly, as the truth its simulated measurement starts from, and not as inputs of the unit's
      connector. Session 3 added the settings the receiver reads to the core's type: `lastAlmanacDownload`,
      `lastEphemeris`, `fastGpsAcquisition`, and under the receiver's names `clockOffset`, `lastLatitude` and
      `lastLongitude`.
    - *Volatile memory.* Many engine files keep state in the KLN 90B's `VolatileMemory`, which also holds the state
      of its pages. The pattern is written down: an engine class declares its state as a type with its rule for a
      power-on and takes the state object in its constructor, and the unit's memory holds and resets these objects.
      Session 4 applied it first: `KLNMagvar` declares `MagvarState` (the pilot's variation and the waypoint of an OBS
      mode), the KLN 89's memory holds it, and the KLN 90B passes an adapter over its `memory.navPage`, whose
      `VolatileMemory` is otherwise untouched. **The GPS receiver is exempt** (the maintainer, 2026-12-05): it keeps
      and resets the state of the receiver module itself on the power event, so it is not the first case.
- **Where the units differ, the difference stays in the units:** a subclass, a strategy passed in, or a copy that is
  changed. The KLN 89's pages and controls are its own from the start: its screen, its cursor, its cyclic fields and
  its scratchpad differ too much to share them.
- **Engine files that import UI files cannot move as they are.** On 2026-12-04 these were: `PowerSupply.ts` and
  `TickController.ts` (cut and moved to the core in session 1), `VolatileMemory.ts` (by the pattern above, when the
  first engine file that keeps state moves), `KeyboardService.ts` (session 4, which wrote the KLN 89's own),
  `PersistentMessages.ts` (sessions 8 and 17), `FlightplanUtils.ts` and `ModeController.ts` (session 8, which the
  navigation calculation imports), `SimVarSync.ts` (session 9), `AudioGenerator.ts` (session 14, which cut it and
  moved it), `VnavAlert.ts` (session 14, which copied it into the KLN 89 with VNAV), `KlnEfbLoader.ts` and
  `EfbRouteResolver.ts` (session 21, which cut both and moved them with the rest of the EFB route and the planner's
  writer). `AudioGenerator.ts` no longer comes with
  session 2: `Sensors.ts`, which imports it, stayed in the KLN 90B, and session 2 cut `Airdata` and the indicator
  inputs out of it instead and moved them, with the input ports cut out of `Interconnect.ts`. Session 2 also moved
  `Conversions.ts`, `Database.ts` (cut to take a function for the time), `KLNFacilityLoader.ts`,
  `KLNFacilityRepository.ts` (cut to take the limit of the user waypoints), `IcaoBuilder.ts` and `PendingCalls.ts`.
  Most of them import the status line's message type: the engine must report *what* happened, and the unit chooses
  the text and where it shows it (the KLN 89 has a scratchpad of two short lines, 3-11, appendix C).
- **Failure hooks.** Engine code that asks the failure system (the receiver, the sensors, the power supply, the
  outputs) moves to the core with its hooks: the unit passes in what can fail, and the KLN 89 passes a source in
  which nothing fails. No session removes a hook, and none builds failure pages or failure settings. Session 1 set the
  form on the power supply: the core class takes what can fail as a function or an object the unit passes in
  (`batteryFailed`), and the KLN 89 passes `() => false`. Session 2 met the next hooks in the input ports: the core's
  `SimVarInput` takes a function for its failure, and the KLN 89's ports take none, so they never fail. Session 3
  moved the receiver's: its failure partners ask a `ReceiverFailureSource` (`klncore/src/gps/failures/`). The KLN 90B
  implements it with its failure service, and the KLN 89 passes `NO_RECEIVER_FAILURES`.
- **Aircraft configuration.** The real unit takes from its configuration module (1-2) what it is approved for and
  which interfaces exist; in the sim that is the aircraft's `panel.xml`. Session 1 built the parser, session 2 the
  approval level (`Approval`: VFR, en route and terminal only, or approaches) and the first keys of the inputs
  (`Input.AltimeterInterfaced`, `Input.ObsSource`), and every session adds the keys of its own function and honors
  the approval level on its pages.
- **Units from the first display.** SET 8 switches the barometer, altitudes and distances between unit systems
  (3-58, ORS 02), on the display only. Every display and editor of a value with a unit takes the setting from the
  day it is written.
- **The KLN 89's text is its own.** Mixed case, its own abbreviations and prompts, its own number formats. A text
  carried over from the KLN 90B needs its evidence in the KLN 89 guide or the trainer.
- **Storage.** Every key starts with `KLN89.` (`KLN89B.` until session 9), and the saved formats are the KLN 89's own
  (CLAUDE.md). Each session that saves something adds a test that a KLN 90B key is neither read nor written.
- **Borrowed names stay behind constants** (`HEvents.ts`, `LVars.ts`, `BorrowedIdentity.ts`, the package's file
  names). The `panel.xml` instrument name `KLN89`, the storage prefix and the internal events are the unit's own
  since session 9; the LVars were too, for a day, and are borrowed again since 2026-12-08 (`L:KLN90B_*`; CLAUDE.md,
  "Temporary"). The identity change replaces the borrowed names in one place, whenever it comes (block 22).
- **Tests** have the three stages of the KLN 90B: unit, render (reads the 23 by 4 screen) and flight. The KLN 90B's
  harness moves to `klncore/testing/` piece by piece. A behavior gets its test at the cheapest stage that can see it.
- **Tick cost** is measured where a block says so, by the rule of the root CLAUDE.md.
- **Bugs.** A bug in the **KLN 90B**, also one in core code that the KLN 90B runs, goes to a GitHub issue and is not
  fixed on the side, as the root CLAUDE.md says. For the **KLN 89** other rules hold while this roadmap is open
  (CLAUDE.md, "Bugs while the roadmap is open"), and no GitHub issue is created:
    - A bug that is cheap to fix is fixed on the side, in the session that finds it.
    - Any other real bug is entered into "Left for later".
    - A wrong word in a document or a nitpick is not a bug: fix it on the side.

## How a session runs

1. **Fork** a development branch from `kln89`.
2. **Read:** the three CLAUDE.md files and the reference files they name for the block's area, this roadmap (the block, and "Left for later" for work and bugs in its area),
   the guide pages the block names, the entries of [the trainer record](../../docs/kln89-trainer-record.md) for the
   area (it was written for the KLN 90B, but every check in it was made on a KLN 89), and the KLN 90B code the block
   starts from with its section of `kln90b/docs/architecture.md`.
3. **Brainstorm** with the maintainer and write the design to `docs/superpowers/specs/` and the plan to
   `docs/superpowers/plans/` of this project (the root `docs/superpowers/` when the core is concerned as much as the
   unit).
4. **Check in the trainer what is not settled:** what the guide and the trainer record leave open about the unit is
   checked in the trainer first, before the design builds on it and before it is put to the maintainer as a
   question. Not to confirm what they already say. The trainer runs on the maintainer's PC, and agents start, use
   and stop it at any time without asking. The virtual machine is only a backup and needs the maintainer's
   permission (the root CLAUDE.md). Every check adds a dated block to the trainer record.
5. **Build:** the moves to the core first, then the KLN 89's code with its tests.
6. **Close:** mark the block done in the table below with the date, enter into "Left for later" what was left and
   the bugs that were not fixed, correct this roadmap where the session learned better, bring CLAUDE.md, its
   reference files (`docs/features.md`, `docs/decisions.md`, `docs/architecture-brief.md`), `docs/architecture.md`
   and the README up to date. What a later reader must know after this roadmap is retired
   goes into those documents, not only here.
7. **Squash and merge,** once the maintainer approves: bring the branch down to about a dozen commits as "The
   commits of a session" says, then merge it into `kln89`.

**No session waits for a check in the sim.** The tests decide whether the unit behaves as designed. The maintainer
looks at the work in an aircraft from time to time, independently of the sessions; what is found there comes back
as a bug or as a correction of a design. **There is no standing "look at everything" entry:** what the maintainer saw
in the sim on 2026-12-05 matched the tests' screen well, and a difference is pointed out when it is seen. "Left for
later" asks for a look in the sim only where the test environment cannot show the answer (the look that Coherent GT
draws, the PC keyboard and the mouse, the sim's own navdata and timing); a navdata question is answered with the sim
debugger.

### The commits of a session

A session builds in many small commits, one per step and per round of review fixes. That is right while it runs
and too many for the history, so the branch is rewritten before the merge (the maintainer, 2026-12-04, after session
1 arrived with 44 commits). What stays and what is squashed:

- **Every cut and every move stays a commit of its own,** in its order, with its message: a commit in `kln90b` that
  cuts an import, and a commit that moves a file to `klncore`. They are the commits that must be reviewable and
  revertible alone (the root CLAUDE.md), and git finds a moved file's history by how similar the file is before and
  after one commit: a move squashed together with the changes around it can fall below that and lose its history.
- **Everything else is squashed by what it is,** each group one commit: the design and the plan; the core's new
  tests; the KLN 89's code with its tests, in one commit or in a few when the session built separate things; the
  documents. A fix from a review goes into the commit of what it fixed. A session ends with about a dozen commits.

How it is done, so that it is safe:

1. Note the tip of the session branch, and run the type check, the tests and the builds on it.
2. Start a new branch at `kln89`. Commit the design and the plan, cherry-pick the cuts and the moves in their order,
   then commit each remaining group by taking its paths from the old tip
   (`git restore --source=<old tip> --staged --worktree -- <paths>`, which also removes what the old tip no longer
   has).
3. **The tree of the new tip must be the tree of the old tip:** `git diff <old tip> <new tip>` prints nothing. That
   is the proof that the rewrite changed the history and not the work. Run the type check, the tests and the builds
   once more, and check with `git diff -M --name-status kln89..<new tip>` that every moved file still shows as a
   rename.
4. Move the session branch to the new tip, merge it into `kln89` with a merge commit, and delete the branch. Nothing
   was pushed, so nothing else has to follow the rewrite; the old commits stay in the reflog for a while.

Code that a cut or a move needs to stay green is part of that commit, not of a later group: a moved file's import
lines in the unit, a moved test. A session that plans its commits this way from the start has little to rewrite.

A session that turns out too large is split: the parts keep the number with a letter (`10a`, `10b`), and the table
gets a row for each.

## What the trainer cannot show

The trainer record has the details and the dates. In brief, so that no session sends an agent for nothing:

- **Special use airspace:** the demo database holds none, and the trainer has no altitude input.
- **The approach modes:** ARM and ACTV are external annunciators the trainer does not draw, and its demo approaches
  never armed.
- **VNAV:** the trainer recomputes it only when a knob changes a value. The maintainer ruled its VNAV unreliable; the
  guide decides.
- **The database** covers the region around Chicago only and has no SID, and one STAR, TRUDO1 at KMKE, without
  transitions. The trainer crashes at the ENT that deletes a STAR's last remaining row (2026-12-11).
- **Flying:** the aircraft moves only in the take-home mode of SET 1 and always intercepts the route, so a pass
  abeam or a deliberate offset cannot be flown.
- **Fuel and air data:** the trainer feeds no fuel flow, no fuel used and no air data, so every computed value of the
  fuel and air data pages reads as dashes, and it has no heading input; it has no data loader either, so SET 3 never
  gets past `In progress...` there.
- **The receiver:** the trainer simulates no satellites (OTH 1 `State -----`, OTH 2 dashed), so no acquisition, no
  RAIM and no sky search can be raised there (2026-12-10).
- **Kept data:** the trainer does not model the time a unit is off, so a rule that depends on how long the power was
  off (the 5 minutes of 4-47) comes from the guide. What it keeps over a relaunch, the unit keeps (CLAUDE.md, "The
  target"; the maintainer, 2026-12-09).

Where the trainer cannot decide and the guide is silent, the KLN 90B's behavior is the working assumption, and the
design says that it is one.

## The sessions

| # | Session | Status |
|---|---|---|
| 1 | The frame | done, 2026-12-04 |
| 2 | Turn-on pages | done, 2026-12-05 |
| 3 | GPS receiver and present position | done, 2026-12-05 |
| 4 | Data entry, the VOR, NDB and INT pages, keyboard input | done, 2026-12-05 |
| 5 | Airport pages | done, 2026-12-05 |
| 6 | User waypoints | done, 2026-12-06 |
| 7a | Nearest: the NRST menu, the nearest waypoint lists and SET 6 | done, 2026-12-06 |
| 7b | Nearest: SUA 1 and 2, FSS, CTR | done, 2026-12-06 |
| 8a | Direct To, the status column, NAV 1 and the waypoint alert | done, 2026-12-06 |
| 8b | The message page, NAV 2, NAV 3 and the active waypoint over a power cycle | done, 2026-12-07 |
| 9 | Outputs to the aircraft | done, 2026-12-07 |
| 10 and 11 | Flight plan pages, and flying the flight plan | done, 2026-12-08 |
| 12 | The NAV 4 map | done, 2026-12-08 |
| 13 | Leg and OBS mode, CDI scale, magnetic variation | done, 2026-12-09 |
| 14 | Altitude pages, altitude alerting and VNAV | done, 2026-12-09 |
| 15 | Calculator pages | done, 2026-12-09 |
| 16 | The remaining SET and OTH pages | done, 2026-12-10 |
| 17 | Airspace alerting and the message audit | done, 2026-12-10 |
| 18 | Loading approaches | done, 2026-12-10 |
| 19a | Flying approaches: the modes, the messages and the Direct To | done, 2026-12-10 |
| 19b | Flying approaches: DME arcs, NAV 4 and OTH 3 | done, 2026-12-11 |
| 20 | SID and STAR | done, 2026-12-11 |
| 21 | Flight plan mirror and EFB route | done, 2026-12-12 |
| 22 | Release preparation and the configurable names (#578); the unit's own identity went to #595 | done, 2026-12-12 |
| 23 | Final review | open |

### 1. The frame

**Done 2026-12-04** on the branch `kln89-session1-frame`. The design is
[docs/superpowers/specs/2026-12-04-session-1-frame-design.md](superpowers/specs/2026-12-04-session-1-frame-design.md),
and [docs/architecture.md](architecture.md) describes what was built.

**Goal:** a unit that powers on, shows the frame of its screen and lets the knobs walk through empty pages. Nothing
it shows is real yet, but every later session only adds pages and services to it.

- **Guide:** 3-8 to 3-13 (display format, status column, prompts, page id, cursor, page selection), 3-17 (cyclic
  fields).
- **Builds:**
    - The boot (`KLN89BCore`, `KLN89BPlatform`), the tick loops, the power knob, the volatile memory, the user
      settings with their `KLN89B.` keys and how they are saved, the parser of the aircraft configuration with its
      error page, the error page for exceptions.
    - The screen frame: the status column with placeholders, the divider, the 16-column page area, full-screen pages
      without the divider, the page bar, the page id.
    - The cursor: the CRSR button, the underlined flashing field, the cursor marker in the page id, the outer knob
      between fields.
    - The field model, with what every later page needs: readonly fields, cyclic fields stepped with CLR, the ENT
      prompt, the slot of the message prompt, and the scratchpad that takes rows 3 and 4 of the status column for 5 s.
    - Page selection: the outer knob through the page types, the inner knob through the pages, the last page of a
      type remembered; a placeholder page per page of a type, each a class of its own.
    - The test harness: boot the unit headless, a reader of the 23 by 4 screen, the front panel for tests.
    - `docs/architecture.md` of this project, and the KLN 89's conventions in CLAUDE.md, among them the rules of
      "What holds in every session" that outlive this roadmap.
- **Starts from:** `KLN90B.tsx`, `KLN90BCore.ts`, `KLN90BPlatform.ts`, `TickController.ts`, `PowerSupply.ts`,
  `Hardware.ts`, `settings/KLN90BUserSettings.ts` with its saver manager, `settings/KLN90BPlaneSettings.ts`,
  `data/VolatileMemory.ts`, `pages/` (`MainPage`, `PageManager`, `PageTreeController`, `PageTrees`,
  `CursorController`, `Page`), `controls/` (`PageContainer`, `StatusLine`, `Blink`, `ErrorPage`,
  `PanelXmlErrorPage`, `editors/Editor`, `selects/SelectField`), `test/harness/` (`boot.ts`, `render/`,
  `flight/FrontPanel.ts`).
- **Watch:** this session sets the patterns all later ones follow: the two cuts and the failure hooks of "What
  holds in every session"; the flash rate and what exactly flashes (font.md has what the trainer shows of the
  cursor); the brightness is automatic with a minimum on SET 11, so the KLN 90B's brightness knob has no
  counterpart; the hello world screen goes, and its SET 3 page returns in session 16.
- **Done when:** render tests turn the unit on, walk the page types with the page bar following, and turn the
  cursor on and off on a placeholder field.

### 2. Turn-on pages

**Done 2026-12-05** on the branch `kln89-session2-turn-on`. The design is
[docs/superpowers/specs/2026-12-05-session-2-turn-on-design.md](superpowers/specs/2026-12-05-session-2-turn-on-design.md),
the plan [docs/superpowers/plans/2026-12-05-session-2-turn-on.md](superpowers/plans/2026-12-05-session-2-turn-on.md),
and [docs/architecture.md](architecture.md) describes what was built. Against the plan:

- The boot does not wait for the facility database to initialize, as the plan had it: the facility calls wait for it
  themselves, a page that needs one stays blank, and a timer of `KLN89BCore` logs a call that has hung for 60 s,
  also with the unit off. The KLN 90B does the same. (Session 8b made the boot wait for the last active waypoint.)
- `KLNFacilityRepository.getRepository` takes the limit of the user waypoints as a required parameter, so the KLN 90B's
  tests that create the repository pass its limit: a change beyond their import paths, which the maintainer is told
  of. The cut of `Database` changed the constructor calls of its own test, which moved with it.
- The services bag names the unit formats `unitFormat`, not `units`. `Editor<T>` is generic over its value; its
  subclasses give `closedText()` and `partsToValue()`.
- SET 2 freezes the date and the time shown on both fields, as the SET video of a real unit shows, where the trainer
  freezes on the date only.
- The ride-through of a short power loss during the start-up has no test: the KLN 89 has no input for the aircraft's
  power before session 9 ("Left for later").
- The fuel computer stayed in the KLN 90B: the Fuel on Board page and the fuel and air data keys are session 16's.
- The `Acknowledge?` prompt has the trainer's cells 6 to 17 on the VFR and Data Base pages. Two frame readings of the
  Self Test video seemed to put it in cells 7 to 18 on a real KLN 89. That reading was wrong: the maintainer compared
  the video, the trainer and the unit in the sim on 2026-12-05, and the three agree on cells 6 to 17.

**Goal:** the unit starts as the real one does and arrives at its first normal page.

- **Guide:** 3-1 to 3-8 (turn-on, self test, initialization, VFR page, data base page), 3-60 to 3-61 (SET 2), 3-58
  (SET 8), 1-2 (configuration module).
- **Builds:** the Power-On page, the Self Test page with the sensor values it shows, the Initialization page (date,
  time, time zone, position by latitude and longitude, the reference airport), the VFR page for a unit configured
  that way, the Data Base page with the cycle's dates and its line for a unit without approaches, the step to the
  first normal page; SET 2 (date and time) and SET 8 (units); the date, time, zone and coordinate editors; the clock
  and the time zones; the approval level of the aircraft configuration; **the inputs from the aircraft as values:**
  the barometer setting, the altitude, the heading, the selected course, and the fuel and air data as far as they
  come with the input side of the sensors. The pages that show or change them come later (ALT 1 in session 14, the
  fuel and air data pages in session 16), and so do their configuration keys. A start with the engine running skips
  the start-up pages.
- **Starts from:** `Sensors.ts` (the inputs), `Interconnect.ts` (the input ports), `pages/WelcomePage`,
  `pages/left/SelfTestLeftPage`, `pages/right/SelfTestRightPage`, `pages/AiracPage`, `VFROnlyPage`,
  `pages/left/Set2Page`, `Set7Page`, `services/TimezoneService.ts`, `services/PendingCalls.ts` (a navdata call that
  hangs at turn-on, #416), `data/navdata/Database.ts`, `KLNFacilityLoader.ts` and the nearest airport search,
  `settings/KLN90BPlaneSettings.ts`, the start with the engine running in `KLN90BCore.ts`, the navdata fakes of the
  harness.
- **Watch:** the KLN 89 has a separate Initialization page where the KLN 90B enters date and time on the self test;
  the local time zone with its own offset; the fixed values the self test puts on the outputs wait for session 9;
  the Fuel on Board page waits for session 16; the ident field of the Initialization page waits for session 4; the
  first normal page is the last active waypoint's page (APT 5 for an airport), a placeholder until session 8, which
  has the active waypoint; `Sensors.ts` is one class for inputs and outputs and imports the receiver, the messages
  and the audio, so this session is the first that has to choose between moving and cutting; there is no take-home
  mode, so no warning page ("The first release").
- **Done when:** a power-on runs through every start-up page with ENT, and date, time, zone, position and units can
  be set and are kept over a power cycle.

### 3. GPS receiver and present position

**Done 2026-12-05** on the branch `kln89-session3-receiver`. The design is
[docs/superpowers/specs/2026-12-05-session-3-receiver-design.md](superpowers/specs/2026-12-05-session-3-receiver-design.md),
the plan [docs/superpowers/plans/2026-12-05-session-3-receiver.md](superpowers/plans/2026-12-05-session-3-receiver.md),
and [docs/architecture.md](architecture.md) describes what was built. The receiver lives in `klncore/src/gps/` and
`klncore/src/gps/failures/`; the KLN 90B's failure service stays in `kln90b` behind the `ReceiverFailureSource`, and the
KLN 89 passes `NO_RECEIVER_FAILURES`. Both units' builds generate `gps_ephemeris.json` from `klncore/ephemeris/`.
Against the plan:

- `MemoryReceiverFailures`, the test double of the failure source, moved to the core with the failure partners
  (task 9), not with the test support: it imports the source's types, which a core file cannot import while they are
  in `kln90b`. Its own test stays in `kln90b`, because it builds the real failure service to compare against.
- The plan listed a `klncore/testing/gps/helpers.ts` for the helpers of `kln90b/test/harness/gps.ts`. It was not
  created: `inhibitAllBut`, `liftInhibits`, `holdInhibits` and `secondsToFix` take a booted KLN 90B, and giving them
  a receiver signature would have touched many KLN 90B tests. Only `forceNoiseRise`, which needs no unit, moved
  (`klncore/testing/gps/noiseRise.ts`).
- The fake XHR in the core (`klncore/testing/sim/FakeXhr.ts`) names the sources of its ephemeris `'frozen'` and
  `'shipped'` in its `ephemeris` option (the KLN 90B's boot called the frozen one `'test'`), and `installFakeXhr`
  returns the fake, because the KLN 90B's environment keeps its requests. The plan had it return nothing.
- `tsconfig.base.json` went from `module: es2015` to `es2020`, because the ephemeris tool and the fake find their own
  folders with `import.meta` and the type check refused it. The type check no longer flags `import.meta` in shipped
  code, so a test of the core (`test/unit/tools/shippedSource.test.ts`) fails on it, and on a dynamic `import()`, in
  the sources of the three projects.
- The core's `bootReceiver` takes a `measurement` option (the plan's task 13 needed the simulated measurement in
  it), and its `failures` option may be a function of the boot's bus, because the double needs the bus.
- The KLN 90B's tests changed beyond their import paths in these places, which the maintainer is told of: the
  constructor calls of `GPS` in `ElevationMask.test.ts` and `SatelliteReachability.test.ts`, the setup of the three
  failure tests that now run on the double (they moved to the core), the boot option `'test'` to `'frozen'`, the
  path in `ephemerisSource.test.ts`, the fake's install in `test/harness/sim/install.ts`, and, in the last task,
  the import of `forceNoiseRise` and two comments that name the allocation counter's new path. New KLN 90B tests:
  `ReceiverStatus`, `MemoryReceiverFailures` and `SpooferRows`.
- The page model needed no change for OTH 2's changing number of sub-pages: `PageTreeController` already reads
  `numPages` and `currentPage` at every step, so the page owns the count and sets it in its display tick. Only two
  doc comments were added.
- `UnitSelect` was renamed `KnobSelect` (`controls/selects/`), because SET 12 uses it for a choice that is no unit.
- `clockOffset` stays as the receiver's setting, and is not deleted with `BatteryClock` as "Left for later" said:
  the receiver keeps its clock across power cycles as that offset from the sim's time (#461), and the stored values
  carry over. `BatteryClock` and its test were deleted. `Clock.test.ts` also held the tests of the zones, so it was
  renamed `Timezones.test.ts` and keeps those.
- The lock of the date and the time on SET 2 and the Initialization page comes at the fix, not at the first satellite
  as 3-60 says, because this receiver sets its clock at the fix (`pages/ClockLock.ts`). A field the cursor is on keeps
  its entry until the cursor leaves it.
- Calls of the design without a source: the state texts of OTH 1 right-aligned in columns 11 to 15, as the KLN 90B
  does; `m` and `km` as the units there; values clamped to their five cells; the health code is the satellite's
  transmitted health (the maintainer's decision), so only `Gd` and `Ds` show; the signal digit is one per 3 dB, with
  the lock threshold of 30 reading 4; the `*` means "not tracked now"; a deselected satellite keeps its channel and
  leaves the solution, and a power-off forgets the deselection; SET 12 as the page of fictitious settings; `DEGRD`
  judged against the en route limit of 2 NM.
- OTH 2 on default settings. The plan's review focus expected three dashed rows without numbers and the id `OTH 2`
  while the receiver searches blind. The unit lists the channels it searches, `01* --  - -- ---` and on, with the
  id `OTH+2` (eight channels, three sub-pages; `Oth2Page.test.ts` pins it). It stays so: the receiver lists the
  satellites in its channels also while it searches blind, as the KLN 90B's STA 1 does, and the design's call for a
  satellite not tracked since the power-on (its number with the `*`, dashes for health and signal) covers them. The
  only real-unit footage, a docked unit without an antenna in take-home mode, is weak evidence for a searching
  receiver. The maintainer may overturn it: then rows never tracked would not be listed outside an acquisition.
- During an acquisition with more than eight predicted satellites OTH 2 shows the first eight the receiver gives, then
  sorts them (a test pins it).
- A unit on default settings (position 0/0, no almanac) starts with an almanac search of many minutes, inherited from
  the KLN 90B. The harness hides that: `poweredUnit()` has a fix, `poweredUnitWithoutFix()` has none, and
  `startedUnit()` seeds a position and an almanac.

**Goal:** the unit knows where it is, as the real receiver would: after an acquisition time, with a state and
satellites it can show.

- **Guide:** 3-8 (NAV ready), 3-18 to 3-20 (initialization and time to first fix, SET 1), 3-62 to 3-64 (OTH 1,
  OTH 2), appendix F.
- **Builds:** the receiver in the core (search, signal, solution, measurement, position filter), the ephemeris data
  in the KLN 89's package in place of the empty file, OTH 1 (state, GPS altitude, position error), OTH 2 (the
  satellites, with the pilot's deselection), SET 1 (the position by coordinates; the ident follows in session 4);
  the clock that follows the receiver's time, and SET 2 locked while it does (3-60); the receiver that is ready at
  once when the flight starts with the engine running; **fast GPS acquisition** as a setting, and the page of
  fictitious settings that holds it, as on the KLN 90B.
- **Starts from:** `Gps.ts`, `GpsSearch.ts`, `GpsSolution.ts`, `GpsMeasurement.ts`, `GpsErrorModel.ts`,
  `GpsPositionFilter.ts`, `GpsSignal.ts`, `GpsTransmitter.ts`, `AntennaAttitude.ts`, `failures/GpsFailures.ts` and
  its partners (for the hooks), `pages/left/Sta1Page`, `Sta2Page`, `Set1Page`, `Set10Page` (the fictitious
  settings), the `ephemeris/` folder and its build step, `test/harness/gps.ts`.
- **Watch:** this is the largest move to the core, and the receiver has more failure hooks than any other part; the
  KLN 89 shows signal as a digit and a health code per satellite and lets the pilot deselect one, which the KLN 90B
  does not; the receiver wrapper reaches into private SDK internals (`kln90b/CLAUDE.md`); SET 1 has no take-home
  fields; every SET page of the real KLN 89 is taken, so where the page of fictitious settings sits among them is a
  decision of the design.
- **Done when:** after a power-on OTH 1 goes through the receiver states to navigation in a believable time, OTH 2
  lists the satellites, and a test gives the booted unit a position.

### 4. Data entry, the VOR, NDB and INT pages, keyboard input

**Done 2026-12-05** on the branch `kln89-session4-waypoints`. The design is
[docs/superpowers/specs/2026-12-05-session-4-waypoints-design.md](superpowers/specs/2026-12-05-session-4-waypoints-design.md),
the plan [docs/superpowers/plans/2026-12-05-session-4-waypoints.md](superpowers/plans/2026-12-05-session-4-waypoints.md),
and [docs/architecture.md](architecture.md) describes what was built. `Text.ts`, `DatabaseVor.ts`, `Scanlist.ts`,
`NearestVorSearch.ts`, `KLNMagvar.ts` (after a cut in `kln90b`) and `MagvarCoverage.ts` moved to the core as planned;
`Scanlists` gained the choice of the lists it builds and `getNextWithPrefix`, which the KLN 90B does not use.
`KLNMagvar` is the first engine class that keeps its state in the unit's memory (`MagvarState`). Against the plan:

- **The search by name** (3-24 to 3-26) was not built, by the maintainer's decision of 2026-12-05: the sim has no
  search by name, a cache of every facility is impractical, and the KLN 90B has the same limit. The names of VOR 1
  and NDB 1 are text the cursor skips. CLAUDE.md names it as a deliberate departure, and block 5 lost the search by
  airport name and city.
- **Two moves that were not planned.** `SavedWaypoint.ts` moved to the core, so that the waypoint pages save their
  last waypoint with the KLN 90B's class instead of a copy of it; it had no test, so the core got one
  (`SavedWaypoint.test.ts`). `CountryMap.ts` moved after a comparison of appendix D of both guides: the same list,
  but the KLN 89's guide has Macedonia (`MCD`, D-5), which the KLN 90B's map names `MKD` for the region `LW`. The
  KLN 89 maps that one region itself (`kln89/src/data/Countries.ts`); the comparison was made on Rev 4 of the KLN 89
  guide only.
- **One class per slot.** `Vor1Page` and `Vor2Page` (and the pairs of NDB and INT) are classes of their own over an
  abstract `VorPage`, `NdbPage` and `IntPage`, because the tree finds a slot by its class.
- **The selector's callback** gives the page the waypoint and the ident (`(facility, ident)`); the selector never
  writes the state, the page does it in one place (`WaypointPage.changeFacility`).
- **The scan takes every event** where the KLN 90B drops one while a step runs: a step starts where the one before it
  arrives, and only the latest one's waypoint shows.
- **Hooks of the page model** that no plan named: `FullScreenPage.beforeControl` (the Initialization page ends its
  `NoSuch Wpt` message there), `FourLinePage.outerLeft`/`outerRight` (the approval handles the outer knob before
  MainPage pops it), `FourLinePage.continuesEntry` (keyboard mode stays on over the approval) and
  `MainPage.canStartKeyboard` beside `isKeyboardAvailable`.
- **The frequency column, re-read on the trainer:** the VOR frequency stands in cells 16 to 21, the NDB frequency
  right aligned to cell 21, and an NDB without a match shows `----.-` in cells 16 to 21. The design and the trainer
  record were corrected.
- **The KLN 90B's tests changed beyond their import paths** in these places, which the maintainer is told of: the
  moved tests' titles and comments name the KLN 90B's guide at their page numbers (`Text.test.ts`,
  `ScanlistStress.test.ts` and others); `Scanlist.test.ts` takes the KLN 90B's limit of 250 user waypoints as a constant
  of its own instead of the unit's setting, and gained the tests of the list choice and the prefix step;
  `KLNMagvar.test.ts` sets the variation through the core's `coreSimEnv()` instead of the unit's `simEnv()`; the FIR
  block of `CountryMap.test.ts` stayed in the KLN 90B as `kln90b/test/unit/data/FirMap.test.ts`, because `FirMap.ts`
  did not move; the header comment of the moved `CountryMap.test.ts` was reworded, and every page number in it names
  the KLN 90B's guide. The final review added to the KLN 90B's tests a case of `KLNMagvar.test.ts` in `ARM_OBS` (the
  half of the `MagvarState` adapter that no test held) and the optional center of `approachWorld()` in
  `kln90b/test/harness/fixtures.ts` that it needs. In the KLN 90B's source, `KLN90BCore` builds the `MagvarState`
  over `memory.navPage`.
- **The tick cost** of the scan lists, measured on 2026-12-05 with a throwaway benchmark over a memory database of
  5 000 VORs, 10 000 NDBs and 250 000 intersections: the unit's longest synchronous stretch was 0.44 ms (the
  intersection list after a jump to its middle), 4.4 ms at ten times slower, against the bar of 33 ms. The memory
  client's own searches took up to 9 ms a call, which is the fake's cost: in the sim the search runs in native code and
  answers asynchronously. The sim's latency was not measured.
- **Rulings of the session:** `Dup Ident` shows at an entry by the knob or a key, not at a scan step; the other waypoint
  of a duplicated ident is reached in the list's order; ENT waits for a fill-in that has not answered; the fill-in and
  the look-up take only the types the unit has pages for; `NoSuch Wpt` ends with any input of the unit's own controls
  but the power knob, and an event of another instrument does not end it; a left click while keyboard mode is on does
  not end it, as on the KLN 90B; keyboard mode cannot start on the approval but continues there; `CyclicField` takes no
  key; an editor refuses a digit that does not continue the digits typed; any digit toggles OTH 2's deselection. The
  design's sections 7 to 9 and 11 say so where they were corrected.

**Goal:** the pilot can call up any VOR, NDB or intersection by ident, by scanning or by name, and type with the PC
keyboard.

- **Guide:** 3-13 to 3-16 (data entry, SET 5, duplicate waypoints), 3-21 to 3-26 (selecting waypoints by ident, by
  scanning, by name), 3-53 to 3-55 (VOR, NDB and INT pages), 2-1 to 2-4 (what the database holds).
- **Builds:** the navdata access with the scan lists; the waypoint ident editor with its fill-in of the first
  matching ident; the two-step confirmation with ENT; the Duplicate Waypoint page; scanning with the pulled knob,
  with and without a prefix; the search by name; SET 5; VOR 1 and 2, NDB 1 and 2, INT 1 and 2 with the cyclic
  bearing line and the reference VOR of INT 2; the bearing, distance and coordinate displays; magnetic bearings;
  the ident fields of the Initialization page and SET 1. **Keyboard input:** how it is switched on and off, and
  `keyboard(key)` on every field, which every editor of a later session implements too.
- **Starts from:** `KLNFacilityLoader.ts`, `KLNFacilityRepository.ts`, `Scanlist.ts`, `KLNMagvar.ts`,
  `NearestVorSearch.ts`, `DatabaseVor.ts`, `data/Text.ts`, `controls/editors/WaypointEditor`,
  `controls/selects/WaypointSelector` and the selectors per type, `pages/right/WaypointPage`,
  `WaypointConfirmPage`, `VorPage`, `NdbPage`, `IntPage`, `pages/left/DuplicateWaypointPage`,
  `services/KeyboardService.ts`, `PageContainer` (keyboard mode).
- **Watch:** an unknown ident starts the creation of a user waypoint, which waits for session 6; the confirmation
  shows the waypoint's page, so it is complete for airports only after session 5; the KLN 89 has one cursor, so one
  keyboard mode; the trainer record has many checks of ident entry and scanning.
- **Done when:** every VOR, NDB and intersection of the database can be reached in each of the three ways, by knob
  and by keyboard.

### 5. Airport pages

**Done 2026-12-05** on the branch `kln89-session5-airports`. The design is
[docs/superpowers/specs/2026-12-05-session-5-airports-design.md](superpowers/specs/2026-12-05-session-5-airports-design.md),
the plan [docs/superpowers/plans/2026-12-05-session-5-airports.md](superpowers/plans/2026-12-05-session-5-airports.md),
and [docs/architecture.md](architecture.md) describes what was built. Moved to the core, each in a commit of its own:
`RemarksManager.ts` (after #562 and a cut that passes in the slots, their number and the line length),
`NearestUtils.ts` with `AirspaceAreas.ts` and `BoundaryUtils.ts` (and the airspace builders of the tests,
`airspaceCopies.ts` and `pointFrom`), `TimezoneService.ts` (and `answerTimezone`), `AirportNameFormatter.ts` (after
a cut that passes in the name's length), `NumberFormat.ts` (which `Frequencies.ts` needs), `Frequencies.ts`, and
the runway texts as `RunwayTexts.ts` (after a cut out of `Apt3ListPage.tsx`), which gained `isTrueHeadingRunway`.
Against the plan:

- **The airspace search came forward from session 7** (the maintainer, 2026-12-05), so that APT 3 shows its
  environment from the start. The KLN 89 uses only `getAirspacesAt`; a call before the boot's `init()` has answered
  rejects, and APT 3 then asks again at its next airport or visit.
- **#562 changed the KLN 90B**, as planned: its remarks are keyed by the waypoint's ICAO, the new setting
  `remarkFormat` names the slots' format, and the slots of earlier versions are converted once, each to the first
  airport of its ident. What becomes of a remark whose waypoint no longer exists is #563, left open; the behavior is
  unchanged.
- **The trainer over the guide** (the maintainer, 2026-12-05, after the trainer check of the session): remark lines of
  16 cells, not the 14 of 3-50; every runway on APT 4, not up to five, and the KLN 90B's APT 3 the same (#566); a
  remark cleared to blank lines kept until the list deletes it, in the core for both units (#567; the KLN 90B's
  editor saves blank-padded lines, which it kept already, so its change is small). The KLN 90B's lines stay 11.
- **Runways numbered by true heading** (3-48, #568): the sim has no flag, so the maintainer chose a derived rule
  (the number fits the true direction within 10 degrees and not the magnetic one), for the KLN 89 only; #568 is not
  planned for the KLN 90B, whose guide says nothing of it.
- **What the sim lacks stays blank** (the maintainer, 2026-12-05): the fuel row and the `(R)` of APT 3, the sectors and
  part-time marks of APT 5. `TRSA` never shows, because the SDK has no such airspace type.
- **Heliports are airports like any other** on the KLN 89 (design, section 6a), where the KLN 90B filters them from
  its nearest lists. Session 7 decides for the nearest airports. CLAUDE.md names the difference.
- **Two KLN 90B bugs found and pinned, not fixed:** #564, a user airport hides the database airport of the same ident
  (`KLNFacilityRepository` keys airports without the region; an `it.fails` pin in `klncore`); #565, an elevation
  ending in 5 ft rounds by float noise on the KLN 90B's APT 2 (pinned in `kln90b`). The KLN 89 rounds to the whole
  unit first and has no such bug.
- **Two KLN 89 bugs fixed on the side:** a waypoint page entered after a page turn, while the other page of its type
  showed an ident without a match, did not bring back its waypoint when it was left on an ident without a match
  (`WaypointPage`, all waypoint pages); and APT 4 entered backwards from APT 5 on an ident without a match showed its
  first sub-page instead of its last.
- **The approval of an airport** walks APT 1 to APT 6, not the sub-pages of APT 4 and 5; it forwards the shown page's
  `numPages`, so the page id has their `+`. The space bar became a key of keyboard mode, the blank of a remark line.
  `Editor` gained a part's `restValue` and an enter callback that may refuse the value.
- **The KLN 90B's tests changed beyond their import paths** in these places, which the maintainer is told of: the
  tests of #562 (`RemarksManager.test.ts` before its move, `Oth4Page.test.ts`, `UserMemory.test.ts`,
  `KLN90BUserSettingsSaverManager.test.ts`), of #566 (`Apt3Page.test.ts`) and of #567 (`Apt5Page.test.ts`), the pin of
  #565 (`Apt2Page.test.ts`), and the moved tests, whose page numbers name the KLN 90B's guide. `Apt3ListPage.test.ts`
  became the core's `RunwayTexts.test.ts`.
- **The tick cost** of the airport scan list, measured on 2026-12-05 with a throwaway benchmark: the unit's longest
  synchronous stretch was 0.37 ms while the lists were built (3.7 ms at ten times slower) and 0.62 ms after a jump to
  the middle of the airport list (6.2 ms), against the bar of 33 ms. The memory client's own search took up to 16 ms a
  call, which is the fake's cost; the sim searches in native code.
- **The trainer check of 2026-12-05** (the trainer record) gave the cells of every page and corrected the design.
  The calls of the build are in the design's section 11.

**Goal:** APT 1 to 6 show an airport as the unit does.

- **Guide:** 3-45 to 3-51, 2-2 to 2-3 (what the database holds of an airport), appendix D (states, countries and
  other abbreviations).
- **Builds:** APT 1 to APT 6: ident, elevation, name, city, position, airspace and services, the runways, the
  frequencies with their sectors, the remarks with their editor and storage; pages with more than one screen; the
  airport's scan list and its page in the approval of a waypoint. No search by airport name and city (3-24 to 3-26):
  the sim has none, as session 4 found (CLAUDE.md, "The target").
- **Starts from:** `pages/right/Apt1Page` to `Apt6Page`, `AirportNameFormatter.ts`, `Frequencies.ts`,
  `settings/RemarksManager.ts` and the remark settings, `controls/selects/AirportSelector`; the KLN 89's
  `WaypointPage`, `WaypointSelector` and `Countries.ts` (`CountryMap.ts` is in the core since session 4).
- **Watch:** the KLN 89 orders the airport pages differently from the KLN 90B and has no runway diagram and no
  services page; what the sim's database lacks against the real one (fuel, approach types) is decided in the
  design; remarks are longer than the KLN 90B's and also exist for user waypoints (session 6); APT 7 and APT 8
  come in sessions 20 and 18.
- **Done when:** the six pages of several airports match what the guide's figures show for the same kind of data.

### 6. User waypoints

**Done 2026-12-06** on the branch `kln89-session6-user-waypoints`. The design is
[docs/superpowers/specs/2026-12-05-session-6-user-waypoints-design.md](superpowers/specs/2026-12-05-session-6-user-waypoints-design.md),
the plan [docs/superpowers/plans/2026-12-05-session-6-user-waypoints.md](superpowers/plans/2026-12-05-session-6-user-waypoints.md),
and [docs/architecture.md](architecture.md) describes what was built. Nothing moved to the core; the core gained
`isUserWaypointIcao` and the remark rule of #563. Against the plan:

- **#563 was taken into the session** (the maintainer, 2026-12-05), for both units: a remark goes with its waypoint.
  The repository's removal of a user waypoint deletes its remark, and once after each boot `RemarksManager.dropMissing`
  drops a remark whose waypoint no longer exists (a user waypoint by the repository, any other by an ident search; a
  search that fails keeps the remark). The maintainer first chose to keep such remarks, and took #563 in once the
  trainer check showed that the trainer deletes them. The KLN 89's boot restores the user waypoints before the check.
- **The KLN 90B changed beyond its import paths** in these places, which the maintainer is told of: `KLN90BCore` runs
  `dropMissing` after `migrate`; tests that stored remarks for airports missing from their test data gained those
  airports (`Apt5Page.test.ts`, `FailurePersistence.test.ts`, and the KLN 89's `Apt6Page.test.ts` likewise); new tests
  in `Oth4Page.test.ts` (#563) and `SupPage.test.ts` (the pins of #569).
- **#569 filed for the KLN 90B, pinned, not fixed:** SUP and INT give a waypoint on its reference VOR a radial that
  is not a number, and a DIS entry then stores a position that is not a number. Two `it.fails` tests pin it.
- **Two KLN 89 bugs fixed on the side:** INT 2 searched no reference for the intersection INT 1 gives back when it is
  left on an ident without a match; and INT 2 showed a radial that is not a number for an intersection on its
  reference, now dashes.
- **`facilityRepository` joined the props:** the facility loader keeps its repository private, and the USR pages and
  OTH 4 change it. `FourLinePage` gained `slotClass()` and `standIn()` for the tree controller and
  `innerKnobWalksPages()` for `MainPage`, all for USR 0, which stands in the slot of the page it replaced.
- **The bearing line shows a bearing of 0, not dashes,** for a waypoint at the present position, on every waypoint
  page: the trainer showed it on USR 1 after `Present Pos?`.
- **USR 2's own `Ref` also starts a creation** for an ident no waypoint has (the note on 4-30), nested in a pushed
  creation too. A `Dis` entry with an undefined radial (a waypoint on its reference) is taken without a move, as
  #286 has it without a reference (a call).
- **The entry "`ReferenceAirportSearch` and user airports" of "Left for later" was closed without a change:** it does
  not apply to the KLN 89, whose user waypoints are positions only, never airports (design, section 10). The KLN 90B's
  own search is not touched.
- **The repository's limit is pinned by behavior:** a test stores 500 user waypoints and is refused the 501st, which
  is stored nowhere (`UserWaypointPersistor.test.ts`); the USR pages' `USR DB` / `Full` has its tests on USR 0.
- **The trainer checks of 2026-12-05** (an agent's of about two hours, and the maintainer's) are in the trainer
  record. They found a trainer defect: USR 3 of a waypoint with a remark freezes the trainer's display, so USR 3's
  lines are built as APT 6's.
- **The tick cost,** measured on 2026-12-06 with a throwaway benchmark in Node over 500 stored slots, repeated, the
  first and cold run left out:
    - The restore of the slots at the boot (`UserWaypointPersistor.restore`, one synchronous stretch), first built in
      the order of the slots: 1.0 to 1.4 ms with the waypoints scattered, but 5.6 to 6.9 ms when the slots lie in the
      order of their latitude (the cold first run took up to 10 ms), which is the order of waypoints created along a
      north-south line. The cause is the SDK's k-d tree of the repository, which rebuilds itself again and again when
      its points come sorted (the final review). The restore now reads the slots in bit-reversed order: re-measured
      the same day over all slots, 0.7 to 0.9 ms in latitude order (7 to 9 ms at ten times slower) and 0.8 to 1.3 ms
      scattered (8 to 13 ms), with a single outlier of 4 ms, likely a garbage collection; the cold first run took about
      1 ms. It runs once, while the flight loads, not in a tick.
    - The user scan list's build and its rebuild after a change: the longest synchronous stretch, a search of the
      repository with the list's handling of its answer, 1.2 ms (12 ms at ten times slower). An add or a remove with
      its sync handlers took 0.4 ms.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 6").

**Goal:** the pilot creates, uses and deletes user waypoints, and they are kept.

- **Guide:** 3-56 to 3-57 (USR 0 to 3), 4-30 to 4-35 (creation), 3-65 to 3-66 (OTH 4, OTH 5).
- **Builds:** USR 0 to USR 3; the creation by coordinates, by radial and distance from a reference and at the
  present position; the creation that starts from an unknown ident; the storage of the user waypoints in the
  KLN 89's own format; remarks for user waypoints; OTH 4 (the list of user waypoints, with deletion) and OTH 5 (the
  list of waypoints with remarks, with deletion).
- **Starts from:** `pages/right/SupPage`, `controls/selects/CreateWaypointMessage`, `SupplementarySelector`, the core's
  `RemarksManager` and APT 6 of the KLN 89 (`RemarkEditor`),
  `settings/KLN90BUserWaypoints.ts`, `UserWaypointPersistor.ts`, `UserWaypointLoaderV2.ts`, the core's
  `SavedWaypoint.ts`, `UniqueIdentGenerator.ts`, `pages/left/Oth3Page`, `Oth4Page`, `controls/WaypointDeleteListItem`.
- **Watch:** on the KLN 89 a user waypoint is a position only and has a page type of its own, where the KLN 90B
  types user waypoints as airport, VOR and so on; more user waypoints than the KLN 90B; saving the present position
  from NAV 2, the arrow at the active waypoint in OTH 4 and the refusal to delete the active waypoint wait for
  session 8; the refusal to delete a waypoint used in a flight plan waits for session 10.
- **Done when:** a user waypoint made in each of the three ways survives a power cycle and a sim restart, and no
  KLN 90B key is touched.

### 7a. Nearest: the NRST menu, the nearest waypoint lists and SET 6

**Done 2026-12-06** on the branch `kln89-session7a-nearest`. The design is
[docs/superpowers/specs/2026-12-06-session-7a-nearest-design.md](superpowers/specs/2026-12-06-session-7a-nearest-design.md),
the plan [docs/superpowers/plans/2026-12-06-session-7a-nearest.md](superpowers/plans/2026-12-06-session-7a-nearest.md),
and [docs/architecture.md](architecture.md) describes what was built. `NearestList.ts` moved to the core after a cut
in `kln90b` (a position function in place of `Sensors`, the core's settings type in place of `KLN90BUserSettings`),
with `Bearing.ts`, which it imports; the cut put `SURFACE_HRD` and `SURFACE_HRD_SFT` into the new
`klncore/src/data/navdata/NearestSurfaces.ts` and the settings `nearestAptSurface` and `nearestAptMinRunwayLength`
into the core's type, and the KLN 90B's assembly of its three lists stayed in `kln90b` as `Nearestlists.ts`. The
core's list then gained, without a KLN 90B behavior change, its period, `requestSearch()`, the search size, the filter
of the results, the length the airport filter uses and `resortEachTick`; the facility loader its intersection and user
nearest sessions; `NearestUtils` the option `{vorSearches: false}`. Against the plan:

- **Session 7 was split** into 7a and 7b by the maintainer (2026-12-06), as an exception for this session only, not a
  rule for later sessions: 7a holds everything the block's "Done when" needs but the last three choices of the menu
  leading to their pages.
- **The core's option of an immediate first search was dropped** in a fix round: the KLN 89's first search is
  `requestSearch()` at every power-on (`KLN89BCore`), one mechanism for the first search and for a power-on, so the
  option had no user left. The design's section 6 says so where it was corrected.
- **The KLN 89's ranking changes only with a search** (the KLN 89 trainer, 2026-12-06: in flight the rank of the page
  shown jumped 1, 3, 5, 7, and the page with the cursor parked on the rank switched about 16 s apart). The core's list
  gained `resortEachTick`, true by default and for the KLN 90B, which re-sorts at every calculation tick as before;
  the KLN 89 passes false, so bearing and distance refresh every tick and the order only after a search.
  The design's section 7 says so where it was corrected.
- **Heliports** are kept out of the nearest airports by the class mask the airport filter keeps (the design was
  corrected while the plan was written: it first had the criteria drop them; the sim's extended filter passes an
  airport without runways), and they stay in the APT scan list (the maintainer, 2026-12-06). CLAUDE.md says so.
- **Additions beyond the plan:**
    - `NearestStateTick` (`data/navdata/NearestStates.ts`), a calculation tickable after the lists: it clears the
      nearest state of a type whose waypoint left its list, whatever page shows, so that a waypoint that leaves and
      comes back while another page shows comes back plain.
    - `CursorController.setVanishedFieldTarget`: when its field vanishes, the cursor goes to the field the page names
      (the first ident cell of a waypoint page), and the provider is told which field went, from which the continuous
      nearest tells that the rank stop went.
    - `MainPage.popPage(page?)` removes a pushed page by identity, so that a page that pops itself late (the creation
      of a user waypoint, after its answer) leaves the NRST menu pushed above it in place; it fixed a race the review
      found.
    - `PageTreeController.showFirstPage(type, prepare?)`, page 1 of a type as the base page with the waypoint set
      before the stand-in is chosen, for the menu's ENT.
    - While the step out of the nearest list still loads, a clockwise click chains from the scan list's first entry
      and a counter-clockwise click goes back to the last rank, so that no click is lost on a slow load.
    - From the final review: the USR list follows the repository's sync topic (a search at the next calculation tick
      on every addition, move or removal, and `list('USR')` leaving out a waypoint the repository no longer holds in
      the meantime), because a waypoint deleted on OTH 4 stayed in the list up to 16 s and the NRST menu showed and
      saved it; and the APT list filters again on a change of the altitude unit of SET 8, which only SET 6 did before.
- **`NearestAirportFinder.ts`** in the block's "Starts from" is the KLN 90B's spoofer (#465), not a nearest page; block
  7b no longer names it.
- **The KLN 90B's tests changed beyond their import paths** in one place, which the maintainer is told of:
  `NearestListSurfaces.test.ts`, which stayed in `kln90b`, builds the airport list with a position function and the
  core's settings type.
- **The tick cost,** measured on 2026-12-06 with a throwaway benchmark in Node, the lists full (nine each, the INT list
  holding its 30 results), a repository of 500 user waypoints within 200 NM, 200 repetitions with the first and cold
  run left out:
    - The refresh of bearing and distance in all five lists, every calculation tick: 0.015 ms (at most 0.034 ms).
    - A search's answer, the session's search replaced by full turnovers (nine added and nine removed, 30 of each for
      the INT list): the diff, the loads and the sort took at most 0.39 ms for one list (the INT list; 0.02 ms its
      median) and 0.42 ms for all five summed (0.05 ms the median). The five lists are requested together at the
      power-on and share their period, so they search in the same tick; the sum is the worst tick, 4.2 ms at ten times
      slower, against the bar of 33 ms.
    - The USR list's real search, which runs in JS in the sim too (the repository's session): 0.02 ms (at most
      0.05 ms) with its answer handled, the same with the waypoints stored in the order of their latitude. The INT
      list's real search of 30 through the memory fake took at most 0.37 ms, the fake's cost.
    - `NearestStateTick` with all five types on their last rank: at most 0.04 ms. A page's rank look-up in its display
      tick: below 0.01 ms.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 7a").

**Goal:** the NRST button, the nearest airports, VORs, NDBs, intersections and user waypoints, and SET 6.

- **Guide:** 3-26 to 3-29 (the menu, the lists, the rank, SET 6, the continuous nearest), 3-45 to 3-47 and 3-49 to
  3-51 (the nearest layouts).
- **Builds:** the NRST menu; the nearest lists of airports, VORs, NDBs, intersections and user waypoints in front
  of the waypoint pages, with the rank, the nearest-page layouts and the continuous nearest; SET 6.
- **Starts from:** `NearestList.ts`, `controls/selects/NearestSelector`, `controls/*CoordOrNearestView`,
  `pages/left/Set3Page`.
- **Done when:** NRST and ENT show the nearest airport, and every waypoint entry of the menu leads to its list.

### 7b. Nearest: SUA 1 and 2, FSS, CTR

**Done 2026-12-06** on the branch `kln89-session7b-nearest`. The design is
[docs/superpowers/specs/2026-12-06-session-7b-nearest-design.md](superpowers/specs/2026-12-06-session-7b-nearest-design.md),
the plan [docs/superpowers/plans/2026-12-06-session-7b-nearest.md](superpowers/plans/2026-12-06-session-7b-nearest.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 11 and UI 12). The core changed first, each
change a commit of its own without a KLN 90B behavior change:

- **The grouping's name key from the caller** (`AirspaceAreas.ts`): `groupAirspaceAreas` and
  `AirspaceAreas.groupedAreas` take a `SectorKey`, a function from a boundary to the key by which its sectors join;
  `DEFAULT_SECTOR_KEY` is the KLN 90B's, the type and exact name of a Class B or C. The key of an area with a name key
  is now that key.
- **The nearest border point** (`BoundaryUtils.nearestEdgePoint`, and `nearestEdgePointOfArea` in `AirspaceAreas.ts`):
  the point and its distance; `distanceToBoundaryNm` uses it with the same results.
- **`NearestFss.ts` moved to the core** from the KLN 90B, its page numbers named `KLN 90B`.
- **The Center look-up of the KLN 90B's OTH 2 moved to the core** as `CenterFrequencies.ts` (`centerFrequencies`: the
  frequencies of the Center sectors, once each, sorted); `Oth2Page` calls it.
- **`TerminalAirspace.ts`,** with #571: `hasTerminalCeiling` and `isEnRouteBlock`, the en-route rule both units use.
- **The core's `MemoryFacilityClient`** records every boundary search (`boundarySearches`, with the session's type
  mask) and can cut a capped search farthest-first (`boundaryCut`), a model of the sim, which cuts in no order of
  distance.

**The KLN 90B's fixes,** found by the session's sim measurements and fixed in it at the maintainer's request (design,
section 11), each a `fixes #NN` commit with its tests:

- **#571:** the airspace alert and `AirspacesAlongRoute` (TRI 2, 4 and 6, both its searches) skip a Class B or C with
  an unlimited ceiling or one stored MSL above FL195 (`isEnRouteBlock`), Europe's en-route blocks.
- **#570:** the alert searches the circle of its next 10 minutes (`alertSearchCircle`) with the cap 5000
  (`ALERT_SEARCH_CAP`), instead of 100 NM with a cap of 100 that the sim filled in no order of distance.
- **#572:** TRI 2, 4 and 6 search the route in circles of at most 25 NM, each with the cap 5000, instead of 100 NM
  and 200.

The KLN 90B's tests changed only by the tests these fixes added (the unit and the render `AirspaceAlert.test.ts`,
`AirspacesAlongRoute.test.ts`) and by comments: one comment of the render `AirspaceAlert.test.ts` names the new search
circle instead of 100 NM, and `NearestFss.test.ts` moved to the core with its import paths and its page numbers
named `KLN 90B`, its tests unchanged. `kln90b/docs/architecture.md` describes #570 and #571.

Against the plan:

- **SUA 2 stays blank, with no CLR jump,** for every type (the maintainer, 2026-12-06, #210), where the block's
  "Builds" had the jump to the airport's frequencies: the sim names no controlling agency and no primary airport, and
  #210 found no rule good enough. Two comments on #210 record what the KLN 89 needs if it is reopened. CLAUDE.md
  lists it among the deliberate departures.
- **The en-route rule keeps a ceiling stored above ground or of an unknown type** (a ruling of the build, Task 5): only
  an unlimited ceiling or one stored MSL above FL195 drops a Class B or C. The design's first wording also dropped an
  AGL ceiling, which would have removed real US terminal sectors (the #523 test holds one); the design's section 6.1
  was corrected. The filter of the route intersections in `AirspacesAlongRoute` was kept and pinned, as the design
  wants it in both searches.
- **A floor stored MSL at 0 ft or below is the surface,** as an AGL floor (a ruling of the build, Task 8): the sim
  stores R-4501A as MSL 0 to 2199 ft, so SUA 1 shows its limits as `Below` the ceiling. Class F and G never reach the
  list.
- **SUA 1 without a fix dashes its bearing line,** never `*A/C INSIDE SUA*`, above or below (a ruling of the build,
  Task 12), as the waypoint pages' bearing line without a fix (session 4's call).
- **A rejected SUA search waits for the period** (a ruling of the build, Task 9): the search's center moves when the
  search starts, so a rejected search counts as a search for the jump rule, and the next one comes after 16 s, as the
  core's `NearestList` waits. A fix round that moved the center only with an answer was reverted: after a jump, a
  failing search then retried at every tick and posted an error each second. A power-on during a search lets its
  answer install the list but not adapt the radius.
- **The placeholder of session 7a stayed until the last page task** (a ruling of the pre-flight scan): the CTR task
  took `CTR?` from it, the FSS task `FSS?`, and the SUA task deleted the placeholder with `SUA?`, where the
  plan had the first page task delete it while the other two choices still needed it.
- **The copies of a Center sector collapse into one frequency** (a ruling of the build, Task 10): the sim holds each
  sector twice with the same frequency, and the sectors of one Center at Kansas City have boxes of their own, so the
  collapse loses nothing.
- **The FSS page has its name line of its own** (`fssNameLine` in `NearestFssPage.tsx`, one line of 16 cells), where
  the design gave the core's `fssNameLines` a parameter for the line length; the core's function keeps its two lines
  of 11 for the KLN 90B, unchanged.
- **Additions beyond the plan:** `FourLinePage.closesForNearestMenu`, by which NRST over a page the menu opened pops it
  before it pushes the menu (`MainPage.nearestPressed`), so that CLR on the menu returns to the page before the first
  NRST; the harness's `navdata` in the booted unit, the memory navdata with its record of the boundary searches.
- **The halving of the SUA radius has no margin** (accepted in the review of Task 9, as the design allows): near half
  the radius the radius can swing between doubling and halving; the later searches are cheap differences.
- **The sim checks of the session** (the debugger, 2026-12-06): before the design, around Kansas City, Seattle,
  Memphis, London and Frankfurt, how the sim holds the Centers, the special use airspace, its copies, the TMAs and
  CTAs and the en-route blocks, and that a capped search is cut in no order of distance (design, section 3); the
  stall of a first answer by its radius (section 10); APT 1's airspace row and OTH 2's Centers below their caps
  (section 11). After the build, the power cycle near EGLL (below).
- **The trainer check of the session** (2026-12-06): the FSS and CTR pages, their keys and the `No Nrst` of `SUA?`
  without airspace, in [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 7b) with its
  report `docs/kln89-trainer-data/2026-12-06/report-fss-ctr.md`. The trainer's database has no special use airspace.
- **The maintainer's screenshots left the repository** (commit `31db0853`): the screenshots of the trainer checks go
  to the maintainer's local library, one folder per date and check, and the reports name them by their file names;
  session 7a's screenshots were removed from `docs/kln89-trainer-data/2026-12-06/nearest/`. The root CLAUDE.md and
  CLAUDE.md say so.
- **The tick cost:**
    - The sim, before the design (design, section 10, the maintainer's PC): the stall of a boundary session's first
      answer grows with the boundaries handed over, about 35 to 55 ms at 25 NM around London (592 boundaries),
      60 to 75 ms at 50 NM, 440 to 575 ms at 100 NM (3463) and 1.2 to 1.6 s at 200 NM; later searches of a session
      hand over the difference and stalled nothing. Hence the adaptive radius.
    - Node, after the build (Task 13, a throwaway benchmark, a fresh list per run, its first answer handled: filter,
      grouping, distances, the five): 25 NM, 557 boundaries in 41 areas, median 0.19 ms, at most 2.1 ms; 50 NM, 1015
      in 130, median 0.49 ms, at most 3.0 ms; 100 NM, 2388 in 446, median 1.29 ms, at most 8.1 ms (about 12 ms scaled
      to London's 3463). The refresh of the five every calculation tick: at most 0.034 ms. The SDK's `LodBoundary`
      building took 18 to 27 ms in all, spread over frames by the SDK in slices of 0.5 ms. At ten times slower the
      handling stays under the bar of 33 ms at 25 and 50 NM; the maxima look like garbage collection or compilation
      spikes.
    - The sim, after the build (2026-12-06, near EGLL, built from `b5fea5ec`): a power cycle by the unit's own
      handler stalled nothing (the largest frame gap 60 ms after the power-on against 60 ms before it, 40 s recorded),
      because the SUA session survives the power cycle and its first search after it is an empty difference. The
      costly first answer comes at a flight load (a new session) and after a jump, about 35 to 55 ms of the sim's
      handover at 25 NM around London plus the handling. The flight load itself was not measured: it needs a reload
      of the instrument.
    - **Accepted risks:** the first answer at 25 NM in Europe is above the bar at ten times slower, and no radius
      avoids it; it comes once per flight load and after a jump. **The 100 NM case** (the ruling after Task 13): no cap
      on the growth, because the radius reaches 100 NM only where fewer than five areas lie within 50 NM, which is
      sparse and cheap; a jump resets it to 25 NM, and a gradual entry into a dense region halves it after one search.
      If that is wrong, one search costs about 100 ms at ten times slower, once, while flying from a sparse region
      into a dense one. London at 100 NM is hypothetical: the radius never grows there.
- **The cost of #570 and #572 on the KLN 90B, accepted by the maintainer (2026-12-06).** The alert's circle grows with
  groundspeed (about 41 NM at 450 kt, roughly design section 10's 50 NM case in Europe): its first answer may stall
  about 60 to 75 ms on the maintainer's PC, where the old cap of 100 also bounded the answer. The maintainer accepted it
  fully: it comes once, at the start. Not measured: the difference answers in a turn, and the TRI circles of 25 NM with
  the cap 5000, which hand over up to about 590 boundaries each around London where the old cap allowed 200 (TRI shows
  COMPUTING).
- **The calls of the session** are in "Left for later" ("No source: the calls of session 7b").

**Goal:** the rest of the NRST menu: the nearest special use airspaces, flight service stations and center
frequencies.

- **Guide:** 3-29 to 3-32 (SUA 1 and 2, FSS, CTR), appendix D (the Center codes).
- **Builds:** the nearest special use airspaces (SUA 1, SUA 2) with the jump from SUA 2 to the airport's frequencies;
  the nearest flight service stations (the FSS pages); the center frequencies (the CTR page); the choices `SUA?`,
  `FSS?` and `CTR?` of the NRST menu leading to them.
- **Starts from:** the core's `NearestUtils.ts`, `AirspaceAreas.ts` and `BoundaryUtils.ts` (moved in session 5),
  `NearestFss.ts`, `FirMap.ts`, `Oth1Page` (flight service stations), `Oth2Page` (center frequencies); the KLN 89's
  `NearestMenuPage.tsx` (session 7a).
- **Watch:** the KLN 89 also has nearest airspaces, which the KLN 90B lacks; nearest airspace cannot be checked in the
  trainer; SUA 1 says whether the aircraft is above or below, from the altitude and barometer values of session 2.
  What 7a learned: the menu's `SUA?`, `FSS?` and `CTR?` led to a placeholder of session 7a, pushed in the menu's
  place, which this session replaced by the pages and deleted; ENT on a choice goes through `NearestMenuPage.choose`,
  and a waypoint type shows its page with `MainPage.showFirstPage`. The core's `NearestList` and the KLN 89's
  `NearestLists` cover only facility searches; the airspace search is `NearestUtils`, which the KLN 89 already opens
  (with `{vorSearches: false}`).
- **Tick cost:** measure the nearest airspace search.
- **Done when:** every entry of the menu leads to its list.

### 8a. Direct To, the status column, NAV 1 and the waypoint alert

**Done 2026-12-06** on the branch `kln89-session8a-direct-to`. The design is
[docs/superpowers/specs/2026-12-06-session-8a-direct-to-design.md](superpowers/specs/2026-12-06-session-8a-direct-to-design.md),
the plan [docs/superpowers/plans/2026-12-06-session-8a-direct-to.md](superpowers/plans/2026-12-06-session-8a-direct-to.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 13, UI 2, UI 4, UI 9 and UI 10). The KLN
90B's navigation engine moved to the core first, after cuts in `kln90b`, each cut and each move a commit of its own
without a KLN 90B behavior change:

- **The sensors** (`klncore/src/data/navdata/NavSensors.ts`): the engine reads `NavInputs` (the receiver as the core
  interface `NavGps`, the indicator's course, the air data) and writes `NavOutputs`; the KLN 90B's `Sensors` meets
  both as it is.
- **The state:** the core part of the navigation state is the class `NavState` (`klncore/src/data/NavState.ts`, with
  `resetForPowerOn()`), which the KLN 90B's `NavPageState` extends; a field went where its readers are.
- **The settings:** the core's settings type gained `activeWaypoint` and `turnAnticipation`, and the engine reads the
  core's `NavPlaneSettings` (the OBS target and the LEG/OBS switch).
- **The messages:** `ModeController` publishes a `NavMessage` (`NavEvents.ts`) in place of a status line text, and the
  KLN 90B maps every message to its status line in one place (`NAV_MESSAGES` of `KLN90BCore`).
- **The flight plan's sizes** come from the plan's creator (`FlightplanSizes`; the KLN 90B passes
  `KLN90B_FLIGHTPLAN_SIZES`, the KLN 89 `KLN89B_FLIGHTPLAN_SIZES`); `ArcData` is a type of its own in the core; the
  distance to the destination left `FlightplanUtils.ts` for `DestinationDistance.ts`; `roundBearing` moved to the
  core's `Bearing.ts`.
- **The output filter's tick** takes the outputs it drives instead of the `Sensors`, and the harness's pilots take the
  roll command's LVar from their caller.
- **The moves:** `KLNNavmath`, `ObsGeometry`, `SequencingGeometry`, `SustainedCondition`, `SignalOutputFilter` with
  `SignalOutputFillterTick`, `Flightplan`, `ActiveWaypoint`, `NavState`, `WaypointAlert`, `DestinationDistance`,
  `ModeController` and `NavCalculator`, with their unit tests; the KLN 90B's render and flight tests of the engine
  stayed in `kln90b`. The flight support of the tests (`Aircraft`, `World`, `geo`, `Recorder`, `pilots`) moved to
  `klncore/testing/flight/` with its tests, and a new core test runs the engine over fake sensors
  (`klncore/testing/nav/fakeNav.ts`, `NavEngine.test.ts`).

The KLN 89 then runs the engine on `memory.nav` and writes the GPS SimVars behind `Output.WriteGPSSimVars`; it has the
deviation indicator from composed glyphs (also on the Self Test page, where the glyph `self-test-cdi` went), the live
status column, NAV 1, the Direct To page, the arrow of the active waypoint on the waypoint pages, and the flight stage
of its tests. Against the plan:

- **Block 8 was split** into 8a and 8b by the maintainer (2026-12-06), as an exception for this block only, not a
  pattern for later blocks: 8a the engine, Direct To, the status column, NAV 1, the alert and the flight stage; 8b the
  messages, NAV 2, NAV 3, the power cycle and OTH 4.
- **`NavInputs.gps` is a core interface `NavGps`** of the members the engine reads, which the core's `GPS` meets, so
  that the core's fake receiver needs no cast. It has more members than the plan listed: the engine reads the RAIM
  state and its prediction too.
- **`startPageWaypoint`, `rollSteeringLatch`, `userMagvar` and `isSelfTestApproved` stayed in the KLN 90B's
  `NavPageState`,** where the design put the first two into the core: a field goes where its readers are, and only
  KLN 90B code reads them. 8b moves `startPageWaypoint` to the core if the KLN 89's first page after the start-up needs
  it.
- **`legsFit` keeps the plan's index** (`legsFit(fplIdx, legs, enRoute, procedure, sizes)`), which the plan dropped: a
  numbered plan has only the en-route limit, FPL 0 both.
- **`DbarOutput` and `EXACT_DBAR` stayed in the KLN 90B's `Sensors.ts`:** the moved filter does not use them, and a
  move would be one in advance.
- **The KLN 89's `NavState` is created once and reset in place at every power-on,** where the design had it made fresh,
  by the rule of the volatile memory. The reset drops the Direct To; 8b decides the short power-off.
- **The deviation bar pegs at 38 dot columns right of the center** (the trainer, 2026-12-04), not at 35 as the plan
  had it; the left peg at -37 is a call (-38 would leave the eleven cells). The triangle is drawn over the bar with a
  dark dot beside it, as the trainer shows, not as a plain union of the two.
- **The cursor's underline is inverted under the bar,** a hole of two dots, as the trainer shows; only the composed
  glyphs of the indicator invert it, and every other glyph keeps an unbroken underline (a ruling of the build).
- **`CDI Scale:5.0nm` stays in nm** in every unit of SET 8, a fixed text until session 13 (design, section 7.4),
  against the rule that every value takes the unit of SET 8. Session 13 owes it.
- **CLR with the cursor off steps line 2 of NAV 1 only,** where the design's sentence could be read as both lines (a
  call, and a candidate for a trainer check).
- **The plan's ETE example was corrected to the arithmetic:** 2.9 NM at 179 kt is `:58`, because the trainer's 2.9 NM
  was itself a rounded display; the test holds 2.94 NM as `:59` and 2.925 NM as `:58`.
- **The KLN 90B's tests changed beyond their import paths** in places the maintainer is told of, no assertion among
  them: the tests that build a `Flightplan` pass the KLN 90B's sizes; two tests wrap the settings in `coreSettingsOf()`;
  the test of the distance to the destination left `FlightplanUtils.test.ts` with the function; the tests of the moved
  flight support moved with it (the plan kept them in `kln90b`), the aircraft's test with a roll command LVar of its
  own.
- **The commit `17989133`** names the KLN 90B's guide in two comments of `NavState` that its move missed; it goes into
  the move's commit at the squash.
- **Additions beyond the plan:** `WaypointEditor`'s options `presented` (a default in reverse video with the Ent
  prompt) and `opened`; `FourLinePage.shownWaypoint()` and `showsActiveWaypoint()`; `CyclicField` texts as functions
  read at each tick; `UnitFormat.speed`; `MainPage.directToPressed`; the harness's `navigation.ts` and the deviation
  decoder (`test/harness/render/deviation.ts`).
- **The trainer check of the session** (2026-12-06, before the design): the Direct To page and its default, the
  cancel and the recentering, the status column, NAV 1 and the alert, in
  [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 8a) with its report
  `docs/kln89-trainer-data/2026-12-06/report-direct-to.md` and the alert frames beside it. The look of `FLAG` on NAV 1
  was read from its screenshots during the build and added to the block.
- **The tick cost,** measured on 2026-12-06 with a throwaway benchmark in Node: the booted KLN 89 with the test
  database, every nearest list running, a Direct To of 18 NM, the aircraft moved every tick, 1000 ticks after 50 left
  out, three runs:
    - `ModeController` and `NavCalculator` together: median 0.012 ms, at most 0.13 to 0.15 ms.
    - The whole calculation tick (the inputs, the refresh of the nearest lists, the SUA list, `NearestStateTick` and
      the engine; a search's answer is handled outside the timed call, and session 7a measured it): median 0.028 ms,
      at most 0.19 to 0.22 ms.
    - The 16 Hz signal tick: median below 0.001 ms, at most 0.017 ms.
    - At ten times slower all of it stays far below the bar of 33 ms: the engine without a plan costs what the design
      expected.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 8a").

**Goal:** the unit navigates to a waypoint and shows it.

- **Guide:** 3-32 to 3-35 (Direct To, waypoint alerting), 3-36 to 3-38 (NAV 1), 3-8 to 3-10 (status column), 4-9
  (the alert with and without turn anticipation), 3-3 (the Self Test page's indicator).
- **Builds:** the active waypoint and the navigation calculation in the core; the Direct To page with the rules for
  its default ident, the cancel and the recentering; the waypoint alert before a Direct To waypoint; the live status
  column (distance, ident or ground speed, mode); NAV 1 with the deviation indicator and its cyclic lines; the arrow
  of the active waypoint on the waypoint pages; the flight stage of the tests, with the navigation outputs its pilots
  steer by.
- **Starts from:** `ActiveWaypoint.ts`, `NavCalculator.ts`, `KLNNavmath.ts`, `WaypointAlert.ts`,
  `pages/left/DirectToPage`, `Nav1Page`, `controls/displays/DeviationBar`, `test/harness/flight/`.
- **Watch:** the Direct To rules that name FPL 0 and NAV 4 wait for sessions 11 and 12; the VNAV line of NAV 1
  waits for session 14 and the CDI scale line for session 13; the active waypoint must not be tied to the KLN 90B's
  flight plan size. `NavCalculator.ts` brings the flight plan model, the mode controller and the sequencing geometry
  with it ("What holds in every session"), and it writes the outputs the harness's pilots fly by (the steering
  command, the GPS SimVars). Those come with it here; session 9 owns every other output.
- **Done when:** a flight test flies a Direct To with the status column, NAV 1 and the alert as the guide says.

### 8b. The message page, NAV 2, NAV 3 and the active waypoint over a power cycle

**Done 2026-12-07** on the branch `kln89-session8b-messages`. The design is
[docs/superpowers/specs/2026-12-07-session-8b-messages-design.md](superpowers/specs/2026-12-07-session-8b-messages-design.md),
the plan [docs/superpowers/plans/2026-12-07-session-8b-messages.md](superpowers/plans/2026-12-07-session-8b-messages.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1, Core 2, Core 6, Core 11, Core 13, UI 0,
UI 1, UI 2, UI 4, UI 7, UI 9, UI 10 and UI 13). The KLN 90B's message model moved to the core first, after a cut in
`kln90b`, each cut and each move a commit of its own without a KLN 90B behavior change:

- **The cut:** `ScratchpadMessage`, `AirspaceAlertMessage` and `InsideAirspaceMessage` left `MessageHandler.ts` for
  `kln90b/src/data/StatusMessages.ts`, because they read the KLN 90B's sensors and status line.
- **The moves:** `MessageHandler.ts` (`Message`, `OneTimeMessage`, `MessageHandler`) to `klncore/src/data/`, with a core
  test of its own; the 5-minute rule of a power-off (`RESET_TIME`, `isLongInterruption`) to `klncore/src/PowerEvent.ts`,
  which the KLN 90B's `VolatileMemory.reset` calls; `startPageWaypoint` from the KLN 90B's `NavPageState` to the core's
  `NavState`; and the restore of the last active waypoint from `KLN90BCore.asyncInit` to the core's
  `restoreLastActiveWaypoint` (`klncore/src/data/flightplan/LastActiveWaypoint.ts`), with a callback for a missing
  waypoint, from which the KLN 90B posts `WAYPOINT x DELETED` with its conditions of #461 and #542.

The KLN 89 then has the message handler, ticked last in the calculation tick and cleared at every power-off; the `M`
prompt, which the status column pulls from the handler; the message page with its keys, and MSG over the pushed pages;
the course message after a Direct To, the message of a full remark store, `WPT xxxxx Deleted` and the message of a
failed self test; the boot that waits for the last active waypoint under the Power-On page; the Direct To kept over a
power-off of less than 5 minutes; the first page after the start-up by the last active waypoint; NAV 1's CLR with the
cursor off doing nothing; NAV 2 with its two formats and its reference, and the Save page through the creation it
shares with the USR pages; NAV 3 with its flight timer; OTH 4's arrow and refusal; and a flight test of the course
message and the flight timer. Against the plan and the roadmap's block:

- **The boot waits for the last active waypoint,** as the KLN 90B's does (the maintainer, 2026-12-07, after the
  builder check of the design): the restore is awaited before `NavState` is built, so that the first page is right
  also for a flight loaded with the engine running. That ends the rule of session 2 that the boot does not wait for the
  facility database. The power supply is built before the awaited work, as `KLN90BCore.asyncInit` builds it.
- **The Power-On page covers the wait,** as the KLN 90B's Turn-On page does (the maintainer, 2026-12-07): a power-on
  with the engine running shows the Power-On page without the dark screen, the animation and the logo until the boot is
  done, and one by the knob holds the Power-On page after its time until then. A slow but answering database keeps the
  pilot there up to the hang time of 60 s; how long it is in the sim is for the maintainer's next look.
- **A boot that hangs fails the self test** (#416, as on the KLN 90B; built here because the wait lets a hang block the
  start): the error page shows the KLN 90B's text of the hang, copied because `WelcomePage.hangMessage` is private to
  `kln90b`; the Self Test page shows `Fail`; the message `Data base Error:Publ` / `Data Not Usable` / `Service Required`
  is listed. The failure is a flag of the volatile memory (`selfTestFailed`) for the power-on the hang held up, or for
  the next one when the unit was off at the hang; later power-ons pass again.
- **The course message's power-on rule** (a ruling of the build): the power-on always disarms the course message and
  forgets the last track only when the Direct To did not survive it, as section 7.5 of the design says; the brief had
  it forget the track at every power-on.
- **The prompt asks each message's `isConditionValid()` in every display tick** (a ruling of the build), so that the `M`
  goes off in the tick that leaves the message page, as the trainer shows, and not a calculation tick later. A message
  of the KLN 89 therefore needs a condition that is pure and cheap (CLAUDE.md).
- **NAV 2 came before its Save page** (a ruling before the build): NAV 2 was built with ENT doing nothing, and the Save
  page's task added the push, because the plan had NAV 2 push a page that did not exist yet.
- **The shared creation** is `data/UserWaypointCreation.ts`: `storeUserWaypoint` and `moveUserWaypoint` (not the plan's
  `addUserWaypoint`, which the harness already has), with `lowestFreeUsrIdent` and `storedUserWaypoint` beside them.
  USR 1's and USR 2's moves use `moveUserWaypoint` too, and `WaypointPage.showWaypoint` came for the Save page's USR 1.
- **The Save page's outer knob stops at the first character** (design, section 8.2), where the trainer goes on to the
  mode field `Leg`: no page has a stop there before session 13 ("Left for later", session 13).
- **`ReferenceMeasure.ts`** (`measureFromReference`) is shared by NAV 2, INT 2 and USR 2, without a change of the
  latter two.
- **Additions beyond the plan:** `FullScreenPage.keepsPageBar()` and `MainPage.isPageBarShown()`, so that the message
  page keeps the page bar of the page beneath; `WaypointListPage.refusal()`, the hook of OTH 4's refusal; `ACTIVE_ARROW`
  exported from `Format.ts`; `controls/editors/IdentEditor.tsx`, the ident of the Save page without the fill-in; the
  harness's `BootOptions.waitForBoot`, `HeadlessUnit.booted`, `powerCycleToFrame(unit, offMs)` and `clearMessages`; the
  core's `FakeNav` exposes its bus. The KLN 90B's `MessageHandler.test.ts` stayed in `kln90b`, because it also tests
  `ScratchpadMessage`.
- **Existing tests changed:** the tests that relied on a Direct To dropped at every power-on power off for 6 minutes;
  the tests that read the prompt cells after a Direct To clear the course message first; NAV 1's tests that stepped
  line 2 with the cursor off turn the cursor on first; the Direct To test of an OTH 4 deletion of the active waypoint
  removes it from the repository instead, since OTH 4 refuses.
- **The trainer checks of the session** (2026-12-06, before the design): the course message, the first page after a
  relaunch and NAV 1's CLR; the full remark store, which showed that the trainer has no limit and found both texts in
  its program file, with `OTH 5` and not the guide's `OTH 4`; and NAV 2, the Save page, NAV 3 and OTH 4. All in
  [the trainer record](../../docs/kln89-trainer-record.md) (the blocks of session 8b) with their reports
  `docs/kln89-trainer-data/2026-12-06/report-session-8b.md`, `report-session-8b-remarks.md` and
  `report-session-8b-nav.md`.
- **No tick cost was measured:** the only new search is NAV 2's nearest VOR every 10 s while the page shows, the
  search INT 2 and USR 2 already run, and the prompt's check of each message is a few comparisons per display tick.
- **The Direct To page's cursor and its blank field** (the maintainer's sim check after the close of the block,
  2026-12-07, and a trainer check the same day, `docs/kln89-trainer-data/2026-12-07/report-direct-to-cursor.md`): the
  page of session 8a had no way to turn its cursor off, and its blank field did not flash. Fixed here: CRSR turns the
  cursor off (the page id `DIR`, five steady dashes, the default or the typed letters dropped), CLR, ENT and D-> then do
  nothing, and the knobs, pushed or pulled, close the page and act on the page beneath; CRSR turns it on again on a
  blank field. A blank field shows five dashes over its underline that flash as a data field's. Session 8a's design had
  the page consume both knobs and CRSR; that now holds only with the cursor on.
- **The last waypoint of each waypoint page loads at the power-on** (the maintainer's sim check after the close,
  2026-12-07): a waypoint page loaded its type's last waypoint only when it was first shown, so it showed dashes for
  about a second, also after every power cycle. `data/LastWaypoints.ts` now loads each type's saved waypoint, or the
  scan list's first entry, at every power-on; a start with the engine running waits for the saved ones under the
  Power-On page, at most 10 s and not after a hung boot.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 8b").

**Goal:** the rest of the old block 8: the unit tells the pilot its messages, shows NAV 2 and NAV 3, and keeps the
active waypoint over a power cycle.

- **Guide:** 3-17 to 3-18 (the message page), appendix B (the messages), appendix C (the scratchpad texts), 3-38 to
  3-40 (NAV 2, NAV 3), 3-7 (the first page after the start-up), 3-65 (OTH 4), 4-31 (a user waypoint at the present
  position).
- **Builds:** the message handler, the `M` prompt of the status column and the message page; the first messages,
  among them `GPS Course is` with the new desired track, which the trainer raised at every new or recentered Direct To
  (the trainer record, 2026-12-06); MSG over the Direct To page, which drops the page as NRST does; NAV 2 with the
  reference waypoint and `Save WPT at`, which stores the present position as a user waypoint `USR##` (4-31) through
  the USR pages' creation (`UsrPage.createWaypoint`); NAV 3 with the departure and flight times; the active waypoint
  restored after a power cycle, and its page as the first page after the start-up (3-7), with `startPageWaypoint`
  moving to the core's `NavState` if the KLN 89 needs it there; in OTH 4 the arrow at the active waypoint and the
  refusal to delete it; the entries of "Left for later" under session 8b.
- **Starts from:** `MessageHandler.ts`, `PersistentMessages.ts`, `controls/MessagePage`, `Nav2Page`, `Nav3Page`,
  `pages/right/Dt4Page` (the times), `PageManager.startMainPage` and `VolatileMemory.reset` (the start page, #422);
  the KLN 89's `DirectToPage.tsx`, `Oth4Page.tsx`, `VolatileMemory.ts` and `controls/StatusColumn.tsx` (the prompt
  cells) of session 8a.
- **Watch:** the short power-off rule of the Direct To: the KLN 89 drops it at every power-on now
  (`VolatileMemory.reset`), while the KLN 90B keeps it across a power-off shorter than `RESET_TIME`, and the trainer
  record of 2026-10-25 saw the Direct To dropped at a relaunch of the trainer, not at a timed power-off (#422); decide
  it from the guide and, where it is silent, the trainer. The engine imports neither `MessageHandler.ts` nor
  `PersistentMessages.ts`, so whether they move to the core is this session's choice. The message prompt is still the
  bus event of session 1, kept in the cache; "Left for later" asks for a pull instead.
- **Done when:** every Direct To raises its course message with the `M` prompt and the message page shows it, NAV 2
  and NAV 3 show their values, and a power cycle brings back the active waypoint and its page.

### 9. Outputs to the aircraft

**Done 2026-12-07** on the branch `kln89-session9-outputs`. The design is
[docs/superpowers/specs/2026-12-07-session-9-outputs-design.md](superpowers/specs/2026-12-07-session-9-outputs-design.md),
the plan [docs/superpowers/plans/2026-12-07-session-9-outputs.md](superpowers/plans/2026-12-07-session-9-outputs.md),
[docs/architecture.md](architecture.md) describes what was built (Core 1, Core 3, Core 4, Core 5, Core 13, Core 14,
Core 15, UI 4, UI 7 and UI 13), and the new [docs/aircraft-interface.md](aircraft-interface.md) lists every H event,
LVar, SimVar and `panel.xml` key for aircraft developers until the wiki has pages for the KLN 89. Nothing moved to the
core: the KLN 90B's `SensorsOut` is mostly ARINC 429 and failure ports, and its `SimVarSync` imports the KLN 90B's UI,
so the KLN 89 has its own of both.

The unit's identity became `KLN89`, without the B, as a commit of its own before the outputs (the maintainer,
2026-12-07): the `panel.xml` instrument name, the storage prefix `KLN89.<ATC MODEL>.profile_1` (the data saved under
`KLN89B.` is not migrated), the internal events `KLN89_Internal_*` and every LVar, `L:KLN89_*`, the power knob's and the
pulled inner knob's included. Only the H events, the names of `BorrowedIdentity.ts` and the package's file names stay
borrowed; file and class names keep `KLN89B`. (The LVars went back to the KLN 90B's names on 2026-12-08, which are
the names this block has below: an aircraft built for the KLN 90B takes them as the unit's state.) Then the outputs: `Interconnect` has one port per real interface, each
documented with its pins and IM pages; `KLN89BNavOutputs(bus, interconnect, hardware)` writes every output on its
port with a `//Real unit:` comment of its pin, its signal and its page; the TO/FROM output `L:KLN90B_HSI_TF_FLAGS` with
the real unit's band of 85 degrees and the fourth state -1 (`data/ToFromOutput.ts`); the RMI bearing on the OBI bus;
`GPS OBS VALUE` and the mode; the WPT and MSG lamps, written by the status column; the self test on the Self Test page;
`L:KLN90B_Rs232OutputTransmitted`; the claim of the GPS SimVars at the boot; `Input.ElectricitySimVar` with
`L:KLN90B_ElectricitySimVarIndex`; and `SimVarSync`, polled every 100 ms from the boot's end, with the aircraft's power,
the hot-swap switch `L:KLN90B_Disabled` (`Hardware.isDisabled`) and the overrides `L:KLN90B_ObsSource` and
`L:KLN90B_WriteGpsSimvars`. `PageProps` has `outputs`. Not written, by the maintainer's decisions: roll steering, the
ARINC 429 LVars, `AnnunTest`, a brightness LVar (never) and the times `GPS WP ETE`, `GPS WP ETA`, `GPS ETE`,
`GPS ETA`. A flight test flies a Direct To and holds the TO flag, the RMI bearing and the WPT lamp before the waypoint
and FROM past it. Against the plan and the roadmap's block:

- **The block's "Done when" named the unit's steering:** there is none (above). The flight test flies by the GPS
  SimVars, as the tests of session 8a do.
- **The NAV/GPS switch and its annunciator are not built:** the switch selects what the indicator shows and is the
  aircraft's; the unit reads whether the GPS is displayed (`GPS DRIVES NAV1`), as it has since session 2. No pin of the
  KLN 89 drives that lamp in the pin lists the design read (IM 2-4 to 2-11).
- **The plan's test case of the band was wrong** (a ruling of the build): its case `(2, 268, 2)` puts the course and
  the bearing 94 degrees apart, inside the band, so it gives -1, not FROM. It became the cases `(2, 268, -1)` and
  `(2, 266, 2)`.
- **The course message's test of the self test** (a ruling of the build): the guard that `CourseMessage` records no
  track during the self test matters only with a fix during the self test and a Direct To set at `Ok?` before the next
  calculation tick, so the test builds exactly that state.
- **`KLN89BNavOutputs` takes the `Hardware`** (a ruling before the build): the hot swap needs the outputs to know
  whether the unit is disabled at a power change, so the hot-swap task added the parameter to the constructor of the
  earlier tasks.
- **The first reading of the aircraft's power applies at once, without a ride-through:** that is the core's
  `PowerSupply` rule, which the KLN 89 takes as it is (a unit that loads without power must not ride through a loss
  that did not happen). Only later losses ride through.
- **The lamps come from the status column under every overlay:** the column ticks, hidden, under every full-screen
  page, so the MSG lamp follows the prompt's state under the message page and the start-up pages too, which is meant.
- **The design said a test pins the guard of `onPowerChange`** through the override of `Output.WriteGPSSimVars`
  (section 7.3, corrected there). What the tests pin is the behavior: a power cycle with the override off writes no
  GPS SimVar. The early return in `claimGps()` mirrors the KLN 90B's `reset()` and is redundant, because every write
  in it goes through `gps()`; no test can tell it from its absence.
- **The entries of "Left for later" under session 9** are all done: the self test's values and lamps, the aircraft's
  power with the ride-through test during the start-up, the test of `InputsTick.onTicksStopped` (through the hot
  swap), the guard of `onPowerChange` (above), and the claim at the boot.
- **No tick cost was measured:** the poll reads a handful of SimVars every 100 ms, as the KLN 90B's does, and the
  outputs add a few writes per calculation and per display tick.
- **No trainer check:** the trainer cannot show external outputs ("What the trainer cannot show").

**Goal:** the aircraft follows the unit. From here on the maintainer can fly every later session's work.

- **Guide:** 3-66 to 3-67 (remote annunciators), 3-3 (what the self test puts on the outputs), 1-1 (interfaces).
- **Builds:** what session 8a left of the GPS SimVars and the autopilot steering; the deviation, flag and course signals
  (the output filter is in the core since session 8a, which writes `GPS WP CROSS TRK` through it); the output to an RMI;
  the waypoint and message annunciators and the NAV/GPS switch with its annunciator; the LVars an aircraft reads and
  writes, behind constants; the aircraft configuration keys that concern outputs; the fixed self-test values; **the
  hot-swap switch** that takes the unit out without a power-off; **the aircraft's power**: the supply read from the
  SimVar that `Input.ElectricitySimVar` names, as the KLN 90B's `SimVarSync` does, into the core's `PowerSupply`. Until
  then the unit follows only its knob.
- **Starts from:** `Sensors.ts` (`SensorsOut`), `SimVarSync.ts`, `Interconnect.ts`, `LVars.ts`,
  `SignalOutputFilter.ts`, `SignalOutputFillterTick.ts`, `RollSteeringController.ts`, `RollSteeringLaw.ts`,
  `KLN90BPlaneSettings.ts`, the wiki pages on the CDI/HSI, the autopilot, the annunciators and hot swapping.
- **Watch:** the aircraft is still one built for the KLN 90B, so every name it reads is borrowed and sits behind a
  constant; the borrowed LVars must not make the KLN 89 read a KLN 90B *setting*; the KLN 89 reads the selected
  course of the indicator and shows it on the self test; the approach annunciators and the GPS APR switch wait for
  session 19.
- **Done when:** a flight test flies a Direct To by the unit's steering, and tests hold every output, the
  annunciators and the hot-swap switch.

### 10 and 11. Flight plan pages, and flying the flight plan

**Done 2026-12-08** on the branch `kln89-session10-flightplans`, the two blocks as one session (the maintainer,
2026-12-07), session 10's part built first as a stop point, which was passed. The design is
[docs/superpowers/specs/2026-12-07-session-10-flight-plans-design.md](superpowers/specs/2026-12-07-session-10-flight-plans-design.md),
the plan [docs/superpowers/plans/2026-12-07-session-10-flight-plans.md](superpowers/plans/2026-12-07-session-10-flight-plans.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1, Core 4, Core 6, Core 13, UI 1 to UI 3,
UI 9, UI 10 and UI 13). The KLN 90B changed first by #575, then its code moved to the core, each cut and each move a
commit of its own:

- **#575** (`fixes #575`, and a follow-up `references #575`): the KLN 90B drops the V1 format of its user waypoints
  and flight plans, `userDataFormat` defaults to 2, and the read is strict V2 (the core's `StoredIcao.ts`,
  `parseIcaoStringV2`; a plan's fly-over trailer must decode; a user waypoint slot must have all its fields), so that V1
  data never turns into nonsense ICAOs: stored data that does not parse is wiped with `USER DATA LOST`. A VOR slot with
  the unsigned variation `00` that versions before #447 wrote still parses (a ruling of the build: wiping those pilots'
  data would be wrong). The follow-up writes the format to storage at every boot, so that every store says 2 on disk
  and a downgrade cannot read V2 slots with the V1 loaders (a ruling of the review).
- **The room logic** (`roomSteps`, `insertLegIntoFpl`, `deleteFrontLegs`, `mayAddWaypointBefore`, `isArcEnd` and,
  with `roomSteps`, `firstLegThatMustStay`) was cut to take the core's `ActiveWaypoint` and FPL 0's own sizes
  (`activeWaypoint.fpl0`) and moved to `klncore/src/data/flightplan/FlightplanEdit.ts`, with core tests at the KLN 89's
  sizes and a procedure leg; `moveArcEntry` and `procedureAirportIndex` stay in `kln90b`.
- **The fly-over trailer** (`FlyOverTrailer.ts`) moved before the store, which imports it (a ruling of the plan).
- **The store:** `UserFlightplanPersistor`, `UserFlightplanLoaderV2` and `services/Flightplanloader.ts` became one
  `FlightplanStore` with the count, the sizes and the messages passed in (`read`, `postDeleted`, `createPlans`,
  `persist`; a read changes nothing and posts nothing), and moved to the core with tests of the KLN 89's sizes and
  messages. The KLN 90B's EFB import posts through the store's `postDeletedMessages`.
- **The fly-over rule** (`FlyOverWaypoints.ts`, #77) moved to `klncore/src/data/navdata/` with the procedures harness
  (`klncore/testing/navdata/procedures.ts`); the harness's own test stays in `kln90b` until `SidStar.ts` moves.
- **The usage lookup** `findUsageInFlightplans` left `TemporaryWaypointDeleter` for `FlightplanEdit.ts`; it returns
  the plan's `idx`, as the old method did (a ruling of the build).
- **The values beside a plan's waypoints** were cut out of the KLN 90B's three D/T pages into one function and moved as
  `klncore/src/data/flightplan/FlightplanColumn.ts` (`flightplanColumn`), computed in the display tick only up to the
  largest index a page shows, into objects the page keeps.

The KLN 89 then keeps its 26 plans in its own slots and restores them at the boot with the last active waypoint under
the hang limit, and wipes stored user data that does not parse with `User Data Base Lost`; it has FPL 0 and FPL 1 to
FPL 25 with their header commands (`Use?`, `Use? Inverted?`, `Copy FPL 0?`, `Delete FPL?`), the rows, the leg symbols,
the column with its live values and its label, FPL 0's view that follows the active leg, the cursor's stops and the
scroll the trainer showed, entering and deleting waypoints by knob and by keyboard, the make-room question and
`Fpl Is Full`, the waypoint type page, the ACT pages with their scan through FPL 0, OTH 4's plan number and its refusal
`Used` / `In Fpl`, NAV 3's ETA at the destination; and of session 11 SET 4, NAV 1's line of a plan leg, the course
message at a turn, the Direct To to a waypoint of FPL 0 with its default from the cursor and its return to the plan,
the flashing arrow on FPL 0 during the alert, and flight tests of the plan. Against the plan and the roadmap's blocks:

- **For the maintainer at the close:**
    - **#575 and its follow-up commit:** the KLN 90B writes `userDataFormat` to storage at every boot (one write per
      boot of the value loaded; the SDK hides its key scheme, so an absent key cannot be detected).
    - **#575's release notes and the wiki** are not in the repository: the release notes of 2.4.0 ask pilots to start
      2.3.0 (the release on master) once before the upgrade, so that their data of version 1 is converted, and the
      wiki's FAQ on stored data needs the same note (the maintainer, 2026-12-08).
    - **Two KLN 90B behavior changes of the cuts,** which no test pinned before: the store's cut posts the
      `WAYPOINT x DELETED` messages of the restore in plan order (before, in the order the plans' loads finished), and a
      restore that fails on one slot posts none from the plans it discards (before, plans that had loaded could post
      theirs beside `USER DATA LOST`; the new order is the more correct one). The column's cut makes D/T 3 show `0`,
      not dashes, beside a numbered plan's waypoint that repeats the one before, as D/T 1 does: a leg to the same point
      keeps its distance and its ETE and copies only the DTK of the row before (a ruling of the build, pinned in
      `Dt3Page.test.ts`).
    - **Open trainer questions:** whether the leg-to glyph of a plan leg flashes on FPL 0 during the alert (4-10 speaks
      of the arrow; only the Direct To's arrow flashes now); runway fixes, which show `I` on the ACT row where the
      trainer showed `T`; and the course message at a turn out of a Direct To to a plan waypoint, which the unit posts
      where the trainer once showed none (2026-10-26, medium, unexplained). The maintainer's answers (2026-12-08): the
      flash and the course message stay open, the latter to be looked at again if there is time; the `I` is a limit of
      the sim's navdata that cannot be fixed ("Known limit: terminal fixes on the ACT row").
- **The Points for the designer of the plan,** settled: a plan slot that does not parse wipes only the plans and keeps
  the user waypoints, as the KLN 90B does (the maintainer: "the same as the KLN 90B"; the design was corrected before
  the plan); `Used` / `In Fpl` shows for the scratchpad's 5 s, not the trainer's "about 6 s", a coarse timing (the
  design is amended); a numbered plan makes room without `roomSteps`, always one waypoint, and never refuses, because
  `roomSteps` protects the legs before FPL 0's active leg and would refuse a numbered plan during any navigation.
- **The rulings of the plan:** the strict V2 forms of a cell and a user waypoint slot; FPL 0's sizes from
  `activeWaypoint.fpl0`; the trailer before the store; the store's API; the column's blank-or-dash rule per unit (the
  KLN 89 dashes an off-plan Direct To in Leg mode, the KLN 90B blanks it), and FPL 0 told apart as
  `fpl === activeWaypoint.fpl0`; the view algorithm of `FlightplanView.ts` and the dashes of Dtk (`----`, like every
  choice but the ETE's `--:--`); the navigation flagged as `nav.distToActive === null`; a scrolled view kept until the
  active leg's instance or the Direct To flag changes; the editor's `closed`; the make-room click applied after ENT (the
  trainer's "last ident used pending" read as the click that asked); the dropping key consumed on `Delete FPL?` (CLR
  and the knobs drop it and do nothing else, a letter does nothing); the waypoint goes in only after the waypoint type
  page answered; the list's rows settable at run time (`setRows`) for `Delete FPL?` over FPL 0; ACT's row 0, page id
  and wrap; NAV 3's ETA by `eteToDest`, so that the time belongs to the name; and a keyboard case on every new page.
- **Settled by the build, the design amended in place:** the ACT pages show the type's value on ACT 1 only, and `A` in
  cell 18 on ACT 2 to ACT 6 of an airport (figure 4-41, the video); the page id follows the shown page's screens,
  `ACT 1` and `ACT+5`, as the type's own pages, where the design had `ACT+n` throughout; no field of the waypoint takes
  the cursor on an ACT page (#546), the bearing line and the remarks do. SET 4 is in capitals (`TURN`, `ANTICIPATION`,
  `ENABLED`, `DISABLED`), as the guide's figures 4-36 and 4-37 and the trainer's screen logs of 2026-10-20 show it. The
  plans and the last active waypoint race the hang limit together, so a hang of the plans also drops a last active
  waypoint that answered.
- **Rulings of the build:** a wiped user waypoint that was the last active also posts `WPT xxxxx Deleted` beside
  `User Data Base Lost`, as the KLN 90B does on its parse failure; the active arrow of a Direct To on FPL 0 hides while
  the navigation is flagged, as the leg symbols do (4-8); the default of the Direct To page from the active waypoint
  keeps its plan index, so that the recentering flies the active copy of a waypoint FPL 0 holds twice (#493), where
  the plan named only the cursor's waypoint; the delete question's underline covers cells 7 to 17.
- **KLN 89 bugs the reviews found, fixed on the side:** the make-room ENT did not ask `roomSteps` again, so a Direct To
  to waypoint 1 set while the question showed let it delete the target (now `Fpl Is Full` at ENT); D-> during the
  delete question or an entry on FPL 0 reset the cursor to the list's first stop and so defaulted to the top row's
  waypoint (now `Field.closeEntry()`, which keeps the row: the default is the waypoint the entry stood in front of).
- **Deviations from the plan's files:** the waypoint type page's hook is in `FlightplanList.tsx`, not
  `FlightplanRow.tsx`; the numbered plans' header (`NumberedFplHeader`) came with the cursor's stops, ahead of its
  commands; NAV 1's "leg symbol" of a plan leg is the active arrow in cell 8, with no glyph in cell 7 (figure 3-111,
  the trainer's screen logs).
- **The leg glyphs** of the font (`leg-from`, `leg-to`, `active-arrow`) match the trainer's dot pictures of the
  session's check row for row, so no glyph changed.
- **Additions beyond the plan:** `FourLinePage.shownFplIdx()` and `hasMoreScreens()`; `WaypointSelector.makeReadonly`;
  `WaypointEditor`'s `closed` and `openEntryCells()`; `Field.closeEntry()`; `PageTreeController.moveSubpage` wrapping
  the screens of a type with one slot; `WaypointListPage`'s `rowText` and `subscribe` returning a list;
  `formatEte` and `INVALID_ETE` moved to `data/Format.ts`; the core's `fakeNav` takes `sizes`; the harness's
  `flightplan.ts`.
- **Existing tests changed:** the unit tests that build the volatile memory pass it the plans; `PageTrees.test.ts`
  lists the FPL, ACT and SET 4 slots as built; `Cursor.test.ts` uses SET 7 as its placeholder page in place of SET 4;
  the course message's unit test "only a Direct To arms it" became "a sequencing outside the engine posts nothing".
- **The entries of "Left for later" under session 10** are done: the prompt's look in the page area (the trainer: as
  built), OTH 4's plan number and refusal, NAV 3's ETA, and the Direct To's cancel with legs in FPL 0. The region filter
  of the user waypoints moved on to the session that brings temporary waypoints (18 or 20). The entry of the lost memory
  under the failure system was corrected: `User Data Base Lost` for stored data that does not parse is error handling
  and came here.
- **The trainer check of the session** (2026-12-07, before the design, with follow-ups on the prompts' underline, the
  ETA's zone and the leg symbols' dots): in [the trainer record](../../docs/kln89-trainer-record.md) (the block of
  session 10) with its report `docs/kln89-trainer-data/2026-12-07/report-session-10-fpl.md`. Not tried there: a
  Direct To to a later plan waypoint and OBS mode with a full plan ("Left for later").
- **The tick cost,** measured on 2026-12-08 with a throwaway benchmark in Node over the flight harness: FPL 0 of 20
  waypoints, 6 NM legs with turns of 60 degrees, 120 kt, 1000 ticks after 50 left out, three runs.
    - The display tick, with each column choice, the cursor off and on, the view at the top and scrolled: median 0.10
      to 0.11 ms in every case, at most 1.01 ms (one outlier); it does not grow with the choice, the cursor or the
      scroll.
    - The calculation tick flying the plan: median about 0.04 ms, at most 0.49 ms, at a turn; a turn costs about 10
      percent over cruise at the median.
    - At ten times slower both stay far below the bar of 33 ms. happy-dom stands in for Coherent GT's DOM, so the DOM's
      cost in the sim is not measured.
- **The calls of the session** are in "Left for later" ("No source: the calls of sessions 10 and 11").

**Goal of block 10:** the pilot creates, edits, stores and activates flight plans.

- **Guide:** 4-1 to 4-9 (flight plans, FPL 0), 4-11 (ACT pages), 4-13 to 4-14 (the cyclic column of FPL 0).
- **Builds:** the flight plan model with the KLN 89's sizes passed in (it is in the core since session 8a); the
  storage of the plans in the KLN 89's own format, and their reload against a changed database with its messages;
  the numbered flight plan pages with their header commands and the distance or course column; FPL 0 with its row
  rules, the leg symbol and the cyclic column; creating a plan, inserting and deleting waypoints, deleting, copying
  and activating a plan, also inverted; the page that asks whether a waypoint is flown as an en route or a
  procedure waypoint (4-3); the ACT pages; the refusal to delete a user waypoint that a plan uses.
- **Starts from:** `Flightplan.ts`, `FlightplanUtils.ts`, `settings/KLN90BUserFlightplans.ts`,
  `UserFlightplanPersistor.ts`, `UserFlightplanLoaderV2.ts`, `services/Flightplanloader.ts`, `FlyOverTrailer.ts`,
  `services/FlyOverWaypoints.ts`, `pages/left/FplPage`, `FplInsertMakeRoomPage`, `MakeRoomPage`, `WaypointTypePage`,
  `controls/FlightplanList*`, `pages/right/ActPage`, `Dt1*` to `Dt3*` (the column values),
  `test/harness/flightplan.ts`.
- **Watch:** the KLN 89's plans are shorter, and FPL 0 grows with procedures; the prompts and the delete gestures
  differ from the KLN 90B's; the column values the KLN 90B shows on its D/T pages are a cyclic column here; the
  trainer record has many FPL checks, among them that an edit of FPL 0 activates the nearest leg (#551).
- **Done when:** a plan can be built, stored, copied, activated in both directions and edited, by knob and by
  keyboard, and is kept over a power cycle.

**Goal of block 11:** the unit flies FPL 0: it sequences, anticipates turns and alerts.

- **Guide:** 4-8 to 4-10 (active flight plan, turn anticipation, waypoint alerting, SET 4), 4-12 (Direct To with a
  flight plan), 3-40 (the ETA of NAV 3).
- **Builds:** sequencing and turn anticipation with their geometry; the waypoint alert before a turn; SET 4; the
  course messages at a turn; Direct To a waypoint of the plan and the return to the plan; the Direct To default
  from the cursor on FPL 0; the live values of the FPL 0 column and of NAV 3; the scrolling of FPL 0 with the
  active leg.
- **Starts from:** `NavCalculator.ts`, `SequencingGeometry.ts`, `WaypointAlert.ts`, `ActiveWaypoint.ts` (the turn
  stack), all in the core since session 8a; `pages/left/Set6Page`; the flight tests of the KLN 90B for sequencing and
  turns.
- **Watch:** the navigation logic is the same in both units as far as the guides tell, and the trainer record's
  turn anticipation checks were all made on a KLN 89; the limits of the lead and the deliberate roll-in are
  recorded there and in the KLN 90B's flight record.
- **Done when:** the flight tests cover sequencing, turn anticipation, the alert and a Direct To inside the plan.

### 12. The NAV 4 map

**Done 2026-12-08** on the branch `kln89-session12-map`, widened by the maintainer at its start to two issues of the
KLN 90B, #576 and #577, so that both units draw their maps the same way. The design is
[docs/superpowers/specs/2026-12-08-session-12-nav4-map-design.md](../../docs/superpowers/specs/2026-12-08-session-12-nav4-map-design.md),
the plan [docs/superpowers/plans/2026-12-08-session-12-nav4-map.md](../../docs/superpowers/plans/2026-12-08-session-12-nav4-map.md),
both in the root because they concern the core and both units, and [docs/architecture.md](architecture.md) describes
what was built (UI 0 to UI 5, UI 9, UI 11, Core 4, Core 6, Part 3), [docs/font.md](font.md) the map's drawing ("The
NAV 4 map"). Two probes in the sim before the design chose how a map is drawn (design, section 4): a canvas in the lit
layer, painted with copies of one pre-drawn dot of the font's size, looked like the font's dots, and a grid of lit
pixels painted only when it changed cost less and spiked less than the KLN 90B's way. The KLN 90B changed first, each
cut and each move a commit of its own:

- **The tooling of the glyph tables** moved to the core: the one parser (`klncore/src/font/GlyphTable.ts`, which the
  build tools, the tests and the maps at runtime use) and the TrueType writer (`klncore/tools/font/truetype.mts`),
  with their tests.
- **#576** (`fixes #576`): the KLN 90B's two fonts, until then committed binaries without a source, became the glyph
  tables `kln90b/font/matrix.glyphs` and `map.glyphs`, read once from the old files (evidence `font`), and its build
  writes the cell font from them. Every glyph renders as before (`FontReference.test.ts`, against a reference written
  from the old files), and the advances are the old ones code point by code point (`FontTables.test.ts`). The parser
  learned pictures of more rows than a cell and the header attributes `left=` and `advance=`; each unit passes its own
  evidence words.
- **#577** (`fixes #577`): NAV 5, Super NAV 5 and APT 3 draw on a grid of lit pixels, symbols and labels plotted from
  the map table with the one-pixel dark outline, all lines first, and the labels at the corner away from the aircraft
  (on APT 3 from the middle of the map), as the KLN 89 trainer showed; the canvas is painted only when the grid
  changed. The map font left the package. The KLN 90B's map snapshots changed only by the outline, the order and the
  labels.
- **The cut and the move** of the drawing: the KLN 90B's sizes and painting were taken out of the classes
  (`MapPixelPainter`, the shortening, the glyphs), then the drawing moved to `klncore/src/map/` (`PixelGrid`,
  `MapGlyphs`, `LabelPlacement`, `MapDrawContext.ts`). Later `klncore/tools/glyphsAsText.mjs`, the import of a glyph
  table as text, moved from `kln90b` to the core for the KLN 89's map.

The KLN 89 then has NAV 4: the map over the page area and all 40 dot rows, with FPL 0's legs and waypoints, the Direct
To line, the aircraft, the nearest VORs and airports and the five nearest special use airspaces, the labels at the
trainer's corner with its flip; north, desired track and track up, NAV 4 leaving the page cycle in TK up without a
track; the range with its list in NM and km, and AUTO; the cursor, `Menu?`, the menu and the declutter; status row 3
as a field of four choices; the scan through FPL 0 that sets the Direct To default; its settings kept over a power
cycle; and a flight test of AUTO and the legs through a sequencing. The frame got a map layer, a grid of text rows
shifted 4 dot rows down, a field a page lends to status row 3, the pull and the push of the inner knob told to the
page, a page told when it shows again, and pages that can be unavailable. Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **Nothing of the session was seen in the sim** but the two probes of the design's section 4. The KLN 90B's fonts
      built from the tables (#576), its maps on the grid and their paint when changed (#577), and NAV 4 as the unit
      draws it (its dots, the canvas in the map layer, the shifted text and its underline) are worth a look.
    - **Super NAV 5's labels** now often stand below their symbols and are clipped at the bottom edge, where the old
      scoring kept them on the map, and a later label can cut an earlier airport's symbol (`superNav5Route.txt`:
      `KAAA` over `KAAB`): the consequence of the trainer's rule, which the maintainer chose for both units.
    - **A package folder built before #577** still holds `kln90b-map.ttf`, which its `layout.json` lists: the build
      does not empty its target, so a release is built into an empty folder (kln90b/docs/font.md).
    - **NAV 4 leaves the cycle below 2 kt** (ruling 11 of the session): the trainer's "1 and 2 kt" were its SET 1
      inputs, which the unit read as `0kt` and `TK ---`, so both are the 1 kt case, and the unit's own track rule (a
      track from 2 kt, 3-43) draws the line.
- **The maintainer's decisions of the session:** the grid of lit pixels and its painting when changed (design,
  section 4, approach A); both units the same (#576, #577), the label placement of the KLN 89 trainer replacing the KLN
  90B's nine positions, and the KLN 90B's maps drawing all lines first; SUA off at every power-on.
- **The rulings of the build** (the ledger of the session): the canvas paints nothing where no 2D context exists, and
  the tests read the grid (happy-dom has none); the parser's evidence words a required parameter, each unit's own; the
  place of a label counted on lit pixels from the symbol's lit box, in both units; the trainer's dump wins over the
  plan's picture of the left cross-track arrow; TK up needs a fix and a track, not an active waypoint; the VOR and the
  airport layers leave out a waypoint of FPL 0 and the Direct To's target, which the plan's layer draws as its square;
  AUTO computed again when the menu changes the orientation; NAV 4's availability by the unit's 2 kt track rule.
- **Settled by the build:** the KLN 89's symbols are centered on their lit rows, by a subclass of the core's context
  (`symbolLeft` and `symbolTop` became protected in the core); `BoundaryUtils.rings` is public for the SUA outline;
  the map is computed every fourth display tick, counted from the page's first tick, so up to a second behind the
  engine; the left cross-track arrow is the trainer's picture within its six lit columns.
- **Deviations from the plan's files:** `FourLinePage.renderMapLayer()` and a map layer in `MainPage` (a shifted element
  inside the placed page area would be a placed element inside another); the glyph `orientation-arrow` (U+E024), the
  menu's up arrow one dot column left, which the cell grid cannot place otherwise; `KLN89BCore.onKeyboardClick`, so
  that a click on NAV 4's row 3 starts no keyboard mode; `FourLinePage.shownAgain()` with `MainPage`'s
  `tellUncoveredPage`, so that the scan field returns to the active waypoint when the Direct To page closes over NAV 4;
  the import of a glyph table as text in `kln90b` first, moved to the core with the KLN 89's map as a move of its own;
  the reader's tests of the shifted grid in the reader's own test file.
- **Existing tests changed:** the KLN 90B's map snapshots (`nav5Route.txt`, `nav5ArcEndOffCircle.txt`,
  `superNav5Route.txt`, `apt3Diagram.txt`) by the outline, the order and the labels; `CanvasDrawContext.test.ts`
  became `MapPixelContext.test.ts` on the grid, its tests of the nine label positions gone with the scoring; the
  harness's Skia reading of a map (`canvasToAscii`, `downsampled`) and its tests gave way to `mapRows`;
  `@napi-rs/canvas` stays for the font reference. On the KLN 89: the font tests without the map font, the
  stylesheet tests with the canvas, `PageTrees.test.ts`, `PageSelection.test.ts` and `PageStacks.test.ts` with NAV 4
  built, `VolatileMemory.test.ts`, `KLN89BUserSettings.test.ts` and `Storage.test.ts` with NAV 4's state and
  settings, and the screen reader's tests with the shifted grid.
- **The entries of "Left for later" under session 12** are done: the SUA list was built for the map and the map uses
  it; `NearestLists.list(type)`, which copies its list, was measured with the map's redraw (below), and the two copies
  a redraw makes cost nothing measurable, so the lists keep their copy.
- **The trainer check of the session** (2026-12-08, before the design, with a follow-up the same day on the labels'
  corner, the nearest layers, AUTO's margin, the text over the map, row 3 and TK up at low speed): in
  [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 12) with its report
  `docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md`. One label reading stays unexplained ("Left for
  later").
- **The tick cost,** measured on 2026-12-08 with a throwaway benchmark in Node over the flight harness: FPL 0 of 20
  waypoints, the aircraft on its 11th leg; nine airports and nine VORs in the lists; five SUA areas (a Class B of three
  sectors of 57, 49 and 57 vectors, and four areas of 61 to 81 vectors); VOR, APT and SUA on; north, DTK and TK up at
  AUTO, 10, 30 and 60 NM (319 to 788 lit pixels); 1000 redraws after 50 left out, three runs.
    - The redraw, the grid's computation: median 0.11 to 0.15 ms, at most 0.51 ms. With the paint loop over a context
      that only counts the copies (Node has no canvas): median 0.12 to 0.16 ms, at most 0.54 ms. The page's display
      tick with a redraw in it: median 0.12 to 0.16 ms, at most 0.56 ms.
    - The two copies of `NearestLists.list` a redraw makes: below 0.001 ms at the median, at most 0.03 ms.
    - At ten times slower the worst case is about 5.6 ms, well under the bar of 33 ms. The sim's own numbers of the
      design's probes stand beside them: painting 1180 dots cost 0.6 to 1.2 ms there, and a busy map painted when it
      changed had a median of 1.4 to 2.0 ms and a maximum of 2.4 to 4.0 ms. happy-dom stands in for Coherent GT's DOM.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 12").

**Goal:** the moving map.

- **Guide:** 3-40 to 3-45.
- **Builds:** the map in the dot grid of the page area: the route, the waypoints with their labels, the aircraft
  symbol, the orientations, the range with its automatic setting, the menu, nearby VORs and airports, airspaces,
  the declutter; the status column of NAV 4 with its cyclic row; the scan through FPL 0 and its Direct To default.
- **Starts from:** `controls/Canvas.tsx`, `pages/left/Nav5Page`, `SuperNav5Page`, `data/MapRanges.ts`,
  `controls/selects/SuperNav5*`, `MapOrientationSelector`, `test/harness/render/canvas.ts`, `mapRecorder.ts`; the
  pictures of the map in `font/map.glyphs`.
- **Watch:** a map dot must be a dot of the display, so the drawing technique is the first decision (font.md);
  prototype the picture beside a reference before building; the approach behavior of the map waits for session 19.
  The display no longer clips what is drawn in it (font.md, "The look"): a map that draws past the dot matrix
  shows in the panel's margin. In Chromium a clip of `.screen` does not cut the halo; look at it in the sim before
  it comes back. In Coherent GT a canvas is drawn at its own pixel size, whatever size the stylesheet gives it.
- **Tick cost:** measure a redraw with a full plan, airspaces and the nearest lists.
- **Done when:** the render tests hold what the map draws, dot by dot.

### 13. Leg and OBS mode, CDI scale, magnetic variation

**Done 2026-12-09** on the branch `kln89-session13-obs`. The design is
[docs/superpowers/specs/2026-12-08-session-13-obs-design.md](superpowers/specs/2026-12-08-session-13-obs-design.md),
the plan [docs/superpowers/plans/2026-12-08-session-13-obs.md](superpowers/plans/2026-12-08-session-13-obs.md), and
[docs/architecture.md](architecture.md) describes what was built (Core 2, Core 6, Core 11, Core 13, Core 14, UI 2 to
UI 4, UI 8, UI 9, UI 12, UI 13 and Part 3). The core changed first, the cut and the move each a commit of its own, and
the KLN 90B's tests passed unchanged:

- **The cut:** the choice of the OBS course's variation left `ModeController` for `KLNMagvar.getMagvarForObs`, its
  body unchanged, and `KLNMagvar` got the instance method `referenceMagvar`, which by default calls the static
  `getReferenceMagvar` and which `getMagvarForObs` asks, so that a unit can override both. `ModeController` keeps no
  delegating method, because nothing outside it called one. The core's test of `KLNMagvar` against a `MagvarState` of
  its own came with it, and a second commit pins that `getMagvarForObs` asks the overridable method.
- **The move:** the KLN 90B's rule of the CDI scales (`selectableScales`, `shownScale` of `CdiScaleField.tsx`) moved
  to `klncore/src/data/navdata/CdiScale.ts` with tests, cited to both guides.

The KLN 89 then has the OBS button, Leg to OBS and back on both sides of a waypoint, with the hidden OBS mode and
`No Act` / `Wpt` without an active waypoint; the mode field of the frame, `Leg` or the OBS course, a cursor stop in
front of every page's own fields but on the pages the trainer showed without it; the course set on the unit with the
inner knob, the cursor going to it at OBS and at CRSR, or read from the indicator; the Direct To in OBS mode with
`D>CRS` for a course that is read, and ACTIVATE; NAV 1's lines in OBS mode, its CDI scale as a choice of 5.0, 1.0 and
0.3 NM in the unit of SET 8 and its DTK flashing against a read course; FPL 0's column and NAV 4's map and row 3 in OBS
mode; the magnetic variation of ORS 02 on SET 2, Auto or a manual value used anywhere, a VOR keeping its published one,
lost after a power-off of more than 5 minutes (`KLN89BMagvar`); the messages of the modes and the variation; and
flight tests of both mode changes on both sides of a waypoint and of the course read from the indicator. Against the
plan and the roadmap's block:

- **For the maintainer at the close:**
    - **Nothing of the session was seen in the sim:** the mode field, OBS on the aircraft's bezel (the KLN 90B's
      `KLN90B_LeftLargeKnob_Left`), the course read from the aircraft's HSI and followed as it turns, ACTIVATE, and the
      scratchpad `D>CRS` drawn as the font's Direct To symbol and arrow before `CRS`.
    - **ACTIVATE in the hidden OBS mode** lays the course the engine still holds, 0 after a power-on, through the new
      waypoint: no trainer evidence, and the KLN 90B does the same (the review of the Direct To page). A trainer check
      of OBS without an active waypoint, then D-> twice and ENT, would settle it.
    - **AUTO of NAV 4 in OBS mode** still sizes the range to the active waypoint and FPL 0's next one, to which the
      unit does not sequence in OBS mode (no evidence either way).
    - **With nothing active the engine sets the CDI scale back to 5.0 NM** at every calculation tick (the KLN 90B's
      engine), so a scale chosen with nothing active does not stay; the trainer was not tried with nothing active.
    - **In the hidden OBS mode (OBS pressed with nothing active) the mode field shows `Leg`,** but NAV 1's line 3
      already blanks the DTK (only `TK`), NAV 4's row 3 skips `DTK`, and D-> toggles `ACTIVATE:`: they ask
      `isObsModeActive()`, the mode field `showsCourse()`. Nothing is active, so the DTK would be dashes anyway; there
      is no trainer reading of NAV 1 in the hidden mode.
    - **The first counter-clockwise click of the `Mag Var` entry** opens the tens at 9, by the unit's rule of its digit
      editors; the trainer was turned clockwise only, which gives 0. If 0 is wanted both ways, it is the tens part's
      `openingValue` in `MagvarEditor.tsx`.
- **The maintainer's decisions of the session:** the OBS course is a cursor stop only while the unit cannot read it
  from the indicator, as on the KLN 90B (#435); `Adj Nav Crs to` follows the KLN 90B's lasting rule (#434), because both
  manuals word it the same; one mode field of the frame in front of every page's stops, and the KLN 89's rules of the
  variation as a subclass of the core's `KLNMagvar` after a cut (design, section 5, approach A each); the KLN 90B's rule
  of the CDI scales, moved to the core; figure 4-128, with the cursor on NAV 1's line 2 in OBS mode, read as a picture
  of ORS 01 against the ORS 02 note of 4-37.
- **The rulings of the build** (the ledger of the session): `isPilotDirectTo` in `data/PilotDirectTo.ts`; in Auto a
  reference keeps the core's rule, a VOR its published variation also outside N 74 / S 60; the OBS waypoint of the
  KLN 89's `MagvarState` by `isObsMode(nav.navmode)` in the volatile memory, because the mode controller is built after
  the variation; the pages take a new variation when they draw again, since it changes only on SET 2; the status column
  ticks the mode field in every display tick and the shown page's cursor gives only its look, so that its text follows
  the mode under a page without the stop; ACT with nothing active takes `Leg` as its one stop, and a waypoint that turns
  active shows its page with the cursor off; ENT on `Leg` on the Save page does nothing, its Ent prompt off; SUA's CRSR
  goes to `Leg` as FSS's and CTR's; VOR 1's typed ident stays at OBS (the trainer, section 1 of its report); leaving the
  hidden OBS mode changes no cursor; the creation page of a user waypoint takes the course at OBS (the design over the
  plan); one rule moves the cursor to the course whenever the hidden OBS mode gets an active waypoint, a Direct To
  included; ETE and ETA with a groundspeed show on FPL 0's active row only in OBS mode, as `Dis`; `FlightplanList`'s
  branch for OBS mode removed rather than tested, because OBS mode is always a Direct To in the engine; NAV 4's row 3
  leaves the DTK for the groundspeed when NAV 4 sees OBS mode (shown, or built in OBS mode), and OBS mode turned on and
  off on another page leaves the setting on the DTK; the halves of the OBS line on NAV 4 capped at 3000 NM; the flights
  of `GPS Course is` boot with `Input.ObsSource` 0, and every KLN 89 flight does unless it names a panel
  (`UNREAD_COURSE_PANEL` of `test/harness/flight/Flight.ts`), the indicator flight opting in.
- **Settled by the build** (design, section 15): the page hands the mode field on (`FourLinePage.setModeField`, called
  where a page enters the page area: the first page, `pushPage`, `showPage`), and the cursor controller holds it as a
  leading field at the index `LEADING`, outside the page's own fields, so that a start field and every index API count
  the page's own fields unchanged; a pilot's Direct To is told from the engine's by the from waypoint's ident `d`
  (`isPilotDirectTo`), without a core change; `Adj Nav Crs to` is computed in `data/ModeMessages.ts`, a calculation
  tickable after the course message; the button is the engine's `setExternalObsMode`, so the core got no new method;
  `KLN89BMagvar.tick` keeps the pilot's value by restoring it after the core's tick, without a core change; the cursor
  follows the hidden OBS mode in `MainPage`'s display tick (`followHiddenObsMode`), the one place every cause passes.
- **Deviations from the plan's files:** `VolatileMemory`, not `KLN89BCore`, gives the OBS waypoint;
  `ReferenceMeasure.measureFromReference` takes the variation as a parameter, so `IntPage`, `Nav2Page` and `UsrPage`
  (whose `placeAt` and `measure` became instance methods) changed with it; `DirectToPage.hasModeStop()` came with the
  mode field, which an existing test of the Direct To page needed; the Save page's overwrite question became an entry
  (`isEntered`), so that the knobs keep doing nothing on it; `MultiStopField.focusFirstStop` on the FPL list and header,
  so that the cursor coming clockwise from the course finds row 1 scrolled into view; `ActPage` and
  `UserWaypointCreationPage` hand the mode field to the pages they build inside; `CursorController.setLeadingField`'s
  third predicate with `FourLinePage.modeStopNow()`, false on NAV 4 while its menu is open; the test pages of the
  harness without a field got controllers of their own; `MainPage.closeOpenEntry`, shared by D-> and OBS;
  `StatusColumn.showScratchpad` takes the degree sign, the Direct To symbol and the arrow; `Format.ts`'s `DIRECT_TO`;
  `CyclicField` took an inner-knob handler and its `index`, `shown()` and `select()` became protected; the DTK rule of
  NAV 1 and NAV 4 in `data/DesiredTrack.ts`; FPL 0's cell 7 in `FlightplanList.tsx`, not `FlightplanRow.tsx`;
  `CourseMessage` takes the variation; `KLN89BMagvar.usesPublishedVorVariation`, the one place of the VOR rule; the
  core's `CdiScale.test.ts` got its cases of OBS mode and of the scale at exactly 1 NM with NAV 1, where the KLN 89
  first uses them.
- **Existing tests changed:** on the KLN 89, the walks that reached a page's first field and now go on to `Leg`
  (`Cursor.test.ts`, `Oth2Page`, `Set1Page`, `Set2Page`, `Set8Page`, `ActPage`, `FplPage`, `Nav1Page`, `Nav4Page`,
  `NearestMenuPage`, `Oth4Page`, `SaveWaypointPage`, `VorPage`, `KeyboardService.test.ts`); the pages without a field
  whose CRSR now goes to `Leg` (`Oth1Page`, the SUA, FSS and CTR pages, ACT with nothing active); the method tests of
  the opt-outs on the NRST menu and the Duplicate Waypoint page, replaced by OBS pressed over them; `FplPage.test.ts`'s
  tests of the OBS column, switched by the button and not by the engine's state; SET 2's walks and the LCL offset's ENT
  with `Mag Var` the last field; the unit test of `CourseMessage` with a variation; `Messages.test.ts` and
  `Flightplan.test.ts` with a panel whose course is not read. The KLN 90B's tests did not change; the core's test of
  `KLNMagvar` was extended.
- **The entries of "Left for later" under session 13** are done: the mode field as a stop on the NRST menu, SET 2,
  SET 6, SET 8, OTH 4 and OTH 5, the SUA, FSS and CTR pages, the Save page, the FPL pages and NAV 4; the CDI scale in
  the unit of SET 8; SET 2's `Mag Var` field; the manual variation and the OBS waypoint in the KLN 89's `MagvarState`;
  the outputs in OBS mode, held by the flight tests through the button; the messages of the mode and the variation, with
  `noActiveWaypoint` of the engine's `navMessage` mapped to the scratchpad; CRSR on FPL 0 in OBS mode; FPL 0's `OBS`
  column through the button; the full FPL 0 in OBS mode; NAV 1's line after OBS back to Leg; NAV 4 in OBS mode. So is
  the entry of "No session: a test" for the core test of `KLNMagvar` against a `MagvarState` of its own.
- **The trainer check of the session** (2026-12-08, before the design, with a follow-up the same day on the reach of a
  manual variation, `GPS Course is` in OBS mode and FPL 0's column): in
  [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 13) with its report
  `docs/kln89-trainer-data/2026-12-08/report-session-13-obs.md`. Its open readings are in "Left for later".
- **The tick cost:** nothing of the session searches. NAV 4's OBS line was measured with a throwaway benchmark of 200
  redraws: at most 0.35 ms a redraw (range 500 NM, the waypoint 150 NM away), about 3.5 ms at ten times slower, well
  under the bar of 33 ms.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 13").

**Goal:** the OBS button and everything that depends on the mode.

- **Guide:** 4-35 to 4-41 (Leg and OBS, the OBS course, Direct To in OBS, ACTIVATE, CDI scale), 4-46 to 4-47
  (magnetic variation).
- **Builds:** the KLN 89's operation of the mode controller (in the core since session 8a), still without the
  approach modes; the OBS button; the OBS course in the mode field, read from the indicator or entered, with the
  cursor going there by itself (ORS 02); the changes between the modes; the ACTIVATE form of the Direct To page; the
  CDI scale line of NAV 1; the OBS column of FPL 0; the manual magnetic variation on SET 2 with its messages and its
  loss after a longer power-off.
- **Starts from:** `services/ModeController.ts`, `ObsGeometry.ts`, `pages/left/Mod1Page`, `Mod2Page`,
  `pages/ObsWarningPage`, `controls/selects/ObsDtkElement`, `CdiScaleField`, `controls/editors/MagvarEditor`; the
  core's `KLNMagvar.ts` and `MagvarCoverage.ts` (since session 4), whose `MagvarState` the KLN 89's memory fills
  with no variation of the pilot's and no OBS waypoint until then.
- **Watch:** the KLN 90B selects the mode on pages, the KLN 89 with a button; ORS 02 allows a manual variation
  anywhere; the trainer record has OBS model checks (2026-10-25).
- **Done when:** flight tests cover both mode changes on both sides of a waypoint, and the course read from the
  indicator in the mode field.

### 14. Altitude pages, altitude alerting and VNAV

**Done 2026-12-09** on the branch `kln89-session14-alt`. The design is
[docs/superpowers/specs/2026-12-09-session-14-alt-design.md](superpowers/specs/2026-12-09-session-14-alt-design.md),
the plan [docs/superpowers/plans/2026-12-09-session-14-alt.md](superpowers/plans/2026-12-09-session-14-alt.md), and
[docs/architecture.md](architecture.md) describes what was built (Core 1 to Core 8, Core 14, Core 16, UI 2 to UI 4,
UI 7 to UI 9, UI 13, UI 14 and Part 3). The core changed first, each cut and each move a commit of its own, and the
KLN 90B's tests passed with no assertion changed:

- **The cuts and the moves:** `AudioGenerator` takes what it reads of the unit as options (`AudioGeneratorOptions`:
  whether alerting is installed, the debug text `BEEP: n`, the sink of the SET 9 volume) and moved to
  `klncore/src/services/`, its test to the core's unit stage and the generator part of the sound recorder to
  `klncore/testing/sounds.ts`; `AltAlert` takes its state (`AltAlertMemory`, with the enum `AltAlertState`), a function
  for the selected altitude, whether alerting is installed, the `Airdata` and the generator, reads `altAlertEnabled`
  and `altAlertWarn` from the core's settings type, which gained them with `altAlertVolume`, and moved to the core;
  `MSA` moved to the core and `msa.json` to `klncore/assets/`, which both units' builds now ship through the plugin
  `copyMsa` of `klncore/tools/msaAsset.mts`, a test of each package holding it.
- **#579** (`fixes #579`, an enhancement for both units): the tone generator's `alertSink` lights the alert output from
  a pattern's first tone to the end of its last, darkened by a bound of 3 s after a tone whose end the sim never
  reports and at `silence()`, which both units call at every power change; the KLN 90B writes `L:KLN90B_AltAlert` for
  its P901-38, its null state at the boot and at every power change (`SensorsOut.writeAltAlertNullState`), and the
  KLN 89 the same LVar for its P891-19.
- **The core's test support:** the flight tests' `Aircraft` climbs and descends at its `verticalSpeedFpm` (0 by
  default, so no flight of the KLN 90B changed).

The KLN 89 then has the ALT button over any page of the frame and over the message page, ALT 1, ALT 2 and back; ALT 1
with the barometer as a field in the unit of SET 8, the MSA of the present position and the ESA to the active
waypoint and along FPL 0, also in OBS mode; ALT 2 with VNAV by vertical speed and groundspeed (`data/Vnav.ts`, the
KLN 89's own class): the indicated altitude entered without an altitude input, the selected altitude, a waypoint of
FPL 0 with an offset capped by the next leg, the groundspeed and the vertical speed with the required rate, the start
by the cursor or by an entered rate, Armed, the countdown and the advisory altitude, the end with its reset, all in
the units of SET 8; NAV 1's VNAV line and `Vnv Alert`; SET 9 with `Alert`, `Warn` and `Volume`, or `Feature
Disabled`; the core's altitude alert with its three, two and four tones through the aircraft's `kln_short_beep`, the
alert lamp and the volume LVar; the Self Test page's barometer field and its five tones, with the alert lamp in the
self test; `Altitude Fail`; the panel key `Output.AltitudeAlertEnabled`, false by default; and flight tests of a VNAV
descent to a waypoint of FPL 0 with an offset and of the alert's tones. Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **Nothing of the session was seen in the sim:** the ALT button on the aircraft's bezel (the KLN 90B's
      `KLN90B_ALT_Push`), ALT 1, ALT 2, SET 9 and NAV 1's VNAV line. **The tones and the lamp** need an aircraft whose
      `sound.xml` declares `kln_short_beep` and a `panel.xml` instrument named `KLN89` with
      `Output.AltitudeAlertEnabled` true; an aircraft built for the KLN 90B may have the sound, but its `KLN90B` instrument's
      keys are not read, so the key must be added under `KLN89`. SET 9's volume reaches the sound only through the
      aircraft's RTPC on `L:KLN90B_AlertVolume`.
    - **#579 changes the released KLN 90B:** it now writes `L:KLN90B_AltAlert`. The KLN 90B wiki's page "External
      Annunciators" needs the LVar; the maintainer edits it ("Left for later").
    - **A vertical speed turned through intermediate values on ALT 2 can use up the arming's `Vnv Alert`:** every click
      lays the path again, and a rate passed on the way can put the start within 90 s while ALT 2 shows, so that alert
      falls due unseen and the final rate brings none (B-6, #418, #517). The flight test had to lengthen its route.
      This is the KLN 90B's rule applied to every click; whether the real unit waits for the knob to rest is not
      known.
    - **The offset cap rests on one trainer reading** (ruling R6 below): a second leg length in the trainer would
      settle the rule.
    - **ALT 1 shown again after more than 2 s away shows dashes for up to a second** (design, section 8.2, corrected),
      the price of computing the ESA only while ALT 1 shows.
- **The maintainer's decisions of the session:** VNAV's groundspeed by option A (the entered rate and groundspeed set
  the slope once, the path stays fixed in space, the countdown and the alert run on the GPS groundspeed); altitude
  alerting off by default (`Output.AltitudeAlertEnabled` false), because the tones need the aircraft's sound; the
  alert lamp built for both units as #579; `Altitude Fail` built here rather than in the audit of session 17; VNAV the
  KLN 89's own class (approach A of the design's section 5).
- **The rulings of the build** (the ledger of the session): R1, the KLN 89's `KLN89BNavOutputs` is the one writer of
  the alert LVar, `selfTestLamp || patternActive`, the generator's sink setting the pattern part and the status
  column's display tick the self-test part; R2, in a cut or a move "the KLN 90B's tests pass unchanged" means no
  assertion changes, while a test's construction of the class under test and its import paths may follow the new
  signature; R3, the bound of the never-ending pattern belongs to the task of #579, the plan's task number was a
  typo; R4, the bound is armed again at each requested tone, not once per pattern, so that a long pattern whose ends
  come late is not cut on the released KLN 90B; R5, the KLN 90B's alert LVar is not lit during its self-test page
  (its lamp test is `L:KLN90B_AnnunTest`); R6, the offset cap is the next leg's whole NM less 1, the trainer's 92.2 NM
  giving +91, read as the target staying a whole NM short of the next waypoint; R7, `Vnav` takes the setting of the
  entered altitude as a seventh parameter, because the end's reset writes it; R8, no clamp of the advisory altitude
  to the from altitude while VNAV is active (the KLN 90B's path altitude); R9 (the final review), `TONE_BOUND_MS` is
  3000 ms for every tone, so that the bound cuts neither the KLN 90B's long tone of its height above airport alert nor
  a late end report; R10 (the final review), the offset is not clamped when the default waypoint, the active one,
  sequences: design section 9.1 clamps only at a chosen waypoint. The design was corrected, dated, where R4, R6, R8
  and R9 ruled otherwise.
- **Settled by the build** (design, section 18): the files `pages/AltPage.tsx` (the base `AltPage`, `Alt1Page`,
  `Alt2Page`), `pages/Set9Page.tsx`, `data/Vnav.ts`, `data/VnavAlert.ts` and `data/AltitudeMinimums.ts`; the fields of
  ALT 1, ALT 2, SET 9 and the Self Test page's barometer are one new control, `controls/selects/StepField.tsx`, whose
  page owns the rule, and the barometer's rule is `stepBaro` of `data/UnitFormat.ts` (no `BaroField`); `MainPage`
  tells the ALT pages apart by class for the cycle and asks page predicates for MSG
  (`FourLinePage.closesForMessagePage`, `keepsCursorUnderMessagePage`); the ESA is computed in the calculation tick
  for two ticks after ALT 1's display tick last asked; the lamp's bound is `TONE_BOUND_MS` (3000 ms, ruling R9) in the
  generator; the metric MSA and ESA rounded up to 10 m, the advisory altitude to 10 m, the value right-aligned before
  `m`.
- **Deviations from the plan's files:** the KLN 90B's `Sensors.ts` writes the alert LVar's null state and the KLN 90B
  harness's routing table (`test/harness/interconnect.ts`) names the LVar's port, both from the review of #579;
  `test/harness/boot.ts` gained `HeadlessUnit.props()` for the KLN 89's `recordSounds(unit)`; `data/UnitFormat.ts`
  gained `baroUnit()` and `stepBaro`; `StepField`'s width may be a function (the barometer has five cells in inHg,
  four in mB and hP); `Vnav` gained `shownRate()`, the unrounded rate behind the shown one, so that a metric vertical
  speed never stalls; `FourLinePage.keepsCursorUnderMessagePage` took the place of a class check in `MainPage`;
  `AltPage.tsx` exports `splitCountdown` and `shownAdvisory` for NAV 1's line 4; `Altitude Fail` went into
  `data/ModeMessages.ts`, one of the plan's two choices; `AltitudeMinimums` takes the receiver as `{coords,
  isValid()}`, so that its unit test can take the fix away.
- **Existing tests changed:** on the KLN 90B, only the construction of the classes cut (the `generator()` helper of
  the generator's test and `AltAlert`'s test, both in the core since) and import paths (`HtAboveAirportAlert.test.ts`,
  `KLN90BCore.init.test.ts`, `KLN90BCore.startup.test.ts`, and `Nav3Esa.test.ts`, which reads the grid from the core),
  with new cases of #579 in `SelfTestRightPage.test.ts` and of the shipped grid in `packageFiles.test.ts`; the moved
  tests of the core build their settings with the SDK's `DefaultUserSettingManager`, and the generator's stubs
  `window`. On the KLN 89, `PageTrees.test.ts` (SET 9 built), `KLN89BPlaneSettings.test.ts` and
  `KLN89BUserSettings.test.ts` (the new key and settings), and `SelfTestPage.test.ts`'s test of the knobs doing
  nothing, now on a panel without an altitude input, because with one the outer knob reaches the barometer; the rest
  only gained cases.
- **The entries of "Left for later" under session 14** are done, all four: the barometer of the Self Test page as a
  field, the tones at the approval of the self test, the alert's lamp and audio outputs with their pins and LVars
  (#579), and the ESA of ALT 1 in OBS mode.
- **The trainer check of the session** (2026-12-09, before the design): in
  [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 14) with its report
  `docs/kln89-trainer-data/2026-12-09/report-session-14-alt.md`. Its open readings are in "Left for later".
- **The tick cost:** a throwaway benchmark (Node on the maintainer's PC, the mean of 2000 runs): the ESA along a full
  FPL 0 of 35 legs zig-zagging over the real grid 0.21 ms a calculation tick, one `Vnav.tick` to the last of 35
  waypoints 0.005 ms; at ten times slower 2.1 ms and 0.05 ms, well under the bar of 33 ms.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 14").

**Goal:** the ALT button.

- **Guide:** 3-58 to 3-60 (ALT 1, minimum safe altitudes), 4-14 to 4-21 (altitude alerting, SET 9, VNAV).
- **Builds:** the ALT button with its cycle; ALT 1 with the barometer and the two safe altitudes; ALT 2 with VNAV
  by ground speed and vertical speed; the VNAV line of NAV 1 and the VNAV alert; SET 9; the altitude alert with its
  tones.
- **Starts from:** `pages/left/AltPage`, `Nav4Page`, `services/MSA.ts`, `Vnav.ts`, `VnavAlert.ts`, `AltAlert.ts`,
  `AudioGenerator.ts`, `pages/left/Set9Page`, `controls/selects/VnavFieldsets`, `BaroFieldset`, `AltitudeFieldset`.
- **Watch:** the KLN 89 defines the descent by speed and vertical speed, the KLN 90B by an angle, so the VNAV
  service is where the units differ most in the engine; the trainer's VNAV is unreliable, the guide decides; SET 9
  has a form for a unit whose configuration disables the altitude alert.
- **Done when:** a flight test flies a VNAV descent with the states the guide names, and tests hold each tone of
  the altitude alert.

### 15. Calculator pages

**Done 2026-12-09** on the branch `kln89-session15-cal`. The design is
[docs/superpowers/specs/2026-12-09-session-15-cal-design.md](superpowers/specs/2026-12-09-session-15-cal-design.md),
the plan [docs/superpowers/plans/2026-12-09-session-15-cal.md](superpowers/plans/2026-12-09-session-15-cal.md), and
[docs/architecture.md](architecture.md) describes what was built (Core 2, Core 4, Core 6, Core 9, Core 10, Core 17,
UI 1, UI 3, UI 8 to UI 10, UI 13 and Part 3). The core changed first, each change a commit of its own:

- **The move:** `Wind.ts` moved from the KLN 90B to `klncore/src/data/` with its test, its comments' page numbers
  naming their guide (`KLN 90B 5-2`); the KLN 90B's `Cal3Page`, `Oth9Page`, `Tri1Page`, `Tri3Page` and `Tri5Page`
  import it from there, and the KLN 90B's tests passed with no assertion changed.
- **#580** (`fixes #580`, a bug of the KLN 90B in core code): the core's `pressureAlt2DensityAlt` is the density
  altitude of the standard atmosphere, in place of the linear approximation that the trainer's readings ruled out
  (5000 ft at +99 °C: the trainer 14300, the standard atmosphere 14276, the approximation 16138). It fits the KLN 89
  guide's figures 4-87 and 4-88, the trainer's readings and still the KLN 90B guide's CAL 1 figures (5-10). It changes
  the released KLN 90B's CAL 1 and OTH 10, the function's only users there.
- **The core's TAS:** `mach2Tas` takes a recovery factor, 1 by default, so that the KLN 90B is unchanged; the KLN 89
  passes 0 and takes the entered temperature as the static one, the only reading that fits the guide's figures 4-89
  and 4-90 (`141` and `143`) and the trainer (design, section 10).

The KLN 89 then has the CAL pages, the eight slots of the page type, each with the mode field's stop: CAL 1 and CAL 2
over one trip (`data/Trip.ts`), in Wpt mode between two waypoints or the present position (`P.Pos` by CLR, with the
waypoint kept behind it) and in Fpl mode along the whole of a plan, with the magnetic bearing, the distance, the ESA
and the ETE at an entered groundspeed, and on CAL 2 the fuel flow, the reserve and the fuel required; CAL 3 with the
time in the system zone, the alarm by the time of day or by an interval with `Timer Expired`, and the time elapsed
since the power-on (`data/CalTimers.ts`); CAL 4 the pressure altitude from a barometer of its own, CAL 5 the density
altitude and CAL 6 the TAS, CAL 4's pressure altitude carried into CAL 5 and 6 and CAL 6's TAS into CAL 7 whenever the
page shows; CAL 7 the wind from the TAS and the heading against the GPS track and groundspeed, with the head- or
tailwind; CAL 8 the sunrise and sunset at a waypoint (the destination unless one is entered), on a date and in a zone
of its own; every value in the units of SET 8 and computed from the value shown; the inputs the trainer kept over a
relaunch kept as user settings, and the alarm, the elapsed time, CAL 8 and the page shown within CAL started afresh at
every power-on; and a flight test of CAL 7's wind. Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **Nothing of the session was seen in the sim.** The CAL pages need no aircraft input but the GPS, so a look at
      CAL 1 with `P.Pos` and CAL 7 in flight is the check that is left.
    - **#580 changes the released KLN 90B:** its CAL 1 and OTH 10 show a density altitude about 100 ft lower at normal
      temperatures (5000 ft at 25 °C: 7262 ft, 7361 ft before). One test of the KLN 90B moved with it (OTH 10's
      12340 ft at 8 °C, `14400ft` to `14300ft`); the release notes of the KLN 90B may want the line.
    - **CAL 7's `Headwind` / `Tailwind` is the trainer's**, the GPS groundspeed less the TAS, while the guide's figures
      4-91 and 4-92 look like the component along the heading; the trainer wins (CLAUDE.md, "The target"), so the
      figures are not used as test examples.
    - **CAL 8's minutes are truncated**, as the KLN 90B's sun times are; the trainer's two readings disagree (one fits a
      truncation, one a rounding), so a third reading would settle it.
    - **The core's `Sun.ts`** wraps a sunset west of Greenwich whose UT runs past 24 h onto the date's own UTC day, and
      puts one east of Greenwich whose UT falls below 0 h on the day before, so its time stamp lies a day early; both
      units show only the time of day, which is right within the minute, so neither shows a wrong value (found in the
      build of CAL 8; #581, pinned in klncore's `Sun.test.ts`).
- **The maintainer's decisions of the session:** eight page classes of the KLN 89's own over the core's arithmetic,
  with the wind moved first (approach A of the design's section 5); #580 fixed in this session; what the trainer keeps
  over a relaunch is the unit's non-volatile memory (CLAUDE.md, "The target"), which decided what the CAL pages keep;
  SET 9 checked again after the first check saw it come back OFF, and found kept (nothing changed); the difference that
  second check found fixed at once (below); and CAL 7 with a heading input left for session 16, with the input itself.
- **The variation messages after a power-on** (design, section 16a, a commit of its own): `Nav Data Referenced To` /
  `User-Defined Mag Var` and `Nav Data Referenced` / `To True North` hold only once a manual value was set since the
  power-on (`KLN89BMagvarState.setSincePowerOn`, which the power-on's reset clears), so that a manual variation kept
  over a short power-off lights no `M`, as on the trainer. The design of session 13 was corrected, dated.
- **The rulings of the build** (the ledger of the session): tasks 2 and 3 (#580 and the recovery factor) went to one
  builder and one review, as two commits; `Trip`'s additions to the plan's interface (the repository of the user
  waypoints, its input methods, `onMsaLoaded`, and `WaypointEditor`'s `empty` as a function) were accepted as needed by
  design section 8.3; the extraction of `greatCircleNm` and the speed and safe altitude helpers of `UnitFormat` stayed in
  the commit of CAL 1 and CAL 2, changing no behavior; a CAL 4 to 6 fix round of tests only was verified by applying the
  surviving mutation again rather than by a second review; a task 11 whose tests passed at once (the power cycle, no
  code to write) was accepted and its tests verified by the review's mutations. The builders' calls the ledger accepted
  are among the calls of the session ("Left for later").
- **Settled by the build** (design, section 18): the files `data/Trip.ts`, `data/CalTimers.ts`, `data/CalFormat.ts`,
  `pages/CalTripPage.tsx` (the base `TripPage`, `Cal1Page`, `Cal2Page`), `pages/Cal3Page.tsx`,
  `pages/CalAirPages.tsx` (`Cal4Page` to `Cal6Page`), `pages/Cal7Page.tsx` and `pages/Cal8Page.tsx`; the trip one
  calculation tickable that computes while CAL 1 or CAL 2 asked within 2 s, and at once when one is shown again after
  longer; the alarm and the elapsed time one class, `CalTimers`, ticked right after `InputsTick`; CAL 4 to 8 compute in
  their display ticks, with no data class; `Wpt`/`Fpl` a `ClrToggleField` and `Elapsed` a `ClrField`
  (`controls/selects/`), on which only CLR acts; `WaypointEditor` hands CLR on its closed field to its owner through the
  option `clearClosed`; the trip's waypoints restored at every power-on in the background (`Trip.restore`, the pattern
  of `data/LastWaypoints.ts`); the settings `calTripFpl`, `calTripPlan`, `calTripFrom`, `calTripFromPPos`,
  `calTripTo`, `calTripToPPos`, `calTripGs`, `calFuelFlow`, `calReserve`, `cal4Ind`, `cal4Baro`, `calPrs`,
  `calTempNegative`, `calTempMagnitude`, `calCas`, `cal7Tas` and `cal7Heading`, and the volatile `memory.cal`
  (`CalMemory`).
- **Deviations from the plan's files:** `data/ReferenceMeasure.ts` gained `greatCircleNm`, taken out of `BearingField`
  and `measureFromReference`, so that CAL 1 measures as the waypoint pages do (the plan looked for it in
  `WaypointRows.ts`); `data/UnitFormat.ts` gained `speedToKt`, `speedFieldValue`, `speedFieldKt`, `stepSpeedField` and
  `safeAltitude`, which ALT 1 now calls; `controls/selects/ClrField.tsx` is the base of `ClrToggleField`;
  `data/Timezones.ts` gained `zoneAt`, and `ZoneSelect` takes a `ZoneSetting`, which `Timezones` and CAL 8's own zone
  satisfy; `INVALID_DATE_MESSAGE` moved from `Set2Page.tsx` to `DateEditor.tsx`; `PageTrees.ts` lost its helper
  `range()` with the last CAL placeholder; `test/harness/trip.ts` adds the trainer's OBK and GRB as user waypoints, so
  that the VOR scan order other tests rely on stays.
- **Existing tests changed:** on the KLN 90B only OTH 10's density altitude (#580, above); in the core the
  characterization of the approximation in `Conversions.test.ts` (7360.9 ft at 5000 ft and 25 °C), now a test of the
  standard atmosphere with the guide's and the trainer's readings, and the moved `Wind.test.ts` (its import and its
  comments' guide names). On the KLN 89, `ErrorPages.test.ts` (CAL 1's row 3, a placeholder's blank before),
  `PageTrees.test.ts` (CAL built), `KLN89BUserSettings.test.ts`, `VolatileMemory.test.ts` and `Storage.test.ts` (the
  new keys and the memory), and `KLN89BMagvar.test.ts` and `ReferenceAirport.test.ts`, whose state literal gained
  `setSincePowerOn`; the rest only gained cases.
- **"Left for later" under session 15:** no entry stood there. The session added CAL 7 with a heading input and the
  kept values of SET 10 and SET 11 under session 16, the kept values of SET 7 under session 17, and the trip in Fpl
  mode with an approach under session 18.
- **The trainer checks of the session** (2026-12-09, before the design): in
  [the trainer record](../../docs/kln89-trainer-record.md) (the two blocks of session 15), with their reports
  `docs/kln89-trainer-data/2026-12-09/report-session-15-cal.md` (the CAL pages) and `report-session-15-set9.md` (SET 9
  and the other settings over a relaunch). Their open readings are in "Left for later".
- **The tick cost** was not measured; the design's estimate holds: the trip's ESA along a plan of 35 legs is about
  0.2 ms (session 14's benchmark of ALT 1's ESA, the same walk), and the trip computes only while CAL 1 or CAL 2 asked
  within 2 s; CAL 7's wind is two trigonometric expressions in its display tick, `CalTimers` a few comparisons a second.
  At ten times slower that is about 2 ms, well under the bar of 33 ms.
- **Done when:** CAL 4 to CAL 6 compute the guide's figures 4-85 to 4-90; CAL 1 to 3 and CAL 7 hold the trainer's
  readings, because the guide's trip figures need its database and its wind figures read otherwise (above); CAL 8
  holds the times of the core's algorithm, each within the minute of the almanac.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 15").

**Goal:** CAL 1 to 8.

- **Guide:** 4-21 to 4-30.
- **Builds:** trip and fuel planning between waypoints and along a plan, the alarm with its message, pressure and
  density altitude, true airspeed, wind, sunrise and sunset; the values carried from one page to the next.
- **Starts from:** `pages/left/Tri*Page`, `Cal1Page` to `Cal7Page`, `services/Timers.ts`, `data/Wind.ts`,
  `data/Conversions.ts`; `Sun.ts` is in the core already.
- **Watch:** the KLN 89 puts trip planning on CAL 1 and 2 and has an alarm the KLN 90B lacks; the pages never
  change navigation.
- **Done when:** each page computes the examples of the guide.

### 16. The remaining SET and OTH pages

**Done 2026-12-10** on the branch `kln89-session-16`. The design is
[docs/superpowers/specs/2026-12-09-session-16-set-oth-design.md](superpowers/specs/2026-12-09-session-16-set-oth-design.md),
the plan [docs/superpowers/plans/2026-12-09-session-16-set-oth.md](superpowers/plans/2026-12-09-session-16-set-oth.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1, 2, 4, 5, 8, 15 and 18, UI 0, UI 2, UI 7
to UI 9, UI 13, UI 14 and Part 3). The core changed first, each change a commit of its own:

- **The cut:** the KLN 90B's `FuelComputer` in `Sensors.ts` was cut free of its plane settings, its `Interconnect` and
  its user settings: the core declares `FuelComputerSettings` with the enums `FuelUnit` and `FuelType`, the port is the
  core's `rs232In`, the settings `fuelOnBoard` and `fuelUsedSample` joined `CoreUserSettingsTypes`, and the largest
  entered fuel on board became the option `maxFob` (99999 on the KLN 90B, #531).
- **The move:** `FuelComputer` moved to `klncore/src/inputs/FuelComputer.ts` with its tests, which passed with no
  assertion changed; tests of its power-off store and its failed input followed in the core. The core's `Database`
  gained the cycle's ident (`cycleIdent`) for OTH 6.

The KLN 89 then has every page of SET and OTH that no earlier session built, and the inputs behind them: the
`panel.xml` keys of the fuel computer, the air data computer, the heading input and the bus monitor, with the runtime
override `L:KLN90B_HeadingInput`; the fuel computer of the core, with the full fuel quantity from the aircraft's
capacity by default and the aircraft's fuel entered at a start with the engine running; SET 3 as far as
`Data Loader Not Ready`; SET 10 with the bus monitor and `Low Bus Voltage`; SET 11 and the display's brightness by
`AMBIENT LIGHT SENSOR` on the lit layer only; OTH 6; the OTH pages by the configuration, with the fuel pages OTH 7 to
10 and the air data pages after them; the Fuel on Board page of the start-up; NAV 4's heading up; CAL 7 with the
heading input; and tests of ALT 1 and the Self Test page with an air data barometer. Against the plan and the
roadmap's block:

- **For the maintainer at the close:**
    - **Seen in the sim before the build:** the brightness, whose curve the maintainer tuned on a prototype in the Black
      Square Turbine Duke through the debugger on 2026-12-09 (the prototype's worktree `build/proto-dim` and branch
      `kln89-s16-dim-prototype` are removed at the close). The built class was not seen in the sim, nor any page of
      the session; a look at SET 11 by night and day, at the fuel pages with a fuel computer configured, and at NAV 4's
      heading up is the check that is left.
    - **A rule of the KLN 89's own:** the KLN 90B ignores the fuel keys without `Input.FuelComputer.IsInterfaced` and
      `BaroSource` without the air data computer without a word; the KLN 89 reports them as problems. The design first
      took the KLN 90B's behavior for that rule and was amended in the build (8f60635b).
    - **The released KLN 90B** changed only by the cut and the move of its fuel computer, which change no behavior.
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-09): the fuel computer moved to the
  core (approach 1 of the design); the block kept whole; SET 3 by the guide's pages to `Data Loader Not Ready` with the
  guide's key; SET 10's voltage from a SimVar the aircraft names, 0 V dashed and no reading; SET 11's photocell
  `AMBIENT LIGHT SENSOR` with the tuned curve, the root opaque; OTH 6 in Rev 4's long format with the package's
  version and the AIRAC cycle; **the heading tied to the air data computer** (the builder check of the design): the
  KLN 89 takes its heading only inside the air data formats of its RS-232 input, so `Input.HeadingInput` without
  `Input.Airdata.IsInterfaced` is a problem and the override takes effect only with both; and the fuel on board of a
  start with the engine running taken from the aircraft's fuel.
- **The rulings of the build** (the ledger of the session): `FuelType` kept its values `Avgas`, `JetA1` and `JetB`, the
  plan's were wrong; the parsed heading flag is `input.headingConfigured` and the core's `input.headingInput` the live
  one `SimVarSync` sets; the full fuel's default is the capacity times `FUEL WEIGHT PER GALLON` through
  `convertFromPounds`, one conversion for every unit; the engine-running fuel on board is entered after
  `forceReadyToUse()` has returned, because its power event reads the stored value; the placeholder tests that used SET
  3 moved to SET 7 (session 17); `stepMinimum(0)` is 0.30696 by the formula, the plan's value miscomputed; the fuel
  pages' valid groundspeed is a fix and more than 2 kt, the engine's threshold of an ETE, and a flow of 0 or less is
  none; OTH 7's arrow does not flash during the waypoint alert; HDG kept without a heading draws as north up, steps to N
  clockwise and to TK counter-clockwise, and NAV 4 stays available then. The cells of SET 3, SET 10, SET 11, the fuel
  pages, the air data pages and the Fuel on Board page are the ledger's rulings from the figures and the trainer.
- **Settled by the build** (design, section 18): `data/BusMonitor.ts`, `services/BrightnessManager.ts` and
  `data/FuelPlanning.ts`; the bus monitor a calculation tickable right after `InputsTick` with a lasting `FlagMessage`
  (exported from `ModeMessages.ts` for it); the fuel computer ticked in `InputsTick` after the air data; an air data
  page carrying its number from the configuration in its constructor; the groundspeed threshold above.
- **Deviations from the plan's files:** `MainPage.replaceOverlayPage`, the Data Base page's hand-over to the Fuel on
  Board page; `resultValue` exported from `CalAirPages.tsx` for the air data page's Prs and Den.
- **Existing tests changed:** on the KLN 90B the fuel computer's `Sensors.test.ts` moved to the core as
  `klncore/test/unit/inputs/FuelComputer.test.ts` (its two construction sites took the new argument in the cut, its
  assertions unchanged; new cases followed), and OTH 5 gained a case of its limit; in the core `Database.test.ts`
  gained cases. On the KLN 89
  `Cursor.test.ts`, `PageSelection.test.ts` and `PageStacks.test.ts` (their placeholder from SET 3 to SET 7),
  `PageTrees.test.ts` (the slots built), `KLN89BUserSettings.test.ts`, `Storage.test.ts` and `Hardware.test.ts` (the
  new keys and the LVar) and `InputsTick.test.ts` (the fuel computer in the order); the tests of the overrides, NAV 4,
  CAL 7, ALT 1 and the Self Test page gained cases.
- **"Left for later" under session 16:** every entry is done (the Fuel on Board page, NAV 4's heading up, the keys of
  the air data computer and the heading input with the override, SET 10's monitor, ALT 1 and the Self Test page with an
  air data barometer held by tests, CAL 7 with the heading input, and the kept values of SET 10 and SET 11). New
  entries: the calls of the session, a known limit of AUTO, and its untested paths.
- **The trainer check of the session** (2026-12-09, before the design): in
  [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 16), with its report
  `docs/kln89-trainer-data/2026-12-09/report-session-16-oth.md`. The trainer feeds no fuel flow and no air data, so
  every computed value read as dashes.
- **The tick cost** was not measured: the bus monitor and the fuel computer add a few SimVar reads to the calculation
  tick and the brightness one to the display tick (design, section 16).
- **Done when:** every page number of SET and OTH shows its page in each of the four configurations of the fuel and air
  data computers (`OthPages.test.ts`).
- **The calls of the session** are in "Left for later" ("No source: the calls of session 16").

**Goal:** every SET and OTH page that no earlier session built.

- **Guide:** 2-5 to 2-8 (SET 3), 3-67 to 3-68 (SET 10), 3-9 (SET 11), 3-66 (OTH 6), 3-7 (Fuel on Board page), 4-41
  to 4-46 (fuel and air data pages).
- **Builds:** SET 3 as far as the design decides; SET 10 with the bus voltage message; SET 11 and the brightness of
  the display; OTH 6; the fuel pages and the Fuel on Board page of the start-up; the air data pages; the
  configuration keys for the fuel and air data interfaces.
- **Starts from:** `pages/left/Set0Page`, `Sta3Page`, `Oth5Page` to `Oth10Page`, `BrightnessManager.ts`,
  `PowerSupply.ts`, `controls/displays/FuelDisplay`, `controls/selects/FuelFieldset`.
- **Watch:** the page numbers of OTH depend on which interfaces the aircraft has; the brightness follows a
  photocell on the real unit, and what stands for it in the sim is a design decision; the heading input (session 2)
  feeds the wind of the air data pages.
- **Done when:** every page number of SET and OTH shows its page, in each configuration of the interfaces.

### 17. Airspace alerting and the message audit

**Done 2026-12-10** on the branch `kln89-session-17`. The design is
[docs/superpowers/specs/2026-12-10-session-17-airspace-messages-design.md](superpowers/specs/2026-12-10-session-17-airspace-messages-design.md),
the plan [docs/superpowers/plans/2026-12-10-session-17-airspace-messages.md](superpowers/plans/2026-12-10-session-17-airspace-messages.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 2, 4, 6, 11 and 12, UI 7 to UI 9 and
UI 13). **The maintainer widened the session for the KLN 90B:** both units run one airspace alert in the core, and the
KLN 90B's alert bugs that the move carried were fixed on the way. The core changed first, each change a commit of its
own:

- **The cuts:** the KLN 90B's `AIRSPACE ALERT` and `INSIDE SPC USE AIRSPACE` answer from flags its alert computes in
  its tick; the alert was cut free of its unit (the core's settings `airspaceAlertEnabled` and `airspaceAlertBuffer`,
  the receiver and the air data in place of `Sensors`, its texts in `kln90b/src/data/navdata/AirspaceAlertTexts.ts`).
  Then `DATA BASE OUT OF DATE`, `RAIM NOT AVAILABLE` and `BAD SATELLITE GEOMETRY / SEE EPE` were cut free of their
  texts, their conditions computed in a calculation tick; the KLN 90B builds its `Database` where it did before, and
  the data base message takes it through a getter.
- **The moves:** the alert with its two message classes to `klncore/src/data/navdata/AirspaceAlert.ts`, its state on
  the core's `NavState` (`airspaceWarned`, `airspaceEntered`); the SUA rules of the KLN 89 to
  `klncore/src/data/navdata/SuaRules.ts` (the KLN 89 keeps its formatting in `data/navdata/SuaTexts.ts`); the data base
  and RAIM messages to `klncore/src/data/navdata/DatabaseOutOfDateMessage.ts` and
  `klncore/src/data/ReceiverIntegrityMessages.ts`, and the core's `Database` gained the cycle's effective date
  (`effective`, `isEffective`). Every cut and move passed the KLN 90B's tests unchanged but for the lines named under
  "Existing tests changed".
- **The fixes of the KLN 90B,** each a `fixes` commit, which also hold for the KLN 89: #583 (a fresh session's search
  circle grows in steps, so that no answer of the sim stalls the frame), #582 (TMAs and CTAs in the alert and the TRI
  lists by the core's SUA rules), #573 (a Class B, C, TMA or CTA takes the ceiling of all its sectors, through a second
  search around each cylinder area) and #574 (the alert decides on the position, track and groundspeed its circle was
  built for). After the benchmark, `references #583`: the alert handles an answer of the sim within the frame budget.
  Two new bugs of both units are pinned with `it.fails` in the core: #584 (the alert stops for good after one failed
  search) and #585 (an answer that comes after the alert was switched off still posts).

The KLN 89 then has its alert, `Airspace Alert` and `Inside SUA` with the texts of the trainer's program
(`data/navdata/AirspaceAlertTexts.ts`), SET 7 (`pages/Set7Page.tsx`), `Data base Outdated`, `Recycle Power to Use`
(`data/RecycleMessage.ts`, posted by SET 2), `RAIM Not Available` and `Bad Satellite Geometry`, a flight into a
special use airspace (`test/flight/AirspaceAlert.test.ts`), and its built message and scratchpad texts checked
against the trainer's program (the audit, below). Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **The released KLN 90B** changes by #583, #582, #573 and #574 only. Visible to a pilot: the first search comes at
      the first tick with a valid position, up to 10 s earlier after a power-on than before; TMAs and CTAs are alerted
      and listed on TRI 2, 4 and 6; a Class B, C, TMA or CTA's messages wait until the search for its other sectors is
      done (seconds in the US, longer for a large TMA). A TMA sector stored above FL195 has no type by the ruling of
      #571, so a TMA whose ceiling is above FL195 (London's) is alerted below its lower sectors' ceiling only.
    - **#584 also stops the area searches of #573** now, which wait for the circle's search; the issue has a comment
      that says so, and that an area session that always fails shows the error page every second.
    - **#586, the TRI pages' first answer (a bug of the KLN 90B, filed by the final review):** #572 gave the trip lists
      circles of 25 NM with a cap of 5000, so no cap bounds their answer, and #582's wider filter roughly doubles the
      stall of a TRI page's first answer. The design and this block had assumed a cap of 200 that bounds it.
    - **A gap at the boundary,** older than the session and the same on both units: the alert ends in the tick that
      finds the aircraft inside, and `Inside SUA` comes at the next search, up to 10 s later, with no message between
      (`test/flight/AirspaceAlert.test.ts` asserts the order, not the gap).
    - **The trainer's user data were reset** by the trainer check (the agent deleted `user.dat` without a backup): the
      user waypoints, remarks and settings of earlier sessions there are gone.
    - **Not seen in the sim:** the KLN 89's alert and SET 7. The sim was used for the measurements (below).
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-10, design section 3): the message is
  the name, the type and the limits, nothing more, as #210 ruled (no controlling facility, no `See ... freq-PressCLR`,
  no CLR jump to APT 5; the block's "jump from the message to the airport's frequencies" is dropped, #210 stays open
  for both units); the en-route RAIM messages built here, not in session 19; the whole alert in the core with its
  messages answering from flags, the KLN 90B's too; #582 filed and fixed here, and #573 and #574 fixed here; after the
  sim's measurement, a fresh search circle that grows in steps (#583, filed this session); the two program-only messages
  the trainer can show checked there and built only as it shows them; and, after the benchmark failed, **"Optimize it
  now"** (Task 17b, below).
- **The rulings of the build** (the ledger of the session): the KLN 89 ticks the alert right after `NavCalculator`,
  before `Vnav`, the KLN 90B's place (R2); the core's alert gives an open message its lines again from the unit's texts
  at each check, from the area the message was posted for, so that the KLN 90B's lines never change (#410) and the
  KLN 89's follow a change of SET 8 (R3, the build); the KLN 89 defines the two core settings, true and 500 ft (R5);
  one rule for every fresh start of the circle: a search's radius is at most the previous search's plus 5 NM, and a
  move of more than 10 NM since the last search counts the previous radius as 0, which covers a power-on, a jump and a
  rise of the groundspeed (R6); the alert applies the core's SUA rules itself, and `AirspaceAlertOptions` is gone (R7);
  the program-only messages built nothing, since the trainer raised neither (R8); at a start with the engine running
  the side of the effective date is taken again after the forced fix (R9). The core's vertical rule is the KLN 89's,
  whole feet with a floor stored MSL at 0 ft or below as the surface (design section 5; `SuaRules.verticalPosition`
  says why); #573 takes the second search among the issue's ways, because keeping the sectors once seen fails an
  aircraft that starts in a low sector.
- **Task 17b, against the plan:** the benchmark of Task 17 failed the bar (below), so the maintainer had the alert's
  answer handling optimized in the session (2026-12-10). The alert opens its boundary sessions itself and builds the
  boundaries of an answer in the SDK's throttled task queue with the frame budget of 0.5 ms: a facility the SUA rules
  drop is never built, each kept one takes three tasks (its LOD boundary, its area key, its rings), and the check after
  the answer runs over two frames, grouping in the first and judging in the second, with the circle's moment of #574
  copied in the first. Behavior-neutral; no test's wait changed.
- **Other changes to the plan:** Task 15 built nothing (R8); the plan's `kln89AlertOptions` was dropped with R7; the
  core gained `areaStem` (the stem of a TMA or CTA, which both units' names use) and exports `cachedAreaKey`; the
  data base and RAIM messages came to the core as new files, cut from the KLN 90B's `PersistentMessages.ts`, so git
  shows no rename; `Recycle Power to Use` is not posted again while an unread copy is listed (the builder's choice,
  as the remark message's); the design's "cap of 200 (#572)" was stale: #572 had already given the trip lists circles
  of 25 NM with a cap of 5000 that is meant never to bite, so no cap bounds their answer, and #582's wider filter
  roughly doubles the stall of a TRI page's first answer (#586, filed by the final review); #582's commit has the
  measured sizes.
- **The final review** (2026-12-10) fixed two bugs of both units in the core: a message that a search's answer posted
  while the unit was off stayed listed for good after the next power-on (`NavState.resetForPowerOn` now ends the
  messages of both maps before it clears them), and a frame task of #583's answer handling that threw in a later frame
  left the alert's search waiting for good (the task now rejects the build). The KLN 90B's `VolatileMemory` no longer
  clears the two maps itself, and its `VolatileMemory.test.ts` gives its stub message the `end` the reset calls. Should
  the alert refuse to post from an answer that was in flight over a power-off? Left to #584 and #585: the alert knows
  nothing of the power, and what it posts while the unit is off is ended at the power-on.
- **Existing tests changed:** on the KLN 90B `KLN90BCore.init.test.ts` (the tick order gained the three messages),
  `VolatileMemory.test.ts` (a kept TRI result's type is now its text), the unit tests of the alert moved to the core
  and its type-name cases to `AirspaceAlertTexts.test.ts`, `PersistentMessages.test.ts`'s helper builds and ticks the
  three messages, the render test of the alert imports the core's filter and its #573 pin became a passing test;
  `AirspaceAlert.test.ts` and `AirspacesAlongRoute.test.ts` gained the cases of #582, #573 and #574. On the KLN 89 the
  tests of the SUA rules moved to the core and its formatting cases to `SuaTexts.test.ts`; `NearestSuaList.test.ts`
  boots with the alert off, so that every search with the SUA filter is the list's; `Services.test.ts` counts the
  alert's first session among the hanging calls; `Cursor.test.ts`, `PageSelection.test.ts` and `PageStacks.test.ts`
  moved their placeholder from SET 7 to OTH 3; `PageTrees.test.ts`, `KLN89BUserSettings.test.ts` and
  `Storage.test.ts` gained SET 7 and its keys; and the audit's text fixes changed the expected texts of the course,
  mode, flight plan, boot and Direct To tests.
- **"Left for later" under session 17:** every entry is done. SET 7's switch and buffer are user settings
  (`Storage.test.ts`); the alert leaves out the en-route blocks and searches the circle of the next 10 minutes,
  because it is the KLN 90B's; the buffer stretches the alert and not SUA 1 (`test/render/AirspaceAlert.test.ts`);
  the course message at a turn out of a Direct To comes, as the unit has it (the trainer check below). New entries:
  `Turn Anticipation is` / `disabled for` under session 20, the approach messages left in the KLN 90B under session 19,
  the messages that wait for the failure system, the calls of the session and its untested paths.
- **The trainer check of the session** (2026-12-10): in [the trainer record](../../docs/kln89-trainer-record.md) (the
  block of session 17), with its report `docs/kln89-trainer-data/2026-12-10/report-session-17.md`. `GPS Course is`
  came at the turn after a Direct To to the plan's first and second waypoint (64 and 120 degrees), which does not
  reproduce the reading of 2026-10-26; outside the variation's coverage the trainer lists `Magnetic Var Invalid` and
  never `Outside Auto Magvar`; `Search-the-Sky` never came, since the trainer simulates no satellites. Nothing changed
  in the unit.
- **The checks in the sim** (2026-12-10, through the Coherent GT debugger, the KLN 90B's instrument page): before the
  design, the frame's stall by the size of an answer of a fresh boundary session (design section 13: about 12 ms per
  MB on the maintainer's PC, up to 297 ms for 21 MB at 40 NM around Frankfurt with the wide filter; only a session's
  first answer is large); in the build, that the sim delivers the LODs with every boundary (four levels, a boundary of
  2682 vectors with 500, 300, 200 and 100), so that the SDK's own simplification does not run.
- **The tick cost** (a throwaway benchmark in Node over a synthetic Frankfurt circle, the real alert and the SDK's
  task queue, with the sim's LODs; worst case on purpose: no altitude input and every cylinder area judged; the bar is
  the worst frame times 10 under 33 ms). Before Task 17b: the frame of an answer of the largest step 6.64 ms (66 ms
  times 10), the frame of an area search's answer 4.36 ms (44), both failing; the tick with 20 open messages 0.04 ms
  (0.4). After it: 2.0 to 2.7 ms (20 to 27), 1.6 to 2.0 ms (16 to 20), the largest single task 1.0 to 1.8 ms, the tick
  0.04 to 0.07 ms; the judging frame is now the largest, and it grows with the circle. #573's check costs 0.8 ms in
  Node for five areas of 250 boundaries each. Without the sim's LODs the SDK's simplification of one large boundary
  takes about 42 ms in one task, which no budget splits; the sim does not hand over that case.
- **Done when:** the flight test flies into a restricted area and sees `Airspace Alert` before the boundary and
  `Inside SUA` after it, nothing above the area, the buffer's stretch and the 2 NM rule beside it
  (`test/flight/AirspaceAlert.test.ts`); the audit table has no open row outside sessions 18 to 20 and the failure
  system.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 17").

**The audit** (design section 11). Every "built" row was checked against the code, and every built KLN 89 text against
the tables of the trainer's program, read from the VM's disk image (`Kln89.exe` at image offset 226392064; the message
table at its offsets 0x59CC8 to 0x5A434, the scratchpad table from 0x5D604). Five texts differed and were corrected
(`The KLN 89's message texts as the trainer's program has them`): `GPS Course is` and `Adj Nav Crs to` take the course
unpadded (`%u`; the trainer showed `GPS Course is 30°` that day), `OBS Waypoint > %5.5s` gives `OBS Waypoint > 370km`
in km where the unit had the guide's `>370 km`, `WPT %5.5s Deleted` right-aligns the ident in five cells, and the
scratchpad `D>CRS` has a blank before the Direct To symbol and the course below it blank-padded (` %3u`). Every other
built text is the program's. A "Where" names a file of `kln89/src/`, or of the core where it says so.

*Appendix B*

| Message | Status | Where or why |
|---|---|---|
| `XXXXX Deleted` / `From FPL 0` | built (18 for approaches, 20 for SIDs and STARs) | `data/ProcedureLoad.ts` (`postLoadMessages`, which `data/ApproachLoad.ts` and the SID's and STAR's load share), the en route waypoint right before a loaded procedure that is its first waypoint; the program left-aligns the ident (`%-5.5s`), the opposite of `WPT %5.5s Deleted` |
| `Adj Nav Crs to XXX°` | built (13) | `data/ModeMessages.ts`; the number unpadded (text fixed by the audit) |
| `Airspace Alert` | built (17) | the core's `data/navdata/AirspaceAlert.ts`, the texts `data/navdata/AirspaceAlertTexts.ts`; without the program's fourth line (#210) |
| `All Wpt Remarks Used` / `Delete on OTH 5 Page` | built (5, 8b) | `pages/RemarkRows.ts`; the guide's `OTH 4` is the program's `OTH 5` (session 8b) |
| `Altitude Fail` | built (14) | `data/ModeMessages.ts`; a failed encoder waits for the failure system |
| `APR ACTV Annunciator` / `Fail`, `APR ARM Annunciator` / `Fail` | failure system | a failed lamp driver; the program has `APR Annunciator` / `Fail` for the first |
| `Arm GPS Approach` | built (19a) | the core's `data/ApproachMessages.ts`, the text in `KLN89BCore.ts`; the FAF 3 NM ahead with the approach not armed |
| `Bad Satellite Geometry` / `And RAIM Not Available` | built (19a) | the core's `data/ReceiverIntegrityMessages.ts`, the text in `KLN89BCore.ts`; approach active only |
| `Bad Satellite Geometry` / `See EPE on OTH 1 page` | built (17) | the core's `data/ReceiverIntegrityMessages.ts`, the text in `KLN89BCore.ts` |
| `Check APR ACTV` / `Annunciator`, `Check APR ARM` / `Annunciator` | failure system | an overcurrent on the lamp output |
| `Check MSG Annunciator`, `Check WPT Annunciator` | failure system | an overcurrent on the lamp output |
| `Check Real Time Clock` | failure system | a clock fault |
| `Data base Error:Publ` / `Data Not Usable` / `Service Required` | built (8b) | `KLN89BCore.ts`, a hung boot |
| `Data base Outdated` / `All Data Must Be` / `Confirmed Before Use` | built (17) | the core's `data/navdata/DatabaseOutOfDateMessage.ts`, the text in `KLN89BCore.ts` |
| `GEN RS-232 Data In` / `Error` | failure system | the sim's data never arrives broken |
| `GPS Course is XXX°` | built (8b) | `data/CourseMessage.ts`; the number unpadded (text fixed by the audit) |
| `If Required Select OBS` | built (19a) | the core's `data/ApproachMessages.ts`, the text in `KLN89BCore.ts`; a procedure turn or hold waypoint of an approach, the missed approach's hold included (ruling R4 of block 19a) |
| `Inside SUA` | built (17) | as `Airspace Alert` |
| `Internal Battery Low:` / ... | failure system | the battery |
| `Low Bus Voltage` / `Check Charging System` | built (16) | `data/BusMonitor.ts` |
| `Mag Var for Published` / `Approach Being Used` | built (19a) | `data/ModeMessages.ts`; a manual variation set since the power-on with an approach waypoint active |
| `Magnetic Var Invalid` / `Nav Data Referenced` / `To True North` | built (13) | `data/ModeMessages.ts` |
| `Mag Var for Published` / `VOR Being Used` | built (13) | `data/ModeMessages.ts` |
| `MSG Annunciator Fail`, `WPT Annunciator Fail` | failure system | a failed lamp driver |
| `Nav Data Referenced` / `To True North` | built (13) | `data/ModeMessages.ts` |
| `Nav Data Referenced To` / `User-Defined Mag Var` | built (13) | `data/ModeMessages.ts` |
| `NAV Super Flag Failure` | failure system | the output |
| `No GEN RS-232 In Data` | failure system | the sim's data always arrives |
| `No GPS Receiver Data` | failure system | the receiver |
| `OBS Waypoint > 200nm` / `> 370km` | built (13) | `data/ModeMessages.ts`; the km text fixed by the audit |
| `Other WPTs Deleted` | built (10, 11) | `settings/KLN89BUserFlightplans.ts` |
| `Position of _____` / `_____ has Changed`, `Positions of Other` / `WPTs Have Changed` | not possible | the stored plans and the last active waypoint keep no position, so a moved waypoint cannot be found (design of sessions 10 and 11); the KLN 90B has neither |
| `Press ALT To Set Baro` | built (19a) | the core's `data/ApproachMessages.ts`, the text in `KLN89BCore.ts`; the arming |
| `Press GPS APR for NAV` | built (19a) | the core's `data/ReceiverIntegrityMessages.ts`, the text in `KLN89BCore.ts`; the navigation flagged in approach active; `for` as the program and B-5 write it, where 5-29 has `For` |
| `RAIM Not Available` / `APR Mode Inhibited` / `Predict RAIM on OTH 3` | built (19a) | the core's `data/ReceiverIntegrityMessages.ts`, the text in `KLN89BCore.ts`; the gate of approach active refused; OTH 3 with its prediction built in session 19b (`pages/Oth3Page.tsx`) |
| `RAIM Not Available` / `Cross Check Position` | built (17) | the core's `data/ReceiverIntegrityMessages.ts`, the text in `KLN89BCore.ts` |
| `RAIM Position Error` / `Cross Check Position` | failure system | a faulty satellite |
| `RCVR HW Error: XXXX` | failure system | the receiver |
| `Recycle Power to Use` / `Valid Data Base Data` | built (17) | `data/RecycleMessage.ts`, posted by `pages/Set2Page.tsx`; the side of the power-on in `KLN89BCore.ts` and `pages/startup/InitializationPage.tsx` |
| `Redundant WPTs In FPL` / ... | built (18) | `data/ApproachLoad.ts`, an approach loaded |
| `Timer Expired` | built (15) | `data/CalTimers.ts` |
| `User Data Base Lost` | built (10, 11) | `KLN89BCore.ts`, stored data that does not parse; a battery loss waits for the failure system |
| `User Data Lost` | failure system | the battery |
| `Vnv Alert` | built (14) | `data/VnavAlert.ts` |
| `WPT _____ Deleted` | built (8b, 10, 11) | the text in `settings/KLN89BUserFlightplans.ts`, posted by `KLN89BCore.ts` at the boot and by the core's `FlightplanStore`; the ident right-aligned (text fixed by the audit) |

*Appendix C*

| Text | Status | Where or why |
|---|---|---|
| `Active` / `Wpt` | built (8b) | `pages/Oth4Page.tsx` |
| `D Base` / `Expire` | built (18) | `pages/Apt8Page.tsx`, CRSR on APT 8 and ACT 8 with an expired data base |
| `D>CRS` / `XXX°` | built (13) | `pages/DirectToPage.tsx`; the cells fixed by the audit |
| `Dup` / `Ident` | built (4) | `controls/selects/WaypointSelector.tsx` |
| `Fpl Is` / `Full` | built (10, 11) | `controls/FlightplanList.tsx` |
| `Invald` / `Add`, `Invald` / `Del` | built (18) | `controls/FlightplanList.tsx`, an approach row of FPL 0 |
| `Invald` / `Ent` | built (2, 19b) | `INVALID_ENTRY_MESSAGE` of `controls/editors/DateEditor.tsx`: the dates of SET 2 and CAL 8, and on OTH 3 an ident nothing has (19b) |
| `No Act` / `Wpt` | built (13) | `KLN89BCore.ts` |
| `No Apr` / `In Fpl` | built (19a) | `KLN89BCore.ts`, the GPS APR switch without an approach in FPL 0 |
| `No` / `Intcpt` | built (19b) | `NO_INTERCEPT` of `controls/FlightplanList.tsx`, also posted by `pages/Nav4Page.tsx`: CLR on a DME arc's movable entry at 30 kt or below or without a track, or ENT on `MOVE?` then or when the track meets no arc (the core's `canMoveArcEntry` and `moveArcEntry`, #603) |
| `No` / `Nrst` | built (7a, 7b) | `pages/NearestMenuPage.tsx` |
| `NoSuch` / `Wpt` | built (4) | `pages/startup/InitializationPage.tsx`, drawn by the page; every other untyped ident field creates a user waypoint for an unknown ident |
| `Remrks` / `Full` | built (5) | `pages/RemarkRows.ts` |
| `Used` / `In Fpl` | built (8b) | `pages/Oth4Page.tsx` |
| `USR DB` / `Full` | built (6) | `data/UserWaypointCreation.ts` |

*In the program, not in the guide* (the maintainer, 2026-12-10: check the two the trainer can show and build what it
shows)

| Text | Status | Where or why |
|---|---|---|
| `Search-the-Sky` / `Acquisition Started` | not built | the trainer did not raise it (2026-12-10: a far stored position, a loss of the user data); it simulates no satellites. The KLN 90's guide of ORS 01 defines it (B-2), the KLN 90B's and the KLN 89's guides dropped it, so it is likely a text the newer software never raises (ruling R8, above) |
| `Outside Auto Magvar` / `Coverage Area` | not built | the trainer lists `Magnetic Var Invalid` outside the coverage and never this one (2026-12-10), which the unit already does (ruling R8, above) |
| `Turn Anticipation is` / `disabled for XXXXX` | not built | no trigger in the guide or the trainer, and the program carries old texts: a program string that neither raises is not built (the maintainer, 2026-12-11, session 20) |
| `Using Emergency Battery` | failure system | the power hardware |
| `No RAIM Function` / `In This Unit` | not built | OTH 3's text of the KLN 89 without the B, which this unit is not (design of session 19b, section 8.6) |
| `InvVnv` / `Wpt` (scratchpad) | not built | found by the audit; no page of the guide raises it, and ALT 2 takes its waypoint from FPL 0 by the knob, so no entry is invalid |
| `Invald` / `Freq` (scratchpad) | not built | found by the audit; no page of the KLN 89 takes a frequency entry |
| `Airspace Alert` and `Inside SUA` with `See XXXX freq-PressCLR` | not built | the controlling facility and the CLR jump, a non-goal (#210) |
| `Dummy` | not a message | the table's first entry |

**Goal:** the airspace alert, and every message of the guide accounted for.

- **Guide:** 3-68 to 3-71, appendix B, appendix C.
- **Builds:** the alert before and inside special use airspace, with its buffer and the altitude rules; SET 7. **The
  audit:** a table in the design with every message of appendix B and every scratchpad text of appendix C, each
  marked as built (where), not possible in a sim (why), waiting for the failure system (a message only a failure can
  raise), or waiting for sessions 18 to 20; the messages still missing are built here.
- **Starts from:** `AirspaceAlert.ts`, `AirspacesAlongRoute.ts`, the core's `AirspaceAreas.ts`, `SustainedCondition.ts`,
  `PersistentMessages.ts`, `pages/left/Set8Page`, `AirspaceListPage`.
- **Watch:** the trainer cannot show airspace alerts at all; the sim's airspace data differs from the real
  database's (#523 and the KLN 90B's notes on it).
- **Tick cost:** measure the alert search.
- **Done when:** a flight test flies into an airspace with the alert and the inside message, and the audit table
  has no open row outside sessions 18 to 20 and the failure system.

### 18. Loading approaches

**Done 2026-12-10** on the branch `kln89-session-18`. The design is
[docs/superpowers/specs/2026-12-10-session-18-approaches-design.md](superpowers/specs/2026-12-10-session-18-approaches-design.md),
the plan [docs/superpowers/plans/2026-12-10-session-18-approaches.md](superpowers/plans/2026-12-10-session-18-approaches.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1, 6, 11, 13, 14 and 16, UI 2, UI 4, UI 9
and UI 10). The core changed first, each change a commit of its own that changed nothing a pilot of the KLN 90B sees:

- **The cuts in the KLN 90B:** `SidStar` takes the core's receiver (`NavGps`) and navigation state (`NavState`) and
  imports the core's `roundBearing`; its texts went to the KLN 90B's `data/navdata/ProcedureTexts.ts` (the approach
  names and the suffix glyphs as functions, and `KLN90B_PROCEDURE_NAMES`), which the unit passes to `SidStar` as its
  `ProcedureNames`, so that `SidStar.ts` holds no unit text.
- **The moves:** `SidStar.ts` whole to `klncore/src/data/navdata/SidStar.ts` (its SID and STAR half unused by the
  KLN 89 until session 20), with `SidStar.test.ts`, the procedures harness test
  (`klncore/test/unit/testing/procedures.test.ts`) and the reader `identsOf` they need
  (`klncore/testing/navdata/idents.ts`), its comments naming their guide; then `procedureAirportIndex` (#480) to the
  core's `FlightplanEdit.ts`, with tests of its own, since the KLN 90B had none.

The KLN 89 then has its approach names and its `SidStar` (`data/navdata/ApproachTexts.ts`, `props.sidstar`), APT 8 and
ACT 8 with the steps of an approach's selection (`pages/Apt8Page.tsx`, `pages/ApproachSteps.tsx`, the list control
`controls/PinnedList.tsx`) and APT 7 as a placeholder, the load into FPL 0 with its messages and its question that
makes room (`data/ApproachLoad.ts`, `pages/ApproachMakeRoomPage.tsx` over the new base
`pages/MakeRoomQuestionPage.tsx`, which `FplMakeRoomPage` now extends too), FPL 0 with the approach (the header with
`CHANGE APPR?` and `DELETE APPR?`, the numbers, the suffixes, the fence and `Invald Add` / `Invald Del`;
`controls/FlightplanList.tsx`, `FlightplanRow.tsx`, `FlightplanView.ts`), the suffix in the status column, on NAV 1 and
on ACT row 0, the approach dropped after more than 5 minutes off (`data/VolatileMemory.ts`), ALT 1's ESA to the missed
approach point (`data/AltitudeMinimums.ts`) and the Direct To's cancel of APR ACTV (`pages/DirectToPage.tsx`). The
core's approach modes run from this session on (design section 9a). Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **The released KLN 90B** is unchanged in behavior: its commits of the session are cuts and moves only, and its
      tests passed unchanged but for their imports and the lines named under "Existing tests changed".
    - **The KLN 90B's `Apt8Page.loadNow`** opens FPL 0's batch (`startBatchInsert`) and finishes it without a
      `finally`, the same unguarded batch the KLN 89's load had until the review of Task 7 put it in a `try` /
      `finally` (`The approach load keeps FPL 0 publishing after an error`): an edit that throws inside the batch
      would leave FPL 0 publishing nothing more to the store and the flight planner's mirror. #222's check of the room
      again before the load guards the one way in that is known, and no reproduction was found. At the maintainer's
      request it was guarded the same way in this session (`The KLN 90B's approach load keeps FPL 0 publishing after an
      error`), without an issue. The KLN 90B's SID and STAR load (`Apt7Page.tsx`) has the same unguarded batch.
    - **#587, filed by the final review and fixed at the maintainer's request** (a `fixes` commit, which changes the
      released KLN 90B): its Super NAV 1 and Super NAV 5 kept the approach suffix of a Direct To target after the
      approach was deleted from FPL 0. Both now show the suffix only while the active waypoint is in FPL 0, as the
      KLN 89's status column, NAV 1 and ACT row 0 do (`SuperNav1Page.test.ts`, `SuperNav5Left.test.ts`).
    - **The calls of the session to check** are in "Left for later" ("No source: the calls of session 18"). The ones a
      pilot meets first: the order of APT 8's list (ruling R6), the circling DME names `VOR/D-` and `NDB/D-`, the room
      question asked again with a new count (R7, R7b), and the from mark on FPL 0's header row.
    - **Nothing was seen in the sim.** With an approach in FPL 0 the core's modes now arm within 30 NM of its airport
      and activate before the FAF, and nothing but the approach's deletion disarms them until the GPS APR switch comes
      in session 19.
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-10, design section 3): `SidStar.ts` moves
  to the core whole (approach A); approaches with a DME arc load now, their entry the intercept computed at the load,
  and `MOVE ?` waits for session 19; ALT 1's ESA stops at the missed approach point; the trip of CAL 1 and CAL 2 stays
  over the whole plan, as the trainer showed; the approach modes arm and activate by the core's rules from this
  session on, with no option to hold them off, and the Direct To's cancel of the approach mode comes here.
- **The rulings of the build** (the ledger of the session): the tests' approach world (`test/harness/approaches.ts`)
  places the trainer's Chicago airports and fixes as facilities of its own, never added to `testDatabase()`, so that
  no other test's scan changes (R1); the deleted waypoint's message cuts and pads the ident to five cells (R2); the
  KLN 89's tests that walk the APT and ACT pages change for APT 7 and APT 8 (R3); no `GPS Course is` after a load that
  moves the active waypoint to the approach's copy (R4): the trainer's DTK changed by 7 degrees in all three active
  cases, the plan leg's too, with neither fix moved, which the published variation of an approach waypoint explains
  (4-47, session 19) and not the load, so design section 7.2 was corrected; an active adjacent duplicate with room
  needed answers `Fpl Is Full`, which no trainer reading shows (R5); APT 8 lists the approaches to a runway first,
  then the circling ones, each part alphabetical by the name as shown, because the trainer's KAUW (`VOR/D 12`,
  `NDB- B`, `VOR- A`) fits no plain alphabetical order (R6; design section 6.2 corrected); the room question's ENT
  plans again, and a plan that now needs another count asks again with it rather than deleting more than the question
  named (R7), while one that needs none any more loads at once, there being no question of 0 (R7b); NAV 1's to ident
  carries the suffix, by the trainer's follow-up A, though no figure of chapter 5 shows NAV 1 (R8); a Direct To in APR
  ACTV goes to ARM, not to en route, and ARM stays ARM within 30 NM (R9: 5-4 step 5 and 5-2, the core's
  `deactivateApproach`, the KLN 90B the same; design section 9a and the plan corrected). Task 2's moved name tests
  grew by the three that hold the KLN 90B's literals apart from the conversion tests, accepted since nothing was lost.
- **Other changes to the plan:** the review of Task 9 found the trainer's ACT scan (`2 UGi 379`) showing the suffix on
  ACT row 0, which the plan had left out: built in a fix round (`ActContext.suffix`, `WaypointPage.rowZero`), and with
  it, a cheap fix of the KLN 89 in the same area, the ACT letter `T` for a runway fix and a coded terminal fix
  (`IntPage.actValue`; the trainer record of 2026-11-28, #542, and the check's `4 RW23m T`), where every intersection
  showed `I`; design section 8.1 had the suffix in cell 16, and the trainer's screens put it right after the ident,
  in cell 16 only after an ident of five letters (corrected in the build); the window's functions of
  `FlightplanView.ts` take the items (the waypoints, the header, the fence and the entry row) where they took a count;
  the steps' three lists are one new control (`controls/PinnedList.tsx`); `ActPage`'s inner page is a `FourLinePage`,
  since APT 7's placeholder is no waypoint page, and CRSR goes to the page shown, for ACT 8's `D Base`; the review of
  Task 7 put the load's batch into a `try` / `finally`; and the KLN 90B's harness reader `identsOf` moved to the core
  for the moved tests, re-exported by `kln90b/test/harness/readers.ts`.
- **Existing tests changed:** on the KLN 90B `SidStar.test.ts` (its receiver stubs became the `NavGps` the conversion
  takes; its name assertions take the test's own `ProcedureNames`, and its tests of the approach names and the unit's
  literals went to `ProcedureTexts.test.ts`), which then moved to the core with the procedures harness test, their
  imports changed, and a comment of `SuperNav1Page.test.ts` that named `SidStar.getWptSuffix`. On the KLN 89
  `FlightplanView.test.ts` (each count became the array of the items, the expectations unchanged), `PageTrees.test.ts`,
  `AptPage.test.ts` and `ActPage.test.ts` (APT 7 and APT 8 in the walks, R3) and `test/harness/navdata.ts`, whose fake
  approaches of KLIT and YSRI, a name and a type for APT 3, became circling approaches without legs, because APT 8 now
  lists them and the conversion's filter reads their transitions; APT 3's rows are unchanged.
- **"Left for later" under session 18:** every entry is done. ALT 1's ESA stops at the missed approach point
  (`test/render/pages/AltPage.test.ts`); CAL 1 and CAL 2 keep the whole plan with an approach, which
  `test/render/pages/Cal1Page.test.ts` holds; the entry of the temporary waypoints moved to session 20 unchanged,
  because the conversion adds no waypoint to the repository (an arc's entry is a facility of its leg alone); the
  procedures harness test moved with `SidStar.ts`. Under session 19 the Direct To's `deactivateApproach()` is done
  (R9). New entries: under session 19 the modes running without the GPS APR switch, NAV 4's approach legs, the course
  message after a load and the arc entry's `MOVE ?`; the calls of the session and its open trainer readings.
- **The trainer check of the session** (2026-12-10): in [the trainer record](../../docs/kln89-trainer-record.md) (the
  block of session 18), before the design, with its report
  `docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md`, which has every screen with its cells and the
  program's texts; its follow-ups read the adjacent IAF while it is active and APT 8's cursor stops. What it left open
  is in "Left for later" ("No source: open trainer questions of session 18").
- **The tick cost:** not measured. The conversion runs once per ENT in the input's handler, as the KLN 90B's; in a
  tick only FPL 0's rows, which compute no more than before, and the ESA, which stops earlier (design section 13).
- **Done when:** approaches of several kinds (an NDB approach whose IAF, FAF and MAHP are one fix, an RNAV approach
  with an ident of five letters, a VOR/DME approach with several IAFs and DME arcs, circling NDB and VOR approaches)
  load into FPL 0, are changed and deleted, and render tests hold the lists (`test/render/pages/Apt8Page.test.ts`,
  `test/render/ApproachLoad.test.ts`, `test/render/pages/FplApproach.test.ts`).
- **The calls of the session** are in "Left for later" ("No source: the calls of session 18").

**Goal:** an approach can be selected and is part of FPL 0.

- **Guide:** 5-1, 5-5 to 5-10 (selecting, terminal waypoints, changing and deleting), 3-52 (APT 8).
- **Builds:** APT 8 and the same page among the ACT pages; the steps of the selection down to the question that
  adds the approach; the approach in FPL 0 with its header, its fixed waypoints, their suffixes and the fence after
  the missed approach point; changing and deleting the approach; the conversion of the sim's procedures and the
  filter for those the unit cannot fly; the loss of procedures after a longer power-off; the messages of loading.
- **Starts from:** `SidStar.ts`, `pages/right/Apt8Page`, `Flightplan.ts` (procedure legs),
  `pages/left/ProcedureMakeRoomPage`, the core's `klncore/testing/navdata/procedures.ts` (since sessions 10 and 11).
- **Watch:** APT 8, its ACT page and the approach steps exist only on a unit approved for approaches (session 2);
  a procedure with transitions needs one, and an approach starts at an initial approach fix (the maintainer's ruling
  for the KLN 90B); the KLN 89 does not add the airport when an approach is loaded (#536); when FPL 0 overflows, the
  KLN 89 deletes waypoints from its start.
- **Done when:** approaches of several kinds load into FPL 0, can be changed and deleted, and render tests hold the
  lists.

### 19a. Flying approaches: the modes, the messages and the Direct To

**Done 2026-12-10** on the branch `kln89-session-19a`. The maintainer split the old block 19 into 19a and 19b at the
start of the session. The design is
[docs/superpowers/specs/2026-12-10-session-19a-flying-approaches-design.md](superpowers/specs/2026-12-10-session-19a-flying-approaches-design.md),
the plan [docs/superpowers/plans/2026-12-10-session-19a-flying-approaches.md](superpowers/plans/2026-12-10-session-19a-flying-approaches.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1 to 3, Core 11 to 14, UI 2, UI 4, UI 9 and
UI 13, and Part 3). The core changed first, each change a commit of its own that changed nothing a pilot of the KLN 90B
sees:

- **The cuts in the KLN 90B:** its six approach messages (`ARM GPS APPROACH`, `IF REQUIRED SELECT OBS`, `PRESS ALT TO
  SET BARO`, the approach's `BAD SATELLITE GEOMETRY`, `APR MODE INHIBITED` and `PRESS GPS APR`) took their texts from
  the unit, then read the core's `NavState` and `ModeController` in place of the unit's state (the barometer's
  reminder takes two functions: whether the unit's ALT page shows and whether an air data computer sends the
  barometer), and then compute their conditions in the calculation tick and answer from a flag, as session 17 made the
  en route ones.
- **The moves:** the receiver's three to the core's `klncore/src/data/ReceiverIntegrityMessages.ts`, beside the en
  route ones, and the three reminders to the new `klncore/src/data/ApproachMessages.ts`, with core unit tests of their
  rules over the core's fake navigation and comments that name both guides.
- **The two hooks of the variation** (design section 8): `KLNMagvar.getNavigationMagvar()`, which the core's
  `ModeController` and `NavCalculator` ask for the navigation to the active waypoint, and `getMagvarForLeg(leg, prev)`,
  which `flightplanColumn` asks for a row's DTK. Both return what the core used before, and the KLN 90B overrides
  neither.

The KLN 89 then has the GPS APR switch with `No Apr` / `In Fpl` (`MainPage.approachArmPressed`, `KLN89BCore.ts`), the
lamps tested in flight and FCS LOC ENG as `L:KLN90B_FcsLocEng` (`data/NavOutputs.ts`, `Interconnect.fcsLocEng`), the six
approach messages with the program's texts (`KLN89BCore.ts`), OTH 1's `DEGRD` by the alert limit of the mode
(`Oth1Page.tsx`), NAV 1's CDI scale tested in ARM and ACTV, the approach's variation (`data/navdata/KLN89BMagvar.ts`)
with `Mag Var for Published` / `Approach Being Used` (`data/ModeMessages.ts`) and the course message after a load
(`data/CourseMessage.ts`, the event `approachLoaded` of `data/ApproachLoad.ts`), the Direct To default past the missed
approach point (`pages/DirectToPage.tsx`, 3-33 rule 4), the default's suffix, and the page that asks how an approach
fix is used (`pages/ApproachWaypointUsePage.tsx` over the new base `pages/UsedAsPage.tsx`, which `WaypointTypePage` now
extends too; `data/ApproachWaypointUses.ts`), and flight tests of the whole approach (`test/flight/Approach.test.ts`).
Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **The released KLN 90B** is unchanged in behavior: its commits of the session are cuts, moves and the two hooks.
      Its tests passed unchanged but for their imports and two harnesses: `test/unit/data/PersistentMessages.test.ts`
      builds and ticks the six messages, and `test/render/KLN90BCore.init.test.ts` lists them in the tick order. No
      behavior assertion changed (ruling R3). A KLN 90B render test was added: `PRESS ALT TO SET BARO` does not show
      while an air data computer sends the barometer (`test/render/data/PersistentMessages.test.ts`).
    - **The switch in ACTV before the FAF** returns to ARM, and the next calculation activates again, since the
      conditions of ACTV still hold. This is the open #162 of both units (ruling R7): the AVsoftech trainer showed the
      same, and 5-2 forbids a return to ACTV only past the FAF. No new issue. The flights press the switch, D-> and OBS
      past the FAF.
    - **The ACTV scale** rises from 0.300 to 0.312 for the one calculation past the FAF before the sequencing, by
      #163's ruled rule that the scale follows the distance to the FAF both ways (ruling R8).
    - **The approach's variation** is the SDK's `MagVar` at the approach's airport, the maintainer's decision after the
      sim check (below). The trainer's approach copies read 3 to 8 degrees below the en route copy, different per copy,
      for no known cause; that is not modeled, so the unit's DTK on an approach copy differs from the trainer's by those
      degrees.
    - **The Direct To default names its copy with the suffix** (`UGf`, `RW23m`, `UGh`; ruling R6, the trainer), a fix on
      the side of session 18's bare ident. `FplApproach.test.ts`'s session-18 expectation of `UG` from the FAF's row
      became `UGf`.
    - **A failing flight's recording** cannot be written on Windows when the test's title is long: the core's
      `klncore/testing/flight/Recorder.ts` names the file after the title, and the path grows past the limit (ENOENT).
      Seen in the build; a matter of the test harness of both units for the final review.
    - **Nothing was seen in the sim** but the sim check of the variation before the design: the switch, the lamps,
      FCS LOC ENG and the messages are held by tests.
    - **The calls of the session to check** are in "Left for later" ("No source: the calls of session 19a"). The ones a
      pilot meets first: the switch over the message page, `Press ALT To Set Baro` kept while the message page covers
      ALT 1, the approach's variation on FPL 0's approach rows whenever the approach is loaded, and the course message
      after a load.
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-10, design section 3): session 19 split
  into 19a (the modes, the lamps, the messages, the variation, the flight tests and the Direct To around an approach)
  and 19b (DME arcs, NAV 4's approach drawing, OTH 3); all six approach messages moved to the core with the texts passed
  in (approach A); FCS LOC ENG built as `L:KLN90B_FcsLocEng`; and the approach's variation the SDK's `MagVar` at the
  approach's airport (option 1), since the airports' own `magvar` in the sim's navdata was 0, sign-flipped, wrong or of
  an old epoch at more than half of the 44 airports the sim check read (design section 3).
- **The rulings of the build** (the ledger of the session): the KLN 90B's two harnesses changed with the third cut, no
  behavior assertion with them (R3); `If Required Select OBS` comes also before the missed approach's hold, as the
  guide's examples have it 4 NM before the holding point (R4: 5-17 step 10, 5-26 step 17; 5-15's note is about the
  course reversal at the IAF); the use page's keys: CLR, CRSR, NRST and MSG answer nothing and pop it, and D->, OBS and
  ALT act as over the Duplicate Waypoint page pushed from the Direct To page (R5); the Direct To default that names an
  approach copy shows its suffix (R6, the trainer); the switch in ACTV before the FAF is #162 (R7); the scale's rise
  past the FAF is #163's rule (R8). A finding of the core at an IAF that is also the FAF would have been pinned and
  filed (R2): there was none, since the core goes from `MKi` straight to the leg `MKf` to `RW01Lm`, as the trainer did
  at `UGi`.
- **Other changes to the plan:** ALT 1 and the Self Test page each wrote the rule of a barometer sent by an air data
  computer out; it is now one function, `isBaroTransmitted` of `settings/KLN89BPlaneSettings.ts`, which the message uses
  too. The load did not arm the course message, since its move of a pilot's Direct To to the approach's copy publishes
  no change of the active waypoint, so the event `approachLoaded` was built (design section 8 asked for that case). The
  core's fake navigation (`klncore/testing/nav/fakeNav.ts`) got the option `magvar`, a factory of a subclass.
  `approachWorld()` got KRAC `RNAV 04`, a test airport with a hold at its IAF for `If Required Select OBS`, not one of
  the trainer's. The airspace alert's silence is flown in ARM only; ACTV is held by the core's unit tests. The editor's
  hook `chooseUse` and its option `suffix` were the builder's way (design section 15). The design's line on `Press GPS
  APR for NAV` said the program writes `for` where the guide writes `For`; B-5 writes `for` too, only 5-29 has `For`
  (corrected in the design by the documents' commit).
- **Existing tests changed:** on the KLN 90B the two harnesses above, and the imports of
  `KLN90BCore.init.test.ts` and `PersistentMessages.test.ts` after the move. On the KLN 89 `ApproachLoad.test.ts` (a
  load within 30 NM now arms, so `Press ALT To Set Baro` is listed beside the load's message), `FplApproach.test.ts`
  (`UGf`, R6), `WaypointTypePage.test.ts` (the title `Used as:`), `KLN89BMagvar.test.ts` and `ReferenceAirport.test.ts`
  (the variation's constructor) and `Hardware.test.ts` (the new LVar's name).
- **"Left for later" under session 19:** what design section 13 gave 19a is done. `DEGRD` follows the mode's alert
  limit (`Oth1Page.test.ts`); the switch, the lamps and FCS LOC ENG are built and flown (`ApproachModes.test.ts`,
  `test/flight/Approach.test.ts`); NAV 1's scale holds in ARM and ACTV, and no list of the scales the pilot saw is kept
  (a call); `noApproach` shows `No Apr` / `In Fpl`, and `Mag Var for Published` / `Approach Being Used` is built
  (`ApproachVariation.test.ts`); `Press ALT To Set Baro` comes at the arming (`ApproachMessages.test.ts`); the modes
  run with the switch and are flown; the course message after a load posts by the 5-degree rule
  (`ApproachLoad.test.ts`); the receiver's approach messages are in the core; the airspace alert is silent in ARM in
  flight. The rest moved to session 19b. New entries: OTH 3 named by `APR Mode Inhibited` under session 19b, the calls
  of the session and its untested paths.
- **The trainer check of the session** (2026-12-10): in [the trainer record](../../docs/kln89-trainer-record.md) (the
  block of session 19a), before the design, with its report
  `docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md`, which has every screen with its cells. It
  found the use page (high), the approach copies' own variation and its message (high on the readings), the default
  past the MAP and `If Required Select OBS` 4 NM before the IAF (medium), and the program's texts. The trainer cannot
  arm, so the switch, the lamps, `Arm GPS Approach` and the cancels rest on the guide.
- **The sim check** (2026-12-10, before the design, the maintainer started the sim): the airports' own `magvar` of the
  sim's navdata against the SDK's `MagVar` at 44 airports (design section 3).
- **The tick cost** (a throwaway benchmark in Node, 1000 calls of `ModeController.tick()` at the ACTV gate, each running
  the whole check): the gate with the live RAIM and both RAIM predictions, its costly case, took 1.6 ms at the worst
  (the first, cold calls; p99 0.19 ms), 16 ms at the bar of 10 times, under one frame of 30 fps (33 ms). It runs at
  most every 10 s while the gate refuses (`APR_INTEGRITY_RETRY`), or once when it passes; a refusal by the live RAIM
  runs no prediction. OTH 3's prediction is session 19b's.
- **Done when:** the flights of `test/flight/Approach.test.ts` cover a full approach (arming at 30 NM with the ramp to
  1.0, activation 2 NM before the FAF with FCS LOC ENG and the ramp to 0.3, no sequencing at the missed approach point,
  D-> past it offering the missed approach and ENT flying it in ARM), the cancels (the switch in ARM and in ACTV, D->
  and OBS in ACTV, the approach deleted in ARM and in ACTV), the integrity cases, `If Required Select OBS` before an
  IAF with a hold, and the airspace alert's silence in ARM. The plan's sequencing on through the missed approach
  after its first waypoint is not flown. The arc of the old block's "Done when" goes to 19b.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 19a").

**Goal:** a loaded approach can be flown.

- **Guide:** 5-2 to 5-4 (the modes, the scale, the GPS APR switch), 5-10 to 5-21 (the examples), 5-27 to 5-29
  (approach problems), 3-32 and 3-33 (the Direct To's default and the use page), 4-46 and 4-47 (the published
  variation), appendices B and C; IM 1-3, 2-5 and 2-7 (the lamps, FCS LOC ENG).
- **Builds:** the GPS APR switch and `No Apr` / `In Fpl`; the ARM and ACTV lamps in flight and FCS LOC ENG; the six
  approach messages in the core; the approach's variation and its message; the Direct To default past the missed
  approach point and the page that asks which use of an approach fix is meant; OTH 1's `DEGRD` and NAV 1's scale under
  the modes; flight tests of the arming, the activation, the missed approach and the cancels.
- **Starts from:** `ModeController.ts` (the approach modes, since session 18), `PersistentMessages.ts` (the approach
  messages), the KLN 90B's approach flight tests, `klncore/testing/gps/predictionStub.ts`.
- **Watch:** the trainer shows neither mode; the KLN 89 shows the modes only on the annunciators.
- **Tick cost:** measure the ACTV gate's RAIM predictions.
- **Done when:** flight tests cover a full approach with a missed approach, arming, activation and the cancel cases.

### 19b. Flying approaches: DME arcs, NAV 4 and OTH 3

**Done 2026-12-11** on the branch `kln89-session-19b`. The design is
[docs/superpowers/specs/2026-12-11-session-19b-arcs-nav4-oth3-design.md](superpowers/specs/2026-12-11-session-19b-arcs-nav4-oth3-design.md),
the plan [docs/superpowers/plans/2026-12-11-session-19b-arcs-nav4-oth3.md](superpowers/plans/2026-12-11-session-19b-arcs-nav4-oth3.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1, Core 2, Core 12 to 14, UI 8, UI 9, UI 13
and Part 3). The core changed first, each change a commit of its own:

- **The cut and the move of `moveArcEntry`:** the KLN 90B's function lost its status line text and its `Sensors`: it
  takes the core's `NavGps` and returns its outcome (`moved`, `noIntercept` or `gone`, the leg no longer an arc's
  entry), and its two callers publish `NO INTRCEPT` on `noIntercept`, as the function did. It then moved to
  `klncore/src/data/flightplan/ArcEntryMove.ts`, with core tests of its outcomes over the arc of
  `klncore/testing/navdata/arcRoute.ts`, a fixture taken out of `ActiveWaypoint.test.ts`.
- **The RAIM prediction series** (`klncore/src/gps/RaimPredictionSeries.ts`): the seven predictions of a RAIM
  prediction, the ETA less 15 minutes to the ETA plus 15 in steps of 5, one `predictRaim` per calculation tick, so that
  no tick runs more than one. Each unit builds one over its receiver's prediction context, ticks it right after its
  inputs and hands it to its pages as `raimSeries`; the page that shows starts its own series.
- **STA 5 on the series** (`fixes #589`, the maintainer's decision): it starts the series where it scheduled its timer,
  keeps its 10 s and its `COMPUTING`, and shows the bars once the 10 s are up and the series is done.

The KLN 89 then has `MOVE?` on a DME arc's entry in FPL 0 (`controls/FlightplanRow.tsx`, `controls/FlightplanList.tsx`)
and in NAV 4's scan field (`pages/Nav4Page.tsx`), and `No` / `Intcpt` at once without a track; NAV 4's drawing of an
approach (`controls/map/Nav4Map.tsx`: the arc, dashed before its entry, no line from the missed approach point on, a
Direct To's legs up to it), AUTO without the leg after the MAP, and `ARC` with the live radial and the forced DTK of row
3 while the arc is flown (`data/ArcRadial.ts`, `controls/Nav4Row3Field.tsx`); OTH 3 with its RAIM prediction
(`pages/Oth3Page.tsx`, `data/RaimIntervals.ts`), for which `WaypointEditor` got the option `steadySuffix` and
`TimeEditor` the option `colon`; and flight tests of the arc approach (`test/flight/DmeArc.test.ts`). Against the plan
and the roadmap's block:

- **For the maintainer at the close:**
    - **The released KLN 90B** changes in one place a pilot can see: STA 5's bars come in the next display tick after
      its 10 s, up to 250 ms later than before, because the page waits for the series as well (#589). Its other
      commits are the cut and the move. Its tests passed unchanged but for their imports, `dmeArc.test.ts`'s four
      `toBe(true)` that the return type made `toBe('moved')` (ruling R3), three STA 5 tests whose spy now stands before
      the page's start, their timing setup only (R2), and `KLN90BCore.init.test.ts`, which lists `raimSeries` in the
      props and in the tick order.
    - **Two bugs of the core, in both units,** found by the session's checks and filed, each pinned by an `it.fails` in
      `klncore/test/unit/data/navdata/NavCalculatorArc.test.ts`, not fixed: **#590**, with turn anticipation off a DME
      arc with more than 180 degrees ahead sequences its end fix at once (the engine's TO/FROM splits at 90 degrees in
      `tickWithoutTurn`); and **#591**, with turn anticipation on an arc's end fix is sequenced at once when more than
      180 degrees less the turn at the end fix lie ahead, since the bisector of that turn is taken as a straight line.
      The published KAUW D104U arc, 164 degrees from its start with a turn of 90 degrees onto the final, cannot be
      flown from its start: the flights start on AUW's 020 radial, 80 degrees of arc (ruling R7). #591 is fixed since
      2026-12-15: on an arc the bisector counts only while the aircraft crosses it forward, as in the trainer's program.
      #590 is a limit of the real unit, which cannot fly such an arc (the trainer, 2026-12-15), so it stays and its pin
      is a passing test.
    - **The TO/FROM output on an arc** stays on the bearing to the active waypoint, the arc's end fix (the maintainer's
      decision; A-1 draws the bearing straight to the waypoint): the angle to the arc's tangent is half the arc still
      to fly, so the output shows TO with less than 170 degrees ahead, neither between 170 and 190, and FROM beyond.
      The flights hold TO along the KAUW arc. Replaced on 2026-12-15 by the maintainer: on an arc the output follows the
      engine's TO/FROM, without the band ([docs/decisions.md](decisions.md)).
    - **`ARC`'s radial reads `000` at north**, not the plan's `360` (ruling R4): the design has it as the entry's name
      takes it, and `roundBearing` gives `000` there by design (#263). One line of `arcRadialText` and its test if the
      maintainer wants `360`.
    - **The map's labels are bare idents** (the trainer, high): the roadmap's line that the guide's figures show the
      suffixes on them was wrong. Only the scan field shows a suffix, now that of every approach waypoint.
    - **The trainer once drew no line after a Direct To to the MAP**; the unit draws the Direct To's line there too, one
      rule for every target (design section 7.1).
    - **Nothing was seen in the sim:** the arcs, NAV 4 and OTH 3 rest on the trainer, the guide and the tests.
    - **The calls of the session to check** are in "Left for later" ("No source: the calls of session 19b"). The ones a
      pilot meets first: `ARC` and the forced DTK already while the entry is active within 30 NM of the arc's circle,
      row 3 staying on the DTK after the arc, and OTH 3's result, which the trainer could never show.
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-11, design section 3): approach A,
  `moveArcEntry` and the RAIM prediction series in the core; STA 5 spreading its predictions as OTH 3 does, filed as
  #589 and fixed in the session; and the TO/FROM output kept on the bearing to the active waypoint.
- **The rulings of the build** (the ledger of the session): the trainer check of the session and its follow-up copied
  into the repository by the controller (R1); the existing STA 5 tests changed in their timing setup only, never in an
  assertion (R2); `toBe('moved')` in `dmeArc.test.ts` (R3); `000` at north (R4); a Direct To to the arc's entry draws
  the arc leg with its dashed part, which marks where the published arc starts, as the trainer drew it whenever it
  drew the arc (R5); OTH 3 dashes the ETA when it is built without one (the record of 2026-11-25) and keeps what it
  shows while it is shown and the ETE goes (the reading of 2026-12-11), both at once (R6); the bisector bug an issue
  and a pin, and the flights on the 020 radial (R7); the course message after a load with an arc can only stay quiet,
  since a load moves a pilot's Direct To only to the approach's copy of an adjacent duplicate, which an arc's entry
  never is, so flight 3 holds that nothing posts at the load and session 19a's render test the positive case (R8).
- **Other changes to the plan:** NAV 4's drawing context is built again whenever the projection's range changes,
  because the core's context takes the resample distance of an arc from the range it is built at, and NAV 4 built it
  once, which would have drawn every arc as its chord. `ARC` and the radial show only while the map draws
  (`isMapDrawn`: a fix and a direction up), row 3 stays forced by `shownArc` alone. "Within 30 NM of the arc" is the
  distance to the arc's whole circle. `ARC` is lit in map columns 70 to 81, not to 82, since the label font's `C` is
  three columns wide. NAV 4's scan field shows the suffix of every approach waypoint, and CRSR and an inner click end
  its question too. OTH 3 needed the two editor options above; `INVALID_DATE_MESSAGE` became `INVALID_ENTRY_MESSAGE`,
  which SET 2, CAL 8 and OTH 3 share, since an ident nothing has gives `Invald` / `Ent` on OTH 3; and OTH 3 cancels its
  series when it goes. OTH 3 was the last placeholder of its type, so the placeholder tests moved to APT 7, the one
  left.
- **Existing tests changed:** on the KLN 90B those above, and its `NavCalculator.test.ts` (an import and a comment); in
  the core `ActiveWaypoint.test.ts` (its arc fixture taken out). On the KLN 89 `FplApproach.test.ts` (CLR on the arc's
  entry without a track gives `No` / `Intcpt`, where it gave `Invald` / `Del`), `PageTrees.test.ts` (the stub's
  `modeController`, OTH 3 built, `raimSeries` in the props), and `Cursor.test.ts`, `PageSelection.test.ts` and
  `PageStacks.test.ts` (the placeholder they use, APT 7 in place of OTH 3).
- **"Left for later" under session 19b:** every entry is done. The TO/FROM band stays on the bearing to the active
  waypoint and is held in flight (`test/flight/DmeArc.test.ts`); NAV 4 draws the arc with its dashed part and nothing
  from the MAP on (`Nav4Map.test.ts`), and its labels stay bare, the entry's line on the suffixes being wrong; `MOVE?`
  and `No` / `Intcpt` are built on FPL 0 and NAV 4 (`FplApproach.test.ts`, `Nav4Page.test.ts`, `DmeArc.test.ts`); OTH 3
  is built (`Oth3Page.test.ts`, `RaimIntervals.test.ts`); the course message posts at the leg changes onto the arc and
  off it, never along it, and nothing at a load (`DmeArc.test.ts`, R8). New entries: the calls of the session, its open
  trainer questions and its untested paths.
- **The trainer check of the session** (2026-12-11): in [the trainer record](../../docs/kln89-trainer-record.md) (the
  block of session 19b), before the design, with its report `docs/kln89-trainer-data/2026-12-11/report-session-19b.md`,
  which has every screen with its cells and pixels, and a follow-up on FPL 0's `MOVE?` and the Direct Tos on NAV 4. It
  found the bare labels, the arc's drawing, no line from the MAP on, when `ARC` and the forced DTK show, AUTO down to
  1 NM, `MOVE?` on both pages and OTH 3's fields (high). The trainer simulates no satellites, so OTH 3's result rests
  on the guide's figures 5-29 and 5-30.
- **The tick cost** (a throwaway benchmark in Node on the maintainer's PC): `predictRaim` on the unit's real prediction
  context, 1000 calls over six places and a day of times: the cold first call 0.39 ms, p99 0.11 ms, the worst 1.29 ms,
  12.9 ms at the bar of 10 times, under one frame of 30 fps (33 ms); the series runs one per calculation tick, for OTH 3
  or STA 5. NAV 4's redraw with the KAUW arc in view, 300 redraws: p99 0.29 ms, the worst 0.70 ms, 7.0 ms at 10 times;
  by range the smallest, 1 NM, costs most (its worst 2.0 ms), since the arc off the map is resampled finely. OTH 3
  allocates a little in each display tick (the future legs, the times), negligible against the bar.
- **Done when:** `test/flight/DmeArc.test.ts` flies KAUW `VOR/D 12` by its arc from AUW's 020 radial to the missed
  approach point (the intercept at the load, `ARC` and the forced DTK, ARM at 30 NM, the turn onto the arc, TO along
  it, the turn at CF12, ACTV before the FAF, the MAP), `MOVE?` on a heading toward the arc with the new intercept flown,
  and the course message; render tests hold `MOVE?` and `No` / `Intcpt` on FPL 0 and NAV 4, NAV 4 with an approach and
  OTH 3. The arc is not flown from its published start (#591; since its fix of 2026-12-15 a flight starts on the 100
  radial).
- **The calls of the session** are in "Left for later" ("No source: the calls of session 19b").

**Goal:** the DME arcs, the map of an approach and the RAIM prediction: what block 19 had and session 19a left out
(design of session 19a, section 2).

- **Guide:** 5-22 to 5-27 (DME arcs: the intercept, `MOVE ?`, the recomputation), 5-13, 5-17 and 5-20 (NAV 4 with an
  approach), 5-27 and 5-28 (OTH 3, the RAIM prediction).
- **Builds:** the DME arcs: `MOVE ?` on the arc's entry in FPL 0 and on NAV 4, `No` / `Intcpt` (C-1), the intercept's
  recomputation and the core's `moveArcEntry`; NAV 4's approach drawing (the arc drawn, dashed before its entry, no
  lines past the missed approach point, the labels with bare idents (the trainer, 2026-12-11; this line first read
  suffixes into the guide's figures), `ARC` and the forced DTK of row 3, AUTO down to 1 NM); OTH 3 with its RAIM
  prediction, which `APR Mode Inhibited` already names; the TO/FROM band on an arc; the
  course message after a load where an arc is concerned.
- **Starts from:** the KLN 90B's `moveArcEntry` and its FPL 0 and NAV 4 pages of an arc, `GpsSolution.ts` (the
  prediction), `pages/left/Sta5Page`, `klncore/testing/gps/predictionStub.ts`, session 19a's flight tests and the
  approach world (`test/harness/approaches.ts`: KAUW `VOR/D 12` has two DME arcs).
- **Watch:** the trainer's demo approaches include DME arcs (KAUW), but it cannot arm; the arc's entry is the intercept
  computed at the load since session 18; the TO/FROM band follows `bearingToActive`, the autopilot's bearing
  `bearingForAP`, which differ only on an arc.
- **Tick cost:** measure OTH 3's RAIM prediction.
- **Done when:** a flight test flies an approach with a DME arc, and render tests hold `MOVE ?`, `No` / `Intcpt`, NAV 4
  with an approach and OTH 3.

### 20. SID and STAR

**Done 2026-12-11** on the branch `kln89-session-20`. The design is
[docs/superpowers/specs/2026-12-11-session-20-sid-star-design.md](superpowers/specs/2026-12-11-session-20-sid-star-design.md),
the plan [docs/superpowers/plans/2026-12-11-session-20-sid-star.md](superpowers/plans/2026-12-11-session-20-sid-star.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 6, Core 11, UI 2, UI 9, UI 10, UI 13 and
Part 3). The session has no cut and no move: the core's `SidStar` and `procedureAirportIndex`, moved in session 18, have
what the unit needs, and nothing in `klncore` or `kln90b` changed.

The KLN 89 then has the names of a SID and a STAR (`data/navdata/ApproachTexts.ts`: `procedureDisplayName`, the name
right-aligned in six cells with `-SID` or `-STAR`, and `sidStarSelectionHeader`); APT 7 and ACT 7
(`pages/Apt7Page.tsx`), the last placeholder slot, and with it the placeholder mechanism removed
(`pages/PlaceholderPage.tsx`, `placeholderPage`, the slot form of `pages/PageTrees.ts` and
`VolatileMemory.placeholderChoice`; the generic tests of the cursor and the page stacks run on the harness's
`PlaceholderTestPage`); the steps of a SID's and a STAR's selection over a base shared with the approach's
(`pages/ProcedureStepPage.tsx`, `pages/SidStarStepPage.ts`, `pages/SidStarSteps.tsx`); the questions after `ADD TO FPL
0?` and the load (`pages/SidStarQuestions.tsx`, `pages/ProcedureMakeRoomPage.tsx` with `loadOrAskRoom`,
`data/ProcedureLoad.ts`, whose helpers and bus event the approach's load now shares, the event renamed from
`approachLoaded` to `procedureLoaded`); FPL 0 with up to three procedure headers (`HEADER_APP`, `HEADER_SID` and
`HEADER_STAR` with `isHeader`, where session 18 had `HEADER`; the list's `onChangeProcedure`, where it had
`onChangeApproach`), the `.` rows, waypoints added to and deleted from a SID or STAR, and `MOVE?` on any procedure's arc
(`controls/FlightplanList.tsx`, `FlightplanRow.tsx`, `FlightplanView.ts`); the use page's `SID` and `STAR`
(`data/ApproachWaypointUses.ts`); the test world `test/harness/sidStars.ts` and the flight `test/flight/SidStar.test.ts`.
Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **The released KLN 90B is untouched:** the session changed nothing in `klncore` or `kln90b`, and their suites pass
      unchanged.
    - **#592** (filed in the session, labels `question`, `KLN 90B` and `KLN 89`): what the header does when the last
      remaining row of a SID or STAR is deleted. The unit takes the header with it, as the KLN 90B does, by the
      maintainer's choice; the KLN 89 trainer crashed at that ENT in both runs that reached it, and the AVsoftech KLN 90B
      trainer (unreliable) keeps the header over no rows. The maintainer has asked a pilot to check a real KLN 89.
    - **The KLN 89 differs from the KLN 90B** where the trainer showed it (high, one run): an approach in FPL 0 to a
      STAR's airport stands for the airport, so the STAR goes in front of the approach without the airport question and
      without adding the airport (the report's G1), where the KLN 90B's load asks and appends the airport after the
      approach. The airport question comes on an empty FPL 0 too, and the adjacent duplicate is the approach's rule.
    - **The flight recorder of the core's flight harness** (`klncore/testing/flight/Recorder.ts`) names its output
      after the test's full name, which Windows refuses past its limit of a file name: a failing flight with a long
      title throws ENOENT instead of writing its track (found in Task 8, whose titles were shortened). Already open
      as #588.
    - **The SID's runway fix RW05 is sequenced 0.91 NM past it** in the flight: the leg from KUGN to RW05 points back
      along the runway the aircraft stands on, inside the lead of the turn onto the next leg, so the core starts that
      turn at once. The world's geometry, not a bug; the flight asserts no distance there.
    - **Nothing was seen in the sim:** APT 7, the steps, the load and FPL 0's procedures rest on the trainer, the guide
      and the tests.
    - **The calls of the session to check** are in "Left for later" ("No source: the calls of session 20"). The ones a
      pilot meets first: the SID screen before the STAR screen on `APT+7`, the replace question before the airport
      question, a SID's airport added at the start of FPL 0, and the use page's `SID` and `STAR`.
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-11, design section 3): approach A,
  separate SID/STAR step pages over bases shared with the approach's and a load of their own beside the approach's;
  the message `Turn Anticipation is` / `disabled for XXXXX` of the trainer's program left out, since a program string
  that neither the guide nor the trainer raises is not built (the program carries old texts, one of a very old KLN 90B
  among them); and the last row of a procedure deleted takes its header with it, as on the KLN 90B, until a pilot's
  check of a real KLN 89 answers #592.
- **The rulings of the build** (the ledger of the session): the test world places TRUDO1's RW01L route so that it ends
  south of KMKE before MK, and KUGN's flown SID UGN7 toward the STAR's first fix, so that one flight flies SID, STAR and
  approach (R1); `addSidStar` with no legs changes nothing (R2), a case the lists cannot reach, because the core's
  `isProcedureRecognized` drops a procedure of heading legs only and `getRunwayChoices` such a runway (R3); ACT 7's
  `SID` or `STAR` is an element of its own updated each tick, since the ACT row is drawn once and the STAR screen of
  `ACT+7` would keep `SID` (R4); `VolatileMemory.placeholderChoice` went with the placeholder, nothing else using it
  (R5); `Fpl Is Full` shows at `ADD TO FPL 0?` before the airport question when no room can be made, since asking and
  then refusing helps no pilot, as the approach's load refuses at ADD (R6); and the plan's line that an en route entry
  at 35 waypoints with fewer than 20 en route asks nothing was wrong, an en route waypoint counting toward the 35 too,
  so both ask there and the type's difference is held at 20 en route (R7).
- **Other changes to the plan:** the room flow of a load moved out of the approach's steps into `loadOrAskRoom` and the
  room page's rows into the abstract `ProcedureMakeRoomPage`, which the approach's and the SID's and STAR's room pages
  share; `SidStarStepPage` got a file of its own, so that the questions extend it without an import cycle; APT 7's
  guard of a late conversion also checks the screen, because the review of Task 3 found a SID's preview pushed over
  the STAR screen of the same airport; a STAR steps back only over an approach to its own airport, a case the review of
  Task 4 found (an approach to another airport appended, #536, with an airport after it); and the review of Task 3
  found the shared base's `stillShown` held by no approach test, which a SID/STAR test holds now.
- **Existing tests changed:** on the KLN 89 `ApproachTexts.test.ts` (a short SID name right-aligned, `  ABC2-SID`);
  `Cursor.test.ts`, `PageStacks.test.ts` and `PageSelection.test.ts` (their placeholder the harness's
  `PlaceholderTestPage`, APT 7 a page; Cursor's test of the placeholder's choice keeps only its CLR steps, R5);
  `PageTrees.test.ts` (every slot a page); `ActPage.test.ts` and `Apt8Page.test.ts` (APT 7 and ACT 7 built in the
  walks); `VolatileMemory.test.ts` (the test of the placeholder's choice removed with it); `FlightplanView.test.ts`
  (`HEADER_APP` imported for `HEADER`); `ApproachVariation.test.ts` (two clicks to the view with GM, since its STAR legs
  now have a header); `ApproachWaypointUsePage.test.ts` (a fix the approach uses once, with an earlier STAR copy, now
  asks `MAHP` or `STAR`, the new behavior). On the core and the KLN 90B none.
- **"Left for later" under session 20:** the entry of the temporary waypoints moved to session 21 unchanged, since a
  SID or STAR adds no waypoint to the repository (the conversion's legs are facilities of the navdata) and the KLN 90B
  creates temporary waypoints in its EFB resolver; `Turn Anticipation is` / `disabled for XXXXX` is done by the
  maintainer's decision, not built (the audit table of block 17). New entries: the calls of the session, its open
  trainer questions and its untested paths.
- **The trainer check of the session** (2026-12-11, three runs, of which two ended in a trainer crash at the ENT that
  deletes a STAR's last row): in [the trainer record](../../docs/kln89-trainer-record.md) (the block of session 20),
  before the design, with its report `docs/kln89-trainer-data/2026-12-11/report-session-20-star.md`, which has every
  screen with its cells (sections 1 to 11 and the follow-ups F1 to F8 and G1 to G3). On TRUDO1 at KMKE, the data base's
  one STAR (it has no SID), it found APT 7 and ACT 7 with their cells and stops and `No SID/STAR`; the runway step and
  CLR back with the choice kept; the airport question, also on an empty FPL 0; the replace question, also for the same
  STAR with the same runway, which drops inserted waypoints; the adjacent duplicate deleted with `TRUDO Deleted` / `From
  FPL 0` and every other copy kept with `Redundant WPTs In FPL`; the STAR in front of the approach in either order and
  the approach standing for a missing airport (G1, G3); FPL 0's header with `CHANGE STAR?` and `DELETE STAR?`, the `.`
  and `:` entries and `Del XXXXX ?` on a STAR row; and bare idents in the status column, on NAV 1 and on the Direct To
  page (high on each case, medium on the duplicate rule). Not settled: the last row's deletion (#592), and anything
  about a SID.
- **The tick cost:** not measured (design section 12). The conversion and the runway choices run once per ENT in the
  input's handler, as the KLN 90B's; a tick does no more than with an approach.
- **Done when:** a SID and a STAR load (`test/render/SidStarLoad.test.ts`, `test/unit/data/ProcedureLoad.test.ts`), are
  edited and deleted (`test/render/pages/FplSidStar.test.ts`), APT 7, ACT 7 and the steps hold their cells
  (`test/render/pages/Apt7Page.test.ts`, `test/render/pages/SidStarSteps.test.ts`), and `test/flight/SidStar.test.ts`
  flies from KUGN's runway 05 the SID UGN7 with its fly-over fix, an en route waypoint, the STAR TRUDO1 with a waypoint
  inserted by the panel and a Direct To to one of its rows, and `NDB 01L` with ARM and ACTV to the missed approach
  point.
- **The calls of the session** are in "Left for later" ("No source: the calls of session 20").

**Goal:** departures and arrivals.

- **Guide:** 5-29 to 5-38, 3-51 (APT 7).
- **Builds:** APT 7; the selection of a SID with its runway and transition, and of a STAR; the procedure in FPL 0
  with its header and its editable waypoints; changing and deleting it; the offer to add the airport; the handling
  of waypoints that would appear twice.
- **Starts from:** `klncore/src/data/navdata/SidStar.ts`, `pages/right/Apt7Page`; the fly-over rule and its trailer are in the core since
  sessions 10 and 11 (`klncore/src/data/navdata/FlyOverWaypoints.ts`, `klncore/src/data/flightplan/FlyOverTrailer.ts`),
  and the KLN 89 asks its waypoint type page already.
- **Watch:** the trainer's database has no SID; the fly-over question stays limited to terminal fixes (the
  maintainer's ruling on #77).
- **Done when:** a SID and a STAR load, can be edited and deleted, and a flight test flies a plan with a SID, a
  STAR and an approach from end to end.

### 21. Flight plan mirror and EFB route

**Done 2026-12-12** on the branch `kln89-session-21`. The design is
[docs/superpowers/specs/2026-12-12-session-21-efb-mirror-design.md](superpowers/specs/2026-12-12-session-21-efb-mirror-design.md),
the plan [docs/superpowers/plans/2026-12-12-session-21-efb-mirror.md](superpowers/plans/2026-12-12-session-21-efb-mirror.md),
and [docs/architecture.md](architecture.md) describes what was built (Core 1, Core 11, Core 15, Core 19, UI 9, UI 10
and Part 3), [docs/aircraft-interface.md](aircraft-interface.md) what an aircraft sees. The KLN 90B's EFB test support
(`FakeRouteManager`, `efbRoute`) moved to `klncore/testing/efb.ts`, and its ident generator to
`klncore/src/data/navdata/UniqueIdentGenerator.ts`; six classes of the KLN 90B moved to `klncore/src/services/` with
their unit tests, five of them first cut so that the unit passes its difference, each cut and each move a commit of
its own:
`EfbRouteFit.ts` (the plan's sizes), `EfbRouteResolver.ts` (a callback for a full store in place of the status line's
message), `TemporaryWaypointDeleter.ts` (no cut), `KlnEfbSaver.ts` (one gate function in place of `Interconnect` and
`Hardware`), `KlnEfbLoader.ts` (`EfbLoaderOptions`: the gate, the sizes, the messages, the approach page, the page
shown and the callback of a full store) and `WTFlightplanSync.ts` (the planner's id, the `PlannerGates` and a
`PlannerContent`; the KLN 90B's selection stayed in `kln90b/src/services/KLN90BPlannerContent.ts`). The core has new
tests of each. The KLN 89 then has the route manager on its platform (`KLN89BPlatform.getRouteManager`), its planner
content (`data/PlannerContent.ts`: `legWindow`, `kln89PlannerContent`, `MAX_SENT`), the mirror `kln89`, the import
and the answer wired in `KLN89BCore` (`buildEfbRoute`) with `MainPage.showFplAfterImport`, the planner's syncs in
`SimVarSync`, the deleter of temporary waypoints, OTH 4 and `UsrPage.takeEmptyIdent` counting only the region
`USER_WAYPOINT`, and the harness's `routeManager` option. Against the plan and the roadmap's block:

- **For the maintainer at the close:**
    - **The released KLN 90B:** its planner `kln90b`, its layout, its content and its EFB route sync are unchanged by
      design (section 2), and its suites pass with no test changed but the harness's `platform.ts`, which re-exports
      the EFB test support from the core, and the two unit tests that moved with their files. One difference inside a
      batch (a ruling of Task 8): with a DME arc behind the active leg, plan 0's batch now adds only the legs after the
      arc, where it added every leg and removed a segment; the final plan, the number of batches and the UUIDs drawn are
      the same, only the leg and segment events within the batch differ. If an aircraft listens to those, the content
      function would have to replay the old calls. The writer also asks `writesGpsSimVars` on every path now (commit
      d83ef545), which the KLN 90B's `isSending` already included.
    - **The planner is written once a second without an active waypoint, #593** (found in Task 11, for both units):
      while no waypoint is active and FPL 0 has fewer than two legs or two of the same waypoint, `ActiveWaypoint`'s
      `activateFpl0` returns `flag()` at every calculation, which publishes `activeWaypointChanged` and saves the last
      active waypoint, and each unit's planner is written again each time. With two or more distinct legs it activates
      one, so the repetition is limited to those cases. It touches the core the KLN 90B runs, so it was filed at the
      final review as #593 (both units), and a core test pins it with `it.fails`
      (`klncore/test/unit/data/navdata/NavEngine.test.ts`).
    - **The planner keeps a moved user waypoint at its old position, #594** (found by the final review, for both
      units): the writer hears only `flightplanChanged` of FPL 0, `activeWaypointChanged` and the power event, and a
      move on USR 1 or USR 2 publishes none of them. FPL 0's leg follows the move (it holds the repository's own
      object), the planner's copy does not until the next of those events. Filed as #594 and pinned with `it.fails` in
      `test/render/FlightplanMirror.test.ts`.
    - **A route sent while the unit is off loses its SID, STAR and approach at the first power-on of a session,** by
      the KLN 90B's decision (its EFB design, `kln90b/docs/superpowers/specs/2026-10-24-efb-route-import-design.md`,
      sections 2 and 9): a fresh sim session counts as a long interruption, which deletes the procedures (5-7). The
      KLN 89 follows it (the wiki's FAQ advises loading a route with the unit on, design section 9), and
      `test/render/EfbRoute.test.ts` holds it (the final review's ruling). A change needs the maintainer's word.
    - **An aircraft built for the KLN 90B reads the planner `kln90b`,** which the KLN 89 never creates: its moving map
      sees the KLN 89's route once it reads `kln89` (the design's intent, section 1: reader code that differs only in
      the id). The EFB route needs no change in the aircraft.
    - **The temporary waypoints are a departure from the real unit** by the maintainer's decision (section 3), as on
      the KLN 90B: a lat/lon leg of a route becomes a waypoint of region `XY`, shown on the USR pages, hidden from
      OTH 4 and deleted at a power event once unused.
    - **Nothing was seen in the sim:** the planner, the import and the answer rest on the KLN 90B's behavior and the
      tests. The drafts of the wiki's lines for the KLN 89 (the FAQ's route loading, "Accessing the Flight Plan" with the
      id `kln89` and the window) were handed to the maintainer at the close; nothing of the wiki was changed.
    - **The calls of the session to check** are in "Left for later" ("No source: the calls of session 21").
- **The maintainer's decisions of the session** (the brainstorming of 2026-12-12, design section 3): the mirror in the
  KLN 90B's layout with the KLN 89's content, the window of A-13 in plan 0 and the Direct To in plan 1 (option A of
  three); temporary waypoints for the lat/lon and point-bearing-distance legs, as on the KLN 90B (option A of three); a
  temporary waypoint changed as a user waypoint on the USR pages (option A of two); the shared code moved to the core
  with each unit's difference passed in (approach A); and the assumptions of the brainstorming confirmed: the KLN 90B's
  fit at the KLN 89's sizes, the KLN 90B's gates, plan 0 kept around the target's leg during a Direct To, FPL 0 shown
  after an import with nothing done to the pages during the start-up, and the KLN 89's texts. The KLN 90B's mirror keeps
  sending the whole of FPL 0, without the 32 of its install manual (the maintainer, 2026-12-12).
- **The rulings of the build** (the ledger of the session): the comment edits that two move steps of the plan carried
  went into the core-test commit after each move, so that a move changes only import lines (pre-flight); the test of a
  temporary waypoint moved on USR 1 asserts parity with a stored user waypoint, and the build found that FPL 0 follows
  both, since its leg holds the repository's own object, which the move changes in place (pre-flight, Task 12); the
  writer's extra commit that asks `writesGpsSimVars` on every path stays, since `PlannerGates` promises that the
  option off leaves the planner alone (Task 8); plan 0's batch with an arc behind the active leg (above, Task 8); and
  `PlannerModeWatch`, the calculation tickable the plan had for a change between Leg and OBS mode, was removed: the
  engine sets the mode before it changes the active waypoint, so `activeWaypointChanged` already writes the planner at
  the press, its removal left every test green, and the OBS test now reads the planner right after each press with no
  calculation in between (Task 11; the design's section 5.2 has an as-built note).
- **Other changes to the plan:** the preload of the waypoint pages' last waypoints (`data/LastWaypoints.ts`) starts one
  microtask after its call, after the power event, as the KLN 90B's `VolatileMemory.afterPowerEvent`: wiring the
  deleter made the USR pages come back on a temporary waypoint the power-on deleted (the Direct To's target after more
  than 5 minutes off), found and fixed in Task 12 with its test; `showFplAfterImport` puts FPL 0 beneath the message
  page rather than leaving the page alone (Task 10); the boot passes its own array of the plans to the import, whose
  option is mutable where `memory.flightplans` is read-only (Task 10); and the reviews added the test that the import
  loads with `Output.WriteGPSSimVars` off (Task 10, commit c86ce3c3), the core test of the import over the units'
  `KLNFacilityLoader` instead of a patched repository (Task 7), the type check of the resolver's core test (Task 4),
  the core test of an emptied plan 0 (Task 8) and six boundary tests of the window and of plan 1 (Task 9).
- **Existing tests changed:** on the KLN 89 none; `Storage.test.ts` got a case (a temporary waypoint writes no user
  waypoint slot). On the KLN 90B none but the harness's `platform.ts` (above). On the core the moved
  `UniqueIdentGenerator.test.ts` (its imports) and `EfbRouteFit.test.ts` (its imports, the sizes passed, and cases at
  the KLN 89's sizes).
- **"Left for later" under session 21:** both entries are done: the filter of the user waypoints by the region
  `USER_WAYPOINT` (`Oth4Page.entries`, `UsrPage.takeEmptyIdent`; every other reader of the repository's `USR`
  facilities was checked and filters already or only follows a waypoint it holds), and the V2 string in a user
  waypoint's `icao` field, closed by design section 5.2: the planner takes `fixIcaoStruct` only, and the answer and
  the resolver read `icaoStruct`. New entries: the calls of the session.
- **No trainer check:** the guide and the trainer have no EFB and no sim planner; the source of the content is the
  install manual (A-11 to A-13) and the KLN 90B's contract.
- **The tick cost:** none measured (design section 13). The import and the answer run on the route manager's events and
  the mirror on the plan's and the active waypoint's events, none in a tick; the one repeated write is the one without
  an active waypoint (above).
- **Done when:** a route sent from the EFB and FPL 0 read back by it give the same route
  (`test/render/EfbRoute.test.ts`, `a route sent and read back is the same route`, a temporary waypoint among its legs
  and no second one made), with the import's and the answer's cases in the same file, the planner in
  `test/render/FlightplanMirror.test.ts` and `test/unit/data/PlannerContent.test.ts`, the temporary waypoints in
  `test/render/TemporaryWaypoints.test.ts`, and the moved classes in the core's `test/unit/services/`.

**Goal:** the sim sees FPL 0, and the EFB's route reaches the unit.

- **Guide:** none; the KLN 90B's contract and wiki are the model.
- **Builds:** the mirror of FPL 0 in a flight planner of the SDK with an id of the KLN 89's own; the import of the
  EFB's route into FPL 0 with its procedures where the unit can take them; the answer to the EFB's route request.
- **Starts from:** `WTFlightplanSync.ts`, `KlnEfbLoader.ts`, `KlnEfbSaver.ts`, `EfbRouteFit.ts`,
  `EfbRouteResolver.ts`, the wiki's page on accessing the flight plan.
- **Watch:** a route longer than the KLN 89's plan needs the fitting rule decided; both are tied to the data output
  as on the KLN 90B.
- **Done when:** tests cover a route sent from the EFB and FPL 0 read back by it.

### 22. The unit's own identity and release preparation

**Done on 2026-12-12, without the identity change** (design:
`docs/superpowers/specs/2026-12-12-session-22-release-preparation-design.md` of the repository root). An aircraft
developer was found, but the aircraft will take time, so **the first version of the KLN 89 keeps the KLN 90B's
identity** (the maintainer, 2026-12-12), and the identity change is GitHub issue #595. The block below is kept as it
was planned. What the session did instead and beside it:

- **#578 in both units:** the `panel.xml` keys `LVarPrefix` (the prefix of every LVar, default `KLN90B_` in both
  units) and `FlightPlannerId` (default `kln90b` and `kln89`), so that an aircraft that takes either unit as an
  attachment reads both by one set of names. Each unit's `LVars.ts` builds its names from the prefix (`lvarNames`),
  the plane settings carry them (`lvars`, `flightPlannerId`), and `Hardware` gets them from the boot after the
  parse. Tests hold the default names by their literals and that a unit with another prefix writes and reads nothing
  under the default one.
- **Release preparation:** the sample `kln89/cfg/panel.xml`, which a test holds, and a README for human visitors with
  the `panel.cfg` entry. **No documentation for aircraft developers or pilots was written:** it is worked on in the
  home page project (the maintainer). The public contract is not written into CLAUDE.md yet: the names are still
  borrowed, and #595 says that they become contract with the unit's own identity.
- **The documents:** the three project `CLAUDE.md` files and the root one were cut down to their rules, and what an
  agent reads on demand moved to reference files: `kln89/docs/features.md`, `decisions.md`,
  `architecture-brief.md`, `testing.md` and `borrowed-identity.md`, `kln90b/docs/architecture-brief.md` and
  `klncore/docs/contents.md`. Where this roadmap says "CLAUDE.md" for what the unit does, its target or its wiring,
  those files are meant now.
- **What comes next** (the maintainer, 2026-12-12): open GitHub issues of earlier sessions, then session 23, which
  ends the initial implementation. From then on the KLN 89 is worked on through GitHub issues.

**Goal:** the KLN 89B can be released: under its own names, or as a first test version under the KLN 90B's.

**This block has two parts that can be done apart, and its place in the order is not fixed.** The maintainer will
approach aircraft developers in the later stages of this roadmap, once the unit has something to show. How quickly
they answer decides whether the identity changes before this session, in it, or only after a first test version
that still has the KLN 90B's identity. Ask the maintainer where this stands before planning the block.

- **The identity change:** the unit's own package paths, file names, custom element and H events in place of every
  borrowed one (CLAUDE.md, "Temporary"), the LVars among them, and the panel the display is laid out for. The
  `panel.xml` instrument name `KLN89`, the storage prefix `KLN89.` and the internal events are the unit's own already
  since session 9 (the maintainer, 2026-12-07); the identity is `KLN89`, without the B. The LVars were the unit's own
  for a day and are borrowed again (the maintainer, 2026-12-08). It can come at any time after session 9, because every borrowed name sits behind a constant. Only with its
  own identity can the unit be installed beside the KLN 90B, so only then can an aircraft swap between the two.
- **Release preparation:** a sample `panel.xml` and `panel.cfg`; the documentation for aircraft developers and for
  pilots; the public contract written into CLAUDE.md, which from the release on may not break.
- **Done when:** the unit has the identity the maintainer decided for the first release, tests hold every name an
  aircraft refers to, and the drafts of the documentation are ready for the maintainer.

### 23. Final review

**Goal:** proof that the unit is complete, works as a whole as designed, and that nothing was forgotten. The
failure system is outside this review. The session finds and records; what it finds is fixed in follow-up sessions
before the release.

It checks:

- **Against the guide,** page by page through chapters 3 to 5: every page of every type, every prompt, every step
  list, the How-To index and both message appendices; from chapters 1 and 2 the configuration module, each
  interface and the database contents. Each item is built, deliberately absent with its reason written down, or a
  finding. The messages that wait for the failure system are listed, not findings.
- **Against the KLN 90B:** every H event, LVar, configuration key, SimVar and saved item of the KLN 90B has a
  counterpart, or a reason why the KLN 89 has none. The features of the first release that are not in the guide
  work.
- **Against this roadmap:** every block is done, every decision a block left to its session is written down, and
  every entry still in "Left for later" is read: done after all, or to become an issue.
- **As a whole:** flight tests that cross the sessions' seams in one run: power-on, a plan from
  the EFB, departure with a SID, en route with a Direct To and a return to the plan, OBS, VNAV, arrival, approach,
  missed approach, power-off and power-on with the data kept. The guide's sample trip (3-71 to 3-73) is flown as
  written.
- **The swap:** tests hold that the KLN 89 and the KLN 90B, used one after the other in the same aircraft model,
  each keep their data.
- **The tests themselves:** mutation checks on a sample from every session, the open `it.fails` pins and the open
  issues of the KLN 89.
- **Tick cost** of the whole unit in its worst tick.
- **What should be gone:** every placeholder page (none left since session 20 built APT 7, the last), every "temporary"
  in code and documents, and every borrowed name, unless the maintainer decided on a first test version with the KLN
  90B's identity.
- **What must outlive the roadmap:** every rule and decision of this document that is still needed is in CLAUDE.md
  or in a document of `docs/`.
- **The identity:** the first version keeps the KLN 90B's (session 22); the borrowed names are not findings, and
  #595 is their issue.
- **The documents:** CLAUDE.md, `docs/architecture.md`, the README and the font document say what the code does.

**Done when:** the review is written as a dated record in `docs/`, every finding and every entry still in "Left
for later" is a GitHub issue, and the maintainer has decided which of them block the release. **Then the roadmap is
retired:** it is moved to `docs/superpowers/plans/` under its date and not updated again, and CLAUDE.md loses its
rules for the open roadmap, so that KLN 89 bugs go to GitHub issues as the KLN 90B's do.

## After the first release

- **The failure system:** the failure settings and pages, the MTBF trigger, the receiver failures, jamming and
  spoofing. The hooks reach the core with the code that has them, from session 1 on.

## Left for later

Two lists. A session removes an entry when it has done it. What is still here at the final review becomes a GitHub
issue.

### Unfinished work

What a session could not finish, under the session that will take it.

**No session (it was session 22's, which did not take it; the final review makes it an issue):**

- A bulk `KLNFacilityRepository.addAll` for both units' restores: one insert into the k-d tree (`insertAll`) and one
  sync event for all the waypoints, instead of one of each per waypoint. The KLN 89's restore reads its slots in
  bit-reversed order to keep the tree from rebuilding, which a bulk insert makes unnecessary.

**After the first release, with the failure system:**

- The health codes `Wk`, `Bd` and `Fd` of OTH 2 and the state `FAILR` of OTH 1. Nothing can make a satellite
  unhealthy or the receiver fail until then, so the pages produce `Gd`, `Ds` and no `FAILR` (the comments say so).
- Whether a spoofer's fake satellite counts as tracked since the power-on on OTH 2: `trackedSincePowerOn` is false
  for fake rows, because a fake PRN is also a real PRN.
- Whether the GPS altitude follows a spoofer's false reference: it does not move with it now.
- The message of a lost memory, `User Data Lost`, with the loss of the memory by a failed battery, and the receiver's
  messages (design of session 8b, section 2). The message handler and the page are there since session 8b.
  `User Data Base Lost` for stored user data that does not parse is error handling with the real unit's message, not
  the failure system, and came with sessions 10 and 11 (design, section 6.2).
- `Altitude Fail` raised by a failed encoder: it is listed now only for a unit approved for IFR without an altitude
  input, a constant of the configuration (design of session 14, section 13).
- The messages of appendix B that only a failure raises (the audit of session 17, block 17; CLAUDE.md, "The target"):
  the lamp drivers and outputs (`APR Annunciator Fail`, the guide's `APR ACTV Annunciator Fail`,
  `APR ARM Annunciator Fail`, `MSG Annunciator Fail`, `WPT Annunciator Fail`, the `Check ... Annunciator` messages,
  `NAV Super Flag Failure`), `Check Real Time Clock`, `GEN RS-232 Data In Error`, `No GEN RS-232 In Data`,
  `No GPS Receiver Data`, `RCVR HW Error`, `RAIM Position Error`, `Internal Battery Low` and the program's
  `Using Emergency Battery`, beside `User Data Lost` and the failed encoder's `Altitude Fail` above.

**No source: a searching receiver on OTH 2.** Whether a searching KLN 89 lists the satellites it searches on OTH 2 is
not known from any source (see "Against the plan" of block 3). The list of a unit with a fix looked right to the
maintainer in the sim (2026-12-05); a searching one cannot be seen there, because the unit gets its fix quickly, and
the tests hold what it shows.

**No session: a test.** No test of the core pins the `syncLastKnownPosition` call of `GPS.initializePosition`; the
KLN 90B's `ReceiverInit.test.ts` holds it.


**Known limit: a VOR behind the localizers.** The VOR page ident loads its candidates one by one, up to the 100
answers (`WaypointSelector.tsx`), so after a click to `I` on VOR 1 a real VOR behind the first 100 answers that
start with `I` (the localizers) appears only when more cells are typed, as on the KLN 90B.

**No source: the calls of session 4** (design, section 11). They stay as built until a source says otherwise: `Dup
Ident` at an entry and not at a scan step, the nearer waypoint first and the other by the scan in the list's order;
the Duplicate page's scrolling with more than three waypoints and its count staying on the first visible row; the
bearing line without a fix (`>---°To ----nm`); an approved waypoint does not become its type's current one except by
the outer knob and CRSR; what a waypoint page shows before its scan list answered; `NoSuch Wpt` staying until the
next input; no keyboard mode on the start-up pages; the look-ups without a fix from the last known position; any
digit toggling OTH 2's deselection. **The Duplicate page as a full-screen page during the start-up** looks odd and
has no source either: GitHub issue #561 tracks it, for a pilot with a real unit to look at.

**No source: the calls of session 5** (design, section 11). They stay as built until a source says otherwise:
HELIPORT before MILITARY before PRIVATE; a half-hour zone cut to the whole hour; `GPS` for GPS and RNAV approaches,
LOC, LDA and SDF as non-precision, visual and unknown approach types as none; a TMA or CTA by its name before its
class; a zone never answered leaving row 1 of APT 3 blank; `*No Runway Data` in row 1; the sim's order of the
frequencies, an HF frequency from cell 14 and an unknown frequency type blank; `-----m` in meters; `No Matching` on
APT 4 to 6 also before the list answered; the space bar typing a blank; the approval walking the six pages, not the
sub-pages; the cursor staying on a remark line after `Full`; a late answer dropping an open remark line; ENT on an
untouched blank line of an airport without a remark storing a blank remark; the rule of a runway numbered by true
heading.

**No source: the calls of session 6** (design, section 11, and the build). They stay as built until a source says
otherwise: the L/L template entered longitude first creates at the ENT that completes both; on the creation page
pushed from SET 1 or INT 2 a typed ident a user waypoint already has goes to its approval, the pulled knob with the
cursor off does nothing, and CRSR back on starts on ident cell 0; the outer knob's cancel of the field's entry on the
pushed creation page cannot be observed and is kept for parity with the approval; after a `Rad` or `Dis` edit USR 2
keeps the reference shown, and the nearest VOR comes back with a new page; a `Dis` entry with an undefined radial is
taken without a move; the bearing line at the waypoint's own position shows 0 on every waypoint page; on OTH 4 and
OTH 5 a row under the cursor has the prompt look, ENT and the inner knob on a row without the question do nothing,
the outer knob clockwise drops the question and moves down, and a list that shrinks below its scroll shows its last
entries.

**No source: the calls of session 7a** (design, section 11, and the build). They stay as built until a source says
otherwise: the first search of each list at the first calculation tick after every power-on, by a request; a waypoint
that left its nearest list does not regain its rank when it comes back; one step per click inside the nearest list,
without the speed-up; the cursor on the first ident cell when its field of the nearest layout disappears; the lists
searched around the last known position without a fix; NRST over a pushed page, and NRST doing nothing during the
start-up; SET 6's defaults, 1000 ft and `ANY`; the shown length rounded to 100 of the unit and used as the filter; `*No
Runway Data` as the runway row of a nearest airport without runways; a placeholder for `SUA?`, `FSS?` and `CTR?`, whose
CLR returned to the page before the menu (deleted by session 7b); no follow of the continuous nearest when the parked
airport left a list that is not empty (the cursor stays on the ident); an approval reached while the menu is pushed over
its creation page lands above the menu; ENT on a waypoint choice of the menu closes every pushed page, an approval or a
Duplicate list in progress included; no key does anything on the menu in keyboard mode; a click while the step out of
the nearest list loads chains from the scan list's first entry, and a counter-clockwise click then goes back to the last
rank.

**No source: the calls of session 7b** (design, section 12, and the build). They stay as built until a source says
otherwise: the ceiling limit of FL195 that leaves out the en-route blocks, with a ceiling stored above ground or of an
unknown type kept; a floor stored MSL at 0 ft or below as the surface; the sectors of a TMA or CTA joined into one area
by the word and the words before it; an air refueling track filed as a Warning Area listed as `WARN`; the name on SUA 1
without a trailing word that repeats its type, and a TMA or CTA by its stem; the format `1000ft-17999ft` of two limits,
and blank limits from the surface to unlimited; the arrow of the relative bearing blank below 2 kt; a bearing under 100
blank-padded (` 12°`), as the waypoint pages' bearing line, where figure 3-93 shows `012°` (kept by the maintainer,
2026-12-06: the trainer pads every bearing line of the unit with blanks where the guide's figures show zeros); the
bearing line dashed without a fix; the area kept on SUA 1 after it left the list, without a rank; the pulled inner knob
stopping at rank 1 and at the last rank, and going to rank 1 from an area without one; the SUA pages taking the keys of
the FSS and CTR pages; SUA 2 blank and without the jump (#210); `FSS 1` with a single contact; `No Nrst` on `FSS?`
without a contact; the FSS page left blank while its contacts are gone; the CTR page shown blank outside every Center
and before its first answer; the name of the first Center at a boundary between two; three frequencies at most on FSS
and CTR; the adaptive radius of the SUA search, its
jump of 10 NM that resets it, and a rejected search waiting for the period.

**No source: the calls of session 8a** (design, section 10, and the build). They stay as built until a source says
otherwise: `Fly` with two decimals below 10 and one from 10, whole numbers from 100 as the status column, the thresholds
taken on the rounded value and in the unit shown; the groundspeed without a fix `  --kt`, two dashes under the tens
and the ones; the status column's threshold of 100 in kilometers when SET 8 shows km, whole numbers from a value that
rounds to 100.0, the shown distance rounded and not truncated, and the whole numbers of the distance, the groundspeed
and `Fly` clamped at 9999; the groundspeed in row 1 does not flash during the alert; the arrow of the waypoint pages
flashes during the alert, as NAV 1's does; NAV 1 without a fix as with nothing active (`FLAG`, dashes) but with the
ident kept in line 1, the status column's distance and groundspeed dashed and the alert off; ENT on a blank Direct To
field with nothing active pops the page and changes nothing; the default ident from a USR and an INT page as from
VOR 1; the cyclic choices of NAV 1 reset to the first at a power-on; CLR with the cursor off steps line 2 of NAV 1
only; turn anticipation on by default until SET 4 shows it; the left peg
of the deviation bar at -37 dot columns, the bar at 36 and 37 columns between the full scale and the peg, the half
scale rounded away from zero, and the triangle's dark outline horizontal only; the cursor's dark phase over the bar,
for which no reading exists; no page bar while the Direct To page shows (CRSR there is now known: it turns the cursor
off, the trainer record, 2026-12-07); the default
ident only from a waypoint page of the tree, so that the approval and the creation pages fall back to the active
waypoint; the approval of the active waypoint draws the arrow and shows the groundspeed in status row 1, as its page
of the tree does (`WaypointConfirmPage.showsActiveWaypoint`); D-> over an approval page pushes a second Direct To
page; after OTH 4 deletes the active user waypoint the Direct To keeps flying its position (8b's refusal ends this);
`Fr` on NAV 1 by the waypoint's own variation, as the bearing line measures it; the ETE `--:--` from 100 hours; the
bearings of NAV 1 blank-padded below 100 (` 85`), as the waypoint pages'; the look of `FLAG` read from the
screenshots of the trainer check (the trainer record, session 8a).

**No source: the calls of session 8b** (design, sections 7 to 10, and the build). They stay as built until a source
says otherwise: the Direct To kept over a power-off shorter than 5 minutes, the KLN 90B's rule, which the trainer cannot
show because it does not model the time off; the page bar of the page beneath kept while the message page lists a
message, and none with `No Message` or over a page without a bar; NRST on the message page closes it and shows the
NRST menu over the page beneath, ENT does nothing, the pulled inner knob closes it and acts on the page beneath as the
pushed one does, and CRSR over an approval ends the approval; MSG with the cursor on turns it off first, as NRST does;
MSG drops the NRST menu as it drops the Direct To page, and an approval, a creation or a Duplicate Waypoint page stays
beneath the message page and comes back after it; a page of the message page counts as read in the display tick that
first shows it, and the `M` goes off in the tick that leaves the page; a message of more than four lines stands alone
on its page, cut to four rows; the course message compares the raw desired tracks, not the whole degrees shown, the
power-on disarms it and keeps the last track of a Direct To that survived, so that a Direct To waiting for its fix at
a short power-off posts nothing and a recentering right after it posts nothing; the message of a full remark store is
not listed again while an unread one is; a hung boot fails the self test of the power-on it held up, or of the next one
when the unit was off, the message of the failure is listed at that power-on, a later power-on passes, and with the
engine running the failed start shows the Self Test page and the start-up pages follow it; the forced Power-On page
flashes its row 1 while it waits; NAV 2's format goes back to the Ref format at a power-on, CLR with the cursor off does
nothing, an entered Ref keeps its ident without a fix, and the nearest VOR is looked up every 40 display ticks; the
Save page is not pushed without a fix, its ident starts blank with all 99 `USR##` taken, the first counter-clockwise
click gives `9`, the knobs do nothing on the overwrite question, CRSR drops the question and CRSR again puts the cursor
on the ident, CLR restores the default from any other ident, also one kept from the question, CRSR during an entry
drops it with the default back, and an overwrite of the active waypoint behaves as USR 1's move of it; NAV 3's time
follows the clock without a fix, the ETA's minute is truncated and the ETA dashed where NAV 1's ETE is (from 100
hours), and the flight time is dashed from 100 hours and counts whole calculation ticks.

**No source: the calls of sessions 10 and 11** (design, section 15, the plan and the build). They stay as built until a
source says otherwise: a view of FPL 0 the cursor scrolled stays until the active leg or the Direct To changes; dashes
beside the active waypoint and after it while the navigation is flagged, and in every row with no leg active (the
KLN 90B's rule), and `----` for a dashed Dtk; moved waypoints are not detected at the boot (the stored format has no
position); the scroll and the cursor of a plan page start afresh when the page is shown again; the message order of a
boot, the last active waypoint's `WPT xxxxx Deleted` first, then the plans' plan by plan; counter-clockwise from the
label above the empty row of a Direct To to waypoint 1 the cursor stays, and the empty row does not come back by the
knob; the label is a stop on an empty plan too, after the blank row 1; a plan that shrinks under the cursor moves it to
the last stop left; after a delete of waypoint 1 during a Direct To to it, the empty row above waypoint 1 stays until
the cursor goes off; no page bar on the make-room question and on the waypoint type page; after ENT ENT the view
scrolls one row when the next row is the bottom one and the list goes on, and an append scrolls to the new blank end;
a letter in keyboard mode on a row or the blank end opens an entry with it, and on the delete question drops it and
opens an entry in front; D-> during an open entry drops it, the cursor on the waypoint the entry stood in front of (or
the blank end), whose waypoint is the default; CLR asks `Delete FPL?` on an empty plan too (as the KLN 90B); the
question dropped leaves the cursor off; D-> during the question leaves the page's cursor on; a letter does nothing on
the header's prompts; CLR and CRSR on the waypoint type page drop the entry (NRST and MSG too), D-> alone does not, a
plan edited while it shows drops the entry, and a two-digit number stands right-aligned in cells 7 and 8; ACT with
nothing active shows `No Active` / `Waypoint`, a scan shows ACT 1 of the waypoint scanned to, an ACT page shown with
nothing active switches to the active waypoint once there is one, and VOR 2 and NDB 2 show the frequency in the ACT
row; the default of the Direct To page from the active waypoint keeps its plan index (#493), a typed ident flies the
first copy in FPL 0, and a stale index flies the waypoint by facility; only the arrow flashes on FPL 0 during the
alert, the leg symbols stay lit; SET 4's select underlines eight cells in both states; NAV 1's from cells stay blank
on a plan leg without a from waypoint; the course message at a turn is posted in the calculation that marks the leg
change, with the new leg's DTK.

**No source: open trainer questions of sessions 10 and 11.** Worth a look when the trainer is at hand: whether the
leg-to glyph of a plan leg flashes on FPL 0 during the waypoint alert (left open by the maintainer, 2026-12-08; 4-10
speaks of "the arrow"; the unit flashes
only a Direct To's arrow, `FlightplanList.tsx`); whether a full FPL 0 refuses or asks to make room during a Direct To
to a later plan waypoint (the check of 2026-12-07 tried a Direct To to waypoint 1 and one off the plan only); and the
underline of the delete question on a numbered plan, which the check once saw over cells 7 to 21 (`Del A     ?  122`)
where every other reading and the unit have cells 7 to 17.

**No source: the calls of session 12** (design, section 12, the ledger of the build and the build). They stay as
built until a source says otherwise: no map without a fix; AUTO with nothing
active keeping its range, and 10 NM as its first range after a power-on; with nothing active the plan's waypoints with
their squares and labels and no legs; AUTO's vertical limits (0.9 R to choose, 1 R to keep) and its kept range (2.6 R
horizontally, from one reading); AUTO computed again when the menu changes the orientation; the map computed once per
calculation tick, counted in display ticks and so up to a second behind the engine, and at once after an input,
without the trainer's picture a step behind its range text; an area's outline by a mask of its sectors, without the
borders between them and along the map's edges; the SUA outline solid; the nearest layers drawn before the plan; a
waypoint of FPL 0 or the Direct To's target left out of the VOR and airport layers, drawn once as its square; a
label's flip on a line, from one reading; the flip judged on the label's box grown by one pixel; a label's box judged
only inside the map, so that a label whose corner is taken may flip off the map and vanish; a label's place counted
on lit pixels from the symbol's lit box, also for the KLN 90B's symbols; a label without a symbol (a runway end) at the
same distances from a box of one pixel; a character the map table lacks blank and as wide as most of its glyphs; the
middle of APT 3's map as the reference of its labels (KLN 90B); TK up with a fix and a track also with nothing active;
the cross-track of row 3 clamped at 99.9, in the unit of SET 8, `--.-` without a value and its arrow cell blank; the
groundspeed of row 3 ` --kt` without a fix and clamped at 999; the DTK of row 3 dashed with nothing active, and a
stored choice outside the four showing the groundspeed; the range off the cursor darkening only the cells of its text; a range off the list (a setting of another
version) stepping from the nearest range below it and labeled in km by conversion; the declutter ended by a NAV 4
built anew, and kept over a page pushed over NAV 4 and closed again; a NAV 4 built anew with its menu closed; keyboard
mode on NAV 4 only by `EVT_KEYBOARD`, a click on the cells of `*CRSR*` doing nothing while row 3 is a field; the scan
field steady, its shorter idents left-aligned, blank with nothing active and then no Direct To default, taking the
active waypoint once there is one, and stepping into FPL 0 from either end when blank; the scan counterclockwise the
same steps backwards, and wrapping without an off-plan target; a scanned waypoint that FPL 0 no longer holds at its
index falling back to the active waypoint at once, also for D->; the scan field kept while the cursor is turned on and
the menu opened with the knob pulled; a pull or a push under a full-screen page taken up in NAV 4's next display tick,
and the page told nothing under one; a pulled knob that closes the Direct To page with its cursor off stepping from the
active waypoint; NAV 4 told it shows again only after a pop of the page on top, not after the message
page closes.

**No source: open trainer questions of session 12.** Worth a look when the trainer is at hand: the label of `KENW` at
+8, -11 dots from the aircraft went down-left with down-right seemingly free (the trainer record, 2026-12-08; report
section 4, dump L5), the one reading of the check that the corner rule does not explain.

**No source: the calls of session 13** (design, sections 7 to 11, the ledger of the build and the build). They stay as
built until a source says otherwise: an entry open when OBS moves the cursor closed with its old value, as D-> closes
it (the trainer misdraws there); the cursor kept at OBS on the approval, the make-room question and the waypoint type
question, which take no mode stop, nor does the Duplicate Waypoint page (the trainer misdrew it); the numbered plans'
cursor off at OBS to Leg, as FPL 0's; OBS doing nothing during the start-up pages; CLR and ENT on the mode field of a
page whose own CLR acts first (the NRST menu returns) doing what the page does; with the cursor on `Leg` on the SUA,
FSS and CTR pages the pushed inner knob does nothing, where with the cursor off it walks their screens; ACT with
nothing active taking `Leg` as its one stop, and the cursor off when a waypoint turns active under it; ENT on `Leg` on
the Save page doing nothing; SUA's CRSR on `Leg` as FSS's and CTR's; VOR 1's typed ident kept at OBS; leaving the
hidden OBS mode changing no cursor; the creation page of a user waypoint taking the course at OBS; the cursor going to
the course whenever the hidden OBS mode gets an active waypoint, a Direct To included, and only in the next display
tick; when every own field vanishes under the cursor it goes off even where `Leg` is a stop; `D>CRS` drawn as the
Direct To symbol and the arrow before `CRS`, its course converted by the new waypoint's variation; NAV 1's flashing DTK
over its value and degree sign, NAV 4's over its three digits, and not while the cursor is on row 3; the pulled inner
knob stepping the CDI scale as the pushed one; NAV 4's row 3 on the DTK turning to the groundspeed for good, the
setting with it, and only when NAV 4 sees OBS mode; NAV 4's waypoints and layers in OBS mode as in Leg mode; the OBS
line capped at 3000 NM each way; ETE and ETA with a groundspeed on FPL 0's active row only in OBS mode; FPL 0's DTK
column taking a manual variation on every row at once, where the trainer's later rows followed at the next edit; the
outer knob counter-clockwise in the `Mag Var` entry back to the part before, and CLR during the entry dropping it; the
first counter-clockwise click of the entry giving 9; `00°W` taken as ` 0°E`; in Auto outside N 74 / S 60 the OBS course
true, also to a VOR (#190), while a reference keeps the core's rule; `Adj Nav Crs to` steady for up to a second after
it is read, until the next calculation drops it.

**No source: open trainer questions of session 13.** Worth a look when the trainer is at hand: whether FPL 0's later
`Dtk` rows follow a change of the variation only at the next edit of the plan, as the follow-up of 2026-12-08 saw, and
whether that is the unit or the trainer; the ones digit's wrap and the outer knob counter-clockwise in the `Mag Var`
entry; the threshold of `OBS Waypoint > 200nm`; the CDI scale after a clean power-on and with nothing active; FPL 0's
ETE and ETA in OBS mode with a groundspeed; ACTIVATE in the hidden OBS mode (for the maintainer, block 13).

**No source: the calls of session 14** (design, sections 7 to 15, the ledger of the build and the build). They stay as
built until a source says otherwise: ALT dropping the SUA, FSS and CTR pages as it drops the Direct To page and the
menu, and acting on the page it uncovered, so that the ALT pages never stack; an entry open beneath closed with its
old value at ALT; the pulled inner knob with the cursor off on an ALT page acting on the page beneath; the keys after
MSG over an ALT page, the cursor on (a knob moves the cursor or steps the field, CRSR turns it off); ALT in OBS mode
opening on the page's opening field, not the course; the barometer read-only with an air data computer, `Leg` then
ALT 1's one stop; the tops of 99900 ft (30440 m) for the altitudes, 999 for the groundspeed and 3010 m a minute for a
metric vertical speed, and the offset in km up to the smaller of 99 and the cap's whole km; an altitude off the
100 ft grid stepping to the next hundred in the click's direction, and SET 9's `Warn` likewise; no path at a
groundspeed of 0 (`+0000`, the knob doing nothing), and an armed or active path keeping its slope when the
groundspeed is turned to 0; a climb by symmetry with the descents (the sign `+`, the knob clockwise steepening); the
vertical speed field `+0000` under the cursor while inactive, where the knob lays a path only in the steepening
direction and only while the required rate is a number other than 0; the start by the cursor seen in the display
tick, so that a cursor moved on and off between two display ticks starts nothing; the rate held after the start by
the cursor the rounded one shown, the slope the unrounded one; the shown rate of an armed or active path dashed above
9900 fpm, and a metric one that may show a little above 3010 m a minute after a new groundspeed; an input of ALT 2
making VNAV inactive only when its value changes; a chosen waypoint that is no longer a later FPL 0 waypoint while
VNAV is inactive becoming the active one, the offset clamped to its cap, while the offset is not clamped when the
default waypoint, the active one, sequences (ruling R10); off the plan and in OBS mode the VNAV
waypoint compared by the active waypoint's ICAO, so that a Direct To again to it keeps the path; `Vnv in --:--` and
`Vnv Alt -----'` on ALT 2 and `Vnv --:--` and `Vnv -----` on NAV 1 while flagged; the advisory altitude in meters on
both by SET 8, `m` in the unit cell; a message page or a start-up page over ALT 2 not counting as ALT 2 shown for
`Vnv Alert`; SET 9's `Warn` in meters stored as the feet of the shown value, and the layout of `Feature Disabled`;
the alert re-armed at each second's value of a selected altitude turned through values near the aircraft's;
`Altitude Fail` listed from the approval of `Ok?` on, at every power-on, coming back read after a power cycle when it
was read (the message handler's rule, #351); the five tones of the self test whatever SET 9's `Alert` says; the
metric MSA and ESA rounded up to 10 m; the ESA along FPL 0 to its last leg; ALT 1's minimums dropped 2 s after its
last look, dashes then for up to a second.

**No source: open trainer questions of session 14.** Worth a look when the trainer is at hand: the offset cap with a
second leg length, to tell the next leg's whole NM less 1 from other rules that give +91 at 92.2 NM; a climb on ALT 2
(the sign and the knob's direction); the tops of the altitude and groundspeed ranges; ALT 2 at a groundspeed of 0;
the pulled inner knob with the cursor off on an ALT page; ALT over the SUA, FSS and CTR pages; SET 9 in meters;
whether a new groundspeed keeps the path's angle on the unit, as the trainer's did; the text of `Vnv Alert`, which the
trainer never showed. `Feature Disabled` and the alert itself cannot be seen there: the trainer has alerting
installed and no altitude input.

**No source: the calls of session 15** (design, sections 7 to 14, the ledger of the build and the build). They stay as
built until a source says otherwise: `Leg` a stop on CAL 2, 5, 6 and 7 as on the pages the trainer showed; without a
fix only a trip with `P.Pos` in it dashed, a trip between waypoints and a plan computed for planning on the ground; the
bearing magnetic by the unit's variation at the From point, manual or the model's, never a VOR's published one; two
points equal when their positions are, a waypoint exactly at the present position included; the distance dashed from
10000 NM; an off-plan Direct To changing nothing in Fpl mode; an ident no waypoint has on Fr or To creating a user
waypoint, as on SET 1; a user waypoint deleted under the trip emptying its field, also behind `P.Pos`, and one the
repository holds as another object followed; a trip field `_____` until its waypoint has loaded after a power-on, and
a saved waypoint that does not load leaving it empty with no message; CAL 1 and CAL 2 computed at once when shown
again after more than 2 s; the approval's ENT moving the cursor to the next field of the page, on CAL 2 Fr to GS and
To to FF; a groundspeed, CAS or TAS field in kph stepping the whole kph shown, storing its knots, clamped at 999; CAL
3's alarm minutes wrapping within the hour shown, which differs from UTC's in a zone of half an hour; `in` dashed above
9:59 with the alarm still armed; no tone at `Timer Expired`; a jump of the clock over the alarm's minute firing
nothing and leaving the alarm armed for that minute of the next day, a jump onto it firing it; an expired alarm showing
`in 0:00` again in its minute of the next day; the first click on `in` after an expiry or beyond 9:59 starting from
now, and a click on `at` after an expiry from the expired time; `Elapsed` from 10:00 into cell 17 and `--:--` from
100 hours; CAL 4's barometer from 22.00" to 32.99" as ALT 1's; the metric range of Ind and Prs -3020 m to 30450 m, a
Prs outside the range (from CAL 4 with an extreme barometer) shown cut to five cells, a click toward the range going to
its near end; an altitude off the 100 ft grid shown in whole feet, the next click to the next hundred; meters by
0.3048 ft; the TAS kept by the formula beyond the trainer's normal range and dashed above 999, not written into CAL 7
while dashed; the TAS in kph truncated in kph, CAL 7 given the knots of the kph shown; the temperature's sign and
magnitude kept apart, so that `-00` holds; the wind rounded to the degree and the unit, 360 shown as `000`, a calm wind
as `000°True`, `Tailwind` at a difference of 0; the true heading taken as the track below 2 kt, where the GPS has no
track (3-35); CAL 7's wind and head- or tailwind dashed above 999 with the direction kept, and without a fix
`Headwind` and dashes; CAL 8's `Never` in cells 16 to 20, an empty waypoint as `_____`, an invalid date showing SET 2's
`Invald` / `Ent` and keeping the old one, its minutes truncated, the destination followed live while no waypoint is
entered, today taken in the zone shown at the first view after a power-on, and the trainer's year 2000 defect not
emulated.

**No source: open trainer questions of session 15.** Worth a look when the trainer is at hand: CAL 4's barometer
range; a plan of three or more waypoints in Fpl mode, and an off-plan Direct To there; the edges 9:59 of the ETE and
9999 of the fuel; ENT on the alarm, and `Elapsed` above 9:59; `Never` and its cells; the CAL pages without a fix; `Leg`
on CAL 2, 5, 6 and 7; CAL 2's cursor after the approval; CAL 8's minute (one reading fits a truncation, one a
rounding); the meter factor (CAL 4's Prs of Ind 30420 m at 1023 mB: the trainer `30340m`, the unit `30330m`, low);
the cut of a density altitude of six characters to five (one reading); the wind's rounding against its truncation;
and what the guide's figures 4-91 and 4-92 show as the headwind, against the trainer's groundspeed less the TAS.

**No source: the calls of session 16** (design, sections 6 to 14, the ledger of the build and the build). They stay as
built until a source says otherwise: SET 3 following the guide's pages with the guide's key where the trainer shows its
own key and a flashing `In progress...` that never ends, its `Update pub DB?` flashing as a prompt where the trainer
marks nothing, `Data Loader` / `Not Ready` centered in rows 1 and 2, nothing erased and no check that the aircraft is
on the ground, and the page back on its first screen whenever it is shown; SET 10's reading of 0 V or less or above
99.9 V dashed and taken as no reading, so that it neither starts nor keeps the alert's delay, `Low Bus Voltage` gone at
the tick after the voltage recovers or the alert is switched off, and the cells of a voltage other than the trainer's
28.0; the brightness curve, the maintainer's tuning, not the guide's, full brightness without the sensor, and the ease
from the smoothed value after a power-off; OTH 6's host number from the package's version, its receiver number the
figure's, and its data base number a fictional worldwide class `23-088` with the AIRAC cycle; the formats of the fuel
values from the guide's figures in the widths of the trainer's dashes, the unit label where the figures show it, the
valid groundspeed above 2 kt with a fix, a flow of 0 or less as none, a negative landing or extra fuel with its `-`, a
value too wide dashed, the endurance `0:00` with the reserve above the fuel on board and dashed from 100 hours, the
efficiency with one decimal below 100, `km/` in km, the flows and the fuel used rounded to whole units and more than two
engines summed; OTH 7's destination arrow not flashing during the waypoint alert, where the waypoint pages' arrow does;
the Fuel on Board page's unit label from cell 13, and no such page at a start with the engine running, whose fuel on
board is the aircraft's fuel; the full fuel's default the aircraft's capacity; the air data page's head- or tailwind as
the groundspeed less the TAS (as CAL 7), its layout following the heading from tick to tick, a value too wide dashed;
NAV 4's HDG up keeping its setting while the heading is lost, the item `---°`, the knob going to N
clockwise and TK counter-clockwise; and the KLN 89 reporting the fuel keys and
`BaroSource` without their computer, where the KLN 90B ignores them.

**No source: the calls of session 17** (design, sections 5 to 9 and 14, the ledger of the build and the build). They
stay as built until a source says otherwise: the KLN 90B's rules of the airspace alert taken for the KLN 89, since the
trainer cannot show airspace (the search every 10 s over the circle of the next 10 minutes, the en-route blocks left
out, the copies and sectors grouped into areas, entering an area ending its alert, a message the present position
dropped posted anew, an area that left the search ending its messages; design section 6); the steps of a fresh search
circle reaching little behind the aircraft, so that after a jump of more than 10 NM or a rise of the groundspeed of more
than about 58 kt within one search period an open alert of an area beside or behind can end and come again within
seconds; a Class B, C, TMA or CTA judged only once the search for its other sectors is done, its messages waiting
meanwhile, longer behind other new areas; the gap of up to 10 s at the boundary between the alert's end and `Inside SUA`
(both units, older than the session); a message's lines given again only at each check, so that a change of SET 8
reaches a listed message up to 10 s later, and from the area it was posted for, so that a sector that joined since
changes neither its name nor its limits; a limit wider than the format's digits widening the line, as printf does; the
KLN 89's alert silent in the approach modes, wired but unreachable before session 19; SET 7's defaults `ENABLED` and 500
ft (figure 3-205 and the KLN 90B; the trainer showed no factory value), its switch underlined over eight cells as SET
9's, its buffer 0 to 99900 ft or 0 to 30440 m, both wrapping, a stored buffer outside the range not clamped in feet, and
the buffer's row blank and no stop while `DISABLED` (a video of the real unit); `OBS Waypoint > 370km` in km, the five
cells of `200nm`; `Recycle Power to Use` posted only by a pilot's entry on SET 2, not again while an unread copy is
listed, its side of the effective date taken at the approval of the Initialization page, at the end of a boot by the
knob, and at a start with the engine running after the forced fix (ruling R9 of block 17); `Data base Outdated` gone
once read, and none at a power-on with the data base already expired (#175's rule); and the message page listing `Bad
Satellite Geometry` above `RAIM Not Available`, the KLN 90B's order.

**No source: the calls of session 18** (design, sections 6 to 10 and 15, the ledger of the build and the build). They
stay as built until a source says otherwise: APT 8's order, the approaches to a runway first, then the circling ones,
each part alphabetical by the name as shown (ruling R6 of block 18); the circling VOR/DME and NDB/DME approaches as
`VOR/D-` and `NDB/D-`, the type's six cells with the letter in the runway's column (the trainer showed circling VOR
and NDB approaches only); the sim's RNAV type shown as `RNAV` and its GPS type as `GPS`; no APT 8 and no ACT 8 on a
unit not approved for approaches, and APT 7 on every approval (a placeholder until session 20, whose calls have the
rest); `No Matching` / `Waypoint` on APT 8 for an
ident without a match, as on APT 4; the cursor of APT 8's list, the IAF list and the preview keeping its underline lit
on the dark tick, and `ADD TO FPL 0?` and `APPROVE?` going dark whole as prompts; a list longer than three showing, on
its last entry, the entries right before it above the pinned row; the preview's outer knob stopping at the first
waypoint counter-clockwise; the steps as pushed pages whose page id is the one beneath (`APT 8`, `ACT 8`), with
`*CRSR*` while the cursor is on, CLR popping a step, CRSR turning the cursor off and the knobs then popping the step
and acting on the page beneath, no mode stop, and the selection dropped by a page change; `Fpl Is Full` after the
replace question showing over the preview; the room judged after the replace, on the plan without the old approach;
an active adjacent duplicate with room needed answered by `Fpl Is Full` (R5); the room question's ENT asking again
with a new count when the plan changed under it, and loading at once when no waypoint has to go any more (R7, R7b);
the redundancy judged on the plan after the adjacent deletion and before the room's (one medium trainer reading); the
core's room rule protecting the from waypoint of the active leg as well as the Direct To target; on FPL 0 the header's
row drawing the leg-from mark in cell 7 while the from waypoint's row is scrolled away; an empty row above a header
that starts the plan, for the label; counter-clockwise the label met twice in a full walk, after the top row and again
over the empty row above the header; `DELETE APPR?` not an entry state, so that the outer knob drops it and moves on
and the inner knob opens the entry in front of the header; the one-row scroll only for a click past the fence onto
the pinned last waypoint; from `Leg` clockwise during a Direct To to waypoint 1 the cursor on the label over the empty
row, also from a scrolled view; the suffix of an ident of five letters in cell 16 on ACT row 0 (the value then losing
its first cell, which every value leaves blank but an airport's elevation of seven cells) and on FPL 0; NAV 1's from
ident without a suffix; the status column and NAV 1 showing the active waypoint's suffix only while its leg is in
FPL 0, so that a Direct To kept off the plan after its approach was deleted or replaced (core #67) shows the bare
ident, as ACT row 0 does (the final review of the session); and the ACT letter `T` for every coded terminal fix and runway fix and `I` for a named fix,
also as an approach waypoint, from one reading of a runway fix and the record's terminal fixes.

**No source: open trainer questions of session 18.** Worth a look when the trainer is at hand: after the load onto an
empty FPL 0, with the aircraft about 5300 NM away, the trainer showed `----` beside `RW23m` and `UGh` below the active
`UGf` (the report's `q1-ent-add`), where the unit shows distances, as design section 8.1 has the column continue;
unexplained and not chased. The counter-clockwise order of FPL 0's stops with en route rows before an approach (only
the clockwise order was read); the inner knob on `DELETE APPR?`; and the scroll past the fence in a long plan with en
route waypoints after the approach, since the one-row scroll rests on one screen (`or6`). What a Direct To to an
approach waypoint becomes when `DELETE APPR?` deletes its approach: kept with the bare ident, as the unit does, or
canceled.

**No source: the calls of session 19a** (design, sections 5 to 10 and 15, the ledger of the build and the build). They
stay as built until a source says otherwise: the GPS APR switch doing nothing during the start-up pages and acting over
any page of the frame without changing it, an open entry and the cursor kept, and over the message page, which stays
open; FCS LOC ENG 0 during the self test; OTH 1's `DEGRD` judged by the alert limit of the mode (`halForMode`: 2 NM en
route, 1 NM armed, 0.3 NM active); no list of the CDI scales the pilot saw (the KLN 90B's #260); `Press ALT To Set
Baro` gone once ALT 1 or ALT 2 shows in the page area, kept while the message page covers it, and asked again after a
short power cycle that arms again (#513); `If Required Select OBS` also before the missed approach's hold (ruling R4 of
block 19a); the switch in approach active before the FAF giving ARM and the next calculation activating again (#162,
R7), and the scale's rise from 0.300 to 0.312 for one calculation past the FAF (#163, R8); the approach's variation
for the navigation only (the engine's DTK, bearing and track to the active waypoint in Leg mode, the OBS course to it
and the outputs), by the core's two hooks, everything else keeping the variation at the aircraft or the manual value;
its value the SDK's `MagVar` at the approach's airport (the maintainer's decision), held in Auto, over a manual value
and outside the model's coverage, cached for one airport, with the trainer's different values per copy not modeled;
FPL 0's approach rows taking the approach's variation whenever the approach is loaded, active or not; the approach's
message listed in place of `Mag Var for Published` / `VOR Being Used` with an approach VOR active in OBS mode, and
`Magnetic Var Invalid` not listed while an approach waypoint is active; a load arming the course message for any
pilot's Direct To in Leg mode (`approachLoaded`, `procedureLoaded` since session 20), so that a replace that drops the
targeted copy, or a Direct To the load links into the plan (#555), may post by the 5-degree rule, a load before the
first track with a pilot's Direct To posts at the first fix, and a pilot's own edit that moves a Direct To onto an
approach copy (#544) arms nothing; the use page's entries without an intermediate fix that has no suffix, `En Route`
flying the first en route copy of FPL 0, the outer knob stopping at the first entry counter-clockwise, its keys those of R5 (NRST popping it, where the
Duplicate Waypoint page stays under the menu), no use page for SET 1 (not tried on the trainer), and none for a
default that names its copy (an ACT page, NAV 4's scan, the active waypoint; the trainer tried FPL 0's row only); the
fly-over page's title `Used as:`, the program's one string for both pages, where figure 4-6 shows `used as`; a
five-letter approach ident in the Direct To field keeping its five cells and dropping the suffix; and a blank Direct
To default past the missed approach point when nothing follows it in FPL 0.

**No source: the calls of session 19b** (design, sections 6 to 8 and 16, the ledger of the build and the build). They
stay as built until a source says otherwise (when `No` / `Intcpt` comes at once is known since 2026-12-15: at 30 kt or
below, #603): NAV 4's question ended by a second CLR, CRSR, the knob pushed in and an inner click, which steps nothing;
FPL 0's question held as the leg, so that an edit of FPL 0 that keeps the arc entry's leg leaves it open; the core's
dashes (3 lit, 3 dark) where the trainer's ran 6 to 14 dots with gaps of 4 to 7 and no rule was found; a Direct To to
the arc's entry drawing the arc leg with its dashed part (ruling R5 of block 19b), and a Direct To to the MAP drawing
its line, where the trainer once drew none; AUTO without the leg after the MAP while the MAP is active; `ARC` and the
forced DTK also while the entry is active and the aircraft within 30 NM of the arc's whole circle (5-25; the trainer's
load activated the arc leg at once); with two arcs in a row, the arc whose end fix is active first, then the entry of
the next within 30 NM, then the arc two legs back; the radial by the VOR's published variation, `000` at north (R4), and
`---` without a fix or on the VOR; `ARC` and the radial hidden while the map draws nothing, row 3 forced still; row 3
staying on the DTK after the arc (one medium reading); OTH 3's destination without the use page or a creation, an ident
nothing has giving `Invald` / `Ent` and the old value kept; only the ident of OTH 3's destination flashing, the suffix
lit (`steadySuffix`), while the Direct To page's suffix flashes with its ident as before; the default destination
following the engine only while an ETE exists, else kept, a dashed ETA filling in once an ETE exists; the default ETA
kept to the millisecond for the 2-minute rule of #473, shown and predicted at the minute; a direct ETA only above 2 kt,
the KLN 90B's; an entered ETA in the current minute counting as today; the ETA dashed where NAV 3 dashes it; `RAIM Info`
/ `Not Available` without a destination or an ETA; the intervals' cells and hours (`%2u`), from figures 5-29 and 5-30; a
new series back on the first screen; a change of the zone starting no series; the fields on the first screen only, a
later screen with `Leg` as its one stop and rows 2 and 3 blank after an odd last interval; OTH 3 in the page tree
whatever the approval; and OTH 3 cancelling its series when it goes.

**No source: open trainer questions of session 19b.** Worth a look when the trainer is at hand: why ENT on FPL 0's
`MOVE?` gave `No` / `Intcpt` twice at 7 to 9 NM outside the arc, with the entry kept, where it moved the intercept at
about 3 NM (the follow-up); whether the trainer's missing line after a Direct To to the MAP was a reading past the MAP
(one reading); and whether row 3 stays on the DTK after every arc (one run). OTH 3's result cannot be read there: the
trainer has no satellites. Since 2026-12-15 also when `ARC` and the forced DTK start: the program seems to show them while
any waypoint in front of the arc is active, and to hold the limit of 30 NM also with the end fix active (read, not seen),
where our unit starts with the arc's entry.

**No source: the calls of session 20** (design, sections 5 to 9 and 14, the ledger of the build and the build). They
stay as built until a source says otherwise: APT 7 and ACT 7 on every approval, a unit approved for VFR only included;
the SID screen before the STAR screen on `APT+7`, and `ACT+7` with both screens as APT 7; the list alphabetical by name;
a SID's selection header with the airport in the STAR's cells (`PORTE9-SID  KSFO`), and a name of fewer than six
letters right-aligned in the header and in FPL 0 (`  AQN4-STAR`, by the program's `%6s`); `Trans` in the cells of
`Runway`; the preview's idents in five cells and its outer knob walking the waypoints from the last upward, as the
approach's preview; the replace question before the airport question; `Fpl Is Full` at `ADD TO FPL 0?` before the
airport question when no room can be made (ruling R6 of block 20); a SID and its airport added at the start of FPL 0;
an approach to another airport not standing for the STAR's, which then goes with its airport to the end, after that
approach; the en route room question's ` Delete 1 Wpt` when an airport goes with its SID, and a load's count with a
SID's legs; no adjacent duplicate for a SID; a SID's header, prompts and rows as the STAR's (`CHANGE SID?`,
`DELETE SID?`, the `.` separator, bare idents); an en route entry asking the room
question at 35 waypoints as a SID's or STAR's entry does (R7); the use page's `SID` and `STAR`, the first copy of each
type, after the approach's uses and before `En Route`; `ARC` and the forced DTK on a SID's or STAR's arc; and, as on the
approach's steps, the outer knob with the cursor off on a step over another step popping the top step only, so that
the step beneath, whose cursor is on, takes the knob.

**No source: open trainer questions of session 20.** The trainer cannot answer them: its data base has no SID and one
STAR, TRUDO1 at KMKE, without transitions, so `APT+7`, a SID's screens, a transition list and an approach to another
airport standing for the STAR's were never seen. What the header does when a STAR's last remaining row is deleted, where
the trainer crashes, is settled from its program (2026-12-27, #592).

**No source: the calls of session 21** (design, sections 5 to 9, the ledger of the build and the build). They stay as
built until a source says otherwise: during a Direct To to a waypoint of FPL 0 plan 0 keeps the Leg window around the
target's leg, and for a target off the plan plan 0 is empty (the real unit sends only the Direct To); plan 1 stops at
the next missed approach point or DME arc entry, with it, and at 24 waypoints after the from point (the manual's rule
of a Direct To states neither); the planner is empty while the unit is off, the KLN 90B's rule (#458); the answer to a
route request and the import also while the unit is off, and the import whatever `Output.WriteGPSSimVars` says, as on
the KLN 90B; the approach of a route only on `Approval` `Approach`, the counterpart of the KLN 90B's arm switch; FPL 0
shown after an import with every pushed page closed, beneath the message page when that shows, and the pages left alone
during the start-up pages; a temporary waypoint moved on USR 1 or USR 2 and given a remark on USR 3 as a user
waypoint, and NAV 2's Save page making a second waypoint of a temporary waypoint's ident, which the Duplicate Waypoint
page tells apart; the USR scan list (the core's `Scanlists`, `FacilitySearchType.User`) reaches temporary waypoints too,
as design 8's rule allows (reachable as a waypoint, never listed as a stored one), a call the final review found.

**No session: a test.**

- No test runs a scan step whose scan list rejects. By the code the error reaches the error page and the next step
  starts where the failed one started, which is the waypoint shown unless a click came, and a click starts afresh
  (`WaypointPage.scanStep`).
- The test of a rejecting nearest-VOR search on INT 2 does not tell "the former reference kept" from "the reference
  reset".
- CRSR and a click during ENT's wait for a fill-in have no test of their own; they share the guard of the tested CLR
  (`WaypointEditor.enter`).
- The type filter of the exact look-up at ENT is a second layer behind the approval's own refusal, and no test holds
  it alone (`WaypointEditor.lookUp`).
- Session 7a's untested guards and paths (the reviews of 2026-12-06):
    - Nothing pins that the core's `NearestList` reads the position once per refresh and allocates nothing per
      waypoint.
    - The order of the nearest lists after `InputsTick` in the calculation tick (`KLN89BCore`): no test moves the
      aircraft and reads the lists in the same tick.
    - Only the VOR list's period of 16 s has a test; the other lists share the constant `OPTIONS` of `NearestLists.ts`.
    - The guard of `WaypointPage.showNearest` against a page of its own state (the pushed creation's views) is not
      pinned on its own.
    - The continuous nearest's guards on the first ident cell having the cursor and on a rank that is gone
      (`WaypointPage.followNearest`) have no test.
    - `*No Runway Data` on nearest APT 1 has no test: a heliport never reaches the list.
    - The outer knob counter-clockwise on SET 6 is not exercised, and the Storage case of SET 6 does not read the
      KLN 90B's values back.
    - The power-cycle test of the nearest state cannot fail through the fresh state; the volatile memory's unit tests
      hold the reset.
- The core's `MemoryFacilityClient` has no `tryGetFacility`, which the nearest list calls; `NearestList.test.ts` adds
  it with a local helper (`withTryGet`). Give the fake the method when a second test needs it.
- Session 7b's untested paths (the reviews of 2026-12-06):
    - The tie-break of two sector keys of equal length in the core's grouping (`isBetterSectorKey` in
      `AirspaceAreas.ts`, the smallest first, #548) is not pinned; it was not before the key came from the caller.
    - Nothing pins that the circles of `splitLeg` in the KLN 90B's `AirspacesAlongRoute.ts` cover the leg: a mutation
      of their spacing survives (older than #572).
- Session 8a's untested paths (the reviews of 2026-12-06):
    - `NavState`, `WaypointAlert` and `NavCalculator` have no unit test of their own in the core beyond the engine test
      over fake sensors (`NavEngine.test.ts`); the KLN 90B's render and flight tests hold them through its unit, and
      the core has no test of `SignalOutputFillterTick`, which the KLN 90B's tests hold.
    - The copy of the plan's leg into `to` by `ActiveWaypoint.directTo` is held by no test (#544's recovery restores
      it).
    - `ModeController.forceSwitchToEnrObsMode` with no active waypoint (its `navMessage`) and the synchronous publish
      of the `navMessage` are not pinned.
    - The order of `ModeController` before `NavCalculator` in the KLN 89's calculation tick is not observable in Leg
      mode; the order is the KLN 90B's.
    - The deviation indicator does not guard a zero or NaN scale; the engine never gives one (its scale is at least
      0.3 NM).
- Session 8b's untested paths (the reviews of 2026-12-07):
    - `PageManager.startPowerOn` has a branch for a forced power-on after the boot is done, which nothing reaches: the
      forced power-on comes only during the boot.
    - The hang tests hold only the beginning of the error's text, not the name of the hung call.
    - The reset of `lastMatch` when the first page is APT 5 of the last active waypoint (`PageManager.startMainPage`)
      is not held, and no test turns the knobs from that first APT 5.
    - The guard of CRSR in `MainPage.onMessagePageEvent` cannot be told from its absence, and CRSR on the message page
      over an approval, which ends the approval, has no test.
    - The order of the course message before the message handler in the calculation tick, and the course message's
      disarm at the flag, are equivalent where a test can see them.
    - NAV 2's drop of a late answer of the nearest VOR at `destroy()` cannot be observed: the page left is never shown
      again. The guard between two live look-ups is held.
    - The Save page has no test of keyboard mode (a probe worked) and none of NRST, MSG and D-> over it, which the
      design does not specify (a probe raised no error); the branch of `WaypointPage.showWaypoint`'s guard for a page
      of its own state is not pinned; the overwrite of the active waypoint has no test of its own.
    - `Nav3Page`'s ETA has redundant guards (an ETE of null, nothing active) that no test can tell apart; the render
      test bounds the departure loosely, and the flight test pins it.
- Session 9's untested paths (the reviews of 2026-12-07):
    - The early return of `KLN89BNavOutputs.claimGps()` without `Output.WriteGPSSimVars` is redundant: every write in
      it goes through `gps()`, so no test can tell it from its absence. The tests hold that a power cycle with the
      override off writes no GPS SimVar.
    - `toFromOutput` gives 0 for a null TO/FROM of the engine whatever the angles, but the KLN 89 reaches no state in
      which the engine flags while it hands over valid angles, so ignoring the engine's flag in the outputs survives at
      the render stage; the unit test of `ToFromOutput` holds it.
    - The flight world of the outputs' flight test has no variation; the magnetic RMI bearing is held by the render
      test with a variation of 5 degrees (`Navigation.test.ts`). The flight test sees the WPT lamp both lit and dark,
      not its rate.
- Sessions 10 and 11's untested paths (the reviews of 2026-12-07 and 2026-12-08):
    - The KLN 90B's `UserWaypointLoaderV2` guards a type without slot fields (`SLOT_FIELDS`), which no test can reach
      while `STORED_TYPES` equals its keys.
    - The arc rule of the core's `isArcEnd` and `mayAddWaypointBefore` has no core test (it had none before the move);
      the store's `count` is tested with 26 only; `findUsageInFlightplans` returns the plan's `idx`, which equals its
      position in the units' arrays, and no test tells the two apart.
    - The core's column test of no leg active is not independent of the flag rule, and its Direct To test holds the
      active index -1 only.
    - No test holds `WPT xxxxx Deleted` beside `User Data Base Lost` when the wiped user waypoint was the last active,
      nor waypoints that fail while the restore of the last active waypoint hangs; the remark test of the wipe does not
      depend on `wipe()`.
    - The two CLR guards of the FPL list (`clear()` and `isClearAccepted()` on a row) are redundant, and neither is
      pinned alone; `focusLastStop` does not scroll, which nothing reaches; the drop of an entry by `editCount` may
      leave the stop past the end, which is defensive only.
    - OTH 4's subscription to `flightplanChanged` has no observable effect (the rows are read in every tick), and an
      open delete question on OTH 4 is not checked again against a plan that takes the waypoint meanwhile, which
      nothing can do while OTH 4 shows.
    - `Math.abs` in `CourseMessage`'s turn rule is redundant; the course message at a turn is flown with anticipation
      on only; the flight tests' alert window of 17 to 25 s lets a 25 s alert pass, and their 120 kt does not reach
      the caps of the lead, which the KLN 90B's `turnLead` test holds.
- Session 12's untested paths (the reviews of 2026-12-08):
    - The core's drawing floors a fractional advance at each glyph's origin in a label (`MapDrawContext.ts`); a
      ceiling survives the core's tests, because no test places a label with a fractional glyph left of its symbol or
      reads its box after it.
    - The core's test of a line to a point far off the map asserts its time on the wall clock (under 1 ms a line),
      which a loaded machine could fail; its pixels are held exactly.
    - The KLN 89's `Font.test.ts`, "has no font for the map", checks the file names only.
    - The status column hides its empty field slot (`d-none`) without a field, which no test can tell from its absence:
      the slot is emptied too.
    - `Storage.test.ts`'s case of NAV 4 does not read the values back after a restart; the power-cycle test of
      `Nav4Page.test.ts` does.
    - One test of `Nav4Geometry.test.ts` (10.8 and 6.5 NM east) and one of `MapRanges.test.ts` (a range off the list)
      hold two cases in one `it`, so that the first failing expectation hides the second.
    - `Nav4Map`'s return without an active waypoint in `drawLines` cannot be reached: with a fix the engine activates
      FPL 0's nearest leg (#551), and without one the map is blank.
    - The blank scan field's first step into a plan of two or more waypoints is held only with the engine's state
      stubbed, since the engine activates a leg after every edit.
    - AUTO's computation when the active waypoint changes is held at rest by the render test; in flight the rule of the
      moving aircraft computes it at every redraw, so the flight test cannot tell the two apart.
- Session 13's untested paths (the reviews of 2026-12-08 and 2026-12-09):
    - NAV 2's radial from an entered reference that is no VOR, with a manual variation, is not pinned: NAV 2 shares
      `measureFromReference` with INT 2 and USR 2, whose tests hold it, and the trainer was not read for it.
    - No test pins the cursor going to the course again when the active waypoint is lost in OBS mode and regained, nor
      a waypoint gained under a full-screen page moving the cursor once the frame shows again
      (`MainPage.followHiddenObsMode`); the closing of an open entry on that path is untested, and `closeOpenEntry` in
      `cursorToCourse` is a second layer behind `focusField`, which closes the entry too.
    - The `modeStopNow()` gate of `MainPage.cursorToCourse` cannot be observed: NAV 4's menu, the one page whose stop it
      turns off, is open only with the cursor on, where `focusField` ignores a leading field that is no stop.
    - The power cycle in NAV 1's test of the kept CDI scale cannot tell `NavState.resetForPowerOn` from the self test,
      which sets the scale to 5 too.
    - `Nav4Row3Field.clear()` from a stale DTK choice in OBS mode, which the page cannot reach, gives the groundspeed
      where the order of the choices would give the ETE, and the setting is written twice there.
    - No test turns the `Mag Var` entry's first click counter-clockwise (9 by the editor rule; a question for the
      maintainer in block 13).
    - The render test of OBS pressed after a Direct To in Leg mode, before the next calculation, holds neither of
      `CourseMessage`'s OBS guards, because the engine's own Direct To of the press disarms the message; the arm guard
      is held by the unit test alone, and `ModeMessages`' `FlagMessage.onPowerOff` is defensive (the handler reads the
      flags only after they are computed again).
    - The OBS flights assert the TO/FROM band coarsely (`ToFromOutput.test.ts` holds it), and they boot with
      `Input.ObsSource` 0, where the unit's default is 1 (`test/harness/flight/Flight.ts` says so).
- Session 14's untested paths (the reviews of 2026-12-09):
    - The core's `testing/sounds.ts` has no core test of its own; the KLN 90B's and the KLN 89's tests hold it.
    - The KLN 90B's wiring of the core's `AltAlert` in `KLN90BCore`: the function of the selected altitude was held
      before the cut by the old `AltAlert` test, which read NAV 4's selected altitude from the memory, and is held
      since the final review by the render test `kln90b/test/render/services/AltAlert.test.ts`; its
      `alertingInstalled` set to true is an equivalent mutant (the generator plays nothing without alerting
      installed).
    - The package tests of `msa.json` read the rollup configs' text, as the ephemeris's do; the builds were checked by
      hand.
    - `Vnav`'s target distance of a sequenced waypoint with a positive offset is tested one leg behind only, not two or
      more.
    - The KLN 89's `alertingInstalled` argument of `AltAlert` in `KLN89BCore` is an equivalent mutant: set to true, it
      leaves the suite green, because the generator plays nothing without alerting installed.
    - `VnavAlert`'s test of the Armed state is an equivalent mutant: `Vnav` computes a time to the start only while
      armed, so no test can tell the guard from the null time.
    - `Lamps.test.ts` reads the alert LVar with `?? 0`, which an LVar never written would also pass.
    - The flight of the alert groups the tones into patterns by a gap in time, which would merge two patterns less
      than a second apart; the VNAV flight's bound of 100 ft from the advisory altitude holds the test's own pilot as
      much as the unit.
- Session 15's untested paths (the reviews of 2026-12-09):
    - The render tests of CAL 1 and CAL 2 take the expected ESA from the unit's grid (`props.msa`), so they move with
      it; the route rule is held by `Trip.test.ts` with the literals of a synthetic grid.
    - The render test of a user waypoint moved on USR 1 does not reach `Trip`'s path for a waypoint the repository holds
      as another object, because USR 1 moves it in place; `Trip.test.ts` holds that path.
    - A click on CAL 3's alarm after an expiry, which steps from the expired time shown (the design is silent), and a
      change of the zone before an expiry have no test.
    - CAL 8's flag `cal8Entered` against the shorter form `cal8Wpt ?? destination` is held only by the tests of an
      entered waypoint deleted: no other state the page reaches tells the two apart.
    - The flag of a manual variation set since the power-on is set by SET 2's ENT through `setManualMagvar`, which the
      tests call directly; no test enters the value on SET 2 and reads the message.
    - The core's density altitude has one tight literal of the standard atmosphere (5000 ft at 25 °C); a second would
      hold its constants better.
    - The power-cycle test's carry of the alarm's armed flag and of CAL 8's waypoint are equivalent mutants: the reset of
      the alarm's minute and of the entered flag forget them too.
- Session 16's untested paths (the reviews of 2026-12-09 and 2026-12-10):
    - CAL 7's first frame before its first display tick: the page sets `headingShown` in its constructor, and no test
      renders it with a heading before a tick.
    - The KLN 89's power-on restore of an entered fuel on board over a power cycle, and the reset of `fobTransmitted`'s
      value at a power event, are held only by the core's tests of the class, not through the KLN 89.
    - The Fuel on Board page's absence at a start with the engine running holds by construction: that start shows no
      start-up page at all.
    - OTH 7's guard of a missing destination is likely an equivalent mutant: without a destination `eteToDest` is null
      too. Not confirmed.
    - On the KLN 90B no test holds end to end that a fuel unit of `panel.xml` reaches `fuelComputer.fob`; the parser's
      tests and the type check hold the parts.
- Session 17's untested paths (the reviews of 2026-12-10):
    - The core alert's end of an open message before it replaces the message's key survives a mutation alone: the
      replaced message has ended already. The identity guard of an area search's answer is dead code since the
      session's held set, and an area search that always fails reports its error at every calculation tick.
    - `RaimNotAvailableMessage.onPowerOff`'s reset of its flag is near-equivalent: the handler reads the flags only
      after the next tick has computed them again.
    - `dbEffectiveAtPowerOn`'s default cannot be observed (every power-on sets it before an entry can run), and the
      `seen` test of the `Recycle Power to Use` dedupe cannot be told from its absence (a read copy is dropped within a
      second).
    - The fix gate of the forced fix's side of the effective date and its clear at a power-off are held by no test: the
      harness's forced fix comes before the first calculation. The side stays pending if the forced acquisition gives no
      fix, which the KLN 89 cannot reach without the failure system; and after a failed self test at a start with the
      engine running, an `Ok?` of the Initialization page approved before that first calculation would be overwritten.
    - The boot's own `dbEffectiveAtPowerOn = database.isEffective()` at every power-on (`KLN89BCore.bootPowerOn`)
      survives a mutation alone (the final review): a start by the knob reaches SET 2 only past the Initialization
      page's `Ok?`, which takes the side again, and a start with the engine running takes it again at its forced fix,
      which the harness gives before the first calculation. It stays as the defensive default for the one path that
      keeps it, a forced acquisition that gives no fix; holding it needs a harness that can delay the forced fix.
    - #574's test that an area the aircraft is already inside gets no alert passes on the code before the fix too: it
      guards the design against the naive fix. The track half of "an area search's answer judged on the last circle's
      moment" is held only because the three values are set together.
    - The KLN 89's alert in the approach modes is flown in ARM since session 19a (`test/flight/Approach.test.ts`); in
      ACTV it is held by the core's unit tests only.
- Session 18's untested paths (the reviews of 2026-12-10):
    - An active adjacent duplicate with room needed (ruling R5, `Fpl Is Full`) has no test; the comment at the
      `roomSteps` call of `data/ApproachLoad.ts` says why the load refuses.
    - The order of `dropProcedureLeg` and `removeProcedures` at a power-off of more than 5 minutes cannot be observed:
      the review's mutation of it was equivalent, and `data/VolatileMemory.ts` says why the KLN 90B's order is kept.
- Session 19a's untested paths (the reviews of 2026-12-10):
    - The flights stop at the missed approach's first waypoint: the plan's sequencing on through the missed approach
      after it is not flown.
    - `CourseMessage.procedureLoaded`'s guard of a pilot's Direct To (`approachLoaded` until session 20) survives a
      mutation alone: a plan leg the load moved is disarmed by the active leg's later `activeWaypointChanged` anyway. It
      bites only with the load's order changed.
    - `WaypointEditor`'s guard after `chooseUse` (a page destroyed meanwhile, by a power-off, which cancels the editor)
      survives a mutation alone: closing an editor already canceled changes nothing.
    - A five-letter approach ident in the Direct To field (the suffix dropped), the blank default past a missed
      approach point that ends FPL 0, and an active waypoint off the plan while the approach holds the same fix (the
      default never asks) have no test.
    - The KLN 90B's `IF REQUIRED SELECT OBS` has no end-to-end test; its wiring is held by the pinned tick order and
      the unit harness only.
    - KRAC `RNAV 04` of the approach world gives its IAF a hold by the database pattern of an `IF` and an `HF` leg, as
      the core's `SidStar.test.ts` has it (#219); whether the sim's navdata flags a hold this way is not verified.
- Session 19b's untested paths (the reviews of 2026-12-11):
    - The core's `RaimPredictionSeries`: a `predictRaim` that throws would stall the series on the same sample, a
      rejected `awaitInit` leaves it never running (STA 5's wait had no catch either), and the position of a sample is
      asserted for the first and the last sample only.
    - The KLN 90B's Super NAV 5 publishing `NO INTRCEPT` on `noIntercept` was held by no mutation at the final review;
      a test of `SuperNav5DirectToSelector.test.ts` holds it now. STA 5 does not cancel the series when it is left, which
      the next start discards.
    - FPL 0's `MOVE?` ended by a key of keyboard mode has no test. Held at the final review: its end by CRSR on FPL 0
      and on NAV 4, and the drop in the display tick when the approach is removed (the Ent prompt gone too). OTH 3's
      refresh on a changed suffix alone has no test: the engine finds a Direct To's facility in FPL 0 and keeps the
      approach copy, so the test world has no bare copy of the same facility.
    - NAV 4's test of the question ended by a replaced leg replaces the leg in the array `getLegs()` returns, so it
      would
      go blind if `getLegs()` returned a copy.
    - NAV 4's drawing context rebuilt by the projection's range rather than the map's survives a mutation alone: the
      orientation changes the arcs' resample distance by a factor of 1.45, which lights no other pixel on the grid.
- Session 20's untested paths (the reviews of 2026-12-11):
    - `ProcedureStepPage.stillShown`'s `alive` survives a mutation alone: a destroyed step is never the top page, so
      the check of the top page fails already. It was the same in session 18's `ApproachStepPage`.
    - An approach standing for a STAR's airport (G1) gives the core's `roomSteps` no airport to keep, so in an unusual
      plan the room could take approach legs in front of the STAR's place, and the load then inserts at the start;
      unreachable with the trainer's data, no test.
    - FPL 0's blank end judged by the open entry's type (`blankEndShown`) cannot be told from the en route rule: the
      entry pushes the blank end out of the window whenever they differ.
    - In the flight, `directToFlightplanIndex` one too high survives, because the core repairs the index later; a STAR
      loaded in front of an approach already in FPL 0 is held by the render tests (`SidStarLoad.test.ts`), not flown.
- Matters of both units from the reviews of session 17 are GitHub issues, each pinned by an `it.fails` in
  `klncore/test/unit/data/navdata/AirspaceAlert.test.ts`: #584 (the alert stops for good after one failed search, and
  with it the area searches of #573) and #585 (an answer that comes after the alert was switched off still posts).
  #573 and #574, which stood here, were fixed in session 17.

### Known bugs of the KLN 89

Real bugs that were not cheap to fix in the session that found them ("What holds in every session"). An entry says
what is wrong, how to see it (input, observed and expected), where in the code, the date, and the session that will
work in that area next, if one will.

- **FPL 0 with one procedure waypoint alone starts with an empty row** (2026-12-27, the trainer check for #592 and #633). Load a STAR
  and delete every row but one, the airport too, then turn the cursor off. Observed: the empty row with `>Dis`, ` TRUDO1-STAR`,
  `  1.TRUDO   ----`, `  2:_____`. Expected (the trainer, 2 runs, with a Direct To and with nothing active): the header on the top
  row, the empty row only once the cursor goes back to the label. `autoTop` asks for it, but `viewRows` and
  `FlightplanList.clampTop` show a sequence that fits from its start. No session is planned in that area.
- **USR 2's R/D creation shows entered values that do not match the stored waypoint** (2026-12-06, the final review
  of session 6). On the USR type, start the R/D form for an ident (9C), type the same ident into `Ref`, which pushes
  its creation; choose `Present Pos?` and approve, so Ref holds the new 9C; then enter Rad and Dis. The ENT that fills
  the last of the three finds 9C stored, and `UsrPage.createWaypoint` returns it without replacing it, but
  `Usr2Page.createIfComplete` keeps the entered Rad and Dis as the page's values: USR 2 shows `Rad: 164.0`, `Dis:
  13.0nm` for a waypoint at its reference, until the page changes. Nothing is stored wrong. Expected: the entered values
  kept only when the waypoint was really added, otherwise the nearest VOR as for any waypoint shown. The next session
  in the area: none planned; fix it on the side when one touches USR 2.

## Where each page is built

| Page or function | Session |
|---|---|
| Screen frame, status column frame, cursor, cyclic fields, scratchpad, page selection | 1 |
| Power-On, Self Test, Initialization, VFR and Data Base pages | 2 |
| Fast GPS acquisition and the page of fictitious settings (SET 12) | 3 |
| Start with the engine running | 2, 3 |
| Aircraft configuration: the parser / the approval level / the keys of a function | 1 / 2 / with the function |
| Inputs from the aircraft (barometer, altitude, heading, selected course) / the air data, the fuel computer, the bus voltage, and the heading's key and override | 2 / 16 |
| First page after start-up | 8b |
| Fuel on Board page | 16 |
| APT 1 to 6 | 5 |
| APT 7 and ACT 7 / APT 8 and ACT 8 | 20 / 18 |
| VOR, NDB, INT pages | 4 |
| USR 0 to 3 | 6 |
| ACT pages; the page that asks how a flight plan waypoint is flown | 10 and 11 |
| NAV 1 / NAV 2, NAV 3 | 8a / 8b |
| NAV 4 / its heading up | 12 / 16 |
| FPL 0 to 25, and flying FPL 0 | 10 and 11 |
| CAL 1 to 8 / CAL 7 with the heading input | 15 / 16 |
| SET 1 / 2 / 3 / 4 / 5 / 6 | 3 / 2 (magnetic variation: 13) / 16 / 10 and 11 / 4 / 7a |
| SET 7 / 8 / 9 / 10 / 11 / 12 | 17 / 2 / 14 / 16 / 16 / 3 (the fictitious settings) |
| OTH 1, 2 / 3 / 4, 5 / 6 | 3 / 19b / 6 / 16 |
| Fuel and air data pages of OTH, the OTH page numbers by the configuration | 16 |
| The display's brightness by its photocell, the bus voltage monitor and `Low Bus Voltage` | 16 |
| The airspace alert; the messages of the data base and of RAIM en route | 17 |
| ALT 1, ALT 2 | 14 |
| NRST menu and the nearest lists of airports, VORs, NDBs, intersections and user waypoints / the SUA, FSS and CTR pages | 7a / 7b |
| Direct To page / its ACTIVATE form / its default past the missed approach point and the page that asks how an approach fix is used | 8a / 13 / 19a |
| Leg and OBS mode: the OBS button, the mode field of the status column, NAV 1's CDI scale | 13 |
| Duplicate Waypoint page | 4 |
| The approval of a waypoint: VOR, NDB and INT / airport / user waypoint | 4 / 5 / 6 |
| Ident fields of SET 1, `WPT:` of the Initialization page, `Ref` of INT 2 | 4 |
| Message page | 8b |
| Messages of appendices B and C | with their function; audit in 17 |
| Keyboard input | 4 |
| Navigation outputs the tests fly by / every other output, the RMI, the aircraft's power, the hot-swap switch and the overrides (the NAV/GPS switch is the aircraft's) | 8a / 9 |
| Waypoint and message annunciators / approach annunciators, FCS LOC ENG and the GPS APR switch | 9 / 19a |
| The altitude alert with its tones, its annunciator and its volume output; the Self Test page's barometer field and tones; `Altitude Fail` | 14 |
| Approach modes, their messages and the approach's variation / DME arcs, NAV 4 with an approach, OTH 3's RAIM prediction / SID and STAR | 19a / 19b / 20 |
| Flight plan mirror, EFB route | 21 |
| The unit's own names | 22, or earlier (see the block) |

## Changes to this roadmap

- **2026-12-04:** written. A fresh reader then checked it against the guide index and the KLN 90B's sources. The
  rule for moves along the imports, the two cuts of session 1, the owners of the configuration and of the inputs,
  and several pages and files no block had named came from that check.
- **2026-12-04,** the maintainer's decisions after reading it: KLN 89 bugs are fixed on the side or entered in "Left
  for later" while the roadmap is open; no take-home mode; fast GPS acquisition with a page of fictitious settings
  is in the first release; the identity change is not tied to block 22; no session waits for a check in the sim; the
  review step is not listed, because the session workflow has it; the roadmap is retired after session 23.
- **2026-12-04,** the close of session 1: block 1 done. Against the plan: the `panel.xml` instrument name is the
  unit's own, `KLN89B`, not a borrowed one; the aircraft's power went to session 9; the pulled inner knob never pops a
  pushed page, as on the KLN 90B; the volatile memory cut is a written pattern, applied when the first engine file
  with such state moves.
- **2026-12-04,** the maintainer after session 1: a session's branch is squashed before the merge to about a dozen
  commits, and every cut and move stays a commit of its own ("The commits of a session").
- **2026-12-05,** the close of session 2: block 2 done. Learned:
    - The two revisions of the guide show different software in some figures: Rev 4's new SET 2 and SET 8 figures
      show ORS 01. The rule for deciding is in CLAUDE.md ("The target").
    - The guide shows neither the logo page nor the animation that uncovers it; the trainer and the videos of real
      units do, and they are built from them.
    - The facility initialization need not be awaited at the boot: the facility calls wait for it themselves.
    - The reviewers' mutations that survived had one pattern: a behavior tested only with the default input. A
      behavior needs a test with an input other than the default (a unit other than the default, a zone other than
      UTC, a source other than the default), or a mutation that hard-codes the default survives.
- **2026-12-05,** the close of session 3: block 3 done. Learned:
    - The receiver was the largest move, and the KLN 90B's behavior did not change: its suite stayed green but for
      the places "Against the plan" lists. The receiver is exempt from the core's rules on input ports and engine
      state (the maintainer's decision), and "What holds in every session" says so.
    - `clockOffset` stays: the entry of "Left for later" that said it would be deleted with `BatteryClock` was wrong.
    - The reviewers' mutations that survived were again tests that held the neighbor and not the branch: an option
      passed always instead of by its condition, a flag that no row of the acquisition path was ever checked for,
      an altitude the first update never set. A test needs an input that reaches each branch of the behavior.
    - A bound taken from one seeded run can sit in the low tail of the quantity: the vertical error of the GPS
      altitude read 3.4 m over 600 ticks against a long-run 7.2 m, and a lower bound of 3 m passed by luck. Run the
      quantity long enough to reach its long-run value before bounding it.
- **2026-12-05,** the close of session 4: block 4 done. The search by name is not built, a deliberate departure
  (CLAUDE.md, "The target"), and block 5 lost the search by airport name and city. A KLN 90B test,
  `SuperNav5Page.test.ts`, failed once in a full run during the session and passed alone and in every later run; it is
  #559, filed at the maintainer's request. Learned:
    - The volatile memory pattern for engine state has its first case, `KLNMagvar`'s `MagvarState`, and the KLN 90B
      passes an adapter over its own memory instead of changing it.
    - The reviewers' mutations that survived had a pattern again: a second input while an answer is pending. A late
      answer, a click or CLR during a search, a power-off with a look-up pending, an exit of the approval that must
      leave the type's page alone: the first tests held one input and its result, and the guard against the other
      survived until a test held the answer back (`GatedFacilityClient`). A behavior with an asynchronous answer needs a
      test in which another input comes before the answer. The other survivors were second layers of a guard that no
      test can tell apart from the first, kept on purpose.
- **2026-12-05,** the close of session 5: block 5 done. The airspace search came forward from session 7. The
  maintainer's decisions of the session: the trainer wins over the guide for the remark line, the runways and the
  blank remark, and the KLN 90B follows it for the runways and the blank remark (#566, #567); runways numbered by
  true heading by a derived rule, on the KLN 89 only (#568); what the sim lacks stays blank; heliports are airports
  like any other until session 7 decides for the nearest airports. Learned:
    - The trainer check before the pages paid off: it settled the cells of every page and found three places where
      the trainer and the guide disagree, which the maintainer decided before the pages were built.
    - The reviewers' mutations that survived had the patterns of the sessions before: a second input while an answer
      is pending (an airport change while APT 3's answers are on their way, a page left before its answer), and a
      behavior tested with one input (the sign of the variation and the magnetic bound of the true-heading rule).
      Two bugs of the waypoint pages showed only after a page turn while the other page of the type showed an ident
      without a match: the page tree builds the next page before the page left gives its waypoint back. A page that
      reads the type's state in its constructor needs a test entered that way.
- **2026-12-06,** the close of session 6: block 6 done. #563 came into the session for both units, and #569 was filed
  for the KLN 90B and pinned. The entry on `ReferenceAirportSearch` and user airports was closed: it does not apply to
  the KLN 89. New entries of "Left for later" under sessions 7, 8, 10 and 13, and the calls of the session. Learned:
    - A trainer check reversed a decision taken without one: the maintainer chose to keep the remark of a deleted
      waypoint and took #563 in once the trainer showed that it deletes the remark. What becomes of the data that
      hangs on a deleted thing is worth a trainer check before the design decides it.
    - The tick cost of a list depends on its order as well as on its length: the restore of 500 slots in the order of
      their latitude cost five times what scattered slots cost. A benchmark needs the unfavorable order too.
- **2026-12-06,** the close of session 7a: block 7a done, and block 7b open with the rest of the old block 7. The split
  is the maintainer's exception for this session only, not a rule for later sessions. The three entries of "Left for
  later" under session 7 are done (the scan into the nearest list, the heliports, the unused VOR sessions of
  `NearestUtils`); new entries under sessions 7b, 12 and 13, the untested guards of the session, and its calls.
  Learned:
    - The trainer check of the session already held what the design missed: the design had the list re-sorted at every
      tick, while the check's flight showed the rank jumping 1, 3, 5, 7 at the pace of the search. It was found in the
      build of the continuous nearest. A design that takes a rule from the KLN 90B's code needs it read against every
      observation of the trainer record, not only against the ones it was looking for.
    - The reviewers' mutations that survived had a new main pattern: a guard or a state that holds while another page
      shows. The nearest state of a waypoint that left its list while another page showed, the scan into the list on
      an approval, the one-shot follow of the continuous nearest, the KLN 90B's default re-sort: the first tests looked
      at the page that showed and held its result, and the guard for the page that did not show survived. A state
      that lives in the volatile memory needs a test in which it changes while another page shows.
    - The pattern of the sessions before came back as a race: a second input while an answer is pending. NRST pushes
      the menu over any page, also over a pushed page that waits for an answer and pops itself when it comes, and that
      pop took the menu instead. A page that closes itself from an asynchronous path names itself
      (`MainPage.popPage(page)`). A new input that pushes a page needs a test against every pushed page that waits.
- **2026-12-06,** the close of session 7b: block 7b done, and every choice of the NRST menu leads to its page. The
  maintainer's decisions of the session: SUA 2 blank without the jump (#210), the en-route blocks left out of the SUA
  list, the adaptive radius of its search, and the KLN 90B's #570, #571 and #572 fixed in the session. The entry of
  "Left for later" under session 7b is done; new entries under sessions 12, 13 and 17, the untested paths of the
  session, two candidates for KLN 90B issues, and its calls. Learned:
    - The sim measurement before the design shaped it: the size of a search's answer, not our handling of it, is what
      stalls the sim, and the KLN 90B's capped searches lost areas because the sim cuts in no order of distance. A
      design that searches the navdata needs the answer's size and order measured in the sim first.
    - A rule that reads well can drop real data: the first wording of the en-route rule would have removed US
      terminal sectors with a ceiling stored above ground, and the review found it against an existing test of #523.
      A filter over the sim's data needs a test of the case it must keep, not only of the case it drops.
    - The reviewers' mutations that survived had the patterns of the sessions before: a rule held from one side only
      (the jump threshold, the single search, SUA 1's geometry per area), and the path of a rejected answer (the
      SUA list's rejection, the CTR page's rejected look-up). A fix of a rejection path needs its own test of what
      happens at the next tick, or it may retry every tick.
- **2026-12-06,** the close of session 8a: block 8a done, and block 8b open with the rest of the old block 8. The
  split is the maintainer's exception for block 8 only, not a pattern for later blocks. Of the entries of "Left for
  later" under session 8, the self-test glyph, the arrow on the waypoint pages and the question of a page pushed while
  the cursor is on are done (the Direct To page consumes both knobs); the rest went under session 8b. New entries
  under sessions 8b, 9, 10 and 13, the untested paths of the session, and its calls. Learned:
    - The trainer check before the design held what the plan got wrong: the plan pegged the deviation bar at 35 dot
      columns, the trainer record of 2026-12-04 at 38, and an ETE example of the plan was a rounded display. A number
      a plan takes from the trainer needs the reading it came from, not a summary of it.
    - The reviewers' mutations that survived had a new main pattern: a rule held by a value that both versions of the
      rule produce (a distance that rounds and truncates alike, an ETE of 59.1 s and 58.3 s, a course deviation of
      zero, whose bar is centered whatever its sign). A rounding, a threshold or a sign needs an input on which the
      wrong version differs.
    - The engine moved in cuts and moves without a change of the KLN 90B's behavior, and its suite stayed green with
      only the changes "Against the plan" lists: the cuts by interfaces the KLN 90B already met made each move a
      change of paths.
- **2026-12-07,** the close of session 9: block 9 done. The maintainer's decisions of the session: the identity
  `KLN89`, without the B, for the `panel.xml` name, the storage prefix, the internal events and every LVar, ahead of
  block 22, which keeps only the H events, the names in the sim, the package's files and the panel; no roll steering
  and none of the ARINC 429 LVars; no `AnnunTest`, no brightness LVar ever, no fictional times; the TO/FROM output with
  the real unit's band and a fourth state -1; `L:KLN89_Rs232OutputTransmitted` now. The first release's outputs lost
  the autopilot steering, which the KLN 89 does not have. Every entry of "Left for later" under session 9 is done; new
  entries under sessions 13, 14, 16 and 19 and the untested paths of the session. Learned:
    - The reviewers' mutations that survived were again a rule held from one side: an approach mode in the self test
      and the OBS key event never asserted, a lamp written on the other lamp's port, the poll after the boot, a switch
      of an override while disabled, a transmitter state kept over a disable. Each output needs a test that names its
      port and each of its states, and each override a test of each order of the events around it.
    - A plan's test case that takes a boundary needs its arithmetic checked: a case meant for FROM lay inside the band.
- **2026-12-07,** the close of session 8b: block 8b done, and with it the old block 8. The maintainer's decisions of
  the session: the Direct To survives a power-off shorter than 5 minutes, as on the KLN 90B; the remark limit is
  enforced and its refusal shows both texts; the message model moved to the core; the boot waits for the last active
  waypoint under the Power-On page, and a hung boot fails the self test. The entries of "Left for later" under session
  8b are done but two, which went under sessions 10 and 21 (the region filter of the user waypoints, the V1 string of
  their `icao`); the one-line scratchpad stays a working assumption (`docs/architecture.md`), since no KLN 89 text of
  one line was found. New entries under sessions 10 and 13, the failure system, a look in the sim, the untested paths
  of the session, and its calls. Learned:
    - The reviewers' mutations that survived had a new main pattern: an unpinned condition of asynchronous or guard
      code. A late answer dropped at a page's `destroy()`, the order of two live look-ups, a power-off between a hang
      and the next power-on, the forced page's own timer, a message that left the handler before its page showed, the
      cancel onto a plan leg that disarms: the first tests held the path they were written for, and the condition beside
      it survived, in nearly every task. A guard needs a test in which its condition is false, and one in which the
      event it guards against comes in between.
    - The trainer's program file is a source of texts when its screen cannot show them: the trainer stored remarks far
      past the guide's limit, so neither text of the refusal ever showed, but `Kln89.exe` holds both, and its `OTH 5`
      settled the guide's misprint. Its tables of messages, scratchpad texts and page names are worth a search before a
      design takes a text from the guide or the KLN 90B. They prove that the software has a text, not when it shows it.
    - A design decision can reverse a rule of an earlier session: session 2 learned that the boot need not wait for the
      facility database, and this session made it wait, because the first page after the start-up needs the last active
      waypoint. The documents that stated the old rule were corrected in the close.
- **2026-12-08,** the close of sessions 10 and 11: blocks 10 and 11 done as one session, in one row of the table. The
  maintainer's decisions of the session: the two blocks as one session with a stop point after session 10's part; the
  whole column of FPL 0 with its live values, FPL 0's scroll with the active leg and the ACT pages' scan in the session;
  one flight plan store in the core for both units and no V1 format any more (#575), stored data that does not parse
  wiped with `USER DATA LOST` and, on the KLN 89, `User Data Base Lost`, which is error handling and not the failure
  system (the entry under the failure system was corrected); a hung restore keeps the stored plans; a plan slot that
  does not parse wipes only the plans, as on the KLN 90B. Every entry of "Left for later" under session 10 is done but
  the region filter of the user waypoints, which went on to the session that brings temporary waypoints; new entries
  under sessions 13, 17 and 18 or 20, the untested paths of the session, its open trainer questions and its calls.
  Learned:
    - The trainer check before the design paid off again: it settled the make-room rule (`Fpl Is Full` only when
      waypoint 1 is in use), the cursor's stops and scroll, the column's cells and values, and the look of the page-area
      prompts, which the design could then state, and the plan followed it with few changes.
    - A design that generalizes a layout from one page can be overruled by the figures of the others: the ACT row's
      value and page id were taken from ACT 1 for every page and corrected in the build by figure 4-41 and the video
      of the ACT pages. A layout needs every figure of its pages read, not only the first.
    - The reviewers' mutations that survived had the patterns of the sessions before, now in the list's stateful
      code: a guard held from one side only (the cursor going off and the delete question, the make-room ENT after the
      plan changed beneath it, D-> during the question, a plain `Use?` in Leg mode), and a rule tested with one input
      (a numbered plan where FPL 0 was tested, a hung restore without FPL 0's slot). The reviews also found two real
      KLN 89 bugs, fixed on the side.
    - A cut that unifies three copies of a calculation finds where they disagreed: the D/T pages differed for a leg to
      the same point, and the cut had to choose one rule, which changed one cell of D/T 3. A cut of near-identical code
      needs the copies compared before it, and the difference told to the maintainer.
- **2026-12-08,** outside the sessions:
    - **The unit did not load in the sim** after sessions 10 and 11: Coherent GT could not parse its script, because
      of one `!await` in the flight plan list, and ran nothing of it; the aircraft's tablet and several of its
      avionics stayed dark or in their self tests with it (the maintainer). Found with the debugger (`new Function` over the script in the instrument's page). The line has its
      parentheses, and both units' builds now fail on what the sim's engine cannot parse
      (`klncore/tools/coherentSyntax.mts`; the root CLAUDE.md, Commands).
    - **The LVars have the KLN 90B's names again** (`L:KLN90B_*`), a day after session 9 gave them the unit's own. By
      the code of an aircraft built for the KLN 90B, a unit that has started with the engine running is switched
      off, because the aircraft's startup code toggles the power of a unit whose `L:KLN90B_Power` reads off, and
      the unit cannot be taken out for hot swapping (the maintainer; CLAUDE.md, "Temporary"). Block 22's identity
      change has the LVars again.
    - **The display lost its backdrop:** it draws only what is lit, with a halo from the lit dots and the unlit
      cells (docs/font.md, "The look").
    - Learned: the tests run in Node and the type check knows the language, so neither sees what the sim's own
      engine refuses; only the sim says that, and a check built from its answers keeps it. A name an aircraft
      reads or writes is part of how the unit runs there; the aircraft's own files say what it does with each.
      A cause read from files is a hypothesis until the sim confirms it: the LVars were fixed first, and the unit
      still did not load.
- **2026-12-08,** the close of session 12: block 12 done. The maintainer widened the session to the KLN 90B's #576 and
  #577, so that both units draw their maps on the core's grid of lit pixels, and chose the KLN 89 trainer's label
  placement for both. Both entries of "Left for later" under session 12 are done; new entries under sessions 13 and
  16, a look in the sim, the untested paths of the session, its open trainer question and its calls. Learned:
    - Two probes in the sim before the design decided the drawing in one step: the look of a canvas dot beside the
      font's and the cost of three ways to paint it. A design whose choice turns on what Coherent GT draws or costs
      needs that measured in the sim before it is written, as session 7b found for the navdata.
    - Evidence of one unit can replace a rule the other unit had without any: the KLN 90B's nine label positions were
      designed without a source, and the KLN 89 trainer's corner rule replaced them in both units. Where a rule of the
      KLN 90B has no source, the trainer is worth asking for both.
    - A trainer reading of what was set on SET 1 is the input, not what the unit computed: the trainer's "2 kt" was
      read by the unit as 0 kt. A design takes the unit's own reading of the trainer's state.
    - The reviewers' mutations that survived had the patterns of the sessions before, now in geometry: a rule held
      from one side (AUTO's 2.15 R from below only, the left and right boundary of the label's corner by one column),
      edges held at one of four (the SUA mask, a symbol off the map), and wiring whose effect a periodic redraw caught
      up with within a second (the canvas's paint, a menu choice without its redraw). A geometric rule needs a case on
      each side of each boundary and at every edge, and a path that a periodic tick repairs needs a test that looks
      before the tick.
- **2026-12-09,** the close of session 13: block 13 done. The core's cut gave `KLNMagvar` the OBS variation and an
  overridable variation of a reference, and the CDI scale rule moved to the core; the KLN 90B did not change. The
  maintainer's decisions of the session: the OBS course a stop only while it is not read from the indicator, the
  KLN 90B's lasting rule of `Adj Nav Crs to`, one mode field of the frame, the variation's rules as a subclass, and
  figure 4-128 read as ORS 01. Every entry of "Left for later" under session 13 is done, and the entry of "No session: a
  test" for `KLNMagvar`; new entries under sessions 14 and 19, the untested paths of the session, its open trainer
  questions and its calls. Learned:
    - One field of the frame did most of the block at once: the mode field as a stop in front of every page's fields
      completed the entries of "Left for later" of every page listed there in one change, and the pages the trainer
      showed without it opted out. It changed the walk tests of every page whose walk reached its first field, so a
      feature of the frame needs the walks of all pages read against the trainer, not only the pages it was planned
      for.
    - The builder check of the design asked questions the trainer could answer, and a follow-up the same day answered
      them: the reach of a manual variation (everything but what belongs to a VOR and the runway numbers) gave the
      design its overridable `referenceMagvar`, which the first design did not have. A design that changes a value many
      pages show needs the trainer read on each kind of page, not only on the page that sets it.
    - A harness that stands in for the aircraft has inputs a new behavior starts to read: the flight aircraft drove
      NAV 1 by the GPS, so once the unit read the indicator's course every flight read it, and `GPS Course is` stopped
      in the flights that held it. The flights now name the course they read (`UNREAD_COURSE_PANEL` by default).
    - The reviewers' mutations that survived had the pattern of session 8a, now as a choice between two candidates: a
      test whose two candidates gave the same answer (the leg's own course laid at the press where the indicator's was
      meant, the next leg where the nearest was meant, a DTK near north where a null course reads as 0), and guards
      held from one side (the seam of `referenceMagvar`, the cursor kept on FPL 0 with it off, the leg change after a
      read message, row 3's flash under the cursor). A rule that picks one of two values needs a case where they differ.
- **2026-12-09,** the close of session 14: block 14 done. The core's cuts and moves gave it the tone generator, the
  altitude alert and the MSA grid with its file, and #579 gave both units the alert lamp; VNAV stayed the KLN 89's own
  class. The maintainer's decisions of the session: VNAV's option A, altitude alerting off by default, the lamp for
  both units as #579, `Altitude Fail` built here, and VNAV the KLN 89's own class. Every entry of "Left for later"
  under session 14 is done; new entries under sessions 16, 18 and 19, the failure system, the KLN 90B's wiki, a known
  limit of the generator, the untested paths of the session, its open trainer questions and its calls. The note on
  `AudioGenerator.ts` and `VnavAlert.ts` in "What holds in every session" was corrected: the first was cut and moved,
  the second copied. Learned:
    - A flight that enters its values through the panel finds rules a render test does not: the VNAV flight's first
      route failed `Vnv Alert`, because each click of the vertical speed lays the path again and a rate passed on the
      way used up the arming's alert while ALT 2 showed. A flight test that turns a knob through values needs every
      value it passes checked against the rules that act at each click.
    - An output with two causes needs one writer: the alert lamp is lit by the tones and by the self test, and the
      session ruled before the build that the outputs combine both parts, rather than two places writing one LVar
      that would flicker.
    - The reviews found the pattern of the sessions before, now in the rules whose effect is that nothing happens:
      the guards that lay no path (a groundspeed of 0, equal altitudes, a flagged navigation) had no test, a mutation
      of an altitude off the 100 ft grid survived, and the KLN 90B did not write its new alert LVar dark at the boot
      and at a power change without a pattern. A rule whose effect is that nothing happens needs a test that asserts
      the nothing, with an input that would otherwise act.
- **2026-12-09,** the close of session 15: block 15 done. The core gained the wind, moved from the KLN 90B, the
  density altitude of the standard atmosphere (#580, which changes the released KLN 90B's CAL 1 and OTH 10) and a
  recovery factor for its TAS; the CAL pages are the KLN 89's own classes. The maintainer's decisions of the session: the
  eight page classes, #580 fixed here, what the trainer keeps over a relaunch kept by the unit (CLAUDE.md, "The
  target"), SET 9 checked again and found kept, the variation messages after a power-on fixed, and CAL 7 with a
  heading input left for session 16. No entry of "Left for later" stood under session 15; new entries under sessions
  16, 17 and 18, the untested paths of the session, its open trainer questions and its calls. "What the trainer cannot
  show" now says what a relaunch tells ("Kept data"). Learned:
    - The ruling on a relaunch turned a doubt of every session into a rule: what the trainer keeps, the unit keeps.
      The same day showed its limit: the first check saw SET 9 come back OFF after a metric excursion had spoiled the
      trainer's saved data, and a second, clean check found it kept. A reading of kept state needs a clean run before
      it changes the unit, and a value read after the relaunch, not before the close.
    - "Computed from the value shown" was the rule most mutations survived: a barometer taken from the stored inches
      instead of the whole mB shown, an altitude from the stored feet instead of the meters shown, a CAS from the stored
      knots instead of the kph shown. The first tests used inputs whose shown and stored values gave the same result.
      The pattern of sessions 8a and 13 again, as a pair of units: a rule that picks the shown value needs an input
      where the shown and the stored value differ.
    - The same pattern hid two paths behind the defaults: CAL 8's destination equalled the active waypoint in the first
      tests, and USR 1 moves a user waypoint in place, so the path for one the repository holds as another object was
      never reached. A default needs a test in which it differs from its nearest neighbor.
- **2026-12-10,** the close of session 16: block 16 done. The plan changed in two places: the KLN 90B's fuel computer
  was cut and moved to the core, where the block named only its pages as the start, and **the heading input is tied to
  the air data computer**, which the roadmap had left open as an input of its own (block 2; design of session 9,
  section 2): the KLN 89 takes its heading only inside the air data of its RS-232 input, so the key and the runtime
  override need the air data computer. The maintainer's decisions of the session: the fuel computer in the core, the
  block kept whole, SET 3 to `Data Loader Not Ready`, SET 10's voltage from a SimVar with 0 V as no reading, SET 11's
  photocell `AMBIENT LIGHT SENSOR` with the curve tuned in the sim, OTH 6 in Rev 4's long format, the heading tied to
  the air data computer, and the engine-running fuel on board from the aircraft's fuel. Every entry of "Left for later"
  under session 16 is done; new entries are the calls of the session, a known limit of AUTO and its untested paths.
  "What the trainer cannot show" now names the fuel and air data. Learned:
    - A design's claim about the KLN 90B needs the KLN 90B's code read, not its documents remembered: the design took
      the report of the fuel keys without their computer for the KLN 90B's rule (#360), and the KLN 90B ignores them
      without a word. The rule is the KLN 89's own now, and the design was amended in the build.
    - The plan's literals were wrong twice where they were written from memory or computed by hand (the enum values
      of the fuel type, the minimum of SET 11's step 0); a literal in a plan is taken from the source or computed by
      the formula it names.
    - The reviewers' mutations that survived were again the boundaries and the signs: the groundspeed's threshold and
      its validity, the reserve's wrap, a negative temperature, a wind of 0, a wind in km, the `Tailwind` at a
      difference of 0, the heading's condition. A page that formats a computed value needs a test at each edge of its
      rule and with each sign, not only with the guide's example.
- **2026-12-10,** the close of session 17: block 17 done. The plan changed in three places: the maintainer widened the
  session for the KLN 90B, so the whole airspace alert moved to the core and #583, #582, #573 and #574 were fixed on the
  way, with the data base and RAIM messages moved beside it; the block's jump from the message to the airport's
  frequencies was dropped (#210); and the benchmark failed the bar, so the maintainer had the alert's answer handling
  optimized in the session (Task 17b). The audit table is in block 17; it found five KLN 89 texts that differed from the
  trainer's program and corrected them. Every entry of "Left for later" under session 17 is done; new entries are under
  sessions 19 and 20, with the failure system, the calls of the session and its untested paths, and #584 and #585
  replace #573 and #574 there. "What the trainer cannot show" now names the receiver. Learned:
    - The trainer's program is the best source of a text the screen cannot show: its table has every message with its
      format, and a format such as `%5.5s` or `%u` settles a padding no figure and no reading of the guide can. Five
      texts of earlier sessions were padded, placed or worded by the figures, the guide or analogy, and all five
      differed.
    - A measurement before the design changed the design: the sim's answer stalled the frame in proportion to its
      size, which the stepped circle of #583 answers; a benchmark after the build then found the JavaScript of one
      answer over the bar, which the sim check of the LODs and the budgeted tasks of Task 17b answered. A tick cost is
      measured on the path the sim really takes (here, with the sim's LODs), and the sim is asked which path that is.
    - The reviews' surviving mutations were again the defaults and the guards that a harness never reaches: the
      forced fix that lands before the first calculation, a default that every power-on overwrites, a dedupe of a copy
      that is dropped within a second. Such a path needs a harness that can delay what it waits for, or it is named
      as untested.
- **2026-12-10,** the close of session 18: block 18 done. The plan changed in three places: the review of Task 9 found
  the suffix on ACT row 0 in the trainer's ACT scan, which the plan had left out, and it was built with the ACT letter
  `T` of a terminal fix; the design was corrected four times by the build (the suffix right after the ident, the
  course message after a load, the refusal of an active duplicate when room is needed, a Direct To from ACTV to ARM)
  and once in the documents (APT 8's order, ruling R6); and the core's approach modes run from this session on, so
  that the Direct To's cancel came here from session 19. The maintainer's decisions of the session: `SidStar.ts` to the
  core whole, approaches with a DME arc loaded now, the ESA to the missed approach point, the trip over the whole plan,
  and the modes running without an option. Every entry of "Left for later" under session 18 is done; the temporary
  waypoints' entry moved to session 20; new entries are under session 19, the calls of the session, its open trainer
  questions and its untested paths. Learned:
    - A trainer reading of a change needs its cause found before it becomes a rule: the trainer's `GPS Course is`
      after a load looked like the load's message, until its plan-leg case showed the same 7-degree change of the DTK
      with no fix moved, which a variation explains (R4).
    - A design's sentence about what the core does needs the core read: the design had a Direct To return the mode to
      en route, where the core's `deactivateApproach`, the KLN 90B's and the guide's 5-4 all go to ARM (R9).
    - A spec section that names "a figure or a reading" as its source sends the builder to the trainer's report as well
      as the guide: the suffix on NAV 1 and on ACT row 0 were both in the report's follow-ups, and the second was found
      only by a review.
- **2026-12-10,** the close of session 19a: block 19a done. The maintainer split block 19 at the start of the session
  into 19a (the modes, the lamps, the messages, the variation, the flight tests and the Direct To around an approach)
  and 19b (DME arcs, NAV 4's approach drawing, OTH 3), so the table has both rows and each a block. The plan changed in
  three places: the load did not arm the course message, so the event `approachLoaded` was built; the rule of a
  barometer sent by an air data computer became one function; and the Direct To default got the suffix of its copy, a
  fix on the side from the trainer (R6). The design was corrected once (`Press GPS APR for NAV`: B-5 writes `for` like
  the program). The audit table of block 17 marks the rows of the session built; `No` / `Intcpt` waits for 19b. What
  design section 13 gave 19a of "Left for later" under session 19 is done; the rest is under session 19b, with OTH 3
  named by a message; new entries are the calls of the session and its untested paths. Learned:
    - A design that rests on the sim's navdata asks the sim first: the airports' own variation looked like the
      published one of 4-47, and the sim check found it 0, sign-flipped or old at more than half of 44 airports, which
      changed the design before a line was built.
    - A flight that checks a mode one calculation after a press checks the controller, not the press: the controller
      arms within 30 NM by itself and hid a wrong mode after OBS in ACTV, and a retry restored at an arbitrary moment
      hid a wrong period. Check a state at once and again after a calculation, and time a retry from the check it
      follows.
- **2026-12-11,** the close of session 19b: block 19b done. The plan changed in four places: NAV 4's drawing context
  is built again at a change of the range, without which every arc was its chord; `ARC`'s radial reads `000` at north,
  where the plan had `360` (R4); OTH 3's refusal of an unknown ident shares the scratchpad of the dates, renamed
  `INVALID_ENTRY_MESSAGE`; and the flights start on the 020 radial, because the arc cannot be flown from its start
  (#591). The block's line that the guide's figures show suffixes on NAV 4's labels was wrong and is corrected (the
  trainer). The audit table of block 17 marks `No` / `Intcpt` built and has OTH 3's `No RAIM Function` as not built.
  Every entry of "Left for later" under session 19b is done; new entries are the calls of the session, its open trainer
  questions and its untested paths. Two bugs of the core went to GitHub, #590 and #591, each with a pin; #589 was filed
  and fixed in the session. Learned:
    - A check the design asked for, the engine's TO/FROM on a long arc, found #590, and a flight's starting point on the
      guide's picture found #591: the published arc is a case no test had flown. When a flight has to move to pass,
      the reason becomes an issue and a pin first, and the flight's comment names it.
    - A premise of the plan about a format needs the code read: the plan took `360` for the north radial from the
      entry's name, which `roundBearing` gives as `000` by design (#263).
    - A mutation of a map is judged by the pixels it changes: the context rebuilt by the map's range lit the same
      pixels as by the projection's, so it is named equivalent with its reason, not taken for a pass.
- **2026-12-11,** the close of session 20: block 20 done. The session had no cut and no move, and nothing of the core
  or the KLN 90B changed. The plan changed in three places: ruling R7 corrected its line on an en route entry at 35
  waypoints; the room flow of a load and the room page's rows became bases the approach's load shares, with the bus
  event renamed `procedureLoaded`; and the reviews added APT 7's check of the screen to its guard of a late answer and
  limited a STAR's step back to an approach to its own airport. The KLN 89 differs from the KLN 90B where the trainer
  showed it: an approach in FPL 0 stands for a STAR's missing airport. The placeholder pages are gone with APT 7, so
  block 23's "What should be gone" has none left to find. The audit table of block 17 marks `XXXXX Deleted` / `From
  FPL 0` built for SIDs and STARs and `Turn Anticipation is` / `disabled for XXXXX` not built, the maintainer's
  decision. The temporary waypoints' entry moved to session 21; the entry of `Turn Anticipation is` is done; new
  entries are the calls of the session, its open trainer questions and its untested paths. #592 was filed for the
  last row of a procedure. Learned:
    - A case the trainer crashes on stays open: the maintainer took the KLN 90B's behavior as the working rule and
      filed the question for a pilot with a real unit (#592), rather than building either answer as a fact.
    - A follow-up on a narrow case changed a rule: every earlier load had the STAR's airport in FPL 0 or asked for it,
      and only the run with an approach but no airport showed the approach standing for it (G1), where the KLN 90B
      differs. A rule read from a few runs names the cases it did not see (an approach to another airport) as calls.
    - A guard of a late answer is judged against everything that can change while it waits: APT 7's checked the page,
      the airport and the top page, and the review found the screen of the same page missing.
- **2026-12-12,** the close of session 21: block 21 done. The session moved six classes of the KLN 90B to the core, five of
  them cut first, with its ident generator and its EFB test support, each cut and each move a commit of its own, and the
  KLN 90B's tests pass unchanged but for the harness's re-export. The plan changed in two places: the watch of the mode
  went (ruling of Task 11), and the preload of the waypoint pages waits for the power event, a fix on the side that the
  deleter's wiring needed. The design got one as-built note (section 5.2, when the planner is written). Both entries of
  "Left for later" under session 21 are done; new entries are the calls of the session. Learned:
    - A mutation that the whole suite survives can say that the design's premise is wrong, not the tests: the watch of
      the mode stayed green when removed because the engine already publishes the event it waited for, and a test that
      reads the planner right after the press, without a calculation, is what holds the behavior.
    - A new subscriber of the power event is checked against what the callbacks before the event read: the deleter ran
      after a preload that had already found the waypoint it deleted, the KLN 90B's old hazard of
      `afterPowerEvent`.
    - A pre-flight scan of the plan against its own Global Constraints found two move steps that edited comments, which
      a move may not; checking the plan before the build is cheaper than a squash that loses a rename.
- **2026-12-12, session 22:** done without the identity change, which is issue #595: the first version of the KLN 89
  keeps the KLN 90B's identity (the maintainer). The session took #578 in both units instead (the `panel.xml` keys
  `LVarPrefix` and `FlightPlannerId`), added the sample `kln89/cfg/panel.xml`, rewrote the README for visitors, and
  cut the CLAUDE.md files down to their rules, with reference files for the rest (block 22 names them). No developer
  documentation, by the maintainer's word. Of "Left for later", the repository's bus topic went into #595 and the bulk
  `addAll` stays for the final review. Learned:
    - A sample file needs a test that changes each of its keys in the sample's own text: the first sample listed the
      keys of computers that were not interfaced, which the unit reports as problems, and only the test said so.
    - A constant that becomes a value read at boot moves the first write of whatever was built before the parse:
      `Hardware` wrote its LVar in its constructor, before `panel.xml` was read.
