# The open points of the on-course rule in the KLN 89 trainer (#611, #614, #616, #621, #622, #624)

Date: 2026-12-26. Native trainer, hidden instances, a data base with STARs built from descriptions (straight legs of 14 NM with turns of 90 and 178
degrees; right arcs around AUW with turns in their direction at both ends) and a demo approach of KAUW. "Read" = read in KLN89.EXE (base 0x400000),
"flown" = observed. It continues [report-straight-turns.md](report-straight-turns.md). Tracks were held by hand; 119 kt.

## 1. The turn onto a long arc (#621, flown and read)

Right arcs of 170 degrees (10 NM with turns of 120 degrees at both ends, 12 NM with 130) and of 160 degrees (10 NM with 140), each flown by the
take-home autopilot, with 170 and 90 degrees as the control: **the arc's end fix stayed active.** In the turn phase the program does not look at the
next waypoint at all (0x41D257, the bisector test works on the waypoint of the turn), so the end fix's bisector counts only once the turn has ended.

## 2. The bisector on an arc without turn anticipation (#616, flown)

| Beside the arc, turn of 90 degrees off it in its direction | The end fix changed |
|---|---|
| on it | 0.07 NM before the fix |
| 1.5 NM inside | 9.9 degrees of arc before the end radial, at the bisector |
| 1.5 NM outside | 0.8 degrees before it |
| on it, 150 to 138 degrees ahead; 1.5 NM inside, 130 to 116 ahead | not |

So the bisector counts, with the forward crossing of 5 degrees (#591).

**Without anticipation the unit can lose a leg right after a sharp turn onto it,** also exactly on course (flown by the take-home autopilot): no turn
phase holds the end fix's bisector back, and the aircraft still flies the old course.

| Leg after the turn | Turns onto it / off it | Anticipation off, on course |
|---|---|---|
| arc of 170 degrees | 120 / 120 | end fix dropped 1 s after the arc became active, the fix after it 1 s later |
| arc of 170 degrees | 90 / 90 | the same |
| arc of 120 degrees | 90 / 90 | flown |
| straight, 4 NM | 90 / -150 | flown |

With anticipation on the same happens where the aircraft passes 1.5 NM on the inside of the turn onto the arc (170 degrees, turns of 120 and 90): the start fix
changes at the bisector or at the lead without the turn being flown for long, and the end fix goes 1 to 2 s later.

**On a Direct To without anticipation the abeam line alone counts:** 1.5 NM on the inside of a turn of 90 degrees the waypoint changed at the abeam line, where
the same pass on a plan leg changed it 1.47 NM before.

## 3. The alert of a waypoint without an anticipated turn (#622, flown)

Seconds before the abeam line; the rule counts the closure along the leg.

| Case | Beside | Alert |
|---|---|---|
| anticipation off | 0 NM; 2 NM outside | 35.1; 35.1 |
| anticipation off | 1 NM inside | 36 (sequenced at the bisector 6 s later) |
| turn of 178 degrees, anticipation on | 2 NM left; right | 35.1; 35.1 |
| OBS mode, anticipation on | 0; 1; 2 NM | 14.8; 14.8; 14.8 |
| OBS mode, anticipation off | 2 NM | 35.1 |

In OBS mode the on-course state is worked out as well (gained at 1.000 NM).

## 4. What ends a turn (read at 0x41D292 to 0x41D2D4 and 0x41D59A, flown)

One condition: turn anticipation off, or |XTK| above a limit. **The limit is 1.0 NM in the program's modes 12 and 13, 4.0 NM otherwise** (0x4A0188). Enroute the
mode reads 10, also in OBS mode; in an armed approach 12. 13 was not seen; that it is the active approach is an inference.

- Anticipation switched off on SET 4 in a turn: the next leg at once.
- The turn phase begins and ends in the same calculation when the condition holds at its start. The waypoint then changes at the lead point or the abeam
  line, with no turn.
- The same condition selects 36 s instead of 15 s for the alert.

An armed approach, the turn of 92 degrees left at the fix before the final approach fix, on course before (lead 0.68 NM):

| Beside the leg | What happened |
|---|---|
| 0 and 0.8 NM outside | normal turn at the lead |
| 2 NM outside | no turn, the waypoint changed 0.62 NM before it; alert 40.8 s before that |
| 2 NM inside | no turn, the waypoint changed at the bisector, 1.98 NM before it |

## 5. When the lead is worked out (read at 0x41DFDD)

When the next leg is taken, which is the end of the turn and not the change of the waypoint, with the on-course state of the calculation before; and at every
tenth calculation on a leg (0x41C808).

## 6. The cross track of a turn of no size (#624, flown)

118 kt, 90 degrees right, never on course, 2 NM outside, after the abeam line on a track halfway between the courses:

| Moment | XTK | Distance to the waypoint | Cross track to the next leg |
|---|---|---|---|
| turn starts | 1.99 | 1.98 | 0.03 |
| the waypoint changes at the bisector | 1.43 | 1.42 | 1.04 |
| 18 s later | 1.56 | 1.56 | 1.48 |
| the next leg is taken, abeam of the waypoint on it | 1.99 | 2.00 | 2.00 |

## 7. Limits
- The end of the turn of no size: the program compares strictly past the abeam line on the next leg.
- A lead at 4 to 5 NM in the active approach and an XTK of exactly the limit were not flown.
- The data base in use was not touched; the built one is not kept in this repository.
