# The aircraft's emergency battery (#711)

Written on 2026-12-31 on the branch `emergency-battery-711`, from the brainstorming with the maintainer on that day. Pages: `3-67` is the
*KLN 89/89B Pilot's Guide*, `IM 2-63` the KLN 89/89B Installation Manual, `KLN 94 MM 4-24` the KLN 94 Maintenance Manual (the successor).
A file named without a path is in `kln89/src/`.

Every rule carries its evidence: **[IM]**, **[KLN 94]**, **[T-run]** seen in the trainer, **[T-read]** read in the trainer's program,
**[M]** the maintainer's decision, **[I]** inferred here, with the reason.

## 1. Intent

An aircraft can have an emergency battery that supplies the KLN 89 when its circuit has no power or too little voltage. It is a part of the
aircraft and of its normal operation, not of the KLN 89's failure simulation, so it is built now [M]. With it, a KLN 89 goes on navigating
through an electrical failure of the aircraft, and switches itself off after a normal shutdown instead of draining the battery.

**Goals**

- The unit runs on the battery when the circuit is lost, without a restart.
- What the real unit shows: the message, the power-off prompt, the second screen of SET 10.
- An aircraft without an emergency battery behaves as before.

**Non-goals**

- A failure of the battery, its charge or its ageing: the aircraft's simulation has these.
- The internal lithium battery (`Internal Battery Low`, `User Data Lost`): the failure system, after the first release.
- The maintenance pages. MNT 1's two settings are `panel.xml` keys since #710.
- The KLN 90B. None of its manuals names an aircraft emergency battery.
- A power-off at a voltage below the 11 V of IM 1-1 without a battery. The circuit's SimVar decides that, as today.

**Anti-goals**

- A changed behavior of the released KLN 90B. Its tests and the core's `PowerSupply` tests pass unchanged.
- A prompt or message in an aircraft without the battery, also not during the ride-through.

## 2. Evidence

- **MNT 1, third page** [IM 2-63]: emergency battery yes or no, and the bus voltage below which it is used. The battery is not from the
  manufacturer. The program's default is 10.2 V, 0 to 33.0 V in steps of 0.1 V [T-run].
- **The wiring** [IM 2-57, 2-7]: the power pin (P892-19) and the pin that measures the bus voltage (P892-18) are joined behind one 5 A
  breaker. With the circuit off the unit measures 0 V. No pin tells the unit that it is on the battery.
- **The trainer's program, `KLN 89B GPS ORS 02`:** the MNT 1 fields work, and the second screen of SET 10 follows them after a relaunch as an
  installed unit [T-run]. The message `Using Emergency Battery` and the power-off prompt are there without a caller, and so is the documented
  `Low Bus Voltage`: the port to Windows seems to have no power monitoring. So the missing callers say nothing about the real unit. **What
  starts the message and the prompt is not known from the program.**
- **The KLN 94** [KLN 94 MM 4-24]: with an emergency battery and a lost bus the host processor asserts a line that shuts the unit down, to
  save the battery. The unit starts again when the monitored bus is back, or when the power switch is cycled.
- The pilot's guides of the KLN 89 and the KLN 94 mention none of it.
- The maintainer ruled on 2026-12-31 that the message and the prompt are built with inferred triggers, an exception to the ruling of
  2026-12-11 that a program text without a known trigger is not built [M].

## 3. Terms

- **Circuit on:** `Input.ElectricitySimVar` reads true.
- **Measured voltage:** 0.0 V while the circuit is off [IM 2-57], otherwise what `Input.BusVoltageSimVar` reads. **0 V is a reading like any other**
  [T-run, M: 2026-12-31]. This ends the ruling of 2026-12-09 that 0 V or less, or more than 99.9 V, is no reading. Only a value that is no number is
  none; it counts as 0 V.
- **Battery installed:** `Input.EmergencyBattery.ElectricitySimVar` has a name. **Battery supplies:** it is installed and reads true.
- **On the battery:** the battery supplies, and the circuit is off or the measured voltage is below `UseBelowVoltage` [IM 2-63].
- **Bus lost:** the measured voltage is 3.0 V or less [T-run: 3.0 V kept the prompt, 3.1 V canceled it].
- **An aircraft with an emergency battery must name a voltage SimVar that it drives.** With one that always reads 0 (as the Duke's avionics bus does)
  the unit takes the bus for lost, prompts after every power-on and goes off unless somebody answers. `panel.xml` and the aircraft
  interface say so.

## 4. Behavior

### 4.1 Power

1. The unit is supplied while the circuit is on **or** the battery supplies. A change from one to the other is not a power interruption: no
   power event, no ride-through, no power cycle.
2. With both gone the core's ride-through of 1.5 s runs as today, then the unit is off. Either source back within that time ends it.
3. A battery that is flat while the circuit is on with a low voltage changes nothing: the unit runs on the circuit, without the message.
4. **Shut down:** after the prompt has run out, the unit is off although its knob is on and the battery supplies. It is a normal power-off:
   the power event, the time off and the saved state are those of any power-off, and `L:KLN90B_Power` stays true, because it is the knob.
5. A shut-down unit starts again [KLN 94]
    - when the bus is back: the circuit is on and the bus is not lost by section 3, or
    - when the knob is turned off and on, on whatever source supplies it then.
   Each is a normal power-on with the start-up pages.
6. A unit whose circuit is off can be switched on by the knob on the battery alone [KLN 94].

### 4.2 The message

`Using Emergency Battery`, a lasting message (`FlagMessage`): listed while the unit is on the battery, gone when it is not, unread again at
the next time. It is computed once per calculation without a delay [I: the setting `Use Bat` has no delay of its own on MNT 1, unlike the bus
monitor's on MNT 4]. Its text wraps on the message page as `*Using Emergency` / ` Battery` [T-run].

### 4.3 The power-off prompt

```
*  Turning Power Off  *
*    in 30 Seconds    *
* Press Any Button to *
*      Remain On      *
```

1. **Start** [I]: the unit is on the battery and the bus is lost. A bus that is only low (above 3.0 V) starts none: the program cancels the
   prompt above 3.0 V, so it cannot be meant for that.
2. **Count** [T-run]: from 30 down in steps of one second, two digits with a leading zero (`09`). At `00` the unit shuts down (4.1, 4).
3. **The bus is back** (above 3.0 V): the prompt goes, and the screen beneath is as it was [T-run].
4. **Any button or knob** [T-run for each]: MSG, OBS, ALT, NRST, D->, CLR, ENT, CRSR, both knobs both ways, and the inner knob pulled or
   pushed. The prompt goes, and the unit stays on. It does not come back while the bus stays lost; after the bus was back, the next loss
   starts a new one [I].
    - **The input is swallowed** [T-run]: MSG opens no message page, a knob changes no page, ENT acknowledges no start-up page. The pulled
      or pushed inner knob keeps its new position, because it is a real knob.
    - **OBS also acts** [T-run]: it ends the prompt and does what OBS does on the page beneath, so nothing on a start-up page.
    - The power knob acts as always. The GPS APR switch is no button of the unit [I]: it goes to the mode controller and leaves the prompt.
5. **A power-on with a lost bus** starts the prompt as well [I]: one rule, and the battery is saved also when nobody is there. The pilot who
   wants the unit on answers once.
6. **Where** [T-run]: over every page, the message page and the start-up pages. It does not show over the logo, the animation and the Power-On
   page: there it waits without counting, and starts with 30 on the first start-up page.
7. **Navigation, outputs and messages go on under it** [T-run for the calculations and a new message; the lamps T-read]. The count is one step
   per calculation [T-run], so it needs no clock of its own.
8. **It counts in a paused sim too,** as everything in the unit does: the sim's time and the unit run on in both kinds of pause
   (`kln90b/docs/sim-flight-record.md`, 2026-11-02), and no signal tells a pause from an aircraft at rest.

9. **The page beneath comes back exactly as it was,** an open entry and its cursor included [T-run on the APT, ALT, FPL and CAL pages]. Not
   copied: in the trainer an open waypoint entry on FPL 0, FPL 1 and the Direct To page is kept but stands blank until the next knob click. It
   looks like a missed redraw, and nothing shows that the real unit has it (a call).

### 4.4 SET 10

- **First screen:** `Bus Volt` shows the measured voltage as the trainer does [T-run], in every aircraft: `0.0V` at 0 V, so also with the circuit off,
  and never dashes. The number stands right-aligned in cells 11 to 14 with one decimal, rounded; one that is too long loses the decimal (`100V`,
  `-10V`), and a value that rounds to zero from below shows `0.0V`.
- **`Low Bus Voltage`** follows the measured voltage, 0 V included [I: the guide's rule has no exception, 3-67]. So it comes after its delay when the
  circuit is off and the alert is on, and also in an aircraft whose voltage SimVar always reads 0, once the pilot turns the alert on; it is off by
  default. Both messages can be listed together.
- **Second screen**, only with a battery installed [T-run]:

```
page area   0000000000111111
            0123456789012345
row 0      | EMERGENCY BAT  |
row 1      |                |
row 2      | Use At 10.2 V  |
row 3      |                |
```

  The page id is `SET+10` on both screens. The value is `UseBelowVoltage`, right-aligned in cells 8 to 11 with one decimal (`Use At  9.5 V`,
  `Use At  0.0 V`), and cannot be edited. CRSR puts the cursor on the mode field, the screen's one stop, and the knobs then do nothing in Leg
  mode. With the cursor off the inner knob walks SET 9, both screens of SET 10 and SET 11, and back from SET 11 to the second screen. The
  outer knob comes back to the first screen.

## 5. Approaches

Where the power logic lives (the maintainer picked the first, 2026-12-31):

1. **A KLN 89 subclass of the core's `PowerSupply` (picked).** The core opens one point for a subclass; the second source, the shutdown and the
   restart are KLN 89 code. The KLN 90B is unchanged. The cost: the unit's power logic is in two files.
2. **Both in the core's `PowerSupply`.** One place for all power logic. The cost: the core has a feature only one unit has.
3. *Dropped:* the poll tells the power supply that the electricity is gone after the countdown. No core change, but the unit goes off 1.5 s
   late, and the poll does not see the knob, so a knob turned off and on could not start the unit again.

## 6. Parts

- **`klncore/src/PowerSupply.ts`:** `refreshPowerState` becomes callable for a subclass, and what decides *powered* becomes a protected method
  that a subclass can narrow. No other change, and no word of a battery in the core.
- **`BatteryPowerSupply.ts` (new), the subclass:** takes both sources from the poll and passes *circuit on or battery supplies* to
  `setElectricityAvailable`; keeps the shut-down state, which `shutDown()` sets and the knob's off position or `busReturned()` clears.
- **`data/EmergencyBattery.ts` (new), a calculation tickable right after `BusMonitor`:** holds *on the battery* and *bus lost*, the message's
  flag, and the prompt's state (none, counting with its seconds, answered). Its state is of the power-on: a power-off clears it.
  **At zero it only asks for the shutdown,** which happens after the calculation has finished, at most one poll of 100 ms later. `tickCalc` runs its
  whole list without looking at the power, so a power-off inside it would let the navigation write its outputs, and in OBS mode the sim's OBS
  mode (#632), over the null state of the unit that has just gone off. Pure logic over functions passed in, so that a unit test can drive it without a boot.
- **`data/BusMonitor.ts`:** the measured voltage of section 3 in place of the raw reading; its reading is never null any more.
- **`SimVarSync.ts`:** the poll of 100 ms also reads the battery's SimVar, and only while the unit is shut down the bus voltage, because the
  calculations that read it otherwise do not run then. It carries out the shutdown the battery asked for.
- **`LVars.ts`, `data/NavOutputs.ts`:** the LVar of section 9.
- **`pages/PowerOffPromptPage.tsx` (new):** the full-screen page. It shows above the frame **and** above the overlay stack of `MainPage`, in a
  slot of its own, so that the pages beneath keep their stacks and state, also when one of them changes its stack while the prompt shows. What
  asks whether a full-screen page covers the page area (the keyboard mode, `VnavAlert`, `Press ALT To Set Baro`) counts the prompt as one. It
  ends keyboard mode.
- **`pages/Set10Page.tsx`:** the number format of the first screen and the second screen.
- **`settings/KLN89BPlaneSettings.ts`:** the comments; a battery without `Input.ElectricitySimVar` is a reported problem and counts as not
  installed [I: without that key the unit's circuit is always on, so the battery could never be used].
- **`cfg/panel.xml`** tells the aircraft developer that this is uncommon [M]: *an emergency battery that supplies the unit when the bus is lost. An
  aftermarket part of the aircraft, not available from the unit's manufacturer (IM 2-63), and an uncommon installation: leave it empty unless the
  aircraft really has one. Needs an `Input.ElectricitySimVar` and a `BusVoltageSimVar` that the aircraft drives.* `docs/aircraft-interface.md` says the same.
- **Docs in the same commit:** `docs/aircraft-interface.md` (the keys leave "for the failure simulation"; how an aircraft
  wires the battery), `docs/features.md`, `docs/decisions.md` (0 V is a reading, in place of the ruling of 2026-12-09), `docs/architecture.md` and its brief, `docs/roadmap.md` ("Left for later", the
  message table). The checks of 2026-12-31 are in `docs/kln89-trainer-record.md` already.

## 7. Tests

- **Unit:** `EmergencyBattery` (each condition of section 3 at its edge: 3.0 and 3.1 V, just below and at `UseBelowVoltage`, a flat
  battery, 0 V with the circuit on; the count; answered and lost again), `BatteryPowerSupply` (change of source without a power event, both gone, shut
  down, both ways back, the power knob during the count), `BusMonitor` with the circuit off, the parser.
- **Render:** a unit in a flight that loses its circuit stays on and keeps its page, plan and fix; the prompt's screen; each input that answers
  it, OBS with its action; the return of the page beneath with an open entry; the power-off at zero with the knob LVar still true and the outputs
  left in their null state, also from OBS mode; the start when the bus is back and by the knob; the
  prompt over a start-up page; both SET 10 screens and the knob through them; the message on the message page.
- **An aircraft without the battery:** the present tests of `Power.test.ts` and `Set10Page.test.ts` pass unchanged but for those that hold 0 V as no
  reading (one here, one in `BusMonitor.test.ts`), which now hold the trainer's display and the message. A lost circuit shows
  neither the message nor the prompt in the 1.5 s before the unit goes off.
- **KLN 90B and core:** all tests pass unchanged; the core gets a test of the new point with a subclass of its own.

## 8. Cost

One more bool SimVar read per poll of 100 ms, only with a battery installed, and one comparison per calculation. Nothing to measure.

## 9. An LVar for the battery's load (a call, for the maintainer to confirm)

`L:<prefix>EmergencyBatteryInUse`, bool, fictional: true while the unit is on and on the battery, false otherwise. Written at each change and at a
power-off.

The sim drains a battery by the load of the circuits on it. After the prompt has switched the unit off, an aircraft cannot see that:
`L:KLN90B_Power` is the knob and still on, so a sim battery would go on draining, which the prompt is there to prevent. The aircraft uses the LVar
for the load only. `EmergencyBattery.ElectricitySimVar` must go on saying whether the battery *can* supply, or the unit could not take it over.

## 10. Left to the builder

The names, the slot's form in `MainPage`, how `Set10Page` changes its cursor stops between the screens, and how the two new classes reach each
other, as long as section 4 holds and no import cycle comes in.
