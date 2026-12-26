# The lead of a turn (#612, #615) and the waypoint alert (#613)

Both units; core code. Branch `turn-lead-alert-612-613-615`, forked from `kln89`. Approved by the maintainer on 2026-12-26.

## Why and evidence

Three rules for turns differ from the real unit. The KLN 89 trainer, 2026-12-26: read in its program and flown between straight
legs (`docs/kln89-trainer-data/2026-12-26/report-straight-turns.md`, sections 3 and 4). Guide pages: KLN 90B 4-8, 4-9; KLN 89 4-9, 4-10.

**Not a goal:** the rule off course, the least ground speed of 50 kt and the bisector with turn anticipation off (#614, #611, #616), and
the circle of a turn at a DME arc (#605), which keeps its radius and has no cap by a leg's length.

## Approaches

One sensible way: copy the three rules and keep the roll-in (the ruling of 2026-10-20). Leaving any of them as it is would keep a known
difference for no gain.

## The rules

- **#612, the cap:** the lead is at most half of the shorter of the inbound and the outbound leg, and 60 s of ground speed as before. An
  arc's length counts along the arc.
- **#615, small turns:** the planned bank is the smallest of the standard-rate bank, 25 degrees and the turn angle, and at least 3
  degrees. The radius and the roll-in follow from it.
- **#613, the alert:** before a turn it starts `15 s + bank / 3` ahead at the closure along the leg, with the bank in degrees that the turn's
  circle needs at the closure, at most 25. This also holds for the circles at a DME arc. A fly-over waypoint gets 36 s with turn anticipation on,
  too. The other times stay: 15 s without a turn and on the abeam plan, 36 s with anticipation off, above 175 degrees and off the leg.
- **My call, approved:** the time counts back from where our turn starts, the roll-in included, so that the warning before the change of the
  desired track is the trainer's.

## Plan

Three commits, each with its tests and documents: `fixes #612`, `fixes #615`, `fixes #613`. Built in the session by one implementer, then a
fresh reviewer with mutations of their own.

1. `turnLead(groundspeed, turnAngle, inboundLeg, outboundLeg)` in `SequencingGeometry.ts`; `NavCalculator` passes the length of the next leg's
   path. Tests: the trainer's flown leads as literals (14 and 1 NM, 1 and 14, 14 and 3 at 150 degrees, 14 and 4 at 120 degrees and 239 kt); in the engine a short
   outbound leg, an outbound arc for an aircraft too fast for its circle.
2. `plannedBank(groundspeed, turnAngle)` in `SequencingGeometry.ts`, used by `turnLead` and the roll-in. Tests: the trainer's radii (5 and 10 degrees at
   119 and 239 kt), the floor, no change from the standard-rate bank on.
3. `isAlertWithTurn` takes the turn's radius; the fly-over branch its 36 s. Tests: the trainer's times at 60, 119 and 239 kt, a capped turn, the circle at
   an arc, a fly-over against a waypoint without a turn. The older tests of the 20 s get derived numbers.

**Review focus:** a next leg of no length or shorter than the roll-in; a turn angle of 0; two short legs in a row; the alert of a turn that is
already due when its leg becomes active; an edit that changes the next leg's length during the alert or the turn.
