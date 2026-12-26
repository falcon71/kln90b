# Turns onto and off DME arcs in the KLN 89 trainer (issue #605)

The record entry is the first 2026-12-26 block of [../../kln89-trainer-record.md](../../kln89-trainer-record.md). Section 1.1's
closed form was checked by a second calculation, and one flight was repeated, both with the same numbers.

Date: 2026-12-26. Trainer: the native KLN89.EXE, hidden instances, modified data bases passed as copies.
"Read" means read in the program (addresses are in KLN89.EXE, base 0x400000). "Observed" means flown. Internal values
(XTK, radius, lead) come from the program's memory, screen values from its text buffer.

## Setup

- Procedures: STARs of KAUW built into a copy of the data base, all with arcs around AUW: a fix, the arc's start fix, the
  arc's end fix, a fix, KAUW. Unless noted: radius 10 NM, start radial 200 magnetic, sweep 60 degrees, straight legs of 12 NM.
    - `R1`: right arcs. Turn onto/off the arc: RA1 +90/+90, RB2 -90/-90, RC3 +30/-30, RD4 -30/+30, RE5 +60/-60,
      RF6 -60/+60, RG7 +120/-120, RH8 -120/+120 (plus = right).
    - `L1`: the same turns with left arcs, LA1 to LH8.
    - `S1`: SA1 and SB2 arc of 20 degrees; SC3 next leg 2 NM; SD4 inbound leg 1 NM; SE5 radius 7 NM, 130 degrees;
      SF6 130 degrees; SG7 170/170; SH8 178/178.
    - `T1`: TA1 140/140, TB2 150/150, TC3 160/-160, TD4 -150/-150, TE5 -170/-170, TF6 next leg 1 NM, TG7 inbound leg
      3 NM (its run did not start on the leg and gives nothing), TH8 arc of 8 degrees.
    - `D1`: DA1 and DB2, which begin with the arc's start fix (no fix in front of it), for the Direct To.
- The take-home aircraft was put on the leg before the arc by writing its position, track and speed into memory, then
  flew by itself; the unit's own autopilot steers it, with at most 25 degrees of bank. SET 4 turn anticipation enabled unless
  noted. State logged every 0.25 s of the unit's time.
- True courses. 4.3 degrees more gives the DTK on the screen (magnetic at the position).

Notation: r = DME distance of the arc, d = the inside offset, F = the arc's start or end fix, T = turn angle at F
(always positive below), v = ground speed.

## 1. The rule

### 1.1 Construction, the same at both ends of the arc

Read at 0x41AF0C (onto) and 0x41AFD6 (off), with 0x41AEAC, 0x41AC24, 0x41AD9E.

1. `d = min(0.2 * arc length, 2.0 NM)`, arc length = r * sweep of **this arc**. The length of the straight leg does not
   enter, nor does the ground speed.
2. Go d from F along the bisector to the inside of the turn, then radially onto the arc: the tangent point **P** on the arc.
3. **X** = intersection of the arc's tangent at P with the straight leg (or its extension). The program moves its
   waypoint from F to X. The position on the unit's pages is still F.
4. The turn is the circle that touches the straight leg and the tangent at P, both at the same distance L from X, so
   it touches the arc exactly at P. Radius R.

Closed form (derived by me from the steps above; checked against the program's values in the table). "Same" = the turn
goes in the arc's direction (onto a right arc by a right turn), "opposite" = against it.

    alpha = atan( d*sin(T/2) / (r - d*cos(T/2)) )      same       (opposite: r + d*cos(T/2))
    T'    = T + alpha                                   same       (opposite: T - alpha)
    L     = r*sin(alpha) - r*(1-cos(alpha))/tan(T')     same       (opposite: plus)
    R     = L / tan(T'/2)

The half angle T'/2 is held to at most 85 degrees when L is computed from R (read near 0x4197BC, seen in TC3). So L is at
most 11.43 * R; this shortens L only where T' exceeds 170 degrees, i.e. at T of about 158 degrees "same" for r = 10.

- Onto: the turn starts L before X on the straight leg and ends at P on the arc.
- Off: the turn starts at P on the arc and ends L after X on the straight leg.
- For r = 10 NM, d = 2 NM (R, L, and how far X is from F):

| T | same: R / L / X-F | opposite: R / L / X-F |
|---|---|---|
| 30 | 2.01 / 0.61 / 0.04 | 1.84 / 0.45 / 0.02 |
| 60 | 1.77 / 1.17 / 0.08 | 1.68 / 0.87 / 0.04 |
| 90 | 1.40 / 1.65 / 0.13 | 1.40 / 1.24 / 0.08 |
| 120 | 0.94 / 2.05 / 0.24 | 1.04 / 1.51 / 0.13 |
| 150 | 0.42 / 2.60 / 0.63 | 0.59 / 1.61 / 0.25 |

  In a turn onto the arc X lies beyond F for "same" and before F for "opposite", so for T = 90 the turn starts 1.51 NM
  (same) or 1.32 NM (opposite) before F. For a turn off the arc P is 1.63 or 1.23 NM in a straight line from F.

### 1.2 When there is no anticipation

Read at 0x41EBCC, overrides at 0x41EDE9 to 0x41EE10. L is used only if all of these hold, otherwise L = 0:

- turn anticipation enabled in SET 4, Leg mode;
- ground speed above 50 kt (observed: normal at 52 kt, L = 0 at 45 kt);
- the unit is "on course" (section 5);
- the waypoint has no "no anticipation" mark (section 7). Too sharp a turn sets the mark too: more than 175 degrees (0x419664,
  cosine below -0.996195), checked with the original courses **and again with the rebuilt ones, T'**. The mark stays once set.
  Observed: "same" with T = 170 has T' = 181 and gets no turn (SG7), "same" with T = 160 (T' = 171) and "opposite" with T = 170
  (T' = 159) do anticipate (TC3, TE5). For r = 10, d = 2 the limit is so about T = 164 for "same" and 175 for "opposite".

With L = 0 the radius stays R and X stays X; the active waypoint changes at the bisector through X.

**No cap by leg lengths** for a turn onto or off an arc: with an inbound leg of 1 NM L stays 1.65 NM and the unit is in the
turn as soon as the leg is active (SD4, observed).

For comparison, straight to straight (read): R = max(19.0986*v, 1.402365e6*v^2) with v in rad/s of the earth, i.e.
3 degrees/s or 25 degrees of bank, the larger radius; L = R*tan(T/2), capped by 60 s of v and by half of the **shorter of the
inbound and the outbound** leg. The settled text names only the inbound leg.

### 1.3 During the turn

Read at 0x41DA4E and 0x41D257, confirmed by all runs of the table.

- XTK is the distance to the circle: center C on the bisector of X, R / cos(T'/2) from X; `|XTK| = |R - distance to C|`.
  The internal desired track is the circle's tangent at the aircraft. I recomputed the XTK from the logged positions and the
  closed form: the largest difference in a turn is 0.002 to 0.05 NM (239 kt gives the larger ones: the position
  is read a moment after the XTK).
- The turn ends when the aircraft passes the perpendicular of the outbound course L behind X, after the bisector was passed.
  For a turn onto the arc that is P. From there the XTK is measured to the arc.
- The active waypoint changes at the bisector through X (0.6 to 0.7 NM from F for T = 90, r = 10).
- The screen (observed): at the start of the turn DTK jumps to the course at the turn's end: for a turn onto the arc
  the arc's tangent **at P**, for a turn off it the next leg's course. It stays there until the turn ends, then the arc's
  DTK runs on. The distance shown is the straight distance to the real fix F, and jumps to the next waypoint at the bisector.
- Before the turn off the arc nothing changes; the arc leg's XTK and DTK are normal up to P. Between P and X the arc leg
  is the tangent (0x41DC04), which matters only without anticipation.

## 2. The waypoint alert

Read in 0x41D257 (set at 0x41D536), observed in all runs.

    alert starts  t = 15 s + bank/3 s  before the start of the turn, along the track at the present ground speed
    bank = atan( v^2 / (R*g) ) in degrees, at most 25

- So 15.7 s at 60 kt, 17 to 19 s at 119 kt, up to 23.3 s at 239 kt. Flown: 15.6, 16.4 to 19.5, 21.3 to 24.2 s. The sharper the
  turn, the smaller R and the longer the alert: with T = 140 to 150 it is 20.3 to 22.6 s at 119 kt too.
- 36 s when anticipation is off in SET 4 (observed 38 s), and, read only, when the XTK is above 4.0 NM (1.0 NM in two approach states).
- The arrow flashes from the start of the alert **until the end of the turn** and then goes steady (observed on the screen
  with slow runs, 90 degree turns onto the arc at 119 and 239 kt, right and left): alert 71.5 s, turn 88.9 s, next waypoint 125 s,
  steady 161.5 s in the 119 kt run. The screen follows the internal state within about 0.3 s.


## 3. Table of runs

R and L: "prog" from the program's memory, "model" from the closed form. "Start" and "end" are along-track distances from X;
the first sample after the event is up to 0.25 s plus one calculation late (about 0.03 NM at 119 kt, 0.1 NM at 239 kt).
"to fix" is the straight distance to F at the start of the turn (flown, model). "xtk err" is the largest difference
between the unit's XTK and the one computed from the position. "alert" is the time in seconds from the start of the
alert to the start of the turn (flown, formula of section 2). Values near 0.3 for "end" belong to the overlap rule (section 6). The run name is
data base, STAR, ground speed.

| run | turn | T | R prog, model | L prog, model | start flown, model (to fix) | end flown, model | xtk err | alert |
|---|---|---|---|---|---|---|---|---|
| R1_RA1_119 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.620  1.646 (to fix  1.49  1.51) | 1.66  1.65 | 0.003 | 17.7  17.8 |
| R1_RA1_119 | off | 90.2 | 1.397  1.395 | 1.647 1.650 | 1.584  1.650 (to fix  1.57  1.63) | 1.67  1.65 | 0.005 | 17.7  17.8 |
| R1_RB2_119 | on | -90.0 | 1.401  1.402 | 1.240 1.239 | 1.188  1.239 (to fix  1.26  1.32) | 1.27  1.24 | 0.002 | 17.7  17.8 |
| R1_RB2_119 | off | -90.0 | 1.402  1.402 | 1.238 1.239 | 1.197  1.239 (to fix  1.19  1.23) | 0.30  1.24 | 0.002 | 17.7  17.8 |
| R1_RC3_119 | on | 29.9 | 2.014  2.015 | 0.608 0.607 | 0.579  0.607 (to fix  0.54  0.57) | 0.63  0.61 | 0.003 | 16.4  16.9 |
| R1_RC3_119 | off | -29.9 | 1.819  1.844 | 0.444 0.450 | 0.401  0.450 (to fix  0.38  0.43) | 0.49  0.45 | 0.003 | 16.6  17.1 |
| R1_RD4_119 | on | -30.1 | 1.844  1.843 | 0.452 0.454 | 0.430  0.454 (to fix  0.45  0.47) | 0.47  0.45 | 0.002 | 16.6  17.1 |
| R1_RD4_119 | off | 30.2 | 2.029  2.013 | 0.616 0.613 | 0.565  0.613 (to fix  0.60  0.64) | 0.67  0.61 | 0.002 | 16.6  17.0 |
| R1_RE5_119 | on | 59.9 | 1.771  1.772 | 1.169 1.168 | 1.141  1.168 (to fix  1.06  1.09) | 1.18  1.17 | 0.003 | 16.7  17.2 |
| R1_RE5_119 | off | -60.0 | 1.672  1.675 | 0.871 0.874 | 0.837  0.874 (to fix  0.81  0.85) | 0.91  0.87 | 0.003 | 16.4  17.3 |
| R1_RF6_119 | on | -60.1 | 1.675  1.675 | 0.875 0.876 | 0.855  0.876 (to fix  0.90  0.92) | 0.90  0.88 | 0.002 | 16.6  17.3 |
| R1_RF6_119 | off | 60.2 | 1.772  1.769 | 1.172 1.173 | 1.145  1.173 (to fix  1.18  1.21) | 1.19  1.17 | 0.003 | 16.7  17.2 |
| R1_RG7_119 | on | 119.9 | 0.936  0.936 | 2.045 2.045 | 2.013  2.045 (to fix  1.78  1.81) | 2.07  2.05 | 0.005 | 18.3  19.1 |
| R1_RG7_119 | off | -120.0 | 1.038  1.036 | 1.510 1.508 | 1.469  1.508 (to fix  1.52  1.56) | 1.53  1.51 | 0.004 | 18.5  18.8 |
| R1_RH8_119 | on | -119.9 | 1.035  1.037 | 1.509 1.508 | 1.449  1.508 (to fix  1.58  1.64) | 1.55  1.51 | 0.002 | 18.5  18.8 |
| R1_RH8_119 | off | 120.2 | 0.933  0.932 | 2.043 2.048 | 1.992  2.048 (to fix  1.84  1.90) | 2.07  2.05 | 0.007 | 19.5  19.2 |
| R1_RA1_239 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.556  1.646 (to fix  1.42  1.51) | 1.67  1.65 | 0.010 | 23.4  23.3 |
| R1_RA1_239 | off | 90.2 | 1.397  1.395 | 1.647 1.650 | 1.583  1.650 (to fix  1.58  1.63) | 1.70  1.65 | 0.007 | 22.4  23.3 |
| R1_RB2_239 | on | -90.0 | 1.401  1.402 | 1.240 1.239 | 1.168  1.239 (to fix  1.24  1.32) | 1.30  1.24 | 0.013 | 22.4  23.3 |
| R1_RB2_239 | off | -90.0 | 1.402  1.402 | 1.238 1.239 | 1.138  1.239 (to fix  1.13  1.23) | 0.32  1.24 | 0.020 | 23.4  23.3 |
| R1_RC3_239 | on | 29.9 | 2.014  2.015 | 0.608 0.607 | 0.479  0.607 (to fix  0.44  0.57) | 0.71  0.61 | 0.008 | 22.4  22.5 |
| R1_RC3_239 | off | -29.9 | 1.819  1.844 | 0.444 0.450 | 0.385  0.450 (to fix  0.37  0.43) | 0.49  0.45 | 0.018 | 22.4  23.1 |
| R1_RD4_239 | on | -30.1 | 1.844  1.843 | 0.452 0.454 | 0.405  0.454 (to fix  0.43  0.47) | 0.54  0.45 | 0.002 | 22.4  23.1 |
| R1_RD4_239 | off | 30.2 | 2.029  2.013 | 0.616 0.613 | 0.562  0.613 (to fix  0.59  0.64) | 0.65  0.61 | 0.004 | 21.3  22.5 |
| R1_RE5_239 | on | 59.9 | 1.771  1.772 | 1.169 1.168 | 1.085  1.168 (to fix  1.01  1.09) | 1.26  1.17 | 0.008 | 22.6  23.3 |
| R1_RE5_239 | off | -60.0 | 1.672  1.675 | 0.871 0.874 | 0.814  0.874 (to fix  0.79  0.85) | 0.89  0.87 | 0.020 | 22.4  23.3 |
| R1_RF6_239 | on | -60.1 | 1.675  1.675 | 0.875 0.876 | 0.793  0.876 (to fix  0.84  0.92) | 0.91  0.88 | 0.002 | 23.4  23.3 |
| R1_RF6_239 | off | 60.2 | 1.772  1.769 | 1.172 1.173 | 1.140  1.173 (to fix  1.17  1.21) | 1.17  1.17 | 0.003 | 22.4  23.3 |
| R1_RG7_239 | on | 119.9 | 0.936  0.936 | 2.045 2.045 | 1.943  2.045 (to fix  1.71  1.81) | 2.08  2.05 | 0.017 | 23.4  23.3 |
| R1_RG7_239 | off | -120.0 | 1.038  1.036 | 1.510 1.508 | 1.451  1.508 (to fix  1.53  1.56) | 1.54  1.51 | 0.014 | 22.4  23.3 |
| R1_RH8_239 | on | -119.9 | 1.035  1.037 | 1.509 1.508 | 1.487  1.508 (to fix  1.62  1.64) | 1.56  1.51 | 0.028 | 22.4  23.3 |
| R1_RH8_239 | off | 120.2 | 0.933  0.932 | 2.043 2.048 | 1.918  2.048 (to fix  1.76  1.90) | 2.14  2.05 | 0.042 | 23.4  23.3 |
| R1_RA1_60 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.622  1.646 (to fix  1.49  1.51) | 1.66  1.65 | 0.004 | 15.6  15.7 |
| R1_RA1_60 | off | 90.2 | 1.397  1.395 | 1.647 1.650 | 1.616  1.650 (to fix  1.60  1.63) | 1.66  1.65 | 0.003 | 15.7  15.7 |
| R1_RB2_60 | on | -90.0 | 1.401  1.402 | 1.240 1.239 | 1.218  1.239 (to fix  1.29  1.32) | 1.24  1.24 | 0.002 | 15.6  15.7 |
| R1_RB2_60 | off | -90.0 | 1.402  1.402 | 1.238 1.239 | 1.214  1.239 (to fix  1.21  1.23) | 0.31  1.24 | 0.002 | 15.6  15.7 |
| R1_RB2_52 | on | -90.0 | 1.401  1.402 | 1.240 1.239 | 1.226  1.239 (to fix  1.30  1.32) | 1.25  1.24 | 0.002 | 15.6  15.5 |
| R1_RB2_52 | off | -90.0 | 1.402  1.402 | 1.238 1.239 | 1.226  1.239 (to fix  1.22  1.23) | 0.30  1.24 | 0.002 | 14.6  15.5 |
| L1_LA1_119 | on | 90.0 | 1.403  1.402 | 1.239 1.239 | 1.238  1.239 (to fix  1.31  1.32) | 1.23  1.24 | 0.003 | 16.4  17.8 |
| L1_LA1_119 | off | 90.0 | 1.403  1.402 | 1.239 1.239 | 1.202  1.239 (to fix  1.19  1.23) | 1.27  1.24 | 0.004 | 16.7  17.8 |
| L1_LA1_239 | on | 90.0 | 1.403  1.402 | 1.239 1.239 | 1.168  1.239 (to fix  1.24  1.32) | 1.31  1.24 | 0.011 | 22.4  23.3 |
| L1_LA1_239 | off | 90.0 | 1.403  1.402 | 1.239 1.239 | 1.139  1.239 (to fix  1.13  1.23) | 1.31  1.24 | 0.014 | 23.4  23.3 |
| L1_LB2_119 | on | -90.1 | 1.398  1.397 | 1.647 1.648 | 1.614  1.648 (to fix  1.48  1.51) | 1.69  1.65 | 0.005 | 16.6  17.8 |
| L1_LB2_119 | off | -90.1 | 1.397  1.396 | 1.649 1.649 | 1.622  1.649 (to fix  1.60  1.63) | 1.68  1.65 | 0.007 | 16.7  17.8 |
| L1_LB2_239 | on | -90.1 | 1.398  1.397 | 1.647 1.648 | 1.609  1.648 (to fix  1.47  1.51) | 1.72  1.65 | 0.012 | 22.4  23.3 |
| L1_LB2_239 | off | -90.1 | 1.397  1.396 | 1.649 1.649 | 1.572  1.649 (to fix  1.57  1.63) | 1.66  1.65 | 0.010 | 22.6  23.3 |
| L1_LC3_119 | on | 30.1 | 1.844  1.844 | 0.451 0.453 | 0.411  0.453 (to fix  0.43  0.47) | 0.48  0.45 | 0.002 | 16.6  17.1 |
| L1_LC3_119 | off | -30.1 | 1.996  2.014 | 0.605 0.611 | 0.571  0.611 (to fix  0.60  0.64) | 0.64  0.61 | 0.005 | 16.7  17.0 |
| L1_LC3_239 | on | 30.1 | 1.844  1.844 | 0.451 0.453 | 0.366  0.453 (to fix  0.39  0.47) | 0.49  0.45 | 0.003 | 23.7  23.1 |
| L1_LC3_239 | off | -30.1 | 1.996  2.014 | 0.605 0.611 | 0.511  0.611 (to fix  0.54  0.64) | 0.70  0.61 | 0.014 | 22.4  22.5 |
| L1_LD4_119 | on | -30.0 | 2.014  2.014 | 0.610 0.610 | 0.583  0.610 (to fix  0.55  0.57) | 0.62  0.61 | 0.003 | 16.6  17.0 |
| L1_LD4_119 | off | 30.0 | 1.872  1.844 | 0.457 0.452 | 0.401  0.452 (to fix  0.38  0.43) | 0.51  0.45 | 0.005 | 17.4  17.1 |
| L1_LD4_239 | on | -30.0 | 2.014  2.014 | 0.610 0.610 | 0.554  0.610 (to fix  0.52  0.57) | 0.65  0.61 | 0.004 | 21.6  22.5 |
| L1_LD4_239 | off | 30.0 | 1.872  1.844 | 0.457 0.452 | 0.382  0.452 (to fix  0.36  0.43) | 0.48  0.45 | 0.004 | 22.4  23.1 |
| L1_LE5_119 | on | 60.1 | 1.676  1.675 | 0.874 0.875 | 0.848  0.875 (to fix  0.89  0.92) | 0.89  0.88 | 0.003 | 16.6  17.3 |
| L1_LE5_119 | off | -60.1 | 1.768  1.770 | 1.169 1.172 | 1.129  1.172 (to fix  1.16  1.20) | 1.19  1.17 | 0.007 | 16.6  17.2 |
| L1_LE5_239 | on | 60.1 | 1.676  1.675 | 0.874 0.875 | 0.825  0.875 (to fix  0.87  0.92) | 0.93  0.88 | 0.009 | 22.4  23.3 |
| L1_LE5_239 | off | -60.1 | 1.768  1.770 | 1.169 1.172 | 1.102  1.172 (to fix  1.13  1.20) | 1.25  1.17 | 0.020 | 22.4  23.3 |
| L1_LF6_119 | on | -60.1 | 1.770  1.770 | 1.170 1.171 | 1.126  1.171 (to fix  1.05  1.09) | 1.19  1.17 | 0.004 | 16.6  17.2 |
| L1_LF6_119 | off | 60.1 | 1.681  1.675 | 0.876 0.875 | 0.827  0.875 (to fix  0.80  0.85) | 0.90  0.88 | 0.004 | 17.7  17.3 |
| L1_LF6_239 | on | -60.1 | 1.770  1.770 | 1.170 1.171 | 1.134  1.171 (to fix  1.06  1.09) | 1.23  1.17 | 0.005 | 22.4  23.3 |
| L1_LF6_239 | off | 60.1 | 1.681  1.675 | 0.876 0.875 | 0.780  0.875 (to fix  0.76  0.85) | 0.94  0.88 | 0.003 | 23.7  23.3 |
| L1_LG7_119 | on | 119.9 | 1.036  1.037 | 1.509 1.508 | 1.447  1.508 (to fix  1.58  1.64) | 1.55  1.51 | 0.004 | 18.5  18.8 |
| L1_LG7_119 | off | -120.1 | 0.935  0.933 | 2.050 2.048 | 2.014  2.048 (to fix  1.87  1.90) | 2.07  2.05 | 0.010 | 18.5  19.2 |
| L1_LG7_239 | on | 119.9 | 1.036  1.037 | 1.509 1.508 | 1.461  1.508 (to fix  1.59  1.64) | 1.55  1.51 | 0.011 | 22.4  23.3 |
| L1_LG7_239 | off | -120.1 | 0.935  0.933 | 2.050 2.048 | 1.970  2.048 (to fix  1.81  1.90) | 2.07  2.05 | 0.019 | 23.4  23.3 |
| L1_LH8_119 | on | -120.1 | 0.934  0.933 | 2.046 2.047 | 1.995  2.047 (to fix  1.76  1.81) | 2.07  2.05 | 0.007 | 18.5  19.2 |
| L1_LH8_119 | off | 119.9 | 1.036  1.037 | 1.507 1.508 | 1.467  1.508 (to fix  1.52  1.56) | 1.53  1.51 | 0.004 | 18.5  18.8 |
| L1_LH8_239 | on | -120.1 | 0.934  0.933 | 2.046 2.047 | 1.999  2.047 (to fix  1.76  1.81) | 2.05  2.05 | 0.042 | 22.4  23.3 |
| L1_LH8_239 | off | 119.9 | 1.036  1.037 | 1.507 1.508 | 1.414  1.508 (to fix  1.49  1.56) | 1.56  1.51 | 0.041 | 22.4  23.3 |
| S1_SA1_119 | on | 89.9 | 0.485  0.493 | 0.510 0.519 | 0.483  0.519 (to fix  0.47  0.51) | 0.51  0.52 | 0.005 | 22.4  22.6 |
| S1_SA1_119 | off | 90.1 | 0.485  0.492 | 0.511 0.520 | 0.452  0.520 (to fix  0.45  0.52) | 0.50  0.52 | 0.021 | 23.4  22.6 |
| S1_SA1_239 | on | 89.9 | 0.485  0.493 | 0.510 0.519 | 0.422  0.519 (to fix  0.41  0.51) | 0.54  0.52 | 0.009 | 23.4  23.3 |
| S1_SA1_239 | off | 90.1 | 0.485  0.492 | 0.511 0.520 | 0.465  0.520 (to fix  1.35  0.52) | 0.51  0.52 | 0.005 | 23.4  23.3 |
| S1_SB2_119 | on | -90.0 | 0.485  0.493 | 0.463 0.470 | 0.409  0.470 (to fix  0.42  0.48) | 0.48  0.47 | 0.006 | 22.4  22.6 |
| S1_SB2_119 | off | -90.0 | 0.485  0.493 | 0.463 0.470 | 0.409  0.470 (to fix  0.41  0.47) | 0.51  0.47 | 0.010 | 22.4  22.6 |
| S1_SB2_239 | on | -90.0 | 0.485  0.493 | 0.463 0.470 | 0.405  0.470 (to fix  0.42  0.48) | 0.47  0.47 | 0.014 | 22.4  23.3 |
| S1_SB2_239 | off | -90.0 | 0.485  0.493 | 0.463 0.470 | 0.403  0.470 (to fix  1.17  0.47) | 0.48  0.47 | 0.008 | 22.4  23.3 |
| S1_SC3_119 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.584  1.646 (to fix  1.45  1.51) | 1.69  1.65 | 0.004 | 18.5  17.8 |
| S1_SC3_119 | off | 90.1 | 1.398  1.397 | 1.646 1.649 | 1.590  1.649 (to fix  1.57  1.63) | 1.67  1.65 | 0.005 | 17.7  17.8 |
| S1_SC3_239 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.589  1.646 (to fix  1.45  1.51) | 1.65  1.65 | 0.003 | 22.6  23.3 |
| S1_SC3_239 | off | 90.1 | 1.398  1.397 | 1.646 1.649 | 1.535  1.649 (to fix  1.53  1.63) | 1.71  1.65 | 0.021 | 24.2  23.3 |
| S1_SD4_119 | on | 90.0 | 1.398  1.399 | 1.647 1.647 | 1.025  1.647 (to fix  0.89  1.51) | 1.68  1.65 | 0.014 | -1.0  17.8 |
| S1_SD4_119 | off | 90.2 | 1.397  1.395 | 1.647 1.650 | 1.614  1.650 (to fix  1.60  1.63) | 1.66  1.65 | 0.004 | 17.7  17.8 |
| S1_SD4_239 | on | 90.0 | 1.398  1.399 | 1.647 1.647 | 1.018  1.647 (to fix  0.88  1.51) | 1.73  1.65 | 0.031 | 0.5  23.3 |
| S1_SD4_239 | off | 90.2 | 1.397  1.395 | 1.647 1.650 | 1.571  1.650 (to fix  1.58  1.63) | 1.70  1.65 | 0.010 | 22.4  23.3 |
| S1_SE5_119 | on | 89.9 | 1.380  1.380 | 1.771 1.771 | 1.723  1.771 (to fix  1.50  1.55) | 1.78  1.77 | 0.003 | 17.7  17.8 |
| S1_SE5_119 | off | -90.0 | 1.390  1.391 | 1.175 1.177 | 1.125  1.177 (to fix  1.11  1.16) | 1.19  1.18 | 0.011 | 17.4  17.8 |
| S1_SE5_239 | on | 89.9 | 1.380  1.380 | 1.771 1.771 | 1.708  1.771 (to fix  1.49  1.55) | 1.78  1.77 | 0.003 | 23.4  23.3 |
| S1_SE5_239 | off | -90.0 | 1.390  1.391 | 1.175 1.177 | 1.095  1.177 (to fix  1.08  1.16) | 1.20  1.18 | 0.029 | 22.4  23.3 |
| S1_SF6_119 | on | 59.9 | 1.771  1.772 | 1.169 1.168 | 1.108  1.168 (to fix  1.03  1.09) | 1.21  1.17 | 0.003 | 17.4  17.2 |
| S1_SF6_239 | on | 59.9 | 1.771  1.772 | 1.169 1.168 | 1.098  1.168 (to fix  1.02  1.09) | 1.25  1.17 | 0.006 | 22.6  23.3 |
| T1_TA1_119 | on | 140.0 | 0.597  0.597 | 2.338 2.339 | 2.296  2.339 (to fix  1.88  1.93) | 2.38  2.34 | 0.007 | 20.5  21.4 |
| T1_TA1_119 | off | 140.2 | 0.594  0.593 | 2.334 2.344 | 2.310  2.344 (to fix  1.96  1.99) | 2.38  2.34 | 0.010 | 20.3  21.4 |
| T1_TB2_119 | on | 150.0 | 0.424  0.423 | 2.595 2.597 | 2.549  2.597 (to fix  1.92  1.96) | 2.61  2.60 | 0.010 | 22.4  23.3 |
| T1_TB2_119 | off | 150.2 | 0.420  0.419 | 2.589 2.606 | 2.573  2.606 (to fix  1.98  2.01) | 2.62  2.61 | 0.011 | 22.6  23.3 |
| T1_TB2_239 | on | 150.0 | 0.424  0.423 | 2.595 2.597 | 2.526  2.597 (to fix  1.89  1.96) | 2.65  2.60 | 0.025 | 22.4  23.3 |
| T1_TB2_239 | off | 150.2 | 0.420  0.419 | 2.589 2.606 | 2.522  2.606 (to fix  1.97  2.01) | 2.62  2.61 | 0.011 | 22.6  23.3 |
| T1_TC3_119 | on | 160.0 | 0.250  0.249 | 2.853 3.354 | 2.838  3.354 (to fix  1.47  1.98) | 2.88  3.35 | 0.494 | 22.7  23.3 |
| T1_TC3_119 | off | -159.9 | 0.436  0.435 | 1.580 1.575 | 1.528  1.575 (to fix  1.83  1.88) | 1.61  1.57 | 0.017 | 22.6  23.3 |
| T1_TD4_119 | on | -149.9 | 0.593  0.595 | 1.614 1.613 | 1.569  1.613 (to fix  1.82  1.87) | 1.63  1.61 | 0.002 | 21.3  21.4 |
| T1_TD4_119 | off | -149.9 | 0.596  0.595 | 1.618 1.613 | 1.594  1.613 (to fix  1.79  1.81) | 1.64  1.61 | 0.002 | 20.5  21.4 |
| T1_TE5_119 | on | -170.0 | 0.266  0.268 | 1.437 1.439 | 1.400  1.439 (to fix  1.92  1.96) | 1.47  1.44 | 0.015 | 22.4  23.3 |
| T1_TE5_119 | off | -169.8 | 0.270  0.270 | 1.448 1.442 | 1.410  1.442 (to fix  1.90  1.93) | 1.47  1.44 | 0.015 | 22.4  23.3 |
| T1_TF6_119 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.607  1.646 (to fix  1.47  1.51) | 1.67  1.65 | 0.003 | 17.7  17.8 |
| T1_TF6_119 | off | 90.1 | 1.397  1.397 | 1.647 1.648 | 1.614  1.648 (to fix  1.60  1.63) | 0.77  1.65 | 0.005 | 16.6  17.8 |
| T1_TF6_239 | on | 89.9 | 1.399  1.399 | 1.646 1.646 | 1.569  1.646 (to fix  1.43  1.51) | 1.67  1.65 | 0.003 | 23.4  23.3 |
| T1_TF6_239 | off | 90.1 | 1.397  1.397 | 1.647 1.648 | 1.569  1.648 (to fix  1.57  1.63) | 0.80  1.65 | 0.019 | 23.1  23.3 |
| T1_TH8_119 | on | 89.9 | 0.189  0.198 | 0.192 0.201 | 0.171  0.201 (to fix  0.17  0.20) | 0.22  0.20 | 0.011 | 22.4  23.3 |
| T1_TH8_119 | off | 90.1 | 0.189  0.197 | 0.193 0.202 | 0.172  0.202 (to fix  0.45  0.20) | 0.21  0.20 | 0.007 | 22.4  23.3 |

TC3 at the arc's start: the closed form lacks the 85 degree limit of 1.1, hence its 3.35 against 2.85 and the large "xtk err".
In SD4 the unit was already inside the turn when the leg became active. SG7 and SH8 have no anticipated turn (more than
175 degrees, section 1.2). SF6 has no turn off the arc because of the overlap rule (section 6): the program's lead for the
sharp turn behind it is longer than the whole next leg, so the unit goes to the next leg where the turn would have started.

## 4. An approach or STAR that begins with the arc's start fix

- With **nothing in front** of the start fix the program takes the inbound course equal to the outbound course: no turn at the
  start of the arc, X = F, no lead. Read; seen in the program's records for the demo approach that begins with a
  computed entry on an arc (radius onto the arc 0, normal radius off it 1.41 NM).
- **Direct To the start fix** (observed, STARs that begin with the arc, 8 NM out, on a course giving T = 90): the present position
  becomes the waypoint in front, and the turn onto the arc is **the same as from a flight plan leg**: R 1.40 and L 1.65 NM right turn at 119 kt,
  R 1.40 and L 1.24 NM left turn at 239 kt. With anticipation off L = 0, as on a leg.
- A fix in front of the start fix is the normal case of the table.

## 5. Off course before the turn

Read at 0x41DE1E, confirmed by nine runs. There is **no rule about seconds of ground speed**. The unit keeps one "on course" flag for
every kind of leg:

- the flag is **gained** when the XTK is below 1 NM and **kept** while it is below 5 NM;
- in both cases only while the track is within 60 degrees of the desired track.

With the flag the unit takes the normal turn, whatever the XTK: the turn starts at the perpendicular through the start point
("abeam"). Without it L = 0: the unit goes on to the bisector through X and changes there; the turn follows no arc.
R and L are worked out anew every ten calculations while on the leg, never during the turn. In the turn, an XTK above 4.0 NM makes the unit
go to the next leg at once (read only).

| run | flag lost | then |
|---|---|---|
| onto, 119 kt, 2.4 NM outside | never | normal turn |
| onto, 119 kt, 2.9 NM outside | at 2.50 NM, track 60.6 degrees off | gained again at 0.98 NM, normal turn |
| onto, 119 kt, 3.4 NM outside | at 3.10 NM, track 62.8 degrees off | gained again at 0.98 NM, normal turn |
| onto, 239 kt, 4.8 NM outside | never | normal turn, started 1.55 NM off |
| onto, 239 kt, 5.2 NM outside | at once | still off at the start of the turn, L = 0 |
| off, 119 kt, 2.4 NM outside | never | normal turn |
| off, 119 kt, 3.2 NM outside | at 2.89 NM, track 61.1 degrees off | gained again at 0.99 NM, normal turn |
| onto, 119 kt, started 2 NM off, 3 NM out | never gained before | L = 0, change at the bisector |
| onto, 119 kt, on the leg then moved 2 NM inside or outside | never | normal turn, started 1.1 to 1.5 NM off |

The "83 s of ground speed" of the earlier record fits this: 83 s at 119 kt is 2.7 NM, and it is from about that XTK
that the autopilot of the take-home mode intercepts with more than 60 degrees and so loses the flag itself. (Between 2.4 and 2.9 NM
here; that this is the cause of the 83 s is my conclusion, not something the earlier runs prove.) The 4.9 NM are the 5 NM limit.
**A simulation should use 1 NM / 5 NM / 60 degrees of track, not the 83 s.**

## 6. Short legs, overlapping turns, two arcs in a row

- **Overlap** (read at 0x41D1F4, observed for turns off an arc): if L of this turn + L of the next waypoint's turn exceeds the length of the leg
  between them, the unit leaves this turn as soon as it is within the next L of the next waypoint, and goes to the next leg there. No lead is
  shortened. With a next leg of 1 NM (TF6): leads 1.65 and 0.41, the leg became active 0.44 NM (119 kt) and 0.52 NM (239 kt) before its end.
- **A quirk:** for this test the program computes the next waypoint's lead with the arc's radius R of the present turn, not with
  that of the next turn, and without its caps. Before a sharp turn after the next leg this is far too long: in RB2 it is 11.67 NM instead of 1.98 NM, so with a next leg
  of 12 NM the turn off the arc was cut off 0.3 NM behind X (read, observed at 60, 119 and 239 kt).
- **Two arcs in a row** (read only, confidence medium): the middle fix is first treated as the end of the first arc and then again as the start of
  the second, with the inbound course already changed by the first step. The radius of the exit wins. Not flown.

## 7. Fly-over

- There is a mark "no anticipation" per waypoint, bit 0 of the flag byte in the program's waypoint list. It works for every waypoint, an arc's
  start and end fix too (read at 0x41A156 ff.).
- In the demo approach I loaded it is set for the final approach fix, the missed approach point and the missed approach holding point, and clear for
  the initial approach fix and the intermediate fix, which there are the arc's start and end (observed in memory). STAR fixes have it clear.
- So an arc that **ends at the final approach fix** gets no anticipation at its end (follows from the two points; not flown).
- I found no sign of a fly-over mark for single fixes in the data base, but did not trace everything that writes the flag byte.

## 8. What was not found out, and limits

- Two arcs in a row and an arc that ends at the final approach fix: not flown.
- The 4.0 NM exit from a turn and the 1.0 NM alert limit in the approach states: read only.
- Who writes bit 0 of the flag byte.
- How closely the aircraft follows the circle says nothing about the unit: the take-home autopilot is limited to 25 degrees of bank, and with R = 1.40 NM a
  ground speed of 239 kt needs about 31 degrees; at T = 120 the aircraft left the circle by up to 1.3 NM.
- The demo data base was not changed in `run`; the modified copies were not kept.
- The screen can lag behind the internal state when many instances run at high speed; the screen timings come from slow runs.
