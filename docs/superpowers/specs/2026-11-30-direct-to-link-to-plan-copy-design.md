# A Direct To outside FPL 0 links to its target when an edit adds it (#555) — short design

**Intent.** A Direct To to a waypoint outside FPL 0 flies that waypoint on its own (4-10, 4-11). When an edit of FPL 0
then adds that waypoint to the plan, the KLN 89 moves the Direct To onto the new plan copy: the copy gets the arrow, ACT
shows its number, and the plan resumes after it. Ours keeps the Direct To outside the plan, because
`ActiveWaypoint.assertToMatchesFplIdx` returns at once while the active index is -1.

**Spec.** No manual page covers an edit that adds the target; 4-10 and 4-11 say a Direct To to a waypoint of FPL 0
resumes the plan after it. The KLN 89 trainer, 2026-11-30 (`docs/kln89-trainer-record.md`, two blocks):
- a STAR load that added the airport linked the Direct To (2 runs, #552 check);
- a hand insert or append of the target linked it, wherever it went in the plan (5 of 5, high), and so did the same edit
  in OBS mode, the course unchanged (2 of 2, high); OBS to Leg then went on to the plan copy on the TO side as for any
  active plan waypoint (#495);
- a second copy inserted later left the Direct To on its copy (2 runs); deleting the linked copy moved it to the other
  copy (as #544 already does);
- inserting a different waypoint kept the Direct To outside (control).

So one rule covers every observation, and it is also what our own D-> does (`directTo` takes the first plan copy): a
Direct To is never outside the plan while its target is in FPL 0.

**Goals.** After any FPL 0 edit, a Direct To outside the plan (Leg or OBS mode) links to the first copy of its target in
FPL 0, found by ICAO, as the #544 branch finds a remaining copy. The from point and the path stay, so the DTK does not
change (the trainer at GS 0 cannot tell; the design's call, as #544). The leg after the target is set as for any
Direct To to a plan waypoint (`assertFollowingLegUnchanged`).

**Non-goals.** The 3 to 9 s before the 89 shows the link, and its arrow drawn briefly at the old row index: no rule was
found for the delay, and #544's move is not delayed either. USE? in Leg mode already cancels the Direct To (#503) and is
not touched.

**Anti-goals.** Linking on an edit that does not add the target (the control run); moving a Direct To that is already
on a plan copy to another copy (the instance check of the #544 branch keeps it); a search on every call of
`getActiveFplIdx` when FPL 0 was not edited.

**Approaches.**
1. *One rule in `assertToMatchesFplIdx` (picked).* Before the early return for index -1: when FPL 0 was edited and a
   Direct To is active outside the plan, look up its target in the legs and link it. Reaches every edit path at once:
   hand insert and append, the STAR load that adds the airport, our approach load that adds the airport (the 89 adds
   none, #536, so this is by analogy), and USE? or the EFB route in OBS mode (by analogy).
2. *Link at the call sites (insert, STAR load).* Misses the approach load, USE? in OBS mode and any later edit path;
   duplicates the lookup. Rejected.
3. *Model the 89's delay.* No rule to model, see non-goals. Rejected.

**Calls of the design** (not flown in the trainer): the first copy when one edit adds the target twice; the from point
kept; the approach load and USE?/EFB in OBS mode linking by the same rule.

**Tests.** The `it.fails` pin of #555 in `test/render/pages/right/Apt7Page.test.ts` becomes a plain `it`. New tests
next to the #544 tests in `test/render/data/flightplan/ActiveWaypoint.test.ts`: a hand insert in the middle of FPL 0, an
append at the end, the same insert in OBS mode with the course kept and OBS to Leg going on to the plan copy, a second
copy inserted in front of the linked one (the arrow follows its copy), and the control insert of another waypoint (the
Direct To stays outside). The #552 kept-ACT-page tests already cover the page side.

**Commits.** The trainer record block, its raw report and this design in a `references #555` commit; the fix with its
tests and comments in one `fixes #555` commit.
