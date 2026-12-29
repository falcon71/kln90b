# The 10 Hz navigation task, the CDI scale rules and the roll steering (#643, #660, #670, #671, #702): design

Date: 2026-12-29. Branch: `fast-xtk-and-cdi-scale-643`, forked from `kln89`. Both units, almost all of it in `klncore`. Size: a project.
Status: approved by the maintainer on 2026-12-29.

Marks: **[M]** decided by the maintainer. **[call]** a call of this design that the maintainer agreed to on 2026-12-29. **[new]** a call in section 7 that came later.
Everything else is evidence or follows from it.

## 1. Intent

Our units work out the cross track (XTK) and the CDI scale once a second. The KLN 89's software carries the XTK forward ten times a second between
the calculations, and moves the scale smoothly by rules that differ from ours. An aircraft that crosses a leg, and an autopilot that follows
the needle, get a value that is up to a second old; and a pilot who disarms an approach sees the needle jump where the real one glides.

The KLN 90B's roll steering command is worked out once a second too and jumps by up to 23 degrees. The maintainer always doubted that a real unit would send that. The KLN 89's software holds a roll
steering that no output of it uses, with a command that moves ten times a second.

**Success:** the needle moves as the KLN 89 trainer's does, in both units, from one set of rules in the core; and an autopilot gets a roll command that it can simply follow.

## 2. Evidence

The trainer was read and flown on 2026-12-29. The reports go into `docs/kln89-trainer-data/2026-12-29/` with this work: `report-643-rates.md`,
`report-643-scale.md` and `report-roll-steering.md`. "Flown" below includes runs in which the program's own code was brought to arm by setting two configuration bits. Most runs are single.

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

**Roll steering:** the evidence for the law is in 7.1.

**The scale:** section 5. Both Pilot's Guides describe it in nearly the same words, and neither says how it returns to 1.0 or 5.0 (KLN 90B 5-38, 6-1, 6-3, 6-11; KLN 89 4-41, 5-2 to 5-4).

## 3. Goals, non-goals, anti-goals

**Goals**
- The fast task and the scale rules in both units, the same **[M]**, written once in the core **[M]**.
- #660, #670 and #671 are fixed **[M]**.
- The KLN 90B's roll steering follows the trainer's law, with its limiter in the fast task (#702) **[M]**.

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
The carry uses fixed steps of 0.1 s, as the trainer and as our other counters do **[call]**. Under time acceleration it covers only part of each second, and the rest is the step of today.
Changed on 2026-12-30: this section said that a delayed timer only lets the value fall a little short until the next calculation. The sim delays it at every fire: read on the ground that day, the timer of 100 ms
came every 114, 133 and 147 ms (the median) at 60, 30 and 20 fps, with 9.1, 8.1 and 7.8 runs a second on average, so the ramps of the scale and the limiter of 7.3 would have been too slow all the time. The loop therefore works out from the clock how many
runs of 0.1 s are due, runs the list that often and keeps the remainder. At most five runs come at once; what is due beyond that after a stall is dropped.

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
  Changed on 2026-12-30, after the final review: the mode remembers the leg of the approach's MAP, not the first leg, and ends when FPL 0 no longer holds it. A full FPL 0 may give up the first leg
  to make room while a later one is active, and the approach is still the same one then.
- Unchanged: a GPS APR press or a Direct To the FAF before the FAF gives approach arm for one calculation, and active again (#162, #163). The scale then starts toward 1 and the law takes over.
- Approach arm when the approach is replaced stays as it is.

## 7. Roll steering (#702, KLN 90B only)

`L:KLN90B_RollCommand` is the bank an autopilot shall fly (ARINC 429 label 121). The KLN 89 has no such output, so this code stays in `kln90b`.

### 7.1 Evidence
- **The KLN 89's program holds a complete roll steering** with a valid mark, that no output of the KLN 89 uses (read; flown at 119 and 239 kt in intercepts, 90 degree turns, Direct Tos and on an arc). The wanted bank was
  worked out again from the flights: the median difference is 0.000 degrees, the largest 0.05 while it is valid.
- **It fits the KLN 90's description** in the KA 90 installation manual (006-00691-0003, page 3-73): cross track, difference of desired and actual track with heading assistance, a bank for the ground speed, turns at up to 25
  degrees. That it is the KLN 90 line's code is an inference (medium-high), and that a KLN 90B had the same numbers one of medium confidence.
- **One difference:** that manual has the bank commanded at the turn anticipation point, together with the new course. The trainer's program commands it earlier, which makes up for its limiter. The program is followed **[M]**.
- The KLN 90A probably had the output too; at which rate is not known. No video shows a flight director that a real KLN 90 drives.
- It replaces the law of 2026-10-19, which was inferred before the program was read, and the decision of that day to send the command raw **[M]**.

### 7.2 Once a second: the wanted bank
Right is positive here; the LVar stays positive to the left. `V` is the ground speed, `x` the cross track, `e` the track less the course, both of the path the navigation measures to, `w = 2π / 200 s`, `g = 9.7536 m/s²`:

`a = −2·w·V·sin(e) − w²·x`, on course plus `V² / R` of the turn or arc; `wanted = atan(a / g)`, at most 25 degrees.

- **On course** is the state the engine has already (`NavState.onCourse`, #614).
- **Off course** `x` counts at most as `0.7071 · V · 63.66 s`, which gives a 45 degree intercept, and there is no turn bank. With the track more than 90 degrees off the course: 25 degrees, the shorter way to the course; exactly opposite, left.
  This counts off course only, to the letter of the program **[M]** 2026-12-30. Where the unit steers on the next leg, that leg can lie behind while the state says on course. The unit then banks gently at first (6 to 13 degrees for about 23 s in the
  flight S10 of `rollSteering.test.ts`), and with up to 25 degrees once the state is off course. It can go the long way round (S10); at higher speeds and in most turns of no size it still goes the short way.
- **The turn bank** of an anticipated turn is on from `bank / 3` seconds of flight before the turn's lead (4.2 to 8.3 s for 12.5 to 25 degrees) and off from `bank / 3` seconds before the turn's end; `bank = atan(V² / (R·g))`, at most 25 degrees.
  It does not wait for the DTK, whose switch keeps its own roll-in. Both ends are judged anew in each calculation, so an edit that takes the turn away takes its bank too. A turn that is not anticipated has none.
- **On a DME arc** the arc's bank counts for the whole leg. After a turn onto an arc it takes over where the turn's bank goes off **[new]**.
- **The path** is the one the XTK is measured to, also during the roll-in before a turn. Two exceptions stay from 2026-10-19 **[new]**: in a turn of no size, and more than one radius from the turn's circle, the unit steers on the next leg.
- **The heading** is needed for any command (installation manual 2-69, #143), and it bridges the last second **[M]** (read and flown in some thousand calculations, 2026-12-29). `V·sin(e)` in the formula is not taken from the present track but from the one of the
  calculation before, turned by what the heading has changed since: `V₁·sin(track₁ − course) + V·sin(heading − heading₁)`, with the index 1 for the calculation before and the present course. Nothing adds up over time, so a constant drift angle cancels, and
  so does the kind of north. This is probably meant for the delay of a receiver's velocity. It changes the wanted bank by some tenths of a degree at most.
  Whether the track is more than 90 degrees off the course is judged by the present track; which way to turn then, by this value.
- **The calculation before** is remembered in every calculation, and without one the present track counts. The program remembers it only while it steers with a heading, so its first calculation after a gap uses old values for a second **[new]**.
  A heading that jumps, as a gyro that is corrected, gives one calculation with a wrong bank, as in the program; the limiter leaves little of it.

### 7.3 Ten times a second: the limiter
A fast task of the KLN 90B, after the core's, moves the command toward the wanted bank and writes the LVar:

```
error = wanted − bank
most  = 0.2 if |bank| ≥ 2 and |error| > 2, else 0.1          degrees per run
step += clamp(clamp(error, ±most) − step, ±0.015)
bank += step
```

From 0 toward 25 degrees: 0.015, 0.045, 0.09, 0.15, 0.225, 0.315, 0.415, 0.515, …; the peak is 25.20 and it has settled after 15.4 s. Nothing resets it at a leg change, a turn or a mode change.

### 7.4 When there is no command
- **0 at once, and the limiter starts again from 0** without a heading input, without a path, while the navigation is flagged, and without power **[new]**. The bus marks the word invalid there; our LVar has only 0 for it.
- **At 30 kt and less** the wanted bank is 0 and the command runs there within its limits. The program's averaging of that speed is not taken over **[new]**.
- **While the position stands still in a pause** the wanted bank and the command are held **[new]**.
- **The self test** keeps its pattern (0, 5 degrees right, 0; installation manual 2-70), outside the limiter.

### 7.5 `GPS COURSE TO STEER`
The new law has no course to steer of its own, but one follows from it: the track at which it asks for no bank, apart from the bank of a turn. That is `course − asin(w·x / (2·V))`, at most 45 degrees off the course, and the course itself
with the track more than 90 degrees off it **[new]**. As in 7.2, the latter counts off course only; on course the formula holds whatever the track **[M]** 2026-12-30. It is written once a second, and is 0 whenever there is no command, as today. The sim's own autopilot does not use it (2026-10-19).

### 7.6 What changes for an aircraft
Name, unit, sign and range stay; the peak is 25.3 degrees. The command no longer jumps. It is gentler near the leg: beside it by 0.5 NM at 120 kt it asks for about 5 degrees instead of 25, and the join takes about twice as long.
A throwaway model with a slow autopilot (3 degrees a second behind a 2 s lag) stays within 0.13 NM of a 90 degree turn at 240 kt, against 0.09 NM today. The latch, the fading and the hold at 0 of 2026-10-19 go, and with them the parts adapted from the SDK.

## 8. Where the code goes

| Part | Place |
|---|---|
| The fast loop and its period | `klncore/src/TickController.ts` |
| The fast task: carries the XTK, advances the scale, hands both to the outputs | a new class in `klncore/src/services/` |
| The XTK's speed | `NavCalculator` |
| The scale's rules and state, the knob included | a new class in the core, replacing the functions of `CdiScale.ts` and the scale's fields in `NavState` (`xtkScale`, `aprActivationDist`, `aprActivationScale`) |
| Modes | `ModeController` |
| The outputs' part: the filter input, `GPS CDI SCALING`, `L:KLN90B_XTK` | one new output method, implemented in `kln90b/src/Sensors.ts` and `kln89/src/data/NavOutputs.ts` |
| The turn the steering needs: its lead, radius, direction and end | published by `NavCalculator` in `NavState`, beside the steering path |
| The roll steering's law, limiter and state | `kln90b/src/services/`, the state in the KLN 90B's `NavPageState` |
| Drawing, formats, turning direction, the field's text | the units' pages and controls |

Rules that bind it: the scale's state follows "Engine state" of `klncore/CLAUDE.md` (its own type, its rule for a power-on, held by the volatile memory); every field has an initializer; no engine class imports a unit.

## 9. Approaches considered

1. **A separate 10 Hz task (chosen [M]).** It has the structure and rate of the KLN 89, and leaves the 16 Hz tick to the circuit. It costs a fourth loop.
2. Carrying the XTK in the 16 Hz output tick. Less wiring, but it mixes the software's work with the circuit's.
3. Reading the position more often and measuring the XTK each time. Not what the unit does: the needle would answer a turned course between the calculations, against the video.

For the units: the fast task in both (chosen [M]) or in the KLN 89 only. The KLN 90B has only hints (section 2); one behavior keeps the code from drifting apart.
For the roll steering: the trainer's law and limiter (chosen [M]); our law of 2026-10-19 behind the trainer's limiter, which would join two designs that were never one unit; or our raw law ten times a second, which changes almost nothing
in the flown path.
For the scale: the trainer's rules in both units (chosen [M]) or minimal fixes in the KLN 90B, which would leave two sets of rules without evidence that the units differ.

## 10. Tests

Each behavior at the cheapest stage that can see it, with expected values worked out by hand or taken from the trainer's runs, never from the code under test:

- **Core, unit:** the fourth loop; the XTK's speed on a leg, in OBS mode, on a turn's circle, on a DME arc and in a turn of no size, on both sides; no carry at rest, paused, flagged and in the self test; that
  the decisions read the calculated value; every row of 5.2, 5.3 and 5.4 against the scale class alone, and the click sequences of the trainer's report. The trainer's numbers to hold: activated at 0.96 NM at 119 kt from 1.0, the line reaches 0.57 or 0.58 in 5 s; 1.23 NM at
  2.66 NM and 1.77 at 4.20 back out.
- **Units, render:** which page shows the carried and which the calculated value; the scale field during a ramp; the knob in both directions; `FCS LOC ENG`; the outputs with a failed port and without `Output.WriteGPSSimVars`;
  the reproductions of #660, #670 and #671.
- **Flight:** one intercept per unit, in which the needle's output has no steps of a second; the existing autopilot flights stay within their limits.
- **Roll steering, unit:** the wanted bank against samples of the trainer's flights, on and off course, on both sides, in turns and on an arc; the limiter against the numbers of 7.3, both signs; every case of 7.4 and 7.5.
- **Roll steering, flight:** the scenarios of 2026-10-19. Their bounds against the controller before that day end. In their place: the join without overshoot, one turn direction while the track is more than 90 degrees off, within 0.1 NM of a turn at
  120 kt and 0.15 NM at 240 kt, no jump of the command above 0.2 degrees, and the trainer's own flights as a reference for the times.
- Existing tests that pin what this design replaces (the characterizations of #160 and #163, the law of 2026-10-19, the jump of the scale at a mode change, the constructor of `TickController`) are changed with a reference to this
  design. A test that fails for another reason is looked into, not adjusted.
- **Cost:** a throwaway benchmark of the fast task by the root `CLAUDE.md`.

**In the sim, before the merge [M]:** a test version in the maintainer's Community folder, and a short prepared flight that is read through the debugger. The aircraft is the A2A Aerostar 600 with the maintainer's Aspen mod, which reads
`L:KLN90B_RollCommand` for its GPSS. The mod switches `L:KLN90B_HeadingInput` on by itself, because an EFIS sends its heading.

- With GPSS: an intercept, two turns and a Direct To, with the command, the bank and the cross track logged.
- On the needle: an intercept and an approach through arm and active, with `GPS WP CROSS TRK` and `GPS CDI SCALING` logged.
- The log runs ten times a second for this. The flight goes into `kln90b/docs/sim-flight-record.md`.

## 11. Documents

- The block of 2026-12-29 in `docs/kln89-trainer-record.md` and the two reports; it corrects the block of 2026-12-28 (the carried XTK is not measured from the carried position) and answers its open questions.
- The comments that say the software works out the deviation once a second (`TickController`, `SignalOutputFilter`, `LVars.ts` of the KLN 90B), with the evidence for each unit named, and the KLN 94's circuit. The
  sentences there that the filter's 0.24 s fits a slow update rate go: 0.24 s fits a fast one better.
- The architecture, features, decisions, aircraft interface and test documents of the three projects where they name the ticks, the scale or its field.
- The trainer record's block of 2026-10-19: the slow build-up of the intercept and the delay before turns are the program's law and limiter, not the aircraft, and "no roll-in" holds for the DTK only.
- The wiki pages CDI--HSI, if it gives a rate for `L:KLN90B_XTK`, and Autopilot, which describes the old law: the texts are handed to the maintainer, who edits the wiki.

## 12. Commits

One per issue, in this order, each with its tests and documents, and each with all three projects green:

1. `fixes #671`: the scale's class with 5.1 to 5.3, the modes through it, still advanced once a second.
2. `fixes #660`: the knob and the field, 5.4 and 5.5.
3. `fixes #670`: the replaced approach.
4. `fixes #643`: the fast loop, the carried XTK, and the ramps moved to it.
5. `fixes #702`: the roll steering.

## 13. Left to the builder

Names of classes, methods and fields; whether the unit's step is pushed by `ModeController` or asked by the scale; how the pages get the once-a-second value of the scale field; how `FCS LOC ENG` learns of the step; the wording of comments and documents.
