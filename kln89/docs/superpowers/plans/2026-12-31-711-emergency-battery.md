# The aircraft's emergency battery (#711) and the delay row of SET 10 (#712): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A KLN 89 in an aircraft with an emergency battery stays on when its circuit is lost, says so, and switches itself off after a 30-second prompt unless the pilot answers.

**Architecture:** `BatteryPowerSupply`, a KLN 89 subclass of the core's `PowerSupply`, holds the two sources and the shut-down state. `EmergencyBattery`, a calculation tickable, holds the message, the prompt's count and the request to shut
down. The 100 ms poll (`SimVarSync`) feeds the first and carries out the request of the second. `MainPage` draws the prompt in a slot above everything else.

**Tech Stack:** TypeScript 7, `@microsoft/msfs-sdk`, Vitest (unit in Node, render in happy-dom).

**Spec:** `kln89/docs/superpowers/specs/2026-12-31-711-emergency-battery-design.md`, approved 2026-12-31 with the LVar of its section 9. Numbers like 4.3 below are its sections. Read it first.

## Global Constraints

- Read the root `CLAUDE.md`, `kln89/CLAUDE.md` and, for Task 2, `klncore/CLAUDE.md`. American English; no counts in prose for things that grow.
- The core gets no word of a battery, no unit name and no option for it. The KLN 90B's sources and tests do not change.
- The DOM changes only in a display tick; hiding is by `d-none` only; two visible elements never share a cell.
- `target: es2017`: no newer built-in, no `!await`. An overriding member carries `override`. No import cycle.
- A test names its source in a comment: `IM 2-57`, `the KLN 89 trainer, 2026-12-31`, or `a call of the design of 2026-12-31`. A rule marked [I] in the spec is called an inference in the code comment too.
- Texts, exactly: `Using Emergency Battery`; ` EMERGENCY BAT`; ` Use At `; `Turning Power Off`, `in 30 Seconds`, `Press Any Button to`, `Remain On`.
- Limits, exactly: bus lost at 3.0 V or less; 30 s; default `UseBelowVoltage` 10.2 V.
- Paths without a project are in `kln89/`. Commands run in `kln89/`: `npx vitest run --project unit <file>`, `npx vitest run --project render <file>`.
- **Commits:** #712 is one commit, `fixes #712`. The tasks of #711 commit as `references #711 …`; Task 6 joins them into one `fixes #711`. Every message ends with the `Co-Authored-By` line. Never `git push`. Branch: `emergency-battery-711`.

## Review Focus

- The voltage SimVar gives nonsense (28000, NaN): SET 10 keeps its 16 cells and the unit does not crash. (Task 3)
- The circuit flickers, one second gone every few seconds: each return ends the prompt, each loss starts at 30, and the unit never goes off. (Task 4)
- The battery drops out for a second during the count: the unit rides through and stays on. (Task 4)
- A key is pressed between `00` and the power-off, up to 100 ms later: it is swallowed, and the unit goes off. (Task 4)
- An EFB route arrives while the prompt shows: FPL 0 is loaded, the prompt stays, and FPL 0 shows after the answer. (Task 5)

---

### Task 1: The delay row of SET 10 (`fixes #712`)

**Files:** Modify `src/pages/Set10Page.tsx`; Test `test/render/Set10Page.test.ts`

- [ ] **Step 1:** Change the expectations of the delay row to `'Alert Delay  15S'` and `'Alert Delay   5S'`, with the source `the KLN 89 trainer, 2026-12-31 (#712)`.
- [ ] **Step 2:** Run the file. Expected: the tests with the delay row fail on one blank.
- [ ] **Step 3:** In `tick()`: `Alert Delay  ` (two blanks) + the seconds padded to 2 + `S`. Correct the drawing in the class comment.
- [ ] **Step 4:** Run the file: PASS. Commit `fixes #712 KLN 89: The alert delay on SET 10 stands in the cells of the real page`.

---

### Task 2: The power supply with two sources

**Files:**
- Modify: `../klncore/src/PowerSupply.ts`; Test: `../klncore/test/unit/PowerSupply.test.ts`
- Create: `src/BatteryPowerSupply.ts`; Test: `test/unit/BatteryPowerSupply.test.ts`

**Interfaces:**
- Produces in the core's `PowerSupply`: `protected shouldBePowered(): boolean` (today's `powerSwitchOn && electricityAvailable`, asked by `refreshPowerState`) and `protected refreshPowerState(): void`. Nothing else changes.
- Produces:

```ts
/** What supplies the unit, as the last poll read it */
export interface PowerSources { readonly circuitOn: boolean; readonly batterySupplies: boolean }

export class BatteryPowerSupply extends PowerSupply implements PowerSources {
    get circuitOn(): boolean;        // true until the first setSources
    get batterySupplies(): boolean;  // false until the first setSources
    get isShutDown(): boolean;
    setSources(circuitOn: boolean, batterySupplies: boolean): void; // setElectricityAvailable(either)
    shutDown(): void;     // off at once, although the knob is on
    busReturned(): void;  // on again if shut down, else nothing
    override setPowerSwitch(powerSwitchOn: boolean): void; // the off position ends the shut-down state
}
```

- [ ] **Step 1: Failing core test** `a subclass can hold the unit off although knob and power are on, and let it on again`: a test subclass with a public `held` flag overrides `shouldBePowered` to `!held && super.shouldBePowered()` and exposes
  `refresh()`. Knob on; held + refresh: one power event false; not held + refresh: one power event true, power cycles 2. Run in `klncore`: fails to compile.
- [ ] **Step 2:** Open the core. Run `npm test -w klncore -- PowerSupply` and the KLN 90B's `npm test -w kln90b`: PASS, no other test changed.
- [ ] **Step 3: Failing tests of the subclass,** with the rig of the core's test (fake timers, the order of callbacks and events):
    - `the circuit gives way to the battery without a power event, a ride-through or a power cycle, and back`: knob on; `setSources(true, true)`, `(false, true)`, 5 s, `(true, true)`, `(true, false)`: one power event in all, cycles 1.
    - `both sources gone: on for 1499 ms, off at 1500 ms`; `either source back within the ride-through keeps the unit on` (once for each source).
    - `shutDown switches off at once with the knob LVar still true`: one power event false; the last write of the LVar is true; `isShutDown` true.
    - `a shut-down unit stays off when the sources change`: `(false, false)`, `(false, true)`, `(true, true)`: no event.
    - `busReturned starts it again`, cycles 2; `busReturned does nothing on a unit that is not shut down`.
    - `the knob off and on starts it again on the battery alone`: by `setPowerSwitch(false)`, then `true`, and once by two toggle H events; no power event at the off.
    - `the knob off ends the shut-down state, and the return of the bus leaves the unit off`.
    - `a shutdown during a ride-through`: `(false, false)`, 500 ms, `shutDown()`, 5 s: exactly one power event false.
- [ ] **Step 4:** Implement `src/BatteryPowerSupply.ts`. Comment: the wiring (IM 2-57), the restart rules (KLN 94 Maintenance Manual 4-24, the successor). Run: PASS.
- [ ] **Step 5:** Commit `references #711 The KLN 89's power supply takes a second source and can be shut down`.

---

### Task 3: 0 V as a reading, both screens of SET 10, the settings

**Files:**
- Modify: `src/data/BusMonitor.ts`, `src/pages/Set10Page.tsx`, `src/settings/KLN89BPlaneSettings.ts`, `src/KLN89BCore.ts`, `cfg/panel.xml`
- Test: `test/unit/data/BusMonitor.test.ts`, `test/render/Set10Page.test.ts`, `test/unit/settings/KLN89BPlaneSettings.test.ts`

**Interfaces:**
- Consumes: `BatteryPowerSupply.circuitOn`. `KLN89BCore` builds a `BatteryPowerSupply` in place of the `PowerSupply`; the poll still calls `setElectricityAvailable` until Task 4.
- Produces: `new BusMonitor(settings, interconnect, enabled, now, circuitOn: () => boolean)`; `measure(): number` (reads now: 0 with the circuit off, 0 for a value that is no number, else the SimVar); `get voltage(): number` (the last tick's measurement, 0 before the first).
- Produces in `Set10Page.tsx`: `export function formatVolts(volts: number): string`, always 4 cells.

- [ ] **Step 1: Failing tests of the monitor.** Replace the tests that hold 0 V and values above 99.9 V as no reading; name the maintainer's decision of 2026-12-31 as the source.
    - `0 V is a reading: voltage 0, and the message after the delay` (alert 10 V, 15 s: false at 15 s, true at 16 s).
    - `measures 0 V while the circuit is off, whatever the SimVar reads`; `100 V is 100`; `a value that is no number is 0 V` (NaN and undefined).
    - `0 V between two low readings does not restart the delay`.
- [ ] **Step 2:** Implement. The class comment gets the new rule and loses the old calls. Run: PASS.
- [ ] **Step 3: Failing tests of the first screen:** `0 V shows 0.0V` (`'Bus Volt    0.0V'`), and a table for `formatVolts` (the trainer, 2026-12-31): 0.04→`' 0.0'`, -0.04→`' 0.0'`, 9.94→`' 9.9'`, 9.96→`'10.0'`, 33→`'33.0'`, 100→`' 100'`, -1→`'-1.0'`,
  -10→`' -10'`, 28000→`'----'`.
- [ ] **Step 4:** Implement `formatVolts`: one decimal; `-0.0` is `0.0`; a text longer than 4 loses its decimal; one longer than 6 (with its decimal) is `----`; padded on the left. Use it for the alert voltage too. Run: PASS.
- [ ] **Step 5: Failing tests of the second screen,** with a `panel.xml` that has `Input.ElectricitySimVar` `L:TEST_CIRCUIT`, the battery `L:TEST_BATTERY` and the circuit on:
    - `shows EMERGENCY BAT and Use At on the second screen`: page area `[' EMERGENCY BAT  ', 16 blanks, ' Use At 10.2 V  ', 16 blanks]`, status row `SET+10` on both screens; with `UseBelowVoltage` 9.5 row 2 is `' Use At  9.5 V  '`.
    - `the inner knob walks SET 9, both screens, SET 11, and back from SET 11 to the second screen`; `the outer knob comes back to the first screen`.
    - `CRSR on the second screen puts the cursor on Leg, and the knobs then do nothing` (`cursorCells` gives `['r2 3-5']`; the alert setting stays).
    - `without a battery SET 10 has one screen`: the id is `SET 10`, and the inner knob goes on to SET 11.
- [ ] **Step 6:** Implement in `Set10Page`: `numPages` 2 with a battery (`emergencyBattery.electricitySimVar !== ''`), two blocks of which one has `d-none`, and the alert select read-only on the second screen, so that only the mode field is a stop. Run: PASS.
- [ ] **Step 7: Failing tests of the parser:** a battery without `Input.ElectricitySimVar` gives `emergencyBattery.electricitySimVar` `''` and exactly the problem
  `Input.EmergencyBattery.ElectricitySimVar: an emergency battery without Input.ElectricitySimVar. The unit follows only its power knob then, so the battery is never used.`, also with `UseBelowVoltage` beside it. The present battery tests get the main key.
- [ ] **Step 8:** Implement; the comments lose "for the failure simulation". In `cfg/panel.xml` the comment of `<EmergencyBattery>` becomes the text of spec section 6 [M]. Run the unit stage: PASS.
- [ ] **Step 9:** Commit `references #711 0 V is a reading of the bus monitor, and SET 10 shows the emergency battery`.

---

### Task 4: On the battery: the message, the count, the shutdown and the LVar

**Files:**
- Create: `src/data/EmergencyBattery.ts`, `test/unit/data/EmergencyBattery.test.ts`, `test/harness/emergencyBattery.ts`, `test/render/EmergencyBattery.test.ts`
- Modify: `src/SimVarSync.ts`, `src/KLN89BCore.ts`, `src/pages/Page.tsx`, `src/LVars.ts`, `src/data/NavOutputs.ts`, `test/unit/Hardware.test.ts`

**Interfaces:**
- Consumes: `PowerSources`, `BatteryPowerSupply` (Task 2); `BusMonitor.voltage`, `BusMonitor.measure()` (Task 3).
- Produces:

```ts
export const BUS_LOST_VOLTS = 3.0;
export const PROMPT_SECONDS = 30;

export class EmergencyBattery implements CalcTickable {
    readonly message: Message & { flag: boolean };   // a FlagMessage; its onPowerOff calls reset()
    constructor(useBelowVoltage: number, sources: PowerSources, volts: () => number,
                canPrompt: () => boolean, onInUse: (inUse: boolean) => void);
    get promptSeconds(): number | null;  // 30 to 0 while the prompt shows, else null
    tick(): void;
    answer(): void;                      // a button: no prompt until the bus was back; nothing once 0 is reached
    takeShutdownRequest(): boolean;      // true once after 0 was reached
    reset(): void;
}
```

- Produces: `PageProps.emergencyBattery: EmergencyBattery`; `lvars.EMERGENCY_BATTERY_IN_USE` = `L:<prefix>EmergencyBatteryInUse`; `NavOutputs.setEmergencyBatteryInUse(inUse: boolean)`, which writes false at the construction and at a power change, and otherwise only on a change.
- Produces for the tests: `batteryUnit(options?: BootOptions & { circuit?: boolean, battery?: boolean, volts?: number })` in the harness: a powered unit at NAV 1 whose `panel.xml` names `L:TEST_CIRCUIT` and `L:TEST_BATTERY`, all three values set in `beforeInit`
  (defaults on, on, 28 V), returning `{unit, props, set({circuit?, battery?, volts?})}`; and `startedBatteryUnit(...)` with the same options over `startedUnit`.

The rule of `tick()`, which the signature does not determine:

```
onBattery = batterySupplies && (!circuitOn || volts < useBelowVoltage)
busLost   = volts <= BUS_LOST_VOLTS
message.flag = onBattery; onInUse(onBattery)
if (!busLost)                      { no prompt; answered = false }
else if (!onBattery || answered || !canPrompt()) { no prompt }
else { promptSeconds: none -> 30, else one less; at 0 request the shutdown }
```

- [ ] **Step 1: Failing unit tests,** one tick per second:
    - `is on the battery with the circuit off, and with the circuit on below UseBelowVoltage`: 10.1 V true, 10.2 V false; circuit off with `UseBelowVoltage` 0 true; a battery that does not supply false.
    - `counts from 30 and asks for the shutdown at 0`: 30 at the first tick with 0 V, 0 at the 31st, `takeShutdownRequest()` false before, then true once, then false.
    - `prompts at 3.0 V and not at 3.1 V`, and `3.1 V ends a running prompt`.
    - `an answer keeps the prompt away until the bus was back`: answer, 100 ticks null; one tick at 28 V; at 0 V 30 again.
    - `waits without counting until it can prompt`, then starts at 30.
    - `a flickering circuit never gets past 30 seconds` (Review Focus): 0 V for 1 tick, 28 V for 3, a hundred times: no request.
    - `the battery gone for a second starts the count again` (Review Focus).
    - `an answer at 0 changes nothing` (Review Focus). `reset clears the prompt, the answer, the request and the flag`.
- [ ] **Step 2:** Implement; mark in the class comment what is read or seen in the trainer and what is inferred (4.2, 4.3). Run: PASS.
- [ ] **Step 3: Failing render tests:**
    - `keeps the page, the flight plan and the fix when the circuit is lost`: a Direct To active on NAV 2; circuit off, 0 V, answer by `emergencyBattery.answer()` at the prompt; after 60 s the same page, the same active waypoint, a valid fix, no power event on the bus, power cycles unchanged.
    - `lists Using Emergency Battery`: within two calculations; the message page shows `*Using Emergency` / ` Battery`; gone after the circuit is back.
    - `goes off after the count with the knob on`: off after 31 calculations and one poll, not one calculation earlier; `L:KLN90B_Power` true; `GPS WP CROSS TRK`, `GPS WP DISTANCE` and the flag LVar in their null state, asserted against the values a power-off by the knob leaves in a second unit; the same from OBS
      mode, with no `K:GPS_OBS_ON` after the power-off; no message listed.
    - `starts again when the circuit is back`, on the Power-On page within 200 ms; `with the circuit on at 2 V it stays off, at 12 V it starts`; `starts by the knob on the battery alone`.
    - `an aircraft without the battery goes off after the ride-through as before`: neither message nor prompt in the 1.5 s, at every display tick.
    - `L:KLN90B_EmergencyBatteryInUse`: false at the boot, true on the battery, false after the return, false after the shutdown.
    - `hot swapping stops the count`: disabled at 20, 60 s, enabled: goes on at 20 or 19.
- [ ] **Step 4:** Wire it. `KLN89BCore`: the battery right after `busMonitor` in the calculations and its message in `persistentMessages`; `canPrompt` is `pageManager.getMainPage() !== null`. `SimVarSync.tick`: read the circuit, read the battery only where one is configured, `setSources(...)`; then
  `if (battery.takeShutdownRequest()) supply.shutDown(); else if (supply.isShutDown && monitor.measure() > BUS_LOST_VOLTS) supply.busReturned();`. The request is carried out here and not in `tick()`: spec section 6. Every new read and write gets its `//Real unit:` comment. Run: PASS.
- [ ] **Step 5:** Run the whole KLN 89 suite and the type check: `npm test -w kln89`, `npm run typecheck -w kln89`. Commit `references #711 The unit runs on the emergency battery, says so and shuts down after 30 seconds`.

---

### Task 5: The power-off prompt on the screen

**Files:**
- Create: `src/pages/PowerOffPromptPage.tsx`, `test/render/PowerOffPrompt.test.ts`
- Modify: `src/pages/MainPage.tsx`, `src/data/VnavAlert.ts`, `src/KLN89BCore.ts` (`altPageShown`)

**Interfaces:**
- Consumes: `props.emergencyBattery.promptSeconds`, `.answer()`; `batteryUnit`, `startedBatteryUnit` (Task 4).
- Produces: `class PowerOffPromptPage extends FullScreenPage` without a field; `MainPage.isCovered(): boolean`, true under a full-screen page or the prompt. `showsKeyboardMode`, `followHiddenObsMode`, `VnavAlert` and `altPageShown` ask it in place of `getOverlayPage() === null`.

- [ ] **Step 1: Failing render tests:**
    - `shows the prompt over the frame`: the screen is exactly
      `['*  Turning Power Off  *', '*    in 30 Seconds    *', '* Press Any Button to *', '*      Remain On      *']`, no page bar; a second later `29`, and `09` with its zero.
    - `every button and knob ends it and does nothing else`, `it.each` over MSG, ALT, NRST, D->, CLR, ENT, CRSR, outer and inner both ways, pull and push, on SET 6: after one display tick the screen equals the one before the prompt; the unit is still on after 60 s without a new prompt.
    - `OBS ends it and switches the mode`: with an active waypoint OBS mode is on and the cursor is on the course, as OBS does without the prompt; on the Self Test page the mode stays Leg.
    - `the pulled knob stays pulled`: on NAV 4 with its map, pulled under the prompt: the screen equals that of a unit whose knob was pulled without the prompt.
    - `the GPS APR switch leaves the prompt`. `keyboard mode ends under the prompt`.
    - `an open entry comes back`: two characters typed on APT 1, and an ident on FPL 0 with the cursor on; prompt, then once an answer and once the voltage back: the same screen and the same `flashLooks`, and the next knob click goes on from the entry.
    - `shows over the Self Test, the Initialization and the Data Base page and over the message page`: ENT and MSG only end it, and the page beneath is the same.
    - `waits for the first start-up page`: a unit switched on by the knob on the battery with the circuit off shows no prompt on the Power-On page and `30` within two calculations of the Self Test page.
    - `an EFB route that arrives under the prompt` (Review Focus): FPL 0 is loaded, the prompt still shows; after the answer FPL 0 shows.
    - `VNAV's alert is posted while the prompt covers ALT 2`.
- [ ] **Step 2:** Implement the page: four rows, the seconds in a `TextDisplay` with two digits.
- [ ] **Step 3:** Implement the slot in `MainPage`: a third `<div>` beside `overlayRef`. The display tick builds the page when `promptSeconds` is no longer null and destroys it when it is null again, and hides the frame and the overlay while it shows. The overlay stack is not touched, so
  no page is told that it was uncovered (`tellUncoveredPage`). The status column goes on ticking, the pages beneath do not. `onInteractionEvent`, after the GPS APR switch: with a prompt, an event of `CONTROL_EVENTS` calls `answer()`, and nothing goes further but `EVT_OBS` over the frame or the message
  page and `EVT_SCAN` over the frame, because NAV 4 follows the knob's position. `destroy()` destroys the prompt too.
- [ ] **Step 4:** Run the file, then `npm test -w kln89` and the type check: PASS. Commit `references #711 The power-off prompt`.

---

### Task 6: The documents, the whole check, one commit

**Files:** `docs/aircraft-interface.md`, `docs/features.md`, `docs/decisions.md`, `docs/architecture.md`, `docs/architecture-brief.md`, `docs/roadmap.md`, `../klncore/docs/contents.md`

- [ ] **Step 1: `aircraft-interface.md`:** the LVar; the two battery keys without "for the failure simulation"; the sample; the battery moves out of "The keys for the failure simulation" into a section of its own: an aftermarket part and uncommon (IM 2-63); how to wire it (a second battery, a circuit
  that it feeds, `CIRCUIT ON` of that circuit; or an `L:` variable); the voltage SimVar must be driven, or the unit prompts at every start; `EmergencyBatteryInUse` is for the load only and never for the SimVar that says whether the battery can supply; the bus voltage row says 0 V is a reading.
- [ ] **Step 2: `decisions.md`:** the maintainer's decisions of 2026-12-31: no failure simulation; built with inferred triggers although no caller is known, and why; 0 V is a reading, in place of 2026-12-09; the blank entry of the trainer not copied. Take `Using Emergency Battery` out of the messages that
  wait for the failure system. The other documents: what the unit does (`features.md`), the wiring and the order poll, calculation, shutdown (`architecture.md`, its brief), the subclass point (`contents.md`), and in `roadmap.md` the message table (built) and "Left for later" (only the lamps remain).
- [ ] **Step 3:** `grep -rn "no reading\|--\.-V\|failure simulation" docs src cfg` finds nothing that contradicts the new rules (dated designs and records stay as they are).
- [ ] **Step 4:** All projects, side by side: `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`; then `npm run typecheck` and `npm run build`. All green. `git diff kln89 --stat -- kln90b` is empty.
- [ ] **Step 5:** Commit, then join the `references #711` commits after the `fixes #712` commit into one: `git reset --soft <the fixes #712 commit>` and `git commit` with `fixes #711 The KLN 89 runs on the aircraft's emergency battery and switches itself off to save it`. `git diff` against the tip before the reset is empty.
- [ ] **Step 6:** Ask the maintainer whether they want a check in the sim: that `CIRCUIT ON` turns false when its bus is dead, and one loss and return of the circuit. They start the sim.
