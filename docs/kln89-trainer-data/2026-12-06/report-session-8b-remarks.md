# KLN 89 trainer check: the full remark store (2026-12-06, follow-up of session 8b, question 8)

One agent, about 105 minutes, the trainer in the "Windows 98" VM (maximized, 1920x1200), read dot by dot with
`screen.py`. Screenshots: `D:/from7/x-plane/KLN90/89 trainer pics/2026-12-06/session-8b-remarks/` (file names
below). Cells are 0-22; the status column is cells 0-5, the page area cells 7-22. `r` marks a reverse cell, `u` an
underlined cell.

## Answer in short

- **The refusal could not be produced on the trainer's screen.** The trainer stored **130 remarks** (115 airports,
  15 user waypoints, counted entry by entry on OTH 5) and never refused one: no scratchpad text, no M prompt, no
  message. The trainer program does not enforce the limit of 100 (confidence high for "no refusal up to 130").
- **From the binary (not from the screen):** `Kln89.exe` holds both texts.
  - The message: `All Wpt Remarks Used` / `Delete on OTH 5 Page`. It says **OTH 5**; the string `OTH 4` occurs
    nowhere in the program. The maintainer's suspicion is right: `OTH 4` in appendix B of the guide is an error.
  - The scratchpad: `Remrks` / ` Full ` (two 6-cell rows).
  - Whether the unit shows the scratchpad, the message or both when the store is full stays open: the binary only
    proves that the software carries both texts.

## Method

1. In an MS-DOS prompt of the VM: `ren user.dat user.dat.bak-2026-12-06` in `C:\kln89sim` (the 11 remarks and the
   user waypoint AIG of the previous attempt are kept there). `userBak.dat` (12:15p, the trainer's own) was left alone.
2. Trainer started (`start kln89.exe`), maximized, start-up pages confirmed with ENT. With fresh user data the page
   `Enter Total FOB` does not accept `Ok?` at `0000`; a value had to be entered first (`0002`). The message page
   then held `*User Data Lost` (row 0) and `*User Data Base Lost` (row 1) (`00-start-msg1-1.png`); read and cleared.
3. A script (`loop.ps1` in the scratch folder `C:\Users\denni\AppData\Local\Temp\claude\kln89-remarks\`) entered
   one remark `A` per airport on APT 6 and read the screen after every step: CRSR, outer knob 4 clicks (remark
   line 1), inner knob 1 click (`A`), ENT, CRSR off, pull the knob, inner knob 1 click (next airport), push. About
   20 s per remark, no lost click in the whole run.
4. The count was verified on OTH 5 with a second script that walks the cursor through the list and reads the
   ident under the cursor at every step (a blank ident, the cursor's blink phase, is read again).
5. The airports of the demo database ran out at 115 (all but Y78), so user waypoints were created on USR 0
   (`Present Pos?`) with the idents 1-9 and A-F and given a remark on USR 3 (there the remark line is 5 outer
   clicks from the first ident character, not 4).

## What caused the "hang" of the previous attempt

It is a **display defect of the trainer, tied to the length of the ident**, not a fault of the remark storage and
not a frozen unit:

- Airports with a **four-character ident**: 60 remarks in a row, each redrawn correctly after ENT (`A` on row 1,
  cursor on row 2).
- Airports with a **three-character ident** (and the user waypoints with a one-character ident): after the ENT
  that stores the remark **the page is no longer redrawn**. The picture stays as it was, in one of two forms:
  - the pending line stays: row 1 `A______________` (cell 7 reverse, cells 8-21 underlined), the Ent prompt in
    cells 0-1 of row 2, `*CRSR*` (`13-y55-stale-after-ent.png`, `21-58c-100th-after-ent-*.png`);
  - or row 1 blank with cells 8-21 underlined, no Ent prompt (`10-y72-after-ent-*.png`, `23-57c-101st-ent-*.png`).
- The remark **is stored** (it is listed on OTH 5), and **the keys keep acting**: CRSR turns the cursor off, the
  knobs change pages. Only that airport's APT 6 (that user waypoint's USR 3) is never drawn again: entering it
  leaves the previous page's picture on the screen (`11-apt6-y72-return-*.png`: the OTH 5 picture stayed while
  the unit was on APT 6 of Y72; one more outer click showed VOR 1). The APT 6 of the next airport draws normally.
- So "the unit ignores every key" was the cursor state running out of step with a stale picture. It happened here
  once, too (an extra CRSR on the stale page turned the cursor back on; the outer knob then moved the cursor
  instead of the page), and one CRSR freed it. No relaunch was needed in this session.
- The "blank ident" entry the previous report saw on OTH 5 was most likely the blink phase of the cursor field.
- Not the cause: speed of entry, a certain airport, the scan, the number of remarks.

## The counts

| When | Count on OTH 5 | How |
|---|---|---|
| After the four-character airports and Y72 | 61 | cursor walk (first version, blink phases merged; the later walks confirm it) |
| Before the decisive try | 99 | cursor walk, every ident read: digit and C idents and IL12 33, K 50, W 3, WI 10, Y 3 |
| After 58C (100th) and 57C (101st) | 101 | both listed at the head of OTH 5 (`24-oth5-after-101st-*.png`) |
| After 12 more airports | 113 | cursor walk: 21 + 92 |
| After 06C, 02C and user waypoint `1` | 116 | cursor walk: 115 steps + the start entry |
| End | **130** | cursor walk: 129 steps + the start entry (`31-oth5-end-130-*.png`) |

The 101st remark (57C): after ENT a burst of 30 shots over 7.4 s (`23-57c-101st-ent-01..30.png`) shows the stale
picture only: status rows `   Leg` and `*CRSR*` unchanged, no scratchpad, no M. The remark was stored. The entry
scripts stopped and took a burst whenever the status column changed after ENT; that never happened in the 29
entries after the 101st. NAV 1 at the end shows no M prompt (`32-left-nav1-1.png`).

Deleting one remark on OTH 5 and adding one again was not done: with no refusal there was nothing to test.

## Screens read on the way

OTH 5 (`28-oth5-head-116-*.png`), cursor off:
```
row 0 |--.-nm|Wpts w/Remarks  |     header cells 7-20
row 1 |------|      02C   A   |     ident cells 13-17, a letter in cell 19
row 2 |   Leg|      06C   A   |
row 3 |OTH 5 |      0C0   A   |
```
**The letter in cell 19 is the waypoint type, not the first line of the remark** (correcting the previous report):
every airport shows `A`, every user waypoint shows `U` although its remark is also `A` (rows read by the cursor
walk: `1     U`, `2     U`, ... between the airports). The list is sorted by ident over both types (`0C0`, `1`,
`10C`, `1C8`, `2`, `3`, `3CK`, ...). With the cursor on, the ident under the cursor (cells 13-17) is underlined.
Confidence high.

APT 6, remark entry on a four-character ident (KAIG), confidence high:
```
row 0 |--.-nm| KAIG           |
row 1 |------|  [Remarks]     |     cursor on line 1: cells 7-21 underlined
row 1 |------|A______________ |     after one inner click: cell 7 reverse, cells 8-21 underlined; Ent prompt row 2 cells 0-1
row 1 |------|A               |     after ENT; the cursor (cells 7-21 underlined) is on row 2
```

USR 0 with fresh user data: ` 0     USR at:` / ` User Pos L/L?` / ` User Pos R/D?` / ` Present Pos?`; with the cursor on
`Present Pos?` (cells 8-20 underlined) the Ent prompt shows and ENT creates the waypoint and shows USR 1 with the
cursor off.

## From the binary: the texts in Kln89.exe

Source: the file was not copied out of the guest. The VM's disk image on the host
(`E:\virtualbox\windows 98\Windows 98\Windows 98_1.vhd`) was opened read-only and searched; `Kln89.exe` lies there
in one piece (its `MZ` header at image offset 226392064), and the offsets below are **offsets inside Kln89.exe**
(721,952 bytes, dated 07-31-97). No VM control action was used. These are findings from the program file, not
from the screen.

Message table (strings end with NUL; `\r` is the line break; the leading digit and the `*`/`#`/space seem to be a
priority and a flag, not display text; byte 0x8B is the degree sign):

| Offset | String |
|---|---|
| 0x59CD0 | `2*Adj Nav Crs to %u` + degree sign |
| 0x59CE5 | `5*GPS Course is %u` + degree sign |
| 0x59CF9 | `4*Airspace Alert\r%-16.16s %4.4s\r%-22.22s\r%-22.22s` |
| 0x59D2B | `4#Airspace Alert\r%-16.16s %4.4s\r%-22.22s\rSee %-4.4s freq-PressCLR` |
| **0x59D6D** | **`1 All Wpt Remarks Used\rDelete on OTH 5 Page`** |
| 0x59D99 | `2 Altitude Fail` |
| 0x59DA9 | `2 APR Annunciator\rFail` |
| 0x59DC0 | `2 APR ARM Annunciator\rFail` |
| 0x59DDB | `5 Arm GPS Approach` |

So the message has two lines: line 1 `All Wpt Remarks Used` (20 characters), line 2 `Delete on OTH 5 Page`
(20 characters). On the message page the trainer draws a message from cell 0 with `*` in cell 0 (see the
`*GPS Course is` and `*User Data Lost` reads), so line 1 would occupy cells 1-20; how the second line is placed
(cell 0 or cell 1) was not seen. The table is in alphabetical order. The string `OTH 4` does not occur in the
program at all (searched in the program: `OTH 4`, `OTH 5`, `Remarks`, `Remrks`, `Full`); `OTH 5` occurs only in
this message. (On the disk `OTH 4 Page` occurs only as a help topic title, "The Other 4 page ... listing of all
airports ...", presumably in `Kln89.hlp`.)

Scratchpad table (12 characters per entry = two rows of 6 cells, NUL-terminated, 13 bytes apart):

| Offset | Row 1 / Row 2 |
|---|---|
| 0x5D604 | `Active` / ` Wpt  ` |
| 0x5D611 | ` Dup  ` / `Ident ` |
| 0x5D61E | `InvVnv` / ` Wpt  ` |
| 0x5D62B | `Invald` / ` Ent  ` |
| 0x5D638 | `No Act` / ` Wpt  ` |
| 0x5D645 | `NoSuch` / ` Wpt  ` |
| **0x5D652** | **`Remrks` / ` Full `** |
| 0x5D65F | ` Used ` / `In Fpl` |
| 0x5D66C | `USR DB` / ` Full ` |
| 0x5D679 | `Invald` / ` Freq ` |
| 0x5D686 | `D Base` / `Expire` |
| 0x5D693 | `Fpl Is` / ` Full ` |
| 0x5D6A0 | `Invald` / ` Add  ` |
| 0x5D6AD | `Invald` / ` Del  ` |
| 0x5D6BA | `  No  ` / ` Nrst ` |
| 0x5D6C7 | `No Apr` / `In Fpl` |
| 0x5D6D4 | a course entry with special glyphs and `CRS %3u` + degree sign |
| 0x5D6E1 | `  No  ` / `Intcpt` |

`Remrks Full ` splits as `Remrks` and ` Full ` (the second row starts with a blank, `Full` in cells 1-4), by the
same 6 + 6 split that gives `No Act` / ` Wpt  `.

Other strings: `Wpts w/Remarks` at 0x5D02F (the OTH 5 header, next to `User Waypoints` at 0x5D020), `[Remarks]`
at 0x5BE47. No reference to the two strings was found by address (the tables are indexed), and no disassembly was
done, so the binary does not tell which of the two the software raises, or whether the trainer build can raise
them at all.

## Confidence

- No refusal in the trainer up to 130 remarks: high (counted on OTH 5 by full cursor walks).
- The message text reads `OTH 5`, two lines as above: high (binary), not seen on the screen.
- The scratchpad `Remrks` / ` Full `: high (binary), not seen on the screen.
- Scratchpad, message or both on the real unit: open. Both guide entries have a text in the software.
- The stale APT 6 / USR 3 page is a trainer defect tied to idents shorter than four characters: high for three
  characters (more than 50 cases, none drew) and one character (15 cases); a five-character ident was not tried.

## Left behind

- Trainer running, maximized, on NAV 1, Leg, nothing active, cursor off, knob pushed, no message pending.
- User data of the running trainer (it becomes `C:\kln89sim\user.dat`; whether the file is written before the
  trainer closes was not checked): 130 remarks, all `A` (every airport of the demo database but Y78, and the user
  waypoints 1-9 and A-F), these 15 user waypoints at N 0 E 0, an empty FPL 0, FOB 2. The APT 6 pages of the
  airports with three-character idents and the USR 3 pages do not draw while their remarks exist.
- `C:\kln89sim\user.dat.bak-2026-12-06`: the user data of before (11 remarks, user waypoint AIG). To go back:
  close the trainer, delete `user.dat`, rename the backup to `user.dat`.
- `C:\kln89sim\userBak.dat` untouched. An MS-DOS prompt window and the `kln89sim` Explorer window are open behind
  the trainer.
- Tools of this run (scratch, not kept): `loop.ps1`, `usr.ps1`, `count.ps1`, `burst.ps1`, `do.ps1`, and the
  extracted copy of the program (`Kln89-extract.bin`), in `C:\Users\denni\AppData\Local\Temp\claude\kln89-remarks\`.