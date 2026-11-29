# SET 1 live position Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SET 1 shows the live GPS position until the pilot edits it. Ground speed and heading are page values that are
set at power-on and kept until the next power-on, and they never reach the GPS (#521).

**Architecture:** `Set1Page` refreshes latitude and longitude from `gps.coords` in its display tick unless updating is
held, and it shows CONFIRM? by rule. GS and heading move from the GPS into a new `VolatileMemory.set1Page` state, which
the power-on reset fills. The take-home dead reckoning that flew those values is removed from `Gps.ts`.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent), Vitest render stage (happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-29-set1-live-position-design.md`

## Global Constraints

- One commit for the whole fix, `fixes #521 <description>`, with its tests and the spec/plan docs (CLAUDE.md: one commit per issue).
- `target: es2017`; no new import cycles (the build prints the cycle list: compare it before and after).
- Cite sources in comments: the video https://www.youtube.com/watch?v=8esFTk7Noj8, the KLN 89 trainer (2026-11-29), 3-18/3-19.
- Public contract unchanged: the panel.xml take-home option stays and keeps parsing.
- American English; no counts for things that grow.

## Review Focus

1. **The fix arrives while CONFIRM? holds the cursor and nothing has changed.** The button hides, and the cursor must
   not stay on a hidden field. Test in Task 2.
2. **A waypoint awaiting approval (right page shown) counts as an entered editor.** The position must not jump under
   the pending waypoint. Test in Task 2.
3. **CLR out of an editor without a change** releases the hold, and the position follows again. Test in Task 2.
4. **The magnetic variation changes after power-on.** The stored heading does not move. Test in Task 1.
5. **CONFIRM? after a fix with a changed GS only** leaves `gps.groundspeed`/`gps.trackTrue` untouched and releases the
   hold. Test in Task 2.

---

### Task 1: GS and heading in VolatileMemory, set at power-on

**Files:**
- Create: `kln90b/data/navdata/MagvarCoverage.ts`
- Modify: `kln90b/data/navdata/KLNMagvar.ts` (use the new function in place of the private `isInCoverage`)
- Modify: `kln90b/data/VolatileMemory.ts` (new state, set in `reset` after the `userMagvar` handling)
- Modify: `kln90b/pages/left/Set1Page.tsx` (read and write GS/heading through memory; CONFIRM? stops writing GPS speed/track)
- Modify: `kln90b/Gps.ts:616-619` (remove the take-home dead reckoning; keep the rest of the take-home branch)
- Test: `test/render/pages/left/Set1Page.test.ts`

**Interfaces:**
- Produces: `export function isInMagvarCoverage(lat: number): boolean` (N 74 / S 60 inclusive, as today), in a module with no imports.
- Produces: `export type Set1PageState = { groundspeed: Knots, headingMag: Degrees }` and
  `public readonly set1Page: Set1PageState` on `VolatileMemory`.
- In `reset` on every power-on: `groundspeed = 0`, `headingMag = MagVar.trueToMagnetic(0, v)`, where
  `v = isInMagvarCoverage(gps.coords.lat) ? MagVar.get(gps.coords) : navPage.userMagvar`. Do it after the `longInterruption`
  branch has reset `userMagvar`. `navmode` is ENR_LEG at power-on, so the OBS clause of `isMagvarValid` does not apply.

- [ ] **Step 1: Write the failing tests** (new `describe('SET 1 ground speed and heading (#521)')`)
  - `'offers 0 KT and the heading 0° true as magnetic after a power-on (checked in the KLN 89 trainer, 2026-11-29, #521)'`:
    boot with `magvar: 10`, so the world is 10° E. Fly the aircraft at 120 kt on true 090 (`moveAircraft`). `selectPage('L', 'SET 1')`.
    Expect row 4 to be `'  0 KT 350°'`.
  - `'keeps the power-on heading when the variation changes (#521)'`: as above, then set `unit.env.magvar = () => 20`,
    advance 2 s, and reselect SET 1. Expect row 4 to still end in `'350°'`.
  - `'keeps a confirmed ground speed and heading over a page change and forgets them at a power cycle (#521)'`: enter
    track 270 (the existing knob sequence in `'keeps a track entered with the knobs after CONFIRM?'`), CONFIRM?, then
    SET 2 / SET 1. Expect `'270°'`. Then `powerCycle({offSeconds: 1})`, `approveSelfTest()`, SET 1. Expect `'  0 KT 000°'`
    (the world has no variation).
  - `'leaves the GPS ground speed and track alone at CONFIRM? (#521)'`: use the cold unit from `coldOnSet1` (no fix, so
    CONFIRM? is visible). Enter track 270, then CONFIRM?. Expect `gps.trackTrue` and `gps.groundspeed` unchanged from
    before the CONFIRM? (read them before).
  - Rewrite the tests that expected the live track: `'shows the track of a moving aircraft as a magnetic track'` becomes
    the first test above (delete it). In `describe('SET 1 heading with a magnetic variation')` the offered heading is now
    350. Their `confirmSet1AndReselect` needs CONFIRM? visible, so the offered-heading test enters 350 again (a change)
    before confirming, and the entered-heading test keeps its entered 270. Both still assert the number comes back
    unchanged (#309).
- [ ] **Step 2: Run them and see the new ones fail.** Run `npx vitest run --project render test/render/pages/left/Set1Page.test.ts`.
  Expected: the new tests FAIL (the row shows the live track or 120 KT).
- [ ] **Step 3: Implement.** Add the coverage module, the memory state and the power-on values. In `Set1Page` the
  constructor takes GS/heading from `props.memory.set1Page`, and `confirmPosition` writes them back there, no longer
  setting `gps.groundspeed`/`gps.trackTrue`. Remove the take-home `coords.offset` lines. In their place, add a comment
  that take-home mode is unsupported and does not fly the SET 1 values (#521).
- [ ] **Step 4: Run the file again.** Expected: PASS. Then `npx tsc --noEmit`, which must be clean.

### Task 2: Live position, the hold rule and CONFIRM? visibility

**Files:**
- Modify: `kln90b/pages/left/Set1Page.tsx`
- Test: `test/render/pages/left/Set1Page.test.ts`

**Interfaces:**
- Consumes: `CursorController.hasEnteredField(): boolean`, `WaypointEditor.isWaitingForConfirmation(): boolean`,
  `Button.setVisible(visible: boolean)`, `CursorController.focusField(field)`, `gps.isValid()`.
- Page state: `private changed = false`. It is set by every enter callback (`setWpt` with a waypoint, `setLat`,
  `setLon`, `setGroundspeed`, `setTrack`) and cleared by `confirmPosition`.
- `tick(blink)` override, before `super.tick`:
  - `held = changed || cursorController.hasEnteredField() || wpt.isWaitingForConfirmation()`. When not held, set
    `this.lat/lon` from `gps.coords` and `setValue` both editors.
  - `confirm.setVisible(!gps.isValid() || changed)`.
  - If the button just hid while focused, `focusField(wpt)`.

- [ ] **Step 1: Write the failing tests** (new `describe('SET 1 follows the position (#521)')`). Use `onSet1()` (valid
  fix). The aircraft moves to `{lat: 47.6, lon: 11.25}` with `moveAircraft(..., {groundspeedKt: 0})` and settles about 2 s:
  - `'follows the aircraft with the cursor off (#521)'`: expect row 2 to be `"N 47°36.00'"`.
  - `'follows the aircraft with the cursor on but no editor entered (KLN 89 trainer, 2026-11-29, #521)'`: cursor on over
    WPT, move. Expect `"N 47°36.00'"`.
  - `'holds the position while an editor is entered (#521)'`: cursor on, `cursorTo('L', '  0')` (the GS field), `inner('L', 1)`
    to enter the editor, move. Expect `"N 47°30.00'"`.
  - `'follows again after CLR out of an editor without a change (#521)'`: as above, then `clr()`, move again to 47.7.
    Expect `"N 47°42.00'"`.
  - `'holds the position under a waypoint that awaits approval (#521)'`: enterIdent KAAA, one `ent()` (APT 1 shows), move.
    Expect `"N 47°30.00'"`.
  - `'holds a changed position with the cursor off until CONFIRM?, and a page change discards it (#521)'`: enter latitude
    46N (`enterLatitude46N`), cursor off, move. Expect `"N 46°00.00'"`. Then SET 2 / SET 1. Expect `"N 47°36.00'"`.
  - `'hides CONFIRM? with a fix until a value changes (video 8esFTk7Noj8, #521)'`: row 5 is `'           '` with the
    cursor off. Enter GS 5 (cursor on, GS field, `inner` to enter, then `ent()`). Row 5 is `'CONFIRM?   '`. CONFIRM? ENT.
    Row 5 is blank again, and `gps.groundspeed` is not 5.
  - `'shows CONFIRM? without a fix (video 8esFTk7Noj8, #521)'`: `coldOnSet1()`. Row 5 is `'CONFIRM?   '`.
  - `'moves the cursor to WPT when the fix hides a focused CONFIRM? (#521)'`: `coldOnSet1()`, cursor on, `cursorTo('L', 'CONFIRM?')`,
    `settle(unit)`. Expect `unit.panel.focused('L').row` to be 1 and the CONFIRM? row blank.
  - Update the characterization snapshot `'shows the present position with the cursor off'`: its last row is now blank
    (fix present).
- [ ] **Step 2: Run them and see them fail.** Same command. Expected: the follow, hold and visibility tests FAIL.
- [ ] **Step 3: Implement the tick and the `changed` flag as in Interfaces.** Replace the comment on `confirm` (the old
  "always visible" note) with the video citation and the rule.
- [ ] **Step 4: Run the whole suite.** `npm test`: all green, except failures that already fail on `master` (compare
  with `master` if any). `npx tsc --noEmit` is clean. `npm run build` adds no new circular dependency.
- [ ] **Step 5: Commit.**

```bash
git add kln90b test docs/superpowers
git commit -m "fixes #521 SET 1 follows the live position until the pilot edits it; ground speed and heading are page values set at power-on"
```
