# Session 14 of the KLN 89: the altitude pages, the altitude alert and VNAV

Written on 2026-12-09 on the branch `kln89-session14-alt`, from the brainstorming with the maintainer on 2026-12-09 and
the trainer check of the same day for this session (`docs/kln89-trainer-data/2026-12-09/report-session-14-alt.md`; its
screenshots are in the maintainer's library, `2026-12-09/session-14-alt/`). Page numbers are pages of the *KLN 89/89B
Pilot's Guide*; IM is the KLN 89 Installation Manual; a file named without a project (`Vnav.ts`) is a file of the
KLN 90B.

## 1. Intent

The ALT button and what hangs off it (the roadmap's block 14). The pilot presses ALT to set the barometer and read the
minimum safe altitudes on ALT 1, presses it again to program a climb or descent on ALT 2 and to set the altitude the
alert watches, and a third time to return. The unit then counts down to the start of the path, warns about 90 s
before it, gives the advisory altitude during it, and shows the same on NAV 1's last line; with altitude alerting
installed it sounds three, two or four short tones around the selected altitude and lights the aircraft's alert lamp.

The KLN 90B has every part of this in another form: the barometer and the alert switch on its ALT page, VNAV by angle
on NAV 4, the MSA and ESA on NAV 3, the volume on SET 9. The tones, the alert, the MSA and the lamp output are the same
in both units and become core code; VNAV is where the units differ most and stays the KLN 89's own class.

## 2. Goals, non-goals, anti-goals

**Goals**

- **The ALT button** (3-58, 4-15 step 8): ALT 1, then ALT 2, then back to the page before, over any page of the frame.
- **ALT 1** (3-58, 3-59): the barometer setting, a field in the unit of SET 8; the MSA of the present position's
  1-degree sector; the ESA, in Leg mode from the present position to the active waypoint and on along FPL 0 to its
  last waypoint, in OBS mode to the active waypoint only (the ESA in OBS mode is an entry of "Left for later").
- **ALT 2 and VNAV** (4-15 to 4-20): the indicated altitude (entered by hand without an altitude input), the selected
  altitude, the VNAV waypoint, its offset, the groundspeed and the vertical speed; the states Inactive, Armed (more
  than an hour to the start), the countdown and the advisory altitude; the start by the cursor on the vertical speed
  or by an entered vertical speed; the end and its reset of the inputs.
- **The VNAV line of NAV 1** (4-20, 4-21): `Vnv Off`, `Vnv Armed`, the countdown, the advisory altitude.
- **`Vnv Alert`** (4-19, B-6): about 90 s before the start, once per arming, not while ALT 2 shows.
- **SET 9** (4-14, 4-16): `Alert`, `Warn` and `Volume`, or `Feature Disabled` when the configuration disables
  altitude alerting.
- **The altitude alert** (4-16): three short tones 1000 ft before the selected altitude, two on reaching it, four on
  leaving the warn band; only with an altitude input.
- **The outputs** (IM 1-4, 2-5, 2-9 to 2-11): the altitude alert annunciator P891-19 and the alert audio P892-15/16,
  as a lamp LVar and the aircraft's sounds; the volume of SET 9 as an LVar. **#579** writes the lamp LVar for the
  KLN 90B too (its P901-38).
- **The self test** (3-3, IM 2-68): the barometer of the Self Test page as a field with an altitude input; five short
  tones at the approval of `Ok?` when altitude alerting is installed.
- **`Altitude Fail`** (B-1, IM 2-71): a lasting message while the unit is approved for IFR and has no altitude input.
- **The configuration**: `Output.AltitudeAlertEnabled`, default false (IM 2-62: the factory default is disabled).

**Non-goals**

- The approach's `Press ALT To Set Baro` (session 19), the airspace alert's use of the altitude (session 17), the air
  data computer and its barometer (session 16: the KLN 89 reads no air data until then, `airdata.isInterfaced` false).
- VNAV on the KLN 90B: untouched, apart from nothing. Its `Vnav.ts`, `VnavAlert.ts` and NAV 4 stay as they are.
- The KLN 90B's height above airport alert: it stays the 90B's; it only gains the lamp through the shared tones (#579).
- A failure of the altitude input (`Altitude Fail` raised by a failed encoder): the failure system comes after the first
  release.

**Anti-goals**

- An alert, a lamp or tones in an aircraft whose `panel.xml` does not enable them: the tones need the aircraft's
  `kln_short_beep` sound, and a pilot who hears nothing where a page promises tones is worse served than one who sees
  `Feature Disabled` (the maintainer, 2026-12-09).
- A lamp LVar that can stay lit: whatever the sound server does with a sound the aircraft lacks, the lamp goes dark.
- VNAV that changes the lateral path (4-20: a VNAV waypoint further on changes nothing lateral).
- A change of the released KLN 90B's behavior in the cuts and moves: they change no behavior; the only new behavior of
  the KLN 90B is #579, a commit of its own.

## 3. Evidence

- **The guide:** 3-58 to 3-60 (ALT 1, SET 8's note on the units, MSA and ESA), 4-14 to 4-16 (altitude alerting, SET 9,
  the tones, `Feature Disabled`), 4-17 to 4-21 (VNAV on a Direct To, along a plan and on NAV 1), 3-2 and 3-3 (the Self
  Test page, figure 3-4 with `Baro:` and `Alt`, step 4 on moving the cursor to `Ok?`).
- **The installation manual:** the configuration page MNT 1 (2-62: altitude alerting enabled or disabled, disabled by
  default), the annunciator P891-19 and the audio P892-15/16 (1-4, 2-5, 2-9 to 2-11: a 1 kHz tone whenever the
  annunciator output is active), the checkout (2-68: with alerting enabled, the approval of the Self Test page gives
  five beeps on the audio output and five bursts on the annunciator), the messages (2-71: an IFR unit without an
  altitude source gives the altitude fail message).
- **The trainer record:** the ALT button over the message page (2026-10-09 T2, 2026-10-12), D-> from ALT and CLR back
  (T6), ENT on ALT 2's selected altitude doing nothing (2026-10-11), the VNAV readings of 2026-10-06, 2026-10-23
  (what a relaunch resets), 2026-10-24 (the vertical speed while active, the waypoint selector, the reset of the
  inputs), 2026-11-27 (offset 0 past a waypoint, the alert prompt, the vertical speed above 9900 fpm), and the layouts
  of ALT 1 and ALT 2 in metric (2026-12-05, `report-startup-pages.md`). The trainer's VNAV recomputes only when a knob
  changes an ALT 2 value; the maintainer ruled it unreliable, so the guide decides what VNAV does and the trainer only
  how its fields look and take input.
- **The trainer check of 2026-12-09** (section 3a).
- **The KLN 90B:** `services/AltAlert.ts` (#518, #519, #520), `services/AudioGenerator.ts` (#197), `services/MSA.ts`
  (#181, #392, #502), `services/Vnav.ts` and `services/VnavAlert.ts` (#73, #194, #338, #418, #501, #514, #516, #517),
  `pages/left/AltPage.tsx`, `Set9Page.tsx`, `Nav3Page.tsx` (the ESA), `pages/right/SelfTestRightPage.tsx` (the five
  beeps).

### 3a. The trainer check of 2026-12-09

An agent read the trainer dot by dot for this session (the report names every shot; the block of the trainer record
summarizes it). What it settled, all high unless marked:

- **ALT, ALT, ALT** gives ALT 1, ALT 2 and the page before as it was, its cursor included. ALT 1 always opens with the
  cursor on the barometer, ALT 2 on the selected altitude. ALT on the Direct To page or the NRST menu drops them first.
  D-> and MSG over an ALT page return to it; NRST drops it (CLR on the menu returns to the page beneath). OBS keeps it
  (session 13's rule). With the cursor off the inner knob toggles ALT 1 and ALT 2, the outer knob leaves through the
  page beneath, CLR and ENT do nothing, and CRSR lands on the first field. `Leg` is a stop. No page bar; the status
  column shows the active waypoint's ident in row 1 (`------` with none) and `ALT 1` / `ALT 2` in row 3.
- **ALT 1:** `BARO:` 9-13, the value 14-18 with `"` in 19 (in mB and hP right-aligned 15-18, the unit 19-20); `MSA`
  and `ESA` 9-11, the value right-aligned 15-18, `ft` 19-20, `-----ft` dashed (14-18). The barometer is one value,
  0.01" or 1 mB / hP a click, at once, no ENT, 22.00" to 32.99" (745 to 1117), wrapping both ways; kept in inches with
  two decimals. The ESA is dashed with nothing active.
- **ALT 2:** row 0 the state from cell 7; row 1 `:` 7, the indicated altitude 8-12, `to` 14-15, `:` 17, the selected
  altitude 18-22; row 2 the waypoint 7-11 (underline 7-12), a colon in 13 that is no field, the offset's sign 16, its
  digits 17-18, `nm` 19-20; row 3 `GS:` 7-9, the groundspeed 10-12, the vertical speed's sign 15, digits 16-19, `fpm`
  20-22. The altitudes 100 ft a click, whole values, floor 0, at once; the indicated altitude loses its colon and is no
  stop while VNAV is armed or active. The waypoint a selector from the active waypoint over the later FPL 0 waypoints,
  stopping at both ends, blank but a stop with nothing active. The offset 1 NM a click, `+00` at 0, -99 to +99 without
  wrap, the positive end capped by the length of the leg after the waypoint (medium: one leg, +91 with 92.2 NM). The
  groundspeed 1 kt a click, floor 0. The vertical speed 100 fpm a click from `+0000` to `-9900`, no positive value
  (only descents were tried); turned to 0 VNAV ends; `-----fpm` with nothing active, `+0000` that the knob cannot
  change with the cursor on it. ENT and CLR do nothing on any field. While inactive the field shows the required
  vertical speed **rounded to the nearest 100 fpm** (not truncated, as the record of 2026-11-27 read). A new
  groundspeed rescales the vertical speed and keeps the start point. After a relaunch the groundspeed and the indicated
  altitude were kept, the rest reset (as on 2026-10-23).
- **The states:** `Vnv Inactive`, `Vnv Armed` (the start more than 60 minutes away), `Vnv in 09:17` (zero padded),
  `Vnv Alt 04500'` (five digits, zero padded, the apostrophe in cell 20). NAV 1's line 4 (cells 8-16 after `>` in 7):
  `Vnv Off`, `Vnv Armed`, `Vnv  9:17` (blank padded, no `in`), `Vnv  4500` / `Vnv 10500` (right-aligned, no unit).
- **SET 9:** `Altitude` 10-17; `Alert:` 8-13 with `OFF` / `ON` in 15-17; with ON `Warn:` 8-12, `±` 14, the value
  15-17, `ft` 18-19, and `Volume:` 8-14, the value 16-17. With OFF only the first two rows. Warn 200 to 900 by 100,
  Volume 00 to 99, both wrapping; all at once, ENT does nothing. Order `Leg`, Alert, Warn, Volume.
- **Not seen:** the tops of the altitude and groundspeed ranges, the alert itself (the trainer has no altitude input),
  the text of the VNAV alert, a climb.

## 4. The decisions of the maintainer

- **VNAV's groundspeed (option A):** the entered vertical speed and groundspeed set the path's slope once, and the path
  stays fixed in space through the target point; the advisory altitude follows the distance along it, and the
  countdown and the alert run on the GPS groundspeed, as on the KLN 90B. Not option B, everything on the entered
  groundspeed: a wrong entry would move the alert and the start away from where the aircraft is.
- **Altitude alerting is off by default** (`Output.AltitudeAlertEnabled` false), as on the real unit and the KLN 90B:
  the feature needs the aircraft to ship `kln_short_beep`, and a pilot should not be promised tones the aircraft cannot
  play. Not on by default like `Approval`.
- **The alert lamp is built, for both units:** the KLN 89's annunciator P891-19 and the KLN 90B's P901-38 become one LVar
  written by the core's tones, filed as **#579** (enhancement, `KLN 90B`, `KLN 89`) and fixed in this session.
- **`Altitude Fail` is built here** as a lasting message, not left to the audit of session 17.
- **VNAV is the KLN 89's own class** (approach A of section 5).

## 5. Approaches considered

Where the KLN 89's VNAV lives (the tones, the alert and the MSA go to the core in any case, by the root CLAUDE.md:
they are the same in both units):

- **A, chosen: its own class in `kln89`,** a copy of the KLN 90B's `Vnav.ts` changed to the vertical speed and the
  groundspeed, keeping the KLN 90B's rules that came from the KLN 89 trainer; its state in the KLN 89's volatile memory;
  the KLN 90B untouched. Cost: a later fix of VNAV is made twice.
- **B: one VNAV engine in the core,** each unit passing its slope. Rejected: what differs is the larger part (how VNAV
  starts, the Armed limit of 10 minutes or an hour, which inputs reset, the alert's page rule, the vertical speed
  field), so the engine would be mostly options, and the released KLN 90B's NAV 4 would be rewired for little gain.
- **C: only the path geometry in the core** (the distance to the target along FPL 0, the start distance, the advisory
  altitude), the state machines in the units. Rejected: about 60 shared lines for a cut and a move of the KLN 90B's code.

## 6. The cuts, the moves and #579

In this order, each a commit of its own; the KLN 90B's tests pass unchanged through every cut and move:

1. **Cut `AudioGenerator`** (in `kln90b`): it takes what it reads of the unit as parameters instead of the KLN 90B's
   plane settings, user settings, status line and LVar: whether altitude alerting is installed, a callback for the debug
   text (`BEEP: n` on the status line in debug mode), and a sink for the SET 9 volume (the KLN 90B's writes
   `L:KLN90B_AlertVolume` as now). Its two sound ids stay constants of the class.
2. **Move `AudioGenerator`** to `klncore/src/services/AudioGenerator.ts`, with `test/render/services/AudioGenerator.test.ts`
   and the sound recorder of the harness (`test/harness/sounds.ts`) to `klncore/testing/`, as far as they do not
   depend on the KLN 90B's boot (the recorder takes the generator, not the unit).
3. **Cut `AltAlert`:** it takes a state object of the core's type (`AltAlertMemory`: the state and the selected altitude
   it was armed for, with the enum `AltAlertState` moved to the core; the KLN 90B's `NavPageState` meets it with its
   fields `altAlertState` and `altAlertArmedSel` as they are), a function for the selected altitude, whether alerting is
   installed, the `Airdata` and the tone generator; it reads `altAlertEnabled` and `altAlertWarn` from the core's
   settings type, to which they are added.
4. **Move `AltAlert`** to `klncore/src/services/AltAlert.ts` with `test/unit/services/AltAlert.test.ts`.
5. **Move `MSA`** to `klncore/src/services/MSA.ts` with `test/unit/services/MSA.test.ts`, and `msa.json` from the KLN
   90B's resources to `klncore/assets/msa.json` (a rename, so git keeps its history); each unit's build copies it into
   its instrument's `Assets` folder, where `MSA.init` loads it, and a test holds that both builds ship it.
6. **#579** (`fixes #579`): the tone generator takes a sink for the alert output and drives it from the start of a
   pattern's first tone to the end of its last; the KLN 90B writes `L:KLN90B_AltAlert` (P901-38, IM 1-8, 2-7, 2-69),
   the KLN 89 its annunciator (section 12). The KLN 90B's `LVars.ts`, `docs/architecture.md` and its test of the
   generator say so; the wiki's page "External Annunciators" needs the same, which the maintainer edits.

The core gets the tests of what it gains; `klncore/CLAUDE.md`'s list of what is in the core grows by these classes. The
citations of moved code name their guide (`KLN 90B 3-56`, `KLN 89 4-16`).

## 7. The ALT button and the ALT pages

`Alt1Page` and `Alt2Page` (`pages/AltPage.tsx`, one file, two classes over a base `AltPage`) are pages of the page
area pushed over the page shown, as the Direct To page is: no slot of the page tree, no page bar (`hasPageBar()`
false), the page id `ALT 1` / `ALT 2` in status row 3 while the cursor is off, and the active waypoint's ident in row 1
(`showsActiveWaypoint()` false, the status column's default). Both take the mode field's stop (`Leg`, the course in
OBS mode), so `hasModeStop()` stays true.

**`MainPage.altPressed(page)`** (the trainer, section A):

- On ALT 1: ALT 2 replaces it (pop, push), its cursor on the selected altitude.
- On ALT 2: it pops, and the page beneath shows as it was, its cursor included.
- On any other page of the frame: a pushed page that NRST drops (`closesForNearestMenu`: the Direct To page, the NRST
  menu, the SUA, FSS and CTR pages) is dropped first, so that the third ALT returns to the page beneath it (the
  trainer, for the Direct To page and the menu; a call for the SUA, FSS and CTR pages), and ALT then acts on the page it
  uncovered by these rules: over ALT 1 it gives ALT 2, over ALT 2 it pops it, so that ALT pages never stack (a call, by
  the rule of the message page below; the trainer was asked over ordinary pages only). Otherwise ALT 1 is pushed with
  its cursor on the barometer. An entry open in the page beneath is closed with its old value first (`closeOpenEntry`, as
  D-> closes it; a call), and the page keeps its cursor.
- On the message page (the record, 2026-10-09 T2 and 2026-10-12): the message page closes and ALT acts on the page
  beneath as above, so that ALT, MSG, ALT gives ALT 2.
- During the start-up pages ALT does nothing (`onOverlayEvent` does not take it), as D-> and NRST.

**The keys on an ALT page** (the trainer, A4, A5):

- **Each ALT page opens with the cursor on**, ALT 1 on the barometer, ALT 2 on the selected altitude, whatever it was
  before. CRSR with the cursor off lands on the page's first own field (ALT 2: the indicated altitude while it is a
  field, else the selected altitude); the mode field's rules of session 13 hold as on every page (CRSR in OBS mode on a
  course set on the unit).
- **With the cursor off:** the inner knob, pushed, either way, swaps ALT 1 and ALT 2 with the cursor off (the new page
  opens with its cursor off: the trainer's reading of A4); the outer knob is not handled, so `MainPage` pops the ALT page
  and gives the knob to the page beneath (the existing rule of a pushed page); CLR and ENT do nothing. The pulled inner
  knob with the cursor off is not handled either (a call: not tried), so it acts on the page beneath.
- **D->** pushes the Direct To page over the ALT page (the existing `directToPressed`), whose CLR returns to it.
- **NRST** drops the ALT page: `closesForNearestMenu()` is true for both, so CLR on the menu returns to the page
  beneath (A5).
- **MSG** keeps the ALT page beneath the message page: `messagePressed` drops the pages that NRST drops, so the ALT
  pages need a predicate of their own for MSG (`closesForMessagePage()`, by default `closesForNearestMenu()`, false on
  the ALT pages). **MSG leaves the ALT page's cursor as it is** (on, on its field), where it turns the cursor of other
  pages off, so that the page comes back with its cursor on (the trainer, A5: on the barometer / the selected altitude
  after MSG). Every key that closes the message page then acts on the ALT page with its cursor on, as the existing
  rules of `onMessagePageEvent` say (a call: the trainer showed only MSG closing it): a knob moves the cursor or steps
  the field beneath it, CRSR turns the cursor off.
- **OBS** works as on any page with the mode stop (session 13).
- **The page stays** while VNAV and the alert run: nothing closes an ALT page by itself.

## 8. ALT 1

```
         0000000000111111111122
         0123456789012345678901 2
row 0  |??.?nm|  BARO:29.92"   |   BARO: 9-13, the value 14-18, " 19; 1013mB / 1013hP right-aligned 15-18, unit 19-20
row 1  |CLI   |                |
row 2  |   Leg|  MSA   2800ft  |   MSA 9-11, the value right-aligned 15-18, ft 19-20 (in meters see 8.3)
row 3  |*CRSR*|  ESA   3200ft  |   ESA 9-11; dashes -----ft in 14-18
```

### 8.1 The barometer field

`controls/editors/BaroField.tsx` (a select of one value, not an `Editor`: it applies at every click, as the units of
SET 8 do; *the build, 2026-12-09:* no `BaroField`, but the session's `controls/selects/StepField.tsx` with the step rule
`stepBaro` of `data/UnitFormat.ts`, which the Self Test page shares): 0.01 inHg a click, or 1 mB / hP in those units of
SET 8, wrapping between 22.00" and 32.99" (745 and 1117).
The value is `airdata.barometer` (inHg, saved through the core's `barosetting` setting by `Airdata`'s tick). In mB and
hP a click steps the shown whole number and stores its value in inHg rounded to 0.01 (the trainer: 1013 hP read back
29.91"); the shown value is the stored one converted and rounded. ENT and CLR do nothing on it. The field is read-only
when the barometer comes from an air data computer (session 16: `airdata.baroSource` non-zero; none until then), as the
KLN 90B's ALT page does (`isBaroTransmitted`); the page then has no field but `Leg` (a call, no evidence for the 89).
The same field serves the Self Test page (section 12.3).

### 8.2 MSA and ESA

The core's `MSA` (moved, section 6), loaded at the boot in the background as the KLN 90B loads it; a call before it
has loaded gives dashes. **MSA** is `msa.getMSA(gps.coords)` while the receiver has a fix, else dashes. **ESA** is the
KLN 90B's rule of NAV 3 (`Nav3Page.calculateESA`, #502), copied: dashes without a fix or without an active waypoint; in
OBS mode or on a Direct To off the plan the highest MSA from the present position to the active waypoint; in Leg mode on
a plan the same, raised by the highest MSA along FPL 0 from the active waypoint to its last waypoint (3-59, figure
3-172). Both are computed in the calculation tick (`data/AltitudeMinimums.ts`, a calculation tickable), not in the
page's display tick, and only while ALT 1 shows (a page flag the tickable reads, or the page asking a cached value
that the tickable refreshes): the ESA walks every leg of a plan of up to 35 legs. Dashes outside the data
(`null`), as 3-59 says.
*Added 2026-12-09 by the build:* ALT 1's display tick asks `AltitudeMinimums`, which computes the values in the next
calculation ticks and drops them two calculation ticks after the last ask. ALT 1 shown for the first time, or again
after more than 2 s away, therefore shows dashes for up to a second, until the next calculation tick, rather than the
values of an earlier showing.

### 8.3 Units

The MSA and ESA in feet or meters of SET 8 (the trainer, 2026-12-05: `1040m`); the cells of a value in meters are the
builder's (four digits and `m` fit in 15-19). The barometer in the unit of SET 8, through `unitFormat.baro`.

## 9. ALT 2 and VNAV

### 9.1 The page

```
row 0  |??.?nm|Vnv Inactive    |   the state from cell 7 (9.4)
row 1  |CLI   |:08000 to :01900|   ':' 7 while the indicated altitude is entered by hand; 8-12; 'to' 14-15; ':' 17; 18-22
row 2  |   Leg|KDBQ  :  -02nm  |   the waypoint 7-11 (underline 7-12); ':' 13 always; the sign 16, digits 17-18, nm 19-20
row 3  |*CRSR*|GS:130  -0800fpm|   GS: 7-9, 10-12; the sign 15, digits 16-19, fpm 20-22
```

In metric (SET 8, 4-15, 4-18; the trainer 2026-12-05): the altitudes in meters, 10 m a click; the offset in km
(`+00km`); the groundspeed in k/h (`GS:000`, three digits; the speed unit is not drawn on the trainer's page); the
vertical speed in meters a minute, 10 a click (`+0000mpm`). The values are stored in feet, NM, knots and feet a minute
and shown converted; a click steps the shown value and stores the stored unit's value of it.

The fields, in cursor order (the trainer, section C2): the **indicated altitude**, the **selected altitude**, the
**waypoint**, the **offset**, the **groundspeed** and the **vertical speed**. Each applies at every click; ENT and CLR do
nothing on any of them (2026-10-11, C2). The guide's figures 4-56 to 4-65 and the trainer agree on the layout.

- **Indicated altitude:** without an altitude input (`Input.AltimeterInterfaced` false, or the encoder not receiving)
  the value the pilot enters, with `:` in front, 100 ft a click, floor 0, top 99900 (five digits; a call, the top was
  not reached); with an input the indicated altitude, rounded to 100 ft, without `:` and no field (4-17, 4-18 note;
  the KLN 90B's NAV 4). While VNAV is armed or active the entered value is no field either and loses its `:` (C1).
- **Selected altitude:** `:` always, 100 ft a click, floor 0, top 99900 (a call). It is also the altitude the alert
  watches (4-15 step 7).
- **Waypoint:** a selector over the active waypoint and the waypoints of FPL 0 after it, stopping at both ends; on a
  Direct To off the plan or in OBS mode the active waypoint only; blank with nothing active, still a stop, the knob
  doing nothing (C2). The selector holds the FPL 0 leg it shows (a leg object, so that a plan with one ident twice is
  told apart; the trainer's selector failed there, which is not copied), or none for the active waypoint. The default,
  and the value after every reset, is the active waypoint.
- **Offset:** 1 NM a click, -99 to +99, no wrap, `+00` at 0 (C2). Negative is before the waypoint, positive after it.
  **The positive end is capped by the leg after the waypoint** (the trainer, medium): the whole NM of that leg's
  length, rounded down; +99 when the waypoint has no leg after it (the last waypoint of FPL 0, a Direct To off the
  plan, OBS mode). A waypoint chosen whose cap is lower than the offset clamps the offset to the cap. The negative end
  stays -99 (not seen otherwise).
  *Corrected 2026-12-09 by the build (ruling R6 of the session's ledger):* the cap is the whole NM of the leg's length
  rounded down, **less 1** (`floor(length) - 1`, clamped to 0 to 99), so that the target stays a whole NM short of the
  next waypoint: the trainer's one reading, 92.2 NM, gave +91, where the sentence above gives +92. One reading cannot
  tell this rule from others that give 91 there.
- **Groundspeed:** 1 kt a click, floor 0, top 999 (a call). **At 0 kt no path can be laid** (its slope would be
  infinite): the vertical speed field shows `+0000`, which the knob cannot change, and nothing starts, as on dashes (a
  call; the trainer was not tried at 0 kt). An armed or active path keeps its slope when the groundspeed is turned to 0;
  the field then shows `+0000` until a groundspeed is entered again (a call).
- **Vertical speed:** 100 fpm a click, 0 to 9900 in size; its sign is the direction of the path, `-` when the selected
  altitude is below the from altitude, `+` above it, and `+` at 0 (the KLN 90B's rule of the sign of an angle, #515; the
  trainer tried descents only, a climb is a call). Turned away from 0 the path steepens (counter-clockwise in a descent,
  as on the trainer; clockwise in a climb, a call), turned to 0 VNAV becomes inactive (4-20), and at 0 the knob does
  not turn further. It shows dashes `-----fpm` when no vertical speed can be computed (nothing active, the navigation
  flagged, a required rate beyond 9900 fpm, #501); the cursor on dashes shows `+0000`, which the knob cannot change, and
  starts nothing (C2, 2026-11-27).

### 9.2 What the vertical speed field shows

- **Inactive:** the **required vertical speed**: the rate that reaches the selected altitude at the target point (9.3)
  when the descent or climb starts now, at the entered groundspeed: `(selected − from) × groundspeed / (60 × distance)`
  in fpm, **rounded to the nearest 100** (C2). Dashes as in 9.1; `+0000` when it rounds to 0 or the groundspeed is 0.
- **Armed or active:** the path's vertical speed at the entered groundspeed (`slope × groundspeed / 60`), rounded to
  100: the entered one, or after a new groundspeed the rescaled one (4-20; C2).

### 9.3 The path (the maintainer's option A)

`data/Vnav.ts`, the KLN 89's `Vnav` (a calculation tickable after the engine's `NavCalculator`, so that it reads this
second's distances), a copy of the KLN 90B's changed as follows. Its state is `memory.vnav` (`VnavMemory`, section 14).

- **The target point** lies on the route at the offset from the VNAV waypoint. Its distance from the aircraft is the
  distance to the waypoint along the route (the distance to the active waypoint plus the legs of FPL 0 up to the VNAV
  waypoint, as the KLN 90B's `getDistanceToTarget`) plus the offset. With a positive offset whose waypoint has been
  sequenced, the target lies on the active leg: its distance is the offset less the distance flown along the active
  leg since the waypoint (the leg's length less the distance to the active waypoint). The KLN 90B's rule of an offset of
  0 past a waypoint the unit does not sequence (OBS mode, the last waypoint of FPL 0) is kept: the distance is the
  distance to the waypoint, so the advisory altitude rises again behind it (the KLN 89 trainer, 2026-11-27, high;
  #516, kept by the maintainer as plausible); a non-zero offset is measured along the track (same check).
- **The slope** (feet per NM) is set once when the path is laid: from the vertical speed and the entered groundspeed,
  `|VS| / (groundspeed / 60)`. The path runs through the target point at the selected altitude with that slope. The
  **start** lies `|selected − from| / slope` before the target point.
- **Laying the path:**
    - *The cursor moved onto the vertical speed field while VNAV is inactive* (4-18 figure 4-63; the KLN 90B's
      `armVnav`, a cursor that rests there starts nothing again, #73): when the required vertical speed is a number
      other than 0, the path is laid from the present position, the slope taken from the unrounded required rate, so
      that VNAV is **active at once** with the advisory altitude at the from altitude (figure 4-63 `Vnv Alt 7500`; the
      trainer, C2). The field keeps showing the rounded rate.
    - *A vertical speed turned on the field* (4-19 step 6): the slope from the new value and the entered groundspeed,
      the path through the target point; the start ahead gives Armed or the countdown, the start behind gives active at
      once with the advisory altitude of the path where the aircraft is (the trainer, 2026-10-24). This holds whether
      VNAV was inactive, armed or active (2026-10-24: never inactive, never the old path).
    - *A new groundspeed* keeps the state and the path (the slope and the start point) and rescales the shown vertical
      speed (4-20; the trainer, C2).
    - *The selected or the from altitude, a different waypoint, or the offset changed* (4-19): VNAV becomes inactive,
      the inputs kept (2026-10-24: stepping back to the old waypoint does not bring VNAV back).
    - *The vertical speed turned to 0*: inactive (4-20).
- **Armed and the countdown:** the time to the start at the **GPS groundspeed** (the maintainer's option A; the KLN 90B's
  `timeToVnav`): the distance from the aircraft to the start over the groundspeed. A time of 0 or less makes VNAV
  active. Null while the navigation is flagged (#514): the state and the path stay, the time and the advisory altitude
  are dashes.
- **Active:** the advisory altitude is the path's altitude at the aircraft's distance from the target point, the
  from altitude before the start; it ends when it reaches the selected altitude.
  *Corrected 2026-12-09 by the build (ruling R8):* "the from altitude before the start" describes Armed. While active
  the advisory altitude is the path's altitude, never clamped to the from altitude, as the KLN 90B's path altitude: an
  aircraft that descends below the path after VNAV turned active stands before the start again, and the advisory
  altitude then shows the path above it, not its own altitude.
- **The VNAV waypoint is fixed when the path is laid** (the KLN 90B's `armVnav`): a path laid to the active waypoint
  keeps that waypoint after it is sequenced, so that the validity and the reset below can see the sequencing.
- **"Changed"** in the rules above means a change the pilot makes on ALT 2; the from altitude that follows the
  altitude input every second changes nothing of the state.
- **The end and the reset** (the KLN 89 trainer, 2026-10-06 and 2026-10-24, high; the KLN 90B's `resetInputs`, #73):
  at the selected altitude, or when the VNAV waypoint is no longer valid (sequenced with an offset of 0 or less, gone
  from FPL 0, a later FPL 0 waypoint in OBS mode or after a Direct To off the plan, #338): inactive, the entered
  indicated altitude takes the selected one, the waypoint goes back to the active one, the offset and the vertical
  speed to 0; the selected altitude and the groundspeed stay.
- **Climb or descent** by the sign of `selected − from`; a path whose from and selected altitudes are equal is none
  (the required rate is 0, nothing starts).
- **The from altitude** is the indicated altitude while the unit has an altitude input, else the entered one (the
  KLN 90B's `fromAltitude`), read every second, so a climb or descent while armed moves the start.

### 9.4 The state line

`Vnv Inactive`; `Vnv Armed` while the start is more than 60 minutes away (a time above 3599.5 s, so that `60:00` never
shows); `Vnv in mm:ss`, minutes and seconds zero padded, the time rounded to whole seconds (the KLN 90B's
`formatDuration`, which avoids `8:60`); `Vnv Alt nnnnn'`, the advisory altitude rounded to the nearest 100 ft (the KLN 90B; the
trainer shows multiples of 100), five digits zero padded, the apostrophe in cell 20 (C3). In meters the unit cell
holds `m` (a call). Dashes while the navigation is flagged: `Vnv in --:--`, `Vnv Alt -----'` (the KLN 90B's form; a
call).

## 10. NAV 1's VNAV line and `Vnv Alert`

**NAV 1's line 4** (`Nav1Page`, the third choice of the cyclic field, cells 8-16 after `>`; the trainer, section D;
4-21): `Vnv Off` while inactive, `Vnv Armed`, `Vnv mm:ss` with the minutes blank padded (`Vnv  9:17`), `Vnv nnnnn`
right-aligned to cell 16 without unit (`Vnv  4500`, `Vnv 10500`), dashes while the navigation is flagged (a call). The
fixed text `VNAV_OFF` goes.

**`Vnv Alert`** (4-19 step 7, B-6; `data/VnavAlert.ts`, a copy of the KLN 90B's, a calculation tickable after `Vnav`):
once per arming, when the time to the start first falls to 90 s or less, a one-time message `Vnv Alert`, unless ALT 2
shows at that moment (B-6: not given while ALT 2 is up; in place of the KLN 90B's NAV 4). Not posted when ALT 2 was
left after the moment; a new arming (inactive in between) brings a new alert, a new vertical speed on an armed path
does not (#418, #517). A null time is no time (#514).
A message page or a start-up page over ALT 2 is not "ALT 2 shows": the alert is posted (a call).

## 11. SET 9 and the altitude alert

### 11.1 SET 9

`Set9Page` (slot SET 9; the trainer, section E; 4-14, 4-15):

```
Alert ON:   |??.?nm|   Altitude     |   Altitude 10-17
            |CLI   | Alert: ON      |   Alert: 8-13, OFF / ON in 15-17 (underlined 15-17)
            |   Leg| Warn: ±300ft   |   Warn: 8-12, ± 14 (U+00B1), the value 15-17, ft 18-19
            |SET 9 | Volume: 99     |   Volume: 8-14, the value 16-17
Alert OFF:  rows 2 and 3 blank
```

- **Alert** (`altAlertEnabled`, kept): OFF / ON at every click, either way. With OFF, Warn and Volume are not drawn
  and are no fields.
- **Warn** (`altAlertWarn`, feet, kept): 200 to 900 by 100, wrapping both ways; in meters 60 to 270 by 10 (4-14),
  stored as the feet of the shown value (a call; the trainer was not set to meters here), the unit `m` in cell 18.
- **Volume** (`altAlertVolume`, kept): 00 to 99, wrapping both ways.
- Order `Leg`, Alert, Warn, Volume; ENT does nothing; every change at once.
- **`Feature Disabled`** (4-16) when `Output.AltitudeAlertEnabled` is false: `Altitude` in row 0, `Alert` in row 1 and
  `Feature Disabled` in row 2 (a call: the trainer has alerting installed, and the guide names only the text), no field
  but `Leg`, the stored settings untouched.

### 11.2 The alert

The core's `AltAlert` (moved, section 6), a calculation tickable after `InputsTick`, over `memory.altAlert` and ALT 2's
selected altitude: three short tones when the indicated altitude, rounded to 100 ft, comes within 1000 ft of the
selected one, two on reaching it, four on leaving the warn band after reaching it (4-16 step 9; the KLN 90B's rules
#518 to #520: a selected altitude of 0 is none, Alert OFF forgets the progress, a lost altitude input keeps it). It
runs only with alerting installed and Alert ON, and **only with an altitude input**: an entered indicated altitude
never alerts (4-16: alerting needs an altitude input; the core's `airdata.getIndicatedAlt()` is null without one). A
selected altitude turned through values near the aircraft's re-arms at each second's value (the KLN 89 applies every
click at once; what the real unit does while the knob turns is not known).

## 12. The outputs and the self test

### 12.1 The tone generator

The core's `AudioGenerator` (sections 6, #579) plays the aircraft's `kln_short_beep`, the next tone when the sim reports
the end of the last (`KLN89B.onSoundEnd` → `KLN89BCore.onSoundEnd` → the generator, as the KLN 90B's). It plays nothing
when altitude alerting is not installed. The aircraft must declare the sound in its `sound.xml`
(docs/aircraft-interface.md says so, as the KLN 90B's wiki does).

### 12.2 The outputs

- **The alert annunciator** (P891-19, pulled low to light a lamp, IM 1-4, 2-5): `L:KLN90B_AltAlert`, Bool, true from the
  start of a pattern's first tone to the end of its last (#579), false at every power change and while alerting is not
  installed. Written through a port of its own in `Interconnect` (`altitudeAlertAnnunciator`) with its `//Real unit:`
  comment. **It never stays lit:** a sound the aircraft lacks may never report its end, so the generator clears the
  output after a bound (a timer of about a second a tone; the builder measures nothing here, it only bounds) and drops
  the rest of the pattern.
  *Corrected 2026-12-09 by the build (ruling R4):* the bound is per tone, not per pattern: `TONE_BOUND_MS` (1000 ms)
  armed again at each requested tone, so that a long pattern whose ends are reported late is not cut on the released
  KLN 90B, and a silent aircraft's lamp goes dark 1 s after its first tone rather than after one second per tone of the
  pattern.
  *Corrected again 2026-12-09 by the final review (ruling R9):* `TONE_BOUND_MS` is 3000 ms for every tone, so that the
  bound cuts neither the long tone of the KLN 90B's height above airport alert (short, long, short) nor a late end
  report; a silent aircraft's lamp goes dark 3 s after its first tone.
- **The alert audio** (P892-15/16, a 1 kHz tone while the annunciator is active, IM 1-4): the aircraft's sound; its
  level is the SET 9 volume, written to `L:KLN90B_AlertVolume` (the KLN 90B's LVar, #197) through a port
  (`altitudeAlertAudio`), because the instrument cannot set a sound's loudness.
- The KLN 90B writes the same lamp LVar for its P901-38 (#579) and keeps its volume LVar.

### 12.3 The self test

- **The barometer** of the Self Test page (figure 3-4, 3-3 step 4): with an altitude input, `Baro:` row 1's value is the
  barometer field of ALT 1 (section 8.1), in cells 5-10, a field in front of `Ok?`; the cursor still starts on `Ok?`
  (the trainer), so the outer knob counter-clockwise reaches the barometer. Without an altitude input the row stays
  `No Altitude Input` (the trainer). A barometer from an air data computer is no field (session 16).
- **The five tones** (IM 2-68): the approval of `Ok?` plays five short tones when altitude alerting is installed,
  whatever SET 9's Alert says (the KLN 90B's `SelfTestRightPage`, IM checkout), and lights the annunciator for them
  (#579). The self test's own lamp test (all annunciators lit while the page shows, IM 2-66) includes the alert
  annunciator: `L:KLN90B_AltAlert` is true while the Self Test page shows (`memory.nav.isSelfTestActive`), as the WPT
  and MSG lamps are, then follows the tones. Without alerting installed the lamp stays dark there too (the anti-goal).

## 13. `Altitude Fail`

A lasting message `Altitude Fail` (B-1; the trainer program's message table holds it) while the unit is approved for IFR
(`Approval` en route or approach) and has no altitude input (`Input.AltimeterInterfaced` false; IM 2-71). Its condition
is a constant of the configuration, so it is computed once and answered from a flag (the convention of
`isConditionValid()`); it is posted at every power-on after the self test's approval (a call: where the frame shows),
stays listed once read, and the `M` stays steady. A failure of the encoder later raises it too, with the failure
system.

## 14. Storage and the power-on

- **Volatile** (`VolatileMemory`, reset at every power-on; the trainer, 2026-10-23 and 2026-12-09): `vnav`
  (`VnavMemory`: the state, the selected altitude 0, the waypoint none = the active one, the offset 0, the vertical
  speed 0, the slope and the alert's flag) and `altAlert` (the core's `AltAlertMemory`, armed, for 0).
- **Kept** (user settings under `KLN89.`): `altAlertEnabled` (false), `altAlertWarn` (300), `altAlertVolume` (99, the
  KLN 90B's default), and, because the trainer kept them over two relaunches while it reset the rest of ALT 2,
  `vnavGroundspeed` (0) and `vnavFromAltitude` (0, the entered indicated altitude). The barometer is the core's
  `barosetting`, kept since session 2.
- `test/render/Storage.test.ts` gets the case of the new keys: none of the KLN 90B's is read or written.

## 15. The configuration

`Output.AltitudeAlertEnabled` in the `KLN89` section of `panel.xml`, a boolean, default **false** (the maintainer; IM
2-62). The KLN 89's `KLN89BPlaneSettings` gets `output.altitudeAlertEnabled`. docs/aircraft-interface.md lists it with
the sounds the aircraft must ship and the two LVars.

## 16. Tests

At the cheapest stage, in the KLN 89's three stages and the core's unit stage:

- **Core (unit):** the moved tests of `AudioGenerator`, `AltAlert` and `MSA`; #579's output in the tone generator's
  test (lit through a pattern, dark after its last tone, dark after the bound when no end comes, dark at a power change).
- **KLN 90B:** its tests pass unchanged through the cuts and moves; #579 adds a case to its generator's test and the
  LVar to its LVar test.
- **KLN 89 unit:** `Vnav` (every rule of 9.3: the required rate and its rounding, the cursor start, an entered rate
  ahead and behind, a new groundspeed, every input change, the end and its reset, the waypoint validity, the offset's
  cap and the sequenced positive offset, #514, #516), `VnavAlert`, the ESA rule, the barometer field's steps and wraps
  in all three units.
- **KLN 89 render:** ALT 1, ALT 2 and SET 9 cell by cell in each state and unit; the ALT key's cycle and every row of
  section 7 (over the Direct To page, the NRST menu, the message page; D->, NRST, MSG, OBS on the ALT pages; the knobs,
  CRSR, CLR and ENT with the cursor off); NAV 1's line 4; the Self Test page's barometer field and its five tones; the
  tones of the alert (the sound recorder); the annunciator LVar; `Altitude Fail`; the storage case.
- **KLN 89 flight** (the roadmap's "done when"): a VNAV descent flown to a waypoint of FPL 0 with an offset, through
  Inactive, Armed, the countdown, the alert, the advisory altitude and the end with its reset; a second flight or
  phase with the altitude alert's three, two and four tones, by the recorded sound ids (an aircraft that climbs to the
  selected altitude and then leaves the band).

## 17. The entries of "Left for later" under session 14

All four are done here: the barometer of the Self Test page as a field (12.3), the beeps at the approval of the self
test (12.3), the alert's lamp and audio outputs with their pins and LVars (12.2, #579), and the ESA in OBS mode (8.2).

## 18. Left to the builder

- The names and the split of the new files, within the KLN 89's folders (`pages/AltPage.tsx`, `pages/Set9Page.tsx`,
  `data/Vnav.ts`, `data/VnavAlert.ts`, `data/AltitudeMinimums.ts`, `controls/editors/BaroField.tsx` or a select).
- The fields of ALT 2 as selects of the KLN 89's existing kinds (`KnobSelect`-like whole-value fields), their looks by
  `FieldLook` (data fields: the underline stays lit on the dark tick).
- How `MainPage` tells the ALT pages apart for the cycle (a class check, as for the Direct To page).
- How the ESA is cached and refreshed only while ALT 1 shows.
- The bound that clears the alert lamp, and the timer's place (the generator, not a display tick).
- The cells of a metric MSA, ESA and advisory altitude.
- The cut's exact parameter shapes (section 6), as long as the KLN 90B's tests pass unchanged.
- Measuring the tick cost of the ESA along a full FPL 0 and of `Vnav`'s distance along FPL 0 (the root CLAUDE.md's
  bar), with a throwaway benchmark.
