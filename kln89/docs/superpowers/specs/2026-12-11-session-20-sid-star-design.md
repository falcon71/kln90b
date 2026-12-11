# Session 20 of the KLN 89: SID and STAR

Written on 2026-12-11 on the branch `kln89-session-20`, from the brainstorming with the maintainer on 2026-12-11. Page
numbers are pages of the *KLN 89/89B Pilot's Guide*; a page of the *KLN 90B Pilot's Guide* is written `KLN 90B 6-22`.
A file named without a project (`Apt7Page.tsx`) is a file of the KLN 90B in `kln90b/src/`. Cells are counted 0 to 22
across the screen, the page area is cells 7 to 22, rows 0 to 3. "The trainer check" is the check of 2026-12-11 for this
session, three runs on the STAR TRUDO1 at KMKE: its block in [the trainer record](../../../../docs/kln89-trainer-record.md)
and its report `docs/kln89-trainer-data/2026-12-11/report-session-20-star.md` (sections 1 to 11 the first run, F1 to F8
the first follow-up, G1 to G3 the second: a STAR beside an approach without its airport), which has every screen with its cells.

## 1. Intent

The roadmap's block 20: **departures and arrivals.** The pilot picks a SID or a STAR of an airport on APT 7 (or ACT 7,
an airport of FPL 0), with its runway and transition, sees its waypoints and answers `ADD TO FPL 0?`. The procedure
then stands in FPL 0 under a header of its own, its waypoints numbered with a `.`; unlike an approach's, they can be
added to and deleted (5-32, 5-33). The header changes or deletes the whole procedure, and a power-off of more than 5
minutes drops it (5-32). The guide calls the procedures a quick way to load many waypoints (5-29): once loaded they are
flown as plan legs, which the engine flies already. The block ends with a flight test of a plan with a SID, a STAR and
an approach from end to end.

The roadmap's reason for the order: session 18 put the approach into FPL 0 and session 19 flew it; this session adds
the other two procedure types to the same plan model, and session 21 then mirrors FPL 0, procedures included, and loads
the EFB's route with them.

## 2. Goals, non-goals, anti-goals

**Goals**

- APT 7 and ACT 7: the list of an airport's SIDs and of its STARs, `APT+7` with both, `No SID/STAR` (section 5).
- The steps of the selection: the runway and transition lists in each type's order, the preview with `ADD TO FPL 0?`,
  the replace question, the question that adds the airport, the question that makes room (section 6).
- The load into FPL 0: where a SID and a STAR go, the airport question, the adjacent duplicate, the redundancy, the
  room (section 7).
- FPL 0 with a SID or a STAR beside an approach: up to three headers, `CHANGE SID?` / `DELETE SID?` and the STAR's,
  the `.` rows, waypoints added to and deleted from a procedure, `MOVE?` on any procedure's DME arc (section 8).
- The use page of a Direct To (`Used as:`) offers a SID's or STAR's copy of an approach fix (section 9.1).
- A flight test that flies a SID, the en route part, a STAR and an approach to the missed approach point; render tests
  of the lists, the steps, the load, FPL 0's edits (the block's "Done when").
- The audit rows of session 20 settled and the roadmap's "Left for later" under session 20 done (sections 10, 13).

**Non-goals**

- **The message `Turn Anticipation is` / `disabled for XXXXX`** of the trainer's program (0x5A392). No guide lists it,
  and the program carries old or unused texts (one of a very old KLN 90B was found there): a program string that
  neither the guide nor the trainer raises is not built (the maintainer, 2026-12-11). The audit row becomes "not built".
- **The step label `NONE`** of the program's table (0x5E7AC, beside `Runway` and `Trans`), never seen on a screen, is
  not read as a choice of no transition, by the same rule. A procedure with transitions needs one (the maintainer's
  ruling for the KLN 90B, `procedure-transition-required`).
- The mirror of FPL 0 in the sim's flight planner and the EFB's route with its procedures (session 21).
- A change to the conversion of the sim's procedures (`klncore/src/data/navdata/SidStar.ts`): it is the KLN 90B's and
  stays as it is, its filter of what the units cannot fly included.
- No new message, no new setting, no new `panel.xml` key, nothing stored: a procedure is never stored (the store writes
  only the en route legs, today).

**Anti-goals**

- A visible change to the released KLN 90B. This session has no cut and no move (section 4); the core is not touched
  unless the builder finds a reason, which goes through the usual cut-and-move commits.
- A page class that serves two contexts (the maintainer's rule of distinct pages per context): the SID/STAR steps and
  questions are classes of their own beside the approach's, over shared abstract bases.
- A KLN 89 text without its evidence: every text here is the trainer program's (section 10), its cells the trainer
  check's or, where the trainer has no SID, the same layout as the STAR's (marked as calls).
- A branch on the unit in the core.

## 3. Evidence and decisions

- **The guide:** 3-51 (APT 7, `APT+7`, `No SID/STAR`), 5-1 (an en route unit has SIDs and STARs), 5-29 to 5-34
  (selecting, the three parts of a procedure, the order of the steps, where each goes, the airport question, the
  power-off, editing, the headers), 5-34 to 5-38 (the examples, among them deleting and adding STAR waypoints by
  hand), 4-3 (the fly-over question, built in sessions 10 and 11).
- **The trainer record** (older blocks): the replace question also for the same STAR with another runway, which drops
  inserted waypoints, and no question for a STAR beside an approach (#274, 2026-10-15); the 20 en route and 35 waypoints
  of FPL 0, a STAR loaded onto 20 en route waypoints asking nothing, an insert in front of a STAR row opening with `.`
  and counting only toward the 35 (#221, #222, #380); a STAR in front of the last occurrence of its airport (#480); a
  STAR to an airport not in FPL 0 asking to add both (2026-11-25); CLR on a STAR row asking `Del CAPPY ?` (2026-11-28);
  the STAR's fixes are ordinary INTs everywhere (2026-11-28); the database has no SID and one STAR, TRUDO1 at KMKE
  (2026-10-26).
- **The trainer check of this session** (2026-12-11, three runs), what it settled (high unless marked):
    - **APT 7:** `STAR` in row 0, cells 18 to 21; one row per procedure, its number in cell 8 and its name from cell 10.
      CRSR on the first name (only the name underlined), with `D Base` / `Expire` for about 5 s at an expired data base,
      then the Ent prompt; the outer knob counter-clockwise from the first name through the ident's cells to `Leg`; the
      inner knob and CLR do nothing on the list. An airport without one: `No SID/STAR` / `In Data Base` / `For This
      Airport`, no stop on these rows (CRSR on the ident, `D Base` too). `APT+7` was never seen: KMKE has a STAR only.
    - **ACT 7:** row 0 the active arrow, the plan's number in cell 9, the ident from cell 11 and `STAR` in cells 18 to 21
      (where ACT 8 has `A`); the ident is no stop; a load from it ends on FPL 0 with the cursor off.
    - **The steps:** the runway step (`Runway` in cell 8, the number in 15, the runway from 17; the last entry held on
      row 3, TRUDO1's four runways RW01L, RW07R, RW19R, RW25L); the waypoint step (`Waypts`, the last waypoint held on
      row 2, `ADD TO FPL 0?` on row 3); CLR one step back with the choice kept; the procedure opened again starts at the
      first runway.
    - **The airport question:** `Add STAR And` / `Airport to Fpl 0` / `APPROVE?` under the selection header, asked also
      on an empty FPL 0; ENT appends the STAR and the airport, CLR returns to `ADD TO FPL 0?`.
    - **The replace question:** `Replace Existing` / `STAR` / `APPROVE?`, asked whenever FPL 0 holds a STAR, also the
      same with the same runway; ENT replaces and drops the waypoints inserted into the old one, CLR returns to `ADD TO
      FPL 0?`.
    - **Duplicates** (medium on the rule, four cases): the en route waypoint right in front of where the STAR goes is
      deleted with `TRUDO Deleted` / `From FPL 0` when it is the STAR's first fix, also with the airport question;
      every other copy stays, the STAR's last fix right before the airport too, with `Redundant WPTs In FPL`.
    - **A STAR and an approach:** in either order the STAR goes in front of the approach's header, and neither load
      asks. With the approach in FPL 0 and its airport not (second follow-up, G1 to G3): the STAR loads in front of the
      approach without the airport question and without adding the airport, and an en route copy of its first fix right
      in front of the approach is deleted with its message.
    - **FPL 0:** the header ` TRUDO1-STAR` from cell 8, `CHANGE STAR?` and `DELETE STAR?` toggled by CLR; ENT on
      `CHANGE STAR?` shows APT 7 with the cursor on the STAR, without `D Base`; ENT on `DELETE STAR?` removes the
      header and every STAR row, the inserted ones too, keeps the airport, puts the cursor on the row after it and posts
      nothing. The inner knob opens an en route `:` entry in front of the header, a `.` entry in front of a STAR row, and
      a `:` entry in front of the airport after the STAR's last row. `Del XXXXX ?` on a `.` row as on an en route row;
      the active STAR row deleted without a question.
    - **Elsewhere:** a STAR fix is a bare ident in the status column, on NAV 1's leg line and as the Direct To page's
      default, and a Direct To to a STAR row is flown at once.
    - **Not settled:** what deleting a procedure's last remaining row does. The trainer crashed at that ENT in both
      runs (an inserted waypoint as the from waypoint of the active leg, and the STAR's own first fix as the active
      waypoint), so the real unit's behavior is not known (section 8.4). Anything about SIDs: the database has none.
- **The maintainer's decisions** of 2026-12-11: approach A (section 4); the message `Turn Anticipation is` / `disabled
  for` is left out, and a program string with no trigger in the guide or the trainer is not built (section 2); the
  last row of a procedure deleted takes its header with it, as on the KLN 90B, until a pilot's check of a real KLN 89
  answers #592 (section 8.4).

## 4. Approaches

- **A. Separate SID/STAR step pages over shared bases. Chosen** by the maintainer. What the approach's steps share with
  the SID/STAR steps goes into abstract bases: the header row, CLR one step back, the answer dropped when the page no
  longer shows, the pinned lists. The SID/STAR steps (the runway list, the transition list, the preview, the replace
  question, the airport question, the room question) are classes of their own. The load is a function of its own beside
  `data/ApproachLoad.ts`, sharing its helpers (the room, the redundancy, the adjacent duplicate). FPL 0's list takes its
  headers and separators from the leg type, so it holds up to three procedures. No cut, no move: the core's `SidStar`
  and `procedureAirportIndex` have what is needed.
- **B. One generic set of step pages for all three types,** the type a parameter. Rejected: less code, but every page
  branches on the type, and the approach's IAF, replace and room questions become pages that serve several contexts,
  which the maintainer's rule rejects.
- **C. The KLN 90B's `Apt7Page`,** one page that swaps its inner page for each step. Rejected: session 18 chose pushed
  step pages for the KLN 89, and a second pattern would make CLR, the knobs and the page id behave differently on APT 7
  and APT 8.

## 5. APT 7 and ACT 7

### 5.1 The slots

- APT 7 is in the tree on every approval, in the slot its placeholder has held since session 18 (5-1: an en route unit
  has SIDs and STARs; the guide says nothing of a unit approved for VFR only, which keeps the slot as today, *a call*).
- ACT 7 is APT 7 among the ACT pages of an airport (`ActPage`'s `APT_PAGES`), on every approval, in the placeholder's
  place.

### 5.2 The list

`Apt7Page`, a waypoint page of the APT type over `AptPage`, as `Apt8Page` is:

```
 cells  7  8-11      14    18-21
 row 0  >  KMKE      (rank) STAR      the active arrow 7, the ident 8-11, the rank 14, SID or STAR 18-21
 row 1     1 TRUDO1                    the number in 8 (two cells, 7-8, from 10 on), the name 10-15
 row 2     2 ...
 row 3    10 ...                       more than three: the last pinned on row 3, the others scrolling above it
```

- **Two pages, one per type** (3-51, 5-29): an airport with SIDs and STARs has the SID page and the STAR page, both
  with the page id `APT+7`; with one type only one page, `APT 7`. The SID page comes first (*a call*: the order of the
  guide's text and of the program's table, `IAP`, `SID`, `STAR`, and the KLN 90B's; the trainer has no airport with
  both). The pushed inner knob walks the two screens as it walks OTH 7's (`numPages`), and the type is the screen's.
- **The list** is the airport's procedures of the screen's type that the core's `SidStar.isProcedureRecognized`
  keeps, in the navdata's order (*a call*: no source says whether the real unit sorts them; figure 5-32 lists `CUIT1`,
  `DUMB5`, `STINS6` and 3-150 `CIVET4`, `DOWNE4`, `VISTA1`, both alphabetical, so the builder sorts alphabetically by
  name if the sim's order is not, and says so). The name in six cells from cell 10.
- **Without one:** `No SID/STAR` / `In Data Base` / `For This Airport` on rows 1 to 3 (cells as the trainer check,
  section 2; the program's texts at 0x62147 to 0x62169), no list stop; an ident without a match `No Matching` /
  `Waypoint`, as APT 8.
- **The cursor:** CRSR on the first name (cells 10 to 15 underlined, the number not), the Ent prompt; at an expired data
  base `D Base` / `Expire` first, also on an airport without procedures, where the cursor lands on the ident. The outer
  knob moves through the names and stops on the last; counter-clockwise from the first it goes through the ident's
  cells, last to first, to `Leg`. The inner knob and CLR do nothing on the list. ENT starts the steps (section 6).
- **ACT 7:** row 0 the ACT row (the arrow 7, the plan's number 9, the ident from 11) with `SID` or `STAR` in cells 18 to
  21 (the trainer check, F1; not `A` as on ACT 8); the ident no stop, so the outer knob goes from the first name
  straight to `Leg`; a load from it ends on FPL 0 with the cursor off. Both screens with `ACT+7` where the airport has
  both (*a call*, as on APT 7).

## 6. The steps

Pages pushed on the page stack over APT 7 or ACT 7, under its page id, as the approach's steps over APT 8 (design of
session 18, section 6.7): one class per step, each holding its part of the selection; a page change drops it. The
base that the approach's steps have now (`ApproachStepPage` in `pages/ApproachSteps.tsx`) is split: what both share
(CLR pops, the answer dropped when the page no longer shows, no mode stop, CRSR and the knobs) goes to an abstract
base, and each kind keeps its header row. The pinned lists are `controls/PinnedList.tsx`.

### 6.1 The order of the steps (5-29 to 5-32)

- **A SID:** the runway list, then the transition list, then the preview.
- **A STAR:** the transition list, then the runway list, then the preview.
- **A step with one choice or none is skipped,** as the KLN 90B (#409): the runway list offers the core's
  `getRunwayChoices` (runway transitions whose kept legs are the same are one entry, `RW01B` for parallels, KLN 90B
  6-22; TRUDO1's four runways are four entries in the trainer, since their routes differ); one entry or none loads its
  first runway without asking. A transition list with one transition takes it without asking (the KLN 90B's rule; the
  trainer's TRUDO1 has none and asked nothing).
- **CLR** pops one step, the cursor on the choice made there (the trainer check, section 11); the procedure opened
  again starts at the first entry.

### 6.2 Row 0 of every step: the selection header

The procedure's name right-aligned in six cells from cell 7 (the program's `%6s-%4s %4s`, 0x6212A), `-SID` or `-STAR`
after it, the airport in cells 19 to 22: `TRUDO1-STAR KMKE` (the trainer). A SID: `PORTE9-SID  KSFO` (*a call*: the
airport in the STAR's cells; figure 5-34 draws it one cell further left, and the guide's figures are not exact). A name
of fewer than six letters right-aligned (*a call* by the program's format; figure 5-40 draws `AQN4 -STAR`, 5-42
`AQN4-STAR`, the figures disagreeing).

### 6.3 The runway and transition lists

```
 row 0  TRUDO1-STAR KMKE
 row 1   Runway 1 RW01L       the label in 8 on row 1 only, the number in 15, the runway or transition from 17
 row 2          2 RW07R
 row 3          4 RW25L       the last pinned on row 3
```

- The labels `Runway` and `Trans` (the program's, 0x5E796 to 0x5E7C2); `Trans` in the cells of `Runway` (*a call*:
  figure 5-35 draws ` Trans 2 CZQ`, and no trainer reading has a transition list). A transition by its name, five cells.
- The cursor comes on on the first entry (the trainer: the runway step opens at `1 RW01L`); the outer knob moves it and
  stops at either end; ENT takes the entry.

### 6.4 The preview

```
 row 0  TRUDO1-STAR KMKE
 row 1   Waypts 1 TRUDO       `Waypts` in 8 on row 1 only, the number in 15, the ident from 17
 row 2          5 CAPPY       always the last waypoint, the row above scrolling
 row 3    ADD TO FPL 0?       the prompt from 9, the cursor on it
```

The legs the core's `getKLNProcedureLegList` converts, once per ENT, its answer dropped when the page it started on no
longer shows. The outer knob counter-clockwise moves the cursor onto the waypoints from the last upward, as the
approach's preview. ENT on `ADD TO FPL 0?`: the questions of 6.5, else the load (section 7).

### 6.5 The questions after `ADD TO FPL 0?`

Each a page class of its own, under the selection header, the prompt `APPROVE?` in cells 11 to 18, flashing, with the
cursor on it and the Ent prompt. ENT goes on; CLR returns to the preview with the cursor on `ADD TO FPL 0?`.

- **The replace question,** while FPL 0 holds a procedure of the type, also the same one with the same runway (the
  trainer check, F5): `Replace Existing` in cells 7 to 22, `STAR` or `SID` from cell 13 (the program's centered
  `SID` and `STAR` lines), `APPROVE?`. A procedure of another type does not count (a STAR beside an approach asks
  nothing, #274).
- **The airport question,** while FPL 0 holds neither the airport nor, for a STAR, an approach to it (section 7.1),
  also when it is empty (the trainer check, section 4, F2 and G1): `Add STAR And` (`Add` from cell 10, the program's `   Add STAR And `) or `Add SID  And` (`   Add SID  And `),
  `Airport to Fpl 0` in cells 7 to 22, `APPROVE?`.
- **The room question,** when the load needs room (section 7.4): `Delete n Wpts` / `to Make Room` / `in Flight Plan` /
  `CONTINUE?`, the approach's texts and cells (design of session 18, section 6.5; the program has no other), as a class
  of its own over `MakeRoomQuestionPage`. ENT plans again and loads, or asks again with a new count (ruling R7 of
  session 18); CLR shows FPL 0 with nothing loaded.
- **The order** when several apply: the replace question, then the airport question, then the room question; the
  room is judged on the plan without the old procedure and with the airport (*a call* for the order of the first two:
  the trainer had no plan that asked both; the approach's replace question comes before its room question).

## 7. The load

`data/ProcedureLoad.ts` (the builder may name it otherwise): `planProcedureLoad` decides and changes nothing,
`loadProcedure` makes it one batch of FPL 0, finished in a `finally`, then posts the messages and shows FPL 0 with the
cursor off, every pushed page closed (the trainer, also from ACT 7), as the approach's load. After it the engine follows
the edit by the core's rules (the nearest leg, #551; a Direct To kept, #544): the trainer re-oriented after a load and
kept a pilot's Direct To through the edits (F7).

### 7.1 Where the procedure goes

- **The old procedure of the type goes first** (`removeProcedure(type)`, in the batch), inserted waypoints with it (the
  trainer check, F5).
- **A STAR** goes in front of the last occurrence of its airport (#480, the core's `procedureAirportIndex`) and in front
  of an approach standing there: the STAR goes in front of the first leg of the approach that ends at that airport
  occurrence, whichever was loaded first (the trainer check, F4; the KLN 90B the same).
- **A SID** goes right after the first occurrence of its airport (#480; 5-31 figure 5-37: `1:KSFO`, the header, `2.SFO04`).
- **The airport not in FPL 0** (after the airport question): a STAR and then the airport are appended at the end (the
  trainer check); the airport and then a SID go in at the start of FPL 0 (*a call*: no SID in the trainer; the KLN 90B
  puts the airport first, and figure 5-37 shows the airport as waypoint 1).
- **A STAR to an airport FPL 0 lacks while it holds an approach to that airport** (an approach load never adds its
  airport, #536): **the approach stands for the airport.** No question is asked, the airport is not added, and the STAR
  goes in front of the approach's first leg (the trainer check, second follow-up G1, high, one run; **the KLN 89
  differs from the KLN 90B here**, whose `loadNow` asks and appends the airport after the approach). The adjacent
  duplicate is the en route waypoint right in front of the approach (G3: `TRUDO` there deleted with `TRUDO Deleted` /
  `From FPL 0`). So the STAR's place is: in front of the approach to its airport, else in front of the last occurrence
  of its airport (in front of an approach standing there), else, after the airport question, at the end with the
  airport after it. An approach to another airport does not stand for the STAR's (*a call*: the demo data base has one
  STAR, so the trainer cannot show it; the STAR and its airport are then appended at the end, after that approach).
- An approach load (session 18) is unchanged: in front of the last occurrence of its airport, so after a STAR there
  (the trainer check, F4).

### 7.2 Duplicates

- **The adjacent duplicate:** the en route waypoint right in front of the place the procedure goes, when it is the
  procedure's first waypoint (the same ICAO), is deleted with `XXXXX Deleted` / `From FPL 0` (the trainer check, F3,
  also after the airport question), the approach's rule and message of session 18, shared. For a SID the waypoint in
  front is its airport, which is never its first waypoint, so a SID never deletes one (*a call*: the rule as the
  trainer showed it, not a mirrored rule for a SID's last waypoint, which no source shows).
- **Redundancy:** any other en route waypoint of FPL 0 that is a waypoint of the procedure stays, with `Redundant
  WPTs In FPL` (B-5; the trainer check, F3: the STAR's last fix right before its airport too). Judged as for the
  approach: after the adjacent deletion and before the room's.

### 7.3 The active waypoint

A load that deletes the active adjacent duplicate moves the active waypoint to the procedure's copy by the core's
rules, as the approach's load does (design of session 18, section 7.2; #544, #551). Nothing of the load's own.

### 7.4 Room

FPL 0 holds 20 en route waypoints and 35 in all (`KLN89BFlightplanSizes`). The procedure's legs count toward the 35
only; an airport the question adds counts toward both. The core's `roomSteps` gives the waypoints that go from the
start of FPL 0, with the airport kept (`keep`): none loads at once, some ask the room question, null refuses with the
scratchpad `Fpl Is` / ` Full ` and loads nothing, the page shown staying (as the approach's load). A SID's airport is
usually FPL 0's first waypoint, which can then not go: such a load that needs room refuses (the core's rule, the
KLN 90B's). No single procedure of the trainer's database passes 35, so a SID/STAR load that needs room was never seen.

**A SID in the way of room** (the core's `roomSteps`, #148, the maintainer's ruling for the KLN 90B, kept on 2026-10-23
against the AVsoftech trainer, which left a SID without its airport): an airport at the start of FPL 0 and the SID
after it are one step and go together, so that no SID is left without its airport. This holds unchanged for every room
the KLN 89 makes: an en route entry's room question (`FplMakeRoomPage`, one question per step, whose text stays the
program's ` Delete 1 Wpt`, the only text the program has for it, *a call*), and a load's room question, whose count is
the legs that go, the SID's included, as the approach's load counts today (*a call*). No change to the core.

## 8. FPL 0 with a SID or a STAR

### 8.1 The rows

```
 cells  7  8-9  10  11-15 16   18-22
        F   1   :   KSFO       >Dis      en route: the colon
            PORTE9-SID                    a SID's header, cursor off: the name right-aligned in 8-13, -SID from 14
        T   2   .   SFO04        12       a SID or STAR row: the dot
            3   .   PORTE        24
            4   :   FLW          61
            TRUDO1-STAR                   a STAR's header
            5   .   TRUDO        ...
            NDB   01L  KMKE               an approach's header (session 18)
```

- **A header in front of the first leg of each procedure** (5-33): the window's sequence gets a header item per
  procedure, so it may hold three; each header knows its procedure (the builder chooses how: a header item per type, or
  a header item with the leg index it stands in front of). The SID's or STAR's header is the procedure's name
  right-aligned in six cells from cell 8, then `-SID` or `-STAR` (the trainer: ` TRUDO1-STAR` with `TRUDO1` from cell
  8; figure 5-37 `PORTE9-SID`; the core's `displayName` of the legs, which `KLN89B_PROCEDURE_NAMES.procedureName`
  gives). Every rule of the approach's header of session 18 holds for each header: the label's row, the empty row above
  a plan that starts with a header, the leg-from symbol on a header row while the from waypoint is scrolled away (#239).
- **The separator** in cell 10 is `.` on a SID or STAR row (5-33; the trainer), `:` en route, a blank on an approach
  row. The numbers run on across all of them. No suffix on a SID or STAR row (the trainer: bare idents).
- **The fence** stays the approach's only.

### 8.2 The cursor on a header

- The stops: each header is one, before its procedure's rows.
- `CHANGE SID?` / `CHANGE STAR?` from cell 8, underlined to cell 22, a prompt (the program's texts at 0x60B53 to
  0x60B73; the trainer for the STAR). **CLR** toggles `DELETE SID?` / `DELETE STAR?` and back (F6).
- **ENT on `CHANGE ...?`** shows APT 7 of the procedure's airport on the screen of its type, the cursor on the loaded
  procedure (its navdata name, `ProcedureInformation.procedureName`), no `D Base` / `Expire` (F5); the airport becomes
  the APT type's waypoint, as `CHANGE APPR?` does with APT 8 (`Apt8Page.showForChange`). The steps then run as from
  the list, and the replace question comes at the end.
- **ENT on `DELETE ...?`** removes the procedure (`removeProcedure(type)`, an edit), its inserted waypoints with it,
  keeps the airport and every en route waypoint, posts nothing and puts the cursor on the row that followed the
  procedure (F6).
- **The inner knob on a header** opens an en route entry in front of it (the trainer, `3:` in front of the STAR's
  header; T27 for the approach), which the plan takes before the procedure.

### 8.3 Adding a waypoint to a SID or STAR (5-33; the trainer)

- **The inner knob on a SID or STAR row** opens an entry in front of it with the `.` separator; the waypoint the entry
  takes is a leg of that procedure (the type, `procedure` and `parentFacility` of the row it stands in front of, as the
  KLN 90B's `createLeg` copies them), and counts toward the 35 only (#221, the trainer 2026-10-15). With the fill-in, the
  approval, the Duplicate Waypoint page, the creation of a user waypoint and the fly-over question, as any entry.
- **In front of the row after a procedure's last row** (its airport, an en route waypoint, the next header) the entry
  is en route, `:` (the trainer: `9:` in front of KMKE), and in front of a header too (8.2).
- **A full FPL 0** asks the en route room question on the first input of an entry (#380, design of sessions 10 and 11,
  section 7.7), judged by the leg type the entry will add: a SID or STAR entry needs room only toward the 35, an en
  route one toward both (the trainer did not reach a STAR insert at 35, #385; the core's `roomSteps` with the type).
- **Not between a DME arc's entry and its end fix** (#511, the maintainer's ruling for both units: nothing is inserted
  between them; the core's `mayAddWaypointBefore`), with `Invald` / ` Add ` (*a call* for the text: the approach rows'
  refusal).
- Approach rows refuse an entry as today (`Invald` / ` Add `).

### 8.4 Deleting a waypoint of a SID or STAR

- **CLR on a SID or STAR row** asks `Del XXXXX ?` as on an en route row (the trainer, 2026-11-28 and section 7: `Del`
  from cell 7, the ident from 11, `?` in 17), ENT deletes it, the cursor on the row that followed; the active row too.
- **A DME arc** of a SID or STAR: CLR on its entry asks `MOVE?` while the aircraft has a track and gives `No` /
  `Intcpt` without one, as on an approach (#509: the entry of any arc asks `MOVE?`), on FPL 0 and in NAV 4's scan
  field; CLR on its end fix deletes the entry with it (#511). The core's `moveArcEntry` and `deleteArc`.
- **The last remaining row of a procedure:** ENT deletes it and the procedure is gone with its header, since a header
  stands only in front of a procedure's first leg; the cursor goes to the row that followed, as after any deletion.
  This is what the KLN 90B does today (its `FlightplanList.buildList` draws a header only in front of a procedure's
  leg), and the maintainer ruled that the session follows it (2026-12-11). The real unit is not known: the KLN 89
  trainer crashed at this ENT in both runs, the AVsoftech KLN 90B trainer (unreliable) keeps the header over no rows,
  and the maintainer has asked a pilot to check a real KLN 89. **#592** tracks the question for both units.
- Approach rows refuse a deletion as today (`Invald` / ` Del `), the arc's entry asking `MOVE?`.

### 8.5 The rest of FPL 0

- **A Direct To** from a SID or STAR row flies that copy (`shownFplIdx`, #493), as from any row; its default is the bare
  ident (the trainer, F7).
- **The value column** runs on through every procedure (today).
- **Numbered plans** never hold a procedure: `Copy FPL 0?` takes the en route waypoints only, and `Use?` replaces FPL 0
  with its procedures (today; 5-32: a SID or STAR loads only into FPL 0).
- **The 5-minute rule** drops SIDs and STARs with the approach (`removeProcedures`, today; 5-32). A procedure is never
  stored (today).

## 9. Elsewhere

### 9.1 The use page of a Direct To

The page that asks how an approach fix is used at a Direct To (`ApproachWaypointUsePage`, `data/ApproachWaypointUses.ts`;
design of session 19a, section 9.2) lists the uses `IAF`, `FAF`, `MAP`, `MAHP` and then `En Route`. The program's table
of its labels is `IAF`, `FAF`, `MAP`, `MAHP`, `SID/STAR`, `SID`, `STAR`, `En Route` (0x60EE0 to 0x60F1F). With SIDs and
STARs in FPL 0, **a SID's or a STAR's copy of an approach fix is a use of its own**, `SID` or `STAR`, after the
approach's uses and before `En Route`, the first copy of each type (*a call*: the labels are the program's, the trigger
stays the one of session 19a, an approach that uses the fix; the trainer has no STAR fix that its approaches use, so
no reading shows it). `SID/STAR` stays the fly-over question's.

### 9.2 What needs nothing new

The status column, NAV 1, the ACT pages, NAV 4's scan field and OTH 3 show a suffix only on an approach's legs (today),
so SID and STAR fixes show bare idents, as the trainer does. NAV 4 draws a SID's or STAR's legs as plan legs and a DME
arc of theirs by the core's `drawArc` (today); `ARC` and the forced DTK of row 3 follow `shownArc`, which looks at any
arc of FPL 0 (*a call*: the guide describes them for approaches only, 5-13 to 5-25, and says nothing of a SID's arc).
The fly-over question (`WaypointTypePage`) and the engine's fly-over legs are built (sessions 10 and 11): a converted
procedure leg carries `flyOver` from the navdata, and the engine does not anticipate its turn (the KLN 90B's AFMS, the
core's NavCalculator). ALT 1's ESA, NAV 3's destination and the fuel pages run along FPL 0 as today.

## 10. Texts and the audit

All from the trainer's program (the report of session 18, section 6, and this session's):

| Text | Where |
|---|---|
| `SID`, `STAR` (0x5E775, 0x5E780) | row 0 of APT 7 and ACT 7 |
| `   No SID/STAR  `, `  In Data Base  `, `For This Airport` | APT 7 without procedures |
| `Runway`, `Trans `, `Waypts`, `ADD TO FPL 0?` | the steps |
| `%6s-%4s %4s` | the selection header |
| `Replace Existing`, `      SID       `, `      STAR      `, `APPROVE?` | the replace question |
| `   Add SID  And `, `   Add STAR And `, `Airport to Fpl 0` | the airport question |
| `CHANGE SID?`, `CHANGE STAR?`, `DELETE SID?`, `DELETE STAR?` | FPL 0's headers |
| `%-5.5s Deleted` / `From FPL 0`, `Redundant WPTs In FPL` / `Edit Enroute WPTs` / `As Necessary` | the load's messages, the approach's |
| ` Delete 1 Wpt`, `Delete   Wpts`, `to Make Room`, `in Flight Plan`, `CONTINUE?` | the room question |
| `D Base` / `Expire`, `Fpl Is` / ` Full `, `Del XXXXX ?`, `MOVE? `, `No` / `Intcpt`, `Invald` / ` Add ` | as built |
| `SID`, `STAR` (0x60F0D, 0x60F16) | the use page (section 9.1) |

The roadmap's audit rows: `XXXXX Deleted` / `From FPL 0` becomes built for SIDs and STARs (`data/ProcedureLoad.ts`);
`Turn Anticipation is` / `disabled for XXXXX` becomes "not built: no trigger in the guide or the trainer, the program
carries old texts (the maintainer, 2026-12-11)".

## 11. Tests

- **Render** (`test/render/`), over the KLN 89's procedures fixture (`klncore/testing/navdata/procedures.ts`), which
  gets SIDs and STARs at airports of the approach world (`test/harness/approaches.ts`, or a world of its own): a STAR
  with several runways of different routes (TRUDO1's shape), a SID with a runway list (with parallels, `RW01B`) and
  several transitions, a procedure with one runway and one transition (both steps skipped), a procedure with a DME arc,
  a procedure with a fly-over fix, an airport with both types (`APT+7`), and one without:
    - APT 7's lists and cells, both screens, the order, `No SID/STAR`, the cursor and `D Base` / `Expire`; ACT 7's row 0.
    - The steps in each type's order, the skips, the pinned rows, CLR back through every step with the choice kept.
    - The questions: replace (same and other), the airport question (a missing airport, an empty plan), their order,
      the room question with ENT and CLR, `Fpl Is Full`.
    - The load: a STAR in front of the last occurrence of its airport and in front of an approach in either order, a
      SID after the first occurrence, the airport added at the end and at the start, the adjacent duplicate and its
      message, `Redundant`, the inserted waypoints dropped by a replace.
    - FPL 0: the headers and separators with all three procedures, `CHANGE` to APT 7 on the procedure's screen,
      `DELETE` with its cursor, an entry in front of a header, a procedure row, the row after it; the type of the leg
      the entry adds; a delete, the last row's, the arc's `MOVE?` and end fix on a SID or STAR; the room question of a
      procedure entry at 35.
    - The use page with a STAR copy of an approach fix.
- **Flight** (`test/flight/`): a plan with a SID, an en route part, a STAR and an approach, loaded by the front panel,
  flown from the departure runway to the missed approach point: the sequencing through the SID (its fly-over fix
  without turn anticipation), into and through the STAR, the approach's arming and activation, the MAP. A Direct To to
  a STAR row on the way, and a waypoint added to the STAR, flown.
- **The core and the KLN 90B:** untouched; their suites pass unchanged.

## 12. Tick cost

Not measured (*a call*): the conversion and the runway choices (`getRunwayChoices`, which converts each runway's legs
to compare them) run once per ENT in the input's handler, as the KLN 90B's; a tick does no more than with an approach.
The builder measures the runway choices of the largest procedure of the fixture if they look costly.

## 13. The roadmap's "Left for later"

- **The user waypoints filtered by the region `USER_WAYPOINT` once temporary waypoints reach the repository:** not this
  session's. A SID or STAR adds no waypoint to the repository (the conversion's legs are facilities of the navdata);
  the KLN 90B creates temporary waypoints in its EFB resolver, so the entry moves to session 21 unchanged.
- **`Turn Anticipation is` / `disabled for XXXXX`:** done by the maintainer's decision (section 2).

## 14. The calls of the design

Marked *a call* above: APT 7 on a VFR-only unit; the SID screen before the STAR screen; the list's order; ACT 7's two
screens; the SID's and a short name's selection header; the cells of `Trans`; the order of the replace and airport
questions; a SID's airport added at the start; an approach to another airport not standing for the STAR's; the en route room
question's ` Delete 1 Wpt` for an airport with its SID and a load's count with a SID's legs; no adjacent duplicate for
a SID; `Invald` / ` Add ` between an arc's entry and end fix; the `SID` and `STAR` uses on the use page;
`ARC` and the forced DTK on a SID's or STAR's arc; the tick cost not measured.

## 15. What is left to the builder

How the sequence of FPL 0's list names its headers; the names of the new classes and files; the split of the step
base; the fixture's procedures and geography; the plan's tasks and their order.
