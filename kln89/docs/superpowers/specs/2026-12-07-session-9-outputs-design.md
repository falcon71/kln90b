# Session 9 of the KLN 89: outputs to the aircraft

Written on 2026-12-07 on the branch `kln89-session9-outputs`, from the brainstorming with the maintainer on 2026-12-07.
Page numbers like `3-66` are pages of the *KLN 89/89B Pilot's Guide*; `IM 2-5` is a page of the *KLN 89/89B
Installation Manual* (006-10522-0003 Rev 3, the scan indexed in the maintainer's local notes). A file named without a
project (`Sensors.ts`) is a file of the KLN 90B in `kln90b/src/`.

## 1. Intent

The aircraft follows the unit. Today the KLN 89 writes the GPS SimVars of its navigation engine (session 8a) and
nothing else: no TO/FROM flag, no RMI bearing, no lamps, no self-test values, and its power follows only its knob.
After this session an aircraft built for the KLN 90B can fly, show and power the KLN 89 as it does the KLN 90B, as far
as the real KLN 89 has the output. From here on the maintainer can fly every later session's work.

**The decisions of the maintainer** (2026-12-07): no roll steering and none of the KLN 90B's ARINC 429 LVars; the
runtime overrides the KLN 89 has a use for (power index, `ObsSource`, `WriteGpsSimvars`, `Disabled`); every output
documented at its write with the pin, the signal and the page of the KLN 89's installation manual, as carefully as
the KLN 90B's; the TO/FROM output with the real unit's ±85° band and a fourth state, -1, for a valid course with
neither TO nor FROM. The unit's identity is `KLN89`, without the B (the unit is usually called the KLN 89, and a true
KLN 89 may become an option one day): every LVar is `L:KLN89_*`, and the panel.xml instrument name, the storage keys
and the internal events are renamed too (section 8.1); only the H events stay borrowed, because the unit cannot be
operated without them. No `AnnunTest`, no brightness LVar ever, no fictional times; `L:KLN89_Rs232OutputTransmitted`
is written already, so that aircraft developers can code against it.

## 2. Goals, non-goals, anti-goals

**Goals**

- Every output the real KLN 89 has, through the port of the interface it really uses, documented at the write as
  carefully as the KLN 90B's `SensorsOut` is: the pin, the signal and its electrical meaning, with the page of the
  KLN 89 installation manual (the maintainer, 2026-12-07). Section 4 is the map.
- The TO/FROM and flag output, the RMI bearing, the WPT and MSG lamps, and the self-test values of 3-3.
- The aircraft's power from `Input.ElectricitySimVar` into the core's `PowerSupply`, with the ride-through.
- The hot-swap switch, and the runtime overrides the KLN 89 has a use for (section 7).
- The claim of the GPS SimVars (`GPS OVERRIDDEN`) at the boot.
- The entries of "Left for later" under session 9.
- A short document for aircraft developers, since the KLN 89 has no wiki pages yet.

**Non-goals**

- **No roll steering** (the maintainer, 2026-12-07). The KLN 89 has no ARINC 429 output (IM 1-2 to 1-4, 2-4 to 2-8):
  its autopilot coupling is the NAV mode on the analog deviation (1-1). So neither `L:KLN90B_RollCommand` nor
  `GPS COURSE TO STEER` is written, and `RollSteeringController.ts` and `RollSteeringLaw.ts` stay in the KLN 90B.
- None of the KLN 90B's other ARINC 429 LVars: `L:KLN90B_XTK` (label 116), `L:KLN90B_IntegrityWarn` (label 261),
  `L:KLN90B_Arinc429OutputTransmitted`. Nor `L:KLN90B_AnnunTest`, deprecated on the KLN 90B (#451): the lamp outputs
  light themselves on the self test (the maintainer, 2026-12-07: aircraft authors adapt to the KLN 89 anyway).
- The approach lamps ARM and ACTV in flight, the GPS APR switch and the FCS LOC ENG discrete: session 19. The altitude
  alert lamp and audio: session 14. The power monitor of SET 10: session 16. The OBS mode's outputs: session 13.
- The runtime overrides `L:KLN90B_ObsTarget` (the KLN 89 has no course output, so `obsTarget` stays 0),
  `L:KLN90B_HeadingInput` (session 16, with the heading input). **No brightness LVar, ever** (the maintainer,
  2026-12-07): the KLN 90B has it for its external brightness knob; the KLN 89's brightness is set only in its own
  pages.
- The fictional times `GPS WP ETE`, `GPS WP ETA`, `GPS ETE` and `GPS ETA` are not written (the maintainer, 2026-12-07):
  no KLN 89 output carries a time to go, and an autopilot does not need them. The other fictional GPS SimVars stay,
  because they are true forms of real values or the autopilot needs them.
- No move to the core (section 5).

**Anti-goals**

- An output the KLN 89 does not have, written because the KLN 90B writes it. Every write names its pin or says that
  it is fictional.
- A KLN 90B LVar or *setting* read or written by the KLN 89: its LVars are its own (section 8).
- An LVar name outside `LVars.ts`, or a borrowed name outside `HEvents.ts`, `BorrowedIdentity.ts` and the build's
  package names.

## 3. Evidence

- **The outputs of the unit** (IM 1-2 to 1-4, the signal descriptions; IM 2-4 to 2-8, the pins in prose; IM 2-9 to
  2-11, the pin tables; the interconnect drawing, figure 2-17). Two connectors, P891 and P892. No ARINC 429 at all.
- **The remote annunciators** (3-66, 3-67): WPT on while waypoint alerting runs, MSG on while the message prompt is
  on; a NAV/GPS switch/annunciator and a GPS APR switch/annunciator may be installed. The sample flight manual
  supplement of the installation manual (appendix B, AFMS 4 to 6): MSG flashes; WPT flashes before the turn, goes
  steady when it begins and out when it ends.
- **The self test** (3-3): distance 34.5 nm on a DME-type indicator, the D-bar half scale right, the flag FROM, the
  OBS field the indicator's course, RMI 130°, and all external annunciators lit when the test passed. The checkout
  (IM 2-66 to 2-68) adds the nav flag out of view, and the lamps out once the display has been cycled past the
  start-up pages.
- **The power** (IM 1-1, 2-7): 11 to 33 V DC on P892-19.
- **The KLN 90B's code** as the model of what a sim output does: `Sensors.ts` (`SensorsOut`), `Interconnect.ts`,
  `SimVarSync.ts`, `LVars.ts`, `Hardware.ts`, `settings/KLN90BPlaneSettings.ts`, `controls/StatusLine.tsx` (the lamps),
  and kln90b/docs/architecture.md on the self test and the hot swap.
- The trainer cannot show external outputs ("What the trainer cannot show"), so no trainer check is planned.

## 4. The outputs: what the real unit has and what stands for it

The KLN 89's outputs, with the SimVar or LVar that stands for each in the sim. `Interconnect` names a port per
interface; every write goes through the port of the row. The comment at each write gives the pin, the signal and the
page, as the KLN 90B's comments do, in the KLN 89's own words.

| Interface (pins) | Real signal (IM page) | Stands for it in the sim | Port |
|---|---|---|---|
| Lateral deviation, P892-11 +L, P892-12 +R | differential, ±300 mV range (1-3, 2-6) | `GPS WP CROSS TRK` (filtered), `GPS CDI SCALING` | `analogNav` |
| TO/FROM, P892-32 +TO, P892-33 +FROM | +100 to +900 mV TO, the same negative FROM, within ±85° of the bearing or its reciprocal (1-4, 2-8) | `L:KLN89_HSI_TF_FLAGS` 1/2, 0 in the band between (section 4.1) | `superflag` (0 is the flag) |
| Lateral flag, P891-10 +, P891-11 − | valid 350 to 900 mV, in view at 50 mV (1-3, 2-5) | `L:KLN89_HSI_TF_FLAGS` 0 | `superflag` |
| Lateral superflag, P892-9 | high near the bus voltage when valid, low ≤ 3.5 V (1-3, 2-6) | `GPS IS ACTIVE WAY POINT`, `GPS IS ACTIVE FLIGHT PLAN` | `superflag` |
| OBI bus, P891-7 sync, -8 clock, -9 data | serial bearing to the active waypoint for King RMIs, or sin/cos through a KDA 692 (1-2, 2-4, 2-5) | `L:KLN89_GPS_WP_BEARING` | `obiBus` |
| WPT annunciator, P891-15 | pulled low to light the lamp, sinks up to 250 mA (1-3, 2-5) | `L:KLN89_WptLight` | `wptAnnunciator` |
| MSG annunciator, P891-16 | the same (1-3, 2-5) | `L:KLN89_MsgLight` | `msgAnnunciator` |
| Approach arm, P891-17; approach active, P891-18 | the same (1-3, 2-5) | `GPS APPROACH MODE` bits 1 and 2 | `approachLamps` |
| General RS-232 out, P891-2 | 9600 baud, items every 2 s at most (IM A-8 to A-12) | the GPS SimVars of the navigation data, below | `rs232Out` |
| Fictional: what no wire carries | | `GPS OVERRIDDEN`, the vertical constants | `sim` |

The GPS SimVars of the navigation data and the RS-232 item behind each (IM A-9 to A-12):

| SimVar | RS-232 item | Note |
|---|---|---|
| `GPS POSITION LAT`, `LON` | A, B | |
| `GPS GROUND MAGNETIC TRACK` | C, magnetic, dashed below 2 kt | `GPS GROUND TRUE TRACK` is its true form: fictional, no item is true |
| `GPS GROUND SPEED` | D | |
| `GPS WP DISTANCE` | E, tenths of nm | also what a DME-type indicator shows on the self test (3-3) |
| `GPS WP DESIRED TRACK` | I, magnetic; the selected course in OBS mode | `GPS WP TRACK ANGLE ERROR` is fictional |
| `GPS OBS VALUE` | I in OBS mode | |
| `GPS WP NEXT ID`, `LAT`, `LON` | K, and the item w record marked active | |
| `GPS WP BEARING` | L, magnetic | `GPS WP TRUE BEARING`: fictional, no item is true |
| `GPS MAGVAR` | Q | |
| `GPS FLIGHT PLAN WP COUNT`, `INDEX` | w, one record per waypoint, at most 25 | |
| `GPS WP PREV …` | the w record before the active one | |
| `GPS IS APPROACH ACTIVE` | t, character c | |
| `K:GPS_OBS_ON` / `OFF` | t, character d | The KLN 89 has no LEG/OBS switch input: OBS is its own button |
| `GPS WP ETE`, `ETA`, `GPS ETE`, `ETA` | none | **not written** (section 2): `setWPTETE` and `setDestETE` do nothing, with a comment |
| `L:KLN89_Rs232OutputTransmitted` | P891-2 carries data | fictional: true while the unit transmits (section 4.3) |

The KLN 89 has no ARINC 429 (section 2), so the KLN 90B's `navData` choice of `Output.DataInterface` does not exist:
the navigation data always go out on `rs232Out`. The RS-232 output has no configuration on the KLN 89 (IM 2-61 to
2-64 have none). There is no `rmi` choice either: the bearing goes out on the OBI bus only.

Ports never fail before the failure system comes (kln89/CLAUDE.md), so they keep the shape of session 8a's
`OutputPort`: a name and `write`. `gps(port)` returns the port while `Output.WriteGPSSimVars` holds, else the null
port, as the KLN 90B's `Interconnect.gps` does, and it reads the setting at every call so that the override of
section 7 takes effect at the next write. The LVars of the real outputs (`L:KLN89_*`) never go through `gps()`, as on
the KLN 90B.

### 4.1 The writes

`KLN89BNavOutputs` (`data/NavOutputs.ts`) becomes the KLN 89's counterpart of `SensorsOut`: the setters the session 8a
left empty get their writes, and each existing write moves to the port of section 4 with its comment.

- `setToFrom`: `L:KLN89_HSI_TF_FLAGS` 0 (flagged: the lateral flag in view, no TO and no FROM), 1 (TO), 2 (FROM), -1
  (valid, neither TO nor FROM: the flag out of view and the TO/FROM window empty) on `superflag`, **with the real unit's band**
  (IM 1-4; the maintainer, 2026-12-07): TO only while the desired course is within ±85° of the bearing to the active
  waypoint, FROM only while it is within ±85° of the reciprocal, and -1 in the 10° on each side between them, where
  the real +TO/+FROM pair shows neither while the lateral flag and the superflag stay valid (the maintainer,
  2026-12-07: the flag, the superflag and the TO/FROM pair are separate pins, IM 1-3, 1-4; that the flag stays valid in
  the band follows from the deviation being valid there, the manual does not say it). The engine's own TO/FROM splits at 90° and stays as it is (the core is
  shared, and the KLN 90B's guide has no band); the band is the KLN 89's output stage. It is computed from the
  desired course (the DTK, or the OBS course in OBS mode) and the bearing to the active waypoint that the engine hands
  to the outputs in the same calculation, both true, so the variation cancels; a flagged engine (`toFrom` null) gives
  0 whatever the angles. The superflag (`GPS IS ACTIVE WAY POINT`, `GPS IS ACTIVE FLIGHT PLAN`) and the deviation stay
  valid inside the band: only the TO/FROM window is empty. The fourth state is the KLN 89's own: the KLN 90B's LVar has
  only 0, 1 and 2. 0 keeps meaning flagged and a positive value a TO/FROM indication, so an aircraft that draws its flag
  for 0 and its TO/FROM for 1 and 2 shows a clean window for -1; the aircraft document (section 10) says so. The builder finds the order of the engine's calls in `NavCalculator.setOutput` and computes the band
  where both angles are known, writing the LVar once per calculation.
- `setWpBearing`: the RMI's bearing (`bearingToActive`, magnetic with the variation at the aircraft) to
  `L:KLN89_GPS_WP_BEARING` on `obiBus`, 0 without one; the autopilot's (`bearingForAP`) to `GPS WP BEARING` and
  `GPS WP TRUE BEARING` as now.
- `setObs`: `GPS OBS VALUE`, 0 without a course. The KLN 89 drives no course pointer, so nothing else (the KLN 90B's
  `K:VOR1_SET` is an ARINC 429 output).
- `setMode`: `K:GPS_OBS_OFF` / `ON`, `GPS IS APPROACH ACTIVE` and `GPS APPROACH MODE` as the KLN 90B writes them; 3
  during the self test. While no approach mode exists (session 19) the mode is always `ENR_LEG`.
- `setAnnunTest`: writes nothing, with a comment: the lamp outputs light every lamp on the self test themselves.
- New: `setMessageLight(on)` and `setWptAlertLight(on)` on the lamp ports.
- `setPos`: the integrity warning is an ARINC 429 bit, so the parameter stays unused, with a comment saying why.
- At a power change (`onPowerChange`): the null state as now, plus the null state of the LVars: the flag, the RMI
  bearing, both lamps and `L:KLN89_Rs232OutputTransmitted` off. The LVars are written at a power-off whatever
  `Output.WriteGPSSimVars` says, as the KLN 90B's `setPoweredOff`: they are not GPS SimVars.

### 4.2 The lamps

Written by the status column in its display tick, as the KLN 90B's `StatusLine` writes them, because the flashing is
the display tick's:

- **MSG** follows the `M` prompt (3-66: on whenever the prompt is on): the same state `messagePrompt` already pulls
  from the handler, lit in the phases the prompt is lit, so flashing while a message is unread and steady while only
  read ones are listed. During the self test it is lit steady.
- **WPT** is the core's `isWptLightOn(memory.nav, blink)`: flashing before the waypoint, steady in a turn and during
  the self test (the AFMS of IM appendix B, 3-66).
- The status column owns both lamps, the self test's included. `MainPage.tick` ticks it under every full-screen page,
  the start-up pages and the message page included, and only hides it (`isVisible`), so it runs on the Self Test page
  too (checked in the code by the builder check). The rule is the KLN 90B's `StatusLine`: MSG steady while
  `isSelfTestActive`, otherwise the prompt's state; WPT through `isWptLightOn`, which is steady during the self test
  already. So the MSG lamp follows the prompt's state under the message page and every other overlay too, which is
  meant: the prompt's state does not depend on what shows.

### 4.3 `L:KLN89_Rs232OutputTransmitted`

The one LVar of the KLN 90B's failure system that the first usable version needs (the maintainer, 2026-12-07): an
EFIS or a moving map that takes the navigation data over RS-232 cannot see when the data stop, so the aircraft reads
whether the unit transmits, and aircraft developers code against it now. It follows the KLN 90B's `TransmitterStatus`
(`services/TransmitterStatus.ts`) without the failures: false at the boot and at every power change, true when the
boot ends, which is when the Self Test page shows, or the frame at a start with the engine running that skips it; a
later end in the same power-on changes nothing. The RS-232 output always carries the navigation data on the KLN 89
(section 4), so there is no routing condition. A unit disabled for hot swapping keeps the value it had, as on the KLN
90B. Fictional, on the `sim` port: no pin says whether a transmitter sends. When the failure system comes, a failed
RS-232 output clears it.

## 5. Approaches considered

1. **The KLN 89's own outputs and its own `SimVarSync`, nothing moved** (chosen). `Interconnect`, `KLN89BNavOutputs`
   and `Hardware` grow, and a new `SimVarSync.ts` reads the power, the hot-swap switch and the overrides.
2. *Move `SensorsOut` to the core with options.* Rejected: most of it is ARINC 429, the failure ports and the
   null-state passes, which the KLN 89 does not have; the shared class would be two branches, one per unit, which the
   root CLAUDE.md forbids.
3. *Move the power and hot-swap part of `SimVarSync` to the core.* Rejected: it imports the KLN 90B's page manager,
   brightness manager, flight planner sync and failure outputs. What would be left after the cuts is a few lines,
   cheaper to copy than to share.

## 6. The self test

The KLN 89 does not set `memory.nav.isSelfTestActive` yet; nothing in `kln89/src` touches it (the KLN 90B's
`SelfTestLeftPage` sets it and `SelfTestRightPage` clears it). This session adds it to `SelfTestPage`: set when the
page is shown, by the knob and after a hung boot with the engine running alike, and cleared when `Ok?` is approved;
`NavState`'s power-on reset clears it as well (the call of the design: the KLN 90B's pages do the same, and the Self
Test page leaves the overlay stack only by `Ok?` or a power-off).

**The course message after the self test** (found by the builder check): while the flag is set the engine's desired
track is 315°, and `CourseMessage` would keep it as its last track, so the first Direct To after the self test could
compare against it. `CourseMessage` records no track while `isSelfTestActive` (the call of the design), and a test
holds it.

The engine already puts the self-test values on the outputs while it is set (`NavCalculator`, the KLN 90B's rule):
distance 34.5, the deviation -2.5 nm at a scale of 5 (half scale right), FROM, the bearing 130° magnetic for the RMI
and the autopilot, the waypoint alert on, and `setMode` with `isSelfTestActive` (approach lamps 3) and
`setAnnunTest(true)`, which writes nothing on the KLN 89. The KLN 89 adds the WPT and MSG lamps lit steady.

- **The end is the approval of `Ok?`** (the call of the design, from 3-3). The installation manual's checkout has the
  lamps go out once the display has been cycled past the start-up pages (IM 2-68); that is a checkout step, not a
  statement of when the outputs change.
- **The lamps are lit on `Fail` too** (the call of the design): the KLN 89's only `Fail` is a hung database (session
  8b), not a lamp fault.
- **The engine's fixed course of 315°** stays in the core: the KLN 90B sends it as its OBS output. The KLN 89 has no
  course output, so it reaches only `GPS WP DESIRED TRACK` (RS-232 item I) during the self test. No option is added
  for it.
- **A start with the engine running** shows no Self Test page, so it has no self test, except after a hung boot,
  where the Self Test page shows and the self test runs as by the knob.
- A power-off during the self test ends it (`NavState`'s power-on reset, #400).

The calculation tick runs while the start-up pages show (kln89/CLAUDE.md, "Ticks"), so the outputs carry the values
from the first tick of the Self Test page.

## 7. Power, hot swap and the overrides: `SimVarSync`

A new `kln89/src/SimVarSync.ts`, a copy of the KLN 90B's cut down to what the KLN 89 has, polled every 100 ms by a
timer of its own, as the KLN 90B's.

### 7.1 Power

- New key **`Input.ElectricitySimVar`**, read as the KLN 90B reads it (trimmed; empty by default, which keeps the unit
  on its knob alone). With a name, the poll reads it as a bool through a new input port `power` (P892-19 aircraft
  power, P892-20 ground; IM 1-1, 2-7) and passes it to `PowerSupply.setElectricityAvailable`, which has the
  ride-through.
- A name that ends in `:<index>` takes the index from **`L:KLN89_ElectricitySimVarIndex`**, which the parser seeds
  with the index from panel.xml, as `KLN90BPlaneSettingsParser` does (the KLN 90B's `ELECTRICITY_INDEX`).
- **The poll starts when the boot is done,** as the KLN 90B builds its `SimVarSync` after the awaits of its boot (the
  call of the design, from the builder check: the Power-On page's own timer and the boot's continuation do not stop
  with the ticks, so a disable during the boot would leave a start-up running in a unit taken out). Before then the
  unit follows its knob and the engine-running start, as today; the first poll reads the power and the switch.

### 7.2 Hot swap

- **`L:KLN89_Disabled`**, read only by the poll, into `Hardware.isDisabled`, the only flag every gate reads (the
  KLN 90B's rule, #138).
- Disabling: `tickController.setEnabled(false)`, which stops the ticks and calls `onTicksStopped` (the receiver's,
  through `InputsTick`); the keyboard mode is left; with `Output.WriteGPSSimVars`, `GPS OVERRIDDEN` false, so that
  another GPS can write the GPS SimVars.
- While disabled: `KLN89B.onInteractionEvent` drops every event, the power events included (#138), so the power
  follows only the aircraft's power; a power change writes nothing to the GPS SimVars and does not claim them (#350),
  but still writes the null state of the `L:KLN89_*` outputs.
- Enabling: the ticks resume where they left off, and with `Output.WriteGPSSimVars` the claim is taken again and the
  GPS SimVars get their null state once, so that the next tick writes the real values over the other unit's.

### 7.3 The overrides

- **`L:KLN89_ObsSource`** into `settings.input.obsSource`, read by `IndicatorInputs` at its next read; seeded from
  `Input.ObsSource`.
- **`L:KLN89_WriteGpsSimvars`** into `settings.output.writeGPSSimVars`; seeded from `Output.WriteGPSSimVars`. A
  change claims or releases `GPS OVERRIDDEN` (not while disabled), and a change to on writes the null state of the GPS
  SimVars once. This makes the guard of `onPowerChange` observable ("Left for later"), and a test pins it.
  *Corrected at the close of the session (2026-12-07):* what the tests pin is the behavior, that a power cycle with
  the override off writes no GPS SimVar. The early return in `KLN89BNavOutputs.claimGps()` mirrors the KLN 90B's
  `reset()` and is redundant, since every write in it goes through `gps()`, so no test can tell it from its absence.
- The settings object is the one parsed at the boot, mutated in place by the poll, as on the KLN 90B; `Interconnect`
  and `IndicatorInputs` read it at each access.
- The parser seeds the LVars after the parse, as `KLN90BPlaneSettingsParser` does. The seeding writes the panel.xml
  values over what an earlier KLN 90B in the same flight left: both units seed at their boot, so that is the KLN
  90B's behavior too.

### 7.4 The boot's claim

The KLN 89 claims the GPS SimVars at the boot, where `KLN89BNavOutputs` is built, and writes their null state, as the
KLN 90B's `SensorsOut` constructor does (#458's reason does not apply, but the claim at the boot keeps a GPS-coupled
autopilot from following another unit's values until the first power change). This settles the entry of "Left for
later".

## 8. The constants

**The LVars take the KLN 89's own identity now** (the maintainer, 2026-12-07): only the H events stay borrowed, because
the unit cannot be operated without them; every LVar is optional, so it gets the unit's own name at once, and an
aircraft author adapts to it. That includes the two LVars of sessions 1 and 4, the power knob and the pulled inner knob
(`L:KLN89_Power`, `L:KLN89_RightScan`), which leave the borrowed list of kln89/CLAUDE.md. `LVars.ts` names every
LVar with a comment of what it is: the outputs (`L:KLN89_HSI_TF_FLAGS`, `L:KLN89_GPS_WP_BEARING`,
`L:KLN89_MsgLight`, `L:KLN89_WptLight`, `L:KLN89_Rs232OutputTransmitted`) and the writable ones
(`L:KLN89_Disabled`, `L:KLN89_ObsSource`, `L:KLN89_ElectricitySimVarIndex`, `L:KLN89_WriteGpsSimvars`). The GPS
SimVars and `K:` events are the sim's own names, not borrowed, and stay where they are written, as on the KLN 90B.

### 8.1 The unit's identity: `KLN89`

The maintainer's decision of 2026-12-07: the unit's identity in everything an aircraft or a user meets is `KLN89`,
without the B, and the package keeps `falcon71-kln89`. In this session, as a commit of its own before the outputs:

- the panel.xml instrument name `INSTRUMENT_NAME`: `KLN89` (an aircraft's panel.xml renames its instrument);
- the storage key prefix: `KLN89.<ATC MODEL>.profile_1`, which the remarks and the user waypoints share. The data saved
  under `KLN89B.` so far is not read any more and not migrated: the maintainer is the only user, and nothing is a public
  contract yet. `Storage.test.ts` holds the new prefix;
- the internal events of the pulled inner knob and of keyboard mode (`HEvents.ts`): `KLN89_Internal_*`;
- the LVars of sessions 1 and 4, `L:KLN89_Power` and `L:KLN89_RightScan`, with the new ones of this session;
- the names planned for the identity change in `BorrowedIdentity.ts` and kln89/CLAUDE.md (`kln-89`, `KLN89`).

File and class names stay as they are (`KLN89BCore`, `KLN89B.scss`, `kln89b.ttf`): they are code, not identity (the
maintainer, 2026-12-07). kln89/CLAUDE.md's rule "every key starts with `KLN89B.`" and its section "Temporary: borrowed
from the KLN 90B" change with it: only the H events and the sim names of `BorrowedIdentity.ts` and the package's
file names stay borrowed.

## 9. Storage

Nothing new is saved. The prefix changes (section 8.1), and `Storage.test.ts` follows it.

## 10. Documents

- **`kln89/docs/aircraft-interface.md`**, new: for an aircraft developer, every H event, LVar, SimVar and panel.xml key
  the KLN 89 reads or writes, what each means, and that only the H events are borrowed; the outputs the KLN 89 does not have (roll
  steering, the ARINC 429 LVars) named as such. It stands in for the wiki until the first release.
- kln89/CLAUDE.md, docs/architecture.md, the roadmap's block and "Left for later", the root CLAUDE.md's table, as every
  session closes.

## 11. Tests

At the cheapest stage that sees each behavior. The sim fake of the core records SimVar writes.

- **Unit or render:** every output of section 4 with its value and its null state; the TO/FROM 0/1/2, and the band:
  TO at 84°, -1 at 86° and at 94°, FROM at 96° between the course and the bearing, on both sides, and 0 when flagged; the RMI
  bearing magnetic; no write of the GPS SimVars with `Output.WriteGPSSimVars` off while the LVars are written; the
  MSG lamp flashing with an unread message and steady with a read one; the WPT lamp flashing before the waypoint and
  steady during the self test.
- **The self test:** on the Self Test page the outputs carry 34.5 nm, the half-scale deviation, FROM, 130°, the lamps
  and `GPS APPROACH MODE` 3; after `Ok?` they do not. A start with the engine running has no self test.
- **Power:** a loss of the electricity SimVar powers the unit off after the ride-through; a short loss during the
  start-up rides through ("Left for later"); the index override switches the SimVar read.
- **Hot swap:** the disable stops the ticks (and so calls `InputsTick.onTicksStopped`, the deferred test), releases
  the claim, drops the events; the resume claims and writes the null state; a power change while disabled does not
  claim.
- **Overrides:** `ObsSource` switches the indicator read; `WriteGpsSimvars` off stops the GPS SimVars, and on writes
  the null state once.
- **Flight:** a flight test flies a Direct To and its log holds the TO flag, the RMI bearing and the WPT lamp before
  the waypoint, the roadmap's "Done when".
- **Storage:** none (section 9).

## 12. The entries of "Left for later" under session 9

- The fixed self-test values and the lamps: section 6.
- The aircraft's power and the ride-through test: section 7.1.
- `InputsTick.onTicksStopped`: the hot-swap test, section 11.
- The guard of `onPowerChange` with `Output.WriteGPSSimVars` off: observable through the override, section 7.3.
- The claim at the boot: section 7.4.

## 13. Left to the builder

- The split of `SimVarSync` into methods, and whether `Hardware` holds `isDisabled` with a doc comment as the KLN 90B's
  does.
- The exact wording of the comments, within section 4's rule: each write names its pin, its signal and the page.
