# CLAUDE.md of klncore

Read the root [CLAUDE.md](../CLAUDE.md) first; its section "What belongs in which project" is the rule set of this
project. This file adds what is specific to working inside the core.

## What this is

The logic that the KLN 90B and the KLN 89B both use. It is not a package of its own: each unit compiles the core's
sources into its bundle. It grows on demand, when the KLN 89 needs something the KLN 90B already has.

- `src/` is what the units import as `@klncore/…`. It ships in both units.
- `testing/` is test support for all projects, imported as `@klncore/testing/…`: the fakes of the sim globals
  (`testing/sim/`), without which the SDK does not even load in Node, with `staticCaches.ts`, which clears the SDK's
  static caches and a singleton by name between two booted units; and the navdata fakes (`testing/navdata/`):
  `MemoryFacilityClient`, the facility client over a list of facilities and airspaces, the builders `airport()`, `vor()`,
  `ndb()` and `intersection()`, the airspace builders (`airspaces.ts`) with copies of real areas (`airspaceCopies.ts`),
  and the distance helpers they need (`geometry.ts`, with `pointFrom`), and `arcRoute.ts`, a plan with a DME arc of
  10 NM around a station, for the core's tests of the active waypoint and of `moveArcEntry`. `testing/sim/timezone.ts`
  has `answerTimezone`, the answer to the sim's time zone call. `testing/sim/FakeXhr.ts` serves a unit's `coui://` files
  from the resources folder the unit passes in, and the ephemeris. `testing/gps/` has the receiver's test support: the
  stub prediction satellites, the antenna gain of a transmitter, the allocation counter, `forceNoiseRise` (a noise rise on
  every satellite's signal), `MemoryReceiverFailures`, the test double of the failure source, and `bootReceiver`
  (`receiverBoot.ts`), which boots the receiver without a unit: the bus, the settings, the sim's time and position and
  the fake XHR, with a power-on, a tick and a move for a test to drive it.
  `testing/flight/` is the unit-independent part of the flight tests: the point-mass `Aircraft` (its altitude follows
  its `verticalSpeedFpm`, 0 by default), the `World` of facilities and airspaces, the pilots (`pilots.ts`; the coupled
  autopilot reads the roll-command LVar the unit names), the `FlightRecorder` and the textbook geometry for expectations
  (`geo.ts`). A unit's `Flight` boots the unit and
  flies them. `testing/nav/fakeNav.ts` runs the navigation engine (`NavCalculator` and `ModeController` over a
  `NavState`) without a unit: a stub GPS (`StubGps`) the test moves, the recorded outputs (`RecordingNavOutputs`) and an
  empty FPL 0 of the sizes its option `sizes` names (the KLN 89's 20 and 35 by default), ticked by the test.
  `testing/navdata/procedures.ts` builds SIDs, STARs and approaches that the core's `SidStar` conversion accepts,
  and airports that carry them (`withProcedures`); kln90b/test/README.md, "Procedures", has its use. Its own test,
  `test/unit/testing/procedures.test.ts`, converts through `SidStar` and moved from the KLN 90B with it, as did the
  reader it uses, `identsOf` (`testing/navdata/idents.ts`: the idents of legs, which the KLN 90B's harness
  re-exports).
  `testing/efb.ts` (moved from the KLN 90B's harness in session 21 of the KLN 89, which the KLN 90B's `platform.ts`
  re-exports) has the EFB's side: `FakeRouteManager`, the members of the SDK's `FlightPlanRouteManager` that the
  import and the answer use (`sync(route)` emits a synced route, `request()` asks for the unit's route, whose answer
  lands in `replies`), and `efbRoute`, which builds a route of airports, procedures and en route legs (a facility,
  a lat/lon, a point-bearing-distance, an airway exit or the present position) as the EFB names them.
  `testing/fixtures/ephemeris-2022/` is the frozen ephemeris the tests fly on.
  It never ships: the rollup alias does not resolve it.
- `tools/` is build tooling both units use: the rollup alias plugin, the plugin that imports a glyph table as text
  (`glyphsAsText.mjs`, for the maps), the TrueType writer the units' font builds use (`font/truetype.mts`), the
  generator of a package's `layout.json`, the check of a bundle for syntax the
  sim's engine cannot parse (`coherentSyntax.mts`, below) and the generator and checker of the ephemeris file
  (`ephemeris.mts`), which reads the sources in `ephemeris/`. Both units ship that data; their builds write it into
  their packages. `ephemeris/` holds the sources, and its README says how to update them.
- `test/` holds the core's own tests, one Vitest project in Node.

What is in `src/` now:

- `TickController.ts`: the display, calculation and signal loops, which run while the unit is powered and enabled.
  Its rates are the KLN 90B's; the KLN 89 takes them as an assumption.
- `PowerSupply.ts`: the power knob, the aircraft power with the ride-through of the battery module, the power cycle
  count and the memory loss. It knows no unit: the unit passes in its bus, its settings, its three power H events,
  the LVar of the knob, the failure hook of the battery and two callbacks, `onPowerOn` and `onPowerOff`, which run
  before the power event and get its data, so that a unit can reset its memory and choose its page first.
- `PowerEvent.ts` (the power event, its data and the memory loss event, and the 5-minute rule of a power-off:
  `RESET_TIME` and `isLongInterruption`, which both units' volatile memories ask whether a Direct To survives) and
  `ErrorEvent.ts` (the error event and `reportErrors` for the promise of an async input handler). Each unit shows the
  error on an error page of its own.
- `settings/CoreUserSettings.ts`: the settings type of the core (below).
- `settings/PanelXmlReader.ts`: finds a unit's `<Instrument>` in the aircraft's `panel.xml` by the name the unit
  passes in, reads a dotted key as text, boolean or choice, and collects a problem line for each rejected value. Each
  unit's parser holds its keys and uses the reader.
- `settings/NavPlaneSettings.ts`: the plane settings the navigation engine reads (the OBS target, whether a LEG/OBS
  switch is installed), which each unit's plane settings meet.
- `data/`: the sunrise and sunset, the time helpers, the type aliases of the units, the conversions of the air data
  (`Conversions.ts`: the density altitude of the standard atmosphere since #580, and `mach2Tas` with a recovery factor,
  1 for the KLN 90B's total temperature and 0 for the KLN 89's static one), the wind triangle (`Wind.ts`, moved from
  the KLN 90B for the KLN 89's CAL 7), `SavedWaypoint.ts`, a waypoint kept over a power cycle in a user setting as
  its V2 ICAO string (#192), `StoredIcao.ts` (`parseIcaoStringV2`, the strict read of a stored V2 ICAO string of the
  user waypoint and flight plan slots, which a V1 string fails, #575), `Text.ts`, which reduces a database text to the
  characters of the display, `NumberFormat.ts` (`padInt`, `padFixed`, `withSign`), `AirportNameFormatter.ts`, the
  airport name shortened to the length the unit passes (KLN 90B 3-26, KLN 89 3-26), `SustainedCondition.ts` (a
  condition that has held without a break for a duration, on the time the caller passes in), and `CountryMap.ts`, the
  states and countries of appendix D by region (`getCountry`). The KLN 89's guide adds Macedonia to appendix D, which
  the KLN 89 maps itself (`kln89/src/data/Countries.ts`).
- `data/NavState.ts`: the state of the navigation engine (the mode, `NavMode`, the deviation, the distances, the
  approach and integrity state, the waypoint alert, `startPageWaypoint`, the waypoint of the first page after a
  start-up), with its rule for a power-on (`resetForPowerOn`); it holds the
  `ActiveWaypoint` and the airspace alert's warned and entered areas (`airspaceWarned`, `airspaceEntered`). The KLN
  90B's `NavPageState` extends it with the state only its pages read.
- `data/flightplan/`: `ArcData.ts`, the type of a procedure's DME arc that the leg of its entry holds (`SidStar.ts`
  builds it, below). `Flightplan.ts` is the flight plan: its legs and their types, the sizes the unit
  passes (`FlightplanSizes`, `legsFit`) and the events it publishes. `ActiveWaypoint.ts` holds the active leg of FPL 0
  or a Direct To, the turn plan with its stack, and the sequencing of the plan; it keeps the active waypoint in the
  setting `activeWaypoint`. `DestinationDistance.ts` has the distance to the destination along the future legs
  (`calcDistToDestination`). `LastActiveWaypoint.ts` restores the last active waypoint from that setting at the boot
  (`restoreLastActiveWaypoint`), with a callback for a waypoint that cannot be loaded, from which each unit posts its
  message. `FlightplanStore.ts` keeps the plans in a unit's `fpl0` to `fpl<n>` slots: the unit passes the number of
  plans, their sizes and the texts of the messages of deleted waypoints; a read changes nothing, the unit takes the plans
  and posts the messages. A slot holds the plan's en route legs as V2 ICAO strings and the trailer of their fly-over
  flags (`FlyOverTrailer.ts`); a slot that does not parse rejects the read (#575). `FlightplanEdit.ts` has the edits
  both units make: `roomSteps` (which waypoints must go from the front of a full FPL 0, never one of the active leg or
  the Direct To target; KLN 90B C-1, KLN 89 C-1), `deleteFrontLegs`, `insertLegIntoFpl`, `mayAddWaypointBefore`,
  `isArcEnd`, `findUsageInFlightplans` (the plan that holds a waypoint) and `procedureAirportIndex` (#480: where a
  procedure goes, a SID after the first occurrence of its airport, a STAR or an approach in front of the last; KLN 90B
  6-22, the KLN 89 trainer; moved from the KLN 90B's `FlightplanUtils.ts` in session 18 of the KLN 89).
  `ArcEntryMove.ts` has `moveArcEntry`, the move of a DME arc's entry onto the present track (KLN 90B 6-17, 6-18;
  KLN 89 5-24, 5-25), which returns its outcome, `moved`, `noIntercept` or `gone`, and leaves the scratchpad or status
  line text to the unit (moved from the KLN 90B in session 19b of the KLN 89).
  `FlightplanColumn.ts` has the values beside a plan's waypoints (`flightplanColumn`: the
  cumulative distance, the ETE and the DTK, null where a unit shows nothing or dashes), computed in display ticks for
  the rows shown into objects the caller keeps; which of the two a null is stays each page's rule.
- `data/MessageHandler.ts`: the message model of both units, `Message`, `OneTimeMessage` (dropped at the next tick once
  read) and `MessageHandler`, a calculation tickable; each unit keeps its message page and its texts. **A message of
  the core answers from a flag:** its `isConditionValid()` computes nothing, and its condition is computed in a
  calculation tick that runs before the handler's, because the KLN 89's status column asks every listed message in
  every display tick. The core's messages so far take their text from the unit: the airspace alert's (below),
  `DatabaseOutOfDateMessage` (`data/navdata/`, #175: posted when the data base expires while the unit is on, gone once
  read; KLN 90B 3-16, KLN 89 3-17, B-2) and `data/ReceiverIntegrityMessages.ts`, `RaimNotAvailableMessage` and
  `BadGeometryMessage` en route (#453; KLN 89 B-2, B-5), each a calculation tickable that the unit ticks right before
  its handler; all three moved from the KLN 90B in session 17 of the KLN 89. The receiver's messages of the approach
  modes joined them in session 19a: `BadGeometryApproachMessage` (approach active, KLN 90B B-1, KLN 89 B-2),
  `AprModeInhibitedMessage` (the ACTV gate refused, `aprIntegrityInhibit`; KLN 90B B-3, KLN 89 B-5) and
  `PressGpsAprMessage` (the integrity flag in the approach, `integrityFlag`; KLN 90B B-3, KLN 89 B-5).
  `data/ApproachMessages.ts` has the reminders of an approach, moved from the KLN 90B in the same session and built
  the same way: `ArmGPSApproachMessage` (the FAF 3 NM ahead with the approach not armed; KLN 90B B-1, KLN 89 B-1),
  `IfRequiredSelectObsMessage` (a course reversal leg, `askObs`, 4 NM ahead in Leg mode; KLN 90B B-2, KLN 89 B-3) and
  `PressAltToSetBaroMessage` (set at the arming from en route, #513, gone once the unit's ALT page shows, never while
  an air data computer sends the barometer; KLN 90B 6-8, KLN 89 5-10). The unit passes the last two functions: whether
  its ALT page shows and whether the barometer is sent.
- `data/navdata/`: the access to the navdata. `KLNFacilityLoader` merges the sim's database with
  `KLNFacilityRepository`, the user waypoints of the unit, and `IcaoBuilder` has the ICAO conventions of the user and
  temporary waypoints. `UniqueIdentGenerator.ts` (`getUniqueIdent`, `getUniqueIdentWithNumbers`; from the KLN 90B in
  session 21 of the KLN 89) makes an ident unique with the first free letter or digit, for a temporary waypoint. `Database` gives the cycle of the navdata: whether it is current, its expiration as a
  `TimeStamp`, the KLN 90B's text of the expiry date, the cycle's ident `YYCC` (`cycleIdent`, which the KLN 89's
  OTH 6 shows), and its effective date (`effective`, `isEffective`, which the KLN 89's `Recycle Power to Use` reads,
  KLN 89 B-5). `DatabaseVor.ts` says which VORs are part of the database
  (`isInDatabase`, `firstInDatabase`: no localizer, VOT or TACAN). `Scanlist.ts` holds the scan lists of the waypoint
  pages: `Scanlists` builds the lists of the types the unit passes (all five by default, as the KLN 90B uses it; a type
  not built is an empty list that never searches), and `getNextWithPrefix` steps within the idents of a prefix (the KLN
  89's scan with the cursor on). `NearestVorSearch.ts` finds the nearest VOR over a search session. `KLNMagvar.ts` is
  the unit's magnetic model at a position the unit passes, with the variation of a reference (the static
  `getReferenceMagvar`: a VOR's published one, else the model's, and the instance method `referenceMagvar` over it)
  and the variation of the OBS course (`getMagvarForObs`: the active waypoint's own by `referenceMagvar` while the
  variation is valid, else the current one, #190, #371). `referenceMagvar`, `getMagvarForObs`, `getCurrentMagvar`,
  `getMagvarForCoordinates` and `tick` are overridable: the KLN 89's `KLN89BMagvar` overrides them for its manual
  variation (KLN 89 4-46, 4-47), and the KLN 90B uses the class as it is. Two hooks exist only to be overridden,
  and change nothing for the KLN 90B (design of the KLN 89's session 19a, section 8): `getNavigationMagvar`, the
  variation of the navigation to the active waypoint, which `ModeController` asks for the DTK, the bearing and the track
  in Leg mode and `NavCalculator` for its outputs and the self test's values, returns `getCurrentMagvar()`;
  `getCurrentMagvar`, the default of `trueToMag` and `magToTrue`, keeps its meaning for every other caller.
  `getMagvarForLeg(leg, prev)`, the variation of a plan row's DTK, which `flightplanColumn` asks with the row's leg and
  the leg before, returns `getMagvarForCoordinates(prev.wpt)`. `MagvarCoverage.ts` has the latitudes where
  the model is valid. `CdiScale.ts` has the CDI scales the pilot can select in a mode (`selectableScales`) and the
  scale shown (`shownScale`; KLN 90B 5-38, KLN 89 4-41), which the KLN 90B's `CdiScaleField` and the KLN 89's NAV 1
  use. `NearestUtils.ts` has the nearest searches of the KLN
  90B and the airspace searches, over `AirspaceAreas.ts` (the copies of one area grouped, its sectors joined by a
  `SectorKey` the caller may pass; the nearest border point of an area) and `BoundaryUtils.ts` (point in airspace,
  crossings, distance, the nearest border point, and `rings`, a boundary's closed rings with its arcs cut into chords,
  which the KLN 89's NAV 4 fills to draw an area's outline); the KLN 89 uses only `getAirspacesAt` of it and builds it with
  `{vorSearches: false}`, so that it opens none of the VOR sessions (it has a nearest VOR of its own), and its nearest
  special use airspaces use `AirspaceAreas` directly. `TerminalAirspace.ts` has the rule that leaves out the en-route
  blocks (`hasTerminalCeiling`, `isEnRouteBlock`: a Class B or C with an unlimited ceiling or one stored MSL above
  FL195, #571). `SuaRules.ts` (moved from the KLN 89 in its session 17) has the rules of special use airspace both
  units use: the search filter (`SUA_SEARCH_FILTER`), the type a boundary shows as (`suaTypeOf`: the restrictive
  types, Class B and C, a TMA or CTA by the word in the name of a Class A to E, null for anything else and for an
  en-route block), the sector key (`SUA_SECTOR_KEY`), the stem of a TMA or CTA (`areaStem`), the limits
  (`highestCeilingFt`, `suaLimitsFt`) and the vertical rule with a buffer (`verticalPosition`: a Class B, C, TMA or CTA
  a cylinder below its highest ceiling, in whole feet, a floor stored MSL at 0 ft or below the surface); each unit
  formats the names and limits itself. `AirspaceAlert.ts` is the airspace alert of both units (KLN 90B 3-39 to 3-41,
  KLN 89 3-68 to 3-71; moved from the KLN 90B in session 17 of the KLN 89), a calculation tickable with its two
  message classes: the unit passes its settings (`airspaceAlertEnabled`, `airspaceAlertBuffer`), the receiver, the air
  data, the `NavState` that holds its state, the message handler, the facility loader and its texts
  (`AirspaceAlertTexts`). It searches the circle of the next 10 minutes (#570), grown in steps after a fresh start
  (#583), completes each Class B, C, TMA or CTA by a second search (#573), decides on the moment its circle was built
  for (#574), builds an answer's boundaries in budgeted tasks of the frame and sets its messages' flags in its tick;
  `kln90b/docs/architecture.md` ("Alerts") has its rules in full. `NearestFss.ts` has the points of contact with a
  flight service station from the nearest airports
  (#534), `CenterFrequencies.ts` the frequencies of Center sectors, once each and sorted (#251). `Frequencies.ts`
  formats a frequency and tells an AFIS (#481). `RunwayTexts.ts` has the surface and lighting texts of a runway and
  `isTrueHeadingRunway`, a rule only the KLN 89 uses (KLN 89 3-48: a runway whose number fits its true direction within
  10 degrees and not its magnetic one; the KLN 90B's guide says nothing of it, #568). `NearestList.ts` holds the nearest
  lists, a calculation tickable each: the abstract `NearestList` over a nearest search session of the facility loader,
  with its airport, VOR and NDB lists, `NearestWpt`, `unpackFacility` and `HARD_SURFACE_MASK`. A list takes the position
  as a function and the settings of the core's type, and the unit passes its options: `DEFAULT_NEAREST_OPTIONS` is the
  KLN 90B's (a search every 10 s, the list re-sorted at every tick); the KLN 89 passes a period of 16 s and
  `resortEachTick` false, so that its order changes only with a search (KLN 89 3-29, its trainer). `requestSearch()`
  makes the next tick search; a subclass may change the search size (`searchSize`) and drop a result before it is loaded
  (`keeps`), and an airport list the length its filter uses (`minRunwayLengthFt`). The airport filter's class mask keeps
  heliports out (#57), in both units. `NearestSurfaces.ts` has the values of `nearestAptSurface`, `SURFACE_HRD` and
  `SURFACE_HRD_SFT`; `Bearing.ts` the bearing between two points and `roundBearing`, a bearing rounded and wrapped to
  000-359. `ObsGeometry.ts` has `courseAtWaypoint`, the course of the great circle at the waypoint (KLN 90B 5-37).
  `FlyOverWaypoints.ts` has `isSidStarFlyOver` (#77): whether a fix entered into a plan is one a SID or STAR of its
  airport flies over, so that the unit asks how it is flown (KLN 90B 4-2 to 4-3, KLN 89 4-3). `SidStar.ts` (moved
  whole from the KLN 90B in session 18 of the KLN 89, its SID and STAR half unused by the KLN 89 until its session 20)
  converts the sim's SIDs, STARs and approaches into legs of a flight plan and filters out those the units cannot fly
  (RF legs, RNP AR): it keeps the IAF, FAF, MAP and MAHP, derives the MAHP, merges and converts the DME arcs with their
  entry, recomputed from the receiver it takes as `NavGps`, and finds duplicates between a plan and a procedure
  (`hasDuplicates`). It holds no unit text: the unit passes its `ProcedureNames`, the header names of an approach and
  of a SID or STAR, which fill the legs' `displayName` (the KLN 90B's `ProcedureTexts.ts`, the KLN 89's
  `ApproachTexts.ts`); each unit draws its suffixes itself. `kln90b/docs/architecture.md` ("SID/STAR/approaches")
  has its rules in full.
  `SequencingGeometry.ts` has the geometry of waypoint sequencing: the turn lead, the distance along a leg and from the
  bisector of a turn, and the distance to a leg. `WaypointAlert.ts` says whether the waypoint alert is steady and
  whether the WPT light is on. `NavCalculator.ts` is the navigation calculation of the calculation tick: the DTK, the
  XTK and its scale, the sequencing and turn anticipation, the waypoint alert and the outputs it writes. `NavSensors.ts`
  declares what the engine reads and writes, `NavInputs` (the receiver as `NavGps`, the indicator's course, the air
  data) and `NavOutputs`, which each unit implements (the KLN 90B's `Sensors` as it is, the KLN 89's
  `KLN89BNavOutputs`); `NavEvents.ts` has the `navMessage` event by which `ModeController` reports what the KLN 90B
  shows on its status line and the KLN 89 in its scratchpad. The facility loader opens nearest sessions of airports,
  VORs, NDBs and intersections merged with the repository, and of user waypoints over the repository alone.
- `services/PendingCalls.ts`: the list of the facility calls that have not answered yet, and the wrapper of a facility
  client that fills it, so that a unit can name a call that hangs (#416). `services/TimezoneService.ts` asks the sim for
  the time zone at a position (`GET_TIMEZONE_INFO`). `services/SignalOutputFilter.ts` is the analog filter of the
  deviation bar signal (KLN 90B maintenance manual 34-50-14) and `SignalOutputFillterTick.ts` the signal tick that
  drives a unit's filtered outputs. `services/ModeController.ts` switches the navigation modes (ENR, ARM and APR, LEG
  and OBS) with the approach gate and its integrity checks, and keeps the OBS course, held true, whose variation it
  asks of `KLNMagvar.getMagvarForObs` and never chooses itself, so that a unit's subclass decides it;
  `setExternalObsMode`
  is the KLN 90B's GPS CRS switch and the KLN 89's OBS button, which enters the hidden OBS mode without an active
  waypoint (#537). `halForMode` gives the RAIM alert limit of a mode. It reads the plane settings of `NavPlaneSettings`
  and reports a refusal as the `navMessage` event, which each unit maps to its own text. `services/KLNNavmath.ts` has
  the navigation math: the point part of the way between two points, the bank angle of a standard turn and the distance
  to achieve a change of bank angle.
- `services/AudioGenerator.ts`: the tone generator of the altitude alert and the height above airport alert. It asks the
  SDK sound server for one tone at a time (`kln_short_beep`, `kln_long_beep`, which the aircraft's `sound.xml` must
  declare) and plays the next when the sim reports the end of the previous one. The unit passes what it reads of itself
  as options (`AudioGeneratorOptions`): whether alerting is installed, the sink of the SET 9 volume and the `alertSink`
  of the alert output (#579), true from a pattern's first tone to the end of its last, false at `silence()` (each unit
  calls it at every power change) and `TONE_BOUND_MS` (3 s, for every tone) after a requested tone whose end the sim
  never reports (an aircraft without the sound), which drops the rest of the pattern. `testing/sounds.ts` records the
  tones of a generator.
- `services/AltAlert.ts`: the altitude alert (KLN 90B 3-56, KLN 89 4-16), a calculation tickable that asks the tone
  generator for three tones 1000 ft before the selected altitude, two on reaching it and four on leaving the warn band
  (#518 to #520). Its state is an `AltAlertMemory` the unit's volatile memory holds; the unit passes a function for
  the selected altitude, whether alerting is installed, the `Airdata` and the generator, and the core's settings
  `altAlertEnabled` and `altAlertWarn` (`CoreUserSettingsTypes`, with `altAlertVolume`).
- `services/MSA.ts`: the minimum safe altitude of a position and the ESA of a leg or a route, from the one degree grid
  `assets/msa.json` (KLN 90B 3-33, KLN 89 3-33). `init(basePath)` loads `coui://<basePath>/Assets/msa.json`; both units
  ship the file there, beside the ephemeris file, through the rollup plugin `copyMsa` of `tools/msaAsset.mts`
  (`MSA_SOURCE` is the file's path). `testing/sim/FakeXhr.ts` serves it from `assets/`, not from a unit's resources.
- **The flight plan mirror and the EFB route** (`services/`; moved from the KLN 90B in session 21 of the KLN 89, whose
  design, `kln89/docs/superpowers/specs/2026-12-12-session-21-efb-mirror-design.md`, has the cuts). Each unit passes
  its difference; the KLN 90B's public contract (`kln90b/CLAUDE.md`) rests on them:
    - `WTFlightplanSync.ts`: the writer of the SDK planner that mirrors FPL 0. It takes the planner's id (`"kln90b"`,
      `"kln89"`), the gates of a `PlannerGates` (`writesGpsSimVars`, read at each call, false leaving the planner alone
      entirely, #142; `isSending`, false emptying it, #458; `isDisabled`, writing nothing, #398) and the content, a
      `PlannerContent` that gives the `PlannerPlans` for an active index: plan 0's waypoints, its lateral leg and its
      Direct To data, and plan 1, a `PlannerDirectTo` of a from point without an ident and the target's legs, or null,
      which deletes plan 1. Every waypoint is a DF leg of `fixIcaoStruct`. It writes at every `flightplanChanged` of
      FPL 0, `activeWaypointChanged` and power event, and at `sync()`, which a unit calls when the option comes on and
      when it is put back. The KLN 90B's content is `kln90b/src/services/KLN90BPlannerContent.ts`, the KLN 89's
      `kln89/src/data/PlannerContent.ts` (KLN 89 installation manual A-11 to A-13).
    - `KlnEfbLoader.ts`: the import of the route the EFB syncs into FPL 0, which subscribes to the route manager's
      `syncedAvionicsRoute` without an initial call. Its `EfbLoaderOptions` carry the unit's sizes and deleted
      messages, whether the approach page is installed (`approachesInstalled`: KLN 90B APT 8 with the arm switch,
      #479; KLN 89 APT 8 on an approach approval), `accepts` (false drops the route; the unit logs why),
      `showFpl0` and `onUserDatabaseFull`. The newest route wins. `EfbRouteResolver.ts` looks everything up and
      turns the route into segments, with the SID, STAR and approach by the core's `SidStar` (#378), the airways
      expanded, and lat/lon and point-bearing-distance legs as temporary waypoints of region `XY`, or a held user or
      temporary waypoint the leg names (#187); a full store calls the unit's callback. `EfbRouteFit.ts` (`fitEfbRoute`,
      pure) fits the segments into the sizes the unit passes, the destination's place reserved, a procedure whole or
      not at all, and names the waypoints left out (#195).
    - `KlnEfbSaver.ts`: the answer to the EFB's route request from FPL 0, while the unit's gate function answers true,
      a user or temporary waypoint as a lat/lon leg of type `U` (#187).
    - `TemporaryWaypointDeleter.ts`: at every power event, deletes each temporary waypoint (region `XY`) that no
      flight plan uses and that is not the active waypoint (KLN 90B 5-22, 5-26). A unit builds it after its volatile
      memory, whose power-on reset runs first.
- `settings/RemarksManager.ts`: the airport remarks, keyed by the waypoint's ICAO (#562). The unit passes the settings
  of its slots, their number and the line length (KLN 90B 3-47: 100 airports, lines of 11; the KLN 89 keeps 100
  waypoints with lines of 16, its trainer over the 14 of KLN 89 3-50). `migrate` converts the ident-keyed slots of
  the KLN 90B's earlier versions (`remarkFormat` 0) once; the KLN 89 starts in format 2. A remark cleared to blank
  lines stays until `deleteRemarks` removes it (#567). A remark goes with its waypoint (#563): the manager deletes the
  remark of a user waypoint the repository removes, and `dropMissing`, which a unit calls at the boot after it has
  restored its user waypoints, drops the remarks whose waypoint no longer exists.
- `inputs/`: the aircraft inputs as values. `Airdata` (the pressure and indicated altitude, the barometer setting, the
  air data) and `IndicatorInputs` (the selected course, the heading, whether the GPS is displayed) tick on the
  calculation tick of the unit. They read through the ports of `InputPort.ts` and the settings of `InputSettings.ts`
  (below). `FuelComputer` (moved from the KLN 90B's `Sensors.ts` in session 16 of the KLN 89) is the fuel management
  computer of the RS-232 input: the fuel on board, the flows and the fuel used in the configured unit, and an entered
  fuel on board counted down by the fuel used (#530), kept in the core's settings `fuelOnBoard` and `fuelUsedSample`.
  It reads the settings of `FuelComputerSettings.ts` (with the enums `FuelUnit` and `FuelType`), which each unit's
  plane settings meet, and takes the largest entered fuel on board as an option (`maxFob`: 99999 on the KLN 90B, KLN
  90B 5-40; 9999 on the KLN 89, its trainer).
- `font/GlyphTable.ts`: the one parser of the units' glyph tables (`parseGlyphs`), which their font builds, their
  tests and the maps at runtime use (#576). It has no import, so that the build tools load it through Node's type
  stripping. Each unit passes the evidence words its tables may name and the rows of a picture.
- `map/`: the drawing of the units' maps into a grid of lit pixels (#577; session 12 of the KLN 89): `PixelGrid` (the
  lit pixels and what is occupied, reused, never allocated per redraw), `MapGlyphs` (the pictures of a unit's glyph
  table), `LabelPlacement` (the corner a label takes, away from a reference point, and its flip; the KLN 89 trainer,
  which the maintainer chose for both units), and `MapDrawContext.ts` with `MapPixelContext` (lines, arrows, symbols
  with their one-pixel dark outline, labels with their dark box; `shorten` and the glyphs are the unit's, and a unit
  may center its symbols otherwise by overriding the protected `symbolLeft` and `symbolTop`, as the KLN 89 does),
  `CoordinateMapDrawContext` (the same over a `MapProjection`) and `MapPixelPainter`, which the unit supplies to paint
  a grid onto its canvas: a canvas is painted only when its grid changed.
- `gps/`: the GPS receiver. `Gps.ts` is the receiver module with its events and its search (`GpsSearch.ts`); the
  signal model (`GpsSignal.ts`, `GpsTransmitter.ts`, `AntennaAttitude.ts`), the solution and its RAIM
  (`GpsSolution.ts`), the simulated measurement with its error model and position filter (`GpsMeasurement.ts`,
  `GpsErrorModel.ts`, `GpsPositionFilter.ts`) and the rows and the state of the status page (`ReceiverStatus.ts`:
  `receiverRows` and `receiverState`, which each unit maps to its own texts), and `RaimPredictionSeries.ts`, a
  calculation tickable that runs the seven predictions of a RAIM prediction one per calculation tick, for the KLN 90B's
  STA 5 and the KLN 89's OTH 3 (#589). Two additions are for the KLN 89 and cost
  the KLN 90B nothing: the pilot's deselection of a satellite (`GPS.deselect`, `reselect` and `isDeselected`, which the
  KLN 90B never calls) and a GPS altitude (the option `gpsAltitude`, which makes the geometry write the vertical
  coefficients and the measurement give an altitude; the KLN 90B passes no option). `gps/failures/`
  holds what the receiver asks of the failure system and the failures it acts on: the failure source
  (`ReceiverFailureSource.ts`), the receiver errors, the ground transmitters, the fake receiver, the range errors and
  the measurement that fails. The units keep their failure systems; the receiver asks them through the source.

## Rules

- **The core knows no unit.** No import from `kln90b` or `kln89`; `rootDir` in `tsconfig.json` makes the type check
  fail on one. No unit name in a condition, a parameter or an option: pass the wanted behavior.
- **Core code is tested here.** A file that moves in brings its tests, and they must pass with `npm test -w klncore`
  alone. A test here must not need a unit's harness. If it does, the harness part it needs is shared too and moves to
  `testing/`, or the code is not ready to move.
- After a change here, run the tests of both units as well: they compile these sources.
- Both units are bound to their real counterparts, so a change of behavior in the core changes two units. Check it
  against both Pilot's Guides, and when the units differ, the difference goes to the units (subclass, strategy or
  copy), not into a branch here.
- **Manual references name their guide, and both guides may be cited.** Core code serves two units with two Pilot's
  Guides, so a page number here always says whose it is: `KLN 90B 3-29` for the *KLN 90B Pilot's Guide*
  (006-08773-0000), `KLN 89 3-33` for the *KLN 89/89B Pilot's Guide* (006-08786-0000). When you write or change a
  behavior that both guides describe, cite the page of each, also when they agree: whoever asks later whether the
  units differ there finds both places at once. The same holds for the other sources (the KLN 90B's installation and
  maintenance manuals, a video, the KLN 89 trainer): say which unit the evidence is from. A page number without a
  guide in code that moved in from the KLN 90B is a page of the KLN 90B's guide; give it its name when you touch the
  comment. Naming a unit's manual in a comment is not the unit knowledge the first rule forbids: that rule is about
  what the code does.
- **Settings.** `settings/CoreUserSettings.ts` declares `CoreUserSettingsTypes`: the user settings that code in the
  core reads, with their value types. A core class takes the SDK's `UserSettingManager` of that type. Each unit
  defines the settings (name, default) in its own settings class, whose type includes the core's, and keeps its own
  storage and save key; a unit whose name for a setting differs maps it with the SDK's aliasing. A class that moves
  here adds the settings it reads to the type, and nothing else. A unit passes its manager through a variable typed
  as the SDK's `UserSettingManager` of the unit's settings types: that interface widens to the core's type, while
  the unit's class does not (a direct assignment fails on `tryGetSetting`).
- **Engine state.** An engine class (one that does a unit's calculations) keeps no state that a power-on forgets in
  itself. It declares that state as a type of its own, together with its rule for a power-on, and takes the state
  object in its constructor. The unit's `VolatileMemory` holds these objects beside the state of its pages and
  resets all of them at a power-on, so no engine class imports a unit's memory. The first case is `KLNMagvar`: it
  declares `MagvarState` (the pilot's variation, which the core's tick resets while the model is valid, and the
  waypoint of an OBS mode), the KLN 89's memory holds one, widened by its subclass's manual mode
  (`KLN89BMagvarState`, which a long interruption resets), and the KLN 90B passes an adapter over its
  `memory.navPage`, so that its `VolatileMemory` did not change. **Exempt: the GPS receiver (`src/gps/`).** It keeps and
  resets the state of the receiver module itself, on the power event (maintainer's decision, 2026-12-05).
- **Input ports.** A class here that reads the aircraft reads through an `InputPort` (`inputs/InputPort.ts`), never
  `SimVar` directly, and asks the ports by an interface that names them, `AircraftInputPorts`. Each unit's
  `Interconnect`, the wiring of its own connector, implements that interface and decides which physical input carries
  what. The plane settings such a class reads are declared as a type here too, `InputSettings`, which each unit's
  plane settings satisfy structurally. **Exempt: the GPS receiver (`src/gps/`).** It reads the sim's time, position,
  velocity, altitude and attitude directly, as the truth its simulated measurement starts from, and not as an input of
  the unit's connector (maintainer's decision, 2026-12-05).
- **Unit limits are parameters.** A class here takes a unit's limit from the unit, never a constant of the KLN 90B:
  `KLNFacilityRepository.getRepository(bus, maxUserWaypoints)` takes the limit of the user waypoints. The repository
  is a singleton, so the first call's limit holds, and a later call with another limit throws.
- **The time from the unit.** A class here that needs the present time takes a function that gives it, as
  `Database` does: the KLN 90B passes its GPS time, the KLN 89 its clock.
- **Failure hooks.** What can fail is passed in by the unit, as a function or an object: `PowerSupply` takes
  `batteryFailed`, and a `SimVarInput` takes the function that says whether its part has failed. The KLN 90B passes
  its failure system; the KLN 89 passes a source in which nothing fails, until its failure system comes after its
  first release. No move removes a hook.
- The tools in `tools/` are loaded by the rollup configs through Node's type stripping: erasable TypeScript syntax
  only, and no imports from `src/`.
  `tsconfig.base.json` sets `module: es2020`, so that the tools and the test support may use `import.meta`; the type
  check therefore no longer flags it in shipped code, which Coherent GT (es2017) cannot run. A test
  (`test/unit/tools/shippedSource.test.ts`) fails on `import.meta` and on a dynamic `import()` outside comments in any
  source file of `klncore/src`, `kln90b/src` and `kln89/src`.
- **`tools/coherentSyntax.mts` holds what the sim's engine cannot parse,** and its rollup plugin fails a unit's build
  on any of it in the bundle: a script Coherent GT cannot parse is not run at all (the root CLAUDE.md, Commands).
  Every rule there was read in the sim, and `test/unit/tools/coherentSyntax.test.ts` lists each snippet with what
  the sim's engine did with it. Add a rule only with its reading, and a snippet the sim has not seen never.
