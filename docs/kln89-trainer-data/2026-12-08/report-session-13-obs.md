# KLN 89 trainer: Leg and OBS mode, the CDI scale and the magnetic variation (2026-12-08, session 13)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B GPS ORS 02`) in the VM "Windows 98" for
session 13. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`), each state from two to eight shots because the cursor
flashes; graphics (the NAV 1 deviation indicator, the NAV 4 map) were sampled on the dot grid or looked at in crops. The
screenshots are in the maintainer's local library of trainer screenshots, `2026-12-08/session-13-obs/`, outside the
repository; this report names them by file name (`<name>-<n>.png`, n = shot number of a burst). The VM was not started,
stopped or reset; the trainer program was closed and started once (question 10). About 2 h 15 min, driven by mouse
only.

**Conventions.** Cells 0 to 22 across the screen; the status column is cells 0-5, the divider cell 6, the page area
cells 7-22. Rows 0 to 3 from the top. In the screen dumps `¤` stands for a glyph that is not a plain character (large
digits, the degree sign, the arrows, the CDI dots, the message prompt), `?` for a graphic cell; a line of `u` under a
row marks underlined cells, `r` cells in reverse video. "Observed" = seen on the screen; "inferred" = my reading.

**Found state.** Maximized on NAV 4 (range 160, north up, row 3 on groundspeed), Leg, a Direct To `CLI` active
(`CLI` is the Clintonville NDB, 209 kHz, 101 NM north), FPL 0 empty, the message `*GPS Course is 355°` pending, SET 1
N 42°57.97' W 88°18.09', GS 0, HDG 355, Mag Var Auto, CDI scale 5.0, units nm, knob pushed (`s00-start`, `s01-msg`).

## 1. OBS pressed in Leg mode (an active waypoint)

| Page and cursor | After OBS | Shots |
|---|---|---|
| NAV 1, cursor off | cursor on the OBS course, page id `*CRSR*` | `q1-nav1-obs` |
| NAV 1, cursor on line 4 | cursor moves to the course | `q1-nav1-cursoron-obs` |
| NAV 3, cursor off | cursor on the course, `*CRSR*` | `q1-nav3-obs` |
| VOR 1 (BJB), cursor off | cursor on the course, `*CRSR*` | `q1-vor-obs` |
| SET 2, cursor off | cursor on the course, `*CRSR*` | `q1d-set2-obs` |
| FPL 0, cursor off (empty plan) | cursor on the course, `*CRSR*` | `q1-fpl0-obs` |
| FPL 0, cursor on the blank row 4 of a plan | cursor on the course | `q14-fplp-obs` |
| VOR 1, ident entry open (`C` typed, not ENTered) | cursor on the course; the typed `C` with its dashes stays on the page | `q1f-vor-obs` |
| FPL 0, ident entry open (row 1 `A` pending, insert row `2:_____` under it) | cursor on the course; the pending `A` and the `2:_____` row stay drawn | `q1f-fpl0-obs`, `q1f-fpl0-r2b` |
| Direct To page (default `BAE` in reverse) | mode field shows the course, NOT underlined; the cursor stays on the Direct To field; title unchanged | `q1g-dto-obs` |
| NEAREST menu, cursor on `APT?` | mode field shows the course, not underlined; the cursor stays on `APT?` | `q1h-nrst-obs` |
| Message page | the message page closes; the page beneath (NAV 1) comes back with the cursor on the course, `*CRSR*` | `q1i-msg-obs` |
| Duplicate Waypoint page, cursor on row 1 | the course is shown underlined AND the row keeps its underline; afterwards the outer knob moved the row cursor (row 2) while the course kept its underline (a drawing mix-up, probably a trainer defect) | `q13-dup-obs`, `q13-dup-obs-or` |

- **Every ordinary page** (with the cursor off or on a field) put the cursor on the course; the cursor-on page shows
  `*CRSR*` in place of its page id (high, 9 pages).
- **The open entries:** on VOR 1 the typed ident stayed after the cursor had moved to the course and after CRSR turned
  the cursor off (`C` with the unknown-ident dashes, as session 4 describes for an ident that is not in the database);
  the outer knob back to the ident found `C` with the ident cell underlined (`q1f-vor-or`, `q1f-vor-off`). On FPL 0
  the state was stuck (twice, high): with the cursor on the course the outer knob clockwise did not move the cursor
  and ENT did nothing (`q1f-fpl0-or`, `q1f-fpl0-r2c`, `q1f-fpl0-r2d`, `q1f-fpl0-r2e`); CRSR (cursor off) or OBS (back to
  Leg, cursor off) then dropped the pending `A` and the insert row, leaving FPL 0 as before (`q1f-fpl0-off`,
  `q1f-fpl0-r2f`). Inferred: a trainer defect, not a rule to copy.

## 2. OBS pressed in OBS mode (back to Leg)

| Cursor before | After OBS | Shots |
|---|---|---|
| on the course (NAV 1, twice; FPL 0) | cursor off, page id back | `q2-nav1-obs-leg`, `q1f-fpl0-r2f`, `r-a` |
| off (FPL 0) | stays off | `q2-fpl0-off-obsleg` |
| on NAV 1 line 4 | stays on line 4, `*CRSR*` | `q2b-obs-leg` |
| on the NAV 3 zone (`UTC`) | stays on the zone | `q2-nav3-obsleg` |
| on the VOR 1 ident cell 8 | stays on the ident | `q14-vor-obsleg` |
| on SET 8 `Dist-Vel` | stays (inferred from the next steps) | `q13-oth1-pre` |
| on the NEAREST menu `APT?` | stays | `q2-nrst-obsleg` |
| on a NAV 4 row 3 field | stays on row 3 | `q6-nav4-leg2` |
| **on FPL 0 row 1 (empty plan, twice; a plan, once) or on the `>Dis` label (a plan)** | **cursor off**, page id `FPL 0` | `q1f-fpl0-pre`, `q14-fpl0-r2b`, `q14-fplp-obsleg`, `q14-fplp-lbl-obs` |

- High: the cursor leaves only the course itself; elsewhere it stays, except on FPL 0, where OBS to Leg turned the
  cursor off from row 1 and from the label (4 of 4).

## 3. CRSR in OBS mode, and the outer knob from the course

| Page | CRSR (from cursor off) lands on | Outer knob clockwise from the course | Shots |
|---|---|---|---|
| NAV 1 | the course | line 2 (cells 8-21), then line 4 (8-16); stops there | `q3-nav1-crsr`, `q3-nav1-or1..3` |
| NAV 2 | the course | `>PRESENT POSN` (cells 9-20) | `q3-nav2-crsr`, `q3-nav2-or` |
| NAV 3 | the course | the zone `UTC` (cells 13-15) | `q3-nav3-crsr`, `q3-nav3-or` |
| VOR 1 | the course | ident cell 8 | `q3-vor-crsr`, `q3-vor-or` |
| APT 1 (KMWC) | the course | ident cell 8 | `q3-apt-crsr`, `q3-apt-or` |
| SET 2 | the course (in Leg it lands on the date) | the date (cells 12-20) | `q3-set2-crsr`, `q3-set2-or` |
| OTH 4 | the course | the first user waypoint row (cells 13-17) | `q3-oth4-crsr`, `q3-oth4-or` |
| CAL 1 | the course | `Wpt` (cells 8-10) | `q3-cal-crsr`, `q3-cal-or` |
| ACT 1 (off-plan Direct To KMWC) | the course | stays on the course (no field) | `q3-act-crsr`, `q3-act-or` |
| OTH 1 | the course | stays on the course | `q3-oth1-crsr`, `q3-oth1-or` |
| OTH 2 | the course | the first SV field (cells 7-8) | `q3-oth2`, `q3-oth2-or` |
| FPL 0 | the course (known) | row 1 (empty plan and a plan) | `q14-fpl0-or`, `q14-fplp-or` |

- **Counter-clockwise from the course the cursor stops** (NAV 1, twice: `q3-nav1-ol2`, `q3-nav1-ol3`); line 4, line 2,
  course, course.
- High for every page in the table (one run each, all alike); in OBS mode the course takes the place of `Leg` as the
  first stop, and CRSR lands on it on every page tried, also where the Leg-mode cursor lands on a page field (SET 2,
  OTH 2, CAL 1, NAV 3).

## 4. The OBS course field and the Leg field

- **Look:** cells 3-5 of status row 2 underlined (dot row 8); the three digits flash ~0.85 s on / 0.25 s off, the
  underline stays lit (`q1-nav1-obs-burst`, 8 shots 0.12 s apart: 2 dark).
- **Inner knob pushed:** 1° per click (354 + 15 clicks = `009`, back 15 = `354`; `q5-pad`, `q4-push`).
- **Inner knob pulled:** also 1° per click (`009` -> `010` -> `009`; `q4-pull-ir`, `q4-pull-il`; the knob drawing was
  checked pulled and pushed by comparing the knob pixels).
- **CLR and ENT** on the course: nothing (`q4-clr`, `q4-ent`).
- **`Leg` with the cursor on it** (Leg mode): underlined cells 3-5, the letters flash and the underline stays
  (`q4-leg-burst`); inner knob right and left, pulled inner knob, CLR and ENT do nothing (`q4-leg-ir`, `q4-leg-il`,
  `q4-leg-clr`, `q4-leg-ent`, `q4-leg-pull-ir`).

## 5. The status column in OBS mode

```
| ¤¤¤nm|        ¤ CLI   |
|   0kt|>  ¤¤¤¤???¤¤¤¤  |
|   354|         TK ---¤|      course in cells 3-5, zero padded, no degree sign
|   uuu                 |
|*CRSR*|>354¤To    --:--|
```

- Zero padded: `009`, `010`, `003`, `001`, `002` (high). No degree sign. Cells 0-1 keep the message prompt or the Ent
  prompt beside it (`¤¤ 018`).
- A scratchpad message covers status rows 2 and 3 completely, the course included: `Fpl Is` / ` Full ` in reverse
  video in OBS mode (`q11-full2`), `No Act` / ` Wpt  ` (question 12).
- Contrast, Leg mode: NAV 1's `DTK` is blank padded (`DTK  66°`, `DTK   2°`; `q10-keep-obs`, `r-f`).

## 6. NAV 1 and NAV 4 in OBS mode

```
NAV 1, OBS:   |        ¤ CLI   |   cell 14 blank (the Direct To symbol is gone), active arrow 15, ident 17-
              |>  ¤¤¤¤???¤¤¤¤  |
              |         TK ---¤|   cells 7-15 blank, TK 16-17, value 19-21, degree 22
              |>354¤To    --:--|
NAV 1, Leg:   |       ¤¤ CLI   |   Direct To symbol 14, arrow 15
              |DTK 355¤ TK ---¤|
```

- Line 3: only `TK` (high, every OBS screen of the session). Line 1: only the arrow and the ident (high).
- Line 4 `Fr`: CLR on line 4 cycles `To`, `Fr`, `Vnv Off` in OBS mode as in Leg; `>246°Fr` where `To` showed `66°`
  (`q6-fr`, `q6-vnv`, `q6-to`).
- **NAV 4 status row 3 in OBS mode cycles groundspeed, ETE, cross-track and back to groundspeed: the `DTK` choice is
  skipped** (7 CLR presses, two full cycles; `q6-nav4-clr1..7`). In Leg it cycles kt, ETE, XTK (`33.7` + arrow),
  `DTK331` (`q6-nav4-lclr1..3`). With row 3 on `DTK`, OBS switched row 3 to the groundspeed (`q6-nav4-dtk-obs`, one
  run).
- **The NAV 4 map in OBS mode draws the OBS course line through the active waypoint from edge to edge of the map, and
  no plan leg** (FPL 0 `A C29 BJB`, C29 active; the legs `A-C29` and `C29-BJB` vanished at OBS; turning the course from
  288 to 330 turned the line through C29 to 330; `q6-nav4-leg`, `q6-nav4-r`, `q6-nav4-obs`, `q6-nav4-330`). In OBS
  mode with the cursor on, `Menu?` shows as in Leg. High.

## 7. The Direct To page and ACTIVATE

- **Leg mode:** D-> pressed a second and a third time on the Direct To page keeps `DIRECT TO:` (`q7-leg-dto2`,
  `q7-leg-dto3`; high).
- **OBS mode:** each D-> toggles the title: `DIRECT TO:` -> `ACTIVATE:` -> `DIRECT TO:` -> `ACTIVATE:` (four presses,
  `q7-obs-dto2..4`). `ACTIVATE:` stands in cells 9-17 of row 0 (`DIRECT TO:` is 9-18); the ident field (cells 11-15 of
  row 2), its default in reverse video and the status column are as on the Direct To page:

```
| ¤.¤nm|  ACTIVATE:     |
|BAE   |                |
|¤¤ 003|    BAE         |
|           rrrrr       |
|*CRSR*|                |
```

- **ENT on a blank field** (CLR on the default, then ENT): back to the page beneath (FPL 0), nothing changed: the
  same active waypoint (BAE) and course 003 (`q7-act-clr`, `q7-act-blank-ent`).
- **CRSR on the ACTIVATE page** turns the cursor off as on the Direct To page: the field shows five steady dash glyphs,
  the default is dropped, status row 3 shows `DIR` (`q7-act-crsr`). **With the cursor off, D-> still toggles the
  title** (ACTIVATE -> DIRECT TO, `q7-act-off-dto`); CRSR turns the cursor on again on a blank flashing field
  (`q7-act-crsr-on`).
- **ACTIVATE with a waypoint not in FPL 0 works:** D->, D-> on APT 1 of KMWC (FPL 0 empty), ENT: KMWC active at once,
  straight to NAV 1, no approval page, course kept as a true course (`018` with SET 2 on 13° W; was BAE `003` at BAE's
  published 2° E), the deviation full scale (`q7-act2-a`, `q7-act2-b`). Also ACTIVATE on an FPL 0 row: waypoint 1 `A`
  and waypoint 5 `B` (`q11-act1b`, `q9-actb`).
- On the approval page after ENT on a typed ident (VOR 1 `BAE`, ident reversed, page id `VOR 1`), the outer knob
  counter-clockwise left the page for APT 1 and dropped the Direct To, in OBS mode and in Leg (`q13-appr-ol`,
  `q13-appr2-ol`).

## 8. SET 2 `Mag Var`

```
|Mag Var: >Auto  |    `Mag Var:` 7-14, `>` 16, `Auto` 17-20 (underlined 17-20 under the cursor, `>` not)
|Mag Var: > 0¤E  |    manual: value right aligned to 18, blank padded, degree 19, E/W 20
|Mag Var: >12¤W  |
|Mag Var: >13¤W  |
```

- **CLR on the field toggles Auto and manual**, and takes effect at once (the OBS course changed 354 -> 349 at the CLR
  to manual 0° E, and back at the CLR to Auto; `q8-clr`, `q8-auto`). Manual starts at the last manual value: 0° E the
  first time (where that came from is unknown), 13° W after 13° W had been entered (`q8-man2-again`, `q8-man3`).
- **Entry:** the first inner click opens a digit entry `>0_¤_`: the tens digit in reverse in cell 17 starting at 0,
  the other cells underscores (`q8-ir1`). Tens 0-9, 9 wraps to 0 (`q8-tens-wrap`). The outer knob clockwise goes to the
  ones digit (cell 18, first click 0) and then to E/W (cell 20, first click `E`, next `W`) (`q8-ones`, `q8-ew-ir`,
  `q8-ew-ir2`). The ones digit's wrap and the outer knob counter-clockwise were not tried. A two-digit `00` shows as
  ` 0`.
- **ENT is needed for an entered value:** during the digit entry the course stayed 349; at ENT it became 001 (12° W)
  (`q8-ew-ir2`, `q8-ent`). ENT drops the cursor focus while `*CRSR*` stays (the known trainer defect of 2026-10-11);
  the next CRSR presses and outer clicks then behaved as with the cursor off (`q8-man2-auto` landed on NDB 1).
- **Messages** (rows of the message page, `*` in cell 0 of the first row of each message, no `*` on its second row):

```
manual 12° W or 13° W:      *Nav Data Referenced To
                             User-Defined Mag Var
manual 0° E:                *Nav Data Referenced
                             To True North
VOR active in OBS mode:     *Mag Var for Published
                             VOR Being Used
```

  - Setting a manual value raised a flashing `M`; after the message page was read the `M` stayed steady (10 shots,
    `q8-mburst`): a lasting message. During an entry with the message already read, the Ent prompt replaced the `M`
    (`q8-zero-entry`).
  - Manual 0 replaced the User-Defined message by the True North message (`q8-zero-msg`); back to a nonzero value the
    User-Defined one came back (`q8-man3-msg`).
  - Back to Auto removed the `M` and the message at once (`q8-auto`).
  - With 13° W and a Direct To to the VOR BAE in OBS mode the course was 003, i.e. BAE's published 2° E and not 13° W,
    and the message page showed only `*Mag Var for Published VOR Being Used` (the User-Defined message not listed while
    the VOR was active) (`q8-vor-msg`). With KMWC active afterwards the User-Defined message was back (`q1i-msg`).

## 9. `OBS Waypoint > 200nm`

- ACTIVATE of the user waypoint `B` (N 0° E 0°, 5331 NM) in OBS mode, and OBS pressed with a Direct To to `B` active:
  the flashing `M` came at once, and the message page read `*OBS Waypoint > 200nm` in row 0 (cells 0-21), above the
  Mag Var message (`q9-msg`, `q9-obs-msg`). After reading, the `M` stayed steady. OBS back to Leg removed the message
  (`q9-leg-msg`). Not tried: a waypoint near 200 NM, the threshold, a waypoint moving out of range in flight.
- Side reading: with 5331 NM the status distance is four large digits in cells 0-3 (`5331nm`), and `Fly R   241nm` has
  no decimal.

## 10. The CDI scale

- NAV 1 line 2 `>CDI Scale:5.0nm` (`>` 7, text 8-22, `m` in the half-hidden cell 22). Inner knob clockwise
  5.0 -> 1.0 -> .30 -> 5.0 (wraps), counter-clockwise 1.0 -> 5.0 -> .30 -> 1.0 (wraps) (`q10-ir1..4`, `q10-il1..3`).
  0.3 shows as `.30`. In km: `9.3km`, `1.9km`, `.56km` in the same order (`q10-km-*`).
- The choice was kept over OBS on and off, a Direct To, and page changes (`q10-keep-*`), but a relaunch came up at
  5.0 (`9.3km`; `relaunch-f2`). Caveat: the same relaunch also came up in km although SET 8 had been set back to nm
  before closing (a relaunch has done that once before, 2026-12-05), and it dropped the Direct To; so the trainer's
  stored settings may not reflect the last state: low-medium for "not kept".
- **The deviation bar at a known cross-track** (OBS 066 on KMWC, `Fly R 0.14nm` at every scale, so the Fly value does
  not depend on the scale; NAV 1 line 2 sampled on the dot grid, columns counted from cell 7's first dot = 0): the
  plus signs stand at columns 24, 31, 38, 45, 52 and 66, 73, 80, 87, 94, the center (under the triangle) at 59, so
  five dots of 7 columns each side. The bar (2 columns, dot rows 0-8) stood at 59-60 at 5.0 (+0.5), 63-64 at 1.0
  (+4.5) and 74-75 at 0.30 (+15.5), where 0.14 NM / scale x 35 columns predicts +1.0, +4.9 and +16.3 (`q10-s50-2`,
  `q10-bar10-1`, `q10-bar03-1`). Full scale = the scale value at the fifth dot (inferred from the three readings).

```
1.0:  0  ...............................................................##...........
      3  ...#...................#......#......#......#......#.....####..##.#......#...
      4  ....#.................###....###....###....###....###...######.#####....###..
0.30: 0  ..........................................................................##.
      4  ....#.................###....###....###....###....###...######...###....####.
```

## 11. A full FPL 0 in OBS mode

- FPL 0 of 20 (`A C29 BJB` then `A B` alternating, `q11-add*`), OBS mode, C29 (waypoint 2) active: the inner knob on
  row 20 opened the make-room question ` Delete 1 Wpt` / ` to Make Room` / `in Flight Plan` / `  Continue?` (the course
  kept in the status column; `q11-full`); CLR canceled it.
- The same with waypoint 1 (`A`) active by ACTIVATE: `Fpl Is` / ` Full ` in reverse video over status rows 2-3 for
  about 5 s (`q11-full2`). So OBS mode follows the rule of session 10 (refused when waypoint 1 is in use); in OBS mode
  only the active waypoint counts as in use (inferred from two runs; waypoint 1 as the FROM of a leg does not arise in
  OBS mode).

## 12. `No Act Wpt`

```
|--.-nm|SV Hlt Sg El  Az|
|------|  * --  - -- ---|
|No Act|  * --  - -- ---|      reverse video cells 0-5, rows 2 and 3, over the mode field and the page id
| Wpt  |  * --  - -- ---|
```

- Steady, not flashing, for at least 3.6 s (8 shots 0.45 s apart), gone at the next read; then `Leg` and `OTH 2`
  (`q12-noact`, `q12-after`). The second OBS press showed nothing (`q12-obs2`).

## 13. Is `Leg` a cursor stop (Leg mode)?

| Page | CRSR lands on | `Leg` by the outer knob counter-clockwise | Shots |
|---|---|---|---|
| NAV 3 | the zone | yes, and it stops there | `q13-nav3-ol`, `q13-nav3-crsr` |
| OTH 1 | `Leg` (the only stop) | - | `q13-oth1-crsr` |
| OTH 2 | the first SV field | yes | `q13-oth2-crsr`, `q13-oth2-ol` |
| CAL 1 | `Wpt` | yes | `q13-cal1-crsr`, `q13-cal1-ol` |
| ACT 2 of an airport (KMWC) | the bearing (`> 66°To`, cells 8-13) | yes | `q13-act2-crsr`, `q13-act2-ol` |
| USR 1 | ident cell 8 | yes | `q13-usr1-ol` |
| USR 0 (the creation prompts) | (reached by typing) | yes, from the ident | `q13-usr0-ol` |
| Duplicate Waypoint page | row 1 | no: the knob stops at row 1 | `q13-dup-ol` |
| Approval page after ENT on an ident | (no cursor) | no: the knob leaves the page and drops the Direct To | `q13-appr2-ol` |

- The waypoint type question of a SID/STAR fix was not tried: the demo database raised no such question in 21 tries
  on 2026-11-01.

## 14. OBS mode, the cursor on the course and on page fields

- Clockwise from the course the cursor goes to the field that follows `Leg` in Leg mode: NAV 1 line 2, FPL 0 row 1,
  and the fields of question 3's table (high).
- OBS pressed with the cursor on a page field in OBS mode switches to Leg and leaves the cursor where it was (NAV 1 line
  4, NAV 3 zone, VOR 1 ident, NEAREST `APT?`, NAV 4 row 3), except on FPL 0, where the cursor goes off (question 2).

## Other readings

- After OBS back to Leg on the TO side NAV 1 had no Direct To symbol (as 2026-11-25); the active waypoint and the
  course stayed (`q2-nav1-obs-leg`).
- OBS back to Leg with `B` (5331 NM) activated in OBS mode re-oriented onto the FPL 0 leg `A -> C29` (`q9-leg`).
- The FPL 0 `Dis` column in OBS mode showed only the active waypoint's distance; the later rows were blank
  (`q14-fplp-obs`), where Leg showed `119` beside BJB.
- Autofill again failed after the first character in several entries (the 2026-12-07 side finding): `B` gave nothing,
  then `BA` sometimes `BAITS` and sometimes nothing.
- The user waypoints `1` to `8` (more not counted), `A`, `B`, `C`, `D`, `E`, `F` exist in the trainer; `B` and `1`-`3`
  stand at N 0° E 0°.
- A pending `*GPS Course is` message is recomputed: the `*GPS Course is 2°` made with 13° W read `355°` after Auto.

## Not seen

- The ones digit's wrap of the Mag Var entry, the outer knob counter-clockwise inside it.
- The `OBS Waypoint > 200nm` threshold and its timing in flight.
- A clean relaunch check of the CDI scale (one run, with SET 8 misbehaving; see question 10).
- The SID/STAR waypoint type question.

## Left behind

The trainer maximized on NAV 1, Leg, cursor off, knob pushed; the Direct To `CLI` active again (dropped by the
relaunch and re-entered), FPL 0 empty, Mag Var Auto, CDI scale 5.0, SET 8 `nm-kt`, NAV 4 at 160, north up, row 3 on
groundspeed (all as found). Differences: no message pending (the found `*GPS Course is 355°` was read); the SET 1
heading is 005 (found 355, changed by the Direct Tos); FPL 0 was filled and deleted again; the user waypoint `BAE`
created for the Duplicate Waypoint page was deleted again. The VOR pages were left on an unknown ident `C` before the
relaunch (not checked after it).

## Follow-up (the same day): the reach of a manual variation, `GPS Course is` in OBS mode, FPL 0's column in OBS mode

An agent check of about 75 minutes more on the same trainer, after the relaunch above; screenshots in the
maintainer's library, `2026-12-08/session-13-obs-followup/`. Position N 42°57.97' W 88°18.09' at GS 0 throughout. Test
plan FPL 0 `A C29 BJB` (later `A C29 BJB A`) with the leg `A -> C29` active (C29 is an airport, BJB a VOR with a
published 1° W). SET 2 compared on `Auto` and on a manual 20° E. The local `Auto` variation is about 5° W at the
aircraft (inferred: the SET 1 heading moved 281 -> 256, i.e. 25° = 20° E + 5° W) and about 4° W at C29 (the radials
from C29 moved 24°).

### F1. How far a manual variation reaches

| Reading | Auto | 20° E | Verdict | Shots |
|---|---|---|---|---|
| a. INT 2 of `02OBK`, Ref `C29` (airport, typed in) | Rad 240.5° | 216.5° | moved by the difference of the variation at the Ref (24°) | `a-int2-i`, `m-intc` |
| b. INT 2 of `02OBK`, Ref `LNR` (VOR, the default) | Rad 176.3° | 176.3° | stayed | `a-int2`, `m-int` |
| c. USR 2 of `A`, Ref `C29` (typed in) | Rad 99.3° | 75.3° | moved by 24° | `a-usr2-e`, `m-usr2c` |
| c'. USR 2 of `A`, Ref `LJT` (VOR, the default) | Rad 168.0° | 168.0° | stayed | `a-usr2`, `m-usr2` |
| d. NDB 2 of `CLI`: `To` / `Fr` | 355° / 174° | 329° / 149° | both moved (26°, 25°) | `a-ndb2`, `a-ndb2-fr`, `m-ndb`, `m-ndbfr` |
| d. VOR 2 of `BJB`: `To` / `Fr` | 21° / 197° | 356° / 197° | `To` moved 25°, `Fr` (the radial) stayed | `a-vor2`, `a-vor2-fr2`, `m-vor`, `m-vorfr` |
| d. USR 1 of `A`: `To` | 86° | 61° | moved 25° | `a-usr-a`, `m-usr` |
| e. NAV 1 line 4, leg to C29: `To` / `Fr` | 285° / 104° | 260° / 79° | both moved 25° | `a-nav1`, `a-nav1b`, `m-nav1`, `m-nav1fr` |
| f. FPL 0 `Dtk`, active row (C29) | 281° | 256° | moved 25° at once | `a-fpl-c3`, `m-fpl` |
| f. FPL 0 `Dtk`, later rows | BJB 77° | BJB 77° | stayed, see below | `m-fpl` |
| g. APT 4 of KMWC | `15L/33R`, `15R/33L` | the same | stayed | `a-apt4`, `m-apt4` |
| h. NAV 2, `183°Fr` BAE (VOR) | 183° | 183° | stayed | `a-nav2`, `m-nav2` |
| h. NAV 1 `DTK` | 281° | 256° | moved 25° | `a-nav1b`, `m-nav1` |
| h. VOR 2 `Mag Var  W  1°` of BJB | W 1° | W 1° | stayed (published value) | `a-vor2`, `m-vor` |
| h. SET 1 heading | 281° | 256° | moved 25° | `a-set1`, `m-set1` |
| h. NAV 1 `TK` | not read | not read | GS 0 (`TK ---`); a GS of 30 was entered on SET 1 but `Ok?` did not apply it in three presses | `t-set1*` |

- **Rule read from the table (high):** every bearing, course and radial moved by the difference, except radials and
  variation lines that belong to a VOR (a VOR's own `Fr` radial on VOR 2, NAV 2's radial from a VOR, an INT 2 or USR 2
  radial from a VOR Ref, VOR 2's `Mag Var`), which stayed, and the runway numbers, which stayed. A radial from a
  non-VOR Ref moved by the difference between the manual value and the `Auto` variation at the Ref (24°), not at the
  aircraft (25°).
- **FPL 0's `Dtk` column of the later legs is not recomputed at a variation change** (high for what was seen): with
  20° E the active row moved at once but BJB stayed `77°`; after an insert (A as waypoint 4) the rows read BJB `53°`,
  A `148°` (now with 20° E); back on `Auto` the active row went back to `281°` at once, while BJB `53°` and A `148°`
  stayed for more than 30 s and over a page change (`b-fpl`, `b-fpl-w`, `b-fpl-p`). Inferred: the later legs' DTK is
  computed when the plan changes and kept. A trainer defect or the unit's behavior cannot be told apart here.
- The Ref typed on INT 2 and on USR 2 does not stay: leaving the page and coming back shows the nearest VOR again, and
  the user waypoint's position was unchanged (`a-int2-j`, `a-usr2-f`, `a-usr1-chk`).
- After the relaunch the manual value started at `0°E` again (the 13° W of the main check was not kept).

### F2. `GPS Course is` in OBS mode

No message was unread at the start; each case was watched for 6 to 10 s with bursts of shots:
- Direct To in OBS mode (C29 -> BJB, the course going 279 -> 017): **no message** (`d-dto`, `d-dto-w`).
- ACTIVATE in OBS mode (BJB -> C29, the course going 017 -> 020 by the variation difference): no message (`d-act`,
  `d-act-w`).
- Turning the OBS course 25° in about 10 s (020 -> 045): no message (`d-turn`, `d-turn-w`).
- OBS -> Leg on the FROM side (course 045 past C29): re-oriented onto the FPL 0 leg `A -> C29`, `DTK 281°`: no message
  (`d-from`, `d-from-w`).
- OBS -> Leg on the TO side (course turned 279 -> 299, then Leg): `DTK 301°` where Leg mode had shown 281: no message
  (`d-to`, `d-to-w`).
- Control in Leg mode right after: a Direct To that changed the DTK 301 -> 285 raised `*GPS Course is 285°` at once
  (`d-legchk`, `d-legchk-msg`). High for "no message from any OBS-mode action, nor from OBS -> Leg".

### F3. FPL 0's column in OBS mode (GS 0)

```
Leg:  |¤ 1:A       >Dis|     ETE      UTC      Dtk
      |¤ 2:C29       55|     --:--    ----     281°
      |  3:BJB      119|     --:--    ----      53°
      |  4:A        145|     --:--    ----     148°
OBS:  |  1:A       >Dis|     ETE      UTC      OBS
      |¤ 2:C29       55|     --:--    ----     279°
      |  3:BJB         |     (blank)  (blank)  (blank)
      |  4:A           |     (blank)  (blank)  (blank)
```

- In OBS mode only the active waypoint's row has a value in every choice (`Dis`, `ETE`, `UTC`, `OBS` with the OBS
  course); the rows after it are blank, not dashed; the rows before it are blank in both modes (high, `c-leg1..4`,
  `c-obs0..4`). At GS 0 the ETE and ETA of the active row are dashed in both modes; with a groundspeed they were not
  read.
- Cell 7: in Leg mode the FROM mark beside waypoint 1 and the TO mark beside C29; in OBS mode no FROM mark, and the
  Direct To's active arrow beside C29 (`c-leg1`, `c-obs1`).
- The column choice `Dtk` turned into `OBS` at the OBS press and stays the same choice (`c-obs0`).

### Left behind after the follow-up

As found: NAV 1, Leg, cursor off, knob pushed, Direct To `CLI` with `*GPS Course is 355°` pending, FPL 0 empty (the
test plan deleted), Mag Var Auto, CDI scale 5.0, SET 8 `nm-kt`, SET 1 GS 0, heading 355, the FPL 0 column on `Dis`.
