# OBS mode and the activation of FPL 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make OBS mode and the activation of FPL 0 behave as the KLN 89 trainer did on 2026-11-25 (#496, #537, #495, #503).

**Architecture:** Three small mode-aware guards around `ActiveWaypoint`, which itself stays mode-blind: `DirectToPage` skips
the cancel in OBS mode, `NavCalculator` lays the OBS course when it activates FPL 0 in OBS mode (through one course
choice extracted in `ModeController`), and the callers that replace FPL 0 ask `ModeController` to drop a Leg-mode Direct
To. One display fix in `ModeController.switchToEnrLegMode`.

**Tech Stack:** TypeScript, `@microsoft/msfs-sdk`, Vitest (render stage, happy-dom, headless harness in `test/harness`).

**Spec:** `docs/superpowers/specs/2026-11-26-obs-activation-design.md`

## Global Constraints

- One commit per issue, in the order #496, #537, #495, #503. Each is `fixes #NN <description>`, ending with the line
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and holds its code, its test and any doc change.
- Cite the evidence in code comments the project way: manual pages (5-36, 5-37, 3-7, 4-4, C-1) and "checked in the KLN
  89 trainer, 2026-11-25, #NN". Never copy manual text.
- `target: es2017`; no newer runtime features. American English. No counts of growing collections in prose.
- Do not change OBS-mode behavior for edits, deletes or emptying of FPL 0 (they already match the trainer).
- Every task ends with `npx tsc --noEmit` clean and `npm test` green. A test that only stays green is not enough: each
  new test must fail on the unfixed code first.
- Work on branch `obs-activation` (already created, design committed). Never push.

## Review Focus

1. **A Direct To outside FPL 0 in OBS mode, then D->, CLR, ENT** (the trainer's MSN case): the active waypoint, course and
   deviation stay. Test in Task 1.
2. **An indicator the unit reads (ObsSource set, ObsTarget 0) when FPL 0 gets a leg in OBS mode:** the indicator's
   course is laid through the new active waypoint, not the leg's course. Test in Task 2.
3. **OBS mode with an empty FPL 0 that gets only one waypoint:** nothing is activated and the old course stays (no leg,
   `activateFpl0` flags). Test in Task 2.
4. **`USE?` during a Direct To in OBS mode:** nothing changes (active waypoint, course, deviation). Test in Task 4.
5. **An EFB route of `null` during a Leg-mode Direct To:** FPL 0 is emptied and the Direct To stays. Test in Task 4.

---

### Task 1: #496 — D->, CLR, ENT in OBS mode changes nothing

**Files:**
- Modify: `kln90b/pages/left/DirectToPage.tsx:103-104` (`performDirectTo`)
- Test: `test/render/pages/left/DirectToObs.test.ts` (new `describe` at the end)

**Interfaces:**
- Consumes: `ModeController.isObsModeActive(): boolean`, `ActiveWaypoint.cancelDirectTo(): void` (both exist).
- Produces: nothing new.

- [ ] **Step 1: Write the failing tests**

New `describe('D->, CLR, ENT in OBS mode (checked in the KLN 89 trainer, 2026-11-25, #496)')`. Setup, the issue's
reproduction: `bootOnStandardRoute({position, panelXml: panelXml(NO_OBS)})` with `position` 3 NM right of KAAA–ABC, 20 NM
before ABC (`pointFrom(pointBefore(kaaa, abc, 20), finalCourseDeg(kaaa, abc) + 90, 3)`); `unit.panel.directTo('ABC')`;
`unit.panel.obsMode()`; `unit.props.modeController.setObsOnUnit(72)`; advance 2000 ms; record `xtkBefore =
nav.xtkToActive!`; then `dct()`, `clr()`, `ent()`, advance 2000 ms.

- `it('keeps the active waypoint, the OBS course and the deviation from the OBS line (#496)')`:
  `nav.navmode === NavMode.ENR_OBS`, `activeIdent(unit) === 'ABC'`, `nav.activeWaypoint.isDctNavigation() === true`,
  `Math.abs(mc.getObsMag() - 72) < 0.01`, `nav.xtkToActive!` `toBeCloseTo(xtkBefore, 1)`, and
  `Math.abs(xtkBefore) > 5` (precondition: the plan leg would give about 3).
- `it('shows the OBS course on the status line and nothing before the arrow on NAV 1 (#496, #495)')`:
  `Screen.read().status().mode` matches `/^enr:072/`; select NAV 1 on the left and expect `rows('L')[0].slice(0, 5)` to
  be `'     '`.
- `it('keeps a Direct To outside FPL 0 and its course (checked in the KLN 89 trainer, 2026-11-25, #496)')` (Review
  Focus 1): add a VOR `EEE` off the route to the facilities, Direct To EEE in OBS mode, set the course to 240, cancel as
  above; expect `activeIdent === 'EEE'`, `getActiveFplIdx() === -1`, the course 240, the XTK unchanged.
- Sibling guard, `it('re-orients on the nearest FPL 0 leg in Leg mode, as before (3-29)')`: the same setup without
  `obsMode()`; after the cancel `isDctNavigation() === false`, `activeIdent === 'ABC'`,
  `getFromWpt()!.icaoStruct.ident === 'KAAA'`. It passes before and after the fix.

- [ ] **Step 2: Run them and see the OBS ones fail**

Run: `npx vitest run --project render test/render/pages/left/DirectToObs.test.ts`
Expected: the three OBS tests FAIL (XTK about 3, NAV 1 shows `KAAA`, `isDctNavigation` false); the Leg-mode sibling passes.

- [ ] **Step 3: Skip the cancel in OBS mode**

In `performDirectTo`, `waypoint === null` calls `cancelDirectTo()` only when `!this.props.modeController.isObsModeActive()`.
The page is still popped and the left page comes back with the cursor off, as now. The comment cites 3-29 and the
trainer check.

- [ ] **Step 4: Run the file, then the whole suite**

Run: `npx vitest run --project render test/render/pages/left/DirectToObs.test.ts`, then `npx tsc --noEmit` and `npm test`
Expected: all PASS.

- [ ] **Step 5: Commit**

`git add` the two files; message `fixes #496 D->, CLR, ENT in OBS mode keeps the active waypoint and the OBS course`.

---

### Task 2: #537 — a leg activated in OBS mode gets its course

**Files:**
- Modify: `kln90b/services/ModeController.ts:362-391` (`forceSwitchToEnrObsMode`, extract the course choice)
- Modify: `kln90b/data/navdata/NavCalculator.ts:378-380` (`updateActiveLeg`)
- Test: `test/render/services/ModeControllerObs.test.ts` (new `describe` after the characterization at the end)

**Interfaces:**
- Produces: `ModeController.layObsCourseOnActiveLeg(): void` (public). The indicator's course where
  `isObsReadFromIndicator()` and `sensors.in.obsMag !== null` (`setObs(obsIndicator, true)`, no output written, as now);
  otherwise, with an active waypoint, the path's course at it with the existing fallbacks, through
  `setObsTrueOnUnit(obsTrue, true)`; with neither, nothing. `forceSwitchToEnrObsMode` calls it after setting the mode, so
  its behavior is unchanged.
- Consumes: `ActiveWaypoint.activateFpl0(): KLNFlightplanLeg | null`.

- [ ] **Step 1: Write the failing tests**

World as in `Nav1Page.test.ts`: `KDDD = airport('KDDD', 47.0, 9.0)`, KAAA 200 NM west on the 270 great circle, the
aircraft 2 NM north of the leg 65 NM west of KDDD (`pointFrom(west(65), 0, 2)`), `panelXml({...LEG_OBS_SWITCH,
...NO_OBS})`. New `describe('the external GPS CRS switch without an active waypoint when FPL 0 gets a leg (checked in the
KLN 89 trainer, 2026-11-25, #537)')`. Shared expectation after the leg appears and 2000 ms pass: `nav.navmode ===
NavMode.ENR_OBS`, `activeIdent === 'KDDD'`, `Math.abs(mc.getObsMag() - 90) < 0.2`, `Math.abs(nav.xtkToActive!)`
`toBeCloseTo(2, 1)`, status line `/^enr:090/`, NAV 1 `rows('L')[0].slice(0, 5) === '     '`.

- `it('sets the leg's course at the waypoint when FPL 0 gets two waypoints (#537)')`: boot without a plan, set `GPS OBS
  ACTIVE` true, advance 2000 ms, precondition `getActiveWpt() === null` and ENR_OBS, `mc.setObsOnUnit(0)`, then
  `unit.panel.appendToFpl0(['KAAA', 'KDDD'])`, advance 2000 ms, the shared expectation.
- `it('sets the leg's course at a power-on with the switch in OBS and FPL 0 stored (3-7, #537)')`: boot with
  `simVars: [{name: 'GPS OBS ACTIVE', unit: 'bool', value: true}]` and `savedFlightplan(0, [KAAA, KDDD])`, approving the
  OBS warning page of 3-7 if the boot stops on it (`approveSelfTest({allowObsWarning: true})`, see `power.test.ts`); the
  shared expectation.
- `it('lays the course of an indicator the unit reads through the new active waypoint (5-37, #435, #537)')` (Review
  Focus 2): as the first case but `panelXml({...LEG_OBS_SWITCH, 'Input.ObsSource': 1, 'Output.ObsTarget': 0})` and `Nav
  OBS:1` at 70; expect `getObsMag() === 70`, `activeIdent === 'KDDD'`, and `nav.xtkToActive!` equal to
  `crossTrackNm` of the aircraft from the 070-magnetic line through KDDD (variation 0) within 0.1, which is far from 2.
- `it('activates nothing and keeps the course while FPL 0 has one waypoint (#537)')` (Review Focus 3): as the first
  case, course 070, append only `['KDDD']`; expect `getActiveWpt() === null`, `getObsMag() === 70`.
- The existing characterization `'shows 000 after LEG and OBS again…'` must stay green untouched.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --project render test/render/services/ModeControllerObs.test.ts`
Expected: the first three FAIL (course 000 or 070 kept, XTK about 2 from the plan leg, NAV 1 shows `KAAA`); the
one-waypoint test passes.

- [ ] **Step 3: Extract `layObsCourseOnActiveLeg` and call it from `updateActiveLeg`**

In `updateActiveLeg`, when `toLeg` was null and `activateFpl0()` returned a leg while `modeController.isObsModeActive()`,
call `modeController.layObsCourseOnActiveLeg()` and read `toLeg = activeWaypoint.getActiveLeg()` again before the from
leg is read. The comment cites the trainer check and 5-34, and notes that it also covers a power-on that dropped a Direct
To in OBS mode (#422).

- [ ] **Step 4: Run the file, then the whole suite**

Run: the file as in Step 2, then `npx tsc --noEmit` and `npm test`. Expected: all PASS.

- [ ] **Step 5: Commit**

Message `fixes #537 a leg activated in OBS mode gets the course of the leg at its waypoint, or the indicator's`.

---

### Task 3: #495 — no Direct To symbol after OBS back to LEG, and NAV 1 in OBS mode pinned

**Files:**
- Modify: `kln90b/services/ModeController.ts:135` (`switchToEnrLegMode`: ident `""` instead of `"d"`)
- Test: `test/render/pages/left/Nav1Page.test.ts` (new `describe`)

**Interfaces:** none new.

- [ ] **Step 1: Write the tests**

New `describe('NAV 1 in OBS mode and after OBS back to LEG (figures 5-113, 5-115, 5-119; checked in the KLN 89 trainer,
2026-11-25, #495)')`, on `onLeg(30, 120, 0, panelXml(NO_OBS))` (NAV 1 on the left):
- `it('shows only the arrow and KDDD in OBS mode on a plan leg (#495)')`: `obsMode()`, 2000 ms;
  `rawLeftRow(0)` is `'     ›KDDD '`.
- `it('shows only the arrow and KDDD after a Direct To in OBS mode (#495)')`: `obsMode()`, `directTo('KDDD')`, back to
  NAV 1; the same row.
- `it('shows only the arrow and KDDD after OBS back to LEG on the TO side (5-36, #495)')`: `obsMode()`, then `legMode`
  (MOD 1, ENT, as in `ModeControllerObs.test.ts`), back to NAV 1, 2000 ms; precondition `navmode === ENR_LEG`,
  `isDctNavigation() === true` (5-36 item 3: Direct To characteristics apply); the same row.

- [ ] **Step 2: Run them**

Run: `npx vitest run --project render test/render/pages/left/Nav1Page.test.ts`
Expected: the first two PASS (they pin what Tasks 1 and 2 keep right); the third FAILS with `'    d›KDDD '`.

- [ ] **Step 3: Build the from waypoint with an empty ident**

`ModeController.ts:135`: `ICAO.value("U", "XX", "", "")`. The comment cites the trainer check (`→ GRB`, 3 times) and that
5-36 keeps the Direct To behavior but not the symbol. The Direct To symbol of a real Direct To (`DirectToPage.tsx:106`)
stays.

- [ ] **Step 4: Run the file, then the whole suite**

Run: the file, then `npx tsc --noEmit` and `npm test`. Expected: all PASS. If a NAV 3 or Super NAV 1 test pinned `d›`
after OBS to LEG, it now fails: update it to the blank and cite #495.

- [ ] **Step 5: Commit**

Message `fixes #495 NAV 1 shows no Direct To symbol after OBS back to LEG, and only the arrow in OBS mode`.

---

### Task 4: #503 — USE?, USE? INVRT? and an EFB route drop a Leg-mode Direct To

**Files:**
- Modify: `kln90b/services/ModeController.ts` (new method)
- Modify: `kln90b/pages/left/FplPage.tsx:107-123` (`useInvertedFpl`, `useFpl`)
- Modify: `kln90b/services/KlnEfbLoader.ts` (constructor parameter, call after `loadLegs`)
- Modify: `kln90b/KLN90BCore.ts:469` (pass `modeController`)
- Test: `test/render/pages/left/FplPage.test.ts`, `test/render/services/KlnEfbLoader.test.ts`

**Interfaces:**
- Produces: `ModeController.onFpl0Replaced(): void`. In Leg mode (`!isObsModeActive()`) with
  `navState.activeWaypoint.isDctNavigation()`, it calls `navState.activeWaypoint.cancelDirectTo()`; otherwise nothing.
  Comment: checked in the KLN 89 trainer, 2026-11-25 (three runs); 4-3..4-4 say nothing; an EFB route counts as `USE?`
  (the maintainer, 2026-11-26).
- `KlnEfbLoader` takes `modeController: ModeController` as a new last constructor parameter and calls
  `onFpl0Replaced()` after `this.fpl0.loadLegs(fit.legs)`, not in the `route === null` branch.

- [ ] **Step 1: Write the failing tests**

`FplPage.test.ts`, new `describe('USE? during a Direct To (checked in the KLN 89 trainer, 2026-11-25, #503)')`. Standard
route (`standardRoute()`) stored as FPL 0 and FPL 1 (merge two `savedFlightplan` storages), aircraft 5 NM before KBBB on
ABC–KBBB (`pointBefore(abc, kbbb, 5)`), `settle`, `directTo('KAAA')` (precondition `isDctNavigation()`), then FPL 1,
`cursor('L')`, `ent()` (USE?), 1000 ms:
- `it('drops the Direct To and activates the nearest leg of the new FPL 0 (#503)')`: `isDctNavigation() === false`,
  `activeIdent === 'KBBB'`, `getActiveFplIdx() === 2`, `getFromWpt()!.icaoStruct.ident === 'ABC'`.
- `it('does the same with USE? INVRT? (#503)')`: `outer('L', 1)` before ENT; expect `activeIdent === 'ABC'`,
  `getActiveFplIdx() === 1`, `isDctNavigation() === false`.
- `it('drops a Direct To whose target is not in the new plan (#503)')`: FPL 1 is `[abc, kbbb]` only; expect
  `activeIdent === 'KBBB'`, `isDctNavigation() === false`.
- `it('keeps the active waypoint, the course and the deviation in OBS mode (#503)')` (Review Focus 4): `panelXml(NO_OBS)`,
  `obsMode()` after the Direct To, `setObsOnUnit(200)`, record XTK; after USE? `activeIdent === 'KAAA'`,
  `isDctNavigation() === true`, course 200, XTK `toBeCloseTo` the recorded one, 1.

`KlnEfbLoader.test.ts`, new `describe('an EFB route during a Direct To (as USE?, the maintainer, 2026-11-26, #503)')`:
boot with `efb: true`, the standard route as FPL 0, aircraft 5 NM before KBBB on ABC–KBBB, `settle`, `directTo('KAAA')`:
- `it('drops the Direct To and activates the nearest leg of the synced route (#503)')`:
  `unit.efb!.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: [abc]}))` (or the harness's way to give a named
  enroute waypoint), 2000 ms; expect `fplIdents` `['KAAA', 'ABC', 'KBBB']`, `isDctNavigation() === false`,
  `activeIdent === 'KBBB'`.
- `it('keeps the Direct To when the synced route is cleared (#503)')` (Review Focus 5): `unit.efb!.sync(null)`, 2000 ms;
  expect `fplIdents` `[]`, `isDctNavigation() === true`, `activeIdent === 'KAAA'`. It passes before and after the fix.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run --project render test/render/pages/left/FplPage.test.ts test/render/services/KlnEfbLoader.test.ts`
Expected: the three Leg-mode USE? tests and the EFB drop test FAIL (`isDctNavigation()` true, `getActiveFplIdx() === -1`);
the OBS and the cleared-route tests pass.

- [ ] **Step 3: Implement `onFpl0Replaced` and call it**

`FplPage.useFpl` and `useInvertedFpl` call `this.props.modeController.onFpl0Replaced()` right after the load, before the
page change. Wire `KlnEfbLoader` as in Interfaces.

- [ ] **Step 4: Run the files, then the whole suite**

Run: the files as in Step 2, then `npx tsc --noEmit`, `npm test`, and `npm run build` (the loader's constructor changed).
Expected: all PASS, the build succeeds with only the known warnings.

- [ ] **Step 5: Commit**

Message `fixes #503 USE?, USE? INVRT? and an EFB route drop a Direct To in Leg mode and activate the nearest leg`.

---

## After the last task

- Tell the maintainer that the wiki's EFB sync FAQ and the flight plans page may need the `USE?` rule (the public contract
  of the EFB route sync changed what happens to a Direct To). The wiki is not in this repository.
