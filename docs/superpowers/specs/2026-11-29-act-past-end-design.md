# The ACT page follows the active last waypoint after a delete in front of it (#545) — short design

**Intent.** When the ACT page shows the active last waypoint and a waypoint in front of it is deleted, the page must
show the waypoint's new number with the arrow, as it does after an insert in front of it. Today it keeps the old number,
which FPL 0 no longer has, and loses the arrow.

**Cause.** `ActPagePage.getExpectedActiveWaypoint` compares the shown waypoint with the leg at the page's own index.
When FPL 0 has no leg at that index, it falls back to the active waypoint, which is the same waypoint, so the page is not
rebuilt.

**Approaches.** One sensible way, the issue's: treat an index past the end of FPL 0 as a mismatch, so the page is
rebuilt on the active index. A page scanned past the end by an edit then shows the active waypoint, as at a page change.
Keeping the fallback and comparing indexes instead would also touch the #491 behavior (the page keeps a passed waypoint
over a sequence, the KLN 89 trainer, 2026-11-27), which does not depend on this branch; rejected.

**Design.** With an active plan leg and no leg at the page's `activeIdx`, `tick` rebuilds the page on
`getActiveFplIdx()`. The path for `actualActiveIdx === -1` (a Direct To outside the plan) stays as it is. The builder
picks the cleanest shape (for example a separate check in `tick`), keeping `null` meaning "no active waypoint".

**Tests (render stage, `ActPage.test.ts`).** The `it.fails` pin `shows the new number of the active last waypoint with
the arrow (#545)` becomes a plain `it`. The #491 tests stay green.

**Left to the builder.** Code shape and comment wording.
