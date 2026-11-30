# Trainer check for #552: a kept ACT page after an FPL 0 edit (2026-11-30)

The agent ran this check in the "Windows 98" VM. It did not start, stop or reset the VM. It used the KLN 89 trainer first
and then the AVsoftech KLN 90B trainer; the two never ran at the same time. The check took about 30 minutes of trainer
time (VM clock 14:52 to 15:22). Every reading below comes from a COM screenshot cropped to the unit's screen, usually a
burst of 2 to 4 shots. Numbering follows each unit: the 89 numbers procedure waypoints and the airport in FPL 0 with
the plan.

## Answer in short

- **KLN 89 (reliable): it never keeps an ACT page on screen over an FPL 0 change.** Loading a STAR from ACT 7 or an
  approach from ACT 8 always ended on the FPL 0 page, not on ACT. This held for all 8 loads: 3 STAR loads, two of them
  with `Add STAR And Airport to Fpl 0`, and 5 approach loads, two of them replacements. A completed Direct To ends on
  NAV 1, as found on 2026-11-27. The ACT group also always reopens at ACT 1 of the current active waypoint, even when
  it was left on ACT 8 with no edit in between. A reselected ACT page therefore always shows the active waypoint fresh,
  with its current number. No path was found that edits FPL 0 while an ACT page stays shown, so Cases A, B and C cannot
  occur on the 89 (high confidence).
- **Fresh ACT pages on the 89 match the proposed rule:** they show `→10 KMKE` after the airport entered FPL 0 as
  waypoint 10, `→14 KMKE` after an approach put 4 waypoints before it, and `→   KMKE` with no number after the plan copy
  was deleted and the Direct To went on outside the plan.
- **AVsoftech KLN 90B (unreliable, an independent interpretation only):** a kept ACT page never stayed stale with the
  old number and the arrow. After an insert (Case A) it kept `HAAGN I` but lost the arrow, with no number, because this
  trainer dropped the Direct To outside the plan. After a delete (Cases B and C) the right side jumped to the FPL 0
  waypoint at the deleted index, and to waypoint 1 when that index no longer existed: `1 KABR A` and `3 KORD A`, with
  no arrow. A Direct To from the FPL 0 row sent the right side to NAV 1. Its navigation state was inconsistent
  throughout (see below), so this says nothing reliable about the real unit.

## Check 1: KLN 89 trainer

### Starting state

The trainer was running, maximized, at 1920x1200. It showed NAV 1 `OSH → FAH`, Leg mode and 0 kt. FPL 0 was
`1:BAE 2:OSH 3:FAH 4:C29`, with FAH active.

### Run 1: Direct To an airport outside the plan, then a STAR load that adds the airport

1. DTO, then the ident KMKE dialled by hand, then ENT twice. NAV 1 showed `D→ KMKE`, 66.8 NM, DTK 163.
2. Outer knob to ACT. ACT 1 showed `→   KMKE  720ft` and `GEN MITCHELL`, with no number.
3. Inner knob to ACT 7, which showed `→   KMKE   STAR` and `1 TRUDO1`. Then CRSR, ENT to pick TRUDO1, ENT to pick
   runway 1 RW01L, and ENT on `ADD TO FPL 0?`. The unit asked `TRUDO1-STAR KMKE / Add STAR And / Airport to Fpl 0 /
   APPROVE?`.
4. ENT on APPROVE?. **The next frame was the FPL 0 page**, not ACT: `1:BAE 2:OSH 3:FAH 10:KMKE`, with all Dis values
   dashed and the status column `KMKE`.
   About 1 to 4 s later the page had scrolled to `7.MATRU 8.BUKKI 9.CAPPY →10:KMKE 67`, with the arrow on the plan
   copy.
5. Outer knob to NAV 1, which still showed the Direct To symbol `D→ KMKE` with DTK 163. The Direct To now goes to the
   plan copy, waypoint 10. Outer knob to ACT: ACT 1 showed **`→10 KMKE  720ft`**.

### Run 1, continued: an approach load renumbers the active waypoint

6. ACT 8 showed `→10 KMKE A`, `1 NDB 01L` and `2 NDB 07R`. CRSR, ENT on 1, then ENT on `ADD TO FPL 0?`, which asked
   no APPROVE?.
   **It ended on FPL 0.** The first frame showed the header `NDB 01L KMKE` and the rows `→10 MKi 67`, `11 MKf` and
   `14:KMKE`. The arrow was drawn for about a second at the old number 10, which now belonged to MKi, with KMKE's
   distance. Then the page showed `12 RW01Lm`, `*NO WPT SEQ`, `13 BAEh` and **`→14:KMKE 67`**. KMKE was renumbered
   from 10 to 14.
7. NAV 1 still showed `D→ KMKE`. A fresh ACT showed **`→14 KMKE`**.
8. ACT 8, approach 2 (NDB 07R): `Replace Existing Approach APPROVE?`, ENT. **It ended on FPL 0** with `→14:KMKE 67`.
   The waypoint count was the same, so there was no renumbering.

### Run 1, continued: the reverse path, Case B shape

9. On FPL 0: CRSR, cursor on `14:KMKE`, CLR, `Del KMKE ?`, ENT. KMKE was deleted. The status column still showed
   `KMKE` and the last row became `14:______`. NAV 1 still showed `D→ KMKE`, so the Direct To stayed outside the plan,
   as #544 found. A fresh ACT showed **`→   KMKE  720ft`**, with no number.
10. With KMKE outside the plan, two more loads: an approach from ACT 8 (`Replace Existing Approach`), and the STAR from
    ACT 7 (`Replace Existing STAR APPROVE?`). Neither added the airport back, and **both ended on FPL 0**. An approach
    load never adds the airport; a STAR load adds it only when FPL 0 has no STAR and no approach. With an approach
    already in the plan, the STAR went in with no add-airport question, and that load also ended on FPL 0.

### Run 2: the add-airport load again

11. The STAR and the approach were deleted from FPL 0 through the headers: CHANGE STAR?, CLR, DELETE STAR?, ENT, and
    then the same for the approach. FPL 0 was back to `BAE OSH FAH C29`, with the Direct To to KMKE outside the plan.
12. ACT 8 approach load into this plan: it ended on FPL 0 with the airport not added, and the active waypoint stayed
    outside the plan.
13. The STAR and the approach were deleted again. Then ACT 7, TRUDO1, RW01L, `Add STAR And Airport to Fpl 0`, APPROVE?,
    ENT. A burst every 0.4 s showed the confirmation page, then the FPL 0 page with `10:KMKE` and dashed Dis, then
    `→10:KMKE 67` after about 1.2 s. **It ended on FPL 0** again. NAV 1 still showed `D→ KMKE`, and a fresh ACT showed
    **`→10 KMKE`**.

### Run 2, continued: ACT page memory

14. From ACT 1, the inner knob to ACT 8, the outer knob to NAV and back to ACT: it showed ACT 1 (`→10 KMKE`). The ACT
    group always reopens at ACT 1.

### Other ways to edit FPL 0 while ACT stays shown

None was found. The only edits reachable from ACT pages are the ACT 7 and ACT 8 loads, which end on FPL 0, and the
remarks on ACT 6, which do not change the plan. A Direct To ends on NAV 1. Everything else (insert, delete, procedure
delete) happens on the FPL 0 page itself, and coming back to ACT always rebuilds the page at ACT 1. The 89 has only
one screen side, so it cannot show the 90B's split. **Confidence: high** that the 89 never shows a stale kept ACT page
after an FPL 0 edit, with 8 loads and 2 deletes, all consistent. It gives no direct evidence of what a 90B shows on a
right-side ACT page kept during a left-side edit.

## Check 2: AVsoftech KLN 90B trainer (unreliable)

### Setup

The 89 was closed first. Then Win+R `C:\Program Files\Avsoftech\KLN90B`, Kln90b clicked and launched with keyboard
Enter. The VM switched to 1024x768, and Alt+Space, m, 62 left, 33 up and Enter put the window at the top-left, where
the panel coordinates in memory were exact. The unit was powered on, the self-test was approved and the expired
database acknowledged. The present position was N46°34.09' W120°32.64'. On entry FPL 0 was a 33-waypoint leftover
(`KABR ANW00 ANW01 ANW01 ALS ... 33:ALS`). FPL 1 (`KABR FARM KORD`) was activated with USE?, so FPL 0 became `KABR FARM
KORD`. X is the intersection HAAGN, prefilled by D-> from the right-hand INT page. On this trainer's right outer knob,
counterclockwise from NAV runs D/T, ACT, REF, CTR, SUP, INT, NDB.

### Case A (2 runs)

- D-> HAAGN outside the plan: NAV 1 showed `D→HAAGN 1959NM`, and ACT showed `→    HAAGN I`.
- HAAGN was inserted as waypoint 4 on the left (blank row 4, inner knob, H, autofill, ENT, ENT). During the first ENT
  the right side showed the INT confirmation page `→HAAGN`. After the second ENT the right side was **`ACT` with
  `HAAGN I`: no arrow and no number**, with Ref, Rad and Dis dashed for about 4 s and then filled. It was unchanged
  after 3 to 7 s.
- NAV 1 then showed **`D→FARM 923NM`**, and no arrow appeared on any FPL 0 row. This trainer dropped the Direct To
  outside the plan on the insert and fell back to FARM. On the 89 (#551) a Direct To outside the plan was kept through
  an append. A fresh ACT, reached through D/T, NAV 1 and back, still showed `HAAGN I` with no arrow.
- Run 2 was identical, and NAV 1 again showed `D→FARM`.
- Second part: cursor on the FPL 0 row `4:HAAGN`, D->, ENT. **The right side switched to NAV 1** `D→HAAGN`, and the
  left side showed the arrow on `→ 4:HAAGN`. The ACT page is not kept over this Direct To (2 runs). A fresh ACT showed
  **`→ 4 HAAGN I`** (2 runs).

### Case B (2 runs)

- With FPL 0 `KABR FARM KORD HAAGN`, D-> to row 4: ACT showed `→ 4 HAAGN I`.
- Delete on the left (`DEL HAAGN ?`, ENT): **the right side at once showed `ACT 1` with `1 KABR A`, ABERDEEN REGL and
  no arrow.** The left side showed the arrow on the empty row `→ 4:`. Nothing changed after 4 s. NAV 1 showed `D→FARM
  923NM`, and D/T showed FARM 0 and KORD 502. A fresh ACT also showed `1 KABR A` with no arrow. Run 2 was identical.

### Case C (1 run)

- With FPL 0 `KABR FARM HAAGN KORD`, D-> to row 3: ACT showed `→ 3 HAAGN I`.
- Delete HAAGN: **the right side at once showed `ACT 1` with `3 KORD A`, CHICAGO-O HARE and no arrow.** The left side
  showed the arrow on `→ 3:KORD`. Nothing changed after 4 s. A fresh ACT, reached through REF, showed `3 KORD A` with
  no arrow, and NAV 1 showed `D→FARM 923NM`.

### Reading

The AVsoftech ACT page appears to track an FPL 0 index rather than the active waypoint, and the trainer never kept a
Direct To outside the plan through an edit. Its state was inconsistent: `D→FARM` on NAV 1, an arrow on an empty FPL 0
row, and ACT showing a waypoint that was not active. It never showed the stale `3 X` or `  4 X` form that our
simulation keeps. **Confidence: low** as a reference for the real unit; the observations themselves are certain, from 2
runs for A and B and 1 for C. There was no crash.
Once, the right outer knob stepped from an airport's ACT page to `APT+4 KORD` and then to `VOR ALB`: an airport-page
step, survived. After that, airport ACT pages were left at once.

## What is left behind

- **KLN 89 trainer: closed** (title-bar X). Its last state was FPL 0 `BAE OSH FAH C29` plus the TRUDO1 STAR (RW01L),
  KMKE as waypoint 10, and a Direct To KMKE to the plan copy, in Leg mode at GS 0. The trainer may restore something
  else at its next start. No user waypoints were created, the numbered FPLs were not touched, and the knob was never
  pulled.
- **AVsoftech KLN 90B: exited** with the toolbar X and keyboard Enter on Yes. It saves FPL 0 on exit:
  `KABR FARM KORD`, with an inconsistent active state (`D→FARM`, an arrow on the empty row 4). The 33-waypoint FPL 0 it
  started with is gone, and FPL 1 `KABR FARM KORD` is unchanged. No SUP waypoints were created.
- **VM:** running, at the Win98 desktop, back at 1920x1200. The Explorer windows `kln89sim` and `Kln90b` are open.
