# ACT page, D-> copies and OBS to LEG off the plan (#491, #493, #497, #544)

Date: 2026-11-27. A small change: four issues, each one commit. The trainer checks go into
`docs/kln89-trainer-record.md` as one new dated block, in the #491 commit.

## Evidence

The KLN 89 trainer, 2026-11-27, FPL 0 MSN BAE FAH GRB (with a second BAE as waypoint 5 for #493), each case two to four
runs. The missed approach case of #493 could not be tested (no suitable approach in the demo database).

## #491: not a bug (the maintainer, 2026-11-27)

The 89's ACT page keeps the waypoint it shows over a sequence, with its plan number; only the active arrow goes. A page
scanned to another waypoint stays there too, and leaving the ACT group and coming back shows the new active waypoint.
The 90B code already does this (`ActPagePage.getExpectedActiveWaypoint` compares against the waypoint at the page's own
index).

- No code change. Record the check in `docs/kln89-trainer-record.md` and add a render or flight test that holds the
  behavior: after a sequence the ACT page still shows the old waypoint with its number and no arrow, and a page shown
  anew shows the new active waypoint.
- Commit `references #491 …`; the maintainer closes the issue as not planned.

## #493: D-> keeps the copy by its place in FPL 0

On the 89 a plain D-> and ENT keeps the active copy, and a D-> from an ACT page activates the copy with the plan number
that page shows, also when another copy of the ident is active.

- Approach (the only sensible one): `DirectToPage.getDirectToSuggestion` returns a `FlightPlanWaypint` (facility plus
  FPL 0 index), as the FPL 0 cursor already does, for
  - the ACT page (its FPL 0 index; none for a Direct To outside the plan),
  - the Super NAV 5 window (its leg index in FPL 0),
  - the active leg (`getActiveFplIdx()`), and at the MAP on the FROM side the following leg (active index + 1).
- `performDirectTo` already uses the index when the facility still matches the leg there, and `directTo()` (first
  occurrence) stays for a typed ident or another waypoint page. Rejected: making `directTo()` prefer the active copy, which
  would be wrong for the ACT page scanned to the other copy.
- The MAP default is not trainer-checked; it follows from the same rule (the leg after the MAP is the missed approach).
- Tests: the reproduction of the issue (second copy active, D->, ENT keeps index 4), the ACT page scanned to each copy,
  Super NAV 5, and the MAP default.

## #497: OBS to LEG on the FROM side re-orients on FPL 0 for any active waypoint

On the 89 (three runs) the off-plan waypoint is dropped and the FPL 0 leg nearest the aircraft becomes active, with its
DTK, TO, the deviation kept, no Direct To symbol; a D-> GRB before the off-plan D-> was not restored. With FPL 0 empty no
waypoint is active afterwards (three runs).

- Approach: in `ModeController.switchToEnrLegMode`, drop the `getActiveFplIdx() !== -1` condition of the FROM branch.
  `activateFpl0()` already flags (no active waypoint) for a plan of fewer than two legs.
- Tests: the reproduction of the issue (active leg of FPL 0 nearest the aircraft, not a Direct To, TO) and the empty
  FPL 0 (no active waypoint). The TO side stays as it is (the 89 keeps the off-plan waypoint, as the code does).

## #544: deleting the Direct To target while another copy remains

A follow-up trainer run (2026-11-27). Deleting the only copy of the target keeps the Direct To outside the plan, as the
code does (4 of 4 runs, the comment on #67). Deleting a copy while another copy of the same waypoint remains moves the
Direct To to that copy, earlier or later in the plan, with the DTK unchanged and whatever the position (4 runs). In one
run the aircraft was already past the remaining copy, and the unit went on to the leg after it (1 run).

- Approach: in the Direct To branch of `ActiveWaypoint.assertToMatchesFplIdx`, when `legs.indexOf(this.to)` is -1, take
  the first leg with the same ICAO and keep the Direct To on it, with the same `from` and path, by setting the index and
  `to`, as the branch already does for a moved target. A Direct To outside the plan stays outside only when no copy
  remains. Rejected: re-running `directTo()`, which would make a new from point and change the DTK.
- My call: the first remaining copy when two or more remain (not observed). The sequencing past a copy already behind
  the aircraft is left to the existing sequencing, not coded.
- Tests: both trainer cases (a later copy deleted → the earlier one is active; an earlier copy deleted → the later one
  is active, at its new index), the DTK unchanged, and the single-copy case still outside the plan.

## Not a bug

The 89 also activated the leg after a Direct To target after a SET 1 re-initialization. That was the trainer moving its
simulated aircraft, which the 90B's SET 1 cannot do, and it acts like a relaunch, which the unit already models (#422).
