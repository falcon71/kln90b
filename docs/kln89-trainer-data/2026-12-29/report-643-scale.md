# The CDI's scale in the KLN 89's program (kln90b #643, #660, #671), 2026-12-29

**Later findings:** the knob rule of section 4 is overtaken by the part "Round three" at the end, and the final wording of the rule is in
the record's block of 2026-12-29.

The record's block of 2026-12-29 is in [../../kln89-trainer-record.md](../../kln89-trainer-record.md). The tools, scripts and logs named
by run labels stay with the trainer's local files and are not in this repository.

Local trainer, hidden instances at speed 6 (the rates at speed 2), the original data base, KAUW's VOR/D 12 (FAF `HENNIf`, MAP `MA12m`), 119 kt.
READ = read in the program. RUN = seen in a run.

**How the runs were made possible.** The trainer never arms by itself, because its take-home configuration skips the approach logic. A tool of the trainer's local files
sets the two configuration bits and lets the timer count the ramp, as the unit's timer does (nothing calls that counter in the PC program). **After that all changes of mode and
scale below were made by the program's own code**, from the position, the plan and the keys. Extra forcing is named where used: GPS APR is a byte in memory, the lost fix is a
cleared fix with the take-home flag off. Take-home mode skips the RAIM checks before approach active.

## 1. The model

- Steps: 0 = 5 NM, 1 = 1 NM, 2 = 0.3 NM. The unit has a step of its own (0x6AE8A8), the pilot has a chosen step (0x6AE8A4), and there is the scale in use (0x6AE884).
- The mode sets the unit's step once a second (0x40EC28 with 1): en route 0, arm 1 (but 0 beyond 30 NM), active 2.
- **When the unit's step changes, the scale ramps from the scale in use to the new step in 30 s, in every direction.** No change of mode jumps, except where the law below takes over at once.
- **No ramp** when the chosen step is already the new one, or when it is tighter than both the unit's old and new step: the pilot's choice stays.
- Approach active has a law instead of a ramp (section 2).

| From, to | Trigger | Jump or ramp | Evidence |
|---|---|---|---|
| En route, 5 NM, to arm inside 30 NM | by itself, or GPS APR | ramp to 1.0 in 30 s, linear, 0.133 NM/s | RUN s1, high |
| En route, 1.0 chosen, to arm | same | nothing changes | RUN s3, high |
| En route, 0.3 chosen, to arm | same | stays 0.3 | READ |
| En route to arm beyond 30 NM | GPS APR | stays 5; the ramp starts inside 30 NM | RUN s1, high |
| Arm, armed by itself, moved beyond 31 NM | distance | back to en route, ramp to 5.0 in 30 s | RUN s3 (moved by memory), high |
| Arm, armed by the button, beyond 30 NM | distance | stays armed, ramp to 5.0 | READ, medium |
| Arm to en route | GPS APR | ramp to 5.0 in 30 s | RUN s1, s3, high |
| Arm to en route, 0.3 chosen in arm | GPS APR | **stays 0.3** until the knob | RUN s3, high |
| Arm to active | 2 NM before the FAF | 5 s, then the law | RUN, 10 flights, high |
| Active to arm | GPS APR past the FAF | ramp 0.3 to 1.0 in 30 s | RUN s4, high |
| Active to arm | OBS key, before and past the FAF | ramp from the scale in use to 1.0 in 30 s | RUN s2, s4, high |
| Active to arm | Direct To the missed approach waypoint | ramp 0.3 to 1.0 in 30 s | RUN s3, high |
| Active stays active | Direct To the FAF inside 2 NM and within 112 degrees | nothing changes | RUN s2, high for this case |
| Active to en route, then arm a second later | another approach loaded over it | ramp toward 5 for one second, then toward 1.0 | RUN s3, high |
| Active to en route | approach deleted | ramp to 5.0 in 30 s | RUN s4, high |
| Active to en route | navigation flagged without the approach's integrity flag | ramp to 5.0 in 30 s | RUN s2, high for take-home |
| Active stays active | flagged with the approach's integrity flag (0x4A0022, set by hand) | the law goes on | RUN s3 + READ |

Notes:
- **GPS APR in active before the FAF** goes to arm for one second and back to active at the next calculation while the conditions hold (RUN s2). With a real receiver the RAIM checks come first (READ), so it takes longer or fails.
- A disarmed approach can arm by itself again after the aircraft was more than 31 NM away (0x4A0084, READ, medium).
- **A quirk:** a new 30 s ramp does not reset the counter of a ramp that is still running. Disarmed 16 s into the ramp down, the scale jumped from 2.87 to 4.05 NM and went on from there (RUN s3). Armed again 8 s into the ramp up it
  jumped from about 2.2 to 1.8. It looks like a program error.
- When the plan loses the FAF in active (deleted, replaced), the scale drops to 0.30 for up to one second, because the law then has no distance, and the ramp starts from there (RUN).

## 2. Approach active

- **The law:** scale = 0.30 NM + 0.35 x distance to the FAF, while the FAF (or the IAF that is the FAF) is the active waypoint. Otherwise 0.30.
- **The distance is the direct one to the FAF**, the value of the distance field. RUN s5, 1.2 NM beside the leg: direct 1.558, along the leg 0.991, scale 0.845 = 0.30 + 0.35 x 1.558.
- At 2 NM the law gives 1.0. So **the usual activation is the same as ours**: 1.0 at 2 NM to 0.30 at the FAF.
- **The 5 s:** when the scale in use is larger than the law, the scale goes in a straight line in 5 s to the value that the law will have in 5 s at the present ground speed. Then the law takes over.
  - Activated at 0.96 NM with 1.0: 0.94, 0.86, 0.79, 0.71, 0.63, then the law at 0.57 (RUN s2).
  - Armed at 1.33 NM with 5.0: 4.2, 3.4, 2.5, 1.6, 0.8, then the law at 0.71 (RUN s2).
  - So a late activation does not spread the change over the distance left, as ours does.
- When the scale in use is smaller than the law, there are no 5 s. With 0.3 chosen in arm it stays 0.30 through active (RUN s2). After a second in arm from 0.30 the law came back without the 5 s: 0.30, and 0.66 two seconds later (RUN s2).
- **Back out beyond 2 NM:** active stays, and the scale grows with the law: 1.23 at 2.66 NM, 1.77 at 4.20 (RUN s2). **There is no limit at 1.0;** the limit is 5.0 (READ).
- **After the FAF:** 0.30, also past the MAP, for as long as active lasts (RUN s2, to 2.3 NM past the MAP).

## 3. Rates and readers

- A ramp and the 5 s change the scale about every 0.1 s (0x40E9F4, RUN s3). The law changes it once a second, with the distance.
- **D-bar:** the scale in use, at the next fast run. **NAV 1's needle:** the scale in use when it is drawn, up to 10 a second. **The `CDI Scale:` field:** the scale in use, once a second (RUN s3, 0.98 s).
- **RS-232:** the scale has one getter, called only by NAV 1, so the message does not send it (READ, high).
- **Discrete "0.3 NM scale"** (0x200): on whenever the chosen step is 0.3, so from the first moment of active although the scale is still 1.0, and also when the pilot chooses 0.3 in any mode. It goes off
  when the ramp out starts (RUN, high). It agrees with the installation manual (2-7).
- **Arm and active** follow the mode, once a second (RUN).

## 4. The knob on the field (#660)

- **The field shows the scale in use, also in a ramp:** `CDI Scale:4.6nm`, `CDI Scale:.97nm`. Below 1 NM it has two decimals. In active, once the scale is settled at 0.30 or was put there by the knob, the colon goes: `CDI Scale .30nm`.
- **A step to a tighter scale, or onto the step the ramp is going to, sets that scale at once and holds the ramp.** Armed, at 4.2 NM: one click clockwise gave 1.0 (RUN s1).
- **A step to a wider one takes up the ramp again** at the place where it would be by now: counter-clockwise from 1.0, 5 s later: 3.2 NM and on down (RUN s1). When the time is over it is the unit's step.
- During a narrowing ramp the knob counts from the step before it (5 in the ramp to 1.0, 1.0 in active). That is why one click clockwise ends the ramp, and one counter-clockwise during the ramp to 1.0 gave 0.3 (RUN s1).
- The unit's step is the widest that can be chosen. In arm inside 30 NM the wheel is 1.0 and 0.3 (RUN), beyond 30 NM and en route 5, 1.0, 0.3 (READ, en route RUN).
- **In active, before the FAF** (RUN s2, s4):
  - one click clockwise: **the scale jumps to 0.30 and stays there**; the field reads `.30nm` without the colon;
  - the next click, either way: **the law comes back at once** (0.30 to 0.85);
  - a click counter-clockwise during the narrowing: nothing changes.
  - During the first 5 s it is the same (one RUN: clockwise, then back to the law).
- **So the jump of #660 is what the KLN 89 does.** What differs in ours: the narrowing does not come back with the next click, and the field shows 0.30 all the time.

## 5. #671

- The KLN 89 ends approach active past the MAP by GPS APR, OBS, or a Direct To, always with **the ramp from 0.30 to 1.0 in 30 s, not a jump** (RUN s3, s4).
- **There is no rule "the MAP is not ahead"** in the program (READ, high). In Leg mode without a Direct To, active stays active wherever the aircraft is.
- The steps of the issue: past the MAP, Direct To, CLR, ENT with no Direct To active changed nothing. The leg stayed `HENNIf` to `MA12m`, active, 0.30 (RUN s2, once). With a Direct To active, canceling it brought back the same leg,
  in arm at 1.0 (RUN s3, once, 2.5 NM past the MAP). So our leg MAP to the holding point does not come up there.
- Another approach loaded so that its MAP is behind: arm after a second, and the ramp to 1.0 (RUN s3).

## 6. Flag, power, OBS

- **Flag:** see the table. While flagged the D-bar word is centered, but the scale goes on changing (RUN). Once the flag is gone the unit arms again by the usual rules (READ).
- **Power:** 5 NM after the start; 1.0 chosen before was not kept (RUN s3, one relaunch, which is off and on; a short interruption was not tested).
- **OBS:** it ends active; en route and in arm it does not touch the scale (READ; active RUN). Back in Leg inside 2 NM of the FAF, active comes back, with the 5 s; past the FAF it does not (RUN s2, s4).

## 7. Correction to round one: a low-pass behind the D-bar word?

**Nothing in the program settles it, and nothing hints at a filter in the software.**
- The word is written in one step, only when it changes. The driver that takes it is missing from the PC program: 0x6AE8BC, the word plus the calibration, is written and never read.
- The calibration page (0x40F11A) sets only an offset, up to 69 counts either way, for the zero. There is no gain, rate or time constant.
- The self test writes its half scale once, without a waiting time or a read-back (0x4279F8).
- The word is worked out as a **percentage** of its range: 50 % plus 0.1395 % per unit. That would fit a pulse-width output, which needs an analog low-pass to become a voltage, and just as well a 12-bit converter. Low confidence; I would not build on it.
- The units of round one are most likely millivolts: 150 at full scale, limited at 300, which is the installation manual's range (1-3).
- So the 0.30 to 0.38 s of the video arises behind the word: in the unit's output circuit, the wiring or the indicator. The program cannot say which. It does argue against a digital smoothing task in the software read here.

## What contradicts our code

| Ours | The KLN 89's program |
|---|---|
| Every way out of active and arm sets 1 or 5 at once (`armApproachPressed`, `deactivateApproach`, `forceSwitchToEnrObsMode`, `tick`) | a ramp of 30 s from the scale in use |
| Disarming always gives 5 | 0.3 chosen in arm stays |
| `adjustXtkScaleArm`: steps of 4/30 NM a second, also from 1 < scale < 5 | the same rate from 5; from another value always 30 s |
| `adjustXtkScaleActive`: the change spread over the distance at the activation | fixed law, 5 s to reach it |
| `Math.min(..., 1)` when moving back out (#163) | no limit at 1.0 |
| `xtkScale == 0.3` ends the narrowing for good | the next knob click brings the law back |
| `shownScale`: the field shows the step | the field shows the scale in use |
| MAP not ahead ends active | no such rule |
| Any Direct To ends active | one to the FAF inside 2 NM, within 112 degrees, does not. The guide (5-3) says a Direct To cancels it |
| Arm lasts as long as the approach is in FPL 0 | armed by itself, it ends beyond 31 NM |

## Not settled

- Everything that needs the RAIM checks: how long GPS APR before the FAF really leaves active, and when the integrity flag comes. Read in part, not run.
- An approach with an IAF that is the FAF, an arc into the FAF, and km units were not run.
- The quirk of the running counter was seen; whether a real unit shows it is not known.
- The KLN 90B: no evidence here.

Runs are single unless a count is given.

## Round three: the knob in the remaining cases, and OBS back to Leg

CW = one click clockwise, CCW = counter-clockwise. "Resumes" = the scale is where the ramp would be by now. All RUN with the program's own code (s7), except where READ is said. The field showed the
scale in use in every reading, up to a second old.

### The rule for the positions (READ in 0x43A8A2, 0x40EF84, 0x40EC28; it fits every run of all rounds)

**The wheel is always 5, 1.0, 0.3 and wraps. The knob starts at the chosen step, but one position wider while a ramp runs that narrows.** **A position that is the target of the ramp or tighter is set at once and
holds the ramp; a wider position resumes the pending ramp or the law, and without one it sets that step, but never one wider than the unit's.**

A ramp's target counts as the chosen step. The scale at the moment of the click plays no part.

### 1. Out of active at 4 NM, down to 1.0 in arm

GPS APR at 1.70 NM gave a ramp down to 1.0 in 30 s, 0.023 NM/s. OBS gave the same ramp (not clicked). The knob starts at 5.

| Clicks | Scale after each |
|---|---|
| from 1.6: CW, CW, CW, CW, CW | 1.0, 0.30, 1.53 (resumes), 1.0, 0.30 |
| from 1.6: CCW, CCW, CCW, CCW, CCW | 0.30, 1.57 (resumes), 0.30, 1.50, 0.30 |
| from 1.6: CW, CCW, CCW, CW | 1.0, 1.57 (resumes), 0.30, 1.50 (resumes) |

So 1.0 and 0.3 are both there, with the running ramp as the third position.

### 2. Ramps that widen

| Ramp | Clicks | Scale after each |
|---|---|---|
| 0.3 to 5 en route, clicked at 0.63 | CW, CCW, CW, CCW | **1.0 at once, wider than the scale in use**; 0.90 (resumes); 1.0; 1.35 |
| 0.3 to 5, clicked at about 1.0 | CW x 5 | 1.0, 0.30, 1.50 (resumes), 1.0, 0.30 |
| the same | CCW x 5 | 0.30, 1.28 (resumes), 0.30, 1.73, 0.30 |
| 0.3 to 5, clicked at about 2.0 | CW x 5 | 1.0, 0.30, 2.51 (resumes), 1.0, 0.30 |
| the same | CCW x 5 | 0.30, 2.20 (resumes), 0.30, 2.67, 0.30 |
| 0.3 to 1.0, active to arm, clicked at about 0.39 | CW x 4 | 0.30, 0.43 (resumes), 0.30, 0.50 |
| the same | CCW, CCW, CW, CCW | nothing, nothing, 0.30, 0.50 (resumes) |

In the ramp to 1.0 the knob starts at 1.0. **1.0 itself cannot be set there:** there are only 0.3 and the ramp, until it has arrived.

### 3. The 5 s line at a very late activation

Armed from 5 NM about 0.14 NM before the FAF at 119 kt. The FAF was sequenced 4.0 s after the activation, with 1.15 NM in use.

- **The line goes on to its end over the sequencing** (2 runs without clicks): 1.15, 0.78, 0.43, then 0.30 at 5 s. Without a line the scale falls to 0.30 at the sequencing.
- **The knob in the rest of the line:** CCW changes nothing, CW sets 0.30 (1 run each). A click back would resume the line (READ; run earlier before the FAF).
- **A 0.3 set before the sequencing holds** (set at 1.5 s, still 0.30 at 12 s).
- Two effects of the program: the end of the line is worked out with the speed, so it can lie below 0.30. After the time of the line was over, a click CCW from 0.30 gave 0.281 for less than half a second, and the field read `.28nm` for a second.

### One more state of the law

When active comes back without the 5 s (0.3 had been chosen, then GPS APR), an old rising slope is left. Then the knob starts at 0.3, **no click changes anything** and 0.30 cannot be reached (RUN: CW, CW, CCW, CCW).
The field has no colon then: `CDI Scale .89nm`. It looks like a leftover, not a rule.

### Only READ

- The knob in a ramp to 1.0 that began at 5 by OBS: the same code as after GPS APR.
- The positions after the time of a held 30 s ramp is over: a wider position gives the unit's step (one RUN in s1).
- In km.

### OBS back to Leg with waypoints behind the aircraft (s8)

16 repetitions in 5 flights at 150 to 239 kt, one to three waypoints of a STAR behind, the key at different moments of the slow period. The aircraft was put past the waypoints by memory in OBS mode.

- **Leg, active waypoint, DTK, distance, cross track and D-bar word changed only at slow runs,** in all 16. The published cross track and the word followed within 0.1 s. In the runs with a clear step the cross track went from, for example, 1.05 to 0.22 NM in one piece.
- **The key starts no calculation.** It writes a request that the next slow run takes at its start (READ, 0x407FD8, 0x408520). The first new leg came 0.06 to 1.06 s after the key, wherever the grid put it.
- **An early change of the idents is the page, drawn by the key:** 0.0 to 0.2 s after it the first line read `BBL1   > BBL1`, the waypoint on both sides, with the old distance, together with `Leg`. That is no leg; the guidance state still had the old one.
- **The unit does not pass the waypoints one by one.** The next slow run takes the nearest leg at once; the text followed 0.1 to 0.5 s later. In three repetitions close before a waypoint the same run also started the turn onto the leg after it, so the screen went straight to that leg.
- **Against the video (0.92, 1.26, 2.19 s):** an early change off the grid, then changes on the grid, has the same pattern as the page drawn by the key and then the slow runs. But here the early one came within 0.2 s of the key and together with `Leg`, never 0.9 s later,
  and I never saw two further changes of the idents a second apart. A slower processor may explain the first point; I did not find the case for the second. If the first ident of the video is the same waypoint on both sides of the line, it is the page.
