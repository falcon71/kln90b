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

### Task 1: No ident search returns a terminal-only intersection

**Files:**
- Modify: `kln90b/data/navdata/KLNFacilityLoader.ts:271-310` (`searchByIdentWithIcaoStructs`)
- Test: `test/unit/data/navdata/KLNFacilityLoader.test.ts`, `test/render/pages/right/IntPage.test.ts`

**Interfaces:**
- Produces: `export function isTerminalIntersection(icao: IcaoValue): boolean` in `kln90b/data/navdata/IcaoBuilder.ts`:
  true when `icao.type === 'W'` and `icao.airport.trim() !== ''`. Task 3 uses it.

- [ ] **Step 1: Write the failing unit tests** in a new describe
  `KLNFacilityLoader.searchByIdentWithIcaoStructs, terminal waypoints (the KLN 89 trainer, 2026-11-28, #542)`, using
  `setup()` and `intersection(ident, lat, lon, {airport: 'KPRC'})` from the builders:

```ts
it('drops a terminal-only intersection from the intersection search and the search of all types (#542)', async () => {
    const {loader} = setup([intersection('TERMA', 47, 8, {airport: 'KPRC'}), intersection('TERMB', 47.1, 8)]);
    expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'TERM')).map(describeIcao)).toEqual(['TERMB W K1']);
    expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.All, 'TERM')).map(describeIcao)).toEqual(['TERMB W K1']);
});
it('finds the en-route intersection behind terminal ones when asked for one result (Scanlist index search, #542)', async () => {
    const {loader} = setup([
        intersection('AAAA', 47, 8, {airport: 'KPRC'}), intersection('AAAB', 47, 8, {airport: 'KPRC'}), intersection('AAAC', 47, 8),
    ]);
    expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'A', 1)).map(describeIcao)).toEqual(['AAAC W K1']);
});
it('fills maxItems with en-route intersections when terminal ones come first (#542)', async () => {
    const {loader} = setup([
        ...['BAAA', 'BAAB', 'BAAC'].map(i => intersection(i, 47, 8, {airport: 'KPRC'})),
        ...['BAAD', 'BAAE', 'BAAF'].map(i => intersection(i, 47, 8)),
    ]);
    expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'B', 2)).map(icao => icao.ident)).toEqual(['BAAD', 'BAAE']);
});
it('lists only the en-route intersection of an ident a terminal fix shares, so no duplicate page (3-15, #542)', async () => {
    const {loader} = setup([intersection('DUPE', 47, 8, {airport: 'KPRC'}), intersection('DUPE', 47.5, 8)]);
    const found = await loader.findNearestFacilitiesByIdent(FacilitySearchType.Intersection, 'DUPE', 47, 8);
    expect(found.map(f => f.lat)).toEqual([47.5]);
});
```

  Predict: all four fail before the change; the existing describe of the file stays green after it.

- [ ] **Step 2: Run** `npx vitest run test/unit/data/navdata/KLNFacilityLoader.test.ts`. Expected: the four new tests
  FAIL (terminal results present, or `[]` for the one-result search after a naive filter).

- [ ] **Step 3: Implement** `isTerminalIntersection` in `IcaoBuilder.ts`, and the filter in
  `searchByIdentWithIcaoStructs`: drop terminal intersections from the sim's answer before the repository merge. The
  sim cuts its answer at the requested count, so widen when the filter leaves too few:

```ts
let request = maxItems;
let raw = await this.actualFacilityLoader.searchByIdentWithIcaoStructs(filter, ident, request);
let kept = raw.filter(icao => !isTerminalIntersection(icao));
while (kept.length < maxItems && raw.length >= request && request < MAX_TERMINAL_WIDENED_SEARCH) {
    request = Math.min(request * 4, MAX_TERMINAL_WIDENED_SEARCH);
    raw = await this.actualFacilityLoader.searchByIdentWithIcaoStructs(filter, ident, request);
    kept = raw.filter(icao => !isTerminalIntersection(icao));
}
const results = kept.slice(0, maxItems);
```

  `MAX_TERMINAL_WIDENED_SEARCH = 1000` as a module constant. The comment cites the KLN 89 trainer check of 2026-11-28
  (terminal-only fixes are found by no ident lookup) and the sim check of the same day (the sim's search returns them).

- [ ] **Step 4: Write a render test** in `test/render/pages/right/IntPage.test.ts`:
  `it('does not find a terminal-only intersection by its ident (the KLN 89 trainer, 2026-11-28, #542)')`. Boot with
  facilities `[intersection('TERMA', 47.5, 8.5, {airport: 'KPRC'})]`, select `INT  ` on the right, cursor, enter
  `TERMA`. Assert the page shows what it shows for an unknown ident (copy the assertion of the file's existing
  unknown-ident or creation-prompt test), and `unit.errors` is `[]`.

- [ ] **Step 5: Run** `npx vitest run test/unit/data/navdata/KLNFacilityLoader.test.ts test/render/pages/right/IntPage.test.ts test/unit/data/navdata/Scanlist.test.ts test/unit/data/navdata/ScanlistStress.test.ts`.
  Expected: PASS.

- [ ] **Step 6: Stage** (`git add` the files). Do not commit.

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
  "Left behind" line. Paraphrase; no manual text.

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
