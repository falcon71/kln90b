# KLN 89 trainer: the nearest functions (session 7a), 2026-12-06

An agent check of the KLN 89 trainer (`C:\kln89sim\Kln89.exe`, ORS 02, demo database) in the VM "Windows 98", about
two hours. The VM was not started, stopped or reset; the trainer was not relaunched. Every screen was read dot by dot
with `screen.py` from lossless COM screenshots, each state from two or more shots, because the cursor and the rank
flash. Cells are counted 0 to 22 across the screen. The status column is cells 0 to 5, the divider is cell 6, and the
page area is cells 7 to 22. Results are **observed** unless a confidence is given. The proof screenshots are in
the maintainer's local library of trainer screenshots, `2026-12-06/nearest/`, outside the repository (whole VM screen,
1920x1200; `python screen.py <png>` reads them); the file names below are theirs.

Rows are written as `|status|page area       |`, i.e. cells 0-5 and 7-22.

## State found, changes, restore

- Found: trainer maximized on USR 0 (` 0     USR at:`) with the cursor on, knob pushed. **There were no user waypoints**
  (OTH 4 header only, OTH 5 empty): 9A, 9B and AA no longer existed, so nothing of theirs was touched. Position
  N 43°07.01' W 88°17.06' (the BAE VOR), GS 0, HDG 353, Leg, FPL 0 leg BAE - OSH active. SET 6 `1000ft` / `ANY`,
  SET 8 `"` / `ft` / `nm-kt`.
- Changed and restored: created user waypoints Z0 to Z9 at the present position, all deleted again on OTH 4 (OTH 4 and
  OTH 5 are empty again). OBS mode 345 and SET 1 GS 997 for the flights, then SET 1 INIT POS `BAE`, GS 0, HDG 353,
  `Ok?`, OBS back to Leg (NAV 1 shows BAE - OSH, DTK 353 again). SET 6 changed (length, surface) and restored to
  `1000ft` / `ANY`; SET 8 Alt-APT changed to `m` and restored to `ft`.
- Left: trainer running maximized on NAV 1, Leg, cursor off, knob pushed in.

## 1. The NRST menu

```
|53.7nm|   NEAREST      |      NEAREST 10-16
|OSH   |APT? VOR? NDB?  |      APT? 7-10, VOR? 12-15, NDB? 17-20
|EE Leg|INT? USR? SUA?  |      INT? 7-10, USR? 12-15, SUA? 17-20     (EE = the Ent prompt, cells 0-1)
|*CRSR*|FSS? CTR?       |      FSS? 7-10, CTR? 12-15
```

- The status column keeps the distance, the active waypoint and the mode; the page id is `*CRSR*`. **No page bar.**
  The Ent prompt flashes in cells 0-1 of row 2 (`nrst-menu.png`, `nrst-menu-off-phase.png`).
- The cursor covers the four cells of a choice including the `?` (APT? = 7-10). It looks like a normal cursor field:
  in the off phase the text goes dark and **the underline stays lit**; the Ent prompt goes dark in the same phase.
- The cursor **always starts on `APT?`** when NRST is pressed, also after the menu was last left with VOR? and ENT, or
  left from USR? with CLR (4 cases). The menu does not remember the last choice.
- **Outer knob** moves the cursor, clockwise in reading order APT, VOR, NDB, INT, USR, SUA, FSS, CTR, and **stops at
  CTR** (no wrap). Counter-clockwise from APT? it goes to the **mode field `Leg` in the status column** (cells 3-5,
  underlined; the Ent prompt is not shown there) and stops there; clockwise from `Leg` back to APT?
  (`nrst-menu-cursor-on-leg.png`). The inner knob was not turned on `Leg`.
- **Inner knob**: does nothing on the menu (both directions, several clicks, on APT? and VOR?).
- **CRSR**: does nothing; the menu stays with the cursor where it was.
- **CLR** and **NRST again**: leave the menu to the page that was shown before (OTH 4 both times), cursor off.
- **ENT**: APT? VOR? NDB? INT? show page 1 of the nearest waypoint of rank 1 of that type, cursor off, the normal page
  id (`APT 1`, `VOR 1` ...) and the type's page bar. **Page 1 also when the type was last left on page 2** (VOR 2,
  then NRST, VOR?, ENT gave VOR 1; high). APT left on APT 3 also gave APT 1 (medium: the move to APT 3 was not read
  back). USR? with user waypoints in range shows USR 1 of rank 1; without any in range it gives `No Nrst` (section 2).
  SUA?, FSS?, CTR? were not entered this time.

## 2. `No Nrst`

- Produced by USR? + ENT with no user waypoint at all (several times), and again with ten user waypoints all about
  210 NM away.
- Shown in **reverse video over cells 0-5 of rows 2 and 3** (`  No  ` / ` Nrst `), covering the mode field and the
  page id. It does **not** flash (steady through bursts of 150-300 ms). The Ent prompt is hidden under it.

```
|53.7nm|   NEAREST      |
|OSH   |APT? VOR? NDB?  |
|  No  |INT? USR? SUA?  |      cells 0-5 reverse
| Nrst |FSS? CTR?       |      cells 0-5 reverse
```

- Duration: **about 5.5 s** after the ENT click (two timed runs: last frame with the message at 5.2 s, first frame
  without at 5.6 s, counted from about 0.3 s after the click).
- The unit **stays on the menu; the cursor stays on USR? and keeps flashing** during and after the message; `Leg` and
  `*CRSR*` come back afterwards (`no-nrst-usr.png`).
- The outer knob still moves the menu cursor while the message stands (USR? to INT?), and the message stays for its
  time: a timed overlay, not cleared by a key.

## 3. Nearest page layouts

Position BAE. The rank is a single digit in **cell 14** on every page of every type, flashing (both phases seen).
Page ids and the page bar are the normal ones.

```
APT 1   |  02C   1   850ft|      ident 8-11, rank 14, elevation right aligned to 22 (as plain APT 1)
        | CAPITOL         |      name 7-20
        |  3500ft  HRD LPC|      LONGEST RUNWAY: length right aligned to 11, ft 12-13, surface 16-18, lighting 20-22
        | >116°To  5.0nm  |      bearing line
APT 2   |  02C   1        |
        | BROOKFIELD      |      city 7-20
        | WI              |      state 7-8
        | >116°To  5.0nm  |      bearing line
APT 3   |  02C   1        |      as plain APT 3 + rank
        | UTC-06(-05DT)   |
        | AUTO 100L       |
        | NO APR          |
APT+4   |  02C   1 03 /21 |      runway designation 16-21 next to the rank
        |  3500ft  HRD LPC|
        |          09 /27 |
        |  3230ft  TRF L  |
APT+5   |  02C   1        |      as plain APT 5 + rank
        | UNIC   122.70   |
        | CTAF   122.70   |
        | PCL    122.70   |
APT 6   |  02C   1        |
        |   [Remarks]     |
APT 7   |  02C   1        |
        |    No SID/STAR  |
        |   In Data Base  |
        | For This Airport|
APT 8   |  02C   1   IAP  |      IAP 18-20
        |    No Approach  |
        |   In Data Base  |
        | For This Airport|
VOR 1   |  BAE   1 116.40 |      ident 8-10, rank 14, frequency 16-21
        | BADGER          |
        |                 |      row 2 blank
        | >  0°To  0.0nm  |      bearing line replaces lat/lon
VOR 2   |  BAE   1        |      as plain VOR 2 + rank
        | Mag Var  E  2°  |
        |                 |
        | >  0°To  0.0nm  |
NDB 1   |  UES   1    359 |      frequency right aligned to 21
        | WAUKESHA        |
        |                 |
        | >159°To  4.8nm  |      bearing line replaces lat/lon
NDB 2   |  UES   1        |
        |                 |
        |                 |
        | >159°To  4.8nm  |
INT 1   |  WAUCA 1        |      ident 8-12, cell 13 blank, rank 14
        |    N 43°03.31'  |      LAT/LON KEPT (as plain INT 1)
        |    W 88°20.39'  |
        | >218°To  4.4nm  |
INT 2   |  WAUCA 1        |
        |  Ref:    BAE    |      as plain INT 2 + rank
        |  Rad:   211.2°  |
        |  Dis:    4.4nm  |
USR 1   |  Z9    1        |      ident 8-12, rank 14
        |    N 43°07.01'  |      LAT/LON KEPT (as plain USR 1)
        |    W 88°17.06'  |
        | >  0°To  0.0nm  |
USR 2   |  Z9    1        |
        |  Ref:    BAE    |
        |  Rad:   ---.-°  |      (waypoint on the VOR itself)
        |  Dis:    0.0nm  |
USR 3   |  Z9    1        |
        |   [Remarks]     |
```

- **INT 1 and USR 1: nothing replaces the latitude and longitude**; the nearest page is the plain page plus the rank
  (plain INT 1 and USR 1 already carry the bearing line).
- **APT 1 and APT 2 differ from the plain pages:** nearest APT 1 = ident, elevation, name, **the longest runway**
  (length, surface, lighting; `LPC` = pilot controlled seen), bearing line. Nearest APT 2 = **city, state**, bearing
  line. VOR 1 and NDB 1 replace the lat/lon by the bearing line (row 2 blank). APT 3 to APT 8, VOR 2, NDB 2, INT 2,
  USR 2 and USR 3 are the plain pages plus the rank.
- The rank is on **every** page of the type, APT 7 and APT 8 included, always cell 14, always flashing.
- The inner knob walks APT 1, 2, 3, 4 (sub-pages), 5 (sub-pages), 6, 7, 8 and wraps to APT 1, staying in the nearest
  mode; VOR 1/2, NDB 1/2, INT 1/2 and USR 1/2/3 likewise.
- Screenshots: `nrst-apt1.png` ... `nrst-apt8.png`, `nrst-vor1/2`, `nrst-ndb1/2`, `nrst-int1/2`, `nrst-usr1/2/3`.

## 4. Cursor fields on a nearest page

CRSR on a nearest page lands on **ident cell 8** in Leg mode (in OBS mode it lands first on the OBS course in the
status column, cells 3-5, and the outer knob then goes to cell 8). The rank keeps flashing while the cursor is on.

Outer knob stops, clockwise (the last listed is the end stop):

```
APT 1 (rank 1)   ident 8, 9, 10, 11 -> RANK 14 -> name 7 ... 20 (one stop per character)
APT 1 (rank 2+)  ident 8, 9, 10, 11 -> name 7 ...                (no rank stop)
APT 2 (rank 1)   ident 8, 9, 10, 11 -> RANK 14 -> city 7 ... 20 -> bearing 8-13 (end)   (state no stop)
APT 3, APT 4     ident 8, 9, 10, 11 (end)
VOR 1, NDB 1     ident 8, 9, 10 -> name 7 ... 20 -> bearing 8-13 (end)          (no rank stop at rank 1)
VOR 2            ident 8, 9, 10 -> bearing 8-13 (end)
INT 1            ident 8 ... 12 -> bearing 8-13 (end)
INT 2            ident 8 ... 12 -> Ref 16-20 (end)
```

- **The rank is a cursor stop only on APT 1 and APT 2, and only while the page shows rank 1.** Rank 1: a stop on
  APT 1 (02C, KARV) and on APT 2 (02C). Rank 2: no stop on APT 1 (KEGV after it fell to rank 2 in flight; KUES reached
  by the pulled-knob scan at BAE) (high). VOR 1, NDB 1, INT 1, VOR 2, INT 2, APT 3, APT 4: no rank stop at rank 1.
  NDB 2 and the USR pages: cursor not walked.
- **Look of the rank under the cursor:** a one-cell cursor on cell 14; the underline stays lit and the digit flashes
  dark, as any cursor field (`nrst-apt1-cursor-on-rank.png`, `nrst-apt1-cursor-on-rank-off-phase.png`).
- **Inner knob, CLR, ENT with the cursor on the rank:** nothing visible, knob pushed and pulled (inner knob both ways,
  several clicks). The page does not turn to APT 2 either.
- **Inner knob with the cursor on an ident cell:** edits the ident and **leaves the nearest list**. On APT 1 rank 1
  02C, one click on cell 8 gave `10C` (autofilled) with the **plain APT 1 layout** (name, city, state) and no rank
  (`nrst-apt1-ident-edit-leaves-list.png`). CRSR off keeps the plain page.
- **Pulled knob, cursor on cell 9 (prefix scan):** the scan runs through the database with the prefix, not through the
  nearest list: from 02C (rank 1) one click gave plain `06C` SCHAUMBURG (`nrst-apt1-prefix-scan-06C.png`); back
  counter-clockwise gave **plain** 02C (no rank) and stopped there (02C is the first airport with prefix 0 and the
  first of the whole list).
- **Pulled knob, cursor off:** clockwise walks the ranks 2..9; clockwise from rank 9 gives the first airport of the list
  (02C) as a plain page (repeats 2026-12-05).
- **CLR on the bearing field** of a nearest page (NDB 2, UES rank 1): toggles `>159°To` / `>339°Fr` and back; the page
  stays in the nearest list with the rank.

## 5. Continuous nearest and plain following

Flown in take-home mode: OBS 345 through OSH, SET 1 GS 997 (about 0.25-0.3 NM per second). The screen text was logged
at 0.25-1.2 s intervals.

- **Plain (cursor off):** the page keeps its waypoint and only the rank changes (twice): KEGV rank 1 -> 2; KOSH rank
  1 -> 3 -> 5 -> 7. **The rank changes in jumps** (1 -> 3, 3 -> 5, 5 -> 7), which fits a list recomputed at intervals.
- **When the waypoint drops out of the nine:** the rank disappears and **the page turns into the plain page of that
  waypoint**. APT 1 KOSH went from the nearest layout (`8001ft  HRD LPC` / bearing line) to the plain APT 1 layout
  (`WITTMAN REGL` / `OSHKOSH` / `WI`) in the same update in which the rank vanished, rank 7 directly to gone, at about
  25 NM (`apt-dropped-out-plain.png`). On USR 1 (same layout either way) only the rank went blank and the page stayed
  on Z9 with lat/lon and the bearing line (`usr-dropped-out-206nm.png`).

```
before  | KOSH  7   810ft|  |WITTMAN REGL    |  | 8001ft  HRD LPC|  |>173°To 25.0nm  |
after   | KOSH      810ft|  |WITTMAN REGL    |  |OSHKOSH         |  |WI              |
```

- **Parked (cursor on the rank of rank 1, APT 1): the page follows the new rank 1 airport.** Reached by NRST, APT?,
  ENT (rank 1), CRSR, outer knob to cell 14 (in OBS mode: CRSR, outer knob five clicks). Switches seen, the cursor
  staying on the rank and the rank staying `1`: 02C -> 76C (1.4 s after parking, right after a SET 1 re-init), 76C ->
  KHXF (t = 17.4 s), WI08 -> KFLD, KFLD -> KOSH (64.7 s after the previous switch). The new page is the nearest layout
  of the new airport at rank 1.
- **How quickly:** the switches came well after the distances crossed. From the distance rates: KFLD -> KOSH about
  11 s after KOSH became nearer, WI08 -> KFLD about 14 s after (medium). The switch intervals (16.0 s; 64.7 s = 4 x
  16.2 s) and the plain rank jumps (about 17 s apart) fit **a nearest list recomputed about every 16 s** (medium).
- So the 2026-10-07 report (parked works) is confirmed. The 2026-12-05 attempt likely failed because the rank is a
  cursor stop only at rank 1 and only on APT 1/2 (inferred, high).
- With the cursor parked, a SET 1 `Ok?` did not drop the nearest mode in this run: NRST, APT?, ENT and the parking
  were done right after the `Ok?` and the page then followed (the 2026-10-24 note "a re-init drops the nearest mode"
  concerned a page that was already in the nearest list before the re-init, so the two do not conflict).

## 6. SET 6

```
SET 6   |  NEAREST APT    |      8-18
        |    CRITERIA     |      10-17
        | Length:  1000ft |      Length: 7-13, value 16-19 (right aligned), ft 20-21
        | Surface: ANY    |      Surface: 7-14, value 16-18
```

- Values found (presumably the defaults; not proven): `1000ft`, `ANY` (`set6.png`).
- Cursor: CRSR lands on the length (cells 16-19, four cells, `ft` not underlined); the outer knob goes to the surface
  (16-18) and stops there. A normal cursor field (underline stays, characters flash).
- **Length in feet:** 100 ft per inner click, range **1000 to 5000 ft, wrapping both ways** (1000 counter-clockwise
  gives 5000; 5000 clockwise gives 1000).
- **Length in meters** (SET 8 Alt-APT `m`): shown `1500m` (value 16-19, `m` in 20); 100 m per click, range
  **300 to 1500 m, wrapping**, values below 1000 with a **leading zero** (`0300m`, `0400m`, `0600m`)
  (`set6-meters-1500.png`, `set6-meters-0300.png`). A unit change converts and rounds: 5000 ft became 1500 m;
  600 m became 2000 ft.
- **Surface:** only two values, `HRD` and `ANY`, toggling with each inner click either way.
- **Changes are immediate:** no reverse video, no Ent prompt; ENT does nothing.
- **The nearest airport list changes at once** (next NRST APT, scanned with the pulled knob):

```
1000ft ANY : 02C 5.0, KUES 5.0, 76C 5.5, KMWC 11.0, KHXF 14.7, Y78 19.5, KRYV 19.5, 62C 19.5, KETB 19.6
1000ft HRD : 02C, KUES, KMWC, KHXF, Y78, KRYV, KETB, 57C 19.6, KMKE 19.9   (76C TRF 1880, 62C TRF 2425 gone)
5000ft ANY : KUES (5850), KMKE (9690), KUNU (5069), KRAC (6556), KENW, KFLD, KSBM, KJVL, KUGN
```

  02C stays with `HRD` because its longest runway (3500 ft) is hard; KUNU (5069 ft) stays at 5000 ft. The length is
  compared with the longest runway (inferred from these cases).

## 7. Heliports

- The APT list from its first airport 02C to 60C was scanned here (02C 06C 0C0 10C 1C8 3CK 3D1 3D2 3WO 40D 44C 45C 49C
  4D1 57C 58C 60C); 2026-12-05 scanned 60C to the end. **No airport shows `HELIPORT` (or any use word other than
  `MILITARY` at KVOK) in the whole demo database** (high; a lost click shows as a repeat, a double click could skip one
  airport). The heliport question cannot be answered in this trainer.

## 8. The user waypoint nearest list

- Ten user waypoints Z0-Z9, all created at the present position (distance 0.0): NRST USR showed **nine ranks**, rank 1
  Z9, then Z8 Z6 Z7 Z5 Z4 Z3 Z2 Z1; Z0 (created last) was not in the list. Clockwise from rank 9 came Z0 as a plain
  page (first of the alphabetical list). **The list holds nine**; ties at equal distance kept roughly the creation
  order (Z9 created first; the Z6/Z7 order may come from a creation with a lost click; medium).
- **Distance limit:** flying straight away, the rank of Z9 (rank 1) **disappeared between 203 and 204 NM** shown on
  the page (`1` up to 203 NM, blank from 204 NM on for 20+ samples). With the ~16 s recompute (about 4 NM at this
  speed) this fits a **200 NM limit** (medium). NRST USR? then gave `No Nrst` (all ten out of range).
- The scan into the list from the first user waypoint (pulled knob, counter-clockwise) was shown on 2026-12-05 and not
  repeated.

## 9. Other observations

- An ident typed on a nearest page leaves the list; the prefix scan with the cursor on does not enter it; CLR on the
  bearing line toggles To/Fr on a nearest page (all in section 4).
- The SET 1 INIT POS ident took `BAE` at the first inner click (the trainer's SET 5 character `B`); ENT showed VOR 1
  for approval, ENT gave the position and the cursor on `Ok?`.
- In OBS mode CRSR on any page lands first on the OBS course in the status column.

## Not observed

- SUA?, FSS?, CTR? choices (not entered); the inner knob with the menu cursor on `Leg`.
- Cursor walks on NDB 2, USR 1-3 and APT 5-8 in the nearest list.
- A heliport (none in the database); whether the SET 6 values found are the factory defaults.
- The exact recompute period of the nearest lists (estimated ~16 s from switch and rank-jump times only).