# KLN 89 trainer: the dot matrix display, its glyphs and the page bar (2026-12-04)

The report of the agent that read the trainer's display for the KLN 89B's font, as it wrote it. Source: the KLN 89
trainer (`Kln89.exe`, 1997, shows itself as `KLN 89B GPS ORS 02`) in the VM "Windows 98", window maximized. The
trainer draws every dot of the display as a block of about 3 by 3.5 pixels, so a lossless screenshot can be sampled on
the dot lattice; `sample.py` did that. Dot columns and dot rows are **0-indexed**; pixel values are in the crop frame
of `sample.py` (screenshot x - 8, y - 18).

The screenshots (the labels below) and the tools were in the session's scratchpad and are not kept. The glyph patterns
went into `kln89/font/matrix.glyphs`. "Guide" is the figure font embedded in the Pilot's Guide, with its glyph codes.
The agent did not start, stop or reset the VM; it relaunched the trainer once.

## 0. Display geometry found on the way

- The trainer's display is one continuous dot matrix, **161 dot columns x 40 dot rows**. A text cell is 7 x 9 dots,
  cells touch (no gap): cell k covers dot columns 7k to 7k+6, text row r covers dot rows 9r to 9r+8.
- Normal pages use dot rows 0-35 for the four text rows. Dot row 36 stays dark, the **page bar is in dot rows 37-38**,
  dot row 39 stays dark.
- The **NAV 4 map page uses all 40 rows**: its own text (map menu, `Menu?`, range) sits on a text-row grid that is
  shifted **4 dot rows down** (rows 4-12, 13-21, 22-30, 31-39), so the range field's cursor underline is in dot row 39.
- A normal glyph is 5 x 7 dots in cell columns 1-5, cell rows 1-7. Cell row 8 is the cursor underline row.
- Pixel pitch: 3.048 px per dot column (dot column c starts at crop x = 4.67 + 3.048*c), 3.44 px per dot row (text
  row pitch 31 px; dot rows 36/37/38/39 are crop y 131-134 / 135-137 / 138-141 / 142-144).
- **Trainer artifact:** the rightmost dot column (160) is hidden under the window's white frame. A cursor underline
  or a glyph in cell 22 loses its last dot (patterns named `...+cursor-clipped`). Not a property of the unit.

## 1. Page bar

The bar is **7 dots wide and 2 dot rows high (dot rows 37-38, crop y 135-141)**. It starts at dot column
**1 + 15*n** (n = 0 for APT ... 10 for OTH), so the bars are 15 dots apart and do not sit on the cell grid.

| Page type | First dot column | Dot columns | Crop pixels x | Cell / dot column in cell | Screenshot |
|---|---|---|---|---|---|
| APT | 1 | 1-7 | 7-28 | cell 0, col 1 | `APT-bar` |
| VOR | 16 | 16-22 | 53-74 | cell 2, col 2 | `VOR-bar` |
| NDB | 31 | 31-37 | 99-119 | cell 4, col 3 | `NDB-bar` |
| INT | 46 | 46-52 | 145-165 | cell 6, col 4 | `INT-bar` |
| USR | 61 | 61-67 | 190-211 | cell 8, col 5 | `USR-bar` |
| ACT | 76 | 76-82 | 236-257 | cell 10, col 6 | `ACT-bar` |
| NAV | 91 | 91-97 | 282-302 | cell 13, col 0 | `first-page`, `NAV1` |
| FPL | 106 | 106-112 | 328-348 | cell 15, col 1 | `FPL-bar` |
| CAL | 121 | 121-127 | 373-394 | cell 17, col 2 | `CAL-bar` |
| SET | 136 | 136-142 | 419-440 | cell 19, col 3 | `SET-bar` |
| OTH | 151 | 151-157 | 465-485 | cell 21, col 4 | `OTH-bar` |

(The 21/22 px widths are rounding of 7 x 3.048 px.) Every page number of a type shows the same bar (checked APT 1-8,
VOR 1-2, NDB 1-2, INT 1-2, USR 1-3, ACT 1-2, NAV 1-3, FPL 0-5, CAL 1-8, SET 1-11, OTH 1-12). The cursor (`*CRSR*`)
does not change the bar.

**Pages with no bar:**
- all startup pages: power-on animation and power-on text page, take-home WARNING, self test, initialization, data
  base page, fuel on board page;
- the **Direct-To page** (`DTO-page`), **ALT 1** and **ALT 2** (`ALT1`, `ALT2`), the **NRST menu** (`NRST-menu`);
- nearest **FSS** and **CTR** pages (page ids `FSS+1`, `CTR`; `NRST-fss`, `NRST-ctr`);
- **NAV 4** (the map covers the bar rows; `NAV4`);
- the MSG page when it says `No Message` (`MSG-page`).

**Pages with a bar that may surprise:**
- A nearest airport page reached through NRST shows the APT bar (`NRST-apt`).
- The **MSG page with a real message keeps the bar of the page underneath** (NAV bar under a message opened from
  NAV 1 in `MSG-adj`, VOR bar under one opened from VOR 1 in `dto2-msg`). With `No Message` the bar is gone. This may
  be the trainer not erasing the bar rows; I could not tell which.

## 2. Trainer glyphs that differ from the guide's figure font

Everything else that was seen (list in section 5) is an exact match of the guide glyph.

```
W (1 dot)            A (crossbar)         L (5 wide)           w (1 dot)
trainer    guide     trainer    guide     trainer    guide     trainer    guide
.......    .......   .......    .......   .......    .......   .......    .......
.#...#.    .#...#.   ..###..    ..###..   .#.....    ..#....   .......    .......
.#...#.    .#...#.   .#...#.    .#...#.   .#.....    ..#....   .......    .......
.#...#.    .#...#.   .#...#.    .#...#.   .#.....    ..#....   .#...#.    .#...#.
.#.#.#.    .#...#.   .#####.    .#...#.   .#.....    ..#....   .#...#.    .#...#.
.#.#.#.    .#.#.#.   .#...#.    .#####.   .#.....    ..#....   .#...#.    .#.#.#.
.#.#.#.    .#.#.#.   .#...#.    .#...#.   .#.....    ..#....   .#.#.#.    .#.#.#.
..#.#..    ..#.#..   .#...#.    .#...#.   .#####.    ..####.   ..#.#..    ..#.#..
.......    .......   .......    .......   .......    .......   .......    .......

2                    5                    6                    7                    9
trainer    guide     trainer    guide     trainer    guide     trainer    guide     trainer    guide
.......    .......   .......    .......   .......    .......   .......    .......   .......    .......
..###..    ..###..   .#####.    .#####.   ...##..    ..###..   .#####.    .#####.   ..###..    ..###..
.#...#.    .#...#.   .#.....    .#.....   ..#....    .#...#.   .....#.    .....#.   .#...#.    .#...#.
.....#.    .....#.   .####..    .#.....   .#.....    .#.....   ....#..    .....#.   .#...#.    .#...#.
....#..    ..###..   .....#.    ..###..   .####..    .####..   ...#...    ....#..   ..####.    ..####.
...#...    .#.....   .....#.    .....#.   .#...#.    .#...#.   ..#....    ...#...   .....#.    .....#.
..#....    .#.....   .#...#.    .#...#.   .#...#.    .#...#.   ..#....    ..#....   ....#..    .#...#.
.#####.    .#####.   ..###..    ..###..   ..###..    ..###..   ..#....    ..#....   ..##...    ..###..
.......    .......   .......    .......   .......    .......   .......    .......   .......    .......

[  (4 wide)          ]  (4 wide)          arrow-right          large 3              large 4
trainer    guide     trainer    guide     trainer    guide     trainer    guide     trainer    guide
.......    .......   .......    .......   .......    .......   #####..    #####..   ...##..    ...##..
.####..    ..###..   .####..    ..###..   .......    .......   ######.    ######.   ..###..    ..###..
.#.....    ..#....   ....#..    ....#..   ...#...    ...#...   ....##.    ....##.   .#.##..    .####..
.#.....    ..#....   ....#..    ....#..   ...##..    ....#..   .#####.    ######.   #..##..    ##.##..
.#.....    ..#....   ....#..    ....#..   ######.    ######.   .####..    #####..   ######.    ######.
.#.....    ..#....   ....#..    ....#..   ...##..    ....#..   ....##.    ....##.   ######.    ######.
.#.....    ..#....   ....#..    ....#..   ...#...    ...#...   ######.    ######.   ...##..    ...##..
.####..    ..###..   .####..    ..###..   .......    .......   #####..    #####..   ...##..    ...##..
.......    .......   .......    .......   .......    .......   .......    .......   .......    .......
```

- Digits `0 1 3 4 8` match the guide; `2 5 6 7 9` are the classic 5x7 shapes in the trainer. The trainer shows the
  same digit shapes everywhere (status column, pages, ident fields, map range).
- The **message prompt `M`**: the trainer draws it in **inverse video** (a lit 14 x 9 block over cells 0-1 of text
  row 2, dark `M` 10 dots wide in block columns 2-11, rows 1-7). The guide's two-cell `M` (code 123) is the same shape
  one column further left (columns 1-10) and not inverse. Shots `fly2_56`, `dto2-ent`.
- The **`Ent` prompt** is an exact match of guide codes 131+132 (the variant in cell rows 2-6). Guide code 35 (the
  same picture one dot row lower) never showed.
- The **Direct-To symbol**: left half = guide code 182, exact. Right half = the trainer's own `arrow-right` glyph (the
  same pattern as the arrow before the active waypoint), not guide code 198.
- CDI: the trainer does not build the CDI from the guide's cell glyphs (183-188, 210-213); see section 6.

## 3. Special glyphs named in `inventory.json`

```
big-0      big-1      big-2      big-3      big-4      big-5      big-6      big-7      big-8      big-9
.####..    ..##...    .####..    #####..    ...##..    ######.    ..###..    ######.    .####..    .####..
######.    .###...    ######.    ######.    ..###..    ######.    .####..    ######.    ######.    ######.
##..##.    .###...    ##..##.    ....##.    .#.##..    ##.....    ##.....    ....##.    ##..##.    ##..##.
##..##.    ..##...    ....##.    .#####.    #..##..    #####..    #####..    ...##..    ######.    ######.
##..##.    ..##...    ...##..    .####..    ######.    ######.    ######.    ..##...    .####..    .#####.
##..##.    ..##...    .###...    ....##.    ######.    ....##.    ##..##.    .##....    ##..##.    ....##.
######.    .####..    ######.    ######.    ...##..    ######.    ######.    .##....    ######.    .####..
.####..    .####..    ######.    #####..    ...##..    #####..    .####..    .##....    .####..    .###...
.......    .......    .......    .......    .......    .......    .......    .......    .......    .......

ent-prompt .L   .R     msg-prompt .L  .R (inverse removed)    direct-to.L  arrow-right  bracket-from  bracket-to
.......    .......     .......    .......                     .......      .......      .......       .#.....
.......    .......     ..###..    ..###..                     .####..      .......      .......       .#.....
.###...    .......     ..####.    .####..                     .#...#.      ...#...      .......       .#.#...
.#...#.    .#.###.     ..##.##    ##.##..                     .#...#.      ...##..      .......       .#.##..
.##..##    .#..#..     ..##..#    #..##..                     #######      ######.      .#####.       .#####.
.#...#.    ##..#..     ..##...    ...##..                     .#...#.      ...##..      .#.....       ...##..
.###.#.    .#..#..     ..##...    ...##..                     .#...#.      ...#...      .#.....       ...#...
.......    .......     ..##...    ...##..                     .####..      .......      .#.....       .......
.......    .......     .......    .......                     .......      .......      .#.....       .......

plus-minus degree     copyright  cdi-dot-left  cdi-dot-right  cdi-triangle-up-c15 (middle cell of the triangle)
.......    .......    .......    .......       .......        .......
...#...    ...#...    ..##...    .......       .......        .......
...#...    ..#.#..    .#..#..    .......       .......        ..##...
.#####.    ...#...    #.##.#.    ..#....       ...#...        .####..
...#...    .......    #.#..#.    .###...       ..###..        ######.
...#...    .......    #.#..#.    ..#....       ...#...        #######
.......    .......    #.##.#.    .......       .......        #######
.#####.    .......    .#..#..    .......       .......        .......
.......    .......    ..##...    .......       .......        .......
```

| Name | What | Where to see it |
|---|---|---|
| `big-0` ... `big-9` | large distance digits, 6 x 8 dots in cell columns 0-5, rows 0-7; 0 1 2 5 6 7 8 9 = guide 144-153 exact, 3 and 4 differ by 2 dots | `first-page` (3, 0), `fly1_00` to `fly1_30` (all ten), any `fly*` frame |
| `ent-prompt.L/.R` | `Ent` prompt, text row 2, cells 0-1, flashes | `DTO-page_b`, `SET1-gs999`, `NRST-menu` |
| `msg-prompt-inverse.L/.R` | `M` prompt, same place, inverse video, flashes | `fly2_56`, `dto2-ent` |
| `arrow-right` | arrow before the active waypoint (NAV 1 header, ACT page before the number, waypoint page directly before the ident), flashes for the waypoint alert | `first-page`, `ACT-bar`, `st2-first` |
| `direct-to.L` (+ `arrow-right`) | Direct-To symbol on NAV 1 line 1 (cells 14-15) | `dto2-ent` |
| `leg-bracket-from`, `leg-bracket-to` | FPL 0 active leg bracket (guide 178, 179 exact), cell 7 | `FPL-bar`, `dto2-fpl0` |
| `plus-minus` | plus-minus sign (guide 177 exact) | `SET7-enabled`, `SET9-on` |
| `degree` | degree sign (guide 161 exact) | `selftest`, any page |
| `copyright` | copyright sign (guide 169 exact) | `poweron-pg_19` |
| `[`, `]` | remark brackets | `APT7`, `USR3` |
| `cdi-dot-left`, `cdi-dot-right` | scale dot (3 x 3 plus) left / right of the CDI center | `selftest`, `first-page` |
| `cdi-triangle-up-c15`, `cdi-nav1-*`, `cdi-selftest-*` | CDI cells with triangle and needle (cuts of a graphic, see section 6) | named shots |
| `0+cursor-clipped`, `m+cursor-clipped`, `space+cursor-clipped` | cell 22 with a cursor underline cut by the window frame (trainer artifact) | `ALT2`, `NAV1-scale_b`, `NAV1-crsr-on` |

Other things seen that are plain characters: `*CRSR*` (six normal glyphs, `*` = guide 42), the divider (`|`, guide
124, in cell 6 on every text row, dot column 45, continuous over dot rows 0-35), the cyclic marker `>` (guide 62),
`_` blanks of an empty ident (`CAL1`, `FPL2`), the double quote (baro), the apostrophe (minutes/feet), `@` (OTH 3),
`(` `)` (APT 3).

**Status column formats seen:** `30.3nm` (two large digits, a normal `.` glyph, a large digit, normal `nm`), ` 9.3nm`
below 10 NM (cell 0 blank). A distance of 100 NM or more never occurred, so the three-digit form is not captured.

**Scratchpad message** `No Nrst` (`NRST-sua-ent`): inverse video, a lit block over cells 0-5 of text rows 2 and 3
(dot columns 0-41, dot rows 18-35), text dark, two lines `  No  ` / ` Nrst `.

## 4. Cursor and inverse video

- **Underline:** cell row 8 (the ninth dot row of the text row), all 7 dot columns of every cell of the field, so it
  runs unbroken across the field (`takehome-warning-2`, `ALT1`, `SET4-crsr`).
- **Flashing:** period about **1.1 s: about 0.85 s on, about 0.25 s off** (bursts `burst-alt1-cursor`, 110 ms steps,
  and `burst-set1-pending`, 120 ms steps). The `Ent` prompt, the `M` prompt and the waypoint-alert arrow flash on the
  same clock (`fly2_*`, 400 ms steps: two frames on, one off).
- **Normal cursor field** (ALT 1 baro, SET 7, NRST menu, NAV 1 line 2, ident autofill): in the off phase **only the
  characters go dark, the underline stays lit** (`ALT1_b`, `SET7-enabled`, `NRST-menu_b`, `NAV1-fly_b`).
- **Full-screen startup pages** (WARNING `Ok?`, data base `Acknowledge?`, fuel `Ok?`): in the off phase the
  **underline goes dark too** (`takehome-warning-2_b`, `database-page_b`, `fob-page_b`).
- **Inverse video = pending entry or the character being edited.** A cell in inverse is fully lit (7 x 9) with the
  glyph dark. In the off phase the whole block is dark.
  - Direct-To page as opened: the whole 5-cell ident field inverse (`DTO-page_b`), with the `Ent` prompt.
  - Ident entry (Direct-To): the character under the cursor is inverse, the other four cells of the field are
    underlined (`DTO-J_b`, `DTO-JQ`, `DTO-JQZYX_b`). Off phase: inverse cell dark, characters dark, underlines lit
    (`DTO-JQZ_b`).
  - SET 1 groundspeed while changed and not yet entered: three cells inverse, `Ent` prompt (`SET1-gs999`).
- **NAV 1, cursor on line 2:** the underline runs from cell 8 to the right edge (15 cells), the `>` in cell 7 is not
  underlined. The CDI needle punches a 2-dot hole in the underline (`NAV1-crsr-on`).
- **Page id:** `*CRSR*` replaces the page id while the cursor is on. Exception NAV 4: row 4 keeps its cyclic field.
- **NAV 4 range field:** underline in dot row 39, 28 dots wide (dot columns 49-76) (`NAV1-crsr_b`, a mislabeled NAV 4
  shot). `Menu?` gets an underline in dot row 30 (`NAV4-menu-cursor`).
- SET 4's `DISABLED` did not show an off phase in two shots 400 ms apart; I did not burst it.

## 5. Seen and never seen

**Seen, exact guide match:** `B C D E F G H I J K M N O P Q R S T U V X Y Z`, `0 1 3 4 8`,
`a b c d e f g h i k l m n o p q r s t u v x y z`, space, double quote, apostrophe, `( ) * + , - . / : > ? @ _ |`, and
guide codes 131, 132 (Ent), 144-146, 149-153 (large 0 1 2 5 6 7 8 9), 161 (degree), 169 (copyright), 177
(plus-minus), 178, 179 (leg bracket), 182 (Direct-To left half), 187 (CDI scale dot, right half).

**Seen, different from the guide:** `A L W w 2 5 6 7 9 [ ]`, large 3, large 4, arrow-right, the `M` prompt.

**Never seen on the trainer:**
- lowercase **`j`** (the only letter missing; the turn message came up as `GPS Course is 248` + degree sign, not the
  `Adj` text);
- punctuation: exclamation mark, number sign, dollar, percent, ampersand, semicolon, less-than, equals, backslash,
  caret, grave accent, closing brace, tilde;
- guide codes 35 (low `Ent` variant), 127-129, 130 (arrow up; an up arrow exists only in the map menu's north-up
  item, off the normal cell grid, see section 6), 133 (arrow left), 135 (arrow down), 136-142, 163-168, 171, 172,
  174, 175, 176 (leg bracket middle piece: the active leg was always on adjacent rows), 181, 183-186, 188, 198
  (Direct-To right half), 209-213;
- arrows of the nearest SUA page: the demo data base has no SUA (`No Nrst`), so that page cannot be shown;
- a true-heading runway separator (no such airport looked at; APT 4 of KPBH shows `01 /19`);
- the `FLAG` overlay of the CDI, a three-digit large distance.

## 6. Graphics (screenshots for your own analysis)

All of these are **on the dot grid**; `python dots.py shots\<label>.png [c0 c1 [r0 r1]]` prints any region as dots.

### CDI

| Screenshot | Content |
|---|---|
| `selftest` | self-test CDI on text row 0: FROM triangle, needle half scale right |
| `first-page`, `NAV1`, `NAV1-cdi-5` | NAV 1, TO, scale 5.0, XTK `Fly R 0.29nm` (needle 2 dots right of center) |
| `NAV1-fly`, `NAV1-scale_b` | the two other forms of line 2 (`Fly R 0.29nm`, `CDI Scale:5.0nm`) with the cursor |
| `NAV1-cdi-1_0` | same position, scale 1.0: needle 10 dots right |
| `NAV1-cdi-0_3` | same position, scale 0.3: needle 34 dots right, on the fifth scale dot |
| `NAV1-from`, `final-nav1` | FROM triangle (past the last waypoint), needle 3 dots right |
| `fly3_00` to `fly3_59` | needle sweeping left to right through the whole scale (0.5 s steps) |
| `fly5_10` | needle pegged right |
| `dto2-ent` | NAV 1 during Direct-To |

Geometry, NAV 1 (text row 1 = dot rows 9-17):
- **Scale dots:** a 3 x 3 plus (center and its four neighbors) in dot rows 12-14. Centers at dot columns
  72, 79, 86, 93, 100 (left) and 115, 122, 129, 136, 143 (right): 7 dots apart, the two inner ones 15 apart.
  **Center of the scale = between dot columns 107 and 108.**
- **TO triangle:** dot rows 11-15, widths 2, 4, 6, 8, 10: columns 107-108, 106-109, 105-110, 104-111, 103-112.
  **FROM triangle:** the same rows upside down (10 wide in row 11, 2 wide in row 15).
- **Needle:** 2 dots wide, all 9 dot rows of the text row (9-17). Offset from the center in dots =
  round(35 x XTK / full-scale distance): 0.29 NM gave +2 at 5.0, +10 at 1.0, +34 at 0.3. A centered needle would be
  columns 107-108. **Pegged:** columns 145-146 on the right (offset +38), which touches the fifth dot's right arm.
- **Needle against triangle:** the triangle is drawn over the needle with a one-dot dark outline: where the needle
  passes next to the triangle's slope, the dot directly beside the triangle is dark (rows 11-12 in `first-page`:
  `..##.#.` and `.####..`). Inside the triangle the needle is not visible. Needle and scale dot are simply merged
  (OR). Needle over a cursor underline inverts the underline (2-dot hole).
- **Self test page** (text row 0 = dot rows 0-8): scale dot centers 79, 86, 93, 100, 107 and 122, 129, 136, 143, 150
  in dot rows 3-5 (center between 114 and 115). FROM triangle rows 2-6: columns 110-119, 111-118, 112-117, 113-116,
  114-115. Needle columns 132-133, rows 0-8 (offset +18 = half scale right).

### NAV 4 map

| Screenshot | Content |
|---|---|
| `NAV4` | map, GS 0, AUTO range shown as `60`, plan BAE-OSH-FAH-C29 with labels `OSH`, `FAH` |
| `NAV1-crsr`, `NAV1-crsr_b` | (mislabeled, these two are NAV 4) cursor on: `Menu?` and underlined `AUTO` |
| `NAV4-flying`, `NAV4-crsr2`, `NAV4-range-next`, `NAV4-range-auto` | map in flight, range `30`, cursor on the range |
| `NAV4-menu-cursor`, `NAV4-menu-open`, `NAV4-menu-open-b` | cursor on `Menu?` (with `Ent` prompt), the opened menu `SUA:off / VOR:off / APT:off / N` + up arrow |
| `NAV4-menu-vor-apt-on`, `NAV4-map-vor-apt`, `NAV4-map-vor-apt-b`, `NAV4-menu-reopen` | VOR and APT on: airport and VOR symbols, many small labels (they overlap and look garbled where they collide) |
| `NAV4-menu-restored`, `NAV4-map-restored` | back to off |

What I read from the dot dumps (check against the PNGs):
- No page bar, no page id; text row 4 of the status column is the cyclic field (`>  0kt`). The divider stays.
- Map text uses the normal 5 x 7 font on the grid shifted 4 dot rows down: range digits in dot rows 32-38 from dot
  column 50 (cell 7), `Menu?` in dot rows 23-29, menu lines in rows 5-11, 14-20, 23-29, 32-38.
- North-up item of the menu: `N` in dot columns 50-54, the up arrow in columns 56-60 (tip at 58), rows 32-38: the
  arrow sits one column left of where a normal glyph of cell 8 would be.
- Flight plan waypoint: filled 3 x 3 square. Aircraft (north up): 5 x 5 diamond (1, 3, 5, 3, 1 dots). Airport:
  3 x 3 plus. VOR: hollow 3 x 3 box. Legs: 1-dot lines.
- Waypoint labels: a small font 5 dots high, letters 3 or 4 dots wide, 1-dot spacing (`OSH`, `FAH`, `C29`, `BAE`,
  `KUES`, `KMKE`, `KMWC`).

### Power-on (one relaunch)

| Screenshot | Content |
|---|---|
| `poweron_01` to `poweron_18` | unmaximized window (screen frame at +180/+180 px): a lit block grows from the center, splits into two curtains that move outward and uncover `BENDIX/KING` / `KLN 89B` / `GPS` and an aircraft picture (about 5 s) |
| `poweron-pg_14` to `poweron-pg_35` | the same frames shifted to the maximized position so `sample.py` reads them; from frame 19 the text page: `KLN 89B   GPS    ORS 02` / ` Self-Test in Progress` / copyright sign + `1996 AlliedSignal` / `Avionics, Inc.` |
| `tile_poweron.png` (tools folder) | ten frames of the animation side by side |

`Self-Test in Progress` (line 2) flashes on that page (frames 22, 29, 33 show it dark). The page was still up 10.5 s
after the launch; the take-home WARNING followed. Self test and the other startup pages: `selftest`, `init-page`,
`database-page`, `fob-page` (first pass) and `st2-*` (after the relaunch).

## 7. State of the trainer when I left

- Running, window maximized, **NAV 1**, cursor off, Leg mode, no message pending, inner knob pushed (never pulled).
- **One relaunch** (close, double-click `Kln89` in the `kln89sim` Explorer window, maximize, ENT through the
  startup pages). The Explorer window is still open behind the trainer.
- **FPL 0 unchanged:** BAE, OSH, FAH, C29. Active leg is now FAH -> C29 (it was OSH -> FAH). No flight plan or user
  waypoint was created, changed or deleted. No remark was written.
- **Position moved:** N 42 56.92 W 89 55.09, about 20 NM from C29, GS 0, heading 249 (at the start:
  N 43 58.46 W 88 29.21 near OSH, heading 119). I flew the take-home aircraft at GS 999 along the plan to collect
  the large digits and stopped it past C29; I did not put it back.
- Changed and restored: SET 4 turn anticipation (ENABLED for the flight, back to **DISABLED** as found), SET 7 SUA
  alert and SET 9 altitude alert (looked at ON, back to DISABLED / OFF), NAV 1 CDI scale (1.0, 0.3, back to 5.0),
  NAV 4 map menu (VOR and APT on, back to off; range AUTO).
- A Direct-To C29 was made after the relaunch and cancelled again (D->, CLR, ENT).
- Page groups after the relaunch: FPL on FPL 0, the others where the unit put them.

## 8. Notes on the tools and the inventory

- Added in the tools folder: `multi.ps1` (several steps per call, compact read through `read.py`), `burst.ps1` /
  `burst.py` (screenshot bursts), `snap.ps1` (screenshot only), `dump.py` (raw cells of a row), `dots.py` (whole
  display as one dot grid, 161 x 40), `names.py`, `nameguide.py`, `seen.py`, `diffs.py`, `tile.py`.
- `inventory.json`: the unnamed patterns that are not guide glyphs all come from graphics (NAV 4 map cells, CDI
  needle positions in the `fly*` bursts; labels starting `NAV4`, `NAV1-crsr`, `NAV1-fly`, `NAV1-scale`, `fly`). They
  are cuts of graphics, not glyphs. Names with `+cursor` or `-clipped` are artifacts as described above.
- A name belongs to a pattern, not to a place: the Direct-To symbol's right half is the pattern `arrow-right`.
- Two junk patterns from a burst of the Explorer window were removed from the inventory again.
- Trainer time used: roughly 110 minutes, over the 90-minute budget (the flight and the map took longer than planned).