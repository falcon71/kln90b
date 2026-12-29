# The 10 Hz navigation task and the CDI scale rules (#643, #660, #670, #671): design

Date: 2026-12-29. Branch: `fast-xtk-and-cdi-scale-643`, forked from `kln89`. Both units, almost all of it in `klncore`. Size: a project.
Status: waiting for the maintainer's approval.

Marks: **[M]** decided by the maintainer. **[call]** a call of this design, open to correction. Everything else is evidence or follows from it.

## 1. Intent

Our units work out the cross track (XTK) and the CDI scale once a second. The KLN 89's software carries the XTK forward ten times a second between
the calculations, and moves the scale smoothly by rules that differ from ours. An aircraft that crosses a leg, and an autopilot that follows
the needle, get a value that is up to a second old; and a pilot who disarms an approach sees the needle jump where the real one glides.

**Success:** the needle moves as the KLN 89 trainer's does, in both units, from one set of rules in the core.

## 2. Evidence

The trainer was read and flown on 2026-12-29. The two reports go into `docs/kln89-trainer-data/2026-12-29/` with this work: `report-643-rates.md` and
`report-643-scale.md`. "Flown" below includes runs in which the program's own code was brought to arm by setting two configuration bits. Most runs are single.

**Rates (KLN 89 trainer)**
- A slow task runs once a second: leg, course, DTK, distance, turns, sequencing, alert, and the XTK measured from the position.
- A fast task runs every 0.1 s. It does not measure the XTK. **It adds the speed of the XTK × 0.1 s to the last value.** The speed comes from the slow task.
- The fast value goes to the external needle, to NAV 1 (the needle and `Fly L/R`) and to the serial output. NAV 4's XTK field, like every other text, changes once a second.
- A new leg or course reaches the needle only at the next slow run, also after a Direct To (8 runs) and from OBS back to LEG (16 runs): a key starts no calculation. A real KLN 89B in a video does the same: its external needle steps exactly once a second while the course is turned.
- It is the unit's own code: it also ran with the take-home flag cleared and fixes fed by hand, and the program's error log names it (`NAVFAST`) among the modules of the unit's processor family.

**The KLN 90B: no direct evidence of a fast task, and none against it.** One video (CV580, 15:22) shows the XTK text of Super NAV 5 changing once per screen cycle of about 1.2 s,
together with all other fields. That is the cycle of its screen, not of its calculation. No video shows its NAV 1 needle, or an external needle, while the XTK changes. A review that looked for evidence
against the task (2026-12-29) found none, and three hints for it, none of them proof:
- The needle's filter was made faster, from 1.125 s in the KLN 90A's module to 0.24 s. The old value hides steps of one second, the new one does not, but it suits steps of 0.1 s. Less lag on approaches would explain it too.
- The KLN 89's program carries copyright years from 1992 on, so its code probably goes back to the time of the KLN 90A and 90B. Both units schedule their tasks from a 1 kHz interrupt.
- The KLN 89's fast task also works out a bank command that no output of the KLN 89 uses. The KLN 90B has a roll steering output. The trainer's own aircraft would explain it too.

**The needle's analog filter:** the KLN 90B has one of 0.24 s (its maintenance manual). For the KLN 89 it is an inference: its manual is not available, but its successor, the KLN 94, has the same processor family and
driver names, makes the deviation by pulse width, and filters it with a main time constant that works out to about 0.23 s (maintenance manual 006-15599-0001, pages 4-41 and 6-123). The KLN 89B of the video answers a step in
0.30 to 0.38 s, indicator included, which fits but does not prove it. The trainer's software smooths nothing. So the fast task did not replace the filter, and both units keep theirs.

**The scale:** section 5. Both Pilot's Guides describe it in nearly the same words, and neither says how it returns to 1.0 or 5.0 (KLN 90B 5-38, 6-1, 6-3, 6-11; KLN 89 4-41, 5-2 to 5-4).

## 3. Goals, non-goals, anti-goals

**Goals**
- The fast task and the scale rules in both units, the same **[M]**, written once in the core **[M]**.
- #660, #670 and #671 are fixed **[M]**.

**Non-goals**
- #698 (dead reckoning at a lost fix), #700 (approach arm ends with the distance) and #701 (the leg after a canceled Direct To past the MAP): other sessions **[M]**.
- The trainer's quirk that a reversed ramp jumps, because the new ramp keeps the old one's counter **[M]**.
- The trainer's smoothing of ground speed and track, its position carried forward, its RS-232 period of 2 s, and its display period of 0.2 s.
- What the trainer's end-of-turn limit reads (the fast value) **[call]**: ours keeps the value of the last calculation, at most a second older.

**Anti-goals**
- A value of one leg beside a value of another (#407): neither on a page nor in an output.
- A needle that creeps and snaps back while the sim is paused or the aircraft is parked.
- Decisions (turns, sequencing, alert, on-course state) that change because of the carried value.
- A unit's name, or a condition that stands for one, in the core.
- A tick that costs noticeably more: the fast task does arithmetic only, allocates nothing and reads no SimVar.

## 4. The fast task and the carried XTK

### 4.1 What is carried
At the end of every calculation the engine has the XTK, and now also its speed in NM per second:

`speed = ground speed / 3600 × sin(track − course)`

The course is the one the on-course state already uses (`NavCalculator.courseOfPath`): that of the active leg, of the OBS course, of the turn's circle, or for a turn of no size
the direction at a right angle to its waypoint. The positive sign is right of the course, as for the XTK.

**The speed is 0** where there is no track, no course or no XTK (flagged, self test), and where the position is exactly that of the calculation before. The receiver
holds the position while the sim is paused, but keeps the ground speed and the track **[call]**.

The state holds two values: the XTK as calculated, unchanged in name and meaning, and the **carried XTK**. The calculation sets the carried one to the calculated one, after its
decisions and together with the outputs. Each fast run then adds `speed × 0.1 s`. A power-on resets both. When the ticks stop (power off, hot swap) the speed is set to 0,
so that the first second after the return does not carry an old value.

### 4.2 The loop
`TickController` gets a fourth list, run every 100 ms, on the same conditions as the others. The 16 Hz list stays what it is: the emulation of the analog circuit **[M]**.
The carry uses fixed steps of 0.1 s, as the trainer and as our other counters do **[call]**. If the sim delays the timer, the value falls a little short until the next calculation corrects it.
Under time acceleration it covers only part of each second, and the rest is the step of today.

The calculation still writes all its outputs at once (#407). In the trainer the needle follows a new leg up to 0.1 s after the calculation; that delay is not modeled **[call]**.

### 4.3 Who reads which value

| Reader | KLN 90B | KLN 89 |
|---|---|---|
| Input of the D-bar filter (`GPS WP CROSS TRK`) | carried | carried |
| NAV 1's needle; Super NAV 1's needle (KLN 90B) | carried **[M]**, by analogy with the KLN 89 | carried |
| `Fly L/R` on NAV 1 | – | carried |
| XTK text: NAV 3 and Super NAV 5 (KLN 90B), NAV 4's row 3 (KLN 89) | calculated: the CV580 video for Super NAV 5, the same for NAV 3 **[call]** | calculated |
| `L:KLN90B_XTK` | carried **[call]**: the trainer's digital output sends the carried value too | – |
| Turns, end-of-turn limit, alert, on-course state, roll steering, VNAV | calculated | calculated |

The pages keep drawing at 4 Hz. `L:KLN90B_XTK` keeps its name, unit and sign; only its rate changes, so the contract with the aircraft holds.
The SimVars go through the ports they go through today, so a failed port and `Output.WriteGPSSimVars` act as before.

## 5. The CDI scale

### 5.1 The model
One class of the core, with its state in `NavState`:

- **The unit's step:** the widest scale the mode allows. 5 en route; in approach arm 1 within 30 NM of the airport and 5 beyond; 0.3 in approach active. LEG and OBS do not differ.
- **The automatic change:** a ramp (5.2) or the approach active law with its 5 s line (5.3). It runs on behind a scale the pilot holds. Without one the scale is settled.
- **The chosen step:** 5, 1 or 0.3. The target of a change counts as chosen when the change begins; after that the knob sets it (5.4).
- **Held:** whether the knob has taken the scale off the running change.

**The scale in use** is the chosen step while it is held or settled, else the value of the change now.

### 5.2 When the unit's step changes
- **It ramps:** in a straight line from the scale in use to the new step in 30 s, in either direction. The new step is the chosen one, and nothing is held.
- **It does not ramp** when the chosen step already is the new step, or is tighter than both the old and the new step. The chosen step stays, and the scale is settled at it.
- A change during a ramp starts a new ramp of 30 s from the scale in use.
- A change to 0.3 brings the law of 5.3 instead of a ramp.

| Case | Result | Evidence |
|---|---|---|
| En route 5 to arm within 30 NM | 5 to 1 in 30 s | flown |
| En route, 1 chosen, to arm | stays 1 | flown |
| Arm to en route (GPS APR) | ramp to 5 | flown |
| Arm with 0.3 chosen, to en route | stays 0.3 | flown |
| Arm by the button beyond 30 NM | 5, the ramp starts at 30 NM | flown |
| Arm, then beyond 30 NM again | ramp to 5; the mode stays arm, whoever armed it (#700) | read, medium |
| Active to arm (GPS APR, OBS, Direct To) | from the scale in use to 1 in 30 s | flown |
| Approach deleted in arm or active | ramp to 5 | flown for active |

### 5.3 Approach active
- **The law:** `0.30 + 0.35 × distance to the FAF` in NM, the direct distance, at most 5. Without an active FAF (or the IAF copy that is the FAF) it is 0.30. From 2 NM it equals today's.
- **At the activation,** when the scale in use is wider than the law: a straight line in 5 s to the value the law will have in 5 s at the present ground speed (its distance not below 0). Then the
  law. When it is tighter, the law applies at once. The line runs to its end when the FAF is sequenced within the 5 s (flown).
- Flying back out, the scale grows with the law, also above 1.0. After the FAF it is 0.30 while the mode lasts.
- 0.3 chosen in arm stays 0.30 (flown). The law runs behind it, held, so the knob brings it back **[call]**; for a 0.3 chosen in active that was flown.
- This replaces the narrowing from the activation's own distance and scale and the limit at 1.0 (both #163). "More abrupt" at a late switch (KLN 90B 6-11) fits the 5 s.

### 5.4 The knob (#660)
One rule, read in the trainer's program. It reproduces every click sequence flown there, in ramps of both directions, in the law, and in the settled states:

- The wheel is always 5, 1, 0.3 and wraps around. A click moves one position from the **chosen step**, or from one position wider than it while a change is running, not held, and the scale in use is wider than the chosen step.
- **The chosen step itself or a tighter position** is set at once and held.
- **A wider position** goes back to the running change, at the value it has by now, whichever position it is. Without a change it sets that position, but nothing wider than the unit's step.

| State | Tighter side, click by click | Wider side, click by click |
|---|---|---|
| Arm, ramp down to 1 | 1; 0.3; the ramp | 0.3; the ramp; 0.3 |
| En route, ramp up to 5 | 1; 0.3; the ramp | 0.3; the ramp; 0.3 |
| Arm, ramp up to 1 | 0.3; the ramp | nothing |
| Active before the FAF, and in the 5 s line | 0.3; the law | nothing |
| Settled en route at 5 | 1; 0.3; 5 | 0.3; 1; 5 |
| Settled in arm at 1 | 0.3; 1 | nothing |
| Settled in active | nothing | nothing |

Two consequences look odd and are the unit's: in a ramp up from 0.3 to 5, a click to the tighter side gives 1 at once, also while the scale in use is still tighter than 1; and in a ramp up to 1 the pilot cannot set 1 before it arrives.
The trainer's state in which no click does anything after active returned without the 5 s is taken for a leftover and not copied **[call]**.

So the jump to 0.30 of #660 stays, because it is the unit's behavior. The defects that go are that the narrowing never came back, and that the field hid it. The suggested fix of the issue is not taken;
the closing commit says why.

Each unit keeps its own turning direction: clockwise is tighter on the KLN 89 and wider on the KLN 90B, as today.

### 5.5 What shows and what goes out
- **The scale field** (NAV 1 of the KLN 89, MOD 1 and MOD 2 of the KLN 90B) shows the scale in use, no longer the step. It follows once a second and at a click. The formats stay: `4.6` and `.97` on the KLN 89, `4.60`
  on the KLN 90B.
- **KLN 89 only:** in approach active, while the scale in use is a settled or held 0.30, the colon is gone: `CDI Scale .30nm`.
- **The needles and `GPS CDI SCALING`** use the scale in use. The 30 s ramps and the 5 s line move in the fast task, the law in the calculation. `GPS CDI SCALING` is written with the needle's input, so
  the two always belong together.
- **`FCS LOC ENG` of the KLN 89** is on while the chosen step is 0.3: from the first moment of approach active, also when the pilot chose 0.3 in another mode, and off when a
  ramp out begins (flown; it fits IM 2-7). Off in the self test, as today.

### 5.6 The self test, power and the flag
- The self test shows and sends its fixed 2.5 NM left on the 5 NM scale. The unit's step is held at 5 until it ends, so an approach that arms during it starts its ramp then, as today.
- A power-on resets everything to 5 NM, settled.
- A NAV flag changes neither the scale nor the chosen step (#159), and a ramp runs on behind it. The trainer in take-home mode goes back to en route there; without the flag's timing (#698) that is not taken over **[call]**.

## 6. The modes

`ModeController` no longer writes a scale. It sets the mode; the unit's step follows from the mode and the distance, at each mode change and in each calculation.

- **#671:** when no MAP lies ahead in approach active, the unit goes to approach arm and does nothing more, so the scale ramps from 0.30 to 1.0. The trainer has no such rule, but reaches the
  same result where the case comes up there. The rule stays as the safety net it is.
- **#670:** the approach active mode remembers the first leg of the approach it became active for, as the disarm does. When FPL 0 holds another one, the unit goes to en route. The next calculation arms it again within 30 NM
  of the new airport; beyond, it stays en route. So the scale starts toward 5 for a second and then goes to 1 (flown).
- Unchanged: a GPS APR press or a Direct To the FAF before the FAF gives approach arm for one calculation, and active again (#162, #163). The scale then starts toward 1 and the law takes over.
- Approach arm when the approach is replaced stays as it is.

## 7. Where the code goes

| Part | Place |
|---|---|
| The fast loop and its period | `klncore/src/TickController.ts` |
| The fast task: carries the XTK, advances the scale, hands both to the outputs | a new class in `klncore/src/services/` |
| The XTK's speed | `NavCalculator` |
| The scale's rules and state, the knob included | a new class in the core, replacing the functions of `CdiScale.ts` and the scale's fields in `NavState` (`xtkScale`, `aprActivationDist`, `aprActivationScale`) |
| Modes | `ModeController` |
| The outputs' part: the filter input, `GPS CDI SCALING`, `L:KLN90B_XTK` | one new output method, implemented in `kln90b/src/Sensors.ts` and `kln89/src/data/NavOutputs.ts` |
| Drawing, formats, turning direction, the field's text | the units' pages and controls |

Rules that bind it: the scale's state follows "Engine state" of `klncore/CLAUDE.md` (its own type, its rule for a power-on, held by the volatile memory); every field has an initializer; no engine class imports a unit.

## 8. Approaches considered

1. **A separate 10 Hz task (chosen [M]).** It has the structure and rate of the KLN 89, and leaves the 16 Hz tick to the circuit. It costs a fourth loop.
2. Carrying the XTK in the 16 Hz output tick. Less wiring, but it mixes the software's work with the circuit's.
3. Reading the position more often and measuring the XTK each time. Not what the unit does: the needle would answer a turned course between the calculations, against the video.

For the units: the fast task in both (chosen [M]) or in the KLN 89 only. The KLN 90B has only hints (section 2); one behavior keeps the code from drifting apart.
For the scale: the trainer's rules in both units (chosen [M]) or minimal fixes in the KLN 90B, which would leave two sets of rules without evidence that the units differ.

## 9. Tests

Each behavior at the cheapest stage that can see it, with expected values worked out by hand or taken from the trainer's runs, never from the code under test:

- **Core, unit:** the fourth loop; the XTK's speed on a leg, in OBS mode, on a turn's circle, on a DME arc and in a turn of no size, on both sides; no carry at rest, paused, flagged and in the self test; that
  the decisions read the calculated value; every row of 5.2, 5.3 and 5.4 against the scale class alone, and the click sequences of the trainer's report. The trainer's numbers to hold: activated at 0.96 NM at 119 kt from 1.0, the line reaches 0.57 or 0.58 in 5 s; 1.23 NM at
  2.66 NM and 1.77 at 4.20 back out.
- **Units, render:** which page shows the carried and which the calculated value; the scale field during a ramp; the knob in both directions; `FCS LOC ENG`; the outputs with a failed port and without `Output.WriteGPSSimVars`;
  the reproductions of #660, #670 and #671.
- **Flight:** one intercept per unit, in which the needle's output has no steps of a second; the existing autopilot flights stay within their limits.
- Existing tests that pin what this design replaces (the characterizations of #160 and #163, the jump of the scale at a mode change, the constructor of `TickController`) are changed with a reference to this
  design. A test that fails for another reason is looked into, not adjusted.
- **Cost:** a throwaway benchmark of the fast task by the root `CLAUDE.md`.

**In the sim,** with the maintainer's agreement, after the build: the default autopilot on an intercept and through an approach, with `GPS WP CROSS TRK` and `GPS CDI SCALING` logged. It is a check of the
result, no condition of the merge **[call]**.

## 10. Documents

- The block of 2026-12-29 in `docs/kln89-trainer-record.md` and the two reports; it corrects the block of 2026-12-28 (the carried XTK is not measured from the carried position) and answers its open questions.
- The comments that say the software works out the deviation once a second (`TickController`, `SignalOutputFilter`, `LVars.ts` of the KLN 90B), with the evidence for each unit named, and the KLN 94's circuit. The
  sentences there that the filter's 0.24 s fits a slow update rate go: 0.24 s fits a fast one better.
- The architecture, features, decisions, aircraft interface and test documents of the three projects where they name the ticks, the scale or its field.
- The wiki page CDI--HSI, if it gives a rate for `L:KLN90B_XTK`: the text is handed to the maintainer, who edits the wiki.

## 11. Commits

One per issue, in this order, each with its tests and documents, and each with all three projects green:

1. `fixes #671`: the scale's class with 5.1 to 5.3, the modes through it, still advanced once a second.
2. `fixes #660`: the knob and the field, 5.4 and 5.5.
3. `fixes #670`: the replaced approach.
4. `fixes #643`: the fast loop, the carried XTK, and the ramps moved to it.

## 12. Left to the builder

Names of classes, methods and fields; whether the unit's step is pushed by `ModeController` or asked by the scale; how the pages get the once-a-second value of the scale field; how `FCS LOC ENG` learns of the step; the wording of comments and documents.
