# Session 7a of the KLN 89: the NRST menu, the nearest waypoint lists and SET 6

Written on 2026-12-06 on the branch `kln89-session7a-nearest`, from the brainstorming with the maintainer and the
trainer check of the same day ([docs/kln89-trainer-record.md](../../../../docs/kln89-trainer-record.md), the block of
2026-12-06, with its full report in `docs/kln89-trainer-data/2026-12-06/report-nearest.md`). Page numbers are pages of
the *KLN 89/89B Pilot's Guide*.

## 1. Intent

The pilot presses NRST and ENT and sees the nearest airport (3-26, 3-27): the emergency function of the unit. Behind
the NRST button lie the nine nearest airports, VORs, NDBs, intersections and user waypoints, each list in front of its
type's scan list (3-27), with the rank on every page, the nearest-page layouts of APT 1, APT 2, VOR 1 and NDB 1, the
continuous nearest airport (3-29) and SET 6, the criteria of the nearest airports (3-28).

**Session 7 is split** into 7a (this design) and 7b (SUA 1 and 2 with the jump to APT 5, the FSS page and the CTR page).
The split is the maintainer's exception for this session only (2026-12-06), not a rule for later sessions. 7a holds
everything the block's "Done when" needs but the last three entries of the menu leading to their pages.

## 2. Goals, non-goals, anti-goals

**Goals**

- The NRST menu, and ENT on `APT?`, `VOR?`, `NDB?`, `INT?` and `USR?` showing page 1 of the type at rank 1, or
  `No Nrst`.
- One nearest list per type: the nine nearest within 200 NM, recomputed about every 16 s, the airports by the SET 6
  criteria.
- The nearest list in front of each scan list: the scan reaches it counter-clockwise from the first entry of the list
  and leaves it clockwise past its last rank.
- The rank in cell 14, flashing, on every page of a type that shows a waypoint of its nearest list; the nearest layouts
  of APT 1, APT 2, VOR 1 and NDB 1.
- The continuous nearest airport: the cursor parked on rank 1 of APT 1 or APT 2.
- SET 6 with its two fields, in the units of SET 8.
- The core's `NearestList` shared by both units, the KLN 90B unchanged in behavior.
- The entries of "Left for later" for session 7: the scan into the nearest list, the heliports in the nearest
  airports, the KLN 89's unused VOR sessions of `NearestUtils`.

**Non-goals**

- SUA 1 and 2, FSS, CTR (session 7b). `SUA?`, `FSS?` and `CTR?` lead to placeholder pages that name session 7b.
- The mode field as a cursor stop left of `APT?` on the menu (session 13, like the other pages).
- The arrow of the active waypoint (session 8).
- Any change to the APT scan list: heliports stay in it (the maintainer, 2026-12-06).

**Anti-goals**

- A nearest page that changes its waypoint by itself while the cursor is not parked on rank 1: in an emergency the
  pilot looks up the airport's other pages, and the page must not move under them (3-29).
- A heliport among the nearest airports: confusing to a fixed-wing pilot (the maintainer, 2026-12-06).
- A KLN 90B behavior changed by the move.
- A nearest search in a display tick, or a tick that waits for one.

## 3. Evidence

- **The guide:** 3-26 to 3-29 (the menu, the two lists, the rank, the layouts, SET 6, continuous nearest), 3-45 to 3-47
  (APT 1 and APT 2 nearest), 3-49 to 3-51 (VOR 1 and NDB 1 nearest).
- **The trainer, 2026-12-06** (the record's block of that day), which settled what the guide leaves open: the menu's
  cells, cursor and keys; `No Nrst`; the rank on every page; INT 1 and USR 1 unchanged but for the rank; the rank as a
  cursor stop only on APT 1 and APT 2 at rank 1; the plain page once the waypoint leaves the nine; continuous nearest
  working; a new list about every 16 s (medium); SET 6's cells, steps, ranges, units and its immediate effect; the user
  waypoint list cut at 200 NM (medium).
- **The trainer, earlier:** the scan into the nearest list from rank 9 down to rank 1, out clockwise from rank 9 (the
  session 4 block of 2026-12-05; the user waypoints in the session 6 block); NRST APT within 200 NM (#207, 2026-10-07);
  continuous nearest (#268, 2026-10-07); a page parked on a nearest rank comes back plain after a power cycle (2026-10-24,
  round 2 of the kept data).
- **What could not be seen:** no heliport exists in the demo database; the factory values of SET 6; the exact period.

## 4. The decisions of the maintainer

- Split session 7 into 7a and 7b, as an exception for this session only.
- Move the KLN 90B's `NearestList` to the core (approach 1 below).
- Heliports are left out of the nearest airports. They stay in the APT scan list for now.

## 5. Approaches considered

1. **Move `NearestList.ts` to the core** with two cuts first: a position function instead of `Sensors`, and the SET 6
   settings in the core's settings type. The abstract list and the APT, VOR and NDB lists are shared; the KLN 89 adds
   its INT and USR lists. The fixes the KLN 90B earned (#95, #424, #270) hold in both units; the cost is a cut and a
   move in the KLN 90B whose tests pass unchanged. **Chosen** by the maintainer.
2. *A copy in `kln89`, changed.* Faster and leaves the KLN 90B alone, but the search, the diff and the sort live twice
   and a fix must be carried by hand. Rejected.
3. *Ranking the scan lists without the sim's nearest sessions.* Far too expensive per tick. Dropped.

## 6. The core: cut and move

**Commit 1, a cut in `kln90b` (no behavior change).** `NearestList` takes, instead of `Sensors`, a position function
`() => GeoPointReadOnly` (the pattern of `KLNMagvar`), and instead of `KLN90BUserSettings` the SDK's
`UserSettingManager` of the core's settings type. `CoreUserSettingsTypes` gains `nearestAptSurface: boolean` and
`nearestAptMinRunwayLength: number` (feet), each documented with "(NearestList)". `SURFACE_HRD` and `SURFACE_HRD_SFT`
move with it (the KLN 90B's settings file and SET 3 import them from the core then). `Nearestlists` (the KLN 90B's
assembly of its three lists) stays in the KLN 90B, or is cut out into a file of its own there, whichever keeps the move
clean. `NearestAirportFinder` imports `HARD_SURFACE_MASK` from the new place.

**Commit 2, the move.** `NearestList.ts` to `klncore/src/data/navdata/NearestList.ts`, with `NearestWpt`,
`unpackFacility`, `isNearestWpt`, `HARD_SURFACE_MASK` and the abstract list with its APT, VOR and NDB lists. The unit
test `NearestListSurfaces.test.ts` moves to the core if it tests the list alone; tests that boot the KLN 90B stay.

**Commit 3 or later, additive core changes the KLN 89 needs, each without a KLN 90B behavior change.** The KLN 90B
passes the values that keep its behavior:

- **The period** of the search, a constructor parameter: the KLN 90B 10 s, the KLN 89 16 s (the trainer, medium).
- **The first search:** the KLN 90B's first search comes after one period; the KLN 89's at the first calculation tick
  once the session exists, so that NRST and ENT right after a power-on with a fix find the nearest airport. A
  parameter (an option that names the behavior, never the unit). (Corrected during the build: the option was dropped
  in a fix round. The KLN 89 calls `requestSearch()` at every power-on (`KLN89BCore`), which gives the first search at
  the first calculation tick once the session exists, so the option had no user left.)
- **`requestSearch()`**: the next calculation tick searches, whatever the timer. The KLN 89's SET 6 calls it after a
  change of the filters (the trainer: the list follows at once), and the KLN 89's power-on for the first search. The
  KLN 90B does not call it.
- **The order between two searches** (added during the build): the option `resortEachTick`. True, the default and the
  KLN 90B's, re-sorts the list by distance at every calculation tick as before; false, the KLN 89's, refreshes bearing
  and distance at every tick and keeps the order, which only a search sets (the KLN 89 trainer, 2026-12-06: the rank of
  a waypoint jumped 1, 3, 5, 7 at the pace of the search, the parked page switching about 16 s apart).
- **The airport filter keeps the class mask.** An airport without runways passes the sim's extended filter (the sim
  developers' rule, quoted in the core's `MemoryFacilityClient`): the criteria alone do not drop a heliport, the class
  mask of `setAirportFilter` does, as on the KLN 90B (#57). The KLN 89 keeps the KLN 90B's mask (hard surface, or hard
  and soft surface by SET 6), so no heliport is a nearest airport; a test holds it. (Corrected while writing the plan:
  this design first had the criteria drop heliports.)
- **The length the filter uses** comes from a method of the airport list that reads the setting; the KLN 89 overrides
  it with the length SET 6 shows (section 8.8). The KLN 90B's stays the setting.
- **The search size and a filter of the results:** a method for the number of results asked of the session (nine by
  default) and one that drops a result before its facility is loaded (none by default), for the KLN 89's INT list
  (section 7).

`NearestUtils`: the KLN 89 does not open the two VOR sessions. `NearestUtils.init` takes an option that names the
behavior (for example `{vorSearches: false}`), the KLN 90B's default keeping both; the KLN 89's `NearestVor` stays its
reference VOR search. This closes the entry of "Left for later".

## 7. The KLN 89's lists

`kln89/src/data/navdata/NearestLists.ts` (the name is the builder's) assembles five lists over the core's abstract
`NearestList`, with the position `() => gps.coords`, the period 16 s and the first search at once (corrected during the
build: by a request at every power-on, section 6; and with `resortEachTick` false):

- **APT:** the core's airport list with the SET 6 filters (section 9). No user airports exist on the KLN 89.
- **VOR:** the core's VOR list, every class (3-49 says nothing of a class; the KLN 90B's #204).
- **NDB:** the core's NDB list.
- **INT:** a subclass in `kln89` over `FacilitySearchType.Intersection`, which leaves out the coded terminal points the
  INT pages do not show (`isCodedTerminalIntersection`; the trainer: NRST INT skips them, 2026-11-28), see below.
- **USR:** a subclass in `kln89` over `FacilitySearchType.User`, whose session searches only the repository of user
  waypoints (the KLN 89's user waypoints live nowhere else); region `USER_WAYPOINT` only, as the USR pages count them
  (the entries of "Left for later" under sessions 8 and 10 about temporary waypoints apply here as well).

**The facility loader** opens repository-merged nearest sessions only for airports, VORs and NDBs today
(`KLNFacilityLoader.startRepoNearestSearchSession` throws for the other types). This session adds, in the core and in a
commit of its own with core tests, and without a change for the types the KLN 90B uses:

- `Intersection`: the sim's session merged with the repository, as the other types (the KLN 89 has no user
  intersections, so the repository adds nothing there; the merge keeps the loader uniform).
- `User`: the repository's session alone (`KLNNearestRepoFacilitySearchSession`).

**The INT list asks for more than nine.** The trainer keeps named terminal fixes in NRST INT (HAMTN, 2026-11-28) and
drops only the coded ones, so the sim's terminal filter cannot be used: the list filters coded points out after the
search, and the search asks for enough entries (the builder picks the number, for example 30) that nine remain near a
large airport. The tick cost (section 10) is measured with that number.

All five: 200 NM (#207; the trainer for USR), nine entries, sorted by distance from the present position, bearing and
distance refreshed every calculation tick, a new search every 16 s. They run in `InputsTick` after the receiver and
`KLNMagvar`, from the power-on, like the KLN 90B's lists in its calculation tick. They join `PageProps` as
`nearestLists` (or one field per list). (Corrected during the build: the order is set by a search only, not at every
tick, see `resortEachTick` in section 6; and the lists are calculation tickables of their own right after
`InputsTick`, followed by `NearestStateTick`, which clears the nearest state of a type whose waypoint left its list,
section 8.3.)

**Without a fix** the lists search around the receiver's position (`gps.coords`, the last known position), as every
look-up of the unit does (a call of session 4).

## 8. The pages

### 8.1 The NRST menu (3-26; the trainer 2026-12-06)

A page of the page area, pushed on the page stack (like the approval), not a full-screen page:

```
row 0 |   NEAREST      |   cells 10-16
row 1 |APT? VOR? NDB?  |   7-10, 12-15, 17-20
row 2 |INT? USR? SUA?  |
row 3 |FSS? CTR?       |
```

- The page id is `*CRSR*` (the cursor is on from the start), no page bar, the `Ent` prompt flashes.
- The cursor starts on `APT?` every time. It covers the four cells of a choice and has the look of a data field (the
  text goes dark on the dark tick, the underline stays; `FieldLook`).
- The outer knob moves the cursor in reading order and stops at `CTR?`; counter-clockwise it stops at `APT?` until the
  mode field exists (session 13).
- The inner knob, pushed or pulled, and CRSR do nothing; the page consumes them, so that `MainPage` does not pop it and
  dispatch them again.
- CLR, or NRST again, pops the menu: the page before shows with its cursor off.
- ENT on a waypoint type: when the type's list is empty, `No Nrst` (8.2); otherwise the menu goes, and the unit shows
  page 1 of the type with the list's rank 1 as a nearest waypoint (8.3), the cursor off, whatever page of the type was
  shown last.
- ENT on `SUA?`, `FSS?` or `CTR?` shows a placeholder page that names session 7b (`placeholderPage`), pushed or in the
  menu's place, the builder's call; CLR returns from it.
- NRST shows the menu over any page of the frame: a page of the tree, or a page pushed over it. A cursor that was on in
  the page below is turned off as by CRSR, which cancels an entry in progress. During the start-up pages (the overlay
  stack) NRST does nothing.

### 8.2 `No Nrst`

The scratchpad message `No` / `Nrst` (the status column's existing message, five seconds by 3-11; the trainer measured
about 5.5 s, within the reading of the display tick; the existing `SCRATCHPAD_TICKS` stays). The menu stays with the
cursor on the choice; the keys go on working. A list counts as empty also before its first search has answered.

### 8.3 The nearest state of a waypoint type

`WaypointPageState` gains a flag `nearest: boolean` (false on a fresh state and after a power-on). It is true when the
waypoint was reached through the nearest list: by the menu, by the scan into the list, or by the continuous nearest.
Every other way to a waypoint (a click on an ident cell, a prefix scan, a scan out of the list, the approval, a
creation, the restore at the boot) clears it. A power cycle brings the type back plain on the same waypoint (the
trainer, round 2): the flag is not saved, the last waypoint is saved as today.

The rank is not stored: each display tick looks the waypoint up in the type's list by its ICAO. While it is found, its
1-based position is the rank. When the flag is true and the waypoint is not found (it left the nine, or the list is
empty), the flag clears and the page becomes the plain page (the trainer: KOSH at about 25 NM). It does not come back
when the waypoint re-enters the list (the builder's call, no source; it matches "won't be in the list at all" of 3-29).
(Added during the build: `NearestStateTick`, a calculation tickable after the lists, does the same for every type
whatever page shows, so that a waypoint that leaves the list and comes back while another page shows comes back plain.)

### 8.4 The rank and the layouts

- **The rank** stands in cell 14 of row 0 (between the ident and the right part of the row), one digit, flashing on the
  dark tick, on every page of the type: APT 1 to 6, VOR 1 and 2, NDB 1 and 2, INT 1 and 2, USR 1 to 3, and on the
  placeholder-free pages only (APT 7 and 8 do not exist yet). A page whose row 0 has something in cell 14 today hides
  it while the rank shows (the screen's "nothing covers" rule); the builder checks each page's row 0 against cell 14.
- **APT 1 nearest** (3-45, figure 3-138; the trainer): row 0 ident, rank, elevation; row 1 the name; row 2 the length,
  surface and lighting of the longest runway, as APT 4 writes a runway (`RunwayTexts`, the unit's own runway row);
  row 3 the bearing line (`BearingField`, CLR toggles To and Fr).
- **APT 2 nearest** (3-46, figure 3-140): row 0 ident and rank; row 1 the city; row 2 the state or country and
  `HELIPORT`, `MILITARY` or `PRIVATE` as APT 1 writes them today; row 3 the bearing line.
- **VOR 1 and NDB 1 nearest** (3-49, 3-51): row 0 as today with the rank; row 1 the name; row 2 blank; row 3 the bearing
  line, in place of the latitude and the longitude.
- **INT 1, USR 1 and every other page:** the plain page with the rank.
- The longest runway of an airport without runways (a heliport reached by the scan never is a nearest airport, but the
  sim may have an airport without runway data): the runway row of APT 4's `*No Runway Data`, or blank, the builder's
  call, recorded as a call.

### 8.5 The cursor on a nearest page (the trainer)

- CRSR lands on the first ident cell, as today.
- **APT 1 and APT 2 at rank 1 only** have a cursor stop on the rank, after the ident cells. At any other rank, and on
  every other page, the rank is no stop. The stop is a one-cell field whose underline stays lit while the digit
  flashes. The inner knob, CLR and ENT do nothing there.
- The name and the city are text the cursor skips on this unit (CLAUDE.md, "no search by name"), where the trainer
  stops on each of their characters. So the stops are: APT 1 ident, rank (at rank 1), bearing field; APT 2 ident, rank
  (at rank 1), bearing field; VOR 1 and NDB 1 ident, bearing field; every other page as its plain page.
- **The bearing field of nearest APT 1 is a stop** (3-45: the cursor on the bearing field and CLR toggle To and Fr).
  The trainer's walk on APT 1 was not followed past the name characters, so it neither shows nor contradicts it.
- **A field that disappears under the cursor** (the layout turns plain while the cursor is on the bearing field of
  VOR 1, NDB 1, APT 1 or APT 2, or on the rank): the cursor stays on and moves to the first ident cell, where CRSR
  lands (a call, no source).
- A click of the inner knob on an ident cell edits the ident as today and leaves the nearest list (the flag clears with
  the new waypoint or the ident without a match).
- A prefix scan (the knob pulled, the cursor on a later ident cell) runs through the database list, not the nearest
  list, and clears the flag.
- CLR on the bearing field toggles To and Fr and keeps the flag.

### 8.6 The continuous nearest airport (3-29; the trainer)

While the cursor is on the rank stop of APT 1 or APT 2, each display tick compares the waypoint with the list's rank 1.
When rank 1 is another airport, the type's state takes it (nearest flag set, saved as the last waypoint as any
waypoint shown) and the page redraws it; the cursor stays on the rank. So the page follows the list at its 16 s pace.
When the list is empty the page keeps its airport (and the flag clears by 8.3). The rank stop exists only at rank 1, so
the parked cursor is always on rank 1.

### 8.7 The scan and the nearest list (3-27; the trainer)

The scan with the cursor off, or on the first ident cell (`WaypointPage.scanNext`), in the type's scan list, gains
the nearest list in front. On the first ident cell the pulled scan runs over the whole list, as with the cursor off
(the trainer, session 4 block of 2026-12-05); the prefix scan of a later cell does not reach the nearest list:

- On a nearest waypoint at rank r: counter-clockwise goes to rank r - 1 and stops at rank 1 (nothing happens there);
  clockwise goes to rank r + 1, and from the last rank to the first entry of the scan list (plain).
- On a plain waypoint that is the first entry of the scan list: counter-clockwise goes to the last rank of the nearest
  list (rank 9 when the list is full), as a nearest waypoint. With an empty list nothing happens, as today.
- The end of the scan list does not wrap into the nearest list (3-28).
- Inside the nearest list one click is one step; the speed-up of the scan applies to the scan list only (the builder's
  call, no source).
- An ident without a match whose scan start is the first entry follows the same rule (the scan starts from the last
  match, #202).

### 8.8 SET 6 (3-28; the trainer)

```
row 0 | NEAREST APT    |   cells 8-18
row 1 |   CRITERIA     |   10-17
row 2 |Length:  1000ft |   value 16-19, unit 20-21
row 3 |Surface: ANY    |   value 16-18
```

- Two fields: the length, then the surface; CRSR lands on the length; the outer knob stops at both (the mode field to
  the left comes with session 13).
- **The length** in the altitude unit of SET 8 (`props.unitFormat`; feet or meters, as APT 4's runway lengths): 1000 to
  5000 ft in steps of 100 ft, or 300 to 1500 m in steps of 100 m shown with four digits (`0300m`); the inner knob wraps
  at both ends. The setting `nearestAptMinRunwayLength` holds feet. The page shows the stored length converted to the
  unit and rounded to 100 of it, clamped to the unit's range (5000 ft shows 1500 m; 600 m stored as 1968.5 ft shows
  2000 ft); a step adds 100 of the shown unit to the shown value and stores its feet. The filter uses the length the
  page shows, in meters for the sim.
- **The surface** `HRD` or `ANY`; the inner knob toggles. `HRD` is the hard surfaces of `HARD_SURFACE_MASK` (3-28;
  macadam by #270), `ANY` adds the soft ones.
- A change takes effect at once, without ENT (ENT does nothing): the setting is saved, the APT list's filters update and
  `requestSearch()` makes the next calculation tick search.
- **The defaults:** 1000 ft and `ANY`, the state the trainer was found in (a call; the factory values are not known).
- Saved under the unit's key prefix like every setting; `Storage.test.ts` gains the case.

## 9. Settings and storage

- `KLN89BUserSettings`: `nearestAptMinRunwayLength` 1000 (feet) and `nearestAptSurface` `SURFACE_HRD_SFT` (ANY), from
  the core's type. The names are the core's; the KLN 89's storage key is its own (`KLN89B.<ATC MODEL>.profile_1`).
- The volatile memory: the `nearest` flag of each type's state, reset at a power-on.
- `Storage.test.ts`: a SET 6 change writes only `KLN89B.` keys and leaves the KLN 90B's keys of the same aircraft alone.

## 10. Tick cost

Measured with a throwaway benchmark, by the rule of the root CLAUDE.md: the calculation tick with all five lists
refreshing bearing and distance, and the handling of a search's answer (the diff, the loads of the added facilities,
the sort), with full lists of nine and with a USR list over a repository of 500 user waypoints. The searches
themselves run in the sim and are not measured. The result goes into the roadmap's block.

## 11. Calls without a source

The builder records these in the roadmap's "No source: the calls of session 7a": the KLN 89's first search at once,
and a new search at every power-on;
the menu's counter-clockwise stop at `APT?` until session 13; a waypoint that left the list does not regain its rank;
one step per click inside the nearest list; the cursor on the first ident cell when its field disappears; the lists searched around the last known position without a fix; NRST
over a pushed page, and NRST doing nothing during the start-up; SET 6's defaults; the shown length rounded to 100 of the
unit and used as the filter; the runway row of a nearest airport without runways; a placeholder for `SUA?`, `FSS?` and
`CTR?`.

## 12. Left to the builder

- The file and class names of the KLN 89's lists and the menu page, and how the lists reach `PageProps`.
- How the rank field is built (a field of each waypoint page, or a part of `WaypointPage`), as long as 8.4 and 8.5 hold
  and DOM changes stay in the display ticks.
- How the nearest layouts of APT 1, APT 2, VOR 1 and NDB 1 are switched (rows that the page swaps in its redraw).
- How `MainPage` routes NRST and how ENT on the menu reaches the page tree (a method of `PageTreeController` that shows
  page 1 of a type is the expected way).
- The commits, by the roadmap's "The commits of a session": the cut and the move each a commit of their own.

## 13. Done when

NRST and ENT show the nearest airport; `VOR?`, `NDB?`, `INT?` and `USR?` lead to their lists and `SUA?`, `FSS?` and
`CTR?` to their placeholders; the scan reaches each list; the rank, the layouts, the continuous nearest and SET 6 behave
as above with tests at the cheapest stage; the KLN 90B's suite passes unchanged after the cut and the move; no
KLN 90B key is touched.
