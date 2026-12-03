# Smaller APT page fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix five independent APT page bugs (#474, #475, #476, #481, #486), one `fixes #NN` commit each with its render test.

**Architecture:** Each fix is local to one page class (two for #476). Nothing is shared between the tasks, so they can run in
any order. Every test is a render test that boots the unit headless (`bootUnit`) and reads the 23×7 screen or the
recorded map.

**Tech Stack:** TypeScript, MSFS Avionics Framework (`@microsoft/msfs-sdk`), Vitest (render stage, happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-25-apt-page-fixes-design.md`

## Global Constraints

- Branch `apt-page-fixes`. One commit per issue, each with its test (CLAUDE.md "One commit per issue").
- Commit messages: `fixes #NN <description>`, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Keep manual references in comments and add one for each change (3-24, 3-38, 3-43, 3-44, 3-45). Never copy manual text.
- `target: es2017`: no newer runtime features.
- DOM changes only in display ticks (`tick`/`redraw`); input handlers change state only.
- Before each commit: `npx tsc --noEmit` is clean, and the touched test files pass. Before the last commit: the full
  `npm test` passes.
- Do not touch the public contract (H events, LVars, panel.xml keys, SimVars, persisted data).

## Review Focus

1. #474: going from a later frequency page to an airport with no frequencies shows the COMM FREQ note and `APT 4`
   (Task 1, second test).
2. #475: with the cursor off, a scan from a runway list over an airport without runways to one with runways still
   ends on the diagram, as it does today (Task 2, second test).
3. #476: an airport whose only runway has a single designation gives a degenerate bounding box. APT 3 must not throw
   (Task 3, second test).
4. #481: a US Unicom named after its airport stays `UNIC`, and a non-Unicom type with an `INFORMATION` name keeps its
   own label (Task 4, test table).
5. #486: entering an identifier on APT 7 with the cursor still works. The cursor stays on, and the list shows the new
   airport (Task 5, second test).

---

### Task 1: #474 APT 4 goes back to the first frequency page on a change of airport

**Files:**
- Modify: `kln90b/pages/right/Apt4Page.tsx` (`changeFacility`, around line 130)
- Test: `test/render/pages/right/Apt4Page.test.ts` (new `describe('APT 4 page on a change of airport')`)

**Interfaces:** none shared.

- [ ] **Step 1: Write the failing tests.** Use the file's `freq`, `airport` and `FIVE` helpers. Build KAAA (47.1, 8.0)
  with `FIVE` plus `freq(Approach, 124.45)`, and KBBB (47.2, 8.0) with `[freq(Tower, 118.35)]`. Position 47.0/8.0.
  `selectPage('R', 'APT 4')`, then `inner('R', 1)` to the second page. Scan as `Apt3Page.test.ts`
  `scanFromDiagramToHeliport` does: `scan()`, `inner('R', 1)`, `vi.advanceTimersByTimeAsync(1000)`, `scan()`.
  - `it('shows the first frequency page of the airport scanned to (3-45, #474)')`: `rows('R')[0]` is `' KBBB      '`,
    `rows('R')[1]` is `'TWR  118.35'`, `status().right` is `'APT 4'`, and `unit.errors` is `[]`.
  - `it('shows the note of an airport without frequencies after a scan from a later page (3-46, #474)')`: same, with
    KBBB `frequencies: []`. The joined text of rows 1 to 5 is `'COMM FREQ DATA NOT AVAILABLE'`, and the status is
    `'APT 4'`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run --project render test/render/pages/right/Apt4Page.test.ts`.
  Expected: both new tests FAIL (blank rows, status `APT+4` or a second page).
- [ ] **Step 3: Implement.** In `Apt4Page.changeFacility`, after `this.buildFreqList()`, set `this.currentPage = 0`. Add a
  comment citing 3-45 and APT 3's `changeFacility`, which does the same.
- [ ] **Step 4: Run the file.** Same command. Expected: all PASS.
- [ ] **Step 5: Commit.** `git add` both files. Message: `fixes #474 APT 4 shows the first frequency page after a change of airport`.

### Task 2: #475 APT 3 stays on the runway list while the cursor is on

**Files:**
- Modify: `kln90b/pages/right/Apt3Page.tsx` (`changeFacility`, around line 70)
- Test: `test/render/pages/right/Apt3Page.test.ts` (new `describe('APT 3 page while the identifier is entered')`)

**Interfaces:** none shared.

- [ ] **Step 1: Write the failing tests.** Use the file's `withRunways` and `twoRunways` helpers. Facilities: KAAA
  (`twoRunways()`) and KAAC (`withRunways('KAAC', [{heading: 90}])` at a nearby position). There is no KAAB. Position
  47.0/12.0.
  - `it('keeps the runway list and the cursor while the identifier passes an unknown one (3-44, #475)')`:
    `selectPage('R', 'APT 3')`, then `inner('R', 1)` to the list page. Turn on `cursor('R')`. Move the cursor to the
    fourth character of the identifier with `outer('R', 3)`. Turn `inner('R', 1)`, so the identifier is KAAB and the
    create-waypoint prompt shows. Turn `inner('R', 1)` again, so the identifier is KAAC.
    Expected: the cursor is still on (the mask of row 0 has an inverse cell, `maskRows('R')[0]` contains `I`), and row 0
    starts with ` KAAC`. The page is the runway list: `rows('R')` includes the runway row of 09/27, checked as the
    existing list tests do. `unit.errors` is `[]`.
  - `it('still goes back to the diagram on a scan with the cursor off (3-44)')`: KAAA on its list page (`inner('R', 1)`),
    a heliport KAAB (`airport('KAAB', …, {runways: []})`) and KAAC with runways. Scan twice, as
    `scanFromDiagramToHeliport` does, and wait out the scan step each time. Expected: on KAAC, row 0 is blank (the
    diagram has no ident row) and the status is `'APT+3'`. This holds today's behavior. It should pass before and after
    the change.
- [ ] **Step 2: Run them.** Run `npx vitest run --project render test/render/pages/right/Apt3Page.test.ts`. Expected: the
  first test FAILS (diagram, cursor off), and the second PASSES.
- [ ] **Step 3: Implement.** In `Apt3Page.changeFacility`, read `cursorActive` from `this.getCursorController()` *before*
  the sub-pages change, together with whether the list is shown (`this.currentPage >= this.mapPage.numPages`). If both
  are true, the target is `this.mapPage.numPages` (the first list page) after the change. Otherwise keep
  `Math.min(this.currentPage, this.mapPage.numPages)`. Comment: 3-44 and #475, never move the page from under an active
  cursor.
- [ ] **Step 4: Run the file.** Same command. Expected: all PASS.
- [ ] **Step 5: Commit.** Message: `fixes #475 APT 3 stays on the runway list while the identifier is entered`.

### Task 3: #476 runway entries with a single designation are skipped in the drawings

**Files:**
- Modify: `kln90b/pages/right/Apt3MapPage.tsx` (`redraw`, and the `//todo … heliports` comment at line 15)
- Modify: `kln90b/pages/left/SuperNav5Page.tsx` (`drawRunways`, around line 379)
- Test: `test/render/pages/right/Apt3Page.test.ts`, `test/render/pages/left/SuperNav5Page.test.ts`

**Interfaces:** none shared.

- [ ] **Step 1: Write the failing tests.** A helipad entry is a runway whose `designation` is `'H1'` (no `-`), so
  `RunwayUtils.getOneWayRunways` returns one end. Set it on a built airport:
  `(apt.runways[1] as {designation: string}).designation = 'H1'`.
  - Apt3Page.test.ts, in `describe('APT 3 page, runway diagram')`:
    `it('skips a runway entry with a single designation (3-43, #476)')`. Use `withRunways('KAAA', [{heading: 270}, {heading: 360}])`
    with runway 1 set to `H1`, and `recordMap` with W/E as in the existing diagram test. Expected: `lines` is
    `['E-W']`, `labels` is `['label 09 W', 'label 27 E']`, and `unit.errors` is `[]`.
  - Apt3Page.test.ts: `it('shows an airport whose only runway has a single designation without an error (#476)')`.
    Use `withRunways('KAAA', [{}])` with runway 0 set to `H1`. Select APT 3. Expected: `unit.errors` is `[]`.
  - SuperNav5Page.test.ts, beside the 3-38 runway test: `it('skips a runway entry with a single designation (3-38, #476)')`.
    Use KAAB as in that test, at range 1, with runway 1 set to `H1`. Expected: the runway numbers are `['09', '27']`,
    and `unit.errors` is `[]`.
- [ ] **Step 2: Run them and see them fail.** Run
  `npx vitest run --project render test/render/pages/right/Apt3Page.test.ts test/render/pages/left/SuperNav5Page.test.ts`.
  Expected: the new tests FAIL with a TypeError (`latitude` of undefined) in `unit.errors`.
- [ ] **Step 3: Implement.** In both loops of both methods, skip a one-way runway array with `length < 2`. The
  simplest way is to filter `runways` once after building it. In `Apt3MapPage`, replace the heliport todo with a
  comment: entries without a second end (helipads) are not drawn, #476. If the bounding box can collapse to one point
  (the second test), make sure the canvas call does not throw. For example, skip drawing when no runway is left.
- [ ] **Step 4: Run them.** Same command. Expected: all PASS.
- [ ] **Step 5: Commit.** Message: `fixes #476 APT 3 diagram and Super NAV 5 skip runway entries with a single designation`.

### Task 4: #481 FSS shows as RDO, and an AFIS Unicom as AFIS

**Files:**
- Modify: `kln90b/pages/right/Apt4Page.tsx` (`buildFreqList`, `freqTypeString`)
- Test: `test/render/pages/right/Apt4Page.test.ts`

**Interfaces:** `freqTypeString(freq: FacilityFrequency): string` (private) replaces `freqTypeString(type)`.

- [ ] **Step 1: Change the tests.** Give `freq()` an optional third parameter, `name = ''`. In the characterization
  table, the FSS row becomes `['FSS', FacilityFrequencyType.FSS, 'RDO  122.20']`. Move it out of the
  characterization block into a spec test with a comment: 3-45 lists RDO and AFIS, and the sim check of 2026-11-25
  (design doc) found that the SDK's FSS type carries the US FSS and the RDO services and never AFIS. Add
  `it.each` under `describe('APT 4 page')`:
  - `[Unicom, 'LAVAL INFORMATION', 'AFIS 122.20']`, which is AFIS, delivered by the sim as Unicom (3-45, #481)
  - `[Unicom, 'OSHKOSH', 'UNIC 122.20']`, a US Unicom
  - `[Unicom, '', 'UNIC 122.20']`
  - `[CTAF, 'CAMDEN INFORMATION', 'CTAF 122.20']`: only Unicom is relabeled
  - `[FSS, 'LONDON RADIO', 'RDO  122.20']`
  The test name is `'labels a %s frequency named "%s" as %s (3-45, #481)'`, and it checks `rows('R')[1]`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run --project render test/render/pages/right/Apt4Page.test.ts`.
  Expected: the FSS and AFIS rows FAIL, and the rest PASS.
- [ ] **Step 3: Implement.** `freqTypeString(freq: FacilityFrequency)` switches on `freq.type`. `FSS` returns
  `"RDO "`. `Unicom` returns `"AFIS"` when `freq.name.endsWith("INFORMATION")`, otherwise `"UNIC"`. `buildFreqList`
  passes the frequency. The comment cites 3-45 and the sim check (design doc, 2026-11-25).
- [ ] **Step 4: Run the file.** Same command. Expected: all PASS.
- [ ] **Step 5: Commit.** Message: `fixes #481 APT 4 shows the sim's FSS frequencies as RDO and AFIS services delivered as Unicom as AFIS`.

### Task 5: #486 APT 7 shows the airport scanned to

**Files:**
- Modify: `kln90b/pages/right/Apt7Page.tsx` (`Apt7Page.changeFacility` around line 113, class `Apt7ProcedurePage` around line 570)
- Test: `test/render/pages/right/Apt7Page.test.ts` (new `describe('APT 7 page on a change of airport')`)

**Interfaces:** `Apt7ProcedurePage.changeAirport(fac: string | AirportFacility, type: KLNLegType): void` (public).

- [ ] **Step 1: Write the failing tests.** There are two airports with recognized SIDs of different names, for example
  KAAA with `DEP1` and KBBB with `OTH1`. Build them with the procedure builders that `sidStarWorld`
  (`test/harness/fixtures.ts`) uses. Show APT 7 on the right with the cursor off, through `selectPage('R', 'APT 7')`
  or `APT 6` plus `inner` as the file does.
  - `it('shows the airport scanned to and its SIDs (3-24, #486)')`: scan one step as in Task 1. Expected: row 0 starts
    with ` KBBB`, a row shows `OTH1`, no row shows `DEP1`, and `unit.errors` is `[]`.
  - `it('keeps the cursor while the identifier is entered on APT 7 (#486)')`: start on KAAA. Turn on `cursor('R')` and
    `enterIdent('R', 'KBBB')`. Expected: the cursor is still on (`maskRows('R')` has an `I`), row 0 starts with ` KBBB`,
    and a row shows `OTH1`. This guards the identifier path. It should pass before and after the change.
- [ ] **Step 2: Run them.** Run `npx vitest run --project render test/render/pages/right/Apt7Page.test.ts`. Expected: the
  first test FAILS (KAAA and DEP1 still shown), and the second PASSES.
- [ ] **Step 3: Implement.** In `Apt7ProcedurePage`, `changeAirport(fac, type)` does four things:
  - calls `super.changeFacility(fac)`
  - sets `procedureType`
  - updates what the constructor derived from the facility: the `apt` selector value (`setValue(this.ident)`), the
    active arrow's ICAO, `activeIdx`/`waypointType` and the readonly state of `apt`
  - requests a redraw
  In `Apt7Page.changeFacility`, when the nested page's cursor is **not** active, call
  `changeAirport(fac, this.getProcedureType())`. When it is active, the change came from the nested page's own
  identifier selector, which updates itself, so keep today's `setProcedureType` alone. Comment: #486. A scan or a
  nearest change reaches only the parent, and APT 8 shows the new airport in the same case.
- [ ] **Step 4: Run the file.** Same command. Expected: all PASS.
- [ ] **Step 5: Full check.** Run `npx tsc --noEmit` and `npm test`. Expected: tsc is clean and all tests PASS.
- [ ] **Step 6: Commit.** Message: `fixes #486 APT 7 shows the airport and its procedures after a scan`.
