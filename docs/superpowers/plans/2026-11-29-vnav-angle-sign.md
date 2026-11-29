# NAV 4 VNAV angle sign (#515) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An angle typed on NAV 4 takes its sign from SEL/TO against IND/FR, NAV 4 shows `+` for climbs and 0.0, and
CAL 4 keeps its blank sign.

**Architecture:** `Vnav.setAngle` signs the typed size. The shared angle field becomes an abstract base with a NAV 4
and a CAL 4 subclass that differ in the positive sign character and in how an edit is signed.

**Tech Stack:** TypeScript, MSFS SDK FSComponent, Vitest (unit, render).

**Spec:** `docs/superpowers/specs/2026-11-29-vnav-angle-sign-design.md`

## Global Constraints

- Faithful emulation; cite the Pilot's Guide pages (5-7, 5-8, 5-12) and the trainer check (AVsoftech, 2026-11-29) in
  comments.
- No change to how `Vnav` arms, counts down, guides or ends a path. A programmed angle is never re-signed later.
- `target: es2017`; DOM changes only inside display ticks.
- One commit for the whole issue: `fixes #515 …`, with the spec, this plan, the tests and the trainer record in it.
- American English; no counts for things that grow.

## Review Focus

1. A computed angle that shows `0.0` but is slightly negative (`-0.04`) on NAV 4: shown `+0.0`, and a typed angle over
   it is still signed from the altitudes, not from the hidden minus. Test in Task 2.
2. NAV 4 without an altitude input (FR/TO labels): the sign uses `nav4FromAlt`. Test in Task 1.
3. A climb typed over dashes (computed climb of 10° or more): becomes positive and guides upward. Test in Task 2.
4. CAL 4 after the split: `#448` (an edit keeps the hidden sign) and the blank sign still hold, and it no longer shows
   `-0.0`. Existing tests plus one in Task 2.
5. The right-side NAV 4 uses the same field class; nothing extra, both `Nav4LeftPage` and `Nav4RightPage` construct it
   in the shared base.

---

### Task 1: `Vnav.setAngle` signs the typed angle

**Files:**
- Modify: `kln90b/services/Vnav.ts` (`setAngle`, about :112-120)
- Test: `test/unit/services/Vnav.test.ts` (new `describe('Vnav typed angle sign (#515)')` after the `#418` block)

**Interfaces:**
- Produces: `Vnav.setAngle(size: Degrees): void`: stores `SEL < from ? -|size| : |size|` with
  `from = sensors.in.airdata.getIndicatedAlt() ?? navState.nav4FromAlt`, then state Inactive and `armVnav()` as today.

- [ ] **Step 1: Write the failing tests** (use the existing `dct` helper; defaults SEL 1900, GS 160)

```ts
it('signs a typed angle negative when SEL is below IND (#515)', () => {
    const {vnav, nav} = dct({distToActive: 64.8, ind: 7500, offset: 2});
    vnav.setAngle(1.8);
    expect(nav.nav4VnavAngle).toBe(-1.8);
    expect(vnav.state).toBe(VnavState.Armed);
    expect(vnav.timeToVnav).toBeCloseTo(753.1, 0);
});
it('keeps a typed negative angle negative for a descent (#515)', () => { /* setAngle(-1.8) → -1.8 */ });
// 6000 / tan(2 deg) = 28.2775 NM; (64.8 - 28.2775) NM at 160 kt = 821.8 s
it('signs a typed angle positive when SEL is above IND (#515)', () => {
    const {vnav, nav} = dct({distToActive: 64.8, ind: 3000, sel: 9000});
    vnav.setAngle(-2.0);
    expect(nav.nav4VnavAngle).toBe(2.0);
    expect(vnav.state).toBe(VnavState.Armed);
    expect(vnav.timeToVnav).toBeCloseTo(821.8, 0);
});
it('signs a typed angle positive when SEL equals IND (trainer 2026-11-29, #515)', () => {
    // dct({distToActive: 64.8, ind: 1900}); setAngle(-1.5) → nav4VnavAngle 1.5
});
it('signs a typed angle from the FR altitude without an altitude input (5-7, #515)', () => {
    // dct({distToActive: 64.8, ind: null, fromAlt: 7500}); setAngle(1.8) → -1.8
});
// The issue: 3 NM to go at 7500 ft, computed angle about -14 deg; 3.0 typed is a descent that starts at once:
// 1900 + tan(3 deg) * 3 NM = 2855.3 ft
it('starts a descent typed over a steep computed angle (#515)', () => {
    // dct({distToActive: 3, ind: 7500}); setAngle(3.0) → -3.0, state Active, advisoryAltitude ≈ 2855.3
});
it('keeps the sign of a programmed angle when the aircraft crosses SEL (trainer 2026-11-29)', () => {
    // dct({distToActive: 64.8, ind: null, fromAlt: 7500, offset: 2}); setAngle(1.8) → -1.8, Armed;
    // nav.nav4FromAlt = 1000; vnav.tick(); → nav4VnavAngle still -1.8
});
```

- [ ] **Step 2: Run and see the sign tests fail**

Run: `npx vitest run test/unit/services/Vnav.test.ts`
Expected: the positive/negative sign tests FAIL (the angle is stored as given); the crossing test passes already
(it holds the "never re-signed" property).

- [ ] **Step 3: Implement the sign in `Vnav.setAngle`**, extracting a private `fromAltitude(): Feet` used by
  `getAngle`, `calcDistWithAngle` and `setAngle`. Comment: 5-7/5-8, trainer 2026-11-29, #515.

- [ ] **Step 4: Run** `npx vitest run test/unit/services/Vnav.test.ts` → all PASS.

### Task 2: NAV 4 and CAL 4 angle fields

**Files:**
- Modify: `kln90b/controls/selects/VnavFieldsets.tsx` (`VnavAngleFieldset`, :58-145)
- Modify: `kln90b/pages/left/Nav4Page.tsx:22,59`, `kln90b/pages/left/Cal4Page.tsx:14,33`
- Test: `test/render/pages/left/Nav4Vnav.test.ts`, `test/render/controls/selects/VnavFieldsets.test.ts`
- Modify: `docs/kln89-trainer-record.md` (a dated block 2026-11-29 for the AVsoftech check)

**Interfaces:**
- Consumes: `Vnav.setAngle(size)` from Task 1.
- Produces: `abstract class VnavAngleFieldset` with `protected abstract readonly positiveSign: string` and
  `protected abstract signEdit(size: Degrees): Degrees`; `class Nav4AngleFieldset` (`"+"`, returns `size`);
  `class Cal4AngleFieldset` (`" "`, returns `-size` when the held angle is below 0, #448). `setValue` shows `-` only
  when the rounded tenths are at least 1 and the angle is negative, otherwise `positiveSign`; dashes keep a blank sign.

- [ ] **Step 1: Write the failing render tests** in `Nav4Vnav.test.ts` (`bootAt` as defined there; set
  `nav4SelectedAltitude` after `bootAt` and before showing the page):

```ts
// atan(1500 ft / 62.8 NM) = +0.23 deg
it('shows a climb angle with a plus sign (trainer 2026-11-29, #515)', ...)        // SEL 9000 → row 5 'ANGLE:+0.2°'
// atan(-100 ft / 62.8 NM) = -0.015 deg rounds to 0.0
it('shows an angle that rounds to 0.0 as +0.0 (trainer 2026-11-29, #515)', ...)   // SEL 7400 → 'ANGLE:+0.0°'
// The issue: bootAt(6) dashes a 12.98 deg descent; cursorToAngle, inner 1 → 1.0 typed:
// nav4VnavAngle -1.0, row 5 'ANGLE:-1.0°', 1900 + tan(1 deg) * 4 NM = 2324 ft → row 0 'VNV 2300ft '
it('types a descent over a dashed angle as negative (#515)', ...)
// bootAt(6), SEL 15000 (7500 ft up over 4 NM, dashes); inner 3 → +3.0; climb starts at once:
// 15000 - tan(3 deg) * 4 NM = 13726 ft → row 0 'VNV13700ft ', row 5 'ANGLE:+3.0°'
it('types a climb over a dashed angle as positive (5-7, #515)', ...)
// SEL 7400 shows +0.0 (a hidden -0.015); inner 2 → -2.0, not +2.0
it('types a descent over an angle that shows +0.0 as negative (#515)', ...)
```

  In `VnavFieldsets.test.ts`: switch the two direct constructions (:258-276) to `Cal4AngleFieldset`, and add

```ts
it('shows a CAL 4 angle that rounds to 0.0 with a blank sign, not -0.0 (#515)', ...) // cal4Angle -0.04 → 'ANGLE: 0.0°'
```

- [ ] **Step 2: Run** `npx vitest run --project render test/render/pages/left/Nav4Vnav.test.ts test/render/controls/selects/VnavFieldsets.test.ts`
  → the new tests FAIL (blank instead of `+`, `-0.0`, positive typed descents); the file does not compile until the
  classes exist, which is the expected failure for the switched constructions.

- [ ] **Step 3: Implement** the base and the two subclasses; NAV 4 constructs `Nav4AngleFieldset`, CAL 4
  `Cal4AngleFieldset`. The NAV 4 callback passes the unsigned size; `Vnav.setAngle` signs it and the page's `redraw`
  shows the stored angle. Keep the #314/#448 comments with the code they describe; add 5-12 (blank) and trainer
  2026-11-29 (`+`) comments.

- [ ] **Step 4: Add the trainer record block** to `docs/kln89-trainer-record.md`: AVsoftech KLN 90B trainer
  (unreliable), 2026-11-29: the typed NAV 4 angle takes its sign from the altitude difference (`+` climb, `-` descent),
  0.0 shows `+0.0`, a programmed angle kept its value and sign when the aircraft crossed SEL far from the start (#515).

- [ ] **Step 5: Verify everything**

Run: `npx tsc --noEmit` → clean. `npm test` → all green. `npm run build` → succeeds (the usual circular-dependency and
Sass warnings only).

- [ ] **Step 6: Commit** (spec, plan, code, tests, record together)

```bash
git add docs/superpowers/specs/2026-11-29-vnav-angle-sign-design.md docs/superpowers/plans/2026-11-29-vnav-angle-sign.md \
  kln90b/services/Vnav.ts kln90b/controls/selects/VnavFieldsets.tsx kln90b/pages/left/Nav4Page.tsx \
  kln90b/pages/left/Cal4Page.tsx test/unit/services/Vnav.test.ts test/render/pages/left/Nav4Vnav.test.ts \
  test/render/controls/selects/VnavFieldsets.test.ts docs/kln89-trainer-record.md
git commit -m "fixes #515 a typed NAV 4 angle takes its sign from SEL against IND, and NAV 4 shows + for climbs and 0.0"
```
