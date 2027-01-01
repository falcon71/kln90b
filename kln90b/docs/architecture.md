# KLN 90B architecture reference

Detailed companion to the KLN 90B's [CLAUDE.md](../CLAUDE.md). It covers the big-picture wiring that takes many files to see.
All paths are relative to the project folder `kln90b/`, and the code lives under `src/`. What the unit shares with
the KLN 89B is in the project `klncore/`, imported as `@klncore/…` (see the root [CLAUDE.md](../../CLAUDE.md)); that
includes the GPS receiver (Core 3). It describes the code as of v2.2.0
(commit `456356d`); check the code when this document and the code disagree, and update this document.
Automated tests are described in [test/README.md](../test/README.md).

- Part 1, **Core**: boot, tick loops, sensors/GPS, sim outputs, navigation, navdata, persistence, configuration,
  messages.
- Part 2, **UI**: pages, page trees, input routing, controls, rendering, styling.

Comments such as `3-29` in the code are page numbers in the KLN 90B Pilot's Guide (006-08773-0000), the "manual".

# Part 1: Core

## Core 0. Debug hooks and branches

- Debug hooks:
    - `KLN90PlaneSettings.debugMode` is hard-coded to `false` in `KLN90BPlaneSettingsParser`; set it to true by hand. It
      skips the test pages, gives instant brightness and makes `AudioGenerator` show `BEEP: n` on the status line.
    - A `loggingEnabled = false` flag exists in `klncore/src/data/navdata/Scanlist.ts`.
    - There is a commented-out `this.bus.onAll(console.log)` in `KLN90BCore.ts`.
    - There is a lot of `console.log`.
    - The user setting `fastGpsAcquisition` (SET 10 page) **defaults to true** (`GPS_ACQUISITION_FAST`). FAST is a hot start
      from the true state at every power-on; the receiver is otherwise the same as REAL (see Core 3).
- Other branches: `switch-to-wt-flightplan` (abandoned; see Core 5), `fuzzy-gps` (Kalman-filtered GPS noise, "not
  working very well"), `analog-xtk-filter`, `fs2020`.

## Core 1. Startup and lifecycle

`KLN90B` (`src/KLN90B.tsx`) is a thin adapter between the sim's `BaseInstrument` lifecycle and the instrument. It is
registered with `registerInstrument('kln-90b', KLN90B)`, and it has `templateID` `'KLN90B'` and `isInteractive` true.
It does the following: `Init()` calls `super.Init()` and then `core.init(xmlConfig)`; `onInteractionEvent` calls `super`
and then `core.onInteractionEvent`; `onSoundEnd` forwards to the core; and the core's re-dispatch callback is the
adapter's own `onInteractionEvent`.

`KLN90BCore` (`src/KLN90BCore.ts`) holds what used to be the instrument class: the bus, the services, the pages and
the tick loops. Its constructor takes a `KLN90BPlatform` and the re-dispatch callback. `KLN90BPlatform`
(`src/KLN90BPlatform.ts`) is what the core needs from outside the sim's global APIs (`SimVar`, `Coherent` and
`DataStore` stay global): `createFacilityClient(bus)`, `getFacilityRepository(bus)` and `getRouteManager()`. The sim
passes `SIM_PLATFORM`, which wraps the SDK `FacilityLoader`, `KLNFacilityRepository` and `FlightPlanRouteManager`. The
tests create `KLN90BCore` directly with a `FakePlatform` (test/README.md), which is the reason the split exists. The
sections below say `KLN90BCore` where the code moved and `KLN90B` where the adapter still acts.

**constructor** of `KLN90BCore` (runs before the XML config is available):

- Creates `new EventBus()`, which is the single bus for everything except the GPS receiver's private bus (#463).
- Creates `KLN90BUserSettings(bus)` and `KLN90BSettingSaveManager`, then calls `load(saveKey)` and
  `startAutoSave(saveKey)` with
  `saveKey = "${SimVar 'ATC MODEL'}.profile_1"`. **All persistent data is per aircraft model.**
- Creates `HEventPublisher` and `PageManager`.
- Subscribes to the `keyboardevent` topic (PC keyboard mode): `handleKeyboardEvent` maps keys to the knob and button
  event strings. It re-dispatches them through the callback it was given, so in the sim they pass through
  `KLN90B.onInteractionEvent` and `BaseInstrument.onInteractionEvent` as before.

**Init()** (`KLN90B.Init`, then `KLN90BCore.init`) calls `asyncInit(xmlConfig)`. Errors are published as the `error`
topic and rendered by `controls/ErrorPage` as a full-screen error page with a GitHub link.

**asyncInit()** does the following, in order:

1. `KLN90BPlaneSettingsParser().parsePlaneSettings(this.xmlConfig)`. "The xml is not available before init!"
2. `forceReadyToUse = !!SimVar 'ENG COMBUSTION:1'`. If an engine is running, this is a non-cold-and-dark start, so the
   unit skips the welcome and self-test pages.
3. `pageManager.Init(bus, userSettings)` creates the `PageContainer` and shows the `NullPage`. If the parser recorded
   invalid panel.xml values, they are published now as `panelXmlErrors`, because the page that shows them did not
   exist before. It then constructs `BrightnessManager` and `PowerSupply` (from the core, `@klncore/PowerSupply`).
   From here on, the WelcomePage can be shown while everything else initialises.
4. Constructs `AudioGenerator`, then `Sensors` (which builds `GPS` and the `KLNGPSSatComputer`), then the
   `TickController` with the display loop only (the Turn-On page ticks during the boot, #416), then calls
   `hEventPublisher.startPublish()`.
   If `forceReadyToUse` is set, it calls `powerSupply.forceReadyToUse()`.
5. Navdata: it asks the platform for the facility repository (`KLNFacilityRepository.getRepository(bus,
   MAX_USER_WAYPOINTS)`, a singleton of the core) and the facility client (in the sim
   `new FacilityLoader(FacilityRepository.getRepository(bus))`, wrapped by `trackFacilityClient` so that the calls it
   has pending are listed in `PendingCalls`), builds `KLNFacilityLoader(client, klnRepo)` from them, then `Scanlists`.
   The repository, the loader, `PendingCalls` and `IcaoBuilder` are the core's (`klncore/src/data/navdata/`,
   `klncore/src/services/`).
6. Persistence:
    - `UserWaypointPersistor.restoreWaypoints()`.
    - `FlightplanStore.read()` (`klncore/src/data/flightplan/FlightplanStore.ts`) reads the slots of the 26 plans (index 0 to 25) and
      posts nothing; `postDeleted` then posts the `WAYPOINT x DELETED` messages of the read and `createPlans` builds the
      `Flightplan`s. On failure the read rejects, `createPlans(null)` gives empty plans and `restoreSuccessFull=false`
      later produces the `USER DATA LOST` message.
    - The last active waypoint is loaded from the `activeWaypoint` setting. **That setting is saved as an ICAO V2
      string** (`ICAO.valueToStringV2`; V1 cannot hold an airport of more than four characters, #415). The read accepts
      both: a V1 string of an older version (12 characters) is parsed as V1, anything else as V2. A stored V1 value is
      not rewritten at boot; it becomes V2 the next time an active waypoint is saved, or empty once nothing is active
      (Core 6, #641).
    - When a restore failed, or `userDataFormat` is not 2, it re-persists everything in the V2 format and sets
      `userDataFormat=2` (see Core 7).
7. Constructs `VolatileMemory`, `WTFlightplanSync`, `AreaCompletion`, `AirspaceAlert`, `Vnav`, `VnavAlert`, `KLNMagvar`, `ModeController`, then adds
   the calculations to the `TickController` (Core 2, `addCalculations`), then `SimVarSync`,
   `MSA`, `TemporaryWaypointDeleter` and the core's `SidStar` with the unit's names (`KLN90B_PROCEDURE_NAMES`). The
   platform's route manager (in the sim `FlightPlanRouteManager.getManager()`) then creates `KlnEfbSaver` and
   `KlnEfbLoader` (EFB route sync).
8. `Promise.all([nearestUtils.init(), nearestLists.init(), airspaceAlert.init(), areaCompletion.init(), msa.init(basePath)])` (the MSA file
   is tracked in `PendingCalls`) then builds the **`PageProps`**,
   sets `messageHandler.persistentMessages = buildPersistentMessages(props)` and publishes **`propsReady`** with the
   props. A call in this chain that never answers means `propsReady` never comes; the self-test below reports it.

**`PageProps` is the central context object** (interface in `pages/Page.tsx`). It is passed to every page and control
and contains:
`ref, bus, userSettings, planeSettings, sensors, raimSeries (#589, STA 5's RAIM prediction, one prediction per calculation tick), pageManager, messageHandler, hardware, memory (VolatileMemory), facilityLoader,
facilityRepository, nearestLists, nearestUtils, remarksManager, scanLists, msa, vnav, modeController, database, magvar, sidstar,
pendingCalls`. The failure simulation adds `failures`, `battery`, `failureDetector` and `eepromCalibration` (after `planeSettings`).
The power-on callback that `KLN90BCore` passes to `PowerSupply` shows `WelcomePage` with a reduced `WelcomePageProps`
until `propsReady` arrives; `KLN90BCore` then swaps in the full props for the next power-on.

**Power** (`PowerSupply` in `klncore/src/PowerSupply.ts`, the event types in `klncore/src/PowerEvent.ts`):

- The class is in the core and knows no unit. `KLN90BCore` passes it the bus, the user settings (as the SDK's
  `UserSettingManager` of the core's `CoreUserSettingsTypes`, for `powercycles`), the three power H events, the LVar
  `L:KLN90B_Power`, the failure hook `batteryFailed` and two callbacks, `onPowerOn` and `onPowerOff`, which run before
  the power event and get its data. The KLN 90B's callbacks show `WelcomePage` and the `NullPage`. They run inside a
  handler of the bus, which only logs what a handler throws, so they publish an exception of the page switch on the
  `error` topic themselves, and the power event follows all the same (#558). Its tests that need
  no unit are in `klncore/test/unit/PowerSupply.test.ts`; `test/render/PowerSupply.test.ts` boots the whole unit.
- State is `powerSwitchOn` (the knob, mirrored to `L:KLN90B_Power`) AND `electricityAvailable`. `SimVarSync` sets
  `electricityAvailable` every 100 ms from `Input.ElectricitySimVar`; if that option is empty, power is always
  available.
- **Ride-through** (#332): a loss of `electricityAvailable` while the unit is powered is carried by the unit's battery
  module for `RIDE_THROUGH_TIME` (1.5 s, maintenance manual PDF 53, 54, 79, 107). Nothing changes meanwhile: no page, no
  `powerEvent`, no `powercycles` increment, and the power coming back ends it. When it runs out the loss applies as an
  ordinary power-off, so the `powerEvent` and its off time follow the actual power change, not the loss. The first
  reading, a loss while the knob is off and the knob itself act at once; turning the knob off during a ride-through
  ends it. `GPS OVERRIDDEN` stays claimed through it, because the running unit's `NavCalculator` claims it at 1 Hz.
- On a power-on edge, `PowerSupply` first asks whether the battery has failed (`batteryFailed`, the `battery` failure,
  #461). If so it publishes the bus event **`userMemoryLost`** (not cached), synchronously, so that every holder of user
  memory has reset itself before anything else of the power-on runs. It then increments the `powercycles` setting, calls
  `onPowerOn` (which shows `WelcomePage`) and publishes
  **`powerEvent {isPowered, timeSincePowerChange, memoryLost}`**, where `memoryLost` says that the event preceded it.
  Only a real power-on does this: the ride-through and the hot-swap resume publish neither. The subscribers of
  `userMemoryLost` are `KLN90BCore` (right after the settings load: `wipeStorage` in `settings/UserMemory.ts`, the loss
  counter that `asyncInit` compares across its awaits, and `USER DATA LOST`), `UserWaypointPersistor`, `VolatileMemory`
  (the flight plans, `ActiveWaypoint.forgetAll`), `RemarksManager`, `Timers` and `GPS` (`forgetMemory`).
- On a power-off edge, it calls `onPowerOff` (which shows the `NullPage`) and publishes the same event.
- `lastPowerChangeTime` starts one hour in the past, so the unit is assumed to have been off for one hour.
- Subscribers to `powerEvent`:
    - `TickController` starts and stops its loops.
    - `BrightnessManager` simulates CRT warm-up from the off time: `TIME_UNTIL_COLD` / `TIME_TO_WARM`, then a ramp.
    - `Sensors.reset()`, which saves the position and resets the sat computer.
    - `GPS.powerChanged`, which advances the internal clock by the off time it measures itself in sim time
      (`E:ABSOLUTE TIME` at construction or the last power-off, `lastPowerOffTime`), not by `timeSincePowerChange`: that
      value is shaped for the CRT warm-up and is about 0 on a forced start (#328). The clock follows the sim's world
      time, as the satellites do, so a sim pause before the power-on does not put it off. At power-on it then starts
      the start model (`search.start`, Core 3); at power-off it ends it. A power-on with `memoryLost` skips FAST's
      `initializeFromTruth` (#461): the wiped receiver does the almanac search.
    - `VolatileMemory.reset()`, which runs on power-on only (see Core 7).
    - `TemporaryWaypointDeleter`.
- Welcome and self-test flow (lives in pages, summarised here for wiring): the display loop runs from the start of the
  boot (Core 2), so `WelcomePage.tick` runs while `asyncInit` is still under way. Each tick it first runs the self-test
  check (#416, below). It then waits `TEST_TIME=17000` ms, a free cursor and `memory.isReady` (or a failure), and goes
  to:
    - `FiveSegmentPage(SelfTestLeftPage, SelfTestRightPage)` normally. `SelfTestLeftPage` sets
      `navPage.isSelfTestActive = true` and `SelfTestRightPage` clears it at the approval, where it also sets
      `navPage.isSelfTestApproved`.
    - `TakehomePage` if `takeHomeMode` is set.
    - `pageManager.startMainPage(props)` directly if `forceReadyToUse` is set. This also calls
      `gpsSatComputer.acquireAndUseSatellites()` and sets `navPage.isSelfTestApproved` (a skipped self-test counts as
      approved).
- **The self-test check** (#416) lets the Turn-On page fail instead of waiting silently on a facility call the sim never
  answers. It runs once per power-on and ends at the first failure, which is one of these:
    - `VolatileMemory.selfTestFailure`: a scan list whose index cannot be built (Core 7). It is read once the props are
      there.
    - A call that `PendingCalls` (the core's `services/PendingCalls.ts`) has listed for longer than `HANG_TIME_MS`
      (60 s), found by `findHung`. `trackFacilityClient` wraps the facility client and lists each call it makes from
      the moment it is made until it settles, with the one-time initialization first; `KLN90BCore` lists the
      `msa.json` load the same way. The wrapper only observes, and a tracked promise settles exactly as the original does. The
      initialization is named first, whenever it started, because every later call depends on it. Otherwise the oldest
      call started since the page was shown counts, so a call an earlier power-on left pending does not fail this one.
      Before the props are there the boot itself waits on every call, so then every pending call counts. The check
      stops looking at the calls once `memory.isReady`.
- **A failed self-test** publishes its error on the `error` topic, so the error page names the call that hung. The
  check ignores the cursor rule, so the error page shows even while the pilot edits a welcome line.
    - With the props there, the page leaves as it does after a passed test, but `leaveFailed` first hands the failure to
      `memory.selfTestFailure` and adds the `DATA BASE CHECKSUM ERR` message (B-2), which the pilot reads on the MSG page
      after APPROVE?. `SelfTestLeftPage` then flashes `TEST FAIL` (3-4) in place of `ANNUN ON`. The test is not counted
      as approved, so the pilot approves it with APPROVE? as after a passed test.
    - With the engine running (`forceReadyToUse`) the page also goes to the Self Test page, not the main page, and the
      GPS acquires at once as it does after a skipped test; the pilot approves the test there.
    - When the hang is in `asyncInit`, the props are never published and nothing leaves the Turn-On page: the error page
      covers it and the unit stays there.
    - There is no retry apart from the next power cycle: it numbers a new power-on (`VolatileMemory.reset`), clears
      `selfTestFailure` and starts the checks again.
- `navPage.isSelfTestApproved` is false from every power-on (`VolatileMemory.reset`) until then. Unlike
  `isSelfTestActive` it also covers the Turn-On page; ADJ NAV IND CRS is not evaluated before it (#330).
- While `isSelfTestActive` is set:
    - `NavCalculator` outputs fixed test values (XTK -2.5, DIS 34.5, DTK 315 mag, FROM, waypoint alert on).
      The course outputs carry the 315 in OBS mode too, and `ModeController` writes no OBS course at once then (3-4,
      #604); the selected course is kept and goes out again after the approval.
    - `RollSteeringController` sweeps 0 to -5 degrees of bank, but only with a heading input (without one the roll
      command stays 0, 2-69, #143).
    - `SensorsOut.setMode` writes `GPS APPROACH MODE = 3`, which lights the ARM and ACTV lamps, and the WPT and MSG
      light LVars light theirs. `SensorsOut.setAnnunTest` still writes `L:KLN90B_AnnunTest = true` (deprecated, #451).

**Hot-swap disable**: `asyncInit` reads `L:KLN90B_Disabled` once into `Hardware.isDisabled`, before `Sensors` exists, so
that a unit that is disabled at the load neither claims the GPS nor writes a GPS SimVar during the boot, and its ticks do
not start (#609). From the end of the boot the 100 ms poll of `SimVarSync` is its only reader. `setDisabled` keeps
the state in `Hardware.isDisabled` (a unit taken out of the aircraft, not one switched off; its doc comment lists what a
disabled unit does), calls `tickController.setEnabled(false)` and `pageManager.resetKeyboard()`, and if
`writeGPSSimVars` is set it releases `GPS OVERRIDDEN` on the disable and claims it again on the resume. While
disabled nothing claims it, since `SensorsOut.reset()` skips its claim on a power change then (#350). The gates read
`Hardware.isDisabled`, never the LVar, so they lag it by at most one poll.

**Input routing**: the sim delivers H events as `BaseInstrument.onInteractionEvent(args)`.

- `KLN90B.onInteractionEvent` calls `super` and passes the event to `KLN90BCore.onInteractionEvent`. While
  `Hardware.isDisabled` is set it drops every event, the power and brightness events included (#138), so the power of a
  disabled unit follows only the electricity SimVar. Otherwise it handles the SCAN pull state (`Hardware.isScanPulled`,
  mirrored to `L:KLN90B_RightScan`).
  While SCAN is pulled, it remaps right-inner turns to the internal `EVT_R_SCAN_LEFT/RIGHT`.
- It then calls `hEventPublisher.dispatchHEvent([evt])`, which puts the event on the bus `hEvent` topic. `PowerSupply`
  listens there for the power events and `BrightnessManager` for the brightness events.
- It also calls `pageManager.onInteractionEvent(evt)`, which handles everything else in pages and controls.
  `EVT_MSG/DCT/ALT/APPR_ARM` are handled in `pages/MainPage.tsx`.
- PC keyboard input is synthesised as `EVT_KEY + side + ":" + key`, for example `KLN90B_Internal_Key:LEFT:A`, and routed
  by `services/KeyboardService.routeKeyboardEvent`.

## Core 2. Tick loops (`klncore/src/TickController.ts`)

`TickController` is in the core, imported as `@klncore/TickController`, and so are its tests
(`klncore/test/unit/TickController.test.ts`). `TickController(bus, displayTickables, calcTickables, fastTickables, signalTickables)`
runs its loops with `window.setInterval`, and the calculations with a `window.setTimeout` that sets itself again. **They only run while the unit is powered AND enabled.** `KLN90BCore` builds it with the display loop alone, before the unit is
powered, and appends the calculation, fast and signal tickables with `addCalculations` once their services exist, so the
Turn-On page ticks during the boot (#416).

| constant                                 | rate                                                                         | tickables                                                                                                                                                                                                        |
|------------------------------------------|------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `TICK_TIME_DISPLAY = 250` ms (4 Hz)      | `DisplayTickable.tick(blink)`; `blink` is true one tick in four (1 Hz blink) | `[pageManager]`, which ticks the current page and controls                                                                                                                                                       |
| `TICK_TIME_CALC = 1000` ms (1 Hz)        | `CalcTickable.tick()`                                                        | `sensors, raimSeries, FailureTrigger, FailureDetector, magvar, ndb/apt/vor NearestList, modeController, NavCalculator, airspaceAlert, areaCompletion, HtAboveAirportAlert, AltAlert, Timers, vnav, VnavAlert, the data base, RAIM and geometry messages, the approach messages, messageHandler, RollSteeringController` (in this order; the order matters) |
| `TICK_TIME_FAST = 100` ms (10 Hz)        | `CalcTickable.tick()`; allocates nothing and reads no SimVar                 | `FastNavigation`, which carries the XTK forward between two calculations and moves the ramps of the CDI scale (#643), then `RollCommandTick`, which moves the roll command toward the wanted bank and sends it (#702)                                                                                             |
| `TICK_TIME_SIGNALS = 1000/16` ms (16 Hz) | `CalcTickable.tick()`                                                        | `SignalOutputFillterTick(sensors)`, which writes the smoothed `GPS WP CROSS TRK`                                                                                                                                 |

- `CalcTickable.onTicksStopped?()` is called when the loops stop (power off, hot-swap disable), for a tickable that
  measures the time between its ticks. `FailureTrigger` and `FailureDetector` use it to drop their reference time, so
  the time the unit was off never counts (#458). `addCalculations` calls it at once while the controller is disabled:
  the calculations of a unit that is disabled at the load missed the stop (#609).
- **The fast loop makes up for its late timer.** Coherent GT fires a timer late, with the sim's frames, and counts the next period from there: at
  60, 30 and 20 fps the timer of 100 ms came every 114, 133 and 147 ms (the median) and the one of 1000 ms every 1.01, 1.02 and 1.03 s (read in
  the sim, 2026-12-30). The fast tickables take a run for 0.1 s, so the loop runs its list as often as is due by `Date.now()` and
  keeps the remainder: ten runs a second on average, at most five at once. What is due beyond that after a stall is dropped, and a start of the
  loops or a clock that was set back starts the count anew (#643).
- **The calculations keep to a beat of the clock** (`onCalcTimer`, #704). Each one sets the timer for the next full second since the start of the
  loops, so a late calculation does not put off the ones after it: 3600 an hour. After a late one the next comes sooner, at least half a second later, so
  what needs the time between two calculations measures it. The seconds that a stall swallows whole are dropped, without a burst after it.
- Rationale is given in the class doc: the real unit has a CRT redrawn line by line (maintenance manual p.43) and does
  its calculations at 1 Hz (from a video; for the KLN 89 read in the trainer's program, 2026-12-28). The 10 Hz loop is the fast task of the KLN 89's
  software (read and flown in the trainer, 2026-12-29); for the KLN 90B there are only hints of one, and it has the task so that both units stay
  alike (the maintainer, 2026-12-29, #643; the design `docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md`). The 16 Hz loop emulates the analog D-bar driver through the core's
  `services/SignalOutputFilter`: the PWM deviation, clamped to two full scales, through the RC low-pass of the main
  module (51.1 kΩ × 4.7 µF, τ = 0.24 s; the class doc has the reading of the schematic). It filters the deviation in
  full scales and gives it back on the current scale, so it never overshoots and a scale change moves the needle
  smoothly (#158).
- **Hard rule from the class doc: DOM manipulation happens only inside a display tick, never directly in a state change
  or input handler.** Handlers mutate state and the next `tick(blink)` renders it.
- Each tickable is wrapped in try/catch, which logs the error and publishes `error`. **Async ticks** (`NearestList.tick`
  is `async`) are not awaited, but `tickCalc` attaches the same handler to the returned promise (#95), so their
  rejections reach the error page too. `NearestList` clears `isCalculating` in a `finally`, so a failed search does not
  stop the later ones, and it does not search before its session exists (`init()` has resolved, #424): the first search
  runs at the first tick after it.
- Expensive work throttles itself inside the 1 Hz tick: `NearestList` and `AirspaceAlert` search every 10 s (
  `NEAREST_TICK_TIME`, `ALERT_TICK_TIME`; the alert every 2 s while its circle grows, #583), and `AreaCompletion` searches
  the rest of the alert's cylinder areas in one step a second until they are whole (#573, #699); `GPS` and `Timers` save
  every 60 s.
- Separate intervals: `SimVarSync` runs every 100 ms and always runs, even when powered off. `BrightnessManager` uses
  `Wait.awaitDelay` loops.
- Many quantities are integrated as `x += TICK_TIME_CALC/1000`: the flight timer and GPS time in take-home mode. The carried
  XTK and the ramps of the CDI scale do the same with `TICK_TIME_FAST`. Both loops keep that rate by the clock
  (#643, #704), so these quantities count real time. Sim-rate effects are not modelled (#478).

## Core 3. Sensors and GPS simulation

`Sensors` (`src/Sensors.ts`) has `in: SensorsIn` (tick 1 Hz) and `out: SensorsOut` (writers). On `powerEvent` it
calls `in.reset()` and `out.reset()`, and on a power-off also `out.setPoweredOff()`.

`SensorsIn` holds an `IndicatorInputs`, an `Airdata` and a `FuelComputer`, all of the core (`klncore/src/inputs/`),
which read through the core's `AircraftInputPorts` (`klncore/src/inputs/InputPort.ts`), implemented by the KLN 90B's
`Interconnect`, and the core's `InputSettings` type, which `KLN90PlaneSettings` satisfies. `SensorsIn.tick()` reads:

- `GPS DRIVES NAV1`. When it is true, it reads `Nav OBS:{1|2}` according to `Input.ObsSource`. When it is false,
  `obsMag = null` ("the manual implies" OBS can only be read when the GPS is the nav source).
- `input.headingSimVar` while `input.headingInput` is set (`Input.HeadingInput` or `L:KLN90B_HeadingInput`), null
  otherwise (#368). It is `PLANE HEADING DEGREES GYRO` for `Input.HeadingInput` true, or the SimVar an aircraft with
  its own gyro names in the key instead (#405); the LVar switches the input but keeps the SimVar.
- Then `gps.tick()`, `fuelComputer.tick()` and `airdata.tick()`.

`FuelComputer` (`klncore/src/inputs/FuelComputer.ts`, moved to the core for the KLN 89 in its session 16; the KLN 90B's
plane settings meet the core's `FuelComputerSettings`, with the enums `FuelUnit` and `FuelType` of
`klncore/src/inputs/FuelComputerSettings.ts`, and `Sensors` passes the largest entered fuel on board, `maxFob: 99999`,
5-40, #531) reads, only if `Input.FuelComputer.IsInterfaced`, `FUEL TOTAL QUANTITY WEIGHT EX1`, `ENG FUEL FLOW PPH:n`
and `GENERAL ENG FUEL USED SINCE START:n`, and converts them to the configured unit and fuel density. The KLN only knows
1 or 2 engines; with more than 2 engines everything is summed into engine 1. With `FOBTransmitted` false the pilot
enters the fuel on board on OTH 5 (`enterFob`), and nothing outside the unit knows it, so each tick subtracts the rise of
the total fuel used over the last sample; a fall (an engine start, a reset on the fuel computer) only moves the sample.
The fuel on board and the sample are the user settings `fuelOnBoard` and `fuelUsedSample`, written on an entry, on a
fall, when the value crosses a whole unit (at most once a minute) and at power-off, and read back at power-on (#530).
OTH 8 shows the received fuel used unchanged.

**Failed inputs and missing values (#458).** The readers ask the port once per tick (`isReceiving`) and take the values
of a failed port as missing, not as zero: `FuelComputer.fob`, `fuelFlow1/2` and the fuel used, and `Airdata.pressureAltitude`,
`tas`, `mach`, `sat` and `tat` are nullable, and the pages, the fuel and speed displays and the temperature display show
dashes for null (`getTotalFuelFlow()` and `getTotalFuelUsed()` are null while a part is). A failed encoder or a failed air
data input leaves the altitude missing, so the altitude consumers and `ALTITUDE FAIL` follow. A failed RS-232 input keeps
the barometer at its last value, as if no baro were transmitted, and a failed OBS resolver leaves `obsMag` null, as with
`Input.ObsSource` 0. `SensorsIn.isHeadingAvailable()` is true while a heading input is installed **and** its port
receives; every consumer that keys on the presence of a heading (the HDG up map, CAL 3, the roll steering, OTH 9) asks it,
not `Input.HeadingInput`. The constructor reads the heading once, so a page or selector built before the first
calculation tick (a force-ready start) sees it too, and `headingGyro` is null exactly while no heading is available.
The heading can come and go while a page is shown: OTH 9 keeps the layout it was built with and dashes the wind rows
without a heading, and CAL 3 hides or shows its HDG line and makes the field read-only or editable in the redraw. A single
engine keeps `fuelFlow2` at 0 over a failure, so `getTotalFuelFlow()` returns with the repair. A fuel quantity the pilot
entered stays a number.

`Airdata` (`klncore/src/inputs/Airdata.ts`):

- Without an air-data computer but with `AltimeterInterfaced`, it reads `PRESSURE ALTITUDE` rounded to 100 ft ("Gray
  Code").
- With `Airdata.IsInterfaced` it reads full `PRESSURE ALTITUDE`, `KOHLSMAN SETTING HG:{baroSource}`, `AIRSPEED TRUE`,
  `AIRSPEED MACH`, `AMBIENT TEMPERATURE` and `TOTAL AIR TEMPERATURE`.
- `getIndicatedAlt()` = `pressureAlt2IndicatedAlt(pressureAltitude, barometer)`. The baro value persists in the user
  setting `barosetting`.

**The receiver is core code**, shared with the KLN 89B: `GPS` and everything of it below are in `klncore/src/gps/`
(imported as `@klncore/gps/…`), its failure partners in `klncore/src/gps/failures/`, and its tests in `klncore/test/unit/gps/`
unless a test needs a booted KLN 90B. `Sensors` builds it and passes in what is the unit's: the user settings through
the core's settings type, its options (`ephemerisUrl`, `sbasUrl`, `takeHomeMode`), a listener for the two events
whose messages are the KLN 90B's (`onSystemTimeUpdated`, `onPositionDiffers`), the measurement, the antenna attitude and
the signal random of the platform, and `Failures` as the `ReceiverFailureSource`
(`klncore/src/gps/failures/ReceiverFailureSource.ts`). The failure system stays here (under Core 4); the KLN 89B passes
`NO_RECEIVER_FAILURES`. The rows and the state STA 1 shows are `receiverRows` and `receiverState`
(`klncore/src/gps/ReceiverStatus.ts`); the page maps them to its texts. The KLN 89B added the pilot's deselection of a
satellite and a GPS altitude, both off for the KLN 90B (no new draw, no new SimVar read in its tick). The receiver is
exempt from the core's rules on input ports and engine state (`klncore/CLAUDE.md`): it reads the sim directly and keeps
and resets its own state on the power event.

`GPS` (`klncore/src/gps/Gps.ts`) **simulates acquisition, then navigates on a measured position once valid**: the true sim
position plus the errors of a simulated receiver (the measurement, below), or the exact sim position where the platform
asks for that. Whether there is a position comes from the unit's own solution (`GPS.solution`, below), not from the
SDK's. STA 5 predicts the satellite geometry at the destination and ETA with `gps.raimPrediction`, a long-lived SDK
prediction context of the main computer.

- It wraps the SDK `GPSSatComputer` in `KLNGPSSatComputer` (`// @ts-ignore extends`). That class keeps every reach
  into **private SDK internals through `as any`**, so it may break on SDK upgrades:
    - `activeSimulationContext.channels` (STA 1 only; the receiver model reads the satellites' public in-use state
      instead). Since SDK 2.3.3 the receiver's time, position and last known position
      live in `activeSimulationContext` too; the unit no longer reads them (#211, replaced by the start model).
    - `lastAlamanacTime` (`getLastAlmanacTime()`, for the start model and the saved `lastAlmanacDownload`).
    - `satelliteTimingOptions` (`setAcquisitionTime()` and `setAcquisitionTimeWithEphemeris()`: the object is shared
      by all satellites, so the start model sets the acquisition times per power-on). Both throw if the SDK moves it.
    - The satellites' `data.lastEphemerisTime` (`restoreEphemeris()`, the persisted ephemeris; read back through the
      public `lastEphemerisTime` getter).
    - The SDK's `simTime` and `distanceFromLastKnownPos` are no longer read.
- **The receiver has an event bus of its own** (#463). The SDK publishes the receiver's state, SBAS state, inhibit,
  covariance and DOP events (`gps_system_state_changed_<index>` and so on) synced to every instrument, and other
  GPS units use the same topics: the Working Title GNS drives its display from `gps_system_state_changed_1`. The unit
  reads none of them, so `GPS` builds the receiver on a bus whose sync handler sends nothing and which asks for no
  resync. Nothing in the unit may subscribe to the receiver's topics on the unit's bus.
- **The start model** (`klncore/src/gps/GpsSearch.ts`, #62): what the unit believes decides how it searches. `GPS.powerChanged`
  calls `search.start(coords)` at power-on; on the next tick, once its prediction context is ready, it picks a mode
  from the stored position, the almanac age and the unit's own clock (`internalTime`). `GPS.tick` calls `search.tick()`
  before every `onUpdate()`, so inhibits and timings apply before the channel assignment.
    - **The clock is compared modulo the era**: the receiver keeps GPS time as the week modulo 1024 and the time of
      week, so `receiverTimeDifference` wraps every comparison of the unit's clock (almanac age, 10-minute tolerance)
      into ±512 weeks. The SDK's orbit propagation reduces the time to the week itself, so the prediction needs no
      mapping. A date that is off by whole eras, as after the rollover of #63, therefore still starts hot or warm.
    - **Acquisition (ACQ)**: the almanac is less than six months old by the unit's clock. A prediction context, set to
      the stored position and the unit's clock, gives the satellites the unit believes are up (5° mask, 5-30); every
      other satellite is inhibited. With the clock more than 10 minutes off (install manual 2-66) nothing may be
      acquired. A random acquisition time drawn per power-on (`WARM_ACQUISITION_MIN` to `_MAX`, 2 to 75 s) spreads the
      warm starts.
    - **Sky search**: ACQ has no fix after `GIVE_UP_TIME` (5 min, install manual 2-66). Inhibits are lifted, the last
      known position is erased and the almanac check reports invalid, so the SDK runs its blind search in PRN order
      (`BLIND_ACQUISITION`, 90 ± 30 s per satellite). A fix lost for `GIVE_UP_TIME` starts a sky search too, one that
      keeps the receiver's belief (#465, see "Recovery after a lost fix" below).
    - **The blind searches sweep in passes** (#470). The SDK gives up on a satellite it searched in vain for its
      acquisition timeout (4 min) and moves the channel on to the next PRN; it leaves the satellite out for an hour. In
      the almanac search and the power-on sky search (`GpsSearch.searchesBlind`), once no PRN the search may search is
      left outside the channels, `nextPassWhenAllGivenUp` forgets the marks and the sweep starts over. With a belief (ACQ,
      Idle, the sky search that keeps the belief) a satellite in view whose signal is lost never times out (see the
      reachability below).
    - **Almanac search**: the almanac is six months old or more by the unit's clock, which also covers a clock that is
      years off (ORS 01 6-30). Blind search until one satellite is acquired (`ALMANAC_SEARCH_ACQUISITION`, 390 ± 60 s,
      calibrated so that the whole search lands near ORS 01's 20 minutes and the observed 21:36); all others are then
      inhibited while the SDK collects the almanac from it (12.5 min). Then ACQ with the right time. If the kept
      satellite is lost first, the inhibits are lifted and the blind search resumes.
    - **Idle**: the first fix (`gpsAcquired`), a forced acquisition (`acquireAndUseSatellites`: the engine-running
      start) and power-off end the model: the search's inhibits are lifted (the receiver failures' inhibits stay, see the
      failures below) and the acquisition time returns to `IDLE_ACQUISITION` (40 s).
    - **FAST is a hot start, not a second receiver** (#468). With `fastGpsAcquisition`, `GPS.initializeFromTruth()` runs
      at every power-on before `search.start`: it writes the sim position (the coordinates and the SDK's last known
      position), the exact clock, a current almanac and a current ephemeris (also for satellites that load later). The
      REAL start model then finds a hot start: ACQ with the right time, the acquisition time with ephemeris, no
      almanac search. FAST and REAL share all SDK timings, and `GpsSearch` has no FAST path. Because the stored
      position and clock equal the true ones, neither `POSITION DIFFERS FROM LAST POSITION BY >2NM` nor
      `SYSTEM TIME UPDATED TO GPS TIME` appears in FAST. Take-home mode skips the initialization. `GPS.startFast()`
      does the same when SET 10 is switched to FAST without a fix, then restarts the search; with a fix nothing
      happens, and a switch to REAL only saves the setting.
    - `KLNGPSSatComputer.isAlmanacValid` reports the decision: ACQ true, almanac search and the blind sky search false,
      Idle and the sky search that keeps the belief (`GpsSearch.keepsBelief`, #465) the SDK's own check.
    - **Corrections during a search** (3-5, 3-17..3-19, #357). The Pilot's Guide gives the entry of the date and time
      or of the position as the remedy for a slow start. `GPS.reinitializeSearch()` copies the clock into
      `gpsSatComputer.internalTime` and calls `search.start(coords)` again, so the decision is made anew from the
      corrected values on the next tick. It is called by `SelfTestRightPage` (`saveDate`, `saveTime`), `Set2Page`
      (`saveDate`, `saveTime`) and `Set1Page.confirmPosition`, after the page has written the value. It does nothing
      with a fix (the satellites supply both) and in take-home. In FAST too, the search restarts from the values the
      pilot entered, which replace the truth the power-on wrote. The model restarts at once: whether the
      real unit restarts at once or at its next search cycle is not documented.
    - **STA 1** (`Sta1Page`, #213) shows what the unit knows, not the true sky. During ACQ without a fix it lists
      `search.predictedSatellites()` with the predicted elevation, constant through the acquisition. Otherwise it lists
      the unit's channels (`GPS.channelRows()`, which shows a channel a spoofer's fake satellite claims with that
      satellite, #465); the elevation is the true one with a fix or once the satellite's orbit data is current
      (`GPS.simTimeUnix`), else `--`. A satellite below the horizon has no elevation and shows `--`.
    - Public SDK API used: `createPredictionContext`, `setSatelliteInhibit`, `syncLastKnownPosition` (the stored
      position within 100 NM of the present one, so the SDK's 2 NM hot-start rule works on it, also when it is a
      spoofer's false position; else the present position), `eraseLastKnownPosition`, `eraseCachedEphemeris` (the harness's `coldGps`: the boot's power-on wrote the
      truth, but the reset is no power-on, so nothing is written again after the ephemeris is erased and the search takes
      REAL timings in FAST too).
    - Beyond 100 NM the SDK's last known position is the present one, so its 2 NM rule would make every satellite with
      a current ephemeris hot. For that power-on the model sets the acquisition time with ephemeris to the warm draw
      (`setAcquisitionTimeWithEphemeris`), and `end()` puts back `HOT_ACQUISITION`: a start far from the stored
      position is warm, as one 50 NM away is.
- The computer has 8 channels and is driven manually: the computer reads the sim time and position SimVars itself, and
  `GPS.tick` calls `onUpdate()`. Sync role is `'none'`. SBAS is disabled by the emptied `gps_sbas.json`. Timing (#62):
  ephemeris download 30 s (one data frame) and expiry 2 h, acquisition with a current ephemeris 9 ± 3 s (a hot start
  has its fix before the 17 s self-test ends), almanac download 12.5 min, almanac expiry six months (3-17), timeout
  4 min. FAST uses the same timings; it is fast because the power-on start is hot (#468).
- **Satellite signal** (`klncore/src/gps/GpsSignal.ts`, `AntennaAttitude.ts`, #467; design in
  `docs/superpowers/specs/2026-11-06-satellite-signal-design.md`). `GPS.signals` (`SatelliteSignals`) holds one SNR per
  satellite and is ticked in `GPS.tick` after `GpsFailures.tick` and before the search and the SDK's update. The SNR is
  the sum of the antenna's gain toward the satellite (the SNR curve evaluated at the elevation above the antenna's plane,
  which tilts with the aircraft), an offset by the satellite's block, a slow fade, the receiver's estimate jitter, minus
  the rise of the noise floor from the jammer and the spoofer (#465, below) and `antennaGain`'s loss (#471), which also
  lowers the jammer's and the spoofer's levels before their noise rise is computed (#484). The antenna's attitude comes from the platform (`createAntennaAttitude`): `SimVarAntennaAttitude`
  in the sim (heading, pitch, bank and `SIM ON GROUND`, with the MSFS signs flipped there), a level antenna in the tests
  unless a boot opts in (`antennaAttitude`).
    - **One lock rule for every cause**: a tracked satellite is lost below SNR 30, a lost one comes back at 35 or more
      (Installation Manual C-7). Nothing in the receiver, the solution or STA 1 is keyed on jamming; it only lowers the
      SNR.
    - **Reachability, not inhibits.** A lost satellite acts on the SDK through `KLNGPSSatComputer.wrapReachability`: each
      satellite's `updateState` is wrapped once so that a lost satellite is seen with a signal strength of 0 during that
      call only. The SDK then does what a missing signal does: a tracked satellite falls back to `None` and stays in
      its channel, searched; a searched one is not acquired and becomes `Unreachable` after the acquisition timeout. The
      channel assignment keeps the geometric value, so channels still follow the almanac's prediction. The wrapper reads
      a private SDK field; a test holds it. A forced acquisition (the engine-running start) refreshes the
      signals at its first reachability query, because the SDK computes the satellite positions inside that update. A
      lost satellite always takes the SDK's unforced update, also in a forced one (#469): the forced branch would make
      it `Unreachable` and free its channel, while the unforced one, with the forced update's delta time of 0, leaves it
      `None` in its channel, searched. While the search has a belief (`!GpsSearch.searchesBlind`) a lost satellite that
      is up by the SDK's geometry is searched without end (#470): the wrapper clears its private `timeSpentAcquiring`
      before each update, so the SDK's acquisition timeout never makes it `Unreachable`, the SDK's state for a
      satellite below the horizon.
    - **The 5° elevation mask** (5-30, #477) acts on the SDK's line of sight. The SDK alone lets a satellite in from
      about 4.5° at sea level and 1.4° at FL350 (`signalStrength > 0.05`). `KLNGPSSatComputer.wrapElevationMask` wraps
      each satellite's `calculateSignalStrength` so that one at `MASK_ZENITH_RAD` or more has a strength of 0, which the
      SDK reads as out of line of sight in its channel assignment, its state update and the forced acquisition: no
      channel below the mask, and a satellite in use drops out at once. A satellite that sets through the mask stays
      `None` in its channel until the SDK's acquisition timeout (the #470 clock clear reads the masked strength), then
      becomes `Unreachable`, which opens the channel. The RAIM prediction's context (`GPS.raimPrediction`) has the same
      wrapper on its satellites, so its channels go only to satellites above the mask, and `predictRaim` filters by the
      mask as well.
    - **The block** of each PRN comes from `block` in `gps_ephemeris.json`, read from the SDK satellite's private
      ephemeris entry; the offset per block is in `GpsSignal.ts`. A satellite without a known block gets 0.
    - **The ephemeris is generated.** `gps_ephemeris.json` is no committed file: the build generates it from the RINEX
      navigation file and the IGS satellite metadata in `klncore/ephemeris/` (`klncore/tools/ephemeris.mts`, see
      `klncore/ephemeris/README.md`), adds each PRN's block. Both units' builds do so; the KLN 90B's package path of the
      file is `EPHEMERIS_ASSETS_DIR` in `tools/packageFiles.mts`. The package's `layout.json` is written afterwards from the files of the package
      (`klncore/tools/packageLayout.mts`). The build also checks the
      RINEX file for unusual data (`checkEphemerisSources`, #550: health, missing PRNs, orbit shape, accuracy), because
      the SDK ignores the health flag and whatever the file holds stays until the next update; it prints what it finds,
      and `klncore/test/unit/ShippedEphemeris.test.ts` fails on it.
    - **The tests fly a frozen ephemeris** (#550). `FakeXhr` (`klncore/testing/sim/FakeXhr.ts`) serves JSON generated the same way from the 2022 sources
      in `klncore/testing/fixtures/ephemeris-2022/` (`TEST_EPHEMERIS_DIR`), which many behavior tests were built around,
      so an update of `klncore/ephemeris/` touches none of them. A boot with `ephemeris: 'shipped'` loads the shipped data; only the tests of
      that data use it (a fix with a sane HDOP, the known blocks, the check).
    - **Timings are the same in FAST and REAL** (#468; the earlier FAST timings of #46 are gone): a lost satellite stays in
      its channel, searched, and STA 1 reads `*xx  00`.
    - **STA 1** reads `signals.snr(prn)`; its state is the SDK's own channel state, and without a fix it shows `ACQ`
      while a lost satellite above the mask holds a channel.
- **Receiver failures** (`klncore/src/gps/failures/GpsFailures.ts`, #460; specification in `docs/failures.md`). `GPS` builds
  `GpsFailures` from the `ReceiverFailureSource` it is given, which `Failures` implements (passed through `Sensors`),
  and ticks it first in `GPS.tick`, outside take-home mode. It
  owns the receiver failures and the faulty satellite's drawn PRN, bias and ramp, and holds no state `VolatileMemory`
  would reset: the persistent part is the failure's stored values (the ramp progress is saved at most every 10 s), the
  rest restarts at every power-on. Jamming and spoofing are not here: they come from the transmitters (below).
    - **The receiver error word** (`klncore/src/gps/failures/ReceiverErrors.ts`, #471), owned by `GpsFailures`: the
      `RCVR HARDWARE ERROR` bits. `GPS.powerChanged` latches the power-on bits first at a power-on, before the search
      and FAST decide their start (the battery's `userMemoryLost` has run by then); the live bits and `antennaGain`'s
      loss are cached at every `failureChanged`, so the ticks read no setting text. `GPS` reads `hostBlocked` (0400),
      `acquisitionFactor` (0800, passed to `GpsSearch` until the first fix) and `antennaLossDb` (added in
      `currentNoiseRiseDb`, and dividing the transmitters' levels both there and in the fake receiver's inputs, #484).
      `ReceiverHardwareMessage` shows `reportedCode`, and
      `SelfTestLeftPage` reads `testFailCode`.
    - **Inhibit ownership.** `GpsSearch` keeps its own choice (the allowed PRNs) and is given one callback,
      `GpsFailures.receiverFailed`, asked once per application because it reads the settings. The SDK inhibit is set
      when the search does not allow the satellite or the receiver has failed; `GPS.tick` applies it once per tick.
      `end()` clears only the search's choice. Signal loss, jamming included, sets no inhibit (see the satellite signal
      above). Only the public `setSatelliteInhibit` is used.
    - **A lost satellite leaves the unit's solution at once.** The SDK releases a satellite from its channel only at its
      next position update (every 5 s), so `GPS.updateSolution` skips satellites with `receiverFailed ||
      signals.isLost(prn)` itself, and those in a channel a fake satellite claims (#465), which covers the moment
      between the signals' tick and the SDK's update.
    - **`FailingMeasurement`** decorates the measurement strategy `GPS` was given (exact in tests, simulated in the sim).
      It always updates the inner strategy and moves its outputs by the solution's shift from `RangeErrors` (#465,
      below): the faulty satellite's bias and a spoofer's mixed solution. Without range errors the inner outputs pass
      through unchanged.
    - **Readers.** `receiverFailed` (a dead bit of the receiver error word, or `gpsReceiver`) makes `Sta1Page` show `FAILR` with no rows, silences the
      #453 signal and RAIM messages and gives the fake receiver no spoofer level; `GPS.rangeErrorDetected(halNm)`
      (below) feeds `RaimPositionErrorMessage`, `NavCalculator`'s integrity output and `ModeController`'s approach gate.
- **Transmitters, the fake receiver and the mixed solution** (#465, design in
  `docs/superpowers/specs/2026-11-07-gps-jamming-spoofing-transmitters-design.md`; specification in
  `docs/failures.md`). Jamming and spoofing come from simulated ground transmitters; nothing in the receiver, the
  solution or STA 1 is keyed on them.
    - **The physics** (`klncore/src/gps/GpsTransmitter.ts`) is a pure math module beside `GpsSignal.ts`: the radio horizon, the
      diffraction loss beyond it, the antenna's gain toward a transmitter (`transmitterGainDb`: the antenna curve of #467
      above the antenna's plane but at least `PLANE_GAIN_DB`, below it `PLANE_GAIN_DB` less `BELOW_PLANE_DB_PER_DEG` per
      degree of depression down to the curve's floor; `levelFlightGainDb` in level flight), a transmitter's level, the
      noise rise `noiseRiseDb`, a fake satellite's SNR `fakeSnr` (with the C/A spectral separation
      `SPECTRAL_SEPARATION_DBHZ`), the powers drawn for a jammer and a spoofer (calibrated in level flight at
      `CALIBRATION_AGL_FT` with the gain at the transmitter's depression), the edges `jammerEdgeNm` and `spooferEdgeNm`
      (bisection, with the gain at each distance's depression), and the range to a satellite from its elevation.
    - **`Transmitters`** (`klncore/src/gps/failures/Transmitters.ts`) holds at most one jammer and one spoofer, one per active
      failure. `GPS` fills its inputs once per calculation tick (the true position, the sim time, the antenna's attitude,
      and `PLANE ALT ABOVE GROUND` and the ground elevation under the aircraft only while a transmitter failure is in
      effect, `anyActive`, so that with failures off the tick reads the SimVars it read before #465) and ticks it after
      the antenna. It places, replaces and persists the sites (`Failures.values`/`setValues`) and gives their levels at
      the aircraft as power ratios (`jammerRatio`, `spooferRatio`) and the spoofer's slant range (`spooferSlantM`). A new
      spoofer resolves its false position through an `AirportFinder`; `KLN90BCore` sets `NearestAirportFinder`
      (`src/data/navdata/`), a nearest airport search of `KLNFacilityLoader`. A search that has not answered after
      `AIRPORT_SEARCH_TIMEOUT_S` of sim time is given up for the drawn point, and its late answer ignored. Before a
      forced acquisition `refresh` loads a stored site and computes the levels without counting time or drawing anything;
      with failures off that preparation reads no SimVar.
    - **The order in `GPS.tick`**: the failures, the antenna's attitude, the transmitters, the signals with the noise
      rise of both levels, the fake receiver, the search and its inhibits, the SDK's `onUpdate()`, then
      `FakeReceiver.freeHeld`, then the solution.
    - **`FakeReceiver`** (`klncore/src/gps/failures/FakeReceiver.ts`) keeps the spoofer's fake satellites in the unit's channels.
      Two prediction contexts of the main computer give the fake sky (the false position and time) and the believed sky
      (`GPS.coords` and `GPS.timeZulu`), predicted at most every 5 s of sim time. A fake satellite takes a channel by
      claiming it; `claimsSdkPrn` is part of the reachability predicate `GPS` passes to `wrapReachability`, read from
      the SDK's channels at each query, so the SDK's satellite in a claimed channel is seen as lost and the SDK keeps its
      channel count. `freeHeld` gives a satellite that timed out to `Unreachable` while it sat in a claimed channel back
      to the SDK once the claim is gone (`forgetUnreachableSatellite`). `GPS.channelRows()` merges the claimed and the
      SDK's channels for STA 1 (`fillRows`). The state is in typed arrays by PRN and by channel: a tick allocates
      nothing.
    - **`RangeErrors`** (`klncore/src/gps/failures/RangeErrors.ts`) is the mixed solution. `GPS.updateSolution` builds the rows:
      the SDK's satellites in use, then the fake ones in use (`inUsePrns`), then the altitude input. The satellite
      rows vote for the reference state (`falseReferenceOf`), whose sky gives the lines of sight to `computeGeometry`,
      which also writes the matrices `solveErrors` needs (`createSolutionMatrices`). `RangeErrors.update` computes each
      row's range error against the reference state (a fake row's claimed range includes the spoofer's slant range, as
      does the false reference state; whole milliseconds resolved when a row enters or the reference flips, the faulty
      satellite's bias on its real row, the altitude row against the false altitude), the shift of the position, the
      velocity (each claimed range's rate from its own steps, the slant range's from its change since the last update)
      and the clock, and the sum of the squared residuals `sseM2`. It runs every tick, the geometry only when its inputs
      changed.
    - **The clock and the SDK.** With the false reference the unit's time is the false time plus the solution's clock
      (`GPS.solutionTime`); the SDK's `internalTime` and its last known position always get the true time and position
      while the unit has a fix (`syncLastKnownPosition` in `GPS.tick`, for a fix the SDK has no solution of its own
      for).
    - **RAIM detection**: `GPS.rangeErrorDetected(halNm)` is true while `raimStatus` is available for the limit and
      `raimTestFails(sseM2, measurements)` (`GpsSolution.ts`): the residual statistic against the chi-square bound of
      measurements − 4 degrees of freedom (`raimThreshold`, at the false-alarm probability `RAIM_PFA`). The thresholds
      are solved by bisection in the `GPS` constructor and cached, so no tick pays for them. One rule for the faulty
      satellite and a spoofer's fake satellites.
    - **The general time check** (B-4): every calculation tick with a fix compares the solution's time with the unit's
      clock and posts `SYSTEM TIME UPDATED` beyond 10 minutes (`GPS.timeUpdated`); before #465 only `gpsAcquired`
      did. The clock is carried over a hot-swap disable as over a power-off: `TickController` calls
      `onTicksStopped`, which keeps the first stop time while the ticks stand, and the first tick after it adds the
      stopped sim time to `timeZulu`. A forced fix before that tick, as the Turn-On page of an engine-running start gives
      it, carries the clock itself before it compares the time, and leaves the rest of the stop to the tick (#628). A
      power-off while the ticks stand adds it at the power-off (`powerChanged`), and the
      power-on adds the off time as always.
    - **Recovery after a lost fix** (`GPS.fixLost`): with the clock off by more than `CLOCK_TOLERANCE` (era-wrapped,
      `receiverTimeDifference`) or the position 100 NM or more from the truth, `search.start(coords)` restarts the start
      model from that belief; otherwise `search.lostFix` marks the time, and after `GIVE_UP_TIME` without a fix the
      idle search starts the sky search that keeps the belief (`startSkySearchKeepingBelief`): no inhibit of the
      search's choice, but the SDK keeps its last known position, its almanac and the idle and hot timings. In every tick
      of it, before the SDK's update, `tickSkySearchKeepingBelief` calls `KLNGPSSatComputer.forgetUnreachable()` and
      inhibits a satellite below the horizon (the SDK's geometric signal strength) in a channel until the SDK has taken
      it out, so that the channels go to satellites in view. The fake receiver still sees a sky search (`searchAll`, its
      blind time). `gpsAcquired` calls `end()`, which also clears the give-up time of a lost fix and every inhibit of the
      search. `forgetUnreachable` uses public SDK API only (`resetState`, `setTracked`).
- **The receiver model** (`klncore/src/gps/GpsSolution.ts`, #453, design in
  `docs/superpowers/specs/2026-11-01-gps-signal-loss-design.md` 5.1). `GPS.solution` is a `GpsGeometry` computed by
  `computeGeometry` from the line of sight (`position.get()`) of the satellites the SDK has in use (`InUse`,
  `InUseDiffApplied`, in PRN order, through the public `getSatellites()`) and from the altitude input, an extra measurement whenever
  `airdata.pressureAltitude` is not null (`SensorsIn` passes that check to the constructor). It is valid with four
  satellites, or three plus the altitude (5-29), and an error estimate within 3.8 NM (B-4). The SDK alone always needs
  four, so with three satellites it reports PDOP -1 while the unit navigates, usually with the state `Acquiring` (it
  reports `Searching` when no channel is acquiring and the receiver is beyond 100 NM of its last known position).
    - **The cache**: `GPS.tick` recomputes after `onUpdate()`, but only when the in-use PRNs, any of their position
      values (the SDK moves them every 5 s, in place) or the altitude presence changed. The previous inputs are kept in
      reused arrays. `acceptForcedSolution` and `reset()` recompute too, since no tick has seen the receiver's new
      satellites yet.
    - **Take-home mode** never recomputes from satellites: its solution is a constant healthy one (eight satellites,
      HDOP 1), and only its `altitudeAided` follows the altitude input (`updateSolution`), so STA 1 shows NAV A with an
      altimeter as in flight.
    - **The last known position**: while the unit has a fix and the SDK has none (three satellites plus the altitude,
      or fake satellites in the channels), `GPS.tick` passes the true position to `gpsSatComputer.syncLastKnownPosition`
      every tick (#465: never `coords`, which may be a spoofer's false or mixed position). Otherwise the SDK's last known
      position stays where its own solution ended. Satellites that need a new channel (ones that rose, or came back
      after a loss) are then offered by its line-of-sight filter only within 100 NM of that position; beyond it the SDK
      searches blind in PRN order. `GpsSolution.test.ts` holds this: back from three satellites 150 NM on, it gets its
      fix in about 11 s with the sync and took about 9 minutes without it (slow acquisition).
- **RAIM availability** (`raimStatus`, #453): five measurements are needed (the altitude counts as one), and the
  protection level (the largest slope of the geometry × 5 m × 5.3) must be within the alert limit of the flight phase
  (`halForMode`: 2 NM en route, 1 NM in ARM, 0.3 NM in APR). The levels and K are our own choice (design 5.2). Bad
  ranges use it: the faulty satellite of #460 and a spoofer's fake satellites are range errors applied through the
  solution's matrices (`solveErrors`, header of `GpsSolution.ts`, see the transmitters above), and a bad range counts
  as detected only while RAIM is available and the residual test fails (`GPS.rangeErrorDetected`). The messages wait `RAIM_MESSAGE_DELAY` (10 s of GPS time, our own call) before `RAIM NOT AVAILABLE` and
  the geometry messages show; the coverage message has no delay.
- **STA 2** (`Sta2Page`, #453) shows the unit's own error estimate: 2 × HDOP × 5 m in NM with two decimals (`formatEpe`),
  five dashes without a fix. The format follows a photographed real unit, not the figure of the Pilot's Guide (5-30). The
  SDK's HDOP is not used, since it is -1 with three satellites plus the altitude.
- **STA 5** (`Sta5Page.calculateRaim`, #453) predicts RAIM for the destination at its ETA and at offsets around it, against
  the approach limit of 0.3 NM and with the altitude row when the unit has an altitude input. The same `predictRaim`
  serves the ACTV gate (Core 5). The seven predictions run through the core's `RaimPredictionSeries`
  (`klncore/src/gps/RaimPredictionSeries.ts`, `raimSeries` in `PageProps`, ticked right after `sensors`), one per
  calculation tick, which the KLN 89's OTH 3 uses too (#589): the page starts the series, keeps its 10 s of `COMPUTING`
  (`RAIM_CALCULATION_TIME`), and shows the bars in the first display tick after the 10 s are up and the series is done.
- `isValid()` is true one calculation tick after the first valid solution, and stays true while the solution is valid.
  The tick in between is TRAN (`isTransition()`, 5-29, #215). A forced acquisition (the engine-running start)
  is accepted at once, without TRAN (`acceptForcedSolution`, called by `KLNGPSSatComputer.acquireAndUseSatellites`).
  `gpsAcquired()` runs on acceptance and sets `hadFixSincePowerOn`, which `powerChanged` clears at power-on and
  power-off.
- **STA 1 state line** (`Sta1Page.stateText`, #215, #453): when valid, DEGRD while RAIM is unavailable for geometry
  (`raimStatus` is `Raim.Geometry` against the alert limit of the flight phase, `halForMode`; our own call, low
  confidence, and not with too few measurements), otherwise NAV D, NAV A (when `GPS.solution.altitudeAided`, the altitude
  input being a measurement of the solution) or NAV;
  TRAN in the transition tick; ACQ during the start model's acquisition, even when nothing can be acquired; INIT during
  the almanac and sky searches and before the first channel assignment.
- **The measurement** (`klncore/src/gps/GpsMeasurement.ts`, #402, design in
  `docs/superpowers/specs/2026-11-01-fuzzy-gps-design.md`). When valid, `coords`, `groundspeed` and `trackTrue` come
  from a `GpsMeasurement`, a strategy that `GPS` calls once per calculation tick and at each acceptance (`GPS.measure`;
  `gpsAcquired` also runs outside the tick) with the sim position, the sim time and the cached solution.
  `KLN90BPlatform.createGpsMeasurement()` chooses it: `SIM_PLATFORM` builds a `SimulatedMeasurement`, the test
  harness's `FakePlatform` an `ExactMeasurement` (`bootUnit({simulatedGps: true})` opts in, see test/README.md).
  `Sensors` passes it to `GPS` through `SensorsIn`. The same `coords`, ground speed and track go into the GPS SimVars
  of `SensorsOut`, so their meaning in the public contract is unchanged: they are the unit's position, not the sim's.
    - **`ExactMeasurement`** is the behavior of 2.x before #402: the position is `PLANE LATITUDE/LONGITUDE`, the
      ground speed is `GROUND VELOCITY`, and the track is the bearing between successive 1 Hz positions (none while
      the position does not change, so a pause holds the last one). It draws no random numbers.
    - **`SimulatedMeasurement`** reads, besides the position, `VELOCITY WORLD Z` and `X` (north and east,
      ground-relative; not the `GPS GROUND` SimVars, which the unit writes itself), `PLANE ALTITUDE` (only with an
      altitude input) and the unit's own indicated altitude (`airdata.getIndicatedAlt()`, the value of the previous
      tick, since `Airdata` ticks after `GPS`). Each SimVar is read at most once per update.
    - **The error model** (`klncore/src/gps/GpsErrorModel.ts`): every satellite in use, keyed by PRN, carries a slow ranging
      error (a first-order Gauss-Markov process, `SIGMA_SLOW_M` 4.9 m, `TAU_SLOW_S` 300 s, stepped exactly for any
      `dt`), white receiver noise (`SIGMA_FAST_M`, 1 m) and white range-rate noise (`SIGMA_DOPPLER_MPS`, 0.05 m/s).
      With the fast noise the range error stays `SIGMA_UERE_M` (5 m), so STA 2's estimate stays honest. A satellite
      that enters the solution starts from the stationary distribution, and one that leaves forgets its state. The
      altitude row's error is not random: it is the indicated altitude minus the true one, so a wrong altimeter
      setting (about 1000 ft per inHg), the 100 ft encoder steps and a non-standard atmosphere all degrade the
      position through the geometry. Its rate error is white noise (`SIGMA_ALT_RATE_MPS`). The draws are Box-Muller
      on `Math.random`, which the tests seed.
    - **From errors to a position error**: `computeGeometry` writes, for every row, the north and east coefficients
      that map the whitened error of that row to a horizontal position error (`GpsGeometry.cNorth` and `cEast` are
      the matching covariance entries). It recomputes only with the cached solution (above), and the error model
      applies the coefficients every tick in one pass over at most nine rows. The altitude row enters with
      `ALTITUDE_WEIGHT`. The frame is pinned by a test: the SDK's hour angle turns from north towards the west, so
      the east is `-y`. Three satellites plus the altitude therefore give a much larger error than eight, and a wrong
      altimeter setting matters most then.
    - **The filter** (`klncore/src/gps/GpsPositionFilter.ts`): one Kalman filter per axis, north and east, with the state
      position and velocity and a white-acceleration process noise (`PROCESS_NOISE`, (3 m/s²)²). The measured
      position and the Doppler velocity go in, with variances from the diagonal of the covariance. The velocity is
      measured so precisely that its estimate follows the truth within one tick, so a maneuver has no lag, while a
      step in the measured position (a satellite joining or leaving) glides in over several seconds. The slow error
      passes through, as on a real receiver. The output is `lat`, `lon` and the velocity, whose length and direction
      become the ground speed and the track. Everything is written out as scalar math on reused fields, with no
      allocation.
    - **Life cycle**: `GPS.gpsAcquired` calls `restart()` and then `update`, so every fix, the first and every
      regained one, starts from its measurement with no history, and `POSITION DIFFERS FROM LAST POSITION BY >2NM`
      compares against the measured position. Power-on and power-off restart it too: nothing of the errors or the
      filter is persisted. A lost fix holds the last values, and the error processes stop. `update` is skipped
      without a sim-time step (the second update of the acquisition tick). The sim time runs on in the active pause
      and in the pause, and `VELOCITY WORLD` keeps its last value while the aircraft stands still, so a pause is a
      truth that moved less than a tenth of what the filter's velocity predicts (at least 1 m): every output is held,
      and only the reference time follows. It is skipped too when the time, the position or the
      velocities are not finite, and when the computed errors are not: the error model has then already stepped, but
      the filter and the time reference stay as they were. Without a time reference (the first update after a
      restart) a skipped update sets the outputs to the truth, at rest (`truthWithoutReference`). It restarts
      everything when the sim time ran backwards (a new flight), and restarts only the filter when the gap exceeds
      30 s (`MAX_UPDATE_GAP_S`) or when the move of the truth misses what the filter's velocity or the sim's predicts
      by more than 50 m plus 20 m/s² · dt² / 2, at most 1 NM (`JUMP_DISTANCE_M`: slew or teleport). A slew reads a
      velocity of 0 at its first and last tick, which is why both velocities are checked. The satellites are the same
      ones after a gap, and the Gauss-Markov
      step of their errors is exact for any `dt`, so the error processes step over the real `dt` and are not redrawn.
      It uses the real `dt`, so time acceleration needs no special case.
    - **`coords` is one `GeoPoint`** for the life of the unit, updated in place (`coords.set`). No reader keeps the
      object, so one that needs a position over time copies it. The 1 Hz tick allocates nothing for the position.
    - `trackTrue` is updated only when GS >= 2 kt (`MIN_GROUND_SPEED_FOR_TRACK`, 3-35), from the measurement's track
      while it has one. `getTrackTrueRespectingGroundspeed()` returns null below that.
    - When invalid, the last values are frozen (4-13).
    - **Tick cost** (a dated Node measurement, 2026-11-01): `SimulatedMeasurement.update` with eight satellites and
      the altitude takes about 1.6 µs on average, and about 2.4 µs together with a `computeGeometry` recompute. That
      is far inside the budget of CLAUDE.md. The in-sim measurement belongs to the first test flight.
    - **Take-home mode** keeps its own dead reckoning in `GPS.tick`: the take-home tick never calls the strategy.
      `gpsAcquired` does at acceptance, and `powerChanged` restarts it; with take-home's zero coefficients the
      measurement equals the truth.
- Last position, almanac time and ephemeris persist in the settings `lastLatitude`, `lastLongitude`,
  `lastAlmanacDownload` and `lastEphemeris` (`"prn:time,prn:time"`, restored into the SDK satellites at boot, so a new
  session within the 2 h of the ephemeris is a hot start).
- `gpsAcquired()` can post `POSITION DIFFERS FROM LAST POSITION BY >2NM`. If the time error is over 10 minutes it posts
  `SYSTEM TIME UPDATED TO GPS TIME` and publishes **`timeUpdatedEvent`** (SET 2 publishes it too; nothing subscribes
  since #175). The AIRAC-expired message is the persistent `DatabaseOutOfDateMessage` alone (Core 9).
- Internal clock `timeZulu` (`TimeStamp` in the core's `@klncore/data/Time`):
    - At construction it is set from `E:ABSOLUTE TIME` plus a random ±2.5 s plus the user setting `clockOffset` (#461),
      the clock's offset from the sim time that `GPS.saveClock` stores whenever the clock is set other than by running
      and at a power-off, so that a wrong era is kept across sessions. No hour is subtracted, and the hour
      `PowerSupply` assumes for the CRT warm-up is not used. A wipe sets the clock to `WIPED_CLOCK_MS` (1 JAN 1988),
      `SERVICE?` to the true time (`GPS.serviceClock`), and FAST keeps the unit's era.
    - While the unit is off it runs on in sim time: at power-on the `E:ABSOLUTE TIME` elapsed since construction or the
      last power-off is added (#328). A sim pause has no real-world counterpart, so wall-clock time would put the clock
      off by the length of the pause.
    - **Deliberately emulates the GPS week-number rollover** (`calculateGPSTime`, 1024-week eras).
- `TakeHomeMode` (panel.xml option): the unit dead-reckons from its last track and speed instead of reading the sim, and
  shows the take-home page instead of the self-test.

## Core 4. Output to the sim and the public aircraft contract

**`src/HEvents.ts` and `src/LVars.ts` are a public API for aircraft developers.** The README tells them to use
only these. Never rename or remove them, and keep their semantics stable. Branch `fs2020` and MSFS 2024 aircraft depend
on them.

- H events (fired as `H:<name>`):
    - Power and brightness: `KLN90B_Power_Toggle`, `_Power_On`, `_Power_Off` ("for hardware"), `KLN90B_Brt_Inc`,
      `KLN90B_Brt_Dec`.
    - Buttons: `KLN90B_{MSG,DCT,CLR,ENT,ALT}_Push`.
    - Knobs: `KLN90B_{Left,Right}{Large,Small}Knob_{Left,Right}`, `KLN90B_{Left,Right}Cursor_Toggle`,
      `KLN90B_RightScan_Toggle`.
    - External switch: `KLN90B_ApprArm_Push`.
    - **Internal, not public**: `KLN90B_Internal_RightScan_Left/Right` and `KLN90B_Internal_Key:`.
- LVars:
    - Read-only for aircraft:
        - `L:KLN90B_Power`, `L:KLN90B_RightScan`
        - `L:KLN90B_GPS_WP_BEARING`: RMI bearing according to manual appendix A. Differs from `GPS WP BEARING`, which is
          optimised for the autopilot.
        - `L:KLN90B_HSI_TF_FLAGS`: 0 = off, 1 = TO, 2 = FROM.
        - `L:KLN90B_RollCommand`: degrees, positive = left, at most 25.3 either way. Ten times a second, by at most 2 degrees a second
          (0.2 a run; a late timer gives more than one run at once), but
          0 at once without a command, and in the self-test steps of 1 degree once a second (#702, `RollSteeringController`).
        - `L:KLN90B_IntegrityWarn` (#87, #453): ARINC 429 label 261 bit 24 (GPS integrity), true = fail: no valid fix
          (`!isValid()`), or RAIM unavailable for the alert limit of the current mode (`raimStatus(gps.solution,
          halForMode(navmode))`, 2 NM ENR, 1 NM ARM, 0.3 NM APR). Written by `NavCalculator.setOutput`, in real time without
          the debounce of the MSG messages. The approach integrity flag (Core 5) does not set it: it flags the navigation
          while the position stays valid, and once the fix and RAIM are back the bit is 0 although the navigation stays
          flagged until GPS APR.
        - `L:KLN90B_XTK` (#158): the ARINC 429 label 116 cross track in NM, positive = fly left, 0 without an
          active waypoint. Carried forward ten times a second between the calculations (#643) and not smoothed, unlike
          `GPS WP CROSS TRK`.
        - `L:KLN90B_MsgLight`, `L:KLN90B_WptLight`, `L:KLN90B_AnnunTest` (deprecated, #451: the lamp outputs light every
          lamp on the self-test themselves).
        - `L:KLN90B_AlertVolume` (#197): the SET 9 alert volume, 0 to 99, written by `AudioGenerator` at boot and on
          every change of `altAlertVolume`.
        - `L:KLN90B_AltAlert` (#579): 1 while the altitude alert sounds, from the first tone of a pattern to the end of
          its last (the self-test's five tones too); P901 pin 38 ALT ALERT. Written by the `alertSink` of
          `AudioGenerator`, and 0 at every power change (`silence()`).
        - `L:KLN90B_Arinc429OutputTransmitted`, `L:KLN90B_Rs232OutputTransmitted` (#458): 1 while the unit transmits on
          that output (RS-232 only while it carries the nav data). 0 while off, while booting until the Self Test page
          shows (`startTransmitters` in `WelcomePage.showSelfTestPage` and `PageManager.startMainPage`, which sets
          `VolatileMemory.transmittersStarted`), and while the output is failed. Written by `services/TransmitterStatus.ts`
          at the boot, at every power change, when the boot ends and at every failure change, through the `sim` port and
          outside any null-state pass. For an EFIS that takes the nav data and the MSG annunciation over the bus.
    - Writable by aircraft:
        - `L:KLN90B_Brightness` (0 to 1). Followed from the first poll on, so a write during the boot counts (#600). The
          poll is ignored only while a write of the unit's own is under way (`BrightnessManager.simVarWritten`).
        - `L:KLN90B_Disabled` (hot swap)
        - `L:KLN90B_ObsSource`, `L:KLN90B_ObsTarget`, `L:KLN90B_HeadingInput`, `L:KLN90B_ElectricitySimVarIndex`,
          `L:KLN90B_WriteGpsSimvars`.
          These override panel.xml values at runtime: `KLN90BPlaneSettingsParser` seeds the LVars from the XML and
          `SimVarSync.tick` reads them back every 100 ms into the mutable `planeSettings` object. **The seeding keeps a
          value other than 0 that is already set** (#706, the core's `seedRuntimeOverride`), because an EFIS may set the
          LVar once and before the unit starts, and the parser returns it as the setting. It never writes a 0. An LVar
          nobody has set reads 0, so an override *to* 0 counts only from the end of the unit's start on.
- Wiki pages referenced in the comments (RMI, CDI-HSI, Autopilot, External-Annunciators, Hot-Swapping) document this
  contract.

Writers live in `SensorsOut` and are called from `NavCalculator.setOutput()` every 1 Hz tick. Most are gated by
`output.writeGPSSimVars`.

**Interfaces (#451).** Every SimVar the unit reads or writes for an input or an output goes through a port of
`Interconnect` (`src/Interconnect.ts`): one object per P901 interface (the ARINC 429 transmitter and receivers,
RS-232 OUT and IN, the analog nav outputs, the OBI bus, each annunciator pin, the gray code, the discretes, the power),
each documented with its pins. One `Interconnect` is built in `KLN90BCore.init()` and given to `Sensors` (exposed as
`sensors.interconnect`), `SimVarSync`, `WTFlightplanSync` and `KlnEfbSaver`. The input port types `InputPort` and
`SimVarInput` are the core's (`klncore/src/inputs/InputPort.ts`), and `Interconnect` implements the core's
`AircraftInputPorts`, the ports that `Airdata` and `IndicatorInputs` read (Core 3).
- Devices the real unit takes on either of two interfaces are routed by panel.xml keys, through the getters `navData`,
  `rmi`, `airdata`, `obs` and `heading`. The getters read the settings on every access, so a runtime override that
  `SimVarSync` writes into `planeSettings` takes effect at the next write. **No consumer stores what a getter returns**;
  keep the `Interconnect` and ask it at the moment of use.
- `gps(port)` is the gate of the GPS SimVars: the port while `writeGPSSimVars` is set, `NULL_OUTPUT` otherwise. It
  replaced the `if (!writeGPSSimVars) return` lines; the L:KLN90B_* outputs go to their port directly.
- `L:KLN90B_AnnunTest` (deprecated) and the fictional constants go through `sim`, which never fails.
- **The lamp ports (#459).** The MSG and WPT pins are `LampOutput`s: outside a null-state pass a write goes out as what
  the lamp does (`PortFailureSource.lampFault`: false for a dark lamp, true for a stuck driver, the commanded value
  otherwise) and records what the unit commanded. Inside a pass (`NullStatePass.isRunning`) the value goes through and
  nothing is recorded, so a power-off leaves a stuck lamp dark. `GPS APPROACH MODE` goes through `approachLamps`
  (`ApproachLampGroup`), a group over the ARM and ACTV pins that changes the bits of the value for a failed lamp
  instead of dropping the write, so the other lamp keeps working, and records the commanded bits as the lamp ports do.
- **The superflag port (#459).** `superflag` is the port of P901 pin 18. It carries `L:KLN90B_HSI_TF_FLAGS` and
  `GPS IS ACTIVE FLIGHT PLAN`/`WAY POINT`, which the analog nav port carried before, and fails with the `superflag`
  failure. `SensorsOut` records what it commands before the write, because a failed port drops the write first.
  `KLN90BCore` writes the null state of every failed port once after `Sensors` is built
  (`FailureOutputs.writeFailedNullStates`), since the boot's pass does not write the flag LVar.
- **The command flags (#459).** `Interconnect.commanded` is a `CommandedSignals`: the lamps and the superflag that the
  unit commanded on and off since the last look. `FailureDetector` takes each pair in every calculation tick (`take`
  clears it), so a pulse between two ticks is seen, and keeps the commanded failures it has seen in
  `VolatileMemory.failureDetection.noticed`. One seen on the Self Test page is detected with the first navigation page.
  `onTicksStopped` clears the flags.
- **Failing ports (#458).** `Interconnect` takes a `PortFailureSource` (`Failures` in the unit, `NO_FAILURES` in a test
  that builds one alone). A `SimVarOutput` built with a failure test reports `isTransmitting` false while a failure of
  the part is effective, and drops its writes; a `SimVarInput` reports `isReceiving` false and the readers treat the
  value as missing (Core 3). `Failures` answers `isOutputFailed(port)` and `isInputFailed(port)` from the failure
  catalog (`src/failures/FailureCatalog.ts`: each failure names the ports it takes and the installation it needs),
  and evaluates the eligibility at every call, since `SimVarSync` can change the options at runtime. The analog nav
  port and `sim` take no failure; the annunciator pins never stop, the lamp ports (above) change the value they write, and the superflag port fails (#459,
  below).
- **The null-state pass.** `Interconnect.writeNullState(ports | 'all', write)` runs `write` with a pass active: the
  listed ports write even while failed, and every other port drops its writes. A port that fails writes its null state
  once this way (`FailureOutputs`, on the `failureChanged` event, and when `SimVarSync` claims the GPS SimVars again at
  a resume or a runtime switch-on of `L:KLN90B_WriteGpsSimvars`; every port does at such a claim while the unit is off,
  since no tick follows that would replace the other GPS's values, #610), and `Sensors` runs its power change and the
  boot reset over `'all'`, so a port failed in an earlier session leaves its null state at the boot and at every
  power-on. From then on a failed port writes nothing until the repair. `SensorsOut.writeNullState()` is the pass's
  write: the L:KLN90B outputs of `setPoweredOff` plus the GPS SimVars of `reset`, without any change of state.
- `test/render/Interconnect.test.ts` holds the SimVar-to-port table and fails on a SimVar that bypasses the ports.
- **The failure state** (`src/failures/`). `Failures` is stateless: the state is the settings group of
  `KLN90BFailureSettings` (`failureMtbf`, and `failure_<key>` as `""` for working, `"{}"` for failed, with room for the
  values later parts draw), a manager of its own so that a later wipe of the user memory leaves it alone, saved per
  aircraft model with the other settings. `fail`/`repair` publish `failureChanged`. `FailureTrigger` (a calc tickable
  right after `sensors`) draws a Poisson process over sim time, `1 - exp(-dt / MTBF)` per tick, picks among the random,
  eligible, not yet active failures with equal chance, and counts no step larger than a minute. `FailureDetector` (right
  after it) decides when the unit notices a failure; its state is `VolatileMemory.failureDetection`, so every power-on
  starts it again, and `PageManager.startMainPage` sets `mainPageShown`, the start of the power-on detection. A scheduled
  failure holds the seconds it still waits (`pendingS`), counted with the trigger's rule (no step back, none after a
  stop, none larger than a minute), so a jump of the sim clock neither hides nor hurries a detection; a detected failure
  is latched (`detected`) until it is repaired or no longer effective (the EEPROM until the next power-on, below). The
  messages follow the detection (`FailureMessage` in `data/PersistentMessages.ts`). The detection, the messages and
  `TEST FAIL` (`FailureDetector.anyTestFail`) ask `FailureDetector.actsOnUnit`, which is `Failures.isEffective` except
  for a part the unit reads at a power-on only (`readAtPowerOn`, the EEPROM, #459): that one acts as the read of this
  power-on found it (`failureDetection.failedAtPowerOn`), so a failure or a repair in operation shows at the next
  power-on.
- **The planner rule.** `WTFlightplanSync` holds FPL 0 and the direct-to plan only while the unit is powered and the
  nav data port transmits (`isSending()`); `sync()` follows the rule, so a power-off and a failure of that port empty
  the planner, and a power-on and the repair sync it once. This is the one change of behavior that is also there with
  failures off: a power-off empties the planner, with `Output.WriteGPSSimVars` set. With the option off `sync()` writes
  nothing at all, as before #458 (#142), not even the empty plans. While `Hardware.isDisabled` nothing is written. `KlnEfbLoader` ignores a
  synced route while the nav data port is failed, whatever `Output.WriteGPSSimVars` says, and `KlnEfbSaver` answers
  nothing then because the port gate is closed.

- **Gated** by `writeGPSSimVars`:
    - `GPS OVERRIDDEN` (set to true every tick)
    - `GPS CDI SCALING`, `GPS IS ACTIVE FLIGHT PLAN`, `GPS IS ACTIVE WAY POINT`, `GPS OBS VALUE`
    - `GPS WP DESIRED TRACK`, `GPS WP TRACK ANGLE ERROR`, `GPS WP BEARING` (+TRUE), `GPS WP DISTANCE`, `GPS WP ETE`,
      `GPS WP ETA`, `GPS ETE`, `GPS ETA`. The two ETAs are seconds since today's midnight UTC and are not wrapped, as in
      the SDK's `GpsSynchronizer`: an arrival after midnight is more than 86400 s, and the reader wraps it (#599)
    - `GPS COURSE TO STEER` (radians; "real KLN does not have this"; `setCourseToSteer`, once a second. It is 0 whenever there is no roll command, as
      without a heading input and without a path, #143. The roll command LVar, `setRollCommand`, is not gated)
    - `GPS MAGVAR`, `GPS POSITION LAT/LON`, `GPS GROUND SPEED`, `GPS GROUND TRUE/MAGNETIC TRACK`
    - `GPS FLIGHT PLAN WP COUNT/INDEX`, `GPS WP NEXT/PREV ID/LAT/LON`, `GPS WP PREV VALID`
    - `GPS IS APPROACH ACTIVE`, `GPS APPROACH MODE` (0 = ENR, 1 = ARM, 2 = APR, 3 = self-test)
    - Vertical outputs are forced to 0 (`GPS GSI SCALING`, `GPS HAS GLIDEPATH=false`, ...) because the KLN has no
      vertical guidance.
- `GPS WP CROSS TRK` is written at 16 Hz from the filter by `setFilteredOutputs`, through the gate of its own. `setXTK`
  feeds the filter whatever `writeGPSSimVars` says, so the deviation starts from the current value when the option is
  switched on.
- Between two calculations `FastNavigation` calls `setCarriedXtk` ten times a second (#643): the filter's input,
  `L:KLN90B_XTK`, and `GPS CDI SCALING` only when the scale is another one than last written. The active flags and the vertical
  constants go out with `setXTK` alone. After it `RollCommandTick` calls `setRollCommand` (#702).
- The OBS mode is set through key events `K:GPS_OBS_ON/OFF`, because the `GPS OBS ACTIVE` SimVar is effectively
  read-only. This happens only when **no** external LEG/OBS switch is installed. With a switch installed, `SimVarSync`
  *reads* `GPS OBS ACTIVE` and calls `modeController.setExternalObsMode`. The null state follows the same rule (#632):
  without a switch it sends `K:GPS_OBS_OFF`, because OBS mode is then the unit's own state, and with one it sends nothing.
- **Not gated** by `writeGPSSimVars`:
    - All KLN LVars, `K:VOR{1,2}_SET` (when `obsTarget` is set and the GPS drives NAV1).
    - Annunciators: `setMessageLight` and `setWptAlertLight` (called from `controls/StatusLine.tsx` in the display
      tick: the MSG light flashes while there are unread messages, the WPT light as `isWptLightOn` decides) and
      `setAnnunTest` (from NavCalculator, deprecated).
- Other outputs:
    - `WTFlightplanSync` (`klncore/src/services/WTFlightplanSync.ts`, in the core since the KLN 89's session 21, which
      passes its own id, gates and content; `KLN90BCore` passes `"kln90b"`, its gates and
      `services/KLN90BPlannerContent.ts`) mirrors FPL 0 into an SDK `FlightPlanner` with id `"kln90b"` (`initSyncRole:'primary'`): plan 0
      is DF legs and plan 1 is a direct-to plan "like the Garmins". Data stops after the MAP or an arc ("Install manual:
      We do not return data after a fence"). This happens only when `writeGPSSimVars` is set and the unit is on with a working nav data port (see "The
      planner rule" above), and `SimVarSync` calls `WTFlightplanSync.sync()` once when
      `L:KLN90B_WriteGpsSimvars` switches it on at runtime. While `Hardware.isDisabled` is set nothing is written,
      whatever asks for the sync, and `SimVarSync.setDisabled` syncs once on the resume (#398).
    - `KlnEfbSaver`, `KlnEfbLoader`, `EfbRouteResolver`, `EfbRouteFit` and `TemporaryWaypointDeleter` are in
      `klncore/src/services/` since the KLN 89's session 21; `KLN90BCore` passes the KLN 90B's gates, sizes
      (`KLN90B_FLIGHTPLAN_SIZES`), texts and page as their options.
      `KlnEfbSaver` answers EFB `avionicsRouteRequested` (only with `writeGPSSimVars` set); `KlnEfbLoader` loads
      `syncedAvionicsRoute` into FPL 0 in two steps (#195): `EfbRouteResolver` does every lookup and turns the route
      into ordered segments, then the pure `fitEfbRoute` applies the limits (`KLN90B_FLIGHTPLAN_SIZES`, the
      destination's place reserved) and returns the legs and the idents to report as `WAYPOINT xxx DELETED`. Lat/lon
      and point-bearing-distance legs become temporary user waypoints in region `XY`, except a lat/lon leg whose
      `fixIcao` names, by region and ident, a user or temporary waypoint the unit holds: the saver sends those as lat/lon
      legs of type U, and they come back as themselves with the stored position, #187. An airway leg (`via`) is
      expanded into the airway's fixes between the fix before it and its exit (after a SID, from its last fix). The
      SID, STAR and approach (#378) are found by name with the SDK's `AirportUtils` and converted with `SidStar`, as
      APT 7/8 load them; one that APT 7/8 would not have let the pilot load as the route names it (not in their list, or
      a runway, transition or IAF the flow would ask for and the route does not give) is skipped with its legs
      reported. `fitEfbRoute` takes each procedure whole or not at all, and `Flightplan.loadLegs` loads FPL 0 with them.
      The temporary waypoints this import created for legs the fit cut are removed again. A DME arc entry is no
      temporary waypoint (it is a terminal intersection outside the repository, see `SidStar`), so the import neither
      creates nor removes it; a procedure it skipped still reports its arc entry's ident as deleted. An import
      overtaken by a newer route neither loads FPL 0 nor reports anything; temporary waypoints it already created stay
      until the power-on cleanup (5-22). While `Hardware.isDisabled` is set the request goes unanswered (#353) and the
      synced route is dropped (#188).
- The ticks that write the L:KLN90B_* outputs stop with the power, so `SensorsOut.setPoweredOff()` writes their zero
  state once on a power-off: `L:KLN90B_RollCommand` 0, `L:KLN90B_HSI_TF_FLAGS` 0 (flagged) and the MSG, WPT and annunciator
  test lights false, `L:KLN90B_IntegrityWarn` 0, `L:KLN90B_GPS_WP_BEARING` 0 and `L:KLN90B_XTK` 0, whatever `writeGPSSimVars` says. It also discharges the D-bar filter, so `GPS WP CROSS TRK` starts from 0 after the next power-on. A unit that is only disabled for hot swapping keeps its values, but a power-off while disabled zeroes them too.
- `SensorsOut.reset()` writes the null state of the GPS SimVars at every power change, unless `writeGPSSimVars` is off
  or the unit is disabled for hot swapping (#462). `GPS FLIGHT PLAN WP INDEX` above 0 with `GPS FLIGHT PLAN WP COUNT` 0
  crashes MSFS 2024 at a hot swap, so `setWPIndex` never writes an index above the count. Read the comments of both
  before changing these outputs.

## Core 5. Navigation logic

**The engine is core code** since the KLN 89B's session 8a (2026-12-06), shared with the KLN 89B: `Flightplan`,
`ActiveWaypoint`, `DestinationDistance` and `ArcData` are in `klncore/src/data/flightplan/`, `NavCalculator`,
`WaypointAlert`, `SequencingGeometry`, `ObsGeometry`, `NavSensors` and `NavEvents` in `klncore/src/data/navdata/`,
`NavState` and `SustainedCondition` in `klncore/src/data/`, and `ModeController`, `KLNNavmath`, `SignalOutputFilter`
and `SignalOutputFillterTick` in `klncore/src/services/`, imported as `@klncore/…`; their unit tests are in
`klncore/test/unit/`, and the render and flight tests of the engine stay here. Below, the path of one of these files is
its core path. The engine reads and writes through the core's `NavSensors` (`NavInputs`, `NavOutputs`), which the
unit's `Sensors` meets as it is; its state is the core's `NavState`, which `NavPageState` (`data/VolatileMemory.ts`)
extends with what only the KLN 90B reads (NAV 4's VNAV, the altitude and airspace alerts, `startPageWaypoint`,
the roll steering's memory and command, `userMagvar`, `isSelfTestApproved`); it reads the core's settings type and `NavPlaneSettings`
(`coreSettingsOf()` of `settings/KLN90BUserSettings.ts` passes the unit's settings). `ModeController` publishes a
`NavMessage` (`navMessage`), which `KLN90BCore` maps to its status line text (`NAV_MESSAGES`). A flight plan takes
its sizes from its creator: the KLN 90B passes `KLN90B_FLIGHTPLAN_SIZES` (`data/flightplan/KLN90BFlightplanSizes.ts`,
30 en-route legs, 45 for FPL 0), the KLN 89B its own.

**Flight plan model: our own, deliberately not the SDK FlightPlanner.** `data/flightplan/Flightplan.ts` says "the KLN
Flightplan really is dead simple".

- `Flightplan(idx, legs, bus, sizes)` holds
  `KLNFlightplanLeg {wpt: Facility, type: KLNLegType(USER|SID|STAR|APP), parentFacility?, procedure?: ProcedureInformation, flyOver?, fixType?: KLNFixType(IAF|FAF|MAP|MAHP), askObs?, arcData?: ArcData}`.
- There are 26 plans: index 0 is the active plan and 1 to 25 are stored. Each numbered plan holds 30 legs. FPL 0 holds
  30 en-route legs (type USER) and 45 legs in total, because SID, STAR and approach legs come on top of the en-route
  limit (#221, `legsFit`, `Flightplan.fits`); `insertLeg` throws past them. Use
  `insertLegIntoFpl` (the core's `klncore/src/data/flightplan/FlightplanEdit.ts`), which makes room in a full FPL 0 as `legsToMakeRoom` says
  (#740): the first en-route waypoints go, never one of a SID, STAR or approach, an airport without its SID, and nothing
  goes when one of them is part of the active leg (C-1). The guide does not describe the deletion; the rule is the KLN 89
  trainer's (2027-01-01), which the maintainer chose for the KLN 90B on that day in place of the ruling of 2026-10-23
  (#148). The insert index follows the legs deleted in front of it.
- The procedure loads of APT 7 and APT 8 (`load`) decide the room before they change FPL 0 (#222): `legsToMakeRoom` over the
  legs without the procedure being replaced, passing over the airport the procedure goes to (a call of #740: 6-5, 6-22
  and 6-23 put the procedure beside it; the KLN 89 deletes it as any other), with the airport the load adds as en-route and the procedure legs on top.
  No room is FPL FULL with FPL 0 unchanged. When waypoints must go, `pages/left/ProcedureMakeRoomPage` (a subclass of
  the abstract `MakeRoomPage`) asks on the left once per waypoint, naming its number in FPL 0; ENT on the last question deletes them and loads (the
  load starts over when a waypoint it did not name would have to go by then),
  CLR or CRSR cancels (#385). A load is one batch with one `flightplanChanged`, inserting with plain `insertLeg`.
- An insert on the FPL 0 page asks before it makes room (#380). The inner-knob click, typed key or ENT (3-15, only
  when it takes the waypoint of the right page) that would open an insert row or the entry of the blank position first
  calls `EditableFlightplan.askRoom` through the row (`FlightplanListItem` prop `askRoom`). The added leg is a SID or
  STAR leg in front of such a row (as `createLeg` copies the type), else en-route. When `legsToMakeRoom` says a waypoint must
  go, `pages/left/FplInsertMakeRoomPage` (a second subclass of `MakeRoomPage`) asks on the left and names its number in
  FPL 0; ENT deletes it, one always being enough,
  rebuilds the list with the cursor on the row the insert goes in front of (the waypoint that moved up when that one was
  deleted, #148) and repeats the action through the cursor controller, which asks again or opens the entry. The en-route row
  an inner click on a procedure header creates is not in the plan yet when it asks, and the rebuild drops it, so it is made
  again there. An en-route insert in front of the waypoint that went gets a new row in the same way, and so stays en-route
  also when a procedure's waypoint moved up (the KLN 89 trainer, 2027-01-01, #740). An insert in front of a SID or STAR
  waypoint asks before its row opens, and the click is repeated on that waypoint. CLR or CRSR
  cancels: the list is rebuilt with FPL 0 unchanged. The cursor stays on under the question and the rebuilt list keeps
  its index, so it stays on the waypoint, header or blank end where the insert was tried (checked in the KLN 89 trainer,
  2026-10-23, #385). When room cannot be made (C-1) nothing is asked: the entry opens and its ENT answers FPL FULL.
  The REF page asks the same before it makes its reference waypoint (#507): `FlightplanList.askRefRoom` calls `askRoom`
  with the type the reference waypoint gets (en-route in front of the first approach waypoint, #377) and
  `pages/left/RefMakeRoomPage` (another `MakeRoomPage` subclass) as the question; ENT deletes the waypoint and the REF page works the
  reference waypoint out again on the shorter plan, so it may land on another leg; CLR or CRSR leaves FPL 0 as stored
  and makes no waypoint. CTR 1 needs no room made: it creates nothing when its waypoints do not fit (5-26).
- Before `load` runs, `loadIfFplContainsApt` of APT 7 and APT 8 chooses the question (#274). A procedure of the type being
  loaded in FPL 0 (any approach for APT 8, a SID for a SID, a STAR for a STAR; also the same one) shows the replace page
  (`Apt8ReplacePage`, `Apt7ReplacePage`: `PRESS ENT TO REPLACE EXISTING APPROACH/SID/STAR`, a flashing `APPROVE?`). It
  is the only question: it also stands in for the question to add the airport, which `load` then adds. Otherwise a
  missing airport asks to add it (`Apt8AddPage`, `Apt7AddPage`). APPROVE? calls `load`, so the room check follows; CLR
  goes back to the waypoint preview with the cursor on LOAD IN FPL.
- Mutations publish **`flightplanChanged`**. `startBatchInsert/finishBatchInsert` suppress the intermediate events ("
  Would mess up the async asobo FPL sync"). Subscribers are `FlightplanStore` (persists every change) and
  `WTFlightplanSync`.
- `getLegs()` returns the **internal mutable array**.
- `removeProcedures()` keeps only USER legs, and `removeProcedure(type)` drops one kind. Both publish
  `flightplanChanged` when they removed a leg, so the planner mirror follows FPL 0 (#347). Procedures are never
  persisted.
- Branch `switch-to-wt-flightplan` (commit 580c4e7, Nov 2024, "does not compile at all and will probably be abandoned")
  lists why the SDK `FlightPlan`/`LNavComputer` does not fit:
    - pseudo-legs for direct-to versus the 30-leg limit
    - arcs measured as direct distance
    - OBS mode
    - random direct-to
    - facility-per-leg needs
    - SDK classes reading real SimVars instead of the KLN's computed values
    - unwieldy segments
- `WTFlightplanSync` is the only bridge to the SDK flight plan, and it is output-only.

**`ActiveWaypoint`** (`data/flightplan/ActiveWaypoint.ts`, owned by `VolatileMemory.navPage.activeWaypoint`):

- It holds `from: {wpt, path: GeoCircle}`, `to: KLNFlightplanLeg`, `fplIdx` (-1 means a random direct-to or none),
  `isDirectTo` and `turnStack: TurnStackEntry[]`, and `fromPlanLeg`, the FPL 0 leg the from waypoint was made from (null
  for a Direct To, #440, below). `ownTurnStarted` (the active waypoint's own turn was pushed) and `turnPlan`
  (`TurnPlan.AT_LEAD`/`AT_ABEAM`, where the turn starts) belong to the active waypoint: they are cleared when the active
  leg changes (`setActiveIdx` with a new index), by `clearTurnStack()` and by `VolatileMemory.reset`; an edit in front of
  the active leg moves its index and keeps them (#440, below). The turn stack itself survives the
  sequencing, because the turn onto the next leg is still being flown; a turn left over
  from the waypoint before does not outlive that change (#624).
- A change of the following leg also resets part of that state (#408). `ActiveWaypoint` remembers the instance of the
  leg after the active waypoint (`followingLeg`, set again by every `setActiveIdx`), and `assertToMatchesFplIdx()`
  compares it by instance once the active leg has matched, also for a Direct To to an FPL 0 waypoint. When it differs
  (an insert after the active waypoint, a delete of the next waypoint, a procedure load that replaces the next leg),
  `onFollowingLegChanged()` drops the waypoint's own started turn (`ownTurnStarted` and the stack, which holds only that
  turn then) and clears the plan, so that `NavCalculator` decides and starts the turn again for the new
  geometry. A leftover of the previous waypoint's turn, such as its run-out, stays. An edit further
  down the plan keeps the instance and only opens the plan of a turn that has not started (#614). This is the maintainer's rule (c), checked in the KLN 89
  trainer, 2026-10-27 (docs/superpowers/specs/2026-10-27-sequencing-406-407-408-design.md, section 2.3).
- MOVE ? on a DME arc entry (6-17) changes the leg in place (`Flightplan.setArcEntry`), so no instance check sees it.
  The core's `moveArcEntry` (`klncore/src/data/flightplan/ArcEntryMove.ts`) calls `onArcEntryMoved(idx)` instead, which
  decides by the moved index: the active waypoint gets its path calculated again (`recalculatePath`) and then the #408
  handling as well, and a turn left over from the previous
  waypoint is dropped too, because it was made onto the old active leg (#442, the design's and the maintainer's call;
  the KLN 89 trainer does offer MOVE ?: CLR on the arc entry gives it, trainer checks of 2026-11-26, 2026-12-11 and
  2026-12-15). The leg after it gets the #408 handling (`onFollowingLegChanged`, #441). `from` is a
  copy made at the activation, so a move of the entry of the active arc makes it again from the plan (#420); a Direct
  To keeps its own origin. A move of any other entry changes nothing in `ActiveWaypoint`
  (docs/superpowers/specs/2026-10-28-arc-entry-move-design.md).
- API: `directTo`, `directToFlightplanIndex`, `cancelDirectTo`, `activateFpl0()` (chooses the *closest* leg to the
  plane, as checked against the KLN 89 trainer), `sequenceToNextWaypoint`, `getFutureLegs`/`getDestination` (stop at the
  MAP, 6-20), `getFollowingLeg`, `recalculatePath`, `onArcEntryMoved`.
- Emits **`activeWaypointChanged`** and persists the waypoint for the first page after the next power-on to the
  `activeWaypoint` setting (`rememberActive`): the active one, for a waypoint of an approach the approach's airport while
  FPL 0 holds the approach, and an empty string once nothing is active (3-8; the KLN 89 trainer, 2026-12-31, #641).
- `assertToMatchesFplIdx()` runs on every getter. It notices an edit of FPL 0 by `Flightplan.editCount` (#551), which
  inserts, deletes, the pilot's procedure removal and loads raise, but not an arc entry moved in place (`setArcEntry`)
  nor the procedure removal at a power-on after a long interruption (`removeProcedures`, #423). It compares the legs by
  **instance** (not ICAO). In Leg mode with a plan leg active, every edit makes the leg nearest the aircraft active
  (`activateFpl0()`, which clears the plan and the turn stack), unless the active leg is the one it would pick or ties
  with it at the active leg's own from waypoint (`isClosestLeg`). A tie within `TIE_TOLERANCE_NM` goes to the earlier
  leg in plan order, at an activation and at an edit, whatever leg was active (#553, checked in the KLN 89 trainer,
  2026-11-30): an out-and-back plan is not turned around by float noise, and with its return leg active an edit turns
  it to the outbound leg, as the trainer did. Checked
  in the KLN 89 trainer, 2026-11-29: an append, an insert or a delete anywhere in
  the plan, TO or FROM flag, and also an edit far from the aircraft when an existing leg is nearer. Where the active leg
  stays:
    - unchanged at `fplIdx`: the #408 check of the following leg runs;
    - moved by an edit in front of the from waypoint (`legs[idx - 1]` is still `fromPlanLeg`): `followActiveLeg` (#440)
      sets the new index, and the from waypoint and the waypoint's own started turn stay. The plan of a turn that has not
      started is decided again, with the on-course state carried over (#614). A turn left over from
      the waypoint just sequenced is dropped, except the run-out of an abeam turn. Then the #408 check runs. Checked in
      the KLN 89 trainer, 2026-10-28 (3a'', 3b, 3b', 3c, 3d), all with the aircraft on the active leg.
  The active waypoint or the from waypoint deleted (3e), or a waypoint inserted between them (3f, whose leg was the
  nearest in the trainer), always go to `activateFpl0()`. A Direct To (and OBS mode, a Direct To here) is never
  re-oriented by an edit: it follows its target to the new index; when the target was deleted it moves to the first
  remaining copy of the same waypoint, with the same from point (#544), and becomes a random direct-to only when no copy
  remains (#67). `isClosestLeg`, like `findClosestLegIdx` (#554, checked in the KLN 89 trainer, 2026-11-30), measures
  each leg to its nearer end where the foot of the perpendicular lies outside it (`segmentDistanceToNearerEnd`): in the abeam
  window, past the active waypoint's abeam line on the outside of the turn, the inbound and the next leg then tie at
  the waypoint, and an edit keeps the active waypoint, the earlier leg, as the KLN 89 trainer did (2026-11-29). Past
  the bisector, once the next leg is active, the two legs still tie at the waypoint just sequenced, the active leg's
  from waypoint; such a tie keeps the active leg and its run-out (`isClosestLeg`; the KLN 89 trainer, 2026-11-30, 3
  runs: the active waypoint, the DTK and line 2 went on unchanged). An insert into a
  full FPL 0 deletes an en-route waypoint first (#148, #740), and both edits go through the same rule (the design's call,
  not flown in the trainer). The designs are docs/superpowers/specs/2026-10-29-turn-plan-decision-design.md, section
  3.3, and docs/superpowers/specs/2026-11-29-edit-reorients-nearest-leg-design.md.
- **Gotcha:** `CACHED_CIRCLE` is a module-level shared `GeoCircle` that is used as `from.path` for great-circle legs. It
  is mutated in place, so do not keep references expecting it to stay the same.

**`NavCalculator`** (`data/navdata/NavCalculator.ts`, 1 Hz) does all navigation math and then calls `setOutput()` to the
sim.

- The tick runs in this order: the self-test and GPS checks; the active leg with its distance, bearing and ETE
  (`updateActiveLeg`); the end-of-turn pop (`popEndedTurn`, which holds the end-of-turn tests); XTK, DTK
  and TO/FROM (`updateCourse`); the turn and sequencing decisions, which read those values; then, when the decisions
  changed the FROM leg or the top of the turn stack, `updateActiveLeg` and `updateCourse` once more without the pop.
  So a turn start or a sequencing shows its new leg (ident, distance, bearing, ETE, DTK, XTK, TO/FROM) on the pages
  and in every output in its own calculation, as the KLN 89 trainer does (2026-10-27, no lag, #407). The steering path
  and `setOutput` come last.
- **The carried XTK (#643).** `updateXtkSpeed` works out how fast the XTK changes, `navPage.xtkSpeed` in NM per second: the ground
  speed times the sine of the track less the course of the path the XTK is measured to (`courseOfPath`, as for the on-course state).
  It is 0 while flagged, in the self-test, without a track, and when the position is exactly the one of the calculation before,
  because the receiver holds it in a paused sim but keeps the ground speed. That stops the needle from the second calculation of a pause
  on; the first one still sees the movement up to it. `setOutput` sets `navPage.xtkCarried` to `xtkToActive`, and
  `FastNavigation` adds the speed times 0.1 s to it in every fast tick. NAV 1, Super NAV 1, the D-bar and `L:KLN90B_XTK` use the
  carried value; NAV 3, Super NAV 5, the turns, the sequencing, the alert and the roll steering the calculated one. After the ticks
  stopped, and after the self-test, the fast task sends nothing until the next calculation (`xtkAwaitsCalculation`).
- It handles self-test and GPS-invalid by flagging all values to null. If there is no active leg it calls
  `activateFpl0()`. A flag does not change `navPage.xtkScale` (#159), and a power-up sets 5 NM again in
  `VolatileMemory.reset`. The self-test writes its fixed deviation on the 5 NM scale.
- DIS is always the direct distance, even for arcs (6-18).
- A leg without length (FROM and TO are the same waypoint, so its path has no center) is sequenced at once when a next
  leg exists, and the calculation goes on with the leg after it; a leg change onto it is marked once, with that leg's
  DTK. The last one navigates on the course of the leg before it (#120, as the KLN 89 trainer does): XTK, DTK
  and TO/FROM come from that leg's path, and all outputs are written. With no leg before it, XTK, DTK and TO/FROM are
  null and the distance, bearing and ETE remain.
- XTK uses the top of the turn stack during turns (4-8) and the leg circle otherwise.
- DTK is the bearing at the closest point. `bearingForAP` equals the DTK on arcs, a workaround so the autopilot tracks
  DME arcs.
- **TO/FROM is FROM only behind a waypoint without a next leg** (#705, the KLN 89 trainer, 2026-12-30 and 2027-01-01): the last one of
  FPL 0, the MAP, a Direct To outside FPL 0, or in OBS mode. At every other waypoint it stays on TO until the sequencing, also in a turn, where the DTK is
  the next leg's already. "Behind" is past the abeam line, `|bearing - dtk| > 90`, which the decisions below read from `pastAbeamLine` and not from
  `navPage.toFrom`. On a DME arc, where the angle is half the arc still to fly, the aircraft counts as past it with more than 180 degrees ahead.
- In OBS mode there is no sequencing (5-35); the waypoint alert is still computed, as for a waypoint without a turn
  (#147).
- Sequencing (not in OBS mode, GS > 2):
    - With `turnAnticipation` on and the waypoint not fly-over or duplicated, it takes the lead from `turnLead`
      (`SequencingGeometry.ts`, #404, checked in the KLN 89 trainer, 2026-10-20). The lead is r·tan(θ/2), where r is the
      radius at the planned bank (`plannedBank`): standard rate (`bankeAngleForStandardTurn(gs)`, `services/KLNNavmath.ts`), at
      most 25°, at most the turn angle and at least 3° (#615, checked in the KLN 89 trainer, 2026-12-26). It
      is capped at 60 s of ground speed (`LEAD_CAP_TIME`) and at half of the shorter of the inbound and the
      outbound leg (#612, checked in the KLN 89 trainer, 2026-12-26), so the circles of two turns between straight legs do not overlap (the second
      one's roll-in reaches into the first). A leg
      (`legLength`) is the distance between the waypoints, along the arc for a DME arc, and from where a Direct To
      was activated.
    - A turn of more than `MAX_ANTICIPATED_TURN_ANGLE` (175°, the course leaving the waypoint minus the course arriving
      at it, compared with a margin of 0.001° for the rounding of the courses) is not anticipated (#444, checked in the
      KLN 89 trainer, 2026-10-29: lead turns up to 175.00°, fly-overs from 175.26° on, also 0.72 NM inside a 176.1° turn).
      It gets no turn plan and is flown over as a waypoint without a turn (`tickWithoutTurn`): no turn at
      the lead or the abeam line, no sequencing at the inside bisector, the DTK on the inbound leg, the sequencing at
      the abeam line, and the 36 s alert of 4-9 although turn anticipation is on, however far from the leg.
    - The turn point is the lead plus the roll-in (`distanceToAchieveBankAngleChange`, the planned bank at 5 deg/s), measured
      along the track: the along-track distance to the waypoint (`alongTrackDistance`), which on course is the straight
      distance. The trainer adds no roll-in, so this is a deliberate departure: a 1 Hz calculation, autopilot lag, and
      SimVars that the display shares. Users reported overshoots before the roll-in was added. The sim flights of
      2026-11-02 ([sim-flight-record.md](sim-flight-record.md)) measured it with the Turbine Duke, whose default
      autopilot undershoots because it banks steeper than the planned turn, and kept it.
    - **The turn between a DME arc and a straight leg has a circle of its own** (4-8, 6-18; #605, checked in the KLN 89 trainer,
      2026-12-26), onto the arc and off it (`NavCalculator.arcTurnAt`, `SequencingGeometry.arcTurn`). It depends on the arc and
      the size of the turn alone, not on the ground speed or a leg's length: it touches the arc at the point 0.2 times the arc's
      length, at most 2.0 NM, from the waypoint on the bisector of the turn, moved radially onto the arc, and it touches the
      straight leg. For 10 NM, 60 degrees and a turn of 90 degrees its radius is 1.40 NM.
        - The bisector at which the waypoint is sequenced goes through the corner of this circle (`ArcTurn.corner`), where the
          arc's tangent at that point meets the straight leg, a little off the waypoint. A started turn keeps its own.
        - From the start of a turn onto the arc the DTK is the arc's tangent where the turn ends, and stays so until then
          (`TurnStackEntry.fixedDtk`), as the trainer shows it. Off the arc it is the next leg's, as in any turn.
        - The 175° count for the turn at the waypoint and for the one of the circle, which is a little larger in the direction of
          the arc (`ArcTurn.turnAngle`), whatever the ground speed.
        - A waypoint more than 0.1 NM off the arc's circle (#603) gets the turn of straight legs (the design's call): the circle is
          built from the arc and would miss the leg to it.
        - **It is used while the aircraft can fly it with 25° of bank** (the maintainer, 2026-12-26), about 212 kt in the
          example. A faster aircraft gets the turn of straight legs at the arc too, but the angle of the
          circle still decides whether it is anticipated. The real unit has no such limit.
        - **It has no roll-in** (the maintainer, 2026-12-26): the circle is wide, so an autopilot ends up inside it.
        - The default autopilot sees the whole turn as a track error and cuts well inside at low speed (the flight of 2026-12-26 in
          [sim-flight-record.md](sim-flight-record.md)); 6-18 warns of autopilots on an arc. The GPS SimVars carry the DTK the unit
          shows, never another one for the autopilot. Roll steering flies the circle precisely.
        - Two arcs in a row have today's turn of straight legs between them (the design's call: the trainer's rule was only read).
    - **The on-course state** (`NavState.onCourse`, #614, the program of the KLN 89 trainer, flown 2026-12-26;
      docs/superpowers/specs/2026-12-26-614-on-course-design.md of the repository root) decides whether a turn has a lead. It is one state for all legs,
      worked out at the end of every calculation (`NavCalculator.updateOnCourse`), in OBS mode too: gained with less than 1.0 NM
      of cross track, kept below 5.0 NM, both only with the track less than 60° from the course of the path the cross track belongs
      to (the leg, the OBS course, the tangent of the turn's circle, or for a turn of no size a right angle to the waypoint). No
      sequencing, Direct To, edit or jump resets it. A power-on does, so an aircraft that never came within 1.0 NM of its leg gets
      no anticipated turn. Without a track or a cross track it is kept.
    - **The turn plan** (`ActiveWaypoint.turnPlan`, `NavCalculator.updateTurnPlan`) is `AT_LEAD` while the unit is on course and above 50 kt (#611,
      the KLN 89 trainer, 2026-12-26), and otherwise `AT_ABEAM`. It is decided with the state of the calculation before: when a leg becomes active, after an edit of FPL 0, at the end of a
      turn, and at every tenth calculation (`TURN_PLAN_CHECK_PERIOD`, counted by `NavState.turnPlanCheckPhase` from the power-on on,
      whatever the leg), but not during a turn. So a change of the state acts up to ten calculations later. The size of the lead
      follows the ground speed in every calculation (the design's call).
    - **The limit of the cross track** (`NavCalculator.turnXtkLimit`): 4.0 NM, and 1.0 NM in Leg mode with the approach armed or active.
      A turn ends in the calculation after its XTK exceeds it, and when turn anticipation is switched off (`endTurnAtLimit`,
      `ActiveWaypoint.endTurn`): its waypoint is sequenced if it was not yet, and the next leg is flown. With more cross track to
      the leg where a turn would start none is started: the waypoint is sequenced there, at the lead without the roll-in, or at the
      abeam line. There is no other rule for an aircraft far from the leg.
    - On `AT_LEAD` the turn starts at the turn point along the track, whatever the cross track is by then, up to the limit above.
    - On `AT_ABEAM` it starts at the abeam line as the abeam turn, a turn of no size: one
      `TurnStackEntry` with `abeamTurnSign` set, whose XTK is that sign times the distance to the waypoint (FLY L for a
      left turn) and whose DTK is the next leg's. It does not end before its waypoint is sequenced. Roll steering steers on the next leg at
      once (`steerOnPathForDtk`). On the inside of the turn, where the bisector comes first, there is none (#624). This is the real unit's dogleg: it only
      happens when a waypoint is passed off course or at 50 kt and below, and a default autopilot coupled then steers back toward
      the waypoint until the turn ends.
    - When its waypoint is sequenced the abeam turn stays on the stack as its run-out (#406), which keeps the waypoint alert on. The
      DTK is the new leg's, and the XTK stays the distance to the old waypoint (#624, checked in the KLN 89 trainer, 2026-11-30 and
      2026-12-26). It ends (`NavCalculator.isPastEndOfRunOut`) once the aircraft is past the abeam line of the old waypoint on
      the new leg, the far end of a turn of no size, as the turn circle ends at its far end
      (checked in the KLN 89 trainer, 2026-10-27 and 2026-12-26: no track angle, cross track or time ends it), and where its XTK is that of the new
      leg. It also ends at the limit of the cross track. Any turn left over from a waypoint stands for the leg that was active when
      its waypoint was sequenced, so a later change of the active index drops it (`setActiveIdx`): the next waypoint's own turn
      replaces it, a sequencing of the next waypoint without a turn of its own drops it, and a Direct To clears it
      with the stack. Roll steering steers on the new leg.
    - A capped turn is flown on the tighter circle that is tangent to both legs at the lead (radius lead / tan(θ/2)). The
      aircraft cannot fly that circle at 25° of bank, so it lags it. An uncapped turn uses the circle of radius r.
    - At the start of the turn plan's turn it pushes two `TurnStackEntry`s: the pre-turn straight segment (the roll-in)
      and the turn circle.
    - A leg that becomes active inside the lead (a Direct To, a short leg) starts its turn at once and flies it. The
      waypoint is no longer skipped; the #76 skip is gone.
    - The pre-turn segment ends at its switch point: within the tick ahead, or once the distance to the point grows.
    - The turn circle carries the turn's bisector (`TurnStackEntry.turnBisector`). It ends once the aircraft is past its
      midpoint and past the circle's end point (the lead past the waypoint) along the next leg, within the tick ahead.
      Past the midpoint means on the next leg's side of the bisector, with the GPS track within 90° of the next leg.
    - The midpoint condition keeps a turn near 175°, the largest one anticipated (#444), from ending where it starts,
      where the start lies barely before the end point along the next leg. After that the aircraft moves away from the
      end point along the next leg until the turn is nearly complete.
    - The end-point condition keeps a lagging aircraft from ending the turn as it moves away from the end point at first.
    - The turn is pushed once per active waypoint: pushing it (`ActiveWaypoint.startOwnTurn`) sets `ownTurnStarted`, and
      a turn that ended while its waypoint is still active is not started again (#375).
    - The waypoint's own turn supersedes a turn left over from the previous waypoint: at its turn point (by the plan) it
      replaces whatever is still on the stack. A leg shorter than the previous turn's lead plus this turn point otherwise
      delayed the turn, and the bisector sequencing it arms, until the previous circle ended (the final review of
      2026-10-21; no trainer evidence).
    - It sequences when the aircraft is past the bisector of the turn (`bisectorSide >= 0`), on every plan
      (#375, checked in the KLN 89 trainer, 2026-10-20; the plan no longer arms it, #443). On course that is the middle
      of the turn; for a big turn it lies well before the waypoint. It is a state, not a crossing, so an aircraft already
      past the line sequences at once. On the inside of a turn that can be before the turn point and before the abeam
      line, with no turn started and no alert (checked in the KLN 89 trainer, 2026-10-29, I3'a, I3'b and I3'c); with a lead on
      course, and on the outside, the turn starts before the bisector is reached. Turns above 175° never reach this test, since
      they are flown over (#444). It does not read the waypoint alert, so a turn still on the stack from the previous
      waypoint cannot sequence the next one. Since a turn ends only past the bisector, a turn's normal end comes in or
      after the calculation that sequences its waypoint.
    - **It does not count while the turn onto the active leg is still flown** (#621, the KLN 89 trainer, 2026-12-26): the real unit does not
      look at the next waypoint before a turn has ended. Without that rule a long arc joined by a sharp turn was skipped. It still is where
      no turn is flown: off course on the inside of the turn, as in the trainer, and without turn anticipation (below). The start of the
      waypoint's own turn may still replace that turn (above).
    - **On a DME arc's leg the bisector counts only while the track also crosses it forward by more than 5 degrees**
      (`crossesBisectorForward`, #591; the program of the KLN 89 trainer, 2026-12-15). The bisector is a straight line
      that meets the arc's circle a second time, 180 degrees less the turn before the end fix for a turn toward the VOR:
      with more of the arc ahead the aircraft is past the line, but flies back toward it. A track that does not cross
      the line forward keeps the end fix active. A
      Direct To to the end fix is a straight leg, for which the side alone counts.
      **Before the start of the arc, with more than 180 degrees to its end fix,** neither the turn at the end fix nor its
      sequencing comes, although the along-track distance is negative there (`isBeforeStartOfArc`: off the arc and nearer
      to its start than to its end along the circle; the design's call). The aircraft flies on to the arc, and past the end
      fix nothing changes. The abeam turn at the end fix also needs the end fix reached along the arc, within the distance
      of one calculation, because off the circle the aircraft counts as past the abeam line from slightly less than 180 degrees ahead on.
      **With more than 180 degrees of the arc ahead the end fix is sequenced at once,** before any turn starts
      (`moreThanHalfCircleAhead`: between the arc's ends and more than half the circle before its end; not at the MAP), as without turn anticipation, where the abeam line does it. This is a limit of the real unit and not
      a bug (the maintainer, #590): it cannot fly such an arc and drops its end fix within seconds (the KLN 89 trainer,
      2026-12-15).
- Without turn anticipation it sequences past the abeam line or past the bisector, which on the inside of a turn comes first (#616, the KLN 89 trainer,
  2026-12-26; on an arc with the forward crossing of #591, the line through the corner of the turn there). A turn of more than 175° (#444)
  and a fly-over are sequenced at the abeam line alone, with turn anticipation on or off, and so is a Direct To with it off.
  **A limit of the real unit:** with turn anticipation off no turn holds the bisector back (#621), so an arc of about 150° and more joined by a
  turn of 90° is dropped a second after it became active, also exactly on course, as the KLN 89 trainer does (2026-12-26).
- **The MAP is never auto-sequenced.**
- Waypoint alert thresholds: on the turn plan `WPT_ALERT_WITH_TURN_ANTI` (15 s) plus a third of the turn's bank in
  seconds (18.1 s at 60 kt, 21.1 s at 120 kt, 23.3 s from about 170 kt on; #613, checked in the KLN 89 trainer, 2026-12-26: the bank
  its circle needs at the closure, at most 25°, also a circle at a DME arc) before the turn point, the roll-in included, at the
  along-track closure rate, or once inside the turn point, and not with the plan (#438, checked in the KLN 89 trainer,
  2026-10-29), while the aircraft is TO the waypoint (so it ends past the MAP, where no turn is started). It is a
  condition of each calculation, so a #408 edit that moves the turn point farther away pauses it. On the abeam
  plan 15 s before the abeam line at the along-track closure rate, none with the plan
  (checked in the KLN 89 trainer, 2026-10-20). With more cross track than the limit both take 36 s in place of the 15 s (#614,
  `NavCalculator.alertTime`); on the inside of a turn the bisector normally sequences first. The alert before the abeam line holds only before that line, so it ends past the MAP, where nothing is sequenced and no
  turn is started. All stay on while a turn is on the stack, so the alert ends at the end of the turn in use: past the
  turn circle's end point, or after an abeam turn at the end of its run-out, past the old waypoint's abeam line on the
  new leg (#406). Before a waypoint without a turn, at the closure along the leg or in OBS mode along the
  OBS course (#622, the KLN 89 trainer, 2026-12-26), 15 s with turn anticipation
  on (`WPT_ALERT_WITH_TURN_ANTI`, #372, measured in the KLN 89 trainer) or 36 s with it off or beyond the limit
  (`WPT_ALERT_WITHOUT_TURN_ANTI`). A turn of more than 175° flown over takes the 36 s with turn anticipation on too
  (#444, checked in the KLN 89 trainer, 2026-10-29: 36 to 39 s before the waypoint), and so does a fly-over (#613, checked
  2026-12-26; as the last waypoint too, the design's call), but not in OBS mode, which has 15 s for every waypoint. The alert of a waypoint without a
  turn ends once the waypoint is behind (past the abeam line), unless a turn is still being flown. In the first calculation of every leg, after a sequencing without
  a turn or at the end of the turn onto it, the alert is off, also where the next one is already due (`NavCalculator.legStarted`, #623, checked in
  the KLN 89 trainer, 2026-12-28). So it is when the next turn starts in the calculation in which the turn onto the leg ends. Where the
  roll-in of the next turn begins before that, the leg is never flown by itself and there is no such pause (the design's call: the trainer has no roll-in).
- At the end of the tick, after the sequencing, it publishes `navPage.steeringPath`, the path roll steering follows: the one the XTK is
  measured to (#702), so the leg path without a turn (also the OBS leg, an arc's circle and, past a final leg without length, the leg
  before it), the inbound leg in the roll-in, and then the turn's circle. Two exceptions are the next leg (`pathForDtk`): an abeam turn, and a
  turn once the aircraft was farther from its circle than its radius (`TurnStackEntry.steerOnPathForDtk`, kept until the entry pops). Null
  where XTK is null (#373, #100).
- With it goes `navPage.steeringTurn` (#702), the anticipated turn ahead or being flown: its radius and direction, the way to its start, the
  lead without our roll-in, and on its circle the way to its end. While a turn is flown it is that one, also when the next waypoint's is near.
  Null without an anticipated turn and in the two exceptions above.
- The bank limit `MAX_BANK_ANGLE = 25` and `HOURS_TO_SECONDS` live in `services/KLNNavmath.ts`, which this file
  imports; that module must not import `NavCalculator` back.

**`ModeController`** (`services/ModeController.ts`, manual 5-36):

- Modes are `NavMode {ENR_LEG, ENR_OBS, ARM_LEG, ARM_OBS, APR_LEG}`, stored in `navPage.navmode`. Every change goes
  through `setMode`, which also gives the CDI scale the mode's step.
- **The CDI scale** is the core's `CdiScale` (`data/navdata/CdiScale.ts`), held as `navPage.cdiScale`; `navPage.xtkScale`
  reads the scale in use. It has the rules of the KLN 89 trainer (2026-12-29; the design
  `docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md`, section 5), and `ModeController` tells it only the
  widest scale the mode allows (`setUnitStep`): 5 en route and in the self-test, in ARM 1 within 30 NM of the approach's
  airport and 5 beyond, 0.3 in APR.
    - When that step changes, by a key or in a calculation, the scale ramps in a straight line from the scale in use to
      the new step in 30 s, in either direction. It stays when the step the pilot chose is the new one already, or
      tighter than both the old and the new one.
    - In APR it is 0.30 + 0.35 x the direct distance to the active FAF, at most 5, and 0.30 without one (`updateLaw`, in
      every calculation). At the activation a wider scale goes to that law in a straight line in 5 s.
    - The changes move on in the fast tick, ten times a second (`advance`, called by `FastNavigation`, #643), also behind a step the pilot has
      set meanwhile and holds, and behind a NAV flag. The law follows in each calculation.
    - The knob on the scale field (`click`, #660) sets the chosen step or a tighter one at once. A click to a wider one goes
      back to the change under way, and without a change sets it, but nothing wider than the mode allows. So in ARM beyond
      30 NM the pilot can choose 5 again after leaving it: the KLN 89 trainer's program allows it (read, 2026-12-29, not
      flown), and the note of 5-38 forbids only a scale less sensitive than the one the unit has chosen, which is 5 there.
    - The field shows `cdiScale.shown`: the scale in use, latched at the end of `tick` and at a click.
- Auto-arm happens within 30 NM of the approach airport (the `parentFacility` of the first APP leg). A press while armed
  disarms: the first APP leg is kept in `navPage.approachDisarmedLeg`, and the auto-arm skips that approach until the next press,
  or until the legs are another object (the approach was removed, replaced or loaded again). A power-up clears it.
- ARM becomes APR when the FAF is active (or the IAF copy of a fix that is IAF and FAF, `ActiveWaypoint.getActiveFafLeg()`)
  and is a leg of FPL 0 (#670: a Direct To can stay on the FAF of a removed approach, which `getActiveFafLeg` does not
  return, so ARM GPS APPROACH does not ask for it either; without an active leg in FPL 0 there is no MAP ahead), within 2 NM, the MAP is ahead, the track is within 110 deg of FAF to MAP and the integrity gate below passes. APR
  goes back to ARM at a GPS APR press, a Direct To and OBS, and when no MAP lies ahead (#671), to ENR when the approach is
  gone.
- **APR belongs to one approach** (#670): `setMode` keeps the leg of the MAP in `navPage.approachActiveLeg` while the mode
  lasts. When FPL 0 no longer holds it, the unit goes to ENR, and the next calculation arms it within 30 NM of the new
  airport (the KLN 89 trainer, 2026-12-29, which flew the load of another approach). The same approach loaded again
  counts as another one, since its legs are new objects: that is our inference, not flown. Past the FAF such a load
  leaves the unit in ARM. Making room in a full FPL 0 leaves the approach whole (#740), so APR stays.
- **The ACTV integrity gate** (`ModeController.checkApproachIntegrity`, #453, 6-3, 6-20): ACTV also needs RAIM available
  now for the approach limit of 0.3 NM and predicted available at the FAF and at the MAP for their ETAs (`predictRaim`
  on `gps.raimPrediction`, with the altitude row when the unit has an altitude input, as the live solution and STA 5
  do). Below 1 kt there is no ETA and both predictions are for the present time. A refusal sets
  `navPage.aprIntegrityInhibit` (the persistent `AprModeInhibitedMessage`) and keeps ARM; while the gate keeps checking,
  it checks again every `APR_INTEGRITY_RETRY` (10 s, our own choice). The inhibit clears with ACTV, when the unit
  leaves ARM, or when the gate stops checking (the FAF no longer active, or more than 2 NM from it).
- **The integrity flag** (`navPage.integrityFlag`, #453, B-1, B-3, 6-20): set in APR when the fix is lost, or when RAIM
  for 0.3 NM has been unavailable for `APR_RAIM_FLAG_DELAY` (2 minutes of GPS time, our own call). `NavCalculator`
  treats it as it treats a lost fix: the navigation is flagged (`setFlag`, no XTK), but the position stays valid, so
  `isValid()` does not change, and `L:KLN90B_IntegrityWarn` follows the fix and RAIM, not this flag. It stays until the
  mode leaves APR, even when the fix or RAIM comes back; a GPS APR press leaves APR for ARM, which brings the navigation
  back for the missed approach. The persistent `PressGpsAprMessage` (`PRESS GPS APR FOR NAV`) follows the flag.
- `armApproachPressed()` is triggered from MainPage on `EVT_APPR_ARM`.
- **OBS mode is implemented as a direct-to from a synthetic user facility (`ICAO.value("U","XX",...)`) 1000 NM away on
  the reciprocal of the OBS** (`setObsTrue`). The course is held true in `navPage.obsTrue` (#425); `setObs` takes a
  magnetic course (the indicator, the knob) and converts it with the OBS variation in use at that moment. Both skip an
  unchanged course unless `force` is set (entering OBS, a Direct To and ACTIVATE force it). A course set on the unit
  goes through `setObsTrueOnUnit` (a Direct To or ACTIVATE in OBS, the course chosen on entering OBS) or `setObsOnUnit`
  (MOD 2, NAV 3, Super NAV 5), which also write the magnetic course to the outputs at once: the aircraft gets it without
  waiting for the next tick, and a driven indicator turned since the last output is overwritten instead of being read
  back over the course at the next tick. With a readable indicator the unit cannot drive
  (`ModeController.isObsReadFromIndicator`), the indicator's course is the input (5-37): a Direct To or ACTIVATE in OBS
  lays the indicator's course through the new waypoint with `setObs(…, true)` and writes no output, and the Direct To
  shows the direct course, converted with `trueToObsMag`, only in the `d› CRS` status-line message (#435). A knob
  click (`stepObs`) sets the course shown ± 1 as a whole magnetic degree. The unforced guard in `setObsTrue` (the true
  course unchanged) is the first protection against laying an
  unchanged course again. The indicator is read in `tick`: its course is taken only when it differs from `getObsMag()`
  and, with a driven indicator, from the course last sent (`sensors.out.obsOut`), because a driven indicator still
  shows the old number for one tick after the variation in use changed without a course set on the unit (a SET 2
  entry, the edge of the coverage area). A driven indicator also holds whole degrees only (the sim keeps the course
  sent, rounded half up), so its read-back of the course last sent as a whole degree
  (`normalizeHeading(Math.round(obsOut))`, with 360 and 000 the same course) is the unit's own course as well, not a
  turn (#427). Both comparisons allow
  `OBS_SAME_COURSE_EPSILON` (1e-6°), so that the round-trip of a magnetic course to true and back does not count as a
  turn of the indicator (#122, #261, #425).
- **`ActiveWaypoint` does not know the mode**, and in OBS mode every active waypoint is a Direct To (`setObsTrue`), so
  the callers that change the active leg keep OBS mode consistent:
    - `DirectToPage` cancels a Direct To (D->, CLR, ENT) only in LEG mode; in OBS mode the cancel changes nothing (#496).
    - When `NavCalculator.updateActiveLeg` activates FPL 0 in OBS mode (OBS without an active waypoint, the external
      switch at a power-on), it lays the course through `ModeController.layObsCourseOnActiveLeg`, the same choice as on
      entering OBS: the read indicator's course, otherwise the leg's course at the waypoint (#537).
    - **Whatever replaces FPL 0 calls `ModeController.onFpl0Replaced` right after the load**: USE? and USE? INVRT?
      (`FplPage`) and a route synced from the EFB (`KlnEfbLoader`, not a cleared route). In LEG mode it drops a Direct
      To and activates the leg of the new FPL 0 nearest the aircraft; in OBS mode it does nothing (#503). A new caller
      that replaces FPL 0 must call it too.
- Status-line feedback: `NO APPROACH`, `NO ACTV WPT`.

**Roll steering** (#702; the design `docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md`, section 7) is the law and the limiter of
the KLN 89 trainer's program (read and flown, 2026-12-29, `docs/kln89-trainer-data/2026-12-29/report-roll-steering.md`, both in the repository
root). No output of the KLN 89 uses them; that the KLN 90B has the same is an inference that fits the KA 90 installation manual (3-73). It replaces the
law of 2026-10-19 and has three parts:

- **`RollSteeringController`** (1 Hz, after `NavCalculator`) works out the wanted bank and `GPS COURSE TO STEER` from `navPage.steeringPath` and
  `navPage.steeringTurn`.
- **`RollSteeringLaw.ts`** holds the law as pure functions, right positive. `wantedBank`: `a = -2 w vx - w² x`, `bank = atan(a / g)`, at most 25 degrees, with
  a period of 200 s.
    - On course (`navPage.onCourse`) it adds `V² / R` of the turn or the DME arc. The bank of a turn is on from a third of the bank in seconds before the turn's
      lead to as long before its end, to make up for the limiter, and is judged anew in every calculation. An arc's counts for the whole leg.
    - Off course the cross track counts so far that the intercept is 45 degrees.
    - Off course with the track more than 90 degrees off the course it is 25 degrees the shorter way. This counts off course only, by a deliberate decision of
      the maintainer (2026-12-30) to follow the trainer's program to the letter, and must not be "fixed". It shows where the unit steers on the next leg
      and that leg lies behind: the state can say on course there, because it belongs to the path of the XTK, the inbound leg in the roll-in or the turn at the
      waypoint in a turn of no size. The unit then banks gently at first (6 to 13 degrees for about 23 s in S10 of `rollSteering.test.ts`), and with up to 25
      degrees once the state is off course. It can go the long way round (S10); at higher speeds and in most turns of no size it still goes the short way.
    - `vx` comes from the track of the calculation before and what the heading has turned since (`navPage.steeringMemory`), so a steady drift
      angle cancels.
- **`RollCommandLimiter`** (10 Hz, `RollCommandTick` in the fast list) moves the command toward the wanted bank by 1 or 2 degrees a second, with at most
  1.5 degrees a second in a second, and writes `L:KLN90B_RollCommand`. Its state is in `NavPageState`.

When there is no command:

- Without a heading input (`Input.HeadingInput`, also switched by `L:KLN90B_HeadingInput`, 2-69, #143), without a path (#373) or while the navigation is
  flagged the command is 0 at once, also in the self-test without the input, and starts again from 0. So it does after a power cycle and a hot swap.
- At 30 kt and less (2-70) the wanted bank is 0 and the command runs there.
- In a paused sim, where the receiver holds the position (`navPage.isPositionHeld`), the command is held.
- The self-test sends its pattern (2-70) from the calculation, outside the limiter.

`GPS COURSE TO STEER` is the track at which the law wants no bank, at most 45 degrees off the course, and off course with the track more than 90 degrees off
it the course itself; only with `writeGPSSimVars`, and 0 without a
command. The maintainer held it at 0 in the sim on 2026-10-19 and the default autopilot still tracked the flight plan, so the sim's autopilot does
not read it; the DTK goes to `GPS WP DESIRED TRACK`.

**`Vnav`** (`services/Vnav.ts`): NAV 4 advisory VNAV with the state machine `Inactive/Armed/Active`. It uses
`navPage.nav4*` fields and has no sim output. Bringing the cursor onto ANGLE starts it from Inactive (a cursor
resting there does not), and only on an angle that ANGLE shows as 0.1 to 9.9 (#73, #501; a computed angle beyond that shows dashes); an angle entered on ANGLE re-arms it
(`setAngle`, #418). When the path reaches SEL or a programmed VNAV waypoint stops being valid, it resets the NAV 4
inputs as the KLN 89 does: angle, offset and waypoint cleared, FR set to SEL (#73). While the navigation is flagged
(`distToActive` null: a lost fix or the APR integrity flag) it holds its state and inputs, shows dashes for the time and
the advisory altitude, and goes on along its path when the position returns (#514).

**`VnavAlert`** (`services/VnavAlert.ts`, #517): a calculation tickable after `Vnav` that posts VNV ALERT as a one-time
message when `Vnav` is `Armed` and the time to the start is 90 s or less (5-8, B-4). It falls due once per arming
(`navPage.vnavAlertDone`, cleared while `Vnav` is `Inactive`, so a new angle on an armed VNAV brings no new alert, #418). If
NAV 4 is on screen at that moment nothing is posted; otherwise the message stays until it is read, whatever pages are
browsed afterwards. A flagged navigation (null time) posts nothing and does not use up the arming (#514).

**`KLNMagvar`** (`klncore/src/data/navdata/KLNMagvar.ts`, with `MagvarCoverage.ts`, in the core since the KLN 89's
session 4): it takes a function that gives the position and a `MagvarState`, the pilot's variation and the waypoint of
an OBS mode. `KLN90BCore` builds both over the sensors' GPS position and `memory.navPage` (`userMagvar`, and the
active waypoint while `navmode` is an OBS mode).

- Uses `MagVar.get(coords)` between 74°N and 60°S (5-44). Outside that band it uses the pilot-entered
  `navPage.userMagvar`, which resets to 0 when re-entering coverage. In OBS mode the active waypoint must lie inside
  the band too (5-44, #190): otherwise the variation counts as invalid, and `getMagvarForObs` references the OBS course
  to true north (or the variation entered on SET 2), also for an active VOR.
- In OBS mode with a valid variation the OBS course is measured at the active waypoint and uses the variation there
  (5-35, 5-37, #371): `getMagvarForObs` returns `KLNMagvar.getReferenceMagvar` of the waypoint, a VOR's published
  variation or the model at the position of any other waypoint. The NAV 1 family of displays (NAV 1, Super NAV 1,
  NAV 3, the Super NAV 5 BRG, RAD and TK fields and the track-up value of the map) takes the bearing and the track
  from `ModeController.getBearingToActiveMag` and `getTrackMag`: in OBS mode the bearing at the waypoint
  (`navPage.bearingAtActive`, from `courseAtWaypoint`) and the track, both with the variation of the waypoint; in LEG
  mode the bearing at the aircraft and the track with the variation at the aircraft. The outputs to the aircraft keep
  the frame of the aircraft in both modes: `L:KLN90B_GPS_WP_BEARING`, `GPS WP BEARING`, `GPS GROUND MAGNETIC TRACK` and
  `GPS MAGVAR` use the variation at the aircraft, `GPS WP DESIRED TRACK` is the DTK or the true OBS course
  (`getDtkOrObsTrue`) with the variation at the aircraft, and `GPS WP TRACK ANGLE ERROR` is computed in true
  (`NavCalculator.setOutput`, `SensorsOut.setDesiredTrack`). Only the OBS course sent to the indicator
  (`K:VOR1_SET`/`K:VOR2_SET` and `GPS OBS VALUE`, `SensorsOut.setObs`) is the magnetic course the unit shows, with the
  OBS variation.
- Convention: DTK, bearings and the OBS course (`navPage.obsTrue`) are stored **true**. The magnetic OBS course is
  derived, never stored: `ModeController.getObsMag()` converts the true course with the OBS variation in use now
  (`getMagvarForObs`), so an ACTIVATE to a waypoint with another variation or a changed variation keeps the line and
  changes the number shown (checked in the KLN 89 trainer, 2026-10-25, #425). Every display of the OBS course, the
  `CRS` message and the output to the indicator use it, and `getDtkOrObsMagnetic()` returns it in OBS mode. A knob
  click steps the course shown. The names say which values are magnetic.

**SID/STAR/approaches** (`klncore/src/data/navdata/SidStar.ts`, in the core since the KLN 89's session 18; the names
in `data/navdata/ProcedureTexts.ts`):

- `new SidStar(facilityLoader, gps, names)`: the core's receiver (`NavGps`, `sensors.in.gps`), from which it
  recalculates an arc's entry, and the unit's `ProcedureNames`, `KLN90B_PROCEDURE_NAMES`, which give the header name
  of an approach and of a SID or STAR (the `displayName` of the converted legs). `SidStar.ts` holds no unit text.
- Converts SDK procedures into KLN legs. It keeps the IAF/FAF/MAP/MAHP and the last leg, drops step-downs, merges
  consecutive AF arcs around one navaid and radius (within 0.1 NM) and computes `ArcData` (VOR, radials, entry point,
  `GeoCircle`). Two arcs of different radius stay two arcs (#131): the first arc's end fix stays in the list, and the
  second arc starts at it when it lies on the second circle too, otherwise at a generated waypoint at its published
  beginning. An IAF on an arc that continues around the same navaid and radius is dropped like a step-down, and the
  arc's start carries the IAF (#382, 6-16, 6-17).
- **The start of a DME arc** (6-16, 6-17; the KLN 89 trainer, 2026-12-15, `docs/kln89-trainer-record.md` of the
  repository, #603). The waypoint in front of the arc is its start fix when it lies on the arc's circle, within 0.3 NM;
  one farther off stays a waypoint of its own, and the arc gets a generated start at its published beginning. An arc
  that begins an approach or a STAR is *movable* (`ArcData.movable`): loaded with the aircraft inside the arc's radials
  it starts at a generated entry on the present radial, outside them, or on the start fix's own radial, at the published
  start fix, with its name, and MOVE ? may move either. Every other arc, in a SID or behind another waypoint, starts at
  its published start fix, or at the generated start when it has none on its circle, and is not movable.
  **The entry is computed twice** (#666; the KLN 89 trainer, 2027-01-01): by the conversion for the list of the waypoints,
  which keeps what it showed, and again from the position of the load, after every question
  (`enterArcFromPresentPosition`, called by `loadNow` of APT 7 and APT 8). If the radial has left the arc since, the
  published start (`ArcData.publishedStart`) is put back, and the other way round.
  The property is set at the load, and no later edit of FPL 0 changes it. **The arc's radials** (`beginRadial`,
  `endRadial`) are those of its two fixes, not the published ones, which differ from them by rounding and by the VOR's
  variation: an entry between a published radial and its fix would be off the arc, and the maps would draw nearly the
  whole circle. Only an arc without a start fix begins at its published radial. A published start fix can lie slightly
  off the circle, so courses and maps take `ArcData.entryPoint`, the entry on the circle. NAV 5 and Super NAV 5
  draw the arc solid from there and dashed from the published beginning (`beginPoint`) to it when the two differ, so not
  while the published start is the entry.
- **The fixes of an arc in FPL 0** (#603, the same trainer check). CLR on a movable start asks MOVE ?, or answers
  `NO INTRCEPT` at once when the aircraft is not in motion (`canMoveArcEntry`: above 30 kt, with a track); on every
  other start fix and on every end fix it answers `INVALID DEL` (`isArcFix`), as on an approach waypoint, so CLR
  never takes an arc apart. Nothing goes between the two (`mayAddWaypointBefore`, `INVALID ADD`, #511).
  Their rows have a blank after the number, where the other rows of a SID or STAR have `.`. Super NAV 5's scan window
  offers MOVE ? for the same waypoint by the same speed rule; on any other fix of an arc its CLR is the page's.
- The sim sets no MAHP flag, so the MAHP is derived: the hold (HA, HF or HM) that ends the missed approach gets the
  flag on the conversion's copy of the leg (#220). A missed approach that ends otherwise has none.
- A generated arc entry is a terminal intersection (6-5): an `IntersectionFacility` of type `W` that carries the
  procedure's airport in its ICAO. It is generated and held by the leg and the flight plan only, in no database and not
  in `KLNFacilityRepository`, so no lookup finds it and `TemporaryWaypointDeleter` has nothing to delete. It is
  recalculated from the current position (`recalculateArcEntryData`). `ArcData.entryTerminal` gives its ACT letter: the
  entry takes the letter of the start fix or IAF it replaces (`T` after a coded terminal fix, `I` after an en-route one,
  `T` when it replaces none), as the KLN 89 trainer shows (#542); a start fix that stays has its own. MOVE ? on the
  entry (6-17, Super NAV 5 and FPL 0) goes through the core's `moveArcEntry`
  (`klncore/src/data/flightplan/ArcEntryMove.ts`, moved from `services/FlightplanUtils.ts` in the KLN 89's session 19b),
  which stores the new entry with `Flightplan.setArcEntry` so that the `kln90b` flight planner follows (#134, #419),
  then tells `ActiveWaypoint.onArcEntryMoved` which leg moved, and returns `moved`, `noIntercept` or `gone` (the leg no
  longer a movable entry); its two callers, `FlightplanList.tsx` and `SuperNav5DirectToSelector.tsx`, publish
  `NO INTRCEPT` on `noIntercept`, which it also returns when the aircraft has
  slowed down to 30 kt since the question. The end fix of an arc with more than 180 degrees ahead is sequenced at once,
  with turn anticipation on or off, a limit of the real unit (#590,
  `klncore/test/unit/data/navdata/NavCalculatorArc.test.ts`); with it on the bisector counts on an arc only while
  the aircraft crosses it forward (#591, `NavCalculator` above).
- `isProcedureRecognized` filters out RNAV procedures as the real unit does.
- Approach names are formatted as `R/V/N + rwy + suffix + -IDENT` (`formatApproachName`, `formatApproachListName` of
  `ProcedureTexts.ts`).
- Fix suffix glyphs are Latin-1 chars that map to custom font glyphs: IAF `à`, FAF `á`, MAP `ã`, MAHP `â`
  (`getWptSuffix` of `ProcedureTexts.ts`).

**Alerts:**

- `AirspaceAlert` (3-39; in the core, `klncore/src/data/navdata/AirspaceAlert.ts`) takes its texts from
  `AirspaceAlertTexts.ts` and searches every 10 s. It opens its boundary session itself
  (`NearestBoundarySearchSession`) and builds the boundaries of an answer in the SDK's `ThrottledTaskQueueProcess`, at
  most 0.5 ms of a frame (`buildBoundaries` of the core's `BoundaryBuilder.ts`): a facility the SUA rules drop is never built, and each kept one takes
  three tasks, its LOD boundary from the shared `DefaultLodBoundaryCache`, its area key and its rings, so that the check
  after the answer finds them built; that check groups in the frame after the last task and judges in the next one, with
  the circle's moment of #574 copied in the first (#583, after the benchmark of session 17 of the KLN 89, whose numbers
  are in the KLN 89's roadmap, block 17). It applies the core's SUA rules (`klncore/src/data/navdata/SuaRules.ts`, #582)
  itself, the KLN 89's SUA pages' too: the search asks for Class A to E and the restrictive types (`SUA_SEARCH_FILTER`)
  and keeps a boundary only when `suaTypeOf` gives it a type, so a TMA or CTA,
  which the sim files as a Class A to E with the word in its name, counts (3-39), and a plain Class A, D or E does not.
  It searches only the circle of the next 10 minutes (`alertSearchCircle`: centered halfway along the 10-minute track,
  radius half of it plus the 2 NM plus 10 s of flight, never below 5 NM) with the cap `ALERT_SEARCH_CAP` of 5000,
  because the sim fills a capped search in no order of distance (#570). The sim hands a search's answer over in one
  piece and the frame stalls in proportion to its size, and only a session's first answer is large, so the circle grows
  in steps (#583,
  `stepSearchCircle`): a search's radius is at most the previous search's plus `STEP_RADIUS_NM` (5 NM), counted from 0
  at the session's first search (the first tick with a valid position) and after a move of more than `JUMP_NM` (10 NM)
  since the last search; a step's center lies on the way to the full circle's by the fraction of its radius. While the
  circle grows the alert searches every `STEP_PERIOD_MS` (2 s), once full every 10 s, and a fall of the groundspeed
  shrinks it to the full circle at once. The alert decides on what has been found so far. A Class B,
  C, TMA or CTA with an unlimited ceiling or one stored MSL above FL195 (Europe's en-route blocks, `hasTerminalCeiling`,
  #571) has no type and is skipped, here and in `AirspacesAlongRoute`; a ceiling stored above ground or of an unknown
  type stays. It is
  inhibited in ARM/APR modes and posts `AirspaceAlertMessage` / `InsideAirspaceMessage`. It warns when the 10-minute
  projection of the track meets the area or the area is within 2 NM (`ALERT_DISTANCE_NM`, 3-40, B-1, #189), with the
  vertical check applied to both. Both are tested against the position, track and groundspeed the last circle was built
  for, at the circle's answer and at every answer for one of its areas until the next circle (#574): the circle covers that
  projection, while a turn during the sim's answer could swing the present one onto an area it does not hold. Whether
  the aircraft is inside is tested at the present position, which the circle always holds, so an area the aircraft is
  laterally inside gets no alert that the next tick would end. The sim holds most areas two or three times, as
  boundaries with other names and ids (#410), and a Class B or C area as several sectors with the same name and type
  (#523). In the MSFS 2024 navdata the
  copies also differ slightly (#548, sim check 2026-11-28): other vector counts, boxes about 0.001 degrees apart and
  limits a foot apart (a MOA with ceilings of 3999 and 4000 ft, one copy with another floor altitude type). So two
  boundaries are copies (`areCopies`) when they have the same type, floors and ceilings each within 50 ft (the altitude
  types ignored) and bounding boxes within 0.01 degrees on each edge. The alert works on areas
  (`groupAreasWithBoundaries` over the held boundaries, `AirspaceAreas.copies()`): a union-find over every held copy joins the copies
  of each sector and sectors with the same key of `SUA_SECTOR_KEY` whose bounding boxes are within 10 NM of each other:
  a Class B or C by its type and non-empty name, a TMA or CTA by the word and the words before it, whatever class each
  sector is filed under (#582) (`SECTOR_JOIN_DISTANCE_NM`: generic names such as AIRSPACE CLASS C occur at unrelated
  airports, while an area's sectors touch). The Seattle sectors, each held as `ANM WA B SEATTLE (N)`, `SEATTLE AREA N`
  and `SEATTLE`, are joined through their copies named SEATTLE; Spokane and Fairchild AFB, adjacent Class C areas with
  their own names, stay two. The union-find chains the copy relation, so distinct areas of one type with limits within
  50 ft whose box edges step by 0.01 degrees or less from one to the next would merge; the real sectors of one area have
  clearly different boxes. Copies are compared only within one type and a 0.01-degree bucket of the top edge, and
  sectors only within one type and name, so the cost stays near-linear (about 0.1 ms in Node for 300 boundaries; the
  `airspaceAreaKey` of a facility is built once, on first sight). An `AirspaceArea` has a key, the shortest name over
  all its copies (ties by the lowest id), its type and one copy per sector: the one with the most vectors (ties by the
  lowest id), whose outline and limits the checks use, because the shortest-named copy is often the coarsest outline
  (SEATTLE 15 vectors against 35 and 37, #548). The search session's per-id
  bookkeeping stays. The warned and entered areas are remembered by the area's key, so a change of the shown copy posts
  no second message. Any other area is keyed by the smallest `airspaceAreaKey` over its copies: it stays while the same
  copies are held, and changes (posting the message again) only when the copy with the smallest key leaves the search
  alone or a copy with a smaller one enters; copies have nearly the same box, so the search finds and drops them
  together. A Class B or C area is keyed by its type and its shortest name (ties by the smallest), so a sector entering
  or leaving the alert's search keeps the area's messages; the longer names differ per sector (#548). Two unrelated
  areas of that type and name in one search also take the smallest copy key of their copies. On every check the alert hands each open message the current area of
  its key, so a sector that joined the search since the message was posted counts. An area is inside, met by the track or
  within 2 NM when any of its sectors is (`isInsideArea`, `intersectsArea`, `distanceToAreaNm`). Vertically it is the
  core's `verticalPosition` with the buffer of SET 8, in whole feet with a floor stored MSL at or below 0 ft as the
  surface (the rule of `SuaRules.ts`, which says why). A Class B, C, TMA or CTA area is one cylinder below the highest
  ceiling of its sectors (3-40, `highestCeilingFt`), which the message shows; any other area has one sector and keeps
  its own floor and ceiling. The circle holds only the sectors near the aircraft, so the rest of
  each such area comes from a second search (#573), which the core's `AreaCompletion`
  (`klncore/src/data/navdata/AreaCompletion.ts`, #699) owns, on a session of its own. The alert is its user, in the
  KLN 90B the only one: at every check it hands over the areas its circle holds (`request`) and gets each back with every
  sector known so far and whether it is whole, and it checks again at every answer for one of them (`onAreaProgress`). It
  judges nothing while it is off, inhibited or without a position, also when an answer comes then, which another user may have
  asked for; its next circle does once it is back. An area is searched for as long as the circle holds it, and not while the alert is off, inhibited or without a position:
  centered on the box of the first sector found, for the area's classes only (Class B, Class C, or Class A to E for a
  TMA or CTA), its radius growing by `STEP_RADIUS_NM` per step from 5 NM as the circle's does (#583), until it holds 10 NM
  (`SECTOR_JOIN_DISTANCE_NM`) and a margin of 1 NM around every sector's box found so far. What it finds joins the area by
  the grouping's rules. The completion knows an area by its boundaries, not by its key, so a key that changes does not start
  the search again, and two parts of one area in the circle, whose joining sector lies outside it, are the same area to it:
  the alert takes the first of them only (`heldArea`), so that the area has one message. No circle is larger than 200 NM (`MAX_AREA_RADIUS_NM`), and an area whose search has reached that
  counts as whole: the sim holds `MADRID CTA` as one sector over all of Spain, for which the search would run to 420 NM
  (#699). One search at a time: the circle's own search runs through the completion's gate (`search`), so none starts while
  another waits for its answer, and the completion ticks right after the alert and takes one step in a tick in which no
  search waits, so the circle's goes first. A failed step is reported through the completion's tick and searched again in
  the next one. Such an area is judged, and its messages posted, only once it is whole, so that its ceiling and whether the
  aircraft is inside or above it do not depend on where in the area the aircraft is; its open messages stay meanwhile.
  The message shows the type by the core's texts (`CL B`, `CL C`, `CTA`, `TMA`, `MOA`,
  `REST`, ...) and a TMA or CTA by the words before TMA or CTA (`areaStem`), so that the type does not show twice; the
  rest of its text, the name's cells and the limits line, is the KLN 90B's own. The limits line shows each limit to the
  nearest 100 ft, as the KLN 89's (the KLN 89 trainer, 2026-12-29), because no source of the KLN 90B contradicts it
  (the maintainer, 2026-12-29); the alert judges the exact limits.
- AIRSPACE ALERT and INSIDE SPC USE AIRSPACE stay on the MSG page while their condition holds, and reading them does
  not remove them (#412). The warned and the entered areas live on `NavPageState` (`airspaceWarned`,
  `airspaceEntered`), each key mapped to the message posted for it. A power-on ends their messages and clears them
  (`NavState.resetForPowerOn`), also one that a search's answer posted while the unit was off, so a condition that
  still holds posts its message again after a power cycle. Each check drops the keys of areas that left the search.
  Entering an area ends its alert, so leaving it within 2 NM alerts again. With the alert disabled on SET 8 or
  inhibited in ARM/APR both maps are cleared and the open messages go. The alert's own tick, every second, also tests
  the live position laterally (any sector of the area) and ends a message at once when the aircraft enters (alert) or
  leaves (inside), before the next check; a message answers from that flag and reads no position (session 17 of the
  KLN 89). The alert gives each open message its lines again from the texts at each check, from the area it was
  posted for, so the KLN 90B's lines never change. A message whose condition has failed stays invalid, so a check that
  finds the condition true again posts a new message (which flashes MSG), even when the aircraft was back across the edge before
  that check.
- `BoundaryUtils` (`klncore/src/data/navdata/BoundaryUtils.ts`; `isInside`, `intersects`, `getIntersections`, `distanceToBoundaryNm`) works on a polyline per
  boundary, built once on first use and cached per `LodBoundary`, over every shape of LOD 0. Lines stay single segments;
  arcs and circles are cut into chords at most `ARC_CHORD_TOLERANCE_NM` off the curve (#209). The point-in-polygon and
  the segment crossings are hand-written in the flat lat/lon plane, with date-line handling (#9, #106). The edge
  distance is measured in a flat plane around the point.
- `services/AirspacesAlongRoute` is used by pages.
- `AltAlert` (3-56) and `HtAboveAirportAlert` (3-58) beep through `AudioGenerator`, which uses SDK `SoundServer` with
  `kln_short_beep` / `kln_long_beep`. The aircraft `sound.xml` must define these, and they only work if
  `Output.AltitudeAlertEnabled` is set. `BaseInstrument.onSoundEnd` forwards to `AudioGenerator`. The SDK has no call
  that sets the volume of an instrument sound, so the SET 9 volume only reaches the sound if the aircraft maps
  `L:KLN90B_AlertVolume` to a Wwise RTPC on both sounds (#197). `L:KLN90B_AltAlert` (#579) is lit while a pattern
  sounds: `AudioGenerator` tells its `alertSink` true at the first tone and false at the end of the last, at
  `silence()` (the core calls it at every power change) or `TONE_BOUND_MS` (3 s) after a requested tone whose end the
  aircraft never reports (no `kln_short_beep` in its `sound.xml`), which drops the rest of the pattern.
- `AltAlert` keeps its state (armed, reaching, reached, and the SEL it belongs to) in `memory.navPage`, so a power-on
  resets it. A SEL of 0 means no altitude selected, and the alert stays silent (#518). ALERT OFF resets it to armed, so
  switching it on again starts as a new SEL does; a lost altitude input keeps it (#519).
- `MSA` (in `klncore/src/services`) is a lat/lon 1-degree grid from `Assets/msa.json` (the file is `klncore/assets/msa.json`, shipped by the build) (Grid MORA from open terrain and obstacle data, 60° S to 74° N; the file's header gives the bounds and the license, the values are hundreds of feet). `getMSA` gives the highest cell within about 5 NM north, south, east and west; `getMSAFromTo` walks a leg as the KLN 89 trainer does, its sampling slip included (#597, [contents.md](../../klncore/docs/contents.md)); `getMSAForRoute` is the highest of the legs.
- `Timers` keeps the flight timer (GS > 30 kt or power-on, depending on the `flightTimer` setting) and the persisted
  `totalTime`.

## Core 6. Navdata access

- **No invalid position may reach the sim's nearest search: the whole sim freezes** (#708; seen on 2026-12-30 with the VOR search and NaN, which the
  sim's main thread wraps by adding 360 forever). `KLNFacilityLoader.startSimSearchSession` is the only place that starts a session of the sim, and
  `guardNearestSearch` (`klncore/src/data/navdata/SearchGuard.ts`) refuses such a search there. As a second line the receiver takes no position and no
  time from the sim that is not usable (NaN, null, undefined): it holds what it has until the values are back.
  The clock runs on through such a gap, before the first usable time from the time of the PC, and the end of the gap moves it by what it missed
  (`GPS.noteSimTime`). The forced acquisition of an engine-running start and FAST wait for the first tick with usable values.
- **Always go through `KLNFacilityLoader`** (`klncore/src/data/navdata/KLNFacilityLoader.ts`, implements
  `FacilityClient`), not the SDK `FacilityLoader`.
    - `getFacility` checks `KLNFacilityRepository` first, then the real loader (`_tryGetFacility`).
    - Nearest search sessions for Airport/VOR/NDB merge repo results with Coherent results (
      `KLNCoherentNearestSearchSession`, `KLNNearestAirportFacilitySearchSession`, `KLNNearestVorSearchSession`; repo
      sessions use negative ids). `searchByIdentWithIcaoStructs` and `findNearestFacilitiesByIdent` are merged as well.
    - `searchByIdentWithIcaoStructs` hides the coded terminal intersections (rule R2, #542: a terminal intersection,
      type `W` with an airport in its ICAO, whose ident has a digit; `isCodedTerminalIntersection`), because the
      real unit finds none of them by ident. The sim's answer is sorted by ident and a cut one keeps the first idents, so
      the request is widened (up to a fixed limit) while the hidden ones leave fewer than `maxItems`. Terminal
      intersections with an all-letter name stay: the trainer finds them as ordinary INTs. The scan list decides from the
      raw length whether an answer was cut, so `searchByIdentWithIcaoStructsUnfiltered` serves `Scanlist` the sim's
      answer plus the user waypoints, and `Scanlist` hides the coded ones itself.
- `KLNFacilityRepository` (`klncore/src/data/navdata/KLNFacilityRepository.ts`; singleton, `getRepository(bus,
  maxUserWaypoints)`: the first call's limit holds, a later call with another limit throws) is adapted from the SDK
  `FacilityRepository`.
    - The SDK version only supports USR facilities. **The KLN lets users create user waypoints of any type** (
      APT/VOR/NDB/INT/SUP); SUP corresponds to USR.
    - It keeps a `GeoKdTree` per type and supports `add`, `update(fac, mutator)`, `remove` and `forEach`.
    - It syncs across instruments on the bus topic **`KLNfacilityrepo_sync`** (`SYNC_TOPIC`), with
      Add/Remove/Update/DumpRequest/DumpResponse. `UserWaypointPersistor` and `Scanlist` listen to it.
- ICAO conventions (`klncore/src/data/navdata/IcaoBuilder.ts`):
    - User waypoints use region **`XX`** (`USER_WAYPOINT`).
    - **Temporary** waypoints (the EFB lat/lon, Reference and Center ones; not the DME arc entry, which is no
      repository waypoint) use region **`XY`** (`TEMPORARY_WAYPOINT`).
      `isUserWaypoint(fac)` is true for both regions.
      `TemporaryWaypointDeleter` deletes unused `XY` waypoints on every power event (5-22); the `isTemporary` flag is
      not persisted. It spares the active waypoint (C-1, #193) and runs after `VolatileMemory.reset` at the power-on,
      which removes the procedures and drops the Direct To after a long power-off first (it is built later in
      `KLN90BCore.init`).
    - `isTerminalIntersection` (type `W`, airport in the ICAO) and `isCodedTerminalIntersection` (additionally a digit
      in the ident) classify terminal waypoints. The ACT page (`IntPage`) shows `T` for a coded terminal intersection and,
      for a DME arc entry, the letter `ArcData.entryTerminal` gives; every other intersection shows `I`. A last active
      waypoint that is a coded terminal intersection and cannot be loaded at boot posts no `WAYPOINT xxx DELETED`, since a
      sim restart removes procedures anyway (6-5).
    - `buildIcao*` string variants are `@deprecated`; use `buildIcaoStruct*` (`IcaoValue`).
      The core's `getUniqueIdent` (`klncore/src/data/navdata/UniqueIdentGenerator.ts`) appends letters or digits to
      avoid duplicates.
- `Scanlists` / `FacilityLoaderScanlist` (`klncore/src/data/navdata/Scanlist.ts`, in the core since the KLN 89's
  session 4, 3-21; the KLN 90B builds all five lists and does not use the core's `getNextWithPrefix`) implement alphabetical scanning with
  outer-knob scrolling. Instead of holding all ICAOs, they keep a moving window cache filled by `searchByIdent`, plus an
  index of the first ident per letter. Async jobs are cancelled by a job id. `sync(icao)` re-centres the window.
  The index is built aside and replaces the list's index only while its build is the newest one (`buildGeneration`,
  #416): an `init` or a waypoint change started later wins, and the build it overtook leaves the list alone. A superseded
  `init` waits for the build that won and answers the first waypoint from it. An `init` whose own build fails (and is not
  overtaken) leaves the list empty and rejects, which fails the start-up self-test (Core 1); a failed rebuild after a
  waypoint change is only logged.
- `Nearestlists` (`data/navdata/NearestList.ts`): APT/VOR/NDB lists with a 9-item maximum and a 200 NM radius (#207);
  the VOR list holds every VOR class (#204). The search runs every 10 s and bearing and distance update every 1 Hz. The
  airport filter comes from the `nearestAptSurface` and `nearestAptMinRunwayLength` settings, with `updateFilters()`
  called from pages.
- `NearestUtils` (`klncore/src/data/navdata/NearestUtils.ts`, with `AirspaceAreas.ts` and `BoundaryUtils.ts` in the core
  since the KLN 89's session 5, which uses `getAirspacesAt` on its APT 3): nearest helpers for pages and airspaces. Every airspace search goes through one
  `NearestLodBoundarySearchSession`, which reports a result as the difference from its previous search. So the class
  mirrors the session in one map (every added airspace in, every removed one out) and runs the searches one at a time
  in a FIFO queue; each queued run sets its own type mask first (#102). The map is an `AirspaceAreas`, so the lists of
  `getAirspacesAt` and `getAirspaces` hold one boundary per group of copies, under the shortest name (#410); copies
  match within 50 ft and 0.01 degrees (`areCopies`, #548, sim check 2026-11-28).
  `getAirspacesAt` (OTH 2, the APT 1 airspace row) searches at radius 0 and keeps only the airspaces that contain the
  point (`BoundaryUtils.isInside`), because the SDK seems to only check the bounding box ("CANADA RVSM"). `getAirspaces`
  (CTR 1) returns the airspaces whose box meets the search circle and leaves the geometry to the caller.
  `getAirspaceCopies` (TRI 2, 4 and 6) returns every copy the search holds: the map holds only what the latest search
  circle found, so `airspacesAlongRoute` collects the copies of all its leg searches, groups them once with
  `groupAirspaceAreas` and lists `AirspaceArea`s in the order the route first meets them. They search and keep by the
  alert's SUA rules and group by `SUA_SECTOR_KEY` (#582), so a TMA or CTA is listed, under its stem and with its type;
  the wider filter makes each circle's answer larger (#572). A Class B, C, TMA or CTA area is listed
  once over all its sectors (#523), and any area once even when two leg searches hand out different copies of it
  (#410). The three pages share the base `AirspaceListPage` (`pages/left/`). It shows the ESA as dashes with COMPUTING while the search runs (#547) and
  lists the areas (`{name, type}`, the texts it shows) once it is done. Only the page's latest search draws its result and keeps it; a new
  waypoint, a clear or another plan number outdates a running one (#524). Each page keeps its last result in
  `VolatileMemory.triAirspaces` together with a `routeKey` (the waypoints' ICAO and coordinates; TRI 6 adds the plan
  number and every leg, TRI 2 only its waypoint). Entering the page with the same route shows the kept result at once
  without a search, and any other route searches again. The kept results are forgotten at every power-on. The pages
  break between whole areas, so an area never splits over two (5-4, trainer 2026-11-28, #526): the first page holds
  the header, the ESA line and two areas, and every later page holds three areas over all six rows, without the header
  and the ESA line. CRSR is consumed on the later pages, which have no field. `getNearestLowHighVor` gives
  NAV 2 its low or high altitude VOR within 200 NM through a `NearestVorSearch` (`klncore/src/data/navdata/NearestVorSearch.ts`);
  NAV 2 calls it when it opens and every 10 s while it is shown, never while another page is (#204). OTH 2 looks up
  the Center of the present position through `getAirspacesAt` when it opens and every 10 s while it is shown, one
  lookup at a time (#251, 3-52). TRI 1 recomputes from the present position about once a second while it is shown
  (every fourth display tick, #528). TRI 2 has no periodic refresh: it searches once for its waypoint, and when the
  page has no fix it waits and starts the search in its display tick once the fix arrives (#528); a turn back while it
  waits asks for the last page of that result too (#525).
- `Database` (`klncore/src/data/navdata/Database.ts`): AIRAC expiry from `FacilityLoader.getDatabaseCycles().current`;
  `isAiracCurrent()`. Its constructor takes a function that gives the time; the KLN 90B passes the GPS time.
- `FirMap.ts` (FIR code to 3-letter name) and the core's `CountryMap.ts` (`klncore/src/data/CountryMap.ts`, `STATEMAP`,
  `COUNTRYMAP`) are static lookup tables used by APT/WPT pages and the REF/CTR/TRI pages.
- `DatabaseVor.ts` (`klncore/src/data/navdata/`): `isInDatabase` and `firstInDatabase` leave out the VORs that are no
  part of the database (localizers, VOT, TACAN; #489).
- `klncore/src/data/Text.ts convertTextToKLNCharset`: the display only supports `A-Z 0-9 space -`, and unknown characters are
  stripped.

## Core 7. Persistence

Everything goes through SDK **UserSettings saved by `UserSettingSaveManager`** (DataStore) under the key
`"<ATC MODEL>.profile_1"`. `KLN90BSettingSaveManager` concatenates these managers:

- `KLN90BUserSettings`: the typed keys that `KLN90BUserSettingsTypes` declares. These include `welcome1..4`, `powercycles`, `totalTime`, `timezone`, baro,
  `lastLatitude/Longitude`, `lastAlmanacDownload`, `lastEphemeris`, `activeWaypoint` (ICAO **V2** string; V1 from older
  versions is still read), alert settings (the ALT page's `altAlertEnabled` and `altAlertWarn` since #259, which a
  power cycle keeps), the TRI and OTH figures (`triTas`, `triWindDirTrue`, `triWindSpeed`, `triFuelFlow`, `triReserve`,
  `tri5Fpl`, `othReserve`, since #192, which a power cycle keeps), the last waypoint of each waypoint page
  (`aptPageWpt`, `vorPageWpt`, `ndbPageWpt`, `intPageWpt`, `supPageWpt`) and the TRI waypoints (`tri1To`, `tri3From`,
  `tri3To`), likewise since #192 and saved as ICAO **V2** strings (the V1 format is deprecated), `turnAnticipation`, the
  NAV 5 and Super NAV 5 layout, CAL page inputs, `fastGpsAcquisition` and `userDataFormat`.
- `KLN90BEepromSettings` (#459): the unit's EEPROM, which needs no battery: `eepromCrtCenterX/Y` and
  `eepromDbarCalPlus/Minus`, the shop calibration of the CRT centering (SET 10) and the D-bar (SET 11). The defaults are
  0, which no draw gives; `EepromCalibration.drawMissing` runs once in `KLN90BCore` after the load and gives each value
  at 0 a drawn one, which the save manager stores. `EepromCalibration` (`src/failures/`, in `PageProps`) answers only
  after a power-on whose read of the EEPROM failed: `PageContainer` shifts the whole screen by
  `screenShiftXPx`/`screenShiftYPx` in a display tick, and `SensorsOut.setFilteredOutputs` puts the deviation through
  `dbarDeviation` (gain and zero point of the two stored points) for `GPS WP CROSS TRK`. The unit reads the EEPROM at a
  power-on only (docs/failures.md, "EEPROM"): the catalog marks it `readAtPowerOn`, `VolatileMemory.reset` reads it into
  `failureDetection.failedAtPowerOn`, and `FailureDetector.actsOnUnit('eeprom')` answers from that read until the next
  power-on, for the calibration as for the detection and `TEST FAIL`.
- `KLN90BUserWaypointsSettings`: `wpt0..wpt249` (`MAX_USER_WAYPOINTS=250`).
- `KLN90BUserFlightplansSettings`: `fpl0..fpl25` (`NUM_FLIGHTPLANS=25`, inclusive loop).
- `KLN90BUserRemarkSettings`: `rmk0..rmk99` (`NUM_REMARKS=100`, the 100 airports of 3-47; `rmk10` and up since #92).
  `RemarksManager` writes the airports into the first slots on every save and empties the rest.
  `remarkFormat` names the slots' format (#562): 0, the default and the versions before, or 2. A wipe keeps it, as
  it keeps `userDataFormat`.
- **Which memory each category stands for** (the header comment of each class says so):
    - the battery-backed nonvolatile memory, which the battery's failure wipes (#461): `KLN90BUserSettings` (not
      `userDataFormat`, which describes the storage, nor `fastGpsAcquisition`, the fictional SET 10 page), the user
      waypoints, the flight plans and the remarks;
    - the EEPROM: `KLN90BEepromSettings`, which no wipe reaches;
    - fictional simulation state, not memory of the unit: `KLN90BFailureSettings`, which neither the battery nor the
      EEPROM reaches.
- The setting key names and value formats are **backward-compatibility-critical**. Users keep data across versions. Add
  new keys with defaults; never repurpose old ones.

**Versioned user data formats** (`userDataFormat`; the default is 2). V2 is the only format read (#575). The V1 format
of version 1 (MSFS 2020 era: a 12-char V1 ICAO, FPL 0 not stored and FPL i in `fpl{i-1}`) is no longer read: its
data never had the setting, and it does not parse as V2, so it fails the restore and is wiped (below). The slots are
read as V2 whatever `userDataFormat` says.

- V2:
    - A user waypoint is the **19-char `ICAO.valueToStringV2`**, then lat `+DDMM.MM` and lon `+DDDMM.MM`, then the
      fields of its type: APT has its altitude in whole meters (offsets 36-41), the runway length in ft and the surface
      `H/S/-`; VOR has the frequency and the magvar; NDB has the frequency.
    - Since #449 an APT with a known elevation also carries it in whole feet after the surface (`+00071`, offsets
      49-54), because whole meters change the whole feet APT 2 shows (#450). The feet are rounded as APT 2 rounds
      them. The loader takes the feet when the slot is longer than the surface and the meters otherwise; older versions
      read by fixed offsets and ignore the feet. An unknown elevation (-1 m) has no feet.
    - `fpl{i}` stores FPL i for 0 to 25, **including FPL 0**. Only USER legs are stored.
    - Since #77 a plan with a fly-over leg (a waypoint the pilot answered `SID/STAR?` for, 4-2..4-3 and figure 4-7a,
      stored as a fly-over) has a trailer after the
      legs: the leg count as two decimal digits, then the flags as a bitset in base64 (`A-Z a-z 0-9 + /`), one character
      for each six legs, least significant bit first. A plan without a fly-over leg is stored exactly as before. The
      legs are whole 19-character cells, so the trailer is `length % 19` characters, which tells it from a plain V2
      string, and `userDataFormat` stays 2. A trailer whose count is not the number of stored legs, whose length does
      not fit them or that has a character outside base64 does not decode, and the plan fails the restore (#575; it
      loaded as fly-by before). The flags travel with their legs
      through `loadIcaos` (a missing waypoint, the cut at 30 legs). An older release reads the trailer as one more
      (short) ICAO chunk, which names no facility: it shows one `WAYPOINT  DELETED` message with a blank ident for that
      plan, restores the legs and loses the flags.
    - **The read is strict** (#575), so that V1 data never turns into nonsense ICAOs. Every ICAO, of a waypoint slot and
      of each plan cell, must be a stored V2 ICAO (`parseIcaoStringV2` of the core's `data/StoredIcao.ts`: 19
      characters, the type `A W V N U`, an ident that is not blank, every field left-aligned and padded as the SDK
      writes it). A waypoint slot must have all the fields of its type in the widths the writer uses (a VOR's magvar of
      0 may also be the unsigned `00` of the versions before #447). A plan is whole cells and a trailer that decodes:
      `decodeFlyOverTrailer` gives null for a trailer whose count, length or characters do not fit, and the plan then
      does not parse. A waypoint the database no longer has is no parse failure (`WAYPOINT x DELETED`).
    - Code: `UserWaypointLoaderV2`, and the core's `FlightplanStore` and `FlyOverTrailer.ts` (the trailer's codec, `klncore/src/data/flightplan/`).
- In `KLN90BCore.asyncInit`: if the format is not 2, re-persist all waypoints and plans with the V2 writers, then
  set `userDataFormat=2`. Writers (`UserWaypointPersistor.serialize*`, `FlightplanStore.persist`) only
  produce V2. `UserWaypointPersistor.restoreWaypoints()` suspends the repository sync while the loader adds the stored
  waypoints, so a restore writes nothing back; the first change after it rewrites all slots from the repository.
- Restore errors, a slot that does not parse among them, cause empty plans and the `USER DATA LOST` message. A failed
  waypoint slot loses all user waypoints (the loader parses every slot before it adds one); when only a plan fails,
  the restored waypoints stay. The same block then writes the empty state over the stored data, so the corrupt data is
  lost once and the message shows once. A fresh install has empty slots, which parse, and posts nothing.
- `FlightplanStore.read` cuts a stored plan at the plans' en-route size (30 legs) and drops the waypoints the database
  no longer has; `postDeletedMessages` posts their `WAYPOINT xxx DELETED` messages, plan by plan in plan order (at most
  10 per plan, then `OTHER WAYPOINTS DELETED`), which the EFB import shares. The store takes the slots' settings, the
  number of plans, the sizes and the message texts (`KLN90B_DELETED_MESSAGES` of `KLN90BUserFlightplans.ts`) as
  parameters.
- Persist triggers: waypoints persist on any `KLNfacilityrepo_sync` Add/Remove/Update (all 250 slots are rewritten);
  flight plans persist on `flightplanChanged`.
- Remarks (`klncore/src/settings/RemarksManager.ts`, in the core since the KLN 89's session 5; the unit passes its
  slots, `NUM_REMARKS` and the line length of 11): keyed by the waypoint's ICAO (#562) as its V2 string with a database airport's region left empty (a user waypoint keeps XX or XY, #596), stored as `V2 ICAO string (19 chars) + 3×11
  chars` (`remarkFormat` 2). The slots of earlier versions (`remarkFormat` 0) are `ident(blank-padded to 4 chars) + 3×11
  chars`: the constructor reads them, and `migrate`, which `KLN90BCore` calls after the restore of the user waypoints,
  keys each by the first airport the facility loader finds for the ident (a user or a database airport; none: the
  database airport's ICAO, no region), then writes all slots as format 2. Until then a save writes no slot. Publishes
  `changed` (`RemarksChangedEvent`) with that key. A remark whose lines are all blank stays, listed and counted
  for RMKS FULL, until `deleteRemarks` (OTH 4) removes it (#567). A remark goes with its waypoint (#563): the manager
  deletes the remark of a user waypoint the repository's sync topic reports removed, and `dropMissing`, which
  `KLN90BCore` chains after `migrate`, drops once per boot the remark of a user waypoint the repository lacks and of a
  data base waypoint its ident search no longer finds (a failed search keeps it).
- **`VolatileMemory`** (`data/VolatileMemory.ts`) is not persisted. It holds RAM state for each page group:
  `aptPage/vorPage/ndbPage/intPage/supPage` (`WaypointPageState`), `dtPage`, `fplPage {flightplans}`, *
  *`navPage: NavPageState`** (the hub for nav results, mode, `activeWaypoint`, `isSelfTestActive`, NAV 4 VNAV inputs,
  `userMagvar`), `triPage` (the TRI waypoints), `calPage` and `ctrPage`.
    - **The rule (#192): `VolatileMemory` keeps only what the unit forgets at a power-on.** What the unit keeps over a
      power cycle is a user setting, which also survives a sim restart. State that must survive a page change but not a
      power cycle lives here, and a field added here has to be reset in `reset()`. A guard test
      (`test/render/data/VolatileMemory.test.ts`) writes a sentinel into every field of every page state, runs a
      power-on and expects each field back at its initial value, so a new field that is neither reset nor a setting fails
      it. That is why every field of a page state needs an initializer, which the class comment explains. The evidence
      for what the unit keeps is the trainer record of 2026-10-24 ([kln89-trainer-record.md](../../docs/kln89-trainer-record.md)).
    - `reset()` runs on every power-on. It resets these fields, **removes procedures from FPL 0 when the unit was off
      for more than 5 minutes** (6-5; `timeSincePowerChange` of the power event), and restores each waypoint page's saved
      waypoint (the first scan-list entry when none is saved or it no longer resolves) and the TRI waypoints, setting
      `isReady` when done; WelcomePage waits on `isReady`. A waypoint shown at a nearest rank is saved, and restored, as
      the plain waypoint (the KLN 89 trainer did the same). It builds every scan list either way: a restored page needs
      the index for the scan past the last nearest rank (3-24) and for the fast scan.
    - **Power-on numbering and late answers** (#416): each `reset()` takes the next power-on number. What `restoreOr`
      does after an asynchronous answer returns (a waypoint lookup, `failSelfTest`, the page write) and the `isReady`
      itself check that their power-on is still the current one before they write. The answer of an earlier power-on,
      such as a request the sim resolves much later, therefore writes nothing: no page state, no setting cleared by
      `SavedWaypoint.restore`, no failure, no `isReady`. A scan list build is not checked against the power-on but
      against its own build generation (`Scanlist.init`): a later `init` or waypoint change wins, and the build that was
      overtaken leaves the index alone and answers from the winner.
    - **A first waypoint that does not load** (#416): when the scan list names a first waypoint and the lookup rejects,
      the page starts empty (the ident of a page without a waypoint) for this power-on, and the next one tries again. It
      does not fail the self-test.
    - **`selfTestFailure`** (#416): a scan list whose build fails stays empty for this power-on and records its error as
      the first failure of the power-on in `selfTestFailure` (an unexpected rejection of the whole restore does the
      same). A page whose saved waypoint restored keeps it when its scan list build fails (`restoreOr` returns early
      once `restored !== null`); the page without one starts empty. `reset()` clears it at every power-on. `WelcomePage` reads it for the failed path
      (Core 1) and publishes it to the error page with the prefix `Start-up self-test failed: `.
    - **The 5-minute exception:** the pilot-entered magnetic variation (`navPage.userMagvar`) is kept over a power-off of
      up to 5 minutes and cleared after more (`RESET_TIME`, 6-5; the KLN 89 Pilot's Guide says so on 4-46 and 4-47, the
      90B guide is silent). A sim restart counts as long, because memory does not survive it and the first power-on
      reads as an hour off. It is the only page state that stays in memory over a power cycle (the plans and the active
      waypoint are persisted on their own path). The NAV 4 selected altitude, the OBS course and the Super NAV 5 range
      are reset at every power-on, and the derived navigation values start empty until the first calculation tick.
    - **The Direct To** follows the same rule: after more than 5 minutes off, `reset()` drops it with the procedures
      (`ActiveWaypoint.dropDirectTo`, #422) and leaves no active leg, and the first calculation tick with a valid GPS
      position activates the closest FPL 0 leg (`NavCalculator`), as after a sim restart. A shorter power-off keeps it.
      `reset()` first copies the remembered waypoint (`ActiveWaypoint.lastactiveWaypoint`, Core 6) to
      `navPage.startPageWaypoint`, the page shown first (3-8), because a leg activated before that page is chosen
      overwrites it. Dropping the active leg here forgets nothing: only the first calculation with a position does, so a
      second power cycle before the fix still opens on the same page (#641).
    - `ctrPage` keeps the left FPL page instance of the CTR computation (`lastFplPage`). CTR 1 and CTR 2 call
      `syncCtrState` (`pages/right/CtrState.ts`) in their display ticks and return to the start state when another
      instance is on the left (5-26).
      `computedLegs` is a copy of the plan's legs from the computation: when the plan's legs differ (count or instance),
      `syncCtrState` and CTR 1's insert ENT go back to the start state (#348), and a computation that finishes after such
      a reset is discarded. The insertion therefore needs no room check of its own; the computation checks `fits`.
      CTR 1 drops a crossing on a leg between two approach waypoints before it counts or creates anything
      (`mayAddWaypointBefore` of the core's `FlightplanEdit.ts`, 6-7, #349). REF skips such legs when it looks for the
      closest leg, and gives INVALID REF when none is left (`RefPage.findClosestPoint`, 5-21, #377). A REF waypoint on
      the leg into the IAF is inserted as an en-route leg in front of the approach header (`insertRefWpt`).
- **Persistent messages** (`data/PersistentMessages.ts`) are condition-driven message objects. They are not stored; see
  Core 9.

## Core 8. Aircraft configuration (panel.xml `PlaneHTMLConfig`)

`settings/KLN90BPlaneSettings.ts`, `KLN90BPlaneSettingsParser.parsePlaneSettings(xmlConfig)`:

- It reads through the core's `PanelXmlReader` (`klncore/src/settings/PanelXmlReader.ts`), which finds the
  `<Instrument>` whose `<Name>` is `KLN90B`, reads dotted paths with `getBoolean`, `getChoice`,
  `getNonEmptyString` or `getString`, each element only right below its parent (#710), and collects the problem lines. The parser keeps the keys, the heading
  reader, the strap rules and the LVar writes. A boolean must be exactly `true` or `false`, and a choice key
  (`ObsSource`, `ObsTarget`, `BaroSource`, `Unit`, `Type`, the `*Interface` keys) one of its documented values, both
  after trimming the whitespace around them. `BasePath` and `ElectricitySimVar` are free
  text, trimmed too. An empty `ElectricitySimVar` means none, while an empty `BasePath` is an invalid value (#630): the unit
  would look for its files in `coui:///Assets` and show the error page instead of booting. `Input.HeadingInput` (`getHeadingSimVar`)
  is `true`, `false` or a SimVar name (#405): a name starts with a letter, has a space or a colon and does not end in a
  colon, so a misspelled boolean is still rejected.
- An invalid value is never used (#145): the key gets its default, and the parser records one line in `problems`. So
  does `AppArmSwitchInstalled=true` on a `VFROnly` unit, which cannot have the switch (Installation Manual 2-6); the
  switch falls back to false. Two annunciators on a strapped pin are dropped the same way (#451, Installation Manual 2-6,
  figure 2-17 sheet 8): `ActvInstalled` on a `VFROnly` unit (pin 16 carries the VFR strap) and `ArmInstalled` on an IFR
  unit without the approach arm switch (pin 17 carries the IFR en route strap). An ARM lamp on a `VFROnly` unit is no
  strap conflict and is accepted. `KLN90BCore` publishes the lines as `panelXmlErrors`, and `controls/PanelXmlErrorPage`
  shows them to the aircraft developer; OK closes it and the unit runs on. The runtime override LVars are not checked.
- Keys of an interface that is not installed are ignored, not rejected: the fuel computer keys without
  `FuelComputer.IsInterfaced`, and `BaroSource` without `Airdata.IsInterfaced`. Code asks `isBaroTransmitted(settings)`
  instead of reading `baroSource` alone (#360).
- Keys and defaults:
    - `TakeHomeMode` = false
    - `BasePath` = `html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B`, used for asset URLs
    - `VFROnly` = false
    - `Input.AltimeterInterfaced` = true
    - `Input.ObsSource` = 1
    - `Input.HeadingInput` = false (true reads `PLANE HEADING DEGREES GYRO`; a SimVar name reads that SimVar, #405)
    - `Input.ElectricitySimVar` = `""`
    - `Input.Airdata.{IsInterfaced=false, BaroSource=0, Interface=RS232}`
    - `Input.{ObsInterface=Analog, HeadingInterface=ARINC429}`
    - `Input.FuelComputer.{IsInterfaced=false, Unit=GAL, Type=AVGAS, FOBTransmitted=true, FuelUsedTransmitted=true}`
    - `Input.ExternalSwitches.{LegObsSwitchInstalled=false, AppArmSwitchInstalled=false}`
    - `Output.{ObsTarget=0, AltitudeAlertEnabled=false, WriteGPSSimVars=true}` (`AltitudeAlertEnabled` was true before
      #141)
    - `Output.{RmiInterface=OBI, DataInterface=ARINC429}`
    - `Output.ExternalAnnunciators.{MsgInstalled, WptInstalled, ArmInstalled, ActvInstalled}` = false
    - The `*Interface` keys and the annunciator keys (#451) change no read or write. `Interconnect` routes by the
      interface keys (Core 4); both only matter to the failure simulation (#366).
    - `debugMode` = false (hard-coded)
- The sample `cfg/panel.xml` sets `AltitudeAlertEnabled=false`, the default. An aircraft that wants the altitude alerter
  sets it to true and declares the `kln_short_beep` and `kln_long_beep` sounds.
- After parsing it writes the runtime-override LVars (Core 4). An `ElectricitySimVar` like `CIRCUIT ON:1` has its
  index replaced every 100 ms by `L:KLN90B_ElectricitySimVarIndex`. A value that is not a whole number of 0 or more is
  ignored, and the last valid index stays (#629).
- `KLN90PlaneSettings` is **mutable at runtime** through `SimVarSync`; code reads `planeSettings.input/output.*` live.
  Without a heading input a stored HDG up map orientation is drawn north up (`effectiveMapOrientation`, #368). The
  stored setting is never changed. A runtime change of the input applies to the orientation fields and to the CAL 3 and
  OTH 9 layout at the next page build, while the NAV 5 and Super NAV 5 maps follow the input at once.
- Consumers: `Sensors` (all inputs and outputs), `Interconnect` (the interface keys and `writeGPSSimVars`),
  `ModeController`, `NavCalculator.setMode` (writeObs),
  `PersistentMessages` (obsTarget chooses between `AdjustCourse...` variants; `AltitudeFailMessage`),
  `BrightnessManager`, `AudioGenerator`, `AltAlert`, `HtAboveAirportAlert`, `MSA` and
  `Gps` (basePath), and pages (`VFROnlyPage`, `SelfTestRightPage`, the tree builders of `PageTrees`/`WaypointPageTree`,
  `WelcomePage`).

## Core 9. Messages, status line and annunciators

- `data/MessageHandler.ts`: `Message {seen, message: string[], isConditionValid()}`.
    - `OneTimeMessage` stays valid until it is seen. `AirspaceAlertMessage` and `InsideAirspaceMessage` (in the core's
      `AirspaceAlert.ts`) do not extend it: they are valid until the alert ends them, which it does in its tick when
      their area leaves the warned or entered areas or the live position is inside or outside the area, any of its
      sectors (#412, #523); `isConditionValid()` only answers that flag.
    - `MessageHandler` (a 1 Hz tickable) keeps `activeMessages`. Each tick it drops invalid messages, adds
      `persistentMessages` whose condition becomes true, and resets their `seen` flag when the condition goes false.
      `KLN90BCore` calls `clear()` at every power-off (also a loss of electricity): the active messages go and the
      persistent ones return once their condition holds. A read one returns read, because `clear()` keeps the `seen`
      flags (the maintainer's ruling, #351); one whose condition lapsed meanwhile is reset by the tick. `clear()` calls
      the optional `onPowerOff()` of each persistent message, for one that keeps state of the power-on in which it was
      posted.
    - `DatabaseOutOfDateMessage` (in the core, `klncore/src/data/navdata/DatabaseOutOfDateMessage.ts`, its text
      passed in, its latch computed in its calculation tick from the `Database` it reads through a getter) latches at
      the change from current to expired (a SET 2 or self-test date, the GPS
      correcting the date, the end passing in flight) and holds until it is seen; its `onPowerOff()` drops the latch and
      the last validity, so a power-up with the date already past the end posts nothing (#175; KLN 89 trainer,
      2026-10-18).
    - Messages are added with `messageHandler.addMessage(new OneTimeMessage(["LINE1","LINE2"]))`; each line holds at
      most about 22 to 23 characters.
- `buildPersistentMessages(props, integrity)` creates: `AltitudeFailMessage`, `MagvarMessage`, `Obs200NMMessage`, the
  signal and RAIM messages of #453 (`SatelliteCoverageMessage`; see Core 3 and Core 5), `RaimPositionErrorMessage` of
  #460, the
  messages of `integrity`, which `KLN90BCore` builds and ticks right before the message handler
  (`DatabaseOutOfDateMessage`, the core's `RaimNotAvailableMessage` and `BadGeometryMessage` of
  `klncore/src/data/ReceiverIntegrityMessages.ts`, and the approach messages `ArmGPSApproachMessage`,
  `IfRequiredSelectObsMessage`, `PressAltToSetBaroMessage`, `BadGeometryApproachMessage`, `AprModeInhibitedMessage` and
  `PressGpsAprMessage`, each with the KLN 90B's text and its condition computed in its tick; `PressAltToSetBaroMessage`
  takes two functions from `KLN90BCore`, whether the ALT page shows and whether an air data computer sends the
  barometer), and both
  course messages, which decide on every call which indicator case applies, because `Output.ObsTarget` can change
  at run time (#401): `AdjustCourseToMessage` (`ADJ NAV IND CRS TO xxx°`) while `obsTarget===0`, and
  `AdjustCourseMessage` (`ADJ NAV IND CRS`) for a driven indicator. Neither is evaluated before the self-test is
  approved (#330). With a readable course the TO message shows at once at a leg change and otherwise after more than
  12 s of GPS time off the DTK, goes once read or once the course is within 5°, and comes back more than 12 s after the
  read if the course is still off (#434). `NavCalculator` marks the leg change: `navPage.legChangeDtkDelta` is non-null
  in exactly the calculation in which the plan moved on to the next leg by itself (an anticipated or abeam turn
  starting, or a sequencing without a turn), which already shows the new leg's DTK (#407), and holds how far the DTK
  moved against the previous calculation. A per-calculation flag (`NavCalculator.legChange`) carries the leg change to
  the end of the tick; a Direct To, an activation or an FPL 0 edit between two calculations sets none, so it marks
  nothing. `messageHandler` is ticked after `NavCalculator`, so the message posts in that same calculation. Without a
  readable course the TO message comes at a leg change of more than 5° and nothing else, goes once read, and, if the
  leg change started a turn, goes when the turn stack is empty again; without a turn it stays until read or the next
  leg change (#436, replacing the 30 s window of #177).
- The MSG page (`controls/MessagePage.tsx`) shows newest first. `controls/StatusLine.tsx` shows the `MSG` indicator and
  drives `L:KLN90B_MsgLight` in the display tick: flashing while unread, steady while read, off when empty.
- **Status-line transient messages** are a separate channel. Publish `statusLineMessage` (`StatusLineMessageEvents`)
  with a `StatusLineMessage` literal; it is a typed string union in `StatusLine.tsx` (`"NO APPROACH"`,
  `"USR DB FULL"`, ...). Add new strings to the union.
    - Each one is also a `ScratchpadMessage` in the `MessageHandler`, so the MSG page lists it and the MSG light flashes
      for it (AVsoftech 90B trainer, 2026-10-24, #237). It never counts as read. `StatusLine` counts its 5 seconds from
      the first display tick in which the status line is visible, the clock runs on while Super NAV 5 hides it, and the
      message ends and is removed (`removeMessage`) only while the status line is visible. Two messages show on
      Super NAV 5 too (`SUPER_NAV5_MESSAGES`, #732): the course to set after a Direct To in OBS mode (`d› CRS`; the AVsoftech
      90B trainer, 2026-12-31) and `NO INTRCEPT` (6-17; the maintainer, 2026-12-31). `StatusLine` draws them there in a box
      of its own over the map (`.super-nav5-message`), and their clock runs and ends there. A newer message replaces the
      older one. `StatusLine.destroy` removes the entry.
- The WPT alert light is on while `navPage.waypointAlert` is. It flashes with the display blink during the alert before
  an anticipated turn and before a waypoint without a turn, and is steady from the start of the turn (the turn stack
  holds a turn) and during the self-test (3-29, 4-8, the Tu-154 video, #437). `isWptLightOn` and `isWaypointAlertSteady`
  in `data/navdata/WaypointAlert.ts` decide it; `StatusLine.tick` writes it on the display tick, where `blink` is known,
  and Super NAV 5 flashes the active ident by the same rule. The annunciator test LVar and `GPS APPROACH MODE=3` are
  used during the self-test.

## Core 10. Conventions and gotchas

- **Manual references.** Comments like `3-29`, `5-36` or `6-20` are page numbers in the *KLN 90B Pilot's Guide* (
  006-08773-0000; linked in the README and the KLN90B.tsx class doc).
    - "Install manual" and "maintenance manual page N" refer to other Bendix/King documents.
    - Behaviour is also justified with YouTube timestamps and the "KLN 89 trainer". Preserve these references when
      editing; they are the spec.
- **Faithful emulation, including quirks:**
    - CRT warm-up and slow display; 1 Hz calculations
    - 90 s acquisition and almanac rules; the GPS week rollover
    - the limits of FPL 0: 30 en-route waypoints and 45 legs in total (#221); the MAP is not auto-sequenced
    - SUA alerts treat everything as inside when there is no altitude input (3-40)
    - procedures are removed on power-on
    - only USER legs persist
    - RNAV SIDs and STARs are excluded
    - only `A-Z0-9 -` can be displayed
- **Deliberate non-real additions:** `GPS COURSE TO STEER`, the roll-steering LVar for the autopilot, `bearingForAP` on
  arcs, the fast GPS acquisition setting (default on) and keyboard mode. Missing on purpose or not implemented: satellite
  failures (#366), and the third line of the SUA
  messages (the APT 4 reference for Class B/C and the controlling agency, #210: the sim's data has neither).
- **Event bus topics** are typed by interfaces declared next to their owner. There is no central file:
    - `PowerEvent.powerEvent` (`@klncore/PowerEvent`, published by `PowerSupply`)
    - `PropsReadyEvent.propsReady` (`KLN90BCore.ts`)
    - `FlightplanEvents.flightplanChanged` (`Flightplan.ts`)
    - `ActiveWaypointChangedEvents.activeWaypointChanged` (`ActiveWaypoint.ts`)
    - `GPSEvents.timeUpdatedEvent` (`klncore/src/gps/Gps.ts`)
    - `ErrorEvent.error` (`@klncore/ErrorEvent`, with `reportErrors`; shown by `controls/ErrorPage.tsx`)
    - `PanelXmlErrorEvent.panelXmlErrors` (`controls/PanelXmlErrorPage.tsx`)
    - `StatusLineMessageEvents.statusLineMessage` and `KeyboardEvent.keyboardevent` (`controls/StatusLine.tsx`)
    - `RemarksChangedEvent.changed` (`RemarksManager.ts`)
    - `KLNfacilityrepo_sync`
    - SDK topic: `hEvent`
- **Units:** the core's `@klncore/data/Units` has type aliases only (`Feet`, `NauticalMiles`, `Degrees`, `Knots`, `Seconds`, ...), for
  documentation. Internals use NM, knots and degrees (true unless the name says Mag). `GeoPoint.distance` returns GA
  radians, so convert with `UnitType.GA_RADIAN.convertTo(x, UnitType.NMILE)`. SimVar writes convert to meters, radians
  and m/s through `UnitType`/`SimVarValueType`.
- **Allocation hygiene:** module-level caches like `VEC3_CACHE`, `TO_GEOPOINT_CACHE` and `CACHED_CIRCLE` are reused, in
  SDK style. Beware of aliasing.
- **Global and singleton state:** `KLNFacilityRepository.INSTANCE`, the `KLN90BUser*Settings` managers (`INSTANCE ??=`),
  `FlightPlanner` id `"kln90b"`, and the `SimVar`/`Coherent` globals from `@microsoft/msfs-types`. Because of these
  singletons the tests run one headless unit per test (test/README.md). `global.d.ts` only
  declares `*.scss`. `KeyCode.*` constants are ambient.
- **Error handling:** a try/catch around every tick and interaction publishes `error`, which shows the on-screen error
  page with an "OK and suppress further errors" button. Async code mostly uses `.catch(e => bus.pub("error"))` or
  `console.error`. Restore failures degrade to `USER DATA LOST`.
- Display geometry: 23×7 characters, 9×13 px each, ×4 zoom (`data/Constants.ts` must match `$zoom-factor`, `$charWidth`
  and so on in `KLN90B.scss`).

# Part 2: UI

## UI 0. Mount and startup chain

- `src/KLN90B.tsx` `class KLN90B extends BaseInstrument`. It imports `../KLN90B.scss`, which rollup compiles to
  `KLN90B.css`.
- `pageManager.Init(bus, userSettings)` (`pages/PageManager.ts`) builds a `controls/PageContainer.tsx` and renders it
  with `FSComponent.render` into `document.getElementById('InstrumentsContainer')`. That element comes from
  `resources/html_ui/.../KLN90B/KLN90B.html`: `#Mainframe > #Electricity > #InstrumentsContainer`.
- `PageContainer` is permanent. It holds `#pageContainer.glow` (where the current Page goes), a transparent full-screen
  `<input class="keyboard">` (keyboard mode), a `PanelXmlErrorPage` and an `ErrorPage`. `ErrorPage` shows any
  `ErrorEvent` published on the bus, and `PanelXmlErrorPage` the invalid panel.xml values (Core 8). The error page comes
  later in the DOM, so an exception shows on top.
- `PageManager.setCurrentPage(Type, props)` → `PageContainer.setCurrentPage`. This destroys the old Page, runs
  `FSComponent.buildComponent`, then `rerenderCurrentPage()` sets `innerHTML=""` and renders again.
- Startup sequence. Each step is a full Page:
    1. The power supply's callbacks (`KLN90BCore`) → `WelcomePage`, or `NullPage` when powered off.
    2. `WelcomePage.tick` waits about 15 s and for the `propsReady` bus event. It then goes to
       `FiveSegmentPage{SelfTestLeftPage, SelfTestRightPage}`, or to `FourSegmentPage{TakehomePage}` when
       `planeSettings.takeHomeMode` is set.
    3. `SelfTestRightPage.approve()` → `FourSegmentPage{VFROnlyPage | ObsWarningPage | AiracPage}`.
    4. → `pageManager.startMainPage(props)`, which builds `MainPage{lPage: Nav2Page, rPage: SupPage}`. If there is a
       waypoint that was active at the power-off (`navPage.startPageWaypoint`, copied by `VolatileMemory.reset`; for an
       approach waypoint the approach's airport, #641), `rPage` is that waypoint's page instead (Apt4/Vor/Ndb/Int/Sup),
       and its `props.memory.*Page` is pre-seeded.
    5. With `forceReadyToUse` (engine running at load), `WelcomePage` goes straight to `startMainPage`.
- `PageProps` (`pages/Page.tsx`) is the single "services bag" passed to every page and many controls. It holds bus,
  userSettings, planeSettings, sensors, pageManager, messageHandler, hardware, memory (`VolatileMemory`),
  facilityLoader, facilityRepository, nearestLists, nearestUtils, scanLists, remarksManager, msa, vnav, modeController,
  database, magvar, sidstar and pendingCalls, and `failures`, `failureDetector` and `eepromCalibration` for the failure
  simulation. It is assembled in `KLN90BCore.asyncInit` and published as `propsReady`.

## UI 1. Page model

### Interfaces (`pages/Page.tsx`)

- `UiElement { children: UIElementChildren<any>; tick(blink); render(): VNode|null }`. Pages, controls and displays all
  implement it. The UI is a tree of `UiElement`s.
- `UIElementChildren<T>` wraps a named child map. It offers `get(key)`/`set` (typed through a
  `type XxxPageTypes = {...}` map), `walk(fn)` (recursive), `getallFlat()` (depth-first, in insertion order),
  `getall()`, and `static forList(list)` (keys become `i0..iN`). `NO_CHILDREN` is the empty singleton.
- `Page` is a *full screen* (top-level container). It adds `onInteractionEvent(evt): boolean`, `isEnterAccepted`,
  `isLeft/RightCursorActive`, `left/rightPageName`, `isMessagePageShown` and `hasStatusline`. Implemented by `MainPage`,
  `FiveSegmentPage`, `FourSegmentPage`, `NullPage` and `WelcomePage`.
- `PageSide { LeftPage, RightPage }`.

### Page base classes

| class             | file                           | what                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
|-------------------|--------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `SixLineHalfPage` | `pages/FiveSegmentPage.tsx`    | One half-screen page (11 cols x 6 rows). Abstract `name`, `children`, `cursorController`, `render()`. Has `numPages`/`currentPage`/`setCurrentPage(n)` (clamped) for sub-pages, `scanLeft/scanRight()` (default false), `protected requiresRedraw` + `redraw()`, and `tick()` that calls `redraw()` once when flagged. **Almost every normal page extends this.** `showLastPage()` shows the last sub-page; the tree calls it after a turn back, and a page that cannot tell its number of pages yet overrides it (#525). `left()` tells the page that another page of the tree takes its place (#720).                                                                                                                                       |
| `FiveSegmentPage` | same                           | A `Page` showing `lPage` + `rPage` (both `SixLineHalfPage`) + `StatusLine`. Has no page tree. Used for the self test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `SixLinePage`     | `pages/FourSegmentPage.tsx`    | Full-width 6-line page with its own `lCursorController`/`rCursorController`, plus `msg()` and `enter(): boolean`. Used for `MessagePage`, `SuperNav1Page`, `Set0Page` and the startup pages.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `FourSegmentPage` | same                           | A `Page` wrapping one `SixLinePage` + `StatusLine`. Its ENT order is left ctrl → right ctrl → `page.enter()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `SevenLinePage`   | `pages/OneSegmentPage.tsx`     | Full 7-line page with no status line. Used only by `SuperNav5Page`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `WaypointPage<T>` | `pages/right/WaypointPage.tsx` | `SixLineHalfPage` for APT/VOR/NDB/INT/SUP. Holds `facility` (a `T`, a `NearestWpt<T>` or null) and `ident`. Abstract `getMemory()` (e.g. `props.memory.aptPage`), `getScanlist()`, `getNearestList()`. Implements SCAN (`ScanHandler`, which speeds up the longer the knob is turned (3-21), then flows into or out of the nearest list; from a typed ident without a match it starts at the last match, which a step without a neighbor shows, #202, #642, and in the nearest list when that one was a nearest waypoint, #714) and `changeFacility()`. A page left on an ident without a match gives it up for the last match (`left()`, #720, below). Props variants: `WaypointPageProps` (`facility`, a temporary or confirm display that does not write memory unless it is a NearestWpt) and `ActiveWaypointPageProps` (`facility`, `idx`, for the ACT page). Helpers: `unpackFacility`, `isNearestWpt`, `isWapointPage` (sic). |

### MainPage (`pages/MainPage.tsx`): the real UI after startup

- `children = NO_CHILDREN`. MainPage ticks and renders everything itself. It owns:
    - `leftPageStack` / `rightPageStack` (`PageStack`). Element 0 is the knob-selected *base page*. Pushed entries carry
      a `parent` (`push(page, parent)`). `parentRemoved(parent)` drops children of a popped page from the *other* side's
      stack, e.g. the ALT page left pushes `Nav4RightPage` right with `parent=altPage`, and a waypoint confirm page on
      the right has the editor's page as parent.
    - `overlayPageStack` (`OverlayStack` of `SixLinePage | SevenLinePage`). Full-screen overlays: `MessagePage`,
      `SuperNav1Page`, `SuperNav5Page`, `Set0Page`. While shown, `leftRef`/`rightRef` get `d-none`.
    - `leftTreeController` / `rightTreeController` (`PageTreeController`).
- API used by pages: `getLeftPage/getRightPage/getOverlayPage`, `setLeftPage/setRightPage` (replace the base page and
  sync the tree; `setRightPage` first tells the right base page that it is left, #720), `continueOnRightPage(page)` (the same for a
  page that goes on with the entry of the one shown: the creation form of APT 1, which is no leaving), `replaceLeftBasePage(page)` (the EFB load of FPL 0, #395: closes every page pushed on the left and
  the right-side children of the old base page, then sets the page as the left base page),
  `pushLeftPage/pushRightPage/pushPage(page,parent,side)`, `popLeftPage/popRightPage/popPage(side)`,
  `pushOverlayPage/popOverlayPage`. Pages reach MainPage with `this.props.pageManager.getCurrentPage() as MainPage`.
  This cast is everywhere.
- Super pages, in `checkIfSuperPageIsShown()` (runs on every set/push/pop):
    - Both sides `instanceof Nav1Page` → push `SuperNav1Page`.
    - Both `Nav5Page` → `SuperNav5Page`.
    - Left is `Set0DummyPage` → `Set0Page` (SET 0 is full screen; the dummy only marks the tree position).
    - While a super page is shown, the knobs (cursor off) still move the underlying tree controllers.
- Rerender: setting a page only flags `rerenderLeftPage/RightPage/OverlayPage`. `MainPage.tick` then draws the page, a half
  page by its `renderInto()` ("Tick / redraw discipline").
- `tellShownLeftPage()` calls `SixLineHalfPage.shownAgain()` on a left page that shows after a key while it did not
  before: the MSG page or a page pushed over it is gone, or the page is new. It runs after the key has acted, so the
  state the key leaves the cursor in counts (CRSR closes the MSG page and then toggles the cursor beneath), and in the
  display tick for what changes the pages without a key. Only the FPL pages use it (#674, see the lists below).

### PageTreeController (`pages/PageTreeController.ts`, `pages/PageTrees.ts`, `pages/WaypointPageTree.ts`)

- `PageTreeController.ts` holds the controller, the `PageTree` type and `filterPageTree`, and imports no page. The trees
  are in `PageTrees.ts` (`LEFT_PAGE_TREE`, `RIGHT_PAGE_TREE`) and `WaypointPageTree.ts` (`WAYPOINT_PAGE_TREE`: APT, VOR,
  NDB, INT, SUP, the last groups of `RIGHT_PAGE_TREE`), so that a page that owns a controller closes no import cycle
  through it (#557). The build fails on an import cycle in `src/` (`rollup.config.mjs`).
- `LEFT_PAGE_TREE` (8 groups, outer knob): TRI(0-6), MOD(1-2), FPL(0-25), NAV(1-5, with `Nav4LeftPage`), CAL(1-7), STA(
  1-5), SET(1-10, then `Set0DummyPage`), OTH(1-10).
- `RIGHT_PAGE_TREE` (10 groups): CTR(1-2), REF, ACT (`ActPagePage`), D/T(1-4), NAV(1-5, with `Nav4RightPage`), APT(1-8),
  VOR, NDB, INT, SUP.
- `movePage(dir)` = outer knob (wraps around). `moveSubpage(dir)` = inner knob. It first steps through the current
  page's own `numPages`, then moves to the next or previous class in the group. Going backwards lands on that page's
  *last* sub-page: the tree creates the page and calls its `showLastPage()` (#525). TRI 2, TRI 4 and TRI 6 do not know
  their pages while the search runs, so they remember the request and open the result on its last page.
- `subPageIndices` remembers the page of each group that was viewed last (3-12). On the right a waypoint page shown for
  approval counts as a view, however the approval ends, and so does the page beneath once it shows again (the KLN 89
  trainer, 2026-12-29, #692): `MainPage.tellViewedRightPage()` compares the page viewed before every key
  and tells the right controller (`pageViewed`). A Direct To that puts NAV 1 there in the same key leaves the
  approval's page as the last one viewed. It puts NAV 1 there unless NAV 1 is on the left (3-28) or Super NAV 5 shows again
  once the Direct To page has gone (#728). 
- **Super NAV 5 is one page object** (`MainPage.superNav5`, #730) from when NAV 5 first shows on both sides until a side leaves
  it (`updateSuperNav5`). A page pushed over a side takes it off the overlay stack without destroying it, so that its
  cursors, its menu and its declutter come back, as on the KLN 89's NAV 4. Said on their own: D-> ends the declutter
  (`endDeclutter`), and when it shows again it follows the
  position of the knob (`followKnob`): the scan window is back on the active waypoint, and with the knob out the menu is
  closed. Under the MSG page nothing changes. Super NAV 1 and SET 0 are built anew each time.
- **Leaving a page** (#720): both knobs call `left()` on the page before they build the next one, which may read the same memory
  (APT 1 to APT 2). `WaypointPage.left()` calls `WaypointPageState.showLastMatch()`: an ident without a match gives way to the last
  waypoint matched, with its place in the nearest list, or to the empty ident of the type. The Pilot's Guide is silent; the
  KLN 89 trainer, 2026-12-31, and the maintainer's ruling of that day that every page follows it. The inner page of an approval or of ACT
  does not show the memory (`followsMemory`) and leaves it alone. No leaving, so that the typed ident stays: a page pushed over
  the page (ALT, an approval, a page on the left such as D->), the message page, and the inner knob in a group with one page.
  A waypoint set in the state clears `lastMatch`, so a page whose waypoint was deleted has nothing to give back (#487).
  A waypoint page then also cancels the look-up of its ident selector (`WaypointPage.cancelLookUps`, on APT 3 the one of the
  runway list), so that an answer still to come changes nothing (#726).
- `createPage(type)` = `new type(this.props)`. **Pages are recreated on every knob step.** Instance state is lost, so
  durable state lives in `props.memory` (`VolatileMemory`: `aptPage`, `vorPage`, `ndbPage`, `intPage`, `supPage`,
  `navPage`, `fplPage`, `dtPage`, `triPage`, ...) or in `userSettings` (the ALT page's ALERT and WARN, #259; what a
  power cycle keeps, such as the TRI and OTH figures, #192).
- The tree position is found with `instanceof` (`getPageIndices`). Every slot must therefore be a *distinct class*. That
  is why `Fpl0Page...Fpl25Page` are trivial subclasses of `FplPage({page:n})`, and why NAV 4 is split into
  `Nav4LeftPage`/`Nav4RightPage` (they differ in `getPageSide()`). Nav1/2/3/5 are the same classes in both trees.
- Plane-setting pruning happens before the controller is built: `buildLeftPageTree`, `buildRightPageTree` and
  `buildWaypointPageTree` filter a copy of their tree by page class (`filterPageTree`). Without airdata the left tree loses
  OTH 9/10; without a fuel computer OTH 5-8. The module-level arrays are never changed, because every power-on, ACT visit
  and waypoint confirmation builds a new controller over them (#90). Without `Input.ExternalSwitches.AppArmSwitchInstalled`
  `removedWaypointPages` removes APT 8 from the right and the waypoint tree, and so also ACT 8 and APT 8 of a waypoint
  confirmation (3-49, #133).
- `FLR_PAGE_TREE` (one group: `Flr1Page`, `Flr2Page`, `Flr3Page`) is the tree of the fictional failure pages (#458). It is
  not part of `LEFT_PAGE_TREE`: only the `FAILURES` button of SET 10 opens it, through `MainPage.openFailurePages()`,
  which pushes `FlrPage` on the left (the button first turns the cursor off, so that the outer knob turns the pages again
  after the close). `FlrPage`, `Flr1Page` and the tree are in `pages/left/Flr1Page.tsx`; `Set10Page` does not import the
  file. `FlrPage` is a
  custom page tree controller like the ACT page: the inner knob moves between FLR 1 to 3, and the outer knob is not
  handled, so the pushed page is popped and the event dispatched again (the KLN 89 trainer behavior above).
  FLR 1 holds the `MtbfEditor` (three digits and `H`, 0 or CLR is OFF), the battery's charge in percent (`Battery.displayPercent`)
  and the `SERVICE?` button, which asks `CONFIRM?` and then installs a new battery, repairs everything (`failures.repairAll()`), sets the clock (`GPS.serviceClock`) and shows
  `SERVICED` on the status line. FLR 2 and FLR 3 share `FailureListPage`: a static heading and a `List` of
  `ConfirmListItem`s (`controls/ListItem.tsx`: an entry that shows a flashing prompt of its own in its place, asked by
  CLR on FLR 2 and by ENT on FLR 3, confirmed by ENT, withdrawn by CLR). The lists come from `failures.activeList()` and
  `failures.inactiveList()`, sorted by FLR name, and rebuild in the next display tick after a `failureChanged` event,
  whoever caused it. The pages are recreated on every knob step like any other page; the state is the failure settings.
- `CustomPageTreeController` / `isCustomPageTreeController(page)` (`"pageTreeController" in page`). `ActPagePage` and
  `WaypointConfirmPage` own a private `PageTreeController(buildWaypointPageTree(props), innerPage, ...)`, so the right inner knob
  browses APT 1-8 (APT 1-7 without the approach arm switch) etc. *of that waypoint* instead of the main tree. They copy
  `name`/`numPages` from the inner page in `pageChanged`.

### Naming conventions

- Class: `<Group><n>Page`, e.g. `Apt7Page`, `Nav5Page`, `Oth3Page`, `Ctr2Page`, `Dt4Page`, `Tri0Page`, `Set10Page`.
  Single-page groups have no number: `VorPage`, `NdbPage`, `IntPage`, `SupPage`, `RefPage`, `ActPagePage`.
- Variant halves composed inside a wrapper page:
    - `Dt1FplPage`/`Dt1OtherPage`. `Dt1Page.tick` swaps between them depending on whether the left page
      `instanceof FplPage`. It reassigns `children` and `cursorController` and sets `requiresRedraw`. The values the
      three `Dt*FplPage`s show beside the plan's waypoints come from the core's `flightplanColumn`
      (`klncore/src/data/flightplan/FlightplanColumn.ts`), which the KLN 89's FPL pages share; each page keeps its
      result array and asks only up to the largest index it shows.
    - `Apt2DBPage`/`Apt2UserPage` (database vs user waypoint; both are children of `Apt2Page`, toggled with `d-none` +
      `isReadonly`).
    - `Apt3MapPage` + `Apt3ListPageContainer`/`Apt3ListPage`/`Apt3UserPage` (`Apt3Page` sums their `numPages`).
      `Apt3ListPage` lists every runway of the airport, longest first (#566: the KLN 89 trainer lists all, where KLN 90B
      3-44 says up to five), with the surface and lighting texts of the core's `klncore/src/data/navdata/RunwayTexts.ts`.
      Other airport pages use core code too: APT 1 the core's `AirportNameFormatter` (`klncore/src/data/`, which takes
      the name's length), APT 2 the core's `TimezoneService` (`klncore/src/services/`), APT 4 `formatFrequency` and
      `isAfis` of the core's `klncore/src/data/navdata/Frequencies.ts` (#481), and APT 5 the core's `RemarksManager` (Core 7).
- Full-screen companions are prefixed `Super` (`SuperNav1Page`, `SuperNav5Page`, with controls `SuperNav5Left/Right`,
  `selects/SuperNav5*`).
- Startup: `WelcomePage`, `SelfTestLeftPage`/`SelfTestRightPage`, `TakehomePage`, `VFROnlyPage`, `ObsWarningPage`,
  `AiracPage`.
- Temporary pushed pages: `DirectToPage` (name `"DIR  "`), `AltPage`, `DuplicateWaypointPage` (name `"     "`),
  `WaypointConfirmPage`, `WaypointTypePage` (name `"     "`, the EN ROUTE?/SID/STAR? question of #77).
- `name` is exactly 5 chars and is shown in the status line: `"APT 2"`, `"D/T 1"`, `` `FPL${n.padStart(2)}` `` →
  `"FPL 0"`/`"FPL10"`. When `numPages > 1`, MainPage shows `name[0..3] + "+" + name[4]`, e.g. `"APT+3"`. This is the
  real unit's "+" multi-page indicator.

## UI 2. Input handling

### Event flow

1. MSFS H events → `KLN90B.onInteractionEvent(args)` → `KLN90BCore.onInteractionEvent(args)`. Event names are in
   `src/HEvents.ts`, for example:
    - `KLN90B_LeftLargeKnob_Left` = `EVT_L_OUTER_LEFT`
    - `..SmallKnob..` = INNER
    - `KLN90B_LeftCursor_Toggle` = `EVT_L_CURSOR`
    - `EVT_ENT`, `EVT_CLR`, `EVT_MSG`, `EVT_DCT`, `EVT_ALT`, `EVT_R_SCAN`, `EVT_APPR_ARM`, power and brightness
    - internal ones: `EVT_R_SCAN_LEFT/RIGHT`, `EVT_KEY = "KLN90B_Internal_Key:"`
2. When `hardware.isScanPulled` (toggled by `EVT_R_SCAN`), right inner left/right is rewritten to
   `EVT_R_SCAN_LEFT/RIGHT`.
3. Then `hEventPublisher.dispatchHEvent` and `pageManager.onInteractionEvent(evt)` → `PageContainer` →
   `currentPage.onInteractionEvent(evt)`. Everything is wrapped in try/catch → `ErrorEvent` → `ErrorPage` overlay.

### Return-value convention

- Knob, CLR, CRSR and keyboard handlers return `boolean` (true = handled).
- ENT returns `Promise<EnterResult>` (`pages/CursorController.ts`), one of:
    - `Not_Handled`
    - `Handled_Keep_Focus` (stay on the field, e.g. invalid input or deleting a list item)
    - `Handled_Move_Focus` (the CursorController then calls `outerRight()` to advance to the next field; on the last
      field the cursor stays, because the outer knob stops at both ends of a page, 4-3, #218)
- The CursorController leaves the cursor where it is after `Not_Handled`: a field whose value changes as the knob turns
  has nothing to accept (#354). Only the self-test page builds its controller to move on after every ENT (3-6, 3-7).
- The top level ignores the result. Inside MainPage, "not handled" is meaningful.

### MainPage dispatch rules (`MainPage.onInteractionEvent`)

- **Order of precedence for knobs:** overlay page → cursor-active page → tree navigation. The MSG page is the
  exception: the knobs, the pull and the push of the right inner knob (#721) and CRSR close it first and act on the page
  beneath, and CLR on it is ignored (#333).
- Outer knob with cursor off: on the base page → `treeController.movePage(±1)`. On a pushed page (DCT, confirm, ...) → *
  *pop it and re-dispatch the same event** (KLN 89 trainer behaviour). An overlay is never popped that way: with its
  cursor on, the knob goes to its cursor controller, and a knob that the focused field refuses does nothing (#336; the
  KLN 89 trainer, 2026-10-09, T5, checked the inner knob on a prompt). With its cursor off, the MSG page closes and the
  knob acts on the page beneath (the MSG exception above, #56), and a super page passes the knob to the tree controller of its side.
- Inner knob with cursor off: `isCustomPageTreeController(page)` → `page.pageTreeController.moveSubpage`. Otherwise base
  page → `moveSubpage`, otherwise pop and re-dispatch.
- `EVT_R_SCAN_*`: with the right cursor off → `page.scanLeft/Right()`. With the cursor on it *falls through* to
  inner-knob behaviour. The cursor is the one the pilot sees (`isRightCursorActive()`): with an overlay shown, the
  overlay's own right cursor decides, not that of the right page beneath (#394).
- `EVT_R_SCAN` (the pull or push itself; `hardware.isScanPulled` is already toggled) →
  `SuperNav5Page.followKnob()` when Super NAV 5 shows, else not handled. A pull
  with the menu open (its right cursor on) closes the menu and shows the scan window. The scan starts on the active waypoint
  and wraps, with an active waypoint outside FPL 0 as a step between the last and the first one (#733, #736). The menu and the window never meet:
  the right CRSR does nothing on Super NAV 5 while the knob is pulled (`SuperNav5Page.menuPressed`; the KLN 89 trainer,
  2026-12-31, and the maintainer's ruling of that day, which replaces the one of #394; #731).
- `EVT_L_CURSOR`/`EVT_R_CURSOR` → with an overlay shown, `toggleCursor()` of the overlay's cursor controller of that
  side (the right one of Super NAV 5 through `menuPressed`, above). Otherwise `SixLineHalfPage.cursorPressed()` of that side, which toggles the cursor by default. `MakeRoomPage`
  overrides it to cancel its question as CLR does (checked in the KLN 89 trainer, 2026-10-23, #385).
- `EVT_ENT` → `handleEnter()`:
    1. If left `isEnterAccepted()` → left.enter; else if right accepts → right.enter. A waypoint editor that waits for
       its creation page on the right does not accept ENT, so ENT reaches that page (#262).
    2. Otherwise try left.enter, then right.enter.
    3. Overlays → `overlay.enter()`.
- `EVT_CLR` → the overlay's `clear()` if an overlay is shown. Otherwise the half pages: like ENT, a side that holds an
  open entry (`SixLineHalfPage.hasOpenEntry()`: by default a focused field that `isEntered`, that is an open edit or a
  DEL question) takes CLR first. A `WaypointConfirmPage` shown for an editor on the right side counts as an open entry
  too, because the right page has no cursor of its own while it waits for the approval (#359); the confirmation of a
  left-side editor does not while that editor's page is the left page, since the left cursor sits on that editor.
  While the `WaypointTypePage` of #77 covers the flight plan page, the confirmation of the FPL row reports an open
  entry too, and the type page always does (`hasOpenEntry()` is true), so both sides hold one and the question takes
  CLR first. So an open edit on the right is not overtaken
  by the left page answering CLR (FPL with its cursor off asks DELETE FPL?). That priority applies only to the half pages, never to an overlay. It goes
  to the right page only when the right side holds an open entry and the left does not; otherwise the order is left,
  then right (`left.clear() || right.clear()`). When both sides hold an open entry the left goes first. `FiveSegmentPage`
  does the same for its two halves (#307). APT 7 and APT 8 count a selection step (every step after the procedure list)
  as an open entry too, so it takes CLR before FPL 0's DELETE FPL? (#383). The room question on the left
  (`MakeRoomPage`, #222, #380) always counts as an open entry, so CLR cancels it also while the right page is on such
  a step (a procedure load into a full FPL 0 asks it from such a step; an FPL 0 insert can ask it next to one). The CLR of a
  waypoint editor whose creation page is open (`WaypointEditor.clear`, which closes an open entry on the right first,
  #307) asks `hasOpenEntry()` only of the creation page or a page pushed above it, so APT 7 and APT 8 never reach it.
  `DirectToPage.clear` blanks a default or an entry, and on the blank field, with the cursor on, it closes the page
  (the KLN 89 trainer, 2026-12-16, #607). The page beneath keeps its cursor. What was open there is closed by D-> itself
  (#750), and an ident whose waypoint was being created is dropped now (`CursorController.dropOpenEntry`), so that the next ENT
  does not act on it (#483). Only FPL 0's `MOVE ?`
  (#746) and a procedure header's `DELETE ...?` (#747) stay open (`Field.keepsQuestionUnderPage`; the KLN 89 trainer).
- `EVT_MSG`, `EVT_ALT` and `EVT_DCT` (#750) close the same on the left page at the key, by `MainPage.closeLeftEntry()`. D->
  takes the offer of the OTH 3 question's waypoint (`DirectToPage.offer`) before it closes that question: a half-typed entry gets its old value back and `DEL` goes,
  on OTH 3 with its waypoint page on the right (#752), the cursor staying on its field (the KLN 89 trainer, 2026-12-28 and
  2026-12-31; the maintainer, 2027-01-01; #747). An entry that waits for an approval which `endShownEntry` leaves stays, and so
  does one whose waypoint is being created on the right; after D-> that one goes when CLR leaves the Direct To page. An entry
  closed while its ident is still looked up drops the answer: it counts only while its look-up is still the field's own
  (`WaypointEditor.lookUp`). On the right page the keys end, besides an entry whose approval or list shows (`endShownEntry`),
  one whose ident is still looked up (`MainPage.dropRightLookUp()`, #697); an ident being typed there stays open.
- `EVT_MSG` and `EVT_ALT` first drop a Direct To page (`MainPage.dropDirectToPage()`; the KLN 89 trainer, 2026-12-06 and
  2026-12-31; the maintainer, 2027-01-01; #751), so that the page beneath shows after them; ALT on a Direct To page over the
  ALT page drops both and opens the ALT page anew. With the page's cursor off only MSG drops it in the trainer, which is taken
  for a defect (#718): here both keys do. An ident still looked up is dropped with the page. The page stays while its waypoint
  is being created.
- All three keys tell the left page that another page comes over it (`SixLineHalfPage.covered()`). The FPL pages then turn
  the cursor off on `DELETE FPL?`, which takes the question away (#505), and show from the active leg afterwards (#674; the
  KLN 89 trainer, 2026-12-28 and 2026-12-31; #748).
- `EVT_MSG`, `EVT_ALT` and `EVT_DCT` first end an entry whose approval or Duplicate Waypoint page shows
  (`MainPage.endShownEntry()`; the KLN 89 trainer, 2026-12-29, #694): the field gets its old value back and keeps its
  cursor, the waypoint page becomes the right base page and its waypoint the type's own, and the Duplicate Waypoint page goes.
  D-> then drops a Direct To page that was beneath and opens a new one. For the waypoint of NAV 4 beside the ALT page both
  pages close with the approval (one of the three beneath them then shows again in place of the waypoint page), and for
  the REF of a new user waypoint its creation.
  Two approvals stay: the one of the waypoint the Direct To page offers by itself, which goes with its page under MSG and ALT
  (#751), and the one of a reference waypoint (5-21). The question of a deletion (5-20) is no such entry. `EVT_DCT` on the Direct To page ends nothing, it is that page's own key.
- `EVT_MSG` → push `MessagePage`, or call `MessagePage.msg()` to page through. It pops itself after the last page.
- `EVT_DCT` → close the MSG page first if it is shown (#335), then push `DirectToPage` left, or `directToPressed()` if
  it is already shown (toggles ACTIVATE in OBS).
- `EVT_ALT` → close the MSG page first if it is shown (#335), then toggle `AltPage` left, plus `Nav4RightPage` right
  with its cursor forced active.
- `EVT_APPR_ARM` → `modeController.armApproachPressed()`.

### CursorController (`pages/CursorController.ts`)

- Each half page owns one; `SixLinePage` has `lCursorController` and `rCursorController`. `NO_CURSOR_CONTROLLER` is a
  shared instance for pages without fields. Built with `new CursorController(this.children)`.
- Fields are obtained by `children.getallFlat().filter(isField && !isReadonly)` and **recomputed on every call**.
  Toggling `isReadonly` (or `setVisible` on a `Button`) therefore adds or removes a field live.
- A field that turns read-only under the cursor loses it to the field that takes its position (#217). A field with
  `keepsCursorWhenReadonly` keeps it: it stays in the list only while the cursor is on it, so the outer knob goes to the
  field next to it as before and does not come back. The OBS course (`ObsDtkElement` on NAV 3 and Super NAV 5, MOD 2) sets
  it when the unit begins to read the course from the indicator; the inner knob is then taken and changes nothing. When
  OBS mode ends, or field 2 of Super NAV 5 hides the course (#500), the cursor moves on (the KLN 89 trainer, 2026-12-28;
  the maintainer, 2026-12-28; #675).
- **Cursor order = depth-first insertion order of the children map.** Declaring children in a different order changes
  the CRSR sequence. Nested sub-page children (e.g. `Apt2Page.dbPage/userPage`) are included.
- `toggleCursor()` returns false when there are no fields, while `setCursorActive(true)` throws then. A page that turns
  its cursor on when it opens checks first that a field can take it (`AltPage` with the air data baro and altitude
  alerting disabled opens with the cursor off, #399). The cursor does not remember where it was: each time it
  comes on, `setCursorActive` starts it on the page's start field (`setDefaultCursorField(n)`,
  `setDefaultCursorFieldToLast()`), or on the field `setStartFieldProvider` names, which the list pages use for the top
  visible entry of a scrolled list (`List.topVisibleField`, #355). `focusIndex(i)` moves a cursor that is on.
- With the cursor on:
    - outer knob moves between fields, unless the focused field `isEntered`, in which case the field receives the outer
      knob (moving within an editor). An entered field that refuses the knob (a DEL question) is unfocused, which
      withdraws its question, and the cursor moves on; at the first or last field the question goes and the cursor stays
      (#317);
    - inner knob → `field.innerLeft/Right()`;
    - `enter()` → `field.enter()`;
    - `clear()` only if `field.isClearAccepted()`.
- `refreshChildren(children)` must be called when the child *instance set* changes (dynamic lists). `isEnterAccepted()`
  drives the blinking `ent` in the status line.
- `Field` interface = `CursorHandler` (`outerLeft/outerRight/innerLeft/innerRight/enter/clear/keyboard(key)`) +
  `UiElement` + `isFocused`, `isEntered`, `isReadonly`, `isEnterAccepted()`, `isClearAccepted()`, `setFocused()` and
  the optional `keepsCursorWhenReadonly`.
- **Duck typing:** `isField(el)` is `"isReadonly" in el`. Similar checks: `isListItem` (`"isItemFocused" in el`),
  `isWapointPage` (`"facility" in page`), `isCustomPageTreeController` (`"pageTreeController" in page`). Adding a
  property with one of these names to an unrelated class changes routing.

### Keyboard mode (PC keyboard input)

- `PageContainer.setupKeyboard()` is driven by a left click on the status line row (`isWithinY(...,6)`) over the "CRSR"
  text: chars 1-5 for left, 18-22 for right. It only works while that side's cursor is active and the page
  `hasStatusline()`.
- The H events `EVT_L_KEYBOARD` and `EVT_R_KEYBOARD` (#83) reach `KLN90BCore.toggleKeyboard(side)`, which turns a cursor
  that is off on with that side's CRSR first and then toggles keyboard mode. They do nothing, no CRSR either, where the
  click cannot enter it because no CRSR field can show: without a status line (Super NAV 5, the Turn-On page, the unit
  off) and on the MSG page, which stays open (#636).
- The click focuses the invisible input (`Coherent.trigger('FOCUS_INPUT_FIELD')`), and the status line shows `KYBD`
  flashing. Right click, Esc, blur, the cursor turning off or a page without a status line (Super NAV 5, #636) leave
  keyboard mode (`resetKeyboard`).
- Key codes are published as bus `keyboardevent` (`KeyboardEventData{side,keyCode}`). `KLN90BCore.handleKeyboardEvent`
  maps them back to H events:
    - Enter → ENT
    - PgUp/PgDn → inner knob right/left
    - Backspace/End → outer left
    - Home → outer right
    - Del → CLR
    - A-Z/0-9/numpad → `EVT_KEY + side + ":" + key`
- `services/KeyboardService.routeKeyboardEvent` (called first in every `Page.onInteractionEvent`) →
  `cursorController.keyboard(key)` → `field.keyboard(key)`. If that returns true it auto-advances with `outerRight()`.

## UI 3. Controls and rendering

### Rendering technique

- Plain DOM text in `<pre>` blocks with the custom TTF font `KLN90B` (`kln90b.ttf`, built from `font/matrix.glyphs`,
  see [font.md](font.md)). Each glyph is a 9x13 "pixel" cell scaled by `$zoom-factor: 4` (font-size 44px, line-height
  52px). There is no canvas for text.
- Layout is a **character grid**. The JSX writes literal rows with `<br/>` and spaces as `&nbsp`, and values are padded
  with `padStart`/`padEnd` so columns line up.
    - Full screen: 23 cols x 7 rows (`$xChars`, `$yChars`).
    - Half page: 11 cols x 6 rows. `.left-page` sits at x=0; `.right-page` sits at x=11.5 chars, with a 1px left border
      plus half-char padding.
    - Row 7 is the status line (`.statusline`, `top = 6*charHeight`, border-top).
- Constants are mirrored in `src/data/Constants.ts` (`ZOOM_FACTOR=4`, `CHAR_WIDTH=9`, `CHAR_HEIGHT=13`, `MARGIN_X=4`,
  `MARGIN_Y=3`, and the rows of a map glyph `CHAR_HEIGHT_MAP=7`). **They must stay in sync with the SCSS.**
- The font maps special KLN glyphs onto spare Latin-1/Greek/Cyrillic code points; [font.md](font.md) lists them and
  explains the tables the fonts are built from.
- `klncore/src/data/Text.ts` `convertTextToKLNCharset()` strips everything except `A-Z 0-9 space -`. Use it for database strings
  such as city names.
- Inverse video: CSS class `inverted` (green background, black text). `Inverted` (`controls/Inverted.tsx`) is a JSX
  wrapper for static inverse text.
- Flashing: `TickController.tickDisplay` passes `blink=true` on every 4th 250 ms tick. Elements toggle `blink` (text
  transparent) or `inverted-blink` (cancels inverse) in their `tick(blink)`. `controls/Blink.tsx` is a flashing inverse
  text element. Focused `Button`/`ListItem`/editor chars use `inverted` + `inverted-blink`; a focused `SelectField` is
  steadily inverted.

### Tick / redraw discipline (important)

- `TickController` (`@klncore/TickController`): display tick 4 Hz (`TICK_TIME_DISPLAY=250`), calc tick 1 Hz, fast tick 10 Hz, signals at 16 Hz.
- **The rule: DOM changes happen only inside `tick`/`redraw`, never in input handlers.** This emulates the slow CRT.
  Handlers mutate fields such as `textDisplay.text = ...`, `requiresRedraw = true` or `rerenderXxx = true`, and the next
  tick writes the DOM.
- Tick traversal: `PageContainer.tick` → `page.tick(blink)` + `page.children.walk(el => el.tick(blink))`. MainPage
  instead ticks the status line, then either the overlay or both half pages, each with `children.walk`.
- Pages with live data set `this.requiresRedraw = true` in `tick()` before `super.tick()` (Nav2Page, Nav4Page,
  Nav5Page).
- **A page is shown by `renderInto(container)` of `SixLineHalfPage`, never by `render()` alone** (#724, #754). A covered
  page lives on, but it is rendered anew when it shows again, and `render()` builds its elements as it writes them, not
  as `redraw()` last left them. `renderInto` therefore requests a redraw of the page and of every page among its
  `children`. `MainPage` and the pages that hold an inner page (FLR, ACT, APT 3, APT 7, APT 8, D/T, the approval) use
  it, and no page requests the redraw in its own `render()`. So what a page hides belongs into its `redraw()`, not behind a
  flag of what it drew last. `test/render/pages/PagesShownAgain.test.ts` covers and uncovers every slot of the page
  trees, each in one state, and compares the text.
- Every control guards DOM access with `TickController.checkRef(ref...)`, because refs are null while not rendered (
  hidden list rows, page not yet mounted).
- Lifecycle:
    - `render()` builds the VNode, which may be called multiple times. `tick(blink)` handles updates. `redraw()` (
      SixLineHalfPage) handles flagged updates.
    - Every page is a `DisplayComponent`, and every way a page leaves calls its `destroy()` (#96): in `MainPage`,
      `PageStack.setCurrentPage` (the page it replaces), `pop` and `parentRemoved` (the pushed pages of a removed
      parent), `OverlayStack.pop` and `remove`, and `MainPage.destroy` at power-off, which destroys every page of the
      three stacks. `PageContainer.setCurrentPage` destroys the full page it replaces (the welcome page, the main
      page). `MainPage`, `FiveSegmentPage`, `FourSegmentPage` and `StatusLine` override it to destroy their
      children.
    - A page that subscribes to the bus keeps the `Subscription` and drops it in its `destroy()` (`Oth3Page`,
      `Oth4Page`, `WelcomePage`), so the page's recreation on every knob step adds no handler. Follow that pattern in a
      new page that subscribes.
    - No `onAfterRender` is used, except in `ErrorPage` and `PanelXmlErrorPage`.

### Element catalogue (`controls/`)

- **Displays** (`controls/displays/`, read-only `UiElement`s with public mutable value fields, rendered on tick):
    - `TextDisplay(text)`
    - `DistanceDisplay(length, nm)` (null → dashes, decimals dropped when too long; comments cite which manual page uses
      which length)
    - `BearingDisplay` (`"---°"`, `flash`)
    - `AltitudeDisplay`/`ElevationDisplay`, `SpeedDisplay`, `DurationDisplay`, `TimeDisplay`, `FuelDisplay`,
      `TemperatureDisplay`, `LatitudeDisplay`, `LongitudeDisplay`, `RoundedDistanceDisplay`
    - `DeviationBar`, `SuperDeviationBar`, `ActiveArrow` (flashes during waypoint alert, 3-29), `FlightplanArrow`
      (draws nothing while the navigation is flagged, 4-7, #322)
    - Convention: null value → dashes. A value that does not fit the field shows dashes as well: a negative speed, a rate
      of 10000 ft/min or more, a duration of 100 hours or more (#257).
- **Editors** (`controls/editors/`; manual 3-14, "jump in, edit char by char, confirm with ENT"):
    - `Editor<T>` is an abstract `Field` composed of `EditorField`s (char cells with a `charset`).
    - Subclass hooks: `convertFromValue(value): number[]` and `async convertToValue(raw): T|null`. Null → status
      `INVALID ENT` with `Handled_Keep_Focus`. Optional `onCharChanged()`.
    - The first inner-knob turn sets `isEntered` (fields reset to `DEFAULT_FIELD_VALUE`, cursor on char 0). The outer
      knob then moves between chars, the inner knob changes the char, and ENT validates and calls
      `enterCallback(value)`.
    - The starting click is per editor (#311, not in `Editor.setEntered`, so the numeric editors keep their first
      choice). `WaypointEditor` gives A clockwise and 9 counterclockwise in cell 0 and runs `onCharChanged()`, so the
      first identifier that begins with it is offered (KLN 89 trainer, 2026-10-08 and 2026-10-15). `FreetextEditor` gives
      an A when constructed with `firstClickGivesA`, which the remark lines of APT 5 do and the Turn-On page does not.
    - `setValue()` updates the display unless the editor is being edited.
    - Field classes in `EditorField.tsx`: `AlphabetEditorField` (space, A-Z, 0-9), `NumberEditorField` (
      `createWithMinMax`, `createWithBlankMax`), `MonthEditorField`, `NorthSouth/EastWest/RunwaySurfaceEditorField`.
    - `FirstIdentEditorField` is cell 0 of `WaypointEditor`: the knob and the keyboard skip the blank, so the wheel runs
      A to Z, 0 to 9 and round again (KLN 89 trainer, 2026-10-15, #374). It keeps the shared charset, so a blank first
      cell (an empty field, CLR on D->/FPL rows) still shows and every index is the shared one. A blank typed with the
      raw H event is refused (`WaypointEditor.refusesKey`) before an edit opens, by `WaypointEditor.keyboard` and by
      `FlightplanListItem.keyboard` (which opens the row's edit or inserts a row before it hands a key over), so a refused
      key changes nothing.
    - Concrete editors: Bearing, Date, Distance, Elevation, Freetext, Latitude, Longitude, Magvar, NdbFreq, Radial,
      RunwaySurface, Speed, Time, VorFreq, Waypoint.
- **Selects** (`controls/selects/`; immediate-effect fields, no ENT):
    - `SelectField(valueSet: string[], index, changedCallback)`: the inner knob cycles and calls back at once;
      `keyboard()` picks a value by its text.
    - `SelectField.displayOverride` is a text shown in place of the value (dashes, or a digit the value set does not
      hold) until it is cleared. A fieldset whose value does not fit shows dashes through it, holds no value (null) and
      edits from zero, so the dashes never leak a value from behind them (#257).
    - `CdiScaleField` is the CDI scale of MOD 1 and MOD 2 (5-38), a `Field` of its own with the look of a `SelectField`: it
      has no list of values, because it shows the scale in use (`navPage.cdiScale.shown`), also on the way between two
      steps. The knob calls `CdiScale.click`, clockwise to the wider side, which goes by the mode of the moment and not by
      what the field shows (#260, #660).
    - `*Fieldset` classes (`AltitudeFieldset`, `BaroFieldset`, `BearingFieldset`, `FpmFieldset`, `FuelFieldset`,
      `SpeedFieldset`, `TempFieldset`, `TimeFieldset`, `VolumeFieldset`, `VnavFieldsets`) are plain `UiElement`s with
      one `SelectField` per digit, so each digit is its own cursor stop. They offer `setValue`/`setReadonly`.
    - `WaypointSelector` (base of `AirportSelector`, `VorSelector`, `NdbSelector`, `IntersectionSelector`) is the
      per-character ident at the top of waypoint pages. Changing a char looks up and loads the facility immediately via
      callback. A character entered after a blank cell keeps the blank before it (`AB A`) and that ident is searched
      (KLN 89 trainer, 2026-10-15, #343). Cell 0 is a `FirstCellSelectField`: the knob and the keyboard skip the blank
      there (KLN 89 trainer, 2026-10-15, #374); the charset and its indices are the shared ones.
    - Also: `NearestSelector`, `MapOrientationSelector`, `SupplementarySelector`, `ObsDtkElement`,
      `CreateWaypointMessage` ("CREATE NEW WPT AT: USER POS? / PRES POS?" buttons, shown when the ident has no match),
      `SuperNav5Field1/2/3Selector`, `SuperNav5RangeSelector`, `SuperNav5DirectToSelector`.
- **Buttons, lists, misc:**
    - `Button(text, enterCallback, clearCallback?)` with `setVisible`.
    - `List(children, height 4|5|6)` auto-scrolls to the focused `ListItem`, with `refresh(children)`. Subclasses:
      `LastItemAlwaysVisibleList` (APT 7/8) and `Apt8IafList`.
    - `SimpleListItem<T>({value, fulltext, onEnter, onDelete, onBeforeDelete, deleteText})`. CLR → shows `DEL x ?`
      flashing → ENT confirms; CLR again cancels (4-5).
    - `WaypointDeleteListItem`.
    - `FlightplanList`/`FlightplanListItem`/`EditableFlightplan` (FPL pages).
    - `Canvas`, `StatusLine`, `MessagePage`, `ErrorPage`, `PanelXmlErrorPage`, `PageContainer`, `CoordOrNearestView`,
      `AirportCoordOrNearestView`, `SuperNav5Left/Right`.

### How a page declares fields (canonical shape; see `pages/left/Set3Page.tsx`, `pages/left/Nav2Page.tsx`)

```ts
type Set3PageTypes = { runwayLength: SelectField, runwaySurface: SelectField };
export class Set3Page extends SixLineHalfPage {
  public readonly cursorController; readonly children: UIElementChildren<Set3PageTypes>;
  readonly name = "SET 3";
  constructor(props: PageProps) { super(props);
    this.children = new UIElementChildren<Set3PageTypes>({ runwayLength: new SelectField(...), ... });
    this.cursorController = new CursorController(this.children); }   // or NO_CURSOR_CONTROLLER
  render() { return (<pre>NEAREST APT<br/>...{this.children.get("runwayLength").render()}'<br/>...</pre>); }
  protected redraw() { /* push new values into children */ }
}
```

### Canvas (`controls/Canvas.tsx`)

- `Canvas(CanvasSize.HALFPAGE | FULLPAGE)` is a `<canvas>` sized from the character constants (half page 11x6 chars;
  full page 17 chars minus 5px by 7 rows, to the right of the Super NAV 5 left column).
- **NAV 5 and Super NAV 5 draw no map while the orientation has no direction,** and the orientation value is dashed: TK up
  without a track (below 2 kt, 3-35), HDG up when the configured heading input fails (#498), and DTK up without an active
  waypoint, also in the OBS mode the external switch enters then (#627; the KLN 89 trainer, 2026-12-27).
- `getDrawingContextWithOffsetCenterRangeRotation` (NAV 5 and Super NAV 5; `aircraftOffset` puts the aircraft 3/4 down in
  DTK/TK/HDG up, and in the middle north up and in an OBS mode, #738) and `...WithBoundingBox` (APT 3 runway diagram) return a `CoordinateMapDrawContext` built on an SDK
  `MapProjection`. It offers `drawLine`, `drawFlightplanLine`, `drawFlightplanArrow`, `drawArc`, `drawArcWithArrow`,
  `drawLabel` and `drawIcon` in lat/lon, with `GeoCircleResampler` for great circles and arcs.
- `MapPixelContext` plots into a **grid of lit pixels** (`klncore/src/map/PixelGrid.ts`, #577): **manual Bresenham
  pixel lines** (the comment says antialiasing could not be disabled), and the symbols and labels from the pictures of
  `font/map.glyphs`, which the bundle imports as text (`klncore/tools/glyphsAsText.mjs`) and
  `klncore/src/map/MapGlyphs.ts` parses once. A symbol darkens its lit pixels grown by one pixel in all eight
  directions before it plots them, a label its box grown by one pixel: the one-pixel dark outline of the real units,
  so what is drawn later cuts what was drawn before, and the pages draw all lines first, then the symbols and labels,
  the aircraft last. A label goes to the corner of its symbol that faces away from a reference point (the aircraft on
  Super NAV 5, the middle of the map on APT 3, a call), and flips to the other side when that box is taken and the
  other is free (`klncore/src/map/LabelPlacement.ts`, the rule of the KLN 89 trainer, which the maintainer chose for
  both units on 2026-12-08). The grid also records what is occupied: the lit pixels of the lines and the boxes of the
  symbols and labels. The KLN 89's NAV 4 uses the same drawing (kln89/docs/architecture.md, UI 9).
- `fill()` ends a map: the `Canvas` paints the grid, one `fillRect` of `ZOOM_FACTOR` by `ZOOM_FACTOR` per lit pixel,
  only when it differs from the grid it painted last. The `Canvas` keeps one context and one grid for its life, and
  `MAP_GRIDS` holds the grid by canvas element for the tests (`test/harness/render/canvas.ts`, `mapRows`).
- Users: `Nav5Page`, `SuperNav5Page`, `Apt3MapPage`.

## UI 4. Status line, messages, ENT confirmation, adding pages

### StatusLine (`controls/StatusLine.tsx`)

- Layout: `<5-char left name>|<11-char middle>|<5-char right name>` = 23 chars, inside `<pre><span class="statusline">`.
  It reads `props.screen` (the owning `Page`).
- Left and right fields show the page name, or inverted `CRSR` when the cursor is on, or flashing `KYBD` in keyboard
  mode. The middle shows the nav mode: `enr-leg`, `enr:123`, `arm-leg`, `arm:123` or `apr-leg`.
- After the mode comes:
    - `ent` flashing when `screen.isEnterAccepted()`;
    - else `msg` inverted (flashing while unread messages exist);
    - else `msg` plain while the message page is open.
- Short error messages: publish `bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO SUCH WPT")`.
  The value is typed `StatusLineMessage` (union: `INVALID ENT`, `DUP IDENT`, `NO APT WPTS`, `FPL FULL`, ...). It shows
  inverted for `STATUS_MESSAGE_TIME = 5000` ms (manual 3-10); the MSG page lists it too (see the status-line transient
  messages in Core 9, #237). Non-standard texts are cast `as any` (e.g.
  `` `d› CRS ${obs}` `` in `DirectToPage`).
- The status line also drives the annunciators `sensors.out.setMessageLight` (flashing or steady) and
  `sensors.out.setWptAlertLight` (`isWptLightOn`, #437), both on the display tick. It special-cases `"SET 0"` (blank
  mode and right name, 3-7).

### MessagePage (`controls/MessagePage.tsx`)

- A `SixLinePage` overlay. It builds pages from `messageHandler.getMessages()` (newest first, at most 6 lines per page)
  and marks the messages of a page `seen` when that page is shown, so a page the pilot never saw stays unread.
- `msg()` goes to the next page, popping at the end. `enter()` jumps to `Apt1Page` of the nearest airport (emergency
  nearest).
- Messages are added by services with `messageHandler.addMessage(new OneTimeMessage([...lines]))`.

### Waypoint ENT-confirmation flow (`controls/editors/WaypointEditor.tsx`, manual 3-14/3-15/3-28)

1. Props: `{...props, value, enterCallback, parent: this, pageSite?, offerCreation?}`. `parent` is the hosting half
   page, used for stack parenting. `pageSite` is the side where `DuplicateWaypointPage` appears. `offerCreation` is set
   only by `FlightplanListItem` (every FPL page) and `DirectToPage` (#262, step 9).
2. Inner knob → enter edit mode. Each char change runs `onCharChanged()`, which auto-completes the remaining chars from
   the first `searchByIdentWithIcaoStructs` match (3-14).
3. ENT → `convertToValue` → `findNearestFacilitiesByIdent`, filtered to exact ident matches:
    - none → `NO SUCH WPT`, or the creation page of step 9 when `offerCreation` is set;
    - several → `await DuplicateWaypointPage.selectDuplicateWaypoint()`. This pushes a list page and returns a Promise
      that resolves when a row is ENTed. CLR closes the list and the field gets its old value back (#757), as MSG, ALT and
      D-> do (#694); the Promise then never resolves.
4. `confirmValue()` sets `isAwaitingConfirmation` (the editor chars flash through `EditorField.isParentBlink`, and the
   editor keeps `isEntered` to hold the cursor). It calls
   `mainPage.showWaypointConfirmation({...props, facility, callingEditor: this}, parent)`, which pushes a
   `WaypointConfirmPage` onto the right stack. `MainPage` builds the pages the controls open (the confirmation, the
   creation page of step 9, APT 7/8 for `CHANGE SID?`/`STAR`/`APR`), so that no control imports a page (#557).
5. `WaypointConfirmPage` picks `Apt1Page`/`NdbPage`/`VorPage`/`IntPage`/`SupPage` by facility type and wraps it in its
   own page tree (see section 1). It has no scan.
6. The status line shows flashing `ent`. A second ENT → `currentValueConfirmed()` pops the confirm page and calls
   `enterCallback(facility)`. ENT on the right side reaches `WaypointConfirmPage.enter()`, which delegates to
   `callingEditor` and, when that editor is the right page's focused field (the REF field of SUP or INT), moves the
   right cursor on to the next field (#284).
   An FPL USER row can defer the approval (#77, 4-2..4-3, figure 4-7a). Before it calls `waypointEditor.enter()`,
   `FlightplanListItem.enter` reads the waiting waypoint (`WaypointEditor.pendingValue()`) and asks
   `isSidStarFlyOver` (the core's `klncore/src/data/navdata/FlyOverWaypoints.ts`), which loads the fix's airport. While that load runs, another ENT
   on the row is handled and does nothing (the in-flight guard), so the waypoint is not inserted twice. After the load
   the row checks again that the unit is still on (`PageManager.getMainPage()`), that its flight plan page is still the
   left page (ALT or D-> may have covered it) and that the same waypoint still waits (CLR or the inner knob may have
   ended the approval); if not, the ENT ends there. For a fly-over fix it pushes `WaypointTypePage` on the left with
   the flight plan page as its parent and returns `Handled_Keep_Focus`; the waypoint page stays on the right. The
   answer calls `waypointEditor.enter()` itself, with EN ROUTE as a plain insert and SID/STAR as a USER leg with
   `flyOver: true` (`setFacility`). `CursorController.enter` has returned long before, so the row moves the cursor
   itself: `refocus()` after an insert refused with FPL FULL (#240), `outerRight()` after an approval that moves on. CLR
   on the question pops it and passes CLR to the flight plan page, as CLR on the approval does (4-2 step 7).
7. Turning the inner knob or typing while waiting → `cancelAwaitingConfirmation()` (3-28). Outer knob is blocked while
   waiting. CLR → `confirmValue(null)`, which clears. When the editor is on the right side (REF of INT/SUP, the VNAV
   waypoint of NAV 4) the right page is the confirm page, which has no cursor: `WaypointConfirmPage.hasOpenEntry()`
   makes it take CLR first and `clear()` hands the key to the editor (#359). The REF to FPL confirmation keeps its
   CLR on the left: `FplPage.clear()` asks `EditableFlightplan.rejectRefApproval()` first, which rejects the waiting
   waypoint, because the focused row is not necessarily the waiting one. It reads the state of the rows
   (`FlightplanListItem.isAwaitingRefApproval()`) and lets CLR through once the row was re-entered (3-28) (#291). An
   editor with `clearBlanks: false` (the SET 1 ident) closes the edit instead and keeps the old value (#244).
8. Alternate method (3-15): ENT on a non-entered editor while a waypoint page is shown on the right adopts that
   waypoint.
9. Creation of an unknown ident (#262, 4-2, 5-16): with `offerCreation`, ENT on an ident in no database pushes
   `SupPage.createWaypointPage(props, {ident, onCreated})` on the right through `mainPage.showWaypointCreation(...)`,
   with the editor's `parent` as its parent. The
   ident and the callback are a constructor argument, not props, so they do not reach the pages the SUP page's REF
   editor pushes. That page is in its CREATE NEW WPT AT: state, with the right cursor over USER POS?, and leaves
   `memory.supPage` alone. The editor stays entered and keeps the typed ident. While its creation page is on the right
   stack (`MainPage.isInRightStack`: shown, or covered by the REF approval or duplicate list it pushed, 5-19),
   `isEnterAccepted()` is false and `enter()` returns `Not_Handled`, so `handleEnter` passes ENT to the right side.
   Once the SUP page has stored the waypoint (not on USR DB FULL) it calls `onCreated`; the editor pops the creation
   page and runs `confirmValue` for the new waypoint, so its normal approval (step 4) follows. CLR on the left (the
   left has the open entry, so it takes CLR first) goes to the right page first when that page holds an open entry (a
   latitude being typed, a REF waypoint waiting for approval); otherwise it pops the creation page with the pages above
   it and leaves the field blank and not entered. `FlightplanListItem.clear` then ends the insert with
   `onInsertDone(idx, null, null)`. The inner knob, typing, turning the cursor off and leaving the page
   (`setEntered(false)`) pop the creation page too. The pages the editor pushes get `offerCreation: false`, so the REF
   editors of SUP and INT keep `NO SUCH WPT`.
10. `confirmCurrentValue()` starts confirmation directly. Used by `DirectToPage` (pre-filled from: the FPL 0 cursor
   waypoint → the Super NAV 5 target → the right waypoint page → the active waypoint, or the missed approach on a MAP
   FROM leg → blank; every default but a non-ACT waypoint page carries its FPL 0 index, so a D-> activates that copy of
   a waypoint FPL 0 holds twice, #493) and by FPL inserts from the REF page (`FplWptEnterMode.CONFIRM`); the left cursor stays on until
   the approval or rejection (#291).

### Dynamic lists pattern (FPL, OTH, APT 7/8)

- Rebuild the item array, wrap it in `UIElementChildren.forList(items)`, then call `list.refresh(children)` *and*
  `cursorController.refreshChildren(children)`. Then `focusIndex()` if needed.
- `FplPage` creates its `CursorController(NO_CHILDREN)` first and passes it into `FlightplanList.build(...)`, which
  refreshes it.
- Newly inserted rows carry `enterMe: FplWptEnterMode` (`ROTATE_LEFT`, `ROTATE_RIGHT`, `ENTER`, `CONFIRM`, `KEYBOARD`)
  so the new row is auto-entered after the rebuild. A row marked `focusMe` gets the cursor after the rebuild; the room
  question of an FPL 0 insert uses it before it repeats the knob, key or ENT (#380).
- FPL 0 keeps the active leg in view (4-8), with the from waypoint on the page also when a procedure header lies between
  it and the active waypoint (figure 6-43; a Direct To has no from waypoint, #239). `getVisibleLegsIndices()` feeds the
  D/T pages.
- `List.refresh` resets the scroll offset to the top. `FlightplanList.refresh` keeps it over a rebuild (the core's
  `keptTop`), so that an insertion (#319) and a deletion (#647) leave the page where it was. After a deletion the blank
  row may stand in the bottom row or above it, and the rows behind it are empty (`getVisibleLegsIndices()` gives -1
  there). A plan without waypoints shows from its start. Only the view on the active leg (`tick`) goes no further down
  than what puts the last waypoint in the last row (`automaticTop`).
- An FPL page that shows again after the MSG page or a page pushed on the left covered it starts at its first row if its
  cursor is off (`FplPage.shownAgain`, `FlightplanList.showFromStart`); FPL 0 with an active waypoint in the plan follows
  the leg as always. With the cursor on, the rows and the cursor stay (the KLN 89 trainer, 2026-12-28; the maintainer,
  2026-12-28; #674).
- The row pinned to the bottom is that of the plan's last waypoint (4-8). The `*NO WPT SEQ` fence behind a MAP that ends
  the plan and the blank row are no waypoints (#652). An open entry right in front of the last waypoint takes its place
  there, so that opening an entry scrolls nothing (#646). The reference waypoint of the REF page is left out of that
  (`isRefEntry()`): its row mostly opens off the page, which scrolls to it, and the last waypoint stays under it, so that
  it is on the page while it waits and once it is approved.
- An append is typed into the blank row itself, without a rebuild. `NextBlankRow`, the last child, shows the blank
  position behind it while that entry is open (figures 4-4 to 4-6, #646). It is for the display only: no field and no
  `ListItem`, so neither the cursor nor the D/T pages see it, and `planWindow` counts it only while it shows. On a
  numbered plan an open entry counts among the 30 waypoints: `createLeg` drops the blank row when the entry fills the
  plan.

### Recipe: add a new page (as the existing code does it)

1. Create `src/pages/left|right/XxxNPage.tsx`. Extend `SixLineHalfPage`, or `WaypointPage<T>` for a waypoint page (
   implement `getMemory`, `getScanlist`, `getNearestList`). Include:
    - a `type XxxNPageTypes`
    - `readonly name` (5 chars)
    - `children = new UIElementChildren<...>({...})`, in cursor order
    - `cursorController` (`new CursorController(this.children)` or `NO_CURSOR_CONTROLLER`)
    - `render()` as a `<pre>` within 11 x 6 chars
    - `redraw()`, and a `tick()` override if the data is live
    - multi-sub-page pages set `numPages` and override `setCurrentPage`
2. Import it in `pages/PageTrees.ts` (a waypoint page in `pages/WaypointPageTree.ts`) and insert the class into the right
   group of `LEFT_PAGE_TREE`/`RIGHT_PAGE_TREE`. It must be a unique class, so subclass if the same page sits in two slots.
   A control or a page that opens a page outside the trees asks `MainPage` to build it rather than importing the page,
   or the build fails on the import cycle (#557).
3. If its presence depends on plane settings, add the class to the removed list of `buildLeftPageTree` or
   `removedWaypointPages`.
4. Keep any state that must survive re-selection in `VolatileMemory` (`src/data/VolatileMemory.ts`), because the
   instance is recreated on every knob step, and reset it in `reset()`. State that the unit keeps over a power cycle is a
   user setting (`userSettings`) instead (#192).
5. Temporary or modal pages are not put in the tree. They are pushed with
   `mainPage.pushLeftPage/pushRightPage(page, parent)` from an event or another page. Full-screen pages extend
   `SixLinePage` or `SevenLinePage` and are triggered through `pushOverlayPage`, or a dummy tree page plus
   `checkIfSuperPageIsShown`, as SET 0 does.
6. Hardware-key behaviour (MSG, D→, ALT) is hard-wired in `MainPage.onInteractionEvent`. A new button needs a constant
   in `HEvents.ts` and a `case` there.

## UI 5. Styling (`KLN90B.scss`)

- Variables: `$zoom-factor: 4`, `$xChars: 23`, `$yChars: 7`, `$charHeight: 13px`, `$charWidth: 9px`, `$xMargin: 4px`,
  `$yMargin: 3px`, `$green: #00D109` (also hard-coded in `Canvas` `fillStyle`).
- Screen arithmetic: (23x9 + 2x4) x 4 = **860**; (7x13 + 2x3) x 4 = **388**. This matches the `panel.cfg` `860,388`
  given in the README.
- Fonts: `@font-face KLN90B` → `./Assets/kln90b.ttf`. Rollup's `copyResourcesAndUpdateManifest` writes it into the
  package's `Assets/` folder from the glyph table `font/matrix.glyphs` (`tools/font/font.mts`; no font file is
  committed, see [font.md](font.md)). The maps have no font: they plot the pictures of `font/map.glyphs`.
- `#InstrumentsContainer` sets font KLN90B at `11px*4`, line-height `13px*4`, green on black, with margins.
- `.glow` (on `#pageContainer`) = `blur(0.5px) drop-shadow(0 0 1px green) drop-shadow(0 0 10px green)`. The comments
  explain that the real unit never looks sharp and its glyphs bleed.
- Layout classes: `.left-page`, `.right-page` (border-left, x = 11.5 chars), `.full-page`, `.statusline` (fixed at row
  6, border-top), `.canvas-halfpage`/`.canvas-fullpage` (`image-rendering: pixelated`), `.super-nav5-*`,
  `.nav-5-bottom-controls`, `.apt-8-iaf-list`, `.offset-left-cursor`, `.use-invert` (negative-margin overlay trick for
  FPL "USE? INVRT?" in `FlightplanList.UseInvertButton`).
- State classes: `.inverted`, `.inverted-blink`, `.blink`, `.d-none`.
- `.keyboard` (invisible full-screen input). `.errorpage` styles the JS error overlay, and the panel.xml error overlay
  `.panelxmlerrorpage` shares its look.
- Note: `.inverted-blink` and `.blink` must be declared after `.inverted` so they override it. The order is meaningful.

## UI 6. Conventions and gotchas

- **Comments like `3-14`, `4-5`, `5-2`, `3-29` are KLN 90B Pilot's Guide page numbers** (section-page; the code calls
  it "the manual"). Class doc comments usually cite the page that the page implements (`Set3Page` → 3-22,
  `DirectToPage` → 3-27, `FplPage` → 5-2). Other sources cited: the maintenance manual (tick rates, `TickController`),
  YouTube timestamps of real units, and the **KLN 89 trainer** for undocumented behaviour (pop-and-redispatch on knobs,
  ENT advances the cursor, scan with cursor on acts as the inner knob). Keep citing the source when emulating a quirk.
- Deliberate quirks:
    - laggy 4 Hz display;
    - status messages for 5 s;
    - `ent`/`msg` flashing;
    - outer knob closing temporary pages;
    - SCAN acceleration by event rate (`ScanHandler`, `SPEEDSTEP`);
    - the ACT page shows the last active waypoint or "NO ACTIVE WAYPOINT", and SCAN moves along FPL 0 and wraps,
      with a Direct To target outside the plan as a step between the last and the first waypoint (#737);
    - comments flag values that no manual page gives: the map scales of NAV 5 and Super NAV 5 are `MAP_RANGES`
      (`data/MapRanges.ts`), where 3-35 gives only the end points, 1 and 1000 NM, and the steps between are those of
      the AVsoftech KLN 90B trainer (unreliable), which the maintainer adopted (#236). A saved range that is not in the
      list loads as 40 NM (`knownMapRange`, the default of both settings).
- Formatting helpers: `padInt` (`007`), `padFixed` (`0.25`, `128.08`) and `withSign` (`+00`) from the core's
  `klncore/src/data/NumberFormat.ts` (#447, they replace npm `numerable`) plus `padStart`/`padEnd`.
  The display classes own the formatting rules. `Utils.Clamp` and `Utils.Translate` are MSFS globals. Unit type aliases
  come from the core's `@klncore/data/Units` (`Feet`, `NauticalMiles`, `Degrees`). Magnetic conversion goes through
  `props.magvar.trueToMag/magToTrue`.
- Pages often reach across to each other through MainPage: `Dt1Page` checks the left page type; `Nav5Page` draws an icon
  for the right waypoint page; `DirectToPage` reads `Fpl0Page.getSelectedWaypoint()`/
  `SuperNav5Page.getDirectToTarget()`; `FlightplanList.changeProcedure` opens `Apt7Page`/`Apt8Page` on the right through `MainPage.openProcedurePage`. Expect
  `instanceof` checks against concrete page classes, so renaming or splitting classes has ripple effects.
- Read-only toggling: hide sections with `classList d-none` in `redraw()` and set the matching fields
  `isReadonly = true` so the cursor skips them (`Apt2UserPage`). `Button.setVisible(false)` does both.
- Sub-page wrappers (`Dt1Page`, `Apt3Page`, `ActPagePage`, `WaypointConfirmPage`) replace `this.children` and
  `cursorController` at runtime and re-render into their own `ref` in `redraw()`. `Apt3Page` overrides
  `getCursorController()` instead.
- `CursorController.enter()` always advances on anything other than `Handled_Keep_Focus`. A field that wants to stay
  must return `Keep_Focus`.
- MainPage drops `props.lPage/rPage` after construction (sets them to null) so the instances can be freed. Do not read
  `this.props.lPage` in MainPage.
- `ErrorPage` catches exceptions from ticks and input and shows them on-screen. Thrown errors in pages are visible to
  the user, not silent.
