# KLN 89 trainer: turn-on pages, SET 2 and SET 8, read dot by dot (2026-12-04/05)

The report of the agent that read the KLN 89 trainer's turn-on pages, SET 2 and SET 8, lightly edited. Trainer
`C:\kln89sim\Kln89.exe` in the VM "Windows 98", maximized, driven by mouse only. Two relaunches (power cycles). The VM
was not started, stopped, reset or paused. Every screen below was read dot by dot with a reader on the dot grid; the
tools and recordings were in the session's scratchpad and are not kept. `u` = cell with the cursor underline,
`r` = cell in reverse video. Cell columns are 0-22.
On pages with the status column, cells 0-5 are the status column, cell 6 is the divider line, cells 7-22 the page.

Already recorded, not redone (docs/kln89-trainer-record.md): the outer knob stops at the ends on SET 2 (2026-10-07, #218);
seconds restart at 00 after a time entry (T17, T11, #397); ENT moves the cursor on only after accepting a pending value and
the Mag Var ENT drops the cursor (2026-10-11); date/time editable while navigating (#125); no message prompt on the self
test page (T8); data base page is a full screen (T10); the cursor flash 0.85 s on / 0.25 s off and the NAV 1 indicator
geometry, "the self test page draws the same indicator 7 dot columns further right" (2026-12-04).

Notes of the maintainer on videos of real units (outside the repository) are cited by the video and its timestamp:
the Self Test video (a take-home unit, 6:52 long), the SET Chapter video (a take-home unit, 15:24 long) and the
"KLN-89B Approach programming" video (an installed 89B on the ground at KVGT).

Legend of certainty: **measured** = read from the trainer in this session; **inferred** = my conclusion from it.

## 1. Self Test page (measured)

```
        0000000000111111111122
        01234567890123456789012
row 0  |34.5 nm    <-- CDI --> |    `34.5` cells 0-3, `nm` 5-6; CDI graphic on the dot grid (below)
row 1  |   No Altitude Input   |    cells 3-19
row 2  |RMI 130°     OBS ---°  |    `RMI` 0-2, `130°` 4-7, `OBS` 13-15, `---°` 17-20
row 3  |ANNUN ON     Pass  Ok? |    `ANNUN ON` 0-7, `Pass` 13-16, `Ok?` 19-21 (underlined, flashing)
```

- **The distance follows the SET 8 distance unit**: with km-k/h saved the page read `63.9 km` (cells 0-3, 5-6); with
  nm-kt `34.5 nm`. Same cells.
- **CDI graphic (dot columns 0-159, dot rows 0-39):** scale dots are plus signs of 3 x 3 dots on rows 3-5, centers on
  row 4 at dot columns **79, 86, 93, 100, 107** (left) and **122, 129, 136, 143, 150** (right), 7 apart; the center of the
  scale lies between columns 114 and 115. Triangle: row 2 columns 110-119, row 3 111-118, row 4 112-117, row 5 113-116,
  row 6 114-115 (wide side up, point down). Bar: columns **132-133, rows 0-8** (2 wide, 9 high), that is 18 dots right of
  the center = half scale (35 dots full scale). Rows 0-8, columns 60-159:

```
     6666666666777777777788888888889999999999000000000011111111112222222222333333333344444444445555555555
     0123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789
  0  ........................................................................##..........................
  1  ........................................................................##..........................
  2  ..................................................##########............##..........................
  3  ...................#......#......#......#......#...########...#......#..##..#......#......#.........
  4  ..................###....###....###....###....###...######...###....###.##.###....###....###........
  5  ...................#......#......#......#......#.....####.....#......#..##..#......#......#.........
  6  ......................................................##................##..........................
  7  ........................................................................##..........................
  8  ........................................................................##..........................
```

- **Timing (40 frames/s recording):** the page appears complete in one frame, 0.31 s after the ENT click on
  the WARNING page: `Pass` and `Ok?` are there from the first frame. Nothing appears late.
- **What flashes:** only `Ok?`, with its underline (both go dark together): about 0.82 s on, 0.28 s off. Nothing else.
- **Cursor at the start:** on `Ok?`.
- **CRSR turns the cursor off**: `Ok?` stays shown, steady, without underline. CRSR again puts it back on `Ok?`.
- **Outer knob, inner knob, CLR, MSG:** nothing, with the cursor on or off (each tried once or twice).
- **ENT with the cursor off does nothing** (three clicks at slightly different spots); with the cursor on it goes to the
  Initialization page.
- No baro and no altitude field (as recorded before); the real-unit videos show the same four rows.

## 2. Initialization page (measured)

```
        0000000000111111111122
        01234567890123456789012
row 0  | 04 DEC 26   2252 UTC  |    date 1-9 (`04` 1-2, `DEC` 4-6, `26` 8-9), time 13-16, zone 18-20
row 1  | WPT:         Ref KMRJ |    `WPT:` 1-4, WPT ident field 6-10 (blank), `Ref` 14-16, ident from 18
row 2  | N 42°56.92'     78°Fr |    lat 1-11 (`N` 1, deg 3-4, ° 5, min 6-10, ' 11); radial 16-18 right-aligned, ° 19, `Fr` 20-21
row 3  | W 89°55.09' Ok?  14nm |    lon 1-11 (`W` 1, deg 2-4, ° 5, min 6-10, ' 11); `Ok?` 13-15; distance right-aligned ending in 19, unit 20-21
```

- Other reads: `Ref C29` with `---°Fr` and `  0nm` when the position is exactly the airport (dashes for the radial; the
  real-unit videos show a radial at 0 nm, but there the position was not exactly the reference point); `200°Fr`, `  2nm`,
  ` 27km` / ` 24km` (SET 8 km). Time is hours and minutes only, no seconds.
- **First frame (40 frames/s recording):** the whole page, Ref ident, radial and distance included, appears in one frame
  0.28 s after ENT. **The trainer does not fill the reference late** (the installed real unit in the Approach programming video does at 00:36 to 00:37, about
  0.7 s later).
- **Cursor at the start: `Ok?`** (cells 13-15), flashing with its underline.
- **CRSR turns the cursor off:** `Ok?` stays, steady, no underline; knobs dead; **ENT does nothing with the cursor off.**
  **CRSR on again lands on the date** (the first field), not on `Ok?`.
- **Field order, outer knob clockwise:** date (1-9) -> time (13-16) -> zone (18-20) -> WPT (row 1, 6-10) -> latitude
  (row 2, 1-11) -> longitude (row 3, 1-11) -> `Ok?` (13-15). **Stops at both ends** (date, `Ok?`), no wrap. Counter-clockwise is
  the exact reverse (both directions walked stop by stop).
- **Underline and flash at each stop:** the whole field is underlined (every cell, the blanks between day, month and year
  too) and the field's characters flash; **the underline stays lit while the characters are dark**. Only on `Ok?` (and on
  the prompts of the other full-screen pages) the underline goes dark with the text. While the cursor is on another field,
  `Ok?` is shown steady.
- There is **no ENT prompt on this page** while an entry is pending (no status column).

### Date (identical on SET 2; on SET 2 the cells are 12-20)

- Not open: the whole field underlined and flashing.
- **First inner click, clockwise:** `01 ___ __`: day `01` in reverse (two cells, one two-digit value), month and year as
  underscore glyphs (a 5-dot line on dot row 7 of the cell). The reverse cells have no underline, the other cells of the
  field are underlined. **First click counter-clockwise: `31`.** The old day is not the starting point.
- Day: 01..31, wraps 31 <-> 01, **independent of the month** (`30 FEB`, `31 APR` can be dialed).
- Outer knob one step right: month, three cells in reverse. First click cw `JAN`, ccw `DEC`; JAN..DEC, wraps.
- Next: year tens (one cell), first click cw `0`, ccw `9`, wraps 0 <-> 9. Next: year ones, the same.
- **The outer knob stops at the day and at the year ones while the entry is open**: the field cannot be left without ENT
  or CLR.
- Flash while open: the reverse cell goes completely dark, the underscores/characters of the other cells go dark, their
  underlines stay.
- **ENT:** a valid date is accepted and **the cursor moves to the time field**. Sub-fields never touched are taken as
  the lowest value: `05 ___ __` + ENT gave `05 JAN 00`; `02 JAN 1_` gave `02 JAN 10`.
- **Invalid date + ENT** (`30 FEB 88`, `30 FEB 00`, `29 FEB 01`, `31 APR 01`): the old date comes back, the cursor
  stays on the whole date field, and on SET 2 the status column shows a reverse block `Invald` (row 2, cells 0-5) /
  ` Ent  ` (row 3, cells 0-5) for about 4 s. `29 FEB 00` and `01 JAN 88` were accepted. (The invalid case was only
  tried on SET 2; where the Initialization page shows the message was not checked.)
- **CLR while open:** the old date is back, cursor on the whole field. CLR with nothing open: nothing.

### Time (Initialization page; SET 2 differences in section 4)

- First inner click: `00__`: hours as **one two-digit value in reverse** (cells 13-14), first click cw `00`, ccw `23`,
  00..23, wraps. Then tens of minutes (cell 15; first click `0`, range 0-5, wraps), then minutes (cell 16; 0-9, wraps).
  Outer knob stops at the hours and at the minutes digit. Only the active sub-field is reverse; the rest is underlined.
- CLR restores the running time. ENT accepts and moves the cursor to the zone (seen on SET 2; seconds restart at 00,
  already recorded).

### Time zone

- Inner knob, immediate (no ENT). The hour, and the date when the day changes, follow at once
  (`04 DEC 26 2255 UTC` -> `1955 GST`; with a stored LCL of +12:00: `05 DEC 26 1055 LCL`).
- **No name line and no offset field on this page.** List and order: section 4.
- The zone and the LCL offset survive a relaunch.

### WPT field

- First inner click: `AA` in cells 6-7, the first `A` in reverse (ident entry with autofill; a user waypoint AA exists).
- CLR blanks the field again, the cursor stays on it; lat/lon and Ref unchanged. Not explored further.

### Latitude and longitude

- First inner click clears the field to `N __°__.__'` / `W___°__.__'` with the hemisphere letter in reverse (cell 1).
  The inner knob toggles N/S (W/E). (The first click showed N and W; the old values were N and W, so "default" versus
  "current" is not separated.)
- **Latitude sub-fields:** N/S (cell 1), degrees tens (cell 3, 0-8, wraps: ccw from 0 gives 8), degrees ones (cell 4,
  0-9), minutes tens (cell 6, 0-5), minutes ones (7), tenths (9), hundredths (10). Each digit: first click cw `0`.
- **Longitude sub-fields:** W/E (cell 1), **degrees hundreds+tens as one two-digit value** (cells 2-3, 00..17, wraps:
  ccw from 00 gives 17), degrees ones (cell 4), then minutes as for the latitude. While open the leading zero shows
  (`W089°`); accepted it is `W 89°`.
- Outer knob stops at the hemisphere and at the hundredths. CLR restores the old value, cursor on the whole field.
- Flash while open: the whole field's characters (degree sign, point and minute sign too) go dark, underlines stay,
  the reverse cell goes dark.
- **ENT accepts the field; blanks count as 0** (`W089°5_.__'` gave `W 89°50.00'`). After the latitude the cursor moves
  to the longitude, after the longitude to `Ok?`.
- **Ref, radial and distance are recomputed at once on each field's ENT** (latitude ENT alone already changed
  `KMRJ 78° 27km` to `KLNR 120° 24km`), not during the entry and not only at `Ok?`.
- `Ok?` + ENT -> Data Base page.

## 3. The pages after it (measured)

```
        0000000000111111111122
        01234567890123456789012
row 0  |OSHKOSH DEMO  Data Base|    cells 0-11 and 14-22 (the row is full)
row 1  |   Expired 03 MAR 1997 |    cells 3-21 (`Expired`, where the current data bases of the videos say `Expires`)
row 2  |                       |
row 3  |      Acknowledge?     |    cells 6-17, underlined, flashing with the underline
```

- CRSR did nothing on this page (the prompt kept flashing). ENT -> fuel page.

```
row 0  |    Enter Total FOB    |    cells 4-18
row 1  |        9999           |    cells 8-11
row 2  |    Full?              |    cells 4-8
row 3  |                Ok?    |    cells 16-18, cursor here at the start
```

- CRSR turns the cursor off there (`Ok?` steady); ENT does nothing with it off; CRSR on lands on the number
  (cells 8-11 underlined, flashing); ENT there moved the cursor to `Ok?`.
- `Ok?` + ENT -> **APT 5 of C29** (frequencies page, page id `APT+5`), both times. C29 was the active waypoint and the
  airport last shown on the APT pages; it was NOT the nearest airport the second time (Ref was KMRJ at 14 nm, C29 at
  19.7 nm). The page before the relaunch was SET 2 / SET 8, so it is not "the last page". Inferred: APT 5 with the
  airport the APT pages already held; which rule picks the airport is not settled.

## 4. SET 2 (measured)

Cursor off:

```
        0000000000111111111122
        01234567890123456789012
row 0  |19.7nm|DATE 04 DEC 26  |    `DATE` 7-10, date 12-20
row 1  |C29   |TIME 2233:14 UTC|    `TIME` 7-10, hhmm 12-15, `:` 16, seconds 17-18, zone 20-22
row 2  |   Leg|Cord Univers/Z  |    zone name line, from cell 7
row 3  |SET 2 |Mag Var: >Auto  |    `Mag Var:` 7-14, `>` 16, `Auto` 17-20
```

- **CRSR lands on the date** (12-20). Order cw: date -> time (12-15, only hours+minutes) -> zone (20-22) ->
  [LCL only: offset, row 2 cells 16-21] -> Mag Var (17-20). Counter-clockwise from the date the cursor goes on to the
  **mode field `Leg`** (row 2, cells 3-5) and stops there; cw it stops at Mag Var. (CRSR itself never lands on `Leg`.)
- `*CRSR*` replaces `SET 2` in row 3 cells 0-5. Pending entries show the flashing ENT prompt in row 2 cells 0-1.
- **Date entry:** as on the Initialization page (same first clicks, wraps, ENT -> time, CLR, invalid handling).
- **Time entry:** as on the Initialization page, in cells 12-15: `00__:00`: hours two cells in reverse, then tens of
  minutes, then minutes; **only the active sub-field is in reverse** (not hours and minutes together as the guide's
  picture suggests); **the seconds read `:00` and stand still while the entry is open**. ENT starts the clock at hh:mm:00
  and moves the cursor to the zone. CLR returns to the running clock.
- **Clock while editing:** with the cursor on the **date** field (open or not) the shown time is **frozen** at the moment
  the cursor arrived, and jumps to the true time when the cursor leaves (2234:21 held for over two minutes, then
  2236:44). With the cursor on the time field (not open), the zone, the offset or Mag Var the seconds run. (The real
  KLN 89 in the SET Chapter video froze on date and on time, 02:40 to 02:48.)
- **Zone:** inner knob, immediate; hour and date follow at once; the name line follows. Wraps in both directions. Order
  clockwise, with the offset seen at 2248 UTC and the name line as 16 cells from cell 7:

| # | zone | UTC | name line (cells 7-22) |
|---|---|---|---|
| 1 | UTC | 0 | `Cord Univers/Z  ` |
| 2 | GST | -3 | `Greenland Std   ` |
| 3 | GDT | -2 | `Greenland Day   ` |
| 4 | ATS | -4 | ` Atlantic Std   ` |
| 5 | ATD | -3 | ` Atlantic Day   ` |
| 6 | EST | -5 | ` Eastern Std    ` |
| 7 | EDT | -4 | ` Eastern Day    ` |
| 8 | CST | -6 | ` Central Std    ` |
| 9 | CDT | -5 | ` Central Day    ` |
| 10 | MST | -7 | ` Mountain Std   ` |
| 11 | MDT | -6 | ` Mountain Day   ` |
| 12 | PST | -8 | ` Pacific Std    ` |
| 13 | PDT | -7 | ` Pacific Day    ` |
| 14 | AKS | -9 | `  Alaska Std    ` |
| 15 | AKD | -8 | `  Alaska Day    ` |
| 16 | HAS | -10 | `  Hawaii Std    ` |
| 17 | HAD | -9 | `  Hawaii Day    ` |
| 18 | SST | -11 | `  Samoa Std     ` |
| 19 | SDT | -10 | `  Samoa Day     ` |
| 20 | LCL | set | `Local=UTC+00:00 ` |

  After LCL comes UTC again; counter-clockwise from UTC comes LCL, then SDT.
- **LCL offset:** `Local=UTC` cells 7-15, sign 16, hours 17-18, `:` 19, minutes 20-21. With LCL selected it is one more
  cursor field (cells 16-21 underlined, flashing) between zone and Mag Var. First inner click: `+__:__` with the **sign
  in reverse; the first click always shows `+`**, also when the stored sign is `-`; the knob toggles +/-. Outer knob
  right: hours, two cells as one value, first click `00`, **00..12 for both signs**, wraps (12 -> 00, ccw from 00 gives
  12). Right again: minutes, two cells as one value, **only `00` and `30`**. The outer knob stops at the sign and at the
  minutes. ENT accepts (untouched parts = 00), the time changes at once (`-10:30`: 2251 UTC -> `1221`), the cursor
  moves to Mag Var. CLR restores the old offset. The offset is kept when another zone is selected and over a relaunch.
- **The date is the zone's date:** `29 FEB 00 2255 UTC` read `01 MAR 00 1055 LCL` at +12:00, and a date typed in is taken
  in the selected zone.
- **Mag Var with the cursor on:** `Mag Var: >Auto`, `Auto` cells 17-20 underlined and flashing; `>` in 16 and the label
  do not flash. (Not explored further; CLR toggle and ENT defect are recorded.)

## 5. SET 8 (measured)

```
        0000000000111111111122
        01234567890123456789012
row 0  |19.7nm|   SET UNITS:   |    cells 10-19
row 1  |C29   |Baro    : "     |    `Baro` 7-10, `:` 15, value field 17-18
row 2  |   Leg|Alt-APT : ft    |    `Alt-APT` 7-13, `:` 15, value field 17-18
row 3  |SET 8 |Dist-Vel: nm-kt |    `Dist-Vel:` 7-15, value field 17-21
```

- **CRSR lands on Baro.** Order cw: Baro -> Alt-APT -> Dist-Vel (stops); ccw from Baro: the mode field `Leg`, stops.
- Underlined cells: Baro 17-18 (two cells, also for the one-character `"`), Alt-APT 17-18 (also for `m`),
  Dist-Vel 17-21. The value flashes, the underline stays.
- **Values, inner knob clockwise, wrapping:** Baro `"` -> `mB` -> `hP` -> `"`; Alt-APT `ft` <-> `m`; Dist-Vel `nm-kt` <->
  `km-k/h`. Counter-clockwise is the reverse. **No name line under any field.**
- **`k/h` is two cells, not three:** `km-` in 17-19 and a two-cell ligature in 20-21 that is not in `matrix.glyphs`:
  cell 20 `......./.#..#../.#.#.../.##..../.#.#..#/.#..##./....#../...#.../.......`,
  cell 21 `......./..#..../.#...../#.#..../..#..../..###../..#..#./..#..#./.......` (9 dot rows each, `/` between rows).
  The same pair is the speed unit in the status column.
- **Immediate, no ENT step:** the value applies with each click; ENT does nothing and the cursor stays.
- Seen on other pages at once (cursor still on):
  - status column distance `19.7nm` -> `36.5km` (large digits, unit in cells 4-5);
  - status column speed (APT pages) `   0kt` -> `   0` + the `k/h` pair in cells 4-5;
  - APT 1 elevation `>C29       283m ` (was ft); APT 4 runway lengths `  663m   TRF`, `  906m   HRD LPC`;
  - APT 2 `> 63°To 36.5km`; INT 1 `>133°To  199km`; Initialization `  27km`; Self Test `63.9 km`;
  - ALT 1: `  BARO: 1013mB  ` (digits 15-18, unit 19-20), `  BARO: 1013hP  ` (same cells), `  BARO:29.92"   `
    (digits 14-18, `"` 19); `  MSA   1040m   ` / `  ESA   1040m   `; ALT 1 opens with the cursor on the baro value;
  - ALT 2 in metric: `:00000 to :00000`, `C29   :  +00km`, `GS:000  +0000mpm`.
- Restored to `"`, `ft`, `nm-kt`.

## 6. What a simulation would get wrong by guessing

1. The Self Test distance and the Initialization distance are in the SET 8 unit (`63.9 km`).
2. CRSR works on the Self Test and Initialization pages; with the cursor off ENT is dead; turning it on again puts it on
   the **date** on the Initialization page (not `Ok?`), on `Ok?` on the Self Test page.
3. Prompts (`Ok?`, `Acknowledge?`) flash together with their underline; data fields keep the underline and flash only
   the characters; a reverse cell flashes as a whole.
4. Date entry starts at `01 ___ __` (not at the old date), the day is one two-digit value 01-31 regardless of the
   month, the year is two separate digits, validation happens only at ENT (`Invald` / ` Ent  ` in the status column
   for about 4 s, old date kept), untouched parts become JAN / 0.
5. An open entry traps the outer knob inside the field; only ENT or CLR ends it.
6. Hours are one two-digit value, minutes two digits; longitude degrees are a two-digit value (00-17) plus a digit,
   latitude degrees two separate digits (tens 0-8).
7. Each lat/lon ENT recomputes Ref/radial/distance at once; the radial is dashed when the position is the reference.
8. The zone has no name line on the Initialization page; the LCL offset can only be set on SET 2.
9. LCL offset: first click always `+`, hours 00-12 as one value, minutes only 00/30.
10. The date shown is the date of the selected zone.
11. On SET 2 the time display freezes while the cursor is on the date field (trainer), and the seconds read `:00`
    during a time entry.
12. From the first page field the outer knob goes counter-clockwise to the mode field `Leg` on SET 2 and SET 8.
13. `k/h` is a two-cell ligature; Baro's and Alt-APT's cursor is two cells wide even for `"` and `m`.
14. Baro in mB/hP is four digits with a blank before (`BARO: 1013mB`), inches five cells directly after the colon.
15. The trainer's data base page says `Expired` (past tense) for an expired data base.
16. The fuel page has `Full?` on row 2 and `Ok?` alone on row 3 (trainer; the Self Test video at 04:40 to 05:20 has both on one line but is
    not cell-exact).

## Differences from the real-unit videos

- Reference fill on the Initialization page: at once in the trainer, about 0.7 s late on the installed 89B.
- Radial at 0 distance: `---°` in the trainer (position typed as exactly the airport), a number in the videos.
- Time freeze with the cursor on: only on the date field in the trainer; on date and time in the SET video.
- No VFR page in the trainer (it is an 89B); data base wording `Expired` versus `Expires`.

## Oddity

After the first relaunch Dist-Vel came up as `km-k/h` although it had been set back to `nm-kt` before closing (Baro and
Alt-APT came up as left). Set to `nm-kt` again, the second relaunch came up in nm. Cause unknown; it gave the `63.9 km`
reading above.

## Not done

The Initialization page with an invalid date; the cursor order on the Initialization page with LCL selected (no offset
field is drawn there); the first hemisphere click from S or E; ident entry in the WPT field; Mag Var beyond its text;
the fuel page beyond its text; ALT 2 beyond one read.

## State left behind

Trainer running, maximized, started up, on APT 5 of C29, Leg, cursor off, knob pushed in. Date and time are the PC
clock's again (relaunch), zone UTC, LCL offset +00:00 (as found), units `"` / ft / nm-kt (as found), position
N 42°56.92' W 89°55.09' (as found, retyped on the Initialization page), GS 0. Not changed: FPL 0, user waypoints, Mag Var.
The mode field received a few inner-knob clicks by mistake (cursor on `Leg`); the mode still reads `Leg`.
