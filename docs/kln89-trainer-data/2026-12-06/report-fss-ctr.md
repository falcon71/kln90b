# KLN 89 trainer: the nearest FSS and Center pages (session 7b), 2026-12-06

An agent check of the KLN 89 trainer (`C:\kln89sim\Kln89.exe`, ORS 02, demo database) in the VM "Windows 98", about
35 minutes. The VM was not started, stopped or reset; the trainer was not relaunched by this check. Every screen was
read dot by dot with `screen.py` from lossless COM screenshots, each state from two or more shots. Cells are counted 0
to 22 across the screen. The status column is cells 0 to 5, the divider is cell 6, and the page area is cells 7 to 22.
Results are **observed** unless a confidence is given. The proof screenshots are in the maintainer's local
library of trainer screenshots, `2026-12-06/fss-ctr/`, outside the repository (whole VM screen, 1920x1200; `python
screen.py <png>` reads them); the file names below are theirs.

Rows are written as `|status|page area       |`, i.e. cells 0-5 and 7-22.

## State found, changes, restore

- Found: the trainer maximized on the **initialization page at N 0°00.00' E 0°00.00'**, `Ref ----`, cursor on `Ok?`
  (`found-init-page.png`). It had been started again since the session 7a check, and the start-up message was
  `*User Data Lost` (read on the MSG page), so FPL 0 was empty and there was no active waypoint. **Two `KLN89`
  buttons were on the Windows taskbar**: a second instance was running behind the maximized one. It was not touched.
- Changes: the start-up was finished (init `WPT:` BAE, `Ok?`, database `Acknowledge?`, FOB). SET 1 was used to jump to
  GRB, to fly at GS 999, and to jump back to BAE with GS 0. The CAL group was left on CAL 2.
- Left: running maximized on NAV 1, Leg, cursor off, knob pushed in, no active waypoint, FPL 0 empty; SET 1 position
  BAE (N 43°07.01' W 88°17.06'), GS 0, **HDG 319** (the start-up gave 278; the heading had become 319 by the end of
  the flight and was not set back; it does not matter at GS 0); the `*User Data Lost` message read; the second
  trainer instance still on the taskbar.
- Because there was no active waypoint, the status column read `--.-nm` / `------` on every page below. How the FSS
  and CTR pages show the status column with an active waypoint was not seen (presumably as on any other page).

## 1. The nearest FSS pages (`FSS?`)

Through a VOR (at BAE, `fss-bae-p1-ljt.png`, `fss-bae-p2-bjb.png`):

```
|--.-nm|GREEN BAY FSS   |      FSS name + ` FSS`, left aligned from cell 7
|------|LJT VOR         |      VOR ident + ` VOR`, left aligned from cell 7
|   Leg|  Tx  122.10    |      `Tx` cells 9-10, frequency 13-18
|FSS+1 |  Rec 112.50    |      `Rec` cells 9-11, frequency 13-18; page id `FSS+1` in cells 0-4 of row 3
```

Page 2 at BAE: `GREEN BAY FSS` / `BJB VOR` / `Tx  122.10` / `Rec 109.80`, same cells.

Direct frequencies (at GRB, `fss-grb-p1.png`, `fss-grb-p2.png`):

```
|--.-nm|GREEN BAY FSS   |
|------|      118.70    |      frequency 1 in row 1, cells 13-18
|   Leg|      122.20    |      frequency 2 in row 2, cells 13-18
|FSS+1 |      122.55    |      frequency 3 in row 3, cells 13-18

|--.-nm|PRINCETON FSS   |      page 2: another FSS
|------|      122.00    |      one frequency: row 1 only, rows 2 and 3 blank
|   Leg|                |
|FSS+1 |                |
```

- **Exactly two pages**, one per point of contact; they may belong to the same FSS (BAE: Green Bay through LJT and
  through BJB) or to two FSS (GRB: Green Bay, Princeton). Seen in flight also: `STE VOR` / `Rec 110.60`, `RHI VOR` /
  `Rec 109.20`, Green Bay `122.40`, Green Bay `122.50` (one frequency each).
- **The page id is `FSS+1` on both pages** (cells 0-4, cell 5 blank); it does not change to `FSS 2` or similar.
  **No page bar** (checked on every FSS screenshot).
- Frequencies always in cells 13-18. All are six characters (`ddd.dd`), so right or left alignment cannot be told;
  the guide's figures (KLN 89 3-31, figs 3-96 and 3-97) put them in the same cells.
- Frequency rows start at row 1 when there is no VOR; with a VOR, row 1 holds the VOR and the `Tx`/`Rec` pair takes
  rows 2 and 3. No contact with two frequencies, or with one frequency and a VOR, was seen (inferred: two frequencies
  fill rows 1 and 2).
- No `INF` or `RDO` name was seen (US database).

## 2. Controls on the FSS page

| Control | Result |
|---|---|
| Inner knob pushed, either way | toggles page 1 / page 2, wrapping (6 clicks clockwise, 3 counter-clockwise, all alternating) |
| Inner knob pulled, either way | nothing (`fss-knob-pulled-no-change.png`); pushed again it walks the pages again |
| Outer knob clockwise | leaves to **the page shown before NRST**, with its page number: NAV 1 when NRST was pressed on NAV 1 (`fss-or-from-nav1.png`), CAL 2 when pressed on CAL 2 (`fss-or-from-cal2.png`) |
| Outer knob counter-clockwise | the same: NAV 1 resp. CAL 2 (`fss-ol-from-nav1.png`, `fss-ol-from-cal2.png`) |
| CLR | nothing (`fss-after-clr.png`) |
| ENT | nothing |
| CRSR | cursor on the **mode field `Leg`** (status column, cells 3-5, underlined), page id `*CRSR*` (`fss-crsr.png`). The outer knob both ways keeps it on `Leg` (no field in the page area); the inner knob on `Leg` did nothing (no active waypoint). CRSR again: cursor off, `FSS+1` back. |
| NRST | the NRST menu again, cursor on `APT?` (`fss-nrst-again.png`). CLR on that menu then returns to **the page before the first NRST** (NAV 1), not to the FSS page (`menu-clr-after-fss.png`). |

- Re-entering FSS always shows page 1 (contact 1), also when it was left on page 2 (twice).

## 3. The nearest Center page (`CTR?`)

```
|--.-nm|CHICAGO CTR     |      name + ` CTR`, left aligned from cell 7 (CHICAGO 7-13, CTR 15-17)
|------|      135.55    |      frequency in row 1, cells 13-18
|   Leg|                |
|CTR   |                |      page id `CTR` in cells 0-2 of row 3
```

- At BAE `CHICAGO CTR` 135.55 (`ctr-bae.png`); at GRB `MINNEAPOLIS CTR` 125.55 (MINNEAPOLIS 7-17, CTR 19-21,
  `ctr-grb.png`). **One frequency** in both places; rows 2 and 3 blank. The guide's fig 3-98 (KLN 89 3-32) shows two
  frequencies in rows 1 and 2, cells 13-18, so a second frequency presumably goes into row 2 (inferred).
- One page only. **No page bar.**
- Controls: inner knob pushed and pulled, both ways: nothing. CLR, ENT: nothing. CRSR: cursor on `Leg` (cells 3-5),
  `*CRSR*`; the outer and the inner knob keep it there (`ctr-crsr.png`); CRSR again gives `CTR` back. Outer knob
  either way: the page before NRST with its number (CAL 2, `ctr-or-from-cal2.png`, `ctr-ol-from-cal2.png`). NRST: the
  menu again, cursor on `APT?` (`ctr-nrst-again.png`); NRST once more on the menu returned to CAL 2.
- Watched for 60 s at GRB with GS 0 (a shot every 5 s): it stayed `MINNEAPOLIS CTR` 125.55. The change by itself
  seen by an earlier check was not reproduced here at rest; the page was not watched in flight.

## 4. `SUA?` without special use airspace

- ENT on `SUA?` (at BAE; the demo database has no SUA): **`No Nrst`** exactly as for an empty user waypoint list,
  reverse video over cells 0-5 of rows 2 and 3 (`  No  ` / ` Nrst `), steady (`sua-ent.png`, 6 shots over 2 s).
- The unit stays on the menu; **the cursor stays on `SUA?`** (cells 17-20) and keeps flashing during the message and
  after it; `Ent`, `Leg` and `*CRSR*` come back when it ends (`sua-after-no-nrst.png`, 4+ s later). Duration not
  timed this time (session 7a: about 5.5 s for USR).

## 5. Does a shown FSS page update in flight?

Flown in take-home mode from GRB at GS 999, westward (the screen logged every ~1.5 s, changes only):

```
  0.3 s  page 1: GREEN BAY FSS / 118.70 / 122.20 / 122.55
108.5 s  page 1: GREEN BAY FSS / STE VOR / Tx 122.10 / Rec 110.60
124.6 s  page 1: GREEN BAY FSS / 122.40
(inner knob to page 2)
  0.3 s  page 2: GREEN BAY FSS / RHI VOR / Tx 122.10 / Rec 109.20
 18.2 s  page 2: GREEN BAY FSS / 122.40
 68.4 s  page 2: GREEN BAY FSS / 122.50
```

- **Yes: the page shown updates by itself** while it is on screen, without any key, on page 1 and on page 2
  (`fss-flying-p1-122.40.png`, `fss-flying-p2-rhi.png`, `fss-flying-p2-updated-122.40.png`).
- **It stays on the same page number** when it updates: right after the last change the page showed 122.50; NRST,
  `FSS?`, ENT then showed page 1 = RHI VOR, and the inner knob page 2 = 122.50, so the page shown had been page 2,
  i.e. contact 2 of the new list.
- Changes 16.1 s apart (108.5 s, 124.6 s) fit the ~16 s recompute seen for the nearest waypoint lists in session 7a
  (low to medium; one clean interval only).
- The page id stayed `FSS+1` throughout.

## 6. Leaving FSS or CTR by the outer knob

- Either direction returns to **the page that was shown when NRST was pressed, with the same page number** (NAV 1;
  CAL 2), cursor off. It does not step to a neighboring page group. Four cases for FSS (NAV 1 twice, CAL 2 twice),
  two for CTR (CAL 2).
- NRST from FSS or CTR opens the menu again; CLR or NRST on that menu also returns to the page before the first NRST.

## Not observed

- The status column of the FSS and CTR pages with an active waypoint (there was none).
- A contact with two frequencies, or with one frequency and a VOR; a Center with two frequencies; `INF` / `RDO`.
- The CTR page changing while shown (watched only at rest).
- The duration of `No Nrst` after `SUA?`.
- Whether the second trainer instance on the taskbar was hung or working.