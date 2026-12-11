# Session 19b of the KLN 89: DME arcs, NAV 4 with an approach, OTH 3

Written on 2026-12-11 on the branch `kln89-session-19b`, from the brainstorming with the maintainer on 2026-12-11. Page
numbers are pages of the *KLN 89/89B Pilot's Guide*; a page of the *KLN 90B Pilot's Guide* is written `KLN 90B 6-17`. A
file named without a project (`Sta5Page.tsx`) is a file of the KLN 90B in `kln90b/src/`. Cells are counted 0 to 22
across the screen, the page area is cells 7 to 22, rows 0 to 3; NAV 4's map columns are dot columns less 49 (map column 0
is dot column 49). "The trainer check" is the check of 2026-12-11 for this session: its block in
[the trainer record](../../../../docs/kln89-trainer-record.md) and its report
`docs/kln89-trainer-data/2026-12-11/report-session-19b.md`, which has every screen with its cells and pixels.

## 1. Intent

The second half of the old block 19 (design of session 19a, sections 1 and 2): **an approach with a DME arc can be
flown and seen.** The pilot can move the arc's intercept to the present track (`MOVE?`) on FPL 0 and on NAV 4's scan
field, NAV 4 draws a loaded approach as the real unit does (the arc, dashed before its intercept, nothing past the
missed approach point) with the arc's radial and the forced DTK, and OTH 3 predicts RAIM at the destination, which the
message `RAIM Not Available` / `APR Mode Inhibited` / `Predict RAIM on OTH 3` already names.

The core flies arcs since the KLN 90B's work on them (#104 to #511); the conversion computes the intercept at the load
since session 18. What is missing is what the pilot touches and sees, and the tests that fly it.

## 2. Goals, non-goals, anti-goals

**Goals**

- `MOVE?` and `No` / `Intcpt` on FPL 0 and on NAV 4's scan field, by the core's `moveArcEntry` (sections 5.1, 6).
- NAV 4 with an approach: the arc, its dashed part, no line past the MAP, AUTO's points, `ARC` and its radial, the
  forced DTK of row 3 (section 7).
- OTH 3 with its RAIM prediction, run by a core class one prediction per calculation tick, which the KLN 90B's STA 5
  takes over (#589; sections 5.2, 8).
- The TO/FROM output on an arc held by a test, and a check of the engine's TO/FROM on a long arc (section 9).
- The course message after a load with an arc and along it (section 10).
- The roadmap's "Left for later" under session 19b (section 14).
- **Done when:** a flight test flies an approach with a DME arc, and render tests hold `MOVE?`, `No` / `Intcpt`, NAV 4
  with an approach and OTH 3.

**Non-goals**

- APT 7, SIDs and STARs (session 20). A SID's or STAR's arc entry asks `MOVE?` the same way (the core's rule, #509), but
  only approaches can be loaded until session 20, so only they are tested.
- The failure system: a satellite failure on the FAF-to-MAP leg (5-28, 5-29) waits for it.
- A dash pattern copied from the trainer (section 7.2).
- `No RAIM Function` / `In This Unit` (section 8.6).

**Anti-goals**

- A visible change to the released KLN 90B. The cut and the move of `moveArcEntry` change no behavior, and STA 5's
  spread (#589) shows the same pages at the same times (section 5).
- A core class that branches on the unit: the scratchpad texts and when `MOVE?` is offered stay in the units.
- A KLN 89 text without its evidence: every text is the trainer program's (section 11).

## 3. Evidence and decisions

- **The guide:** 5-22 to 5-27 (the DME arc: the intercept at the load and its caution, the dashed part, `MOVE ?` from
  NAV 4 and FPL 0, `No Intcpt`, the forced DTK and the `ARC` radial, the alerting and the turn anticipation onto and off
  the arc), 5-13 to 5-20 (NAV 4 with an approach: no lines past the MAP), 3-41 (AUTO), 5-27 and 5-28 (OTH 3, figures
  5-27 to 5-30), A-1 (the arc's geometry: the bearing to the waypoint is direct, not along the arc).
- **The trainer check of this session** (2026-12-11, KAUW VOR/D 12 via D104U, the aircraft placed north-east of AUW
  and flown by take-home at 120 kt through the arc, the FAF and the MAP; the report has the cells and pixels):
    - **The labels on the map are bare idents** (`D025U`, `HENNI`, `MA12`, `AUW`), high. Only the scan field shows the
      suffix. The roadmap's line that the guide's figures show suffixes on the labels is wrong and is corrected.
    - **The arc** is a solid curve from the intercept to its end fix CF12, and dashed from the intercept back to its
      published start D104U, which has no symbol and no label (high). The dashes ran 6 to 14 dots with gaps of 4 to 7,
      varying with range and place; no rule was found.
    - **Past the MAP** no line is drawn, before and after the MAP is passed; the MAHP's square and label are (high).
    - **Row 3 is forced to DTK** and **`ARC` with the radial shows** while the arc leg or the leg after it is active,
      from the load (12 to 13 NM outside the arc) until the FAF is sequenced (high). CLR and the inner knob do nothing
      on the forced field. Afterwards the field stayed on DTK (medium, one run).
    - **`ARC025°`:** `ARC` in the map's label font at map columns 70 to 82, rows 33 to 37; three digits with leading
      zeros in cells 19 to 21 and the degree sign in cell 22, in shifted row 3; the aircraft's live radial from AUW. The
      pulled scan field replaces it (high).
    - **AUTO** went 12, 10, 7, then 5, 3, 2 after the FAF and **1 at 0.9 NM before the MAP**, staying at 1 past it
      (high).
    - **The scan field:** an arc entry shows its suffix (`D025Ui`). CLR while moving gives ` MOVE?` in cells 17 to 22
      (cell 17 blank), the text flashing, the underline steady, `Ent` in the status column; a second CLR cancels; ENT
      moves the intercept (`D025Ui` became `D347Ui`, the dashed part following). At 0 kt CLR gives `No` / `Intcpt` at
      once in the scratchpad, without `MOVE?` (high, as the records of 2026-11-26 and 2026-11-28).
    - **NAV 1 on the arc** showed `To` every time it was read (medium on "all along").
    - **OTH 3:** `RAIM @Dest:` with the ident from cell 18, `ETA:` with the time in cells 13 to 17 and the zone in 19 to
      21; the cursor walks the destination, the ETA (one field) and the zone, and stops there; counter-clockwise from
      the destination it goes to `Leg`. The default destination is the MAP with its suffix (`MA12m`; only `MA12`
      flashes), else the last waypoint of FPL 0, or a Direct To target off the plan. A typed ident goes through the
      approval, never the use page, and the cursor goes on to the ETA, which becomes the ETA direct from the present
      position. The ETA's first inner click opens `00:__`, the hours one chunk, then the tens and the units of the
      minutes; ENT accepts (` 0:19`) and goes to the zone. The zone is the system zone (NAV 3 followed). Rows 2 and 3
      always read `RAIM Calc` / `In Progress`: the trainer has no satellites, so no result ever appears. An ETA earlier
      than now is taken without a word. Leaving and returning brings the defaults back (high).
    - **The follow-up** (FPL 0's `MOVE?` row, the Direct To to an approach waypoint on NAV 4): section 6.1 and 7.1.
      Its readings are in the report's section "Follow-up" and in those sections and in section 7.4.
- **The trainer program's texts** (`Kln89.exe`, section 11): `MOVE? ` (FPL 0) and ` MOVE?` (NAV 4), not the guide's
  `MOVE ?`; the scratchpad `No` / `Intcpt`; OTH 3's texts.
- **The maintainer's decisions** of 2026-12-11:
    - **Approach A** (section 4): `moveArcEntry` and the RAIM prediction series go to the core.
    - **STA 5 spreads its predictions as OTH 3 does** (#589, filed for it), in this session.
    - **The TO/FROM output stays on the bearing to the active waypoint**, the arc's end fix, as A-1 draws it (section 9).

## 4. Approaches

- **A. The shared parts in the core. Chosen** by the maintainer. `moveArcEntry` moves after a cut that takes its
  scratchpad text out; a new core class runs the seven predictions of a RAIM prediction one per calculation tick, for
  OTH 3 and for STA 5 (#589). One rule for both units, and the KLN 90B's spread comes with it. The cost: a cut, a move
  and a change in the released KLN 90B, none of which a pilot sees.
- **B. Copies in the KLN 89.** Its own `moveArcEntry` and prediction run; STA 5 spread apart. Rejected: two copies of
  rules both guides describe alike, which the root CLAUDE.md wants in the core.

Everything else is the KLN 89's own under either: NAV 4's drawing, `ARC` and the forced DTK, `MOVE?` on the pages, OTH 3.

## 5. The core

### 5.1 `moveArcEntry`: a cut and a move

`moveArcEntry(bus, fpl, idx, activeWpt, sensors)` of `services/FlightplanUtils.ts` (KLN 90B 6-17, 6-18) reads the leg
at `idx`, recomputes the intercept (`SidStar.recalculateArcEntryData(leg, sensors.in.gps)`), and either publishes the
status line text `NO INTRCEPT` or sets the new entry (`fpl.setArcEntry`) and tells the active waypoint
(`activeWpt.onArcEntryMoved`).

- **The cut** (a commit in `kln90b`, no behavior change): it takes the core's `NavGps` in place of `Sensors` and
  returns its outcome, `moved`, `noIntercept` or `gone` (the leg is no longer an arc entry: FPL 0 replaced while the
  question was open); the two callers (`FlightplanList.moveArcEntry`, `SuperNav5DirectToSelector`) publish `NO INTRCEPT`
  on `noIntercept`, as the function did.
- **The move** (a commit): the function goes to the core, `klncore/src/data/flightplan/ArcEntryMove.ts` (the name is the
  builder's), with comments naming both guides (KLN 90B 6-17, 6-18; KLN 89 5-24, 5-25). `FlightplanUtils.ts` keeps its
  other export; the callers and `test/flight/flights/dmeArc.test.ts` import from the core. The KLN 90B's tests pass
  unchanged but for their imports.
- **When to offer `MOVE?`** stays in the units: the KLN 90B asks `MOVE?` at any groundspeed; the KLN 89 answers
  `No` / `Intcpt` at once while the receiver gives no track (the trainer at 0 kt; section 6). The KLN 89 asks
  `gps.getTrackTrueRespectingGroundspeed() === null`, the same track the recomputation takes, so the two never disagree.

### 5.2 The RAIM prediction series (#589)

**`klncore/src/gps/RaimPredictionSeries.ts`** (the name is the builder's): a calculation tickable that runs the series
of a RAIM prediction, one `predictRaim` (`GpsSolution.ts`) per calculation tick, so that no tick runs more than one.

- `start(lat, lon, etaMs, altitudeAided, halNm)` begins a series at the destination for the ETA (an absolute time),
  dropping one that runs. The samples are the ETA less 15 minutes to the ETA plus 15 in steps of 5, seven in all (KLN
  90B 6-19, 6-20; KLN 89 5-28, figures 5-29 and 5-30: the intervals start and end on those times).
- `tick()` computes the next sample once the prediction context has answered `awaitInit` (until then it waits, as STA 5
  does now); `results()` gives the seven samples, null for one not yet computed; `isDone()`; `cancel()`.
- One instance per unit, built by the unit's core with the receiver's `raimPrediction`, ticked in the calculation tick
  after the receiver, and in the services bag. Only one page uses it at a time (OTH 3, STA 5); a page starts its own
  series when it is built, so a series another page left behind is never read.
- Core unit tests: one prediction per tick, seven ticks to `isDone`, the sample times, a restart dropping the old series,
  the wait for `awaitInit` (over a stub of the prediction context, `klncore/testing/gps/predictionStub.ts`).

**STA 5 on it** (`fixes #589`, a commit of its own with its test): `calculateRaim` starts the series where it now
schedules its timer, keeps its 10 s (`RAIM_CALCULATION_TIME`) and its `COMPUTING`, and shows the bars once the 10 s are
up and the series is done. Seven calculation ticks fit into the 10 s, so the pilot sees the page as before. The bars,
the ETA rules (#472, #473), the altitude aiding (#471) and the limit of the approach (#453) are unchanged. The KLN 90B's
render test of STA 5 holds the result after 10 s; a test that fails when the seven are computed in one tick holds the
spread.

## 6. `MOVE?` and `No` / `Intcpt`

The core's rule (#509): every arc entry of FPL 0 (`leg.arcData` set) offers it; no other row or waypoint does.

### 6.1 On FPL 0

CLR on an arc entry's row, which now refuses with `Invald` / `Del` (`FlightplanList.clear`):

- **Moving** (a track): the row asks `MOVE? ` (the program's six cells) in cells 11 to 16: `MOVE?` in the ident's
  cells 11 to 15 and cell 16, the suffix's, blank; the leg bracket, the number and the column stay. The whole field
  flashes, its underline over cells 11 to 16 included (unlike the ident and NAV 4's field), and status row 2 shows the
  `Ent` prompt (the follow-up, high). ENT moves the intercept by the core's `moveArcEntry`; `moved`: the row shows the
  new ident (`D348Ui`), the question ends, the cursor stays on the row; `noIntercept`: `No` / `Intcpt` in the
  scratchpad, the question ends, the entry kept (the trainer, 2026-11-26 and the follow-up). A second CLR ends it with
  the cursor kept; an inner click ends it silently, without `Invald` / `Add`; an outer click ends it and moves the
  cursor on (the follow-up); the leg's going (FPL 0 changed) ends it too.
- **No track:** `No` / `Intcpt` at once, no question (the trainer).
- Every other approach row keeps `Invald` / `Del`.

### 6.2 On NAV 4's scan field

With the inner knob pulled (the scan, cursor off), CLR on an arc entry of FPL 0:

- **Moving:** the field shows ` MOVE?` (cells 17 to 22, cell 17 blank), the text flashing on the dark tick, its
  underline steady, and the status column the `Ent` prompt. ENT moves the intercept as on FPL 0; `moved`: the field shows
  the new ident with its suffix, and the map follows at its next redraw; `noIntercept`: `No` / `Intcpt`, the question
  ended. A second CLR ends it; so do a click of the inner knob, the knob pushed in, and the scanned waypoint's going (a
  call: the KLN 90B's Super NAV 5 ends it the same way, #317).
- **No track:** `No` / `Intcpt` at once.
- CLR on any other scanned waypoint does what it does now.

## 7. NAV 4 with an approach

`controls/map/Nav4Map.tsx`, `pages/Nav4Page.tsx` and `controls/Nav4Row3Field.tsx`; the layers, symbols and labels are
unchanged (bare idents, the trainer).

### 7.1 The lines

In Leg mode, FPL 0's legs as now, with three changes:

- **An arc leg** (from an entry with `arcData` to its end fix) is drawn as the arc, solid from the entry to the end fix
  (`CoordinateMapDrawContext.drawArc(circle, entryFacility, endPoint)`), and dashed from the published start to the
  entry when the two differ (`drawArc(circle, beginPoint, entryFacility, true)`), as the KLN 90B's NAV 5 draws it. The
  published start has no symbol.
- **No line from the MAP on:** the legs end at the MAP (`fixType` MAP), before and after the MAP is passed; the missed
  approach's waypoints keep their squares and labels.
- **A Direct To** draws its line from where it was made and, for a target in FPL 0, the legs from the target up to the
  MAP; the legs before the target are not drawn, their squares and labels are (the follow-up, high, with Direct Tos
  to CF12 and HENNIf). The trainer once drew no line at all after a Direct To to the MAP (medium, one reading, perhaps
  past the MAP); the unit draws the Direct To's line there too (a call: one rule for every target).

In OBS mode the OBS line alone, as now.

### 7.2 The dashes

The core's pattern (`DASH_LENGTH` of `MapDrawContext.ts`, 3 lit and 3 dark along the line), a call: the trainer's
dashes ran 6 to 14 dots with gaps of 4 to 7, varying with range and place, and no rule was found. A dash pattern that
reads as a dashed arc is what the pilot needs.

### 7.3 AUTO

`chooseAutoRange` reaches 1 NM already. **Past the MAP AUTO takes no next waypoint:** while the active waypoint is the
MAP, `autoPoints` adds no point for the leg after it (the MAHP), so that the range stays at 1 NM near and past the MAP
as on the trainer. A render or flight test holds the trainer's sequence down to 1 NM.

### 7.4 `ARC` and the forced DTK

**When** (one function, `isArcShown` or the builder's name, which both use): in Leg mode, while the active waypoint is
the arc's end fix or the waypoint of FPL 0 right after it, whether reached by the plan or by a Direct To to that copy
(the trainer: from the load to the FAF's sequencing, and with Direct Tos to CF12 and HENNIf, not to MA12m; high), and
also while the arc's entry is the active waypoint and the aircraft is within 30 NM of the arc (5-25; a call: the
trainer's load activated the arc leg at once, so the leg into the entry was never seen).

- **`ARC` and the radial:** the map's text box over cells 17 to 22 of shifted row 3 is dark; `ARC` is drawn into the
  map grid in the label font at map columns 70 to 82, rows 33 to 37, and the radial stands as text in cells 19 to 21 of
  shifted row 3 with the degree sign in cell 22: three digits with leading zeros, the aircraft's magnetic radial from the
  arc's VOR (`arcData.vor`) by the VOR's published variation, as the entry's name takes it (#363;
  `props.magvar.referenceMagvar`). It is live, computed in each redraw. The pulled scan field replaces it.
- **Row 3 forced to DTK:** `Nav4Row3Field.followMode` selects the DTK, the setting with it, while the condition holds;
  CLR and the inner knob change nothing then. Afterwards the field stays on the DTK (the trainer, medium). The DTK
  flashes by the 10-degree rule as before (5-25 step 10).

## 8. OTH 3

`pages/Oth3Page.tsx`, the slot OTH 3 in place of the placeholder (5-27, 5-28; the trainer). One class, with the mode
field's stop.

### 8.1 The screen

```
cells   7    12   17   22
row 0  RAIM @Dest:MA12m       the destination from cell 18, a suffix while it fits five cells
row 1   ETA: 14:15 CST        the ETA in cells 13 to 17 (%2u:%02u, ` 0:19`), the zone in 19 to 21
row 2     RAIM Calc           rows 2 and 3: the state or the first interval (8.4)
row 3    In Progress
```

### 8.2 The fields

- **The destination,** a `WaypointEditor` over all types with the approval, no use page and no creation (the trainer:
  `AUW` typed gave VOR 1's approval, not the use page; a call for an ident nothing has: `Invald` as elsewhere without
  creation, the builder's pattern). CLR and ENT on the default do nothing; the inner knob starts an entry. The default
  is `activeWaypoint.getDestination()` (the MAP of an approach, else the last waypoint of FPL 0, or a Direct To target
  off the plan), shown with its suffix while it fits five cells; only the ident flashes, the suffix stays lit. An entered
  destination sets the ETA direct from the present position at the groundspeed (the KLN 90B's `directEta`, #473) and
  moves the cursor to the ETA.
- **The ETA,** in cells 13 to 17 with the colon (`14:15`), the unit's time editor (`controls/editors/TimeEditor.tsx`,
  which shows four cells without a colon on SET 2) given the colon, or a variant of it: the first inner click
  opens `00:__` with the hours as one chunk, the outer knob the tens and the units of the minutes; ENT accepts and moves
  the cursor to the zone; CLR and ENT without an edit do nothing. The time is in the zone shown; **an ETA earlier than
  now is for the next day**, at most 24 hours ahead (5-27).
- **The zone,** a `ZoneSelect` over the system zone of SET 2 (the trainer: NAV 3 followed); the inner knob changes it at
  once and the ETA is shown in it.
- CRSR puts the cursor on the destination; the outer knob walks destination, ETA, zone and stops there; counter-clockwise
  from the destination to `Leg`.
- **The default ETA** is now plus NAV 3's ETE to the destination (`eteToDest`), dashes without one (GS 0; the trainer
  record of 2026-11-25), and is refreshed while the destination and the ETA are both defaults by the KLN 90B's rule of
  #473: it jumps to the current ETA once that is more than 2 minutes off. The default destination follows
  `getDestination()` the same way.
- **The page keeps nothing:** leaving and returning shows the defaults again (the trainer), so its state is the page's,
  not the volatile memory's.

### 8.3 When a prediction runs

At the page's build (the trainer: it starts by itself), at ENT on the destination or the ETA, and at each refresh of the
default ETA, the page starts the series (section 5.2) for the destination at the ETA, with the altitude aiding of the
ACTV gate's rule (the core's `ModeController`; the builder finds where it is read) and the approach's limit
`halForMode` of APR, as STA 5 does. A change of the zone starts none: the ETA as a time does not change.

### 8.4 Rows 2 and 3 and the screens

- **No destination or no ETA:** `   RAIM Info  ` / ` Not Available` (a call: the program's text, whose use the trainer
  could not show).
- **While the series runs:** `   RAIM Calc    ` / `  In Progress   `. It runs seven calculation ticks, the guide's
  "a few seconds".
- **Done:** the samples merged into intervals of the same answer, each `     Available  ` or ` Not Available  ` over
  its times `HH:MM-HH:MM` in the zone shown (cells 11 to 21, a call from figures 5-29 and 5-30, hours `%2u`). An
  interval runs from its first sample's time to the first sample of the next interval, the last one to its last sample
  (figure 5-29 at ETA 14:15: `Available` 14:00-14:20, `Not Available` 14:20-14:30). The first interval stands in rows 2
  and 3; each further screen holds two, rows 0 and 1 and rows 2 and 3 (figure 5-30). The page id shows `OTH+3` while
  there is more than one screen, and the pushed inner knob walks them as on OTH 7; a new series goes back to the first
  screen (a call).
- **The fields are on the first screen only** (calls; the trainer never showed a result, so nothing decides it): a
  later screen has the mode field's stop alone, and CRSR there puts the cursor on `Leg`; with the cursor off the pushed
  inner knob walks the screens, with the cursor on a field it acts on the field, as on every page. A refresh of the
  default ETA starts a new series and so returns to the first screen, where `In Progress` shows; it comes at most every
  2 minutes.
- **OTH 3 is in the page tree whatever the approval** (a call, as the KLN 90B's STA 5): its slot is one of the six
  every unit has (`othSlots`), so the tree does not change.

### 8.5 The tick cost

One `predictRaim` per calculation tick (section 5.2). The build measures it with a throwaway benchmark at the bar of the
root CLAUDE.md, the cold first call included, and writes the number into the roadmap's block.

### 8.6 Not built

`No RAIM Function` / `In This Unit`: OTH 3 is marked as the KLN 89B's alone (the guide's double dagger), so the text is
the KLN 89's without the B, which this unit is not.

## 9. TO/FROM on an arc

The KLN 89's TO/FROM output takes the bearing to the active waypoint, on an arc its end fix, against the DTK, by the real
unit's band of 85 degrees (`data/ToFromOutput.ts`); the maintainer keeps it (A-1 draws the bearing straight to the
waypoint). The angle between the arc's tangent and the line to its end fix is half the arc still to fly, so the output
shows TO on every arc with less than 170 degrees ahead, neither between 170 and 190, and FROM beyond. **A flight test
holds TO along the KAUW arc.** The "Left for later" entry closes.

**A check of the engine:** the core's own TO/FROM splits at 90 degrees and also sequences a waypoint without an
anticipated turn when it turns FROM (`NavCalculator.tickWithoutTurn`), so on an arc with more than 180 degrees ahead
and turn anticipation off it may sequence the end fix early. A core unit test over such an arc decides it. If it does,
it is a bug of the core that the KLN 90B runs: a GitHub issue with both unit labels and an `it.fails` pin, not a fix
on the side (the root CLAUDE.md).

## 10. The course message with an arc

Session 19a holds the message after a load of an approach of fixes. With the KAUW arc (flight tests):

- A load while a pilot's Direct To is active posts by the 5-degree rule against the DTK the engine has after the load.
- **Along the arc no message posts** although the DTK turns all the time: the rule posts only at a leg change
  (`legChangeDtkDelta`) and after a Direct To.
- The leg changes onto the arc and off it (at CF12) post when the DTK changes by more than 5 degrees.

## 11. Texts

From the trainer program (`Kln89.exe`; the offsets are in the program image as the trainer program texts give them):

| Text | Where | Offset |
|---|---|---|
| `MOVE? ` | FPL 0's row (6.1) | 0x60BFD |
| ` MOVE?` | NAV 4's scan field (6.2) | 0x634DC |
| `No` / `Intcpt` (scratchpad) | 6.1, 6.2 | 0x5D6E1 |
| `RAIM @Dest:`, `ETA:` | OTH 3 rows 0, 1 | 0x5D00F, 0x5D01B |
| `   RAIM Calc    ` / `  In Progress   ` | OTH 3 | 0x61FE9 |
| ` Not Available  `, `     Available  ` | OTH 3's intervals | 0x61F99, 0x61FB0 |
| `   RAIM Info  ` / ` Not Available` | OTH 3 without a destination or ETA | 0x6200B |
| `No RAIM Function` / `  In This Unit  ` | not built (8.6) | 0x61FC7 |

`ARC` is drawn in the map's label font (the trainer), not as a glyph of the matrix font. The audit table of block 17
marks `No` / `Intcpt` built (19b).

## 12. Tests

- **Core unit tests:** the prediction series (5.2); `moveArcEntry`'s three outcomes where its KLN 90B tests do not
  already hold them; the TO/FROM on a long arc (9).
- **KLN 90B:** its tests pass unchanged but for imports after the cut and the move; STA 5's render test and the spread's
  test (#589).
- **KLN 89 render tests:** `MOVE?` and `No` / `Intcpt` on FPL 0 and on NAV 4's scan field (moving, no track, ENT moved
  and not, the second CLR, the knobs, a non-arc row); NAV 4 with an approach read by `mapRows` (the solid arc, the
  dashed part, the end at the MAP before and after it is passed, the MAHP's square, bare labels), `ARC` and its radial
  computed independently (the harness's `geo.ts`), the forced DTK and its keys, AUTO past the MAP; OTH 3's cells, its
  fields and keys, the defaults and their refresh, the next-day ETA, the states of rows 2 and 3 and the screens over a
  stub prediction.
- **Flight tests** (`test/flight/`, the approach world's KAUW `VOR/D 12`): the approach with the arc from the north-east
  (the intercept at the load, the turn onto the arc, the arc flown with `ARC` and the forced DTK and the TO output, the
  turn off it at CF12, ARM, ACTV before HENNIf, the MAP); `MOVE?` in flight on a heading toward the arc (the new
  intercept flown); the course message (section 10).
- **`Storage.test.ts`:** nothing new is saved (OTH 3 keeps nothing; the zone is SET 2's).

## 13. The tick cost

OTH 3's prediction (8.5). NAV 4's arc adds a resampled circle to a redraw that runs once per calculation tick; the build
reads its time in the same benchmark.

## 14. "Left for later" under session 19b, and the roadmap

All five entries are done by this session: the TO/FROM band (section 9: kept, held by a test), NAV 4's approach drawing
(section 7; its line on the suffixes of the labels is corrected: the labels are bare), `MOVE?` (section 6), OTH 3
(section 8), the course message (section 10). The block is marked done at the close; a finding of section 9, if any, is
a GitHub issue, not an entry.

## 15. The commits

As the roadmap's "The commits of a session" says: the design and the plan; the cut of `moveArcEntry` in `kln90b`; its
move to the core; the prediction series in the core with its tests; STA 5 on it (`fixes #589`); a pin for section 9 if
the check finds the bug (`references #NN`); the KLN 89's code with its tests in a few commits (the arcs' `MOVE?`; NAV 4;
OTH 3; the flight tests); the documents (CLAUDE.md, `docs/architecture.md`, the roadmap, the trainer record and its
report).

## 16. Calls of the design and left to the builder

**Calls of the design:** the KLN 89's `No` / `Intcpt` without a track decided by the recomputation's own track; the
dash pattern of the core; AUTO without the MAHP past the MAP; `ARC` and the forced DTK also while the entry is active
within 30 NM; the radial by the VOR's published variation; the field staying on DTK afterwards; the question on NAV 4
ended by the knobs; OTH 3's destination without the use page or a creation; `RAIM Info` / `Not Available` without a
destination or ETA; the intervals' cells and hours; a new series back on the first screen; the zone change starting no
series; OTH 3's fields on its first screen only; OTH 3 whatever the approval; the Direct To's line to the MAP drawn.

**Left to the builder:** the names of the moved function and the new class; how each unit's core builds and ticks the
series and puts it in its services bag; the KLN 90B's way of waiting for both the 10 s and the series; how the FPL row
draws `MOVE?` beside the delete question (`FlightplanRow.tsx`); how NAV 4 hands the `Ent` prompt to the status column;
where the altitude aiding of the ACTV gate is read; the flight world's route to the arc and the heading for `MOVE?`.
