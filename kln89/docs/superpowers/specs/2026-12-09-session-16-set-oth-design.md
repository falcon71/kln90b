# Session 16 of the KLN 89: the remaining SET and OTH pages, the fuel and air data pages, the heading input

Written on 2026-12-09 on the branch `kln89-session-16`, from the brainstorming with the maintainer on 2026-12-09, the
dimming prototype the maintainer tuned in the sim that day (the Black Square Turbine Duke, through the Coherent GT
debugger), and the trainer check of the same day for this session
(`docs/kln89-trainer-data/2026-12-09/report-session-16-oth.md`, summarized in the trainer record's block of that date;
its screenshots are in the maintainer's library, `2026-12-09/session-16-oth/`). Page numbers are pages of the *KLN
89/89B Pilot's Guide*; IM is the *KLN 89/89B Installation Manual* 006-10522-0003; a file named without a project
(`Sensors.ts`) is a file of the KLN 90B. Cells are counted 0 to 22 across the screen, the page area is cells 7 to 22,
rows 0 to 3.

## 1. Intent

The roadmap's block 16: every SET and OTH page that no earlier session built, so that every page number of SET and
OTH shows its page in each configuration of the interfaces. That is:

- **SET 3**, the data base update from a PC, which a sim cannot offer: the unit shows its pages as far as the
  data loader, which never answers.
- **SET 10**, the bus voltage monitor, with the message of a low voltage.
- **SET 11**, the minimum brightness, and with it the brightness of the display, which follows a photocell.
- **OTH 6**, the software status.
- **The fuel pages** OTH 7 to 10 and the **Fuel on Board page** of the start-up, with a fuel management computer.
- **The air data pages** OTH 11 and 12 (OTH 7 and 8 without fuel pages), with an air data computer.
- **The heading input** and what it brings: the wind on the air data page, the heading-up orientation of NAV 4, CAL 7's
  heading from the input.
- **The `panel.xml` keys** of the fuel computer, the air data computer, the heading input and the bus monitor.

The maintainer's creative input settled what a sim has no counterpart for (SET 3's end, SET 10's voltage, SET 11's
photocell, OTH 6's numbers); for the rest the guide and the trainer decide (the maintainer, 2026-12-09).

## 2. Goals, non-goals, anti-goals

**Goals**

- Every page above, with its cursor, its entries and its units of SET 8, by the guide and the trainer.
- The fuel computer of the KLN 90B in the core, so that both units read the same fuel data by the same rules.
- What a power cycle keeps follows the trainer: the bus alert's switch, the minimum brightness, the fuel on board and
  the reserve (CLAUDE.md, "The target").
- The entries of "Left for later" under session 16 done (section 15).

**Non-goals**

- **A data base update.** Nothing is erased or loaded; SET 3 ends at `Data Loader Not Ready` (the maintainer).
- **The failure system:** the receiver line of OTH 6 is a constant; it is dashed (not blanked, as the trainer shows)
  once the failure system can fail the receiver, after the first release. The RS-232 input never fails until then.
- **The MNT pages** of the installer (IM 2-62 to 2-64): the configuration is `panel.xml`.
- **The KLN 90B's behavior:** untouched. Its fuel computer moves to the core without a change of behavior (section 4).
- **Dimming in aircraft without `AMBIENT LIGHT SENSOR`:** an aircraft of MSFS 2020 does not expose it; the display
  stays at full brightness there (the maintainer, 2026-12-09).

**Anti-goals**

- A text of the KLN 90B's on these pages: every label is the KLN 89's, from the trainer where it shows it, else from
  the guide.
- A fuel or air data value the trainer could not show filled with a guess that looks like data: where the
  trainer showed only dashes, the format comes from the guide's figures and is marked as a call.
- A display that is transparent anywhere: the pop-out window shows what is behind a non-opaque instrument, so the
  dimming never touches the opaque black root (the maintainer's check in the sim, 2026-12-09).

## 3. Evidence and decisions

- **The guide:** 2-5 to 2-8 (SET 3), 3-7 (the Fuel on Board page), 3-9 (SET 11 and the photocell), 3-43 (NAV 4's
  heading up), 3-66 (OTH 6), 3-67 and 3-68 (SET 10), 4-29 (CAL 7 with a heading input), 4-41 to 4-46 (the fuel and air
  data pages), appendix B (`Low Bus Voltage`).
- **The IM:** 1-6 and 1-7 (the data base classes and regions of OTH 6's DB number), 2-62 to 2-64 (the configuration:
  fuel system yes/no, its own indicator for the fuel on board, the full fuel quantity of four digits, air data yes/no,
  the bus monitor's alert voltage 0 to 33 V, default 10.0, and delay 0 to 99 s, default 15), 2-68 (the heading comes
  over RS-232 only, and heading up can be chosen only while a heading is valid), A-1 to A-8 (the RS-232 formats).
- **The trainer** (2026-12-09, session 15 and session 16 checks): the OTH pages 1 to 12 with both computers configured,
  wrapping 12 to 1; OTH 7 of two screens with the id `OTH+7` on both; every label, cell and dash layout of OTH 7 to 12
  (its fuel flow and air data never came, so only dashes were read); the fuel on board and the reserve entered as a
  whole value 0 to 9999, wrapping, at once, CLR and ENT doing nothing; the reserve one value on OTH 7 and OTH 8; the Fuel
  on Board page with the kept value, its cursor and `Full?`; the fuel on board and the reserve kept over a relaunch;
  SET 10's alert toggling `OFF` and `10.0V`, the delay shown only when on, and kept over a relaunch; SET 11 0 to 9 without
  wrapping, at once, `4 Default`, kept; SET 3's page and its `In progress...` after ENT (below).
- **The maintainer's decisions (2026-12-09):**
  - **SET 3** follows the guide's pages to `Data Loader Not Ready`, as the KLN 90B's SET 0 does, with the guide's key
    `E507FB92` hard-coded (a real key is not compromised by it). The trainer shows its own key and, after ENT, a
    flashing `In progress...` that never ends and takes no key: the trainer has no data loader and no approval screen.
    The guide's sequence is built; the trainer's layout of the start page is followed (section 6).
  - **SET 10** reads the voltage from a SimVar the aircraft names, `ELECTRICAL MAIN BUS VOLTAGE` by default (28.5 V in
    the Duke, where `ELECTRICAL AVIONICS BUS VOLTAGE` read 0), with the alert voltage and the delay as keys. The alert
    voltage's default is the IM's and the trainer's 10.0 V, not the 20.0 V of the guide's figure.
  - **SET 11's photocell** is `AMBIENT LIGHT SENSOR`, with the curve tuned in the sim (section 8).
  - **OTH 6** has the guide's long format (Rev 4, figure 3-196), not the trainer's short one: the host line is the
    package version, the receiver line `01621-0001`, the DB line `23-088` and the AIRAC cycle (section 9).
  - **Everything else** follows the guide and the trainer.
- **The KLN 90B's keys** name the KLN 89's, without the ARINC 429 choices, which the KLN 89 does not have (agreed in
  the brainstorming).

## 4. Approaches

1. **Move the KLN 90B's `FuelComputer` to the core, and build the KLN 89's pages on it. Chosen.** The fuel computer
   reads the same SimVars by the same RS-232 formats in both units (the KLN 90B IM A-10 to A-13, the KLN 89 IM A-1 to
   A-8), and counts an entered fuel on board down by the fuel used (#530), which holds for the KLN 89's Shadin without a
   fuel flow indicator as well. By the root CLAUDE.md it goes to the core. The air data (`Airdata`), the heading
   (`IndicatorInputs`) and the wind arithmetic (`Wind.ts`) are in the core already, so their pages are display.
2. *Copy `FuelComputer` into `kln89`.* Rejected: it would duplicate logic that is the same in both units, and #530's
   countdown would have to be fixed twice.
3. *Split the session (16a, 16b).* Not taken: the maintainer kept the block whole (2026-12-09).

The order of the build: the cut and the move of the fuel computer, the configuration keys, SET 3, SET 10, SET 11 with
the brightness, OTH 6, the fuel pages and the Fuel on Board page, the air data pages, the heading input's pages.

## 5. The fuel computer in the core

**The cut (a commit in `kln90b` that changes no behavior):** `FuelComputer` (now in `Sensors.ts`) imports the KLN 90B's
plane settings (its option object and the enums `FuelUnit`, `FuelType`), its `Interconnect` and its user settings.

- The enums `FuelUnit` and `FuelType` move to the core (`klncore/src/inputs/FuelSettings.ts` or beside the class), and
  `KLN90BPlaneSettings.ts` imports them from there.
- The core declares the plane settings it reads as a type, `FuelComputerSettings`: `input.fuelComputer` with
  `isInterfaced`, `unit`, `type`, `fobTransmitted`, `fuelUsedTransmitted`. The KLN 90B's settings satisfy it.
- The port: the core's `AircraftInputPorts` (`rs232In`), which the KLN 90B's `Interconnect` implements.
- The user settings `fuelOnBoard` and `fuelUsedSample` join `CoreUserSettingsTypes`.
- **The limit of an entered fuel on board** is the unit's, passed in as an option: 99999 on the KLN 90B (5-40 of its
  guide, #531), 9999 on the KLN 89 (the trainer). An option that names the limit, not the unit (root CLAUDE.md).

**The move (a commit of its own):** `FuelComputer` with its tests to `klncore/src/inputs/FuelComputer.ts`; the KLN 90B's
tests of it pass unchanged. Its comments cite both IMs where both describe a value (klncore/CLAUDE.md).

**The KLN 89** builds it in `KLN89BCore` with its settings, its `Interconnect` and `maxFob: 9999`, ticks it in the
calculation tick after `Airdata` (in `InputsTick` or right after it, as the KLN 90B's `SensorsIn` does), resets it on
the power event as the KLN 90B does, and puts it into `PageProps` as `fuelComputer`.

## 6. SET 3: the data base update

Three screens in the page area, on one page (`Set3Page`, slot SET 3), as the KLN 90B's `Set0Page` steps through its
own; the mode field's stop is kept.

1. **The start** (the trainer's layout, the guide's key): ` Update DB on` (cells 8 to 19), ` ground only` (8 to 18),
   `Key   E507FB92` (`Key` 7 to 9, the key 13 to 20), `Update pub DB?` (7 to 20). CRSR puts the cursor on `Update pub
   DB?`, a prompt (`Button`) that flashes as prompts do (2-7, figure 2-3; the trainer marks nothing there, which is
   taken as the trainer's defect). The outer knob counter-clockwise reaches `Leg`.
2. **ENT on `Update pub DB?`:** `Estimated load` / `time:       5 min` / (blank) / ` Approve?` (figure 2-4), the cursor
   on `Approve?`, a prompt. The exact cells are the builder's from the figure.
3. **ENT on `Approve?`:** `Data Loader` / `Not Ready` (2-8: the message of a loader that is not connected), centered in
   rows 1 and 2 (a call: the guide gives the words, not the place). The cursor goes off, and nothing is erased:
   navigation goes on, because the load never starts. It stays until CLR or until the page is left.
- **CLR** steps back one screen at a time (2-7, the note to step 6: repeated CLR returns to the start), and on the start
  with the cursor on turns it off, as the KLN 90B's `Set0Page`. Leaving the page by the knobs with the cursor off ends
  the update; the page comes back at its start.
- **No ground check:** the loader never connects, so the unit never stops navigating (a call, as the KLN 90B).

## 7. SET 10 and the bus monitor

**The keys** (section 13): `Input.BusVoltageSimVar` (default `ELECTRICAL MAIN BUS VOLTAGE`, read in volts; a trailing
`:<index>` is the SimVar's index), `Input.BusVoltageAlert` (volts, 0 to 33, default 10.0) and `Input.BusVoltageAlertDelay`
(seconds, 0 to 99, default 15). Real unit: the voltage on P892-19, the aircraft power pin (IM 1-1, 2-7), and the two
values of the configuration module's MNT 4 page (IM 2-64).

**The monitor** (`data/BusMonitor.ts`, a calculation tickable): reads the voltage once per calculation tick through the
`power` port of `Interconnect`, keeps the last reading for SET 10, and tracks how long it has been below the alert
voltage. **The message** `Low Bus Voltage` / `Check Charging System` (3-67, B-3) is a lasting message: listed while the
alert is on and the voltage has been below the alert voltage for longer than the delay, and gone when the voltage
recovers (a call: the guide says when it appears, not when it goes; a lasting message fits a condition that holds). Its
`isConditionValid()` answers from a flag the tick sets (CLAUDE.md, Conventions). The power loss itself is still
`Input.ElectricitySimVar`'s; the two keys are independent.

**The page** (`Set10Page`, figures 3-198 and 3-199; the cells from the trainer's readings, `report-session-15-set9.md`
and `report-session-16-oth.md`): ` BUS MONITOR`, `Bus Volt   28.0V` (the voltage to a tenth, the last reading),
`Alert Volt OFF`, and with the alert on `Alert Volt 10.0V` and `Alert Delay 15S` in row 3. The cursor's one field is
the alert's value: the inner knob toggles `OFF` and the configured voltage at once (the trainer), CRSR lands on it.
**A voltage of 0 or less is invalid and shows dashes** (the maintainer, 2026-12-09: the unit would be off at 0 V, so a
0 can only be a SimVar the aircraft does not drive), and so does one above 99.9 V. An invalid reading is no reading for
the monitor either: it neither starts nor keeps the alert's delay running, so a SimVar that reads 0 (the Duke's avionics
bus) raises no `Low Bus Voltage` (a call that follows from the maintainer's).

**Kept:** `busAlertEnabled` (false by default, as the trainer was found), a user setting (the trainer, 2026-12-09).

## 8. SET 11 and the brightness

**The page** (`Set11Page`, figures 3-25 and 3-26): `MIN DISPLAY` / `BRIGHTNESS ADJ` / (blank) / the value in cell 13,
`4 Default` when it is 4 (the trainer). CRSR lands on the value; the inner knob steps it 0 to 9 without wrapping, at
once (the trainer). Kept: `minBrightness`, 4 by default (the trainer).

**The brightness** (`services/BrightnessManager.ts` or `data/`, the KLN 89's own class: the KLN 90B's has a knob and a
CRT's warm-up, which the plasma display and its photocell do not have). The values were tuned in the sim by the
maintainer on 2026-12-09 and are the design:

- The photocell is the sim's `AMBIENT LIGHT SENSOR` (read as a number). Real unit: the photocell in the upper left of
  the bezel (3-9), inside the unit, so no port of `Interconnect`: a fictional read of the sim, marked so.
- The sensor value is taken on a log scale, smoothed with a time constant of 2 s, and turned into a fraction: 0 at a
  value of 1 or less, 1 at 2000 or more, linear in the logarithm between.
- The minimum opacity of SET 11's step `n` is `0.35 * (1 / 0.35) ^ ((n - 1) / 8)`: step 1 0.35, step 4 0.52, step 9
  1.0, step 0 about 0.32 (the maintainer: the night look of 0.35 is step 1, step 9 is full brightness).
- The opacity is `minimum * (1 / minimum) ^ fraction`, from the step's minimum at night to 1 by day.
- **It is set on the lit layer `.glow` only,** never on the instrument or the root `.kln89b`, which stays opaque black:
  the pop-out window showed what lies behind a translucent instrument (the maintainer's check in the sim).
- The read and the change of the style happen in a display tick (CLAUDE.md, Conventions), once per tick (250 ms), and
  the style is written only when the opacity changed. The unit unpowered shows the `NullPage`, so the brightness does
  not matter then.
- An aircraft without the SimVar reads 100000 (the MSFS 2020 Duke), which is full brightness.

The prototype's code (`build/proto-dim`, branch `kln89-s16-dim-prototype`) is throwaway; the builder writes the class
anew with its tests, and the prototype's worktree and branch are removed at the close.

## 9. OTH 6

`OTH6Page` (figure 3-196, Rev 4), no field but the mode field's stop:

- ` SW REVISION`
- ` Host ` and the package version (`VERSION`, `src/Version.ts`) with every `.` turned into `-` and zeros added in front
  to 10 characters, letters kept: `0.0.1` gives `000000-0-1`, `2.3B3` `000002-3B3` (the maintainer). A test holds
  that the version of `kln89/package.json` fits in 10 characters after the change.
- ` Rcvr 01621-0001`, a constant (the guide's figure). The failure system will dash it (`----------`, not blank: the
  trainer dashes it), after the first release.
- ` DB 23-088` and the AIRAC ident `YYCC` of the sim's navdata (`FacilityLoader.getDatabaseCycles().current.ident`, the
  SDK; `NOV26DEC23/26` in the sim on 2026-12-09). The code comment says: class 23 is a diskette, 71 a cartridge (IM 1-7);
  region 088 is a fictional worldwide data base, beside the real 085 Atlantic, 086 Pacific and 087 Americas (IM 1-7);
  then the year and the cycle. The core's `Database` exposes the ident (a new field; the KLN 90B does not use it).

## 10. The page numbers of OTH by the configuration

`buildPageTree(props)` builds the OTH slots from the configuration (4-42, 4-45; IM 2-62, 2-63):

| Fuel computer | Air data computer | OTH pages |
|---|---|---|
| no | no | 1 to 6 |
| yes | no | 1 to 6, fuel 7 to 10 |
| no | yes | 1 to 6, air data 7 and 8 |
| yes | yes | 1 to 6, fuel 7 to 10, air data 11 and 12 |

The inner knob wraps from the last to OTH 1 (the trainer). An air data page knows its number from the configuration
(its id `OTH 7` or `OTH 11`); its slot is its class, whatever the number. The heading input adds no page.

## 11. The fuel pages

Every fuel value is in the unit of the fuel computer (`Input.FuelComputer.Unit`), whole units unless said otherwise,
right-aligned. **The unit label** (`GAL`, `LB`, `IMP`, `L`, `KG`) shows where the guide's figures show it; the trainer's
cells are blank there, because its fuel computer has no unit configured (the trainer report, inferred). The values of
the trainer were all dashes (it feeds no fuel flow), so **the formats of the computed values are the guide's figures,
in the widths of the trainer's dashes** (a call, section 3).

**The destination** (4-42; the trainer): the last waypoint of FPL 0, or the Direct To waypoint when it is not in FPL 0
(the KLN 89's `getDestination()`, NAV 3's); the active arrow in cell 7 only when it is the active waypoint; ` -----`
without one. The distance to it is along FPL 0 from the present position, as NAV 3's ETA takes it (`eteToDest`'s
distance).

**OTH 7, screen 1** (`OTH+7`, figure 4-131): row 0 the destination in cells 8 to 12, the unit label at the end; `Fuel
OB:` with the fuel on board in cells 19 to 22 without leading zeros; `Fuel Req` (the trainer's label, not the guide's
`Fuel Reqd`) with the fuel required in cells 18 to 22; `Ldg Fuel OB` with the landing fuel in 18 to 22.

- **The fuel on board is a field only with a Shadin computer without its own indicator**
  (`Input.FuelComputer.FOBTransmitted` false; 4-43, IM 2-62): the label has the colon then, and the cursor lands on it.
  Otherwise the label is `Fuel OB` without the colon and the value is the received one, and the page has no own field.
- **The entry** (the trainer): the inner knob steps the whole value by 1 a click from the value shown, 0 to 9999,
  wrapping, at once (`FuelComputer.enterFob`); CLR and ENT do nothing.
- **Fuel Req** = the ETE to the destination at the present groundspeed times the total fuel flow (4-41). **Ldg Fuel
  OB** = the fuel on board less Fuel Req. Dashed without a destination, below a groundspeed the KLN 90B's fuel pages
  call valid (the builder takes their threshold), or without a fuel flow (a call).

**OTH 7, screen 2** (figure 4-132): row 0 as on screen 1; `Fuel Reserv:` with the reserve in cells 19 to 22, four
digits with leading zeros; `Extra Fuel` with the landing fuel less the reserve in 18 to 22; row 3 blank. The inner knob
with the cursor off walks the two screens; turning back into OTH 7 lands on screen 2 (the trainer).

**The reserve** (the trainer): the inner knob steps the whole value by 1, 0000 to 9999, wrapping, at once; CLR does
nothing; one value with OTH 8. Kept: `fuelReserve`, 0 by default, a user setting of the KLN 89.

**OTH 8** (figure 4-134): `Fuel Reserv:` (the same field), `Endurance` with `H:MM` in cells 18 to 22 (`--:--`),
`Range` with four digits in 17 to 20 and the distance unit of SET 8 in 21 and 22, `NM/` and the fuel unit with the
fuel efficiency in 19 to 22, one decimal below 100 (`6.2`; a call, from the figure). In km: `km/` (a call).
**Endurance** = (the fuel on board less the reserve) / the total fuel flow; **Range** = the endurance times the
groundspeed; **efficiency** = the groundspeed / the total fuel flow (4-43, 4-44). Dashed without a fuel flow, the range
and the efficiency also without a valid groundspeed. A negative endurance (the reserve above the fuel on board) shows
`0:00` (a call).

**Negative and large values:** Ldg Fuel OB and Extra Fuel may be negative: a `-` in front within their five cells (a
call). A value that does not fit its cells shows dashes (a call).

**OTH 9** (fuel flow, figures 4-135 and 4-136): row 0 `FUEL FLOW` and the unit with `/HR` (`GAL/HR`, the trainer's
cells 16 to 22). A twin (`NUMBER OF ENGINES` 2, the fuel computer's `numberOfEngines`): `Engine 1`, `Engine 2`,
`Total`, values in cells 18 to 22; a single: rows 1 and 2 blank, the total in row 3 (the trainer's layout).

**OTH 10** (fuel used, figures 4-137 and 4-138): row 0 `FUEL USED` and the unit at the end; the same two layouts.
Dashes when the fuel computer sends no fuel used (`Input.FuelComputer.FuelUsedTransmitted` false, the ARNAV; 4-44).

## 12. The Fuel on Board page of the start-up

A full-screen page (`pages/startup/FuelOnBoardPage.tsx`) after the Data Base page, only with a fuel computer that does
not send the fuel on board (3-7: a Shadin without a fuel flow indicator; `FOBTransmitted` false). The Data Base page
replaces itself with it instead of popping; ENT on its `Ok?` pops it and the frame shows.

- The trainer's layout: `Enter Total FOB` (cells 4 to 18), the value in cells 8 to 11, four digits with leading zeros,
  the unit label after it (the guide's figure; blank in the trainer), `Full?` (cells 4 to 8), `Ok?` (cells 16 to 18).
- **The value first shown is the kept fuel on board** (the trainer). The cursor starts on `Ok?`; the outer knob
  counter-clockwise goes `Ok?`, `Full?`, the value, and stops there. The inner knob steps the whole value by 1, 0000 to
  9999, wrapping, at once into the fuel computer. ENT on the value moves the cursor to `Ok?`.
- **`Full?` with ENT** loads the full fuel quantity (`Input.FuelComputer.FullFuel`, section 13) and moves the cursor to
  `Ok?`.
- CRSR as on the other start-up pages (the trainer, 2026-12-05: CRSR turns the cursor off, then lands on the number).
- **Not after a start with the engine running,** which shows no start-up page unless the self test failed, as for the
  other start-up pages (a call). **The fuel on board is then set to the aircraft's actual fuel** (the maintainer,
  2026-12-09): a start with the engine running stands for a unit the pilot has set up as usual, and the KLN 89 has no
  message that asks for the fuel on board, as the KLN 90B's `SET FUEL ON BOARD` does. So with a fuel computer that does
  not send it (`FOBTransmitted` false), the engine-running start enters `FUEL TOTAL QUANTITY WEIGHT` in the fuel
  computer's unit (`FuelComputer.enterFob`, up to 9999), and the countdown by the fuel used goes on from there (#530).
  Real unit: fictional, the pilot's entry on the Fuel on Board page.

## 13. The configuration keys

Read by `KLN89BPlaneSettingsParser`, each with a `//Real unit:` comment naming its MNT page or pin:

| Key | Values, default | Real unit |
|---|---|---|
| `Input.FuelComputer.IsInterfaced` | bool, false | MNT 1, fuel management system (IM 2-62) |
| `Input.FuelComputer.Unit` | `GAL`, `IMP`, `L`, `KG`, `LB`; `GAL` | RS-232 byte 2 (IM A-2) |
| `Input.FuelComputer.Type` | `AVGAS`, `JET_A1`, `JET_B`; `AVGAS` | fictional, as the KLN 90B's |
| `Input.FuelComputer.FOBTransmitted` | bool, true | MNT 1, the system's own indicator (IM 2-62) |
| `Input.FuelComputer.FuelUsedTransmitted` | bool, true | format A (ARNAV) has no fuel used |
| `Input.FuelComputer.FullFuel` | 0 to 9999, default the aircraft's `FUEL TOTAL CAPACITY` in the unit, rounded | MNT 1, full fuel quantity (IM 2-62) |
| `Input.Airdata.IsInterfaced` | bool, false | MNT 1, air data computer (IM 2-63) |
| `Input.Airdata.BaroSource` | 0, 1, 2; 0 | format D's barometric setting, as the KLN 90B's |
| `Input.HeadingInput` | bool or a SimVar name, false; only with `Input.Airdata.IsInterfaced` | RS-232 heading in the air data formats C and D (IM 2-68, A-1 to A-7) |
| `Input.BusVoltageSimVar` | a SimVar, `ELECTRICAL MAIN BUS VOLTAGE` | P892-19 (IM 1-1, 2-7) |
| `Input.BusVoltageAlert` | 0 to 33 V, 10.0 | MNT 4 (IM 2-64) |
| `Input.BusVoltageAlertDelay` | 0 to 99 s, 15 | MNT 4 (IM 2-64) |

The values, the defaults and the parsing of the KLN 90B's keys of the same name are taken over (`KLN90BPlaneSettings.ts`),
and `getHeadingSimVar`. **A new rule of the KLN 89** (the KLN 90B ignores such keys without a word, #360): the keys of the
fuel computer without `Input.FuelComputer.IsInterfaced`, and `Input.Airdata.BaroSource` without
`Input.Airdata.IsInterfaced`, are problems reported to the developer (amended 2026-12-09 in the build: the first version
of this design took the rule for the KLN 90B's).

**The heading needs the air data computer** (the maintainer, 2026-12-09, from the builder check): the KLN 89 has no
ARINC 429, and its heading arrives only inside the air data formats C and D of the RS-232 input (IM 2-68, A-1 to A-7),
whose air data part the unit ignores while no air data computer is configured (IM 2-62, 2-63, A-7, A-8). So
`Input.HeadingInput` without `Input.Airdata.IsInterfaced` is a problem reported to the developer, as the fuel keys
without theirs, and the heading stays off. The parser folds the condition into the setting: the core's
`input.headingInput` is true only with both, so that `IndicatorInputs.isHeadingAvailable()` alone answers for NAV 4,
CAL 7 and the wind, and no page asks for the air data computer itself. **The runtime override `L:KLN90B_HeadingInput`** comes with the heading input, as the
KLN 90B's (seeded from `panel.xml`, read by `SimVarSync`): an aircraft built for the KLN 90B may switch it, and the LVars
are borrowed (CLAUDE.md, "Temporary"). It takes effect only with an air data computer: without one, `SimVarSync` keeps
the heading off whatever the LVar says. This settles the roadmap's open question (design of session 9, section 2).
`docs/aircraft-interface.md` lists the new keys and the LVar.

## 14. The air data pages and the heading input

**The first air data page** (OTH 11, or OTH 7 without fuel pages; figures 4-139 and 4-140): `TAS` with the TAS in
cells 18 to 20 and the speed unit of SET 8 in 21 and 22; `Mach` with the Mach number in 18 to 21 (`0.28`, two decimals;
the figure). With a heading available (`IndicatorInputs.isHeadingAvailable()`): row 2 `Headwind` or `Tailwind` and the
value with the unit, and row 3 `Wind` with the direction, `°t` and the speed (figure 4-140), from the core's
`Wind.ts` with the TAS, the input's heading made true by `props.magvar` at the present position, and the GPS track
and groundspeed, as CAL 7 computes it. **`Headwind` / `Tailwind` is the groundspeed less the TAS,** as the trainer's
CAL 7 showed it (a call: the guide calls it the wind's component; the unit computes both pages alike). Without a fix,
the wind dashed (CAL 7's rule). Without a heading, rows 2 and 3 blank (the trainer). The layout follows the heading
from tick to tick (the KLN 90B's OTH 9 chose it at the build, a call for the KLN 89).

**The second air data page** (OTH 12, or OTH 8; figure 4-141): `SAT` and `TAT` with three cells and `°C` (18 to 22),
`Prs` and `Den` with five cells and `ft` or `m` of SET 8 (16 to 22), to the nearest 100 ft or 10 m (4-46). The density
altitude from the pressure altitude and the SAT by the arithmetic CAL 5 uses.

Values that do not fit their cells are dashed (a call). The air data come from the core's `Airdata` (TAS, Mach, SAT,
TAT, pressure altitude), which reads them while `Input.Airdata.IsInterfaced`; the KLN 89's `airdata` port is
`rs232In`, which never fails yet.

**NAV 4's heading up** (3-43; IM 2-68; "Left for later"): the orientation item of the menu offers `HDG` after `TK`
only while a heading is available; the map rotates by the input's heading, made true, the aircraft is the airplane
symbol at the track-up position (3-43: heading up and track up both draw the aircraft), and row 3 or the menu shows
`HDG` or the heading's value as it shows `TK` or the track (3-43, figure 3-132). `nav4Orientation` takes `HDG`. **A
heading lost while HDG up is chosen** (the override switched off, the key gone after a change of the aircraft):
the map draws north up until the heading returns, the setting kept (a call; the KLN 90B's NAV 5 does the same with its
`HDG_UP`).

**CAL 7 with a heading input** (4-29; "Left for later", #458): line 2 (`Hdg:`) is blank and no cursor stop, and the wind
takes the input's heading, also when the input comes and goes while the page shows, as the KLN 90B's `Cal3Page` does.

**ALT 1 and the Self Test page** already make the barometer read-only when `Input.Airdata.BaroSource` is not 0 (session
14); with the keys, tests now hold it: ALT 1 has `Leg` as its one stop and the Self Test page `Ok?`.

## 15. "Left for later" under session 16

Every entry is done by this session: the Fuel on Board page (section 12), NAV 4's heading up (14), the keys of the air
data computer and the heading input with the decision on the runtime override (13), the power monitor of SET 10 (7), ALT
1 and the Self Test page with the barometer from the air data computer (14), CAL 7 with a heading input (14), and the
kept values of SET 10 and SET 11 (7, 8).

## 16. Tests

At the cheapest stage that sees each behavior (CLAUDE.md):

- **Core** (`klncore`): the moved `FuelComputer` tests, unchanged in their assertions; a test of the FOB limit option.
- **Unit:** the brightness curve (the step minimums, the fraction's ends and log interpolation, the smoothing, the 100000
  of a legacy aircraft), the bus monitor's timing (below for the delay, recovery, alert off), the OTH 6 strings (the
  version transform, the AIRAC ident), the fuel arithmetic (Fuel Req, Ldg, Extra, Endurance, Range, efficiency, their
  dashes and negative values), the parser's new keys with their defaults and problems.
- **The heading's condition:** a unit test of the parser (`Input.HeadingInput` without the air data computer: a problem,
  the heading off) and of the override (the LVar on without an air data computer leaves the heading off); no render
  test of a heading without air data, since the configuration does not exist.
- **Render:** every page's screen cell by cell against the trainer's layouts and the guide's figures; SET 3's three
  screens and CLR; SET 10's toggle; SET 11's ends without wrap and `4 Default`; OTH 7's two screens and the entry of the
  fuel on board and the reserve (one value with OTH 8); the OTH page numbers in the four configurations of section 10;
  the Fuel on Board page in the start-up, its `Full?`, its kept value, and its absence with `FOBTransmitted` and in an
  engine-running start; `Low Bus Voltage` listed and gone; the opacity of `.glow` and the root's opaque background;
  NAV 4's `HDG` offered only with a heading; CAL 7 with and without the heading; ALT 1 and the Self Test page with an
  air data barometer.
- **Storage** (`test/render/Storage.test.ts`): `busAlertEnabled`, `minBrightness`, `fuelReserve`, `fuelOnBoard` and
  `fuelUsedSample` under `KLN89.`, the KLN 90B's keys untouched.
- **Tick cost:** the bus monitor and the fuel computer add a few SimVar reads per calculation tick, the brightness one
  per display tick; no benchmark is needed beyond a look at the reads (a call).

## 16a. Comments on the interfaces

Every value the unit reads from the aircraft or writes to it carries the `//Real unit:` comment of the existing scheme
(CLAUDE.md, "Outputs"; `Interconnect.ts`, `SimVarSync.ts`, `Sensors.ts`): the port of `Interconnect`, the pin, the
signal or the RS-232 format and bytes, and the IM page, or the word fictional with what the value stands for. That
holds for the bus voltage (P892-19), the fuel computer's and the air data computer's RS-232 items (the KLN 89 IM's
formats and bytes beside the KLN 90B's in the moved class), the heading (RS-232 format C or D), the photocell
(fictional: the sensor inside the bezel, 3-9), the AIRAC ident of OTH 6, the full fuel quantity (MNT 1), the
engine-running fuel on board and the runtime override of the heading input.

## 17. Documents

CLAUDE.md (the pages, the keys, the kept settings, the brightness), `docs/architecture.md`, `docs/aircraft-interface.md`
(the new keys, `AMBIENT LIGHT SENSOR`, the bus voltage SimVar, `L:KLN90B_HeadingInput`), the README, the roadmap
(block 16 done, "Left for later" cleared, what is left), and the KLN 90B's `docs/architecture.md` where it names the
fuel computer's place.

## 18. Left to the builder

- The exact cells of SET 3's second and third screens and of the voltage on SET 10, from the figures and the trainer
  reports.
- Where `BusMonitor`, `BrightnessManager` and the fuel arithmetic live, and their names, within the KLN 89's folders.
- The groundspeed below which the fuel values are dashed: the KLN 90B's fuel pages' threshold.
- How an air data page carries its number (a constructor that reads the configuration, or two classes).
