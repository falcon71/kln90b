# KLN 89 trainer check for session 8b: NAV 2, saving the present position, NAV 3, OTH 4, power cycle (2026-12-06)

One agent, about 50 minutes of trainer time, the trainer in the "Windows 98" VM (maximized, 1920x1200), read dot by
dot with `screen.py`. Screenshots: `D:/from7/x-plane/KLN90/89 trainer pics/2026-12-06/session-8b-nav/` (file names
below). Cells are 0-22; the status column is cells 0-5, cell 6 the separator line, the page area cells 7-22. `r` marks
a reverse cell, `u` an underlined cell, `¤` a special glyph. Page bar positions are display dot columns as `screen.py`
gives them: APT 1, VOR 16, INT 46, USR 61, ACT 76, NAV 91, FPL 106, SET 136, OTH 151.

Start state: NAV 1, nothing active, FPL 0 empty, SET 1 at N 0 E 0. First step: SET 1 position set to N 43°00.00'
W 88°00.00' (nearest VOR then LJT, 168° Fr 6.8 nm).

## Summary

1. **NAV 2 and saving the present position.**
   - (a) NAV 2 Ref format: row 0 `>PRESENT POSN` (cell 8 `>`, cells 9-20), row 2 `Ref:` cells 8-11 and the VOR
     ident from cell 15, row 3 radial cells 8-10, degree cell 11, `Fr` cells 12-13, distance right-aligned ending
     with `nm` in cells 19-20. **CRSR lands on `PRESENT POSN` (cells 9-20 underlined).** With the cursor there
     **CLR toggles Ref <-> lat/lon** (`N 43°00.00'` / `W 88°00.00'` in rows 2-3: hemisphere letter cell 10, degrees
     cells 12-13, degree sign cell 14, minutes cells 15-19, `'` cell 20). In Ref format OR moves the cursor on to the
     Ref field (cells 15-19 underlined); in lat/lon format OR stays on `PRESENT POSN`. **The format stays** after
     NAV 1 and back and after FPL 0 and back (contradicts the older memory note "reverts after leaving"). High.
   - (b) **ENT with the cursor OFF opens the save page; ENT with the cursor ON `PRESENT POSN` does nothing** (tried
     twice). Works from both formats. The page:
     ```
     row 0 |--.-nm|  Save WPT at   |   'Save WPT at' cells 9-19
     row 1 |------|   N 43°00.00'  |
     row 2 |¤¤ Leg|   W 88°00.00'  |   cells 0-1 Ent prompt (flashes together with the field)
     row 3 |*CRSR*|WPT Id:USR01    |   'WPT Id:' cells 7-13, ident cells 14-18, all 5 underlined
     ```
     **No page bar.** Cursor on, whole ident underlined, no reverse cell. Binary: `Save WPT at` at file offset
     0x5D0C7, `WPT Id:` at 0x62850. High.
   - (c) **Default = the lowest free `USR##`.** No USR## → USR01; after saving USR01 → USR02; with USR01 and USR03
     existing (USR03 typed by hand) → **USR02**; with USR01-03 → USR04; after deleting USR01 on OTH 4 → **USR01**
     again. High. (Binary: a literal `USR01` at 0x631F8.)
   - (d) **An existing user waypoint ident (`A`) → `Overwrite:A    ?`** in row 3 (`Overwrite:` cells 7-16, ident
     cells 17-21, `?` cell 22, cells 7-22 underlined) with the Ent prompt; CLR there returns to `WPT Id:A`; ENT
     overwrites: `A` moved to the present position and its USR 1 showed. Binary: `Overwrite:%5.5s?` at 0x62875.
     **A VOR ident (`BAE`) is accepted without any question**: ENT went straight to USR 1 of a new user waypoint
     `BAE` (no refusal, no Duplicate list). High.
   - (e) Keys on the save page (cursor on): **IR/IL edit the ident** (the first click puts `A` in cell 14, reverse,
     the rest blank; no autofill on this page), OR then walks the characters; **OL moves the cursor to the
     status-column mode field `Leg`** (cells 3-5 underlined, Ent prompt gone), OR back to the ident. **CLR with the
     unedited default leaves to NAV 2** (cursor off, after about 1 s); **CLR after an edit restores the default
     `USR02`** (a second CLR leaves). **CRSR turns the cursor off and the page id becomes `SAV`** (status row 3
     cells 0-2) on the same page; then ENT, CLR and IR/IL do nothing, **OR or OL returns to NAV 2**, CRSR turns the
     cursor back on (on the ident). Binary: `SAV` sits in the page-group name table
     (`... SUA FSS CTR SAV ALT NRT DIR DUP TYP`, 0x5D1D8). High.
   - (f) **After an accepted save: USR 1 of the new waypoint**, cursor off, page id `USR 1`, page bar at the USR
     position (dot column 61): `USR01` (cell 8) / lat / lon / `>  0°To  0.0nm`. IR → USR 2 (`Ref:    LJT`,
     `Rad:   168.0°`, `Dis:    6.8nm`), IL back; OR → ACT 1 (`No active waypoints`), OL back to USR 1. Normal
     USR-group behavior. High.
   - (g) Ref entry `OBK` (a VOR) on NAV 2: **ENT shows an approval page = VOR 1 of OBK** (ident cells 8-10
     reverse, flashing, `113.00`, `NORTHBROOK`, lat/lon, page id `VOR 1`, page bar at VOR, Ent prompt); ENT returns
     to NAV 2 with `Ref:   OBK`, `355°Fr 46.6nm`, cursor still on the Ref field. OBK held with the cursor off for
     15 s on the page; **after NAV 1 and back to NAV 2 the Ref was LJT again** (the nearest VOR). High. An airport
     reference was not tried.
2. **NAV 3.**
   - (a) GS 0, nothing active: `Time  UTC  2222` / `Depart     ----` / `ETA ------ ----` / `Flight    --:--`.
     With a Direct To (OBK) at GS 0: `ETA OBK    ----`. High.
   - (b) **`Depart` and `Flight` appear at once** on `Ok?` with GS 60: `Depart     2224` (HHMM, cells 18-21),
     `Flight     0:00` (H:MM, cells 18-21; the `--:--` placeholder is cells 17-21). **At GS 0 `Flight` stops**
     (0:01 held for 3 minutes, UTC 2225 -> 2228); **GS 60 again: `Depart` stays 2224, `Flight` resumes from 0:01**
     (0:02 a minute later). High.
   - (c) **CRSR lands on the time-zone field** (`UTC` cells 13-15 underlined); OR does not move the cursor (the
     only field). **IR changes the zone at once** (no ENT, no Ent prompt): UTC -> GST, every time on the page
     converted (2230 -> 1930, Depart 2224 -> 1924). **SET 2 shows the change** (`TIME 1931:09 GST`,
     `Greenland Std`). IL back to UTC. High.
   - (d) **ETA ident**: FPL 0 empty + Direct To -> the Direct To waypoint (`ETA OBK`). FPL 0 `A OBK C29` with a
     Direct To to OBK (a plan waypoint) -> **`ETA C29`** (the last FPL 0 waypoint). FPL 0 leg A -> OBK active ->
     **`ETA C29`**. FPL 0 non-empty + Direct To to LAIKE (not in the plan) -> **`ETA LAIKE`**. Format: `ETA` cells
     7-9, ident from cell 11, time HHMM cells 18-21 in the selected zone. High.
3. **OTH 4 with a user waypoint active (Direct To USR02).**
   - (a) Row `      USR02 ¤   `: ident cells 13-17, **the active-arrow glyph in cell 19**. A user waypoint in
     FPL 0 shows the plan number there instead (`A     0`, `0` in cell 19). High.
   - (b) **Refused at CLR** (no `Del ?` question): status rows 2-3 show **`Active` / ` Wpt  `**, cells 0-5
     reverse, steady (no flashing), for **about 4.4 s**, then `   Leg` / `*CRSR*` return; the row and the cursor on
     it stay unchanged throughout. Same for `A` in FPL 0: **` Used ` / `In Fpl`**, reverse, about 5.5-6 s. Matches
     the binary scratchpad table (`Active Wpt  ` 0x5D604, ` Used In Fpl` 0x5D65F). High.
4. **First page after a power cycle.** Direct To USR02 active, FPL 0 empty -> relaunch -> **NAV 1, nothing active**
   (`--.-nm`, `0kt`, `DTK ---°`, deviation bar `FLAG`). With FPL 0 `A OBK C29` and a Direct To USR02 active (case 1
   of the run; the Direct To had been made before the plan was entered) -> relaunch -> **NAV 1 with the plan leg
   A -> OBK active** (the Direct To dropped, FPL 0 restored and oriented). Never USR 1. The initialization page
   showed `WPT:` blank both times. High. The NDB case was not run.

## Question 1 details

### 1a: NAV 2 (`10-nav2-*.png`, `11-nav2-crsr-*.png`, `12-nav2-clr-*.png`, `13-nav2-clr2/3-1.png`, `14-nav2-ll-or-*.png`, `15-nav2-ref-or-*.png`)

Cursor off, Ref format:
```
row 0 |--.-nm| >PRESENT POSN  |
row 1 |------|                |
row 2 |   Leg| Ref:   LJT     |
row 3 |NAV 2 | 168°Fr  6.8nm  |
```
Status row 1 shows `------` on every page but NAV 1 while nothing is active, and the active waypoint's ident when
one is (`OBK`, `USR02`, `LAIKE`); NAV 1 shows the GS there.

CRSR: cells 9-20 of row 0 underlined. CLR -> lat/lon format:
```
row 0 |--.-nm| >PRESENT POSN  |
      |         uuuuuuuuuuuu  |
row 2 |   Leg|   N 43°00.00'  |
row 3 |*CRSR*|   W 88°00.00'  |
```
CLR again -> Ref format; a third CLR -> lat/lon (toggles each time). In Ref format OR -> Ref field cells 15-19
underlined. With SET 1 at N 0 E 0 the Ref read `_____` and row 3 `---°Fr ----nm` (`01-nav2-*.png`).

Format persistence: lat/lon kept after NAV 1 and back (`70-nav2-return-1.png`), after FPL 0 and back
(`72-nav2-return2-1.png`), and after a CLR out of the save page (`69-nav2-ll-back-1.png`).

### 1b: the save page (`17-nav2-off-ent-*.png`, `21-nav2-on-ent-*.png`, `22-nav2-on-ent2-*.png`, `68-nav2-ll-ent-1.png`)

As in the summary. Shot 1 of `17-...` caught the blink phase: ident blank and the Ent prompt off together.

### 1c: numbering (`18-save-usr01-ent-*`, `23-nav2-off-ent-2nd-*`, `29-save-usr03-*`, `30-save-usr03-ent-*`, `31-save-3rd-default-*`, `57-save-usr02-1`, `58-save-after-123-*`, `61..63-oth4-*`, `65-save-after-del01-*`)

Typing USR03: IR*20 for `U` (first click gives `A`), OR + IR*19 `S`, OR + IR*18 `R`, OR + IR + IL*11 `0` (from `A`
IL steps blank, 9, 8, ... 0), OR + IR + IL*8 `3`. No autofill on the save page at any point (`U`, `US` gave none).
OTH 4 delete of USR01: CLR -> `Del  USR01  ?` (row 3 cells 8-20 underlined, Ent prompt), ENT -> gone, cursor on the
next entry.

### 1d: existing idents (`32-save-a-*`, `33-save-a-ent-01..12`, `34-overwrite-clr-*`, `35-overwrite-again-*`, `36-overwrite-ent-*`, `38..40-save-b*`)

```
row 0 |--.-nm|  Save WPT at   |
row 1 |------|   N 43°00.00'  |
row 2 |¤¤ Leg|   W 88°00.00'  |
row 3 |*CRSR*|Overwrite:A    ?|
      |       uuuuuuuuuuuuuuuu|   cells 7-22 underlined; the text flashes, the underline stays
```
ENT on it -> USR 1 of `A` at N 43°00.00' W 88°00.00'. Whether A's stored remark survived was not checked. `BAE`:
`40-save-bae-ent-*`, USR 1 `BAE` within 0.5 s, nothing in between.

### 1e: keys on the save page (`24-save-or-*`, `25-save-ir-*`, `42-save-or2-*`, `43-save-ol-*`, `44-save-or-back-*`, `45-save-clr-*`, `46-save-edit-1`, `47-save-edit-clr-*`, `48-save-crsr-*`, `49..56-sav-*`)

Cursor off on the save page:
```
row 0 |--.-nm|  Save WPT at   |
row 1 |------|   N 43°00.00'  |
row 2 |   Leg|   W 88°00.00'  |
row 3 |SAV   |WPT Id:USR02    |   no page bar
```
Ways out without saving: CLR (default ident; after an edit CLR twice), or CRSR then either outer-knob direction. All
return to NAV 2 with the cursor off.

### 1g: Ref (`73-ref-ir-*`, `74-ref-o-*`, `75-ref-obk-ent-01..08`, `76-ref-obk-approve-*`, `77-ref-obk-off-15s-1`, `78-ref-after-leave-1`)

The first IR in the Ref field gives `A` (cell 15 reverse, Ent prompt) and row 3 dashes `---°Fr ----nm` while the
entry is pending. IR*14 more -> `O` with autofill `OBK`.

## Question 2 details (`79-nav3-*`, `83-nav3-dto-*`, `88..89-*`, `92..94-*`, `97..98-*`, `99..104-*`, `116-nav3-fpl-1`, `122-nav3-leg-*`, `126-nav3-dto-offplan-*`)

```
row 0 |--.-nm|Time  UTC  2222 |   'Time' 7-10, zone 13-15, HHMM 18-21
row 1 |------|Depart     ---- |   'Depart' 7-12, 18-21
row 2 |   Leg|ETA ------ ---- |   'ETA' 7-9, ident 11-16 (dashes when none), 18-21
row 3 |NAV 3 |Flight    --:-- |   'Flight' 7-12, 17-21
```
Flying: `Time  UTC  2224` / `Depart     2224` / `ETA OBK    2325` / `Flight     0:00` right after `Ok?`
(`88-nav3-gs60-t0-1.png`); one minute later ETA 2312 and Flight 0:01. At GS 0 the ETA goes back to `----`. The
trainer clock ran slow (about 3.5 min of trainer time in 4.5 min of host time). The `Flight` threshold speed was not
measured.

Time zone (`100-nav3-tz-ir1-*`): `Time  GST  1930`, `Depart     1924`, `ETA OBK    2016`; the zone cells flash with
the cursor. SET 2 afterwards (`102-set2-*`): `DATE 06 DEC 26` / `TIME 1931:09 GST` / `Greenland Std` /
`Mag Var: >Auto`. Binary zone table order (0x5D220): UTC GST GDT ATS ATD EST EDT CST CDT MST MDT PST PDT AKS AKD
HAS HAD SST SDT LCL; UTC's long name is `Cord Univers/Z`.

ETA cases: `116-nav3-fpl-1.png` (Direct To OBK, OBK in FPL 0: `ETA C29    0045`), `122-nav3-leg-*` (leg A -> OBK:
`ETA C29    0045`), `126-nav3-dto-offplan-*` (Direct To LAIKE: `ETA LAIKE  2328`). 0045 is the arrival time at
C29 along the plan.

## Question 3 details (`138-oth4-scroll-*`, `139-oth4-on-usr02-*`, `140-*`, `141-*`, `142-oth4-clr-active-timing-*`, `143-oth4-on-a-*`, `144-oth4-clr-infpl-*`)

```
row 0 | ¤.¤nm|User Waypoints  |
row 1 |USR02 |      F         |
row 2 |Active|      USR02 ¤   |   cells 0-5 reverse; ident cells 13-17 underlined (cursor); cell 19 active arrow
      |rrrrrr       uuuuu     |
row 3 | Wpt  |      USR03     |   cells 0-5 reverse
      |rrrrrr                 |
```
The 24-shot burst `142-oth4-clr-active-timing-*` (about 0.2 s apart): the scratchpad from the first shot to 4.4 s,
gone at 4.6 s. `144-oth4-clr-infpl-*`: ` Used ` / `In Fpl` to 5.7 s, gone at 6.4 s (looser timing). In both the
scratchpad appeared within 0.5 s of CLR. ENT was not pressed after the refusal (no question was open).

## Question 4 details (`145-before-close-1`, `146..148-*`, `149..155-*`, `156-before-close2-1`, `157-relaunch2-*`, `158-first-page-usr-*`)

Relaunch: title-bar X at 1909,8; Kln89 icon at 689,135 (double-click); the small window's maximize button was at
772,210, then 794,232. Start-up pages: WARNING, self test (`Pass`), initialization (`06 DEC 26   2249 UTC` /
`WPT:         Ref Y78` / position / `Ok?`), database (`OSHKOSH DEMO  Data Base` / `Expired 03 MAR 1997`, the
second time with `Acknowledge?` underlined in row 3), `Enter Total FOB` `0002`, then the first page. Both runs:
NAV 1 (`148-first-page-*`, `158-first-page-usr-*`).

## Left behind

- Trainer running maximized on NAV 1, Leg, nothing active, cursor off, knob pushed (drawing checked), no message
  pending. Relaunched twice in this check (two closes with the title-bar X).
- FPL 0 empty. SET 1 position about N 42°54.6' W 87°59.5', GS 0, heading about 1°. SET 2 zone UTC.
- User waypoints: USR01, USR02, USR03 and the user waypoint `BAE` were created and deleted again. **`A` was
  overwritten**: it is now at N 43°00.00' W 88°00.00' (it was at N 0 E 0); its remark was not checked. The other
  user waypoints (1-9, B-F at N 0 E 0) and the remarks of the earlier check are otherwise unchanged.
- An MS-DOS prompt window and the `kln89sim` Explorer window are open behind the trainer.
- Helper scripts (scratch, not kept): copies of `do.ps1` and `burst.ps1` in the session scratchpad.
