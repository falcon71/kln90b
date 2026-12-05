# Session 5: the airport pages

The design of block 5 of [the roadmap](../../roadmap.md), brainstormed with the maintainer on 2026-12-05 on the
branch `kln89-session5-airports`. Page numbers are pages of the KLN 89/89B Pilot's Guide. Columns are cells of the
whole screen, 0 to 22; the page area is cells 7 to 22. "The trainer" is the KLN 89 trainer; its dated checks are in
[the trainer record](../../../../docs/kln89-trainer-record.md).

## 1. Intent

The pilot calls up any airport of the database, by its ident or by scanning, and sees it on APT 1 to APT 6 as the
real KLN 89B shows it: its elevation, name, city and state, its position, its airspace, time zone and approaches, its
runways, its frequencies, and the pilot's own remarks, which the unit keeps. An airport found in an untyped ident field
(SET 1, `Ref` of INT 2, `WPT:` of the Initialization page) is approved on its real airport pages instead of the
placeholder of session 4. Later sessions build on these pages: the nearest form of APT 1 and 2 (session 7), the arrow
of the active waypoint and APT 5 as the first page after start-up (session 8), the ACT pages of an airport (session
10), APT 7 and APT 8 (sessions 20 and 18), and the remarks of user waypoints with the OTH 5 list (session 6).

## 2. Goals, non-goals, anti-goals

**Goals**

- APT 1 to APT 6 replace their placeholders, on the base of the VOR, NDB and INT pages (`WaypointPage`): the page
  ident, the scan, the type's state in the volatile memory, the last airport kept over a power cycle, the bearing line.
- The airport scan list is built at every power-on with the others.
- The approval of an airport shows APT 1 to APT 6 for the airport.
- Remarks on APT 6: entered, kept over a power cycle, at most 100 waypoints, in a store that session 6 uses for the
  user waypoints too.
- The moves to the core that these pages need, and one change of the KLN 90B: its remarks keyed by the ICAO (#562).
- Every value with a unit (elevation, runway length, distance) follows SET 8.

**Non-goals**

- **No search by airport name or city** (3-24 to 3-26), as decided in session 4 (CLAUDE.md, "The target"). The name
  and the city are text the cursor skips, although the trainer stops the cursor on them (the trainer record,
  2026-11-29, #546).
- The nearest form of APT 1 and APT 2 (3-46, the rank, the longest runway, the city and state) and the nearest list in
  front of the scan (session 7).
- The arrow of the active waypoint in cell 7 (session 8); the cell is kept blank as on the other waypoint pages.
- APT 5 as the first page after start-up (session 8). APT 7 and APT 8 (sessions 20 and 18), which the page tree does
  not have yet.
- The OTH 5 list of waypoints with remarks and its deletion (session 6). The message-page message for full remarks,
  `All Wpt Remarks Used, Delete on OTH 4 Page` (appendix B), waits for the message page (session 8).
- User airports: the KLN 89 has no user waypoint of airport type (the trainer record, 2026-11-29: an unknown airport
  ident offers no creation; its only user type is USR). The APT pages show no creation choices.

**Anti-goals**

- A KLN 90B text or layout carried over without evidence in the KLN 89 guide, the trainer or a video. The KLN 90B's
  airport pages are ordered and laid out differently (APT 1 to 6 of the two units hold different data).
- Values the sim does not have, invented or filled with a text of our own (section 4).
- A move that changes the KLN 90B's behavior. The one change of the KLN 90B is #562, a commit of its own.

## 3. Evidence

- Guide 3-45 to 3-51 (the six pages, figures 3-136 to 3-149), 3-26 (the abbreviation of names), 2-2 to 2-3 (what the
  data base holds of an airport), appendix B and C (the remarks messages), appendix D (states, provinces, countries).
- The video of a real KLN 89 on its docking station, ACT chapter, 06:50 to 08:35 (the claude-index note `act.md`): APT
  1 to 6 of KOKV through the ACT pages, `APT+5` with three sub-pages of three frequencies, the runway page with one
  runway in rows 2 and 3, `[Remarks]` when empty, the wrap from page 6 to page 1 on a unit without APT 7 and 8.
- The trainer record: the remark character set (2026-10-08, T12; 2026-10-15), the 4-cell airport ident of the approval
  (session 4), the fields that take the cursor (2026-11-29), `WESTCHESTER` / `CO` for KHPN (the city row).
- The sim's navdata, read with the sim debugger on 2026-12-05 (section 4).

The figures give the rows; the exact cells of each field are read from the trainer (section 10).

## 4. What the sim's navdata holds

Read on 2026-12-05 from KLIT, KOSH, KORD, EDDF, KOKV, KJYO and KHPN:

- **Fuel** (`fuel1`, `fuel2`): empty at every airport, as the KLN 90B found. By the maintainer's decision the fuel row
  of APT 3 stays **blank**, which the guide also shows for an airport without fuel. No text of our own.
- **Radar** (`radarCoverage`): unknown everywhere. The `(R)` of APT 3 never shows, by the same rule.
- **Airspace type** (`airspaceType`): 0 everywhere. The environment of APT 3 comes from an airspace search at the
  airport's position instead, as the KLN 90B's APT 1 does (section 5).
- **Approaches**: the full list with names and types (KORD ILS and RNAV, EDDF also GPS and LOC). APT 3's approach row
  is derived from it.
- **Frequencies**: type, frequency and name. No sector, no altitude limit, no part-time flag. APT 5 shows neither the
  sectorized form (figure 3-144), nor `Text Of Freq Use Not Displayed`, nor the `*` of a part-time frequency. The ILS
  frequencies come with type 0 and are not comm frequencies.
- **Name and city** are localization keys, translated by `Utils.Translate`; the city is `city, state`.
- **Private and military**: `airportPrivateType`; a heliport by `airportClass` (the builder checks the SDK's enum).

## 5. Approaches considered

**The pages.** One sensible way, which the maintainer approved: an abstract `AptPage` over the KLN 89's `WaypointPage`
and one class per slot (`Apt1Page` to `Apt6Page`), because the page tree finds a slot by its class, as session 4 did
for the VOR, NDB and INT pages. APT 4 and APT 5 set their number of sub-pages from the airport in the display tick, as
OTH 2 does. Any other structure would leave the KLN 90B's structure without a reason.

**The moves to the core** (the maintainer, 2026-12-05). The airspace search is pulled forward from session 7, so that
APT 3 is complete in the session that builds it (option 1 of two; the other left the environment blank until session
7). Each move is a commit of its own that changes no behavior, its tests move with it, and the KLN 90B's tests pass
unchanged:

1. `NearestUtils.ts`, `AirspaceAreas.ts` and `BoundaryUtils.ts` (`kln90b/src/data/navdata/`), for
   `getAirspacesAt`. Their imports are SDK and core only, so they move as they are.
2. `TimezoneService.ts` (`kln90b/src/services/`), the call `GET_TIMEZONE_INFO`.
3. `AirportNameFormatter.ts` (`kln90b/src/data/`): first a cut in `kln90b` that makes the name's length a parameter,
   then the move. The KLN 89 guide has the same abbreviation rules (3-26).
4. `Frequencies.ts` (`kln90b/src/data/navdata/`): the format of a frequency and the AFIS rule (#481).
5. The runway surface and lighting texts (`getKLNSurfaceString`, `getKLNLightingString` in
   `kln90b/src/pages/right/Apt3ListPage.tsx`): first a cut into a file of their own in `kln90b`, then the move.
6. `RemarksManager.ts` (section 8), after #562.

**The remarks store.** Two ways were considered: a copy of the KLN 90B's `RemarksManager` in `kln89`, or the class
moved to the core with the line length and the settings passed in. The maintainer chose the move: the two units keep
remarks alike, and the line length is a parameter. Before the move, the KLN 90B keys its remarks by the ICAO instead of
the ident (#562), so that a user waypoint and an airport of the same ident do not share a remark.

## 6. The pages

Every page: row 0 has cell 7 blank (the arrow of session 8) and the airport ident in cells 8 to 11, the page ident
(`AirportSelector`, four cells; the trainer, session 4). The page ident, the fill-in, the scan, the approval look and
the state work as on the VOR page (`WaypointPage`, session 4). Without an airport (the list has not answered, or a
typed ident has no match) the ident shows what was typed. The trainer (2026-12-05) shows dashes on APT 1 to 3 and
`No Matching` (cells 9 to 19) / `Waypoint` (cells 10 to 17) on rows 1 and 2 of APT 4, 5 and 6, whose page id then has
no `+`; the dashes are given under each page. A turn of the inner knob away from such an ident shows the airport the
page had before.

The state is `memory.aptPage` (`WaypointPageState`), the last airport `lastApt` (a V2 ICAO, `SavedWaypoint`), the
bearing line's choice `memory.bearingTo.apt`.

**APT 1** (3-45, figures 3-136, 3-137).

```
| KLIT      260ft|  the elevation right aligned to cell 22, 10 ft (or 1 m by SET 8) steps
|ADAMS           |  the name, abbreviated by the rules of 3-26 to 14 cells, 7 to 20
|LITTLE ROCK     |  the city: the part of the sim's city before ", ", 14 cells, 7 to 20
|AR    MILITARY  |  the state, province or country (appendix D) from 7; HELIPORT, MILITARY or PRIVATE from 13
```

- The name: `AirportNameFormatter` with 14 cells; the city cut to 14 cells (the trainer 2026-12-05: `CHICAGO-O HARE`,
  `WISCONSIN RAPD`, `IRON MT-KINGSF`; the dashes cover 7 to 20).
- Dashes without an airport (the trainer): `-----ft` in 16 to 22 of row 0, 14 dashes (7 to 20) on rows 1 and 2, and
  `---` (7 to 9) and `--------` (13 to 20) on row 3.
- Row 3: `getRegionOrCountry` of the core with the KLN 89's own regions (`Countries.ts`, `MCD`). One of the three
  words when it applies; if more than one applies, HELIPORT before MILITARY before PRIVATE (a call).
- Cursor stops: the ident cells only.

**APT 2** (3-46, figure 3-139).

```
| KLIT           |
|   N 34°43.74'  |  latitude, as VOR 1
|   W 92°13.47'  |  longitude, as VOR 1
|>103°To 14.5nm  |  BearingField, To/Fr by CLR
```

Dashes without an airport (the trainer): `   - --°--.--'` and `   ----°--.--'` (cells 10 to 20; the latitude's
hemisphere cell 10 is a dash, cell 11 blank), and `>---°To ----nm` on row 3.

Cursor stops: the ident cells, then the bearing field.

**APT 3** (3-47 to 3-48, figure 3-141; the video at 07:20).

```
| KLIT       CL C|  the environment right aligned
|UTC-06(-05DT)   |  the zone: standard time, daylight time in parentheses
|                |  fuel: always blank (section 4)
|ILS      GPS    |  approaches 7 to 13; GPS 16 to 18; (R) never (section 4), its cells 20 to 22 stay blank
```

The trainer (2026-12-05): `ILS      GPS (R)` at KMSN, `NP APR       (R)` at KVOK: GPS keeps 16 to 18 also when `(R)`
follows or GPS is absent. Dashes without an airport: `----` in 19 to 22 of row 0, `UTC---(---DT)`, 16 dashes on row 2,
and `-------  --- ---` on row 3.

- **Environment:** the strongest of the airspaces at the airport's position from `NearestUtils.getAirspacesAt`, as
  the KLN 90B's `AirportCoordOrNearestView.formatAirportType` does: `CL B` before `CL C` before `TMA` before `CTA`,
  CTA and TMA by the boundary's name. `TRSA` only if the SDK's boundary types have one (the builder checks); else never.
  Blank until the search has answered, and blank when it finds none.
- **Zone:** two calls of `TimezoneService`: now (the unit's clock) and the longest day of the airport's hemisphere,
  as the KLN 90B's APT 2 does. The standard offset is the offset now, less an hour when daylight time is active now; the
  part in parentheses shows only when the longest day has daylight time. Whole hours, signed, two digits; a zone of
  half an hour is cut to the whole hour as on the KLN 90B (a call: the figure has room for whole hours only). Blank
  until both answers have come.
- **Approaches** (left, from the sim's list): `ILS` if any ILS approach; `MLS` never (the sim has none); otherwise `NP
  APR` if any other approach; otherwise `NO APR`. `GPS` on the right if any approach is of the GPS or RNAV type (a
  call: the data base of a real unit lists the GPS overlays and the RNAV (GPS) approaches as GPS approaches). LOC, LDA,
  SDF and back course approaches count as non-precision. Shown on every approval level: it is what the data base
  holds, not what the unit may fly.
- Cursor stops: the ident cells.

**APT 4** (3-48 to 3-49, figure 3-142; the video at 07:28).

```
| KLIT    04R/22L|  the first runway's designation in 16 to 22
| 7200ft  HRD L  |  length right aligned to cell 11, ft 12 to 13; surface 16 to 18; lighting 20 to 22
|         04L/22R|  the second runway
| 7173ft  HRD L  |
```

- Longest first, two per sub-page; the page id reads `APT+4` when there is more than one sub-page, `APT 4` with one
  (a single runway leaves rows 2 and 3 blank). A new airport starts at the first sub-page. **How many runways:** the
  guide (3-48) says up to five, but the trainer (2026-12-05) lists all seven of KORD on four sub-pages. **All runways
  are listed** (the maintainer, 2026-12-05: the trainer wins; the KLN 90B follows, #566).
- Designation: the two ends joined by `/`, a one-digit number padded with a blank (`14 /32` in the video, `04R/22L` in
  the figure: the KLN 90B's `getOneWayRunways` with each end padded to three cells). **A runway numbered by true heading** (3-48)
  has the small `t` (`small-t`, docs/font.md) in place of the `/`. The sim has no flag for it (read 2026-12-05: BGTL
  `8-26` at 84.9° true, CYRB `17-35` at 166.7° true, KORD `4-22` at 39.5°); its runway records give the true
  direction. A call of the maintainer, 2026-12-05: a runway is marked true when its number fits the true direction
  within 10° and does not fit the magnetic direction by the unit's variation model at the runway; a runway that fits
  both is a normal runway. The rule lives in the core (`RunwayTexts.ts`). The KLN 90B does not mark such runways: its guide says nothing of them (the maintainer, 2026-12-05, #568 not planned).
- Length in feet or meters by SET 8; surface `HRD TRF GRV SND DRT SNW ICE SHL MAT` and lighting `L LPC LPT` by the
  moved texts; a surface the guide has no word for (water, unknown) is blank.
- No runway: `*No Runway Data` in row 1 (the row is a call; the guide names only the text).
- Cursor stops: the ident cells. The inner knob walks the sub-pages, as on OTH 2.

**APT 5** (3-49 to 3-50, figure 3-143; the video at 07:40 to 08:10).

```
| KLIT           |
|ATIS   125.65   |  the type in 7 to 10, the frequency in 14 to 19
|PTAX   118.95   |
|GRND   121.90   |
```

- Three frequencies per sub-page, `APT+5` with more than one, `APT 5` with one; a new airport starts at the first.
- The trainer (2026-12-05) also shows a part-time `*` in cell 11 (`ATIS*  124.65`), and a frequency with a sector or
  use text on two rows (the text on the next row; `Text of Freq Use` / `Not Displayed` where it is too long), a pair
  never split over two sub-pages. The sim has neither part-time nor sector data, so neither is shown (a call).
- Types: the KLN 90B's mapping of the sim's types (`Apt4Page.freqTypeString`), with `RDO` for the sim's FSS type and
  `AFIS` by #481, written as the KLN 89's four-letter words of 3-49 (`TWR`, `CLR`, `APR`, `DEP`, `CTR` padded).
  Type 0 (the ILS frequencies) is left out. The order is the sim's (a call).
- Frequencies by `formatFrequency`: HF in kHz, VHF in MHz with two decimals.
- An airport without comm frequencies shows blank rows 1 to 3 (a call: the guide says nothing).
- Cursor stops: the ident cells.

**APT 6** (3-50 to 3-51, figures 3-145 to 3-149; section 8 for the editing).

```
| KLIT           |
|  [Remarks]     |  when the airport has none: cells 9 to 17
|                |
|                |
```

- With a remark: rows 1 to 3 show its three lines from cell 7. **Line length:** the guide (3-50) says 14 characters,
  the trainer (2026-12-05) edits and shows 16 (cells 7 to 22). **16** (the maintainer, 2026-12-05: the trainer
  wins). The KLN 90B keeps its 11, which its own screen and guide (KLN 90B 3-47) give.
- Cursor stops: the ident cells, then each remark line as one field (figure 3-146: the cursor fills row 1), all three
  lines also while `[Remarks]` shows (the trainer 2026-12-05: CRSR lands on the first ident cell, also with a remark;
  the outer knob stops at line 3). The trainer underlines the whole row, 7 to 22.

**What follows the ident in other pages.** Each page shows the same airport, as the VOR pages do: the inner knob walks
APT 1, 2, 3, 4 (its sub-pages), 5 (its sub-pages), 6 and wraps to APT 1, as a unit without APT 7 and 8 does (the
video, 08:35). The page tree has only APT 1 to 6 (`PageTrees.ts`, `range(1, 6, 5)`) whatever the approval level;
sessions 18 and 20 add APT 8 and APT 7 for a unit approved for approaches, and this session adds no slot.

## 6a. Heliports

The KLN 90B leaves heliports out where it chooses airports by itself: its nearest lists filter by the airport class,
which drops an airport without a runway (`NearestList.ts`, `NearestAirportFinder.ts`, "This filters out helipads").
The KLN 89 behaves differently: its data base holds heliports, and APT 1 says so with `HELIPORT` on row 3 (3-45, 3-46).
The maintainer, 2026-12-05: keep this difference in mind.

- In this session a heliport is an airport like any other: it is in the airport scan list, found by its ident, shown
  on APT 1 to 6 with `HELIPORT` on APT 1, and APT 4 shows `*No Runway Data` when the sim lists no runway. The builder
  checks that the core's airport scan list does not drop heliports (it has no class filter today), and how the sim
  marks one (`airportClass` or no runway).
- The reference airport of the Initialization page (`ReferenceAirport.ts`, session 2) has no class filter either, so
  it may name a heliport. Whether the real unit does is unknown; it stays as built.
- **Session 7 decides** whether the KLN 89's nearest airports (3-28, SET 6 with its runway length and surface) include
  heliports, instead of copying the KLN 90B's class filter. The close of this session enters this in the roadmap's
  "Left for later" under session 7, and in CLAUDE.md beside the other differences from the KLN 90B.

## 7. The scan list and the approval

- `SCANLIST_TYPES` in `KLN89BCore.ts` gains the airport list. The scan and the prefix scan work as on the VOR pages.
- **Tick cost:** measure the airport list as session 4 measured the others (a throwaway benchmark over a memory
  database with as many airports as the sim, about 40 000), against the bar of the root CLAUDE.md.
- `WaypointConfirmPage.viewsOf` gives an airport its six pages (each with the constructor `(props, approval = null)`),
  in place of `placeholderClass('APT', 1)`. The approval then works for airports as for VORs: the inner knob walks the
  six pages, CRSR leaves the unit on the page shown. The USR placeholder stays (session 6).
- **In the approval, APT 4 and APT 5 show their first sub-page,** and the inner knob steps to the next page, not
  through the sub-pages (a call: `WaypointConfirmPage` walks a fixed list of views; a source that shows the sub-pages
  in the approval would turn it into a walk like `PageTreeController`'s). CRSR on APT 4 or 5 leaves the unit on its
  first sub-page.

## 8. Remarks

**The store (core).** `RemarksManager` moves to `klncore/src/settings/` after two steps in `kln90b`:

1. **#562, `fixes #562`:** the KLN 90B keys a remark by the waypoint's ICAO. A slot holds the V2 ICAO string (19
   characters, a fixed length) followed by the three lines. A new setting of `KLN90BUserRemarkSettings`, as
   `userDataFormat` does for the waypoints and plans, names the slots' format: default 0 (the ident format: the ident
   padded to 4, then 3 × 11), 2 (the V2 ICAO). At the load, slots of format 0 are read as before and each ident is
   looked up through the facility loader: the remark goes to the **first match**, a user airport or a database airport
   (the maintainer, 2026-12-05: a user airport and a database airport of one ident that both carry remarks is too
   unlikely to handle). This makes the first load of old data asynchronous; a remark whose ident finds no airport is
   kept under the database airport's ICAO (type `A`, no region), so that nothing is lost. The slots are then written
   again and the format set to 2. The battery wipe (#461, `UserMemory.wipeStorage`) keeps that setting, as it keeps
   `userDataFormat`. The KLN 90B's APT 5 and OTH 4 pass the ICAO; OTH 4 still lists and sorts by ident. The wiki's note
   on persisted data names the new setting.
   **A remark whose waypoint no longer exists** (a deleted user waypoint, a database airport gone after an update)
   stays, as today: #563 holds the question open (the maintainer, 2026-12-05). Neither #562 nor this session changes
   it.
2. **The cut:** `RemarksManager` takes the settings manager of its slots, the number of slots and the line length
   from the unit, instead of `KLN90BUserRemarkSettings` and `KLN90BUserSettings`. Then the move, with
   `RemarksManager.test.ts`.

**The KLN 89's store.** 100 slots, lines of 16 characters (the trainer; the guide's 3-50 says 14), under `KLN89B.` keys (CLAUDE.md, "Storage"), in its
own settings class beside `KLN89BUserSettings`, with the format setting at 2 from the start. Remarks of format 0 never
exist for the KLN 89. `Storage.test.ts` gains the case that the KLN 90B's remark slots stay untouched. The services bag
gets `remarks`.

**The editing** (3-51; the trainer 2026-10-08 T12, 2026-10-15). A remark line is one field of 16 cells:

- The cursor on a line fills the whole line (figure 3-146). The inner knob changes the character under the cursor
  cell, the outer knob moves between the cells (an open edit stops at its first and last cell, as every editor of the
  KLN 89 does), ENT approves the line and moves the cursor to the next line (figure 3-148); on line 3 the cursor stays on line 3
  (the trainer 2026-12-05). CLR closes the edit with the old line, CRSR ends the entry with the old line.
- The character set: `A` to `Z`, `0` to `9`, `-`, blank, in that order, wrapping (the trainer: Z, 0 to 9, -, blank,
  A). The first clockwise click on a line, empty or with text, clears it to `A` followed by blanks; the first
  counter-clockwise click clears it to `-` followed by blanks (the trainer 2026-12-05: as if stepped from a blank).
- `keyboard(key)`: a letter, a digit, minus, and the space bar type into the cell and move to the next cell. The space
  bar is not yet a key of keyboard mode: `KLN89BCore` maps it to `EVT_KEY` with a blank (a call; the KLN 90B's remark
  editor takes a blank from its keyboard as well).
- An approved line is stored at once. **A remark whose three lines are blank:** the trainer (2026-12-05) does not
  delete it: APT 6 shows three blank lines without `[Remarks]`, and OTH 5 still lists the airport until it is deleted
  there. **Kept, as the trainer does** (the maintainer, 2026-12-05): a remark cleared to blank lines stays stored, keeps its
  slot and stays on OTH 5; only the list's deletion removes it. The core's store does so for both units (#567).
- **Full:** a new waypoint's remark when 100 are stored is refused: the line returns to blank and the scratchpad shows
  `Remrks` / `Full` (appendix C). The message page's `All Wpt Remarks Used` comes with session 8.
- The ident cells stay a cursor stop while a remark exists; changing the airport with the cursor on a remark line is
  the builder's to settle by the pattern of the other pages (the cursor stays on the field). While a line is open,
  the outer knob at the line's first cell stays there: the ident is reached only after ENT, CLR or CRSR (the trainer
  2026-12-05).

## 9. State, settings, storage

- Volatile memory: `aptPage` (a `WaypointPageState`) and `bearingTo.apt`, reset at a power-on as the others are.
- User settings: `lastApt` (V2 ICAO), and the remark slots with their format setting (section 8).
- The services bag: `remarks`, and the moved `NearestUtils` for the airspace search (or a narrower service of it; the
  builder chooses).

## 10. Tests and the trainer

- Render tests per page against `testDatabase()` of the harness, extended with airports that have runways (one, two,
  seven, none), frequencies (none, three, seven, an HF one, an AFIS one), approaches (ILS, only RNAV, only VOR, none),
  a military and a private airport, and a sub-page change by the inner knob. The fakes answer `GET_TIMEZONE_INFO`
  and the boundary search, so APT 3 is tested with and without daylight time and with each environment.
- Unit tests of the moved files move with them; the KLN 90B's tests pass unchanged (#562 has its own tests in
  `kln90b`: a format 0 slot read and rewritten as format 2, the user airport and the database airport of one ident
  told apart, the wipe keeping the format).
- Remarks: entry by knob and by keyboard, ENT to the next line, the full case, a power cycle keeps them, and the
  KLN 90B's keys untouched.
- The approval of an airport on SET 1 and `Ref` of INT 2 shows APT 1, the inner knob walks the six pages.
- **A trainer check is needed** for the cells of each field: the figures give the rows, not the columns, and the
  video's camera crops. One agent run reads APT 1 to APT 6 of two demo airports (one with several runways and
  frequencies, e.g. KMSN, one small field), the dashes of APT 1 to 6 for an ident without a match, `*No Runway Data`
  if an airport without runways exists, and the remark editor's first counter-clockwise click. It adds a dated block
  to the trainer record. The design's cells are corrected from it.

## 11. Calls without a source

Written down so that a later source can overturn them:

- HELIPORT before MILITARY before PRIVATE when more than one applies.
- A half-hour zone cut to the whole hour on APT 3.
- `GPS` on APT 3 for GPS and RNAV approaches; LOC, LDA, SDF count as non-precision.
- `*No Runway Data` in row 1.
- APT 5: the sim's order of the frequencies; an airport without comm frequencies shows blank rows.
- The space bar types a blank in keyboard mode.
- The approval of an airport walks the six pages, not the sub-pages of APT 4 and 5.
- Fuel and `(R)` never shown (the sim lacks the data).
- A runway is numbered by true heading when its number fits the true direction within 10° and not the magnetic one.

Calls of the build (added at the close of the session, 2026-12-05):

- APT 1: the elevation's dashes in meters are `-----m`, right aligned to cell 22 (the trainer showed only `-----ft`).
- APT 3: a TMA and a CTA are told by their name before their class, as the KLN 90B's APT 1 does; visual approaches and
  approaches of an unknown type count as none; a zone the sim never answers leaves row 1 blank.
- APT 4, 5 and 6 show `No Matching` / `Waypoint` also before the airport list has answered, not only for an ident
  without a match.
- APT 5: an HF frequency starts at cell 14 and is not right aligned; a frequency of a type the guide has no word for
  shows four blank cells.
- APT 6: after `Remrks` / `Full` the cursor stays on the line; a late answer of a click or a scan step that changes
  the airport drops an open line unsaved; ENT on an untouched blank line of an airport without a remark stores a
  remark of blank lines.

## 12. Left to the builder

The plan's order within the rules above (the KLN 90B change and the moves first), the names of new classes, the
dashes per field without an airport, the services bag's shape for the airspace search, the test airports, and
whatever the trainer check corrects in the cells.
