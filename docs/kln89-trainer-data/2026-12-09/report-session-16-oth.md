# KLN 89 trainer: the OTH pages, the fuel and air data pages, the Fuel on Board page, SET 11 and SET 3 (2026-12-09, session 16)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B`) in the VM "Windows 98" for session 16
(SET 3, SET 10, SET 11, OTH 6, the fuel pages, the Fuel on Board start-up page, the air data pages). Every screen was
read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`). The screenshots are in the maintainer's local library of
trainer screenshots, `2026-12-09/session-16-oth/`, outside the repository; this report names them by file name
(`<name>-<n>.png`). The VM was not started, stopped, reset or paused; the trainer program was closed with its title-bar
X and started again (double-click on `Kln89` in `C:\kln89sim`) three times. About 50 minutes, mouse only.

Cell numbers count the 23 cells of a row from 0; the page area is cells 7 to 22.

## Found state

The trainer was running maximized on **OTH 6**, after the start-up, with no active waypoint (status column `--.-nm` /
`------` / `Leg`), FPL 0 empty, no user waypoints, no waypoints with remarks (`a00-found`, `a13`, `a14`). The SET pages
as found (`b00`-`b011`): SET 1 N 0°00.00' E 0°00.00', `0kt`, heading `5°`; SET 2 `09 DEC 26`, UTC, `Mag Var: >Auto`;
SET 3 `Key   463A0B2F`; SET 4 `DISABLED`; SET 5 `A`; SET 6 `1000ft` `ANY`; SET 7 `DISABLED`; SET 8 `"` `ft` `nm-kt`;
SET 9 `Alert: ON`, `±200ft`, `Volume: 00`; SET 10 `Bus Volt   28.0V`, `Alert Volt OFF`; SET 11 `0`. OTH 7: `Fuel OB`
8, `Fuel Reserv` 0000.

## 1. The OTH pages (high)

The trainer has **both the fuel pages and the air data pages**: OTH 1 to OTH 12. Walked with the inner knob forward
OTH 6 → 7 → 7 (second screen) → 8 → 9 → 10 → 11 → 12 → OTH 1 → 2 → 3 → 4 → 5 → 6 → 7 (`a01`-`a08`, `a11`-`a17`) and
backward OTH 7 (screen 2) → 7 → 6 → 5 → 4 → 3 → 2 → 1 → 12 → 11 → 10 → 9 → 8 → 7 (screen 2) → 7 (`a21`-`a29`,
`a31`-`a35`). It wraps OTH 12 ↔ OTH 1. The page ids: `OTH 1`, `OTH 2` (no `+`: the trainer simulates no satellites),
`OTH 3`, `OTH 4`, `OTH 5`, `OTH 6`, **`OTH+7` on both screens of OTH 7**, `OTH 8`, `OTH 9`, `OTH 10`, `OTH 11`, `OTH 12`.
With the cursor off, one inner click goes from OTH 7's first screen to its second; turning backward into OTH 7 lands on
its second screen (`a34`). The page bar stays at display dot column 151 on every OTH page (it marks the page type, not
the page).

After a relaunch the OTH group opened on OTH 1 (`i20`), not on the OTH page shown before (medium: one reading).

The trainer feeds **no fuel flow and no air data**: every computed fuel value and every air data value stayed dashed,
also with a Direct To active and the take-home aircraft flying at 10 kt (`g07`-`g11`). So the number formats of the
computed values, their behavior at GS 0, negative values and very large values **could not be read**; only the dash
layouts below.

**The fuel unit label is blank everywhere** (high): no `GAL` (or other unit) after the destination on OTH 7, after
`NM/` on OTH 8, before `/HR` on OTH 9, or after the value on the Fuel on Board page. The cells are dark, not unknown
glyphs. Most likely the trainer's fuel computer is configured without a unit (inferred).

## 2. OTH 6 (high)

```
   SW REVISION        cells 10-20
  Host  t07           Host 9-12, t07 15-17
  Rcvr   --           Rcvr 9-12, -- 16-17
  DB    014           DB 9-10, 014 15-17
```

(`a00-found`, `a15`, `n16`.) No cursor field was tried. The trainer's own values (`t07`, `--`, `014`), not the guide's.

## 3. The fuel pages

### OTH 7, screen 1 (`a01`, `e04`, `h18`)

```
 -----                row 0: cell 7 blank or the arrow, the ident 8-12, cells 13-22 blank (no unit)
Fuel OB:       8      row 1: label 7-14, the value right-aligned in cells 19-22, no leading zeros
Fuel Req   -----      row 2: label 7-14, dashes 18-22
Ldg Fuel OB-----      row 3: label 7-17, dashes 18-22
```

- `Fuel OB:` **has the colon** (editable). The trainer's labels are `Fuel Req` (not `Fuel Reqd`) and `Ldg Fuel OB`
  (no colon). High.
- **Row 0, the destination** (high):
  - No active waypoint and FPL 0 empty: ` -----` (cell 7 blank, dashes in 8-12) (`a01`).
  - A Direct To to `ADAME` (not in FPL 0), FPL 0 empty or `BAE C29`: `→ADAME`, the active-waypoint arrow in cell 7
    (`e04`, `h09`).
  - FPL 0 `BAE C29` flown with `C29` active and last: `→C29` (`h11`).
  - FPL 0 `BAE C29 D104G` with `C29` active: ` D104G`, **the last waypoint of FPL 0, without the arrow** (`h18`). So
    row 0 is the destination (the last waypoint of FPL 0, or the off-plan Direct To waypoint), and the arrow marks it
    only when it is the active waypoint.
  - The same row 0 shows on screen 2 (`h09`, `h11`).

### Entering the fuel on board on OTH 7 (high)

- CRSR puts the cursor **on the value at once** (cells 19-22 underlined as one field), not on `Leg` (`c01`).
- Outer knob stops: `Leg` and `Fuel OB`; OR from `Fuel OB` stays on it (two clicks, `c09`, `c10`), OL goes to `Leg`
  (`c11`).
- The inner knob changes **the whole value by 1 a click**, starting from the value shown (8 → 9 → 10 → 11, `c02`-`c04`).
  Range **0 to 9999, wrapping both ways** (0 → 9999 `c06`, 9999 → 0 `c07`). Shown right-aligned without leading zeros
  (`   0`, `  10`, `9999`).
- **It applies at once, no ENT:** CRSR off kept `5` (`c13`), and the value came back after a relaunch. ENT on the field
  does nothing (`c18`). **CLR does nothing** during an entry (7 stayed 7, `c17`). No pending marker in the status
  column.

### OTH 7, screen 2 (`a02`, `d01`)

```
 -----                row 0: as on screen 1
Fuel Reserv:0000      row 1: label 7-18, the value 19-22 WITH leading zeros
Extra Fuel -----      row 2: label 7-16, dashes 18-22
                      row 3: blank
```

### The reserve (high)

- CRSR puts the cursor on the value (cells 19-22) (`d02`); stops `Leg` and `Fuel Reserv`, OR from the value stays
  (`d07`, `d08`).
- **The whole value by 1 a click**, from the value shown (0000 → 0001 → 0000, `d03`, `d04`), **0000 to 9999 wrapping**
  (0000 → 9999 `d05`, 9999 → 0003 by four clicks `d06`), shown with four digits and leading zeros.
- Applies at once (CRSR off kept 0003, `d09`; OTH 8 showed it, `d10`). CLR does nothing during an entry (`j01`). ENT on
  the reserve was not tried.
- **One value on both pages:** 0003 set on OTH 7 showed on OTH 8; 0002 set on OTH 8 showed on OTH 7 (`d10`-`d14`).

### OTH 8 (`a03`, `d10`)

```
Fuel Reserv:0000      row 0: label 7-18, value 19-22, the same entry as on OTH 7 (cursor lands on it, d11)
Endurance  --:--      row 1: label 7-15, --:-- in 18-22
Range     ----nm      row 2: label 7-11, dashes 17-20, nm 21-22
NM/         ----      row 3: NM/ 7-9, the unit cells blank, dashes 19-22
```

### OTH 9 and OTH 10 (`a04`, `a05`, `g08`, `g09`)

```
FUEL FLOW    /HR      FUEL FLOW 7-15, cells 16-19 blank (unit), /HR 20-22
(rows 1, 2 blank)
           -----      row 3: dashes 18-22
```

```
FUEL USED             7-15
(rows 1, 2 blank)
           -----      row 3: dashes 18-22
```

One value each in row 3, rows 1 and 2 empty: **the single-engine layout** (the total only), as far as dashes show it
(medium: with no fuel flow the twin layout may only show its rows when values come).

## 4. The air data pages: OTH 11 and OTH 12 (`a06`, `a07`, `g10`, `g11`)

```
TAS        ---kt      TAS 7-9, dashes 18-20, kt 21-22
Mach       ----       Mach 7-10, dashes 18-21, cell 22 blank
(rows 2, 3 blank: no head/tailwind or wind lines; the trainer has no heading input)
```

```
SAT        ---°C      SAT 7-9, dashes 18-20, ° 21, C 22
TAT        ---°C      the same
Prs      -----ft      Prs 7-9, dashes 16-20, ft 21-22
Den      -----ft      the same
```

High for the layout; the values never came.

## 5. The Fuel on Board page of the start-up (high)

After the relaunch, the fifth start-up page (after the warning, the self test, the Initialization and the Data Base
pages) (`i06`, `k02`, `n06`):

```
    Enter Total FOB      cells 4-18
        0007             the value in cells 8-11, four digits with leading zeros; no unit
    Full?                cells 4-8
                Ok?      cells 16-18
```

- **The value shown first is the fuel on board kept over the relaunch:** 0007 after OTH 7 had been set to 7 (`i06`),
  0008 after it had been set to 8 (`k02`, `n06`). Kept, also over the run that ended on SET 3.
- The cursor starts on **`Ok?`**. Outer knob stops, OL: `Ok?` → `Full?` → the value; OL on the value stays (`i07`-`i09`).
  OR from the value goes to `Full?` (`i14`).
- The inner knob: **the whole value, 1 a click, from the value shown** (7 → 8), **0000 to 9999 wrapping** (0 → 9999,
  `i10`-`i12`), with leading zeros.
- **ENT on the value moves the cursor to `Ok?`** and keeps the value (`i18`); ENT on `Ok?` ends the page.
- **`Full?` with ENT loaded `0000`** (the trainer's tanks-full value, apparently not configured) and put the cursor on
  `Ok?` (`i15`).
- The value entered (`0012`) **showed on OTH 7 as `Fuel OB:      12`** after the start-up (`i21`).
- **The reserve is kept over a relaunch too:** 0002 came back on OTH 7 (`i22`).

## 6. SET 11 (high, two clicks at each end)

- CRSR lands on the digit (cell 13), not on `Leg` (`e06`).
- **No wrap:** IL at 0 stayed 0 (two clicks at different spots, `f00`, `f01`); IR at 9 stayed 9 (two clicks, `f04`,
  `f05`).
- **Applies at once:** 9 stayed after CRSR off without ENT (`f06`). Value 4 reads `4 Default` (`f07`).
- Left at 0, as found (`f09`, `j05`, `n09`).

## 7. SET 3 (high, one run)

- **With the cursor off** (`b003`, `m00`):

  ```
   Update DB on          cells 8-19
   ground only           cells 8-18
  Key   463A0B2F         Key 7-9, the key 13-20
  Update pub DB?         cells 7-20
  ```

- **CRSR:** `*CRSR*` shows, but **no cell is underlined, reversed or flashing** (a burst of six shots, `m01`, `m02`).
  OL moves the cursor to `Leg` (underlined, `m03`); OR moves it back to the invisible field (`m04`). The field is most
  likely `Update pub DB?` (inferred: it is the only other text).
- **ENT** (`m05`): there is **no `Estimated load time` / `Approve?` screen**. Row 3 at once becomes **`In progress...`**
  (cells 7-20), **flashing**, rows 0-2 unchanged.
- Screenshots after the ENT at 4, 10, 20, 30, 45 and 60 s (`m06-t04` to `m06-t60`, two each): always
  `In progress...` flashing, nothing else (no `Erasing data base`, no `Data Loader Not Ready`, no progress figure).
- **CLR** (`m07`), **the outer knob** (`m08`), **CRSR** (`m09`) and **the inner knob** (`m10`): **no reaction**, the
  flashing went on. The unit was stuck in the load (waiting for a data loader that the trainer does not have, inferred);
  the program itself was not hung, since it kept drawing.
- **The title-bar X closed the trainer normally** (`n00`); no Ctrl+Alt+Del was needed.
- **The relaunch afterwards was clean** (`n01`-`n16`): the take-home warning, the self test `Pass`, the Initialization
  page with the last position, `OSHKOSH DEMO  Data Base` / `Expired 03 MAR 1997` (the data base still loads; APT 1 `02C`
  and VOR 1 `AUW` showed), FOB `0008`, and SET 3 back to `Update pub DB?`. SET 9 (`ON`, `±200ft`, `00`), SET 10 and
  SET 11 (`0`) as before, the reserve `0000`. Nothing was lost.

## Not found out

- The number formats, decimals and widths of every computed value (Fuel Req, Ldg Fuel OB, Extra Fuel, Endurance, Range,
  NM/unit, the fuel flow and fuel used, TAS, Mach, SAT, TAT, Prs, Den), their behavior at GS 0, without a destination,
  negative and very large: the trainer feeds no fuel flow and no air data, so all stayed dashed.
- The twin-engine layout of OTH 9 and 10; the wind lines of OTH 11 (no heading input).
- The fuel unit label (blank in this trainer).
- ENT on the reserve field; acceleration of the inner knob on fast turning (one click at a time only).
- The SET 3 `Approve?` screen and its CLR: the trainer has none.
- SET 10 was only read (`Bus Volt   28.0V`, `Alert Volt OFF`), not edited.

## Left different from the found state

- **SET 1 position N 0°00.09' W 0°00.10'** (found N 0°00.00' E 0°00.00'): the take-home aircraft flew for a few seconds
  at 10 kt. A change this small is ignored by SET 1, so it was not set back.
- The trainer was relaunched three times; it runs maximized on OTH 6 as found. FOB 8, reserve 0000, SET 11 0, FPL 0
  empty (the test plan `BAE C29 D104G` deleted), no active waypoint (the Direct To `ADAME` gone with the relaunch),
  GS 0, heading `5°` (the relaunch restored it after the Direct To had set 317°). Everything else as found.