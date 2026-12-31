# What a covered page looks like after the cover is gone: KLN 89 trainer and AVsoftech KLN 90B trainer, 2026-12-31

Every result is SEEN (KLN 89: the unit's text buffer and attributes in hidden instances at speed 10; KLN 90B: screenshots of the VM).
Nothing was read in the program. Inferences are marked. "MSG" = MSG until the message page is gone (always two presses here).
"NRST" = NRST, CLR. "D->" = D->, CLR until gone. "ALT" = ALT three times (KLN 90B: twice).
Runs: one per case and cover unless a number stands there. The raw logs (the .txt files named in the headings) are not in the repository; they have, per case, the keys, the screen before
and after, and the cursor (`e`/`u` = cursor, `r` = reverse, row and column counted from 0).

## Part 1: KLN 89

### 1.1 Waypoint pages (g1_*.txt, g1n_*.txt, g9_s.txt)
APT 1, APT 3, VOR 1, VOR 2, NDB 1, NDB 2, INT 1, INT 2, four states times four covers each: the four covers gave the same screen in every state.
- Cursor on, ident unchanged: the same page, the cursor on the same character.
- Cursor on, partial ident that matches: the matched waypoint and the cursor stay.
- Cursor on, ident without a match: the ident goes, the page and page number stay, the cursor stays on the same CHARACTER POSITION.
- Cursor off, ident without a match: the ident goes, the page and page number stay, no cursor.
- The ident that comes back is THE LAST ONE MATCHED WHILE TYPING, not the one before the entry:
  AUW, B (BAE matches), B8 (nothing): BAE. AUW, M (MNM), O (OBK), O8: OBK. AUW, B (BAE), A (AUW), AR: AUW. KAUW, KM (KMDZ), "KM ": KMDZ.
  AIG, G (GM), GI: GM. 02OBK, D (D104G), DX: D104G. Each with MSG and NRST, for APT, NDB and INT with the cursor on and off.
- Control: the outer knob away and back, the inner knob, and D-> do the same (BAE). CRSR off and on alone leaves B8 as it is.
- Nearest list, rank 3 (APT, VOR, NDB, pages 1 and 2): an unchanged page keeps rank, page and cursor. RHI 3 changed to RHL: RHI 3 comes back WITH its
  rank, cursor on or off, and the pulled knob goes on to rank 4. If another waypoint was matched on the way (RHI 3, T = STE, T7), STE comes back in the
  plain layout WITHOUT a rank.

### 1.2 USR (g2b_cmp.txt, g2c.txt, g2d_cmp.txt, g2e.txt, g9_s.txt)
NO user waypoint, all four covers alike:
| State | After the cover |
|---|---|
| new ident, cursor on or off, choices shown | ident `0`, choices, cursor state and position kept (also on a choice) |
| L/L form, nothing entered, cursor on or off | form and ident kept |
| L/L form, latitude accepted | form and ident kept, LATITUDE GONE, cursor stays on the longitude; the waypoint could then not be finished with the longitude alone |
| L/L form, open or complete but not entered latitude | field blank again, cursor on it |
| R/D form, fresh / Ref accepted | kept, accepted Ref kept, cursor kept |
| R/D form, open Ref or Rad | that field blank again, cursor on it |

ONE or TWO user waypoints (the same in both), MSG and the other covers DIFFER:
| State | MSG | NRST, D->, ALT |
|---|---|---|
| new ident on the choices, cursor on ident, on a choice, or off | everything kept: ident, choices, cursor position | the last matched user waypoint (ZZA), cursor on its first character, or off |
| L/L form, fresh / latitude accepted, cursor on or off | kept, accepted latitude too | ZZA's USR 1, cursor on the same field |
| L/L or R/D form with an open entry | the form kept, only that field blank again | ZZA's page |
| R/D form, Ref accepted | kept | ZZA's USR 2, cursor on the same field |
- The creation is alive after MSG: ENT on the choice opened the form, the longitude and ENT saved the waypoint.
- Two waypoints, ZZA to ZZB (match) to ZZC (none): MSG keeps ZZC, NRST gives ZZB (the last matched).
- From USR 2 or from the nearest list the same; NRST brings back USR 2, or ZZA with its rank 1.
- Repeated: with `No Message` (several runs, two of them at real time, speed 1), with one message and with three; new idents typed at the first, the third and at several characters.
- Creation started from an ident field (D-> page, FPL 1, SET 1; idents typed `Z9`):
  - ident still open in the field: the entry is dropped; SET 1 and FPL 1 keep page and cursor, the D-> page goes.
  - choices or a form shown: exactly the tables above. The page left is a normal USR page; the entry that started it is GONE. After MSG the waypoint
    can still be finished and is saved, but then USR 1 stays, without approval, and FPL 1 is empty, SET 1 unchanged, no Direct To. Without MSG the same
    keys end in the approval and the entry goes on (three controls).

### 1.3 NRST menu and its pages (g3.txt, g3_same.txt, g6_s.txt)
At N 43.12 W 88.28 over NAV 2. Menu with the cursor on APT?, INT?, SUA?, CTR? and on `Leg`; SUA 1, SUA 2, SUA rank 2, both FSS screens, CTR, each with the cursor off
and on `Leg`; APT and VOR through the menu; the `No Nrst` answer.
| Cover | Menu | SUA, FSS, CTR | APT, VOR |
|---|---|---|---|
| MSG | kept, CURSOR ON THE SAME CHOICE | kept, page, rank and cursor on `Leg` too | kept |
| D-> | kept, the same | kept, the same | kept |
| NRST | the first NRST closes the menu (NAV 2) | menu with the cursor on APT?; CLR goes to NAV 2, the result page is gone | kept |
| ALT | dropped, NAV 2 | dropped, NAV 2 | kept |
The cursor of the menu was read in two instances for SUA? and one each for the others. CRSR and the inner knob do nothing on the menu.
`No Nrst` is only the status text: after MSG the menu shows with the cursor on the choice.

### 1.4 Direct To page and ALT pages (g5b_d.txt, g8_s.txt, g6_s.txt)
- D-> page with the cursor on (active waypoint, the page's waypoint, cleared field, open entry): MSG, NRST, ALT and D->/CLR all drop it; the page beneath shows, its cursor as it was.
- D-> page with the cursor OFF: MSG drops it. NRST, ALT, D-> and CLR do NOTHING, the page stays (2 cases). Looks like a trainer defect (inference).
- ALT 1 and ALT 2: MSG and D-> keep them, with the cursor on its field, on `Leg` or off, and with changed values. NRST and CLR go to the page beneath.
  ALT leaves the cycle; pressed again it opens with the cursor on the baro / selected altitude.

### 1.5 Other pages (g5_d.txt, g5b_d.txt, g8_s.txt, g10_s.txt, g12_s.txt)
Kept with the cursor on the same field, all four covers: NAV 1 (course, bar, `Fly`, `Leg`), NAV 2, NAV 3 `UTC`, NAV 4 (range, `Menu?`, open menu on the first and second field, changed values), APT 6,
APT 7 and APT 8 at every step (list, runway or IAF step, `ADD TO FPL 0?`, `APPROVE?` of `Add STAR And Airport`, `Replace Existing Approach`), OTH 3, OTH 4, OTH 7, SET 1, 2, 5 to 11, CAL 1, 3, 5, 7, 8, FPL 1 (`Use?`, header, a row), FPL 2 `Copy FPL 0?`, FPL 0 `CHANGE APPR?` AND `DELETE APPR?`, OBS mode with the cursor on the course or off.
SET 1 with an accepted ground speed and `Ok?` showing: kept.
Values that count at once (NAV 4 range, SET 6 length, SET 9, CAL 1 GS, CAL 3 alarm, CAL 5, CAL 7) are kept.

Exceptions:
- An OPEN ENTRY (reverse digits or ident) is dropped, the old value shows, the cursor stays on the field: NAV 2 Ref, SET 1 latitude and GS, SET 2 date and time, CAL 1 Fr, CAL 8 ident and date, OTH 3
  destination and ETA, FPL 1 insert (the inserted row goes, the cursor is on the row), APT 6 and USR 3 remark row. An accepted remark row is kept.
- `Del BAE ?` on FPL 1 / FPL 0 and `Del ZZA ?` on OTH 4 close, the cursor on their row. `Delete FPL?` closes and the cursor goes OFF.
- A numbered plan with the cursor OFF comes back scrolled to its first rows (as recorded 2026-12-28).
- ACT PAGES: MSG keeps everything (page number, the scanned waypoint, the cursor). NRST, D-> and ALT go back to ACT 1 of the ACTIVE waypoint with the cursor OFF
  (ACT 1 with the cursor on `Leg`, ACT 2 with and without the cursor, KMSN scanned on ACT 1, 2 and 3; ACT 1 `Leg` and ACT 2 twice).
- OBS on APT 1 and ALT: once of five runs the mode was back on `Leg` afterwards without a cursor; four runs kept OBS. Taken for a lost or doubled key, not reproduced.

### 1.6 Keys on the message page (g6_s.txt, 16 states times 12 keys)
- CRSR closes the message page and toggles the cursor of the page beneath, with the ident ALREADY RESTORED: VOR `B8`, cursor off: BAE with the cursor on B; cursor on: BAE, no cursor.
- The knobs close it and act on the restored page with the same click. `B8`, cursor on the second character: inner right gives `BB` (from BAE's A), inner left `B `, outer moves the cursor on BAE.
  Cursor off: inner VOR 2 of BAE, outer NDB or APT.
- Pulling the knob alone closes the message page too; the next inner click scans from BAE (BJB).
- D-> offers BAE, not the page's old ident. ALT and NRST show their page at once.
- ENT and CLR do nothing. OBS closes the message page, switches the mode, cursor on the course; the ident is restored by then.
- USR creation (one user waypoint): CRSR and the knobs act on the LIVE creation (ZZC: ZZD, ZZB, next choice). Pulled knob and one click goes to ZZA. D-> offers ZZA; D->, ALT and NRST end the creation.
- Menu: the outer knob moves the cursor from the kept choice (SUA?: FSS?, USR?); NRST closes both, NAV 2. SUA 1 and FSS: the inner knob turns their page, the pulled knob the rank, the outer knob leaves to NAV 2.
- D-> page beneath: it is gone; all keys act on the page under it.
- ALT 1: the knobs act on it (baro one click); ALT on the message page shows ALT 2.

### 1.7 Contents of the message page (g7.txt, g10_s.txt)
No message, one message, three messages: no difference (VOR and USR, cursor on and off; SUA 1 with three). After reading, the page says `No Message` and still covers the page.
A message list of MORE THAN ONE SCREEN was not produced.

## Part 2: AVsoftech KLN 90B trainer (weak evidence, third party, VM; av2.png to av18.png)
The message page was always EMPTY (black, status line `ENR-LEG MSG`). No reading with a message on it.
MSG, MSG is a plain overlay. EVERYTHING came back exactly:
| Case | After MSG, MSG |
|---|---|
| INT `KD`, `KF`; NDB `DEG`; VOR `AOL`; APT `KASQ`: ident without a match, `CREATE NEW WPT AT:`; cursor off and on | kept, cursor on the same character; the next click goes on from the typed letter |
| APT `KASH`, a match | kept |
| SUP, eight older user waypoints stored (corrected in Follow-up 2; first written as none): `2`, cursor on, off, on PRES POS? | kept; ENT created the waypoint |
| SUP, those and `2` stored: `3`, cursor on, on USER POS? | kept |
| SUP USER POS form: fresh, latitude half typed, latitude accepted, cursor on and off | kept, the half typed entry too |
| SET 1 latitude half typed; NAV 4 SEL digit; CAL 1 IND digit; NAV 5 range; cursor left and right at once | kept |
| FPL 0 row, open insert `BAJ`, `DEL KORD ?`, `DELETE FPL?` | kept |
| Approval of `BAJ` for FPL 0 (VOR page right) | kept, ENT prompt too |
| Direct To page: blank, cursor off, half typed, complete ident with ENT prompt | KEPT (the KLN 89 drops it) |
| ALT page | kept, both cursors |
| Super NAV 5, menu open, cursor on a left field | kept |
CRSR on the message page did nothing visible (three presses, one run).
ALT, ALT: page, ident without a match, half filled form and the approval stay, but BOTH CURSORS GO OFF (4 cases with a cursor on; the half typed insert's page then still showed the row in reverse).
D->, CLR, CLR: the right page stays with its ident; the left page came back one group further (NAV 2 to CAL 1, CAL 1 to STA 1; 2 of 2), a defect of this trainer.
Control (corrected in Follow-up 2: APT in G1, SUP in G2, VOR once more in G3): the outer knob away and back drops the ident without a match and shows the last matched one on VOR (AOL: AOH) and NDB (DEG: DEF). INT `KG` gave KEAND, where the last match was not known. APT and SUP do NOT follow this.
One anomaly: APT `KASO` read `KASN` after MSG, MSG; not reproduced in a repeat with single steps, taken for click trouble.
Tried once per line, idents on APT, INT, NDB, VOR and SUP each with the cursor on and off.

## Not covered
- KLN 89: a message list of several screens; make-room page (an approach went into a plan of 20, the STAR then gave `Fpl Is Full`); Duplicate Waypoint and approval pages (recorded 2026-12-29, not repeated);
  OTH 5 with an entry; SET 3, SET 4, CAL 2, 4 and 6; SET 10 with a voltage; the third USR form.
- KLN 90B: a message page with messages; Duplicate Waypoint; other CAL and STAT fields; ACT pages (crash risk); pulled right knob.

## Left behind
- No KLN 89 instance runs; `db.py status`: ORIGINAL (the data base was not touched). `run/` not used. No change in either repository.
- VM on, AVsoftech trainer open as found (stopped), on CAL 1 and APT 4 (KAST). User waypoints `2` and, half filled, `3` were created (deleted in Follow-up 2). FPL 0 (KABR FARM KORD) unchanged.
- At the start a pointer miscalibration sent some clicks into the empty part of the Explorer window `C:\kln89sim` behind the trainer; the file list looked unchanged.
- Screenshots: `D:\from7\x-plane\KLN90\89 trainer pics\2026-12-31\overlay-pages\` (av*.png, KLN 90B only; the KLN 89 was read as text).

## Follow-up (2026-12-31, KLN 89 only; hidden instances, SEEN; h_save.txt, h2.txt, h_create.txt, h_usr10.txt, h_usr1.txt, h_act.txt)

### F1. The Save page of NAV 2 (one run per state and cover, eight states)
| State | MSG | D->, CLR | NRST, CLR | ALT x3 |
|---|---|---|---|---|
| default ident `USR01`, cursor on | page, ident, cursor kept | kept | NAV 2, cursor off | NAV 2, cursor off |
| open ident `B`, `BA` | page kept, the TYPED ident kept, the entry no longer open (whole field under the cursor, no reverse cell) | the same | NAV 2 | NAV 2 |
| `Overwrite:ZZA  ?` | question kept, cursor on it; ENT then overwrote ZZA | question kept | NAV 2, nothing saved | NAV 2, nothing saved |
| cursor off (`SAV`), default or changed ident | kept, cursor off | kept | NAV 2 | NAV 2 |
- ENT right after MSG MSG or D->, CLR saved `BA`. The inner knob starts a new entry (`A`), so the kept ident is not edited further.
- The question has no cursor-off state: CRSR did nothing on it (2 presses), so (c) with the cursor off does not exist.
- The Save page follows the pattern of the NEAREST menu and its pages (MSG and D-> keep, NRST and ALT drop), and it is the one place where an open entry keeps its typed text.
- With D-> a second CLR already acts on the Save page: `USR01` leaves to NAV 2, `BA` goes back to `USR01`, the question to `WPT Id:ZZA`.

### F2. A creation from SET 1 or D-> after MSG MSG (choices, L/L form, latitude accepted, Ref accepted; one and no user waypoint; one run each)
| Key | After MSG MSG | Control without MSG |
|---|---|---|
| CLR, cursor on, no open entry | nothing, also the second CLR | leaves the creation, back to SET 1 or the D-> page |
| CLR, cursor off | nothing | nothing |
| outer knob, cursor off | ACT 1; back: the USR type's own page (one waypoint: ZZA, on USR 2 after the R/D form; none: `0`, USR 0) | the same |
So after MSG it is an ordinary USR page. SET 1 and D-> gave the same screens.

### F3. USR, one user waypoint, choices, cursor on the ident, MSG MSG
22 fresh instances: `ZZB` (one character changed from ZZA) and `2BD` (three characters), five runs each at speed 10 and five each at speed 1, and one run at each speed with the
message page open for 20 s. In ALL 22 the ident, the choices and the cursor character were unchanged, right after the second MSG and 3 s later. No run jumped back.

### F4. ACT 1 with KMSN scanned, BAE active, cursor off (two runs each)
NRST CLR, D-> CLR CLR, ALT x3: ACT 1 of BAE, 2 of 2 each. MSG MSG: KMSN kept, 2 of 2. The D-> page offered KMSN.

## Follow-up 2 (2026-12-31, AVsoftech KLN 90B trainer, SEEN, bv1.png to bv19.png)

### G1. APT, ident without a match, cursor off, inner knob
| Start | Typed (matches on the way) | Inner knob away | Back |
|---|---|---|---|
| APT 1 KASE | KASK (KASH, KASJ) | right, APT 2: title `KASK`, data of KASE, no create page | APT 1: KASE, title and data |
| APT 1 KASE, second time over APT 8 (the ident was KASE again by then) | | left, APT 8: title `KASK IAP`, no approach | APT 1: KASE |
| APT 1 KASN | KASO (none) | left, APT 8: title `KASO IAP`, no approach | APT 1: KASE |
| APT 2 KAST | KASQ (none) | right, APT 3: title `KASQ`, runways with KAST's length | APT 2: title `KASQ`, data of KASE; APT 1: KASE |
| APT 2 KAPA, after a restart | KAPD (KAPC) | right, APT 3: title `KAPD`, data of KAPA | APT 2: title `KAPD`, data of KAPA |
| APT 1 KASE, OUTER knob to VOR and back | KASK (KASH, KASJ) | | APT 1: title `KASK`, name and position of KASE |
The create page never came back. What came back was neither the last match nor always the airport before the entry; in every case it fits the FIRST airport with the
same first three letters (KASE, KAPA; inference). A title that belongs to other data is a defect of this trainer, so APT is no evidence for a rule.
Which ident shows on a page beneath an entry of an airport must therefore come from the KLN 89: there every page shows the last matched airport.

### G2. SUP, ident typed, cursor off, outer knob to INT and back
`4` and `1`: the TYPED ident and the create page stay (2 of 2), also when `2` and `3` had matched on the way to `4`.
Not done with no user waypoint stored: eight older ones (E01A twice, E01, E01B twice, OAB00, ANW00, ANW01), not from this check, are in the list and were left.

### G3. VOR ident without a match, MSG, ENT, outer knob to VOR
BAJ, BAN typed (BAM matched on the way), MSG, ENT: KYKM NR 1 on APT 1. Outer knob right: VOR with `BAN` and the create page, STILL the typed ident. Outer knob to APT and back
to VOR: BAM. So ENT on the message page does not count as leaving the page here, the outer knob does (one run).
VOR once more by the outer knob alone: BAQ gave BAM (last match; one run more for the rule on VOR).

### Trainer crashes and state left
- CLR on OTH 3 with the cursor on user waypoint `3` ended the trainer program twice ("illegal operation"; once with the position half filled, once at S 0 W 0). Windows and the VM went on; the program was started again.
  With a position in the USA it could be deleted. `2` and `3` are deleted, the list is as before this check.
- The trainer runs, stopped, its window about 40 px lower than before; an Explorer window of its program folder is open behind it.

## Follow-up 3 (2026-12-31, KLN 89 only, hidden instances, SEEN, k1.py and k1.txt)
NRST or ALT on the Direct To page (cursor on) over a page that NRST or ALT would itself drop. 64 runs, two per case, the screen read after every key.
| Beneath the Direct To page | NRST | then CLR | 2nd and 3rd CLR | ALT x3 instead |
|---|---|---|---|---|
| NEAREST menu, cursor on `INT?` | ONE menu, cursor back on `APT?` | CAL 2 / NAV 2, cursor off | nothing | ALT 1, ALT 2, CAL 2 / NAV 2 |
| SUA 1 | menu, `APT?` | CAL 2 / NAV 2 | nothing | the same |
| ALT 1 | menu, `APT?` | CAL 2 / NAV 2 (ALT 1 is gone) | nothing | the same: starts at ALT 1, not ALT 2 |
| Save page, `USR01` or open `BA` | menu, `APT?` | NAV 2 (Save page is gone) | nothing | the same, NAV 2 |
- From CAL 2 and NAV 2 alike (the Save page from NAV 2 only). A 4th ALT shows ALT 1 again.
- Default on the Direct To page: a waypoint (active one, `BAE`, once `AUW`) with a flight plan, blank with none; both were run for every case and made no difference to NRST, CLR or ALT.
- So NRST on the Direct To page drops it AND the overlay beneath, and opens a new menu; it does not close the menu beneath as a second NRST on the menu itself does.
