# The nearest FPL 0 leg: nearer end and earlier leg on a tie (#553, #554) — short design

**Intent.** Activating FPL 0 (`Use?`, the EFB route, cancelling a Direct To, OBS → Leg, the first activation after a
power-on) and every FPL 0 edit in Leg mode (#551) pick "the leg nearest the aircraft". Today two rules disagree with the
KLN 89 and with each other:
- `ActiveWaypoint.findClosestLegIdx` measures a leg whose perpendicular foot lies outside it to its FROM waypoint
  (`segmentDistance`), even with the aircraft past its TO end (#554), and on an exact tie float noise picks the leg, so
  an out-and-back plan can activate the return leg for an aircraft on the outbound leg (#553).
- The edit check `isClosestLeg` measures to the nearer end (`segmentDistanceToNearerEnd`) and keeps the active leg on a
  tie within `TIE_TOLERANCE_NM`.

**Spec.** The KLN 89 trainer, 2026-11-30 (an agent check of about 85 minutes, `docs/kln89-trainer-record.md`, raw
report in `docs/kln89-trainer-data/2026-11-30/report-553-554.md`):
- A leg is measured to its **nearer end** where the foot lies outside it (high: past the last waypoint the unit took the
  last leg with the FROM flag in three geometries, where the FROM rule picks a leg 8 to 31 NM away; `Use?` 4, jump 3).
- On a tie the **earlier leg in plan order** wins (high: OSH GRB OSH, 12 positions on and beside the common track, `Use?`
  10, jump 8, edit 2, heading and track irrelevant). It wins over the active leg too, also at an FPL 0 edit (medium: an
  append and a delete with the return leg active both turned to the outbound leg). The 2026-11-29 abeam window edits
  agree: there the active leg was also the earlier one.
- "`Use?` starts on the first leg" is ruled out (BAE → OSH, the second leg of C29 BAE OSH FAH, was chosen).

**Goals.** One rule for every activation and the edit check: the leg nearest the aircraft measured to its nearer end
outside the leg, the earlier leg on a tie within `TIE_TOLERANCE_NM`. An edit keeps the active leg (and its turn state)
only where it is the leg that rule picks. **Non-goals:** the off-leg sequencing in `NavCalculator.tickOffLeg` keeps
`segmentDistance` (both measures sequence at the abeam line; trainer 2026-10-20). The trainer's immediate sequencing
after an activation at GS 0 (our sequencing needs more than 2 kt) and the history-dependent window result with turn
anticipation on (low confidence) are recorded, not modeled. **Anti-goal:** an activation that depends on float noise or
on the heading.

**Approaches.**
1. *One rule for activation and edits (picked by the maintainer).* `findClosestLegIdx` measures with
   `segmentDistanceToNearerEnd` and replaces the minimum only when a later leg is nearer by more than
   `TIE_TOLERANCE_NM`; `isClosestLeg(legs, idx)` becomes `findClosestLegIdx(legs) === idx`. Matches all trainer data.
   Cost: on an out-and-back flown on the return leg, an FPL 0 edit turns the unit to the outbound leg (as the 89 did);
   and on the outside of a turn past the bisector, while both legs are still as far as the waypoint, an edit
   re-activates the inbound leg and relies on the next calculation to sequence again (not flown in the trainer).
2. *Activation only.* Keep the edit check's "the active leg wins a tie" and file the edit finding as a new issue.
   Smaller, but keeps a known difference from the 89; rejected.

**Design.**
- `findClosestLegIdx`: nearer-end measure, `dist < distMin - TIE_TOLERANCE_NM` to replace. Doc comment cites the
  2026-11-30 check (both findings).
- `isClosestLeg`: delegates to `findClosestLegIdx`; its doc comment and the #551 comments on the tie are reworded (a tie
  goes to the earlier leg, which was the active leg in the 2026-11-29 window runs).
- `SequencingGeometry`: the `segmentDistance` comment no longer names the leg search; `segmentDistanceToNearerEnd`
  names both users. `NavCalculator.tickOffLeg`'s comment drops "the measure of findClosestLegIdx".
- Commits on `closest-leg-553-554`: the trainer record and report first (both fixes cite it), then `fixes #554`
  (measure), then `fixes #553` (tie rule, the edit check). #554 lands first: once `isClosestLeg` delegates to
  `findClosestLegIdx`, the latter must already measure to the nearer end, or the #551 abeam window edits would break.
- `docs/architecture.md`: the `activateFpl0`/`isClosestLeg` paragraph and the `tickOffLeg` line that call
  `segmentDistance` the measure of `findClosestLegIdx`.

**Tests.**
- Unit (`test/unit/data/flightplan/ActiveWaypoint.test.ts`): the `it.fails` pins of #553 and #554 become plain `it`.
  #553: sample the out-and-back positions with `activateFpl0` (as the edit test does), and an edit with the return leg
  active turns to the outbound leg (trainer E1/E2). #554: past the last waypoint, the last leg wins against a middle leg
  that is nearer than the last leg's FROM waypoint (trainer B2a geometry, scaled to the harness). The out-and-back edit
  test and the abeam window tests keep passing; their comments say why (earlier leg = active leg).
- Recheck and reword where needed: the #41 unit and render characterizations, the #121 arc test at the 040 radial (the
  arc leg now counts its distance to Q, about 7.9 NM, against 7.7 NM for Q to R), the #34 tests.
- Flight stage: an edit on the outside of a turn, past the bisector, still as far from the waypoint on both legs, ends
  on the next leg within a calculation or two (approach 1's risk). If it does not, stop and report.

**Amendment (2026-11-30, after a second trainer check).** Approach 1 as first built broke the #408 a8 flight test: an
edit right after the bisector sequencing of an abeam turn, while the inbound and the active leg still tie at the
waypoint just sequenced, re-activated the inbound leg, and the re-sequencing lost the run-out (XTK jumped about 1.9 NM).
At the maintainer's request the KLN 89 was checked for exactly that (`docs/kln89-trainer-data/2026-11-30/report-edit-after-bisector.md`):
the active waypoint, the DTK and the run-out on line 2 went on unchanged through such edits (high, 3 runs). So the edit
check keeps the active leg also where it ties with the chosen leg at its own from waypoint (`isClosestLeg`); a tie
along the leg, as on an out-and-back, still goes to the earlier leg. Activation is unchanged.

**Left to the builder.** Comment wording; the exact positions of the new tests; where in the record the block goes.
