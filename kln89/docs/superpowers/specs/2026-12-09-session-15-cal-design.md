# Session 15 of the KLN 89: the calculator pages CAL 1 to CAL 8

Written on 2026-12-09 on the branch `kln89-session15-cal`, from the brainstorming with the maintainer on 2026-12-09 and
the trainer check of the same day for this session (`docs/kln89-trainer-data/2026-12-09/report-session-15-cal.md`,
summarized in the trainer record's block of that date; its screenshots are in the maintainer's library,
`2026-12-09/session-15-cal/`). Page numbers are pages of the *KLN 89/89B Pilot's Guide*; a file named without a
project (`Wind.ts`) is a file of the KLN 90B. Cells are counted 0 to 22 across the screen, the page area is cells 7 to
22, rows 0 to 3.

## 1. Intent

The CAL page type (the roadmap's block 15): eight pages the pilot uses before and during a flight to plan a trip and to
work out flight values that would otherwise need a chart, a ruler and a flight computer. CAL 1 gives the distance, the
bearing, the time en route and the minimum en route safe altitude between two waypoints (the present position among
them) or along a flight plan; CAL 2 the fuel the trip needs; CAL 3 an alarm and the time since power-on; CAL 4 the
pressure altitude, CAL 5 the density altitude, CAL 6 the true airspeed, CAL 7 the wind from the true airspeed and the
heading against the GPS track and groundspeed; CAL 8 the sunrise and sunset at a waypoint on a date. Values carry from
one page to the next as the guide and the trainer show. Nothing on these pages changes navigation (4-21).

The KLN 90B has most of the arithmetic under other page numbers (its CAL 1 to 7 and TRI 0 to 6), but its trip
planning runs on TAS and wind and its screen is a half page of six lines; the KLN 89 enters the groundspeed directly
on a page of four lines. So the KLN 89 gets pages of its own, on the arithmetic of the core.

## 2. Goals, non-goals, anti-goals

**Goals**

- **CAL 1** (4-21 to 4-23): Wpt and Fpl mode; From and To by ident entry with the approval, or the present position by
  CLR; the bearing, the distance, the ESA and the ETE at an entered groundspeed; the whole of a plan in Fpl mode.
- **CAL 2** (4-23 to 4-25): the same trip with the fuel flow, the reserve and the fuel required.
- **CAL 3** (4-25, 4-26): the time in the system zone, the alarm by time of day or by interval, `Timer Expired`, the
  elapsed time since power-on.
- **CAL 4 to CAL 7** (4-26 to 4-29): pressure altitude, density altitude, TAS and wind, with the values carried
  forward.
- **CAL 8** (4-29, 4-30): sunrise and sunset at a waypoint, a date and a zone of its own.
- **The units of SET 8** on every value with a unit (3-58, ORS 02).
- **What a power cycle keeps** follows the trainer (CLAUDE.md, "The target"; the maintainer, 2026-12-09).
- **Done when** each page computes the examples of the guide's figures (the roadmap's block): tests hold them.

**Non-goals**

- **CAL 7 with a heading input** (4-29: line 2 blank, the heading from the input): the heading input is a constant
  (none) until session 16, which builds it; entered in "Left for later" under session 16.
- **The air data and fuel pages of OTH** (OTH 7 to 12): session 16. The CAL pages never read those sensors (4-21).
- **Take-home mode** (4-22, 4-24 mention it): not planned.
- **The KLN 90B:** untouched, apart from the move of its wind arithmetic (section 6).

**Anti-goals**

- A CAL page that changes navigation, a flight plan, the system's barometer (ALT 1's) or the active waypoint.
- A calculator value that silently differs from the trainer's in the normal range: the rounding and the
  truncation of each shown value follow the trainer's readings (section 3a).
- A text of the KLN 90B's on these pages: every label is the KLN 89's, mixed case (`Wpt`, `Fuel Req`, `Elapsed`).

## 3. Evidence

- **The guide:** 4-21 to 4-30 with figures 4-68 to 4-96; 3-13 and 3-14 (data entry on CAL 1); B-6 (`Timer Expired`
  among the messages).
- **The trainer record:** T4 (calculator values change without ENT), T14 (the CAL 7 heading block wraps), T15 (the CAL
  3 hour wraps, its minutes are one block) of 2026-10-08; ENT doing nothing on CAL 1's GS and CAL 4's Ind (2026-10-11,
  #354); the ETE rounded to the minute on CAL 1 (2026-10-12, #223); the dashes of values too large (2026-10-17, #257),
  the ESA of a trip ending in a higher cell (#181), the CAL 8 zone shifting the times (#166, #390); the relaunch of
  2026-10-23; CAL 1 with the same waypoint twice (2026-10-26); CAL 8's `Never` and its waypoint over a power-on
  (2026-11-26, #487, #543); CAL 1 while flying (2026-11-28).
- **The trainer check of 2026-12-09** (section 3a).
- **The KLN 90B:** `pages/left/Cal1Page.tsx` to `Cal7Page.tsx`, `Tri1Page.tsx`, `Tri5Page.tsx`, `data/Wind.ts`; the
  core's `data/Conversions.ts`, `data/Sun.ts`, `services/MSA.ts`.

### 3a. The trainer check of 2026-12-09

All high unless marked; the report has the shots and the cell maps.

- **CAL 1**, Wpt mode: `>Wpt  Fr>OBK` / `  1° To>GRB` / ` 140nm ESA 3500'` / ` 021kt ETE 6:41`; Fpl mode `>Fpl:  1 OBK`
  / `      To GRB` / the same two rows. Cells: `>` 7, `Wpt` or `Fpl` 8-10 (`:` 11 in Fpl), the plan number 13-14 blank
  padded, `Fr` 13-14, `>` 15, the ident 16-20; the bearing 8-10 blank padded with `°` 11, `To` 13-14, `>` 15 (Wpt only),
  the ident 16-20; the distance 7-10 blank padded, `nm` 11-12, `ESA` 14-16, the value 17-21, `'` 22; the GS 8-10 zero
  padded, `kt` 11-12, `ETE` 14-16, h:mm 18-21. An empty ident is `_____`; dashes `---°`, `----nm`, `-----`, `-:--`.
  The bearing is magnetic; the distance whole NM (`5328nm` seen); the ETE rounded to the nearest minute, one hour digit,
  dashes above 9:59 and at GS 0.
- **CAL 1's cursor:** `Leg`, `Wpt`/`Fpl`, then Fr, To, GS (Wpt) or the plan number, GS (Fpl); CRSR lands on
  `Wpt`/`Fpl`. CLR toggles `Wpt`/`Fpl` at once; the inner knob does nothing there. The plan number 0 to 25 and the GS 000
  to 999 (1 kt a click, default 000) wrap both ways, at once. Fr and To are ident entries with the fill-in and the
  approval page; the approval's ENT moves the cursor to the next field. **CLR on Fr or To puts `P.Pos` in at once; CLR
  on `P.Pos` brings back the ident that was there.** P.Pos follows the aircraft live.
- **Fpl mode:** the first and the last waypoint, the sum of the plan (inferred: a plan of three waypoints was not
  tried), its ESA. **FPL 0 counts the whole plan from its first waypoint,** also with a leg active or a Direct To to a
  waypoint of the plan. No waypoint or one: everything dashed. Two identical points (P.Pos twice, an ident twice):
  `---°`, `   0nm`, the ESA dashed.
- **CAL 1 and CAL 2 share one set:** the `Wpt`/`Fpl` choice, the plan number, Fr, To (P.Pos included) and the GS.
- **CAL 2:** row 1 `021kt To>GRB` (the GS 7-9 zero padded, `kt` 10-11), row 2 `FF:999 Res:000` (`FF:` 7-9, the value
  10-12, `Res:` 14-17, the value 18-20), row 3 `Fuel Req  6672` (`Fuel Req` 7-14, the value right-aligned 17-20). Cursor:
  `Wpt`/`Fpl`, Fr, GS, To, FF, Res (Wpt) or `Wpt`/`Fpl`, the plan number, GS, FF, Res. FF and Res 000 to 999 wrapping.
  **Fuel Req is the ETE in exact hours times FF plus Res, to the nearest unit;** `----` above 9999, at GS 0 and without a
  trip (2026-10-17: an ETE above 9:59 does not dash the fuel).
- **CAL 3:** `Time  UTC  1520` / `Alarm at:  1522` / `      in:  0:02` / `Elapsed    0:39` (`Time` 7-10, the zone
  13-15, the clock 18-21; `Alarm at:` 7-15, hhmm 18-21; `in:` 13-15, h:mm 18-21; `Elapsed` 7-13, h:mm 18-21). Cursor:
  `Leg`, zone, alarm hours (18-19), alarm minutes (20-21), `in` hours (18), `in` minutes (20-21), `Elapsed`. **The zone is
  the system zone** (SET 2 follows). No alarm: `----` and `-:--`. The first click on the alarm hours sets the current
  time plus one hour, on the `in` hours `1:00`; `at` and `in` are one value, at once. `in` 0 to 9 hours, its minutes
  wrap without carry; it counts down by the clock's minute. **At the time:** the message `*Timer Expired` with the
  flashing `M`; `in` shows `0:00` for the rest of that minute, then `-:--`, the alarm time staying. An alarm set to the
  current minute raised nothing (medium). CLR clears no alarm. **`Elapsed` is a stop: CLR resets it to `0:00`;** it steps
  with the clock's minute (medium).
- **CAL 4:** ` PRESSURE ALT` (8-19), `Ind:` 7-10 with the value 14-18 (five cells, zero padded, sign in 14: `-0100`)
  and `ft` 19-20, `Baro:` 7-11 with the value 15-19 and `"` 20 (mB 15-18, `mB` 19-20), `Prs` 7-9 with the value 14-18.
  Ind 100 ft a click, -9900 to 99900, wrapping both ways; Baro 0.01" a click, **its own, not ALT 1's** (range not
  walked); **Prs = Ind + the ISA pressure altitude of the baro, to the nearest 100 ft** (medium-high). Prs no stop.
- **CAL 5 and CAL 6:** ` DENSITY ALT` (8-18), `Prs:` 7-10 with the value 14-18, `Temp:` 7-11 with the sign 16, the
  digits 17-18, `°` 19, `C` 20, `Den` 7-9 with the value 14-18; CAL 6 `CAS:` 7-10 with 16-18 and `kt` 19-20, `Prs:`,
  `Temp:` as CAL 5, `TAS` 7-9 with 16-18. **One Prs and one Temp of their own** for CAL 5 and 6 (both ways), the Prs
  100 ft a click with CAL 4's range, **overwritten by CAL 4's Prs whenever CAL 4 is shown**, an edit not changing CAL 4.
  Temp: the sign cell toggles `0`/`-`, then the magnitude one block 00 to 99 wrapping. **Den is the ISA density altitude
  to the nearest 100 ft** (-11300 shown cut to `-1130`, medium, one reading). CAS 000 to 999 wrapping. **TAS truncated
  to the knot** in the normal range; extremes follow no standard formula (the trainer seems to cap its atmosphere).
- **CAL 7:** `TAS:` 7-10 with 16-18, `Hdg:` 7-10 with 17-19 and `°` 20, `Headwind`/`Tailwind` 7-14 with 16-18, the
  direction 7-9 zero padded with `°` 10 and `True` 11-14, the speed 16-18 zero padded. **CAL 7's TAS is its own,
  overwritten by CAL 6's TAS whenever CAL 6 is shown.** Hdg is magnetic. **`Headwind`/`Tailwind` is the GPS groundspeed
  minus the TAS, not the component along the heading** (medium-high; `Tailwind 000kt` with all zero). The wind is the
  triangle of the true heading and the TAS against the GPS track and groundspeed, live; GS 0 gives the TAS on the nose.
- **CAL 8:** the waypoint 7-11, the date 7-15, the zone 18-20, `SUNRISE` 7-13 and `SUNSET` 7-12 with hhmm 17-20.
  Cursor: waypoint, date, zone. With nothing entered the destination or the active waypoint. **The date is an entry that
  applies at ENT** (day block, month, year digit by digit). **The zone is CAL 8's own.**
- **Units:** `260km`, `ESA 1070m`, the GS in whole kph (`039` with the kph glyph pair), and **the page computes from
  the shown kph** (ETE `6:40` for `6:41`, medium-high); CAL 4's Ind 10 m and the baro 1 mB a click; Prs in metres seems
  computed in feet to 100 ft and converted (low).
- **A relaunch keeps** the CAL 1/2 set (the choice, the plan number, Fr with the ident behind `P.Pos`, To, GS), FF and
  Res, CAL 4's Ind and Baro, the CAL 5/6 Prs and Temp, CAS, CAL 7's TAS and Hdg; it **resets** the page shown within
  CAL (back to CAL 1), the alarm, the elapsed time and CAL 8's waypoint, date and zone.
- **Not seen:** the CAL 4 baro range, a plan of three waypoints, an off-plan Direct To in Fpl mode, the edges 9:59 and
  9999, ENT on the alarm, `Elapsed` above 9:59, `Never`, the pages without a fix, `Leg` on CAL 2, 5, 6 and 7.

## 4. The decisions of the maintainer

- **Eight page classes of the KLN 89's own** (approach A, section 5), with the KLN 90B's wind arithmetic moved to the
  core first.
- **#580 is fixed in this session** (section 6), and **SET 9 follows the trainer over a power cycle** (section 16a), each
  after its own evidence; both 2026-12-09.
- **What the trainer keeps over a relaunch, the unit keeps** in its non-volatile memory (2026-12-09; now in CLAUDE.md,
  "The target"): kept values are user settings, reset ones volatile memory.

## 5. Approaches considered

- **A, chosen: eight page classes of the KLN 89's own** in `kln89/src/pages/` (`Cal1Page` to `Cal8Page`), in the KLN
  90B's style: the fields from the KLN 89's controls, CAL 1 and CAL 2 over one trip calculation in `data/`, the alarm
  and the elapsed time a calculation tickable, the arithmetic from the core.
- **B: copy the KLN 90B's CAL and TRI pages and adapt them.** Rejected: other page numbers, a six-line half page, trip
  planning by TAS and wind where the KLN 89 enters the groundspeed; little but the arithmetic would survive.
- **C: a table-driven calculator page** (one class, a table of fields and formulas per page). Rejected: against the
  rule that the KLN 89 follows the KLN 90B's structure, and eight small pages do not pay for a framework.

## 6. The move

**`data/Wind.ts` moves to `klncore/src/data/Wind.ts`** with its test (`kln90b/test/unit/data/Wind.test.ts` to the
core's unit stage), a commit of its own that changes no behavior; the KLN 90B's imports follow (`Cal3Page`,
`Oth9Page`, `Tri1Page`, `Tri3Page`, `Tri5Page`). Its comments name their guide (`KLN 90B 5-2`). Nothing else moves:
`Conversions.ts`, `Sun.ts` and `MSA.ts` are in the core already.

**#580 (`fixes #580`, a commit of its own before the KLN 89's code): the core's `pressureAlt2DensityAlt` becomes the ISA
density altitude**, the standard atmosphere's density ratio from the pressure altitude and the temperature, in place of
the linear approximation that the trainer's readings rule out (5000 ft at +99 °C: the trainer `14300`, the ISA formula
14276, the approximation 16138). It fits every reading: the KLN 89 guide's figures 4-87 and 4-88 (5500 ft at 10 °C:
6190, shown `06200`; at 6 °C: 5724, `05700`), the trainer's five (section 3a), and still the KLN 90B guide's CAL 1
figures (5-10: 9912, 9299, 9176 and 9291 to the 100 ft shown). The maintainer had it fixed in this session
(2026-12-09). It changes the released KLN 90B's CAL 1 and OTH 10, the function's only users there; the core's
characterization test of the approximation (5000 ft at 25 °C, 7360.9) becomes a test of the ISA value (7262) with the
trainer's readings, and the KLN 90B's tests of CAL 1 and OTH 10 keep their assertions where the figures decide.

**A second addition:** the TAS from the Mach number and a temperature taken as the static one (section 10), a parameter
of the core's `mach2Tas` (its recovery factor, today fixed at 1 inside it: 1 by default, so that the KLN 90B is
unchanged, and the KLN 89 passes 0).

## 7. The page type and the frame

- The CAL slots of `PageTrees.ts` (now `range(1, 8, 15)`, placeholders) become the eight classes. Every page has the page
  bar and its page id (`CAL 1` ... `CAL 8`) in status row 3 with the cursor off, as the other page types.
- **The mode field `Leg` is a stop on every CAL page** (session 13's rule; seen on CAL 1, 3, 4 and 8, a call for 2, 5, 6
  and 7). CRSR lands on the first own field. ENT does nothing on a field the knob changes (#354); CLR does what each page
  says below and nothing elsewhere.
- **The page shown within CAL starts at CAL 1 after a power-on** (the trainer): the page tree's memory of the page per
  type is volatile already; a test holds it for CAL.
- Every CAL page is available in every configuration of the approval (`VFR` too).

## 8. CAL 1 and CAL 2: the trip

### 8.1 The shared set

One set, the **trip**, shared by both pages: `mode` (Wpt or Fpl), `plan` (0 to 25), `from` and `to` (each a waypoint, or
the present position with the waypoint that was there kept behind it, or empty), `gs`. CAL 2 adds `fuelFlow` and
`reserve` (000 to 999 each). All are kept over a power cycle (section 14).

### 8.2 The values

- **Wpt mode:** the points are the two waypoints, `P.Pos` being the receiver's position while it has a fix. **Without a
  fix only a trip with `P.Pos` in it is dashed** (the guide's note under the `P.Pos` choice, 4-22 and 4-24): a trip
  between two waypoints and a plan in Fpl mode compute without a fix, because the pages serve planning on the ground
  (4-21; a call: the trainer simulates no satellites). An empty field dashes everything.
  - **Bearing:** the initial true bearing from From to To, shown magnetic by the unit's variation at the From point
    (`props.magvar`'s model or the pilot's manual value; a VOR's published variation is not used here, a call: the
    bearing is a course, not a radial). Two identical points: `---°`. Three cells blank padded, `°` in 11; never `360`.
  - **Distance:** the distance the waypoint pages use (the same function, so that CAL 1 agrees with the waypoint page),
    whole NM to the nearest, four cells blank padded; `----` from 10000 on (a call; 10000 was not reachable in the
    trainer's database). Two identical points: `   0`.
  - **ESA:** the core's `getMSAFromTo(from, to)`; dashes for two identical points (2026-10-26; the page decides this,
    since the core returns the point's MSA for two equal points), outside the grid and until the grid has loaded.
- **Fpl mode:** the plan's waypoints in order, the first and the last shown (`-----` for a missing one); the distance is
  the sum of its legs (a leg of zero length adds nothing), the ESA the core's `getMSAForRoute`, no bearing. **FPL 0 is
  taken whole, from its first waypoint,** whatever is active and also during a Direct To; an off-plan Direct To does not
  change it either (a call). A plan of fewer than two waypoints dashes the distance, the ESA, the ETE and the fuel.
- **ETE:** distance over the GS in hours, rounded to the nearest minute, `h:mm` with one hour digit; `-:--` above 9:59
  (after the rounding), at GS 0 and without a distance. Two identical points at a GS above 0: `0:00`.
- **Fuel Req** (CAL 2): the distance over the GS in exact hours times FF plus Res, to the nearest whole unit; `----` above
  9999, at GS 0 and without a distance. An ETE above 9:59 does not dash it.
- **The GS a value is computed from is the shown one:** in kph the shown whole kph converted back (section 13).
- **Live:** the values follow P.Pos, an edit of the plan, a moved user waypoint and the fix. They are computed again at
  once when an input of the page changes and once a second while CAL 1 or CAL 2 shows; the ESA of a plan of 35 legs is
  about 0.2 ms (session 14's benchmark of ALT 1's ESA), well under the bar even at ten times slower.

### 8.3 The fields

- **`Wpt`/`Fpl`** (8-10): CLR toggles it at once; the knobs do nothing on it (the outer knob moves the cursor). A field of
  its own or an option of an existing select: the builder's choice.
- **Fr and To** (16-20): the KLN 89's `WaypointEditor` over all types, with the fill-in, the approval page and the
  Duplicate Waypoint page, as SET 1's ident; the approval's ENT moves the cursor to the next field (Fr to To, To to the
  GS). **CLR with no entry open** puts `P.Pos` in, keeping the waypoint behind it, and on `P.Pos` brings that waypoint
  back (an empty field behind `P.Pos` gives the empty field). During an entry CLR does what it does on every ident entry
  (the old value back). An ident no waypoint has: the creation of a user waypoint, as on SET 1 (4-30's note applies to
  every waypoint entry; a call, not seen). An empty field shows `_____` (U+005F, in the font).
- **The plan number** (13-14): 0 to 25, wrapping, blank padded; in Wpt mode it is no stop and not shown.
- **GS** (CAL 1 8-10, CAL 2 7-9), **FF** and **Res**: `StepField`s, 000 to 999 wrapping, zero padded, at once.
- **A waypoint that goes away** (a user waypoint deleted on OTH 4): the field turns empty, the waypoint behind `P.Pos`
  too (the trainer's CAL 8 of 2026-11-26, taken for CAL 1; a call). A user waypoint moved: the trip follows its new
  position.

## 9. CAL 3: the alarm and the elapsed time

- **Row 0:** `Time`, the system zone as SET 2's `ZoneSelect` (the zone of NAV 3 and SET 2), the clock in hhmm, the minutes
  truncated, as NAV 3.
- **The alarm** is volatile state: a minute of the day (kept in UTC, shown in the system zone) and whether it is armed.
  - **`at` hours and minutes** (18-19, 20-21) and **`in` hours and minutes** (18, 20-21) are four `StepField`-like fields
    over that one value, at once, no ENT. The hours of `at` step it by an hour, wrapping over the day; its minutes by a
    minute, wrapping 00 to 59 within the hour (T15: one block). The hours of `in` step the interval by an hour, 0 to 9
    wrapping; its minutes by a minute, 00 to 59 wrapping without carry. A click on `in` sets the alarm to now plus the
    new interval.
  - **With no alarm** a first click starts from the current minute: the `at` hours give now plus or minus an hour, the
    `in` hours `1:00` or `9:00`, the minutes plus or minus a minute.
  - **Armed** after a click unless the alarm is now the current minute (an alarm at the current minute raises nothing,
    medium).
  - **`in`** while armed: the alarm minute less the current minute, modulo a day, `h:mm`; above 9:59 (possible only by
    `at`) `-:--`, the alarm still armed (a call). Not armed: `0:00` during the alarm's own minute, else `-:--`. **`at`:**
    the alarm time, or `----` with none. `in` counts down by the clock's minute.
  - **The expiry:** a calculation tickable (`data/CalAlarm.ts` or a name the builder chooses) finds the armed alarm's
    minute reached, disarms it and posts the one-time message `Timer Expired` (the message page adds the `*`). No tone:
    the guide names only the message (4-26), and the trainer's sound could not be heard (a call). It runs while the unit
    is powered, whatever page shows. A clock that jumps over the alarm's minute (SET 2's time, a first fix) does not
    fire it (a call: the minute must be reached).
  - CLR and ENT do nothing on the alarm fields. A power-on clears the alarm.
- **`Elapsed`:** the minutes counted since the power-on, one for each change of the clock's minute seen by the
  calculation tick (the trainer: it steps with the clock's minute, medium), so that a jump of the clock counts as one
  minute. `h:mm` right-aligned in 18-21, from 10:00 on into cell 17, dashes from 100 hours (a call: not seen above
  9:59). **A stop:** CLR resets the count to 0; the knobs do nothing on it. A power-on starts it at 0.

## 10. CAL 4, CAL 5 and CAL 6: altitude and airspeed

- **CAL 4:** `Ind` a `StepField` of five cells, 100 ft a click, -9900 to 99900, wrapping both ways, zero padded with the
  sign in its first cell (`-0100`); `Baro` CAL 4's own barometer, stepped by `stepBaro` of `data/UnitFormat.ts` as ALT 1's
  (0.01" or 1 mB/hP, 22.00" to 32.99" wrapping, a call: the trainer's range was not walked); `Prs` the core's
  `indicatedAlt2PressureAlt`, rounded to the nearest 100 ft. **While CAL 4 shows, its Prs is written into the Prs of CAL
  5 and 6** (the trainer: whenever CAL 4 is shown, also passed through with the inner knob).
- **CAL 5:** `Prs` the shared Prs of CAL 5 and 6, a `StepField` with CAL 4's step and range; `Temp` two fields, the sign
  cell (`0` or `-`, toggled by the inner knob either way) and the magnitude block 00 to 99 wrapping; `Den` the ISA density
  altitude (section 6) rounded to the nearest 100 ft, five cells, zero padded, the sign in the first cell; a value that
  needs six characters is cut to its first five (`-1130` for -11300; the trainer, medium, one reading).
- **CAL 6:** `CAS` 000 to 999 wrapping; `Prs` and `Temp` the same values as CAL 5; `TAS` the core's `cas2Mach`, times the
  speed of sound at the entered temperature **taken as it is, without the KLN 90B's correction from total to static
  temperature** (the core's `mach2Tas` applies a recovery factor of 1), truncated to the whole knot. Only this fits both
  the guide and the trainer: figures 4-89 and 4-90 (130 kt, 5500 ft, 6 °C and 13 °C) give 141.44 and 143.21, shown `141`
  and `143`, where the corrected formula gives 140.78 and 142.54; the trainer's three readings (107, 124, 104) fit both.
  The guide asks for the total air temperature here (4-28) but its own figures compute without the correction; the
  figures and the trainer win. `---` above 999 and where no Mach number results (2026-10-17). Outside the normal range
  the trainer follows no standard formula (999 kt at 29500 ft shown `999`, the formula 1388); the unit keeps the formula
  and dashes (a call). **While CAL 6 shows, its TAS is written into CAL 7's TAS** (not when dashed, a call).
- **A temperature of `-00`:** the sign and the magnitude are kept apart, so that the pilot can set the sign first (a call:
  the trainer showed `0` and `-` on the sign cell; a stored -0 is not to be relied on).

## 11. CAL 7: the wind

- `TAS` CAL 7's own value, a `StepField` 000 to 999 wrapping; `Hdg` a `StepField` of the magnetic heading, 000 to 359,
  one block wrapping (T14).
- **The wind:** the moved core functions `calculateWindspeed` and `calculateWindDirection` with the true heading (the
  entered magnetic heading by `props.magvar` at the present position), the TAS, the GPS groundspeed and the GPS true
  track. The direction true, three digits zero padded, `°` and `True`; the speed three digits zero padded. Live, once a
  second while shown. Without a fix: the direction and the speed dashed (a call; not observable in the trainer).
- **`Headwind` / `Tailwind`:** the GPS groundspeed minus the TAS: `Tailwind` and the difference when the groundspeed is
  at least the TAS, `Headwind` and the TAS less the groundspeed otherwise (the trainer, medium-high; the guide's word
  "component" is read as this, since the trainer wins). Without a fix: `Headwind` and dashes (a call).

## 12. CAL 8: sunrise and sunset

The KLN 90B's `Cal7Page` rules, which came from the KLN 89 trainer: the waypoint the pilot entered, else the
destination (`getDestination()`: the last waypoint of FPL 0, or a Direct To off the plan); an entered waypoint that is
deleted leaves the field empty and both times `Never` (#543); the date a calendar date that a zone change does not
move (#390), the times for that date in the zone shown (#166). The waypoint a `WaypointEditor` with the approval (then
the cursor to the date); the date the KLN 89's `DateEditor`, applied at ENT (then the cursor to the zone); the zone a
select over the unit's zone list that is CAL 8's own and starts at the system zone. `Never` where the sun does not rise
or set that day and without a waypoint. All three are volatile: a power-on brings back the destination, today and the
system zone (the trainer). The date's default is today in the zone shown at the first view after the power-on.

## 13. Units

Every value with a unit follows SET 8 through `props.unitFormat`, from the day it is written:

- **Distance** `nm` or `km` (whole, to the nearest); **ESA** feet or metres with ALT 1's metric rule; **GS, CAS, TAS,
  the wind speed and the head- or tailwind** `kt` or kph (the kph glyph pair). **A speed field in kph** shows the stored
  speed converted to the nearest whole kph and steps that whole kph, storing its knots; **every computation uses the
  shown value** (the trainer's `6:40` for `6:41`), so a value shown is the value used.
- **CAL 4 and CAL 5 in metres:** Ind and Prs step 10 m, stored as the feet of the shown metres (SET 9's pattern); the
  range is the feet range on the 10 m grid. Prs and Den are computed in feet, rounded to 100 ft and then converted to the
  nearest 10 m (the trainer's reading, low).
- **The barometer** in inches, mB or hP, by `stepBaro`.
- **Temperature** is always °C (4-27; SET 8 has no temperature unit). **Fuel** has no unit (4-23).

## 14. Storage and the power-on

Kept over a power cycle, user settings of `KLN89BUserSettings` with the `KLN89.` prefix (names the builder's, `cal...`):

| Value | Setting |
|---|---|
| CAL 1/2: Wpt or Fpl, plan number, GS | three settings |
| CAL 1/2: From, To | the waypoint's V2 ICAO (the core's `SavedWaypoint`) and whether `P.Pos` covers it, each |
| CAL 2: FF, Res | two settings |
| CAL 4: Ind, Baro | two settings (Baro in inches) |
| CAL 5/6: Prs, the temperature's sign and magnitude, CAS | settings |
| CAL 7: TAS, Hdg | two settings (Hdg magnetic) |

Volatile, reset at every power-on: the page shown within CAL, the alarm, the elapsed count, CAL 8's waypoint, date and
zone, and the trip's waypoints as facilities (loaded from their settings in the background at every power-on, as the
last waypoints of the waypoint pages are; until loaded a field shows `_____`, a call). A saved waypoint that the boot
cannot find leaves its field empty, with no message. `test/render/Storage.test.ts` gains the new keys.

## 15. Tests

At the cheapest stage that can see each behavior:

- **Unit:** the core's density altitude against the trainer's and the guide's figures (5500 ft at 10 °C gives 6200,
  at 6 °C 5700, figures 4-87 and 4-88); the moved wind test in the core; the trip arithmetic (ETE rounding, the fuel in
  exact hours, the dashes at the edges 9:59, 9999 and 10000 NM); the alarm's arithmetic (the first click, the wraps, the
  armed rule, the expiry once); the elapsed count over a jump of the clock.
- **Render:** every page's layout cell by cell from the trainer's maps (section 3a), in both modes where there are two,
  in imperial and in metric; the cursor order and CRSR's first stop; CLR's toggles (`Wpt`/`Fpl`, `P.Pos` and back);
  the sharing of the trip between CAL 1 and CAL 2; the carry from CAL 4 to CAL 5 and 6 and from CAL 6 to CAL 7, and that
  an edit does not go back; `Timer Expired` on the message page and the `M`; what a power cycle keeps and resets
  (`powerCycleToFrame`); the guide's figures as examples (CAL 4: Ind 5000 and 30.03" give 4900, 29.74" give 5200; CAL 6:
  130 kt, 5500 ft, 6 °C give 141, 13 °C 143; the others where a figure's inputs are complete).
- **Flight:** CAL 1 with `P.Pos` and CAL 7's wind follow the aircraft over a minute of flight with a known wind.
- Every behavior is tested with an input other than its default (the roadmap's lesson of session 2): a zone other than
  UTC on CAL 3 and CAL 8, a unit other than the default, a plan other than FPL 0.

## 16. Entries of "Left for later" under session 15

None stood there. This session adds under session 16: CAL 7's line 2 blank and the heading from the heading input
(4-29). The design's calls go to "No source: the calls of session 15".

## 16a. SET 9 and the other kept settings

The first check saw SET 9's `Alert` come back OFF at its relaunches, after a metric excursion that had spoiled the
trainer's saved data (the same check read `*User Data Lost` once). The maintainer had SET 9 checked and fixed in this
session (2026-12-09). **The second check** (`docs/kln89-trainer-data/2026-12-09/report-session-15-set9.md`) relaunched
three times with the units untouched: **`Alert` (ON and OFF), `Warn` and `Volume` were all kept** (high; one `Warn`
came back a step higher once, low). So the KLN 89 keeps the three, as since session 14, and **nothing changes**; the
first check's OFF is taken as the spoiled data.

The same check found every other SET value it changed kept over a relaunch, all as the KLN 89 already keeps them:
SET 2's zone, SET 4, SET 5, SET 6, and NAV 4's range, orientation, layers and row 3. SET 2's manual variation was kept
too; the guide's rule of 5 minutes off still decides there (CLAUDE.md, "The target"). SET 7's alert and buffer, SET 10's
alert voltage and SET 11's minimum brightness were kept as well: notes for sessions 16 and 17, which build those pages
("Left for later").

**One difference, fixed in this session** (the maintainer: fix what the check finds): with the manual variation kept
over a power cycle, **the trainer raises no variation message at the start** (no `M`, MSG ` No Message`, also when the
message was unread at the close; high), while a manual value set in a running session raises it at once. The KLN 89
computes `Nav Data Referenced To` / `User-Defined Mag Var` and `Nav Data Referenced` / `To True North` as lasting
messages from the manual mode alone (`data/ModeMessages.ts`, session 13), so a power-on within 5 minutes lights the
`M` the trainer does not. The fix: **the two messages of the manual value hold only once the pilot has set a manual
value since the power-on** (CLR from Auto, or a value applied at ENT on SET 2), a volatile flag that a power-on clears;
with it set they behave as now (gone at Auto, the one replaced by the other at 0). `Mag Var for Published` / `VOR Being
Used` and `Magnetic Var Invalid` are not concerned: the first needs OBS mode, which a power-on leaves, the second is
Auto's. A render test holds both: no `M` after a short power cycle with a manual value, the message at once after a
manual value set. A commit of its own, with the design of session 13 corrected, dated.

## 17. Questions for the maintainer that the session found

- **SET 9's `Alert` came back OFF at the relaunches of the first check** (2026-12-09). Section 16a: a second check did
  not reproduce it, so nothing changes.
- **The KLN 90B's density altitude** (its CAL 1) uses the linear approximation; at normal temperatures it differs from
  the ISA value by about 100 ft (5000 ft at 25 °C: 7360 against 7262). Filed as **#580** (`bug`, `KLN 90B`) by the root
  rule. The maintainer had it fixed in this session (section 6).

## 18. Left to the builder

- The names of the files, classes and settings; whether the trip, the alarm and the elapsed count are one class or
  several; where the trip's values are computed (in the page or a calculation tickable), within section 8.2's rule.
- The control for `Wpt`/`Fpl` and for `Elapsed` (a CLR-only field), and how `WaypointEditor` hands CLR on its closed
  field to the page.
- How the trip's facilities are restored at the power-on (the pattern of `data/LastWaypoints.ts`).
