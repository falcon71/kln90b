# The KLN 89's interface to the aircraft

For aircraft developers: every H event, LVar, SimVar and `panel.xml` key the KLN 89 reads or writes, the flight planner
it writes and the EFB route it takes and gives, and what each means. It stands in for the wiki pages the KLN 90B has,
until the KLN 89's first release. Written at the close of roadmap session 9 (2026-12-07), and brought up to date at the
close of each session since; `src/HEvents.ts`, `src/LVars.ts`, `src/data/NavOutputs.ts` and
`src/settings/KLN89BPlaneSettings.ts` are the sources, and they win where this document and the code disagree.

Page numbers like `3-66` are pages of the *KLN 89/89B Pilot's Guide*; `IM 1-3` is a page of the *KLN 89/89B
Installation Manual*. Neither manual is reproduced here; the pages say where to look.

**Nothing here is a public contract yet.** H events, LVars, `panel.xml` keys and saved data may still change until the
first release (CLAUDE.md, "No public contract yet").

## The identity: `KLN89`

The unit's identity is `KLN89`, without the B, in what an aircraft configures and in what the unit stores: the
`panel.xml` instrument name and the storage keys (`KLN89.<ATC MODEL>.profile_1`). **The H events and the LVars are
borrowed** from the KLN 90B, and so are the package's file names and the names it registers in the sim
(`src/BorrowedIdentity.ts`), so that the unit loads and runs in an aircraft built for the KLN 90B. Such an aircraft
takes the LVars as the unit's state: the Black Square Duke sends the power toggle at its start while
`L:KLN90B_Power` is false, and takes the unit out for hot swapping with `L:KLN90B_Disabled`. For a day, from
2026-12-07, the LVars were named `L:KLN89_*`; by that aircraft's code a unit that has started with the engine
running is then switched off, so the maintainer had the names borrowed again on 2026-12-08.

## H events (borrowed)

The aircraft sends the KLN 90B's event strings; `src/HEvents.ts` maps each to a control of the KLN 89:

| Control of the KLN 89 | H event |
|---|---|
| Power knob, toggle / on / off | `KLN90B_Power_Toggle` / `KLN90B_Power_On` / `KLN90B_Power_Off` |
| MSG, ALT, D->, CLR, ENT | `KLN90B_MSG_Push`, `KLN90B_ALT_Push`, `KLN90B_DCT_Push`, `KLN90B_CLR_Push`, `KLN90B_ENT_Push` |
| OBS | `KLN90B_LeftLargeKnob_Left` (the KLN 90B has no OBS button) |
| NRST | `KLN90B_LeftLargeKnob_Right` (the KLN 90B has no NRST button) |
| CRSR | `KLN90B_RightCursor_Toggle` |
| Outer knob left / right | `KLN90B_RightLargeKnob_Left` / `KLN90B_RightLargeKnob_Right` |
| Inner knob left / right | `KLN90B_RightSmallKnob_Left` / `KLN90B_RightSmallKnob_Right` |
| Inner knob pulled out / pushed in (toggle) | `KLN90B_RightScan_Toggle` |
| GPS APR switch (an external switch, 3-67) | `KLN90B_ApprArm_Push`: arms, disarms and cancels the approach mode (5-2, 5-3), below the GPS SimVars |
| Keyboard mode, toggle (not on the real unit); does nothing where `*KYBD*` cannot show: NAV 4 and the full-screen pages | `KLN90B_RightKeyboard_Toggle` |

The internal events `KLN89_Internal_Scan_Left`, `KLN89_Internal_Scan_Right` and `KLN89_Internal_Key` are the unit's
own and are never sent by an aircraft. **A unit disabled for hot swapping takes no H event at all,** the power events
included.

## LVars

Every LVar has the KLN 90B's name of it and is named in `src/LVars.ts`. The tables say where the KLN 89's value
differs from the KLN 90B's.

**The prefix `KLN90B_` is the default of the `panel.xml` key `LVarPrefix`** (#578, as on the KLN 90B): with another
prefix every LVar below is `L:<prefix><name>`, `L:GPS_Power` for the prefix `GPS_`, and the unit reads and writes
none under `KLN90B_`. An aircraft that takes either KLN unit as an attachment gives both one prefix and reads them by
one set of names; an aircraft that hot swaps the two keeps a prefix per unit. This document names the LVars with the
default prefix.

### Written by the unit

| LVar | Unit | Meaning |
|---|---|---|
| `L:KLN90B_Power` | bool | The position of the power knob, for its animation |
| `L:KLN90B_RightScan` | bool | True while the inner knob is pulled out, for its animation |
| `L:KLN90B_HSI_TF_FLAGS` | enum | The TO/FROM output and its flag, the table below |
| `L:KLN90B_GPS_WP_BEARING` | radians | The bearing to the active waypoint for an RMI, magnetic with the variation at the aircraft, or the approach's while an approach waypoint is active; 0 without one |
| `L:KLN90B_WptLight` | bool | The WPT annunciator: true while the lamp is lit |
| `L:KLN90B_MsgLight` | bool | The MSG annunciator: true while the lamp is lit |
| `L:KLN90B_Rs232OutputTransmitted` | bool | True while the unit transmits on its RS-232 output |
| `L:KLN90B_AltAlert` | bool | The altitude alert output (P891-19 ALT ALERT), for a lamp or a Sonalert: true from the first tone of the alert to the end of the last, and while the Self Test page shows. False while the unit is off, and always without `Output.AltitudeAlertEnabled` |
| `L:KLN90B_AlertVolume` | number | The volume of SET 9, 0 to 99, for the level of the tones (P892-15 and P892-16 ALT ALERT AUDIO) |
| `L:KLN90B_FcsLocEng` | bool | The FCS LOC ENG output (P892-17, IM 2-7) for a flight control system: true while 0.3 NM is the chosen CDI scale. Approach active chooses it from its first moment, the scale still on its way there, and the pilot can choose it in any mode. False with 1.0 or 5.0 NM chosen, so also from the start of the way back out, during the self test and while the unit is off. The KLN 90B has no such LVar |
| `L:KLN90B_EmergencyBatteryInUse` | bool | Fictional: true while the unit is on and runs on the aircraft's emergency battery, for the load on that battery ("The emergency battery", below). False while the unit is taken out with `L:KLN90B_Disabled`, and always without a battery |

**The altitude alert's tones** are the sound `kln_short_beep`, which the aircraft must declare in the `AvionicSounds`
section of its `sound.xml` (the KLN 90B's sound; its `kln_long_beep`, for the KLN 90B's height above airport alert, is
not played by the KLN 89). The unit asks for one tone at a time and the next when the sim reports the end of the last:
three tones 1000 ft before the altitude selected on ALT 2, two on reaching it, four on leaving the warn band of SET 9
(with SET 9's Alert on and an altitude input: `Input.AltimeterInterfaced` or `Input.Airdata.IsInterfaced`), and five at
the approval of the Self Test page's `Ok?`. Without `Output.AltitudeAlertEnabled` it plays none. The instrument cannot
set the loudness of a sound, so an aircraft that wants SET 9's volume maps `L:KLN90B_AlertVolume` to a Wwise RTPC on the sound. An aircraft without
`kln_short_beep` gets no report of an end: `L:KLN90B_AltAlert` then goes dark 3 s after a tone whose end is not
reported, and the rest of the pattern is dropped.

**`L:KLN90B_HSI_TF_FLAGS`** stands for three outputs of the real unit at once: the lateral flag (IM 1-3, 2-5), the
superflag (IM 1-3, 2-6) and the TO/FROM pair (IM 1-4, 2-8). The real unit shows TO only while the desired course lies
within 85° of the bearing to the active waypoint and FROM only within 85° of its reciprocal; between them it shows
neither, while the deviation and its flag stay valid. That gives the KLN 89 a fourth state, which the KLN 90B's LVar
does not have:

| Value | Flag | TO/FROM indicator | When |
|---|---|---|---|
| 0 | in view | empty | Flagged: no valid navigation (nothing active, no fix), or the unit off |
| 1 | out of view | TO | The desired course within 85° of the bearing to the active waypoint; on a DME arc, up to its end fix |
| 2 | out of view | FROM | The desired course within 85° of the reciprocal of that bearing; on a DME arc, past its end fix |
| -1 | out of view | empty | Valid, while the desired course is between 85° and 95° off the bearing to the active waypoint, on either side |

On a DME arc there is no band, so the LVar is never -1 there, although the desired course, the tangent of the arc, lies
up to 90° off the bearing to the end fix.

In OBS mode the desired course is the OBS course, so the band is taken from the course the pilot sets, and turning it
can show TO, FROM or neither on the same side of the waypoint.

0 keeps the KLN 90B's meaning of flagged, and a positive value means a TO/FROM indication, so an aircraft that draws
its flag for 0 and TO and FROM for 1 and 2 shows a clean window for -1 without a change. An aircraft that tests for
"not 0" to hide its flag handles -1 right as well; one that treats anything but 1 as FROM does not.

**The lamps** (IM 1-3, 2-5; 3-66): WPT flashes while the waypoint alert runs before a turn and is steady during the
turn; MSG flashes while a message is unread and is steady while only read ones are listed (it is on whenever the
message prompt is on). Both are written in the phases they are lit, so the LVar itself flashes: the aircraft draws it
as it is.

**`L:KLN90B_Rs232OutputTransmitted`** is fictional: no pin says whether a transmitter sends. It is false while the unit
is off and while it boots, and true from the Self Test page on (or from the first page, at a start with the engine
running). An EFIS or a moving map that takes the navigation data over RS-232 cannot see when the data stop, so the
aircraft reads this instead. A unit disabled for hot swapping keeps the value it had until a power change, which writes false.

**The self test** (3-3; IM 2-66 to 2-68): while the Self Test page shows, the outputs carry the fixed test values
until the pilot approves `Ok?`: a distance of 34.5 nm, the deviation half scale right, FROM, the RMI bearing 130°,
the desired track 315°, both approach lamps (`GPS APPROACH MODE` 3) and the WPT and MSG lamps lit steady, and with
`Output.AltitudeAlertEnabled` the altitude alert lamp too (IM 2-66), which then follows the five tones of the approval
(IM 2-68). `L:KLN90B_FcsLocEng` stays false, since no source names a test value for it (a call of the design of
session 19a). A start with the engine running shows no Self Test page and has no self test, unless its boot hung.

At every power change the unit writes the null state of these LVars: 0 for the flag, the bearing and both lamps, false
for `L:KLN90B_Rs232OutputTransmitted`, `L:KLN90B_AltAlert` and `L:KLN90B_FcsLocEng`; the tones that were left are
dropped. They stand for wires of the real unit, so they are written whatever `Output.WriteGPSSimVars` says.

### Written by the aircraft

The runtime overrides and the hot-swap switch. All are fictional: a real installation's wiring does not change in
flight. The unit polls them every 100 ms once its boot is done; before that it follows only its knob.

| LVar | Unit | Meaning |
|---|---|---|
| `L:KLN90B_Disabled` | bool | 1 takes the unit out of the aircraft for hot swapping, without a power-off; 0 puts it back |
| `L:KLN90B_ElectricitySimVarIndex` | number | The index of the SimVar of `Input.ElectricitySimVar`, for a name that ends in `:<index>`. A value that is not a whole number of 0 or more is ignored: the last valid index stays |
| `L:KLN90B_ObsSource` | enum | Overrides `Input.ObsSource`: 0 none, 1 or 2 the indicator of NAV 1 or NAV 2 |
| `L:KLN90B_WriteGpsSimvars` | bool | Overrides `Output.WriteGPSSimVars` |
| `L:KLN90B_HeadingInput` | bool | Overrides `Input.HeadingInput`. Takes effect only where `panel.xml` configured the heading with `Input.Airdata.IsInterfaced` true: without both, the heading stays off whatever the LVar says |

The unit seeds `L:KLN90B_ObsSource`, `L:KLN90B_WriteGpsSimvars`, `L:KLN90B_HeadingInput` (true only when `panel.xml`
configures the heading with the air data computer) and, when the name has an index,
`L:KLN90B_ElectricitySimVarIndex` with the `panel.xml` values at its boot, so an aircraft writes them only to change
them. A value other than 0 that is set before the unit starts is kept (#706). A 0 is not: an LVar that nobody has set
reads 0 too, so an override to 0 must be written after the start, or repeatedly.

- **Hot swap.** Disabled, the unit stops its ticks, leaves keyboard mode, takes no H event, and releases the GPS
  (`GPS OVERRIDDEN` false) so that another unit can write the GPS SimVars. Its power still follows the electricity
  SimVar, and a power change writes the null state of its LVars, but it neither writes nor claims the GPS SimVars.
  An aircraft that starts with another unit selected sets the LVar before the instrument loads: the unit then leaves
  the GPS SimVars and `GPS OVERRIDDEN` alone from its boot on.
  Put back, it resumes where it left off, claims the GPS again and writes the null state of the GPS SimVars once, so
  that its next tick writes its own values over the other unit's.
- **`L:KLN90B_WriteGpsSimvars`.** Switched off, the unit releases the GPS and writes no GPS SimVar from then on.
  Switched on, it claims the GPS and writes the null state of the GPS SimVars once. While the unit is disabled a
  switch is only recorded, and the resume acts on it.
- **`L:KLN90B_ObsSource`** takes effect at the unit's next read of the indicator.
- **`L:KLN90B_HeadingInput`** takes effect at the next poll: the heading is then read, or not, from the next
  calculation on. It cannot switch on a heading that `panel.xml` did not configure: the KLN 89 takes its heading only
  inside the air data of its RS-232 input (IM 2-68), so without `Input.Airdata.IsInterfaced` and `Input.HeadingInput`
  the heading stays off. With the heading gone, NAV 4 in HDG up draws no map, CAL 7 asks for the heading again and
  the first air data page leaves its wind rows blank, each until the heading returns.

## SimVars

### Read

| SimVar | Meaning |
|---|---|
| The SimVar `Input.ElectricitySimVar` names | The aircraft's power (IM 1-1, 2-7), as a bool. The first reading after the boot applies at once; a later loss rides through a short interruption, as on the KLN 90B |
| `GPS DRIVES NAV1` | Whether the GPS is displayed on the indicator |
| `Nav OBS:1` or `Nav OBS:2` | The selected course, by `Input.ObsSource`, while the GPS is displayed. In OBS mode it is the OBS course, which the pilot then cannot set on the unit (4-37) |
| `PRESSURE ALTITUDE` | The encoding altimeter in steps of 100 ft, with `Input.AltimeterInterfaced` and no air data computer; with `Input.Airdata.IsInterfaced` the air data computer's pressure altitude, unrounded |
| `ENG COMBUSTION:1` | Once at the start: a flight that starts with the engine running powers the unit on at once |
| The SimVar `Input.BusVoltageSimVar` names, `ELECTRICAL MAIN BUS VOLTAGE` by default | The bus voltage in volts (P892-19, IM 1-1, 2-7), once a second while the unit is on, for SET 10 and `Low Bus Voltage` (3-67). Every number is a reading, 0 V included, so with a SimVar the aircraft does not drive SET 10 shows `0.0V`, and `Low Bus Voltage` comes once the pilot turns the alert on. While `Input.ElectricitySimVar` is false the unit measures 0 V, because the real unit's measuring pin hangs on its own breaker (IM 2-57) |
| With an emergency battery: the SimVar `Input.EmergencyBattery.ElectricitySimVar` names | Whether the battery can supply the unit, as a bool ("The emergency battery", below) |
| `AMBIENT LIGHT SENSOR` | Fictional: the photocell in the bezel (3-9), four times a second, for the display's brightness. The display follows it from SET 11's minimum at night (a value of 1 or less) to full brightness by day (2000 or more), smoothed over about 2 s. An aircraft whose sim does not provide it (MSFS 2020) reads a large value and shows full brightness |
| With `Input.Airdata.IsInterfaced`: `AIRSPEED TRUE`, `AIRSPEED MACH`, `AMBIENT TEMPERATURE`, `TOTAL AIR TEMPERATURE` | The air data computer's TAS, Mach, SAT and TAT (RS-232 format C or D, IM A-1 to A-7), for the air data pages |
| With `Input.Airdata.BaroSource` 1 or 2: `KOHLSMAN SETTING HG:1` or `:2` | The barometer setting the air data computer sends (RS-232 format D); ALT 1 and the Self Test page then show it read-only |
| With the heading configured: `PLANE HEADING DEGREES GYRO`, or the SimVar `Input.HeadingInput` names | The magnetic heading (RS-232 format C or D, IM 2-68), for NAV 4's HDG up, CAL 7 and the wind of the first air data page |
| With `Input.FuelComputer.IsInterfaced`: `NUMBER OF ENGINES` | Once at the boot: a twin's fuel pages list both engines, any other aircraft the total |
| With `Input.FuelComputer.IsInterfaced`: `ENG FUEL FLOW PPH:n`, `GENERAL ENG FUEL USED SINCE START:n` | The fuel flow and the fuel used of each engine, converted to the fuel computer's unit (RS-232 formats A to D, IM A-1 to A-7), for OTH 7 to 10. The fuel used only with `Input.FuelComputer.FuelUsedTransmitted` |
| With `Input.FuelComputer.FOBTransmitted`: `FUEL TOTAL QUANTITY WEIGHT EX1` | The fuel on board the fuel computer sends |
| With `Input.FuelComputer.IsInterfaced` and no `Input.FuelComputer.FullFuel`: `FUEL TOTAL CAPACITY`, `FUEL WEIGHT PER GALLON` | Once at the boot: the aircraft's capacity, which stands in for the installer's full fuel quantity (MNT 1, IM 2-62) that `Full?` of the Fuel on Board page loads |
| With `Input.FuelComputer.IsInterfaced` and `FOBTransmitted` false: `FUEL TOTAL QUANTITY WEIGHT EX1` | Once, at a start with the engine running: the aircraft's fuel is entered as the pilot's fuel on board, which the pilot would have entered on the Fuel on Board page; the fuel used counts it down from there |

The fuel computer converts the sim's pounds to its unit by `Input.FuelComputer.Type` for a volume. With
`FOBTransmitted` false the pilot enters the fuel on board (on the Fuel on Board page of the start-up and on OTH 7), the
unit keeps it over a power cycle and counts it down by the rise of the fuel used.

### Written: the GPS SimVars

The unit writes the sim's GPS SimVars with the names, units and rules of the KLN 90B, so that the sim's autopilot in
GPS mode flies by it. All of them are written only while `Output.WriteGPSSimVars` holds (`L:KLN90B_WriteGpsSimvars` at
runtime), and the unit claims them with `GPS OVERRIDDEN` at its boot, at every power change and when it is put back
after a hot swap, but never while it is disabled. At those times it also writes their null state, so that a unit that
is off leaves an autopilot no frozen course or deviation.

Each stands for an output of the real unit: an analog pin, or an item of its RS-232 output (IM A-8 to A-13), or it is
fictional, as `src/data/NavOutputs.ts` says at each write.

| SimVar | Meaning | Real output |
|---|---|---|
| `GPS OVERRIDDEN` | The unit's claim of the GPS SimVars | fictional |
| `GPS WP CROSS TRK` | The cross track, measured once a second and carried forward every 0.1 s in between, filtered as the D-bar's circuit and written 16 times a second | lateral deviation (IM 1-3, 2-6) |
| `GPS CDI SCALING` | The CDI's full scale, once a second and every 0.1 s while it changes | lateral deviation |
| `GPS IS ACTIVE WAY POINT`, `GPS IS ACTIVE FLIGHT PLAN` | Valid lateral guidance | lateral superflag (IM 1-3, 2-6) |
| `GPS WP DESIRED TRACK` | The desired track, magnetic; the selected course in OBS mode | RS-232 item I |
| `GPS WP TRACK ANGLE ERROR` | The desired track less the track | fictional |
| `GPS OBS VALUE` | The OBS course, 0 without one | RS-232 item I in OBS mode |
| `GPS WP BEARING`, `GPS WP TRUE BEARING` | The bearing for the autopilot, magnetic and true | RS-232 item L; the true form is fictional |
| `GPS WP DISTANCE` | The distance to the active waypoint | RS-232 item E |
| `GPS POSITION LAT`, `GPS POSITION LON` | The position | RS-232 items A and B |
| `GPS GROUND SPEED` | The groundspeed | RS-232 item D |
| `GPS GROUND MAGNETIC TRACK`, `GPS GROUND TRUE TRACK` | The track | RS-232 item C; the true form is fictional |
| `GPS MAGVAR` | The variation at the aircraft, or the approach's while an approach waypoint is active, which the magnetic values above follow (a call of the design of session 19a, section 8) | RS-232 item Q |
| `GPS WP NEXT ID`, `GPS WP NEXT LAT`, `GPS WP NEXT LON` | The active waypoint | RS-232 item K and item w |
| `GPS WP PREV VALID`, `GPS WP PREV ID`, `GPS WP PREV LAT`, `GPS WP PREV LON` | The waypoint before it | RS-232 item w |
| `GPS FLIGHT PLAN WP COUNT`, `GPS FLIGHT PLAN WP INDEX` | The legs of the active flight plan and the active one | RS-232 item w |
| `GPS IS APPROACH ACTIVE` | An approach mode | RS-232 item t |
| `GPS APPROACH MODE` | 0 en route, 1 armed, 2 active, 3 the self test (both lamps) | approach arm and active lamps (IM 1-3, 2-5) |
| `K:GPS_OBS_ON`, `K:GPS_OBS_OFF` | The OBS mode, sent as events because `GPS OBS ACTIVE` is read-only. The null state sends `K:GPS_OBS_OFF`, so `GPS OBS ACTIVE` is 0 while the unit is off (#632) | RS-232 item t |
| `GPS GSI SCALING`, `GPS VERTICAL ANGLE`, `GPS VERTICAL ANGLE ERROR`, `GPS VERTICAL ERROR`, `GPS HAS GLIDEPATH` | Constants, 0 and false | fictional: the vertical pins are reserved (IM 1-3, 2-5 to 2-7) |

The approach modes run by the core's rules: with an approach in FPL 0 the unit arms within 30 NM of its airport and
activates 2 NM before the final approach fix, so `GPS APPROACH MODE` is 1 or 2 there and `GPS IS APPROACH ACTIVE`
follows; without one it is 0, and 3 during the self test. `L:KLN90B_FcsLocEng` is true in approach active, and in
the other modes while the pilot has chosen the scale of 0.3 NM.

**The GPS APR switch** (`KLN90B_ApprArm_Push`; 5-2, 5-3) is an external switch: en route it arms the approach of FPL 0
at any distance, the CDI scale changing to 1.0 NM only within 30 NM of the airport; in approach arm it disarms back
to en route with the scale 5.0, and a second press arms again (5-2); in approach active it returns to approach arm
with the scale 1.0. The scale (`GPS CDI SCALING`) takes 30 s for each of these changes. In OBS mode it switches between en route and approach arm the same way. That the unit does not arm
a disarmed approach again by itself within 30 NM, but only at the next press, is the core's rule (#139, from KLN 90B
6-1), not a statement of the KLN 89's guide. Without an approach in FPL 0, as always on a unit not approved for
approaches, the scratchpad shows `No Apr` / `In Fpl` and nothing changes. It acts over any page without changing
it, the message page included, which stays open, and does nothing while the start-up pages show: both are calls of
the design (design of session 19a, section 5).

In OBS mode (the OBS button, 4-35) `GPS WP DESIRED TRACK` and `GPS OBS VALUE` carry the OBS course, magnetic, and
change at the press and at each click of the course on the unit, not only at the unit's next calculation. The unit
does not sequence in OBS mode, so the active waypoint stays until the pilot changes it.

## The flight planner `kln89`

The unit mirrors FPL 0 into a flight planner of the SDK, so that a moving map or other avionics of the aircraft can
read the route it flies: `FlightPlanner.getPlanner('kln89', bus)`. The id `kln89` is the default of the `panel.xml`
key `FlightPlannerId` (#578, as on the KLN 90B, whose default is `kln90b`). The layout is the KLN 90B's (its wiki's page on
accessing the flight plan), under the KLN 89's own id: an aircraft built for the KLN 90B reads the KLN 89 by changing
only the id. The content is what the real unit's general RS-232 output (P891-2, IM 2-4) sends as its flight plan,
which IM A-11 to A-13 describe: in Leg mode at most 25 waypoints, nothing after a fence, and with a DME arc only the
straight stretch around the active waypoint; during a Direct To the from point and the target with the plan's
waypoints after it; nothing in OBS mode. In the planner:

| Mode | Plan 0 | Plan 1 | Active plan |
|---|---|---|---|
| Leg | The window of FPL 0, below; its lateral leg the active waypoint's index in the window, its Direct To data -1 | none | 0 |
| A Direct To (also the return from OBS to Leg, which the unit flies as one) | The Leg window around the target's leg when the target is a waypoint of FPL 0, with the target's index as its Direct To data; empty for a target off the plan | An IF at the from point without an ident, then the target and, for a target of FPL 0, its waypoints after it up to and with the next missed approach point or DME arc entry, 24 at most after the from point; lateral leg and Direct To data 1 | 1 |
| OBS | empty | deleted | 0 |

- **The window of 25** (IM A-13, paraphrased): it starts after the end fix of the last DME arc behind the active leg,
  or at FPL 0's start, and ends at the next DME arc entry or missed approach point ahead, or at FPL 0's end. When that
  is more than 25 waypoints, the front is left out, but never the first waypoint of the active leg: then the active
  leg's first waypoint and the 24 after it are sent, and the end is left out.
- **Each waypoint is a DF leg** with the fix's ICAO (`fixIcaoStruct`) and position: the real output carries no leg
  type. A user waypoint has region `XX`, a temporary waypoint of an EFB route region `XY` (below).
- **When it is written:** at every change of FPL 0, of the active waypoint (which a sequencing, a Direct To and a
  change between Leg and OBS mode each bring), at every power change, when `L:KLN90B_WriteGpsSimvars` switches the
  option on and when the unit is put back after hot swapping.
- **The gates:** **only with `Output.WriteGPSSimVars`** (`L:KLN90B_WriteGpsSimvars` at runtime); without it the unit
  never touches the planner, not even to empty it. While the unit is off both plans are empty. While it is disabled
  for hot swapping it writes nothing, and the put-back writes it once. The KLN 89's data output cannot fail.
- **The planner `kln90b`** is not created by the KLN 89, unless `FlightPlannerId` names it.

## The EFB route

The unit takes part in the EFB's route sync through the SDK's `FlightPlanRouteManager`, as the KLN 90B does:

- **The import.** A route the EFB syncs is loaded into FPL 0: the departure airport, the SID, the en route fixes with
  their airways expanded, the STAR, the approach and the destination, fitted into the KLN 89's plan (20 en route
  waypoints, 35 in FPL 0 with the procedures). The destination keeps its place; a procedure goes in whole or not at
  all; at the first part that does not fit, it and everything after it are left out, except the destination, and each
  waypoint left out is posted as `WPT xxxxx Deleted` (past ten `Other WPTs Deleted`). A SID and a STAR load on every
  approval; the approach only with `Approval` `Approach`, the approval that has APT 8. A cleared route empties FPL 0
  and keeps a Direct To. After the load FPL 0 shows with every pushed page closed, beneath the message page when that
  shows; during the start-up pages and while the unit is off the pages are left alone, and FPL 0 is loaded all the
  same. **The import does not depend on `Output.WriteGPSSimVars`**, and a route that arrives while the unit is
  disabled for hot swapping is dropped, not loaded later. **A route sent before the unit's boot is done is not
  loaded:** the unit takes the routes synced from the end of its boot on, so the FPL 0 it restored is never
  overwritten by an older route.
- **Temporary waypoints.** A lat/lon or point-bearing-distance leg becomes a temporary waypoint (ICAO region `XY`),
  named from the first four characters of the leg's name, or `CUST`, made unique with a letter; a lat/lon leg that
  names a user or temporary waypoint the unit holds takes that waypoint. The USR pages show it as a user waypoint; OTH 4
  does not list it, and the unit does not store it. Every power change deletes each one no flight plan uses and that is
  not the active waypoint, so a sim restart loses them: the next boot reports such a waypoint of FPL 0 as
  `WPT xxxxx Deleted`. Load a route with the unit on (the KLN 90B's wiki advises the same). A full user data base
  (500) shows `USR DB` / `Full`.
- **The answer.** The EFB's route request is answered from FPL 0 **only with `Output.WriteGPSSimVars`** and while
  the unit is not disabled, also while it is off: the departure airport when FPL 0 starts with an airport, the
  destination when it ends with one, the en route waypoints, a user or temporary waypoint as a lat/lon leg whose ICAO
  names it, so that it comes back as itself, and the SID, STAR and approach with their runways and transitions.

## `panel.xml`

The unit reads the `<Instrument>` of the aircraft's `PlaneHTMLConfig` whose `<Name>` is **`KLN89`**. Without one,
every key has its default. A dotted key is a nested element: `Input.ElectricitySimVar` is
`<Input><ElectricitySimVar>…</ElectricitySimVar></Input>`. A rejected value gets its default and is listed on an error
page at the start.

[cfg/panel.xml](../cfg/panel.xml) is the sample with every key and its default. In short:

```xml
<PlaneHTMLConfig>
    <Instrument>
        <Name>KLN89</Name>
        <Approval>Approach</Approval>
        <LVarPrefix>KLN90B_</LVarPrefix>
        <FlightPlannerId>kln89</FlightPlannerId>
        <Input>
            <AltimeterInterfaced>true</AltimeterInterfaced>
            <ObsSource>1</ObsSource>
            <ElectricitySimVar>CIRCUIT ON:1</ElectricitySimVar>
            <BusVoltageSimVar>ELECTRICAL MAIN BUS VOLTAGE</BusVoltageSimVar>
            <BusVoltageAlert>10</BusVoltageAlert>
            <BusVoltageAlertDelay>15</BusVoltageAlertDelay>
            <FuelComputer>
                <IsInterfaced>false</IsInterfaced>
            </FuelComputer>
            <Airdata>
                <IsInterfaced>false</IsInterfaced>
            </Airdata>
            <EmergencyBattery>
                <ElectricitySimVar></ElectricitySimVar>
            </EmergencyBattery>
        </Input>
        <Output>
            <WriteGPSSimVars>true</WriteGPSSimVars>
            <AltitudeAlertEnabled>false</AltitudeAlertEnabled>
            <ExternalAnnunciators>
                <MsgInstalled>false</MsgInstalled>
                <WptInstalled>false</WptInstalled>
                <ArmInstalled>false</ArmInstalled>
                <ActvInstalled>false</ActvInstalled>
            </ExternalAnnunciators>
        </Output>
    </Instrument>
</PlaneHTMLConfig>
```

| Key | Values | Default | Meaning |
|---|---|---|---|
| `Approval` | `VFR`, `EnRoute`, `Approach` | `Approach` | What the unit is approved for (1-2). The real unit's factory setting is VFR |
| `LVarPrefix` | letters, digits and `_` | `KLN90B_` | The prefix of every LVar of the unit (#578): `L:<prefix>Power` and so on. Fictional. The KLN 90B has the same key |
| `FlightPlannerId` | letters, digits and `_` | `kln89` | The id of the SDK flight planner that mirrors FPL 0 (#578). Fictional. The KLN 90B has the same key, with the default `kln90b` |
| `Input.AltimeterInterfaced` | `true`, `false` | `true` | Whether an encoding altimeter is connected. Irrelevant with `Input.Airdata.IsInterfaced` true: the air data computer then supplies the altitude. Without either the unit has no altitude input |
| `Input.ObsSource` | 0, 1, 2 | 1 | Which indicator's selected course the unit reads; 0 is none. `L:KLN90B_ObsSource` overrides it |
| `Input.ElectricitySimVar` | a SimVar name | empty | The bool SimVar of the aircraft's power (IM 1-1, 2-7). Empty: the unit follows only its knob. A name ending in `:<index>` takes the index from `L:KLN90B_ElectricitySimVarIndex` |
| `Output.WriteGPSSimVars` | `true`, `false` | `true` | Whether the unit writes and claims the sim's GPS SimVars, writes the flight planner `kln89` and answers the EFB's route request (the import of a route does not ask it). Fictional. `L:KLN90B_WriteGpsSimvars` overrides it |
| `Output.AltitudeAlertEnabled` | `true`, `false` | `false` | Whether altitude alerting is installed (IM 2-62: the ALT ALERT pin strapped to ground disables it). Without it the unit plays no tone and lights no `L:KLN90B_AltAlert` |
| `Input.FuelComputer.IsInterfaced` | `true`, `false` | `false` | MNT 1, fuel management system (IM 2-62). The other fuel keys without it are reported as a problem |
| `Input.FuelComputer.Unit` | `GAL`, `IMP`, `L`, `KG`, `LB` | `GAL` | The unit of measure of the fuel computer's data (IM A-1, A-2) |
| `Input.FuelComputer.Type` | `Avgas`, `JetA1`, `JetB` | `Avgas` | Fictional: converts the sim's pounds to volume |
| `Input.FuelComputer.FOBTransmitted` | `true`, `false` | `true` | Whether the fuel computer has its own indicator for the fuel on board (IM 2-62); false, and the pilot enters it |
| `Input.FuelComputer.FuelUsedTransmitted` | `true`, `false` | `true` | false = format A, which has no fuel used (IM A-1 to A-7). Together with `FOBTransmitted` false it is reported as a problem, because the entered fuel on board is then not counted down |
| `Input.FuelComputer.FullFuel` | a whole number 0 to 9999 | none | MNT 1, the full fuel quantity in the unit of `Unit` (IM 2-62). Without it, or with an invalid value, the aircraft's capacity is taken at the boot |
| `Input.Airdata.IsInterfaced` | `true`, `false` | `false` | MNT 1, air data computer (IM 2-63) |
| `Input.Airdata.BaroSource` | 0, 1, 2 | 0 | Whether the air data computer sends the barometer setting (RS-232 format D, IM A-1 to A-7): 1 or 2 the setting of altimeter 1 or 2, 0 = the pilot enters it. Without an air data computer it is reported as a problem and ignored |
| `Input.HeadingInput` | `true`, `false`, or a SimVar name | `false` | The heading (RS-232 format C or D, IM 2-68, A-1 to A-7), `true` reading `PLANE HEADING DEGREES GYRO`. **On only with `Input.Airdata.IsInterfaced` true:** without it a problem is reported and the heading stays off. `L:KLN90B_HeadingInput` overrides it. The KLN 89 has no ARINC 429, so the KLN 90B's `Input.HeadingInterface` and `Input.Airdata.Interface` do not exist |
| `Input.BusVoltageSimVar` | a SimVar name | `ELECTRICAL MAIN BUS VOLTAGE` | The SimVar of the bus voltage in volts (P892-19, IM 1-1, 2-7); a trailing `:<index>` is the SimVar's index. An empty element is reported as a problem, and the default is used |
| `Input.BusVoltageAlert` | a number 0 to 33 | 10 | The alert voltage of the bus monitor (MNT 4, IM 2-64) |
| `Input.BusVoltageAlertDelay` | a number 0 to 99 | 15 | The alert delay in seconds (MNT 4, IM 2-64) |
| `Output.ExternalAnnunciators.MsgInstalled`, `WptInstalled`, `ArmInstalled`, `ActvInstalled` | `true`, `false` | `false` | **For the failure simulation, below.** Whether the aircraft has the remote lamp (P891-16, -15, -17, -18; IM 1-3, 2-5): `L:KLN90B_MsgLight`, `L:KLN90B_WptLight` and `GPS APPROACH MODE` 1 and 2. The outputs are written either way. ARM and ACTV are accepted with every `Approval` |
| `Input.EmergencyBattery.ElectricitySimVar` | a SimVar name | empty | The bool SimVar that says whether an emergency battery can supply the unit (MNT 1, IM 2-63). **An aftermarket part and uncommon:** empty, for no emergency battery, is right for nearly every aircraft. Without `Input.ElectricitySimVar` it is reported as a problem and ignored. See "The emergency battery", below |
| `Input.EmergencyBattery.UseBelowVoltage` | a number 0 to 33 | 10.2 | The bus voltage (`Input.BusVoltageSimVar`) below which the emergency battery is used (MNT 1, IM 2-63); the default is the one of the unit's program. Without the battery's `ElectricitySimVar` it is reported as a problem |

Only `true` and `false` count as booleans. An element counts only at its own place: `Input.ElectricitySimVar` and
`Input.EmergencyBattery.ElectricitySimVar` are two keys (#710).

### The emergency battery

**An uncommon installation.** The emergency battery is an aftermarket part of the aircraft that the unit's manufacturer did not sell (IM
2-63). Leave `Input.EmergencyBattery` empty unless the aircraft really has one (#711).

What the unit does with one:

- It runs while `Input.ElectricitySimVar` **or** the battery's SimVar is true, and changes from one to the other without an interruption.
- It is *on the battery* while the battery's SimVar is true and the circuit is off or the bus voltage is below `UseBelowVoltage`. It then lists
  `Using Emergency Battery`.
- **With the circuit off, or the bus at 3.0 V or less, it asks to be kept on** (`Turning Power Off` / `in 30 Seconds` / `Press Any Button to` /
  `Remain On`), so also after every normal shutdown of the avionics. Without an answer it switches itself off. `L:KLN90B_Power` stays true then,
  because it is the knob. The unit starts again when the bus is back, or when the pilot turns the knob off and on.

What the aircraft has to do:

- **Name a SimVar that says whether the battery *can* supply,** not whether it does: with a battery of the sim, a second battery and a circuit
  that it feeds, and that circuit's `CIRCUIT ON`; with an electrical simulation of the aircraft's own, its `L:` variable. It must be true before
  the bus is lost, or the unit goes off after its ride-through of 1.5 s.
- **Drive the voltage SimVar** (`Input.BusVoltageSimVar`). With one that always reads 0 V the unit takes the bus for lost, asks at every power-on
  and goes off when nobody answers.
- **Load the battery only while `L:KLN90B_EmergencyBatteryInUse` is true.** The sim drains a battery by the load of the circuits on it, and after the
  unit has switched itself off nothing else tells the aircraft so. Use it for the load only, never for the SimVar above.

### The keys for the failure simulation

The KLN 89 gets the failure simulation of the KLN 90B after its first release. An aircraft can declare now what it will
need (#710). **The unit reads and checks these keys, and nothing uses them yet.**

- **The lamps:** only a lamp the aircraft has can fail, because the unit posts messages for a failed lamp output, which
  would be a nuisance without the lamp.
- **No key is needed for the other outputs.** The unit has no message for a failed RMI bearing, RS-232 output, altitude
  alert output or FCS LOC ENG, so these may fail in every aircraft: where nothing is connected, nobody sees it, as with
  the real unit.

## What the KLN 89 does not have, and why

- **No OBS/LEG annunciator output.** The lamp outputs are WPT, MSG, APR ARM, APR ACTV and ALT ALERT, and four spares
  reserved for future use (IM 1-3, 2-5, 2-9); the factory test page of the unit's program names no other. IM 2-41 shows
  the inside of an OBS/LEG lamp, but the KLN 89's accessories (IM 1-9, 1-10) do not have it. The mode leaves the unit
  only as RS-232 item t (`K:GPS_OBS_ON`, `K:GPS_OBS_OFF`). An aircraft that has an OBS annunciator all the same can bind
  it to `GPS OBS ACTIVE`, which follows the unit's mode and is 0 while the unit is off.
- **No roll steering.** The KLN 89 has no ARINC 429 output at all (IM 1-2 to 1-4, 2-4 to 2-8); an autopilot couples to
  it in NAV mode on the analog deviation (1-1). So neither `L:KLN90B_RollCommand` nor `GPS COURSE TO STEER` is
  written. An autopilot in GPS mode follows the GPS SimVars above.
- **None of the KLN 90B's other ARINC 429 LVars:** no `L:KLN90B_XTK`, no integrity warning, no
  `Arinc429OutputTransmitted`. The RS-232 output's LVar takes the last one's place.
- **No `AnnunTest`.** The KLN 89 has no lamp test signal; on the self test its lamp outputs light every lamp
  themselves (`L:KLN90B_WptLight`, `L:KLN90B_MsgLight`, `GPS APPROACH MODE` 3 and, with altitude alerting,
  `L:KLN90B_AltAlert`). The KLN 90B's LVar is deprecated there too (#451).
- **No brightness LVar, ever.** The KLN 90B has one for its external brightness knob. The KLN 89's brightness is
  automatic, by its photocell (`AMBIENT LIGHT SENSOR`, above), with its minimum set on SET 11.
- **No times.** `GPS WP ETE`, `GPS WP ETA`, `GPS ETE` and `GPS ETA` are not written: no output of the KLN 89 carries a
  time to go or an arrival time (IM A-9 to A-12), and an autopilot does not need one.
- **No course output.** The KLN 89 drives no course pointer, so it writes no `K:VOR1_SET` and has no override of the
  course target.
