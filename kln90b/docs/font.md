# The KLN 90B's fonts

![Every glyph with its code point, its name and its evidence](font-glyphs.svg)

The display text is drawn with the font `KLN90B` (`kln90b.ttf`, the cells of the display). **The file is not
committed.** The build writes it from the glyph table `font/matrix.glyphs` (`tools/font/font.mts`, `fontFiles()` and
`writeFonts()`) into the package's `Assets/` folder. The KLN 89 builds its fonts the same way (`kln89/docs/font.md`);
the parser of the tables (`klncore/src/font/GlyphTable.ts`) and the TrueType writer (`klncore/tools/font/truetype.mts`)
are the core's.

The maps' symbols and labels (NAV 5, Super NAV 5, APT 3) have no font since #577: the map plots the pictures of
`font/map.glyphs` pixel by pixel into its grid (`src/controls/Canvas.tsx`, `klncore/src/map/MapGlyphs.ts`). The
bundle imports the table as text (`klncore/tools/glyphsAsText.mjs`, in `rollup.config.mjs` and `vitest.config.mts`),
and it is parsed once when the instrument loads. Until #577 it was the source of a second font, `KLN90BMap`
(`kln90b-map.ttf`). The build does not empty its target folder, so a package folder built before #577 still holds that
file, and its generated `layout.json` lists it: build a release into an empty folder.

## Where the pictures come from

Until #576 the two TTF files were committed binaries without a source. The tables were read from
them once (2026-12-08): every pixel center of every glyph sampled against the outline. So **the evidence of every
glyph is `font`**, "taken from the font of the releases", and no glyph has a photo or a trainer reading behind it.
`test/unit/font/FontReference.test.ts` holds the proof that nothing changed: `fixtures/reference.txt` is how every
code point of the old files rendered, one character per block of 4 by 4 canvas pixels; the cell font built from its
table renders the same, and the map table's pictures are those glyphs as they are. The reference is a record of the
old files, not regenerated; a changed glyph changes it by hand, on evidence. `FontTables.test.ts` holds the advances:
the cell font's as the old file had them, the map table's widths as the old map font's advances.

## The tables

The format is the KLN 89's (`kln89/font/matrix.glyphs` has the long description): a header line with the code point,
the name and the evidence, then the picture, `#` for a lit pixel, and a blank line. The KLN 90B's tables differ in
three ways:

- **A pixel is a square.** An em is 11 pixels in `KLN90B` (2048 / 11 font units), and the stylesheet draws the
  font at 11 pixels times 4 (44px), so that a pixel is 4 screen pixels. A run of lit pixels in a row is one rectangle
  of the outline. The map paints each lit pixel of its pictures as a square of 4 by 4 screen pixels too.
- **A glyph is as wide as its picture, and not always one cell.** Glyphs of 12, 13, 18, 19 and 27 pixels exist
  (among the Latin-1 code points `U+00C6` to `U+00DB`), so the table has no cell width.
- **Two attributes in the header.** `left=<n>` is the number of pixel columns the picture starts left of the glyph's
  origin (the wide deviation glyphs reach two pixels left of it), and `advance=<n>` is the advance where it is not the
  picture's width (the same glyphs advance 9 pixels with a picture of 13; the map's space advances 2.5 pixels with a
  picture of 3). The advance is cut down to whole font units, as the old files had it.

**The rows.** `matrix.glyphs` pictures have 21 rows, not the 13 of a cell: the em is 11 rows (5 to 15, counted from
the top, with the baseline below row 15), and the deviation bar and its scale reach 5 pixels above and 5 below it, over
the rows of the neighboring text lines. The extent was found from the outlines of all glyphs (the most extreme glyph
uses every row, `U+0400` to `U+0427`), so the picture holds each glyph whole. The map's pictures have 7 rows, the
height of a label (`CHAR_HEIGHT_MAP`), and are as wide as the glyph's advance: a letter is 6 columns, the last of them
the blank spacing column, and the space advances 2.5 pixels with a picture of 3. A label lights all 7 rows. A
character the map's table lacks is blank and as wide as most of its glyphs.

The metrics of the cell font stay: 2048 units per em, ascent 2048, descent 0, and as the glyph for a missing character
a solid block 1575 units wide and one em high (advance 1761).

After a change of a glyph run `npm run font:sheet`, which draws `font-glyphs.svg` again; a test fails until it is run.

## Special code points

The font maps the KLN's special glyphs onto spare Latin-1, Greek and Cyrillic code points:

- `›` the active-waypoint arrow (`displays/ActiveArrow`); `d›` is the Direct To symbol
- `°`, `±`, `•`
- `η θ ι` the CDI scale dots (`displays/DeviationBar`)
- `Ш Щ Ъ` the super-NAV deviation bar
- `Æ` the STAR label (`Apt7Page`, `SidStar`)
- `ç` the bars of STA 5
- `Ê Ë Í Ì` the mode glyphs (`SuperNav5Left`)
- `Ó Ô Õ Ö Ø Ù Ð ‹` used in the `SuperNav5*` selectors
- `à á ã â` the fix suffixes IAF, FAF, MAP and MAHP of an approach's waypoints
- The Cyrillic block `U+0400` to `U+042A` holds the tall glyphs, a vertical bar reaching 5 pixels above and below the
  em, some with a wider foot at the base; `font-glyphs.svg` shows them.
- Lowercase `a` to `t` and `w` exist as small glyphs and are used for units and status text (`nm`, `ft`, `fr`, `ent`,
  `msg`, `enr-leg`). Always write display text in uppercase except for these deliberate small letters.

`font-glyphs.svg` shows every glyph with its code point and name; the names are those of the old files' glyph order.
