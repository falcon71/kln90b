# D/T after a loss of fix, the TRI airspace lists and one area per Class B/C — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix #506, #523, #524, #525, #526, #528 and #547 as the approved design describes.

**Architecture:** TRI 2, 4 and 6 move onto one base class (`AirspaceListPage`) that owns the search, its token, the
kept result, COMPUTING and paging by areas. `AirspaceAreas.ts` gains a grouping of boundaries into areas (copies by
geometry, Class B/C sectors by type and name) that the route search and the airspace alert use. The D/T pages beside
FPL 0 stop adding a null `distToActive`.

**Tech Stack:** TypeScript (es2017), `@microsoft/msfs-sdk` FSComponent, Vitest (unit, render, flight).

**Spec:** [docs/superpowers/specs/2026-11-28-dt-tri-airspace-design.md](../specs/2026-11-28-dt-tri-airspace-design.md)

## Global Constraints

- One commit per issue, with its tests and doc changes; message `fixes #NN <description>`. The trainer record and the
  refactor are plain-sentence commits. Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- DOM changes only in `redraw()`/`tick()`; callbacks change state and set `requiresRedraw`.
- `target: es2017`; display text uppercase, small glyphs only for `ft`/`nm`.
- Never copy manual text into the repo; cite page numbers (5-4, 5-5, 3-40, 4-11, 4-16 …) and the trainer record.
- American English; no counts of growing collections in prose.
- Blank and dashes are different behaviors: "blank" is nothing shown, "dashes" is `----` / `--:--` / `---°`. Tests
  assert the exact one.
- Each task: `npx tsc --noEmit` clean and `npm test` green before its commit.
- Work on the branch `dt-tri-airspace` (already created). Never push.

## Review Focus

1. **An area whose sectors are found by different search circles of one route** must be listed once (the per-search map
   only holds the latest circle). → Task 6 test `lists a Class B once when its sectors are found by different search
   circles (#523)`.
2. **A search finishing after its page was left** must not write into a later page or into the kept result of a
   different route. → Task 2 test `does not show the list of a search started before the waypoint was cleared (#524)`
   and Task 3 test `keeps the result of the latest route only (#547)`.
3. **TRI 6 after its flight plan was edited** must search again, not show the kept list. → Task 3 test
   `searches again on TRI 6 after the flight plan was edited (#547)`.
4. **A pilot editing the TRI 1 groundspeed while the 1 Hz recompute runs** must not have the digits overwritten. →
   Task 7 test `keeps a groundspeed entered by hand while the aircraft moves (#528)`.
5. **The 2 NM rule and the 10-minute track against a multi-sector area** use every sector, so an aircraft beside the
   second sector is alerted. → Task 6 test `alerts beside the second sector of a Class B (3-40, #523)`.

---

### Task 0: Record the trainer checks of 2026-11-28

**Files:**
- Modify: `docs/kln89-trainer-record.md` (append a dated block in the style of the existing blocks)

- [ ] **Step 1:** Read the report `C:\Users\denni\AppData\Local\Temp\claude\6f64b9d1d3e0f98f\4e0fafd4-3972-4005-b3fd-b3a1aa162a4c\scratchpad\trainer-report\report.md`
  and the existing blocks of `docs/kln89-trainer-record.md`.
- [ ] **Step 2:** Append a block "2026-11-28 — D/T and TRI (#506, #523, #525, #526, #528, #547)" that records, in your
  own words: the AVsoftech TRI 2/4/6 COMPUTING screens and durations, TRI 6's ESA number, COMPUTING not shown on
  re-entry; the layout from page 2 on (three areas, no header/ESA, blank lines at the end, CRSR inert); landing on the
  last page when turned back; TRI 1 live updates and the kept hand-entered groundspeed (AVsoftech TRI 1, KLN 89 CAL 1);
  TRI 2 without refresh in 2.3 min; Class B/C listed once; D/T 1/2/3 blank after a Direct To outside the plan and back
  after one into it (AVsoftech), dashes in the KLN 89 FPL 0 column in that case; before NAV ready not producible. Also
  the maintainer's three AVsoftech screenshots (TRI 4 COMPUTING KJFK-KLAX, TRI+2 page 2 with three MOAs, D/T 3 blank
  beside FPL 0). Mark the AVsoftech trainer as unreliable, as the record does elsewhere. Copy no screenshots into the repo.
- [ ] **Step 3: Commit** — `git commit -m "Record the trainer checks of the D/T and TRI pages (#506, #523, #525, #526, #528, #547)"`

---

### Task 1: Refactor TRI 2, 4 and 6 onto `AirspaceListPage` (no behavior change)

**Files:**
- Create: `kln90b/pages/left/AirspaceListPage.tsx`
- Modify: `kln90b/pages/left/Tri2Page.tsx`, `Tri4Page.tsx`, `Tri6Page.tsx`
- Test: existing `test/render/pages/left/Tri2Page.test.ts`, `Tri4Page.test.ts`, `Tri6Page.test.ts` (must stay green unchanged)

**Interfaces:**
- Produces:
  - `abstract class AirspaceListPage extends SixLineHalfPage` with
    - `protected lines: string[]` and the existing `redraw()` (five lines per page after the header) moved here;
    - `protected startSearch(esa: number | null, route: LatLonInterface[]): void` — runs `airspacesAlongRoute`, formats
      each airspace into its two lines (`formatAreaLines`), sets `lines`, `numPages`, `currentPage = 0`, `requiresRedraw`;
    - `protected clearList(): void` — `lines = []`, `numPages = 1`, `currentPage = 0`, `requiresRedraw = true`;
    - `export function formatAreaLines(name: string, type: BoundaryType): [string, string]` — today's formatting
      (11-character name line; ` <rest of name><space><type>` second line).
  - TRI 2/4/6 keep their header fields and supply the route; TRI 6 keeps its plan-number guard for now.

- [ ] **Step 1:** Move the duplicated search, formatting and redraw code into `AirspaceListPage`; the three pages call
  `startSearch`/`clearList`. Keep the `console.log` lines out (drop them).
- [ ] **Step 2:** `npx vitest run test/render/pages/left/Tri2Page.test.ts test/render/pages/left/Tri4Page.test.ts test/render/pages/left/Tri6Page.test.ts` — PASS, no test edited.
- [ ] **Step 3:** `npx tsc --noEmit` clean; `npm test` green.
- [ ] **Step 4: Commit** — `git commit -m "Move the airspace list of TRI 2, TRI 4 and TRI 6 into one base page"`

---

### Task 2: #524 — discard an outdated search

**Files:**
- Modify: `kln90b/pages/left/AirspaceListPage.tsx` (and drop TRI 6's own guard)
- Test: `test/render/pages/left/Tri2Page.test.ts`, `Tri4Page.test.ts`

**Interfaces:**
- Produces: `private searchToken = 0` in the base; `startSearch` and `clearList` increment it; a result is applied only
  if its token is still current.

- [ ] **Step 1: Write the failing tests**
  - Tri2: `does not show the list of a search started before the waypoint was cleared (#524)` — area `R-ONE` on the
    route; select TRI 2 (search starts), immediately cursor + CLR the waypoint (or enter `KAAA`), advance 2000 ms;
    expect rows 1–5 to contain no `R-ONE`.
  - Tri4: `does not show the list of the previous route after the to waypoint changed during the search (#524)` —
    TRI 3 from/to with `R-ONE` only on the first route; change the to waypoint on TRI 4 before the search returns; after
    2000 ms no row contains `R-ONE`.
  - To hold the search open, delay the fake boundary search (check `test/harness` for a latency option; if none, add an
    optional `airspaceSearchDelayMs` to the fake platform/boot options).
- [ ] **Step 2:** Run them — FAIL (the old list appears).
- [ ] **Step 3:** Implement the token.
- [ ] **Step 4:** Run the TRI tests — PASS; `npx tsc --noEmit`; `npm test`.
- [ ] **Step 5: Commit** — `fixes #524 TRI 2 and TRI 4 discard an airspace search that a new waypoint has outdated`

---

### Task 3: #547 — COMPUTING while the search runs, and the kept result

**Files:**
- Modify: `kln90b/pages/left/AirspaceListPage.tsx`, `Tri2Page.tsx`, `Tri4Page.tsx`, `Tri6Page.tsx`
- Modify: `kln90b/data/VolatileMemory.ts` (new state, reset at power-on)
- Test: `test/render/pages/left/Tri2Page.test.ts`, `Tri4Page.test.ts`, `Tri6Page.test.ts`, `test/render/data/VolatileMemory.test.ts`
- Doc: `docs/architecture.md` (TRI list section)

**Interfaces:**
- Produces in `VolatileMemory.ts`:
  ```ts
  export interface AirspaceListResult { routeKey: string; esa: number | null; areas: { name: string; type: BoundaryType }[] }
  export interface TriAirspaceState { tri2: AirspaceListResult | null; tri4: AirspaceListResult | null; tri6: AirspaceListResult | null }
  public readonly triAirspaces: TriAirspaceState  // all null; reset to null at every power-on, in the reset beside ctrPage
  ```
- Produces in the base: `protected abstract readonly resultSlot: 'tri2' | 'tri4' | 'tri6'`;
  `protected showOrSearch(routeKey: string, esa: number | null, route: LatLonInterface[]): void` — shows the kept result
  when `routeKey` matches, else starts a search showing COMPUTING; `export function routeKey(points: Facility[], prefix = ''): string`
  built from `ICAO.valueToStringV2(icaoStruct)` plus `lat.toFixed(5)`/`lon.toFixed(5)` of each point (a moved user
  waypoint is a new route). Route keys: TRI 2 `[wpt]`; TRI 4 `[from, to]`; TRI 6 prefix `"<fpl number>|"` plus every leg.
- The list now keeps areas (`{name, type}`) rather than lines; lines are built from them (Task 4 depends on this).

- [ ] **Step 1: Write the failing tests**
  - `shows COMPUTING and a dashed ESA while the search runs (#547)` on each of TRI 2, 4, 6 — with the delayed search:
    rows 1–2 are exactly `'ESA -----ft'`, `' COMPUTING '`, rows 3–5 blank (11 spaces); after the delay row 1 matches
    `/^ESA [ 0-9]{4}[0-9]ft$/` and no row says `COMPUTING`.
  - `shows the kept list at once when turned away and back with the same route (#547)` (TRI 4) — after the search,
    turn to TRI 5 and back to TRI 4 with the delay still configured; the first frame already shows the list, never
    `COMPUTING`.
  - `searches again on TRI 6 after the flight plan was edited (#547)` — kept list for FPL 1; add a waypoint to FPL 1;
    re-enter TRI 6; `COMPUTING` shows.
  - `keeps the result of the latest route only (#547)` — start a search for route A, change to route B before it
    returns, let both finish; `memory.triAirspaces.tri4.routeKey` is B's key.
  - VolatileMemory guard test: set `m.triAirspaces.tri2/tri4/tri6` to a non-null result before the cycle; expect
    `m.triAirspaces` toEqual `{tri2: null, tri4: null, tri6: null}` after.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement. During COMPUTING `lines` = `['ESA -----ft', ' COMPUTING']`; the ESA value is shown with the
  list. TRI 2 without a fix keeps today's display (waypoint line only) and neither shows nor searches.
- [ ] **Step 4:** Tests PASS; `npx tsc --noEmit`; `npm test`.
- [ ] **Step 5:** Update `docs/architecture.md` (the TRI lists: base page, COMPUTING, kept results by route, power-on reset).
- [ ] **Step 6: Commit** — `fixes #547 TRI 2, TRI 4 and TRI 6 show COMPUTING while the airspace search runs and keep their result for the same route`

---

### Task 4: #526 — page by areas; CRSR inert on later pages

**Files:**
- Modify: `kln90b/pages/left/AirspaceListPage.tsx`, `Tri2Page.tsx`, `Tri4Page.tsx`, `Tri6Page.tsx` (header hidden on page 2+, a sixth list line)
- Test: `test/render/pages/left/Tri2Page.test.ts` (rewrite `spreads three areas over two pages …`), `Tri4Page.test.ts`

**Interfaces:**
- Produces: `numPages = 1 + Math.ceil(Math.max(0, areas.length - 2) / 3)`. Page 0: header row, ESA, areas 0–1.
  Page n ≥ 1: areas `2 + 3(n−1)` … `4 + 3(n−1)` over rows 0–5, no header, no ESA; missing rows blank.
  `cursorPressed(): boolean` returns `true` without toggling while `currentPage > 0`.

- [ ] **Step 1: Write the failing tests**
  - Tri2 `shows the ESA and two areas on page 1 and three areas over all six rows on page 2 (5-4, trainer 2026-11-28, #526)`:
    five areas; page 1 rows: header, ESA, name, type, name, type; page 2 rows 0–5: name, type ×3, status `TRI+2`.
  - Tri2 `leaves the rows after the last area blank on a short last page (trainer 2026-11-28, #526)`: three areas; page
    2 rows 2–5 are 11 spaces, row 0 the third area's name.
  - Tri2 `keeps every area's name and type on one page (#526)`: six areas; on every page each name row is followed by
    its ` REST` type row.
  - Tri4 `does not turn the cursor on with CRSR on page 2 (trainer 2026-11-28)`: on page 2 press left CRSR; the status
    line shows no `CRSR`, the page stays on page 2.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `npx tsc --noEmit`; `npm test`.
- [ ] **Step 5: Commit** — `fixes #526 TRI 2, TRI 4 and TRI 6 page by whole areas: two on the first page, three on each later page`

---

### Task 5: #525 — turned back onto the page lands on the last page

**Files:**
- Modify: `kln90b/pages/FiveSegmentPage.tsx` (`SixLineHalfPage.showLastPage()`), `kln90b/pages/PageTreeController.ts:207`, `kln90b/pages/left/AirspaceListPage.tsx`
- Test: `test/render/pages/left/Tri4Page.test.ts`, `Tri2Page.test.ts`, `Tri6Page.test.ts`

**Interfaces:**
- Produces: `public showLastPage(): void` on `SixLineHalfPage`, default `this.setCurrentPage(this.numPages - 1)`;
  `PageTreeController.moveSubpage` calls it instead of `setCurrentPage(numPages - 1)`. `AirspaceListPage` overrides it:
  with a list shown, the last page; while COMPUTING, a flag that the search result honors. A search started by a new
  waypoint or plan number clears the flag (starts on page 1).

- [ ] **Step 1: Write the failing tests**
  - Tri4 `lands on the last page when turned back from TRI 5 after the search (#525)`: five areas, inner knob to TRI 5
    and one step back; status `TRI+4`, rows show the last page (blank-tailed short page).
  - Tri4 `lands on the last page when turned back while the search still runs (#525)`: no kept result (e.g. a new
    route set on TRI 3), delayed search; turn TRI 5 → TRI 4; after the delay the last page is shown.
  - Tri2 `lands on the last page when turned back from TRI 3 (#525)`; Tri6 `lands on the last page when turned back from TRI 0 (#525)`.
  - `starts on page 1 after a new waypoint is entered (#525)` (Tri2).
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS (and the existing page-tree tests of other multi-page pages unchanged); `npx tsc --noEmit`; `npm test`.
- [ ] **Step 5: Commit** — `fixes #525 turning back onto TRI 2, TRI 4 or TRI 6 shows the last page of the airspace list`

---

### Task 6: #523 — one area per Class B/C in the lists and the alert

**Files:**
- Modify: `kln90b/data/navdata/AirspaceAreas.ts`, `kln90b/data/navdata/NearestUtils.ts`, `kln90b/services/AirspacesAlongRoute.ts`,
  `kln90b/pages/left/AirspaceListPage.tsx`, `kln90b/data/navdata/AirspaceAlert.ts`, `kln90b/data/MessageHandler.ts`
- Test: `test/unit/data/navdata/AirspaceAreas.test.ts`, `test/render/services/AirspacesAlongRoute.test.ts`,
  `test/render/data/navdata/AirspaceAlert.test.ts`, `test/render/pages/left/Tri4Page.test.ts`
- Doc: `docs/architecture.md` (Alerts and `NearestUtils` paragraphs)

**Interfaces:**
- Produces in `AirspaceAreas.ts`:
  ```ts
  export interface AirspaceArea {
      readonly key: string;           // a single copy group: its airspaceAreaKey (unchanged from #410); several sectors: the smallest copy key
      readonly name: string;          // shortest name over all copies of all sectors, ties by lowest id
      readonly type: BoundaryType;
      readonly sectors: LodBoundary[]; // one representative copy per sector (the #410 representative)
  }
  export function groupAirspaceAreas(boundaries: Iterable<LodBoundary>): AirspaceArea[]  // order: first appearance in the input
  export function isInsideArea(area: AirspaceArea, lat: number, lon: number): boolean
  export function intersectsArea(area: AirspaceArea, lat1: number, lon1: number, lat2: number, lon2: number): boolean
  export function distanceToAreaNm(area: AirspaceArea, lat: number, lon: number): number
  // AirspaceAreas class: + groupedAreas(): AirspaceArea[] and copies(): LodBoundary[]; areas() unchanged; keyOf removed if unused
  ```
  Grouping: union-find over the boundaries; join two when `airspaceAreaKey` is equal, or when both are Class B (or
  both Class C) and their names are equal.
- Produces in `NearestUtils.ts`: `getAirspaceCopies(lat, lon, radius, maxItems, filter): Promise<LodBoundary[]>` (every
  held copy after the search, same queue). `getAirspaces` unchanged (CTR 1).
- `airspacesAlongRoute(route, utils): Promise<AirspaceArea[]>` — collect copies per leg from all its searches, group all
  of them once, then list areas in the order the legs first meet them (any sector meets the leg, or on the first leg
  contains the start).
- Alert: `checkNearAirspaces` iterates `groupedAreas()`, keys by `area.key`. Vertical check: Class B/C — below the
  highest MSL ceiling of its sectors plus the buffer, no ceiling check if any sector's ceiling is not MSL; other types —
  today's check on the area's single sector. Message text from `area.name`, `area.type`, and that highest ceiling
  (`BELOW nnnnnft`) for B/C. `AirspaceAlertMessage`/`InsideAirspaceMessage` take an `AirspaceArea` and use `isInsideArea`.

- [ ] **Step 1: Write the failing tests**
  - Unit `groupAirspaceAreas`: `joins two Class B sectors of the same name into one area (#523)`;
    `joins a renamed copy of one sector with the other sector (#410, #523)` (sector A + copy A' named differently +
    sector B: one area, name the shortest); `keeps two restricted areas of the same name apart (#523)`;
    `keeps a Class B and a Class C of the same name apart`; `keys a single copy group by its airspaceAreaKey (#410)`.
  - Render `AirspacesAlongRoute`: `lists a Class B once when the route crosses two of its sectors (#523)`;
    `lists a Class B once when its sectors are found by different search circles (#523)` (a route long enough to be
    split, sector 1 near the start and sector 2 near the end, outside each other's circle).
  - Render Tri4: `lists SEATTLE CL B once for a route through two of its sectors (#523)`.
  - Render alert: `posts one AIRSPACE ALERT for two sectors of a Class B (3-40, #523)` (exactly one `AIRSPACE ALERT:`
    on the MSG page); `shows the highest ceiling of the sectors (3-40, #523)` (sectors 7000 and 10000 ft: `BELOW 10000ft`);
    `posts one INSIDE SPC USE AIRSPACE when inside a Class B with two sectors (#523)`;
    `alerts beside the second sector of a Class B (3-40, #523)` (aircraft 1 NM from sector 2, far from sector 1);
    `keeps INSIDE SPC USE AIRSPACE when moving from one sector into the next (#523)`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS, existing #410/#412 tests unchanged; `npx tsc --noEmit`; `npm test`.
- [ ] **Step 5:** Update `docs/architecture.md`.
- [ ] **Step 6: Commit** — `fixes #523 a Class B or C area is one area in the TRI lists and the airspace alert, over all its sectors`

---

### Task 7: #528 — TRI 1 follows the aircraft; TRI 2 searches once the fix arrives

**Files:**
- Modify: `kln90b/pages/left/Tri1Page.tsx`, `kln90b/pages/left/Tri2Page.tsx`
- Test: `test/render/pages/left/Tri1Page.test.ts`, `Tri2Page.test.ts`

**Interfaces:**
- Tri1: `tick(blink)` recomputes every fourth display tick (about 1 s) through a `recompute()` that `setTo` shares;
  `private gsByHand = false` — set by `setGS`, cleared by `setTo`; while set, `recompute` keeps `this.gs` and does not
  call `setSpeed`.
- Tri2: while it has a waypoint but no fix, it checks the fix in `tick` and calls `showOrSearch` once the fix is valid.

- [ ] **Step 1: Write the failing tests**
  - Tri1 `follows the present position while shown (#528)`: KBBB 60 NM due south; `moveAircraft` 10 NM south; after
    1.5 s the distance reads `50nm`.
  - Tri1 `fills in once the fix arrives when selected before it (#528)`: `coldGps: true`, waypoint entered, distance
    row dashed; advance until `gps.isValid()`; the distance reads a number.
  - Tri1 `keeps a groundspeed entered by hand while the aircraft moves (#528, trainer 2026-11-28)`: enter 050 kt; move
    10 NM; GS still `050kt`, ETE = new distance at 50 kt (50 NM → `1:00`).
  - Tri1 `takes the TAS and wind groundspeed again after a new waypoint (#528)`.
  - Tri2 `searches once the fix arrives when selected before it (#528)`: `coldGps: true`, area on the route; after the
    fix and the search the area is listed.
  - Tri2 `keeps its list while the aircraft flies on (trainer 2026-11-28)`: after the list, move the aircraft past the
    area; the area stays listed after 15 s.
- [ ] **Step 2:** Run — FAIL (the first, second, third and fifth).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS; `npx tsc --noEmit`; `npm test`. Tick cost: `recompute` is two great-circle calls; no benchmark needed.
- [ ] **Step 5: Commit** — `fixes #528 TRI 1 follows the present position while shown, and TRI 2 searches once the fix arrives`

---

### Task 8: #506 — D/T rows while flagged and before the first navigation

**Files:**
- Modify: `kln90b/pages/right/Dt1FplPage.tsx`, `Dt2FplPage.tsx`, `Dt3FplPage.tsx`, `Dt3OtherPage.tsx` (and `Dt1OtherPage.tsx`/`Dt2OtherPage.tsx` if they assert `distToActive!`)
- Test: `test/render/pages/right/Dt1Page.test.ts`, `Dt2Page.test.ts`, `Dt3Page.test.ts`

**Interfaces:**
- Beside FPL 0: when `distToActive === null` and a leg is active, the active row and every later row get
  `{dis: null, ete/eta/dtk: null}` (rendered as dashes; they stay visible). `isAhead(legIdx, actIdx)` with `actIdx === -1`
  and no Direct To returns `legIdx >= 1` (first row blank, figure 4-56). A Direct To outside the plan stays blank.
- D/T 3 beside another page: the following block's DIS and DTK are null while `distToActive` is null.

- [ ] **Step 1: Write the failing tests** (flag with `unit.props.sensors.in.gps.reset()` and 1500 ms, as `FlightplanArrow.test.ts` does; world `dtWorld()`)
  - Dt1 `shows dashes in the active and later rows while the navigation is flagged (4-16, figure 4-56, #506)`: rows 2–4
    exactly `'----    --:--'`-style (assert the DIS slice `'----'` and the ETE slice `'--:--'`), row 1 (KAAA) blank.
  - Dt2 same with DIS `----` and ETA dashes; Dt3 same with DIS `----` and DTK `---°` (check the exact dash form the
    DTK display renders for null).
  - Change Dt1 `shows dashes beside the waypoints of FPL 0 before the unit navigates (4-16, figure 4-56)`: row 1 (KAAA)
    is blank (11 spaces), row 2 starts `----`. Check the D/T 2 and D/T 3 pre-navigation tests the same way and make
    their first row blank.
  - Dt3 `shows dashes in the following block beside another page while the navigation is flagged (#506)`: DIS
    `----nm`, DTK dashes.
  - Keep green: the `is blank beside FPL 0 during a Direct To to a waypoint outside the plan (#296)` tests.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement; remove the non-null assertions on `distToActive` in these pages.
- [ ] **Step 4:** PASS; `npx tsc --noEmit`; `npm test`.
- [ ] **Step 5: Commit** — `fixes #506 D/T 1, D/T 2 and D/T 3 show dashes instead of distances from the active waypoint while the navigation is flagged`

---

### Task 9: Whole-branch check

- [ ] `npx tsc --noEmit`, `npm test`, `npm run build` (no new circular-dependency warnings compared with master).
- [ ] `git log master..` shows the trainer record, the refactor and one `fixes #NN` commit per issue.
