# The window of the flight plan pages (#644 to #648, #650, #651, #652): design

Date: 2026-12-28. Branch: `fpl-window-644-648`, forked from `kln89`. Approved by the maintainer on 2026-12-28 with the shared core (section 4), #652 and the KLN 90B's
part of #647.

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
- An emptied plan shows from its start, by `Delete FPL?` or by deleting its last waypoint, so that the KLN 90B's `LOAD FPL 0?` is on the page (a call).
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
- **#651 and #659** (corrected twice on 2026-12-28 by the trainer's later readings, "Kept view, two more cases" and "OBS mode and the kept view"): the page remembers what the view on the active leg
  rests on, as it was when the page last showed with its cursor off: the active leg, the number of the active waypoint on the page (none while it marks no row, #633), whether it is a Direct To, whether the
  waypoint alert is on, and whether the unit is in Leg or OBS mode.
    - While the page's cursor is on, wherever it is, on the list, on a header, on the course or on `Leg`, nothing is compared and no row moves but by the cursor and by `Delete FPL?`.
    - It is compared while the cursor is off and at the moment it goes off, by CRSR as by the OBS key. Any difference shows the automatic view: the alert's end as its start, an edit that gives the
      active waypoint another number, OBS to Leg and back.
    - What changes and changes back while the cursor is on leaves no trace.
    - An edit behind the active waypoint and a scroll of the cursor change nothing.
    - The OBS key back to Leg that turns the cursor off sets the view anew in any case, also when nothing differs (read; its reason is not known).
    - Not read: a change between waypoints with the same number. It counts (a call).
- **`Delete FPL?` and D->** (part of #648): D-> over the question drops it and turns the page's cursor off, as MSG and NRST do; back on the page the automatic view shows, without a cursor.

### 3.6 The last waypoint behind which only `*NO WPT SEQ` stands (#652, KLN 90B only)
- The last waypoint is pinned in the bottom row, not the fence.

### 3.7 The symbols in cell 7 and the view on the active leg (KLN 89 only; added on 2026-12-28 at the maintainer's request)
- **#656:** the row in front of the active waypoint takes the top row, whatever it is: a waypoint, a header or `*NO WPT SEQ`.
- **#659:** the waypoint alert is part of what the page remembers, see 3.5.
- **#657:** while an entry is open, no row has a symbol in cell 7; the arrow of a Direct To goes too.
- **#655:** a procedure's header has the middle piece of the leg symbol while the leg into the procedure's first waypoint is active, with the cursor on it and on the top row too.
- **#658:** during the alert the symbol of the to waypoint flashes, as the arrow of a Direct To does. The from symbol and the middle piece stay lit.

### 3.8 Covering pages, and the course field (KLN 89 only; added on 2026-12-28 at the maintainer's request)
- **#665:** a flight plan page, FPL 0 or a numbered one, that shows again after another page covered it (MSG, NRST, the Direct To page, ALT) is as newly shown if its cursor was off: FPL 0 on the active leg, a
  numbered plan at its start. If its cursor was on, nothing changes: the cursor, the rows, and the view with the cursor off afterwards.
- **#667:** the outer knob clockwise from the mode field (the course, or `Leg`) puts the cursor on the top row of the page, a waypoint, a header or the blank row, and scrolls nothing. Where the top row is no
  stop (the empty row, `*NO WPT SEQ`), the cursor goes to the column's label beside it. For the empty row that was read; the trainer underlines the fence itself, which it does nowhere else, and that is
  not taken over (a call). Counter-clockwise from there the plan's rows come first; the mode field comes before waypoint 1 only, as today.
- **#661:** a course under the cursor that becomes readable from the indicator keeps the cursor, on every page. It shows the indicator's value, the inner knob does nothing, and nothing on the page moves. The outer knob
  clockwise leaves it as from any mode field; after that it is no stop until the course is no longer readable. CRSR with a readable course starts as in Leg mode. The same for `Leg` under the cursor (not read; the same rule).

### 3.9 The KLN 90B follows (#674, #675; the maintainer, 2026-12-28)
- **#674:** an FPL page that shows again with its left cursor off, after the message page or a page pushed on the left side covered it, starts at its first row; FPL 0 with an active waypoint in the plan then
  follows the leg as now. The state of the cursor after the key that closed the cover counts, as in 3.8. With the cursor on, nothing changes.
- **#675:** a cursor on the OBS course (NAV 3, Super NAV 5, MOD 2) stays there when the course becomes readable from the indicator. It shows the indicator's value; the inner knob is taken and does nothing. The outer
  knob goes to the field next to it as if the course were still a field; it does not come back while the course is readable. The cursor turned on does not start there. A course that is hidden (#500) and the other
  fields that turn read-only (#217) move the cursor as now.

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
- **KLN 90B:** `calculateRequiredScrollIdx`, `maxScrollIdx`, `isLastWaypointInView` and the pinned row in `getRowChild` of `FlightplanList` become calls of the core. The
  next blank row of an append is a row for the display only, after the blank row the entry stands in, so that the entry's own code stays as it is.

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
11. #659, KLN 89.
12. #656, KLN 89.
13. #657, KLN 89.
14. #655, KLN 89.
15. #658, KLN 89.
16. #665, KLN 89.
17. #667, KLN 89.
18. #661, KLN 89.
19. #674, KLN 90B.
20. #675, KLN 90B.

## 7. Tests

- The core functions in `klncore/test/unit`, with literal rows from the trainer's readings for 3, 4 and 6 rows.
- The behavior in the render tests of each unit, read from the screen. The KLN 90B gets tests for #645, #648 and #650 too, which it already does right.
- Tests that state the old behavior change with the issue that changes it: "CRSR scrolls it back for the label" (#644), the last leg's view (#650), and #319's two on the
  KLN 90B (#647).

## 8. Left to the builder

Names, and the order of the steps inside a commit.
