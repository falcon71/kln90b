# #564: a user airport and a database airport of one ident are two waypoints

Date: 2026-12-13. Units: KLN 90B and KLN 89 (the code is in `klncore`, plus the comparisons in both units).

## Intent

A user airport can share its ident with a database airport when the navdata gains that ident after the user airport
was made (a sim update, add-on scenery, an AIRAC change). Today the database airport is then unreachable: every lookup
answers with the user airport. The maintainer wants this to behave like any other duplicate ident (2026-12-13):

- a waypoint entry offers the duplicate ident page (KLN 90B 3-15; the KLN 89's duplicate page), and
- the APT page shows the first candidate, and scanning reaches the second.

Beyond those two, the maintainer chose (2026-12-13) that **every** comparison of waypoints in the three projects treats
the two airports as two, not only the lookup paths.

## Evidence (sim, 2026-12-13, Coherent GT debugger, read-only)

| Way the unit gets an airport | Region of the ICAO |
|---|---|
| Ident search (`SEARCH_BY_IDENT_WITH_STRUCT`) | always empty |
| EFB route (`GET_EFB_ROUTE`: departure, destination, airport as en-route fix) | empty |
| Nearest search (`SEARCH_NEAREST`) | the airport's own (`K7`), empty for airports without one (FA90, 46FL) |
| Load (`LOAD_AIRPORT_FROM_STRUCT`) | the airport's own, empty for those without; **the region asked with is ignored** (`XX KSEA` loads the database KSEA, `K1`) |
| Procedure legs (ten airports) | no airport ICAOs |

No airport in AIRAC 2607 has the region `XX` or `XY`. The navdata files lat/lon grid points under `XX`; the sim has
none of those sampled.

So one database airport routinely arrives with and without its region: the SDK's region-blind comparison of airports
(`ICAO.valueEquals`, `ICAO.getUid`) is right for database airports and must stay. `XX`/`XY` are the unit's own markers
and never come from the sim.

## Approaches

- **A: the lookup paths only.** The repository and the scan list compare with the new rule; the other comparisons
  are filed as a new issue. Small and fully tested.
- **B: every comparison (chosen).** One rule for "the same waypoint" in the core, and every `ICAO.valueEquals` and
  `ICAO.getUid` in `klncore/src`, `kln90b/src` and `kln89/src` uses it. Complete; most call sites get no test of their
  own, which the maintainer accepted.
- Comparing the full region (rejected): a database airport from the search (empty region) and the same airport loaded
  (`K1`) would become two airports, the #430 failure in the scan list.

## Design

1. **The rule, in the core** (next to `isUserWaypointIcao` in `klncore/src/data/navdata/IcaoBuilder.ts` or a module
   beside it):
   - `sameWaypoint(a, b)`: `ICAO.valueEquals(a, b)`, and both are user waypoints of the same region or both are
     not. For VORs, NDBs, intersections and user waypoints this equals the SDK's comparison, which already compares
     the region.
   - `waypointKey(icao)`: a string key with the same meaning, for maps: `ICAO.getUid(icao)` plus the user region for
     a user airport. It must not write `__cachedUid`, which the SDK reads.
2. **Every comparison uses it.** Each `ICAO.valueEquals` and `ICAO.getUid` in the three projects' sources is replaced,
   also those that only see VORs or procedure legs, where nothing changes, so that one rule holds everywhere. A test
   reads the sources and fails on an `ICAO.valueEquals` or `ICAO.getUid` outside the rule's module (builder's call
   whether the build or a test does this; a test is the cheaper stage).
3. **The repository** keys its maps and its `facility_changed_<key>`/`facility_removed_<key>` topics by
   `waypointKey`.
4. **The facility loader** answers a user-region ICAO from the repository only: one missing there resolves to null
   instead of going to the sim, which would answer with the database airport of the ident.
5. **The scan list** merges, finds and orders by the rule. Two airports of one ident are ordered database first, user
   second, whatever form the database airport's ICAO has (#430: the search's empty region, the load's `K1`).
6. **What follows without its own change:** the ident lookup finds two airports, so the waypoint entries of both
   units open their duplicate page, and the KLN 90B's APT page shows the first in list order (the database airport)
   with DUP IDENT, the KLN 89's the nearest with "Dup Ident", as for any duplicate.

## Tests

- The `it.fails` pin of #564 (`KLNFacilityLoader.test.ts`) turns into a passing test.
- The rule: unit tests with literal ICAOs (a database airport with and without region, a user airport, a user VOR
  against a database VOR).
- The repository: both airports stored; adding, changing and removing the user airport leaves the database airport alone.
- The loader: a user-region ICAO missing from the repository is null.
- The scan list: from the database airport the next step is the user airport and back, with the database airport
  given in both forms.
- One flow test per unit for each of the maintainer's two behaviors: the duplicate page on a waypoint entry, and the
  APT page's first candidate with scanning to the second.
- `MemoryFacilityClient` answers its ident search with airports without a region, as the sim does, so that a test
  can give a loaded airport its region and still see the search's form.

## #596 in the same session (the maintainer, 2026-12-13)

#596 is the opposite bug in the same area: `RemarksManager` keys a remark by the V2 string, region included, and the
conversion of format-0 slots keys it by the ident search's ICAO (empty region). The pages ask with the loaded airport
(`K1`), so a converted remark is not found. It is its own `fixes #596` commit, after the #564 commit, on the rule from
step 1:

- A remark's key is the V2 string of its ICAO with a **database airport's region left empty**; a user waypoint keeps
  its `XX`. Every way in (`saveRemarks`, `getRemarks`, `hasRemarks`, `deleteRemarks`, the conversion) builds the key
  this way, so the search's form and the load's form of one airport reach the same remark.
- The slots of format 2 are normalized when they are read as well: format 2 is not released, but an installation of
  the `kln89` branch may already hold a slot that a page saved with `K1`. The next write stores the normalized key.
  No new format number.
- `getWaypointsWithRemarks` then returns database airports without a region, the search's form, which every lookup
  takes (the load ignores the region).
- Tests: the #596 reproduction (convert, then ask with `K1`) as a passing test; a remark saved with `K1` is found
  with the empty region and the reverse; a stored format-2 slot with `K1` is read and found; a user airport's remark
  stays apart from the database airport's of the same ident (this one needs the #564 rule).

## Non-goals and limits

- **The SDK's `FlightPathCalculator`** behind `WTFlightplanSync` keys facilities by `ICAO.getUid`. If FPL 0 holds both
  airports, the planner the unit writes for other avionics may give one the other's position. The SDK cannot be
  changed here; this stays a limit.
- Orderings that sort only search results (the KLN 90B's `WaypointSelector`, the KLN 89's `compareIdents`) keep their
  V2 order: those lists hold the search's form only, which already puts the database airport first.
- No trainer check: neither trainer lets the user create an airport of an existing ident.
