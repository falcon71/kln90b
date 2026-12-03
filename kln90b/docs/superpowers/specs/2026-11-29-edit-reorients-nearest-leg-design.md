# An FPL 0 edit activates the nearest leg (#551) — design

2026-11-29. Short design, approved approach "one rule".

## Intent

Emulate how the unit re-orients after a flight plan edit. In the KLN 89 trainer (2026-11-29, agent check, 32 edits in
9 cases), in Leg mode with a plan leg (FROM → TO) active, **every** edit of FPL 0 (append, insert or delete, behind the
active waypoint, in front of the FROM waypoint or at the far start of the plan, TO or FROM flag) made the leg of the new
FPL 0 nearest the aircraft active. The edit itself is the trigger: an edit far from the aircraft also moved it onto an
existing, unedited leg that was nearer (case 7, 2 runs). Where the active leg stayed the nearest, nothing changed, which is
all the earlier #440 and a7 runs saw. No message or status text accompanies it. It is the same re-orientation as `Use?`
(#538, #503) and a cancelled Direct To.

A Direct To (target in FPL 0 or not) and OBS mode keep their waypoint through any edit (case 8: 4 edits; case 9), and so
does the leg-less `→ WPT` state after OBS → Leg on the TO side, which the unit already models as a Direct To
(`directToFlightplanIndex`). The project's unit does all of this already; nothing changes there.

## Goals

- Any structural edit of FPL 0 with a plan leg active (not a Direct To, not OBS mode) activates the nearest leg
  (`findClosestLegIdx`, the existing segment distance).
- When the nearest leg is the active leg (the same TO leg instance with the same FROM leg instance), the leg is kept with
  its turn state: today's #440 handling of an edit in front (`followActiveLeg`) and the #408 check of the next leg
  (`assertFollowingLegUnchanged`) stay as they are, since the trainer confirmed them for that geometry.
- Otherwise the nearest leg is activated as a fresh leg (`activateFpl0`: turn stack and plan cleared).

## Non-goals and anti-goals

- No change to Direct To, OBS mode, `Use?`/EFB (`onFpl0Replaced`), sequencing, or the turn rules.
- No change to `segmentDistance`, which `findClosestLegIdx` uses (past the TO end it measures to the FROM end; that
  the KLN 89 measured otherwise at a `Use?` is #554).
- Failure: an edit with the aircraft on the active leg must not disturb its plan, its started turn or its alert (the
  tests of the #440/#408 trainer results must stay green unchanged).

## Approaches

1. **One rule (picked).** Every edit goes through the nearest-leg check; the #440 branches remain only for the case where
   the nearest leg is the active one. The separate "insert between FROM and TO activates the inserted waypoint"
   (`activateInsertedLeg`, 3f) is absorbed: in 3f the new leg 8T→8Q was about 1.5 NM from the aircraft and 8Q→8S about
   26 NM, so the nearest rule gives the same result. Needs an edit signal from `Flightplan`, because an edit further down
   the plan changes none of the legs `assertToMatchesFplIdx` compares today.
2. **Minimal.** The nearest check only where the active leg and its FROM leg are unchanged (the issue's suggestion).
   Rejected: it keeps two rules the new data contradicts (a front edit making a nearer leg re-oriented, 3 of 3; an insert
   between FROM and TO with another leg nearer would still activate the inserted waypoint).

## Decisions (the design's calls unless marked)

- The approach (maintainer, 2026-11-29).
- A tie between the active leg and another leg keeps the active leg (the trainer's tie in R7b was beaten by a clearly
  nearer third leg, so ties are unknown). Another leg must be nearer by more than 0.001 NM: on an out-and-back plan the
  return leg lies on the outbound one, and float noise alone would otherwise turn the active leg around at a far edit
  (found by the final review).
- Edits that count: insert, delete, delete of an arc, a batch insert (procedure load), a procedure removal by the pilot,
  the waypoint deletion that makes room in a full FPL 0 (#148). Procedure loads and removals were not flown; by analogy.
- Edits that do not count: an arc entry moved in place (`setArcEntry`, handled by `onArcEntryMoved`), a user waypoint's
  coordinates changed, and the procedure removal at a power-on after a long interruption (#423: not the pilot's edit, and
  the position is the one stored at the power-off). `load`/`loadLegs`/`loadInverted` are `Use?`/EFB and keep their own
  path; whether they also bump the signal does not matter.
- The check stays lazy, where it is today (`assertToMatchesFplIdx`, run from the getters), with the position of that
  moment, as the existing re-orientations do.
- The edit check measures each leg to its nearer end where the foot of the perpendicular lies outside it
  (`segmentDistanceToNearerEnd`). Found while implementing: with `segmentDistance` (to the FROM end past the TO end) an
  edit in the abeam window, past the active waypoint's abeam line but before its sequencing at the bisector, made the
  active leg look far and activated the next leg at once. A trainer check (2026-11-29, abeam check) showed the KLN 89
  keeping the active waypoint there, for a far edit (4 runs) and an insert after the waypoint (2 runs, the turn
  recomputed onto the new next leg and sequenced at its bisector); the two segment distances tie at the waypoint, and a
  tie keeps the active leg.
- Tests of earlier design calls that pinned the old rule were rewritten to the nearest rule (none was a trainer run): an
  insert between FROM and TO during the turn of the waypoint just sequenced now activates the leg into that waypoint
  again, and the unit then sequences onto the new leg (`nextLegEdit.test.ts`); an insert on the active leg behind the
  aircraft activates the leg from the inserted waypoint (`FlightplanUtils.test.ts`). The test of an abeam turn that had
  started and starts again onto the new next leg stays, now backed by the trainer check.

## Left to the builder

- The form of the edit signal (a counter on `Flightplan` compared with the last value `ActiveWaypoint` saw is the
  obvious one), and how the power-on removal is kept out of it.
- Turning the `it.fails` pin in `test/render/pages/left/FplPage.test.ts` (describe "appending a waypoint to the end of
  FPL 0") into a normal test, and adding tests at the cheapest stage for: a behind insert and a delete making a nearer
  leg, a front edit making a nearer leg, the far edit onto an existing nearer leg (case 7: a stale last leg flown past
  with the FROM flag), a farther new leg keeping the active leg, a Direct To and OBS mode kept, and the power-on removal
  not re-orienting.
- Comments citing the trainer check (2026-11-29, `docs/kln89-trainer-record.md`), replacing the #440 comments that call
  the front-edit and 3f behavior rules of their own.
- A new block in `docs/kln89-trainer-record.md` for the check, and a correction note on the 2026-10-28 #440 and
  2026-10-27 a7 conclusions (dated records stay as written; the new block says how they read now).
