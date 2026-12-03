# D/T after a loss of fix, the TRI airspace lists and one area per Class B/C (#506, #523, #524, #525, #526, #528, #547)

Date: 2026-11-28. Full design.

## Intent

Two groups of suspected bugs, checked against the Pilot's Guide and both trainers before being taken on:

- **D/T 1, 2 and 3 after a loss of fix (#506).** While navigation is flagged, `distToActive` is null and the D/T pages
  beside FPL 0 add it with a non-null assertion: the active row reads `0`, and later rows count from the active
  waypoint with ETEs from the last groundspeed. The pilot sees plausible but wrong values.
- **TRI 1, 2, 4 and 6.** The airspace lists of TRI 2, 4 and 6 name a Class B or C area once per sector (#523, and the
  airspace alert posts one message per sector, see the issue's comment). They split an area's name and type across two
  pages (#526), draw the result of an outdated search (#524), open on the first page when turned back onto (#525) and
  show nothing while the search runs (#547). TRI 1 and TRI 2 compute only when selected (#528).

The goal is the real unit's behavior. Where the guide is silent the trainers decide, the KLN 89 trainer above the
AVsoftech KLN 90B trainer, which is unreliable.

## Evidence

- **Figure 4-56 (4-16):** before the first fix, D/T 1 beside FPL 0 leaves the first waypoint's row blank and shows
  dashes (`----`, `--:--`) in every later row. Figure 4-57: once NAV ready at rest, distances with `--:--` ETEs.
- **Figure 4-44 (4-11) and the AVsoftech trainer:** during a Direct To to a waypoint outside FPL 0, D/T 1, 2 and 3 beside
  FPL 0 are blank in every row, the DTK included; only the column titles remain. A Direct To back into the plan brings
  the values back. The KLN 89 shows dashes in that case instead; the 90B's own figure decides, so blank stays.
- **Figures 5-11 and 5-17:** TRI 2 and TRI 4 page 1 is the header, `ESA`, and two areas (name line, then type line, a
  long name continuing on the type line).
- **Trainer checks of 2026-11-28** (recorded in `docs/kln89-trainer-record.md` by this work):
  - AVsoftech, TRI 2/4/6 while the search runs: header, `ESA -----ft`, ` COMPUTING` on the third line from the second
    column, the lines below blank. TRI 6 showed the ESA as a number; TRI 2 and TRI 4 as dashes. Shown again on every
    change of the waypoint or flight plan number, not on page re-entry.
  - AVsoftech, a list of several pages: from page 2 on there is no header and no ESA line, and three areas fill all six
    lines. A short last page leaves blank lines at the bottom. CRSR does nothing on page 2 or later.
  - AVsoftech: turning the inner knob back onto TRI 2 or TRI 4 lands on the last page of the list.
  - AVsoftech: each Class B or C area is listed once (3-40: the unit stores them as one outer boundary).
  - AVsoftech TRI 1 and KLN 89 CAL 1 from the present position: values update about once a second while shown. A
    groundspeed entered by hand stays; the ETE follows the new distance at that speed.
  - AVsoftech TRI 2: no refresh of the ESA or the list in 2.3 minutes of flight.
  - Before NAV ready: neither trainer can produce it.

## Goals

### D/T beside FPL 0 (#506)

| State | Rows before the active waypoint | Active row and later rows |
|---|---|---|
| Navigating | blank | values |
| Navigation flagged, a leg active | blank | dashes in DIS and ETE (D/T 1), ETA (D/T 2), DTK (D/T 3) |
| Before the first navigation (no active leg, not a Direct To) | — | first waypoint's row blank, every later row dashes |
| Direct To outside FPL 0 | blank | blank (unchanged) |

- The flagged rule holds for every column, the DTK of later legs included, although it does not depend on the position:
  the active row's DTK has no value while flagged (`desiredTrack` is null), and the later rows follow it. The
  maintainer agreed that a flagged unit shows dashes like figure 4-56; the DTK column following it is Claude's call.
- The "before the first navigation" rule is figure 4-56 for D/T 1. D/T 2 and D/T 3 follow it by analogy. The existing
  test `shows dashes beside the waypoints of FPL 0 before the unit navigates (4-16, figure 4-56)` expects dashes in the
  first row too and changes; the D/T 2 and D/T 3 counterparts are checked for the same first row.
- D/T 3 beside a page that is not a flight plan: while flagged, the active block keeps its `----nm`, and the following
  block's DIS shows dashes instead of the bare next-leg length. Its DTK shows dashes too, as the active block's does
  (consistent with the table).
- D/T 1 and D/T 2 beside a non-FPL page are checked for the same non-null assertion on `distToActive`.

### TRI 2, TRI 4 and TRI 6 airspace lists

- **One area per Class B/C area (#523).** A Class B or C area is listed once, however many sectors the route crosses.
- **COMPUTING (#547).** While the search runs: the header, `ESA -----ft`, ` COMPUTING` on the next line, the rest
  blank, on all three pages. The ESA is dashed during COMPUTING on TRI 6 too (TRI 2/4 trainer behavior and the
  maintainer's screenshot; the TRI 6 number is taken as a trainer quirk). The ESA value appears with the list.
- **Paging (#526).** Page 1: header, ESA, two areas. Each later page: three areas over all six lines, without header
  and ESA. A short last page leaves its remaining lines blank. `numPages` = 1 + ⌈max(0, areas − 2) / 3⌉. The status
  line shows `TRI+n` as today.
- **CRSR on page 2 or later** does nothing (consumed, no cursor). The waypoint or flight plan field is reachable on
  page 1 only.
- **Outdated searches (#524).** A search result is drawn only if it belongs to the route the page shows now. A cleared
  or changed waypoint (TRI 2, TRI 4) or flight plan number (TRI 6) discards a running search's result.
- **Kept results (maintainer's choice, after the trainer).** Each of TRI 2, TRI 4 and TRI 6 keeps its last result (ESA
  and list) in `VolatileMemory` with the route it was computed for. Entering the page with the same route shows the
  kept result at once, without COMPUTING or a new search. The route is: TRI 2 the waypoint (the present position at
  the time of the search is part of the result, not of the route, so TRI 2 keeps its list as the aircraft flies on);
  TRI 4 the from and to waypoints; TRI 6 the flight plan number and its waypoints, so an edited plan is searched again.
  A search runs when the route differs from the kept one, or nothing is kept.
- **Turned back onto (#525).** Entering the page counterclockwise lands on the last page: at once with a kept result,
  and when the search finishes otherwise. A search started by a new waypoint or plan number starts on page 1.
- **TRI 2 without a fix (#528).** TRI 2 starts its search when the fix arrives if it was opened, or its waypoint
  entered, without one. It does not refresh periodically while shown (trainer). A fix lost while shown keeps the list.
  Without a fix it shows what it shows today (the waypoint line only).

### TRI 1 (#528)

- While shown, TRI 1 recomputes distance, bearing, ETE and fuel required about once a second from the present position.
  A page opened before the fix fills in once the fix arrives; a lost fix shows dashes as today.
- A groundspeed entered by hand stays until a new waypoint is entered; the ETE and fuel follow the new distance at it.
  Without a hand entry, the groundspeed follows the TRI 0 TAS and wind along the new bearing.

### The airspace alert (#523, the issue's comment)

- One `AIRSPACE ALERT:` per Class B or C area and one `INSIDE SPC USE AIRSPACE` when it is entered, not one per sector.
- The area counts as laterally inside when the aircraft is inside any sector, as met by the 10-minute track when any
  sector is, and its distance is the shortest distance to any sector (2 NM rule).
- Vertically, the area is the cylinder of 3-40: every altitude below its highest ceiling counts (plus the buffer). The
  message shows that highest ceiling (`BELOW nnnnnft`), and none if any sector's ceiling is not MSL.
- The messages' own conditions (`AirspaceAlertMessage`, `InsideAirspaceMessage`) test the whole area, not one boundary.

## Non-goals and anti-goals

- No change for the other airspace types: a restricted area or MOA with several parts stays several entries, as today.
- OTH 2, the APT 1 airspace row and CTR 1 (`getAirspacesAt`, `airspaceIntersectionsAlongRoute`) are not changed.
- No periodic refresh of TRI 2's list, and none of TRI 4 or TRI 6 (their routes do not move).
- Anti-goal: an area's message posted again only because the representative copy or sector changed (#410 guards this
  for copies; grouping must not break it).
- Anti-goal: any tick cost worth noticing. TRI 1's recompute is a few great-circle calls; no new airspace search runs
  periodically.
- A hand-entered TRI 1 groundspeed surviving page re-entry (the AVsoftech trainer keeps it) is out of scope; today the
  page recomputes it on entry, and that stays.

## Constraints

- One commit per issue, each with its tests and doc changes (`fixes #NN`). The shared refactor below is its own plain
  commit before them, with no behavior change.
- DOM changes only in `redraw()`; input and search callbacks change state and set `requiresRedraw`.
- Pages are recreated on every knob step; state that must outlive the page lives in `props.memory`. The kept search
  results (below) are new `VolatileMemory` state, reset at power-on like the rest (the guard test covers them).
- `target: es2017`, display text uppercase except the small `ft`/`nm` glyphs.
- Never copy manual text into the repo; cite page numbers.

## Approaches

- **A, chosen by the maintainer: one shared base for TRI 2, 4 and 6, and grouping in `AirspaceAreas`.** The three pages
  carry the same search, formatting and paging code three times, and five of the issues change exactly that code. A
  base class (for example `AirspaceListPage`) holds the search with a request token, COMPUTING, area paging, the
  last-page request and CRSR on later pages; each page supplies its header field and its route. For #523, the grouping
  joins copies (same `airspaceAreaKey`, #410) and Class B/C sectors (same type and name), and each area keeps all its
  sectors, so the lists and the alert test the whole area.
- **B, not chosen: patch each page and dedupe by name.** Smaller, but the duplicated code stays three times over, and an
  alert keyed by name with one sector as the geometry would miss an aircraft inside another sector or post a wrong
  inside message.

## How, as decided

- **Grouping.** The sim holds most areas as two or three copies with different names (#410), and a Class B/C area as
  several sectors with the same name and type. Group by union of the two relations (a union-find over the held
  boundaries): copies by `airspaceAreaKey`; for Class B and C only, sectors by type and name. The relation must use
  every held copy, not only the representative, because a sector's representative name may differ from another's.
  An area offers: a stable key, its display name (the shortest name over all its copies, ties by lowest id, as #410),
  its type, and one boundary per sector (the representative copy of each).
- **Key stability.** The alert's warned and entered maps keep working by area key. The key must not change while the
  area's members stay; a change of membership may re-key it (the sectors of one area normally enter the 100 NM search
  together). The builder picks the key (for example the smallest copy key in the area).
- **Along the route.** `airspacesAlongRoute` lists areas: an area is on the route if any sector meets a leg (or, on
  the first leg, contains the start). Each leg is searched in several circles, and `NearestUtils` holds only what the
  latest circle found, so one search may see only some sectors of an area. The route function therefore collects
  every copy from all its searches and groups them once, at the end, with the same grouping as `AirspaceAreas` (a
  shared function); the list order is the order in which the route first meets each area. It needs the copies from
  `NearestUtils` through a new method or an extended return; `getAirspaces` keeps its current result for CTR 1.
- **Formatting** of an area's two lines stays as today (11-character name line; the rest of a long name and the type on
  the second line).

## Left to the builder

- Names and file layout of the base class and the area type; how TRI 6's `FP` select and the waypoint editors plug
  into the shared header.
- How the last-page request is carried (an override of `setCurrentPage`, or a flag set by the page tree).
- How TRI 1 times its once-a-second recompute (display ticks or a timer) and how it marks a hand-entered groundspeed.
- How TRI 2 notices the fix arriving.
- The order of the issue commits after the refactor, as long as each stands on its own.
- Doc updates: `docs/architecture.md` (airspace grouping, the TRI list base), and a dated block in
  `docs/kln89-trainer-record.md` for the 2026-11-28 checks (report in the session scratchpad; the maintainer's three
  AVsoftech screenshots of TRI 4 COMPUTING, TRI+2 page 2 and D/T 3 after a Direct To outside the plan are part of it).

## Tests

Each behavior at the cheapest stage that sees it: unit tests for the grouping, render tests for the pages and the D/T
rows, the alert with two sectors of one Class B (one message, inside when in either sector, the highest ceiling shown).
Reviewers verify by mutation.
