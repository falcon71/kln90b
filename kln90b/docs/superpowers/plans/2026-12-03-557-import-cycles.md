# Remove the import cycles of the UI (#557) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The build of the KLN 90B prints no "Circular dependencies" warning, and a new cycle fails the build.

**Architecture:** `PageTreeController.ts` keeps only the controller and imports no page; the trees move to
`PageTrees.ts`, and ACT and the waypoint confirmation get a tree of only the waypoint groups (`WaypointPageTree.ts`).
`MainPage` builds the confirmation page and APT 7/8 for the controls, as it already builds the FLR pages
(`openFailurePages`, #458). The controls refer to `MainPage` only as a type, so no runtime import remains.

**Tech Stack:** TypeScript, MSFS SDK FSComponent, rollup, Vitest (render stage, happy-dom).

**Spec:** `kln90b/docs/superpowers/specs/2026-12-03-557-import-cycles-design.md`

## Global Constraints

- Work in `kln90b/` on branch `557-import-cycles` (forked from `kln89`). All paths below are relative to `kln90b/`.
- **No behavior change** the pilot can see. Every existing test passes unchanged, except import paths.
- **One commit for the whole issue**, made in the last task: `fixes #557 <description>` (root `CLAUDE.md`: one commit
  per issue, never spread over several). Earlier tasks end with green tests, not with a commit.
- `target: es2017`; no newer runtime features.
- Where a module uses another only as a type, import it with `import type` (as `Set10Page` and `SupPage` do), so the
  intent is visible and the compiler cannot keep a runtime edge.
- Keep manual page references in moved code and comments; American English; no counts in prose for things that grow.

## Review Focus

1. A waypoint confirmation of an airport **without the approach arm switch** must not reach APT 8 with the inner knob
   (3-49, #133); with the switch it must. Today only ACT is tested for this → tests in Task 2.
2. **CHANGE STAR?** on an airport that has SIDs and STARs must open APT 7 on its STAR page, CHANGE SID? on its SID page;
   no test covers either → tests in Task 1.
3. The module-level trees must stay whole over power cycles, ACT visits and confirmations (#90) → existing
   `test/render/harness/pageTree.test.ts`, its import path updated in Task 2.
4. The OTH 3 delete question must still push the waypoint page on the right and pop it on ENT, CLR and a right knob
   (#316, #358) → existing `test/render/controls/WaypointDeleteListItem.test.ts`.
5. ACT with no active waypoint (the hidden `SupPage` placeholder, #492) must still build its controller: `SupPage` is in
   the waypoint tree → existing tests in `test/render/pages/right/ActPage.test.ts`.

---

### Task 1: Pin the jumps from FPL 0 to APT 7

The tree split and the `MainPage` move both touch `FlightplanList.changeProcedure`, and only its APP branch is tested
(`CHANGE APR?`). Pin the SID and STAR branches first, on the current code.

**Files:**
- Test: `test/render/controls/FlightplanList.test.ts` (new `describe`)

**Interfaces:**
- Consumes: harness `bootUnit`, `settle`, `unit.panel.loadProcedure('APT 7')`, `cursor`, `cursorTo`, `ent`, `Screen`;
  builders `withProcedures`, `sid`, `star`, `Leg` (see `bootWithSid` in `test/render/pages/left/FplPage.test.ts` and
  `sidStarWorld` in `test/render/pages/right/Apt7Page.test.ts`).
- Produces: nothing for later tasks.

- [ ] **Step 1: Write the tests** in `describe('FlightplanList, the SID and STAR headers (characterization)')`. The airport
  has **both SIDs and STARs**, so APT 7 has two pages (`APT+7`) and the STAR test can tell page 1 from page 0.
  - `it('CHANGE SID? opens APT 7 on its SID page')`: FPL 0 with the SID loaded, left cursor on `CHANGE SID?`, `ent()`.
    Expect `Screen.read().status().right` `'APT+7'` and `Screen.read().rows('R')[1]` `'SELECT SID'`.
  - `it('CHANGE STAR? opens APT 7 on its STAR page')`: FPL 0 with the STAR loaded, left cursor on the STAR header,
    whose text is `CHANGE Æ?` (`Æ` is the font's STAR glyph, `FlightplanList.getTypeString`), `ent()`. Expect
    `'APT+7'` and `rows('R')[1]` `'SELECT STAR'`.
  - Both also expect `unit.errors` `[]`.

- [ ] **Step 2: Run them; they pass on the current code**

Run: `npx vitest run test/render/controls/FlightplanList.test.ts`
Expected: PASS. A failure here is a finding about today's behavior: stop and report it, do not change product code.

---

### Task 2: Move the trees out of `PageTreeController.ts`

**Files:**
- Modify: `src/pages/PageTreeController.ts` (class only, no page imports)
- Create: `src/pages/WaypointPageTree.ts`
- Create: `src/pages/PageTrees.ts`
- Modify: `src/pages/MainPage.tsx:37,197-198`, `src/pages/right/ActPage.tsx:13,58`,
  `src/pages/right/WaypointConfirmPage.tsx:14,71`, `src/pages/left/Flr1Page.tsx:5,37,194-200`
- Modify (import paths only): `test/render/harness/pageTree.test.ts`, `test/render/pages/PageTreeController.test.ts`
- Test: `test/render/pages/right/WaypointConfirmPage.test.ts`

**Interfaces:**
- Produces, in `src/pages/PageTreeController.ts`:
  - `export type PageTree = readonly (readonly Function[])[]`
  - `export function filterPageTree(tree: PageTree, removed: readonly Function[]): Function[][]` — a new array of new
    group arrays without the removed classes; never changes `tree` (#90).
  - `constructor(tree: PageTree, currentPage: SixLineHalfPage, props: PageProps, onPageChanged: (newpage: SixLineHalfPage) => void)`
    — takes the tree as given (already filtered); the private `buildTree` is gone. All other members unchanged, as are
    `CustomPageTreeController` and `isCustomPageTreeController`. The `import type {FLR_PAGE_TREE}` goes.
- Produces, in `src/pages/WaypointPageTree.ts` (imports `Apt1Page`…`Apt8Page`, `VorPage`, `NdbPage`, `IntPage`, `SupPage`):
  - `export const WAYPOINT_PAGE_TREE` = `[[Apt1Page … Apt8Page], [VorPage], [NdbPage], [IntPage], [SupPage]]`
  - `export function removedWaypointPages(props: PageProps): Function[]` — `[Apt8Page]` unless
    `props.planeSettings.input.externalSwitches.appArmSwitchInstalled`; keeps the 3-49 / installation manual 2-6 comment.
  - `export function buildWaypointPageTree(props: PageProps): Function[][]` = `filterPageTree(WAYPOINT_PAGE_TREE, removedWaypointPages(props))`
- Produces, in `src/pages/PageTrees.ts` (imports the left and right pages, and `WaypointPageTree.ts`):
  - `export const LEFT_PAGE_TREE` — unchanged content.
  - `export const RIGHT_PAGE_TREE` = `[[Ctr1Page, Ctr2Page], [RefPage], [ActPagePage], [Dt1Page … Dt4Page], [Nav1Page, Nav2Page, Nav3Page, Nav4RightPage, Nav5Page], ...WAYPOINT_PAGE_TREE]`
    — the same groups in the same order as today.
  - `export function buildLeftPageTree(props: PageProps): Function[][]` — removes OTH 9/10 without airdata, OTH 5–8
    without a fuel computer (5-42, 5-39 comments kept).
  - `export function buildRightPageTree(props: PageProps): Function[][]` — `filterPageTree(RIGHT_PAGE_TREE, removedWaypointPages(props))`.
- Callers: `MainPage` builds its two controllers with `buildLeftPageTree(this.props)` / `buildRightPageTree(this.props)`;
  `ActPagePage` with `buildWaypointPageTree(page.props)`; `WaypointConfirmPage` with `buildWaypointPageTree(this.props)`;
  `FlrPage` with `FLR_PAGE_TREE` as is. The comment above `FLR_PAGE_TREE` and the one at `MainPage.openFailurePages`
  say why they live where they do; update them so they no longer name `PageTreeController` as the home of the trees.

- [ ] **Step 1: Write the tests** in `test/render/pages/right/WaypointConfirmPage.test.ts`, in a new
  `describe('waypoint confirmation page, APT 8 and the approach arm switch (3-49, #133)')`. Let `tri3WithNav1` take
  boot options (a `panelXml`) besides `storage`.
  - `it('has no APT 8 for an airport being confirmed without the approach arm switch (3-49)')`: default panel.xml, enter
    `KAAA`, `ent()`, `inner('R', -1)` from APT 1. Expect `Screen.read().status().right` `'APT 7'`.
  - `it('has APT 8 for an airport being confirmed with the approach arm switch (3-49)')`: `panelXml(APR_ARM_SWITCH)`,
    same steps. Expect `'APT 8'`.

- [ ] **Step 2: Run them; they pass on the current code** (the confirmation filters today through `RIGHT_PAGE_TREE`)

Run: `npx vitest run test/render/pages/right/WaypointConfirmPage.test.ts`
Expected: PASS.

- [ ] **Step 3: Split the modules and switch the callers** as the Interfaces block says. Update the two test files'
  imports of `LEFT_PAGE_TREE`/`RIGHT_PAGE_TREE` to `src/pages/PageTrees`.

- [ ] **Step 4: Type check and run the suite**

Run: `npm run typecheck` then `npm test`
Expected: clean, all tests PASS.

- [ ] **Step 5: Build and read the warning**

Run: `npm run build 2>&1 | grep -A20 "Circular"`
Expected: the `ActPage.tsx -> PageTreeController.ts` cycle is gone. Cycles through `WaypointEditor`,
`WaypointDeleteListItem` and `FlightplanList` may remain (Task 3).

---

### Task 3: `MainPage` opens the confirmation page and APT 7/8

**Files:**
- Modify: `src/pages/MainPage.tsx` (new methods; imports `WaypointConfirmPage`, `Apt7Page`, `Apt8Page`)
- Modify: `src/pages/right/WaypointConfirmPage.tsx` (static `showWaypointconfirmation` removed, constructor public,
  props interface exported, `MainPage` and `WaypointEditor` as `import type`)
- Modify: `src/controls/editors/WaypointEditor.tsx:8,171-174,437-441`
- Modify: `src/controls/WaypointDeleteListItem.tsx:6,53-56`
- Modify: `src/controls/FlightplanList.tsx:18-19,714-738`

**Interfaces:**
- Consumes: Task 2's modules (unaffected here).
- Produces, on `MainPage`:
  - `public showWaypointConfirmation(props: WaypointConfirmProps, parent: SixLineHalfPage): void` — the body of the
    former static method (delete `props.idx`, then `pushRightPage(new WaypointConfirmPage(props, parent), parent)`).
  - `public isWaypointConfirmationShown(): boolean` — `this.getRightPage() instanceof WaypointConfirmPage`.
  - `public openProcedurePage(facility: AirportFacility, type: KLNLegType): void` — sets
    `props.memory.aptPage.facility` and sets the right page: SID → `Apt7Page` on page 0, STAR → `Apt7Page` on page 1,
    APP → `Apt8Page`; any other type throws as today. Keep the comments (#133, "clamped if too large").
  - `export interface WaypointConfirmProps` in `WaypointConfirmPage.tsx` (the existing `WaypointConfirmProps`).
- Callers: `WaypointEditor.confirmValue` and `WaypointDeleteListItem.clear` call `showWaypointConfirmation` on the
  `MainPage` they already get from `pageManager.getCurrentPage() as MainPage`; `WaypointEditor.isShowingWaypointPage`
  returns `isWaypointConfirmationShown()`; `FlightplanList.changeProcedure` keeps `cursorController.setCursorActive(false)`
  and calls `openProcedurePage`. `confirmValue` returns a `Promise<void>`: return `Promise.resolve()` after the call.
  None of the three controls imports a page class at runtime afterwards.

- [ ] **Step 1: Move the code** as the Interfaces block says.

- [ ] **Step 2: Type check and run the suite**

Run: `npm run typecheck` then `npm test`
Expected: clean, all tests PASS, including Task 1's and Task 2's new tests.

- [ ] **Step 3: Build**

Run: `npm run build 2>&1 | grep -c "Circular"`
Expected: `0`.

---

### Task 4: Fail the build on a new cycle, update the docs, commit

**Files:**
- Modify: `rollup.config.mjs` (or the config file the folder has)
- Modify: `CLAUDE.md` (the warning note; the `PageTreeController.ts defines …` line under UI)
- Modify: `docs/architecture.md` (section `### PageTreeController`, the `FLR_PAGE_TREE` paragraph, the
  `CustomPageTreeController` paragraph)
- Modify: `test/harness/flight/FrontPanel.ts:12` (comment naming `PageTreeController LEFT_PAGE_TREE`)

**Interfaces:**
- Consumes: Tasks 2 and 3.

- [ ] **Step 1: Add `onwarn` to the rollup config:** a warning with `code === 'CIRCULAR_DEPENDENCY'` whose `ids` include
  no `node_modules` path throws an `Error` naming the cycle (`warning.ids.join(' -> ')`) and `#557`; every other warning
  goes to the default handler. Comment why: the core rule that a class in a cycle cannot move to `klncore`.

- [ ] **Step 2: Prove the guard bites.** Temporarily add a runtime import that closes a cycle (for example, import
  `WaypointConfirmPage` in `WaypointEditor.tsx` and use it in an `instanceof`), run `npm run build`, and expect it to
  fail with the cycle named. Revert, and check with `git diff` that the temporary edit is gone. Then `npm run build`
  succeeds; the Sass deprecation warning still prints.

- [ ] **Step 3: Update the docs.** `CLAUDE.md`: replace the "Circular dependencies" note with one line saying the
  build fails on an import cycle in `src/` (why: classes in a cycle cannot move to the core) and that the Sass warning
  is pre-existing and harmless; name `PageTrees.ts` for the trees under UI. `docs/architecture.md`: the trees and their
  filters are in `pages/PageTrees.ts`, the waypoint groups in `pages/WaypointPageTree.ts`, which ACT and the
  confirmation use for their inner knob; `MainPage` opens the confirmation and APT 7/8 for the controls; drop the
  sentence that `PageTreeController` imports `FLR_PAGE_TREE` as a type.

- [ ] **Step 4: Full verification from the repository root**

Run: `npm run typecheck` then `npm test` then `npm run build -w kln90b`
Expected: clean, all PASS, the kln90b build prints no "Circular dependencies".

- [ ] **Step 5: Commit**

```bash
git add -A kln90b
git commit -m "fixes #557 Remove the import cycles of the UI and fail the build on a new one"
```
(with the Co-Authored-By line). The spec and this plan go into the same commit.
