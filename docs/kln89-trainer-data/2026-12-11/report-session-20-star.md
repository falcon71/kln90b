# KLN 89 trainer: the STAR TRUDO1, APT 7 and the STAR in FPL 0 (2026-12-11, session 20, cut short)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, ORS 02, the expired `OSHKOSH DEMO` data base) in
the VM "Windows 98" for session 20 of the KLN 89 (SID and STAR). About 35 minutes, mouse only. Every screen was read dot
by dot from lossless COM screenshots with `screen.py` (`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`).
The screenshots are in the maintainer's local library, `D:/from7/x-plane/KLN90/89 trainer pics/2026-12-11/session-20/`,
outside the repository; `name-1.png` and `name-2.png` are two shots of one step, about 0.45 s apart (to get past the
blink phase). The VM was not started, stopped, reset or paused by the agent.

**The check was cut short:** deleting the last remaining row of the STAR in FPL 0 crashed the trainer (section 6), and
Windows 98 then kept raising page-fault dialogs. Questions 3, 5, 6, 8, 9 and 10 and the empty-FPL 0 half of question 4
were not reached. A second run after a VM restart took them up: see "Follow-up after the VM restart" at the end.
A third run checked a STAR beside an approach without its airport: see "Second follow-up" after it.

**Cells.** Rows 0 to 3, cells 0 to 22. The status column is cells 0-5, the separator cell 6, the right page cells
7-22. "col n" is the cell of the first character of a token. `u` = cursor underline, `r` = reverse video. The rightmost
dot column of cell 22 is hidden under the window frame, so an underlined cell 22 reads as six dots.

## Found state

The trainer was running maximized at the take-home WARNING page. Start-up: self test `Pass`, initialization at
N 45°08.14' W 89°36.66' (Ref KRRL), the data base `Expired 03 MAR 1997`, FOB 0008, then NAV 1 with the leg ADAME to BAE.
FPL 0 was `1:ADAME 2:BAE` (`s01-fpl-1.png`). The aircraft did not move (0 kt).

## 1. APT 7 with a STAR (KMKE) (high, several passes)

APT 7 of KMKE, cursor off (`q1-list-off-1.png`):

| Row | Cells |
|---|---|
| 0 | `KMKE` col 8-11, `STAR` col 18-21 |
| 1 | `1` col 8, `TRUDO1` col 10-15 |
| 2 | blank |
| 3 | blank |

- Page id in the status column row 3: `APT 7` (cells 0-4) with the cursor off, `*CRSR*` with the cursor on. `APT+7`
  was not seen (KMKE was neither active nor in FPL 0 at the time).
- **CRSR** lands on `TRUDO1`, underline cells 10-15; the number `1` is not underlined. The name flashes (blank in one
  phase, `q1-list-crsr-2.png`). `D Base` / `Expire` come in reverse video over status rows 2-3 for about 5 s, as on
  APT 8; afterwards the small `Ent` prompt flashes in status row 2, cells 0-1 (`q1-list-after5s-1.png`). The `Ent`
  prompt shows only while the cursor is on the list entry; it goes when the cursor is on the ident or on `Leg`.
- **Outer knob:** clockwise from `TRUDO1` stays (only one entry). Counter-clockwise from `TRUDO1`: the ident's last
  character (cell 11), then cells 10, 9, 8, then the mode field `Leg`, where it stops. Clockwise from `Leg`: cell 8,
  ..., cell 11, then `TRUDO1` (`q1-list-ol*`, `q1-list-or*`).
- **Inner knob** on `TRUDO1`: nothing changes, either direction (`q1-list-ir-*`, `q1-list-il-*`).
- **CLR** on `TRUDO1`: nothing changes (`q1-list-clr-*`).
- Ident entry on APT 7 updates the page live: on the way from KAUW the ident passed KMDZ (`No SID/STAR`) and then KMKE
  (the list).

## 2. APT 7 without a SID or STAR (KAUW; KMDZ the same) (high)

`q2-kauw-apt7-1.png`:

| Row | Cells |
|---|---|
| 0 | `KAUW` col 8-11 (cell 7 blank) |
| 1 | `No` col 10, `SID/STAR` col 13-20 |
| 2 | `In` col 9, `Data` col 12, `Base` col 17-20 |
| 3 | `For` col 7, `This` col 11, `Airport` col 16-22 |

- CRSR lands on the ident's first character (cell 8). `D Base` / `Expire` came here too (`q2-kauw-crsr-*`).
- The outer knob clockwise walks the ident's characters and stops at cell 11: there is **no cursor stop on the message
  rows** (OR five times, `q2-kauw-or*`).

## 3. ACT 7 — not reached

## 4. The airport not in FPL 0 (high on the question and the load, one load; the empty FPL 0 not reached)

FPL 0 `ADAME BAE`, TRUDO1 runway RW01L, ENT on `ADD TO FPL 0?` (`q4-question-*`):

| Row | Cells |
|---|---|
| 0 | `TRUDO1-STAR` col 7-17, `KMKE` col 19-22 (the selection header stays) |
| 1 | `Add` col 10, `STAR` col 14, `And` col 19 |
| 2 | `Airport` col 7, `to` col 15, `Fpl` col 18, `0` col 22 |
| 3 | `APPROVE?` col 11-18, underlined, the whole word flashing |

The `Ent` prompt flashes in status row 2.

- **CLR** goes back to the waypoint step with the cursor on `ADD TO FPL 0?` (`q4-clr-*`).
- **ENT** (`q4-after-ent-*`): FPL 0 with the cursor off (page id `FPL 0`). The STAR and KMKE were appended after the
  last waypoint: `1:ADAME 2:BAE`, the header ` TRUDO1-STAR` (col 8), `3.TRUDO 4.VEENA 5.MATRU 6.BUKKI 7.CAPPY`,
  `8:KMKE`. The status column switched to `TRUDO` at once (the unit re-oriented onto the leg BAE to TRUDO). The first
  frame still showed rows 1, 2, the header and `8:KMKE` with the old leg bracket; about 3 s later the page scrolled to
  the active leg: header row with the leg bar in cell 7, `3.TRUDO` with the leg's to-marker, `4.VEENA`, and `8:KMKE`
  on the bottom row (`q4-after-ent-wait-1.png`).

## 5. Adjacent duplicate — not reached

## 6. STAR and approach together — not reached

## 7. Editing STAR rows (high on what was seen, one pass each)

FPL 0 `1:ADAME 2:BAE [TRUDO1-STAR 3.TRUDO .. 7.CAPPY] 8:KMKE`.

- **CRSR** on FPL 0 landed on the STAR header, the top visible row at the time, as `CHANGE STAR?` (`CHANGE` col 8,
  `STAR?` col 15-19), underline cells 8-22; the whole field flashes (blank in one phase) (`q7-crsr-*`, `q7-hdr-clr-*`).
- **Inner knob on the header** (`q7-hdr-ir-*`): opens an **en route** insert `3:` in front of the header (the header
  moves one row down), the autofill `ADAME` with its first character in reverse (cell 11) and cells 12-15 underlined;
  the STAR rows renumber (`4.TRUDO`, `9:KMKE`). CLR cancels and the cursor goes back to `CHANGE STAR?`.
- **Inner knob on the first STAR row** (`3.TRUDO`, `q7-trudo-ir-*`): an insert `3.` with the **dot**, autofill `ADAME`.
  Turned to `C29`, ENT showed C29's APT 1 page for approval, a second ENT put `3.C29` into the STAR; the cursor then
  sat on `4.TRUDO` (`q7-c29-ent2-*`).
- **Inner knob on the airport row right after the last STAR row** (`9:KMKE`, `q7-kmke-ir-*`): an insert `9:` with the
  **colon** (en route), autofill `ADAME`. CLR cancelled.
- **Deleting STAR rows** one by one (CAPPY, BUKKI, MATRU, VEENA, TRUDO, then C29):
  - `Del CAPPY ?` on a `.` row (`q7-del-cappy-2.png`): `Del` col 7, the ident col 11 (padded to five cells), `?` col 17.
    On a row without the `>Dis` label, the row's distance stays shown and the underline runs over cells 7-22; on the
    top row, which carries `>Dis`, the underline runs over cells 7-17 and `>Dis` stays (`q7-del-matru-1.png`). The
    whole field flashes. The leg marker in cell 7 is overwritten by `Del`.
  - After each ENT the cursor went to the row that had followed (`8:KMKE`, `7:KMKE`, ...). After the first delete an
    empty row `9:_____` showed at the end of the list.
  - `TRUDO` was deleted while it was the active waypoint, without a question; KMKE then showed as the active waypoint,
    and shortly after the leg C29 to KMKE was drawn (`q7-del-trudo-ent-*`, `q7-c29-sel2-1.png`).
  - With only the inserted `3.C29` left, the header ` TRUDO1-STAR` was still there (`q7-c29-sel2-1.png`).
  - **ENT on `Del C29 ?` (the last row of the STAR, an inserted waypoint) crashed the trainer:** a Windows
    "fatal exception 0E" screen, then repeated "KLN89 caused an invalid page fault" dialogs (in KLN89.EXE and
    KERNEL32.DLL) after every Close. So whether the header goes with the last row could not be seen (one run; whether
    the crash comes from the last row being an inserted one, or from the active leg ending at it, is unknown).
- Side note: the outer knob counter-clockwise from a row in the top line goes to `>Dis`; CLR there cycles the column
  label `>Dis` (distance), `--:--` (ETE), `>UTC` (ETA), `>Dtk` (`50°`), back to `>Dis`; ENT does nothing there.

## 8. CHANGE STAR? / DELETE STAR? ENT — not reached

## 9. The replace question — not reached

## 10. Direct To to a STAR row, NAV 1 on a STAR leg — not reached

Seen on the way only: the status column showed the STAR fix as the bare ident (`TRUDO`), no suffix.

## 11. CLR back through the APT 7 steps (high)

- The runway step lists **four** runways: `1 RW01L`, `2 RW07R`, `3 RW19R`, `4 RW25L`. It opens with rows 1-3 showing
  `1 RW01L`, `2 RW07R` and `4 RW25L`: the last entry is held on row 3 and entry 3 only shows when the list scrolls
  (`q11-rwy-1.png`, `q11-rwy-or*`). Outer knob clockwise stops at the last entry. Runway number col 15, ident col 17.
- RW07R's waypoint step showed `1 TRUDO` and `4 TEELS` (four waypoints; 2 and 3 not read). RW01L's showed `1 TRUDO` and
  `5 CAPPY`.
- With RW07R chosen and the waypoint step open, **CLR** went back to the runway step with the cursor still on
  `2 RW07R` and the list scrolled as it had been (`q11-clr1-*`). A second **CLR** went to the APT 7 list with the cursor
  on `TRUDO1` (`q11-clr2-*`).
- ENT on `TRUDO1` again opened the runway step at `1 RW01L`, not at the runway chosen before (`q11-reenter-*`).

## Left behind

The trainer crashed (section 7); Windows 98 was left showing repeated KLN89 page-fault dialogs, which it raised again
after every Close. The maintainer offered to restart the VM. FPL 0 at the crash: `1:ADAME 2:BAE [TRUDO1-STAR 3.C29]
4:KMKE`; since the trainer writes `user.dat` only when it closes normally, the next start most likely brings back the
FPL 0 saved at the last normal close (expected `ADAME BAE`). No user waypoints were created and no settings changed.

## Follow-up after the VM restart

The maintainer restarted the VM; a second agent run continued the open questions, about 30 minutes of trainer time,
mouse only, every screen read with `screen.py` as above. Screenshot names in this section are new files in the same
library folder. The VM was not started, stopped, reset or paused by the agent. **The run ended with a second trainer
crash** (item 8), done last on purpose.

### Found state

The trainer was running maximized at the take-home WARNING page. Start-up as before (self test `Pass`, initialization at
N 45°08.14' W 89°36.66' Ref KRRL, data base expired, FOB 0008), then NAV 1 with the leg ADAME to BAE. FPL 0 was
`1:ADAME 2:BAE`: the plan of the last normal close came back after the crash, as expected (`f-start*`, `f-fpl0-1.png`).

### F1. ACT 7 (high, one pass)

With TRUDO1 loaded onto an empty FPL 0 (F2), KMKE was the active waypoint (number 6), so the ACT pages opened on it.
ACT 4 and ACT 5 have sub pages (`ACT+4`, `ACT+5`); on ACT 4 and ACT 5 row 0 shows `A` at col 18. ACT 6 is `[Remarks]`.
ACT 7, cursor off (`q1-act7-1.png`):

| Row | Cells |
|---|---|
| 0 | active arrow cell 7, `6` col 9, `KMKE` col 11-14, `STAR` col 18-21 (in place of the `A`) |
| 1 | `1` col 8, `TRUDO1` col 10-15 |
| 2 | blank |
| 3 | blank |

Page id `ACT 7` in status row 3.

- **CRSR** lands on `TRUDO1` (cells 10-15 underlined, flashing), with `D Base` / `Expire` in reverse video over status
  rows 2-3, as on APT 7 (`q1-act7-crsr-*`).
- **Outer knob** counter-clockwise from `TRUDO1` goes straight to `Leg`: ACT 7 has **no cursor stop on the ident**
  (APT 7 has). Clockwise from `Leg` back to `TRUDO1`, with the `Ent` prompt in status row 2 (`q1-act7-ol-*`,
  `q1-act7-or-*`).
- **ENT** opens the runway step with the header `TRUDO1-STAR KMKE` (col 7, col 19), as from APT 7; the page bar stays
  on the ACT group. RW01L, then the waypoint step with `ADD TO FPL 0?`. Since the STAR was already in FPL 0, ENT there
  gave the replace question (F5). ENT on it: **FPL 0 with the cursor off** (page id `FPL 0`), the list scrolled to the
  active leg (`q1-act7-load-*`).

### F2. Loading onto an empty FPL 0 (high, one run)

FPL 0 emptied by deleting ADAME and BAE (deleting ADAME, the leg's from waypoint, left BAE with no active leg: the
status column showed `--.-nm` and `------`). APT 7 of KMKE, TRUDO1, RW01L, ENT on `ADD TO FPL 0?`: **the airport
question is asked on an empty plan too**, with the same cells as in section 4 (`Add STAR And` / `Airport to Fpl 0` /
`APPROVE?`) (`q2-ent-*`). ENT: FPL 0 with the cursor off (`q2-load-*`, `q2-top-*`, `q2-hdr-*`):

`[TRUDO1-STAR] 1.TRUDO 2.VEENA 3.MATRU 4.BUKKI 5.CAPPY 6:KMKE`

- The STAR comes first, then KMKE. The unit oriented onto the **last** leg, CAPPY to KMKE (status `KMKE`, 151 NM), not
  onto TRUDO to VEENA (the aircraft is at Rhinelander, far to the north).
- Side note: as the cursor scrolled the list up, `6:KMKE` stayed on row 3; the plan's last waypoint is held on the
  bottom row (seen in every later plan too).

### F3. Duplicates at the load (high on each result, one run each; medium on the rule)

The message page was read after each load; each time it held one message.

| FPL 0 before | Question | FPL 0 after | Message |
|---|---|---|---|
| `BAE TRUDO KMKE` | none | `1:BAE [TRUDO1-STAR 2.TRUDO .. 6.CAPPY] 7:KMKE` | `*TRUDO Deleted` / ` From FPL 0` |
| `BAE CAPPY KMKE` | none | `1:BAE 2:CAPPY [TRUDO1-STAR 3.TRUDO .. 7.CAPPY] 8:KMKE` | `*Redundant WPTs In FPL` / ` Edit Enroute WPTs` / ` As Necessary` |
| `TRUDO BAE KMKE` | none | `1:TRUDO 2:BAE [TRUDO1-STAR 3.TRUDO .. 7.CAPPY] 8:KMKE` | the same `Redundant WPTs` text |
| `BAE TRUDO` | `Add STAR And Airport to Fpl 0 APPROVE?` | `1:BAE [TRUDO1-STAR 2.TRUDO .. 6.CAPPY] 7:KMKE` | `*TRUDO Deleted` / ` From FPL 0` |

(`q3a-*`, `q3b-*`, `q3c-*`, `q3d-*`.) Message cells: `*` col 0, `TRUDO` col 1-5, `Deleted` col 7-13; `From FPL 0`
from col 1. The Redundant text: `*Redundant WPTs In FPL` from col 0, `Edit Enroute WPTs` and `As Necessary` from col 1.

- The STAR always went right in front of KMKE, or at the end when KMKE was not in the plan.
- **What the runs show:** the en route waypoint right in front of the place where the STAR goes is deleted with
  `<ident> Deleted From FPL 0` when it is the STAR's first fix. A copy anywhere else, also the STAR's last fix right
  before KMKE, stays, and `Redundant WPTs In FPL` comes. Only TRUDO and CAPPY were tried, so the rule beyond these is
  medium.
- Side note: the inner knob on the message page left it and turned the FPL page (to FPL 1).

### F4. STAR and approach together (high, one run per order)

- **Approach first.** FPL 0 `1:BAE 2:KMKE`, NDB 01L from APT 8: no question; the approach went **in front of KMKE**,
  which stayed after it: `1:BAE`, the header ` NDB   01L  KMKE` (`NDB` col 8, `01L` col 14, `KMKE` col 19),
  `2 MKi 3 MKf 4 RW01Lm`, `*NO WPT SEQ`, `5 BAEh`, `6:KMKE`; message `Redundant WPTs In FPL` (BAE and BAEh)
  (`q4-apr-*`). Then TRUDO1 RW01L from APT 7: ENT on `ADD TO FPL 0?` loaded at once, **no question** (`q4-star-q-*`):
  `1:BAE [TRUDO1-STAR 2.TRUDO .. 6.CAPPY] [NDB 01L KMKE 7 MKi 8 MKf 9 RW01Lm *NO WPT SEQ 10 BAEh] 11:KMKE`
  (`q4-both-*`). **The STAR goes before the approach header.** APT 7 showed page id `APT 7`, not `APT+7`, although
  KMKE was in FPL 0 (`q4-apt7-1.png`).
- **STAR first.** With the approach deleted (`DELETE APPR?`, ENT; the STAR stayed), FPL 0 `1:BAE [STAR] 7:KMKE`, then
  NDB 01L: no question, the approach after `6.CAPPY` and before KMKE, the same layout as above, and again
  `Redundant WPTs In FPL` (`q4b-*`).

### F5. CHANGE STAR? and the replace question (high, two runs each)

- **ENT on `CHANGE STAR?`** opens **APT 7** of KMKE (page id `APT 7` once the cursor is off, `q5b-pageid-1.png`) with
  the cursor on `TRUDO1` and the `Ent` prompt at once. **No `D Base` / `Expire`** this way: a burst of four shots from
  0.3 to 2.4 s after ENT never showed it (`q5-change-ent-*`, `q5b-change-*`), unlike CRSR on APT 7.
- **The replace question**, asked whenever a STAR is already in FPL 0, also for the same STAR and the same runway
  (from ACT 7, `q5-replace-same-*`) and for another runway (RW07R from APT 7, `q5-rwy07-q-*`):

| Row | Cells |
|---|---|
| 0 | `TRUDO1-STAR` col 7-17, `KMKE` col 19-22 |
| 1 | `Replace` col 7, `Existing` col 15-22 |
| 2 | `STAR` col 13-16 |
| 3 | `APPROVE?` col 11-18, underlined, flashing |

  `Ent` prompt in status row 2.
- **CLR** on it goes back to the waypoint step with the cursor on `ADD TO FPL 0?` (`q5-replace-clr-*`).
- **ENT replaces the STAR and drops inserted waypoints.** FPL 0 had `3.C29` inserted in front of MATRU (`q5-ins-*`);
  after RW07R and ENT the plan was `1.TRUDO 2.VEENA 3.BONOT 4.TEELS 5:KMKE`: C29 gone, the new runway's route in place
  (`q5-replaced-*`). The unit re-oriented onto BONOT to TEELS.
- RW07R's route is TRUDO VEENA BONOT TEELS.

### F6. DELETE STAR? (high, four runs)

- **CLR on `CHANGE STAR?`** gives `DELETE STAR?` in the same cells (`DELETE` col 8, `STAR?` col 15-19, underline cells
  8-22, flashing, `Ent` prompt); **CLR again goes back** to `CHANGE STAR?` (`q6-delete-q-*`, `q6-delete-clr-*`).
- **ENT** deletes the header and every STAR row, the inserted `C29` too. The en route waypoint in front (`1:BAE`)
  stays, **KMKE stays** as an en route row, and the cursor goes to the row that followed the STAR (`2:KMKE`). No message
  (`q6-delete-ent-*`, `q6-after-top-1.png`).
- The approach's `DELETE APPR?` works the same way (two runs).

### F7. Direct To to a STAR row, NAV 1 on a STAR leg (high)

- **Direct To from FPL 0** with the cursor on `2.VEENA`: `DIRECT TO:` in row 0 (`DIRECT` col 9, `TO:` col 16-18),
  `VEENA` in row 2 col 11-15 in reverse video, **cell 16 blank: no marker**, `Ent` prompt (`q7-dto-veena-*`). One ENT
  executed it and showed NAV 1 with `D→ VEENA` (the D→ sign cell 14, the arrow cell 15, the ident col 17) and the
  message `*GPS Course is 163°` (`q7-dto-ent-*`, `q7-dto-msg-1.png`). FPL 0: the arrow in cell 7 of `2.VEENA`, status
  column `VEENA` (`q7-dto-fpl-*`).
- **NAV 1's leg line** shows bare idents, no marker: ` BONOT  → TEELS` inside the STAR (`q7-nav1-star-leg-1.png`),
  ` BAE    → TRUDO` from en route into the STAR (`q7-nav1-bae-trudo2-1.png`), ` CAPPY  → KMKE` from the STAR to the
  airport (`q7-nav1-cappy-1.png`). From ident col 8, arrow cell 15, to ident col 17.
- **The status column** shows STAR fixes as bare idents (`VEENA`, `TEELS`, `MATRU`, `TRUDO`).
- The Direct To to VEENA **stayed through** an en route insert in front of the header, an insert inside the STAR and
  `DELETE STAR?` (after which VEENA was off the plan: `1:BAE 2:KMKE` with `----` distances). Each later TRUDO1 load
  put the FPL 0 arrow on the STAR's `VEENA` again. DTO, CLR (`_____`), ENT cancelled it, and the unit re-oriented onto
  BAE to TRUDO.

### F8. Deleting the STAR's last row, an original fix (high on the crash, one run)

FPL 0 `1:BAE [TRUDO1-STAR 2.TRUDO .. 6.CAPPY] 7:KMKE` from a load with no inserted rows, the leg BAE to TRUDO active.
CAPPY, BUKKI, MATRU, VEENA deleted one by one; after each ENT the cursor went to the row that followed (`KMKE`).
With one row left (`q8-one-left-*`):

| Row | Cells |
|---|---|
| 0 | leg from-marker cell 7, `1:BAE` col 9, `>Dis` col 19 |
| 1 | leg bar cell 7, `TRUDO1-STAR` col 8 (with the cursor: `CHANGE STAR?`, the bar kept in cell 7) |
| 2 | leg to-marker cell 7, `2.TRUDO` col 9, `156` col 20 |
| 3 | `3:KMKE` col 9, `184` col 20 |

`Del TRUDO ?` on row 2 (`Del` col 7, `TRUDO` col 11, `?` col 17, the distance kept, underline cells 7-22)
(`q8-del-trudo-q-*`). **ENT crashed the trainer again:** the screen froze with row 2 blank, and Windows showed "Kln89:
This program has performed an illegal operation and will be shut down" (`q8-crash-dialog.png`). Details did not open
and two clicks on Close did not dismiss it (`q8-crash-details.png`, `q8-crash-after-close.png`), so the agent stopped.

- **So the crash does not depend on the row being an inserted waypoint:** deleting the last remaining STAR row crashed
  the trainer in both runs. In the first run the row (C29) was the from waypoint of the active leg, here (TRUDO) the
  active waypoint, so whether an inactive last row crashes too is unknown.
- Whether the header goes with the last row stays **undetermined**; the trainer cannot show it. The retry with an
  inserted last row was not made (the trainer was dead).

### Still undetermined

- What the unit does when the STAR's last row is deleted (header gone or kept, cursor).
- `APT+7` (never seen: neither with KMKE in FPL 0 nor after `CHANGE STAR?`).
- The duplicate rule beyond the four cases above; what the `A` in row 0 of ACT 4 and ACT 5 means.

### Left behind (follow-up)

The trainer crashed with FPL 0 `1:BAE [TRUDO1-STAR 2.TRUDO] 3:KMKE` in memory; Windows 98 shows the Kln89 fault dialog,
which two Close clicks did not dismiss. The trainer writes `user.dat` only on a normal close, so the next start most
likely brings back `ADAME BAE` again, as it did after the first crash. No user waypoints created, no settings changed
(FPL 0's column label was cycled and set back to `>Dis`).

## Second follow-up: a STAR beside an approach without its airport

A third agent run after the maintainer restarted the VM, about 25 minutes of trainer time, mouse only, every screen
read with `screen.py` as above. The screenshots are new files in the same library folder, all with the prefix `g-`. The
VM was not started, stopped, reset or paused by the agent. No crash this time: no procedure was emptied row by row.

### Found state

The trainer was already running maximized on FPL 0, past the start-up, with the cursor off. FPL 0 was **not** the
expected `ADAME BAE`: it held `1:ADAME 2:BAE`, the header ` TRUDO1-STAR`, `3.VEENA 4.MATRU`, rows 5 and 6 not read,
and `7:KMKE`, with VEENA the active waypoint (156 NM) on the leg bar from the header (`g-found-*`, `g-s04-up-1.png`).
So TRUDO was missing from the STAR. Where this plan came from is unknown (neither crashed run had this plan in memory as
far as their reports go). **The knob was pulled**: the inner knob on APT 7 with the cursor off changed the airport from
KMKE to KMNM instead of turning to APT 8 (`g-s09-apt8-1.png`); a double click on the knob pushed it, and APT 8 then came
as usual (`g-s10-ir-1.png`).

Cleanup to the start plan: `DELETE STAR?`, ENT (`g-s02-delq-*`, `g-s03-deleted-*`) left `1:ADAME 2:BAE 3:KMKE`;
`Del KMKE ?`, ENT left `1:ADAME 2:BAE` with the leg ADAME to BAE (`g-s06-delkmke-1.png`, `g-s07-plain-1.png`).

### G1. The approach first, then the STAR, KMKE never in the plan (high, one run)

- **The approach load** (NDB 01L from APT 8 of KMKE; the IAF step was skipped, `1 MKi` / `4 BAEh` / `ADD TO FPL 0?`,
  `g-a01-iaf-*`): ENT on `ADD TO FPL 0?` loaded at once, **no question**, appended after BAE:
  `1:ADAME 2:BAE`, header ` NDB   01L  KMKE` (`NDB` col 8, `01L` col 14, `KMKE` col 19), `3 MKi 4 MKf 5 RW01Lm`,
  `*NO WPT SEQ` (col 7), `6 BAEh`; no airport row (`g-a02-ent-*`, `g-a05-down-*`, `g-a06-down-1.png`,
  `g-a07-top-*`). The unit re-oriented onto BAE to MKi. Message: `*Redundant WPTs In FPL` / ` Edit Enroute WPTs` /
  ` As Necessary` (BAE and BAEh) (`g-a03-msg-1.png`), viewed and closed.
- **APT 7 of KMKE** showed the page id `APT 7` (KMKE not in FPL 0 as a waypoint) (`g-b01-apt7-1.png`). TRUDO1, RW01L,
  the waypoint step `1 TRUDO` / `5 CAPPY` / `ADD TO FPL 0?` (`g-b02-rwy-*`, `g-b03-wpts-*`).
- **The questions:** ENT on `ADD TO FPL 0?` loaded the STAR **at once, with no question at all**: no
  `Add STAR And Airport to Fpl 0`, although KMKE was not in the plan (`g-b04-q-*`).
- **The resulting FPL 0** (`g-b06-top-*`, `g-b07-w1-1.png` to `g-b07-w5-1.png`, `g-b07-w3b-*`):

| Row | Text |
|---|---|
| 1 | `1:ADAME` |
| 2 | `2:BAE` (leg from-marker) |
| header | ` TRUDO1-STAR` (col 7, leg bar) |
| 3-7 | `3.TRUDO` (active, leg to-marker), `4.VEENA`, `5.MATRU`, `6.BUKKI`, `7.CAPPY` |
| header | ` NDB   01L  KMKE` (`CHANGE APPR?` with the cursor, col 8) |
| 8-10 | `8 MKi`, `9 MKf`, `10 RW01Lm` (two-digit numbers from col 8) |
| fence | `*NO WPT SEQ` |
| 11 | `11 BAEh` |
| 12 | `12:_____` (the empty row) |

  So the STAR goes **in front of the approach header**, right after the last en route waypoint, and **KMKE is not
  added**, neither after the STAR nor after the approach. Separators as usual: `:` en route, `.` STAR, a blank in the
  approach. The unit re-oriented onto BAE to TRUDO at once.
- **Messages:** no message prompt came after the STAR load, and MSG showed the empty message page (`No Message`, row 1
  from col 5; one glyph of it was not matched by the reader) (`g-b05-later-1.png`, `g-b08-msg-1.png`). BAE and BAEh were
  still both in the plan: the redundancy reported (and viewed) at the approach load was not reported again.

### G2. The STAR first, then the approach (high, one run)

From `1:ADAME 2:BAE` again (STAR and approach deleted by their headers, `g-c02-*` to `g-c05-*`):

- **The STAR load asked the airport question** (`Add STAR And` col 10-19 / `Airport to Fpl 0` col 7-22 /
  `APPROVE?` col 11-18, `Ent` prompt) (`g-d03-q-*`), as in section 4. ENT: `1:ADAME 2:BAE [TRUDO1-STAR 3.TRUDO ..
  7.CAPPY] 8:KMKE`, leg BAE to TRUDO (`g-d04-loaded-1.png`).
- **The approach load** (NDB 01L, `g-d05-apt8-*`, `g-d06-iaf-1.png`): no question; the approach went **after the STAR
  and in front of KMKE**: `... 7.CAPPY`, header ` NDB   01L  KMKE`, `8 MKi 9 MKf 10 RW01Lm`, `*NO WPT SEQ`,
  `11 BAEh`, `12:KMKE` (`g-d07-loaded-*`, `g-d09-w1-*`, `g-d09-w2-1.png`, `g-d09-w3-1.png`). Message
  `Redundant WPTs In FPL` (`g-d08-msg-1.png`).
- So with KMKE in the plan the result matches F4: `BAE [STAR] [approach] KMKE`. The difference to G1 is only KMKE.

### G3. An en route TRUDO right in front of the approach (high, one run)

Setup from G2's plan: `Del KMKE ?`, ENT; `DELETE STAR?`, ENT, which left `1:ADAME 2:BAE [NDB 01L KMKE 3 MKi .. 6 BAEh]`
(`g-e02-*`, `g-e03-*`, `g-e05-*`, `g-e06-*`). The inner knob on `CHANGE APPR?` opened an en route insert `3:` in front
of the header (autofill `ADAME`, the approach rows renumbered and dashed) (`g-e07-ins-*`); TRUDO typed character by
character (`TADDS`, `TRIBE`, `TRUDO`), ENT showed INT 1 of TRUDO, ENT put it in (`g-e08-*` to `g-e12-*`):
`1:ADAME 2:BAE 3:TRUDO [NDB 01L KMKE 4 MKi .. 7 BAEh]`, leg BAE to TRUDO.

- TRUDO1 RW01L from APT 7, ENT on `ADD TO FPL 0?`: **no question**, loaded at once (`g-f02-wpts-*`, `g-f03-ent-*`).
- **The en route TRUDO was deleted**: `1:ADAME 2:BAE [TRUDO1-STAR 3.TRUDO .. 7.CAPPY] [NDB 01L KMKE 8 MKi 9 MKf
  10 RW01Lm *NO WPT SEQ 11 BAEh] 12:_____`; no KMKE (`g-f05-top-*`, `g-f06-mid-*`, `g-f07-end-1.png`).
- The message page held one message: `*TRUDO Deleted` (col 0, `Deleted` col 7) / ` From FPL 0` (`g-f04-msg-1.png`), as
  in F3. No `Redundant WPTs` message with it (BAE and BAEh were in the plan here too).
- So the duplicate rule of F3 holds with the approach in place of KMKE: the en route copy of the STAR's first fix right
  in front of the place where the STAR goes is removed.

### What the runs show (medium on the rule, from these runs and F2 to F4)

- The STAR goes in front of the approach when there is one, else in front of KMKE, else at the end.
- The airport question comes, and KMKE is appended, only when the plan has neither KMKE nor an approach to KMKE: an
  approach to the airport counts as having the airport. With the approach but no KMKE the plan stays without KMKE.
- In none of the loads here was the approach's own airport added.

### Still undetermined

- Whether an approach to **another** airport in the plan also suppresses the airport question (the demo data base has
  only one STAR, at KMKE).
- Whether a redundancy that was already reported comes back after a later edit that does not create a new one (G1 saw
  no second message; a check with a new duplicate after a viewed one was not made).

### Left behind (second follow-up)

FPL 0 `1:ADAME 2:BAE` (leg ADAME to BAE, no procedures), knob pushed, cursor off. The trainer was closed normally with
the title-bar X, so it wrote `user.dat`; the Explorer window `C:\kln89sim` is in front. No user waypoints created, no
settings changed.
