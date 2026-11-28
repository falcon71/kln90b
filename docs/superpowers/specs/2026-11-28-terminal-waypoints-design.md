# Terminal waypoints: the DME arc entry joins them, and no ident search finds them (#542, #512)

Date: 2026-11-28. Short design.

## Intent

On the real unit, an approach fix that exists only inside a procedure (a terminal waypoint) is not a waypoint the pilot
can look up. It exists only as a row of the procedure in FPL 0. The DME arc entry the unit computes is one more of
these. Today the simulation gets both wrong:

- The arc entry is stored as a temporary user waypoint (`U`, region `XY`) in the user database. The SUP page finds it
  and OTH 3 lists it (#542). The bookkeeping is also broken: a full database drops a new entry silently, and an entry
  moved with `MOVE ?` is never stored (#512).
- The sim's ident search returns terminal-only fixes (checked in the sim on 2026-11-28: `FALET`, `CILSU` and `ZEDNI` of
  KAUW come back from the intersection search and from the search of all types, also by prefix). So INT, D->, flight
  plan entry, autofill, the scan lists and the duplicate page offer them.

## Evidence

KLN 89 trainer, 2026-11-26 (third check) and 2026-11-28 (the record gains a block for the second check):

- Terminal-only fixes (CF12, MA12, D104U, D271U and the intercept D028Ui) are found by no ident lookup: INT shows
  dashes, a typed D-> or FPL 1 entry opens the creation page of a user waypoint, autofill never offers them, and NRST
  INT skips them. A user waypoint of the same name can be created and takes no duplicate page (high).
- A fix that is also an en-route intersection (HENNI, the FAF and an IAF) is an ordinary INT everywhere and shows `I`
  on ACT (high).
- On ACT, the intercept looks like any terminal fix: `T`, the same fields. Only `MOVE ?` changes it (6-17).
- ACT shows `T` for a terminal waypoint (4-10). Terminal waypoint names, the arc entry's among them, are given at 6-6.
- Reference and Center waypoints are SUP waypoints that count against the user waypoint limit (2-2, 5-22, 5-26). The
  AVsoftech trainer (unreliable) listed center waypoints on OTH 3 as `S`. They are not changed.

## Goals

- The arc entry is a terminal intersection: an intersection facility with the procedure's airport in its ICAO, as the
  sim gives its own terminal fixes. It is never added to the user database, neither when the procedure is loaded nor
  when `MOVE ?` recomputes it, nor through the EFB route import.
- So the SUP page cannot find it, OTH 3 does not list it, it does not count against the user database, and a full
  database has no effect on it. ACT opens it as it opens any terminal fix (`IntPage` with `T`, position read-only).
- No ident search returns a terminal-only intersection: an intersection whose ICAO carries an airport. The filter sits
  in `KLNFacilityLoader.searchByIdentWithIcaoStructs`, through which INT, D->, the flight plan entry, autofill, the scan
  lists and the duplicate page all search.
- `KLNFacilityRepository.addToRepo` no longer refuses to replace a waypoint of the same name when the database is full
  (#512's last point).

## Non-goals

- Reference, Center and EFB lat/lon waypoints stay temporary SUP waypoints in the user database.
- Terminal NDBs (their ICAO also carries an airport) are not filtered. The trainer checked only intersections.
- The ACT page's fields are not changed. Our ACT leaves Ref editable on an INT page, where the 89 lets only `Leg` take
  the cursor. The 89 is not the 90B, and that is not part of this work.
- No change to how the unit flies the arc, or to the #509/#511 rules for the arc rows of FPL 0.

## Approaches considered

- **A, its own region of generated waypoints outside the user database:** a `U` facility with a new region, and its
  own read-only page on ACT. Rejected: a third category next to user and terminal waypoints, where the trainer shows
  the arc entry is simply a terminal one.
- **B, a terminal intersection (chosen by the maintainer):** the arc entry takes the same shape as the sim's terminal
  fixes. Every rule for terminal fixes (the search filter, `T` on ACT, read-only position) covers it without a special
  case. The cost: it poses as a database fix, so nothing may load it from the sim by its ICAO.
- **C, keep it in the user database and hide it:** filters on SUP, OTH 3 and the count, and #512 fixed as filed.
  Rejected: it goes against the trainer.

## Design

- One builder in `SidStar` makes the entry facility for `getArcEntryData` and `recalculateArcEntryData`: type `W`,
  ident from `getArcEntryName`, airport the procedure's airport ident, the position on the arc. Both repository adds
  (one of them commented out) go.
- `EfbRouteResolver.procedureSegment` stops collecting arc entries as created waypoints.
- The #510 guard in `SupPage` (`isArcEntryOfFpl0`) goes: the SUP page can no longer hold an arc entry.
- At boot, the restore of the last active waypoint (`KLN90BCore`) loads it from the sim. A generated arc entry is
  not there, and the procedures are gone after a sim restart anyway. Builder's choice: skip the `WAYPOINT … DELETED`
  message for a terminal intersection that does not load, or do not save an arc entry as the last active waypoint.
- Entries that older versions stored with region `XY` are removed by `TemporaryWaypointDeleter` at the first
  power-on, since no saved flight plan holds a procedure. No migration.
- The search filter drops results of type `W` with a non-empty airport, after the sim's search and before the user
  waypoints are merged in. The scan lists ask for a fixed number of results and use a search of one result to learn
  whether an ident exists at all. The filter must not shrink those answers into a wrong "none": search wider and cut
  afterwards.
- Tests at the cheapest stage: a unit test of the filter and of the full-database replacement; render tests for the
  arc entry (not on SUP, not on OTH 3, `T` on ACT, still not stored after `MOVE ?`, a full database). The fake navdata
  needs a terminal-only intersection to show the filter on INT and D->.

## Commits

- `fixes #542`: the arc entry as a terminal intersection, the search filter, the tests, and the 2026-11-28 block in
  `docs/kln89-trainer-record.md`. Its message says that it also removes #512's two arc cases.
- `fixes #512`: the full-database replacement in `addToRepo`, and render tests of #512's two reproductions (a full
  database, and an entry moved with `MOVE ?`), which pass because of the #542 commit.

## Left to the builder

- The region in the arc entry's ICAO (the arc VOR's or the airport's) and the empty fields of the intersection facility.
- How the search widens its request for the filter.
- Which of the two boot options it takes.
