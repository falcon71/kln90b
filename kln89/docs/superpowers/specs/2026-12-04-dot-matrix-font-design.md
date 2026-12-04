# The KLN 89B's dot matrix font and stylesheet: design

Date: 2026-12-04. Branch: `kln89-dot-matrix-font`, forked from `kln89` and merged back into `kln89` locally once the
maintainer approves. Approved by the maintainer on 2026-12-04 after a prototype picture.

## Intent

The KLN 89B has a dot matrix gas plasma display. Unlike the CRT of the KLN 90B, its glyphs are not connected: every
dot is visible, and every dot glows. The unit gets its font and its stylesheet, so that the screen in the sim looks
like the photo of a real unit (`89 pics/kln89b_dbid.jpg` in the maintainer's reference library, the SET 3 page). The
hello world becomes that very screen, static, so that the maintainer can compare the sim with the photo.

## Goals

- Individual dots that glow like the photo. This matters more than how it is done.
- A font, because a font keeps the screen plain DOM text, as on the KLN 90B.
- The complete glyph set of the unit, each glyph dot exact, with its evidence written beside it.
- The mapping from characters to glyphs is documented, and a picture of every glyph is in the repository.
- The hello world shows the photo's screen: the same text in the same cells and the page bar under SET.

## Non-goals

- Pages, the cursor logic, blinking, brightness, the NAV 4 map, the CDI needle. The font holds their glyphs; nothing
  draws them yet.
- A KLN 89 aircraft panel. The unit stays on the borrowed KLN 90B panel.

## Anti-goals

- Glyphs that are connected strokes with a dot texture laid over them. The dots are the glyph.
- A copy of the Pilot's Guide's embedded fonts in the repository. Their dot patterns are read; the font program is
  never shipped or committed.

## What was measured

- **The grid** (the photo, every lit dot located and fitted to a lattice): the screen is 23 cells × 4 rows, a cell is
  7 dot columns × 9 dot rows, and a normal glyph uses columns 1-5 and rows 1-7 of its cell. That is 161 × 36 dots.
  The divider between the status column and the page is the glyph of cell 6. The page-type bar lies under the text
  rows on dot rows 37 and 38 and is 7 dots wide; under SET it starts at dot column 136. The screen is taken as
  161 × 40 dots.
- **The dot pitch is not square.** A dot row is about 1.13 times as high as a dot column is wide in the photo, and
  1.155 times in the KLN 89 trainer. 8:7 lies between them.
- **Glyph sources, best first:**
    1. A photo of a real unit.
    2. The KLN 89 trainer. It draws every dot as a block of 3 × 3.5 pixels without gaps, so its screen can be read
       dot by dot. Its `A` is the photo's `A`.
    3. The figure fonts embedded in the Pilot's Guide (normal, reverse video, underline, map), in which every dot is
       a contour of its own. They are not exact: against the photo, `L` and `A` differ, and the figures draw the
       invalid distance as a checkerboard where the real unit shows hyphens.

## Approaches

1. **A font whose glyphs are separate dots, and a CSS glow** (chosen). Each lit dot is an ellipse in the glyph
   outline. The text stays DOM text in `<pre>`, the glow is a CSS filter over the screen as on the KLN 90B. The
   prototype matched the photo in Chromium. Open: how Coherent GT rasterizes dots of 4 to 5 pixels; only the sim
   shows it.
2. **A canvas that draws every dot** from the same glyph table. It does not depend on the font rasterizer, but the
   screen stops being text: every page, the cursor and the tests would work on a dot buffer. It is the fallback if
   the sim smears the dots of approach 1, and the glyph table is built so that it can feed it.
3. **A solid pixel font with a dot mask on top.** Rejected: the glow would lie under the mask, round dots need a mask
   image, and the font and the mask must stay aligned to the pixel.

## Design

### The glyph table

`kln89/font/matrix.glyphs` and `kln89/font/map.glyphs` are text files and the only source of the glyphs. A glyph is a
header line with its code points, its name and its evidence (`photo`, `trainer` or `guide`), optional comment lines,
and its cell as nine rows of `#` and `.`. A glyph that is two cells wide is drawn as one picture of 14 columns and has
two code points; the tool cuts it in halves, so that one character is always one cell and string lengths are cell
counts. The glyphs of the map font are as wide as their picture.

Code points: ASCII glyphs are on their ASCII code. A special glyph is on the Unicode character that looks like it
when there is one in the Basic Multilingual Plane (`°`, `±`, the arrows, `Đ` for the left half of the Direct-To
symbol, the fullwidth digits for the large distance digits), so that test output stays readable. The rest is in the
Private Use Area from U+E000.

### The font files

A tool in `kln89/tools/font/` (Node, type stripping, no new dependency) reads the glyph tables and writes TrueType
files during the build, in the same rollup step that copies the resources. No font binary is committed.

- `kln89b.ttf` (family `KLN89B`): the glyphs.
- `kln89b-reverse.ttf` (`KLN89BReverse`): every cell lit except the glyph's dots. Reverse video.
- `kln89b-underline.ttf` (`KLN89BUnderline`): the glyph and the bottom dot row of the cell. The cursor.
- `kln89b-map.ttf` (`KLN89BMap`): the small labels and the symbols of the NAV 4 map.

The variants have the same code points as the normal font, so a CSS class switches a field to reverse or underline
and the text does not change. The files go to `Assets/` of the package.

Geometry: the font has 1080 units per em and a cell is 9 rows × 120 units high, so the font size equals the row
height. A dot is 120 units high and `120 × dot width / dot height` wide, which is 100 units for the borrowed panel.
A lit dot is an ellipse around the center of its lattice place, with a diameter of 0.8 of the pitch. The outline is
plain TrueType: simple glyphs, no hinting, no composite glyphs.

### The stylesheet

`kln89/KLN89B.scss`, compiled by the build like the KLN 90B's. All sizes follow from two variables, the dot width and
the dot height in pixels. On the borrowed panel of 860 × 388 pixels a dot is 5 × 6 pixels, so the screen is
805 × 240 pixels and sits in the middle of the panel, on whole pixels. It is no longer stretched: stretched dots are
ovals, and the look could not be judged. A panel of its own would take 7 × 8 pixels per dot, the measured ratio.

The glow is a filter on the layer that holds the text: a slight blur, a tight orange shadow and a wide red one. The
screen behind it is a very dark red with faint columns at the dot pitch, as the unlit matrix shows in the photo. The
stylesheet names no custom element, because the element name is borrowed (`BorrowedIdentity.ts`); it styles classes
of the unit's own root element.

### The hello world

`KLN89B.tsx` builds the screen: four `<pre>` rows of 23 characters and the page bar, a glyph of its own that is
placed at its dot column. The rows and the bar's column are constants read from the photo. The sunrise that proved
the bundle holds `klncore` moves from the screen to one console line at start-up.

Temporary names: the build writes the stylesheet as `KLN90B.css`, the name the bridge page of an aircraft links, and
the unit's own template file links it too. The empty `KLN90B.css` in `resources/` goes.

### Tests

- The glyph tables are well formed: nine rows, whole cells, no code point twice.
- **The photo's screen, dot for dot:** the hello world's rows, drawn with the glyph table, give exactly the lit dots
  that were located in the photo. The expected dots are a fixture read from the photo, not from the table.
- The font files: a small TrueType reader in the test finds each table with a correct checksum, maps characters to
  glyphs, and counts one contour per lit dot; the reverse and underline variants have the dots of their definition.
- The dot pitch of the stylesheet is the dot pitch of the font tool.
- The instrument builds the screen in the container, links the stylesheet, and prints its console lines.
- The committed glyph sheet is the one the tool draws.

### Documentation

- `kln89/docs/font.md`: the grid, the files, the code point rules, how a glyph is added, and the glyph sheet
  `kln89/docs/font-glyphs.svg`, which the tool draws: every glyph with its character, code point, name and evidence.
- `kln89/CLAUDE.md` and `kln89/README.md`: the screen is researched; the stretched screen becomes the letterboxed one.
- `docs/kln89-trainer-record.md`: a block for the glyph and page bar check of 2026-12-04.

## Calls made without asking

- The letterbox instead of the stretched screen, and 5 × 6 pixels per dot (ratio 1.2 against the measured 1.14) to
  stay on whole pixels.
- Generated font files and a TrueType writer of our own instead of a committed binary or a dependency.
- Look-alike Unicode characters before the Private Use Area.

## Left to the builder

- The exact glow values; they are tuned against the photo in Chromium and then judged in the sim.
- Which glyphs the trainer confirms. A glyph the trainer or a photo shows replaces the guide's.
