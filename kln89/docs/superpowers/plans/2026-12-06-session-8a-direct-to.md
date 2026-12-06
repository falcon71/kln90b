# Session 8a of the KLN 89: the navigation engine, Direct To, the status column and NAV 1. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the KLN 90B's navigation engine runs from the core in both units, and the KLN 89 flies a Direct To with its
Direct To page, live status column, NAV 1, waypoint alert and GPS SimVars, proven by a flight test.

**Architecture:** the engine (`NavCalculator`, `ModeController`, `ActiveWaypoint`, `Flightplan`, the geometry, the
output filter) is cut loose in `kln90b` behind core types the KLN 90B's classes already meet (`NavSensors`,
`NavState`, the settings and plane settings types, a text-free navigation event), then moved to `klncore` one commit
per file group. The KLN 89 builds its own `NavInputs` and a `NavOutputs` that writes only the GPS SimVars, holds a core
`NavState` in its volatile memory, and builds its pages over it.

**Tech Stack:** TypeScript (ES2017 target), `@microsoft/msfs-sdk` FSComponent, Vitest (unit, render, flight), the
KLN 89's dot-matrix font built by `kln89/tools/font/`.

**Spec:** [docs/superpowers/specs/2026-12-06-session-8a-direct-to-design.md](../specs/2026-12-06-session-8a-direct-to-design.md).
Read it first; section numbers below (§) are its sections. Read the three CLAUDE.md files (root, `kln89/`,
`klncore/`) before Task 1.

## Global Constraints

- The branch is `kln89-session8a-direct-to`; nothing is pushed, nothing merged without the maintainer.
- **Every cut and every move is a commit of its own** and changes no KLN 90B behavior: after it, `npm test -w kln90b`,
  `npm test -w klncore` and `npm run typecheck` pass, with KLN 90B tests changed only in their import paths (and the
  moved tests moved).
- **The core imports from no unit.** `klncore/tsconfig.json` enforces it; `npm run typecheck -w klncore` must pass.
- **No import cycle in `kln90b/src`** (#557: its build fails on one); run `npm run build -w kln90b` after each move.
- ES2017 only in shipped sources (`flatMap`, `trimEnd`, `Object.fromEntries`, `finally` are forbidden); the type check
  of `tsconfig.src.json` catches them.
- In the core, every page number names its guide (`KLN 90B 3-29`, `KLN 89 3-33`).
- KLN 89 storage keys start with `KLN89B.`; `test/render/Storage.test.ts` gains a case for every new key.
- DOM changes only in display ticks; flashing changes classes on the dark tick, never the text; nothing covers; one
  character per cell (kln89 CLAUDE.md, "The screen"). Special glyphs are written as `\u` escapes; after editing, search
  `src/` and `test/` for characters above U+007F with a few lines of Node (CLAUDE.md says why `grep -P` fails here).
- Mixed-case KLN 89 texts exactly as the design's §3 gives them: `DIRECT TO:`, `Fly`, `L`, `R`, `CDI Scale:5.0nm`,
  `DTK`, `TK`, `To`, `Fr`, `Vnv Off`, `FLAG`, `--.-`, `------`, `--:--`.
- Units of every displayed value through `props.unitFormat` (SET 8).
- Commit messages are plain sentences and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Tests: run a project's tests from its folder or with `-w`; after a core change run all three projects.

## Review Focus

1. **D-> while the base page has an open entry** (an ident half typed on VOR 1): the entry closes with its old value,
   the Direct To page shows, and leaving it returns to VOR 1 with the cursor on that field (Task 15).
2. **D-> during the start-up pages or before the frame shows:** nothing happens, as NRST does nothing then (Task 15).
3. **SET 8 in kilometers:** the status column's distance, `Fly`, and the groundspeed show km and k/h, with the same
   thresholds of 10 and 100 in the unit shown (Tasks 13 and 14).
4. **The fix lost during a Direct To:** NAV 1 shows `FLAG` and dashes, the status column dashes its distance and
   groundspeed, the alert stops, nothing throws (Tasks 13, 14, 17).
5. **The active user waypoint deleted on OTH 4** (8b brings the refusal; until then OTH 4 deletes it): nothing throws,
   the Direct To keeps flying to the position the active waypoint holds, the screens stay valid (Task 15).

---

## Part 1: cuts in the KLN 90B

Each task in this part is one commit (Task 5 is two) in `kln90b` (plus a new file in `klncore` where it says so). No
behavior changes, so the "failing test" step of TDD does not apply: the proof is the existing suites staying green
and the type checks.

### Task 1: The engine's sensors as core types

**Files:**
- Create: `klncore/src/data/navdata/NavSensors.ts`
- Modify: `kln90b/src/data/navdata/NavCalculator.ts`, `kln90b/src/services/ModeController.ts`,
  `kln90b/src/data/flightplan/ActiveWaypoint.ts`, `kln90b/src/data/VolatileMemory.ts` (the `NavPageState`
  constructor's `sensors` parameter)

**Interfaces:**
- Produces:
  ```ts
  export interface NavInputs { readonly gps: GPS; readonly obsMag: Degrees | null; readonly airdata: Airdata; }
  export interface NavOutputs {
      readonly obsOut: number | null;
      setGpsOverriden(): void;
      setXTK(xtk: NauticalMiles | null, scaling: number): void;
      setToFrom(toFrom: boolean | null): void;
      setObs(obsMag: number | null): void;
      setDesiredTrack(dtkTrue: Degrees | null, actualTrack: Degrees | null, magvar: Degrees): void;
      setWpBearing(bearingForAP: Degrees | null, bearingToActive: Degrees | null, magvar: Degrees): void;
      setDistance(distance: NauticalMiles | null): void;
      setWPTETE(ete: Seconds | null, eta: Seconds | null): void;
      setDestETE(ete: Seconds | null, eta: Seconds | null): void;
      setPos(pos: LatLonInterface | null, speed: Knots | null, track: Degrees | null, magvar: Degrees, integrityWarning: boolean): void;
      setWPIndex(index: number, countTotal: number): void;
      setNextWpt(wpt: Facility | null): void;
      setPrevWpt(wpt: Facility | null): void;
      setMode(mode: number, isSelfTestActive: boolean, writeObs: boolean): void;
      setAnnunTest(lightOn: boolean): void;
  }
  export interface NavSensors { readonly in: NavInputs; readonly out: NavOutputs; }
  ```
  `setMode` takes the `NavMode` once it is in the core (Task 8 retypes it); add any further setter the three classes
  call. The KLN 90B's `Sensors` must satisfy `NavSensors` without a cast (a `const s: NavSensors = sensors` line in a
  type test, or the constructor calls themselves, prove it).

- [ ] **Step 1:** write `NavSensors.ts`; change the three classes' `sensors` parameter type to `NavSensors`.
- [ ] **Step 2:** `npm run typecheck`, `npm test -w kln90b`, `npm run build -w kln90b`: all pass, no test changed.
- [ ] **Step 3:** commit "The KLN 90B's navigation engine takes its sensors as the core's NavSensors".

### Task 2: The core part of the navigation state

**Files:**
- Create: `kln90b/src/data/NavState.ts` (moves to the core in Task 8)
- Modify: `kln90b/src/data/VolatileMemory.ts`, the three engine classes, `kln90b/src/data/navdata/WaypointAlert.ts`,
  `kln90b/src/services/FlightplanUtils.ts`

**Interfaces:**
- Produces: `class NavState` with every field `NavCalculator`, `ModeController`, `ActiveWaypoint`, `WaypointAlert` and
  `calcDistToDestination` read or write (§6.1 lists them; a field read only by KLN 90B code stays in `NavPageState`);
  constructor `(bus: EventBus, userSettings: KLN90BUserSettings, sensors: NavSensors, fpl0: Flightplan,
  lastActiveWaypoint: Facility | null)` (Task 3 retypes `userSettings` as the core's settings type); the exports `TO`, `FROM`, `ToFrom`, `NavMode`, `isObsMode`,
  `APR_RAIM_FLAG_DELAY` move here and `VolatileMemory.ts` re-exports them so no KLN 90B importer changes.
- Produces: `NavState.resetForPowerOn(): void`: the lines of the KLN 90B's `VolatileMemory.reset` that reset core
  fields and need no KLN 90B state (`navmode`, `xtkScale`, the approach fields, `integrityFlag`, `aprRaimLoss`, ...),
  called from there in the same order. The decisions that need the KLN 90B's `RESET_TIME` (drop the Direct To, the
  procedure legs, `userMagvar`) stay in its `VolatileMemory.reset`.
- `class NavPageState extends NavState` keeps the rest (VNAV, NAV 4, the altitude alert, `airspaceWarned`,
  `airspaceEntered`). `memory.navPage` keeps its type `NavPageState`.

- [ ] **Step 1:** create `NavState.ts`, make `NavPageState` extend it, extract `resetForPowerOn`; the engine classes
  and `WaypointAlert` take `NavState`.
- [ ] **Step 2:** typecheck, `npm test -w kln90b` (the guard test of the volatile memory's reset must stay green),
  build: all pass.
- [ ] **Step 3:** commit "The core part of the KLN 90B's navigation state in a class of its own".

### Task 3: The settings and plane settings the engine reads

**Files:**
- Modify: `klncore/src/settings/CoreUserSettings.ts` (add `activeWaypoint: string; turnAnticipation: boolean;`)
- Create: `klncore/src/settings/NavPlaneSettings.ts`
- Modify: the engine classes, `kln90b/src/data/NavState.ts`

**Interfaces:**
- Produces: `interface NavPlaneSettings { output: { obsTarget: number }; input: { externalSwitches: {
  legObsSwitchInstalled: boolean } } }`; `KLN90PlaneSettings` satisfies it. The engine classes take
  `UserSettingManager<CoreUserSettingsTypes>` and `NavPlaneSettings`.

- [ ] **Step 1:** add the two settings to the core type (the KLN 90B already defines them, so its class still matches;
  the KLN 89's `KLN89BUserSettings` must now define them: `activeWaypoint` default `""`, `turnAnticipation` default
  `true`, in this same commit so the KLN 89 compiles).
- [ ] **Step 2:** retype the engine's parameters; typecheck, all three projects' tests, `kln90b` build.
- [ ] **Step 3:** commit "The navigation engine reads the core's settings and plane settings types".

### Task 4: A navigation event without a text

**Files:**
- Create: `klncore/src/data/navdata/NavEvents.ts`
- Modify: `kln90b/src/services/ModeController.ts`, `kln90b/src/KLN90BCore.ts` (or wherever the KLN 90B wires its
  services) to map the event

**Interfaces:**
- Produces: `export type NavMessage = 'noApproach' | 'noActiveWaypoint'; export interface NavEvents { navMessage:
  NavMessage }`. `ModeController` publishes `navMessage` where it published `NO APPROACH` and `NO ACTV WPT`. One
  KLN 90B subscriber publishes the same `statusLineMessage` texts.
- If the part of `FlightplanUtils.ts` that moves (Task 5) publishes a status line message, it gets an event the same
  way; the KLN 90B's tests of those messages stay unchanged and green.

- [ ] **Step 1:** implement; `npm test -w kln90b` (its `NO ACTV WPT` and `NO APPROACH` tests stay green unchanged).
- [ ] **Step 2:** commit "ModeController reports its status line messages as navigation events".

### Task 5: The flight plan's sizes, ArcData, the distance to the destination, roundBearing, the pilots' LVar

Two commits: the cuts (Steps 1 to 3), then the move of `roundBearing` (Step 4, a move is its own commit).

**Files:**
- Modify: `kln90b/src/data/flightplan/Flightplan.ts` (sizes from the creator), its creators and `legsFit`'s callers
- Create: `klncore/src/data/flightplan/ArcData.ts` (the type only); `kln90b/src/data/navdata/SidStar.ts` imports it
- Create: `kln90b/src/data/flightplan/DestinationDistance.ts` with `calcDistToDestination` (moved out of
  `FlightplanUtils.ts`, which re-exports it); its tests move to `test/unit/data/flightplan/DestinationDistance.test.ts`
- Modify: `kln90b/test/harness/flight/pilots.ts`: `coupledAutopilot(rollCommandLVar: string)`; callers pass
  `LVAR_ROLL_COMMAND`
- Move (Step 4): `roundBearing` from `kln90b/src/data/Coordinates.ts` to `klncore/src/data/navdata/Bearing.ts`, with
  its tests

**Interfaces:**
- Produces: `interface FlightplanSizes { enRouteLegs: number; fpl0Legs: number }`; `new Flightplan(idx, legs, bus,
  sizes)`; `legsFit(legs, enRoute, procedure, sizes)`; the KLN 90B passes `{enRouteLegs: 30, fpl0Legs: 45}` from one
  constant `KLN90B_FLIGHTPLAN_SIZES`. Its error text "Cannot have more than N legs!" keeps its number from the sizes.

- [ ] **Step 1:** implement the cuts; typecheck; `npm test -w kln90b` green with only the moved test's path changed.
- [ ] **Step 2:** `npm run build -w kln90b` passes (no cycle).
- [ ] **Step 3:** commit "The flight plan's sizes, ArcData and the distance to the destination cut loose for the core".
- [ ] **Step 4:** move `roundBearing`; tests green; commit "roundBearing moves to the core".

## Part 2: moves to the core

Each step that says "move" is one commit: `git mv` the file (so the history follows), fix the import paths, move its
unit tests from `kln90b/test/unit/...` to the same path under `klncore/test/unit/...`, rename page numbers in its
comments to `KLN 90B …`. After each: typecheck, the three projects' tests, `npm run build -w kln90b`. Commit message
"<File> moves to the core". Folders: `klncore/src/data/flightplan/`, `klncore/src/data/navdata/`,
`klncore/src/services/`, `klncore/src/data/` as in the KLN 90B.

### Task 6: The geometry, the filter and the flight plan

- [ ] **Step 1:** move `services/KLNNavmath.ts` (+ `KLNNavmath.test.ts`).
- [ ] **Step 2:** move `data/navdata/ObsGeometry.ts` (+ test).
- [ ] **Step 3:** move `data/navdata/SequencingGeometry.ts` (+ test).
- [ ] **Step 4:** move `data/SustainedCondition.ts` (+ test).
- [ ] **Step 5:** move `services/SignalOutputFilter.ts` and `services/SignalOutputFillterTick.ts` (+ test). The tick
  takes a function that writes the filtered output instead of `Sensors`, if it reads `Sensors` (a cut inside the move
  commit only if it changes no behavior; otherwise a cut commit before it). `DbarOutput` and `EXACT_DBAR` move with the
  filter's caller side as the hook the KLN 90B fills with `EepromCalibration`.
- [ ] **Step 6:** move `data/flightplan/Flightplan.ts` (+ `Flightplan.test.ts`) and `DestinationDistance.ts`.

### Task 7: The active waypoint and the navigation state

- [ ] **Step 1:** move `data/flightplan/ActiveWaypoint.ts` (+ unit `ActiveWaypoint.test.ts`). The render test
  `test/render/data/flightplan/ActiveWaypoint.test.ts` stays in `kln90b` (§6.2) with its imports changed.
- [ ] **Step 2:** move `data/NavState.ts` and `data/navdata/WaypointAlert.ts`; `VolatileMemory.ts` keeps re-exporting
  the constants. Retype `NavOutputs.setMode`'s `mode` as `NavMode`.

### Task 8: The mode controller and the navigation calculation

- [ ] **Step 1:** move `services/ModeController.ts` (+ `ModeController.test.ts`).
- [ ] **Step 2:** move `data/navdata/NavCalculator.ts`. `test/render/data/navdata/NavCalculator.test.ts` and the
  flight tests stay in `kln90b` with their imports changed.
- [ ] **Step 3:** `npm test` from the root: everything green. `git diff -M --name-status kln89..HEAD` shows every moved
  file as `R`.

### Task 9: The flight support

- [ ] **Step 1:** move `Aircraft.ts`, `World.ts`, `geo.ts`, `Recorder.ts`, `pilots.ts` from
  `kln90b/test/harness/flight/` to `klncore/testing/flight/` (one commit); `Flight.ts` and `FrontPanel.ts` import them
  through `@klncore/testing/flight/…`. `pilots.ts` no longer imports from `kln90b` (Task 5).
- [ ] **Step 2:** `npm test -w kln90b` (all 18 flight tests green), commit "The unit-independent flight support moves
  to the core".

### Task 10: The core's own test of the engine

**Files:**
- Create: `klncore/testing/nav/fakeNav.ts` (fake `NavInputs` over a stub `GPS` that holds `coords`, `groundspeed`,
  `trackTrue`, a valid fix and `timeZulu`; a recording `NavOutputs`; a `NavState` with an empty FPL 0 of sizes
  `{enRouteLegs: 20, fpl0Legs: 35}`)
- Create: `klncore/test/unit/data/navdata/NavEngine.test.ts`

**Interfaces:**
- Produces: `fakeNav(options: {lat: number, lon: number, groundspeed: Knots, trackTrue: Degrees, turnAnticipation?:
  boolean}): {state: NavState, calculator: NavCalculator, modeController: ModeController, outputs:
  RecordingNavOutputs, move(lat, lon): void, tick(): void}`. `tick()` runs `modeController.tick()` then
  `calculator.tick()`.

- [ ] **Step 1: Write the tests** (they pass at once: the code exists; break it to see each fail, Step 2):
  - `a Direct To sets the active waypoint and its leg`: at N47 E8, GS 120, Direct To a waypoint at N47 E8.5;
    after `tick()`: `state.activeWaypoint.getActiveWpt()` is it, `distToActive` within 0.05 of the independent great
    circle distance (compute with the haversine of `klncore/testing/flight/geo.ts`, not with the code under test),
    `xtkToActive` within 0.01 of 0, `toFrom` `TO`, `outputs.last('setDistance')` equals `distToActive`.
  - `the alert starts 36 s out without turn anticipation`: the aircraft 37 s of GS from the waypoint on the course:
    `waypointAlert` false; moved to 35 s: true.
  - `the alert starts 15 s out with turn anticipation`: the same at 16 s / 14 s.
  - `passing the waypoint keeps the Direct To`: moved 1 NM past: the active waypoint unchanged, `toFrom` `FROM`,
    `distToActive` near 1.
- [ ] **Step 2:** mutate to prove each: comment out the alert's assignment (alert tests fail, others stay green);
  swap the two alert times (both alert tests fail); restore; `git diff` clean.
- [ ] **Step 3:** commit "A core test of the navigation engine over fake sensors".

## Part 3: the KLN 89

From here on TDD applies: write the test, see it fail, build, see it pass, commit. Tests use `poweredUnit()` from
`test/harness/pages.ts` and `testDatabase()` from `test/harness/navdata.ts` (add waypoints there, do not build
facilities of your own). The page area's column `c` is screen cell `c + 7`.

### Task 11: The engine runs in the KLN 89 and writes the GPS SimVars

**Files:**
- Modify: `kln89/src/settings/KLN89BPlaneSettings.ts` (`output.writeGPSSimVars`, key `Output.WriteGPSSimVars`, default
  true; the `NavPlaneSettings` values: `obsTarget` 0, `legObsSwitchInstalled` false, inert in Leg mode)
- Modify: `kln89/src/Interconnect.ts` (a GPS SimVar output port; the null port without the key)
- Create: `kln89/src/data/NavOutputs.ts` (`KLN89BNavOutputs implements NavOutputs`)
- Modify: `kln89/src/data/VolatileMemory.ts` (`public readonly nav: NavState`, reset in place by
  `nav.resetForPowerOn()` plus dropping the Direct To, as the KLN 90B does after a long power-off; 8b decides the
  short power-off), `kln89/src/KLN89BCore.ts` (FPL 0 `new Flightplan(0, [], bus, KLN89B_FLIGHTPLAN_SIZES)` with
  `{enRouteLegs: 20, fpl0Legs: 35}`; `ModeController`, `NavCalculator` in the calculation ticks after `InputsTick`;
  the filter's 16 Hz tick; `PageProps.modeController`), `kln89/src/pages/Page.tsx`
- Test: `kln89/test/render/Navigation.test.ts`, `kln89/test/render/Storage.test.ts`,
  `kln89/test/unit/settings/KLN89BPlaneSettings.test.ts` (or the existing settings test)

**Interfaces:**
- Consumes: the core's `NavState`, `NavCalculator`, `ModeController`, `Flightplan`, `SignalOutputFilter` and its tick.
- Produces: `props.memory.nav: NavState`, `props.modeController: ModeController`,
  `KLN89B_FLIGHTPLAN_SIZES` (exported from `KLN89BCore.ts` or a small `data/FlightplanSizes.ts`).
- `KLN89BNavOutputs` writes, with the KLN 90B's SimVar names, units and value rules (copy them from `SensorsOut` in
  `kln90b/src/Sensors.ts`): `setGpsOverriden`, `setDesiredTrack` (`GPS WP DESIRED TRACK`, `GPS WP TRACK ANGLE ERROR`),
  `setWpBearing`, `setDistance`, `setWPTETE`, `setDestETE`, `setPos`, `setWPIndex`, `setNextWpt`, `setPrevWpt`, the
  GPS SimVars of `setXTK` (`GPS CDI SCALING`, `GPS IS ACTIVE ...`, the vertical constants), and `GPS WP CROSS TRK` from
  the filter at 16 Hz with the exact D-bar output; a power change writes the KLN 90B's null state of these. Every other
  setter does nothing (a comment names session 9).

- [ ] **Step 1: Write the failing tests** in `Navigation.test.ts`:
  - `a Direct To set on the active waypoint is navigated`: `poweredUnit()`; `props.memory.nav.activeWaypoint.directTo(
    <temporary at HOME>, <a test database waypoint about 20 NM away>)`; `unit.ticks(4)`; `distToActive` within 0.1 of
    the harness's `fromTo(HOME, wpt).nm`; `SimVar` `GPS WP DISTANCE` in nautical miles the same within 0.01;
    `GPS WP NEXT ID` its ident; `GPS WP CROSS TRK` near 0 after one more second.
  - `without Output.WriteGPSSimVars no GPS SimVar is written`: boot with that key `false`; after the same steps
    `GPS WP DISTANCE` was never written (the fake sim's record).
  - `a power-on resets the navigation state in place`: the reference `props.memory.nav` before and after
    `powerCycleToFrame(unit)` is the same object; its `navmode` is ENR Leg and `xtkScale` 5.
  - In `Storage.test.ts`: the active waypoint is saved under `KLN89B.TEST.profile_1.activeWaypoint` and no KLN 90B
    key is read or written.
- [ ] **Step 2:** run `npx vitest run test/render/Navigation.test.ts` in `kln89`: fails.
- [ ] **Step 3:** implement.
- [ ] **Step 4:** the tests pass; `npm test -w kln89`, typecheck.
- [ ] **Step 5:** commit "The KLN 89 runs the navigation engine and writes the GPS SimVars".

### Task 12: The deviation indicator

**Files:**
- Modify: `kln89/tools/font/` (the composition of the indicator's cell glyphs from `cdi-dot-left`, `cdi-dot-right`,
  `cdi-to`, `cdi-from`, `cdi-needle`, given code points in a free Private Use block, e.g. from U+E100, into both the
  font files and `docs/font-glyphs.svg` by `npm run font:sheet`)
- Delete: the glyph `self-test-cdi` (`font/matrix.glyphs`, its row in `docs/font.md`, `SELF_TEST_CDI` in
  `src/Screen.ts`, its test in `test/unit/font/StartupGlyphs.test.ts`)
- Create: `kln89/src/controls/displays/DeviationIndicator.tsx`
- Modify: the Self Test page (`src/pages/startup/…`), `docs/font.md` (the composed glyphs: how they are made, their
  block)
- Test: `kln89/test/unit/font/DeviationGlyphs.test.ts`, `kln89/test/unit/controls/DeviationIndicator.test.ts`,
  `kln89/test/render/PowerOn.test.ts` (its Self Test row), `kln89/test/harness/render/deviation.ts` (the decoder)

**Interfaces:**
- Produces: `deviationText(deviation: NauticalMiles | null, toFrom: ToFrom | null, fullScale: NauticalMiles): string`
  (11 characters; `null` deviation: the `FLAG` picture of §3, F in cell 2 of the indicator, L 4, A 6, G 8, over the
  dots); `class DeviationIndicator implements UiElement` with public `deviation`, `toFrom`, `fullScale`, drawn in its
  tick.
- Produces (harness): `decodeDeviation(text: string): {barColumn: number | null, triangle: 'to' | 'from' | null,
  flag: boolean}` where `barColumn` is the bar's left dot column relative to the scale's center, derived from the
  glyph bitmaps (read the glyph table, not the code under test).
- The picture: §8 of the design and the header of the old `self-test-cdi` (scale dots, triangle, bar 2 dots wide, 35
  dot columns from center to full scale on each side, a deviation right of course puts the bar left).

- [ ] **Step 1: Write the failing tests:**
  - glyphs: `every composed glyph is the union of its base cell and the bar's columns` (from the table, for each bar
    offset); `the composed picture at deviation 0, FROM, equals the old self-test picture except for the bar` (keep
    the old 77-by-9 picture as a literal in the test).
  - display: `deviation 0 TO puts the bar on the center columns` (`decodeDeviation(deviationText(0, TO, 5))` gives
    `barColumn` 0 or -1 by the center's half column; write the value the picture implies), `full scale right puts the
    bar 35 columns left`, `beyond full scale it stays at 35`, `half scale moves it 17 or 18 columns`, `null shows FLAG`
    (the text decodes to `flag: true` and contains the characters of `F`, `L`, `A`, `G` at cells 2, 4, 6, 8).
  - `PowerOn.test.ts`: the Self Test row shows `deviationText` of the fixed values that reproduce the old picture.
- [ ] **Step 2:** run them: fail.
- [ ] **Step 3:** implement the composition, the display, the Self Test page; `npm run font:sheet`.
- [ ] **Step 4:** tests pass; `npm test -w kln89`; `npm run build -w kln89`; the non-ASCII search.
- [ ] **Step 5:** commit "The KLN 89's deviation indicator from composed glyphs, also on the Self Test page".

### Task 13: The live status column

**Files:**
- Modify: `kln89/src/controls/StatusColumn.tsx`, `kln89/src/pages/FourLinePage.tsx`, `kln89/src/pages/MainPage.tsx`
  (pass the state)
- Test: `kln89/test/render/StatusColumn.test.ts`

**Interfaces:**
- Consumes: `props.memory.nav` (`distToActive`, `activeWaypoint.getActiveWpt()`, `waypointAlert`), `props.gps`
  (groundspeed, fix), `props.unitFormat`.
- Produces: `FourLinePage.showsActiveWaypoint(): boolean` (default false) — the page says it shows the active
  waypoint's ident, so row 1 shows the groundspeed.

- [ ] **Step 1: Write the failing tests** (screen rows from `unit.screen.text()`, cells 0 to 5):
  - `the distance in each range`: with the active waypoint at 118.4, 14.71, 9.94, 0.04 NM: row 0 starts ` 118nm`,
    `14.7nm`, ` 9.9nm`, ` 0.0nm`; nothing active: `--.-nm`.
  - `in kilometers`: SET 8 in km, at 14.71 NM: `27.2km` (the value in km, the large digits, the unit cells).
  - `row 1 is the active ident from cell 0`: on SET 2 with a Direct To to `KHXF`-like test ident: `KHXF  `; nothing
    active: `------`.
  - `row 1 is the groundspeed on a page that shows the active waypoint`: a test page whose `showsActiveWaypoint()` is
    true, GS 177: ` 177kt`; without a fix: the groundspeed dashed (`  --kt`; the exact dashes are a call, §10).
  - `the ident flashes during the alert`: `waypointAlert` true: the ident's cells dark on the dark tick (the mask of
    `unit.screen.mask()`), lit on the others; false: lit on every tick.
  - `row 2 still shows Leg` in cells 3 to 5.
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** pass; `npm test -w kln89`.
- [ ] **Step 5:** commit "The KLN 89's status column shows the distance, the ident or the groundspeed, and the alert".

### Task 14: NAV 1

**Files:**
- Create: `kln89/src/pages/Nav1Page.tsx`
- Modify: `kln89/src/pages/PageTrees.ts` (the slot NAV 1), `kln89/src/data/VolatileMemory.ts` (`nav1Line2: number`,
  `nav1Line4: number`, reset to 0 at a power-on)
- Test: `kln89/test/render/pages/Nav1Page.test.ts`

**Interfaces:**
- Consumes: `DeviationIndicator` (Task 12), `props.memory.nav`, `props.modeController.getBearingToActiveMag()` (or
  the true bearing through `props.magvar`), `props.unitFormat`, a cyclic field of the KLN 89's controls
  (`CyclicField`).
- Produces: `Nav1Page.showsActiveWaypoint()` returns true always (§3: also with nothing active).

- [ ] **Step 1: Write the failing tests** (page-area columns; rows as in §3):
  - `line 1 shows the Direct To symbol and the ident`: row 0 is `'       Đ▶ ' + ident.padEnd(5) + ' '`;
    nothing active: 16 blanks.
  - `line 2 cycles indicator, Fly, CDI Scale`: CLR with the cursor off steps it: `>` in column 0 and the indicator in
    columns 3 to 13; then `> Fly L  0.00nm `-shaped text with `Fly` in 2-4, `L` or `R` in 6, the value right-aligned
    to column 12, `nm` in 13-14 (assert 0.00, 0.01 and 26.2 formats; the call of §10 for 10 and above); then
    `>CDI Scale:5.0nm`; then the indicator again. Nothing active: the indicator's FLAG and `Fly -  --.-nm`.
  - `the choices survive a page change and reset at a power-on`.
  - `line 3 shows DTK and TK`: `DTK 347° TK 331°` with the values magnetic (compute the expected DTK from the true
    course with `props.magvar`, independently of the page); TK `---°` at GS 0 and with nothing active.
  - `line 4 cycles To, Fr, Vnv Off with the ETE`: `>347°To`, `>167°Fr`, `>Vnv Off`; ETE `0:04` for 14.7 NM at 179 kt
    (truncated), `:59` for 2.9 NM at 179 kt, `--:--` at GS 0.
  - `the cursor lands on line 2 and the outer knob reaches line 4 and stops`: CRSR underlines columns 1-15 of row 1;
    outer right moves to row 3; outer right again stays; outer left back to row 1 and stays.
  - `the arrow flashes during the alert`: column 8 of row 0 dark on the dark tick, columns 7 and 10-14 lit.
  - `without a fix`: FLAG, dashes, no flashing (Review Focus 4).
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** pass; `npm test -w kln89`.
- [ ] **Step 5:** commit "The KLN 89's NAV 1".

### Task 15: The Direct To page

**Files:**
- Create: `kln89/src/pages/DirectToPage.tsx`
- Modify: `kln89/src/pages/MainPage.tsx` (`EVT_DCT` pushes the page on the page stack over any page of the frame,
  nothing during the start-up; executing shows NAV 1 through `showFirstPage`), `kln89/src/controls/editors/WaypointEditor.tsx`
  (an option for a presented value), `kln89/test/harness/FrontPanel.ts` (`dct()`)
- Test: `kln89/test/render/pages/DirectToPage.test.ts`

**Interfaces:**
- Consumes: `WaypointEditor`, `props.memory.nav.activeWaypoint.directTo(from, to)` and `cancelDirectTo()`,
  `MainPage.pushPage`, `popPage(page)`, `showFirstPage`, the waypoint pages' shown facility (the accessor the
  waypoint pages already have for the scan; name it in the page as `shownWaypoint(): Facility | null` on
  `FourLinePage`, default null, if none exists).
- Produces: `WaypointEditorOptions.presented?: () => boolean`: while true and the field is closed, the value shows in
  reverse video, goes dark as a whole on the dark tick, and `isEnterAccepted()` is true. `DirectToPage` handles CLR and
  ENT on the closed field itself.
- `DirectToPage.closesForNearestMenu()` true; both knobs return true (consumed) whether or not the field used them;
  `D->` on the page does nothing.

- [ ] **Step 1: Write the failing tests:**
  - `the layout`: from SET 2 with nothing active: row 0 `  DIRECT TO:    ` in the page area (title in columns 2 to
    11), row 2 the field in columns 4 to 8 underlined, status row 3 `*CRSR*`.
  - `the default is the waypoint page's ident`: from VOR 1 showing a test VOR (cursor off, and cursor on its ident):
    the field shows its ident in reverse video, the Ent prompt in status cells 0-1. From USR 1 and INT 1 the same (§10).
  - `the default is the active waypoint` from SET 2 with a Direct To active; `blank` with nothing active.
  - `ENT on a default flies it and shows NAV 1`: from VOR 1: the active waypoint is that VOR, NAV 1 shows, no approval
    page was shown.
  - `a typed ident shows the approval, then flies`: type an INT's ident (`typeIdent`), ENT: INT 1 for approval; ENT:
    NAV 1, the Direct To active.
  - `an unknown ident offers the creation`: type an ident no waypoint has, ENT: the creation page of USR 0's choices.
  - `the recentering`: a Direct To active, the aircraft moved 2 NM off the course; D->, ENT: `xtkToActive` within 0.01
    of 0 after the next calculation.
  - `the cancel`: D->, CLR, ENT: nothing active, the page where D-> was pressed shows (NAV 1 → NAV 1; SET 2 → SET 2).
  - `leaving restores the page beneath`: VOR 1 with the cursor on its ident: D->, CLR, CLR: VOR 1 with the cursor on
    the ident; with the cursor off: off; SET 2 with the cursor on its zone: back on the zone.
  - `D-> during an open entry` (Review Focus 1), `D-> during the start-up does nothing` (Review Focus 2).
  - `the outer knob never leaves the page`: on a default and on a blank field, outer left and right: the Direct To page
    still shows, the page type unchanged.
  - `NRST drops the page`: D->, NRST: the menu; CLR: the page beneath.
  - `the active user waypoint deleted on OTH 4` (Review Focus 5): no error on `unit.errors`, NAV 1 still renders.
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** pass; `npm test -w kln89`; keyboard mode: one test that
  types an ident on the PC keyboard into the field and ENTs.
- [ ] **Step 5:** commit "The KLN 89's Direct To page".

### Task 16: The arrow on the waypoint pages

**Files:**
- Modify: `kln89/src/pages/WaypointPage.tsx` (cell 7 of the screen, page-area column 0 of row 0)
- Test: `kln89/test/render/pages/ActiveArrow.test.ts`

**Interfaces:**
- Produces: `WaypointPage.showsActiveWaypoint()` true when its shown waypoint is the active waypoint (compare ICAOs);
  the arrow `▶` in column 0 of row 0 then, blank otherwise; dark on the dark tick during the alert.

- [ ] **Step 1: Write the failing tests:** on APT 1, VOR 1, NDB 1, INT 1, USR 1 showing the active waypoint: column 0
  of row 0 is `▶` and status row 1 is the groundspeed; showing another waypoint: blank and the ident; during the
  alert the arrow is dark on the dark tick; a waypoint of the same ident and another type does not get the arrow.
- [ ] **Step 2:** fail. **Step 3:** implement. **Step 4:** pass. **Step 5:** commit "The arrow of the active
  waypoint on the KLN 89's waypoint pages".

### Task 17: The flight stage

**Files:**
- Modify: `kln89/vitest.config.ts` (a project `flight`, environment happy-dom, `test/flight/**/*.test.ts`),
  `kln89/package.json` if its scripts name projects
- Create: `kln89/test/harness/flight/Flight.ts` (the KLN 90B's `Flight` as the model: boot powered with a fix at the
  aircraft's position, `World` facilities into the memory navdata, the 16 Hz pilot step, `fly(seconds)`,
  `flyUntil(predicate, maxSeconds)`, `nav(): NavView`, the recorder), `kln89/test/harness/flight/FrontPanel.ts`
  (`directTo(ident)`: D->, type, ENT, ENT)
- Create: `kln89/test/flight/DirectTo.test.ts`

**Interfaces:**
- Consumes: `klncore/testing/flight/` (Task 9), `navModeAutopilot()`, the GPS SimVars (Task 11).
- Produces: `Flight.start(options: {world: World, aircraft: AircraftInit, pilot?: Pilot}): Promise<Flight>`.

- [ ] **Step 1: Write the failing flight tests** (GS 120 kt, the waypoint 15 to 20 NM away and 60° off the heading):
  - `the aircraft turns onto the direct course and holds it`: after 3 minutes `xtkNm` stays under 0.1 NM, the status
    column's distance matches `distanceNm(aircraft, waypoint)` to 0.1 at each sampled second.
  - `the alert starts about 15 s out and stops at the waypoint`: the first second with `waypointAlert` lies 14 to 16 s
    before the passage; with `turnAnticipation` written false before the start: 35 to 37 s.
  - `the Direct To stays past the waypoint`: 60 s after the passage the same active ident, distance growing, `toFrom`
    FROM, NAV 1's indicator decodes to `from`.
  - `the recentering after a jump off course`: the aircraft jumped 3 NM sideways; D->, ENT; within 2 minutes back
    under 0.1 NM of the new course.
  - `the fix lost and regained` (Review Focus 4): `loseFix`; no error; NAV 1 FLAG; fix back: navigation resumes.
- [ ] **Step 2:** fail. **Step 3:** implement the harness. **Step 4:** pass; `npm test -w kln89`.
- [ ] **Step 5:** commit "The flight stage of the KLN 89's tests, with a Direct To".

### Task 18: Tick cost, documents and the roadmap

**Files:**
- Modify: `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/README.md` if it lists features, the root
  `CLAUDE.md` (the table row of `kln89/`), `kln90b/docs/architecture.md` (the engine is in the core now),
  `klncore/CLAUDE.md` if its list of what is in the core is kept there, `kln89/docs/roadmap.md`

- [ ] **Step 1:** a throwaway Node benchmark (not committed) of the KLN 89's calculation tick with a Direct To active:
  median and maximum of 1000 ticks; record the numbers in the roadmap's block.
- [ ] **Step 2:** the roadmap: rows `8a` (done, with the date) and `8b` (open) in the table; block 8 rewritten as 8a
  (done, with "Against the plan", the calls, the trainer check, the tick cost) and 8b (goal, guide pages, builds:
  the message handler, the `M` prompt, the message page, the first messages with `GPS Course is NNN°`, MSG over the
  Direct To page, NAV 2, NAV 3, the restore of the active waypoint and the first page after the start-up, OTH 4's arrow
  and refusal, `Save WPT at`; the entries of "Left for later" under session 8 that 8a did not take); a note that the
  split was the maintainer's exception for block 8 only; "Left for later" updated (remove the self-test glyph and the
  pushed-page question; move the rest to 8b); "No source: the calls of session 8a" from §10; "Where each page is
  built" (Direct To page and NAV 1: 8a; NAV 2, NAV 3, message page: 8b); "Changes to this roadmap".
- [ ] **Step 3:** CLAUDE.md and architecture.md describe the engine in the core, the KLN 89's `NavState`, outputs,
  the Direct To page, NAV 1, the status column, the composed glyphs and the flight stage.
- [ ] **Step 4:** `npm run typecheck`, `npm test`, `npm run build -w kln89`, `npm run build -w kln90b`.
- [ ] **Step 5:** commit "The documents of session 8a of the KLN 89".
