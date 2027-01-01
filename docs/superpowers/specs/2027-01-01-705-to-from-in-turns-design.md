# TO/FROM in turns (#705)

Approved by the maintainer on 2027-01-01. Branch `fix-705-to-from-in-turns`. Evidence: the blocks "2026-12-30, TO/FROM in anticipated turns" and
"2027-01-01, TO/FROM in the cases left open" of [the trainer record](../../kln89-trainer-record.md).

## Intent

A pilot sees TO from the approach to a waypoint until it is sequenced, also in a turn of 90 degrees or more, and FROM only behind a waypoint that the
unit does not sequence. Both units, from one rule in the core. For the KLN 90B there is no evidence of its own; it follows the trainer.

**Non-goals:** any change of when a turn starts, a waypoint is sequenced or the alert runs. The KLN 89 trainer's line behind an arc that ends the plan.
The flagged TO/FROM of a last leg without length and without a leg before it (#120).

## The rule

- **FROM** only if the active waypoint has no next leg and the aircraft is past its abeam line: the bearing to it more than 90 degrees off the course. **TO** in every
  other case with a course, also right on the waypoint (#426). **None** while flagged, as now.
- **No next leg:** the last waypoint of FPL 0, the missed approach point, a Direct To outside FPL 0, or OBS mode.
- **The decisions keep today's comparison** under a name of its own, "past the abeam line": the abeam turn, the sequencing without a turn and the alert before a turn.
- **The other readers keep `toFrom`:** OBS to Leg, the Direct To pages at the MAP, and the KLN 89's VNAV behind a waypoint the unit does not sequence. They ask about the
  cases in which FROM is still possible. VNAV with an offset no longer takes the waypoint for passed in a turn.
- **A consequence:** below 2 kt nothing is sequenced, so an aircraft standing behind a waypoint with a next leg now shows TO.
  The trainer shows TO there as well, but of the next leg: it sequences also at 0 kt (seen 2027-01-01), which is a deviation of ours of its own.
- **The KLN 89's output loses its band** of 85 degrees and the value -1 (the maintainer, 2027-01-01, in place of 2026-12-07 and 2026-12-15): in the trainer it is one bit, which
  changed with the triangle at 90 degrees. `L:KLN90B_HSI_TF_FLAGS` is 0, 1 or 2 in both units. Right on a waypoint it is 1, where it was 0.

## Approaches

1. **The rule of the trainer, with the old comparison kept for the decisions (chosen).** One condition; nothing else of the engine moves.
2. TO while a turn is flown, the comparison otherwise. Smaller, but FROM stays on an arc with more than 180 degrees ahead.
3. The signed along-track distance instead of the angle. The program does so, but on an arc and off the plane the decisions would move.

For the band: dropped (chosen), or kept where FROM is possible, which would blank the indicator while NAV 1 shows a triangle.

## Left to the builder

Names, and the wording of the documents. `onArc` exists only for the band and goes with it.
