# Session 17 of the KLN 89: the airspace alert, SET 7 and the message audit

Written on 2026-12-10 on the branch `kln89-session-17`, from the brainstorming with the maintainer on 2026-12-10. Page
numbers are pages of the *KLN 89/89B Pilot's Guide*; a page of the *KLN 90B Pilot's Guide* is written `KLN 90B 3-39`. A
file named without a project (`AirspaceAlert.ts`) is a file of the KLN 90B in `kln90b/src/`. Cells are counted 0 to 22
across the screen, the page area is cells 7 to 22, rows 0 to 3.

## 1. Intent

The roadmap's block 17: the special use airspace alert, and every message of appendices B and C accounted for.

- **The alert** (3-68 to 3-71): a message about 10 minutes before the track enters a special use airspace or within
  about 2 NM of one, and another while the aircraft is inside it. Both are three-dimensional and stretched up and down
  by SET 7's vertical buffer, and both are off in the approach modes.
- **SET 7** (3-70): the alert switched on or off, and its buffer.
- **The audit**: a table of every message of appendix B and every scratchpad text of appendix C, each marked built,
  not possible in a sim, waiting for the failure system, or waiting for sessions 18 to 20. The ones still missing are
  built here: `Data Base Outdated`, `Recycle Power to Use Valid Data Base Data`, `RAIM Not Available / Cross Check
  Position` and `Bad Satellite Geometry / See EPE on OTH 1 page`.

**The maintainer widened the session for the KLN 90B** (2026-12-10). Both units run **one airspace alert in the core**,
and the KLN 90B's three alert bugs that the move carries are fixed here, each in its own commit: #582 (filed this
session: no TMA or CTA in the KLN 90B's alert and trip-planning lists), #583 (filed this session: the first search of
a session stalls the frame), #573 and #574. The reason: the two units then use nearly the same code, and the KLN 89
does not start with known faults.

## 2. Goals, non-goals, anti-goals

**Goals**

- The KLN 89's alert and its inside message, SET 7, and the four messages above, by the guide.
- One alert in `klncore`, which both units run. Each unit passes in only its texts, its settings and its state.
- One set of SUA rules in `klncore`: the types, the TMAs and CTAs by name, the grouping into areas, the ceiling filter
  and the vertical rule. The KLN 89's SUA pages, both units' alerts and the KLN 90B's trip-planning lists use it.
- #583, #582, #573 and #574 fixed on the KLN 90B, which then also holds for the KLN 89.
- The audit table in this design (section 11) with no open row outside sessions 18 to 20 and the failure system.
- The tick cost of the alert measured (section 13).
- A flight test that flies into an airspace with the alert and the inside message (the block's "Done when").
- The entries of "Left for later" under session 17 done (section 14).

**Non-goals**

- **No controlling facility and no CLR jump** (the maintainer, 2026-12-10, confirming the ruling on #210 of
  2026-12-06). The message has no fourth line with the ATC facility (figure 3-200, `MEM Center`) and no `See KOMA
  freq-PressCLR` (figure 3-201), and CLR on the message does not jump to APT 5: the sim names no controlling agency
  and no primary airport. The roadmap's "the jump from the message to the airport's frequencies" is removed from
  block 17. #210 stays open for both units.
- No approach messages of RAIM (`Bad Satellite Geometry And RAIM Not Available`, `RAIM Not Available / APR Mode
  Inhibited`, `Press GPS APR for NAV`): session 19. No `RAIM Position Error`: a faulty satellite needs the failure
  system.
- No change to SUA 1's inside, above and below: the buffer stretches the alert only (3-70; design of session 7b,
  section 2).
- `CAUT` and `TRSA` never show, on either unit: the sim has neither type.

**Anti-goals**

- A visible change to the released KLN 90B other than #583, #582, #573 and #574. Every cut and move is behavior-neutral and
  its tests pass unchanged (the root CLAUDE.md).
- A core class with branches per unit. A difference between the units is something a unit passes in.
- An alert that stalls the frame: the search's answer is handled in the calculation tick, and its cost is measured.

## 3. Evidence and decisions

- **The guide**, 3-68 to 3-71 and appendix B (B-1 to B-6). The KLN 90B's guide says the same of the alert (KLN 90B
  3-39 to 3-41): the types, 10 minutes and 2 NM, the MSL and AGL rule, the cylinders of Class B, Class C, CTA and TMA,
  every altitude inside without an altitude input, the buffer, and off in ARM and ACTV.
- **The trainer cannot show airspace** (roadmap, "What the trainer cannot show"): its demo data holds none. It showed
  SET 7's cells and its step (`Buffer:±00300ft`, 100 ft a click), and that SET 7's switch and buffer are kept over a
  relaunch (2026-12-09, `report-session-15-set9.md`).
- **The maintainer's decisions** of 2026-12-10:
    - The message follows #210: name, type and limits, nothing more (section 2).
    - The en-route RAIM messages are built here, not in session 19.
    - The whole alert moves to the core (approach 2 in its final form, section 4), its messages answering from flags
      computed in a calculation tick, the KLN 90B's too.
    - #582 is filed and fixed here, so that both units take TMAs and CTAs by the same rules.
    - #573 and #574 are fixed here.
    - After a measurement in the sim (section 13), **a fresh search circle grows in steps** (#583, filed this session),
      so that no single answer of the sim stalls the frame.

## 4. Approaches

1. **Move the alert's rules to the core, each unit keeps its alert class.** The search circle, the vertical rule and
   the decision moved; the search, the bookkeeping and the messages stayed in each unit. Rejected: the reason for two
   bookkeepings was only the KLN 89's rule that a message answers from a flag, and that rule costs the KLN 90B nothing
   (below).
2. **Move the whole alert to the core. Chosen,** in this form: the search session and its circle, the vertical rule,
   the decision, the bookkeeping of the warned and entered areas (#412) and the two message classes are core code.
   The messages answer from flags that the alert computes in its calculation tick. Each unit passes in its texts, its
   two settings and its state. The KLN 90B's message handler asks a condition only in its 1 Hz calculation tick, and
   its status line only asks whether unread messages exist (`MessageHandler.hasUnreadMessages`), so a flag computed in
   the alert's tick, which runs before the handler's (`KLN90BCore`), shows the KLN 90B exactly what it shows today.
3. **Copy the alert into the KLN 89.** Rejected: a fix of the rules (another #570) would be needed twice, and the
   units would drift apart.

The same holds for the KLN 90B's `DATA BASE OUT OF DATE`, `RAIM NOT AVAILABLE` and `BAD SATELLITE GEOMETRY / SEE EPE`:
they move to the core with flags computed in a calculation tick and their texts passed in, which the roadmap planned
for `PersistentMessages.ts` in session 17.

## 5. The SUA rules in the core

`kln89/src/data/navdata/SuaRules.ts` holds the rules of session 7b. What both units need moves to the core, for
example as `klncore/src/data/navdata/SuaRules.ts`:

- `SUA_SEARCH_FILTER`: Class A to E and the seven restrictive types.
- `suaTypeOf(facility)`: the restrictive types, Class B and C, a TMA or CTA by the word in the name of a Class A to E,
  and null for anything else; a Class B, C, TMA or CTA without a terminal ceiling (`hasTerminalCeiling`, #571) is null.
- `SUA_SECTOR_KEY`, `suaTypeOfArea`, `isCylinder`, `highestCeilingFt`, the floor and ceiling of a single-sector area,
  and `verticalPosition(area, altitudeFt, bufferFt)` with the buffer added (0 for SUA 1).
- The type texts `CL B`, `CL C`, `CTA`, `TMA`, `MOA`, `REST`, `PROH`, `WARN`, `ALRT`, `DNGR`, `TRNG`: the same in both
  units' guides.

What stays in the KLN 89 is its formatting: `suaName` (16 cells, the stem of a TMA or CTA) and `suaLimits` (SUA 1's
format in the units of SET 8). The move is a commit of its own that changes no behavior of the KLN 89; its tests move
with the code.

The KLN 90B keeps its own text of a name and of the limits (`formatAirspaceAlertMessage`), uppercase in its
character set. It learns `CTA` and `TMA` with #582.

**One difference to settle in the move:** the KLN 90B compares the altitude with the limits in unrounded feet and
reads a floor stored MSL at 0 ft or below as that floor; the KLN 89 rounds to whole feet and reads such a floor as the
surface. Vertically the two give the same answer except below 0 ft and within half a foot. The core takes one rule;
the builder picks the one under which both units' existing tests pass unchanged, and states it. The KLN 90B's text of
the limits stays its own, so `0ft TO 2199ft` does not change.

## 6. The alert in the core

`AirspaceAlert.ts` moves to the core with the two message classes of `StatusMessages.ts`, after cuts in the KLN 90B.
The core's alert is a calculation tickable. It takes:

- **The receiver and the air data:** the core's `GPS` (position, track, groundspeed, `isValid()`) and the core's
  `Airdata` (`getIndicatedAlt()`, null without an altitude input). Both units have both.
- **The mode:** the engine's `NavState.navmode`, for the approach modes (KLN 90B 3-41, 3-71). The KLN 89 has no
  approach mode before session 19, so the inhibition is wired but cannot fire there yet.
- **The settings,** added to the core's `CoreUserSettingsTypes`: `airspaceAlertEnabled` and `airspaceAlertBuffer`
  (feet), the KLN 90B's names.
- **The state,** by the core's volatile memory pattern: a type with the warned and the entered areas, each a map from
  the area's key to its open message, with its rule for a power-on (cleared). The KLN 90B passes its
  `memory.navPage.airspaceWarned` and `airspaceEntered` (an adapter, or the maps themselves); the KLN 89's memory
  holds its own.
- **The texts:** a formatter the unit passes in, which gives the lines of the alert and of the inside message for an
  area.
- **The facility client** and the message handler.

**Its rules are the KLN 90B's of today**, unchanged by the move. For the KLN 89 they are a **working assumption**
(roadmap, "What the trainer cannot show": where the trainer cannot decide and the guide is silent, the KLN 90B's
behavior is assumed, and the design says so). The guide gives the triggers, the trainer cannot show airspace, and
the rules of #412 rest on the AVsoftech KLN 90B trainer; no source of the KLN 89 contradicts them. The rules: the search every 10 s over the circle of the next 10
minutes (`alertSearchCircle`, #570, with `ALERT_SEARCH_CAP`), the en-route blocks left out (#571), copies and sectors
grouped into areas (#410, #523), the 10-minute track or 2 NM for the alert, laterally inside for the inside message,
entering ending the alert (#412), a message that the live position dropped posted anew (#412), an area that left the
search ending its messages (#412), and nothing while the alert is off or in an approach mode, the open messages
cleared then.

**The messages answer from a flag.** `isConditionValid()` returns a flag and computes nothing. The alert's tick, every
second, sets each open message's flag from the live position, as the conditions of `StatusMessages.ts` do today: an
alert message ends when its key no longer maps to it or the aircraft is laterally inside its area; an inside message
ends when its key no longer maps to it or the aircraft is laterally outside. Once ended, a message stays ended. The
alert's tick runs before the message handler in both units. The cut that makes the KLN 90B's messages answer from
flags is its own commit, before the move, and the KLN 90B's alert tests pass unchanged.

**The search filter:** both units search with the core's `SUA_SEARCH_FILTER` and keep a boundary only when
`suaTypeOf` gives a type, and group by `SUA_SECTOR_KEY`. For the KLN 90B this is #582 (section 7), not part of the
move: the move keeps the KLN 90B's filter as it is.

## 7. The KLN 90B's fixes

Each is a `fixes #NN` commit of its own after the move, with its test and its document changes, in this order.

- **#583: the circle of a fresh session grows in steps** (the maintainer, 2026-12-10, after the measurement of
  section 13). The sim hands an answer over in one piece and the frame stalls in proportion to its size; only a
  session's first answer is large, since later ones return what changed. After a power-on, after the alert is
  switched on again or leaves an approach mode, and after a jump of more than 10 NM between two searches (the KLN 89's
  SUA list's threshold), the circle starts at 5 NM and its radius grows by 5 NM per search, the searches every 2 s
  while it grows, up to the full circle of `alertSearchCircle`; from then on every 10 s as today. Each step's circle
  lies between the aircraft and the full circle's center so that it holds most of the step before (the builder's
  geometry). The alert's decisions are taken as today on what has been found so far. A test holds the radii of the
  steps and their period, and that a jump restarts them. It comes before #582, so that #582's wider answer never
  arrives in one piece.
- **#582: TMAs and CTAs.** The KLN 90B's alert and its trip-planning lists (`AirspacesAlongRoute.ts`, KLN 90B 5-1)
  take the core's filter and type rule. TMAs and CTAs are alerted and listed, with the type `TMA` or `CTA`, as
  cylinders below their highest ceiling (KLN 90B 3-39, 3-40). `formatAirspaceTypeName` gives `CTA` and `TMA`; a TMA or
  CTA's name is its stem, as on the KLN 89, so that the type does not show twice. The wider filter roughly doubles an
  answer (section 13), which #583's steps split for the alert. **The trip lists** search fresh circles with a cap of
  200 (#572), which bounds their answer, but the wider filter fills that cap sooner: in the US every added Class A, D
  or E boundary is dropped by the rule afterwards. The builder says in the commit what a trip circle returns in the
  measured regions; raising that cap is #572's fix, not #582's, unless the maintainer decides otherwise.
  Correction (the final review, 2026-12-10): the premise was wrong. #572 is fixed with trip circles of 25 NM and a
  cap of 5000, so no cap bounds their answer, and the wider filter roughly doubles the stall of a TRI page's first
  answer. The controller filed it as #586 (a bug of the KLN 90B).
- **#573: the cylinder's ceiling from the whole area.** A Class B, C, TMA or CTA shows and is judged by the highest
  ceiling of all its sectors, not only of those inside the alert's circle. The issue names the ways; the builder
  picks one, states it, and measures its cost. The constraint: an area's ceiling and its inside or above result must
  not depend on where in the area the aircraft is. The `it.fails` pin in
  `kln90b/test/render/data/navdata/AirspaceAlert.test.ts` turns into a passing test.
- **#574: the check against the search's snapshot.** The position, track and groundspeed the circle was built from are
  kept and the decision to post an alert is taken against them, as the issue suggests first: the circle covers that
  projection, so an area it meets is in the answer. The inside message is still decided by the live position, which
  the circle always covers, and no alert is posted for an area the live position is already laterally inside, so that
  no message is posted and ended in the next tick (a flickering `M`). The flags of the open messages follow the live
  position every second (section 6). A test holds a track change during the search's answer.

## 8. The KLN 89's alert

**The messages: the trainer's program decides** (found while planning, 2026-12-10). The KLN 89 trainer's program file
`Kln89.exe`, read from the VM's disk image on the host, read-only, as session 8b did
(`docs/kln89-trainer-data/2026-12-06/report-session-8b-remarks.md`), holds the message formats at offsets 0x59CF9
and 0x59FEA, and the limits at 0x62DB8 to 0x62E24. It is the unit's software and beats the figures (CLAUDE.md, "The
target"). With the message page's rule of session 8b (line 1 after `*` in cell 0, further lines from cell 1):

```
*Airspace Alert
 OMAHA            CL C
  5000ft to 18000ft
```

- Line 1: `Airspace Alert`, or `Inside SUA` inside the area.
- Line 2: `%-16.16s %4.4s`: the name by `suaName` left-aligned in 16 cells, a blank, the type right-aligned in 4
  (` MOA`).
- Line 3: the limits, left-aligned in 22 cells, in the altitude unit of SET 8. In feet, in whole hundreds:
  `%3d00ft to %3d00ft` (`  500ft to 18000ft`), `Above %3d00ft`, `Below %3d00ft`; in meters, in whole tens:
  `%4d0m  to %4d0m ` (two blanks before `to`), `Above %4d0m `, `Below %4d0m `; and `Unlimited` from the surface to
  unlimited. `Below` is a cylinder or a floor at the surface, `Above` an unlimited ceiling. The values are the area's
  own limits rounded to the hundred or the ten, never stretched by the buffer. A value of more than the format's
  digits is the builder's call.
- No line 4 (section 2): the program's fourth line is the facility (`%3.3s Center`) or `See %-4.4s freq-PressCLR`.

The four messages of section 9 take the program's texts too, and the audit (section 11) checks every built message's
text against the program's table.

**SET 7** (3-70, figures 3-204 to 3-206; the trainer, 2026-12-09):

```
 SUA ALERT          row 0
 ENABLED            row 1   (DISABLED)
 Buffer:±00500ft    row 2   only while ENABLED
```

- `ENABLED` / `DISABLED` is a `KnobSelect`; the buffer a `StepField` in 100 ft, or 10 m with SET 8 in meters, stored
  in feet as the feet of the value shown (as SET 9's `Warn`). Five digits, zero-padded, after `±` (the font's
  `plus-minus`, U+00B1). The mode field's stop as on every SET page.
- The settings `airspaceAlertEnabled` (true) and `airspaceAlertBuffer` (500 ft) are user settings of the KLN 89, kept
  over a power cycle (the trainer). The defaults are figure 3-205's and the KLN 90B's; the trainer showed no factory
  value.
- The cells follow the figures and the trainer; the builder reads them from the trainer report and the figures.

**The wiring:** `KLN89BCore` builds the core's alert with the KLN 89's formatter, its settings and `memory`'s alert
state, inits its search session in the background as the SUA list's, and ticks it after the engine (`NavCalculator`)
and before the message handler. A power-on clears its state; a power-off clears the handler, as for every message.

## 9. The audit messages

The texts are the program's (section 8): `Data base Outdated` / `All Data Must Be` / `Confirmed Before Use`,
`Recycle Power to Use` / `Valid Data Base Data`, `RAIM Not Available` / `Cross Check Position`, and `Bad Satellite
Geometry` / `See EPE on OTH 1 page`.

**`Data base Outdated`** (B-2). The KLN 90B's `DatabaseOutOfDateMessage`
(#175) moves to the core with its text passed in and its latch computed in a calculation tick: posted when the data
base goes from current to expired while the unit is on (a date entered on SET 2 or the Initialization page, the
receiver's date replacing an entered one, or the end of the cycle passing), and gone once read. No message at a
power-on with a data base already expired: the Data Base page says `Expired` then.

**`Recycle Power to Use`** (B-5): a one-time message, the KLN 89's own rule. B-5 ties it to the
data base's **effective date**, where the KLN 90B's SET 2 compares the expiration. So the core's `Database` gains the
cycle's effective date (an addition the KLN 90B does not read). The unit keeps on which side of the effective date
the date of the power-on lay, taken at the approval of the Initialization page (the date it shows then, entered there
or the clock's) or, at a start that shows no Initialization page, at the end of the boot. A date entered on SET 2 that
lies on the other side posts the message, in both directions (B-5: "or vice versa"); a SET 2 entry back to the side of
the power-on posts nothing. Only a pilot's entry on SET 2 posts it: B-5 names the two entries and not the receiver's
date, and SET 2 is locked while the unit has a fix anyway. The date entry itself is unchanged (calls of this design).

**`RAIM Not Available`** (B-5) and **`Bad Satellite Geometry`** (B-2): the KLN 90B's `RaimNotAvailableMessage` and `BadGeometryMessage` (#453) move to the core with their texts
passed in, `RAIM_MESSAGE_DELAY` with them, and their sustained conditions computed in a calculation tick rather than
in `isConditionValid()`. The rules stay: RAIM for the alert limit of the mode (`halForMode`), lost for more than 10 s
of GPS time, the geometry message only for a geometry that fails the limit, neither without a position nor during a
receiver failure (never on the KLN 89, whose `NO_RECEIVER_FAILURES` fails nothing). `BadGeometryApproachMessage` and
the other approach messages stay in the KLN 90B until session 19 needs them.

The KLN 90B's cut of these three classes is one commit, the move another, and the KLN 90B's tests pass unchanged.

## 10. The order of the commits

1. `kln90b`: the alert's messages answer from flags computed in its tick (behavior-neutral).
2. `kln90b`: the cuts of the alert: the settings through the core's type, the receiver and the air data in place of
   `Sensors`, the formatter, the state type (behavior-neutral).
3. The alert and its message classes move to `klncore`, with their tests.
4. The SUA rules move from `kln89` to `klncore`, with their tests (behavior-neutral for the KLN 89).
5. `fixes #583`.
6. `fixes #582`.
7. `fixes #573`.
8. `fixes #574`.
9. `kln90b`: the cut of `DATA BASE OUT OF DATE`, `RAIM NOT AVAILABLE` and `BAD SATELLITE GEOMETRY / SEE EPE`.
10. Their move to `klncore`, and the core's `Database` gains the effective date.
11. The KLN 89: the alert, SET 7 and the four messages, with their tests.
12. The documents and the audit.

The design and the plan come first, and the squash before the merge keeps every cut, move and fix as its own commit
(roadmap, "The commits of a session").

## 11. The audit

Built (where), not possible (why), the failure system, or a later session. "Built" rows are checked against the code
in the build, and the "Where" column completed there; **every built text is compared with the trainer program's table**
(section 8, offsets 0x59CC8 to 0x5A434), and a text that differs is corrected to the program's.

**Appendix B**

| Message | Status | Where or why |
|---|---|---|
| `XXXXX Deleted / From FPL 0` | session 18, 20 | a procedure loaded into FPL 0 |
| `Adj Nav Crs to XXX°` | built (13) | `data/ModeMessages.ts` |
| `Airspace Alert` | **built here** | the core's alert, section 8 |
| `All Wpt Remarks Used, / Delete on OTH 4 Page` | built (5) | `pages/RemarkRows.ts` |
| `Altitude Fail` | built (14) | `data/ModeMessages.ts`; a failed encoder waits for the failure system |
| `APR ACTV Annunciator / Fail`, `APR ARM Annunciator / Fail` | failure system | a failed lamp driver |
| `Arm GPS Approach` | session 19 | the approach modes |
| `Bad Satellite Geometry And RAIM Not Available` | session 19 | approach active only |
| `Bad Satellite Geometry / See EPE on OTH 1 page` | **built here** | section 9 |
| `Check APR ACTV / Annunciator`, `Check APR ARM / Annunciator` | failure system | an overcurrent on the lamp output |
| `Check MSG Annunciator`, `Check WPT Annunciator` | failure system | an overcurrent on the lamp output |
| `Check Real Time Clock` | failure system | a clock fault |
| `Data Base Error: Publ / Data Not Useable, / Service Required` | built (8b) | `KLN89BCore`, a hung boot |
| `Data Base Outdated, …` | **built here** | section 9 |
| `GEN RS-232 Data In Error` | failure system | the sim's data never arrives broken |
| `GPS Course is XXX°` | built (8b) | `data/CourseMessage.ts` |
| `If Required Select OBS` | session 19 | a procedure turn or hold waypoint of an approach |
| `Inside SUA` | **built here** | the core's alert, section 8 |
| `Internal Battery Low: …` | failure system | the battery |
| `Low Bus Voltage / Check Charging System` | built (16) | `data/BusMonitor.ts` |
| `Magnetic Var for Published / Approach Being Used` | session 19 | an active approach waypoint |
| `Magnetic Var Invalid / …` | built (13) | `data/ModeMessages.ts` |
| `Mag Var for Published / VOR Being Used` | built (13) | `data/ModeMessages.ts` |
| `MSG Annunciator Fail`, `WPT Annunciator Fail` | failure system | a failed lamp driver |
| `Nav Data Referenced / To True North` | built (13) | `data/ModeMessages.ts` |
| `Nav Data Referenced To / User-Defined Mag Var` | built (13) | `data/ModeMessages.ts` |
| `NAV Super Flag Failure` | failure system | the output |
| `No GEN RS-232 In Data` | failure system | the sim's data always arrives |
| `No GPS Receiver Data` | failure system | the receiver |
| `OBS Waypoint > 200nm` / `>370 km` | built (13) | `data/ModeMessages.ts` |
| `Other WPTs Deleted` | built (10, 11) | `settings/KLN89BUserFlightplans.ts` |
| `Position of _____ has Changed`, `Positions of Other / WPTs Have Changed` | not possible | the stored plans and the last active waypoint keep no position, so a moved waypoint cannot be found (design of sessions 10 and 11); the KLN 90B has neither |
| `Press ALT To Set Baro` | session 19 | the approach arm mode |
| `Press GPS APR for NAV` | session 19 | the approach modes |
| `RAIM Not Available / APR Mode Inhibited / …` | session 19 | the RAIM prediction |
| `RAIM Not Available / Cross Check Position` | **built here** | section 9 |
| `RAIM Position Error / Cross Check Position` | failure system | a faulty satellite |
| `RCVR HW Error:_____` | failure system | the receiver |
| `Recycle Power to Use / Valid Data Base Data` | **built here** | section 9 |
| `Redundant WPTs In FPL / …` | session 18 | an approach loaded |
| `Timer Expired` | built (15) | `data/CalTimers.ts` |
| `User Data Base Lost` | built (10, 11) | `KLN89BCore`, stored data that does not parse; a battery loss waits for the failure system |
| `User Data Lost` | failure system | the battery |
| `Vnv Alert` | built (14) | `data/VnavAlert.ts` |
| `WPT _____ Deleted` | built (10, 11) | `KLN89BCore`, the boot |

**Appendix C**

| Text | Status | Where or why |
|---|---|---|
| `Active` / `Wpt` | built (8b) | `pages/Oth4Page.tsx` |
| `D Base` / `Expire` | session 18 | an approach selected with an expired data base |
| `D>CRS` / `XXX°` | built (13) | the Direct To page |
| `Dup` / `Ident` | built (4) | `controls/selects/WaypointSelector.tsx` |
| `Fpl Is` / `Full` | built (10, 11) | the FPL pages |
| `Invald` / `Add`, `Invald` / `Del` | session 18 | inside an approach |
| `Invald` / `Ent` | built (2) | the editors, `controls/editors/DateEditor.tsx` and others |
| `No Act` / `Wpt` | built (13) | `KLN89BCore` |
| `No Apr` / `In Fpl` | session 19 | the GPS APR switch |
| `No` / `Intcpt` | session 19 | a DME arc |
| `No` / `Nrst` | built (7a, 7b) | `pages/NearestMenuPage.tsx` |
| `NoSuch` / `Wpt` | built (4) | the ident fields |
| `Remrks` / `Full` | built (5) | `pages/RemarkRows.ts` |
| `Used` / `In Fpl` | built (8b) | `pages/Oth4Page.tsx` |
| `USR DB` / `Full` | built (6) | `data/UserWaypointCreation.ts` |

**In the program, not in the guide** (the trainer program's table, section 8; the maintainer, 2026-12-10: check the
two the trainer can show and build what it shows)

| Text | Status | Where or why |
|---|---|---|
| `Search-the-Sky` / `Acquisition Started` | **trainer check, then built here** | section 14; the KLN 90's guide of ORS 01 (`ORS 01.pdf`, B-2, PDF page 164; found by the maintainer, 2026-12-10) defines it: the receiver cannot find satellites in its normal start-up and falls back to a search of the sky. The KLN 90B's and the KLN 89's guides dropped it, so it may be a carried-over text the newer software never raises; the core's receiver models the fallback (`SearchMode.SkySearch`). Its place in the trainer program's table, beside appendix B's own messages, is evidence that the trainer is the real unit's code ported to Windows (the maintainer's reading) |
| `Outside Auto Magvar` / `Coverage Area` | **trainer check, then built here** | section 14; it may replace session 13's `Magnetic Var Invalid` outside the coverage |
| `Turn Anticipation is` / `disabled for XXXXX` | session 20 | presumably a fly-over waypoint of a SID or STAR; checked then |
| `Using Emergency Battery` | failure system | the power hardware |
| `Dummy` | not a message | the table's first entry |

The table goes into the roadmap's block 17 at the close, and what must outlive the roadmap (the messages that wait for
the failure system, and why the two of a moved waypoint are not possible) into CLAUDE.md.

## 12. Tests

- **What moves and what stays.** Only unit tests can move to the core: the KLN 90B's
  `test/unit/data/navdata/AirspaceAlert.test.ts` and the unit tests of the moved messages move and pass unchanged.
  The KLN 90B's render tests (`test/render/data/navdata/AirspaceAlert.test.ts`, `test/render/data/PersistentMessages.test.ts`
  and the others that boot the unit) stay in `kln90b`: they are the proof that every cut and move changed nothing, and
  they pass unchanged through commits 1 to 4, 9 and 10. The core gets new unit tests of what it now owns.
- **The core:** new cases for the
  flags (a message ends in the tick that finds the aircraft inside or outside, and stays ended), for the buffer
  through `verticalPosition`, and for the moved SUA rules with the KLN 90B's names. The moved RAIM and data base
  messages keep their tests, with a case each that the condition is computed in the tick and `isConditionValid()`
  only answers.
- **The KLN 90B:** its alert and trip-planning tests pass unchanged through the cuts and the moves; #582, #573 and
  #574 add their cases.
- **The KLN 89, render:** SET 7's cells in both states, its steps in feet and in meters, the buffer hidden while
  disabled, both settings kept over a power cycle, and `Storage.test.ts`'s case that the KLN 90B's keys of the same
  aircraft stay untouched. The alert's message lines for each kind of limit, in feet and in meters; the buffer
  stretching the alert and not SUA 1; no alert while disabled, and the open messages gone when it is switched off.
  The four audit messages, each with an input other than the default (a date other than today's, a manual date on
  each side of the effective date, a geometry that fails only the geometry rule).
- **The KLN 89, flight:** a flight into an airspace that sees the alert before the boundary and the inside message
  after it, and neither while above the area.

## 13. Tick cost

**Measured in the sim before the design was approved** (2026-12-10, MSFS 2024 on the maintainer's PC, through the
Coherent GT debugger from the KLN 90B's instrument page): a fresh boundary session per search, and the instrument's
frame gap while the answer arrived; a normal frame was 50 ms. The narrow filter is the KLN 90B's of today (Class B,
C and the restrictive types), the wide one adds Class A, D and E (#582).

| Place, circle | Narrow: gap, answer | Wide: gap, answer |
|---|---|---|
| New York, 5 / 15 / 40 NM | 52 / 72 / 67 ms; 0.5 / 1.8 / 2.4 MB | 53 / 85 / 133 ms; 1.0 / 4.0 / 7.0 MB |
| London, 5 / 15 / 40 NM | 54 / 55 / 82 ms; 0.2 / 0.7 / 3.3 MB | 59 / 67 / 131 ms; 0.6 / 1.7 / 6.3 MB |
| Frankfurt, 5 / 15 / 40 NM | 56 / 109 / 186 ms; 1.4 / 6.2 / 13 MB | 76 / 152 / 297 ms; 2.3 / 10 / 21 MB |
| Chicago, 5 / 15 / 40 NM | 58 / 52 / 58 ms; 0.3 / 0.6 / 0.6 MB | 55 / 70 / 94 ms; 0.9 / 3.0 / 5.2 MB |
| Los Angeles, 5 / 15 / 40 NM | 54 / 53 / 58 ms; 0.2 / 0.9 / 1.3 MB | 60 / 65 / 114 ms; 0.8 / 3.0 / 5.6 MB |

- The stall grows with the answer's size, about 12 ms per MB on that PC. The wide filter about doubles an answer. In
  the US none of what it adds is a TMA or CTA; around London about half of it is.
- **Only a session's first answer is large:** four searches of one session at Frankfurt, 40 NM, wide, each 1.3 NM on
  (10 s at 480 kt), returned nothing and showed no gap. Hence #583's steps (section 7).

**Still measured in the build,** with a throwaway benchmark by the root CLAUDE.md's bar: the JavaScript after an
answer (the SDK's LOD simplification of the boundaries, the grouping, the en-route filter, the checks of every area)
for the largest step of #583 at Frankfurt, and the per-second work of the flags; the #573 fix with it. The results go
into the roadmap's block 17.

## 14. "Left for later" under session 17

- SET 7's alert and buffer kept over a relaunch: user settings (section 8).
- The alert leaves out the en-route blocks and searches the circle of the next 10 minutes with a high cap: the core's
  alert is the KLN 90B's, so it does (section 6).
- The buffer stretches the alert only, not SUA 1 (section 2).
- **The trainer check of the course message at a turn out of a Direct To to a plan waypoint.** An agent checks it on
  the trainer during the build, as the entry asks: whether the unit posts `GPS Course is` at the turn after a Direct
  To to a plan waypoint, which the trainer once did not show at a turn of 117 degrees (the trainer record,
  2026-10-26). The result is a dated block in the trainer record; a difference from `data/CourseMessage.ts` goes to
  the maintainer before anything changes.
- **The same trainer check raises the two program-only messages** (section 11): `Search-the-Sky` / `Acquisition
  Started` (a power-on with the almanac gone, or with the position far from the stored one), and `Outside Auto Magvar`
  / `Coverage Area` (a SET 1 position north of 74° or south of 60°, Auto variation): when each comes, whether it lasts
  or goes once read, and which message the unit lists outside the coverage beside or instead of `Magnetic Var Invalid`.
  The KLN 89 then builds what the trainer shows. A message the trainer does not raise stays unbuilt, with the attempt
  in the audit. A change to session 13's `Magnetic Var Invalid` goes to the maintainer before it is made.

## 15. Left to the builder

- The module and type names in the core, and how the KLN 90B passes its state (an adapter over `navPage` or the maps
  themselves).
- The one rule of section 5's rounding and floor difference, by which both suites stay unchanged.
- The way #573 is fixed, among the issue's suggestions, with its cost measured.
- SET 7's cells and the buffer's range (five digits: at most 99900 ft, and its metric range by the same rule as SET 9's
  `Warn`), from the figures and the trainer report.
- How the flight harness gets a special use airspace into the navdata fakes.
- Where a "Built" row of the audit was in fact not built: such a message is built in this session.
