# KLN 89 trainer: NAV 4 on a DME arc approach and OTH 3 (2026-12-11, session 19b)

This is the report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B`, ORS 02, the expired
`OSHKOSH DEMO` data base) in the VM "Windows 98" for session 19b of the KLN 89. It covers NAV 4 (the moving map) on
the KAUW VOR/D 12 approach via IAF D104U, and OTH 3 (the RAIM prediction). The check took about 100 minutes and was
done with the mouse only. Every text screen was read dot by dot from lossless COM screenshots with `screen.py`, and
the map with a 161 x 40 dot-grid sampler (`dots.py`, which samples dot column `d` and dot row `g` on the same lattice
as `screen.py`).

The screenshots are in the maintainer's local library, outside the repository:
`D:/from7/x-plane/KLN90/89 trainer pics/2026-12-11/session-19b/`.

- A name like `f21-2.png` is the second shot of a burst. These are full 1920x1200 VM screens.
- The subfolder `rec/` holds about 1770 crops (0,0 to 520,180) taken every ~1.5-2 s from 01:50 to 02:51 host time
  by a background recorder. The file name is the host time `HHMMSS_ms`.

The VM was not started, stopped, reset or paused, and the trainer was not relaunched.

**Notation.** Text cells are written as row 0-3 and cell 0-22. The status column is cells 0-5 and the right page is
cells 7-22. Map positions are given as **dot (column, row)**, with column 0-160 and row 0-39; the status column ends
at about column 43 and the separator is column 44. Cell k covers dot columns 7k to 7k+6. `u` marks the cursor
underline and `r` marks reverse video.

## Found state

The trainer was running maximized on NAV 1 with no active waypoint and FPL 0 empty. SET 1 was at N 0 E 0, 0 kt,
heading 50. The knob was pushed in. The NAV 4 menu was set to `SUA:off`, `VOR:off`, `APT:off` and `N↑`, which kept
the map clean.

## Setup

- AUW is the VOR 1 page's `AUW 111.60 WAUSAU`, at N 44°50.81' W 89°35.20'.
- SET 1 was set to N 45°21.10' W 89°13.33', which is about AUW 027° true at 34 NM, at 0 kt.
- KAUW APT 8 offered `1 VOR/D 12`, and IAF 1 was D104U. The preview showed `1 D025Ui`, `5 AUWh` and
  `ADD TO FPL 0?`.
- After ENT, FPL 0 read `1 D025Ui`, `2 CF12` (27 NM), `3 HENNIf`, `5 AUWh`, and the arc leg D025Ui to CF12 was
  active (`apt9-*.png`).
- The take-home aircraft then flew at GS 120 and steered itself onto the arc. It first held a track of about 303,
  parallel to the arc 13 NM outside it. After about 1 minute it turned left, and it joined the arc only about
  6 NM before CF12.
- **Correction (added after the run):** the CLR + ENT of Q7 (`mv3-*.png`) recomputed the intercept to `D347Ui` and
  made D347Ui to CF12 the active arc leg. From that point on, the "arc leg" in the findings is that leg.

## A. NAV 4 with the DME arc approach

### A1. Labels of approach waypoints: bare idents, no suffix (high)

The map labels are drawn in the small map font with the bare ident:

| Waypoint | Label as read | Where |
|---|---|---|
| D025Ui | `D025U` (5 chars, no `i`) | cols 103-122 rows 22-26, `nav4a-1.png`; also `f11-1.png` |
| D347Ui (after MOVE) | `D347U` | `mv3-5.png`, `cf1-1.png` |
| D067Ui (second load) | `D067U` | `rl6-2.png` |
| HENNIf | `HENNI` | many, e.g. `a5-1.png` |
| MA12m | `MA12` (4 chars, so not a truncation to 5) | `a10-1.png`, cols 104-122 rows 19-23 |
| AUWh | `AUW` (VOR display was off, so this is the plan waypoint) | `r50-1.png`, `p1-2.png` |
| CF12 | `CF12`: CF12 is labelled like the others | `nav4a-1.png` cols 69-83 rows 22-26 |

- Every plan waypoint is drawn as a 3 x 3 dot square.
- The label sits beside its square, usually above-left or above-right, sometimes below-right. The trainer moves a
  label around to avoid others.
- **A label clears the dots under it.** Lines and other labels beneath a label are erased. This hides much of the
  route at large ranges, for example the arc under `HENNI` and `AUW` at 25-30 NM.
- The `ARC nnn°` field also clips labels. For example `D025U` became `D025"` in `fly5-1.png`, and `MA12` became `M?`
  in `d30-2.png`.
- Labels at the top or bottom edge are cut off at the screen edge (`a5-1.png`).
- **In the scan field (knob pulled) the suffix is shown:** `D025Ui`, `HENNIf` and `MA12m` appear in the large font in
  cells 17-22 of row 3 (`scan1-2.png`, `scanclrhe-2.png`, `rl9-2.png`). The `i` is a small lowercase letter at dot
  columns 155-157.

### A2. The arc and the part skipped by the intercept

**The arc is drawn as a curve, high.** The solid part from the intercept to CF12 is a polyline that bulges away from
AUW.

Example at range 17, from `fly5-1.png`:

- CF12 square at cols 75-77 rows 34-36.
- The curve runs through row 33 cols 79-82, row 32 cols 83-91 and row 33 cols 92-95.
- It ends at the D025Ui square at cols 97-99 rows 34-36.
- At range 10 (`f14-2.png`) the bulge is a smooth curve through rows 36-39.

**The skipped part is drawn dashed, high.** This is the part from the computed intercept back to the published arc
start D104U, clockwise from the intercept's radial to radial 104.

- **The dashes are not of constant length in dots.** The pattern seen at different ranges and positions:

| Range | Dashes (lit dots along the line) | Gaps | Screen |
|---|---|---|---|
| 17 | 7 and >=10 (ring east of AUW, aircraft past the MAP) | 4 | `ring1-2.png`, cols 127-131 rows 10-31 |
| 12 (AUTO) | ~14, then 7, then 6 (from D347Ui going clockwise) | 7, 6 | `auto4-2.png`, rec `020841_087` to `020844_197` |
| 12 | ~12, 12, >=8 (ring west of the aircraft, aircraft at AUW 069° ~24 NM) | 4, 6 | `ring5-2.png`: (76,3)-(87,10), (91,14)-(97,25), (98,32)-(98,39) |
| 17 | 7, >=10 | 5-7 | `ring3-2.png` |
| 20 | 6, 8 (the last dash ends at D104U) | 4 | `ring7-2.png`: (98,19)-(100,24), (101,28)-(100,35) |
| 15-17, near the intercept | 1-4 dots just after the intercept square, then a gap of ~4-5 | | `f5`, `f11-1.png`, `f13-2.png`, `f21-2.png` |

- So dashes run about 6-14 dots and gaps about 4-7 dots. The first dash next to the intercept was sometimes long
  (12-14) and sometimes a single dot.
- **Low confidence for any rule.** The data fit neither a fixed dot pattern nor obviously equal chords. One
  possibility is a dash pattern that runs along the polyline segments of the arc. In `ring7-2.png` a dash ends
  exactly at D104U.
- **The skipped part follows the intercept.** After CLR/ENT moved the intercept from D025Ui to D347Ui (A7), the
  D025Ui square vanished. The arc from D347Ui clockwise, including the stretch D347Ui to D025Ui that had been solid,
  became dashed (`mv3-5.png`, `cf1-1.png`). On the second load (D067Ui), the dashed part ran from D067Ui down to
  D104U (`rl6-2.png`).
- **D104U is not drawn, high.** The dashed arc simply ends at radial 104: in `ring7-2.png` the last dot is (100,35)
  and there is nothing beyond it. No square and no label appear there in any shot. Nothing is drawn past radial 104.
- At ranges of 25-30 NM the dashed ring around AUW is mostly hidden under the labels `HENNI`/`AUW`/`MA12` (see A1). A
  union of 14 recorder frames at range 25 (rec `020051` to `020111`) shows only stray dots of it.

### A3. Lines past the MAP: none, before or after passing it (high)

- **Before the MAP** the route line ends at the MA12m square:
  - At range 5 and 3.5 NM out (`dtk9-2.png`), the square is at cols 109-111 rows 32-34, and the dots below it
    (rows 35-39, cols 110-114) are dark.
  - At range 2 and 1.7 NM out (`a8-1.png`), the square is at rows 35-37 and row 38 is dark.
  - MA12m to AUWh is collinear with the final course on the 152° inbound line to AUW, so a line would have shown
    there.
- **After the MAP**, from 0.2 to 6 NM past it (`a10-1.png`, `a11-2.png`, `p1-2.png`, `ring1-2.png`), there is no line
  from MA12m on. The line from HENNIf to MA12m is still drawn.
- **The missed approach waypoint's square and label are drawn, both before and after the MAP.**
  - `AUW` appeared beside its square at range 30 before the MAP (`r50-1.png`, `d30-2.png`).
  - 1.4 NM past the MAP at range 5 (`p1-2.png`): the AUWh square is at cols 111-113 rows 35-37 with the label `AUW`
    at cols 115-127 rows 29-33.
  - The MA12m square and its `MA12` label stay drawn after passing it (`a10-1.png`, `a11-2.png`).
- **Side observation (medium).** After a Direct To to MA12m (an approach waypoint), the map drew all FPL 0 squares
  and labels without any lines, the arc included (`rl11-2.png`, `rl12-1.png`).

### A4. Status column row 3 (the `>` field): forced to DTK (high)

- **When it starts.** It is forced from the moment the approach is loaded with the arc leg active, while the
  aircraft is still 12-13 NM outside the arc.
  - Cursor on the field (CRSR, OL twice, underline in cells 1-5): CLR (three presses) and the inner knob (two clicks)
    left `>DTK291`/`>DTK290` unchanged (`f7-*`, `f8-*`, `f9-*`, `f10-*`).
  - The second load (D067Ui, aircraft ~3 NM outside the arc) showed `>DTK337`, although the previous choice was kt.
    CLR and the inner knob did not change it (`rl6-2.png`, `rl7-*`, `rl8-*`).
- **It stays forced after the arc.** On the leg CF12 to HENNIf the field still showed `>DTK152`, and CLR (three
  presses) and the inner knob did nothing (`dtk1-*` to `dtk4-*`). This was while `ARC332°` was still shown.
- **When it ends.** The force ends when HENNIf (the FAF, the end of the leg after the arc) is sequenced, in the same
  ~1.5 s frame in which `ARC` disappears (rec `021135_64` with `HENNIf` and `ARC`, then rec `021137_20` with `MA12m`
  and no `ARC`).
  - With MA12m active, CLR cycled the field: `>DTK152`, then `>119kt`, then `> 0:02`, then `>0.00` with the
    `xtk-left` arrow in cell 5, then back to `>DTK152` (`dtk5-1.png`, `dtk6-1.png`, `dtk7-2.png`, `dtk8-1.png`).
  - It was left on kt (`dtk9-*`).
- **The choice afterwards: the previous choice does not come back (medium, one run).** The previous choice (kt) was
  replaced by the forced DTK on the reload. After a Direct To to MA12m ended the arc state (ARC gone), the field
  stayed `>DTK259`. One CLR then gave `>  0kt` (`rl11-*`, `rl13-*`). Not separated: whether the Direct To itself
  reset the field to DTK.
- On the way to CF12, at 0.5 NM, the field already showed the next leg's DTK (`>DTK152`, `cf2-*.png`), and the
  message `GPS Course is 152°` followed (`msg3-1.png`).

### A5. `ARC nnn°` (high on look and timing)

- **The look:** `ARC` in the small map font followed by three large digits and a degree sign, at the bottom right of
  the map (`f21-2.png`, `ARC356°`):
  - `A` at dot cols 119-121, `R` 123-126, `C` 128-131, rows 33-37. These are 5-row letters, packed into cells 17-18.
  - Large digits at cols 133-137, 140-144 and 147-151, rows 32-38. That is cells 19, 20 and 21 at the same height as
    the range number at the bottom left.
  - The degree sign is 3 x 3 at cols 155-157 rows 32-34, in cell 22.
  - It is not on the text-row lattice (rows 32-38, not 27-35).
- **The radial always has 3 digits with leading zeros:** `ARC025°`, `ARC022°`, `ARC017°`, `ARC014°`, `ARC067°`,
  `ARC356°`, `ARC333°`, `ARC332°`.
  - It is the aircraft's present radial from AUW, updated as it flies: 025 at the start, 022, 021, 017, 016, 015,
    014, then 358 and 356 on the arc, then 340 and 333.
  - On the final course it stayed 332, because the final course lies on the AUW 332 radial.
- **Appears:** at once on NAV 4 after the load, at 0 kt, with the aircraft 13 NM outside the arc and the arc leg
  active (`nav4a-1.png`). On the reload it appeared ~3 NM outside the arc (`rl6-2.png`).
- **Shown while the arc is not the active leg:** yes, on the leg CF12 to HENNIf (`cf3-2.png` `ARC332°` with HENNIf
  active, `a6-1.png` at 0.5 NM before HENNIf).
- **Disappears:** at the sequencing of HENNIf (MA12m active, rec `021137_20`; `a7-1.png`), with the aircraft ~12 NM
  from the arc. That is inside 30 NM, so the end is tied to the legs and not to the 30 NM distance. It was also gone
  after a Direct To to MA12m.
- Not observed: whether it is suppressed more than 30 NM from the arc. The aircraft was never more than 13 NM away
  while the arc legs were active.
- **With the knob pulled, the scan field replaces `ARC nnn°`** in the same place (`scan0-2.png`).

### A6. AUTO range (high)

- The range wrap includes AUTO between 1 and the top of the list. On the way down the trainer showed: 30, 25, 20, 17,
  15, 12, 10, 7, 5, 3, 2, 1, then AUTO (`auto1-*` to `auto3-*`; 7 and 3 are seen only under AUTO).
- **With the cursor on the field it shows `AUTO`** (`auto3-2.png`, cols 45-62 underlined). **With the cursor off it
  shows the number that AUTO chose** (`auto4-2.png`: `12`).
- The sequence from the recorder (`seq2.py`; the active waypoint and its distance are from the status column):

| Host time | AUTO range | Active, distance |
|---|---|---|
| 02:08:30 | 12 | HENNIf 5.7 NM |
| 02:09:10 | 10 | HENNIf 4.5 NM |
| 02:10:39 | 7 | HENNIf 1.7 NM |
| 02:11:37 | (HENNIf sequenced) | MA12m |
| 02:11:48 | 5 | MA12m 4.8 NM |
| 02:12:48 | 3 | MA12m 2.9 NM |
| 02:13:21 | 2 | MA12m 1.9 NM |
| 02:13:52 | **1** | MA12m 0.9 NM |
| 02:14:57 | still 1 at 0.9 NM **past** the MAP, then set by hand | |

- **AUTO reaches 1 NM about 0.9 NM before the MAP and stays at 1 after passing it** (`a9-1.png`, `a10-1.png`,
  `a11-2.png`).
- Not observed: AUTO on the arc (it was set only after CF12).

### A7. The scan field, MOVE? and No Intcpt (high)

- **Scan.** Pull the knob and the scan starts at the active waypoint (`CF12`). One inner click counterclockwise
  gives `D025Ui` with its suffix, in the large font in cells 17-22 of row 3. An underline runs on dot row 39 from
  column 118 to 158 (`scan1-2.png`).
- **At 0 kt, CLR on `D025Ui`:** within ~1 s the status column showed `No` (row 2) and `Intcpt` (row 3), both reverse
  in cells 0-5. The scan field kept `D025Ui`. The message was gone within ~4 s (`scanclr0-3.png`, `scanclr0b-*`).
  There was no `MOVE?`. This agrees with the 2026-11-26 and 2026-11-28 records.
- **Moving (119 kt, on the arc near radial 356), CLR on `D347Ui`/`D025Ui`:** the scan field changed to `MOVE?` in
  the large font (`mv1-4.png`).
  - `M` is at cols 126-130, `O` 133-137, `V` 140-144, `E` 147-151 and `?` 154-158. That is cells 18-22 with cell 17
    blank, which fits the program's string ` MOVE?`.
  - The underline on row 39 stays at columns 118-158.
  - The text flashes, with the underline steady (`mv1-2.png` off phase).
  - The status column showed `Ent` in row 2, cells 0-1.
- **A second CLR cancels:** the field returned to `D025Ui` and `Ent` went away (`mv2-*.png`).
- **CLR then ENT recomputed** from the ground track:
  - The ident changed from `D025Ui` to **`D347Ui`** (radial 347, ahead of the aircraft).
  - The scan field, FPL 0, NAV 1 (`D347Ui -> CF12`) and the map label (`D347U`) all followed.
  - The old intercept's square disappeared, and the arc from D347Ui clockwise became dashed (A2) (`mv3-5.png`,
    `nav1arc-*`).
- **CLR on the other approach waypoints in the scan field** (`CF12`, `HENNIf`): nothing visible, twice on CF12 and
  once on HENNIf (`scanclrcf-*`, `scanclrcf2-*`, `scanclrhe-*`). With SUA/VOR/APT off, a declutter toggle would not
  show, so it is not known whether CLR toggled the declutter there (medium).

### A8. NAV 1 on the arc (high on what was seen; sampled, not continuous)

- Row 0 is `D025Ui -> CF12`, later `D347Ui -> CF12`. The deviation bar works against the arc: pegged while the
  aircraft was outside, centred on the arc.
- **The DTK changes continuously with the position along the arc:** 295 and 294 at the start, then 293, 291, 287,
  285, 284, 280, 277, 273, 272, 269, 268, 266, 261, 260, 257, 256 and 250, near CF12 (`fly3-1`, `fly4`, `f18-1`,
  `f19-1`, `nav1arc-*`, and the NAV 4 status column).
- Row 3 shows the bearing to CF12 (`>241°`, `>243°`, `>249°`), which differs from the DTK, with **`To`** each time it
  was read (`fly3`, `fly4`, `f18`, `f19`, `nav1arc`; medium on "all along").
- The ETE to CF12 is in the bottom right (`0:13`, `0:06`, `0:05`, `0:02`).

## B. OTH 3 (RAIM prediction)

Rows 2-3 always read `RAIM Calc` / `In Progress`, whatever was done. **A result never appeared (high)**, since the
trainer simulates no satellites.

### B1. The cells

| Row | Text (cells) | Screen |
|---|---|---|
| 0 | `RAIM @Dest:` cells 7-17, the ident from cell 18: `MA12m` (cells 18-22) / `BAE` / `ADAME` / `AUW` | `oth3a-1.png`, `b8-1.png`, `b7-1.png`, `oth3t-1.png` |
| 1 | `ETA:` cells 8-11, the time in cells 13-17 (` 1:19`, hours with a leading blank, `:` in cell 15), the zone `UTC` in cells 19-21 | same |
| 2 | `RAIM Calc` cells 10-18 | same |
| 3 | `In Progress` cells 9-19 | same |

- The status column row 3 shows `OTH 3` (cursor off) or `*CRSR*`.
- **There are no sub-pages** (`OTH 3`, not `OTH+3`; the inner knob goes to OTH 2 and OTH 4). The page looked the
  same with an approach loaded and without one.

### B2. Fields and keys (high, except as noted)

- **The cursor fields are the destination, then the ETA, then the zone.**
  - CRSR lands on the destination: underline in cells 18-22 (`oth3b-2.png`).
  - The outer knob clockwise moves to the ETA (cells 13-17 as **one** field) and then to the zone (cells 19-21). It
    stays on the zone when turned further (`oth3d-*`, `oth3e-*`, `oth3f-*`).
  - Counterclockwise from the destination it goes to the status column's mode field (`Leg`, cells 3-5;
    `c1-2.png`).
- **The destination flashes `MA12` (cells 18-21) while the suffix `m` in cell 22 stays lit** (`oth3c-*`, a burst of
  6; medium-high).
- **Destination keys:**
  - CLR (twice) and ENT on the default destination: nothing (`oth3m-*`, `oth3n-*`, `oth3o-*`).
  - The inner knob starts an entry: `ADAME` autofilled with `A` reverse in cell 18, and `Ent` in the status column
    (`oth3p-1.png`).
  - `AUW` was typed and ENT gave the **VOR 1 page for approval**: ` AUW` reverse in cells 8-10, `111.60`,
    `WAUSAU`, the position, and `Ent` (`oth3s-2.png`). There was no "used as" page, although AUW is also the MAHP
    `AUWh`.
  - ENT there returned to OTH 3 with `RAIM @Dest:AUW` (the bare en route ident). The ETA was recomputed direct from
    the present position (`1:21`), and **the cursor moved on to the ETA** (`oth3t-1.png`).
- **ETA keys:**
  - The first inner click opens `00:__` with the hours as a 2-digit chunk (reverse, cells 13-14), and `Ent` appears
    (`oth3i-1.png`).
  - The outer knob then moves to the tens of minutes and then the units. On the tens the first click gives 0
    (`oth3j-1.png`).
  - ENT accepts the entry, shows it with a leading blank (` 0:19`) and moves the cursor to the zone (`oth3l-1.png`).
  - CLR (twice) and ENT on the ETA without an edit: nothing (`c2-*`, `c3-*`, `c4-*`).
- **Zone keys:**
  - The inner knob changes the zone at once, with no `Ent`. One click clockwise gave `GST` and the ETA was shown
    converted (`22:19 GST`); one counterclockwise gave `UTC` back (`oth3g-*`, `oth3h-*`).
  - **The zone set on OTH 3 is the system zone:** NAV 3 then showed `Time GST 2230` and `Depart 1637`
    (`c7-1.png`, `c8-1.png`). It was restored to UTC on NAV 3.
  - CLR and ENT on the zone: nothing (`c5-*`, `c6-*`).

### B3. The default destination and ETA (high, except the 0 kt case)

| Situation | Destination | ETA | Screen |
|---|---|---|---|
| Approach in FPL 0, MA12m active, flying away from it 6 NM past the MAP | `MA12m`, with suffix | `1:19` at 01:17-01:19 UTC: dist/GS from the present position, also behind the aircraft | `oth3a-1.png` |
| The same, page re-entered at 01:19 | `MA12m` | `1:24`; NAV 3 at the same time `ETA MA12m 0125` | `oth3u-1.png`, `nav3-1.png` |
| Approach in FPL 0, **Direct To ADAME (off the plan)**, 60 kt | `ADAME` | `5:15`, then `4:53` while speeding up | `b7-*.png` |
| No approach, FPL 0 = ADAME BAE, Direct To ADAME (now on the plan), 60 kt | `BAE` (the last FPL 0 waypoint) | `5:57`, equal to NAV 3 `ETA BAE 0557` | `b8-*`, `b10-1.png` |
| **At 0 kt** (approach loaded, Direct To MA12m, then Direct To ADAME) | `MA12m`, **not** ADAME | `1:24`, **stale**: NAV 3 showed `0126` and `ETA MA12m ----` | `b1-*`, `b2-1.png`, `b6-*` |

- The 0 kt row is medium confidence. At 0 kt the page kept the destination and ETA it had last computed while
  moving: it showed no dashes, and the Direct To to ADAME did not change it. Once the aircraft moved again (60 kt),
  ADAME appeared.
- This differs from the 2026-11-25 record, which saw dashes at GS 0. Then, probably no value had been computed
  before.
- NAV 3 also names the MAP: `ETA MA12m` rather than the last waypoint AUWh.

### B4. Rows 2 and 3 (high)

`RAIM Calc` / `In Progress` showed in every state, and never anything else:

- on entering the page;
- after ENT on an entered ETA;
- after an entered destination;
- at 0 kt with a stale ETA;
- with and without an approach.

`RAIM Info` / `Not Available` and a result page were never seen.

### B5. An ETA earlier than now (high on what shows; unknown how it is used)

`00:19` was entered at 01:19 UTC, exactly one hour before now. It was accepted silently, shown as ` 0:19 UTC`, and
the cursor moved to the zone. There was no message and no text. Rows 2-3 stayed `RAIM Calc` / `In Progress`
(`oth3k-*`, `oth3l-*`). Whether it is taken as the next day cannot be seen.

### B6. Leaving and returning (high)

After an entered destination (`AUW`, ETA `1:21`), a move to OTH 4 and back showed the defaults again: `MA12m` and the
current default ETA `1:24` (`oth3u-*`). This agrees with the 2026-11-25 record.

## Side observations

- The NAV 4 range list in the trainer: 1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30 (the top of the list was not
  checked), plus AUTO.
- At range 25 in north-up the aircraft is at map column ~104, row 20. Range 25 covers 20 dot rows from the aircraft
  to the top. In DTK-up the aircraft moved to about row 29.
- The map redraws progressively: right after a change, labels are half drawn (`fly2`, `f12`). Take a second shot.
- Messages seen: `Press ALT To Set Baro` (after the load), `GPS Course is 152°` (at CF12) and `GPS Course is 166°`
  (Direct To ADAME).
- The take-home aircraft flew the arc leg by itself. It first flew parallel and then cut in, joining the arc late.
  The intercept geometry of the first load is therefore not a pilot-like intercept.

## State left behind

- The trainer is running maximized on NAV 1, with the knob pushed in and Leg mode.
- FPL 0 is `ADAME BAE` with no approach, and a Direct To ADAME is active.
- SET 1 is at about N 44°55.2' W 88°58.6', 0 kt, heading 167.
- The NAV 4 menu is as found (`SUA/VOR/APT off`, `N↑`), the range is 20 and the status row 3 choice is kt.
- The time zone is back on UTC. The messages were read.
- FPL 1 is empty, as found. No user waypoints were created.
- The KAUW approach was deleted from FPL 0.

## Follow-up (same day, 02:40-03:15 host time)

I loaded KAUW VOR/D 12 via D104U again. The aircraft was placed with SET 1 at N 45°21.10' W 89°13.33', about
AUW 027° 34 NM, after FPL 0 had been emptied.

- The preview showed `1 D025Ui`. Cancelling the Direct To to ADAME (Direct To page, CLR, ENT) made the arc leg
  D025Ui to CF12 active.
- The aircraft then flew take-home at 120 kt.
- The screenshots are in the same folder: `u*` to `y*` and `r*` (the restore). The subfolder `rec2/` holds frames
  taken about every 1 s, 02:48 to 03:15.

### F1. MOVE? on the FPL 0 row of the arc entry (high)

**Reaching the row**

- CRSR on FPL 0 lands on `>Dis`.
- The `>Dis` heading shares row 0 with `1 D025Ui`, because the approach header has scrolled off.
- The outer knob counterclockwise from `>Dis` goes to the D025Ui row. Clockwise from `>Dis` it goes to the CF12
  row. The order is D025Ui, `>Dis`, CF12.
- The row before CLR (`x4-*`):
  - cell 7 holds the leg bracket `leg-from`;
  - cell 9 holds the number `1`;
  - cells 11-15 hold `D025U`, cell 16 the suffix `i`;
  - cells 19-22 hold `>Dis`. This row has no distance of its own; CF12's row below shows `26`.
- With the cursor on the row, the underline covers cells 11-15. The ident flashes in cells 11-15, blank about
  0.25 s in every ~1 s. The suffix `i` in cell 16 and the underline stay lit (`x4-2.png`, dot rows checked).

**CLR, with no message pending** (`x9-1.png` to `x9-8.png`, a burst every 0.2 s)

- The row reads `¤ 1 MOVE?   >Dis`:
  - cell 7 (bracket) and cell 9 (`1`) are unchanged;
  - `MOVE?` stands in cells 11-15;
  - cell 16 is blank: the suffix `i` is gone. This fits the program's `MOVE? ` of six cells starting where the
    ident starts.
  - `>Dis` in cells 19-22 is unchanged. The distance column of the other rows is unchanged.
- The underline now covers cells 11-16, six cells (`x9-4.png`). In the dot grid the `MOVE?` letters are at dot
  columns 77-110 and the underline at dot columns 76-117, on dot row 8.
- **The whole field flashes, the underline included.** In the off phase cells 11-16 are fully dark: no letters, no
  underline (`x9-1.png`, `x9-5.png`; dot rows checked). This differs from the ident flash, where the underline stays,
  and from the NAV 4 scan field, where the underline under `MOVE?` stayed lit.
- **Ent prompt:** the `ent-prompt` glyph is in row 2, cells 0-1 of the status column. It flashes in step with
  `MOVE?`: shown in the on phase, gone in the off phase.
- With a message pending (first try, `x5-*`), that spot showed the message prompt `M` instead of `Ent`.

**The other keys while MOVE? shows**

| Key | Result | Screens |
|---|---|---|
| Second CLR | Cancels: `D025Ui` is back, the cursor stays on the row with its ident underline, `Ent` is gone | `x6-*` |
| Inner knob, one click (twice) | **Cancels MOVE? silently**: `D025Ui` is back at once, no `Invald Add`. Without MOVE? the same click shows reverse `Invald`/` Add` in status rows 2-3 | `x10-*`, `x12-*`; compare `x13-*` |
| Outer knob, one click clockwise | **Cancels MOVE?** and moves the cursor on to `>Dis`; the row shows `D025Ui` again | `x15-*` |

**CLR, then ENT**

- Twice, with the aircraft about 7-9 NM outside the arc on tracks 247 and 245 (NAV 1), ENT gave reverse
  `No`/`Intcpt` in status rows 2-3. The row kept `D025Ui` and the cursor stayed on the row (`x17-*`, `x21-*`).
- These tracks should have crossed the circle; I did not find why the unit said no.
- About 1.5 minutes later (track about 227, the aircraft ~3 NM outside the arc) CLR then ENT worked (`x25-1.png`
  to `x25-8.png`):
  - The row showed **`¤ 1 D348Ui  >Dis`** within 0.25 s: the new ident in cells 11-15 and `i` in cell 16.
  - The number `1`, the bracket and `>Dis` were unchanged.
  - **The cursor stays on the row.** The underline covers cells 11-15 and the new ident flashes, with the `i` lit.
  - There was no `Ent` and no message.
  - CF12's distance column read `19`, the same as just before.
  - NAV 1 then showed `D348Ui → CF12` with DTK 258 (`x26-1.png`).

### F2. Direct To an approach waypoint before the MAP (high on what was seen)

**Direct To HENNIf from its FPL 0 row** (Direct To with the ident prefilled, ENT), on NAV 4. The aircraft was at
about AUW 013°, ~3 NM outside the arc.

- North-up, range 20 (`y4-2.png`):
  - A solid line runs from the aircraft (column 104, row 20) down-left to the HENNIf square at columns 91-93,
    rows 34-36.
  - Rows 37-38 below HENNIf are dark, so no line to the MA12m square at the bottom edge (row 39) shows there.
  - CF12 and D348Ui are drawn as squares with labels, and **no line joins them: the arc is not drawn**. The dashed
    part is gone too.
  - `ARC013°` was still shown.
- DTK-up, range 17, HENNIf 10.6 NM ahead (`y7-2.png`):
  - The Direct To line is vertical in column 104, from the HENNIf square (columns 103-105, rows 10-12) down to the
    aircraft (row 29).
  - **It continues below the aircraft** (column 104, rows 36-39). So the line is drawn from the point where the
    Direct To was made, about 9 NM back, through the aircraft to HENNIf. It is not drawn from the present position.
  - **The leg HENNIf to MA12m is drawn:** dots at (99,8), (100,9), (101,9) join the MA12m square (columns 95-97,
    rows 6-8) to HENNIf.
  - MA12m to AUWh lies under the `MA12` label at the top edge, so I could not tell (but see A3).

**Direct To CF12 (the end fix) from its FPL 0 row**, on NAV 4 in DTK-up at range 17, with CF12 9.5 NM ahead
(`y13-2.png`):

- **The Direct To line** runs in column 104 from the CF12 square (columns 103-105, rows 12-14) down to the aircraft
  at row 29. It is continuous, except for one dark dot at row 26.
- One dot is drawn behind the aircraft at row 31: the Direct To had been made only ~0.5 NM before.
- **CF12 to HENNIf is drawn:** (101,15), (100,16), (98-99,17), (97,18), (95-96,19), (94,20), (93,21) to the HENNIf
  square at columns 89-91, rows 22-24.
- **HENNIf to MA12m is drawn:** (87,25), (86,26) to the MA12m square at columns 82-84, rows 27-29.
- **Nothing is drawn from MA12m on:** rows 30-31 at columns 78-81 are dark, and the AUWh square and label are drawn
  without a line.
- D348Ui keeps its square and label (columns 108-110, rows 21-23), but no arc joins it to CF12.

**So, with a Direct To to an approach waypoint before the MAP:**

- The map draws the Direct To line, from the point where the Direct To was made to the target.
- It draws the plan's legs from the target up to the MAP, and none past the MAP.
- The legs before the target (the arc, solid and dashed) are not drawn; their waypoints keep their squares and
  labels.

This corrects my side note in A3, which applies to a Direct To to MA12m (the MAP itself): there no line at all was
visible. That fits the same rule, since no leg runs from the MAP to the MAP.

- `ARC nnn°` stayed on with a Direct To to HENNIf or to CF12 (`ARC013°`, `ARC003°`, `ARC358°`). It was gone with a
  Direct To to MA12m (A4/A5).
- The status row 3 field showed DTK in all of these cases; I did not test it with CLR here.

### State left behind after the follow-up

- The trainer is running maximized on NAV 1 in Leg mode, with the knob pushed in.
- FPL 0 is `ADAME BAE`; the approach was deleted, and a Direct To ADAME is active (208 NM).
- SET 1 is at 0 kt, at about N 45°08.1' W 89°36.7', heading 273. That position differs from this morning's.
- NAV 4: north-up, `SUA/VOR/APT off`, range 20, status row 3 on kt.
- The messages were read. No user waypoints were created.
