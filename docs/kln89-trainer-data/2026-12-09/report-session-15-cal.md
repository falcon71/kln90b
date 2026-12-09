# KLN 89 trainer: the calculator pages CAL 1 to CAL 8 (2026-12-09, session 15)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B GPS ORS 02`) in the VM "Windows 98" for
session 15. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`), most states from two or three shots 0.3-0.4 s apart
because the cursor field flashes. The screenshots are in the maintainer's local library of trainer screenshots,
`2026-12-09/session-15-cal/`, outside the repository; this report names them by file name (`<name>-<n>.png`, n = shot
number of a burst). The VM was not started, stopped, reset or paused; the trainer program was closed and started three
times (for the relaunch question and once more at the end). About 2 h, driven by mouse only.

**Conventions.** Cells 0 to 22 across the screen; the status column is cells 0-5, the divider cell 6, the page area
cells 7-22. Rows 0 to 3 from the top. In the screen dumps `¤` stands for a glyph that is not a plain character (large
digits, the degree sign, the kph glyph pair, the message and Ent prompts). "Observed" = seen on the screen; "inferred" =
my reading. A field "flashes": its characters go dark for a moment, its underline stays (as recorded 2026-12-04).
Distances used to check readings were computed on the WGS-84 ellipsoid.

**Found state.** Running unmaximized; NAV 4 with the knob PULLED (the scan field on `02OBK`); Direct To `02OBK` active
(an intersection at N 42°50.43' W 90°05.57'); FPL 0, FPL 1 and FPL 2 empty (the others not looked at); SET 1
N 0°00.00' E 0°00.00', GS 0, heading 318; SET 2 UTC, Mag Var Auto; SET 4 turn anticipation enabled; SET 7 SUA alert
enabled ±300 ft; SET 8 `"` / `ft` / `nm-kt`; SET 9 `Alert: ON`, `±200ft`, `Volume: 00`; NAV 1 line 2 on `CDI Scale`;
no message pending. Every CAL page at its zero state: CAL 1 `Wpt` with both ident fields empty (`_____`), GS 000; CAL 2
FF 000 Res 000; CAL 3 no alarm, `Elapsed 0:16` at 1457 UTC (the trainer had been started about 16 minutes before); CAL 4
Ind 00000, Baro 29.92"; CAL 5 and 6 Prs 00000, Temp 000 °C, CAS 000; CAL 7 TAS 000, Hdg 000; CAL 8 on `02OBK`, today's
date, UTC (`s00-found`, `s06-nav1`, `s07-cal`, `s08-cal2`..`s08-cal8`, `s09-set`, `s10-set1`..`s10-set9`). The
position at 0/0 and the empty plans look like a user data reset before my session. For the checks the aircraft was put
at N 42°58.00' W 88°18.00' (between Chicago and Green Bay; `p01`-`p08`).

Idents used: `OBK` (VOR Northbrook, N 42°13.43' W 87°57.10'), `GRB` (VOR Green Bay, N 44°33.31' W 88°11.69').
OBK to GRB is 140.26 NM, true course 355.7°.

## 1. CAL 1

### 1.1 Layout

```
Wpt mode:              |>Wpt  Fr>OBK    |   `>` 7, `Wpt` 8-10, `Fr` 13-14, `>` 15, ident 16-20
                       |   1¤ To>GRB    |   bearing 8-10 blank padded, `°` 11; `To` 13-14, `>` 15, ident 16-20
                       | 140nm ESA 3500'|   distance 7-10 blank padded, `nm` 11-12; `ESA` 14-16, value 17-21, `'` 22
                       | 021kt ETE 6:41 |   GS 8-10 zero padded, `kt` 11-12; `ETE` 14-16, h:mm 18-21
nothing entered:       |>Wpt  Fr>_____  |
                       | ---¤ To>_____  |
                       |----nm ESA-----'|
                       | 000kt ETE -:-- |
Fpl mode:              |>Fpl:  1 OBK    |   `>` 7, `Fpl:` 8-11, plan number 13-14 blank padded, first waypoint 16-20
                       |      To GRB    |   no bearing; `To` 13-14 (no `>`), last waypoint 16-20
                       | 140nm ESA 3500'|
                       | 021kt ETE 6:41 |
Fpl mode, empty plan:  |>Fpl:  0 -----  |
                       |      To -----  |
                       |----nm ESA-----'|
```

(`s07-cal`, `c01`, `c05`, `c30`, `g01`, `g02`). High.

- An empty ident field is drawn as five underscores `_____` (cells 16-20), not blank and not dashes.
- **Distance:** whole NM, right aligned in cells 7-10, blank padded (`   0nm`, `  47nm`, ` 140nm`); four digits shown:
  `5328nm` (P.Pos at N 0° E 0° to GRB; `u07-cal1-far`). 10000 NM and more not reachable here. Dashes `----nm`. High.
- **Bearing:** three cells blank padded (`  1°`, `  8°`, `346°`, `319°`), dashes `---°`. **Magnetic:** OBK to GRB is
  355.7° true and showed `1°`; P.Pos to GRB 2.7° true showed `8°`; OBK to P.Pos 341.0° true showed `346°` (a variation
  of about 5° W). High.
- **ESA:** value right aligned in 17-21 (` 3500`), dashes `-----` in 17-21; `'` in cell 22 in both. OBK to GRB `3500'`,
  P.Pos to GRB `3200'`, P.Pos (0/0) to GRB `5600'`. High.
- **ETE:** `h:mm` in 18-21, rounded to the nearest minute (140.26 NM at 21 kt = 400.7 min gives `6:41`; 47.15 NM at
  21 kt = 134.7 min `2:15`; 140.26 NM at 22 kt = 382.5 min `6:23`; 95.41 NM at 21 kt = 272.6 min `4:33`). Dashes `-:--`
  (cell 18 dash, 19 colon, 20-21 dashes) with no distance, with GS 1 at 140 NM (more than 9:59) and with GS 0. High.

### 1.2 The cursor and the fields

- **Cursor order, Wpt mode:** `Leg` (3-5), `Wpt` (8-10), Fr (16-20), To (16-20), GS (8-10); the outer knob stops at
  `Leg` and at GS (`c14`, `c15`, `c16`-`c20`). CRSR lands on `Wpt` (`c02`). High.
- **Cursor order, Fpl mode:** `Leg`, `Fpl` (8-10, the colon not underlined), plan number (13-14), GS; the first and the
  last waypoint are not stops (`c06`, `c10`, `c11`, `c14`, `c15`). High.
- **`Wpt`/`Fpl`:** CLR toggles it, at once (`c05`, `c16`). The inner knob does nothing on it (one click each way, two
  shots each; `c03`, `c04`). High.
- **Plan number:** 0 to 25, one per click, wraps both ways (1, IL, IL gives 0, then `25`; 25 IR gives ` 0`;
  `c07`-`c09`); at once. High.
- **GS:** 000 to 999, 1 kt per click, wraps both ways (000 IL gives 999; `c12`, `c13`); zero padded; at once. The
  default with nothing entered is 000 (found state). High.
- **Fr and To ident entry:** the first inner click shows `A` in reverse with an autofill (`ADAME`), also on a field that
  already holds an ident; the Ent prompt shows in status cells 0-1 (`c21`, `z01`). While the entry is pending the page
  keeps showing the values of the old pair (`z01`, `z02`). ENT shows the waypoint page as the approval page (VOR 1 with
  the ident in reverse in cells 8-10, page id `VOR 1`, Ent prompt; `c23`, `c29`); the second ENT returns to CAL 1 with
  the cursor on the next field (Fr to To, To to GS; `c24`, `c30`). High.
- **CLR on Fr or To** puts `P.Pos` (16-20) into the field at once, no ENT, the cursor stays (`c31`, `c33`). **CLR on
  `P.Pos` brings back the ident that was there before** (OBK, GRB; `c32`, `c34`). The ident behind `P.Pos` is kept over
  a relaunch too (section 11). High.
- **P.Pos to P.Pos** (both fields): `---°`, `   0nm`, ESA dashed, ETE `0:00` at GS 1 (`c35`). **The same ident in both
  fields** (OBK/OBK): `---°`, `   0nm`, ESA dashed, ETE `-:--` at GS 0 (`z03-same`). High.
- **P.Pos follows the aircraft:** flying at 119 kt the ETE went `4:13` to `4:12` while the page was shown (`t13`). High.

### 1.3 Fpl mode

- **Empty plan:** both idents `-----`, distance, ESA and ETE dashed (`c05`, `c07`, `c08`). High.
- **A plan of one waypoint** (FPL 2 = OBK): first `OBK`, last `-----`, all values dashed (`g02-fpl2`). High.
- **FPL 0 with an active leg** (FPL 1 OBK GRB activated, the aircraft 95 NM from GRB on the leg): `>Fpl:  0 OBK`,
  `To GRB`, **`140nm`, the whole plan from its first waypoint, not 95 from the present position** (`g07`, `g08`). The
  same with a Direct To to GRB, the plan's waypoint (`g11`). An off-plan Direct To was not tried. High.
- **ESA of a plan:** `3500'` for OBK GRB, as in Wpt mode for the same pair. A plan of three or more waypoints was not
  tried, so whether the distance sums the legs is inferred, not seen.

## 2. Sharing between CAL 1 and CAL 2

**One set of values, both directions** (high): the `Wpt`/`Fpl` choice, the plan number, Fr, To (including `P.Pos`) and
the GS. Changed on CAL 1 and seen on CAL 2: the idents, P.Pos, GS, Fpl mode and plan 3 (`d01`, `d12`). Changed on CAL 2
and seen on CAL 1: GS 21, plan 4, back to Wpt, To = `P.Pos` (`d11`, `d14`, `d15`, `d16`).

## 3. CAL 2

```
Wpt mode:   |>Wpt  Fr>OBK    |     as CAL 1 row 0
            |021kt To>GRB    |     GS 7-9 zero padded, `kt` 10-11; `To>` 13-15, ident 16-20
            |FF:999 Res:000  |     `FF:` 7-9, value 10-12; `Res:` 14-17, value 18-20
            |Fuel Req  6672  |     `Fuel Req` 7-14, value right aligned 17-20 (`   0`, ` 140`, `1139`), dashes `----` 17-20
Fpl mode:   |>Fpl:  2 OBK    |
            |021kt To -----  |     `To` 13-14 without `>`
```

- **Cursor order:** Wpt mode `Wpt`, Fr, GS (row 1, 7-9), To, FF, Res (reading order: the GS comes before To); Fpl mode
  `Fpl`, plan number, GS, FF, Res; the knob stops at Res (`d03-or1`..`or6`, `r04-or1`..`or4`). High.
- **FF and Res:** 000 to 999 each, one per click, wrap both ways (000 IL gives 999), zero padded, at once (`d04`-`d07`).
  High.
- **Fuel Req = ETE x FF + Res, with the ETE in exact hours, not in rounded minutes.** GS 20, FF 999: 140.259/20 x 999 =
  7005.9, shown `7006` (rounded minutes would give 7010, truncated 6993); GS 21: 6672.3, shown `6672` (rounded minutes
  6677); GS 1, FF 1: `140`; Res 1: `141`; Res 999: `1139` (`d05`-`d10`). Nearest whole unit. High.
- **Dashes:** FF 999 at GS 1 (fuel above 9999) `----`; an empty plan or a plan of one waypoint `----`, also with Res 7;
  GS 0 `----` (FF 0); GS 1 with FF 0 gives `   0` (`d04`, `d12`, `r05`, `v01`, `d01`). High.

## 4. CAL 3

```
|Time  UTC  1520 |     `Time` 7-10, zone 13-15, clock 18-21
|Alarm at:  1522 |     `Alarm at:` 7-15, hhmm 18-21 (no alarm: `----`)
|      in:  0:02 |     `in:` 13-15, h:mm 18-21 (no alarm: `-:--`)
|Elapsed    0:39 |     `Elapsed` 7-13, h:mm 18-21
```

- **Cursor order:** `Leg`, zone (13-15), alarm hours (18-19), alarm minutes (20-21), `in` hours (18), `in` minutes
  (20-21), `Elapsed` (18-21); `Elapsed` is a stop, and the knob stops there (`m04`, `m05-or1`..`or5`, `z07`). High.
- **The zone is the system zone:** IR on it changed UTC to GST and SET 2 at once showed `GST` / `Greenland Std` (`m06`,
  `m07`); IL from UTC gives `LCL` (the list wraps; `m10`). Restored to UTC. High.
- **No alarm:** `----` and `-:--` (found). **The first inner click on the alarm hours sets the current time plus one
  hour** (1520 gave `1620`, `in 1:00`); IL then 1520 / `0:00` (`m12`, `m13`). The first click on the `in` hours (no
  alarm pending) gives `1:00` and the alarm time follows (`m20`). The two lines are one value: changing either changes
  the other, at once, no ENT. High.
- **`in` hours 0 to 9, wrapping** (1, IL, IL gives 0, then 9); **`in` minutes 00 to 59, wrapping without carry**
  (`9:00` IL gives `9:59`, the alarm going 0023 to 0122) (`m21`, `m22`). High.
- **`in` counts down while shown,** stepping at the clock's minute changes (`0:02`, `0:01`, `0:00`;
  `m16-wait1`..`9`). High.
- **At the alarm time:** the flashing `M` prompt in status cells 0-1 and the message page `*Timer Expired` (row 0,
  cells 0-13; `m17`). After reading, the page showed `Alarm at: 1522` / `in: 0:00` for the rest of that minute, then
  `in: -:--` with the alarm time still shown (`m18`, `m19`). Sound: not observable in the VM. High for the text.
- **An alarm set to the current minute** (`in 0:00`) raised no message; the next minute showed `-:--` (`m28`, `m29`;
  `m35` showed ` No Message`). One run, medium.
- **Clearing:** CLR on the alarm hours, alarm minutes, `in` hours and `in` minutes did nothing (`m23`-`m26`); no way to
  clear an alarm was found other than its expiry or a power-off. ENT not tried. High for CLR.
- **`Elapsed`:** `h:mm`, no seconds (`0:43` after 43 minutes). **CLR on it resets it to `0:00`** (`m31`); the inner
  knob does nothing (`m30`). After the reset it showed `0:01` about 12 s later and `0:02` a minute after that, stepping
  with the clock's minute (`m32`-`m36`): inferred that it counts clock minutes, not whole minutes from the reset
  (medium). Above 9:59 not reached.

## 5. CAL 4

```
| PRESSURE ALT   |     cells 8-19
|Ind:   00100ft  |     `Ind:` 7-10, value 14-18 (five cells, zero padded, `-0100`), `ft` 19-20
|Baro:   29.92"  |     `Baro:` 7-11, value 15-19, `"` 20     (mB: `1023` 15-18, `mB` 19-20)
|Prs    00100ft  |     `Prs` 7-9, value 14-18, `ft` 19-20
```

- **Cursor:** `Leg`, Ind (all five cells 14-18 underlined, not three), Baro (15-19); the knob stops at Baro; Prs is no
  stop (`h02`, `h12`, `h14`, `z05`). High.
- **Ind:** 100 ft per click, whole value, at once, no ENT; negative values allowed with the sign in cell 14 (`-0100`,
  `-1300`, `-9900`); **range -9900 to 99900, wrapping both ways** (-9900 IL gives 99900, 99900 IR gives -9900;
  `h03`-`h11`). CLR and ENT do nothing (`s15`, `s16`). High.
- **Baro:** 0.01" per click, at once (`h13`, `h16`-`h18`). Its range was not walked (only 29.42" to 30.21"). **CAL 4's
  baro is not ALT 1's:** CAL 4 at 30.20" while ALT 1 showed 29.92" (`h19`); the other direction not tried. High.
- **Prs = Ind + the pressure altitude of the baro setting (the ISA formula), rounded to the nearest 100 ft:** Ind 99800
  with 29.93 / 30.13 / 30.18 / 30.20" gave 99800 / 99600 / 99600 / 99500 (ISA: 99792 / 99607 / 99561 / 99543; a linear
  1000 ft per inch fails at 30.18, which it would put at 99500); Ind 4500 at 29.94" `04500`, at 29.42" `05000` (ISA
  4482, 4965). Medium-high.

## 6. CAL 5

```
| DENSITY ALT    |     cells 8-18
|Prs:   05000ft  |     `Prs:` 7-10, value 14-18, `ft` 19-20
|Temp:    -12¤C  |     `Temp:` 7-11, sign cell 16, digits 17-18, `°` 19, `C` 20   (positive: `015`, `099`)
|Den    04400ft  |     `Den` 7-9, value 14-18 zero padded, `ft` 19-20   (negative: `-1800`)
```

- **Prs is CAL 4's result when CAL 4 has been shown:** passing through CAL 4 with the inner knob put CAL 4's Prs into
  CAL 5 (and CAL 6), over a value edited on CAL 5 (`i03`-`i08`, `i12`). **Prs is also its own field:** 100 ft per click,
  at once, the same range -9900 to 99900 with the wrap (`i06`, `i17`); an edit on CAL 5 does not change CAL 4 (`i07`)
  and survives going CAL 5, CAL 6, CAL 5 (`i10`-`i12`). High.
- **Temp:** two stops. The sign cell (16) toggles between `0` (positive; a zero, not a blank or `+`) and `-`
  (`i14`-`i16`); the second stop is the magnitude as one two-digit block (17-18), 1 °C per click, 00 to 99 wrapping both
  ways (`-01`, IL, IL gives `-99`; `i19`-`i22`). Range -99 to +99. At once. The knob stops at the magnitude (`i23`).
  High.
- **Den:** the density altitude from the ISA density, rounded to the nearest 100 ft. Readings (Prs, °C: shown,
  formula): 0, 0: `-1800`, -1838; 5000, 0: `04400`, 4389; 5000, +99: `14300`, 14276; 4000, +15: `04900`, 4924;
  5200, -12: `03100`, 3143. 5000 ft at -99 °C showed **`-1130`** where the formula gives -11346: inferred that -11300
  is cut to five cells (one reading, medium). At Prs 99xxx ft Den showed `65600` whatever the temperature (inferred: the
  trainer caps the atmosphere near 20 km). High for the normal range.

## 7. CAL 6

```
|CAS:     100kt  |     `CAS:` 7-10, value 16-18, `kt` 19-20
|Prs:   04000ft  |     as CAL 5
|Temp:    015¤C  |     as CAL 5
|TAS      107kt  |     `TAS` 7-9, value 16-18, `kt` 19-20
```

- **Prs and Temp are one set with CAL 5, both directions** (Prs 4000 and +15 set on CAL 6 showed on CAL 5;
  `j05`, `j06`; the CAL 5 values showed on CAL 6, `i11`, `j01`). High.
- **CAS:** 000 to 999, 1 kt per click, wraps (000 IL gives 999), at once (`j03`, `j04`). Cursor order CAS, Prs, sign,
  magnitude (`j02`, `j05`). High.
- **TAS is truncated to the whole knot:** (CAS, Prs, °C: shown, formula) 100, 4000, +15: `107`, 107.56; 100, 5000, +99:
  `124`, 124.52; 100, 5200, -12: `104`, 104.70 (the compressible and the incompressible formula agree to 0.1 kt here).
  High. Extremes do not follow the standard formula: 999 kt at 5000 ft +99 °C gave `980` (formula 1206), and 100 kt at
  99200 or 99500 ft gave `396` (inferred: the trainer's atmosphere cap); the record of 2026-10-17 has the dashes `---kt`
  above 999.

## 8. CAL 7

```
|TAS:     107kt  |     `TAS:` 7-10, value 16-18, `kt` 19-20
|Hdg:      000¤  |     `Hdg:` 7-10, value 17-19, `°` 20
|Headwind 107kt  |     `Headwind` / `Tailwind` 7-14, value 16-18, `kt` 19-20
|355¤True 107kt  |     direction 7-9 zero padded, `°` 10, `True` 11-14, speed 16-18 zero padded, `kt` 19-20
```

- **TAS is CAL 7's own value, set from CAL 6's TAS whenever CAL 6 is shown:** CAL 6 at 107, CAL 7 showed 107 (`k01`);
  CAL 7 edited to 110 did not change CAL 6 (`k04`), and showing CAL 6 again put 107 back on CAL 7 (`k05`); reached
  through CAL 8 instead, CAL 7 kept its 110 (`k06`, `k07`). Not taken from CAL 6 unless CAL 6 was shown. High.
- **Hdg** is magnetic: `000°` gave the wind line in true with the variation applied (`355°True` with TAS 107 at GS 0,
  `005°True` with Hdg 010, `015°True` with Hdg 020). The block wraps 359/000 (T14, 2026-10-08). High.
- **`Headwind` / `Tailwind` is GS minus TAS, not the component along the heading:** GS 0, TAS 107: `Headwind 107kt`;
  GS 119, TAS 104: `Tailwind 015kt` while the track was 23° off the heading (a component would be about 5 kt), and it
  stayed 15 while the wind line changed during a turn (`k01`, `t07`, `t11`). All zero showed `Tailwind 000kt` (found).
  Medium-high.
- **Wind line:** true direction and speed from the triangle of the true heading and the TAS against the GPS track and
  GS: Hdg 020 (015 true), TAS 104, track 043 magnetic (038 true), GS 119 gave `277°True 046kt`, computed 278° / 47 kt
  (`t10`-`t12`). With GS 0 the wind is the TAS blowing onto the nose (`355°True 107kt`); with TAS 0 and GS 0
  `000°True 000kt`. High.
- **It updates live while flying:** three shots 3 s apart in a turn: `232°True 018kt`, `238° 020`, `242° 021` (`t07`).
  High. Without a fix: not observable (the trainer simulates no satellites).

## 9. CAL 8

```
|GRB             |     waypoint 7-11
|21 JUN 00  GDT  |     date 7-15, zone 18-20
|SUNRISE   0807  |     `SUNRISE` 7-13, hhmm 17-20
|SUNSET    2341  |     `SUNSET` 7-12, hhmm 17-20
```

- **Cursor order:** `Leg`, waypoint (7-11), date (the whole 7-15 underlined), zone (18-20); the knob stops at the zone
  (`l01`, `l02-or1`..`or4`, `z06`). High.
- **Waypoint:** ident entry with the approval page (VOR 1), after which the cursor moves to the date (`r11`-`r14`). With
  nothing entered it shows the destination or active waypoint (GRB with FPL 0 OBK GRB; `02OBK` with only the Direct
  To).
- **The date needs ENT:** the first inner click opens an entry `01 ___ __` with the day as one two-digit block in reverse
  (7-8, first click 01) and the Ent prompt; the outer knob goes to the month (10-12, first click `JAN`) and then to the
  year digit by digit (14 and 15, first click 0 each). The sunrise and sunset stay unchanged until ENT; ENT applies them
  and moves the cursor to the zone (`l03`-`l08`). High. **The year 26 entered became `00`** (`l08`): the trainer's year
  2000 defect, seen also on 2026-10-17. GRB on 21 JUN (00): `1007` / `0141` UTC.
- **The zone is CAL 8's own:** UTC, `GST`, `GDT`, at once, shifting both times by the offset (`l09`, `l10`); SET 2 and
  CAL 3 stayed UTC (`m01`, `m03`). High. The same zone list as CAL 3.
- `Never`: not tried (the demo database has nothing far enough north; recorded 2026-11-26).

## 10. Units (SET 8 to `mB` / `m` / `km-kph`, later `hP`)

```
CAL 1:  | 260km ESA 1070m|     140.26 NM; ESA 3500 ft as 1070 m (10 m steps); `km` 11-12, `m` 22
        | 039¤¤ ETE 6:40 |     GS 21 kt as 039 kph (kph glyph pair 11-12)
CAL 2:  |039¤¤ To>GRB    |     Fuel Req 6654
CAL 4:  |Ind:   30420m   |     value 14-18, `m` 19
        |Baro:   1023mB  |     value 15-18, `mB` 19-20
        |Prs    30340m   |
CAL 5:  |Den    19990m   |
CAL 6/7:  CAS `185` kph, TAS `733` kph   (kph glyph pair 19-20)
```

(`n03`-`n13`, `n16`). Readings:
- **The GS is converted to a whole kph and the page computes from it:** 21 kt showed `039`, and the ETE became `6:40`
  (259.8 km at 39 kph) where it is `6:41` in nm-kt; Fuel Req `6654` (the same 6.66 h x 999). Back in nm-kt it showed
  `021kt` and `6:41` again (`n18`). Medium-high.
- **CAL 4 in metres:** Ind steps 10 m per click (`n06`, `n07`); the baro 1 mB per click. Prs moved in steps of about
  30 m (100 ft): Ind 30410, 30420 and 30430 m at 1023 mB all gave `30340m`, 30440 m gave `30370m` (`n09`-`n13`):
  inferred that Prs is still computed in feet to 100 ft and converted (the factor fits 3.28 ft/m better than 3.2808);
  one reading (1024 mB: `30360m`) does not fit. Low.
- Distances `260km` (rounded), ESA in metres rounded to 10 m (`1070m`), CAS 100 kt as `185` kph. The unit change
  converted the stored values: back in inches the baro set as 1023 mB showed `30.21"` (`n19`).
- SET 8 restored to `"` / `ft` / `nm-kt` exactly as found (`n17`). **But the relaunch afterwards came back with the baro
  unit `hP` and CAL 4 mangled** (section 11); restored again (`s10`).

## 11. What a relaunch keeps

Three relaunches (window X, then Kln89.exe; the start-up pages each confirmed by ENT). The first run set every value
below; its CAL 4 to 7 readings were spoiled (see the notes), so a second run repeated them with the units untouched.

| Entry | Set before | After the relaunch | Verdict |
|---|---|---|---|
| CAL page shown | CAL 7 (both runs) | the group opened on CAL 1 (`s01`, `r33`) | reset to CAL 1 (high) |
| CAL 1 `Wpt`/`Fpl` | Fpl (run 1), Wpt (run 2) | Fpl / Wpt (`s01`, `r33`) | kept (high) |
| CAL 1 plan number | 2 | 2 (`s01`) | kept (high) |
| CAL 1 Fr | `P.Pos` over OBK (run 1), OBK (run 2) | `P.Pos`, and CLR on it gave OBK back (`s03`, `s04`); OBK (`r33`) | kept, with the ident behind P.Pos (high) |
| CAL 1 To | GRB | GRB | kept (high) |
| CAL 1/2 GS | 021, then 022 | 021, 022 | kept (high) |
| CAL 2 FF, Res | 999, 007 | 999, 007 (`s02-cal2`) | kept (high) |
| CAL 3 alarm | 1731 (in 2:02) | `----` / `-:--` (`s02-cal3`) | reset (high, one run) |
| CAL 3 elapsed | 0:05 | 0:01 | restarted (high) |
| CAL 3 zone | UTC (system) | UTC | the system zone, not changed |
| CAL 4 Ind, Baro | run 2: 4500 ft, 29.42" | 04500, 29.42" (`r34-cal4`) | kept (high, run 2) |
| CAL 5/6 Prs | run 2: 5200 on CAL 5 (CAL 4's Prs 5000) | 5200 on CAL 6 and CAL 5, read before CAL 4 was shown (`r34-cal6`, `r34-cal5`) | kept as its own value (high) |
| CAL 5/6 Temp | +15 (run 1), -12 (run 2) | `014` (run 1), `-12` (run 2) | kept; run 1 came back one degree lower (low; an inferred °F round trip) |
| CAL 6 CAS | 100 | 100 (both runs) | kept (high) |
| CAL 7 TAS | run 2: 109 (CAL 6's TAS 104) | 109, read before CAL 6 was shown (`r34-cal7`) | kept as its own value (high) |
| CAL 7 Hdg | 010, then 020 | 010, 020 | kept (high) |
| CAL 8 waypoint | OBK (run 1) | GRB, the destination (`s02-cal8`) | reset (high, one run) |
| CAL 8 date | 21 JUN 00 | today, `09 DEC 26` | reset (high, one run) |
| CAL 8 zone | GDT | UTC | reset (high, one run) |

Notes:
- **Run 1, CAL 4:** after my unit excursion (SET 8 metric, then back to inches and feet before the close), CAL 4 came
  back as `Ind: 30410ft` (the last metric value I had typed, with the ft label) and `Baro: 1013hP`, and SET 8 itself
  came back with the baro unit `hP` although it had shown `"` at the close. Ind then jumped erratically per click (30410,
  19430, 84500, 84400; `s05`, `s13`, `s14`). Taken as a trainer defect in saving values with their units; it spoils run
  1 for CAL 4. Run 2, with the units left alone, kept Ind and Baro cleanly.
- **Run 1, CAL 5 and CAL 7:** CAL 4 and CAL 6 were shown before CAL 5 and CAL 7 were read, so their push hid whether the
  own values were kept. Run 2 read CAL 7 and CAL 6 first (CAL 1, IL to CAL 8, CAL 7, CAL 6, CAL 5, CAL 4).
- Not CAL, seen on the way: **SET 9 `Alert` came back OFF at every start** (found ON, set ON again twice; `r36`,
  `y06`); the SET 1 heading came back `5°` instead of 318 (run 3; `y04`); the position, FPL 0 and the numbered plans were
  kept; the Direct To was dropped and the plan leg re-activated (known). A `*User Data Lost` message was read after run
  2 (`v07`), although every plan and CAL value had survived; run 3 raised no message. Which start raised it is not
  known. The trainer's FOB page showed `0008` at the first relaunch.
- The trainer does not model the time off (2026-10-24); "kept" may come from its data file, but the resets (alarm,
  CAL 8 entries, page) were deliberate.

## 12. Not seen

- CAL 4 baro range and wrap (only 29.42-30.21" walked); CAL 4 baro set on ALT 1 and read on CAL 4.
- A plan of three or more waypoints on CAL 1 (sum of legs inferred); an off-plan Direct To with Fpl 0.
- ETE and Fuel Req exact edges (9:59, 9999); distances of 10000 NM and more.
- The alarm sound; ENT on the alarm fields; `Elapsed` above 9:59.
- `Never` on CAL 8; ESA in the other direction of a trip.
- The CAL pages without a fix.
- `Leg` as a stop was checked on CAL 1, CAL 3, CAL 4 and CAL 8 (OL from the first field reaches it); the other pages
  were not checked.

## 13. Left behind

The trainer running maximized on NAV 4, cursor off, Leg, Direct To `02OBK` active, FPL 0, FPL 1 and FPL 2 empty again
(I had built FPL 1 OBK GRB and FPL 2 OBK, both deleted), SET 1 N 0°00.00' E 0°00.00' GS 0, SET 2 UTC, SET 8 `"` / `ft`
/ `nm-kt`, SET 9 ON ±200 ft volume 00, SET 10 OFF (turned on by a stray click and set back), NAV 1 line 2 on
`CDI Scale`, no message pending. CAL 2 to CAL 7 back at their zero values (FF, Res, Ind, Baro 29.92", Prs, Temp, CAS,
TAS, Hdg), CAL 1 Wpt, GS 000. Different from the found state:
- **The knob is pushed in** (found pulled on NAV 4's scan); left pushed on purpose, since a pulled knob cost an earlier
  session 15 minutes.
- **CAL 1 Fr and To hold `OBK`** (found empty): an ident field cannot be emptied (CLR gives `P.Pos`).
- **SET 1 heading 5°** (found 318°; the third relaunch reset it).
- The trainer was relaunched three times; the folder now shows a `user` data file beside `userBak` and `user.dat.bak`.