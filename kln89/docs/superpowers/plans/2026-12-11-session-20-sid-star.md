# Session 20 of the KLN 89: SID and STAR — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a SID or a STAR can be selected on APT 7 or ACT 7 of the KLN 89B, loads into FPL 0 under a header of its own
with `.` rows whose waypoints can be added and deleted, is changed and deleted from its header, and is flown with an
en route part and an approach from end to end.

**Architecture:** no cut and no move: the core's `SidStar` converts the procedures and `procedureAirportIndex` and
`roomSteps` place them. The KLN 89 gets its APT 7 (the last placeholder slot, after which the placeholder mechanism
goes), SID/STAR step pages over a base split out of the approach's steps (approach A of the design), a load function of
its own beside `ApproachLoad.ts` sharing its helpers, and an FPL 0 list whose headers and separators follow the leg
type.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent JSX), Vitest (unit, render, flight stages).

**Spec:** [kln89/docs/superpowers/specs/2026-12-11-session-20-sid-star-design.md](../specs/2026-12-11-session-20-sid-star-design.md).
The screens and their cells are in `docs/kln89-trainer-data/2026-12-11/report-session-20-star.md` (sections 1 to 11,
F1 to F8, G1 to G3) and, for the approach's steps the SID/STAR steps mirror, `docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md`
section 5. Every expected text and cell in a test is a literal from there or from the design, never computed by the
code under test.

## Global Constraints

- Read the root `CLAUDE.md`, `kln89/CLAUDE.md` and `klncore/CLAUDE.md` before the first task; their rules hold for every
  task (DOM changes only in display ticks, one element per cell, `\u` escapes for special glyphs, American English,
  no counts in prose for things that grow).
- Branch `kln89-session-20`. Never `git push`. One commit per task unless a task says otherwise.
- After every task: `npm run typecheck` and `npm test -w kln89`. The core and the KLN 90B are not touched; if a task
  must touch the core, stop and report: that needs a cut-and-move commit of its own (root CLAUDE.md) and the
  controller's ruling. Before the last commit of the session also `npm test -w klncore`, `npm test -w kln90b` and
  `npm run build`.
- In the KLN 89 a bare page number is its guide's (`5-33`). Cite this session's trainer check as "the trainer,
  2026-12-11" with its section (`F5`, `G1`).
- No copied guide text anywhere. The unit's texts are the trainer program's, verbatim: `SID`, `STAR`, `No SID/STAR`,
  `In Data Base`, `For This Airport` (rows `   No SID/STAR  `, `  In Data Base  `, `For This Airport`), `Runway`,
  `Trans`, `Waypts`, `ADD TO FPL 0?`, `Replace Existing`, `APPROVE?`, `Add STAR And`, `Add SID  And` (rows
  `   Add STAR And `, `   Add SID  And `), `Airport to Fpl 0`, `CHANGE SID?`, `CHANGE STAR?`, `DELETE SID?`,
  `DELETE STAR?`, the room question's texts of session 18, the messages `['%-5.5s Deleted', 'From FPL 0']` and
  `['Redundant WPTs In FPL', 'Edit Enroute WPTs', 'As Necessary']`, the scratchpads `['D Base', 'Expire']`,
  `['Fpl Is', 'Full']`, `['Invald', 'Add']`, `['Invald', 'Del']`, `['No', 'Intcpt']`. Not built: `Turn Anticipation
  is` / `disabled for` and a `NONE` choice (design section 2).
- **Deleting a procedure's last row takes its header with it** (the KLN 90B's behavior, the maintainer's ruling until
  #592 is answered); cite #592 where the code relies on it.
- KLN 89 bugs found on the way: fix when cheap, else enter in the roadmap's "Known bugs". A KLN 90B bug: a GitHub
  issue per the root CLAUDE.md, not a fix.

## Review Focus

1. **A procedure whose conversion keeps no waypoint** (every leg a heading or altitude leg the unit drops): the preview
   shows no waypoint rows, ENT on `ADD TO FPL 0?` loads nothing and changes nothing (no header without legs can come
   into FPL 0). Test in Task 3.
2. **A load whose adjacent duplicate is the active waypoint of a pilot's Direct To**: the Direct To moves to the
   procedure's copy by the core's rules (#544), the message posts, and the course message is armed as after an
   approach load. Test in Task 4.
3. **`CHANGE SID?` when the airport's list no longer names the loaded SID** (another navdata name): APT 7 opens on the SID
   screen with the cursor on the first SID, no error. Test in Task 5.
4. **A power-off of more than 5 minutes with a SID, a STAR and an approach, waypoints inserted into the STAR**: every
   procedure row goes, the inserted ones too, the en route waypoints stay, no header is left. Test in Task 5.
5. **An entry into a STAR row of an FPL 0 at 35 waypoints with fewer than 20 en route**, and an en route entry in front
   of a STAR header at 20 en route: each asks the room question its type needs, and a keyboard key starts the same
   entry as the inner knob. Test in Task 6.

---

### Task 1: The names and the SID/STAR fixture

**Files:**
- Modify: `kln89/src/data/navdata/ApproachTexts.ts`, `kln89/test/unit/data/navdata/ApproachTexts.test.ts`
- Create: `kln89/test/harness/sidStars.ts`, `kln89/test/unit/harness/sidStars.test.ts`

**Interfaces:**
- Produces: `KLN89B_PROCEDURE_NAMES.procedureName(proc, type)` = the name cut to six and right-aligned in six cells,
  `-SID` or `-STAR` (`'TRUDO1-STAR'`, `'  AQN4-STAR'`, `'PORTE9-SID'`); `sidStarSelectionHeader(displayName: string,
  airport: AirportFacility): string`, 16 cells for row 0 of a step from cell 7: the name padded to 12, the airport's
  ident padded to 4 (`'TRUDO1-STAR KMKE'`, `'PORTE9-SID  KSFO'`).
- Produces: `sidStarWorld()` in `test/harness/sidStars.ts`: `approachWorld()`'s facilities and airports plus, as
  `withProcedures` copies that keep each airport's approaches:
    - **KMKE** arrivals `TRUDO1`, the trainer's: runways 01L (`TRUDO VEENA MATRU BUKKI CAPPY`), 07R (`TRUDO VEENA
      BONOT TEELS`), 19R and 25L, each a route of its own, no transition; and a STAR with two transitions and no runway
      legs, one of whose legs is a DME arc around a VOR of the world (`Leg.AF`).
    - **KUGN** departures: a SID with runways 05 and 23 of different routes and two transitions; a SID with one runway
      and one transition (both steps skipped), whose route has a fly-over fix (`Leg.TF(fix, 0, true)`); and arrivals: one
      STAR, so that KUGN has both types (`APT+7`).
    - **KMKE** departures: a SID with the runway transitions 01L and 01R of the same legs and 19L and 19R of the same
      legs (`RW01B`, `RW19B`), the airport's runways designated for it.
    - A SID or STAR whose every leg is a `CA` or `VM` (Review Focus 1). **KNOA** without SIDs and STARs.
  It exports its airports and every fix by name (`world.kmke`, `world.trudo`, ...). Fresh objects on every call; not
  added to `testDatabase()`.
- Produces: `sidStarLegs(props, airport, name, type: KLNLegType.SID | KLNLegType.STAR, runway: string | null,
  transition: string | null): Promise<KLNFlightplanLeg[]>` (the core's `getKLNProcedureLegList`, as `approachLegs`).

- [ ] **Step 1: Write the failing tests.** `ApproachTexts.test.ts`: `procedureName` gives `'TRUDO1-STAR'`,
      `'PORTE9-SID'`, `'  AQN4-STAR'` (a four-letter name right-aligned in six cells), and a seven-letter name cut to
      six; `sidStarSelectionHeader('TRUDO1-STAR', kmke)` is
      `'TRUDO1-STAR KMKE'`, of `'PORTE9-SID'` and KSFO `'PORTE9-SID  KSFO'`. `sidStars.test.ts`: `sidStarLegs` of TRUDO1
      RW01L gives the idents `['TRUDO', 'VEENA', 'MATRU', 'BUKKI', 'CAPPY']` (`identsOf`), RW07R `['TRUDO', 'VEENA',
      'BONOT', 'TEELS']`; `props.sidstar.getRunwayChoices` of the KMKE SID names `['RW01B', 'RW19B']`; the all-heading
      procedure converts to `[]`; `SidStar.isProcedureRecognized` holds for every procedure of the world.
- [ ] **Step 2:** `npx vitest run test/unit/data/navdata/ApproachTexts.test.ts test/unit/harness/sidStars.test.ts`
      (in `kln89/`) — fails.
- [ ] **Step 3:** Change `procedureName`, add `sidStarSelectionHeader`, write the fixture and `sidStarLegs`.
- [ ] **Step 4:** The two files pass, and `npm test -w kln89` is green (no test reads `procedureName` yet).
- [ ] **Step 5:** Commit `The KLN 89's SID and STAR names and its SID/STAR test world`.

### Task 2: APT 7 and ACT 7, and the placeholder mechanism gone

**Files:**
- Create: `kln89/src/pages/Apt7Page.tsx`, `kln89/test/render/pages/Apt7Page.test.ts`
- Modify: `kln89/src/pages/AptPage.tsx` (drop the placeholder export `Apt7Page`), `kln89/src/pages/PageTrees.ts`,
  `kln89/src/pages/ActPage.tsx`, `kln89/test/harness/pages.ts`
- Delete: `kln89/src/pages/PlaceholderPage.tsx`
- Modify tests: `kln89/test/render/Cursor.test.ts`, `kln89/test/render/PageStacks.test.ts`,
  `kln89/test/render/PageSelection.test.ts`, `kln89/test/unit/pages/PageTrees.test.ts`,
  `kln89/test/render/pages/ActPage.test.ts`, and any test that walks the APT or ACT pages through APT 7

**Interfaces:**
- Consumes: Task 1's fixture.
- Produces: `class Apt7Page extends AptPage` with `pageNumber = 7`, `numPages` 2 while the airport has recognized SIDs
  and STARs (screen 0 the SIDs, screen 1 the STARs), else 1; `procedureType(): KLNLegType.SID | KLNLegType.STAR` of the
  screen shown; constructor `(props, approval: AirportFacility | null = null, act: ActContext | null = null)`;
  `static showForChange(props: PageProps, airport: AirportFacility, procedureName: string, type: KLNLegType.SID |
  KLNLegType.STAR): void` (Task 5 calls it; build it here, as `Apt8Page.showForChange`: the airport made the APT type's
  waypoint, the screen of the type, the cursor on the procedure of that navdata name or on the first, no `D Base`).
  ENT on a procedure calls `startSidStarSteps` (Task 3); until Task 3 the entry's `enter` does nothing.
- Produces (harness): `PlaceholderTestPage` in `test/harness/pages.ts`: the deleted placeholder's rows and its one
  `CyclicField` (`>Not built yet` / `>Session 20`), shown by `showTestPage`, for the generic cursor tests.

- [ ] **Step 1: Write the failing render tests** (`Apt7Page.test.ts`), cells from the trainer's sections 1, 2 and F1:
    - KMKE (one type): row 0 `' KMKE  ' ... 'STAR'` in cells 18-21, row 1 `'1 TRUDO1'` with `1` in cell 8 and the name
      from 10, the page id `APT 7`; with ten or more procedures the number in cells 7-8 and the last pinned on row 3.
    - KUGN (both types): the SID screen first, the STAR screen after the pushed inner knob, both `APT+7`; the inner knob
      on the STAR screen goes on to APT 8.
    - KNOA: rows 1-3 `'   No SID/STAR  '`, `'  In Data Base  '`, `'For This Airport'`, CRSR on the ident, the outer knob
      clockwise stops on the ident's last cell; an ident without a match `No Matching` / `Waypoint`.
    - CRSR: the cursor on the first name (mask `U` over cells 10-15 only), `D Base` / `Expire` in the scratchpad with
      an expired data base (also on KNOA), not with a current one; the outer knob counter-clockwise through the ident's
      cells to `Leg`; the inner knob and CLR change nothing.
    - ACT 7 (KMKE active in FPL 0): row 0 the arrow in cell 7, the plan's number in 9, `KMKE` from 11, `STAR` in 18-21;
      counter-clockwise from the name straight to `Leg`; on an approach unit ACT 8 follows it.
    - On a unit approved en route and on a VFR unit APT 7 is in the tree.
    - `showForChange` opens on the STAR screen of KUGN with the cursor on the named STAR, and on the first one for a
      name the list lacks (Review Focus 3's page half).
- [ ] **Step 2:** run them — fail.
- [ ] **Step 3: Implement** `Apt7Page` over `AptPage` after `Apt8Page`'s pattern (a `PinnedList<Procedure>` of the
      screen's type, `SidStar.isProcedureRecognized`, sorted alphabetically by name: a call of the design, section 5.2;
      `actValue` gives `'  SID  '` / `'  STAR '` so that the word stands in cells 18-21; `cursorPressed` as `Apt8Page`'s
      with `D Base`). Remove `placeholderPage`, `PlaceholderPage.tsx` and the `[number, session]` slot form of
      `PageTrees.ts` (every slot is a page now); `ActPage`'s `APT_PAGES` builds `new Apt7Page(props, null, act)`.
- [ ] **Step 4: Move the generic tests.** The placeholder tests of `Cursor.test.ts` and `PageStacks.test.ts` keep their
      assertions on the field and show `PlaceholderTestPage` by `showTestPage` in place of the knob walk to APT 7; their
      page-id assertions take the test page's id. `PageSelection.test.ts`'s "shows the placeholder on APT 7" becomes "shows
      APT 7" with Apt7Page's rows; `PageTrees.test.ts` drops its placeholder sessions and holds APT 7 as `Apt7Page`.
- [ ] **Step 5:** `npm run typecheck && npm test -w kln89` — green.
- [ ] **Step 6:** Commit `APT 7 and ACT 7 of the KLN 89, the last placeholder slot, with the placeholder mechanism removed`.

### Task 3: The SID and STAR steps

**Files:**
- Create: `kln89/src/pages/ProcedureStepPage.tsx`, `kln89/src/pages/SidStarSteps.tsx`,
  `kln89/test/render/pages/SidStarSteps.test.ts`
- Modify: `kln89/src/pages/ApproachSteps.tsx` (its base split), `kln89/src/pages/Apt7Page.tsx` (ENT),
  `kln89/test/harness/sidStars.ts` (panel helper)

**Interfaces:**
- Produces: `abstract class ProcedureStepPage extends FourLinePage` (protected constructor `(props, mainPage,
  pageType: 'APT' | 'ACT')`; `stillShown(): boolean`; `clear()` pops; `hasModeStop()` false; `destroy()` ends
  `stillShown`). `ApproachStepPage` extends it with `pageNumber = 8` and its header row, unchanged in behavior (every
  approach test passes unchanged).
- Produces: `interface SidStarSelection { airport: AirportFacility; proc: Procedure; type: KLNLegType.SID |
  KLNLegType.STAR; pageType: 'APT' | 'ACT' }`; `startSidStarSteps(props, mainPage, selection, stillShown: () => boolean):
  Promise<void>`; the classes `SidStarRunwayPage`, `SidStarTransitionPage`, `SidStarPreviewPage` over an abstract
  `SidStarStepPage extends ProcedureStepPage` (`pageNumber = 7`, row 0 the 16 cells of `sidStarSelectionHeader` from
  cell 7). `SidStarPreviewPage`'s ENT on `ADD TO FPL 0?` calls
  `addSidStar(props, mainPage, selection, legs)` (Task 4); until Task 4 it does nothing.
- Produces (harness): `loadSidStarByPanel(unit, airport, type, number: number, runwayNumber?: number,
  transitionNumber?: number): Promise<void>`: APT 7 of the airport on the type's screen, CRSR, the outer knob to the
  procedure, ENT, the runway or transition step when it shows (in the type's order), ENT on `ADD TO FPL 0?`, ENT on a
  replace or airport question; a room question stays for the test.

- [ ] **Step 1: Write the failing render tests** (`SidStarSteps.test.ts`), cells from the trainer's section 11 and F5:
    - TRUDO1: ENT gives the runway step, row 0 `TRUDO1-STAR KMKE` from cell 7, row 1 `Runway` in 8, `1` in 15, `RW01L`
      from 17 (underlined 17-21), rows 2-3 `2 RW07R` and `4 RW25L`; the outer knob to entry 3 shows `RW19R`; ENT on
      RW07R gives the preview, row 1 `Waypts` in 8, `1 TRUDO`, row 2 `4 TEELS`, row 3 `ADD TO FPL 0?` from cell 9 with
      the cursor; the outer knob counter-clockwise onto the waypoints from the last.
    - CLR on the preview returns to the runway step with the cursor on RW07R; CLR again to APT 7 on TRUDO1; ENT on TRUDO1
      again opens at RW01L.
    - The KUGN SID of two runways and two transitions: the runway step first, then `Trans` in 8 and the transitions,
      then the preview; the STAR with two transitions: the transition step first, no runway step.
    - The KMKE SID: the runway step lists `RW01B`, `RW19B`.
    - The SID of one runway and one transition goes from ENT straight to the preview.
    - The procedure with no waypoints: the preview's rows 1 and 2 blank, ENT on `ADD TO FPL 0?` changes nothing
      (Review Focus 1; assert FPL 0 unchanged after Task 4 too).
    - ACT 7 runs the same steps under the page id `ACT 7`.
    - A late conversion answer after the page was left pushes nothing.
- [ ] **Step 2:** run them — fail.
- [ ] **Step 3: Implement** the split base and the steps: the order SID runway, transition, preview and STAR
      transition, runway, preview (5-30 to 5-32); a step with one choice or none skipped (`getRunwayChoices`, loading
      the entry's first runway; one transition taken); `PinnedList` for both lists (3 rows, the last pinned, `passesBefore`
      and `passesAfter` false, `entersAt: 'first'`) and the preview (2 rows, as `ApproachPreviewPage`); the conversion
      `getKLNProcedureLegList` once per ENT, dropped when `stillShown()` is false. `Apt7Page`'s ENT starts the steps.
- [ ] **Step 4:** `npm run typecheck && npm test -w kln89` — green, the approach's step tests unchanged.
- [ ] **Step 5:** Commit `The KLN 89's SID and STAR steps over a base shared with the approach's`.

### Task 4: The load and its questions

**Files:**
- Create: `kln89/src/data/ProcedureLoad.ts`, `kln89/src/pages/SidStarQuestions.tsx`,
  `kln89/test/render/SidStarLoad.test.ts`, `kln89/test/unit/data/ProcedureLoad.test.ts`
- Modify: `kln89/src/data/ApproachLoad.ts` (shared helpers, the event renamed), `kln89/src/data/CourseMessage.ts`,
  `kln89/src/pages/SidStarSteps.tsx`, the tests that name `approachLoaded`

**Interfaces:**
- Produces in `data/ProcedureLoad.ts`: `interface ProcedureLoadEvents { procedureLoaded: boolean }` (replaces
  `ApproachLoadEvents.approachLoaded`; `loadApproach` and `loadSidStar` both publish it, `CourseMessage` subscribes to
  it); `adjacentDuplicate(kept: KLNFlightplanLeg[], insertAt: number, legs: KLNFlightplanLeg[]): number | null` (the en
  route leg right before `insertAt` with the ICAO of `legs[0]`); `postLoadMessages(props, deletedIdent: string | null,
  redundant: boolean): void`; `interface SidStarLoadPlan { insertAt: number; addAirport: 'start' | 'end' | null;
  adjacentDuplicate: number | null; deleteFront: number; redundant: boolean }` (indices in FPL 0 without the old
  procedure of the type); `planSidStarLoad(fpl0, active, airport, type, legs): SidStarLoadPlan | null` (null: `Fpl Is
  Full`); `loadSidStar(props, type, airport, legs, plan): void` (one batch in `try`/`finally`).
- Produces in `pages/SidStarQuestions.tsx`: `SidStarReplacePage`, `SidStarAirportPage` (over `SidStarStepPage`) and
  `SidStarMakeRoomPage` (over `MakeRoomQuestionPage`), and `addSidStar(props, mainPage, selection, legs): void`.
- The placement (design 7.1), on `kept` = FPL 0's legs without the type:
    - STAR: the airport's last occurrence (`procedureAirportIndex(kept, airport, STAR)`), stepped back over the approach
      legs right before it; else the first leg of an approach in `kept` whose `parentFacility` is the airport (no
      question, no airport added, G1); else `insertAt = kept.length`, `addAirport = 'end'` (the STAR, then the airport).
    - SID: right after the airport's first occurrence; else `addAirport = 'start'`, the airport at 0 and the SID after it.
    - The adjacent duplicate on `kept` before the airport is added; `redundant` by `SidStar.hasDuplicates` over the
      remaining en route legs; the room by `roomSteps(remaining, active, addAirport ? 1 : 0, legs.length, airport)`.
- The questions' order (design 6.5): `SidStarReplacePage` while FPL 0 holds a procedure of the type (rows `Replace
  Existing` in 7-22, `SID` or `STAR` from cell 13, `APPROVE?` in 11-18); then `SidStarAirportPage` when `addAirport` is
  not null (`   Add STAR And ` / `   Add SID  And ` from cell 7, `Airport to Fpl 0`, `APPROVE?`); then the room question
  when `deleteFront` > 0; each plans again at its ENT (ruling R7 of session 18). CLR on the replace or airport question
  returns to the preview on `ADD TO FPL 0?`; CLR on the room question shows FPL 0 unchanged. A load shows FPL 0 with the
  cursor off (`mainPage.showFirstPage('FPL')`).

- [ ] **Step 1: Write the failing tests.** `ProcedureLoad.test.ts` (unit, over `fakeNav` or plain `Flightplan`s) and
      `SidStarLoad.test.ts` (render, by `loadSidStarByPanel`), each FPL 0 literal from the trainer's F2 to F5 and G1 to G3:
    - `ADAME BAE` + TRUDO1: the airport question cells (`Add` in 10, `STAR` in 14, `And` in 19; `Airport` in 7, `0` in
      22; `APPROVE?` 11-18), ENT gives `ADAME BAE [TRUDO1-STAR TRUDO..CAPPY] KMKE`, CLR returns to `ADD TO FPL 0?`; an
      empty FPL 0 asks too and gives `[STAR] KMKE`.
    - `BAE TRUDO KMKE`: TRUDO deleted, the message `['TRUDO Deleted', 'From FPL 0']`; `BAE TRUDO` + the question: the
      same; `BAE CAPPY KMKE` and `TRUDO BAE KMKE`: kept, `Redundant WPTs In FPL`.
    - KMKE with `NDB 01L` loaded first, then TRUDO1: the STAR in front of the approach's header, no question; the other
      order: the approach after the STAR, in front of KMKE.
    - `ADAME BAE [NDB 01L ...]` without KMKE + TRUDO1: no question, `ADAME BAE [STAR] [approach]`, no KMKE added, no
      message; `BAE TRUDO [approach]` + TRUDO1: TRUDO deleted with its message.
    - The replace question (cells of F5), asked for the same STAR and runway; ENT with RW07R drops a waypoint inserted
      into the old STAR (insert it with the core's `insertLeg` as a STAR leg); CLR keeps the old.
    - A SID after the first occurrence of its airport (`KUGN BAE KUGN`); a SID to an airport not in FPL 0: the
      question, then `KUGN [SID] ...` at the start.
    - The room: a STAR onto a plan of 35 asks `Delete n Wpts` with the count of legs; a SID whose airport is waypoint 1
      of a full plan answers `Fpl Is` / `Full`; a pilot's Direct To to an active adjacent duplicate moves to the STAR's
      copy and the course message is armed (Review Focus 2).
- [ ] **Step 2:** run them — fail.
- [ ] **Step 3: Implement** `ProcedureLoad.ts` (move `ApproachLoad.ts`'s duplicate and message code into the shared
      helpers; `ApproachLoad.ts` keeps its plan and load and imports them), the question pages and `addSidStar`; rename
      the event and its subscriber.
- [ ] **Step 4:** `npm run typecheck && npm test -w kln89` — green, the approach's load tests unchanged but for the
      event's name.
- [ ] **Step 5:** Commit `The KLN 89 loads a SID or a STAR into FPL 0, with the replace, airport and room questions`.

### Task 5: FPL 0 with SID, STAR and approach headers

**Files:**
- Modify: `kln89/src/controls/FlightplanView.ts`, `kln89/src/controls/FlightplanList.tsx`,
  `kln89/src/controls/FlightplanRow.tsx` (comments), `kln89/src/pages/FplPage.tsx`
- Test: `kln89/test/render/pages/FplSidStar.test.ts`, `kln89/test/unit/controls/FlightplanView.test.ts`,
  `kln89/test/render/PowerCycle.test.ts`

**Interfaces:**
- Produces in `FlightplanView.ts`: `HEADER_APP = -4` (the old `HEADER`), `HEADER_SID = -6`, `HEADER_STAR = -7` (`-5`
  stays `FENCE`); `isHeader(item: number): boolean`; `headerType(item: number): KLNLegType`; `headerItem(type:
  KLNLegType): number`. Every use of `HEADER` takes `isHeader`.
- Produces in `FlightplanList.tsx`: `FlightplanListOptions.onChangeProcedure?: (airport: AirportFacility, procedure:
  ProcedureInformation, type: KLNLegType) => void` in place of `onChangeApproach`; `FplPage` maps `APP` to
  `Apt8Page.showForChange` and `SID`/`STAR` to `Apt7Page.showForChange`.
- The rules (design 8.1, 8.2): a header item in front of the first leg of each procedure (a leg whose type is not
  `USER` and differs from the leg before); the separator `.` on a SID or STAR row (`setWaypointCells`); the header text
  of a SID or STAR its `procedure.displayName` padded to 15 from cell 8; under the cursor `CHANGE SID?` / `CHANGE
  STAR?` / `CHANGE APPR?`, CLR toggling `DELETE ...?`; ENT on `DELETE ...?` removes that type, the cursor on the row
  that followed; the inner knob on any header opens an en route entry in front of the procedure's first leg; the
  leg-from symbol of #239 on the header of the procedure whose first leg is active.

- [ ] **Step 1: Write the failing tests** (`FplSidStar.test.ts`, cells from the trainer's section 7, F4, F6, F7; and
      the view's unit tests for three headers):
    - FPL 0 `KUGN [SID] BAE [TRUDO1-STAR TRUDO..CAPPY] [NDB 01L ...] KMKE`: the rows, `1:KUGN`, the SID header from
      cell 8, `2.` rows, the STAR header `TRUDO1-STAR` from cell 8, `nn.TRUDO`, the approach rows as in session 18, the
      numbers running on.
    - The cursor's stops include each header; `CHANGE STAR?` (`CHANGE` in 8, `STAR?` 15-19, underline 8-22, the whole
      field dark on the dark tick); CLR `DELETE STAR?`, CLR back; ENT on `DELETE STAR?` removes the STAR and its
      inserted row, KMKE stays, the cursor on `KMKE`'s row, no message.
    - ENT on `CHANGE STAR?` shows APT 7 of KMKE (`APT 7` once the cursor is off) with the cursor on TRUDO1 and no `D
      Base`; `CHANGE SID?` the SID screen of KUGN (`APT+7`); `CHANGE APPR?` still APT 8.
    - The inner knob on the STAR's header opens an en route `:` entry in front of it.
    - The `#239` mark on the STAR's header with its first leg active and the from row scrolled away.
    - The power-off of more than 5 minutes with all three and an inserted STAR row (Review Focus 4): only the en route
      waypoints stay (`PowerCycle.test.ts`).
- [ ] **Step 2:** run them — fail.
- [ ] **Step 3: Implement** the header items, the separators, the texts and `onChangeProcedure`.
- [ ] **Step 4:** `npm run typecheck && npm test -w kln89` — green, `FplApproach.test.ts` unchanged.
- [ ] **Step 5:** Commit `FPL 0 of the KLN 89 shows a SID's and a STAR's header and rows, changed and deleted from the header`.

### Task 6: Editing a SID or STAR in FPL 0

**Files:**
- Modify: `kln89/src/controls/FlightplanList.tsx`, `kln89/src/pages/Nav4Page.tsx` (only if its scan field limits
  `MOVE?` to an approach: it checks `arcData` alone today, so a test may be all it needs)
- Test: `kln89/test/render/pages/FplSidStar.test.ts`, `kln89/test/render/pages/Nav4Page.test.ts`

**Interfaces:**
- Consumes: Task 5's headers.
- The rules (design 8.3, 8.4):
    - The entry records the leg it makes: in front of a SID or STAR row the row's `type`, `procedure` and
      `parentFacility`; in front of a header, an en route row, an approach's next row or the blank end `USER`. The
      approved waypoint's leg is that template with the facility (and `flyOver` from the fly-over question).
    - The room by the entry's type: `fits(enRoute, procedure)` and `roomSteps(..., enRoute, procedure)` with 1 and 0 for
      `USER`, 0 and 1 for a procedure leg.
    - An entry where `!mayAddWaypointBefore(legs, at)` refuses with `Invald` / `Add` (approach rows as today, and in
      front of a DME arc's end fix, #511).
    - CLR on a leg with `arcData` (any procedure) asks `MOVE? ` or answers `No` / `Intcpt` as on an approach (#509); on
      another approach row `Invald` / `Del`; on a SID or STAR row the delete question `Del XXXXX ?`. ENT on the question
      deletes the leg, or the arc with its entry when the leg is an arc's end fix (`fpl.deleteArc`, `isArcEnd`, #511);
      the last row of a procedure takes its header with it (#592).

- [ ] **Step 1: Write the failing tests** (trainer section 7):
    - The inner knob on `nn.TRUDO` opens a `.` entry; C29 approved goes in as a STAR leg (`type` STAR, the STAR's
      `procedure`) with the `.` separator, the cursor on the row after it; the inner knob on `KMKE` after the STAR's
      last row opens a `:` entry; a keyboard key does the same as the inner knob on both (Review Focus 5).
    - `Del CAPPY ?` on a `.` row: `Del` in 7, the ident from 11, `?` in 17; ENT deletes, the cursor on the row that
      followed; the active STAR row deleted the same way.
    - Deleting every row of the STAR leaves no header, the cursor on the row after it (#592).
    - The STAR with a DME arc: CLR on its entry asks `MOVE? ` with a track and gives `No` / `Intcpt` without one; ENT on
      the delete question of its end fix deletes both; the inner knob on the end fix gives `Invald` / `Add`; NAV 4's scan
      field asks `MOVE?` on that entry.
    - FPL 0 at 35 with fewer than 20 en route: the inner knob on a STAR row asks the room question, on an en route row
      not; at 20 en route under 35: the inner knob in front of the STAR's header asks it, on a STAR row not (Review
      Focus 5).
- [ ] **Step 2:** run them — fail.
- [ ] **Step 3: Implement** in `FlightplanList.tsx` (and `Nav4Page.tsx` if its test fails).
- [ ] **Step 4:** `npm run typecheck && npm test -w kln89` — green.
- [ ] **Step 5:** Commit `FPL 0 of the KLN 89 adds and deletes the waypoints of a SID or STAR, with the arc's MOVE?`.

### Task 7: The use page offers a SID's and a STAR's copy

**Files:**
- Modify: `kln89/src/data/ApproachWaypointUses.ts`
- Test: `kln89/test/unit/data/ApproachWaypointUses.test.ts`, `kln89/test/render/pages/ApproachWaypointUsePage.test.ts`

**Interfaces:**
- Produces: `WaypointUseLabel` gains `'SID' | 'STAR'`; `approachWaypointUses` lists, while the approach uses the fix,
  `IAF`, `FAF`, `MAP`, `MAHP`, then the first SID copy (`SID`), the first STAR copy (`STAR`), then `En Route` (the
  program's order, design 9.1). Without an approach use: none, as today.

- [ ] **Step 1: Write the failing tests:** a STAR whose last fix is the approach's IAF (a fixture plan set by
      `setFlightplan`): the uses `['IAF', 'STAR']` with the STAR copy's index, and with an en route copy
      `['IAF', 'STAR', 'En Route']`; a STAR fix the approach does not use: `[]`; the page shows `STAR` as an entry and its
      ENT flies the STAR's copy.
- [ ] **Step 2:** run them — fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** `npm test -w kln89` — green.
- [ ] **Step 5:** Commit `The use page of a Direct To offers a SID's and a STAR's copy of an approach fix`.

### Task 8: The flight test

**Files:**
- Create: `kln89/test/flight/SidStar.test.ts`

**Interfaces:**
- Consumes: `sidStarWorld()`, `loadSidStarByPanel`, `loadApproachByPanel`, `Flight` (`test/harness/flight/Flight.ts`),
  `klncore/testing/flight/geo.ts` for every expected distance.

- [ ] **Step 1: Write the flight** (after `Approach.test.ts`'s pattern, 120 kt on the autopilot pilot): FPL 0 `KUGN`, an
      en route waypoint, `KMKE`; the KUGN SID with its fly-over fix loaded by the panel, the STAR TRUDO1 (RW01L) and
      `NDB 01L` loaded by the panel; the aircraft starts on the departure runway's heading. It holds:
    - the sequencing through the SID, the fly-over fix sequenced only when passed (no turn anticipation there: the
      distance at the sequencing below 0.2 NM, by `geo.ts`), the en route leg, the STAR in order, the approach's ARM
      within 30 NM and ACTV before the FAF, the MAP reached and nothing sequenced past it;
    - a waypoint added to the STAR by the panel on the way, flown in its place;
    - a Direct To to a STAR row by the panel (`D->` on FPL 0's row), flown, and the plan continuing after it.
- [ ] **Step 2:** `npx vitest run --project flight test/flight/SidStar.test.ts` — it passes against Tasks 1 to 7; a
      failure is a finding: fix it in the task's code it belongs to (or, if it is the core's, stop and report).
- [ ] **Step 3:** Commit `A flight of the KLN 89 with a SID, a STAR and an approach from end to end`.

### Task 9: The documents and the close

**Files:**
- Modify: `kln89/docs/roadmap.md` (block 20 done with the session's record, the table row, "Left for later": the
  temporary waypoints' entry moved to session 21 unchanged, the turn anticipation entry removed as decided, the
  audit rows of `XXXXX Deleted` / `From FPL 0` (built for SIDs and STARs, `data/ProcedureLoad.ts`) and `Turn
  Anticipation is` (not built: no trigger in the guide or the trainer, the maintainer, 2026-12-11), new entries for the
  calls of the session (design section 14) and #592; "Where each page is built"), `kln89/CLAUDE.md` (the unit's
  description: APT 7, ACT 7, SIDs and STARs in FPL 0, the placeholder gone; "Architecture in brief"),
  `kln89/docs/architecture.md` (the pages, the load, FPL 0's headers, the test world), the root `CLAUDE.md`'s table row
  of the KLN 89.

- [ ] **Step 1:** Write the changes. No count in prose of anything that grows.
- [ ] **Step 2:** `npm run typecheck && npm test && npm run build` — green.
- [ ] **Step 3:** Commit `The documents of the KLN 89 after session 20`.
