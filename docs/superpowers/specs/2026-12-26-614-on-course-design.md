# The on-course rule (#614, #611, #616, #621, #622, #624): design

Date: 2026-12-26. Branch: `on-course-614`. Approved by the maintainer on 2026-12-26 with both additions (the 1.0 NM limit of the approach
modes and #624). One `fixes #NN` commit per issue. It concerns the core's `NavCalculator`, so both units.

## 1. Intent

Whether a turn is anticipated beside the leg followed rules fitted to flights of October 2026: a gate of 83 s of ground speed, a check
below 1.0 NM, and a separate rule beyond 4.0 NM. The KLN 89 trainer's program has one rule that explains all of them. The units take it over.

## 2. Evidence

`docs/kln89-trainer-data/2026-12-26/report-straight-turns.md` (sections 1, 2, 4), and `report-on-course.md` beside it for the points it left open.

## 3. Behavior

### 3.1 The on-course state (#614)
- One state for all legs, `NavState.onCourse`. **On:** cross track below 5.0 NM (below 1.0 NM while it is off) and the track less than 60 degrees
  from the desired track, all strict.
- Worked out at the end of every calculation from the XTK shown and the course of the path it belongs to: the leg, the OBS course, the tangent of a turn's
  circle, and for a turn of no size the direction at a right angle to the waypoint.
- Never reset by a sequencing, a Direct To, an edit or a jump. Off after a power-on. Kept while there is no track or no cross track (standstill, no
  fix, self-test): the design's call.

### 3.2 The lead (#614, #611)
- `ActiveWaypoint.turnPlan` stays: `AT_LEAD` with the state on **and more than 50 kt**, otherwise `AT_ABEAM`.
- Decided when a leg becomes active, at an edit of FPL 0, at the end of a turn, and at every tenth calculation of a counter that runs free; not during a
  turn. The state of the calculation before counts.
- The size of the lead follows the ground speed in every calculation (the design's call; the trainer: every tenth). The 50 kt are compared with
  the ground speed (the design's call; at a leg change the trainer takes its component along the leg just left).
- `AT_ABEAM`: the turn of no size at the abeam line, or the sequencing at the bisector on the inside, as before.

### 3.3 The end of a turn, and the limit (#614)
- The limit is 4.0 NM of cross track, and **1.0 NM in the approach modes** ARM and APR (Leg mode).
- A turn ends in the next calculation once the XTK shown exceeds the limit, or once turn anticipation is switched off. Its waypoint is then sequenced,
  if it was not yet, and the next leg is flown.
- With the leg's cross track above the limit where the turn would start, no turn is started: the waypoint is sequenced there. No turn, so no roll-in:
  at the lead itself, or at the abeam line.
- `tickOffLeg` and its nearest-segment test go.

### 3.4 The bisector (#616, #621)
- With turn anticipation off it sequences too, beside the abeam line; not at a fly-over, a turn above 175 degrees or on a Direct To. On an arc with the
  forward crossing of #591. Without a turn nothing holds it back, so a long arc after a sharp turn is dropped, as the real unit does (flown
  after the review, 2026-12-26).
- It does not count while the turn onto the active leg is still flown. The start of the waypoint's own turn may still replace that turn (the roll-in can
  reach into it).

### 3.5 The alert (#614, #622)
- 15 s, or 36 s with anticipation off or a cross track above the limit; at a lead plus a third of the bank. Fly-overs and turns above 175 degrees always 36 s.
- Always at the closure along the leg, to the start of the turn or the abeam line; in OBS mode along the OBS course.
- On the inside it needs no exception: the bisector normally comes before the alert is due.

### 3.6 The XTK of an abeam turn (#624)
- The turn of no size stays on the turn stack through the sequencing, until the aircraft is abeam of the old waypoint on the new leg. So the XTK stays the
  distance to the waypoint. The run-out goes.
- A turn left over from a waypoint does not outlive the next one: it is dropped when that is sequenced without a turn of its own.

## 4. What becomes of the earlier calls

| Call | Now |
|---|---|
| 2026-10-29, 3.1: the drift case (the lead is lost beyond the gate) | Reversed: the lead stays up to 5 NM (flown) |
| The floor of the gate, 1.0 NM | Gone with the gate; 50 kt and below has no lead |
| A jump of the position | No hook: the state carries over, the limits meet the new cross track |
| A jump into the gate keeps the abeam plan | Holds, as a consequence: off stays off above 1.0 NM |
| The check every 12 s | Every tenth calculation |
| An edit keeps an abeam plan (#408, #440) | Decided again with the state carried over, which gives the same |
| 2026-10-20, 3.2 and 3.4: the off-leg regime | Gone; its observations follow from 3.3 and 3.4 |
| 2026-10-20: the 4.0 NM are the same in approach | 1.0 NM in the approach modes (flown armed, read for APR) |
| The roll-in before a turn between straight legs | Stays, except where no turn is started (3.3) |

## 5. Approaches
- **A. One state in place of the fitted rules (chosen).**
- **B. Only a new gate, the off-leg rule kept.** Smaller, but two rules the trainer does not have, and wrong at 4 to 5 NM on course.
- **C. A, and the size of the lead frozen for ten calculations.** Closer, but more state for a difference nobody sees.

## 6. Not modeled
- The nearest-leg search every ten calculations, which never ran in the trainer.
- The flag for a turn that needs more than 25 degrees of bank.
