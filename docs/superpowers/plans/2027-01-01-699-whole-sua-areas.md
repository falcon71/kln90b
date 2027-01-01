# Whole SUA Areas (#699) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89's SUA list holds every sector of its five areas, through one area search in the core that the airspace alert of both units shares.

**Architecture:** `AreaCompletion` (core) takes the area searches of #573 out of `AirspaceAlert`. Its users, the alert and the SUA list, hand it the areas they want and get them back with all sectors known. It runs one step per calculation tick and is the gate through which its users' own searches go.

**Tech Stack:** TypeScript (target es2017), `@microsoft/msfs-sdk`, Vitest.

**Spec:** [docs/superpowers/specs/2027-01-01-699-whole-sua-areas-design.md](../specs/2027-01-01-699-whole-sua-areas-design.md)

## Global Constraints

- Read the root `CLAUDE.md`, `klncore/CLAUDE.md`, and for Task 3 `kln89/CLAUDE.md` first.
- The core knows no unit: no unit name in a condition, a parameter or an option. A page number in the core names its guide (`KLN 89 3-44`).
- Task 2 changes no behavior but the limit of 200 NM: the alert's tests in `klncore`, `kln89` and `kln90b` keep every assertion. Only set-ups and import paths change.
- Values that stay: steps of 5 NM (`STEP_RADIUS_NM`), a cap of 5000, the target radius `farthest corner + 10 NM + 1 NM`, now at most 200 NM (`MAX_AREA_RADIUS_NM`), the class masks of `areaSearchMask`, 0.5 ms of boundary building per frame.
- At most one search of the alert, the list and the completion waits for its answer at any time.
- No `git push`. American English. No counts of growing collections in prose. Comments cite `#699` and, where they move, keep their `#573`, `#583`, `#584`.
- Comments state what the code does now. The long comment of `AirspaceAlert` about the second search moves to `AreaCompletion` and is corrected there.
- A test that needs the area search sets `mask !== SUA_SEARCH_FILTER` to tell its searches from the users' own.

## Review Focus

Each line has its test in the task named.

1. The area leaves the list, or the aircraft jumps away, while its step waits for the answer: the answer is dropped, the next area goes on, no error. (Task 1)
2. The alert is switched off, or an approach mode begins, while the list wants the same area: the area still gets whole. (Task 1)
3. A power cycle while an area is half complete: the list starts at 25 NM and its areas get whole again. (Task 3)
4. A search of the list fails while an area is half complete: the list keeps its areas, and the completion goes on. (Task 3)
5. An area across the date line gets whole. (Task 1)

---

### Task 1: `AreaCompletion` in the core

**Files:**
- Create: `klncore/src/data/navdata/AreaCompletion.ts`, `klncore/src/data/navdata/BoundaryBuilder.ts`
- Modify: `klncore/src/data/navdata/AirspaceAreas.ts` (one function), `klncore/docs/contents.md`
- Test: `klncore/test/unit/data/navdata/AreaCompletion.test.ts`, `klncore/test/unit/data/navdata/AirspaceAreas.test.ts`

`AirspaceAlert.ts` stays untouched in this task; its private copies of what is created here go in Task 2.

**Interfaces:**
- Produces, `BoundaryBuilder.ts` (moved text of `AirspaceAlert.ts`, same behavior):
  ```ts
  export function buildBoundaries(facilities: readonly BoundaryFacility[], keep: (facility: BoundaryFacility) => boolean): Promise<LodBoundary[]>;
  export function nextFrame(): Promise<void>;
  ```
- Produces, `AirspaceAreas.ts`:
  ```ts
  export interface AreaWithBoundaries {
      readonly area: AirspaceArea;
      /** Every boundary of the input that belongs to the area, every copy included, in the input's order */
      readonly boundaries: readonly LodBoundary[];
  }
  export function groupAreasWithBoundaries(boundaries: LodBoundary[], sectorKey: SectorKey): AreaWithBoundaries[];
  ```
- Produces, `AreaCompletion.ts`:
  ```ts
  export const STEP_RADIUS_NM = 5;
  export const AREA_SEARCH_CAP = 5000;
  export const MAX_AREA_RADIUS_NM = 200;
  export function boxCenter(facility: BoundaryFacility, out: GeoPoint): GeoPoint;

  export interface AreaUser {
      /** The lowest number is served first */
      readonly priority: number;
      /** false: what it wants is kept but not searched for it */
      isActive(): boolean;
      /** An answer came for an area it wants. It asks again with request() for the area's present sectors */
      onAreaProgress(): void | Promise<void>;
  }
  export interface CompletedArea {
      /** Key, name and type of the request, with every sector known so far */
      readonly area: AirspaceArea;
      /** Always true for an area that is no cylinder (isCylinderType) */
      readonly isWhole: boolean;
  }

  export class AreaCompletion implements CalcTickable {
      constructor(facilityLoader: FacilityClient);
      init(): Promise<void>;
      /** Replaces everything the user wanted before, in its order. The results are in the order of the requests */
      request(user: AreaUser, wanted: readonly AreaWithBoundaries[]): CompletedArea[];
      /** A number for the area held that has any of the boundaries, or null. Equal numbers are one area */
      heldArea(boundaries: readonly LodBoundary[]): number | null;
      isSearching(): boolean;
      /** Runs a search of a user with the gate closed until its promise settles; throws if the gate is closed already */
      search<T>(run: () => Promise<T>): Promise<T>;
      tick(): Promise<void> | undefined;
  }
  ```

**The rules the signatures do not determine:**
- **An entry** is one area held: its center (`boxCenter` of the first request's first sector, never moved), its mask, `searchedNm`, `targetNm`, the boundaries found, and for each user that wants it the boundaries of that user's latest request. It lives while a user wants it.
- **Matching:** a request belongs to the entry of which it shares a boundary id, over all boundaries of the entry's area (not over everything its circle found, which holds neighbors too). With several, a whole one before one that is not, then the oldest. The key takes no part: a boundary is in exactly one area, while a key gets a suffix when two areas of one name are in view.
- **The whole area** of an entry is the group, by `groupAirspaceAreas(…, SUA_SECTOR_KEY)` over its users' boundaries and those found, that holds the first boundary of any user. It is computed again only when the set of those boundaries changed. `targetNm` follows from it, at most `MAX_AREA_RADIUS_NM`: the sim holds `MADRID CTA` as one sector over all of Spain, for which the search would run to 420 NM and find nothing (read in the sim, 2027-01-01).
- **What a tick searches:** nothing while the gate is closed or `init()` has not finished. Otherwise, over the entries with `searchedNm < targetNm` that an active user wants: the one the session searched last, unless an active user of a lower `priority` number wants another; else the first by priority, then by the order of that user's request.
- **A step** is `searchArea` of `AirspaceAlert` with its session bookkeeping (`sessionHeld`, the restart at 5 NM after a switch of the area, the found boundaries copied from everything the session holds). The gate opens when the answer is built, before the users are told, so that a search may start while the alert judges. Then the users of that entry are told, by priority, each awaited.
- **A failed step** rejects the tick's promise, changes nothing and opens the gate; the next tick repeats it.

- [ ] **Step 1: Write the failing test of `groupAreasWithBoundaries`** in `AirspaceAreas.test.ts`: two sectors of a Class B named `ALPHA` (one of them twice, as copies) and one restricted area give two entries, in input order, with 3 and 1 boundaries, and `area` equal to what `groupAirspaceAreas` returns.
- [ ] **Step 2: Run it,** `npx vitest run test/unit/data/navdata/AirspaceAreas.test.ts` in `klncore`. Expected: FAIL, not a function.
- [ ] **Step 3: Implement it,** and create `BoundaryBuilder.ts`. Run again. Expected: PASS.
- [ ] **Step 4: Write the failing tests of `AreaCompletion`.** Set-up: `startFakeClock()`, a `MemoryFacilityClient`, `run(seconds)` that ticks and advances 1000 ms as the alert's tests do, and `wanted(...facilities)` = `groupAreasWithBoundaries` over their `LodBoundary`s. `chain(name, latitudes, options)` gives one 1 NM deep square per latitude offset in NM, all at 47 N 8 E. `CHAIN = chain('ALPHA', [0, 9, 18, 27])` as Class B has gaps of 8 NM.

  | Test | Assertions |
  |---|---|
  | `returns an area with every sector of a chain the request does not hold` | request with the first sector only: at once 1 sector, `isWhole` false; after `run(20)` and a new request 4 sectors, `isWhole` true, key, name and type those of the request |
  | `grows by 5 NM from 5 NM, for the class of the area only` | radii start 5, 10, 15; every difference in (0, 5]; every mask is Class B; the last radius is the distance from the first box's center to the farthest corner + 11, to 3 decimals; no further search in `run(30)` |
  | `searches no farther than 200 NM and takes the area for whole there` | one CTA box of 4 by 12 degrees: the last radius is 200 to 6 decimals, `isWhole` true after it, no further search |
  | `finds the sectors of a TMA filed under other classes` | `ALPHA TMA 1` as Class C wanted, `ALPHA TMA 2` as Class A 9 NM on: 2 sectors; mask Class A to E |
  | `returns an area that is no cylinder as it is` | restricted: same `area` object, `isWhole` true, no search in `run(5)` |
  | `searches an area once for two users` | two users, each with another sector of `CHAIN`: both get 4 sectors; the number of searches equals that of one user alone |
  | `serves the user with the lower priority number first` | user 2 wants `ALPHA`, `run(3)`, then user 1 wants `BRAVO` 60 NM south: the next search is centered on `BRAVO` with radius 5; after `BRAVO` is whole, `ALPHA` starts at 5 again and gets whole |
  | `goes on with an area when its user changes the order` | one user wants `[ALPHA, BRAVO]`, `run(3)`, then `[BRAVO, ALPHA]`: the next search is `ALPHA`'s with radius 20 |
  | `keeps the area of an inactive user without searching` | inactive after `run(3)`: no search in `run(10)`; active again: the next radius is 20 |
  | `completes an area an inactive user shares with an active one` | both get 4 sectors (Review Focus 2) |
  | `forgets an area no user wants` | `request(user, [])`, then wanted again: `isWhole` false, radius 5 |
  | `keeps an area while one of two users wants it` | one user leaves when it is whole: still 4 sectors and `isWhole` for the other, no search |
  | `keeps two areas of one name at different places apart` | `AIRSPACE CLASS C` at 47 N and at 48 N, one user each: each gets its own sectors only, and `heldArea` differs |
  | `gives two parts of one area the same number` | sectors 1 and 4 of `CHAIN` as two requests of one user: `heldArea` differs at first and is equal after `run(20)` |
  | `starts no step while a search of a user runs` | a pending `search(...)`: `isSearching()` true, no search in `run(3)`; after it settles the next tick searches. The same after it rejects. A second `search` meanwhile throws |
  | `tells the users of the area only, by priority` | two users of `ALPHA`, one of `BRAVO`: the calls after the first answer are those of `ALPHA`'s two, in order |
  | `opens the gate before it tells the users` | `isSearching()` is false inside `onAreaProgress` |
  | `repeats a failed step and reports it` | first search rejects: `tick()`'s promise rejects with that error; the next radius is 5 again; whole in the end |
  | `drops the answer for an area that is no longer wanted` | with a delay of 2500 ms, `request(user, [BRAVO])` while `ALPHA`'s step waits: no error, no call for `ALPHA`, `BRAVO` gets whole (Review Focus 1) |
  | `completes an area across the date line` | two Class B boxes of one name at 51 N, 179.6 E to 179.9 E and 179.9 E to 179.8 W, the first one wanted: 2 sectors (Review Focus 5) |

- [ ] **Step 5: Run them,** `npx vitest run test/unit/data/navdata/AreaCompletion.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 6: Implement `AreaCompletion`.** Run again. Expected: PASS.
- [ ] **Step 7: Add both files to `klncore/docs/contents.md`,** beside `AirspaceAreas.ts`.
- [ ] **Step 8: Run `npm test -w klncore` and `npm run typecheck`.** Expected: PASS.
- [ ] **Step 9: Commit:** `references #699 The search for the rest of an airspace area as a class of its own, which several users share`

### Task 2: The alert of both units on `AreaCompletion`

**Files:**
- Modify: `klncore/src/data/navdata/AirspaceAlert.ts`, `kln90b/src/KLN90BCore.ts` (about 524, 587, 668), `kln89/src/KLN89BCore.ts` (about 687 to 695, 848)
- Modify: `kln90b/docs/architecture.md` ("Alerts" and the boot), `kln89/docs/architecture.md`, `klncore/docs/contents.md`
- Test: `klncore/test/unit/data/navdata/AirspaceAlert.test.ts`, `kln90b/test/render/KLN90BCore.init.test.ts`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces: `new AirspaceAlert(settings, gps, airdata, navState, messageHandler, facilityLoader, completion: AreaCompletion, texts)`. It is an `AreaUser` with `priority = 1`. `stepSearchCircle`, `alertSearchCircle`, `JUMP_NM`, `STEP_PERIOD_MS` and `ALERT_SEARCH_CAP` stay exported from it; `STEP_RADIUS_NM` and `boxCenter` come from `AreaCompletion`.

**The rules:**
- `isActive()` is `gps.isValid()` and not inhibited. `onAreaProgress()` is `checkNearAirspaces()`.
- The circle's search runs in `completion.search(...)`, the building of its boundaries included, and is not started while `completion.isSearching()`.
- `checkNearAirspaces` takes its areas from `request(this, groupAreasWithBoundaries(copies, SUA_SECTOR_KEY))` in its first frame and skips the ones that are not whole, as now.
- Each unit's core builds one `AreaCompletion`, starts its `init()` beside the alert's, and ticks it after the alert (KLN 90B: directly after `airspaceAlert`).

- [ ] **Step 1: Change the tests' set-up.** In `AirspaceAlert.test.ts` a local `alertWith(...)` builds the alert with an `AreaCompletion` over the same client and returns `{init, tick}`: `init` awaits the alert's, then the completion's (a test counts the sessions in that order); `tick` calls both, the alert first, and returns the promise of the one that started a search. It must call both always, so that a second search in one tick would show. The seven places that build an alert use it. The `boxCenter` tests move to `AreaCompletion.test.ts`. In `KLN90BCore.init.test.ts` the expected order of the calculations gets `areaCompletion` after `airspaceAlert`.
- [ ] **Step 2: Run** `npx vitest run test/unit/data/navdata/AirspaceAlert.test.ts` in `klncore`. Expected: FAIL, the constructor takes no completion.
- [ ] **Step 3: Move the alert onto the completion** and delete what moved: `AreaSearch`, `areaSearchMask`, `isCylinderFacility`, `boxCenter`, `farthestCornerNm`, `buildBoundaries`, `nextFrame`, `nextAreaSearch`, `searchArea`, `wholeArea`, `isWhole`, and their fields and constants. Wire both cores.
- [ ] **Step 4: Run the file again.** Expected: PASS, with no assertion changed (`git diff` of the test shows set-ups, imports and the moved tests only).
- [ ] **Step 5: Update the documents:** who owns the second search, its limit of 200 NM, the order of the ticks, one search at a time over all users.
- [ ] **Step 6: Run `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89` at the same time, and `npm run typecheck`.** Expected: PASS.
- [ ] **Step 7: Commit:** `references #699 The airspace alert takes the rest of its areas from the shared search`

### Task 3: The SUA list and SUA 1 with whole areas

**Files:**
- Modify: `kln89/src/data/navdata/NearestSuaList.ts`, `kln89/src/pages/NearestSuaPage.tsx`, `kln89/src/KLN89BCore.ts`
- Modify: `kln89/docs/architecture.md`, `kln89/docs/architecture-brief.md`, `kln89/docs/features.md`, `kln89/docs/decisions.md`, `kln89/docs/roadmap.md` (the cost)
- Test: `kln89/test/render/NearestSuaList.test.ts`, `kln89/test/render/pages/NearestSuaPage.test.ts`, `kln89/test/render/pages/Nav4Map.test.ts`

**Interfaces:**
- Consumes: `AreaCompletion` as in Task 1.
- Produces: `new NearestSuaList(loader, position, completion: AreaCompletion)`, an `AreaUser` with `priority = 2`, always active; `NearestSua.area` is no longer `readonly`; new `areaOf(areaKey: string): AirspaceArea | null`, the present area of the list with that key.

**The rules:**
- Its own search runs in `completion.search(...)` and waits while `completion.isSearching()`; its own `isSearching` goes. A due search stays due until the gate is open.
- The KLN 89 ticks `airspaceAlert`, then `nearestSua`, then the completion. `nearestSua` moves from behind the nearest lists to there.
- After a search, the candidates nearest first: one whose `heldArea` equals that of a candidate already taken is skipped, and the next takes its place. The five taken are requested with their boundaries. The distance that ranks an area comes from the search, as now; the radius rules and `isComplete()` stay.
- `onAreaProgress()` requests the same five again, puts the areas into the same `NearestSua` objects and refreshes distance and bearing. The order does not change.
- `NearestSuaPage` takes `areaOf(this.area.key) ?? this.area` at the start of each display tick.

- [ ] **Step 1: Write the failing tests of the list.** `R` is `square('R…', -d)` for d = 2, 4, 6, 8 (south). `BRAVO` is `square('BRAVO', d, HOME, BoundaryType.ClassB)` for d = 10, 19, 28, 37: the circle of 25 NM holds the first two.

  | Test | Assertions |
  |---|---|
  | `completes a Class B whose sectors lie beyond the circle, with five areas within 25 NM (#699)` | after `CALC_TICK` the fifth entry is `BRAVO` with 2 sectors; after 20 more calculation ticks 4 sectors; the ranks and names unchanged; the list's own radii since the start are all 25 |
  | `completes a TMA filed under several classes (#699)` | the same with `BRAVO TMA 1` to `BRAVO TMA 4`, Class C and A in turn: 4 sectors |
  | `takes distance and bearing from a sector that came in (#699)` | `BRAVO` as two boxes, in NM east and north of `HOME`: 0 to 11 by 20 to 21, and 20 to 22 by 15.5 to 16.5, whose nearest corner is 25.3 NM away. Once it has 2 sectors the aircraft moves 9.5 NM east, no jump and before the next search: after one calculation tick the distance is 18.7 NM, to 0.1 (20.0 to the first box alone) |
  | `lists an area once when two of its parts are in the circle (#699)` | `R2`, `R4`, `R6`, `R24` south, and `ALPHA` as three Class B boxes, in NM east and north: -11 to -9 by 21.5 to 22.5, 9 to 11 by 21.5 to 22.5, and -1 to 1 by 25.5 to 26.5, which joins the two and lies outside the circle. At first `R2, R4, R6, ALPHA, ALPHA`; after the next periodic search `R2, R4, R6, ALPHA, R24`, `ALPHA` with 3 sectors |
| `completes its areas again after a power cycle (#699)` | `powerCycleToFrame` after 3 calculation ticks; 25 ticks later 4 sectors (Review Focus 3) |
  | `goes on completing after a failed search of the list (#699)` | `failingClient`, `fail(true)` over one period while `BRAVO` is half complete: the list stays and `BRAVO` gets 4 sectors (Review Focus 4) |

- [ ] **Step 2: Write the failing test of SUA 1:** `keeps up with a sector that comes in while the page shows (#699)`. `BRAVO` at 2, 11, 20 NM with a ceiling of 5000 ft and at 29 NM with 9000 ft, and four restricted squares south. Row 2 is ` Below 5000ft   ` after opening and ` Below 9000ft   ` after 30 calculation ticks; the name and the rank stay.
- [ ] **Step 3: Write the failing test of NAV 4:** `outlines the sectors beyond 25 NM, without the border inside the area (#699)`, range 160 (8 NM a pixel, the aircraft in column 56). Class B sectors of one name from 10 to 42 NM and from 42 to 106 NM east, both 36 NM north and south, and four small restricted squares 3 NM west. Once settled: columns 58 to 69 of row 16 and of row 24 are lit, column 69 is lit in rows 16 to 24, columns 61 and 62 are dark in rows 17 to 23.
- [ ] **Step 4: Run the three files.** Expected: the new tests FAIL on the sectors, the ceiling and the outline; the others pass.
- [ ] **Step 5: Implement the list, the page and the wiring.** Run again. Expected: PASS. An earlier test of the list that now fails on the tick of a search is a finding: check it against the rules above before you change it.
- [ ] **Step 6: Measure the tick cost** with a throwaway script outside the repository (the scratchpad), run with Vitest or Node over synthetic facilities: five cylinder areas for the list and five for the alert, two of them shared, each of 80 sectors with 60 vectors, among 1500 cylinder boundaries found in all. Report in Node: (a) the handling of one answer, grouping and progress of both users, (b) `NearestSuaList.tick` without a search, (c) one `Nav4Map.redraw` with five whole areas. The bar: each times 10 stays well under 33 ms. What fails is fixed before the commit: for (a) the users are told in separate frames (`nextFrame`), for (b) and (c) bring the numbers to the maintainer first.
- [ ] **Step 7: Update the documents.** `architecture.md` and its brief: the list on the completion, the tick order. `features.md`: NAV 4 and SUA 1 show whole areas, the outline grows meanwhile. `decisions.md`: the growing outline (the maintainer, 2027-01-01). `roadmap.md`: the numbers of Step 6 beside those of block 7b.
- [ ] **Step 8: Run `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89` at the same time, then `npm run typecheck` and `npm run build`.** Expected: PASS; the build goes to `build/`, so `communityDir` must be unset.
- [ ] **Step 9: Commit:** `fixes #699 KLN 89: The nearest special use airspaces have all their sectors, so NAV 4 outlines a whole Class B, C, TMA or CTA`

## After the tasks

- A review of the whole branch, with mutation checks of the reviewer's own choice. The reviewers are not told of any mutation in advance.
- The branch stays until the maintainer approves the merge into `kln89`.
