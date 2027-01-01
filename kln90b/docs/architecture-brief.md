# The KLN 90B's architecture in brief

One pass over the wiring: the boot, the ticks, the GPS receiver, the failures, the navigation, the navdata, the inputs,
the UI, the rendering and the input. It was the section "Architecture in brief" of `CLAUDE.md` until 2026-12-12, when
it moved here so that it is read on demand. Paths are relative to the project folder `kln90b/`; a source file named
without a folder is in `src/`. [architecture.md](architecture.md) is the full reference.

- **Boot:** `KLN90B.tsx` (a thin `BaseInstrument`) creates `KLN90BCore`, whose `init()` builds everything;
  `KLN90BPlatform` supplies navdata, the facility repository and the EFB route manager (tests pass fakes). `init()`
  parses panel.xml, builds the sensors, navdata and persistence, then `VolatileMemory` and the services. It then
  publishes `propsReady` with **`PageProps`** (`src/pages/Page.tsx`), the single services bag every page and control
  receives. One `EventBus` is shared by everything, except the GPS receiver's private bus that syncs nothing (#463).
  User settings are saved per aircraft model under the key `"<ATC MODEL>.profile_1"`.
- **Ticks** (`TickController`, in the core as `@klncore/TickController`): the display runs at 4 Hz (blink = every 4th
  tick), the calculations at 1 Hz through an ordered list of tickables, the fast tasks at 10 Hz (`FastNavigation`: it carries
  the XTK forward between the calculations and moves the ramps of the CDI scale, #643; `RollCommandTick`: it sends the roll command behind its limiter,
  #702), and the XTK output filter at 16 Hz.
  They run only while powered and not hot-swap-disabled.
  **DOM changes happen only inside display ticks** (`tick(blink)`/`redraw()`); input handlers only change state. This
  emulates the slow CRT.
- **Tick cost is the sim's frame time.** The sim stalls while instrument JS runs, so a long 1 Hz calculation tick is a
  freeze the pilot feels every second. Users run much slower PCs than the maintainer's, and Xbox Series S and
  PlayStation, none of which can be measured. The working bar: the worst case of one tick's work, assumed 10× slower
  than Node on the maintainer's PC, stays well under one 30 fps frame (33 ms). Measure with a throwaway benchmark: in
  Node, or injected temporarily into the self-test page, where the maintainer reads the result in the Coherent GT
  debugger console. Throttle expensive work (the nearest and airspace searches run every 10 s), and reuse cached
  objects in hot paths instead of allocating, as the SDK's geo classes do.
- **GPS** is core code, shared with the KLN 89B: it lives in `klncore/src/gps/` and its failure partners in
  `klncore/src/gps/failures/`, imported as `@klncore/gps/…` (the paths below are in that folder). `Gps.ts` wraps the
  SDK `GPSSatComputer`. It models hot, warm and almanac-search starts from the stored
  position, almanac, ephemeris and clock (`GpsSearch.ts`), and the GPS week rollover.
  Once there is a fix, a measurement strategy (`GpsMeasurement.ts`) gives the position, ground speed and track: in the
  sim a simulated receiver (`GpsErrorModel.ts`, `GpsPositionFilter.ts`) whose errors follow the satellite geometry and
  the altitude input and are smoothed by a Kalman filter, and in the tests the exact sim position unless a test opts
  in. The unit has its own receiver solution (`GpsSolution.ts`): a fix needs four satellites, or three with the
  altitude input, and RAIM availability follows from the slope method against the alert limit of the flight phase.
  STA 1, STA 2, the messages and the approach gate use it (the rows and the state of STA 1 are `ReceiverStatus.ts`),
  and STA 5 and the gate predict it through an SDK prediction
  context, STA 5 one prediction per calculation tick through the core's `RaimPredictionSeries` (#589).
  `GpsFailures` (`failures/`, #460) blocks satellites for the receiver failures and puts a bias on one satellite.
  Jamming and spoofing come from simulated ground transmitters (`GpsTransmitter.ts`,
  `failures/Transmitters.ts`, #465) whose levels raise the noise floor, and a spoofer's fake satellites take the unit's
  channels (`failures/FakeReceiver.ts`) and enter a mixed solution with a residual RAIM test (`failures/RangeErrors.ts`).
  Each satellite has its own SNR (`GpsSignal.ts`, #467: antenna tilt, block, fade, jitter, minus the transmitters' noise
  rise), and one lock rule loses and reacquires satellites for every cause. The wrapper reaches into private SDK
  internals, so recheck it after SDK upgrades.
    - **What stays in the KLN 90B** is the failure system (`src/failures/`): the receiver asks it through the
      `ReceiverFailureSource` (`failures/ReceiverFailureSource.ts`), which the KLN 90B's `Failures` implements and the
      KLN 89B replaces by `NO_RECEIVER_FAILURES`. The unit also passes in the options of `GPS` (the asset URLs, take-home
      mode), a listener for the two events whose messages are the KLN 90B's, and its measurement, antenna and signal
      random from the platform. The receiver is exempt from the core's rules on input ports and engine state
      (`klncore/CLAUDE.md`).
- **Failures** (`src/failures/`, #458): a stateless service over saved settings, an MTBF trigger and a detector in
  the calculation ticks, and failing `Interconnect` ports. Read `docs/failures.md` before touching them.
- **Navigation** uses the project's own model, deliberately *not* the SDK flight plan or LNAV. The engine is core
  code, shared with the KLN 89B (`klncore/src/`; docs/architecture.md, Core 5): it reads and writes through the core's
  `NavSensors`, which `Sensors` meets, and its state is the core's `NavState`, which `NavPageState` extends.
    - 26 flight plans (FPL 0 is active) of at most 30 en-route legs (FPL 0 up to 45 with procedures), the sizes the
      unit passes (`data/flightplan/KLN90BFlightplanSizes.ts`), and the core's `ActiveWaypoint` with its turn stack.
    - The flight plan's storage (`FlightplanStore`, with the fly-over trailer), its room logic (`legsToMakeRoom`,
      `insertLegIntoFpl` and the rest of `FlightplanEdit.ts`) and the values the D/T pages show beside its waypoints
      (`flightplanColumn`) are core code (`klncore/src/data/flightplan/`), as the fly-over rule of #77
      (`klncore/src/data/navdata/FlyOverWaypoints.ts`), and so is `procedureAirportIndex` (#480, in `FlightplanEdit.ts`
      since the KLN 89's session 18), and so is `moveArcEntry`, which moves a DME arc's entry (`ArcEntryMove.ts`, since
      the KLN 89's session 19b; its callers publish `NO INTRCEPT`).
    - The core's `NavCalculator.ts` (1 Hz): DTK/XTK, sequencing and turn anticipation, sim outputs.
    - `RollSteeringController.ts` (1 Hz) with `RollSteeringLaw.ts` and `RollCommandLimiter.ts` (10 Hz) in `services/`: the bank for an autopilot,
      `L:KLN90B_RollCommand` (#702).
    - The core's `ModeController.ts`: ENR/ARM/APR and LEG/OBS modes. OBS is a direct-to from a synthetic waypoint
      1000 NM away. Its messages reach the status line through `NAV_MESSAGES` of `KLN90BCore`.
    - The core's `SidStar.ts` (`klncore/src/data/navdata/`, moved there for the KLN 89 in its session 18): converts SDK
      procedures to KLN legs and filters out procedures with RF legs or RNP AR. It takes the unit's names as a
      `ProcedureNames`: the KLN 90B's approach names and suffix glyphs are `data/navdata/ProcedureTexts.ts`
      (`KLN90B_PROCEDURE_NAMES`).
- **Navdata:** always go through `KLNFacilityLoader`. It merges `KLNFacilityRepository` (user waypoints of *any* type;
  ICAO region `XX` = user, `XY` = temporary) with the sim database. Both, with `IcaoBuilder`, `Database` and
  `PendingCalls`, are in the core (`@klncore/data/navdata/…`, `@klncore/services/PendingCalls`); the tests' navdata
  fakes (`MemoryFacilityClient`, the builders) are in `klncore/testing/navdata/`.
- **Inputs:** `SensorsIn` holds the core's `Airdata`, `IndicatorInputs` and `FuelComputer` (`@klncore/inputs/…`),
  which read through the core's input ports; `Interconnect` implements the core's `AircraftInputPorts`.
- **UI:**
    - `MainPage.tsx` keeps a page stack for each side plus an overlay stack for full-screen pages
      (MSG, Super NAV 1/5, SET 0). It tells a left page when it shows again after another page covered it
      (`shownAgain`): an FPL page with its cursor off starts at its first row then (#674).
    - `PageTrees.ts` defines `LEFT_PAGE_TREE`/`RIGHT_PAGE_TREE`, which `PageTreeController.ts` walks. The outer knob
      selects the page group and the inner knob the page.
    - **Pages are recreated on every knob step**, so state that must survive a page change goes in `props.memory`
      (`VolatileMemory`). State the unit keeps over a power cycle is a user setting instead. State kept only over a short
      interruption stays in memory behind the 5-minute check (`RESET_TIME`, 6-5), as the pilot-entered magnetic variation
      does; a sim restart counts as a long interruption and loses it. Everything else in `VolatileMemory` is reset at a
      power-on, which a guard test holds.
    - A tree slot is identified by `instanceof`, so every slot needs a distinct class (hence `Fpl0Page`…`Fpl25Page`).
- **Rendering:** DOM text in `<pre>` using the custom font `kln90b.ttf`, on a **23×7 character grid** (each half page
  is 11×6, and row 7 is the status line). Each character cell is 9×13 px scaled ×4, which gives the 860×388 screen.
    - The font is built from the glyph table `font/matrix.glyphs` (#576); no font file is committed. A glyph changes
      in the table, and `npm run font:sheet` draws `docs/font-glyphs.svg` again. docs/font.md has the tables.
    - Keep `src/data/Constants.ts` in sync with the variables in `KLN90B.scss`.
    - Special symbols are mapped onto spare Latin-1/Greek/Cyrillic code points; docs/font.md lists them.
    - The NAV 5, Super NAV 5 and APT 3 maps are drawn on the core's grid of lit pixels (`klncore/src/map/`, #577), the
      same drawing as the KLN 89's NAV 4: hand-drawn pixel lines, symbols and labels plotted from the pictures of
      `font/map.glyphs` with a one-pixel dark outline, lines first. A label takes the corner away from the aircraft on
      Super NAV 5 and away from the middle of the map on APT 3; NAV 5 draws no labels (its waypoints are numbered symbols).
      `Canvas.tsx` paints the canvas from the grid only when it changed, or when the canvas is a new element
      (a page rendered again after a page over it closed). No `fillText` on a map.
    - The aircraft stands three quarters down the map outside north up, and in the middle north up and in an OBS mode with an
      active waypoint (`aircraftOffset`, #738; figures 6-20 and 6-22 against 6-26). The OBS line runs to the edges.
    - The scale AUTO of Super NAV 5 (3-36) is the core's `chooseAutoRange` (#662), the rule of the KLN 89 trainer, which counts
      an offset behind an aircraft that stands low four times. `memory.navPage.superNav5ActualRange` keeps the range.
- **Input:** H event → `KLN90B.onInteractionEvent` → `PageManager` → `MainPage`.
    - Knob, CLR and cursor handlers return `boolean` (handled or not). ENT returns `EnterResult`.
    - A pushed page that does not handle a knob is popped and the event is dispatched again (KLN 89 trainer behaviour).
    - `CursorController` finds fields in the order the children are declared. It uses duck typing:
      `"isReadonly" in el` marks a field. A read-only field is no stop; the OBS course alone keeps a cursor that is on it
      when the indicator supplies it (`keepsCursorWhenReadonly`, #675).
