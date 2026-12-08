# Session 12: the NAV 4 map of the KLN 89, and the maps of both units drawn on a grid of lit pixels

Design of session 12 of the KLN 89 roadmap (`kln89/docs/roadmap.md`), widened by the maintainer on 2026-12-08 to two
issues of the KLN 90B: #576 (the KLN 90B's fonts from glyph tables) and #577 (NAV 5, Super NAV 5 and APT 3 drawn on a
grid of lit pixels, with a one-pixel dark outline around symbols and labels). Written on the branch
`kln89-session12-map`. It lives in the root `docs/superpowers/` because it concerns the core and both units.

## 1. Intent

The KLN 89 gets its moving map, NAV 4 (3-40 to 3-45 of the KLN 89 guide): FPL 0's route with its labels, the aircraft,
three orientations, the range with AUTO, the menu with the nearest VORs, airports and special use airspaces, the
declutter, the cyclic row of the status column, and the scan through FPL 0 that sets the Direct To default.

How the map is drawn was the first decision of the block (the roadmap: "a map dot must be a dot of the display"). Two
probes in the sim settled it (section 4). The maintainer then decided that **both units draw their maps the same way**:
the KLN 90B's NAV 5, Super NAV 5 and APT 3 move to the same drawing, and so get the one-pixel dark outline the real
units have around the map's symbols and labels, which the KLN 90B could never draw with `fillText`. That needs the KLN
90B's map glyphs as pictures, which is #576.

So the session is three pieces of work, in this order:

1. **#576:** the KLN 90B's two fonts built from glyph tables, as the KLN 89's are. No visible change.
2. **#577:** the map drawing of the KLN 90B moves to `klncore` and draws on a grid of lit pixels. Visible change: the
   outline.
3. **NAV 4** of the KLN 89, on that core drawing.

## 2. Goals, non-goals, anti-goals

**Goals**

- NAV 4 as the trainer shows it, dot by dot, wherever the trainer showed it (section 3).
- One drawing for the maps of both units in the core, each unit passing in what differs: how a lit pixel is painted,
  its glyph pictures, its sizes.
- The KLN 90B's maps unchanged except for the outline, the drawing order that the outline needs, and the label
  placement the KLN 89 trainer showed (6.2).
- The KLN 90B's fonts with a source in the repository (glyph tables), unchanged in every pixel.
- Render tests that hold what each map draws, dot by dot, without a canvas library.

**Non-goals (later sessions, by the roadmap)**

- What NAV 4 draws in OBS mode (session 13, which brings the OBS button), and the `Leg` stop of the cursor on NAV 4
  (session 13, the mode field).
- The map's approach behavior: AUTO zooming to 1 NM near the MAP, no lines past the MAP, DME arcs (session 19).
- Heading up (`HDG`): it needs a heading input, which comes with session 16. The menu does not offer it until then, as
  the trainer, which has no heading input, shows.
- No weather, no terrain (3-45).

**Anti-goals**

- No `fillText` and no canvas text: every lit pixel of a map goes through the grid.
- No painting of the canvas when the map did not change: an idle map costs neither the painting nor the glow filter.
- No change of the KLN 90B's map behavior beyond the outline, the reordered drawing and the label placement (6.2): its
  projections, ranges, orientations, symbols and colors stay.
- No allocation per pixel or per waypoint in a redraw (the root CLAUDE.md, tick cost).

## 3. Evidence

- **The KLN 89 guide**, 3-40 to 3-45 (NAV 4). Where the trainer differs, the trainer wins (kln89/CLAUDE.md).
- **The KLN 89 trainer, 2026-12-04** (`docs/kln89-trainer-data/2026-12-04/report-display-font.md`, section 6): all 40
  dot rows, no page bar, no page id, the text on a grid shifted 4 dot rows down, the symbols.
- **The KLN 89 trainer, 2026-12-08** (`docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md`, the check of this
  session, and its follow-up section): geometry, ranges, legs, labels, the status column, the cursor, the menu, the
  orientations, the scan, the declutter, what is erased, what is kept over a restart.
- **The sim, 2026-12-08:** two probes in the KLN 89's instrument through the debugger (section 4).
- **The KLN 90B's code** for NAV 5, Super NAV 5 and APT 3, and its note in `CanvasDrawContext.drawLabel` that the real
  unit's labels have a one-pixel outline.
- **The maintainer, 2026-12-08:** the approach (section 4), both units the same (#576, #577), SUA reset at power-on
  (section 8.10).

## 4. Approaches

The probes in the sim (2026-12-08, the KLN 89 in the Black Square Duke):

- **The look.** A canvas of 560 by 240 pixels inside `.glow`, over the page area, with lit dots drawn as ellipses of
  the font's size and color. In the maintainer's screenshot of the popped-out panel the canvas dots glow, cast their
  halo and look the same size and shape as the font's dots. A dot copied from one pre-drawn dot (`drawImage`) looks
  the same; a 3 by 4 pixel `fillRect` looks square and was rejected.
- **The cost** of one dot, 500 dots per redraw: ellipses in one path 1.8 ms, `drawImage` of the pre-drawn dot 0.45 ms,
  `fillRect` 0.1 ms.
- **A busy map both ways** (FPL 0 of 20 legs, 9 airports, 9 VORs, 5 airspaces of 80 vertices, 33 labels, 1180 lit
  dots; four runs of 20 redraws, the aircraft moving and turning): the KLN 90B way (each dot painted at once, symbols
  and labels with `fillText` after a `clearRect`) median 1.4 to 1.7 ms, maximum 6.8 to 8.5 ms; the grid painted when
  changed, median 1.4 to 2.0 ms, maximum 2.4 to 4.0 ms; the grid unchanged, 0.3 ms and no paint. Painting the 1180
  dots alone cost 0.6 to 1.2 ms. The maintainer saw the busy map with the one-pixel outline on the KLN 89's screen.

The approaches:

- **A. A grid of lit pixels, painted from it (chosen by the maintainer).** The KLN 90B's structure (the projection and
  resampling, its own Bresenham, a record of what is drawn for the label placement) with two primitives changed: plotting
  sets a pixel in the grid, and symbols and labels are plotted from the glyph pictures. The canvas is painted from the
  grid only when the grid changed; the unit passes in how a pixel is painted. A map's fields (the range, the menu) stay
  DOM text, as the KLN 90B's NAV 5 has its range and orientation in a `<pre>` below the canvas. Flexibility as the KLN
  90B: a glyph can stand at any pixel.
- **The KLN 90B way as it is,** `fillText` with the map font: rejected. The alignment of canvas text on the KLN 89's
  dots of 5 by 6 pixels was never proven in Coherent GT; the outline needs a `clearRect` per label and care with symbols
  over lines; the tests depend on Skia's text placement; it repaints every time, and it had the larger spikes.
- **B. Everything of the page area in the grid,** the fields' text included: rejected. The cursor's looks, the
  flashing and keyboard mode's click-to-cell would be built a second time for one page.
- **SVG or one element per dot:** rejected, hundreds of DOM nodes redrawn at every change.

## 5. #576: the KLN 90B's fonts from glyph tables

- **Today** `kln90b.ttf` (the cells, 2048 units per em, 188 code points) and `kln90b-map.ttf` (the map, 45 code points)
  are committed binaries without a source. Their outlines are merged pixel polygons, a pixel 2048/11 units in the cell
  font and 2048/7 units in the map font, with coordinates rounded unevenly by whoever drew them.
- **The tables:** `kln90b/font/matrix.glyphs` and `kln90b/font/map.glyphs` in the format of the KLN 89's tables, one
  picture per code point, read from the current fonts by sampling every pixel center against the outlines (a script of
  the session, not kept). The KLN 90B's tables have their own header: what the KLN 89's evidence field holds needs an
  equivalent or a fixed value (`font` for "taken from the font of the releases"); the builder decides, and a glyph
  table's comment says where the pictures came from.
- **The build** writes both fonts from the tables, with the KLN 90B's metrics (units per em, the cell's width and
  height in pixels, the advance widths, the ascent and descent of the current files) and square pixels, merged or one
  square per pixel as the writer does it. The TTF files leave `resources/`; `kln90b/test/harness/render/canvas.ts`
  takes the fonts from where the build or the test setup writes them.
- **The shared tooling** moves to `klncore/tools/font/` (the table parser, the TrueType writer, the glyph sheet), each a
  move commit of its own, and each unit keeps what is its own: the KLN 89 its elliptical dots, its variants (reverse,
  underline, underline-only) and the composed glyphs of its deviation indicator; the KLN 90B its square pixels. Whether
  the parser for the runtime (section 6.4) is the same module as the tools' parser is the builder's call; there must be
  one parser.
- **The proof that nothing changed:** before the old files go, a test of the session (kept as long as the old files
  are in the history it compares with, or turned into a permanent check against a reference picture) renders every
  code point of the old and the new font at the sizes the unit uses and compares the pixels. Every glyph equal, or the
  difference explained and accepted by the maintainer.
- A glyph sheet of the KLN 90B (`kln90b/docs/font-glyphs.svg`) and its table of special code points in a
  `kln90b/docs/font.md`, replacing the list in `kln90b/docs/architecture.md`, "Rendering technique", and the entry of
  `test-next-steps.md` that the glyphs have no table.
- One commit `fixes #576` for the table and the build, after the move commits of the tooling.

## 6. #577: the map drawing in the core

### 6.1 What moves and how it is cut

The KLN 90B's `controls/Canvas.tsx` holds `CoordinateCanvasDrawContext` (the projection and the great-circle
resampling), `ResamplerHandler`, `Bitset`, `CanvasDrawContext` (the pixel lines, arrows and dashes, the label scoring,
the icons) and the `Canvas` element. It moves to the core in this order, each step a commit of its own:

1. **Cuts in `kln90b`, no behavior change:** what is the KLN 90B's own is taken out of the classes and passed in: the
   sizes (`ZOOM_FACTOR`, the map glyph's width and height, the canvas sizes), the painting (`fillRect` and
   `fillText`), the font and color.
2. **The move** of the drawing classes to `klncore/src/map/` (the folder name is the builder's call), with their tests.
3. **`fixes #577`:** plotting goes into the grid, symbols and labels are plotted from the glyph pictures with their
   outline, the canvas is painted from the grid when it changed, the pages draw lines first, and labels are placed by
   the trainer's rule; the KLN 90B's tests change to read the grid.

The builder may merge steps when the cut and the move would be the same diff, but every move stays a commit of its own
(the root CLAUDE.md). The `Canvas` element and its sizes may stay in each unit; what the core holds is the drawing.

### 6.2 The grid

- A grid of lit pixels of the map's size: 112 by 40 for the KLN 89's NAV 4; the KLN 90B's canvas sizes in its own
  pixels. One byte or one bit per pixel, kept and reused, never allocated per redraw.
- **Plotting** sets a pixel; plotting outside the grid does nothing.
- **Lines** keep the KLN 90B's Bresenham, dashes, arrows and its shortening near symbols (`SHORTEN_LENGTH`), unchanged.
  The KLN 89's lines run from symbol center to symbol center unshortened: the outline of the symbol cuts them one pixel
  short (the trainer). The shortening is an option the unit passes.
- **A symbol** is plotted from its glyph picture, centered on its point as each unit centers it today; first it clears
  **its lit dots grown by one pixel in all eight directions**, so that the dark ring follows the symbol's shape: a 3 by 3
  square clears 5 by 5, the diamond a ring along its outline (the trainer, 2026-12-08, section 3). The table's blank
  margins around a picture play no part. A **label** clears **a box**: the rectangle of its text, the leading blank
  column of each map glyph counted as the glyph table has it, and one pixel around it (the trainer: "a one-dot dark box
  around its glyphs").
- **The order of drawing decides what cuts what:** what is plotted later clears what was plotted before in its box.
  Each page draws in the order the real unit does where it is known (section 8.4 for NAV 4). **The KLN 90B's pages
  change to all lines first, then the symbols and labels, the aircraft last** (the maintainer, 2026-12-08, from the
  builder check): today Super NAV 5 draws its Direct To, OBS and runway lines after the nearest VOR, NDB and airport
  symbols and labels, and NAV 5 draws the `+` of the waypoint page before the plan's lines, so those lines would run
  through the outlines. The symbols and labels keep their order among themselves.
- **The label placement is the same in both units** (the maintainer, 2026-12-08: the KLN 90B's nine positions were
  designed without the trainer's evidence, and both units should behave the same): the rule the KLN 89 trainer showed
  (section 8.4). The corner faces away from a reference point (up when the symbol's center is at least one pixel row
  above it, down otherwise; right when on its column or right of it, left otherwise), one dark row and one dark column
  between label and symbol in the unit's own pixels, and the label flips horizontally when its box would overlap what
  was drawn before it and the other side is free. **The reference point** is the aircraft on NAV 4 and Super NAV 5, and
  on APT 3, which draws no aircraft, the center of its map (the airport; a call). NAV 5 draws no labels: its plan
  waypoints are their numbers, drawn as symbols. The KLN 90B's nine positions and their score go; Super NAV 5's and
  APT 3's labels move, and their tests change for it.
- **The overlap test** reads an occupancy record beside the grid of lit pixels: the lit pixels of the lines and the
  whole boxes of the labels and symbols drawn before (what the KLN 90B's `Bitset` records today with `fillRect`), so that
  the gaps inside an earlier label do not count as free (from the builder check). The outline ring of a symbol is not
  occupied.

### 6.3 Painting

- **The canvas is painted only when the grid differs from the grid painted last.** A redraw computes the grid, compares
  it with the last painted one, and paints when they differ: a clear and one paint per lit pixel. The unit passes in the
  painter: the KLN 90B a `fillRect` of `ZOOM_FACTOR` by `ZOOM_FACTOR` in its green; the KLN 89 a `drawImage` of one
  pre-drawn elliptical dot, of the font's dot size, diameter and color (`DOT_DIAMETER`, `$lit`; a test holds them to the
  stylesheet and the font tool, as the other dot values are held).
- Whether painting only the pixels that changed (a `clearRect` per pixel gone, a paint per pixel come) is cheaper than
  a full repaint in the sim is the builder's measurement; so is painting a run of lit pixels with one `drawImage` from a
  pre-drawn strip. Neither is required.
- A canvas in Coherent GT is drawn at its own pixel size (kln89/docs/font.md): its `width` and `height` are the size it
  covers on the panel.

### 6.4 The glyph pictures at runtime

The core's drawing takes each unit's map glyphs as pictures, from the unit's `font/map.glyphs`, so that the table
stays the only source: the file is imported as text by the bundle (a rollup plugin; Vite's `?raw` in the tests) and
parsed once at the boot by the one parser of the glyph tables. The builder may choose a build step that writes the
parsed pictures into a generated module instead, if the module is not committed and the tests see the same pictures.

### 6.5 The KLN 90B's pages

NAV 5, Super NAV 5 and APT 3 call the moved drawing as before. The redraw stays where it is (every display tick that
requires it); only the painting is skipped when nothing changed. The render tests (`Nav5Page`, `SuperNav5Page`,
`Apt3MapPage` and their harness `canvas.ts`, `superNav5.ts`, `mapRecorder.ts`) read the grid as rows of `#` and `.`,
exactly, in place of `canvasToAscii` and `downsampled`; `mapRecorder.ts` keeps recording what is drawn where. Every
expected map that changes changes only by the outline, the reorder and the label placement (6.2); tests pin the
outline (a line ending one pixel short of a symbol, a label cut by a later one) and the placement (the four corners
and the flip). If `@napi-rs/canvas` is no longer needed by any test, it leaves the dependencies.

## 7. The KLN 89's display around the map

- **NAV 4 has no page bar and no page id** (`hasPageBar()` false); the map covers dot columns 49 to 160 of the display
  (cells 7 to 22, map columns 0 to 111) and all 40 dot rows. The divider stays.
- **The map's canvas** lies in `.glow` over that area, 560 by 240 panel pixels, below the text of the page area.
- **NAV 4's own text** (the range, `Menu?`, the menu and the scanned ident) stands on a grid of four text rows shifted 4
  dot rows down (dot rows 4 to 12, 13 to 21, 22 to 30, 31 to 39). It is DOM text with `data-row` and `data-column`, in
  elements that mark the shift, and the screen reader of the tests learns to read them; the cursor's underline then
  falls in dot rows 12, 21, 30 and 39. The rules of the screen hold within the shifted grid: no two visible elements
  share a cell of it.
- **The status column** shows NAV 4's row 3 field (section 8.6) in its row 3, with the cursor's looks of a field. How
  the page lends the field to the column (the page renders it over the column's row 3 while the column hides its own,
  or the column renders a field the page names) is the builder's call; the cursor controller of the page must include
  it among its stops.

## 8. NAV 4

### 8.1 Geometry and projection

- **North up:** the aircraft symbol's center at map column 56, map row 20 (display column 105). The range R is the
  distance from the aircraft to the top edge: R NM is 20 pixels, the same horizontally and vertically, so the picture
  is stretched upward by the dot pitch, as the trainer shows. The map shows 19 rows below the aircraft and about 2.8 R
  to each side.
- **DTK up and TK up:** the aircraft at map row 29, and R NM is 29 pixels; the map turned by the true desired track or
  the true track (the trainer turned DTK up by the true course).
- The projection is the KLN 90B's (the SDK's `MapProjection`, through the core's drawing), with a scale of 20 or 29
  pixels per R and the aircraft's point as given; the builder makes sure that a point at R due north, east, south and
  west lands where the trainer put it (tests).

### 8.2 The range

- **The ranges in NM:** AUTO, 1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80, 100, 120, 160, 240, 320, 500,
  wrapping both ways, AUTO between 500 and 1 (the trainer). The guide's 1 to 500 NM and its figures' 25, 30, 60 and 100
  agree. A data list of the KLN 89 (the KLN 90B's `MapRanges.ts` is the KLN 90B's).
- **In km (SET 8):** the same steps labeled 2, 4, 6, 9, 13, 18, 22, 28, 32, 37, 46, 55, 75, 110, 150, 185, 220, 300,
  440, 600, 925; the map keeps the NM scale (the trainer). The label comes through the unit format, as every value with
  a unit.
- **The field:** the cursor's first stop on NAV 4 (CRSR). With the cursor on, the value right-aligned in cells 7 to 10
  of shifted row 3, `AUTO` as such, underline over cells 7 to 10; with the cursor elsewhere or off, left-aligned from
  cell 7, and AUTO shows the range it uses. The inner knob steps the list. Leaving an AUTO that was shown when the
  cursor arrived steps to the neighbors of the range AUTO uses (AUTO at 7: clockwise 10, counterclockwise 5); an AUTO
  reached by the knob in the same cursor session steps as its place in the list (clockwise 1).
- **AUTO** chooses the smallest range at which the active waypoint and the next waypoint of FPL 0 (if there is one)
  both lie inside a box around the aircraft, in the current orientation, and keeps a range a little longer than it
  would choose it (the trainer):
    - **horizontally within 2.15 R** of the aircraft (43 pixels north up: measured twice, 7 to 5 at 10.7 NM and 5 to 3
      at 6.4 NM due east, both at 12 pixels inside the right edge);
    - **vertically** the trainer's readings put the next waypoint accepted 17 pixels below the aircraft (0.85 R) and
      rejected at 19.5 (0.98 R); the limits below and above are a call: 0.9 R both ways (scaled to the orientation's
      pixels per R);
    - **the kept range:** a range is left only when a waypoint passes 2.6 R horizontally (the trainer held AUTO 10 with
      the waypoint at 52 pixels right; one reading, a call for the value and for the vertical, 1 R).
  It is computed again when the active waypoint changes and while the aircraft moves, not on an edit of the plan at
  rest (the trainer). With nothing active AUTO keeps the range it used (a call); its first range after a power-on
  before anything is active is the builder's call, recorded.

### 8.3 Orientation

North up (`N` and the up arrow), DTK up, TK up, chosen in the menu (8.7). **DTK up** uses the desired track of the
active leg or Direct To, as the KLN 90B's `getDtkOrObsTrue`; with nothing active the builder's call (north, recorded).
**TK up** uses the true track while the unit has one, by the same rule as NAV 1's `TK` (the trainer showed `TK ---` on
NAV 1 at 1 and 2 kt, and the map at 10 kt); **without a track it draws no map at all** (no aircraft, lines, symbols or
labels, only the text). **And NAV 4 leaves the page cycle** while TK up has no track (the trainer, 2026-12-08, F7): the
inner knob goes NAV 3 to NAV 1 past it, and the outer knob passes the NAV type while the type's page is NAV 4. A NAV 4
already shown stays shown with the blank map. How the page tree skips a page is the builder's call (a page's
`isAvailable()` that `PageTreeController` asks, say); where the outer knob lands when it would land on NAV 4 follows the
trainer (it passed the type). The aircraft is the diamond in north up and DTK up and the airplane in TK up (`map.glyphs`). No north marker.

**Without a fix** the map draws nothing (a call, as the KLN 90B's maps and TK up without a track); the text stays.

### 8.4 What the map draws

- **Legs of FPL 0, a plan leg active (Leg mode):** every leg of FPL 0, the flown ones included, the active leg from its
  from waypoint. No line from the aircraft (the trainer).
- **A Direct To to a waypoint of FPL 0:** a line from the point where the Direct To was made to the target, and the legs
  after the target; not the leg that ends at the target and none before it (the trainer). The point is the engine's
  from waypoint of the Direct To.
- **A Direct To off FPL 0:** the line from where it was made to the target, the target's square and label, and the plan
  waypoints with their squares and labels but no legs (3-42, the trainer).
- **Nothing active:** FPL 0's waypoints with their squares and labels, and no legs, as with a Direct To off the plan
  (a call: the trainer was not asked).
- **Symbols:** a plan waypoint and a Direct To target the filled square, the same for the active waypoint; a waypoint
  twice in FPL 0 once; a VOR of the plan only as the square (the VOR layer skips it). An airport `+`, a VOR the hollow
  box. A symbol is drawn when its center is on the map, whole; off the map not at all, its legs run to the edge.
- **Labels:** every symbol but the aircraft has its ident in the map font. A label is clipped at the edges, not moved.
  Its place relative to the symbol's center (cx, cy): the glyph rows cy-7 to cy-3 above, cy+3 to cy+7 below; on the
  right the label's box (its leading blank column included) starts at column cx+2, on the left it ends at cx-2: one
  dark row and one dark column between label and symbol (the trainer). **The corner faces away from the aircraft**
  (the trainer's follow-up, F1, single waypoints in every quadrant and on the aircraft's row and column): up when the
  symbol's center is at least one row above the aircraft's, down when level or below; right when the symbol's center
  is on the aircraft's column or right of it, left otherwise. **When that box would overlap something drawn before it**
  (a label's box, a symbol, a lit pixel of a line), the label flips to the other side horizontally, if that side is
  free; else it stays where the rule puts it, and cuts what is there (the trainer: of two plan waypoints both wanting
  up-right, the later flipped to up-left; one reading of a waypoint flipping away from its incoming leg). The rule fits
  every reading but one (`KENW` at +8, -11 went down-left with down-right seemingly free), which stays unexplained in
  the trainer record; the flip on a line is a call from one reading.
- **The order of drawing** (what is later cuts what is earlier): SUA outlines and all lines first, then the nearest
  airports and VORs with their labels (a call), then FPL 0's waypoints in plan order and the Direct To target (the
  trainer: the later plan waypoint gives way, and its label cuts), then the aircraft last (the trainer: its ring cut a
  square).
- **The nearest layers** (menu): **the nine nearest** VORs and airports, the lists of NRST VOR and NRST APT (the
  trainer: a VOR inside the map beyond the ninth was not drawn), from `props.nearestLists`; hidden by the declutter.
- **SUA** (menu): the five nearest areas of `props.nearestSua`, drawn at ranges up to 160 NM only (3-43), whatever the
  altitude. For Class B, Class C, CTA and TMA only the outer lateral boundary (3-44): the builder draws an area's
  outline so that the borders between its sectors do not show (one way: fill the area's sectors into a mask of the
  map's size and plot the mask's border, leaving out the map's edges). The geometry is the sectors' `LodBoundary`, at a
  level of detail the range allows. The outline is a **solid** one-pixel line (a call: the trainer's data base has no
  SUA and the KLN 90B draws none). Only the Class B, C, TMA and CTA areas have several sectors in the core's grouping;
  every other area is one boundary. Hidden by the declutter.
- **The scan field's box** (8.8) is cleared: map columns 70 to 111 (cells 17 to 22), dot rows 31 to 39.
- **The map's text clears the map under it** (the trainer, F4): `Menu?` clears cells 7 to 11 of shifted row 2; the
  range with the cursor on clears cells 7 to 10 of row 3 (also in the dark phase); with the cursor off the range clears
  only the cells of its text; the open menu clears cells 7 to 13 of all four rows.
- **The map draws in dot rows 0 to 3 and 39** (the trainer).

### 8.5 Redraw

The map's grid is computed once per calculation tick (1 s) and at once in the next display tick after a pilot's input
that changes it (range, orientation, menu choice, declutter, the scan field), and painted when it changed (6.3). The
first NAV 4 picture of the trainer one step behind its range text is not modeled.

### 8.6 The status column

Rows 0 to 2 as on every page: the distance, the active ident (flashing in the alert), the mode (`Leg`). **Row 3 is a
field** (no page id, and never `*CRSR*` or `*KYBD*`): `>` in cell 0 and the value in cells 1 to 5, one of four
choices that CLR cycles (the inner knob and ENT do nothing; the trainer):

1. groundspeed `  0kt` (as NAV 1's groundspeed, in the unit of SET 8);
2. ETE: hours and minutes right-aligned in cells 1 to 5 (`0:01`, ` 2:12`), under a minute seconds only (`  :58`),
   `--:--` where NAV 1's ETE is dashed (the trainer showed both dashed at 1 to 20 kt): the same ETE as NAV 1;
3. cross-track correction: the value in cells 1 to 4 and an arrow in cell 5 that **points the way to steer** (right of
   the course the left arrow). Below 1 NM two decimals from cell 1 (`0.15`, `0.60`), from 1 NM one decimal
   right-aligned (` 1.5`), from 10 NM `14.4`; the point takes a whole cell (the trainer, F5). Above 99.9 NM a call
   (clamped, as NAV 1's `Fly`). The arrows are new glyphs of `matrix.glyphs` (section 9);
4. DTK: the narrow `DTK` label over cells 1 and 2 and three digits in cells 3 to 5, no degree sign. The 3-41 note:
   only in Leg mode; in OBS mode the course of line 3 (session 13).

The underline covers cells 1 to 5. The choice is kept over a power cycle (8.10). With nothing active the trainer
showed `  0kt`; each choice's invalid form follows the formats.

### 8.7 The cursor and the menu

- **CRSR** turns the cursor on at the range and shows `Menu?` (cells 7 to 11 of shifted row 2) while the cursor is on.
  The outer knob: range, `Menu?`, the status row 3 field, counterclockwise; no wrap; the `Leg` stop after row 3 comes
  with session 13 (Left for later). CRSR again turns it off and removes `Menu?`.
- **On `Menu?`:** a prompt (the look of a `Button`, dark as a whole in the dark phase), underline cells 7 to 11 in dot
  row 30; ENT opens the menu; the inner knob does nothing; CLR toggles the declutter. The status column shows the
  Ent prompt in row 2 (cells 0 and 1), flashing with `Menu?` (the trainer, F6), as other prompts that take ENT do.
- **The menu:** four lines in cells 7 to 13 of the shifted grid: `SUA:off`, `VOR:off`, `APT:off` (values in cells 11 to
  13, `on` with a blank cell 13) and the orientation in row 3. The cursor starts on SUA's value; the outer knob walks
  SUA, VOR, APT, the orientation, no wrap; the inner knob toggles on and off, and steps the orientation N up, DTK up, TK
  up and back, both ways. The orientation item: `N` and the up arrow, `DTK` and the arrow, `TK` and the arrow, the arrow
  one dot column left of a normal glyph of its cell, underline cells 7 to 10; with the cursor on another item it shows
  the value: the magnetic DTK or track as three digits and the degree sign, `---°` without (north up shows `N` and the
  arrow). The map stays drawn beside the menu.
- **Closing:** CRSR closes the menu and turns the cursor off; CLR closes it back to `Menu?` and toggles the declutter;
  ENT and the outer knob past the ends do nothing; pulling the inner knob closes it and turns the cursor off. **Opening
  the menu ends the declutter.**
- The up arrow of the orientation item sits one dot column left of the cells: it is drawn as the guide and the trainer
  show it; how (a glyph of its own whose picture is shifted, as the deviation indicator's composed glyphs are) is the
  builder's call.
- **Keyboard mode:** the keys of NAV 4 as for any page: CLR, ENT and the knobs' keys; a letter does nothing (no field
  takes text). Clicking the `*CRSR*` cells does not apply (row 3 is a field there); keyboard mode starts by
  `EVT_KEYBOARD` only on NAV 4 (a call).

### 8.8 The scan

- **Pulling the inner knob** shows the active waypoint's ident in cells 17 to 21 of shifted row 3, underlined over
  cells 17 to 22, and clears that box of the map. It starts on the active waypoint at every pull. Turning the pulled
  knob steps through FPL 0 and wraps, with a Direct To target off the plan between the last and the first plan
  waypoint (the trainer; the guide's "no wrap" is overruled). The map does not change. Pushing the knob in removes the
  field.
- **The Direct To default** is the scanned waypoint with its plan index (`shownWaypoint()`, `shownFplIdx()`), so that
  D-> flies that copy of FPL 0 (#493), as from FPL 0's cursor. After the Direct To page closes without a Direct To, NAV 4
  shows the field again on the active waypoint while the knob is still pulled (the trainer).
- With the cursor on, pulling turns it off and closes the menu (the trainer).

### 8.9 The declutter

CLR with the cursor off, on the range, on `Menu?` or in the menu toggles the declutter: it hides the VOR and airport
layers (and SUA, 3-45), not the plan, the Direct To or the aircraft. Nothing on the screen shows it. It ends when the
menu opens, when NAV 4 is left, and at a power-on (the trainer).

### 8.10 What is kept

- **User settings** (kept over a power cycle, the trainer's restart): the range (AUTO or a range), the orientation,
  VOR on or off, APT on or off, row 3's choice. The defaults: AUTO, north up, VOR off, APT off, groundspeed (the trainer's
  fresh state). Each is a setting of `KLN89BUserSettings` under `KLN89.`, and `Storage.test.ts` gets its case.
- **The volatile memory:** SUA, off at every power-on (the maintainer, 2026-12-08, following the trainer's restart); the
  declutter, off at every power-on and on leaving NAV 4; the AUTO state of the knob (8.2).
- Leaving NAV 4 and coming back keeps everything but the declutter.

### 8.11 Tick cost

Measure, by the rule of the root CLAUDE.md, with a throwaway benchmark over the flight harness: the redraw of a full
FPL 0 (20 waypoints), the five SUA areas of realistic sizes, nine airports and nine VORs, VOR, APT and SUA on, in each
orientation; the grid's computation alone and with the paint. The sim's own numbers of section 4 stand beside it. The
entry of "Left for later" under session 12 on `NearestLists.list(type)` copying its list: measure it with the redraw and
give the lists a read without the copy if it shows.

## 9. The glyphs

On the trainer's evidence of 2026-12-08, each in its table with `trainer` in its header:

- **map `C`:** three columns, without the right-hand dots: `..##` / `.#..` / `.#..` / `.#..` / `..##` in the rows of the
  map font's letters.
- **The cross-track arrows** of row 3: the right arrow with a filled head (`....#..` / `....##.` / `.######` /
  `....##.` / `....#..` in cell rows 2 to 6); and its mirror, the left arrow (the trainer, F5). New code
  points by the rules of docs/font.md, with their rows in its table.
- **`label-dtk`:** the trainer's narrow `DTK` is the table's picture shifted one dot column right; the picture changes.
- `npm run font:sheet` afterwards.

## 10. Tests

- **Core:** the grid (plotting, the box of a symbol and a label, clipping at the edges, a later label cutting an
  earlier one, a line ending one pixel short of a symbol), the painter called only when the grid changed, the glyph
  parser at runtime against the tools' parser (one parser).
- **KLN 90B:** the pixel comparison of the old and new fonts (#576); the map tests on the grid (#577), changed only by
  the outline, with a test that pins it.
- **KLN 89, render stage:** NAV 4 dot by dot: the aircraft and the scale in each orientation (points at R due north and
  east), the legs in Leg mode and in the two Direct To cases, symbols, labels and their corners, the scan's box, the
  nearest layers and the declutter, an SUA outline of a Class B with sectors, TK up without a track, no fix; the range
  list in NM and km, AUTO's choice, the AUTO knob rule; the cursor stops and keys, the menu, the status row 3 choices and
  formats; the scan with the Direct To default (#493); what is kept over `powerCycleToFrame`; keyboard mode on the page.
  The screen reader reads the shifted rows.
- **KLN 89, flight stage:** AUTO and the legs while flying a plan (the map changes with sequencing).
- **Storage:** the new settings under `KLN89.`, the KLN 90B's untouched.

## 11. Documents at the close

`kln89/docs/font.md` (the map's drawing, the canvas, the probes' look and cost, the new glyphs), `kln89/CLAUDE.md` and
`kln89/docs/architecture.md` (NAV 4, the grid, the status row field, the shifted grid), `kln90b/docs/architecture.md`
and a `kln90b/docs/font.md` (the tables, the grid), `klncore/CLAUDE.md` if the core's rules change, the root CLAUDE.md
(the session's line), the roadmap (the block done, Left for later), `docs/kln89-trainer-record.md` (the check's block).

## 12. Left to the builder, and the calls

**Calls of this design** (into "No source: the calls of session 12" of the roadmap at the close): no map without a fix;
DTK up with nothing active; AUTO with nothing active keeping its range, and its first range after a power-on; what the
map draws with nothing active; keyboard
mode starting only by `EVT_KEYBOARD` on NAV 4; the redraw at 1 Hz and on input, without the trainer's frame behind;
the Class B outline by a mask; AUTO's vertical limits and its kept range; the label's flip on a line; the nearest layers
drawn before the plan; the cross-track clamp; the SUA outline solid; the center of APT 3's map as the reference point
of its labels.

**Left to the builder:** the folder and class names in the core; how the page lends its field to the status column; how
the shifted text rows are marked and read; the import of `map.glyphs` at runtime; the KLN 90B's glyph table header; the
painting by runs or by changed pixels if measured cheaper; the SUA level of detail; the order of the commits within
the rules of the roadmap ("The commits of a session") and the root CLAUDE.md (one commit per issue).

**Seen on the trainer and left for session 13:** in OBS mode CRSR on NAV 4 lands first on the OBS course in status row
2 (cells 3 to 5), then row 3, `Menu?` and the range (F5); into "Left for later" under session 13.
