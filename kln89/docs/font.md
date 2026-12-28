# The display and its font

The KLN 89B has a dot matrix gas plasma display (3-8 of the Pilot's Guide). Its glyphs are not connected strokes:
every dot is visible, and every lit dot glows. This page says how the display was measured, where the glyphs come
from, how the font files are made and how a character maps to a glyph.

![Every glyph with its code point, its name and its evidence](font-glyphs.svg)

## The grid

Measured on 2026-12-04 from a photo of a real KLN 89B with ORS 02 on its SET 3 page (`89 pics/kln89b_dbid.jpg` in
the maintainer's reference library), in which every lit dot was located and fitted to a lattice, and on the same day
from the KLN 89 trainer, which shows the same grid.

- The display is one matrix of **161 by 40 dots**. It has **23 cells by 4 text rows**: the status column on the left
  is 6 cells, the divider is the glyph of the next cell, and the page has the 16 cells right of it.
- **A cell is 7 dot columns by 9 dot rows**, and the cells touch. A normal glyph uses columns 1 to 5 and rows 1 to 7
  of its cell, counted from 0, so glyphs are 5 by 7 dots with two dark columns and two dark rows between them.
  Lowercase letters have no descender below row 7: `g`, `p` and `y` are drawn inside the seven rows. The large
  distance digits are 6 columns by 8 rows from the top left of the cell.
- The text rows take dot rows 0 to 35. Dot row 36 stays dark, **the page bar** is on dot rows 37 and 38, and dot row
  39 is dark on every page but the NAV 4 map, which uses all 40 rows.
- **The dot pitch is square and the dots are round** (#620, 2026-12-26), within the accuracy of the measurement, about
  0.03. In the photo a dot row is about 1.13 times as high as a dot column is wide, but the photo is stretched
  vertically by about 1.10: the front of the unit is 6.312 by 2.00 inches (IM 2-13), a ratio of 3.156, and 2.86 in the
  photo, where the round photocell is an oval too. Corrected by that, the pitch is 1.02 to 1.03. The photo of the
  power-on page (below) is distorted the other way, 3.45 for the front and 0.93 for the pitch, and gives 1.02. Until
  2026-12-27 the unit drew a dot as 5 by 6 pixels, after the photo as it is. **The trainer is no source for the shape
  of a dot,** only for which dots are lit: it draws a panel of its own that is not to scale (1.13 to 1.155).

### The page bar

The bar marks the page type over its name on the bezel (3-12). It is 7 dots wide and 2 dot rows high, and it starts
at dot column `1 + 15 × n` for the page type number `n` in the order of the bezel: APT 1, VOR 16, NDB 31, INT 46,
USR 61, ACT 76, NAV 91, FPL 106, CAL 121, SET 136, OTH 151 (`pageBarColumn` in `src/Screen.ts`). The bars are 15 dot
columns apart, so they do not lie on the cells. The trainer shows these columns, and the photo has the bar of SET at
the same place.

Every page of a type has the same bar, and the cursor does not change it. The trainer shows no bar on the start-up
pages, the Direct-To page, ALT 1 and ALT 2, the NRST menu, the nearest FSS and Center pages, and the NAV 4 map.

## Where the glyphs come from

Three sources, best first. The header of each glyph in the glyph tables names every source that shows its picture.

| Evidence | What it is | How exact |
|---|---|---|
| `photo` | A photo of a real unit | The truth, for the glyphs it shows |
| `trainer` | The KLN 89 trainer. It draws a dot as a block of about 3 by 3.5 pixels without a gap, so a screenshot can be read dot by dot | Dot exact; it agrees with the photo in every glyph both show |
| `guide` | The figure fonts embedded in the Pilot's Guide, in which every dot is a contour of its own | Close, not exact |

A glyph is taken from the best source that shows it. `guide` alone means that neither a photo nor the trainer has
confirmed the picture. That holds for `leg-bar` too: the trainer has it on a procedure's header of FPL 0 (2026-12-28),
which was read from the character codes of the trainer's text buffer, not from its dots. The guide's fonts are
copyrighted: their dot patterns were read, the fonts themselves are not in the repository.

Where the guide's figures are wrong, by the photo and the trainer (2026-12-04):
`A`, `L`, `W`, `w`, the digits `2`, `5`, `6`, `7` and `9`, the brackets, the large `3` and `4`, the arrow before the
active waypoint, and the message prompt. The figures also draw an invalid distance as a checkerboard where the real
unit shows hyphens, and the ENT prompt two dot rows lower than the trainer shows it.

A second photo of a real unit, on its power-on page (`89 pics/20180418_165316.jpg`), has only about 4 pixels per
dot. Read by eye, it agrees with the trainer's `2`, `9` and `w` against the guide's. It is not counted as evidence
in the tables, because it was not fitted to a lattice.

## The files

| File | What it is |
|---|---|
| `font/matrix.glyphs` | Every glyph of the display's cells as a picture of `#` and `.`. The only source of the four fonts of the cells |
| `font/map.glyphs` | The small labels and the symbols of the NAV 4 map. The source of the map's pictures, which the core's map drawing reads (`klncore/src/map/`); there is no font file of it |
| `tools/font/glyphs.mts` | Reads a glyph table and draws text with it as dots |
| `tools/font/truetype.mts` | Writes a TrueType file |
| `tools/font/deviation.mts` | Composes the cells of the deviation indicator from the glyphs of the table |
| `tools/font/font.mts` | Makes the font files: a circle for every lit dot |
| `tools/font/sheet.mts` | Draws `docs/font-glyphs.svg`, the picture above |
| `KLN89B.scss` | The stylesheet: the grid on the panel, the fonts, the glow, the halo and the unlit cells |
| `src/Screen.ts` | The grid in cells, the page types, the dot column of the page bar and the page id. The components build the display's elements (docs/architecture.md, UI 5) |

The build writes the font files into `Assets/` of the package; none is committed.

| Font file | CSS family | What it holds | Class |
|---|---|---|---|
| `kln89b.ttf` | `KLN89B` | The glyphs | (the default of a row) |
| `kln89b-reverse.ttf` | `KLN89BReverse` | Every dot of the cell except the glyph's: reverse video | `inverted` |
| `kln89b-underline.ttf` | `KLN89BUnderline` | The glyph and the bottom dot row of its cell: the cursor. Under a composed glyph of the deviation indicator the row is inverted, so that the bar leaves a dark hole of two dots in the underline, as the trainer shows (2026-12-04) | `underlined` |
| `kln89b-underline-only.ttf` | `KLN89BUnderlineOnly` | The bottom dot row of the cell and nothing else: the cursor's dark phase | `underline-only` |

The four fonts of the cells have the same characters, so a class changes how a field looks and its text stays the
same. The NAV 4 map has no font: it is drawn dot by dot on a canvas grid, with the pictures of `font/map.glyphs`.

**Every font is loaded at the start.** The sim loads a font file only once some text uses it; until it has, the text
stands in a fallback font for a moment, and the whole screen shifts (the maintainer in the sim, 2026-12-09). So the
panel holds a letter in each of the four fonts in `.font-preload`, transparent text outside the lit layer and the
display (`src/controls/PageContainer.tsx`), which emits nothing and which the screen reader does not see. It must not
be hidden by `display: none`, for which a browser loads no font.

### How a font file is made

A font has 1080 units per em and a cell of nine dot rows is one em high, so **the font size is the height of a text
row**. A dot row is 120 units, and a dot column is `120 × dot width / dot height` units: 120 too for the square dot of
5 by 5 pixels. A lit dot is a circle around the center of its place in the lattice with a diameter of 0.8 of the pitch,
so the cores of neighboring dots do not touch, as in the photo; the glow fills the gap. The outlines are plain
TrueType. No glyph has hinting instructions, and a short control program in the font keeps FreeType from hinting
the glyphs on its own: its auto-hinter moves the dots by parts of a pixel, and they come out uneven.

**Dots must fall on whole pixels.** With a font size of 45 pixels a dot is exactly 5 by 5 pixels and every dot is
rasterized the same way. A size or a position between pixels makes the dots uneven.

## Characters

**One character is one cell.** The length of a row's string is its number of cells.

- A printable ASCII character has its glyph on its own code. The unit has no glyph for `#`, `$`, `&`, `<`, `\`,
  `` ` ``, `{`, `}` and `~`.
- A special glyph is on the Unicode character that looks like it, when the Basic Multilingual Plane has one, so that
  a test's output stays readable. The others are in the Private Use Area from U+E000.
- A glyph of two cells is drawn as one picture of 14 columns in the table and has two characters, one for each half.
- A character without a glyph must not reach the screen: a browser takes it from another font, in another shape
  and width. The frame that the fonts have for a missing character shows only where no other font has it.

The special glyphs of the cells (a test holds this table against `font/matrix.glyphs`):

| Name | Character | What it is |
|---|---|---|
| `page-bar` | U+E000 | The page bar, in the upper part of its cell; the stylesheet puts the cell on dot row 36 |
| `degree` | U+00B0 `°` | The degree sign |
| `plus-minus` | U+00B1 `±` | SET 7 and SET 9 |
| `copyright` | U+00A9 `©` | The power-on page |
| `arrow-left`, `arrow-up`, `arrow-right`, `arrow-down` | U+2190 to U+2193 `←↑→↓` | The relative bearing on the nearest SUA page |
| `direct-to` | U+0110 `Đ` | The left cell of the Direct-To symbol; `active-arrow` is its right cell |
| `active-arrow` | U+25B6 `▶` | The arrow before the active waypoint |
| `leg-from`, `leg-bar`, `leg-to` | U+250C `┌`, U+2502 `│`, U+2514 `└` | The active leg on FPL 0 |
| `large-0` to `large-9` | U+FF10 to U+FF19 `０` to `９` | The distance in the status column |
| `ent-prompt` | U+E010, U+E011 | The prompt to press ENT in the status column |
| `ent-prompt-low` | U+E012, U+E013 | The same letters two rows lower, as the guide's figures draw them |
| `message-prompt` | U+E014, U+E015 | The large M that announces a message; the unit shows it in reverse video |
| `label-dtk` | U+E016, U+E017 | The desired track on the NAV 4 page, in the narrow form the trainer shows |
| `label-arc` | U+E018, U+E019 | Before the radial of a DME arc |
| `label-degree-dt`, `label-degree-tk` | U+E01A to U+E01D | Use not known |
| `small-t` | U+1D1B `ᴛ` | Between the numbers of a runway with true headings |
| `small-h`, `small-k`, `small-m`, `small-n` | U+029C `ʜ`, U+1D0B `ᴋ`, U+1D0D `ᴍ`, U+0274 `ɴ` | Use not known |
| `t-dot`, `r-dot` | U+E020, U+E021 | Use not known |
| `xtk-left`, `xtk-right` | U+E022, U+E023 | The arrow of the cross-track distance on NAV 4: left with the aircraft right of the course, right with it left of it (`XTK_LEFT`, `XTK_RIGHT`) |
| `orientation-arrow` | U+E024 | The up arrow of the orientation item in NAV 4's menu (`N`, `DTK`, `TK` up), one dot column left of `arrow-up` as the trainer draws it (`ORIENTATION_ARROW`) |
| `short-dash` | U+2013 `–` | Use not known |
| `cdi-dot-left`, `cdi-dot-right` | U+E030, U+E031 | A dot of the course deviation scale, left and right of its center |
| `cdi-to` | U+E032, U+E033 | The TO triangle of the scale |
| `cdi-from` | U+E034, U+E035 | The FROM triangle |
| `cdi-needle` | U+E036, U+E037 | The deviation bar |
| `aircraft` | U+2708 `✈` | The aircraft symbol |
| `full-cell` | U+2588 `█` | Every dot of the cell |
| `block` | U+25AE `▮` | Every dot of a glyph's five columns and seven rows |
| `box` | U+25AF `▯` | Use not known |
| `checkerboard` | U+2592 `▒` | The guide's figures draw invalid data with it; the real unit shows hyphens |
| `pattern-columns`, `pattern-rows`, `pattern-frames`, `pattern-notches`, `pattern-ladder` | U+E040 to U+E044 | Use not known |
| `logo-airplane-top` | U+E060, U+E061 | The upper part of the airplane of the start-up logo |
| `logo-airplane` | U+E062 to U+E066 | The lower part of the airplane of the start-up logo |
| `unit-kph` | U+E072, U+E073 | The unit k/h, two cells |

The special glyphs of the map's table (`font/map.glyphs`); its digits, its letters, `:`, `?`, `_` and the space are on
their ASCII codes, and an airport is its `+`:

| Name | Character | What it is |
|---|---|---|
| `diamond` | U+25C6 `◆` | The aircraft when north or the desired track is up |
| `aircraft` | U+2708 `✈` | The aircraft when the track or the heading is up |
| `vor` | U+25A1 `□` | A VOR |
| `waypoint` | U+25A0 `■` | A waypoint of the flight plan |
| `block-3`, `block-4`, `block-5` | U+E050 to U+E052 | Use not known |

## What the trainer shows of the cursor, reverse video and the deviation indicator

The cursor is drawn by the fields (`src/controls/FieldLook.ts`), the message prompt and the scratchpad in reverse
video by the status column (`src/controls/StatusColumn.tsx`); the deviation indicator by its composed glyphs
(`src/controls/displays/DeviationIndicator.tsx`). The maintainer saw all of it in the sim on
2026-12-05, and it looks right. The readings of 2026-12-04 are in
[the trainer record](../../docs/kln89-trainer-record.md) and, with every detail, in
[the report](../../docs/kln89-trainer-data/2026-12-04/report-display-font.md). What the fonts are built for:

- **The cursor** is the bottom dot row of the cell, lit over all seven columns of every cell of the field, so it runs
  unbroken under the field: the underline font. Under the composed glyphs of the deviation indicator the underline
  font inverts that row instead, so that the bar on NAV 1 leaves a dark hole of two dots in the underline (the
  trainer, 2026-12-04; `isComposedDeviationGlyph` in `tools/font/deviation.mts`). The other glyphs that reach the row
  (`|`, the copyright sign, the leg symbols, `t-dot`, `r-dot`, `full-cell` and parts of the logo) keep an unbroken
  underline: no reading shows a hole under them. The field's characters flash and the underline stays lit: in the dark
  phase the field changes to the underline-only font, which has the underline alone, and its text stays the same.
  That is the look of a data field. A prompt (`Ok?`, `Acknowledge?`) goes dark as a whole in the dark phase,
  underline included. The kind of field chooses the look, not its page (spec of session 2, section 5, from the
  trainer).
- **Reverse video** is a fully lit cell with a dark glyph: the reverse font. The trainer uses it for a pending entry,
  for the character that is being edited, for the message prompt and for a scratchpad message. The unit uses it so far
  for the message prompt, the scratchpad, the active part of an open entry in an editor, the cursor cell of an open
  waypoint entry (both go dark as a whole in the dark phase, on the one clock of the other cells' characters), the ident of a waypoint shown for its approval and the `NoSuch Wpt` message of the Initialization
  page. **The bars of the start-up animation** are blanks in the reverse font: a blank in reverse video
  lights every dot of its cell, and the text rows touch, so a bar of reverse blanks in all four rows is lit from dot
  row 0 to dot row 35 and dark below, as the trainer draws it (`animationRows` in `src/pages/StartupTiming.ts`).
- **The course deviation indicator** is drawn on the dot grid, not in cells. The scale has five dots on each side,
  one cell apart; the dots of the left side are one dot column further left in their cell than those of the right
  side, and the center of the scale lies between two dot columns. The triangle is two to ten dots wide on five dot
  rows. The bar is two dots wide and as high as the text row, and it moves dot by dot: round(35 × deviation / scale)
  dots, 35 for the full scale, and the trainer pegs it 38 dots right of center. Where the bar passes beside a row of
  the triangle, the dot right beside the triangle stays dark, and so does the dot right beyond the triangle's tip,
  but not the one beyond its base: on course and TO the bar is lit in dot row 0, dark in dot row 1 and lit again below
  the triangle (a photo of a real unit and a trainer screenshot, 2026-12-07; the FROM triangle's tip, dark in dot
  row 7 below it, is a call by the same rule). Inside the triangle the bar is not seen; bar and scale dot are simply
  merged. The trainer draws the indicator in the same eleven cells on NAV 1 (cells 10 to 20) and on the
  Self Test page (cells 11 to 21).
- **`FLAG`** with no active waypoint: the plain letters F, L, A and G in cells 2, 4, 6 and 8 of the indicator, the
  scale dots in the other cells, the middle cell blank, no triangle and no bar (the trainer, 2026-12-06,
  `report-direct-to.md` section 5; the screenshots `q5-noact-clr2-2.png`, `q2-nav1-noact-clr-1.png` and
  `q3-cancel-1.png` read dot by dot).

## The composed glyphs of the deviation indicator

The base glyphs of the indicator (`cdi-dot-left`, `cdi-dot-right`, `cdi-to`, `cdi-from`, `cdi-needle`) are in the
table. Every cell picture the indicator can show is a glyph of its own, which `tools/font/deviation.mts` composes from
them by the rules above: the indicator's dots are drawn with the triangle or none and the bar at a dot column, and
cut into cells. The build puts these glyphs into the four fonts of the cells, and the glyph sheet shows them in a
section of their own; they are never committed as a table or a font file. A change of a base glyph changes them.

Their code points are in the block from U+E100: U+E100 + 16 × kind + slot. The kinds, in this order, are the cell of a
left scale dot, of a right scale dot, the blank middle cell, and the left, middle and right cells of the TO triangle and
of the FROM triangle. Slot 0 is the kind without the bar (only for the triangle's cells: the others are the table's
`cdi-dot-left`, `cdi-dot-right` and the space), and slots 1 to 8 are the bar with its left dot column at -1 to 6 of the
cell, so that a bar split over two cells is two glyphs. `deviationText` in
`src/controls/displays/DeviationIndicator.tsx` chooses the characters by the same rule; the tests read them back through
the glyphs' dots (`test/harness/render/deviation.ts`), so the two cannot drift apart unseen.

The left peg is a call: the trainer showed only the right one, and its mirror would put the bar one dot column outside
the eleven cells, so the bar stops at the indicator's first dot column, 37 dots left of center.

## The NAV 4 map

The map of NAV 4 is not text. It covers dot columns 49 to 160, the page area's, and all 40 dot rows; the page has no
page bar (the trainer, 2026-12-04 and 2026-12-08). Every lit dot of it is a dot of the display, on the lattice of the
cells, and its labels and symbols are the pictures of `font/map.glyphs`. Session 12 decided how it is drawn
(design of session 12, `docs/superpowers/specs/2026-12-08-session-12-nav4-map-design.md` in the root, sections 4 and
6), and both units draw their maps the same way since then (the core's `klncore/src/map/`, #577):

- **A grid of lit pixels** of 112 by 40, one pixel per dot, computed by the map's redraw: lines dot by dot
  (Bresenham, from symbol center to symbol center), symbols and labels plotted from the table's pictures. **Each
  symbol first darkens its lit dots grown by one dot in all eight directions, and each label the box of its text grown
  by one dot**, so that what is drawn later cuts what was drawn before with a one-dot dark outline, as the trainer
  shows it (2026-12-08, sections 3 and 4): a line ends one dot short of a square, a later label cuts an earlier one.
  A label stands at the corner of its symbol that faces away from the aircraft, with one dark row and one dark column
  between them, and flips to the other side when its box would cover something drawn before and that side is free.
- **The canvas** (`.nav4-map`, 560 by 200 panel pixels, 5 by 5 per dot) lies in the lit layer `.glow` over the map's
  dots, under the text, so its dots glow and cast the halo as the font's do. It is painted from the grid **only when
  the grid changed** since the last paint: a clear, then one copy (`drawImage`) of a pre-drawn dot per lit pixel. The
  dot is the font's: a circle of `DOT_DIAMETER` of the pitch, centered in 5 by 5 pixels, in `LIT_COLOR`
  (`src/controls/map/DotPainter.ts`; `test/unit/Screen.test.ts` holds both to the stylesheet and the font tool). A
  pixel that is not lit is not drawn: the canvas emits nothing there.
- **The map's text** (the range, `Menu?`, the menu and the scan field) is DOM text in the cells, on four text rows
  shifted 4 dot rows down (dot rows 4 to 12, 13 to 21, 22 to 30 and 31 to 39), as the trainer draws it; the map darkens
  the cells under it. The cursor's underline falls in dot rows 12, 21, 30 and 39.

**The probes of 2026-12-08** in the sim, in the KLN 89's instrument through the debugger (the maintainer, the Black
Square Duke), chose the technique. The dot was 5 by 6 pixels then:

- **The look.** A canvas of 560 by 240 pixels inside `.glow` with dots drawn as ellipses of the font's size and color:
  in the maintainer's screenshot of the popped-out panel the canvas dots glow, cast their halo and look the size and
  shape of the font's dots. A dot copied from one pre-drawn dot looks the same. A square `fillRect` of 3 by 4 pixels
  looked square and was rejected.
- **The cost** of 500 dots per redraw: ellipses in one path 1.8 ms, a copy of the pre-drawn dot 0.45 ms, `fillRect`
  0.1 ms. A busy map (FPL 0 of 20 legs, 9 airports, 9 VORs, 5 airspaces of 80 vertices, 33 labels, 1180 lit dots, the
  aircraft moving and turning) drawn the KLN 90B's old way (each dot at once, the text with `fillText`) had a median
  of 1.4 to 1.7 ms and a maximum of 6.8 to 8.5 ms; the grid painted when changed a median of 1.4 to 2.0 ms and a
  maximum of 2.4 to 4.0 ms; an unchanged grid 0.3 ms and no paint. Painting the 1180 dots alone cost 0.6 to 1.2 ms.
- The maintainer saw that busy map with its one-dot outline on the KLN 89's screen.

The maintainer saw the unit's own map and the page around it in the sim on 2026-12-27, with the square dot (#620): it
looks right. The cost of a redraw in Node is in the roadmap's record of session 12.

## Changing a glyph

1. Change its picture in the glyph table, and write the evidence that shows the new picture into its header. A
   picture changes only on better evidence than it had.
2. `npm run font:sheet` draws `docs/font-glyphs.svg` again.
3. `npm test`. A glyph the reference photo shows is held dot for dot by `test/unit/font/Glyphs.test.ts`, and so are
   the glyphs that the trainer draws differently from the guide.
4. `npm run build` writes the font files.

A new glyph needs a free code point by the rule above and, when it is special, a row in the table of this page.

## The look

`KLN89B.scss` holds the look in a few variables: the size of a dot, the color of a lit dot, the layers of the glow,
the halo and the dark between the unlit cells. The values were tuned against the reference photo and in the sim.

On the borrowed panel of the KLN 90B (860 by 388 pixels) a dot is 5 by 5 pixels and the display 805 by 200 pixels, in
the middle of the panel. It is the largest square dot on whole pixels that fits: with 6 by 6 the display would be 966
pixels wide. The glow, the halo and the unlit cells were tuned for a dot of 5 by 6 pixels; the maintainer looked at them
with the square dot in the sim on 2026-12-27, and they look right unchanged. The size on a panel of the
unit's own is decided with its identity (#595). The dot size is in `KLN89B.scss`, `src/Screen.ts` and
`tools/font/font.mts`, and a test holds the three together.

### The display has no backdrop

**The display draws only what is lit.** The sim takes every pixel of an instrument as emitted light. Until 2026-12-07
the display had a backdrop, a very dark red with a haze and faint dot columns after the reference photo, and at night
it glowed with the unit switched off (the maintainer). What the reference photo shows behind its dots is not a
backdrop. Measured on 2026-12-07 on `89 pics/kln89b_dbid.jpg`, in linear light, as a part of the level at which the
camera clips:

- The red level of the unlit background is about 0.66 right beside lit dots, 0.34 at five dot pitches from the
  nearest, 0.13 at ten and 0.03 to 0.05 at fifteen to twenty. The bezel beside the window, which only the room
  lights, has 0.04. So the background is lit by the dots and by nothing else.
- The photo exaggerates it: the yellow cores of its dots are a clipped red channel, and its red veil reaches the
  bezel above and below the window, where the display's light can hardly land. That part is the camera's glare.
- The dark red window of the pictures taken by day (`89 pics/20180418_165316.jpg` and the cockpit pictures beside it)
  is even across the window, far from lit dots too, so it does not come from them: it is room light reflected through
  the display's filter. A reflection is the aircraft's material to give, not the instrument's pixels, so by day the
  unit's window is black here unless the aircraft adds it.

A test holds the list of everything the display's rules paint, backgrounds, shadows, borders and outlines, and the
whole of the rules of its layers (`test/unit/Screen.test.ts`): a new one has to be entered there, and it must emit
nothing.

### The halo

The lit dots light the display around them: the fourth shadow of the filter, 60 pixels wide, after the three of the
glow. The filter is on the lit layer `.glow`, which has the panel's size and holds the display, so the halo runs past
the dot matrix into the panel's margin, as it does in the photo, and ends at the panel's edge. A page full of lit
dots has about the backdrop it had before; a page with a few is dark away from them; with nothing lit there is
nothing; and the backdrop comes and goes with a flashing field. The maintainer chose it in the sim on 2026-12-07 from
test builds: two shadows of 50 and 120 pixels looked the same as one of 80, and one of 60 pixels looked best.

### The unlit cells

`.cells` lies over the dot matrix and over the lit layer: a radial gradient per dot of the lattice, clear where the
font's dot is and 40 % black in the corner between four dots. It emits nothing: it shows where the halo lights it,
and it darkens the gaps between lit dots. Its circle is the font's dot (`$dot-diameter` of the stylesheet and
`DOT_DIAMETER` of `tools/font/font.mts`, held together by a test), so a lit dot fills one cell.

The unlit backdrop of the reference photo is mostly columns: a ripple of about 2.6 % at the column pitch against
0.5 % at the row pitch, measured in small windows of unlit backdrop, while the lit dots of the same photo are round
and apart both ways, so the camera resolves rows. The maintainer tried columns first, found them odd, and chose round
cells over a square grid and over columns with faint row lines (the sim, 2026-12-07): a plasma panel has cells, and
they are close enough to the right part of the photo. Coherent GT draws the gradient the same as a picture of it of
one dot; the maintainer compared both.

### What the lit layer costs in the sim

Measured on 2026-12-07 through the Coherent GT debugger on the maintainer's PC, with the layer copied many times so
that the cost showed:

- The instrument's frames come 50 ms apart whatever the sim's frame rate is, and about 80 ms apart while the sim's
  window has no focus. A measurement of frame intervals shows nothing below that, so the work has to be multiplied.
- **An idle layer costs nothing:** Coherent GT keeps the filtered layer until what is in it changes. Beyond about
  thirty layers of the panel's size it no longer does.
- **Drawing the layer again costs with the width of every shadow, and the shadows add up.** With the three shadows
  of the glow, on a layer of the panel's size, it costs at most about 1.4 ms. One more shadow adds, from 32 copies drawn again in every frame to 48
  copies computed in every frame: 40 pixels 0.1 to 0.7 ms, 60 pixels 0.3 to 1.2 ms, 80 pixels 0.4 to 1.5 ms, and two
  of 50 and 120 pixels 1.0 to 3.0 ms. Whether that is time of the graphics card or of the processor is not known.
- The layer is drawn again when what is lit changes: at a flash, a new value, a new page.

So a wider or a further shadow is paid at every change of the screen, also on the machines that cannot be measured
(the root CLAUDE.md, tick cost). A halo drawn by script on a small canvas under the dots cost 0.09 ms per update and
nothing for the filter; it was not taken, because the shadow needs no code and looked right.

**Chromium is not the sim.** The maintainer checked the display in the sim on 2026-12-04, in the cockpit and as a
popped-out panel: Coherent GT draws the dots of the font separately and draws the glow. It is softer than Chromium,
though. The first version had a blur of 0.35 pixels in the filter, as the KLN 90B has one, and in the sim the
neighboring dots of a row ran together. A test build with one variant per text row settled it: the blur was the
cause, and the maintainer chose the three shadows without it over the bare glyphs and over smaller, lighter dots. So
**the glow has no blur**, and a change of the stylesheet or of the dot outline is judged in the sim, on a screenshot
of the popped-out panel.

On 2026-12-07 the sim also drew a canvas at its own pixel size, whatever size the stylesheet gave it: one of 215 by
97 pixels that the stylesheet stretched over the panel stayed small in the panel's corner.

## Open

- The glyphs whose evidence is only `guide`, and those whose use is not known. Of the letters, only `j` was never
  seen on the trainer.
- The glyphs of the map's table have only the guide as evidence, but the `C`, which the trainer showed three columns
  wide (2026-12-08). The trainer's map shows the same symbols and a label font of the same size, but the others were
  not compared dot by dot.
- The trainer's demo data base has no special use airspace, so the arrows of the nearest SUA page other than the up
  arrow, and that page itself, were not seen.
- The halo and the unlit cells were chosen in a test build that patched these rules into an installed package
  (2026-12-07), and the maintainer saw the built unit with them in the sim on 2026-12-08: it looks right. What the
  halo costs on a slow machine or on a console is not known.
- By day the unit's window is black. An aircraft of the unit's own should give its glass the dark red reflection of
  the real window.
- Every font, the frame, the start-up animation and the logo have been seen in the sim (the maintainer, 2026-12-04
  and 2026-12-05), and NAV 4's map too (2026-12-27).
