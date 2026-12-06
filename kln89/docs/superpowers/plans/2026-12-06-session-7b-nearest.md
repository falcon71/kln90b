# Session 7b of the KLN 89 (SUA 1 and 2, FSS, CTR) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The last three choices of the KLN 89's NRST menu lead to their pages: SUA 1 and 2 over a list of the five
nearest special use airspaces, the FSS page and the CTR page. The session also fixes the KLN 90B's #570, #571 and #572,
which the same sim measurements found.

**Architecture:** Two behavior-neutral changes and two moves to `klncore` come first: the grouping's name key, the
nearest edge point, `NearestFss.ts` and the Center look-up. The three KLN 90B fixes follow, one commit each. Then the
KLN 89 gets its SUA rules, a background `NearestSuaList` with an adaptive radius, and three pushed pages that replace
the placeholder of session 7a.

**Tech Stack:** TypeScript (ES2017 target), MSFS Avionics Framework (`@microsoft/msfs-sdk`), Vitest (stages `unit` and
`render`), the harnesses of `kln89/test/harness/`, `kln90b/test/harness/` and `klncore/testing/`.

**Spec:** [kln89/docs/superpowers/specs/2026-12-06-session-7b-nearest-design.md](../specs/2026-12-06-session-7b-nearest-design.md)
(read it whole before any task; section numbers below are its sections).

## Global Constraints

- Read the three CLAUDE.md files (root, `kln89/`, `klncore/`) and, for the KLN 90B tasks, `kln90b/CLAUDE.md`.
- Work on the branch `kln89-session7b-nearest`. Never push.
- A move or a behavior-neutral change of the core is a commit of its own; the KLN 90B's tests pass unchanged in it.
- Each KLN 90B fix is one commit `fixes #NN <description>` with its test and its doc change.
- After a change in `klncore`, run the tests of all three projects: `npm test -w klncore`, `npm test -w kln90b`,
  `npm test -w kln89`; and `npm run typecheck` (it also compiles the shipped sources against ES2017: no `flatMap`,
  `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally`).
- Page numbers in comments: `3-30` in `kln89` is the KLN 89 guide, in `kln90b` the KLN 90B guide; in `klncore` every
  page number names its guide (`KLN 89 3-30`, `KLN 90B 3-39`).
- Special glyphs are written as `\u` escapes (arrows `←` to `↓`, the degree sign `°`); after an edit,
  search for non-ASCII characters with Node (kln89/CLAUDE.md, "Conventions").
- DOM changes only in display ticks (`tick`, `redraw`).
- Every display of a value with a unit goes through `props.unitFormat`.
- Text of the KLN 89 is its own, mixed case where the unit has it: `Below`, `Above`, `*A/C INSIDE SUA*`,
  `*A/C ABOVE SUA*`, `*A/C BELOW SUA*`, `No`/`Nrst`.
- The values the spec fixes: the five nearest areas; the radius 25 NM at power-on, doubled up to 200 NM, halved down to
  25 NM; a jump of more than 10 NM between searches resets it; a search every 16 s (`NEAREST_PERIOD_MS`); the cap 5000;
  the terminal ceiling 19 500 ft MSL; the CTR look-up every 10 s; three frequencies at most on FSS and CTR; the arrow
  blank below 2 kt; the KLN 90B's alert circle never below 5 NM.
- Trainer screenshots never go into the repository (the root CLAUDE.md).

## Review Focus

1. **A jump of the position** (slew, sim reposition, SET 1 without a fix) from a sparse region at a grown radius into a
   dense one: the next search must be 25 NM, never the grown radius (Task 9 pins it).
2. **SUA 1 while the list changes under it:** the area shown keeps showing, its rank changes or goes blank, and bearing
   and distance keep refreshing; a pulled knob from a blank rank goes to rank 1 (Task 12 pins it).
3. **A list that empties while SUA, FSS or CTR shows** (flown out of range, or all contacts gone): no exception, the page
   stays with blank rows or the last area (Tasks 11 and 12 pin it).
4. **No fix and no altitude input:** the bearing line dashed from the last known position, and an area containing the
   aircraft reads `*A/C INSIDE SUA*` without an altitude (Task 12 pins both).
5. **A TMA filed under several classes and copies with other names** (the London TMA): one area, one rank, the stem as
   its name (Task 8 pins it).

---

### Task 1: The grouping's name key comes from the caller (core, no behavior change)

**Files:**
- Modify: `klncore/src/data/navdata/AirspaceAreas.ts`
- Test: `klncore/test/unit/data/navdata/AirspaceAreas.test.ts`

**Interfaces:**
- Produces: `export type SectorKey = (facility: BoundaryFacility) => string | null;`
  `export const DEFAULT_SECTOR_KEY: SectorKey` (a Class B or C with a non-empty name: `${type}|${name}`, else null);
  `groupAirspaceAreas(boundaries, areaOf?, sectorKey: SectorKey = DEFAULT_SECTOR_KEY)`;
  `AirspaceAreas.groupedAreas(sectorKey: SectorKey = DEFAULT_SECTOR_KEY)`.
- Rule (spec 6.2): two boundaries join when their keys are equal and non-null and their boxes are within
  `SECTOR_JOIN_DISTANCE_NM`. The area's key is the shortest non-null key over its members, ties by the smallest; with
  the default this equals today's `${type}|${shortest name}`. The disambiguation by `|${group.key}` for two areas of one
  key stays.

- [ ] **Step 1: Write the failing tests** in a new `describe('a name key from the caller (session 7b of the KLN 89)')`:
  - `joins two sectors of different classes whose keys are equal within 10 NM`: two adjacent squares, one
    `BoundaryType.ClassA` named `LONDON TMA 1`, one `BoundaryType.ClassD` named `LONDON TMA 2`, key
    `f => f.name.startsWith('LONDON TMA') ? 'TMA|LONDON' : null`. Expect one area, `key === 'TMA|LONDON'`,
    `sectors.length === 2`.
  - `keeps them apart beyond 10 NM`: the same two, 30 NM apart. Expect two areas.
  - `the default key keeps today's keys`: a Class B area of two sectors named `KANSAS CITY` and `KANSAS CITY AREA A`
    that are copies; expect `key === \`${BoundaryType.ClassB}|KANSAS CITY\``.
- [ ] **Step 2: Run** `npx vitest run test/unit/data/navdata/AirspaceAreas.test.ts` in `klncore`; expect the two new
  join tests to FAIL (no third parameter).
- [ ] **Step 3: Implement** the parameter in `groupBoundaries`, replacing `isSectorType(...) && name !== ''` by the key.
- [ ] **Step 4: Run** all three projects' tests and `npm run typecheck`; expect PASS, the KLN 90B's tests unchanged.
- [ ] **Step 5: Commit** `The core's airspace grouping takes the name key of the sectors from the caller`.

### Task 2: The nearest edge point of a boundary (core, no behavior change)

**Files:**
- Modify: `klncore/src/data/navdata/BoundaryUtils.ts`, `klncore/src/data/navdata/AirspaceAreas.ts`
- Test: `klncore/test/unit/data/navdata/BoundaryUtils.test.ts`, `AirspaceAreas.test.ts`

**Interfaces:**
- Produces: `BoundaryUtils.nearestEdgePoint(boundary: LodBoundary, lat: number, lon: number, out: GeoPoint): number`:
  the distance in NM to the nearest point of the boundary's edges, inside or outside, written into `out`; `Infinity`
  and `out` untouched for a boundary without shapes. `distanceToBoundaryNm` becomes `isInside ? 0 :
  nearestEdgePoint(...)` with the same results. In `AirspaceAreas.ts`:
  `nearestEdgePointOfArea(area: AirspaceArea, lat: number, lon: number, out: GeoPoint): number` over its sectors.
- The point comes from the same flat plane the distance uses (`lat + py / 60`, `lon + px / kLon`, wrapped to
  -180..180). No allocation per call beyond `out`.

- [ ] **Step 1: Write the failing tests:**
  - `nearestEdgePoint gives the point on the west edge of a square east of the aircraft`: the square
    `[[47.1, 8.1], [47.1, 8.3], [46.9, 8.3], [46.9, 8.1]]`, point (47.0, 8.0); expect `out.lat` 47.0 (1e-6),
    `out.lon` 8.1 (1e-6), distance equal to `distanceToBoundaryNm` of the same point.
  - `nearestEdgePoint measures to the edge from inside too`: point (47.0, 8.2); expect about 6 NM (0.1 degrees of
    latitude, to 0.01 NM) and `out.lat` 47.1 or 46.9.
  - `nearestEdgePointOfArea takes the nearest sector`: an area of two sectors; expect the nearer sector's point.
- [ ] **Step 2: Run** the core tests; expect the new tests to FAIL.
- [ ] **Step 3: Implement** both functions; `distanceToBoundaryNm` and `distanceToAreaNm` call them.
- [ ] **Step 4: Run** all three projects' tests; expect PASS, the existing distance tests unchanged.
- [ ] **Step 5: Commit** `The core gives the nearest edge point of an airspace, not only its distance`.

### Task 3: `NearestFss.ts` moves to the core

**Files:**
- Move: `kln90b/src/data/navdata/NearestFss.ts` → `klncore/src/data/navdata/NearestFss.ts`
- Move: `kln90b/test/unit/data/navdata/NearestFss.test.ts` → `klncore/test/unit/data/navdata/NearestFss.test.ts`
- Modify: `kln90b/src/pages/left/Oth1Page.tsx` (import path)

**Interfaces:**
- Produces, unchanged: `nearestFssContacts(airports: NearestWpt<AirportFacility>[]): FssContact[]`,
  `fssNameLines(contact: FssContact): [string, string]`, `FssContact {station, service, frequencies}`.

- [ ] **Step 1:** `git mv` both files; change only the import paths (the test's relative imports and Oth1Page's
  `@klncore/data/navdata/NearestFss`). Add `KLN 90B` before each page number in the moved file's comments
  (`klncore/CLAUDE.md`).
- [ ] **Step 2: Run** all three projects' tests and the type check; expect PASS, the moved test unchanged in its
  assertions.
- [ ] **Step 3: Commit** `NearestFss moves to the core`; check `git show --stat -M HEAD` shows both as renames.

### Task 4: The Center look-up moves to the core

**Files:**
- Create: `klncore/src/data/navdata/CenterFrequencies.ts`
- Modify: `kln90b/src/pages/left/Oth2Page.tsx`
- Test: `klncore/test/unit/data/navdata/CenterFrequencies.test.ts`

**Interfaces:**
- Produces: `centerFrequencies(centers: readonly LodBoundary[]): FacilityFrequency[]`: the `frequency` of each Center
  boundary (the field the SDK's type lacks, read as `Oth2Page.getFrequency` does today), without two of one `freqMHz`,
  sorted by `freqMHz`. Oth2Page's loop is replaced by a call; its search, timer and error handling stay in the page.

- [ ] **Step 1: Write the failing test** `gives the frequencies of the Centers once each, sorted (KLN 90B 3-52, #251)`:
  three `circularAirspace(..., BoundaryType.Center, ..., {frequencyMHz, frequencyName})` boundaries wrapped as
  `LodBoundary` with 132.85, 118.55 and 132.85; expect `freqMHz` `[118.55, 132.85]` and the names.
- [ ] **Step 2: Run** it; expect FAIL (module missing).
- [ ] **Step 3: Implement** it and call it from `Oth2Page.loadCenter`.
- [ ] **Step 4: Run** all three projects' tests; expect PASS, the KLN 90B's OTH 2 tests unchanged.
- [ ] **Step 5: Commit** `The Center look-up of the KLN 90B's OTH 2 moves to the core`.

### Task 5: fixes #571, the en-route Class C blocks

**Files:**
- Create: `klncore/src/data/navdata/TerminalAirspace.ts`
- Modify: `kln90b/src/data/navdata/AirspaceAlert.ts`, `kln90b/src/services/AirspacesAlongRoute.ts`
- Test: `klncore/test/unit/data/navdata/TerminalAirspace.test.ts`,
  `kln90b/test/render/data/navdata/AirspaceAlert.test.ts`, `kln90b/test/unit/services/AirspacesAlongRoute.test.ts`

**Interfaces:**
- Produces: `export const TERMINAL_CEILING_FT = 19500;`
  `export function hasTerminalCeiling(facility: BoundaryFacility): boolean`: the ceiling is stored MSL and at or below
  19 500 ft after rounding to whole feet (KLN 89 3-29, KLN 90B 3-39; the maintainer, 2026-12-06).
  `export function isEnRouteBlock(facility: BoundaryFacility): boolean`: a Class B or C without a terminal ceiling.
- The KLN 90B's alert skips an en-route block when it adds the session's boundaries; `AirspacesAlongRoute` drops it
  from what its two searches return.

- [ ] **Step 1: Write the failing tests:**
  - core: `hasTerminalCeiling` true for an MSL ceiling of 19 500 ft and of 8000 ft, false for 19 600 ft, for
    `BoundaryAltitudeType.AGL` and `Unlimited`; `isEnRouteBlock` true for a Class C of FL100 to FL660, false for a
    Class C of 0 to 4000 ft and for a Restricted area of FL100 to FL660.
  - KLN 90B render, `describe('Europe\'s en-route Class C (#571)')`: `does not show INSIDE SPC USE AIRSPACE in a Class C
    of FL100 to FL660 at 12000 ft (#571)`: boot inside `airspace('AIRSPACE CLASS C', BoundaryType.ClassC, square,
    {minFt: 10000, maxFt: 66000})` at 12 000 ft; after `NEAREST_SEARCH_WAIT_MS` the MSG page has no
    `SPC USE AIRSPACE`. Its pair: the same at a ceiling of 4000 ft and 0 ft still shows it.
  - KLN 90B unit: a route across a Class C of FL100 to FL660 lists no crossing; across one of 0 to 4000 ft it lists it.
- [ ] **Step 2: Run** them; expect the KLN 90B tests and the core tests to FAIL.
- [ ] **Step 3: Implement** the core file and the two filters.
- [ ] **Step 4: Run** all three projects' tests; expect PASS.
- [ ] **Step 5: Commit** `fixes #571 The KLN 90B's airspace alert and TRI pages leave out Class B and C areas above
  FL195, Europe's en-route blocks`.

### Task 6: fixes #570, the alert's search circle

**Files:**
- Modify: `kln90b/src/data/navdata/AirspaceAlert.ts`, `klncore/testing/navdata/MemoryFacilityClient.ts`
- Test: `kln90b/test/unit/data/navdata/AirspaceAlert.test.ts`, `kln90b/test/render/data/navdata/AirspaceAlert.test.ts`

**Interfaces:**
- Produces in `AirspaceAlert.ts`: `export const ALERT_SEARCH_CAP = 5000;`
  `export function alertSearchCircle(lat: number, lon: number, trackTrue: number, groundspeedKt: number, out: GeoPoint): number`:
  writes the center (halfway along the 10-minute track, `groundspeed / 6` NM long) into `out` and returns the radius
  in NM: half the 10-minute distance, plus `ALERT_DISTANCE_NM`, plus the distance flown in `ALERT_TICK_TIME`, never
  below 5 NM. `refreshAirspaceList` searches with it and `ALERT_SEARCH_CAP`.
- Produces in `MemoryFacilityClient` (core test support): `readonly boundarySearches: {lat: number, lon: number,
  radiusNm: number, maxItems: number, mask: number}[]` (every boundary search, in order, with the session's filter) and `boundaryCut: 'nearest' | 'farthest'`
  (default `'nearest'`, today's behavior; `'farthest'` keeps the farthest boxes when it cuts at `maxItems`, as an
  adversarial model of the sim, which cuts in no order of distance, 2026-12-06). Correct the class comment: the sim's
  cut is not nearest-first.
- The #412 cleanup stays as it is (spec 11).

- [ ] **Step 1: Write the failing tests:**
  - unit: `alertSearchCircle` at 0 kt: center the aircraft, radius 5; at 150 kt on track 090 from (47, 8): center
    12.5 NM east (1e-3 NM), radius 12.5 + 2 + 150 × 10 / 3600 (1e-6).
  - render, `describe('the alert's search (#570)')`:
    `searches the circle ahead with a cap of 5000 (#570)`: boot at 150 kt, track 090; after one alert period the last
    of `navdata.boundarySearches` that used the alert's filter has `maxItems` 5000 and a radius within 0.01 NM of
    `alertSearchCircle`'s.
    `alerts inside an area that a cut of 100 would have dropped (#570)`: `boundaryCut: 'farthest'`, the restricted
    area around the aircraft and 150 small restricted areas between 20 and 90 NM away; expect
    `INSIDE SPC USE AIRSPACE`. Run it once against the unfixed code to see it fail.
- [ ] **Step 2: Run** them; expect FAIL.
- [ ] **Step 3: Implement** the function, the search and the fake's two members.
- [ ] **Step 4: Run** all three projects' tests; expect PASS, the existing alert tests unchanged.
- [ ] **Step 5: Commit** `fixes #570 The KLN 90B's airspace alert searches the circle of its next 10 minutes, without a
  cap that the sim fills in no order of distance`.

### Task 7: fixes #572, the TRI search

**Files:**
- Modify: `kln90b/src/services/AirspacesAlongRoute.ts`
- Test: `kln90b/test/unit/services/AirspacesAlongRoute.test.ts`

**Interfaces:**
- `MAX_SEARCH_RADIUS` 25 (NM); a constant `ROUTE_SEARCH_CAP = 5000` used by both searches (lines 87 and 170).

- [ ] **Step 1: Write the failing tests** with a fake `NearestUtils` that records its calls:
  `searches a leg of 100 NM in circles of at most 25 NM with a cap of 5000 (#572)` (every `getAirspaceCopies` call:
  radius ≤ 25 NM in meters, `maxItems` 5000), and the same for `airspaceIntersectionsAlongRoute`'s `getAirspaces`.
- [ ] **Step 2: Run** them; expect FAIL.
- [ ] **Step 3: Implement** the two constants.
- [ ] **Step 4: Run** the KLN 90B's tests; expect PASS (the TRI and CTR 1 tests unchanged; fix a test only where it
  asserted the old radius, and say so in the commit).
- [ ] **Step 5: Commit** `fixes #572 TRI 2, 4 and 6 search the route in circles of 25 NM, without a cap that the sim
  fills in no order of distance`.

### Task 8: The KLN 89's SUA rules

**Files:**
- Create: `kln89/src/data/navdata/SuaRules.ts`
- Test: `kln89/test/unit/data/SuaRules.test.ts`

**Interfaces:**
- Consumes: `hasTerminalCeiling` (Task 5), `SectorKey`, `AirspaceArea` (Task 1), `convertTextToKLNCharset`.
- Produces:
  - `export type SuaType = 'CL B' | 'CL C' | 'CTA' | 'TMA' | 'MOA' | 'REST' | 'PROH' | 'WARN' | 'ALRT' | 'DNGR' | 'TRNG';`
  - `export const SUA_SEARCH_FILTER: number` (Class A to E and the seven restrictive types; spec 6.1).
  - `export function suaTypeOf(facility: BoundaryFacility): SuaType | null` by the table of spec 6.1: whole words
    `TMA` before `CTA` in the name of a Class A to E; a Class B or C otherwise; the terminal ceiling for all four;
    the restrictive types always.
  - `export const SUA_SECTOR_KEY: SectorKey` (spec 6.2): `TMA|<stem>` or `CTA|<stem>` (the words before the word),
    `${type}|${name}` for a Class B or C, else null.
  - `export function suaTypeOfArea(area: AirspaceArea): SuaType` (the first non-null over its sectors).
  - `export function suaName(area: AirspaceArea): string`: 16 cells at most; the stem for a TMA or CTA; otherwise the
    area's name without a trailing word that repeats its type (`TRUMAN A MOA` → `TRUMAN A`), in the unit's character
    set.
  - `export type VerticalPosition = 'inside' | 'above' | 'below';`
    `export function verticalPosition(area: AirspaceArea, altitudeFt: number | null): VerticalPosition` (spec 6.4).
  - `export function suaLimits(area: AirspaceArea, unitFormat: UnitFormat): string` (spec 7.1's five cases; the
    number in the altitude unit of SET 8 with its unit, as `UnitFormat` formats altitudes elsewhere).

- [ ] **Step 1: Write the failing unit tests**, one `it` per row of spec 6.1's table and per case of 6.4 and 7.1, with
  the sim's names of the spec's section 3: `LONDON TMA 8` Class A FL55 to FL195 → `TMA`; the same with a ceiling of
  FL200 → null; `FARNBOROUGH CTA 3` Class D → `CTA`; `UPPER CTA` FL245 to FL660 → null; `AIRSPACE CLASS C` FL100 to
  FL660 → null; `KANSAS CITY` Class B 0 to 8000 → `CL B`; `CTAF AREA` Class D → null (whole words); a Restricted area
  FL100 to FL660 → `REST`. Keys: `LONDON TMA 8` and `LONDON TMA 24` → `TMA|LONDON`. Names: `TRUMAN A MOA` → `TRUMAN
  A`, `R-4501E` → `R-4501E`, a 20-character name cut to 16. Limits: `Below 8000ft` (Class B), `Below 4300ft`,
  `Above 7000ft`, `1000ft-17999ft`, blank, and `Below 2438m` in meters. Vertical: cylinder at 9000 ft above, MOA
  8000 to 17999 at 5000 ft below, at 10000 ft inside, null inside.
- [ ] **Step 2: Run** `npx vitest run test/unit/data/SuaRules.test.ts` in `kln89`; expect FAIL.
- [ ] **Step 3: Implement** `SuaRules.ts`.
- [ ] **Step 4: Run** it; expect PASS. A grouping test with `groupAirspaceAreas(..., SUA_SECTOR_KEY)` over `LONDON TMA 1`
  (Class A) and `LONDON TMA 2` (Class D) adjacent gives one area, `suaTypeOfArea` `TMA`, `suaName` `LONDON` (Review
  Focus 5).
- [ ] **Step 5: Commit** `The KLN 89's rules of special use airspace` (the KLN 89's commits are grouped at the
  squash).

### Task 9: `NearestSuaList` and its wiring

**Files:**
- Create: `kln89/src/data/navdata/NearestSuaList.ts`
- Modify: `kln89/src/KLN89BCore.ts`, `kln89/src/pages/Page.tsx` (`PageProps.nearestSua`)
- Test: `kln89/test/render/NearestSuaList.test.ts`

**Interfaces:**
- Consumes: `SUA_SEARCH_FILTER`, `suaTypeOf`, `SUA_SECTOR_KEY` (Task 8), `AirspaceAreas`, `nearestEdgePointOfArea`,
  `distanceToAreaNm` (Tasks 1, 2), `NEAREST_PERIOD_MS` (`NearestLists.ts`).
- Produces:
  ```ts
  export interface NearestSua {
      readonly area: AirspaceArea;
      /** 0 inside laterally */
      distanceNm: number;
      /** true, to the nearest edge point; null laterally inside */
      bearingTrue: number | null;
  }
  export class NearestSuaList implements CalcTickable {
      constructor(loader: FacilityClient, position: () => LatLonInterface);
      init(): Promise<void>;        // opens its own boundary session: NearestLodBoundarySearchSession over DefaultLodBoundaryCache, 0.5
      tick(): void;                 // refreshes distance and bearing of the five; searches when due
      onPowerOn(): void;            // radius 25 NM, a search at the next tick
      list(): readonly NearestSua[];       // at most five, rank order, the same objects between searches
      rankOf(areaKey: string): number | null;
      /** for tests */ radiusNm(): number;
  }
  export const SUA_MIN_RADIUS_NM = 25, SUA_MAX_RADIUS_NM = 200, SUA_JUMP_NM = 10, SUA_SEARCH_CAP = 5000, SUA_COUNT = 5;
  ```
- The rules of spec 6.3: one search at a time; the answer filtered by `suaTypeOf`, grouped with `SUA_SECTOR_KEY`, the
  five nearest within the searched radius; doubling at the next tick when fewer than five, halving when the fifth lies
  within half; the jump reset before a search; a rejected search keeps the list and publishes the error as the core's
  `NearestList` does (#95). `KLN89BCore`: built with `() => gps.coords`, `init()` through `reportErrors`, its tickable
  after `nearestLists.tickables()` and before `NearestStateTick`, `onPowerOn()` beside `nearestLists.requestSearch()`.

- [ ] **Step 1: Write the failing render tests** (`poweredUnit` with `airspaces`, `unit.ticks(CALC_TICK)` per
  calculation tick; read `props.nearestSua`):
  - `lists the five nearest areas by their edge, nearest first`: six restricted squares at 2, 4, 6, 8, 10 and 12 NM;
    expect five, names in order, `distanceNm` within 0.05 NM.
  - `counts an area the aircraft is inside at 0 NM with no bearing`.
  - `leaves out the en-route blocks and keeps the terminal ones`: a Class C FL100 to FL660 around the aircraft and a
    Class C 0 to 4000 ft at 5 NM; expect only the second.
  - `starts at 25 NM and doubles while fewer than five lie within it`: areas at 30, 60, 90, 120 and 150 NM; expect
    radii 25, 50, 100, 200 over the following calculation ticks (not 16 s apart) and finally all five.
  - `halves the radius when the fifth lies within half of it`: from 200 NM, move the aircraft next to five areas within
    10 NM, then wait for the next periodic search; expect 100, then 50, then 25.
  - `resets the radius to 25 NM after a jump of more than 10 NM` (Review Focus 1): grown to 200 NM, `moveAircraft` by
    100 NM; expect the next search's radius 25 (`navdata.boundarySearches`, Task 6) and `radiusNm()` 25.
  - `searches with the cap of 5000`.
  - `refreshes the distance every calculation tick but keeps the order until the next search`.
  - `keeps the list when a search rejects and shows the error page`.
  - `resets to 25 NM at a power cycle` (`powerCycleToFrame`).
- [ ] **Step 2: Run** them; expect FAIL.
- [ ] **Step 3: Implement** the class and the wiring.
- [ ] **Step 4: Run** the KLN 89's tests; expect PASS; `test/render/Wiring.test.ts` gains the tickable's position.
- [ ] **Step 5: Commit** `The KLN 89's list of the five nearest special use airspaces, with its adaptive radius`.

### Task 10: The pages of the menu: their base, the menu and the CTR page

**Files:**
- Create: `kln89/src/pages/NearestResultPage.tsx`, `kln89/src/pages/NearestCtrPage.tsx`
- Modify: `kln89/src/pages/NearestMenuPage.tsx` (delete `NearestPlaceholderPage`, `PLACEHOLDER_ROWS`, `LaterChoice`),
  `kln89/src/pages/MainPage.tsx` (`nearestPressed`)
- Test: `kln89/test/render/pages/NearestMenuPage.test.ts` (replace the placeholder test),
  `kln89/test/render/pages/NearestCtrPage.test.ts`

**Interfaces:**
- Produces: `abstract class NearestResultPage extends FourLinePage` (spec 7.3): `pageType` and `pageNumber` null,
  `hasPageBar()` false, `abstract pageId(): string` shown through `statusRow()`, `outerLeft()`/`outerRight()` pop the
  page (`mainPage.popPage(this)`) and return true, `innerLeft()`/`innerRight()` walk `currentPage` wrapping and return
  true, `scanLeft()`/`scanRight()` return true and do nothing, `clear()` and `enter()` do nothing, `cursorPressed()`
  returns true, `closesForNearestMenu(): true`. `FourLinePage.closesForNearestMenu()` false by default;
  `MainPage.nearestPressed` pops such a page before it pushes the menu.
- `NearestCtrPage` (spec 7.5): rows as the spec's sketch; `pageId()` `CTR`; a look-up at its creation and every 10 s
  (40 display ticks) while it shows, one at a time, through `props.nearestUtils.getAirspacesAt(lat, lon, 20,
  BitFlags.createFlag(BoundaryType.Center))` and `centerFrequencies` (Task 4); the name `${name} CTR` with the name cut
  so it fits 16 cells; up to three frequencies in page cells 6 to 11 of rows 1 to 3 (`formatFrequency` style
  `118.55`); blank rows outside every Center and before the first answer; a rejected look-up keeps the rows and
  publishes the error.
- `NearestMenuPage.choose`: `CTR` pushes `NearestCtrPage` in the menu's place.

- [ ] **Step 1: Write the failing tests:**
  - `shows the Center and its frequencies` (`MEMPHIS CTR` at 132.85 and 118.55 around HOME: rows
    `['MEMPHIS CTR     ', '      118.55    ', '      132.85    ', '                ']`, status row 3 `CTR   `, no page
    bar).
  - `shows three frequencies at most`; `cuts a long name so that CTR stays` (`ALBUQUERQUE CENTRAL`: the name cut to 12 cells and its trailing blank
    dropped, `ALBUQUERQUE CTR`).
  - `shows blank rows outside every Center`; `follows a new Center within 10 s` (move across a boundary, expect the new
    name after 40 display ticks, not before the look-up).
  - `returns to the page before NRST on the outer knob either way, with its page number` (from NAV 1 and from OTH 2).
  - `does nothing on CLR, ENT, the inner knob pushed or pulled, and CRSR`.
  - `NRST opens the menu in its place, and CLR on the menu returns to the page before the first NRST`.
  - In `NearestMenuPage.test.ts`, replace the placeholder test by `leads CTR? to the CTR page`.
- [ ] **Step 2: Run** them; expect FAIL.
- [ ] **Step 3: Implement** the base, the CTR page, the menu change and `nearestPressed`.
- [ ] **Step 4: Run** the KLN 89's tests; expect PASS. Search `src/` and `test/` for `Placeholder` of the menu and
  `Session 7b`; none left.
- [ ] **Step 5: Commit** `The KLN 89's CTR page, and the base of the pages of the NRST menu`.

### Task 11: The FSS page

**Files:**
- Create: `kln89/src/pages/NearestFssPage.tsx`
- Modify: `kln89/src/pages/NearestMenuPage.tsx`
- Test: `kln89/test/render/pages/NearestFssPage.test.ts`

**Interfaces:**
- Consumes: `NearestResultPage` (Task 10), `nearestFssContacts` (Task 3), `props.nearestLists.list('APT')`.
- Produces: `NearestFssPage` (spec 7.4): in every display tick the contacts of the first two, `numPages` 1 or 2,
  `currentPage` kept below it; `pageId()` `FSS+1` with two pages, `FSS 1` with one; row 0 `fssNameLine(contact)`
  (a function of this file: `${station} ${service}` with the station cut so that the service stays, 16 cells); up to
  three frequencies in page cells 6 to 11 of rows 1 to 3; blank rows when no contact is left. `NearestMenuPage`:
  `FSS` gives `No Nrst` without a contact, otherwise pushes the page on page 1.

- [ ] **Step 1: Write the failing tests** (airports of `airport(..., {frequencies})` around HOME with FSS frequencies,
  the nearest lists answered):
  - `shows the nearest contact with up to three frequencies` (`GREEN BAY FSS`, 118.70, 122.20, 122.55, a fourth
    dropped).
  - `walks the two contacts with the inner knob, wrapping`; `shows FSS+1 on both pages, and FSS 1 with one contact`.
  - `keeps the service when it cuts a long station name`.
  - `follows the list while it shows, on its page number` (move the aircraft so that the order changes; after the next
    list search page 2 shows the new second contact).
  - `opens on page 1 every time`; `gives No Nrst on FSS? without a contact, and the menu stays`.
  - `shows blank rows when the contacts go while it shows` (Review Focus 3).
- [ ] **Step 2: Run** them; expect FAIL.
- [ ] **Step 3: Implement** the page and the menu's choice.
- [ ] **Step 4: Run** the KLN 89's tests; expect PASS.
- [ ] **Step 5: Commit** `The KLN 89's FSS page`.

### Task 12: SUA 1 and SUA 2

**Files:**
- Create: `kln89/src/pages/NearestSuaPage.tsx`
- Modify: `kln89/src/pages/NearestMenuPage.tsx`
- Test: `kln89/test/render/pages/NearestSuaPage.test.ts`

**Interfaces:**
- Consumes: `NearestResultPage` (Task 10), `props.nearestSua` (Task 9), `suaName`, `suaTypeOfArea`, `suaLimits`,
  `verticalPosition` (Task 8), `nearestEdgePointOfArea`, `isInsideArea`, `props.airdata.getIndicatedAlt()`,
  `props.magvar.trueToMag`, `props.gps` (`coords`, `trackTrue`, `groundspeed`, `isValid()`), `formatBearing3`,
  `formatDistance4`, `DEGREE` (`data/Format.ts`), the rank's look of `RankField` (no cursor stop).
- Produces: `NearestSuaPage` (spec 7.1 to 7.3): `numPages` 2, `pageId()` `SUA 1` / `SUA 2`; holds the `AirspaceArea`
  it shows, its rank from `nearestSua.rankOf(area.key)` each display tick; `scanRight()`/`scanLeft()` step to the next
  or previous rank of the list, stopping at 1 and at the last, from a blank rank to rank 1; computes bearing and
  distance in its tick from the area held (`nearestEdgePointOfArea` with a cached `GeoPoint`), so that an area that
  left the list keeps refreshing; row 3 by spec 7.1 (the arrow by the relative bearing to `trackTrue`, rounded to the
  nearest of four, blank below 2 kt; dashes without a fix, from the last known position). `NearestMenuPage`: `SUA`
  gives `No Nrst` with an empty list, otherwise pushes the page at rank 1.

- [ ] **Step 1: Write the failing tests:**
  - `shows SUA 1 of the nearest area` (a Class B `KANSAS CITY` 0 to 8000 ft whose edge is 9.3 NM north of HOME,
    track 000: rows `['KANSAS CITY     ', 'CL B   1        ', ' Below 8000ft   ', ' 000°  ↑   9.3nm']`
    with the bearing in magnetic as `props.magvar` gives it; the rank in cell 14 flashing; status `SUA 1 `).
  - `points the arrow left, right and behind` (`←`, `→`, `↓`), `leaves the arrow blank below 2 kt`.
  - `shows *A/C INSIDE SUA*, *A/C ABOVE SUA* and *A/C BELOW SUA*` (MOA 8000 to 17999 ft around HOME at 10000, 19000
    and 5000 ft); `counts every altitude as inside without an altitude input` (`panelXml` without the altimeter;
    Review Focus 4).
  - `dashes the bearing line without a fix` (`poweredUnitWithoutFix`; Review Focus 4).
  - `shows SUA 2 with rows 2 and 3 blank, for a Class B and for a MOA`, and `CLR does nothing on SUA 2`.
  - `toggles SUA 1 and SUA 2 with the inner knob, wrapping`; `scans ranks 2 to 5 with the pulled knob and stops at 5
    and at 1`.
  - `keeps its area when the list changes, with the new rank or none, and refreshes its distance` (move the aircraft so
    that the area becomes rank 3, then leaves the five; Review Focus 2); `the pulled knob from a blank rank goes to
    rank 1`.
  - `shows the limits in meters with SET 8 in meters`.
  - `gives No Nrst on SUA? with no area within 200 NM, and the menu stays`; `opens at rank 1 every time`.
  - The keys of the base (outer knob, CLR, ENT, CRSR, NRST) once more on SUA 1, since the trainer could not show them.
- [ ] **Step 2: Run** them; expect FAIL.
- [ ] **Step 3: Implement** the page and the menu's choice.
- [ ] **Step 4: Run** all three projects' tests and the type check; expect PASS. Search for non-ASCII characters in
  `kln89/src` and `kln89/test` with Node; only `\u` escapes in the source.
- [ ] **Step 5: Commit** `The KLN 89's SUA 1 and SUA 2 pages`.

### Task 13: Measure the cost

**Files:** a throwaway benchmark (never committed); `kln89/docs/roadmap.md` (the block of 7b).

- [ ] **Step 1:** In Node, feed `NearestSuaList`'s answer handling with the London geometry of the spec's section 10
  (the maintainer's scratch data, or a regenerated set: ask before a new sim dump) at 25, 50 and 100 NM; record the
  median and the maximum of 200 runs without the first, and the refresh of the five per calculation tick.
- [ ] **Step 2:** Ask the maintainer to start the sim, build into the Community folder (`npm run build -w kln89`, the
  KLN 90B's folder removed first), and with the sim debugger measure the frame gaps of the unit's page during the first
  SUA search after a power-on near EGLL (the spec's method).
- [ ] **Step 3:** If a grown radius breaks the bar, cap the growth at 100 NM (spec 10) with a test, and say so.
- [ ] **Step 4:** Write the numbers into the roadmap's block (Task 14).

### Task 14: Close the session

**Files:** `kln89/docs/roadmap.md`, `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/README.md` (if it lists
pages), the root `CLAUDE.md` (the table's description of `kln89/`).

- [ ] **Step 1:** Roadmap: mark 7b done with the date, write its block (against the plan, the cost, the calls of spec
  12), remove the "Left for later" entry of session 7b, add under session 13 the mode field as CRSR's stop on the SUA,
  FSS and CTR pages, under session 12 that the map reads `NearestSuaList`, under session 17 that the KLN 89's alert
  uses `hasTerminalCeiling` and the alert circle of #570, and "No source: the calls of session 7b".
- [ ] **Step 2:** CLAUDE.md (kln89): the built pages, the SUA rules and the adaptive radius in the architecture brief,
  the deliberate departures (SUA 2 blank, no jump, #210; no `Tx`/`Rec`). Architecture.md: `NearestSuaList`, the pages
  of the menu.
- [ ] **Step 3:** Run all tests, the type check and both builds (`npm run build`); expect PASS.
- [ ] **Step 4:** Commit the documents; then squash as the roadmap's "The commits of a session" says, once the
  maintainer approves.
