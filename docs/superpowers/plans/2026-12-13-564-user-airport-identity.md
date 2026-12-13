# #564 and #596: a user airport and a database airport of one ident are two waypoints — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A user airport and a database airport with the same ident are two waypoints in every comparison of both
units, so a waypoint entry offers the duplicate page and the APT page scans from one to the other (#564), and a remark
is found whichever region form its airport's ICAO arrives in (#596).

**Architecture:** One rule in the core (`klncore/src/data/navdata/WaypointIdentity.ts`): the SDK's region-blind
comparison of airports, plus the user region (`XX`/`XY`). Every `ICAO.valueEquals` and `ICAO.getUid` in the three
projects' sources goes through it, and a test per project keeps it that way. The repository, the loader and the scan
list are the places where behavior changes; the remarks get their own key on the same rule.

**Tech Stack:** TypeScript, `@microsoft/msfs-sdk`, Vitest (unit, render and flight stages per project).

**Spec:** [docs/superpowers/specs/2026-12-13-564-user-airport-identity-design.md](../specs/2026-12-13-564-user-airport-identity-design.md)

## Global Constraints

- Branch `issue-564-user-airport-duplicate`, forked from `kln89`. Never push; never merge without the maintainer's OK.
- **Two commits only:** Tasks 1–5 make the one commit `fixes #564 …` (CLAUDE.md: one commit per issue, never spread
  one fix over several). Task 6 is the commit `fixes #596 …`. Each ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Database airports keep the SDK's region-blind comparison: one airport arrives with an empty region (ident search, EFB
  route) and with its own (`K1`, `K7`) from a load or a nearest search (sim, 2026-12-13; #430).
- `XX` (`USER_WAYPOINT`) and `XY` (`TEMPORARY_WAYPOINT`) in `IcaoBuilder.ts` are the unit's markers; the sim never
  returns them, and a load ignores the region asked with.
- `waypointKey` must not write or change `icao.__cachedUid` (the SDK reads it).
- ES2017 target for `src/` (no `flatMap`, `Object.fromEntries`, …); no regex lookbehind or named groups in `src/`.
- Comments keep the manual page references and name the guide in the core (`KLN 90B 3-15`, `KLN 89 3-…`); cite #564 /
  #596 where behavior changes. American English. No counts in prose for things that grow.
- After any core change run the tests of all three projects (`npm test` in the root).

## Review Focus

1. A database airport given in the load form (`K1`) and in the search form (empty region) must still be **one**
   waypoint in the scan list, the repository's lookup and the remarks (the #430 failure). Pinned in Tasks 1, 3, 6.
2. Adding, updating or removing the user airport must leave the database airport alone, including the
   `facility_changed_…`/`facility_removed_…` topics. Pinned in Task 2.
3. A user-region ICAO that the repository no longer has (a deleted user airport named by stored data) resolves to null
   instead of the database airport; the callers that load stored ICAOs must survive the null. Pinned in Task 2; the
   implementer checks `FlightplanStore`, `SavedWaypoint`, `LastActiveWaypoint` and `StoredIcao` callers for a null path
   and reports any that throws.
4. A user waypoint (`XX`) and a temporary waypoint (`XY`) of one ident and type are two waypoints. Pinned in Task 1.
5. Two remark slots of format 2 that normalize to one key (one saved with `K1`, one with the empty region) collapse
   deterministically: the lower slot wins. Pinned in Task 6.

---

### Task 1: The rule

**Files:**
- Create: `klncore/src/data/navdata/WaypointIdentity.ts`
- Create: `klncore/test/unit/data/navdata/WaypointIdentity.test.ts`

**Interfaces:**
- Consumes: `isUserWaypointIcao(icao: IcaoValue): boolean` from `klncore/src/data/navdata/IcaoBuilder.ts`.
- Produces:
  - `sameWaypoint(a: IcaoValue, b: IcaoValue): boolean`
  - `waypointKey(icao: IcaoValue): string`
  - `compareWaypointsOfOneIdent(a: IcaoValue, b: IcaoValue): number` — for two ICAOs of the same ident: 0 when
    `sameWaypoint`; for two airports, the database airport before the user airport; otherwise
    `ICAO.valueToStringV2(a).localeCompare(ICAO.valueToStringV2(b))` (the scan list's order today).

- [ ] **Step 1: Write the failing tests** (`describe('the identity of waypoints (#564)')`), literals only:
  - `sameWaypoint(A '' KAAA, A 'K1' KAAA)` → true; `(A '' KAAA, A 'XX' KAAA)` → false; `(A 'K1' KAAA, A 'XX' KAAA)` → false;
    `(A 'XX' KAAA, A 'XX' KAAA)` → true; `(A 'XX' KAAA, A 'XY' KAAA)` → false; `(V 'XX' ABC, V 'K1' ABC)` → false;
    `(V 'K1' ABC, V 'K1' ABC)` → true; `(V 'LS' ABC, V 'ED' ABC)` → false; `(A '' KAAA, V '' KAAA)` → false.
  - `waypointKey`: equal for `A '' KAAA` and `A 'K1' KAAA`; differs between `A '' KAAA` and `A 'XX' KAAA`, and between
    `A 'XX' KAAA` and `A 'XY' KAAA`; equals `ICAO.getUid(v)` for `V 'K1' ABC`.
  - `waypointKey` leaves `__cachedUid` as the SDK sets it: after `waypointKey(x)` on a fresh `A 'XX' KAAA`,
    `ICAO.getUid(x)` is `'A\n\n\nKAAA'` (the literal).
  - `compareWaypointsOfOneIdent`: `(A 'K1' KAAA, A '' KAAA)` → 0; `(A '' KAAA, A 'XX' KAAA)` < 0;
    `(A 'ZB' KAAA, A 'XX' KAAA)` < 0 (a region after `XX` still sorts first); `(A 'XX' KAAA, A '' KAAA)` > 0;
    `(V 'ED' ABC, V 'LS' ABC)` < 0.
- [ ] **Step 2: Run, expect FAIL** — `npx vitest run test/unit/data/navdata/WaypointIdentity.test.ts` in `klncore/`: module not found.
- [ ] **Step 3: Implement the three functions** in `WaypointIdentity.ts`. Only airports need more than the SDK (the SDK
  keeps the region of every other type): `sameWaypoint` is `ICAO.valueEquals` plus equal user regions, where an ICAO's
  user region is its region if `isUserWaypointIcao`, else `''`. `waypointKey` appends `'\n' + userRegion` to
  `ICAO.getUid` for a user airport only. The module comment states the rule and its reason (sim evidence of
  2026-12-13, #430, #564).
- [ ] **Step 4: Run, expect PASS.** Do not commit (Global Constraints).

### Task 2: The repository and the loader

**Files:**
- Modify: `klncore/src/data/navdata/KLNFacilityRepository.ts` (`get`, `addToRepo`, `removeFromRepo`: key and topics by `waypointKey`)
- Modify: `klncore/src/data/navdata/KLNFacilityLoader.ts` (`_tryGetFacility`)
- Modify: `klncore/testing/navdata/MemoryFacilityClient.ts` (`searchByIdentWithIcaoStructs`)
- Modify: `klncore/testing/navdata/builders.ts` (`AirportOptions.icaoRegion`, export `userAirport`)
- Test: `klncore/test/unit/data/navdata/KLNFacilityLoader.test.ts`, `klncore/test/unit/data/navdata/KLNFacilityRepository.test.ts`

**Interfaces:**
- Consumes: `waypointKey` (Task 1); `isUserWaypointIcao`.
- Produces:
  - `AirportOptions.icaoRegion?: string` — the region of the airport's `icaoStruct` (default `''`), to build the form a
    load returns (`K1`).
  - `userAirport(ident: string, lat: number, lon: number, opts?: AirportOptions): AirportFacility` exported from
    `builders.ts` (move the local helper of `KLNFacilityLoader.test.ts` there; that test then imports it).
  - `MemoryFacilityClient.searchByIdentWithIcaoStructs` returns each airport as `ICAO.value('A', '', airport, ident)`,
    as the sim's ident search does (2026-12-13); other types unchanged.

- [ ] **Step 1: Write the failing tests**
  - In `KLNFacilityLoader.test.ts`: turn the `it.fails` pin of #564 into `it(…)`, and rewrite its comment (the
    loader now tells the two airports apart).
  - Loader, `tryGetFacility(FacilityType.Airport, ICAO.value('A', 'XX', '', 'KAAA'))` with only the database KAAA in
    the navdata and nothing in the repository → `null` (#564: the sim would answer with the database airport).
  - Loader, `findNearestFacilitiesByIdent(FacilitySearchType.Airport, 'KAAA', 10, 8, 99)` with database KAAA at lat 47
    and user KAAA at lat 10 → two facilities, `[10, 47]` by latitude (nearest first).
  - Loader, the same database airport built with `icaoRegion: 'K1'`: `searchByIdentWithIcaoStructs(Airport, 'KAAA')`
    gives region `''`, and `getFacility` of that ICAO returns the facility with region `K1` (the double answers like the sim).
  - Repository (`KLNFacilityRepository.test.ts`): with user KAAA stored, `get(ICAO.value('A', '', '', 'KAAA'))` and
    `get(ICAO.value('A', 'K1', '', 'KAAA'))` are `undefined`; `get(ICAO.value('A', 'XX', '', 'KAAA'))` is the user airport.
  - Repository: a subscriber to `facility_removed_${waypointKey(dbIcao)}` and to `facility_changed_…` of the database
    key receives nothing when the user KAAA is updated or removed.
- [ ] **Step 2: Run, expect FAIL** — `npx vitest run test/unit/data/navdata/KLNFacilityLoader.test.ts test/unit/data/navdata/KLNFacilityRepository.test.ts` in `klncore/`.
- [ ] **Step 3: Implement.** Repository: every map key and topic suffix is `waypointKey`. Loader `_tryGetFacility`: a
  user-region ICAO (`isUserWaypointIcao`) is answered from the repository only, else `null`; comment cites #564 and
  the sim check. `MemoryFacilityClient` and the builders as in Interfaces.
- [ ] **Step 4: Run all of `klncore`, then `npm test -w kln90b` and `npm test -w kln89`**: all pass. A test that
  fails because the double's search now drops airport regions is read, not patched blindly: report what it assumed.
- [ ] **Step 5: Review Focus 3.** Read the loading of stored ICAOs (`FlightplanStore`, `SavedWaypoint`,
  `LastActiveWaypoint`, `StoredIcao` and their callers) for what a `null` from the loader does. Report each path; if
  one throws, pin it with an `it.fails('… (#564)')` test and tell the controller (do not fix it inside this task).

### Task 3: The scan list

**Files:**
- Modify: `klncore/src/data/navdata/Scanlist.ts` (`indexOfIcaoInCache`, `cleanupCache`, `listSortFunction`, the
  `ICAO.valueEquals` in `rebuildIndex`)
- Test: `klncore/test/unit/data/navdata/Scanlist.test.ts`

**Interfaces:**
- Consumes: `waypointKey`, `sameWaypoint`, `compareWaypointsOfOneIdent` (Task 1); `userAirport`, `icaoRegion` (Task 2).

- [ ] **Step 1: Write the failing tests** (`describe('a user airport and a database airport of one ident (#564)')`),
  on the airport scan list that includes user waypoints, set up as the existing tests of the file do. Navdata: KAAA
  (database, `icaoRegion: 'K1'`), KAAB; repository: user KAAA.
  - `getNext(<database KAAA, region K1>, 1)` → the user KAAA (`region === 'XX'`); then `getNext(user KAAA, 1)` → KAAB.
  - `getNext(KAAB, -1)` → user KAAA; `getNext(user KAAA, -1)` → the database KAAA (`region !== 'XX'`).
  - The same first step from the search form `ICAO.value('A', '', '', 'KAAA')` → the user KAAA (Review Focus 1).
  - Without the user airport, `getNext(<database KAAA, K1>, 1)` → KAAB and from the empty-region form too (#430 still holds).
- [ ] **Step 2: Run, expect FAIL** — the scan list merges the two KAAA.
- [ ] **Step 3: Implement** with the three functions of Task 1; `listSortFunction` delegates the same-ident case to
  `compareWaypointsOfOneIdent`, keeping its #430 comment.
- [ ] **Step 4: Run `Scanlist.test.ts` and `ScanlistStress.test.ts`, then all three projects**: PASS.

### Task 4: Every other comparison, and the guard

**Files:**
- Modify every file of `klncore/src`, `kln90b/src` and `kln89/src` that calls `ICAO.valueEquals` or `ICAO.getUid`
  (list them with `grep -rn "ICAO\.\(valueEquals\|getUid\)" klncore/src kln90b/src kln89/src`), except `WaypointIdentity.ts`.
- Create: `klncore/testing/sourceScan.ts`
- Create: `klncore/test/unit/WaypointIdentitySources.test.ts`, `kln90b/test/unit/WaypointIdentitySources.test.ts`,
  `kln89/test/unit/WaypointIdentitySources.test.ts`
- Test: `klncore/test/unit/data/flightplan/FlightplanEdit.test.ts` (or the file that tests `findUsageInFlightplans`)
- Modify: `klncore/CLAUDE.md` (one rule line)

**Interfaces:**
- Consumes: `sameWaypoint`, `waypointKey` (Task 1).
- Produces: `directIcaoComparisons(srcDir: string): string[]` in `klncore/testing/sourceScan.ts` — every
  `path:line` of a `.ts`/`.tsx` file under `srcDir` that contains `ICAO.valueEquals(` or `ICAO.getUid(`, skipping
  `WaypointIdentity.ts`. Imported by the units' tests through `@klncore/testing/sourceScan`.

- [ ] **Step 1: Write the failing tests**
  - Each project's `WaypointIdentitySources.test.ts`: `expect(directIcaoComparisons(<its src>)).toEqual([])`, with a
    comment that names the rule (#564) and says to use `sameWaypoint`/`waypointKey`.
  - `findUsageInFlightplans(<user KAAA icao>, [plan holding the database KAAA])` → `null`, and with the user KAAA in
    the plan → its `idx` (#564; KLN 90B 5-22, 5-26).
- [ ] **Step 2: Run, expect FAIL** — the guards list the current call sites; the usage test finds the database airport.
- [ ] **Step 3: Replace** each `ICAO.valueEquals(a, b)` with `sameWaypoint(a, b)` and each `ICAO.getUid(x)` with
  `waypointKey(x)`, imports from `@klncore/data/navdata/WaypointIdentity` in the units and relative in the core.
  Nothing else changes at a call site. `RemarksManager`'s `valueEquals` is replaced here too; its V2 keys are Task 6.
- [ ] **Step 4: Add to `klncore/CLAUDE.md`** (its conventions section) one rule: waypoints are compared with
  `sameWaypoint` and keyed with `waypointKey` (`klncore/src/data/navdata/WaypointIdentity.ts`), never with
  `ICAO.valueEquals`/`ICAO.getUid`, because a user airport and a database airport of one ident are two waypoints
  while one database airport arrives with and without its region (#564); a test in each project enforces it.
- [ ] **Step 5: Run `npm run typecheck` and `npm test` in the root**: PASS.

### Task 5: The maintainer's two behaviors, in both units; the #564 commit

**Files:**
- Test: `kln90b/test/render/pages/left/DuplicateWaypointPage.test.ts`, `kln90b/test/render/pages/right/Apt1Page.test.ts`
- Test: `kln89/test/render/pages/DuplicateWaypointPage.test.ts`, `kln89/test/render/pages/AptPage.test.ts`

**Interfaces:**
- Consumes: `userAirport` (Task 2). A booted unit's repository is `unit.props.facilityRepository` (KLN 90B) /
  `props.facilityRepository` (KLN 89, see `kln89/test/harness/userWaypoints.ts`); add the user airport there after boot.

Each test boots with a database airport KAAA (and a second airport so the APT pages have neighbors) and adds a user
airport KAAA at another position. Follow the neighboring tests of each file for booting, page selection, ident entry,
scanning and reading the screen.

- [ ] **Step 1: Write the tests** (they pass now; Step 2 proves they bite):
  - KLN 90B, duplicate page: entering `KAAA` in a waypoint entry that opens the duplicate page (as the file's existing
    tests do) shows the page with ident `KAAA`, count `2`, and two `APT` rows (KLN 90B 3-15).
  - KLN 90B, APT 1: entering `KAAA` shows the database airport (its name) and posts `DUP IDENT` (C-1); one scan step
    right shows the user airport, one step left returns to the database airport (3-21).
  - KLN 89, duplicate page: the same entry lists both, the nearest first, the user airport's area blank (the file's
    existing rule).
  - KLN 89, APT page: entering `KAAA` shows the nearer of the two and "Dup Ident"; scanning reaches the other one and back.
- [ ] **Step 2: Run each file**: PASS. Then make `waypointKey` return `ICAO.getUid(icao)` and `sameWaypoint` return
  `ICAO.valueEquals(a, b)` for a moment: each of the four tests must fail. Restore, and check with `git diff` that
  `WaypointIdentity.ts` is as Task 1 left it.
- [ ] **Step 3: Docs.** `grep -rn "getUid\|valueEquals\|region" klncore/docs kln90b/docs kln89/docs` for text that
  describes comparing waypoints; correct what the change made wrong. The test of `RemarksManager.test.ts` whose
  helper comment says airports have no region "as the sim … give it" is left for Task 6.
- [ ] **Step 4: Full check** — root `npm run typecheck`, `npm test`, `npm run build`: all pass.
- [ ] **Step 5: Commit** everything of Tasks 1–5:

```bash
git add -A klncore kln90b kln89
git commit -m "fixes #564 A user airport and a database airport of one ident are two waypoints: the duplicate page offers both and the APT page scans from one to the other

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: Remarks keyed by the rule (#596)

**Files:**
- Modify: `klncore/src/settings/RemarksManager.ts`
- Test: `klncore/test/unit/settings/RemarksManager.test.ts`

**Interfaces:**
- Consumes: `isUserWaypointIcao`; `userAirport`, `icaoRegion` (Task 2).
- Produces (module-private is fine): `remarkKey(icao: IcaoValue): string` — `ICAO.valueToStringV2` of the ICAO, with
  the region left empty for an airport that is not a user waypoint.

- [ ] **Step 1: Write the failing tests** (`describe('remarks of one airport in both region forms (#596)')`):
  - The #596 reproduction: slot `rmk0` of format 0 holds `KAAALINE1      LINE2      LINE3      `, the loader knows
    the database KAAA; after `migrate`, `getRemarks(ICAO.value('A', 'K1', '', 'KAAA'))` →
    `['LINE1      ', 'LINE2      ', 'LINE3      ']`, and `slot(0)` is `'A          KAAA    LINE1      LINE2      LINE3      '`.
  - `saveRemarks(A 'K1' KAAA, …)` then `getRemarks(A '' KAAA)` → the lines, `hasRemarks(A '' KAAA)` → true; and the
    reverse direction; `deleteRemarks(A '' KAAA)` removes the one saved with `K1`.
  - A format-2 slot written with `K1` (`'AK1        KAAA    LINE1…'`, built with `ICAO.valueToStringV2`) is found by
    `getRemarks(A '' KAAA)` after a new `RemarksManager` reads the slots.
  - Review Focus 5: slots `rmk0` with `K1` and `rmk1` with `''` for KAAA, different lines: a new manager returns
    `rmk0`'s lines and counts one remark.
  - A user airport KAAA's remark and the database KAAA's remark stay apart (`AXX…` vs `A  …` keys), both readable.
  - Update the comment of the file's `apt` helper: the ident search and the builders give airports no region, a load
    gives the airport's own (sim, 2026-12-13).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** `remarkKey` and use it in `saveRemarks`, `deleteRemarks`, `getRemarks`, `hasRemarks`,
  `migrate`, and in `loadRemarks` for format-2 slots (normalize each key; a key already taken by a lower slot is
  skipped). The format number stays 2; the comment says format 2 stores a database airport without its region (#596).
- [ ] **Step 4: Run `klncore`, then all three projects; `npm run typecheck`; `npm run build`**: PASS.
- [ ] **Step 5: Commit**

```bash
git add -A klncore
git commit -m "fixes #596 Remarks are keyed by the airport without its database region, so a converted remark is found by the airport as the sim loads it

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
