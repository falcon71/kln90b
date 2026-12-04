# KLN 89B Dot Matrix Font and Stylesheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89B gets a font of separate glowing dots, generated from a glyph table, a stylesheet for the gas
plasma look, and a hello world that shows the SET 3 screen of the reference photo.

**Architecture:** Two text files hold every glyph as a dot picture. A build tool turns them into four TrueType files
whose outlines are one ellipse per lit dot. A Sass stylesheet lays the 23 × 4 cells on whole pixels and adds the glow.
The instrument builds the screen as `<pre>` rows.

**Tech Stack:** TypeScript, Node type stripping for the build tools (`.mts`, erasable syntax, no project imports),
rollup with `rollup-plugin-scss`, Vitest. No new dependency.

**Spec:** [../specs/2026-12-04-dot-matrix-font-design.md](../specs/2026-12-04-dot-matrix-font-design.md)

## Global Constraints

- All paths are relative to `kln89/`. Run commands in `kln89/` (`npm test`, `npm run typecheck`, `npm run build`).
- A cell is 7 dot columns × 9 dot rows; the screen is 23 × 4 cells; the page bar is on dot rows 37 and 38.
- A dot is 5 × 6 pixels on the borrowed panel of 860 × 388 pixels; the font has 1080 units per em, a dot is
  100 × 120 units, a lit dot is an ellipse with 0.8 of the pitch as its diameter.
- Evidence order for a glyph: `photo`, then `trainer`, then `guide`.
- Nothing from the Pilot's Guide is copied into the repository except the dot patterns themselves; cite, never quote.
- Code uses `BorrowedIdentity.ts` and `HEvents.ts`, never the borrowed names. The stylesheet names no custom element.
- `target: es2017`; the tools are loaded by rollup through Node, so they use erasable TypeScript only.
- American English; no counts of growing collections in prose; commit messages are plain sentences.

## Review Focus

- A glyph table with a ragged or short picture: the tool must name the glyph and the line, not write a broken font.
- A character without a glyph in a screen row: `dotsOfText` must throw, so a typo cannot pass the photo test as blank.
- A font file the browser rejects: the checksums, the table order and `head.checkSumAdjustment` are checked by a
  reader the writer does not share code with.
- The stylesheet and the font tool drifting apart in the dot pitch: a test compares them.
- A two-cell glyph cut at the wrong column: a test pins the halves of one such glyph dot for dot.

---

### Task 1: The glyph tables

**Files:**
- Create: `font/matrix.glyphs`, `font/map.glyphs`, `tools/font/glyphs.mts`
- Create: `test/unit/font/Glyphs.test.ts`, `test/fixtures/set3-photo-dots.txt`
- Modify: `tsconfig.json` (add `tools/**/*` to `include`)

**Interfaces (produces):**

```ts
export const CELL_COLUMNS = 7;
export const CELL_ROWS = 9;
/** One cell of the matrix font, or one picture of the map font */
export interface Glyph { codePoint: number; name: string; evidence: string[]; rows: string[] }
/** cellColumns 7 cuts a wide picture into cells, one code point each; null keeps a picture whole */
export function parseGlyphs(text: string, cellColumns: number | null): Glyph[];
export function readGlyphs(table: 'matrix' | 'map'): Glyph[];
/** The dots of rows of text: 9 strings of '#' and '.' per text row, 7 characters per character of the row */
export function dotsOfText(textRows: readonly string[], glyphs: readonly Glyph[]): string[];
```

File format: a glyph is a header `U+0041 A photo trainer` (code points separated by commas for a picture of several
cells, then the name, then the evidence), optional lines starting with `;`, and nine picture rows of `#` and `.`. A
blank line ends a glyph. The halves of a two-cell glyph are named `<name>.1` and `<name>.2`.

- [ ] **Step 1: Write the failing tests** in `test/unit/font/Glyphs.test.ts`:
  - `parseGlyphs` reads a header with two code points and a 14-column picture into two glyphs named `x.1` and `x.2`
    with the left and right seven columns (assert both pictures as literals).
  - It throws with the glyph's name on: a picture of eight rows, a ragged row, a width that is not a multiple of 7,
    a wrong number of code points, a code point used twice, an unknown evidence word.
  - `readGlyphs('matrix')`: every glyph has nine rows of seven characters; `A` is the literal picture with the
    crossbar on row 4, `L` the literal picture with its stem in column 1 (the two corrections from the photo).
  - `dotsOfText` throws on a character without a glyph and names it.
  - **The photo, dot for dot:** `dotsOfText(SET3_ROWS, readGlyphs('matrix'))` equals rows 0 to 35 of
    `test/fixtures/set3-photo-dots.txt` (the fixture is 39 rows of 161 characters, read from the photo).
- [ ] **Step 2: Run** `npx vitest run test/unit/font/Glyphs.test.ts`: fails, the module does not exist.
- [ ] **Step 3: Write `tools/font/glyphs.mts`** and the two tables. The tables come from the dot patterns read from
  the guide's fonts (scratchpad `manualfont/dots.json`), with `A` and `L` from the photo; a throwaway script converts
  them and assigns the code points by the spec's rule.
- [ ] **Step 4: Run the tests and `npm run typecheck`**: pass.
- [ ] **Step 5: Commit** "The KLN 89B's glyph tables, read dot by dot".

### Task 2: The TrueType writer

**Files:**
- Create: `tools/font/truetype.mts`, `test/unit/font/TrueType.test.ts`, `test/unit/font/readTrueType.ts`

**Interfaces (produces):**

```ts
export interface Point { x: number; y: number; onCurve: boolean }
/** Outer contours run clockwise. glyphs[0] is .notdef and has no code point */
export interface TrueTypeGlyph { codePoints: number[]; advanceWidth: number; contours: Point[][] }
export interface TrueTypeFont { familyName: string; unitsPerEm: number; ascent: number; descent: number; glyphs: TrueTypeGlyph[] }
export function buildTrueType(font: TrueTypeFont): Uint8Array;
```

Tables: `OS/2 cmap glyf head hhea hmtx loca maxp name post`, `cmap` format 4 for the Basic Multilingual Plane,
long `loca`, simple glyphs with short coordinate vectors where they fit, no hinting.

- [ ] **Step 1: Write `test/unit/font/readTrueType.ts`**, a reader that shares no code with the writer:
  `readTrueType(data): {tables: Map<string, {offset, length, checksum, computedChecksum}>, unitsPerEm, ascent,
  descent, numGlyphs, glyphIndex(codePoint), advanceWidth(glyphIndex), contours(glyphIndex): Point[][],
  familyName, fileChecksum}`.
- [ ] **Step 2: Write the failing tests:** a font of `.notdef` and two glyphs (a triangle on `A`, two squares on
  U+E000) reads back with the same points, advances, metrics and family name; every table's checksum matches, the
  whole file sums to `0xB1B0AFBA`, the tables are in tag order and start on four-byte boundaries; a code point above
  U+FFFF and a `glyphs[0]` with a code point throw.
- [ ] **Step 3: Run**: fails. **Step 4: Implement** `buildTrueType`. **Step 5: Run** tests and typecheck: pass.
- [ ] **Step 6: Commit** "A TrueType writer for the KLN 89B's fonts".

### Task 3: The font files and the build

**Files:**
- Create: `tools/font/font.mts`, `tools/packageFiles.mts`, `test/unit/font/Font.test.ts`
- Modify: `rollup.config.mjs`

**Interfaces (consumes** Task 1 `readGlyphs`, `Glyph`; Task 2 `buildTrueType`**; produces):**

```ts
// tools/packageFiles.mts
/** TEMPORARY: the folder and the stylesheet name of the KLN 90B, which an aircraft built for it refers to */
export const INSTRUMENT_DIR = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B';
export const STYLESHEET_FILE = 'KLN90B.css';
// tools/font/font.mts
export const DOT_WIDTH_PX = 5;
export const DOT_HEIGHT_PX = 6;
export const UNITS_PER_EM = 1080;
export type Variant = 'normal' | 'reverse' | 'underline';
export function variantRows(rows: readonly string[], variant: Variant): string[];
export interface FontFile { fileName: string; familyName: string; data: Uint8Array }
/** kln89b.ttf, kln89b-reverse.ttf, kln89b-underline.ttf, kln89b-map.ttf */
export function fontFiles(): FontFile[];
export function writeFonts(assetsDir: string): void;
```

- [ ] **Step 1: Write the failing tests:** `variantRows` of a literal cell gives the literal reverse cell (all 63
  dots except the glyph's) and the literal underline cell (the glyph plus `#######` on row 8); `fontFiles()` names
  the four files and families; read back with `readTrueType`: `A` of `kln89b.ttf` has 18 contours and advance 700,
  `A` of the reverse font 45, of the underline font 25; the space of the normal font has none; a dot of row 1,
  column 1 of a cell is centered at (150, 900) with radii 40 and 48; the units per em are 1080, ascent 1080,
  descent 0; a map glyph's advance is 100 × its picture width.
- [ ] **Step 2: Run**: fails. **Step 3: Implement.** A dot is an ellipse of 16 points (8 on the curve, 8 off).
- [ ] **Step 4: `rollup.config.mjs`:** call `writeFonts` in `generateBundle` after the resources are copied, into
  `${outputPath}/${INSTRUMENT_DIR}/Assets`; take the output folder from `INSTRUMENT_DIR`.
- [ ] **Step 5: Run** tests, typecheck and `npm run build`; the four files are in `../build/falcon71-kln89/…/Assets`
  and in `layout.json`. Check outside the suite that fontTools parses them and Chromium renders them.
- [ ] **Step 6: Commit** "The build writes the KLN 89B's font files".

### Task 4: The stylesheet and the photo's screen

**Files:**
- Create: `KLN89B.scss`, `src/Screen.ts`, `src/global.d.ts`, `test/unit/Screen.test.ts`
- Modify: `src/HelloWorld.ts`, `src/KLN89B.tsx`, `rollup.config.mjs` (the scss plugin), `vitest.config.mts` (ignore
  `.scss`), `resources/…/KLN90B.html` (link the stylesheet), `test/unit/HelloWorld.test.ts`, `test/unit/KLN89B.test.ts`
- Delete: `resources/…/KLN90B.css`

**Interfaces (produces):**

```ts
// src/Screen.ts
export const DOT_WIDTH_PX = 5;      // the same values as in KLN89B.scss and tools/font/font.mts; a test holds them
export const DOT_HEIGHT_PX = 6;
export const COLUMNS = 23;
export const ROWS = 4;
/** The glyph of the page bar: the upper two dot rows of a cell, placed on dot row 36 */
export const PAGE_BAR = '';
/** The screen as an element: the rows as <pre>, the page bar at its dot column, or no bar for null */
export function buildScreen(doc: Document, rows: readonly string[], pageBarColumn: number | null): HTMLElement;
// src/HelloWorld.ts
export const SET3_ROWS: readonly string[];        // the four rows of the photo, 23 characters each
export const SET3_PAGE_BAR_COLUMN = 136;
export function helloLogLine(version: string): string;   // 'KLN 89B 0.0.1 hello world, sunrise KOJC 2026-12-03 13:20 UTC'
export function eventLogLine(event: string): string;     // unchanged
```

The rows: `--.-nm| Update DB on   `, `------| ground only    `, `   Leg|Key   DEADBABE  `, `SET 3 |Update pub DB?  `.

DOM: `div.kln89b > div.screen > div.glow > pre.row × 4 + pre.page-bar`. Stylesheet variables: `$dot-width: 5px`,
`$dot-height: 6px`, `$panel-width: 860px`, `$panel-height: 388px`; the screen is `161 × $dot-width` by
`40 × $dot-height`, placed at the floored half of what is left; the font size and the line height are
`9 × $dot-height`; classes `.inverted` (reverse font), `.underlined` (underline font), `.map` (map font).

- [ ] **Step 1: Write the failing tests:** `buildScreen` gives four `pre.row` with the given texts and a
  `pre.page-bar` holding `PAGE_BAR` with `style.left` `680px` for column 136, and none for `null`; it throws on a row
  that is not 23 characters and on a row count other than 4; `SET3_ROWS` are the four literals; `helloLogLine`;
  the instrument puts the screen with the photo's rows into the container and logs the hello line once; the template
  file links `KLN90B.css`; `STYLESHEET_FILE` is `KLN90B.css`; the dot pitch in `KLN89B.scss` (parsed from the two
  variables) equals `Screen.ts` and `tools/font/font.mts`; every font file the stylesheet loads is one `fontFiles()`
  names, and the reverse.
- [ ] **Step 2: Run**: fails. **Step 3: Implement.** **Step 4: Run** tests, typecheck, build.
- [ ] **Step 5: Look at it:** render the built package's stylesheet and fonts in Chromium with the screen's DOM and
  compare with the photo; tune the glow values.
- [ ] **Step 6: Commit** "The KLN 89B shows the SET 3 screen of the photo in its dot matrix font".

### Task 5: The trainer's glyphs and page bar

**Files:**
- Modify: `font/matrix.glyphs`, `font/map.glyphs`, `test/unit/font/Glyphs.test.ts`, `../docs/kln89-trainer-record.md`

- [ ] **Step 1:** Read the trainer agent's report and its `inventory.json`. For every character whose trainer
  pattern differs from the table, add a literal test for the glyph (it fails), then replace the picture and set its
  evidence to `trainer`; mark the confirmed ones `trainer` too. A glyph the trainer shows and the table lacks is added.
- [ ] **Step 2:** Record the check in `docs/kln89-trainer-record.md` as a dated block: the method, the differences
  from the guide, the page bar's dot column for each page type, what could not be seen.
- [ ] **Step 3: Run** tests; the photo test still passes. **Commit** "The KLN 89B's glyphs as the trainer draws them".

### Task 6: The glyph sheet and the documentation

**Files:**
- Create: `tools/font/sheet.mts`, `docs/font.md`, `docs/font-glyphs.svg`, `test/unit/font/Sheet.test.ts`
- Modify: `package.json` (script `font:sheet`), `CLAUDE.md`, `README.md`

**Interfaces (produces):** `export function glyphSheetSvg(): string;` and, run as a script, it writes
`docs/font-glyphs.svg`.

- [ ] **Step 1: Failing test:** the committed `docs/font-glyphs.svg` equals `glyphSheetSvg()`; the sheet has one
  group per glyph of both tables with its code point as `U+XXXX`, its name and its evidence, and one circle per lit dot.
- [ ] **Step 2: Implement**, run `npm run font:sheet`, run the tests.
- [ ] **Step 3: Write `docs/font.md`** (the grid and how it was measured, the files, the code point rule, the
  special glyphs and what they are for, how to add or correct a glyph, the sheet) and update `CLAUDE.md` and
  `README.md` (the screen is researched; letterboxed, not stretched; the stylesheet under its borrowed name).
- [ ] **Step 4: Commit** "Document the KLN 89B's font and draw its glyph sheet".

### Task 7: Review

- [ ] A fresh reviewer reads the branch against the spec and runs its own mutation checks on the tests. Fix what it
  finds; then `npm run typecheck`, `npm test` and `npm run build` from the repository root.
