# Session 18 of the KLN 89: loading approaches — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an approach can be selected on APT 8 or ACT 8 of a KLN 89B approved for approaches and is part of FPL 0, with
its header, suffixes and fence, can be changed and deleted, and is dropped after more than 5 minutes off.

**Architecture:** the KLN 90B's `SidStar.ts` moves whole to `klncore` after behavior-neutral cuts (the receiver, the
navigation state and the names passed in). The KLN 89 builds on it its own names, its APT 8 with pushed pages for the
steps, its own load function, the new rows of FPL 0's list, the power-on drop and the ESA's stop at the MAP.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent JSX), Vitest (unit, render, flight stages).

**Spec:** [kln89/docs/superpowers/specs/2026-12-10-session-18-approaches-design.md](../specs/2026-12-10-session-18-approaches-design.md).
The screens and their cells are in `docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md` (section 5 and
"Follow-up"); every expected text and cell in a test is a literal from there, never computed by the code under test.

## Global Constraints

- Read the root `CLAUDE.md`, `kln89/CLAUDE.md` and `klncore/CLAUDE.md` before the first task; their rules hold for every
  task (DOM changes only in display ticks, one element per cell, `\u` escapes for special glyphs, American English).
- Branch `kln89-session-18`. Never `git push`. One commit per step group as the tasks say; the cuts and moves (Tasks 1
  to 4) are each a commit of their own with the KLN 90B's tests green **unchanged but for imports** and, where Task 2
  says, the name assertions moved out.
- After every task: `npm run typecheck`, and `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89` as the task
  touches them (a core change runs all three). Before the last commit of the session also `npm run build`.
- Comments in the core name their guide (`KLN 90B 6-4`, `KLN 89 5-6`); in the KLN 89 a bare page number is its guide's.
  Cite the trainer check as "the trainer, 2026-12-10".
- No copied guide text anywhere. The unit's texts are the trainer program's, verbatim:
  `ADD TO FPL 0?`, `Replace Existing`, `Approach`, `APPROVE?`, ` Delete 1 Wpt`, `Delete n Wpts`, `to Make Room`,
  `in Flight Plan`, `CONTINUE?`, `CHANGE APPR?`, `DELETE APPR?`, `*NO WPT SEQ`, `IAP`, `IAF`, `No Approach`,
  `In Data Base`, `For This Airport`; messages `['%-5.5s Deleted', 'From FPL 0']` (ident left-aligned in 5 cells) and
  `['Redundant WPTs In FPL', 'Edit Enroute WPTs', 'As Necessary']`; scratchpads `['D Base', 'Expire']`,
  `['Invald', 'Add']`, `['Invald', 'Del']`, `['Fpl Is', 'Full']` (the scratchpad pads to six cells itself, as the
  existing `FPL_FULL` shows).
- KLN 89 bugs found on the way: fix when cheap, else enter in the roadmap's "Known bugs". A KLN 90B bug: a GitHub issue
  per the root CLAUDE.md, not a fix.

## Review Focus

1. **An approach whose MAP is its last waypoint** (no missed approach legs after the conversion): the fence is the last
   row of the sequence; the pinned bottom row must still be the last waypoint and the cursor must not stop on the fence.
   Test in Task 6.
2. **Replace with an approach to another airport** while the old airport stays in FPL 0 only because of the old
   approach's insertion point: the new approach is appended, the old airport stays (design 7.1). Test in Task 7.
3. **A load while the cursor of FPL 0 is on an approach row or the header** (FPL 0 showing under the pushed steps is not
   possible, but `CHANGE APPR?` opens APT 8 from FPL 0 with FPL 0's cursor state kept): after the load FPL 0 shows with
   the cursor off and no stale stop beyond the shortened sequence. Test in Task 8.
4. **The power-off while a step page is pushed** (IAF list or preview): the power-on shows no stale step and FPL 0 is
   unchanged. Test in Task 8.
5. **The arc approach loaded far from the arc** (the aircraft outside the arc): the entry is the published beginning
   (the conversion's rule), named `D` + radial + letter as the trainer showed (`D088Ui` style), and CLR on it gives
   `Invald Del`. Test in Task 6 (row) and Task 7 (load).

---

### Task 1: Cut `SidStar`'s receiver, navigation state and `roundBearing` (KLN 90B, behavior-neutral)

**Files:**
- Modify: `kln90b/src/data/navdata/SidStar.ts`, `kln90b/src/KLN90BCore.ts:551`, `kln90b/src/services/FlightplanUtils.ts:40`,
  `kln90b/src/pages/left/Nav2Page.tsx:81`, `kln90b/src/controls/selects/SuperNav5Field3Selector.tsx:48`
- Modify (imports/helpers only): `kln90b/test/unit/data/navdata/SidStar.test.ts` (`sensorsAt`, the constructor calls)

**Interfaces:**
- Produces: `new SidStar(facilityLoader: FacilityClient, gps: NavGps)`; `SidStar.recalculateArcEntryData(leg: KLNFlightplanLeg, gps: NavGps): ArcData | null`;
  `SidStar.getVorIfWithin30NMOfArc(navState: NavState, fpl0: Flightplan): VorFacility | null`. `NavGps` from
  `@klncore/data/navdata/NavSensors`, `NavState` from `@klncore/data/NavState`, `roundBearing` from `@klncore/data/navdata/Bearing`.

- [ ] **Step 1:** Change the three signatures and the `roundBearing` import; callers pass `sensors.in.gps` and
      `memory.navPage` (a `NavPageState` is a `NavState`). The test's `sensorsAt` returns a `NavGps`-shaped stub.
- [ ] **Step 2:** `npm run typecheck && npm test -w kln90b` — all green, no assertion changed.
- [ ] **Step 3:** Commit `SidStar takes the core's receiver and navigation state, a cut for its move to the core`.

### Task 2: Cut `SidStar`'s names into the unit (KLN 90B, behavior-neutral)

**Files:**
- Create: `kln90b/src/data/navdata/ProcedureTexts.ts`, `kln90b/test/unit/data/navdata/ProcedureTexts.test.ts`
- Modify: `kln90b/src/data/navdata/SidStar.ts`, `KLN90BCore.ts`, `controls/FlightplanListItem.tsx:80`,
  `pages/right/Apt7Page.tsx:954`, `pages/right/Apt8Page.tsx:409,463,588`, `pages/left/SuperNav1Page.tsx:96`,
  `controls/SuperNav5Left.tsx:102`, `controls/selects/SuperNav5DirectToSelector.tsx:56`,
  `kln90b/test/unit/data/navdata/SidStar.test.ts`

**Interfaces:**
- Produces, in `SidStar.ts`: `export interface ProcedureNames { approachName(app: ApproachProcedure, airport: AirportFacility): string; procedureName(proc: Procedure, type: KLNLegType): string; }`;
  constructor `new SidStar(facilityLoader: FacilityClient, gps: NavGps, names: ProcedureNames)`; `displayName` of the
  converted legs comes from `names`.
- Produces, in `ProcedureTexts.ts` (KLN 90B): `formatApproachListName`, `formatApproachName`, `getRunwaylessApproachName`
  (if exported before), `getWptSuffix` as exported functions with today's bodies, and
  `export const KLN90B_PROCEDURE_NAMES: ProcedureNames` (`approachName` = `formatApproachName`, `procedureName` =
  `` `${proc.name}-${type === KLNLegType.SID ? "SID" : "Æ"}` `` written with the `\u` escape of `Æ` as today's file has it).

- [ ] **Step 1:** Move the functions and `KLN90B_PROCEDURE_NAMES`; `KLN90BCore` passes it; callers import from `ProcedureTexts`.
- [ ] **Step 2:** In `SidStar.test.ts`, the `describe` blocks of the names and suffixes, and every assertion of a
      `displayName` (`'R27L-KPRC'`, `'ARRV4-Æ'` and the like), move to `ProcedureTexts.test.ts`, which converts through
      `SidStar` built with `KLN90B_PROCEDURE_NAMES`. What stays in `SidStar.test.ts` builds `SidStar` with a test-only
      `ProcedureNames` (`approachName: app => 'APP ' + app.name`, `procedureName: p => 'PROC ' + p.name`) and asserts no
      unit's name. Count before and after: the number of `it(` across both files equals the number before.
- [ ] **Step 3:** `npm run typecheck && npm test -w kln90b` green.
- [ ] **Step 4:** Commit `The KLN 90B's procedure names leave SidStar, a cut for its move to the core`.

### Task 3: Move `SidStar.ts` to the core

**Files:**
- Move (git mv): `kln90b/src/data/navdata/SidStar.ts` → `klncore/src/data/navdata/SidStar.ts`;
  `kln90b/test/unit/data/navdata/SidStar.test.ts` → `klncore/test/unit/data/navdata/SidStar.test.ts`;
  `kln90b/test/unit/harness/procedures.test.ts` → `klncore/test/unit/testing/procedures.test.ts`
- Modify: every KLN 90B importer (`@klncore/data/navdata/SidStar`): `KLN90BCore.ts`, `pages/Page.tsx`, `Apt7Page.tsx`,
  `Apt8Page.tsx`, `Nav2Page.tsx`, `SuperNav1Page.tsx`, `FlightplanListItem.tsx`, `SuperNav5Left.tsx`,
  `SuperNav5DirectToSelector.tsx`, `SuperNav5Field3Selector.tsx`, `FlightplanUtils.ts`, `EfbRouteResolver.ts`,
  `KlnEfbLoader.ts`, `ProcedureTexts.ts`, tests

- [ ] **Step 1:** `git mv` the three files in one commit together with the import changes only; comments' page numbers
      get their guide (`KLN 90B 6-4`) in a **second** commit, so that the first stays a pure rename for git.
- [ ] **Step 2:** If a moved test needs a harness piece of `kln90b/test/harness`, move that piece to `klncore/testing/`
      in the same commit (klncore/CLAUDE.md: a core test needs no unit harness).
- [ ] **Step 3:** `npm run typecheck && npm test -w klncore && npm test -w kln90b && npm test -w kln89` green;
      `git diff -M --name-status HEAD~1` shows the three files as `R`.
- [ ] **Step 4:** Commits `Move SidStar to the core` and `SidStar's comments name their guide`.

### Task 4: Move `procedureAirportIndex` to the core

**Files:**
- Modify: `klncore/src/data/flightplan/FlightplanEdit.ts` (gains the function, its comment naming `KLN 90B 6-22`, the
  trainer 2026-11-25 for both units), `kln90b/src/services/FlightplanUtils.ts` (loses it), its importers
- Test: its tests move from `kln90b` to `klncore/test/unit/data/flightplan/FlightplanEdit.test.ts`

**Interfaces:**
- Produces: `procedureAirportIndex(legs: KLNFlightplanLeg[], airport: Facility, type: KLNLegType): number` in
  `@klncore/data/flightplan/FlightplanEdit`.

- [ ] **Step 1:** Move, tests with it; all three projects green.
- [ ] **Step 2:** Commit `Move procedureAirportIndex to the core`.

### Task 5: The KLN 89's procedure names and its `SidStar`

**Files:**
- Create: `kln89/src/data/navdata/ApproachTexts.ts`, `kln89/test/unit/data/navdata/ApproachTexts.test.ts`
- Modify: `kln89/src/KLN89BCore.ts` (builds `sidstar`), `kln89/src/pages/Page.tsx` (`PageProps.sidstar: SidStar`)

**Interfaces:**
- Produces: `approachListName(app: ApproachProcedure): string` (the type in 6 cells + the runway or letter, e.g.
  `'NDB   23'`, `'VOR/D 12'`, `'VOR-  A'`, `'RNAV  05'`, `'NDB/D 35'`, `'GPS   12R'`);
  `approachHeaderName(app, airport): string` = the type in 6 cells, the runway or letter in 5, the airport ident
  (`'NDB   23   KUGN'`, `'VOR/D 12   KAUW'`, `'RNAV  05   KUGN'`, `'NDB   01L  KMKE'`); `approachSuffix(fixType: KLNFixType | undefined): string`
  (`'i' 'f' 'm' 'h'` or `''`); `KLN89B_PROCEDURE_NAMES: ProcedureNames` (approach = `approachHeaderName`, procedure =
  `` `${proc.name}-${type === KLNLegType.SID ? 'SID' : 'STAR'}` ``). `props.sidstar`.
- Type words by the sim's `ApproachType`: GPS `GPS`, RNAV `RNAV`, VOR `VOR`, VORDME `VOR/D`, NDB `NDB`, NDBDME `NDB/D`;
  a circling approach (no runway, a suffix letter) the word + `-` (`VOR-`, `NDB-`) and the letter. Any other type is
  never listed (`isApproachRecognized`) and may throw.

- [ ] **Step 1:** Unit tests with the literals above (from the trainer report's section 5), one per type and a circling
      VOR and NDB, a runway with L/R/C, `approachSuffix` for each fix type and none; `KLN89B_PROCEDURE_NAMES` for a STAR
      gives `'TRUDO1-STAR'`.
- [ ] **Step 2:** Run, see them fail; implement; green.
- [ ] **Step 3:** `KLN89BCore` builds `new SidStar(facilityLoader, gps, KLN89B_PROCEDURE_NAMES)` and puts it in `PageProps`.
- [ ] **Step 4:** Commit `The KLN 89's approach names and its SidStar`.

### Task 6: FPL 0's rows of an approach

**Files:**
- Create: `kln89/test/harness/approaches.ts` (the approach world, below), `kln89/test/render/pages/FplApproach.test.ts`
- Modify: `kln89/src/controls/FlightplanView.ts`, `kln89/src/controls/FlightplanList.tsx`, `kln89/src/controls/FlightplanRow.tsx`,
  `kln89/src/pages/FplPage.tsx`, `kln89/test/unit/controls/FlightplanView.test.ts`

**Interfaces:**
- Produces in `test/harness/approaches.ts`: `approachWorld()` returning the facilities and handles of: **KUGN** at a
  position near HOME's test geography with `NDB 23` (one transition `UG`, final `UG` IAF+FAF, `RW23` MAP, missed to a
  hold at `UG` → MAHP; the trainer's shape `UGi UGf RW23m *NO WPT SEQ UGh` — note the IAF row and the FAF row are two rows
  of the same fix) and `RNAV 05` (one IAF); **KAUW** with `VOR/D 12` (three transitions `D104U`, `D271U`, `HENNI`, the
  first two DME arcs around the VOR `AUW`), `NDB-B` and `VOR-A` (circling); **KMKE** with `NDB 01L` and `NDB 07R`; an
  airport **KNOA** without approaches; and an approach whose last converted leg is its MAP (Review Focus 1). Built
  with the core's `testing/navdata/procedures.ts`; `facilities` lists every facility. Also
  `setApproach(props, legs)`: puts converted legs into FPL 0 through `props.sidstar.getKLNApproachLegList` and
  `Flightplan.insertLeg` (so that Task 6 needs no APT 8).
- Produces in `FlightplanView.ts`: the sequence's items gain `HEADER = -4` and `FENCE = -5` beside `BLANK_END`,
  `EMPTY_ROW` (the list's `ENTRY_ROW = -3` stays); `viewRows` takes the windowed items as an array of values instead
  of a count, and still pins the **last leg** (the last value ≥ 0) in the bottom row.
- Row look (`FlightplanRowContent` gains `separator: ':' | ' '` for cell 10, `suffix: string` for cell 16, and
  `kind: 'leg' | 'header' | 'fence'`; the header row draws its 15 cells 8 to 22 as one text, the fence row `*NO WPT SEQ`
  from cell 7). One element per cell as the screen rules demand.

- [ ] **Step 1: Failing render tests** (literals from report section 5, "FPL 0"):
  - cursor off, KUGN NDB 23 on an empty FPL 0: rows `  1 UGi     >Dis`-style as the report's four lines; the header
    row ` NDB   23   KUGN` (type cell 8, runway 14, airport 19) when it is in view; `*NO WPT SEQ` from cell 7 between the
    MAP and the MAHP row; separators `:` for en route rows and blank for approach rows; numbers running on
    (`1:BAE 2:C29 [3 UGi 4 UGf 5 RW23m *NO WPT SEQ 6 UGh] 7:KUGN`); the `Dis` value on the MAHP and after the fence.
  - the stops in order: `Leg`, `>Dis`, the header, each approach row, the blank end; with en route rows before it as
    the report lists; the fence never a stop.
  - the header with the cursor: `CHANGE APPR?` from cell 8, underlined 8-22; CLR → `DELETE APPR?`; CLR → `CHANGE APPR?`;
    ENT on `DELETE APPR?` removes every APP leg and the cursor stands on the next row.
  - the inner knob on the header opens an en route entry in front of it; the waypoint entered goes in before the
    approach as a USER leg; on an approach row the inner knob shows the scratchpad `Invald` / `Add` and opens nothing;
    CLR on an approach row (the arc entry of KAUW `VOR/D 12` included) shows `Invald` / `Del` and deletes nothing.
  - an en route row after the approach takes an entry and a deletion as before.
  - Review Focus 1: an approach whose MAP is last: the fence row is the last item, the last waypoint stays pinned, the
    outer knob clockwise from the MAP row goes to the blank end.
  - cursor off with the approach's first leg active: the header in the top row, the from waypoint scrolled away
    (trainer 2026-10-15, #239; the leg-from mark on the header row as the record describes it).
- [ ] **Step 2:** Run, see them fail for the right reason (no header row).
- [ ] **Step 3:** Implement: the list builds its windowed items from the legs (`header` before the first leg of each
      APP run, `fence` after the leg with `fixType === KLNFixType.MAP`), and every function that maps positions
      (`windowedRows`, `valueAt`, `windowedValue`, `stops`, `scrollTop` callers) works on those items. `ENT` on the
      header calls an option `onChangeApproach(airport: AirportFacility, procedure: ProcedureInformation)` of
      `FlightplanListOptions` (FPL 0's page wires it in Task 8; until then a no-op in the test). The scratchpad texts
      are constants beside `FPL_FULL`.
- [ ] **Step 4:** All KLN 89 tests green, the existing `FplPage`/`Flightplans` tests unchanged.
- [ ] **Step 5:** Commit `FPL 0 shows an approach: its header, suffixes and fence`.

### Task 7: The load (`data/ApproachLoad.ts`) and its room question page

**Files:**
- Create: `kln89/src/data/ApproachLoad.ts`, `kln89/src/pages/ApproachMakeRoomPage.tsx`,
  `kln89/test/render/ApproachLoad.test.ts`
- Modify: `kln89/src/pages/FplMakeRoomPage.tsx` (an abstract base both pages share, if the builder takes one)

**Interfaces:**
- Produces: `planApproachLoad(fpl0: Flightplan, active: ActiveWaypoint, airport: AirportFacility, legs: KLNFlightplanLeg[]): ApproachLoadPlan | null`
  — null means `Fpl Is Full`; `ApproachLoadPlan { insertAt: number; adjacentDuplicate: number | null; deleteFront: number; redundant: boolean }`;
  and `loadApproach(props: PageProps, airport, legs, plan: ApproachLoadPlan): void`, which in one batch removes the old
  APP legs, deletes the front waypoints, deletes the adjacent duplicate, inserts the legs, finishes the batch, and posts
  the messages. `ApproachMakeRoomPage(props, count: number, onContinue: () => void, onCancel: () => void)`.
- Rules (design 7):
  - old APP legs out first; insertion in front of the last occurrence of the airport (`procedureAirportIndex(..., KLNLegType.APP)`),
    else at the end without the airport;
  - adjacent duplicate: the USER leg right before the insertion point with the ICAO of `legs[0]` → deleted, message
    `[\`${ident.padEnd(5)} Deleted\`, 'From FPL 0']` (verify the exact padding against the report: `*UG    Deleted`, ident
    cells 1-5, `Deleted` from cell 7);
  - redundancy: `SidStar.hasDuplicates(remaining USER legs, legs)` judged after the adjacent deletion and **before** the
    room's deletion → `['Redundant WPTs In FPL', 'Edit Enroute WPTs', 'As Necessary']`;
  - room: `roomSteps` over the plan without APP legs and with the adjacent duplicate gone, en route 0, procedure
    `legs.length`, sizes `KLN89B_FLIGHTPLAN_SIZES`; null → `Fpl Is Full` and nothing changes.
- Room page cells (report section 2): row 0 `Delete` cell 8, count cell 15, `Wpt`/`Wpts` cell 17 (` Delete 1 Wpt`,
  `Delete 2 Wpts`), row 1 `to Make Room` cell 8, row 2 `in Flight Plan` cell 7, row 3 `CONTINUE?` cell 10, the
  prompt's look (`Button`). ENT → `onContinue`; CLR and CRSR → `onCancel`; knobs nothing.

- [ ] **Step 1: Failing tests** (load through `planApproachLoad` + `loadApproach` with the Task 6 world; screens read
      on FPL 0 and the message page):
  - in front of the last KUGN of `KUGN BAE KUGN`; appended without the airport to `BAE C29`; onto an empty FPL 0;
  - `BAE C29 UG KUGN` + NDB 23 → `UG` deleted, message `UG    Deleted` / `From FPL 0`, no Redundant;
  - `UG BAE C29 KUGN` + NDB 23 → both stay, Redundant;
  - the adjacent duplicate active: a Direct To to the plan's `UG` → after the load a Direct To to the approach's `UGi`
    (status column `UGi`, the message page also lists `GPS Course is`); the plan leg `ADAME`→`UG` with the aircraft on it
    → the leg `ADAME`→`UGi`, no `GPS Course is` (trainer follow-up A). If a core rule (#544, #551) does not give it,
    add the carry-over in `loadApproach` and say so in the commit;
  - room: 20 en route + procedures so that 1 and 2 must go → `planApproachLoad(...).deleteFront` 1 and 2; with a Direct To
    to waypoint 2 and 2 to go → null; the room page's four rows; ENT deletes `ADAME` (and `BAE`) and loads to exactly 35;
    CLR loads nothing; Redundant judged before the deletion (trainer run 3);
  - replace: FPL 0 with KUGN NDB 23, load KMKE NDB 01L where KMKE is not in FPL 0 → the old approach gone, KUGN stays
    (Review Focus 2), the new approach appended;
  - an arc approach (KAUW VOR/D 12 from D104U) with the aircraft outside the arc: the entry row's ident is the
    conversion's (`D` + radial + letter) with suffix `i` (Review Focus 5).
- [ ] **Step 2:** Run, fail; implement; green (all three projects if the core changed).
- [ ] **Step 3:** Commit `The KLN 89 loads an approach into FPL 0`.

### Task 8: APT 8, ACT 8 and the steps of the selection

**Files:**
- Create: `kln89/src/pages/Apt8Page.tsx` (`Apt8Page`, a slot of APT, on `AptPage`), `kln89/src/pages/ApproachSteps.tsx`
  (`ApproachIafPage`, `ApproachPreviewPage`, `ApproachReplacePage`; one class per step), `kln89/test/render/pages/Apt8Page.test.ts`
- Modify: `kln89/src/pages/PageTrees.ts` (`SLOTS.APT` gains `[7, 20]`; `buildPageTree` adds `Apt8Page` only with
  `Approval.Approach`; `PAGE_TREE` stays the default configuration, which is `Approach`), `kln89/src/pages/ActPage.tsx`
  (`APT_PAGES` gains APT 7's placeholder and `Apt8Page` by the approval), `kln89/src/pages/FplPage.tsx` (wires
  `onChangeApproach`), `kln89/src/pages/MainPage.tsx` (a way to show FPL 0 with the cursor off after a load, and to show
  APT 8 of an airport with the cursor on the loaded approach; reuse `showFirstPage`/`showPage` if they serve),
  `kln89/test/render/PageTrees.test.ts`, `kln89/test/harness/FrontPanel.ts` or a helper `loadApproachByPanel(unit, airport, approachNumber, iafNumber?)`

**Interfaces:**
- Consumes: `approachListName`, `approachHeaderName`, `approachSuffix` (Task 5), `planApproachLoad`, `loadApproach`,
  `ApproachMakeRoomPage` (Task 7), `props.sidstar`, `SidStar.isApproachRecognized`.
- Screens (report section 5): APT 8 row 0 ident cell 8 (active arrow cell 7, rank cell 14 as on the other APT pages),
  `IAP` cell 18; list rows number cell 8, name cell 10; >3 approaches: the last pinned on row 3. ACT 8: row 0 as the
  ACT pages draw it with `A` in cell 18. Empty: `No Approach` / `In Data Base` / `For This Airport` (rows 1-3; take the
  cells from the trainer record 2026-12-06 / the report). IAF page: row 0 the header name from cell 8, row 1 `IAF` cell 9,
  number cell 13, ident cell 15, last pinned on row 3. Preview: row 0 header name, rows 1-2 number cell 8 + ident with
  suffix cell 10, row 2 pinned to the last waypoint, row 3 `ADD TO FPL 0?` cell 9. Replace: row 0 header name, row 1
  `Replace Existing` cells 7-22, row 2 `Approach` cell 11, row 3 `APPROVE?` cell 11, flashing prompt.
- Order: alphabetical by `approachListName`.

- [ ] **Step 1: Failing tests:**
  - page tree: APT 1..6, APT 7 placeholder (session 20), APT 8 with `Approval.Approach`; no APT 8 with `EnRoute` and
    `VFR`; one click counter-clockwise from APT 1 shows APT 8; ACT 8 likewise for the destination.
  - APT 8 of KUGN, KMKE, KAUW, KNOA: rows and cells; the pinned fourth approach; ACT 8 with `A`.
  - cursor: CRSR on the first approach; outer counter-clockwise through the ident cells (last to first) to `Leg` and no
    further; clockwise back, stopping on the last approach; inner knob does not move it; on ACT 8 counter-clockwise from
    the first approach straight to `Leg` (follow-up B).
  - `D Base` / `Expire` at CRSR with an expired data base (`navdataRange` of the boot), not with a current one, not
    after ENT, not when `CHANGE APPR?` opens APT 8.
  - steps: ENT on KAUW VOR/D 12 → IAF list; ENT on KUGN NDB 23 → straight to the preview; the preview's pinned row and
    the outer knob onto the waypoints from the last upward; CLR walks back one step, the choice kept (#273); ENT on
    `ADD TO FPL 0?` loads and shows FPL 0 with the cursor off; with an approach in FPL 0 the replace question first,
    CLR back to the preview with the old approach kept, ENT replaces; then the room page when needed; from ACT 8 the
    load ends on FPL 0 too.
  - `CHANGE APPR?` ENT on FPL 0 → APT 8 of the airport, cursor on, on the loaded approach (RNAV 05 when RNAV 05 is
    loaded), no `D Base Expire`.
  - Review Focus 3 and 4: a load started from `CHANGE APPR?` with FPL 0's cursor on the header ends on FPL 0 with the
    cursor off and a valid view; a power-off with the IAF list or the preview pushed, then on: no step page, FPL 0
    unchanged.
- [ ] **Step 2:** Fail; implement; green. The page id and CRSR/outer knob with the cursor off on a step page are the
      builder's call (design 15): follow the pushed pages' pattern and write the call into the class comment.
- [ ] **Step 3:** Commit `APT 8 and ACT 8 with the steps of an approach's selection`.

### Task 9: The suffix outside FPL 0, the power-off, the ESA and the Direct To

**Files:**
- Modify: `kln89/src/controls/StatusColumn.tsx` (the active ident + suffix, cells 0-5 of row 1), `kln89/src/pages/Nav1Page.tsx`
  (only where a chapter-5 figure shows the suffix; else unchanged, a comment says why), `kln89/src/data/VolatileMemory.ts`
  (in the `isLongInterruption` branch: `this.nav.activeWaypoint.dropProcedureLeg()`, then `this.flightplans[0].removeProcedures()`,
  then the existing `dropDirectTo()`), `kln89/src/data/AltitudeMinimums.ts:89-92` (stop after the leg with
  `fixType === KLNFixType.MAP`), `kln89/src/pages/DirectToPage.tsx` (call `props.modeController.deactivateApproach()`
  where the KLN 90B's Direct To page calls it)
- Test: `kln89/test/render/StatusColumn.test.ts`, `kln89/test/render/PowerCycle.test.ts`, `kln89/test/render/pages/AltPage.test.ts`,
  `kln89/test/render/pages/Cal1Page.test.ts`, `kln89/test/render/pages/DirectToPage.test.ts`

- [ ] **Step 1: Failing tests:**
  - status column `UGf` / `RW23m` with that approach waypoint active;
  - the approach kept over 60 s and 299 s off, gone after 360 s (FPL 0's rows and `getLegs()`), its active leg dropped
    so that the first tick with a fix activates the nearest leg (the KLN 90B's #423 case);
  - ALT 1's ESA with a high MSA cell under the missed approach only: the ESA ignores it; the same plan without the fence
    rule would not (assert the literal ESA of both plans: with the approach and without the missed legs);
  - CAL 1 in Fpl mode on FPL 0 with KUGN NDB 23 between `BAE` and `KUGN` plus `UG` after: the distance includes the
    approach and the missed leg (literal NM computed with `test/harness/geo.ts`, independent of the unit);
  - a Direct To from `memory.nav.navmode` ARM and from APR ACTV → ENR (set the mode by flying into the 30 NM ring with
    the approach loaded, or by the controller's own tick; not by writing the state directly, which its tick overwrites).
- [ ] **Step 2:** Fail; implement; green.
- [ ] **Step 3:** Commit `The approach outside FPL 0: the suffix, the power-off, the ESA and the Direct To`.

### Task 10: The documents

**Files:**
- Modify: `kln89/CLAUDE.md` (APT 8, ACT 8, the approach in FPL 0, the messages, the modes running, the power-off;
  "Architecture in brief" for `sidstar`, `ApproachLoad`, the steps, the list's new rows), `kln89/docs/architecture.md`
  (the parts the session touched), `klncore/CLAUDE.md` (`SidStar.ts` and `ProcedureNames`, `procedureAirportIndex`),
  `kln90b/docs/architecture.md` where it names `SidStar`'s place, `kln89/docs/roadmap.md` (block 18 done with the
  date and the usual "Against the plan" items; the audit rows of section 11 of the design marked built with files;
  "Left for later": the session 18 entries done, the temporary waypoints entry moved to session 20, the procedures
  test entry removed, the session 19 entry on `deactivateApproach` removed, new session 19 entries for the modes without
  the switch and lamps and for NAV 4's straight legs; the status table), `kln89/README.md` if it lists features.
- [ ] **Step 1:** Write them; no counts of growing things in prose.
- [ ] **Step 2:** `npm run typecheck && npm test && npm run build` green.
- [ ] **Step 3:** Commit `The documents of the KLN 89 after session 18`.
