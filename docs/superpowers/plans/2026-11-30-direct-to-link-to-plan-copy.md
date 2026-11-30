# A Direct To outside FPL 0 links to its target when an edit adds it (#555) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After any FPL 0 edit, a Direct To outside the plan (Leg or OBS mode) links to the first copy of its target that FPL 0 now holds.

**Architecture:** One rule in `ActiveWaypoint.assertToMatchesFplIdx` (`kln90b/data/flightplan/ActiveWaypoint.ts:561`), before its early return for index -1, beside the #544 branch that already moves a Direct To to a remaining copy. The check is lazy and runs only when `fpl0.editCount` changed, so every edit path (hand insert, append, STAR load, approach load, USE?/EFB in OBS mode) is covered at once.

**Tech Stack:** TypeScript (es2017), Vitest render stage (happy-dom), headless harness in `test/harness/`.

**Spec:** `docs/superpowers/specs/2026-11-30-direct-to-link-to-plan-copy-design.md`; trainer evidence in `docs/kln89-trainer-record.md` (the two 2026-11-30 blocks for #552 and #555) and `docs/kln89-trainer-data/2026-11-30/report-555.md`.

## Global Constraints

- Branch `fix-555`. One commit `fixes #555 …` holding the code, the tests and the comment updates (CLAUDE.md: one commit per issue). Commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Keep manual and trainer references in comments: 4-10, 4-11, the KLN 89 trainer 2026-11-30 (#555), #544, #495. Never copy manual text.
- Do not model the 89's 3 to 9 s delay before it shows the link, nor its arrow drawn briefly at the old row (the spec's non-goals).
- The from point and the path of the Direct To are not changed by the link.
- When FPL 0 holds the target more than once, link the first copy (`findIndex` by `ICAO.valueEquals`), the design's call as in #544.
- No search when FPL 0 was not edited since the last check (`edited` is false).
- American English; no counts of growing collections in comments.
- `npx tsc --noEmit` clean and the full `npm test` green before the commit.

## Review Focus

- An approach load that adds the airport (ours adds it; the 89 does not, #536) under a Direct To to that airport outside FPL 0: expected to link by the same rule. Test in Task 1 (`links when an approach load adds the target airport`).
- USE? in OBS mode with the OBS waypoint outside FPL 0 and in the new plan: the active waypoint stays (#503) and is expected to link to the new copy, course kept. Test in Task 1 (`links the OBS waypoint when USE? brings it into FPL 0`).
- An edit that adds a different waypoint must not link (the trainer's control run). Test in Task 1.
- A Direct To already on a plan copy must stay on that copy when a second copy is inserted in front of it. Test in Task 1.
- OBS to Leg after the link must continue to the plan copy as an active plan waypoint on the TO side (#495: no Direct To symbol, the plan index kept). Test in Task 1.

---

### Task 1: Link a Direct To outside FPL 0 to its target added by an edit

**Files:**
- Modify: `kln90b/data/flightplan/ActiveWaypoint.ts:551-599` (`assertToMatchesFplIdx` and its doc comment)
- Modify: `test/render/pages/right/Apt7Page.test.ts:1843-1869` (the #555 pin: `it.fails` → `it`, comment updated)
- Test: `test/render/data/flightplan/ActiveWaypoint.test.ts` (new `describe` after the `ActiveWaypoint on FPL 0` block, near the #544 tests)

**Interfaces:**
- Consumes: `ActiveWaypoint.getActiveFplIdx(): number`, `isDctNavigation(): boolean`, `getActiveWpt()`, `getFromWpt()`; `Flightplan.editCount`, `getLegs()`; `ModeController.getObsTrue(): number`, `onFpl0Replaced(): void`, `switchToEnrLegMode(): void`; harness `bootOnStandardRoute`, `unit.panel.directTo/selectPage/cursor/cursorTo/enterIdent/ent/obsMode/loadProcedure`, `activeIdent`, `fplIdents`, `Screen.read()`.
- Produces: no new public API. Behavior only.

Test setup shared by the new tests: `bootOnStandardRoute` (FPL 0 `KAAA ABC KBBB`, ABC active, position `{lat: 47.1, lon: 8.0}`) with one extra facility `const xyz = vor('XYZ', 47.6, 8.6)` passed in `facilities`, which is in no plan. A helper `directToXyzOutsidePlan()` does `unit.panel.directTo('XYZ')` and asserts the precondition `aw.getActiveFplIdx() === -1`, `aw.isDctNavigation() === true`. A helper `insertByHand(unit, beforeIdent | null, ident)` opens FPL 0, turns the cursor on, moves it to the row of `beforeIdent` (or to the blank row after the last waypoint for `null`, an append), `enterIdent('L', ident)`, ENT (the waypoint page), ENT (approved), then turns the cursor off and advances 2000 ms. Follow `insertBugleBeforeFx3` in `test/render/controls/FlightplanList.test.ts:173` for the cursor moves.

- [ ] **Step 1: Write the failing tests** in `describe('a Direct To outside FPL 0 whose target an edit adds to the plan (4-10, #555)', …)`. Each also asserts `unit.errors` is `[]`.

```ts
it('links to the copy inserted by hand in the middle of FPL 0 (#555)', async () => {
    // directToXyzOutsidePlan; const from = aw.getFromWpt()!; insertByHand(unit, 'KBBB', 'XYZ')
    expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'XYZ', 'KBBB']); // precondition
    expect(aw.getActiveFplIdx()).toBe(2);
    expect(aw.isDctNavigation()).toBe(true);
    expect(activeIdent(unit)).toBe('XYZ');
    expect(aw.getFromWpt()!.lat).toBeCloseTo(from.lat, 6); // the from point is kept
    expect(aw.getFromWpt()!.lon).toBeCloseTo(from.lon, 6);
    expect(Screen.read().rows('R')[0]).toBe('    d›XYZ  '); // NAV 1 keeps the Direct To symbol
    // FPL 0 shows the arrow on the new row: assert the exact row text, read from the screen, of the form '› 3:XYZ    '
});

it('links to the copy appended at the end of FPL 0 (#555)', async () => {
    // directToXyzOutsidePlan; insertByHand(unit, null, 'XYZ')
    expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'KBBB', 'XYZ']);
    expect(aw.getActiveFplIdx()).toBe(3);
    expect(aw.isDctNavigation()).toBe(true);
});

it('stays outside the plan when the edit adds another waypoint (#555, the trainer control run)', async () => {
    // directToXyzOutsidePlan; a second extra facility const qrs = vor('QRS', 47.3, 8.3); insertByHand(unit, 'KBBB', 'QRS')
    expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'QRS', 'KBBB']);
    expect(aw.getActiveFplIdx()).toBe(-1);
    expect(activeIdent(unit)).toBe('XYZ');
    expect(aw.isDctNavigation()).toBe(true);
});

it('stays on its copy when a second copy is inserted in front of it (#555)', async () => {
    // directToXyzOutsidePlan; insertByHand(unit, 'KBBB', 'XYZ') → linked at 2; then insertByHand(unit, 'ABC', 'XYZ')
    expect(fplIdents(unit)).toEqual(['KAAA', 'XYZ', 'ABC', 'XYZ', 'KBBB']);
    expect(aw.getActiveFplIdx()).toBe(3); // the arrow followed its copy, not the new first copy
});

it('links the OBS waypoint and keeps the course, and Leg mode then goes on to the plan copy (#555, #495)', async () => {
    // directToXyzOutsidePlan; unit.panel.obsMode(); advance 2000 ms; expect navmode ENR_OBS (precondition)
    // const obs = unit.props.modeController.getObsTrue(); insertByHand(unit, 'KBBB', 'XYZ')
    expect(aw.getActiveFplIdx()).toBe(2);
    expect(unit.props.modeController.getObsTrue()).toBeCloseTo(obs, 3);
    // back to Leg the way a pilot does (MOD 1, 5-36), advance 2000 ms
    expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
    expect(aw.getActiveFplIdx()).toBe(2);
    expect(activeIdent(unit)).toBe('XYZ');
    expect(Screen.read().rows('R')[0]).toBe('     ›XYZ  '); // #495: no Direct To symbol in front of the arrow
});

it('links the OBS waypoint when USE? brings it into FPL 0 (#555, #503)', async () => {
    // directToXyzOutsidePlan; obsMode; const obs = getObsTrue();
    // a numbered plan FPL 1 [KAAA, XYZ, KBBB] in storage (savedFlightplan(1, …) merged with the standard route's FPL 0);
    // replace FPL 0 as USE? does: fpl0.load(fpl1); unit.props.modeController.onFpl0Replaced(); advance 2000 ms
    expect(aw.getActiveFplIdx()).toBe(1);
    expect(unit.props.modeController.getObsTrue()).toBeCloseTo(obs, 3);
});

it('links when an approach load adds the target airport (#555, #536)', async () => {
    // approachWorld() from test/harness/fixtures.ts with FPL 0 [enraa] only (KPRC not in it); D-> KPRC outside the plan
    // (precondition index -1); load the approach from APT 8 of KPRC (unit.panel.loadProcedure('APT 8')) so that the load
    // adds KPRC to FPL 0; advance 3000 ms
    expect(aw.getActiveFplIdx()).toBe(fplIdents(unit).indexOf('KPRC'));
    expect(aw.getActiveFplIdx()).toBeGreaterThan(0); // and KPRC is really in the plan
    expect(aw.isDctNavigation()).toBe(true);
});
```

If the harness shows that the approach load in this world does not add KPRC (precondition fails), report that instead of changing the test's intent.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run --project render test/render/data/flightplan/ActiveWaypoint.test.ts`
Expected: the link tests FAIL with the active index -1; the control test and the "stays on its copy" test may already pass or fail on the first link — note which.

- [ ] **Step 3: Implement the rule in `assertToMatchesFplIdx(): void`** (`ActiveWaypoint.ts`). Replace the early return for `this.fplIdx === -1 || this.to === null` so that, when `this.fplIdx === -1 && this.isDirectTo && this.to !== null && edited`, it looks up the first leg whose `wpt.icaoStruct` equals the target's (`ICAO.valueEquals`, as the #544 branch at line 592); when found, set `this.to` to that leg and `this.fplIdx` to its index and call `this.assertFollowingLegUnchanged(legs)`; then return in every case where the index stays -1. Do not touch `from`, the turn stack or the saved last waypoint, and do not publish (the #544 branch does neither). Update the method's doc comment: a Direct To outside the plan links to the first copy of its target that an edit adds (4-10, 4-11; KLN 89 trainer 2026-11-30: a STAR load and hand inserts/appends in Leg and OBS mode, #555; a call of the design for the first copy, the approach load (#536) and USE? in OBS mode).

- [ ] **Step 4: Unpin #555** in `test/render/pages/right/Apt7Page.test.ts`: `it.fails` → `it`, and rewrite the comment above the `describe` to state the behavior (no "turns red once fixed" wording).

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run --project render test/render/data/flightplan/ActiveWaypoint.test.ts test/render/pages/right/Apt7Page.test.ts test/render/pages/right/ActPage.test.ts`
Expected: PASS.

- [ ] **Step 6: Full checks**

Run: `npx tsc --noEmit` → no output. Run: `npm test` → all green (no other test may change).

- [ ] **Step 7: Commit**

```bash
git add kln90b/data/flightplan/ActiveWaypoint.ts test/render/data/flightplan/ActiveWaypoint.test.ts test/render/pages/right/Apt7Page.test.ts docs/superpowers/plans/2026-11-30-direct-to-link-to-plan-copy.md
git commit -m "fixes #555 a Direct To outside FPL 0 links to its target when an FPL 0 edit adds it: a hand insert or append, a STAR load, in Leg and OBS mode (4-10; KLN 89 trainer, 2026-11-30)"
```
