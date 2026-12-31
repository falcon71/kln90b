# Covered pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page covered by MSG, NRST, D-> or ALT comes back as the KLN 89 trainer shows it, and a KLN 90B waypoint page that is left gives an ident without a match up.

**Architecture:** `MainPage` of the KLN 89 gets one path for the four keys: it tells the page that it is covered and by which kind of key, then closes an open entry. The page puts itself in order. The KLN 90B's page gives the last match back to its type's memory when it is left.

**Tech Stack:** TypeScript, `@microsoft/msfs-sdk` (FSComponent JSX), Vitest with happy-dom.

**Spec:** [docs/superpowers/specs/2026-12-31-covered-pages-design.md](../specs/2026-12-31-covered-pages-design.md). Evidence: [the trainer report](../../kln89-trainer-data/2026-12-31/report-overlay-pages.md).

## Global Constraints

- One commit per issue, message `fixes #NN <description>`, with its tests and doc changes in it. The commit ends with the attribution line of the session.
- Never `git push`. Never close an issue by hand.
- American English. No counts in prose of things that grow. Cite sources in comments: `the KLN 89 trainer, 2026-12-31, #NN`.
- A member that overrides carries `override`. The DOM changes only in display ticks.
- Special glyphs as `\u` escapes in source and tests; check with a Node search for characters above U+007F after an edit.
- An `it.fails` pin of the issue becomes a plain `it` in the commit that fixes it. A test that states the old rule is changed, with its comment, never left beside a new one.
- After every task: `npm test -w kln89`, `npm run typecheck`, and for Task 5 `npm test -w kln90b`. At the end also `npm run build`.
- Documents of the KLN 89 to keep true: `kln89/docs/architecture-brief.md` (lines on NRST, MSG, ALT), `kln89/docs/architecture.md` (the key table near line 1535, and the sections that name `closesForMessagePage` or `keepsCursorWhenCovered`), `kln89/docs/features.md`, `kln89/docs/decisions.md`. The roadmap and the old specs and plans are dated and stay.

## Review Focus

1. MSG right after a click on an ident cell, before the look-up has answered: the late answer changes nothing on the restored page (Task 3).
2. Stacked covers: cursor on a VOR field, NRST, MSG, MSG, CLR shows the VOR page with the cursor on that field (Task 1; needs Task 2 for the menu to stay, so its test is written in Task 2).
3. ACT covered while the active waypoint changes, or with nothing active any more: ACT 1 of the waypoint active when the page shows again, or the `No Active` text (Task 4).
4. A creation started from a row of FPL 1, then MSG, MSG: FPL 1 shown again has no open or half inserted row (Task 2).
5. A key of keyboard mode while the message page shows over a cursor that stayed on: nothing beneath changes (Task 1).

---

### Task 1: The cursor stays under MSG and NRST (#668)

**Files:**
- Modify: `kln89/src/pages/MainPage.tsx` (`coverPage`, `onMessagePageEvent`, the comments of `nearestPressed` and `messagePressed`), `kln89/src/pages/FourLinePage.tsx`, `AltPage.tsx`, `FplPage.tsx` (remove `keepsCursorWhenCovered`)
- Modify: `kln89/test/harness/pages.ts` (`pressKeys` takes `'alt'`; `COVERS` gets `{name: 'ALT ALT ALT', …}`)
- Test: `kln89/test/render/pages/MessagePage.test.ts`, `NearestMenuPage.test.ts`

**Interfaces:**
- Produces: `MainPage.coverPage(page: FourLinePage): void` closes an open entry by `closeOpenEntry(page)` and never turns the cursor off. `FplPage`'s `Delete FPL?` still turns it off through its `closeEntry`.

- [ ] **Step 1: Tests.** Turn the two `it.fails` of #668 into `it`. Replace the test "turns a cursor that is on beneath off, as NRST does …" by its opposite (`isCursorActive()` true, status row 3 `*CRSR*`), and the menu test "goes back with CLR and with NRST to the page before, cursor off" by "… with the cursor as it was" for cursor on and off. Add, each for every entry of `COVERS`:
  - SET 1, cursor on the latitude, one inner click (open entry): afterwards the old latitude, `flashLooks` with the cursor on the whole latitude field.
  - NAV 4 with its menu open and the cursor on the second field of the menu: menu open, same field.
  - APT 7 at its `APPROVE?` step: the step shows, and ENT loads the procedure.
  - The make-room question (`MakeRoomQuestionPage`): it shows, and CLR cancels it.
  And one each:
  - `CRSR on the message page over a cursor that is on turns it off`: CAL 1, cursor on, MSG, CRSR: `isCursorActive()` false.
  - Review Focus 5: keyboard mode on over a field of CAL 1, MSG, a character key, MSG: the rows are as before.
- [ ] **Step 2:** `npx vitest run --project render test/render/pages/MessagePage.test.ts test/render/pages/NearestMenuPage.test.ts` in `kln89/`. The new cases for MSG and NRST fail; those for D-> and ALT pass.
- [ ] **Step 3: Implement.** `coverPage` is `closeOpenEntry(page)`. In `onMessagePageEvent`, CRSR always calls `page.cursorPressed()`. Remove `keepsCursorWhenCovered` everywhere.
- [ ] **Step 4:** the same tests pass; then the whole project. A test elsewhere that fails because it expects the cursor off after MSG or NRST states the old rule: change it, and name it in the report.
- [ ] **Step 5: Docs** as in the Global Constraints, then commit `fixes #668 KLN 89: MSG and NRST leave the cursor of the page beneath on its field`.

### Task 2: What stays of a pushed page (#718)

**Files:**
- Modify: `kln89/src/pages/FourLinePage.tsx`, `MainPage.tsx`, `DirectToPage.tsx`, `AltPage.tsx`, `NearestMenuPage.tsx`, `SaveWaypointPage.tsx`, `UserWaypointCreationPage.tsx`, `UsrPage.tsx`
- Test: `MessagePage.test.ts`, `SaveWaypointPage.test.ts`, `UserWaypointCreationPage.test.ts`

**Interfaces:**
- Consumes: `coverPage` of Task 1.
- Produces:
  - `export type CoverKind = 'message' | 'page'` in `FourLinePage.tsx`: `'message'` for MSG, `'page'` for NRST, D-> and ALT.
  - `FourLinePage.covered(by: CoverKind): void`, default nothing. Called when a page is put over this one, before an open entry is closed. The page may replace itself by `MainPage.setPage`.
  - `MainPage.coverPage(page: FourLinePage, by: CoverKind): FourLinePage`: `page.covered(by)`, then `closeOpenEntry(this.getPage())`, and returns the page then shown. `messagePressed`, `nearestPressed`, `directToPressed` and `altPressed` all use it; `directToPressed` builds `DirectToPage` with the page it returns.
  - `FourLinePage.closesForMessagePage()` false by default; only `DirectToPage` answers true.
  - `UserWaypointCreationPage.endEntry()`: ends the field's entry and puts the USR page shown in the tree, over the type's state.

- [ ] **Step 1: Tests, the menu and its pages.** Turn the #718 pins into `it`. The menu's also asserts that the cursor is on `NDB?` before and after (`flashLooks`). Add the pages with the cursor on `Leg`, `CRSR` on the message page over the menu (menu shows, cursor on its choice), the outer knob on the message page over the menu on `SUA?` (cursor on `FSS?`), and Review Focus 2. The old test "drops the NRST menu …" goes.
- [ ] **Step 2: Tests, the Save page,** in a new `describe('the Save page under another page (#718)')`:
  - MSG MSG and D-> CLR keep it with the default ident; with the typed `BA` row 3 reads `WPT Id:BA`, no cell is reverse, and ENT saves `BA`; with `Overwrite:ZZA  ?` the question shows and ENT moves `ZZA`; with the cursor off status row 3 reads `SAV`.
  - NRST CLR and ALT ALT ALT show NAV 2 with the cursor off, for the default ident and for the question, and no waypoint was saved or moved.
- [ ] **Step 3: Tests, the creation from a field,** for SET 1, the Direct To page and a row of FPL 1, with one user waypoint `ZZA` stored:
  - MSG MSG on the choices, on the L/L form and on the R/D form with an accepted Ref: the same rows, the cursor on the same field, and `mainPage(unit).getPage()` is `Usr0Page`, `Usr1Page` or `Usr2Page`, not `UserWaypointCreationPage`.
  - Completing the L/L form then stores the waypoint, shows USR 1 with the cursor off and no approval; SET 1 has its old position, FPL 1 is empty (Review Focus 4), nothing is active.
  - CLR on the form changes nothing; CRSR off and the outer knob clockwise shows the next type after USR, and back shows `ZZA`.
- [ ] **Step 4:** run the three files; the new tests fail as described.
- [ ] **Step 5: Implement.** `SaveWaypointPage`: `closesForNearestMenu()` true, and `covered` takes an open entry's text over as the ident. `endEntry` of the creation follows `WaypointConfirmPage.becomeTreePage`: `editor.cancel()`, the type's state gets the ident, the creation and as its last match the waypoint it showed, which the new page also has as `lastShown`; the cursor goes on the field at the same place. `setPage` closes the pushed pages.
- [ ] **Step 6:** all tests of the project pass.
- [ ] **Step 7: Docs,** with the trainer's Direct To page with its cursor off in `decisions.md`; commit `fixes #718 KLN 89: The NRST menu, its pages, the Save page and a creation stay or go under another page as in the trainer`.

### Task 3: The ident without a match under a covering page (#715)

**Files:**
- Modify: `kln89/src/pages/WaypointPage.tsx`, `UsrPage.tsx`
- Test: `kln89/test/render/pages/VorPage.test.ts`, `AptPage.test.ts`, `Usr0Page.test.ts`, `kln90b/test/render/pages/right/WaypointPage.test.ts`

**Interfaces:**
- Consumes: `covered(by: CoverKind)` of Task 2, `lastShown`, `givesBackOnLeave()`.
- Produces: `WaypointPage.covered`, which cancels the look-ups that run and gives the last waypoint back by the same code as `destroy()` (one protected method for both).

- [ ] **Step 1: Tests, APT and VOR,** for every entry of `COVERS`, turning the #715 pins into `it`:
  - `KLO`, second cell changed until nothing matches, cursor on and off: ` KLO ` again, the page number and the cursor's cell as before.
  - `KLO`, then an ident that matches another VOR, then one that matches nothing: the other VOR.
  - APT 1 over a nearest airport of rank 2: its rank shows again; with another airport matched on the way, that one without a rank.
  - D-> offers the restored waypoint. On the message page: the inner knob with the cursor on changes the character of the restored ident; CRSR shows the restored ident.
  - OBS leaves the typed ident.
  - Review Focus 1, with the gated facility client: a click whose look-up answers only after MSG MSG leaves the restored waypoint.
- [ ] **Step 2: Tests, USR.** With no user waypoint: a new ident on the choices gives `0`, the choices and the cursor's cell, under every cover; the L/L form with an accepted latitude stays with it (our departure, in the comment). With `ZZA` stored: MSG MSG keeps choices, L/L form with an accepted latitude, and R/D form; each other cover shows `ZZA`, from the choices with the cursor on cell 8, from the L/L form on the latitude, from the R/D form on USR 2, and no creation is left (one inner click on the first cell shows USR 0). A temporary waypoint alone counts as none. One creation started from SET 1, under NRST CLR: `ZZA`.
- [ ] **Step 3: Pins, KLN 90B,** which pass at once: on APT 1, VOR, NDB, INT and SUP an ident without a match keeps its rows and its cursor, on and off, under MSG MSG, ALT ALT and D-> CLR; SUP after USER POS? with an accepted latitude under MSG MSG. Prove that they bite: give the memory's last match back in `MainPage`'s MSG branch, see them fail, restore.
- [ ] **Step 4:** run; the KLN 89 tests fail as described.
- [ ] **Step 5: Implement.** `UsrPage.covered`: nothing for `'message'` while a user waypoint is stored; with none stored, the ident `0` when no creation runs, else nothing; otherwise the creation ends and the last waypoint shows through `changeFacility`, which swaps USR 0 for the page it replaced.
- [ ] **Step 6:** all tests of both projects pass.
- [ ] **Step 7: Docs,** with the lost latitude in `decisions.md`; commit `fixes #715 KLN 89: An ident without a match gives way to the last waypoint matched under a covering page`.

### Task 4: The ACT pages (#719)

**Files:**
- Modify: `kln89/src/pages/ActPage.tsx`
- Test: `kln89/test/render/pages/ActPage.test.ts`

**Interfaces:**
- Consumes: `covered(by: CoverKind)`, `FourLinePage.uncovered()`.

- [ ] **Step 1: Tests,** with KFWA active and BAE, AIG in the plan, for `NRST CLR`, `D-> CLR CLR` and `ALT ALT ALT`: BAE scanned, turned to ACT 2; and ACT 2 of KFWA with the cursor on. Each shows ACT 1 of KFWA with the cursor off. `MSG MSG` changes nothing in either. D-> over the scanned BAE offers `BAE`. MSG after NRST CLR keeps ACT 1. Review Focus 3: another waypoint becomes active under the menu, and the plan is emptied under it.
- [ ] **Step 2:** they fail for the three keys and pass for MSG.
- [ ] **Step 3: Implement:** `covered('page')` only remembers it; `uncovered()` then shows ACT 1 of `activeEntry()` with a new page, or the text for nothing active. The outer knob on the ALT page acts after it.
- [ ] **Step 4:** the project's tests pass.
- [ ] **Step 5: Docs;** commit `fixes #719 KLN 89: NRST, D-> and ALT over an ACT page come back to ACT 1 of the active waypoint`.

### Task 5: The KLN 90B's ident without a match when its page is left (#720)

**Files:**
- Modify: `kln90b/src/data/VolatileMemory.ts`, `kln90b/src/pages/FiveSegmentPage.tsx` (`SixLineHalfPage`), `kln90b/src/pages/right/WaypointPage.tsx`, `kln90b/src/pages/PageTreeController.ts`, `kln90b/src/pages/MainPage.tsx`, `kln90b/docs/architecture.md`
- Test: `kln90b/test/render/pages/right/WaypointPage.test.ts`

**Interfaces:**
- Produces:
  - `WaypointPageState.showLastMatch(): void`: while `facility` is null, `facility` and `ident` from `lastMatch`, which becomes null; without one, `ident` is `emptyIdent`. Nothing while a waypoint shows.
  - `SixLineHalfPage.left(): void`, default nothing: the page of the tree is about to be left. `WaypointPage.left()` calls `showLastMatch()` on its memory when `followsMemory`.
  - Called in `PageTreeController.movePage` and `moveSubpage` before the next page is built, not for a step between the sub-pages of one page, and in `MainPage.setRightPage` before the old page is replaced.

- [ ] **Step 1: Tests:**
  - APT 1, VOR, NDB, INT, SUP: ident without a match, the outer knob clockwise and back: the last waypoint matched, the cursor off.
  - `ABC`, then a match `ABD`, then no match: `ABD`.
  - A nearest VOR of rank 2 typed over: `nr 2` again.
  - APT 1, the inner knob: APT 2 of the last airport matched, and APT 1 of it after the knob back.
  - SUP without a user waypoint: the empty ident and `CREATE NEW WPT AT:` after the knob and back.
  - VOR without a match, then MSG and ENT (the nearest airport on APT 1), then to VOR: the last VOR matched.
  - An approval shown over a VOR page without a match, its inner knob turned, then CLR: the typed ident still shows.
  - The pins of Task 3 stay green.
- [ ] **Step 2:** the tests of leaving fail with the typed ident.
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4:** `npm test -w kln90b` passes.
- [ ] **Step 5: Docs;** commit `fixes #720 KLN 90B: A waypoint page left on an ident without a match comes back on the last waypoint matched`.

### Task 6: Close

- [ ] `npm run typecheck`, `npm test`, `npm run build` in the root, on the committed tree.
- [ ] A whole-branch review by a fresh reviewer, with mutations of its own.
- [ ] Ask the maintainer for the merge into `kln89`. No merge before the approval.
