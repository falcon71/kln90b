# CTR 1: a computation on a plan with Center waypoints keeps them (#508)

Date: 2026-11-29. Size: a small change.

## Intent

Computing CTR 1 again on a plan that already holds Center waypoints must find those waypoints again and offer only the
crossings that have none. Today a recomputation can drop an inserted waypoint from CTR 2 and offer a new one at the
same place (sometimes with its Centers swapped), so the pilot gets duplicates and uses up user waypoint names.

## Evidence

- Pilot's Guide 5-25 to 5-27: an existing Center waypoint is listed on CTR 2 without `new` (figure 5-97) and is not
  inserted again.
- The maintainer, AVsoftech KLN 90B trainer (unreliable, but the only 90B source for this), 2026-11-29:
  - KAPA, ANW01, ALS, DEN, PHP01, KAPA computed again shows `NO NEW CTR` / `WPTS FOUND` on CTR 1 (rows 3 and 4 of the
    right page);
  - after a plan change it offers new waypoints only for the changed segments and leaves the old ones alone;
  - with `CTR WPT INSERTION COMPLETE` shown, adding a waypoint to the plan or deleting one (also a Center waypoint)
    resets CTR 1 to `PRESS ENT TO COMPUTE CTR WPTS`; cancelling the waypoint confirmation page does not.
- Reproduced in the render stage with slanted Center boundaries and slanted legs: in about a third of random
  geometries the recomputation offers `GCK01` (or `BGD01`) at the place of the inserted `GCK00` and does not list
  `GCK00`, or drops `GCK00` from the list entirely. Cause: an inserted waypoint lies on the boundary at a leg end;
  `BoundaryUtils.getIntersections` (flat line intersection) then hits that point on both legs, on one, or on neither,
  depending on rounding. `cleanup()` in `AirspacesAlongRoute.ts` tracks the "from" Center by walking the crossings in
  order, so a missed or repeated hit at a leg end gives a wrong or missing crossing, and `getWaypointIfExistsInFpl`
  in `Ctr1Page.tsx` matches only exactly equal coordinates.

## Goals

- A recomputation lists every Center waypoint the plan holds once, without `new`, and offers new waypoints only for
  crossings that have none.
- Every crossing's from and to Centers are right, also at a leg end.
- A computation with no new crossing shows `NO NEW CTR WPTS FOUND` and ENT does nothing there; CTR 2 still lists the
  existing waypoints.
- After `CTR WPT INSERTION COMPLETE` (and after `NO NEW CTR WPTS FOUND`), an edit of the plan resets CTR 1 to the
  compute prompt, as the computed and the room-full states already do (#348). A cancelled edit does not.

## Non-goals

- No change to `BoundaryUtils`, which TRI, D/T and the airspace alert also use.
- No memory of earlier computations: the unit forgets a computation at every reset (5-26).

## Approaches

1. **Anchor on the plan's waypoints and take the Centers from position (chosen).** Crossings close together along the
   route merge into one, also across a leg end. Each route vertex between two legs is probed too, so a vertex on a
   boundary that both legs miss still gives a crossing. The from and to Centers come from the Center that holds a point
   just before and just after the crossing along the route, not from the walk. CTR 1 matches a plan user waypoint
   within a tolerance instead of exactly.
2. A tolerance match in `Ctr1Page.tsx` only (the issue's suggestion). Small, but a crossing the walk misses entirely
   stays missing from CTR 2, and its Centers can still come out swapped.
3. Remembering which legs changed since the last computation. Ruled out: the unit keeps no computation across a reset.

The maintainer picked 1.

## Design

- `airspaceIntersectionsAlongRoute` (`AirspacesAlongRoute.ts`), the new `cleanup`:
  - each half intersection gets its distance along the route (legs before it plus its distance from the leg start);
  - each interior route vertex is a candidate crossing at its own distance when the Center before it differs from the
    one after it and no half intersection lies within 1 NM;
  - candidates are grouped in route order, a group holding everything within 1 NM of its first member (the 1 NM of
    today's `areIntersectionsEqual`);
  - per group: the from Center holds a probe 0.5 NM before the group's first member, the to Center a probe 0.5 NM after
    its last. A probe steps along the leg in the same flat lat/lon geometry the intersection uses, and continues onto
    the previous or next leg when it passes a leg end; at the route's start or end it is that waypoint. The Centers
    are searched among the boundaries found for the route, compared by the four-letter name prefix as today;
  - a group whose two Centers are equal, or where a probe lies in no Center, gives no crossing. Otherwise the crossing
    is the group's first member, with its leg index.
- `Ctr1Page.getWaypointIfExistsInFpl`: a user waypoint of the plan within 1 NM of the crossing is that crossing's
  existing waypoint.
- `CtrState`: a new state `NONE_NEW` for a computation with no new waypoint. CTR 1 shows `NO NEW CTR` / `WPTS FOUND`
  on rows 3 and 4, and ENT is not accepted. CTR 2 lists the waypoints as in `CALCULATED`.
- `syncCtrState`: `DONE` and `NONE_NEW` reset to `FPL` when the legs change, like `CALCULATED` and `FULL`.
  `insertIntoFpl` records the legs after the insertion as `computedLegs`, so the insertion itself does not reset it.

## Tests

- Render, a slanted Center world (two of the reproduced geometries, one giving the duplicate and one dropping the
  waypoint): the recomputation shows `NO NEW CTR WPTS FOUND`, CTR 2 lists both inserted waypoints without `new` with
  their Centers, and the plan is unchanged.
- Render: the two existing `0 NEW WPTS` assertions become `NO NEW CTR WPTS FOUND` (a plan inside one Center, and the
  full plan whose Center waypoints are found again).
- Render: after `CTR WPT INSERTION COMPLETE`, adding a waypoint resets to the compute prompt; deleting a Center waypoint
  does too; opening and cancelling the waypoint confirmation does not.
- Unit (`AirspacesAlongRoute.test.ts`): a route vertex on a boundary gives one crossing with the right Centers.

## Left to the builder

- The column of `NO NEW CTR` / `WPTS FOUND` (my call: column 0, as the other CTR 1 texts; the maintainer checks it on
  the render screen against the trainer screenshot).
- Where the probe and grouping helpers live (in `AirspacesAlongRoute.ts` unless they grow).
