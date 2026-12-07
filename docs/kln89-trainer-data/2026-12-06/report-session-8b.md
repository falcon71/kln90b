# KLN 89 trainer check for session 8b (2026-12-06)

One agent, about 100 minutes, the trainer in the "Windows 98" VM (maximized, 1920x1200), read dot by dot with
`screen.py`. The knob was pushed at the start (D-> autofill worked) and the window was maximized. A second trainer
instance was found sitting at its take-home warning (left by an earlier session) and was closed unused.
Screenshots: `D:/from7/x-plane/KLN90/89 trainer pics/2026-12-06/session-8b/` (file names below).

Cells are 0-22; the status column is cells 0-5, the page area cells 7-22. In the reads, `¤` is a special glyph named
below the row, `r` marks a reverse cell, `u` an underlined cell.

## Summary

1. **GPS Course message.** (a) After a Direct To, the M prompt is a reverse `M` in status row 2, cells 0-1, left of
   `Leg`; it flashes (a burst at 0.43 s intervals saw it off in 4 of 10 shots). (b) MSG shows a full-width page:
   row 0 `*GPS Course is 174°` starting at cell 0 (the `*` in cell 0, the degree sign in cell 18), rows 1-3 blank, **no
   status column and no separator line**; the page bar stays drawn at the NAV position. The `*` does not flash.
   (c) MSG again returns to NAV 1, and the M prompt is gone. (d) Two Direct Tos before reading: MSG lists **one**
   entry, the latest course (`*GPS Course is 336°`), in the same layout. (e) Recentering on the same waypoint: no
   message at about 0° change, **no message at 4°** (336 -> 332), **message at 10°** (332 -> 322). (f) With an unread
   message on the Direct To page the cells 0-1 show the **M prompt, not the Ent prompt** (12 shots, never Ent).
2. NAV 2 and saving the present position: **not done** (time spent on question 8).
3. NAV 3: **not done**.
4. OTH 4 with a user waypoint active: **not done**. OTH 4 holds one user waypoint, `AIG`.
5. **First page after a power cycle:** with a Direct To to an intersection (D104G) active and with one to a VOR (BAE)
   active, the trainer came up on **NAV 1 with nothing active** both times (status `--.-nm`, `0kt`, `Leg`, `NAV 1`;
   DTK `---°`). The Direct To was dropped both times. The user-waypoint case was not run.
6. **NAV 1, CLR with the cursor off does nothing**, neither with nothing active (3 presses) nor with a Direct To
   active (2 presses): line 2 and line 4 stay unchanged.
7. Not done.
8. **Remark store full: not reached.** 11 remarks were stored, then the trainer's remark entry broke down (below);
   neither `Remrks Full` nor `All Wpt Remarks Used` could be observed. Findings on the way: the remark list is OTH 5
   (`Wpts w/Remarks`), each stored remark shows its first line beside the ident; after a remark was stored the APT 6
   page of that airport stopped redrawing and a second remark line could not be entered (ENT, CLR, CRSR ignored);
   one stored entry shows a **blank ident** on OTH 5.

## Question 1: message page and `GPS Course is`

Start: NAV 1, nothing active, FPL 0 empty, SET 1 at N43°32.79' W88°24.32', GS 0.

### 1a: M prompt after a Direct To

Steps: DTO, IR*2 (autofill `BAE`), ENT (VOR 1 page of BAE), ENT.

Direct To page before ENT (`q1-dto-bae-2.png`):
```
row 0 |--.-nm|  DIRECT TO:    |
row 1 |------|                |
row 2 |¤¤ Leg|    BAE         |     cells 0-1 = Ent prompt; cell 11 reverse, cells 12-15 underlined
row 3 |*CRSR*|                |
```
Note: with nothing active, status row 1 shows `------`.

After the second ENT (`q1-dto-ent2-1.png`):
```
row 0 |¤¤.¤nm|       ¤¤ BAE   |     large 26.4 nm; cells 14-15 = D-> symbol and active arrow
row 1 |   0kt|>  ¤¤¤¤???¤¤¤¤  |     deviation bar
row 2 |¤¤ Leg|DTK 174¤ TK ---¤|     cells 0-1 = message-prompt glyph, REVERSE
row 3 |NAV 1 |>174¤To    --:--|
```
Burst of 10 shots at 0.43 s intervals: cells 0-1 read off, M, off, M, M, off, M, off, M, M, so it flashes.
Confidence high.

### 1b: the message page

Steps: MSG (`q1b-msgpage-1..3.png`):
```
row 0 |*GPS Course is 174°    |     '*' cell 0, 'G' cell 1, ..., '174' cells 15-17, '°' cell 18
row 1 |                       |
row 2 |                       |
row 3 |                       |
```
No status column, no vertical separator (cropped picture checked); the page bar stays at the NAV position (dot column
91). A burst of 8 shots showed the `*` steady (not flashing). Confidence high.

### 1c: MSG again

NAV 1 returns, same as before, status row 2 `   Leg` with no M in 6 shots over 2.4 s (`q1c-after-msg-1..6.png`).
Confidence high.

### 1d: two Direct Tos before reading

Steps: D-> C29 (DTK 248, the M prompt came), then without reading D-> `D104G` (DTK 336), then MSG
(`q1d-dto2-c29-*.png`, `q1d-dto3-*.png`, `q1d-msgpage-two-1..3.png`):
```
row 0 |*GPS Course is 336°    |
row 1 |                       |
row 2 |                       |
row 3 |                       |
```
One entry, the latest course; the 248° message was replaced. Confidence high.

Side observation: on the INT 1 confirmation page of the third Direct To, status row 1 showed the active waypoint
(`C29`) and row 0 its distance; on the first Direct To (nothing active) row 1 showed `------`.

### 1e: recentering

- D-> on NAV 1 shows the active waypoint as default, the whole ident reverse (cells 11-15) and the Ent prompt in
  cells 0-1 (`q1e-dto-default-2.png`). **One ENT executes it** (no waypoint page between). Course unchanged at 336: no
  M in 3 shots and again 3 s later (`q1e-recenter-0deg-*.png`). Confidence high.
- SET 1 jump of 20.3 NM (to N43°51.92' W88°33.72'): D104G stayed active, NAV 1 showed DTK 335 and bearing 332 and no
  message (`q1e-jump3deg-*.png`). D-> ENT: DTK 332, **no M** in 4 shots over 1.6 s nor in a later read
  (`q1e-recenter-3deg-*.png`). The change from the previous Direct To course was 4° (336 -> 332). Confidence high.
- SET 1 jump of 20.1 NM (to N44°11.89' W88°36.77'): bearing 322. D-> ENT: DTK 322, **M prompt flashing**
  (`q1e-recenter-10deg-*.png`); MSG showed `*GPS Course is 322°` (`q1e-msg-10deg-1.png`). Change 10°. Confidence
  high. The threshold lies between 4° and 10°; it was not narrowed further.
- The SET 1 jumps did not drop the Direct To (FPL 0 was empty).

### 1f: M prompt versus Ent prompt

With the C29 course message unread, D-> and IR*4 (autofill `D104G`, a pending ident): burst of 12 shots at 0.4 s
(`q1f-dto-mprompt-1..12.png`):
```
row 2 |¤¤ Leg|    D104G       |     cells 0-1 = message-prompt glyph (reverse) in 8 of 12 shots, blank in 4
```
The Ent prompt never appeared; the M flashes in step with the ident field. Confidence high.

## Questions 2, 3, 4: not done

Not done for lack of time. OTH 4 at the start listed one user waypoint, `AIG` (`q2b-oth4-start-1.png`), so for
question 2b USR01 does not exist in the trainer now.

## Question 5: first page after a power cycle

Relaunch = window close, double-click Kln89, maximize, ENT five times.

- Intersection: D-> D104G active (last page shown before the close: APT 7 of Y50). Start-up pages
  (`q5-int-start1..4-1.png`): the init page showed `WPT:` with the last position and `Ref 79C 320°Fr 3nm`. Afterwards
  (`q5-int-first-1..2.png`):
  ```
  row 0 |--.-nm|                |
  row 1 |   0kt|>  ¤¤F¤L A¤G¤¤  |     FLAG deviation bar
  row 2 |   Leg|DTK ---¤ TK ---¤|
  row 3 |NAV 1 |>---¤To    --:--|
  ```
  Nothing active; NAV 1, not INT 1. Confidence high.
- VOR: D-> BAE active (last page shown: NAV 1). After the relaunch the same NAV 1 screen with nothing active
  (`q5-vor-first-1..2.png`). Confidence high that the D-> was dropped; medium that NAV 1 is the fixed first page
  (the VOR case started from NAV 1).
- User waypoint case: not done.

## Question 6: NAV 1 and CLR with the cursor off

- Nothing active: CLR three times, two shots after each (`q6-nav1-clr1..3-*.png`): the screen stayed identical
  (line 2 the FLAG bar, line 4 `>---°To    --:--`).
- D-> BAE active: CLR twice (`q6-nav1-act-clr1..2-*.png`): line 2 the deviation bar, line 4 `>173°To    --:--`,
  unchanged.
CLR with the cursor off does not step line 2 or line 4. Confidence high (CLR clicks were verified elsewhere to work).

## Question 7: not done

## Question 8: remark store full (not reached)

Start: OTH 5 `Wpts w/Remarks` was empty (`q8-oth5-start-1..2.png`).

Procedure per remark: APT 6 of an airport (`[Remarks]` shown at cells 9-17 of row 1), CRSR (lands on ident character
1), OR*4 (cursor on remark line 1, cells 7-21 underlined; also for the 3-character ident Y50), IR (`A` reverse at cell
7, underscores after it, Ent prompt in status row 2), ENT (line stored, cursor moves to line 2), CRSR off, pull the
knob, IR (next airport alphabetically, still APT 6), push. About 21 s per remark with screen checks.

What went wrong: after 7 good cycles (WI08 ... WI47) the APT 6 page of an airport that had just received a remark
**stopped redrawing**: after ENT it kept showing the pending `A______________` line, and ENT, CLR and CRSR seemed
ignored. Paging away and back skipped the picture of APT 6 (IL/IR between APT 5 and APT 7 appeared to jump two pages,
because APT 6 of that airport was not drawn). Twice (Y55 and Y78) the unit then ignored every key, also page changes,
for minutes, and only a relaunch freed it. Not resolved; it may be a defect of the trainer's remark storage or of its
display update, not the unit's behavior.

After the last relaunch OTH 5 holds 11 entries (`q8-oth5-end-1.png` and the scrolled read):
```
WI08 A / WI09 A / WI10 A / WI31 A / WI40 A / WI46 A / WI47 A / Y50 A / Y55 A / Y72 A / (blank ident) A
```
The last entry has a blank ident (it should be Y78). So neither the scratchpad `Remrks Full` nor the message
`All Wpt Remarks Used` / `Delete on OTH 4 Page` (or `OTH 5`) was observed. The question stays open; a trainer run
would need a way around the hang, e.g. a fresh `user.dat` and a slower cycle, or a check whether the hang is tied to
the airports after WI47 (Y50 onward).

OTH 5 layout read: header `Wpts w/Remarks` at cells 7-20 of row 0, then one entry per row: ident at cells 13-17,
the first remark line from cell 19. With CRSR, the cursor underlines the ident (cells 13-17) and the outer knob
scrolls the list; ENT on an entry did nothing.

## Driving notes

- The pending SET 1 entry: after the first digit the reverse mark moves one cell right of the edited digit; OR is
  still needed to step to the next digit. Lat digit = digit+1 IR clicks; lon degrees take `08` as one 9-click chunk.
- The trainer windows appeared at different places at each relaunch (maximize at 816,254, then 838,276, then
  860,298, then 574,12 after the wrap).

## Left behind

- Trainer running, maximized, on NAV 1, Leg, nothing active, an empty FPL 0, knob pushed.
- SET 1 position N44°11.89' W88°36.77', GS 0, HDG 331.
- 11 remarks on OTH 5 (WI08, WI09, WI10, WI31, WI40, WI46, WI47, Y50, Y55, Y72 and one with a blank ident), each
  with the remark `A`. Delete them on OTH 5 or delete `C:\kln89sim\user.dat` if they disturb.
- User waypoint AIG (pre-existing).
- The second trainer instance found at the start was closed.

