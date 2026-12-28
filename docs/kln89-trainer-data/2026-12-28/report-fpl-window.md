# KLN 89 trainer, 2026-12-28: how the flight plan pages keep their window (#644 to #648)

Hidden instances (own user data each), speed 5, original program, data bases ARCSID.DAT and STR623.DAT (only the STARs/SID of KAUW differ
from the original). Text and cursor marks read from the unit's text buffer, merged over 1.2 s so that flashing fields are complete.

**Notation:** the four rows of the page area, top to bottom, separated by ` / `; `[..]` is the field with the cursor; `(empty)` is a row without
any text. The label (`>Dis`) stands on the top row wherever nothing else is said, and is left out unless the cursor is on it (`[>Dis]`).
The distances are left out here.

**"Nothing active":** a new instance without user data that has not yet found a position shows `--.-nm` / `------`, and every plan then has no active leg.
Not every instance starts like that, and the position can appear by itself during a run (it did in the middle of A3.n1 and A4.n1). `D-> CLR ENT` does NOT give this
state with a plan and a position: it ends on the nearest leg. Most runs were therefore made with a position on SET 1 and an active leg; where
both were run (C3b, H, A3, A4, D3), the rows with the cursor on were the same.

## A. Deletions (#647)

The cursor stays on the deleted waypoint's place (the next waypoint or the blank row). The top row's INDEX stays, always.

1. **FPL 0, 5 waypoints, rows 2,3,4,5, delete 4** (A1.p1, p2; 2 runs; high)
   - `2:BAE / 3:OSH / [4:C29] / 5:FAH` -> `2:BAE / 3:OSH / [4:FAH] / 5:_____`. So 2,3,4,`5:_____`.
   - Cursor on 3 in the same window: `2:BAE / [3:OSH] / 4:FAH / 5:AUW` -> `2:BAE / [3:FAH] / 4:AUW / 5:_____` (2 runs).
   - Then CRSR off: `1:ADAME / 2:BAE / 3:OSH / 4:FAH` in these runs. That is the active leg, not the deletion: see "Cursor off" below.
2. **9 waypoints, window in the middle, the last one under a gap** (A2.p1, p2; 2 runs each; high): the top row and the gap stay.
   - Under the cursor: `3:OSH / 4:C29 / [5:FAH] / 9:DLL` -> `3:OSH / 4:C29 / [5:STE] / 8:DLL`.
   - On the top row: `[3:OSH] / 4:C29 / 5:STE / 9:IMT` -> `[3:C29] / 4:STE / 5:AUW / 8:IMT`.
   - In the second row: `3 / [4:STE] / 5:AUW / 9:LJT` -> `3:C29 / [4:AUW] / 5:GRB / 8:LJT`.
   - The gap closes by itself when it is one waypoint: `5:AUW / 6:GRB / [7:DLL] / 9:JVL` -> `5:AUW / 6:GRB / [7:IMT] / 8:JVL`.
3. **Deleting on from the end** (A3.n1, p2; 2 runs, and once on a numbered plan; high)
   - `3:OSH / 4:C29 / [5:FAH] / 6:_____` -> `3:OSH / 4:C29 / [5:_____] / (empty)` -> delete 4: `3:OSH / [4:_____] / (empty) / (empty)`
     -> delete 3, on the top row: **`[3:_____] / (empty) / (empty) / (empty)`**. Only the blank row is left, on the top row. No scroll.
   - CRSR off and on with nothing active: the rows stay, the cursor comes to `[>Dis]` beside `3:_____`.
     With an active leg (p2) CRSR off went to `1:ADAME / 2:BAE / 3:_____ / (empty)` (the deletion had changed the active leg).
   - Clicks (nothing active): from `[>Dis]` clockwise nothing more. Counter-clockwise: `[3:_____]`; `[2:BAE] / 3:_____`; `[1:ADAME] / 2:BAE / 3:_____`; `Leg`.
     Every click scrolls ONE row. Clockwise again: `[1]`, `[>Dis]`, `[2]`, `[3:_____]`, nothing scrolls, then no further stop.
   - Where the short view has two rows or more, the counter-clockwise order is blank row, waypoints, label, top waypoint, and then one row per click.
     The label is the stop after the top row, so on a blank row alone it is the last stop clockwise.
4. **Append after a short view** (A4.n1, p2; B1.p1; high): the top row stays as long as the new blank row fits.
   - `3:OSH / 4:C29 / [5:_____] / (empty)`, GRB: `3:OSH / 4:C29 / 5:GRB / [6:_____]`; the next, DLL: `4:C29 / 5:GRB / 6:DLL / [7:_____]`.
   - `4:C29 / [5:_____] / (empty) / (empty)`, RHI: `4:C29 / 5:RHI / [6:_____] / (empty)` (1 run).
5. **`DELETE STAR?` ENT** (A5, A5b, A5c; high): the index of the top row stays, and the cursor goes to the waypoint behind the STAR.
   - The header itself on the top row: `[DELETE STAR?] / 3.AAL1 / 4.BBL1 / 9:KAUW` -> **`[3:KAUW] / 4:_____ / (empty) / (empty)`** (4 runs). The place of the header
     is taken by the first row behind the procedure. It stays with the cursor off, and goes back to 1,2,3,`4:_____` when the page is left.
   - More behind it: `[DELETE STAR?] / 4.AAL1 / 5.BBL1 / 12:DLL` -> `[4:KAUW] / 5:GRB / 6:DLL / 7:_____` (2 runs).
   - Header in the second row: `3:C29 / [DELETE STAR?] / 4.AAL1 / 12:DLL` -> `3:C29 / [4:KAUW] / 5:GRB / 6:DLL` (2 runs).
   - Header in the third row: `2:OSH / 3:C29 / [DELETE STAR?] / 12:DLL` -> `2:OSH / 3:C29 / [4:KAUW] / 6:DLL` (2 runs).
   - A STAR row (not the header) on the top row cannot be: the question needs the cursor on the header, which is then on screen, and nothing of the
     procedure stands above it. `DELETE APPR?` was not run.
6. **Numbered plan** (NUM.p1, p2 and by hand; 3 runs; high): the same under the header line.
   - `Use? Inverted? / 4:FAH / [5:STE] / 6:_____` -> `Use? Inverted? / 4:FAH / [5:_____] / (empty)`; the same after CRSR off and on (the cursor then on `Use?`).
   - Delete 4 on the top row (1 run): `Use? Inverted? / [4:_____] / (empty) / (empty)`. Counter-clockwise: 3,`4:_____`; 2,3,`4:_____`; 1,2,3; the header.
   - With a gap closing: `Use? Inverted? / 2:OSH / [3:C29] / 4:FAH` -> `Use? Inverted? / 2:OSH / [3:FAH] / 4:_____` (2 runs).
   - A numbered plan has no active leg, so cursor off never moved it.
7. **Active leg 1-2, deletion at the end, cursor off** (A7.p1, p2; 4 deletions a run; high): **the short view stays.**
   - Cursor off at first `1:BAE / 2:OSH / 3:C29 / 6:AUW`; after the deletion of 6: `4:FAH / 5:STE / 6:_____ / (empty)`, the same with the cursor off and 12 s later.
   - Also `5:DLL / 6:_____ / (empty) / (empty)`. Leaving to FPL 1 and back gives `1:BAE / 2:OSH / 3:C29 / 5:DLL`.

## Cursor off and the active leg (not asked, but it explains the differences above)

- **Turning the cursor off leaves the view as it is, unless the active leg was set or changed while the cursor was on; then the view goes to the active leg** (H.p1, p2, n1, and A1, A3, A4, B1, D2, D3; medium on the
  rule, high on the readings).
  - Plan built with the cursor on (this activates leg 1-2), then CRSR: `4 / 5 / 6 / [7:_____]` -> `1:BAE / 2:OSH / 3:C29 / 6:AUW`. The same steps a second time, no edit: `4 / 5 / 6 / 7:_____` stays.
  - The same with nothing active (H.n1): `4 / 5 / 6 / 7:_____` stays the first time too.
  - Deleting a waypoint behind the active leg: the view stays (H2, H3, A7).
  - Deleting the active waypoint: the view went to the leg in 1 run (H4.p1) and stayed in the other (H4.p2), where the status column still showed the old leg (`30.2nm` / `OSH`) 5 s later, so the unit had not
    changed the leg yet.
- **The view on the active leg:** the row in front of the active waypoint on top (the FROM waypoint, or a procedure's header), but no further down than what lets the last WAYPOINT stand in the bottom row, so no blank row shows. Leg 11-12 of 20: `11 / 12 / 13 / 20`; leg 2-3 of 4:
  `1 / 2 / 3 / 4`; leg 5-6 of 6: `3 / 4 / 5 / 6`; leg 7-8 of 8: `5 / 6 / 7 / 8`. With 3 or fewer rows the blank row shows.

## B. An append (#646)

1. **The 20th en route waypoint: there is no `21:_____`** (B1q.p1, p2; 2 runs; high; and B1.p1, C2.p1, p2)
   - On a plain plan it cannot be seen: with 20 rows the top row is at most 17 on FPL 0 (18 on a numbered plan), and the entry then stands in the bottom row:
     `17:OBK / 18:ORD / 19:OSH / [20:ADAME]`, also after deleting down to `17:OBK / [18:_____]` and appending again (`17 / 18 / [19:ADAME] / 20:_____`, then `17 / 18 / 19 / [20:ADAME]`).
     After the approval `17 / 18 / 19 / [20:RFD]`, no further stop.
   - With a STAR in the plan (its waypoints count in the numbers, not among the 20) the row can be brought on screen. 18 en route waypoints, a STAR, KAUW = 19 en route; one STAR waypoint deleted for a short view:
     `23.EEL1 / [24:KAUW] / 25:_____ / (empty)`. The entry in front of KAUW is the 20th: **`23.EEL1 / [24:ADAME] / 25:KAUW / (empty)`**, no `26:_____`. CLR brings `25:_____` back. After the approval `23.EEL1 / 24:RFD / [25:KAUW] / (empty)`,
     no further stop clockwise.
   - Control with one waypoint fewer (B1p.p1, the entry being the 19th): `22.EEL1 / [23:ADAME] / 24:KAUW / 25:_____`.
   - So the blank end row goes as soon as the ENTRY makes 20, not only after its approval.
2. **Numbered plan** (NUM.p1, p2 and by hand; 3 runs; high): the next blank row shows under the entry as on FPL 0.
   - **From an EMPTY numbered plan:**

     | step | row 0 | row 1 | row 2 | row 3 |
     |---|---|---|---|---|
     | (a) cursor on the blank row | `Copy FPL 0?     ` | `  1:[_____]   >Dis` | empty | empty |
     | (b) after the first inner click | `Copy FPL 0?     ` | `  1:A[DAME]   >Dis` | `  2:_____       ` | empty |
     | BAE typed, not yet entered (1 run) | `Copy FPL 0?     ` | `  1:[BAE]     >Dis` | `  2:_____       ` | empty |
     | (c) after the first ENT | the waypoint's page, not the plan: ` BAE     116.40 ` | `BADGER          ` | `   N 43°07.01'  ` | `   W 88°17.06'  ` |
     | (d) after the second ENT | `Use? Inverted?  ` | `  1:BAE     >Dis` | `  2:[_____]       ` | empty |

     `2:_____` shows under the open entry. The header line stays `Copy FPL 0?` through the whole entry and changes to `Use? Inverted?` with the approval; never a mix. Cursor off on the empty plan the header is `Copy FPL 0?` too.
   - The second entry: `Use? Inverted? / 1:BAE / [2:ADAME] / 3:_____`; the third, in the bottom row: `Use? Inverted? / 1:BAE / 2:OSH / [3:ADAME]`, nothing scrolls; approved: `Use? Inverted? / 2:OSH / 3:C29 / [4:_____]`.
3. **An entry in front of a waypoint, plan `ADAME BAE` on FPL 0** (B3.1, B3.p1; high; numbered 1 run): all rows behind it are renumbered, the blank row too.
   - `1:ADAME / [2:BAE] / 3:_____ / (empty)` -> `1:ADAME / [2:ADAME] / 3:BAE / 4:_____`.
   - `[1:ADAME] / 2:BAE / 3:_____ / (empty)` -> `[1:ADAME] / 2:ADAME / 3:BAE / 4:_____`. CLR brings the old rows back.
   - Numbered, 3 waypoints: `Use? Inverted? / [1:BAE] / 2:OSH / 3:C29` -> `Use? Inverted? / [1:ADAME] / 2:BAE / 4:C29`: the last waypoint stays pinned and gets the new number.
   - The same on FPL 0 with a gap: `2 / 3 / [4:C29] / 5:FAH` -> `2 / 3 / [4:ADAME] / 6:FAH`.
4. **While the unit waits for the approval the plan is not on screen:** the first ENT shows the waypoint's own page (all entries; high). After the second ENT the cursor is on the row behind the entry:
   - Entry in the bottom row, at the blank end: scrolls by one: `3 / 4 / 5:GRB / [6:ADAME]` -> `4 / 5:GRB / 6:DLL / [7:_____]`.
   - Entry in the third row, at the blank end of a short view: `3 / 4 / [5:ADAME] / 6:_____` -> `3 / 4 / 5:GRB / [6:_____]`, no scroll.
   - Entry in the third row, in front of a waypoint: scrolls by one: `2 / 3 / [4:ADAME] / 6:FAH` -> `3:OSH / 4:GRB / [5:C29] / 6:FAH`.
   - Entry in the second row: `1 / [2:ADAME] / 3:BAE / 8:FAH` -> `1:ADAME / 2:AUW / [3:BAE] / 8:FAH`, no scroll (3 runs of C3b).

## C. The outer knob onto the last waypoint (#645)

1. **Numbered plan of 5** (by hand, NUM.p1, p2; 3 runs; high). Rows 1 to 3 of the page:
   - Clockwise: `Use?`; the whole header; `[1] / 2 / 5`; `[>Dis]`; `1 / [2] / 5`; `2 / [3] / 5`; `3 / [4] / 5`; **`3 / 4 / [5]`, no scroll**; `4 / 5 / [6:_____]`; no further stop.
   - Counter-clockwise: `4 / [5] / 6:_____`; `[>Dis]`; `[4] / 5 / 6:_____`; `[3] / 4 / 5`; `[2] / 3 / 5`; `[1] / 2 / 5`; the whole header; `Use?`; `Leg`.
2. **20 waypoints, no blank end** (C2.p1, p2; 2 runs; high)
   - FPL 0: `15 / 16 / [17] / 20`; `16 / 17 / [18] / 20`; `17 / 18 / [19] / 20`; `17 / 18 / 19 / [20]`; stop. Back: `17 / 18 / [19] / 20`; `17 / [18] / 19 / 20`; `[>Dis]`; `[17]`; `[16] / 17 / 18 / 20`.
   - Numbered: `16 / [17] / 20`; `17 / [18] / 20`; `18 / [19] / 20`; `18 / 19 / [20]`; stop.
3. **Inner knob on the last waypoint in the bottom row** (C3b.p1, p2, n1; 3 runs; high; numbered 1 run, the same)
   - `2:BAE / 3:OSH / 4:C29 / [5:FAH]` -> `2:BAE / 3:OSH / 4:C29 / [5:ADAME]`: no scroll, FAH and the blank row are out of view.
   - CLR: `2:BAE / 3:OSH / 4:C29 / [5:FAH]`.
   - Approved: `3:OSH / 4:C29 / 5:GRB / [6:FAH]`: scrolled by one, the cursor on the last waypoint, again in the bottom row and without the blank row. The next click gives `4 / 5 / 6 / [7:_____]`.
4. **Past `*NO WPT SEQ` in a long plan** (FPL 0, `BAE OSH`, the VOR-A of KAUW, `GRB DLL` behind it, the leg to OSH active; 1 run; a later check of the same day)
   - Clockwise from `3 AUWi / 4 AUWf / [5 RW30m] / 8:DLL`: `5 RW30m / *NO WPT SEQ / [6 AUWh] / 8:DLL` (two rows on, the last waypoint staying in the bottom row); `*NO WPT SEQ / 6 AUWh / [7:GRB] / 8:DLL`; `*NO WPT SEQ / 6 AUWh / 7:GRB / [8:DLL]`; `6 AUWh / 7:GRB / 8:DLL / [9:_____]`; no further stop.

## D. `Delete FPL?` (#648)

The rows under the question always start at waypoint 1; the last waypoint is in the bottom row. CLR draws the page as if it were newly shown.

1. **Numbered plan of 5** (by hand, NUM.p1, p2; 3 runs; high): `Use? Inverted? / 4:FAH / 5:STE / 6:_____`, cursor off; CLR: `[Delete FPL?] / 1:BAE / 2:OSH / 5:STE`; CLR: `Use? Inverted? / 1:BAE / 2:OSH / 5:STE`.
   Dropped by CRSR (1 run): the same rows, cursor off.
2. **FPL 0 with an active leg** (D2.p1, p2, D4, B1.p1, D3.1; high)
   - Leg 1-2 of 8, scrolled to the end: `6:AUW / 7:GRB / 8:DLL / 9:_____`; CLR: `[Delete FPL?] / 1:BAE / 2:OSH / 8:DLL`; CLR: `1:BAE / 2:OSH / 3:C29 / 8:DLL`.
   - **Leg 11-12 of 20 (the middle; 1 run),** scrolled to `9:HRK / 10:IMT / 11:JVL / 20:RFD`; CLR: `[Delete FPL?] / 1:BAE / 2:BJB / 20:RFD`; CLR: **`11:JVL / 12:LJT / 13:LNR / 20:RFD`**, on the active leg.
   - Leg 5-6 of 6: `4 / 5 / 6 / 7:_____`; under the question 1, 2, 6; CLR: `3 / 4 / 5 / 6`.
   - Without the question the scrolled view stays with the cursor off (15 s), and goes to the active leg when the page is left and shown again.
3. **Dropped by CRSR, OR, OL, IR, IL** (D3.1, leg 5-6 of 6; 1 run each; high): all like CLR: `4 / 5 / 6 / 7:_____` -> question over 1, 2, 6 -> `3 / 4 / 5 / 6`, the cursor off, the page stays FPL 0 (the click only drops the question).
   With nothing active (D3.n2, 1 run each, high): `4:C29 / 5:FAH / 6:STE / 7:_____` -> question over 1, 2, 6 -> `1:ADAME / 2:BAE / 3:OSH / 6:STE` with CLR, CRSR, OR, OL, IR and IL alike, and after MSG MSG too.
4. **Leaving the page instead** (D4.p1, p2; 2 runs; high): scrolled to `4 / 5 / 6 / 7:_____`; MSG MSG, or D-> and back by the knob, or D-> CLR ENT: always `1:BAE / 2:OSH / 3:C29 / 6:AUW` (leg 1-2). After the question and CLR this view is there already.

## E. CRSR with a header on the top row (#644)

1. **STAR, nothing in front** (E1.p1, p2; 2 runs; high)
   - `[CHANGE STAR?] / 1.AAL1 / 2.BBL1 / 7:KAUW`; CRSR off and on: the same, no scroll.
   - Counter-clockwise: `(empty) [>Dis] / SL1   -STAR / 1.AAL1 / 7:KAUW`. Clockwise from there: `(empty) / [CHANGE STAR?] / 1.AAL1 / 7:KAUW`; `(empty) / SL1-STAR / [1.AAL1] / 7`; `SL1-STAR / 1.AAL1 / [2.BBL1] / 7`.
   - With the empty row on top CRSR lands on the label, as known. The next counter-clockwise stop after the label is `Leg`.
   **STAR with waypoints in front** (E1b.p1, p2; 2 runs, 2 passes each; high)
   - `[CHANGE STAR?] / 3.AAL1 / 4.BBL1 / 9:KAUW`, CRSR off and on: the same.
   - Counter-clockwise: **`[2:OSH] / SL1-STAR / 3.AAL1 / 9:KAUW`: the waypoint above scrolls in and takes the cursor, not the label.** So the expectation "the label" holds only for a STAR with nothing in front.
   - Clockwise from the header: `SL1-STAR / [3.AAL1] / 4.BBL1 / 9:KAUW`, no scroll and no label stop; then `[4.BBL1]`, no scroll.
   - No label is shown while a header is on the top row.
2. **Approach** (VOR-A of KAUW behind BAE OSH; high)
   - By the active waypoint, a Direct To the first approach waypoint: `VOR-A KAUW / >3 AUWi / 4 AUWf / 6 AUWh` with the cursor off (2 runs, 2 passes each). CRSR: `[CHANGE APPR?] / 3 AUWi / 4 AUWf / 6 AUWh`, no scroll. Counter-clockwise `[2:OSH] / VOR-A / 3 AUWi / 6`, clockwise `VOR-A / [3 AUWi] / 4 / 6`.
   - By the leg OSH - AUWi (1 run, and the leg BAE - AAL1 of a STAR in A5c): the header is on the top row here too (it carries code 88 in cell 7, the middle piece of the leg symbol, see "Cursor off, addition"), not OSH. CRSR and the counter-clockwise click as above.
   - By the cursor from below, then off and on (E2.p1, 2 passes): the same.
3. **SID** (E3.p1, p2; 2 runs; high): `[CHANGE SID?] / 2 D104G / 3 D271G / 6:OSH`, CRSR off and on: the same. Counter-clockwise `[1:KAUW] / SIDAR1-SID / 2 D104G / 6:OSH`.
4. **Control** (E1b.p1, p2; 2 runs; high): `2:OSH / SL1-STAR / 3.AAL1 / 9:KAUW`, CRSR: `2:OSH [>Dis] / ...`, no scroll. Counter-clockwise `[2:OSH]`, then `[1:BAE] / 2:OSH / SL1-STAR / 9:KAUW`.
5. **The fence on the top row** (by hand and E2b.p1; 2 runs; high): `*NO WPT SEQ >Dis / 6 AUWh / 7:GRB / 8:_____`. The label stands beside the fence. CRSR lands on the label, nothing scrolls. Clockwise `[6 AUWh]`, counter-clockwise from the label `[5 RW30m] / *NO WPT SEQ / 6 AUWh / 7:GRB`.
   The fence is no stop. Going clockwise `4 / 5 / *NO WPT SEQ / [6]`, `5 / *NO WPT SEQ / 6 / [7:_____]`.

## Proposed rule for the top row (interpretation)

Think of the rows as one list: waypoints, headers, the fence, and the blank end row, which is there while the en route waypoints INCLUDING an open entry are fewer than 20. The page keeps one number, the index of the top row; n is
the number of rows it shows (4 on FPL 0, 3 on a numbered plan).

1. **Drawing:** the first n-1 rows from the top index on. The bottom row holds the last waypoint while that lies further down (the gap), otherwise the next row of the list. Rows behind the end are empty. An open entry in the bottom row is drawn itself.
2. **Edits do not touch the index.** A deletion of any kind, opening an entry and CLR leave it. After a deletion the cursor's row is never below the window, so nothing scrolls.
3. **Only the cursor moves it.** Onto a row above the top: the top becomes that row. Onto a row below the third row (FPL 0; the second of a numbered plan's three): the top becomes that row minus n-2, except on the last waypoint, which takes the bottom row (that row minus n-1), and on the blank end row (the same). An approval moves the cursor to the next row and scrolls by the same rule.
4. **CRSR on** scrolls nothing: a header on the top row gets the cursor, otherwise the label does.
5. **The index is set anew** [corrected in "Kept view, two more cases"] when the page is shown, when `Delete FPL?` is dropped in any way, and at cursor off if the active leg was set or changed meanwhile: to the row in front of the active waypoint (the FROM waypoint, or the header for a procedure's first waypoint; leg and Direct To alike), at most the row
   that puts the last waypoint in the bottom row; without an active leg, and on a numbered plan, to the first row. Under `Delete FPL?` the rows start at the first one.

**What would contradict it:** a deletion after which the top index changes with the cursor still on; a click onto the last waypoint that brings the blank row with it; a cursor off that scrolls although the status column's leg did not change; a view after CLR on `Delete FPL?` that differs from the view after leaving and returning.

**Exceptions seen to a plain "the top becomes the cursor's row":** a header alone at the start of the plan, where the label brings the empty row (E1, and the record's #634 block).

**Not settled:** whether cursor off re-anchors by the change of the leg or by a recalculation (H4, 1:1); `DELETE APPR?` and `DELETE SID?`; how the active leg inside a plan with more than one procedure anchors the view.

## Cursor off, addition

Cell 7 as the character codes of the text buffer, top row to bottom row: 87 = FROM of the active leg, 88 = the header between FROM and TO, 89 = TO, 86 = the Direct To's arrow, 20 = blank, 2A = the `*` of the fence.
"Afresh" = left to FPL 1 and back to FPL 0, cursor off, about 4 s later.

1. **A leg into a procedure's first waypoint at the plan's end: the limit holds** (K1.p1 to p4; plan BAE OSH C29, STAR SL1 at KAUW, KAUW and then the STAR's waypoints deleted from the end; leg 3-4 active, also in the guidance state)

   | plan | rows, afresh | cell 7 | runs |
   |---|---|---|---|
   | `1 2 3 header 4` | **`2:OSH / 3:C29 / SL1-STAR / 4.AAL1`** | 20 87 88 89 | 2 (p3, p4), high |
   | `1 2 3 header 4 5` | **`3:C29 / SL1-STAR / 4.AAL1 / 5.BBL1`** | 87 88 89 20 | 4, high |
   | `1 2 3 header 4 5 6` | `SL1-STAR / 4.AAL1 / 5.BBL1 / 6.CCL1` | 88 89 20 20 | 4, high |
   | the same with 7, with 7 and 8 | `SL1-STAR / 4.AAL1 / 5.BBL1 / 7.DDL1` (`8.EEL1`) | 88 89 20 20 | 4, high |

   No blank row shows in any of them. `1 2 3 header 4` after `Delete FPL?` and CLR: the same rows (2 runs).
   A Direct To the waypoint 4 of that plan: `2:OSH / 3:C29 / SL1-STAR / >4.AAL1`, cell 7: 20 20 20 86 (2 runs): the limit holds there too, and the header has no symbol.
   Scrolled to the end by the cursor, then cursor off: `3:C29 / SL1-STAR / 4.AAL1 / 5:_____` stays until the page is left (2 runs).
2. **No approach of the trainer's data base ends at the MAP** (all 106 approaches of the K airports decoded: the last leg is always the missed approach's holding point), and approach waypoints cannot be deleted. So that plan was NOT seen. The nearest cases
   (K2, VOR-A of KAUW behind BAE OSH; 2 runs, K2.p1 and p4, high):

   | plan's end | active | rows, afresh | cell 7 |
   |---|---|---|---|
   | approach | leg AUWf - RW30m (FAF to MAP) | `4 AUWf / 5 RW30m / *NO WPT SEQ / 6 AUWh` | 87 89 2A 20 |
   | approach | Direct To AUWh (MAHP) | `4 AUWf / 5 RW30m / *NO WPT SEQ / >6 AUWh` | 20 20 2A 86 |
   | approach | Direct To RW30m (MAP) | `4 AUWf / >5 RW30m / *NO WPT SEQ / 6 AUWh` | 20 86 2A 20 |
   | approach, GRB, DLL | Direct To RW30m | `4 AUWf / >5 RW30m / *NO WPT SEQ / 8:DLL` | 20 86 2A 20 |
   | approach, GRB, DLL | Direct To AUWh | **`*NO WPT SEQ / >6 AUWh / 7:GRB / 8:DLL`** | 2A 86 20 20 |

   The last line: the FENCE is the row on top, so the anchor is the list row right in front of the active waypoint, whatever that row is (waypoint, header or fence). It does not show the limit apart from the anchor, since both give that row.
   K2.p2 and p3 had no position and nothing active: always from the first row, `1:BAE / 2:OSH / VOR-A KAUW / 6 AUWh` (`8:DLL` with the two more).

Rule 5 stands as proposed, with the fence added to what can be in front of the active waypoint.

## Cell 7 of a header

For #655 and #656. Codes as in the section before (87 FROM, 88 header between, 89 TO, 86 Direct To, 2A the fence's `*`, 20 blank). Every row's cell 7 was sampled 16 times over 1.6 s in each state: the code was steady everywhere.
Plan of L1: `1:ADAME 2:BAE 3:C29 4:OSH SL1-STAR 5.AAL1 .. 10.FFL1 11:KAUW`, leg OSH - AAL1 active (2 runs, identical; high). With this plan `11:KAUW` is pinned under a gap in every reading.

| state | rows | cell 7 |
|---|---|---|
| cursor off, page shown afresh | `SL1-STAR / 5.AAL1 / 6.BBL1 / 11:KAUW` | 88 89 20 20 |
| header on the top row, `CHANGE STAR?` and `DELETE STAR?` | `[CHANGE STAR?] / 5.AAL1 / 6.BBL1 / 11:KAUW` | 88 89 20 20 |
| header in the third row, `CHANGE STAR?` and `DELETE STAR?` | `3:C29 / 4:OSH / [CHANGE STAR?] / 11:KAUW` | 20 87 88 20 |
| cursor on the FROM waypoint, top row | `[4:OSH] / SL1-STAR / 5.AAL1 / 11:KAUW` | 87 88 89 20 |
| cursor on the FROM waypoint, third row (header out of view below) | `2:BAE / 3:C29 / [4:OSH] / 11:KAUW` | 20 20 87 20 |
| cursor on the TO waypoint | `4:OSH / SL1-STAR / [5.AAL1] / 11:KAUW` | 87 88 89 20 |
| FROM out of view above | `SL1-STAR / 5.AAL1 / [6.BBL1] / 11:KAUW` | 88 89 20 20 |
| FROM and header out of view above | `5.AAL1 / 6.BBL1 / [7.CCL1] / 11:KAUW` | 89 20 20 20 |
| TO out of view below | `3:C29 / [4:OSH] / SL1-STAR / 11:KAUW` | 20 87 88 20 |
| cursor on the label, leg out of view | `1:ADAME [>Dis] / 2:BAE / 3:C29 / 11:KAUW` | 20 20 20 20 |
| **entry in front of the header, header on the top row before** | `[5:ADAME] / SL1-STAR / 6.AAL1 / 12:KAUW` | **20 20 20 20** |
| **entry in front of the header, header in the third row before** | `3:C29 / 4:OSH / [5:ADAME] / 12:KAUW` | **20 20 20 20** |
| **entry in front of the first STAR waypoint** | `4:OSH / SL1-STAR / [5.ADAME] / 12:KAUW` | **20 20 20 20** |
| CLR on each of the three entries | the rows before | the codes before |
| `Delete FPL?` | `[Delete FPL?] / 1:ADAME / 2:BAE / 11:KAUW` | (the D of the text) 20 20 20 |

- **2.** The cursor changes no symbol. The label and a visible leg together were read only with the cursor beside a waypoint row: with the header on the top row there is no label.
- **3.** An open entry blanks ALL symbols of the page, on the waypoints too.
- **4.** The FROM waypoint cannot stand in the bottom row: that row has the last waypoint or the blank row.
- **5. A STAR with an approach behind it** (L5, plan `BAE OSH STAR(3-8) VOR/D 12(9-13) KAUW`, leg FFL1 - D099Ui active; 1 run, each state passed from both sides; high): the approach's header has 88, also as `CHANGE APPR?`; the STAR's own header has nothing.
  `8.FFL1 / VOR/D 12 KAUW / 9 D099Ui / 14:KAUW`: 87 88 89 20. Afresh: `VOR/D 12 KAUW / 9 D099Ui / 10 CF12 / 14:KAUW`: 88 89 20 20. `1:BAE / 2:OSH / SL1-STAR / 14:KAUW`: 20 20 20 20.
- **6. The fence** (VOR/D 12 behind BAE OSH, waypoints behind the approach):
  - The leg MAP - MAHP could not be made active: with the aircraft on it the unit took the leg FAF - MAP (L6, L6b), and canceling the Direct To the MAHP ended on the leg MAHP - next (L6b, both runs) or on a farther leg (L6c.p2). NOT seen as a leg.
  - Direct To the MAHP with four waypoints behind it (L6c.p2, 1 run): **`*NO WPT SEQ / >7 AUWh / 8:GRB / 11:IMT`**, cell 7: 2A 86 20 20. Here the limit would allow a lower top row, so the FENCE really is the anchor. With two waypoints behind it the same top row (L6b, 2 runs; K2, 2 runs).
  - Leg MAHP - GRB active, two waypoints behind the approach: `*NO WPT SEQ / 7 AUWh / 8:GRB / 9:DLL`, cell 7: 2A 87 89 20 (2 runs). The fence is on top here by the limit alone.
  - The fence's cell 7 always holds its own `*` (2A), whatever is active.
- **7. The alert** (attribute 0x40 of the text buffer = flashing, as `flight.py` reads it for NAV 1's arrow)
  - **Only the TO symbol (89) flashes; 88 on the header and 87 do not.** Turn anticipation on, turn alert (L7, 1 run) and off, waypoint alert (L7b, 2 runs): `SL1-STAR / 3.AAL1 / ..`: codes 88 89 20 20, attributes 00 40 00 00. After the sequencing 87 89 20 20; without a turn the flashing ends there, in the turn it goes on on the new TO.
  - **A side finding: the start of the alert sets the view anew.** With the cursor off and the view scrolled by the cursor to `2:OSH / SL1-STAR / 3.AAL1 / 9:KAUW`, about 13 s at 150 kt changed nothing; 0.3 to 0.4 s after the alert began the view went to
    `SL1-STAR / 3.AAL1 / 4.BBL1 / 9:KAUW`, still on the same leg (L7b, 2 runs, high). So 87 with 88 during an alert was never on screen with the cursor off; whether the view moves with the cursor on was not read.

## Entry and alert on FPL 0

For #657, #658, #659. Plan of the alert runs: `1:BAE 2:OSH SL1-STAR 3.AAL1 .. 8.FFL1 9:KAUW`, leg OSH - AAL1 or a Direct To 3.AAL1, from 2 NM before AAL1 at 150 kt, speed 5. The page, the codes of cell 7, the flash attribute (0x40) and the guidance
state were read about every 0.1 s. Times are the unit's seconds after the start of the run. The page follows the guidance state 0.2 to 0.9 s later. `F` = the symbol flashes.

1. **Entries** (M1, 1 run, every step clear; high; plan `BAE OSH C29`). **Every open entry removes every symbol, the Direct To's arrow too, and CLR brings it back.**

   | active | entry at | rows with the entry | cell 7 before | cell 7 with the entry |
   |---|---|---|---|---|
   | leg 1-2 | the blank row (append) | `1 / 2 / 3 / [4:ADAME]` | 87 89 20 20 | 20 20 20 20 |
   | leg 1-2 | in front of 3, in front of 1 | `1 / 2 / [3] / 4:C29`, `[1] / 2 / 3 / 4:C29` | 87 89 20 20 | 20 20 20 20 |
   | Direct To 2:OSH | the blank row (append) | `1 / 2 / 3 / [4:ADAME]` | 20 86 20 20 | 20 20 20 20 |
   | Direct To 2:OSH | in front of 3, of the target 2, of 1 | as above | 20 86 20 20 | 20 20 20 20 |

2. **Plan leg, no turn anticipation, cursor ON, page scrolled to `7 / 8 / 9 / [10:_____]`**
   - **The rows do not move when the alert starts,** nor at the sequencing (M2a, M2b, 2 runs each, M2c; high).
   - Cursor off DURING the alert (8 s after its start; M2a, 2 runs, M2c 1 run, high): the view goes to the leg, `SL1-STAR / 3.AAL1 / 4 / 9`, 88 89F, at the latest 0.8 s later. At the sequencing it goes on to `3.AAL1 / 4 / 5 / 9`, 87 89.
   - Cursor off AFTER the sequencing (6 s; M2b, 2 runs, high): the view goes to the new leg, `3.AAL1 / 4.BBL1 / 5 / 9`, 87 89.
3. **Cursor off, page scrolled to `7 / 8 / 9 / 10:_____`: the start of the alert brings the view to the active waypoint in every combination** (high)

   | active | turn anticipation | what starts | view within 0.5 s | runs |
   |---|---|---|---|---|
   | plan leg | off | alert | `SL1-STAR / 3.AAL1 / 4 / 9`, 88 89F | L7b 2, M4 3, N4 1 |
   | plan leg AAL1 - BBL1 | on | alert (about 15 s before the turn) | `3.AAL1 / 4.BBL1 / 5 / 9`, 87 89F | M3c 2 |
   | plan leg OSH - AAL1 | on, a sharp turn that starts without an alert before it | the turn | `SL1-STAR / 3.AAL1 / 4 / 9`, 88 89F | M3b 1, N3 2 |
   | Direct To AAL1 | off | alert | `SL1-STAR / 3.AAL1 / 4 / 9`, 20 86F | M3a 3, N1 2 |
   | Direct To AAL1 | on | alert | the same | M3d 4, N2 2 |

   - Direct To, cursor on at the start of the alert, turned off during it (M3e, 1 run): goes to the target too, 0.9 s after CRSR.
   - **Runs without the move:** M3a.p1 and p2, M3b.p2, M3d.p2 and M4.p1 showed no reaction to the alert at all, no flashing either, while the guidance state went on. In M4.p1 the page showed `--.-nm`. The others did not record the status column. In a later run of the same
     script (M3a.p4) the status column was seen to stand still (`0.2nm AAL1` after the sequencing) with the same wrong end picture. So I take them for the trainer's page not being fed any more, as in H4.p2, not for the unit's behavior (medium). The runs with the status column recorded and
     running (N1 to N4, M3a.p3 to p5, M3d.p3 to p5, M4.q3 and q4) all moved. N4.p1 and M4.p2 are left out: a lost key had left them on ACT 1.
4. **A scroll made during the alert is kept** until the sequencing (high): M4 3 runs, M2c 1 run with a plan leg; M3a 3 runs with a Direct To.
   - Alert, view on the leg; CRSR, five clicks clockwise, CRSR: `5 / 6 / 7 / 9` with the cursor off, unchanged for 26 to 28 s of alert; 0.3 to 0.4 s after the sequencing `3.AAL1 / 4.BBL1 / 5 / 9`.
   - So the alert sets the view once, at its start (or at the first cursor off after it, when it started with the cursor on), and not again. [corrected in "Kept view, two more cases"]
5. **Flashing** (high)

   | state in the alert | rows | cell 7 | runs |
   |---|---|---|---|
   | Direct To, cursor off | `SL1-STAR / 3.AAL1 / 4 / 9` | 20 **86F** 20 20 | M6 2, N1, N2 |
   | Direct To, cursor on the header, on the target itself, on 4 | the same, `[..]` on each | 20 **86F** 20 20 | M6 2 |
   | leg, cursor on 2:OSH, the label, the header | `2:OSH / SL1-STAR / 3.AAL1 / 9` | 87 88 **89F** 20 | M5 2 |
   | leg, cursor on the TO row itself | `2:OSH / SL1-STAR / [3.AAL1] / 9` | 87 88 **89F** 20 | M5 2 |

   - The cursor makes no difference, also not on the very row. 87 and 88 never flash.
   - In a turn with turn anticipation the TO symbol goes on flashing, and after the waypoint changed in the turn the symbol of the new TO flashes. Without a turn the flashing ends 0.3 to 0.5 s after the sequencing.

**Rule 5, completed (interpretation)** [corrected in "Kept view, two more cases"]: the start of an alert, or of a turn without an alert before it, counts like a change of the active leg: with the cursor off the view is set anew at once, with the cursor on at the next cursor off. A scroll made after that stays until the next such event.
Not read: whether the turn that follows an alert sets the view once more (nobody scrolled in between), and an open entry during an alert.

## Delete FPL? during a Direct To to waypoint 1

Cursor off, page shown afresh, 2 identical runs of each case; high. Row 0 under the question is `Delete FPL?` with the whole text as the cursor. `>` = the arrow (86) in cell 7.

| plan | before | under the question | after CLR |
|---|---|---|---|
| 5 en route, Direct To 1 | `(empty) [label] / >1:BAE / 2:OSH / 5:STE` | `Delete FPL? / >1:BAE [label] / 2:OSH / 5:STE` | `(empty) [label] / >1:BAE / 2:OSH / 5:STE` |
| the same, scrolled by the cursor | `3:C29 [label] / 4:FAH / 5:STE / 6:_____` | the same | the same |
| the same, dropped by CRSR | as in the first line | the same | the same |
| 2 en route, Direct To 1 | `(empty) [label] / >1:BAE / 2:OSH / 3:_____` | `Delete FPL? / >1:BAE [label] / 2:OSH / 3:_____` | `(empty) [label] / >1:BAE / 2:OSH / 3:_____` |
| STAR first, Direct To its first waypoint | `SL1-STAR / >1.AAL1 / 2.BBL1 / 7:KAUW`, no label | `Delete FPL? / SL1-STAR / >1.AAL1 / 7:KAUW`, no label | `SL1-STAR / >1.AAL1 / 2.BBL1 / 7:KAUW`, no label |
| the same, the empty row brought by the cursor | `(empty) [label] / SL1-STAR / >1.AAL1 / 7:KAUW` | the same as the line above | the same as the line above |

(`[label]` = `>Dis` stands on that row; it is not the cursor here.)

- **The empty row is never there under the question.** The rows start at the list's first row, and the label is beside waypoint 1, where it hides that row's distance. The arrow shows.
- After the question the empty row is back for a Direct To to an en route waypoint 1. With a STAR first the Direct To view starts at the header and has no empty row; the one the cursor had brought is gone.
- By-catch, two or five en route waypoints with an off-plan Direct To (Q1.p1 to p4, Q2.p2, p4): no empty row, `1:BAE / 2:OSH / 3:C29 / 5:STE`, under the question `1 / 2 / 5`, after CLR as before.

## Kept view, two more cases

`[label]` = `>Dis` stands on that row.

1. **An entry in front of waypoint 1 during a Direct To to waypoint 1** (plan `BAE OSH C29 FAH STE AUW GRB`, DLL entered; high)

   | step | rows | cell 7 | runs |
   |---|---|---|---|
   | Direct To 1, cursor off | `(empty) [label] / >1:BAE / 2:OSH / 7:GRB` | 20 86 20 20 | 4 |
   | cursor on 1 | `(empty) / [>1:BAE] / 2:OSH / 7:GRB` | 20 86 20 20 | 4 |
   | entry open | `(empty) / [1:ADAME] / 2:BAE / 8:GRB` | 20 20 20 20 | 4 |
   | **approved, cursor on** | `(empty) [label] / 1:DLL / [>2:BAE] / 8:GRB` | 20 20 86 20 | 4 |
   | **cursor off** | **`1:DLL [label] / >2:BAE / 3:OSH / 8:GRB`** | 20 86 20 20 | 2 (R1) |
   | 6 s later, cursor on and off, page left and shown again | the same | 20 86 20 20 | 2 |

   - The empty row stays while the cursor is on and is GONE with the cursor off.
   - For about 1 s after the approval the arrow is still at row 1 (`>1:DLL`) and then moves to 2:BAE.
   - With a scroll before the cursor goes off (R2, 2 runs): clockwise the first click takes the empty row away (`1:DLL / >2:BAE / [3:OSH] / 8:GRB`), and counter-clockwise it does not come back: `[1:DLL] / >2:BAE / 3:OSH / 8:GRB`, then `Leg`. Cursor off: the same rows.
   - The status column shows the Direct To's `23.6nm` / `BAE` throughout; the Direct To is not dropped.
2. **An alert that ends without a sequencing** (leg OSH - AAL1, no turn anticipation; the alert ended by taking the speed down to 15 kt, or by moving the aircraft 8 NM away from the waypoint; the leg stays; the status column ran in all runs used; high)

   | the alert starts with | it ends with | then | rows | runs |
   |---|---|---|---|---|
   | cursor on, scrolled | cursor on | cursor off 6 s after the end | **`7 / 8 / 9 / 10:_____` stay** (10 s watched) | S1 2, S2 3 |
   | cursor off (view on the leg); then scrolled by the cursor, cursor off: `5 / 6 / 7 / 9` | cursor off | - | **the view goes to the leg when the alert ENDS: `SL1-STAR / 3.AAL1 / 4 / 9`**, 88 89, 0.5 s after the end | S3 2, S4 3 |
   | cursor off (view on the leg); then cursor on, scrolled to the end | cursor on | cursor off 6 s after the end | **the view goes to the leg** | S5 2 |

   Left out: S1.p1 (a lost key, page ACT 1) and S3.p1 (the status column stood still at `37.9nm OSH`).

**Rule 5, corrected (interpretation).** The section before says that the START of an alert sets the view and that a pending change is carried out at the next cursor off. That is not quite it. What fits every reading: the page remembers the active waypoint and whether there is an alert AS IT WAS WHEN IT LAST DREW WITH THE CURSOR OFF.
While the cursor is off, or when it goes off, it compares them with the present ones, and only if they differ the view is set anew. So
- the END of an alert sets the view just like its start (S3, S4);
- an alert that starts and ends while the cursor is on leaves no trace (S1, S2): the state is the same as before;
- an alert that was already drawn with the cursor off and ends while the cursor is on does count (S5). This case was predicted from the rule before it was run;
- an edit that only moves the active waypoint to another number counts too (R1).
Contradicting it would be: a cursor off that moves the view although leg and alert are the ones of the last cursor off. Not read: whether alert -> turn counts as a change, and a leg that changes and changes back while the cursor is on.

## Covering pages, and the course field

### A. Pages that cover a flight plan page (#665)

Plan `1:BAE 2:OSH 3:C29 4:FAH 5:STE 6:AUW 7:GRB`, leg 1-2 active; FPL 1 is a copy. Status column in every reading of a plan page: `30.2nm` / `OSH` / `Leg`, and `FPL 0`, `FPL 1` or, with the cursor on, `*CRSR*`.

| page and cursor | before | covered by | uncovered | cursor | runs |
|---|---|---|---|---|---|
| FPL 0, off | `5:STE / 6:AUW / 7:GRB / 8:_____` | NRST NRST; NRST CLR; D-> CLR CLR; D-> MSG MSG; D-> NRST NRST; D-> CRSR and knob right, left | **`1:BAE / 2:OSH / 3:C29 / 7:GRB`** (the active leg) | off | 2 to 3 each, high (MSG MSG: the runs of D.4) |
| FPL 0, ON at `[8:_____]` | `5 / 6 / 7 / [8:_____]` | MSG MSG; NRST NRST; NRST CLR; D-> CLR CLR; D-> MSG MSG; D-> NRST NRST | **`5 / 6 / 7 / [8:_____]`**, the same rows | **still on, on the same field** | MSG, NRST 2 to 3, the others 1; high |
| the same, then CRSR | | | `5 / 6 / 7 / 8:_____` stay | off | as above |
| FPL 1, off | `Use? Inverted? / 6:AUW / 7:GRB / 8:_____` | all of the above and MSG MSG | **`Use? Inverted? / 1:BAE / 2:OSH / 7:GRB`** (the first rows) | off | 2 to 3 each, high |
| FPL 1, ON at `[8:_____]` | `Use? Inverted? / 6 / 7 / [8:_____]` | as for FPL 0 | **the same rows** | **still on, on the same field** | MSG, NRST 2 to 3, the others 1; high |
| the same, then CRSR | | | `Use? Inverted? / 6 / 7 / 8:_____` stay | off | as above |

- **ALT** (1 run per case, high): ALT opens ALT 1 with the cursor on `BARO:`, a second ALT opens ALT 2, CLR and ENT do not leave the page. It has to be left by the outer knob with the cursor off (CRSR first).
    - Plan page with the cursor off before: the knob goes to the page groups beside FPL, right CAL 1, left NAV 1. It does not uncover the plan page.
    - Plan page with the cursor ON before: a click right uncovers it with the same rows and the cursor on the same field (`[8:_____]`, already the last stop); a click left uncovers it AND moves the cursor one stop: `5 / 6 / [7:GRB] / 8:_____`. The same on FPL 1.
- **D->, CRSR, then the outer knob** acts likewise: cursor off beneath, a click right shows CAL 1 and a click left from there FPL 0 anew; cursor on beneath, the click uncovers the plan page and acts on its cursor.
- In short: the plan page is drawn anew when it is uncovered with its cursor off, and nothing at all is lost when its cursor was on.

### B. The course field and a readable course (#661)

**It can be brought about, by memory only.** The program still asks two routines whether the indicator's course can be read (0x40E4BC) and which course it is (0x40E4B0), from about 30 places; the PC version's routines always answer no. There is no menu, option or page for it (searched: the program's texts and these routines).
In the hidden instance the two were led to a flag and a course of our own (nothing on disk changed). The status column then showed the given course (`300`), and CRSR behaved differently, so the unit's own code for a readable course ran. That the real unit answers these routines in this way is an inference; the rest is the program's behavior.
FPL 0 with the plan above, the later part on the page (`5:STE / 6:AUW / 7:GRB / 8:_____`), OBS mode. "course" = the cursor on the three digits in the status column. The cursor field in memory agreed with the screen in every reading.

| situation | cursor afterwards | rows | runs |
|---|---|---|---|
| course not readable, CRSR (control) | on the course | `5 / 6 / 7 / 8:_____`, no scroll | 4, high |
| **cursor on the course, the course becomes readable** (read 0.3 s and 3 s later) | **stays on the course**; the digits change to the indicator's `300` | **`5 / 6 / 7 / 8:_____`, nothing moves** | 7, high |
| then the inner knob | on the course, the course does not change | the same | 2 |
| then the outer knob clockwise | on the top row's waypoint, `[5:STE]` | the same | 4 |
| then counter-clockwise again, readable (the same as not readable, see the control below) | does not go back to the course: `[4:FAH]`, `[3:C29]` ..., the rows scroll | `[4:FAH] / 5 / 6 / 7:GRB` | 2 |
| CRSR off from the course, CRSR on, readable | on the label (`5:STE [>Dis]`) | the same | 2 |
| **readable from the start, CRSR in OBS mode** | **on the label, as in Leg mode** (cursor field 1) | `1:BAE [>Dis] / >2:OSH / 3:C29 / 7:GRB` | 2, high |
| the same, counter-clockwise to the end | stops at waypoint 1; the course is no stop | the same | 2 |
| readable, cursor off, the OBS key pressed in Leg mode | stays OFF (not readable: goes onto the course) | the scrolled view is set anew: `1:BAE / >2:OSH / 3:C29 / 7:GRB` | 2 |
| readable, cursor on `[8:_____]`, OBS key to Leg and back to OBS | stays on `[8:_____]` | stay | 2 |
| not readable again, cursor on the label | stays on the label; CRSR off and on: on the course | stay | 2 |

- On NAV 1 the same: the cursor stays on the course when it becomes readable; the outer knob leaves it for line 2 and does not come back; CRSR then lands on line 2 (3 runs).
- By-catch: Leg to OBS mode counts as a change for the kept view: after OBS (cursor goes onto the course, rows stay) the cursor off shows the active waypoint's rows.
- By-catch: right after the OBS KEY put the cursor on the course over FPL 0, the first outer click does nothing, readable or not (5 of 5 runs); after CRSR put it there the first click works. Perhaps a trainer defect.

### Control: the outer knob from the course when it is NOT readable

O5 to O7; the two runs were identical in every reading; high. OBS mode, the cursor put on the course by CRSR, one click per arrow. Plan of O5 as above.

| page | on the course (CRSR) | one click clockwise | then one click counter-clockwise |
|---|---|---|---|
| scrolled to the end | `5:STE / 6:AUW / 7:GRB / 8:_____` | **`[5:STE] / 6:AUW / 7:GRB / 8:_____`, no scroll** | **`[4:FAH] / 5:STE / 6:AUW / 7:GRB`**, one row up, NOT the course; then `[3:C29]`, `[2:OSH]` |
| scrolled to the middle | `4:FAH / 5:STE / 6:AUW / 7:GRB` | `[4:FAH] / 5:STE / 6:AUW / 7:GRB` | `[3:C29] / 4:FAH / 5:STE / 7:GRB`; clockwise from there the label, 4, 5 as usual |
| the view on an active waypoint further down (Direct To 5), not scrolled by hand | `4:FAH / >5:STE / 6:AUW / 7:GRB` | `[4:FAH] / >5:STE / 6:AUW / 7:GRB` | `[3:C29] / 4:FAH / >5:STE / 7:GRB` |
| page at its top | `1:BAE / >2:OSH / 3:C29 / 7:GRB` | `[1:BAE]`, no scroll | back on the course (O1, 2 runs) |
| a STAR's header on the top row | `SL1-STAR / 3.AAL1 / 4.BBL1 / 9:KAUW` | **onto the header: `[CHANGE STAR?] / 3.AAL1 / 4.BBL1 / 9:KAUW`**; the next click `[3.AAL1]` | `[2:OSH] / SL1-STAR / 3.AAL1 / 9:KAUW` |
| `*NO WPT SEQ` on the top row | `*NO WPT SEQ / 6 AUWh / 7:GRB / 8:_____` | **onto the fence's row: the underline in cells 11 to 15 of `*NO WPT SEQ`**, no scroll | `[5 RW30m] / *NO WPT SEQ / 6 AUWh / 7:GRB` |

- So the click goes to the top row on the page, whatever it is, exactly as in the readable case. The course is reached again only from waypoint 1 at the top of the list, and only when it is not readable.
- The fence takes the cursor in no other way that was seen (from the label counter-clockwise the cursor goes to 5 RW30m); I take this one for a trainer defect: the field of the top row is taken without a look at what the row is. What CLR, ENT and the inner knob do there was not tried.
- **Leg mode:** the cursor comes to `Leg` only by walking up, and every step up scrolls to that row, so the page is at its top by then: `1:BAE / 2:OSH / 3:C29 / 7:GRB`, clockwise `[1:BAE]` (2 runs). No way was found to have the cursor on `Leg` over a scrolled page: CRSR lands on the label, and the OBS key with the cursor on the course turns the cursor off. So Leg mode says nothing for or against the rule.
- **The reading of 2026-12-08 does not contradict this.** Its table says "row 1 (empty plan and a plan)". The plan was `A C29 BJB`, three waypoints, which fit on the page with the blank row; the screenshots `q14-fplp-obs-1.png` and `q14-fplp-or-1.png` show `1:A / 2:C29 / 3:BJB / 4:_____` before and after the click. The page was at its top, where the top row and row 1 are the same.
  The record's sentence "goes to the field that follows `Leg` in Leg mode (... FPL 0 row 1)" is a generalization from that.

## The cursor under covering pages

Plan `1:BAE 2:OSH 3:C29 4:FAH 5:STE 6:AUW 7:GRB`, leg 1-2 active. The cursor's field in memory was read with every screen and agreed. All high; 2 identical runs except where noted.

1. **An open entry and the delete question on FPL 0: closed, with the cursor still on the row**

   | open | covered by | afterwards |
   |---|---|---|
   | `1:BAE / 2:OSH / [3:AF] / 8:GRB` (two characters typed) | MSG MSG; NRST NRST; NRST CLR; D-> CLR CLR | `1:BAE / 2:OSH / [3:C29] / 7:GRB`, the leg symbols back |
   | `4:FAH / 5:STE / [6:AF] / 8:GRB` (page scrolled) | the same four | `4:FAH / 5:STE / [6:AUW] / 7:GRB`, the page still scrolled |
   | `4:FAH / 5:STE / [Del AUW ?] / 7:GRB` | the same four | `4:FAH / 5:STE / [6:AUW] / 7:GRB`; nothing deleted, the question gone |

   An inner click afterwards opens a new entry (`[6:ADAME]`), so the old one is really gone and nothing of it is kept.
2. **CRSR on the message page over FPL 0: it closes the message page and acts on the cursor of the page beneath** (3 runs)

   | beneath | MSG, then CRSR |
   |---|---|
   | cursor ON, `5:STE / 6:AUW / 7:GRB / [8:_____]` | FPL 0 with the cursor **OFF** and the view anew: `1:BAE / 2:OSH / 3:C29 / 7:GRB` |
   | cursor OFF, `5:STE / 6:AUW / 7:GRB / 8:_____` | FPL 0 with the cursor **ON, on the label**, and the SCROLLED rows: `5:STE [>Dis] / 6:AUW / 7:GRB / 8:_____` |

   - The rows are the opposite of what MSG MSG gives (cursor on: scrolled rows kept; cursor off: view anew). So the page is drawn by the cursor state it has AFTER the key: uncovered with the cursor off it is set anew, uncovered with the cursor on it is not.
   - A second CRSR is an ordinary one on FPL 0: `1:BAE [>Dis] / 2:OSH / 3:C29 / 7:GRB`.
3. **Other pages with the cursor on, under MSG MSG and under NRST NRST: the cursor is on afterwards, on the same field, everywhere**

   | page, field | runs |
   |---|---|
   | NAV 1 line 2; NAV 2 `>PRESENT POSN`; APT 1 ident, second character; VOR 1 ident; SET 2 date; SET 5 `Entry:`; CAL 1, second stop; CAL 3 `Time`; OTH 2 first satellite row; OTH 3 `ETA:` | 2 each per cover |
   | APT 8 list of KAUW, the second approach | 1 per cover |

   Half typed:
   - APT 1, ident `12` typed over `02C`: afterwards the cursor on the same (second) character, the ident `10C` with its data. That is the last airport the unit had found while typing, not the one before the entry. Same under MSG MSG, NRST NRST, NRST CLR and D-> CLR CLR.
   - SET 1, latitude `N 1_...` typed: afterwards the old `N 43°30.00'`, the cursor on the latitude (2 runs, MSG MSG).
4. **The OBS key, OBS mode to Leg mode**

   | cursor on | course not readable | course readable (memory flag) |
   |---|---|---|
   | FPL 0, row 1, row 3 or the label (page at its top) | cursor **OFF** | cursor **stays on** the row or label |
   | FPL 0, row 7: `4:FAH / 5:STE / 6:AUW / [7:GRB]` | cursor **OFF**, view anew `1:BAE / 2:OSH / 3:C29 / 7:GRB` | cursor **stays on** `[7:GRB]`, rows stay |
   | NAV 1 line 2 | stays on | stays on |

   The unreadable column repeats the record of 2026-12-08 (4 of 4 there).

### `DELETE STAR?` under a cover, and the knobs on the message page

2 identical runs each; high.

5. **`DELETE STAR?` STAYS** (plan `BAE OSH SL1-STAR 3-8 9:KAUW`), unlike the delete question of a waypoint, which is gone after every cover (point 1).

   | before | covered by | afterwards |
   |---|---|---|
   | `[DELETE STAR?] / 3.AAL1 / 4.BBL1 / 9:KAUW` (header on the top row) | MSG MSG; NRST NRST; NRST CLR; D-> CLR CLR | the same rows, `[DELETE STAR?]`, the cursor on it |
   | `1:BAE / 2:OSH / [DELETE STAR?] / 9:KAUW` (header in the third row) | the same four | the same rows, `[DELETE STAR?]`, the cursor on it |

   CLR afterwards gives `[CHANGE STAR?]`, so it is the live field and not a stale picture. The D-> page offered `OSH`, not a STAR waypoint. ENT was not pressed.
6. **A knob click on the message page over FPL 0 closes it AND acts on the page beneath, with the same click** (cursor ON beneath, page scrolled)

   | click | beneath `5:STE / 6:AUW / 7:GRB / [8:_____]` | beneath `[5:STE] / 6:AUW / 7:GRB / 8:_____` |
   |---|---|---|
   | outer left | `5 / 6 / [7:GRB] / 8:_____` | `[4:FAH] / 5 / 6 / 7:GRB` |
   | outer right | `5 / 6 / 7 / [8:_____]` (already the last stop; the page is closed all the same) | `5:STE [>Dis] / 6 / 7 / 8:_____` |
   | inner right | an entry open: `5 / 6 / 7 / [8:ADAME]` | `[5:ADAME] / 6:STE / 7:AUW / 8:GRB` |
   | inner left | an entry open: `5 / 6 / 7 / [8:91C]` | `[5:91C] / 6:STE / 7:AUW / 8:GRB` |
   | CLR, ENT | nothing: the message page stays, and MSG brings the page back unchanged | the same |

   - Cursor OFF beneath: outer left NAV 1, outer right CAL 1, inner right FPL 1: the click turns the page from FPL 0.
   - Messages: the first MSG of a run showed two messages (`*User Data Lost`, `*User Data Base Lost`) on ONE page; the outer left click on it closed it at once. In all later cases the page read `No Message`. More messages than fit on one page were not brought about, so whether a knob click then pages through them is not known.

## OBS mode and the kept view

Runs Z1 at rest; Z3, Z3b, Z3c and Z4 flown, 150 kt toward 2:OSH, no turn anticipation. Plan `1:BAE 2:OSH 3:C29 4:FAH 5:STE 6:AUW 7:GRB`, leg 1-2 active, the course set on the unit. "scrolled" = `5:STE / 6:AUW / 7:GRB / 8:_____`; "anew" = `1:BAE / 2:OSH / 3:C29 / 7:GRB`; "course" = the cursor on the digits of the status column.

| # | case | rows while the cursor is on the course or `Leg` | rows with the cursor off | runs |
|---|---|---|---|---|
| 1 | Leg mode, scrolled, cursor OFF, OBS key; CRSR 5 s later | **scrolled, they stay** | **anew** | 2, and O1, O3, O4 (7): high |
| 2 | the same, cursor ON `[8:_____]` when the OBS key is pressed | **scrolled, they stay** (the cursor leaves row 8 for the course) | **anew** | 2, high |
| - | control: OBS mode, view already drawn with the cursor off in OBS mode, scrolled, CRSR (course), CRSR | scrolled | **scrolled** | 4, high |
| 3 | OBS mode, course over the scrolled page, the alert starts | **scrolled, they do not move** (8 s) | cursor off in the alert: **anew**, 0.8 s later | 2, high |
| 3b | the same, the alert starts AND ends under the course | scrolled | cursor off 5 s after its end: **scrolled** | 4 of 5, medium-high |
| 3c | OBS mode, scrolled, cursor OFF, the alert starts | - | **anew** | 4, high |
| 3d | then scrolled during the alert, cursor off, the alert ends | - | scrolled until the end, then **anew** | 3, high |
| 4 | Leg mode, cursor on `Leg`, page at its top; alert and sequencing to leg 2-3 | **`1 / 2 / 3 / 7`, they do not move**; the symbols do: 87 89 20 20 becomes 20 87 89 20 | **`2:OSH / 3:C29 / 4:FAH / 7:GRB`**, 0.1 to 0.2 s later | 2, high |
| 5 | OBS mode, scrolled, cursor OFF, OBS key to Leg; a plan leg active before OBS mode | - | **anew** at once | 2, high |
| 5b | the same with a Direct To 2:OSH active before OBS mode | - | **anew** at once, the arrow (86) at 2:OSH | 2, high |
| 5c | OBS mode, course over the scrolled page, OBS key to Leg (turns the cursor off) | - | **anew** | 2, high |
| 6 | Direct To 2:OSH in Leg mode, scrolled, cursor OFF, OBS key, then CRSR | **scrolled, they stay** | **anew** | 2, high |

- In 5b and 6 the active waypoint, its number, the Direct To's arrow (86 in both modes) and the alert are the same before and after. So the MODE itself is part of what is compared.
- A cursor on the course or on `Leg` is a cursor that is on: the rows do not move, as with a cursor on a row.
- **Two runs that do not fit at first sight:**
    - Z3b.p2: the alert had ended in the guidance state 5 s before the cursor went off, but the page then went anew, with the arrow FLASHING, and it still flashed 5 s later. The page had not been told of the end of the alert. For what the page knew, the state differed, so this fits the rule if it is read with the page's own copy of the alert (the flashing arrow).
    - Z3c.p3: the view went anew at 6.6 s, before the alert, with nothing changed in the guidance state. The status column of that run stood still and jumped (`1.8nm` from 6.6 s to 17 s, `1.3nm` to the end), so its page ran late; the mode change just before the run is the likely late event. Low value either way. Z3c.p1 stood still from the start and is not counted.

**The completed rule (interpretation).**
1. The page remembers three things as they were when it last drew with the cursor off: the active waypoint (its number in the plan), whether there is an alert (or turn), and the mode, Leg or OBS.
2. While the cursor is off it compares them all the time; when the cursor goes off, by CRSR or by the OBS key, it compares them then. If any one differs, the view is set anew: on the row in front of the active waypoint, at most the row that puts the last waypoint in the bottom row.
3. While the cursor is on, wherever it is (a row, the label, a header, `Leg`, the course), nothing is compared and the rows move by the cursor alone. A change that is undone before the cursor goes off leaves no trace.
4. Showing the page (from another page, or uncovered with the cursor off) and dropping `Delete FPL?` set the view anew in any case.
5. Whether the active waypoint is reached by a leg or by a Direct To was not tested as a thing of its own, since a Direct To cannot be made without leaving the page.

**It would be contradicted by:** rows that move while the cursor is on the course, on `Leg` or on a row without a click; a cursor off that sets the view anew although waypoint, alert and mode are those of the last cursor off (with a page that runs, see Z3c.p3); a cursor off after a mode change, or after the start of an alert that still lasts, that keeps the scrolled rows; an OBS key with the cursor off and the course readable (O2) or back to Leg (5) that keeps them.

### OBS OBS, and `Delete FPL?` under the Direct To page

Runs AA1 (OBS OBS, course not readable), AA3 (the same from the state OBS OBS leaves), AA4, AA5 (course readable, by the memory flag), AA2 (`Delete FPL?`). Words as in the section before: scrolled = `5:STE / 6:AUW / 7:GRB / 8:_____`, anew = `1:BAE / 2:OSH / 3:C29 / 7:GRB`.

**What OBS OBS leaves behind** (all runs): in cell 7 of FPL 0 the arrow (20 86 20 20) as for a Direct To, no FROM; but on NAV 1 `> OSH` with the arrow alone (cells 14, 15: 20 86), where a real Direct To has its symbol before the arrow (85 86) and a leg shows `BAE > OSH`. So it is a third state, neither the leg nor the Direct To, called "to OSH only" here.

| course | active before | cursor when OBS OBS is pressed | cursor after the second OBS | rows then | after CRSR off | runs |
|---|---|---|---|---|---|---|
| not readable | plan leg 1-2 | on row 8 | OFF (by the key) | **anew** | - | 2, high |
| not readable | plan leg 1-2 | off | off (the first OBS had put it on the course) | **anew** | - | 2, high |
| not readable | Direct To 2 | on row 8; off | off | **anew** | - | 2 each, high |
| not readable | "to OSH only", so that NOTHING differs afterwards | on row 8; off | off | **anew** | - | 6 and 5, high |
| readable | "to OSH only", nothing differs afterwards | on row 8 | on row 8 | scrolled | **scrolled** | 6, high |
| readable | the same, OBS pressed once (mode OBS at the cursor off) | on row 8 | on row 8 | scrolled | **anew** | 6, high |
| readable | the same, OBS not pressed | on row 8 | on row 8 | scrolled | scrolled | 6, high |
| readable | **plan leg 1-2, "to OSH only" afterwards** | on row 8 | on row 8 | scrolled | **anew** | 6, high |
| readable | **Direct To 2, "to OSH only" afterwards** | on row 8 | on row 8 | scrolled | **anew** | 6, high |

- **The kind of guidance counts by itself:** with the same waypoint, the same number, the same mode and no alert, leg against "to OSH only" and Direct To against "to OSH only" set the view anew. A leg against a real Direct To was not read directly; both differ from the third state.
- **The mode counts by itself** ("to OSH only", OBS pressed once). The cases 5b and 6 of the table before do not show that alone, because the kind changes there too.
- **The OBS key that ends OBS mode and turns the cursor off sets the view anew in any case,** also when nothing differs (11 of 11). That contradicts what I had named as a contradiction of the rule, so the rule needs an exception. A possible reason: the page is drawn once with the cursor off while the mode is still OBS, and then again in Leg mode, which are two changes. Not proven.

**`Delete FPL?`, then the Direct To page** (AA2, 2 runs each; high). Active waypoint 4:FAH, once as leg 3-4 and once as a Direct To; FPL 0 scrolled to `5 / 6 / 7 / 8:_____`, cursor off; CLR: `[Delete FPL?] / 1:BAE / 2:OSH / 7:GRB`; D-> (it offers `FAH`).

| back by | rows | cursor |
|---|---|---|
| CLR CLR; NRST NRST; MSG MSG; CRSR and one click right | **`3:C29 / 4:FAH / 5:STE / 7:GRB`**, the view on the active waypoint, the question gone | **off** |
| without D->: NRST NRST; MSG MSG | the same | **off** |

- So the question goes under every cover, and its cursor with it, unlike `DELETE STAR?` (stays) and `Del XXXXX ?` (the question goes, the cursor stays on the row).
- One click right on the Direct To page with its cursor off showed FPL 0 and did not turn the page to CAL 1 (4 of 4), unlike with FPL 0's cursor off and no question (CAL 1): the click was used up by dropping the question.

**The rule, corrected (interpretation):** the page remembers from its last drawing with the cursor off (1) the active waypoint's number, (2) the kind of guidance: leg, Direct To, or to the waypoint only, (3) alert or none, (4) the mode. It compares all four while the cursor is off and when CRSR turns it off; any difference sets the view anew.
Independently of the comparison the view is set anew by: showing or uncovering the page with the cursor off, dropping `Delete FPL?` by any key or cover, and the OBS key where it turns the cursor off.
