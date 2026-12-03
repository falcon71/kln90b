# CAL 7 shows NEVER (#543); a deleted user waypoint leaves the pages that held it (#487)

Short design, 2026-11-26. #543 lands first, because its empty state is the one #487 leaves CAL 7 in.

## Why

- #543: CAL 7 shows `--:--` for RISE and SET when it has no time to show. On the KLN 89 trainer (2026-11-26) the
  sunrise/sunset page (CAL 8 there) showed `Never` for both once its waypoint field was empty. The maintainer takes the
  90B to show the same.
- #487: a user waypoint deleted on OTH 3 stays on the pages that hold it. On SUP the pilot still sees it, and D-> offers
  it, so a direct-to to a waypoint that no longer exists can be made. On the KLN 89 trainer (2026-11-26) the USR page
  went to its empty state `0` when the waypoint it showed was deleted, also when other user waypoints were left. On CAL 8
  the waypoint field went empty, the date stayed, and the times showed `Never`.

## Goals

- #543: RISE and SET on CAL 7 show `NEVER` wherever they have no time: the waypoint field is empty, or the sun does not
  rise or set there on that date (`Sun.ts` returns null).
- #487: when the repository removes a facility, every page state holding it goes to its empty state:
  - APT, VOR, NDB, INT and SUP page states: no waypoint, the page's empty ident (`0` padded as the state is constructed
    with), and no `lastMatch`; the saved waypoint is cleared too. The right page showing it at that moment follows at
    its next display tick, so D-> no longer prefills it.
  - TRI 1/2 to, TRI 3/4 from and to: null (the field is empty and the results are dashed, as for a field never filled).
  - CAL 7 waypoint: empty, the date and zone stay, the times show `NEVER`. It stays empty on later visits, also when
    the destination changes, until the pilot enters a waypoint.
- CAL 7 waypoint rule (KLN 89 trainer 2026-11-26, CAL 8; 5-15 says only that the first view after power-on shows the
  destination):
  - Until the pilot enters a waypoint on CAL 7 in this power-on, the page shows the current destination of FPL 0, and
    follows it: a changed destination shows the next time the page is built.
  - Once the pilot has entered one, the page keeps that entry, also when the destination changes, and also when the
    entered waypoint is deleted (then the field is empty).
  - A power-on forgets the entry; the page follows the destination again.
  - The memory therefore holds the pilot's entry and whether there is one, never the destination. Only an entered
    waypoint can be a deleted user waypoint: a destination is in FPL 0, and OTH 3 refuses to delete it.

## Non-goals

- Moving a waypoint page to a neighbor in the scan list (the issue's first suggestion): the trainer goes to `0`.
- Other holders of waypoints (flight plans, the active waypoint, the VNAV waypoint): OTH 3 refuses to delete a waypoint
  in use there.

## Constraints

- One `facility_removed` subscription on the shared bus covers every removal: OTH 3, the temporary-waypoint cleanup at a
  power-on, the EFB loader, and a removal synced from a second unit.
- DOM changes only in display ticks; the subscription only changes state.
- Upper-case `NEVER`: the font has no small `v`, so the 89's mixed-case `Never` cannot be drawn.

## Approaches

- **Chosen: the memory listens to removals, and the live waypoint page follows memory in its tick.** `VolatileMemory`
  already owns every state involved and the bus; the page check is a reference comparison per tick.
- A page asking the repository in its tick whether its waypoint still exists: a lookup every 250 ms, and it does not
  reach the TRI and CAL states of pages not shown.
- Each page subscribing on its own: pages are recreated on every knob step, so each subscription would have to be torn
  down, and the states of pages not shown would still be stale.
- #543: a `NEVER` option on `TimeDisplay` (the CAL 7 fields only) rather than changing the shared default, since other
  pages keep their dashes.

## Evidence and calls

- SUP, CAL, and the CAL 7 waypoint rule: KLN 89 trainer 2026-11-26 (recorded in `docs/kln89-trainer-record.md`).
- APT, VOR, NDB, INT, TRI: by analogy with the trainer's USR and CAL pages (pages reset to their empty state).
- `NEVER` at polar night or midnight sun: the builder's call, by analogy.

## Tests (render stage)

- #543: CAL 7 with no waypoint, and with a waypoint at a polar-night date, shows `NEVER` for both times.
- #487: delete `HOME` on OTH 3 while it is on SUP (shown on the right, and not shown), on APT as a user airport, on TRI 1,
  on TRI 3 from, and on CAL 7: each ends in its empty state; D-> has no prefill after the SUP case; CAL 7 stays empty
  after the page is left and turned to again, also with a new destination.
- CAL 7 rule: without an entry the page shows a changed destination; with an entry it keeps it over a destination change;
  after a power cycle it shows the destination again.
