# The KLN 89's architecture in brief

One dense pass over the wiring: the boot, the power, the ticks, the outputs, the UI page by page, the settings and the
display. It was the sections "Architecture in brief" and "The display and its font" of `CLAUDE.md` until session 22
(2026-12-12). **Read the block of the area you work in.** [architecture.md](architecture.md) is the full reference,
and [font.md](font.md) the display's.

- **Boot:** `KLN89B.tsx` (a thin `BaseInstrument`) creates `KLN89BCore`, whose `init()` parses the aircraft
  configuration, builds the page manager, the inputs, the receiver, the `BatteryPowerSupply` over the core's `PowerSupply` and the core's `TickController`
  (with the display tick only, so that the Power-On page flashes while the boot waits), then the navdata access,
  restores the user waypoints, **awaits the last active waypoint and the flight plans together** (the core's
  `restoreLastActiveWaypoint` and `FlightplanStore.read()`, as the KLN 90B's boot does; `KLN89BCore.restoreStoredData`),
  and only then builds the volatile memory over the engine's state, the clock, the services and
  the calculations, and publishes `propsReady` with **`PageProps`**
  (`src/pages/Page.tsx`), the one services bag every page and control receives. Beside the bus, the settings, the page
  manager, the hardware and the memory, the bag holds `gps` (the core's receiver), `unitFormat`, `clock`, `timezones`,
  `airdata`, `indicator`, `database`, `facilityLoader`, `sidstar` (the core's `SidStar`, which converts the sim's
  procedures into legs and filters those the unit cannot fly, built with the KLN 89's names `KLN89B_PROCEDURE_NAMES`
  of `data/navdata/ApproachTexts.ts`), `facilityRepository` (the core's repository of the user
  waypoints, which the loader reads them from and the USR pages and OTH 4 change), `referenceAirport`, `scanlists`
  (the core's `Scanlists`, of which the unit builds the APT, VOR, NDB, INT and user waypoint lists), `magvar`
  (`data/navdata/KLN89BMagvar.ts`, the KLN 89's subclass of the core's `KLNMagvar` over `memory.magvar`, a
  `KLN89BMagvarState` with the manual mode: in Auto the model inside N 74 / S 60 and true north outside it, in manual
  the pilot's value everywhere and kept inside the coverage, a VOR's published variation for its radials and for the
  OBS course to it (`referenceMagvar`, `getMagvarForObs`, `usesPublishedVorVariation`), and the manual value for FPL 0's
  DTK column; while the active waypoint is one of an approach in FPL 0 (`activeApproachAirport`, which `KLN89BCore`
  passes in; `usesApproachVariation`) the approach's variation, the SDK's `MagVar` at its airport, cached for one
  airport (`approachMagvar`), through the core's two hooks `getNavigationMagvar` (the engine's DTK, bearing and track in
  Leg mode and its outputs) and `getMagvarForLeg` (FPL 0's rows of an approach's legs, loaded or active), and through
  `getMagvarForObs`, while `getCurrentMagvar` keeps the variation at the aircraft or the manual value for every other
  caller (design of session 19a, section 8); APT 4's runway numbers ask the model itself; the pages that measure from a
  reference ask `props.magvar.referenceMagvar`, never the core's static method), `nearestVor` (the nearest VOR of the
  database, for `Ref` of INT 2 and USR 2), `remarks` (the core's `RemarksManager` over 100 slots of
  `KLN89BUserRemarkSettings`, whose
  `REMARK_LINE_LENGTH` is the one place that names the line length), `nearestUtils` (the core's, built with
  `{vorSearches: false}`, so it opens no VOR session; the boot opens its airspace session in the background, the airport
  pages use only `getAirspacesAt`, and a call before its init has answered fails) and `nearestLists`
  (`data/navdata/NearestLists.ts`: the five nearest lists over the core's `NearestList`, APT, VOR, NDB, INT and USR,
  around `gps.coords`, every 16 s, the order set only by a search; the APT list with the criteria of SET 6, the INT list
  asking for 30 and dropping the coded terminal points, the USR list over the repository alone, which follows the
  repository's changes: a search at the next calculation tick, and no waypoint the repository no longer holds in the
  meantime; the APT list filters again when the altitude unit of SET 8 changes) and `nearestSua`
  (`data/navdata/NearestSuaList.ts`: the five nearest special use airspaces around `gps.coords`, through a boundary
  session of its own, whose answers the core's `buildBoundaries` builds, every 16 s, the order set only by a search; the types by the core's `SuaRules.ts` and the names by
  `data/navdata/SuaTexts.ts`, the sim's copies and sectors grouped into areas by the core's `AirspaceAreas` with the
  unit's `SUA_SECTOR_KEY`; the sectors beyond its circle from the core's `AreaCompletion`, which it shares with the
  airspace alert, so that a listed area grows until it is whole, #699). **Its
  radius adapts,** because the sim hands an answer over in one piece and stalls the frame in proportion to its size (a
  first answer at 100 NM around London stalled about half a second): 25 NM at every power-on and after a jump of more
  than 10 NM, doubled at once while fewer than five areas lie within it, up to 200 NM, and halved when the fifth lies
  within half of it. `nearestCenter` (`data/navdata/NearestCenter.ts`) searches the Center at `gps.coords` every 16 s,
  through a boundary session of its own (#654). `modeController` is the core's `ModeController` of the navigation engine, which arms an approach in
  FPL 0 by itself within 30 NM of its airport and activates it 2 NM before the FAF (5-2, 5-3; design of session 18,
  section 9a), which the GPS APR switch (`EVT_APPR_ARM`) arms, disarms and returns from ACTV to ARM through
  `armApproachPressed` (`MainPage.approachArmPressed`: no page is asked, it acts over any page of the frame and over the
  message page, which stays open, and does nothing during the start-up pages; design of session 19a, section 5), and
  which the OBS button switches through `setExternalObsMode` (the KLN 90B's GPS CRS switch, which also enters the hidden
  OBS mode; `KLN89BCore` shows its `navMessage` `noActiveWaypoint` as `No Act` / `Wpt`, and `noApproach` as `No Apr` /
  `In Fpl`), whose state is `memory.nav`, the core's `NavState` over FPL 0 of `memory.flightplans` (20 en route legs, 35
  in all:
  `data/flightplan/KLN89BFlightplanSizes.ts`), created once with the restored last active waypoint and
  reset in place at every power-on, which first takes that waypoint as `startPageWaypoint` for the first page (#422)
  and drops the Direct To only after a power-off of more than 5 minutes or a memory loss (the core's
  `isLongInterruption`, the KLN 90B's rule), after it has dropped the active procedure leg and removed the approach
  from FPL 0 (`dropProcedureLeg`, `removeProcedures`, the KLN 90B's order, #423; 5-7). `messageHandler` is the core's
  `MessageHandler`, which `KLN89BCore` ticks last in the calculation tick and clears at every power-off. `raimSeries`
  is the core's `RaimPredictionSeries` over the receiver's `raimPrediction`, the seven predictions of a RAIM prediction
  one per calculation tick, which OTH 3 starts when it is built and cancels when it goes (design of session 19b,
  section 5.2). `audio` is the
  core's `AudioGenerator`, built right after the outputs with `Output.AltitudeAlertEnabled`, the volume sink and the
  alert sink of the outputs; the sim's report of a tone's end reaches it through `KLN89B.onSoundEnd` and
  `KLN89BCore.onSoundEnd`, and every power event silences it. `vnav` is ALT 2's VNAV (`data/Vnav.ts`, the KLN 89's own
  class: a copy of the KLN 90B's changed from an angle to the vertical speed and the groundspeed) over `memory.vnav`,
  the engine's state and FPL 0, with the kept settings `vnavGroundspeed` and `vnavFromAltitude`. `msa` is the core's
  grid of the minimum safe altitudes, loaded in the background through the pending calls (`msa.json`, which the build
  copies from `klncore/assets/`), and `altitudeMinimums` (`data/AltitudeMinimums.ts`) computes ALT 1's MSA and ESA from
  it. `trip` is the trip of CAL 1 and CAL 2 (`data/Trip.ts`): over the kept settings `calTrip*` and the facilities of
  its two ends in `memory.cal`, which every power-on loads again in the background (`Trip.restore`, `_____` until
  loaded), it computes the bearing, the distance by the waypoint pages' `greatCircleNm` and the ESA from the same grid,
  or the whole of a plan in Fpl mode, while a page asked within 2 s; a user waypoint deleted under it empties its end,
  one moved is followed. `calTimers` (`data/CalTimers.ts`) is CAL 3's alarm and elapsed time over `memory.cal` and the
  clock, which posts `Timer Expired` when the clock reaches the armed alarm's minute and counts one elapsed minute per
  change of the clock's minute, so that a jump of the clock fires no alarm and counts one. `fuelComputer` is the core's
  `FuelComputer` (`klncore/src/inputs/FuelComputer.ts`, moved from the KLN 90B in session 16), built with the inputs
  over `input.fuelComputer` of the plane settings, the `rs232In` port, the core's settings `fuelOnBoard` and
  `fuelUsedSample` and `maxFob` 9999 (the trainer; the KLN 90B passes 99999). The boot takes the aircraft's capacity
  for a `FullFuel` the configuration leaves out (`KLN89BCore.resolveFullFuel`), resets the computer on every power
  event as the KLN 90B's `Sensors` does (an entered fuel on board stored at a power-off and read back at a power-on),
  and at a start with the engine running, after `forceReadyToUse()` has returned, enters the aircraft's fuel as the
  pilot's when the computer does not send the fuel on board (`enterFob`). `busMonitor` (`data/BusMonitor.ts`) is SET
  10's monitor: it reads the SimVar of `Input.BusVoltageSimVar` through the `power` port once per calculation, 0 V while the
  unit's circuit is off (IM 2-57), with 0 V a reading like any other (#711), and keeps the delay on the receiver's time by the core's
  `SustainedCondition`; its `Low Bus Voltage` / `Check Charging System` (3-67, B-3) is a lasting `FlagMessage` in the
  handler's `persistentMessages`, listed while `busAlertEnabled` holds and the voltage has stayed below
  `Input.BusVoltageAlert` for longer than `Input.BusVoltageAlertDelay`, and gone when it recovers, the alert is switched
  off or a power-off comes. Before it builds the scan lists,
  the boot restores the
  user waypoints from their slots into the repository (`UserWaypointPersistor`, which then saves every change), then
  the plans and the last active waypoint, and then lets the remark store drop the remarks of missing waypoints (#563).
  **The flight plans** are the core's `FlightplanStore` over the slots of `settings/KLN89BUserFlightplans.ts`, with the
  KLN 89's count (26), sizes and messages (`WPT xxxxx Deleted`, `Other WPTs Deleted`, B-3): the 26 `Flightplan`
  objects are created once by the boot and never replaced (`memory.flightplans`, which a power-on leaves alone), and
  every change is saved to its own slot through `flightplanChanged`. **Stored data that does not parse** (a user
  waypoint slot or a plan slot, #575's strict V2 read) is wiped as the KLN 90B wipes it: a user waypoint slot that
  fails wipes the user waypoints and the plans, a plan slot that fails only the plans; the empty state is written and
  `User Data Base Lost` (B-2) posted.
  Every power-on asks each nearest list for a search at the next calculation tick (`requestSearch()`), so that NRST
  right after it finds the nearest, the Center search the same, and the SUA list to start again at 25 NM
  (`onPowerOn()`). `KLN89BPlatform` supplies
  what comes
  from outside the sim's globals: the facility client, which tests replace with the memory client, and the receiver's
  measurement strategy, antenna attitude and signal random. The boot waits for the facility database through the
  restore of the last active waypoint and the plans, raced together against `HANG_TIME_MS` (60 s): a restore that has
  not answered by then fails the self test, as the KLN 90B's Turn-On page does (#416). The error page shows the hung
  call, the Self Test page shows `Fail`, the message `Data base Error:Publ` / `Data Not Usable` / `Service Required` is
  listed, and the boot goes on without the waypoint and with empty plans; the plans' slots are not written over (the
  maintainer, 2026-12-07), so a plan edited in that session overwrites only its own slot and the next boot brings the
  others back. An answer that comes later changes nothing and posts nothing. Apart from that wait a timer of its own
  logs every
  facility call that has not answered after 60 s; the scan lists, the nearest lists and the SUA list start in the
  background and are not awaited. A start with the engine running also waits for the saved last waypoints of the
  waypoint pages (below), at most `LAST_WAYPOINTS_WAIT_MS` (10 s), which fails nothing; not after a hang.
  **The mirror and the EFB route** (design of session 21; docs/architecture.md, Core 19), the KLN 90B's classes, in
  the core since session 21: the core's `TemporaryWaypointDeleter` is built right after the memory, so that at a
  power-on it runs after the memory's reset has dropped the procedures and, after a long power-off, the Direct To; the
  core's `WTFlightplanSync` of the planner `kln89` right after the mode controller, with the gates
  `interconnect.writesGpsSimVars`, the power supply's `isPoweredOn()` (the KLN 89's data output cannot fail) and
  `Hardware.isDisabled`, and the content `kln89PlannerContent` (`data/PlannerContent.ts`, the window `legWindow` of
  `MAX_SENT` 25); it is written at every change of FPL 0, of the active waypoint (a change between Leg and OBS mode
  among them, since the engine sets the mode before it changes the active waypoint) and at every power event, and
  `SimVarSync` gets it for the syncs of the override and the put-back. `buildEfbRoute`, after `SimVarSync` at the end of the boot, builds the core's
  `KlnEfbSaver` and `KlnEfbLoader` once `KLN89BPlatform.getRouteManager()` has answered: the answer gated on
  `Output.WriteGPSSimVars` and a unit not disabled, the import on a unit not disabled only, with the KLN 89's sizes
  and messages, the approach on `Approval` `Approach` only, `USR DB` / `Full` for a full store and
  `MainPage.showFplAfterImport`, which shows FPL 0 unless the start-up pages or another full-screen page but the
  message page show. The import subscribes without an initial call, so a route synced before the boot was done is not
  loaded.
- **The aircraft's emergency battery** (#711): `BatteryPowerSupply` runs the unit on its circuit or the battery, and can be shut down with
  the knob on, until the bus is back or the knob is turned off and on. `EmergencyBattery` (`data/EmergencyBattery.ts`), a calculation
  tickable right after `BusMonitor`, lists `Using Emergency Battery`, counts the 30 s power-off prompt at 3.0 V or less and at 0 asks for the
  shutdown, which **the 100 ms poll carries out, never the calculation**, whose later outputs would overwrite the null state.
  `MainPage` shows the prompt (`PowerOffPromptPage`) above everything in a slot of its own; every button answers it and goes no
  further, but for OBS and the pull of the inner knob.
- **Power and start-up:** the power supply calls back before its power event: at a power-on the memory is reset first
  and then the page manager starts the `PowerOnPage`, which runs the dark screen, the animation, the logo and the
  Power-On page by its own timer (`pages/StartupTiming.ts` has the times) and then starts `MainPage` with the Self
  Test page as its first overlay. **A power-on before the boot is done** is recorded, shows the Power-On page, and the
  boot's end runs what the power-on runs and goes on (`PageManager.bootDone`; `continueStartup` is the one place that
  leaves the Power-On page): by the knob, the Power-On page holds after its time until the boot is done. The start-up
  pages (`pages/startup/`) are full-screen pages on the overlay stack;
  each replaces itself with the next on ENT, and the Data Base page pops itself, so the frame shows, or, with a fuel
  computer that does not send the fuel on board, replaces itself with the Fuel on Board page
  (`pages/startup/FuelOnBoardPage.tsx`, 3-7; `MainPage.replaceOverlayPage`), whose `Ok?` pops it. When
  `ENG COMBUSTION:1` is true at the init, the unit is powered on at once and shows the Power-On page without the
  animation while the boot waits, then `MainPage` without any start-up page, or with the Self Test page and the
  start-up pages after it when the self test failed; the receiver is then forced to a fix (`acquireAndUseSatellites()`,
  called after `forceReadyToUse()` has returned, because that power-on's power event resets the receiver). The first
  page of the frame is APT 5 of the remembered waypoint when it is an airport with comm frequencies, else NAV 1
  (`PageManager.startMainPage`); the core's `ActiveWaypoint.rememberActive` says what the
  unit remembers of the active leg (#641). Every power-on also builds the scan lists in
  the background, and loads the last waypoint of each waypoint page into the type's state (`data/LastWaypoints.ts`:
  the saved one, else the list's first entry once the list has answered), so that a page shows its waypoint when it
  is first shown, starting one microtask after the power event's other handlers, so that the deleter of the temporary
  waypoints runs first (the KLN 90B's `VolatileMemory.afterPowerEvent`); a start with the engine running holds the
  Power-On page for the saved ones, at most
  `LAST_WAYPOINTS_WAIT_MS`, unless the restore of the last active waypoint and the plans hung. A waypoint page shown
  before its
  type's load has answered shows a blank ident and dashes and loads the waypoint itself by the same rule once its list
  has answered. At a power-off the page manager shows the `NullPage`. **The aircraft's power:** `SimVarSync`
  (`src/SimVarSync.ts`, a cut-down copy of the KLN 90B's), built at the end of the boot, polls every 100 ms the SimVar
  that `Input.ElectricitySimVar` names (through the `power` port, P892-19; IM 1-1, 2-7) into the power supply, whose
  first reading applies at once and whose later losses ride through; without the key the unit follows only its knob.
  Before the boot is done nothing reads it.
- **Hot swap and the overrides:** the same poll reads `L:KLN90B_Disabled` into `Hardware.isDisabled`, the one flag
  every gate reads (the KLN 90B's #138); the boot reads it once before the outputs exist, so that a unit that is disabled
  at the load leaves the GPS alone from the start (the KLN 90B's #609). Disabled, the ticks stop (and with them the
  receiver's tracking, through `InputsTick.onTicksStopped`), keyboard mode ends, `KLN89BCore.onInteractionEvent` drops
  every event, the power events included, and `GPS OVERRIDDEN` is released; a power change then writes the null state of
  the `L:KLN90B_*` outputs but neither claims nor writes the GPS SimVars (#350). Put back, the ticks resume and the
  outputs claim the GPS again with the null state once (`KLN89BNavOutputs.claimGps`). The poll also reads
  `L:KLN90B_ObsSource` into `settings.input.obsSource`, `L:KLN90B_HeadingInput` into `settings.input.headingInput` (only
  where `headingConfigured` holds) and `L:KLN90B_WriteGpsSimvars` into `settings.output.writeGPSSimVars`, mutating the
  settings object parsed at the boot, which `IndicatorInputs` and `Interconnect.gps()` read at each access; a change of
  the latter claims or releases the GPS (not while disabled) and, to on, writes the null state once and syncs the
  planner `kln89`, which the put-back syncs too. The parser seeds these LVars from `panel.xml`, and
  `L:KLN90B_ElectricitySimVarIndex` for a name that ends in `:<index>`.
- **Ticks:** the core's `TickController` runs the display at 250 ms; every fourth tick is the dark phase of every
  flash. Its display tickables are the page manager and `BrightnessManager` (below, "The display and its font"), so
  that the brightness follows the photocell whatever page shows. The calculation tick of 1 s runs `InputsTick`, in the
  KLN 90B's order: the core's `IndicatorInputs` (the indicator, then the heading), the receiver, and then
  `KLN89BMagvar` at the receiver's new position, with the air data and the fuel computer in between in the KLN 89's own
  order (`InputsTick.ts`: `Airdata`, then the core's `FuelComputer`; the KLN 90B ticks the fuel computer first); after
  it the core's `RaimPredictionSeries`, which computes at most one sample of a running series, then `forcedFixSide`,
  which takes the side of the data base's effective date of a start with the engine running once
  its forced fix has come, then `BusMonitor`, `EmergencyBattery`, then
  `CalTimers`, which sees this second's clock, and `Trip`, which follows `P.Pos` to the receiver's new position, then
  the core's `AltAlert` (the altitude alert, over `memory.altAlert` and ALT 2's selected altitude), the five nearest
  lists, each a calculation tickable that refreshes bearing and distance and searches when its period is up or a search
  was requested, then the Center search, and last `NearestStateTick` (`data/navdata/NearestStates.ts`), which clears the
  nearest state of a type whose waypoint left its list, whatever page shows; then the core's `ModeController` and
  `NavCalculator`, then the core's `AirspaceAlert` (3-69, 3-70; its state on `memory.nav`, its texts
  `data/navdata/AirspaceAlertTexts.ts`, which take SET 8's altitude unit and which the alert gives an open message
  again at each check), then the SUA list, then the core's `AreaCompletion`, which searches the rest of the alert's and the
  list's Class B, C, TMA and CTA areas (#699; one airspace search of the three at a time, in this order), then `Vnav`, which reads this second's distances, `VnavAlert` and `AltitudeMinimums`, NAV 3's flight
  timer (`data/FlightTimer.ts`), the course message (`data/CourseMessage.ts`), the lasting messages of the modes and the
  variation (`data/ModeMessages.ts`), the core's data base and RAIM messages, the core's approach messages
  (`klncore/src/data/ApproachMessages.ts` and `ReceiverIntegrityMessages.ts`), and last the message handler. Between
  the calculations the core's `FastNavigation` carries the cross track forward every 0.1 s and moves the ramps of the CDI
  scale (the trainer, 2026-12-29, #643); NAV 1's bar and `Fly` and the D-bar use the carried value (`memory.nav.xtkCarried`). The signal
  tick of 16 Hz writes
  `GPS WP CROSS TRK`
  through the core's `SignalOutputFilter`. The inputs read through the unit's `Interconnect` (`src/Interconnect.ts`, the
  ports of the KLN 89's connector, none of which fails). The loops run only while the unit is powered, and so also while the
  start-up pages show: the receiver searches from the power-on.
- **Outputs:** `KLN89BNavOutputs(bus, interconnect, hardware)` (`data/NavOutputs.ts`) is the KLN 89's counterpart of
  the KLN 90B's `SensorsOut`, in `PageProps` as `outputs`. `Interconnect` has one port per real interface of the
  KLN 89 (IM 1-2 to 1-4, 2-4 to 2-8): `analogNav` (the lateral deviation), `superflag` (the lateral flag, the superflag
  and the TO/FROM pair), `obiBus` (the RMI bearing), `wptAnnunciator`, `msgAnnunciator`, `approachLamps`, `fcsLocEng`
  (P892-17), `altitudeAlertAnnunciator` (P891-19), `altitudeAlertAudio` (P892-15 and -16), `rs232Out` (the navigation
  data of the GPS SimVars, each by its RS-232 item) and the fictional `sim`. The KLN 89 has no ARINC
  429, so no roll steering, none of the KLN 90B's ARINC 429 LVars and no `navData` choice. **Every write names its pin,
  its signal and its IM page, or says that it is fictional,** in a `//Real unit:` comment. A GPS SimVar goes through
  `interconnect.gps(port)`, which reads `Output.WriteGPSSimVars` at every call and gives the null port without it; an
  `L:KLN90B_*` output never does, so it is written whatever that key says. The outputs claim the GPS (`GPS OVERRIDDEN`)
  and write its null state, `K:GPS_OBS_OFF` included (#632), at the boot and at every power change, unless the unit is
  disabled for hot swapping, and write the null state of the LVars at every power change.
  `L:KLN90B_HSI_TF_FLAGS` is 0 flagged, 1 TO and 2 FROM, the
  engine's TO/FROM as NAV 1 shows it: FROM only behind a waypoint without a next leg, and in OBS mode (#705);
  `L:KLN90B_GPS_WP_BEARING` is the RMI's magnetic bearing; `GPS OBS VALUE` and the mode are written as the KLN 90B
  writes them, `GPS APPROACH MODE` 1 in ARM, 2 in ACTV and 3 during the self test; `L:KLN90B_FcsLocEng` is true while
  0.3 NM is the chosen step of the CDI scale, which ACTV chooses from its first moment and the pilot can choose in any
  mode, and false during the self test (a call) and at every power change. In OBS mode `GPS OBS VALUE` and `GPS WP DESIRED
  TRACK` carry the OBS course, written at the press and at each click of the course, and TO/FROM is taken from
  it (`test/flight/ObsMode.test.ts`). Not written: `GPS WP ETE`, `GPS WP ETA`, `GPS ETE`, `GPS ETA`, an `AnnunTest` and
  a brightness LVar. The WPT and MSG lamps are written by the status column's display tick (UI, below). **The altitude
  alert lamp** `L:KLN90B_AltAlert` (#579) has one writer, which lights it while either of two parts holds: the pattern
  part, which the tone generator's alert sink sets (`setAltitudeAlert`) from a pattern's first tone to the end of its
  last, or until the bound of 3 s after a tone whose end never comes; and the self-test part, which the status column's
  display tick sets (`setAltitudeAlertSelfTest`) while the Self Test page shows with alerting installed. A power change
  clears both. `L:KLN90B_AlertVolume` is the volume of SET 9, which the generator writes at its construction and at each
  change, because the instrument cannot set the loudness of a sound. `L:KLN90B_Rs232OutputTransmitted` is false at every
  power change and true from `PageManager.startMainPage`, the end of the boot.
- **Receiver:** the core's `GPS` (`klncore/src/gps/`), built by `KLN89BCore` with the platform's measurement strategy,
  antenna attitude and signal random, the option `gpsAltitude`, no take-home mode and `NO_RECEIVER_FAILURES` until the
  failure system comes. The receiver resets itself on the power event, from a subscriber built after it. The
  assets it loads (`gps_ephemeris.json`, `gps_sbas.json`) come from the instrument's `Assets` folder.
- **Clock:** pages read and set the time through the interface `Clock` (`data/Clock.ts`), which is `ReceiverClock`:
  `now()` is the receiver's time, a copy, and `set()` calls `GPS.setClock`. Without a fix it steps once per
  calculation tick from the offset in the setting `clockOffset`, which the receiver keeps; with a fix it is the
  satellites' time. `pages/ClockLock.ts` makes the date and the time read-only while the unit has a fix.
  `Timezones` has the unit's own zone list with LCL, and `UnitFormat` formats a value in the units of SET 8.
- **Input:** H event → `KLN89B.onInteractionEvent` → `KLN89BCore` (the scan rewrite while the inner knob is pulled,
  the log of every event, the bus) → `PageManager` → `MainPage`. Exceptions go to the error page; ENT runs async and
  hands its promise to `reportErrors`.
- **Keyboard mode** (one mode, as the KLN 90B's): `EVT_KEYBOARD` or a left click on the `*CRSR*` cells turns the cursor
  on and the mode on, where the page has a cursor; `*KYBD*` then replaces `*CRSR*`. `PageContainer` owns a hidden
  input over the panel and publishes its keys; `KLN89BCore` turns them into the unit's events (Enter ENT, Delete CLR,
  Page Up and Page Down the inner knob, Home, End and Backspace the outer knob, a letter, a digit, plus, minus or
  the space bar `EVT_KEY:<key>`), and `services/KeyboardService.ts`
  gives a key to the field under the cursor, whose `keyboard(key)` decides and moves the cursor itself. Every field
  implements `keyboard(key)`. Only where `*KYBD*` can show: not on a full-screen page and not on
  NAV 4 (#636); it continues over the approval of a waypoint.
- **UI:**
    - `MainPage.tsx` shows the status column, the divider, the page area, the page's map layer
      (`FourLinePage.renderMapLayer`, NAV 4's canvas and text) and the page bar. It keeps a page stack for
      the page area, whose base page is the page of the tree, and an overlay stack for full-screen pages. A pushed page
      that does not handle a knob is popped and the knob dispatched again (the KLN 89 trainer). The approval of a
      waypoint (`WaypointConfirmPage`), the Duplicate Waypoint page and the creation of a user waypoint from an
      untyped field (`UserWaypointCreationPage`) are pushed on the page stack, and so are the steps of a procedure's
      selection and its questions (below, "Approaches" and "SIDs and STARs"); during the start-up the Duplicate list
      is a full-screen page on the overlay stack (`StartupDuplicateWaypointPage`). NRST pushes the NRST menu
      (`NearestMenuPage`) over any page of the frame, the pushed pages included, and pops it when it shows; ENT on a
      waypoint type closes every pushed page and shows page 1 of the type through `MainPage.showFirstPage`. A pushed
      page that closes itself names itself (`MainPage.popPage(page)`), so that a page pushed over it in the meantime
      (the menu) stays. ENT on `SUA?`, `FSS?` or `CTR?` pushes `NearestSuaPage`, `NearestFssPage` or `NearestCtrPage`
      in the menu's place, pages on the base `NearestResultPage`: no field of their own, so CRSR puts the cursor on
      the mode field `Leg`, no page bar, the page id in the status column's row 3 while the cursor is off; with the
      cursor off the outer knob closes them without acting on the page beneath and the pushed inner knob walks their
      screens, a page whose entry has left its list closes itself (`hasNothingToShow`, #654), and NRST over one of them pops it before it pushes the menu (`closesForNearestMenu`), so that CLR on the
      menu returns to the page before the first NRST. NRST on the Direct To page drops every such page beneath it too, the
      menu and the ALT pages included, and opens one new menu (`dropPages`, #718). MSG and D-> leave the menu and its pages beneath the page they open (#718).
    - **The mode field and the OBS button** (4-35 to 4-37; design of session 13, sections 7 and 8). The status column
      owns the one `ModeField` (`controls/ModeField.tsx`, cells 3 to 5 of row 2: `Leg`, or the OBS course as three
      zero-padded digits; the hidden OBS mode shows `Leg`) and ticks it in every display tick; the shown page's cursor
      gives only its look. `MainPage` hands it to every page that enters the page area (`FourLinePage.setModeField`: the
      first page, `pushPage`, `showPage`; `ActPage` and `UserWaypointCreationPage` pass it to the pages they build
      inside), and the page's `CursorController` holds it as a **leading field** (`setLeadingField`, the index
      `LEADING`) outside the page's own fields, so that a page's start field and its indices count its own fields only.
      The outer knob counter-clockwise from the first own field goes to it and stops there; CRSR lands on it on a page
      without own fields, and in OBS mode on every page that takes it. A page opts out by `hasModeStop()` false (the
      Direct To, Duplicate Waypoint, approval, make-room and waypoint type pages), and `modeStopNow()` false takes the
      stop away for a while (NAV 4's open menu); a page that takes the stop needs a controller of its own, since
      `NO_CURSOR_CONTROLLER` refuses a leading field. On `Leg` the knobs, CLR, ENT and the keys do nothing; while the unit
      reads the course from the indicator (`isObsReadFromIndicator()`), `Leg` is read-only too, so no stop, and a page
      without own fields then has no cursor (the maintainer, 2026-12-13). On a course set on the unit the inner knob, pushed or pulled, steps it one magnetic degree a click (`stepObs`); a course read
      from the indicator is read-only, so no stop; a cursor on the field when the course becomes readable stays there until
      the outer knob or CRSR takes it away (#661). **`MainPage.obsPressed`** takes OBS over any page of the frame and
      over the message page, which it closes first; during the start-up pages it does nothing. Into OBS mode it calls
      `cursorToCourse`: an open entry closed, the cursor on and on the course, unless the course is read or the page
      keeps its cursor (`obsMovesCursor()` false: the NRST menu and the pages without the stop). Back to Leg it tells
      the page (`obsToLeg`: a cursor on the course goes off; the FPL pages turn it off from anywhere, but with the course
      read from the indicator they leave it on its field and close only a delete question of its row, #669;
      `Delete FPL?` stays in any case, #744). Where OBS into OBS mode leaves the cursor in place, `obsLeftCursor` tells the
      page, and the FPL pages close a delete question of the row there too (#745).
      `followHiddenObsMode` in the display tick moves the cursor to the course when the hidden OBS mode gets an active
      waypoint.
    - The waypoint pages (`WaypointPage` and its APT, VOR, NDB, INT and USR classes, one per slot) keep what they show
      in the volatile memory, per type, with the flag `nearest` of a waypoint reached through the type's nearest list
      (`showNearest`: the menu, the scan into the list, the continuous nearest). The rank is never stored: each display
      tick looks it up in the list (`RankField`, cell 14 of row 0 on every page of the type). The flag outlives an ident without a match (#714).
      Leaving the page, or covering it with MSG, NRST, D-> or ALT, brings the last waypoint matched back (`giveBack`; #715); a USR page
      goes by the key and by whether a user waypoint is stored (`UsrPage.covered`). The USR pages
      (`UsrPage.tsx`) swap USR 0, the creation choices, in for the page shown while the ident has no match, and back
      once it matches; USR 0 has no slot of its own. A creation in
      progress, by the L/L template of USR 1 or the R/D form of USR 2, is the type's state, so both forms belong to
      one creation. OTH 4 and OTH 5 share the list base `WaypointListPage`: three rows, the delete question on CLR,
      ENT to delete. Two ident controls share the rules of a cell (`controls/IdentCells.ts`): the page
      ident `WaypointSelector`, one cursor stop per cell, which searches its type and gives every click's result to
      the page at once, and the untyped field `WaypointEditor`, one stop of five cells, which fills in over all types
      and waits for ENT and, as its owner chooses, the approval.
    - `PageTrees.ts` has the one tree of the page types in the order of the bezel, which `PageTreeController.ts`
      walks: the outer knob the types, the inner knob the pages. A slot is found by the page's `slotClass()`, its own
      class by default, so every slot is a class of its own; a page that stands in for a slot names the slot's class
      (USR 0). A new page's `standIn()` may name another page to show at once (USR 1 to 3 give USR 0 while the type's
      ident has no match, the ident `0` of an empty store included), and `innerKnobWalksPages()` false stops the inner
      knob there (USR 0). The knobs pass over no slot, NAV 4 with an empty map included (#626). The APT type's slots
      depend on the approval, APT 8
      only on a unit approved for approaches (`aptSlots`), and the OTH type's on the configuration (`buildPageTree`,
      below); `PAGE_TREE` is the tree of a unit approved for approaches without a fuel or an air data computer. Every
      slot holds a built page: the placeholder pages went with the last one, APT 7's, in session 20.
    - `FourLinePage` (the page area, 16 by 4) and `FullScreenPage` (23 by 4) are the page base classes.
      `CursorController` finds the fields; the fields so far are the frame's `ModeField`, `CyclicField`, `Button`, the
      editors of `controls/editors/` (date, time, latitude, longitude, the local time offset, the remark line of APT 6,
      the radial and the distance, the magnetic variation of SET 2, on `Editor`; and `WaypointEditor`), the selects
      `ZoneSelect` (over a `ZoneSetting`: the system zone of `Timezones`, or CAL 8's own) and `KnobSelect`, `StepField`
      (a whole value the inner knob steps at once, whose page owns the rule: ALT 1, ALT 2, SET 9, SET 11, the fuel
      pages, the Self Test page's barometer, the Fuel on Board page's value and the CAL pages), `ClrField` (a field on
      which only CLR acts: CAL 3's `Elapsed`) and its subclass `ClrToggleField` (CAL 1's and CAL 2's `Wpt`/`Fpl`), the
      cells of `WaypointSelector`, `BearingField` (the bearing line, `To` and `Fr` by
      CLR), `DuplicateList`, the satellite number of OTH 2, a field of that page, the rows of the lists of OTH 4 and OTH
      5, fields of `WaypointListPage`, `RankField` (the rank, a cursor stop only at rank 1 of APT 1 and APT 2) and
      `LengthSelect` (the length of SET 6). A page can name the field the cursor goes to when the field under it
      vanishes (`CursorController.setVanishedFieldTarget`; the waypoint pages name their first ident cell).
      The prompts of USR 0 are `Button`s. `TextDisplay` is readonly text, not a field. A page may
      change its number of sub-pages while it shows (OTH 2 does) by setting `numPages` in its display tick.
    - `StatusColumn.tsx` holds the status column: the distance to the active waypoint, its ident (an approach
      waypoint's with its suffix, `UGf`; flashing during the waypoint alert) or the groundspeed on a page whose
      `showsActiveWaypoint()` is true, the prompts, the mode field, the page id, `*CRSR*` or `*KYBD*`, a page's own row
      3 or a field the page lends it (`statusRowField`, NAV 4's row 3), and the scratchpad, which takes the degree sign,
      the Direct To symbol and the arrow besides text (`SCRATCHPAD_GLYPHS`). The message prompt `M` is pulled from the
      handler in every display tick (`messagePrompt`): flashing while a message is unread, steady while only read ones
      are listed, and it wins over the Ent prompt. Its display tick also writes the lamps under every page, the
      full-screen ones included, where the column is only hidden: MSG lit in the phases the prompt is lit and steady
      during the self test, WPT by the core's `isWptLightOn`, and the self-test part of the altitude alert lamp while
      the self test runs with `Output.AltitudeAlertEnabled`.
    - **The self test:** `SelfTestPage` sets `memory.nav.isSelfTestActive` when it is built and clears it at the
      approval of `Ok?` (a power-on's reset clears it too), so that the engine puts its fixed values on the outputs
      (3-3) while the page shows; `CourseMessage` records no track while it is set. With an altitude input the
      barometer of row 1 is a `StepField` before `Ok?`, stepped by `stepBaro` of `data/UnitFormat.ts` as ALT 1's, and
      the cursor starts on `Ok?`; the approval of `Ok?` plays five short tones (`props.audio.shortBeeps(5)`, IM 2-68),
      which the generator plays only with alerting installed, whatever SET 9 says.
    - **Messages.** MSG pushes `MessagePage` on the overlay stack (`MainPage.messagePressed`), dropping first the
      Direct To page (`FourLinePage.closesForMessagePage`); the NRST menu, its pages, the Save page and the ALT pages stay
      beneath it (#718). MSG, NRST, D-> and ALT cover a page by one path (`coverPage`): the page is told, with the kind of
      key (`FourLinePage.covered`), and puts itself in order, its cursor stays on its field, and an open entry is closed (#668); CRSR on the message page toggles it. An ACT page
      covered by NRST, D-> or ALT shows ACT 1 of the active waypoint with the cursor off when it shows again (#719). It lists the
      messages of the moment, newest first and whole, four rows a page, marks a page's messages read in the display
      tick that first shows it, keeps the page bar of the page beneath while it lists one (`keepsPageBar`), and has
      key rules of its own (`MainPage.onMessagePageEvent`; OBS, D-> and NRST close it and act on the page beneath). A
      message is the core's `Message`, mostly a `OneTimeMessage`, which the handler drops at its next tick once read.
      The course message `GPS Course is` after a pilot's Direct To (`isPilotDirectTo` of `data/PilotDirectTo.ts`, not
      the engine's own Direct Tos of the mode changes) is a calculation tickable (`data/CourseMessage.ts`), which also
      posts it when a sequencing changes the desired track by more than 5 degrees; in Leg mode only and while the course
      is not read (B-3), and an unread one keeps the true track and shows it by the variation of the navigation
      (`getNavigationMagvar`); a load of a procedure arms it while a pilot's Direct To is active (the bus event
      `procedureLoaded` of `data/ProcedureLoad.ts`, which an approach's and a SID's or STAR's load publish), since the
      load may move that Direct To to the procedure's copy without a change of the active waypoint (design of session
      19a, section 8). The lasting
      messages of the modes and the variation are `data/ModeMessages.ts`, a calculation tickable after it that computes
      a flag per message, which `isConditionValid()` returns: `Adj Nav Crs to` (the KLN 90B's rule of a read course,
      #434), `OBS Waypoint > 200nm` (`OBS Waypoint > 370km` in km), `Magnetic Var Invalid`, the two of a manual variation
      (only once a manual value was set since the power-on), `Mag Var for Published` / `VOR Being Used`, `Mag Var for
      Published` / `Approach Being Used` (a manual value set since the power-on with an approach's waypoint active,
      in place of the others), and
      `Altitude Fail` (B-1, IM 2-71), a constant of the configuration (approved for IFR without
      an altitude input, `hasAltitudeInput`) listed from the approval of `Ok?` on; `Vnv Alert` is a one-time message of
      `data/VnavAlert.ts`, a calculation tickable after `Vnav` (below), and `Timer Expired` one of `CalTimers`;
      `Low Bus Voltage` / `Check Charging System` is the lasting message of `BusMonitor` (above); `Airspace Alert` and
      `Inside SUA` are the messages of the core's airspace alert, which answer from flags the alert sets in its tick;
      `Data base Outdated`, `RAIM Not Available` and `Bad Satellite Geometry` are the core's lasting messages with the
      program's texts (`KLN89BCore`), whose conditions they compute in their own tick, and so are the six messages of
      an approach, the core's reminders `Arm GPS Approach`, `If Required Select OBS` and `Press ALT To Set Baro`
      (`klncore/src/data/ApproachMessages.ts`; the last told by two functions of `KLN89BCore` whether ALT 1 or ALT 2
      shows in the page area with no full-screen page over it and whether an air data computer sends the barometer,
      `isBaroTransmitted` of `settings/KLN89BPlaneSettings.ts`) and the receiver's `Bad Satellite Geometry` / `And
      RAIM Not Available`, `RAIM Not Available` / `APR Mode Inhibited` / `Predict RAIM on OTH 3` and `Press GPS APR for
      NAV` (`ReceiverIntegrityMessages.ts`); `Recycle Power to Use` is a
      one-time message SET 2 posts (`data/RecycleMessage.ts`) when an entered date crosses the data base's effective
      date away from the side of the power-on's date (`memory.dbEffectiveAtPowerOn`, taken at every power-on, at the
      Initialization page's `Ok?` and after the forced fix of a start with the engine running); APT 6
      and USR 3 list the message of a full remark store beside the scratchpad (`RemarkRows.ts`); the boot posts
      `WPT xxxxx Deleted` (the last active waypoint, a plan's waypoint), `Other WPTs Deleted`, `User Data Base Lost`
      and the message of a failed self test.
    - **Navigation pages.** D-> pushes `DirectToPage` on the page stack over any page of the frame
      (`MainPage.directToPressed`; it closes an open entry of the page beneath first and does nothing on the Direct To
      page or during the start-up). Its field is a `WaypointEditor` over all types; the default is the page beneath's
      `shownWaypoint()` with its `shownFplIdx()` (FPL 0 with the cursor on a waypoint row, an ACT page, NAV 4's scan
      field while the inner knob is pulled: that copy of the waypoint in FPL 0, #493; NAV 4 with the knob pushed in names
      none, #653), else the active waypoint with its index; with the missed approach point active and passed (FROM),
      the next waypoint of FPL 0 with its index, blank when none follows (3-33 rule 4, 5-4 step 6). The default shows
      in reverse video with the Ent prompt, an approach copy with its suffix while it fits the five cells (the editor's
      option `suffix`; `UGf`, `RW23m`, `UGh`, the trainer, 2026-12-10); a blank field shows five flashing dashes over its underline. With the cursor on it consumes
      both knobs; CRSR turns the cursor off (`DIR`,
      five steady dashes, the default dropped), and then CLR and ENT do nothing and the knobs, pushed or pulled,
      close the page and act on the page beneath. D-> on the page does nothing in Leg mode; in OBS mode it toggles the
      title between `DIRECT TO:` and `ACTIVATE:` (`toggleActivate`, 4-40), with the cursor on or off, and the title goes
      back when the mode leaves OBS. ENT on the default flies the copy of FPL 0 it names
      (`directToFlightplanIndex`), so the plan continues after it; a typed ident or a stale index flies the waypoint
      by facility, and ENT on a blank field cancels the Direct To back onto the plan's nearest leg (3-35, 4-12), in OBS
      mode only pops the page (#496). **An ident the approach in FPL 0 uses more than once** (3-33; the trainer,
      2026-12-10; design of session 19a, section 9.2), counting a SID's, a STAR's and an en route copy of FPL 0 as a
      use (`data/ApproachWaypointUses.ts`: `IAF`, `FAF`, `MAP`, `MAHP`, then `SID`, `STAR` and `En Route` for the first
      copy of each, below), pushes
      `ApproachWaypointUsePage` (`Used as:`, the count and one `Button` per use, over the base `pages/UsedAsPage.tsx`
      that the fly-over question `WaypointTypePage` shares, a page of its own by the maintainer's rule of distinct
      pages per context): for a typed ident through the editor's hook `chooseUse`, after the Duplicate Waypoint page and
      before the approval, whose ENT then flies the chosen copy by its index; for a default from a waypoint page, which
      names no copy, at ENT, flying at once. A fix used once flies the approach's copy without the page; a default that
      names its copy never asks. CLR on the page returns to the Direct To page with a blank field; CRSR
      answers nothing and pops it; NRST, MSG, ALT and D-> end it with the entry (`endEntry()`, #694), OBS leaves it.
      Every Direct To flown calls `modeController.deactivateApproach()`, which takes
      APR ACTV back to ARM (5-4 step 5, as the KLN 90B's page; ruling R9 of session 18). In OBS mode (`layObsCourse`,
      the KLN 90B's branches) a Direct To lays the course of the direct path at the waypoint (#370, #426), and ACTIVATE
      keeps the true course through the new waypoint (#154, #425); with the course read from the indicator it is laid as
      read, and a Direct To shows `D>CRS` / `XXX°`, the course to set (4-39, figure 4-123), drawn as the Direct To
      symbol and the arrow before `CRS`. A Direct To flown or a waypoint activated closes every pushed page and shows
      NAV 1. `Nav1Page` (slot NAV 1) has the Direct To symbol, the arrow and the ident during a pilot's Direct To
      (`isPilotDirectTo`; in OBS mode and after OBS back to Leg on the TO side only the arrow and the ident, #495), the
      from ident, the arrow and the to ident on a plan leg, the to ident of an approach waypoint with its suffix (`UGi`;
      the trainer, 2026-12-10), two `CyclicField`s whose texts are functions (the deviation indicator, `Fly` and the CDI
      scale; `To`, `Fr` and the VNAV line: `Vnv Off`, `Vnv Armed`, the countdown `Vnv  9:17` and the advisory altitude
      `Vnv  4500`, from `props.vnav`), DTK and TK and the ETE; the choices live in the volatile memory. The CDI scale
      shows in the unit of SET 8 (`5.0nm`, `1.0nm`, `.30nm`, `9.3km`, `1.9km`, `.56km`), and the inner knob, pushed or
      pulled, steps it by the core's `CdiScale.click` (`memory.nav.cdiScale`; 4-40, 4-41), which allows nothing less
      sensitive than the mode's scale and goes back to a change under way (#660). It shows the scale in use, also of a ramp
      (`4.6nm`, `.97nm`), by `cdiScale.shown`, and loses its colon at `.30nm` in ACTV. Line 3 shows only `TK` in OBS
      mode (figure 4-120); the DTK flashes while the
      course read from the indicator is more than 10 degrees off it (5-12; `data/DesiredTrack.ts`, which NAV 4's row 3
      shares). `controls/displays/DeviationIndicator.tsx` draws the indicator in eleven cells from glyphs the font tool
      composes (`deviationText`). The waypoint pages put the active arrow in cell 7 of row 0 (`WaypointPage.arrowCell`)
      while they show the active waypoint. During the waypoint alert the arrow of NAV 1, of the waypoint page or of FPL
      0, or else the ident of the status column, goes dark on the dark tick. `Nav2Page` (slot NAV 2) has
      a `CyclicField` title that switches the Ref format and the lat/lon format (`memory.nav2Format`); its `Ref` is a
      `WaypointEditor` over the nearest VOR, looked up every 10 s while the page shows, and its radial and distance come
      from `data/ReferenceMeasure.ts`, which INT 2 and USR 2 share. ENT with the cursor off and a fix pushes
      `SaveWaypointPage` with the position frozen at the press: the ident (`controls/editors/IdentEditor.tsx`, no
      fill-in) defaults to the lowest free `USR##`, an ident a user waypoint has asks `Overwrite:`, and the save goes
      through the creation the USR pages share (`data/UserWaypointCreation.ts`) and shows USR 1 of the waypoint.
      `Nav3Page` (slot NAV 3) has the zone as its only field (the setting of SET 2), the departure and the flight time
      from `data/FlightTimer.ts` (state `memory.flightTimer`, counted while a valid groundspeed is above 30 kt), and
      the ETA at the destination (`getDestination()`: the last waypoint of FPL 0, or a Direct To target off the
      plan; `eteToDest`). OTH 4 marks
      the active user waypoint with the arrow in cell 19, else shows there the number of the lowest plan that holds
      the waypoint (`findUsageInFlightplans`, `0` for FPL 0), and refuses to delete either with `Active` / `Wpt` or
      `Used` / `In Fpl` (`WaypointListPage.refusal`).
    - **NAV 4** (`Nav4Page`, slot NAV 4; docs/architecture.md, UI 9): no page bar and no page id, the page area
      empty; its map (`controls/map/Nav4Map.tsx`, 112 by 40 pixels over the page area and all 40 dot rows) is
      computed once per calculation tick and at once after an input, and painted when it changed; its text (the range,
      `Menu?`, the menu, the scan field) is on the shifted grid of its map layer, and status row 3 is its field
      (`Nav4Row3Field`). AUTO (the core's `chooseAutoRange`, #662) covers the active waypoint and the next one
      of FPL 0, but not the leg after the missed approach point while the MAP is active (`autoPoints`), so that it
      stays at 1 NM near and past the MAP. **An approach** (5-13 to 5-25; design of session 19b, section 7; the
      trainer, 2026-12-11): `drawLines` stops at the first leg from the MAP, before and after it is passed; a Direct To
      draws its line and, for a target in FPL 0, the legs from the target up to the MAP; an arc leg is drawn as the arc
      by the core's `drawArc`, solid from the entry on the circle (`entryPoint`) to the end fix and dashed from the
      published start to the entry when they differ; the labels are bare idents. The drawing context
      (`CoordinateMapDrawContext`) is built again whenever the projection's range changes, since it takes its resample
      distance of arcs from the range. While `shownArc` (`data/ArcRadial.ts`) names an arc (Leg mode, the active
      waypoint the arc's end fix or the FPL 0 waypoint right after it, by the plan or a Direct To to that copy, or the
      entry within 30 NM of the arc's circle) and the map draws (`isMapDrawn`), the map draws `ARC` in its label font
      (map columns 70 to 81, rows 33 to 37) and the page the live radial (`arcRadialText`: from the arc's VOR by its
      published variation, three digits and the degree sign in cells 19 to 22 of the shifted row 3, hidden while the
      scan field shows), and row 3 (`Nav4Row3Field.followMode`) is forced to the DTK while `shownArc` names one, the
      setting with it, CLR and the inner knob doing nothing; it stays on the DTK afterwards. **`MOVE?` in the scan
      field:** CLR on a movable arc entry of FPL 0 (below) while the inner knob is pulled shows ` MOVE?` with the Ent
      prompt (or `No` / `Intcpt` at once when the aircraft is not in motion), held as the leg; ENT calls the core's
      `moveArcEntry` and the field follows the new entry, which it shows with its suffix, as every approach waypoint; a
      second CLR, CRSR, an inner click, the knob pushed in and the leg's going end it. The SUA layer, the declutter, the
      open menu and AUTO's state are `memory.nav4`. In OBS mode the aircraft stands in the middle of the map in every orientation (#738), and the map draws the OBS line through the active waypoint,
      the engine's laid leg extended across the map, and no leg of FPL 0; row 3 skips the DTK, and a row 3 on the DTK
      turns to the groundspeed, the setting with it, when NAV 4 sees OBS mode (the trainer, 2026-12-08). **Heading up**
      (`HDG`, 3-43; IM 2-68) is offered by the menu after `TK` only while `indicator.isHeadingAvailable()`: the map
      turns by the input's heading made true and draws the airplane, as in TK up. **The map is empty while the
      orientation has no direction** (`upTrue` null, #626): DTK up with nothing active, TK up without a track, HDG up
      without a heading. The setting stays, the menu shows `---°`, and the knob steps from a HDG without a heading to N
      clockwise and to TK counter-clockwise (calls of the session).
    - **Flight plan pages.** `FplPage.tsx` has `Fpl0Page` and `NumberedFplPage` (one class per slot,
      `NUMBERED_FPL_PAGES`), which share the list control `controls/FlightplanList.tsx` (rows by
      `controls/FlightplanRow.tsx`, the window by the pure `controls/FlightplanView.ts`, the column's texts by
      `data/flightplan/FplColumn.ts`, the values by the core's `flightplanColumn`); what differs is passed in as
      options, never branched on the plan's index. The header (`FplHeader`: `Use?`, `Use? Inverted?`, `Copy FPL 0?`,
      `Delete FPL?`) and the list are multi-stop fields (`MultiStopField`) that the page's `FplCursorController` walks
      stop by stop; from the mode field clockwise it comes to FPL 0's top row, without a scroll (#667). FPL 0 follows the active leg with the
      cursor off; while the page's cursor is on, wherever it is, it keeps the view (`setCursorOn`), also
      when it goes off, unless the active leg, the number of the active waypoint (`getFplPageActiveIdx`, #633), the
      Direct To, the waypoint alert or the mode, Leg or OBS, differs from when the page last showed with the cursor off (#651, #659), or the OBS key back to Leg turns the cursor
      off. `Delete FPL?` goes under every cover, and the cursor with it (#648). A flight
      plan page that shows again after another page covered it is as newly opened when its cursor is off, and unchanged when
      it is on (`FourLinePage.uncovered`, which `MainPage` tells for a pushed page and for the message page, after a CRSR
      that closes it; #665). The list owns one `WaypointEditor` and draws its entry in the row; a full plan
      pushes `FplMakeRoomPage`, whose ENT deletes the first en route waypoint (the core's `legsToMakeRoom`, #664), or
      refuses with `Fpl Is` / ` Full ` while that one is in use, and a SID or STAR fly-over fix pushes
      `WaypointTypePage` before the waypoint goes in. Every change goes through the core's `Flightplan`, so the engine
      (#551) and the store follow it. The column choices are `memory.fplColumn`, `Dis` at every power-on. In OBS mode
      only the active row has a value, in every choice, and cell 7 has the Direct To arrow beside it and no FROM mark
      (`fpl0CellKind`; the trainer, 2026-12-08); OBS back to Leg turns the cursor off on every FPL page while the course is set
      on the unit (#669). **An approach
      in FPL 0** (5-7 to 5-9; design of session 18, section 8): the window's items are the waypoints with the header in
      front of the approach's first waypoint and the fence `*NO WPT SEQ` after its missed approach point (`HEADER_APP`,
      `FENCE` of `FlightplanView.ts`, whose functions take the items), and a plan that starts with the header has an
      empty row above it for the label, which the cursor brings into view, also in a plan that would fit with it (#634).
      The header's row holds no label: with the header on the top row CRSR lands on it without a scroll (`focusTopRow`,
      #644), and the label is then a stop only over that empty row. The numbers run on; an approach row has a blank
      separator in cell 10 and the suffix right after its ident (`approachSuffix`; cell 16 after an ident of five
      letters). The header is a stop, the fence none: the header reads `CHANGE APPR?` with the cursor, a prompt whose ENT calls the list's
      `onChangeProcedure` (FPL 0's shows APT 8 on the loaded approach, `Apt8Page.showForChange`) and whose CLR toggles
      `DELETE APPR?`, whose ENT removes the approach (`removeProcedure`, an edit); the inner knob on it opens an en
      route entry in front of it. On an approach row the inner knob and a key refuse with `Invald` / ` Add ` and CLR
      with `Invald` / ` Del `, but on the start of a DME arc that begins the approach (`arcData.movable`, #603) CLR
      asks `MOVE? ` in cells 11 to 16 of the row while the aircraft is in motion (the core's `canMoveArcEntry`: above
      30 kt, with a track; `FlightplanRow`'s field `move`, the whole field flashing as a prompt, the Ent prompt), held
      as the leg (`moveLeg`), and gives `No` / `Intcpt` (`NO_INTERCEPT`) at once otherwise; ENT calls the core's
      `moveArcEntry` (`klncore/src/data/flightplan/ArcEntryMove.ts`: `moved`, the row showing the new entry, or
      `noIntercept`, `No` / `Intcpt` with the entry kept); a second CLR ends it with the cursor kept, an inner click
      silently, an outer click moving on, and so does the leg's going (design of session 19b, section 6.1). With the
      cursor off and the approach's first leg active, the header takes the top row and the from waypoint's row is scrolled
      away (#239); the header has the middle piece of the leg symbol (`leg-bar`, #655). **A SID and
      a STAR in FPL 0** (5-32, 5-33; design of
      session 20, section 8; the trainer, 2026-12-11): each procedure has a header item of its type in front of its
      first leg (`HEADER_APP`, `HEADER_SID`, `HEADER_STAR`, `headerItem`, `isHeader`), so FPL 0 may show three, every
      rule of the approach's header holding for each; a SID's or STAR's header shows its name (` TRUDO1-STAR`, the
      core's `displayName` by `procedureDisplayName`), reads `CHANGE SID?` / `CHANGE STAR?` with the cursor, whose ENT
      calls `onChangeProcedure` (FPL 0's shows APT 7 on the screen of the type, `Apt7Page.showForChange`), and toggles
      `DELETE SID?` / `DELETE STAR?` by CLR, whose ENT removes the procedure (`removeProcedure(type)`) with the cursor
      on the row that followed it. Its rows have the separator `.`, a blank on the two fixes of a DME
      arc (#603), and bare idents. An entry takes a template from the row under the cursor (`LegTemplate`): in front of
      a SID's or STAR's row a leg of that procedure (its type, `procedure` and `parentFacility`), drawn after its header
      with `.`, its room judged toward the 35 only; anywhere else an en route leg with `:`. Nothing goes in front of a
      DME arc's end fix (`mayAddWaypointBefore`, #511). CLR on a SID's or STAR's row asks `Del XXXXX ?`, but on the
      start of an arc that begins a STAR `MOVE? `, and on every other fix of an arc it refuses with `Invald` / ` Del `
      (`isArcFix`, #603). The last row of a procedure takes its header with it
      (#592).
    - **ACT pages.** `ActPage` (the one slot of ACT) holds a waypoint page of the active waypoint's type over a state
      of its own (`ActContext`), so that it changes no type's state; the waypoint pages draw the ACT row 0 themselves
      (`WaypointPage.rowZero`, `actValue`) and make their ident fields read-only there (#546). The pushed inner knob
      walks the type's pages and their screens (a one-slot type wraps its screens, `PageTreeController.moveSubpage`),
      the pulled one scans FPL 0, and the page id has the `+` by the shown page's screens (`ACT 1`, `ACT+5`). An
      airport's pages are APT 1 to 6, APT 7 as ACT 7 (`SID` or `STAR` in cells 18 to 21, an element of its own updated
      each tick, ruling R4 of session 20) and, by the approval, APT 8 as ACT 8 (`pagesOf`); the inner page is a
      `FourLinePage`, and CRSR goes to the page shown, for the `D Base` of ACT 7 and ACT 8. ACT row 0 has an approach
      waypoint's suffix after the ident (`ActContext.suffix`; `2 UGi`, the trainer, 2026-12-10), and an intersection
      that exists only inside a procedure, a runway fix or a coded terminal fix, shows `T` where a named one shows `I`
      (`IntPage.actValue`; the trainer, 2026-11-28 and 2026-12-10).
    - **Approaches** (5-1, 5-5 to 5-10; design of session 18; the trainer, 2026-12-10, whose report has every screen
      with its cells). `Apt8Page` (slot APT 8, over `AptPage`; only with `Approval` `Approach`, `Apt8Page.isBuilt`)
      lists the approaches the core's `SidStar` recognizes, those to a runway first, then the circling ones, each part
      alphabetical by the name as shown (`approachListName` of `data/navdata/ApproachTexts.ts`: the type in six cells,
      then the runway or the circling letter). Its list is a `controls/PinnedList.tsx`, one stop per entry over the
      rows of the page area, the last entry pinned on the last row and the others scrolling above it, which the IAF
      list and the preview share. CRSR puts the cursor on the first approach and shows `D Base` / `Expire` while
      `database.isAiracCurrent()` is false. ENT starts the steps (`pages/ApproachSteps.tsx`), pages pushed over APT 8
      or ACT 8 under its page id, which hold the selection, over the abstract `pages/ProcedureStepPage.tsx` that the
      SID's and STAR's steps share: `ApproachIafPage` for an approach of two transitions or
      more, `ApproachPreviewPage` with the converted legs (`props.sidstar.getKLNApproachLegList`, once per ENT, its
      answer dropped when the page it started on no longer shows) and `ADD TO FPL 0?`, and `ApproachReplacePage` when
      FPL 0 holds an approach. **The load** is `data/ApproachLoad.ts`: `planApproachLoad` decides, changing nothing,
      where the approach goes (in front of the last occurrence of its airport by the core's `procedureAirportIndex`,
      else at the end, the airport never added, #536), the adjacent duplicate it deletes, the redundancy, and before
      them the room (`roomForLoad`, the first en route waypoints, #739; null: `Fpl Is` / ` Full `); `loadApproach` makes it one batch of FPL 0, finished in a
      `finally`, and posts the messages (`postLoadMessages` of `data/ProcedureLoad.ts`, which the SID's and STAR's load
      shares, with `adjacentDuplicate` and the bus event `procedureLoaded`). A load that needs room pushes
      `ApproachMakeRoomPage` (`Delete n Wpts` / `to Make Room` / `in Flight Plan` / `CONTINUE?`) through
      `loadOrAskRoom`, whose ENT plans again and asks again when the count changed; its rows are those of the abstract
      `ProcedureMakeRoomPage`, which `SidStarMakeRoomPage` shares, and it and the en route `FplMakeRoomPage` share the
      keys of the base `MakeRoomQuestionPage`. A load closes every pushed page and shows FPL 0 with the cursor off
      (`MainPage.showFirstPage('FPL')`), also from ACT 8. `KLN89B_PROCEDURE_NAMES` gives `SidStar` the header's name
      (`approachHeaderName`) and the name of a SID or STAR (`procedureDisplayName`: the name right-aligned in six cells,
      then `-SID` or `-STAR`).
    - **SIDs and STARs** (3-51, 5-29 to 5-34; design of session 20; the trainer, 2026-12-11, whose report
      `docs/kln89-trainer-data/2026-12-11/report-session-20-star.md` has every screen with its cells; the trainer's data
      base has no SID, so a SID's screens follow the STAR's layout, calls of the design). `Apt7Page` (slot APT 7, over
      `AptPage`, on every approval) has one screen per type the airport has, the SID screen first, `APT+7` with both,
      each a `PinnedList` of the procedures the core's `SidStar.isProcedureRecognized` keeps, alphabetical, `No
      SID/STAR` / `In Data Base` / `For This Airport` without one; CRSR and `D Base` / `Expire` as on APT 8. ENT starts
      the steps (`pages/SidStarSteps.tsx`, over `SidStarStepPage` of `pages/SidStarStepPage.ts`, row 0 the selection
      header `TRUDO1-STAR KMKE` by `sidStarSelectionHeader`): a SID's `SidStarRunwayPage` (the core's
      `getRunwayChoices`, `RW01B` for parallels), then `SidStarTransitionPage`; a STAR's the other way round; a step
      with one choice or none skipped; then `SidStarPreviewPage` with the legs of `getKLNProcedureLegList`, once per
      ENT, and `ADD TO FPL 0?`, whose ENT calls `addSidStar` (`pages/SidStarQuestions.tsx`): `SidStarReplacePage` while
      FPL 0 holds a procedure of the type, then `Fpl Is` / ` Full ` if no room can be made (ruling R6), then
      `SidStarAirportPage` while FPL 0 holds neither the airport nor, for a STAR, an approach to it, then
      `SidStarMakeRoomPage` through `loadOrAskRoom`. **The load** is `data/ProcedureLoad.ts`: `planSidStarLoad`
      decides, changing nothing, and `loadSidStar` makes one batch of FPL 0 in a `finally`, removing the old procedure
      of the type with its inserted waypoints first, then posts the approach's messages and publishes
      `procedureLoaded`. A STAR goes in front of the last occurrence of its airport, stepped back over an approach to
      that airport there, else in front of an approach to its airport, which stands for the airport (the trainer, G1;
      the KLN 90B asks and adds it), else with its airport at the end; a SID right after the first occurrence of its
      airport, else with its airport at the start (a call). The adjacent duplicate is the en route waypoint right in
      front of the place that is the procedure's first waypoint, so a SID never has one.
    - **The use page** of a Direct To (`data/ApproachWaypointUses.ts`) lists a SID's and a STAR's copy of an approach
      fix as the uses `SID` and `STAR`, the first of each type, after the approach's and before `En Route` (the
      program's labels; their place a call of the design of session 20, section 9.1).
    - `Set4Page` (slot SET 4) switches the core's `turnAnticipation` with a `KnobSelect` of `ENABLED` and `DISABLED`.
    - `Set7Page` (slot SET 7, 3-70): `SUA ALERT`, a `KnobSelect` of `DISABLED` and `ENABLED` over the core's
      `airspaceAlertEnabled`, and with `ENABLED` `Buffer:` with the plus-minus sign and a `StepField` of five digits
      (`airspaceAlertBuffer`, 0 to 99900 ft by 100, or 0 to 30440 m by 10, stored in feet), both wrapping. The cells
      are measured from figures 3-204 to 3-206.
    - `Set9Page` (slot SET 9, 4-14 to 4-16): `Alert` (a `KnobSelect` of `OFF` and `ON`), and with ON `Warn` (200 to
      900 ft by 100, or 60 to 270 m by 10, stored in feet) and `Volume` (00 to 99), both `StepField`s that wrap; the
      core's settings `altAlertEnabled`, `altAlertWarn` and `altAlertVolume`. Without `Output.AltitudeAlertEnabled` it
      shows `Feature Disabled` and has no field but `Leg`.
    - **The ALT pages** (`pages/AltPage.tsx`, 3-58 to 3-60 and 4-15 to 4-20; design of session 14, sections 7 to 9):
      `Alt1Page` and `Alt2Page` over the base `AltPage`, pushed on the page stack as the Direct To page is, no slot of
      the tree and no page bar, the page id `ALT 1` / `ALT 2` in status row 3, the mode field's stop kept.
      **`MainPage.altPressed`** (over any page of the frame, and over the message page, which it closes first; nothing
      during the start-up pages): on ALT 1 ALT 2 replaces it, on ALT 2 it pops and the page beneath shows as it was,
      any other pushed page that NRST drops is dropped first, with every such page the Direct To page lies over, the ALT
      pages included (#718); then an open entry beneath is closed and ALT 1 is pushed.
      Each opens with the cursor on (ALT 1 on the barometer, ALT 2 on the selected altitude, `openWithCursor`); with
      the cursor off the pushed inner knob swaps them, the outer knob pops the page and acts beneath, CLR and ENT do
      nothing; NRST drops them; MSG keeps them beneath the message page with their cursor on. ALT 1's barometer is the
      core's `Airdata.barometer`, stepped by `stepBaro` (0.01" or 1 mB or hP a click, wrapping at 22.00" and 32.99"),
      read-only when an air data computer sends it (`Input.Airdata.IsInterfaced` with a `BaroSource` other than 0;
      the Self Test page's barometer likewise), so that ALT 1 has `Leg` as its one stop (none
      while the course is read from the indicator: ALT then opens it with the cursor off); its MSA and ESA come from
      `AltitudeMinimums`, which computes them in the calculation tick for two ticks after ALT 1's display tick last
      asked, so that ALT 1 shown again after more than 2 s shows dashes until the next calculation. The ESA is the
      KLN 90B's rule of its NAV 3 (#502): to the active waypoint in OBS mode and off the plan, else on along FPL 0 to
      its last leg, or to an approach's missed approach point and no further (design of session 18, section 10). ALT 2's
      six fields are `StepField`s that call `Vnav`, which owns every rule; the cursor moved onto the vertical speed
      while VNAV is inactive starts it in the display tick (`Vnav.startByCursor`, the KLN 90B's NAV 4 pattern).
      `splitCountdown` and `shownAdvisory` there are shared with NAV 1's line 4.
    - **VNAV** (`data/Vnav.ts`; 4-17 to 4-21; design of session 14, section 9): `memory.vnav` (`VnavMemory`) holds the
      state (Inactive, Armed, Active), the selected altitude, which the altitude alert reads too, the waypoint (a leg
      of FPL 0, or null for the active waypoint), the offset, the vertical speed, the slope and the alert's flag, and a
      power-on resets it in place; the groundspeed and the entered indicated altitude are kept settings. The slope is
      set once when the path is laid, from the vertical speed and the entered groundspeed, and the path runs through the
      target point at the selected altitude (the maintainer's option A); the time to the start runs on the GPS
      groundspeed, and a time of 0 or less makes VNAV active. The target distance is the distance along FPL 0 to the
      VNAV waypoint plus the offset, with the KLN 90B's rules for a sequenced waypoint and for one the unit does not
      sequence (#516). A waypoint no longer valid (#338) or the selected altitude reached ends VNAV and resets its
      inputs; a changed input of ALT 2 other than the groundspeed and the vertical speed makes it inactive with the
      inputs kept. The offset's positive end is the next leg's whole NM less 1 (`offsetCap`, from one trainer reading).
      `VnavAlert` posts `Vnv Alert` once per arming when the time to the start first falls to 90 s, unless ALT 2 is
      the page in the page area and no full-screen page covers it (B-6, #418, #517).
    - `Set2Page`'s last field is `Mag Var` (`controls/editors/MagvarEditor.tsx`, 4-47 ORS 02): `Auto`, or the manual
      value right-aligned in two cells with the degree sign and `E` or `W`. CLR toggles Auto and the last manual value
      at once; the first inner click opens a digit entry (the tens, the ones, `E`/`W`), whose value applies only at
      ENT (`KLN89BMagvar.setManualMagvar`). Either way sets `KLN89BMagvarState.setSincePowerOn`, which the power-on's
      reset clears: the two messages of a manual value hold only while it is set, so that a manual value kept over a
      short power-off lights no `M` (the trainer, 2026-12-09; design of session 15, section 16a).
    - **The CAL pages** (4-21 to 4-30; design of session 15): `pages/CalTripPage.tsx` (`Cal1Page`, `Cal2Page` over the
      base `TripPage`), `pages/Cal3Page.tsx`, `pages/CalAirPages.tsx` (`Cal4Page`, `Cal5Page`, `Cal6Page`),
      `pages/Cal7Page.tsx` and `pages/Cal8Page.tsx`, one class per slot, each with the mode field's stop and CRSR on its
      first own field. Their numbers are `StepField`s that act at once, without ENT. CAL 1 and CAL 2 show
      `props.trip`, whose ends are `WaypointEditor`s with the approval and `'creation'`; the editor's option
      `clearClosed` hands CLR on the closed field to the page (`P.Pos` and back), and its `empty` is read each tick
      (`P.Pos` or `_____`); the approval's ENT moves the cursor to the page's next field. CAL 3 shows `props.calTimers`
      with the system zone of SET 2. CAL 4 to 8 compute in their display ticks: CAL 4's display tick writes its pressure
      altitude into `calPrs` and CAL 6's its TAS into `cal7Tas`, which is how the values carry; CAL 6 passes the core's
      `mach2Tas` a recovery factor of 0, the temperature taken as static (figures 4-89, 4-90). A value in another unit
      of SET 8 is stepped as shown and stored in the base unit (the speed helpers and `safeAltitude` of
      `data/UnitFormat.ts`), and every result is computed from the value shown (the trainer's ETE `6:40` in kph for
      `6:41` in knots). CAL 7's wind is the core's `Wind.ts` with the true heading by `props.magvar` at the present
      position; while a heading input arrives its `Hdg:` line is blank and no stop, and the wind takes the input's
      heading, following the input as it comes and goes (4-29, #458). CAL 8's waypoint, date and zone are `memory.cal`,
      the date a `DateEditor` applied at ENT, the zone a `ZoneSelect` over `Cal8Zone`, and the times the core's
      `Sun.ts`, truncated to the minute. The formats they share are `data/CalFormat.ts`.
    - **The SET and OTH pages of session 16** (design of session 16; the trainer, 2026-12-09,
      `docs/kln89-trainer-data/2026-12-09/report-session-16-oth.md`), one class per slot, each with the mode field's
      stop; the class comments have the cells. `Set3Page` (2-5 to 2-8) steps through three screens on one page:
      `Update pub DB?` with the guide's key, ENT to `Approve?`, ENT to `Data Loader` / `Not Ready`, CLR one screen back;
      nothing is erased and navigation goes on. `Set10Page` (3-67, 3-68) shows `props.busMonitor`'s last reading
      in the trainer's format, with the emergency battery's voltage on a second screen where the aircraft has one, and toggles `busAlertEnabled` between `OFF` and the configured voltage with a `KnobSelect`;
      the delay's row shows only while the alert is on. `Set11Page` (3-9) steps `minBrightness` 0 to 9 without
      wrapping, `4 Default` at the factory step. `Oth6Page` (figure 3-196 of Rev 4) has no field: the host's number from
      `VERSION` (`hostVersion`), the receiver's a constant, the data base's `23-088` and the core's
      `Database.cycleIdent`. **The fuel pages** (`pages/FuelPages.tsx`, `FUEL_PAGES`: `Oth7Page` to `Oth10Page`; 4-41
      to 4-44) show `props.fuelComputer` in its unit, with the arithmetic of `data/FuelPlanning.ts`: the destination is
      NAV 3's (`getDestination()`, its ETE `eteToDest`), a groundspeed counts above the engine's 2 kt of an ETE with a
      fix, and a flow of 0 or less is none. OTH 7 has two screens (`OTH+7` on both); its one field is the fuel on board
      (only with `FOBTransmitted` false, through `enterFob`) on screen 1 and the reserve on screen 2, the setting
      `fuelReserve`, which OTH 8 shares; each steps 0 to 9999 at once and wraps, CLR and ENT doing nothing. OTH 9 and
      OTH 10 list both engines of a twin (`numberOfEngines` 2) and the total alone otherwise; OTH 10 is dashed without
      `FuelUsedTransmitted`. **The air data pages** (`pages/AirdataPages.tsx`, `Airdata1Page` and `Airdata2Page`; 4-45,
      4-46) show `props.airdata` and know their numbers from the configuration (OTH 11 and 12, or 7 and 8). The first
      has the TAS and Mach and, while a heading arrives, the head- or tailwind and the wind by CAL 7's rules, its layout
      following the heading from tick to tick; the second the SAT, the TAT and the pressure and density altitude by CAL
      5's rounding (`resultValue` of `CalAirPages.tsx`). `buildPageTree(props)` builds the OTH slots by the
      configuration (`othSlots`, design 10): OTH 1 to 6, then the fuel pages with a fuel computer, then the air data
      pages with an air data computer, the inner knob wrapping from the last to OTH 1.
    - **OTH 3** (`pages/Oth3Page.tsx`, 5-27, 5-28; design of session 19b, section 8; the trainer, 2026-12-11), in the
      tree whatever the approval, with the mode field's stop; it keeps nothing, so a visit shows its defaults again.
      `RAIM @Dest:` with a `WaypointEditor` over all types with the approval and no creation (an ident nothing has gives
      `INVALID_ENTRY_MESSAGE`, `Invald` / `Ent`), whose option `steadySuffix` keeps the default's suffix lit while the
      ident flashes; `ETA:` with a `TimeEditor` given the option `colon` (` 0:19`, open `00:__`); and the system zone in
      a `ZoneSelect`. The defaults are `getDestination()` with its suffix and now plus `eteToDest`, dashed without one,
      followed while both are defaults and the ETA is more than 2 minutes off (#473's rule), and kept while the ETE is
      gone; an entered destination sets the direct ETA, and an entered ETA earlier than now is the next day's. The page
      starts `props.raimSeries` at its build, at ENT on either field and at each refresh, for the destination at the
      ETA with the approach's alert limit and the altitude aiding of the gate of ACTV, and cancels it when it goes.
      Rows 2 and 3 show `RAIM Info` / `Not Available` without a destination or an ETA, `RAIM Calc` / `In Progress`
      while the series runs, then the first interval of `data/RaimIntervals.ts` (`raimIntervals`: the samples merged
      into intervals of one answer, each with its times in the zone shown); further intervals go two to a screen, the
      page id `OTH+3`, the fields on the first screen only.
- **Settings:** the user settings are saved per aircraft model under `KLN89.<ATC MODEL>.profile_1`: so far the
  power cycles, the barometer setting, the receiver's clock offset, the zone and the offset of LCL, the last position,
  the receiver's almanac and ephemeris records, fast GPS acquisition, the three units of SET 8, the character of SET 5
  (`defaultFirstCharacter`) and the last waypoint of each waypoint page (`lastApt`, `lastVor`, `lastNdb`, `lastInt`,
  `lastUsr`, a V2 ICAO saved by the core's `SavedWaypoint`) and the criteria of SET 6, `nearestAptMinRunwayLength`
  (feet, default 1000) and `nearestAptSurface` (`SURFACE_HRD_SFT`, ANY, by default), the active waypoint
  (`activeWaypoint`, saved from session 8a on) and `turnAnticipation` (true, SET 4), names of the core's type, and
  NAV 4's `nav4Range` (0 for AUTO), `nav4Orientation` (`N`), `nav4Vor`, `nav4Apt` (both off) and `nav4Row3` (the
  groundspeed), SET 9's `altAlertEnabled` (false), `altAlertWarn` (300 ft) and `altAlertVolume` (99), names of the
  core's type, and ALT 2's `vnavGroundspeed` and `vnavFromAltitude` (0 each), which the trainer kept over a relaunch,
  and the inputs of the CAL pages, kept for the same reason: the trip of CAL 1 and CAL 2, `calTripFpl` (false),
  `calTripPlan` (0), `calTripFrom` and `calTripTo` (a V2 ICAO, empty for none) with `calTripFromPPos` and
  `calTripToPPos` (false), and `calTripGs`, `calFuelFlow` and `calReserve` (0); CAL 4's `cal4Ind` (0, feet) and
  `cal4Baro` (29.92 inHg); `calPrs` (0, feet), `calTempNegative` (false), `calTempMagnitude` and `calCas` (0, knots),
  which CAL 5 and CAL 6 share; CAL 7's `cal7Tas` (knots) and `cal7Heading` (magnetic), 0 each; SET 7's
  `airspaceAlertEnabled` (true) and `airspaceAlertBuffer` (500 ft), names of the core's type, SET 10's
  `busAlertEnabled` (false) and SET 11's `minBrightness` (4), the fuel on board the pilot entered with its countdown's
  sample, `fuelOnBoard` (0, in the fuel computer's unit) and `fuelUsedSample` (-1 for none), names of the core's type,
  and the reserve of OTH 7 and OTH 8, `fuelReserve` (0), all kept because the trainer kept them over a relaunch
  (`settings/KLN89BUserSettings.ts`). The remarks of airports
  and user waypoints are settings of their own under the same key prefix (`settings/KLN89BUserRemarkSettings.ts`): the
  slots `rmk0` to `rmk99`, each the waypoint's V2 ICAO followed by three lines, and `remarkFormat`, 2 from the start,
  so the core's conversion of the KLN 90B's old slots never runs here. `REMARK_LINE_LENGTH` there is the only place
  that names the line length. The user waypoints are settings of their own too (`settings/KLN89BUserWaypoints.ts`):
  the slots `usr0` to `usr499`, each empty or `<V2 ICAO>;<latitude>;<longitude>` in degrees with seven decimals, and
  `userWaypointFormat`, 1, for a later change of the format; `MAX_USER_WAYPOINTS` there is the only place that names
  the limit. `settings/UserWaypointPersistor.ts` restores them at the boot (nothing, when one slot does not parse:
  the boot then wipes them) and writes only the slot of a waypoint added, moved or removed; a waypoint keeps its slot.
  The flight plans are settings of their own too (`settings/KLN89BUserFlightplans.ts`): the slots `fpl0` to `fpl25`,
  each empty or the plan's en route waypoints as V2 ICAO strings followed by the trailer of their fly-over flags (the
  core's `FlightplanStore`, the KLN 90B's format), and `flightplanFormat`, 1, for a later change of the format;
  `KLN89B_FLIGHTPLAN_COUNT` there names the number of plans.
  The aircraft configuration is read from the `panel.xml` instrument named `KLN89` through the core's `PanelXmlReader`.
  Its keys so far are `LVarPrefix` (default `KLN90B_`) and `FlightPlannerId` (default `kln89`; #578, session 22: the
  parser builds `settings.lvars` by `lvarNames` of `src/LVars.ts` and keeps `settings.flightPlannerId`, every class
  reads the names from there, and `Hardware`, built before the parse, gets them by `setLVars` right after it and writes
  its knob's position then), `Approval` (`VFR`, `EnRoute`, `Approach`; default `Approach`), `Input.AltimeterInterfaced`
  (default true), `Input.ObsSource` (0, 1, 2; default 1), `Input.ElectricitySimVar` (empty by default: the knob alone),
  `Output.WriteGPSSimVars` (default true) and `Output.AltitudeAlertEnabled` (default false, the real unit's factory
  setting, IM 2-62: whether altitude alerting is installed; the aircraft must ship `kln_short_beep`), the fuel
  computer's `Input.FuelComputer.IsInterfaced`, `Unit`, `Type`, `FOBTransmitted`, `FuelUsedTransmitted` (the KLN 90B's
  keys and defaults) and `FullFuel` (0 to 9999; without it the aircraft's `FUEL TOTAL CAPACITY` in the unit, taken at
  the boot), the air data computer's `Input.Airdata.IsInterfaced` and `BaroSource`, `Input.HeadingInput` (`true` for
  `PLANE HEADING DEGREES GYRO`, or a SimVar's name, as the KLN 90B's #405), and the bus monitor's
  `Input.BusVoltageSimVar` (`ELECTRICAL MAIN BUS VOLTAGE`), `Input.BusVoltageAlert` (0 to 33 V, 10) and
  `Input.BusVoltageAlertDelay` (0 to 99 s, 15; MNT 4, IM 2-64), and the emergency battery's
  `Input.EmergencyBattery.ElectricitySimVar` (empty) and `UseBelowVoltage` (10.2; MNT 1, IM 2-63; #711). For the failure system, and
  used by nothing yet (#710): `Output.ExternalAnnunciators.MsgInstalled`, `WptInstalled`, `ArmInstalled`, `ActvInstalled` (false). A key counts only right below its
  parent. **Rules of the KLN 89's own** (the KLN 90B ignores
  such keys without a word, #360): a key of the fuel computer without `Input.FuelComputer.IsInterfaced`, and
  `BaroSource` without `Input.Airdata.IsInterfaced`, and `UseBelowVoltage` without the battery's SimVar, and a battery without `Input.ElectricitySimVar`, is reported as a
  problem; and **the heading needs the air data
  computer**, because the KLN 89 has no ARINC 429 and takes its heading only inside the air data formats C and D of its
  RS-232 input (IM 2-68, A-1 to A-7), so `Input.HeadingInput` without it is a problem and the heading stays off. The
  parser keeps the configured heading as `input.headingConfigured` and seeds `L:KLN90B_HeadingInput`, the runtime
  override, from it; `SimVarSync` sets the live `input.headingInput` that the core's `IndicatorInputs` reads to both
  together, so that `isHeadingAvailable()` alone answers for NAV 4, CAL 7 and the wind, and no page asks for the air
  data computer. `FOBTransmitted` and `FuelUsedTransmitted` both false are a problem too, as on the KLN 90B: nothing
  then counts the entered fuel on board down (#619). `docs/aircraft-interface.md` has every key. The engine's `obsTarget` is 0 and its LEG/OBS
  switch absent for good, without a key: the KLN 89's connector has no course output and no LEG/OBS input (IM 2-7,
  2-8), and OBS is its button (design of session 13, section 2).

## The display and its font

Read **[docs/font.md](font.md)** before you touch the screen, a glyph or the stylesheet. In brief:

- The display is a dot matrix: 23 cells by 4 text rows, a cell is 7 dot columns by 9 dot rows, and the page bar lies
  below the text rows. The screen is DOM text in `<pre>` rows, built by the components (`src/Screen.ts` has the
  grid); **a lit dot is a round dot of its own in the font, on a square pitch**, and `KLN89B.scss` makes the dots
  glow and cast a halo.
- **The display has no backdrop: it draws only what is lit.** The sim takes every pixel of the instrument as emitted
  light, so anything drawn where no dot is lit glows at night, also with the unit off. What the unlit display shows,
  it shows in the light of its lit dots: the halo (a wide shadow in the filter of the lit layer `.glow`, which has the
  panel's size) and the unlit cells (`.cells`, a dark pattern over the dot matrix). A test holds the list of
  everything the display's rules paint, and the whole of the rules of its layers. The sim's cost of drawing the lit
  layer again grows with the width of every shadow in its filter; docs/font.md has the numbers.
- **The brightness dims the lit layer `.glow` only,** by its opacity, never the instrument or the root `.kln89b`, which
  stays opaque black: the pop-out window shows what lies behind a translucent instrument (the maintainer's check in
  the sim, 2026-12-09). `services/BrightnessManager.ts`, a display tickable, reads `AMBIENT LIGHT SENSOR` for the
  photocell (3-9; fictional, inside the bezel, so no port), takes it on a log scale smoothed over 2 s, and runs the
  opacity from SET 11's step minimum at a value of 1 or less to 1 at 2000 or more; the step minimum is
  `0.35 * (1 / 0.35) ^ ((n - 1) / 8)`, so step 1 is the night look of 0.35 and step 9 full brightness. The curve and its
  ends are the maintainer's tuning in the Black Square Turbine Duke (design of session 16, section 8), not the guide's.
  The style is written only when the opacity changed. An aircraft of MSFS 2020 reads a large value there and shows full
  brightness.
- **`font/matrix.glyphs` and `font/map.glyphs` are the only source of the glyphs.** The build writes the font files
  of the cells from the first (`tools/font/`); no font file is committed. The second has no font: NAV 4's map plots
  its pictures.
- **NAV 4's map is a grid of lit pixels, not text** (docs/font.md, "The NAV 4 map"): the core's drawing
  (`klncore/src/map/`) computes it, symbols and labels with a one-dot dark outline, and its canvas in the lit layer is
  painted from it, one copy of the font's dot per lit pixel, only when it changed. No `fillText`. Its text stands on
  four text rows shifted 4 dot rows down (`data-grid="map"`), which the screen reader reads apart.
- **A glyph's picture changes only on evidence, and the evidence is written in its header:** a photo of a real unit
  beats the KLN 89 trainer, which beats the figures of the Pilot's Guide. The guide's figures are not exact.
- After a change of a glyph, run `npm run font:sheet`: it draws `docs/font-glyphs.svg` again, and a test fails until
  it is run.
- One character is one cell. A glyph of two cells has two characters, and special glyphs have named code points
  (docs/font.md lists them).
- **The deviation indicator's cell pictures are composed by the build** (`tools/font/deviation.mts`) from its base
  glyphs, with the bar at every dot offset, in a block of the Private Use Area; they are never drawn by hand, and only
  they invert the cursor's underline under the bar. docs/font.md has the block and its rules.
- The size of a dot in pixels is in three places, `KLN89B.scss`, `src/Screen.ts` and `tools/font/font.mts`, and a
  test holds them together. Keep the dots on whole pixels: a dot that falls between pixels blurs.
- **The look can only be judged in the sim.** Coherent GT draws the dots of the font and the glow (the maintainer's
  check of 2026-12-04), but softer than Chromium: a blur in the filter ran the dots together there, so the glow has
  none. It also draws a canvas at its own pixel size, whatever size the stylesheet gives it. After a change of the
  stylesheet or the dot outline, ask the maintainer for a screenshot of the popped-out panel.
