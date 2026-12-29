# Roll steering of the KLN 90 family: law, rates, limits (kln90b #643 and the roll steering issue), 2026-12-29

**Later findings:** which aircraft read the LVar is in the addition of section 5, not in "In short"; how the heading enters the law is in
section 9; and section 7 is a recommendation, what was decided is in the
[design](../../superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md), section 7.

The record's block of 2026-12-29 is in [../../kln89-trainer-record.md](../../kln89-trainer-record.md). The tools, scripts and logs named
by run labels stay with the trainer's local files and are not in this repository.

Manual contents are paraphrased, with their pages.
READ = read in the KLN 89 trainer's program. FLOWN = measured in hidden instances. SAID = in a source. INFER = my inference. Positive bank here = RIGHT (our LVar is
positive LEFT). No virtual machine, no sim; the data base of the local trainer was not changed.

## In short

1. The program of the KLN 89 contains a complete roll steering of a unit with an autopilot output. Its description fits what the KA 90 manual says about the KLN 90 (3-73), down to the
   heading assistance. It is unit code, not the take-home aircraft's (confidence high). That it is the KLN 90B's is an inference (medium-high).
2. The wanted bank is worked out once a second; a limiter follows it every 0.1 s: at most 1 degree a second, 2 for large errors, and at most 0.15 degrees a second more per run.
3. The guidance knows the limiter: the bank of a turn is commanded bank/3 seconds BEFORE the turn (and the DTK change) and ended bank/3 seconds before its end.
4. No source says at which rate a KLN 90B works out label 121. No video shows a flight director driven by one. No aircraft installed at the time of the check reads the LVar
   (added 2026-12-29: the Aspen mod of the maintainer does, see section 5).

## 1. The KLN 90 and the KLN 90A

- SAID, KA 90 installation manual (006-00691-0003, revision 3 of November 2002, copyright years 1992, 1995, 2002): the adapter is for the KLN 90/90A/90B/900 (scope, PDF 9). 3-73: the
  KLN 90 has an ARINC 429 roll steering output, the KLN 88 has none. 3-7: the KLN 90 computes roll steering with its ARINC 429 heading input. Caveat: only the 2002 text is at hand;
  whether 3-73 stood in the 1992 edition cannot be told. The manual uses the name KLN 90 for the whole family.
- SAID, KLN 90A Pilot's Guide, message list (PDF 154): the KLN 90A has an ARINC 429 output for the EHI 40/50; NAV 5 can be heading up (PDF 63-65). So it has the input and the output that
  roll steering needs. The guide never names roll steering (neither does the KLN 90B's Pilot's Guide).
- SAID, KLN 90B maintenance manual: the 90A upgrade board runs the same host software as the 90B's own board. That is an upgraded unit, not an original 90A.
- SAID, Icarus SAM installation manual (a third-party GPSS converter, 0025-0107 rev. C, 2007, pages 8-9): a KLN 90B needs service bulletin SW4 for proper roll steering; it names the KLN 90B
  and the KLN 900 as sources, not the 90A. SAID, KLN 90B CMM V3 page 2003: SW4 is described only in general terms, as an improvement of the software. What it changed is not known.
- **Answer:** the 90A had it: probable (medium-high), not proven. **What follows for a fast task in the 90A: nothing firm.** An output of 100 ms on the bus can repeat a held value. The needle's 1.125 s belongs to the
  analog D-bar and not to label 121. Either the 90A sent a 1 Hz bank, or it had a fast task whose cross track was not used for the D-bar. That SW4 was needed shows that the
  roll steering changed during the KLN 90B's life, so an early 90B or a 90A need not be like the law below.

## 2. The law in the KLN 89's program

### 2.1 Once a second: the wanted bank (0x41F462; READ, FLOWN)

With V ground speed, x cross track (right +), e = track - course (right +; the course of the leg, the OBS course, or the tangent of the turn's circle or arc), vx = V sin e,
**w = 2 pi / 200 s = 0.0314159 /s**, g = 32 ft/s2 (9.7536 m/s2):

    a = -2 w vx - w^2 x [+ V^2/R of the turn]     bank = atan(a / g), limited to 25 degrees

It is a critically damped second-order loop (damping 1, natural period 200 s). Two versions, chosen by the "on course" state (below 1 NM and 60 degrees to get it, 5 NM and 60 degrees to keep it):

- **Off course** (0x41F04C): x counts at most as 0.7071 V x 63.66 s (1.49 NM at 119 kt, 2.99 NM at 239 kt), which gives a 45 degree intercept; no turn bank. With the track more than 90 degrees off the
  course: full 25 degrees the shorter way to the COURSE (the side of the path does not matter). Exactly opposite: left.
- **On course** (0x41F2F0): x not limited, turn bank added: V^2/R of the turn (0x41F214), right +, while the steering's turn stage is 1.
- **Not valid**: 0 while the averaged ground speed is not above 30 kt (0x41E4A8). The average is slow (a tenth of the difference a second, down to a fiftieth when steady), so it lags a change of speed.

Gains that follow (in bank per error, small errors): 0.40 degrees per degree of track error at 120 kt, 0.80 at 240 kt; 1.07 degrees per 0.1 NM at every speed. No gain, look-ahead or intercept table beyond this.
The 30 s look-ahead of 2026-10-19 is the RESULT of the loop (1/w = 31.8 s; the slow root makes the track error tend to asin(x / (V x 31.8 s))), not an input.

**Heading:** section 9 (READ and FLOWN).

**Turns** (0x41D120, 0x41D257; READ, FLOWN): the steering has its own stage of the turn: 1 (bank of the turn on) from bank/3 seconds before the turn's start, 2 (off) from bank/3 seconds before its end, bank = atan(V^2/(R g))
at most 25. bank/3 s = half the time a roll at 1.5 degrees a second takes. The DTK, the alert end and the course for x and vx change at the turn's start as known. This is where the "third of the bank angle" of the waypoint alert (#613) comes from:
15 s before the BANK starts, not before the turn.

**DME arcs:** the bank of the arc is on for the whole leg while on course. **OBS mode:** the same law with the OBS course (READ, FLOWN one turn of the knob). **Nothing active or navigation flagged:** the law runs on with whatever is in memory; FLOWN: with nothing active it gave
25 degrees and turned the take-home aircraft; with a lost fix it went on with the dead reckoning past the flag. So the flag must be put together with the command where it is sent.

### 2.2 Every 0.1 s: the follower (0x41F4B1; READ, FLOWN)

    error = wanted - bank
    most  = 0.2 if |bank| >= 2 and |error| > 2 else 0.1                (degrees per run: 2 or 1 degrees a second)
    new   = clamp(error, +-most)
    step += clamp(new - step, +-0.015)                                  (the step of the last run; 1.5 degrees/s2)
    bank += step

- No deadband, no filter, no reset: nothing happens to `bank` or `step` at a leg change, a turn, a mode change or a flag. Start value 0 / 0 at power-on. Not valid: wanted = 0, so the bank runs to 0 at the same limits.
- It can overshoot the wanted value by up to 0.28 degrees (FLOWN 25.28), because the step shrinks only by 0.015 a run.
- From 0, wanted 25: 0.015, 0.045, 0.09, 0.15, 0.225, 0.315, 0.415, 0.515 ...; peak 25.20; within 0.1 for good after 15.4 s. Wanted 10: 10.20, 7.9 s. Wanted 5: 5.20, 5.4 s. 25 to -25: zero after 13.7 s, -24.9 after 27.9 s (computed with the law; the flights agree with it step by step).
- Mean delay of the ramp: 5.88 s for 18.2 degrees and 7.59 s for 25; the guidance's bank/3 is 6.07 and 8.33 s. The two belong together.
- Published as a 32-bit angle at +0x7C, its valid mark (30 kt) at +0x7B.

### 2.3 Flown

A script works both laws out again from the unit's inputs. Wanted bank: median difference 0.000 degrees, at most 0.05, in every flight while valid (some thousand calculations). Follower: every run explained but those where my sampling
missed one (two steps at once) or the wanted value changed between.

| Flight | Wanted | Followed |
|---|---|---|
| 45 degrees, 2 NM right, 119 kt | -5.3 to 4.0 | first 4.2 AWAY from the leg (the law wants more than 45 degrees while on course), then at most 4.0 in; track error 49 at most; no crossing |
| 45 degrees, 2 NM, 239 kt | about 11 to 12.5 | up to 12.6 |
| parallel, 5 NM, 119 kt | -15.7 at first | up to 13.3; intercept creeps to 45 degrees with a time constant of 1/(2w) = 15.9 s |
| parallel, 5 NM, 239 kt | -25, less from 9 s on | -23 at 10 s; intercept 41 degrees at 50 s, 43 at 65 s |
| parallel, 0.5 NM, 119 kt | 5.4 | 5.1 |
| 90 degree turn, 119 kt | 18.2 from 5.9 s before the turn, off 5.9 s before the end | 9.1 when the DTK changes; at most 19.3; cross track of the turn within 0.037 NM |
| 90 degree turn, 239 kt | 25 from 8.8 s before the turn | 15.2 when the DTK changes; at most 25.1; within 0.03 NM in the turn, 0.073 after it |
| Direct To, track 120 degrees right | -25 | 2 degrees a second, one direction, 1.13 NM off at the farthest, back at 23 degrees |
| Direct To, track 170 degrees left | 25, the shorter way | one direction, 1.03 NM |
| track opposite, on the leg | 25 the shorter way | one direction, 1.25 NM |
| arc 10 NM, 119 kt | 1.0 to 1.3 on the arc; 8.4 onto it | within 0.016 NM |
| arc 10 NM, 239 kt | 25 onto it (R 1.40 NM needs 31) | leaves the circle by 0.27 NM, 0.58 on the arc, joins again |
| OBS course turned | jumps once a second | follows at the limits |

Direct To: the trainer's Direct To itself snaps the aircraft; I turned the aircraft in memory after it. Starting from rest the command stays 0 for some seconds until the averaged speed is above 30 kt.
**Correction of the record of 2026-10-19:** the slow build-up of the intercept and the "delay of 4 to 7 s before a turn" are the law and its limiter, not a lagged aircraft; the take-home aircraft flies the published angle exactly
(0x418828: coordinated turn, no inertia). And "the trainer adds no margin for the roll-in" holds for the DTK only; the steering has one.

## 3. Whose code is it?

For the unit's own output code:
- It is computed without asking for the take-home flag, also in the installed branch (FLOWN with the flag cleared); only the last line, which moves the aircraft, asks for it. (High)
- It has a **valid mark of its own** beside the angle, above 30 kt. The simulated aircraft needs none. The KLN 90B's roll steering depends on the ground speed (2-70); no other use of a 30 kt mark here is known.
- It uses a **heading from real equipment**, which has no sense in a take-home aircraft whose heading is its track. The KA 90 manual, 3-73, describes the same: cross track and the difference of desired and actual track, helped by the heading, bank for the ground speed, a turn at 25 degrees, less for small leg changes.
- The limits are known to the guidance (bank/3 ahead of the turn, switch 0x6AEE34 for both). One would not teach the guidance of the unit the lag of a demonstration aircraft.
- Two switches (steering, limits) that nothing turns off: a configuration of a family. The rate and jerk limits are what an autopilot wants.
- Published angle and mark have no reader in the KLN 89. The KLN 89 has no such output; the KLN 94, its successor, has a DC roll steering output from the host processor (KLN 94 MM 4-42, test page TST 5, 5-17).
- The program carries copyright years from 1992 on (a review of the same day).

Against, or missing:
- The take-home aircraft does fly it, which alone would be a reason to have it.
- No self-test pattern (0, 5 right, 0) writes to it; no text or table with 429, label 121, roll or steering anywhere in the program. (READ; high)
- It works without a heading; the KLN 90B's does not.
- Nothing dates it. It may have been written for the KLN 94 or for the KLN 900 (analog roll steering, tandem units) or rewritten for the KLN 89.

**Verdict:** unit code, high. From the KLN 90 line, medium-high. The same numbers in a KLN 90B, medium.

## 4. Real units in videos

None. The videos at hand (CV580, two Tu-154, KLN90B, SN 28701, Using the KLN-90B, a KLN 90A, DC-9 with KLN 88): the CV580's attitude indicator (15:55-17:00) shows no moving command bars and nothing says that the KLN drives it; the Tu-154 has its own
flight control system, and its KLN has no course input; the others show the unit alone. I looked at a frame every 20 to 30 s of the CV580 and one Tu-154, and trusted earlier notes on the videos for the rest. A web search found no video. The video of the 2026-10-19 design (Aspen, 14:00) was recorded in
the simulator (the maintainer), as its pattern also shows (right 6 s, left 20 s, right 220 degrees, that of our old code, scenario S7): it is no evidence. Rate, steps and the shape or duration of the self-test pattern on a real flight director: not known.

## 5. Who reads L:KLN90B_RollCommand

The aircraft installed at the time of the check, read only: the A2A Aerostar 600, the A2A Comanche and the Black Square Turbine Duke carry the KLN 90B. The name is in no XML, JS or cfg and in none of the two WASM modules (A600_Avionics.wasm, ModelCode1.wasm); `HeadingInput` is true in all six panels of the Duke and false in both A2A aircraft, so only the Duke gets a command at all, and nothing in its files names the LVar.
The Duke flies the default autopilot (sim-flight-record.md). The Aerostar has a GPSS switch in its AK950 and reads `GPS COURSE TO STEER`; whether from the KLN is not known, and with no heading input we write 0 to it too. A name built from pieces, and aircraft not installed, would not be found. So the two aircraft of the 2026-10-19 decision
were not installed, and how they smooth is not known.
**Added 2026-12-29:** the maintainer's Aspen mod reads `L:KLN90B_RollCommand` for its GPSS and switches `L:KLN90B_HeadingInput` on by itself (the maintainer);
it was not installed at the time of the check. INFER: a reader that slews towards the value works the same or better with ten small steps; one that takes the difference between two changes as a rate, or restarts a ramp at every change, would not. A reader that already limits to more than 2 degrees a second no longer does anything.

## 6. Ours against the trainer

| | RollSteeringLaw.ts | Program |
|---|---|---|
| Command | bank = 1.25 x (course to steer - track) | second-order loop in cross track and its speed |
| Gain on track error | 1.25 at every speed | 0.40 at 120 kt, 0.80 at 240 kt |
| Gain on cross track, 0.1 NM | 7.1 degrees at 120 kt, 3.6 at 240 | 1.07 at every speed |
| 0.5 NM off, parallel, 120 kt | 25 | 5.4 |
| Intercept | atan(x / 30 s), at most 45 | the same path as a result; off course at most 45 |
| Far off the track | latch above 150 degrees | above 90 degrees 25 the shorter way to the course (off course only) |
| Turn bank | from the turn point (lead + bank/5 s), when the DTK changes; full on the path, fades with the cross track | from lead + bank/3 s, before the DTK changes at the lead; off bank/3 s before the end; not faded |
| Against the turn | held at 0 | allowed |
| Rate | raw, steps up to 25 degrees | 1 to 2 degrees a second, 10 a second |
| Low speed | below 5 kt | 30 kt, averaged |
| Heading | on or off only | also in the law |

Model (scratch script; aircraft rolls 5 degrees a second, straight leg, 119 / 239 kt): our raw law and the program's join without overshoot from 45 degrees and from the side. Within 0.1 NM for good, ours / program: 108 / 136 s from 2 NM at 45 degrees, 120 kt; 47 / 97 s from 0.5 NM parallel, 240 kt. Our law at 10 Hz
without limits changes nothing in the flown path. Our law behind the follower joins as before on a straight leg (0.5 NM, 120 kt: 41 s). **In a turn it does not:** the follower lags the command by 5.9 s (18 degrees) to 7.6 s (25), and our turn point has only bank/5 s ahead.
Fed at our turn point the bank would come 2 to 3 s late, and it would come off late at the end, where we have no lead at all. At 240 kt that is some 0.1 to 0.2 NM outside (estimate, not simulated with NavCalculator).

What the maintainer decided on 2026-10-19 and what this does to it: "raw, the aircraft smooth it" was a decision without a source on the unit; the program limits it itself. "GPS track instead of heading": the program does the same without a heading. "The intercept follows the trainer": the flown path does, the command does not.

## 7. Recommendation

**Once a second** (as the calculation tick): the wanted bank, with the program's law of 2.1 in place of the 1.25 gain, the latch, the fading and the hold at 0; the turn stage from bank/3 s before the lead to bank/3 s before the turn's end, independent of our DTK roll-in.
**Ten times a second** (the fast task of #643): the follower of 2.2 and nothing else; write the LVar there. Keep: 0 at once without a heading input, with the flag, without a path, at power-off (the bus says "invalid" there, and our LVar has only 0 for it); then restart from 0 / 0 (a call: the program has no reset).
Keep the self-test pattern out of the follower: 0 to 5 to 0 (2-70); its duration is not known; at the unit's limits 5 degrees take 5 s, which is what we have.
Smaller step, if the law is to stay: keep RollSteeringLaw and put only the follower behind it, with the turn bank started bank/3 s before the lead. Do not run the law itself at 10 Hz: the program does not, and it gains nothing.

**Strongest argument against:** nothing shows that a KLN 90B had these numbers. The KA 90 manual (3-73) has the KLN 90 command the 25 degree bank AT the turn anticipation point, where the course pointer changes too; the program starts it up to 8 s earlier. And SW4 says the KLN 90B's roll steering was changed. So the law may be a later one,
and the present one is tuned, tested and passes; an autopilot that adds its own slow roll on top of 1 to 2 degrees a second will fly turns wide.

## 8. Open

- Rate and limits of a real KLN 90B; what SW4 changed; whether an original 90A sent label 121.
- Which aircraft read the LVar and how they smooth.
- Our turns with the follower: the flight tests of the harness (S8, S9, arcs) at 120 and 240 kt must decide the start and the end of the turn bank.
- One flight each in 2.3; wind was never set, so track and heading are the same everywhere.

## 9. The heading (added 2026-12-29)

### The rule (0x41F04C and 0x41F2F0 are the same here; READ and FLOWN)

Only the cross-track speed vx of the wanted bank changes. In each calculation n with a valid heading and the steering valid:

    vx(n) = P x right(course n) + GS(n) x sin(H(n) - Hp)
    then  P = GPS velocity vector of calculation n,  Hp = H(n)

- P is the plain GPS velocity (north, east) of the fix of the calculation in which it was kept, **not** the program's vx: nothing integrates, and there is nothing to pull back. An error of the heading acts for one calculation.
- `right(course n)`: the unit vector 90 degrees right of the course of THIS calculation (leg, OBS course, tangent of the turn or arc): vx = Pe cos(course) - Pn sin(course). So a change of the course works vx out anew by itself; no reset, no carry-over.
- GS(n) is the plain ground speed of this calculation (not the averaged one of the 30 kt test). The sine is of the whole change; it is not multiplied with the cosine of the track error, so off the course the change is over-weighted.
- Magnetic or true does not matter, nor does a constant drift. The mark and the angle are read once a second, at the start of the slow task, after the newest fix is taken and just before the calculation (0x450F68: 0x4491D6, then 0x452CD8). (READ)
- Without a valid heading: vx = GS sin(track - course), and P and Hp **stay as they are**.

### Edges

| Case | What happens | |
|---|---|---|
| First calculation with a heading since power-on | P and Hp are zero vectors, so vx = 0 for this one calculation | FLOWN (4 runs): 2 NM off, 45 degrees in: 0.0 kt instead of -84.2 |
| Heading goes | vx from the track at once | FLOWN |
| Heading comes back | one calculation with the OLD P and Hp, then normal | FLOWN: after 25 s at 45 degrees -72.7 kt instead of -78.1, wanted 3.04 instead of 4.05 |
| Steering not valid (30 kt) | wanted 0; P and Hp are not renewed, so the first valid calculation again uses the old ones | FLOWN: wanted -13.8, 1 s later -19.5 |
| 358 to 2 degrees | no effect (vectors) | FLOWN: runs that pass north |
| Heading jumps by 10 degrees | one calculation: vx off by GS sin 10 = 20.7 kt at 119 kt | FLOWN: wanted -1.75 instead of 2.21, then 2.36; the follower lost about 1 degree |
| Course opposite the track (off course) | WHETHER the track is more than 90 degrees off is decided with the present velocity, the SIDE with this vx | READ |
| Navigation flagged | no test; the law runs on | READ |

Air data line: item 0x11 in degrees, valid unless it is 9999999. FLOWN in the installed mode: 0, 90, 358, -2 and 370 are taken (as 0, 90, -2, -2, 10), 9999999 clears the mark. After 5 s without a message all items become invalid (READ, 0x448074).

**Who else uses it:** the drift angle, track minus heading, published once a second at +0x76/+0x77 (a fifteenth of the difference a second, moved in steps of half a degree; valid with a heading, no flag, above 30 kt; 0x41F7E4), the wind, the map. NOT: track, on course,
cross track and what the fast task adds to it (present GPS velocity, 0x41DEAA), turns, alert, 30 kt. (READ)

**Wind:** a constant drift angle cancels. In a turn in wind the heading turns at another rate than the track; the error is GS x (change of the drift angle in one second), again for one second only. (INFER: 0.75 degrees a second at 120 kt is 1.6 kt, about 0.3 degrees of bank.)

### Flights (take-home mode, the heading written to the cells the calculation reads, 0x6B425D)

Intercept: 2 NM right, 45 degrees in, 70 s. Turn: 90 degrees right with anticipation, 100 s. "Drifts" = heading runs away from the track by 0.5 degrees a second. The formula gives the program's vx (0x6B28C4) to 0.001 kt in every one of about 1000 calculations of the twelve
runs below and in the edge runs, and the wanted bank to 0.05 degrees. "Difference" = wanted bank with the heading less the same calculation from the track (after the first 3 s; largest / median, degrees):

| | heading = track | drift 10 degrees | drifts 0.5 degrees/s |
|---|---|---|---|
| Intercept 119 kt | 0.09 / 0.04 | 0.10 / 0.04 | 0.27 / 0.23 |
| Intercept 239 kt | 0.19 / 0.02 | 0.19 / 0.03 | 0.55 / 0.41 |
| Turn 119 kt | 0.12 / 0.00 | 0.00 / 0.00 | 0.21 / 0.19 |
| Turn 239 kt | 0.00 / 0.00 | 0.00 / 0.00 | 0.56 / 0.36 |

The flown paths with and without a heading differ by less than the runs differ among themselves (after 60 s of the intercept 0.62 to 0.65 NM at 119 kt, 0.30 to 0.33 at 239 kt).
**So with a steady heading and a GPS velocity without lag the heading does next to nothing.** Its purpose must be a receiver whose velocity lags or jitters (INFER); the trainer's velocity has neither.

Samples (course, P given as track, heading change, GS, x, on course: vx, wanted; right positive):

| Case | Course | Track before | Heading change | GS | x NM | vx kt | Wanted |
|---|---|---|---|---|---|---|---|
| intercept, steady | 22.43 | err -48.95 | 0.31 | 119 | 1.374 | -89.1 | 2.16 (computed; the same second without the jump) |
| the same with the jump | 22.43 | err -48.95 | 10.31 | 119 | 1.374 | -68.46 | -1.75 (flown) |
| first calculation | 22.4 | none | none | 119 | 0.001 | 0.00 | -0.04 (flown) |
| before the turn, 239 kt, turn bank on | 22.43 | err 1.09 | 0.67 | 239 | 0.002 | 7.37 | 23.83 (flown) |

### For ours

The KLN 90B gives no steering without a heading (install manual 2-69), so its other branch is unreachable and the heading's edges become the output's: an output of 0 without heading. Whether the real unit then keeps the old P and Hp is not known; renewing both in every calculation, or clearing them and taking the track
for the first one, avoids a second of nonsense (a call, a departure from the program). Ours has a GPS velocity without lag unless the GPS errors are on, so the effect in the sim is small.

Open: a real receiver's lag; Direct To with a heading (READ only, the same vector rule); a flag with a heading; wind.
