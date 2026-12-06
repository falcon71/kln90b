# Session 7a of the KLN 89: nearest — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** NRST and ENT show the nearest airport; the nine-nearest lists of APT, VOR, NDB, INT and USR stand in front of
their scan lists with the rank, the nearest layouts, the continuous nearest airport and SET 6.

**Architecture:** The KLN 90B's `NearestList` moves to `klncore` after a cut (a position function and the core's
settings type instead of `Sensors` and `KLN90BUserSettings`), then gains additive options. The KLN 89 assembles five
lists, keeps a `nearest` flag in each waypoint type's state, looks the rank up in the list each display tick, and adds
the NRST menu (a pushed page) and SET 6.

**Tech Stack:** TypeScript (es2017), MSFS Avionics Framework (`@microsoft/msfs-sdk`, FSComponent JSX), Vitest (`unit`,
`render` stages), the headless harness of `kln89/test/harness/`.

**Spec:** [kln89/docs/superpowers/specs/2026-12-06-session-7a-nearest-design.md](../specs/2026-12-06-session-7a-nearest-design.md).
Read it with this plan; section numbers below (§6, §8.4) are its sections. Read the three CLAUDE.md files (root,
`kln89/`, `klncore/`) before the first task.

## Global Constraints

- Branch `kln89-session7a-nearest`; never push; one commit per task (the cut and the move each a commit of their own).
- Commit messages are plain sentences ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `target: es2017`: no `flatMap`, `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally` in shipped sources;
  `npm run typecheck` checks it.
- A cut or a move changes no behavior: the KLN 90B's suite passes unchanged (`npm test -w kln90b`).
- After any core change, run `npm test -w klncore`, `npm test -w kln90b` and `npm test -w kln89`.
- The KLN 89's text is its own; page numbers in comments are KLN 89 guide pages; in `klncore` every page number names
  its guide (`KLN 90B 3-22`, `KLN 89 3-28`).
- DOM changes only in display ticks; state that outlives a page in the volatile memory; settings keys start with
  `KLN89B.`.
- Special glyphs as `\u` escapes; after edits, search `src/` and `test/` for characters above U+007F with Node
  (kln89/CLAUDE.md, "Conventions").
- No counts of growing collections in prose (comments, docs).
- Values pinned by the spec: radius 200 NM, nine entries, KLN 89 period 16 000 ms, KLN 90B period 10 000 ms, rank in
  screen cell 14, SET 6 length 1000–5000 ft step 100 / 300–1500 m step 100 shown `0300m`, defaults 1000 ft and ANY,
  `No Nrst` as the scratchpad message `No` / `Nrst`.

## Review Focus

1. **A list answer arriving while a page shows a nearest waypoint** (the rank changes, the waypoint leaves): the page
   keeps its waypoint and turns plain, never jumps (§8.3) — tested in Task 6 (`keeps the airport when the ranking
   changes`, `turns plain when the waypoint leaves the nine`).
2. **NRST with the cursor on and an entry in progress** below: the entry is cancelled, the menu shows, CLR comes back
   with the cursor off and the old waypoint — Task 10 (`cancels an ident entry below`).
3. **A SET 8 unit change with a SET 6 length that is not a whole 100 of the other unit** (600 m → 2000 ft): the page,
   the filter and the next step agree — Task 11 (`converts a meter length to feet when SET 8 changes`).
4. **A power cycle on a nearest page:** the type comes back plain on the same waypoint — Task 6 (`comes back plain after
   a power cycle`).
5. **The scan into an empty nearest list and out of a one-entry list** — Task 9 (`does nothing counter-clockwise at the
   first entry with an empty list`, `leaves a list of one clockwise to the first entry`).

---

### Task 1: Cut `NearestList` in the KLN 90B (no behavior change)

**Files:**
- Modify: `kln90b/src/data/navdata/NearestList.ts`
- Modify: `klncore/src/settings/CoreUserSettings.ts` (two settings)
- Create: `klncore/src/data/navdata/NearestSurfaces.ts` (`SURFACE_HRD`, `SURFACE_HRD_SFT`), or put them in the core
  settings file; the builder's choice
- Modify: `kln90b/src/settings/KLN90BUserSettings.ts`, `kln90b/src/pages/left/Set3Page.tsx`, `kln90b/src/KLN90BCore.ts`
- Test: the KLN 90B's suite, unchanged

**Interfaces:**
- Produces: `CoreUserSettingsTypes.nearestAptSurface: boolean` and `.nearestAptMinRunwayLength: number` (feet), each
  documented "(NearestList)". The list's constructor becomes
  `(facilityLoader: FacilityClient, position: () => LatLonInterface, searchType, facilityType, userSettings: UserSettingManager<CoreUserSettingsTypes>)`.
  `Nearestlists` (the KLN 90B's assembly) passes `() => sensors.in.gps.coords` and its settings through a variable typed
  `UserSettingManager<CoreUserSettingsTypes>` (the `tryGetSetting` note of kln89/CLAUDE.md).

- [ ] **Step 1:** Make the cut. `updateBearingDistance` builds its `GeoPoint` from `position()`; nothing else changes.
- [ ] **Step 2:** Run `npm run typecheck` and `npm test -w kln90b`. Expected: green, no test file changed.
- [ ] **Step 3:** Commit: "Cut the nearest lists of the KLN 90B from its sensors and settings, for the move to the core".

### Task 2: Move `NearestList.ts` and `Bearing.ts` to the core

**Files:**
- Move: `kln90b/src/data/navdata/NearestList.ts` → `klncore/src/data/navdata/NearestList.ts`, without `Nearestlists`,
  which stays in the KLN 90B (in `kln90b/src/data/navdata/Nearestlists.ts`, or left in a slimmed file there)
- Move: `kln90b/src/data/navdata/Bearing.ts` → `klncore/src/data/navdata/Bearing.ts` (the list imports it)
- Move: `kln90b/test/unit/data/navdata/NearestListSurfaces.test.ts` → `klncore/test/unit/data/navdata/` if it imports
  nothing of the KLN 90B; otherwise it stays
- Modify: every importer in `kln90b/src` and `kln90b/test` (`@klncore/data/navdata/NearestList`, `.../Bearing`)

**Interfaces:**
- Produces: `@klncore/data/navdata/NearestList` exporting `NearestList` (abstract), `AirportNearestList`,
  `VorNearestList`, `NdbNearestList`, `NearestWpt`, `HARD_SURFACE_MASK`, `unpackFacility`, `isNearestWpt`;
  `@klncore/data/navdata/Bearing` exporting `bearingBetween`.

- [ ] **Step 1:** `git mv` both files, fix the imports, and turn the comments' page numbers into named ones
  (`KLN 90B 3-22`).
- [ ] **Step 2:** Run `npm run typecheck`, `npm test -w klncore`, `npm test -w kln90b`. Expected: green.
- [ ] **Step 3:** Commit: "Move the nearest lists and the bearing between two points to the core". Check
  `git show --stat -M HEAD` lists both as renames.

### Task 3: Core options of the nearest list

**Files:**
- Modify: `klncore/src/data/navdata/NearestList.ts`
- Test: `klncore/test/unit/data/navdata/NearestList.test.ts` (new; over `MemoryFacilityClient` and the fake clock
  of `@klncore/testing`)

**Interfaces:**
- Produces:
  - `export interface NearestListOptions { periodMs: number; searchAtOnce: boolean }` and
    `export const KLN90B_NEAREST_OPTIONS: NearestListOptions = {periodMs: 10000, searchAtOnce: false}`; an optional last
    constructor parameter `options: NearestListOptions = KLN90B_NEAREST_OPTIONS` on `NearestList` and its subclasses.
    (Name the constant after the behavior if a reviewer objects to the unit's name; `{periodMs: 10000, searchAtOnce: false}`
    is the default either way.)
  - `public requestSearch(): void`: the next `tick()` searches whatever the timer (once the session exists).
  - `protected searchSize(): number` (default 9): `maxItems` of the session's search.
  - `protected keeps(icao: IcaoValue): boolean` (default true): a result it refuses is never loaded or listed.
  - `AirportNearestList.minRunwayLengthFt(): number` (protected, default the setting), read by `updateFilters`.
  - `searchAtOnce: true`: the first `tick()` after `init()` resolved searches.

- [ ] **Step 1: Write the failing tests** (`NearestList.test.ts`), with a VOR list over three VORs and a fake position:
  - `searches first after one period by default` — after `init()`, ticks of `TICK_TIME_CALC` up to 9 s: list empty;
    at 10 s: the nearest VOR first.
  - `searches at the first tick with searchAtOnce` — options `{periodMs: 16000, searchAtOnce: true}`: one tick after
    init lists them; moving the position so another VOR is nearest, the order changes by bearing/distance refresh but
    a VOR outside the old result appears only at 16 s, not at 10 s.
  - `searches at the next tick after requestSearch` — between periods, `requestSearch()` then one tick lists a VOR
    added to the database since the last search.
  - `asks the session for searchSize results and drops what keeps refuses` — a subclass with `searchSize() = 30` and
    `keeps` refusing one ident: the refused facility is not in `getNearestList()`, and a farther one fills its place.
  - `filters by minRunwayLengthFt` — an airport subclass returning 3000: an airport with a 2500 ft runway is out, one
    with 3500 ft in.
- [ ] **Step 2:** Run `npx vitest run test/unit/data/navdata/NearestList.test.ts` in `klncore`. Expected: FAIL.
- [ ] **Step 3:** Implement the options and hooks; the KLN 90B passes nothing new.
- [ ] **Step 4:** Run the three projects' tests. Expected: green; the KLN 90B unchanged.
- [ ] **Step 5:** Commit: "The core's nearest list takes its period, an immediate first search, a search on request,
  a search size and a result filter".

### Task 4: Nearest sessions for intersections and user waypoints; `NearestUtils` without VOR searches

**Files:**
- Modify: `klncore/src/data/navdata/KLNFacilityLoader.ts` (`startRepoNearestSearchSession`)
- Modify: `klncore/src/data/navdata/KLNFacilityRepository.ts` (`KLNRepoSearchableFacilityTypes` gains
  `FacilityType.Intersection` if absent)
- Modify: `klncore/src/data/navdata/NearestUtils.ts`
- Test: `klncore/test/unit/data/navdata/KLNFacilityLoader.test.ts`, `NearestUtils.test.ts`

**Interfaces:**
- Produces: `startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Intersection)` returns the sim's session merged
  with the repository (`KLNCoherentNearestSearchSession`); `(FacilitySearchType.User)` returns the repository's session
  alone (`KLNNearestRepoFacilitySearchSession` over `FacilityType.USR`). `new NearestUtils(loader, {vorSearches: false})`
  opens no VOR session in `init()`; `getNearestVor` and `getNearestLowHighVor` then throw `Error('NearestUtils: VOR
  searches are off')`. The default `{vorSearches: true}` keeps the KLN 90B's behavior.

- [ ] **Step 1: Write the failing tests:**
  - `opens a nearest intersection search over the sim` — a memory client with two intersections: both come back, the
    nearer first after sorting by the caller.
  - `opens a nearest user waypoint search over the repository alone` — a user waypoint in the repository is added; a
    `FacilityType.USR` facility given only to the memory client is not.
  - `opens no VOR session without VOR searches` — a client counting `startNearestSearchSessionWithIcaoStructs` calls
    sees only the boundary session; `getNearestVor` rejects or throws with the message above.
- [ ] **Step 2:** Run them in `klncore`. Expected: FAIL (`Unsupported searchtype`).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the three projects' tests. Expected: green.
- [ ] **Step 5:** Commit: "The facility loader opens nearest searches for intersections and user waypoints, and
  NearestUtils can leave its VOR searches out".

### Task 5: The KLN 89's nearest lists and the SET 6 settings

**Files:**
- Create: `kln89/src/data/navdata/NearestLists.ts`
- Create: `kln89/src/data/NearestCriteria.ts` (the SET 6 length rules, used by the list and by SET 6)
- Modify: `kln89/src/settings/KLN89BUserSettings.ts` (`nearestAptMinRunwayLength` 1000, `nearestAptSurface`
  `SURFACE_HRD_SFT`)
- Modify: `kln89/src/KLN89BCore.ts` (build, `init()` in the background with `reportErrors`, calc tickables after
  `InputsTick`, `requestSearch()` on every power-on in `onPowerOn`, `NearestUtils` with `{vorSearches: false}`)
- Modify: `kln89/src/pages/Page.tsx` (`PageProps.nearestLists: NearestLists`)
- Test: `kln89/test/unit/data/NearestCriteria.test.ts`, `kln89/test/render/NearestLists.test.ts`
- Modify: `kln89/test/harness/navdata.ts`: airports near HOME whose idents sort after `ZYTL` (so earlier scans hold),
  among them one heliport, one turf field and one with a short runway; intersections near HOME including one coded
  terminal point (`isCodedTerminalIntersection`); document them in the comment of `testDatabase()`.

**Interfaces:**
- Produces:
  - `export type NearestType = 'APT' | 'VOR' | 'NDB' | 'INT' | 'USR'`.
  - `export class NearestLists { constructor(loader: KLNFacilityLoader, position: () => LatLonInterface, settings:
    UserSettingManager<KLN89BUserSettingsTypes>, unitFormat: UnitFormat); init(): Promise<unknown>; tickables():
    CalcTickable[]; list(type: NearestType): NearestWpt<Facility>[] /* rank order, at most nine */; requestSearch():
    void; updateAirportFilters(): void /* SET 6 changed: filters, then requestSearch */ }`.
  - `export const NEAREST_PERIOD_MS = 16000` (the trainer, 2026-12-06, medium), `export const INT_SEARCH_SIZE = 30`.
  - `NearestCriteria.ts`: `shownLength(feet: number, unit: AltitudeUnit): number` (the stored feet in the unit, rounded
    to 100, clamped to 1000–5000 or 300–1500); `stepLength(feet: number, unit: AltitudeUnit, step: 1 | -1): number`
    (the shown value plus 100 of the unit, wrapping at the range ends, back in feet); `filterLengthFt(feet: number,
    unit: AltitudeUnit): number` (the shown length in feet).
  - The INT list: `searchSize()` `INT_SEARCH_SIZE`, `keeps` refuses `isCodedTerminalIntersection`. The USR list keeps
    region `USER_WAYPOINT` only. The airport list overrides `minRunwayLengthFt()` with `filterLengthFt`.

- [ ] **Step 1: Write the failing unit tests** (`NearestCriteria.test.ts`): `shownLength(1000,'ft') === 1000`,
  `shownLength(5000,'m') === 1500`, `shownLength(600 / 0.3048,'ft') === 2000`, `shownLength(1000,'m') === 300`;
  `stepLength(5000,'ft',1) === 1000`, `stepLength(1000,'ft',-1) === 5000`, `shownLength(stepLength(1500/0.3048,'m',1),
  'm') === 300`, `shownLength(stepLength(984.25,'m',1),'m') === 400`; `filterLengthFt(1968.5,'ft') === 2000`.
- [ ] **Step 2: Write the failing render tests** (`NearestLists.test.ts`, a powered unit at HOME, ticks of 1 s):
  - `lists the nearest airports at the first calculation tick` — the nearest non-heliport near-HOME airport first.
  - `leaves heliports out` — the heliport, nearest of all, is not listed.
  - `leaves turf out with HRD` — setting `nearestAptSurface` to `SURFACE_HRD` and `updateAirportFilters()`: the turf
    field goes at the next tick.
  - `lists nine at most within 200 NM` — with ten VORs inside and one at 201 NM, nine are listed, the 201 NM one never.
  - `lists intersections without coded terminal points`.
  - `lists user waypoints from the repository` — `addUserWaypoint` near HOME: listed after the next search.
  - `searches again 16 s later, not 10 s` — a VOR added to the database is listed at 16 s, not at 10 s.
- [ ] **Step 3:** Run `npx vitest run test/unit/data/NearestCriteria.test.ts test/render/NearestLists.test.ts` in
  `kln89`. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run `npm test -w kln89` and `npm run typecheck`. Expected: green.
- [ ] **Step 6:** Commit: "The KLN 89's nearest lists of airports, VORs, NDBs, intersections and user waypoints".

### Task 6: The nearest state and the rank on every waypoint page

**Files:**
- Modify: `kln89/src/data/VolatileMemory.ts` (`WaypointPageState.nearest: boolean`, false when fresh and at a power-on)
- Create: `kln89/src/controls/RankField.tsx`
- Modify: `kln89/src/pages/WaypointPage.tsx`, and row 0 of every page in `AptPage.tsx`, `VorPage.tsx`, `NdbPage.tsx`,
  `IntPage.tsx`, `UsrPage.tsx` (the rank in screen cell 14 = page cell 7; check each row 0 for what stands there today)
- Test: `kln89/test/render/pages/NearestPages.test.ts` (new)

**Interfaces:**
- Consumes: `props.nearestLists.list(type)` (Task 5).
- Produces:
  - `WaypointPage.rank(): number | null` — 1-based position of the waypoint shown in its type's list while
    `state().nearest`, else null. A page shown for its approval or with its own state never has a rank.
  - `WaypointPage.showNearest(facility: T): void` — shows the waypoint as a nearest one: as `changeFacility` (saved as the
    last waypoint, the scan synced) and `nearest = true`. `changeFacility` and `makeCurrent` set `nearest = false`.
  - In `WaypointPage.tick`: while `nearest` and `rank()` is null, `nearest = false` and a redraw (§8.3).
  - `RankField implements Field`: `constructor(rank: () => number | null, stop: () => boolean)`; shows the digit or a
    blank; the digit goes dark on the dark tick; `isReadonly` is `!stop()` (the page refreshes its cursor fields when that
    changes); focused it has the data field's look (underline stays lit, `FieldLook`); the inner knob, CLR and ENT do
    nothing (return true for the knobs, so `MainPage` does not move on).
  - `WaypointPage.nearestType(): NearestType` (abstract, one per type class).

- [ ] **Step 1: Write the failing tests** (a powered unit at HOME on the test database; a helper
  `showNearest(unit, type)` sets the state as the menu will, through `mainPage(unit)` and the page, until Task 10):
  - `shows the rank in cell 14 on every page of the type` — APT 1 to 6, VOR 1 and 2, NDB 1 and 2, INT 1 and 2, USR 1 to
    3: screen cell 14 of row 0 is `1`.
  - `flashes the rank` — `flashLooks`: the digit dark on the dark tick, lit otherwise.
  - `keeps the airport when the ranking changes` — move the position so that the airport becomes rank 3; after a search,
    the same ident and `3` in cell 14.
  - `turns plain when the waypoint leaves the nine` — move so that it is tenth: the rank cell blank, the plain layout,
    and it stays plain when moved back (§8.3).
  - `shows no rank for a waypoint reached by its ident` — type the ident of rank 1: cell 14 blank.
  - `comes back plain after a power cycle` — `powerCycleToFrame`: same waypoint, no rank.
  - `drops the rank after a click on an ident cell` — CRSR, one inner click on cell 8: no rank.
- [ ] **Step 2:** Run `npx vitest run test/render/pages/NearestPages.test.ts` in `kln89`. Expected: FAIL.
- [ ] **Step 3:** Implement; keep the existing page tests green (cell 14 must stay blank on plain pages).
- [ ] **Step 4:** Run `npm test -w kln89`. Expected: green.
- [ ] **Step 5:** Commit: "The nearest state of the KLN 89's waypoint types and the rank on their pages".

### Task 7: The nearest layouts of APT 1, APT 2, VOR 1 and NDB 1, and their cursor

**Files:**
- Modify: `kln89/src/pages/AptPage.tsx` (APT 1, APT 2), `VorPage.tsx` (VOR 1), `NdbPage.tsx` (NDB 1)
- Test: `kln89/test/render/pages/NearestPages.test.ts`

**Interfaces:**
- Consumes: `rank()`, `RankField` (Task 6); APT 4's runway row formatter (`runwayRows` in `AirportRows.ts`) for the
  longest runway; `BearingField`.
- Produces: `WaypointPage.isNearestShown(): boolean` (`rank() !== null`), read by each redraw to choose the rows. When a
  field disappears under the cursor (a bearing field or the rank stop), the page puts the cursor on the first ident cell
  (`cursorController.focusField`), the cursor staying on (§8.5).

- [ ] **Step 1: Write the failing tests:**
  - `lays out nearest APT 1` — rows `[' <ID>  1 <elev>', '<name>', '<longest runway as APT 4 writes it>', '>bbb°To d.dnm']`
    with the exact cells of §8.4 (rank 14, elevation right aligned to 22, runway from cell 7, bearing line from 7).
  - `lays out nearest APT 2` — ident and rank; city; state or country with the use from cell 13; bearing line.
  - `lays out nearest VOR 1 and NDB 1` — row 2 blank, row 3 the bearing line.
  - `keeps INT 1 and USR 1 plain but for the rank`.
  - `stops on the rank of APT 1 at rank 1` — CRSR, outer right ×4 from cell 8: cells 9, 10, 11, then the rank (cell 14
    underlined), then the bearing field.
  - `has no rank stop at rank 2` — the second airport by the scan (Task 9) or by `showNearest` with list[1]: ident cells,
    then the bearing field.
  - `stops on APT 2's rank, then the bearing field`; `VOR 1 nearest stops on the ident, then the bearing field`.
  - `toggles To and Fr on nearest APT 1 and stays nearest` — CLR on the bearing field.
  - `moves the cursor to the first ident cell when the bearing field disappears` — cursor on the bearing field of
    nearest VOR 1, the VOR leaves the nine: cursor on cell 8, still on.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -w kln89`. Expected: green.
- [ ] **Step 5:** Commit: "The nearest layouts of APT 1, APT 2, VOR 1 and NDB 1, with the rank and bearing stops".

### Task 8: The continuous nearest airport

**Files:**
- Modify: `kln89/src/pages/WaypointPage.tsx` (or `AptPage.tsx`)
- Test: `kln89/test/render/pages/NearestPages.test.ts`

**Interfaces:**
- Consumes: `RankField`, `showNearest`, the list (Tasks 5–7).
- Produces: in the display tick of APT 1 and APT 2, while the cursor is on the rank stop and the list's rank 1 is
  another airport, `showNearest(list[0])`; the cursor stays on the rank.

- [ ] **Step 1: Write the failing tests:**
  - `follows the new nearest airport with the cursor on the rank` — park the cursor on rank 1 of APT 1, move the
    position so another airport is nearest, advance 16 s: the new ident, rank `1`, cursor still on cell 14.
  - `keeps its airport with the cursor elsewhere` — same move with the cursor on the ident: old ident, rank `2` or more.
  - `follows on APT 2 too`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -w kln89`. Expected: green.
- [ ] **Step 5:** Commit: "The continuous nearest airport of APT 1 and APT 2".

### Task 9: The scan into and out of the nearest list

**Files:**
- Modify: `kln89/src/pages/WaypointPage.tsx` (`scan`, `scanStep`)
- Test: `kln89/test/render/pages/NearestPages.test.ts`

**Interfaces:**
- Consumes: `rank()`, `showNearest`, `props.nearestLists.list(type)`, the scan list's `start()`.
- Produces: the rules of §8.7 for the scan with the cursor off (the prefix scan is untouched): on a nearest waypoint at
  rank r, counter-clockwise shows list[r-2] (nothing at rank 1), clockwise list[r] or, past the last rank, the scan
  list's first entry (plain); on a plain waypoint at the scan list's first entry, counter-clockwise shows the last entry
  of the nearest list; one step per click inside the nearest list (no speed-up); a scan in flight is cancelled.

- [ ] **Step 1: Write the failing tests** (VOR, with the slow clicks helper of `VorPage.test.ts`):
  - `goes from the first entry into the nearest list at its last rank` — BAE, one pulled counter-clockwise click: the
    farthest of the nine, its rank in cell 14 (the number of VORs within 200 NM of HOME, or 9).
  - `walks down the ranks and stops at rank 1`.
  - `leaves the list clockwise past the last rank to the first entry` — plain BAE.
  - `does nothing counter-clockwise at the first entry with an empty list` — a position with no VOR within 200 NM.
  - `leaves a list of one clockwise to the first entry`.
  - `does not wrap from the end of the scan list into the nearest list` — at the last VOR, clockwise: nothing.
  - `scans the user waypoints into their nearest list` — USR, from the first user waypoint.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -w kln89`. Expected: green.
- [ ] **Step 5:** Commit: "The scan of the KLN 89's waypoint pages reaches the nearest list in front of the list".

### Task 10: The NRST menu and `No Nrst`

**Files:**
- Create: `kln89/src/pages/NearestMenuPage.tsx`
- Modify: `kln89/src/pages/MainPage.tsx` (`EVT_NRST`), `kln89/src/pages/PageTreeController.ts` (show page 1 of a type),
  `kln89/src/pages/PlaceholderPage.tsx` if a pushed placeholder for 7b needs a constructor
- Test: `kln89/test/render/pages/NearestMenuPage.test.ts` (new)

**Interfaces:**
- Consumes: `showNearest` (Task 6), `props.nearestLists.list(type)`, `showScratchpad(bus, ['No', 'Nrst'])`.
- Produces:
  - `NearestMenuPage extends FourLinePage`: rows of §8.1 (`'   NEAREST      '`, `'APT? VOR? NDB?  '`,
    `'INT? USR? SUA?  '`, `'FSS? CTR?       '` in the page area), eight `Button`-like fields with the data field's look,
    the cursor on `APT?` at construction, `hasPageBar()` false, consumes the inner knob (pushed and pulled) and CRSR.
  - `PageTreeController.showFirstPage(type: PageType): FourLinePage` — shows page 1 of the type as the base page (the pages
    pushed over it close), returns it.
  - `MainPage`: `EVT_NRST` with an overlay shown does nothing; with the menu on top pops it; otherwise turns the shown
    page's cursor off (as CRSR) and pushes a new `NearestMenuPage`.
  - ENT on a waypoint choice: list empty → `No Nrst`, menu stays; else pop the menu, `showFirstPage(type)`, then
    `(page as WaypointPage).showNearest(list[0].facility)`. ENT on `SUA?`, `FSS?`, `CTR?`: a placeholder that names
    session 7b (text as `placeholderPage` writes it), CLR returns.

- [ ] **Step 1: Write the failing tests:**
  - `shows the menu with the cursor on APT?` — rows and page id `*CRSR*`, no page bar, `Ent` prompt.
  - `shows the nearest airport after NRST and ENT` — APT 1, rank 1, cursor off, from any page (start on SET 2 and on APT 3).
  - `walks the choices with the outer knob and stops at both ends`.
  - `ignores the inner knob, pulled or pushed, and CRSR`.
  - `goes back with CLR and with NRST` — the page before, cursor off.
  - `says No Nrst for an empty list and keeps the menu` — NRST, cursor to `USR?`, ENT with no user waypoint: rows 2–3
    of the status column `  No  ` / ` Nrst ` in reverse, menu still shown, cursor on `USR?`.
  - `starts on APT? every time` — choose VOR, CLR on the waypoint page… NRST again: cursor on `APT?`.
  - `leads SUA?, FSS? and CTR? to the placeholder of session 7b`.
  - `cancels an ident entry below` — CRSR on VOR 1, a click on cell 8, NRST, CLR: the old VOR, cursor off.
  - `does nothing during the start-up pages` — `startedUnit()` on the Self Test page: NRST changes nothing.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -w kln89`. Expected: green.
- [ ] **Step 5:** Commit: "The NRST menu of the KLN 89 and its No Nrst".

### Task 11: SET 6

**Files:**
- Create: `kln89/src/pages/Set6Page.tsx`
- Modify: `kln89/src/pages/PageTrees.ts` (`Set6Page` in the slot `[6, 7]`)
- Test: `kln89/test/render/pages/Set6Page.test.ts`, `kln89/test/render/Storage.test.ts` (a case)

**Interfaces:**
- Consumes: `NearestCriteria.ts`, `props.nearestLists.updateAirportFilters()`, `props.unitFormat.altitudeUnit()`.
- Produces: SET 6 with rows of §8.8 (`' NEAREST APT    '`, `'   CRITERIA     '`, `'Length:  1000ft '`, `'Surface: ANY    '`
  in the page area), the length a field stepping by `stepLength`, shown as `shownLength` in four digits with the unit
  (`0300m`); the surface a `KnobSelect` of `['HRD', 'ANY']`. Every change saves the setting and calls
  `updateAirportFilters()`; ENT and CLR do nothing.

- [ ] **Step 1: Write the failing tests:**
  - `shows the default criteria` — the four rows with `1000ft` and `ANY`.
  - `steps the length by 100 ft and wraps` — CRSR, inner right: `1100ft`; inner left ×2 from 1000: `4900ft`.
  - `shows meters with SET 8 in meters` — `0300m`; step to `0400m`.
  - `converts a meter length to feet when SET 8 changes` — 600 m, SET 8 to feet: `2000ft`, and the filter keeps an
    airport with a 1990 ft runway out and one with 2010 ft in.
  - `toggles the surface and changes the list at once` — `HRD`: the turf field leaves the nearest list at the next tick.
  - `walks length then surface and stops`.
  - Storage: `SET 6 writes only KLN89B keys`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -w kln89`. Expected: green.
- [ ] **Step 5:** Commit: "SET 6 of the KLN 89, the criteria of the nearest airports".

### Task 12: Tick cost and the documents

**Files:**
- Modify: `kln89/docs/roadmap.md` (rows 7a done and 7b open in the table with the note that the split is an exception;
  block 7 split into 7a and 7b; "Against the plan"; "Left for later": remove the three session 7 entries done, add the
  calls of §11 as "No source: the calls of session 7a", move what is left to 7b; "Where each page is built";
  "Changes to this roadmap")
- Modify: `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, root `CLAUDE.md` (the project table), `kln89/README.md` if it
  lists pages, `klncore/CLAUDE.md` if it lists moved files

- [ ] **Step 1:** Write a throwaway benchmark (in the scratchpad, not committed) that runs the five lists' `tick()` with
  full lists and a USR list over 500 user waypoints, the bearing refresh and an answer's handling, repeated, first run
  left out. Record the result in the roadmap's block 7a as session 6 did.
- [ ] **Step 2:** Update the documents.
- [ ] **Step 3:** Run `npm run typecheck`, `npm test`, `npm run build -w kln89`, `npm run build -w kln90b`. Expected:
  green.
- [ ] **Step 4:** Commit: "The documents of session 7a of the KLN 89".
