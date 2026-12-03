# APT 7 parked nearest rank (#535) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With the cursor parked on a nearest rank, APT 7 follows the new nearest airport in its identifier, active
arrow, page count, procedure type and list.

**Architecture:** `WaypointPage.tick` routes the parked-rank change through a new protected hook that defaults to
`changeFacility`. `Apt7ProcedurePage` overrides the hook to call the parent's `changeFacility`, which refreshes the
parent and calls `changeAirport` (#486) back on the procedure page.

**Tech Stack:** TypeScript, MSFS Avionics Framework, Vitest render stage.

**Spec:** `docs/superpowers/specs/2026-11-29-apt7-parked-nearest-design.md`

> **Executed 2026-11-29 with changes:** the STARs-only test of Step 1 became a SIDs-only test from the STAR page (the
> inner knob lands on the STAR page, so a STARs-only target cannot tell the procedure type apart). After the final
> review, tests for the SID-to-STAR direction, an airport with both kinds, one with neither, and the active arrow were
> added. The spec records the tests as built.

## Global Constraints

- `target: es2017`; no newer runtime features.
- One commit, `fixes #535 …`, with the test, the code, the spec and this plan.
- Keep the 3-24 and #268 references in the comments.

## Review Focus

- The new nearest airport has STARs only while the old one has a SID and a STAR: the page count drops to one and the
  list is `SELECT STAR` (test in Task 1).
- The cursor stays on `nr 1` after the change, so the follow keeps going (test in Task 1).
- The identifier selector's own callback (typing an identifier) still works: covered by the existing #486 tests.

---

### Task 1: Route the parked-rank follow through the parent on APT 7

**Files:**
- Modify: `kln90b/pages/right/WaypointPage.tsx` (the `tick` around lines 140-157)
- Modify: `kln90b/pages/right/Apt7Page.tsx` (`Apt7ProcedurePage`, around lines 573-660)
- Test: `test/render/pages/right/Apt7Page.test.ts` (the #535 pin around line 1652)

**Interfaces:**
- Produces: `protected followNearest(fac: NearestWpt<T>): void` on `WaypointPage<T>`, default body
  `this.changeFacility(fac)`. `Apt7ProcedurePage` overrides it with `this.props.changeFacility(fac)`; keep the
  `changeFacility` callback in `Apt7ProcedurePageProps` (store the props or the callback on the instance as needed).

- [ ] **Step 1: Turn the pin into a test and add the STAR-only case**

Change `it.fails('follows the nearest airport while the cursor is parked on nr 1 (3-24, #535)'` to `it(`, and add after
its last expectation:

```ts
expect(unit.panel.focused('R').text).toBe('nr 1');
```

Add a second test in the same `describe`:

```ts
it('follows a nearest airport with STARs only, with one page and the STAR list (3-24, #535)', async () => {
    // KBBB has a SID and a STAR (APT+7), KCCC a STAR only
    // same flow as the test above: MSG, ENT, APT 7, CRSR, cursorTo nr 1, then latitude 47.59 and NEAREST_SEARCH_WAIT_MS
    expect(Screen.read().status().right).toBe('APT 7');
    expect(rows('R').slice(0, 3)).toEqual([' KCCC  nr 1', 'SELECT STAR', ' 1 CCC2']);
});
```

KBBB: `withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)], arrivals: [star('BBB2', {common:
[Leg.IF(enraa), Leg.TF(depaa)]})]})`; before the move, expect `status().right` `'APT+7'`. KCCC: arrivals `star('CCC2', …)`
only.

- [ ] **Step 2: Run them and see both fail**

Run: `npx vitest run test/render/pages/right/Apt7Page.test.ts -t "#535"`
Expected: both FAIL on the identifier row (`' KBBB  nr 1'`).

- [ ] **Step 3: Add `followNearest` to `WaypointPage` and call it from `tick` in place of `this.changeFacility(newFacility)`**

- [ ] **Step 4: Override `followNearest` in `Apt7ProcedurePage` to call the parent's `changeFacility`**

Comment: the parent refreshes its SID/STAR pages and calls `changeAirport` on this page (#535, 3-24).

- [ ] **Step 5: Run the APT 7 tests, the type check and the full suite**

Run: `npx vitest run test/render/pages/right/Apt7Page.test.ts`, then `npx tsc --noEmit`, then `npm test`
Expected: all green, tsc clean.

- [ ] **Step 6: Commit**

```bash
git add kln90b/pages/right/WaypointPage.tsx kln90b/pages/right/Apt7Page.tsx test/render/pages/right/Apt7Page.test.ts docs/superpowers/specs/2026-11-29-apt7-parked-nearest-design.md docs/superpowers/plans/2026-11-29-apt7-parked-nearest.md
git commit -m "fixes #535 APT 7 with the cursor parked on a nearest rank follows the new airport in the identifier and the page count"
```
