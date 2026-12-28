# The Window of the Flight Plan Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The flight plan pages of both units scroll as the KLN 89 trainer does (#644 to #648, #650, #651, #652), on one shared window rule. Added on 2026-12-28, at the maintainer's request: the KLN 89's view on the active leg and its symbols (#655 to #659, tasks 11 to 15).

**Architecture:** Four pure functions in the core decide the top row and what each row shows, over positions only. The KLN 90B's `FlightplanList` and the KLN 89's `FlightplanView.ts`/`FlightplanList.tsx` call them and keep everything else: which positions exist, stops, label, entries, drawing. The rule comes from the KLN 90B first, without a change of behavior; then one commit per issue.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent JSX), Vitest (unit in Node, render in happy-dom).

**Spec:** `docs/superpowers/specs/2026-12-28-fpl-window-design.md` (section numbers below are the spec's)

## Global Constraints

- Work on branch `fpl-window-644-648`. Never push. Never close an issue by hand.
- One commit per issue: `fixes #NN <description>`, with its tests and docs in the same commit; other commits are plain sentences. End every message with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- The core imports from no unit and has no unit name in a condition, a parameter or an option. Comments in the core name the guide of a page number (`KLN 90B 4-8`, `KLN 89 4-9`).
- `target: es2017`; no `await` right after a prefix operator; overriding members carry `override`.
- DOM changes only inside display ticks. Special glyphs in KLN 89 source and tests as `\u` escapes.
- American English. No manual text in the repository, page numbers only. No counts in prose for things that grow.
- After a change in the core, run `npm test` and `npm run typecheck` for all projects from the root. Otherwise the unit's own.
- A present test may change its expectation only where the task says so or a trainer reading in `report-fpl-window.md` shows the new rows. Name the reading in the test's comment. Anything else that turns red is a bug of the change.
- An `it.fails` pin of the issue becomes a plain `it` in the commit that fixes it.

## Review Focus

1. A plan replaced by a much shorter one while its page is scrolled (an EFB route, `setFlightplan` in a test): the page still shows at least one row. Task 6, both units.
2. All waypoints of a KLN 90B numbered plan deleted one by one from a scrolled page: `LOAD FPL 0?` and `1:` show. Task 6.
3. CLR twice within one display tick on a scrolled FPL 0 of the KLN 89: the scroll is given up all the same. Task 9.
4. CLR while an append waits for its approval on the KLN 90B: one blank row, not two. Task 7.
5. CRSR on a plan that is one procedure waypoint alone (#634): the header without a scroll, and one click counter-clockwise the label over the empty row. Task 8.

## File Structure

| File | Responsibility |
|---|---|
| Create `klncore/src/data/flightplan/PlanWindow.ts` | the window's arithmetic |
| Create `klncore/test/unit/data/flightplan/PlanWindow.test.ts` | its tests |
| Create `docs/kln89-trainer-data/2026-12-28/report-fpl-window.md` | the trainer report |
| Modify `kln90b/src/controls/FlightplanList.tsx`, `FlightplanListItem.tsx` | the KLN 90B's list |
| Modify `kln89/src/controls/FlightplanView.ts`, `FlightplanList.tsx`, `kln89/src/pages/FplPage.tsx` | the KLN 89's list |
| Test `kln90b/test/render/controls/FlightplanList.test.ts`, `kln90b/test/render/pages/left/FplPage.test.ts` | |
| Test `kln89/test/unit/controls/FlightplanView.test.ts`, `kln89/test/render/pages/FplPage.test.ts`, `FplApproach.test.ts`, `FplSidStar.test.ts` | |

Commands: `npm test -w klncore`; in `kln89/` or `kln90b/`: `npx vitest run --project render test/render/…/X.test.ts`.

---

### Task 1: The trainer's report and its record

**Files:**
- Create: `docs/kln89-trainer-data/2026-12-28/report-fpl-window.md`
- Modify: `docs/kln89-trainer-record.md` (a block at the end)

- [ ] **Step 1:** Copy `C:\Users\denni\AppData\Local\Temp\claude\s\024696202178\scratchpad\trainer-report.md` there. Drop the sentences that point to raw files (`tr/out`, `tr/obs_*`), which are not kept; change nothing else.
- [ ] **Step 2:** Add the block `**2026-12-28, the window of the flight plan pages (#644 to #648)**` in the style of the blocks before it: the method (hidden instances at speed 5), one bullet per section A to E and one for the cursor going off, each with its confidence, the link to the report, what is not settled, and the outcome: #644 to #648 confirmed, #650 and #651 filed. In the block before it, end the sentence "The numbered plans were not looked at." with "then; the next block has them."
- [ ] **Step 3:** Commit: `Record the trainer check of the flight plan pages' window (references #644, #645, #646, #647, #648)`

### Task 2: The core functions, used by the KLN 90B

**Files:**
- Create: `klncore/src/data/flightplan/PlanWindow.ts`, `klncore/test/unit/data/flightplan/PlanWindow.test.ts`
- Modify: `kln90b/src/controls/FlightplanList.tsx`, `klncore/docs/contents.md` (`data/flightplan/`)

**Interfaces — Produces:**

```ts
export interface PlanWindow {
    /** The rows the list has on the page */
    readonly rows: number;
    /** The positions of the plan's list, the blank row at its end included */
    readonly length: number;
    /** The position the bottom row holds while it lies further down: the last waypoint; -1 without one */
    readonly last: number;
}
export function scrollToCursor(top: number, target: number, window: PlanWindow): number;
export function keptTop(top: number, window: PlanWindow): number;
export function automaticTop(top: number, window: PlanWindow): number;
/** null for an empty row */
export function positionInRow(row: number, top: number, window: PlanWindow): number | null;
```

- [ ] **Step 1: Write the failing tests**

```ts
/** A plan of n waypoints with the blank row behind them */
const plan = (n: number, rows: number): PlanWindow => ({rows, length: n + 1, last: n - 1});
/** What the rows show, waypoints from 1 */
const shown = (top: number, w: PlanWindow) => Array.from({length: w.rows}, (_, r) => positionInRow(r, top, w)).map(p => p === null ? null : p + 1);

it.each([ // [rows, waypoints, top, target, expected top]
    [4, 5, 0, 2, 0], [4, 5, 0, 3, 1],            // down: the row above the bottom row
    [4, 5, 1, 4, 1], [4, 5, 1, 5, 2],            // the last waypoint and the blank row: the bottom row
    [3, 5, 1, 3, 2], [3, 5, 2, 4, 2], [3, 5, 2, 5, 3], // a numbered plan of the KLN 89
    [6, 8, 1, 6, 2], [6, 8, 2, 7, 2], [6, 8, 2, 8, 3], // the KLN 90B
    [4, 5, 2, 1, 1], [4, 5, 2, 3, 2],            // up: the top row; inside the page nothing
    [4, 2, 0, 2, 0],                             // a plan that fits
])('scrollToCursor: %i rows, %i waypoints, top %i, cursor to %i', (rows, n, top, target, expected) => {
    expect(scrollToCursor(top, target, plan(n, rows))).toBe(expected);
});

it('positionInRow: the last waypoint in the bottom row, then the rows to the blank one, then nothing', () => {
    expect(shown(0, plan(5, 4))).toEqual([1, 2, 3, 5]);
    expect(shown(1, plan(5, 4))).toEqual([2, 3, 4, 5]);
    expect(shown(2, plan(5, 4))).toEqual([3, 4, 5, 6]);
    expect(shown(2, plan(4, 4))).toEqual([3, 4, 5, null]);
    expect(shown(2, plan(2, 4))).toEqual([3, null, null, null]);
});

it('positionInRow: a position behind the last waypoint is not pinned (a fence, KLN 90B 6-5)', () => {
    // waypoints 0 to 5, a fence at 6, the blank row at 7
    const w = {rows: 4, length: 8, last: 5};
    expect([0, 1, 2, 3].map(r => positionInRow(r, 0, w))).toEqual([0, 1, 2, 5]);
    expect([0, 1, 2, 3].map(r => positionInRow(r, 3, w))).toEqual([3, 4, 5, 6]);
});

it('keptTop: stays while one row of the plan is left', () => {
    expect(keptTop(2, plan(4, 4))).toBe(2);
    expect(keptTop(2, plan(2, 4))).toBe(2);
    expect(keptTop(9, plan(2, 4))).toBe(2);
    expect(keptTop(-1, plan(2, 4))).toBe(0);
});

it('automaticTop: no further than the last waypoint in the bottom row', () => {
    expect(automaticTop(4, plan(6, 4))).toBe(2);
    expect(automaticTop(10, plan(20, 4))).toBe(10);
    expect(automaticTop(1, plan(3, 4))).toBe(0);
    expect(automaticTop(6, plan(8, 6))).toBe(2);
});
```

- [ ] **Step 2:** `npm test -w klncore` → FAIL, the module is missing.
- [ ] **Step 3: Implement.** The rules: `scrollToCursor` gives `target` when it is above `top`, else the larger of `top` and `target - (rows - 1)` for `target >= last` or `target - (rows - 2)` otherwise. `positionInRow` gives `last` in the bottom row when `last > top + row`, else `top + row` while below `length`. `keptTop` holds `top` in 0 to `length - 1`, `automaticTop` in 0 to `last - (rows - 1)` (never below 0). Comments cite the trainer (2026-12-28), KLN 90B 4-3 and 4-8, KLN 89 4-3 and 4-9.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5: The KLN 90B's list.** In `FlightplanList` add `private planWindow(): PlanWindow` (`rows: this.height`, `length` the number of children, `last` today's `lastWaypointChildIdx`). `calculateRequiredScrollIdx`, `getRowChild` (null for no position), the active leg's scroll in `tick` and the clamp in `refresh` (still `automaticTop`) use the core. `maxScrollIdx` and `isLastWaypointInView` go. No behavior changes.
- [ ] **Step 6:** `npm test` and `npm run typecheck` in the root → PASS **with no test of `kln90b` touched**.
- [ ] **Step 7:** Commit: `Move the scroll rule of the KLN 90B's flight plan pages to the core`

### Task 3: #652, the last waypoint instead of the fence (KLN 90B)

**Files:** Modify `kln90b/src/controls/FlightplanList.tsx`; Test `kln90b/test/render/pages/left/FplPage.test.ts`

**Interfaces — Produces:** `planWindow().last` = the index of the last child that is a `FlightplanListItem` with `origWptIdx !== -1`, or -1.

- [ ] **Step 1: Failing test.** Give `rnavWorld` a parameter for the missed approach's legs (default as now). With none, load the approach as `bootWithApproach` does, delete KPRC on FPL 0 and go to the top: `it('keeps the MAP in the bottom row, not the fence behind it (4-8, #652)')` expects `left()[5]` to be `'  5 MAPAA'` followed by the MAP suffix glyph as the file's other approach tests write it, and rows 1 to 5 ENRAA, the header, IAFAA, IFAAA, FAFAA. Then the outer knob down to MAPAA: it takes the bottom row without a scroll; one more click, onto the blank row, shows the fence above it.
- [ ] **Step 2:** Run → FAIL with `*NO WPT SEQ`.
- [ ] **Step 3:** Implement `last`. An append row of its own does not exist yet: the blank row stays at `origWptIdx === -1`.
- [ ] **Step 4:** `npm test -w kln90b` → PASS.
- [ ] **Step 5:** Commit: `fixes #652 KLN 90B: A plan that ends with an approach's MAP keeps that waypoint in the bottom row of its page, not *NO WPT SEQ`

### Task 4: #645, the last waypoint takes the bottom row (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanView.ts`, `FlightplanList.tsx`; Test the unit and render files of the KLN 89, `kln90b/test/render/controls/FlightplanList.test.ts` (pin)

**Interfaces:**
- Consumes: the core functions of Task 2.
- Produces: `planWindow(items: readonly number[], rows: number, room: boolean, leadingEmpty: boolean): PlanWindow` in `FlightplanView.ts`, over positions of S. `scrollTop` and `lowestTop` are gone. `clampTop` and the signature of `viewRows` stay.

- [ ] **Step 1: Failing tests.** Turn the #645 pin into `it` and extend it: after waypoint 5 one more click gives `['3', '4', '5', '6']` with the cursor on 6. Add to `FplPage.test.ts`, "a numbered plan of five": on FPL 1 with `TWENTY.slice(0, 5)`, from row 1 the rows under the header per click are `1 2 5` (cursor 1), `1 2 5` (label), `1 2 5` (2), `2 3 5` (3), `3 4 5` (4), `3 4 5` (5), `4 5 6` (6); and back `4 5 6` (5), label, `4 5 6` (4), `3 4 5` (3), `2 3 5` (2), `1 2 5` (1). In `FlightplanView.test.ts` rewrite the `scrollTop` cases as `scrollToCursor` over `planWindow`, the expected tops unchanged but where the target is the last waypoint; the fence's cases keep 3, 4, 5 and 5.
- [ ] **Step 2:** Run → the new ones FAIL.
- [ ] **Step 3:** Implement. `viewRows` draws by `positionInRow` over the clamped top. `scrollToStop` and `reveal` in the list both take `scrollToCursor`. Delete the special case for the fence and the one for a plan that fits; #634's tests hold them.
- [ ] **Step 4: Pin for the KLN 90B** (green at once): FPL 4 with eight waypoints, the cursor on 7 and on 8 shows 3 to 8, on the blank row 4 to 9.
- [ ] **Step 5:** Docs: the class comment of the list, `kln89/docs/architecture.md` (the window's bullet), and in the roadmap's calls without a source drop those the trainer has now answered: the one-row scroll past the fence, the scroll after ENT ENT, the scroll past the fence in a long plan.
- [ ] **Step 6:** `npm test`, `npm run typecheck` → PASS. Commit: `fixes #645 KLN 89: The cursor goes onto the last waypoint in the bottom row of a flight plan page without a scroll`

### Task 5: #650, the automatic view stops at the last waypoint (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanView.ts`, `FlightplanList.tsx`; Test as Task 4

**Interfaces — Produces:** `autoTop(items, activeIdx, isDirectTo, rows: number)`, same result type.

- [ ] **Step 1: Failing tests.** Unit, with 4 rows: `autoTop(legs(6), 5, false, 4).top` is 2, `autoTop(legs(4), 2, false, 4).top` 0, `autoTop(legs(8), 7, false, 4).top` 4, `autoTop(legs(20), 11, false, 4).top` 10; `[HEADER_STAR, 0]` with nothing active still 1. Render: FPL 0 with `TWENTY.slice(0, 6)`, sequenced to leg 5-6, shown afresh: `['3', '4', '5', '6']`.
- [ ] **Step 2:** Run → FAIL (4, 5, 6, 7 in the render test).
- [ ] **Step 3:** Implement with `automaticTop`, but never above the first item: a header that starts the plan stays on the top row (#634).
- [ ] **Step 4: Pin for the KLN 90B:** eight waypoints, the aircraft at 47.65 N 8 E: leg 7-8 active, rows 3 to 8.
- [ ] **Step 5:** Docs as in Task 4, tests, commit: `fixes #650 KLN 89: FPL 0 with the cursor off keeps the last waypoint in the bottom row when one of the last legs is active`

### Task 6: #647, a deletion keeps the top row (both units)

**Files:** Modify `FlightplanView.ts`, `FlightplanList.tsx` of the KLN 89, `FlightplanList.tsx` of the KLN 90B; Test the render files of both

**Interfaces — Produces:** `clampTop` is gone, `keptTop` takes its place everywhere.

- [ ] **Step 1: Failing tests, KLN 89** (cursor position in brackets; `''` an empty row):
  - The #647 pin as `it`, and on: delete 4 → `[3, 4, '', '']` with the cursor on 4, delete 3 → `[3, '', '', '']`, cursor on 3; counter-clockwise `[2, 3, '', '']`, then `[1, 2, 3, '']`.
  - Five waypoints, rows 2 3 4 5, delete 4 → `[2, 3, 4, 5]` with 5 the blank row.
  - Nine waypoints, rows 3 4 5 9, delete 5 → 3 4 5 8, cursor on 5; delete the top row's 3 → 3 4 5 8, cursor on 3.
  - The numbered plan, rows 4 5 6, delete 5 → 4, `5:_____`, empty.
  - The short view, then an append: 3 4 5 6, the cursor on 6.
  - `FplSidStar.test.ts`: `DELETE STAR?` with its header on the top row and only the airport behind it → the airport, the blank row, two empty rows, the cursor on the airport.
  - The same short view with the cursor off, and off and on again, nothing active.
- [ ] **Step 2: Failing tests, KLN 90B** (`FlightplanList.test.ts`): FPL 4 with eight, the cursor on 8 after the blank row (rows 4 to 9), delete → `4, 5, 6, 7, 8:` and an empty row, the cursor on the blank row in screen row 4. #319's two tests become one: FX7AA deleted in 3 to 8 → 3, 4, 5, 6, `7:FX8AA`, `8:`; the comment names the maintainer's ruling of 2026-12-28 and that 4-8 shows another case.
- [ ] **Step 3: Review Focus 1 and 2.** Both units: the page scrolled to its end, the cursor on, then the plan replaced by one of two waypoints: at least one row of it shows and no error is reported (KLN 90B: `refreshFpl` as the unit does for a changed plan). KLN 90B: FPL 4 with eight, all deleted from the end one by one: `LOAD FPL 0?` in row 0, `1:` in row 1, the cursor on it.
- [ ] **Step 4:** Run → FAIL as expected.
- [ ] **Step 5:** Implement. KLN 90B: `refresh` keeps the offset by `keptTop`, and an empty plan starts at 0. KLN 89: an empty plan is at its start by itself.
- [ ] **Step 6:** Docs: `kln90b/docs/architecture.md` (the bullet on `FlightplanList.refresh`), the KLN 89's window bullet and class comment. `npm test`, typecheck.
- [ ] **Step 7:** Commit: `fixes #647 Deleting a waypoint keeps the top row of a flight plan page, on both units`

### Task 7: #646, the next blank row under an append; an entry never scrolls (both units)

**Files:** as Task 6, and `kln90b/src/controls/FlightplanListItem.tsx`

**Interfaces — Produces:**
- KLN 89: `ENTRY_ROW` exported from `FlightplanView.ts`; `planWindow`'s `last` is the entry's position where the entry stands right in front of the last waypoint. `Entry.append` is gone.
- KLN 90B: `FlightplanListItem.isAppendOpen(): boolean` (the row is not in the plan and its editor is entered, the wait for the approval included); a class `NextBlankRow implements UiElement` in `FlightplanList.tsx`, the last child after the blank row.

- [ ] **Step 1: Failing tests, KLN 89:**
  - The #646 pin as `it`; the same on an empty numbered plan: `Copy FPL 0?`, `1:ADAME`, `2:_____`, empty; CLR brings one blank row back.
  - Nineteen waypoints, rows 17 18 19 and the entry 20 in the bottom row: no scroll, and a click of the outer knob after the approval finds no further stop.
  - No blank row once the entry fills the plan: by a STAR in the plan as in report B.1 (18 en route, a STAR, its airport; a STAR waypoint deleted for a short view): the entry in front of the airport shows no blank row, and with one waypoint fewer it does.
  - An entry in front of the last waypoint in the bottom row, five waypoints, rows 2 3 4 5: rows 2 3 4 and `5:ADAME`; CLR brings 2 3 4 5 back; approved → 3 4 5 6, the cursor on 6.
- [ ] **Step 2: Failing tests, KLN 90B:**
  - Figures 4-4 to 4-6: an empty FPL 7, one click of the left inner knob: row 1 the entry, row 2 `'  2:       '`; the same while the waypoint page waits for the approval; after it figure 4-7 as now.
  - FPL 4 with two waypoints: `3:A` and `4:` below; the outer knob finds no stop on row 4.
  - A numbered plan of 29, scrolled to its end: the entry of the 30th shows no `31:`, also one in front of a waypoint.
  - FPL 4 with eight, rows 3 to 8, the cursor on 8, the inner knob: rows 3 to 7 stay and the bottom row is `8:A`; approved: 4 to 9 with the cursor on `9:FX8AA`.
  - **Review Focus 4:** CLR during the approval of an append: exactly one blank row, `3:`, with the cursor on it.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4: Implement, KLN 89.** `blankEndShown` asks `fits` with the entry counted, for an append too. `reveal` stays for the entry after the make-room question.
- [ ] **Step 5: Implement, KLN 90B.** `NextBlankRow` draws the number behind the blank row's in the columns of a blank row while `isAppendOpen()` is true, else nothing, and changes only in its tick. It is no field and no `ListItem`, so the cursor's count does not change. It exists where the plan takes a waypoint after the append: always on FPL 0, on a numbered plan below 29 waypoints. `planWindow().length` counts it only while it shows. `createLeg` on a numbered plan drops the blank row (`hasTrailingBlank`) when the entry makes 30; ending the entry rebuilds it. `last` is the entry's child where the entry stands right in front of the last waypoint.
- [ ] **Step 6:** Docs of both units; the roadmap's note that `blankEndShown` cannot be told from the en route rule goes. `npm test`, typecheck.
- [ ] **Step 7:** Commit: `fixes #646 The next blank row shows under a waypoint that is appended to a flight plan, and opening an entry scrolls nothing, on both units`

### Task 8: #644, CRSR lands on a header on the top row (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`, `kln89/src/pages/FplPage.tsx`; Test `FplSidStar.test.ts`, `FplApproach.test.ts`

**Interfaces — Produces:** `FlightplanList.focusTopRow(): void` instead of `focusLabel`.

- [ ] **Step 1: Failing tests:**
  - The #644 pin as `it` (Review Focus 5), then `walk(unit, -1)` → `['label']` with the rows `LABEL_ON_TOP`.
  - The two tests "CRSR scrolls it back for the label" (`FplSidStar.test.ts`, `FplApproach.test.ts`) become: CRSR → `CHANGE STAR?` / `CHANGE APPR?` with the rows unchanged; one click counter-clockwise → the waypoint in front (`1`, BAE; `2`, C29) on the top row with the cursor and the label's text in its row, the header below it; clockwise from the header → the procedure's first waypoint, no label in between, no scroll.
  - A SID the same, through its loaded plan.
  - The controls: a plain waypoint and the fence on the top row → the label, nothing scrolls.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `focusTopRow` puts the stop on the header of the top row, else on the label. `stops()` has no `LABEL` while a header is on the top row, unless the row above it is the empty row. **`setFocused(true)` must no longer scroll:** it runs before `placeCursor` and would bring the empty row in; `focusFirstStop` and `focusLastStop` scroll for the other ways onto the list.
- [ ] **Step 4:** Tests that press CRSR on a plan starting with a header and expect the label get one click counter-clockwise more (report E.1). `npm test -w kln89` → PASS.
- [ ] **Step 5:** Docs: the class comment, `placeCursor`'s comment, architecture.md and its brief, the roadmap's call "counter-clockwise the label met twice". Commit: `fixes #644 KLN 89: CRSR on FPL 0 puts the cursor on a procedure's header that is on the top row`

### Task 9: #648, `Delete FPL?` gives up the scroll (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`, `kln89/src/pages/FplPage.tsx`; Test `kln89/test/render/pages/FplPage.test.ts`, `kln90b/test/render/controls/FlightplanList.test.ts` (pin)

**Interfaces — Produces:** `FlightplanList.setDeleteQuestion(asked: boolean): void`: while asked, the view starts at the plan's first item; asking drops the held view at once.

- [ ] **Step 1: Failing tests:**
  - The #648 pin as `it`.
  - Twenty waypoints with leg 11-12 active, scrolled by the cursor to its start, cursor off: under the question `['', '1', '2', '20']`, after CLR `['11', '12', '13', '20']`; the same dropped by CRSR and by a click of each knob. Without a scroll the question shows the same rows.
  - FPL 1 with five, scrolled to its end: under the question 1 2 5, after CLR 1 2 5 under `Use? Inverted?`.
  - **Review Focus 3:** scrolled, cursor off, CLR twice without a tick in between, then a tick: the automatic view.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: `FplPage.clear` calls it when it asks, and `FplPage.tick` passes the header's `question` beside `setRows`.
- [ ] **Step 4: Pin for the KLN 90B:** FPL 4 with eight scrolled to its end, cursor off, CLR: `DELETE FPL?`, 1 to 4 and 8; CLR: `USE? INVRT?` over the same.
- [ ] **Step 5:** Docs, tests, commit: `fixes #648 KLN 89: Delete FPL? shows the plan from its start and gives up a scrolled view`

### Task 10: #651, the cursor going off after the active leg changed (KLN 89)

**Superseded** by the spec's section 3.5, corrected on 2026-12-28 by the trainer's last readings; the text below is the plan as it was.

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`; Test `kln89/test/render/pages/FplPage.test.ts`

**Interfaces — Produces:** in place of `held` and `marked`: `private viewKept: boolean` and `private seen: {leg: KLNFlightplanLeg | null, directTo: boolean, marked: boolean}`, one object, updated in place in every display tick.

The rule: the cursor coming onto the list keeps the view (`viewKept = true`). A change of the active leg, of the Direct To or of the marking (#633) since the last display tick ends that, with the cursor on too (`viewKept = false`), and so does `Delete FPL?`. With the cursor off and the view not kept, the automatic view shows. A numbered plan has no such change. An edit or a scroll of the cursor changes nothing about it.

- [ ] **Step 1: Failing tests:** twenty waypoints, the cursor on, `sequenceToNextWaypoint()` and a tick, then seven clicks down (`6 7 8 20`), CRSR → `['2', '3', '4', '20']` (report "Cursor off and the active leg"). A deletion at the end without a scroll of the cursor before it, the leg unchanged: the short view stays with the cursor off (report A.7). The leg changed with the cursor on, CRSR off and on again, a scroll, CRSR: the scrolled view stays.
- [ ] **Step 2:** Run → the first and, where the view was not scrolled, the second FAIL.
- [ ] **Step 3:** Implement. #633's tests and the present tests of a scrolled view stay green; `scrollTo` no longer notes anything, so it and the plain assignment of `reveal` become one.
- [ ] **Step 4:** Docs: the class comment, architecture.md and its brief, the roadmap's call "a view of FPL 0 the cursor scrolled stays until …" (its source is the trainer now; the rule is of medium confidence).
- [ ] **Step 5:** `npm test`, typecheck. Commit: `fixes #651 KLN 89: FPL 0 goes back to the active leg when the cursor goes off after the leg changed`

### Task 11: #659, the alert's start gives up a kept view (KLN 89)

**Superseded** by the spec's section 3.5, corrected on 2026-12-28 by the trainer's last readings; the text below is the plan as it was.

**Files:** as Task 10

**Interfaces — Consumes:** `viewKept` and `seen` of Task 10; `nav.waypointAlert`, which is on during a turn too. Produces: `seen.alert: boolean`.

- [ ] **Step 1: Failing tests** (report "Entry and alert on FPL 0", points 2 to 4), with the alert set by flying as "the arrow on FPL 0 flashes during the alert" does, or by a stub where only the edge matters:
  - Cursor off, scrolled away, a plan leg: at the alert's start the automatic view; the same on a Direct To to a waypoint of the plan.
  - Cursor on and scrolled away at the alert's start: no row moves; CRSR during the alert → the automatic view.
  - During the alert the cursor on, a scroll, the cursor off: the scrolled view stays, also when the alert ends without a change of the leg.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: the alert going on since the last display tick is a change as the leg's; the alert going off is none.
- [ ] **Step 4:** Docs. Commit: `fixes #659 KLN 89: A scrolled FPL 0 goes back to the active leg when the waypoint alert starts`

### Task 12: #656, the fence as the row in front of the active waypoint (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanView.ts`; Test `FlightplanView.test.ts`, `FplApproach.test.ts`

- [ ] **Step 1: Failing tests.** Unit, items `[0, 1, HEADER_APP, 2, 3, 4, FENCE, 5, 6, 7, 8, 9]`, a Direct To to 5, 4 rows: top 6 (the limit would allow 8; report "Cell 7 of a header", point 6). With `[…, FENCE, 5, 6, 7]`: 6, the limit's row too. Render: BAE, C29, NDB 23 of KUGN, KUGN and two more en route waypoints, a Direct To to UGh: the fence with the label on the top row, then UGh with the arrow.
- [ ] **Step 1b: Failing tests for a header in front of waypoint 1:** a plan that starts with a STAR and a Direct To to its first waypoint: the header on the top row, waypoint 1 with the arrow, waypoint 2, the last one; no empty row and no label (report "Delete FPL? during a Direct To to waypoint 1", the STAR's row). Unit: `autoTop([HEADER_STAR, 0, 1, 2], 0, true, 4)` gives top 1 without the empty row. The cursor going to the label still brings the empty row. Where no header is in front, a Direct To to waypoint 1 keeps its empty row.
- [ ] **Step 2:** Run → FAIL (5).
- [ ] **Step 3:** Implement: the anchor is the item in front of the active waypoint's, whatever it is; the special case for a header goes with it.
- [ ] **Step 4:** Docs. Commit: `fixes #656 KLN 89: FPL 0 starts at *NO WPT SEQ when the waypoint behind it is active`

### Task 13: #657, an open entry removes the leg symbols (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`; Test `FplPage.test.ts`, `FplSidStar.test.ts`

- [ ] **Step 1: Failing tests:** cell 7 of every row blank while an entry is open, and as before after CLR: a plan leg with an entry in front of a waypoint and with an append; a Direct To to a waypoint of the plan (the arrow goes too); an entry in front of a STAR's header with the leg into the STAR active. The delete question changes no symbol (no reading; as today).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement in `symbol`, which the header's symbol asks too.
- [ ] **Step 4:** Docs. Commit: `fixes #657 KLN 89: FPL 0 shows no leg symbol while a waypoint entry is open`

### Task 14: #655, the middle piece of the leg symbol on a procedure's header (KLN 89)

**Files:** Modify `kln89/src/data/Format.ts` (`LEG_BAR = '\u2502'`, the glyph `leg-bar`), `kln89/src/controls/FlightplanList.tsx`; Test `FplSidStar.test.ts`, `FplApproach.test.ts`; `kln89/font/matrix.glyphs` (the glyph's evidence: the trainer, 2026-12-28) and `docs/font.md` where they name its source

- [ ] **Step 1: Failing tests** (report "Cell 7 of a header", points 1 to 5): the leg from the en route waypoint into the STAR's first one: from, middle, to on three rows; the header on the top row with the from waypoint out of view: the middle piece; the header with the cursor, `CHANGE STAR?` and `DELETE STAR?`: the middle piece; a Direct To to that waypoint: blank; the navigation flagged: blank; a STAR with an approach behind it and the leg between them: the approach's header has it, the STAR's none.
- [ ] **Step 2:** Run → FAIL. The tests of #239 that expect `LEG_FROM` on the header change by the same readings.
- [ ] **Step 3:** Implement: `headerSymbol` no longer looks at the rows shown. The prompt's cells do not take cell 7.
- [ ] **Step 4:** Docs, `npm run font:sheet` when the glyph file changed. Commit: `fixes #655 KLN 89: A procedure's header between the waypoints of the active leg shows the middle piece of the leg symbol`

### Task 15: #658, the to symbol flashes during the alert (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`; Test `FplPage.test.ts`

- [ ] **Step 1: Failing tests:** on a plan leg during the alert cell 7 of the to waypoint's row is dark on the dark tick; the from symbol, the middle piece and the other rows stay lit; with the cursor on that very row too; without the alert nothing flashes. The test "the leg symbols never flash" states the old call and changes (report "Cell 7 of a header", point 7, and "Entry and alert on FPL 0", point 5).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: `symbolFlashes` for `ACTIVE_ARROW` and `LEG_TO`.
- [ ] **Step 4:** Docs, and the roadmap's call "the leg symbols stay lit". `npm test`, `npm run typecheck`, `npm run build` in the root → all pass (the build into `build/`, `communityDir` unset). Commit: `fixes #658 KLN 89: The symbol of the to waypoint on FPL 0 flashes during the waypoint alert`

### Task 16: #665, a flight plan page shown again after a covering page (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`, `kln89/src/pages/FplPage.tsx`, where needed `kln89/src/pages/MainPage.tsx`; Test `FplPage.test.ts`

- [ ] **Step 1: Failing tests** (report "Covering pages, and the course field", A): twenty waypoints with a leg active, scrolled to the end by the cursor, the cursor off: MSG MSG, NRST NRST and D-> CLR CLR each show the view on the active leg, in the first tick in which the page shows again. A numbered plan of five, scrolled, the cursor off: MSG MSG shows 1 2 5. The cursor on at the blank row: after MSG MSG and NRST NRST the same rows, the cursor on it, and the scrolled rows after CRSR; on FPL 0 and on the numbered plan.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with what MainPage already has for a page that is uncovered; the page gives the list's kept view up only when its cursor is off. A page pushed over the plan page by its own entry (the approval, a creation, the make-room question) comes with the cursor on and changes nothing.
- [ ] **Step 4:** Docs. Commit: `fixes #665 KLN 89: A flight plan page shows from the active leg or its start again after another page covered it with the cursor off`

### Task 17: #667, from the mode field onto the top row (KLN 89)

**Files:** Modify `kln89/src/controls/FlightplanList.tsx`; Test `FplPage.test.ts`, `FplSidStar.test.ts`, `FplApproach.test.ts`

- [ ] **Step 1: Failing tests** (the report's "Control: the outer knob from the course when it is NOT readable"): OBS mode, CRSR, one click clockwise, then one counter-clockwise: scrolled to the end; the view on an active waypoint further down; the page at its top (back to the course); a STAR's header on top (`CHANGE STAR?`, the next click the first waypoint). The fence on top: the label, then the waypoint behind it. A Direct To to waypoint 1 with the empty row on top: the label (2026-12-10), and with that row scrolled away waypoint 1, without a scroll. The test "clockwise from the course the cursor goes to row 1, and the view scrolls up to it" and the one that brings the empty row back from a scrolled view state the old call and change.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `focusFirstStop`: the stop of the top row, else the label; no scroll. An empty plan and the numbered plans' header are as today.
- [ ] **Step 4:** Docs; the record's block of 2026-12-08 gets a note that its reading was made on a page at its top. Commit: `fixes #667 KLN 89: The outer knob from the OBS course goes to the top row of FPL 0 and scrolls nothing`

### Task 18: #661, the course becomes readable under the cursor (KLN 89)

**Files:** Modify `kln89/src/pages/CursorController.ts`, where needed the mode field and `kln89/src/pages/FourLinePage.tsx`; Test `kln89/test/unit/pages/CursorController.test.ts`, `kln89/test/render/ModeField.test.ts`, `ObsMode.test.ts`, `FplPage.test.ts`, `FplSidStar.test.ts`

- [ ] **Step 1: Failing tests** (the report's B): OBS mode, the cursor on the course over a scrolled FPL 0 and over NAV 1, then the course readable: the cursor stays on the course, which shows the indicator's value; no row moves; the inner knob changes nothing; the outer knob clockwise goes to the top row's stop (FPL 0) or line 2 (NAV 1); counter-clockwise to the first own field does not come back to the course. CRSR with a readable course: the label (FPL 0), line 2 (NAV 1). The OBS key with a readable course and the cursor off leaves it off.
- [ ] **Step 2:** Run → FAIL. The tests that state the vanished-field rule for the mode field (`CursorController.test.ts`, `ModeField.test.ts`, `FplSidStar.test.ts`) change by the same readings; the one for `Leg` by the same rule, said to be not read.
- [ ] **Step 3:** Implement: the leading field keeps a cursor that is on it when it turns read-only; it is no stop to come to. A page without own fields keeps the cursor on it too. ENT and CLR act as on a field without a use for them. A page that no longer takes the mode field (`setModeField(null)`) moves the cursor as today.
- [ ] **Step 4:** Docs: architecture.md (the leading field), its brief, `docs/superpowers/specs/2026-12-08-session-13-obs-design.md` of the KLN 89 with one line at 8.2 that the rule is superseded. `npm test`, typecheck, build. Commit: `fixes #661 KLN 89: The cursor stays on the OBS course when it becomes readable from the indicator`
