# KLN 89 trainer: Direct To, the status column, NAV 1 and the waypoint alert (session 8a), 2026-12-06

An agent check of the KLN 89 trainer (`C:\kln89sim\Kln89.exe`, ORS 02, demo database) in the VM "Windows 98", about
40 minutes. The VM was not started, stopped or reset; the trainer was not relaunched. Every screen was read dot by dot
with `screen.py` from lossless COM screenshots, each state from two or more shots (a cursor field blinks, so a single
blank shot proves nothing). The three alert runs were recorded with COM screenshots every 0.4 to 0.5 s and read the same
way; the frames in which the text changed are in [direct-to-alert-frames.txt](direct-to-alert-frames.txt).

Cells are counted 0 to 22. The status column is cells 0 to 5, the divider cell 6, the page area cells 7 to 22. Rows are
written as `|status|page area       |`. Results are **observed** unless a confidence is given. The screenshots are in
the maintainer's local library of trainer screenshots, `2026-12-06/direct-to/`, outside the repository (whole VM
screen, 1920x1200); the file names below are theirs. Times are the host clock; the trainer's own time runs about 7.5 %
slow (earlier sessions), so a host interval is a little longer than the same interval in unit time.

## State found, changes, restore

- Found: maximized on NAV 1, Leg, cursor off, knob pushed in, no active waypoint, FPL 0 empty, SET 1 at BAE
  (N 43°07.01' W 88°17.06'), GS 0, HDG 319, turn anticipation (SET 4) disabled (`start-1.png`).
- Changes: Direct To AUW, KHXF, ADAME, KETB and WI08 in turn; three flights at 180 kt set on SET 1 (shown `179kt`
  to `180kt` in flight); one SET 1 jump to W 87°45.00'; SET 4 enabled for runs 2 and 3.
- Left: maximized on NAV 1, Leg, cursor off, knob pushed in, **no active waypoint** (Direct To cancelled), FPL 0
  empty, SET 1 at about N 43°32.79' W 88°24.32' (near KETB and WI08), **GS 0**, HDG 331, SET 4 **disabled** again,
  NAV 1 line 2 on the CDI graphic and line 4 on `To`, no message pending (`final-1.png`).

## 1. D-> while a page's cursor is on

**(a) VOR 1 AUW with the cursor on the ident** (CRSR put it on the ident's first character, cell 8, with `*CRSR*` in
row 3; `q1a-vor-crsr-*.png`), then D-> (`q1a-vor-crsr-dto-*.png`):

```
|--.-nm|  DIRECT TO:    |      title in cells 9-18
|------|                |
|EE Leg|    AUW         |      ident field cells 11-15, all five in reverse video; Ent prompt in cells 0-1
|*CRSR*|                |
```

The Direct To page appears, the default is the page's ident (AUW), `*CRSR*` shows, and the cursor is on the ident
field (cells 11-15 reverse; the whole field, Ent prompt included, blinks off in the blink phase). The same page with the
cursor off gives the same Direct To page (`q2-vor-crsroff-*.png`).

**(b) Leaving without a Direct To:** the first CLR blanks the field (cells 11-15 underlined `_____`, no Ent prompt;
`q2-vor-clr1-*.png`); the second CLR returns to VOR 1 **with the cursor on again, on the ident's first character**
(`q1b-vor-back-*.png`). From VOR 1 with the cursor off the same two CLRs return with the cursor off
(`q2-vor-clr2-*.png`). From NAV 1 with nothing to default, the field opens blank and **one** CLR returns
(`q2-nav1-noact-clr-*.png`).

**(c) SET 2 with the cursor on the time zone field** (`UTC`, cells 20-22; `q1c-set2-or2-*.png`): D-> opens the
Direct To page with a blank field (no active waypoint; `q1c-set2-dto-*.png`); one CLR returns to SET 2 with the cursor
on the same time zone field (`q1c-set2-back-*.png`).

**(d) Knobs on the Direct To page:**
- Inner knob on the default ident: the first click to the right gives `A` with its autofill (`ADAME`, cell 11 reverse,
  cells 12-15 underlined); the first click to the left gives `9` (`91C`) (`q1d-ir1-*.png`, `q1d-default-il-*.png`).
- Outer knob **while an entry is open**: moves the edited character one cell (`q1d-or1`), stops at the fifth (cell 15,
  `q1d-or6`) and at the first (cell 11, `q1d-ol4`, `q1d-ol7`); no wrap.
- Outer knob on the **untouched default** (whole field reverse): nothing, two clicks each way
  (`q1d-default-or-b-*.png`, `q1d-default-ol-*.png`).
- Outer knob on a **blank** field: nothing (`q1d-blank-or2`, `q1d-blank-ol3`).
- The outer knob never left the Direct To page, never reached the status column's `Leg` field, and never changed the
  page type, in any of these states.
- CLR during an open entry blanks the field (`q1d-clr-in-edit-*.png`).

**(e) NRST and MSG on the Direct To page:**
- NRST shows the NEAREST menu (cursor on `APT?`; the Ent prompt kept blinking in cells 0-1; `q1e-nrst-*.png`). CLR on
  the menu returned to **VOR 1 with its cursor on the ident**, the page under the Direct To page; the Direct To page
  was gone (`q1e-nrst-clr-*.png`).
- MSG with no message shows `No Message` (row 1, cells 5-14), which stayed at least 8 s; MSG again returned to the page
  under the Direct To page (VOR 1, cursor on), not to the Direct To page (`q1e-msg-*.png`, `q1e-msg-close-*.png`).
- MSG with a message pending shows the message page; MSG again returned to NAV 1, the page under the Direct To page
  (`q1e-msg-pending-*.png`). In no case did the Direct To page come back.

## 2. Default ident, approval, the page after the Direct To

| Start | Active waypoint | Default |
|---|---|---|
| NAV 1 | none | blank (`q2-nav1-noact`) |
| SET 2, cursor on a field | none | blank (`q1c-set2-dto`) |
| VOR 1 AUW, cursor off or on the ident | none | AUW (`q2-vor-crsroff`, `q1a-vor-crsr-dto`) |
| APT 1 KHXF reached by NRST (rank 5) | none | KHXF (`dto-khxf`) |
| CAL 2 | AUW | AUW (`q2-cal-dto`) |
| NAV 1 | ADAME | ADAME (the shot caught the blink phase; ENT went to ADAME: medium-high) |

- D->, ENT with the default ident **from a non-waypoint page while that Direct To is active** (CAL 2, AUW): no
  approval page, straight to **NAV 1** (`q2-cal-ent-*.png`). The same from NAV 1 (ADAME, after a SET 1 jump had put
  the aircraft 26.2 NM off course): straight to NAV 1, **recentered** (DTK 165° became 183°, `Fly L  0.00nm`;
  `q2-recenter-*.png`).
- D->, ENT from a waypoint page (VOR 1 AUW; APT 1 KHXF): no approval page, straight to NAV 1 (`q2-exec-auw`,
  `dto-khxf-ent`).
- A **typed** ident from a non-waypoint page (CAL 2, inner knob once = `ADAME`): ENT shows the approval page **INT 1**
  of ADAME, ident in reverse video (cells 8-12), Ent prompt, page id `INT 1` (not `*CRSR*`); the second ENT goes to
  NAV 1 (`q2-typed-ent-*.png`, `q2-typed-ent2-*.png`).
- **After every executed Direct To the unit showed NAV 1**, whatever page it started from (VOR 1, APT 1, CAL 2, NAV 1).
- Every new or recentered Direct To raised the message `*GPS Course is 337°` (the new DTK; row 0 from cell 0) with the
  `M` prompt in status cells 0-1 of row 2 (`msg1-1.png`, `msg2-1.png`, `msg3-1.png`).

## 3. Cancel (D->, CLR, ENT; Direct To active, FPL 0 empty)

- From NAV 1 (AUW active): `--.-nm` / `   0kt` / `   Leg` / `NAV 1`; NAV 1 as with nothing active (FLAG, DTK and
  bearing dashed, `--:--`) (`q3-cancel-*.png`).
- From CAL 2 (WI08 active): back on **CAL 2**, status `--.-nm` / `------` / `   Leg` / `CAL 2`
  (`q3-cancel-cal-*.png`). The unit returns to the page D-> was pressed on; no message.

## 4. The status column during a Direct To

Row 0, the distance (large digits, small `nm` in cells 4-5):
- 100 NM or more: `| 118nm|`, digits in cells 1-3, no decimal (`q2-exec-auw`).
- 10 to 99.9 NM: `|14.7nm|`, `|93.7nm|`: digits in cells 0 and 1, the point in cell 2, the tenths in cell 3.
- Below 10 NM: `| 9.9nm|`, `| 0.0nm|`: cell 0 blank, digit in cell 1, point in cell 2, tenths in cell 3.
- No active waypoint: `--.-nm`.

Row 1:
- The ident, **left aligned from cell 0** (`AUW   `, `KHXF  `, `ADAME `), on NAV 2, NAV 3, NAV 4, CAL 2, the SET
  pages, APT 1 of another airport and on the Direct To page itself.
- The **groundspeed** instead (`|   0kt|`, `| 177kt|`, right aligned, digits in cells 1-3, `kt` in cells 4-5) on
  **NAV 1**, on **VOR 1 and VOR 2 of the active waypoint**, and on **APT 1 of the active waypoint** reached by NRST
  (`q4-vor-active`, `q4-vor2-active`, `nrst3-1`). Those waypoint pages also put the active arrow in cell 7 before the
  ident.
- **On NAV 1 the groundspeed shows also with no active waypoint** (`   0kt`, ` 177kt`); on the other pages with no
  active waypoint row 1 is `------`.
- NAV 4 shows the ident in row 1 and `>  0kt` (its cyclic field) in row 3 in place of a page id.

Row 2: `   Leg` in cells 3-5 throughout; the Ent prompt (section 1) or the `M` prompt (section 2) in cells 0-1.

## 5. NAV 1

With a Direct To (`dto-khxf-ent-1.png`, `q5-*.png`):

```
|14.7nm|       DA KHXF  |      Direct To symbol cell 14, active arrow cell 15, ident from cell 17
|   0kt|>  ++++???++++  |      CDI graphic; `>` in cell 7
|   Leg|DTK 347° TK ---°|      DTK cells 7-9, value 11-13, ° 14; TK 16-17, value 19-21, ° 22
|NAV 1 |>347°To    --:--|      `>` cell 7, bearing 8-10, ° 11, `To` 12-13; ETE right aligned to cell 22
```

- Line 1: no from-waypoint; the Direct To symbol is two glyphs (a D with a bar, cell 14; the active arrow, cell 15),
  then one blank, then the ident from cell 17 (`ADAME` in 17-21). With no active waypoint line 1 is blank.
- Line 2 cycles with CLR (cursor on line 2): **CDI graphic, `Fly L/R`, `CDI Scale:5.0nm`, CDI graphic**
  (`q5-clr1..3`). The chosen format stays when the page is left and across new Direct Tos.
  - CDI graphic: dots in cells 10-13 and 17-20 and the center in 14-16; the TO triangle points up, after passing the
    waypoint it points down (FROM); 26.2 NM off course the needle stood at the right end (`q5-dev-1.png`). With no
    active waypoint: the letters `FLAG` over the dot row (F cell 12, L 14, A 16, G 18).
  - `> Fly L  0.00nm`: `Fly` in cells 9-11, `L`/`R` in cell 13, the value right aligned to cell 19, `nm` in 20-21.
    Values seen: `0.00`, `0.01` (two decimals), `26.2` (one decimal); where the format changes between them was not
    seen. At zero the letter stays (`Fly L  0.00`, `Fly R  0.00`). Invalid (no active waypoint): `> Fly -  --.-nm`
    (`q5-noact-*.png`).
  - `>CDI Scale:5.0nm`: `CDI Scale:` in cells 8-17, `5.0` in 18-20, `nm` in 21-22; also with no active waypoint.
- Line 3: `DTK 347° TK 331°`; TK is `---°` at GS 0, and **also at 177 kt when there is no active waypoint**; DTK is
  `---°` with no active waypoint.
- Line 4 cycles with CLR: **bearing `>347°To`, radial `>167°Fr`, `>Vnv Off`, bearing**. With no active waypoint
  `>---°To` and `>---°Fr`. ETE: `0:04` in cells 19-22 (h:mm with the **minutes truncated**: 14.7 NM at 179 kt showed
  `0:04`, and `0:01` held from 5.9 NM down to 3.0 NM); **below one minute `:59` to `:00` in seconds**, cells 20-22;
  `--:--` in cells 18-22 at GS 0 or with nothing active. Past the waypoint the ETE counts up again (`:01`, `:02`, ...
  `0:01`).
- **Cursor:** CRSR lands on **line 2** (cells 8-22 underlined; the `>` in cell 7 is not). The outer knob visits three
  fields only: **`Leg`** (status cells 3-5), **line 2**, **line 4** (cells 8-16), and stops at both ends without a wrap
  (`q5-or1..3`, `q5-ol1..3`).
- **Without a fix:** not observable; the trainer simulates no satellites (as found on 2026-11-27).

## 6. The waypoint alert before a Direct To waypoint

Three flights at 179 kt (SET 1 GS 180), each straight onto an off-plan Direct To waypoint with nothing after it.

| Run | Waypoint | SET 4 | Page | What flashed | Onset before 0.0 NM (host clock) |
|---|---|---|---|---|---|
| 1 | KHXF | disabled | NAV 1 | the active arrow, line 1 cell 15 | 36.7 to 37.2 s; ETE read `:34`, 1.7 NM |
| 2 | KETB | enabled | CAL 2, NAV 1 from 0.9 NM | the arrow on NAV 1 | about 15 s; steady at ETE `:15`, flashing at `:14`, 0.7 NM |
| 3 | WI08 | enabled | CAL 2 | **the ident in status row 1** | 14.6 to 15.0 s; 0.7 NM |

- **What flashes:** on NAV 1 the active arrow (cell 15; the D with its bar in cell 14 and the ident stay lit); on CAL 2
  the active ident in status row 1 (`WI08` blanks in the off phase). Nothing else in the status column flashed: the
  distance, `Leg` and, on NAV 1, the groundspeed stayed steady. The `M` prompt of a pending message flashed on its own
  rhythm through run 3. The trainer draws no WPT annunciator.
- **Onset:** about 36 s with turn anticipation disabled and about 15 s with it enabled, which repeats the result of
  2026-10-14 (#372). In unit time the 37 host seconds of run 1 are about 34 to 35 s, which fits the ETE `:34` shown at
  the onset.
- **End:** the flashing stopped at the passage, when the distance read `0.0nm` (run 1: last off phase at 0.1 NM,
  steady from 0.0 NM; run 3: last off phase at 0.0 NM, steady 1.2 s later).
- **After passing:** the Direct To stays active (there is nothing to sequence to); the distance grows (0.1, 0.2, ...
  3.4 NM), the bearing flips to the reciprocal (`>163°To` to `>167°To`; the label stays `To`, as the bearing to the
  waypoint), the CDI triangle turns to FROM, the ETE counts up, DTK and TK stay 347°, and the take-home aircraft keeps
  its track. **No message** in the two minutes recorded after the passage of run 1.

## Not seen

- A fix loss (no satellites simulated), so neither NAV 1 nor the status column without a fix.
- `Fly L/R` values between 0.01 and 10 NM, so where two decimals give way to one is not known.
- The status column during the alert on a waypoint page of the active waypoint (where row 1 holds the groundspeed).
- D-> pressed again on the Direct To page (ACTIVATE), D-> from FPL 0, from NAV 4 with the knob pulled, or from an OTH
  page with an active waypoint.
