# KLN 89 trainer: the ALT button, ALT 1, ALT 2 and VNAV, NAV 1's VNAV line, SET 9 (2026-12-09, session 14)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B GPS ORS 02`) in the VM "Windows 98" for
session 14. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`), each state from two or three shots 0.3-0.45 s apart
because the cursor flashes. The screenshots are in the maintainer's local library of trainer screenshots,
`2026-12-09/session-14-alt/`, outside the repository; this report names them by file name (`<name>-<n>.png`, n = shot
number of a burst). The VM was not started, stopped, reset or paused; the trainer program was closed and started once
(for the relaunch question). About 1 h 50 min, driven by mouse only.

**Conventions.** Cells 0 to 22 across the screen; the status column is cells 0-5, the divider cell 6, the page area
cells 7-22. Rows 0 to 3 from the top. In the screen dumps `¤` stands for a glyph that is not a plain character (large
digits, the degree sign, the plus-minus sign, the arrows, the CDI dots, the message and Ent prompts); a line of `u`
under a row marks underlined cells (the cursor), `r` cells in reverse video. Cell 22 is half hidden under the window
frame; its glyphs were matched on their visible columns. "Observed" = seen on the screen; "inferred" = my reading.
Every field below that "flashes" keeps its underline lit and only its characters go dark (as recorded 2026-12-04).

**Found state.** Maximized on NAV 1, Leg, cursor off, knob pushed, Direct To `CLI` (NDB, 101 NM north) active, FPL 0
empty, the message `*GPS Course is 355°` pending (flashing `M`), SET 1 N 42°57.97' W 88°18.09' GS 0 HDG 355, baro
29.92", ALT 2 `Vnv Inactive` with every value 0, SET 8 `"` / `ft` / `nm-kt`, SET 9 `Alert: OFF` (`s00-found`,
`a01-alt1`, `a02-alt2`, `b21-set8`, `j01-set9`). The pending message was read on the way (`a20-alt1-msg`).

## A. The ALT button

### A1. ALT, ALT, ALT from NAV 1

| Start | 1st ALT | 2nd ALT | 3rd ALT | Shots |
|---|---|---|---|---|
| NAV 1, cursor off | ALT 1, cursor on the baro, `*CRSR*` | ALT 2, cursor on the selected altitude, `*CRSR*` | NAV 1, cursor off, page id `NAV 1` | `a01-alt1`, `a02-alt2`, `a03-alt3` |
| NAV 1, cursor on line 2 (the CDI) | ALT 1, cursor on the baro | ALT 2, cursor on the selected altitude | NAV 1, cursor still on line 2 | `a04-nav1-crsr`, `a05-alt1c`, `a06-alt2c`, `a07-nav1back` |
| NAV 1, cursor on line 2; ALT 2 left from the VS field | | | NAV 1, cursor on line 2 | `a32-nav1` |

- High: the ALT pages lie over the page you came from; the third press returns to it exactly as it was, cursor state
  and cursor field included.
- **Each ALT page always opens with the cursor on**, ALT 1 on the baro and ALT 2 on the selected altitude, also after
  the cursor had been moved to `Leg` on ALT 1 (`a30-alt1-leg`, `a31-alt2-from-leg`), to the VS field on ALT 2 and
  back round (`a33-alt1-again`, `a34-alt2-again`), and after the cursor was turned off on ALT 1 (`a79-alt1off-alt`):
  high.
- ALT from ALT 2 with the cursor off returns to NAV 1 (`a80-alt2off-alt`).

### A2. The status column on ALT 1 and ALT 2

```
ALT 1:  | ¤¤¤nm|  BARO:29.92"   |     row 0: distance to the active waypoint (large digits)
        |CLI   |                |     row 1: the ACTIVE WAYPOINT'S IDENT, not the groundspeed
        |¤¤ Leg|  MSA   2800ft  |     row 2: message prompt in cells 0-1, mode field cells 3-5
        |*CRSR*|  ESA   3200ft  |     row 3: *CRSR* (cursor on) or the page id `ALT 1`
nothing active:   |--.-nm|  ...   and  |------|  in row 1
```

- Row 1 holds the active waypoint ident on both ALT pages (on NAV 1 it holds `0kt`); with nothing active it is
  `------` (`d03-alt1-none`, `d04-alt2-none`). Row 3: `*CRSR*` with the cursor on, `ALT 1` / `ALT 2` with it off
  (`a40-alt2-crsroff`, `a41-alt2-off-ir`). In OBS mode row 2 shows the course (`354`) as on other pages
  (`a66-alt1-obs`, `a77-alt2-obs`). High.

### A3. `Leg` and the cursor order

- ALT 1: `Leg` (cells 3-5), then the baro (cells 14-18). The outer knob counter-clockwise from the baro reaches `Leg`
  and stops there; clockwise from the baro it stays on the baro (`a08-alt1-ol`, `a09-alt1-ol2`, `a10-alt1-or`,
  `a11-alt1-or2`). High.
- ALT 2 with VNAV inactive: `Leg`, indicated altitude (cells 8-12), selected altitude (18-22), waypoint (7-12),
  offset (16-18), GS (10-12), VS (15-19); the knob stops at both ends (`c01`-`c03`, `c04-or2`, `c05-or3..7`). High.
- **ALT 2 with VNAV armed or counting down: the indicated altitude is no stop**; counter-clockwise from the selected
  altitude the cursor goes straight to `Leg` (`l08-sel`, `l09-sel-ol`). High (one run, unambiguous).

### A4. CRSR, the knobs, CLR and ENT with the cursor off

| Action, cursor off | ALT 1 | ALT 2 | Shots |
|---|---|---|---|
| CRSR | cursor on the baro | cursor on the FIRST field: the indicated altitude when inactive (not the selected altitude, where the ALT key puts it); the selected altitude when VNAV runs | `a58-alt1-crsron`, `a57-alt2-crsron`, `l11-on` |
| inner knob, either way | to ALT 2, cursor off | to ALT 1, cursor off (toggles, both directions) | `a41`-`a44` |
| outer knob clockwise | leaves the ALT page: FPL 0 (the page group after NAV, where we came from) | the same; with NAV 1's cursor on underneath, it went back to NAV 1 and moved NAV 1's cursor from line 2 to line 4 | `a48-alt1-off-or`, `a45-off-or` |
| outer knob counter-clockwise | (not tried) | leaves the ALT page: ACT 1 (the group before NAV) | `a51-alt2-off-ol` |
| CLR, ENT | nothing | nothing | `a53`, `a54`, `a55`, `a56` |

- Inferred from the outer-knob rows: with the cursor off, the outer knob is passed to the page underneath, which
  drops the ALT page. High for what was seen (three runs).

### A5. D->, NRST, MSG, OBS on the ALT pages; ALT on the Direct To page and the NRST menu

| Pressed on | Shows | Then | Returns to | Shots |
|---|---|---|---|---|
| D-> on ALT 1 | Direct To page, default `CLI` (the active waypoint) in reverse | CLR, CLR | ALT 1, cursor on the baro | `a60`-`a62` |
| D-> on ALT 2 | Direct To page | CLR, CLR | ALT 2, cursor on the selected altitude | `a71`, `a72` |
| NRST on ALT 1 / ALT 2 | the NEAREST menu, cursor on `APT?` | CLR | **NAV 1** (the page beneath), cursor off, not the ALT page | `a63`, `a64`, `a73`, `a74` |
| MSG on ALT 1 (message pending) | the message page (`*GPS Course is 355°`) | MSG | ALT 1, cursor on the baro; the `M` gone | `a20`, `a21` |
| MSG on ALT 2 (none pending) | ` No Message` (row 1, cells 5-14) | MSG | ALT 2, cursor on the selected altitude | `a75`, `a76` |
| OBS on ALT 1 / ALT 2 (cursor on) | stays on the page, OBS mode, cursor on the course (`354`) | OBS | Leg, cursor OFF, page id `ALT 1` / `ALT 2` | `a66`, `a67`, `a77`, `a78` |
| ALT on the Direct To page | ALT 1 (cursor on the baro) | ALT, ALT | ALT 2, then **NAV 1**: the Direct To page is dropped | `a81`-`a84` |
| ALT on the NEAREST menu | ALT 1 | ALT, ALT | ALT 2, then NAV 1: the menu is dropped | `a85`-`a87` |

High for every row (one run each, clean reads). The OBS behavior is the session 13 rule (the cursor leaves only the
course).

## B. ALT 1

```
| ¤¤¤nm|  BARO:29.92"   |     `BARO:` cells 9-13, value 14-18 (underlined 14-18), `"` 19
|CLI   |                |
|¤¤ Leg|  MSA   2800ft  |     `MSA` 9-11, value right aligned 15-18, `ft` 19-20
|*CRSR*|  ESA   3200ft  |     `ESA` 9-11, value 15-18, `ft` 19-20; dashed: `-----ft`, dashes 14-18
mB:     |  BARO:  745mB  |     value right aligned 15-18 (underlined 15-18, four cells), `mB` 19-20
hP:     |  BARO:  745hP  |
```

- **The baro field is one whole value, not digits:** 0.01" per inner click both ways (`b01`, `b02`, `b03`), applied at
  once (no reverse video, no Ent prompt; with no message pending the prompt cells stayed empty, `b03-baro-il`). ENT
  and CLR on it do nothing (`b04`, `b05`). The pulled inner knob also steps 0.01" (`b06`, `b07`; the knob drawing was
  compared pulled and pushed). High.
- **Range 22.00" to 32.99", and it wraps both ways:** 31.05 + 200 clicks = 22.05 (exact if 32.99 wraps to 22.00);
  22.00 IL -> 32.99, IR -> 22.00 (`b08`-`b12`). High.
- **mB and hP (SET 8):** 1 per click, the same range in those units, 745 to 1117, wrapping both ways (745 IL -> 1117,
  1117 IR -> 745; `b23`-`b28`, `b31`, `b32`). The value is kept in inches with 0.01" (inferred): 22.00" showed as 745,
  746 hP showed as 22.03", 1013 hP as 29.91" (`b34-alt1-in`, `b39-alt1-in2`). The baro was set back to 29.92" and SET 8
  to inches.
- **MSA / ESA:** MSA 2800 ft at the aircraft throughout. ESA 3200 ft with the Direct To `CLI`; 5500 ft with FPL 0 to the
  user waypoint `B` (N 0° E 0°) after the relaunch (`m06-alt1`). **With nothing active (Direct To cancelled): ESA
  `-----ft`**, but only from the second look; the first look right after the cancel still showed 3200 (inferred: the
  ESA is computed in the background with some lag) (`d03-alt1-none`, `d14-alt1-none-again`). High for the dashes.

## C. ALT 2

### C1. Layout

```
| ¤¤¤nm|Vnv Inactive    |     status line, cells 7-
|CLI   |:00000 to :00000|     `:` 7, indicated 8-12; `to` 14-15; `:` 17, selected 18-22
|   Leg|CLI   :  +00nm  |     waypoint 7-11 (underline 7-12, six cells); a colon in cell 13 always; offset sign 16, 17-18, `nm` 19-20
|*CRSR*|GS:000  +0000fpm|     `GS:` 7-9, GS 10-12; VS sign 15, digits 16-19, `fpm` 20-22
```

- The colon in row 2 cell 13 is drawn in every state and is no field (observed; its meaning is not known).
- While VNAV is armed, counting down or giving an advisory altitude, the indicated altitude's colon is gone
  (` 08000 to :00000`) and the field is no stop (A3) (`h00-vs-on`, `h22-b-vs100`). Back to Inactive the colon returns
  (`h30-sel-inactive`, `h51-vs-ir1`). High.

### C2. The fields

| Field | Step and mechanics | Range observed | ENT / CLR | Shots |
|---|---|---|---|---|
| Indicated altitude (`:`) | whole value, 100 ft per click, also with the knob pulled; applies at once | 0 is the floor: IL at 00000 stays 00000 (no negative, no wrap); the top was not reached (it would take ~1000 clicks) | nothing / nothing | `g01`-`g07` |
| Selected altitude | whole value, 100 ft per click, applies as turned (confirms 2026-10-11), **not digit-wise** | 0 is the floor (IL at 0 stays 0); top not reached | nothing / nothing | `g10`-`g13`, `l00`, `l01` |
| Waypoint | a selector, no ident entry: the active waypoint, then the FPL 0 waypoints after it; clockwise it **stops at the last** (no wrap), counter-clockwise it stops at the active waypoint | FPL 0 `BAE CLI BAE B`, Direct To to row 2 `CLI`: CLI -> BAE -> B -> B; IL from CLI stays CLI | nothing / nothing | `f20`-`f22`, `l02`, `l03` |
| | only an off-plan Direct To (FPL 0 empty): `CLI` only, the knob changes nothing | | | `o00`-`o02` |
| | nothing active: the field is blank, still a stop, the knob does nothing | | | `d05`, `d09`, `d10` |
| Offset | 1 NM per click; the sign follows the value (`+01`, `+00`, `-01`); 0 shows as `+00`; stops at the ends (no wrap); the value is kept when the waypoint changes | -99 to +99, **but the positive end is capped by the leg after the waypoint**: with `CLI` (next leg CLI -> BAE, 92.2 NM computed) the top was `+91`; changing the waypoint from `B` (+99) to `CLI` clamped it to +91. `BAE` (next leg 5 000+ NM) and `B` (last waypoint) went to +99. -99 reached with CLI (101 NM ahead) and BAE | nothing / nothing | `g20`-`g38`, `l04`, `l05` |
| GS | whole value, 1 kt per click | IL at 000 stays 000 (no wrap); top not reached | nothing / nothing | `g40`-`g42`, `l06`, `l07` |
| VS | whole value, 100 fpm per click; IL = more negative | `-9900` is the end (IL there stays); turning IR from `-0100` gives `+0000` and makes VNAV Inactive; IR at `+0000` stays: **no positive VS** | nothing / nothing | `h51`-`h56` |

- **The VS field with nothing active shows `-----fpm`**; with the cursor on it it shows `+0000`, which the knob cannot
  change (`d04`, `d08`, `d11`-`d13`), as 2026-11-27 saw for steep geometry.
- **The VS field shows the required VS while Inactive** (cursor elsewhere): `-0200` for 8000 ft over 100.97 NM at
  120 kt (158.4 fpm), `-0100` for 7000 ft (138.6) and 6000 ft (118.8); at 8000 ft, GS 112 -> `-0100` (147.9),
  113 -> `-0100` (149.2), 114 -> `-0200` (150.5), 115 -> `-0200` (151.9), distance computed from the SET 1 and NDB
  coordinates (`g44`-`g51`). **Rounded to the nearest 100 fpm, the half up**: truncation (`-0100` at 158) and rounding
  up (`-0200` at 119) are both refuted. High for the trainer. This contradicts the 2026-11-27 record's "truncated to
  100 fpm" for steep angles; that reading may not have discriminated.
- **A GS change rescales the VS and keeps the start point** (inferred: the trainer holds the descent angle): `-9900`
  at 136 kt became `-7400` at 101, `-7300` at 100, `-7200` at 99, `-7100` at 98 (9900 x GS / 136, rounded to 100)
  (`k01`-`k04`); `-0200` at 120 kt stayed `-0200` at 135 (225 -> 200) while the countdown went from 10:27 to 09:17,
  i.e. the same 20.9 NM to the start at both speeds (`h02`, `h03`). High for the observation; whether the unit does
  this or only the trainer is open.
- Moving the cursor onto the VS field from Inactive started VNAV at once with the required value (`Vnv Alt 08000'`,
  though at -200 fpm the start lay 21 NM ahead) (`h00-vs-on`); with a required `+0000` it did not start (`h21-b-vs`).
  Known trainer behavior (2026-10-06, 2026-11-27); not a rule to copy.

### C3. The status line (row 0, cells 7-)

| State | Text, exactly | Shots |
|---|---|---|
| Inactive | `Vnv Inactive` (7-18) | `a02` and throughout |
| Armed (start more than an hour away) | `Vnv Armed` (7-15) | `h22-b-vs100` (B, 5300 NM), `k03`, `k04` |
| Countdown | `Vnv in 23:47`, `Vnv in 14:31`, `Vnv in 10:27`, **`Vnv in 09:17`**, `Vnv in 59:55`, `Vnv in 00:00`: `Vnv` 7-9, `in` 11-12, minutes 14-15 **zero padded**, `:` 16, seconds 17-18 | `h01`, `h46`, `h02`, `h03`, `k05`, `h42` |
| Advisory altitude | `Vnv Alt 08000'`, `Vnv Alt 04500'`, `Vnv Alt 10500'`: `Vnv Alt` 7-13, five digits zero padded 15-19, an apostrophe in 20 | `h00`, `h12`, `h47` |

- **Countdown to Armed at 60 minutes:** GS 100 gave `Vnv in 59:55`, GS 99 (about 60:35 to the start, computed) gave
  `Vnv Armed` (`k02`, `k03`). High.
- The advisory altitude is a multiple of 100 ft (4490 -> 04500, 10454 -> 10500 computed; nearest vs up not
  discriminated).
- `Vnv in 00:00` came with the flashing `M` (the VNAV alert) when the cursor moved onto a VS that was already set
  (`h42-vs`); it stayed at 00:00 through a GS tick, and changing the VS gave a normal countdown again. MSG removed the
  `M` without showing a message page, as on 2026-11-27, so the alert text was not read (`h43`, `h44`). Trainer state,
  low value as evidence.
- Side readings: the indicated altitude was overwritten by an advisory value at some state changes (04500 after a
  waypoint change, 10500 after re-arming, `h20`, `h53`) and not at others (12000 kept at VS -> 0, `h51`); after the
  relaunch the selected altitude, the waypoint (now the active one), the offset and the VS were reset, while the
  indicated altitude (10500) and **the GS (100) were kept** (`m07-alt2`). The relaunch also kept FPL 0 and the baro
  and dropped the Direct To (`m05`, `m06`).

## D. NAV 1 line 4 with VNAV

CLR on line 4 cycles `To`, `Fr`, the VNAV text (`i01`-`i03`); the field is cells 8-16 (underlined), `>` in cell 7.

| VNAV state | Line 4, exactly (cells 7-16) | Shots |
|---|---|---|
| Inactive | `>Vnv Off  ` (`Vnv` 8-10, `Off` 12-14) | `i30-nav1-off` |
| Armed | `>Vnv Armed` (`Armed` 12-16) | `i20-nav1-armed` |
| Countdown | `>Vnv  9:17`, `>Vnv 59:55`: minutes **blank padded** (cells 12-13), `:` 14, seconds 15-16, no `in` | `i03-l4-clr2`, `i51-nav1-cd2` |
| Advisory altitude | `>Vnv  4500`, `>Vnv 10500`: right aligned to cell 16, blank padded, **no apostrophe, no unit** | `i10-nav1-adv`, `i40-nav1-adv5` |

- High (each from two or three shots). Note the two differences to ALT 2: zero padded `09:17` there, blank padded
  ` 9:17` here; `08000'` there, ` 4500` here. The choice of the VNAV text survived page changes and the ALT pages, and
  was back on `To` after the relaunch (`p03-nav`).

## E. SET 9

```
Alert OFF:  | ¤¤¤nm|   Altitude     |    `Altitude` 10-17
            |CLI   | Alert: OFF     |    `Alert:` 8-13, value 15-17 (underlined 15-17 also for `ON`)
            |   Leg|                |    rows 2 and 3 blank
            |SET 9 |                |
Alert ON:   |   Leg| Warn: ¤200ft   |    `Warn:` 8-12, `±` 14, value 15-17 (underlined 15-17), `ft` 18-19
            |*CRSR*| Volume: 00     |    `Volume:` 8-14, value 16-17 (underlined 16-17)
```

- The page shows the alert settings, no "disabled" text (`j01-set9`). CRSR lands on `Alert`; the inner knob toggles
  OFF/ON at once (no Ent prompt). **With OFF, Warn and Volume are not drawn** and `Alert` is the only field besides
  `Leg` (`j17`-`j19`). `Leg` is a stop (outer knob counter-clockwise from `Alert`).
- Cursor order with ON: `Leg`, `Alert`, `Warn`, `Volume` (the last; the outer knob stays there, `j14`).
- **Warn:** 100 ft per click, **±200 to ±900, wrapping both ways** (900 IR -> 200, 200 IL -> 900; `j05`-`j09`).
  The `±` is the single plus-minus glyph in cell 14.
- **Volume:** 1 per click, **00 to 99, wrapping both ways** (00 IL -> 99, 99 IR -> 00; `j11`-`j13`).
- ENT does nothing on Volume (`j15`); no field showed a pending state. High for all of E.
- Restored: Warn ±200, Volume 00, Alert OFF (as found). The trainer has no altitude input (its self test reads
  `No Altitude Input`, `m01`), so the alert itself cannot be observed.

## F. Other things a builder would get wrong by guessing

1. The ALT pages' status row 1 shows the active waypoint ident, not the groundspeed (A2).
2. CRSR on ALT 2 lands on the indicated altitude while inactive, but the ALT key opens it on the selected altitude
   (A1, A4).
3. With the cursor off on an ALT page the outer knob leaves it through the page underneath (A4).
4. NRST's CLR and ALT on the Direct To page / NRST menu return to the page beneath, not to the ALT page or the
   Direct To page (A5).
5. The VNAV waypoint offset's positive end is capped by the length of the next leg (+91 with a 92.2 NM leg) (C2).
6. Required VS rounds to the nearest 100 fpm (C2).
7. The countdown becomes `Vnv Armed` above 60 minutes; the two pages pad the countdown differently and only ALT 2 has
   the apostrophe (C3, D).
8. A GS change on ALT 2 rescales the VS (C2); possibly a trainer model of a fixed angle.
9. The baro is one value of 0.01" (1 mB) per click, wrapping at 22.00/32.99" (745/1117 mB) (B).
10. The ESA dashes when nothing is active, but not at once (B).
11. Duplicate idents in FPL 0 confuse the trainer's VNAV waypoint selector (`BAE CLI BAE CLI B` with the Direct To
    to row 2: CLI -> BAE -> CLI -> BAE ..., never `B`; IL from the second CLI stayed CLI): it resolves the waypoint by
    ident, a trainer artifact, not a rule (`f10`-`f12`).

## Not seen

- The top of the indicated altitude, selected altitude and GS ranges (hundreds of clicks each).
- The negative offset limit for a VNAV waypoint closer than 99 NM; the positive cap with only a Direct To.
- The altitude alert itself (no altitude input), the VNAV alert message text (MSG shows no page), advisory rounding
  nearest vs up.
- ALT 1's outer knob counter-clockwise with the cursor off (only ALT 2's).

## Left behind

The trainer maximized on NAV 1, Leg, cursor off, knob pushed; Direct To `CLI` active (re-entered after the relaunch
had dropped it), FPL 0 empty (the test plan `BAE CLI BAE B` deleted), baro 29.92", SET 8 `"` / `ft` / `nm-kt`, SET 9
Alert OFF (Warn ±200, Volume 00), ALT 2 Inactive with indicated 0, selected 0, offset 0, GS 000, VS +0000, SET 1
unchanged (N 42°57.97' W 88°18.09', GS 0, HDG 355), NAV 1 line 4 on `To`. The one difference from the found state: no
message pending (the found `*GPS Course is 355°` was read). The trainer was relaunched once.

## Draft block for the trainer record

**2026-12-09** (agent check for session 14, the ALT button, ALT 1, ALT 2, NAV 1's VNAV line and SET 9; the KLN 89
trainer, read dot by dot; about 110 minutes; the VM was not started, stopped or reset, the trainer was relaunched
once; all readings in [kln89-trainer-data/2026-12-09/report-session-14-alt.md](kln89-trainer-data/2026-12-09/report-session-14-alt.md),
screenshots in the maintainer's library, `2026-12-09/session-14-alt/`)
- **The ALT button** (high): from any page ALT, ALT, ALT gives ALT 1, ALT 2 and the page you came from, with its
  cursor state as it was. ALT 1 always opens with the cursor on the baro, ALT 2 on the selected altitude, wherever the
  cursor was before. ALT on the Direct To page or the NEAREST menu drops them (the third ALT returns to the page
  beneath); NRST from an ALT page and CLR return to the page beneath; D-> and MSG return to the ALT page; OBS stays on
  it (session 13's rule). With the cursor off the inner knob toggles ALT 1 / ALT 2 and the outer knob leaves through
  the page underneath (OR to FPL 0, OL to ACT 1 from NAV 1); CLR and ENT do nothing; CRSR lands on the first field
  (ALT 2: the indicated altitude while Inactive). `Leg` is a stop on both pages. The status column shows the active
  waypoint ident in row 1 (`------` with none).
- **ALT 1** (high): the baro is one value, 0.01" (1 mB / hP) per click, at once, no ENT; 22.00" to 32.99" (745 to
  1117 mB), wrapping both ways. ESA `-----ft` with nothing active (after a short lag), a value with a Direct To.
- **ALT 2 fields** (high): indicated and selected altitude 100 ft per click, whole values, floor 0, no ENT; the
  indicated altitude loses its colon and is no stop while VNAV runs. The waypoint is a selector from the active
  waypoint over the later FPL 0 waypoints, stopping at both ends; blank but a stop with nothing active. Offset 1 NM,
  -99 to +99 without wrap, the positive end capped by the next leg (+91 with a 92.2 NM leg; medium, one leg). GS 1 kt,
  floor 0. VS 100 fpm, 0 to -9900, no positive values; turning it to 0 ends VNAV. ENT and CLR do nothing anywhere.
- **Required VS rounds to the nearest 100 fpm** (high: the step from -0100 to -0200 fell between 149 and 151 fpm),
  not truncated as read on 2026-11-27. A GS change rescaled the VS and kept the start point (the trainer holds the
  angle; whether the unit does is open).
- **Status texts** (high): `Vnv Inactive`, `Vnv Armed` (start more than 60 minutes away: 59:55 was still a countdown),
  `Vnv in 09:17` (zero padded), `Vnv Alt 04500'`. NAV 1 line 4: `Vnv Off`, `Vnv Armed`, `Vnv  9:17` (blank padded, no
  `in`), `Vnv  4500` / `Vnv 10500` (no apostrophe).
- **SET 9** (high): `Altitude` / `Alert: OFF`; with ON, `Warn: ±200ft` (200 to 900 by 100, wrapping) and `Volume: 00`
  (00 to 99, wrapping); with OFF only `Alert`; all at once, ENT does nothing.
- Not seen: the tops of the altitude and GS ranges, the alert itself (the trainer has no altitude input), the VNAV
  alert text.
- Left behind: as found (NAV 1, Leg, Direct To `CLI`, FPL 0 empty, baro 29.92", units inches / ft / nm-kt, SET 9
  OFF, ALT 2 all 0), except that the found message was read.