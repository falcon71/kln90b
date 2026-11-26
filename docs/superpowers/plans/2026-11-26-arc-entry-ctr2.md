# A DME arc entry and a Center waypoint moved on the SUP page (#510, #541) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The SUP page can no longer take a DME arc entry off its arc (#510), and CTR 2 shows each Center waypoint as CTR 1 computed it (#541).

**Architecture:** #510: `SupPage.redraw` makes RAD, DIS, LAT and LON read-only when the shown facility is the entry of an arc in FPL 0. #541: `CenterWaypoint` keeps the latitude and longitude of the computation, and `Ctr2Page.redraw` shows those instead of the facility's current position.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent), Vitest render stage (happy-dom, `test/harness`).

**Spec:** `docs/superpowers/specs/2026-11-26-arc-entry-ctr2-design.md`

## Global Constraints

- Branch `fix-510-541`; never push. One commit per issue: `fixes #510 …` and `fixes #541 …`, each with its test, each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Comments cite manual pages and the trainer check (`6-17`, `5-25..5-27`, "KLN 89 trainer, 2026-11-26"); never copy manual text.
- `target: es2017`; American English; no counts in prose for collections that grow.
- Verification for each task: `npx tsc --noEmit` clean, and the full `npm test` green.

## Review Focus

1. The arc entry after `MOVE?` (a new facility put in by `Flightplan.setArcEntry`): still read-only, because the check reads FPL 0 at every redraw. Covered by the check's design (no cached flag); no extra test.
2. An ordinary user waypoint on the SUP page stays editable — held by the existing `SupPage.test.ts` edit tests (RAD, DIS, latitude, longitude), which must stay green.
3. The REF field of an arc entry stays editable, as for a database waypoint (the design). Asserted in Task 1's test.
4. An existing Center waypoint found again by a second computation (`getWaypointIfExistsInFpl`): its copied position is its current one, which equals the intersection by construction. Held by the existing `#362` tests in `Ctr2Page.test.ts`.
5. The CTR list reset when the plan changes (#301, #348) is untouched; existing tests hold it.

---

### Task 1: #510 — a DME arc entry of FPL 0 is read-only on the SUP page

**Files:**
- Modify: `kln90b/pages/right/SupPage.tsx` (`redraw`, the `else` branch that sets `isReadonly` from `isUserWpt`; a new private method)
- Test: `test/render/pages/right/SupPage.test.ts` (new `describe` block at the end)

**Interfaces:**
- Produces: `private isArcEntryOfFpl0(facility: Facility): boolean` in `SupPage` — true when some leg of `this.props.memory.fplPage.flightplans[0].getLegs()` has `arcData !== undefined` and `ICAO.valueEquals(leg.arcData.entryFacility.icaoStruct, facility.icaoStruct)`.

- [ ] **Step 1: Write the failing test**

In `SupPage.test.ts` import `arcWorld` from `../../../harness/fixtures` and `savedFlightplan` from `../../../harness/storage`. New block:

```ts
// #510, 6-17: the KLN 89 trainer, 2026-11-26 (third check): no page lets the pilot edit the position, radial or
// distance of a DME arc intercept; only MOVE? changes it. On the SUP page the entry of an arc in FPL 0 is read-only
// like a database waypoint, so no edit can take it off the arc (the turn calculation threw on every tick)
describe('SUP page of a DME arc entry (#510)', () => {
    it('takes the cursor only on the ident and REF of the entry of an arc in FPL 0 (6-17, #510)', async () => {
        const w = arcWorld();
        const unit = await bootUnit({facilities: w.facilities, position: w.at(225, 10), magvar: 0, storage: savedFlightplan(0, [w.kprc])});
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        const entry = unit.props.memory.fplPage.flightplans[0].getLegs().find(leg => leg.arcData !== undefined)!.arcData!.entryFacility;
        await unit.panel.selectPage('R', 'SUP  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', entry.icaoStruct.ident.trim());
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(REF_DELAY_MS);
        expect(rightRows()[0].trim()).toBe(entry.icaoStruct.ident.trim()); // precondition: the entry is shown

        const rows = new Set<number>();
        for (let i = 0; i < 8; i++) {
            rows.add(unit.panel.focused('R')!.row);
            await unit.panel.outer('R', 1);
        }

        expect([...rows].sort()).toEqual([0, 1]); // the ident and REF, never RAD, DIS, LAT or LON (rows 2 to 5)
        expect(unit.errors).toEqual([]);
    });
});
```

Adjust only the harness calls to what `test/harness` offers (e.g. whether `enterIdent` already confirms, whether `cursor` focuses the ident first); the assertion `[0, 1]` is the requirement. Add `settle` to the `boot` import.

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run test/render/pages/right/SupPage.test.ts -t "#510"`
Expected: FAIL, the set contains rows 2 to 5.

- [ ] **Step 3: Implement**

Add `isArcEntryOfFpl0` (above). In `redraw`'s stored-facility branch compute `const editable = isUserWaypoint(facility) && !this.isArcEntryOfFpl0(facility);` and use `!editable` for `refBearing`, `refDist`, `lat` and `lon`; `ref` stays `false`. Comment: `//#510, 6-17, the KLN 89 trainer, 2026-11-26: an arc intercept is moved only with MOVE?; an edit took it off the arc`.

- [ ] **Step 4: Run the test, tsc and the full suite**

Run: `npx vitest run test/render/pages/right/SupPage.test.ts`, then `npx tsc --noEmit`, then `npm test`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add kln90b/pages/right/SupPage.tsx test/render/pages/right/SupPage.test.ts
git commit -m "fixes #510 the entry of a DME arc in FPL 0 is read-only on the SUP page, so no edit takes it off the arc"
```

### Task 2: #541 — CTR 2 shows the position of the computation

**Files:**
- Modify: `kln90b/pages/right/Ctr1Page.tsx` (`CenterWaypoint`, `getWaypointIfExistsInFpl`, `createWpt`)
- Modify: `kln90b/pages/right/Ctr2Page.tsx:115-116` (`redraw`)
- Test: `test/render/pages/right/Ctr2Page.test.ts` (in `describe('CTR 2 page (5-25, 5-26)')`)

**Interfaces:**
- Produces: `CenterWaypoint` gains `lat: number` and `lon: number`, with a doc comment: the position as CTR 1 computed it (#541).

- [ ] **Step 1: Write the failing test**

Import `KLNFacilityRepository` (`../../../../kln90b/data/navdata/KLNFacilityRepository`) and `ICAO` from `@microsoft/msfs-sdk`.

```ts
// #541: the AVsoftech KLN 90B trainer (unreliable), 2026-11-26: after a Center waypoint was moved on its SUP page,
// CTR 2 kept all of its old values. The guide (5-25..5-27) does not cover it. The move is what SupPage.setLatitude
// does: KLNFacilityRepository.update with a new latitude
it('shows the position of the computation after the waypoint is moved (#541)', async () => {
    const unit = await computed();
    const repo = KLNFacilityRepository.getRepository(unit.props.bus);
    const bgd00 = repo.get(ICAO.value('U', 'XY', '', 'BGD00'))!;
    repo.update(bgd00, fac => fac.lat = 42.85);
    await unit.panel.inner('R', 1);

    expect(right()).toEqual([' BGD00  new', 'FW -ABQ CTR', 'BGD    180°', '     30.1nm', 'N 42°45.00\'', 'W100°00.00\'']);
});
```

Check the exact `repo.get` key form against `SupPage.test.ts`'s `userWaypoint` helper (it uses region `XX`; Center waypoints use `TEMPORARY_WAYPOINT`, `XY`).

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run test/render/pages/right/Ctr2Page.test.ts -t "#541"`
Expected: FAIL, row 4 is `N 42°51.00'`.

- [ ] **Step 3: Implement**

Add `lat`/`lon` to `CenterWaypoint`; fill them in `createWpt` from `intersection.intersection` and in `getWaypointIfExistsInFpl` from `leg.wpt.lat`/`lon`. In `Ctr2Page.redraw` show `wpt.lat`/`wpt.lon`. Comment on the interface: `#541: the position as CTR 1 computed it; CTR 2 shows the computation as made (the AVsoftech trainer, 2026-11-26)`.

- [ ] **Step 4: Run the test, tsc and the full suite**

Run: `npx vitest run test/render/pages/right/Ctr2Page.test.ts`, then `npx tsc --noEmit`, then `npm test`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add kln90b/pages/right/Ctr1Page.tsx kln90b/pages/right/Ctr2Page.tsx test/render/pages/right/Ctr2Page.test.ts
git commit -m "fixes #541 CTR 2 shows a Center waypoint at the position CTR 1 computed, also after it is moved on the SUP page"
```
