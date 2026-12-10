# KLN 89 trainer: loading approaches (2026-12-10, session 18)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B`, ORS 02, the expired `OSHKOSH DEMO`
data base) in the VM "Windows 98" for session 18 of the KLN 89: APT 8, the selection steps, the approach in FPL 0,
changing and deleting it, and the messages of loading. About 80 minutes, mouse only. Every screen was read dot by dot
from lossless COM screenshots with `screen.py` (`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`); timings
come from bursts of COM screenshots taken right after the click (about one frame per 0.3 s, times from the mouse-down).
The screenshots are in the maintainer's local library, `D:/from7/x-plane/KLN90/89 trainer pics/2026-12-10/session-18-approaches/`,
outside the repository; a name like `q1-crsr-05.png` is frame 5 of a burst, `x-b.png` the second shot of a pair.
The VM was not started, stopped, reset or paused. The trainer was closed with its title-bar X and started again twice,
both times after a system error (section 7).

**Cells.** Rows 0 to 3, cells 0 to 22. The status column is cells 0-5, the separator `|` cell 6, the right page cells
7-22. "col n" is the cell of the first character of a token. `u` = cursor underline, `r` = reverse video.

## Found state

The trainer was running maximized at the take-home WARNING page, knob pushed in. Start-up: self test `Pass`,
Initialization N 0°00.00' E 0°00.00', `OSHKOSH DEMO  Data Base` / `Expired 03 MAR 1997` / `Acknowledge?`
(`startup-db.png`), FOB 0008, then NAV 1 with nothing active, FPL 0 empty, FPL 1 to FPL 3 empty, no user waypoints.
The aircraft stood at N 0 E 0 the whole session, so every distance is about 5300 NM; the 89 re-oriented onto the plan
leg nearest to N 0 E 0 after most edits.

## 1. `D Base` / `Expire` (high)

| Step | Scratchpad? | Screenshots |
|---|---|---|
| CRSR on APT 8 (KUGN, the cursor lands on approach 1) | **yes**, about 0.3 s after the click, for **about 5 s** (last seen 4.85 s, gone by 5.44 s) | `q1-crsr-*` |
| CRSR on APT 7 (KMKE) | **yes**, the same, about 5 s (gone between 5.14 and 5.44 s) | `q1-apt7-crsr-*` |
| CRSR on ACT 8 (KUGN, reached by the ACT scan) | **yes**, the same, still on at 4.58 s | `q1-act8-crsr-*` |
| ENT on an approach (KUGN NDB 23, RNAV 05; KAUW VOR/D 12 to its IAF list) | no | `q1-ent-appr-*`, `q1-ent-rnav05-*`, `q1-kauw-vord12-*` |
| ENT on an IAF of the IAF list (KAUW D104U) | no | `q1-kauw-iaf-ent-*` |
| ENT on `ADD TO FPL 0?` | no | `q1-ent-add-*` |
| `CHANGE APPR?` ENT (APT 8 opens with the cursor on) | no | `q5-change-appr-ent-*` |

- Display: row 2 cells 0-5 `D Base`, row 3 cells 0-5 `Expire`, both reverse video, over the mode field and the page
  name. The right page keeps working underneath: the cursor underline on the approach (cells 10-18) is drawn and
  flashes as usual.
- **It neither blocks nor delays:** ENT pressed about 1 s after CRSR on ACT 8, while the scratchpad showed, opened the
  approach's preview at once (0.4 s), and the scratchpad stayed on over the preview until its time ran out
  (`q1-ent-during-dbase-*`). The load itself (ENT on `ADD TO FPL 0?`) showed FPL 0 within 0.6-0.7 s.
- After the scratchpad goes, cells 0-1 of row 2 show the small `Ent` prompt (the pending ENT), flashing.
- Not checked: whether it comes again when the cursor is turned on a second time on the same page soon after (it came
  every time in this session, about six times, each after the cursor had been off).

## 2. Overflow past 35 waypoints in FPL 0 (high)

Setup: FPL 0 with 20 en route waypoints (`ADAME BAE C29 D104G EBENS FAH GAMIE HAMTN IA JAMBO KAIG LAIKE MADDY NANSE
OBK PACKR Q RA SALTZ KMKE`; `Q` became a user waypoint by accident, at N 0), then APT 7 KMKE `TRUDO1` runway 01L
(five waypoints, no transition question), then waypoints inserted into the STAR rows (each counts only toward 35,
as recorded on 2026-10-15), then APT 8 KMKE `NDB 01L` (four waypoints, `MKi MKf RW01Lm BAEh`; `NDB 07R` also four:
`GMi ... BAEh`). No single procedure passes 35, so the inserts were needed.

**Run 1: 32 rows + 4, the active waypoint KMKE (the last en route waypoint, by a Direct To from its FPL 0 row).**
ENT on `ADD TO FPL 0?` showed, on the right page, with the cursor (`q2-overflow-add-02.png`):

| Row | Text (col of the first character) |
|---|---|
| 0 | `Delete` col 8, `1` col 15, `Wpt` col 17 |
| 1 | `to` col 8, `Make` col 11, `Room` col 16 |
| 2 | `in` col 7, `Flight` col 10, `Plan` col 17 (no `;` drawn; cells 21-22 blank) |
| 3 | `CONTINUE?` col 10, underlined 10-18 |

ENT: FPL 0 at once, cursor off. **Waypoint 1 (`ADAME`) was deleted**; the plan was then BAE ... SALTZ (18 en route),
the STAR rows, the approach rows `31 MKi`, `32 MKf`, `33 RW01Lm`, `*NO WPT SEQ`, `34 BAEh`, and `35:KMKE`: exactly 35.
**No message about the deletion.** One message came, `*Redundant WPTs In FPL` / ` Edit Enroute WPTs` / ` As Necessary`
(`q2-overflow-msg.png`), because the approach's MAHP `BAE` was also the en route waypoint `BAE` (see 3b).

**Run 2: 34 rows + 4, the active waypoint the plan's waypoint 2 (`BAE`, by a Direct To from its FPL 0 row).** ENT on
`ADD TO FPL 0?` showed **no question**: the scratchpad `Fpl Is` / ` Full ` (row 2 and row 3, cells 0-5, reverse) for
about 4 s (on from 0.42-0.72 s, off at 4.63-4.92 s), the preview stayed with the cursor on `ADD TO FPL 0?`, and FPL 0
was unchanged (`q2b-fpl-is-full.png`). It did the same a second time.

**Run 3: the same 33-row plan (rebuilt after a relaunch, see section 7), the active waypoint changed to `KMKE` (the
last en route waypoint).** ENT on `ADD TO FPL 0?` now asked `Delete 2 Wpts` (row 0: `Delete` col 8, `2` col 15,
`Wpts` col 17), rows 1-3 as in run 1 (`q2c-question-05.png`).
- **CLR** on `CONTINUE?`: FPL 0 with the cursor off, plan unchanged, no approach (`q2c-clr.png`).
- Loading again and **ENT** on `CONTINUE?`: **waypoints 1 and 2 (`ADAME`, `BAE`) were deleted**, the approach came in
  front of `KMKE`, 35 rows (`q2c-after.png`, `q2c-top.png`). The message page then held `*GPS Course is 318°` and
  `*Redundant WPTs In FPL` / ` Edit Enroute WPTs` / ` As Necessary`, although the en route `BAE` that duplicated the
  MAHP `BAEh` was one of the two deleted (`q2c-msg.png`; medium: the redundancy seems judged on the plan before the
  deletion). No message named the deleted waypoints.

So: **the 89 deletes from the beginning of FPL 0, as many waypoints as needed, after one question that names the count,
and refuses the load with `Fpl Is Full` when the deletion would reach the active waypoint** (run 2: the active waypoint
was waypoint 2 of the two to delete; medium on the exact rule, since only these cases were run: whether the from
waypoint of an active plan leg, rather than a Direct To target, also blocks was not tried). Neither `WPT %5.5s
Deleted` nor `Other WPTs Deleted` (section 6) came in any run.

The numbers in the FPL 0 rows: en route `nn:` (colon), STAR rows `nn.` (dot), approach rows `nn ` (blank), the number
right-aligned in cells 8-9, the ident from col 11. The numbers run on across all three kinds (STAR rows 20-24 after
19 en route rows, approach rows 31-34, the airport 35).

## 3. A duplicate waypoint at a load (high)

KUGN `NDB 23` (`UGi UGf RW23m *NO WPT SEQ UGh`; the IAF, the FAF and the MAHP are all the NDB `UG`, `WAUKE 379`).

- **(a) The IAF as the en route waypoint right before the airport:** FPL 0 `BAE C29 UG KUGN`, load NDB 23. The en route
  `UG` was removed and the approach went between `C29` and `KUGN`: `1:BAE 2:C29 [3 UGi 4 UGf 5 RW23m *NO WPT SEQ
  6 UGh] 7:KUGN`. Message page (`q3a-msg.png`): row 0 `*UG    Deleted` (`*` col 0, `UG` cols 1-2 padded to five cells,
  `Deleted` col 7), row 1 ` From FPL 0` (`From` col 1), then the activation's `*GPS Course is 318°`.
  **The en route copy goes, the approach's copy stays.** No question.
- **(b) The IAF earlier, not adjacent:** FPL 0 `UG BAE C29 KUGN`, load NDB 23: nothing removed (`UG BAE C29 [approach]
  KUGN`, 8 rows), and the message page held only `*Redundant WPTs In FPL` (`*` col 0, `Redundant` col 1, `WPTs` col 11,
  `In` col 16, `FPL` col 19) / ` Edit Enroute WPTs` (col 1) / ` As Necessary` (col 1) (`q3b-msg.png`). Overflow runs 1
  and 3 are the same case with the MAHP (`BAEh` vs. an earlier en route `BAE`).
- **(c) The MAHP's fix as an en route waypoint after the airport:** the approach always goes in front of the airport, so
  the MAHP row is always followed by the airport and no adjacent case exists. The non-adjacent case: FPL 0 `BAE C29
  [NDB 23] KUGN`, `UG` appended after `KUGN` by hand (no message at that edit), then NDB 23 loaded again (replace
  question, ENT): `*Redundant WPTs In FPL` again, the en route `UG` after `KUGN` kept (`q3c-msg.png`, `q3c-after.png`).
- An IAF and a FAF on the same fix (`UGi`, `UGf`; `MKi`, `MKf`) never raised a message on their own (the load onto an
  empty FPL 0 and test (a) posted no `Redundant`).

## 4. CAL 1, CAL 2 and ALT 1 with an approach (high)

FPL 0 `1:BAE 2:C29 [NDB 23: 3 UGi 4 UGf 5 RW23m *NO WPT SEQ 6 UGh] 7:KUGN 8:UG`, the active waypoint `BAE` by a Direct
To. The FPL 0 `Dis` column (from the aircraft along the plan, nm): BAE 5330, C29 5385, UGi 5471, UGf 5471, RW23m 5474,
UGh 5477, KUGN 5481, UG 5485 (`q4-dis-*`). So from BAE: to the MAP 144, to the MAHP 147 (the missed approach leg past
`*NO WPT SEQ` is counted), to KUGN 151, to the last waypoint 155. The `Dis` column runs on through the missed approach
and the en route waypoints after it.

- **CAL 1** in Fpl mode (CRSR lands on `Wpt` cols 8-10; **CLR** toggles `Wpt`/`Fpl`, the inner knob does not):
  row 0 `>` col 7, `Fpl:` cols 8-11, `0` col 14, `BAE` col 16; row 1 `To` col 13, `UG` col 16; row 2 `155nm` col 8,
  `ESA` col 14, `3400'` col 18; row 3 `999kt` col 8, `ETE` col 14, `0:09` col 18 (`q4-cal1-fpl-gs-b.png`). The cursor
  stops are the mode, the plan number (cells 13-14) and the GS; there is no choice of the from or to waypoint in Fpl
  mode: **from the plan's first waypoint to its last, through the approach, the missed approach and the en route
  waypoints after it (155 = the `Dis` difference UG - BAE).**
- **CAL 2** in the same mode (`>Fpl:  0 BAE` / `999kt To UG` / `FF:999 Res:000` / `Fuel Req   155`): with GS = FF =
  999 the fuel equals the distance, **155** (`q4-cal2-fpl.png`).
- **Without the approach** (deleted, `BAE C29 KUGN UG`, `Dis` 5330 5385 5469 5473): CAL 1 `143nm ESA 3400'`, CAL 2
  `Fuel Req 143` (`q4-cal1-noappr.png`, `q4-cal2-noappr.png`).
- **ESA:** CAL 1 `3400'` with and without the approach; **ALT 1** `ESA 5500ft` (and `MSA 0ft` at N 0 E 0) with and
  without the approach (`q4-alt1-with-appr.png`, `q4-alt1-noappr.png`). The approach area raised neither value here, so
  whether the approach legs enter the ESA is not observable with this plan.
- Whether CAL 1's Fpl trip starts at the first waypoint or at the active one: here they were the same waypoint (`BAE`),
  so this is not separated.

## 5. Exact screens (high unless noted)

**APT 8** (cursor off; `q5-apt8-kugn.png`, `q5-apt8-kauw.png`, `q2-apt7-kmke` session pages):

```
KUGN: r0 KUGN col 8, IAP col 18      r1 1 col 8, NDB col 10, 23 col 16      r2 2 col 8, RNAV col 10, 05 col 16
KMKE: r0 KMKE col 8, IAP col 18      r1 1 col 8, NDB col 10, 01L col 16     r2 2 col 8, NDB col 10, 07R col 16
KAUW: r0 KAUW col 8, IAP col 18      r1 1 col 8, VOR/D col 10, 12 col 16    r2 2 col 8, NDB- col 10, B col 16
                                     r3 3 col 8, VOR- col 10, A col 16
```

The type starts at col 10 and the runway or letter at col 16 for every name: **the runway column is fixed**, the type
field is six cells (`VOR/D`, `RNAV`, `NDB-` padded to it). A circling approach shows the type with a hyphen (`NDB-`,
`VOR-`) and its letter in the runway column. With the cursor on, the underline covers cells 10-18. With the airport
active the arrow stands in col 7 before the ident. The inner knob does not move the cursor in the list; the outer knob
does. CLR on the bare list did nothing visible.

**ACT 8** (KUGN, reached by the ACT scan): row 0 `3` col 9 (the plan's waypoint number), `KUGN` col 11, **`A` col 18**
(not `IAP`; read twice), the list as on APT 8 (`q1-act8-crsr-*`).

**IAF list** (KAUW `VOR/D 12`, cursor on, `q1-kauw-vord12-01.png`): row 0 `VOR/D` col 8, `12` col 14, `KAUW` col 19;
row 1 `IAF` col 9, `1` col 13, `D104U` col 15 (underlined 15-19); row 2 `2` col 13, `D271U` col 15; row 3 `3` col 13,
`HENNI` col 15. KUGN NDB 23, KUGN RNAV 05 and the KMKE approaches have one IAF each and went straight to the preview.

**Preview** (`q5-kmke-ndb01l-preview.png`, `q5-kugn-ndb23-preview-top.png`, `q1-kauw-iaf-ent-01.png`): row 0 type
col 8, runway col 14, airport col 19 (`NDB   01L  KMKE`, `RNAV  05   KUGN`, `VOR/D 12   KAUW`); rows 1-2 the
waypoints, number col 8, ident with suffix col 10; row 3 `ADD TO FPL 0?` col 9, the cursor on it (underline 9-21).
**Row 2 always shows the last waypoint (the MAHP)**; row 1 scrolls: with the cursor on `ADD TO FPL 0?` it shows
waypoint 1; the outer knob counter-clockwise moves the cursor onto the waypoints (underline cells 10-15), from the last
upward, row 1 then showing the waypoint before (`3 RW23m`, `2 UGf`, `1 UGi` over the pinned `4 UGh`).
KAUW VOR/D 12 from D104U at N 0 E 0: `1 D088Ui`, `2 CF12`, `3` (HENNI, caught in the blink), `4 MA12m`, `5 AUWh`: the
arc entry is an intercept on the present radial, as in the 2026-11-26 record. CLR on the preview returned to the
approach list with the cursor on the chosen approach.

**APT 7 / STAR** (`q2-trudo1-step1.png`, `q2-trudo1-step2.png`): row 0 `TRUDO1-STAR KMKE` from col 7 (`KMKE` col 19);
runway step row 1 `Runway` col 8, `1` col 15, `RW01L` col 17 (underlined 17-21), rows 2-3 `2 RW07R`, `4 RW25L` (the
last pinned in row 3); waypoint step row 1 `Waypts` col 8, `1` col 15, `TRUDO` col 17, row 2 `5 CAPPY`, row 3
`ADD TO FPL 0?`. In FPL 0 the STAR header reads ` TRUDO1-STAR` from col 8; with the cursor `CHANGE STAR?`, after CLR
`DELETE STAR?` (`q5-delete-star.png`).

**Replace question** (`q5-replace-question-02.png`): row 0 the preview header, row 1 `Replace Existing` cols 7-22,
row 2 `Approach` col 11, row 3 `APPROVE?` col 11, underlined 11-18, flashing. ENT: FPL 0 with the cursor off, the
header in row 0 (`q5-fpl0-rnav05.png`).

**FPL 0** with KUGN NDB 23 on an empty plan:
- cursor off (`q1-ent-add-*`): `  1 UGi     >Dis` / `→ 2 UGf       10` / `  3 RW23m   ----` / `  4 UGh     ----` (the
  active arrow col 7, the number col 9, the ident col 11, the distance right-aligned cols 19-22, `>Dis` col 19). The
  header row is above row 0 and not shown when the active leg is low in the list; when it is shown with the cursor off
  it reads ` NDB   23   KUGN` (type col 8, runway col 14, airport col 19).
- cursor stops, in order (`q5-fpl0-or1..7`): `Leg`, `>Dis`, the header, each approach row, the blank end row. With
  en route rows before the approach: `Leg`, row 1, `>Dis`, row 2, ..., the header, the approach rows.
- the header with the cursor: ` CHANGE APPR?` col 8, the underline over cells 8-22 (the last cell's right dots hidden
  by the frame); CLR turns it into `DELETE APPR?` (same cells, `q5-delete-appr.png`); ENT on that deletes the approach
  and leaves the cursor on the next row; ENT on `CHANGE APPR?` opens APT 8.
- `*NO WPT SEQ` from col 7 (`*` col 7, `NO` col 8, `WPT` col 11, `SEQ` col 15), between the MAP row and the MAHP row;
  on the top row it shares the row with `>Dis` (col 19). **The row after it is the MAHP** (`4 UGh`, `34 BAEh`), then the
  airport (`35:KMKE`) or the blank end row `5:_____` (underscores cols 11-15).
- the delete prompt of an en route row: `Del` col 7, ident col 11, `?` col 17, underlined 7-17.
- **status column:** the active approach waypoint with its suffix in cells 0-5 of row 1: `UGf`, `UGi`, `RW23m`.

**`CHANGE APPR?` and APT 8:** ENT opens APT 8 of the approach's airport with the cursor on, **on the loaded approach**
(NDB 23 when NDB 23 was loaded, `RNAV  05` when RNAV 05 was, `q5-change-appr-rnav05.png`). Nothing else on APT 8 marks
the loaded approach; no `D Base Expire` on this way in.

**Suffix glyphs** (the coordinator's follow-up): the suffixes are the ordinary lowercase glyphs of
`kln89/font/matrix.glyphs`, not the small capitals. Dot rows read (rows 0-8, 7 dots wide):

```
i (UGi, preview)   f (UGf, FPL 0)    m (RW23m, FPL 0)   h (UGh, preview and FPL 0)
.......            .......           .......            .......
...#...            ...##..           .......            .#.....
.......            ..#..#.           .......            .#.....
..##...            ..#....           .##.#..            .#.##..
...#...            .###...           .#.#.#.            .##..#.
...#...            ..#....           .#...#.            .#...#.
...#...            ..#....           .#...#.            .#...#.
..###..            ..#....           .#...#.            .#...#.
.......            .......           .......            .......
```

They equal the table's U+0069, U+0066, U+006D and U+0068 dot for dot (the reader matched them exactly); `small-h`
(U+029C) and `small-m` (U+1D0D) differ. The status column (`UGf`, `RW23m`) uses the same glyphs.

## 6. The texts in Kln89.exe

Read-only from the VM's disk image as in [report-session-8b-remarks.md](../2026-12-06/report-session-8b-remarks.md)
(file at image offset 226392064, 721,952 bytes, `MZ` checked); offsets are inside Kln89.exe; `\r` is the line break;
trailing blanks kept where they matter. The whole file was searched, not only the two tables.

Message table (it runs on past 0x5A434 by one entry):

| Offset | String |
|---|---|
| 0x59F5C | `5 Redundant WPTs In FPL\rEdit Enroute WPTs\rAs Necessary` |
| 0x5A12D | `1 Other WPTs Deleted` |
| 0x5A406 | `3*WPT %5.5s Deleted` |
| 0x5A434 | `1*%-5.5s Deleted\rFrom FPL 0` |
| 0x59DDB | `5 Arm GPS Approach` |
| 0x5A2DD | `2 Mag Var for Published\rApproach Being Used` |
| 0x5A18F | `1 Press ALT To Set Baro` |

Scratchpad table (two rows of six cells):

| Offset | Row 1 / Row 2 |
|---|---|
| 0x5D686 | `D Base` / `Expire` |
| 0x5D693 | `Fpl Is` / ` Full ` |
| 0x5D6A0 | `Invald` / ` Add  ` |
| 0x5D6AD | `Invald` / ` Del  ` |
| 0x5D6C7 | `No Apr` / `In Fpl` |
| 0x5D6E1 | `  No  ` / `Intcpt` (the table's last entry) |

Elsewhere in the program (no other copies of these strings exist):

| Offset | String | Seen on screen |
|---|---|---|
| 0x5E76A, 0x5E775, 0x5E780, 0x5E78B, 0x5E796, 0x5E7A1, 0x5E7AC, 0x5E7B7, 0x5E7C2 | `IAP   `, `SID   `, `STAR  `, `IAF   `, `Runway`, `Trans `, `NONE  `, `Trans `, `Runway` | `IAP` on APT 8, `IAF` on the IAF list, `Runway` on APT 7 |
| 0x60AF0, 0x60B01, 0x60B12 | `Delete FPL?     `, `Copy FPL 0?     `, `Use? Inverted?  ` | yes |
| 0x60B23, 0x60B33, 0x60B43 | `DELETE APPR?   `, `DELETE SID?    `, `DELETE STAR?   ` | APPR, STAR |
| 0x60B53, 0x60B63, 0x60B73 | `CHANGE APPR?   `, `CHANGE SID?    `, `CHANGE STAR?   ` | APPR, STAR |
| 0x60BB9, 0x60BCA, 0x60BDB, 0x60BEC | ` Delete 1 Wpt   `, ` to Make Room   `, `in Flight Plan; `, `  Continue?     ` (the FPL page's room question) | not in this session |
| 0x60BFD, 0x60C17 | `MOVE? ` | (the arc's question, 2026-11-26) |
| 0x60C04 | `*NO WPT SEQ` | yes |
| 0x60D80 | `GPS Approaches Disabled` | no |
| 0x60EE0 to 0x60F1F | `IAF     `, `FAF     `, `MAP     `, `MAHP    `, `SID/STAR`, `SID     `, `STAR    `, `En Route` | no |
| 0x6212A | `%6s-%4s %4s` | the STAR header `TRUDO1-STAR KMKE` |
| 0x62116 | ` %9s %4s ` | not identified |
| 0x62136, 0x62147, 0x62158, 0x62169 | `   No Approach  `, `   No SID/STAR  `, `  In Data Base  `, `For This Airport` | `No SID/STAR` (APT 7 at KUGN, KAUW) |
| 0x6217A | `Waypts` | yes |
| 0x62181 | `ADD TO FPL 0?` | yes |
| 0x6218F, 0x621A0, 0x621B2 | ` Delete 1 Wpt   `, ` Delete   Wpts   `, ` Delete    Wpts ` (gaps for the count) | `Delete 1 Wpt`, `Delete 2 Wpts` |
| 0x621C3, 0x621D4, 0x621E5 | ` to Make Room   `, `in Flight Plan; `, `CONTINUE?` | yes (the `;` is not drawn) |
| 0x621EF, 0x62200, 0x62211, 0x62222 | `Replace Existing`, `    Approach    `, `      SID       `, `      STAR      ` | Approach |
| 0x62233, 0x62244, 0x62255, 0x62266 | `Add Approach And`, `   Add SID  And `, `   Add STAR And `, `Airport to Fpl 0` | never (the 2026-11-29 record: no airport question) |
| 0x62277 | `APPROVE?` | yes |
| 0x62518, 0x62520 | `NP APR `, `NO APR ` | `NP APR` on APT 4 (KAUW) |
| 0x5CE11 | `   Approve?   ` | (SET 3's data base load) |
| 0x637CF, 0x63811 | `NAVCON: Entering Approach Arm Mode`, `NAVCON: Entering Approach Mode` | debug strings |

The program has no other `IAF`, `No Approach`, `Replace`, `Expire` (besides the start-up page's `Expire` at 0x5CBE1
next to `Data Base`) or `Redundant`. The two-line deletion message is the 0x5A434 entry; the program also holds a
one-line `WPT %5.5s Deleted` (priority 3, flag `*`) and `Other WPTs Deleted`, which this session never raised.

## 7. Trainer defect: System Error 016 (medium on the trigger)

Twice, `KLN 89B System Error` (row 1, `KLN` col 1) / `Error Code  016` (row 2, `Error` col 3, `016` col 17), the unit
dead until the trainer was closed (`sys-error-016.png`, `sys-error-016-run2.png`). Both times FPL 0 held 20 or 19 en
route waypoints and the STAR TRUDO1 with inserted waypoints (34 rows), no approach, and a Direct To to **waypoint 1**
(`BAE`) had just been made from its FPL 0 row; the error came when the outer knob turned from NAV 1 toward FPL (once
five clicks, once two, so on FPL 0 or CAL 1). The same Direct To on a plan without the STAR (19 rows) passed FPL 0 and
CAL 1 without error, and Direct Tos to waypoint 2 or to the last waypoint of the STAR plans passed too. After each
relaunch FPL 0 came back with its en route waypoints and **without the STAR**.

## Not determined

- Whether `D Base Expire` repeats when the cursor goes on again on the same page soon after.
- Whether the from waypoint of an active plan leg (rather than a Direct To target) blocks the overflow deletion; only
  a Direct To to waypoint 2 (refused) and to the last en route waypoint (1 or 2 deleted) were run.
- Whether CAL 1's Fpl trip starts at waypoint 1 or at the active waypoint; whether approach legs enter the ESA.
- The trigger of `WPT %5.5s Deleted` and `Other WPTs Deleted`; the use of ` %9s %4s ` and of the eight-cell
  `IAF`/`FAF`/`MAP`/`MAHP` labels.

## Left behind

FPL 0 empty, nothing active (the Direct To canceled with an empty Direct To), FPL 1 and FPL 2 deleted again (created
in this session), the user waypoint `Q` deleted again, CAL 1/2 back to `Wpt` mode, GS 000, FF 000; SET 1 N 0 E 0; the
trainer running maximized on NAV 1, knob pushed in (`final.png`).

## Follow-up (same day): the adjacent IAF while active, and APT 8's cursor stops

A second short check (about 35 minutes) for the coordinator's two follow-up questions, same rules. The plans were
kept in FPL 2 (`BAE C29 UG KUGN`) and FPL 3 (`ADAME UG KUGN`) and activated with `Use?`; messages were read and
cleared before each load. Screenshots `fa1-*`, `fa2-*`, `fa3-*`, `fb-*`.

### A. The adjacent duplicate when it is active (high, one run each)

**(1) Direct To the plan's `UG` from its FPL 0 row** (FPL 0 `BAE C29 UG KUGN`, aircraft at N 0 E 0). Before: NAV 1
row 0 the Direct To symbol col 14, the arrow col 15, `UG` col 17; FPL 0 one arrow on `3:UG`; status column `UG`
(`fa1-nav1-dto-ug.png`, `fa1-fpl0-before.png`). Load of KUGN NDB 23 (`fa1-load-*`):
- **not refused**, no question, no scratchpad; FPL 0 at once: `1:BAE 2:C29 [3 UGi 4 UGf 5 RW23m *NO WPT SEQ 6 UGh]
  7:KUGN`, the en route `UG` gone;
- the status column changed from `UG` to **`UGi`** between 1.0 and 1.6 s after the ENT; FPL 0 one arrow on `3 UGi`;
  NAV 1 row 0 **Direct To symbol col 14, arrow col 15, `UGi` col 17**, DTK 310 (was 317) (`fa1-nav1-after.png`). So the
  Direct To moved over to the approach's IAF, with the suffix;
- messages (`fa1-msg.png`): `*GPS Course is 310°`, `*UG    Deleted` / ` From FPL 0`.

**(2) The plan leg to the en route `UG` active.** At N 0 E 0 the 89 always picked the leg `UG` to `KUGN`, also for
`ADAME UG KUGN`, so the aircraft was put on the leg with SET 1 (N 42°13.00' W 87°46.00', between ADAME and UG, GS 0).
After `Use?` of `ADAME UG KUGN`: FPL 0 leg bracket `1:ADAME` to `2:UG`, NAV 1 row 0 `ADAME` col 8, arrow col 15, `UG`
col 17, status column `UG` (`fa2-fpl0-newpos.png`, `fa2-nav1-leg.png`). Load of NDB 23 (`fa2-load-*`):
- **not refused**, no question, no scratchpad; FPL 0 `1:ADAME [2 UGi 3 UGf 4 RW23m *NO WPT SEQ 5 UGh] 6:KUGN`;
- the status column changed from `UG` to **`UGi`** (1.6-1.9 s after the ENT); NAV 1 row 0 **`ADAME` col 8, arrow
  col 15, `UGi` col 17**, DTK 346 (was 353) (`fa2-nav1-after.png`). The plan leg stayed a plan leg, now `ADAME` to the
  approach's `UGi`; in FPL 0 the bracket runs from `1:ADAME` (leg-from glyph, col 7) through the approach header row
  (leg-bar glyph) to `2 UGi` (leg-to glyph) (`fa2-fpl0-after.png`);
- messages (`fa2-msg.png`): `*Press ALT To Set Baro` (the aircraft was now within reach of KUGN), `*UG    Deleted` /
  ` From FPL 0`. **No `GPS Course is` message** this time, although the DTK changed by 7°.

**(3) Direct To `UG` typed on the Direct To page** (same plan and position as (2); the page prefilled `UG`, the active
waypoint; CLR blanked it and `UG` was typed, then the NDB page and ENT). Before: NAV 1 Direct To symbol and `UG`, FPL 0
one arrow on `2:UG`, the same as a Direct To from the plan row (`fa3-nav1.png`, `fa3-fpl0-before.png`); a
`GPS Course is 359°` message came with it. Load (`fa3-load-*`): as in (1): not refused, the en route `UG` removed, the
Direct To moved to **`UGi`** (status column `UGi`, NAV 1 Direct To symbol, arrow, `UGi`, DTK 352;
`fa3-nav1-after.png`); messages `*GPS Course is 352°`, `*Press ALT To Set Baro`, `*UG    Deleted` / ` From FPL 0`
(`fa3-msg.png`). A typed Direct To behaved no differently from one made from the plan row.

### B. APT 8's cursor stops (high)

**APT 8 KUGN** (`NDB 23` loaded, so CRSR put the cursor on `1 NDB 23`, cells 10-18; `fb-apt8-*`):
- outer knob counter-clockwise from approach 1: the cursor goes to the **airport ident**, one cell at a time from the
  last character to the first (cell 11 `N`, then 10, 9, 8; the cell flashes), then to the mode field **`Leg`** (cells
  3-5), where it stops: further counter-clockwise clicks keep it on `Leg`;
- clockwise from `Leg`: the ident cells 8 to 11, approach 1, approach 2; **clockwise past the last approach it stays on
  the last approach** (two extra clicks, `fb-apt8-past-last.png`).

**ACT 8 KUGN** (reached by the ACT scan; `fb-act8-*`): counter-clockwise from approach 1 the cursor goes **straight to
`Leg`** (the ident `KUGN` is not a stop on ACT 8) and stops there; clockwise it stops at the last approach.

Side reading: the ACT scan (knob pulled, inner knob) steps through the approach rows as plan waypoints: `2 UGi 379`,
`3 UGf 379`, `4 RW23m T`, `5 UGh 379`, `6 KUGN 730ft` (row 0; the ident col 11).

### Left behind after the follow-up

FPL 0 empty (`Delete FPL?` with the cursor off), nothing active (the Direct To canceled), FPL 2 and FPL 3 deleted
again, SET 1 back at N 0°00.00' E 0°00.00' at 0 kt, no message, the trainer running maximized on NAV 1, knob pushed in
(`final2.png`).
