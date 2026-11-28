# Terminal waypoints (#542, #512) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The DME arc entry becomes a terminal intersection outside the user database, no ident search returns a
terminal-only intersection, a full user database may still replace a waypoint of the same name, and #546 gets a pin.

**Architecture:** `SidStar` builds the arc entry as an `IntersectionFacility` (type `W`, the procedure's airport in the
ICAO) and never adds it to `KLNFacilityRepository`. `KLNFacilityLoader.searchByIdentWithIcaoStructs`, the one search
every page uses, drops intersections whose ICAO carries an airport, widening its request to the sim so the filter never
turns a full answer into a short one. Everything else (`T` on ACT, read-only position, SUP, OTH 3) follows from the
facility's shape.

**Tech Stack:** TypeScript, MSFS Avionics Framework (`@microsoft/msfs-sdk`), Vitest (unit, render, flight stages).

**Spec:** `docs/superpowers/specs/2026-11-28-terminal-waypoints-design.md`

## Global Constraints

- Branch `arc-entry-terminal-542-512`. Never push.
- One commit per issue: `fixes #542 …` (Tasks 1 to 3), `fixes #512 …` (Task 4), `references #546 pin: …` (Task 5).
  Tasks 1 and 2 stage their work and do not commit. Every commit ends with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never copy Pilot's Guide text into code, docs or commits; cite pages (4-10, 6-6, 6-16, 6-17, B-4, 2-2, 5-22, 5-26).
- `target: es2017`: no newer runtime features.
- The public contract (CLAUDE.md) is untouched: no H event, LVar, panel.xml key, SimVar or persisted format changes.
- American English, no counts of growing collections in prose.
- Before each commit: `npx tsc --noEmit` clean, `npm test` green, `npm run build` succeeds.

## Review Focus

- **A search for one result whose only sim answer is a terminal fix** (the scan list's index search,
  `Scanlist.ts:543`, asks for 1). Expected: the next en-route intersection is still found. Pinned in Task 1.
- **A run of coded terminal fixes longer than one scan-list search** (prefix `FD`: about 1900 in a row). Expected: the
  scan list steps from the visible ident before the run to the one after it, and the INT index finds a character's
  first visible ident. Pinned in Task 1 (Scanlist tests); `ScanlistStress.test.ts` stays green.
- **An ident shared by a terminal fix and an en-route intersection** (the duplicate page, `findNearestFacilitiesByIdent`).
  Expected: only the en-route one, no duplicate page. Pinned in Task 1.
- **A sim restart while an arc entry is the active waypoint.** Expected: no `WAYPOINT … DELETED` message (the entry was
  never in any database), while a missing en-route waypoint still reports (#421). Pinned in Task 3.
- **`MOVE ?` on an entry** (FPL 0 or Super NAV 5). Expected: the recomputed entry is again a terminal intersection of the
  same airport, still not in the user database. Pinned in Tasks 2 and 4.
- **An airport ident longer than four characters in the arc entry's ICAO.** The deprecated `icao` string is built with
  `buildIcaoWithAirport`, which only concatenates, so it cannot throw; `icaoStruct` is the value the code compares. No
  extra test; the reviewer checks no V1 conversion (`ICAO.valueToStringV1`) is applied to the entry.

---

### Task 1: No ident search returns a coded terminal intersection (rule R2)

**Amended 2026-11-28 (second time), superseding the earlier Task 1 text.** The KLN 89 trainer hides only the coded
approach points (CF12, MA12, FF05, RW27, D104U, D159G: terminal fixes whose ident contains a digit). Named fixes that
are terminal-only in today's data (PEENA, POBER, WAUKE) are ordinary INTs there, and an en-route INT with digits
(D104G) is found. So the rule is R2, and no airport is ever loaded: the per-airport SID/STAR check of the WIP commit
8bf5ab76 goes (its sim cost: 180-290 ms frame stalls per 50 airports). The existing WIP code on the branch is the
starting point; remove what this text no longer asks for (the airport cache, the `legsOf` export if nothing else uses
it, the SID/STAR tests).

**Files:**
- Modify: `kln90b/data/navdata/IcaoBuilder.ts`, `kln90b/data/navdata/KLNFacilityLoader.ts`,
  `kln90b/data/navdata/Scanlist.ts`, `kln90b/services/FlyOverWaypoints.ts` (revert the export if unused)
- Test: `test/unit/data/navdata/KLNFacilityLoader.test.ts`, `test/unit/data/navdata/Scanlist.test.ts`,
  `test/render/pages/right/IntPage.test.ts`, and the #77 fixtures (see Step 5)

**Interfaces:**
- Produces: `export function isTerminalIntersection(icao: IcaoValue): boolean` (type `W`, airport non-empty; Task 3
  uses it for the boot restore) and `export function isCodedTerminalIntersection(icao: IcaoValue): boolean` (a terminal
  intersection whose ident contains a digit `0`-`9`), both in `IcaoBuilder.ts`. Task 2b uses the second for the ACT
  letter.
- `KLNFacilityLoader.searchByIdentWithIcaoStructs(filter, ident, maxItems)`: drops coded terminal intersections and
  widens its sim request (multiply by 4) while the kept results are fewer than `maxItems` and the sim's answer was
  full, up to `MAX_TERMINAL_WIDENED_SEARCH = 4000` (the longest hidden run in today's data is about 1940, prefix `FD`).
  Every caller outside `Scanlist` uses it: autofill and ENT in `WaypointEditor`, `WaypointSelector`,
  `UniqueIdentGenerator`, and `findNearestFacilitiesByIdent` (the duplicate page).
- `KLNFacilityLoader.searchByIdentWithIcaoStructsUnfiltered(filter, ident, maxItems)`: today's raw merge of the sim's
  answer and the user waypoints, no filter, no widening. `Scanlist` calls only this one, decides whether an answer may
  be cut from its raw length (as today), and drops coded terminal intersections afterwards, at the places where its
  database-only lists already drop user waypoints. The sim's answer is sorted by ident, and a cut answer keeps the first
  idents (sim check 2026-11-28).

- [ ] **Step 1: Write the failing unit tests** (`KLNFacilityLoader.test.ts`, describe
  `KLNFacilityLoader.searchByIdentWithIcaoStructs, coded terminal intersections (the KLN 89 trainer, 2026-11-28, #542)`):
  - `hides a terminal intersection with a digit in its ident (CF12) from the intersection search and the search of all types`:
    `intersection('CF12', …, {airport: 'KPRC'})` and `intersection('CF13', …)`: `'CF1'` gives `['CF13 W K1']` for both
    filters.
  - `finds a terminal intersection with an all-letter name (PEENA) like any intersection`: `intersection('PEENA', …,
    {airport: 'KOSH'})`: `'PEEN'` gives `['PEENA W K1']`.
  - `finds an en-route intersection with digits (D104G)`: no airport: found.
  - `finds the first visible intersection behind coded terminal ones when asked for one result` and
    `fills maxItems behind a run of coded terminal ones`: as the earlier versions, with coded idents (`AAA1`, `AAA2`
    terminal, `AAA3` en-route; `BA1`..`BA3` terminal, `BAD`, `BAE`, `BAF` en-route, maxItems 2 gives `['BAD', 'BAE']`).
  - `lists only the en-route intersection of an ident a coded terminal fix shares (3-15)`: `findNearestFacilitiesByIdent`.
  - `leaves the unfiltered search raw`: `searchByIdentWithIcaoStructsUnfiltered` returns the terminal `CF12`.
  The tests of the earlier version that use all-letter terminal fixes (`TERMA`, …) and the SID/STAR and load-once
  tests are removed or rewritten to coded idents.
- [ ] **Step 2: Write the failing Scanlist tests** (`Scanlist.test.ts`, with `MemoryFacilityClient` as the file does):
  - `scans across a run of coded terminal intersections longer than one search between two visible ones (#542)`: the
    visible `FC` and `FE` with more than `SEARCH_SIZE` coded terminal fixes `FD000`… between them: one step from `FC`
    reaches `FE`, and back.
  - `starts the index of a character at its first visible intersection when coded terminal ones come first (#542)`.
  - `never shows a coded terminal intersection while scanning (#542)`.
  Predict: all fail on the WIP code (the scan list either shows them or skips across the cut).
- [ ] **Step 3: Run** both files; expected FAIL as predicted.
- [ ] **Step 4: Implement** the predicates, the two loader methods, and the Scanlist change. Comments cite the trainer
  checks of 2026-11-26 and 2026-11-28, 3-15, 3-21 and 3-50; no manual text.
- [ ] **Step 5: The #77 fixtures.** `WaypointTypePage.test.ts` (`DF1`, `DF4`) and `FlightplanEdit.test.ts` (`TFO1`)
  use coded terminal idents that R2 now hides. Rename them to all-letter idents (`DFAAA`, `DFDDD`, `TFOAA`) and every
  expected screen row that shows them, changing nothing else. Their subject, the #77 type question for a terminal
  fly-over fix, is unchanged; a coded one can no longer be typed.
- [ ] **Step 6: Render test** (`IntPage.test.ts`): `does not find a coded terminal intersection by its ident (CF12, the
  KLN 89 trainer, 2026-11-26, #542)` (replace the earlier `TERMA` version), and
  `finds a named terminal intersection by its ident (PEENA, the KLN 89 trainer, 2026-11-28, #542)`.
- [ ] **Step 7: Verify:** `npx tsc --noEmit`, `npm test` fully green.
- [ ] **Step 8: Commit** `WIP #542 task 1 rework: hide coded terminal intersections (R2) without airport loads`.

### Task 2: The DME arc entry is a terminal intersection outside the user database

**Files:**
- Modify: `kln90b/data/navdata/SidStar.ts` (`getArcEntryData` ~:868-970, `recalculateArcEntryData` ~:209-300, its
  caller ~:823)
- Modify: `kln90b/services/EfbRouteResolver.ts:236-262` (`procedureSegment`)
- Modify: `kln90b/pages/right/SupPage.tsx:249-266` (remove `isArcEntryOfFpl0` and its use)
- Test: `test/unit/data/navdata/SidStar.test.ts`, `test/render/pages/right/ActPage.test.ts`,
  `test/render/pages/right/SupPage.test.ts`, `test/render/services/KlnEfbLoader.test.ts`,
  `test/render/services/TemporaryWaypointDeleter.test.ts`

**Interfaces:**
- Produces: `private static buildArcEntryFacility(vor: VorFacility, airportIdent: string, point: LatLonInterface, radialTrue: number, distNm: number): IntersectionFacility`
  in `SidStar`. `getArcEntryData` gains a parameter `airportIdent: string` (the caller passes
  `facility.icaoStruct.ident`, the procedure's airport). `recalculateArcEntryData` takes the airport from
  `arcData.entryFacility.icaoStruct.airport`.
- The facility: `icaoStruct = ICAO.value('W', vor.icaoStruct.region, airportIdent, getArcEntryName(...))`,
  `icao = buildIcaoWithAirport('W', vor.icaoStruct.region, airportIdent.padEnd(4, ' '), ident)`, `name: ''`, `city: ''`,
  `region: vor.icaoStruct.region`, `routes: []`, `type: IntersectionType.Unnamed`, and the arc VOR in the reference
  fields: `nearestVorICAOStruct = vor.icaoStruct`, `nearestVorICAO = vor.icao`, `nearestVorType = vor.type`,
  `nearestVorFrequencyMHz = vor.freqMHz`, `nearestVorFrequencyBCD16 = vor.freqBCD16`,
  `nearestVorTrueRadial = radialTrue`, `nearestVorMagneticRadial = SidStar.magneticRadial(radialTrue, vor)`,
  `nearestVorDistance` in **meters** (the SDK's unit for this field).

- [ ] **Step 1: Write the failing unit tests** in `SidStar.test.ts`, inside `describe('the entry of an arc (1ef2a35)')`:
  `it('makes the entry a terminal intersection of the procedure\'s airport, with the arc VOR as its reference (6-6, the KLN 89 trainer, 2026-11-26, #542)')`
  converting `arcApproach(LEFT, 270, 180)` at `at(225, 20)`: the entry's `icaoStruct` has type `'W'`, airport `'KPRC'`,
  region `abc.icaoStruct.region`, ident `'D225J'`; `nearestVorICAOStruct` equals `abc.icaoStruct`
  (`ICAO.valueEquals`); `UnitType.METER.convertTo(nearestVorDistance, UnitType.NMILE)` is close to 10.
  And in `describe('SidStar.recalculateArcEntryData …')`: `it('keeps a recalculated entry a terminal intersection of the same airport (6-17, #542)')`:
  type `'W'`, airport equal to the input entry's airport.
  Update the existing tests that read `reference1Radial` / `reference1Distance` to `nearestVorTrueRadial` /
  `nearestVorDistance` (meters, converted to NM in the assertion); their expected numbers do not change.

- [ ] **Step 2: Run** `npx vitest run test/unit/data/navdata/SidStar.test.ts`. Expected: the new and the updated tests
  FAIL.

- [ ] **Step 3: Implement** `buildArcEntryFacility`, use it in both places, and delete both repository adds (the live one
  in `getArcEntryData` and the commented-out one in `recalculateArcEntryData`). Comments cite 6-6, 6-16, 6-17 and the
  trainer checks of 2026-11-26 and 2026-11-28.

- [ ] **Step 4: Run** the SidStar tests. Expected: PASS.

- [ ] **Step 5: Write the failing render tests:**
  - `ActPage.test.ts`, describe `ACT page of a DME arc entry (#490)` → rename to `(#490, #542)` and add
    `it('shows the DME arc entry as a terminal waypoint, T, with no position field under the cursor (4-10, the KLN 89 trainer, 2026-11-26, #542)')`
    with the setup of the existing test in that describe: row 0 equals `'  1 D225J T'` (the entry is waypoint 1, the
    active one is ARCEN; check the exact padding against the `TERMA` test, `'› 2 TERMA T'`); then right CRSR and
    eight outer steps collect `unit.panel.focused('R').row`, and rows 2 to 5 (RAD, DIS, LAT, LON) never appear.
    The existing characterization (REF shows the nearest VOR NER) stays as is.
  - `SupPage.test.ts`: replace the describe `SUP page of a DME arc entry (#510)` with
    `SUP page and the DME arc entry (#542)`, `it('does not find the DME arc entry of FPL 0 by its ident (the KLN 89 trainer, 2026-11-26, #542)')`:
    the same setup; enter the entry's ident on SUP; the page shows the creation state of an unknown ident, not the
    entry (use the assertion the file uses for an unknown ident); `unit.errors` is `[]`.
  - A test that the entry is not a user waypoint after the load: in `ActPage.test.ts`'s same describe,
    `it('keeps the DME arc entry out of the user waypoints (OTH 3, 5-20, #542)')`: after `loadProcedure`,
    `userWaypoints(unit)` (from `test/harness/readers.ts`) is `[]`.
  - `KlnEfbLoader.test.ts`, describe `the DME arc entry of an approach`: replace its three tests by
    `it('never puts the DME arc entry of an imported approach into the user waypoints (#542)')` (the RNAV import:
    `xyWaypoints(unit)` is `[]`, and FPL 0's entry has `icaoStruct.type` `'W'` and airport `'KBBB'`) and
    `it('leaves the user waypoints empty after a skipped approach with an arc (#542)')` (the ILS import:
    `xyWaypoints(unit)` is `[]`). Update the block's comment: the design §6 note about SidStar adding the entry no
    longer holds.
  - `TemporaryWaypointDeleter.test.ts`: delete the two arc-entry tests (from the comment above
    `deletes the entry waypoint of a DME arc …` to the end of the `it.each` that follows) and the arc-entry mention in
    the file's header comment. Their subject, an arc entry in the repository, no longer exists; the test
    `deletes a saved temporary waypoint that no saved flight plan holds at the boot (#193)` still covers an `XY` entry an
    older version saved.

- [ ] **Step 6: Run** the five test files. Expected: the new ones FAIL before Step 7 only where Step 3 does not already
  satisfy them; after Step 7 all PASS.

- [ ] **Step 7: Implement** the rest: in `EfbRouteResolver.procedureSegment` remove the collection of arc entries into
  `created` and the `held` set it needs (fix the method's doc comment); in `SupPage.tsx` remove `isArcEntryOfFpl0` and
  make `editable` simply `isUserWaypoint(facility)` (keep a short comment that the arc entry is a terminal intersection
  since #542, so the SUP page never holds it).

- [ ] **Step 8: Run** `npm test`. Expected: green. Fix any other test that expected the entry in the repository or as a
  `U` facility by asserting the new shape, not by loosening the assertion.

- [ ] **Step 9: Stage.** Do not commit.

### Task 2b: The ACT letter of terminal fixes and of the DME arc entry

**Files:**
- Modify: `kln90b/pages/right/IntPage.tsx:80-85`, `kln90b/data/navdata/SidStar.ts` (`ArcData`, `getArcEntryData`
  and its caller, `recalculateArcEntryData`)
- Test: `test/render/pages/right/ActPage.test.ts`, `test/unit/data/navdata/SidStar.test.ts`

**Interfaces:**
- Consumes: `isCodedTerminalIntersection(icao)` from Task 1.
- Produces: `ArcData.entryTerminal: boolean`: true when the entry takes `T`. It is
  `isCodedTerminalIntersection(<the fix the entry replaces>.icaoStruct)` for the start fix or IAF the entry replaces
  (`originalEntry` in the caller); `true` when it replaces none (an arc after an arc). `recalculateArcEntryData` keeps
  the value.

Evidence: the KLN 89 trainer, 2026-11-28: ACT shows `T` only for the coded approach points; PEENA, POBER and WAUKE
(terminal-only today, ordinary INTs in its database) show `I`. The arc entry `D159Gi` showed `I` after the IAF D271G
(an en-route INT), on two loads, while `D028Ui` showed `T` after the IAF D104U (a coded terminal fix); one case each,
the maintainer chose to follow it.

- [ ] **Step 1: Failing tests:**
  - `ActPage.test.ts`: the existing `shows T for a terminal waypoint` (TERMA, all letters) becomes
    `shows I for a named terminal waypoint (the KLN 89 trainer, 2026-11-28, #542)` with the expected row
    `'› 2 TERMA I'`; a new `shows T for a coded terminal waypoint (CF12, 4-10, the KLN 89 trainer, #542)` with
    `ICAO.value('W', region, 'KAAA', 'CF12')` and the row of the same layout (check the padding against the TERMA row).
  - `ActPage.test.ts`, describe `ACT page of a DME arc entry (#490, #542)`: the existing T test uses `arcWorld`, whose
    IAF `ARCBG` is an en-route INT, so its expected row becomes `'  1 D225J I'`
    (`… takes the letter of the en-route IAF it replaces, I (the KLN 89 trainer, 2026-11-28, #542)`), and a new test
    with the IAF as a coded terminal fix (airport `KPRC`, an ident with a digit; add a variant of `arcWorld` in the test
    file, not in `fixtures.ts`) expects `T`.
  - `SidStar.test.ts`: `entryTerminal` is false after an en-route IAF, true after a coded terminal IAF, true for an arc
    after an arc, and kept by `recalculateArcEntryData`.
- [ ] **Step 2: Run**, expected FAIL.
- [ ] **Step 3: Implement:** `IntPage` shows `T` when the facility is a coded terminal intersection, or when it is the
  arc entry of the FPL 0 leg the ACT page shows and that leg's `arcData.entryTerminal` is true; `I` otherwise (on the ACT
  page only, as today). Comment: 4-10 and the trainer check.
- [ ] **Step 4: Verify** `npx tsc --noEmit` and `npm test` fully green; commit
  `WIP #542 task 2b: the ACT letter follows the coded terminal points, and the arc entry takes the letter of the fix it replaces`.

### Task 3: Boot restore, docs, trainer record, and the #542 commit

**Files:**
- Modify: `kln90b/KLN90BCore.ts:360-378` (the restore of the last active waypoint)
- Modify: `docs/architecture.md` (around :806-816, :1218, :1279), `test/README.md:332` (if it calls the entry a user
  waypoint), `CLAUDE.md:123` (only if the `XY` sentence mentions arc entries; it does not today)
- Modify: `docs/kln89-trainer-record.md` (a new dated block)
- Test: `test/render/KLN90BCore.userDataConversion.test.ts`

**Interfaces:**
- Consumes: `isTerminalIntersection(icao: IcaoValue): boolean` from Task 1.

- [ ] **Step 1: Write the failing test** next to the #421 tests:
  `it('posts no WAYPOINT DELETED for a last active DME arc entry, which no database holds (B-4, #542)')`: storage
  `{activeWaypoint: ICAO.valueToStringV2(ICAO.value('W', 'K1', 'KPRC', 'D225J'))}`, facilities `[]`; no message
  containing `DELETED`, and `lastactiveWaypoint` is null. The existing #421 tests must stay green (a missing en-route
  waypoint still reports).

- [ ] **Step 2: Run** `npx vitest run test/render/KLN90BCore.userDataConversion.test.ts`. Expected: the new test FAILS
  with `WAYPOINT D225J DELETED`.

- [ ] **Step 3: Implement:** in the catch of the restore, skip the message when `isTerminalIntersection(lastActiveValue)`.
  Comment: a terminal waypoint lives only in a procedure, which a sim restart removes anyway (6-5); a generated arc entry
  is in no database at all.

- [ ] **Step 4: Run** the file. Expected: PASS.

- [ ] **Step 5: Docs.** `docs/architecture.md`: the arc entry is a terminal intersection (type `W`, the procedure's
  airport) outside the repository; temporary `XY` waypoints are the EFB lat/lon, Reference and Center ones; the EFB
  import no longer lists arc entries as created; `KLNFacilityLoader`'s ident search drops terminal-only intersections
  and widens its request. `test/README.md:332`: fix the entry's description if it calls it a user waypoint.

- [ ] **Step 6: Trainer record.** Add a block `**2026-11-28** (an agent check: terminal waypoints as a category, #542)`
  to `docs/kln89-trainer-record.md`, in the style of the 2026-11-26 blocks, from the report in the session scratchpad
  (`trainer-542-report.md`): the terminal-only fixes found by no lookup (INT, USR, typed D->, FPL 1, autofill, NRST INT),
  HENNI as an ordinary INT with `I`, a same-named user waypoint with no duplicate page, the ACT letters and that only
  `Leg` and the To/Fr bearing take the cursor, the inconclusive power cycle, the AVsoftech notes (unreliable), and the
  "Left behind" line. Paraphrase; no manual text. Add a second block for the SID/STAR check of the same day
  (`trainer-sidstar-report.md`): the 89's only STAR, TRUDO1 at KMKE, uses ordinary INTs that every lookup finds and ACT
  shows as `I`; no type question appeared; neither trainer has a terminal-only SID/STAR fix, so the question is open.
  And a third block from `trainer-named-terminal-report.md`: no all-letter fix shows `T` (the airports and approaches
  checked), the named fixes that are terminal-only today are ordinary INTs (`I`, found by every lookup), the hidden
  points all have coded idents, D104G is found, the locators are NDB and INT under the fix name, and the arc entry's
  letter followed the IAF it replaced (`D159Gi I`, two loads). Mention that the replacement of an approach sometimes
  made an approach row active (not followed up).

- [ ] **Step 7: Verify:** `npx tsc --noEmit` clean; `npm test` green; `npm run build` succeeds (no new circular
  dependency warning compared with master).

- [ ] **Step 8: Commit** everything staged since Task 1:

```bash
git commit -m "fixes #542 the DME arc entry is a terminal intersection outside the user database, and no ident search finds terminal waypoints

<body: what changed in two or three lines; that it also removes the two arc cases of #512; the trainer check of 2026-11-28 and the sim check of the search>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: A full user database replaces a waypoint of the same name (#512)

**Files:**
- Modify: `kln90b/data/navdata/KLNFacilityRepository.ts:330-332` (`addToRepo`)
- Test: `test/unit/data/navdata/KLNFacilityRepository.test.ts`, `test/render/controls/FlightplanList.test.ts`

- [ ] **Step 1: Write the failing unit test** in `describe('KLNFacilityRepository capacity')`:
  `it('replaces a waypoint of the same ICAO in a full database (#512)')`: 250 `sup` waypoints `W0`…`W249`, then
  `repo.add(sup('W0', 48, 9))` does not throw, `repo.size()` is 250, and `repo.get(ICAO.value('U', 'XX', '', 'W0'))!.lat`
  is 48. The test `holds 250 user waypoints and refuses the 251st` must stay green.

- [ ] **Step 2: Run** `npx vitest run test/unit/data/navdata/KLNFacilityRepository.test.ts`. Expected: FAIL with
  `Repository is full`.

- [ ] **Step 3: Implement:** check the limit only when the uid is not yet in its type's map.

- [ ] **Step 4: Write the render tests of #512's two reproductions** in `FlightplanList.test.ts`, describe
  `FlightplanList, MOVE ? on a DME arc entry (6-17, #134)`:
  - `it('keeps the moved entry out of the user waypoints, old and new (#512, #542)')`: `moveQuestion()`, ENT, advance
    500 ms; FPL 0 is `['D205J', …]` and `userWaypoints(unit)` is `[]`.
  - `it('loads the arc with a full user database, without an error and without storing the entry (#512, #542)')`: boot
    as `moveQuestion` does, plus 250 saved user waypoints (`savedUserWaypoints` from `test/harness/storage.ts`, idents
    built in a loop); after `loadProcedure('APT 8')` FPL 0 starts with `'D225J'`, `userWaypoints(unit)` has 250 entries
    none of which is named `D225J`, and `unit.errors` is `[]`.
  These pass already because of the #542 commit. Prove they bite: temporarily restore the repository add in
  `SidStar.getArcEntryData` (`this.facilityRepository.add(entryFacility)` in a try/catch), run them, see the first FAIL
  on an extra user waypoint (the second may stay green because the full database swallows the add, which is #512's bug
  itself: record which), then revert with `git checkout -- kln90b/data/navdata/SidStar.ts` and confirm `git diff` shows
  only the intended changes.

- [ ] **Step 5: Verify:** `npx tsc --noEmit`, `npm test`, `npm run build`.

- [ ] **Step 6: Commit:**

```bash
git commit -m "fixes #512 a full user database replaces a waypoint of the same name, and the DME arc entry stays out of it

<body: the #542 commit took the arc entry out of the user database, which removes the silent drop in a full database and the moved entry that was never stored; this commit adds the replacement and the tests of both reproductions>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: Pin #546

**Files:**
- Test: `test/render/pages/right/ActPage.test.ts`

- [ ] **Step 1: Write the pin** next to `shows T for a terminal waypoint`:
  `it.fails('takes no cursor on REF of an intersection on the ACT page (the KLN 89 trainer, 2026-11-28, #546)')`: the
  `TERMA` setup of that test (`bootOnAct([kaaa, terma], [kaaa, terma])`); right CRSR; collect
  `unit.panel.focused('R').row` over eight outer steps; expect the rows not to contain 1 (REF). Passing sibling:
  `shows T for a terminal waypoint`.

- [ ] **Step 2: Prove it:** run it (reported as an expected failure, green). Temporarily set
  `this.children.get("ref").isReadonly = true` on the ACT page in `IntPage.redraw` (`activeIdx !== -1`), run again:
  the pin turns red ("expected to fail"). Revert with `git checkout -- kln90b/pages/right/IntPage.tsx`; `git diff`
  shows only the test.

- [ ] **Step 3: Verify** `npm test` green, then commit:

```bash
git commit -m "references #546 pin: the ACT page of an intersection lets REF take the cursor

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
