# CTR 1 Center Waypoint Matching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When CTR 1 is computed again, each Center crossing matches only the user waypoint at an end of its own leg, so an out-and-back plan lists BGD00 and BGD01 once each (#549).

**Architecture:** `getWaypointIfExistsInFpl` in `Ctr1Page.tsx` stops scanning the whole plan. It looks at `route[legIdx - 1]` and `route[legIdx]` of the current route, takes the nearer user waypoint within `SAME_WAYPOINT_DISTANCE`, and skips a waypoint that an earlier crossing of the same computation already claimed.

**Tech Stack:** TypeScript, MSFS SDK, Vitest render stage.

**Spec:** `docs/superpowers/specs/2026-11-29-ctr-waypoint-matching-design.md`

## Global Constraints

- es2017 target; no newer runtime features.
- Keep the manual reference `5-27` and add `#549` in the comment of the changed function.
- One commit for the issue, message starts `fixes #549`, and includes the spec, this plan, the code and the tests.

## Review Focus

- A user waypoint of the plan near the boundary but not on the crossing's leg is not taken for that crossing; a new Center waypoint is created instead. This is covered by test 3 below.
- A plan edited in front of the Center waypoints still matches them; this is covered by test 2.
- The single-crossing recompute tests (#508, including the slanted world) stay green.

---

### Task 1: Match each crossing to its own leg ends

**Files:**
- Modify: `kln90b/pages/right/Ctr1Page.tsx` (`calculateCenterWaypoints` around line 227, `getWaypointIfExistsInFpl` at line 291)
- Test: `test/render/pages/right/Ctr1Page.test.ts` (the `#549` describe at line 317)

**Interfaces:**
- `private getWaypointIfExistsInFpl(intersection: AirspaceIntersection, route: Facility[], claimed: Set<Facility>): CenterWaypoint | null`. The caller passes the `route` it computed with and one `claimed` set for the whole computation. A match is added to `claimed`.

- [ ] **Step 1: Turn the pin into a test, and add two more in the `#549` describe**

1. Change `it.fails('lists each existing Center waypoint of an out-and-back plan once (#549)'` to `it(`. Update the describe comment so it no longer says "Pin".
2. Add `'matches the Center waypoints again after a waypoint is added in front of the plan (#549)'`:
   - `fa00 = intersection('FA00', 39.0, -100.0)`, which is inside KZFW, so FA00→KAAA crosses nothing.
   - Boot with `onCtr1(w => [w.kaaa, w.kbbb, w.kaaa], [fa00])`, then ENT, ENT.
   - Precondition: `['KAAA', 'BGD00', 'KBBB', 'BGD01', 'KAAA']`.
   - Call `unit.props.memory.fplPage.flightplans[1].insertLeg(0, {wpt: fa00, type: KLNLegType.USER})`, then `await vi.advanceTimersByTimeAsync(250)`, then ENT.
   - Expect `waypoints` to equal `[['BGD00', false, 'KZFW TEST', 'KZAB TEST'], ['BGD01', false, 'KZAB TEST', 'KZFW TEST']]`.
   - Expect `right()` to equal `NONE_NEW`.
   - Expect `fplIdents(unit, 1)` to equal `['FA00', 'KAAA', 'BGD00', 'KBBB', 'BGD01', 'KAAA']`.
   - Expect `unit.errors` to equal `[]`.
3. Add `'does not take a user waypoint off the crossing\'s leg for that crossing (#549)'`:
   - The plan is KAAA, KBBB, KAAA with a pilot waypoint `NEAR` that is not on the crossing's leg. Make it a user facility within 1 NM of the crossing N 42°45' W100°: `userWaypoint` from the harness builders if one exists, otherwise a `FacilityType.USR` built the way the existing tests build one. Place it in the plan as KAAA, KBBB, NEAR, KCCC. NEAR sits on neither leg end of the KAAA→KBBB crossing.
   - ENT once.
   - Expect the first crossing's waypoint to be `isNew === true` with an ident other than `NEAR`.
   - If KBBB→NEAR→KCCC adds crossings of its own, assert only on the first entry.
4. Note for the builder: the test must fail on master. If the pre-fix code also creates a new waypoint for this plan, move NEAR so that the old whole-plan scan would match it while the leg-end check does not.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --project render test/render/pages/right/Ctr1Page.test.ts`
Expected: the three `#549` tests fail. In the first two, BGD00 appears twice. In the third, NEAR is matched with `isNew` false.

- [ ] **Step 3: Implement the leg-end match**

In `getWaypointIfExistsInFpl`, the candidates are `route[intersection.legIdx - 1]` and `route[intersection.legIdx]`. Keep a candidate only if it is a `FacilityType.USR` that is not in `claimed` and lies within `SAME_WAYPOINT_DISTANCE`. Take the nearer one, add it to `claimed`, and return the same `CenterWaypoint` object as today.

In `calculateCenterWaypoints`, build `const claimed = new Set<Facility>()` and pass `route` and `claimed` into the `existing` map. Update the doc comment: 5-27, and #549 for the crossing's own leg ends and a waypoint claimed only once.

- [ ] **Step 4: Run the CTR tests and then the whole suite**

Run: `npx vitest run --project render test/render/pages/right` and then `npm test` and `npx tsc --noEmit`
Expected: everything passes and tsc is clean.

- [ ] **Step 5: Commit**

```bash
git add kln90b/pages/right/Ctr1Page.tsx test/render/pages/right/Ctr1Page.test.ts docs/superpowers/specs/2026-11-29-ctr-waypoint-matching-design.md docs/superpowers/plans/2026-11-29-ctr-waypoint-matching.md
git commit -m "fixes #549 CTR 1 matches each Center crossing only to a user waypoint at its own leg ends, so an out-and-back plan lists both Center waypoints, also after waypoints are added in front"
```
