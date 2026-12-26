# Turns between straight legs in the KLN 89 trainer (#611 to #614, and two questions for #605 and #606)

Date: 2026-12-26. Native trainer, hidden instances, data bases with STARs of straight legs built from descriptions. "Read" =
read in KLN89.EXE (base 0x400000), "observed" = flown. XTK, R (turn radius) and L (lead) come from the program's memory, screen values
from its text buffer. The first report ([report-arc-turns.md](report-arc-turns.md)) has the
arcs, and the record entry is the second 2026-12-26 block of [../../kln89-trainer-record.md](../../kln89-trainer-record.md).

v = ground speed, T = turn angle, g = 9.754 m/s^2 (the program's value). One calculation takes about one second.

## 1. #614, "on course"

### 1.1 The state (0x41DE1E; read and observed, high)

    limit     = 5.0 NM if the state is on, 1.0 NM if it is off
    on course = |XTK| < limit   and   angle between the aircraft's track and the desired track < 60 degrees

- Worked out at the end of **every calculation** from the XTK and the desired track that the calculation has just found: the leg's before the
  turn, the turn circle's (its tangent) in the turn. The track is the unit's own ground track. Both comparisons are strict.
- One state for all legs, never reset by a sequencing, a Direct To, a SET 1 position or an edit. **It carries over**; the limits then apply to the
  new leg's XTK and DTK.

### 1.2 What it does

It decides one thing: whether the lead L is above 0 (0x41EBCC). **L and R are worked out**

- at every change of the leg (sequencing), and when the plan is built again (SET 1 position, edit), with the state of the calculation **before**;
- every tenth calculation while on the leg (0x41C808), on a counter that runs freely and never restarts. In the turn they are never changed.

So a loss or a gain acts 0 to 10 calculations later, and a turn that starts within that time is still the old kind. The state is also
an input of a "more than 25 degrees of bank needed" flag in the last 60 s before a turn (read; I did not follow what shows it).

### 1.3 With and without it (0x41D257; read and observed, high)

Before the turn, on the leg:

- **The turn phase starts** when the along-track distance to the waypoint is below L, **or** when the aircraft is past the bisector of the turn.
- On course L is the normal lead, whatever the XTK (up to 5 NM) and on which side. Off course L = 0, so the turn phase starts at the
  abeam line. This is October's "zero-size turn": a circle of (almost) no radius at the waypoint. XTK is then the distance to the waypoint, the internal DTK is
  the direction at a right angle to it, the screen shows the next leg's DTK.

In the turn phase:

- The waypoint changes at the bisector.
- **The turn phase ends** and the next leg is flown when (a) the aircraft is L past the waypoint on the next leg and past the bisector, or
  (b) **|XTK| > 4.0 NM** at the start of a calculation (1.0 NM in two approach states, read only), or (c) anticipation is off in SET 4, or (d) the bisector was
  crossed before the lead point (the inside of a turn; takes one or two calculations, no alert).

**There is no rule of its own beyond 4.0 NM.** What October saw follows from (b): off course and more than 4.0 NM out, the turn phase starts at the abeam line and
ends in the next calculation, so the waypoint is sequenced there. On the inside (d) does it at the bisector. An aircraft that is **on course** at 4 to 5 NM starts the turn at
the normal lead and drops it one calculation later, so it is sequenced **at the lead point** (flown: 4.5 NM parallel at 119 kt).

**The nearest-leg search every ten calculations** exists (0x41C808, without the state), but a byte (0x6B25AB) that was 0 in every flight blocks
it. I saw no search in flight. A SET 1 position does choose the closest leg.

### 1.4 Flights that separate the old rule from this one

Track held against the autopilot. "Old" = lead if XTK <= 83 s of ground speed, at most 4.9 NM.

| flight | old rule | observed |
|---|---|---|
| 119 kt, XTK 1.0 growing, track 70 degrees off, right turn; the same mirrored | lead | state lost at once, L 0 after 2 and 7 s, turn at the abeam line |
| 119 kt, the same with 50 degrees | lead | normal turn at the lead, XTK 1.6 |
| 239 kt, XTK 1.5 growing, 70 degrees off, right turn; mirrored | lead | state lost at once, L 0 after 2 and 11 s, no turn at the lead |
| 239 kt, the same with 50 degrees | lead | normal turn at the lead, XTK 2.5 |
| 119 kt, parallel, 3.5 NM outside (gate 2.74); mirrored | no lead | normal turn at the lead |
| 60 kt, parallel, 3.0 NM outside (gate 1.38); mirrored | no lead | normal turn at the lead |
| 119 kt, drift: on the leg, then 25 degrees off for 7.4 NM, XTK 3.4 at the lead | no lead | normal turn at the lead; dropped when the XTK passed 4.0 |
| 119 kt, parallel, 1.5 NM outside, never on course before (gate 2.74) | lead | L 0, turn at the abeam line |
| 119 kt, parallel, 0.9 NM outside, never on course before | lead | gained, normal turn |

All as the program says. Every row but the two controls (50 degrees) and the last one contradicts the old rule. The drift case of the October design is settled: the lead stays.

SET 1 positions of more than 10 NM along the leg: from on course to 2.0 and to 4.5 NM beside it the state and the lead stayed; from off course to 2.0 NM it stayed off.

### 1.5 The October observations

I repeated the October passes with their turn angle, speed, distance to the turn point at the landing and XTK (jump from on course, autopilot flying).
Columns: run, ground speed, distance before the turn point and XTK at the landing, October's plan | what happened here: start of the turn relative to the lead point,
XTK there, R and L | state lost at s (XTK, angle) | gained again | turn at s.

```
run    gs  land al-L xtk | October | here: plan, turn start al-L, xtk, R L | flag lost at s (xtk, angle) | flag back | turn at s
T2    239  5.31  -4.0 | lead       | lead        -0.08  1.00 R 1.79 L 0.50 |    -    |    -    | 94
T3    239  4.75   4.0 | lead       | lead        -0.05  1.23 R 1.79 L 3.11 |    -    |    -    | 84
T5    239  3.78   5.2 | abeam      | abeam zero  -3.17  0.90 R 0.01 L 0.00 |   0.0 (5.22  -0) | 118.8 (0.99 -21) | 123
T6    119  1.87   2.3 | lead       | lead        -0.03  0.86 R 0.53 L 1.98 |    -    |    -    | 74
T7    239  5.84   6.0 | abeam      | late normal -1.75  0.94 R 1.79 L 1.89 |   0.0 (6.00  -0) | 135.2 (0.98  21) | 137
T8    239  4.70   4.5 | lead       | lead        -0.06  1.29 R 1.79 L 3.11 |    -    |    -    | 88
T10   239  2.68   3.2 | lead       | lead        -0.04  2.24 R 1.79 L 1.08 |    -    |    -    | 44
T12   239  1.77   2.3 | lead       | lead        -0.04  1.96 R 1.07 L 3.98 |    -    |    -    | 28
T13   119  1.07   2.9 | abeam      | abeam zero  -1.12  0.84 R 0.01 L 0.00 |  30.2 (2.51 -61) |  86.8 (0.98 -40) | 94
T14   119  0.82   2.7 | lead       | lead        -0.03  2.34 R 0.53 L 1.98 |  31.2 (2.28  62) |  73.3 (0.97  43) | 29
R2    119  0.88   5.7 | abeam      | abeam zero  -2.01  3.55 R 0.01 L 0.00 |   0.0 (5.71  -0) |    -    | 109
R6    239  0.82   6.2 | abeam      | abeam zero  -4.04  2.69 R 0.01 L 0.00 |   0.0 (6.20  -0) |    -    | 90
B     119  4.53   2.0 | lead       | lead        -0.03  0.09 R 0.63 L 0.38 |    -    |    -    | 151
C     119  0.85   3.5 | abeam      | abeam zero  -1.11  1.28 R 0.01 L 0.00 |  25.5 (3.21 -63) | 109.2 (0.99 -21) | 94
D     119  0.92   5.0 | abeam      | abeam zero  -2.02  2.81 R 0.01 L 0.00 |   0.0 (5.00  -0) |    -    | 111
a8    119  0.82   3.3 | abeam      | abeam zero  -1.44  0.94 R 0.01 L 0.00 |  26.3 (3.00  61) |  99.6 (0.99  40) | 102
a10   119  0.25   3.3 | lead       | lead         0.25  0.01 R 0.53 L 1.98 |    -    |    -    | 0
a13   119  1.82   3.5 | abeam      | late normal -0.68  0.81 R 0.53 L 1.98 |  25.2 (3.23  61) | 106.3 (0.98  39) | 115
a14   119  2.18   4.4 | abeam      | late normal -0.49  0.86 R 0.53 L 1.98 |  23.1 (4.17  61) | 135.2 (0.98  39) | 141
a16   119  1.47   3.8 | abeam      | late normal -1.03  0.89 R 0.63 L 1.42 |  24.2 (3.55  61) | 116.0 (0.99  39) | 121
P1    119  1.75   3.0 | abeam      | late normal -0.45  0.84 R 0.53 L 1.98 |  28.9 (2.62  61) |  89.4 (0.97  40) | 96
r3    119  1.78   2.6 | lead       | late normal -0.13  0.85 R 0.53 L 1.98 |  40.3 (1.91  60) |  74.4 (0.99  43) | 81
r4    119  1.96   3.2 | abeam      | late normal -0.31  0.89 R 0.63 L 1.09 |  27.0 (2.87 -62) |  96.5 (0.98 -40) | 101
r5    119  1.77   2.8 | abeam      | late normal -0.30  0.86 R 0.53 L 1.98 |  32.0 (2.35  60) |  82.7 (0.98  41) | 89
W     119  2.96   3.2 | masked     | lead        -0.03  0.48 R 0.53 L 1.98 |  27.0 (2.86  62) |  96.5 (0.98  40) | 126
Zp    239  2.02   3.6 | lead       | lead        -0.07  3.00 R 1.07 L 3.98 |  43.9 (2.41  62) |  67.3 (0.97  54) | 33
a2    239  2.34   3.6 | lead       | lead        -0.09  2.71 R 1.07 L 3.98 |  49.4 (2.19  61) |  69.9 (0.92  58) | 40
Gp    239  3.28   3.9 | lead       | lead        -0.06  2.15 R 1.07 L 3.98 |  83.5 (0.81  60) |  87.4 (0.58  60) | 58
d2    119  0.74   3.5 | abeam      | lead        -0.02  3.23 R 0.63 L 1.09 |  25.5 (3.23 -63) | 109.5 (1.00 -23) | 25
Y1    239  4.06   4.5 | lead       | lead        -0.07  1.73 R 1.79 L 3.11 |    -    |    -    | 77
Y2    239  4.16   4.8 | lead       | lead        -0.07  1.68 R 1.79 L 3.11 |    -    |    -    | 82
S1    119  3.72   2.9 | abeam-late | lead        -0.05  0.21 R 0.53 L 1.98 |  30.2 (2.50  60) |  85.8 (0.99  41) | 144
S2    119  2.73   3.5 | abeam      | lead        -0.04  0.64 R 0.53 L 1.98 |  25.0 (3.23  62) | 105.8 (0.99  40) | 124
S3    119  2.91   3.3 | masked     | lead        -0.03  0.53 R 0.53 L 1.98 |  26.0 (3.00  61) |  99.3 (0.99  40) | 126
A      60  0.53   2.1 | abeam      | late normal -0.47  0.88 R 0.27 L 1.00 |  19.0 (2.00  63) |  88.9 (0.99  47) | 98
B2p    60  0.57   1.6 | abeam      | lead        -0.10  0.94 R 0.27 L 1.00 |  24.2 (1.44  60) |  55.4 (0.99  51) | 59
C2p    60  0.54  1.48 | abeam-late | lead        -0.01  0.99 R 0.27 L 1.00 |  27.8 (1.27  61) |  46.3 (1.00  55) | 47
C2pp   60  0.27   1.3 | lead       | lead        -0.02  1.23 R 0.27 L 1.00 |  22.9 (1.16  64) |  47.3 (0.77  60) | 18
G48   239  3.73   4.8 | lead       | lead        -0.04  1.79 R 1.07 L 3.98 |    -    |    -    | 74
G50   239  3.82   5.0 | abeam      | late normal -3.14  0.81 R 1.07 L 3.98 |   0.0 (5.00  -0) | 114.1 (0.98  21) | 122
T7r   239  5.58   6.0 | abeam      | late normal -1.92  0.96 R 1.79 L 1.89 |   0.0 (6.00  -0) | 134.7 (0.98  21) | 136
S1c2  119  2.06   2.9 | abeam-late | late normal -0.17  0.79 R 0.53 L 1.98 |  29.4 (2.51  60) |  86.1 (0.98  40) | 96
```

"Late normal" is what October called the abeam plan with the 1.0 NM switch. So:

- **The gate of 83 s** (1.30/1.48, 2.7/2.8): the take-home autopilot intercepts with 45 degrees, but overshoots to more than 60 when it starts far enough out, about 80 s of ground speed.
  Its law (0x41F04C) uses the XTK only up to 45 s of ground speed; nearer, it eases off before it reaches 60 degrees. At 60 kt 1.30 NM never lost the state
  and 1.48 NM did (61 degrees); at 119 kt the limit was at 2.6 NM here (60 degrees, a borderline case) and 2.7/2.8 in October.
- **2.7 NM against 2.8 NM at 119 kt:** T14 (2.7) also loses the state, after 31 s, but its turn point came after 29 s. r5 (2.8) had 1.8 NM to go. It was the time, not the 0.1 NM.
- **The gate of 4.9 NM at 239 kt** is the 5 NM limit: 4.8 and 4.95 stay on, 5.05 is off in the first calculation. With 25 degrees of bank the autopilot does not reach 60 degrees soon enough.
- **"Decided at the first calculation of a leg":** the lead is worked out there with the state carried over, and the 5 NM limit acts in the same calculation. Nothing is latched.
- **The return below 1.0 NM after 2 to 12 s:** the state is gained below 1.0 NM and acts at the next tenth calculation of the free-running counter. That gives any delay up to 10 calculations.
- **The abeam turn with the XTK as distance:** L = 0, above.
- **Edits that keep the plan** (a8, a16, 3c): an edit works out L again with the state carried over: off stays off, on stays on with the new turn's lead.
  **D1, D2** (the active waypoint moved 6 to 7 NM away): more than 5 NM, lost at once.
- **The inside of a turn:** (d), whatever the state.
- **The off-leg rule:** (b) and (d).
- **T11** (4.2 NM, jump out of a turn, no lead): fits a state that was already off in the turn, where the track was more than 60 degrees from the circle's tangent. Not repeated.

Differences in the repeat: r3 lost the state at 60 degrees exactly (October 54 to 60, so a borderline case); d2 started its turn 0.5 s before the state was lost; S2 reached 1.0 NM before the turn point here,
in October an edit had turned the aircraft onto the leg's course. **Not explained:** the alert of a16 that ended at 1.32 instead of 1.98 NM, the 117 degree turn out of a Direct To without a flashing arrow, and the bursts of
the alert after a SET 1 position or a delete. I did not repeat them.

## 2. #611, 50 kt (read and observed, high)

- L > 0 only with **v > 50 kt** (0x41EC5C, "below or equal" goes to no lead). No hysteresis. Flown: 48 and 49.5 kt none, 50.5 and 52 kt a normal turn. At exactly 50 the rounding of the speed decides.
- It is part of the same calculation as the on-course test, so a change acts at the next tenth calculation on the leg: slowed to 45 kt 1.4 NM before the waypoint, L fell to 0 after 8 s; sped up from 45 to 119 kt inside the lead, L came after 8 s and the
  normal turn started at once. In the turn nothing changes: slowed to 45 kt there, the circle was flown to its end.
- Below it everything is as off course: the turn phase starts at the abeam line, the waypoint changes at the bisector (together, when on the leg), the next leg is taken when the aircraft has passed the waypoint on the next leg too.
  DTK shows the next leg's course from the abeam line. XTK is the distance to the waypoint until the next leg is taken.
- Alert below it: **15 s** before the abeam line (14.8 s flown), not 36; the arrow flashes until the next leg is taken (5.7 s after the waypoint for 90 degrees at 48 kt).

## 3. #612, lead and radius (0x41EBCC, 0x41EA68; read and observed, high)

    a    = g * min( |tan T|, tan 25 )                    the bank is the turn angle, at most 25 degrees
    R    = v^2 / a            ( * sqrt(3)/tan(T/2)  if T > 120 )
    R    = max( R, v / (3 deg/s), v^2/(g*tan 25) )       never tighter than standard rate or 25 degrees of bank
    R    = min( R, 60 s * v / tan(T/2), v^2/(g*tan 3) )
    R    = min( R, half of the shorter of the two legs / tan(T/2) )
    L    = R * tan(T/2)

- **Every cap makes the circle smaller,** so it stays tangent to both legs: R = cap / tan(T/2).
- **Half of the shorter leg, inbound or outbound:** 14 NM then 1 NM: L 0.50 at 119 and at 239 kt; 1 then 14: 0.50; 1 and 1: 0.50; 14 then 3 with 150 degrees: 1.50; 4 NM with 120 degrees at 239 kt: 2.00.
- **60 s:** 150 degrees: 1.98 NM at 119, 3.98 at 239, 3.00 at 180, 1.00 at 60 kt.
- **New: small turns have a larger radius.** Below 18 degrees at 119 kt (25 degrees from about 170 kt on) the circle needs less bank than the standard rate: 10 degrees R 1.18 NM instead of 0.63 at 119 kt, 4.75 instead of 1.79 at 239 kt; 5 degrees 2.37 and 9.57. The lead is then
  about v^2/(2g), 0.10 NM at 119 and 0.42 NM at 239 kt, instead of 0.03 to 0.05 and 0.08 to 0.16. Below about half a degree there is no turn.
- At a leg change the speed used is its component along the DTK of the leg just left; the next tenth calculation takes the ground speed (239 kt after a 150 degree turn: R 1.55, then 1.79).
- **Overlapping turns:** the rule of the first report cannot act between straight legs, because each lead is at most half of the leg between them. On a leg shorter than the leads the first turn ends in the middle of the leg, where the second one
  starts in the next calculation. The order: turn, change at the bisector, end of turn at half the leg, next turn, its change at its bisector. No waypoint is skipped. The alert goes on through both.

## 4. #613, the alert

On the path with turns (0x41D257; read and observed, high):

    time to go = ( along-track distance to the waypoint - L ) / closure
    alert when   time to go < 15 s + bank/3 s

- closure = the component of the ground speed along the desired track. bank = atan(closure^2/(R*g)) in degrees, at most 25; 0 when L = 0. So it is **always an along-track closure**, never a plain time or the distance.
- It is a condition of every calculation, so it can stop again (an edit, a change of speed or track). Without a closure there is none.
- **36 s instead of 15 s** when anticipation is off or |XTK| > 4.0 NM. The bank term stays (4.5 NM parallel: 41 s).

| case | rule | flown |
|---|---|---|
| turn, 60 kt, 30/90/150 degrees | 18.1/18.1/18.7 | 17.7/17.7/17.7 |
| turn, 119 kt, 30/90/150 | 21.0/21.0/22.1 | 19.2/20.5/21.6 |
| turn, 180 kt, 30/150 | 23.3 | 23.4/23.4 |
| turn, 239 kt, 30/90/150 | 23.3 | 22.6/22.4 to 23.4/22.4 |
| capped by a short leg, 119 and 239 kt | 22.5/23.3 | 21.6/24.4 |
| small turns, 5/10 degrees | 16.7/18.3 | 16.4 to 16.6 / 17.7 to 18.7 |
| 50 kt and below, or off course within 4.0 NM (before the abeam line) | 15 | 14.8 / 13.7 to 14.6 |
| off course beyond 4.0 NM, outside | 36 | 35.1 |
| inside, passing the bisector | none | none |
| no turn: next leg straight on, first copy of a duplicated waypoint | 15 | 13.8 to 14.6 |
| last waypoint of the plan | 15 | 14.6 |
| fly-over mark, turn above 175 degrees | 36 | 35.1 to 36.1 |
| anticipation off | 36 | 35.1 to 36.1 |

(Flown times are up to one calculation short of the rule, because the alert is noticed at a calculation.)

- The arrow flashes from the start of the alert until the **next leg is taken** (the end of the turn, also of the zero-size one) and is steady from then on. With a fly-over or anticipation off that is within one or two calculations of the waypoint.
- Fly-overs and turns above 175 degrees use another path (0x41D048): 36 s of along-track closure whatever SET 4 says, sequenced at the abeam line alone, no bisector. A Direct To with anticipation off uses it too (read only).
- **With anticipation off on a normal leg the bisector counts as well as the abeam line:** 1.5 NM inside, the waypoint changed 1.4 NM before it, at the bisector; 1.5 NM outside, at the abeam line. Then the next leg is taken at once.
- A duplicated waypoint: the first copy has no turn and is changed on reaching it. The turn at the second copy is not anticipated, because the leg between them has no length.

## 5. The fly-over mark of an approach's waypoints

- **It is data, not a rule of the program.** Each approach leg in the data base has a bit for it. The program copies it, and with it the turn at that waypoint is not anticipated.
- In the demo data base **every** approach has it at the final approach fix, the missed approach point and the holding point (126 of 126 each). It is mostly clear at initial approach fixes (set at some that are flown back over) and at intermediate fixes, and set at most other missed approach fixes, not all.
- Read in memory for eight approaches of eight airports: the program's mark agrees with the data base's bit in every waypoint, also where a missed approach fix has it clear.
- No demo approach has a moderate turn at the final approach fix on a leg into it. I moved one fix in a copy so that a leg of 7 NM meets the final approach course with 71 degrees, and flew it at 119 kt:

| | L | alert | waypoint changes |
|---|---|---|---|
| as in the data base (bit set) | 0 | 34 to 35 s before the fix (36 s rule) | at the fix, DTK of the inbound leg up to it |
| the same with the bit cleared | 0.45 NM | 20.5 s before the turn | at the bisector, normal turn |
| bit set, anticipation off | 0 | 35 s | at the fix |

So a turn at the final approach fix **is flown without anticipation**, and our units' "unless the navdata marks it as fly-over" is the same rule. What differs can only be the navdata: whether the sim marks final approach fixes as fly-over was not looked at.

## 6. Outputs to other equipment

- The navigation part writes one record per calculation for the rest of the unit. Its DTK is the **next leg's course while in a turn** (0x41F9CE) and the guidance's DTK otherwise. XTK is the one to the circle.
- The circle's tangent leaves the navigation part nowhere that I found; it is used for the XTK's sign and direction, the on-course state and the steering of the take-home aircraft (0x41F04C), which stands in for the autopilot.
- I found texts for RS-232 **input** and for flag and annunciator tests, but no code that builds an ARINC 429 or RS-232 output or a roll command for equipment. The search was short. If there is one that reads the record, it sends the next leg's course.

## 7. Table of on-course turns

"rule" is the formula of section 3 and 4. Runs `on`: 14 NM legs. `cap`: short legs. `sp`: other speeds. `fifty`: around 50 kt. `taoff`: anticipation off (the rule columns do not apply). DU and S0 have no turn (R as calculated has no meaning there). "start flown" and "change" = along-track distance to go.
Leg 2 and later entries begin where the turn before ended, so their alert may be cut short.

```
run                leg   gs   T    lin  lout |  R prog rule  |  L prog rule  | start flown | alert flown rule | change: to go | end: past on next course
on_XR05_119        1   119    5.0 14.01 14.01 |  2.373  2.360 | 0.104 0.103 |  0.08 |  16.6 16.7 | -0.02 | 0.12
on_XR05_239        1   239    5.0 14.01 14.01 |  9.571  9.519 | 0.418 0.415 |  0.36 |  16.4 16.7 | -0.04 | 0.45
on_XR10_119        1   119   10.0 14.01 14.01 |  1.176  1.170 | 0.103 0.102 |  0.04 |  18.7 18.3 | -0.05 | 0.15
on_XR10_239        1   239   10.0 14.01 14.01 |  4.745  4.719 | 0.415 0.413 |  0.38 |  17.7 18.3 | -0.07 | 0.48
on_XR30_119        1   119   30.0 14.01 14.03 |  0.631  0.631 | 0.169 0.169 |  0.16 |  19.2 21.0 | -0.03 | 0.18
on_XR30_239        1   239   30.0 14.01 14.03 |  1.795  1.785 | 0.481 0.478 |  0.44 |  22.6 23.3 | -0.07 | 0.58
on_XR30_239        2   239  -71.7 14.03 15.76 |  1.795  1.785 | 1.298 1.291 |   -   |   3.1 23.3 |   -   | 
on_XR90_119        1   119   90.0 14.01 14.04 |  0.631  0.631 | 0.631 0.631 |  0.62 |  20.5 21.0 |  0.17 | 0.65
on_XR90_239        1   239   90.0 14.01 14.04 |  1.795  1.785 | 1.795 1.785 |  1.74 |  22.4 23.3 |  0.49 | 1.86
on_XR90_239        2   239 -126.2 14.04 29.61 |  1.795  1.785 | 3.539 3.520 |  3.47 |  22.4 23.3 |   -   | 
on_XX50_119        1   119  150.0 14.01 14.00 |  0.531  0.531 | 1.983 1.983 |  1.95 |  21.6 22.1 |  1.45 | 2.02
on_XX50_239        1   239  150.0 14.01 14.00 |  1.067  1.067 | 3.983 3.983 |  3.95 |  22.4 23.3 |  2.52 | 4.04
on_XX50_239        2   239 -166.2 14.00 37.51 |  0.472  0.480 | 3.913 3.983 |  9.89 |   -   23.3 |  9.89 | 9.87
on_XX78_119        1   119  178.0 14.01 14.01 |  0.010  0.010 | 0.000 0.000 |   -   |  36.1 36.0 | -0.06 | -0.06
on_XX78_239        1   239  178.0 14.01 14.01 |  0.010  0.010 | 0.000 0.000 |   -   |  35.1 36.0 | -0.05 | -0.05
on_XXL5_119        1   119 -150.0 14.01 14.03 |  0.532  0.532 | 1.983 1.983 |  1.95 |  21.6 22.1 |  1.45 | 2.02
on_XXL5_239        1   239 -150.0 14.01 14.03 |  1.067  1.067 | 3.983 3.983 |  3.91 |  22.6 23.3 |  2.50 | 4.02
on_XXL5_239        2   239  155.6 14.03 36.20 |  0.862  0.862 | 3.983 3.983 |  3.94 |  22.4 23.3 |  2.80 | 4.03
on_XXL9_119        1   119  -90.0 14.01 14.04 |  0.631  0.631 | 0.631 0.631 |  0.59 |  20.5 21.0 |  0.15 | 0.64
on_XXL9_239        1   239  -90.0 14.01 14.04 |  1.795  1.785 | 1.795 1.785 |  1.73 |  23.4 23.3 |  0.49 | 1.91
on_XXL9_239        2   239  113.8 14.04 26.14 |  1.795  1.785 | 2.751 2.736 |  2.61 |  23.4 23.3 |   -   | 
cap_C1_119         1   119   90.0 14.01  1.00 |  0.501  0.501 | 0.501 0.501 |  0.47 |  21.6 22.5 |  0.12 | 0.53
cap_C1_119         2   119   90.0  1.00 14.01 |  0.502  0.502 | 0.501 0.501 |  0.45 |   -   22.5 | -0.04 | 0.51
cap_C1_239         1   239   90.0 14.01  1.00 |  0.501  0.501 | 0.501 0.501 |  0.38 |  24.4 23.3 | -0.02 | 0.60
cap_C1_239         2   239   90.0  1.00 14.01 |  0.502  0.502 | 0.501 0.501 |  0.36 |   -   23.3 | -1.37 | 0.62
cap_C1_239         3   239  173.3 14.01 38.16 |  0.348  0.235 | 3.983 3.983 |  3.87 |  23.4 23.3 |   -   | 
cap_C1_60          1    60   90.0 14.01  1.00 |  0.318  0.318 | 0.318 0.318 |  0.31 |  17.4 18.1 |  0.07 | 0.34
cap_C1_60          2    60   90.0  1.00 14.01 |  0.318  0.318 | 0.318 0.318 |  0.31 |  16.6 18.1 |  0.09 | 0.33
cap_C2_119         1   119  -60.0 14.01  1.00 |  0.631  0.631 | 0.365 0.365 |  0.33 |  20.3 21.0 |  0.02 | 0.39
cap_C2_119         2   119   90.1  1.00 14.03 |  0.501  0.501 | 0.502 0.502 |  0.48 |   3.1 22.5 |  0.06 | 0.52
cap_C2_239         1   239  -60.0 14.01  1.00 |  0.869  0.869 | 0.502 0.502 |  0.44 |  23.4 23.3 | -0.02 | 0.56
cap_C2_239         2   239   90.1  1.00 14.03 |  0.501  0.501 | 0.502 0.502 |  0.38 |   -   23.3 |  0.25 | 0.53
cap_C2_239         3   239  -70.5 14.03 14.81 |  1.795  1.785 | 1.269 1.262 |  1.18 |  22.6 23.3 |   -   | 
cap_C3_119         1   119   90.0 14.01  1.00 |  0.501  0.501 | 0.501 0.501 |  0.48 |  22.4 22.5 |  0.15 | 0.52
cap_C3_119         2   119  -90.2  1.00  1.00 |  0.499  0.499 | 0.501 0.501 |  0.45 |   -   22.5 |  0.06 | 0.52
cap_C3_119         3   119   90.2  1.00 14.04 |  0.500  0.500 | 0.502 0.502 |  0.45 |   -   22.5 |  0.32 | 0.52
cap_C3_239         1   239   90.0 14.01  1.00 |  0.501  0.501 | 0.501 0.501 |  0.48 |  22.4 23.3 | -0.04 | 0.60
cap_C3_239         2   239  -90.2  1.00  1.00 |  0.499  0.499 | 0.501 0.501 |  0.37 |   -   23.3 |  0.37 | 0.91
cap_C3_239         3   239   90.2  1.00 14.04 |  0.500  0.500 | 0.502 0.502 |  0.05 |   -   23.3 | -0.10 | 0.53
cap_C3_239         4   239 -128.9 14.04 29.42 |  1.795  1.785 | 3.757 3.737 |  3.62 |  23.4 23.3 |  2.07 | 3.84
cap_C4_119         1   119  150.1 14.01  3.01 |  0.402  0.402 | 1.504 1.504 |  1.48 |  22.4 23.3 |  1.07 | 1.54
cap_C4_119         2   119  -60.1  3.01 14.04 |  0.631  0.631 | 0.365 0.365 |  0.34 |  20.5 21.0 |  0.08 | 0.38
cap_C4_239         1   239  150.1 14.01  3.01 |  0.402  0.402 | 1.504 1.504 |  1.46 |  22.6 23.3 |  0.69 | 1.53
cap_C4_239         2   239  -60.1  3.01 14.04 |  1.551  1.785 | 0.897 1.032 |  1.42 |   -   23.3 |  1.42 | 1.51
cap_C4_239         3   239 -125.6 14.04 32.59 |  1.795  1.785 | 3.494 3.475 |  3.40 |  22.4 23.3 |  1.81 | 
cap_C6_119         1   119  120.0 14.01  4.01 |  0.631  0.631 | 1.093 1.093 |  1.04 |  20.5 21.0 |  0.51 | 1.13
cap_C6_119         2   119 -120.0  4.01 14.00 |  0.631  0.631 | 1.094 1.094 |  1.05 |  20.5 21.0 |  0.51 | 1.13
cap_C6_239         1   239  120.0 14.01  4.01 |  1.157  1.157 | 2.003 2.003 |  1.96 |  22.4 23.3 |  0.76 | 2.09
cap_C6_239         2   239 -120.0  4.01 14.00 |  1.156  1.156 | 2.003 2.003 |  1.86 |   -   23.3 |  1.66 | 2.07
cap_C6_239         3   239  -30.3 14.00 13.76 |  1.795  1.785 | 0.485 0.482 |   -   |   4.7 23.3 |   -   | 
cap_DU_119         1   119    0.0 14.01  0.00 |  0.010  3.937 | 0.000 0.000 | -0.01 |  13.8 16.0 | -0.01 | 0.04
cap_DU_239         1   239    0.0 14.01  0.00 |  0.010 15.882 | 0.000 0.000 | -0.09 |  14.6 16.0 | -0.09 | 0.17
cap_DU_239         3   239 -126.2 14.04 29.61 |  1.795  1.785 | 3.539 3.520 |  3.45 |  22.4 23.3 |  1.90 | 
cap_S0_119         1   119   -0.0 14.01 14.00 |  0.010  3.937 | 0.000 0.000 | -0.01 |  14.6 16.0 | -0.01 | 0.04
cap_S0_239         1   239   -0.0 14.01 14.00 |  0.010 15.882 | 0.000 0.001 | -0.03 |  14.6 16.0 | -0.03 | 0.11
cap_S0_239         2   239  -19.4 14.00 10.48 |  2.373  2.361 | 0.406 0.404 |  0.38 |  20.3 21.5 | -0.02 | 0.48
sp_XR30_180        1   180   30.0 14.01 14.03 |  1.018  1.012 | 0.273 0.271 |  0.21 |  23.4 23.3 | -0.03 | 0.30
sp_XR30_60         1    60   30.0 14.01 14.03 |  0.318  0.318 | 0.085 0.085 |  0.07 |  17.7 18.1 | -0.01 | 0.10
sp_XR90_60         1    60   90.0 14.01 14.04 |  0.318  0.318 | 0.318 0.318 |  0.30 |  17.7 18.1 |  0.07 | 0.34
sp_XX50_180        1   180  150.0 14.01 14.00 |  0.804  0.804 | 3.000 3.000 |  2.92 |  23.4 23.3 |  2.06 | 3.04
sp_XX50_180        2   180 -166.2 14.00 37.51 |  0.362  0.362 | 3.000 3.000 |   -   |  16.6 23.3 |   -   | 
sp_XX50_60         1    60  150.0 14.01 14.00 |  0.268  0.268 | 1.000 1.000 |  0.99 |  17.7 18.7 |  0.73 | 1.02
sp_XX78_60         1    60  178.0 14.01 14.01 |  0.010  0.010 | 0.000 0.000 |   -   |  35.1 36.0 | -0.01 | -0.01
fifty_XR90_48      1    48   90.0 14.01 14.04 |  0.010  0.010 | 0.000 0.000 | -0.01 |  14.8 15.0 | -0.01 | 0.00
fifty_XR90_49.5    1    49   90.0 14.01 14.04 |  0.010  0.010 | 0.000 0.000 | -0.01 |  14.8 15.0 | -0.01 | 0.01
fifty_XR90_50.5    1    51   90.0 14.01 14.04 |  0.268  0.268 | 0.268 0.268 |  0.26 |  17.4 17.6 |  0.07 | 0.28
fifty_XR90_52      1    52   90.0 14.01 14.04 |  0.276  0.276 | 0.276 0.276 |  0.26 |  17.4 17.7 |  0.06 | 0.30
taoff_DU_119       1   119    0.0 14.01  0.00 |  0.010  3.937 | 0.000 0.000 |   -   |  35.1 16.0 | -0.04 | 0.04
taoff_S0_119       1   119   -0.0 14.01 14.00 |  0.010  3.937 | 0.000 0.000 |   -   |  35.1 16.0 | -0.04 | 0.04
taoff_XR90_119     1   119   90.0 14.01 14.04 |  0.010  0.631 | 0.000 0.631 |   -   |  36.1 21.0 | -0.05 | 0.00
taoff_XR90_239     1   239   90.0 14.01 14.04 |  0.010  1.785 | 0.000 1.785 |   -   |  35.1 23.3 | -0.10 | -0.00
taoff_XR90_239     2   239 -126.2 14.04 29.61 |  0.010  1.785 | 0.000 3.520 |   -   |  25.2 23.3 |   -   |
```

## 8. What stays open

- The state that lets the nearest-leg search run (0x6B25AB), and the approach states in which 1.0 NM replaces 4.0 NM: read only.
- The unexplained October details in 1.5.
- Behavior with a ground speed of exactly 50 kt, an XTK of exactly 5.0 NM and an angle of exactly 60 degrees: read as strict, not flown to the digit.
- An edit in flight and an OBS mode return were not flown again; what 1.5 says about edits is read, and fits October.
- A sample that a pilot sees at a high speed of the trainer can lag; screen times above come from the text buffer at speeds of 10 to 20 and are only used where they agree with the state.
