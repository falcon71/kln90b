# KLN 89B architecture reference

Companion to the KLN 89B's [CLAUDE.md](../CLAUDE.md). It covers the wiring that takes several files to see. All paths
are relative to the project folder `kln89/`, and the code lives under `src/`. What the unit shares with the KLN 90B is
in the project `klncore/`, imported as `@klncore/…` (see the root [CLAUDE.md](../../CLAUDE.md) and
[klncore/CLAUDE.md](../../klncore/CLAUDE.md)). It describes the code as of the close of roadmap session 21
(2026-12-12); check the code when this document and the code disagree, and update this document.

The KLN 89B's code follows the structure of the KLN 90B's
([kln90b/docs/architecture.md](../../kln90b/docs/architecture.md)): the same kinds of classes with matching names and
the same wiring. This document says where the KLN 89B differs and
what exists of it so far. Comments such as `3-12` in the code are page numbers in the *KLN 89/89B Pilot's Guide*
(006-08786-0000).

- Part 1, **Core**: boot, ticks, input, settings and storage, aircraft configuration, volatile memory, failure hooks,
  the aircraft inputs, the clock and the zones, the units, the navdata, the receiver, the navigation engine, the
  outputs to the aircraft, `SimVarSync`, the altitude alert, VNAV and the minimum safe altitudes, the calculator's
  trip and timers, the fuel computer, the bus monitor and the brightness, and the flight plan mirror and the EFB route.
- Part 2, **UI**: the page model, page selection, the cursor and the fields, the status column, the screen, the error
  pages, the start-up, the editors and the selects, the built pages of the page tree (the CAL pages and the SET and
  OTH pages of session 16 among them, and FPL 0 with an approach, a SID and a STAR), the
  waypoint pages and ident entry (APT 7, APT 8 and the steps of a procedure's selection and its load among them),
  keyboard mode, the NRST
  menu and the nearest pages, the messages, the ALT pages.
- Part 3, **Tests**: the harness and its stages.
- **Working assumptions**: what neither the guide nor the trainer settles.

# Part 1: Core

## Core 1. Boot and lifecycle

`KLN89B` (`src/KLN89B.tsx`) is a thin adapter between the sim's `BaseInstrument` lifecycle and the instrument. It
registers the custom element `ELEMENT_NAME` with the template id `TEMPLATE_ID` (both borrowed from the KLN 90B,
`src/BorrowedIdentity.ts`), and `isInteractive` is true so that the sim delivers H events. `Init()` calls
`super.Init()` and then `core.init(xmlConfig)`; `onInteractionEvent` calls `super` and then
`core.onInteractionEvent`. It imports `KLN89B.scss`, which the build writes as the stylesheet of the package.

`KLN89BCore` (`src/KLN89BCore.ts`) is the instrument without the sim's lifecycle: the bus, the services, the pages and
the ticks. The adapter and the tests create it. Its constructor takes a `KLN89BPlatform` (`src/KLN89BPlatform.ts`):
what the core needs from outside the sim's global APIs (`SimVar`, `Coherent` and `DataStore` stay global). Its members:
`facilityClient(bus)`, the navdata source behind the facility loader (Core 11), and the receiver's three
(`createGpsMeasurement`, `createAntennaAttitude`, `createSignalRandom`, Core 12). The sim passes `SIM_PLATFORM`: the
SDK's `FacilityLoader` as the client, the simulated measurement, the antenna attitude from the sim's SimVars and
`Math.random`, and the SDK's `FlightPlanRouteManager.getManager()` as the route manager of the EFB route
(`getRouteManager()`, Core 19). The tests pass the core's `MemoryFacilityClient`, and the exact measurement unless a boot opts in.

**The constructor** (before the aircraft configuration is available):

- Creates the one `EventBus`.
- Creates `KLN89BUserSettings`, the remark slots, the user waypoint slots, the flight plan slots and
  `KLN89BSettingSaveManager` over all four, then calls `load` and `startAutoSave` with the save key of Core 4.
- Creates the `HEventPublisher` and the `PageManager`.

**`init(xmlConfig)`** runs `asyncInit` and publishes an exception on the `error` topic (`@klncore/ErrorEvent`), so
that it reaches the error page. That holds only for an exception after step 2, when `pageManager.Init` has built the
container with the error page: one thrown before, by the parser, is logged and published, but no page exists to show
it. The KLN 89B's parser cannot throw today. `asyncInit` does, in order:

1. Parses the aircraft configuration with `KLN89BPlaneSettingsParser` (Core 5).
2. `pageManager.Init(bus)` builds the `PageContainer` and shows the `NullPage`. The problem lines of the parser are
   published as `panelXmlErrors` only now, because the page that shows them did not exist before.
3. Creates the unit's `Interconnect` and the input classes of the core, `Airdata`, `IndicatorInputs` and
   `FuelComputer` (Core 8, Core 18), takes the aircraft's capacity for a full fuel quantity the configuration leaves
   out (`resolveFullFuel`, Core 18), the receiver (Core 12) and the sensors of the navigation engine (Core 13), among
   them `KLN89BNavOutputs`, which claims the GPS SimVars and writes their null state at its construction (Core 14), and
   right after the outputs the core's tone generator `AudioGenerator` (Core 16), which every power event silences.
4. Creates the `BatteryPowerSupply` over the core's `PowerSupply` (below), **before the awaited work**, as `KLN90BCore.asyncInit` builds it
   before its restore (spec of session 8b, section 7.6): a power-on from here on shows the Power-On page, which covers
   the wait.
5. Creates the `TickController` of the core with the page manager and the `BrightnessManager` (Core 18) as its display
   tickables and no calculation yet, so that the Power-On page flashes while the boot waits.
6. Starts the `HEventPublisher`. With the engine running it powers the unit on at once (below), and then enters the
   aircraft's fuel as the pilot's fuel on board when the fuel computer does not send it (Core 18).
7. Builds the navdata access (Core 11): the repository of user waypoints, the facility loader over the platform's
   client, and the watcher of hung calls, and restores the user waypoints into the repository
   (`UserWaypointPersistor`, Core 11) before anything reads it. A slot that does not parse makes the restore add
   nothing, and the boot wipes the user waypoints at once (`wipe()`) and does not read the plans.
8. **Awaits the last active waypoint and the flight plans together** (`restoreStoredData`): the core's
   `restoreLastActiveWaypoint` (`klncore/src/data/flightplan/LastActiveWaypoint.ts`), from the setting
   `activeWaypoint`, and the core's `FlightplanStore.read()` over the slots of Core 4, as the KLN 90B's boot does; the
   plans after the user waypoints, which they may hold. A last active waypoint that cannot be loaded posts
   `WPT xxxxx Deleted`. Both race the hang time, `HANG_TIME_MS` (60 s), together: a restore that has not answered by
   then fails the self test (below), and the boot goes on without the waypoint and with empty plans, **the plans'
   slots kept** (the maintainer, 2026-12-07; design of session 10, section 6.2): nothing is written over them, a plan
   edited in that session overwrites only its own slot, the next boot that answers brings the others back, and a late
   answer is never taken and posts nothing. A hang of either half drops both. In time, the store posts the plans'
   `WPT xxxxx Deleted` (a waypoint the database no longer has, ten at most per plan, then `Other WPTs Deleted`, B-3),
   plan by plan, and builds the 26 `Flightplan` objects (`createPlans`), empty for a plan that is. **Stored data that
   does not parse** (#575's strict V2 read; design of session 10, section 6.2): when a user waypoint slot failed (step
   7) or the read rejects on a plan slot, the plans are empty, the empty state is written over every plan slot, and
   `User Data Base Lost` (B-2) is posted; a plan slot that fails keeps the user waypoints, as the KLN 90B keeps them.
   A wiped user waypoint that was the last active also posts its `WPT xxxxx Deleted`, as on the KLN 90B (a ruling of
   the build).
9. Builds the `VolatileMemory` over the engine's `NavState` on FPL 0 of the restored plans (`memory.flightplans`,
   which the `ModeController` gets too) with the restored waypoint as its last active waypoint (Core 13), the
   core's `TemporaryWaypointDeleter` right after the memory (Core 19), the
   `ReceiverClock` (Core 9), the scan lists, the magnetic model (`KLN89BMagvar`, Core 11), the `ModeController`,
   the core's `WTFlightplanSync` of the planner `kln89` right after it (Core 19), and the remark store, whose `dropMissing` then runs in the background (#563, Core 11): after the restore of the user
   waypoints, or their remarks would be dropped as missing. It builds the nearest lists and the SUA list and starts
   their `init()` in the background (Core 11). Then it builds the **`PageProps`** (`src/pages/Page.tsx`): the one
   services bag every page and control receives, as on the KLN 90B. It holds the bus, the user settings, the plane
   settings, the page manager, the hardware and the memory, and the services `unitFormat` (Core 10), `clock` and
   `timezones` (Core 9), `airdata` and `indicator` (Core 8), `gps` (Core 12), `database`, `facilityLoader`, `sidstar`,
   `facilityRepository`, `referenceAirport`, `scanlists`, `magvar`, `nearestVor`, `remarks`, `nearestUtils`,
   `nearestLists` and `nearestSua` (Core 11), `modeController` (Core 13), `messageHandler`, the core's
   `MessageHandler` of `klncore/src/data/MessageHandler.ts` (UI 13), `outputs`, the `KLN89BNavOutputs` (Core 14), and
   `audio`, `vnav`, `msa` and `altitudeMinimums` (Core 16), `trip` and `calTimers` (Core 17), `fuelComputer` and
   `busMonitor` (Core 18), and `raimSeries`, the core's `RaimPredictionSeries` over the receiver's prediction context
   (Core 12). The core's MSA grid starts to load here, in the
   background, tracked by the pending calls as `msa.json`; nothing waits for it. Every session adds to it.
10. Adds the calculations to the `TickController`: `InputsTick`, the `RaimPredictionSeries`, `forcedFixSide`,
    `BusMonitor`, `EmergencyBattery`, `CalTimers`, `Trip`, `AltAlert`, the
    five nearest lists, the SUA list,
    `NearestStateTick`, `ModeController`, `NavCalculator`, `Vnav`, `VnavAlert`, `AltitudeMinimums`, NAV 3's
    `FlightTimer`, the `CourseMessage`, the `ModeMessages`, the core's data base, RAIM and approach messages and last
    the message handler; as its fast tickable the 10 Hz `FastNavigation`; and as its signal tickable the
    16 Hz tick of the D-bar output (Core 2,
    Core 14).
11. **Ends the boot:** a power-on recorded while the boot waited runs now what a power-on runs (`bootPowerOn`, below),
    and `pageManager.bootDone(props)` goes on with the start-up that waited. When the recorded power-on is the forced
    one of a start with the engine running and the restore of the last active waypoint and the plans did not hang, the
    boot first
    waits for the saved last waypoints of the waypoint pages (`LastWaypoints`, below), at most
    `LAST_WAYPOINTS_WAIT_MS` (10 s, shorter than the hang time, because a load that hangs here fails nothing), so that
    the frame never shows a waypoint page before its waypoint. After a hang the failed self test shows at once. A
    type's first list entry, for a type with nothing saved, is not awaited. Then it builds `SimVarSync` (Core 15),
    whose poll of the aircraft's power, the hot-swap switch and the overrides starts here, and the EFB route
    (`buildEfbRoute`, Core 19), whose import and answer are built once the platform's route manager has answered.
12. Publishes **`propsReady`** (`PropsReadyEvent`) with the props.

**A hung boot fails the self test** (spec of session 8b, section 7.6; as the KLN 90B's Turn-On page, #416). At the hang
the error page shows the KLN 90B's text of it (`Start-up self-test failed: …`, naming the facility initialization when
it is still pending, else the oldest call the restore started, the plans' among them; `hangMessage`, a copy of the KLN
90B's
`WelcomePage.hangMessage`), and the core keeps a pending failure. The power-on the hang held up, or the next one when
the unit was off at the hang, sets `memory.selfTestFailed` after its reset and lists the message `Data base Error:Publ`
/ `Data Not Usable` / `Service Required` (B-2, the text of the trainer's program file); the Self Test page then shows
`Fail` for `Pass`. A later power-on passes again.

**Power.** `PowerSupply` (`klncore/src/PowerSupply.ts`) is the KLN 90B's power model, shared: the knob, the aircraft
power with its ride-through, the power cycle count, the memory loss and the power event. `KLN89BCore` passes it:

- the bus and the user settings, through a variable typed as the SDK's `UserSettingManager` of
  `KLN89BUserSettingsTypes` (Core 4 says why);
- the three power events of `src/HEvents.ts` and the knob LVar `lvars.POWER` of the plane settings (`src/LVars.ts`, whose names take the prefix of `panel.xml`, #578);
- the failure hook `batteryFailed: () => false` (Core 7);
- the two callbacks, which run before the power event and get its data:
    - **`onPowerOn`:** before the boot is done it only records the power-on; after it, it runs `bootPowerOn(evt)`:
      first `memory.reset(evt)`, then `courseMessage.onPowerOn()` (UI 13), then the pending failure of a hung boot
      (above), then `nearestLists.requestSearch()`, so that each nearest list searches at the next calculation tick
      (Core 11), the SUA list's `onPowerOn()`, the `init()` of every scan list, not awaited, its error to
      `reportErrors` (Core 11), and last the preload of each waypoint page's last waypoint (`LastWaypoints.onPowerOn`,
      UI 10), whose promise of the saved waypoints `bootPowerOn` returns. The preload starts one microtask later,
      after the power event, so that the deleter of the temporary waypoints (Core 19) has run first. Then, in both cases,
      `pageManager.startPowerOn(props, forced)` (props null while the boot is not done; `forced` for the power-on of
      a start with the engine running). The memory is reset here and not on the power event, because the callback
      runs first and the first page must not be built on what the last power-on left. The boot's end runs the
      recorded power-on's `bootPowerOn`.
    - **`onPowerOff`:** forgets a recorded power-on, clears the message handler (a message belongs to the power-on in
      which it was posted) and calls `pageManager.powerOff()`, which shows the `NullPage`.
    - Both publish their exceptions as `error` themselves (UI 6).

The power event then starts or stops the ticks. The aircraft's power reaches the power supply through
`SimVarSync` (Core 15), from the end of the boot on: with `Input.ElectricitySimVar` its poll calls `setSources` (below) and
through it `setElectricityAvailable`, whose first reading applies at once without a ride-through (the core's rule: a unit that
loads without power must not ride through a loss that did not happen) and whose later losses ride through. Without the
key, and before the boot is done, nothing calls it, and the unit follows only its knob.

**The aircraft's emergency battery** (#711; `docs/superpowers/specs/2026-12-31-711-emergency-battery-design.md`). The unit's power supply
is `BatteryPowerSupply` (`src/BatteryPowerSupply.ts`), a subclass of the core's, which opens one point for it: `shouldBePowered()`, asked at
every change, and `refreshPowerState()`. It keeps the two sources, the circuit and the battery, and gives the core *either*, so that the
change from one to the other is no interruption and only the loss of both rides through. It can also be **shut down**: the unit is off with
its knob on, until the bus is back (`busReturned`) or the knob is turned off and on. The parts and their order:

1. **The poll** (Core 15, every 100 ms) reads both sources into `setSources`.
2. **The calculation** (every second): `BusMonitor` measures the voltage, and `EmergencyBattery` (`data/EmergencyBattery.ts`, Core 18) decides
   whether the unit runs on the battery and counts the power-off prompt. At 0 it only *asks* for the shutdown.
3. **The poll** carries the shutdown out, and while the unit is shut down it reads the voltage itself, because no calculation runs then.

**A power-off never happens inside a calculation:** `TickController.tickCalc` runs its whole list without looking at the power, so the
navigation would write its outputs over the null state of a unit that has just gone off. `EmergencyBattery.test.ts` (render) holds that the
outputs are those of a power-off by the knob.

**The start with the engine running** (spec of session 2, section 4), as the KLN 90B's `KLN90BCore` does: when
`ENG COMBUSTION:1` is true at the init, after the `TickController` exists, `KLN89BCore` calls the power supply's
`forceReadyToUse()`, which switches the knob on and reaches the same `onPowerOn` callback as the knob. The power
event carries no mark of it, so the core sets a flag of its own around the call (`forcingReadyToUse`), and the
callback then shows the Power-On page without the dark screen, the animation and the logo while the boot waits (it
comes during the boot, step 6), and the frame once the boot is done, without any start-up page; after a failed self
test it shows the Self Test page instead, and the start-up pages follow it. The SimVar is read once; a later power-on
by the knob runs the whole start-up. The receiver is forced to a fix on this path too (Core 12). A sim restart never has
a Direct To to keep: `ActiveWaypoint` starts with none and holds only the last active waypoint, although this power-on
counts as short (`forceReadyToUse` sets the power supply's clock to now).

`PageManager` (`src/pages/PageManager.ts`) owns the `PageContainer` and decides which full page it shows: `NullPage`
while the unit is off, `PowerOnPage` during the start-up and while the boot waits, `MainPage` while it runs.

- `startPowerOn(props, forced)` shows the `PowerOnPage` (UI 7) and notes the start-up (`PendingStartup`: forced, and
  whether the page's time is up). Forced and with the boot done it goes on at once.
- `bootDone(props)` takes the services and goes on with a start-up that waits; `powerOff()` drops it and shows the
  `NullPage`.
- `continueStartup()` is the one place that leaves the Power-On page, once the boot is done and, by the knob, the
  page's time is up: forced, the frame (or the Self Test page after a failed self test); by the knob, the frame with
  the Self Test page as the first overlay.
- `startMainPage(props, firstOverlay?)` builds `MainPage` at its first page (3-7; spec of session 8b, section 7.6): APT
  5 of `memory.nav.startPageWaypoint` when it is an airport with comm frequencies (`frequencyRows`), with the APT state
  set to that airport (not a nearest one), else NAV 1, the first slot of the NAV type. What the waypoint is, the
  core's `ActiveWaypoint.rememberActive` decides for both units: the active waypoint, for a waypoint of an approach the
  approach's airport while FPL 0 holds the approach, and none when nothing is active, which also empties the setting
  `activeWaypoint` (the trainer, 2026-12-31, #641). A power-on that drops the active leg forgets nothing yet: the first
  calculation with a position does. `firstOverlay` builds the full-screen page that shows over the frame
  from the first render; without it the frame shows at once.

## Core 2. Ticks (`@klncore/TickController`)

The core's `TickController` runs the display loop at 250 ms (`TICK_TIME_DISPLAY`) and the calculation loop at 1 s; the
fast loop at 100 ms (`TICK_TIME_FAST`) and the signal loop at 16 Hz. Coherent GT fires the timer of 100 ms only every 114, 133 and 147 ms at 60, 30 and
20 fps (read in the sim, 2026-12-30), so the fast loop runs its list as often as is due by the clock, ten times a second on average and at most
five times at once, and the calculations keep to full seconds of the clock, so that a late one does not put off the next (#704;
kln90b/docs/architecture.md, Core 2, has the details). The first calculation is `InputsTick` (`src/InputsTick.ts`), which reads the indicator, then the
heading, then ticks the receiver (Core 12), then the air data (Core 8) and the fuel computer (Core 18): the KLN 90B's
`SensorsIn` ticks its fuel computer before the air data, and nothing here reads one from the other. Last it ticks
`KLN89BMagvar` (Core 11) at the receiver's new position, as the KLN 90B ticks its model right after its sensors. The
receiver's measurement reads the altitude of the tick before, by design. `onTicksStopped` is passed on to the receiver.
After it the core's `RaimPredictionSeries` computes at most one sample of a running series, at the receiver's new state
(Core 12), then `forcedFixSide` takes the side of the data base's effective date of a start with the engine running once
its forced fix has come (UI 13), then `BusMonitor` reads the bus voltage and `EmergencyBattery` looks at it (Core 18), then `CalTimers` ticks, at this
second's clock, and then `Trip`, at the receiver's new position (Core 17), then the core's `AltAlert`, at the new
indicated altitude (Core 16), then the five nearest lists, each a calculation tickable of its own at the receiver's new
position (Core 11), then the Center search (Core 11), and last `NearestStateTick`, which clears the nearest state of a type
whose waypoint left its list (Core 6). Then the navigation engine runs, `ModeController` and then `NavCalculator`, in
the KLN 90B's order (Core 13), then the core's `AirspaceAlert`, which sees this second's mode and sets the flags of its
messages before the handler asks (design of session 17, section 6; its texts are `data/navdata/AirspaceAlertTexts.ts`),
then the SUA list (Core 11), and then the core's `AreaCompletion`, which searches the rest of the areas of both. The three share one
gate, so that only one of their searches waits for the sim at a time; of those due in one tick the alert's goes first, then the
list's, then a step of the completion (Core 11, #699). Then come `Vnav`, which reads this second's distances, `VnavAlert` and
`AltitudeMinimums` (Core 16), then NAV 3's
`FlightTimer` (UI 9), the `CourseMessage`, which reads the engine's desired track of the same tick, the `ModeMessages`,
which compute the flags of the lasting messages of the modes and the variation, the core's data base and RAIM messages
and its approach messages, which compute theirs, and last the message handler (UI 13). The fast loop runs the core's
`FastNavigation` (Core 13), a task of the KLN 89's own software (read and flown in the trainer, 2026-12-29). The signal loop runs the core's
`SignalOutputFillterTick`, which writes the D-bar output (Core 14). The loops run only while the unit is powered and not
disabled for hot swapping (Core 15), so also while the start-up pages show. The display loop ticks the page manager and
the `BrightnessManager` (Core 18). The display tick passes `blink`, true on every fourth tick: the dark phase of every
flash (UI 5). Each tickable is wrapped in a try/catch that publishes the error.

**The DOM changes only in a display tick.** An input handler changes state, and the next tick draws it. The three
exceptions, the first two as on the KLN 90B:

- `PageContainer.setCurrentPage` swaps the full page (`NullPage`, `PowerOnPage`, `MainPage`) at once at a power-on,
  at the end of the start-up and at a power-off, because the power-off stops the ticks and no later tick could draw
  the dark screen.
- The two error pages show at once (UI 6), because they are not the unit's screen and an error may have stopped the
  ticks.
- The start-up (spec of session 2, section 4). The `PowerOnPage` draws its states from a timer of its own, because
  its steps of 410 ms do not fit the display tick of 250 ms (UI 7). And `MainPage` renders its first overlay, the
  Self Test page, at once with the frame hidden: the start-up ends at 24340 ms, off the display tick's grid, and a
  pushed overlay would show only from the next tick, after a frame of NAV 1.

Every control guards its DOM access with `TickController.checkRef`, because a reference is null while its element is
not rendered.

## Core 3. Input

The sim delivers an H event as `BaseInstrument.onInteractionEvent(args)`; `KLN89B` hands it to
`KLN89BCore.onInteractionEvent`, which drops it at once while the unit is disabled for hot swapping
(`Hardware.isDisabled`, Core 15), the power events and the keys of keyboard mode included:

1. **The scan rewrite.** While the inner knob is pulled out (`Hardware.isScanPulled`), `EVT_INNER_LEFT` and
   `EVT_INNER_RIGHT` become the internal events `EVT_SCAN_LEFT` and `EVT_SCAN_RIGHT` (3-23), and `EVT_SCAN` pushes
   the knob in; otherwise `EVT_SCAN` pulls it out. `Hardware` (`src/Hardware.ts`) writes the LVar `lvars.SCAN`, once the boot has given it the names (`setLVars`, #578),
   (`L:KLN90B_RightScan`) only when the position changes, so that the knob moves in the cockpit.
2. **The event log.** Every event is logged unfiltered: the event as it came and the event after the rewrite.
3. `hEventPublisher.dispatchHEvent([evt])` puts the event on the bus `hEvent` topic, where `PowerSupply` listens for
   the power events.
4. `EVT_KEYBOARD` stops here and toggles keyboard mode (UI 11).
5. `pageManager.onInteractionEvent(evt)` hands it to the page shown; before `init` there is none, and the event is
   logged as ignored. `NullPage` takes every event and does nothing. `MainPage` dispatches it (UI 2).

An exception anywhere in this path is published as `error`. ENT runs async, so `MainPage` hands its promise to
`reportErrors` (`@klncore/ErrorEvent`).

The keys of keyboard mode take the same path: `KLN89BCore` subscribes to the hidden input's `keyboardKey` and
`keyboardClick` (UI 11) and sends what they become through `onInteractionEvent`, so that they are logged as every H
event is.

`src/HEvents.ts` is a plain list of constants, one per control of the KLN 89B. The strings of the controls are
borrowed from the KLN 90B (CLAUDE.md, "Temporary"), `EVT_KEYBOARD` among them (`KLN90B_RightKeyboard_Toggle`); the two
internal scan events and the key event `EVT_KEY` (sent as `KLN89_Internal_Key:<key>`) are the unit's own strings,
because no aircraft sends them. NRST reaches `MainPage`, which pushes or pops the NRST menu (UI 12); MSG, OBS and
Direct-To reach it too (UI 2), and ALT (UI 14); the GPS APR switch reaches it and goes to the mode controller
(`approachArmPressed`, UI 2). The sim's report of the end of a sound comes through `KLN89B.onSoundEnd` to
`KLN89BCore.onSoundEnd`, which hands it to the
tone generator (Core 16).

## Core 4. Settings and storage

- `settings/KLN89BUserSettings.ts`: `KLN89BUserSettings`, a `DefaultUserSettingManager` of
  `KLN89BUserSettingsTypes`, which is the core's `CoreUserSettingsTypes` (`klncore/src/settings/CoreUserSettings.ts`)
  and the unit's own settings. A session that gives the unit a setting adds its key to the type and its definition
  to the class. The settings so far, with their defaults:

  | Setting | Default | What it is |
  |---|---|---|
  | `powercycles` (core) | 0 | The count of power-ons (`PowerSupply`) |
  | `barosetting` (core) | 29.92 | The barometer setting in inHg that `Airdata` keeps without an air data computer (Core 8) |
  | `clockOffset` (core) | 0 | The receiver's clock minus the sim's time in ms, kept over a power cycle (Core 9, Core 12) |
  | `timezone` | 0 (UTC) | The zone, an index into the zone list (Core 9) |
  | `localTimeOffset` | 0 | The offset of LCL in minutes, kept while another zone is selected (Core 9) |
  | `lastLatitude`, `lastLongitude` (core) | 0, 0 | The last position in degrees, north and east positive, the receiver's starting position (Core 12) |
  | `lastAlmanacDownload` (core) | 0 | The time of the receiver's last almanac, 0 for none (Core 12) |
  | `lastEphemeris` (core) | `""` | The receiver's stored ephemeris record (Core 12) |
  | `fastGpsAcquisition` (core) | true | The fictitious setting of SET 12: the receiver starts from the true state (Core 12) |
  | `baroUnit`, `altitudeUnit`, `distanceUnit` | `inHg`, `ft`, `nm` | The units of SET 8 (Core 10) |
  | `defaultFirstCharacter` | `A` | The character of SET 5, where an ident entry starts (UI 10) |
  | `lastApt`, `lastVor`, `lastNdb`, `lastInt`, `lastUsr` | `""` | The last waypoint each waypoint type showed, a V2 ICAO, saved by the core's `SavedWaypoint` (UI 10) |
  | `nearestAptMinRunwayLength` (core) | 1000 | SET 6: the shortest runway of a nearest airport in feet (UI 12) |
  | `activeWaypoint` (core) | `""` | The waypoint for the first page after a power-on, a V2 ICAO, saved by the core's `ActiveWaypoint` (Core 13, `rememberActive`) |
  | `turnAnticipation` (core) | true | Whether the navigation engine anticipates turns (Core 13), switched on SET 4 (UI 9) |
  | `nearestAptSurface` (core) | `SURFACE_HRD_SFT` | SET 6: `ANY`, hard and soft, or `SURFACE_HRD`, `HRD` (UI 12); the trainer was found in ANY, the factory value is not known |
  | `nav4Range` | 0 (AUTO) | NAV 4's range in NM, 0 for AUTO (UI 9) |
  | `nav4Orientation` | `N` | NAV 4's orientation: `N`, `DTK`, `TK` or `HDG` up |
  | `nav4Vor`, `nav4Apt` | false, false | NAV 4's VOR and airport layers |
  | `nav4Row3` | 0 | The choice of NAV 4's status row 3: groundspeed, ETE, cross-track, DTK |
  | `altAlertEnabled` (core) | false | SET 9's `Alert`: whether the altitude alert sounds (Core 16) |
  | `altAlertWarn` (core) | 300 | SET 9's `Warn`: the band around the selected altitude in feet, 200 to 900 |
  | `altAlertVolume` (core) | 99 | SET 9's `Volume`, 0 to 99, the KLN 90B's default; written to `L:KLN90B_AlertVolume` (Core 14) |
  | `vnavGroundspeed` | 0 | ALT 2's groundspeed in knots, kept because the trainer kept it over a relaunch (Core 16) |
  | `vnavFromAltitude` | 0 | ALT 2's entered indicated altitude in feet, the from altitude without an altitude input (Core 16) |
  | `calTripFpl`, `calTripPlan` | false, 0 | The trip of CAL 1 and CAL 2: Fpl mode, and its plan, 0 to 25 (Core 17) |
  | `calTripFrom`, `calTripTo` | `""`, `""` | The trip's ends, a V2 ICAO saved by the core's `SavedWaypoint`, empty for none |
  | `calTripFromPPos`, `calTripToPPos` | false, false | Whether `P.Pos` covers an end, the waypoint kept behind it |
  | `calTripGs` | 0 | The trip's groundspeed in knots, the exact knots of the whole kph shown in kph (Core 10) |
  | `calFuelFlow`, `calReserve` | 0, 0 | CAL 2's fuel flow per hour and reserve, without a unit (4-23) |
  | `cal4Ind`, `cal4Baro` | 0, 29.92 | CAL 4's indicated altitude in feet and its own barometer in inHg, not ALT 1's |
  | `calPrs` | 0 | The pressure altitude in feet that CAL 5 and CAL 6 share and CAL 4 writes while it shows |
  | `calTempNegative`, `calTempMagnitude` | false, 0 | The temperature of CAL 5 and CAL 6 in °C, its sign and magnitude apart, so that `-00` holds |
  | `calCas` | 0 | CAL 6's calibrated airspeed in knots |
  | `cal7Tas`, `cal7Heading` | 0, 0 | CAL 7's TAS in knots, which CAL 6 writes while it shows, and its heading, magnetic |
  | `busAlertEnabled` | false | SET 10's alert of the bus monitor, as the trainer was found (Core 18) |
  | `minBrightness` | 4 | SET 11's step 0 to 9 of the minimum brightness, the factory step `4 Default` (Core 18) |
  | `fuelOnBoard` (core) | 0 | The fuel on board the pilot entered, in the fuel computer's unit (Core 18) |
  | `fuelUsedSample` (core) | -1 | The total fuel used at the last step of the entered fuel on board's countdown, -1 for none (#530) |
  | `fuelReserve` | 0 | The reserve of OTH 7 and OTH 8, in the fuel computer's unit (UI 9) |
  | `airspaceAlertEnabled` (core) | true | SET 7: whether the airspace alert is on (figure 3-205, the KLN 90B's default; Core 11) |
  | `airspaceAlertBuffer` (core) | 500 | SET 7's vertical buffer in feet, 0 to 99900, stored as the feet of the value shown (UI 9) |
- `settings/KLN89BUserRemarkSettings.ts`: the airport remarks, a `DefaultUserSettingManager` of the core's
  `RemarkSettingsTypes` of their own, which `KLN89BSettingSaveManager` saves with the other settings under the same key.
  The slots `rmk0` up to `REMARK_SLOT_COUNT` (100, 3-50), each empty or the waypoint's V2 ICAO and three lines of
  `REMARK_LINE_LENGTH` (16: the trainer, over the guide's 14; the only place that names the number), and
  `remarkFormat`, 2 from the start: the KLN 89 never had the ident-keyed slots the core's `migrate` converts for the
  KLN 90B. The core's `RemarksManager` over them is `props.remarks` (Core 11). Airports and user waypoints share them.
- `settings/KLN89BUserWaypoints.ts`: the user waypoints, a `DefaultUserSettingManager` of
  `KLN89BUserWaypointSettingsTypes` of their own, one per unit (`getManager`). The slots `usr0` up to
  `MAX_USER_WAYPOINTS` (500, 2-3, 2-8; the only place that names the number), each empty or one waypoint in the
  format 1: `<V2 ICAO>;<latitude>;<longitude>`, in degrees with seven decimals, north and east positive. And
  `userWaypointFormat`, 1, so that a later change of the format can tell the old slots. `UserWaypointPersistor`
  keeps them (Core 11).
- `settings/KLN89BUserFlightplans.ts`: the flight plans, a `DefaultUserSettingManager` of
  `KLN89BUserFlightplanSettingsTypes` of their own, one per unit (`getManager`). The slots `fpl0` to `fpl25`
  (`KLN89B_FLIGHTPLAN_COUNT`, 26: FPL 0 and the 25 numbered plans, 4-1), each empty or the plan in the core's
  `FlightplanStore` format, the KLN 90B's V2: the plan's en route legs as V2 ICAO strings of 19 characters, then the
  trailer of their fly-over flags (`FlyOverTrailer.ts`; empty when no leg flies over). FPL 0 is stored as the numbered
  plans are (2-8). And `flightplanFormat`, 1, for a later change of the format; the KLN 89 never had another, so
  nothing converts. `KLN89B_DELETED_MESSAGES` has the texts the store posts for a waypoint the database no longer has.
  The store (in the core, `klncore/src/data/flightplan/FlightplanStore.ts`) is built by the boot with the count, the
  KLN 89's sizes and these texts; it reads the slots at the boot (Core 1), and saves a plan's slot at every
  `flightplanChanged` of it.
- `settings/KLN89BUserSettingsSaverManager.ts`: `KLN89BSettingSaveManager`, the SDK's `UserSettingSaveManager` over
  all settings, the remark slots, the user waypoint slots and the flight plan slots included.
- **The save key** is `saveKey(atcModel)`: `KLN89.<ATC MODEL>.profile_1`, per aircraft model like the KLN 90B's, with
  the prefix that keeps the two units apart. The KLN 90B's keys start with the ATC model itself, so the KLN 89B never
  reads or writes one of them. The prefix was `KLN89B.` until session 9 gave the unit its identity `KLN89` (spec of
  session 9, section 8.1); what was saved under the old prefix is neither read nor migrated. `test/render/Storage.test.ts`
  boots the unit over KLN 90B data, powers it on and off, and holds that every raw key the unit wrote starts with
  `KLN89.` and none with `KLN89B`, that the KLN 90B's values are unchanged, and that the count started from the unit's
  own default. It also holds that changed settings are written under `KLN89.` keys after a power cycle and that the
  storage of session 1, which has none of the later keys, gives the defaults; that the user waypoints and `lastUsr` are
  written under `KLN89.` keys, the KLN 90B's waypoint slots of the same aircraft neither read nor written, and come
  back in a new boot over the saved storage, with their remarks (#563); that SET 6 writes only `KLN89.` keys; and that
  the active waypoint (`activeWaypoint`, Core 13) is saved under its `KLN89.` key, the KLN 90B's neither read nor
  written; and that the KLN 90B's `fpl` slots of the same aircraft are neither read nor written; and that NAV 4's
  settings, SET 9's, ALT 2's and the CAL pages' are written under `KLN89.` keys, the KLN 90B's alert settings neither
  read nor written; and that `busAlertEnabled`, `fuelReserve`, `fuelOnBoard` and `fuelUsedSample` are written under
  `KLN89.` keys, the KLN 90B's of the same aircraft neither read nor written (`Set11Page.test.ts` reads
  `minBrightness` from its `KLN89.` key); and that SET 7's two settings are written under `KLN89.` keys and the
  KLN 90B's not read. The CAL settings are the inputs the trainer kept over a relaunch
  (kln89/CLAUDE.md, "The target").
- **How a core class gets the settings.** A core class takes the SDK's `UserSettingManager` of the core's settings
  type. The unit passes its manager through a variable typed as `UserSettingManager<KLN89BUserSettingsTypes>`: the
  interface widens to the core's type, the class `KLN89BUserSettings` does not, and a direct assignment fails on
  `tryGetSetting`.

## Core 5. Aircraft configuration (panel.xml `PlaneHTMLConfig`)

`settings/KLN89BPlaneSettings.ts`, `KLN89BPlaneSettingsParser.parsePlaneSettings(xmlConfig)`, reads through the
core's `PanelXmlReader` (`klncore/src/settings/PanelXmlReader.ts`). The reader finds the `<Instrument>` whose `<Name>`
is `INSTRUMENT_NAME`, reads dotted keys as text, boolean or choice, and collects a problem line for every rejected
value, which then gets its default.

- **The instrument name is the unit's own, `KLN89`, and not borrowed** (`INSTRUMENT_NAME`; spec of session 9, section
  8.1): `panel.xml` is a text file the maintainer edits for the aircraft that carries the unit. An aircraft's `panel.xml` without such an instrument gives every key
  its default, as on the KLN 90B.
- **The keys** come with their function, named as the KLN 90B's where the meaning is the same:

  | Key | Values | Default | Meaning |
  |---|---|---|---|
  | `Approval` | `VFR`, `EnRoute`, `Approach` | `Approach` | What the unit is approved for (1-2): `approval` of the enum `Approval`. The real unit's factory setting is VFR; the default gives an aircraft without the key the full unit |
  | `Input.AltimeterInterfaced` | boolean | true | Whether an encoding altimeter is connected. `hasAltitudeInput(settings)` is true with it or with an air data computer (#617) |
  | `Input.ObsSource` | 0, 1, 2 | 1 | Which indicator's selected course the unit reads; 0 is none |
  | `Input.ElectricitySimVar` | SimVar name | empty | The bool SimVar of the aircraft's power (P892-19; IM 1-1, 2-7), trimmed; empty keeps the unit on its knob alone. A name that ends in `:<index>` takes the index from `L:KLN90B_ElectricitySimVarIndex` (Core 15) |
  | `Output.WriteGPSSimVars` | boolean | true | Whether the unit writes the sim's GPS SimVars (Core 14); fictional, as on the KLN 90B |
  | `Output.AltitudeAlertEnabled` | boolean | false | Whether altitude alerting is installed (IM 2-62, 2-7: the ALT ALERT pin strapped to ground disables it; the factory default is disabled): the tones, the alert lamp and SET 9's fields (Core 16). The KLN 90B's key of the same name and default |
  | `Input.FuelComputer.IsInterfaced`, `Unit`, `Type`, `FOBTransmitted`, `FuelUsedTransmitted` | as the KLN 90B's | false, `GAL`, `Avgas`, true, true | The fuel computer (MNT 1, IM 2-62; RS-232 formats A to D, IM A-1 to A-7), the core's `FuelComputerSettings` (Core 18) |
  | `Input.FuelComputer.FullFuel` | 0 to 9999 | none | The installer's full fuel quantity (MNT 1, IM 2-62), `fullFuel`; none (null) takes the aircraft's capacity at the boot (Core 18), and so does a rejected value, whose problem line says so (#631) |
  | `Input.Airdata.IsInterfaced`, `Input.Airdata.BaroSource` | boolean; 0, 1, 2 | false, 0 | The air data computer (MNT 1, IM 2-63) and whether it sends the barometer setting of altimeter 1 or 2 (RS-232 format D) |
  | `Input.HeadingInput` | boolean or a SimVar's name | false | The heading in RS-232 format C or D (IM 2-68), `true` for `PLANE HEADING DEGREES GYRO` (`getHeadingSimVar`, the KLN 90B's #405); only with the air data computer (below) |
  | `Input.BusVoltageSimVar` | SimVar name | `ELECTRICAL MAIN BUS VOLTAGE` | The bus voltage in volts for SET 10 (P892-19; IM 1-1, 2-7), trimmed; a trailing `:<index>` is the SimVar's index (Core 18). An empty element is rejected (#630) |
  | `Input.BusVoltageAlert`, `Input.BusVoltageAlertDelay` | 0 to 33 V; 0 to 99 s | 10, 15 | The bus monitor's alert voltage and delay (MNT 4, IM 2-64; `getNumber`) |
  | `Output.ExternalAnnunciators.MsgInstalled`, `WptInstalled`, `ArmInstalled`, `ActvInstalled` | boolean | false | The remote lamps the aircraft has (IM 1-3, 2-5), for the failure system (#710). The KLN 90B's keys, without its strap rules |
  | `Input.EmergencyBattery.ElectricitySimVar`, `Input.EmergencyBattery.UseBelowVoltage` | SimVar name; 0 to 33 V | empty, 10.2 | The aircraft's emergency battery (MNT 1, IM 2-63; #711), an aftermarket part: the bool SimVar that says whether it can supply, trimmed, empty for none, and the bus voltage below which it is used. The default is the program's (`Kln89.exe`) |

  `KLN89BPlaneSettings` extends the core's `InputSettings` (Core 8) and `NavPlaneSettings` (Core 13), whose two values
  are constants for good, without a key: `output.obsTarget` 0 and `input.externalSwitches.legObsSwitchInstalled`
  false, because the KLN 89's connector has no course output and no LEG/OBS input (IM 2-7, 2-8), and OBS is its button
  (design of session 13, section 2). It also extends the core's `FuelComputerSettings` (Core 18). The approval is
  honored by the Initialization page, which shows the VFR page only with `VFR`, and by the Data Base page (UI 7).
- **The runtime overrides are seeded here:** after the parse the parser writes `Input.ObsSource` to
  `L:KLN90B_ObsSource`, `Output.WriteGPSSimVars` to `L:KLN90B_WriteGpsSimvars` and the index of a name ending in
  `:<index>` to `L:KLN90B_ElectricitySimVarIndex`, as `KLN90BPlaneSettingsParser` seeds its own; `SimVarSync` reads them
  back (Core 15). It also seeds `L:KLN90B_HeadingInput` with the configured heading (below). The seeding keeps a value
  other than 0 that is already set and never writes a 0 (#706, the core's `seedRuntimeOverride`): an EFIS may set an
  override once and before the unit starts. The sim clears the LVars when another aircraft is loaded, so only a second
  unit in the same aircraft can find what another one left.
- **Rules of the KLN 89's own** (design of session 16, section 13; the KLN 90B ignores such keys without a word,
  #360): a key of the fuel computer (`FUEL_KEYS`) without `Input.FuelComputer.IsInterfaced`, and `BaroSource` without
  `Input.Airdata.IsInterfaced`, is a problem line. **The heading needs the air data computer:** the KLN 89 has no ARINC
  429, and its heading arrives only inside the air data formats C and D of the RS-232 input (IM 2-68, A-1 to A-7),
  which the unit ignores without an air data computer; so `Input.HeadingInput` without it is a problem line and the
  heading stays off. The parser keeps the configured heading, both keys together, as `input.headingConfigured`, and
  starts the core's live flag `input.headingInput` from it; `SimVarSync` sets that flag to `headingConfigured` and the
  override (Core 15). So `IndicatorInputs.isHeadingAvailable()` alone answers for NAV 4, CAL 7 and the wind, and no
  page asks for the air data computer.
- **The keys of the failure system,** the remote lamps (#710; [decisions.md](decisions.md)), are parsed and checked, and
  nothing reads them yet.
- **The emergency battery** (#711): `UseBelowVoltage` without the battery's `ElectricitySimVar` is a problem line, and so is a
  battery without `Input.ElectricitySimVar`, which then counts as none: the unit's circuit is always on without that key.
- **A key counts only right below its parent** (the core's reader, so in both units; #710): `Input.ElectricitySimVar`
  would otherwise find the emergency battery's `ElectricitySimVar`, when the battery comes first or the main key is missing.
- **A fuel computer that sends neither the fuel on board nor the fuel used** (`FOBTransmitted` and
  `FuelUsedTransmitted` both false) is a problem line, as on the KLN 90B: only format D leaves out the fuel on board,
  and it always carries the fuel used (IM A-1 to A-7). Both values stay as configured, and the entered fuel on board is
  not counted down (#619).
- `test/unit/settings/KLN89BPlaneSettings.test.ts` holds each key, the seeding of the overrides, and that the keys
  of an instrument named `KLN90B` are not read and those of `KLN89` are.
- The problem lines go to the `PanelXmlErrorPage` (UI 6) as the `panelXmlErrors` event of
  `controls/PanelXmlErrorPage.tsx`.

## Core 6. Volatile memory and engine state

`data/VolatileMemory.ts` holds the state that survives a page change but not a power cycle. Pages are recreated on every
knob step, so what must outlive a page lives here. So far it holds `aptPage`, `vorPage`, `ndbPage` and `intPage`, the
`WaypointPageState` of each waypoint type (the waypoint shown, the ident the cells show, and the last match as the scan's start, UI 10); `usrPage`,
the USR type's `UsrPageState`, which adds the creation in progress (`creation`, the values of the L/L template and the
R/D form entered so far, null while none runs); `bearingTo`, the choice of `To` or `Fr` of each type's bearing line;
`magvar`, the `KLN89BMagvarState` of `KLN89BMagvar` (the core's `MagvarState` with the manual mode, Core 11), whose OBS
waypoint is the active waypoint while `isObsMode(nav.navmode)`; `nav`, the core's `NavState` of the navigation engine
(Core 13), created once by the boot; `nav1Line2` and `nav1Line4`, the choices of NAV 1; `nav2Format`, NAV 2's format;
`flightTimer`, the state of NAV 3's `FlightTimer` (the departure and the flight seconds); `fplColumn`, the column choice
of FPL 0 and the one the numbered plans share (UI 9); `nav4`, NAV 4's `Nav4State` (its SUA layer, the declutter, whether
the menu is open, the range AUTO uses with the engine's legs it was computed for, and whether AUTO showed when the
cursor came; UI 9), so that the SUA layer is off at every power-on (the maintainer, 2026-12-08); `altAlert`, the core's
`AltAlertMemory` of the altitude alert (armed, for the selected altitude 0) and `vnav`, ALT 2's `VnavMemory` (Core 16),
both reset in place at every power-on (the trainer, 2026-10-23 and 2026-12-09); `cal`, the `CalMemory` of the CAL pages
(Core 17): the loaded facilities of the trip's two ends, CAL 3's alarm (its UTC minute of the day and whether it is
armed) and elapsed count with the last clock minute it saw, and CAL 8's waypoint, whether one was entered, its date and
its zone, reset in place at every power-on (the trainer, 2026-12-09); `selfTestFailed`, set after the reset of the
power-on a hung boot held up (Core 1); `dbEffectiveAtPowerOn`, on which side of the data base's effective date the date
of the power-on lay, for `Recycle Power to Use` (UI 13), set by every power-on, again by the Initialization page's `Ok?`
and after the forced fix of a start with the engine running; and `flightplans`, the 26 plans the boot built, which the
memory holds and the reset leaves alone: they are kept over a power cycle through their slots (Core 4). A
`WaypointPageState` also has the flag `nearest`, true while the waypoint was reached through the type's nearest list (UI
12): `NearestStateTick` (`data/navdata/NearestStates.ts`) clears it at every calculation tick for a type whose waypoint
the list no longer holds, whatever page shows, and the reset clears it, so that a power cycle brings the type back plain
on the same waypoint. State the unit keeps over a power cycle is a user setting instead.

`reset` forgets everything, in place, so that every holder of a reference to the memory sees the reset; it runs in
the power supply's `onPowerOn` callback, before the first page is built (Core 1). It first sets
`nav.startPageWaypoint` from the last active waypoint, before any leg can activate (#422), then drops the Direct To
only after a long interruption, a power-off of more than `RESET_TIME` (5 minutes) or a memory loss (the core's
`isLongInterruption`, the KLN 90B's rule; the maintainer, 2026-12-06), and with it the manual variation, which goes
back to Auto (4-47), and then calls `nav.resetForPowerOn()`, which puts the mode back to Leg and the CDI scale to
5 NM and clears the airspace alert's warned and entered areas (Core 11). **The procedures,** the approach and the SID
and STAR, go after the same long interruption (5-7, 5-32; design of session 18, section 9; design of session 20,
section 8.5), before the Direct To, in the KLN 90B's order (#423): the active procedure leg is dropped
(`dropProcedureLeg`) and the procedures are removed from FPL 0 (`removeProcedures`), which is no edit and activates
nothing, so that the first calculation tick with a fix activates the leg nearest the aircraft and not the one nearest
the position stored at the power-off. A shorter power-off keeps them, waypoints inserted into a SID or STAR included
(`test/render/PowerCycle.test.ts`). A procedure is never stored (`FlightplanStore` writes the en route legs only), so a
restart of the sim loses it.

**The pattern for engine state.** Its first case is `KLNMagvar` (session 4): it declares `MagvarState`, the
pilot's variation and the waypoint of an OBS mode, and the KLN 89's memory holds one, widened by the manual mode of
its subclass (session 13); the KLN 90B passes an adapter over its own memory. **The GPS receiver is exempt**
(the maintainer, 2026-12-05): it keeps and resets the state of the receiver module itself on the power event:

- An engine class in the core declares the state it keeps as a type of its own, with its rule for a power-on, and
  takes the state object in its constructor. It keeps no such state itself.
- The unit's `VolatileMemory` holds these state objects beside the state of its pages, and resets all of them at a
  power-on.
- So no engine class imports a unit's memory, and the unit's memory stays the one place that holds everything a
  power-on forgets.

## Core 7. Failure hooks

The failure system of the KLN 90B comes to the KLN 89B after the first release. A class in the core takes what can
fail as a function or an object the unit passes in; `PowerSupply` takes `batteryFailed`, and the core's `SimVarInput`
takes a function that says whether its part has failed. The KLN 89B passes a source in which nothing fails:
`() => false` for the battery, `NO_RECEIVER_FAILURES` for the receiver (Core 12), and no failure function for its
input ports, whose default never fails (Core 8). No session removes a hook. The `panel.xml` keys the failure system
will need are there since #710 (Core 5).

## Core 8. The aircraft inputs

The inputs come from the core (`klncore/src/inputs/`), moved from the KLN 90B's `Sensors.ts` and `Interconnect.ts`:

- **`Airdata`**: the pressure altitude, the barometer setting (`barometer`, in inHg) and, with an air data computer,
  the true airspeed, Mach and the temperatures. `getIndicatedAlt()` is the indicated altitude from the pressure
  altitude and the barometer, or null while the altitude is missing. With `Input.AltimeterInterfaced` and no air data
  computer it reads the gray code altitude in steps of 100 ft. The barometer is the user setting `barosetting`, which
  it writes back each tick; without an air data computer only the pilot sets it, on ALT 1 and on the Self Test page
  (UI 14, UI 7), and with one that sends it (`BaroSource` 1 or 2) the computer sets it and those fields are
  read-only.
- **`IndicatorInputs`**: whether the GPS is displayed on the indicator (`gpsIsNavSource`), the selected course
  (`obsMag`, read by `Input.ObsSource` and only while the GPS is displayed, null otherwise) and the heading
  (`headingGyro`, null without a heading input). `isHeadingAvailable()` is true while `input.headingInput` holds,
  which needs the air data computer (Core 5) and follows the override (Core 15); every page that keys on a heading asks
  it.
- **`FuelComputer`**: the fuel management computer, moved from the KLN 90B in session 16 (Core 18).
- Both read the plane settings through the core's `InputSettings` type, which `KLN89BPlaneSettings` extends, and the
  SimVars through the ports of the core's `AircraftInputPorts` (`InputPort.ts`).

**The ports.** `src/Interconnect.ts` is the KLN 89's own `Interconnect`, the wiring of its connector, which implements
`AircraftInputPorts`. It has the gray code, the serial input (RS-232) and the OBS resolver as `SimVarInput`s, and the
displayed GPS. The KLN 89 has no ARINC 429 input (Installation Manual, figure 2-1), so the air data and the heading
are the serial input's getters, and the selected course is the OBS resolver. No port ever fails (Core 7).

`InputsTick` ticks both classes once a second (Core 2); the pages read their values through `props.airdata` and
`props.indicator` and draw them in a display tick.

## Core 9. The clock and the zones

**The clock** (the maintainer's decision, 2026-12-05). Pages read and set the time through one interface in the
services bag, `Clock` (`data/Clock.ts`): `now()`, the present time in UTC as the core's `TimeStamp`, and `set(utc)`.
It is `ReceiverClock` (`data/ReceiverClock.ts`) over the receiver (Core 12):

- `now()` is a copy of `gps.timeZulu`, because the receiver steps that time object in place and a page that keeps a
  time it read (SET 2's freeze) must not see it run. `set(utc)` passes a copy to `GPS.setClock`, which starts the
  receiver's clock from it and a search without a fix again from the time set.
- Without a fix the time steps once per calculation tick, from the sim's time plus the offset of the user setting
  `clockOffset` and a small random offset at construction (the receiver's assumption that its clock kept the time).
  It stands while the unit is off, and the receiver counts the time off at the next power-on, as the real unit's
  battery clock ran on (3-3). With a fix it is the satellites' time. The sim's time is read once per tick, not on
  every `now()`.
- **The lock.** `pages/ClockLock.ts`, `lockWhileFix(props, date, time)`, called at the start of each display tick of
  SET 2 and the Initialization page, makes the date and the time read-only while `gps.isValid()` (3-60), so that the
  cursor skips them; the zone and the offset of LCL stay fields. It is read in the tick, so it comes and goes while
  the page shows. A field the cursor is on keeps its entry until the cursor leaves it, and an entry finished after the
  fix came is accepted and replaced by the satellites' time at the next tick. The lock comes at the fix, not at the
  first satellite as 3-60 has it, because this receiver sets its clock at the fix.

**The zones** (`data/Timezones.ts`). `ZONES` is the KLN 89's own list in the knob's order, from `UTC` through the
standard and daylight zones from Greenland to Samoa to `LCL`, each with its offset and the name line of SET 2 (16 cells;
the trainer). `Timezones` is the service over the user settings `timezone` (an index into the list) and
`localTimeOffset` (LCL's offset in minutes, clamped to -12:00 to +12:00 and kept while another zone is selected):

- `current()` the zone with its code, name line and offset; `index()`/`setIndex()`; `localOffsetMinutes()`/
  `setLocalOffsetMinutes()`; `lclNameLine()`, `Local=UTC+hh:mm `.
- `toZone(utc)` and `fromZone(local)` convert between UTC and the zone, through the core's `Timezone` and
  `TimeStamp`.
- `withZoneDate(utc, year, month, day)` and `withZoneTime(utc, hours, minutes)` give the UTC time after the pilot
  entered a date or a time in the zone: a date keeps the zone's time of day, a time keeps the zone's date and starts
  at the full minute (3-5; the trainer).
- A stored value outside the list reads as UTC, a stored offset out of range is clamped on read; neither is written
  back. `formatOffset(minutes)` gives `+05:30`.
- `zoneAt(index)` gives a zone of the list with LCL's offset, so that a zone of its own (CAL 8's, a `ZoneSetting` of
  `controls/selects/ZoneSelect.tsx` over `memory.cal.cal8Zone`) resolves as the system zone does.

## Core 10. The units

`UnitFormat` (`data/UnitFormat.ts`, `props.unitFormat`) formats a value in the units of SET 8 (3-58): `distance(nm)`
and `distanceUnit()` (`nm`, `km`), `speedUnit()` (`kt`, or the glyph `k/h` of two cells, which follows the distance
unit), `altitude(ft)` and `altitudeUnit()` (`ft`, `m`), and `baro(inHg)`, six cells (`29.92"`, `1013mB`, `1013hP`).
The numeric functions convert and leave the rounding to the display. A stored unit outside the lists reads as the
default and is not written back. Every display and editor of a value with a unit takes the unit from here: the
distance and the row of the barometer and the altitude on the Self Test page, the reference distance of the
Initialization page, the invalid distance of the status column (UI 4), the distance of the bearing line and the `Dis`
of INT 2 (UI 10).

**A speed field** (design of session 15, section 13): `speedToKt(value)` converts back from the unit shown;
`speedFieldValue(kt, unitFormat)` is the whole value a field of three cells shows (clamped to 0 to 999),
`speedFieldKt` the knots of that value, which every computation uses, and `stepSpeedField` steps the value shown by one
and stores its exact knots, wrapping between 999 and 000, so that a click in kph never stalls on a rounding. The CAL
pages' groundspeed, CAS and TAS use them. `safeAltitude(feet, unitFormat)` is ALT 1's metric rule of a safe altitude,
rounded to the nearest 10 m, which the trip's ESA shares (the KLN 89 trainer, 2026-12-29).

## Core 11. The navdata

The navdata classes come from the core (`klncore/src/data/navdata/`, `klncore/src/services/PendingCalls.ts`):

- **The repository of user waypoints:** `KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS)`, a singleton
  of the core, also in the props as `facilityRepository`. The KLN 89 passes its own limit, 500
  (`settings/KLN89BUserWaypoints.ts`, 2-3, 2-8); a later call with another limit throws, and an add beyond the limit
  throws `Repository is full`, which the USR pages turn into `USR DB` / `Full` (UI 10). It syncs over the bus topic
  `KLNfacilityrepo_sync`, which two units in one aircraft would share (the roadmap, session 22). The KLN 89's user
  waypoints are positions only (`UserFacilityType.LAT_LONG`, the region of `USER_WAYPOINT`). The temporary waypoints of
  an EFB route (region `TEMPORARY_WAYPOINT`, `XY`; Core 19) are in the same repository and count toward its limit, but
  only the region `USER_WAYPOINT` is a stored user waypoint: OTH 4 lists only it, the USR type's empty store counts
  only it (UI 10), the nearest USR list and the persistor take only it.
- **The persistor** (`settings/UserWaypointPersistor.ts`, the KLN 89's own): `restore()` at the boot reads every slot
  into the repository, before the scan lists and the remark check read it; its own adds are not written back. A slot
  that does not parse makes it add nothing and return false, and the boot then wipes the user waypoints (`wipe()`),
  writes the empty plans over their slots and posts `User Data Base Lost`, as the KLN 90B does (design of session 10,
  section 6.2); a plan slot that does not parse does the same but keeps the user waypoints. Then it follows the sync
  topic and writes only the slot of the user waypoint added, moved or removed, where the KLN 90B's persistor rewrites
  all of its slots: a waypoint keeps its slot, a new one takes the first free one, and a removed one's slot is
  emptied. Temporary waypoints and the sim's facilities are not kept. The restore's cost is in the roadmap's block 6.
- **No invalid position may reach the sim's nearest search,** which freezes the whole sim (#708): the loader below guards every session of the sim, and
  the receiver takes no unusable position (kln90b/docs/architecture.md, at `KLNFacilityLoader`).
- **The facility loader:** `KLNFacilityLoader` over the platform's client, which `trackFacilityClient` wraps, so that
  `PendingCalls` lists every call until it settles.
- **The hang watcher.** The boot waits for the facility database only through the restore of the last active
  waypoint, at most `HANG_TIME_MS`, and fails the self test when it hangs (Core 1); every other facility call waits
  for the initialization itself, and a page that needs one stays blank. `KLN89BCore.watchPendingCalls` looks at the
  pending calls once a second on an interval of its own, because the calculation tick runs only while the unit is
  powered and the initialization can hang with the unit off. A call pending for longer than `HANG_TIME_MS` (60 s) is
  logged once. The KLN 89 shows no text for it, because no source has one (spec of session 2, section 11).
- **The data base:** the core's `Database`, which takes a function that gives the time; the KLN 89 passes its clock.
  `expiration` is the moment the next cycle takes effect, and `isAiracCurrent()` compares it with the clock. The
  Data Base page formats the date itself (UI 7). `effective` is the moment the cycle took effect, and `isEffective()`
  compares it with the clock, for `Recycle Power to Use` (B-5, UI 13; design of session 17, section 9); the KLN 90B
  does not read it. The boot builds one `Database`, in `PageProps` as `database`, which the data base message reads
  too.
- **The reference airport** (`data/navdata/ReferenceAirport.ts`, `props.referenceAirport`): `find(lat, lon)` is the
  nearest airport of any kind within `REACH_NM` (200 NM, the KLN 90B's nearest reach, an assumption), with the
  magnetic radial from it, by `props.magvar.referenceMagvar` (the variation at the airport, or a manual one), and the
  distance in NM. It is null without an airport in reach; the radial is null at the airport itself. One search session
  per search, and the repository's user waypoints are skipped.
- **The scan lists** (`props.scanlists`): the core's `Scanlists`, built by `KLN89BCore` with the types of
  `SCANLIST_TYPES`, the APT, VOR, NDB, INT and user waypoint lists (`sup`, the core's name). The user waypoint list
  searches the repository through the facility loader and rebuilds itself on the repository's sync topic, so a
  creation, a move and a deletion reach it. The airport list has no class filter, so it holds the heliports (the
  nearest airport list leaves them out, below). Each
  list's `init()` runs at every power-on in the background (Core 1): the KLN 90B holds its Turn-On page until the
  lists are ready, the KLN 89 has no such gate. Each type's last waypoint loads at the power-on beside it
  (`LastWaypoints`, UI 10), and the first list entry of a type with nothing saved once the list has answered; a page
  shown before that shows a blank ident and dashes. A rejected `init()` goes to the error page. `getNextWithPrefix` of
  the core steps within the idents of a prefix.
- **The procedures** (design of session 18, sections 5 and 7): `props.sidstar`, the core's `SidStar` (moved from the
  KLN 90B in this session; `klncore/CLAUDE.md`), built by `KLN89BCore` over the facility loader and the receiver with
  the KLN 89's names, `KLN89B_PROCEDURE_NAMES` of `data/navdata/ApproachTexts.ts`. That file has the KLN 89's texts of
  an approach (the trainer, 2026-12-10): `approachListName` (the type in six cells, `GPS`, `RNAV`, `VOR`, `VOR/D`,
  `NDB`, `NDB/D`, with a hyphen for a circling approach, then the runway or the circling letter), `approachHeaderName`
  (the same in eleven cells and the airport's ident) and `approachSuffix` (`i`, `f`, `m`, `h` for the IAF, FAF, MAP and
  MAHP, plain lowercase letters). A SID or STAR is named by `procedureDisplayName`, its name cut to six cells and
  right-aligned in them, then `-SID` or `-STAR` (`TRUDO1-STAR`, `  UGN7-SID`; FPL 0's header, design of session 20,
  section 8.1), and the steps of its selection have the header `sidStarSelectionHeader` (`TRUDO1-STAR KMKE`, the
  program's `%6s-%4s %4s`, section 6.2). The conversion and the runway choices (`getRunwayChoices`) run once per ENT of
  a procedure's steps (UI 10), never in a tick.
- **The magnetic model** (`props.magvar`, 4-46, 4-47 ORS 02; design of session 13, section 10):
  `data/navdata/KLN89BMagvar.ts`, a subclass of the core's `KLNMagvar` over the receiver's position (`gps.coords`) and
  `memory.magvar` (Core 6), a `KLN89BMagvarState`, the core's state with `manual`. It ticks in `InputsTick` (Core 2).
  `trueToMag` with the variation of the moment gives the bearings, and `referenceMagvar` the variation of a reference.
  **Auto:** the model at the present position inside N 74 / S 60 and true north outside it (the core would take the
  pilot's value there, which this unit keeps while Auto is on); a reference's variation is the core's, a VOR's
  published one and the model's at any other waypoint; the OBS course's is the core's `getMagvarForObs`, the active
  waypoint's own while the variation is valid (#371) and true north otherwise, also for a VOR (#190). **Manual**
  (`setManual`, `setManualMagvar`, from SET 2, UI 8): the pilot's value everywhere, inside the coverage too, where the
  overridden `tick` keeps it instead of the core's reset; it reaches every magnetic number but what belongs to a VOR
  (the trainer, 2026-12-08): a VOR keeps its published variation as a reference and for the OBS course
  (`usesPublishedVorVariation`, the one place of that rule), any other reference and FPL 0's DTK column
  (`getMagvarForCoordinates`) take the manual value. The runway numbers of APT 1 and APT 4 ask the model
  itself (`MagVar.get`), never this class, because a runway's number is a fact of the database. Every caller of the
  core's static `getReferenceMagvar` in the unit asks `props.magvar.referenceMagvar` instead (`BearingField`,
  `ReferenceAirport`, `ReferenceMeasure.measureFromReference`, which takes the variation, `Nav1Page`, `UsrPage`).
  The pages compute with the variation when they draw; it changes only on SET 2, another page. `isMagvarValid` is the
  core's and decides Auto and its message (UI 13). **An approach** (4-46, 4-47; design of session 19a, section 8):
  while the active waypoint is one of an approach in FPL 0, the missed approach and a Direct To to the approach's copy
  included (`activeApproachAirport`: the active leg in FPL 0 and of the approach's type; a Direct To kept off the plan
  after its approach was deleted is none), the navigation takes the approach's variation, in Auto, over a manual value
  and outside the coverage: the SDK's `MagVar` at the approach's airport (`approachMagvar`, cached for the last airport
  asked), the maintainer's decision after the sim check of 2026-12-10, which found the airports' own published
  variation in the sim's navdata too often wrong (design section 3). It reaches a closed list (a call, from 4-46 and the
  trainer, whose waypoint pages followed the manual value while the approach copy kept its own): through the core's
  hooks, `getNavigationMagvar` (the engine's DTK, bearing and track to the active waypoint in Leg mode, and what the
  engine writes from them: the RMI bearing and the GPS SimVars, `GPS MAGVAR` among them) and `getMagvarForLeg` (FPL 0's
  rows of an approach's legs, whether or not the approach is active, so that FPL 0 agrees with NAV 1); and the OBS
  course (`getMagvarForObs`, before the manual and the VOR rule). `getCurrentMagvar`, and with it the waypoint pages'
  bearing line, CAL 7, the air data page's wind, NAV 4's heading up, the SUA page, SET 2 and the messages' test of a
  manual value, keeps the variation at the aircraft or the manual value. `usesApproachVariation` tells `ModeMessages`
  (UI 13). The trainer's approach copies read a few degrees off the en route copy, different per copy, for no known
  cause; that is not modeled.
- **The nearest VOR** (`data/navdata/NearestVor.ts`, `props.nearestVor`): `find(lat, lon)` runs the core's
  `NearestVorSearch` within 1000 NM over a VOR session that it starts at the first call (the boot opens none for it) and
  starts again after a failure. Its filter is the KLN 90B's of `NearestUtils`: VOR, VOR-DME and VORTAC, so no DME-only
  station becomes a reference. INT 2 uses it (UI 10).
- **The airspace search** (`props.nearestUtils`): the core's `NearestUtils`, of which the unit uses only
  `getAirspacesAt`, for the environment of APT 3 (UI 10); the Center search has an instance of its own. The boot starts its
  `init()` in the background, which opens
  its sessions at the facility database; a call before that has answered rejects, and APT 3 asks again later. The
  unit builds it with `{vorSearches: false}`, so it opens none of the VOR sessions, and its VOR searches reject: the
  KLN 89 has `NearestVor`.
- **The nearest lists** (`data/navdata/NearestLists.ts`, `props.nearestLists`): five lists over the core's
  `NearestList` (`klncore/src/data/navdata/NearestList.ts`), each the nine nearest within 200 NM around `gps.coords`,
  the last known position without a fix. `list(type)` gives a type's list in rank order (`NearestType`: `APT`, `VOR`,
  `NDB`, `INT`, `USR`), a copy at each call. The options are `NEAREST_PERIOD_MS`, a search every 16 s (the trainer,
  2026-12-06, medium), and `resortEachTick` false: a list's tick refreshes bearing and distance and keeps the order,
  which only a search sets (the trainer: the rank jumps 1, 3, 5, 7 at the pace of the search). `requestSearch()` makes
  each list search at the next calculation tick; the power-on calls it (Core 1), so that the first search comes at the
  first tick after the list's session exists. The lists' `init()` opens their sessions at the facility loader, in the
  background; a request made before it is kept.
    - **APT** (`AptList`): the core's airport list with the criteria of SET 6, its class mask keeping heliports out
      (the sim's extended filter passes an airport without runways); its runway length is the length SET 6 shows, in
      the unit of SET 8 (`data/NearestCriteria.ts`, `filterLengthFt`), not the stored feet. `updateAirportFilters()`
      sets the filters again and requests a search; SET 6 calls it, and `NearestLists` itself when the setting
      `altitudeUnit` changes, so that SET 8 need not remember it.
    - **VOR** and **NDB**: the core's lists, VORs of every class.
    - **INT** (`IntList`): over the loader's intersection session, asking for `INT_SEARCH_SIZE` (30) and dropping the
      coded terminal points (`isCodedTerminalIntersection`) before they are loaded, so that nine remain near a large
      airport; named terminal fixes stay (the trainer, 2026-11-28).
    - **USR** (`UsrList`): over the loader's user session, which searches the repository alone, keeping the region of
      `USER_WAYPOINT`. It follows the repository: `NearestLists` listens to its sync topic (`KLNfacilityrepo_sync`)
      and requests a search of this list at the next calculation tick on every addition, move or removal (OTH 4, the
      USR pages, the persistor's restore), and until then `list('USR')` leaves out an entry whose waypoint the
      repository no longer holds as that object (removed, or removed and created again), so that a deletion shows at
      once and the NRST menu never shows or saves a deleted waypoint (the final review of session 7a). A move by
      `repository.update` changes the listed object itself, so its position shows at once; its rank follows the search.

  `nearestRank(lists, type, facility)` (`data/navdata/NearestStates.ts`) is the 1-based rank of a waypoint by its
  ICAO, or null. The tick cost is in the roadmap's block 7a.
- **The nearest special use airspaces** (`data/navdata/NearestSuaList.ts`, `props.nearestSua`; 3-29 to 3-31, the
  design of session 7b, section 6): the five areas nearest by their border (0 inside), a calculation tickable between
  the airspace alert and the core's `AreaCompletion` (Core 2). It opens a boundary session of its own at the facility loader (`init()`, in the
  background, as the lists), not the shared one of `NearestUtils`, so that APT 3's look-ups never
  wait behind it; its filter is `SUA_SEARCH_FILTER`, Class A to E and the seven restrictive types. The core's `buildBoundaries` builds
  an answer's boundaries inside the gate, only those `suaTypeOf` keeps, and rejects when one cannot be built, which the SDK's
  `NearestLodBoundarySearchSession` does not do in a later frame: the gate would stay closed for the alert too. Its tick refreshes
  distance and bearing (true, to the nearest border point by the core's `nearestEdgePointOfArea`; null inside) of the
  five without allocating, and searches around `gps.coords` when 16 s (`NEAREST_PERIOD_MS`) are up or a search is
  due, through the gate of the completion (`search()`): while another airspace search waits for its answer, a due search
  stays due. The tick returns the search's promise, so a rejection reaches the error page and keeps the list
  (#95). After a boundary that cannot be built the rest of that answer is missing from the list while it stays in the circle
  (#742, as in the alert). The sim answers with the difference to the session's last search; an `AirspaceAreas` holds the boundaries
  `suaTypeOf` keeps and groups them with `SUA_SECTOR_KEY`, and the five nearest areas within the searched radius are
  the list (an area beyond it may be nearer than one the search missed). The order changes only with a search.
  `list()` gives the same objects until the next search, `rankOf(areaKey)` the rank 1 to 5 or null, `areaOf(areaKey)` the
  present area of that key or null, and `isComplete()`
  whether the last answer had five areas or reached 200 NM: before that an area may be missing only because the radius
  has not grown to it yet.
    - **Whole areas** (#699; 3-44; the design in `docs/superpowers/specs/2027-01-01-699-whole-sua-areas-design.md`): the
      circle holds only the sectors near the aircraft, so the list is a user of the `AreaCompletion` with priority 2, after
      the alert, and always active. After each search it asks for its areas with `request()`, and again at every answer for one
      of them (`onAreaProgress()`), which puts the area with every sector known so far into the same `NearestSua` and
      refreshes its distance and bearing. An area is listed at once and grows until it is whole. The rank comes from the
      sectors of the circle: a sector it misses lies farther away than its radius. Two parts of one area in the circle,
      whose joining sector lies outside it, are two entries until the completion has joined them; the next search then
      takes the nearer one (by `heldArea()`), and the next area takes the place of the other.
    - **The adaptive radius** (the maintainer, 2026-12-06): the sim hands an answer over in one piece and stalls the
      frame in proportion to its size, so the search starts at `SUA_MIN_RADIUS_NM` (25) at every power-on
      (`onPowerOn()`, which also requests a search at the next tick). After an answer with fewer than five areas the
      radius doubles, up to `SUA_MAX_RADIUS_NM` (200), and the next search comes at the next tick; when the fifth lies
      within half the radius, the next periodic search halves it, never below 25. A move of more than `SUA_JUMP_NM`
      (10) since the last search's center resets it to 25 at the next tick, so that a jump into a dense region never
      hands over a large answer; the session stays, and its next answer is the difference. The center moves when a
      search starts, so a rejected search waits for the period rather than retrying at every tick. An answer that
      comes after a power-on's reset installs its list but does not adapt the radius. The cap `SUA_SEARCH_CAP` (5000)
      lies far above what the radius holds, because the sim cuts a capped answer in no order of distance.
    - **The rules** (the core's `klncore/src/data/navdata/SuaRules.ts` since session 17, which both units' airspace
      alerts and the KLN 90B's TRI lists use too; design of session 7b, section 6.1): `suaTypeOf` gives the type a
      boundary shows as, `MOA`, `REST`, `PROH`, `WARN`, `ALRT`, `DNGR` and `TRNG` from the sim's types, `TMA` and `CTA`
      from the whole word in the name of a Class A to E (`TMA` first), and `CL B` and `CL C`; null for anything else,
      and for a Class A to E without the core's `hasTerminalCeiling` (an unlimited ceiling or one stored MSL above
      FL195: the en-route blocks). `SUA_SECTOR_KEY` joins the sectors of a TMA or CTA by the word and the words before
      it, whatever class each is filed under, and a Class B or C by its type and name. `suaTypeOfArea`,
      `verticalPosition` (3-69: Class B, C, TMA and CTA a cylinder below their highest ceiling, any other area its floor
      and ceiling; a floor stored above ground or MSL at 0 ft or below is the surface, a ceiling stored above ground or
      unlimited is unlimited; inside without an altitude; in whole feet, with a buffer that stretches the area up and
      down, 0 for SUA 1) and `suaLimitsFt` (the area's own limits) are the core's; `areaStem` gives the words before
      `TMA` or `CTA`. The KLN 89's formatting is its own, `data/navdata/SuaTexts.ts`: `suaName` (16 cells, a TMA or CTA
      by its stem, a trailing word that repeats the type dropped) and `suaLimits` (in the altitude unit of SET 8), what
      SUA 1 shows. Its numbers are `shownLimit`'s, which the airspace messages use too: the feet to the nearest 100, and
      in meters those hundreds of feet converted to the nearest 10 m (the KLN 89 trainer, 2026-12-29); whether the
      aircraft is inside an area stays judged by the exact feet.
    - The tick cost is in the roadmap's block 7b.
- **The airspace alert** (3-68 to 3-71; design of session 17, sections 6 and 8): the core's `AirspaceAlert`
  (`klncore/src/data/navdata/AirspaceAlert.ts`, moved from the KLN 90B in session 17), a calculation tickable after
  the engine (Core 2), built by `KLN89BCore` over the receiver, the air data, `memory.nav` (its warned and entered
  areas, cleared at every power-on, Core 6), the message handler, the facility loader, the core's settings
  `airspaceAlertEnabled` and `airspaceAlertBuffer` (SET 7, UI 9) and the KLN 89's texts
  (`data/navdata/AirspaceAlertTexts.ts`), and over the core's `AreaCompletion`, which it shares with the SUA list. The `init()`
  of each opens its boundary session in the background, as the SUA list's. The alert's rules are the KLN 90B's
  (kln90b/docs/architecture.md, "Alerts", has them in full) and for the KLN 89 a
  working assumption, since the trainer cannot show airspace: a search of the circle of the next 10 minutes every 10 s,
  grown in steps of 5 NM every 2 s after a fresh start (#583), by the core's SUA rules (above), the sectors of a
  Class B, C, TMA or CTA completed before the area is judged (#573) by the second search of `AreaCompletion`, which ends
  at 200 NM and shares one gate with the alert's own and the SUA list's, so that only one of them waits for the sim at a time (#699), the
  decision on the moment the circle was built for (#574), `Airspace Alert` when the next 10 minutes of the track meet an area or it is within
  2 NM, `Inside SUA` inside it, both stretched up and down by the buffer and neither in the approach modes. Without a fix it judges
  nothing, also when the list goes on completing an area both want: the next circle does once the fix is back. Its
  messages answer from flags it sets in its tick, so their `isConditionValid()` is pure (UI 13). The answer of a
  search is built into boundaries in budgeted tasks of 0.5 ms a frame and checked over two frames (Task 17b of
  session 17, the roadmap's block 17 has the cost).
    - **The texts** (`kln89AirspaceTexts(unitFormat)`), the formats of the trainer's program (`Kln89.exe`, design of
      session 17, section 8): line 1 `Airspace Alert` or `Inside SUA`; line 2 the name by `suaName` in 16 cells, a
      blank and the type right-aligned in 4; line 3 the area's own limits, never stretched by the buffer, in the unit
      of SET 8, with SUA 1's numbers (`shownLimit`): in feet in whole hundreds (`  500ft to 18000ft`, `Below  5000ft`,
      `Above  7000ft`), in meters in whole tens (`  150m  to  5490m `), `Unlimited` from the surface to unlimited. No fourth line: the sim names no
      controlling facility (#210). The alert gives an open message its lines again at each check, from the area it
      was posted for, so that a listed message follows a change of SET 8.
- **The time zone of a position:** the core's `TimezoneService`, the sim's `GET_TIMEZONE_INFO`, for APT 3.
- **The remarks** (`props.remarks`): the core's `RemarksManager` over the unit's remark slots (Core 4), keyed by the
  waypoint's ICAO, of airports (APT 6) and user waypoints (USR 3). It refuses a new waypoint's remark when 100 are
  stored (`RMKS FULL`) and keeps a remark cleared to blank lines, counted, until `deleteRemarks` (OTH 5, UI 9). A
  remark goes with its waypoint (#563; 3-57, 3-66; the trainer, 2026-12-05): the manager deletes the remark of every
  user waypoint the repository's sync topic reports removed, and `dropMissing(loader, repository)`, which the boot
  runs once after the restore of the user waypoints, drops the remark of a user waypoint the repository lacks and of
  a data base waypoint its ident search no longer finds. A search that fails keeps the remark, and so does a remark
  changed while the searches run. Its error goes to `reportErrors`.
- **The types of the waypoints** (`data/navdata/WaypointTypes.ts`): `waypointTypeOfIcao` gives `APT`, `VOR`, `NDB`,
  `INT` or `USR` (a user waypoint by `isUserWaypoint`, whatever its facility type), and null for a facility the unit
  has no page for (a runway, a visual point); `waypointType` throws for those. The untyped ident field and the
  approval filter by it (UI 10). `data/Countries.ts`, `countryOf`, gives the area of the Duplicate Waypoint page: the
  core's `getCountry` with one region of the KLN 89's own, `LW` as `MCD` (D-5).
- **The displays of a position** (`data/Format.ts`): the latitude and the longitude in the cells of the waypoint pages
  (`N 43°07.01'`), the distance in four cells (one decimal below 100), the bearing in three cells, and the radial
  of INT 2 and USR 2 in six (`formatRadial`, `313.3°`, rounded to the tenth first; `---.-°` for a radial
  that is not a number, that of a waypoint on its reference: the trainer, 2026-12-05).

## Core 12. The receiver

The GPS receiver is the core's (`klncore/src/gps/`, `klncore/src/gps/failures/`), moved from the KLN 90B in session 3.
[kln90b/docs/architecture.md](../../kln90b/docs/architecture.md), Core 3, describes how it models acquisition, signal,
solution and measurement; this section says how the KLN 89B uses it.

- **The wiring** (`KLN89BCore.asyncInit`). The `GPS` is built before the power supply, with:
    - the URLs of `gps_ephemeris.json` and `gps_sbas.json` in the instrument's `Assets` folder, from
      `INSTRUMENT_PATH` of `BorrowedIdentity.ts` (a unit test holds it equal to `INSTRUMENT_DIR` of
      `tools/packageFiles.mts`), `takeHomeMode: false` and `gpsAltitude: true`;
    - a listener of two empty methods: the KLN 89 has neither of the KLN 90B's two messages that the receiver's events
      raise;
    - `() => airdata.getIndicatedAlt()` as the altitude input, which is null until the air data's first tick and
      without a pressure altitude;
    - the platform's measurement, antenna attitude and signal random, and `NO_RECEIVER_FAILURES`.

  It goes into the services bag as `props.gps`. A subscriber of the power event built after the `GPS` calls
  `gps.reset()`, as the KLN 90B's `Sensors` does, so that the receiver's own handler has run first.
- **The tick.** The receiver ticks in `InputsTick` (Core 2). The start-up pages do not stop it: the search starts at
  the power-on, as the KLN 90B's does, and not after the pages are approved.
- **With the engine running** the unit is powered on at once and the receiver forced to a fix:
  `gps.gpsSatComputer.acquireAndUseSatellites()` runs after `forceReadyToUse()` has returned, because the power event of
  that power-on resets the receiver and would cancel an acquisition asked before. The forced acquisition is accepted
  without the transition state, and the SDK delays it until the ephemeris is loaded. The KLN 90B calls it from its
  welcome page, which the KLN 89 does not show on this path.
- **Fast GPS acquisition** is the setting `fastGpsAcquisition`, switched on SET 12 (UI 9): at a power-on the receiver
  starts from the true state, and a switch to Fast without a fix does so at once (`GPS.startFast`). Fast is the default,
  as on the KLN 90B (#640).
- **A unit on Real without a memory** has the position 0/0 and no almanac, so its power-on is an almanac search of many
  minutes, as on the KLN 90B.
- **What the KLN 89 asks of the receiver beyond the KLN 90B:** the pilot's deselection of a satellite (`deselect`,
  `reselect`, `isDeselected`: the satellite keeps its channel and its signal and leaves the solution at the next tick,
  and a power-off forgets it), and a GPS altitude (`gpsAltitudeFt`, with the option `gpsAltitude`: the sim's altitude
  plus a vertical error from the same draws as the horizontal one, held without a fix). Both cost the KLN 90B nothing.
- **The messages of RAIM en route** (B-2, B-5; design of session 17, section 9): the core's
  `RaimNotAvailableMessage` and `BadGeometryMessage` (`klncore/src/data/ReceiverIntegrityMessages.ts`, moved from the
  KLN 90B in session 17) with the texts of the trainer's program, `RAIM Not Available` / `Cross Check Position` and
  `Bad Satellite Geometry` / `See EPE on OTH 1 page`: lasting messages of the handler, after more than 10 s of GPS time
  without RAIM for the alert limit of the mode (`halForMode`), the second only for a geometry that fails the limit,
  neither without a position; their conditions are computed in the calculation tick (Core 2, UI 13).
- **The messages of RAIM in the approach modes** (B-2, B-5, 5-27 to 5-29; design of session 19a, section 7): the core's
  `BadGeometryApproachMessage`, `AprModeInhibitedMessage` and `PressGpsAprMessage`, moved from the KLN 90B into the
  same file in session 19a, with the program's texts (UI 13). The gate of approach active asks the live RAIM and two
  predictions (the core's `ModeController`, #453), at most every `APR_INTEGRITY_RETRY` (10 s) while it refuses; the
  tick cost was measured at the close (the roadmap, block 19a). OTH 1's `DEGRD` is judged by the alert limit of the
  mode (`halForMode`, UI 9).
- **The RAIM prediction series** (`klncore/src/gps/RaimPredictionSeries.ts`; design of session 19b, section 5.2; the
  KLN 90B's #589): a calculation tickable over the receiver's `raimPrediction` that runs the seven predictions of a RAIM
  prediction, the ETA less 15 minutes to the ETA plus 15 in steps of 5 (5-28, figures 5-29 and 5-30), one
  `predictRaim` per calculation tick and none before the context's `awaitInit` has answered. `start(lat, lon, etaMs,
  altitudeAided, halNm)` drops a running series; `results()` is the live array of the seven answers, null for one not
  yet computed, `isDone()` and `cancel()`. `KLN89BCore` builds one, ticks it right after `InputsTick` (Core 2) and puts
  it in `PageProps` as `raimSeries`; OTH 3 starts it and cancels it when it goes (UI 9), as the KLN 90B's STA 5 does
  with its own. The tick cost is in the roadmap's block 19b.
- **The rows** of OTH 1 and OTH 2 come from `receiverState` and `receiverRows` (`klncore/src/gps/ReceiverStatus.ts`):
  the state, and per satellite its PRN, state, SNR, elevation, azimuth (true), whether it has been tracked since the
  power-on and whether the pilot deselected it.
- **The package.** Both units' builds generate `gps_ephemeris.json` from `klncore/ephemeris/` with
  `klncore/tools/ephemeris.mts` and write it to `EPHEMERIS_ASSETS_DIR` of `tools/packageFiles.mts` (`INSTRUMENT_DIR`
  and `Assets`), where the aircraft's bridge page also probes for it. No file of that name is in `resources/`. The
  unit ships the KLN 90B's emptied `gps_sbas.json` (`[]`), so that the receiver adds no WAAS satellite.

## Core 13. The navigation engine

The core's navigation engine (`klncore/src/`: `NavState`, `ActiveWaypoint`, `Flightplan`, `ModeController`,
`NavCalculator`, the output filter) runs in the KLN 89B from session 8a on (spec of session 8a, section 7.1):

- **The state** is `memory.nav`, a `NavState` over FPL 0, `memory.flightplans[0]`, of the KLN 89B's sizes
  (`data/flightplan/KLN89BFlightplanSizes.ts`: 20 en-route waypoints, 35 legs in all, which every plan the store
  builds has) with the last active waypoint the boot restored (Core 1), created once by the boot and reset in place at
  every power-on, which keeps the Direct To
  over a short power-off (Core 6). The active waypoint saves what the first page
  needs in the user setting `activeWaypoint` (Core 4).
- **The sensors** (`NavSensors`) are built by `KLN89BCore`: the receiver, the indicator's course (`indicator.obsMag`)
  and the air data in, and `KLN89BNavOutputs` (`data/NavOutputs.ts`) out, Core 14.
- **The self test.** While `memory.nav.isSelfTestActive` is set, `NavCalculator` puts the fixed values of the self test
  on the outputs (the KLN 90B's rule; 3-3): the distance 34.5 nm, the deviation half scale right at a scale of 5 nm,
  FROM, the bearing 130 degrees for the RMI and the autopilot, the desired track 315 degrees, the waypoint alert on,
  and `setMode` with the self test (`GPS APPROACH MODE` 3). `SelfTestPage` sets the flag (UI 7), and the engine's fixed
  course reaches only `GPS WP DESIRED TRACK`: the KLN 89 has no course output.
- **Flying FPL 0** (sessions 10 and 11): an edit of FPL 0 activates the nearest leg (#551), `Use?` replaces FPL 0
  and calls `onFpl0Replaced()` (#503, #538), and the engine sequences, anticipates the turns while
  `turnAnticipation` (SET 4) is on, and raises the waypoint alert, all as on the KLN 90B: the KLN 89 adds no engine
  code. `test/flight/Flightplan.test.ts` holds its use of it. The tick cost was measured at the close (the roadmap,
  block 10 and 11).
- **Leg and OBS mode** (session 13; design, sections 7 and 11): the OBS button calls the engine's
  `setExternalObsMode` (UI 2), the KLN 90B's GPS CRS switch, which lays the course at the switch (the indicator's while
  it is read, else the course of the path at the waypoint, #151), holds it true, and without an active waypoint enters
  the hidden OBS mode (#537); back to Leg it re-orients onto FPL 0's nearest leg on the FROM side and flies the course
  as a Direct To on the TO side (4-39). The engine does not sequence in OBS mode. The KLN 89 adds no engine code: the
  Direct To page lays the course of a Direct To and keeps it for ACTIVATE (UI 9), and the mode field steps it
  (`stepObs`, UI 4). The engine's own Direct Tos of the mode changes have a from waypoint with an empty ident, a pilot's
  the ident `d` (`data/PilotDirectTo.ts`), by which NAV 1 and the course message tell them apart.
  `test/flight/ObsMode.test.ts` flies both mode changes on both sides of a waypoint and the course read from the
  indicator.
- **The approach modes** (sessions 18 and 19a; 5-2 to 5-4): the `ModeController` arms an approach in FPL 0 by itself
  within 30 NM of its airport, ramps the scale to 1.0 NM, and activates it 2 NM before the FAF, from where the scale
  falls to 0.3 NM with the distance to the FAF, as the real unit does; the maintainer let the core's rules run rather
  than hold them off by an option. The engine does not sequence past the missed approach point. **The GPS APR switch** (`EVT_APPR_ARM`; design of session
  19a, section 5) calls `armApproachPressed()` through `MainPage.approachArmPressed` (UI 2): en route it arms the
  approach at any distance (the scale changes only within 30 NM), in ARM it disarms to en route and
  keeps the approach disarmed until the next press (#139), in ACTV it returns to ARM; in OBS mode the
  same between en route and ARM. In ACTV before the FAF the next calculation activates again, the open #162 (ruling R7
  of session 19a). Every Direct To flown on the Direct To page calls `deactivateApproach()`, APR ACTV back to ARM (5-4
  step 5; UI 9); OBS in ACTV goes to ARM too, and the approach's deletion to en route. So does another approach loaded in
  ACTV: `nav.approachActiveLeg` holds the leg of the MAP of the approach for which ACTV began, and ACTV ends when FPL 0 no
  longer holds that leg (#670). An entry that makes room in a full FPL 0 leaves the approach whole (#664), so ACTV
  stays. The next calculation arms another approach within 30 NM of the new airport (the trainer, 2026-12-29, which flew the load of another approach). The same approach
  loaded again counts as another one, which is our inference, not flown; past the FAF such a load leaves the unit in ARM.
  A Direct To that stays on the FAF of the removed approach neither activates again nor lists `Arm GPS Approach`:
  `getActiveFafLeg` returns only a FAF that is a leg of FPL 0. **The scale** is the core's
  `CdiScale` (`nav.cdiScale`; `nav.xtkScale` reads the scale in use) with the trainer's rules (2026-12-29): at every one of
  these changes it ramps to the new mode's 5.0 or 1.0 in 30 s from where it is, also when no MAP lies ahead in ACTV
  (#671). A new step the pilot chose already stays, and so does a tighter one than both, as 0.3 at a disarm. In ACTV the
  scale is 0.30 + 0.35 x the distance to the FAF in NM, which a wider scale reaches in 5 s. The self test sets it to
  5.0 at once, whatever ran before. NAV 1 shows the scale in use (`cdiScale.shown`), and its knob takes the scale off a
  change and gives it back (`cdiScale.click`, #660; UI 9). `GPS APPROACH MODE` follows the mode, and FCS LOC ENG the
  chosen step of the scale (Core 14). The engine asks the variation of
  the navigation by `getNavigationMagvar`, the approach's while an approach waypoint is active (Core 11).
  `test/flight/Approach.test.ts` flies the arming, the activation, the missed approach, the cancels and the integrity
  cases.
- **DME arcs** (session 19b; 5-22 to 5-27): the engine flies an arc's leg as on the KLN 90B. Where an arc starts
  is decided by the conversion at the load (#603; the trainer, 2026-12-15; `kln90b/docs/architecture.md`, "The start of
  a DME arc"): an arc that begins an approach or a STAR is movable and starts at the intercept on the present radial,
  or, loaded outside the arc's radials, at its published start fix; every other arc starts at its published start fix,
  or, with none in front of it or one more than 0.3 NM off the arc's circle, at a computed waypoint at its published
  beginning, and is not movable. The arc's radials are those of its fixes. The preview keeps the entry it was opened with, and
  the load computes it again from its own position (#666; the trainer, 2027-01-01): the plan of a load, made at the ENT of
  `ADD TO FPL 0?` and again at the ENT of each question, takes the legs from the core's `enterArcFromPresentPosition`, so
  that the adjacent duplicate and the redundant waypoints are judged on the entry that is loaded.
  `MOVE?` on FPL 0 and on NAV 4 (UI 9) calls the core's `moveArcEntry(fpl, idx, activeWpt, gps)`
  (`klncore/src/data/flightplan/ArcEntryMove.ts`, moved from the KLN 90B in
  session 19b without its status line text), which recomputes the intercept on the present track
  (`SidStar.recalculateArcEntryData`), stores it with `Flightplan.setArcEntry`, tells the active waypoint
  (`onArcEntryMoved`) and returns `moved`, `noIntercept` or `gone` (the leg no longer a movable entry); the unit shows
  `No` / `Intcpt` on `noIntercept`, also when the aircraft has slowed down to 30 kt since the question. With turn
  anticipation on or off (#616), the arc's end fix is sequenced at the bisector of its turn, which counts on an arc only while the
  aircraft crosses it forward by more than 5 degrees (#591; the trainer's program, 2026-12-15), and with it on not before the turn onto the arc has ended (#621). With it off the real unit, and ours, drops a long arc
  joined by a sharp turn at once. The turns onto and off
  an arc are flown on a circle of their own, whatever the ground speed, up to the one at which it needs 25 degrees of bank
  (4-9, 5-25; #605, the trainer, 2026-12-26). `kln90b/docs/architecture.md` (`NavCalculator`) has both rules. An arc with more than 180
  degrees ahead sequences its end fix at once, with turn anticipation on or off. That is a limit of the real unit, which
  cannot fly such an arc (the trainer dropped its end fix within seconds, 2026-12-15; the maintainer, #590), and
  `klncore/test/unit/data/navdata/NavCalculatorArc.test.ts` holds it.
- **The messages.** Of the engine's `navMessage` events (`NavEvents`), `KLN89BCore` shows `noActiveWaypoint` as
  `No Act` / `Wpt` in the scratchpad (C-1) and `noApproach`, the switch without an approach in FPL 0, as `No Apr` /
  `In Fpl` (the program's text; on a unit not approved for approaches the switch always answers so). The unit's own
  messages are UI 13.
- **The cross track between two calculations** (#643; the trainer, 2026-12-29; the design
  `docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md`, section 4): `NavCalculator` also works out how fast the cross
  track changes (`memory.nav.xtkSpeed`), and `FastNavigation` adds that speed times 0.1 s to `memory.nav.xtkCarried` in every fast
  tick. The next calculation sets it to `xtkToActive` again. NAV 1's bar and `Fly` and the D-bar show the carried value, NAV 4's row 3 and
  every decision of the engine the calculated one. Nothing is carried while flagged and at rest, nor in a paused sim from its
  second calculation on (the first one still sees the movement up to the pause). The same tick moves the
  ramps of the CDI scale. `test/flight/CrossTrackCarry.test.ts` holds the even movement of `GPS WP CROSS TRK`.
- `test/render/Navigation.test.ts` flies a Direct To on the booted unit and holds the SimVars, the 16 Hz cross track,
  the null state, the switch and the reset in place, and the outputs of Core 14.

## Core 14. The outputs to the aircraft

The spec of session 9 (`docs/superpowers/specs/2026-12-07-session-9-outputs-design.md`, section 4) maps every output
of the real unit to its pin and to the SimVar or LVar that stands for it; [aircraft-interface.md](aircraft-interface.md)
lists them for aircraft developers.

- **The ports.** `src/Interconnect.ts` has one `OutputPort` per physical interface of the KLN 89 (IM 1-2 to 1-4, 2-4 to
  2-8, figure 2-17), each documented with its pins and signal: `analogNav` (the lateral deviation, P892-11 and -12),
  `superflag` (the lateral flag P891-10 and -11, the superflag P892-9 and the TO/FROM pair P892-32 and -33, one port
  because the sim has one flag), `obiBus` (P891-7 to -9), `wptAnnunciator` (P891-15), `msgAnnunciator` (P891-16),
  `approachLamps` (P891-17 and -18), `fcsLocEng` (P892-17), `altitudeAlertAnnunciator` (P891-19),
  `altitudeAlertAudio` (P892-15 and -16),
  `rs232Out` (P891-2) and the fictional `sim`. A port is a name and `write`: no port
  fails before the failure system comes. The input `power` (P892-19) sits beside the input ports of Core 8.
  `gps(port)` returns the port while `Output.WriteGPSSimVars` holds, else `NULL_OUTPUT`; it reads the setting at every
  call, so that the runtime override (Core 15) takes effect at the next write. The `L:KLN90B_*` outputs never go
  through it. The KLN 89 has no ARINC 429, so there is no `navData` choice and no `rmi` choice: the navigation data
  always go out on `rs232Out`, the bearing on `obiBus`.
- **`KLN89BNavOutputs(bus, interconnect, hardware)`**, the KLN 89's counterpart of the KLN 90B's `SensorsOut`, in
  `PageProps` as `outputs`. Every write has a `//Real unit:` comment with its pin or RS-232 item, its signal and its IM
  page, or says that it is fictional. It writes the GPS SimVars with the KLN 90B's names, units and value rules:
  `GPS OVERRIDDEN`, the CDI scale and the active flags with the vertical constants, the desired track and track angle
  error, `GPS OBS VALUE`, the bearing, the distance, the position, ground speed and track with the variation, the
  flight plan index and count, the next and previous waypoint, and the mode (`K:GPS_OBS_ON`/`OFF`,
  `GPS IS APPROACH ACTIVE`, `GPS APPROACH MODE`, 1 armed and 2 active, 3 during the self test). Its magnetic values
  take the variation `NavCalculator` passes, the navigation's (Core 11). `GPS WP CROSS TRK` comes from the core's
  `SignalOutputFilter`, written by the 16 Hz signal tick; between two calculations `setCarriedXtk` gives the filter the carried
  cross track ten times a second, and writes `GPS CDI SCALING` when the scale has changed (#643). `setWPTETE` and `setDestETE` write nothing (no KLN 89 output
  carries a time), `setAnnunTest` writes nothing (the lamp outputs light themselves on the self test), and `setPos`
  leaves the integrity warning unused (an ARINC 429 bit of the KLN 90B).
- **The TO/FROM output:** `setToFrom` writes `L:KLN90B_HSI_TF_FLAGS`, 0 while the engine's TO/FROM is null (flagged), 1 for TO and 2 for FROM, the same
  as the triangle on NAV 1. The engine's rule is the core's, shared with the KLN 90B: FROM only behind a waypoint without a next leg, which is the last one of
  FPL 0, the missed approach point, a Direct To outside FPL 0 and every waypoint in OBS mode (#705). The output has no band in which it shows neither
  (the maintainer, 2027-01-01, [decisions.md](decisions.md)). `ToFromTurn.test.ts` holds TO through an anticipated turn, and the flights of `DmeArc.test.ts` along the
  KAUW arc.
- **FCS LOC ENG** (P892-17, IM 2-7; design of session 19a, section 6): `setMode` writes `L:KLN90B_FcsLocEng` on
  `fcsLocEng`, true while 0.3 NM is the chosen step of the CDI scale (`chosenScale`, the engine's `cdiScale.chosenStep`;
  the trainer, 2026-12-29): from the first moment of approach active, also when the pilot chose 0.3 NM in another mode,
  and off when the ramp out begins; IM 2-7 has the output on already while the scale changes from 1.0 NM. False otherwise and during the self test
  (a call: no source names a test value); a pin, so not through `gps()`. The aircraft-interface document has its row.
- **The RMI bearing:** `setWpBearing` writes `bearingToActive`, magnetic with the variation of the navigation (the
  aircraft's, or the approach's while an approach waypoint is active), to
  `L:KLN90B_GPS_WP_BEARING` on `obiBus` (0 without one), and `bearingForAP` to `GPS WP BEARING` and
  `GPS WP TRUE BEARING`.
- **The lamps:** `setMessageLight` and `setWptAlertLight` write `L:KLN90B_MsgLight` and `L:KLN90B_WptLight` on their
  ports; the status column calls them from its display tick (UI 4).
- **The altitude alert** (#579; design of session 14, section 12.2): `L:KLN90B_AltAlert` on `altitudeAlertAnnunciator`
  has one writer, `writeAltitudeAlert`, which writes `selfTestLamp || patternActive` (the session's ruling R1, so that
  two causes never fight over the LVar): `setAltitudeAlert`, the tone generator's alert sink, sets the pattern part,
  and `setAltitudeAlertSelfTest`, which the status column calls in every display tick with the self test's state and
  `Output.AltitudeAlertEnabled`, the self-test part, writing only on a change. `setAlertVolume` writes SET 9's volume
  to `L:KLN90B_AlertVolume` on `altitudeAlertAudio`, called by the generator at its construction and at each change of
  `altAlertVolume`.
- **`L:KLN90B_Rs232OutputTransmitted`** (fictional, on `sim`): `setRs232Transmitting`, false at the construction and
  at every power change, true from `PageManager.startMainPage`, the end of the boot on the Self Test page and at a
  start with the engine running alike. A disabled unit keeps its value.
- **The claim:** `claimGps()` claims `GPS OVERRIDDEN` and writes the null state of the GPS SimVars
  (`writeGpsNullState`): at the construction in the boot (spec of session 9, section 7.4, as the KLN 90B's
  constructor), at every power change, and at the resume from hot swapping. The null state sends `K:GPS_OBS_OFF` (#632),
  because OBS mode is the unit's own state; the KLN 90B's does the same unless an external LEG/OBS switch is installed,
  which the KLN 89 has no input for. While the unit is disabled it does nothing, at a power change (the KLN 90B's
  #350) as at the boot (the KLN 90B's #609). Its early return without
  `Output.WriteGPSSimVars` mirrors the KLN 90B's `reset()` and is redundant, since every write in it goes through
  `gps()` anyway: no test can tell it from its absence. What the tests hold is the behavior: a power cycle with the
  override off writes no GPS SimVar.
- **In OBS mode** the engine's desired track is the OBS course, so `GPS WP DESIRED TRACK` and `GPS OBS VALUE` carry
  it and TO/FROM is taken from it; the course is written at the OBS press and at each click of the mode field,
  not only at the next calculation (`test/flight/ObsMode.test.ts`).
- **At a power change** the outputs write the null state of the LVars (the flag 0, the bearing 0, both lamps off, the
  RS-232 LVar false, the alert lamp off with both its parts cleared, FCS LOC ENG false) whatever
  `Output.WriteGPSSimVars` says, as the
  KLN 90B's `setPoweredOff`, and reset the D-bar
  filter at a power-off.
- Tests: `Navigation.test.ts` (the outputs on a flown Direct To, TO/FROM at the abeam line and right on the waypoint, the null states, the claim at the boot, no times), `Lamps.test.ts` (each lamp's rule
  and port, the alert lamp in the self test), `AltitudeAlert.test.ts` (the volume LVar, the tones and the alert lamp),
  `Rs232Transmitted.test.ts`, `SelfTestPage.test.ts` and `Boot.test.ts` (the self test's values and lamps),
  `ApproachModes.test.ts` (the GPS APR switch, `No Apr` / `In Fpl`, `GPS APPROACH MODE` against the mode and FCS LOC ENG
  against the chosen scale, the self test, the null state and `Output.WriteGPSSimVars`), and the flight tests `DirectTo.test.ts` (TO before
  the waypoint, the RMI bearing, the WPT lamp, FROM past it), `ObsMode.test.ts` (the outputs and TO/FROM in OBS mode)
  and `Approach.test.ts` (the lamps and FCS LOC ENG every second of an approach).

## Core 15. `SimVarSync`: power, hot swap and the overrides

`src/SimVarSync.ts` is a copy of the KLN 90B's `SimVarSync` cut down to what the KLN 89 has (spec of session 9, section
7). `KLN89BCore` builds it after `pageManager.bootDone`, so its poll of `SYNC_TICK` (100 ms, a timer of its own) starts
when the boot is done, as the KLN 90B builds its own after the awaits of its boot: the Power-On page's timer and the
boot's continuation do not stop with the ticks, so a disable during the boot would leave a start-up running in a unit
taken out. **A unit that is disabled at the load** is known before the poll: `KLN89BCore.asyncInit` reads
`L:KLN90B_Disabled` once into `Hardware.isDisabled`, before the outputs exist, and builds the `TickController` disabled
(the KLN 90B's #609). No start-up can run then: the unit takes no power event, and a start with the engine running has
none. Each poll, in order:

- **The power:** with `Input.ElectricitySimVar`, a name ending in `:<index>` gets the index of
  `L:KLN90B_ElectricitySimVarIndex` (a value that is not a whole number of 0 or more is ignored, and the last valid
  index stays, #629), and the SimVar is read as a bool through the `power` port, with the battery's SimVar where one is
  configured, into `BatteryPowerSupply.setSources`. Then the shutdown the emergency battery asked for, or the return of the bus
  for a unit that is shut down (Core 1).
- **The hot swap:** `L:KLN90B_Disabled`, the only read of that LVar after the boot's own, into `setDisabled`. A change sets
  `Hardware.isDisabled`, the one flag every gate reads (the KLN 90B's #138), switches the `TickController` (whose stop
  calls `InputsTick.onTicksStopped`, which stops the receiver's tracking) and ends keyboard mode
  (`PageManager.resetKeyboard`). Disabling releases `GPS OVERRIDDEN` through `gps()`; enabling calls
  `outputs.claimGps()` and then `sync()` of the planner `kln89` (Core 19), which wrote nothing while the unit was out.
  While disabled, `KLN89BCore.onInteractionEvent` drops every event (Core 3) and a power change does not claim the GPS
  (Core 14).
- **The overrides:** `L:KLN90B_ObsSource` into `settings.input.obsSource`, which `IndicatorInputs` reads at its next
  read; `L:KLN90B_HeadingInput` into `settings.input.headingInput`, but only together with `headingConfigured`
  (Core 5), so that the LVar cannot switch on a heading without the air data computer; `L:KLN90B_WriteGpsSimvars` into
  `setWriteGpsSimVars`, which stores a change in `settings.output.writeGPSSimVars` and, unless the unit is disabled,
  writes `GPS OVERRIDDEN` through the `sim` port (so that the release reaches the sim although the option is off) and,
  to on, `outputs.writeGpsNullState()` and `sync()` of the planner `kln89` (Core 19), which was not written while
  the option was off. A switch while disabled is only stored; the resume acts on it. The settings
  object is the one parsed at the boot (Core 5), mutated in place.

Tests: `Power.test.ts` (the electricity SimVar with the ride-through, a short loss during the start-up, the index
override, nothing read before the boot's end), `HotSwap.test.ts` (the stop of the ticks and of the receiver, the
release, the dropped events, keyboard mode, the resume, a power change while disabled, the key off) and
`Overrides.test.ts` (the course source, the GPS SimVars off and on, a switch while disabled either way, the heading
input on and off and left off without an air data computer).

## Core 16. The altitude alert, VNAV and the minimum safe altitudes

Session 14 (`docs/superpowers/specs/2026-12-09-session-14-alt-design.md`). The tones, the alert and the MSA grid are
the same in both units and are the core's, cut and moved from the KLN 90B with its tests; VNAV is where the units
differ most and is the KLN 89's own class.

- **The tone generator** is the core's `AudioGenerator` (`klncore/src/services/AudioGenerator.ts`), built by
  `KLN89BCore` right after the outputs with `AudioGeneratorOptions`: `alertingInstalled` from
  `Output.AltitudeAlertEnabled` (without it it plays nothing), the `volumeSink` to `outputs.setAlertVolume` and the
  `alertSink` to `outputs.setAltitudeAlert` (Core 14), and the setting `altAlertVolume`. It asks the SDK's sound server
  for one `kln_short_beep` at a time and plays the next when the sim reports the end of the last
  (`KLN89B.onSoundEnd`, then `KLN89BCore.onSoundEnd`). **The lamp never stays lit:** each requested tone arms a bound of
  `TONE_BOUND_MS` (3 s, for every tone); a tone whose end is not reported by then (an aircraft without the sound)
  darkens the lamp and drops the rest of the pattern. A new pattern replaces the one that plays and keeps the lamp lit;
  `silence()`, which `KLN89BCore` calls at every power event, drops the pattern and darkens it. A late end of a tone of
  a dropped pattern is counted against a newer pattern; it cannot keep the lamp lit (the class comment). It is
  `props.audio`.
- **The altitude alert** is the core's `AltAlert` (`klncore/src/services/AltAlert.ts`; 4-16), a calculation tickable
  right after `InputsTick`, over `memory.altAlert` (the core's `AltAlertMemory`), `() => memory.vnav.selectedAltitude`
  (ALT 2's selected altitude), `Output.AltitudeAlertEnabled`, the `Airdata` and the generator, with the settings
  `altAlertEnabled` and `altAlertWarn`: three short tones when the indicated altitude, rounded to 100 ft, comes within
  1000 ft of the selected one, two on reaching it, four on leaving the warn band after it; a selected altitude of 0 is
  none (#518), Alert OFF forgets the progress, a lost altitude input keeps it (#519), and a new selected altitude arms
  it again. It runs only with an altitude input: `airdata.getIndicatedAlt()` is null without one, so an
  indicated altitude entered on ALT 2 never alerts.
- **VNAV** is `data/Vnav.ts` (`Vnav`, a calculation tickable after `NavCalculator`; 4-17 to 4-21; design of session 14,
  section 9), a copy of the KLN 90B's `Vnav.ts` changed from an angle to the vertical speed and the groundspeed. Its
  state is `memory.vnav` (`VnavMemory`: the state Inactive, Armed or Active, the selected altitude, the waypoint as a
  leg of FPL 0 or null for the active waypoint, the target waypoint the path was laid to, the offset, the vertical
  speed, the slope in feet a NM and the alert's flag `alertDone`), reset in place at every power-on; the groundspeed and
  the entered indicated altitude are the kept
  settings `vnavGroundspeed` and `vnavFromAltitude`, the latter written by the engine too. The instance keeps only
  what it computes again in every tick, `timeToStart` and `advisoryAltitude`. The from altitude is
  `airdata.getIndicatedAlt()`, else the entered one.
    - **The path** (the maintainer's option A): the slope is set once when the path is laid, `|VS| * 60 / GS` with the
      entered groundspeed, and the path runs through the target point at the selected altitude; the start lies
      `(selected - from) / slope` before it. Armed, the time to the start is its distance over the GPS groundspeed; a
      time that is not above 0 makes VNAV active (the KLN 90B's rule). Active, the advisory altitude is the path's
      altitude at the aircraft's distance from the target point, never clamped (the session's ruling R8); VNAV ends
      when that distance reaches 0. A flagged navigation (#514) keeps the state and the path and gives null times
      and altitudes.
    - **The target distance:** the distance to the active waypoint plus the legs of FPL 0 up to the VNAV waypoint plus
      the offset; a sequenced waypoint with a positive offset, the offset less the distance flown along the active
      leg; past a waypoint the unit does not sequence, the distance to it with an offset of 0 (#516) and the offset
      less it otherwise. A null distance is a waypoint no longer valid: on FPL 0 in Leg mode by the leg object, off
      the plan and in OBS mode by the ICAO of the active waypoint (#338).
    - **The inputs:** `setVerticalSpeed` lays the path (sign by the direction) and ticks; 0 makes VNAV inactive.
      `startByCursor`, which ALT 2 calls when the cursor reaches the vertical speed while VNAV is inactive, lays it
      from the unrounded required rate, active at once. The selected and the from altitude, the waypoint
      (`stepWaypoint` over `choosableWaypoints`) and the offset (capped by `offsetCap`, the next leg's whole NM less 1)
      make VNAV inactive with the inputs kept, only when the value changes; the groundspeed keeps the path and
      rescales the shown rate. The end and a lost waypoint reset the inputs (`resetInputs`): the entered indicated
      altitude
      takes the selected one, the waypoint goes back to the active one, the offset and the vertical speed to 0.
    - **The shown rate:** `requiredVerticalSpeed` while inactive, `(selected - from) * GS / (60 * distance)` rounded
      to the nearest 100 (the trainer, 2026-12-09), null beyond 9900 fpm (#501), without an active waypoint, while
      flagged and with the target not ahead; `shownVerticalSpeed` and the unrounded `shownRate` give the path's rate
      at the entered groundspeed while armed or active.
- **`Vnv Alert`** is `data/VnavAlert.ts`, a copy of the KLN 90B's `VnavAlert.ts` after `Vnav`: once per arming, when
  `timeToStart` first falls to 90 s or less, a one-time message, unless ALT 2 is the page of the page area and no
  full-screen page covers it (in place of the KLN 90B's NAV 4); the flag is `memory.vnav.alertDone`, cleared while
  VNAV is inactive. A new rate on an armed path brings no new alert (#418, #517).
- **The minimum safe altitudes:** the core's `MSA` (`klncore/src/services/MSA.ts`), its one-degree grid
  `klncore/assets/msa.json`, which each unit's build copies into the instrument's `Assets` folder (`copyMsa` of
  `klncore/tools/msaAsset.mts`) and the boot loads in the background (Core 1). `data/AltitudeMinimums.ts` is a
  calculation tickable after `VnavAlert`: ALT 1's display tick asks `msa()` and `esa()` and gets the values of the last
  calculation, and the tickable computes them for two more calculation ticks after the last ask and then drops them,
  so that only a shown ALT 1 costs (the ESA walks every leg of FPL 0) and ALT 1 shown again shows dashes rather than
  old values until the next calculation. The MSA is the grid's
  `getMSA` at the receiver's position with a fix, the highest cell within about 5 NM (#597); the ESA is the
  KLN 90B's rule of its NAV 3 (#502): the highest MSA from the present position to the active waypoint, in Leg mode on
  FPL 0 raised by the highest along FPL 0 from the active index to its last leg, or to an approach's missed approach
  point and no further (design of session 18, section 10; the KLN 90B's `getFutureLegs` stops there too). Null (dashes)
  without a fix, without an active waypoint for the ESA, outside the grid and until the grid has loaded (`onMsaLoaded`).
- **Tick cost** (a throwaway benchmark of session 14, Node on the maintainer's PC): the ESA along a full FPL 0 of 35
  legs zig-zagging over the real grid 0.21 ms a calculation (with the walk of #597, 2026-12-17, 0.03 ms), one `Vnav.tick` to the last of 35 waypoints 0.005 ms;
  at ten times slower 2.1 ms and 0.05 ms.

## Core 17. The calculator: the trip and the timers

Session 15 (`docs/superpowers/specs/2026-12-09-session-15-cal-design.md`). The arithmetic is the core's: the wind
triangle of `klncore/src/data/Wind.ts` (moved from the KLN 90B in the session), the air data conversions of
`klncore/src/data/Conversions.ts` (the density altitude of the standard atmosphere since #580, and `mach2Tas` with a
recovery factor, which the KLN 89 passes as 0: the temperature entered on CAL 6 is taken as the static one, the only
reading that fits figures 4-89 and 4-90), the sun of `klncore/src/data/Sun.ts` and the MSA grid (Core 16). The pages
are the KLN 89's own (UI 9); two classes hold what outlives them:

- **The trip** (`data/Trip.ts`, `props.trip`; 4-21 to 4-25; design, section 8), a calculation tickable right after
  `CalTimers`. Its inputs are the kept settings `calTrip*` (Core 4); the facilities of its two ends are
  `memory.cal.tripFrom` and `tripTo`, which `Trip.restore(loader)` loads from their saved ICAOs at every power-on, in
  the background and not awaited (`bootPowerOn` in `KLN89BCore`, the pattern of `data/LastWaypoints.ts`): until then a
  field shows `_____`, an answer counts only while it is the latest restore and the setting still names the same ICAO
  (a pilot's entry during the load wins), and a saved waypoint that does not load clears its setting with no message.
  `setWaypoint`, `togglePresentPosition`, `toggleMode` and `stepPlan` are the pages' inputs, each followed by a
  computation at once.
    - **Wpt mode:** the two ends, `P.Pos` being the receiver's position while it has a fix (without one only a trip
      with `P.Pos` is dashed); the bearing is the initial true bearing shown magnetic by `KLN89BMagvar`'s variation at
      the From point (`getMagvarForCoordinates`: the manual value, else the model; never a VOR's published one); the
      distance is `greatCircleNm` of `data/ReferenceMeasure.ts`, the function of the waypoint pages' bearing line and
      of INT 2 and USR 2, so that CAL 1 agrees with them; the ESA is the grid's `getMSAFromTo`. Two equal positions give
      no bearing, a distance of 0 and no ESA (the trainer).
    - **Fpl mode:** the plan of `calTripPlan` in `memory.flightplans`, taken whole from its first waypoint whatever is
      active, also during a Direct To (the trainer); the sum of its legs and the grid's `getMSAForRoute`; fewer than
      two waypoints dash everything.
    - **When it computes:** in a calculation tick while CAL 1 or CAL 2 asked (`values()`) within the last two ticks,
      and at once when a page asks after longer, so that a page shown again shows neither dashes nor old values; the
      ESA stays dashed until the grid has loaded (`onMsaLoaded`). Each time it first asks the repository for its user
      waypoints: one deleted (on OTH 4) empties its end and the setting, also behind `P.Pos`, and one the repository
      holds as another object is followed.
    - `tripEteSeconds`, `fuelRequired` and `gsUsedKt` are the pure rules the pages show: the ETE from the distance and
      the groundspeed shown (`speedFieldKt`, Core 10), the fuel from the ETE in exact hours times the flow plus the
      reserve; `data/CalFormat.ts` rounds and dashes them (the ETE to the minute, `-:--` above 9:59 and at a
      groundspeed of 0, the fuel `----` above 9999).
- **The alarm and the elapsed time** (`data/CalTimers.ts`, `props.calTimers`; 4-25, 4-26, B-6; design, section 9), a
  calculation tickable right after `InputsTick`, over `memory.cal`, the `Clock` (Core 9), the message handler and the
  offset of the system zone. The alarm is a UTC minute of the day and a flag; `stepAlarmHours` and `stepAlarmMinutes`
  step it as a time of day in the zone shown (the minutes wrap within the hour shown, which a zone of half an hour
  makes differ from UTC's), `stepInHours` and `stepInMinutes` as an interval from now (0:00 to 9:59, the minutes
  without carry); a first click starts from the current minute, and a click arms the alarm unless it lands on the
  current minute. `inMinutes()` is the interval while armed, null above 9:59, and 0 in an expired alarm's minute. The
  tick disarms the armed alarm when the clock's minute of the day equals it and posts the one-time message
  `Timer Expired`; a jump of the clock over the minute fires nothing, and the alarm stays armed for that minute of the
  next day. `Elapsed` counts one minute for each change of the clock's minute it sees (`lastClockMinute`, an absolute
  minute), so that a jump counts one; `resetElapsed()` is CLR. A power-on's reset clears both.
- **Tick cost:** not measured. The trip's ESA along a plan is the walk of ALT 1's ESA (0.03 ms for 35 legs, Core 16)
  and runs only while CAL 1 or CAL 2 asked; `CalTimers` compares a few numbers; CAL 7's wind and CAL 8's sun times are
  computed in their pages' display ticks.

## Core 18. The fuel computer, the bus monitor and the brightness

Session 16 (`docs/superpowers/specs/2026-12-09-session-16-set-oth-design.md`).

- **The fuel computer** is the core's `FuelComputer` (`klncore/src/inputs/FuelComputer.ts`), cut free of the KLN 90B's
  plane settings, ports and user settings and moved from its `Sensors.ts` with its tests (design, section 5). It reads
  the plane settings of the core's `FuelComputerSettings` (`klncore/src/inputs/FuelComputerSettings.ts`, with the enums
  `FuelUnit` and `FuelType`), which `KLN89BPlaneSettings` extends, through the `rs232In` port of `Interconnect`, and
  keeps the entered fuel on board in the core's settings `fuelOnBoard` and `fuelUsedSample`. The largest entered value
  is the option `maxFob`: 9999 here (the trainer), 99999 on the KLN 90B. `KLN89BCore` builds it with the other inputs,
  resets it on every power event as the KLN 90B's `Sensors` does (the entered fuel on board stored at a power-off and
  read back at a power-on), ticks it in `InputsTick` after the air data (Core 2), and hands it to the pages as
  `props.fuelComputer`. Its values are in the configured unit, null while missing (#458): `fob`, `fuelFlow1` and
  `fuelFlow2`, `fuelUsed1` and `fuelUsed2`, `getTotalFuelFlow()`, `getTotalFuelUsed()`, and `numberOfEngines`, read
  once at the construction. With `FOBTransmitted` false the pilot's entry (`enterFob`, from OTH 7 and the Fuel on
  Board page) is counted down by the rise of the fuel used (#530).
    - **The full fuel quantity** (`input.fuelComputer.fullFuel`, `Full?` of the Fuel on Board page): the key's value,
      or, without the key, `KLN89BCore.resolveFullFuel` writes the aircraft's `FUEL TOTAL CAPACITY` in gallons times
      `FUEL WEIGHT PER GALLON`, converted by the fuel computer's `convertFromPounds` and rounded, at most 9999, back on
      the settings object at the boot (the ruling of the build: one conversion for every unit).
    - **A start with the engine running** shows no Fuel on Board page, and `KLN89BCore` enters the aircraft's
      `FUEL TOTAL QUANTITY WEIGHT EX1` as the pilot's fuel on board when the computer does not send it, after
      `forceReadyToUse()` has returned, because that power-on's power event reads the stored fuel on board first
      (design, section 12; the maintainer, 2026-12-09).
- **The bus monitor** (`data/BusMonitor.ts`, `props.busMonitor`; 3-67, 3-68; design, section 7), a calculation
  tickable right after `InputsTick`. Each tick it measures the voltage (`measure()`): 0 V while the unit's circuit is off, because the
  measuring pin P892-18 hangs on the unit's own breaker (IM 2-57), else the SimVar of `Input.BusVoltageSimVar` in volts through the
  `power` port. Every number is a reading, 0 V included (the trainer and the maintainer, 2026-12-31, #711). Its message `Low Bus Voltage` /
  `Check Charging System` (B-3) is a `FlagMessage` of `ModeMessages.ts` in the handler's `persistentMessages`: the
  flag holds while `busAlertEnabled` (SET 10) holds and the reading has stayed below `Input.BusVoltageAlert` for
  longer than `Input.BusVoltageAlertDelay`, timed by the core's `SustainedCondition` on the receiver's time. A power-off clears the flag and the delay (`onPowerOff` of the message). The
  power loss itself stays `Input.ElectricitySimVar`'s (Core 15).
- **The emergency battery** (`data/EmergencyBattery.ts`, `props.emergencyBattery`; #711, its design, sections 3 and 4), a calculation
  tickable right after the bus monitor. The unit is *on the battery* while the battery supplies and the circuit is off or the voltage is
  below `UseBelowVoltage`; its `FlagMessage` `Using Emergency` / `Battery` is then listed and `L:KLN90B_EmergencyBatteryInUse` true
  (`NavOutputs.setEmergencyBatteryInUse`, which writes only a change). At 3.0 V or less it counts `promptSeconds` from 30 to 0, one a
  calculation, from the first page that can show it, and `takeShutdownRequest()` then hands the poll the shutdown (Core 1). `answer()` ends the
  count until the bus was back. A power-off forgets all of it (`onPowerOff` of the message). What starts the message and the prompt is
  inferred: the trainer's program has no caller for them.
- **The brightness** (`services/BrightnessManager.ts`; 3-9; design, section 8), the KLN 89's own class (the KLN 90B's
  has a knob and a CRT's warm-up), a display tickable of the `TickController` beside the page manager. Each display
  tick it reads `AMBIENT LIGHT SENSOR` (fictional: the photocell in the bezel, so no port), smooths its log10 with a
  time constant of 2 s, turns it into a fraction (`sensorFraction`: 0 at 1 or less, 1 at 2000 or more, linear in the
  log between) and sets the opacity `minimum * (1 / minimum) ^ fraction`, where the minimum of SET 11's step `n` is
  `stepMinimum(n) = 0.35 * (1 / 0.35) ^ ((n - 1) / 8)` (step 1 0.35, step 4 about 0.52, step 9 1, step 0 about 0.31).
  The values are the maintainer's tuning in the sim on 2026-12-09. The opacity is written on the lit layer `.glow`
  only (UI 0), never on the root `.kln89b`, which stays opaque black for the pop-out window, and only when its text of
  three decimals changed. A value that is no number counts as full brightness, and an aircraft of MSFS 2020 reads a
  large value. After a power-off the display eases from the smoothed value it had (a ruling of the build).
- **Tick cost:** a few SimVar reads per calculation tick (the bus voltage, the fuel computer's flows and fuel used)
  and one per display tick (the sensor); no benchmark (design, section 16).

## Core 19. The flight plan mirror and the EFB route

Session 21 (its design, `docs/superpowers/specs/2026-12-12-session-21-efb-mirror-design.md`) gave the KLN 89 the two
sim features of the KLN 90B beyond the guide, through the KLN 90B's classes, moved to the core in that session with
each unit's difference passed in (`klncore/CLAUDE.md` has the classes). The KLN 90B's id, layout and content are
unchanged; `kln90b/src/services/KLN90BPlannerContent.ts` is its content.

- **The mirror** (`klncore/src/services/WTFlightplanSync.ts`, built in step 9): the SDK planner `kln89`
  (`FlightPlanner.getPlanner` with a `FlightPathCalculator` under the same id, `initSyncRole: 'primary'`), the unit's
  own id from the start. The writer takes its gates and its content from the unit:
    - The gates: `writesGpsSimVars` is `interconnect.writesGpsSimVars`, read at each call (without it the planner is
      left alone entirely, the empty plans included); `isSending` is the power supply's `isPoweredOn()`, because the
      KLN 89's data output cannot fail (a unit that is off empties the planner); `isDisabled` is
      `Hardware.isDisabled` (a disabled unit writes nothing). `SimVarSync` calls `sync()` when the option comes on and
      when the unit is put back (Core 15).
    - The content is `kln89PlannerContent` (`data/PlannerContent.ts`, a pure function over FPL 0, the active waypoint
      and the mode): the flight plan of the general RS-232 output (P891-2; IM 2-4, A-11 to A-13). In Leg mode plan 0
      holds the window of FPL 0 (`legWindow`): from the end fix of the last DME arc behind the active leg, or the start,
      to the next arc entry, the MAP or the end, whichever comes first, and of that at most `MAX_SENT` (25) waypoints,
      the front left out but never the first waypoint of the active leg, so the end is cut then; its lateral leg is the
      active waypoint's index in the window, its Direct To data -1. During a Direct To (`isDctNavigation()`, the
      return from OBS to Leg among them) plan 0 keeps that window around the target's leg, with the target's index in
      it as its Direct To data, and is empty for a target off the plan; plan 1, the active plan, holds an IF at the
      from point without an ident, the target and, for a target of FPL 0, the legs after it up to and with the next MAP
      or arc entry, 24 at most after the from point. In OBS mode both plans are empty and plan 1 is deleted. Each
      waypoint is a DF leg with `fixIcaoStruct` only; the SDK derives the V1 `fixIcao` itself.
    - **When it is written:** at every `flightplanChanged` of FPL 0, every `activeWaypointChanged`, every power event,
      every `Update` of `KLNFacilityRepository` of a waypoint the planner holds, and every `sync()`. A change between
      Leg and OBS mode with an active waypoint needs no event of its own: the engine sets the mode first and then
      changes the active waypoint, whose event writes the planner (the as-built note of the design, section 5.2). The
      core's flag publishes that event only when something was active, so a calculation without an active waypoint
      writes nothing, and the hidden OBS mode (#537), entered and left without one, writes the planner on the mode
      controller's `obsModeChanged` (#593). A user waypoint moved on USR 1 or USR 2 changes the repository's facility in
      place, which FPL 0's leg holds, and fires no event of the plan; the repository's `Update` writes the planner's
      copy at the new position (#594).
- **The import** (`klncore/src/services/KlnEfbLoader.ts` over the core's `EfbRouteResolver` and `fitEfbRoute`), built
  by `buildEfbRoute` at the end of the boot. It subscribes to the route manager's `syncedAvionicsRoute` without an
  initial call, so a route synced before the boot was done is not loaded and the FPL 0 restored from storage is never
  overwritten by it. Its options: the KLN 89's sizes (`KLN89B_FLIGHTPLAN_SIZES`) and messages
  (`KLN89B_DELETED_MESSAGES`), the approach only on `Approval` `Approach` (APT 8's approval; a SID and a STAR on
  every approval), `accepts`, false only while the unit is disabled (the route is dropped, not loaded later; the KLN 89
  ignores `Output.WriteGPSSimVars` here, as the KLN 90B does), `onUserDatabaseFull`, the scratchpad's `USR DB` /
  `Full` (`USR_DB_FULL` of `data/UserWaypointCreation.ts`), and `showFpl0`, `MainPage.showFplAfterImport`: every
  pushed page closed and FPL 0 shown with the cursor off, beneath the message page when that shows, and nothing over
  the start-up pages or another full-screen page; while the unit is off there is no `MainPage`, and FPL 0 is loaded
  all the same. The load is `Flightplan.loadLegs` and `modeController.onFpl0Replaced()`; the newest route wins.
- **The answer** (`klncore/src/services/KlnEfbSaver.ts`) to the EFB's `avionicsRouteRequested`, from FPL 0, while
  `interconnect.writesGpsSimVars` holds and the unit is not disabled, also while the unit is off.
- **Temporary waypoints** (design, section 8): the resolver makes a lat/lon or point-bearing-distance leg a user
  facility of region `XY` in the repository, named by the core's `getUniqueIdent`
  (`klncore/src/data/navdata/UniqueIdentGenerator.ts`), or takes a held user or temporary waypoint the leg names (#187).
  The USR pages, the ACT pages, the Direct To page and the plan pages take it as a user waypoint, and a move on USR 1
  (and USR 2, the same function, untested) moves FPL 0's leg too, which holds the repository's own object; OTH 4 and the
  USR type's empty store leave it out (Core 11). The core's `TemporaryWaypointDeleter`, built right after the memory,
  deletes at every power event each one no flight plan uses and that is not the active waypoint, after the power-on's
  reset has dropped the procedures and, after more than 5 minutes off, the Direct To. Nothing stores them: FPL 0's slot
  names one by its ICAO, and the next boot reports it as `WPT xxxxx Deleted`.
- **Tick cost:** none. The import and the answer run on the route manager's events, the mirror on the plan's and the
  active waypoint's events, none in a tick (#593).

Tests: `test/unit/data/PlannerContent.test.ts` (the window at 25 and 26 waypoints, the active leg at its first row, the
MAP and the arcs on both sides, plan 1 of a Direct To on and off the plan, OBS mode),
`test/render/FlightplanMirror.test.ts` (the planner read through `FlightPlanner.getPlanner('kln89', bus)`: plan 0, the
window of 25 from an EFB route, a Direct To, OBS mode and the hidden OBS mode read right after each press, a power
cycle, the stored FPL 0 at a start before any calculation, the option off and switched on, hot swapping, no planner
`kln90b`, and a user waypoint moved on USR 1, #594), `test/render/EfbRoute.test.ts` (a route with its SID, STAR and approach, with the option
off, on an en route approval, of 22 en route waypoints, FPL 0 shown after it, under the message page, during the
start-up pages, while the unit is off with its procedures gone at the first power-on, and while it is disabled, a full
store, the answer and its two gates, and a route sent and read back), `test/render/TemporaryWaypoints.test.ts` (OTH 4,
the ident `0`, the USR pages, a move on USR 1, the deletion at a power-on with a waypoint of FPL 1 and the Direct To's
target kept, and the USR pages after a deletion) and a case of `Storage.test.ts` (no user waypoint slot for a temporary
waypoint). The core's classes are tested in `klncore`.

# Part 2: UI

## UI 0. Mount

`PageManager.Init` builds `controls/PageContainer.tsx` and renders it into `#InstrumentsContainer` of the template
(`resources/html_ui/…/KLN90B/KLN90B.html`, borrowed). `PageContainer` is permanent:

```
div.kln89b                   the panel
  div.glow                   the lit layer, of the panel's size: what is in it glows and casts the halo; its
                             opacity is the brightness (Core 18)
    div.screen               the display, everything the screen reader reads; holds the current full page:
                             NullPage, PowerOnPage or MainPage
  div.cells                  the unlit cells: a dark pattern over the dot matrix
  input.keyboard             the hidden input of keyboard mode, over the whole panel
  PanelXmlErrorPage          plain HTML beside the display
  ErrorPage
```

The order is the order they lie over each other: the cells darken the lit layer, the input takes the clicks over
both, and an error page covers everything. `test/render/Display.test.ts` holds the order of the elements, and
`test/unit/Screen.test.ts` that no layer of the display has a declaration that would lift it over another. Nothing
of it has a backdrop: the sim takes every pixel as emitted light, so the display draws only what is lit
([font.md](font.md), "The look").

`MainPage` renders the frame:

```
MainPage
  StatusColumn               6 cells by 4 rows, at column 0
  divider                    the glyph | in column 6 of every row
  page area                  16 cells by 4 rows from column 7: the top of the page stack
  map layer                  the page's renderMapLayer(), not placed itself: NAV 4's canvas and its text on the
                             shifted grid (UI 5), placed from the screen; rendered again with the page
  overlay                    23 cells by 4 rows: the top of the overlay stack
  page bar                   below the text rows, at the dot column of the page type
```

While the overlay shows, the status column, the divider, the page area, the map layer and the page bar are hidden; the
page bar stays while the overlay's `keepsPageBar()` says so (the message page while it lists messages).

## UI 1. Page model

- **`pages/Page.tsx`** has `UiElement` (`children`, `tick(blink)`, `render()`), `UIElementChildren` (named children,
  `walk`, `getallFlat`, `forList`), `NO_CHILDREN`, `Page` (a full screen: `NullPage`, `PowerOnPage` or `MainPage`)
  and `PageProps`, in
  the KLN 90B's shape without its left and right pairs: one cursor, one page area.
- **`pages/FourLinePage.tsx`:** a page of the page area, 16 cells by 4 rows, rendered from the top left cell of the
  page area (`SixLineHalfPage` on the KLN 90B). It names its `pageType` and `pageNumber` (null for a page outside the
  page types and for ACT with nothing active), its `children` and its `cursorController`, and has `numPages` and
  `currentPage` for a page
  of several screens. A page may change its `numPages` while it shows, in its display tick (OTH 2 does): the tree
  controller reads the count at every step, and the status column's page id reads it each tick. The base class passes CRSR, CLR and ENT to the cursor controller. A page overrides
  `innerLeft`/`innerRight` and `outerLeft`/`outerRight` (the knobs with the cursor off, on a pushed page),
  `scanLeft`/`scanRight` (the pulled knob, with the cursor off or on: with the cursor on, false lets the turn act as
  the pushed knob), `continuesEntry` (a page that continues an entry of the page beneath without a cursor of its own,
  the approval: keyboard mode stays on over it, UI 11), `hasPageBar` (docs/font.md lists the pages without a bar) and
  `statusRow` (UI 4). `shownWaypoint()` and `shownFplIdx()` give the Direct To page its default, the waypoint the page
  shows and the index of its copy in FPL 0 (UI 9); `hasMoreScreens()`, `numPages > 1` by default, decides the `+` of
  the page id (ACT asks the waypoint page it shows, UI 10). `redraw()` is where a page changes its DOM, in a tick.
  **A page is shown by `renderInto(container)`, never by `render()` alone** (#754; `FullScreenPage` has it too): a covered
  page is rendered anew when it shows again, as `render()` writes it and not as `redraw()` last left it, so
  `renderInto` requests a redraw. A page that draws an inner page (ACT, the approval, the creation) does it in its own
  `redraw()` with the inner page's `renderInto`. What a page hides belongs into its `redraw()`, not behind a flag of what
  it drew last (OTH 3 did that). `test/render/PagesShownAgain.test.ts` covers and uncovers every slot of the page tree,
  each in one state, and compares the text. Three
  hooks of session 6 serve the tree
  (UI 2): `slotClass()`, the slot the page stands in, its own class by default; `standIn()`, the page the tree shows
  when it selects this one, the page itself by default; and `innerKnobWalksPages()`, true by default, false on USR 0.
  The hooks of session 12, for NAV 4 (UI 9): `renderMapLayer()`, what the page draws beside the page area, null by
  default (MainPage renders it into the map layer, UI 0); `statusRowField()`, a field the page lends to row 3 of the
  status column (UI 4), null by default: the page lists it among its children, so that the cursor stops on it and the
  page ticks it, and the column renders it; `scanPulled()` and `scanPushed()`, told when the inner knob is pulled out or
  pushed in (`EVT_SCAN`, after the core has set `props.hardware.isScanPulled`), with the cursor off or on, only to the
  page on top and not under a full-screen page; and `shownAgain()`, told when a pop leaves the page on top again
  (below). `uncovered()` is told at the same moments and also when the message page over the page closes: with it a
  flight plan page whose cursor is off shows as newly opened (UI 9; #665), and an ACT page covered by NRST, D-> or ALT
  shows ACT 1 of the active waypoint (#719).
- **`pages/FullScreenPage.tsx`:** a page over the whole screen, 23 cells by 4 rows (`SixLinePage` on the KLN 90B).
  The start-up pages are the full-screen pages so far (UI 7), the Duplicate Waypoint page of the start-up (UI 10) and
  the message page (UI 13).
  `beforeControl()` is called by `MainPage` before it gives the page an event of one of the unit's own controls but
  the power knob (`CONTROL_EVENTS` of `MainPage.tsx`: the buttons, the knobs, CRSR, the pull of the inner knob and its
  turns while pulled; not the toggle and the keys of keyboard mode, not the GPS APR switch, and no event of another
  instrument or one the unit does not know): the Initialization page ends its `NoSuch Wpt` message there.
- **`pages/MainPage.tsx`:** the screen of the running unit. It keeps:
    - a **page stack** (`PageStack`) of `FourLinePage`s. Element 0 is the base page, the page of the page tree the
      knobs select. `pushPage` shows a page outside the tree over it until `popPage`. `popPage()` closes the page on
      top; `popPage(page)` closes the page named wherever it is in the stack, and the page beneath shows only when it
      was on top. A pushed page that closes itself names itself, so that a page pushed over it in the meantime stays. Popping the base page, or a page not in the stack, throws. A pop of the top page
      records the page it leaves on top, and that page's `shownAgain()` is called at the start of the next event or
      display tick, whichever comes first, if it is still on top and no full-screen page covers it
      (`tellUncoveredPage`): so a pulled knob that closes the Direct To page tells NAV 4 before the knob acts on it.
      The page is told `uncovered()` then too, and also when the last full-screen page over it closes, where
      `shownAgain()` is not called.
    - **the power-off prompt** (`PowerOffPromptPage`, #711) above everything, in a slot of its own and not on the overlay stack: it
      comes and goes by itself, and the pages beneath keep their stacks, their entries and their cursors and are not told that
      they were covered. The display tick builds and removes it by `emergencyBattery.promptSeconds` (`followPrompt`). While the
      unit prompts, every event of `CONTROL_EVENTS` is the answer and goes no further, but for OBS over the frame or the message
      page and the pull and push of the inner knob over the frame (`answerPrompt`); the GPS APR switch goes to the mode controller
      as ever. `isCovered()` is true under a full-screen page or the prompt: keyboard mode, the hidden OBS mode, `VnavAlert` and
      `Press ALT To Set Baro` ask it;
    - an **overlay stack** (`OverlayStack`) of `FullScreenPage`s, with `pushOverlayPage`, `popOverlayPage` and
      `getOverlayPage`. While a full-screen page shows, the status column, the divider, the page area and the page bar
      are hidden, not covered. A pushed or popped overlay shows from the next tick.
    - **the first overlay** (`MainPageProps.firstOverlay`): a full-screen page on the overlay stack from the
      construction, rendered with the first render and the frame hidden (Core 2, the third exception). The page
      manager passes the Self Test page at the end of the start-up.
    - **The pop rule.** A pushed page that does not handle a knob with the cursor off is popped, and the knob acts on
      the page beneath (the KLN 89 trainer, as the KLN 90B's MainPage notes). The pulled inner knob goes only to the
      page's scan handler and never pops a page (a working assumption). A knob never pops a full-screen page.
    - **`setPage(page)`** makes a page of the tree the base page from the next tick: the pages pushed over the old
      one are popped and destroyed, and the tree controller takes the new page, so that the knobs step the tree from
      it. A page outside the tree throws. **`showFirstPage(type, prepare?)`** does so with page 1 of a type, whatever
      page of the type was shown last, through `PageTreeController.showFirstPage` (UI 2); the NRST menu's ENT uses it.
    - **The pushed pages of an entry** (UI 10): `showWaypointConfirmation` pushes the approval of a waypoint and
      returns false, pushing nothing, for a facility the unit has no page for; `selectDuplicateWaypoint` pushes the
      Duplicate Waypoint page and returns the promise of the pilot's choice; `startUserWaypointCreation` pushes the
      creation of a user waypoint for an ident no waypoint has; `movePageTypeFrom(page, direction)` shows
      the page type next to the given page's type, for the approval's outer knob (`PageTreeController.movePageFrom`,
      which leaves that type's remembered page alone). A pop destroys only the top page, so the page beneath comes back
      as the same instance with its state (INT 2's entered `Ref`, the Initialization page's `WPT:` under its
      full-screen Duplicate page).
    - **Keyboard mode** (UI 11): `showsKeyboardMode()` (no overlay, and row 3 of the status column is not a
      field of the page, NAV 4), `canStartKeyboard()` (that, and the page's cursor on) and `isKeyboardAvailable()` (also
      a page that `continuesEntry`).
    - A popped page is destroyed, and so is every page of both stacks at a power-off.
- **`pages/NullPage.tsx`:** the dark screen of a unit that is off.

## UI 2. Page selection and input dispatch

`pages/PageTreeController.ts` is a copy of the KLN 90B's controller over `FourLinePage`. A `PageTree` is a list of
groups, the page types in the order of the bezel (`PAGE_TYPES` in `src/Screen.ts`), each a list of page classes.
`movePage` steps the outer knob through the groups and wraps between OTH and APT (3-12); `moveSubpage` steps the inner
knob through the pages of a group, and through the screens of a page of several screens, and wraps inside the group;
in a group of one slot (ACT) it wraps the screens of that page instead.
Each group remembers the page of it that was viewed last (3-12) until the power-off, when `MainPage` and its controller
go. A pushed page that shows a type's pages counts as a view of them, however it ends: `MainPage.pageViewed()` tells the
controller the shown page's `viewedPage()` when a page is pushed, when such a page turns to another one, and when a pop
leaves a page on top, also one that NRST covers again at once. A page beneath that a Direct To replaces does not count
(the trainer, 2026-12-29, #692; `test/render/pages/LastViewedPage.test.ts`). **The knobs
pass over no page,** also not over NAV 4 while its map is empty (UI 9, #626). A slot (`PageSlot`, a page class) is
found by the page's `slotClass()`, its own class unless it says otherwise: the slot that is that class or a class it
extends. So every slot is a class of its own, and a page outside the tree that stands in for a slot names the slot's
class (`Usr0Page` names the USR page it replaced, so the type keeps that page number). The tree shows a new page's
`standIn()`, the page itself unless its state asks for another one at once (USR 1 to USR 3 return USR 0 while the type's
ident has no match, the ident `0` of an empty store included), so that no tick shows the page first.
`showFirstPage(type, prepare)` builds page 1 of a type, calls `prepare` with it before its `standIn()` is chosen (the
NRST menu shows the nearest waypoint there, so that USR 1 stands in USR 0 only without one) and makes the page it
gives the base page; it throws when the type's first slot is not a page of the type.

`pages/PageTrees.ts` has the tree: `buildPageTree(props)` builds it for the running unit with the APT slots of its
approval (`aptSlots`, design of session 18, section 6.1: APT 8 only with `Approval` `Approach`, `Apt8Page.isBuilt`;
APT 7 on every unit) and the OTH slots of its configuration (`othSlots`, design of session 16, section 10: OTH 1 to 6,
then the fuel pages `FUEL_PAGES` with `Input.FuelComputer.IsInterfaced`, then `Airdata1Page` and `Airdata2Page` with
`Input.Airdata.IsInterfaced`), and `PAGE_TREE` is the tree of a unit approved for approaches without either
computer. Its table `SLOTS` has every page of every type, each the class of a built page (`PageSlot`): since session
20 every page is built. The pages are NAV 1
(`Nav1Page`), NAV 2 (`Nav2Page`), NAV 3 (`Nav3Page`), NAV 4 (`Nav4Page`), OTH 1 (`Oth1Page`), OTH 2 (`Oth2Page`), OTH 3
(`Oth3Page`), OTH 4 (`Oth4Page`), OTH 5 (`Oth5Page`), OTH 6 (`Oth6Page`), the fuel pages (`Oth7Page` to `Oth10Page`) and
the air data pages, SET 1 (`Set1Page`), SET 2 (`Set2Page`), SET 3 (`Set3Page`), SET 4 (`Set4Page`), SET 5 (`Set5Page`),
SET 6 (`Set6Page`),
SET 7 (`Set7Page`), SET 8 (`Set8Page`), SET 9 (`Set9Page`), SET 10 (`Set10Page`), SET 11 (`Set11Page`), SET 12
(`Set12Page`), FPL 0 (`Fpl0Page`) and FPL 1 to 25 (`NUMBERED_FPL_PAGES`), CAL 1 to 8 (`Cal1Page` to `Cal8Page`), UI 9,
and ACT (`ActPage`), APT 1 to 6 (`Apt1Page` to `Apt6Page`), APT 7 (`Apt7Page`) and APT 8 (`Apt8Page`), VOR 1 and 2
(`Vor1Page`, `Vor2Page`), NDB 1 and 2 (`Ndb1Page`, `Ndb2Page`), INT 1 and 2 (`Int1Page`, `Int2Page`) and USR 1 to 3
(`Usr1Page` to `Usr3Page`), UI 10. USR 0 (`Usr0Page`) has no slot: it stands in the slot of the USR page it replaced.
**The placeholder pages are gone:** APT 7 was the last slot that held one, and session 20 removed the factory
`placeholderPage`, `pages/PlaceholderPage.tsx`, the slot form of a page number with the session that builds it, and
`memory.placeholderChoice` with it. The generic tests of the cursor and the page stacks run on the harness's
`PlaceholderTestPage` (Part 3).

**`MainPage.onInteractionEvent`** while the frame shows:

| Event | Cursor off | Cursor on |
|---|---|---|
| CRSR | `page.cursorPressed()`: the cursor goes on, if the page has a field | the cursor goes off |
| Outer knob | Base page: the next or previous page type. Pushed page: its `outerLeft`/`outerRight`, or popped and dispatched again | The next or previous field |
| Inner knob | Base page: the next or previous page of the type, unless `innerKnobWalksPages()` says no (USR 0: nothing). Pushed page: its `innerLeft`/`innerRight`, or popped and dispatched again | To the field |
| Inner knob, pulled | The page's `scanLeft`/`scanRight`: the scan of a waypoint page, of FPL 0 on an ACT page and on NAV 4 | The page's `scanLeft`/`scanRight` (the scan within a prefix on a waypoint page's ident), else as the pushed knob |
| Pull and push of the inner knob (`EVT_SCAN`) | `page.scanPulled()` / `scanPushed()` (NAV 4's scan field) | The same |
| CLR | `page.clear()`: nothing handles it | To the field |
| ENT | `page.enter()`: the approval handles it | To the field |
| A key of keyboard mode (`EVT_KEY`) | The mode ends with the cursor; over the approval, which has no field, a key does nothing | To the field's `keyboard(key)`; a key nobody takes changes nothing and never pops a page |
| NRST | The NRST menu pushed over the page (UI 12) | The page's cursor kept on its field, an open entry closed (as MSG; #668), then the menu pushed; over the menu, whose cursor is always on, the menu popped; a page whose `closesForNearestMenu()` is true (the menu's pages, the Direct To page, the ALT pages, the Save page of NAV 2) dropped first, with every such page beneath the Direct To page |
| D-> (`EVT_DCT`) | The Direct To page pushed over the page (UI 9); on the Direct To page (its cursor off) `toggleActivate()`: `DIRECT TO:` and `ACTIVATE:` in OBS mode, nothing in Leg mode | An open entry of the field closed, the cursor kept (by the field's `closeEntry()` where it has one: the FPL list keeps the row, whose waypoint is the default), then the Direct To page pushed; on the Direct To page `toggleActivate()` |
| MSG | The message page pushed on the overlay stack (`messagePressed`); the Direct To page, whose `closesForMessagePage()` is true, is dropped first; the NRST menu, its pages, the Save page of NAV 2 and the ALT pages stay beneath it (#718) | The page's cursor kept on its field, an open entry or `Del XXXXX ?` closed, `Delete FPL?` dropped with the cursor off (`coverPage`; the trainer, 2026-12-28 and 2026-12-31, #665, #668), then the message page pushed |
| OBS | `obsPressed(page)`: Leg to OBS mode, and the cursor on the course where it is a stop (UI 4); back to Leg, `page.obsToLeg()`; where the cursor stays otherwise, `page.obsLeftCursor()` (#745) | The same, from a page field too; an open entry closed first where the cursor goes to the course |
| ALT | `altPressed(page)`: ALT 1, ALT 2, back (UI 14) | An open entry closed first, the cursor kept, then as with the cursor off |
| The GPS APR switch (`EVT_APPR_ARM`) | `approachArmPressed()`, before any page or overlay is asked: the mode controller's `armApproachPressed()` (Core 13), the page, its cursor and an open entry left as they are; over the message page the same, the message page staying open; over another full-screen page (the start-up pages) nothing (calls of the design of session 19a, section 5) | The same |

**A page under another one** (the KLN 89 trainer, 2026-12-31, [the report](../../docs/kln89-trainer-data/2026-12-31/report-overlay-pages.md);
[the design](../../docs/superpowers/specs/2026-12-31-covered-pages-design.md)). NRST, MSG, ALT and D-> first end an entry that waits
on a page of its own (`FourLinePage.endEntry()`, asked again of each page that then shows; UI 10). A page the key drops
is popped, and after MSG the page beneath it is covered in its place. Any other page is covered (`coverPage`): it is told by `covered(by)`, with `'message'` for MSG and `'page'` for NRST, D->
and ALT, and may give way to another page of the tree, and then an entry open in it is closed, its cursor staying on its field. This
happens at the key, not when the page shows again, because a key on the message page already acts on the page as it comes
back. The waypoint pages use it for an ident without a match (#715; UI 10). `ActPage` only remembers there a `'page'` cover
and acts in `uncovered()`, because until then D-> takes the waypoint it shows as its default (#719). A `'message'` cover
does a pending reset at once: it arrives with one pending only after D->, MSG.

ENT runs async: its promise goes to `reportErrors`, so that an error of it reaches the error page.

While a full-screen page shows, it takes every event: its `beforeControl()` hears first of every event of the unit's own
controls but the power knob (`CONTROL_EVENTS`), its cursor takes the knobs, with its cursor off the knobs do nothing but
the pulled knob's scan handler, and CRSR, CLR and ENT go to it. NRST, MSG, D->, OBS and ALT do nothing there, so they
do nothing during the start-up pages.

The message page (`pages/MessagePage.tsx`, design of session 8b, section 7.3) has rules of its own
(`MainPage.onMessagePageEvent`): MSG shows its next page and pops it after the last; the knobs, pushed or pulled, pop it
and go on to the page beneath, as do the pull and the push alone (#721), to a cursor kept there too (the trainer, 2026-12-28, over FPL 0); CRSR pops it and toggles
the cursor of the page beneath (#668), and the page is told
that it shows again after that, so that a flight plan page goes by the cursor's state after the key (the trainer; #665); D->, NRST, OBS and ALT pop it and act on the page beneath (OBS so puts the cursor on the course
there, the trainer; ALT, MSG, ALT gives ALT 2, the trainer); CLR and ENT do nothing. It lists the messages of
the moment it was pushed, newest first and whole, four rows a page (`packMessages`), and marks a page's messages read in
the display tick that first shows the page.

## UI 3. The cursor and the fields

- **`pages/CursorController.ts`** is a copy of the KLN 90B's; its rules were checked on the KLN 89 trainer and keep
  their comments: the cursor starts on the first field every time, the outer knob stops at the first and the last
  field, ENT moves on only when a field handled it, and a field that turns readonly under the cursor loses it. It finds
  the fields in the order the children are declared; `isField` is duck typing (`"isReadonly" in el`). A page without
  a field and without the mode stop has `NO_CURSOR_CONTROLLER`, and CRSR does nothing there. A page that appears with
  the cursor on calls
  `setCursorActive(true)`, and `focusIndex(index)` for another field than the first (the Initialization page). When
  the field under the cursor vanishes (it turns read-only or leaves the page), the cursor goes to the field at its
  position, or to the field a page names by `setVanishedFieldTarget(provider)`: the provider is told the field that
  went and returns the target, or null for the rule of the position. The waypoint pages with a nearest layout name
  their first ident cell (UI 12).
- **The leading field** (design of session 13, section 8.2): `setLeadingField(field, leadingIsStart, leadingIsStop)`
  puts the frame's mode field (UI 4) in front of the page's own fields, at the cursor index `LEADING` (-1), outside
  the list of own fields, so that `cursorField`, `setDefaultCursorField`, `focusIndex`, a start field provider and the
  subclasses (`ListCursorController`, `FplCursorController`) count the page's own fields unchanged. It is a stop while
  it is not read-only and `leadingIsStop()` holds: the outer knob counter-clockwise from own field 0 goes to it and
  stops there, clockwise from it goes to own field 0; CRSR starts on it when `leadingIsStart()` holds (OBS mode with
  the course a stop) or when the page has no own field, which makes it that page's one stop. A leading field that
  turns read-only under the cursor keeps it, on every page, until the outer knob or CRSR takes it away, and is no stop to
  come back to (the trainer, 2026-12-28; #661). A page that no longer lets it be a stop (`leadingIsStop()`), or a field
  taken from the page, moves the cursor by the vanished-field rule (the page's target, else own field 0, else off). `hasCursorOnLeadingField()` tells the status column to draw the field's look. `NO_CURSOR_CONTROLLER`, a
  shared instance, throws on `setLeadingField`, so a page that takes the stop has a controller of its own.
  `FourLinePage.setModeField(field)` calls it when the page takes the stop (`hasModeStop()`, true by default; false on
  the Direct To page, the Duplicate Waypoint page, the approval, the make-room question and the waypoint type
  question), with `modeStopNow()` as `leadingIsStop` (false on NAV 4 while its menu is open). `ActPage` and
  `UserWaypointCreationPage` pass the field on to the pages they build inside.
- **`Field`** (in `CursorController.ts`) is a `UiElement` with the knob, ENT, CLR and `keyboard(key)` handlers, the
  states `isFocused`, `isEntered` and `isReadonly`, and `isEnterAccepted`/`isClearAccepted`. Knob and CLR handlers
  return whether they handled the event; ENT returns an `EnterResult`. `keyboard(key)` takes a key of keyboard mode
  (UI 11) and returns whether the field took it; a field that takes none returns false, and every field of a later
  session implements it.
- **The controls so far:** the fields are the frame's `ModeField` (UI 4), `CyclicField`, `Button`, the editors and
  the selects, the ident controls
  and `BearingField` of the waypoint pages, `DuplicateList` (UI 10), the rows of OTH 4 and OTH 5 (UI 9), the rank
  `RankField` and the length `LengthSelect` of SET 6 (UI 12), the `StepField`s of the ALT pages, SET 9, SET 11, the
  fuel pages, the Self Test page, the Fuel on Board page and the CAL pages, and the `ClrField` and `ClrToggleField` of
  the CAL pages (UI 8), the multi-stop fields of the FPL pages, the header
  and the list (UI 9), and NAV 4's range field, its status row 3 field and the items of its menu (UI 9);
  `TextDisplay` is readonly text, not a field.
  `CyclicField`, `Button`, `BearingField`, `DuplicateList`, the list rows, `RankField` and `LengthSelect` take no key.
    - `controls/displays/TextDisplay.tsx`: readonly text. A change of `text` shows in the next tick.
    - `controls/displays/DeviationIndicator.tsx`: the course deviation indicator, eleven cells; `deviation`,
      `toFrom` and `fullScale` are public, and a change shows in the next tick. `deviationText` maps them to the
      characters of the glyphs composed by `tools/font/deviation.mts`; a null deviation shows `FLAG`.
    - `controls/selects/CyclicField.tsx`: texts of one width with the marker `>` in the cell before them (3-17). With
      the cursor on it, CLR steps to the next text and wraps. The marker is outside the underlined element (the
      trainer, NAV 1). The page passes the index and a callback, so the choice lives where the page keeps it, and may
      pass a handler of the inner knob (NAV 1's CDI scale); `index`, `shown()` and `select()` are protected for a
      subclass that skips a choice (NAV 4's row 3).
    - `controls/Button.tsx`: a prompt that accepts ENT, so that the ENT prompt flashes while the cursor is on it: the
      `Ok?` and `Acknowledge?` of the start-up pages, `Ok?` of SET 1, the three prompts of USR 0, `Continue?` of the
      make-room question and the two choices of the waypoint type page (UI 9). The FPL header and the delete question
      of an FPL row draw the prompt's look themselves (`CursorLook.AllDark`).
    - The editors and the selects of UI 8.
- **The cursor's look** (`controls/FieldLook.ts`) depends on the kind of field, not on the page (spec of session 2,
  section 5; the trainer). A field draws the cursor on the element that holds its text, by classes only, so that its
  text never changes (`showFieldLook`). With the cursor the field is `underlined`. On the dark tick the field's
  `CursorLook` decides: `AllDark` for a prompt (`Button`), where the underline goes dark too (`underlined` with
  `blink`), and `UnderlineStaysLit` for every data field (the editors, the selects, the cyclic field), where the
  characters go dark and the underline stays (the class `underline-only`), on a page of the page area as on a
  full-screen page. A field that is focused before its first render renders `underlined` at once. A prompt in the
  page area goes dark as a whole too (the trainer, 2026-12-07: `Use?`, `Use? Inverted?`, `Copy FPL 0?`,
  `Delete FPL?`, `Del XXXXX ?`, `Continue?`).

## UI 4. The status column (`controls/StatusColumn.tsx`)

Six cells by four rows left of the divider (3-8). `MainPage` builds it with the page shown in the page area and the
unit format; it ticks under a full-screen page too, hidden, so that a scratchpad message runs out. Under a first
overlay it is hidden from the first render.

The column reads the engine's state (`memory.nav`, Core 13), the receiver and the units of SET 8 from `PageProps`
(design of session 8a, section 7.3; the trainer, 2026-12-06).

- **Row 0:** the distance to the active waypoint (`distToActive`) in the large digits, with the distance unit of SET 8
  (Core 10) in cells 4 and 5: tenths below 100 (` 9.9`, `14.7`), whole numbers from a value that rounds to 100.0
  (` 118`), the threshold of 100 in the unit shown, the value rounded, not truncated, and clamped at 9999; `--.-` with
  nothing active or without a fix, where the engine clears the distance.
- **Row 1:** the active ident from cell 0, an approach waypoint's with its suffix right after it in the six cells
  (`UGf`, `RW23m`; `approachSuffix`, Core 11; the trainer, 2026-12-10) while the active leg is in FPL 0 (a Direct To
  kept off the plan after its approach was deleted or replaced, core #67, shows the bare ident, as ACT row 0 does),
  `------` with none; or, while the page in the
  page area shows the active waypoint's ident (`FourLinePage.showsActiveWaypoint()`: NAV 1 always, a waypoint page whose
  shown waypoint is the active one), the groundspeed right-aligned in four cells with its unit of SET 8 (`kt` or `k/h`),
  `  --` without a fix. **The waypoint alert:** while `waypointAlert` is on and a waypoint is active, the ident gets the
  class `blink` on the dark tick, its text unchanged; the groundspeed does not flash, because the page area shows the
  alert then (the arrow of NAV 1 or of the waypoint page).
- **Row 2:** two cells for a prompt, a blank, then the **mode field** (`controls/ModeField.tsx`, cells 3 to 5; design
  of session 13, sections 8.1 and 8.2): `Leg` in Leg mode and in the hidden OBS mode, else the OBS course,
  `getObsMag()` rounded by `roundBearing`, three zero-padded digits without a degree sign (`009`, `000` for north).
  The column owns the one field, renders it inside its row and ticks it in every display tick, so that its text
  follows the mode under every page; its look comes from the shown page's cursor
  (`cursorController.hasCursorOnLeadingField()`), the data field's (UI 3). On `Leg` the knobs, CLR, ENT and the keys
  do nothing, and `Leg` is read-only and no stop while the course is read from the indicator (the maintainer,
  2026-12-13); on a course set on the unit the inner knob, pushed or pulled, steps it one whole magnetic degree a click
  (`modeController.stepObs`), and CLR, ENT and the keys do nothing; a course read from the indicator
  (`isObsReadFromIndicator()`) is read-only and no stop (4-37). A cursor already on the field when the course becomes
  readable stays there and does nothing (UI 3; #661). `MainPage` hands the field to every page that enters
  the page area (UI 3). **The OBS button** (`MainPage.obsPressed`, 4-35 to 4-37): into OBS mode
  `modeController.setExternalObsMode(true)`, then `cursorToCourse`: when the course shows, is a stop and the page lets
  it (`obsMovesCursor()`, false on the NRST menu and on the pages without the stop; `modeStopNow()`), an open entry is
  closed with its old value (`closeOpenEntry`, D->'s rule), the cursor turned on and put on the course. Back to Leg
  `setExternalObsMode(false)`, and, when the field showed the course, `page.obsToLeg()`: a cursor on the course goes
  off, one on a page field stays, except on the FPL pages, where it goes off while the course is set on the unit (#669).
  Where the key leaves the cursor in place, `MainPage` tells the page with `obsLeftCursor()` (#745).
  Without an active waypoint the hidden OBS
  mode keeps `Leg` and the scratchpad shows `No Act` / `Wpt` (Core 13); `followHiddenObsMode`, at the start of
  `MainPage`'s display tick, moves the cursor to the course once that mode gets an active waypoint, whatever made it
  active. The prompt is chosen in this order:
    1. the **message prompt**, in reverse video, while `messagePrompt(props.messageHandler)` is `flashing` (an
       unread message) or `steady` (only read ones); a message whose condition no longer holds counts as gone before
       the handler's next tick drops it. The column asks in each display tick. It wins over the ENT prompt (the KLN 89
       trainer, 2026-12-06).
    2. the **ENT prompt**, flashing, while the field under the cursor accepts ENT.
    3. two blanks.
- **The lamps** (spec of session 9, section 4.2): `tickLamps` writes both through `props.outputs` in every display
  tick, because the flashing is the display tick's. MSG is lit while `memory.nav.isSelfTestActive`, else in the phases
  the message prompt is lit (steady with only read messages, on the light tick with an unread one; 3-66); WPT is the
  core's `isWptLightOn(nav, blink)`: flashing before the waypoint, steady in the turn and during the self test (the
  sample flight manual supplement of IM appendix B). It also tells the outputs the self-test part of the altitude
  alert lamp, `isSelfTestActive` with `Output.AltitudeAlertEnabled` (Core 14). `MainPage` ticks the column under every
  full-screen page, where it is only hidden, so the lamps keep their rules on the start-up pages and under the message
  page too.
- **Row 3:** a page's field (`FourLinePage.statusRowField()`, NAV 4's choice of groundspeed, ETE, cross-track or DTK)
  when it lends one: row 3 is two spans of the column's one `<pre>`, the column's own row and a slot for the field;
  the tick renders the field into the slot when another field comes, shows the slot and hides the own row (`d-none`),
  and the reverse without a field. The field keeps its own look (UI 3) and its tick from the page; the scratchpad
  covers it as it covers rows 2 and 3. Otherwise the page's own row (`FourLinePage.statusRow`) when it gives one;
  otherwise
  `*KYBD*`, flashing dark on the dark tick as the KLN 90B's `KYBD`, while keyboard mode is on (UI 11), also over the approval; otherwise `*CRSR*` while the cursor is
  on; otherwise the page id, `pageId(type, number, numPages > 1)` of `src/Screen.ts`:
  the type, a blank or `+`, the number, left aligned in six cells (3-11). A page without a type shows a blank row.
- **The scratchpad.** `showScratchpad(bus, message)` publishes a message of one or two lines of at most six cells;
  it throws on a longer line or on a character the font lacks as text. The column shows it from the next tick for
  `SCRATCHPAD_TICKS` display ticks (5 s, 3-11) in reverse video over rows 2 and 3, each line centered with the odd
  blank on the right. A message of one line stands on row 3 with row 2 blank (a working assumption). The event is not
  cached, so a column built after a power cycle never shows an old message. Besides text it takes the glyphs of
  `SCRATCHPAD_GLYPHS`: the degree sign, the Direct To symbol and the arrow. The page ident publishes `Dup` / `Ident`
  (UI 10), SET 2 `Invald` / ` Ent  `, the OBS button `No Act` / `Wpt`, the GPS APR switch without an approach in FPL 0
  `No Apr` / `In Fpl` (Core 13), and the Direct To page `D>CRS` / `XXX°` (UI 9).

## UI 5. The screen

Read [docs/font.md](font.md) for the dot grid, the glyphs and the font files. `src/Screen.ts` holds the grid
constants (`COLUMNS`, `ROWS`, `STATUS_COLUMNS`, `PAGE_COLUMNS`, `PAGE_AREA_COLUMN`, the dot size), `PAGE_TYPES`,
`pageBarColumn`, `pageId` and `isTextCharacter`; the components build the elements.

- **The DOM contract.** Every piece of text stands in an element with `data-row` and `data-column` of its first cell;
  `KLN89B.scss` places the element from the same two attributes, and the screen reader of the tests reads them. A
  newline or a `<br>` starts the next row at the element's column. A positioned element is never inside another one.
- **Nothing covers.** Two visible elements never share a cell: text has no background, so both glyphs would light
  up. Whoever shows something else in a cell hides what is there.
- **Hiding is by the class `d-none` only,** never by an inline style or the `hidden` attribute.
- **One font class per element.** The four fonts of the cells have the same characters, and a class picks one:
  none for the glyphs, `inverted` for reverse video, `underlined` for the cursor, `underline-only` for the dark phase
  of a data field's cursor. The NAV 4 map has no font: it is drawn on a canvas from a grid of lit pixels, with the
  pictures of `font/map.glyphs` (UI 9). An element carries at most one of these classes.
- **The shifted grid of the map.** NAV 4's text stands on four text rows shifted 4 dot rows down (dot rows 4 to 12,
  13 to 21, 22 to 30 and 31 to 39; the trainer, 2026-12-08), in the cells of the page area, 7 to 22: an element with
  `data-grid="map"`, `data-row` 0 to 3 and `data-column`, which `KLN89B.scss` places 4 dot rows lower than a text
  row (`$map-grid-dot-row`). The rules of the screen hold within it, and a drawn shifted cell may not lie over a drawn
  cell of either text row it covers, so the page area of NAV 4 draws nothing. The screen reader reads it apart
  (`mapText()`, `mapMask()`; Part 3).
- **Flashing** is by class on the dark tick (`blink` is true): the class `blink` makes an element's text dark, and a
  field changes its font class (UI 3). The cursor, the ENT prompt and the message prompt flash on this one clock. The
  text of a flashing element never changes.
- **The page bar** is a glyph (`PAGE_BAR`) in an element of the class `page-bar` below the text rows; `MainPage` sets
  its left edge to the dot column of the page type and hides it for a page without a bar.
- **Characters.** One character is one cell. Special glyphs are written as `\u` escapes in source and tests
  (docs/font.md lists them). `src/Screen.ts` names the special glyphs of this session: `LOGO_AIRPLANE_TOP` and
  `LOGO_AIRPLANE` (the logo's airplane) and `UNIT_KPH` (`k/h`, two cells). The deviation indicator's characters are
  chosen by `deviationText` (`controls/displays/DeviationIndicator.tsx`) from glyphs the font tool composes
  (docs/font.md).

## UI 6. The error pages

`controls/ErrorPage.tsx` and `controls/PanelXmlErrorPage.tsx` are copies of the KLN 90B's with the KLN 89B's name,
version and report address. They are plain HTML beside the display, not the dot matrix, because they speak to the
aircraft developer, and the screen reader never reads them. They show at once when their event comes:

- `ErrorPage` shows an `error` published on the bus: by `KLN89BCore.init` (shown only if it comes after
  `pageManager.Init` built the container, Core 1), by `KLN89BCore.onInteractionEvent`, by the power callbacks
  `onPowerOn` and `onPowerOff` of `KLN89BCore`, by a tick of the `TickController` and by `reportErrors` for ENT. The
  power callbacks catch and publish their errors themselves, because the power supply calls them from its handler of
  the bus, and the SDK's `EventBus` only logs what a handler throws. OK closes it; "OK and suppress" keeps later
  errors hidden.
- `PanelXmlErrorPage` shows the problem lines of the aircraft configuration (Core 5). The unit runs on with the
  defaults, so OK only closes it.

## UI 7. The start-up

The spec of session 2 (`docs/superpowers/specs/2026-12-05-session-2-turn-on-design.md`, sections 3 to 7 and 12) has
every layout with its cells and the sources; the trainer's readings are in
[the trainer record](../../docs/kln89-trainer-record.md) and in `docs/kln89-trainer-data/2026-12-05/` of the
repository root.

```
power-on  -->  PowerOnPage: dark, animation, logo, Power-On page  -->  MainPage with the Self Test page
Self Test  --ENT-->  Initialization  --ENT-->  VFR page (Approval VFR only)  --ENT-->  Data Base  --ENT-->  frame
Data Base  --ENT-->  Fuel on Board (a fuel computer without FOBTransmitted only)  --ENT on Ok?-->  frame
```

**The `PowerOnPage`** (`pages/PowerOnPage.tsx`) is a `Page` of the page container, like the KLN 90B's `WelcomePage`,
for the whole stretch from the power-on to the Self Test page. It has no field and handles no event. Its times and
contents are in `pages/StartupTiming.ts`:

- The constants, in ms, from the KLN 89B videos (the maintainer's decision of 2026-12-05: fixed, no randomization):
  `DARK_TIME = 2600` (the dark screen), `STEP_TIME = 410` (one step of the animation), `LOGO_TIME = 12100` (the logo
  alone) and `POWER_ON_PAGE_TIME = 3900` (the Power-On page). The steps with bars are `BAR_STEPS`; the step after
  them is the logo alone, from 8340 ms. The Power-On page shows from 20440 ms, the Self Test page from 24340 ms.
- `startupState(elapsedMs)` is the state at a time (`dark`, `animation` with its step, `logo`, `powerOn`, `done`),
  and `nextStartupChange(elapsedMs)` the time of the next change.
- `animationRows(step)` gives, per text row, the runs of cells of one look. Two bars of three cells start in the
  middle cell 11 and move outward one cell per step; cell *c* is covered at step *s* when
  `s - 3 <= |c - 11| <= s - 1`. A bar is a blank in reverse video in each of the four rows, so it lights dot rows 0 to
  35 and nothing below. The cells the bars have passed show the logo page, the cells they have not reached are dark.
- `LOGO_ROWS` is the logo page with the airplane glyphs, `POWER_ON_ROWS` the text of the Power-On page (`KLN 89B`,
  `ORS 02`, the year 1998).

The page notes the time of its construction and sets a timer to the next change; each callback draws the state that
belongs to the time elapsed, so a late timer skips a step instead of running behind, and a state already shown is not
drawn again. The callback publishes its own errors. Row 1 of the Power-On page flashes on the display tick, the unit's
flash clock. When the state is `done`, the page calls its `onDone`, and the page manager starts `MainPage` with the
Self Test page as its first overlay (UI 1), once the boot is done: until then the page keeps the Power-On page's text
(Core 1, `continueStartup`). **Forced** (the power-on of a start with the engine running before the boot is done,
spec of session 8b, section 7.6) the page shows the Power-On page at once, without the dark screen, the animation
and the logo, with its row 1 flashing on the display tick, schedules no timer and never calls `onDone`: the boot's
end replaces it. A power-off destroys the page, which clears the timer, so a later power-on
starts from the dark screen again.

**The start-up pages** (`pages/startup/`) are `FullScreenPage`s on the overlay stack of `MainPage`. Common to them:
no page bar, no status column; the cursor is on the prompt when the page appears; ENT approves only with the cursor
on the prompt; MSG and the other buttons do nothing. **A page hands over to the next** in its prompt's ENT callback:
`main.popOverlayPage(); main.pushOverlayPage(new Next(props))`, both taking effect at the next display tick. The Data
Base page pops itself, and the frame shows, or, with a fuel computer that does not send the fuel on board, replaces
itself with the Fuel on Board page (`MainPage.replaceOverlayPage`, the same pop and push as one call).

- **`SelfTestPage`** (3-2, 3-3, figure 3-4): the distance `34.5 nm` in the unit of SET 8, the deviation indicator
  (`DeviationIndicator`) with the fixed values FROM and half the scale left of course, the barometer and the indicated
  altitude in the units of SET 8 (or `No Altitude Input` without an altitude input, `hasAltitudeInput`; the altitude is
  to the nearest 100 ft, or the unrounded feet converted to the nearest 10 m, the KLN 89 trainer, 2026-12-29;
  dashes while it is missing or does not fit its seven cells), `RMI 130` with the degree sign, the selected course as three
  digits or `---`, `ANNUN ON`, `Pass` (`Fail` while `memory.selfTestFailed`, the power-on a hung boot held up, Core 1)
  and `Ok?`. With an altitude input the barometer is a `StepField` before `Ok?` (design of session 14, section 12.3;
  3-3 step 4), stepped by `stepBaro` as ALT 1's and read-only while an air data computer sends it
  (`Input.Airdata.IsInterfaced` with a `BaroSource` other than 0, so that `Ok?` is its one stop); the cursor starts
  on `Ok?` (`setDefaultCursorFieldToLast`), so the outer knob counter-clockwise reaches the barometer. Without one `Ok?`
  is its one field. The approval of `Ok?` plays five short tones (`props.audio.shortBeeps(5)`, IM 2-68), which the
  generator plays only with alerting installed, whatever SET 9's `Alert` says. The inputs are drawn each display tick.
  CRSR turns the
  cursor off and on; it comes back on `Ok?`. **The page runs the self test** (3-3; spec of session 9, section 6): its
  constructor sets `memory.nav.isSelfTestActive`, by the knob and after a hung boot with the engine running alike, and
  the approval of `Ok?` clears it; a power-on's `NavState` reset clears it too. While it is set the engine puts its
  fixed values on the outputs (Core 13) and the status column lights the lamps (UI 4), on `Fail` as on `Pass`.
- **`InitializationPage`** (3-3 to 3-6): the date, the time and the zone (UI 8) in the selected zone, running, and
  locked while the receiver has a fix (Core 9); `WPT:`, an untyped ident field without approval in cells 6 to 10 (UI 10:
  the waypoint's position becomes the page's as an entered coordinate does, the reference is searched again, the field
  keeps the ident and the cursor goes to `Ok?`; several waypoints open the full-screen `StartupDuplicateWaypointPage`
  over the page; an ident without a waypoint shows `NoSuch` / ` Wpt  ` in reverse video in cells 0 to 5 of rows 2 and 3,
  the coordinates hidden, until the next input of any of the unit's controls but the power knob ends it through
  `beforeControl` (an event of another instrument does not), closes the entry and then acts as usual); the latitude and
  the longitude of a position of the page's own (#639; the trainer, 2026-12-30): a copy of `gps.coords` from the moment
  the page appears, which only the pilot's entries change, so that a fix that comes while the page shows moves neither
  the coordinates nor the reference; `Ok?`, which gives the pair to `GPS.initializePosition` when the pilot entered one; and the reference airport (Core 11) as its ident, the radial with `Fr` and
  the distance in the unit of SET 8. The search runs when the page appears and after each accepted waypoint, latitude
  or longitude; the reference is blank while it runs and without an airport in reach. A counter drops the result of an
  older search and of a search that ends after the page was left. The cursor starts on `Ok?`; turned off and on again it
  is on the date. `Ok?` goes on to the VFR page with `Approval` `VFR`, else to the Data Base page, and takes the side
  of the data base's effective date of the date it approves (`memory.dbEffectiveAtPowerOn`, UI 13; B-5).
- **`VfrPage`** (3-6; the Self Test video): `GPS For VFR Use Only`, `GPS Approaches Disabled` and `Acknowledge?` on
  rows 1 to 3. CRSR does nothing.
- **`DataBasePage`** (3-6, 3-7): `INTERNATIONAL Data Base`, the one place where the unit leaves the real one on
  purpose (CLAUDE.md, "The target"); `Expires`, or `Expired` while `database.isAiracCurrent()` is false, with the last
  valid day of the navdata cycle, the day before `database.expiration`, and a year of four digits;
  `GPS Approaches Disabled` only with `Approval` `EnRoute`; `Acknowledge?`. CRSR does nothing.
- **`FuelOnBoardPage`** (`pages/startup/FuelOnBoardPage.tsx`; 3-7, figure 3-21; the trainer, 2026-12-05 and
  2026-12-09; design of session 16, section 12), only with a fuel computer that does not send the fuel on board
  (`FOBTransmitted` false): `Enter Total FOB`, the fuel on board in four digits with leading zeros and the fuel unit,
  `Full?` and `Ok?`. It first shows the kept fuel on board. The cursor starts on `Ok?`; the outer knob
  counter-clockwise goes to `Full?` and to the value and stops there. The inner knob steps the value by one from the
  value shown, wrapping 0000 and 9999, into the fuel computer at once (`enterFob`); ENT on the value moves the cursor to
  `Ok?`, ENT on `Full?` loads the full fuel quantity (Core 18) and moves it there, and ENT on `Ok?` pops the page.
  CRSR turns the cursor off, and a second CRSR puts it on the value (the trainer, 2026-12-05). A start with the engine
  running never shows it (Core 18).

## UI 8. The editors and the selects

**The editors** (`controls/editors/`) are the KLN 89's own, on the base class `Editor<T>` (`Editor.tsx`), which
started as a copy of the KLN 90B's and was changed to the KLN 89's rules. The rules are the trainer's of 2026-12-05
(the report `docs/kln89-trainer-data/2026-12-05/report-startup-pages.md` of the repository root) and of earlier
dated checks in the trainer record; the class comment names them.

- **The model.** An editor is one `Field`. Its constructor takes a layout and an enter callback. The layout is a list
  of parts (`EditorPart`: the texts of its values, all of one width, in the knob's order, and an optional
  `openingValue` for the hemisphere and the sign) and fixed texts between them. A subclass gives `closedText()`, the
  text of the closed field, read each display tick, so a date or a time from the clock runs; and `partsToValue()`,
  the value of a complete entry, or null when it is none. `onInvalid` is called for an entry that is none. The
  KLN 90B's editors hold child fields with elements of their own; here the parts are values of the base class, and an
  entry shows as at most three elements: the cells before the active part, the active part, the cells after it.
- **The rules.** Closed with the cursor: the whole field underlined. The first inner click opens the entry on the
  first part with its lowest value clockwise or its highest counter-clockwise (or its opening value), never from the
  old value; the other parts show underscores. Open, the active part is in reverse video and the rest underlined; on
  the dark tick the reverse cells go dark and the others keep their underline. The outer knob moves between the parts
  and stops at both ends. Every part wraps. ENT accepts, an untouched part taking its lowest value, and the cursor
  moves on; an entry that is no value closes with the old value and keeps the cursor. CLR closes with the old value.
  CRSR during an entry turns the cursor off with the old value. On a page of the page area the ENT prompt flashes
  while an entry is open, because the editor accepts ENT only then.
- **The keyboard** (`Editor.keyboard`, the KLN 90B's rule on the parts; UI 11). A closed editor opens on part 0 only
  when part 0 takes the key. The active part keeps the keys typed into it: a key that continues them to the start of
  a value takes that value (the value shown while it still matches); a letter that does not gives the next value after
  the one shown that starts with it (`M`, `M`: MAR, MAY); a digit that does not is refused, and a first digit gives
  the first value that starts with it (`1` on the hours: 10). A part whose cells are all typed passes the cursor to
  the next part; the last part keeps it, and a further key types it again from its first cell. The typed keys are
  forgotten at a turn of the knob, a change of part and the end of the entry. Matching ignores case. The sign of
  `OffsetEditor` is typed with the plus and the minus key.
- **The editors:** `DateEditor` (`04 DEC 26`: the day 01 to 31 as one value, the month, the two year digits; checked
  only at ENT, where a date that does not exist shows `INVALID_ENTRY_MESSAGE`, `Invald` / `Ent`, on SET 2 and CAL 8,
  which OTH 3 also shows for an ident nothing has (UI 9); a two-digit year is 1988 to 2087), `TimeEditor` (`2252`: the
  hours as one value, the tens of the minutes, the minutes; with the option `colon`, OTH 3's ETA, five cells with the
  hours blank-padded, ` 0:19`, opening as `00:__`, and `--:--` for no value), `LatitudeEditor` and `LongitudeEditor`
  (the hemisphere, which opens on `N` or `W`, the
  degrees, then the minutes digit by digit; `DegreesMinutes.ts` has what both share), and `OffsetEditor` (LCL's offset
  on SET 2: the sign, which opens on `+`, the hours 00 to 12, the minutes 00 or 30), `RemarkEditor`, a line of an
  airport remark on APT 6 (below), and the radial and the distance of USR 2 (session 6): `RadialEditor` (`313.3°`,
  the hundreds 0 to 3, an entry of 360.0 or more invalid) and `DistanceEditor` (`  3.7nm`, 0.0 to 999.9 of the unit of
  SET 8, handed on in NM). Without a value both show underscores, or dashes when their owner says so. `MagvarEditor`
  (SET 2's `Mag Var`, 4-47 ORS 02; the trainer, 2026-12-08): the tens 0 to 9, the ones 0 to 9, the degree sign and
  `E`/`W`; closed it shows `Auto`, or the manual value right-aligned in two cells, blank-padded, with the degree sign
  and `E` or `W`, read from `KLN89BMagvar` in every display tick. CLR on the closed field toggles Auto and manual at
  once (`setManual`), and during an entry drops it; ENT takes the value (`setManualMagvar`, west negative, `00°W` as
  0) and switches to manual, nothing applying before ENT.
- **Two additions for the remark line** (session 5). A part may have a `restValue`: the value of a part the entry has
  not reached, shown in place of the underscores, stepped from by the first click and taken by ENT. And the enter
  callback may refuse the value by returning false: the field then shows its old value and keeps the cursor.
- **`RemarkEditor`** (3-51; the trainer 2026-10-08 T12 and 2026-12-05): one field of `REMARK_LINE_LENGTH` cells, one
  part per cell over `A` to `Z`, `0` to `9`, `-` and the blank, wrapping. Every part rests on the blank, so the first
  click clears the whole line, also one with text: `A` and blanks clockwise, `-` and blanks counter-clockwise. In
  keyboard mode a letter, a digit, the minus key and the space bar type into the cell and move to the next. Its
  callback refuses a line when the store is full.

**The selects** (`controls/selects/`) change their value with the inner knob at once, without ENT, and wrap in both
directions; ENT and CLR do nothing on them, and their look is the data field's:

- `ZoneSelect`: a zone of three cells over a `ZoneSetting` (`current()`, `index()`, `setIndex(i)`): `Timezones`, the
  system zone (Core 9), on SET 2, NAV 3, CAL 3 and the Initialization page, or CAL 8's own zone (`Cal8Zone` over
  `memory.cal.cal8Zone`, resolved by `Timezones.zoneAt`), which leaves SET 2's alone.
- `KnobSelect(texts, index, setIndex)`: a choice of texts of one width, in the knob's order: one unit of SET 8 (`"` and `m`
  are padded to two cells and the underline covers both), the acquisition of SET 12 or the character of SET 5.

Both take a key that is the first character of one of their texts, case ignored, and choose the next such text after
the one shown, wrapping; the cursor stays.

- `StepField(width, text, step, readonly?)` (design of session 14): a whole value the inner knob steps at once; the
  page owns the value and its rule (the step, the range, the wrap, the unit of SET 8) and the field shows the page's
  text and tells it the direction of each click. ENT and CLR do nothing and the cursor stays. Its look is the data
  field's over `width` cells, a number or a function read in each display tick (ALT 1's barometer is five cells in
  inHg, four in mB and hP), and `readonly` is read each time the cursor looks for a stop, so that a page calls
  `cursorController.refreshChildren` when it changes. It takes no key. ALT 1, ALT 2 (UI 14), SET 9, SET 11, the fuel
  pages (UI 9), the Self Test page, the Fuel on Board page (UI 7, a subclass that takes ENT) and the CAL pages (UI 9)
  use it. **A metric value never stalls:** a click steps the value
  shown and stores the stored unit's value of it, which shows as that value again (`stepBaro` of `data/UnitFormat.ts`
  for the barometer: 0.01" or one whole mB or hP, stored in inHg to 0.01, wrapping between 22.00" and 32.99", 745 and
  1117; `stepSpeedField` for a speed, Core 10).
- `ClrField(text, onClear)` (`controls/selects/ClrField.tsx`, session 15): a field on which only CLR acts; the knobs,
  ENT and the keys do nothing, and its look is the data field's over the width of the text shown, read in each display
  tick. CAL 3's `Elapsed` is one (CLR resets it). Its subclass `ClrToggleField(texts, second, toggle)` shows one of two
  texts of one width and toggles at CLR: CAL 1's and CAL 2's `Wpt`/`Fpl`, where the inner knob does nothing (the
  trainer).

## UI 9. The built pages of the page tree

- **`Nav1Page`** (3-36 to 3-38; the trainer, 2026-12-06; design of session 8a, section 7.4), the navigation to the
  active waypoint. Line 1 during a pilot's Direct To, also one to a waypoint of FPL 0: the Direct To symbol and the
  active arrow (page-area cells 7 and 8) and the ident from cell 10, blank with nothing active; during the engine's own
  Direct To of OBS mode and of OBS back to Leg on the TO side the arrow and the ident only (#495; `isPilotDirectTo`,
  Core 13); on a leg of FPL 0 the from ident in page-area cells 1 to 5, the arrow in cell 8 and the to ident from cell
  10 (figure 3-111; the trainer's screen logs; design of session 10, section 11.2). The to ident of an approach waypoint
  carries its suffix, on a plan leg and during a Direct To (`UGi`; the trainer, 2026-12-10, follow-up A; ruling R8 of
  session 18), while the active leg is in FPL 0, as in the status column; the from ident has none. Line 2, a
  `CyclicField` whose texts are functions read at each tick: the deviation indicator (`DeviationIndicator`, cells 3 to
  13, the bar on the side to fly toward, by `xtkCarried` and `xtkScale`, `FLAG` with no deviation), `Fly L` or `R` with
  the carried cross track (Core 13) in the unit of SET 8 (`formatFly`: two decimals below 10, one below 100, whole numbers from 100,
  clamped at 9999, the thresholds on the rounded value), and the CDI scale (4-40, 4-41; design of session 13, section
  9), `CDI Scale:` with the scale in use (`memory.nav.cdiScale.shown`, once a second and at a click) in the unit of SET 8
  (`5.0nm`, `1.0nm`, `.30nm`, `9.3km`, `1.9km`, `.56km`, and on the way between two steps `4.6nm` or `.97nm`). In ACTV the
  colon is a blank once the scale has settled at 0.30 or the knob has put it there (`CDI Scale .30nm`; the trainer,
  2026-12-29). The inner knob, pushed or pulled, calls the core's `CdiScale.click`, clockwise to the tighter side
  (`clickScale`; the other two choices take no knob): the chosen step or a tighter one is set at once, a wider one goes back
  to the ramp or the scale of ACTV where that is by then (#660), and without one it is set, but nothing less sensitive than
  the mode's scale (4-41). Line 3: `DTK` and `TK`, magnetic by `props.magvar` (the
  variation of the navigation, Core 11), blank-padded below 100, TK dashed at GS 0 and with nothing active; in OBS mode
  only `TK` and its value (figure 4-120). The DTK value and its degree sign flash while the course read from the
  indicator is more than 10 degrees off it (5-12; the KLN 90B's `ObsDtkElement`; `data/DesiredTrack.ts`, `shownDtkMag`
  and `isDtkFlashing`, which NAV 4's row 3 shares). Line 4, a cyclic field: the bearing `To`, the radial `Fr` (the
  reciprocal of the course at the waypoint, turned magnetic by the waypoint's own variation, as `BearingField` measures
  `Fr`) and the VNAV line (4-20, 4-21; design of session 14, section 10), nine cells from `props.vnav`: `Vnv Off` while
  inactive, `Vnv Armed`, the countdown with the minutes blank-padded and no `in` (`Vnv  9:17`), the advisory altitude
  right-aligned without a unit (`Vnv  4500`, `Vnv 10500`, in meters by SET 8), and `Vnv --:--` / `Vnv -----` while the
  navigation is flagged; the ETE right-aligned (`formatEte`: h:mm with the minutes truncated, `:ss` below a minute,
  `--:--` at GS 0, with nothing active and from 100 hours). The choices of both lines live in `memory.nav1Line2` and
  `memory.nav1Line4`, which a power-on resets. CRSR lands on line 2, the outer knob moves to line 4 and stops at both
  ends; CLR steps the line under the cursor; with the cursor off it does nothing (the trainer, 2026-12-06). During the
  alert the arrow flashes. `showsActiveWaypoint()` is true, so the status column shows the groundspeed.
- **`DirectToPage`** (3-32 to 3-35; the trainer, 2026-12-06; design of session 8a, section 7.2), not a page of the tree:
  D-> pushes it on the page stack over any page of the frame (UI 2). `DIRECT TO:` in row 0 and the ident field in
  page-area cells 4 to 8 of row 2, a `WaypointEditor` over all types with the approval and `'creation'`, and the page id
  `*CRSR*`. **The default ident** (3-33): the waypoint the page beneath shows (`FourLinePage.shownWaypoint()`, which
  `WaypointPage` gives, nearest included, and `Fpl0Page` with the cursor on a waypoint row, and `ActPage`), with the
  index of that copy in FPL 0 (`shownFplIdx()`), else the active waypoint with its index in FPL 0, else blank. **Past
  the missed approach point** (3-33 rule 4, 5-4 step 6; the trainer, 2026-12-10): with the MAP active (`fixType` MAP, in
  FPL 0) and `toFrom` FROM, the default is the next leg of FPL 0 with its index, the first waypoint of the missed
  approach, so that ENT flies that copy and the plan continues after it; blank when FPL 0 ends with the MAP (a call, as
  the KLN 90B's page); before the MAP it is the MAP. A default shows in reverse video with the Ent prompt (the editor's
  option `presented`), a default that names an approach copy with its suffix (the editor's option `suffix`,
  `defaultSuffix`: `UGf`, `RW23m`, `UGh`; the trainer, ruling R6 of session 19a) while the ident and the suffix fit the
  five cells (a five-letter ident drops it, a call), and an entry opened over it drops it (`opened`). A blank field
  shows five dashes (the editor's option `empty`) over its underline, which flash as a data field's (the trainer,
  2026-12-07). CLR blanks a default or an open entry and pops the page from a blank field, so that the page beneath
  shows as it was. ENT on a default flies it at once (the recentering, when it is the active waypoint, 3-34); ENT on a
  typed ident goes through its approval or the creation of a user waypoint, and through the page that asks how an
  approach fix is used (below); ENT on a blank field cancels the Direct To (3-35) and pops the page: `cancelDirectTo()`
  activates the nearest leg of FPL 0 at once, so the unit returns to the plan (4-12). Flying is
  `ActiveWaypoint.directTo` from a temporary waypoint at the present position, or, for the default unchanged while FPL 0
  still holds that waypoint at its index, `directToFlightplanIndex`, so that the copy chosen is flown and the plan
  continues after it (3-34, #493); a typed ident flies the first copy in FPL 0 and a stale index the waypoint by
  facility, as on the KLN 90B, then every pushed page closes and NAV 1 shows (`MainPage.showFirstPage('NAV')`), or, when
  D-> was pressed on NAV 4 itself, NAV 4 again with its cursor and its menu as they were (`popPage`, #728). With the
  cursor on the page consumes both knobs. CRSR turns the cursor off (the trainer, 2026-12-07): the default and an open
  entry are dropped, the field shows five steady dashes, and `statusRow()` gives `DIR`; CLR, ENT and D-> then do
  nothing, and the knobs close the page and act on the page beneath, the pushed ones by MainPage's rule for a pushed
  page (the page's knob handlers return false) and the pulled one by its scan handlers, which call
  `MainPage.popAndDispatch`. CRSR turns the cursor on again on a blank field. NRST pops the page before it pushes the
  menu (`closesForNearestMenu`), and MSG drops it too (`closesForMessagePage`; UI 2). **In OBS mode** (4-39, 4-40; design of session
  13, section 7.2): D-> on the page toggles the title, a `TextDisplay`, between `DIRECT TO:` and `ACTIVATE:`
  (`toggleActivate`, with the cursor on or off; in Leg mode nothing), and the title goes back to `DIRECT TO:` when the
  mode leaves OBS. After the Direct To, `layObsCourse` takes the KLN 90B's branches: a Direct To lays the course of the
  direct path at the waypoint (`courseAtWaypoint`, #370), or keeps the course with the aircraft on the waypoint (#426),
  and ACTIVATE keeps the true course through the new waypoint (#154, #425), both by `setObsTrueOnUnit(..., true)`; with
  the course read from the indicator it is laid as read, and a Direct To shows `D>CRS` / `XXX°` in the scratchpad
  (figure 4-123, C-1: the Direct To symbol and the arrow before `CRS`, the course to set by the new waypoint's
  variation). ENT on a blank field under either title only pops the page (#496). The page's Direct To flies from
  `pilotDirectToFrom` (`data/PilotDirectTo.ts`). Every Direct To flown then calls the core's `deactivateApproach()`, as
  the KLN 90B's page does: APR ACTV goes back to ARM and the scale ramps to 1.0 NM, and ARM stays ARM, since the controller
  keeps an approach armed while it is loaded and the aircraft within 30 NM (5-4 step 5, 5-2; ruling R9 of session 18;
  Core 13). **The use of an approach fix** (3-33's note; the trainer, 2026-12-10, report section 1; design of session
  19a, section 9.2): `data/ApproachWaypointUses.ts` (`approachWaypointUses(fpl0, facility)`) lists the uses of a fix by
  FPL 0's approach, by ICAO equality, one per copy with a fix type, in the program's order `IAF`, `FAF`, `MAP`, `MAHP`,
  then `SID` and `STAR` for the first copy of each of these types (design of session 20, section 9.1: the program's
  labels, their place a call) and `En Route` for the first en route copy of FPL 0, each only when the approach uses the
  fix too; a copy without a fix type (an
  intermediate fix with no suffix) is no use of its own (a call). **Two uses or more** push
  `pages/ApproachWaypointUsePage.tsx` (`ApproachWaypointUsePage.ask`, the count the number of uses); **one** flies that
  copy by its index without the page (`BAE` to `BAEh`); **none** is the rule above. For a typed ident the editor asks
  through its hook `chooseUse`, after the Duplicate Waypoint page and before the approval (`WaypointEditor`: a stale
  answer is dropped as for `duplicates`, false closes the entry); the approval then shows the bare ident, and its ENT
  flies the chosen copy by its index (`entryFplIdx`). A default from a waypoint page, which names no copy
  (`defaultAsks`), asks at ENT and flies at once; a default that names its copy (FPL 0's row, an ACT page, NAV 4's scan,
  the active waypoint) never asks. No other field asks (an FPL 0 insert, CAL 1's ends, a waypoint page's ident, SET 1).
  CLR on the page returns to the Direct To page with a blank field.
- **`Nav2Page`** (3-39; the trainer, 2026-12-06; design of session 8b, section 8.1), the present position. Row 0 is the
  title `>PRESENT POSN`, a `CyclicField` of two choices with the same text: CLR with the cursor on it switches the
  Ref format and the lat/lon format, kept in `memory.nav2Format` over page changes and reset to Ref at a power-on.
  The Ref format: `Ref:` with a `WaypointEditor` in cells 15 to 19 with the options of INT 2's `Ref` (the approval,
  `'creation'`, the Duplicate Waypoint page), and in row 3 the radial from the reference, magnetic by its own
  variation, `Fr` and the distance in the unit of SET 8, from `measureFromReference` of `data/ReferenceMeasure.ts`,
  which INT 2 and USR 2 share. Unentered the reference is the nearest VOR (`props.nearestVor`), looked up when the
  page is built and every 40 display ticks (10 s, the KLN 90B's period, #204); a counter drops an older answer and
  every answer after `destroy()`. An entered reference holds while the page lives; a new visit builds a new page, so
  the nearest VOR comes back. Without a fix the nearest ident is blank and row 3 dashed (`---°Fr ----nm`), also while
  a Ref entry is open. The lat/lon format shows the position as SET 1 writes it, dashes without a fix; `Ref` is
  read-only there, so the cursor stays on the title. **ENT with the cursor off and a fix** pushes the Save page with
  `gps.coords` frozen; without a fix nothing; with the cursor on, the field's ENT (the title: nothing). CLR with the
  cursor off does nothing. `showsActiveWaypoint()` is false, so the status column shows the active ident.
- **`SaveWaypointPage`** (4-31; the trainer, 2026-12-06; design of session 8b, section 8.2), not a page of the tree:
  pushed on the page stack over NAV 2, no page bar. `Save WPT at`, the frozen position in rows 1 and 2, and in row 3
  `WPT Id:` with the ident, an `IdentEditor` (`controls/editors/IdentEditor.tsx`: five cells with the rules of
  `IdentCells`, no fill-in, `A` or `9` on the first click, the outer knob stopping at both ends). The default ident is
  `lowestFreeUsrIdent`, the lowest `USR01` to `USR99` no user waypoint has, blank with all taken; the Ent prompt shows
  while the ident is not blank. ENT on an ident no user waypoint has stores the waypoint at the frozen position by
  `storeUserWaypoint` (`USR DB` / `Full` in a full store, and the page stays); on the ident of a user waypoint it
  shows the `OverwriteQuestion` field (`Overwrite:IDENT?`, cells 7 to 22) in place of the ident, where ENT moves that
  waypoint by `moveUserWaypoint`, CLR returns to the ident and the knobs do nothing. After a save the page closes and
  USR 1 of the waypoint shows with the cursor off (`MainPage.showFirstPage` with `WaypointPage.showWaypoint`). CLR on
  the default or a blank ident pops the page to NAV 2, on any other ident restores the default. CRSR turns the cursor
  off and the status column's row 3 shows `SAV`; then ENT, CLR and the inner knob do nothing, and the outer knob pops
  the page without acting on NAV 2. MSG and D-> leave the page beneath the page they open, the question too, the ident of an
  open entry kept as typed and the entry closed (`covered`); NRST and ALT drop it, and nothing is saved (the trainer,
  2026-12-31, #718). `data/UserWaypointCreation.ts` holds the creation the USR pages share:
  `storedUserWaypoint` (type U and region `USER_WAYPOINT` only), `storeUserWaypoint`, `moveUserWaypoint` and
  `lowestFreeUsrIdent`.
- **`Nav3Page`** (3-40; the trainer, 2026-12-06; design of session 8b, section 9): `Time` with the zone, a
  `ZoneSelect` over the setting of SET 2 and the only field, and the time HHMM in that zone from `props.clock`;
  `Depart` and `Flight` (H:MM, `--:--` before the departure, dashes from 100 hours) from `data/FlightTimer.ts`, a
  calculation tickable over `memory.flightTimer`: the departure is the time of the first calculation tick with a fix
  and a groundspeed above 30 kt, and every such tick adds a second; a power-on resets both. `ETA` with the
  destination's ident (`------` with none) and the time now plus the ETE to it, the minute truncated,
  `----` where NAV 1's ETE shows dashes (`INVALID_ETE` of `data/Format.ts`). Every time shows in the zone of line 1.
  The ETA's target is the core's `ActiveWaypoint.getDestination()`, the last waypoint of FPL 0 while a plan leg or a
  Direct To to a plan waypoint is active and the Direct To target off the plan, with the time `nav.eteToDest` (3-40;
  the trainer, 2026-12-06; design of session 10, section 12).
- **`Set2Page`** (3-60, 3-61, 4-47; Rev 3's figures, the trainer, the SET video): `DATE` with the date, `TIME` with the
  time, its seconds as a display and the zone, the zone's name line, and `Mag Var: >` with the `MagvarEditor` (UI 8) in
  cells 10 to 13 of row 3. The fields are the date, the time, the zone, with LCL the offset inside the name line, which
  is readonly with every other zone (a subscription to the setting `timezone` sets it; the page ends it when it is
  destroyed), and last the variation. CRSR lands on the date; counter-clockwise from it the cursor goes to the mode
  field and stops (UI 3). **The freeze:** while the cursor is on the date or the time, the page's tick keeps the time of
  the first such tick (`frozen`) and both fields and the seconds show it; it ends when the cursor goes on or off, and
  starts over after an accepted date or time. While a time entry is open the seconds read `00`. ENT on a date that does
  not exist shows `Invald` / ` Ent  ` in the scratchpad. A date or time accepted sets the clock through `setClock`,
  which posts `Recycle Power to Use` / `Valid Data Base Data` (B-5, UI 13) when the entry takes the date from the side
  of the data base's effective date that the date of the power-on lay on to the other side (`recycleMessageNeeded` of
  `data/RecycleMessage.ts`), unless an unread copy is listed. **The lock:** while the receiver has a fix the date and
  the time are read-only and the cursor skips them (Core 9).
- **`Oth1Page`** (3-62, 3-63): `State`, `GPS Alt` and `Estimated Posn` / `Error`, as text displays and no field, so
  CRSR puts the cursor on the mode field, its one stop. The state is `receiverState(gps, halForMode(nav.navmode))`, so
  `DEGRD` is judged by the alert limit of the mode: 2 NM en route, 1 NM armed, 0.3 NM active (a call of the design of
  session 19a, section 10), as one of `INIT`, `ACQ`, `TRAN`, `NAV`, `NAV A`, `NAV D`, `DEGRD`
  and `FAILR`, right-aligned in the cells 11 to 15; `FAILR` cannot show before the failure system. The altitude in the
  unit of SET 8 (`ft`, or `m` padded to two cells) and the error `solution.epeNm` (`nm` or `km`, two decimals) show
  dashes without a fix. The altitude is in whole feet, the fraction cut off, or in meters those whole feet to the
  nearest 10 m. Its overflow is the real unit's, copied on purpose: a signed number of 16 bits in either unit, dashed
  where its text is longer than the five cells (the KLN 89 trainer, 2026-12-29; decisions.md). The error is rounded
  and limited to `99.99`, and while the error in the unit shown is above that, `>` stands in the cell before it (the
  KLN 89 trainer, 2026-12-29).
- **`Oth2Page`** (3-63, 3-64): the header `SV Hlt Sg El  Az` and the rows of the receiver's first eight satellites,
  sorted by PRN, three to a sub-page. The number of sub-pages follows the rows (at least one); the page id has the
  `+` only with more than one. Entered from OTH 3 backwards it shows the last sub-page, else the first; when the rows
  become fewer than the sub-page shown needs, it falls back to the last one that has rows. A row has the SV number
  with a leading zero, a `*` in cell 3 for a satellite that is not tracked now (never tracked since the power-on, not
  acquired, or lost), the health, the signal digit, the elevation (blank-padded, `--` unknown) and the true azimuth
  (`---` unknown). An empty row of the first sub-page is `* --  - -- ---` and of a later one blank. The health is
  the satellite's transmitted health, so only `Gd` and, for a satellite the pilot deselected, `Ds` show; `Wk`, `Bd`
  and `Fd` wait for the failure system. A satellite not tracked since the power-on shows dashes for the health and
  the signal. The signal digit (`data/SignalDigit.ts`) is one digit per 3 dB of SNR, the lock threshold of 30 reading
  4. **The deselection:** with the cursor on, the SV number of each row of the sub-page is a field (a private class of
  the page, with the data field's look, readonly for a row without a satellite); the outer knob moves between them and
  an inner step in either direction deselects or reselects the satellite at once, without ENT (3-64). While the cursor
  is on, the rows keep their order: a satellite that leaves drops out and the rows below move up, a new one is
  appended. The tick that lays out the rows also lets the cursor controller drop a field that has gone. A digit of
  the keyboard toggles the deselection as an inner step does (a call); the number cannot be typed.
- **`Oth3Page`** (5-27, 5-28, figures 5-27 to 5-30; the trainer, 2026-12-11, its report's section B; design of session
  19b, section 8), the RAIM prediction at the destination, with the mode field's stop and in the tree whatever the
  approval (a call, as the KLN 90B's STA 5). Row 0 `RAIM @Dest:` and the destination in cells 18 to 22, a
  `WaypointEditor` over all types with the approval, no use page and no creation: an ident nothing has gives
  `INVALID_ENTRY_MESSAGE`, `Invald` / `Ent`, and keeps the old value (a call); the option `steadySuffix` shows a
  default's suffix in a span of its own that stays lit while the ident flashes (`MA12m`). Row 1 `ETA:` with a
  `TimeEditor` with the colon in cells 13 to 17 (` 0:19`, open `00:__`, `--:--` without one) and the system zone in a
  `ZoneSelect` in cells 19 to 21, whose change starts no series. The cursor walks the destination, the ETA and the zone
  and stops there; counter-clockwise from the destination it goes to `Leg`. **The defaults:** the engine's
  `getDestination()` (the MAP of an approach with its suffix, else the last waypoint of FPL 0, or a Direct To target off
  the plan) and now plus `eteToDest`, kept to the millisecond and shown truncated to the minute, dashed where NAV 3
  dashes its ETA; while both are defaults they follow the engine once its ETA is more than 2 minutes off (#473's rule of
  the
  KLN 90B's STA 5), and they are kept while no ETE exists (the trainer kept a stale destination and ETA at 0 kt; ruling
  R6 of session 19b). An entered destination sets the ETA direct from the present position (above 2 kt) and moves the
  cursor to the ETA; an entered ETA is in the zone shown and, earlier than the current minute, the next day's (5-27);
  either ends the refresh. **The series:** the page starts `props.raimSeries` (Core 12) at its build, at an entry and
  at a refresh, for the destination at the ETA's minute with the altitude aiding of the gate of ACTV and
  `halForMode(APR_LEG)`, and cancels it in `destroy()`; it keeps nothing, so a visit shows the defaults and a new
  series. Rows 2 and 3 show `   RAIM Info  ` / ` Not Available` without a destination or an ETA, `   RAIM Calc    ` /
  `  In Progress   ` while the series runs, and then the first interval of `raimIntervals` (`data/RaimIntervals.ts`:
  the samples merged into runs of one answer, each from its first sample's time to the next run's first sample, the
  last to its last sample; nothing while a sample is null), `     Available  ` or ` Not Available  ` over its times
  `HH:MM-HH:MM` in the zone shown (cells 11 to 21, hours `%2u`). Each further screen holds two intervals and hides the
  field rows (`d-none`), its only stop `Leg` (none while the course is read from the indicator); the page id shows `OTH+3` while there is more than one screen, the pushed
  inner knob walking them, and a new series goes back to the first screen (calls of the design, section 8.4).
- **`Set1Page`** (3-19, 3-20): `INIT POS:` with the ident field in cells 16 to 20, a `LatitudeEditor` and a
  `LongitudeEditor` showing the pair entered, else the receiver's coordinates, and `Ok?` in the cells 12 to 14 only
  while the cursor is on. The ident field is a `WaypointEditor` with the approval and `'creation'` (UI 10) and the
  first cursor stop: the approved waypoint's position fills the latitude and the longitude, its ident stays shown and
  the cursor goes to `Ok?`; several waypoints go through the Duplicate Waypoint page first. ENT on `Ok?` gives the pair
  shown to `GPS.initializePosition` and turns the cursor off; the ident is blank again after `Ok?` and whenever the
  cursor goes off. An entry left by CRSR without `Ok?` is forgotten. With a fix the receiver's next tick puts the
  measured position back. No take-home fields.
- **`Set5Page`** (3-15): `Default First`, ` Character of`, `Wpt Identifier` and `Entry:` with one `KnobSelect` in cell
  17 over `A` to `Z` and `0` to `9`, wrapping, no blank, on the setting `defaultFirstCharacter`, set at once without
  ENT. A stored value outside the list shows as `A`.
- **`Set4Page`** (4-10, figures 4-36 and 4-37; the trainer's screen logs of 2026-10-20): `TURN`, `ANTICIPATION` and a
  `KnobSelect` of `ENABLED` and `DISABLED` in cells 3 to 10 of row 2, in capitals as the figures and the trainer show
  them, over the core's `turnAnticipation`, which the engine reads; set at once without ENT, `E` and `D` in keyboard
  mode.
- **`Set8Page`** (3-58; the trainer, the SET video): `SET UNITS:` and three `KnobSelect`s for `baroUnit`,
  `altitudeUnit` and `distanceUnit`. `km-k/h` uses the glyph `UNIT_KPH`. Counter-clockwise from the first field the
  cursor goes to the mode field, as on SET 2.
- **`Set7Page`** (3-70, figures 3-204 to 3-206; the trainer, 2026-12-09; design of session 17, section 8): `SUA ALERT`
  in row 0, a `KnobSelect` of `DISABLED` and `ENABLED` over the core's `airspaceAlertEnabled` in row 1, and with
  `ENABLED` `Buffer:` with the plus-minus sign and a `StepField` of five digits and the unit (`airspaceAlertBuffer`,
  0 to 99900 ft by 100; in meters of SET 8 0 to 30440 m by 10, stored as the feet of the shown value, as SET 9's
  `Warn`), both wrapping, set at once, ENT and CLR doing nothing; with `DISABLED` row 2 is blank and no stop. The cells
  are measured from the figures (the class comment). The cursor's order is `Leg`, the switch, the buffer. The core's
  airspace alert reads both settings (Core 11).
- **`Set9Page`** (4-14 to 4-16; the trainer, 2026-12-09; design of session 14, section 11.1): `Altitude` in row 0,
  `Alert:` with a `KnobSelect` of `OFF` and `ON` over the core's `altAlertEnabled`; with ON `Warn:` with the plus-minus
  sign and a `StepField` of 200 to 900 ft by 100 (`altAlertWarn`; in meters of SET 8 60 to 270 m by 10, stored as the
  feet of the shown value, so that a click always steps the shown value) and `Volume:` with a `StepField` of 00 to 99
  (`altAlertVolume`), both wrapping, set at once, ENT doing nothing; with OFF rows 2 and 3 are blank and no stops. The
  cursor's order is `Leg`, Alert, Warn, Volume. Without `Output.AltitudeAlertEnabled` the page shows `Altitude`,
  `Alert` and `Feature Disabled` (4-16) and has no field, so `Leg` is its one stop, while the course is not read from the indicator; the stored settings stay.
- **`Set12Page`**, the page of fictitious settings, which the real unit does not have: its eleven SET pages are taken,
  so it stands after SET 11, as the KLN 90B puts its page after its last real one. `SIM SETTINGS` and `GPS Acq:` with a
  `KnobSelect` of `Real` and `Fast` over `fastGpsAcquisition`; a change to Fast calls `GPS.startFast()` after saving
  (Core 12).
- **`Set6Page`** (3-28; the trainer, 2026-12-06), the criteria of the nearest airports: `NEAREST APT`, `CRITERIA`,
  `Length:` with a `LengthSelect` and `Surface:` with a `KnobSelect` of `HRD` and `ANY` over `nearestAptSurface`. The
  length is 1000 to 5000 ft in steps of 100, or 300 to 1500 m in steps of 100 with SET 8 in meters, shown with four
  digits (`0300m`), and wraps at both ends; the setting holds feet, and the page shows it converted to the unit, rounded
  to 100 of it and clamped to the unit's range (`data/NearestCriteria.ts`: `shownLength`, `stepLength`,
  `filterLengthFt`). `LengthSelect` (`controls/selects/`) looks as a `KnobSelect` and pads its text to the longer
  unit, so that the underline covers the same cells. Every change saves the setting and calls
  `nearestLists.updateAirportFilters()`, so that the list follows at the next calculation tick; ENT and CLR do nothing.
  Counter-clockwise from the length the cursor goes to the mode field.
- **`WaypointListPage`** (`pages/WaypointListPage.tsx`; 3-65, 3-66; the trainer, 2026-12-05, T22 to T25), the base of
  OTH 4 and OTH 5: a header in row 0 and three rows of entries, sorted by ident as the scan list (`byIdent`), read anew
  whenever the subclass's store changes (`subscribe`). The three rows are cursor stops with or without an entry; CRSR
  lands on the top visible row, and the outer knob moves down to row 3 and then scrolls one entry per click
  (`ListCursorController`), and back up to the top. CLR on an entry opens the delete question (`Del`, the ident, `?`,
  underlined over cells 8 to 20 and flashing as a prompt), a second CLR or any move of the cursor drops it, and ENT on
  it deletes the entry; the entries below move up and the cursor stays. ENT, CLR and the inner knob do nothing on a
  blank row, and the inner knob nothing on an entry. Without an entry the header stands alone. A subclass may refuse the
  question for an entry (`refusal(icao)`, null by default): CLR then shows the scratchpad it gives and opens no
  question, and the row stays. Above the top row the outer knob goes to the mode field (the trainer). A
  subclass may write cell 19 of a row (`rowText`) and subscribe to more than one store (`subscribe` returns a list).
- **`Oth4Page`** (3-65; the trainer, 2026-12-06): `User Waypoints`, the user waypoints of the repository, following its
  sync topic. The row of the user waypoint that is the active waypoint (the same ICAO) has the active arrow
  (`ACTIVE_ARROW` of `Format.ts`) in cell 19, drawn in every display tick, and CLR there shows `Active` / `Wpt` in the
  scratchpad instead of the question (`refusal`). Else cell 19 has the number of the lowest plan that holds the
  waypoint, `0` for FPL 0 (#253; the core's `findUsageInFlightplans` over `memory.flightplans`), and CLR there shows
  ` Used ` / `In Fpl` (3-65, appendix C; the scratchpad's 5 s, design section 10); OTH 4 also follows
  `flightplanChanged`. ENT on the
  question removes the waypoint from the repository, which the persistor, the scan list and the remark store follow;
  a USR type that showed it goes to the ident `0` with no creation, so that it shows USR 0. It lists only the region
  `USER_WAYPOINT`: the temporary waypoints of an EFB route are not the pilot's (Core 19).
- **`Oth5Page`** (3-66): `Wpts w/Remarks`, every waypoint of the remark store, a remark cleared to blank lines included,
  with `A` for an airport or `U` for a user waypoint in cell 19, following the store's `changed` event. ENT on the
  question deletes the remark (`deleteRemarks`); the waypoint stays and its APT 6 or USR 3 shows `[Remarks]` again
  (the trainer).

**The flight plan pages** (4-1 to 4-14; the trainer, 2026-12-07, with its report
`docs/kln89-trainer-data/2026-12-07/report-session-10-fpl.md` of the repository root; the design of sessions 10 and 11,
`docs/superpowers/specs/2026-12-07-session-10-flight-plans-design.md`, sections 7 and 8, has every layout with its
cells):

- **`pages/FplPage.tsx`:** the abstract `FplPage` (page type FPL) shows its plan, one of `memory.flightplans`, in the
  list control under a header line. `Fpl0Page` (FPL 0) has four list rows, the column choices of 4-13, the view that
  follows the active leg and the live values; `NumberedFplPage` (FPL 1 to 25, one class per slot from a factory,
  `NUMBERED_FPL_PAGES`) has the header in row 0, three list rows from waypoint 1 and the column choices of 4-4. What
  differs is passed to the list as `FlightplanListOptions`, never branched on the plan's index. The inner knob with the
  cursor off pages through FPL 0 to FPL 25 and wraps. **CRSR** goes to `Use?` on a numbered plan with waypoints, to
  the column's label on FPL 0 with waypoints (also scrolled and during a Direct To off the plan), or to a procedure's
  header that is on the top row (the list's `focusTopRow`; the trainer, 2026-12-28; #644), and to the blank row 1 of
  an empty plan. `FplCursorController`, after OTH 4's pattern, lets the outer knob walk the stops inside a
  field (`MultiStopField`: `stepStop`, `focusLastStop`) before it moves to the next field, and never wraps (#218);
  the mode field is the stop before the first one. Clockwise from it the cursor comes to FPL 0's top row, a waypoint, a
  header or the blank row, wherever the page is scrolled, and nothing scrolls; with the empty row or `*NO WPT SEQ` there it
  comes to the label beside it (`focusFirstShownStop`; the trainer, 2026-12-28; #667; the label beside the fence is a
  call). From a numbered plan's header it comes to row 1, scrolled into view (`focusFirstStop`);
  in OBS mode CRSR lands on the course, and OBS back to Leg turns the cursor off while the course is set on the unit
  (`FplPage.obsToLeg`, the trainer). With the course read from the indicator the cursor and the rows stay, a half-typed
  waypoint and `MOVE? ` stay open, and a delete question of the row goes (the list's `closeDeleteQuestion`); only a cursor on
  the course goes off (the trainer, 2026-12-28 and 2027-01-01; #669). `Delete FPL?` stays at OBS back to Leg, with the cursor
  on it, wherever the course comes from (#744). Into OBS mode, and with nothing active both ways, a delete question of the row
  goes too where the cursor stays (`FplPage.obsLeftCursor`, #745).
  **CLR with the cursor off** asks `Delete FPL?`
  (4-7): the header shows it in row 0 with the cursor on it, FPL 0's rows move down one under it (`setRows(3)`),
  ENT empties the plan, and CLR, CRSR or a knob drops it with the cursor off. Under the question the rows start at the
  plan's first item, and a scrolled view is given up (the list's `setDeleteQuestion`; the trainer, 2026-12-28; #648).
  D-> and ALT drop the question too, and the cursor goes off with it (`FplHeader.closeEntry`), as MSG and NRST do
  (the trainer, 2026-12-28, for D->, MSG and NRST), so that the page comes back with the automatic
  view and no cursor. OBS drops it where it puts the cursor on the course, then over that view; with a course read from
  the indicator or without an active waypoint the question stays. The page tells the list of the question when its cursor goes on or off
  (`cursorChanged`).
- **The header** (`FplHeader`, a `MultiStopField`): on a numbered plan `Copy FPL 0?` while it is empty (ENT copies
  FPL 0's en route waypoints, `Flightplan.load`), else the two stops `Use?` and `Use? Inverted?` (ENT copies the plan
  into FPL 0, `load` or `loadInverted`, calls `ModeController.onFpl0Replaced()` and shows FPL 0 with the cursor off);
  FPL 0's `Fpl0Header` has only `Delete FPL?` and is hidden otherwise. Each stop is a prompt (`CursorLook.AllDark`),
  `Use?` and ` Inverted?` elements of their own, so that ` Inverted?` stays lit while `Use?` flashes. A stop that
  vanished under the cursor counts as the first stop of now (`currentStop`).
- **The list** (`controls/FlightplanList.tsx`, its class comment has the rules) windows the rows over the plan's
  sequence by the pure functions of `controls/FlightplanView.ts` (`viewRows`, `autoTop`, `planWindow`): the waypoints,
  the blank end position `n:_____` while the plan has room, and on FPL 0 during a Direct To to waypoint 1 an empty row
  above them, but not while it is the plan's only waypoint: that Direct To is drawn as one outside the plan
  (`getFplPageActiveIdx`, #633), and not while a header is in front of it, which then has the top row (the trainer,
  2026-12-28; #656); the last waypoint stays in the bottom row while it lies further down. The scrolling is the
  core's, shared with the KLN 90B (`@klncore/data/flightplan/PlanWindow`): the cursor goes down to the row above the
  bottom one, the last waypoint and what follows it take the bottom row, so that the cursor goes onto the last waypoint
  there without a scroll (the trainer, 2026-12-28; #645), and an approved entry scrolls by the same rule. Opening an entry
  scrolls nothing: an entry in the bottom row is drawn there, also in front of the last waypoint, which is then out of
  view (`planWindow`'s `last` is the entry's position there), and the blank end shows under an append too, unless the
  open entry fills the plan (`blankEndShown`; the trainer, 2026-12-28; #646). A deletion
  keeps the top row while a row of the plan is left on the page (`keptTop`; the list's `editRows`), so that the rows
  behind the blank end may be empty (the trainer, 2026-12-28; #647). With the cursor off
  FPL 0 follows the active leg (`autoTop`, the row in front of the active waypoint on top, whether a waypoint, a header or
  the fence `*NO WPT SEQ` (#656), but no further down than what puts the last waypoint in the bottom row and never above a
  header that starts the plan (#650); the trainer, 2026-12-28), computed in every
  display tick. **While the page's cursor is on, wherever it is,** on the list, a header, the course or `Leg`, only the cursor
  and `Delete FPL?` move the rows (the page's cursor controller tells the page, `cursorChanged`, and that the list, `setCursorOn`), and the view, scrolled or
  not, stays once the cursor is off (`viewKept`). The list remembers what the automatic view rests on as it was when the
  page last showed with its cursor off (`seen`): the active leg's instance, the index of the active waypoint the page marks
  (-1 for none, as when the target of a Direct To is deleted; the trainer, 2026-12-27; #633), the Direct To flag, the
  waypoint alert and the mode, Leg or OBS. It compares them as the cursor goes off and in the display ticks with the cursor
  off, never with it on, and a difference brings the automatic view back (the trainer, 2026-12-28, a rule read from its runs;
  #651): also an edit in front of the active waypoint, which gives it another number, but not one behind it; the alert's end
  as its start, a turn without an alert before it included (#659); and the OBS key, with the cursor off at once, with the
  cursor going onto the course when it goes off again. The OBS key back to Leg that turns FPL 0's cursor off sets the view
  anew also without a difference (`Fpl0Page.obsToLeg`; the trainer, 2026-12-28). So a change under the cursor shows when the cursor goes off,
  wherever it scrolled meanwhile, and one that is undone before that leaves no trace, as an alert that starts and ends then.
  **After another page covered it** (MSG, NRST, D->, ALT), a flight plan page with its cursor off shows the view of a
  page newly opened, FPL 0 on the active leg and a numbered plan at its start, in the first tick that shows it
  (`FplPage.uncovered`, the list's `dropKeptView`); with its cursor on, the rows, the cursor and the kept view stay, also
  under MSG and NRST (the trainer, 2026-12-28; #665).
  CRSR on the message page counts by the state it leaves the cursor in: turned off, the view is set anew; turned on, the
  scrolled rows stay. An entry open under a covering page and `Del XXXXX ?` are closed, the cursor on their row (read for
  MSG, NRST and D->), while `DELETE APPR?`, `DELETE SID?` and `DELETE STAR?` stay with the cursor on them (read for the
  STAR's), and `Delete FPL?` is dropped with the cursor off (#648).
  Cell 7
  of FPL 0's rows has `leg-from` and `leg-to` on the active leg while the navigation is valid
  (`nav.distToActive !== null`), with `leg-bar` on a procedure's header between them (`headerSymbol`; the trainer,
  2026-12-28; #655), or the active arrow on a Direct To target in the plan, which flashes during the
  waypoint alert (`symbolFlashes`), as `leg-to` does, also beside the new to waypoint in a turn; `leg-from` and `leg-bar`
  stay lit (the trainer, 2026-12-28; #658). While a waypoint entry is open no row has a symbol, the
  arrow gone too (the trainer, 2026-12-28; #657). The rows are `controls/FlightplanRow.tsx`, cells 7 to 22,
  each part an element of its own (symbol, number, ident in three parts, gap, value, the label's `>` and choice), so
  that a look or the delete question changes classes of that part only.
- **An approach in FPL 0** (5-7 to 5-9; the trainer, 2026-12-10, with its report
  `docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md`; design of session 18, section 8; the list's
  class comment has the rules): the functions of `FlightplanView.ts` take the items, the plan's rows in order before
  the window, where they took a count: the plan index of each waypoint, `HEADER_APP` in front of the approach's first
  waypoint and `FENCE` after its missed approach point, and the entry row (a SID's and a STAR's headers below); the window's rules hold for them, the last
  waypoint pinned, and a last waypoint the rows above show already is not pinned twice (an approach that ends with
  its MAP). A plan that starts with the header has an empty row above it, so that the label has a row
  (`hasLeadingEmpty`; the trainer's `or1`). With the cursor off the header is on the top row and the empty row above the
  window, also where the plan is one procedure waypoint alone and would fit with it; the cursor coming to the
  label brings the empty row, which then stays while the cursor goes down to the blank end and when it goes
  off (the trainer, 2026-12-28, #634). The rows (`FlightplanRowContent.kind`: `leg`, `header`, `fence`) number on
  across the approach, with `:` in cell 10 for an en route waypoint and a blank for an approach waypoint, whose
  suffix stands right after its ident (in cell 16 after five letters, `LEESRi`); the header shows the approach's name
  from cell 8 (`approachHeaderName`, the airport from cell 19) and the fence `*NO WPT SEQ` from cell 7. **The stops:**
  the header is one, before the approach's rows, the fence none; the label's stop goes below the top row. While the header
  has the top row the label is no stop (`labelRow`): CRSR puts the cursor on the header without a scroll, clockwise
  follows the procedure's first waypoint, and counter-clockwise the waypoint in front of the header scrolls in and takes the
  cursor (the trainer, 2026-12-28; #644). Only over a header that starts the plan is the label the stop
  counter-clockwise, and the empty row scrolls in with it. With the cursor the header is the prompt
  `CHANGE APPR?`, underlined over cells 8 to 22: ENT calls `onChangeProcedure` with the type, which FPL 0 maps to
  `Apt8Page.showForChange` (APT 8 of the airport with the cursor on the loaded approach, UI 10), and CLR toggles it
  with `DELETE APPR?`, whose ENT removes the approach (`removeProcedure(APP)`, an edit, so the engine activates the
  nearest leg) with the cursor on the row after it; the outer knob drops `DELETE APPR?` and moves on, the inner knob
  opens an en route entry in front of the header (T27). On an approach row the inner knob and a key give `Invald` /
  ` Add ` and CLR `Invald` / ` Del `, but for the start of a DME arc that begins the approach; an en route row after the
  approach takes entries and deletions as any. **`MOVE?` on the arc's entry** (5-22 to 5-27; the trainer's follow-up of
  2026-12-11 and its check of 2026-12-15; design of session 19b, section 6.1; #603): CLR on the row of a movable start
  (`arcData.movable`) asks `MOVE? ` (the program's six cells) in cells 11 to 16 while the aircraft is in motion (the
  core's `canMoveArcEntry`: above 30 kt, with the track the recomputation takes):
  `FlightplanRow`'s field `move` hides the ident and the suffix and keeps the bracket, the number and the column, the
  whole field flashing as a prompt with its underline, and the Ent prompt shows; otherwise `No` / `Intcpt`
  (`NO_INTERCEPT`, exported for NAV 4) comes at once. The list holds the question as the leg (`moveLeg`), so that it
  ends when FPL 0 no longer holds that leg (the display tick, the focus lost). Under MSG, NRST, D-> and ALT it stays open and
  live (`closeEntry` leaves it; the trainer, 2027-01-01; #746). ENT calls the core's
  `moveArcEntry` (Core 13): `moved` shows the new entry (`D348Ui`) with the cursor on the row, `noIntercept` gives
  `No` / `Intcpt` with the entry kept; a second CLR ends the question with the cursor kept, an inner click ends it
  silently, an outer click ends it and moves on. Every other approach row keeps `Invald` / ` Del `. With the cursor off
  and the approach's first leg active the header takes the top row and the from waypoint's row is scrolled away (#239);
  the header has the middle piece of the leg symbol in cell 7 (#655). A Direct To from an approach row flies that copy
  (`shownFplIdx`, #493).
- **A SID and a STAR in FPL 0** (5-32, 5-33; the trainer, 2026-12-11, with its report
  `docs/kln89-trainer-data/2026-12-11/report-session-20-star.md`, sections 7 and F4 to F6; design of session 20,
  sections 8.1 to 8.4; the list's class comment has the rules). Each procedure has a header item of its type in front
  of its first leg (`headerItem`: `HEADER_APP`, `HEADER_SID`, `HEADER_STAR`; `isHeader` and `headerType` of
  `FlightplanView.ts`, whose window functions take any header), so FPL 0 may show three, and every rule of the
  approach's header holds for each: the empty row above a plan that starts with one, CRSR and the label, the middle
  piece of the leg symbol. A SID's or a STAR's header shows the procedure's `displayName` from cell 8 (` TRUDO1-STAR`,
  Core 11); its
  rows have the separator `.` in cell 10, a blank on the start and the end fix of a DME arc (the trainer, 2026-12-15,
  #603), and bare idents, never a suffix. With the cursor it reads `CHANGE SID?` or
  `CHANGE STAR?` (the trainer's for the STAR, the program's for the SID), CLR toggling `DELETE SID?` / `DELETE STAR?`;
  ENT on `CHANGE` calls `onChangeProcedure`, which FPL 0 maps to `Apt7Page.showForChange` on the screen of the type
  with the cursor on the loaded procedure and no `D Base` / `Expire` (UI 10); ENT on `DELETE` removes the procedure
  (`removeProcedure(type)`, an edit), its inserted waypoints with it, posts nothing and puts the cursor on the row that
  followed it, a header that followed staying a header. **Editing** (5-33; design sections 8.3 and 8.4): the entry
  carries a template (`LegTemplate`: the leg's type, `procedure` and `parentFacility`), which `startEntry` takes from
  the row under the cursor: a SID's or a STAR's row gives its own, so that the new waypoint is a leg of that procedure,
  drawn after its header with `.`; anything else (a header, an en route row, the row after a procedure's last row, the
  blank end) gives the en route template and `:`. Whether the entry needs room depends on its type: a procedure's leg
  counts toward the 35 only, an en route one toward the 20 and the 35 (`fits`, #221, ruling R7 of session 20). Nothing goes in front of a DME arc's end fix (`mayAddWaypointBefore`, #511): `Invald` / ` Add `. CLR on a SID's
  or a STAR's row asks `Del XXXXX ?` as on an en route row, the active row too, but not on the fixes of a DME arc (the
  trainer, 2026-12-15, #603): on the start of an arc that begins a STAR it asks `MOVE? ` (#509), on FPL 0 and in NAV 4's
  scan field, and on any other start fix and on every end fix it answers `Invald` / ` Del ` (`isArcFix`). A SID's arc is
  never movable. So CLR on a waypoint never takes an arc apart; `DELETE STAR?` removes it with the procedure. **The last row of a procedure** takes its header with it,
  since a header stands only in front of a procedure's first leg: the KLN 90B's behavior, and what the trainer's
  program is written to do (2026-12-27, #592); the unchanged trainer crashes at that ENT.
- **The column** (4-13, 4-14): the label (`>` in cell 19, the choice in 20 to 22) stands on the top list row and hides
  its value; it is a cursor stop with the data field's look, CLR steps the choice and wraps, and on the ETA the inner
  knob steps the zone of SET 2. The choices are FPL 0's `Dis`, `ETE`, the ETA under the zone's code and `Dtk` (`OBS` in
  OBS mode), and a numbered plan's `Dis` and `Dtk` (`Dtk` also in OBS mode, #663), in `memory.fplColumn`, `Dis` at every power-on. The values are the
  core's `flightplanColumn`, computed once per display tick up to the largest index shown, into an array the list
  keeps; `data/flightplan/FplColumn.ts` decides per row what shows (`fpl0CellKind`: nothing before the active leg,
  dashes while flagged, with nothing active, during an open entry and in every row of a Direct To off the plan in Leg
  mode; in OBS mode a value on the active row only, in every choice, and nothing after it, the trainer, 2026-12-08) and
  formats the five cells (`columnCells`) in the units of SET 8. In OBS mode, a Direct To in the engine, cell 7 has the
  Direct To arrow beside the active row and no FROM mark. A row's DTK takes the variation `getMagvarForLeg` gives: the
  approach's for an approach's leg, whether or not the approach is active, so that FPL 0 agrees with NAV 1 on the active
  approach leg, and the core's rule or the manual value for an en route leg (a call of the design of session 19a,
  section 8; Core 11).
- **Editing** (4-2, 4-5, 4-6): the list owns one `WaypointEditor` (the approval, `'creation'`, the Duplicate Waypoint
  page) and draws its open entry in the row (`openEntryCells`). The inner knob, or a key in keyboard mode, on a
  waypoint row or the blank end opens an entry row there, the rows after it one number on and dashed; the editor's
  `closed` drops the row when the entry ends without a waypoint (#310). After the second ENT the fix is checked with
  the core's `isSidStarFlyOver`, and a fly-over fix pushes `WaypointTypePage` (below); the waypoint goes in only once
  that answered, by the core's `insertLegIntoFpl`, and an entry ended or a plan edited meanwhile drops it
  (`editCount`). The cursor then goes to the row after the new waypoint; the view does not jump (#319). CLR on a
  waypoint row asks `Del XXXXX ?` (cells 7 to 17, the prompt look, the value kept); ENT deletes, the cursor on the
  waypoint that moved up (#242); the outer knob drops it and moves on (#317), the inner knob drops it and opens an
  entry in front (#317 b). `closeEntry()` drops an entry or the question for D-> and keeps the row; `MOVE?` stays.
- **A full plan** (20 waypoints, no blank end, #241): the first inner-knob click (or key) on FPL 0 asks the core's
  `legsToMakeRoom` (#664) for the waypoint that goes: the first one outside every
  procedure, so that a SID, STAR or approach in front of it stays whole and an airport goes without its SID (the
  trainer, 2027-01-01). When that waypoint is the active one or the from waypoint of the active leg, it refuses with
  `Fpl Is` / ` Full ` in the scratchpad, else, and always on a numbered plan, whose waypoint 1 goes, it pushes
  `pages/FplMakeRoomPage.tsx` (` Delete 1 Wpt`, ` to Make Room`, `in Flight Plan`, `Continue?`): ENT looks for the
  waypoint again, deletes it and opens the entry with the click that asked applied. One waypoint always makes the room,
  since an en route one counts toward both limits. CLR
  and CRSR cancel; the knobs do nothing; no timeout (#385); no page bar. Its keys are those of the abstract `pages/MakeRoomQuestionPage.tsx`, which
  the load's question extends too (`ProcedureMakeRoomPage`, with `ApproachMakeRoomPage` and `SidStarMakeRoomPage` over
  it, UI 10), each with rows of its own (the maintainer's rule of distinct pages per context).
- **`pages/UsedAsPage.tsx`**, the abstract base of the two pages of the program's question `Used as:` (0x5D0DC of
  `Kln89.exe`; the trainer, 2026-12-10), each a page class of its own by the maintainer's rule of distinct pages per
  context: the ident from cell 7 and `Used as:` from cell 13 in row 0, a number right-aligned in cells 7 and 8 of the
  first row shown (the waypoint's number in the plan on the fly-over question, the count of the entries on the use
  page), and one `Button` per entry, `%1d %8.8s?` from cell 10, rows 1 to 3 scrolling to keep the cursor's
  entry in view. The cursor is on from the start, on entry 1, with the prompt's look and the Ent prompt flashing; the
  outer knob moves one entry and stops at both ends (counter-clockwise a call), the inner knob does nothing; ENT pops
  the page and answers the entry's index, CLR and CRSR pop it and answer null; a page destroyed otherwise (a
  power-off, a Direct To flown, another page of the tree) answers null. NRST, MSG, ALT and D-> end it with its entry
  (`endEntry()`: the trainer, 2026-12-29, #694, on the use page; a call for the fly-over question, from that and from
  an open insertion being dropped by the four keys, 2026-12-31, #668), OBS switches the mode and it stays (ruling R5
  of session 19a). No page bar and no mode stop.
- **`pages/WaypointTypePage.tsx`** (4-3, figure 4-6), over `UsedAsPage`: the waypoint, `Used as:` (the program's title,
  where the figure shows `used as`; a call of the design of session 19a, section 9.2), its number and `1 En Route?`,
  `2 SID/STAR?`; ENT answers (`SID/STAR?` stores the leg with `flyOver`, which the store keeps in its trailer), CLR,
  CRSR, NRST, MSG, ALT and D-> drop the entry. `WaypointTypePage.ask` returns the promise the list awaits.
- **`pages/ApproachWaypointUsePage.tsx`** (3-33; design of session 19a, section 9.2), over `UsedAsPage`: the bare
  ident, the count and one entry per use of the fix by FPL 0's approach (`IAF`, `FAF`, `MAP`, `MAHP`, then `SID` and
  `STAR` for the first copy of each type, then `En Route`; the labels the program's, their place a call of the design
  of session 20, section 9.1), pushed by the Direct To page (above); `ApproachWaypointUsePage.ask` returns the promise of the chosen use (its label
  and its index in FPL 0), or null.

**NAV 4, the moving map** (3-40 to 3-45; the trainer, 2026-12-04, `report-display-font.md` section 6, and 2026-12-08,
`docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md` with its follow-up; design of session 12,
`docs/superpowers/specs/2026-12-08-session-12-nav4-map-design.md` in the root, sections 7 and 8). The class comments of
`Nav4Page`, `Nav4Map`, `Nav4RangeField`, `Nav4Row3Field` and `Nav4Menu` have the rules in full:

- **`pages/Nav4Page.tsx`** (slot NAV 4): no page bar, no page id; the page area draws nothing, not even blanks (UI 5),
  and `renderMapLayer()` gives the canvas and the text of the shifted grid: the menu (`pages/Nav4Menu.tsx`, cells 7
  to 13 of all four rows), `Menu?` (cells 7 to 11 of shifted row 2, a `Button` whose ENT keeps the focus, so that the
  cursor goes to the menu's first item), the range (`controls/Nav4RangeField.tsx`, from cell 7 of shifted row 3) and
  the scan field (cells 17 to 22 of shifted row 3). `statusRowField()` lends `controls/Nav4Row3Field.tsx` to the status
  column: a `CyclicField` of the groundspeed, the ETE, the cross-track with the arrow to steer (`formatXtk`, the glyphs
  `xtk-left` and `xtk-right`) and the DTK (`label-dtk` and three digits, `formatCourse3`), which CLR cycles and the
  setting `nav4Row3` keeps. **The cursor's stops** are the children in the order `row3`, `prompt`, `range` with the
  menu closed, and `sua`, `vor`, `apt`, `orientation` with it open (`setMenuOpen` switches their `isReadonly`); CRSR
  starts on the range (`setStartFieldProvider`), and the vanished-field target moves the cursor between `Menu?` and
  the menu's first item. The mode field is the stop before row 3, except while the menu is open (`modeStopNow()`).
  **CLR** with the cursor off, on the range,
  on `Menu?` or in the menu toggles the declutter (`memory.nav4.declutter`); in the menu it also closes it back to
  `Menu?`. Opening the menu ends the declutter, and so do D-> and NRST on NAV 4 (`endDeclutter`, #728, #729), a NAV 4
  built anew (NAV 4 left) and a power-on.
- **The range:** `data/MapRanges.ts` (`NAV4_RANGES_NM`, the km labels of the same steps `NAV4_RANGE_LABELS_KM`, which
  `UnitFormat.rangeLabel` shows in km while the map keeps the NM scale, and `stepRange`, which wraps through AUTO, 0).
  With the cursor on the field it shows the value right-aligned in four cells, `AUTO` as such; off it, the value
  left-aligned from cell 7, AUTO the range it uses. From an AUTO that showed when the cursor came the knob steps to
  the neighbors of the range AUTO uses (`memory.nav4.autoShownAtCursor`). **AUTO** is the core's `chooseAutoRange`
  (`klncore/src/map/AutoRange.ts`), the rule of the trainer's program (2027-01-01, #662): the smallest range that shows the
  active waypoint and the next one of FPL 0 (`autoPoints`; while the missed approach point is active, no next one, so
  that AUTO comes down to 1 NM near the MAP and stays there past it, the trainer, 2026-12-11), measured by great circle
  in the map's orientation and in the map's pixels, which `nav4AutoRangeMap` of `data/Nav4Geometry.ts` gives. An offset
  behind an aircraft that stands low on the map counts four times. An OBS mode takes a larger range, the approach
  modes choose at most 30 NM, and with nothing active the range is 500. A range is held within a hysteresis, but not when the map
  shows anew: NAV 4 comes back after another page, AUTO was chosen or the orientation changed. Without a fix it is kept. The page computes it again when the engine's from leg or
  active leg is another object (a sequencing, a Direct To, the OBS mode begun or ended: `memory.nav4.autoFrom`, `autoLeg`), at every redraw while
  the aircraft moves, and when the menu changes the orientation (ruling 10 of the session), not on an edit of FPL 0 at
  rest (the trainer).
- **The orientation** (setting `nav4Orientation`, `N`, `DTK`, `TK` or `HDG`), stepped in the menu: `upTrue` of
  `controls/map/Nav4Map.tsx` gives the true direction up, the desired track of `getDtkOrObsTrue()` in DTK up while a
  waypoint is active, the true track in TK up while `trackTrue` has one (a fix and 2 kt or more, 3-43), and in
  HDG up the input's magnetic heading made true by `props.magvar` (3-43, IM 2-68; design of session 16, section 14).
  **Without a direction it is null, and the map is empty** (`isMapDrawn`, #626; the trainer record, 2026-12-27): DTK up
  with nothing active, in the hidden OBS mode too, TK up without a track, HDG up without a heading. The page is selected and works
  as always then, with its status column, the range, the cursor and the menu, and the setting stays; AUTO computes its
  range as north up (a call) and again when the direction returns (`Nav4Page.drawnOrientation`).
  The menu offers `HDG` after `TK` only while `indicator.isHeadingAvailable()`. For a HDG kept while the heading is lost
  the item shows `---°`, and the knob, which steps only through the choices offered, goes from it to N clockwise and to
  TK counter-clockwise (calls of the build). The aircraft is the airplane in TK and HDG up (3-43). The menu's orientation item shows `N`, `DTK` or `TK` with the glyph `orientation-arrow` under the
  cursor, else the magnetic DTK or track with the degree sign, `---°` without one.
- **The map** (`controls/map/Nav4Map.tsx`): a grid of 112 by 40 lit pixels of the core's drawing (`klncore/src/map/`,
  #577), over dot columns 49 to 160 and all 40 dot rows, and a canvas of 560 by 200 panel pixels (`.nav4-map`, in the
  lit layer through the map layer). `data/Nav4Geometry.ts` has the geometry: the aircraft on map column 56, low on
  row 29 in DTK, TK and HDG up, and in the middle on row 20 north up and in OBS mode in every orientation, where the map
  stays turned (`isAircraftLow`, `aircraftPixel`; the trainer, 2027-01-01, #738; in the hidden OBS mode without an active
  waypoint as in Leg mode, `isObsCourseFlown`), R NM 29 pixels low and 20 in the middle (`pixelsPerRange`),
  the same both ways, and `nav4Projection`, which sets the SDK's `MapProjection` so. `redraw(state)` computes the grid
  and changes no DOM; `paint()` paints it in the display tick when it changed or the canvas is new, through
  `controls/map/DotPainter.ts`, which copies one pre-drawn dot (a circle of `DOT_DIAMETER` in `LIT_COLOR`, the
  font's) onto each lit pixel with `drawImage` (font.md, "The NAV 4 map"). It draws, each later thing cutting the earlier
  with its dark outline: the SUA outlines (`controls/map/SuaOutline.ts`: an area's sectors filled into a mask, each
  edge visiting only the rows it crosses, since a whole area can have thousands of edges (#699), its border plotted, so that the borders between sectors and the map's edges do not show; at ranges up to 160 NM, 3-43),
  the legs (every leg of FPL 0 in Leg mode, the flown ones too, up to the missed approach point; during a Direct To
  the line from where it was made and, for a target in FPL 0, the legs after it up to the MAP; below, "An approach"),
  the nine nearest airports and VORs of `props.nearestLists` (a plan
  waypoint or the Direct To's target left out, rulings 8 and 9 of the session), FPL 0's waypoints in plan order, each
  once, and an off-plan target, then the aircraft (the diamond, the airplane in TK and HDG up), and last the boxes of
  the text (`shiftedCellsBox`). Every symbol but the aircraft has its ident as a label at the corner away from the
  aircraft. A subclass of the core's context, `Nav4PixelContext`, centers a symbol on its lit rows (the table's pictures
  are 9 rows high). The SUA layer (`memory.nav4.sua`, off at every power-on), the VOR and APT layers (settings
  `nav4Vor`, `nav4Apt`) and the declutter are the state the page hands over (`Nav4MapState`). Nothing is drawn without a
  fix.
- **The redraw:** every fourth display tick (`REDRAW_TICKS`, once per calculation tick, at most a second behind the
  engine) and in the next display tick after an input that changes the map (`mapChanged`).
- **The scan** (3-44): the pull turns the cursor off, closes the menu and shows the active waypoint in the scan field;
  the pulled knob steps through FPL 0, wrapping, with an off-plan Direct To target between the last and the first;
  the push removes it. The field shows an approach waypoint of FPL 0 with its suffix (`D020Ui`, `MA12m`), while the
  map's labels stay bare. `shownWaypoint()` and `shownFplIdx()` give the field's waypoint with its index, so that D->
  flies that copy (#493); with the knob pushed in they give null, and the Direct To page's rule for the active waypoint
  applies, with the first waypoint of the missed approach past the MAP (#653). **`MOVE?`** (design of session 19b, section
  6.2): CLR with the field shown and the cursor off on a movable arc entry of FPL 0 shows ` MOVE?` in cells 17 to 22
  (cell 17 blank), the text flashing over its lit underline, and the Ent prompt (`isEnterAccepted`), or `No` / `Intcpt`
  at once when the aircraft is not in motion (`canMoveArcEntry`, as on FPL 0); CLR on any other waypoint, the other
  fixes of an arc included (#603), toggles the declutter as before. The question holds the leg
  (`pendingMove`), so that the leg's going ends it; ENT calls the core's `moveArcEntry`, and on `moved` the field
  follows
  the leg's new fix. A second CLR, an inner click (which steps nothing), the knob pushed in and a new scan end it; CRSR does
  nothing while the knob is pulled (#731).
  A field whose waypoint FPL 0 no longer holds at its
  index falls back to the active waypoint at once. `shownAgain()` puts the field back on the active waypoint when the
  Direct To page closes over NAV 4. A pull or a push that NAV 4 was not told of is made up for when it shows again, in the
  display tick and before D-> takes the default (`followKnob`, #653, #721).
- **OBS mode** (3-41; the trainer, 2026-12-08; design of session 13, section 7.3): `drawLines` draws only the OBS line
  (`drawObsLine`) and no leg of FPL 0; FPL 0's waypoints and the layers stay. The line is the engine's laid leg, the
  great circle from its synthetic from waypoint through the active waypoint, extended both ways by
  `GeoCircle.offsetDistanceAlong` by the aircraft's distance from the waypoint plus three ranges, at most 3000 NM each
  way (a call), over reused geo objects; nothing with nothing active (the hidden OBS mode). Row 3
  (`Nav4Row3Field.followMode`) skips the DTK in OBS mode, CLR cycling the groundspeed, the ETE and the cross-track, and
  a choice on the DTK turns to the groundspeed, the setting `nav4Row3` with it, whenever NAV 4 sees OBS mode: built in
  it, at its render, in each display tick and before CLR. In Leg mode the DTK's three digits flash while the read
  course is more than 10 degrees off it (`isDtkFlashing`, as NAV 1), not while the cursor is on row 3, where the field
  keeps the data field's look. CRSR in OBS mode lands on the course, then row 3, `Menu?` and the range.
- **An approach** (5-13 to 5-25; the trainer, 2026-12-11, with its report
  `docs/kln89-trainer-data/2026-12-11/report-session-19b.md` and its follow-up; design of session 19b, section 7). The
  labels are bare idents (`D025U`, `HENNI`, `MA12`, `AUW`). `drawLines` stops at the first leg whose from waypoint is
  the missed approach point (`fixType` MAP), before and after the MAP is passed, so nothing is drawn after a Direct To
  past it either; the missed approach's waypoints keep their squares and labels. A Direct To to a waypoint of FPL 0
  draws its line and the legs from its target up to the MAP; a Direct To to the MAP its line alone (a call: the trainer
  once drew none). **An arc leg** (`drawLeg`, the leg into an entry with `arcData` to its end fix) is the core's
  `drawArc`: solid from the entry on the circle (`entryPoint`, since a published start fix can lie slightly off it,
  #603) to `endPoint`, and dashed from the published start `beginPoint` back to the entry when the two differ, in the
  core's dash pattern (3 lit, 3 dark; the trainer's dashes followed no rule found); the published start then has no
  symbol. A Direct To to the entry draws the arc leg with its dashed part (ruling R5 of session
  19b). The `CoordinateMapDrawContext` takes the resample distance of an arc from the projection's range when it is
  built, so `redraw` builds it again whenever `projection.getRange()` changed (`linesProjectionRange`); built once, at
  the range of the constructor, it drew every arc as its chord. **`ARC` and the forced DTK** (5-25 steps 9 and 10):
  `shownArc(props)` of `data/ArcRadial.ts` names the arc while, in Leg mode, the active waypoint is the arc's end fix or
  the FPL 0 waypoint right after it, reached by the plan or by a Direct To to that copy, or the arc's entry with the
  aircraft within 30 NM of the arc's whole circle (a call; with two arcs in a row the arc whose end fix is active first,
  then the entry of the next, then the arc two legs back); null off the plan and in OBS mode. While it names one and
  `isMapDrawn(props, orientation)` holds (a fix and a direction up), `Nav4Page.mapState` hands the arc to the map,
  whose `Nav4MapState.arcLabel` draws `ARC` after the text boxes in the label font (`Nav4PixelContext.drawFixedLabel`,
  map columns 70 to 81, rows 33 to 37, its box dark), and the page shows the radial in cells 19 to 22 of the shifted
  row 3 (`arcRadialText`: the bearing from `arc.vor` to the aircraft, magnetic by `props.magvar.referenceMagvar`, the
  VOR's published variation, as the entry's name takes it, three digits by `roundBearing`, `000` at north, #263, and the
  degree sign; `---` without a fix or on the VOR), computed in each redraw and hidden at once while the scan field
  shows. Row 3 (`Nav4Row3Field.followMode`) selects the DTK, the setting with it, while `shownArc` names an arc, whether
  the map draws or not; CLR and the inner knob do nothing then, and the field stays on the DTK afterwards (the trainer,
  one run). The DTK flashes by the 10-degree rule as before.

**The CAL pages** (4-21 to 4-30; the trainer, 2026-12-09, with its report
`docs/kln89-trainer-data/2026-12-09/report-session-15-cal.md` of the repository root; design of session 15). One class
per slot, the page bar and the page id `CAL n` with the cursor off, the mode field's stop on each, CRSR on the first own
field; nothing on them changes navigation, a plan, ALT 1's barometer or the active waypoint. The class comments have
the cells. Their numbers are `StepField`s that act at once and wrap both ways, ENT doing nothing on them (#354); every
value with a unit takes it from SET 8, a speed field through the helpers of Core 10, and every result is computed
from the value shown.

- **`pages/CalTripPage.tsx`:** the abstract `TripPage` over `props.trip` (Core 17) and its two slots `Cal1Page` and
  `Cal2Page`, which show one set. Row 0 is `>Wpt  Fr>` and the From field, or `>Fpl:`, the plan number and the plan's
  first waypoint; `Wpt`/`Fpl` is a `ClrToggleField` (UI 8). Fr and To are `WaypointEditor`s over all types with the
  approval, the Duplicate Waypoint page and `'creation'`; their `clearClosed` toggles `P.Pos`, their `empty` shows
  `P.Pos` or `_____`, and the approval's ENT moves the cursor to the page's next field. In Fpl mode Fr and To are no
  stops and in Wpt mode the plan number is none. CAL 1 shows the bearing, the distance, the ESA and the groundspeed
  with the ETE; CAL 2 the groundspeed with To, `FF:` and `Res:` (000 to 999, no unit, 4-23) and `Fuel Req`. The
  cursor: on CAL 1 `Leg`, the mode, Fr, To, GS (Fpl: the plan number, GS); on CAL 2 in reading order `Leg`, the mode,
  Fr, GS, To, FF, Res (Fpl: the plan number, GS, FF, Res). `destroy()` cancels an open entry.
- **`pages/Cal3Page.tsx`** (`Cal3Page`): `Time`, the system zone as SET 2's `ZoneSelect` and the clock as NAV 3's;
  `Alarm at:` with two `StepField`s (the hours, the minutes) and `in:` with two (the hour, the minutes) over
  `props.calTimers` (Core 17), `----` and `-:--` without an alarm; `Elapsed` a `ClrField`, `h:mm` right-aligned and
  into cell 17 from 10:00. CLR and ENT do nothing on the alarm.
- **`pages/CalAirPages.tsx`** (`Cal4Page`, `Cal5Page`, `Cal6Page`; 4-26 to 4-28): CAL 4's `Ind:` (100 ft a click,
  -9900 to 99900, the sign in the first of five cells) and `Baro:` (`cal4Baro`, stepped by `stepBaro` as ALT 1's), and
  `Prs` from the core's `indicatedAlt2PressureAlt` to the nearest 100 ft, which its display tick writes into `calPrs`;
  CAL 5's `Prs:` (`calPrs`, CAL 4's step and range), `Temp:` as a sign cell (`0`/`-`) and a magnitude 00 to 99, and
  `Den`, the core's density altitude to the nearest 100 ft, a value of six characters cut to its first five (`-1130`);
  CAL 6's `CAS:`, the same `Prs:` and `Temp:`, and `TAS`, `mach2Tas(cas2Mach(cas, prs), temp, 0)` truncated in the
  unit shown, `---` above 999, which its display tick writes into `cal7Tas` unless dashed. In meters Ind and Prs step
  10 m and store the feet of the meters shown, and Prs and Den are computed in feet, rounded to 100 ft and converted
  to the nearest 10 m.
- **`pages/Cal7Page.tsx`** (`Cal7Page`; 4-28, 4-29): `TAS:` (`cal7Tas`) and `Hdg:` (`cal7Heading`, magnetic, 000 to
  359), and in each display tick the core's `calculateWindspeed` and `calculateWindDirection` from the true heading
  (`props.magvar` at the present position), the TAS shown, the GPS groundspeed and the GPS true track, the heading
  taken as the track below 2 kt (3-35): `Headwind` or `Tailwind` as the groundspeed less the TAS (the trainer), and
  the direction with `°True` and the speed, rounded, `---` above 999, dashed without a fix. While a heading input
  arrives (`indicator.isHeadingAvailable()`) line 2 is blank and no stop, and the wind takes the input's heading in
  place of the entered one (4-29, #458), following the input from tick to tick as it comes and goes; a cursor on
  `Hdg:` when the heading comes moves off it.
- **`pages/Cal8Page.tsx`** (`Cal8Page`; 4-29, 4-30): the waypoint, a `WaypointEditor` with the approval and
  `'creation'`, else the destination (`getDestination()`, read live); an entered user waypoint deleted leaves `_____`
  and `Never` (#543 of the KLN 90B). The date a `DateEditor` applied at ENT, and the zone a `ZoneSelect` over CAL 8's
  own zone (UI 8), both in `memory.cal`, set at the first view after a power-on to today in the system zone and the
  system zone. `SUNRISE` and `SUNSET` from the core's `Sun.ts` for the calendar date, shown in the zone, truncated to
  the minute: one sun per date, computed at 03:15 UTC of the date whatever the longitude, and each time stamped on the
  date in the zone the date is given in (the trainer, 2026-12-13, #581);
  `Never` where the sun does not rise or set and without a waypoint. A zone change never moves the date (#390 of the
  KLN 90B).

**The SET and OTH pages of session 16** (the trainer, 2026-12-09, with its report
`docs/kln89-trainer-data/2026-12-09/report-session-16-oth.md` of the repository root; design of session 16, sections 6
to 14). One class per slot, each with the mode field's stop; the class comments have the cells.

- **`Set3Page`** (2-5 to 2-8, figures 2-2 to 2-4; the trainer for the cells of the first screen): three screens on
  one page. `Update DB on` / `ground only`, `Key` with the guide's own key `E507FB92`, and the prompt `Update pub DB?`;
  ENT on it gives `Estimated load` / `time:      5 min` and the prompt `Approve?`; ENT on that gives `Data Loader` /
  `Not Ready` (2-8) centered in rows 1 and 2 with the cursor off. CLR steps back one screen with the cursor on the
  prompt reached, and on the first screen turns the cursor off. Nothing is erased and navigation goes on: the load never
  starts. The page starts on its first screen each time it is shown.
- **`Set10Page`** (3-67, 3-68, figures 3-198 and 3-199): ` BUS MONITOR`, `Bus Volt` with `props.busMonitor.voltage` to
  a tenth in the trainer's format (`formatVolts`), `Alert Volt` with a `KnobSelect` of `OFF` and the configured voltage over
  `busAlertEnabled`, toggled at once, and `Alert Delay` with the configured seconds only while the alert is on. The
  voltage and the delay are the configuration's (MNT 4), not editable here. With an emergency battery it has a second screen,
  ` EMERGENCY BAT` / ` Use At 10.2 V`, without a field of its own (the trainer, 2026-12-31, #711).
- **`Set11Page`** (3-9, figures 3-25 and 3-26): `MIN DISPLAY` / `BRIGHTNESS ADJ` and the step of `minBrightness` in a
  `StepField`, 0 to 9 without wrapping, at once, ` Default` beside the factory step 4. The `BrightnessManager` reads
  the setting (Core 18).
- **`Oth6Page`** (figure 3-196 of Rev 4): ` SW REVISION`, ` Host ` with `hostVersion(VERSION)` (the dots as dashes,
  zeros in front to ten characters), ` Rcvr 01621-0001` (the figure's number, a constant until the failure system can
  dash it), and ` DB ` with `dbNumber`: `23-088` (a fictional worldwide class and region) and the core's
  `Database.cycleIdent`, `----` for an unknown cycle. No field.
- **The fuel pages** (`pages/FuelPages.tsx`, `FUEL_PAGES`; 4-41 to 4-44, figures 4-131 to 4-138): every value from
  `props.fuelComputer` in the fuel computer's unit, with the unit label where the figures show it (the trainer's was
  blank, having no unit configured); the arithmetic is `data/FuelPlanning.ts` (fuel required, landing and extra fuel,
  endurance, range, efficiency, with their dashes, negatives and widths). The destination is NAV 3's
  (`getDestination()`, with the active arrow in cell 0 only while it is the active waypoint; it does not flash during
  the waypoint alert, a call), the time to it `eteToDest`; a groundspeed counts above the engine's 2 kt of an ETE with
  a fix, and a flow of 0 or less is none. `Oth7Page` has two screens, `OTH+7` on both, turning back into it landing
  on screen 2: the fuel on board (a field only with `FOBTransmitted` false, `Fuel OB:` with its colon, through
  `enterFob`), `Fuel Req` and `Ldg Fuel OB`; then `Fuel Reserv:` (the setting `fuelReserve`) and `Extra Fuel`. Both
  fields step by one from the value shown, 0 to 9999, wrapping, at once; CLR and ENT do nothing (the trainer).
  `Oth8Page`: the same reserve, `Endurance` (`H:MM`, `0:00` for a reserve above the fuel on board), `Range` in the
  distance unit of SET 8 and the efficiency `NM/` and the fuel unit. `Oth9Page` and `Oth10Page` (over `TotalsPage`):
  the fuel flow per hour and the fuel used, each engine and the total for a twin (`numberOfEngines` 2), the total alone
  in row 3 otherwise; OTH 10 dashed without `FuelUsedTransmitted`.
- **The air data pages** (`pages/AirdataPages.tsx`, `Airdata1Page` and `Airdata2Page` over `AirdataPage`; 4-45, 4-46,
  figures 4-139 to 4-141): four rows of text set in the display tick from `props.airdata`, no field; the page number
  from the configuration (OTH 11 and 12 with a fuel computer, 7 and 8 without). The first has `TAS` in the speed unit
  of SET 8 and `Mach`, and while a heading arrives `Headwind` or `Tailwind` (the groundspeed less the TAS, as CAL 7)
  and `Wind` with the true direction and the speed from the core's `Wind.ts` with the input's heading made true;
  without a heading rows 2 and 3 are blank, without a fix the wind is dashed. The second has `SAT` and `TAT` and
  `Prs` and `Den`, the density altitude of the core's arithmetic, both to the nearest 100 ft (CAL 5's `resultValue`),
  or in meters the unrounded feet converted to the nearest 10 m (the KLN 89 trainer, 2026-12-29). A value that does
  not fit or is missing is dashed over its cells.

## UI 10. The waypoint pages and ident entry

The design of session 4 (`docs/superpowers/specs/2026-12-05-session-4-waypoints-design.md`, sections 7 and 8) has
every layout with its cells; the trainer's readings are in [the trainer record](../../docs/kln89-trainer-record.md).

**The pages.** `pages/WaypointPage.tsx` is the base of APT 1 to 6, of VOR, NDB and INT 1 and 2 and of USR 0 to 3
(3-45 to 3-57), like the KLN 90B's. A page can be built over a state of its own (`own`) in place of the type's, as the
pushed creation does (below).
`VorPage`, `NdbPage`, `IntPage` and `UsrPage` are abstract classes of a type (its scan list, its state, its last-waypoint
setting, its selector), and each slot is a class of its own over them (`Vor1Page`, `Vor2Page` and so on), because the
tree finds a slot by its class (UI 2). `pages/WaypointRows.ts` has the name and the position rows that page 1 of each
type shares.

- **The state** is the type's `WaypointPageState` in the volatile memory (Core 6), so both pages of a type and a later
  visit show the same waypoint. A page changes it only through `changeFacility(facility, ident)`: a waypoint becomes the
  state's, the scan list's position (`sync`) and the type's last waypoint, saved as a V2 ICAO by the core's
  `SavedWaypoint` (`lastVor`, `lastNdb`, `lastInt`); a typed ident without a match keeps the waypoint before it as
  `lastMatch`, where the scan starts (#202) and which a step without a neighbor shows (#642). Leaving the page with an ident without a match brings back the last
  waypoint the page showed (the trainer), also when the page left was entered after a page turn: the page takes
  what it shows as that waypoint at every display tick, because the page tree builds the next page before the page
  left gives its waypoint back (a bug of session 4, fixed in session 5). A page put over it by NRST, MSG, D-> or ALT brings the
  same waypoint back at the key (`covered`, through `changeFacility`; the trainer, 2026-12-31, #715), with its nearest state as
  leaving does (`giveBack`); the page, the cursor and its cell stay, D-> offers the waypoint, and a key on the message page acts
  on it. A page that has shown no waypoint keeps the ident. OBS covers nothing.
- **The first waypoint after a power-on.** `data/LastWaypoints.ts` loads each type's last waypoint at every power-on,
  after the memory reset, into the type's state (the maintainer's sim check of 2026-12-07: a page that loaded it only
  when first shown showed dashes for about a second, after every power cycle): the saved last waypoint when it loads
  and is one of the type's (`WAYPOINT_KINDS`, whose rules the page idents of APT and VOR share), else the scan list's
  first entry once the list has answered (the lists are built at every power-on in the background, Core 11), else
  nothing. An answer fills the state only while the state is fresh and the power-on that asked is current: a change
  of the pilot's, a power-off or a later power-on drops it. Once the list has answered, the scan is synced to the
  waypoint the state shows then, because the list's build undoes an earlier sync. A start with the engine running
  waits for the saved waypoints (Core boot, step 11); by the knob the start-up pages cover the load. The loads start
  one microtask after the call, after the power event's other handlers, as the KLN 90B's
  `VolatileMemory.afterPowerEvent`: the repository answers a lookup at once, so a saved temporary waypoint that the
  power event deletes (Core 19) would otherwise come back on the USR pages. **The page's
  fallback:** a page shown while its type's state is still fresh shows a blank ident and the dashes, and the scan does
  nothing; once the type's list has its first entry the page's display tick loads the waypoint by the same rule
  (`restoreSavedWaypoint`, `loadListEntry`), once per page instance. An empty list leaves the dashes.
- **The scan** with the cursor off (`scanLeft`/`scanRight`) steps the list from the waypoint shown, or from
  `lastMatch`, and stops at both ends; in front of the list's first entry lies the type's nearest list (UI 12). It
  has the KLN 90B's `ScanHandler` with its speed-up, but takes every event: a
  step starts where the one before it arrives, and only the latest step's waypoint shows. With the cursor on an ident
  cell the pulled knob scans within the idents that share the cells before the cursor (`getNextWithPrefix`, step by
  step at the speed-up's count, stopping at the group's end); on the first cell that is the whole list. An ident without a
  match scans within the cells of the last match, not the typed ones (the trainer, 2026-12-31, #642). With the
  cursor on another field the page returns false and the turn acts as the pushed knob (UI 2).
- **Late answers.** A click, a scan step and the load of the first waypoint each count their requests, so that an
  answer a later input or leaving the page has made stale changes nothing; `destroy()` cancels them all, also at a
  power-off. `covered()` cancels them too (`dropAnswers`), and the page loads the first waypoint anew once it shows again: the
  waypoint before the click stays, where the trainer, which answers at once, would show the click's (a call). An answer that came under
  another page could otherwise swap a USR page and so close the page over it.
- **The bearing line** (`controls/BearingField.tsx`, VOR 2, NDB 2, INT 1): `>`, the bearing, the degree sign and `To`
  or `Fr` as one cursor stop, CLR toggling them (3-17), and the distance in the unit of SET 8 outside it. `To` is the
  magnetic bearing by the variation at the present position, `Fr` the magnetic radial from the waypoint by its
  reference variation (Core 11). The choice is the type's in `memory.bearingTo`. Without a fix or a waypoint the line
  is dashes. A waypoint at the present position shows the bearing 0 (`>  0°To  0.0nm`; the trainer, 2026-12-05,
  after `Present Pos?`), on every waypoint page.
- **INT 2's reference** is the nearest VOR to the intersection (`props.nearestVor`), searched whenever the intersection
  changes, whoever changed it; dashes until it answers or without a VOR. `Ref` is also an untyped ident field (below)
  with the approval: an approved waypoint of any type replaces the automatic reference while the page instance lives
  (an approval pushed over it keeps it), and a late answer of the nearest VOR does not overwrite it. A change of the
  intersection, of the sub-page or of the page type forgets it. `Rad` is the magnetic radial by the reference's
  variation, `Dis` the distance; both are dashes while the entry is open. An intersection on its reference has no
  radial, which shows `---.-°` (`formatRadial`). An intersection given back by INT 1 left on an ident without a match
  changes the state without `changeFacility`; the page's tick searches its reference then (`searchedFacility`). An
  ident no waypoint has opens the creation of a user waypoint (below).

**The airport pages** (`pages/AptPage.tsx`, 3-45 to 3-51; the design of session 5,
`docs/superpowers/specs/2026-12-05-session-5-airports-design.md`, section 6, has every layout with its cells):

- `AptPage` is the abstract base over `WaypointPage` (the state `memory.aptPage`, `bearingTo.apt`, the setting
  `lastApt`, the airport scan list), with one class per slot, `Apt1Page` to `Apt6Page`. The page ident is
  `controls/selects/AirportSelector.tsx`: four cells, the airports of the database only. `pages/AirportRows.ts` has
  the rows that need no page: the environment, the zone, the approaches, the runways and the frequencies.
- APT 1: the elevation (to 10 ft, or in meters those tens of feet converted and rounded to 1 m, the KLN 89 trainer,
  2026-12-29; the feet are rounded to the whole foot first, because the sim gives meters), the name
  shortened by the core's `AirportNameFormatter` (3-26), the city, the state or country (`countryOf`) and
  `HELIPORT`, `MILITARY` or `PRIVATE`. APT 2: the position and the bearing line (`BearingField`). APT 3: the
  environment from `getAirspacesAt` at the airport (`CL B`, `CL C`, `TMA`, `CTA`; a TMA or CTA told by its name
  before its class), the zone from two `TimezoneService` calls (now and the longest day of the hemisphere), a blank
  fuel row, and the approach row; a counter drops the answers of an airport no longer shown.
- `AptListPage`, the base of APT 4 and APT 5, fills sub-pages from the airport's list: it sets `numPages` in its
  display tick, as OTH 2 does, and a new airport starts at the first sub-page; entered backwards from the page
  after it, it shows the last sub-page, also when the airport arrives only at the next draw (`lastForNextAirport`).
  APT 4: every runway, longest first, two to a sub-page, the small `t` for a runway numbered by true heading by the
  core's `isTrueHeadingRunway` with the model's variation at the runway, `*No Runway Data` without one. APT 5: the
  comm frequencies in the sim's order, three to a sub-page, the ILS frequencies left out.
- APT 6: `[Remarks]` without a remark, else the three lines; with the cursor each line is a `RemarkEditor`. ENT
  stores the line at once through `props.remarks` and moves to the next line (line 3 keeps the cursor); a full store
  refuses a new airport's line with `Remrks` / `Full` in the scratchpad; an open line is dropped unsaved when the
  airport changes under it.
- Without an airport (a typed ident without a match, or before the list answered) APT 1 to 3 show dashes and APT 4
  to 6 `No Matching` / `Waypoint` on one sub-page, whose page id has no `+`.

**APT 8 and the steps of an approach's selection** (3-52, 5-1, 5-5 to 5-10; the trainer, 2026-12-10, with its report
`docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md`, which has every screen with its cells; design of
session 18, sections 6 and 7; the class comments have the cells and the keys):

- **`pages/Apt8Page.tsx`** (slot APT 8, over `AptPage`; only on a unit approved for approaches, UI 2): row 0 the
  arrow, the ident (cells 8 to 11), the rank and `IAP` in cells 18 to 20, on ACT 8 the ACT row with `A`; rows 1 to 3
  the approaches the core's `SidStar.isApproachRecognized` keeps, those to a runway first, then the circling ones,
  each part alphabetical by `approachListName` (ruling R6 of session 18), the number in cell 8 and the name from cell
  10. An airport without one shows `No Approach` / `In Data Base` / `For This Airport` and the list is no stop; an
  ident without a match `No Matching` / `Waypoint`, as APT 4. CRSR puts the cursor on the first approach (its start
  field) and shows `D Base` / `Expire` in the scratchpad while `database.isAiracCurrent()` is false (5-1), blocking
  nothing. The outer knob moves through the approaches and stops on the last; counter-clockwise from the first it goes
  through the ident's cells, last to first, to `Leg`, on ACT 8 straight to `Leg` (#546). The inner knob and CLR do
  nothing on the list. `showForChange(props, airport, procedureName)` serves FPL 0's `CHANGE APPR?`: a new APT 8 of
  the airport as the type's waypoint, the cursor on the loaded approach, without `D Base`, shown by
  `MainPage.setPage`.
- **`controls/PinnedList.tsx`**, the list of APT 8, the IAF list and the preview: a field with one stop per entry over
  the rows it has, the last entry pinned on the last row and the others scrolling above it; on the last entry the rows
  above show the entries right before it. Each row is three elements (the lead, the entry's cells under the cursor,
  the rest). Its options say whether the outer knob leaves it at either end (`passesBefore`, `passesAfter`), where the
  cursor comes onto it (`entersAt`), what ENT does and the cursor's look, which on all three keeps the underline lit
  on the dark tick (a call). It holds the knobs while it has the cursor (`isEntered`).
- **`pages/ApproachSteps.tsx`:** ENT on an approach calls `startApproachSteps`, which pushes the steps on the page stack
  over APT 8 or ACT 8, each a page of `ApproachStepPage` under the page id beneath (`APT 8`, `ACT 8`); since session 20
  `ApproachStepPage` holds only its header row and the selection, over the abstract `pages/ProcedureStepPage.tsx`,
  which the SID's and STAR's steps share (CLR, CRSR, no mode stop, `stillShown`):
  `ApproachIafPage`, the IAF list (`IAF` in cell 9 of row 1), for an approach of two transitions or more;
  `ApproachPreviewPage`, the approach converted from the chosen IAF (`props.sidstar.getKLNApproachLegList`, awaited once
  per ENT; an answer is dropped when the page it started on no longer shows, `stillShown`), its waypoints with their
  suffixes, the last pinned, and `ADD TO FPL 0?` with the cursor on it; and `ApproachReplacePage` (`Replace Existing` /
  `Approach` / `APPROVE?`) when FPL 0 holds an approach. The step pages hold the selection, so a page change drops it.
  CLR pops a step, the choice kept on the page beneath; CRSR turns the cursor off, and the knobs then pop the step and
  act on the page beneath (MainPage's rule); no mode stop. `loadSelectedApproach` plans the load and hands it to
  `loadOrAskRoom` of `pages/ProcedureMakeRoomPage.tsx`, which a SID's or STAR's load shares: null shows `Fpl Is` /
  ` Full ` and the page stays; a load that needs room pushes `ApproachMakeRoomPage`, whose ENT plans again on the plan
  of that moment (#222): `Fpl Is Full` when it cannot make room any more, the question again with the new count when the
  count changed (R7), the load when none has to go (R7b), else the load; its CLR shows FPL 0 with nothing loaded. A
  load closes every pushed page and shows FPL 0 with the cursor off (`MainPage.showFirstPage('FPL')`), from ACT 8 too.
- **`data/ApproachLoad.ts`** (design section 7): `planApproachLoad(fpl0, active, airport, legs)` decides and changes
  nothing. The indices count in FPL 0 without its old approach. The approach goes in front of the last occurrence of
  its airport (the core's `procedureAirportIndex`, #480), else at the end, and the airport is never added (#536). The
  en route waypoint right before that place that is the approach's first waypoint (the same ICAO) is the adjacent
  duplicate, deleted also when it is active: the core's rules then move a Direct To to the approach's copy (#544) and
  activate the nearest leg (#551). **The room is decided first** (`roomForLoad` of `data/ProcedureLoad.ts`, #739; the
  trainer, 2027-01-01): the approach's legs count toward the 35 of FPL 0 only, and the first en route waypoints go
  (the core's `nextLegToMakeRoom`), never one of another procedure, the approach's airport as any other, and without
  another copy of it the approach goes to the end; null for `Fpl Is Full` when one that must go is in use. The place,
  the duplicate (which frees no room, and may be the target of a Direct To) and `redundant` (`isRedundant`) are judged
  on what the room leaves. `loadApproach` makes the load one batch of FPL 0
  (`removeProcedure(APP)`, the room, the duplicate, the approach's legs), finished in a `finally` so that FPL 0
  goes on publishing after an error, and then posts the one-time messages `XXXXX Deleted` / `From FPL 0` (the ident
  cut and padded to five cells, the program's `%-5.5s`) and `Redundant WPTs In FPL` / `Edit Enroute WPTs` / `As
  Necessary` (B-1, B-5). No message names the waypoints the room took (the trainer). The adjacent duplicate, the
  messages and the bus event `procedureLoaded` are helpers of `data/ProcedureLoad.ts` (`adjacentDuplicate`,
  `postLoadMessages`, `publishProcedureLoaded`), which the SID's and STAR's load shares (below).
- **`pages/ApproachMakeRoomPage.tsx`**, over the abstract `pages/ProcedureMakeRoomPage.tsx` over `MakeRoomQuestionPage`
  (UI 9): ` Delete 1 Wpt` or `Delete n Wpts`, `to Make Room`, `in Flight Plan` and the prompt `CONTINUE?`, the program's
  texts in the trainer's cells, the rows in the base, which `SidStarMakeRoomPage` shares.

**APT 7 and the steps of a SID's or STAR's selection** (3-51, 5-29 to 5-34; the trainer, 2026-12-11, with its report
`docs/kln89-trainer-data/2026-12-11/report-session-20-star.md`, which has every screen with its cells; design of
session 20, sections 5 to 7; the class comments have the cells and the keys). The trainer's data base has no SID, so a
SID's screens are the STAR's layout with the program's texts, calls of the design.

- **`pages/Apt7Page.tsx`** (slot APT 7, over `AptPage`, on every approval; design section 5): one screen per type the
  airport has, the SID screen first (a call), both with the page id `APT+7` and walked by the pushed inner knob as OTH
  7's (`numPages`), one type alone `APT 7`; a new airport opens on its first screen. Row 0 the arrow, the ident, the
  rank and `SID` or `STAR` in cells 18 to 21; rows 1 to 3 a `PinnedList` of the screen's procedures that the core's
  `SidStar.isProcedureRecognized` keeps, alphabetical by name (a call), the number in cells 7 and 8 and the name in six
  cells from 10. An airport without one shows `No SID/STAR` / `In Data Base` / `For This Airport` and the list is no
  stop; an ident without a match `No Matching` / `Waypoint`. CRSR, `D Base` / `Expire`, the outer knob and the inner
  knob and CLR on the list are APT 8's. **ACT 7** is the same page with the ACT row and `SID` or `STAR` in cells 18 to
  21, an element of its own updated each tick, so that the STAR screen of `ACT+7` does not keep `SID` (ruling R4 of
  session 20). `showForChange(props, airport, procedureName, type)` serves FPL 0's `CHANGE SID?` and `CHANGE STAR?`:
  the airport as the type's waypoint on the screen of the type, the cursor on the loaded procedure, no `D Base`.
- **`pages/SidStarSteps.tsx`:** ENT on a procedure calls `startSidStarSteps` with the screen's type, which pushes the
  steps over APT 7 or ACT 7, each a page of the abstract `SidStarStepPage` (`pages/SidStarStepPage.ts`, over
  `ProcedureStepPage`, row 0 the selection header `TRUDO1-STAR KMKE`) under the page id beneath, in each type's order
  (5-29 to 5-32): a SID's runway list, then its transitions, then the preview; a STAR's transitions, then its runways,
  then the preview. `SidStarRunwayPage` lists the core's `getRunwayChoices` (`RW01B` for parallels whose legs are the
  same, KLN 90B 6-22), `SidStarTransitionPage` the transitions (a SID's those recognized with the runway chosen, a
  STAR's those recognized with any), both `PinnedList`s with `Runway` or `Trans` in cell 8 of row 1, the number
  right-aligned to cell 15 and the entry from 17; a step with one choice or none is skipped (#409).
  `SidStarPreviewPage` shows the legs `props.sidstar.getKLNProcedureLegList` converts, once per ENT, its answer dropped
  when the page it started on no longer shows (on APT 7 also when the airport or the screen changed meanwhile);
  `Waypts` in cell 8, the last waypoint pinned and `ADD TO FPL 0?` from cell 9.
  CLR steps back with the choice kept; the procedure opened again starts at the first entry.
- **`pages/SidStarQuestions.tsx`:** ENT on `ADD TO FPL 0?` calls `addSidStar` (no legs, no change: ruling R2 of
  session 20). The questions, each a page class of its own over the abstract `SidStarQuestionPage` (`APPROVE?` in cells
  11 to 18), come in this order (design section 6.5; the order of the first two a call): `SidStarReplacePage`
  (`Replace Existing` / `STAR` or `SID`), while FPL 0 holds a procedure of the type, also the same one with the same
  runway; then, the load planned, `Fpl Is` / ` Full ` when no room can be made, before any further question (ruling
  R6); `SidStarAirportPage` (`Add STAR And` or `Add SID  And` / `Airport to Fpl 0`), while the plan holds neither the
  airport nor, for a STAR, an approach to it, also on an empty FPL 0; and `SidStarMakeRoomPage` through
  `loadOrAskRoom`, judged on the plan without the old procedure and with the airport. Each question plans again at its
  ENT; CLR returns to the preview. The load closes every pushed page and shows FPL 0 with the cursor off, from ACT 7
  too.
- **`data/ProcedureLoad.ts`** (design section 7): `planSidStarLoad` decides and changes nothing; `loadSidStar` makes it
  one batch of FPL 0, finished in a `finally` (the old procedure of the type with its inserted waypoints, the adjacent
  duplicate, the front legs, the procedure, the airport), then posts the approach's messages and publishes
  `procedureLoaded`. **Where it goes** (`placeSidStar`): a STAR in front of the last occurrence of its airport (#480,
  the core's `procedureAirportIndex`), stepped back over an approach to that airport standing there; else in front of
  the first leg of an approach to its airport, **the approach standing for the airport** (no question, the airport not
  added: the trainer, G1, where the KLN 90B asks); else, after the airport question, at the end with the airport after
  it. An approach to another airport does not stand for the STAR's (a call). A SID goes right after the first
  occurrence of its airport, else, after the question, the airport and the SID at the start of FPL 0 (a call). The
  adjacent duplicate is the en route waypoint right in front of the place that is the procedure's first waypoint
  (`XXXXX Deleted` / `From FPL 0`; never for a SID, whose waypoint in front is its airport); any other en route copy
  stays with `Redundant WPTs In FPL`. The room, decided first as the approach's (`roomForLoad`, #739): the procedure's
  legs count toward the 35 only, an added airport toward both. The airport may be among the waypoints that go: a SID then
  goes behind the next copy of it, and without one the airport question comes and the airport goes back in with the SID at
  the start, which takes one more waypoint (the trainer, 2027-01-01).
- **The bus event `procedureLoaded`** (`ProcedureLoadEvents`, replacing session 19a's `approachLoaded`) is published by
  every load, an approach's or a SID's or STAR's; `data/CourseMessage.ts` arms the course message on it while a pilot's
  Direct To is active (UI 13).

**The user waypoint pages** (`pages/UsrPage.tsx`, 3-56, 3-57, 4-30 to 4-35; the design of session 6,
`docs/superpowers/specs/2026-12-05-session-6-user-waypoints-design.md`, section 6, has every layout with its cells):

- `UsrPage` is the abstract base over `WaypointPage` (the state `memory.usrPage`, `bearingTo.usr`, the setting
  `lastUsr`, the user waypoint scan list), with `Usr1Page` to `Usr3Page` in the slots and `Usr0Page` outside them. The
  page ident is `controls/selects/UserSelector.tsx`: five cells, the user waypoints only.
- **The swap** (design, sections 6.1 and 6.6). An ident without a match while no creation runs shows USR 0 in place of
  USR 1, 2 or 3, and USR 0 gives way to the page it replaced once the ident matches again. The page whose state changed
  swaps itself (`follow`, `replaceBy`) by `MainPage.setPage`, or through its host on the pushed creation; the tree
  asks a new page first (`standIn`), so that no tick shows the page USR 0 replaces. USR 0 names the replaced page's
  class as its `slotClass()`, so the type keeps that page number, and its `innerKnobWalksPages()` is false: the inner
  knob does nothing there. A fresh state while no user waypoint is stored takes the ident `0`, so the type shows USR
  0 with the choices (the maintainer, 2026-12-05); a temporary waypoint does not count as stored
  (`UsrPage.takeEmptyIdent`, Core 19). A module-level map of the newest page over each state
  (`newestPage`) tells a page that another USR page replaced from one the pilot left: only leaving the type forgets
  the typed ident and the creation.
- **Under another page** (`UsrPage.covered`; the trainer, 2026-12-31, #715) an ident without a match goes by the key and by
  whether a user waypoint is stored, as the empty state counts them. With one stored, MSG leaves the ident, the choices and the
  forms with what was entered, and the creation can be completed; NRST, D-> and ALT end the creation and show the last user waypoint
  matched with its nearest state, on the page the choices replaced with a cursor that is on on the first ident cell, or on the
  form's page with the cursor on its field. With none stored every key gives the choices the ident `0` and leaves a form with what was
  entered (the latitude too, `docs/decisions.md`). Calls: a temporary waypoint, which does not count as stored, comes back all the same
  on the choices by every key when the type showed it last, as leaving the type brings it back; with a user waypoint stored but none to
  give back (the type has shown none yet, or the one shown was deleted on OTH 4) NRST, D-> and ALT let the type take its first one, as
  after leaving it; and a click whose answer is still to come counts as typed where MSG leaves the ident.
- **USR 0**: the ident and `USR at:`, and the prompts `User Pos L/L?`, `User Pos R/D?` and `Present Pos?`. ENT on the
  first shows USR 1 with the L/L template and the cursor on the latitude, on the second USR 2 with the R/D form and
  the cursor on `Ref`; both set the state's `creation`. ENT on `Present Pos?` creates the waypoint at the receiver's
  position (without a fix its last one) and shows it on USR 1 with the cursor off.
- **The creation** is the state's `creation` (`UserWaypointCreation`: the latitude, the longitude, the reference, the
  radial and the distance entered so far). Both forms belong to one creation, so either completes it, whichever prompt
  started it (the trainer, 2026-12-05): the ENT that completes both coordinates on USR 1, or the ENT that fills the
  last of `Ref`, `Rad` and `Dis` on USR 2. The waypoint created, a click on the ident, any waypoint shown and leaving
  the type end it.
  `createWaypoint` adds the waypoint to the repository through `storeUserWaypoint` of
  `data/UserWaypointCreation.ts`, the creation the Save page of NAV 2 shares; the repository publishes it, and a full
  repository refuses it with `USR DB` / `Full`, and the page and the cursor stay.
- **USR 1**: the latitude and the longitude (the editors of SET 1, which show the template without a value) and the
  bearing line. ENT on a changed coordinate moves the stored waypoint (`moveUserWaypoint`, over `repository.update`; USR
  2's moves use it too).
- **USR 2**: `Ref`, the untyped field with the approval, which refuses an ident no waypoint has with `NoSuch` / `Wpt` (the
  trainer, 2026-12-27; #635), `Rad` (`RadialEditor`) and `Dis`
  (`DistanceEditor`). The reference is the nearest VOR, searched when the page is built and when the waypoint moves
  or changes; a typed `Ref` keeps the position and recomputes `Rad` and `Dis`; a typed `Rad` or `Dis` moves the
  waypoint on the great circle from the reference, the radial turned true by the reference's variation. Without a
  reference a typed value is taken without a move (#286), and so is a typed `Dis` while the radial is undefined (a
  waypoint on its reference). The values entered stay while the page stays.
- **USR 3**: the remark lines of APT 6 (`pages/RemarkRows.ts`, which both pages share), keyed by the user waypoint's
  ICAO; `No Matching` / `Waypoint` without a waypoint, also during a creation.
- **The arrow of the active waypoint** (session 8a; the trainer, 2026-12-06, VOR 1, VOR 2 and a nearest APT 1, the
  other pages by analogy): row 0 of every waypoint page has `WaypointPage.arrowCell()` in cell 7 of the screen, the
  arrow while the shown waypoint is the active waypoint (the same ICAO), blank otherwise; during the waypoint alert it
  goes dark on the dark tick (a call). Such a page's `showsActiveWaypoint()` is true, so the status column shows the
  groundspeed, and its `shownWaypoint()` is the default of the Direct To page.
- **The ACT pages** (`pages/ActPage.tsx`, 4-11, figures 4-38 to 4-41; the trainer, 2026-12-07; design of session 10,
  section 9): `ActPage` is the one slot of ACT. It builds the waypoint pages of the active waypoint's type, each over an
  `ActContext` of its own (`own`, a fresh state, and the number of the waypoint in FPL 0), so that ACT changes no
  type's state, and shows one in its own element of the page area; `children` and `cursorController` are the shown
  page's. **Row 0** of a waypoint page built with an `ActContext` is drawn by `WaypointPage.rowZero`: the arrow in cell
  7 (only on the active copy, #491), the number in cells 8 and 9 (blank off the plan), the ident in 11 to 15 and the
  type's `actValue` in 16 to 22: ACT 1 of an airport its elevation, ACT 2 to ACT 6 `A` in cell 18 (figure 4-41, the
  video), a VOR's or an NDB's frequency on both pages, `I` or `U` in cell 18. The ident fields are read-only there
  (`WaypointSelector.makeReadonly`), and so are the waypoint's fields of INT 2, USR 1 and USR 2 (#546); the bearing
  line and the remarks keep the cursor. **The knobs:** the pushed inner knob walks the type's pages and the screens
  of a page of several (`numPages`, `currentPage` count them all), wrapping; the pulled one scans FPL 0 in plan
  order, wrapping both ways, a Direct To target off the plan between the last waypoint and waypoint 1, and shows ACT 1
  of the waypoint scanned to. The page id is `ACT n`, with the `+` while the shown page has more than one screen
  (`hasMoreScreens()`: `ACT 1`, `ACT+5`). A shown page does not follow a sequencing or an edit of FPL 0 (#491, #552):
  after an edit that moves its waypoint it has no plan index (`shownFplIdx()` null) and a scan starts from an end.
  With nothing active it shows `No Active` / `Waypoint` (a call) and no page id number, and the active waypoint once
  there is one. D-> defaults to the waypoint shown and flies its copy (#493, UI 9). **Covered by NRST, D-> or ALT**
  (#719; the trainer, 2026-12-31) the page shows, once it shows again, ACT 1 of the then active waypoint with the cursor
  off, or the text for nothing active; MSG changes nothing (`covered`, `uncovered`). **An airport's ACT pages**
  (`pagesOf`) are APT 1 to 6, APT 7 as ACT 7 (on every approval, with `SID` or `STAR` in cells 18 to 21, the trainer,
  2026-12-11, F1; its ident no stop) and, by the approval, APT 8 as ACT 8, with `A` in cell 18 of its row 0 where APT 8
  has `IAP` (design of session 18, section 6.1); the inner page is a `FourLinePage` (the type session 18 gave it, while
  APT 7 was a placeholder), and CRSR goes to the page shown, so that ACT 7 and ACT 8 show `D Base` / `Expire`. **An
  approach waypoint** (session 18): row 0 has its suffix right after the ident (`ActContext.suffix`, from the FPL 0 leg
  of the shown copy; `2 UGi`, the trainer, 2026-12-10, follow-up B), and after an ident of five letters in cell 16, the
  value losing its first cell, which every value leaves blank but an airport's elevation of seven cells (a call). An
  intersection that exists only inside a procedure, a runway fix (ICAO type `R`) or a coded terminal fix (the core's
  `isCodedTerminalIntersection`, the arc's entry included), shows `T` in cell 18, a named one `I`, also as an approach
  waypoint (`IntPage.actValue`; the trainer, 2026-11-28, #542, and 2026-12-10, `4 RW23m T`).

**The two ident controls** share the rules of a cell (`controls/IdentCells.ts`): the first cell offers `A` to `Z` and
`0` to `9`, a later cell also a blank; `openingChar` gives the SET 5 character clockwise and the one before it
counter-clockwise; a click searches the cells up to the cursor and the first match fills the cells after it; a prefix
with a blank searches nothing; `compareIdents` orders the answers by ident, digits first, and equal idents by their
ICAO. Both read the first 100 answers of the sim's search and sort them. The sim's answer is itself in that order and
is cut at its end (read with the sim debugger, 2026-12-05: a search of all types for `K`, `A`, `I`, `KA`, `0`, `1`,
`R` and `Z` answered sorted by ident, digits before letters, the 100 answers being the first 100 of a longer one, and
only airports, VORs, NDBs and intersections), so the cut misses no ident that sorts before the ones it keeps. They differ in when an entry starts at SET 5
and in what they search, so they are two classes:

- **`controls/selects/WaypointSelector.tsx`, the page ident** (`VorSelector`, `NdbSelector`,
  `IntersectionSelector`): one `IdentCell` per character, each a cursor stop with a one-cell underline of which only
  the character flashes. Only a blank first cell opens at SET 5; on an ident shown a click steps the character shown.
  It searches only its type (the VOR selector only the VORs of the database, `isInDatabase`) and gives every result to
  the page at once through its callback `(facility, ident)`, without ENT, which does nothing (#354). While a search runs
  the cells show the prefix and the page keeps its waypoint. When several waypoints of the type have the ident found,
  it looks them up (`findNearestFacilitiesByIdent` at the receiver's position, the last known one without a fix), shows
  the nearest and publishes `Dup` / `Ident` once; a scan step that lands on such an ident shows no message (a call).
  With the knob pulled, the cells from the cursor to the end flash together as one block. In an approval
  (`approval` set by the page) the cells are in reverse video and flash as a block. `AirportSelector` is the airports'
  (four cells, no user waypoint).
- **`controls/editors/WaypointEditor.tsx`, the untyped field** (SET 1, `WPT:`, `Ref`): one cursor stop of five cells.
  Closed it shows the owner's value or `empty` (five blanks, or INT 2's underscores); open, the cursor cell is in
  reverse video and the others underlined, and on the dark tick the cursor cell goes dark with the other cells'
  characters (the trainer). Every first click of an entry starts at SET 5 and drops the ident shown.
  The fill-in searches all types, keeps only those the unit has pages for (`waypointTypeOfIcao`) and skips the VORs
  that are not in the database (`firstInDatabase`, #489 of the KLN 90B); the search is a prefix search, so the answers
  are not filtered by the prefix again. ENT waits for a fill-in that has not answered, then looks the ident up exactly,
  nearest to the present position first, filtered the same way: none calls the owner's `unknown` (`'creation'` pushes
  the creation of a user waypoint, below, and the entry waits for it as for an approval), several go through the
  owner's `duplicates`, and one or the chosen
  one goes to the approval (`approval: true`) or to the owner's `entered` at once. The owner moves the cursor. CLR
  closes with the old value, CRSR too with the cursor off; a counter drops every answer an input after it made stale.
  Two options of session 15: `clearClosed`, called at CLR while no entry is open and no approval waits, hands CLR on
  the closed field to the owner (CAL 1's and CAL 2's `P.Pos` and back), and `empty` may be a function read in each
  tick (`P.Pos` or `_____`); without them nothing changes. The option `suffix` (session 19a) shows an approach copy's
  suffix after a default ident while both fit the five cells, and `steadySuffix` (session 19b, OTH 3) puts it and the
  blanks after it in a fourth span that keeps its underline with the cursor and never goes dark, so that only the ident
  flashes; without it the suffix flashes with the ident, as on the Direct To page.

**The approval** (`pages/WaypointConfirmPage.tsx`, 3-19) is pushed on the page stack by
`MainPage.showWaypointConfirmation`, which takes the entry as an `ApprovalEntry` (`{cancel(): void}`, so that a field
that is not a `WaypointEditor` can use it too). It shows page 1 of the waypoint's type, built with the waypoint as its
`approval`: the page then holds a detached state, so the type's own waypoint stays (a call). An airport shows
every APT page the unit has, APT 8 only with `Approval` `Approach` (`Apt8Page.isBuilt`; the trainer, 2026-12-29, #691),
and the inner knob steps through the sub-pages of APT 4, APT 5 and APT 7 as on the pages of the tree, back to a page on
its last one (the trainer, 2026-12-29, #638); the page id shows their `+`, because the approval forwards `numPages`
of the page shown. A user waypoint shows USR 1 to USR 3, never USR 0, and ENT on any of them approves it (the trainer,
2026-12-05). The page id and the page bar are the shown page's; it has no cursor, and `Ent` flashes. ENT pops
it and the field gets the waypoint; CLR pops it and the field closes with its old value. The inner knob shows the type's other pages and the approval stays. The outer
knob ends the approval and the entry and shows the next page type counted from the approval's type (`movePageTypeFrom`);
CRSR ends both and makes the page shown the page of the tree, on the same sub-page, with the cursor on as CRSR
turns it on there (on APT 7 and APT 8 on the first procedure, with `D Base` / `Expire` while the data base is not
current; the trainer, 2026-12-29): it builds that page again through the shown view's constructor with the props
alone, so every class of a view keeps a constructor `(props, approval = null)`. Both make the waypoint the type's current one (`makeCurrent`). However the approval ends, the type
comes back on the page the approval was on (UI 2, #692). NRST, MSG, ALT and D-> end both too, before they act: `MainPage` asks the page shown for
its `endEntry()`, and the approval leaves the page shown as the page of the tree as CRSR does, but with the cursor off, so
that it is what shows beneath the page the key opens. The Duplicate Waypoint page and the two `Used as:` pages (`UsedAsPage`) answer `endEntry()` as CLR and go. A Direct
To page that such a page covered goes with it at each of the keys, so that D-> opens a new one with its default. The approval
of a `Ref` in the form of a new user waypoint ends the whole creation, as leaving it for a page of the tree does. OBS
ends none (the trainer, 2026-12-29, #694; `test/render/pages/EntryEndedByKey.test.ts`). The pulled knob does nothing.

**The creation of a user waypoint from an untyped field** (`pages/UserWaypointCreationPage.tsx`; design of session 6,
section 7) is pushed on the page stack by `MainPage.startUserWaypointCreation` when a `WaypointEditor` with `'creation'`
finds no waypoint at ENT (SET 1, `Ref` of INT 2; `WPT:` of the Initialization page and `Ref` of USR 2 have their own
`unknown`, #635). Like the approval it hosts views: `Usr0Page` with the ident and the cursor on `User Pos L/L?`, then
`Usr1Page` to `Usr3Page`, all built over a `UsrPageState` of the page's own (their `own` parameter), so the USR type's
state stays as it was. A hosted page has the creation page as its `host` (`UsrPageHost`): its `replaceBy` swaps the view
through the host instead of `MainPage.setPage`, and its `changeFacility` gives a waypoint to the host instead of
showing it, whether created (`Present Pos?`, a completed form) or found by the ident cells or a scan. The host then
pops itself and the editor goes on to the approval with that waypoint. The page id is the view's, the page bar stands
under USR, and the cursor and the children are the view's, so MainPage gives the knobs to the view while the cursor is
on. **NRST, MSG, ALT and D->** end the entry before they act (`endEntry()`; the trainer, 2026-12-31, #718): the field closes with its
old value, and the page shown becomes the page of the tree over the type's state (`UsrPage.becomeTypePage`), which gets the ident and the
creation so far, with the cursor on the same field, an open entry closed. It is a USR page as any other then: a completed form creates the waypoint and shows it on USR 1 without
an approval, CLR does nothing, and leaving the type brings back the waypoint the type showed before, as its last match, a
nearest one with its rank. What the key then leaves of the ident and the creation is the rule of `UsrPage.covered` above. The choices of USR 0 then stand in for the page the type was left on (`MainPage.slotOf`): choices
that showed do not change that page (the trainer, 2026-12-29, #692, without a covering key). CLR on USR 0 pops it and closes the entry with its old value; with the cursor off the inner knob walks the forms
(never USR 0) and the outer knob closes the entry and shows the next type counted from USR (`slotClass()` `Usr1Page`).
The forms count as views of their USR pages, the choices of USR 0 do not (`viewedPage()`; UI 2, #692; read for USR 1 and
USR 2, USR 3 by the same rule).
A typed ident a user waypoint already has goes to that waypoint's approval (a call).

**The Duplicate Waypoint pages** (3-15, 3-16) share the list `controls/DuplicateList.tsx`, a `Field` that is always
entered, so the cursor controller gives it the outer knob: rows 1 to 3, nearest first, with the count on the first
visible row, the row number, the type and the area (`countryOf`; none for a user waypoint) and a `?`. The cursor covers
the row number to the `?` and flashes as a prompt does; the outer knob moves it, stops at both ends and scrolls a list
of more than three rows. ENT gives the row's waypoint; `duplicateHeader` draws the header row.

- `pages/DuplicateWaypointPage.tsx`, pushed on the page stack by `MainPage.selectDuplicateWaypoint`, with `*CRSR*`, no
  page bar and `Ent` flashing. ENT and CLR answer first and then pop; CLR answers null and the editor closes with its
  old value. A power-off destroys it, which answers null.
- `pages/startup/StartupDuplicateWaypointPage.tsx` is the same list as a full-screen page on the overlay stack, over the
  Initialization page, which keeps its state beneath: the rows in cells 7 to 22, cells 0 to 6 blank, no `Ent`.

## UI 11. Keyboard mode

The KLN 90B's keyboard mode with one mode for the one page area (spec of session 4, section 9):

- **The input.** `PageContainer` holds `<input class="keyboard">` over the whole panel (`KLN89B.scss`: transparent, no
  caret, no selection). While the mode is on it has the focus, and its keydown and keypress publish `keyboardKey` on the
  bus (Enter and Escape by keypress only, so that they never come twice). A left click on cells 0 to 5 of row 3 while
  the mode is off publishes `keyboardClick`; the cell is found from `SCREEN_LEFT_PX`, `SCREEN_TOP_PX` and the cell size
  of `src/Screen.ts`, which a test holds to the stylesheet. Its id is fixed (`INPT-KLN89B-KEYBOARD`), not random as on
  the KLN 90B, so that the tests' seeded `Math.random` is untouched.
- **On.** `EVT_KEYBOARD`, or the click, reaches `KLN89BCore.toggleKeyboard`, so both follow the same rules. Neither
  does anything where no `*CRSR*` would show (`MainPage.showsKeyboardMode()`): with an overlay, before the frame, and
  while the page lends a field to row 3 (NAV 4, whose field would hide `*KYBD*`, #636; the maintainer, 2026-12-29). With
  the mode off on a page whose cursor is off, the core sends CRSR first, except on a page that
  continues an entry (the approval, where CRSR would end it), where nothing happens. Then `PageContainer.toggleKeyboard`
  starts the mode where `MainPage.canStartKeyboard()` allows it.
- **Off.** The event again, Escape (after 100 ms, so that the sim shows no pause menu), a right click, any blur of the
  input, and every display tick in which `MainPage.isKeyboardAvailable()` is false: the cursor goes off (CRSR, `Ok?`
  of SET 1, the approval's exits), the page changes, an overlay shows, or NAV 4 shows with its cursor still on, when the
  Direct To or ALT page over it closes (#636). A new full page (a power-off or a power-on)
  ends it too. Over the NRST menu, the Direct To page and an ALT page, whose cursors are on, the mode stays on, so that
  it goes on after NRST and CLR over a page with its cursor on, as after D-> and ALT (#668). A left click while the mode is on does nothing, as on the KLN 90B, because the sim turns repeated Enter
  keys into left clicks.
- **The keys.** `KLN89BCore` turns a key code into an event: Enter ENT, Delete CLR, Page Up and Page Down the inner
  knob right and left, Home the outer knob right, End and Backspace the outer knob left, a letter or a digit of the
  number row or the numpad `EVT_KEY:<key>` in capitals; the plus and the minus key of the main block and of the numpad
  `EVT_KEY:+` and `EVT_KEY:-` (the sign of `OffsetEditor`); the space bar `EVT_KEY: ` (the blank of a remark line,
  `RemarkEditor`; a field without the blank refuses it); nothing else. `MainPage` gives a key event
  to `routeKeyboardEvent` (`services/KeyboardService.ts`) before anything else, which hands the key to the field under
  the cursor and adds no cursor step: an ident cell (`IdentCell.keyboard`) sets its character as a click would and moves
  the cursor to the next cell, `WaypointEditor.keyboard` opens an entry with the key itself (not at SET 5) and moves its
  own cursor cell, the editors and selects follow UI 8. A key nobody takes changes nothing and never pops a page.
- **Shown.** `*KYBD*` replaces `*CRSR*` in the status column (UI 4), flashing so that the pilot sees that the sim's keyboard is taken (the
  maintainer, 2026-12-09), and stays over the approval, so that
  Enter, Enter, Enter can enter an ident, look it up and approve it.

## UI 12. The NRST menu and the nearest pages

The design of session 7a (`docs/superpowers/specs/2026-12-06-session-7a-nearest-design.md`, section 8) has every
layout with its cells; the trainer's readings are in [the trainer record](../../docs/kln89-trainer-record.md), the block
of 2026-12-06. The lists themselves are in Core 11.

- **The NRST menu** (`pages/NearestMenuPage.tsx`, 3-26): `NEAREST` and the choices `APT?` to `CTR?`, three to a row, a
  page of the page area that `MainPage` pushes on NRST over any page of the frame, a pushed page included; NRST over
  the menu, or CLR, pops it, and the page before shows with its cursor as it was. A cursor that was on in the page
  below stays on its field, an entry in progress closed (`coverPage`; #668). MSG and D-> leave the menu and its pages beneath
  the page they open, the cursor on its choice or on `Leg`, and ALT drops them (the trainer, 2026-12-31, #718). The cursor is on from the start, on `APT?` every
  time, so the status column shows `*CRSR*` and `Ent` flashes; no page bar. Each choice is a `MenuChoice`, a `Button`
  with the data field's look whose ENT keeps the cursor. The outer knob walks the choices in reading order and stops
  at `APT?` and `CTR?`; the inner knob, pushed or pulled, and CRSR do nothing and are taken, so that `MainPage` never
  pops the menu for them; in keyboard mode no key does anything. ENT on a waypoint type with an empty list (also
  before its first search has answered) shows `No` / `Nrst` in the scratchpad, and the menu stays. Otherwise the menu
  pops itself by identity and `MainPage.showFirstPage` shows page 1 of the type with the list's rank 1 as a nearest
  waypoint (`showNearest`), the cursor off; every page pushed under the menu closes with it. ENT on `SUA?`, `FSS?` or
  `CTR?` pops the menu and pushes `NearestSuaPage` (at rank 1 of the SUA list), `NearestFssPage` or `NearestCtrPage`
  in its place (below); `SUA?` with an empty SUA list, `CTR?` outside every Center (both also before the first search
  has answered) and `FSS?` without a contact show `No` / `Nrst` instead, and the menu stays.
- **The pages of the menu** (`pages/NearestResultPage.tsx` and its three subclasses; 3-29 to 3-32, the design of
  session 7b, section 7; the trainer, 2026-12-06): pages of the page area pushed on the page stack, no page type of the
  tree, without a field, a slot or a page bar. With the cursor off the base takes the keys: the outer knob either way
  pops the page and returns true, so `MainPage` does not dispatch it again and the page shown when NRST was pressed
  shows with its page number and its cursor off; the pushed inner knob walks the page's screens and wraps (one screen on
  CTR); the pulled knob and CLR do nothing and are taken, and ENT does nothing. Having no field of their own, they have
  a controller over none: CRSR puts the cursor on the mode field, their one stop, where the outer knob keeps it and the
  pushed inner knob does nothing (the trainer, FSS and CTR; SUA by the same rule). Its `statusRow()` puts the page id
  (`pageId()`) in row 3 of the status column while the cursor is off, else `*CRSR*` shows. A subclass gives its
  four rows by `rows()`, and the page redraws when they change, in the display tick. **A page closes itself** as by the
  outer knob, also with the cursor on, in the display tick in which its `hasNothingToShow()` is true (the trainer,
  2026-12-31, #654). It must be true only when the entry is gone for good, not in a gap of our own searches: SUA asks
  `isComplete()`, and the core's `NearestList` keeps the old waypoints until the new ones of a search have loaded.
  **NRST over such a page:**
  `closesForNearestMenu()` (false on `FourLinePage`, true here) makes `MainPage.nearestPressed` pop the page before it
  pushes the menu, so that CLR on the menu returns to the page before the first NRST (the trainer). With the Direct To
  page over it NRST drops both, as it drops the menu, an ALT page or the Save page there, and opens one new menu
  (`MainPage.dropPages`; the trainer, 2026-12-31, #718). Every opening
  starts on the first screen.
    - **SUA 1 and SUA 2** (`NearestSuaPage`, 3-30, 3-31): two screens, the ids `SUA 1` and `SUA 2`. The page holds
      its area, as a nearest waypoint page holds its waypoint: each display tick looks its rank up anew (the digit in
      screen cell 14 of row 1, `RankField`'s look, flashing, no cursor stop), with the bearing and distance computed
      from the area held, and it closes when the area has left the five. At the start of each display tick it takes the
      list's present area of its key (`areaOf`), so that the limits and the distance follow the sectors that come in
      (#699). SUA 1 shows the name, the type and the rank, the
      limits (`suaLimits`) and either the bearing line (the magnetic bearing to the nearest border point by
      `props.magvar`, the arrow of the bearing relative to the ground track, one of four, blank below 2 kt, and the
      distance in the unit of SET 8; dashed without a fix) or, laterally inside, `*A/C INSIDE SUA*`, `*A/C ABOVE SUA*`
      or `*A/C BELOW SUA*` by `verticalPosition` at the indicated altitude. SUA 2 shows rows 0 and 1 only, and CLR
      does not jump from it (#210). The pulled inner knob steps to the next or the previous rank of the list and stops
      at rank 1 and at the last; from an area without a rank (while the search still grows) it goes to rank 1.
    - **The FSS page** (`NearestFssPage`, 3-31): the core's `nearestFssContacts` over the APT list, in every display
      tick, the two nearest contacts, one per screen; the id `FSS+1` on both screens, `FSS 1` with one contact. Row 0
      is `fssNameLine` (station and service in 16 cells, the station cut first), rows 1 to 3 up to three frequencies
      from page cell 6. The page keeps its screen while the list changes, down to the number of contacts, and closes
      when there is none. `hasFssContact(props)` tells the menu whether `FSS?` has anything to show.
    - **The CTR page** (`NearestCtrPage`, 3-32): one screen, the id `CTR`, over `props.nearestCenter`
      (`data/navdata/NearestCenter.ts`), a calculation tickable after the five nearest lists: a search of the Center sectors at
      `gps.coords` every 16 s, and at the first calculation tick after a power-on, one at a time, through a
      `NearestUtils` of its own (so with its own boundary session); the core's `centerFrequencies` turns the sectors
      into their frequencies, once each, sorted. The trainer searches it in the background too (2026-12-31). Row 0 is
      the name of the first frequency with ` CTR`, cut so that ` CTR` stays within 16 cells, rows 1 to 3 up to three
      frequencies. Outside every Center it closes; a rejected search keeps the Center and goes to the error page.
- **The nearest state** (3-27, 3-29): `WaypointPage.showNearest(facility)` shows a waypoint as `changeFacility` does
  (saved as the type's last waypoint, the scan synced), drops a click's search, a scan step and the load of the first
  waypoint that still run, and sets the state's `nearest` (Core 6). The menu, the scan into the list and the
  continuous nearest call it; only a page of the tree may (it throws on an approval and on a page of its own state).
  Every other way to a waypoint goes through `changeFacility`, which clears the flag. An ident without a match keeps it
  (the trainer, 2026-12-31, #714): the state then stands at the rank of `lastMatch` (`nearestPosition`), the page keeps
  its nearest layout, dashed, and leaving or covering the page gives the last match back with its rank. `rank()` is the rank of the
  waypoint shown while the flag is set, looked up at each call, and null for an ident without a match, on an approval or a page
  of its own state. When the list no longer holds the waypoint, the page's display tick clears the flag, as
  `NearestStateTick` does at the calculation tick whatever page shows, and the waypoint stays plain when it comes
  back into the list (a call).
- **The rank** (`controls/RankField.tsx`): one cell, screen cell 14 of row 0, on every page of the type, the digit
  flashing; blank while the page has no rank. Each page puts it among its children right after the ident
  (`newRankField`). It is a cursor stop only where the page says so, read anew at every step (`isReadonly`): APT 1 and
  APT 2 at rank 1 (`rankIsStop`). With the cursor it has the data field's look; the inner knob, CLR and ENT do
  nothing there.
- **The nearest layouts** (`pages/NearestLayout.tsx`; 3-45, 3-46, 3-49, 3-51): APT 1 shows the elevation, the name, the
  longest runway as APT 4 writes its row (`*No Runway Data` without runways, a call) and the bearing line; APT 2 the
  city, the state or country with `HELIPORT`, `MILITARY` or `PRIVATE`, and the bearing line (an ident without a match dashes them all, #714); VOR 1 and NDB 1 the name, a
  blank row and the bearing line in place of the position. INT 1, USR 1 and every other page are the plain page with
  the rank. Each part of a layout stands in a span of its own, the other layout's hidden by `d-none`; the page draws
  the layout of `isNearestShown()`, and its display tick redraws when that changes, also when another page cleared the
  state on the same waypoint. The cursor stops are the plain page's with the rank stop and, on APT 1, VOR 1 and NDB 1,
  the bearing field (APT 2 has one in both layouts); the name and the city are text the cursor skips.
- **A field that vanishes under the cursor** (the layout turns plain under the cursor on a bearing field or the rank)
  sends the cursor to the first ident cell, the cursor staying on: the page names that cell by
  `setVanishedFieldTarget` (`sendVanishedCursorToIdent`), a call without a source.
- **The continuous nearest** (3-29; the trainer, 2026-12-06; `followNearest`): the cursor parked on the rank stop of
  APT 1 or APT 2. A search that ranks another airport first takes the rank stop away under the cursor (the stop is
  only at rank 1), so the cursor moves to the ident; the provider of the vanished field notes that the rank stop went,
  and the next display tick shows the list's new rank 1 as a nearest waypoint and puts the cursor back on the rank.
  The page so follows the list at the pace of its search. Nothing follows when the list is empty, or when the shown
  airport left a list that is not empty (the cursor stays on the ident, a call), or when the cursor has moved on.
- **The scan through the nearest list** (3-27, 3-28; the trainer, 2026-12-05; `WaypointPage.scanNearest`), with the
  cursor off, or on the first ident cell (the trainer's session 4 block of 2026-12-05: there the pulled scan runs over
  the whole list, as with the cursor off), on a page of the tree: on a nearest waypoint of rank r counter-clockwise goes to rank r - 1 and stops at
  rank 1, clockwise to rank r + 1, and past the last rank to the scan list's first entry, plain (the same waypoint, made
  plain, when it is that entry). An ident without a match typed over a nearest waypoint steps from the rank that one has
  now, and at rank 1 counter-clockwise shows it (#714). On the scan list's first entry, or on an ident without a match whose scan starts
  there (#202), counter-clockwise goes to the last rank; with an empty list nothing happens, but an ident without a match gives way to
  the last match (#642). The end of the scan list
  does not wrap into the nearest list. One click is one step in the nearest list, without the speed-up (a call). A step
  into or within the list shows at once from the list in memory; the step out loads the scan list's entry
  (`ScanHandler.jump`), and while it loads, a clockwise click chains from that entry and a counter-clockwise click
  goes back to the last rank (a call). The prefix scan, with the cursor on a later ident cell, runs through the scan
  list only.

## UI 13. The messages

The message model is the core's (`klncore/src/data/MessageHandler.ts`, moved from the KLN 90B in session 8b): a
`Message` has its lines, `seen` and `isConditionValid()`; a `OneTimeMessage` is dropped by the handler's tick once it
was seen; the `MessageHandler` lists them newest last and is ticked last in the calculation tick (Core 2). The KLN 89
builds one handler in `KLN89BCore`, passes it in `PageProps` as `messageHandler`, and clears it at every power-off. The
lasting messages are those of the modes and the variation (`ModeMessages`, below), `Low Bus Voltage` and the core's data
base, RAIM and approach messages, which the handler holds in its `persistentMessages`; the airspace alert adds its
messages to the handler itself. Every text was checked against the table of the trainer's program (`Kln89.exe`; the
audit of session 17, whose table is in the roadmap's block 17), which beats the guide's figures. Its pieces (spec of
session 8b, section 7):

- **The prompt** (UI 4): `messagePrompt(handler)` of `StatusColumn.tsx`, asked in every display tick, counts only the
  messages whose `isConditionValid()` holds. **A KLN 89 message's `isConditionValid()` must therefore be pure and
  cheap** (kln89/CLAUDE.md): a lasting message with a costly condition computes it in a calculation tick and answers
  from a flag. The start-up pages hide the status column, so a message posted at the boot shows its prompt with the
  frame.
- **The page** (`pages/MessagePage.tsx`, 3-17, 3-18), a `FullScreenPage` on the overlay stack: `packMessages` puts the
  messages of the moment MSG was pressed on pages of four rows, newest first, a message never split (one of more than
  four lines alone, cut to four rows); `messageRows` gives `*` in cell 0, the first line from cell 1 and further lines
  from cell 1. A page's messages are marked seen in the display tick that first shows the page, those still in the
  handler only. With no message it shows `No Message` in row 1 from cell 5. `keepsPageBar()` is true while it lists a
  message, so `MainPage.isPageBarShown()` keeps the bar of the page beneath. Its keys are in UI 2.
- **The course message** (`data/CourseMessage.ts`, B-3; the trainer, 2026-12-06), a calculation tickable after the
  engine. It keeps the last valid magnetic desired track (`getDtkOrObsMagnetic()`). On `activeWaypointChanged` a
  pilot's Direct To in Leg mode (`isPilotDirectTo`, Core 13) arms it with the last track as the former one, nothing
  active forgets the track and disarms it, any other change disarms it, the engine's own Direct Tos of OBS mode and of
  the mode changes included. It posts in Leg mode only and only while the course is not read from the indicator
  (`!isObsReadFromIndicator()`; the trainer, 2026-12-08: nothing from OBS mode, ACTIVATE or either side of OBS back to
  Leg); a course that is read gets `Adj Nav Crs to` instead. The posted message (`GpsCourseMessage`) keeps the true
  track and writes its text anew in each calculation tick while unread, by the variation of the navigation of the
  moment (`getNavigationMagvar`, the approach's while an approach waypoint is active, as NAV 1 shows the DTK; the
  trainer saw an unread one follow a change of the variation). **A load of a procedure** (design of session 19a,
  section 8; ruling R4 of session 18; design of session 20, section 7) arms it too while a pilot's Direct To is active
  in Leg mode: `loadApproach` and `loadSidStar` publish `procedureLoaded` (`data/ProcedureLoad.ts`, not cached; named
  `approachLoaded` until session 20), because the move of that Direct To to the procedure's copy of an adjacent
  duplicate publishes no change of the active waypoint. So a Direct To the load moved is judged as a Direct To and
  posts when the approach's variation changed its DTK by more than 5 degrees (far from the airport; near it the change
  is a fraction of a degree), and a Direct To the load left in place keeps its DTK and posts nothing; a plan leg the
  load moved posts nothing. Armed, the first tick with a track posts `GPS Course is nnn°` when
  there was no former track or the raw tracks differ by more than 5° (`courseChanged`), replacing an unread one it
  posted, and disarms. `onPowerOn()` disarms it and keeps the last track, which the flag of a Direct To dropped at the
  power-on has forgotten already. During the self test it records no track (spec of session 9, section 6): the engine's
  desired track is then its fixed 315 degrees, which the first Direct To after the self test must not compare against.
  **At a turn of the plan** (design of session 10, section 11.3; the trainer, 2026-10-26): when the engine's calculation
  marks a leg change by sequencing (`nav.legChangeDtkDelta`) of more than 5 degrees and the mode is not OBS, it posts
  the message with the new leg's desired track in that calculation, replacing an unread one; also at a turn out of a
  Direct To to a plan waypoint (the trainer, 2026-12-10, at turns of 64 and 120 degrees; a reading of 2026-10-26 had
  none). The number is not padded (`GPS Course is 30°`; the program's `%u`).
- **The messages of the modes and the variation** (`data/ModeMessages.ts`; 4-10, 4-46, 4-47, B-1 to B-4; design of
  session 13, sections 10.4 and 11), a calculation tickable after the course message that computes a flag per message;
  each `isConditionValid()` returns its flag, so the `M` follows at once. All but `Adj Nav Crs to` are a `FlagMessage`:
  listed while its flag holds, steady once read, gone when the flag goes. `Magnetic Var Invalid` / `Nav Data Referenced`
  / `To True North` in Auto while `isMagvarValid()` is false; `Nav Data Referenced` / `To True North` with a manual 0;
  `Nav Data Referenced To` / `User-Defined Mag Var` with another manual value; these two only once a manual value was
  set since the power-on (`KLN89BMagvar.isManualSetSincePowerOn()`: CLR from Auto or a value applied at ENT on SET 2, a
  flag of `KLN89BMagvarState` the power-on's reset clears), so that a manual value kept over a short power-off lights no
  `M` (the trainer, 2026-12-09; design of session 15, section 16a); `Mag Var for Published` / `VOR Being Used` with a
  manual value in OBS mode with a VOR active, the two before not listed meanwhile; `Mag Var for Published` / `Approach
  Being Used` (4-46, 4-47; the trainer, 2026-12-10) with a manual value set since the power-on while an approach's
  waypoint is active (`KLN89BMagvar.usesApproachVariation()`, Core 11), the two of a manual value not listed meanwhile
  and nothing in Auto (the trainer), and, as the design's calls (session 19a, section 8), in place of the VOR's message
  with an approach VOR active in OBS mode, and `Magnetic Var Invalid` not listed while an approach's waypoint is active,
  since the navigation is then not referenced to true north; `OBS Waypoint > 200nm`
  (`OBS Waypoint > 370km` with SET 8 in km) in OBS mode while the active waypoint is more than 200 NM away.
  `Adj Nav Crs to XXX°` is the KLN 90B's rule of a read course (#434; the maintainer's decision): in Leg mode with a
  DTK, while the course is read and not during the self test, when the read course is more than 5 degrees off the DTK,
  at once at a leg change (`legChangeDtkDelta`, posted unread) and otherwise after more than 12 s of the receiver's
  time; it goes in the calculation after the course is within 5 degrees, and once read it goes and comes back unread
  more than 12 s later; its number follows the live DTK, not padded (the program's `%u`). `Altitude Fail` (B-1, IM 2-71;
  design of session 14, section 13) is a `FlagMessage` whose condition is a constant of the configuration, passed in by
  `KLN89BCore` (`Approval` other than VFR and no `hasAltitudeInput`), listed while the Self Test page does not
  show: from the approval of `Ok?` on, steady once read.
- **The airspace messages** (3-69, 3-70, B-1, B-3): `Airspace Alert` and `Inside SUA`, the core's
  `AirspaceAlertMessage` and `InsideAirspaceMessage` with the KLN 89's three lines (Core 11). The alert posts them and
  sets their flags in its tick; `isConditionValid()` returns the flag. They stay while their condition holds, also once
  read (#412), and go when the aircraft enters the area (the alert) or leaves it (the inside message), when the area
  leaves the search, and when SET 7 switches the alert off.
- **`Data base Outdated`** / `All Data Must Be` / `Confirmed Before Use` (B-2): the core's `DatabaseOutOfDateMessage`
  (`klncore/src/data/navdata/DatabaseOutOfDateMessage.ts`, #175), posted when the data base goes from current to
  expired while the unit is on (a date entered on SET 2 or the Initialization page, the receiver's date, the end of the
  cycle passing) and gone once read; none at a power-on with the data base already expired, which the Data Base page
  shows.
- **`Recycle Power to Use`** / `Valid Data Base Data` (B-5; `data/RecycleMessage.ts`): a one-time message SET 2 posts
  for a date or time entered that takes the date across the data base's effective date from the side the date of the
  power-on lay on, in either direction (UI 9). The side is `memory.dbEffectiveAtPowerOn` (Core 6): taken at every
  power-on, again at the Initialization page's `Ok?` from the date it approves, and at a start with the engine running
  after the forced fix has replaced the stored clock's date (`forcedFixSide` in `KLN89BCore`, Core 2). The receiver's
  date never posts it, and an entry back to the side of the power-on posts nothing.
- **`RAIM Not Available`** / `Cross Check Position` and **`Bad Satellite Geometry`** / `See EPE on OTH 1 page` (B-2,
  B-5): the core's lasting messages of RAIM en route (Core 12).
- **The messages of an approach** (B-1 to B-5; design of session 19a, section 7), the core's, built by `KLN89BCore`
  with the program's texts and ticked with the receiver's right before the handler; each computes its condition in its
  tick and answers from a flag. The reminders of `klncore/src/data/ApproachMessages.ts`: **`Arm GPS Approach`** (B-1)
  with the FAF active (or the IAF copy of a fix that is IAF and FAF, #369), the mode en route and the FAF 3 NM or less
  ahead, never without a position (#417); **`If Required Select OBS`** (B-3, 5-15) with the active leg marked for a
  course reversal (`askObs`, which the core's `SidStar` sets for an IAF with a procedure turn or a hold and for a hold
  of the missed approach, ruling R4 of session 19a), in Leg mode, 4 NM or less ahead; **`Press ALT To Set Baro`**
  (5-10, B-5) set at the change from an en route mode into an arm mode (not from ACTV back to ARM, #513), gone once the
  ALT page shows, never while an air data computer sends the barometer: `KLN89BCore` passes whether ALT 1 or ALT 2 is
  the page area's page with no full-screen page over it (so the message stays while the message page covers ALT 1, a
  call) and `isBaroTransmitted` of `settings/KLN89BPlaneSettings.ts`, the rule ALT 1 and the Self Test page share. The
  receiver's of `ReceiverIntegrityMessages.ts` (Core 12): **`Bad Satellite Geometry`** / `And RAIM Not Available` (B-2)
  in ACTV after RAIM for 0.3 NM is lost for more than `RAIM_MESSAGE_DELAY`; **`RAIM Not Available`** / `APR Mode
  Inhibited` / `Predict RAIM on OTH 3` (B-5, 5-27) while the gate of ACTV refused (`aprIntegrityInhibit`), the mode
  kept in ARM; OTH 3 predicts RAIM (UI 9); **`Press GPS APR for NAV`** (B-5, 5-29; the program writes
  `for`) while the navigation is flagged in ACTV (`integrityFlag`), gone when the switch brings it back in ARM.
- **`Vnv Alert`** (4-19 step 7, B-6; `data/VnavAlert.ts`, a copy of the KLN 90B's): a one-time message posted once per
  arming of VNAV when its time to the start first falls to 90 s or less, unless ALT 2 shows at that moment (Core 16).
- **`Timer Expired`** (4-26, B-6): a one-time message `CalTimers` posts when the clock reaches CAL 3's armed alarm,
  whatever page shows, with no tone (Core 17).
- **`Low Bus Voltage` / `Check Charging System`** (3-67, B-3): the bus monitor's `FlagMessage`, listed while SET 10's
  alert is on and the voltage has stayed below the alert voltage for longer than the delay, gone when it recovers (a
  call: the guide says when it comes, not when it goes; Core 18).
- **The other messages:** APT 6 and USR 3 list `All Wpt Remarks Used` / `Delete on OTH 5 Page` beside the scratchpad
  `Remrks` / `Full` when a new remark is refused, unless an unread one is listed (`pages/RemarkRows.ts`); the boot posts
  `WPT xxxxx Deleted` (the ident right-aligned in five cells) for a last active waypoint or a plan's waypoint that
  cannot be loaded, `Other WPTs Deleted` after ten of a plan, `User Data Base Lost` for stored user data that does not
  parse, and `Data base Error:Publ` / `Data Not Usable` / `Service Required` for a hung boot (Core 1). Every text is the
  KLN 89's own, from the guide, the trainer or its program file, and the program's table decides (above).

## UI 14. The ALT pages (`pages/AltPage.tsx`)

Design of session 14, sections 7 to 9; the trainer, 2026-12-09
(`docs/kln89-trainer-data/2026-12-09/report-session-14-alt.md`).
`Alt1Page` and `Alt2Page` over the base `AltPage` are pushed on the page stack over the page shown, as the Direct To
page is: no slot of the page tree, no page type and so no page bar, the page id `ALT 1` / `ALT 2` in status row 3 while
the cursor is off, the active waypoint's ident in row 1, and the mode field's stop kept (UI 3).

- **`MainPage.altPressed(page)`:** on ALT 1, ALT 2 replaces it (pop, push); on ALT 2, it pops, and the page beneath
  shows as it was, its cursor included; any other pushed page that NRST drops (`closesForNearestMenu`: the Direct To
  page, the NRST menu, the SUA, FSS and CTR pages, the Save page of NAV 2) is dropped first, and so is every such page the
  Direct To page lies over (`dropPages`), the ALT pages included, so that the cycle starts at ALT 1 again and the ALT
  pages never stack (the trainer, 2026-12-31, #718; over ALT 2 a call). An open entry in the page then shown is closed
  with its old value (`coverPage`, as D->) and ALT 1 is pushed. Over the message page `onMessagePageEvent` closes it first, so that
  ALT, MSG, ALT gives ALT 2. The ALT pages are told apart by class for the cycle; MSG asks a page predicate
  (`closesForMessagePage`, true on the Direct To page only, UI 2).
- **The keys on an ALT page:** each opens with the cursor on (`openWithCursor`: ALT 1 on the barometer, ALT 2 on the
  selected altitude, whatever it was before); CRSR from off lands on the first own field. With the cursor off the
  pushed inner knob swaps ALT 1 and ALT 2 with the cursor off; the outer knob and the pulled inner knob are not
  handled, so `MainPage` pops the page and gives the knob to the page beneath; CLR and ENT do nothing. D-> pushes the
  Direct To page over it, NRST drops it (`closesForNearestMenu` true), MSG keeps it with its cursor on, OBS works as
  on any page with the mode stop. Nothing closes an ALT page by itself.
- **`Alt1Page`** (3-58, 3-59): `BARO:` with the barometer, a `StepField` over `Airdata.barometer` stepped by `stepBaro`
  (UI 8) in the unit of SET 8 (`29.92"`, `1013mB`, `1013hP`), read-only while an air data computer sends it
  (`Input.Airdata.IsInterfaced` with a `BaroSource` other than 0; `AltPage.test.ts` holds it), so that the page then
  has `Leg` as its one stop (none while the course is read from the indicator: ALT then opens the page with
  the cursor off); `MSA` and `ESA` from `props.altitudeMinimums`
  (Core 16), right-aligned with `ft`, or rounded to the nearest 10 m with `m` in meters, also downward (the KLN 89
  trainer, 2026-12-29),
  `-----` for null.
- **`Alt2Page`** (4-17 to 4-20): the state line in row 0 (`Vnv Inactive`, `Vnv Armed` above 3599.5 s, `Vnv in mm:ss`,
  `Vnv Alt nnnnn'` to 100 ft, dashes while flagged), and six `StepField`s, each calling `props.vnav` at every click,
  ENT and CLR doing nothing: the indicated altitude (`:` and a field only without an altitude input and while VNAV is
  inactive; with an input the indicated altitude rounded to 100 ft), the selected altitude, the waypoint (blank with
  nothing active, still a stop), the offset, the groundspeed and the vertical speed (the required rate while
  inactive, the path's rate while armed or active, `-----fpm` for null; `+0000` under the cursor where the knob
  cannot lay a path). An altitude off the 100 ft grid steps to the next hundred in the click's direction. **VNAV
  starts by the cursor** in the display tick that finds the cursor arrived on the vertical speed while VNAV is
  inactive (`Vnav.startByCursor`; the KLN 90B's `Nav4Page` pattern, #73, #194): once, so that a cursor that rests
  there starts nothing again. **In metric** (SET 8) the altitudes step 10 m (top 30440 m), the offset 1 km, the
  groundspeed 1 k/h and the vertical speed 10 m a minute (top 3010); a click steps the shown value and stores the
  stored unit's value of it, so that no click stalls on a rounding.
- `splitCountdown` (the 3599.5 s rule and the rounding to whole seconds, so that `8:60` never shows) and
  `shownAdvisory` (100 ft, or 10 m) are exported for NAV 1's line 4 (UI 9), which formats them in its own cells.

# Part 3: Tests

The tests run with Vitest in three stages, projects of `vitest.config.mts`; `test/setup.ts` installs the core's fakes
of the sim's globals (`@klncore/testing/sim/`) for all of them:

- **unit** (Node): `test/unit/`. The identity of the instrument, the H events, the hardware, the grid, the stylesheet,
  the fonts and their document, the settings, the page tree, the cyclic field, the volatile memory, the start-up's
  timing, the clock and the zones, the receiver's clock, the signal digit, the unit formats, the reference airport
  search over the memory navdata, the cell rules of the ident controls, the formats of a position and the airport rows
  (`AirportRows.test.ts`), the user waypoint slots and their persistor (`UserWaypointPersistor.test.ts`, which also
  holds the repository's limit by behavior: the 501st add is refused and stored nowhere), and the page tree's slot
  lookup (`PageTreeController.test.ts`), the rules of SET 6's length (`NearestCriteria.test.ts`), the formatting of the
  SUA pages (`data/SuaTexts.test.ts`; the SUA rules are tested in the core since session 17), the airspace messages'
  texts in feet and meters (`data/AirspaceAlertTexts.test.ts`), the rule of `Recycle Power to Use`
  (`data/RecycleMessage.test.ts`), the composed glyphs of the deviation indicator (`font/DeviationGlyphs.test.ts`), its
  text and the harness's decoder (`controls/DeviationIndicator.test.ts`), the formats of NAV 1
  (`pages/Nav1Format.test.ts`), the KLN 89's approach names and suffixes (`data/navdata/ApproachTexts.test.ts`), the
  packing of the message page (`pages/MessagePage.test.ts`), the course message's rule
  (`data/CourseMessage.test.ts`), the shared creation and the default ident of the Save page
  (`data/UserWaypointCreation.test.ts`), NAV 3's flight timer (`FlightTimer.test.ts`), the rules of the flight plan pages as pure functions: the window of the rows
  (`controls/FlightplanView.test.ts`) and the column's texts (`data/FplColumn.test.ts`), and NAV 4's ranges
  (`data/MapRanges.test.ts`), its geometry and the map AUTO measures in (`data/Nav4Geometry.test.ts`), its painter
  (`controls/DotPainter.test.ts`) and the outline of an airspace against the rule pixel by pixel
  (`controls/SuaOutline.test.ts`), the leading field of the cursor controller (`pages/CursorController.test.ts`), the
  KLN 89's variation against its state (`data/KLN89BMagvar.test.ts`), VNAV (`Vnav.test.ts`, every rule of the engine
  with the distances set by hand, so that each expectation is a literal), ALT 1's minimums over a test grid
  (`AltitudeMinimums.test.ts`) and the barometer's steps in every unit (`data/UnitFormat.test.ts`); the calculator's
  formats (`data/CalFormat.test.ts`), the trip with its restore over a gated loader and a synthetic MSA grid
  (`data/Trip.test.ts`) and the alarm and the elapsed time over a fake clock (`data/CalTimers.test.ts`); the bus
  monitor's delay, recovery and 0 V (`data/BusMonitor.test.ts`), the fuel arithmetic
  (`data/FuelPlanning.test.ts`), OTH 6's numbers (`pages/Oth6Page.test.ts`), the brightness curve and its smoothing
  (`services/BrightnessManager.test.ts`), the parser's keys of session 16 with their problems and `isBaroTransmitted`
  (`settings/KLN89BPlaneSettings.test.ts`), the uses of an approach fix (`data/ApproachWaypointUses.test.ts`, over
  the core's `SidStar` and a bare plan), and OTH 3's intervals from plain samples with literal times
  (`data/RaimIntervals.test.ts`, figure 5-29's case among them).
- **render** (happy-dom): `test/render/`. A booted unit on the fake clock, its screen read by position: among them
  the start-up step by step (`PowerOn.test.ts`), each start-up page, the editors (`editors/`), OTH 1, OTH 2, SET 1,
  SET 2, SET 5, SET 8 and SET 12, the waypoint pages, the airport pages (`AptPage.test.ts`, `Apt6Page.test.ts`), the
  USR pages (`Usr0Page.test.ts`, `UsrPage.test.ts`), the pushed creation (`UserWaypointCreationPage.test.ts`), OTH 4
  and OTH 5, the approval and the Duplicate Waypoint page (`pages/`), the
  ident controls and the bearing line (`controls/`), keyboard mode (`controls/PageContainer.test.ts`,
  `services/KeyboardService.test.ts`), the receiver (`Receiver.test.ts`), the services in the props
  (`Wiring.test.ts`: the scan lists, the nearest VOR, the magnetic model) and the storage; the
  nearest lists over the memory navdata (`NearestLists.test.ts`), the NRST menu (`pages/NearestMenuPage.test.ts`), the
  rank, the layouts, the continuous nearest and the scan through the nearest list (`pages/NearestPages.test.ts`),
  SET 6 (`pages/Set6Page.test.ts`), the SUA list over the memory navdata (`NearestSuaList.test.ts`), the pages of the
  menu (`pages/NearestSuaPage.test.ts`, `NearestFssPage.test.ts`, `NearestCtrPage.test.ts`), the order of the
  calculation tickables (`Wiring.test.ts`), the engine's GPS SimVars and the outputs (`Navigation.test.ts`, Core 14),
  the lamps (`Lamps.test.ts`), the RS-232 LVar (`Rs232Transmitted.test.ts`), the aircraft's power (`Power.test.ts`), the
  hot swap (`HotSwap.test.ts`), the overrides (`Overrides.test.ts`), the live status column
  (`StatusColumn.test.ts`), the deviation indicator (`controls/DeviationIndicator.test.ts`), NAV 1
  (`pages/Nav1Page.test.ts`), the Direct To page (`pages/DirectToPage.test.ts`) and the arrow of the active waypoint
  on the waypoint pages (`pages/ActiveArrow.test.ts`); the boot's wait and its failed self test (`Boot.test.ts`), the
  power cycle with the Direct To and the first page (`PowerCycle.test.ts`), the message page and MSG
  (`pages/MessagePage.test.ts`), the course message (`CourseMessage.test.ts`), NAV 2 (`pages/Nav2Page.test.ts`), the
  Save page (`pages/SaveWaypointPage.test.ts`) and NAV 3 (`pages/Nav3Page.test.ts`); the plans' storage, their
  restore with its hang and the wipe of data that does not parse (`Flightplans.test.ts`), the FPL pages
  (`pages/FplPage.test.ts`), the make-room question (`pages/FplMakeRoomPage.test.ts`), the waypoint type page
  (`pages/WaypointTypePage.test.ts`), the ACT pages (`pages/ActPage.test.ts`) and SET 4 (`Set4Page.test.ts`); NAV 4's
  map dot by dot (`pages/Nav4Map.test.ts`) and its page, the range, the menu, the declutter, status row 3, the cursor,
  the scan and what is kept (`pages/Nav4Page.test.ts`), and its selection with an empty map (`PageSelection.test.ts`);
  the mode field (`ModeField.test.ts`), the OBS button with its cursor on the pages (`ObsMode.test.ts`), the reach of a
  manual variation (`Magvar.test.ts`), the messages of the modes and the variation (`ModeMessages.test.ts`), and SET 2's
  `Mag Var` (`Set2Page.test.ts`); the ALT button and the ALT pages cell by cell in each state and unit
  (`pages/AltPage.test.ts`), SET 9 (`Set9Page.test.ts`), the `StepField` (`controls/StepField.test.ts`), the altitude
  alert's tones and lamp (`AltitudeAlert.test.ts`), `Vnv Alert` (`VnavAlert.test.ts`) and the Self Test page's barometer
  and tones (`SelfTestPage.test.ts`); the CAL pages cell by cell from the trainer's maps, in both modes and in metric
  units (`pages/Cal1Page.test.ts`, `Cal2Page.test.ts`, `Cal3Page.test.ts`, `CalAirPages.test.ts`, `Cal7Page.test.ts`,
  `Cal8Page.test.ts`), and what a power cycle of 1 s and of 10 minutes keeps and resets of them
  (`CalPowerCycle.test.ts`); SET 3 (`Set3Page.test.ts`), SET 10 with `Low Bus Voltage` (`Set10Page.test.ts`), SET 11
  (`Set11Page.test.ts`) and the opacity of `.glow` (`Display.test.ts`), OTH 6 (`Oth6Page.test.ts`), the OTH pages in
  the four configurations (`OthPages.test.ts`), the fuel pages (`FuelPages.test.ts`), the fuel computer's wiring with
  the full fuel and the engine-running fuel on board (`FuelComputer.test.ts`), the air data pages
  (`AirdataPages.test.ts`), the Fuel on Board page in the start-up (`StartupPages.test.ts`), NAV 4's heading up
  (`pages/Nav4Page.test.ts`, `pages/Nav4Map.test.ts`), CAL 7 with the heading input (`pages/Cal7Page.test.ts`) and ALT 1
  and the Self Test page with an air data barometer (`pages/AltPage.test.ts`, `SelfTestPage.test.ts`); the airspace
  alert with its buffer, SET 7's switch and the lines in meters (`AirspaceAlert.test.ts`), SET 7 cell by cell in both
  units (`Set7Page.test.ts`), `Data base Outdated` and `Recycle Power to Use` on each side of the effective date
  (`DatabaseMessages.test.ts`) and the two RAIM messages (`RaimMessages.test.ts`); APT 8, ACT 8 and the steps of an
  approach's selection with their cells, keys and `D Base` / `Expire` (`pages/Apt8Page.test.ts`),
  the load's placement, duplicates, messages, room and arc entry (`ApproachLoad.test.ts`), FPL 0 with an approach, its
  views from the trainer, its stops and its questions (`pages/FplApproach.test.ts`), the suffix in the status column,
  on NAV 1 and on the ACT pages (`StatusColumn.test.ts`, `pages/Nav1Page.test.ts`, `pages/ActPage.test.ts`), the
  approach over a power cycle (`PowerCycle.test.ts`), ALT 1's ESA and CAL 1's trip with an approach
  (`pages/AltPage.test.ts`, `pages/Cal1Page.test.ts`) and the Direct To in the approach modes
  (`pages/DirectToPage.test.ts`); the GPS APR switch with `No Apr` / `In Fpl`, the lamps and FCS LOC ENG against the
  mode (`ApproachModes.test.ts`, and the switch of a disabled unit in `HotSwap.test.ts`), the six approach messages
  with their texts (`ApproachMessages.test.ts`), OTH 1's `DEGRD` by the mode (`Oth1Page.test.ts`) and NAV 1's scale in
  ARM and ACTV (`pages/Nav1Page.test.ts`), the approach's variation on NAV 1, FPL 0 and the waypoint pages with its
  messages, against `MagVar` at the airport computed by the test (`ApproachVariation.test.ts`), the course message of a
  load (`ApproachLoad.test.ts`), the use page with its cells, keys and ways in (`pages/ApproachWaypointUsePage.test.ts`)
  and the Direct To default around the missed approach point with its suffix (`pages/DirectToPage.test.ts`); `MOVE?`
  and `No` / `Intcpt` on FPL 0's arc entry (`pages/FplApproach.test.ts`) and in NAV 4's scan field
  (`pages/Nav4Page.test.ts`), NAV 4 with an approach read by `mapRows` against pixels the test computes by `geo.ts` (the
  arc solid and as a curve, also after a change of the range, its dashed part, nothing from the MAP on, the bare labels,
  the Direct Tos, AUTO past the MAP and its 30 NM in approach arm; `pages/Nav4Map.test.ts`) and `ARC` with its radial and the forced DTK
  (`pages/Nav4Page.test.ts`, the VOR given a published variation other than the model's); and OTH 3 over spies on the
  receiver's prediction context, so that the series' own code runs, its expected intervals literal strings
  (`Oth3Page.test.ts`: the cells, the defaults and their refresh, the entries, the next day, the screens, the series and
  the tick order); APT 7 and ACT 7 with both screens, the order, `No SID/STAR`, the cursor and `D Base` / `Expire`
  (`pages/Apt7Page.test.ts`, `pages/ActPage.test.ts`), the steps of a SID's and a STAR's selection in each type's
  order with the skips, CLR back and the late answers (`pages/SidStarSteps.test.ts`), the questions and the load by
  the panel (`SidStarLoad.test.ts`), FPL 0 with all three procedures: the headers, `CHANGE` and `DELETE`, the entries
  into a SID or STAR with their type, the deletions, the last row, CLR on an arc's fixes and their separator, the room
  by the entry's type and the fly-over question (`pages/FplSidStar.test.ts`), NAV 4's CLR on the fixes of a STAR's and a
  SID's arc (`pages/Nav4Page.test.ts`), the SIDs and STARs over a power cycle (`PowerCycle.test.ts`) and the use page
  with a SID's and a STAR's copy (`pages/ApproachWaypointUsePage.test.ts`). The unit stage has the load's placement,
  duplicates and room (`data/ProcedureLoad.test.ts`, over a fake engine), the SID and STAR names
  (`data/navdata/ApproachTexts.test.ts`) and the world of `sidStars.ts` (`harness/sidStars.test.ts`). Session 21's: the
  planner `kln89` (`FlightplanMirror.test.ts`), the EFB route (`EfbRoute.test.ts`) and the temporary waypoints
  (`TemporaryWaypoints.test.ts`), with the planner's content in the unit stage (`data/PlannerContent.test.ts`);
  Core 19 has their cases.

- **flight** (happy-dom): `test/flight/`. Behavior over minutes of simulated time: a powered unit with its fix, an
  aircraft and a pilot over the core's `klncore/testing/flight/` (`Aircraft`, `World`, `geo`, `pilots`, the
  recorder). `test/harness/flight/Flight.ts` is the KLN 90B's `Flight` without what the KLN 89 lacks (the roll
  steering output, and with it the KLN 90B's coupled autopilot and the heading input it needs) and without the jump:
  `Flight.start({world, aircraft, pilot})`
  boots through `poweredUnit` at the aircraft's position over the world's facilities, with `UNREAD_COURSE_PANEL`
  (`Input.ObsSource` 0) unless the flight names a panel, because the core's `Aircraft` drives NAV 1 by the GPS and the
  unit would otherwise read its course (`READ_COURSE_PANEL` reads it), flies the pilot at 16 Hz
  (default `navModeAutopilot`, which flies on `GPS WP CROSS TRK` and `GPS WP TRACK ANGLE ERROR`), and offers `fly`,
  `flyUntil` (with a `stepSeconds` for a finer poll), `teleport`, `nav` (a `NavView` of the engine), `monitor` and the
  built-in monitors (no error, no SimVar unit error, no `console.error`, finite GPS outputs). A failed flight writes
  its recording to `test/flight/__output__/` (gitignored). `test/harness/flight/FrontPanel.ts` has the pilot's
  operations: `directTo(ident)` (D->, the ident typed, ENT, ENT) and `recenter()` (D->, ENT). `DirectTo.test.ts` flies
  the Direct To, its alert with turn anticipation on and off, past the waypoint, the recentering, a fix lost and the
  outputs (the TO flag, the RMI bearing and the WPT lamp before the waypoint, FROM past it);
  `Messages.test.ts` the course message of a Direct To and NAV 3's departure and flight time from a standstill;
  `Flightplan.test.ts` a stored FPL 0 of four VORs: the sequencing, the turn's lead with anticipation on, the alert
  about 20 s before the turn with it on and about 36 s before the waypoint with it off (switched on SET 4 by the
  panel), the sequencing at the abeam line with it off, the course message at each turn, and a Direct To to a later
  waypoint of the plan continuing the plan after it; `Nav4.test.ts` NAV 4 while FPL 0 is flown: AUTO narrowing as the
  next waypoint nears and widening at the sequencing, and the legs drawn following the active leg out of a Direct To
  to a plan waypoint; `ObsMode.test.ts` Leg to OBS before a waypoint and past the last one, OBS to Leg on the FROM
  side (before and past the waypoint, onto the nearest leg) and on the TO side, each with the deviation, the outputs
  and TO/FROM, and the course read from the indicator followed as it turns; `ToFromTurn.test.ts` TO through an anticipated turn; `Vnav.test.ts` a VNAV descent to
  a waypoint of FPL 0 with an offset, entered through the front panel, through NAV 1's `Vnv Off`, the countdown, `Vnv
  Alert` about 90 s before the start, the advisory altitude the pilot follows and the end with its reset; and
  `AltitudeAlert.test.ts` a climb to the selected altitude and a descent out of the warn band with the three, two and
  four tones and the lamp, the sim's report of each tone's end emulated 200 ms after it; `CalWind.test.ts` CAL 7's
  wind every second through a tailwind and a headwind, the core's `Aircraft` having no wind, so that it flies the
  ground vector of a triangle the test computes from plain vectors; `AirspaceAlert.test.ts` a flight into a restricted
  area with `Airspace Alert` before the boundary and `Inside SUA` after it, none above it, the buffer's stretch and
  the 2 NM beside an area; `Approach.test.ts` approaches loaded by the front panel and flown at 120 kt over the
  approach world placed in the flight's `World` (design of session 19a, section 12): the arming at 30 NM with the ramp
  to 1.0 and `Press ALT To Set Baro`, the activation 2 NM before the FAF with FCS LOC ENG and the ramp to 0.3, the IAF
  that is also the FAF going straight to the leg to the MAP (the trainer), no sequencing past the MAP and D-> there
  flying the missed approach in ARM, `If Required Select OBS` before an IAF with a hold and not in OBS mode, the
  cancels (the switch in ARM and ACTV, D-> and OBS in ACTV, the approach deleted in ARM and ACTV, each checked at once
  and after a calculation, since the controller arms within 30 NM by itself), the integrity cases by a spied solution
  (the gate refused and retried, RAIM lost in ACTV, the flag and the switch), and the airspace alert's silence in ARM;
  a monitor holds the lamps and FCS LOC ENG every second. `DmeArc.test.ts` flies KAUW `VOR/D 12` by its DME arc from
  AUW's 020 radial (design of session 19b, section 12), and from its 100 radial, 160 degrees round to CF12 (#591), every
  expectation from `geo.ts`: the intercept at the load, `ARC` and the forced DTK by a monitor every second while the
  arc's entry, its end fix and the FAF are active, TO along the arc with the aircraft on the circle, the turns onto the
  arc and at CF12, ARM, ACTV and the MAP; `MOVE?` on FPL 0 on a heading toward the arc, with the engine's DTK and
  distance on the new entry and the new intercept flown; and the course message after the pilot's Direct Tos and at
  the leg changes, never along the arc and not at the load. `SidStar.test.ts` (design of session 20, section 11) flies
  a plan loaded by the front panel from KUGN's runway 05 to KMKE's missed approach point: the SID `UGN7` with its
  fly-over fix VOLON, which is not anticipated, an en route waypoint, the STAR `TRUDO1` with a waypoint the pilot
  inserts into it and a Direct To to one of its rows, and `NDB 01L` with ARM, ACTV and the MAP; the whole sequence of
  active waypoints with their leg types is a literal. Its titles are short, because the core's recorder names its
  output after the test's full name, which Windows refuses past its limit of a file name. The core's `Aircraft` climbs
  and descends at its `verticalSpeedFpm`.

A behavior gets its test at the cheapest stage that sees it. The core's own
classes are tested in `klncore`.

**The harness** (`test/harness/`):

- **`boot.ts`:** `bootUnit(options)` boots a `KLN89BCore` on the fake clock. Its options (`BootOptions`):
  `panelXml` (default `MINIMAL_PANEL_XML`, the unit's instrument without a key), `storage` as an earlier session left
  it, `atcModel` (default `TEST`), `facilities`, the navdata the unit sees through the core's `MemoryFacilityClient`
  (default none), `airspaces`, its airspaces (the core's airspace builders; default none), `airspaceSearchDelayMs`, how
  long each boundary search takes on the fake clock (default 0), `facilityClient`, a client in its place for one that hangs or fails, `navdataRange`, the cycle of
  the navdata (default the core's `DEFAULT_NAVDATA_RANGE`), `beforeInit`, a hook before `init`, and `engineRunning`
  (default false: the unit boots off; true powers it on at once, without the start-up), `waitForBoot` (default true:
  `bootUnit` returns once the boot is done; false for a test whose facility client holds the restore of the last
  active waypoint back, which finds the boot's promise in `HeadlessUnit.booted`), and the receiver's: `position`,
  the sim's position and the stored last position (default none, 0/0), `routeManager`, the core's `FakeRouteManager`
  (`@klncore/testing/efb`, with `efbRoute`, which builds a route) as the EFB's route manager (without it the
  platform's `getRouteManager()` never answers, as in a sim without an EFB; `poweredUnit` and `startedUnit` pass it on), `almanac`, whether a current almanac is stored
  (default false), `fastGps`, the stored `fastGpsAcquisition` (none by default, so the unit is on Fast; a test of the receiver's search gives false), `simulatedGps`, which opts in to the simulated
  measurement instead of the exact one, and `seed`, the seed of `Math.random` (default 1). The platform of the boot gives a level
  antenna and `mulberry32(7)` for the signals, and `test/setup.ts` installs the core's fake XHR over `kln89/resources`,
  serving the ephemeris generated from the frozen sources. It throws when the boot published an error. It returns a `HeadlessUnit`: the core, the front panel, the screen, `ticks(count)` to advance
  by display ticks, `advance(ms)` to advance by milliseconds (for the start-up's timer, whose times are not on the
  display ticks), `storage()`, the published `errors` and `navdata`, the memory navdata over `facilities` and
  `airspaces` with its record of the boundary searches (`boundarySearches`; unused with `facilityClient`), and
  `props()`, the props the boot published (it throws before the boot is done). The unit is torn down when the test
  ends, with the
  repository's singleton and the SDK's static caches (`clearStatic`, `clearStaticCaches` of
  `@klncore/testing/sim/staticCaches`).
- **`sounds.ts`:** `recordSounds(unit)`, the core's recorder (`@klncore/testing/sounds`) over the unit's bus and
  `props.audio`: the ids of the tones the unit requests from the moment it is installed, and `finishAll()`, which
  reports the end of every tone as the sim would, so that a pattern plays through.
- **`satellites.ts`:** `keepSatellites`, `removeSatellite` and `restoreSatellite` take satellites away from a unit with a
  fix and give them back (the SDK's inhibit; the rows change after `RELEASE_MS`, 5 s), and `fixSnrs` sets the SNRs the rows
  read. The tests of OTH 2 use them.
- **The navdata fakes** are the core's (`@klncore/testing/navdata/`): `MemoryFacilityClient` and the builders
  `airport()`, `vor()`, `ndb()` and `intersection()`, as for the KLN 90B (kln90b/test/README.md).
- **`render/screen.ts`:** `Screen` reads the display (`.kln89b > .glow > .screen`) by position. `text()` gives the four rows
  of 23 characters; `mask()` the same shape with `.` normal, `U` underlined, `u` the underline alone, `I` reverse
  video and `B` dark; `pageBarColumn()` the dot column of the page bar, or null. It throws on what
  the stylesheet cannot place or the pilot cannot see as the reader does: a cell written twice, an element with two
  of the four font classes (UI 5), a positioned element without both attributes, off the screen or inside another,
  text past the last row or column, text outside a positioned element, and text hidden by other means than `d-none`.
  `mapText()` and `mapMask()` read the shifted grid of NAV 4's text (UI 5), which `text()` and `mask()` leave out; the
  reader throws on a shifted element outside cells 7 to 22, two in one cell, one of another grid or inside a placed
  element, and a drawn shifted cell over a drawn cell of a text row it covers.
  It is plain DOM code without imports, so that the sim debugger can run it in the sim one day.
- **`render/map.ts`:** `mapRows()`, the 40 rows of NAV 4's map as its grid was computed last (`#` lit, `.` dark; read
  from the grid, since happy-dom has no 2D context and nothing is painted), and the parts an expected map is drawn
  from: `blankMap`, `stamp`, `center`, `label` (only the letters the trainer showed), `column`, `rowsOf`, `litBox`,
  `part`, and the symbols written out as the trainer shows them (`DIAMOND`, `AIRPLANE`, `SQUARE`, `VOR_BOX`, `PLUS`).
- **`FrontPanel.ts`:** the power knob, the seven buttons, CRSR, the GPS APR switch, the two knobs by clicks, and
  pulling and pushing the inner knob, each sending the event of `src/HEvents.ts`. It advances no time. Keyboard mode
  goes through the hidden input's DOM events: `keyboard()` sends `EVT_KEYBOARD`, `type(text)` types letters, digits
  and blanks (it throws on anything else), `key(name)` a named key (Enter, Delete, Escape and the knob keys),
  `keyCode(code)` a raw key code, `numpad(digit)`, `clickCell(row, column, button)` a click on a cell, and
  `blurKeyboard()`.
- **`navdata.ts`:** `testDatabase()`, the facilities the waypoint tests share (VORs, two of them not in the database,
  NDBs, intersections and airports, some with the same ident; the airports with runways, frequencies and approaches of
  each kind the airport pages show, heliports, a military and a private field, as its comment lists them), and `duplicateWaypoints()`, the longer lists of the
  Duplicate Waypoint page. A test adds to it rather than building facilities of its own. For NAV 4: `MAP_HOME`, where
  the map's tests put the aircraft, `mapPixelPoint(x, y)`, the point on a map pixel at 10 NM north up, and
  `mapWaypoints()`, the waypoints on the pixels its comment lists, with the nearest VORs and airports on
  `MAP_NEAREST_PIXELS` and `MAP_TENTH_PIXEL`.
- **`GatedFacilityClient.ts`:** a facility client over the memory client that holds the searches and loads back while
  it is closed, until the test releases one by its description (`search <prefix>`, `get <ident>`) or all; nearest
  sessions pass through. The tests of late answers use it.
- **`userWaypoints.ts`:** `addUserWaypoint(props, ident, lat, lon)` adds a user waypoint to the unit's repository as a
  creation does, so the persistor writes its slot and the scan list takes it.
- **`geo.ts`:** the expected values of INT 2 and USR 2, computed independently of the unit's code: `fromTo` (the great
  circle bearing and distance), `destination` (the point at a bearing and distance, on the sim's earth by default),
  `expectedRows` (rows 2 to 4 for a waypoint seen from a reference), and `heldReferenceSearches`, which replaces the
  unit's nearest VOR search by one whose answers the test gives.
- **`approaches.ts`** (session 18): `approachWorld()`, the trainer's Chicago airports and fixes as facilities of their
  own, apart from `testDatabase()` so that no other test's scan changes (ruling R1 of session 18): KUGN with NDB 23
  (its IAF, FAF and MAHP one fix) and RNAV 05 (an ident of five letters), KMKE with NDB 01L and 07R, KAUW with VOR/D 12
  (three transitions, two of them DME arcs, its coded fixes carrying the airport in their ICAO) and the circling NDB-B
  and VOR-A, KENW whose RNAV 25 ends with its MAP, KNOA without approaches and C29 for an en route waypoint; a test
  boots with `testDatabase()` and the world's `facilities`; `approachLegs` converts an approach through
  `props.sidstar`, `setApproach` sets one into FPL 0 in one batch, `showApt8` shows APT 8 of an airport, and
  `loadApproachByPanel` loads one by the front panel, answering the replace question and leaving a room question to
  the test, and `deleteApproachByPanel` deletes FPL 0's by its header's `DELETE APPR?`. Session 19a added KRAC
  `RNAV 04`, a test airport of its own, not the trainer's: its IAF `RACIA` has a hold (an `IF` and an `HF` leg, which
  the conversion turns into the IAF's `askObs`, #219), its FAF `RACFF`, its MAP `RW04`, and no missed approach.
- **`sidStars.ts`** (session 20): `sidStarWorld()`, the approach world with SIDs and STARs at its airports, the
  positions plausible rather than the trainer's (ruling R1 of session 20: TRUDO1's RW01L route ends south of KMKE before
  MK, and KUGN's UGN7 ends toward TRUDO, so that one flight flies SID, STAR and approach): at KMKE the trainer's STAR
  `TRUDO1` with its four runways of different routes, the STAR `RYDER4` with two transitions and a DME arc around BAE,
  and the SID `MKE5` with parallel runways (`RW01B`, `RW19B`); at KUGN the SID `KENOS3` with two runways and two
  transitions, the flown SID `UGN7` with its fly-over fix VOLON, and the STAR `UGN2`; at KRAC a SID and a STAR of
  heading legs only, which the core does not recognize; KNOA without any. `sidStarLegs` converts a procedure through
  `props.sidstar`, `showApt7` shows APT 7 of an airport on a screen, and `loadSidStarByPanel` loads one by the front
  panel through whatever steps show, answering up to two questions.
- **`nearest.ts`:** `showNearest(unit, type, rank)` shows page 1 of the type with the waypoint of any rank of its
  nearest list as a nearest waypoint, as the menu does for rank 1; `moveAircraft(lat, lon)` moves the aircraft in the
  sim, which the receiver follows at the next calculation tick; `CALC_TICK` and `NM`.
- **`navigation.ts`:** `temporary(at)`, the temporary waypoint a Direct To flies from, `waypointAt(ident, at)`, a user
  waypoint outside the database where a test needs it, and `directTo(props, from, to)`, a Direct To set on the
  engine's active waypoint without the page, and `clearMessages(props)`, which removes every listed message, for a
  test that reads the prompt cells after a Direct To. **`render/deviation.ts`:** `decodeDeviation(text)` reads the
  deviation indicator's cells through the dots of the glyphs (the bar's dot column from the center, the triangle TO,
  FROM or none, `FLAG`), independently of `deviationText`, and throws on a picture that is none of them.
- **`flightplan.ts`:** `savedFlightplan(idx, legs)`, the storage of a plan's slot for `BootOptions.storage`;
  `setFlightplan(props, idx, legs)`, a plan loaded into `memory.flightplans` as the pages would; `fplRow` and
  `blankEndRow`, the expected text of a row.
- **`trip.ts`:** the trainer's trip of CAL 1 and CAL 2 (2026-12-09): OBK and GRB as user waypoints, GRB placed on the
  sim's earth at the trainer's distance and course from OBK, so that the page's numbers show as the trainer's
  (`OBK_AT`, `GRB_AT`), and not as VORs, which would change the VOR scan order other tests rely on;
  `tripUnit(page, storage)` boots a unit on CAL 1 or CAL 2 with them and the manual variation of 5 W, `enterIdent`
  enters an ident on Fr or To, and `page`, `cursorCells`, `whole4` and `esa5` read and format the page.
- **`waypointPages.ts`:** `showPage(unit, type, number)`, the page area's rows and mask (`pageRows`, `pageMask`) and
  `testFacility`. **`identEntry.ts`:** `SET5_KEY`, the storage key of SET 5, and `typeIdent`, an ident entered in an
  untyped field by the knobs.
- **`pages.ts`:**
    - `poweredUnit(options)` boots a unit with the engine running, so that it shows the frame at NAV 1 without the
      start-up, waits one display tick and returns it with the props. **The receiver has its fix:** the forced acquisition
      of the engine-running start runs within that tick, before any calculation tick. By default the aircraft is at
      `HOME` (47 N, 8 E) with a stored position there and a current almanac. The tests of the frame use it.
    - `poweredUnitWithoutFix(options)` is a powered unit whose receiver then loses its fix and its memory: the almanac
      and the ephemeris are erased and the search starts again, an almanac search of many minutes. It throws if the fix
      remains. It stores Real acquisition unless the test gives `fastGps`. A test of a page that sets the clock or the position uses it, because a fix replaces both at the next
      calculation tick. `loseFix(props)` takes the fix away from a unit that has one.
    - `startedUnit(options)` boots a unit that is off, powers it on by the knob and advances `START_UP_MS` (24340), the
      end of the start-up: the unit shows the Self Test page. A position and an almanac are stored by default, so the
      receiver searches warm and has no fix yet.
    - `powerCycleToFrame(unit, offMs)` turns a powered unit off, waits `offMs` (default 0; the power supply's clock is
      `Date.now()`, so an off of more than 5 minutes drops a Direct To) and on by the knob, runs the start-up and
      closes the start-up pages with one ENT each (Self Test, Initialization, Data Base, for an approval other than
      VFR), for the tests of what is kept over a power cycle. The frame shows at its first page (Core 1).
    - `mainPage(unit)`, `showTestPage` and `showOverlayTestPage`; `flashLooks(unit)`, one flash cycle of four display
      ticks with the masks of the lit ticks and the dark tick; `editorsUnit()`, a powered unit with the
      `EditorsTestPage` and the cursor on its date; `measureEditorsUnit()`, the same with the `MeasureEditorsTestPage`
      of the radial and the distance editor; `enterDigits(unit, digits)`, digits typed part by part into the editor
      that has the cursor. `NAV1_EMPTY`, the page area of NAV 1 with nothing active, which a power-on shows first
      without a last active airport,
      and `nav1Frame(groundspeed)`, the whole screen of it.
    - Test pages outside the tree: `FieldsTestPage`, `ScanTestPage` (it also records the pull and the push,
      `shownAgain` and `uncovered`), `NoFieldTestPage`, `ScreensTestPage`, `StatusRowTestPage`, `StatusFieldTestPage` (a field lent to
      status row 3), `MapGridTestPage` (text on the shifted grid only), `ActiveWaypointTestPage` (a page that shows the active waypoint, as NAV 1), `NoBarTestPage`,
      `InnerKnobTestPage`, `FullScreenTestPage`, `FullScreenFieldsTestPage`, `CursorOnCyclicTestPage` (a cyclic field
      with the cursor before the first render), `EditorsTestPage` (every editor and the zone select on one
      full-screen page, wired as the Initialization page wires its date and time) and `PlaceholderTestPage`, the
      placeholder page every slot had until its session built it (one cyclic field in row 2, `>Not built yet` and
      `>Session 20`, the page id `APT 1`), kept since session 20 removed the last one for the generic tests of the
      cursor and the page stacks (`Cursor.test.ts`, `PageStacks.test.ts`).

# Working assumptions

No source settles these: neither the guide nor the trainer nor a video of a real unit. Each is taken from the
KLN 90B, read from a figure where nothing better shows it, or chosen, and marked as an assumption in the code:

- The ride-through of a power loss for 1.5 s, from the KLN 90B's maintenance manual. It comes with the shared
  `PowerSupply`; no source says the KLN 89B has it.
- The display tick of 250 ms, the KLN 90B's. The calculation tick of 1 s and the fast tick of 0.1 s are the trainer's (2026-12-28,
  2026-12-29).
- The cells of the Self Test page's row 1 with an altitude input, read from figure 3-4 (`SelfTestPage.tsx`), and
  dashes for an altitude that is missing, which the figure does not show.
- The selected course of the Self Test page shows north as `360`, as the KLN 90B shows courses.
- The Initialization page's `Ok?` gives the position to the receiver only when the pilot entered one. The trainer's
  program always does; whether a real receiver starts its search again for the position it already has is not known
  (`InitializationPage.tsx`, #639). The page starts from the receiver's position, so after a fix on the Self Test page it
  shows the aircraft's, where the trainer's program still has the stored one.
- The Initialization page's reference: the reach of 200 NM, the KLN 90B's nearest reach (`ReferenceAirport.ts`);
  blank without an airport in reach; and without a reference the degree sign, `Fr` and the distance unit blank too.
- The hemisphere of an open latitude or longitude entry starts on `N` or `W` whatever the old value: the trainer was
  seen from N and W only.
- An offset of LCL entered beyond 12:00 (`+12:30`) is clamped to 12:00: what the unit does was not seen
  (`OffsetEditor.tsx`).
- The VFR page: that a KLN 89B configured for VFR shows the KLN 89's page of the Self Test video, and that CRSR does
  nothing on it, as on the Data Base page.
- The Data Base page's date is a calendar date in UTC, independent of the selected zone.
- A scratchpad message of one line: centered on row 3 of the status column with row 2 blank. The trainer has shown
  only messages of two lines, and every entry of the scratchpad table in its program file has two rows (the trainer
  record, 2026-12-06); no KLN 89 text of one line is known.
- The Direct To survives a power-off shorter than 5 minutes, the KLN 90B's rule (the maintainer, 2026-12-06): the
  trainer does not model the time off. The calls of session 8b are listed in the roadmap.
- The choice of a cyclic field survives a page change. The guide does not say; NAV 1 would be awkward otherwise.
- SET 2's time with the cursor on it: the guide says on 3-61 that hours and minutes appear in inverse video. The
  trainer shows them underlined, with only the active part of an open entry in reverse video. The guide's sentence is
  taken for loose wording (`Set2Page.tsx`).
- An invalid date on the Initialization page closes the entry with the old date and shows no message, because that
  page has no scratchpad. The trainer was not checked for this case there; on SET 2 it shows `Invald` / ` Ent  `
  (`Editor.tsx`, `InitializationPage.tsx`).
- The pulled inner knob never pops a pushed page: the trainer evidence of the pop rule covers the outer and the inner
  knob only.
- The calls of session 4 (its design, section 11): the fill-in in alphanumeric order with digits first, across the
  types, where the trainer's own order differs; `Dup Ident` at an entry and not at a scan step, the nearest waypoint
  first and the other by the scan in the list's order; the look-ups without a fix from the last known position; the
  Duplicate page's scrolling and its count on the first visible row; the Duplicate page as a full-screen page during
  the start-up; the bearing line without a fix as dashes; an approved waypoint does not become its type's current one,
  except by the approval's outer knob and CRSR; a waypoint page before its list answered; `NoSuch Wpt` staying until
  the next input; no keyboard mode on the start-up pages; ENT waiting for a fill-in that has not answered; any digit
  toggling OTH 2's deselection; `*KYBD*` steady, as `*CRSR*` is (the maintainer
  made it flash on 2026-12-09).
- The calls of session 5 (its design, section 11): HELIPORT before MILITARY before PRIVATE; a half-hour zone cut to
  the whole hour; `GPS` for GPS and RNAV approaches, LOC, LDA and SDF as non-precision, visual and unknown types as
  none; a TMA or CTA by its name before its class; a zone never answered leaving row 1 of APT 3 blank;
  `*No Runway Data` in row 1; the sim's order of the frequencies, HF from cell 14 and an unknown type blank; `-----m`
  in meters; `No Matching` on APT 4 to 6 also before the list answered; the space bar typing a blank; the cursor
  staying on a remark line after `Full`; a late answer dropping an open remark line; ENT on an untouched blank line storing a blank remark; the rule of a runway
  numbered by true heading.
- The calls of session 6 (its design, section 11, and the build): the L/L template entered longitude first creates at
  the ENT that completes both; on the pushed creation page a typed ident a user waypoint has goes to its approval, the
  pulled knob with the cursor off does nothing, and CRSR back on starts on ident cell 0; the outer knob's cancel of an
  open entry on the pushed creation page, and that of a key that covers it (#718), which no test can observe because the
  field's page goes too, kept for parity with the approval; after a `Rad`
  or `Dis` edit USR 2 keeps the reference shown, and the nearest VOR comes back with a new page; a `Dis` entry with an
  undefined radial taken without a move; the bearing line at the waypoint's own position showing 0 on every waypoint
  page; on OTH 4 and OTH 5 a row under the cursor with the prompt look, ENT and the inner knob doing nothing on a row
  without the question, the outer knob clockwise dropping the question and moving down, and a list that shrinks below
  its scroll showing its last entries.

- The calls of session 7a (its design, section 11, and the build): the first search of each nearest list at the first
  calculation tick after every power-on, by a request; a
  waypoint that left its nearest list not regaining its rank; one step per click inside the nearest list; the cursor on
  the first ident cell when its field of the nearest layout vanishes; the lists searched around the last known
  position without a fix; NRST over a pushed page, and NRST doing nothing during the start-up; SET 6's defaults,
  1000 ft and `ANY`; the shown length rounded to 100 of the unit and used as the filter; `*No Runway Data` as the
  runway row of a nearest airport without runways; the placeholder of `SUA?`, `FSS?` and `CTR?` with its text and its
  CLR; no follow of the continuous nearest when the parked airport left a list that is not empty; ENT on a waypoint choice closing every
  pushed page, an approval or a Duplicate list in progress included; no key doing anything on the menu in keyboard
  mode; a click while the step out of the nearest list loads chaining from the scan list's first entry, and a
  counter-clockwise click then going back to the last rank.
- Session 14 (its design and the ledger of its build): the bound of 3 s a tone after which the alert lamp goes dark
  and the rest of a pattern is dropped, when the sim never reports a tone's end; `Altitude Fail` listed from the
  approval of the Self Test page's `Ok?` on; ALT 2's offset capped at the next leg's whole NM less 1, from one trainer
  reading; a climb on ALT 2 mirroring the descents the trainer showed (the sign `+`, the knob clockwise); the trainer's
  VNAV, which the maintainer ruled unreliable, gives the layout and the input only, and the guide and the KLN 90B's
  rules give the rest. The calls of session 14 are listed in the roadmap.
- Session 15 (its design and the ledger of its build): `Leg` a stop on CAL 2, 5, 6 and 7, which the trainer was not
  read for; CAL 4's barometer range taken from ALT 1's; the meters of CAL 4 and 5 by 0.3048 where one low trainer
  reading fits 3.28; CAL 7's wind rounded, CAL 8's minutes truncated as the KLN 90B's (the trainer's readings
  disagree); CAL 7 without a fix and the CAL pages without one, which the trainer, simulating no satellites, cannot
  show; the head- or tailwind as the trainer's groundspeed less the TAS, where the guide's figures 4-91 and 4-92 read
  as a component. The calls of session 15 are listed in the roadmap.
- Session 16 (its design and the ledger of its build): the formats of the fuel and air data values, which the trainer
  showed only as dashes, from the guide's figures in the widths of the trainer's dashes; the fuel pages' groundspeed
  threshold, the engine's 2 kt of an ETE; the curve of the brightness, the maintainer's tuning in the sim, not the
  guide's; the engine-running fuel on board from the aircraft's fuel; the end of
  SET 3 at `Data Loader Not Ready`, whose place on the screen is a call. The calls of session 16 are listed in the roadmap.
- Session 18 (its design and the ledger of its build): APT 8's order, the approaches to a runway first and then the
  circling ones, each part alphabetical (ruling R6); the circling DME names `VOR/D-` and `NDB/D-`; the room
  question asked again with a new count (R7); the suffix of an ident of five letters in cell 16 on ACT row 0.
  The calls of session 18 are listed in the roadmap.
- Session 19a (its design and the ledger of its build): the approach's variation, the SDK's `MagVar` at the approach's
  airport (the maintainer's decision; the trainer's different values per copy are not modeled), and the closed list it
  reaches; FPL 0's approach rows by it whenever the approach is loaded; the GPS APR switch over any page and the message
  page, and nothing during the start-up pages; FCS LOC ENG 0 during the self test; `DEGRD` by the mode's alert limit;
  the use page's keys of ruling R5 and its entries without an intermediate fix; the fly-over page's title `Used as:`.
  The calls of session 19a are listed in the roadmap.
- Session 19b (its design and the ledger of its build): `ARC` and the forced DTK also while the arc's entry is active
  within 30 NM of the arc's circle; the radial by the VOR's published variation, `000` at north (ruling R4); the core's
  dash pattern for the arc's dashed part; AUTO without the leg after the MAP; the Direct To's line to the MAP drawn;
  `No` / `Intcpt` without a track by the recomputation's own track; OTH 3's destination without a use page or a
  creation, its `RAIM Info` / `Not Available`, its intervals' cells and its fields on the first screen only, all from
  the guide's figures where the trainer, simulating no satellites, showed no result. The calls of session 19b are
  listed in the roadmap.
