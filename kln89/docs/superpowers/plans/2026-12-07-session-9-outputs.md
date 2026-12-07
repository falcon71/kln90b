# Session 9 of the KLN 89: outputs to the aircraft — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The aircraft follows the KLN 89: its real outputs (TO/FROM with flag, RMI bearing, WPT and MSG lamps, the
self-test values, the RS-232 transmitted flag), the aircraft's power, the hot-swap switch and the runtime overrides,
under the unit's own identity `KLN89`.

**Architecture:** Nothing moves to the core. The KLN 89's `Interconnect` gets one port per real interface, and
`KLN89BNavOutputs` becomes the KLN 89's counterpart of the KLN 90B's `SensorsOut`, every write documented with its pin,
signal and installation-manual page. A new `SimVarSync` of the KLN 89 polls power, hot swap and overrides every 100 ms
from the end of the boot. The lamps come from the status column's display tick.

**Tech Stack:** TypeScript, MSFS Avionics Framework (`@microsoft/msfs-sdk`), Vitest (unit, render, flight stages),
the core's sim fakes (`coreSimEnv().sim`: `lastWrite`, `writeCount`, `set`).

**Spec:** `kln89/docs/superpowers/specs/2026-12-07-session-9-outputs-design.md`. Read it with this plan: section 4 is the
pin map every comment follows.

## Global Constraints

- Run every command from `kln89/` (`npx vitest run …`, `npm run typecheck`, `npm test`). After the last task also
  `npm run build -w kln89` from the root.
- **The identity is `KLN89`**: every LVar is `L:KLN89_*`, the panel.xml instrument name `KLN89`, the storage prefix
  `KLN89.<ATC MODEL>.profile_1`, the internal events `KLN89_Internal_*`. File and class names stay (`KLN89BCore`,
  `KLN89B.scss`). Only the H events (`HEvents.ts`) and the names of `BorrowedIdentity.ts` stay borrowed.
- **Every LVar name lives in `src/LVars.ts`** with a comment of what it is; code uses the constants.
- **Every write names its interface:** a comment `//Real unit: …` with the pin (`P891-15`), the signal and the page of
  the KLN 89 installation manual (`IM 1-3`), or says that it is fictional. Model: the comments of
  `kln90b/src/Sensors.ts`, but with the KLN 89's pins of spec section 4. Never copy manual text; paraphrase.
- Not written at all: `L:KLN90B_RollCommand`, `GPS COURSE TO STEER`, any ARINC 429 LVar, any `AnnunTest`, any
  brightness LVar, `GPS WP ETE`, `GPS WP ETA`, `GPS ETE`, `GPS ETA`.
- Code is ES2017 (no `flatMap`, `Object.fromEntries`, …); `npm run typecheck` checks it.
- DOM changes only in display ticks; SimVar writes of the lamps happen in the status column's display tick.
- Commit messages are plain sentences, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- American English; no counts of growing collections in prose.
- After each task: `npm run typecheck` and the full `npm test` of `kln89` pass.

## Review Focus

1. **A power-off while a lamp or a flag is set** must leave every `L:KLN89_*` output in its null state, also with
   `Output.WriteGPSSimVars` off and also while hot-swap disabled. Tests: Task 3, Task 8.
2. **The TO/FROM band at the wrap-around** (DTK 359°, bearing 3° or 93°; DTK 2°, bearing 272°): the angle difference
   must be taken modulo 360. Test: Task 3, `toFromOutput` cases across 0°.
3. **An engine-running start after a hung boot** shows the Self Test page: the self test must run and end on `Ok?` as
   by the knob, and the RS-232 flag turn true. Test: Task 5.
4. **The overrides changing while the unit is off or disabled**: `WriteGpsSimvars` switched on while disabled must not
   claim the GPS; the resume claims it. Test: Task 9.
5. **An electricity SimVar that never goes true** with the knob on: the unit stays off, and the boot still finishes
   (the poll starts after the boot). Test: Task 7.

---

### Task 1: The identity `KLN89`

**Files:**
- Modify: `src/settings/KLN89BPlaneSettings.ts` (`INSTRUMENT_NAME`), `src/settings/KLN89BUserSettings.ts` (the prefix
  function near line 139 and its comment), `src/settings/KLN89BUserRemarkSettings.ts` (comment), `src/HEvents.ts`
  (`EVT_SCAN_LEFT`, `EVT_SCAN_RIGHT`, `EVT_KEY`), `src/LVars.ts` (`LVAR_POWER`, `LVAR_SCAN`, header comment),
  `src/BorrowedIdentity.ts` (the planned names in its header: `kln-89`, `KLN89`)
- Test: `test/unit/HEvents.test.ts`, `test/harness/boot.ts` (`MINIMAL_PANEL_XML`, the storage prefix near line 166),
  every test with `'KLN89B.TEST.profile_1` or `<Name>KLN89B</Name>`, `test/render/Storage.test.ts`, a test of the LVars
  (where `LVAR_POWER`/`LVAR_SCAN` are asserted today: `test/unit/Hardware.test.ts`, `test/render/Power*.test.ts`)

**Interfaces:**
- Produces: `INSTRUMENT_NAME = "KLN89"`; storage key `KLN89.${atcModel}.profile_1`; `EVT_SCAN_LEFT =
  "KLN89_Internal_Scan_Left"`, `EVT_SCAN_RIGHT = "KLN89_Internal_Scan_Right"`, `EVT_KEY = "KLN89_Internal_Key"`;
  `LVAR_POWER = "L:KLN89_Power"`, `LVAR_SCAN = "L:KLN89_RightScan"`.

- [ ] **Step 1: Change the expectations first:** `HEvents.test.ts` expects the three `KLN89_Internal_*` strings;
  replace `KLN89B.TEST.profile_1` by `KLN89.TEST.profile_1` and `<Name>KLN89B</Name>` by `<Name>KLN89</Name>` in every
  test and in `test/harness/boot.ts` (a Node script over `test/`, then check the diff); the LVar tests expect
  `L:KLN89_Power` and `L:KLN89_RightScan`. Add to `Storage.test.ts`: `it('every key starts with KLN89. and none with
  KLN89B.', …)`, which boots, powers, changes a setting, and asserts every key of `unit.storage()` (raw keys from the
  fake storage) starts with `KLN89.`.
- [ ] **Step 2:** `npx vitest run` — expect failures in HEvents, Storage, and every test that boots with the new panel
  name (the unit warns of an unknown instrument and reads defaults; tests that set keys see defaults).
- [ ] **Step 3:** Change the source constants listed under Files, and every comment that names `KLN89B.` as the key
  prefix. `PanelXmlReader` finds the instrument by `INSTRUMENT_NAME`, nothing else changes.
- [ ] **Step 4:** `npm run typecheck` and `npm test` — all pass. Search `src/` and `test/` for `"KLN89B` /
  `'KLN89B` / `` `KLN89B `` string literals: none may remain except file paths and class names.
- [ ] **Step 5: Commit** `The KLN 89's identity is KLN89: the panel.xml name, the storage keys, the internal events and the LVars`

### Task 2: The output ports and the existing writes

**Files:**
- Modify: `src/Interconnect.ts`, `src/data/NavOutputs.ts`, `src/KLN89BCore.ts` (construction near line 339),
  `src/pages/Page.tsx` (`PageProps.outputs`)
- Test: `test/render/Navigation.test.ts`

**Interfaces:**
- Produces in `Interconnect`: `readonly analogNav`, `superflag`, `obiBus`, `wptAnnunciator`, `msgAnnunciator`,
  `approachLamps`, `rs232Out`, `sim: OutputPort` (all `SimVarOutput`, never failing), `readonly power: InputPort`
  (`SimVarInput("A/C power")`), and `gps(port: OutputPort): OutputPort` returning `NULL_OUTPUT` unless
  `settings.output.writeGPSSimVars` **at the time of the call** (the settings object kept as a field). The field
  `gps` of session 8a goes.
- Produces: `KLN89BNavOutputs` constructor `(bus: EventBus, interconnect: Interconnect)`; `PageProps.outputs:
  KLN89BNavOutputs`.

- [ ] **Step 1: Tests in `Navigation.test.ts`:**
  - `it('writes no time to go: GPS WP ETE, GPS WP ETA, GPS ETE and GPS ETA are never written', …)`: powered unit,
    Direct To, 8 ticks, a power cycle; `writeCount` of each of the four is 0.
  - `it('claims the GPS SimVars at the boot, before any power change', …)`: `bootUnit()` (off, default), wait for the
    boot; `written('GPS OVERRIDDEN')` is 1 and `written('GPS WP DISTANCE')` is 0 (the null state).
  - The existing tests stay green unchanged except the ETE assertions, if any.
- [ ] **Step 2:** run — the two new tests fail.
- [ ] **Step 3:** Build the ports with the comments of spec section 4 (pin, signal, IM page per port, as the KLN 90B's
  `Interconnect` documents its ports). Move each existing write of `KLN89BNavOutputs` to its port per the table of
  spec section 4 through `interconnect.gps(port)`; each write gets its `//Real unit:` comment naming the RS-232 item
  (IM A-9 to A-12) or saying fictional. `setWPTETE` and `setDestETE` write nothing, with a comment why (spec
  section 2). The constructor claims and writes the GPS null state when `writeGPSSimVars` holds (spec 7.4). Add
  `outputs` to `PageProps` and to the props built in `KLN89BCore`.
- [ ] **Step 4:** `npx vitest run test/render/Navigation.test.ts`, then `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89's output ports, each write on the interface the real unit uses`

### Task 3: TO/FROM with its band, the RMI bearing, the course and the mode

**Files:**
- Create: `src/data/ToFromOutput.ts`
- Modify: `src/data/NavOutputs.ts`, `src/LVars.ts`
- Test: `test/unit/data/ToFromOutput.test.ts`, `test/render/Navigation.test.ts`

**Interfaces:**
- Produces: `export type ToFromState = -1 | 0 | 1 | 2;` and
  `export function toFromOutput(toFrom: boolean | null, courseTrue: number | null, bearingTrue: number | null): ToFromState`
  in `ToFromOutput.ts`: 0 when `toFrom` is null or either angle is null; else with `d` = the absolute angle between
  course and bearing (0 to 180, modulo 360): 1 when `d < 85`, 2 when `d > 95`, -1 otherwise. `toFrom` itself only
  decides flagged or not (the band is from the angles; at exactly 85° and 95° the result is -1).
- Produces in `LVars.ts`: `LVAR_HSI_TF_FLAGS = "L:KLN89_HSI_TF_FLAGS"`, `LVAR_GPS_WP_BEARING =
  "L:KLN89_GPS_WP_BEARING"`.

- [ ] **Step 1: Unit tests** `describe('toFromOutput')`, `it.each` over (course, bearing, expected), the engine valid
  (`toFrom` true). Right of the course: (0, 84, 1), (0, 86, -1), (0, 94, -1), (0, 96, 2). Left of it: (100, 16, 1),
  (100, 14, -1), (100, 6, -1), (100, 4, 2). Across north: (359, 3, 1), (359, 93, -1), (2, 272, -1), (2, 268, 2). The
  self test: (315, 130, 2). `toFrom` null with (0, 0) → 0; a null course or bearing → 0.
- [ ] **Step 2:** run — fails (no module).
- [ ] **Step 3:** Implement `toFromOutput` with `NavMath.diffAngle` or an explicit modulo; header comment: the +TO/+FROM
  pair P892-32/33, TO within ±85° of the bearing, FROM within ±85° of the reciprocal (IM 1-4, 2-8), the lateral flag
  P891-10/11 and superflag P892-9 separate pins (IM 1-3, 2-6), -1 the KLN 89's own fourth state (spec 4.1), the
  inference that the flag stays valid in the band stated as such.
- [ ] **Step 4: Render tests in `Navigation.test.ts`:**
  - `it('the TO/FROM output: 1 before the waypoint, 2 past it, 0 without an active waypoint', …)`: Direct To to ZZSH
    from HOME, ticks → `written(LVAR_HSI_TF_FLAGS)` 1; `moveAircraft` 5 NM past ZZSH on the course → 2; cancel or a
    power cycle of 6 min → 0.
  - `it('abeam the waypoint the TO/FROM output is -1 while the deviation stays valid', …)`: `directTo(props, from,
    zzsh())` with `from = destination(zzsh, 180, 10)`, then `moveAircraft` to `destination(zzsh, 90, 1)` (bearing to
    ZZSH 270 against a DTK of about 0: 90° apart): `written(LVAR_HSI_TF_FLAGS)` is -1 and `written('GPS IS ACTIVE WAY
    POINT')` is 1.
  - `it('the RMI bearing is the magnetic bearing to the active waypoint, written also without Output.WriteGPSSimVars', …)`:
    magvar 5, Direct To, compare `L:KLN89_GPS_WP_BEARING` in degrees with `fromTo(HOME, zzsh).bearing - 5`; and with the
    WriteGPSSimVars-false panel the LVar is still written while no `GPS ` SimVar is.
  - `it('writes the mode: GPS OBS VALUE, K:GPS_OBS_OFF, GPS IS APPROACH ACTIVE false and GPS APPROACH MODE 0', …)`.
  - `it('a power-off writes the null state of the L:KLN89 outputs, also without Output.WriteGPSSimVars', …)`: after a
    Direct To, power off: `HSI_TF_FLAGS` 0, `GPS_WP_BEARING` 0.
- [ ] **Step 5:** In `KLN89BNavOutputs`: `setToFrom` keeps the engine's value in a field; `setDesiredTrack` keeps
  `dtkTrue`; `setWpBearing` (the last of the three in `NavCalculator.setOutput`; say so in a comment) writes
  `toFromOutput(...)` on `superflag` and the RMI bearing (magnetic with `magvar`, 0 when null) on `obiBus`, then the
  autopilot bearing as now. `setObs` writes `GPS OBS VALUE` on `rs232Out` (0 when null). `setMode` writes as the KLN
  90B's `SensorsOut.setMode`, on `rs232Out` and `approachLamps`, with the KLN 89's comments (RS-232 item t characters c
  and d; P891-17/18). `setAnnunTest` writes nothing, with a comment. `onPowerChange` writes the LVar null state
  (flag 0, bearing 0) whatever `writeGPSSimVars` says; the GPS part stays behind the guard; the null state of the GPS
  SimVars also writes `GPS OBS VALUE` 0, `GPS IS APPROACH ACTIVE` false and `GPS APPROACH MODE` 0 (not
  `K:GPS_OBS_*`, as the KLN 90B).
- [ ] **Step 6:** run the unit and render tests, then `npm test` — pass.
- [ ] **Step 7: Commit** `The KLN 89's TO/FROM output with the band of the real unit, its RMI bearing, course and mode`

### Task 4: The WPT and MSG lamps

**Files:**
- Modify: `src/data/NavOutputs.ts` (`setMessageLight(on: boolean)`, `setWptAlertLight(on: boolean)`),
  `src/controls/StatusColumn.tsx` (`tick`), `src/LVars.ts` (`LVAR_MSG_LIGHT = "L:KLN89_MsgLight"`, `LVAR_WPT_LIGHT =
  "L:KLN89_WptLight"`)
- Test: `test/render/StatusColumn.test.ts` (or a new `test/render/Lamps.test.ts`)

**Interfaces:**
- Consumes: `messagePrompt(handler)` (StatusColumn.tsx), `isWptLightOn(nav, blink)` from
  `@klncore/data/navdata/WaypointAlert`, `props.outputs`.

- [ ] **Step 1: Tests:**
  - `it('the MSG lamp flashes with the prompt while a message is unread and is steady once it is read', …)`: post a
    `OneTimeMessage` (or a lasting test message), tick 4 display ticks, collect `L:KLN89_MsgLight` writes per tick:
    both 0 and 1 appear; open MSG and leave it with a lasting message: every write of 4 ticks is 1; no message: 0.
  - `it('the WPT lamp flashes during the waypoint alert and is off without it', …)`: Direct To near ZZSH so the alert
    runs (as the alert tests of `Navigation`/`ActiveArrow` set it), 4 ticks: 0 and 1 appear; no alert: 0.
  - `it('both lamps go dark at a power-off', …)`.
- [ ] **Step 2:** run — fails.
- [ ] **Step 3:** In `StatusColumn.tick`: MSG on = `nav.isSelfTestActive` or the prompt lit in this phase (flashing:
  `!blink`; steady: true); WPT = `isWptLightOn(props.memory.nav, blink)`. Comments: P891-15 / P891-16, pulled low,
  sinks up to 250 mA (IM 1-3, 2-5); 3-66 for the rules; the AFMS of IM appendix B for flashing and steady. The two
  setters write on the lamp ports; `onPowerChange` writes both false.
- [ ] **Step 4:** run, `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89's WPT and MSG lamps`

### Task 5: The self test

**Files:**
- Modify: `src/pages/startup/SelfTestPage.tsx`, `src/data/CourseMessage.ts`
- Test: `test/render/SelfTestPage.test.ts`, `test/render/CourseMessage.test.ts`

**Interfaces:**
- Consumes: `props.memory.nav.isSelfTestActive` (core `NavState`, reset false at each power-on).

- [ ] **Step 1: Tests:**
  - `it('on the Self Test page the outputs carry the self-test values', …)` with `startedUnit()`, ticks until the Self
    Test page shows plus 2 calculation ticks: `GPS WP DISTANCE` = 34.5 NM in meters; `GPS WP CROSS TRK` positive, half
    of full scale (2.5 NM, right) once settled; `L:KLN89_HSI_TF_FLAGS` 2; `L:KLN89_GPS_WP_BEARING` 130° (magvar 0);
    `GPS APPROACH MODE` 3; `L:KLN89_MsgLight` and `L:KLN89_WptLight` 1 on every tick.
  - `it('Ok? ends the self test', …)`: ENT on `Ok?`, ticks: `isSelfTestActive` false, `GPS APPROACH MODE` 0, the
    lamps 0, `GPS WP DISTANCE` 0.
  - `it('the lamps are lit on Fail too', …)`: the hung boot of session 8b's test (find it in `Boot.test.ts`), the Self
    Test page with `Fail`: lamps 1.
  - `it('a start with the engine running has no self test', …)`: `poweredUnit()`: `isSelfTestActive` false,
    `GPS APPROACH MODE` never 3.
  - `it('an engine-running start after a hung boot runs the self test until Ok?', …)` (Review Focus 3).
  - In `CourseMessage.test.ts`: `it('the self test leaves no track behind: the first Direct To after it compares
    against no track', …)`: after `Ok?` and the start-up, a Direct To with DTK near 315° posts `GPS Course is` as the
    first Direct To after a power-on does (compare with the existing first-Direct-To test).
- [ ] **Step 2:** run — fails.
- [ ] **Step 3:** `SelfTestPage` constructor sets `props.memory.nav.isSelfTestActive = true` (comment: 3-3, IM 2-66 to
  2-68; the KLN 90B's `SelfTestLeftPage`); the `Ok?` callback clears it before replacing the page. `CourseMessage.tick`
  does not record a track while `isSelfTestActive` (comment: the engine's fixed 315° of the self test).
- [ ] **Step 4:** run, `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89's self test puts its values on the outputs and lights the lamps`

### Task 6: `L:KLN89_Rs232OutputTransmitted`

**Files:**
- Modify: `src/data/NavOutputs.ts` (`setRs232Transmitting(on: boolean)`), `src/pages/PageManager.ts`
  (`startMainPage`), `src/LVars.ts` (`LVAR_RS232_OUTPUT_TRANSMITTED = "L:KLN89_Rs232OutputTransmitted"`)
- Test: `test/render/Navigation.test.ts` or a new `test/render/Outputs.test.ts`

- [ ] **Step 1: Tests:** false after the boot of a unit that is off; false during the Power-On page; true from the
  Self Test page (`startedUnit()`); true at an engine-running start (`poweredUnit()`); false after a power-off; true
  again after `powerCycleToFrame`.
- [ ] **Step 2:** run — fails.
- [ ] **Step 3:** `KLN89BNavOutputs` writes false at construction and at every power change, on the `sim` port
  (fictional: no pin says a transmitter sends; spec 4.3; the KLN 90B's `TransmitterStatus`); `PageManager.startMainPage`
  calls `props.outputs.setRs232Transmitting(true)` (the one place the boot ends, both paths).
- [ ] **Step 4:** run, `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89 says whether its RS-232 output transmits`

### Task 7: The aircraft's power: `Input.ElectricitySimVar` and `SimVarSync`

**Files:**
- Create: `src/SimVarSync.ts`
- Modify: `src/settings/KLN89BPlaneSettings.ts` (key, seeding), `src/LVars.ts`
  (`LVAR_ELECTRICITY_INDEX = "L:KLN89_ElectricitySimVarIndex"`), `src/KLN89BCore.ts` (build the sync after the boot's
  awaits, keep a field)
- Test: `test/unit/settings/KLN89BPlaneSettings.test.ts`, `test/render/Power.test.ts`

**Interfaces:**
- Produces: `KLN89BPlaneSettings.input.electricitySimVar: string` (trimmed, default `""`); exported
  `ELECTRICITY_INDEX = /:(\d+)$/`; `class SimVarSync { constructor(powerSupply: PowerSupply, settings:
  KLN89BPlaneSettings, interconnect: Interconnect, tickController: TickController, hardware: Hardware, outputs:
  KLN89BNavOutputs, pageManager: PageManager) }` with `SYNC_TICK = 100` ms via `window.setInterval`, and `public
  tick(): void` (the 100 ms body, callable by tests).

- [ ] **Step 1: Tests:**
  - Parser: `Input.ElectricitySimVar` read and trimmed (`'  ELECTRICAL MAIN BUS VOLTAGE:1 \n'` →
    `'ELECTRICAL MAIN BUS VOLTAGE:1'`), default `''`; the parse seeds `L:KLN89_ElectricitySimVarIndex` with 1 for a name
    ending in `:1` and writes nothing for a name without an index.
  - Power: `it('the unit follows the electricity SimVar: off after the ride-through, on again with it', …)`: panel with
    `<Input><ElectricitySimVar>L:TEST_POWER</ElectricitySimVar></Input>`, `sim.set('L:TEST_POWER','bool',1)`, power on
    by the knob, start-up; set 0, advance 1400 ms: still on; advance 200 ms more: off (`NullPage` / blank screen); set 1:
    the Power-On page.
  - `it('a short loss of power during the start-up rides through', …)` ("Left for later"): during the Power-On page,
    0 for 1000 ms, then 1: the start-up goes on to the Self Test page.
  - `it('the index override switches the circuit', …)`: name `L:TEST_BUS:1`, `sim.set('L:TEST_BUS:1', …, 1)`,
    `sim.set('L:TEST_BUS:2', …, 0)`; write `L:KLN89_ElectricitySimVarIndex` 2 → off after the ride-through.
  - Review Focus 5: `it('an electricity SimVar that stays false keeps the unit off, and the boot finishes', …)`.
  - Without the key the knob alone switches the unit (the existing power tests stay green).
- [ ] **Step 2:** run — fails.
- [ ] **Step 3:** Parse the key as the KLN 90B (`kln90b/src/settings/KLN90BPlaneSettings.ts:171`, `:308`), seeding
  after the parse. `SimVarSync.tick` reads the power through `interconnect.power` (`//Real unit: P892-19 11 to 33 V DC,
  P892-20 ground (IM 1-1, 2-7)`), applies the index override as `kln90b/src/SimVarSync.ts:34-42`, and calls
  `powerSupply.setElectricityAvailable`. `KLN89BCore` builds it after the boot's awaits (comment: spec 7.1, the KLN
  90B's order). Tests drive it with the fake timers (the interval) or `tick()`.
- [ ] **Step 4:** run, `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89 follows the aircraft's power`

### Task 8: Hot swap: `L:KLN89_Disabled`

**Files:**
- Modify: `src/SimVarSync.ts`, `src/Hardware.ts` (`isDisabled: boolean`, doc comment as the KLN 90B's
  `Hardware.isDisabled`), `src/KLN89BCore.ts` (`onInteractionEvent` drops everything while disabled),
  `src/data/NavOutputs.ts` (the power change skips the GPS part while disabled), `src/LVars.ts`
  (`LVAR_DISABLE = "L:KLN89_Disabled"`)
- Test: `test/render/HotSwap.test.ts` (new), `test/unit/InputsTick.test.ts` or the new file for `onTicksStopped`

**Interfaces:**
- Consumes: `TickController.setEnabled(enabled: boolean)` (core), `PageManager` keyboard leave (find the method that
  ends keyboard mode; `toggleKeyboard` only when active, or add `resetKeyboard()` as the KLN 90B's).
- Produces: `KLN89BNavOutputs` reads `hardware.isDisabled` (pass `Hardware` to its constructor) in its power change.

- [ ] **Step 1: Tests** (`describe('hot swap')`):
  - `it('disabling stops the ticks, releases the GPS and drops every event', …)`: powered unit, Direct To; set
    `L:KLN89_Disabled` 1, advance 100 ms; `written('GPS OVERRIDDEN')` 0; `writeCount('GPS WP DISTANCE')` unchanged over
    8 ticks; the screen unchanged after `panel.power()` and `panel.inner(1)`.
  - `it('disabling stops the receiver's tracking through InputsTick.onTicksStopped', …)` ("Left for later"): spy on
    `props.gps.onTicksStopped` (or the observable effect the receiver has), expect one call at the disable.
  - `it('enabling claims the GPS again and writes its null state once, and the ticks resume', …)`.
  - `it('a power change while disabled does not claim the GPS, and still writes the L:KLN89 null state', …)`: disable,
    switch the electricity SimVar off past the ride-through: `GPS OVERRIDDEN` stays 0, `L:KLN89_HSI_TF_FLAGS` 0.
  - With `Output.WriteGPSSimVars` false, disabling writes no `GPS OVERRIDDEN`.
- [ ] **Step 2:** run — fails.
- [ ] **Step 3:** `SimVarSync.setDisabled(disabled)` after `kln90b/src/SimVarSync.ts:76-97`, without the flight plan
  and failure parts; the only read of the LVar is in `tick` (comment: #138, the gates read `Hardware.isDisabled`).
  `KLN89BCore.onInteractionEvent` returns first thing while `hardware.isDisabled`.
- [ ] **Step 4:** run, `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89 can be taken out for hot swapping`

### Task 9: The overrides `ObsSource` and `WriteGpsSimvars`

**Files:**
- Modify: `src/SimVarSync.ts`, `src/settings/KLN89BPlaneSettings.ts` (seed both LVars), `src/LVars.ts`
  (`LVAR_OBS_SOURCE = "L:KLN89_ObsSource"`, `LVAR_GPS_SIMVARS = "L:KLN89_WriteGpsSimvars"`), `src/data/NavOutputs.ts`
  (`writeGpsNullState()` public for the switch-on)
- Test: `test/render/Overrides.test.ts` (new), the parser test

- [ ] **Step 1: Tests:**
  - Parser seeds `L:KLN89_ObsSource` with `Input.ObsSource` and `L:KLN89_WriteGpsSimvars` with
    `Output.WriteGPSSimVars`.
  - `it('ObsSource switches the indicator the course is read from', …)`: set `Nav OBS:1` 100 and `Nav OBS:2` 200 (what
    `IndicatorInputs` reads), with the GPS displayed (`GPS DRIVES NAV1` 1), write the LVar 2, advance 100 ms and a calculation tick:
    `props.indicator.obsMag` 200.
  - `it('WriteGpsSimvars off stops the GPS SimVars and releases the GPS; on claims it and writes the null state once', …)`:
    this pins the guard of `onPowerChange` ("Left for later"): with the override off, a power cycle writes no `GPS `
    SimVar.
  - Review Focus 4: `it('WriteGpsSimvars switched on while disabled does not claim the GPS; the resume does', …)`.
- [ ] **Step 2:** run — fails.
- [ ] **Step 3:** In `SimVarSync.tick`, after `kln90b/src/SimVarSync.ts:56-70` without the flight plan and failure
  parts: `settings.input.obsSource` from the LVar; `writeGPSSimVars` from the LVar, and on a change, unless disabled,
  `GPS OVERRIDDEN` to the new value through `interconnect.sim`, and on the switch-on `outputs.writeGpsNullState()`.
  Comments: fictional runtime overrides of the panel.xml keys.
- [ ] **Step 4:** run, `npm test` — pass.
- [ ] **Step 5: Commit** `The KLN 89 takes the runtime overrides of the course source and the GPS SimVars`

### Task 10: The flight test

**Files:**
- Modify: `test/flight/DirectTo.test.ts`

- [ ] **Step 1:** Extend `'the aircraft turns onto the direct course and holds it; …'` or add `it('the outputs follow
  the Direct To: TO before the waypoint, the RMI bearing toward it, the WPT lamp before it, FROM past it', …)`: sample
  each simulated second `L:KLN89_HSI_TF_FLAGS`, `L:KLN89_GPS_WP_BEARING`, `L:KLN89_WptLight`; assert TO (1) while more
  than 2 NM before the waypoint, the bearing within 2° of the computed magnetic bearing from the aircraft, the lamp seen
  both 1 and 0 in the alert's seconds before the waypoint and 0 earlier, and FROM (2) 3 NM past it.
- [ ] **Step 2:** `npx vitest run --project flight` — pass.
- [ ] **Step 3: Commit** `A flight test of the KLN 89's outputs`

### Task 11: The documents

**Files:**
- Create: `kln89/docs/aircraft-interface.md`
- Modify: `kln89/CLAUDE.md` (the identity, the LVars out of "Temporary: borrowed", the storage prefix `KLN89.`, the
  outputs, power, hot swap, overrides, `PageProps.outputs`), `kln89/docs/architecture.md` (the outputs, `SimVarSync`),
  `kln89/docs/roadmap.md` (block 9 done, "Left for later" under session 9 emptied, the identity change noted under
  block 22, the session-19 entries for ARM/ACTV and FCS LOC ENG kept), root `CLAUDE.md` (the project table row)

- [ ] **Step 1:** `aircraft-interface.md`: the H events (borrowed, `HEvents.ts`), every `L:KLN89_*` LVar with
  direction, unit and meaning (the TO/FROM table with -1), the GPS SimVars written and their meaning, the panel.xml
  keys (`Approval`, `Input.AltimeterInterfaced`, `Input.ObsSource`, `Input.ElectricitySimVar`,
  `Output.WriteGPSSimVars`) and the instrument name `KLN89`, what the KLN 89 does not have (roll steering, ARINC 429
  LVars, AnnunTest, brightness, times) and why. Generic: no counts of the lists.
- [ ] **Step 2:** The other documents as listed; the roadmap's close as "How a session runs" step 6 says.
- [ ] **Step 3:** `npm run typecheck`, `npm test` (kln89), `npm run build -w kln89` from the root — pass.
- [ ] **Step 4: Commit** `The documents of session 9 of the KLN 89`
