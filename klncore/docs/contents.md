# What is in klncore

What the core holds, file by file: the shared sources in `src/`, the test support in `testing/` and the build tools
in `tools/`, each with what the units pass in. It was the section "What this is" of `CLAUDE.md` until 2026-12-12,
when it moved here so that it is read on demand. **Look here before you move a class to the core or write test
support, to see what already exists,** and add a line when something moves in.

## The folders

- `src/` is what the units import as `@klncore/…`. It ships in both units.
- `testing/` is test support for all projects, imported as `@klncore/testing/…`: the fakes of the sim globals
  (`testing/sim/`), without which the SDK does not even load in Node, with `staticCaches.ts`, which clears the SDK's
  static caches and a singleton by name between two booted units; and the navdata fakes (`testing/navdata/`):
  `MemoryFacilityClient`, the facility client over a list of facilities and airspaces (its ident search answers an
  airport without a region, like the sim), the builders `airport()` (`AirportOptions.icaoRegion` sets the region of its
  ICAO), `userAirport()`, `vor()`,
  `ndb()` and `intersection()`, the airspace builders (`airspaces.ts`) with copies of real areas (`airspaceCopies.ts`),
  and the distance helpers they need (`geometry.ts`, with `pointFrom`), and `arcRoute.ts`, a plan with a DME arc of
  10 NM around a station, for the core's tests of the active waypoint and of `moveArcEntry`. `testing/sourceScan.ts` has `directIcaoComparisons`, the guard behind each project's WaypointIdentitySources test: it lists the direct `ICAO.valueEquals` and `ICAO.getUid` calls of a source tree. `testing/sim/lateTimers.ts`
  stubs a window whose timers come late, as the sim's do (#704). `testing/sim/timezone.ts`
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
  empty FPL 0 of the sizes its option `sizes` names (the KLN 89's 20 and 35 by default), ticked by the test: `tick()` is one
  calculation, `tickFast()` one run of the fast task, without which no ramp of the CDI scale moves (#643).
  `testing/nav/onCourse.ts` puts it on course (`establishOnCourse`, #614), as an aircraft is that flew the leg before the test
  begins: a unit that has just started anticipates no turn yet.
  `testing/nav/msaGrid.ts` gives an `MSA` service over a test grid of named 1-degree cells (`msaOf`), or puts one into a
  booted unit's (`setMsaSectors`), so that a test does not depend on the shipped data.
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
- `tools/` is build tooling both units use: the rollup alias plugin, the plugin that type checks and compiles the
  sources with TypeScript's own API (`typescriptBundle.mts`), the injection of a unit's version from its `package.json`
  into `src/Version.ts` and `manifest.json` (`version.mts`), the plugin that imports a glyph table as text
  (`glyphsAsText.mjs`, for the maps), the TrueType writer the units' font builds use (`font/truetype.mts`), the
  generator of a package's `layout.json`, the check of a bundle for syntax the
  sim's engine cannot parse (`coherentSyntax.mts`, below) and the generator and checker of the ephemeris file
  (`ephemeris.mts`), which reads the sources in `ephemeris/`. Both units ship that data; their builds write it into
  their packages. `ephemeris/` holds the sources, and its README says how to update them.
- `test/` holds the core's own tests, one Vitest project in Node.

## What is in `src/`

- `TickController.ts`: the display, calculation and signal loops, which run while the unit is powered and enabled.
  Its rates are the KLN 90B's; the KLN 89 takes them as an assumption.
- `PowerSupply.ts`: the power knob, the aircraft power with the ride-through of the battery module, the power cycle
  count and the memory loss. It knows no unit: the unit passes in its bus, its settings, its three power H events,
  the LVar of the knob, the failure hook of the battery and two callbacks, `onPowerOn` and `onPowerOff`, which run
  before the power event and get its data, so that a unit can reset its memory and choose its page first. A unit with a
  reason of its own to be off subclasses it: `shouldBePowered()` is asked at every change, and `refreshPowerState()` applies one.
- `PowerEvent.ts` (the power event, its data and the memory loss event, and the 5-minute rule of a power-off:
  `RESET_TIME` and `isLongInterruption`, which both units' volatile memories ask whether a Direct To survives) and
  `ErrorEvent.ts` (the error event and `reportErrors` for the promise of an async input handler). Each unit shows the
  error on an error page of its own.
- `settings/CoreUserSettings.ts`: the settings type of the core (below).
- `settings/PanelXmlReader.ts`: finds a unit's `<Instrument>` in the aircraft's `panel.xml` by the name the unit
  passes in, reads a dotted key as text, boolean or choice, and collects a problem line for each rejected value. A key
  counts only right below its parent (#710). Each unit's parser holds its keys and uses the reader.
- `settings/RuntimeOverride.ts`: `seedRuntimeOverride` gives a writable LVar that overrides a `panel.xml` value its start
  value and keeps one that is already set (#706). Both parsers call it for each of their overrides.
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
- `data/NavState.ts`: the state of the navigation engine (the mode, `NavMode`, the deviation as calculated, `xtkToActive`, and carried
  forward, `xtkCarried`, with its speed, the path and the turn a roll steering follows (`steeringPath`, `steeringTurn`, #702; only the KLN 90B
  has one), the distances, the
  approach and integrity state, the waypoint alert, `startPageWaypoint`, the waypoint of the first page after a
  start-up, and the CDI scale, `cdiScale`), with its rule for a power-on (`resetForPowerOn`); it holds the
  `ActiveWaypoint` and the airspace alert's warned and entered areas (`airspaceWarned`, `airspaceEntered`). The KLN
  90B's `NavPageState` extends it with the state only its pages read.
- `data/flightplan/`: `ArcData.ts`, the type of a procedure's DME arc that the leg of its start holds (`SidStar.ts`
  builds it, below): among others whether MOVE ? may move the entry (`movable`, #603) and the entry on the arc's circle
  (`entryPoint`), since a published start fix can lie slightly off it, and the published start that a load puts back
  (`publishedStart`, #666). `Flightplan.ts` is the flight plan: its legs and their types, the sizes the unit
  passes (`FlightplanSizes`, `legsFit`) and the events it publishes. `ActiveWaypoint.ts` holds the active leg of FPL 0
  or a Direct To, the turn plan with its stack, and the sequencing of the plan; it keeps the waypoint for the first page after
  the next power-on in the setting `activeWaypoint`: the active one, the airport of the approach for an approach
  waypoint, none when nothing is active (#641). `DestinationDistance.ts` has the distance to the destination along the future legs
  (`calcDistToDestination`). `LastActiveWaypoint.ts` restores the last active waypoint from that setting at the boot
  (`restoreLastActiveWaypoint`), with a callback for a waypoint that cannot be loaded, from which each unit posts its
  message. `FlightplanStore.ts` keeps the plans in a unit's `fpl0` to `fpl<n>` slots: the unit passes the number of
  plans, their sizes and the texts of the messages of deleted waypoints; a read changes nothing, the unit takes the plans
  and posts the messages. A slot holds the plan's en route legs as V2 ICAO strings and the trailer of their fly-over
  flags (`FlyOverTrailer.ts`); a slot that does not parse rejects the read (#575). `FlightplanEdit.ts` has the edits
  both units make: `legsToMakeRoom` with `nextLegToMakeRoom` (which waypoints go from a full FPL 0, the first en route
  ones, never one of a procedure, of the active leg or the Direct To target; #664, #739, #740; KLN 90B C-1, KLN 89 C-1),
  `deleteLegs`, `insertLegIntoFpl`, `mayAddWaypointBefore`,
  `isArcEnd` and `isArcFix` (the fixes of a DME arc), `findUsageInFlightplans` (the plan that holds a waypoint) and `procedureAirportIndex` (#480: where a
  procedure goes, a SID after the first occurrence of its airport, a STAR or an approach in front of the last; KLN 90B
  6-22, the KLN 89 trainer; moved from the KLN 90B's `FlightplanUtils.ts` in session 18 of the KLN 89).
  `ArcEntryMove.ts` has `moveArcEntry`, the move of a DME arc's entry onto the present track (KLN 90B 6-17, 6-18;
  KLN 89 5-24, 5-25), and `canMoveArcEntry`, the speed and track it needs (above 30 kt, #603). The move returns its
  outcome, `moved`, `noIntercept` or `gone` (also for a start that is not movable), and leaves the scratchpad or status
  line text to the unit (moved from the KLN 90B in session 19b of the KLN 89).
  `FlightplanColumn.ts` has the values beside a plan's waypoints (`flightplanColumn`: the
  cumulative distance, the ETE and the DTK, null where a unit shows nothing or dashes), computed in display ticks for
  the rows shown into objects the caller keeps; which of the two a null is stays each page's rule.
  `PlanWindow.ts` has the scroll rule of the flight plan pages over positions alone (`scrollToCursor`, `keptTop`,
  `automaticTop`, `positionInRow`; KLN 90B 4-3, 4-8, KLN 89 4-3, 4-9, the KLN 89 trainer, 2026-12-28); the unit gives
  the rows of its list, the number of positions and the one pinned to the bottom row, and keeps the positions, the
  cursor's stops and the drawing (moved from the KLN 90B's `FlightplanList`).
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
- `data/navdata/SearchGuard.ts`: `isUsablePosition`, and `guardNearestSearch`, which keeps a search with an invalid position from the sim; the sim
  freezes on one (#708). `testing/navdata/searchSpy.ts` has `spyOnSearches`, which records what a unit hands to the sim's search.
- `data/navdata/`: the access to the navdata. `KLNFacilityLoader` merges the sim's database with
  `KLNFacilityRepository`, the user waypoints of the unit, and `IcaoBuilder` has the ICAO conventions of the user and
  temporary waypoints. `WaypointIdentity.ts` is the rule of waypoint identity (#564): a user airport and a database airport of
  one ident are two waypoints, while one database airport arrives with and without its region (`sameWaypoint`,
  `waypointKey`, `compareWaypointsOfOneIdent`). `UniqueIdentGenerator.ts` (`getUniqueIdent`, `getUniqueIdentWithNumbers`; from the KLN 90B in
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
  the model is valid. `CdiScale.ts` has the CDI scale with its rules and its state: the ramps between the
  steps of the modes, the law of approach active, the knob (`click`) and the value of the scale field (`shown`; KLN 90B
  5-38, KLN 89 4-41; the KLN 89 trainer, 2026-12-29); `ModeController` sets the step of the mode and latches the shown
  value, `NavState` holds the object and resets it, and the KLN 90B's `CdiScaleField` and the KLN 89's NAV 1 draw it and
  pass on the clicks. `NearestUtils.ts` has the nearest searches of the KLN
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
  data, the `NavState` that holds its state, the message handler, the facility loader, the `AreaCompletion` and its texts
  (`AirspaceAlertTexts`). It searches the circle of the next 10 minutes (#570), grown in steps after a fresh start
  (#583), takes the rest of each Class B, C, TMA or CTA from `AreaCompletion` (#573, #699), decides on the moment its circle was built
  for (#574) and only while it is on and has a fix, builds an answer's boundaries in budgeted tasks of the frame and sets its messages' flags in its tick;
  `kln90b/docs/architecture.md` ("Alerts") has its rules in full. `AreaCompletion.ts` is the search for the rest of a Class B,
  C, TMA or CTA of which a circle around the aircraft holds only the near sectors (#573, #699), a calculation tickable that
  several users share: an `AreaUser` hands over the areas it wants with `request()`, as `AreaWithBoundaries` from
  `groupAreasWithBoundaries` (`AirspaceAreas.ts`), and gets them back with every sector known so far and whether they are
  whole; it is told of every answer for them (`onAreaProgress`). It searches one step per tick, in circles that grow by 5 NM
  up to 200 NM, for the user with the lowest `priority` first, and `search()` is the gate through which the users' own
  searches go, so that only one search waits for the sim at a time. Each unit builds one, starts its `init()` beside the
  alert's and ticks it after its users: the alert, with `priority` 1, and in the KLN 89 the list of the nearest special
  use airspaces, with `priority` 2.
  `BoundaryBuilder.ts` builds the
  boundaries of an answer in budgeted tasks of the frame (`buildBoundaries`, #583), for the alert, `AreaCompletion` and the KLN 89's
  list, and has `nextFrame`. `NearestFss.ts` has the points of contact with a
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
  start (#603: the published start fix, the entry on the present radial where the arc begins an approach or a STAR, or
  a computed start at the published beginning when the waypoint in front is not on the arc's circle), the entry
  computed from the receiver it takes as `NavGps`, for the list of the waypoints and again for the load
  (`enterArcFromPresentPosition`, #666), and finds duplicates between a plan and a procedure
  (`hasDuplicates`). It holds no unit text: the unit passes its `ProcedureNames`, the header names of an approach and
  of a SID or STAR, which fill the legs' `displayName` (the KLN 90B's `ProcedureTexts.ts`, the KLN 89's
  `ApproachTexts.ts`); each unit draws its suffixes itself. `kln90b/docs/architecture.md` ("SID/STAR/approaches")
  has its rules in full.
  `SequencingGeometry.ts` has the geometry of waypoint sequencing: the turn lead, the circle of a turn between a DME arc
  and a straight leg (`arcTurn`, #605), the distance along a leg, along a turn's circle to its end and from the bisector of a turn, whether a track crosses that bisector forward, whether more than half the circle of a DME arc lies
  ahead or the aircraft is before its start, and the distance to a leg. `WaypointAlert.ts` says whether the waypoint
  alert is steady and whether the WPT light is on. `NavCalculator.ts` is the navigation calculation of the calculation
  tick: the DTK, the XTK, its speed and its scale, the sequencing and turn anticipation, the waypoint alert and the outputs it
  writes. `NavSensors.ts`
  declares what the engine reads and writes, `NavInputs` (the receiver as `NavGps`, the indicator's course, the air
  data) and `NavOutputs`, which each unit implements (the KLN 90B's `Sensors` as it is, the KLN 89's
  `KLN89BNavOutputs`); `NavEvents.ts` has the `navMessage` event by which `ModeController` reports what the KLN 90B
  shows on its status line and the KLN 89 in its scratchpad. The facility loader opens nearest sessions of airports,
  VORs, NDBs and intersections merged with the repository, and of user waypoints over the repository alone.
- `services/PendingCalls.ts`: the list of the facility calls that have not answered yet, and the wrapper of a facility
  client that fills it, so that a unit can name a call that hangs (#416). `services/TimezoneService.ts` asks the sim for
  the time zone at a position (`GET_TIMEZONE_INFO`). `services/SignalOutputFilter.ts` is the analog filter of the
  deviation bar signal (KLN 90B maintenance manual 34-50-14) and `SignalOutputFillterTick.ts` the signal tick that
  drives a unit's filtered outputs. `services/FastNavigation.ts` is the fast task of both units, every 0.1 s: it carries the XTK forward
  between two calculations, moves the ramps of the CDI scale on and hands both to `NavOutputs.setCarriedXtk` (#643). `services/ModeController.ts` switches the navigation modes (ENR, ARM and APR, LEG
  and OBS) with the approach gate and its integrity checks, and keeps the OBS course, held true, whose variation it
  asks of `KLNMagvar.getMagvarForObs` and never chooses itself, so that a unit's subclass decides it;
  `setExternalObsMode`
  is the KLN 90B's GPS CRS switch and the KLN 89's OBS button, which enters the hidden OBS mode without an active
  waypoint (#537). `halForMode` gives the RAIM alert limit of a mode. It reads the plane settings of `NavPlaneSettings`
  and reports a refusal as the `navMessage` event, which each unit maps to its own text, and a switch between Leg and
  OBS as `obsModeChanged` (#593), the one event of a switch that changes no active waypoint. `services/KLNNavmath.ts` has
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
  `assets/msa.json` (KLN 90B 3-33, KLN 89 3-59). `init(basePath)` loads `coui://<basePath>/Assets/msa.json`; both units
  ship the file there, beside the ephemeris file, through the rollup plugin `copyMsa` of `tools/msaAsset.mts`
  (`MSA_SOURCE` is the file's path). The file comes
  from https://github.com/falcon71/msa-generator and is copied here unchanged, because its header holds the license
  (ODbL 1.0) and the notices that must stay with the data; the READMEs repeat them (#196). `testing/sim/FakeXhr.ts` serves it
  from `assets/`, not from a unit's resources. Both the MSA and the ESA follow the program of the KLN 89 trainer (#597):
  the MSA is the highest cell within about 5 NM north, south, east and west; the ESA of a leg is the highest MSA at its
  ends, at each whole-degree line it crosses and at a point beside each crossing. Where a coordinate falls along the walk
  that point lies one degree too far, so the ESA can be higher or lower than the highest MSA along the leg. That is the
  trainer's slip, copied on purpose (the maintainer, 2026-12-17); do not correct it.
- **The flight plan mirror and the EFB route** (`services/`; moved from the KLN 90B in session 21 of the KLN 89, whose
  design, `kln89/docs/superpowers/specs/2026-12-12-session-21-efb-mirror-design.md`, has the cuts). Each unit passes
  its difference; the KLN 90B's public contract (`kln90b/CLAUDE.md`) rests on them:
    - `WTFlightplanSync.ts`: the writer of the SDK planner that mirrors FPL 0. It takes the planner's id (`"kln90b"`,
      `"kln89"`), the gates of a `PlannerGates` (`writesGpsSimVars`, read at each call, false leaving the planner alone
      entirely, #142; `isSending`, false emptying it, #458; `isDisabled`, writing nothing, #398) and the content, a
      `PlannerContent` that gives the `PlannerPlans` for an active index: plan 0's waypoints, its lateral leg and its
      Direct To data, and plan 1, a `PlannerDirectTo` of a from point without an ident and the target's legs, or null,
      which deletes plan 1. Every waypoint is a DF leg of `fixIcaoStruct`. It writes at every `flightplanChanged` of
      FPL 0, `activeWaypointChanged`, power event and the repository's `Update` of a waypoint the planner holds (a user
      waypoint moved in place, #594), and at `sync()`, which a unit calls when the option comes on and when it is put
      back. The KLN 90B's content is `kln90b/src/services/KLN90BPlannerContent.ts`, the KLN 89's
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
- `map/AutoRange.ts`: the range of the map scale AUTO by the KLN 89 trainer's rule (`chooseAutoRange`, #662), from the offsets of
  the waypoints (`offsetFromAircraft`), the range before, the unit's map (`AutoRangeMap`: its ranges, its pixels from the
  aircraft to the top and to the side, whether the aircraft stands low) and the mode.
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
