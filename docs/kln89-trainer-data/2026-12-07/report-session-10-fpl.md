# KLN 89 trainer check for session 10: the flight plan pages (2026-12-07)

An agent check of about 45 minutes on the KLN 89 trainer (VM "Windows 98", trainer maximized). The VM was not
started, stopped or reset, and the trainer program was not relaunched. Every screen was read dot by dot with the kept
reader (`claude-index/tools/kln89-trainer/screen.py`), most of them from two shots 0.3 s apart to get past the flash.
The screenshots are in the maintainer's local library of trainer screenshots, `2026-12-07/session-10-fpl/`, outside
the repository; the file names below are the stems there (`-1`, `-2` for the shots of one step).

## Conventions

- Cells are counted 0 to 22 in each of the four text rows. The status column is cells 0 to 5, cell 6 is the vertical
  divider (`|` below), the page area is cells 7 to 22.
- In the screen texts the outer `|` are not cells. A line of marks under a row gives `u` for a cell with the cursor's
  underline and `r` for a cell in reverse video.
- `_` is the low dash glyph of a blank ident field (dot row 7). `¤` stands for a glyph without an ASCII form: in cell 7
  the leg symbols (`leg-from`, `leg-to`) or the active arrow; `¤¤` in cells 0 and 1 of status row 2 is the Ent prompt
  or the message prompt (named in each case). The status distance is written out (`5.4nm`) although it is drawn in the
  large digits.
- The rightmost dot column (in cell 22) is hidden under the window frame, so the reader cannot identify the last letter
  of the column label (`s` of `Dis`, `E` of `ETE`, `C` of `UTC`, `k` of `Dtk`, `S` of `OBS`); the labels were read from
  the dots of cells 20 and 21 and from the cycle order.
- The aircraft stood still (GS 0) except for one short run at 999 kt to read ETE and ETA.

## State found

- Running maximized on NAV 1, Leg, a Direct To to the user waypoint `A` (N 43°00.00' W 88°00.00') active, 5.4 NM.
  FPL 0 empty and FPL 1 to FPL 25 all empty (`Copy FPL 0?` on each). SET 4 turn anticipation `DISABLED`. SET 1
  N 42°54.58' W 87°59.47', 0 kt, 282°. The knob was pushed in.
- The user data still holds the user waypoints of session 8b at N 0 E 0; the first inner click in an ident field
  autofills them (`A`, then `B` at N 0 E 0, 5317 NM). The plans were therefore built from `A`, `BAE` (B, then the
  second character `A` gives `BADAN`, the third character one step gives `BAE`) and `C29` (C, then the second
  character eight counter-clockwise steps from blank).

## The test plans

- FPL 0 with 20 en route waypoints: `A BAE C29 BAE C29 ... BAE`, later rearranged to `C29 BAE C29 ... C29 A` (A
  last), copied to FPL 1, and FPL 1 activated inverted (`A C29 BAE ... C29`).
- FPL 2 `BAE C29 A` for the short-plan views.
- The aircraft stood 5.4 NM south of `A`, so a plan with `A` first made leg 1->2 the nearest leg and a plan with `A`
  last made leg 19->20 the nearest leg.

## Q1: the make-room question and `Fpl Is Full`

FPL 0 full (20 en route), the inner knob on a waypoint with the cursor:

**a) Direct To waypoint 1 (`A`) active, inner knob right on row 20** (`q1-dto1-ir`):

```
row 0 | 5.4nm| 17:C29     >Dis|
row 1 |A     | 18:BAE      896|
row 2 |Fpl Is| 19:C29      951|
      |rrrrrr                 |
row 3 | Full | 20:BAE     1006|
      |rrrrrr     uuuuu       |
```

`Fpl Is` / ` Full ` in reverse video over status rows 2 and 3 (cells 0 to 5; the mode and the page id covered),
steady, for about 5 s (`q1-dto1-time2`: shown from the click to about 5.3 s after it, then `Leg` / `*CRSR*` again).
Nothing else changes: the plan, the cursor (still on row 20) and the page stay; no question, no insert row.

**b) Leg 1->2 active (`A` -> `BAE`, waypoint 1 is the FROM), inner knob right on row 20** (`q1-leg12-ir`): the same
`Fpl Is` / ` Full`, the cursor stays on row 20. **Inner knob left on row 1** (`q1-leg12-il-row1`): the same.

**c) Leg 19->20 active (`C29` -> `A`), inner knob right on row 20** (`q1-leg1920-ir`), two shots in the flash:

```
row 0 | 5.4nm| Delete 1 Wpt   |
row 1 |A     | to Make Room   |
row 2 |¤¤ Leg|in Flight Plan  |       ¤¤ = Ent prompt, flashing with Continue?
row 3 |*CRSR*|  Continue?     |
      |         uuuuuuuuu     |
```

and in the dark phase the page area of row 3 blank and no Ent prompt. Cells: `Delete 1 Wpt` 8 to 19, `to Make Room`
8 to 19, `in Flight Plan` 7 to 20, `Continue?` 9 to 17 underlined and flashing. The whole page area is the question;
the plan rows are gone while it shows. ENT (`q1-leg1920-ent`) deleted waypoint 1 (`C29`), renumbered the plan and
opened the insert row in front of the waypoint the knob was turned on (now row 19) with `A` (the last used ident)
pending in reverse video and the Ent prompt; the old row 20 `A` followed it as row 20. CLR, CRSR and the knobs on the
question were checked on 2026-10-23 and not repeated (CLR and CRSR cancel, the knobs do nothing).

**d) Direct To off the plan (`BADAN`) active, Leg mode, inner knob right on row 19** (`q1-dtoff-ir`): the make-room
question as in c), with the message prompt (a message was pending) flashing in status cells 0 and 1.

**e) FPL 1, a copy with 20 waypoints, inner knob right on row 20** (`q1-fpl1-ir`): the same make-room question, full
page.

**Blank end position:** a plan of 20 en route waypoints has none, on FPL 0 and on a numbered plan (the outer knob stops
at row 20, see Q3), as recorded on 2026-10-07.

**Reading:** `Fpl Is Full` came in every run where waypoint 1 was in use (the Direct To target, or the FROM of the
active leg), the make-room question in every run where it was not (a later leg, an off-plan Direct To, a numbered
plan). Waypoint 1 is the one the question would delete. Not tried: a Direct To to a later plan waypoint, waypoint 1 as
the TO of the active leg, OBS mode.

## Q2: where CRSR puts the cursor on FPL 0

- **Empty FPL 0** (`q2-empty-crsr`): on the blank row 1, cells 11 to 15 underlined:
  ```
  row 0 | 5.4nm|  1:_____   >Dis|
        |           uuuuu       |
  row 1 |A     |                |
  row 2 |   Leg|                |
  row 3 |*CRSR*|                |
  ```
- **Waypoints and leg 1->2 active, not scrolled** (`q2-leg12-crsr`): on the column label, cells 20 to 22 underlined
  (20 and 21 read, 22 hidden). The `>` in cell 19 does not flash; the label text does (`>   ` in the dark phase, the
  underline stays).
- **Scrolled** (top row 17, cursor turned off and on, `q2-scrolled-off`, `q2-scrolled-crsr`): the list stays scrolled
  with the cursor off (rows 17, 18, 19, 20), and CRSR puts the cursor on the label again with the list still at 17.
- **An off-plan Direct To** (Leg mode): on the label too (18 clockwise steps from there reached row 19).
- **OBS mode** (off-plan Direct To, `q7-c0`): on the OBS course in status row 2, cells 3 to 5, not on the label.

## Q3: the outer knob's stops

**FPL 0, 20 waypoints, leg 1->2 active** (`q3-f0-or1..6`, `q3-f0-ol1..9`, `q3-f0-b1..2`, `q3-f0-c0..4`): `Leg`
(status cells 3 to 5), row 1, the label `>Dis`, row 2, row 3, ... row 20, and back the same way; no wrap at either end
(at row 20 and at `Leg` a further click changes nothing). The label is a stop between the top visible row and the next
one: clockwise from the label to row 2; with the list scrolled to 5 at the top, counter-clockwise from row 6 went to
the label, then to row 5, then row 4. Scrolling clockwise: the cursor moves down to screen row 2, then the first three
screen rows scroll one waypoint per step with the cursor on screen row 2; screen row 3 shows the last waypoint (20)
the whole time, until the cursor reaches it (rows 17, 18, 19, cursor on 20 in row 3). Counter-clockwise the cursor
stays on screen row 0 and the rows scroll down.

```
q3-f0-or4 (clockwise from the label, fourth step):
row 0 |17.9nm|  3:C29     >Dis|
row 1 |BAE   |  4:BAE      127|
row 2 |   Leg|  5:C29      182|
      |           uuuuu       |
row 3 |*CRSR*| 20:BAE     1004|
```

**FPL 1, 20 waypoints** (`q3-n-0`, `q3-n-or1..6`, `q3-n-e0..3`): `Use?` (cells 7 to 10), the whole header
`Use? Inverted?` (cells 7 to 20), row 1, the label `>Dis` (row 1, cells 20 to 22), row 2, row 3, ... row 20; it stops
at row 20. The header stays on row 0; screen rows 1 and 2 scroll with the cursor on screen row 2, and screen row 3
keeps the last waypoint (20) until the cursor reaches it. The way back to `Use?` was not stepped in full.

```
q3-n-or5:
row 0 |60.9nm|Use? Inverted?  |
row 1 |BADAN |  2:BAE     >Dis|
row 2 |¤¤ Leg|  3:C29      110|
      |rr         uuuuu       |       rr = message prompt
row 3 |*CRSR*| 20:A       1054|
```

## Q4: the rows with the cursor off

- **Numbered plan with more than three waypoints** (FPL 1, 20 waypoints, `q9-copied`): header, rows 1 and 2, the last
  waypoint:
  ```
  row 0 |60.9nm|Use? Inverted?  |
  row 1 |BADAN |  1:C29     >Dis|
  row 2 |¤¤ Leg|  2:BAE       55|
  row 3 |FPL 1 | 20:A       1054|
  ```
- **Numbered plan with three** (FPL 2 `BAE C29 A`, left and entered again, `q4-fpl2-3wpt-fresh`): rows 1, 2, 3, no
  blank row. Right after the third was added and the cursor turned off, the list stayed scrolled (`2:C29`, `3:A`,
  `4:_____`).
- **Numbered plan with two** (FPL 2 `BAE C29`, entered fresh, `q4-fpl2-2wpt-fresh`; the same right after it was built,
  `q4-fpl2-2wpt-off`): the blank row shows:
  ```
  row 0 |--.-nm|Use? Inverted?  |
  row 1 |------|  1:BAE     >Dis|
  row 2 |   Leg|  2:C29       55|
  row 3 |FPL 2 |  3:_____       |
  ```
  An empty numbered plan: `Copy FPL 0?` in row 0 and `  1:_____   >Dis` in row 1.
- **FPL 0 with 20** (leg 1->2, `c02`): rows 1, 2, 3 and 20. A scroll left by the cursor stays (17, 18, 19 and 20,
  `q2-scrolled-off`).
- **FPL 0 with three** (`q8-b1`, leg 2->3): rows 1, 2, 3 and the blank `4:_____` in row 3.
- **FPL 0 with three and a Direct To to waypoint 1** (`q8-b4`): row 0 empty but for the label, then rows 1, 2, 3; no
  blank row:
  ```
  row 0 | 9.1nm|            >Dis|
  row 1 |BAE   |¤ 1:BAE        9|       ¤ = active arrow
  row 2 |¤¤ Leg|  2:C29       64|
  row 3 |FPL 0 |  3:A        132|
  ```
- **FPL 0 with two** (`q4-fpl0-2wpt-off`, leg 1->2): `1:C29`, `2:A`, `3:_____` in row 2, row 3 empty.
- **FPL 0 with one** (`q4-fpl0-1wpt-off`): `1:A`, `2:_____`.
- The blank row's dashes are steady with the cursor off; under the cursor they flash.
- **The inner knob with the cursor off** pages FPL 0, FPL 1, ... FPL 25, FPL 0 (the inventory at the start went
  through all of them one click each).

## Q5: the cells of the rows

- **Waypoint row** (both pages): cell 7 the leg symbol or the active arrow (FPL 0 only), the number right-aligned in
  cells 8 and 9 (` 1`, `20`), `:` in cell 10, the ident in cells 11 to 15, the value right-aligned to cell 22.
- **Label:** `>` in cell 19, the label in cells 20 to 22; on row 0 of FPL 0 and on row 1 of a numbered plan. It covers
  the value of the row it stands on: that row's value is never shown.
- **Numbered plan header:** `Use? Inverted?` in cells 7 to 20; `Copy FPL 0?` in cells 7 to 17. A numbered plan's `Dis`
  is the distance along the plan from waypoint 1 (`55`, `110`, ... `1054`).
- **Leg symbols on FPL 0:** `leg-from` in cell 7 of the FROM row and `leg-to` in cell 7 of the TO row; with a Direct
  To to a plan waypoint the active arrow in cell 7 of that row and no leg symbols.
- **The column on FPL 0** is cycled by **CLR with the cursor on the label**; the inner knob does nothing there
  (`q5-col1..4`, `q5-clr1..5`): `Dis` -> `ETE` -> `UTC` (the ETA, labeled with the time zone) -> `Dtk` -> `Dis`. The
  choice stayed after the cursor was turned off and on and after other pages. In OBS mode the fourth label is `OBS`
  instead of `Dtk` (`q7-dclr1..4`: `Dis` -> `ETE` -> `UTC` -> `OBS` -> `Dis`).
- **Values, leg 1->2 (`A` -> `C29`) active** (`q5-gs-*` at 999 kt, `q5-clr*` at 0 kt):

  | | row 2 `C29` (active TO) | row 3 `BAE` | row 20 `C29` |
  |---|---|---|---|
  | Dis | `  63` | ` 118` | `1049` |
  | ETE at 999 kt | `0:04` | `0:07` | `1:05` |
  | ETE at 0 kt | `--:--` (cells 18 to 22) | `--:--` | `--:--` |
  | UTC at 999 kt | `1839` | `1843` | `1939` |
  | UTC at 0 kt | `----` (cells 19 to 22) | `----` | `----` |
  | Dtk | `282°` | ` 93°` | `275°` |

  Dis beside the active TO is the distance to go (17.9 NM showed `18`); later rows add the leg lengths; four digits fit
  (`1006`). Dtk beside the active TO is the leg's DTK. Dis carries no `nm`.
- **Rows before the active TO show no value** (blank cells), the FROM row included (`d10`: `18:C29` and `19:BAE`
  blank, `20:A` with `5`).
- **An off-plan Direct To in Leg mode:** every row shows `----` in cells 19 to 22 (`e04-fpl0-dtoff`).
- **A row with an ident entry pending** shows `----`.

## Q6: the pulled inner knob on ACT

- **Leg 1->2 of the 20-waypoint plan active** (ACT 1 of `2 C29`, `q6-*`): pulled, each inner click right showed the
  next plan waypoint (`3 BAE`, `4 C29`, ...); from `20 C29` it went to `1 A` (the waypoint before the active leg), then
  `2 C29` with the active arrow in cell 7, then `3 BAE`. Counter-clockwise from `1 A` it went to `20 C29`. The scan runs
  over the whole plan and wraps both ways; the waypoints before the active one are in it.
- **Direct To off the plan** (`BADAN`; ACT 1 `¤   BADAN  I`: arrow in cell 7, no number, ident 11 to 15, type letter in
  cell 18; `q6-d-*`): right `1 A`, `2 C29`, `3 BAE`; left from `1 A` went to `BADAN`, then to `20 C29`. The off-plan
  target is in the scan between the last waypoint and waypoint 1.
- The pull was checked on the knob drawing (the inner knob is drawn shaded when pulled). After the push the ACT page kept
  showing the scanned waypoint (`20 C29`).

## Q7: FPL 0 in OBS mode with an off-plan Direct To

OBS pressed with the Direct To `BADAN` active (`q7-obs`: the course `340` in status cells 3 to 5 under the cursor),
then FPL 0 (`q7-fpl0-obs`):

```
row 0 |51.2nm|  1:A       >Dis|
row 1 |BADAN |  2:C29         |
row 2 |   340|  3:BAE         |
row 3 |FPL 0 | 20:C29         |
```

The values are **blank** in every column (`Dis`, `ETE`, `UTC`, `OBS`), not dashes; in Leg mode the same plan with the
same Direct To showed `----`. The label stays at the stored choice (`>Dis`); `OBS` is the fourth choice of the cycle.

## Q8: `Delete FPL?` on FPL 0

- The question (cursor off, CLR, `q8-a-clr`): `Delete FPL?` in cells 7 to 17 of row 0, underlined, flashing, the Ent
  prompt in status cells 0 and 1, `*CRSR*`; the plan rows move down one row (rows 1, 2 and the last in rows 1 to 3) and
  the label goes to row 1:
  ```
  row 0 |54.8nm|Delete FPL?     |
        |       uuuuuuuuuuu     |
  row 1 |C29   |¤ 1:A       >Dis|
  row 2 |¤¤ Leg|¤ 2:C29       55|
  row 3 |*CRSR*| 20:C29     1041|
  ```
- **A plan leg active** (`A` -> `C29`), ENT (`q8-a-ent`, `q8-a-nav1`): FPL 0 empty with the cursor off and **nothing
  active**: status `--.-nm`, `------`, `Leg`. NAV 1: row 0 empty (no ident), `FLAG` over the dots, `DTK ---° TK ---°`,
  `>---°To    --:--`.
- **A Direct To to plan waypoint 1 active** (`BAE`, made from its FPL 0 row: DTO, ENT), ENT (`q8-b6`, `q8-b7-nav1`):
  FPL 0 empty with the cursor off, **the Direct To stays**: status `9.1nm`, `BAE`; NAV 1 shows the Direct To symbol and
  the active arrow in cells 14 and 15, `BAE` from cell 17, `DTK  10°`, `> 10°To`.

## Q9: Copy FPL 0, then Use? Inverted?

- `Copy FPL 0?` (empty FPL 1: CRSR lands on the blank row 1, one OL; `q9-copy-cursor`): ENT copied the 20 waypoints and
  turned the cursor off on FPL 1 (`q9-copied`), as recorded on 2026-10-11.
- CRSR (on `Use?`), OR (the whole header, flashing as a block), ENT (`q9-inv-sel`, `q9-inv-after`): the unit showed
  **FPL 0 with the cursor off**, holding the inverted plan, the nearest leg active (`A` -> `C29`, leg 1->2); the Direct
  To `BADAN` that was active was dropped.

## Follow-up 1: the underline of the flashing prompts

Read dot by dot with a burst of shots about 0.17 s apart; "lit" counts the glyph dots (dot rows 0 to 7) of the field,
"row 8" is the underline row of the same cells.

| Prompt | Frames (`u-*` stems) | Light phase | Dark phase |
|---|---|---|---|
| `Use?` (cells 7 to 10, FPL 1 holding `A`) | `u-use-b01..12`, 3 dark | 49 dots, row 8 all lit | 0 dots, row 8 all dark |
| `Use? Inverted?` (cells 7 to 20) | `u-useinv-b01..12`, 2 dark | 153 dots, row 8 all lit | 0, all dark |
| `Copy FPL 0?` (cells 7 to 17, empty FPL 1) | `u-copy-b01..10`, 3 dark | 117, all lit | 0, all dark |
| `Del A     ?` (cells 7 to 17, row 1 of FPL 1) | `u-del-b01..12`, 3 dark | 67, all lit | 0, all dark |
| `Delete FPL?` (FPL 0 and FPL 2, main check) | `q8-a-clr-1..2`, `r08b-1..2`, 2 dark | 128, all lit | 0, all dark |
| `Continue?` (cells 9 to 17, main check) | `q1-leg1920-ir`, `q1-dtoff-ir`, `q1-fpl1-ir`, 9 frames, 4 dark | 104, all lit | 0, all dark |

The underline goes dark together with the characters, every time. While `Use?` flashes, `Inverted?` stays lit with no
underline (104 dots in every frame). For comparison, from the main check: the column label `>Dis` under the cursor
keeps its underline lit in the dark phase while `Dis` goes dark and `>` stays (`q2-scrolled-crsr-1..2`: row 8 of cells
20 and 21 lit in both frames, glyph dots 32 then 7, the 7 being the `>`).

## Follow-up 2: the inner knob on the ETA column, and the cell 7 symbols

FPL 1 `A BAE` activated (leg `A` -> `BAE`), cursor on the label, CLR twice to the ETA choice `>UTC`:

- One inner click right (`z02-ir`): the label became `>GST`, the cursor stayed on it. SET 2 then showed
  `TIME 1552:10 GST` and `Greenland Std` (`z03-set2`): the system time zone changed. One inner click left on the
  label (`z04-il`) brought `>UTC` back, and SET 2 showed `TIME 1852:30 UTC`, `Cord Univers/Z` (`z05-set2`). On `Dis`,
  `ETE` and `Dtk` the inner knob does nothing (Q5).

Cell 7 dot pictures (dot rows 0 to 8 of the text row, row 8 the underline row; 7 dot columns), from `x06-1` and
`z07-1`:

```
FROM (row 1:A)   TO (row 2:BAE)   Direct To active arrow (row 1:A)
.......          .#.....          .......
.......          .#.....          .......
.......          .#.#...          ...#...
.......          .#.##..          ...##..
.#####.          .#####.          ######.
.#.....          ...##..          ...##..
.#.....          ...#...          ...#...
.#.....          .......          .......
.#.....          .......          .......
```

The FROM stem runs to the bottom dot row and the TO stem starts at the top one, so the two cells join into one bracket
across the row boundary. With the Direct To, cell 7 of the rows above and below is empty.

Restored afterward: the zone back to UTC, the column back to `Dis`, FPL 0 and FPL 1 deleted again (empty, as found),
the Direct To to `A` active again (it survived `Delete FPL?`, as in Q8).

## Side observations

- Deleting row 1 while it was the FROM of the active leg 1->2 (20 waypoints) re-oriented onto the new leg 1->2.
  Deleting the FROM of the only leg (FPL 0 `C29 A`) left `A` alone and nothing active.
- After an insert confirmed with ENT, ENT, the cursor was on the waypoint after the inserted one.
- `Del A     ?` on a numbered plan's row 3 left the row's value visible at the right (`Del A     ?  122`, the underline
  over cells 7 to 21).

## Left behind

- The trainer maximized on NAV 1, Leg, cursor off, knob pushed in, a Direct To to `A` active again (as found), a message
  pending (the M prompt).
- FPL 0 and FPL 1 to FPL 25 empty (as found). SET 4 `DISABLED` (unchanged). No user waypoint added or changed.
- Changed: the position. The 999 kt run moved the aircraft to SET 1 N 42°57.91' W 88°17.84', 0 kt, heading 295° (found
  at N 42°54.58' W 87°59.47', 282°); `A` is now 13.4 NM away at 086°.
