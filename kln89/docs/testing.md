# The KLN 89's tests and their harness

Which stage a test belongs to and what the harness in `test/harness/` offers. It was a paragraph of `CLAUDE.md`
until session 22 (2026-12-12). [architecture.md](architecture.md), part 3, has the details.

**Tests** run with Vitest in the stages `unit` (Node, `test/unit/`), `render` (happy-dom, `test/render/`, reads the 23
  by 4 screen) and `flight` (happy-dom, `test/flight/`: an aircraft flown by a pilot over minutes of simulated time,
  `test/harness/flight/Flight.ts` after the KLN 90B's, over the core's `klncore/testing/flight/`; a flight boots with
`UNREAD_COURSE_PANEL`, `Input.ObsSource` 0, so that the unit does not read the course of the aircraft, which drives
NAV 1 by the GPS, unless it names a panel such as `READ_COURSE_PANEL`). The harness in
  `test/harness/` boots the unit headless (`boot.ts`, over the core's navdata fakes, `MemoryFacilityClient` with the
  facilities a test gives, and the core's fake XHR that serves the receiver's files), reads the screen by position as
  text and as a mask of the cell looks (`render/screen.ts`), operates the front panel (`FrontPanel.ts`) and has test
  pages outside the page tree (`pages.ts`). `poweredUnit()` boots a unit with the engine running, so that it shows the
  frame at NAV 1 without the start-up, **with the receiver's fix** (position `HOME`, an almanac stored);
  `poweredUnitWithoutFix()` is the same without a fix, and `loseFix(props)` takes the fix away; `startedUnit()` powers
  one on by the knob, with a position and an almanac stored, and runs the start-up to the Self Test page (the
  receiver still searches there only with `fastGps: false`; on the default, Fast, every power-on is a hot start); `powerCycleToFrame(unit, offMs)` turns a unit off for a time and on and closes the start-up pages
  with ENT, so that the frame shows at its first page. A boot waits until it is done unless the test opts out
  (`waitForBoot: false`, with `HeadlessUnit.booted`), for a restore a `GatedFacilityClient` holds back. A boot given
  `routeManager`, the core's `FakeRouteManager` (`klncore/testing/efb.ts`, with `efbRoute`, which builds a route),
  has the EFB; without it the platform's route manager never answers, as in a sim without an EFB. A test of
  a page that sets the clock or the position uses the unit without a fix: a fix replaces both at the next tick. The
  tests of waypoints use the test database of `navdata.ts` (`testDatabase()`, and `duplicateWaypoints()` for the longer
  lists of the Duplicate Waypoint page) and add to it rather than build facilities of their own; `GatedFacilityClient`
  holds a facility call back until the test releases it, for the late answers. `userWaypoints.ts` (`addUserWaypoint`)
  stores a user waypoint as a creation does, `flightplan.ts` stores a plan (`savedFlightplan`) or sets one in the
  memory (`setFlightplan`), reads a plan's idents (`idents`) and inserts legs into FPL 0 (`insertLegs`). For the
  tests of the flight plan pages it also builds the expected rows (`fplRow`, `blankEndRow`, `labelRow`, `appRow`,
  `appLabelRow`, `whole`), shows a plan (`showFpl`, `showFpl0`), takes the active leg away (`directToOffPlan`), reads
  cells of the rows (`cell7`, `rowHeads`) and reads and moves the cursor (`flightplanCursor`, which takes the test's way
  to read a procedure's header and gives `cursorAt`, `walk` and `walkTo`). `pages.ts` presses CLR, ENT or CRSR
  (`press`), covers a page with another one and uncovers it (`COVERS`, `pressKeys`) and reads the scratchpad and the page's name (`scratchpad`, `pageId`); `navigation.ts` reads the active
  waypoint's ident (`activeIdent`). `geo.ts` computes the expected radials, distances and positions of INT 2 and USR 2
  and of the flight plan pages (`positionOf`, `simNm`) independently of the unit's code. `nearest.ts` shows a waypoint of any rank of a type's nearest list
  (`showNearest`) and moves the aircraft (`moveAircraft`), for the nearest tests; `moveUntilCalcTick` flies it on a track and
  returns right after a calculation, so that the display ticks to the next one show the cross track carried forward (#643; the fast loop runs
  every 100 ms, ten times in a second, and a held position carries nothing from the second calculation on). `approaches.ts` has the approach
  world on the trainer's Chicago geography (`approachWorld()`, apart from `testDatabase()`), the converted legs of an
  approach (`approachLegs`), an approach set into FPL 0 (`setApproach`), APT 8 of an airport (`showApt8`) and a load
  by the front panel (`loadApproachByPanel`), and its deletion by the header (`deleteApproachByPanel`); the world also
  has KRAC `RNAV 04`, a test airport of its own with a hold at its IAF. `sidStars.ts` has the SID/STAR world, the
  approach world with SIDs and STARs at its airports (`sidStarWorld()`: the trainer's STAR TRUDO1, SIDs with runway and
  transition lists, a STAR with a DME arc, a SID with a fly-over fix), the converted legs of a procedure
  (`sidStarLegs`), APT 7 of an airport on a screen (`showApt7`) and a load by the front panel (`loadSidStarByPanel`);
  `pages.ts` keeps the placeholder page as `PlaceholderTestPage` for the generic cursor tests. `render/map.ts` reads
  NAV 4's map from its grid as rows of `#` and `.` (`mapRows`), and the screen reader reads the map's shifted text
  rows apart (`mapText`, `mapMask`). docs/architecture.md, part 3, has the details. Test support both units need moves
  from `kln90b/test/harness/` to `klncore/testing/` piece by piece; the sim
  fakes, the navdata fakes and the receiver's boot are there already. A behavior gets its test at the cheapest stage
  that can see it.
