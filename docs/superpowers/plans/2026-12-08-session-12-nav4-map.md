# Session 12: the NAV 4 map, and the maps of both units on a grid of lit pixels — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 90B's fonts from glyph tables (#576), both units' maps drawn on a grid of lit pixels with the
one-pixel outline and the trainer's label placement (#577), and the KLN 89's NAV 4 page on that drawing.

**Architecture:** The glyph table parser becomes one module in `klncore/src/font/` that the build tools and the
runtime share. The KLN 90B's `Canvas.tsx` is changed in place to plot into a `PixelGrid` from glyph pictures and to
paint the canvas from the grid only when it changed (`fixes #577`), then cut and moved to `klncore/src/map/`. The KLN 89
builds NAV 4 over it: a canvas in `.glow` painted with copies of one pre-drawn elliptical dot, DOM text on a grid
shifted 4 dot rows down, and a field lent to row 3 of the status column.

**Tech Stack:** TypeScript (ES2017 target), MSFS Avionics Framework (FSComponent, `MapProjection`, `GeoCircleResampler`),
Vitest (unit, render, flight), rollup, Node type stripping for the build tools.

**Spec:** `docs/superpowers/specs/2026-12-08-session-12-nav4-map-design.md` (approved 2026-12-08). Evidence:
`docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md` (sections 1 to 12 and the follow-up F1 to F9).

## Global Constraints

- Branch `kln89-session12-map`, forked from `kln89`; never push; commit as the root CLAUDE.md says: every cut and every
  move a commit of its own that changes no behavior, `fixes #576` and `fixes #577` one commit each, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `target: es2017` for shipped code: no `flatMap`, `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally`, no
  `!await`, no regex named groups or lookbehind (`klncore/tools/coherentSyntax.mts` fails the build).
- `klncore` imports from no unit; the units import it as `@klncore/…`.
- The KLN 90B's public contract (H events, LVars, panel.xml keys, saved data) is untouched.
- No glyph picture changes without its evidence in its header; after a glyph change `npm run font:sheet` (KLN 89) and its
  KLN 90B counterpart.
- Special glyph characters as `\u` escapes in source and tests; check with a Node scan for characters above U+007F after
  every edit of a `.ts`/`.tsx` file (kln89/CLAUDE.md, Conventions).
- DOM changes only in display ticks; the canvas painting counts as a DOM change.
- No allocation per pixel or per waypoint in a redraw; grids and scratch arrays are kept and reused.
- Every storage key of the KLN 89 starts with `KLN89.`; `Storage.test.ts` gets a case per new setting.
- Commands: `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`, `npm run typecheck`, `npm run build`
  (root). After a core change, both units' tests too.
- Copy rule: no text of a manual in code, docs or commits; cite pages (`3-42`) and the trainer report.

## Review Focus

1. **A label or symbol at the map's edge** (box partly outside, symbol center on the last column): the box is clipped,
   the grid never written out of range, no exception. Test in Task 3 (`clips a label at every edge`) and Task 10.
2. **A waypoint far off the map** (500 NM at range 1): the line is clipped to the map without iterating thousands of
   pixels beyond it, and nothing is drawn for the symbol. Test in Task 3 (`a line to a point far off the map`).
3. **FPL 0 changing while NAV 4 shows** (a waypoint deleted under the scan field, the plan emptied, the active waypoint
   gone): the scan field falls back to the active waypoint or blanks, no stale index flies a Direct To. Test in
   Task 12 (`the scan survives an edit of FPL 0`).
4. **A power cycle with NAV 4 shown and the menu open, decluttered, SUA on:** the menu closed, SUA and declutter off, the
   settings kept. Test in Task 8 (`over a power cycle`).
5. **SET 8 switched to km while NAV 4 shows with the range under the cursor:** the label follows at the next tick and
   the map's scale does not move. Test in Task 11 (`km labels keep the NM scale`).

---

## Part 1: #576, the KLN 90B's fonts from glyph tables

### Task 1: One glyph table parser in the core; the TrueType writer to the core tools

**Files:**
- Create: `klncore/src/font/GlyphTable.ts` (from `kln89/tools/font/glyphs.mts`: `parseGlyphs`, `Glyph`, the cell
  constants; no Node import, no import at all, erasable syntax only)
- Move: `kln89/tools/font/truetype.mts` → `klncore/tools/font/truetype.mts`
- Modify: `kln89/tools/font/glyphs.mts` (keeps `readGlyphs`, `dotsOfText`; re-exports from
  `../../../klncore/src/font/GlyphTable.ts`), `kln89/tools/font/font.mts`, `kln89/tools/font/sheet.mts` (imports)
- Move: `kln89/test/unit/font/TrueType.test.ts`, `kln89/test/unit/font/readTrueType.ts` → `klncore/test/unit/font/`;
  the parser's cases of `kln89/test/unit/font/Glyphs.test.ts` that test `parseGlyphs` alone →
  `klncore/test/unit/font/GlyphTable.test.ts`

**Interfaces:**
- Produces: `parseGlyphs(text: string, cellColumns: number | null): Glyph[]`, `interface Glyph {codePoint; name;
  evidence: string[]; rows: string[]}`, `CELL_COLUMNS`, `CELL_ROWS` from `@klncore/font/GlyphTable`;
  `buildTrueType(font: TrueTypeFont): Uint8Array` from `klncore/tools/font/truetype.mts`.
- The evidence words stay a parameter: `parseGlyphs(text, cellColumns, evidence = KLN89_EVIDENCE)` where the KLN 89
  passes `['photo', 'trainer', 'guide']` and the KLN 90B its own (Task 2).

- [ ] **Step 1:** Move the files with `git mv`; fix the imports (tools import the `.ts` source with its extension; if
  `npm run typecheck` refuses the `.ts` extension, add `"allowImportingTsExtensions": true` to the tools' tsconfig only).
- [ ] **Step 2:** Run `npm run typecheck && npm test -w klncore && npm test -w kln89 && npm run build -w kln89`.
  Expected: all green, `git diff --stat` shows renames, the font files of the build byte-identical to before (compare
  `build/falcon71-kln89/.../Assets/*.ttf` with a copy taken before the step).
- [ ] **Step 3:** Commit: "The glyph table parser and the TrueType writer move to the core (no behavior change)".

### Task 2: The KLN 90B's glyph tables and fonts from them (`fixes #576`)

**Files:**
- Create: `kln90b/font/matrix.glyphs`, `kln90b/font/map.glyphs` (generated once by a script in the scratchpad from the
  current TTFs with fontTools: each pixel center sampled against the outline; the script is not kept)
- Create: `kln90b/tools/font/font.mts` (`fontFiles(): FontFile[]`, `writeFonts(dir)`): square pixels, the old files'
  metrics; `kln90b/tools/font/sheet.mts`, `writeSheet.mts`, `package.json` script `font:sheet`
- Create: `kln90b/test/unit/font/FontReference.test.ts`, `kln90b/test/unit/font/fixtures/reference.txt`
- Create: `kln90b/docs/font.md`, `kln90b/docs/font-glyphs.svg`
- Modify: `kln90b/rollup.config.mjs` (writes the fonts into `Assets/`), `kln90b/test/harness/render/canvas.ts` (registers
  the fonts from `fontFiles()` buffers with `GlobalFonts.register`)
- Delete: `kln90b/resources/.../KLN90B/Assets/kln90b.ttf`, `kln90b-map.ttf`
- Modify: `kln90b/docs/architecture.md` ("Rendering technique": the list of code points moves to `font.md`),
  `kln90b/docs/test-next-steps.md` (the entry "The glyphs of the font have no table" goes)

**Interfaces:**
- Consumes: `parseGlyphs`, `buildTrueType` (Task 1).
- Produces: `readKln90bGlyphs(table: 'matrix' | 'map'): Glyph[]` in `kln90b/tools/font/font.mts`; the map table's
  pictures are 6 columns by 7 rows (`CHAR_WIDTH_MAP`, `CHAR_HEIGHT_MAP`), the cell table's 9 by 13 (`CHAR_WIDTH`,
  `CHAR_HEIGHT`). The evidence word of every KLN 90B glyph is `font` ("taken from the font of the releases"); the
  table's header comment says so.

- [ ] **Step 1: Write the reference.** Before any change, a scratch script renders every code point of both old TTFs
  with `@napi-rs/canvas` at the sizes the unit uses (cells `44px KLN90B`, map `28px KLN90BMap`), samples the center of
  every 4 by 4 block, and writes `fixtures/reference.txt`: per code point its hex and its picture of `#` and `.`.
  Commit nothing yet.
- [ ] **Step 2: Write the failing test** `FontReference.test.ts`: `it('every glyph of the fonts built from the tables
  renders as the fonts of the releases', ...)` renders each code point of `fontFiles()` the same way and expects the
  picture of `reference.txt`, code point by code point (`expect(actual).toEqual(reference)` on the parsed map). It fails:
  `kln90b/tools/font/font.mts` does not exist.
- [ ] **Step 3:** Generate the two tables with the scratch script, write `font.mts` (a pixel a square contour; units per
  em 2048; a cell pixel `2048 / 11` units, a map pixel `2048 / 7`, rounded; advance widths and ascent/descent as the old
  files have them), the sheet, the build step and the harness change.
- [ ] **Step 4:** Run `npm test -w kln90b` and `npm run build -w kln90b`. Expected: `FontReference` green, every map test
  green unchanged (their snapshot files untouched), the package's `Assets/` holds both TTFs, `layout.json` lists them.
- [ ] **Step 5:** Delete the old TTFs, write `kln90b/docs/font.md` (the tables, the build, the special code points'
  table moved from `architecture.md`, the `.dummy` font hack's note) and the sheet; run the tests again.
- [ ] **Step 6:** Commit: "fixes #576 The KLN 90B builds its fonts from glyph tables, as the KLN 89 does".

## Part 2: #577, the maps on a grid of lit pixels

### Task 3: The grid, glyph plotting with the outline, the painter and the trainer's labels in the KLN 90B (`fixes #577`)

**Files:**
- Create: `kln90b/src/controls/map/PixelGrid.ts`, `kln90b/src/controls/map/MapGlyphs.ts`,
  `kln90b/src/controls/map/LabelPlacement.ts` (all moved to the core in Task 5)
- Modify: `kln90b/src/controls/Canvas.tsx`, `kln90b/src/pages/left/Nav5Page.tsx`, `SuperNav5Page.tsx`,
  `kln90b/src/pages/right/Apt3MapPage.tsx`, `kln90b/rollup.config.mjs` and `kln90b/vitest.config.mts` (import of
  `font/map.glyphs` as text), `kln90b/KLN90B.scss` (the `KLN90BMap` face and the `.dummy` hack go)
- Modify: `kln90b/tools/font/font.mts` (no map TTF any more; the map table stays the source of the pictures) and
  `kln90b/test/unit/font/FontReference.test.ts` (the map glyphs are compared as the table's pictures against the
  reference, since there is no map TTF to render)
- Test: `kln90b/test/unit/controls/map/PixelGrid.test.ts`, `LabelPlacement.test.ts`;
  `kln90b/test/render/controls/CanvasDrawContext.test.ts`, `Nav5Page.test.ts`, `SuperNav5Page.test.ts`,
  `Apt3Page.test.ts` and their snapshots; `kln90b/test/harness/render/canvas.ts` (reads the grid)

**Interfaces:**
- Produces (`PixelGrid.ts`):
  ```ts
  export class PixelGrid {
      constructor(width: number, height: number);
      readonly width: number; readonly height: number;
      reset(): void;                                   // all dark, nothing occupied
      plot(x: number, y: number): void;                // lit + occupied; outside does nothing
      darken(x: number, y: number): void;              // dark, occupancy unchanged
      occupy(x: number, y: number, w: number, h: number): void;
      isLit(x: number, y: number): boolean;
      isFree(x: number, y: number, w: number, h: number): boolean;  // no pixel occupied, inside the grid
      freeCount(x: number, y: number, w: number, h: number): number;
      sameAs(other: PixelGrid): boolean; copyFrom(other: PixelGrid): void;
      rows(): string[];                                // '#' lit, '.' dark; for tests
  }
  ```
- Produces (`MapGlyphs.ts`): `class MapGlyphs { constructor(table: string, opts: {labelTop: number, labelHeight:
  number}); picture(ch: string): readonly string[]; width(ch: string): number; textWidth(text: string): number }` —
  parses a `map.glyphs` text once (`parseGlyphs(text, null)`); `labelTop`/`labelHeight` name the rows of a picture
  that a label uses (KLN 90B: 0 and 7; KLN 89: 3 and 5).
- Produces (`LabelPlacement.ts`): `function awayFromReference(cx: number, cy: number, w: number, h: number, refX:
  number, refY: number, grid: PixelGrid): [number, number]` — the top-left of a label's box (its leading blank column
  included) by the trainer's rule: up when `cy <= refY - 1`, else down; right when `cx >= refX`, else left; up-right
  box at `(cx + 2, cy - 3 - h)`, up-left `(cx - 2 - w, cy - 3 - h)`, down-right `(cx + 2, cy + 3)`, down-left
  `(cx - 2 - w, cy + 3)` in the label's rows; flipped horizontally when the box is not `isFree` and the other side is.
- `CanvasDrawContext` (still in `Canvas.tsx`) keeps its line API and gets `drawIcon(cx, cy, text)` and
  `drawLabel(x, y, text, refX, refY)` that plot from `MapGlyphs`: an icon darkens its lit pixels grown by one in eight
  directions, then plots, then occupies its picture's bounding box; a label darkens its box grown by one, plots,
  occupies its box. `paint(canvas: CanvasRenderingContext2D)` paints only when the grid differs from the last painted:
  `clearRect`, then one `fillRect(x * ZOOM_FACTOR, y * ZOOM_FACTOR, ZOOM_FACTOR, ZOOM_FACTOR)` per lit pixel in
  `#00D109`.

- [ ] **Step 1: Write the failing unit tests** in `PixelGrid.test.ts`: `plots and darkens within the grid`, `ignores
  pixels outside`, `isFree sees occupied boxes, not only lit pixels` (a label's inner gap is not free), `sameAs and
  copyFrom`. In `LabelPlacement.test.ts`, with reference (56, 20) and a 13 by 5 label: `up-right for a symbol above
  and right` (cx 70, cy 10 → [72, 2]), `up-left above and left` (cx 40, cy 10 → [25, 2]), `down-left level and left`
  (cx 40, cy 20 → [25, 23]), `down-right below and on the column` (cx 56, cy 30 → [58, 33]), `one row above is up`
  (cy 19 → up), `flips when the box is occupied and the other side is free`, `stays when both sides are occupied`.
- [ ] **Step 2:** Run `npx vitest run test/unit/controls/map` in `kln90b`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Implement `PixelGrid` (a `Uint8Array` of lit and one of occupied, reused), `MapGlyphs`,
  `awayFromReference`; change `CanvasDrawContext` to plot into the grid and paint from it; remove `fillText`, the
  `Bitset` (its role is `PixelGrid`'s occupancy) and the nine-position scoring. Lines plotted by the existing
  Bresenham into `plot`; `SHORTEN_LENGTH` unchanged.
- [ ] **Step 4: Reorder the pages:** Super NAV 5 draws all its lines (plan legs, Direct To or OBS, the runway lines of
  `drawRunways`) before any symbol or label, the symbols and labels keep their order, the aircraft last; NAV 5 draws the
  waypoint page's `+` after the plan's lines; APT 3 draws its runway lines, then its labels with the map's center as the
  reference point. Super NAV 5 passes the aircraft's projected pixel as the reference.
- [ ] **Step 5: The tests read the grid:** `canvas.ts` gets `mapRows(el: HTMLCanvasElement): string[]` (the grid the
  canvas was last painted from, through a `WeakMap` the `Canvas` element fills); `canvasToAscii`, `downsampled`,
  `installCanvas` and `@napi-rs/canvas` leave the map tests (keep `@napi-rs/canvas` only if `FontReference.test.ts` of
  Task 2 still needs it: it does, so it stays a dev dependency). Update `CanvasDrawContext.test.ts` to the grid; add
  `a line ends one pixel short of a symbol`, `a later label cuts an earlier one`, `the ring follows the diamond's shape`,
  `clips a label at every edge`, `a line to a point far off the map` (plots only inside, ends in under 1 ms for a point
  1000 grid widths away), `paints only when the grid changed` (a spy on `fillRect` and `clearRect`: two equal redraws,
  one paint).
- [ ] **Step 6:** Run `npm test -w kln90b`; update the map snapshots (`-u` on the four map test files only) and read the
  snapshot diff: every change is an outline, a line moved under a symbol, or a label at its new corner. Expected: all
  green; record in the commit message what changed visibly.
- [ ] **Step 7:** Commit: "fixes #577 NAV 5, Super NAV 5 and APT 3 draw on a grid of lit pixels, with the one-pixel
  outline, lines first, and the labels placed as the KLN 89 trainer shows".

### Task 4: Cut what is the KLN 90B's own out of the map drawing (no behavior change)

**Files:**
- Modify: `kln90b/src/controls/Canvas.tsx` → split into `kln90b/src/controls/map/MapDrawContext.ts` (the coordinate
  context, the resampler handler, the pixel context) and `Canvas.tsx` (the element, its sizes, the projections of the
  three pages, the painter)

**Interfaces:**
- Produces: `interface MapPixelPainter { paint(canvas: CanvasRenderingContext2D, grid: PixelGrid): void }`;
  `class MapPixelContext { constructor(grid: PixelGrid, glyphs: MapGlyphs, opts: {shorten: number}) }` (the old
  `CanvasDrawContext` minus the painting and the constants); `class CoordinateMapDrawContext { constructor(ctx:
  MapPixelContext, projection: MapProjection) }` (the old `CoordinateCanvasDrawContext`). `Avionics.Utils.DEG2RAD`
  replaced by `Math.PI / 180` (the core has no `Avionics` global). The KLN 90B's `BlockPainter(zoom: number, color:
  string)` stays in the unit.
- No behavior change: every KLN 90B test passes unchanged, snapshots included.

- [ ] **Step 1:** Split as above; `Nav5Page`, `SuperNav5Page`, `Apt3MapPage` and the tests' imports follow.
- [ ] **Step 2:** Run `npm test -w kln90b && npm run typecheck`. Expected: green, no snapshot touched.
- [ ] **Step 3:** Commit: "references #577 Cut the KLN 90B's sizes and painting out of the map drawing".

### Task 5: Move the map drawing to the core (no behavior change)

**Files:**
- Move: `kln90b/src/controls/map/{PixelGrid,MapGlyphs,LabelPlacement,MapDrawContext}.ts` → `klncore/src/map/`
- Move: their unit tests → `klncore/test/unit/map/`; the pixel-level cases of `CanvasDrawContext.test.ts` that need no
  KLN 90B glyph table → `klncore/test/unit/map/MapPixelContext.test.ts` with a small glyph table string of the test's
  own

**Interfaces:**
- Produces: `@klncore/map/PixelGrid`, `@klncore/map/MapGlyphs`, `@klncore/map/LabelPlacement`,
  `@klncore/map/MapDrawContext` (`MapPixelContext`, `CoordinateMapDrawContext`, `MapPixelPainter`).

- [ ] **Step 1:** `git mv`, imports to `@klncore/map/…`.
- [ ] **Step 2:** Run `npm run typecheck && npm test -w klncore && npm test -w kln90b && npm test -w kln89 && npm run
  build`. Expected: green; `git diff -M --name-status HEAD~1` shows renames.
- [ ] **Step 3:** Commit: "references #577 The map drawing moves to the core".

## Part 3: NAV 4 of the KLN 89

### Task 6: The glyphs of NAV 4

**Files:**
- Modify: `kln89/font/map.glyphs` (`C`), `kln89/font/matrix.glyphs` (`label-dtk`; new `xtk-left` U+E022, `xtk-right`
  U+E023 — or the next free code points by docs/font.md's rule), `kln89/docs/font.md` (the special glyphs' table; the
  map font's row: no TTF any more), `kln89/docs/font-glyphs.svg`
- Modify: `kln89/tools/font/font.mts` (no `kln89b-map.ttf`), `kln89/KLN89B.scss` (no `KLN89BMap` face, no `map` class),
  `kln89/test/harness/render/screen.ts` (no `M` look), `kln89/test/unit/font/*.test.ts` that list the files or the map
  font

**Interfaces:**
- Produces: ``/`` (or the chosen code points) as `XTK_LEFT`, `XTK_RIGHT` in `kln89/src/Screen.ts`.

- [ ] **Step 1: Failing test** in `Glyphs.test.ts`: `the trainer's map C is three columns` (rows 3..7:
  `..##`, `.#..`, `.#..`, `.#..`, `..##`), `the cross-track arrows are the trainer's` (right: rows 2..6 `....#..`,
  `....##.`, `.######`, `....##.`, `....#..`; left its mirror `..#....`, `.##....`, `######.`, `.##....`, `..#....`),
  `label-dtk is the trainer's narrow DTK` (the table's old picture shifted one column right: rows 2..6
  `.###..###.#..#`, `.#..#..#..#.#.`, `.#..#..#..##..`, `.#..#..#..#.#.`, `.###...#..#..#`).
- [ ] **Step 2:** Run `npm test -w kln89 -- Glyphs`; expected FAIL.
- [ ] **Step 3:** Change the tables (headers `trainer`, with a comment naming the report of 2026-12-08), drop the map
  TTF and its face, `npm run font:sheet`.
- [ ] **Step 4:** `npm test -w kln89 && npm run build -w kln89`; expected green.
- [ ] **Step 5:** Commit: "The KLN 89's glyphs of NAV 4 as the trainer shows them".

### Task 7: The frame for NAV 4: the shifted text grid, the status row field, the scan pull, a page's availability

**Files:**
- Modify: `kln89/KLN89B.scss` (`[data-grid="map"]` places a `data-row` 4 dot rows lower), `kln89/test/harness/render/screen.ts`
- Modify: `kln89/src/pages/FourLinePage.tsx`, `kln89/src/controls/StatusColumn.tsx`, `kln89/src/pages/MainPage.tsx`,
  `kln89/src/pages/PageTreeController.ts`, `kln89/src/pages/PageTrees.ts`
- Test: `kln89/test/render/Display.test.ts`, `StatusColumn.test.ts`, `PageSelection.test.ts`, `kln89/test/unit/Screen.test.ts`

**Interfaces:**
- Produces:
  - An element with `data-grid="map"` and `data-row`/`data-column` stands on the shifted grid; `Screen.mapText():
    string[]` and `Screen.mapMask(): string[]` read it (4 rows, 23 cells, blanks outside the page area); `text()` and
    `mask()` do not see it; the reader throws when a shifted element lies outside cells 7 to 22.
  - `FourLinePage.statusRowField(): Field | null` (default null): a field the status column shows in its row 3 in place
    of the page id, `*CRSR*` and `*KYBD*`, hidden while a scratchpad message shows; the field is one of the page's
    cursor stops (the page lists it among its children). How it reaches the column's DOM is the implementer's choice
    within the screen's rules.
  - `FourLinePage.scanPulled(): void` and `scanPushed(): void` (default nothing): `MainPage` calls them on `EVT_SCAN`
    after `KLN89BCore` has set `hardware.isScanPulled`.
  - A page class may have a static `isAvailable(props: PageProps): boolean`; `PageTreeController` passes over a slot
    whose class answers false: the inner knob to the next available page of the type, the outer knob over a type whose
    current page is not available.

- [ ] **Step 1: Failing tests:** `Screen.test.ts` `reads the shifted grid apart from the text rows`; `StatusColumn.test.ts`
  `shows a page's row 3 field and hides it under the scratchpad` (a test page from `test/harness/pages.ts` with a
  `CyclicField` as its row 3 field); `PageSelection.test.ts` `passes over a page that is not available` (inner knob
  NAV 3 → NAV 1 when a test predicate says NAV 4 is not; outer knob passes NAV while its page is NAV 4); a MainPage
  render test `tells the page of the pull and the push`.
- [ ] **Step 2:** Run them; expected FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test -w kln89`; expected green.
- [ ] **Step 5:** Commit: "The KLN 89's frame gets the shifted text grid of NAV 4, a status row field, the scan pull and
  pages that can be unavailable".

### Task 8: NAV 4's settings and memory

**Files:**
- Modify: `kln89/src/settings/KLN89BUserSettings.ts`, `kln89/src/data/VolatileMemory.ts`
- Create: `kln89/src/data/MapRanges.ts`
- Test: `kln89/test/render/Storage.test.ts`, `kln89/test/unit/data/VolatileMemory.test.ts`,
  `kln89/test/unit/data/MapRanges.test.ts`

**Interfaces:**
- Produces settings: `nav4Range: number` (0 = AUTO, else NM; default 0), `nav4Orientation: 'N' | 'DTK' | 'TK'`
  (default `'N'`), `nav4Vor: boolean` (false), `nav4Apt: boolean` (false), `nav4Row3: 0 | 1 | 2 | 3` (0 groundspeed,
  1 ETE, 2 cross-track, 3 DTK; default 0).
- Produces memory: `memory.nav4 = {sua: boolean, declutter: boolean, menuOpen: boolean, autoRangeNm: number | null,
  autoShownAtCursor: boolean}`, reset at every power-on to `{false, false, false, null, false}`.
- Produces `MapRanges.ts`: `NAV4_RANGES_NM: readonly number[] = [1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80,
  100, 120, 160, 240, 320, 500]`, `NAV4_RANGE_LABELS_KM: readonly number[] = [2, 4, 6, 9, 13, 18, 22, 28, 32, 37, 46,
  55, 75, 110, 150, 185, 220, 300, 440, 600, 925]` (same index), `stepRange(current: number, dir: 1 | -1): number`
  (0 = AUTO between 500 and 1, wrapping).

- [ ] **Step 1: Failing tests:** `MapRanges.test.ts` `the steps of the trainer in NM and km`, `AUTO wraps between 500 and
  1 both ways`; `Storage.test.ts` the five keys under `KLN89.` and the KLN 90B's untouched; `VolatileMemory.test.ts` the
  reset; a render test `over a power cycle` (Review Focus 4, written in Task 11 once the page exists; here only the
  memory and settings parts).
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [ ] **Step 5:** Commit: "NAV 4's settings, memory and ranges".

### Task 9: NAV 4's projection, AUTO and the label rule in the KLN 89

**Files:**
- Create: `kln89/src/data/Nav4Geometry.ts`
- Test: `kln89/test/unit/data/Nav4Geometry.test.ts`

**Interfaces:**
- Produces:
  - `NAV4_WIDTH = 112`, `NAV4_HEIGHT = 40`; `aircraftPixel(orientation): [56, 20]` north up, `[56, 29]` DTK and TK up;
    `pixelsPerRange(orientation): 20 | 29`.
  - `nav4Projection(projection: MapProjection, center: LatLonInterface, rangeNm: number, orientation, rotationTrue:
    number): void` sets the SDK projection so that a point at `rangeNm` due north lies `pixelsPerRange` rows above the
    aircraft pixel, and due east as many columns right (scale equal both ways).
  - `chooseAutoRange(points: readonly [number, number][], current: number | null): number` — `points` are the offsets
    in NM (right, up, in the current orientation) of the active and the next waypoint. `fits(range, box)`: every point
    within `|right| <= box.h * range` and `|up| <= box.v * range`, with the choose-box `{h: 2.15, v: 0.9}` and the
    keep-box `{h: 2.6, v: 1}`. The result: the smallest range of `NAV4_RANGES_NM` that fits the choose-box; but
    `current` instead when `current` fits the keep-box and the smallest choosing range is not smaller than `current`
    (so a range is left upward only past the keep-box, and downward as soon as a smaller range fits). No point:
    `current ?? 10`. Larger than 500: 500. (Calls of the design: the vertical limits, the keep-box and 10.)
  - When AUTO is computed: by the page at a change of the active waypoint (its instance or the Direct To) and at every
    redraw while the groundspeed is valid and above 0, not on an edit of FPL 0 at rest.

- [ ] **Step 1: Failing tests:** `a point at R due north is 20 rows above the aircraft north up` (and 29 DTK up),
  `due east 20 columns right`, `DTK up turns by the true track`; AUTO: `7.31 NM due east chooses 5`, `13.4 NM east
  chooses 7`, `10.7 NM east steps 7 to 5` (43 pixels), `6.4 NM east steps 5 to 3`, `keeps 10 with the waypoint at 52
  pixels right`, `the next waypoint 26 NM south of the active one widens the range`, `nothing active keeps the range`.
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [ ] **Step 5:** Commit: "NAV 4's projection and AUTO".

### Task 10: The NAV 4 map

**Files:**
- Create: `kln89/src/controls/map/Nav4Map.tsx` (the canvas element 560 by 240, `class="nav4-map"`, inside `.glow`
  through the page's render; a `MapPixelContext` over a 112 by 40 `PixelGrid`; the KLN 89's `DotPainter`)
- Create: `kln89/src/controls/map/DotPainter.ts` (`implements MapPixelPainter`: one pre-drawn 5 by 6 canvas with an
  ellipse of radii `2.5 * DOT_DIAMETER` and `3 * DOT_DIAMETER` in `$lit` `#ffe45e`; `drawImage(sprite, x * 5, y * 6)` per
  lit pixel)
- Create: `kln89/src/controls/map/SuaOutline.ts` (`plotAreaOutline(ctx, area: AirspaceArea, projection, mask:
  PixelGrid)`: fill every sector into the mask, plot the mask's pixels that have a dark 4-neighbor inside the map)
- Modify: `kln89/KLN89B.scss` (`.nav4-map` placement: left 49 dots, top 0, 560 by 240), the test of the painted rules
  in `test/unit/Screen.test.ts` (the canvas paints only lit dots: entered in the list)
- Create: `kln89/test/harness/render/map.ts` (`mapRows(): string[]` from the last painted grid)
- Modify: `kln89/rollup.config.mjs`, `kln89/vitest.config.mts` (import of `font/map.glyphs` as text, as in Task 3)
- Test: `kln89/test/render/pages/Nav4Map.test.ts`

**Interfaces:**
- Consumes: Tasks 5, 8, 9; `props.nearestLists.list('VOR' | 'APT')` (the nine nearest), `props.nearestSua.list()`,
  `memory.nav` (`activeWaypoint`: `getActiveFplIdx()`, `isDctNavigation()`, `getFromWpt()`, `getActiveWpt()`),
  `memory.flightplans[0].getLegs()`, `props.modeController.getDtkOrObsTrue()`, the receiver's track as NAV 1 reads it.
- Produces: `class Nav4Map { redraw(state: Nav4MapState): void; paint(): void }` where `Nav4MapState = {range: number,
  orientation, vor: boolean, apt: boolean, sua: boolean, declutter: boolean, clearBoxes: readonly [x, y, w, h][]}`;
  `redraw` computes the grid, `paint` (display tick only) paints when changed.
- Drawing order: SUA outlines (range ≤ 160 NM, not decluttered), all legs and the Direct To line; nearest airports then
  VORs (not decluttered; a VOR of FPL 0 skipped); FPL 0's waypoints in plan order, a waypoint twice once; the Direct To
  target off the plan; the aircraft (diamond north and DTK up, `✈` TK up). Labels by `awayFromReference` with the
  aircraft pixel. Then the boxes of the text darkened (the scan field: columns 70–111, rows 31–39; `Menu?`, the range,
  the menu as section 8.4 of the design).
- Legs: Leg mode with a plan leg active, every leg of FPL 0; a Direct To to FPL 0 index i, the line from the Direct To's
  from point to the target and the legs after i; a Direct To off the plan, its line and no plan legs; nothing active,
  the plan's waypoints and no legs. No shortening (`shorten: 0`). No map at all without a fix, and in TK up without a
  track.

- [ ] **Step 1: Failing render tests** in `Nav4Map.test.ts`, each against the exact 40 rows of `mapRows()` or the pixels
  it names, over `poweredUnit()` and the test database (add waypoints to `navdata.ts` where needed): `the diamond at
  column 56 row 20 north up`, `a waypoint at R due north 20 rows up` and `due east 20 columns right`, `DTK up puts the
  aircraft at row 29`, `every leg of FPL 0 in Leg mode`, `a Direct To to a plan waypoint draws from its origin and the
  legs after it`, `a Direct To off the plan leaves the plan without legs`, `a line stops one pixel short of a square`,
  `a waypoint twice in FPL 0 is drawn once`, `labels face away from the aircraft` (four quadrants), `the later plan
  waypoint's label flips`, `VOR and APT show the nine nearest and the declutter hides them`, `a VOR of FPL 0 only as a
  square`, `a Class B outline without its inner sector borders`, `SUA not drawn above 160 NM`, `nothing without a fix`,
  `nothing in TK up without a track`, `a symbol off the map is not drawn and its leg runs to the edge`,
  `the scan field's box is dark`.
- [ ] **Step 2:** Run; expected FAIL.
- [ ] **Step 3:** Implement `Nav4Map`, `DotPainter`, `SuaOutline`; a placeholder-free `Nav4Page` shell in
  `kln89/src/pages/Nav4Page.tsx` (slot NAV 4 in `PageTrees.ts`, `hasPageBar()` false, `pageType` NAV, no page id) that
  redraws once per calculation tick (a subscription to the tick or a counter of display ticks, the implementer's
  choice) and at once after an input.
- [ ] **Step 4:** Run; expected PASS. `npm run build -w kln89` (Coherent syntax check).
- [ ] **Step 5:** Commit: "NAV 4 draws its map".

### Task 11: NAV 4's text, fields, menu, declutter and status row

**Files:**
- Modify: `kln89/src/pages/Nav4Page.tsx`; create `kln89/src/pages/Nav4Menu.tsx` (the four items as fields) and
  `kln89/src/controls/Nav4RangeField.tsx`, `kln89/src/controls/Nav4Row3Field.tsx`
- Test: `kln89/test/render/pages/Nav4Page.test.ts`

**Interfaces:**
- `Nav4RangeField implements Field`: cursor on → right-aligned in cells 7–10 of map row 3 (`  10`, ` 500`, `AUTO`),
  underlined cells 7–10; off → left-aligned from cell 7, AUTO shows `memory.nav4.autoRangeNm`; the inner knob by
  `stepRange`, from an AUTO shown when the cursor arrived to the neighbors of the AUTO range; km labels through
  `props.unitFormat`.
- `Menu?`: a `Button` in cells 7–11 of map row 2, only while the cursor is on; ENT opens the menu (and ends the
  declutter); the status column's Ent prompt flashes with it.
- `Nav4Menu`: `SUA:off`/`on `, `VOR:`, `APT:` in cells 7–13 of map rows 0–2, values in cells 11–13; the orientation in
  row 3 (`N↑`, `DTK↑`, `TK↑`, the arrow one dot column left — a glyph of its own if the cell grid cannot
  place it: then a new glyph with the shifted arrow, evidence `trainer`); with the cursor elsewhere the item shows the
  magnetic DTK or track as three digits and `°`, `---°` without. Outer knob between items, no wrap; inner knob toggles
  or steps; CRSR closes and turns the cursor off; CLR closes to `Menu?` and toggles the declutter; ENT nothing.
- `Nav4Row3Field implements Field` (the page's `statusRowField()`): `>` in cell 0 and the value in cells 1–5,
  underline cells 1–5; CLR cycles `nav4Row3`; inner knob and ENT do nothing. Formats: groundspeed as NAV 1's (`  0kt`);
  ETE `  :58`, `0:01`, ` 2:12`, `--:--` where NAV 1's ETE is dashed; cross-track `0.15`, ` 1.5`, `14.4` with
  `XTK_RIGHT` when the aircraft is left of course and `XTK_LEFT` when right, clamped at `99.9`; DTK `label-dtk` +
  three digits.
- Cursor stops (outer knob counterclockwise from the range): range, `Menu?`, row 3; no wrap; CRSR lands on the range.
- Declutter: CLR with the cursor off, on the range, on `Menu?`, in the menu; ends on opening the menu and on leaving
  NAV 4.

- [ ] **Step 1: Failing render tests** in `Nav4Page.test.ts`: `no page bar and no page id`, `CRSR lands on the range,
  right-aligned and underlined`, `the range steps through the trainer's list and AUTO`, `leaving a shown AUTO steps to
  its neighbors`, `km labels keep the NM scale` (Review Focus 5), `Menu? with the Ent prompt opens the menu`, `the menu's
  items, knobs and closing keys`, `the orientation item shows the value off the cursor`, `CLR declutters from every
  stop and the menu ends it`, `row 3 cycles by CLR in its formats` (each choice and the cross-track arrow both ways),
  `the outer knob's stops`, `over a power cycle` (Review Focus 4: range, orientation, VOR, APT, row 3 kept; SUA,
  declutter, menu reset), `leaving NAV 4 ends the declutter`, `keyboard mode: CLR and the knobs' keys work`.
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [ ] **Step 5:** Commit: "NAV 4's range, menu, declutter and status row".

### Task 12: The scan, the Direct To default and NAV 4's availability

**Files:**
- Modify: `kln89/src/pages/Nav4Page.tsx`
- Test: `kln89/test/render/pages/Nav4Page.test.ts` (a `describe('scan')`), `kln89/test/render/PageSelection.test.ts`

**Interfaces:**
- `scanPulled()`: the field on the active waypoint, cursor off, menu closed; `scanLeft/Right()`: through FPL 0 and the
  off-plan Direct To target, wrapping; `shownWaypoint()`/`shownFplIdx()` return the scanned waypoint and its plan index
  while pulled, else the active one; `scanPushed()` removes the field. The field: cells 17–21 of map row 3, underline
  cells 17–22.
- `Nav4Page.isAvailable(props)`: false while `nav4Orientation` is TK and the unit has no track.

- [ ] **Step 1: Failing tests:** `the pull shows the active waypoint`, `the knob scans FPL 0 and wraps through the
  Direct To target`, `D-> takes the scanned copy of FPL 0 (#493)`, `after the Direct To page closes the field is back on
  the active waypoint`, `the pull closes the menu`, `the scan survives an edit of FPL 0` (Review Focus 3: delete the
  scanned waypoint, empty the plan), `NAV 4 leaves the page cycle in TK up without a track`.
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [ ] **Step 5:** Commit: "NAV 4's scan and Direct To default".

### Task 13: Flight test, tick cost, and the close

**Files:**
- Test: `kln89/test/flight/Nav4.test.ts` (AUTO and the legs while flying FPL 0 through a sequencing)
- Modify (docs): `kln89/docs/font.md`, `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln90b/docs/architecture.md`,
  `kln90b/CLAUDE.md` (rendering line), `klncore/CLAUDE.md` (the map folder), root `CLAUDE.md` (the session's line),
  `kln89/docs/roadmap.md` (block 12 done with its record; "Left for later": the `Leg` stop and the OBS course as
  CRSR's first stop on NAV 4 under session 13, the calls of the design, the unexplained `KENW` reading; the session-12
  entries on `NearestLists.list` and the SUA list resolved or carried)

- [ ] **Step 1:** The flight test: `AUTO narrows as the active waypoint nears and widens at the sequencing`, `the
  legs follow the active leg`.
- [ ] **Step 2: Tick cost** by a throwaway benchmark over the flight harness (not committed): FPL 0 of 20 waypoints,
  five SUA areas of realistic size, nine airports and nine VORs, VOR, APT and SUA on, each orientation; the redraw
  alone and with the paint; also `NearestLists.list` copies. Record the numbers in the roadmap's block; if a redraw
  ×10 is not well under 33 ms, profile and fix before the close.
- [ ] **Step 3:** `npm run typecheck && npm test && npm run build` (root); the Node scan for characters above U+007F.
- [ ] **Step 4:** The documents; commit "The documents of session 12".
- [ ] **Step 5:** Review, then the squash of "The commits of a session" with the maintainer's approval.
