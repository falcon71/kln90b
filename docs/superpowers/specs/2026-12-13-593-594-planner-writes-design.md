# The planner's writes without an active waypoint (#593) and after a moved user waypoint (#594)

Both bugs are in core code that the KLN 90B and the KLN 89 run. Approved by the maintainer, 2026-12-13.

## Intent

The SDK flight planner (`kln90b` / `kln89`) mirrors FPL 0 for moving maps and other avionics. It should be written
exactly when what it holds changes: not once a second while nothing changes (#593), and also when a user waypoint it
holds moves (#594).

## Findings that shape the fixes

- **#593.** `NavCalculator.updateActiveLeg` calls `ActiveWaypoint.activateFpl0()` in every calculation tick while nothing
  is active. With fewer than two legs, or two of one waypoint, that returns `flag()`, which publishes
  `activeWaypointChanged` (-1) every time. The issue also says the last active waypoint is saved every second; it is
  not: `saveLastActiveWaypoint` saves only an active waypoint, and `flag()` has just set it to null, so that call in
  `flag()` never saves anything.
- The listeners of `activeWaypointChanged` are `WTFlightplanSync` and the KLN 89's `CourseMessage`. `CourseMessage`
  forgets its track at the first flag event. (As built: this design said its tick records no track while nothing is
  active. That is wrong in the hidden OBS mode, where the OBS course is a track; see "As built".)
- **#594.** Every page of both units that moves a user waypoint goes through `KLNFacilityRepository.update`, which
  publishes one `KLNfacilityrepo_sync` event of type `Update` with the facility.

## Approaches

**#593.** Gate the event in `flag()` on a change of state. The alternative, making `NavCalculator` not call
`activateFpl0` while it cannot activate, would duplicate `activateFpl0`'s rule of when a leg can be activated.

**#594.** Three were weighed:
1. **The writer listens to the repository's `Update` and rewrites when the facility is one the planner holds** (plan 0
   or the Direct To's legs, compared with `sameWaypoint`). Picked: one place covers every page of both units, and no
   listener sees a rewrite for an edit that does not concern the planner.
2. The writer rewrites at every `Update`. Simpler, but a frequency change of an unrelated user VOR would rewrite the
   planner, the kind of spurious write #593 removes.
3. The pages publish a change of the plans that hold the waypoint. About ten pages in two units, and every new page
   would have to remember it.

## Design

1. **`ActiveWaypoint.flag()`** still resets all state (`setActiveIdx(-1)`, from, to, Direct To) but publishes
   `activeWaypointChanged` only when the state was not already flagged before the call: `fplIdx` -1, `to` null and no
   Direct To. The `saveLastActiveWaypoint()` call goes, since it can never save.
2. **`WTFlightplanSync`** subscribes to `KLNFacilityRepository.SYNC_TOPIC`. On an `Update`, while it writes
   (`isWriting()`), it asks the content for the active index and rewrites the planner when one of the updated
   facilities is among plan 0's waypoints or the Direct To's legs. Any other sync type is ignored: an add or a removal
   that changes FPL 0 comes with `flightplanChanged`.

## Tests

- Core (`klncore/test/unit/data/navdata/NavEngine.test.ts`): the `it.fails` pin of #593 becomes a test; the first flag
  after an active waypoint still publishes once.
- Core (`klncore/test/unit/services/WTFlightplanSync.test.ts`): an `Update` of a held waypoint rewrites the planner with
  the new position; one of a waypoint the planner does not hold writes nothing; nothing is written with the option off.
- KLN 89 (`kln89/test/render/FlightplanMirror.test.ts`): the `it.fails` pin of #594 becomes a test.
- All tests of the three projects pass.

## Non-goals

- A remote `Update` from another instrument's repository is not applied by `onSyncEvent`; that is untouched here. The
  writer may hear one and then writes its own, unchanged content, which is harmless.
- No change to when the planner is written on any other event.

## Docs

`kln89/docs/architecture.md`, `klncore/docs/contents.md` and the comment in `kln89/src/KLN89BCore.ts` follow the fixes,
each in the commit of its fix. The roadmap's session 21 block and the session 21 design are dated records and stay as
written.

## As built

Two things the design missed, both found while executing it, and both relied on the repeated flag event that #593
removes:

- **The KLN 89's hidden OBS mode (#537) emptied and refilled its planner** only through that event: a switch between Leg
  and OBS without an active waypoint changes no active waypoint. The core's `ModeController` now publishes
  `obsModeChanged` (a non-cached `ModeEvents` event) when it switches sides, and the KLN 89, whose planner content reads
  the mode, writes its planner on it while nothing is active. The KLN 90B's content does not read the mode, so it does
  not subscribe.
- **The KLN 89's `CourseMessage` kept the OBS course of the hidden OBS mode as its last track** (found by the final
  review), so the next Direct To on that course posted no `GPS Course is`. Its tick now forgets the track while nothing
  is active.

