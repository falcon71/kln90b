# The nearest FPL 0 leg: nearer end and earlier leg on a tie (#554, #553) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every activation of FPL 0 and the #551 edit check pick the leg nearest the aircraft, measured to the leg's
nearer end where the foot of the perpendicular lies outside it, with the earlier leg winning a tie, as the KLN 89 does.

**Architecture:** `ActiveWaypoint.findClosestLegIdx` switches from `segmentDistance` to `segmentDistanceToNearerEnd`
(#554), then takes a later leg only when it is nearer by more than `TIE_TOLERANCE_NM`, and `isClosestLeg` delegates to
it (#553). `NavCalculator.tickOffLeg` keeps `segmentDistance`; only comments change there.

**Tech Stack:** TypeScript, Vitest (unit and flight stages), `@microsoft/msfs-sdk` geo classes.

**Spec:** `docs/superpowers/specs/2026-11-30-closest-leg-tie-and-measure-design.md`

## Global Constraints

- Branch `closest-leg-553-554` (exists). Never push. One commit per issue: `fixes #554 …`, `fixes #553 …`, each with its
  tests and doc changes; the trainer record is its own commit before them.
- Manual and trainer references stay in comments; cite the trainer check as "KLN 89 trainer, 2026-11-30" with run counts.
  Never copy manual text. American English. No counts of growing collections in prose.
- `TIE_TOLERANCE_NM` stays 0.001 (`kln90b/data/flightplan/ActiveWaypoint.ts:28`).
- `target: es2017`; no new runtime features. Hot path: no new allocations in `findClosestLegIdx` (it already reuses the
  geometry caches).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. An edit on the outside of a turn after the waypoint was sequenced at the bisector, while both legs are still nearest
   at the waypoint: the one rule re-activates the inbound leg; the unit must land on the next leg again within a
   calculation or two, with the DTK of the next leg (Task 3, flight test).
2. An out-and-back in the middle of a plan (`D A OUT A C`): the outbound leg still wins on the common track (Task 3).
3. A DME arc leg with the aircraft beyond the arc's end: now measured to the arc's TO end; the #121 tests must still
   choose as before (Task 2, rerun and reword).
4. A plan holding the same waypoint twice in a row: both measures share the `between` branch and give the same distance
   when FROM = TO, so nothing changes; the existing suite covers it, no new test.
5. A tie with the earlier leg active (the 2026-11-29 abeam window edits): still kept (the existing abeam window tests,
   Task 3 rewords their comments).

---

### Task 1: The trainer record of 2026-11-30

**Files:**
- Create: `docs/kln89-trainer-data/2026-11-30/report-553-554.md`
- Modify: `docs/kln89-trainer-record.md` (append a block after the last 2026-11-29 block)

- [ ] **Step 1:** Copy the agent's report
  (`C:\Users\denni\AppData\Local\Temp\claude\606393a47f123a3d\b3421651-0eec-4508-90b6-382722bfd981\scratchpad\trainer-553-554\report.md`)
  into the new file, with a first line as in `2026-11-29/report-551-abeam.md`:
  `<!-- The trainer agent's report of the #553 and #554 check (2026-11-30), kept as written; summarized in docs/kln89-trainer-record.md -->`.
- [ ] **Step 2:** Append the record block `**2026-11-30 — the nearest leg: nearer end and ties (#553, #554)**` in the
  style of the 2026-11-29 blocks: the setup line (agent check of about 85 minutes, take-home, VM not started, link to
  the report), then one bullet per finding with confidence and run counts (findings 1-8 of the report), "Not settled",
  and "Left behind". Say that finding 4 corrects the 2026-11-29 window reading "a tie keeping the active leg" (there the
  active leg was also the earlier one). Note the GS 0 sequencing (finding 7) and the turn-anticipation history
  dependence (finding 8) as recorded, not modeled.
- [ ] **Step 3: Commit**

```bash
git add docs/kln89-trainer-data/2026-11-30/report-553-554.md docs/kln89-trainer-record.md docs/superpowers/specs/2026-11-30-closest-leg-tie-and-measure-design.md docs/superpowers/plans/2026-11-30-closest-leg-tie-and-measure.md
git commit -m "references #553 #554 record the KLN 89 trainer check of 2026-11-30: the nearest leg is measured to its nearer end, and the earlier leg wins a tie"
```

### Task 2: #554 — measure to the nearer end

**Files:**
- Modify: `kln90b/data/flightplan/ActiveWaypoint.ts:489-510` (`findClosestLegIdx`)
- Modify: `kln90b/data/navdata/SequencingGeometry.ts:111-137` (comments only)
- Modify: `kln90b/data/navdata/NavCalculator.ts:650-660` (comment only)
- Modify: `docs/architecture.md` (the `isClosestLeg … unlike findClosestLegIdx, which measures to the from end (#554)`
  sentence near line 944; the `tickOffLeg` line near 1006)
- Test: `test/unit/data/flightplan/ActiveWaypoint.test.ts`, `test/render/data/flightplan/ActiveWaypoint.test.ts:293-344`

**Interfaces:**
- Consumes: `segmentDistanceToNearerEnd(from, to, arc, pos): NauticalMiles` (exists).
- Produces: `findClosestLegIdx(legs)` measuring to the nearer end; strict `<`, no tolerance yet (Task 3 adds it).

- [ ] **Step 1: Write the failing test** in the `past the abeam line` describe (or a new
  `describe('ActiveWaypoint.activateFpl0 past the last waypoint')`), the trainer's B2a geometry scaled to the harness:

```ts
// #554, KLN 89 trainer 2026-11-30 (B2a, B2b, X1: Use? 4 runs, jump 3): 5 NM past the last waypoint on the extension of
// the last leg, the last leg is active with the FROM flag. KAAA - ABC runs east 40 NM; XYZ is 30 NM from ABC on 300. The
// aircraft, 5 NM past XYZ, is about 17.5 NM north of KAAA - ABC (foot on the leg) and 35 NM from ABC: measured to the
// from end the first leg would win
it('activates the last leg when the aircraft is past its end and an earlier leg is nearer than its from waypoint (#554)', () => {
    const xPos = pointFrom(B, 300, 30);
    const X = vor('XYZ', xPos.lat, xPos.lon);
    const aw = activeWaypointOver([A, B, X].map(user), pointFrom(xPos, courseDeg(B, xPos), 5));

    aw.activateFpl0();

    expect(aw.getActiveFplIdx()).toBe(2);
    expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('XYZ');
});
```

- [ ] **Step 2:** Run `npx vitest run --project unit test/unit/data/flightplan/ActiveWaypoint.test.ts`. Expected: the new
  test FAILS (index 1); the `it.fails` #554 pin still passes as a failing test.
- [ ] **Step 3: Implement:** in `findClosestLegIdx`, call `segmentDistanceToNearerEnd` instead of `segmentDistance`. Rewrite
  its doc comment: the leg with the smallest distance, measured to the nearer end where the foot lies outside the leg
  (KLN 89 trainer, 2026-11-30, past the last waypoint 7 runs; in the abeam window at OSH the leg into the waypoint, the
  second leg of the plan, so not "the first leg"); keep the "always a solution with two waypoints" sentence. Drop the
  `segmentDistance` import if unused.
- [ ] **Step 4:** Turn the `it.fails` #554 pin into `it` and update the comment above it (the 2026-11-30 check confirms
  it; the earlier leg wins the tie at the waypoint). Run the unit file. Expected: all pass.
- [ ] **Step 5: Reword, do not change expectations:** the #121 comment at the 040 radial (the arc leg now counts the
  distance to Q, about 7.9 NM, still above 7.7 NM for Q to R; say so and keep the assertion), the #41 render comment
  (the legs on the final course count the distance to VVV, 2.23 NM each; IFAAA - VVV at 1.0 NM still wins), the #34
  comment if it names the measure. In `SequencingGeometry.ts`: `segmentDistance` is the measure of the off-leg
  sequencing (`NavCalculator.tickOffLeg`) only; `segmentDistanceToNearerEnd` the measure of the leg search and the edit
  check (#551, #554). In `NavCalculator.ts:655` drop "the measure of ActiveWaypoint.findClosestLegIdx". In
  `docs/architecture.md`: both measure to the nearer end now (#554); `tickOffLeg` uses `segmentDistance`.
- [ ] **Step 6:** Run `npm test` and `npx tsc --noEmit`. Expected: all green; the #553 `it.fails` pin still fails as
  expected (its distances are perpendicular, unchanged).
- [ ] **Step 7: Commit**

```bash
git add kln90b/data/flightplan/ActiveWaypoint.ts kln90b/data/navdata/SequencingGeometry.ts kln90b/data/navdata/NavCalculator.ts docs/architecture.md test/unit/data/flightplan/ActiveWaypoint.test.ts test/render/data/flightplan/ActiveWaypoint.test.ts
git commit -m "fixes #554 the closest-leg search measures past a leg's end to its nearer end, not its from waypoint (checked in the KLN 89 trainer, 2026-11-30)"
```

### Task 3: #553 — the earlier leg wins a tie, at activation and at an edit

**Files:**
- Modify: `kln90b/data/flightplan/ActiveWaypoint.ts:24-28` (constant comment), `:489-532` (`findClosestLegIdx`,
  `isClosestLeg`), and the #551 comments in `assertToMatchesFplIdx` that say a tie keeps the active leg
- Modify: `docs/architecture.md` (the `isClosestLeg; a tie within TIE_TOLERANCE_NM keeps it` sentence near line 930)
- Test: `test/unit/data/flightplan/ActiveWaypoint.test.ts`, `test/flight/flights/nextLegEdit.test.ts`

**Interfaces:**
- Consumes: Task 2's `findClosestLegIdx` (nearer-end measure).
- Produces: `findClosestLegIdx(legs): number` with the tie rule; `isClosestLeg(legs, idx): boolean` =
  `this.findClosestLegIdx(legs) === idx`.

- [ ] **Step 1: Write the failing tests** (unit file):
  - `#553` pin → plain `it` (keeps its single position).
  - `it('activates the outbound leg of an out-and-back plan wherever the aircraft is on or beside the common track (#553)')`:
    loop `along` 1..39 by 1, `beside` −1.5..1.5 by 0.25 as in the edit test at line 1193, fresh
    `activeWaypointOver([A, out, A].map(user), pos)`, `activateFpl0()`, collect positions with index ≠ 1;
    `expect(flipped).toEqual([])`.
  - `it('activates the outbound leg of an out-and-back in the middle of a plan (#553)')`: plan `[D, A, out, A, C]`
    (GHI, KAAA, OUT, KAAA, DEF), aircraft `pointFrom(pointFrom(A, 37, 2), 127, 0.75)`; expect index 2, ident `OUT`.
  - In the #551 edit describe: `it('turns to the outbound leg at an edit when the return leg of an out-and-back plan is active (KLN 89 trainer, 2026-11-30, E1, E2)')`:
    `activeOver([A, out, A], pointFrom(A, 37, 20), 1, 'OUT')`, `aw.sequenceToNextWaypoint()`, precondition: the
    return leg is active (`getActiveFplIdx()` 2, ident `KAAA`), `coords.set` to
    `pointFrom(pointFrom(A, 37, 34), 127, 0.3)`, `fpl.insertLeg(3, user(FAR))` with FAR 60 NM from KAAA on 217 →
    expect index 1, ident `OUT`, from `KAAA`; then `fpl.deleteLeg(3)` after moving back to the return leg by
    `sequenceToNextWaypoint()` → expect index 1 again.
  - `it('activates the leg into the waypoint at an edit past the bisector, where both legs are as far as the waypoint (#553)')`:
    open box `[A, B, C, D]`, `activeOver(…, pointFrom(A, 90, 20), 1, 'ABC')`, `sequenceToNextWaypoint()` (DEF active,
    precondition), `coords.set` to `pointFrom(B, 110, 3)` (the outside of the left turn at ABC lies between the
    bearings 090 and 180 from ABC, where both legs are nearest at ABC; the bisector's outside ray is 135, so 110 is past
    it), append JJJ 60 NM west of GHI as in the window
    tests → expect index 1, ident `ABC`.
- [ ] **Step 2:** Run the unit file. Expected: the four new/flipped tests FAIL (the sampling lists the float-noise
  positions; the edit tests keep the later leg).
- [ ] **Step 3: Implement:** `findClosestLegIdx` replaces the minimum only when `dist < distMin - TIE_TOLERANCE_NM`.
  `isClosestLeg(legs, idx)` returns `this.findClosestLegIdx(legs) === idx`. Rewrite the doc comments: the earlier leg
  in plan order wins a tie within the tolerance, at an activation and at an edit, whatever leg was active and whatever
  the heading (KLN 89 trainer, 2026-11-30: out-and-back 12 positions, `Use?` 10, jump 8, edit 2); an edit keeps the
  active leg only where it is that leg, which covers the 2026-11-29 abeam window edits (the active leg was the earlier
  one). Reword the `TIE_TOLERANCE_NM` comment (it now breaks every tie toward the earlier leg) and the #551 comments in
  `assertToMatchesFplIdx` and `docs/architecture.md` that say a tie keeps the active leg. Update the comments of the
  existing out-and-back edit test (line 1189) and the abeam window tests (line 1255) to the new reason.
- [ ] **Step 4:** Run the unit file. Expected: all pass.
- [ ] **Step 5: Write the flight guard** in `nextLegEdit.test.ts`, in the #551/#440 area, using `bootAbeamPass()`
  (KAAA ABC KBBB, KBBB on 150 from ABC: bisector ray 030 on the outside, start perpendicular of ABC - KBBB on 060):
  fly until `activeIdent !== 'ABC'`, expect `KBBB`; precondition `courseDeg(ABC_POS, flight.aircraft)` between 30 and
  58; `insertLeg(flight.unit, 3, kccc)` (boot's world has KCCC; return it from `boot` if `bootAbeamPass` does not);
  `await flight.fly(2)`; expect `activeIdent` `KBBB` and `angleBetween(flight.nav.dtkTrue, 150) < 1`. Name it
  `'sequences onto the next leg again after an edit past the bisector re-activates the leg into the waypoint (#553, the design\'s call, not flown in the trainer)'`.
  If it fails, stop and report the observed active ident and DTK per second; do not change NavCalculator.
- [ ] **Step 6:** Run `npm test`, `npx tsc --noEmit`, `npm run build`. Expected: all green, no new circular-dependency
  warning.
- [ ] **Step 7: Commit**

```bash
git add kln90b/data/flightplan/ActiveWaypoint.ts docs/architecture.md test/unit/data/flightplan/ActiveWaypoint.test.ts test/flight/flights/nextLegEdit.test.ts
git commit -m "fixes #553 the nearest FPL 0 leg: the earlier leg wins a tie, at an activation and at an edit, whatever leg was active (checked in the KLN 89 trainer, 2026-11-30)"
```
