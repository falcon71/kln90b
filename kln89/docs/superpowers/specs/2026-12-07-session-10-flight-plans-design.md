# Sessions 10 and 11 of the KLN 89: the flight plan pages, and flying the flight plan

Written on 2026-12-07 on the branch `kln89-session10-flightplans`, from the brainstorming with the maintainer on
2026-12-07. Page numbers like `4-5` are pages of the *KLN 89/89B Pilot's Guide*. A file named without a project
(`FlightplanUtils.ts`) is a file of the KLN 90B in `kln90b/src/`.

## 1. Intent

The pilot creates, edits, stores and activates flight plans, and the unit flies FPL 0. Today FPL 0 is an empty plan the
boot builds and never fills, the FPL and ACT page types are placeholders, and the only navigation is a Direct To. After
this session the KLN 89 has its 25 numbered plans and FPL 0 with the operation of chapter 4 of the guide, keeps them
over a power cycle, flies the active plan with its sequencing, turn anticipation and alerts, and shows its waypoints on
the ACT pages.

**The decisions of the maintainer** (2026-12-07):

- **Sessions 10 and 11 are one session,** with session 10's part built first as a complete stop point: if the session
  runs long it ends there, and session 11 stays as the roadmap has it. The roadmap gets one row, "10 and 11".
- **The whole column of FPL 0 comes in this session,** with its live values (Dis, ETE, ETA, Dtk), where the roadmap had
  the live values in session 11.
- **The auto-scroll of FPL 0 with the active leg and the ACT pages' scan through FPL 0 come in this session.**
- **One flight plan store in the core for both units, and no V1 format any more** (#575): the KLN 90B's V1 format of the
  user waypoints and flight plans is dropped, and `userDataFormat` defaults to 2. Stored data that cannot be parsed,
  whatever the format says (V1 data among it), is wiped and the pilot is told with `USER DATA LOST`; the release notes
  ask pilots to start 2.3 once before the upgrade.
- **The KLN 89 handles unparsable user data as the KLN 90B does:** it wipes its user waypoints and plans and posts
  `User Data Base Lost` (B-2). That is error handling with the real unit's message, not the failure system, so it comes
  now (the roadmap had the message after the first release; the close corrects it).
- **A hung restore keeps the stored plans** (option a of the builder check): the KLN 89 boots with empty plans, but its
  slots are not written over; a plan the pilot edits in that session overwrites only its own slot, and the next normal
  boot brings the others back. A late answer and its messages are dropped, and nothing reports lost data. The KLN 90B
  never wipes on a hang (its boot waits for the call, #416), so it needs no change for this.
- **The scope of section 2 is right.**

## 2. Goals, non-goals, anti-goals

**Goals of session 10's part (the stop point)**

- The 26 plans in the volatile memory and in the KLN 89's own storage, restored at the boot under the hang limit, with
  `WPT xxxxx Deleted` and `Other WPTs Deleted` for waypoints the database no longer has.
- FPL 1 to FPL 25: the header commands `Use?`, `Use? Inverted?`, `Copy FPL 0?`, `Delete FPL?`; the column `Dis` /
  `Dtk`; creating, inserting and deleting waypoints; the make-room question and `Fpl Is Full`; deleting a plan; copying
  FPL 0; activating a plan, also inverted.
- FPL 0: its rows, the blank end position, the leg symbol, the column with its four choices and their live values, the
  auto-scroll with the active leg, the same editing, and `Delete FPL?`.
- The page that asks whether a waypoint is flown en route or as a SID/STAR waypoint (4-3).
- The ACT pages (4-11) with their scan through FPL 0.
- OTH 4's plan number and the refusal `Used` / `In Fpl` (3-65).
- The entries of "Left for later" under session 10 (section 13).
- Keyboard mode on every new field.

**Goals of session 11's part**

- SET 4, turn anticipation enabled or disabled (4-10).
- NAV 1's line 1 for a plan leg (the from ident, the leg symbol, the to ident).
- The course message at a change of the desired track by sequencing.
- A Direct To to a waypoint of FPL 0 and its return to the plan; the Direct To default from the cursor on FPL 0 (3-33).
- Flight tests of sequencing, turn anticipation, the alert before a turn and a Direct To inside the plan.

**Non-goals**

- Procedures (sessions 18 to 20): no approach, SID or STAR in a plan, so no procedure header, no `.` or blank separator,
  no `Invald Add` / `Invald Del`, no 35-leg limit in use, no `*NO WPT SEQ`. The model keeps its procedure code, and the
  KLN 89 passes its sizes, so the limits come for free later.
- OBS mode (session 13): the `OBS` choice of the column is built (it is part of the column), but nothing switches the
  mode yet, so it is tested through the engine's state only. The mode field `Leg` as a cursor stop and CRSR on the OBS
  course stay with session 13.
- `Adj Nav Crs to`: the message of a course the unit can read is session 13's (its "Left for later"); the course message
  at a turn is `GPS Course is`, as after a Direct To.
- The NAV 4 map (session 12), VNAV (session 14), the flight planner's mirror and the EFB route (session 21).
- Temporary waypoints: the KLN 89 has none; the region filter of OTH 4 comes with them (section 13).

**Anti-goals**

- A V1 cell read as V2. V1 data must fail the parse and be wiped, never turn into nonsense ICAOs that then show as
  `WAYPOINT x DELETED`. The KLN 90B's V2 readers today cut a string into cells of 19 characters and take what is left
  as the trailer without checking either, so the parse of #575 is strict: every cell must have the form of a V2 ICAO
  string, the trailer must decode, and a user waypoint slot must have all of its fields; a test feeds real V1 strings
  of both kinds and holds the wipe.
- A KLN 90B behavior changed by a cut or a move. Only #575 changes the KLN 90B, in its own commit.
- A plan edit that does not reach the engine: every change goes through the core's `Flightplan` methods, so that
  #551 (an edit of FPL 0 activates the nearest leg) and the storage follow it.
- A boot that hangs on the plans: their restore runs under the same hang limit as the last active waypoint.

## 3. Evidence

- The guide: 4-1 to 4-14 (flight plans, FPL 0, the ACT pages, the column), 4-3 (the waypoint type page), 4-9 to 4-10
  (turn anticipation, SET 4, the alert), 3-33 to 3-35 (the Direct To default and cancel), 3-65 (OTH 4), appendices B
  and C.
- The trainer record: the many FPL checks made for the KLN 90B (#218, #241, #242, #253, #297, #310, #317, #318, #319,
  #356, #374, #385, #538, #544, #551, #552, #553, #554, #555), all on a KLN 89, and **the check of this session**,
  2026-12-07 (session 10, flight plan pages), with its report `docs/kln89-trainer-data/2026-12-07/report-session-10-fpl.md`.
  It answered what the guide and the record left open: the make-room question and `Fpl Is Full`, CRSR's first field
  on FPL 0, the outer knob's stops, the rows with the cursor off, the cells, the column's values, the ACT scan, the
  `OBS` column off the plan, and `Delete FPL?` on FPL 0.
- The videos of real units (the maintainer's local notes): the column's label on the first list row, the choice shared
  by the numbered plans and FPL 0's own choice, `Copy FPL 0?` with the cursor off.
- **Where the guide and the trainer disagree, the trainer wins** (CLAUDE.md): a full numbered plan asks the make-room
  question (the guide, 4-5, says only a plan of fewer than 20 can take a waypoint); OTH 4 refuses at once without the
  delete question; CRSR on a numbered plan with waypoints goes to `Use?` (4-4 is not consistent with itself).

## 4. Approaches considered

1. **Chosen: the engine shared, one store in the core for both units, the pages the KLN 89's own.** The room logic, the
   store with its loader, the fly-over trailer and rule, the usage lookup and the column values move to the core after
   cuts; the KLN 89 writes its pages after the KLN 90B's structure. The store is shared because the KLN 90B's V1 format
   goes (#575), which leaves no option that only one unit needs.
2. *The engine shared, the KLN 89's own storage* (a persistor of about 50 lines after the user waypoints' pattern).
   Rejected by the maintainer in favor of 1 once V1 can go.
3. *The column computed by the KLN 89 alone.* Rejected: the KLN 90B's three D/T pages already hold three near-identical
   copies of the calculation, and a fourth would make every fix four fixes.

## 5. The KLN 90B and the core

Each item is a commit of its own, in this order. A cut changes no KLN 90B behavior, a move changes no behavior, and the
KLN 90B's tests pass unchanged (beyond import paths and the arguments a cut adds; the close names any other change).

1. **`fixes #575`: drop V1.** `UserWaypointLoaderV1`, `UserFlightplanLoaderV1` and their tests go; the persistors read
   V2 only, and `userDataFormat` defaults to 2 (it is 0 today, which V1 data shares with a fresh install: the setting
   came long after V1). Data that cannot be parsed, whatever the format says, makes the restore fail, and the KLN 90B's
   existing path of a failed restore follows: empty plans, and no user waypoints when a user waypoint slot failed (they
   are kept when only a plan slot failed), the empty state written, the format set to
   2, and `USER DATA LOST` posted, the message of a lost user memory (#461). A fresh install has empty slots, which parse,
   so it posts nothing. A waypoint the database no longer has is no parse failure (`WAYPOINT x DELETED`, as today). Where the
   KLN 90B's remarks depend on V1 (`RemarksManager.migrate`, #562), the builder checks whether the old remark format
   needs the V1 waypoints and keeps the remarks' own conversion unchanged unless it does; the design does not change the
   remarks.
2. **Cut and move the room logic** (`FlightplanUtils.ts`): `firstLegThatMustStay`, `roomSteps`, `deleteFrontLegs`,
   `insertLegIntoFpl`, `mayAddWaypointBefore` and `isArcEnd` take the core's `ActiveWaypoint` in place of `NavPageState`
   and the plan's own sizes in place of `KLN90B_FLIGHTPLAN_SIZES`, then move to
   `klncore/src/data/flightplan/FlightplanEdit.ts` with their unit tests, rewritten over the core's fakes
   (`klncore/testing/nav/fakeNav.ts`). `moveArcEntry` and `procedureAirportIndex` stay in `kln90b` (procedures).
   **Their rule is the trainer's:** `roomSteps` refuses when a leg to delete is the Direct To target or the from leg of
   the active leg, which is what the trainer showed for `Fpl Is Full` (section 8.6).
3. **Cut and move the store.** The KLN 90B's `UserFlightplanPersistor`, `UserFlightplanLoaderV2` and `Flightplanloader`
   become one core store, `klncore/src/data/flightplan/FlightplanStore.ts` (the builder may split the loader into a
   file of its own), after the pattern of `RemarksManager`: it takes the bus, a `UserSettingManager` of the slots
   `fpl0` to `fpl<n>`, the number of plans, the sizes, and the messages to post (a strategy: the KLN 90B posts
   `WAYPOINT x DELETED` / `OTHER WAYPOINTS DELETED`, the KLN 89 `WPT xxxxx Deleted` / `Other WPTs Deleted`). The slot
   format is the KLN 90B's V2: the plan's USER legs as V2 ICAO strings of 19 characters, then the fly-over trailer. The
   literal 30 of `Flightplanloader` becomes `sizes.enRouteLegs`, the literal 26 the number of plans. The KLN 90B's
   `console.log` of every write is not kept.
4. **Move the fly-over trailer** (`FlyOverTrailer.ts`, no imports) beside the store, with its test.
5. **Move the fly-over rule** (`services/FlyOverWaypoints.ts`, `isSidStarFlyOver`, #77) to
   `klncore/src/data/navdata/`, with its test and the procedures harness it needs (`test/harness/navdata/procedures`)
   moved to `klncore/testing/navdata/`.
6. **Move the usage lookup:** `TemporaryWaypointDeleter.findUsageInFlightplans` as a free function into
   `FlightplanEdit.ts`; the KLN 90B's `TemporaryWaypointDeleter` and `Oth3Page` call it there.
7. **Cut and move the column values.** The KLN 90B's D/T pages (`Dt1FplPage`, `Dt2FplPage`, `Dt3FplPage`) each compute
   the values beside a plan's waypoints. One pure function in `klncore/src/data/flightplan/FlightplanColumn.ts` takes
   the plan, whether it is FPL 0, the navigation state, the mode controller (the DTK or the OBS course), the variation
   and the groundspeed, and gives per leg the distance (cumulative), the ETE and the DTK, each null where the unit shows
   nothing or dashes. The three pages call it; their output is unchanged. The ETA is the ETE added to the time, which
   each unit formats itself. The function computes nothing it is not asked for: it is called in display ticks, so it
   allocates no per-leg objects beyond its result and computes only the rows shown (the builder decides how; the cost
   rule of the root CLAUDE.md).

The order may change where an import requires it (the builder's call), as long as each cut precedes its move.

## 6. The plans in the KLN 89

### 6.1 Storage

`settings/KLN89BUserFlightplans.ts`: the slots `fpl0` to `fpl25` (empty by default) and `flightplanFormat`, 1, for a
later change of the format, under the key prefix `KLN89.<ATC MODEL>.profile_1`, after `KLN89BUserWaypoints.ts`; its
manager joins `KLN89BSettingSaveManager`. The KLN 89 has no V1, so it has no conversion. FPL 0 is stored as the numbered
plans are (the KLN 90B stores it too; a real unit keeps it, the guide's 2-8 and the KLN 90B's video), without
procedures, which a later session drops after 5 minutes off (5-32). `test/render/Storage.test.ts` gets its case: the
KLN 90B's `fpl` keys of the same aircraft are neither read nor written.

### 6.2 The boot

`KLN89BCore` restores the plans after the user waypoints and before `NavState` is built, because FPL 0 is passed by
instance to `NavState`, `ActiveWaypoint` and `ModeController`. The restore is awaited under the hang limit together with
the last active waypoint (`HANG_TIME_MS`): a restore that has not answered by then fails the self test as the last
active waypoint's does, and the boot goes on with empty plans; a later answer and its messages change nothing. **The
slots are kept** (the maintainer, 2026-12-07): the empty plans are not written over them, a plan the pilot edits in that
session overwrites only its own slot, and the next boot that answers brings the others back; no lost data is reported.
So the store builds the plans from the slots and the boot takes them only when they answer in time (the store's API is
the builder's, as long as a late answer can neither replace a plan nor post a message). *Settled by the build:* the
plans and the last active waypoint race the limit together, so a hang of either drops both: a last active waypoint
that answered in time is dropped too when the plans hang. The 26 plan objects are
created once and never replaced; `VolatileMemory` holds them (`memory.flightplans`), and `memory.nav` gets
`flightplans[0]`. The order of the boot: the user waypoints, then the plans and the last active waypoint, then the
remarks' check of missing waypoints (#563), which reads neither.

**A waypoint the database no longer has** is dropped from its plan with `WPT xxxxx Deleted` (B-3), at most ten of them,
then `Other WPTs Deleted` (B-3), as the KLN 90B does. A plan of which nothing loads is empty. Moved waypoints (B-3,
`Position of _____ has Changed`) are not detected: the stored format has no position, and the KLN 90B does not detect
them either.

**Stored data that cannot be parsed** (a slot of the user waypoints or of the plans; the maintainer, 2026-12-07) is
handled as the KLN 90B handles a failed restore: a user waypoint slot that fails leaves the KLN 89 with no user
waypoints and empty plans, a plan slot that fails with empty plans and its user waypoints kept (the KLN 90B writes them
back, a correction of the plan's review); the empty state is written over the slots, and the unit posts
`User Data Base Lost` (B-2; the KLN 89's text of the KLN 90B's `USER DATA LOST`).
Today `UserWaypointPersistor` skips such a slot with a warning; that changes. Whether the remarks go with them is the
KLN 90B's rule as it stands (the builder reads `KLN90BCore.postUserDataLost` and its callers). The message is error
handling with the real unit's text, not the failure system, so it comes in this session.

### 6.3 The power-on

The plans are kept over every power cycle, so the power-on leaves them alone. The active leg comes back as the engine
restores it today (the last active waypoint and #551's nearest leg). The column choices go back to `Dis` at every
power-on (4-13), and the page states of section 7.9 are reset.

## 7. The flight plan pages

FPL 0 and FPL 1 to FPL 25 are slots of the page type FPL. FPL 0 (`Fpl0Page`) and the numbered plans
(`NumberedFplPage`, one class for the 25 slots, each slot a class of its own by `slotClass()`, as the tree requires)
share one list control, `controls/FlightplanList.tsx`, with a row control, `controls/FlightplanRow.tsx`; what differs
is passed in (the header row, the number of list rows, the column's choices and the default view), not branched on the
plan's index. The pages are the KLN 89's own after the structure of the KLN 90B's `FplPage` and `FlightplanList`.

### 7.1 Layout

Cells are counted 0 to 22; the page area is cells 7 to 22 (the trainer, 2026-12-07).

```
 numbered plan, cursor off                FPL 0, a leg active, cursor off
 col 7                     22              col 7                     22
     Use? Inverted?                            ┌ 1:KMKE      >Dis
      1:KMKE      >Dis                         └ 2:BAE         63
      2:BAE        118                           3:C29        118
     20:C29       1049                          20:KORD      1049
```

- **A waypoint row:** cell 7 the leg symbol (`leg-from` on the from row, `leg-to` on the to row, `leg-bar` on a row
  between them, which only a procedure's header makes) or, during a Direct To to a waypoint of the plan, the active
  arrow on the target's row (4-8, 4-12); the number right-aligned in cells 8 and 9, `:` in cell 10, the ident in cells
  11 to 15, the value right-aligned to cell 22.
- **The column's label** is `>` in cell 19 and the choice's name in cells 20 to 22. It stands on the top waypoint row
  and hides that row's value: row 0 of FPL 0, row 1 of a numbered plan.
- **The numbered plan's header** in row 0: `Copy FPL 0?` on an empty plan, also with the cursor off; `Use? Inverted?`
  on a plan with a waypoint; `Delete FPL?` during the question (cells 7 to 17 or 7 to 20).
- **The blank end position:** a row `n:_____` under the last waypoint, where a waypoint is appended (4-2, 4-9): shown
  while there is room on the page for it and the plan is not full (section 7.3). FPL 0 has no header and four list rows;
  a numbered plan three.
- **The leg symbol** shows only while the navigation is valid (4-8), and only on FPL 0. During a Direct To off the plan
  there is none.

### 7.2 The view with the cursor off

- **A numbered plan** shows its first two waypoints and its last one, or all of them with three or fewer, then the blank
  end position while there is room: with two waypoints `3:_____` (the trainer).
- **FPL 0 follows the active leg:** the from waypoint goes to the top row (the trainer record, 2026-10-07), the rows
  below follow in plan order, and the last waypoint stays on the bottom row (4-9); with three or fewer waypoints the
  blank end position shows under them. With no active leg, or a Direct To off the plan, FPL 0 shows from waypoint 1.
  During a Direct To to a plan waypoint the target goes where the to waypoint of a leg goes (one row below the top).
  This view is recomputed in every display tick while the cursor is off, so it follows the sequencing (session 11's
  scroll, taken into 10 by the maintainer).
- **A view the cursor scrolled stays** when the cursor goes off and on again (the trainer), until the active leg
  changes; then the auto-scroll takes over again (the builder's call how to detect it; a call, section 15).

### 7.3 The cursor and the knobs

- **CRSR** puts the cursor on: a numbered plan with waypoints `Use?`; an empty numbered plan the blank row 1 (it skips
  `Copy FPL 0?`, also right after `Delete FPL?`); FPL 0 with waypoints the column's label (the trainer: also scrolled
  and with an off-plan Direct To); an empty FPL 0 the blank row 1 (the trainer record #356; the trainer 2026-12-07).
  CRSR again turns it off. **With the cursor on**, the page bar and the inner knob belong to the field, as on every page.
- **The outer knob** walks the stops and never wraps (#218): on a numbered plan `Use?`, the whole header
  `Use? Inverted?`, row 1, the label, row 2, ..., the last row, the blank end position; on FPL 0 row 1 (the top visible
  row), the label, row 2, ..., the blank end position. The mode field `Leg` before row 1 comes with session 13; the
  knob stops at the first stop until then ("Left for later", session 13). **The label is the stop after the top
  visible row,** wherever the list is scrolled. Clockwise the cursor goes down to screen row 2 and then the rows above
  it scroll, while screen row 3 keeps the last waypoint until the cursor reaches it (the trainer); counter-clockwise the
  same upward.
- **The inner knob with the cursor off** pages through the plans: FPL 0, FPL 1, ..., FPL 25, and back to FPL 0 (the
  trainer). With the cursor on, the inner knob on a waypoint row or the blank end position starts an entry (7.4).
- **CLR with the cursor off** asks `Delete FPL?` (7.6). **CLR on a waypoint row** asks the delete question (7.5).
  **CLR on the label** steps the column's choice (7.8); the inner knob there does nothing, except on the ETA choice,
  where it steps the zone of SET 2, the label following (`>UTC`, one click on `>GST`), the cursor staying on the label
  (4-13; the trainer, 2026-12-07). Under the cursor the label keeps its underline and the `>` lit while the name goes
  dark on the dark tick, the look of a data field (`FieldLook.ts`).

### 7.4 Entering a waypoint

The row's ident field is a `WaypointEditor` over all types (`controls/editors/WaypointEditor.tsx`), with the fill-in,
the approval of the waypoint (the waypoint's page with the ident in reverse video and the Ent prompt; ENT accepts, CLR
rejects), the Duplicate Waypoint page, and the creation of a user waypoint from an ident nothing has (the creation page
pushed over the field, `UserWaypointCreationPage`; CLR there drops the entry row). These rules exist since sessions 4 to
6; the FPL row uses them as SET 1's field does.

- **Append:** the inner knob on the blank end position starts the entry (the first click gives the character of SET 5,
  with its fill-in; #374). ENT, ENT adds the waypoint at the end, and the cursor goes to the new blank end position
  (4-2). CLR during the approval returns to the blank position with the cursor on it (#310).
- **Insert:** the inner knob on a waypoint row opens an entry row in front of it and moves the rest down (4-5). ENT,
  ENT inserts it; the cursor goes to the waypoint after the inserted one (the trainer). The view does not jump (#319).
  The values of the entry row and of the rows after it show `----` while the entry is open (4-4 figures).
- **The waypoint type question** comes after the second ENT where section 8 says.
- **A full plan** (section 7.7) answers the first inner-knob click before any character.
- **Each change goes through `Flightplan.insertLeg`** (or the moved `insertLegIntoFpl` when room is made), so the
  engine's #551 and the store follow it.

### 7.5 Deleting a waypoint

CLR on a waypoint row turns it into the question `Del KMKE ?` (the `?` in a fixed cell after the five ident cells,
#318; the value stays). ENT deletes the waypoint, and the cursor goes to the waypoint that moved up (#242); CLR drops
the question. On the question the outer knob drops it and moves the cursor on (#317), and the inner knob opens an entry
in front of the waypoint (#317 b). The question is a prompt (`Button` look, 7.10).

### 7.6 Deleting a plan

With the cursor off, CLR shows `Delete FPL?` in row 0, flashing with the Ent prompt; the rows move down one, and on
FPL 0 the label goes to row 1 (the trainer). ENT empties the plan, CLR or any other key drops the question (4-7). On
FPL 0 the engine then has no leg: a plan leg that was active is dropped, a Direct To stays (the trainer, 2026-12-07; a
Direct To to a plan waypoint becomes one off the plan).

### 7.7 A full plan

A plan holds 20 waypoints (`KLN89B_FLIGHTPLAN_SIZES.enRouteLegs`). On a full plan there is no blank end position (#241),
and the first inner-knob click on a row, before any character:

- **refuses with `Fpl Is` / ` Full `** in reverse video over status rows 2 and 3 for about 5 s, plan, cursor and page
  unchanged, when waypoint 1 cannot go: it is the Direct To target or the from waypoint of the active leg (the trainer,
  2026-12-07; C-1; the moved `roomSteps` gives null);
- **otherwise asks the make-room question,** a page over the page area: ` Delete 1 Wpt`, ` to Make Room`,
  `in Flight Plan`, `  Continue?` (`Continue?` a prompt in cells 9 to 17, flashing with the Ent prompt). ENT deletes
  waypoint 1 and opens the entry row (the trainer: with the last ident used pending); CLR or CRSR cancels with the plan
  unchanged and the cursor kept; the knobs do nothing; it has no timeout (the trainer record, #385).

A numbered plan asks the same question (the trainer), where the guide says only a plan of fewer than 20 takes a
waypoint (4-5): the trainer wins. A numbered plan has no active leg, so it never refuses. The question is a page of its
own (`FplMakeRoomPage`), not shared with a later procedure's question (the maintainer's rule of distinct pages per
context).

### 7.8 The column

**The choices:** FPL 0 `Dis`, `ETE`, the ETA under the name of the zone of SET 2 (`UTC`, `EST`, ...), `Dtk`; in OBS
mode `OBS` in place of `Dtk` (4-13, 4-14; the trainer). A numbered plan `Dis`, `Dtk` (4-4). CLR on the label steps them
in this order and wraps. The numbered plans share one choice, FPL 0 has its own (the videos); both are volatile memory,
`Dis` at every power-on.

**The values** come from the core's column function (section 5, item 7):

- FPL 0, `Dis`: the distance to go to the active waypoint beside it, then cumulative along the plan; whole units of
  SET 8 (nm or km), right-aligned, four digits fit (the trainer: `1006`). `ETE`: `h:mm` from that distance and the
  groundspeed, `--:--` below the groundspeed the engine uses (the trainer: at 0 kt). The ETA: the time of SET 2's zone
  plus the ETE, `hhmm`, `----` where the ETE is dashed. `Dtk`: the leg's magnetic desired track, the active leg's DTK
  beside the active waypoint (#297), `nnn°` blank-padded as the unit's other bearings. `OBS`: the OBS course beside the
  active waypoint, `----` beside the others (4-14).
- Rows before the active waypoint, its from waypoint included, show nothing (the trainer; the videos).
- Nothing active, or the navigation flagged: dashes in the active row and after it (4-16 of the KLN 90B, figure 4-56;
  a call where the KLN 89's guide is silent, section 15). With no leg active at all, every row is dashed.
- A Direct To off the plan: `----` in every row in Leg mode; nothing in OBS mode (the trainer, 2026-12-07).
- A numbered plan, `Dis`: cumulative from its waypoint 1; `Dtk`: from the waypoint before.
- The values of an entry row and of the rows after it are `----` while an entry is open (7.4).

**The format** of each value is the unit's own (`data/UnitFormat.ts`, `Format.ts`); the units of distance follow SET 8.

### 7.9 Page state

The volatile memory holds per page what must survive a page change: the column choices (7.8). The scroll and the cursor
of a page are the page's own and start afresh when the page is shown again (the trainer showed only that the scroll
survives the cursor going off and on, which the page itself keeps).

### 7.10 Prompts and their look

`Use?`, `Use? Inverted?`, `Copy FPL 0?`, `Delete FPL?`, `Del XXXXX ?` and `Continue?` are prompts (`Button`). On the
dark tick each goes dark as a whole, its underline too, the look `Button` already has (the trainer, 2026-12-07, which
closes the entry of "Left for later"). While only `Use?` flashes, `Inverted?` stays lit and has no underline.

**The leg symbols** (cell 7) are the font's `leg-from`, `leg-to` and `active-arrow`; the trainer's dot pictures of
2026-12-07 (the report of the session's check) are the evidence to compare them with, and a glyph changes only where
they differ (docs/font.md).

### 7.11 The header commands

- **`Copy FPL 0?`** (an empty numbered plan; the cursor reaches it counter-clockwise from row 1): ENT copies FPL 0's
  en route waypoints into the plan (`Flightplan.load`, which copies the USER legs: approach waypoints are not copied,
  the trainer record), the header becomes `Use? Inverted?` and the cursor goes off (the trainer).
- **`Use?`** ENT copies the plan into FPL 0 (`load`), **`Use? Inverted?`** in reverse order (`loadInverted`); then the
  core's `ModeController.onFpl0Replaced()` (#503, #538): in Leg mode a Direct To is dropped and the nearest leg of the
  new FPL 0 becomes active; in OBS mode the active waypoint and the course stay. The page shows FPL 0 with the cursor off
  (the trainer; the video). The numbered plan is unchanged, and later edits of FPL 0 do not change it (4-5).

### 7.12 Keyboard mode

Every new field implements `keyboard(key)` (CLAUDE.md): the ident cells take letters and digits as the other ident
fields do, Enter is ENT and Delete is CLR on the prompts and the label. Keyboard mode continues over the approval of a
waypoint, as it does today.

## 8. The waypoint type page (4-3)

After the second ENT of an entry, when the waypoint is a fix that a SID or a STAR flies over by the core's rule
`isSidStarFlyOver` (#77, moved in section 5), the unit asks how it is flown: row 0 `XXXXX used as`, row 1 the
waypoint's number and `1 En Route?`, row 2 `2 SID/STAR?` (figure 4-6), with the cursor on the first choice; the outer
knob picks, ENT confirms. `SID/STAR?` stores the leg with `flyOver`, which suppresses turn anticipation at that waypoint
only (4-3); the store keeps the flag in its trailer. CLR drops the entry as on the approval (a call). The trainer cannot
show the page (its demo database has no such fix); the guide decides its look, and the cells are the builder's from
the figure. It is a page of its own (`WaypointTypePage`).

## 9. The ACT pages (4-11)

The page type ACT shows the pages of the active waypoint's type (ACT 1 to ACT n: an airport's six, a VOR's two, an
NDB's two, an intersection's two, a user waypoint's three), each the KLN 89's own waypoint page over a state of its own
(the `ownState` of `WaypointPage`, as the pushed creation's pages have), so that the ACT pages change no type's state.

- **Selecting ACT** shows ACT 1 of the active waypoint, also after a scan (#552; the videos).
- **Row 0:** cell 7 the active arrow for the active waypoint, the waypoint's number in FPL 0, the ident; on the right
  the type's value as the type's page 1 shows it (an airport's elevation, a VOR's or NDB's frequency, `I` or `U`); a
  waypoint off the plan has no number (the trainer). *Settled by the build:* only ACT 1 shows the value; ACT 2 to
  ACT 6 of an airport show `A` in cell 18 (figure 4-41, the video of the ACT pages), and VOR 2 and NDB 2 the frequency
  as page 1 (a call). The page id follows the screens of the page shown, as on the type's own pages: `ACT 1` for an
  airport, `ACT+5` (figures 4-38 and 4-41).
- **The pulled inner knob** scans FPL 0 in plan order, the waypoints before the active one included, and wraps both ways;
  a Direct To target off the plan stands between the last waypoint and waypoint 1 (the trainer, 2026-12-07). The pushed
  inner knob walks the scanned waypoint's pages and wraps.
- **Fields:** no ident field takes the cursor; the remarks (ACT 6 of an airport, ACT 3 of a user waypoint) can be edited
  as on their own pages (#546). The mode field comes with session 13.
- **A shown ACT page does not follow a sequencing** (#491).
- **D->** on an ACT page defaults to the waypoint shown and flies the copy with the number shown (#493; session 11's
  part).
- **Nothing active:** the page shows its placeholder text and no message (#293); the builder takes the text from the
  guide or the trainer (a call if neither shows it).

## 10. OTH 4

- **The plan number:** cell 19 of a user waypoint's row shows the number of the lowest plan that holds it, `0` for FPL 0
  (#253; the trainer, 2026-12-06), through the moved `findUsageInFlightplans`; the active arrow wins that cell.
  `WaypointListPage` has the cell's hook (`rowText`); OTH 4 subscribes to `flightplanChanged` as well.
- **The refusal:** CLR on a waypoint a plan holds shows ` Used ` / `In Fpl` in status rows 2 and 3, reverse and steady,
  for about 6 s (*settled by the build:* the scratchpad's 5 s, as every scratchpad message, 3-11; the trainer's
  "about 6 s" is a coarse timing), without the delete question; the row and the cursor stay (the trainer, 2026-12-06).
  `Active` / ` Wpt  `
  comes first for the active waypoint, as now (`WaypointListPage.refusal`).
- A user waypoint deleted elsewhere (USR 1's move does not delete) cannot be in a plan: OTH 4 is the only place that
  deletes one, so a plan never holds a missing user waypoint during a flight.

## 11. Session 11's part

### 11.1 SET 4

`Set4Page` (slot SET 4): `Turn` / `Anticipation` / a select of `Enabled` and `Disabled` (the guide's figure on 4-10 for
the cells and the case; the trainer record has SET 4 in both states). *Settled by the build:* the text is in capitals,
`TURN` / `ANTICIPATION` / `ENABLED` or `DISABLED`, as figures 4-36 and 4-37 and the trainer's screen logs of
2026-10-20 show it; the cells are the trainer's. It writes the core's `turnAnticipation` setting,
which the engine already reads and which is kept over a power cycle (true by default).

### 11.2 NAV 1 with a plan leg

Row 0 of NAV 1 shows the from ident, the leg symbol and the to ident for a plan leg (`KBGR  KAUG`, 3-36), the Direct To
symbol and the ident for a Direct To (as now); the active arrow before the to ident flashes during the alert as now.
The cells come from the guide's figures and the trainer record.

### 11.3 The course message at a turn

`data/CourseMessage.ts` posts `GPS Course is` with the new desired track at a Direct To (session 8b). It also posts it
when sequencing changes the desired track by more than 5° (B-3: the change of a leg), in Leg mode only; the trainer
record of session 8b has the message's rules. `Adj Nav Crs to` comes with session 13.

### 11.4 Direct To with a plan

- **The default** of the Direct To page: FPL 0 shown with the cursor on a waypoint row gives that waypoint, the copy with
  its number (3-33, #493); then the rules of session 8a.
- **A Direct To to a waypoint of FPL 0** flies the copy chosen, and the plan continues after it (3-34, 4-12): the
  engine's `ActiveWaypoint.directTo` with the plan index.
- **The cancel** (D->, CLR, ENT) returns to the plan's leg by 3-35; the render test of "Left for later" (section 13)
  holds it.
- **The arrow on FPL 0** shows only the to arrow during a Direct To to a plan waypoint (4-8), and flashes during the
  alert as NAV 1's (4-10).

### 11.5 The flight tests

Over the harness of `test/flight/` (sessions 8a and 9): a plan of three or four legs flown with turn anticipation on
and off, holding the sequencing, the turn's lead within the trainer record's limits, the alert's flashing before each
turn and its length (about 20 s before the lead with anticipation on, 36 s with it off; the trainer record of session
15 of the KLN 90B), the course message at each turn, and a Direct To to a later waypoint of the plan with the plan
continuing after it. The engine is the KLN 90B's, which its own flight tests hold; these tests hold the KLN 89's use of
it and its pages.

## 12. NAV 3

The ETA names the last waypoint of FPL 0 while a plan is active, also during a Direct To to a waypoint of the plan; a
Direct To off the plan names its waypoint (3-40; the trainer, 2026-12-06), through the core's
`ActiveWaypoint.getDestination()`.

## 13. The entries of "Left for later" under session 10

- The prompt's look on the dark tick in the page area: section 7.10 (the trainer: as built).
- OTH 4's plan number and refusal: section 10.
- The region filter of OTH 4 and `UsrPage.takeEmptyIdent`: still no temporary waypoint reaches the repository (the
  plans store references to existing facilities, not waypoints of their own), so the entry moves on to the session that
  brings temporary waypoints (procedures, session 18 or 20).
- NAV 3's ETA: section 12.
- The cancel of the Direct To with legs in FPL 0: section 11.4.

## 14. Tests

At the cheapest stage that can see each behavior (CLAUDE.md):

- **Core unit tests:** the moved room logic, store, trailer, fly-over rule, usage lookup and column function, with their
  KLN 90B cases moved and the KLN 89's sizes added (the store with 20 legs and its messages, the room rule with a plan
  of 20).
- **KLN 90B:** #575's tests (a V1 store wiped with `USER DATA LOST`, a V2 store read), and its existing tests green.
- **KLN 89 render tests:** every rule of sections 7 to 12, with inputs other than the defaults (a numbered plan and
  FPL 0, a full plan both ways, a scrolled view, km on SET 8, a zone other than UTC, keyboard mode), and the storage over
  a power cycle (`powerCycleToFrame`), a hung restore (the slots kept, an edited plan's slot written, a late answer
  changing nothing, the plans back at the next boot), a slot that cannot be parsed (`User Data Base Lost`, by the rule
  of section 6.2), a fresh install (no message), and a waypoint gone from the database at the boot. A harness
  helper builds plans (`test/harness/flightplan.ts`, after the KLN 90B's).
- **KLN 89 flight tests:** section 11.5.
- **Tick cost:** measured with a throwaway benchmark, the column of FPL 0 with 20 waypoints in the display tick and the
  engine flying a plan of 20 legs, by the rule of the root CLAUDE.md.

## 15. Left to the builder, and the calls

**Left to the builder:** the order of the moves where an import requires it; how the column function computes only the
rows shown; the cells of the waypoint type page, SET 4 and NAV 1's leg line from the guide's figures; how the page
detects a change of the active leg for the auto-scroll; the split of the KLN 89's code into the commits of the session.

**The calls of the session** (no source; they stay until one says otherwise, and go to "Left for later" at the close):

- a cursor-scrolled view of FPL 0 stays until the active leg changes;
- dashes beside the active waypoint and after it while the navigation is flagged, and every row dashed with no leg
  active (the KLN 90B's rule);
- moved waypoints are not detected at the boot;
- CLR on the waypoint type page drops the entry;
- the scroll and cursor of a flight plan page start afresh when the page is shown again.

**Settled by the builder check** (2026-12-07): the trigger of #575's wipe is data that cannot be parsed, not the format
value (the maintainer, after the check found that V1 data and a fresh install both have format 0); a hung restore keeps
the stored plans (the maintainer's option a).
