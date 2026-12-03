# A kept ACT page follows FPL 0 (#552) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An ACT page left on screen rebuilds on the active waypoint whenever its plan index no longer fits FPL 0 and the active waypoint, so it never keeps a stale number in the Direct To cases A, B and C of #552.

**Architecture:** One check in `ActPagePage.tick` replaces `isPastEndOfFpl0`: rebuild when exactly one of the page (`this.activeIdx`) and the unit (`getActiveFplIdx()`) is -1, or when both are in the plan and the leg at the page's index is missing or another waypoint (`getShownFplIdx() === null`).

**Tech Stack:** TypeScript, MSFS SDK FSComponent, Vitest (render stage, happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-30-act-page-kept-number-design.md`

## Global Constraints

- `target: es2017`; no newer runtime features.
- Keep manual references: cite 4-10, #545, #552 and the KLN 89 trainer check of 2026-11-30 in the doc comments.
- One commit `fixes #552 ...` holding the code and the tests, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- American English; no counts of growing collections in comments.

## Review Focus

1. A Direct To outside the plan with the page and the unit both on -1: the page must not rebuild every tick (it would fall back to ACT 1 each second). Pinned by the "stays on ACT 2" test in Task 1.
2. #491: over a sequence the kept page keeps the passed waypoint with its number and no arrow, and a scanned page stays. Existing tests, must stay green unchanged.
3. #545: the page past the end of FPL 0 after a delete in front. Existing tests, must stay green unchanged.
4. #294: a page scanned to the inactive second copy of the active waypoint keeps it (both in the plan, leg at its index is the shown waypoint). Covered by the existing #545 precondition and the #493 tests.
5. NO ACTIVE WAYPOINT (no active waypoint, page -1, facility null): unchanged. Existing "ACT page without an active waypoint" tests.

---

### Task 1: The index check in `ActPagePage`

**Files:**
- Modify: `kln90b/pages/right/ActPage.tsx` (`tick`, `getExpectedActiveWaypoint` doc comment, `isPastEndOfFpl0` → new method)
- Test: `test/render/pages/right/ActPage.test.ts` (the `describe('ACT page left on a Direct To target (4-10, #552)')` block)

**Interfaces:**
- Produces: `private isPageIdxStale(): boolean` in `ActPagePage` — true when `(this.activeIdx === -1) !== (unitIdx === -1)`, or when both are not -1 and `this.getShownFplIdx() === null`. Replaces `isPastEndOfFpl0` as the third condition of the tick's rebuild.

- [ ] **Step 1: Turn the two pins into tests and add Case C and the no-loop test**

In the #552 describe block: drop `.fails` from both tests; replace the block's leading comment (which says they turn red once fixed) with one citing 4-10 and the 2026-11-30 trainer check (a fresh ACT page shows the current number or none). Add:

```ts
it('drops the number of the target after it leaves FPL 0 with a waypoint after it (#552)', async () => {
    const {kaaa, abc} = dtWorld();
    const kccc = airport('KCCC', 47.1, 10.5);
    const kddd = airport('KDDD', 47.3, 10.5);
    const unit = await bootOnAct([kaaa, abc, kccc, kddd], [kaaa, abc, kccc, kddd]);
    await unit.panel.directTo('KCCC', {waitMs: 2000});
    await unit.panel.selectPage('R', 'ACT');
    expect(Screen.read().rows('R')[0]).toBe('› 3 KCCC  A'); // precondition: in FPL 0

    unit.props.memory.fplPage.flightplans[0].deleteLeg(2);
    await vi.advanceTimersByTimeAsync(3000);

    expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
    expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'KDDD']); // precondition: waypoint 3 is now KDDD
    expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
});

it('keeps its sub-page for a Direct To outside the plan (#552)', async () => {
    // Page and unit both outside the plan: the index fits, so the page must not rebuild (and fall back to ACT 1) every tick
    const {kaaa, abc} = dtWorld();
    const kccc = airport('KCCC', 47.1, 10.5);
    const unit = await bootOnAct([kaaa, abc], [kaaa, abc, kccc]);
    await unit.panel.directTo('KCCC', {waitMs: 2000});
    await unit.panel.selectPage('R', 'ACT');
    await unit.panel.inner('R', 1);
    expect(Screen.read().status().right).toBe('ACT 2'); // precondition

    await vi.advanceTimersByTimeAsync(3000);

    expect(Screen.read().status().right).toBe('ACT 2');
    expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
});
```

Check `fplIdents`' signature in `test/harness/readers` and adapt the call if it differs. If the status line reads `ACT 2` differently for an airport, read the actual value once and use it.

- [ ] **Step 2: Run them; the three #552 cases fail, the no-loop test passes**

Run: `npx vitest run --project render test/render/pages/right/ActPage.test.ts -t "#552"`
Expected: A, B and C FAIL (old numbers `›   KCCC` / `  3 KCCC`), "keeps its sub-page" PASSES.

- [ ] **Step 3: Implement `isPageIdxStale()` and call it in `tick` in place of `isPastEndOfFpl0()`**

Delete `isPastEndOfFpl0`. Doc comment of the new method: the number is the position in FPL 0 (4-10); a kept page whose index no longer fits rebuilds on the active waypoint, as a fresh page (#545, #552, and the KLN 89 trainer, 2026-11-30: fresh pages show the current number or none; the 89 never keeps the page over an edit); #491 stays because there both are in the plan and the leg at the page's index is still the shown waypoint. Update the `getExpectedActiveWaypoint` doc comment, which names `isPastEndOfFpl0`, and the tick's inline comment.

- [ ] **Step 4: Run the ACT tests and the full suite**

Run: `npx vitest run --project render test/render/pages/right/ActPage.test.ts` → all pass.
Run: `npx tsc --noEmit` → clean. Run: `npm test` → all pass.

- [ ] **Step 5: Verify by mutation**

Each mutation alone, then restore (`git diff` clean of it):
- drop the `(page -1) !== (unit -1)` part → A, B, C fail, the rest pass;
- make it `this.activeIdx === -1 && unitIdx !== -1` only → B and C fail, A passes;
- drop the second part (both in the plan) → the #545 tests fail, the rest pass (a different waypoint at the page's index is also caught by the tick's waypoint comparison, so only the past-the-end case shows);
- rebuild also when both are -1 → "keeps its sub-page" fails.

- [ ] **Step 6: Commit**

```bash
git add kln90b/pages/right/ActPage.tsx test/render/pages/right/ActPage.test.ts
git commit -m "fixes #552 a kept ACT page rebuilds on the active waypoint when its plan index no longer fits FPL 0, also around a Direct To ..."
```
