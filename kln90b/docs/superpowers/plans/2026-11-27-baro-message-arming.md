# PRESS ALT TO SET BARO once per arming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `PRESS ALT TO SET BARO` is raised only on the change from an en route mode into an arm mode (#513).

**Architecture:** One condition in `PressAltToSetBaroMessage.isConditionValid()`: the reset of `altShown` additionally
requires `lastMode` to be `ENR_LEG` or `ENR_OBS`.

**Tech Stack:** TypeScript, Vitest (unit stage).

**Spec:** `docs/superpowers/specs/2026-11-27-baro-message-arming-design.md`

## Global Constraints

- Keep the manual reference `6-8, B-3` on the changed code and tests; cite `#513` in the new tests' names.
- One commit for the fix: `fixes #513 …`, code and tests together.

## Review Focus

- Disarm to en route and re-arm must ask again (covered by the third test).
- `ENR_OBS` → `ARM_OBS` must still ask (the existing test `shows when the approach arms in OBS` holds it).
- Air data suppression is untouched (existing #174/#360 tests).

---

### Task 1: Reset only on arming from en route

**Files:**
- Modify: `kln90b/data/PersistentMessages.ts:465-471`
- Test: `test/unit/data/PersistentMessages.test.ts` (the `PRESS ALT TO SET BARO (6-8, B-3)` describe block)

- [ ] **Step 1: Write the failing tests** (helpers `quietWorld`, `harness`, `pageOf` as in the block)

```ts
// 6-8, B-3: the message comes with the arming; changes within the approach modes are no new arming (#513)
function answeredAtArming() {
    const w = quietWorld();
    const h = harness(w);
    h.tick();
    w.navmode = NavMode.ARM_LEG;
    h.tick();
    w.left = pageOf(AltPage);
    h.tick();
    w.left = pageOf(Nav2Page);
    expect(h.tick()).toEqual([]);
    return {w, h};
}

it('does not come back between ARM-LEG and ARM-OBS (6-8, B-3) (#513)', () => {
    const {w, h} = answeredAtArming();
    w.navmode = NavMode.ARM_OBS;
    expect(h.tick()).toEqual([]);
    w.navmode = NavMode.ARM_LEG;
    expect(h.tick()).toEqual([]);
});

it('does not come back from APR-LEG to ARM-LEG (6-8, B-3) (#513)', () => {
    const {w, h} = answeredAtArming();
    w.navmode = NavMode.APR_LEG;
    expect(h.tick()).toEqual([]);
    w.navmode = NavMode.ARM_LEG;
    expect(h.tick()).toEqual([]);
});

it('comes back at a re-arming after en route (6-8, B-3) (#513)', () => {
    const {w, h} = answeredAtArming();
    w.navmode = NavMode.ENR_LEG;
    expect(h.tick()).toEqual([]);
    w.navmode = NavMode.ARM_LEG;
    expect(h.tick()).toEqual(['PRESS ALT TO SET BARO']);
});
```

- [ ] **Step 2: Run** `npx vitest run test/unit/data/PersistentMessages.test.ts`. Expected: the first two new tests
  FAIL (message posted), the third PASSES.

- [ ] **Step 3: Implement** in `PressAltToSetBaroMessage.isConditionValid()`: reset `altShown` only when the new mode is
  `ARM_OBS`/`ARM_LEG` and `this.lastMode` is `ENR_LEG`/`ENR_OBS`. Comment with `6-8, B-3` and `#513`.

- [ ] **Step 4: Run** the file again: all PASS. Then `npm test`, `npx tsc --noEmit`, `npm run build`: all clean.

- [ ] **Step 5: Commit**

```bash
git add kln90b/data/PersistentMessages.ts test/unit/data/PersistentMessages.test.ts docs/superpowers/plans/2026-11-27-baro-message-arming.md
git commit -m "fixes #513 PRESS ALT TO SET BARO is posted only at an arming from en route"
```
