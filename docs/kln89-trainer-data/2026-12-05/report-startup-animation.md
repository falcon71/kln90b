# KLN 89 trainer: the power-up animation, read dot by dot (2026-12-04)

The report of the agent that recorded the KLN 89 trainer's start-up animation, lightly edited. Five recorded launches
(L1-L5) of `C:\kln89sim\Kln89.exe` in the VM "Windows 98". Nothing was pressed during a recording. The pictures of the
frames are kept in [startup/](startup/); the recordings and the tools were in the session's scratchpad and are not kept.
The agent did not start, stop or reset the VM.

## Method (measured)

- Recorder: VirtualBox COM `TakeScreenShotToArray` in raw BGRA (format 0x41524742, 1920x1200) in a compiled C# loop,
  cropped to x 0-1099, y 0-559, QPC time before and after every shot. A frame is stored only when it differs from the one before.
- **Frame interval: mean 24.9-26.7 ms, median 24.3-25.4 ms, 95 % under 33 ms, worst 48 ms** (about 40 frames/s). One shot takes about
  24 ms, so a time is known to about one frame interval. Times below are the middle of the first shot that shows the state.
- Every animation state lasts 190 ms or longer, so no state can have been missed: 7 or more shots saw each one. No reconstruction over
  several launches was needed.
- The unmaximized window scales nothing: the WARNING page matched the maximized one pixel for pixel at an offset of exactly (180,180) in
  launch 1; each launch then opens 22 px further right and down. The bezel bitmap is found by its gray/white border.
- Decoder: every dot is a pixel rectangle; a frame is accepted only if every rectangle is uniformly lit or unlit and no lit
  pixel lies outside the rectangles. All frames passed, except one torn capture (L3, taken in the middle of a redraw), which was skipped.
- Colors: only two in the display, black and (255,64,0). **No brightness levels.**

### Dot grid of the trainer (measured)

- Inner display area of the bezel bitmap: px x 4..491, y 4..145 (relative to the corner of the bitmap; maximized that corner is 8,18).
- Columns: pitch 64/21 px (3 px, every 20th column 4 px). Column c starts at px `4+3c+floor((c+18)/20)`.
  **160 columns are visible (0..159). Column 160, the last of cell 22, is clipped by the bezel also when unmaximized**: the inner width
  is 488 px = 160 columns. It is the last one that is hidden, not the first: cell 0 shows all its seven columns.
- Rows: **40 dot rows**. Rows 0-35 are the four text rows of 9 dot rows, with no spare row between them (px y 7..130, 31 px per text
  row); rows 36-39 are the zone below (px y 131..144). The page bar (checked on APT 5 after the startup) is 7 dots wide and 2 dots high
  in rows 37-38; rows 36 and 39 stay dark. 3 px above row 0 and 1 px below row 39 are margin.

## 1. The sequence (measured, identical in all five launches)

The sequence of distinct frames was the same in all five launches, dot for dot: `startup/frame-000.txt` to `startup/frame-019.txt`.
The animation moves in **whole cells (7 dot columns) per step**, and its blocks light **all 36 rows of the text area** (rows 0-35, the
spaces between the text lines included) and **never the zone below** (rows 36-39 stay dark through the whole startup).

| frame | lit dot columns (rows 0-35) | in cells | uncovered between the bars |
|---|---|---|---|
| 000 | none | | window is there, display dark |
| 001 | 77-83 | cell 11 (the middle cell) | |
| 002 | 70-90 | cells 10-12 | |
| 003 | 63-97 | cells 9-13 | |
| 004 | 56-76 and 84-104 | 8-10 and 12-14 | cell 11 |
| 005 | 49-69 and 91-111 | 7-9 and 13-15 | cells 10-12 |
| 006 | 42-62 and 98-118 | 6-8 and 14-16 | cells 9-13 |
| 007 | 35-55 and 105-125 | 5-7 and 15-17 | cells 8-14 |
| 008 | 28-48 and 112-132 | 4-6 and 16-18 | cells 7-15 |
| 009 | 21-41 and 119-139 | 3-5 and 17-19 | cells 6-16 |
| 010 | 14-34 and 126-146 | 2-4 and 18-20 | cells 5-17 |
| 011 | 7-27 and 133-153 | 1-3 and 19-21 | cells 4-18 |
| 012 | 0-20 and 140-159 (160 hidden) | 0-2 and 20-22 | cells 3-19: the whole logo |
| 013 | 0-13 and 147-159 (160 hidden) | 0-1 and 21-22 | |
| 014 | 0-6 and 154-159 (160 hidden) | 0 and 22 | |
| 015 | none: the logo alone | | |
| 016 | text power-on page, line 2 blank | | |
| 017 | text power-on page, complete | | |
| 018 / 019 | take-home WARNING page with / without the flashing `Ok?` | | |

**Rule (inferred from the 15 states, fits all of them):** two bars, each 3 cells wide, start on top of each other on the middle cell and
travel outward one cell per step. At step n (n = 1..14) the left bar is cells `12-n .. 14-n`, the right bar cells `8+n .. 10+n`; the left
bar is cut off right of cell 11 and at the left screen edge, the right bar left of cell 11 and at the right edge. So the block grows 1, 3,
5 cells wide, splits into two 3-cell bars at step 4, the bars shrink to 2 cells and 1 cell at the edges (steps 13, 14) and are gone at
step 15. What the bars leave behind is the logo page; nothing but the bars and the logo is ever lit. Certainty of the rule for the
trainer: high (five identical launches, every state seen in many shots).

**Corrections to the description from the videos:** in the trainer the first state is a whole cell (7 columns), not a thin line; the
movement is in cell steps, 15 steps in all; and **the trainer does not hold the logo**: the logo alone shows for only about 0.2 s (one
step) before the text page replaces it. The 12 s of the real unit are not in the trainer. Whether the real unit also moves in whole
cells cannot be told from the trainer; the trainer is a PC program that may simplify.

## 2. Timing (measured)

Zero is the first shot with a lit dot. Values are ms; five launches.

| event | L1 | L2 | L3 | L4 | L5 | mean | min..max | mean after the first click |
|---|---|---|---|---|---|---|---|---|
| window appears, display dark (000) | -207 | -201 | -220 | -189 | -219 | -207 | -220..-189 | 253 |
| 001 first lit dots | 0 | 0 | 0 | 0 | 0 | 0 | | 460 (442..477) |
| 002 | 417 | 416 | 406 | 406 | 387 | 406 | 387..417 | 866 |
| 003 | 818 | 837 | 805 | 846 | 805 | 822 | 805..846 | 1282 |
| 004 split, first letters | 1040 | 1057 | 1003 | 1041 | 1025 | 1033 | 1003..1057 | 1493 |
| 005 | 1439 | 1455 | 1424 | 1447 | 1422 | 1437 | 1422..1455 | 1897 |
| 006 | 1838 | 1874 | 1829 | 1872 | 1842 | 1851 | 1829..1874 | 2311 |
| 007 | 2073 | 2081 | 2041 | 2056 | 2034 | 2057 | 2034..2081 | 2517 |
| 008 | 2456 | 2493 | 2446 | 2469 | 2455 | 2464 | 2446..2493 | 2924 |
| 009 | 2882 | 2890 | 2865 | 2874 | 2870 | 2876 | 2865..2890 | 3336 |
| 010 | 3490 | 3501 | 3483 | 3506 | 3489 | 3494 | 3483..3506 | 3954 |
| 011 | 3706 | 3701 | 3677 | 3694 | 3683 | 3692 | 3677..3706 | 4152 |
| 012 bars at the edges, logo complete | 4112 | 4124 | 4087 | 4106 | 4092 | 4104 | 4087..4124 | 4564 |
| 013 bars 2 cells | 4518 | 4541 | 4496 | 4518 | 4511 | 4517 | 4496..4541 | 4977 |
| 014 bars 1 cell | 4927 | 4939 | 4927 | 4936 | 4922 | 4930 | 4922..4939 | 5390 |
| 015 logo alone | 5333 | 5357 | 5334 | 5349 | 5342 | 5343 | 5333..5357 | 5803 |
| 016 text page (line 2 still blank) | 5541 | 5556 | 5526 | 5551 | 5536 | 5542 | 5526..5556 | 6002 |
| 017 text page complete | 5566 | 5655 | 5623 | 5672 | 5632 | 5630 | 5566..5672 | 6090 |
| 018 WARNING page | 10669 | 10678 | 10680 | 10705 | 10656 | 10677 | 10656..10705 | 11137 |

- The second click of the double-click came 189-204 ms after the first; the program starts on the second. **The window was first seen
  44-81 ms after the second click, the first lit dots 245-288 ms after it** (241-271 ms and 442-477 ms after the first click).
- Before the first lit dot: the window with its bezel and a completely dark display for about 0.2 s (189-220 ms). Nothing else.
- Step intervals (means): 406, 416, 211, 404, 413, 206, 407, 412, 618, 198, 412, 413, 413, 413, then 199 to the text page. They are
  multiples of a tick of about 205 ms: 2, 2, 1, 2, 2, 1, 2, 2, 3, 1, 2, 2, 2, 2, 1 ticks. The same pattern in every launch, within
  +-25 ms. **Inferred:** the trainer steps on a coarse timer of about 0.2 s and the nominal step is two ticks, about 0.41 s; the 1-tick
  and 3-tick steps look like an artifact of the program (they sit at the same places every time), not like intended timing. Mean step
  over the 15 steps: 369 ms. Certainty that this cadence means anything for the real unit: low.
- **Whole animation, first lit dot to logo alone: 5.34 s** (5.33-5.36). Logo complete (bars still at the edges) at 4.10 s.
- **Logo without bars: 0.20 s** (192-208 ms). Logo completely visible including the edge-bar phases: 1.44 s.
- **Text power-on page: 5.14 s** (5120-5154 ms) from its first shot to the WARNING page. This is the "about 5 s" of the earlier note.
  With the 7.5 % slow clock of that note it would be about 4.8 s of unit time; the trainer neither proves nor contradicts the "about 4 s"
  of the real unit.
- No blank frame anywhere: bars -> logo -> text page -> WARNING page follow each other directly.
- **Line 2 of the text page flashes** (`Self-Test in Progress`): the page is first drawn with line 2 blank for one to four shots
  (25-110 ms), then line 2 is shown about 0.80 s and blank about 0.25 s, five times shown and four times blank within the page (shown
  runs 772-911 ms, the last one 505-599 ms; blank runs 219-317 ms). The other three lines are steady.
- The `Ok?` of the WARNING page flashes in the same rhythm (first shown about 0.22 s, then 0.27 s blank, 0.82 s shown and so on).

Per launch, every run of every frame: `startup/frames.csv` (columns: launch, run, frame, first seen and last seen in ms after the first lit
dot, first seen in ms after the first click).

## 3. The logo page (measured: `startup/logo.txt`, the same picture as `startup/frame-015.txt`)

- **The lettering is on the normal 23x4 cell lattice with the normal glyphs** of `kln89/font/matrix.glyphs`:
  row 1 `BENDIX/KING` in cells 8-18, row 2 `KLN 89B` in cells 10-16, row 3 `GPS` in cells 12-14. Row 0 is empty.
  (The trainer says `KLN 89B`, not `KLN 89`.) Lettering dots: rows 10-34, columns 57-131.
- **The airplane is free graphics, not glyphs:** 112 dots in dot rows 16-26 and dot columns 22-54. It lies over cells 3-7 of text
  row 2 and reaches up into the two lowest dot rows of text row 1 (rows 16-17, cells 3-4); in text row 2 it also uses the top dot row
  of the cell (row 18, columns 47-48) and its bottom row (row 26). The seven cell pictures that match no glyph are listed in `startup/logo.txt`.
- Nothing else is lit: rows 0-9, row 27 and row 35 are dark, and so is the zone below the text (rows 36-39).
- Bars: all 36 text-area rows; rows 36-39 never. Column 160 cannot be seen; by symmetry the right bar very likely covers it (inferred).

## 4. The text power-on page (measured: `startup/poweron.txt`, the same picture as `startup/frame-017.txt`; `startup/frame-016.txt` is without line 2)

```
          0000000000111111111122
          01234567890123456789012
  row 0  |KLN 89B   GPS    ORS 02|
  row 1  | Self-Test in Progress |      flashes
  row 2  |  @1996 AlliedSignal   |      @ stands for the copyright sign, one cell
  row 3  |    Avionics, Inc.     |
```

Exact cells: row 0 `KLN` 0-2, `89B` 4-6, `GPS` 10-12, `ORS` 17-19, `02` 21-22. Row 1 cells 1-21. Row 2: copyright sign in cell 2,
`1996` in 3-6, `AlliedSignal` in 8-19. Row 3 `Avionics,` 4-12, `Inc.` 14-17. **Every cell matches a glyph of `matrix.glyphs`**; the
copyright sign is the `<copyright>` glyph of the table (its dots are in `startup/poweron.txt`). No underline, no reverse video, no page bar.

## 5. The page after it (measured)

```
  row 0  |        WARNING        |
  row 1  |  System in Take-home  |
  row 2  |  Mode: DO NOT USE FOR |
  row 3  |    NAVIGATION   Ok?   |      Ok? (cells 17-19) underlined and flashing
```

It waits for ENT. It is the take-home page of the trainer.

## Certainty

| item | basis | certainty |
|---|---|---|
| dot pictures of all frames, logo, text page | lossless read, 5 identical launches | certain for the trainer |
| 40 rows, 160 visible columns, column 160 hidden | measured | certain for the drawing of the trainer |
| bars cover rows 0-35 only, cell steps, the 3-cell bar rule | measured; rule inferred from 15 states | high for the trainer |
| step times and their 1-2-3 tick pattern | measured, spread +-25 ms | certain as trainer behavior; low as unit behavior |
| logo hold 0.2 s | measured | certain for the trainer; the 12 s of the real unit are not reproduced by it |
| text page 5.14 s, line 2 flashing 0.80/0.25 s | measured | certain for the trainer; its clock is said to run 7.5 % slow |
| right bar covers column 160 | inferred by symmetry | likely |

## State left behind

Trainer running, maximized, started up, on APT 5 of C29, Leg mode, cursor off, inner knob pushed in. The VM itself was
not touched.

## Files

The frame pictures, the frame times and the two static pages are in [startup/](startup/): `startup/frame-000.txt` to
`startup/frame-019.txt` (every distinct frame as 40 rows of 160 `#`/`.`), `frames.csv` (every run of every frame per launch, with
times), `logo.txt` and `poweron.txt` (the two static pages with text and unmatched cells).
