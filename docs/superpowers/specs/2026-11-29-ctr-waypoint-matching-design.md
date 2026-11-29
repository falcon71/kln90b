# CTR 1: each crossing matches its own Center waypoint (#549)

## Intent

When CTR 1 is computed again, every Center crossing should find the Center waypoint that an earlier insertion put on
it, and only that one (5-27). On an out-and-back plan (KAAA, BGD00, KBBB, BGD01, KAAA), CTR 2 currently lists BGD00
twice and never lists BGD01, because `getWaypointIfExistsInFpl` returns the first user waypoint of the whole plan that
lies within 1 NM of the crossing.

## Approaches

- **A. Leg ends only (picked by the maintainer).** A crossing matches only a user waypoint at one end of its own leg
  (`route[legIdx - 1]` or `route[legIdx]`) that lies within `SAME_WAYPOINT_DISTANCE`. When both ends qualify, the
  nearer one wins, and a plan entry that an earlier crossing of the same computation already claimed is skipped (the
  claim is the place in the plan, so a waypoint the plan holds twice serves a crossing at each place). With
  no match a new waypoint is created.
- **B. Leg ends, then the nearest unclaimed user waypoint anywhere in the plan.** Rejected: a user waypoint that is
  not on the crossing's path cannot be that crossing's Center waypoint, but B would still take it.

## Why A works after plan edits

The match uses the current route, not indices from an earlier computation. A Center waypoint is a point of the
route, so the path passes through it. `cleanup` in `services/AirspacesAlongRoute.ts` merges the hits on a route
waypoint into one crossing whose `legIdx` is a leg that ends or starts there. So a waypoint added anywhere, before
or beside it, never separates a Center waypoint from its crossing. When the Center waypoint is deleted, its crossing
gets a new one.

## Goals and non-goals

- Goal: every crossing is listed once, with its own waypoint, also after waypoints are added in front of it.
- Non-goal: changing the crossing search, the 1 NM tolerance, the room check or the insertion.

## Tests (render, `test/render/pages/right/Ctr1Page.test.ts`)

- The `#549` pin becomes a normal test: KAAA, KBBB, KAAA is computed and inserted, then computed again, and CTR 2
  lists BGD00 FW-ABQ and BGD01 ABQ-FW, neither of them new.
- New: the same plan with a waypoint added at the front after the insertion is computed again. Both Center
  waypoints are still matched, neither of them new, and the plan is unchanged. The added waypoint must not create a
  crossing of its own in `centerWorld()`; the builder picks one that doesn't.

## Left to the builder

- How the claim set is kept (settled in review: by the index in the plan, not by the facility object).
- The order of the claim and distance checks.
