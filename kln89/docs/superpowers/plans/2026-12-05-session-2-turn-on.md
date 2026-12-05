# Session 2: The Turn-On Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89B starts like the real unit (dark, animation, logo, Power-On page, Self Test, Initialization, VFR
and Data Base pages), and the pilot sets date, time, zone, position and units, which the unit keeps.

**Architecture:** Cut commits in `kln90b` free the aircraft inputs, the data base dates and the navdata access of
their unit imports; each then moves to `klncore`. The KLN 89 gets a `PowerOnPage` with its own timer in the
`PageContainer`, the start-up pages as `FullScreenPage`s on `MainPage`'s overlay stack, editors on a KLN 89 `Editor`
base, a `Clock` interface with a `BatteryClock`, its own time zones and unit formats, and SET 2 and SET 8 in the
page tree.

**Tech Stack:** TypeScript (`target: es2017`), `@microsoft/msfs-sdk`, Vitest (Node and happy-dom), rollup, Sass, the
font tool of `kln89/tools/font/`.

**Spec:** [../specs/2026-12-05-session-2-turn-on-design.md](../specs/2026-12-05-session-2-turn-on-design.md). Read
it first, with the three `CLAUDE.md` files, `kln89/docs/architecture.md`, `kln89/docs/font.md` and block 2 of
`kln89/docs/roadmap.md`. Section numbers below ("spec 8") are sections of the spec. The spec has every layout with
its cells and every editing rule; this plan does not repeat them.

## Global Constraints

- Branch `kln89-session2-turn-on`. Never push. Commit messages are plain sentences in American English and end with
  the `Co-Authored-By` line of the session.
- **A cut is a commit in `kln90b` that changes no behavior; a move is a commit of its own that changes no
  behavior.** After every commit of tasks 2 to 6: `npm run typecheck` and `npm test` in the repository root are
  green, and `npm run build -w kln90b` succeeds (it fails on an import cycle). A KLN 90B test may change only in its
  import paths. Code a cut or a move needs to stay green is part of that commit.
- A moved file keeps its path under `klncore/src/` (`kln90b/src/data/navdata/X.ts` becomes
  `klncore/src/data/navdata/X.ts`), and its test the same path under `klncore/test/`. Use `git mv`.
- The core knows no unit: no import from a unit, no unit name in a condition, parameter or option. In the core a
  comment names the guide of every page number (`KLN 90B 3-29`, `KLN 89 3-33`).
- The KLN 89 never reads or writes a storage key that does not start with `KLN89B.`.
- KLN 89 code uses the constants of `HEvents.ts`, `LVars.ts` and `BorrowedIdentity.ts`, never the strings.
- DOM changes only in display ticks. The exceptions: `PageContainer` swaps the full page at once, the two error
  pages show at once, and (new, spec 4) the Power-On page's timer and `MainPage`'s first overlay.
- The screen contract of `kln89/docs/architecture.md`, UI 5: `data-row`/`data-column`, nothing covers, `d-none`
  only, one font class per element, flashing by class.
- Special glyph characters are `\u` escapes in source and tests; search for non-ASCII characters after an edit.
- The timing constants are exactly `DARK_TIME = 2600`, `STEP_TIME = 410`, `LOGO_TIME = 12100`,
  `POWER_ON_PAGE_TIME = 3900` (milliseconds).
- Never copy text from the Pilot's Guide or frames of the videos; cite page numbers and timestamps. Every text on
  the screen has its source in a comment. The spec's assumptions are marked as assumptions in the code.
- No counts in prose for things that grow (docs and comments).
- `keyboard(key)` of every new field returns false.
- Tests of one file: `npx vitest run <path>` in the project folder.

## Review Focus

- **A power loss inside the start-up.** A power-off at any step leaves the dark screen and no timer running; the
  next power-on starts at the dark time. A loss shorter than the power supply's ride-through changes nothing.
  (Task 13.)
- **A late timer.** When the timer fires late (a stalled frame), the page shows the state of the elapsed time and
  never runs behind; a jump past 24340 ms goes straight to the Self Test page. (Task 13.)
- **A date entered in a zone that is on another day than UTC.** `29 FEB 00 2255 UTC` reads `01 MAR 00 1055 LCL` at
  +12:00; a date entered in that zone keeps the zone's time of day. (Tasks 9 and 15.)
- **No airport in reach, and the default position 0° / 0°.** The reference stays blank, nothing throws, and a
  search still running when the page is left does not write to a destroyed page. (Tasks 11 and 16.)
- **Saved settings of session 1 without the new keys,** and a saved `timezone` or unit outside its list: the
  defaults apply. (Task 8.)

---

### Task 1: The trainer data and the record

**Files:**
- Create: `docs/kln89-trainer-data/2026-12-05/report-startup-animation.md`, `report-startup-pages.md`,
  `startup/frame-000.txt` to `frame-019.txt`, `startup/frames.csv`, `startup/logo.txt`, `startup/poweron.txt`
- Modify: `docs/kln89-trainer-record.md`

- [ ] **Step 1:** Copy from `C:\Users\denni\AppData\Local\Temp\claude\s\220201456809\scratchpad\`: `trainer\report.md`
  as `report-startup-animation.md`, `trainer2\report.md` as `report-startup-pages.md`, and from `trainer\` the frame
  files, `frames.csv`, `logo.txt`, `poweron.txt` into `startup/`. Remove scratchpad paths and the "state left
  behind" tool lists from the reports; keep every reading. No screenshot, no recording.
- [ ] **Step 2:** Add two dated blocks to `docs/kln89-trainer-record.md` in the form of its last block: 2026-12-04
  (the start-up animation: the step rule, dark outside the bars, the bars' 36 dot rows, the logo page, the trainer's
  own timing and that it is not the unit's) and 2026-12-05 (the Self Test, Initialization, Data Base and Fuel on
  Board pages, the editing rules, SET 2, SET 8, the cursor's look by kind of field, what was not checked).
- [ ] **Step 3:** Commit: `The trainer's readings of the KLN 89's start-up, its start-up pages, SET 2 and SET 8`.

### Task 2: `Conversions.ts` to the core

**Files:** `git mv kln90b/src/data/Conversions.ts klncore/src/data/Conversions.ts`; its test, if one exists under
`kln90b/test/unit/data/`, likewise; the import lines of its users in `kln90b`.

- [ ] **Step 1:** Move, fix the imports to `@klncore/data/Conversions`, add the guide name to its page-number
  comments.
- [ ] **Step 2:** Root `npm run typecheck`, `npm test`, `npm run build -w kln90b`. Expected: green.
- [ ] **Step 3:** Commit: `Conversions moves to the core`.

### Task 3: `Database` to the core

**Files:** `kln90b/src/data/navdata/Database.ts`, `kln90b/src/KLN90BCore.ts` (where it is built),
`kln90b/test/unit/data/navdata/Database.test.ts`, `kln90b/test/harness/singletons.ts`,
`klncore/testing/sim/staticCaches.ts` (new).

**Interfaces:**
- Produces: `class Database { constructor(now: () => TimeStamp); readonly expirationDateString: string;
  isAiracCurrent(time?: TimeStamp): boolean; readonly expiration: TimeStamp }` in
  `@klncore/data/navdata/Database`; `clearStaticCaches(): void` in `@klncore/testing/sim/staticCaches`.

- [ ] **Step 1 (cut):** The constructor takes `now: () => TimeStamp` in place of `Sensors`; `KLN90BCore` passes
  `() => sensors.in.gps.timeZulu`. Run the three checks. Commit: `Database takes the time as a function`.
- [ ] **Step 2 (cut):** Move the part of `singletons.ts`'s `clearStatic` that clears the SDK's static caches into
  `klncore/testing/sim/staticCaches.ts` as `clearStaticCaches`, and let `clearStatic` call it. Run the checks.
  Commit: `The clearing of the SDK's static caches moves to the core's test support`.
- [ ] **Step 3 (move):** `git mv` the class and its test; the test imports only `@klncore`. Run the checks. Commit:
  `Database moves to the core`.
- [ ] **Step 4 (new, squashed later into "the core's new tests"):** Failing test in
  `klncore/test/unit/data/navdata/Database.test.ts`: with `DEFAULT_NAVDATA_RANGE` (`MAY15JUN12/26`),
  `database.expiration` is the cycle's `expirationTimestamp` as a `TimeStamp`. Add the public readonly field
  `expiration`. Commit.

### Task 4: The navdata access to the core

**Files:** `kln90b/src/data/navdata/{IcaoBuilder,KLNFacilityRepository,KLNFacilityLoader}.ts`,
`kln90b/src/services/PendingCalls.ts`, their tests, `kln90b/test/harness/navdata/{MemoryFacilityClient,builders,airspaces}.ts`,
`kln90b/test/harness/flight/geo.ts`, `kln90b/test/unit/harness/navdata.test.ts`.

**Interfaces:**
- Produces in `@klncore/data/navdata/…`: `IcaoBuilder` exports unchanged; `getRepository(bus: EventBus,
  maxUserWaypoints: number)` (the first caller's limit holds); `KLNFacilityLoader`, `ActualFacilityClient` unchanged.
  `@klncore/services/PendingCalls` unchanged. `@klncore/testing/navdata/MemoryFacilityClient`,
  `@klncore/testing/navdata/builders` (`airport`, `vor`, `ndb`, `intersection`).

- [ ] **Step 1 (cut):** `getRepository` takes the limit; every KLN 90B caller passes `MAX_USER_WAYPOINTS`; the
  repository no longer imports `KLN90BUserWaypoints`. Checks. Commit.
- [ ] **Step 2 (cut):** Split `IcaoBuilder.test.ts`: the cases of `IcaoFixedLength` (or whatever the file tests that
  is not in `IcaoBuilder.ts`) go to a test file of their own beside it. Checks. Commit.
- [ ] **Step 3 (moves, one commit each, in this order):** `IcaoBuilder` with its test; `KLNFacilityRepository` with
  its test; `KLNFacilityLoader` with its test; `PendingCalls` with its test. A test that needs the KLN 90B's harness
  gets what it needs moved first (step 4 may have to come before it); a test that boots a KLN 90B stays. Checks after
  each.
- [ ] **Step 4 (move):** `MemoryFacilityClient.ts` and `builders.ts` to `klncore/testing/navdata/`, with the
  distance helper they import (`distanceToBoxNm` and what it needs of `geo.ts`) as
  `klncore/testing/navdata/geometry.ts`; the KLN 90B's `airspaces.ts` and `geo.ts` import it from there. The part of
  `harness/navdata.test.ts` that tests the moved files moves to `klncore/test/unit/testing/navdata.test.ts`.
  Checks. Commit.

### Task 5: The input ports to the core

**Files:** `kln90b/src/Interconnect.ts`, new `kln90b/src/InputPort.ts` then `klncore/src/inputs/InputPort.ts`.

**Interfaces:**
- Produces in `@klncore/inputs/InputPort`: `interface InputPort { readonly name: string; readonly isReceiving:
  boolean; read(simVar: string, unit: SimVarValueType | string): any }`, `class SimVarInput implements InputPort
  { constructor(name: string, isFailed?: () => boolean) }`, and
  `interface AircraftInputPorts { readonly grayCode: InputPort; readonly rs232In: InputPort; readonly airdata:
  InputPort; readonly obs: InputPort; readonly heading: InputPort; readonly gpsDisplayed: InputPort }`.

- [ ] **Step 1 (cut):** In `kln90b`, `InputPort` and `SimVarInput` go to `src/InputPort.ts` with the new interface
  `AircraftInputPorts`; `Interconnect implements AircraftInputPorts` and re-exports nothing (fix the importers).
  Checks. Commit.
- [ ] **Step 2 (move):** `git mv` to `klncore/src/inputs/InputPort.ts`. Checks. Commit.

### Task 6: `Airdata` and the indicator inputs to the core

**Files:** `kln90b/src/Sensors.ts`, `kln90b/src/settings/KLN90BPlaneSettings.ts`,
`kln90b/src/settings/KLN90BUserSettings.ts`, `klncore/src/settings/CoreUserSettings.ts`, new
`klncore/src/inputs/{InputSettings,Airdata,IndicatorInputs}.ts`, `klncore/test/unit/inputs/*.test.ts`.

**Interfaces:**
- Produces in `@klncore/inputs/InputSettings`:
  ```ts
  export interface InputSettings {
      input: {
          altimeterInterfaced: boolean;
          airdata: { isInterfaced: boolean; baroSource: number };
          obsSource: number;
          headingInput: boolean;
          headingSimVar: string;
      };
  }
  ```
  (exactly the members the two classes read; `KLN90PlaneSettings` satisfies it structurally).
- `CoreUserSettingsTypes` gains `barosetting: number`.
- `@klncore/inputs/Airdata`: `class Airdata implements CalcTickable { constructor(userSettings:
  UserSettingManager<CoreUserSettingsTypes>, options: InputSettings, ports: AircraftInputPorts); barometer: Inhg;
  pressureAltitude: Feet | null; tas, mach, sat, tat; tick(): void; getIndicatedAlt(): Feet | null }`.
- `@klncore/inputs/IndicatorInputs`: `class IndicatorInputs { constructor(options: InputSettings, ports:
  AircraftInputPorts); obsMag: number | null; headingGyro: Degrees | null; gpsIsNavSource: boolean;
  readIndicator(): void; readHeading(): boolean; isHeadingAvailable(): boolean }`.

- [ ] **Step 1 (cut):** `barosetting` moves from `KLN90BUserSettingsTypes` to `CoreUserSettingsTypes` (the KLN 90B's
  definition with its default stays in `KLN90BUserSettings`; the KLN 89's settings class gets the definition in
  this same commit, default 29.92, because its type now requires it). `Airdata` goes to `kln90b/src/Airdata.ts`
  typed against `InputSettings` (declared for now in `kln90b/src/InputSettings.ts`), the core's settings type and
  `AircraftInputPorts`. Checks. Commit.
- [ ] **Step 2 (cut):** `IndicatorInputs` in `kln90b/src/IndicatorInputs.ts` takes over from `SensorsIn` the three
  values, `readHeading` and `isHeadingAvailable`. `SensorsIn` holds one, keeps public getters `obsMag`,
  `headingGyro`, `gpsIsNavSource`, `isHeadingAvailable()` that delegate (so no reader changes), and its `tick` calls
  `readIndicator()`, `readHeading()`, then `gps.tick()`, `fuelComputer.tick()`, `airdata.tick()`: the old order.
  `SimVarSync` and every other writer of `options.input.*` keep working because the same options object is passed.
  Checks. Commit.
- [ ] **Step 3 (move):** `git mv` the three files to `klncore/src/inputs/`. Checks. Commit.
- [ ] **Step 4 (new core tests):** `klncore/test/unit/inputs/Airdata.test.ts` and `IndicatorInputs.test.ts` over
  `coreSimEnv()` and plain `SimVarInput`s. Cases: gray code rounds to 100 ft and is null when the port does not
  receive; no altimeter and no air data leaves `pressureAltitude` null; `getIndicatedAlt` at 29.92 equals the
  pressure altitude; the barometer is written back to `barosetting`; `obsMag` is null when the GPS is not displayed,
  with source 0, and when the port does not receive, and reads `Nav OBS:1` / `Nav OBS:2` otherwise; the heading is
  null without `headingInput`. Assert literals. Commit.

### Task 7: The new glyphs

**Files:** `kln89/font/matrix.glyphs`, `kln89/docs/font.md`, `kln89/docs/font-glyphs.svg` (generated),
`kln89/src/Screen.ts`, `kln89/test/unit/font/StartupGlyphs.test.ts` (new).

**Interfaces:**
- Produces in `src/Screen.ts`, as `\u` escapes of free Private Use code points after the existing ones:
  `LOGO_AIRPLANE_TOP` (2 characters), `LOGO_AIRPLANE` (5), `SELF_TEST_CDI` (11), `UNIT_KPH` (2).

- [ ] **Step 1: Failing test.** For each glyph, draw it with `tools/font/glyphs.mts` and compare its dots with the
  trainer data: the airplane against dot rows 16 to 26, dot columns 21 to 55 of
  `docs/kln89-trainer-data/2026-12-05/startup/logo.txt` (cells 3 to 7 of rows 1 and 2); `k/h` against the two cell
  pictures of `report-startup-pages.md`; `self-test-cdi` against the dot columns of spec 6 (scale dots, triangle,
  bar), cells 11 to 21.
- [ ] **Step 2:** Add the four glyphs to `matrix.glyphs` with the evidence `trainer` and a header that says what
  each is and where its dots come from. `logo-airplane-top` is cells 3 and 4 of text row 1, `logo-airplane` cells 3
  to 7 of text row 2.
- [ ] **Step 3:** `npm run font:sheet -w kln89`; add the glyphs to the lists of `docs/font.md`. Run
  `npm test -w kln89`. Expected: green, including the sheet test.
- [ ] **Step 4:** Commit (group "the KLN 89's code").

### Task 8: Settings and aircraft configuration

**Files:** `kln89/src/settings/KLN89BUserSettings.ts`, `kln89/src/settings/KLN89BPlaneSettings.ts`,
`kln89/test/unit/settings/*.test.ts`, `kln89/test/render/Storage.test.ts`.

**Interfaces:**
- `KLN89BUserSettingsTypes = CoreUserSettingsTypes & { clockOffset: number; timezone: number; localTimeOffset:
  number; lastLatitude: number; lastLongitude: number; baroUnit: BaroUnit; altitudeUnit: AltitudeUnit;
  distanceUnit: DistanceUnit }` with defaults `0, 0, 0, 0, 0, 'inHg', 'ft', 'nm'`; the unit types
  `BaroUnit = 'inHg' | 'mB' | 'hP'`, `AltitudeUnit = 'ft' | 'm'`, `DistanceUnit = 'nm' | 'km'` live in
  `src/data/UnitFormat.ts` (task 10 fills it; declare the types here).
- `enum Approval { VFR, EnRoute, Approach }`;
  `interface KLN89BPlaneSettings extends InputSettings { approval: Approval }`. The parser reads `Approval`
  (`VFR` | `EnRoute` | `Approach`, default `Approach`), `Input.AltimeterInterfaced` (boolean, default true),
  `Input.ObsSource` (0, 1, 2; default as the KLN 90B's parser), and sets as constants
  `airdata: {isInterfaced: false, baroSource: 0}`, `headingInput: false`,
  `headingSimVar: 'PLANE HEADING DEGREES GYRO'`.

- [ ] **Step 1: Failing tests.** Each key's values and default; an invalid value gives a problem line and the
  default; the keys of an instrument named `KLN90B` are not read and those of `KLN89B` are (remove the comment in
  the test file that left this to session 2). User settings: each default; a stored `timezone` of 99 and a stored
  `baroUnit` of `"x"` read as the default through the accessors of tasks 9 and 10 (write those two cases there).
- [ ] **Step 2:** Implement. **Step 3:** Storage case: after a power cycle with changed settings every written key
  starts with `KLN89B.` and the KLN 90B's values are unchanged. **Step 4:** tests green; commit.

### Task 9: The clock and the time zones

**Files:** `kln89/src/data/Clock.ts`, `kln89/src/data/BatteryClock.ts`, `kln89/src/data/Timezones.ts`, tests under
`kln89/test/unit/data/`.

**Interfaces:**
- `interface Clock { now(): TimeStamp; set(utc: TimeStamp): void }` (UTC, the core's `TimeStamp`).
- `class BatteryClock implements Clock { constructor(clockOffset: UserSetting<number>) }`: `now` is the sim's time
  (`E:ABSOLUTE TIME` in seconds, converted as `Gps.ts` does: `(s − 62135596800) × 1000`) plus the offset; `set`
  stores `utc − simTime`.
- `interface Zone { code: string; name: string; offsetMinutes(): number }`; `ZONES: readonly ZoneDefinition[]` in
  the order and with the 16-cell name lines of spec 9; `LCL_INDEX`;
  `class Timezones { constructor(userSettings); current(): Zone; index(): number; setIndex(i: number): void;
  localOffsetMinutes(): number; setLocalOffsetMinutes(m: number): void; lclNameLine(): string;
  toZone(utc: TimeStamp): TimeStamp; fromZone(local: TimeStamp): TimeStamp }`. An index outside the list reads as 0.

- [ ] **Step 1: Failing tests.** `BatteryClock`: with offset 0 `now()` is the fake clock's `DEFAULT_START`; after
  `set` to a time T, `now()` is T, and after 90 s of fake time T + 90 s; the offset survives a new instance over the
  same setting. Zones: the list's order and every name line as literals; `EST` at 14:15 UTC gives 09:15;
  `29 FEB 2000 22:55 UTC` at LCL +12:00 gives `01 MAR 2000 10:55`; `lclNameLine()` gives `Local=UTC+00:00 `,
  `Local=UTC-03:30 ` for −210; `setLocalOffsetMinutes` clamps to ±720 and keeps the value when another zone is
  selected.
- [ ] **Step 2:** Implement. **Step 3:** green; commit.

### Task 10: The unit formats

**Files:** `kln89/src/data/UnitFormat.ts`, `kln89/test/unit/data/UnitFormat.test.ts`,
`kln89/src/controls/StatusColumn.tsx`.

**Interfaces:**
- `class UnitFormat { constructor(userSettings); distanceUnit(): string /* 'nm' | 'km' */; speedUnit(): string
  /* 'kt' | UNIT_KPH */; altitudeUnit(): string /* 'ft' | 'm' */; distance(nm: number): number; altitude(ft:
  number): number; baro(inHg: number): string /* 6 cells: '30.12"', '1013mB', '1013hP' */ }`. Conversions with the
  SDK's `UnitType`. An unknown stored unit reads as the default.

- [ ] **Step 1: Failing tests** with literals: 34.5 NM is 63.9 km; 1560 ft is 475 m; 29.92 inHg is `29.92"`,
  `1013mB`, `1013hP`; the two fallback cases of task 8. Render: the status column's invalid distance reads `--.-km`
  after `distanceUnit` is `km` (add to `test/render/StatusColumn.test.ts`).
- [ ] **Step 2:** Implement; the status column takes the unit from `UnitFormat`. **Step 3:** green; commit.

### Task 11: The services in the bag

**Files:** `kln89/src/Interconnect.ts`, `kln89/src/KLN89BPlatform.ts`, `kln89/src/KLN89BCore.ts`,
`kln89/src/pages/Page.tsx`, `kln89/src/data/navdata/ReferenceAirport.ts`, `kln89/test/harness/boot.ts`, tests.

**Interfaces:**
- `class Interconnect implements AircraftInputPorts`: `grayCode`, `rs232In`, `obsResolver`, `gpsDisplayed` as
  `SimVarInput`s that never fail; `airdata` and `heading` return `rs232In`, `obs` returns `obsResolver` (the KLN 89
  has no ARINC 429; cite the Installation Manual's figure 2-1).
- `KLN89BPlatform { facilityClient(bus: EventBus): ActualFacilityClient }`; `SIM_PLATFORM` gives the sim's client
  as the KLN 90B's platform does; `bootUnit` gets the option `facilities?: Facility[]` and passes a
  `MemoryFacilityClient` (also sets the game var `FLIGHT NAVDATA DATE RANGE` to `DEFAULT_NAVDATA_RANGE`, option
  `navdataRange?: string`, and calls `clearStaticCaches()` in teardown).
- `PageProps` gains `clock: Clock`, `timezones: Timezones`, `units: UnitFormat`, `airdata: Airdata`,
  `indicator: IndicatorInputs`, `database: Database`, `facilityLoader: KLNFacilityLoader`,
  `referenceAirport: ReferenceAirportSearch`.
- `interface Reference { ident: string; radialMag: number | null; distanceNm: number }`;
  `class ReferenceAirportSearch { constructor(loader: KLNFacilityLoader); find(lat: number, lon: number):
  Promise<Reference | null> }`: the nearest airport of any kind within `REACH_NM = 200`; `radialMag` is the
  magnetic bearing from the airport to the position by the SDK's `MagVar` at the airport, rounded, 360 for north,
  and null when the distance is 0.

- [ ] **Step 1: Failing tests.** `ReferenceAirportSearch` over a memory client with two airports: the nearer one
  wins; ident, radial and distance as literals computed by hand for a position due east of the airport at a known
  variation; null with no airport within 200 NM; null radial at the airport's own position. Render: a booted unit
  has every new member in the props (`propsReady`), and the calculation tick updates `indicator.obsMag` from the
  fake sim.
- [ ] **Step 2:** Implement. `KLN89BCore.asyncInit` awaits the facility loader's initialization through
  `PendingCalls` as `KLN90BCore` does, builds the services, gives the `TickController` the calculation tickable that
  calls `indicator.readIndicator()`, `indicator.readHeading()`, `airdata.tick()`. The repository limit is
  `MAX_USER_WAYPOINTS = 500` in `src/settings/` (cite the guide page of the user waypoint count).
- [ ] **Step 3:** green; commit.

### Task 12: The cursor's look by kind of field

**Files:** `kln89/src/controls/FieldLook.ts`, `Button.tsx`, `displays/TextDisplay.tsx`, `selects/CyclicField.tsx`,
`kln89/src/pages/FourLinePage.tsx`, `FullScreenPage.tsx`, `kln89/test/harness/pages.ts`,
`kln89/test/render/Cursor.test.ts`.

- [ ] **Step 1: Failing test.** On `FullScreenFieldsTestPage`, a `Button` under the cursor has the mask `B` on the
  dark tick (all dark) and a data field (`CyclicField`) has `u` (underline alone); on a `FourLinePage` a `Button`
  now also has `B`.
- [ ] **Step 2:** Remove `cursorLook` from both page classes and the `look` parameter from the three controls;
  `Button` uses `CursorLook.AllDark`, every other field `CursorLook.UnderlineStaysLit`. Mark the `Button` in the
  page area as unchecked (spec 5).
- [ ] **Step 3:** green; commit.

### Task 13: The Power-On page and the start-up sequence

**Files:** `kln89/src/pages/PowerOnPage.tsx`, `kln89/src/pages/StartupTiming.ts`, `PageManager.ts`, `MainPage.tsx`,
`KLN89BCore.ts`, `kln89/test/harness/{boot,pages}.ts`, `kln89/test/render/PowerOn.test.ts`, the session 1 render
tests.

**Interfaces:**
- `StartupTiming.ts`: the four constants; `type StartupState = {phase: 'dark'} | {phase: 'animation', step: number
  /* 1..14 */} | {phase: 'logo'} | {phase: 'powerOn'} | {phase: 'done'}`;
  `startupState(elapsedMs: number): StartupState`;
  `animationRows(step: number): {text: string, reverse: boolean}[][]`: per text row the runs of cells, where a cell
  *c* is a reverse blank when `step − 3 <= |c − 11| <= step − 1`, the logo's character when `|c − 11| < step − 3`,
  and a blank otherwise; `LOGO_ROWS` and `POWER_ON_ROWS` as the four strings of spec 4.
- `PowerOnPage` (a `Page`, props `PageProps & {onDone: () => void}`): notes `Date.now()` at construction, runs a
  `setTimeout` chain to the next boundary, renders the state of the elapsed time in each callback, flashes row 1 of
  the text page in `tick(blink)`, clears its timer in `destroy()`.
- `PageManager.startPowerOn(props: PageProps): void`; `PageManager.startMainPage(props, firstOverlay?:
  (props: PageProps) => FullScreenPage)`; `MainPageProps` gains `firstOverlay?: FullScreenPage`, rendered at once
  with the frame hidden.
- `KLN89BCore`: `onPowerOn` calls `startPowerOn`, unless the power-on is the forced one of an engine that runs
  (`ENG COMBUSTION:1` at init; a flag set around `powerSupply.forceReadyToUse()`), which calls `startMainPage`
  without an overlay.
- Harness: `bootUnit` option `engineRunning?: boolean` (default false); `poweredUnit()` boots with
  `engineRunning: true` and returns the unit on the frame; new `startedUnit()` powers on by the knob, advances
  24340 ms and returns the unit on the Self Test page; `HeadlessUnit.advance(ms: number)`.

- [ ] **Step 1: Failing unit tests** for `startupState` and `animationRows`: the state at 0, 2599, 2600, 3009, 3010,
  8339, 8340, 20439, 20440, 24339, 24340; step 1 covers only cell 11; step 4 covers 8-10 and 12-14 and shows the
  logo in cell 11 only; step 5's row 1 reads the logo's characters in cells 10 to 12 and blanks outside the bars;
  step 14 covers cells 0 and 22 and shows the whole logo between; every row of every step is 23 cells.
- [ ] **Step 2: Failing render tests** on the fake clock: after the knob the screen is blank until 2599 ms; at
  2600 ms `mask()` has `I` in cell 11 of all four rows and nowhere else; at 8340 ms `text()` equals `LOGO_ROWS` with
  no `I`; at 20440 ms `text()` equals `POWER_ON_ROWS`, and row 1 is `B` on a dark tick; at 24340 ms the Self Test
  page shows and the status column never showed (assert the frame is hidden in the same instant); no page bar
  throughout. Review focus: a power-off at 5000 ms gives the blank screen and `vi.getTimerCount()` has no start-up
  timer left, and a power-on after it is blank again for 2600 ms; advancing the clock in one jump of 30 s goes
  straight to the Self Test page without an error; with `engineRunning` the frame shows at once and a later knob
  power cycle runs the start-up.
- [ ] **Step 3:** Implement. The Self Test page of task 14 does not exist yet: push a stub `FullScreenPage` and
  replace it in task 14.
- [ ] **Step 4:** Move the session 1 tests to `poweredUnit()`'s new form; `Power.test.ts` keeps one knob power-on
  that now expects the dark screen. All tests green. Commit.

### Task 14: The Self Test page

**Files:** `kln89/src/pages/startup/SelfTestPage.tsx`, `kln89/test/render/SelfTestPage.test.ts`.

**Interfaces:** Consumes `props.units`, `props.airdata`, `props.indicator`, `props.planeSettings`. Produces
`class SelfTestPage extends FullScreenPage`; ENT on `Ok?` replaces it with `InitializationPage` (a stub until
task 16).

- [ ] **Step 1:** Render the page figure 3-4 as an image (`reference-library.md` says how) and read the cells of
  row 1 with an altitude input; write them into the page's comment as an assumption from the figure.
- [ ] **Step 2: Failing tests:** the four rows as literals without an altitude input (`Input.AltimeterInterfaced`
  false) and with one (fake sim `PRESSURE ALTITUDE` 1560, baro 30.12); `63.9 km` with kilometers; the altitude in
  meters and the barometer as `1013mB`; dashes for a missing altitude; `OBS 210°` with source 1, GPS displayed and
  `Nav OBS:1` 210, `OBS ---°` otherwise; `SELF_TEST_CDI` in cells 11 to 21 of row 0; `Ok?` underlined and `B` on
  the dark tick; CRSR off and on returns to `Ok?`; ENT with the cursor off does nothing; the knobs, CLR and MSG do
  nothing; ENT on `Ok?` shows the next page.
- [ ] **Step 3:** Implement. **Step 4:** green; commit.

### Task 15: The editors

**Files:** `kln89/src/controls/editors/{Editor,DateEditor,TimeEditor,LatitudeEditor,LongitudeEditor,OffsetEditor}.tsx`,
`kln89/src/controls/selects/ZoneSelect.tsx`, tests under `kln89/test/render/editors/`.

**Interfaces:**
- `abstract class Editor implements Field`: parts with their values, the closed and the open look, the rules of
  spec 8; `constructor(parts, convertValueToParts, convertPartsToValue: (...) => T | null, enterCallback: (value:
  T) => void)`; a `null` from the conversion means an invalid entry: nothing is saved, the entry closes with the
  old value, the cursor stays, and `onInvalid?: () => void` is called. Take the KLN 90B's `controls/editors/Editor.tsx`
  as the start and change it; say in the header what differs.
- `DateEditor(value: () => TimeStamp, onEnter: (date: {year, month, day}) => void)`, 9 cells;
  `TimeEditor(value: () => TimeStamp, onEnter: (hours, minutes) => void)`, 4 cells;
  `LatitudeEditor`/`LongitudeEditor(value: () => number, onEnter: (deg: number) => void)`, 11 cells;
  `OffsetEditor(value: () => number, onEnter: (minutes: number) => void)`, 6 cells;
  `ZoneSelect(timezones: Timezones)`, 3 cells, immediate.

- [ ] **Step 1: Failing tests** on a test page that holds one of each, text and mask after each click: every row of
  the table of spec 8 (first click in both directions, the ranges and wraps of each part); the outer knob stops at
  both ends of an open entry; ENT with untouched parts takes the lowest value (`05 ___ __` gives `05 JAN 00`); CLR
  restores; ENT on 30 FEB keeps the old date, leaves the cursor on the closed field and calls `onInvalid`; `29 FEB
  00` is accepted, `29 FEB 01` is not; the longitude reads `W089°` open and `W 89°` closed; latitude `N 89°59.99'`
  and longitude `E179°59.99'` can be entered; the zone select wraps both ways from `UTC` to `LCL`; the offset's
  first click is `+__:__`, hours wrap 00 to 12, minutes toggle 00 and 30. Review focus: a date entered with LCL
  +12:00 selected while UTC is on the day before stores the zone's date with the time of day unchanged.
- [ ] **Step 2:** Implement. **Step 3:** green; commit.

### Task 16: The Initialization page

**Files:** `kln89/src/pages/startup/InitializationPage.tsx`, `kln89/test/render/InitializationPage.test.ts`.

- [ ] **Step 1: Failing tests:** the layout of spec 7 as literals for a fixed clock, a stored position and one
  airport; the reference cells are blank until the search's promise resolves and filled after the next tick; the
  radial without a leading zero, `---` at the airport, a blank reference with no airport and at 0° / 0°; kilometers;
  the cursor starts on `Ok?`, the field order by the outer knob in both directions with stops at the ends (no `WPT`
  stop); CRSR off then on lands on the date; entering a time sets the clock (seconds 0) and shows it in the zone;
  the zone select changes the shown hour at once; ENT on a latitude saves `lastLatitude`, moves to the longitude and
  starts a new search; ENT on `Ok?` goes on (VFR page with `Approval` `VFR`, else Data Base page); leaving the page
  while a search runs writes nothing and throws nothing.
- [ ] **Step 2:** Implement. The time shown is hours and minutes of `timezones.toZone(clock.now())`, refreshed each
  tick. **Step 3:** green; commit.

### Task 17: The VFR page and the Data Base page

**Files:** `kln89/src/pages/startup/{VfrPage,DataBasePage}.tsx`, `kln89/test/render/StartupPages.test.ts`.

- [ ] **Step 1:** Read the cells of the VFR page from the Self Test video at 03:30 to 04:05 (one full-resolution
  frame, as `kln89-videos-index.md` says; the frame stays in the scratchpad) and write them into the page's comment
  with the timestamp.
- [ ] **Step 2: Failing tests:** the Data Base page as literals: `INTERNATIONAL` from cell 0 and `Data Base` in
  cells 14 to 22; `Expires 11 JUN 2026`-style line in cells 3 to 21 from `DEFAULT_NAVDATA_RANGE` with the clock
  before the expiry, `Expired` with the clock set after it (take the exact date from `database.expiration`, written
  as a literal); row 2 blank with `Approach`, `GPS Approaches Disabled` with `EnRoute`, blank with `VFR`;
  `Acknowledge?` in cells 6 to 17 under the cursor; CRSR does nothing; ENT shows the frame with NAV 1 and its page
  bar. The VFR page: its text, only with `VFR`, ENT goes to the Data Base page. One test runs the whole start-up from
  the knob to the frame by time and ENT.
- [ ] **Step 3:** Implement; the comment at `INTERNATIONAL` says that the unit leaves the real one here on purpose
  (spec 12). **Step 4:** green; commit.

### Task 18: SET 2

**Files:** `kln89/src/pages/Set2Page.tsx`, `kln89/src/pages/PageTrees.ts`, `kln89/test/render/Set2Page.test.ts`.

- [ ] **Step 1: Failing tests:** the layout of spec 10 as literals with the seconds; the name line of three zones
  and of LCL; CRSR lands on the date, the order date, time, zone, and the offset only with LCL; the outer knob stops
  at the date; a time entry shows `00__:00` with standing seconds and ENT restarts the seconds at 00; with the
  cursor on the date or the time the shown time stands still and jumps to the clock's time when the cursor moves to
  the zone; an invalid date shows the scratchpad `Invald` / ` Ent  ` (`showScratchpad`); the ENT prompt flashes
  during an entry; `Mag Var: >Auto` is no field; the date, zone and offset survive a power cycle and the clock runs
  on over it; the page id is `SET 2`.
- [ ] **Step 2:** Implement, replace the placeholder of SET 2 in `PageTrees.ts`. **Step 3:** green; commit.

### Task 19: SET 8

**Files:** `kln89/src/pages/Set8Page.tsx`, `kln89/src/controls/selects/UnitSelect.tsx`, `PageTrees.ts`,
`kln89/test/render/Set8Page.test.ts`.

- [ ] **Step 1: Failing tests:** the layout of spec 10; each select's values in order with the wrap; the underline
  two cells wide for `"` and `m` and five for the third; `km-k/h` with `UNIT_KPH`; the change is immediate and ENT
  does nothing; the status column reads `km` at once; the three settings survive a power cycle.
- [ ] **Step 2:** Implement, replace the placeholder. **Step 3:** green; commit.

### Task 20: The documents

**Files:** `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/docs/roadmap.md`, `kln89/README.md`,
`klncore/CLAUDE.md`, `klncore/README.md`, `kln90b/docs/architecture.md` (the moved files' new places), root
`CLAUDE.md` (the project table's line on the KLN 89).

- [ ] **Step 1:** Everything of spec 14. In the roadmap: block 2 done with the date and a link to the spec; "Left
  for later" as spec 14 lists; the two session 2 entries of session 1 removed; "Engine files that import UI files"
  and the "Changes to this roadmap" list brought up to date; the evidence rule of spec 3 goes to `kln89/CLAUDE.md`
  ("The target"), not only the roadmap.
- [ ] **Step 2:** `npm test -w kln89` (a test holds the font document). Commit.

### Task 21: Final checks and the squash

- [ ] **Step 1:** Root `npm run typecheck`, `npm test`, `npm run build`. Expected: green, both packages built.
- [ ] **Step 2:** Squash the branch as "The commits of a session" of the roadmap says: the design and the plan; every
  cut and move in its order; the core's new tests; the trainer data; the KLN 89's code in a few commits (glyphs and
  settings; services; start-up pages; editors with the Initialization page; SET 2 and SET 8); the documents.
  `git diff <old tip> <new tip>` prints nothing; `git diff -M --name-status kln89..<new tip>` shows every moved
  file as a rename; the checks of step 1 once more.
- [ ] **Step 3:** Report to the maintainer; merge into `kln89` only on approval.
