# APT 7: the parked nearest rank tells the parent page about the new airport (#535)

Date: 2026-11-29. Size: a small change.

## Intent

With the cursor parked on a nearest rank, the waypoint pages follow the airport that holds that rank (3-24, #268). On
APT 7 the follow runs in the tick of the nested `Apt7ProcedurePage`, which calls its own `changeFacility`. Only the
procedure list follows. The identifier, the active arrow and the parent `Apt7Page` (`hasSid`/`hasStar`, the page
count, the procedure type) keep the old airport, so the identifier and the list can name different airports.

## Goals

- When the parked rank's airport changes, APT 7 shows the new airport everywhere: identifier, active arrow, page count,
  procedure type and list, as a scan or an identifier entry does (#486).
- The new airport's procedure type and page count are right also when it has only one kind of procedure.

## Non-goals

- No change to how the follow decides to change (`WaypointPage.tick`) or to the other waypoint pages.
- APT 8 is not touched: its procedure page has no nearest rank field, so it cannot be parked.

## Approaches

1. **A hook for the follow (chosen).** `WaypointPage.tick` calls a new protected method for the parked-rank change,
   which by default calls `changeFacility`. `Apt7ProcedurePage` overrides it to call the parent's `changeFacility`
   (`props.changeFacility`), which already refreshes the page information and calls `changeAirport` (#486) on the
   procedure page. One path, no recursion, no flag.
2. **Override `changeFacility` in `Apt7ProcedurePage` (the issue's suggestion).** The parent's `changeAirport` calls the
   procedure page's `changeFacility` again, so this recurses unless a guard flag breaks the loop. Rejected: more state
   for the same result.
3. **The parent runs the follow itself.** The parent has no nearest selector of its own and would need to read the
   child's cursor state. Rejected: it duplicates `WaypointPage.tick`.

The maintainer approved approach 1 on 2026-11-29.

## Tests

- The pin `follows the nearest airport while the cursor is parked on nr 1 (3-24, #535)` in
  `test/render/pages/right/Apt7Page.test.ts` becomes a normal test.
- A second render test: the cursor is parked on the STAR page of an airport with SIDs and STARs, and the new nearest
  airport has SIDs only, so APT 7 drops to one page and shows `SELECT SID` with its SID. (Changed from a STARs-only
  airport while implementing: the inner knob lands on the STAR page, so a STARs-only target would not tell the
  procedure type apart.)

- Added after the final review: a SID list followed to a STARs-only airport, a STAR page followed to an airport with
  both (it returns to the SID page, as after a scan; 3-24 does not say), an airport with neither, and the active arrow
  when the new nearest airport is the active waypoint.

## Left to the builder

The method name, and whether the cursor stays on `nr 1` after the change (it should: `changeAirport` updates the page in
place).
