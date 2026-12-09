# Session 16 of the KLN 89: the remaining SET and OTH pages — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SET 3, SET 10 with the bus monitor, SET 11 with the display's brightness, OTH 6, the fuel pages OTH 7 to 10
with the Fuel on Board page, the air data pages, the heading input (NAV 4 heading up, CAL 7) and their `panel.xml` keys.

**Architecture:** The KLN 90B's `FuelComputer` is cut free of the KLN 90B's types and moved to `klncore`; the KLN 89
builds it, the new `BusMonitor` and `BrightnessManager`, and its own pages on the core's `Airdata`, `IndicatorInputs`
and `Wind.ts`. The OTH slots are built from the configuration. Every page follows the existing KLN 89 page pattern
(`FourLinePage`, `UIElementChildren`, `CursorController`, `StepField`, `KnobSelect`, `Button`, `TextDisplay`; `Set9Page`
is the model).

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent JSX), Vitest (unit, render, flight stages).

**Spec:** `kln89/docs/superpowers/specs/2026-12-09-session-16-set-oth-design.md` (read it before every task; section
numbers below are its sections).

## Global Constraints

- Branch `kln89-session-16`; never push; commit messages are plain sentences ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `target: es2017`, Coherent GT: no `flatMap`, `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally`, no
  `!await`, no regex named groups or lookbehinds. `npm run typecheck -w kln89` checks `tsconfig.src.json`.
- Every value read from or written to the aircraft carries a `//Real unit:` comment: the `Interconnect` port, the pin
  or RS-232 format and bytes, and the IM page, or "fictional" with what it stands for (design 16a).
- Page numbers in comments are KLN 89 guide pages (`3-67`); in `klncore` every page number names its guide
  (`KLN 89 3-67`, `KLN 90B 5-40`). Never copy guide text; cite and paraphrase.
- Special glyphs as `\u` escapes; after editing, search `src/` and `test/` for characters above U+007F with Node.
- DOM changes only in display ticks. Storage keys start with `KLN89.`. No counts in prose for things that grow.
- The cut and the move are commits of their own; the KLN 90B's tests pass unchanged after each.
- Run after every task: `npm test -w kln89`; after tasks 1, 2 also `npm test -w klncore` and `npm test -w kln90b`;
  before the last commit `npm run typecheck` and `npm run build` (root).
- Bus alert defaults: 10.0 V, 15 s; ranges 0 to 33 V, 0 to 99 s. Fuel on board and reserve 0 to 9999, wrapping.
- Brightness: fraction 0 at sensor ≤ 1, 1 at ≥ 2000, linear in log10 between; time constant 2 s; step minimum
  `0.35 * (1 / 0.35) ^ ((n - 1) / 8)`; opacity `minimum * (1 / minimum) ^ fraction` on `.glow` only.

## Review Focus

1. **A twin and a four-engine aircraft on OTH 9 and 10:** the trainer showed only a single. A twin shows `Engine 1`,
   `Engine 2`, `Total`; three or more engines show the single layout with the sum of all engines (the core's rule,
   `realNumberOfEngines !== 2`). Test in Task 10.
2. **SET 8 switched while a fuel or air data page shows:** OTH 8's range and `NM/`/`km/`, OTH 11's speed unit and OTH
   12's `ft`/`m` follow at the next display tick. Tests in Tasks 9 and 10.
3. **A bus voltage SimVar the aircraft does not drive** (reads 0, the Duke's avionics bus): SET 10 shows dashes and no
   `Low Bus Voltage` ever comes, also with the alert on for minutes. Test in Task 6.
4. **No AIRAC cycle** (`FLIGHT NAVDATA DATE RANGE` empty or unparseable): OTH 6's DB line shows dashes for the year and
   cycle instead of throwing. Test in Task 8.
5. **`AMBIENT LIGHT SENSOR` reads `NaN`, a negative or 0:** the brightness stays finite: NaN counts as full
   brightness, 0 and negatives as the night minimum. Test in Task 7.

---

### Task 1: Cut `FuelComputer` free of the KLN 90B's types (in `kln90b`, no behavior change)

**Files:**
- Create: `klncore/src/inputs/FuelComputerSettings.ts`
- Modify: `kln90b/src/Sensors.ts` (class `FuelComputer`), `kln90b/src/settings/KLN90BPlaneSettings.ts` (enums now
  imported and re-exported), `klncore/src/settings/CoreUserSettings.ts`, `kln90b/src/settings/KLN90BUserSettings.ts`
  (types only), `kln90b/src/KLN90BCore.ts` or wherever `SensorsIn` builds it (passes `{maxFob: 99999}`)
- Test: `kln90b/test/unit/Sensors.test.ts` (unchanged, must stay green)

**Interfaces:**
- Produces, in `klncore/src/inputs/FuelComputerSettings.ts`:
  - `export const enum FuelUnit { GAL = "GAL", IMP = "IMP", L = "L", KG = "KG", LB = "LB" }` and
    `export const enum FuelType { AVGAS = "AVGAS", JET_A1 = "JET_A1", JET_B = "JET_B" }` — the KLN 90B's enums moved
    verbatim (same members, same values).
  - `export interface FuelComputerSettings { input: { fuelComputer: { isInterfaced: boolean; unit: FuelUnit; type:
    FuelType; fobTransmitted: boolean; fuelUsedTransmitted: boolean } } }`
  - `export interface FuelComputerOptions { maxFob: number }`
- `CoreUserSettingsTypes` gains `fuelOnBoard: number` and `fuelUsedSample: number` (doc comments naming
  `FuelComputer`).
- `FuelComputer` constructor becomes
  `(settings: FuelComputerSettings, ports: AircraftInputPorts, userSettings: UserSettingManager<CoreUserSettingsTypes>, options: FuelComputerOptions)`;
  `enterFob` clamps to `options.maxFob`.

- [ ] **Step 1:** Run `npm test -w kln90b` and note it is green (baseline).
- [ ] **Step 2:** Make the type changes above; `KLN90BPlaneSettings.ts` re-exports the enums from the core file so no
  other KLN 90B import changes.
- [ ] **Step 3:** Run `npm run typecheck -w kln90b`, `npm test -w kln90b`, `npm test -w klncore`. Expected: all green,
  no test file changed.
- [ ] **Step 4:** Commit `Cut the KLN 90B's fuel computer free of its plane settings, ports and user settings`.

### Task 2: Move `FuelComputer` to the core

**Files:**
- Create: `klncore/src/inputs/FuelComputer.ts` (the class, unchanged but for imports and comments naming both IMs:
  `KLN 90B Installation manual A-10` beside `KLN 89 IM A-2` etc.)
- Create: `klncore/test/unit/inputs/FuelComputer.test.ts` (the two `describe` blocks of `kln90b/test/unit/Sensors.test.ts`
  that test `FuelComputer`, moved; their assertions unchanged)
- Modify: `kln90b/src/Sensors.ts` (class removed, import from `@klncore/inputs/FuelComputer`), every KLN 90B import of it,
  `kln90b/test/unit/Sensors.test.ts` (blocks removed)

**Interfaces:**
- Produces: `import {FuelComputer} from "@klncore/inputs/FuelComputer"` with the constructor of Task 1 and the public
  members `numberOfEngines`, `fob`, `fuelFlow1`, `fuelFlow2`, `fuelUsed1`, `fuelUsed2`, `tick()`, `enterFob(fob)`,
  `getTotalFuelFlow()`, `getTotalFuelUsed()`, `reset(evt: PowerEventData)`.

- [ ] **Step 1:** `git mv` the file content as one change (keep the class text so git sees a rename of the test's
  history where possible); fix imports.
- [ ] **Step 2:** Add one core test: `enterFob clamps to the option's maxFob` — `maxFob: 9999`, `enterFob(12345)` gives
  `fob === 9999`; `enterFob(-1)` gives `0`.
- [ ] **Step 3:** Run `npm test -w klncore`, `npm test -w kln90b`, `npm run typecheck`. Expected: green.
- [ ] **Step 4:** Commit `Move the fuel computer to the core`.

### Task 3: The KLN 89's configuration keys and the heading override

**Files:**
- Modify: `kln89/src/settings/KLN89BPlaneSettings.ts`, `kln89/src/SimVarSync.ts`, `kln89/src/LVars.ts`
  (`LVAR_HEADING_INPUT = "L:KLN90B_HeadingInput"`), `kln89/docs/aircraft-interface.md`
- Test: `kln89/test/unit/settings/KLN89BPlaneSettings.test.ts` (extend), `kln89/test/render/Overrides.test.ts` (extend)

**Interfaces:**
- `KLN89BPlaneSettings` now extends `FuelComputerSettings` too, and `input` gains:
  `fuelComputer: {…, fullFuel: number | null}` (null = take the aircraft's capacity at the boot),
  `busVoltageSimVar: string`, `busVoltageAlert: number`, `busVoltageAlertDelay: number`;
  `airdata: {isInterfaced, baroSource}` and `headingInput`, `headingSimVar` now parsed.
- `input.headingInput` is true only when `Input.HeadingInput` names a heading **and** `Input.Airdata.IsInterfaced` is
  true; otherwise a problem is reported (`reader.reject` style of #360) and it is false. A private field
  `headingConfigured: boolean` (true only with both) is exported on the settings as
  `input.headingConfigured` for `SimVarSync`.
- `SimVarSync.tick` reads `LVAR_HEADING_INPUT` into `settings.input.headingInput`, and-ed with `headingConfigured`; the
  parser seeds the LVar with `headingInput`.

- [ ] **Step 1: Write the failing tests** (`KLN89BPlaneSettings.test.ts`):
  - `defaults without keys`: `fuelComputer` = `{isInterfaced: false, unit: 'GAL', type: 'AVGAS', fobTransmitted: true,
    fuelUsedTransmitted: true, fullFuel: null}`, `airdata` `{isInterfaced: false, baroSource: 0}`, `headingInput`
    false, `busVoltageSimVar` `'ELECTRICAL MAIN BUS VOLTAGE'`, `busVoltageAlert` `10`, `busVoltageAlertDelay` `15`,
    `problems` empty.
  - `reads every key` with all keys set (`Unit` `KG`, `FullFuel` `120`, `BaroSource` `1`, `HeadingInput` `true`,
    `BusVoltageAlert` `24.5`, `BusVoltageAlertDelay` `5`).
  - `HeadingInput without the air data computer is a problem and stays off`: `headingInput` false, one problem naming
    `Input.HeadingInput`.
  - `fuel keys without IsInterfaced are a problem` (as the KLN 90B's #360 test).
  - `BusVoltageAlert 40 and Delay 120 are rejected to their defaults`.
- [ ] **Step 2:** `Overrides.test.ts`: `L:KLN90B_HeadingInput on without an air data computer leaves the heading off`;
  `with an air data computer the LVar switches the heading` (read `props().indicator.isHeadingAvailable()` after a
  calculation tick, with `PLANE HEADING DEGREES GYRO` set in the fake sim).
- [ ] **Step 3:** Run `npx vitest run test/unit/settings test/render/Overrides.test.ts` in `kln89`. Expected: FAIL.
- [ ] **Step 4:** Implement the parser (take over `getHeadingSimVar` and the fuel parsing from
  `KLN90BPlaneSettings.ts`, drop the ARINC 429 interface keys) with a `//Real unit:` comment per key as in design 13.
- [ ] **Step 5:** Implement the override in `SimVarSync`.
- [ ] **Step 6:** Run the tests: PASS. Update `aircraft-interface.md` (each key, its default, the heading's condition,
  the LVar).
- [ ] **Step 7:** Commit `The KLN 89's keys of the fuel computer, the air data computer, the heading input and the bus monitor`.

### Task 4: The fuel computer in the KLN 89

**Files:**
- Modify: `kln89/src/KLN89BCore.ts`, `kln89/src/InputsTick.ts`, `kln89/src/pages/Page.tsx` (`PageProps.fuelComputer:
  FuelComputer`), `kln89/src/settings/KLN89BUserSettings.ts` (`fuelOnBoard` 0, `fuelUsedSample` -1, `fuelReserve` 0)
- Test: `kln89/test/render/FuelComputer.test.ts` (new), `kln89/test/render/Storage.test.ts` (extend)

**Interfaces:**
- Produces: `props.fuelComputer` (the core class, `maxFob: 9999`), ticked in `InputsTick.tick()` after
  `airdata.tick()`; reset on every power event; `fuelReserve` user setting.
- The engine-running start (`KLN89BCore`, after `forceReadyToUse`): when `fuelComputer.isInterfaced &&
  !fobTransmitted`, `fuelComputer.enterFob(<FUEL TOTAL QUANTITY WEIGHT in the fuel unit>)` with a `//Real unit:
  fictional, the pilot's entry on the Fuel on Board page` comment. Add a public
  `FuelComputer.convertFromPounds(pounds: number): number` in the core if the unit conversion is not reachable
  otherwise (then a core test: `100 lb AVGAS in GAL` equals the SDK's conversion).
- `fullFuel` null resolves at the boot to `round(FUEL TOTAL CAPACITY gallons → unit)`, capped at 9999, stored on the
  settings object.

- [ ] **Step 1: Failing tests** (`FuelComputer.test.ts`, a fuel panel with `FOBTransmitted false`):
  `an engine-running start enters the aircraft's fuel` — fake `FUEL TOTAL QUANTITY WEIGHT` 600 lb, unit `LB`:
  `props().fuelComputer.fob === 600`; `a start by the knob keeps the stored fuel on board` — storage `fuelOnBoard` 42:
  42; `fullFuel defaults to the aircraft's capacity` — `FUEL TOTAL CAPACITY` 100 gallons, unit `GAL`: 100;
  `FOBTransmitted true reads the received fuel` — 600 lb, `LB`: 600 after one calculation tick.
- [ ] **Step 2:** `Storage.test.ts`: `fuelOnBoard`, `fuelUsedSample`, `fuelReserve` saved under `KLN89.`, the KLN 90B's
  keys untouched.
- [ ] **Step 3:** Run: FAIL. **Step 4:** Implement. **Step 5:** Run: PASS.
- [ ] **Step 6:** Commit `The KLN 89 reads the fuel computer`.

### Task 5: SET 3

**Files:**
- Create: `kln89/src/pages/Set3Page.tsx`; Modify: `kln89/src/pages/PageTrees.ts` (`[3, 16]` → `Set3Page`)
- Test: `kln89/test/render/Set3Page.test.ts`

**Interfaces:** `export class Set3Page extends FourLinePage` (`pageType 'SET'`, `pageNumber 3`), a private `step: 0 | 1 | 2`.

- [ ] **Step 1: Failing tests** (page area rows, cells 7 to 22):
  - `shows the start`: `[' Update DB on   ', ' ground only    ', 'Key   E507FB92  ', 'Update pub DB?  ']`
    (check the trainer's cells in design 6; the key at cells 13 to 20 of the screen).
  - `CRSR puts the cursor on Update pub DB?` (cursor cells `r3 0-13` in page area cells; the prompt's look: dark as a
    whole on the dark tick) and the outer knob counter-clockwise reaches `Leg`.
  - `ENT shows the load time and Approve?` (figure 2-4 text: rows `Estimated load`, `time:       5 min`, blank,
    ` Approve?`; the cursor on `Approve?`).
  - `ENT on Approve? shows Data Loader Not Ready` (centered in rows 1 and 2), the cursor off.
  - `CLR steps back` from screen 3 to 2, 2 to 1, and on screen 1 with the cursor on turns it off.
  - `the page shown again starts at the start` (leave by the outer knob with the cursor off, come back).
  - `navigation goes on` (`props().memory.nav` still active-waypoint after screen 3; a Direct To set before stays).
- [ ] **Step 2:** Run: FAIL. **Step 3:** Implement with a class doc comment of the cell layout (as `Set9Page`).
- [ ] **Step 4:** Run: PASS. **Step 5:** Commit `SET 3 of the KLN 89: the data base update to Data Loader Not Ready`.

### Task 6: The bus monitor and SET 10

**Files:**
- Create: `kln89/src/data/BusMonitor.ts`, `kln89/src/pages/Set10Page.tsx`
- Modify: `KLN89BCore.ts` (build, tick after `InputsTick`, message pushed to `persistentMessages`, `PageProps.busMonitor`),
  `KLN89BUserSettings.ts` (`busAlertEnabled` false), `PageTrees.ts`
- Test: `kln89/test/unit/data/BusMonitor.test.ts`, `kln89/test/render/Set10Page.test.ts`, `Storage.test.ts`

**Interfaces:**
- `export class BusMonitor implements CalcTickable` with
  `constructor(settings: KLN89BPlaneSettings, interconnect: Interconnect, enabled: UserSetting<boolean>, now: () => number)`,
  `readonly message: Message` (`['Low Bus Voltage', 'Check Charging System']`, a flag message as `ModeMessages`'
  `FlagMessage`), `get voltage(): number | null` (null when ≤ 0 or > 99.9), `tick()`, `onPowerOff()`.
- Time is the receiver's (`gps.timeZulu`), so a paused sim stops the delay, as `ADJUST_COURSE_DELAY` does.

- [ ] **Step 1: Failing unit tests** (`BusMonitor.test.ts`, a fake port and clock):
  `posts after the delay` — 9.0 V with alert 10.0 and delay 15: flag false at 15 s, true at 16 s;
  `not while the alert is off`; `goes when the voltage recovers` (10.1 V: false at the next tick);
  `0 V is invalid: voltage null and never a message` (10 minutes at 0); `a reading above 99.9 V is null`;
  `an invalid reading restarts the delay` (9 V 10 s, 0 V 1 s, 9 V 10 s: false).
- [ ] **Step 2: Failing render tests** (`Set10Page.test.ts`): the off page
  `[' BUS MONITOR    ', 'Bus Volt   28.5V', 'Alert Volt OFF  ', '                ']` (the trainer's cells; confirm in
  `report-session-15-set9.md`), the inner knob toggling `OFF` ↔ `10.0V` with `Alert Delay 15S` in row 3, CRSR landing
  on the value, `0 V shows dashes` (`Bus Volt  --.-V`), `Low Bus Voltage` on the message page after 16 s at 9 V, a
  custom `Input.BusVoltageAlert` 24.0 shown as `24.0V`.
- [ ] **Step 3:** Run: FAIL. **Step 4:** Implement (read through `interconnect.power`, comment P892-19, IM 1-1, 2-7;
  the values MNT 4, IM 2-64). **Step 5:** Run: PASS.
- [ ] **Step 6:** Commit `SET 10 of the KLN 89 and the bus voltage monitor`.

### Task 7: SET 11 and the brightness

**Files:**
- Create: `kln89/src/pages/Set11Page.tsx`, `kln89/src/services/BrightnessManager.ts`
- Modify: `KLN89BCore.ts` (built at init with the user settings, added to the display tickables of `TickController`),
  `KLN89BUserSettings.ts` (`minBrightness` 4), `PageTrees.ts`
- Test: `kln89/test/unit/services/BrightnessManager.test.ts`, `kln89/test/render/Set11Page.test.ts`,
  `kln89/test/render/Display.test.ts` (extend)

**Interfaces:**
- `export function stepMinimum(step: number): number`, `export function sensorFraction(smoothedLog10: number): number`,
  `export class BrightnessManager` with `constructor(minBrightness: UserSetting<number>, readSensor: () => number)` and
  `tick(blink: boolean)` (a display tickable: reads the sensor, smooths with dt from the tick period 250 ms, writes
  `style.opacity` of `.glow` with 3 decimals only on change), `get opacity(): number`.
- The sensor read: `SimVar.GetSimVarValue('AMBIENT LIGHT SENSOR', 'number')` with `//Real unit: fictional, the
  photocell in the bezel's upper left (3-9), inside the unit`.

- [ ] **Step 1: Failing unit tests:** `stepMinimum(1) ≈ 0.35`, `stepMinimum(4) ≈ 0.519` (`toBeCloseTo(0.519, 3)`),
  `stepMinimum(9) === 1`, `stepMinimum(0) ≈ 0.3075`; `sensorFraction(log10(1)) === 0`, `sensorFraction(log10(2000)) ===
  1`, `sensorFraction(log10(sqrt(2000))) ≈ 0.5`; `a night value gives the step's minimum`, `a day value gives 1`,
  `100000 gives 1`, `NaN gives 1`, `0 and -5 give the minimum`; `the smoothing reaches 63 % of a step in 2 s` (8 ticks);
  `the style is written only on change` (spy on a fake `.glow`).
- [ ] **Step 2: Failing render tests:** `Set11Page`: rows `['  MIN DISPLAY   ', ' BRIGHTNESS ADJ ', '                ',
  '      4 Default ']` (value in screen cell 13; confirm `Default`'s cells against figure 3-25), CRSR on the value, the
  inner knob 4 → 5 (no `Default`) and stopping at 9 and 0, kept in storage. `Display.test.ts`: `the lit layer is dimmed
  and the root stays opaque` — sensor 0.05 and step 4: `.glow` opacity `0.519`, `.kln89b` computed background black and
  no opacity.
- [ ] **Step 3:** Run: FAIL. **Step 4:** Implement. **Step 5:** Run: PASS.
- [ ] **Step 6:** Commit `SET 11 of the KLN 89 and the display's brightness by its photocell`.

### Task 8: OTH 6

**Files:**
- Create: `kln89/src/pages/Oth6Page.tsx`; Modify: `klncore/src/data/navdata/Database.ts` (`public readonly cycleIdent:
  string | null`, `AiracCycle.ident`, null when the cycle is unknown), `PageTrees.ts`
- Test: `kln89/test/render/Oth6Page.test.ts`, `kln89/test/unit/pages/Oth6Page.test.ts` (the pure helpers),
  `klncore/test/unit/data/...Database` test if one exists (else add one for `cycleIdent`)

**Interfaces:** `export function hostVersion(version: string): string` (dots to dashes, zeros in front to 10) and
`export function dbNumber(cycleIdent: string | null): string` (`'23-088' + ident`, `'23-088----'` for null), both in
`Oth6Page.tsx`.

- [ ] **Step 1: Failing tests:** `hostVersion('0.0.1') === '000000-0-1'`, `hostVersion('2.3B3') === '000002-3B3'`;
  `the package version fits in 10 characters` (read `kln89/package.json`'s version, `hostVersion(v).length === 10`);
  `dbNumber('2513') === '23-0882513'`, `dbNumber(null) === '23-088----'`; render:
  `[' SW REVISION    ', ' Host 000000-0-1', ' Rcvr 01621-0001', ' DB 23-088YYCC  ']` with the ident of the harness's
  `navdataRange` (`DEFAULT_NAVDATA_RANGE` `MAY15JUN12/26` → its ident from the SDK), and with an empty `navdataRange` the
  dashed form. The comment of design 9 (class 23/71, regions 085 to 088) is in the source.
- [ ] **Step 2:** Run: FAIL. **Step 3:** Implement. **Step 4:** Run `npm test -w kln89` and `-w klncore`: PASS.
- [ ] **Step 5:** Commit `OTH 6 of the KLN 89: the software status`.

### Task 9: The OTH slots by the configuration and the air data pages

**Files:**
- Create: `kln89/src/pages/AirdataPages.tsx` (`Airdata1Page`, `Airdata2Page`)
- Modify: `kln89/src/pages/PageTrees.ts` (`buildPageTree(props)` builds OTH by design 10; fuel slots added by Task 10)
- Test: `kln89/test/render/OthPages.test.ts`, `kln89/test/render/AirdataPages.test.ts`

**Interfaces:**
- `Airdata1Page`, `Airdata2Page extends FourLinePage`, `pageType 'OTH'`, `pageNumber` from the configuration in the
  constructor (`fuel ? 11 : 7`, `fuel ? 12 : 8`); no own field.
- `buildPageTree(props)` returns the tree with OTH = `[Oth1, Oth2, Oth3 placeholder, Oth4, Oth5, Oth6, ...fuelPages,
  ...airdataPages]`; Task 10 provides `FUEL_PAGES`.
- The wind: the core's `Wind.ts` as `Cal7Page` calls it, the heading `props.indicator.headingGyro` made true by
  `props.magvar` at `props.gps.coords`; `Headwind`/`Tailwind` = GS − TAS, `Tailwind` when ≥ 0.

- [ ] **Step 1: Failing tests** (`OthPages.test.ts`): the walk of the inner knob from OTH 1 in each configuration of
  design 10 reads the ids `OTH 1`… and wraps to `OTH 1` (neither: last `OTH 6`; air data only: `OTH 7`, `OTH 8`; both:
  `OTH 12` last, after Task 10 the fuel ids too — write the both-case now with the fuel ids and mark it `it.todo` until
  Task 10, then turn it on there).
- [ ] **Step 2: Failing tests** (`AirdataPages.test.ts`, air data panel, fake `AIRSPEED TRUE` 225, `AIRSPEED MACH` 0.28,
  `AMBIENT TEMPERATURE` 5, `TOTAL AIR TEMPERATURE` 8, pressure altitude 8700 ft — the SimVars `Airdata` reads):
  page 1 `['TAS       225kt', 'Mach      0.28 ', blank, blank]` (cells per the trainer: value 18 to 20, unit 21 and 22);
  with a heading (`Input.HeadingInput true`, heading set, a fix, GS and track): row 2 `Tailwind  36kt`-style and row 3
  `Wind 135°t 110kt`-style values computed by an independent wind triangle in the test; without a fix the wind dashed;
  `km` in SET 8 gives `k/h`… as `props().unitFormat.speedUnit()`. Page 2: `SAT    5°C`, `TAT    8°C`, `Prs  8700ft`,
  `Den` = CAL 5's density altitude for 8700 ft and 5 °C, rounded to 100 ft; in meters to 10 m. A value too wide is
  dashed (TAS 1000 kt).
- [ ] **Step 3:** Run: FAIL. **Step 4:** Implement with cell-layout doc comments. **Step 5:** Run: PASS.
- [ ] **Step 6:** Commit `The KLN 89's OTH pages by the configuration, and the air data pages`.

### Task 10: The fuel pages OTH 7 to 10

**Files:**
- Create: `kln89/src/data/FuelPlanning.ts` (pure arithmetic), `kln89/src/pages/FuelPages.tsx` (`Oth7Page`, `Oth8Page`,
  `Oth9Page`, `Oth10Page`, `export const FUEL_PAGES`)
- Modify: `PageTrees.ts`; `test/render/OthPages.test.ts` (turn the both-case on)
- Test: `kln89/test/unit/data/FuelPlanning.test.ts`, `kln89/test/render/FuelPages.test.ts`

**Interfaces:**
- `FuelPlanning.ts`: `fuelRequired(flow: number | null, eteSeconds: number | null): number | null`,
  `landingFuel(fob, required)`, `extraFuel(landing, reserve)`, `enduranceSeconds(fob, reserve, flow)` (≥ 0),
  `rangeDistance(enduranceSeconds, gs)`, `efficiency(gs, flow)`, and `formatFuel(value: number | null, cells: number):
  string` (right-aligned, `-` for negatives, dashes when null or too wide), `formatEndurance(seconds | null): string`
  (`H:MM` right-aligned in 5, `--:--`), `formatEfficiency(value | null): string` (one decimal below 100 in 4 cells).
- ETE: `props.memory.nav.eteToDest` (null when the core cannot compute it); the destination
  `props.memory.nav.activeWaypoint.getDestination()`; the arrow when it is the active waypoint (as `Nav3Page`).
- `Oth7Page` has two screens (`numPages = 2`, id `OTH+7`); the fuel on board a `StepField(4, …)` only when
  `!fobTransmitted`, stepping `fuelComputer.enterFob` by 1 with wrap 0 ↔ 9999; the reserve a `StepField(4, …)` on the
  `fuelReserve` setting, four digits with leading zeros, the same on OTH 8.

- [ ] **Step 1: Failing unit tests** (`FuelPlanning.test.ts`): the guide's figures as numbers — flow 30/h, ETE 3 h:
  required 90; FOB 126: landing 36; reserve 30: extra 6; FOB 126, reserve 30, flow 29: endurance 3:18 (`'3:18'` after
  formatting, 11880 s → `formatEndurance` truncates to the minute); range at 27.3 kt over that endurance ≈ 90; efficiency
  `6.2` for 180 kt and 29/h; negatives `formatFuel(-12, 5) === '  -12'`; `formatFuel(123456, 5)` dashes; null dashes.
- [ ] **Step 2: Failing render tests** (`FuelPages.test.ts`, a fuel panel `FOBTransmitted false`, unit `GAL`, fake
  `ENG FUEL FLOW PPH:1` and `NUMBER OF ENGINES`):
  - OTH 7 screen 1 without a destination: `[' -----       GAL', 'Fuel OB:       8', 'Fuel Req   -----', 'Ldg Fuel OB-----']`
    (unit label cells per design 11); with a Direct To off the plan: `→` (`\u…` the arrow glyph) and the ident; with
    FPL 0 and a non-last waypoint active: the last ident without the arrow.
  - The fuel on board entry: CRSR on the value, inner 8 → 9, 0 → 9999 counter-clockwise, CLR and ENT change nothing,
    kept after a power cycle; with `FOBTransmitted true` the label `Fuel OB ` and no stop but `Leg`.
  - Screen 2: `Fuel Reserv:0000`, `Extra Fuel -----`; the reserve 0000 → 9999 counter-clockwise; set on OTH 7 shows on
    OTH 8 and back; turning back into OTH 7 lands on screen 2.
  - OTH 8: `Endurance  --:--`, `Range     ----nm`, `NM/GAL      ----` without a flow; with a flow the values; SET 8 km:
    `km` and `km/`.
  - OTH 9 single (rows 1, 2 blank, the total in row 3), twin (`Engine 1`, `Engine 2`, `Total`), four engines (single,
    the sum); OTH 10 the same, and dashes with `FuelUsedTransmitted false`.
- [ ] **Step 3:** Run: FAIL. **Step 4:** Implement. **Step 5:** Run: PASS (and `OthPages` both-case on).
- [ ] **Step 6:** Commit `The fuel pages OTH 7 to 10 of the KLN 89`.

### Task 11: The Fuel on Board page of the start-up

**Files:**
- Create: `kln89/src/pages/startup/FuelOnBoardPage.tsx`
- Modify: `kln89/src/pages/startup/DataBasePage.tsx` (ENT replaces itself with the Fuel on Board page when
  `fuelComputer.isInterfaced && !fobTransmitted`, else pops as now), `MainPage` only if a replace of the top overlay
  is missing (`replaceOverlayPage(page: FullScreenPage)`, popping the top and pushing `page`)
- Test: `kln89/test/render/StartupPages.test.ts` (extend)

**Interfaces:** `export class FuelOnBoardPage extends FullScreenPage`; fields: the value (`StepField(4)`, leading zeros,
`enterFob`), `Full?` and `Ok?` (`Button`s); the cursor starts on `Ok?`.

- [ ] **Step 1: Failing tests:** after the Data Base page's ENT: rows `['    Enter Total FOB    ', '        0042 GAL       ',
  '    Full?              ', '                Ok?    ']` with storage `fuelOnBoard` 42 (unit label cells: a call, the
  figure's `0068 GAL`); the outer knob counter-clockwise `Ok?` → `Full?` → value and stays; inner on the value 42 → 43
  and `props().fuelComputer.fob === 43` at once; ENT on the value moves the cursor to `Ok?`; `Full?` + ENT gives the
  `FullFuel` value and the cursor on `Ok?`; ENT on `Ok?` shows the frame; no page with `FOBTransmitted true`, without a
  fuel computer, and in an engine-running start.
- [ ] **Step 2:** Run: FAIL. **Step 3:** Implement. **Step 4:** Run: PASS.
- [ ] **Step 5:** Commit `The Fuel on Board page of the KLN 89's start-up`.

### Task 12: NAV 4's heading up

**Files:**
- Modify: `kln89/src/settings/KLN89BUserSettings.ts` (`Nav4Orientation = 'N' | 'DTK' | 'TK' | 'HDG'`),
  `kln89/src/pages/Nav4Menu.tsx` (the orientation cycle skips `HDG` while `props.indicator.isHeadingAvailable()` is
  false), `kln89/src/controls/map/Nav4Map.tsx` (`upTrue` for `HDG`: the heading made true; `null` without one → north
  up), `kln89/src/data/Nav4Geometry.ts` (`HDG` uses the track-up pixel and the airplane symbol), `kln89/src/data/Format.ts`
  if the menu's value text needs `HDG`
- Test: `kln89/test/render/pages/Nav4…` (extend the existing NAV 4 menu and map tests)

- [ ] **Step 1: Failing tests:** with an air data and heading panel the inner knob on the orientation goes `N`, `DTK`,
  `TK`, `HDG`, `N`; without a heading `N`, `DTK`, `TK`, `N`; HDG up rotates the map by the true heading (a waypoint due
  ahead of the heading is straight up on `mapRows`) with the airplane symbol at the track-up pixel; the item with the
  cursor elsewhere shows the heading's value with the degree sign; the heading switched off by the LVar while `HDG` is
  chosen draws north up and the setting stays `HDG`.
- [ ] **Step 2:** Run: FAIL. **Step 3:** Implement. **Step 4:** Run: PASS.
- [ ] **Step 5:** Commit `NAV 4's heading up with the heading input`.

### Task 13: CAL 7 with the heading input, and ALT 1 and the Self Test page with an air data barometer

**Files:**
- Modify: `kln89/src/pages/Cal7Page.tsx` (line 2 blank and `heading` readonly while
  `props.indicator.isHeadingAvailable()`, the wind from the input's heading; the doc comment's "Not built yet" goes)
- Test: `kln89/test/render/pages/Cal7Page…` (extend), the ALT 1 and Self Test page tests (extend)

- [ ] **Step 1: Failing tests:** CAL 7 with a heading: row 1 blank, CRSR and the outer knob skip it, the wind computed
  from the input's heading (an independent triangle in the test); the heading switched off by the LVar while CAL 7 shows
  brings `Hdg:` and its stop back at the next tick. ALT 1 with `BaroSource 1`: the barometer is the aircraft's
  `KOHLSMAN SETTING HG:1` and `Leg` is its one stop; the Self Test page with it: the cursor's one field is `Ok?`.
- [ ] **Step 2:** Run: FAIL (CAL 7) / PASS expected for ALT 1 and Self Test (built in session 14; if they pass at once,
  mutate `baroTransmitted` to `false` once to see them fail, restore, and keep them).
- [ ] **Step 3:** Implement CAL 7. **Step 4:** Run: PASS.
- [ ] **Step 5:** Commit `CAL 7 with the heading input, and the air data barometer held by tests`.

### Task 14: Documents and the close of the roadmap block

**Files:**
- Modify: `kln89/CLAUDE.md` (the pages, keys, kept settings, brightness, heading rule; the "session 16" constants gone),
  `kln89/docs/architecture.md`, `kln89/docs/aircraft-interface.md` (`AMBIENT LIGHT SENSOR`, the bus SimVar), `kln89/README*`,
  `kln89/docs/roadmap.md` (block 16 done 2026-12-09 in the table, "Left for later" under session 16 removed, anything
  left entered), `kln90b/docs/architecture.md` (the fuel computer's place), root `CLAUDE.md`'s project table line for
  `kln89/`
- Remove at the close (not in a commit): the prototype worktree `build/proto-dim` and its branch
  `kln89-s16-dim-prototype` (`git worktree remove`, `git branch -D` only after the maintainer's OK, since it has an
  uncommitted throwaway change — say so).

- [ ] **Step 1:** Update the documents; search them for stale "session 16" references
  (`grep -rn "session 16" kln89/src kln89/CLAUDE.md kln89/docs/architecture.md`) and fix each.
- [ ] **Step 2:** Run `npm run typecheck`, `npm test`, `npm run build` at the root. Expected: all green, both packages
  build (the build fails on a Coherent-unsafe construct).
- [ ] **Step 3:** Commit `The documents of the KLN 89 after session 16`.
