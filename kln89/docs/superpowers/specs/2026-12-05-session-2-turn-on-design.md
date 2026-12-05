# Session 2: the turn-on pages

The design of the second roadmap session of the KLN 89B ([roadmap](../../roadmap.md), block 2). Written on
2026-12-05 on the branch `kln89-session2-turn-on`. Page numbers like `3-2` are pages of the *KLN 89/89B Pilot's
Guide*; the page numbers are the same in Rev 3 (1996) and Rev 4 (1998). "The trainer" is the KLN 89 trainer; its
readings of 2026-12-04 and 2026-12-05 for this session are in [the trainer record](../../../../docs/kln89-trainer-record.md) and in the two reports of
`docs/kln89-trainer-data/2026-12-05/` (both added by this session, section 14). "The videos" are three videos of real
units in the maintainer's reference library; section 3 names them.

## 1. Intent

The unit starts as the real one does: a dark screen, the animation that uncovers the logo, the Power-On page, the
Self Test page, the Initialization page, the VFR page of a unit configured that way, the Data Base page, and then its
first normal page. The pilot can set the date, the time, the time zone, the position and the units, and the unit
keeps them over a power cycle. The start-up must look and run like the real KLN 89B, dot for dot and with its timing:
that is what the maintainer asked for, and it is what a pilot sees first.

Behind the pages, the session brings the first engine code of this roadmap to the core: the inputs from the aircraft,
the data base dates and the access to the navdata.

## 2. Goals, non-goals, anti-goals

**Goals**

- A power-on with the knob runs: dark, animation, logo, Power-On page, each with the timing of section 3, then the
  Self Test page.
- The Self Test, Initialization, VFR and Data Base pages with their layouts, cursors and ENT steps, and the step to
  the first normal page.
- Date, time and time zone on the Initialization page and on SET 2; the position by latitude and longitude on the
  Initialization page, with the nearest airport as its reference; the units on SET 8. All kept over a power cycle,
  under `KLN89B.` keys.
- The approval level of the aircraft configuration (VFR, en route and terminal, approaches), honored by the VFR page
  and the Data Base page.
- The inputs from the aircraft as values: the barometer setting, the altitude, the selected course and the heading.
- A start with the engine running skips the whole start-up.
- The engine code of section 11 is in the core, each cut and move a commit of its own, the KLN 90B's tests unchanged.

**Non-goals**, each with its owner:

- The ident field `WPT:` of the Initialization page (session 4). The label shows, the field is blank and the cursor
  skips it.
- The receiver, SET 1, the clock that follows the receiver, SET 2 locked while it does (session 3).
- The fixed values the self test puts on the outputs, and the annunciators it lights (session 9).
- The beeps at the approval of the self test (session 14, with the altitude alert).
- Entering the barometer setting on the Self Test page (session 14, with the barometer editor of ALT 1; section 6).
- The Fuel on Board page (session 16). The fuel computer stays in the KLN 90B until then.
- The magnetic variation on SET 2 (session 13).
- The first normal page by the last active waypoint (session 8). Until then it is NAV 1, as today.
- Keyboard input (session 4): `keyboard(key)` of every new field returns false.
- A general way to draw graphics on the dot grid. The session draws its two pictures as glyphs (sections 4 and 6);
  the NAV 4 map of session 12 still makes that decision.

**Deliberately absent, for good:**

- The Take-Home warning page (the roadmap: no take-home mode).
- The page for a missing data base card (3-2): the sim always has its navdata.
- The "Configuration Mem Error" page (1-2): a wrong `panel.xml` has its own error page since session 1.
- A `Fail` on the Self Test page: nothing fails before the failure system.

**Anti-goals**

- A change of the KLN 90B's behavior. Its tests pass unchanged after every commit.
- A random or approximate start-up timing. The times of section 3 are constants, and tests pin them.
- A KLN 89 that reads or writes a storage key of the KLN 90B.
- Text on the screen without evidence: every text here names its source.
- A move in advance: nothing reaches the core that no page of this session uses.

## 3. Evidence

Three kinds, and how they rank for this session:

- **The videos.** `KLN-89B Approach programming` and `KLN89B KVGT Checkride Prep` show one KLN 89B with ORS 02
  installed in an aircraft; `Bendix King KLN 89B - Self Test` shows a KLN 89 with ORS 02 in a docking station. They
  were measured frame by frame on 2026-12-04.
- **The trainer:** a KLN 89B with ORS 02 of 1996/97, read dot by dot. It gives pictures and cells exactly; its timing
  is its own.
- **The guide,** Rev 4 of 1998 (the master) and Rev 3 of 1996.

**Rev 3 and Rev 4 of the guide show different software in some figures** (the maintainer, 2026-12-05). Rev 4
replaced the figures of SET 2 and SET 8. Its SET 8 figure has the barometer unit only, which Rev 4's own text (3-58)
calls ORS 01. Its SET 2 figures have a `DATE/TIME` title line and no line for the magnetic variation, while 3-61 says
that ORS 01 has another layout than ORS 02, and 4-47 that only ORS 02 always offers the manual variation. The trainer
and both video units say ORS 02 on their Power-On pages and show Rev 3's SET 2 and SET 8. So Rev 4's new figures of
these two pages are taken to show ORS 01, and Rev 3's to show ORS 02.

The rule for later sessions: where the figures of Rev 3 and Rev 4 differ, find out which software each shows, from
the guide's own notes on ORS 01 and ORS 02, the trainer and the videos, and build ORS 02. Where a real unit or the
trainer differs from both revisions, the figure is inexact and the unit wins.

| Page | Rev 3 | Rev 4 | Videos, trainer (ORS 02) | Built |
|---|---|---|---|---|
| SET 2 | `DATE` / `TIME` / zone name / `Mag Var:` | `DATE/TIME` title page | as Rev 3 | as Rev 3 |
| SET 8 | three units | figure: barometer only; text: three units are ORS 02 | three units | three units |
| Power-On page | `KLN 89`, `ORS 01`, 1995 | the same | `KLN 89B`, `ORS 02`, 1998 (89B videos, photo) | the 89B videos and the maintainer's photo |
| Initialization, distance to the reference | one decimal | the same | whole numbers (`0nm`, `14nm`) | whole numbers |
| Logo page and animation | not shown | not shown | shown | the videos and the trainer |

### The timing of the start-up

Measured in the videos (seconds; one event is good to one frame):

| Duration | KLN 89 (Self Test video) | KLN 89B (Approach, from 00:01) | KLN 89B (KVGT, from 00:00) |
|---|---|---|---|
| Power to the first lit cell | 4.15 | 2.6 (certain only: 2.3 to 3.3) | not in the video |
| One animation step | 0.372 | 0.410 | 0.42 |
| Logo alone | 12.4 to 12.5 | 12.15 | 12.08 |
| Power-On page | 4.00 | 3.90 | 3.94 |

The two videos of the KLN 89B agree within 0.05 s wherever both can be measured. **The maintainer's decision
(2026-12-05): fixed KLN 89B timing, no randomization.** The constants, in milliseconds from the power-on:

| Event | At | Constant |
|---|---|---|
| The screen is dark | 0 | |
| Animation step 1 | 2600 | `DARK_TIME = 2600` |
| Animation step *n* (1 to 15) | 2600 + 410 (*n* − 1) | `STEP_TIME = 410` |
| Step 15: the logo alone | 8340 | |
| The Power-On page | 20440 | `LOGO_TIME = 12100` |
| The Self Test page | 24340 | `POWER_ON_PAGE_TIME = 3900` |

There is no dark frame between any two of these (the videos).

## 4. The Power-On page (`PowerOnPage`)

One page class for the whole stretch from the power-on to the Self Test page: a `Page` of the `PageContainer`, like
the KLN 90B's `WelcomePage`, shown by the page manager at a power-on. It has no field and takes no input: every knob
and button does nothing (the trainer: nothing reacts before the next page).

### The animation

Fifteen steps in whole cells (the videos and the trainer agree step for step). With the cells 0 to 22 and the middle
cell 11, cell *c* is covered by a bar at step *s* when `s − 3 <= |c − 11| <= s − 1`:

```
step 1    ...........#...........      one cell
step 2    ..........###..........
step 3    .........#####.........
step 4    ........###.###........      two bars of three cells
step 12   ###.................###
step 14   #.....................#
step 15   .......................      the logo alone
```

- A covered cell is lit over all four text rows, dot rows 0 to 35, and never below them (the trainer; the videos show
  the bar ending with the fourth text row). That is exactly a blank in reverse video in each of the four rows.
- **The bars uncover the logo; outside them the screen is dark.** A cell the bars have passed, `|c − 11| < s − 3`,
  shows its content of the logo page, complete from the first frame after the step. A cell the bars have not reached
  yet, `|c − 11| > s − 1`, is dark. So step 4 shows the first letters in cell 11 between the bars, and the airplane
  appears piece by piece as the left bar leaves it (the trainer's frames; the videos).
- Nothing flashes and nothing fades.

So the page renders, for each step, four rows in which every cell is a blank, a reverse blank or the logo's
character: nothing covers anything, and the screen reader of the tests reads each step as text and mask.

### The logo page

```
        0000000000111111111122
        01234567890123456789012
row 0  |                       |
row 1  |   ^^   BENDIX/KING    |   cells 8-18
row 2  |   ^^^^^  KLN 89B      |   cells 10-16
row 3  |            GPS        |   cells 12-14
```

- The lettering is the normal glyphs on the cell lattice (the trainer, dot for dot; the videos).
- `^` is the airplane: a picture of 112 dots on dot rows 16 to 26 and dot columns 22 to 54 (the trainer). It lies in
  cells 3 to 7 of row 2 and in the two lowest dot rows of cells 3 and 4 of row 1. It becomes two new special glyphs of
  `font/matrix.glyphs`, `logo-airplane-top` (two cells) and `logo-airplane` (five cells), with the evidence `trainer`
  and code points of the Private Use Area. The dots are in `logo.txt` of the trainer data (section 14).

### The text page (3-2, figure 3-3; the maintainer's photo; the 89B videos)

```
        0000000000111111111122
        01234567890123456789012
row 0  |KLN 89B   GPS    ORS 02|
row 1  | Self-Test in Progress |   flashes
row 2  |  ©1998 AlliedSignal   |
row 3  |    Avionics, Inc.     |
```

- The cells are the trainer's; the year is 1998 by the photo and the 89B videos (the trainer has 1996).
- `ORS 02` is fixed text: the unit simulates ORS 02.
- Row 1 flashes on the unit's flash clock, the `blink` of the display tick: the videos show a free-running flash of
  1 Hz, dark for about 0.23 s, that is not started by the page. Our flash is dark for one display tick in four.

### The timer

The steps of 410 ms do not fit the display tick of 250 ms. The page has its own timer: at a power-on it notes the
time, and a timer of its own shows the state that belongs to the time elapsed (so a late timer skips a step instead
of running behind). **This is a third exception to "the DOM changes only in a display tick"**, beside the page
container's swap and the error pages; CLAUDE.md and `docs/architecture.md` get it at the close. The flash of row 1
stays on the display tick.

- The timer stops when the page is destroyed, which a power-off does.
- When the last time has run out, the page manager starts the main page with the Self Test page over it (section 5).
  The Self Test page must show in that same moment, with no frame of NAV 1 before it: 24340 ms is not on the display
  tick's grid, and `MainPage` draws a pushed overlay only in its next tick. So `MainPage` takes an optional first
  overlay page in its props and renders it at once with the frame hidden. That belongs to the same exception.
- The tests run on the fake clock and hold: the state at every step boundary, one millisecond before and at it; the
  whole table of section 3; and that a power-off during the animation leaves a dark screen and a later power-on starts
  from the dark time again.

### A start with the engine running

As on the KLN 90B (`KLN90BCore`, `isForceReadyToUse`): when `ENG COMBUSTION:1` is true at the instrument's init, the
unit calls the power supply's `forceReadyToUse()`, which switches the knob on, and the page manager starts the main
page without the Power-On page and without any start-up page. A later power-on by the knob runs the whole start-up.

## 5. The start-up pages in the page model

The Self Test, Initialization, VFR and Data Base pages are `FullScreenPage`s on the overlay stack of `MainPage`, which
session 1 built for them: the frame is hidden while one shows, and it takes every event. The page manager starts
`MainPage` with the first normal page as its base page (NAV 1 until session 8) and pushes the Self Test page. Each
start-up page, when its prompt is approved, replaces itself with the next one; the last one pops, and the frame
shows.

```
Self Test  --ENT-->  Initialization  --ENT-->  VFR page (approval VFR only)  --ENT-->  Data Base  --ENT-->  frame
```

Common to them (the trainer, 2026-12-05):

- No page bar, no status column.
- The cursor is on when the page appears, on the prompt (`Ok?`, `Acknowledge?`). The `CursorController` can do that
  already (`focusIndex`, the default cursor field).
- ENT approves only with the cursor on the prompt. With the cursor off, ENT does nothing.
- MSG and the other buttons do nothing.

**The cursor's look depends on the kind of field, not on the page.** Session 1 assumed that on a full-screen page the
underline goes dark with the text. The trainer shows that this holds for prompts only: a prompt (`Button`) loses its
underline on the dark tick, and a data field (date, time, zone, latitude, longitude) keeps the underline while its
characters go dark, on the full-screen Initialization page as on SET 2. So `Button` gets the look "all dark", every
editor and select the look "underline stays", and the page's `cursorLook` goes. Whether a prompt in the page area
(`Use?` of a flight plan) also loses its underline is not checked; `Button` does so everywhere until a session that
builds such a prompt checks it, and the roadmap gets the note.

## 6. The Self Test page (3-2, 3-3, figure 3-4)

With an altitude input (the guide's figure, whose rows the videos confirm for the other three lines):

```
        0000000000111111111122
        01234567890123456789012
row 0  |34.5 nm    <- CDI ->   |   `34.5` 0-3, the unit 5-6
row 1  |Baro:30.12"  Alt 1560ft|   cells by figure 3-4, an assumption (below)
row 2  |RMI 130°     OBS 210°  |   0-2, 4-7, 13-15, 17-20
row 3  |ANNUN ON     Pass  Ok? |   0-7, 13-16, 19-21
```

Without one, row 1 reads `   No Altitude Input   ` in cells 3 to 19 (both 89B videos, the trainer).

- **The distance** is `34.5 nm`, or `63.9 km` with kilometers on SET 8 (3-3; the trainer).
- **The deviation indicator** is a fixed picture on the dot grid (the trainer): scale dots centered on dot columns
  79, 86, 93, 100, 107 and 122, 129, 136, 143, 150, the triangle pointing down (FROM) around the center between dot
  columns 114 and 115, the bar on dot columns 132 and 133 over dot rows 0 to 8, half scale to the right. It is built
  as one new glyph of several cells, `self-test-cdi`, put together in the glyph table from the dots of the existing
  `cdi-dot-left`, `cdi-dot-right`, `cdi-from` and `cdi-needle` at these dot columns. Session 8 replaces it with its
  deviation indicator; the roadmap gets the note.
- **Row 1 with an altitude input:** the barometer setting and the indicated altitude from the inputs (section 11), in
  the units of SET 8: `30.12"`, `1013mB` or `1013hP` in the formats the trainer shows on ALT 1, and `ft` or `m`. The
  exact cells of this row are read from figure 3-4, because no video and not the trainer shows it: an assumption,
  marked in the code. While the altitude is missing (the input reports none), the altitude shows dashes.
- **The barometer is shown, not entered, in this session.** The guide's step 4 (3-3) hints that the page has another
  field than `Ok?`, which can only be the barometer. Its editor comes with ALT 1 in session 14, which also makes it a
  field here; the roadmap gets the entry. Until then `Ok?` is the page's only field.
- **`OBS`** shows the selected course of the indicator, three digits, when the unit can read it, and `---` otherwise
  (3-3; the 89B videos show `---` with the NAV/GPS switch on NAV).
- **`RMI 130°`, `ANNUN ON` and `Pass`** are fixed text. `Pass` and `Ok?` are there from the first frame (the trainer;
  the KVGT video shows `Ok?` a few frames late, which is not built).
- CRSR turns the cursor off and on; it comes back on `Ok?`. The knobs and CLR do nothing.

## 7. The Initialization page (3-3 to 3-6, figures 3-8 to 3-18)

```
        0000000000111111111122
        01234567890123456789012
row 0  | 04 DEC 26   2252 UTC  |   date 1-9, time 13-16, zone 18-20
row 1  | WPT:         Ref KMRJ |   `WPT:` 1-4, its field 6-10 (session 4), `Ref` 14-16, the ident from 18
row 2  | N 42°56.92'     78°Fr |   latitude 1-11; radial right aligned in 16-18, `°` 19, `Fr` 20-21
row 3  | W 89°55.09' Ok?  14nm |   longitude 1-11; `Ok?` 13-15; distance right aligned to cell 19, the unit 20-21
```

All cells and every rule below are the trainer's of 2026-12-05 unless a source is named.

- **The cursor** starts on `Ok?`. The fields in order: date, time, zone, (`WPT`, session 4), latitude, longitude,
  `Ok?`. The outer knob stops at both ends. CRSR turns the cursor off; turned on again it is on the date.
- **`Ok?` and ENT** go on to the next page. Nothing else leaves the page.
- **The time** shows hours and minutes only, in the selected zone, and runs.
- **The date** is the date in the selected zone.

### The reference

`Ref` is the nearest airport of the data base to the position shown, with the magnetic radial from it and the
distance (3-6).

- The search runs when the page appears and again when a latitude or a longitude is accepted with ENT, not only at
  `Ok?`. While it runs, the ident, the radial and the distance are blank; the 89B videos show them appear 0.7 to 2 s
  after the page.
- The distance is a whole number in the unit of SET 8 (the videos, the trainer; section 3). The radial has no leading
  zero. When the position is the airport's own, the radial is `---` (figure 3-18, the trainer).
- Without an airport in reach, the three stay blank. No source shows this case; an assumption.
- The search is new code of the KLN 89, one search for the nearest airport of any kind through the facility loader
  of section 11. The reach is the KLN 90B's nearest reach of 200 NM, an assumption. The radial uses the SDK's magnetic
  model at the airport until session 4 brings the unit's magnetic bearings.

### The position

The position shown is the unit's last position, the user settings `lastLatitude` and `lastLongitude` (the names the
KLN 90B's receiver uses, so that session 3's move finds them). Accepting a latitude or a longitude saves it. Until
session 3 nothing else changes it; the default is the KLN 90B's, 0° and 0°.

## 8. The editors

New controls of the KLN 89 in `controls/editors/`, on a base class `Editor` that is a copy of the KLN 90B's, changed
to the KLN 89's rules. The rules, all from the trainer of 2026-12-05 unless noted:

- **Closed,** with the cursor on it, an editor is one field: underlined over all its cells, the blanks inside too.
- **The first inner click opens the entry** and does not start from the old value. The parts not yet entered show
  underscores, the active part is in reverse video, and the rest of the field stays underlined.
- **While an entry is open the outer knob moves between its parts and stops at both ends:** it cannot leave the field.
- **ENT accepts.** A part that was not touched takes its lowest value. The cursor goes to the next field.
- **CLR ends the entry** and restores the old value; the cursor stays on the field.
- On a page of the page area the ENT prompt flashes while an entry is open (session 1's rule). A full-screen page has
  no place for it.

| Editor | Parts and their values | First click, clockwise / counter-clockwise |
|---|---|---|
| Date | day `01` to `31` as one value, month `JAN` to `DEC`, two year digits `0` to `9` each; all wrap | `01 ___ __` / `31 ___ __` |
| Time | hours `00` to `23` as one value, tens of minutes `0` to `5`, minutes `0` to `9`; all wrap | `00__` / `23__` |
| Latitude | `N`/`S`, then each digit alone: degrees tens `0` to `8`, ones, minutes tens `0` to `5`, ones, tenths, hundredths | `N __°__.__'`, the letter active |
| Longitude | `E`/`W`, degrees hundreds and tens as one value `00` to `17`, degrees ones, then the minutes as for the latitude | `W___°__.__'`, the letter active |
| Offset of LCL (SET 2) | sign, hours `00` to `12` as one value, minutes `00` or `30` | `+__:__`, the sign active, always `+` |

- **The date is checked only at ENT.** The day runs to 31 in every month while it is entered. ENT on a date that does
  not exist keeps the old date and leaves the cursor on the closed field. On SET 2 the scratchpad then shows
  `Invald` / ` Ent  `; the Initialization page has no scratchpad, and that case was not checked there: the same
  without a message, an assumption. A two-digit year means 1988 to 2087 (the core's `shortYearToLongYear`; the trainer
  accepted `88` and `00`).
- **The time.** ENT starts the clock at the entered hour and minute with the seconds at zero (3-61, the trainer). On
  SET 2 the seconds read `:00` and stand still while a time entry is open (the trainer). While the cursor is on the
  date or on the time of SET 2, the time shown stands still, and it jumps to the true time when the cursor leaves (the
  SET video at 02:40 to 02:49, a real unit; the trainer freezes it on the date only).
- **The longitude** shows three degree digits while open (`W089°`) and a blank for a leading zero when closed
  (`W 89°`).
- **The hemisphere of an open entry** starts on `N` and `W`, whatever the old value (seen from N and W only; an
  assumption for S and E).
- **The time zone** is not an editor but a select: the inner knob steps through the zones at once, wrapping in both
  directions, and the time and the date shown follow at once.

## 9. The clock and the time zones

**The clock** (the maintainer's decision, 2026-12-05). Pages read and set the time through one interface in the
services bag, `Clock`: the present time in UTC as the core's `TimeStamp`, and a setter. Session 2 implements it in the
KLN 89 as `BatteryClock`: the sim's time plus an offset in milliseconds kept in the user setting `clockOffset`, zero
by default. It runs on while the unit is off, because the sim's time does, as the real unit's battery clock (3-3).
Setting the time changes the offset. Session 3 puts the receiver behind the same interface and deletes
`BatteryClock`; the KLN 90B is not touched.

**The zones** are the KLN 89's own list in `data/`, in the knob's order with the name line SET 2 shows, 16 cells
each (the trainer; the names agree with the guide's figures):

| Zone | UTC | Name line | Zone | UTC | Name line |
|---|---|---|---|---|---|
| `UTC` | 0 | `Cord Univers/Z  ` | `MDT` | −6 | ` Mountain Day   ` |
| `GST` | −3 | `Greenland Std   ` | `PST` | −8 | ` Pacific Std    ` |
| `GDT` | −2 | `Greenland Day   ` | `PDT` | −7 | ` Pacific Day    ` |
| `ATS` | −4 | ` Atlantic Std   ` | `AKS` | −9 | `  Alaska Std    ` |
| `ATD` | −3 | ` Atlantic Day   ` | `AKD` | −8 | `  Alaska Day    ` |
| `EST` | −5 | ` Eastern Std    ` | `HAS` | −10 | `  Hawaii Std    ` |
| `EDT` | −4 | ` Eastern Day    ` | `HAD` | −9 | `  Hawaii Day    ` |
| `CST` | −6 | ` Central Std    ` | `SST` | −11 | `  Samoa Std     ` |
| `CDT` | −5 | ` Central Day    ` | `SDT` | −10 | `  Samoa Day     ` |
| `MST` | −7 | ` Mountain Std   ` | `LCL` | set | `Local=UTC+00:00 ` |

The zone is the user setting `timezone`, an index into this list; the offset of LCL is the user setting
`localTimeOffset` in minutes, from −12:00 to +12:00 in steps of 30 minutes, kept when another zone is selected. The
core's `Timezone` type and `TimeStamp` are used where they fit; the core's zone list is the KLN 90B's and has no LCL.

## 10. SET 2 and SET 8

Both replace their placeholders in the page tree.

**SET 2** (3-60, 3-61, 4-47; Rev 3's figures, the trainer, the SET video; section 3 says why not Rev 4's figures):

```
        0000000000111111111122
        01234567890123456789012
row 0  |      |DATE 04 DEC 26  |   the date 12-20
row 1  |      |TIME 2233:14 UTC|   hours and minutes 12-15, `:` 16, seconds 17-18, the zone 20-22
row 2  |      |Cord Univers/Z  |   the zone's name line of section 9
row 3  |      |Mag Var: >Auto  |   `>` 16, `Auto` 17-20
```

- The fields: the date, the time (hours and minutes; the seconds are not a field), the zone, and with LCL the offset
  inside the name line (sign in cell 16, hours 17-18, `:` 19, minutes 20-21). CRSR lands on the date; the order is
  date, time, zone, offset (the trainer).
- **The line of the magnetic variation shows as fixed text, `Mag Var: >Auto`,** and is no field yet: session 13
  builds the manual variation and makes it one.
- The trainer moves the cursor from the first field counter-clockwise to the mode field of the status column. That
  field comes with session 13; until then the outer knob stops at the date.
- While the time is under the cursor, hours and minutes are underlined, and in an open entry only the active part is
  in reverse video (the trainer). The guide's sentence that hours and minutes appear in inverse video (3-61) is taken
  for loose wording; an assumption.
- The page is not locked: the receiver that locks it comes with session 3.

**SET 8** (3-58; the trainer; the SET video):

```
        0000000000111111111122
        01234567890123456789012
row 0  |      |   SET UNITS:   |   10-19
row 1  |      |Baro    : "     |   the value 17-18
row 2  |      |Alt-APT : ft    |   the value 17-18
row 3  |      |Dist-Vel: nm-kt |   the value 17-21
```

- Three selects, changed by the inner knob at once, without ENT, each wrapping: `"`, `mB`, `hP`; `ft`, `m`;
  `nm-kt`, `km-k/h`. The underline of the first two is two cells wide also for `"` and `m`.
- `k/h` is a glyph of two cells that the font lacks. It is added to `font/matrix.glyphs` with the evidence `trainer`;
  its dots are in the trainer report of 2026-12-05.
- The three choices are user settings (`baroUnit`, `altitudeUnit`, `distanceUnit`). A small service of the KLN 89
  formats a distance, a speed, an altitude and a barometer setting in the chosen unit; every display of this session
  uses it: the distance of the Self Test page, the reference distance, the barometer and the altitude of the Self Test
  page, and the invalid distance of the status column, whose unit becomes `km`.

## 11. Engine code to the core

The maintainer chose (2026-12-05): move what a page of this session uses, nothing else. Each cut is a commit in
`kln90b` that changes no behavior; each move is a commit of its own; tests move with their code; the KLN 90B's tests
pass unchanged after each.

| Needed by | Moves to the core | The cut before it |
|---|---|---|
| Self Test page | `Airdata` out of `Sensors.ts`; a new class for the selected course, the heading and "the GPS is displayed" out of `SensorsIn`; `InputPort` and `SimVarInput` out of `Interconnect.ts`; `data/Conversions.ts` | See "The inputs" |
| Data Base page | `data/navdata/Database.ts` with its test | Its constructor takes a function that gives the time, not `Sensors` |
| Initialization page | `KLNFacilityLoader.ts`, `KLNFacilityRepository.ts`, `IcaoBuilder.ts`, `services/PendingCalls.ts`, with their tests; to `klncore/testing/`: `MemoryFacilityClient.ts`, the navdata `builders.ts`, and what clears the SDK's static caches | The repository takes the limit of user waypoints as a parameter |

**The inputs.**

- `SensorsIn` builds the receiver in its constructor and ticks it between the inputs. The cut: the part that reads
  "the GPS is displayed", the selected course and the heading becomes a class of its own that `SensorsIn` holds, with
  the same values, the same order of reading and the same tick. `Airdata` is a class of its own already.
- Both classes read the plane settings and the user settings of the KLN 90B. By the settings cut of session 1, the
  core declares the input settings it reads as a type (the altitude input, the air data input, the barometer source,
  the course source, the heading input), which `KLN90PlaneSettings` satisfies, and `barosetting` joins
  `CoreUserSettingsTypes`.
- **The ports.** The KLN 90B's `Interconnect` is the wiring of its connector and stays in the unit. The core gets the
  generic `InputPort` and `SimVarInput`, whose failure hook is a function already, and an interface that names the
  input ports the two classes read. `Interconnect` implements it. The KLN 89 gets its own, shorter `Interconnect`
  with the ports of its connectors (Installation Manual, figure 2-1: no ARINC 429), every port with a failure hook
  that never fails.
- The fuel computer, the receiver, `SensorsOut` and `Sensors` stay in the KLN 90B.

**What the moves bring with them** (found by the check of this design against the code):

- `MemoryFacilityClient.ts` imports a distance helper of the harness's `navdata/airspaces.ts`, which imports
  `flight/geo.ts`: the helpers it needs move to `klncore/testing/` with it.
- `IcaoBuilder.test.ts` also tests a class that stays in the KLN 90B: the test file is split.
- `Airdata` and the course and heading inputs have no unit tests, only tests of a booted KLN 90B, which stay. Their
  tests in the core are new and go into the commit of the core's new tests.
- `KLNFacilityRepository` is a singleton behind `getRepository(bus)`: the limit becomes a parameter of that getter.
- `PowerSupply.forceReadyToUse()` reaches the same power-on callback as the knob, without a mark in its event: the
  KLN 89 sets a flag of its own around the call, so that this one power-on skips the start-up.

**The barometer until session 14.** Without an air data computer, `Airdata` never reads the aircraft's barometer
setting: the value is the stored `barosetting`, 29.92 inHg until the pilot can enter one on ALT 1.

**In the KLN 89** the two input classes tick on the calculation tick of one second, which gets its first tickables.
The values reach the pages through the services bag.

**Aircraft configuration.** The first keys of the KLN 89's `panel.xml` instrument, named as the KLN 90B's where the
meaning is the same:

| Key | Values | Default | Meaning |
|---|---|---|---|
| `Approval` | `VFR`, `EnRoute`, `Approach` | `Approach` | What the unit is approved for (1-2). The real unit's factory setting is VFR; the default here gives an aircraft without the key the full unit |
| `Input.AltimeterInterfaced` | boolean | true | Whether an encoding altimeter is connected |
| `Input.ObsSource` | 0, 1, 2 | the KLN 90B's default | Which indicator's selected course the unit reads; 0 is none |

The keys of the air data computer and of the heading input come with their first use (session 16); until then the
KLN 89's settings object holds them as constants: no air data computer, no heading input. With the first key come
the tests the roadmap left for this session: the keys of an instrument named `KLN90B` are not read, those of `KLN89B`
are.

**The navdata.** `KLN89BPlatform` gets its first member, the facility client, so that the tests pass the memory
client. The KLN 89 passes its own limit of user waypoints to the repository (500). A call that hangs (`PendingCalls`,
#416) leaves the reference blank and is logged; the KLN 89 shows no text for it, because no source has one.

## 12. The VFR page and the Data Base page

**The VFR page** shows only with `Approval` `VFR` (3-6). Its text is that of the KLN 89 in the Self Test video at
03:30 to 04:05: `GPS For VFR Use Only` / `GPS Approaches Disabled` / `Acknowledge?`. The rows and cells are read from
that video's frames. That a KLN 89B configured for VFR shows the same page as the KLN 89 is an assumption.

**The Data Base page** (3-6, 3-7, figures 3-19 and 3-20; the cells are the trainer's):

```
        0000000000111111111122
        01234567890123456789012
row 0  |<name>        Data Base|   the name from cell 0, `Data Base` 14-22
row 1  |   Expires 12 OCT 1995 |   3-21; `Expired` when the unit's date is past it
row 2  |                       |   `GPS Approaches Disabled` with Approval EnRoute (3-7)
row 3  |      Acknowledge?     |   6-17, the cursor
```

- The expiry date is the end of the sim's navdata cycle, from the core's `Database`, compared with the unit's clock.
  The page shows a year of four digits, and `Database` has only the KLN 90B's text with two, which a test pins
  (#199). After its move `Database` gets an accessor for the expiry time, and the KLN 89 formats it; the KLN 90B's
  text stays.
- With `Approval` `VFR` the line of row 2 does not show: the VFR page has said it.
- CRSR does nothing on this page (the trainer).
- ENT goes on to the frame.
- **The name is `INTERNATIONAL`,** as on the KLN 90B (the maintainer, 2026-12-05). The real unit names the region of
  its card: `AMERICAS`, `ATLANTIC INTL` or `PACIFIC INTL` (2-2, 3-6). The sim's navdata covers the world, and the
  unit does not claim a region it is not limited to. This is one place where the unit leaves the real one on purpose,
  for clarity; the code and CLAUDE.md say so.

## 13. Tests

- **Render stage:** the Power-On page at every step (text and mask), the timing table, the power-off inside the
  start-up; every start-up page's layout in each of its forms (with and without altitude, each unit, each approval
  level, a current and an expired data base); the whole sequence by ENT; each editor's rules of section 8; SET 2 and
  SET 8; the values kept over a power cycle; the start with the engine running.
- **Unit stage:** the clock, the zones, the unit formats, the nearest airport search over the memory client, the
  plane settings with the instrument names.
- **Storage:** `test/render/Storage.test.ts` gets the case that the new settings are written under `KLN89B.` keys
  and that no KLN 90B key is read or written.
- **Font:** the new glyphs' dots against the trainer data; `npm run font:sheet` after them.
- **The harness:** `poweredUnit()` today powers on by the knob and expects the frame. It gets a way to arrive at the
  frame without the start-up (the engine running), and one to run the start-up by time and ENT; the tests of session 1
  use the first.
- **The core:** the moved tests run in `klncore`; after every cut and move all three projects' tests run.
- **Tick cost:** nothing in this session computes much; the nearest airport search is one search per ENT. No
  measurement is planned.

## 14. Documents at the close

- The trainer record gets the dated blocks of 2026-12-04 (the start-up animation) and 2026-12-05 (the start-up pages,
  SET 2, SET 8), and `docs/kln89-trainer-data/2026-12-05/` the two reports with the dot pictures of the logo and the
  animation steps.
- `docs/architecture.md` and CLAUDE.md of the KLN 89: the start-up, the timer exception, the cursor's look by kind of
  field, the clock interface, the units, the inputs, the first `panel.xml` keys, the evidence rule of section 3.
  `docs/font.md`: the new glyphs. `klncore/CLAUDE.md`: what the core holds now.
- The roadmap: block 2 done; into "Left for later": the barometer field of the Self Test page (session 14), the
  `self-test-cdi` glyph (session 8), the mode field as the cursor's stop on SET 2 and SET 8 (session 13), the prompt's
  look in the page area (session 10), the `KLNfacilityrepo_sync` topic two units in one aircraft would share (session
  22), and the two entries session 1 left for session 2, removed.

## 15. Decided by the maintainer

- 2026-12-05: fixed KLN 89B timing of the start-up, no randomization (section 3).
- 2026-12-05: the small clock of the KLN 89 behind an interface; session 3 puts the receiver there (section 9).
- 2026-12-05: engine code moves when a page of this session uses it, nothing else (section 11). It makes the units
  more modular and less coupled, also for a further unit one day.
- 2026-12-05: SET 2 as the ORS 02 units show it (section 3).
- 2026-12-05: the Data Base page names the data base `INTERNATIONAL` (section 12).
- 2026-12-05: this design, approved.

## 16. Left to the builder

- File and class names beyond those given, and where a helper lives.
- The paths in the core: the KLN 90B's paths under `klncore/src/`, unless a file's name carries a unit's name.
- How the Power-On page builds its rows, as long as the screen contract of session 1 holds.
- The form of the editor base class.
- The exact cells of the two layouts this design sends to a figure or a video frame (the Self Test page's row with
  an altitude input, the VFR page).
