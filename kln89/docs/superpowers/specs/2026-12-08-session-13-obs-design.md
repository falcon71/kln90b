# Session 13 of the KLN 89: Leg and OBS mode, the CDI scale and the magnetic variation

Written on 2026-12-08 on the branch `kln89-session13-obs`, from the brainstorming with the maintainer on 2026-12-08 and
the trainer check of the same day for this session (`docs/kln89-trainer-data/2026-12-08/report-session-13-obs.md`; its
screenshots are in the maintainer's library, `2026-12-08/session-13-obs/`). Page numbers are pages of the *KLN 89/89B
Pilot's Guide*; a file named without a project (`Mod2Page.tsx`) is a file of the KLN 90B.

## 1. Intent

The OBS button and everything that depends on the mode (the roadmap's block 13). The pilot switches between Leg and
OBS with one key, sets the OBS course in the mode field of the status column or on the HSI, activates a waypoint in OBS
mode without recentering the bar, chooses the CDI scale on NAV 1, and sets a magnetic variation on SET 2. The mode field
becomes a field of the frame: `Leg` is a stop of the cursor on nearly every page, and in OBS mode the course is the
stop the cursor goes to first.

The navigation engine of OBS mode is in the core since session 8a (`ModeController`, the OBS course held true, Direct
To and ACTIVATE in OBS, the hidden OBS mode of #537). This session is mostly the KLN 89's operation of it, the frame's
mode field, and the KLN 89's own rules of the magnetic variation, which differ from the KLN 90B's.

## 2. Goals, non-goals, anti-goals

**Goals**

- **The OBS button** (4-35): Leg to OBS and back, through the engine's `switchToEnrObsMode` and `switchToEnrLegMode`;
  `No Act Wpt` without an active waypoint, with the hidden OBS mode the engine already keeps (#537).
- **The mode field** in status row 2, cells 3 to 5: `Leg`, or the OBS course, as one field of the frame that every
  page's cursor reaches first (section 8).
- **The OBS course** (4-36, 4-37): read from the HSI while the unit can read it, and then display only; otherwise set
  on the unit with the inner knob, one whole magnetic degree a click (the trainer, 2026-10-07 and 2026-10-25). In ORS 02
  pressing OBS into OBS mode turns the cursor on over the course, and CRSR in OBS mode lands on it (4-37).
- **Direct To in OBS mode** (4-39): the course set to the direct path's course at the waypoint; with the course read
  from the HSI, the course is left alone and the scratchpad shows `D>CRS` / `XXX°` (4-39, figure 4-123, C-1).
- **ACTIVATE** (4-39, 4-40): D-> on the Direct To page toggles the title between `DIRECT TO:` and `ACTIVATE:` in OBS
  mode; ENT on `ACTIVATE:` makes the waypoint active and keeps the true course (#154, #425).
- **NAV 1 in OBS mode**: line 1 the arrow and the ident without the Direct To symbol (#495), line 3 without the DTK
  (figure 4-120), and the same line 1 after OBS back to Leg on the TO side.
- **The CDI scale** on NAV 1 (4-40, 4-41): `CDI Scale:5.0nm` becomes a field whose inner knob picks 5.0, 1.0 and 0.3 NM,
  in the unit of SET 8 (9.3, 1.9 and .56 km); the choices by the KLN 90B's rule (none less sensitive than an approach
  mode's scale), which moves to the core.
- **The magnetic variation** (4-46, 4-47, ORS 02): `Mag Var:` on SET 2 a field, `>Auto` or a manual value of 0 to 99
  degrees east or west, used anywhere; a VOR's published variation for the OBS course in OBS mode with a VOR active; the
  manual value lost after a power-off of more than 5 minutes.
- **The messages**: `Adj Nav Crs to XXX°` with the KLN 90B's lasting rule (#434, the maintainer's decision), `GPS
  Course is` only while the course is not read, `OBS Waypoint > 200nm` (`>370 km`), `Magnetic Var Invalid` /
  `Nav Data Referenced` / `To True North`, `Nav Data Referenced` / `To True North` (manual 0), `Nav Data Referenced To` /
  `User-Defined Mag Var`, `Mag Var for Published` / `VOR Being Used`; and the DTK flashing where it shows while the read
  course is more than 10 degrees off it (5-12).
- **The outputs in OBS mode**: `GPS OBS VALUE`, `GPS WP DESIRED TRACK` and the TO/FROM band of the OBS course, held by
  tests through the button ("Left for later", session 13).
- **The "Left for later" entries of session 13** (section 13).

**Non-goals**

- The approach modes (sessions 18 and 19): the CDI scale chosen by an approach mode is honored by the moved rule, but
  nothing arms; `Mag Var for Published Approach Being Used` waits for an active approach waypoint.
- An external LEG/OBS switch and a driven course pointer: the KLN 89's connector has neither (IM 2-7, 2-8: pins 34 to
  37 are the OBS resolver; no LEG/OBS pin, no course output). `legObsSwitchInstalled` stays false and `obsTarget` 0, and
  no `panel.xml` key comes for them.
- Keyboard input on the OBS course: the KLN 90B's field takes no key either (`ObsDtkElement.keyboard`).
- The ESA of ALT 1 in OBS mode (session 14).

**Anti-goals**

- A change of the KLN 90B's behavior. The cut of `ModeController` and the move of the CDI scale rule change nothing
  for it, and its tests pass unchanged.
- A class in the core with a branch per unit: the KLN 89's variation rules are a subclass in the unit.
- A cursor walk changed on a page the trainer showed without `Leg` (the Direct To page).

## 3. Evidence

- **The guide:** 4-35 to 4-41 (the modes, the OBS course and its ORS 02 note on 4-37, the transitions, Direct To in OBS,
  ACTIVATE, the CDI scale), 4-46 and 4-47 (the variation; Rev 4 corrects Rev 3's sentence on the power-off), B-1 to B-4
  and C-1 (the messages), 4-10 (the course message at a turn), 5-12 (the flashing DTK).
- **Figure 4-128** shows NAV 1 in OBS mode with the cursor on line 2. It contradicts the ORS 02 note of 4-37 (the course
  is the default cursor location) and is read as a picture of ORS 01, as some of Rev 4's figures are (CLAUDE.md, "The
  target"; the maintainer, 2026-12-08).
- **The installation manual** (IM 2-7, 2-8, 2-67): the connector has the OBS resolver and GPS DISPLAYED (P892-31), no
  LEG/OBS input and no course output; OBS toggles the modes, and the course follows the indicator only while it is
  switched to the GPS.
- **The trainer record:** 2026-10-06 (OBS to Leg on the FROM side), 2026-10-07 (one degree a click, `000`, wrap,
  #263), 2026-10-14 (ACTIVATE, #154; Leg to OBS keeps the deviation, #151; Direct To in OBS), 2026-10-25 (the OBS line,
  the course at the waypoint, the variation at the waypoint and the VOR's own, the course held true, a click loses the
  fraction, #370, #371, #425), 2026-11-25 (NAV 1 in OBS mode, the cancel in OBS mode, `No Act Wpt` and the hidden OBS
  mode, #495, #496, #537), 2026-11-27 and 2026-11-29 (OBS to Leg off the plan, #497), the session blocks of 7a, 7b, 8a,
  8b, 10/11 and 12 (where `Leg` is a stop).
- **The trainer check of 2026-12-08** for this session (section 3a below).
- **The KLN 90B:** `Mod2Page.tsx` and `ObsDtkElement.tsx` (the course read only while the indicator is read, #435),
  `DirectToPage.tsx` (the OBS branches, ACTIVATE, `CRS`), `CdiScaleField.tsx` (5-38), `PersistentMessages.ts`
  (`AdjustCourseToMessage`, #434 and #436; `ObsWaypointTooFar`; `MagvarMessage`).

### 3a. The trainer check of 2026-12-08

Two and a quarter hours on the trainer (the trainer record's block of 2026-12-08 for session 13; the report
`docs/kln89-trainer-data/2026-12-08/report-session-13-obs.md`). High unless marked; the trainer has no indicator, so its
course is always set on the unit.

- **OBS into OBS mode** puts the cursor on the course, the page id `*CRSR*`, from the cursor off and from a page field,
  on NAV 1, NAV 3, VOR 1, SET 2 and FPL 0. Exceptions: on the Direct To page and the NRST menu the mode changes and the
  cursor stays on the page's field, the course not underlined; the message page closes, and the page beneath comes back
  with the cursor on the course. On the Duplicate Waypoint page and over an open ident entry the trainer misdraws
  (both fields underlined; FPL 0 stuck until CRSR): trainer defects, not rules.
- **OBS back to Leg:** the cursor on the course goes off; the cursor on a page field stays there (NAV 1, NAV 3, VOR 1,
  SET 8, the NRST menu, NAV 4's row 3), except on FPL 0, where it goes off from row 1 and from the column label (4 of 4).
- **CRSR in OBS mode lands on the course** on every page tried (NAV 1, 2, 3, VOR 1, APT 1, SET 2, OTH 1, 2, 4, CAL 1,
  ACT 1, FPL 0, NAV 4), also where the Leg-mode cursor lands on a page field. Clockwise from the course the cursor goes
  to the field that follows `Leg` in Leg mode; with none (OTH 1, an airport's ACT 1) it stays; counter-clockwise it stops.
- **The course field:** cells 3 to 5 of status row 2, zero padded (`009`), no degree sign; the digits flash, the
  underline stays lit; the inner knob, pushed or pulled, one degree a click; CLR and ENT nothing. **`Leg`:** the same
  look, and the inner knob pushed or pulled, CLR and ENT do nothing.
- **`Leg` as a stop in Leg mode:** reached counter-clockwise on NAV 3, OTH 2, CAL 1, ACT 2, USR 0 and USR 1; on OTH 1 it
  is the only stop. Not on the Duplicate Waypoint page (the knob stops at row 1) and not on the approval page (the outer
  knob leaves the page). The SID/STAR waypoint type question was not reachable.
- **NAV 1 in OBS mode:** line 1 the arrow (cell 15 of the screen) and the ident, no Direct To symbol; line 3 blank but
  `TK` (screen cells 16 and 17); line 4 cycles as in Leg mode.
- **NAV 4 in OBS mode:** status row 3 cycles groundspeed, ETE and cross-track, **skipping `DTK`**, and a row 3 on `DTK`
  goes to the groundspeed at OBS (one run). The map draws the OBS line through the active waypoint from edge to edge and
  no plan leg; turning the course turns the line.
- **ACTIVATE:** in Leg mode D-> on the Direct To page keeps `DIRECT TO:`; in OBS mode every D-> toggles `DIRECT TO:` and
  `ACTIVATE:` (screen cells 9 to 17), also with the cursor off. ENT on a blank `ACTIVATE:` field returns to the page
  beneath with nothing changed. ACTIVATE of a waypoint outside FPL 0 works: one ENT, NAV 1, the true course kept.
- **SET 2's `Mag Var`:** `>Auto` with `>` in cell 16 and `Auto` in 17 to 20 (the cursor underlines `Auto`, not `>`);
  manual `> 0°E`, `>12°W`: the value right-aligned to cell 18 and blank padded, the degree sign 19, E or W 20. CLR
  toggles Auto and manual and takes effect at once; manual starts at the last manual value (0° E the first time). The
  first inner click opens a digit entry: the tens in cell 17 from 0 (0 to 9, wrapping), the outer knob on to the ones
  (cell 18, from 0), then E/W (cell 20, from `E`). **An entered value applies at ENT**, not during the entry.
- **The variation messages** (lasting: the `M` flashes, then stays steady once read): a manual value not 0 lists
  `*Nav Data Referenced To` / `User-Defined Mag Var`; manual 0 lists `*Nav Data Referenced` / `To True North` in its
  place; Auto removes them at once. With a manual value and a VOR active in OBS mode the VOR's published variation was
  used, and only `*Mag Var for Published` / `VOR Being Used` was listed.
- **`*OBS Waypoint > 200nm`** comes at once in OBS mode with the waypoint 5331 NM away (ACTIVATE, or OBS during a
  Direct To), stays steady once read, and goes back to Leg. The threshold itself was not tried.
- **The CDI scale:** the inner knob steps 5.0, 1.0, `.30` and wraps both ways; km `9.3`, `1.9`, `.56`. The choice is
  kept over OBS on and off, a Direct To and page changes; a relaunch came up at 5.0 (low-medium: the same relaunch
  misbehaved otherwise). The bar's place fits full scale at the fifth dot (medium); `Fly` does not change with the
  scale.
- **A full FPL 0 in OBS mode** asks to make room or refuses by session 10's rule (one run each).
- **`No Act` / ` Wpt  `** in reverse video over status rows 2 and 3, at least 3.6 s; the second OBS press is silent.
- **Seen by the way:** an unread `*GPS Course is` changed its number when the variation changed (2° to 355°).

### 3b. The follow-up of 2026-12-08

The builder check of this design asked three questions the trainer could answer; a second run of about 75 minutes
did (the report's section "Follow-up"; screenshots `2026-12-08/session-13-obs-followup/`). Auto (about 5° W at the
aircraft, 4° W at C29) against a manual 20° E, at GS 0. High unless marked.

- **A manual value reaches everything but what belongs to a VOR and the runway numbers.** Moved by the difference:
  the radial of INT 2 and USR 2 from a reference that is no VOR (C29: 240.5 to 216.5, by the difference to the Auto
  value at the reference), the bearing lines' `To` (to a VOR too) and `Fr` (of an NDB), NAV 1's `To`, `Fr` (to an
  airport) and DTK, FPL 0's DTK column on the active row, the SET 1 heading. Unchanged: the radial from a VOR reference
  (INT 2, USR 2, NAV 2), a VOR's own `Fr` on VOR 2, the VOR 2 `Mag Var` line, APT 4's runway numbers.
- **FPL 0's DTK column:** the later rows took the new variation only at the next edit of the plan, and then kept it
  through a return to Auto and a page change. Whether the real unit caches them so is not told (the agent).
- **`GPS Course is` comes in Leg mode only:** nothing after a Direct To in OBS mode (279 to 017), ACTIVATE, the course
  turned 25° in 10 s, OBS to Leg on the TO side (281 to 301) or on the FROM side with the re-orientation onto an FPL 0
  leg (045 to 281); a Direct To in Leg mode right after raised it at once.
- **FPL 0's column in OBS mode:** only the active waypoint's row has a value, in every choice (`Dis`, `ETE`, `UTC`,
  `OBS`); the rows after it are blank, not dashed (Leg mode fills them); the rows before it are blank in both modes.
  In cell 7 OBS mode drops the FROM mark and puts the Direct To arrow beside the active row. ETE and ETA with a
  groundspeed were not read.

## 4. The decisions of the maintainer

- **The OBS course is a stop only while the unit cannot read it from the HSI** (4-37; the maintainer, 2026-12-08), as
  on the KLN 90B (#435). While it is read, the mode field shows it and is no stop; OBS then leaves the cursor as it was,
  and CRSR lands where it lands in Leg mode.
- **`Adj Nav Crs to` follows the KLN 90B's lasting rule** (#434): the manuals use the same wording, so both units are
  taken to behave the same (the maintainer, 2026-12-08).
- **Approach A for the mode field and for the variation** (section 5), and the KLN 90B's rule of the CDI scale.

## 5. Approaches considered

**The mode field as a stop on every page.**

- **A, chosen:** one mode field of the frame, owned by the status column, put in front of every page's own stops; a
  page the trainer showed without it opts out. Every page has it at once, pages built later included, and most of the
  "Left for later" entries are done by this one change.
- B: each page lists the mode field among its children, as NAV 4 lists its row 3 field. Explicit, but some forty page
  classes change, and a new page can forget it.

**The KLN 89's rules of the magnetic variation.**

- **A, chosen:** a subclass of the core's `KLNMagvar` in the unit (`KLN89BMagvar`), after a cut in the core that moves
  the choice of the OBS variation from `ModeController` into `KLNMagvar` (`getMagvarForObs`), so that the subclass can
  override it.
- B: a rules object passed into `KLNMagvar`, one per unit: the same cut, a new interface both units fill, more
  indirection for the same result.
- C: a flag in `MagvarState` and branches in the core: a class with a branch per unit, which the root CLAUDE.md
  forbids.

## 6. The cuts and moves

In this order, each a commit of its own, the KLN 90B's tests unchanged and green:

1. **The OBS variation into `KLNMagvar`** (a cut in the core): `ModeController.getMagvarForObs(wpt)` becomes
   `KLNMagvar.getMagvarForObs(wpt)`, its body unchanged; `ModeController` calls it, and keeps a delegating method only
   if a caller outside needs it (the builder's call). In the same cut `KLNMagvar` gets the instance method
   `referenceMagvar(ref)`, which calls the static `getReferenceMagvar` and which `getMagvarForObs` uses in its place
   (section 10.2). `KLNMagvar` learns whether the unit is in an OBS mode only through `MagvarState.obsWaypoint()`, as
   now. No behavior changes; the core's tests of `ModeController` and the KLN 90B's render tests of the variation hold
   it.
2. **The CDI scale rule to the core** (a move): `selectableScales` and `shownScale` of the KLN 90B's
   `CdiScaleField.tsx` move to `klncore/src/data/navdata/CdiScale.ts` with their tests, cited to KLN 90B 5-38 and
   KLN 89 4-41; the KLN 90B's field imports them.

## 7. Leg and OBS mode

### 7.1 The OBS button

`EVT_OBS` reaches `MainPage` over any page of the frame, pushed pages included (the Direct To page too: the title stays
as it is, ACTIVATE needs OBS mode).

- **Leg to OBS:** the engine lays the course (the HSI's, or the course of the path at the waypoint, #151). Without an
  active waypoint the KLN 89 switches the hidden OBS mode the trainer showed (2026-11-25, #537): `No Act` / ` Wpt  ` in
  the scratchpad (C-1; section 3a), the mode field keeps `Leg`, a following Direct To comes up in OBS mode, and the next
  press switches back without a message. The engine's `switchToEnrObsMode` (the KLN 90B's MOD 2) refuses without an
  active waypoint; its `setExternalObsMode` (the KLN 90B's GPS CRS switch) publishes `noActiveWaypoint` and switches
  anyway, which is the KLN 89's button. The button calls `setExternalObsMode(!isObsModeActive())`, or a method of the
  core with a name that fits a button and the same body (the builder's call; no behavior of the KLN 90B changes). The
  unit maps `noActiveWaypoint` to the scratchpad; `noApproach` waits for session 19.
- **The cursor, ORS 02** (4-37; section 3a): when the course is a stop (section 8.2), the cursor turns on over it and
  the page id gives way to `*CRSR*`, from the cursor off and from a page field. An open entry of the page is closed
  first, as D-> closes it (`MainPage.directToPressed`): the trainer misdraws there, and a call of this design replaces
  its defect. Pages that keep their cursor (`FourLinePage.obsMovesCursor()`, default true): the Direct To page and the
  NRST menu (the trainer), and the pages without the mode stop (section 8.2: the Duplicate Waypoint page, the approval,
  the make-room and the waypoint type questions; a call for the last three, the first by the trainer's defect). When
  the course is no stop (read from the HSI), nothing happens to the cursor.
- **OBS to Leg:** `modeController.switchToEnrLegMode()`. The cursor on the course goes off; a cursor on a page field
  stays, except on FPL 0, where it goes off (the trainer, 4 of 4; `Fpl0Page` and the numbered plans' pages turn it off,
  a call for the numbered plans).
- **Over the message page** OBS closes it and acts on the page beneath (the trainer): `MainPage.onMessagePageEvent`
  pops it and dispatches OBS again, as it does D->. **During the start-up pages** OBS does nothing (a call: the overlay
  dispatch takes no OBS, as for D-> and MSG; the Self Test page shows the OBS resolver's course, not the mode).

### 7.2 Direct To and ACTIVATE in OBS mode

The KLN 90B's OBS branches of its Direct To page come over (`DirectToPage.performDirectTo`), with the KLN 89's texts:

- **A Direct To in OBS mode** lays the direct path's course at the waypoint (#370), or keeps the course held with the
  aircraft on the waypoint (#426), through `setObsTrueOnUnit`. With the course read from the HSI it is laid as read
  through the new waypoint and not changed, and the scratchpad shows `D>CRS` / `XXX°` (4-39, figure 4-123: `CRS` over
  `345°`; C-1), the course to set, converted with the variation of the new waypoint. The trainer cannot show it (no
  indicator); whether `D>` is the Direct To glyph before `CRS` is read from the figure and C-1 by the builder, rendered
  with the guide's picture as the evidence.
- **The cancel** (ENT on a blank field) changes nothing in OBS mode (#496).
- **ACTIVATE** (section 3a): in OBS mode each D-> on the Direct To page toggles the title between `DIRECT TO:` and
  `ACTIVATE:` (figure 4-126; screen cells 9 to 17), with the cursor on or off; in Leg mode D-> there does nothing, as
  now. The rest of the page is the Direct To page's. ENT on the default or an approved waypoint makes it active with the
  true course kept (`setObsTrueOnUnit(getObsTrue(), true)`, #154, #425), the deviation measured through the new
  waypoint, a waypoint outside FPL 0 as well, and NAV 1 shows; with the course read from the HSI it is laid as read
  (#435) and no `D>CRS` shows. ENT on a blank `ACTIVATE:` field returns to the page beneath and changes nothing, as the
  cancel in OBS mode. A page whose mode changes to Leg while it shows `ACTIVATE:` goes back to `DIRECT TO:` (the KLN
  90B's `tick`).
- After either, NAV 1 shows (session 8a's rule).

### 7.3 NAV 1, FPL 0 and NAV 4 in OBS mode

- **NAV 1 line 1:** the Direct To symbol stands only before a Direct To the pilot flew; in OBS mode, and after OBS to
  Leg on the TO side, line 1 is the arrow and the ident without a from ident (the trainer, 2026-11-25, #495). The engine
  makes both by a Direct To from a synthetic waypoint; the line tells them apart (the builder's call how: the synthetic
  from waypoint's ident, or a flag the engine keeps).
- **NAV 1 line 3:** in OBS mode cells 0 to 8 of the page area are blank and only `TK` and its value show (figure 4-120;
  section 3a). Line 4 is unchanged.
- **FPL 0:** the `OBS` column choice, the course beside the active waypoint and the blank rows of an off-plan Direct
  To are built (sessions 10 and 11); this session holds them through the button. **New (section 3b):** in OBS mode only
  the active waypoint's row has a value, in every choice; the rows after it are blank (`fpl0CellKind` gains the rule,
  and its tests and FPL 0's render tests change), and cell 7 shows the Direct To arrow beside the active row and no
  FROM mark. A full FPL 0 in OBS mode follows session 10's rule, which `roomSteps` already applies (section 3a); a
  render test holds it.
- **NAV 4:** status row 3 skips the `DTK` choice in OBS mode (groundspeed, ETE, cross-track), and a row 3 on `DTK` shows
  the groundspeed when OBS mode comes: the choice becomes the groundspeed, the setting `nav4Row3` with it (a call: the
  trainer switched to `kt` in its one run, and nothing showed `DTK` coming back). The trainer wins over 3-41 here
  (CLAUDE.md).
  The map draws in OBS mode the OBS line through the active waypoint, from edge to edge, at the OBS course, and no leg
  of FPL 0; the waypoints of FPL 0 and the layers stay as in Leg mode (a call: the trainer was read for the lines only).

### 7.4 The outputs

Nothing new is written: `KLN89BNavOutputs` passes the engine's values through. Tests hold through the OBS button that
`GPS OBS VALUE` and `GPS WP DESIRED TRACK` carry the OBS course and that the TO/FROM band is taken from it.

## 8. The mode field

### 8.1 What it shows

Status row 2, cells 3 to 5 (after the prompts in cells 0 and 1 and a blank): `Leg` in Leg mode, the OBS course in OBS
mode as three digits, zero padded, without a degree sign (`009`, `000` for north, never `360`; the trainer, #263 and
section 3a), the magnetic OBS course of `modeController.getObsMag()` rounded (`roundBearing`). The hidden OBS mode
without an active waypoint shows `Leg`. A scratchpad message covers it with the rest of rows 2 and 3, as now.

### 8.2 The field

One `ModeField` for the frame, owned by the status column (it renders it where it renders the mode today), a field in
the sense of `CursorController`:

- **In Leg mode** it is a stop that does nothing: the inner knob, pushed or pulled, CLR and ENT do nothing on it, and
  no key of keyboard mode (section 3a).
- **In OBS mode with the course set on the unit** (`!modeController.isObsReadFromIndicator()`, the KLN 90B's
  `canObsBeEntered`), it is a stop: the inner knob, pushed or pulled, steps the course one whole magnetic degree a click
  (`modeController.stepObs`); CLR, ENT and the keys of keyboard mode do nothing (section 3a; `ObsDtkElement.keyboard`).
- **In OBS mode with the course read from the HSI** it is no stop (read-only), and shows the course. A cursor on it
  when the course becomes readable moves by the controller's vanished-field rule. (Superseded on 2026-12-28, #661: it
  stays on the course.)
- **Its look** is a data field's (`FieldLook.ts`): the characters flash, the underline over cells 3 to 5 stays lit.

The field is put **in front of every page's own stops**: `CursorController` gets the frame's field as a leading field,
which `MainPage` hands to a page when the page enters the page area (as the base page or pushed), and the page's
start field and its `setDefaultCursorField` indices count the page's own fields only. A page says by
`FourLinePage.hasModeStop()` (default true) whether it takes the stop. No: the Direct To page (the trainer,
2026-12-06: its cursor never reached `Leg`), the Duplicate Waypoint page and the approval of a waypoint (section 3a),
and the make-room and waypoint type questions, whose knobs the trainer showed doing nothing or could not reach (a
call). The user waypoint creation page pushed over an untyped field takes it, as USR 0 does (section 3a). A page without fields
of its own, as the FSS and CTR pages and ACT 2, then has the mode field as its one stop: CRSR turns the cursor on over
`Leg` there (the trainer, 2026-12-06, FSS and CTR; 2026-11-27, ACT 2; section 3a, OTH 1). `NO_CURSOR_CONTROLLER`, a
shared instance, gives way to a controller per page where a page takes the stop.

**Where CRSR lands:** in Leg mode on the page's own start field, as now; on `Leg` only on a page without a field of
its own. In OBS mode with the course a stop, on the course, on every page that takes the stop, also where the Leg-mode
cursor lands on a page field (4-37; section 3a). The outer knob walks from the mode field to the page's first field and
back, and stops at both ends, as now: from the course clockwise to the field that follows `Leg` in Leg mode. (Superseded
on 2026-12-28 for FPL 0, #667: to the page's top row, without a scroll.)

**CLR and ENT with the cursor on the mode field** reach the mode field through the page's cursor controller, where they
do nothing. A page whose CLR or ENT acts before its cursor controller is asked (the NRST menu's CLR returns to the page
before, whatever choice the cursor is on) keeps doing so on the mode field: a call, the trainer read CLR on `Leg` on
NAV 1 only.

**The full-screen pages** have no status column and no mode field.

### 8.3 The pages the stop changes

The entries of "Left for later" under session 13 that this completes, each with a render test of its walk: the NRST
menu (counter-clockwise from `APT?`), SET 6 (from the length), SET 2 and SET 8 (from the first field), OTH 4 and OTH 5
(above the top row of the list), the SUA, FSS and CTR pages (CRSR on `Leg`), the Save page (from the first character of
its ident: the Ent prompt goes off, and clockwise returns to the ident; the trainer, 2026-12-06), FPL 0 (before row 1)
and the numbered plans (before `Use?`), NAV 4 (before row 3, counter-clockwise), NAV 1 (before line 2). Every other page
gets the stop by the same rule, and its existing walk tests change only where they reached the first field's end.

## 9. The CDI scale

NAV 1 line 2's third choice, `CDI Scale:5.0nm`, takes the inner knob while it shows and the cursor is on line 2: CLR
steps the three choices as now, and the inner knob, pushed or pulled (a call for pulled), steps the scale among the
core's `selectableScales` in the trainer's order 5.0, 1.0, 0.3, wrapping both ways (section 3a), writing
`memory.nav.xtkScale`. With the indicator or `Fly` shown, the inner knob does nothing, as now. The scale shows in the
distance unit of SET 8 (4-41; section 3a): `5.0nm`, `1.0nm`, `.30nm`, and `9.3km`, `1.9km`, `.56km`, in the line's
cells as now. The deviation indicator already draws by `xtkScale`, full scale at the fifth dot (section 3a; its render
tests at 1.0 and 0.3 hold the trainer's bar places). A power-on starts at 5.0 (`NavState.resetForPowerOn`); the choice
survives the mode changes, a Direct To and a page change (section 3a), which it does since it lives in `NavState`.

## 10. The magnetic variation

### 10.1 The rules (ORS 02, 4-46, 4-47)

- **Auto:** the model at the receiver's position inside N 74 / S 60; outside, true north and `Magnetic Var Invalid`.
  In OBS mode the variation at the active waypoint, a VOR's published one (the engine's rule, #371).
- **Manual:** the pilot's value, 0 to 99 degrees east or west, used everywhere, inside the coverage too, and kept
  there (the KLN 90B resets its value on reaching the coverage; the KLN 89 does not). In OBS mode with a VOR active the
  VOR's published variation is used for the OBS course and the bearings of OBS mode (the trainer, 2026-10-25: the manual
  10° E changed nothing with the VOR active, and was used for a user waypoint).
- **A change of the variation changes the magnetic numbers at once,** the course held true (#425): at CLR's toggle,
  and at ENT of an entered value, not during the entry (section 3a, which watched the course through an entry; the
  check of 2026-10-25 read a change "before ENT", which is not followed). An unread `GPS Course is` follows it (section 3a: its number changed with the variation): the message keeps
  the true track and shows it magnetic by the variation of the moment.
- **A power-off of more than 5 minutes drops the manual value** and Auto returns (4-47, Rev 4; `isLongInterruption`,
  as the Direct To); a shorter one keeps it. The trainer forgets it at a relaunch (2026-10-24), which does not model the
  time off.

### 10.2 The classes

- `KLN89BMagvar extends KLNMagvar` (`kln89/src/data/navdata/KLN89BMagvar.ts`): `getCurrentMagvar` gives the manual
  value whenever the manual mode is on; in Auto the model's value inside the coverage and **0 outside it** (the core
  would give `userMagvar`, which now holds the kept manual value). Its `tick` does not reset the manual value inside
  the coverage. `getMagvarForObs` in manual mode gives the VOR's published variation for a VOR and the manual value for
  any other waypoint (the trainer, 2026-10-25 and section 3a); in Auto it is the core's (the waypoint's variation inside
  the coverage, true north outside, also for a VOR, #190: a call that keeps `Magnetic Var Invalid` true to what is
  used). `isMagvarValid` stays the core's (it decides the Auto case and the message).
- The state: the KLN 89's `MagvarState` in the volatile memory gains the manual mode (`manual: boolean`, the value in
  `userMagvar`, east positive), reset at a power-on only after a long interruption. The core's `MagvarState` type is
  not widened: the subclass takes the KLN 89's own state type, which extends it. Its `obsWaypoint()` gives the active
  waypoint in OBS mode (it gives null today), as the KLN 90B's adapter does.
- **The reach of a manual value** (section 3b): every magnetic number but what belongs to a VOR and the runway
  numbers. The variation of a reference (the radials of INT 2 and USR 2, the bearing lines' `Fr`, NAV 1's `Fr`,
  `ReferenceAirport.ts`) goes today through the core's static `KLNMagvar.getReferenceMagvar`, which a subclass cannot
  change. The cut of section 6 therefore also gives `KLNMagvar` an instance method `referenceMagvar(ref)`, which the
  core's body of `getMagvarForObs` uses and which by default calls the static one (no behavior changes); the
  KLN 89's callers of the static method change to the instance method, and `KLN89BMagvar` overrides it: in manual mode
  a VOR's published variation for a VOR and the manual value for anything else. `getMagvarForObs` in manual mode is then
  the same rule. `getMagvarForCoordinates`, which the core's `flightplanColumn` asks for each row's DTK, gives the manual
  value in manual mode, so FPL 0's DTK column takes it on every row, live (a call: the trainer's later rows followed only
  at the next edit, which reads as a cache of its own, not a rule). APT 4's runway numbers stay the model's (section
  3b): `AptPage` asks the variation model itself (`MagVar.get`, or a static of `KLNMagvar`), not the overridden method,
  since a runway's number is a fact of the database (`isTrueHeadingRunway`).

### 10.3 SET 2's line

Row 3 of SET 2 (section 3a), the last field after the zone and the LCL offset:

```
         0000000000111111
         0123456789012345
row 3   |Mag Var: >Auto  |   `>` 9, `Auto` 10-13 (the cursor underlines `Auto`, not `>`)
        |Mag Var: >12oW  |   manual: `>` 9, the degrees right-aligned to 11, blank padded (` 0`), o the degree sign 12, E/W 13
```

- **CLR** toggles Auto and manual, at once (4-47 step 3, ORS 02 only). Manual shows the last manual value, 0° E at
  first (kept in the volatile memory with the value, and lost with it).
- **The entry** (4-47 steps 4 and 5): the first inner click opens it with the tens digit at 0 in reverse video and the
  other cells as underscores (`>0_°_`); the inner knob turns the digit under the cursor (0 to 9, wrapping), the outer
  knob moves on to the ones (from 0) and to E/W (from `E`), and back (a call: counter-clockwise was not tried); ENT
  takes the value (0 to 99) and switches to manual; CLR during the entry drops it (a call, as the unit's other editors).
  The editor follows the unit's digit editors (`controls/editors/`).
- **ENT on the last field** keeps the cursor on it by the unit's rule (#218); the trainer drops the cursor's focus
  there, a defect recorded since 2026-10-07.

### 10.4 The messages

Lasting messages, their conditions computed in the calculation tick and answered from a flag (CLAUDE.md, "A message's
`isConditionValid()` is pure and cheap"):

| Message (lines) | While |
|---|---|
| `Magnetic Var Invalid` / `Nav Data Referenced` / `To True North` | Auto, and the variation not valid (outside the coverage, or in OBS mode the active waypoint outside it) |
| `Nav Data Referenced` / `To True North` | manual, 0° |
| `Nav Data Referenced To` / `User-Defined Mag Var` | manual, not 0° |
| `Mag Var for Published` / `VOR Being Used` | manual, OBS mode, a VOR active; the two before are not listed meanwhile (section 3a) |

**Corrected 2026-12-09 (session 15, section 16a):** the two messages of a manual value hold only once the pilot has set a
manual value since the power-on (CLR from Auto, or a value applied on SET 2). A manual value kept over a power-off of 5
minutes or less raises none at the start (the KLN 89 trainer, 2026-12-09); the table's "manual" reads "manual, set since
the power-on".

The line breaks are the trainer's (section 3a) where it read them, else the guide's (4-46, 4-47). The `*` before the
first line is the message page's mark (session 8b).

## 11. The course messages

- **`Adj Nav Crs to XXX°`** (4-10, B-1) while the unit reads the course: the KLN 90B's rule (#434), in Leg mode with a
  DTK, the read course more than 5 degrees off the DTK, at once at a leg change and otherwise after 12 s of GPS time;
  gone on the next calculation once within 5 degrees; once read, back unread more than 12 s later while the course stays
  off. Not while the Self Test page shows (`memory.nav.isSelfTestActive`, the KLN 89's counterpart of the KLN 90B's
  `isSelfTestApproved`). The number follows the live DTK. Computed in the calculation tick (the
  KLN 89's `CourseMessage` or a sibling, the builder's call), the condition answered from a flag.
- **`GPS Course is XXX°`** (B-3) only while the course is not read, and **in Leg mode only** (B-3; section 3b): a
  Direct To, ACTIVATE and a turn of the course in OBS mode post nothing, nor does OBS to Leg on either side, the
  re-orientation onto an FPL 0 leg included. `CourseMessage` arms only for a Direct To in Leg mode; the engine's own
  Direct Tos of the mode changes and of the OBS course arm nothing. Its other rules are session 8b's. An unread one
  keeps the true track and shows it by the variation of the moment (section 10.1).
- **The flashing DTK** (5-12): where the DTK shows (NAV 1 line 3, NAV 4's row 3 DTK choice) it flashes while the read
  course differs from it by more than 10 degrees, as the KLN 90B's `ObsDtkElement.isFlashing`.
- **`OBS Waypoint > 200nm`** (`OBS Waypoint >370 km` with SET 8 in km; B-4) while in OBS mode with the active waypoint
  more than 200 NM away, a lasting message as the KLN 90B's: at once in OBS mode, gone in Leg mode (section 3a). The
  threshold is the guide's.

## 12. Storage

Nothing new is kept over a power cycle: the mode and the course are reset at every power-on (Leg, 4-35), the manual
variation lives in the volatile memory behind the 5-minute rule, and the CDI scale starts at 5 NM. `Storage.test.ts`
needs no case.

## 13. Tests

- **Flight** (the block's "done when"): both mode changes on both sides of a waypoint (Leg to OBS before and after it,
  OBS to Leg on the TO side and on the FROM side with the re-orientation on FPL 0), each with the deviation and the
  outputs; the course read from the indicator shown in the mode field and followed as the indicator turns.
- **Render:** the mode field on the pages of section 8.3 (the walks), the OBS press with and without an active waypoint
  and with the course read, CRSR in OBS mode, the knob on the course, Direct To, cancel and ACTIVATE in OBS mode with
  `D>CRS`, NAV 1's lines in OBS mode, NAV 4's row 3 and map in OBS mode, OBS over the message page, OBS back to
  Leg on FPL 0, the CDI scale field in nm and km, SET 2's Mag Var field, every message of sections
  10.4 and 11 coming and going, the variation after a short and a long power-off, FPL 0's column and NAV 4 through the
  button.
- **Unit:** `KLN89BMagvar` against its state (Auto, manual inside and outside the coverage, the VOR in OBS mode); the
  core's `CdiScale` (moved tests) and the cut's `getMagvarForObs` (the core test of `KLNMagvar` against a `MagvarState`
  of its own, which "Left for later" lists as missing).

## 14. The entries of "Left for later" under session 13

All of them: the mode field as a stop (the NRST menu, SET 6, SET 2, SET 8, OTH 4 and 5, the SUA, FSS and CTR pages,
the Save page, FPL 0 and the numbered plans, NAV 4), `CDI Scale` in the unit of SET 8, SET 2's `Mag Var:` field, the
manual variation and the OBS waypoint in the KLN 89's `MagvarState`, the outputs in OBS mode, the messages of the mode
and the variation with the mapping of `NavMessage`, CRSR on FPL 0 in OBS mode, FPL 0's `OBS` column through the button,
the full FPL 0 in OBS mode, NAV 1's line after OBS back to Leg, NAV 4 in OBS mode. And from "No session: a test": the
core test of `KLNMagvar` against a `MagvarState` of its own.

## 15. Left to the builder

- How `MainPage` hands the mode field to a page's cursor controller, and how the start field skips it.
- How NAV 1 tells a pilot's Direct To from the engine's synthetic one.
- Where `Adj Nav Crs to` is computed.
- Whether `ModeController` keeps a delegating `getMagvarForObs`.
- The tick cost: nothing of this session searches; a measurement is not needed.
