# Trainer check for #555: the Direct To target added to FPL 0 by hand (2026-11-30)

The agent ran this check in the "Windows 98" VM with the KLN 89 trainer only. It did not start, stop or reset the VM.
The check took about 27 minutes of trainer time (host clock 16:10 to 16:37). Every reading below comes from a COM
screenshot cropped to the unit's screen, almost always a burst: after each edit's final ENT a burst of 8 to 13 frames,
0.6 or 0.7 s apart, the first about 0.8 s after the click. Times given as "after ENT" come from those frame times and
are good to about ±0.5 s. All runs were at GS 0 in take-home mode, with the aircraft about 3 NM west-northwest of KOSH.

The targets were the intersection GAMIE (12.1 NM, 345° from the aircraft) and the user waypoint AA (9.5 NM, 073°),
which already existed in the trainer's user data. The control waypoint was the DME fix D104G (64.7 NM, 327°). None
of them was in the base plan.

## Answer in short

- **Leg mode: a hand insert or append of the Direct To target links the Direct To to the new plan copy.** In all 5 runs
  (3 inserts in the middle, 1 append at the end, 1 more insert in the middle with a user waypoint as target) the FPL 0
  row got the arrow, the Dis column filled, NAV 1 kept the Direct To symbol `D→` with the same DTK, and a fresh ACT page
  showed the number. The link appeared **about 3 to 9 s after the final ENT**, never at once. Before it, the new row had
  no arrow and the Dis column stayed dashed. The position of the insert made no difference: the copy was linked whether
  it was put ahead of the aircraft's leg (between FAH and C29), behind it (between BAE and OSH), or at the end.
  **Confidence: high** (5 of 5 runs, consistent; a 6th insert in Run 3b agrees).
- **A second copy does not move the Direct To.** With the Direct To already on one copy, inserting a second copy
  before it renumbered the linked copy (4 → 5) and the arrow followed it. Inserting a second copy after it left the arrow
  on the first copy. ACT showed the linked copy's number both times. **Confidence: high** for "stays on its copy" (2
  runs, consistent). The case "the target is already in the plan twice when it gets linked" cannot be produced by a
  hand edit on the 89, so which copy the unit would pick then was not checked.
- **Deleting the linked copy while a second copy remains relinks the Direct To to the other copy** (not asked, seen
  twice): the arrow went to the remaining copy within about 1.5 to 2.2 s, NAV 1 kept `D→`, ACT showed the new number.
  This happened with the remaining copy before (GAMIE, copy 2) and after (AA, copy 4) the deleted one. Deleting the
  only copy kept the Direct To outside the plan, as #544 found (several times today). **Confidence: medium** (2 runs,
  consistent and unambiguous).
- **OBS mode: the insert also links the active waypoint to the new copy**, and the OBS course is not changed. After
  OBS → Leg the unit kept going to the plan copy, with its number on FPL 0 and ACT, on a leg whose DTK is the OBS
  course; NAV 1 showed `→ GAMIE` with no Direct To symbol and no from-waypoint. **Confidence: high** for the link (2 of
  2 runs); medium for the OBS → Leg reading (2 runs, consistent).
- **Control:** inserting a different waypoint (D104G) during a Direct To outside the plan kept the Direct To outside:
  no arrow, Dis dashed for 8 s, ACT with no number. Confirms 2026-11-29 (1 run).

## Starting state

The trainer was maximized at the take-home warning. Startup was ENT five times. The trainer had restored FPL 0 as
`1:BAE 2:OSH 3:FAH 4:C29 5:KMKE` with the leg OSH → FAH active (status column `30.3nm FAH Leg`), with no STAR and no
Direct To: report-552's left-behind state with the STAR dropped and KMKE as a plain waypoint 5. KMKE was deleted
(cursor on `5:KMKE`, CLR, `Del KMKE ?`, ENT), giving the base plan **`1:BAE 2:OSH 3:FAH 4:C29`**, with `→ 3:FAH 30`
and `4:C29 114`.

## Run 1a: Leg, insert GAMIE between FAH and C29 (ahead of the aircraft's leg)

1. DTO, the ident stepped to `GAMIE` (one character, autofill), ENT showed INT 1 `GAMIE` `>345°To 12.1nm`, ENT.
   NAV 1: `D→ GAMIE`, `12.1nm`, `DTK 345°`. A message `GPS Course is 345°` was pending.
2. Fresh ACT 1: **`→    GAMIE  I`**, no number. FPL 0: `1:BAE 2:OSH 3:FAH 4:C29`, no arrow, Dis `----` on rows 2 to 4.
3. Cursor on `4:C29`, inner knob (the insert row opens with `AA`), stepped to `GAMIE`, ENT. The confirmation page
   showed INT 1 **`→GAMIE`** (an arrow before the ident, because it is the active waypoint). ENT.
4. Frames 0.8 to 3.6 s after ENT: `2:OSH 3:FAH 4:GAMIE 5:C29`, **no arrow, all Dis `----`**.
5. About 8 to 9 s after ENT (next look): **`→ 4:GAMIE 12`**, `5:C29 87`.
6. NAV 1: `D→ GAMIE`, `12.1nm`, `DTK 345°` (unchanged). Fresh ACT 1: **`→ 4 GAMIE  I`**.

## Run 3a: second copy inserted before the linked one (continues from Run 1a)

7. Cursor on `2:OSH`, insert `GAMIE`, ENT, ENT. While the insert was pending the arrow and all distances vanished
   (`2:AA 3:OSH 4:FAH 6:C29`, Dis dashed), the normal pending display.
8. Frames 0.8 to 3.8 s after ENT: `2:GAMIE 3:OSH`, **`→ 4:FAH 12`** (a stale arrow at the old index, with GAMIE's
   distance), `6:C29 ----`. The 89 keeps the last waypoint on the bottom row, so row 5 was hidden.
9. From about 4.4 s: no arrow on the visible rows, `6:C29 87`. Scrolled down: **`→ 5:GAMIE 12`**, `6:C29 87`. Row 2
   `2:GAMIE` had no arrow and no distance.
10. NAV 1: `D→ GAMIE`, DTK 345°. Fresh ACT 1: **`→ 5 GAMIE  I`**.

## Bonus: deleting the linked copy while another copy remains (continues)

11. Cursor on `5:GAMIE`, CLR, `Del GAMIE ?`, ENT. 0.8 to 1.5 s: stale **`→ 5:C29 12`**. From about 2.2 s: no arrow on
    rows 3 to 6, `4:FAH 56`, `5:C29 139`. Scrolled up: **`→ 2:GAMIE 12`**, `3:OSH 22`, `4:FAH 56`, `5:C29 139`.
12. NAV 1: `D→ GAMIE`, DTK 345°. Fresh ACT 1: **`→ 2 GAMIE  I`**. The Direct To moved to the remaining copy.
13. Cursor on `2:GAMIE`, CLR, ENT (the last copy). 0.8 s: stale `→ 2:OSH 12`, `3:FAH 22`, `4:C29 56`. From 1.5 s:
    `1:BAE 2:OSH 3:FAH 4:C29`, no arrow, Dis all `----`. The status column kept `12.1nm GAMIE`. The Direct To stayed
    outside the plan.

## Run 1b: Leg, insert GAMIE between BAE and OSH (behind the aircraft's leg)

14. Cursor on `2:OSH`, insert `GAMIE`, ENT (INT 1 `→GAMIE`), ENT.
15. Frames 0.8 to 3.8 s: `1:BAE 2:GAMIE 3:OSH 5:C29`, no arrow, Dis `----`.
16. From about 4.4 s: **`→ 2:GAMIE 12`**, `3:OSH 22`, `5:C29 139`.
17. NAV 1: `D→ GAMIE`, DTK 345°. Fresh ACT 1: **`→ 2 GAMIE  I`**.

## Run 2: Leg, append GAMIE at the end

18. Deleted `2:GAMIE` (the Direct To stayed outside: Dis dashed, no arrow). Fresh ACT 1: `→    GAMIE  I`, no number.
19. Cursor on the blank row `5:`, inner knob (`AA`), stepped to `GAMIE`, ENT, ENT.
20. Frames 0.8 to 3.2 s: `3:FAH 4:C29 5:GAMIE 6:_____`, no arrow, Dis `----`.
21. From about 3.8 s: **`→ 5:GAMIE 12`** (`4:C29` with no distance, since it is behind the active waypoint).
22. NAV 1: `D→ GAMIE`, DTK 345°. Fresh ACT 1: **`→ 5 GAMIE  I`**.

## Run 4a: OBS mode entered with the OBS key after the Direct To; insert in the middle

23. Deleted `5:GAMIE`: `3:FAH 4:C29 5:_____`, Dis dashed. CRSR off, NAV 1, OBS key. NAV 1 then showed `→ GAMIE`
    (OBS mode shows no Direct To symbol), the mode field `345` with the cursor on it. The course was turned to **355**
    so that a course change would be visible. NAV 1: `→ GAMIE`, CDI deflected, `>345°To`.
24. Fresh ACT 1: **`→    GAMIE  I`**, no number. FPL 0 in OBS: `1:BAE 2:OSH 3:FAH 4:C29`, header `>Dis`, no arrow,
    and the rows showed neither distances nor dashes. CRSR on FPL 0 landed on the OBS course field in the status column.
25. Cursor on `4:C29`, insert `GAMIE`, ENT (the INT 1 page showed the arrow `→`, the ident in its blink phase), ENT.
26. **From the first frame, about 0.8 s after ENT: `→ 4:GAMIE 12`**, `5:C29` with no distance. Stable for 8 s.
27. NAV 1: `→ GAMIE`, course **355** unchanged, CDI still deflected. Fresh ACT 1: **`→ 4 GAMIE  I`**, status column
    `355`.
28. NAV 1, OBS key (OBS → Leg). Frames 0.8 to 9 s: **`→ GAMIE`** in the header, with no `D` symbol and no
    from-waypoint, mode `Leg`, **`DTK 355°`**, CDI deflected as before, `>345°To`. No message appeared.
29. FPL 0: **`→ 4:GAMIE 12`**, `5:C29 87`, with no leg bracket drawn. Fresh ACT 1: **`→ 4 GAMIE  I`**. The unit went
    on to GAMIE as plan waypoint 4, on a course of 355° (the old OBS course).
30. Deleting `4:GAMIE` in this state: 0.8 to 1.5 s stale `→ 4:C29 12`, then `2:OSH 3:FAH 4:C29` with Dis `----`. NAV 1
    still showed `→ GAMIE`, `DTK 355°`, Leg, no `D` symbol: GAMIE was active outside the plan again.

## Run 4b: OBS mode, Direct To made in OBS mode; append at the end

31. OBS key (to OBS, course 355). DTO: the page came up prefilled with `GAMIE`; one ENT executed it. The OBS course
    became **345** and the CDI centred. NAV 1: `→ GAMIE`, `>345°To`. FPL 0 had no arrow.
32. Cursor on the blank row `5:`, `GAMIE`, ENT, ENT. Frames 0.8 to 4.4 s: `3:FAH 4:C29 5:GAMIE 6:_____`, no arrow. At
    about 5.0 s: **`→ 5:GAMIE 12`**. (In Run 4a the link was already in the first frame; here it took about 5 s.)
33. NAV 1: `→ GAMIE`, OBS 345 unchanged. Fresh ACT 1: **`→ 5 GAMIE  I`**.
34. NAV 1, OBS key (OBS → Leg). Frames 0.8 to 4.8 s: `→ GAMIE`, no `D` symbol, no from-waypoint, `Leg`, **`DTK 345°`**,
    CDI centred. FPL 0: **`→ 5:GAMIE 12`**. Fresh ACT 1: **`→ 5 GAMIE  I`**.

## Run 5: control, Leg, Direct To GAMIE outside the plan, insert a different waypoint

35. Deleted `5:GAMIE` (`→ GAMIE`, `DTK 345°`, Leg, outside the plan). A fresh DTO (prefilled `GAMIE`), one ENT:
    NAV 1 **`D→ GAMIE`**, DTK 345°.
36. Cursor on `3:FAH`, insert row, stepped to `D104G`, ENT (INT 1 `N 44°48.87' W 89°25.74'`, `>327°To 64.7nm`), ENT.
37. Frames 0.8 to 8 s: `2:OSH 3:D104G 4:FAH 5:C29`, **no arrow, Dis `----` throughout**.
38. NAV 1: `D→ GAMIE`, DTK 345°. Fresh ACT 1: **`→    GAMIE  I`**, no number. The Direct To stayed outside.

## Run 1c: Leg, a user waypoint as target, insert in the middle

39. With D104G still in the plan (`1:BAE 2:OSH 3:D104G 4:FAH 5:C29`): DTO, the first inner click gave `AA`, ENT (USR 1
    `AA`, `N 44°02.00' W 88°17.00'`, `> 73°To 9.5nm`), ENT. NAV 1: **`D→ AA`**, `9.5nm`, `DTK 74°`. Fresh ACT 1:
    **`→    AA  U`**, no number.
40. Cursor on `5:C29`, inner knob (the row opened with `AA` already), ENT (USR 1 **`→AA`**), ENT.
41. Frames 0.8 to 3.8 s: `3:D104G 4:FAH 5:AA 6:C29`, no arrow, Dis `----`. From about 4.4 s: **`→ 5:AA 9`**, `6:C29 87`.
42. NAV 1: `D→ AA`, `DTK 74°`. Fresh ACT 1: **`→ 5 AA  U`**.

## Run 3b: second copy inserted after the linked one, then the linked copy deleted

43. Cleanup: deleted `5:AA` (the Direct To stayed outside, Dis dashed) and `3:D104G`. FPL 0: `1:BAE 2:OSH 3:FAH 4:C29`,
    no arrow, `D→ AA` outside the plan.
44. Cursor on `3:FAH`, insert `AA` (first inner click), ENT, ENT. Frames 0.8 to 3.8 s: `2:OSH 3:AA 4:FAH 5:C29`, no
    arrow, Dis dashed. From about 4.4 s: **`→ 3:AA 9`**, `4:FAH 34`, `5:C29 117`. (A sixth Leg-mode link.)
45. Cursor on `5:C29`, insert `AA` again, ENT, ENT. All frames 0.8 to 7.4 s kept **`→ 3:AA`**. The distances updated
    at about 3.8 s to `4:FAH 34`, `5:AA 59`, `6:C29 136`. Fresh ACT 1: **`→ 3 AA  U`**. NAV 1: `D→ AA`, DTK 74°.
46. Deleted the linked copy `3:AA` (CLR, `Del AA ?`, ENT). 0.8 s: stale **`→ 3:FAH 9`**, `4:AA 34`, `5:C29 59`. From
    about 1.5 s: **`→ 4:AA 9`**, `5:C29 87`. NAV 1: `D→ AA`, DTK 74°. Fresh ACT 1: **`→ 4 AA  U`**. The Direct To
    moved to the remaining copy, which this time came after the deleted one.

## Notes

- In Leg mode the link always came with a delay, between about 3.2 and 9 s after ENT, in most runs between 3.8 and
  4.4 s. Until then the new row looked like any row of a plan with a Direct To outside it. In OBS mode it came within
  0.8 s once and after about 5 s once.
- After every edit that moved the active row, the 89 first drew the arrow and the Dis value at the old row index for
  0.8 to 4 s (steps 8, 11, 13, 30, 46), as seen earlier today for the approach load.
- With the link, NAV 1 never changed: the Direct To symbol, DTK and distance stayed. At GS 0 a re-executed Direct To
  would show the same DTK, so this does not prove that the original from-point is kept.
- Messages seen: `GPS Course is 345°` (and `74°`) after each Direct To; no other message during the runs.

## Not checked

- The AVsoftech KLN 90B trainer (Run 6). Skipped because report-552's Case A already is this run in that trainer (2
  runs, D-> HAAGN outside the plan, then HAAGN inserted): the AVsoftech dropped the Direct To and fell back to
  `D→FARM`. That trainer is unreliable, and repeating it would add nothing.
- The 89 has no D/T page; the FPL 0 Dis column was read instead.
- A moving aircraft (GS > 0): whether a linked Direct To keeps its original from-point and DTK.
- A target that is already in FPL 0 twice when it gets linked; a hand edit on the 89 cannot produce it.
- Other edits that add the target: a numbered FPL activated with `Use?`, an approach load, a SID.
- VOR and airport targets: only an intersection (GAMIE) and a user waypoint (AA) were used.

## What is left behind

- **KLN 89 trainer: running**, maximized, on NAV 1, Leg mode, GS 0. FPL 0 is **`1:BAE 2:OSH 3:FAH 4:C29`**, with the
  leg OSH → FAH active (`30.3nm`, DTK 119°). The Direct To was cancelled (DTO, CLR, ENT) and the pending messages were
  read. KMKE, which the trainer had restored as waypoint 5, was deleted from FPL 0. The knob was never pulled.
- No user waypoints were created. AA was an existing user waypoint and is unchanged. The numbered FPLs, SET pages and
  remarks were not touched.
- **AVsoftech KLN 90B: not started.**
- **VM:** running, 1920x1200, with the 89 in front and the Explorer windows `kln89sim` and `Kln90b` in the taskbar.