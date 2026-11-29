# CTR 1 recomputation keeps the plan's Center waypoints (#508) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A CTR 1 recomputation finds the plan's Center waypoints again, offers only crossings without one, shows `NO NEW CTR WPTS FOUND` when nothing is new, and resets on a plan edit after the insertion.

**Architecture:** `airspaceIntersectionsAlongRoute` replaces its order-walking `cleanup` with route-distance grouping, vertex probes and position-based from/to Centers. `Ctr1Page` matches a plan user waypoint within 1 NM, and gets a `NONE_NEW` state. `syncCtrState` also resets `DONE` and `NONE_NEW` on a leg change.

**Tech Stack:** TypeScript, `@microsoft/msfs-sdk` (`GeoPoint`, `LodBoundary`), Vitest (unit and render stages).

**Spec:** `docs/superpowers/specs/2026-11-29-ctr-recompute-design.md`

## Global Constraints

- `target: es2017`; no newer runtime features.
- No change to `BoundaryUtils`.
- Display texts in column 0 of the right half page: `NO NEW CTR` on row 3, `WPTS FOUND` on row 4 (0-based rows 2 and 3).
- Cite manual pages (5-25 to 5-27) and the AVsoftech trainer check (2026-11-29) in comments; never copy manual text.
- One commit for the whole fix: `fixes #508 ...`, with the tests, the spec and this plan.

## Review Focus

- A route vertex that is not a user waypoint lying on a boundary (a VOR exactly on the line): a crossing is still listed once, with the right Centers. Unit test in Task 1.
- The first leg starting on a boundary (route start on the line): no crossing before the start, from Center = the one after. Covered by the clamp of the before probe to the route start; unit test in Task 1.
- Two real crossings closer than 1 NM (a boundary corner clipped by a leg): merged into one group whose Centers are those before the first and after the last; if equal, no crossing. Unit test in Task 1.
- A user waypoint the pilot moved on its SUP page by more than 1 NM: no longer matched, a new waypoint is offered. Accepted, not tested.
- An edit between computation and insertion while `NONE_NEW` is shown: resets like `CALCULATED`. Render test in Task 2.

---

### Task 1: Crossings from position (`AirspacesAlongRoute.ts`)

**Files:**
- Modify: `kln90b/services/AirspacesAlongRoute.ts` (`airspaceIntersectionsAlongRoute`, `getAirspacesForLeg`, `cleanup`, `areIntersectionsEqual`)
- Test: `test/unit/services/AirspacesAlongRoute.test.ts`

**Interfaces:**
- Produces: `airspaceIntersectionsAlongRoute(route, utils, filter): Promise<AirspaceIntersection[]>`, unchanged signature and type. Each result now has the Centers taken from position, and there is at most one result per 1 NM group.

- [ ] **Step 1: Write the failing unit tests** in a new `describe('Center crossings along the route (#508)')`. Use a fake `utils.getAirspaces` that returns every boundary passed to it, two or three Centers named `KZFW TEST`, `KZAB TEST` and `KZDV TEST`, and `BoundaryType.Center` as the filter. Assert on `{legIdx, from: airspaceFrom.facility.name, to: airspaceTo.facility.name}` and on the lat/lon to 1e-6:
  - `gives one crossing for a route waypoint that lies on a slanted boundary`: the boundary from (42.233, -102) to (41.662, -98), and a route KAAA (40.123, -101.37), P, KBBB (45.071, -99.213), where P is the point where the leg KAAA–KBBB crosses the boundary in the flat lat/lon math. Expected: exactly one result, `KZFW TEST` to `KZAB TEST`, within 1e-6° of P.
  - `takes the Centers from position at a vertex that both legs miss`: the same route, with P moved 1e-9° onto the far side of the line so that neither leg hits it exactly. Expected: one result at P.
  - `gives no crossing before a route that starts on a boundary`: the route starts at P and runs north. Expected: no crossing at P.
  - `merges two crossings closer than 1 NM and drops the group when its Centers are equal`: a leg that clips a corner of `KZAB TEST`, entering and leaving it within 0.5 NM. Expected: no result.
- [ ] **Step 2: Run** `npx vitest run --project unit test/unit/services/AirspacesAlongRoute.test.ts`. Expected: the vertex tests FAIL (two results, or none).
- [ ] **Step 3: Implement.**
  - `getAirspacesForLeg`: also record `alongRoute: NauticalMiles` (the lengths of the earlier legs plus `distFromIntersection`). Sort all half intersections by `alongRoute`.
  - Vertex probes: for each interior vertex `k` (1..n-2) with no half intersection within 1 NM of its `alongRoute`, if `centerAt(before(k))` and `centerAt(after(k))` differ, add a candidate at the vertex with `legIdx = k`.
  - Group: in `alongRoute` order, a group takes every candidate within 1 NM (`GeoPoint.equals` with 1 NM, as `areIntersectionsEqual` does today) of its first member.
  - Per group: `from = centerAt(probe(first, -0.5 NM))`, `to = centerAt(probe(last, +0.5 NM))`. Emit `{legIdx: first.legIdx, airspaceFrom: from, airspaceTo: to, intersection: first.intersection}` unless either is null or `areAirspacesEqual(from, to)`.
  - `probe(point, legIdx, nm)`: step `nm` along the leg in flat lat/lon: degrees of latitude, and longitude scaled by `cos(lat)`, 60 NM to the degree. When the step passes the leg's start or end, continue the remainder onto the previous or next leg. At the route's start or end, clamp to that waypoint.
  - `centerAt(lat, lon)`: the first boundary of the deduplicated union of `airspaces[*]` for which `BoundaryUtils.isInside` holds, else null.
  - Remove the `fromAirspace` walk and the start-airspace `console.assert`.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `npx vitest run --project render test/render/pages/right/Ctr1Page.test.ts`. Expected: PASS except the assertions that Task 2 changes, which do not fail yet.

### Task 2: CTR 1 matching, `NONE_NEW`, reset after the insertion

**Files:**
- Modify: `kln90b/data/VolatileMemory.ts:375` (`CtrState`), `kln90b/pages/right/Ctr1Page.tsx`, `kln90b/pages/right/CtrState.ts`
- Test: `test/render/pages/right/Ctr1Page.test.ts`

**Interfaces:**
- Consumes: Task 1's `airspaceIntersectionsAlongRoute`.
- Produces: `CtrState.NONE_NEW`, appended after `FULL`.

- [ ] **Step 1: Write the failing render tests.**
  - A `slantedWorld(a1, a2, b1, b2)` helper in the test file: KAAA (40.123, -101.37), KBBB (45.071, -99.213), KCCC (50.317, -100.851), BGD (43.25, -100), GCK (48.25, -100), and Centers KZFW `[[a1,-102],[a2,-98],[38,-98],[38,-102]]`, KZAB `[[b1,-102],[b2,-98],[a2,-98],[a1,-102]]`, KZDV `[[52,-102],[52,-98],[b2,-98],[b1,-102]]`, with frequencies 120, 121 and 122.
  - `finds both inserted Center waypoints again on a slanted boundary (5-27, #508)`, for the duplicate geometry `(42.233, 41.662, 47.773, 47.239)` and the dropped geometry `(43.057, 43.318, 47.64, 47.072)` (use `it.each`): compute, insert, leave and reselect FPL 1, compute. Expected: `right()` equals `['           ', '           ', 'NO NEW CTR ', 'WPTS FOUND ', '           ', '           ']`; the waypoints are `[['BGD00', false, 'KZFW TEST', 'KZAB TEST'], ['GCK00', false, 'KZAB TEST', 'KZDV TEST']]`; FPL 1 is `['KAAA', 'BGD00', 'KBBB', 'GCK00', 'KCCC']`; ENT again leaves both unchanged; no errors.
  - Change `shows 0 NEW WPTS for a plan inside one Center` and the `0 NEW WPTS` assertion in `does not count a Center waypoint that the plan already holds` to the `NO NEW CTR` / `WPTS FOUND` rows, and drop their characterization label where the trainer now backs it. In the second test, ENT no longer shows INSERTION COMPLETE: assert that the rows stay the same.
  - `goes back to the computation when a waypoint is added after the insertion (#508)`: KAAA, KBBB; ENT, ENT; add KCCC as `extendedAfterInsertion` does, without leaving the page. Expected: the compute prompt rows.
  - `goes back to the computation when a Center waypoint is deleted after the insertion (#508)`: delete BGD00 with `fpl.deleteLeg(1)`, then a 250 ms tick. Expected: the compute prompt.
  - `stays at INSERTION COMPLETE when the waypoint confirmation is cancelled (#508)`: enter KCCC, ENT to the waypoint page, then CLR. Expected: the INSERTION COMPLETE rows and an unchanged plan.
  - `goes back to the computation when the plan is edited while NO NEW CTR WPTS FOUND is shown (#508)`.
  - Simplify `extendedAfterInsertion`: the leave-and-reselect is no longer needed for the reset, but keep it, because the #102 test relies on a fresh page.
- [ ] **Step 2: Run** `npx vitest run --project render test/render/pages/right/Ctr1Page.test.ts`. Expected: the new and changed tests FAIL.
- [ ] **Step 3: Implement.**
  - `getWaypointIfExistsInFpl`: a USR leg waypoint within 1 NM (`GeoPoint.distance` in GA radians against `UnitType.NMILE.convertTo(1, UnitType.GA_RADIAN)`).
  - `calculateCenterWaypoints`: the state is `NONE_NEW` when no waypoint is new, else `CALCULATED`.
  - `isEnterAccepted` and `enter`: `NONE_NEW` is not accepted and returns `Not_Handled`.
  - The render function gets a `refNoneNew` `<pre>` with two blank rows, then `NO NEW CTR` and `WPTS FOUND`; `tick` toggles all five refs per state (a small `show(ref)` helper is fine).
  - `insertIntoFpl`: after inserting, `computedLegs = [...fpl.getLegs()]`.
  - `syncCtrState`: the leg-change reset covers `CALCULATED`, `FULL`, `DONE` and `NONE_NEW`.
  - Ctr2Page: none; it lists `waypoints` in any state.
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit` and `npm run build`. Expected: all green, and no new circular-dependency warnings.
- [ ] **Step 5: Commit** (the spec and this plan included):

```bash
git add kln90b test docs/superpowers
git commit -m "fixes #508 CTR 1 finds the plan's Center waypoints again, takes each crossing's Centers from position, shows NO NEW CTR WPTS FOUND and resets on a plan edit after the insertion"
```
