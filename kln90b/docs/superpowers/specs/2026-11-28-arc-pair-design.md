# The DME arc entry and end fix stay together in FPL 0 (#509, #511)

Date: 2026-11-28. Short design for a small change.

## Intent

A DME arc of a SID or STAR is two rows in FPL 0. The first is the arc entry, a computed waypoint (`D247I`) that holds
the arc data. The second is the arc's end fix. The circle belongs to the entry leg, and `ActiveWaypoint.fromLegOf` flies
it towards whatever row follows the entry. Unlike approach rows, SID and STAR rows can be deleted and inserted into. Two
things go wrong:

- #509: CLR on the arc entry of a SID or STAR asks `DEL ?` instead of `MOVE ?` (6-17), and ENT deletes the arc.
- #511: deleting the end fix, or inserting a waypoint in front of it, leaves the circle as the path of a leg whose end
  is not on it.

The maintainer's rule: the arc entry and its end fix always stay together. The pilot removes an arc by deleting its end
fix, which takes the entry with it.

## Evidence

Checked on 2026-11-28 in the KLN 89 trainer, plus the AVsoftech KLN 90B trainer as a secondary source (it is unreliable).
The 89 demo database has no SID or STAR with an arc, so the SID/STAR case could not be observed on the 89. On the 89, an
approach arc's end fix answers `Invald Del` to CLR and `Invald Add` to the inner knob, as every approach row does. The
AVsoftech trainer deletes each SID arc row on its own and allows inserts between them, but it draws even an intact arc as
a straight chord, so it shows little about arcs. No reliable source contradicts the rule. It is the maintainer's ruling.

## Goals

- The arc entry of a SID or STAR in FPL 0 offers `MOVE ?` on CLR, as an approach arc entry does (#509).
- CLR on the end fix of a SID or STAR arc asks `DEL <end fix> ?`. ENT deletes the end fix and the entry together, with
  one publish of the flight plan (#511).
- Turning the inner knob on the end fix of a SID or STAR arc, which would insert a waypoint between the two rows, answers
  `INVALID ADD` and opens no insert. The other ways of inserting in front of a row are refused the same way (#511).

## Non-goals

- Approach rows keep their behavior: `INVALID DEL` and `INVALID ADD`, `MOVE ?` on the entry.
- Super NAV 5 already offers `MOVE ?` for every arc entry and is not changed.
- No new guard where the arc is flown. The pair can only be broken through the FPL 0 page edits handled here. The other
  edits that remove rows are safe: making room for an addition (`deleteFrontLegs`) removes rows from the front, so it
  takes the entry before the end fix and leaves a straight leg. A procedure load or change, and the EFB import, build the
  legs fresh, and numbered plans hold no procedures.

## Approaches considered

- **A, the pair stays together (chosen by the maintainer):** `MOVE ?` on the entry, deleting the end fix removes both
  rows, and an insert between them is refused. The plan never holds a broken arc. The cost is that a waypoint inside
  the arc needs the arc deleted first.
- **B, independent rows (the AVsoftech trainer, the issue's suggestion):** each row deletes on its own, inserts are
  allowed, and the entry drops its arc data once the row after it is no longer its end fix. Rejected: it goes against
  the rule that the entry and the end fix belong together.
- **C, hybrid:** deleting the end fix removes both rows, and an insert turns the arc into straight legs. Rejected: more
  rules for little gain.

## Design

- A row is the end fix of an arc when the row before it in FPL 0 has arc data. A procedure load always places the end fix
  directly after its entry (`SidStar`), and with this change no edit separates them. A second arc that starts at the end
  of the first gets an entry row of its own after that end fix, so each end fix has one entry.
- `FlightplanListItem.clear()`: the `MOVE ?` branch moves out of the approach check and applies to any FPL 0 row with arc
  data. Approach rows without arc data keep `INVALID DEL`.
- The end fix row asks the ordinary `DEL <ident> ?`. ENT calls a new flight plan operation that deletes the entry and
  the end fix in one splice and publishes once. The active waypoint follows through its existing check
  (`assertToMatchesFplIdx`), as for any deleted row, including when the entry or the end fix is the active waypoint.
- The insert paths of the end fix row refuse with `INVALID ADD`, as the approach rows do.
- Tests at the render stage (`test/render/controls/FlightplanList.test.ts`) with a SID or STAR arc fixture: `MOVE ?` on
  the entry, the paired delete, the refused insert, and the active waypoint after a paired delete while the arc is
  flown.
- One commit per issue. The #509 commit adds the trainer check of 2026-11-28 as a dated block to
  `docs/kln89-trainer-record.md`.

## Left to the builder

- How the row learns that it is an end fix (a prop computed in `FlightplanList.buildList`, or a lookup).
- The name of the new flight plan operation.
- The exact list of insert paths in `FlightplanListItem` to guard (the inner knob, the keyboard, the REF page addition).
