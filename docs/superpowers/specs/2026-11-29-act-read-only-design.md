# The ACT pages show the waypoint read-only (#546) — short design

**Intent.** On the ACT pages (4-10, "viewing" the plan's waypoints) no field that belongs to the waypoint may take the
cursor, for every waypoint type, as on the KLN 89. Today REF takes the cursor on the ACT page of any intersection or
terminal fix, and the user-editable fields of user waypoints (position, frequency, magnetic variation, elevation, runway)
stay editable there too.

**Spec.** The KLN 89 trainer, 2026-11-29 (agent check, high, repeated; record block in `docs/kln89-trainer-record.md`),
on top of the 2026-11-26 and 2026-11-28 checks: on ACT no waypoint field takes the cursor (never the ident, name,
position, frequency, mag var, Ref, Rad or Dis) for an INT outside FPL 0 by Direct To and inside it active or not, a
runway fix `T`, a VOR, a locator NDB, airports and a user waypoint by Direct To and in FPL 0. What stays usable on ACT:
the remark lines (a remark was stored from the airport's ACT remarks page), the SID/STAR list on ACT 7 and the approach
list on ACT 8 (loaded from there). The 89's `Leg` and To/Fr bearing fields do not exist on the 90B. The waypoint's own
pages keep every field, also for an active waypoint or one in FPL 0. The third-party AVsoftech trainer (unreliable)
disagreed for REF and crashed before airports and SUP; weighted low. 4-10 calls ACT a page for viewing. `IN ACT LIST`
(C-1) blocks only a mag var change of the active user VOR, which with a read-only ACT happens on the VOR page; it stays.

**Goals.** Every waypoint data field read-only on ACT, including a Direct To outside FPL 0 (ACT shows it with no number).
**Non-goals:** the waypoint's own pages (unchanged, all fields as today); the ident (already read-only on ACT); `IN ACT
LIST` (unchanged). **Anti-goals:** losing the APT 5 remarks or the ACT 7/ACT 8 procedure loading on ACT; a cursor that
comes on with no field (CRSR then does nothing, which `CursorController.toggleCursor` already does).

**Approaches.**
1. *Whole waypoint read-only on ACT (picked by the maintainer, 2026-11-29).* One check, "this page is on ACT"
   (`activeIdx !== -1` in `WaypointPage`, which is also set for a Direct To outside the plan), and every waypoint data
   field obeys it.
2. *REF read-only on `IntPage` only, as the issue was written.* Matches the 89 for intersections, leaves user
   waypoints editable on ACT, which the 89 refuses; rejected.

**Design.** A protected `isActPage()` in `WaypointPage` (`activeIdx !== -1`). Where a page sets a data field's
`isReadonly`, it also makes it read-only on ACT:
- `IntPage`, `SupPage`: REF, RAD, DIS, latitude, longitude.
- `VorPage`: frequency, mag var, and the latitude/longitude of `CoordOrNearestView`.
- `NdbPage`: frequency, and the latitude/longitude of `CoordOrNearestView`.
- `Apt1Page`: the latitude/longitude of `AirportCoordOrNearestView`.
- `Apt2Page`: elevation. `Apt3UserPage`: runway length and surface.
- Stay as today: `Apt5Page` remarks, `Apt7Page`/`Apt8Page` lists.

The two coordinate views are shared controls; they learn about ACT from their page (a flag or callback, the builder's
call). Comments cite 4-10 and the trainer check.

**Tests (render stage, `test/render/pages/right/ActPage.test.ts`).** The `it.fails` pin for REF of an intersection
becomes a plain `it`. New: on ACT of a user waypoint (SUP), user VOR, user NDB and user airport (APT 1, APT 2, APT 3), no
field takes the cursor; the APT 5 remarks of an airport still take it on ACT. The same user waypoints stay editable on
their own pages (existing tests where they cover it, otherwise one each). The existing DME arc cursor test stays green.
Mutation-check that each page's lock is held by its own test.

**Left to the builder.** How the coordinate views learn about ACT; the exact field lists per test; comment wording; the
record block from the agent's report.
