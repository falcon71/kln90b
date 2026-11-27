# ACT page, D-> copies, OBS to LEG off the plan, deleted Direct To target: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record #491 as the trainer's behavior, and fix #493, #497 and #544, one commit per issue.

**Architecture:** Four independent, small changes: a test and a record (#491), the Direct To default carrying its FPL 0
index (#493), one condition in `ModeController.switchToEnrLegMode` (#497), and a fallback by ICAO in the Direct To
branch of `ActiveWaypoint.assertToMatchesFplIdx` (#544).

**Tech Stack:** TypeScript, MSFS Avionics Framework, Vitest (unit / render stages), the headless harness in `test/harness/`.

**Spec:** `docs/superpowers/specs/2026-11-27-act-dto-obs-leg-design.md`. The trainer evidence (two reports of 2026-11-27)
is at `C:\Users\denni\AppData\Local\Temp\claude\0af36a46e348ab86\3a46bf43-98fe-44a8-9ee7-48e338f012d0\scratchpad\kln-trainer-report-491-493-497.md`.

## Global Constraints

- Branch `fix-491-493-497`. One commit per issue: `references #491 …`, `fixes #493 …`, `fixes #497 …`, `fixes #544 …`,
  each with its tests and docs, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
- Every behavior comment cites its source: "checked in the KLN 89 trainer, 2026-11-27" plus the issue number; never
  copy manual text.
- `target: es2017`; no new circular imports (the build lists them).
- After each task: `npx tsc --noEmit` clean and `npm test` green.

## Review Focus

1. #493 with the cursor on FPL 0 *and* the ACT page shown: the FPL 0 cursor rule stays first (rule 1 of
   `getDirectToSuggestion`). Covered by the existing FPL 0 tests; do not reorder the rules.
2. #493 when the pilot overwrites the default ident: `performDirectTo` already checks the facility against the leg at the
   index; a typed ident still takes the first copy. Test in Task 2.
3. #493 ACT page for a Direct To outside the plan (its index is -1): the default is the bare facility. Test in Task 2.
4. #544 in OBS mode: the active waypoint is the same fix either way, so the OBS course and deviation must not change.
   Test in Task 4.
5. #497 with FPL 0 of exactly one waypoint: `activateFpl0` flags, so no active waypoint, as for an empty plan. Test in Task 3.

---

### Task 1: #491 record the trainer check and hold the ACT page behavior

**Files:**
- Modify: `docs/kln89-trainer-record.md` (a new block **2026-11-27** at the end)
- Modify: `kln90b/pages/right/ActPage.tsx` (comment only, at `getExpectedActiveWaypoint`)
- Test: `test/render/pages/right/ActPage.test.ts`

- [ ] **Step 1: Write the tests.** In `describe('ACT page')`, FPL 0 KAAA, KBBB, KCCC (the plan of the test "follows the
  active waypoint…"), aircraft just before KBBB on the KAAA - KBBB leg, ACT shown on the right with KBBB active:
  - `it('keeps the passed waypoint with its number and without the arrow after a sequence (#491, KLN 89 trainer 2026-11-27)')`:
    move the aircraft past KBBB (`moveAircraft`) until the active FPL index is 2; assert the ACT row 0 still shows
    ` 2 KBBB` and has no active arrow (read the arrow cell the way the existing tests do), and `getActiveFplIdx()` is 2.
  - `it('keeps the waypoint scanned to over a sequence (#491)')`: scan the ACT page to waypoint 1 (KAAA) first, then the
    same sequence; row 0 still shows ` 1 KAAA`.
  - `it('shows the new active waypoint when the ACT page is selected again (#491)')`: after the sequence, select another
    page group and come back to `ACT  `; row 0 shows ` 3 KCCC` with the arrow.
- [ ] **Step 2: Run** `npx vitest run test/render/pages/right/ActPage.test.ts` → all pass (characterization; the code
  already behaves so).
- [ ] **Step 3: Comment.** Above `getExpectedActiveWaypoint`: the page keeps the waypoint it shows over a sequence, with
  its number, and only loses the arrow; a scanned page stays too; the page shown anew shows the new active waypoint
  (checked in the KLN 89 trainer, 2026-11-27, #491).
- [ ] **Step 4: Trainer record.** Add the block **2026-11-27** (format of the block 2026-11-25: one header line with the
  setup, then one bullet per finding, paraphrased, with run counts and the issue): ACT over a sequence (#491); D-> to a
  waypoint twice in FPL 0, plain and from ACT (#493, the MAP case not tested); OBS to LEG on the FROM side off the plan,
  three runs, empty FPL 0 three runs, the TO side (#497); deleting the Direct To target, single copy 4 runs, other copy
  remains 4 runs, past the copy 1 run (#544); SET 1 re-init moved the trainer's aircraft and acted like a relaunch (not
  used); the 89 ends every D-> on NAV 1 (not used for the 90B); left behind: FPL 0 MSN BAE FAH GRB, new FPL 3 and FPL 4.
- [ ] **Step 5: Commit** `references #491 the ACT page keeps the waypoint it shows over a sequence, as the KLN 89 trainer does`.

### Task 2: #493 the Direct To default keeps the FPL 0 copy

**Files:**
- Modify: `kln90b/pages/left/DirectToPage.tsx` (`getDirectToSuggestion`)
- Modify: `kln90b/pages/right/ActPage.tsx` (new public getter)
- Modify: `kln90b/controls/selects/SuperNav5DirectToSelector.tsx` and `kln90b/pages/left/SuperNav5Page.tsx` (`getDirectToTarget` type)
- Test: `test/render/pages/left/DirectToPage.test.ts`, `test/render/pages/left/SuperNav5Page.test.ts`

**Interfaces:**
- Produces: `ActPagePage.getShownFplIdx(): number | null` (the FPL 0 index the page shows; null for no waypoint or a
  Direct To outside the plan). `SuperNav5DirectToSelector.getDirectToTarget()` and `SuperNav5Page.getDirectToTarget()`
  return `FlightPlanWaypint | null` (`{wpt, index}` from `controls/FlightplanList.tsx`).

- [ ] **Step 1: Write the failing tests.** New `describe('DIRECT TO page with a waypoint twice in FPL 0 (#493)')`, FPL 0
  KAAA, ABC, KBBB, KCCC, ABC (the issue's plan; `savedFlightplan`), the second ABC active via the FPL 0 cursor D-> (as
  `secondAbcInObs` in `ModeControllerObs.test.ts` does):
  - `it('recentering on the active second copy keeps it active (#493)')`: NAV 1 on the right, D->, ENT →
    `getActiveFplIdx()` is 4.
  - `it('a D-> from the ACT page scanned to the first copy activates the first copy (#493)')`: ACT on the right scanned to
    position 2, D->, ENT → index 1; and the mirror (first copy active, ACT scanned to position 5) → index 4.
  - `it('a typed ident still takes the first copy (#493)')`: D->, type `ABC` over the default, ENT → index 1.
  - `it('the ACT page of a Direct To outside the plan gives the bare waypoint (#493)')`: D-> to an off-plan fix, ACT
    shown, D->, ENT → still `getActiveFplIdx()` -1 and no error.
  - In `describe('DIRECT TO page at the missed approach point (3-27)')`: `it('the MAP default keeps the copy after the MAP (#493)')`
    with the missed approach fix also earlier in FPL 0 (as an en-route waypoint before the approach) → the active index is
    the MAP index + 1.
  - In `SuperNav5Page.test.ts`: `it('a D-> from the Super NAV 5 window on the second copy activates it (#493)')`.
- [ ] **Step 2: Run** them → the copy tests fail with index 1 where 4 is expected (the typed-ident and off-plan tests pass).
- [ ] **Step 3: Implement.** In `getDirectToSuggestion`, rule 2 returns the selector's `FlightPlanWaypint`; rule 3 returns
  `{wpt, index}` when the right page is an `ActPagePage` whose `getShownFplIdx()` is not null, the bare facility for every
  other waypoint page; rule 4 returns `{wpt: active.wpt, index: getActiveFplIdx()}` when the index is ≥ 0, and at the MAP
  `{wpt, index: activeIdx + 1}`. The existing check in `performDirectTo` stays as it is. Comment each with
  "checked in the KLN 89 trainer, 2026-11-27, #493" (the MAP: "by the same rule, not trainer-checked").
- [ ] **Step 4: Run** the files, then `npx tsc --noEmit && npm test` → green.
- [ ] **Step 5: Commit** `fixes #493 D-> keeps the FPL 0 copy of the default from the active waypoint, ACT, Super NAV 5 and the MAP`.

### Task 3: #497 OBS to LEG on the FROM side re-orients on FPL 0 for any active waypoint

**Files:**
- Modify: `kln90b/services/ModeController.ts` (`switchToEnrLegMode`, the FROM branch)
- Test: `test/render/services/ModeControllerObs.test.ts`

- [ ] **Step 1: Write the failing tests** next to the #155 tests. FPL 0 KAAA, ABC, KBBB; an off-plan fix XYZ about 3 NM
  beside the ABC - KBBB leg; D-> XYZ, OBS, aircraft moved past XYZ until FROM:
  - `it('re-activates the FPL 0 leg nearest the aircraft after a Direct To outside the plan (#497, KLN 89 trainer 2026-11-27)')`:
    `legMode` → active ident KBBB, `isDctNavigation()` false, from ABC, `toFrom` TO, `xtkToActive` equals the cross track
    to ABC - KBBB within 0.1 NM.
  - `it('leaves no active waypoint with an empty FPL 0 (#497)')` and `it('… with FPL 0 of one waypoint (#497)')` →
    `getActiveWpt()` null.
  - `it('keeps the waypoint outside the plan on the TO side (#497)')` (before XYZ) → XYZ active, as today.
- [ ] **Step 2: Run** → the first test fails (XYZ stays active).
- [ ] **Step 3: Implement.** Drop `&& getActiveFplIdx() !== -1` from the FROM condition; update the comment
  (#155, #497, trainer 2026-11-27).
- [ ] **Step 4: Run** the file, then `npx tsc --noEmit && npm test` → green.
- [ ] **Step 5: Commit** `fixes #497 OBS to LEG on the FROM side re-orients on FPL 0 also after a Direct To outside the plan`.

### Task 4: #544 a deleted Direct To target moves to a remaining copy

**Files:**
- Modify: `kln90b/data/flightplan/ActiveWaypoint.ts` (`assertToMatchesFplIdx`, the `isDirectTo` branch)
- Test: `test/unit/services/FlightplanUtils.test.ts` (the describe "and the direct-to is to a waypoint of the plan"),
  `test/render/data/flightplan/ActiveWaypoint.test.ts`

- [ ] **Step 1: Write the failing tests.** Unit, plan A, B, C, D, B (user waypoints, `build`), position 3 NM north of A:
  - `it('moves to the earlier copy when the later target copy is deleted (#544, KLN 89 trainer 2026-11-27)')`:
    `directToFlightplanIndex(A, 4)`, `deleteLeg(4)` → `getActiveFplIdx()` 1, `isDctNavigation()` true, ident ABC,
    `getFutureLegs()` ABC, DEF, GHI.
  - `it('moves to the later copy when the earlier target copy is deleted (#544)')`: target 1, `deleteLeg(1)` → index 3.
  - `it('keeps the same from point and path (#544)')`: `getFromWpt()` and the DTK the same objects/values as before.
  - The existing #67 test stays and must stay green (single copy → index -1).
  - Render (`ActiveWaypoint.test.ts`, next to `deletedDirectToTarget`): the same over the pages, FPL 0 shows the arrow on
    the remaining copy and NAV 1 still the Direct To symbol; in OBS mode the OBS course and `xtkToActive` are unchanged.
- [ ] **Step 2: Run** → the copy tests fail with index -1.
- [ ] **Step 3: Implement.** In the `isDirectTo` branch, when `legs.indexOf(this.to)` is -1, take the first index whose
  `wpt.icaoStruct` equals `this.to.wpt.icaoStruct` (`ICAO.valueEquals`); if found, set `this.fplIdx` and `this.to` to that
  leg (do not call `setActiveIdx` or `directTo`: `from` and the path stay). Update the comment (#67, #544, trainer
  2026-11-27; the first copy when several remain is the design's call).
- [ ] **Step 4: Run** the files, then `npx tsc --noEmit && npm test` → green.
- [ ] **Step 5: Commit** `fixes #544 a deleted Direct To target moves to a remaining copy of the waypoint in FPL 0`.
