# Entered fuel on board counted down and kept (#530) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With `FOBTransmitted` false, the FOB entered on OTH 5 goes down by every rise of the received fuel used, survives power cycles and sim restarts, and the impossible fuel configuration is reported on the panel.xml error page.

**Architecture:** `FuelComputer` (in `kln90b/Sensors.ts`) gets the user settings, keeps the last fuel-used sample, and subtracts each rise from the FOB in its 1 Hz tick; a fall only replaces the sample. FOB and sample are two new user settings, written on an entry, on a fall, when the FOB crosses a whole unit, and at power-off; power-on restores them. The parser adds one problem line for the invalid combination.

**Tech Stack:** TypeScript, MSFS Avionics Framework user settings (auto-saved on every change), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-25-fob-countdown-design.md`

## Global Constraints

- Work on branch `fix-530-fob-countdown`. The whole fix is **one** commit `fixes #530 …`, with its tests and doc changes (CLAUDE.md "One commit per issue"). No commit per task.
- OTH 8 and every path with `FOBTransmitted` true stay unchanged.
- New user-setting keys with defaults; never repurpose an existing key (persisted user data contract).
- The invalid configuration is reported, never corrected: both keys keep their configured values.
- Settings auto-save on every `set`, so the FOB setting is not written every tick (tick cost, CLAUDE.md).
- `target: es2017`; American English; cite manual pages in comments, never copy manual text.

## Review Focus

1. A twin where one engine restarts: the total fuel used falls; the FOB must not rise (covered by the fall test, which uses the total).
2. A FOB entered while the RS-232 input has failed: the field is editable and the entry is kept; the gap's fuel is subtracted once the input returns (failure-gap test).
3. Power-on after the user memory was lost (#461, settings wiped to defaults): the FOB comes back as 0, not the old in-memory value (restore-from-settings test).
4. Many knob steps on OTH 5: each step stores the setting; a later power cycle shows the last entered value (render test).
5. A fresh install (no sample stored): the first tick takes the sample and subtracts nothing (first-sample test).

---

### Task 1: Report the impossible fuel configuration and document both keys

**Files:**
- Modify: `kln90b/settings/KLN90BPlaneSettings.ts` (after the annunciator checks, ~line 282)
- Modify: `cfg/panel.xml:22-23`
- Test: `test/unit/settings/KLN90BPlaneSettings.test.ts` (in `describe('invalid values (#145)')`)

**Interfaces:**
- Produces: problem line, exact text:
  `Input.FuelComputer.FuelUsedTransmitted: a fuel computer that sends no fuel on board (FOBTransmitted false) sends format D, which always carries the fuel used. The entered fuel on board is not counted down.`

- [ ] **Step 1: Write the failing tests**

```ts
it('reports a fuel computer that sends neither fuel on board nor fuel used, and keeps both values (#530)', () => {
    const {settings, problems} = parseWithProblems(kln('<Input><FuelComputer><IsInterfaced>true</IsInterfaced>'
        + '<FOBTransmitted>false</FOBTransmitted><FuelUsedTransmitted>false</FuelUsedTransmitted></FuelComputer></Input>'));
    const expected = withField('input.fuelComputer.isInterfaced', true);
    expected.input.fuelComputer.fobTransmitted = false;
    expected.input.fuelComputer.fuelUsedTransmitted = false;
    expect(settings).toEqual(expected);
    expect(problems).toEqual(['<the exact line above>']);
});

it('accepts a Shadin without fuel on board and an ARNAV without fuel used (#530)', () => {
    // FOBTransmitted false alone, and FuelUsedTransmitted false alone: both → problems toEqual([])
});

it('does not report the combination without a fuel computer (#530)', () => {
    // IsInterfaced false (absent) with both false → problems toEqual([])
});
```

- [ ] **Step 2: Run** `npx vitest run test/unit/settings/KLN90BPlaneSettings.test.ts` — expected: the first test FAILS (no problem line), the other two pass.

- [ ] **Step 3: Implement** the check in `parsePlaneSettings`: when `isInterfaced && !fobTransmitted && !fuelUsedTransmitted`, push the line; change no value. Comment: Installation manual A-13 (format D asterisks bytes 3-9) and A-11 (bytes 31-36 fuel used, inherited by D), #530.

- [ ] **Step 4: Update the `cfg/panel.xml` comments** of `FOBTransmitted` and `FuelUsedTransmitted`: false FOB = a Shadin fuel computer without a fuel flow display, the pilot enters the FOB on OTH 5 and the unit counts it down by the fuel used; false fuel used = an ARNAV, which sends no fuel used; never both false. Keep the values (`true`) as they are.

- [ ] **Step 5: Run** the same file — expected: all PASS, including `records no problem for the sample cfg/panel.xml`.

---

### Task 2: Count the entered FOB down and keep it

**Files:**
- Modify: `kln90b/settings/KLN90BUserSettings.ts` (type ~line 124, definitions after `othReserve` ~line 388)
- Modify: `kln90b/Sensors.ts` (`FuelComputer` lines 58-219; `SensorsIn` constructor line 336 and `reset` line 405; `Sensors` powerEvent handler line 1043)
- Modify: `kln90b/pages/left/Oth5Page.tsx` (`FuelOnBoardSelect.innerLeft/innerRight`, lines 133-140)
- Modify: `docs/architecture.md:252-257` (one sentence on the countdown and the two settings)
- Test: `test/unit/Sensors.test.ts` (new `describe`), `test/render/pages/left/Oth5Page.test.ts` (one test)

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces:
  - User settings `fuelOnBoard: number` (default `0`) and `fuelUsedSample: number` (default `-1` = no sample yet), each with a comment citing #530 and 5-40.
  - `new FuelComputer(options: KLN90PlaneSettings, interconnect: Interconnect, userSettings: KLN90BUserSettings)`
  - `FuelComputer.enterFob(fob: number): void` — sets the FOB (clamped 0..99999) and writes both settings.
  - Settings are also written on a fall of the fuel used (rare), so a power cycle right after a reset does not
    re-subtract from a stale sample. This write is the planner's addition to the spec's list.
  - `FuelComputer.reset(evt: PowerEventData): void` — power-off writes both settings; power-on reads both back (with `FOBTransmitted` false only). `SensorsIn.reset(evt)` and the `Sensors` handler pass the event on.

- [ ] **Step 1: Write the failing unit tests** in `test/unit/Sensors.test.ts`, `describe('FuelComputer, an entered fuel on board (#530)')`. Build with `panelXml(fuelComputer({unit: 'LB', fob: false}))`, `NUMBER OF ENGINES` 1, a `new KLN90BUserSettings(new EventBus())`, and an `Interconnect(settings, failures)` whose `isInputFailed` returns a test-controlled flag. Feed `GENERAL ENG FUEL USED SINCE START:1` in pounds. Each test enters the FOB with `enterFob`.

| test | sequence (fuel used → tick) | expected `fob` |
|---|---|---|
| takes the first sample without subtracting | enter 500; used 40, tick | 500 |
| counts down by the rise of the fuel used | enter 500; used 0 tick; used 30 tick | 470 |
| ignores a fall and counts on from it | used 30 tick; enter 500; used 0 tick; used 10 tick | 490 |
| counts the fuel burned during a failed input once it returns | used 0 tick; enter 500; fail; used 20 tick (fob still 500, not null); repair; tick | 480 |
| stops at 0 | enter 10; used 0 tick; used 25 tick | 0 |
| does not count down without fuel used | panel `fob: false, fuelUsed: false`; enter 500; used 0 tick; used 30 tick | 500 |
| keeps FOB and sample over a power cycle | enter 500; used 0 tick; `reset({isPowered:false,…})`; used 50; `reset({isPowered:true,…})`; fob 500; tick | 450 |
| restores from the settings at power-on | enter 500; set `fuelOnBoard` to 0 and `fuelUsedSample` to -1 (as a memory wipe leaves them); power-on reset | 0 |
| a new FuelComputer restores the stored FOB (sim restart) | enter 500; used 0 tick; power-off reset; new FuelComputer on the same settings | 500 |
| writes the FOB setting only when it crosses a whole unit | enter 500; used 0 tick; used 0.4 tick → setting `fuelOnBoard` ≈ 499.6 (crossed 500→499); used 0.8 tick → setting still ≈ 499.6 (fob 499.2); used 1.1 tick → setting ≈ 498.9 | — |
| leaves a transmitted FOB alone | panel `fob: true`; EX1 300 lb; used 0 tick; used 30 tick | 300 |

- [ ] **Step 2: Run** `npx vitest run test/unit/Sensors.test.ts` — expected: the new tests FAIL (constructor and `enterFob` missing); the existing unit-conversion tests still compile after their `FuelComputer` call gets the settings argument.

- [ ] **Step 3: Implement** in `FuelComputer`:
  - With `FOBTransmitted` false, the constructor loads FOB and sample from the settings (`-1` → `null` sample).
  - At the end of `tick()` (after the receiving branch, also reached with a valid total), when `!fobTransmitted`, `fuelUsedTransmitted` and `getTotalFuelUsed()` is not null: rise → subtract, clamp at 0; fall → only replace the sample and write the settings; the sample is updated in both cases. Write the settings when `Math.floor` of the FOB differs from the last written one. Missing fuel used: nothing changes.
  - `reset(evt)` as in Interfaces; the old `fob = 0` goes.
  - Comment the rule with the evidence lines of the spec (Pilot's Guide 5-39/5-40, Installation manual A-4 to A-13, KLN 900 guide 5-42), paraphrased.
  - Pass `userSettings` in `SensorsIn`; pass the event through `SensorsIn.reset` and the `Sensors` powerEvent handler.

- [ ] **Step 4: Change `FuelOnBoardSelect`** to call `fuelComputer.enterFob(current ± 1)` instead of assigning `fob`.

- [ ] **Step 5: Write the render test** in `Oth5Page.test.ts`: `'stores an entered fuel on board as a user setting (#530)'` — boot with `fuelComputer({unit: 'LB', fob: false})`, cursor on the FOB, three inner-knob steps right → the screen shows `3` in the FOB field and `userSettings.getSetting('fuelOnBoard').get()` is `3`.

- [ ] **Step 6: Run** `npx vitest run test/unit/Sensors.test.ts test/render/pages/left/Oth5Page.test.ts` — expected: all PASS.

- [ ] **Step 7: Update `docs/architecture.md`** at the `FuelComputer` paragraph: an entered FOB is counted down by the rise of the total fuel used, a fall only moves the sample, both are user settings (#530).

---

### Task 3: Verify and commit

- [ ] **Step 1:** `npx tsc --noEmit` — expected: no output.
- [ ] **Step 2:** `npm test` — expected: all stages pass.
- [ ] **Step 3:** `npm run build` — expected: success, no new circular-dependency warning beyond the known ones.
- [ ] **Step 4: Commit** everything as one commit:

```bash
git add kln90b/ cfg/panel.xml docs/architecture.md test/ docs/superpowers/plans/2026-11-25-fob-countdown.md
git commit -m "fixes #530 an entered fuel on board is counted down by the received fuel used and kept over a power cycle"
```

- [ ] **Step 5:** Tell the maintainer that the wiki's panel.xml customization page needs the note on `FOBTransmitted`/`FuelUsedTransmitted` (Shadin/ARNAV, never both false).
