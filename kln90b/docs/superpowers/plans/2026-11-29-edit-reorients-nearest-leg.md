# An FPL 0 Edit Activates the Nearest Leg (#551) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Leg mode with a plan leg active, every structural edit of FPL 0 activates the leg nearest the aircraft; the active leg keeps its turn state when it is that leg.

**Architecture:** `Flightplan` counts structural edits (`editCount`). `ActiveWaypoint.assertToMatchesFplIdx` compares the count with the last one it saw; on a new edit with a plan leg active, the active leg stays (today's #440/#408 handling) only if no other leg is strictly nearer, otherwise `activateFpl0()`. `activateInsertedLeg` goes: the nearest rule covers it.

**Tech Stack:** TypeScript, Vitest (unit and render stages).

**Spec:** `docs/superpowers/specs/2026-11-29-edit-reorients-nearest-leg-design.md`

## Global Constraints

- One commit for the whole fix, message starting `fixes #551 `, with spec, plan, code, tests and docs in it.
- Comments cite the KLN 89 trainer check of 2026-11-29 (`docs/kln89-trainer-record.md`) by case number; no manual text.
- Direct To, OBS mode, `Use?`/EFB (`ModeController.onFpl0Replaced`), sequencing and `segmentDistance` unchanged.
- Every existing #440, #408, #441, #442, #445, #503, #538, #544 test stays green unchanged, except the one 3f test Task 1 rewrites (its geometry pins the rule this fix replaces).
- `target: es2017`; American spelling; no counts in prose for things that grow.
- Tick cost: the nearest-leg search runs only on a getter after a new edit, never per getter.

## Review Focus

- An edit while the aircraft is past the active waypoint in a turn's run-out, nearer the leg just left: the rule re-activates that leg (consequence of the rule; no trainer data). No test; reviewers check that nothing loops (the next sequencing works normally).
- An exact tie between the active leg and another leg keeps the active leg. Exact ties only come from duplicated geometry, where float noise decides; no test, the reviewer checks the comparison is `<` against the active leg's distance (others must be strictly nearer).
- The procedure removal at a power-on after a long interruption (#423) must not re-orient: covered by a test in Task 1.
- An edit with no active leg (`fplIdx === -1`) must not activate anything here: the count is consumed and nothing else happens (NavCalculator activates later, as today). Covered by the guard; no new test.
- An edit while a Direct To is active must not leave a stale count that later re-orients a plan leg activated by `cancelDirectTo` or a sequencing: the count is consumed on every check. Covered by the Direct To tests in Task 1 (they call a getter after the edit, then cancel and check the nearest leg is active, which `activateFpl0` gives anyway).

---

### Task 1: The edit signal and the nearest-leg rule

**Files:**
- Modify: `kln90b/data/flightplan/Flightplan.ts` (`editCount`, bumped in the mutators)
- Modify: `kln90b/data/flightplan/ActiveWaypoint.ts:501-604` (`assertToMatchesFplIdx`, new `isClosestLeg`, remove `activateInsertedLeg`, comments of `followActiveLeg`/`assertFollowingLegUnchanged`)
- Test: `test/unit/data/flightplan/ActiveWaypoint.test.ts` (helper `activeWaypointWith`; the #440 describe at 630-843; a new describe)
- Test: `test/render/pages/left/FplPage.test.ts:1391-1429` (the #551 pin)

**Interfaces:**
- Produces: `Flightplan.editCount: number` (public read, starts at 0). Incremented by `insertLeg`, `deleteLeg`, `deleteArc`, `delete`, `removeProcedure` (only when legs went), `load`, `loadLegs`, `loadInverted`. **Not** by `setArcEntry` and **not** by `removeProcedures` (power-on only, #423). Bump inside batches too (the lazy check sees one change either way). Since `removeLegs` is shared, pass the bump decision in (e.g. `removeLegs(predicate, countsAsEdit: boolean)`).
- Produces: `ActiveWaypoint` private `seenEditCount: number` and `private isClosestLeg(legs: KLNFlightplanLeg[], idx: number): boolean` (true when no other leg's `segmentDistance` is strictly smaller than leg `idx`'s; same distance call as `findClosestLegIdx`).

- [ ] **Step 1: Extend the test helper.** `activeWaypointWith` also returns `coords` (the `GeoPoint` in the fake sensors), so a test can move the aircraft with `coords.set(lat, lon)` without re-orienting.

- [ ] **Step 2: Write the failing unit tests** in a new `describe('ActiveWaypoint after an FPL 0 edit with a plan leg active (KLN 89 trainer, 2026-11-29, #551)')` on the open box A B C D. Common setup: P = 3 NM west of the middle of B - C (`pointFrom(pointFrom(B, 0, 20), 270, 3)`); FPL 0 activated over P makes DEF (C) active from ABC unless stated. Each test asserts its precondition (active ident and index) before the edit, and calls a getter only after the whole edit. Put the computed leg distances in a comment per test.
  - `it('activates a new last leg through the aircraft (case 1)')`: append X = `pointFrom(P, bearing C→P, 30)` to A B C → active ident X, index 3, from DEF, `isDctNavigation()` false, turn stack empty and `turnPlan` null (set a turn and a plan before the edit).
  - `it('keeps the active leg when the new last leg is farther (case 3)')`: append D to A B C → index 2, DEF, the turn entries and the plan set before the edit are the same objects after (`toBe`).
  - `it('activates a leg inserted behind the active waypoint through the aircraft (case 4)')`: A B C D, insert X between C and D → X active, index 3, from DEF.
  - `it('activates the joining leg when a waypoint behind the active one is deleted (case 4)')`: A B C Y Z with Y = `pointFrom(C, 90, 60)`, Z = `pointFrom(P, bearing C→P, 30)` (Y - Z about 21 NM from P), delete Y → Z active, index 3, from DEF.
  - `it('activates a nearer leg made by a delete in front of the FROM (case 6)')`: K M B C with K = `pointFrom(B, bearing B→P, 60)`, M = `pointFrom(B, 270, 60)`; precondition DEF active at index 3 from ABC; delete M → ABC active, index 1, from K.
  - `it('activates a nearer leg made by an insert in front of the FROM (case 6)')`: M B C, precondition DEF at index 2; insert K between M and B → ABC active, index 2, from K.
  - `it('activates an existing nearer leg after an edit far from the aircraft (case 7)')`: A B C D activated over a point on A - B (ABC active, index 1); `coords.set` to 1 NM south of the middle of C - D (still ABC: no edit, no re-orientation — assert it); insert E = `pointFrom(A, 270, 60)` at index 0 → GHI active, index 4, from DEF.
  - `it('keeps a Direct To to an FPL 0 waypoint through an append through the aircraft (case 8)')`: `directToFlightplanIndex(fromHere(P), 2)`, append X as in case 1 → `isDctNavigation()` true, index 2, from is the origin.
  - `it('keeps a Direct To outside FPL 0 through an append through the aircraft (case 8)')`: `directTo(fromHere(P), vor('OUT', …))`, append X → still a Direct To to OUT, index -1.
  - `it('does not re-orient when the power-on removes the procedures (#423)')`: A B C plus an approach after C (APP legs, as at line 265, placed far east of C so they are never the nearest), activated over a point on A - B (ABC active, index 1), `coords.set` to 1 NM east of the middle of B - C (still ABC: no edit); `fpl.removeProcedures()` → ABC still active, index 1. A second test `it('activates the nearest leg when the pilot removes the approach')`: the same with `fpl.removeProcedure(KLNLegType.APP)` → DEF active, index 2, from ABC.
- [ ] **Step 3: Rewrite the 3f test** at 741-764. Replace it with two tests:
  - `it('makes a waypoint inserted between the FROM and the TO active when its leg is the nearest (KLN 89 trainer, 3f)')`: X = `pointFrom(B, 7, 150)` (ABC - X about 2.4 NM from the aircraft, X - DEF about 20 NM) → the old test's assertions with XXX (index 2, from ABC, path through ABC - XXX, turn state cleared, following leg DEF, setting `'VK1        XXX     '`, published `[2]`); the path point becomes one on ABC - XXX (e.g. `pointFrom(B, 7, 50)`).
  - `it('activates the nearest leg when the inserted waypoint's legs are not the nearest (#551)')`: the old geometry (XXX 100 NM east of B) → DEF active, index 3, from XXX, turn state cleared.
  - Update the comment of the "two waypoints in one batch" test (no 3f cliff any more: it is the nearest rule).
- [ ] **Step 4: Run the new and rewritten tests to see them fail.**
  Run: `npx vitest run --project unit test/unit/data/flightplan/ActiveWaypoint.test.ts`
  Expected: FAIL for cases 1, 4 (both), 6 (both), 7, the pilot's approach removal and the second rewritten 3f test; PASS for case 3, case 8, the power-on #423 test and the first 3f test (they hold today).
- [ ] **Step 5: Implement `editCount`** in `Flightplan.ts` as the Interfaces block says, with a doc comment naming the edits that count and why `setArcEntry` and `removeProcedures` do not.
- [ ] **Step 6: Implement the rule in `assertToMatchesFplIdx`.** Algorithm (it decides the order of the checks):

```
edited = fpl0.editCount !== seenEditCount; seenEditCount = fpl0.editCount   // first, before the guard
if fplIdx === -1 || to === null: return
if active leg and FROM leg unchanged at fplIdx:
    if edited && !isClosestLeg(legs, fplIdx): activateFpl0(); return
    assertFollowingLegUnchanged(legs); return
if isDirectTo: (unchanged branch); return
idx = legs.indexOf(to)
if idx >= 1 && legs[idx - 1] === fromPlanLeg:
    if isClosestLeg(legs, idx): followActiveLeg(legs, idx) else activateFpl0()
    return
activateFpl0()      // 3e, the inserted leg (3f) and every other case: the nearest leg
```

  Delete `activateInsertedLeg`. Rewrite the comments: the rule and its source (2026-11-29 cases 1-7, the TO and FROM flag alike, the edit is the trigger), that #440's "front edit keeps the leg" and 3f were the nearest rule seen with the aircraft on the active leg (3f: 8T - 8Q about 1.5 NM, 8Q - 8S about 26 NM), the tie call, and that a Direct To and OBS mode (a Direct To here) keep their waypoint (case 8, 9). Keep the #148 sentence.
- [ ] **Step 7: Run the unit file.**
  Run: `npx vitest run --project unit test/unit/data/flightplan/ActiveWaypoint.test.ts`
  Expected: all PASS.
- [ ] **Step 8: Flip the render pin.** In `FplPage.test.ts` turn `it.fails('activates the new last leg when it is nearer the aircraft than the active leg (#551)'` into `it(...)` and rewrite the describe comment: the trainer check of 2026-11-29 (case 1, two runs; any edit re-orients, cases 4-7).
  Run: `npx vitest run --project render test/render/pages/left/FplPage.test.ts -t "appending a waypoint"`
  Expected: both PASS.
- [ ] **Step 9: Full checks.** `npx tsc --noEmit` clean; `npm test` all green. A red test outside the files above means a trainer-checked case depends on the old rule: stop and report it, do not adapt the test.

### Task 2: Records and docs

**Files:**
- Modify: `docs/kln89-trainer-record.md` (new block after "2026-11-29 — ACT page fields per waypoint type (#546)")
- Create: `docs/kln89-trainer-data/2026-11-29/report-551.md` (the agent's report, copied from the session scratchpad `trainer-551-report.md`; it holds no manual text)
- Modify: `docs/architecture.md:926-939` (the `assertToMatchesFplIdx` bullet list)

- [ ] **Step 1: Trainer record block** `**2026-11-29 — FPL 0 edits and the active leg (#551)**`: setup (take-home, GS 0 and four fly-pasts, VOR waypoints, SET 4 off, the agent did not touch the VM, AVsoftech not used), the answer, one bullet per case with runs and confidence, the alternatives not ruled out (stale leg only as a flown-past last leg; distance measure and ties not pinned; numbered plans, coordinate edits and procedures not tried), how the 2026-10-27 a7 and 2026-10-28 #440 "nothing changes" and 3f read now (the earlier blocks stay as written), the OBS 7° side note, link to the raw report, left behind.
- [ ] **Step 2: Raw report** copied to `docs/kln89-trainer-data/2026-11-29/report-551.md`, with a first line saying what it is.
- [ ] **Step 3: Architecture** — replace the 3f bullet and reword the front-edit bullet: any FPL 0 edit (`Flightplan.editCount`) with a plan leg active activates the nearest leg unless the active leg is the nearest, in which case the existing handling keeps it; name the edits that do not count; cite this spec.
- [ ] **Step 4:** `npm test` green again (docs only, a sanity run), then commit everything of Tasks 1 and 2 with the spec and this plan:

```bash
git add docs/superpowers/specs/2026-11-29-edit-reorients-nearest-leg-design.md docs/superpowers/plans/2026-11-29-edit-reorients-nearest-leg.md kln90b/data/flightplan/Flightplan.ts kln90b/data/flightplan/ActiveWaypoint.ts test/unit/data/flightplan/ActiveWaypoint.test.ts test/render/pages/left/FplPage.test.ts docs/kln89-trainer-record.md docs/kln89-trainer-data/2026-11-29/report-551.md docs/architecture.md
git commit -m "fixes #551 in Leg mode every FPL 0 edit activates the leg nearest the aircraft, unless the active leg is still the nearest (checked in the KLN 89 trainer, 2026-11-29); a Direct To and OBS mode keep their waypoint"
```
