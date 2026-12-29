# 10 Hz navigation task, CDI scale rules and roll steering: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Both units carry the cross track forward ten times a second and scale their CDI by the KLN 89 trainer's rules, and the KLN 90B's roll steering follows the trainer's law with its limiter.

**Architecture:** One class of the core, `CdiScale`, holds the scale's rules; `ModeController` only tells it the mode's step. `NavCalculator` stays the once-a-second engine and also gives the XTK's speed. A new 10 Hz list of
`TickController` runs the core's `FastNavigation` (carries the XTK, advances the scale, feeds the outputs) and, in the KLN 90B, the roll steering's limiter.

**Tech Stack:** TypeScript 7, `@microsoft/msfs-sdk`, Vitest (unit in Node, render and flight in happy-dom).

**Spec:** `docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md`. Numbers like 5.4 below are its sections. Read it first; its evidence is in `docs/kln89-trainer-data/2026-12-29/` after Task 1.

## Global Constraints

- Read the root `CLAUDE.md` and the `CLAUDE.md` of every project you touch. American English; no counts in prose for things that grow.
- The core knows no unit: no unit name in a condition, a parameter or an option. The units do not import from each other.
- Comments cite their evidence: the guide by name and page, or `the KLN 89 trainer, 2026-12-29`. No manual text, no code listing of the trainer's program, no data base content in the repository.
- `target: es2017`: no newer built-in, no `!await`, no named groups, lookbehinds or Unicode property escapes in shipped code.
- A member that overrides one of its base class carries `override`. Every field of a state class has an initializer and is reset at a power-on.
- The fast path (`tickFast`) allocates nothing and reads no SimVar.
- Names, units and signs of the LVars and SimVars do not change.
- After every task: `npm run typecheck` and the tests of all three projects green. The projects run side by side: `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`.
- One commit per issue, with its tests and documents, its message starting with `fixes #NN` and ending with the `Co-Authored-By` line. Never `git push`. Work stays on the branch `fast-xtk-and-cdi-scale-643`.
- A test that pins what the design replaces is changed with a comment that names the design. A test that fails for another reason is reported, not adjusted.

## Review Focus

- The fix is lost during a ramp and comes back: the scale has gone on, the needle returns to the right side without a jump of the old carried value. (Task 5)
- Hot swap away in the middle of an intercept and back a minute later: the first second must not carry an old XTK or an old roll command. (Tasks 5 and 6)
- Power off and on within a few seconds during approach active or with a scale held: 5 NM, settled, no roll command left over. (Tasks 2 and 6)
- FPL 0 edited while a turn's bank is on (the next waypoint deleted): the bank goes at the next calculation and the command runs back within its limits. (Task 6)
- The knob on the scale field in the same second in which the mode changes: no `undefined`, no NaN, no scale wider than the mode allows. (Task 3)

---

### Task 1: The evidence in the repository

**Files:**
- Create: `docs/kln89-trainer-data/2026-12-29/report-643-rates.md`, `report-643-scale.md`, `report-roll-steering.md` (copies from `E:\msfs\kln89 trainer\flights\`)
- Modify: `docs/kln89-trainer-record.md`

- [ ] **Step 1:** Copy the three reports. Remove every quotation of a manual, every position of the demo data beyond idents and distances, and every reference to a file outside the repository that a reader could not open.
- [ ] **Step 2:** Add the dated block `**2026-12-29, the rates, the CDI scale and the roll steering (#643, #660, #670, #671, #702)**` at the end of the record, in the style of its neighbors: the findings of design sections 2, 5 and 7.1 with their confidence, and an `Outcome:` line.
- [ ] **Step 3:** Correct in place, each with `(corrected 2026-12-29)`: the block of 2026-12-28 on #643 (the carried XTK is not measured from the carried position; the open questions are answered) and the block of 2026-10-19 on the
  roll steering (the slow build-up and the delay before turns are the program's law and limiter).
- [ ] **Step 4:** Commit: `Record the KLN 89 trainer checks of 2026-12-29: the rates, the CDI scale and the roll steering`.

---

### Task 2: The scale's rules and the modes (`fixes #671`)

**Files:**
- Replace: `klncore/src/data/navdata/CdiScale.ts`; Test: `klncore/test/unit/data/navdata/CdiScale.test.ts`
- Modify: `klncore/src/data/NavState.ts`, `klncore/src/services/ModeController.ts`, `klncore/src/data/navdata/NavCalculator.ts` (self test), `kln90b/src/controls/selects/CdiScaleField.tsx`, `kln89/src/pages/Nav1Page.tsx`
- Test: `klncore/test/unit/services/ModeController.test.ts`, `kln90b/test/render/services/ModeControllerApproach.test.ts`, `kln89/test/render/ApproachModes.test.ts`, `kln89/test/flight/Approach.test.ts`

**Interfaces:**
- Produces, in `CdiScale.ts`:

```ts
export type ScaleStep = 5 | 1 | 0.3;

export class CdiScale {
    /** The scale in use, NM (5.1) */
    get inUse(): NauticalMiles;
    get chosenStep(): ScaleStep;
    /** No ramp, no line and no law under way, and nothing held (5.1) */
    get settled(): boolean;
    get held(): boolean;
    /** The widest scale the mode allows. The same step again changes nothing (5.2) */
    setUnitStep(step: ScaleStep): void;
    /** Once a calculation in approach active: the direct distance to the active FAF, null without one (5.3) */
    updateLaw(distToFaf: NauticalMiles | null, groundspeed: Knots): void;
    /** Moves a ramp or the 5 s line on */
    advance(seconds: Seconds): void;
    resetForPowerOn(): void;
}
```

- `NavState`: `readonly cdiScale = new CdiScale()`; `get xtkScale(): NauticalMiles` returns `cdiScale.inUse`, so every reader stays as it is and no one can write it. `aprActivationDist` and `aprActivationScale` go.
- `ModeController`: private `unitStep(): ScaleStep` (5 in the self test; else by mode; in arm 1 within 30 NM of the approach's airport, else 5). Every place that wrote `xtkScale` calls `cdiScale.setUnitStep(this.unitStep())` after the mode is set, and `tick` does so once more at its end, then
  `updateLaw` in approach active and, until Task 5, `cdiScale.advance(1)`.
- Until Task 3 the two fields keep their choices through `selectableScales` and `shownScale`, and write through a temporary `cdiScale.setStep(step: ScaleStep)` that sets the step at once and holds it. Task 3 removes all three.

- [ ] **Step 1: Write the failing tests of the class.** One `it` per row of 5.2 and per bullet of 5.3, `advance(0.1)` in a loop, `toBeCloseTo(…, 3)`:

| Setup | Expected |
|---|---|
| new; `setUnitStep(1)`; 15 s; 30 s | 3.0; 1.0 and settled |
| settled at 1; `setUnitStep(5)`; 15 s; 30 s | 3.0; 5.0 |
| chosen 1 en route; `setUnitStep(1)` | 1.0 at once, settled |
| arm, chosen 0.3; `setUnitStep(5)`; 30 s | 0.3 all the time |
| 15 s into 5 → 1 (3.0); `setUnitStep(5)`; 15 s; 30 s | 4.0; 5.0 |
| settled at 1; `setUnitStep(0.3)`; `updateLaw(2, 120)`; then `updateLaw(1, 120)` after 6 s | 0.65 |
| settled at 1; `setUnitStep(0.3)`; `updateLaw(0.96, 119)`; 5 s | 0.578 (`0.3 + 0.35 × (0.96 − 119 / 3600 × 5)`), reached in a straight line: 0.789 after 2.5 s |
| unit step 5; `setUnitStep(0.3)`; `updateLaw(0.1, 119)`; 2 s; `updateLaw(null, 119)`; 3 s | 3.12; 0.3; settled only at the end |
| active, scale 0.3; `updateLaw(4.2, 119)` | 1.77 at once |
| active; `updateLaw(20, 119)` | 5.0 |
| active at 1.77; `setUnitStep(1)`; 15 s; 30 s | 1.385; 1.0 |
| arm, chosen 0.3; `setUnitStep(0.3)`; `updateLaw(1.5, 119)` | 0.3, held |
| any state; `resetForPowerOn()` | 5.0, settled, chosen step 5, not held |

- [ ] **Step 2:** Run `npx vitest run test/unit/data/navdata/CdiScale.test.ts` in `klncore`. Expected: FAIL, `CdiScale is not a constructor`.
- [ ] **Step 3:** Implement `CdiScale`. State: unit step, chosen step, held, and the change under way (`from`, `to`, elapsed and duration of a line; or the law's value). The automatic change runs on while a step is held.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5: Write the failing tests of the modes**, in `ModeControllerApproach.test.ts` and `ApproachModes.test.ts`: every way out of arm and active in the table of 5.2 starts from the scale in use and arrives after 30 s (value after 15 s asserted too). For #671, in `ApproachModes.test.ts`: past the MAP, Direct To, CLR, ENT →
  `ARM_LEG`, 0.65 after 15 s, 1.0 after 30 s. A power cycle of 10 s in approach active → 5 NM, settled.
- [ ] **Step 6:** Run them. Expected: FAIL, the scale jumps to 1 or 5 (and stays 0.3 for #671).
- [ ] **Step 7:** Change `ModeController`, `NavState` and the self test in `NavCalculator` (`setXTK(-2.5, 5)` as fixed values; the pages show 5 because the unit's step is held there). In `APR_LEG` without a MAP ahead: set `ARM_LEG`, nothing else.
- [ ] **Step 8:** Run all three projects. Change the characterizations of #163 and of the jumps to the values of 5.2 and 5.3, each with a comment naming the design. Expected: PASS.
- [ ] **Step 9:** Documents: `kln90b/docs/architecture.md`, `kln89/docs/architecture.md`, `kln89/docs/features.md`, `kln89/docs/decisions.md`, `klncore/docs/contents.md`, where they describe the scale.
- [ ] **Step 10:** Commit `fixes #671 The CDI scale ramps at every change of the approach mode, and approach arm gets its 1 NM back`.

---

### Task 3: The knob and the field (`fixes #660`)

**Files:**
- Modify: `klncore/src/data/navdata/CdiScale.ts`, `kln90b/src/controls/selects/CdiScaleField.tsx`, `kln90b/src/pages/left/Mod1Page.tsx`, `Mod2Page.tsx`, `kln89/src/pages/Nav1Page.tsx`, `klncore/src/data/navdata/NavSensors.ts`, `NavCalculator.ts`, `kln90b/src/Sensors.ts`, `kln89/src/data/NavOutputs.ts`, `klncore/testing/nav/fakeNav.ts`
- Test: `CdiScale.test.ts`, `kln90b/test/render/pages/left/Mod1Page.test.ts`, `Mod2Page.test.ts`, `kln89/test/render/pages/Nav1Page.test.ts`, `kln89/test/render/ApproachModes.test.ts`

**Interfaces:**
- Consumes: `CdiScale` of Task 2.
- Produces: `CdiScale.click(tighter: boolean): void` (5.4); `CdiScale.shown: NauticalMiles`, the value of the field: set by `latchShown(): void`, which `ModeController.tick` calls last, and by `click`.
- `NavOutputs.setMode(mode, isSelfTestActive, writeObs, chosenScale: NauticalMiles)`.
- `selectableScales`, `shownScale` and `CdiScale.setStep` are deleted.

- [ ] **Step 1: Write the failing tests of `click`.** T = tighter, W = wider, `auto` = the value of the running change now. Each sequence is one `it`, with 1 s of `advance` between clicks:

| State | Clicks | Scale after each |
|---|---|---|
| ramp 5 → 1 | T W | 1, auto |
| ramp 5 → 1 | W | 0.3 |
| ramp 1.7 → 1 (out of active at 4 NM) | T T T T T | 1, 0.3, auto, 1, 0.3 |
| the same | W W W W W | 0.3, auto, 0.3, auto, 0.3 |
| the same | T W W T | 1, auto, 0.3, auto |
| ramp 0.3 → 5, at 0.63 | T W T W | 1, auto, 1, auto |
| ramp 0.3 → 5, at 2.0 | T T T T T | 1, 0.3, auto, 1, 0.3 |
| the same | W W W W W | 0.3, auto, 0.3, auto, 0.3 |
| ramp 0.3 → 1 | T T T T | 0.3, auto, 0.3, auto |
| the same | W W T W | auto, auto, 0.3, auto |
| active, law at 1.5 NM | T W; T T; W | 0.3, auto; 0.3, auto; auto |
| 5 s line, FAF sequenced meanwhile | W; T | auto; 0.3, and 0.3 after the line's end |
| settled en route at 5 | T T T; W W W | 1, 0.3, 5; 0.3, 1, 5 |
| settled in arm at 1 | T T; W W | 0.3, 1; 1, 1 |
| settled in active | T W | 0.3, 0.3 |

  And: held at 1 in the ramp 5 → 1, then 30 s: settled at 1.
- [ ] **Step 2:** Run. Expected: FAIL, `click is not a function`.
- [ ] **Step 3:** Implement `click`: from the chosen step on the wheel 5, 1, 0.3, or from one position wider while a change is running, nothing is held and `inUse` is wider than the chosen step. A target not wider than the chosen step is set and held; a wider one resumes the running change, or without one is set, at most the unit's step.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Write the failing tests of the units.** KLN 89: during the ramp NAV 1 reads `CDI Scale:4.6nm` (3 s in), once a second; `CDI Scale .30nm` without the colon in approach active past the FAF and after a tighter click before it, with the colon for 0.3 chosen en route; clockwise is tighter. KLN 90B: MOD 1 and MOD 2
  read `CDI:±4.60NM`, clockwise is wider. #660 in both: one tighter click before the FAF gives 0.30, the next click the law again. `FCS LOC ENG`: 1 with 0.3 chosen en route, 1 from the first second of approach active, 0 from the first second of a ramp out, 0 in the self test. A click in the second of a mode change gives one of the scales 5.4 allows.
- [ ] **Step 6:** Run. Expected: FAIL on the shown values.
- [ ] **Step 7:** Implement: the fields draw `cdiScale.shown` and call `click`; `CdiScaleField` keeps its base class only if its value list stays meaningful, otherwise it becomes a `Field` of its own. `KLN89BNavOutputs.setMode` writes `FCS LOC ENG` from `chosenScale === 0.3`; `SensorsOut` ignores the argument.
- [ ] **Step 8:** Run all three projects; the characterizations of #160 change to the shown value in use. Expected: PASS.
- [ ] **Step 9:** Documents: `kln89/docs/features.md`, `aircraft-interface.md` (`FCS LOC ENG`), `decisions.md`, both `architecture.md`.
- [ ] **Step 10:** Commit `fixes #660 The knob on the CDI scale brings the automatic scale back, and the field shows the scale in use`. The body says why the issue's suggested fix was not taken (5.4).

---

### Task 4: A replaced approach (`fixes #670`)

**Files:**
- Modify: `klncore/src/services/ModeController.ts`, `klncore/src/data/NavState.ts`
- Test: `kln89/test/render/ApproachModes.test.ts`, `kln90b/test/render/services/ModeControllerApproach.test.ts`

**Interfaces:**
- Produces: `NavState.approachActiveLeg: KLNFlightplanLeg | null`, set to `getFirstApproachLeg()` when approach active begins, null otherwise and at a power-on.

- [ ] **Step 1: Write the failing tests**, in both units: approach active, another approach of an airport within 30 NM loaded over it → `ENR_LEG` at the next calculation with the scale rising from its value, `ARM_LEG` one calculation later, 1.0 NM 30 s after that. An airport 60 NM away → stays `ENR_LEG`, 5 NM after 30 s. A control: an en route waypoint inserted in front of the approach leaves
  approach active as it is.
- [ ] **Step 2:** Run. Expected: FAIL, the mode stays `APR_LEG`.
- [ ] **Step 3:** In `tick`, case `APR_LEG`: when `getFirstApproachLeg()` is not `approachActiveLeg`, set `ENR_LEG` and stop there for this calculation.
- [ ] **Step 4:** Run all three projects. Expected: PASS.
- [ ] **Step 5:** Documents: the mode sections of both `architecture.md`. Commit `fixes #670 Another approach loaded in approach active mode ends the mode`.

---

### Task 5: The fast loop and the carried XTK (`fixes #643`)

**Files:**
- Create: `klncore/src/services/FastNavigation.ts`; Test: `klncore/test/unit/services/FastNavigation.test.ts`, `klncore/test/unit/data/navdata/XtkSpeed.test.ts`
- Modify: `klncore/src/TickController.ts`, `NavState.ts`, `NavCalculator.ts`, `NavSensors.ts`, `ModeController.ts` (its `advance(1)` goes), `klncore/src/services/SignalOutputFilter.ts` (comment), `klncore/testing/nav/fakeNav.ts`
- Modify: `kln90b/src/KLN90BCore.ts`, `Sensors.ts`, `LVars.ts` (comment), `pages/left/Nav1Page.tsx`, `SuperNav1Page.tsx`; `kln89/src/KLN89BCore.ts`, `data/NavOutputs.ts`, `pages/Nav1Page.tsx`
- Test: `klncore/test/unit/TickController.test.ts`, `kln90b/test/render/SensorsOut.test.ts`, `kln90b/test/render/pages/left/Nav1Page.test.ts`, `Nav3Page.test.ts`, `kln89/test/render/pages/Nav1Page.test.ts`, `Nav4Page.test.ts`, one flight test per unit

**Interfaces:**
- `TickController`: `export const TICK_TIME_FAST = 100`; `constructor(bus, displayTickables, calcTickables, fastTickables, signalTickables)`; `addCalculations(calcTickables, fastTickables, signalTickables)`; `tickFast()`, with the error handling of `tickSignals`.
- `NavState`: `xtkCarried: NauticalMiles | null = null`; `xtkSpeed = 0`, NM per second, positive right.
- `NavOutputs`: `setCarriedXtk(xtk: NauticalMiles | null, scaling: NauticalMiles): void`: the filter's input, `GPS CDI SCALING` when it changed, and `L:KLN90B_XTK` in the KLN 90B. `setXTK` stays for the calculation.
- `FastNavigation implements CalcTickable`: `constructor(navState: NavState, outputs: Pick<NavOutputs, 'setCarriedXtk'>)`. Its `tick`: nothing in the self test; else `cdiScale.advance(TICK_TIME_FAST / 1000)`, carry, `setCarriedXtk`.
- `NavCalculator.onTicksStopped()` sets `xtkSpeed` to 0.

- [ ] **Step 1: Write the failing tests of the loop:** 2 s powered → 20 fast ticks; none before the power-on, after a power-off and while disabled; an error in one fast tickable reaches the bus and the others still run.
- [ ] **Step 2: Write the failing tests of the speed**, on `fakeNav`, 120 kt (`V = 1/30 NM/s`), `toBeCloseTo(…, 5)`: leg course 90, track 120 → `+V / 2`; track 60 → `−V / 2`; along the leg → 0; the same in OBS mode against the OBS course; on a turn's circle and on a DME arc against the tangent; in a turn of no size, right turn, flying straight away from the
  waypoint → `−V` (its XTK is negative and grows in size); ground speed 1 kt, no fix, integrity flag, self test → 0; the same position in two calculations in a row → 0, and the speed again with the next move.
- [ ] **Step 3: Write the failing tests of `FastNavigation`:** XTK 1.0, speed `+1/60`: 1.005 after 3 runs (`toBeCloseTo(1.005, 6)`); `xtkToActive` unchanged; `null` stays `null` and `setCarriedXtk(null, scale)` still goes out while a ramp runs; the self test calls nothing; no allocation (`klncore/testing/gps/allocation.ts`).
- [ ] **Step 4:** Run. Expected: FAIL, the new names do not exist.
- [ ] **Step 5:** Implement. The speed is worked out where `updateOnCourse` is called, with `courseOfPath`, and `xtkCarried = xtkToActive` is set there; every early return of `NavCalculator.tick` sets both too. In the units, `FastNavigation` is the first entry of the fast list.
- [ ] **Step 6:** Run the core's tests. Expected: PASS.
- [ ] **Step 7: Write the failing tests of the units:** crossing the leg at 45° and 360 kt, the texts of NAV 1's needle (both units, scale 0.3 NM) and `Fly` change between two calculations, while NAV 3, Super NAV 5 and NAV 4's row 3 do not; `L:KLN90B_XTK` moves at least 8 times a second and keeps its sign; `GPS WP CROSS TRK` has no second in which it stands still; a failed ARINC 429 port and
  `Output.WriteGPSSimVars` off write nothing more than before; at a sequencing no display tick shows the new leg with a value of the old one; the sim paused (position held, ground speed kept) → the needle stands still; hot swap away and back after 60 s → the first second carries nothing; the fix lost 10 s into a ramp and back 20 s later → the scale is where the ramp ends, and the first carried
  value is the new calculated one.
- [ ] **Step 8:** Implement the units' part. Expected: PASS.
- [ ] **Step 9: Flight:** one intercept per unit from 45° at 240 kt, `GPS WP CROSS TRK` sampled at 16 Hz: its largest step is below a third of one second's movement. All existing flights stay within their limits.
- [ ] **Step 10:** A throwaway benchmark of `tickFast` with a ramp running, by the root `CLAUDE.md`; its number goes into the commit message.
- [ ] **Step 11:** Comments and documents of design section 11 (`TickController`, `SignalOutputFilter`, `LVars.ts`, `kln90b/test/README.md`, `kln89/docs/testing.md`, the tick tables of both architecture documents and briefs, `aircraft-interface.md`).
- [ ] **Step 12:** Commit `fixes #643 The cross track is carried forward ten times a second between the calculations`.

---

### Task 6: Roll steering (`fixes #702`)

**Files:**
- Replace: `kln90b/src/services/RollSteeringLaw.ts`; Create: `kln90b/src/services/RollCommandLimiter.ts`
- Modify: `kln90b/src/services/RollSteeringController.ts`, `kln90b/src/data/VolatileMemory.ts`, `kln90b/src/KLN90BCore.ts`, `kln90b/src/Sensors.ts`, `klncore/src/data/navdata/NavCalculator.ts`, `klncore/src/data/NavState.ts`
- Test: `kln90b/test/unit/services/RollSteeringLaw.test.ts`, `RollCommandLimiter.test.ts` (new), `klncore/test/unit/data/navdata/SteeringTurn.test.ts` (new), `kln90b/test/render/services/RollSteeringController.test.ts`, `kln90b/test/flight/flights/rollSteering.test.ts`, `dmeArc.test.ts`

**Interfaces:**
- Consumes: the fast list of Task 5, `NavState.onCourse`.
- `NavState.steeringTurn: SteeringTurn | null`, written by `NavCalculator` in every calculation, null at a power-on and while flagged:

```ts
/** The anticipated turn ahead or being flown, for the bank the roll steering adds (7.2) */
export interface SteeringTurn {
    readonly radius: NauticalMiles;
    readonly direction: 'left' | 'right';
    /** Along the leg to the start of the turn, its lead; negative once past it */
    readonly toStart: NauticalMiles;
    /** Along the turn's circle to its end; Infinity before the start */
    readonly toEnd: NauticalMiles;
}
```

- `NavState.steeringPath` becomes the path the XTK is measured to, except in the two cases of 7.2 (**The path**).
- `RollSteeringLaw.ts`: `export function wantedBank(input: SteeringInput): Degrees`, right positive, and `export function courseToSteer(input: SteeringInput): Degrees` (7.5). `SteeringInput` holds the cross track, the course at the aircraft, the ground speed, the track, the heading, `previous: SteeringMemory | null`, on course, the turn, and the radius and direction of an arc.
- `NavPageState.steeringMemory: SteeringMemory | null = null` with `interface SteeringMemory { groundspeed: Knots; track: Degrees; heading: Degrees }`: written at the end of every calculation that has a track and a heading, null at a power-on, after a hot swap and in a calculation without a track or a heading.
- `RollCommandLimiter`: `advance(wanted: Degrees): Degrees`, one run of 7.3; `reset(): void`. Its state is in `NavPageState`; `rollSteeringLatch` goes.
- `RollSteeringController` stays in the calculation list and only sets the wanted bank or "no command"; a new `RollCommandTick implements CalcTickable`, after `FastNavigation` in the fast list, advances the limiter and calls `SensorsOut.setRollCommand`. The self test writes its pattern from the calculation, as today.

- [ ] **Step 1: Write the failing tests of the law** with literals worked out by hand from 7.2 (`w = 2π/200`, `g = 9.7536`), `toBeCloseTo(…, 2)`:

| Input | Wanted bank |
|---|---|
| 0.5 NM right, parallel, 120 kt, on course | −5.35 |
| 0.5 NM left, the same | +5.35 |
| on the leg, track 10° right, 120 kt | −3.95 |
| off course, 5 NM right, parallel, 119 kt | −15.58 |
| off course, track 45° left of the course, 5 NM right, 119 kt (the intercept) | 0.00 |
| off course, track 120° right / 120° left of the course | −25 / +25 |
| off course, track exactly opposite | −25 |
| on course, on the circle of a 90° right turn, 119 kt, standard rate, turn bank on | +18.2 |
| the same, off course | 0 turn bank |
| ground speed 30 kt | 0 |
| on course, 1.374 NM right, 119 kt; before: 119 kt, track 48.95° left of the course; heading since then +10.31° | −1.76 (−1.75 flown) |
| the same, heading +0.31° | +2.16 |
| the same with the headings 358 → 8.31 instead of 10 → 20.31 | −1.76 |
| the same with 10° added to both headings (a drift angle) | −1.76 |
| no calculation before (`previous` null) | the bank of the present track |

  In the rows without a word on the heading it has not changed and the track is that of the calculation before.

- [ ] **Step 2: Write the failing tests of the limiter:** from 0 toward 25: 0.015, 0.045, 0.09, 0.15, 0.225, 0.315, 0.415, 0.515; peak 25.20 (±0.01); within 0.1 for good from run 155 on; the mirror image toward −25; toward 5: peak 5.20; from a settled 25 toward −25 it is at or below 0 for the first time in run 138.
- [ ] **Step 3: Write the failing tests of `steeringTurn`** on `fakeNav`: null without an anticipated turn (more than 175°, fly-over, anticipation off, off course, the MAP, the last waypoint); before a 90° turn at 120 kt `toStart` is the distance along the leg to the lead, without the roll-in; in the turn `toStart` is negative and `toEnd` falls to 0 at the end of the turn; the turn at a DME arc has the radius of its own circle; the
  waypoint after the turn deleted → null in the next calculation.
- [ ] **Step 4:** Run. Expected: FAIL.
- [ ] **Step 5:** Implement law, limiter and `steeringTurn`. The turn bank is on while `toStart ≤ V · bank / 3` and `toEnd > V · bank / 3`.
- [ ] **Step 6: Write the failing tests of the controller** for every line of 7.4 and 7.5: 0 at once and a restart from 0 without a heading input, the memory of the heading gone with it, without a path, flagged, after a power cycle and after a hot swap; at 30 kt down within the limits; held in a pause; the self test's pattern unchanged; the LVar positive to the left, written ten times a second.
- [ ] **Step 7:** Implement the controller, the fast tickable and the wiring. Expected: PASS.
- [ ] **Step 8: Flight:** the scenarios of `rollSteering.test.ts` with the bounds of design section 10 in place of `BASELINE`: no overshoot of a join, one turn direction while the track is more than 90° off, at most 0.1 NM from a turn's path at 120 kt and 0.15 NM at 240 kt, no change of the LVar above 0.21° in 0.1 s. A test with the trainer's own setup (90° turn, 119 kt): the bank begins 5 to 7 s before the DTK would change at
  the lead.
- [ ] **Step 9:** Run all three projects. Expected: PASS.
- [ ] **Step 10:** Documents: `kln90b/docs/architecture.md` and the brief, `LVars.ts`, the class comments with their sources; the replacement texts for the wiki pages Autopilot and CDI--HSI go into the task's report for the maintainer.
- [ ] **Step 11:** Commit `fixes #702 The roll steering follows the law of the KLN 89 trainer, with a limiter that runs ten times a second`.

---

### Task 7: The whole branch

- [ ] **Step 1:** `npm run typecheck` and the tests of the three projects side by side, then `npm run build` (into `build/`, never into the Community folder with the root script). Expected: all clean.
- [ ] **Step 2:** A review of the whole branch by a fresh reviewer who runs mutations of their own choice.
- [ ] **Step 3:** Hand-over to the maintainer for the sim flight (Task 8). Nothing is merged before it.

---

### Task 8: The test version and the flight in the sim

Not committed, except for its record. Every line of the setup carries `// TEST FLIGHT`; the patch is kept in the session's scratchpad and in the local template folder.

- [ ] **Step 1:** A setup module `kln90b/src/TestFlightSetup.ts` after the recipe of the earlier flights: approves the start-up pages, builds the route from the position and heading at the first fix, and logs ten rows a second into a ring buffer on `window`: time, wanted and limited roll command, bank, ground speed, track, course, calculated and carried XTK, scale, `GPS WP CROSS TRK`, `GPS CDI SCALING`, `L:KLN90B_HeadingInput`, mode, active waypoint.
- [ ] **Step 2:** Two flights: GPSS (an intercept, two turns, a Direct To) and the needle (an intercept, an approach through arm and active). Each flown in the harness first; the predicted track goes to the maintainer.
- [ ] **Step 3:** Ask before the build, then build the KLN 90B alone into `F:\FS2024\Community\falcon71-kln90b`, check the bundle for `globalThis`, revert the patch and check that the tree is clean.
- [ ] **Step 4:** Tell the maintainer that the version is ready, that the Aspen mod can be installed, and the steps of the flight. Read the log through the `sim-debugger` skill.
- [ ] **Step 5:** Compare with the prediction. A block in `kln90b/docs/sim-flight-record.md`, committed as a plain sentence. Remove the test version from the Community folder once the maintainer agrees.
