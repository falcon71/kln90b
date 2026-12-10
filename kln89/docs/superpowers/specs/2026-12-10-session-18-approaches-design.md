# Session 18 of the KLN 89: loading approaches

Written on 2026-12-10 on the branch `kln89-session-18`, from the brainstorming with the maintainer on 2026-12-10. Page
numbers are pages of the *KLN 89/89B Pilot's Guide*; a page of the *KLN 90B Pilot's Guide* is written `KLN 90B 6-4`. A
file named without a project (`SidStar.ts`) is a file of the KLN 90B in `kln90b/src/`. Cells are counted 0 to 22
across the screen, the page area is cells 7 to 22, rows 0 to 3. "The trainer check" is the check of 2026-12-10 for this
session: its block in [the trainer record](../../../../docs/kln89-trainer-record.md) and its report
`docs/kln89-trainer-data/2026-12-10/report-session-18-approaches.md`, which has every screen with its cells.

## 1. Intent

The roadmap's block 18: **an approach can be selected and is part of FPL 0.** On a unit approved for approaches the
pilot picks a non-precision approach of an airport on APT 8 (or ACT 8, the destination's), then its initial approach
fix, sees its waypoints and answers `ADD TO FPL 0?`. The approach then stands in FPL 0 under a header, its waypoints
marked with the suffixes `i f m h` and the fence `*NO WPT SEQ` after the missed approach point; it can be changed and
deleted from its header, its waypoints can be neither added to nor deleted, and it is gone after more than 5 minutes
off. The messages and scratchpad texts of loading come with it. Session 19 then flies the approach (the modes, the
scale, the GPS APR switch, the arc's `MOVE ?`).

The roadmap's reason for the order: the approach is part of FPL 0 before anything flies it, so that session 19 builds
on a plan that holds approaches, and session 20 adds SIDs and STARs to the same plan model.

## 2. Goals, non-goals, anti-goals

**Goals**

- `SidStar.ts` in the core, whole, after behavior-neutral cuts in the KLN 90B; its tests and the procedures harness
  test move with it (section 5).
- APT 8 and ACT 8 with the steps of the selection: the approach list, the IAF list, the preview with `ADD TO FPL 0?`,
  the replace question, the question that makes room (section 6).
- The load into FPL 0: where the approach goes, the adjacent duplicate it deletes, the redundancy message, the room
  (section 7).
- FPL 0 with the approach: the header and its `CHANGE APPR?` / `DELETE APPR?`, the numbers and the blank separator,
  the suffixes, the fence, `Invald Add` / `Invald Del` (section 8).
- The approach dropped after more than 5 minutes off (section 9).
- `D Base` / `Expire` on APT 8 and ACT 8 (section 6.6).
- ALT 1's ESA stops at the missed approach point (section 10).
- The Direct To cancels the approach mode, which the core's mode controller arms from this session on (section 9a).
- The audit rows of session 18 built (section 11); the roadmap's "Left for later" under session 18 done (section 14).
- Render tests that hold the lists, and approaches of several kinds loaded, changed and deleted (the block's "Done
  when").

**Non-goals**

- **Flying the approach** (session 19): the GPS APR switch and its lamps ARM and ACTV, `No Apr` / `In Fpl`, the
  approach messages, the page that asks which use of an approach waypoint is meant at a Direct To, `If Required Select
  OBS`, the variation of a published approach, and the flight tests of the modes. **But the modes run from this
  session on** (the maintainer, 2026-12-10, section 9a): the core's `ModeController`, which the KLN 89 ticks, arms an
  approach in FPL 0 by itself within 30 NM of its airport and activates it 2 NM before the FAF, with the scale changes,
  as the real unit does (5-2, 5-3).
- **`MOVE ?` on a DME arc's entry** (session 19, the roadmap's "DME arcs with their intercept and its recomputation").
  An approach with an arc loads now (the maintainer, 2026-12-10): its entry is the intercept computed at the load, as
  the trainer showed it (`D088Ui` from the aircraft's radial), and until session 19 CLR on the entry gives `Invald` /
  `Del` like any approach row, where the real unit asks `MOVE ?`. Its `No` / `Intcpt` stays with session 19.
- APT 7, SIDs and STARs (session 20). APT 7 is a placeholder slot (section 6.1); the SID/STAR half of `SidStar.ts`
  moves along unused.
- The mirror of FPL 0 in the sim's flight planner and the EFB (session 21).
- No search by name (CLAUDE.md, "The target").

**Anti-goals**

- A visible change to the released KLN 90B. Every cut and move is behavior-neutral, and the KLN 90B's tests pass
  unchanged but for their imports (the root CLAUDE.md).
- A core class that branches on the unit. What differs (the names, the suffix glyphs, the airport at a load) is the
  unit's.
- A KLN 89 text carried over from the KLN 90B without its evidence: every text here is the trainer program's
  (section 11), its cells the trainer check's.

## 3. Evidence and decisions

- **The guide:** 3-52 (APT 8), 5-1 (approval, `D Base Expire`), 5-5 to 5-10 (selection, the plan with an approach,
  the suffixes, the fence, change and delete, the power-off), 4-1 and 4-6 (20 en route waypoints, FPL 0 up to 35 with
  procedures, deletion from the start), appendices B and C.
- **The trainer record** (older blocks): the replace question and its keys (#274), the insertion in front of the last
  occurrence of the airport (#480), no airport added when it is not in FPL 0 (#536, the KLN 89 differs from the
  KLN 90B), `Invald Add` / `Invald Del` on approach rows and on an arc's end fix (2026-11-26, 2026-11-28), the inner knob
  on the header opens an en route entry in front of it (T27), a second CLR on `DELETE APPR?` returns to `CHANGE APPR?`
  (T26), the limits of 20 en route and 35 in all (#221, #222), a load ends on FPL 0 with the cursor off, also from ACT 8.
- **The trainer check of this session** (2026-12-10), what it settled:
    - `D Base` / `Expire` comes only when CRSR turns the cursor on on APT 8 (or APT 7, ACT 8) with an expired data base,
      about 5 s, reverse video, cells 0 to 5 of status rows 2 and 3; it blocks and delays nothing.
    - A load past 35 asks one question with the count (`Delete 2 Wpts` / `to Make Room` / `in Flight Plan` /
      `CONTINUE?`); ENT deletes that many waypoints from the start of FPL 0 and loads, CLR cancels and loads nothing; a
      deletion that would reach the active waypoint refuses with `Fpl Is` / ` Full `. No message names the deleted
      waypoints.
    - An en route waypoint right before the approach that equals its first waypoint is deleted, with `UG    Deleted` /
      `From FPL 0`; any other duplicate stays, with `Redundant WPTs In FPL` / `Edit Enroute WPTs` / `As Necessary`.
    - CAL 1 and CAL 2 in Fpl mode run over the whole plan, approach and missed approach included.
    - The cells of every screen; ACT 8 shows `A` where APT 8 shows `IAP`; the suffixes are the plain lowercase
      glyphs `i f m h`; `CHANGE APPR?` opens APT 8 with the cursor on the loaded approach and without `D Base Expire`.
    - The program's texts (section 11), among them an airport question (`Add Approach And` / `Airport to Fpl 0`) that the
      unit never asks (#536).
- **The maintainer's decisions** of 2026-12-10:
    - `SidStar.ts` moves to the core whole (approach A, section 4).
    - Approaches with a DME arc load in this session (section 2).
    - ALT 1's ESA stops at the missed approach point, as the KLN 90B's does (section 10).
    - The trip of CAL 1 and CAL 2 stays over the whole plan: the trainer showed it, so the roadmap's question closes
      without a change.
    - The approach modes arm and activate by the core's rules from this session on, with no option to hold them off;
      the Direct To's cancel of the approach mode comes here (section 9a).

## 4. Approaches

- **A. Move `SidStar.ts` whole to the core, its texts cut out. Chosen** by the maintainer. Cuts in the KLN 90B first
  (the receiver and the navigation state by the core's interfaces, the names and suffixes into a texts object the unit
  passes), then the move of the file with its tests. The SID/STAR half comes along unused until session 20: a little
  early, but splitting the file would lose its history in git and be joined again in session 20. The cost: the cuts
  touch a file of 955 lines the KLN 90B relies on, held by a test of 2164 lines that must pass unchanged.
- **B. Move only the approach conversion into a new core file.** Closer to "on demand", but git sees a new file, the
  two halves share the duplicate filter and the arc conversion, and session 20 joins them again. Rejected.
- **C. Copy the conversion into the KLN 89.** Rejected: the conversion is the same for both units, and every fix of it
  (#376, #382, #220, the arc fixes) would be needed twice.

## 5. The core: cuts and moves

Each step a commit of its own, in this order, each with the KLN 90B's tests green and unchanged but for imports.

1. **Cut the receiver.** `SidStar` takes the core's `NavGps` (`klncore/src/data/navdata/NavSensors.ts`) in place of
   `Sensors`: the constructor's second parameter and `recalculateArcEntryData(leg, gps)`. It reads only `coords` and
   `getTrackTrueRespectingGroundspeed()`, which `NavGps` has. `KLN90BCore` passes `sensors.in.gps`; the callers of
   `recalculateArcEntryData` pass the same.
2. **Cut the navigation state.** `getVorIfWithin30NMOfArc` takes the core's `NavState`, of which it reads only
   `activeWaypoint` and `distToActive`.
3. **Cut `roundBearing`:** import it from the core's `data/navdata/Bearing.ts`, which `Coordinates.ts` only re-exports.
4. **Cut the texts.** `formatApproachListName`, `formatApproachName`, `getRunwaylessApproachName` and `getWptSuffix`
   move to the KLN 90B's `data/navdata/ProcedureTexts.ts`, and their callers (`FlightplanListItem.tsx`, `Apt7Page.tsx`,
   `Apt8Page.tsx`, `SuperNav1Page.tsx`, `SuperNav5Left.tsx`, `SuperNav5DirectToSelector.tsx`) import them from there.
   `SidStar` takes, beside the facility client and the receiver, a texts object the unit passes (`ProcedureNames`):
   the name of an approach (`approachName(app, airport)`) and the name of a SID or STAR (the KLN 90B's `ARRV4-Æ` with
   the STAR glyph of its font, `SidStar.ts:672`; the KLN 89's `TRUDO1-STAR`, the trainer check), which fill
   `ProcedureInformation.displayName` of the converted legs. The KLN 89 passes its SID/STAR name now, unused until
   session 20. The tests of `SidStar.test.ts` that hold the KLN 90B's names (`SidStar approach names`, the suffixes, and
   the name assertions inside the conversion tests, such as `'R27L-KPRC'` and `'ARRV4-Æ'`) move to a
   `ProcedureTexts.test.ts` of the KLN 90B, which converts through `SidStar` with the KLN 90B's names; what moves to
   the core passes a texts object of the test's own and asserts no unit's name.
5. **Move `SidStar.ts`** to `klncore/src/data/navdata/SidStar.ts`, with `SidStar.test.ts` to `klncore/test/` and
   `kln90b/test/unit/harness/procedures.test.ts` (the procedures harness test, which the roadmap's "Left for later"
   kept in `kln90b` until this move) to the core's tests. Comments get their guide names (`KLN 90B 6-4`), and the
   KLN 89's pages where they agree (klncore/CLAUDE.md).
6. **Move `procedureAirportIndex`** (`services/FlightplanUtils.ts`, #480) to the core's `FlightplanEdit.ts`, with its
   tests. `moveArcEntry` stays in the KLN 90B (session 19 decides).

Should a cut find that a type-only import still forms a cycle or another unit dependency, the builder cuts it the same
way and says so in the commit.

## 6. APT 8 and ACT 8

### 6.1 The slots

- APT 8 exists only on a unit approved for approaches (`Approval.Approach`, 5-1; the roadmap), as on the KLN 90B
  (`KLN 90B 3-49`). The guide does not say what an en route unit shows; it is left out there. `buildPageTree(props)`
  builds the APT slots by the approval, as it builds the OTH slots by the configuration.
- **APT 7 is a placeholder** naming session 20, on every approval (5-1: an en route unit has SIDs and STARs), so that
  the order is the bezel's and APT 8 is one click counter-clockwise from APT 1 (5-5, the video).
- ACT 8 is APT 8 among the ACT pages of an airport (`ActPage`'s `APT_PAGES`), with the same approval rule, and APT 7's
  placeholder before it.

### 6.2 The approach list (APT 8)

`Apt8Page`, a waypoint page of the APT type (`AptPage`), with the type's ident, its rank and the active arrow:

```
 cells  7  8-12   18-20
 row 0  >  KUGN    IAP       (ACT 8: the plan's number in cell 9, the ident from 11, `A` in cell 18)
 row 1     1 NDB   23        number cell 8, type cells 10-15, runway or letter from cell 16
 row 2     2 RNAV  05
 row 3     ...               more than three: the last approach pinned on row 3, the rest scrolled above it
```

- The list is the airport's approaches that the core's `SidStar.isApproachRecognized` keeps, those to a runway first,
  then the circling ones, each part in the alphabetical order of the names as shown (ruling R6 of the build: the
  trainer listed KAUW as `VOR/D 12`, `NDB- B`, `VOR- A`, which no plain alphabetical order of the names gives; 3-52's
  "alphabetical" holds within each part). The name is the KLN 89's: the type in six cells (`GPS`, `RNAV`, `VOR`,
  `VOR/D`, `NDB`, `NDB/D`; a circling approach the type with a hyphen, `VOR-`, `NDB-`) and the runway or the letter from
  the seventh (the trainer check). The sim's `RNAV` type shows as `RNAV`, its `GPS` as `GPS` (the builder's call,
  below).
- An airport without one: `No Approach` / `In Data Base` / `For This Airport` on rows 1 to 3 (the trainer, 2026-12-06;
  the program's texts), and the cursor has no list stop.
- CRSR puts the cursor on the first approach, the Ent prompt shows; the outer knob moves it, the inner knob does not
  (the trainer check); ENT selects. CLR on the list does nothing.
- The stops (the trainer check's follow-up): on APT 8 the outer knob counter-clockwise from the first approach goes
  through the ident's cells, last to first, to the mode field `Leg`, where it stops; clockwise back through them and the
  approaches, stopping on the last approach. On ACT 8 the ident is no stop (its fields are read-only there, #546): from
  the first approach straight to `Leg`. The ACT scan with the pulled knob steps through the approach's waypoints as
  plan waypoints, with their INT or NDB rows (`4 RW23m T`), as today.

### 6.3 The IAF list

ENT on an approach with two or more transitions shows the IAF list; with one or none the step is skipped (5-5, the
trainer). Row 0 the approach's name and airport (type cell 8, runway cell 14, airport cell 19), rows 1 to 3 `IAF` in
cell 9 on row 1, the number in cell 13 and the IAF's ident from cell 15, the last pinned on row 3. Only initial approach
fixes are offered (the maintainer's ruling for the KLN 90B, `procedure-transition-required`; the conversion's rule). ENT
picks one, CLR goes back to the approach list with the cursor on the chosen approach (#273).

### 6.4 The preview

The core's `getKLNApproachLegList` converts the approach from the chosen IAF; the preview shows row 0 as the IAF list,
rows 1 and 2 the waypoints (the number in cell 8, the ident with its suffix from cell 10), **row 2 always the last
waypoint**, row 1 scrolling, and row 3 `ADD TO FPL 0?` from cell 9 with the cursor on it and the Ent prompt. The outer
knob counter-clockwise moves the cursor onto the waypoints from the last upward (the trainer check). CLR goes back to
the IAF list, or to the approach list when the step was skipped, the choice kept.

### 6.5 The questions after `ADD TO FPL 0?`

- **FPL 0 holds an approach** (also the same one, and also when the new airport is not in FPL 0): the replace question,
  row 0 the preview's, row 1 `Replace Existing` cells 7 to 22, row 2 `Approach` from cell 11, row 3 `APPROVE?` from cell
  11, a flashing prompt. ENT loads in place of the old approach; CLR returns to the preview with the cursor on `ADD TO
  FPL 0?`, the old approach kept (the trainer, #274).
- **The load needs room** (section 7.3): the room question on the page area, row 0 ` Delete 1 Wpt` or `Delete n Wpts`
  (`Delete` from cell 8, the count from cell 15, `Wpt`/`Wpts` from cell 17), row 1 `to Make Room` from cell 8, row 2
  `in Flight Plan` from cell 7, row 3 `CONTINUE?` from cell 10, underlined. ENT deletes and loads, CLR returns to FPL 0
  with nothing loaded (the trainer check). It is a page class of its own, not the en route `FplMakeRoomPage` (`Delete 1
  Wpt` / ... / `Continue?`), by the maintainer's rule of distinct pages per context; the two may share an abstract base.
- When both apply, the replace question comes first, and the room is judged on the plan without the old approach.

### 6.6 `D Base` / `Expire`

When CRSR turns the cursor on on APT 8 or ACT 8 while the data base is not current (the core's `Database`), the
scratchpad shows `D Base` / `Expire` for its usual time; nothing is blocked. Not when `CHANGE APPR?` opens APT 8, and
not at the later steps (the trainer check).

### 6.7 How the steps are built

The steps are pages pushed on the page stack over APT 8 (or ACT 8), as the approval and the Duplicate Waypoint page
are, one class per step (`ApproachIafPage`, `ApproachPreviewPage`, `ApproachReplacePage`, `ApproachMakeRoomPage`; the
builder may name them otherwise). A load, from APT 8 or ACT 8, closes every pushed page and shows FPL 0 with the cursor
off, scrolled to the active leg (the trainer, #274; 2026-11-30). The selection's state (the airport, the approach, the
IAF, the converted legs) belongs to the pushed pages, not to the type's state: a page change away drops it, as the
approval's does.

### 6.8 `CHANGE APPR?`

ENT on `CHANGE APPR?` of FPL 0 shows APT 8 of the approach's airport with the cursor on the loaded approach (the
trainer check; 5-9), the airport becoming the APT type's waypoint as a waypoint called up does. From there the steps
run as above, and the replace question comes at the end.

## 7. The load

The KLN 89's load is its own function over the core's pieces (`data/ApproachLoad.ts` or similar), because it differs
from the KLN 90B's: no airport added, a room question with the count, the adjacent duplicate deleted.

### 7.1 Where the approach goes

- In front of the **last** occurrence of the airport in FPL 0, whatever leg is active (#480; the core's
  `procedureAirportIndex`, moved in section 5).
- An airport not in FPL 0: the approach is appended at the end, **without** the airport and without a question (#536;
  the program has the KLN 90B's question but the unit never asks it). An empty FPL 0 gets only the approach.
- A replace removes the old approach's legs in the same batch (`removeProcedure(APP)`), so that the plan publishes once;
  an airport that was not in FPL 0 and came with nothing stays out, and an airport kept by the old approach stays.

### 7.2 Duplicates

- **The adjacent duplicate:** when the en route waypoint right before the insertion point is the approach's first
  waypoint (the same ICAO), it is deleted from the plan and a one-time message `XXXXX Deleted` / `From FPL 0` is posted,
  the ident left-aligned in five cells (`%-5.5s`, B-1, the trainer check). The approach's copy stays. No question.
  **Also when it is active** (the trainer check's follow-up, one run each, high): the load is not refused for it (where room is needed as well, the core's room rule, which never deletes the
  active waypoint, refuses with `Fpl Is Full`: ruling R5 of the build, no trainer reading), and
  the active waypoint moves to the approach's copy. A Direct To to it, from its FPL 0 row or typed on the Direct To
  page, becomes a Direct To to the approach's first waypoint (`UGi`); a plan leg to it stays a plan leg from the same
  from waypoint to the approach's first waypoint (`ADAME` to `UGi`, the leg mark across the header row). The trainer's
  DTK changed by 7 degrees in all three cases although the fix is the same; that is the approach waypoint's published
  variation (4-47, session 19), and the `GPS Course is` it posted after the Direct To cases follows from that change by
  the 5-degree rule. Until session 19 the DTK does not change and no course message comes (ruling of the build, Task 7). The core's rules give
  this already: a Direct To whose target is deleted moves to another copy of it (#544), and an edit that deletes the
  active waypoint activates the nearest leg (#551), which is the leg to the approach's copy while the aircraft is on the
  old leg. The tests pin the trainer's outcomes; the load adds code only where they fail.
- **Redundancy:** when any other en route waypoint of FPL 0 equals a waypoint of the approach (the core's
  `SidStar.hasDuplicates` over the USER legs), both stay and a one-time message `Redundant WPTs In FPL` / `Edit Enroute
  WPTs` / `As Necessary` is posted (B-5). An IAF and a FAF on the same fix are one waypoint of the approach and raise
  nothing. It is judged on the plan after the adjacent deletion and before the room's deletion: the trainer posted it once
  when the duplicate was among the waypoints the room deleted (medium; the builder keeps that order).

### 7.3 Room

FPL 0 holds 20 en route waypoints and 35 in all (`KLN89BFlightplanSizes`). The approach's legs count only toward the
35. The core's `roomSteps` gives the waypoints that must go from the start of FPL 0 (never one of the active leg or the
Direct To target): none loads at once; some ask the room question with their count; null refuses with the scratchpad
`Fpl Is` / ` Full ` and loads nothing (the trainer check; whether the from waypoint of a plan's active leg blocks as a
Direct To target does was not observed, and the core's rule, which protects both, is taken). The deletion and the load
are one edit, after which the engine activates the nearest leg as after any edit of FPL 0 (#551). No message names the
deleted waypoints (the trainer check).

## 8. FPL 0 with an approach

### 8.1 The rows

The sequence the rows window over (`controls/FlightplanView.ts`) gains two kinds of row that are not waypoints: **the
header**, in front of the approach's first waypoint, and **the fence**, after its missed approach point. The window's
rules hold for them as for the waypoints; the last waypoint stays pinned in the bottom row.

```
 cells  7  8-9  10  11-15 16   18-22
        F   1   :   BAE        >Dis      en route: the colon
            NDB   23   KUGN               the header, cursor off: type cell 8, runway cell 14, airport cell 19
        T   3       UGi         144      approach: a blank separator, the suffix right after the ident
            4       UGf         144
            5       RW23m       147
        *NO WPT SEQ                       the fence: from cell 7, no number, no value; `>Dis` beside it on the top row
            6       UGh         147
            7   :   KUGN        151
```

- The numbers run on across the approach (5-9; the trainer check). The separator in cell 10 is `:` for an en route
  waypoint and a blank for an approach waypoint (`.` for a SID or STAR comes with session 20).
- **The suffix** (5-8): `i` the IAF, `f` the FAF, `m` the MAP, `h` the MAHP, the plain lowercase letters, right after
  the ident (`UGi`, `RW23m`; cell 16 only after an ident of five letters; corrected by the review of Task 6); a waypoint that is both IAF and FAF is `f` (the conversion's rule). The approach's other waypoints
  have none.
- The value column continues through the approach, the fence and the waypoints after it (the trainer check: the `Dis`
  column counts the missed approach leg).
- With the cursor off and the active leg the approach's first leg, the header takes the top row and the from waypoint
  is scrolled away, the leg's from mark drawn on the header row (figure 5-7; the trainer, 2026-10-15, #239). The
  builder takes the cells from the record.

### 8.2 The cursor

- The stops in order (the trainer check): `Leg`, the en route rows with `>Dis` among them as today, **the header**,
  each approach row, the en route rows after it, the blank end row. The fence is no stop.
- **The header:** with the cursor on it reads `CHANGE APPR?` from cell 8, underlined to cell 22. ENT: section 6.8. CLR:
  `DELETE APPR?`; ENT on that deletes the approach (`removeProcedure(APP)`, an edit) and leaves the cursor on the next
  row; CLR again returns to `CHANGE APPR?` (T26). The inner knob opens an en route entry in front of the header (T27),
  which the plan takes before the approach (the KLN 90B's #377).
- **An approach row:** the inner knob gives the scratchpad `Invald` / ` Add ` and opens nothing; CLR gives `Invald` /
  ` Del ` (the arc's entry too, until session 19). An en route row after the approach takes an entry and a deletion as
  any en route row.
- A Direct To from an approach row's cursor flies that copy of the waypoint (`shownFplIdx`, #493), as today.

### 8.3 Elsewhere

- **The status column** shows the active waypoint's suffix after its ident (`UGf`, `RW23m`, cells 0 to 5 of row 1; the
  trainer check).
- **NAV 1's leg line** and the other places that show a plan waypoint's ident: the builder follows the guide's figures
  of chapter 5 where they show the suffix, and shows none where no figure or reading does.
- A copy of FPL 0 into a numbered plan takes no approach waypoint (`Flightplan.load`, today), and `Use?` of a numbered
  plan replaces FPL 0 with the approach (today).
- **The approach is never stored:** `FlightplanStore` writes only the en route legs (today). A sim restart therefore
  loses it, which is the 5-minute rule's case.

## 9. The power-off

After more than 5 minutes off (5-7, 5-32; the core's `isLongInterruption`, the KLN 90B's rule, #423), the KLN 89's
`VolatileMemory` reset drops the procedure leg from the active waypoint, removes the procedures from FPL 0 and then
drops the Direct To, in the KLN 90B's order (`dropProcedureLeg`, `removeProcedures`, `dropDirectTo`). A shorter power-off
keeps the approach. `removeProcedures` is not an edit, so it activates no leg (the KLN 90B's).

## 9a. The approach modes until session 19

The KLN 89 has ticked the core's `ModeController` since session 8a, and the controller arms an approach in FPL 0 by
itself (`checkSwitchEnrToArmMode`: within 30 NM of the approach's airport), ramps the scale to 1.0 NM, and activates it
2 NM before the FAF (`checkSwitchAprArmToActive`) with the scale to 0.3 NM. That is the real unit's rule (5-2, 5-3,
figure 5-1), so the maintainer let it run from this session on rather than hold it off by an option (2026-12-10). NAV 1's
scale field shows the scale of the mode (`shownScale`, today), and `GPS APPROACH MODE` carries the mode (today).

What this session adds for it: **the Direct To cancels the approach mode** (`ModeController.deactivateApproach()`, as the
KLN 90B's Direct To page calls it; 5-4 step 5, a Direct To cancels APR ACTV; the roadmap's "Left for later" under session
19), and render tests that a Direct To in ACTV returns to ARM, the core's `deactivateApproach` (5-4 step 5 cancels APR ACTV;
the KLN 90B the same), while ARM stays ARM within 30 NM of the airport (ruling R9 of the build). What stays with session 19 and is written
into the roadmap's "Left for later" there: the GPS APR switch (no way to disarm until then), the ARM and ACTV lamps, the
messages of the modes, NAV 4's approach behavior (until then the map draws a DME arc as a chord and the missed approach
as straight legs, as it draws every leg), and the flight tests of arming and activation.

## 10. ALT 1's ESA

`data/AltitudeMinimums.ts` walks FPL 0 from the active leg **to the missed approach point** and no further, as the
KLN 90B's NAV 3 (`ActiveWaypoint.getFutureLegs`, which stops at the MAP; the maintainer, 2026-12-10). Without an
approach nothing changes. NAV 3's ETA and the fuel pages' destination already take the core's `getDestination()`, which
stops at the MAP. The trip of CAL 1 and CAL 2 stays over the whole plan (section 3); a test holds it with an approach.

## 11. Texts and the audit

All from the trainer's program (the trainer check, section 6 of its report):

| Text | Where |
|---|---|
| `%-5.5s Deleted` / `From FPL 0` (B-1) | a one-time message of the load (section 7.2) |
| `Redundant WPTs In FPL` / `Edit Enroute WPTs` / `As Necessary` (B-5) | a one-time message of the load |
| `D Base` / `Expire` (C) | the scratchpad, section 6.6 |
| `Invald` / ` Add `, `Invald` / ` Del ` (C) | the scratchpad, section 8.2 |
| `Fpl Is` / ` Full ` (C) | the scratchpad of a refused load, as built in session 10 |
| `IAP`, `IAF`, `No Approach`, `In Data Base`, `For This Airport`, `ADD TO FPL 0?`, `Replace Existing`, `Approach`, `APPROVE?`, ` Delete 1 Wpt`, `Delete   Wpts`, `to Make Room`, `in Flight Plan`, `CONTINUE?`, `CHANGE APPR?`, `DELETE APPR?`, `*NO WPT SEQ` | the pages |

The roadmap's audit rows of session 18 (`XXXXX Deleted` / `From FPL 0` with session 20, `Redundant WPTs In FPL`,
`D Base` / `Expire`, `Invald` / `Add` and `Del`) become built, with their files.

## 12. Tests

- **The core:** the moved `SidStar.test.ts` and procedures harness test, unchanged but for imports; `procedureAirportIndex`'s
  tests with it.
- **The KLN 90B:** its whole suite unchanged but for imports, and the name tests in `ProcedureTexts.test.ts`.
- **The KLN 89, render:** a procedures fixture in its harness over the core's `testing/navdata/procedures.ts`
  (approaches of the kinds the guide names: a GPS or RNAV approach with one IAF, an NDB approach whose IAF, FAF and MAHP
  are one fix, a VOR/DME approach with several IAFs and a DME arc, a circling approach, an airport without approaches),
  and a `FrontPanel` helper that loads one. Then:
    - APT 8's list, its pinned last row, its names and cells, the empty text, the approval rule (no APT 8 en route), APT 7's
      placeholder; ACT 8's row 0 with `A`.
    - The steps: the IAF list and its skip, the preview's pinned row and scrolling, CLR back through every step with the
      choice kept, the replace question with ENT and CLR, `D Base` / `Expire` at CRSR only.
    - The load: in front of the last occurrence of the airport, appended without the airport, onto an empty plan, the
      adjacent duplicate and its message, also active (a Direct To and a plan leg carried over to the approach's copy), `Redundant` and its order against the room, the room question with 1 and with
      2 waypoints (ENT and CLR), `Fpl Is Full` when the active waypoint would go, the load from ACT 8 ending on FPL 0.
    - FPL 0: the header off and on, `CHANGE APPR?` to APT 8 on the loaded approach, `DELETE APPR?` and the second CLR,
      the numbers and separators, the suffixes, the fence and its row, the stops, `Invald Add` / `Del`, an entry in front
      of the header and after the approach, the status column's suffix, the arc approach's entry ident.
    - The power-off: the approach kept over 1 minute and over 299 s, dropped after 6 minutes (the KLN 90B's cases).
    - ALT 1's ESA stopping at the MAP; CAL 1's Fpl trip over the whole plan with an approach.
    - A Direct To in ACTV returns the mode to ARM, and ARM stays ARM (section 9a).
- **Mutation** by the reviewers, as always; the expectations of names and cells are literals from the trainer check.

## 13. The commits

The cuts and moves of section 5, each a commit; then the KLN 89's code with its tests (a few commits by part: APT 8 and
its steps, the load, FPL 0's rows, the power-off and the ESA); the documents (CLAUDE.md, `docs/architecture.md`,
`klncore/CLAUDE.md`, the roadmap's block and its audit rows, `kln90b/docs/architecture.md` where `SidStar` is named).

No tick cost: the conversion runs once per ENT, in the input's async handler, as the KLN 90B's; nothing new runs in a
tick but the rows of FPL 0, which compute no more than today.

## 14. "Left for later" under session 18

- ALT 1's ESA: done, section 10.
- CAL 1 and CAL 2 with an approach: stays over the whole plan (the trainer check), a test holds it.
- The temporary waypoints of "Session 18 or 20": the conversion adds no waypoint to the repository (the arc's entry is
  a facility of the leg alone), so the entry moves to session 20 unchanged.
- `kln90b/test/unit/harness/procedures.test.ts`: moves with `SidStar.ts` (section 5).
- Under session 19: "The Direct To page calls no `deactivateApproach()`" is done here (section 9a); new entries are the
  modes running without the switch and the lamps, and NAV 4 drawing an approach's arc and missed approach as straight
  legs (section 9a).

## 15. Calls of the design and left to the builder

- **Calls (the design's, for the maintainer to check):** the sim's `RNAV` approach type shown as `RNAV`, its `GPS` type
  as `GPS` (the guide names both; APT 3's approach row shows `GPS` for both, session 5's call, which this does not
  change); no APT 8 on an en route unit; APT 7 a placeholder on every approval; the steps as pushed pages whose
  selection a page change drops; the room judged after the replace; the redundancy judged before the room's deletion
  (one medium trainer reading); the core's room rule protecting the from waypoint of the active leg too.
- **Left to the builder:** the page id while a step is pushed, and what CRSR and the outer knob with the cursor off do
  there (the pattern of the pushed pages: a page that does not handle a knob is popped and the knob dispatched again);
  the suffix on NAV 1 and other pages (section 8.3); the names of the new classes and files; the alphabetical order's
  exact key (the name as shown).
