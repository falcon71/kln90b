# A DME arc entry and a Center waypoint moved on the SUP page (#510, #541) — design

Date: 2026-11-26. Short design for a small change; approved by the maintainer in the brainstorming session.

## Intent

Both issues come from the SUP page moving an `XY` waypoint while something else still holds data derived from where
it was. In #510 the waypoint is the entry of a DME arc in FPL 0: a distance or position edit takes it off the arc's
circle, and the turn calculation (`NavCalculator.ts`, `circle.bearingAt(entryFacility)`) throws on every tick. In #541
it is a Center waypoint: CTR 2 shows its new latitude and longitude next to the radial and distance of the old
position. The two fixes are independent, one commit each.

## Evidence

- KLN 89 trainer, 2026-11-26, third check (docs/kln89-trainer-record.md): the arc intercept is an approach terminal
  waypoint, found by no user or intersection page. ACT 1, ACT 2 and the FPL 0 row show it, but none of its position,
  radial or distance fields takes the cursor. The only change is `MOVE?` (6-17..6-18), which recomputes it on the arc.
  The database arc start behaves the same (high).
- AVsoftech KLN 90B trainer, same date, unreliable: after a Center waypoint was moved on SUP, CTR 2 kept all of its old
  values, latitude and longitude included (low). The Pilot's Guide (5-25..5-27) does not cover the case.

## Goals, non-goals, anti-goals

- Goal (#510): no edit on the SUP page can take an arc entry off its arc; the error window never appears.
- Goal (#541): CTR 2 shows each Center waypoint as CTR 1 computed it, so its VOR, radial, distance, latitude and
  longitude always belong together.
- Non-goal (#510): hiding the arc entry from the SUP page altogether, as the 89 does. That needs a change to how the
  facility loader finds `XY` waypoints, and the crash does not need it.
- Non-goal: projecting an off-circle entry onto the arc in the navigation code.
- Anti-goal: a change of `MOVE?` or of how arc entries are made, or of the SUP edits of any other user waypoint.

## Approaches

#510:
- **A. The SUP page shows an arc entry of FPL 0 read-only (chosen by the maintainer).** RAD, DIS, LAT and LON take no
  cursor, as for a database waypoint. Matches the 89, where nothing moves the intercept but `MOVE?`.
- B. Lock DIS, LAT and LON and keep RAD on the arc VOR. No source for it, and since #490 the page's Ref is the nearest
  VOR, so RAD could also leave the arc.
- C. Allow every edit and project the entry onto the circle wherever it is used (turn calculation, `ActiveWaypoint`,
  `segmentDistance`, the Super NAV 5 drawing). The most code and the least faithful.

#541:
- **A. CTR 2 shows the computation as made (chosen by the maintainer).** The only evidence, weak as it is, says so.
- B. CTR 2 computes the radial and distance from the VOR and the current position when it draws. No source for it.
- C. The SUP setters recompute the stored `reference1Radial`/`reference1Distance`. Needs an async VOR load in the
  setters and reaches REF waypoints too.

## The design

1. **#510** — `SupPage.redraw` makes RAD, DIS, LAT and LON read-only when the facility is the entry of an arc in FPL 0:
   some leg of `props.memory.fplPage.flightplans[0]` has `arcData` whose `entryFacility` has the same ICAO
   (`ICAO.valueEquals` on `icaoStruct`). REF stays editable, as for a database waypoint. The setters need no guard of
   their own, because a read-only field never calls them. A comment cites 6-17 and the trainer check.
2. **#541** — `CenterWaypoint` (`Ctr1Page.tsx`) keeps the values of the computation: the latitude and longitude, next
   to the VOR, radial and distance. They are copied when the list is collected (for a new waypoint the intersection,
   for an existing one its current position, which equals the intersection because that is how it was found).
   `Ctr2Page.redraw` shows those copies instead of reading `wpt.wpt.lat`/`lon` (and the `reference1*` fields, if the
   builder copies them too, so that a later edit of the facility cannot reach the page).

## Left to the builder

- The tests: #510 at the render stage (SUP page of an arc entry in FPL 0, cursor skips the four fields), #541 at the
  render stage (the issue's reproduction: CTR 1 computes and inserts, the waypoint is moved on SUP, CTR 2 shows the old
  latitude). Before the fix each test fails; the issue's own reproduction is the model.
- Whether to copy the VOR, radial and distance into `CenterWaypoint` as well, or only the position.
- The helper's name and where it lives.
