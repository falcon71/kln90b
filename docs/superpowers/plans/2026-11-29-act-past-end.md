# ACT page past the end of FPL 0 (#545) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The ACT page of the active last waypoint shows its new number with the arrow after a waypoint in front of it is deleted.

**Architecture:** `ActPagePage.tick` rebuilds the page on the active index when the page's own index points past the end of FPL 0 while a plan leg is active. Nothing else changes.

**Tech Stack:** TypeScript, MSFS Avionics Framework, Vitest render stage (happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-29-act-past-end-design.md`

## Global Constraints

- One commit, `fixes #545 …`, holding the fix, the test, this plan and the spec.
- `target: es2017`; no newer runtime features.
- The #491 tests (`ACT page over a sequence`) stay green unchanged.

## Review Focus

- A page scanned to the last waypoint (not the active one) when an edit leaves its index past the end: it shows the active waypoint, as at a page change (the design). Test in Task 1.
- A Direct To outside FPL 0 (`getActiveFplIdx() === -1`): unchanged path, held by the existing test `shows no number for a Direct To waypoint outside the flight plan`.

---

### Task 1: Rebuild past the end of FPL 0

**Files:**
- Modify: `kln90b/pages/right/ActPage.tsx` (`tick`, `getExpectedActiveWaypoint` and its doc comment)
- Test: `test/render/pages/right/ActPage.test.ts` (describe `ACT page after a delete in front of the active last waypoint (#545)`)

**Interfaces:** none shared.

- [ ] **Step 1: Turn the pin into a test and add the scanned case**

Change `it.fails('shows the new number of the active last waypoint with the arrow (#545)'` to `it(`. Update the describe comment: it no longer says "Turns red once the bug is fixed"; it states the rule (4-10: the number is the position in FPL 0; the page follows an edit as after an insert). Add in the same describe:

```ts
it('shows the active waypoint when an edit leaves a page scanned to the second copy of the active waypoint past the end of FPL 0 (#545)', async () => {
    const {kaaa, abc, def} = dtWorld();
    const unit = await bootOnAct([kaaa, abc, def, abc], [kaaa, abc, def]); // the first ABC is active, waypoint 2
    await unit.panel.scan();
    await unit.panel.inner('R', 2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(Screen.read().rows('R')[0]).toBe('  4 ABC D V'); // Precondition: the second copy, without the arrow (#294)

    unit.props.memory.fplPage.flightplans[0].deleteLeg(2); // DEF
    await vi.advanceTimersByTimeAsync(3000);

    expect(Screen.read().rows('R')[0]).toBe('› 2 ABC D V');
});
```

(If `bootOnAct` is defined below this describe, it is a function declaration and hoisted; fine.)

- [ ] **Step 2: Run, expect both to fail**

Run: `npx vitest run --project render test/render/pages/right/ActPage.test.ts -t "#545"`
Expected: 2 failed (old number `3 KBBB` / `4 KBBB` still shown).

- [ ] **Step 3: Implement**

In `ActPagePage`, add `private isPastEndOfFpl0(): boolean`: true when `getActiveFplIdx() !== -1`, `this.activeIdx >= 0` and FPL 0 has no leg at `this.activeIdx`. In `tick`, in the branch with an expected waypoint, also rebuild on `getActiveFplIdx()` when `isPastEndOfFpl0()`. Remove the now-dead fallback in `getExpectedActiveWaypoint` only if it is dead; keep `null` meaning "no active waypoint". Extend the doc comment with #545 and why (the fallback matched the same waypoint, so the page kept a number FPL 0 no longer has).

- [ ] **Step 4: Run the file, then everything**

Run: `npx vitest run --project render test/render/pages/right/ActPage.test.ts` → all pass.
Run: `npx tsc --noEmit` → clean. Run: `npm test` → all pass.

- [ ] **Step 5: Commit**

```bash
git add kln90b/pages/right/ActPage.tsx test/render/pages/right/ActPage.test.ts docs/superpowers/specs/2026-11-29-act-past-end-design.md docs/superpowers/plans/2026-11-29-act-past-end.md
git commit -m "fixes #545 the ACT page of the active last waypoint follows its new number after a delete in front of it, and a page left past the end of FPL 0 shows the active waypoint"
```
