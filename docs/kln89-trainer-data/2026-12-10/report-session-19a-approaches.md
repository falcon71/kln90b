# KLN 89 trainer: flying approaches (2026-12-10, session 19a)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B`, ORS 02, the expired `OSHKOSH DEMO`
data base) in the VM "Windows 98" for session 19a of the KLN 89: the page that asks how an approach waypoint is used,
the approach's magnetic variation, arming, the approach messages and the Direct To past the MAP. About 75 minutes,
mouse only. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`). The screenshots are in the maintainer's local library,
`D:/from7/x-plane/KLN90/89 trainer pics/2026-12-10/session-19a/`, outside the repository; a name like `q1-use-or1-2.png`
is the second shot of a pair, `q4-mon-c-16.png` frame 16 of a monitor series. The VM was not started, stopped, reset
or paused; the trainer was not relaunched.

**Cells.** Rows 0 to 3, cells 0 to 22. The status column is cells 0-5, the separator `|` cell 6, the right page cells
7-22. "col n" is the cell of the first character of a token. `u` = cursor underline, `r` = reverse video.

## Found state

Running maximized on NAV 1 (CDI bar line), knob pushed in, FPL 0 empty, nothing active, SET 1 N 0°00.00' E 0°00.00'
at 0 kt, heading 316, SET 2 `Mag Var: Auto`, no message (`q3-whole-window.png`, `s1-fpl0.png`).

Setup used throughout: KUGN `NDB 23` loaded from APT 8 into the empty FPL 0 (`D Base` / `Expire` came again at CRSR on
APT 8, `q1-preview.png`): `1 UGi 2 UGf 3 RW23m *NO WPT SEQ 4 UGh`. After the load the unit had a **Direct To to `UGf`**
(NAV 1 row 0: the Direct To symbol col 14, the arrow col 15, `UGf` col 17) and posted `GPS Course is 313°`
(`q1-msg-after-load.png`, `q3-nav1-far-crsr-1.png`; side reading, medium). Later `UG` was added as an en route
waypoint after the approach (`5:UG`), and at the end KMKE `NDB 01L` replaced NDB 23 for the last tests.

## 1. The page that asks how an approach waypoint is used (high)

**It exists.** On the Direct To page, with NDB 23 in FPL 0: CLR, `UG` typed with the inner and outer knobs (first
inner click `A` = `ADAME`, 20 more = `UDOYL`, outer knob, 3 inner clicks = `UG`; no suffix is autofilled,
`q1-dto-UG-1.png`), ENT. The use page comes **at once, before the NDB page's approval** (`q1-dto-ug-ent1-2.png`):

| Row | Text (col of the first character) |
|---|---|
| 0 | `UG` col 7 (the bare ident, left-aligned), `Used` col 13, `as:` col 18 |
| 1 | `3` col 8 (the number of entries), `1` col 10, `IAF` col 12, `?` col 20 |
| 2 | `2` col 10, `FAF` col 12, `?` col 20 |
| 3 | `3` col 10, `MAHP` col 12, `?` col 20 |

- The status column keeps its rows 0-1 (distance, active ident) and `Leg`; row 3 shows `*CRSR*`; the small `Ent`
  prompt flashes in row 2 cells 0-1.
- **The cursor:** an underline over cells 10-20 of the chosen entry, and the whole entry (number, label, `?`) flashes
  (blank in the off phase, `q1-dto-ug-ent1-1.png`). It **always starts on entry 1** (`IAF`), also when the IAF copy
  is the active waypoint (`q1-d-mahp-sel-1.png`, `q2-near-ugf-sel.png` with `UGi` active).
- **Outer knob:** moves the cursor one entry per click (`q1-use-or1-2.png`, `q1-use-or2-1.png`, `q1-use-ol1-2.png`);
  clockwise past the last entry it stays on the last (`q1-use-or3-*.png`). Counter-clockwise past entry 1: not tried.
- **Inner knob:** does nothing (three clicks, `q1-use-ir1-*.png`, `q1-use-il1-2.png`, `q1-use-ir2.png`; medium-high).
- **CLR:** back to the Direct To page with a blank field, `_____` cells 11-15 underlined (`q1-use-clr-*.png`; once,
  medium).
- **ENT on an entry:** the NDB page follows for approval (row 0 ` UG` with `UG` reverse in cells 8-10, the frequency
  `379` col 19, row 1 `WAUKE`, rows 2-3 the position; no suffix anywhere; `q1-b-faf-ent-1.png`), and ENT there
  executes the Direct To to the chosen copy:

| Entry | Active afterwards (NAV 1 row 0: symbol col 14, arrow col 15, ident col 17; status column row 1) | FPL 0 arrow | Screens |
|---|---|---|---|
| `1 IAF` | `UGi` | on `1 UGi` | `q1-c-iaf-approved-1.png`, `q1-c-fpl0.png`; again `q2-n0-ugi.png`, `q2-near-ugi.png`, `q2-man10-ugi.png` |
| `2 FAF` | `UGf` | on `2 UGf` | `q1-b-faf-approve-1.png`, `q1-b-fpl0.png`; again `q2-n0-ugf.png`, `q2-near-ugf.png` |
| `3 MAHP` | `UGh` | on `4 UGh` | `q1-d-mahp-approved.png`, `q1-d-fpl0.png` (once) |
| `4 En Route` | `UG` | on `5:UG` | `q1-g-enroute-approved.png`, `q1-g-fpl0.png`; again `q2-near-ug.png`, `q2-man10-ug.png` |

**The `En Route` entry** appears only when the ident is also an en route waypoint of FPL 0 (after `UG` was appended as
`5:UG`): the count reads `4` and the list scrolls, the count staying in row 1 col 8: row 1 `4 2 FAF ?`, row 2
`3 MAHP ?`, row 3 `4 En Route?` (`En Route` cols 12-19, `?` col 20; `q1-g-enroute-row-2.png`). Without an en route copy
the list offers only the approach's uses: there is no choice for the plain waypoint off the plan.

**Other idents and other ways in:**

- **An approach fix used twice** (KMKE `NDB 01L` loaded: `MKi MKf RW01Lm BAEh`): `MK` typed gives the page with
  `MK` col 7, count `2`, `1 IAF ?`, `2 FAF ?`, row 3 blank (`q1-l-MK-ent-1.png`); FAF + ENT + the NDB page's ENT gave
  `MKf` (`q1-l-mkf.png`).
- **An approach fix used once** (`BAE`, only the MAHP of KMKE NDB 01L; `B` typed, `BAE` autofilled): **no use page**,
  the VOR page for approval, and ENT made the Direct To to the **approach's copy `BAEh`** (status column `BAEh`, FPL 0
  arrow on `5 BAEh`, `q1-k-bae-ent-1.png`, `q1-k-bae-approved.png`, `q1-k-bae-fpl0.png`; once, medium).
- **The runway ident** `RW23` (of `RW23m`, used once) typed: not found, the unit offers a user waypoint
  (`RW23  USR at:` / `User Pos L/L?` / `User Pos R/D?` / `Present Pos?`, `q1-j-RW23-ent-1.png`); CLR went back.
- **The same ident with no approach loaded** (KMKE approach deleted, `MK` typed): no use page, the NDB page, and the
  Direct To went to the plain `MK` (`q1-n-mk-noappr-ent-1.png`, `q2-mk-plain.png`).
- **Direct To from a waypoint page** (NDB 2 showing `MK`, the Direct To page prefilled with the bare `MK`, reverse
  cells 11-15, not typed): ENT gave **the use page too** (`q1-m-dto-from-ndbpage-ent-*.png`), and ENT on `1 IAF`
  executed the Direct To to `MKi` at once, **without** the NDB page's approval (`q1-m-iaf-ent-1.png`).
- **Direct To from FPL 0 with the cursor on `2 UGf`:** the page prefilled `UGf` (reverse cells 11-15), and one ENT made
  the Direct To to `UGf`: no use page, no waypoint page (`q1-h-dto-from-ugf-2.png`, `q1-h-dto-ent-3.png`). The same for
  the prefilled `UGh` past the MAP (section 5).
- **Other entry fields:** an FPL 0 insert (`UG` typed into the blank end row: the NDB page, then `5:UG` en route,
  `q1-f-insert-ent-1.png`, `q1-f-inserted.png`), CAL 1's `Fr` field (`UG` typed: the NDB page, `q1-i-cal1-ent-1.png`)
  and the NDB page's own ident (immediate, `q2-ndb-ug-2.png`) showed **no use page**. SET 1 was not tried with an
  approach ident.

## 2. The approach's variation (high on the readings, low on the cause)

Direct Tos made through the use page at the same aircraft position (GS 0); the DTK and NAV 1's bearing (row 3) were
equal in every case:

| Position | En route copy (or plain) | IAF copy | FAF copy | MAHP copy | Waypoint page bearing |
|---|---|---|---|---|---|
| N 0°00' E 0°00' (5308 NM), Auto | `UG` 317 | `UGi` 310 (twice) | `UGf` 313 (three times) | `UGh` 313 | NDB 2 `UG` 317 with `UGi` active |
| N 42°37.00' W 87°40.00' (10.9 NM NE of UG), Auto | `UG` 219 | `UGi` 211 (twice) | `UGf` 214 (three times) | - | - |
| same, SET 2 manual 10°E | `UG` 203 | `UGi` 211 | `UGf` 214 | - | NDB 2 `UG` 203 with `UGi` active |
| N 42°25.46' W 87°51.73' (near KUGN), Auto | `MK` (no approach) 000 | `MKi` 353 (twice) | `MKf` 357 | - | NDB 2 `MK` 000 |

Screens: `q2-n0-*`, `q1-c-iaf-approved-1.png`, `q1-g-enroute-approved.png`, `q2-near-*`, `q2-man10-*`,
`q2-n0-ndb2-ugi.png`, `q2-man10-ndb2-ugi.png`, `q2-mki.png`, `q1-l-mkf.png`, `q2-mk-plain.png`, `q2-ndb2-mk-b.png`.

- **In Auto, the approach copies are offset from the en route copy by a constant amount, but not the same for every
  copy:** the IAF reads 7-8° lower (UG 7 and 8, MK 7), the FAF and the MAHP 3-5° lower (UGf 4 and 5, UGh 4, MKf 3).
  The offsets are the same at 5300 NM and at 10 NM, so they act like a variation, not a geometry difference. The 7°
  of the 2026-12-10 session 18 check (UG 317 to UGi 310) is the IAF's offset. Why the IAF and the FAF of one fix
  differ is not known.
- The true initial course at the second position is about 213° (computed from the positions), so the en route Auto
  value there acts like about 6° W, the IAF like about 2° E and the FAF like about 1° W (low: inferred).
- **With a manual variation (10°E) the approach copies keep their Auto values** (`UGi` 211, `UGf` 214); the en route
  copy and the waypoint page follow the manual value (203 = 213 - 10).
- **Messages with the manual value** (high, each read twice):
  - an approach copy active (`UGf`, `UGi`): the message page lists `*Mag Var for Published` (`*` col 0, `Mag` col 1,
    `Var` col 5, `for` col 9, `Published` col 13) / ` Approach Being Used` (`Approach` col 1), already when CLR on
    SET 2 turned Auto into a manual ` 0°E` and again at 10°E (`q2-manual0-msg.png`, `q2-man10-ugf-msg.png`,
    `q2-man10-ugi-msg.png`); `Nav Data Referenced To` is not listed then;
  - the en route `UG` active: `*Nav Data Referenced To` / ` User-Defined Mag Var` is listed and the approach message
    is gone (`q2-man10-ug-msg.png`), and it flips back with the next Direct To to `UGi`;
  - the M prompt stays lit while either lasting message stands (`q2-after-msg-*.png`), and goes out when SET 2 is put
    back on Auto (`q2-back-auto-*.png`).
- **In Auto, `Mag Var for Published Approach Being Used` was never listed** (message pages read with `UGf`, `UGi` and
  `UG` active, at both positions: `q1-msg-after-load.png`, `q3-msg-after-jump.png`, `q2-near-ug-msg.png`,
  `q2-near-ugi-msg.png`).
- Side reading: most Direct Tos with the approach loaded posted `GPS Course is nnn°` with the new DTK; once
  (`q4-ugi-msg.png`, read about 1 s after the ENT) the message page said `No Message` (not checked without an
  approach).

## 3. Arming in the trainer (high)

- **No GPS APR switch or annunciator** is drawn anywhere in the trainer window: the bezel has the screen, CRSR, the
  two knob arrow pairs, the knob, MSG OBS ALT NRST DTO CLR ENT and the `Show Help` box (`q3-whole-window.png`); the
  help's contents list has no topic about it (only its first page, `Using the Knobs and Buttons`, was opened). So
  `No Apr` / `In Fpl` (scratchpad table, below) could not be raised, and disarming could not be done.
- **CDI scale:** far from KUGN (N 0 E 0, approach loaded) NAV 1's line 2 `>CDI Scale:5.0nm` (`q3-nav1-far-clr2-2.png`).
  About 15 NM from KUGN with `UGf` active (GS 0) it stayed `5.0nm`, and the inner knob still stepped it
  `5.0nm` → `1.0nm` → `.30nm` → `5.0nm` (`q3-near-scale-ir1-2.png`, `q3-near-scale-ir2-1.png`,
  `q3-near-scale-ir3-2.png`; the `.30` has no leading zero). It stayed `5.0nm` the whole flight to the IAF, the FAF
  and past the MAP (section 4). Nothing on the screen ever showed ARM or ACTV. This repeats the 2026-10-06 record:
  the trainer never arms.
- **`Press ALT To Set Baro`:** posted when the SET 1 jump put the aircraft about 15 NM from KUGN with the approach
  loaded (message page row 1, with `*GPS Course is 269°` in row 0; `q3-msg-after-jump.png`). It was **not posted
  again** by the later Direct Tos to `UG`, `UGi` and `UGf` there, nor during the flight through the approach
  (medium: no arming exists here, so "once per arming" cannot be separated from "once per entry into range" or "once
  per load").

## 4. `If Required Select OBS` and `Arm GPS Approach` (medium, one flight)

Flight: Direct To `UGi` (Auto) from N 42°37' W 87°40' (10.9 NM), SET 1 GS 120 (flies 119 kt). Monitor frames every
4-8 s (`q4-mon-a` to `q4-mon-e`):

- **`If Required Select OBS`:** the M prompt was first seen at **3.8 NM** from `UGi` (frame 21:04:02); the frames at
  4.0 NM (21:03:54) and 3.9 NM (21:03:58) had none, but the M flashes, so it was posted between 4.0 and 3.8 NM. The
  message page: row 0 `*If Required Select OBS` (`*` col 0, `If` col 1, `Required` col 4, `Select` col 13, `OBS`
  col 20), nothing else (`q4-msg-select-obs.png`).
- **`Arm GPS Approach`:** not posted, although the aircraft was within 3 NM of the FAF's fix `UG` for about 80 s
  (the IAF active), and then on the leg from the FAF. Without a GPS APR switch the unit never arms, so this says
  nothing about the message's trigger.
- **At `UGi`:** the arrow flashed from about 0.3 NM (`q4-mon-e-7.png`, `-8`), and at the fix the unit went straight
  to the leg **`UGf` → `RW23m`** (status column row 1 `RW23m`; NAV 1 row 0 `UGf` col 8, the arrow col 15, `RW23m`
  col 17; DTK 230), skipping the zero-length leg `UGi` to `UGf` (`q4-mon-e-10.png`). No message came with it.

## 5. Direct To default around the MAP (medium, once each)

- **Before the MAP** (`UGf` → `RW23m` active, 2.3 NM to go): D-> prefilled `RW23m` (reverse cells 11-15,
  `q5-dto-before-map-1.png`); left with CLR, CLR without a change.
- **Past the MAP:** the unit did not sequence (`*NO WPT SEQ`): the leg `UGf` → `RW23m` stayed active, the distance
  counting up (0.1, 0.3, 0.4, 0.6 NM), NAV 1 row 3 still `To` with the bearing swinging behind (`> 47°To`;
  `q5-mon-b-*.png`). At 0.8 NM past, D-> **prefilled `UGh`**, the first missed approach waypoint
  (`q5-dto-past-map-1.png`), and one ENT made the Direct To to `UGh` (DTK 049, `*GPS Course is 49°`;
  `q5-dto-ugh-ent-2.png`, `q5-msg.png`). No use page for the prefilled copy.

## 6. The texts in Kln89.exe

Read-only from the VM's disk image as in [report-session-8b-remarks.md](../2026-12-06/report-session-8b-remarks.md)
(file at image offset 226392064, 721,952 bytes, `MZ` checked); offsets are inside Kln89.exe; `\r` is the line break.

**The use page:**

| Offset | String | Seen |
|---|---|---|
| 0x5D0DC | `Used as:` (between `Typ Area` 0x5D0D3 and `No` / `wpts` / `in data base`) | row 0 |
| 0x60EE0, 0x60EE9, 0x60EF2, 0x60EFB | `IAF     `, `FAF     `, `MAP     `, `MAHP    ` (eight cells each) | IAF, FAF, MAHP |
| 0x60F04, 0x60F0D, 0x60F16, 0x60F1F | `SID/STAR`, `SID     `, `STAR    `, `En Route` | En Route |
| 0x60F28 | `%1d %8.8s?` (the entry: number, blank, eight-cell label, `?`) | cells 10-20 |
| 0x5D1E8, 0x5D1EC | `DUP`, `TYP` in the list of page names (`APT` ... `NRT`, `DIR`) | not seen (the cursor hides the page name) |

So the page can also list `MAP` and the procedure uses `SID/STAR`, `SID`, `STAR`, which this check did not raise.

**Approach messages** (message table; leading digit = priority):

| Offset | String |
|---|---|
| 0x59DA9, 0x59DC0 | `2 APR Annunciator\rFail`, `2 APR ARM Annunciator\rFail` |
| 0x59DDB | `5 Arm GPS Approach` |
| 0x59E4D, 0x59E6A | `2 Check APR ACTV\rAnnunciator`, `2 Check APR ARM\rAnnunciator` |
| 0x59F93 | `5 If Required Select OBS` |
| 0x5A116 | `2*OBS Waypoint > %5.5s` |
| 0x5A18F | `1 Press ALT To Set Baro` (from the 2026-12-10 session 18 report) |
| 0x5A1A7 | `2 Press GPS APR for NAV` |
| 0x5A1BF | `2 RAIM Not Available\rAPR Mode Inhibited\rPredict RAIM on OTH 3` |
| 0x5A2B9 | `1 Outside Auto Magvar\rCoverage Area` |
| 0x5A2DD | `2 Mag Var for Published\rApproach Being Used` |
| 0x5A309 | `2 Nav Data Referenced To\rUser-Defined Mag Var` |
| 0x5A35B | `2 Mag Var for Published\rVOR Being Used` |

**Scratchpad table** (two rows of six cells, 13 bytes per entry): besides the entries listed in the session 18 report,
`Active` / ` Wpt  ` 0x5D604, ` Dup  ` / `Ident ` 0x5D611, `InvVnv` / ` Wpt  ` 0x5D61E, `No Act` / ` Wpt  ` 0x5D638,
`NoSuch` / ` Wpt  ` 0x5D645, ` Used ` / `In Fpl` 0x5D65F, `  No  ` / ` Nrst ` 0x5D6BA, `No Apr` / `In Fpl` 0x5D6C7, and
a course entry `CRS %3u` with two special glyphs (0x5D6D4).

**Elsewhere:** `CDI Scale:   nm` / `CDI Scale    nm` (and `km`) 0x62A61-0x62A91 with `%3.2f` (the `.30`), `Armed`
0x62A2D (ALT 2's VNAV), `NAVCON: Entering Approach Arm Mode` 0x637CF and `NAVCON: Entering Approach Mode` 0x63811
(debug strings), `APRCHARM-` 0x619D0 and `AARM-`, `APR-` 0x61A0E, 0x61A25 (the discrete inputs and outputs of a
diagnostic page: the GPS APR switch is an input of the unit), `IFR Apr/Enr:` 0x612B4 (a configuration page),
`GPS Approaches Disabled` 0x60D80, `WARNING! System In OBS` 0x5CA80.

## Not determined

- Whether the outer knob stops at entry 1 counter-clockwise on the use page; whether the use page lists `MAP`,
  `SID/STAR`, `SID` or `STAR` (no approach or procedure with such a shared fix was loaded); whether SET 1's ident
  raises it.
- Why the IAF and the FAF copy of one fix get different offsets in Auto, and what the en route Auto value is (SET 2
  shows only `Auto`).
- Everything that needs arming: the CDI scale change, ACTV, `Arm GPS Approach`, `No Apr In Fpl`, disarming. The
  trainer has no GPS APR switch and never arms.
- Whether `If Required Select OBS` also comes for an IAF reached as a plan leg rather than a Direct To; whether it
  needs the IAF's course reversal (NDB 23 has one; RNAV 05 was not flown).

## Left behind

FPL 0 empty, nothing active (the Direct To canceled with an empty Direct To), SET 1 N 0°00.00' E 0°00.00' at 0 kt,
SET 2 back on `Auto`, no message, NAV 1 on the CDI bar line, `Show Help` unticked, knob pushed in, running maximized on
NAV 1 (`final2.png`). Changed from the found state: SET 1 heading **050** (was 316), CAL 1 `Fr` **`UG`** (was blank;
CLR toggles it with `P.Pos`), the APT pages on KMKE, the NDB pages on MK, the VOR pages on BAE. FPL 1 to FPL 25 and the
user waypoints were not touched.
