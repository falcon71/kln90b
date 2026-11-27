# Altitude Alert Arming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The altitude alert stays silent while SEL is 0, keeps its state in `VolatileMemory` (reset at power-on), and starts over after ALERT OFF while a lost altitude input keeps its progress.

**Architecture:** `AltAlert` (1 Hz `CalcTickable`) becomes stateless; its state machine reads and writes two new `NavPageState` fields. The early returns of `tick()` are split: not installed (nothing), ALERT OFF (reset to ARMED), no altitude input (keep).

**Tech Stack:** TypeScript (es2017), Vitest (unit and render stages).

**Spec:** `docs/superpowers/specs/2026-11-27-alt-alert-arming-design.md`

## Global Constraints

- One commit per issue: `fixes #518 …` (Task 1), then `fixes #519 …` (Task 2), each with its tests and doc change. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Keep manual references (3-55..3-57) in comments; no manual text copied.
- No new import cycle: the enum lives in `kln90b/data/VolatileMemory.ts`, `AltAlert.ts` imports it from there.
- No change to the 1000 ft window, the 100 ft rounding, WARN, the tones, the user settings, or the power-on reset of SEL.

## Review Focus

- The pilot sets SEL back to 0 in flight to silence the alert, after "reached": expect no tones at all afterwards (Task 1 test).
- ALERT OFF while the altitude input is also missing: the reset still happens (Task 2 test).
- A power-on with the stored alert state REACHED: the state is ARMED again, independent of SEL (Task 1 guard test).
- The existing characterization "three tones at once when switched on within 1000 ft of SEL" must stay green unchanged (Task 2 run).
- A lost input after "reached" at SEL, input returns at SEL: no repeated two tones (Task 2 test).

---

### Task 1: State into VolatileMemory, SEL 0 is none (#518)

**Files:**
- Modify: `kln90b/data/VolatileMemory.ts` (enum, two `NavPageState` fields beside `nav4SelectedAltitude`, power-on reset beside `nav4SelectedAltitude = 0`)
- Modify: `kln90b/services/AltAlert.ts`
- Modify: `docs/architecture.md:1243` (one clause: the alert's state is in `memory.navPage`, SEL 0 means none, #518)
- Test: `test/unit/services/AltAlert.test.ts`, `test/render/data/VolatileMemory.test.ts`

**Interfaces:**
- Produces: `export enum AltAlertState { ARMED, REACHING, REACHED }` in `VolatileMemory.ts`; `NavPageState.altAlertState: AltAlertState = AltAlertState.ARMED`; `NavPageState.altAlertArmedSel: Feet = 0` (the SEL the state belongs to).

- [ ] **Step 1: Extend the unit rig and write the failing tests**

The rig's fake memory becomes `{navPage: {nav4SelectedAltitude: opts.sel, altAlertState: AltAlertState.ARMED, altAlertArmedSel: 0}}`. Add:

```ts
// #518: SEL 0 is "none". The power-on resets SEL to 0 while ALERT ON is kept (#192, #259)
it('stays silent with SEL 0 near 0 ft (#518)', () => {
    const r = rig({sel: 0});
    r.at(0); r.at(500); r.at(900);
    expect(r.tones).toEqual([]);
});
it('arms normally once a SEL is entered after SEL 0 (#518)', () => {
    const r = rig({sel: 0});
    r.at(500);
    r.memory.navPage.nav4SelectedAltitude = 1500;
    r.at(500);
    r.at(1500);
    expect(r.tones).toEqual([3, 2]);
});
it('goes silent when SEL is set to 0 after reaching SEL (#518)', () => {
    const r = rig({sel: 500});
    r.at(500);
    expect(r.tones).toEqual([2]);
    r.memory.navPage.nav4SelectedAltitude = 0;
    r.at(500); r.at(0); r.at(1500);
    expect(r.tones).toEqual([2]);
});
```

In `VolatileMemory.test.ts`, the test "puts the page state back to its defaults at the power-on" seeds `m.navPage.altAlertState = AltAlertState.REACHED; m.navPage.altAlertArmedSel = 5000;` and expects `ARMED` and `0` after `cycle(unit)`.

- [ ] **Step 2: Run, expect the three #518 tests and the guard test to fail**

Run: `npx vitest run test/unit/services/AltAlert.test.ts test/render/data/VolatileMemory.test.ts`
Expected: FAIL (tones `[3]`/`[2]` for SEL 0; the guard keeps REACHED).

- [ ] **Step 3: Implement**

Add the enum and fields; reset both in the power-on handler with a `//#518` comment. In `AltAlert`, drop the private `state`/`selectedAltitude`, read and write `memory.navPage.altAlertState`/`altAlertArmedSel`; after the SEL-change resync, `return` while `altAlertArmedSel === 0` (comment: #518, 0 means no altitude selected). Keep the early-return condition unchanged in this task.

- [ ] **Step 4: Run the two files and `npx tsc --noEmit`; expect PASS and a clean type check**

- [ ] **Step 5: Commit** `fixes #518 the altitude alert stays silent while SEL is 0, and its state is reset at power-on`

### Task 2: ALERT OFF starts over, a lost input keeps the state (#519)

**Files:**
- Modify: `kln90b/services/AltAlert.ts` (`tick()` early returns)
- Modify: `docs/architecture.md:1243` (one clause: ALERT OFF resets to armed, a lost input keeps the state, #519)
- Test: `test/unit/services/AltAlert.test.ts`

**Interfaces:**
- Consumes: `AltAlertState`, `navPage.altAlertState`, `navPage.altAlertArmedSel` from Task 1.

- [ ] **Step 1: Write the failing tests**

```ts
// #519: ALERT OFF forgets the progress; switching on again is like a new SEL
it('gives no deviation tones when ALERT is switched on again away from SEL (#519)', () => {
    const r = rig({sel: 5000});
    r.at(4000); r.at(5000);
    r.userSettings.getSetting('altAlertEnabled').set(false);
    r.at(8000);
    r.userSettings.getSetting('altAlertEnabled').set(true);
    r.at(8000);
    expect(r.tones).toEqual([3, 2]);
    r.at(6000); r.at(5000);
    expect(r.tones).toEqual([3, 2, 3, 2]);
});
it('starts over after ALERT OFF also without an altitude input (#519)', () => {
    const r = rig({sel: 5000});
    r.at(4000); r.at(5000);
    r.userSettings.getSetting('altAlertEnabled').set(false);
    r.at(null);
    r.userSettings.getSetting('altAlertEnabled').set(true);
    r.at(8000);
    expect(r.tones).toEqual([3, 2]);
});
// #519: a lost input keeps the progress, deliberately unlike the issue's suggestion
it('gives the deviation tones when the input returns off SEL after a loss (#519)', () => {
    const r = rig({sel: 5000, warn: 300});
    r.at(4000); r.at(5000);
    r.at(null); r.at(null);
    r.at(5500);
    expect(r.tones).toEqual([3, 2, 4]);
});
it('stays silent when the input returns at SEL after a loss (#519)', () => {
    const r = rig({sel: 5000});
    r.at(4000); r.at(5000);
    r.at(null);
    r.at(5000);
    expect(r.tones).toEqual([3, 2]);
});
```

- [ ] **Step 2: Run, expect the first two to fail** (`[3, 2, 4]`); the input-loss pair already passes and pins the kept behavior.

Run: `npx vitest run test/unit/services/AltAlert.test.ts`

- [ ] **Step 3: Implement** in `tick()`: return when not installed; when ALERT is off, set `altAlertState = ARMED` and return (comment #519); then return on `indicatedAlt === null` without touching the state (comment: a lost input keeps the progress, #519).

- [ ] **Step 4: Run `npm test` and `npx tsc --noEmit`; expect all green**

- [ ] **Step 5: Commit** `fixes #519 switching the altitude alert on again starts armed, a lost altitude input keeps its state`
