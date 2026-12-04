# The display and its font

The KLN 89B has a dot matrix gas plasma display (3-8 of the Pilot's Guide). Its glyphs are not connected strokes:
every dot is visible, and every lit dot glows. This page says how the display was measured, where the glyphs come
from, how the font files are made and how a character maps to a glyph.

![Every glyph with its code point, its name and its evidence](font-glyphs.svg)

## The grid

Measured on 2026-12-04 from a photo of a real KLN 89B with ORS 02 on its SET 3 page (`89 pics/kln89b_dbid.jpg` in
the maintainer's reference library): every lit dot of the photo was located and fitted to a lattice.

- The display has **23 cells by 4 text rows**. The status column on the left is 6 cells, the divider is the glyph of
  the next cell, and the page has the 16 cells right of it.
- **A cell is 7 dot columns by 9 dot rows.** A normal glyph uses columns 1 to 5 and rows 1 to 7 of its cell, counted
  from 0, so glyphs are 5 by 7 dots with two dark columns and two dark rows between them. Lowercase letters have no
  descender below row 7: `g`, `p` and `y` are drawn inside the seven rows. The large distance digits are 6 columns by
  8 rows from the top left of the cell.
- The text rows are 161 dot columns by 36 dot rows. **The page bar**, which marks the page type over its name on the
  bezel (3-12), is 7 dots wide and lies on dot rows 37 and 38, with one dark row between it and the text. The
  display is taken as 161 by 40 dots; where the matrix of the real unit ends cannot be seen in the photo.
- **The dot pitch is not square.** A dot row is about 1.13 times as high as a dot column is wide in the photo, and
  1.155 times in the KLN 89 trainer. 8:7 lies between the two.

## Where the glyphs come from

Three sources, best first. The header of each glyph in the glyph tables says which ones show it.

| Evidence | What it is | How exact |
|---|---|---|
| `photo` | A photo of a real unit | The truth, for the glyphs it shows |
| `trainer` | The KLN 89 trainer. It draws a dot as a block of 3 by 3.5 pixels without a gap, so a screenshot can be read dot by dot | Dot exact; it agrees with the photo where both show a glyph |
| `guide` | The figure fonts embedded in the Pilot's Guide, in which every dot is a contour of its own | Close, not exact: against the photo `A` and `L` differ, and the figures draw an invalid distance as a checkerboard where the real unit shows hyphens |

A glyph is taken from the best source that shows it. `guide` alone means that neither a photo nor the trainer has
confirmed the picture yet. The guide's fonts are copyrighted: their dot patterns were read, the fonts themselves are
not in the repository.

## The files

| File | What it is |
|---|---|
| `font/matrix.glyphs` | Every glyph of the display's cells as a picture of `#` and `.`. The only source of the three fonts of the cells |
| `font/map.glyphs` | The small labels and the symbols of the NAV 4 map. The source of the map font |
| `tools/font/glyphs.mts` | Reads a glyph table and draws text with it as dots |
| `tools/font/truetype.mts` | Writes a TrueType file |
| `tools/font/font.mts` | Makes the font files: an ellipse for every lit dot |
| `tools/font/sheet.mts` | Draws `docs/font-glyphs.svg`, the picture above |
| `KLN89B.scss` | The stylesheet: the grid on the panel, the fonts, the glow |
| `src/Screen.ts` | Builds the display's elements |

The build writes the font files into `Assets/` of the package; none is committed.

| Font file | CSS family | What it holds | Class |
|---|---|---|---|
| `kln89b.ttf` | `KLN89B` | The glyphs | (the default of a row) |
| `kln89b-reverse.ttf` | `KLN89BReverse` | Every dot of the cell except the glyph's: reverse video | `inverted` |
| `kln89b-underline.ttf` | `KLN89BUnderline` | The glyph and the bottom dot row of its cell: the cursor | `underlined` |
| `kln89b-map.ttf` | `KLN89BMap` | The glyphs of the map, each as wide as its picture | `map` |

The three fonts of the cells have the same characters, so a class changes how a field looks and its text stays the
same.

### How a font file is made

A font has 1080 units per em and a cell of nine dot rows is one em high, so **the font size is the height of a text
row**. A dot row is 120 units, and a dot column is `120 × dot width / dot height` units: 100 for the dot of 5 by 6
pixels. A lit dot is an ellipse around the center of its place in the lattice with a diameter of 0.8 of the pitch,
so the cores of neighboring dots do not touch, as in the photo; the glow fills the gap. The outlines are plain
TrueType without hinting.

**Dots must fall on whole pixels.** With a font size of 54 pixels a dot is exactly 5 by 6 pixels and every dot is
rasterized the same way. A size or a position between pixels makes the dots uneven.

## Characters

**One character is one cell.** The length of a row's string is its number of cells.

- A printable ASCII character has its glyph on its own code. The unit has no glyph for `#`, `$`, `&`, `<`, `\`,
  `` ` ``, `{`, `}` and `~`.
- A special glyph is on the Unicode character that looks like it, when the Basic Multilingual Plane has one, so that
  a test's output stays readable. The others are in the Private Use Area from U+E000.
- A glyph of two cells is drawn as one picture of 14 columns in the table and has two characters, one for each half.
- A character without a glyph shows as a frame.

The special glyphs of the cells (a test holds this table against `font/matrix.glyphs`):

| Name | Character | What it is |
|---|---|---|
| `page-bar` | U+E000 | The page bar, in the upper part of its cell; the stylesheet puts the cell on dot row 36 |
| `degree` | U+00B0 `°` | The degree sign |
| `plus-minus` | U+00B1 `±` | SET 7 and SET 9 |
| `copyright` | U+00A9 `©` | The power-on page |
| `arrow-left`, `arrow-up`, `arrow-right`, `arrow-down` | U+2190 to U+2193 `←↑→↓` | The relative bearing on the nearest SUA page, and the map orientation |
| `direct-to` | U+0110 `Đ` | The left cell of the Direct-To symbol; `active-arrow` is its right cell |
| `active-arrow` | U+25B6 `▶` | The arrow before the active waypoint |
| `leg-from`, `leg-bar`, `leg-to` | U+250C `┌`, U+2502 `│`, U+2514 `└` | The active leg on FPL 0 |
| `large-0` to `large-9` | U+FF10 to U+FF19 `０` to `９` | The distance in the status column |
| `ent-prompt` | U+E010, U+E011 | The prompt to press ENT in the status column |
| `ent-prompt-middle` | U+E012, U+E013 | The same letters two rows higher |
| `message-prompt` | U+E014, U+E015 | The large M that announces a message |
| `label-dtk` | U+E016, U+E017 | The desired track on the NAV 4 page |
| `label-arc` | U+E018, U+E019 | Before the radial of a DME arc |
| `label-degree-dt`, `label-degree-tk` | U+E01A to U+E01D | Use not known |
| `small-t` | U+1D1B `ᴛ` | Between the numbers of a runway with true headings |
| `small-h`, `small-k`, `small-m`, `small-n` | U+029C `ʜ`, U+1D0B `ᴋ`, U+1D0D `ᴍ`, U+0274 `ɴ` | Use not known |
| `t-dot`, `r-dot` | U+E020, U+E021 | Use not known |
| `short-dash` | U+2013 `–` | Use not known |
| `cdi-dot` | U+2022 `•` | A dot of the course deviation scale |
| `cdi-needle` | U+2503 `┃` | The deviation bar |
| `cdi-to`, `cdi-from` | U+25B2 `▲`, U+25BC `▼` | The TO and the FROM triangle |
| `cdi-needle-to`, `cdi-needle-from` | U+E030, U+E031 | The deviation bar with its triangle |
| `aircraft` | U+2708 `✈` | The aircraft symbol |
| `full-cell` | U+2588 `█` | Every dot of the cell |
| `block` | U+25AE `▮` | Every dot of a glyph's five columns and seven rows |
| `box` | U+25AF `▯` | Use not known |
| `checkerboard` | U+2592 `▒` | The guide's figures draw invalid data with it; the real unit shows hyphens |
| `pattern-columns`, `pattern-rows`, `pattern-frames`, `pattern-notches`, `pattern-ladder` | U+E040 to U+E044 | Use not known |

## Changing a glyph

1. Change its picture in the glyph table, and write the evidence that shows the new picture into its header. A
   picture changes only on better evidence than it had.
2. `npm run font:sheet` draws `docs/font-glyphs.svg` again.
3. `npm test`. A glyph the reference photo shows is held dot for dot by `test/unit/font/Glyphs.test.ts`.
4. `npm run build` writes the font files.

A new glyph needs a free code point by the rule above and, when it is special, a row in the table of this page.

## The look

`KLN89B.scss` holds the look in a few variables: the size of a dot, the color of a lit dot, the three layers of the
glow (a rim and two shadows over a slight blur) and the unlit display, a very dark red on which the dot columns show
faintly. The values were tuned against the reference photo in Chromium.

On the borrowed panel of the KLN 90B (860 by 388 pixels) a dot is 5 by 6 pixels and the display 805 by 240 pixels, in
the middle of the panel. Only this size keeps the dots on whole pixels there; it is a little higher than the measured
dot. A panel of the unit's own would take 7 by 8 pixels per dot. The dot size is in `KLN89B.scss`, `src/Screen.ts`
and `tools/font/font.mts`, and a test holds the three together.

**Chromium is not the sim.** How Coherent GT rasterizes dots of four to five pixels and how it draws the filter is
only seen in the sim. If it smears the dots, the fallback is a canvas that draws every dot from the same glyph table
(`dotsOfText` in `tools/font/glyphs.mts` already gives the dots of a text).

## Open

- The glyphs whose evidence is only `guide`, and those whose use is not known.
- The course deviation indicator. The guide's figures put a triangle that is wider than a cell over the scale, and
  their composition does not fit a lattice of 7 dot columns per cell, so where the bar and the triangle lie is not
  known from them.
- The dot column of the page bar for the page types other than SET.
