# The window of the flight plan pages (#644 to #648, #650, #651, #652): design

Date: 2026-12-28. Branch: `fpl-window-644-648`, forked from `kln89`. The maintainer approved the behavior of section 3 for #644 to #648, #650 and
#651 on 2026-12-28, the KLN 90B's part of #647 included. Open for approval: the shared core (section 4) and #652.

## 1. Intent

A flight plan page shows more rows than it has, so it scrolls. The KLN 89 scrolls differently from the trainer in several places, and the KLN 90B in
some of them. Both units get the trainer's rule. The rule itself moves to the core, so that the units cannot drift apart in it.

**Goals:** the rows and the cursor as in the trainer for the cases of section 3; one implementation of the window's arithmetic.
**Not goals:** a shared list control; the procedure lists of APT 7 and APT 8 (`LastItemAlwaysVisibleList`, `PinnedList`); the first line of the
KLN 90B during the entry of waypoint 1 (figures 4-4 and 4-5 show a text that fits neither prompt).

## 2. Evidence

- The KLN 89 trainer, 2026-12-28: the blocks in `docs/kln89-trainer-record.md` and the report of this session's check, which goes to
  `docs/kln89-trainer-data/2026-12-28/report-fpl-window.md` with the first commit.
- KLN 90B Pilot's Guide: figures 4-4 to 4-6 (the blank row 2 under the open entry of waypoint 1), 4-8 and 4-33 (the blank row in the bottom row), page
  4-8 (the last waypoint at the bottom). None shows a deletion at the end of a scrolled plan. For that the trainer is the best evidence (the
  maintainer, 2026-12-28).

## 3. Behavior

The page remembers the position of its top row. "The bottom row" is the last row the list has: row 4 on the KLN 89's FPL 0, row 3 of the list on its numbered plans
and under `Delete FPL?`, row 6 on the KLN 90B.

### 3.1 Scrolling with the cursor (#645; the KLN 90B does it already)
- Onto a row above the page: that row becomes the top row.
- Onto a row below: it stops in the row above the bottom row. The last waypoint, and whatever follows it, takes the bottom row.
- The bottom row shows the last waypoint while that lies further down; otherwise the next row of the plan.
- The special case for a click past `*NO WPT SEQ` follows from this and goes.

### 3.2 Edits (#647, both units)
- Deleting a waypoint, `DELETE SID?`, `DELETE STAR?` and `DELETE APPR?` (`APR?`) keep the position of the top row. Rows behind the blank row are empty. In the extreme
  only the blank row is left, on the top row. (`DELETE SID?` and `DELETE APPR?` were not run in the trainer; they follow `DELETE STAR?`.)
- `Delete FPL?` with ENT empties the plan and shows it from its start.
- **KLN 90B:** two tests of #319 change. After a deletion the blank row may stand in the bottom row, under the last waypoint.

### 3.3 An open entry (#646, both units)
- An append shows the next blank row under the entry. It is left out where the entry fills the plan: on the KLN 89 the 20th en route waypoint; on the KLN 90B the
  30th of a numbered plan. The KLN 90B's FPL 0 always has its blank row (C-1, as today).
- Opening an entry never scrolls. An entry in the bottom row is drawn there, also in front of the last waypoint, which is then out of view.
- The approval moves the cursor to the next row, by 3.1.

### 3.4 CRSR with a header on the top row (#644, KLN 89 only)
- The cursor lands on the header, and nothing scrolls. This holds for SID, STAR and approach. With any other row on top it lands on the label.
- While a header is on the top row the label is no stop, with one exception: at the start of the plan, where counter-clockwise from the header the
  empty row comes in with the label (as today). Anywhere else that click goes to the waypoint in front of the header.
- With `*NO WPT SEQ` on the top row the label stands beside it (as today).

### 3.5 The view with the cursor off (KLN 89 only)
- **#648:** `Delete FPL?` gives up a scrolled view. Under the question the rows start at the plan's first row, with a leg active too. Dropped in any way, the
  page shows the automatic view.
- **#650:** the automatic view of FPL 0 scrolls no further down than what puts the last waypoint in the bottom row. A header that starts the plan stays on the
  top row (#634).
- **#651:** the cursor going off keeps the view, unless the active leg, the Direct To or the marking of the active row (#633) changed since the cursor came on. Then the
  automatic view shows. This replaces the comparison with the moment of the scroll.

### 3.6 The last waypoint behind which only `*NO WPT SEQ` stands (#652, KLN 90B only)
- The last waypoint is pinned in the bottom row, not the fence.

## 4. The shared core

`klncore/src/data/flightplan/PlanWindow.ts`, pure functions over positions, without a leg, a row's text or a unit's name:

| Function | What it gives | Used for |
|---|---|---|
| `scrollToCursor(top, target, window)` | the top row after the cursor moved to `target` | 3.1, the approval |
| `keptTop(top, window)` | the kept top row, held inside the plan | 3.2, 3.3 |
| `automaticTop(top, window)` | the top row, no further than the last waypoint in the bottom row | 3.5, the KLN 90B's view on the active leg |
| `positionInRow(row, top, window)` | the position a row shows, or null for an empty row | drawing |

`window` is `{rows, length, last}`: the rows of the list, the number of positions with the blank row, and the position pinned to the bottom row. `last` is the last
waypoint, or the open entry right in front of it, so that the entry in the bottom row is drawn.

**What stays in the units,** because it differs: which positions a plan has (the KLN 90B's first line is one of them, the KLN 89's header line is not; the KLN 89 has the
empty row for the label), the label and its stop, the cursor's stops, entries, drawing, and when a view is kept.

- **KLN 89:** `FlightplanView.ts` keeps the items, the headers and `autoTop`'s from waypoint. `clampTop`, `lowestTop` and `scrollTop` go; `viewRows` asks `positionInRow`.
- **KLN 90B:** `calculateRequiredScrollIdx`, `maxScrollIdx`, `isLastWaypointInView` and the pinned row in `getRowChild` of `FlightplanList` become calls of the core. An
  append opens a row of its own in front of the blank row, as an insertion does (`createLeg`).

## 5. Approaches considered

1. **The window's arithmetic in the core, the lists in the units (recommended).** Small, testable without a unit, and it covers the part that drifted: the KLN 90B had the right
   rule for #645 and #650 all along, and the KLN 89 the right one for #652.
2. **One shared list control.** The KLN 90B's list is made of child elements that are rebuilt at every edit, with a cursor that counts fields; the KLN 89's computes four rows from
   the plan in every tick. Sharing would mean rewriting a list that is released and used in many aircraft, for no change a pilot sees.
3. **Separate, with the same tests twice.** No change of structure, but the next fix has to be made and remembered twice.

## 6. Commits

One per issue, each with its tests, docs and `it.fails` pins turned into tests. An issue that concerns both units is fixed in both in one commit.

1. The trainer's report and its block in the record.
2. The core functions, taken from the KLN 90B, which uses them. No behavior change; its tests pass unchanged.
3. #652, KLN 90B.
4. #645, the KLN 89 uses the core functions.
5. #650, KLN 89.
6. #647, both units.
7. #646, both units.
8. #644, KLN 89.
9. #648, KLN 89.
10. #651, KLN 89.

## 7. Tests

- The core functions in `klncore/test/unit`, with literal rows from the trainer's readings for 3, 4 and 6 rows.
- The behavior in the render tests of each unit, read from the screen. The KLN 90B gets tests for #645, #648 and #650 too, which it already does right.
- Tests that state the old behavior change with the issue that changes it: "CRSR scrolls it back for the label" (#644), the last leg's view (#650), and #319's two on the
  KLN 90B (#647).

## 8. Left to the builder

Names, the order of the steps inside a commit, and how the KLN 90B tells its blank row at the end from a row that an entry has just opened.
