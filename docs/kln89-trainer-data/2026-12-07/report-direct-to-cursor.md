# KLN 89 trainer: the Direct To page's cursor, the blank field and the `DIR` page, 2026-12-07

An agent check of the KLN 89 trainer (`C:\kln89sim\Kln89.exe`, ORS 02, demo database) in the VM "Windows 98", about
45 minutes. The VM was not started, stopped or reset; the trainer was not relaunched. Every screen was read dot by dot
with `screen.py` from lossless COM screenshots; every state where a flash matters was taken as a burst of 4 to 12 shots
about 0.1 to 0.25 s apart. Cells are counted 0 to 22: status column 0-5, divider 6, page area 7-22. Dot rows of a text
row are 0-8 (8 = the cursor underline row, below the glyph). Screenshots: the maintainer's local library,
`2026-12-07/direct-to-cursor/`, outside the repository; file names below are theirs (`<name>-<n>.png`, n = shot of
the burst).

## Summary

1. **Blank field** (D-> on NAV 1 with nothing active, on SET 2, and after one CLR on a VOR 1 default: all three the
   same): page id `*CRSR*` (row 3, cells 0-5). Lit phase: in each of cells 11-15 the dash glyph `_` (dot row 7,
   `.#####.`) **and** the cursor underline (dot row 8, all 7 dots; one unbroken 35-dot line over cells 11-15). Dark
   phase (about 0.2-0.25 s): the five dashes go dark, **the underline row stays lit**. Nothing in reverse video. Status
   cells 0-1 empty in both phases: **no Ent prompt**. High confidence (30+ shots, 5 dark ones).
2. **Default shown** (VOR 1 AUW, D->): confirmed. Lit: `AUW` in cells 11-15 in reverse video (all 9 dot rows), Ent
   prompt in cells 0-1. Dark: cells 11-15 and 0-1 fully dark (no underline left), together. High.
3. **CRSR on the Direct To page** turns the cursor off in all three cases and **always leaves the field as five steady
   dashes `_____`** (cells 11-15, dot row 7 only, no underline, no reverse, no flash): (a) the default AUW is
   **dropped**, (b) the blank field stays dashes, (c) the typed `A` is **dropped**. Row 3 shows `DIR` (upper case) in
   cells 0-2, cells 3-5 blank. No Ent prompt; nothing flashes on the page. High.
4. **Cursor off on the Direct To page (`DIR`):** CLR nothing; ENT nothing (no Direct To starts, also after a default
   had been shown); D-> no visible change; CRSR turns the cursor back on, **on a blank flashing field** (`*CRSR*`; the
   default and the typed letters do not come back). The knobs act on the page beneath and leave the Direct To page:
   over NAV 1, inner right = NAV 2, inner left = NAV 4 (map), outer right = FPL 0, outer left = ACT 1; over VOR 1 AUW,
   inner right and inner left = VOR 2 (AUW), outer right = NDB 1 (AIG), outer left = APT 1 (Y78, the APT group's
   remembered page); over SET 2, inner right = SET 3. High for CLR, ENT, the knobs and CRSR; D-> medium-high (three
   presses, no visible change).
5. **Coming back:** after leaving `DIR` by a knob and turning back (NDB 1 then outer left; VOR 2 then inner left), the
   page beneath shows again (VOR 1 AUW, cursor off), **not** the Direct To page. High.
6. **Pulled inner knob, cursor off on `DIR` over VOR 1 AUW:** pulling changed nothing on the screen; one inner click
   right left the Direct To page to VOR 1 **BAE** (the next VOR); later, from `DIR` over VOR 1 AUW with the knob still
   pulled, one inner click left gave VOR 1 **JVL** with a flashing `9` in cell 13 of row 0 (looks like the nearest VOR
   list, rank 9). So the pulled inner knob also acts on the page beneath. Medium (one click each).

Side finding: in this run the first inner click right on a blank field and on the AUW default both gave `A` with **no
autofill** (cells 12-15 blank, underlined, also 2 s later; `q3c-typed-*`, `q3c2-typed-*`), while the 2026-12-06
report saw `ADAME` after the first click on a default. Not investigated.

## State found, changes, restore

- Found: trainer **not maximized** (maximize button at 729,167), knob pushed. It showed the Direct To page with the
  cursor off: `DIR` in row 3, field `_____`, status column `2.8nm` / `Y78` / M prompt + `Leg` (`start-max-*.png`).
  A Direct To to **Y78** was active (NAV 1 showed it) and a message was pending. CLR twice on it: nothing
  (`found-clr*`); outer right: FPL 0 (`found-or-*`); outer left: NAV 1 with Y78 (`found-ol-1`).
- Changes: maximized; the Y78 Direct To **cancelled** (NAV 1, D-> showed `Y78` in the field with `*CRSR*`, CLR blanked
  it, ENT returned to NAV 1 with nothing active; the M prompt went away with it; `cancel-*.png`). Visited SET 1-3,
  VOR 1/VOR 2, NDB 1, APT 1, ACT 1, FPL 0, NAV 2, NAV 4. The VOR page group was left in the nearest VOR list (VOR 1
  JVL, rank 9). No user data changed.
- Left: maximized on **NAV 1**, nothing active, cursor off, **knob pushed** (drawing checked, `q6-pushed-1.png`), no
  message pending, GS 0 (`final-*.png`).

## 1. Blank field

**NAV 1, nothing active, D->** (`q1-nav1-blank-1..8`, `q1-nav1-blank-b-1..12`):

```
|--.-nm|  DIRECT TO:    |      title cells 9-18
|------|                |
|   Leg|    _____       |      cells 11-15: '_' plus underline (uuuuu)
|*CRSR*|                |
```

Dot rows 7-8 of cells 9-17, lit phase and dark phase:

```
lit   d7 |.......|.......|.#####.|.#####.|.#####.|.#####.|.#####.|.......|.......
      d8 |.......|.......|#######|#######|#######|#######|#######|.......|.......
dark  d7 |.......|.......|.......|.......|.......|.......|.......|.......|.......
      d8 |.......|.......|#######|#######|#######|#######|#######|.......|.......
```

Dark shots: 1 of 8 and 2 of 12 (consecutive, about 0.11 s apart), so the dark phase is about 0.2-0.25 s; all five
cells change together. Dot rows 0-6 of cells 11-15 are dark in both phases. Cells 0-1 of row 2 have 0 lit dots in every
shot (no Ent prompt). Page id `*CRSR*` in cells 0-5 of row 3 in every shot.

**SET 2, D->** (`q1-set2-blank-1..8`): identical, dark phase in shot 7. **VOR 1 AUW, D->, CLR**
(`q1-vor-clr-blank-1..10`): identical, dark phase in shots 6-7.

## 2. Default shown

VOR 1 AUW, D-> (`q2-vor-default-1..8`): lit `|EE Leg|    AUW         |` (EE = the Ent prompt glyphs in cells 0-1)
with cells 11-15 reverse (dot rows 0-8 inverted, so the underline row is part of the reverse block); dark (shots 3-4):
cells 0-1 and 11-15 with 0 lit dots. Rows 0, 1, 3 as in section 1.

## 3. CRSR on the Direct To page

(a) **Default AUW** (`q3a2-pre-1..4` shows AUW reverse with Ent, then CRSR: `q3a2-crsr-1..6`; also
`q3a-vor-default-crsr-1..8`); (b) **blank** (NAV 1: `q3b-nav1-blank-crsr-1..8`; after CLR on VOR 1:
`q3b-vor-clr-crsr-1..6`); (c) **typed** (one inner click right on a blank field gave `A` in cell 11 reverse, cells 12-15
underlined, Ent prompt; in the dark phase cell 11 and the prompt go dark, the underlines of 12-15 stay;
`q3c-typed-*`; CRSR: `q3c-typed-crsr-1..8`; the same from the AUW default: `q3c2-*`). All give, in every shot:

```
|--.-nm|  DIRECT TO:    |
|------|                |
|   Leg|    _____       |      cells 11-15: dot row 7 '.#####.' only; no underline, no reverse
|DIR   |                |      'DIR' in cells 0-2, upper case; cells 3-5 blank
```

Nothing flashes (8 shots over 1.2 s identical), no Ent prompt. The default and the typed letter are gone.

## 4. Keys with the cursor off (`DIR`)

| key | over NAV 1 (blank) | over VOR 1 AUW (default dropped) | files |
|---|---|---|---|
| CLR | nothing (twice) | nothing | `q4b-clr*`, `q4a-clr`, `found-clr*` |
| ENT | nothing (twice) | nothing; status stays `--.-nm`, no Direct To | `q4b-ent*`, `q4a-ent` |
| inner right | NAV 2 | VOR 2 (AUW) | `q4b-ir`, `q4a-ir` |
| inner left | NAV 4 (map; row 3 status shows `>  0kt`, no page id) | VOR 2 (AUW) | `q4b-il`, `q4a-il` |
| outer right | FPL 0 | NDB 1 (AIG) | `q4b-or`, `q4a-or` |
| outer left | ACT 1 (`No active waypoints`) | APT 1 (Y78) | `q4b-ol`, `q4a-ol` |
| D-> | no visible change (twice) | no visible change | `q4b-dto*`, `q4a-dto` |
| CRSR | cursor back: `*CRSR*`, blank flashing field as in section 1 | the same, blank (AUW not back) | `q4b-crsr`, `q4a-crsr-again`, `q4-vorclr-crsr2`, `q4c-crsr-again` |

Over SET 2: inner right = SET 3 (`q4-set2-ir`). The knobs behave as on the page beneath, and the Direct To page is gone
afterwards. After CRSR back on, one CLR on the blank field returns to the page beneath (VOR 1, `back-vor*`).

## 5. Coming back

`DIR` over VOR 1, outer right to NDB 1, outer left: VOR 1 AUW, cursor off (`q5-back-vor-1`); inner right to VOR 2,
inner left: VOR 1 AUW (`back-vor4`). The Direct To page does not come back. High.

## 6. Pulled knob

`DIR` over VOR 1 AUW, knob pulled (double-click on the knob; screen unchanged, `q6-pulled-*`), inner right: VOR 1 BAE
(`q6-pulled-ir`). Inner left from there: VOR 1 AUW (`q6-pulled-il`). D->, CRSR (`DIR`, knob still pulled), inner left:
VOR 1 JVL with `9` flashing in cell 13 of row 0 (`q6-pulled-il2`, `q6-pushed-b-*`). Knob pushed again afterwards.
Medium.
