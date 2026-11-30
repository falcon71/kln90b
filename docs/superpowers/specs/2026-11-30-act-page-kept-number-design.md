# A kept ACT page follows FPL 0 when its number goes stale (#552) — short design

**Intent.** The ACT page (4-10) shows the active waypoint with its number, the waypoint's position in FPL 0, or with no
number for a Direct To outside the plan. The page stores its own plan index when it is built, and on the 90B it can stay
on the right side while FPL 0 is edited on the left. A kept page must never show a number FPL 0 does not have for that
waypoint, nor drop or miss the number the active waypoint has, where a freshly selected ACT page shows the right one.

**What goes stale today** (`ActPagePage.tick`, the headless harness): the tick compares the shown waypoint with the leg
at the page's own index only while the unit has an active plan leg, and #545 added the case of a page past the end of
FPL 0. A Direct To slips through both:
- A: a Direct To outside the plan, its target then inserted into FPL 0 and the Direct To moved to that copy: the page
  keeps `›   KCCC` (fresh: `› 3 KCCC`).
- B: a Direct To to the last plan waypoint, which is then deleted (the Direct To stays outside the plan, #544): the page
  shows `  3 KCCC` (fresh: `›   KCCC`).
- C (found for this design): as B, but with a waypoint after the target, so FPL 0 still has a leg at the page's index,
  only another waypoint: the page shows `  3 KCCC` while waypoint 3 is KDDD (fresh: `›   KCCC`). The issue's suggested
  condition ("no leg at the page's index") misses it.
- Clearing all of FPL 0 under a Direct To to a plan waypoint gives B.
- D (found in the final review): a copy of the Direct To target inserted in front of it takes the page's index. The
  number still fits a KCCC, but not the copy the page showed: the page shows `  3 KCCC` (fresh: `› 4 KCCC`).

**Spec.** 4-10: the number is the waypoint's position in FPL 0. The KLN 89 trainer, 2026-11-30
(`docs/kln89-trainer-record.md`): the 89 never keeps an ACT page over an FPL 0 edit (procedure loads end on FPL 0, a
Direct To on NAV 1), so it cannot show the kept page; its freshly built pages show the current number or none, which is
what the fix makes a kept page show. The AVsoftech trainer's results were inconsistent and are not used. #491 (the
trainer, 2026-11-27) stays: over a sequence a kept page keeps the passed waypoint with its number and loses the arrow,
and a page scanned to another waypoint stays there.

**Goals.** A kept ACT page rebuilds on the active waypoint, as a fresh page, whenever its plan index no longer fits:
exactly one of the page and the unit is outside the plan, or both are in the plan and the leg at the page's index is not
the leg the page shows (none, another waypoint, or another copy of the same waypoint). **Non-goals:** a rebuild returns to ACT 1, as every rebuild does today; the 89 always
reopens ACT at ACT 1, and keeping the sub-page is not asked for. **Anti-goals:** breaking #491 or #294 (the arrow marks
only the copy whose plan index is active); a page that rebuilds on every tick.

**Approaches.**
1. *One index check in the tick (picked).* Replace `isPastEndOfFpl0` with a check of the page's index against FPL 0 and
   the unit's index, as in the goals. Covers A, B, C, the cleared plan and #545. No loop: after a rebuild the page's
   index is the unit's, so the check holds. #491 is untouched: there both are in the plan and the leg at the page's
   index is still the shown waypoint.
2. *The issue's narrow condition* ("no leg at the page's index, unless both are outside the plan"). Misses C; rejected.
3. *Derive the number every tick from the shown waypoint's position in FPL 0.* Breaks #491 (the kept passed waypoint)
   and #294 (duplicate copies); rejected.

**Design.**
- `ActPagePage`: `isPastEndOfFpl0` becomes `isPageIdxStale` (the page's plan index no longer fits FPL 0 and the active
  waypoint). The page keeps the FPL 0 leg it shows (`shownLeg`, set at the build and in `rebuildPage`) and compares the
  leg at its index by instance, as `ActiveWaypoint` follows its target: the legs keep their instance over FPL 0 edits,
  so this tells the shown copy from one inserted at its index (case D), which a waypoint comparison cannot. The
  tick's third condition calls it; the doc comments of `getExpectedActiveWaypoint` and the new check cite 4-10, #545,
  #552 and the 2026-11-30 trainer check.
- One commit `fixes #552` with the tests; the trainer record, its raw report and this design go in a `references #552`
  commit before it.

**Tests** (render, `test/render/pages/right/ActPage.test.ts`): the two `it.fails` pins of #552 (A, B) become plain `it`;
new tests for C (a Direct To target with a waypoint after it, deleted), for D (a copy inserted in front of the target)
and for a Direct To outside the plan that keeps its sub-page (no rebuild on every tick); the #545 and #491 tests keep passing unchanged.
