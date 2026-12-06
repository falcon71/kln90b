# Session 8a of the KLN 89: the navigation engine, Direct To, the status column, NAV 1 and the waypoint alert

Written on 2026-12-06 on the branch `kln89-session8a-direct-to`, from the brainstorming with the maintainer and the
trainer check of the same day ([docs/kln89-trainer-record.md](../../../../docs/kln89-trainer-record.md), the block
"session 8a", with its full report and cell maps in `docs/kln89-trainer-data/2026-12-06/report-direct-to.md` and the
alert frames in `direct-to-alert-frames.txt` beside it). Page numbers are pages of the *KLN 89/89B Pilot's Guide*; a
file named without a project (`NavCalculator.ts`) is a file of the KLN 90B.

## 1. Intent

The unit navigates for the first time: the pilot flies a Direct To to a waypoint and sees it in the status column, on
NAV 1 and in the waypoint alert. To get there, the KLN 90B's navigation engine moves to the core, cut loose from the
KLN 90B's `Sensors`, its `VolatileMemory` and its status line, and the KLN 89 runs it. The flight stage of the tests
starts here: a flight test flies the Direct To with an autopilot on the GPS SimVars the unit writes.

## 2. Goals, non-goals, anti-goals

**Goals**

- The KLN 90B's engine in the core: `NavCalculator`, `ActiveWaypoint`, `Flightplan`, `ModeController`,
  `SequencingGeometry`, `ObsGeometry`, `KLNNavmath`, `WaypointAlert`, the core part of the navigation state, and the
  distance to the destination; each cut and each move a commit of its own, the KLN 90B unchanged in behavior.
- The Direct To page (3-32 to 3-35) with its default ident, the approval of a typed ident, the creation of a user
  waypoint from an unknown ident, the cancel and the recentering.
- The live status column (3-8 to 3-10): the distance, the ident or the groundspeed, `Leg`.
- NAV 1 (3-36 to 3-38) with the deviation indicator and its two cyclic lines.
- The waypoint alert before a Direct To waypoint (3-34, 4-9), as the screen shows it.
- The arrow of the active waypoint in cell 7 of the waypoint pages that show it.
- The real deviation indicator on the Self Test page in place of the glyph `self-test-cdi`.
- The GPS SimVars the harness's autopilot flies by, behind `Output.WriteGPSSimVars`.
- The flight stage of the KLN 89's tests, over flight support moved to `klncore/testing/flight/`.

**Non-goals** (each names who builds it)

- **Session 8b** (the second half of the roadmap's block 8, split at the maintainer's choice of 2026-12-06 as an
  exception for this block, not a pattern for later ones): the message handler, the `M` prompt, the message page and
  the first messages, among them `GPS Course is NNN°` that the trainer raised at every Direct To (section 3);
  MSG over the Direct To page; NAV 2 and NAV 3; the active waypoint restored after a power cycle and its page as the
  first page after the start-up (3-7); the arrow on the rows of OTH 4 and its refusal to delete the active waypoint;
  `Save WPT at` of NAV 2; the other entries of "Left for later" under session 8.
- **Session 9:** every other output (the analog and ARINC outputs of the D-bar, the roll steering, the RMI, the annunciators, the
  NAV/GPS switch, the LVars), the hot swap, the aircraft's power.
- **Session 10 and 11:** flight plans; the Direct To defaults from FPL 0; a Direct To to a waypoint of the plan and the
  return to it; SET 4.
- **Session 12:** the Direct To default from the NAV 4 scan.
- **Session 13:** the OBS button, the mode field as a cursor stop, ACTIVATE, the CDI scale as a field.
- **Session 14:** VNAV on NAV 1.

**Anti-goals**

- A KLN 90B behavior changed by a cut or a move.
- `SensorsOut` in the core: its roll steering, filter and annunciators are session 9's, and a move now would be a
  move in advance.
- A deviation indicator that breaks the screen's rules (one character per cell, nothing covers), or that the tests
  cannot read.
- The KLN 89 tied to the KLN 90B's flight plan sizes (30 and 45).

## 3. Evidence

- **The guide:** 3-8 to 3-10 (the status column), 3-32 to 3-35 (Direct To, its default ident, the cancel, the
  recentering, the alert), 3-36 to 3-38 (NAV 1), 4-9 (the alert with and without turn anticipation), 3-3 (the Self
  Test page's indicator).
- **The trainer, 2026-12-06** (the check of this session; cells 0 to 22, the page area 7 to 22):
    - **The Direct To page:** `DIRECT TO:` in cells 9 to 18 of row 0, the ident field in cells 11 to 15 of row 2,
      `*CRSR*` as the page id, the cursor on the field. A default ident shows in reverse video with the Ent prompt; a
      blank field shows underlines and no prompt.
    - **The default ident:** the ident of the waypoint page shown (VOR 1 with the cursor on its ident or off, a
      nearest APT 1), else the active waypoint (CAL 2, NAV 1), else blank (NAV 1 and SET 2 with nothing active).
    - **Leaving without a Direct To** restores the page beneath as it was, its cursor on the same field or off: CLR on
      a default blanks the field, a second CLR leaves; a blank field leaves on one CLR.
    - **The knobs on the page:** the inner knob starts an entry (`A` clockwise, `9` counter-clockwise, with the
      fill-in); the outer knob moves within an open entry and stops at both ends, and does nothing on an untouched
      default or a blank field. It never left the page or changed the page type.
    - **NRST and MSG drop the page:** NRST shows the menu, and CLR there returns to the page beneath (VOR 1, cursor
      on), not to the Direct To page; MSG likewise.
    - **ENT:** a default ident (a waypoint page's, or the active waypoint's, the recentering) goes straight to NAV 1
      with no approval; a typed ident shows its waypoint page for approval first, and the second ENT goes to NAV 1.
      After every executed Direct To NAV 1 shows. The recentering from NAV 1 laid a new leg from the aircraft (the DTK
      changed, `Fly L 0.00nm`).
    - **The cancel** (D->, CLR, ENT, FPL 0 empty) stays on the page where D-> was pressed, with nothing active and no
      message.
    - **Every new or recentered Direct To raised `GPS Course is NNN°`** (the new DTK) with the `M` prompt. Session 8b.
    - **The status column:** row 0 the distance in large digits with `nm` in cells 4 and 5: ` 118nm` at 100 NM and
      more (digits in cells 1 to 3, no decimal), `14.7nm` from 10 to 99.9, ` 9.9nm` below 10 (cell 0 blank), `--.-nm`
      with nothing active. Row 1 the active ident left-aligned from cell 0, or the groundspeed right-aligned
      (` 177kt`) on NAV 1 (also with nothing active) and on a waypoint page that shows the active waypoint (VOR 1,
      VOR 2, a nearest APT 1), which also puts the active arrow in cell 7; `------` with nothing active elsewhere. NAV 2,
      NAV 3 and CAL 2 show the ident. Row 2 `Leg` in cells 3 to 5 throughout.
    - **NAV 1:** line 1 the Direct To symbol in cell 14, the active arrow in cell 15, the ident from cell 17, blank with
      nothing active. Line 2 cyclic by CLR: the deviation indicator (dots in cells 10 to 13 and 17 to 20, the center in
      14 to 16; `FLAG` over the dots with nothing active, F in cell 12, L 14, A 16, G 18), then `Fly L 0.00nm` (`Fly` in
      cells 9 to 11, L or R in 13, the value right-aligned to cell 19, `nm` in 20 and 21; two decimals at 0.00 and
      0.01, one at 26.2; the letter stays at zero; `Fly -  --.-nm` with nothing active), then `CDI Scale:5.0nm`, then
      the indicator again; the choice is kept over a page change. Line 3 `DTK 347° TK 331°` (DTK in cells 7 to 9, its
      value 11 to 13, TK 16 and 17, its value 19 to 21), TK dashed at GS 0 and with nothing active. Line 4 cyclic:
      `>347°To`, `>167°Fr`, `>Vnv Off`; the ETE right-aligned to cell 22, h:mm with the minutes truncated, `:59` to `:00`
      in seconds below one minute, `--:--` at GS 0 or with nothing active. A `>` in cell 7 marks both cyclic lines.
    - **The cursor on NAV 1** lands on line 2; the outer knob visits `Leg`, line 2 and line 4, with no wrap.
    - **The alert** (three flights at 179 kt, Direct Tos off a plan): about 36 s before the waypoint with turn
      anticipation disabled, about 15 s with it enabled (as #372 found in 2026-10). On NAV 1 the active arrow in cell
      15 flashes; on other pages the ident in status row 1. The flashing stops when the distance reads 0.0. Past the
      waypoint the Direct To stays, the distance and the ETE count up, the bearing keeps `To`, and the indicator
      shows FROM. No message within two minutes.
    - **Not seen:** a fix loss (the trainer simulates no satellites), `Fly` values between 0.01 and 10 NM, the alert on
      the active waypoint's own page, ACTIVATE, D-> from FPL 0 or NAV 4.
- **Earlier trainer checks** (the record): the creation of a user waypoint from an unknown ident typed after D->
  (#262, 2026-10-15); a fresh D-> field and its first clicks; D-> after power-up filling in the active waypoint (#119);
  the turn anticipation and alert timings of 2026-10 that the KLN 90B's `NavCalculator` already holds (#372, #437).
- **The font:** `docs/font.md` describes the indicator as drawn on the dot grid: five dots on each side one cell apart,
  the triangle two to ten dots wide, the bar two dots wide and as high as the row, moving dot by dot. The glyphs
  `cdi-dot-left`, `cdi-dot-right`, `cdi-to`, `cdi-from`, `cdi-needle` and the composed `self-test-cdi` exist, from the
  trainer.

## 4. The decisions of the maintainer

- **Block 8 is split into 8a and 8b** (2026-12-06): 8a the engine, Direct To, the live status column, NAV 1, the alert
  and the flight stage; 8b the messages, NAV 2, NAV 3, the power cycle and OTH 4. **The split is an exception for this
  block only, not a rule for later sessions.**
- **The engine is cut by approach A** (section 5): core interfaces the KLN 90B's classes already meet, chosen for a
  cleaner, more decoupled core.
- **The scope of section 2 and the calls of the playback**, accepted (2026-12-06): the default ident by rules 3 to 5;
  the deviation indicator from composed glyphs; the flight support moved to the core; `Output.WriteGPSSimVars` taken
  forward from session 9.
- **After the builder check** (2026-12-06): the output filter of `GPS WP CROSS TRK` comes forward from session 9, and
  the engine's tests are split as section 6.2 says (the unit tests move, the KLN 90B's render and flight tests stay,
  a small new core test of the engine).

## 5. Approaches considered

1. **Core interfaces the KLN 90B already meets.** The core declares what the engine reads (`NavInputs`) and writes
   (`NavOutputs`) as types; the KLN 90B's `SensorsIn` and `SensorsOut` satisfy them as they are, so its cut is a change
   of types. The navigation state splits into a core `NavState` and the KLN 90B's `NavPageState extends NavState`,
   by the volatile memory pattern of session 4. The KLN 89 builds its own small objects. **Chosen.**
2. *`SensorsOut` moved to the core now.* About 600 lines with the roll steering, the output filter and the
   annunciators, all session 9's: a move in advance. Rejected.
3. *The engine publishes its values on the bus,* and each unit's output module subscribes. Decouples, but leaves the
   KLN 90B's structure and changes the timing of its outputs; no longer a cut without a behavior change. Rejected.

For the deviation indicator: **composed glyphs** (section 8), the KLN 90B's Greek letter trick made by the font tool.
An element placed by dot offset over the row was not considered further: it breaks the rule that nothing covers, and
the screen reader of the tests cannot read it.

## 6. The core: cuts and moves

Order: the cuts in `kln90b` first, each a commit that changes no behavior and leaves the KLN 90B's tests green; then
the moves, each a commit of its own with the tests that move with the code; then the KLN 89. The exact order inside
each group follows the imports and is the builder's.

### 6.1 Cuts in the KLN 90B

- **The sensors.** A core file declares `NavInputs` (the receiver `gps`, `obsMag`, `airdata`) and `NavOutputs` (the
  setters the engine calls: `setGpsOverriden`, `setXTK`, `setToFrom`, `setObs`, `obsOut`, `setDesiredTrack`,
  `setWpBearing`, `setDistance`, `setWPTETE`, `setDestETE`, `setPos`, `setWPIndex`, `setPrevWpt`, `setNextWpt`,
  `setMode`, `setAnnunTest`, and whatever else the moved classes call), and a `NavSensors` of the two, `{in, out}`.
  `NavCalculator`, `ModeController` and `ActiveWaypoint` take `NavSensors` in place of `Sensors`; the KLN 90B passes its
  `Sensors`, which meets the type. The `NavMode` the outputs take moves with the state (below).
- **The state.** A core `NavState` holds every field the moved classes read or write: the active waypoint, the mode,
  the values of the active leg (`xtkToActive`, `distToActive`, the bearings, the ETEs, `desiredTrack`, `toFrom`,
  `xtkScale`, `obsTrue`, `steeringPath`, `rollSteeringLatch`), the approach fields `ModeController` keeps, the turn
  plan's phase, `legChangeDtkDelta`, `waypointAlert`, `isSelfTestActive`, `integrityFlag` and its `aprRaimLoss`
  (with `SustainedCondition`, which moves with it), `startPageWaypoint`, and `TO`, `FROM`, `ToFrom`, `NavMode`,
  `isObsMode`, `APR_RAIM_FLAG_DELAY`. The KLN 90B's `NavPageState extends NavState` keeps the rest (NAV 4's VNAV and
  selected altitude, the altitude alert, the airspace alert's maps, `userMagvar` if the magvar state does not need it
  in the core). Which field goes where is decided by the readers; a field read only by KLN 90B code stays there. The
  KLN 90B's `VolatileMemory` keeps `navPage` typed as its `NavPageState`, so no page of it changes.
- **The settings.** The core's `CoreUserSettingsTypes` gains `activeWaypoint` and `turnAnticipation`, with the KLN
  90B's names; the KLN 89 defines both with the KLN 90B's defaults (`""`, true).
- **The plane settings.** A core type declares the two the engine reads, `output.obsTarget` and
  `input.externalSwitches.legObsSwitchInstalled`, as session 2's `InputSettings` did; `KLN90PlaneSettings` meets it.
- **The status line.** `ModeController` (`NO APPROACH`, `NO ACTV WPT`) and the part of `FlightplanUtils` that moves
  publish a core event that names what happened, without a text; the KLN 90B maps it to its `StatusLineMessage` in one
  place. The KLN 89 maps it to its scratchpad texts of appendix C when a session needs them; in 8a ENR Leg never raises
  either, so the KLN 89 subscribes nothing yet unless the builder finds a path that does.
- **The flight plan's sizes.** `Flightplan` takes its two limits (en-route legs, all legs of FPL 0) from its creator
  instead of `MAX_LEGS` and `MAX_FPL0_LEGS`; `legsFit` and its callers likewise. The KLN 90B passes 30 and 45. The KLN
  89's sizes (20 and 35, the trainer of 2026-10-15) are passed by the KLN 89 from 8a on.
- **`ArcData`:** only the type moves to the core (a file of its own); `SidStar.ts` stays and imports it.
- **The distance to the destination:** `calcDistToDestination` leaves `FlightplanUtils.ts` for a file of its own that
  imports only what moves; the rest of `FlightplanUtils.ts` stays in the KLN 90B (session 10 decides about it).
- **`roundBearing`** (`data/Coordinates.ts`, imported by `ModeController`): moved to the core beside `Bearing.ts`, or
  cut, as the builder finds simplest.
- **The flight support.** `test/harness/flight/pilots.ts` takes the roll command's LVar name from its caller instead
  of importing `LVAR_ROLL_COMMAND`, so that it can move.

### 6.2 Moves to the core

`KLNNavmath.ts`, `ObsGeometry.ts`, `SequencingGeometry.ts`, `SustainedCondition.ts`, `Flightplan.ts`,
`ActiveWaypoint.ts`, `WaypointAlert.ts`, `ModeController.ts`, `NavCalculator.ts`, the `NavState` file, the
distance to the destination, and the output filter (`SignalOutputFilter.ts` and its 16 Hz tick, below) into
`klncore/src/` in folders that match the KLN 90B's (`data/flightplan/`, `data/navdata/`, `services/`). Their page
numbers become `KLN 90B 3-29` and so on, and a comment may add the KLN 89's page beside it (`klncore/CLAUDE.md`).

**The output filter comes forward from session 9** (the maintainer, 2026-12-06): the KLN 90B does not write
`GPS WP CROSS TRK` from the calculation but from `SignalOutputFilter` (a lag of 0.24 s, clamped to two full scales),
written by a 16 Hz tick through the D-bar output. The filter and its tick move to the core, the D-bar's failure
calibration (`EepromCalibration`, the `DbarOutput` the KLN 90B passes) stays a hook the unit passes in, and the KLN 89
passes the exact output (`EXACT_DBAR`). So the KLN 89 writes the cross track as the KLN 90B does, the flight test's
autopilot flies the signal it was tuned on, and session 9 does not change 8a's flight results.

**The tests** (the maintainer, 2026-12-06; `klncore/CLAUDE.md` forbids a core test that needs a unit's harness):

- The unit tests of the moved files move with them and pass unchanged (`SequencingGeometry`, `ObsGeometry`,
  `KLNNavmath`, `SustainedCondition`, the unit test of `ActiveWaypoint`, the part of `FlightplanUtils`'s test that
  covers the moved function, the filter's).
- The KLN 90B's render tests of the engine (`NavCalculator.test.ts`, `ActiveWaypoint.test.ts`) and its flight tests
  stay in `kln90b`: they test the engine through the KLN 90B's unit, as the KLN 90B's render tests hold `KLNMagvar`.
  They pass with only their import paths changed.
- **New in the core:** a small test file of `NavCalculator` and `ModeController` over fake `NavInputs` and
  `NavOutputs`, a `NavState` and an empty FPL 0: a Direct To and its outputs, the alert's onset with and without turn
  anticipation, and the passage of the waypoint with the Direct To kept. The KLN 89's flight test covers the engine
  from the other unit.

`MessageHandler.ts` and `PersistentMessages.ts` do not move in 8a: the engine does not import them. 8b decides.

**Test support:** `Aircraft.ts`, `World.ts`, `geo.ts`, `Recorder.ts` and `pilots.ts` of `kln90b/test/harness/flight/`
move to `klncore/testing/flight/`. `Flight.ts` and `FrontPanel.ts` stay in the KLN 90B (they boot its unit and drive
its panel); the KLN 89 gets its own of both.

## 7. The KLN 89

### 7.1 Wiring

- **The state:** the KLN 89's `VolatileMemory` holds a `NavState`, made fresh at every power-on with an empty FPL 0
  (the KLN 89's sizes) and no last active waypoint (8b restores it). The active waypoint writes its setting
  `KLN89B.<model>.profile_1.activeWaypoint` from 8a on; `test/render/Storage.test.ts` gains the case.
- **The sensors:** a `NavInputs` from the core's `gps`, the indicator's course and `airdata`; a `NavOutputs` of the
  KLN 89 (`data/NavOutputs.ts` or similar) that writes the GPS SimVars the KLN 90B's setters write (`GPS WP CROSS TRK`,
  `GPS WP DESIRED TRACK`, `GPS WP TRACK ANGLE ERROR`, `GPS WP BEARING`, `GPS WP DISTANCE`, the ETEs, the position,
  groundspeed and track, the index, the next and previous waypoint, `GPS OVERRIDDEN`), the same values and units as
  the KLN 90B, `GPS WP CROSS TRK` through the moved output filter at 16 Hz (6.2), and does nothing in every other
  setter until session 9. The writes go through a port of
  `Interconnect.ts`, and only with `Output.WriteGPSSimVars` set (a new key of `KLN89BPlaneSettings`, default true, as on
  the KLN 90B); without it a null port drops them. A power change writes the null state, as the KLN 90B's `reset()`.
- **The plane settings for the engine:** the values that fit the KLN 89's configuration of session 2. They are inert
  while the mode is always Leg; session 13 revisits them.
- **The tick:** `ModeController` and `NavCalculator` run in the calculation tick after `InputsTick` and `KLNMagvar`, in
  the KLN 90B's order (they come after the nearest lists there, and the order among the lists does not matter to
  them).
- **The services bag** (`PageProps`) gains `modeController`; the state is read through `props.memory`.

### 7.2 The Direct To page

- **D->** pushes `DirectToPage` on the page stack of `MainPage`, over whatever page of the frame shows, with the
  cursor on its ident field. The page beneath keeps its cursor state; leaving restores it as it was. This settles the
  entry of "Left for later" on a page pushed while the cursor is on: the Direct To page consumes both knobs, so no
  knob falls through to the base page.
- **The layout** of section 3: `DIRECT TO:` in cells 9 to 18 of row 0 (page-area cells 2 to 11), the ident field in
  cells 11 to 15 of row 2. Page id `*CRSR*` while the cursor is on.
- **The field** is the untyped `WaypointEditor` of SET 1 and `Ref`, over all waypoint types: the fill-in, the scan
  with the pulled knob, keyboard mode, the Duplicate Waypoint page, the approval of a typed ident on the waypoint's
  page, and the creation of a user waypoint from an unknown ident through `UserWaypointCreationPage`.
- **The default ident** (3-33): (3) the waypoint shown by a waypoint page of the frame (APT, VOR, NDB, INT, USR,
  nearest included), (4) the active waypoint, (5) blank. Rules 1 and 2 come with sessions 10 and 12. A default shows
  in reverse video with the Ent prompt, as an approval does.
- **Keys:** CLR on a default blanks the field, CLR on a blank field pops the page. ENT on a default flies the Direct
  To at once; ENT on a typed ident shows the approval, and its ENT flies it. ENT on a blank field cancels the Direct
  To (the active waypoint goes, FPL 0 is empty) and pops the page, back to the page beneath. The outer knob moves
  within an open entry and does nothing else; the inner knob types. NRST pops the page before it pushes the menu
  (`closesForNearestMenu`), so CLR on the menu returns to the page beneath. D-> on the Direct To page does nothing
  until ACTIVATE (session 13). MSG is session 8b's.
- **Flying the Direct To:** `ActiveWaypoint.directTo` from a temporary waypoint at the present position, as the KLN
  90B's page does; the recentering is the same call with the active waypoint. Then every pushed page closes and NAV 1
  shows, as page 1 of the NAV type through `MainPage`. The OBS branches of the KLN 90B's page are left out until
  session 13 (the mode is always Leg).

### 7.3 The status column

- **Row 0:** the distance to the active waypoint (`distToActive`) in the large digits, the formats of section 3, the
  unit and its threshold of 100 from SET 8 (`props.unitFormat`), `--.-` when there is none.
- **Row 1:** the active ident from cell 0, `------` when there is none; the groundspeed right-aligned with its unit
  instead when the page in the page area shows the active waypoint's ident: NAV 1 always, and a waypoint page whose
  shown waypoint is the active waypoint. A page tells the column so (a method of `FourLinePage`, as the column already
  asks for the page id). The groundspeed is dashed without a fix.
- **Row 2:** the prompts and `Leg`, unchanged.
- **The alert:** while `waypointAlert` is on, the ident of row 1 flashes on the dark tick (by the font's rules: a class
  change, never the text). The steady phase of an anticipated turn does not arise without a plan.

### 7.4 NAV 1

- The slot NAV 1 of the page tree gets `Nav1Page`. Its lines and cells are section 3's.
- **Line 1:** the Direct To symbol (`direct-to` and `active-arrow`, cells 14 and 15) and the ident from cell 17;
  blank with no active waypoint. The FPL leg form (from, leg symbol, to) comes with session 10.
- **Line 2,** a cyclic field: the deviation indicator (section 8), `Fly L/R` with its value in the unit of SET 8, and
  `CDI Scale:5.0nm`, a fixed text until session 13 makes it a field (the scale is always 5.0 en route).
- **Line 3:** `DTK` and `TK`, magnetic, by `props.magvar`; dashed as section 3 says.
- **Line 4,** a cyclic field: the bearing to the active waypoint `To`, the radial `Fr`, and `Vnv Off`, a fixed text
  until session 14; the ETE on the right.
- **The choices of both cyclic lines** are kept in the volatile memory, over a page change; a power-on resets them to
  the first.
- **The cursor:** CRSR lands on line 2; the outer knob moves between line 2 and line 4 and stops at both ends (the
  stop at `Leg` comes with session 13). CLR steps the choice of the line under the cursor and of line 2 and line 4
  with the cursor off, as the trainer showed and as the cyclic fields of the other pages do.
- **The alert:** the active arrow in cell 15 flashes on the dark tick; the symbol and the ident stay lit.

### 7.5 The arrow on the waypoint pages

The waypoint pages (APT 1 to 6, VOR, NDB, INT, USR) put the active arrow in cell 7 of row 0 when their shown waypoint
is the active waypoint, and flash it during the alert (a call, section 10); they then report the active ident to the
status column (7.3). The cell is blank today and reserved for it. The arrow on the rows of OTH 4 is session 8b's.

### 7.6 The Self Test page

The glyph `self-test-cdi` goes, with its row in `docs/font.md` and its test. The Self Test page draws the deviation
indicator of section 8 with fixed values (FROM, the bar where the glyph has it). Where the composed picture and the
old glyph differ, the trainer readings of 2026-12-04 and 2026-12-05 in the glyph's header decide.

## 8. The deviation indicator

- **A display of eleven cells** (`controls/displays/DeviationIndicator.tsx` or similar): NAV 1 puts it in cells 10 to
  20, the Self Test page in cells 11 to 21. Its text is eleven characters, one per cell.
- **The picture** is the one of `self-test-cdi`'s header: the scale dots of the left and the right side, the TO or
  FROM triangle across the middle, and the bar, two dot columns wide, at the dot column of the deviation: 35 dot
  columns for the full scale on each side (`docs/font.md`), the bar at the end of the scale beyond it. With no
  deviation (`xtkToActive` null) the cells show `FLAG` over the dots (section 3).
- **The glyphs are composed by the font tool,** not drawn by hand: from the base glyphs (`cdi-dot-left`,
  `cdi-dot-right`, `cdi-to`, `cdi-from`, `cdi-needle`) the tool builds every cell picture the indicator can show, each
  base cell with the bar at each offset that touches it, the bar split over two cells included, and gives each a code
  point in a block of the Private Use Area. `font/matrix.glyphs` stays the only hand-made source; the composed glyphs
  are generated in the build like the font files, and `docs/font-glyphs.svg` shows the base glyphs and a sample of
  the composed ones, as the builder chooses. A function of the display maps a deviation to the eleven characters.
- **The tests** read the indicator as text and through a decoding helper of the harness (the bar's dot column and the
  triangle), so a render test can say "TO, the bar 7 dots right of center".
- **The scale** is the active `xtkScale` (5.0 NM en route), and a deviation to the right of the course puts the bar
  on the left (fly toward the bar), as the KLN 90B's `DeviationBar` does.

## 9. The flight stage

- A Vitest project `flight` in `kln89/vitest.config`, over a `test/harness/flight/` of the KLN 89: its `Flight` (boot
  with the engine running and a fix, aircraft, world, pilot, the time loop; the KLN 90B's as the model) and its
  `FrontPanel` operations for the flight (D->, typing an ident, ENT), over the moved `klncore/testing/flight/`.
- The pilot is `navModeAutopilot`, which flies on `GPS WP CROSS TRK` and `GPS WP TRACK ANGLE ERROR`.
- **The flights** (the builder sizes them; tens of NM at 120 kt or so):
    - A Direct To to a waypoint off the aircraft's track: the aircraft turns onto the direct course and holds it, the
      status column counts the distance down with the formats of each range, NAV 1 shows DTK, TK, the bearing and the
      ETE, the indicator centers.
    - The alert: about 15 s before the waypoint with turn anticipation on (the default), and with it off about 36 s
      (the setting written by the test until SET 4 exists); the arrow on NAV 1 and the ident in row 1 flash, and stop
      at the waypoint.
    - Past the waypoint: the Direct To stays active, the distance grows, the indicator shows FROM.
    - The recentering after the aircraft is pushed off the course, and the cancel.
- What a cheaper stage can see (the page layouts, the keys, the defaults, the glyph composition) is held at the unit
  or render stage.

## 10. Calls without a source

They stay as built until a source says otherwise:

- `Fly` with two decimals below 10 NM and one from 10 NM on (the trainer showed 0.00, 0.01 and 26.2), whole numbers
  from 100 on as the status column; in kilometers the same thresholds of the unit.
- The waypoint pages' arrow in cell 7 flashes during the alert, as NAV 1's does; the trainer did not show the alert on
  the active waypoint's own page.
- Without a fix: NAV 1 as with nothing active (`FLAG`, dashes), the status column's distance dashed and its
  groundspeed dashed, the alert off; the trainer cannot lose its fix. The engine already flags the navigation then.
- ENT on a blank Direct To field with nothing active pops the page and changes nothing.
- The default ident from a USR page and an INT page, as from VOR 1 (the trainer showed VOR 1 and APT 1).
- The cyclic choices of NAV 1 reset to the first at a power-on.
- Turn anticipation on by default (the KLN 90B's default) until SET 4 shows it.

## 11. Left to the builder

- The exact field list of the core `NavState`, the names of the core types and files, and the order of the cuts and
  moves inside their groups.
- How the KLN 89's `NavOutputs` is laid out, and which of the KLN 90B's GPS SimVar writes it copies (all the GPS
  SimVars the engine's setters write, by the KLN 90B's `Sensors.ts`).
- The code points of the composed glyphs, the composition code in `tools/font/`, and how the glyph sheet shows them.
- How a page tells the status column that it shows the active ident.
- The flight test's world, route and tolerances.
- **Tick cost:** measure the KLN 89's calculation tick with the engine running (a throwaway benchmark): it should be
  the KLN 90B's cost of `NavCalculator` and `ModeController` without a plan, far below the bar.

## 12. Done when

- The engine runs in the core, the KLN 90B's tests pass with only their import paths changed, every cut and move is
  a commit of its own, and the core's new engine test holds a Direct To, the alert and the passage.
- A flight test flies a Direct To with the status column, NAV 1 and the alert as section 3 says, by an autopilot on
  the GPS SimVars.
- Render tests hold the Direct To page's layout, defaults and keys, the status column's formats, NAV 1's lines and
  cursor, the arrow on the waypoint pages, the deviation indicator and the Self Test page's indicator.
- The roadmap's block 8 is split into rows 8a and 8b with 8b's scope written, and "Left for later" is brought up to
  date.
