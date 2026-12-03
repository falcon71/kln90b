# EFB route import database filter (#556) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The EFB route import refuses en-route fixes the unit's database does not hold (localizers, VOTs, TACAN-only
stations, coded terminal intersections) and reports them as deleted.

**Architecture:** One predicate in `EfbRouteResolver` applied in `loadFacility` (every lookup of the import) and to the
airway intersections that skip `loadFacility`. A refused fix becomes `{missing: ident}`, which the existing fit reports
as WAYPOINT xxx DELETED.

**Tech Stack:** TypeScript, msfs-sdk, Vitest render stage.

**Spec:** `docs/superpowers/specs/2026-11-30-efb-database-filter-design.md`

## Global Constraints

- Procedure fixes (SidStar) are untouched; `KLNFacilityLoader.getFacility` is untouched.
- Reuse `isInDatabase` (`kln90b/data/navdata/DatabaseVor.ts`) and `isCodedTerminalIntersection`
  (`kln90b/data/navdata/IcaoBuilder.ts`); no new filter rules.
- Keep manual references in comments (2-2, #489; 3-50, 6-5, #542).
- One commit: `fixes #556 …`, with the tests, the design doc and this plan.

## Review Focus

- A named terminal fix (DF1 / PEENA style, no digit) on an en-route leg must still load — pinned in Task 1.
- An airway whose entry fix was refused flies direct to its exit (entry stays the fix before) — follows from `previous`
  not being updated for a missing fix; pinned in Task 1.
- A coded terminal intersection given on an airway (type `W`, not loaded) — pinned in Task 1.
- The departure/destination airport path through `loadFacility` must keep loading — existing tests cover it.
- A held user waypoint (region XX/XY) is not a VOR or terminal fix and never reaches the check — existing #187 tests.

---

### Task 1: Refuse non-database fixes in the EFB import

**Files:**
- Modify: `kln90b/services/EfbRouteResolver.ts` (`loadFacility`, `resolveAirway`, class doc)
- Test: `test/render/services/KlnEfbLoader.test.ts`
- Add: the spec and this plan

**Interfaces:**
- Produces: `private static inUnitDatabase(facility: Facility): boolean` in `EfbRouteResolver` — `isInDatabase(facility) && !isCodedTerminalIntersection(facility.icaoStruct)`.

- [ ] **Step 1: Write the failing tests** in a new `describe('EFB route import of fixes outside the database (#556)')`
  (route `departure: kaaa, destination: kbbb`, fixes around 47.2 N 8.1 E):
  - `it.each` over `[['localizer', VorType.ILS], ['VOT', VorType.VOT], ['TACAN', VorType.TACAN]]`: enroute
    `[vor('IXX', …, {type}), abc]` → `fplIdents` `['KAAA', 'ABC', 'KBBB']`, messages contain `'WAYPOINT IXX DELETED'`.
  - coded terminal fix `intersection('CF12', …, {airport: 'KBBB'})` → `['KAAA', 'ABC', 'KBBB']`,
    `'WAYPOINT CF12 DELETED'`.
  - named terminal fix `intersection('PEENA', …, {airport: 'KBBB'})` → loaded: `['KAAA', 'PEENA', 'ABC', 'KBBB']`, no
    `DELETED` message.
  - In the airway describe: a localizer on Q118 (a `vor('VVV', …, {type: VorType.ILS})` in the facilities, given on the
    airway as in "loads a VOR on an airway as the VOR") → `['KMIA', 'KPASA', 'F1', 'HEVAN', 'BONNT', 'KORD']`,
    `'WAYPOINT VVV DELETED'`.
  - In the airway describe: `intersection('CF12', 27.5, -80.7, {airport: 'KMIA'})` on Q118 in place of F2 →
    `['KMIA', 'KPASA', 'F1', 'HEVAN', 'BONNT', 'KORD']`, `'WAYPOINT CF12 DELETED'`.
  - In the airway describe: a refused entry: enroute `[cf12, {fix: hevan, via: 'Q118'}, bonnt]` with CF12 on the airway
    at index 0 → the airway has no entry and flies direct: `['KMIA', 'HEVAN', 'BONNT', 'KORD']`, `'WAYPOINT CF12 DELETED'`.
  - In the point-bearing-distance describe: reference `intersection('CF12', 49.0, 10.0, {airport: 'KAAA'})` in the
    facilities, name `'CF12R'` → `['KAAA', 'WLD', 'KBBB']`, `'WAYPOINT CF12 DELETED'`, `userWaypoints` `[]`.

- [ ] **Step 2: Run** `npx vitest run test/render/services/KlnEfbLoader.test.ts` — the new tests fail except PEENA
  (control: passes before and after).

- [ ] **Step 3: Implement.** `loadFacility` returns `null` when the loaded facility fails `inUnitDatabase` (log why).
  In `resolveAirway`, a type-`W` airway waypoint failing `inUnitDatabase` becomes `{missing: ident}`. Note in the class
  doc that every fix the import looks up must be one the unit's database holds (#556).

- [ ] **Step 4: Run** the file, then `npx tsc --noEmit`, `npm test`, `npm run build` — all green.

- [ ] **Step 5: Commit** `fixes #556 the EFB route import loads only fixes of the unit's database: no localizer, VOT,
  TACAN-only station or coded terminal intersection en route, on an airway or as a reference (2-2, 6-5; #489, #542)`.
