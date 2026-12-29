# At which rate the KLN 89's values run (kln90b #643), 2026-12-29

**Later findings:** that the trainer never ramps (section 3) and the note on the bank command (section 6) are overtaken; the final
findings are in [report-643-scale.md](report-643-scale.md), sections 1 and 2, and [report-roll-steering.md](report-roll-steering.md), section 2.

The record's block of 2026-12-29 is in [../../kln89-trainer-record.md](../../kln89-trainer-record.md). The tools, scripts and logs named
by run labels stay with the trainer's local files and are not in this repository.

Trainer: hidden instances, original data base plus two STARs of our own. The timing runs were at speed 1 (r4 at speed 2).
Times are in the unit's passes; a pass is 21 ticks of 1/1024 s, so the trainer's second is 0.975 s long.
READ = read in the program. FLOWN = seen in a run. "Installed branch, fed" = the take-home flag 0x6AEF2D cleared in memory and receiver fixes written to 0x6B4224
once a second, so that the program ran its code for a real receiver (r7, r11, r13).

## The answer in short

- The fast task belongs to the unit. **It does not measure the cross track. It adds cross-track speed x 0.1 s to the last calculated value.**
  Leg, course, DTK, distance, sequencing and alert come only from the slow task.
- The fast value goes to the D-bar output (10 a second), the NAV 1 needle and `Fly L/R` (10 a second into the text buffer, about 5 a second on the display), the RS-232
  message, and the end-of-turn limit. NAV 4's cross track field and every other text field change once a second.
- A course or leg change reaches the cross track, the D-bar and the needle only at the next slow run. This agrees with the video of the real KLN 89B.

## Table

| Value | Computed | Shown | Put out | Evidence |
|---|---|---|---|---|
| Cross track | 1 Hz from the position; +speed x 0.1 s by each fast run (0x41E0A2, increment 0x41DEAA) | NAV 1 needle and `Fly L/R`: text buffer up to 10 Hz, display 4.9 Hz. NAV 4 field: 1 Hz | D-bar word 0x6AE8B8 10 Hz; RS-232 every 2 s | READ + FLOWN r2, r3, r11; high |
| D-bar scale | 1 Hz logic; ramps recomputed about every 0.1 s (0x40E9F4) | as the needle | with the D-bar | READ; FLOWN only with the counter driven by hand (r10) |
| Position | 1 Hz, extrapolated to the calculation's time; +speed x age by each fast run | NAV 2 from the nearest VOR: 1 Hz | RS-232 every 2 s | READ + FLOWN r7 (fed); high |
| Distance, bearing, DTK, ETE | 1 Hz | 1 Hz | RS-232 every 2 s | READ; distance, DTK FLOWN; high |
| Ground speed | 1 Hz, smoothed by a third per second above 30 kt (0x41E6ED) | 1 Hz | RS-232 every 2 s | READ + FLOWN; high |
| Track | 1 Hz, a new value only when it differs by more than 0.5 degrees (0x41F7E4) | 1 Hz | RS-232 every 2 s | READ; medium-high |
| Sequencing, turn, alert, TO/FROM, flag, annunciators | 1 Hz | 1 Hz | 1 Hz (discretes, 0x451328, 0x4525EB) | READ; leg, turn, alert, flag FLOWN; high |
| Bank command | wanted bank 1 Hz; followed at 10 Hz with rate limits (0x41F4B1) | nowhere | no reader found; it steers the take-home aircraft | READ; the rate FLOWN |
| VNAV | own task, 1 Hz, or at once after an entry (0x446D19) | not timed | - | READ; medium |
| Map | own task, asked for once a second or by a scale change (0x44C5B0) | at most 1 Hz | - | READ + FLOWN r11; high |
| Nearest lists | search every 15 s (0x445864) | not timed | - | READ; medium |
| Display | text buffer to dots every 10/49 s = 0.204 s (0x44FD94) | 4.9 Hz | - | READ + FLOWN; high for the program |

## 1. The task table

The table is at 0x4909B1: code, stack, priority (a smaller number is more urgent). The timer runs at 1024 Hz (0x448C1A). Delays are in 1/49 s.

| Task | Priority | Started by | Does |
|---|---|---|---|
| 0x408674 fast (`NAVFAST`) | 71 | event 0x1C every 102 or 103 ticks | see below |
| 0x40870F slow (`NAVSLOW`) | 72 | event 0x1B every 1024 ticks | see question 7 |
| 0x40860C (`NAVMON` by its place) | 73 | every 60th slow run | 0x41C484 |
| 0x456F14 RS-232 | 33 | tick 614 of the slow counter, every second time | builds and sends the message |
| 0x44FDC1 pages | 50 | keys, 0x1E (slow run done), 0x26 (fast run, NAV 1 only), others | draws the text buffer |
| 0x44FD94 display | 32 | delay 10/49 s | text buffer to dots |
| 0x44C5B0 map | 65 | 0x2B (slow run done), 0x2C | draws the map |
| 0x40E9F4 D-bar scale | 34 | event 0x2F, then every 5/49 s while a ramp runs | the scale |
| 0x445864 | 78 | every 15th slow run | nearest lists |
| 0x43D812 | 98 | every 5th slow run | feeds the map, by its data airspaces (medium) |
| 0x43C645 | 77 | every 2nd slow run | by its data the airspace alert (medium) |
| 0x4438F8 | 98 | every 30th slow run and on request | MSA and ESA |
| 0x446D19 | 43 | event 0x34 or 1 s | VNAV |
| 0x453F65, 0x4541D8 | 15, 10 | received characters | packets of the receiver |

Many of the other tasks only wait one second in the PC program (their work is removed). Not every task was read.

**All the fast task does,** in order: takes characters of the receiver's serial line (0x454847; in the trainer there are none); in 0x41CC4C the cross track in the guidance state 0x6B25C4,
the published cross track 0x4A1260, the published position 0x4A1264/68, the filtered bank command (0x6AEFF8, 0x6B28B0, back buffer +0x7C), the cross track in the back buffer
(+0x21, which the next slow run overwrites), and in take-home mode the simulated aircraft; sets event 0x35 for the slow task; copies the cross track to 0x6AEDF0, which all readers use;
writes the D-bar (0x449440); sets event 0x26 when NAV 1 is shown.

## 2. The position, and whether the fast path is the unit's

- **A real receiver** (READ): framed serial packets. A header stamps the time (0x6B560C). At the start of each slow run 0x4491D6 makes the fix from the newest packet, if it is not older than about 3 s.
  The calculation moves the fix forward by velocity x age when the age is below 2.1 s (0x41C599). Older, it takes the fix as it is.
- The receiver's rate is not in the program. The calculation takes one fix per slow run.
- **FLOWN, fed** (r7): with a fix each second the page position changed about every 0.1 s and the cross track ran on smoothly. When the fixes stopped but stayed valid, the
  cross track ran on for two more calculations, then fell back to the last fix at each slow run and climbed again between them (0.0056 to 0.07 NM at 360 kt, a sawtooth). In the real
  program the 3 s limit would end this; the feed bypassed that check.
  One of the later slow runs (at 13.48 s) gave a value one second further on instead of the fix; I do not know why.
- In take-home mode the fast position adds a fixed 0.1 s, so the page position changes only once a second there. This is the one difference of the two branches in the fast task.
- **For the unit's own code:** the fast task has a branch for a real receiver that uses the stamp of its fix, and it works when fed; it reads the receiver's line; it writes the output word of the D-bar;
  `NAVFAST` stands beside `NAVSLOW`, `VCDI`, `GPS_IN` and the hardware drivers in the unit's own error table; the task table has stack sizes and priorities. A second, unused copy of the fast, slow and monitor
  tasks is in the program (0x452E54, 0x452EEF, 0x452DEC). Only the aircraft's move at the end belongs to take-home mode. Confidence high.
- A curiosity (READ, not checked further): the fast position of the installed branch adds the whole age of the fix to a position that was already moved forward, and counts 1/256 s as 0.004 s. The effect is some meters.

## 3. Who reads the fast cross track

Only two places touch 0x6B25C4 directly (0x41CC4C). The published copy 0x6AEDF0 has one getter, 0x417686, with five callers:

1. **D-bar output** 0x449440, in the fast task. 0x40E804 makes a 12-bit word: 2048 is centered, full scale is 150 units and 857 counts. It limits at twice full scale (334 and 3762). It writes only when the word
   changed. **No smoothing in the software.** With the flag it writes 2048 (FLOWN r11).
2. **NAV 1** 0x43A7FC: needle and `Fly L/R`.
3. **NAV 4's field** 0x44BD85: drawn only with the full redraw after a slow run or a key (FLOWN r11: 0.98 s).
4. **RS-232** 0x457939: 0.01 NM, every second slow period (FLOWN r8b: the buffer changed every 1.95 s; the content was not decoded).
5. **The end-of-turn limit** 0x41D2B1 (1 NM in two approach modes, else 4 NM), inside the slow calculation, so it sees the value of the last fast run.

"On course" uses the slow value itself (0x41DE1E). No message reads the fast value. The take-home autopilot works out its wanted bank from the slow value.

**Scale:** a change by the unit's logic ramps linearly over 30 s (0x7800 ticks); the approach scale is 0.3 NM + 0.35 x distance, after a transition of 5 s. The ramp is recomputed about every 0.1 s, the distance in it once a second.
In the PC program nothing advances the ramp's counter (0x6AE898), so the trainer never ramps; with the counter driven at 1024 a second the scale and the word moved at each fast run (r10).

## 4. The screen

- Runs r2 (needle, scale 0.3 NM) and r3 (`Fly L/R`), 360 kt, 45 degrees across the leg (0.07 NM/s). Cross track and D-bar word: 89 changes in 9 s. Needle: 40 changes, down to 0.08 s apart. Display: about every 0.20 s (0.18 to 0.58).
- Example of r3, one slow run at 4.56 s: `Fly R` 0.21 at 4.08, 0.20 at 4.28, 0.19 at 4.46, 0.16 at 4.66, 0.14 at 4.96, 0.13 at 5.16, 0.12 at 5.36 s. A 1 Hz value cannot give this.
- In the same runs distance, ground speed and NAV 2 changed once a second at most.
- Resolution: the needle has 35 places per side for full scale (0x413C48): 0.143 NM at 5 NM, 0.029 at 1 NM, 0.0086 at 0.3 NM. `Fly L/R` shows 0.01 NM below 1 NM. At 120 kt and 45 degrees (0.024 NM/s) the needle moves
  every 6 s at 5 NM, every 1.2 s at 1 NM and nearly three times a second at 0.3 NM. So on the 5 NM scale the fast rate is not visible on the unit's needle.
- NAV 1's line is changed with CLR while the cursor is on it.

## 5. The fast task at the edges

- **It takes a new leg, course or turn only from the slow task.** It adds a constant that the slow task computed from the desired direction and the velocity (0x41DEAA).
- **OBS mode with the course turned continuously** (r6, a click every 0.18 s, scale 1 NM):
  - **0 kt:** the cross track in memory changed 15 times in the 15 s of turning, only at slow runs, typically 0.98 s apart. The published value, the D-bar word followed at the next fast run, 0.1 s later, the needle up to 0.1 s after that. Nothing changed between.
  - **360 kt:** the same steps once a second (0.6 to 0.8 NM each), and between them the carry-forward of 0.001 to 0.005 NM per 0.1 s, still along the old course.
  - **The trainer therefore agrees with the real KLN 89B of the video.** The video's exponential of 0.30 to 0.38 s is not in the software, which writes a step; it must arise behind the output word.
- **Turn** (r4, 90 degrees at 239 kt): measured to the turn's circle (0x41DA4E), carried on along the tangent. The correction at a slow run was 0.002 NM at most, typically 0.0003.
- **Turn start and end:** no jump, the change comes in one slow run.
- **Sequencing without anticipation** (r5, 0.6 NM beside the leg, 90 degrees): one slow run changed leg, DTK, distance and cross track (-0.602 to -0.044 NM). The published cross track, D-bar and needle followed 0.1 s later,
  so for one fast period the outputs show the old value against the new leg. The other texts came 0.4 s after the slow run in the trainer; the unit's own delay is not known (question 7).
- **Direct To** (r5, 8 times at random moments): the page comes within 0.1 s of ENT, with the old needle. The new cross track in memory came 0.4 to 1.06 s after the key, published 0.1 s later. There is no immediate calculation.
- **DME arc** (r8a, 10 NM, 239 kt): along the tangent; corrections up to 0.0006 NM.
- **Waypoint straight ahead** (r8b): no jump of the cross track in the one-calculation turn.
- **Nothing active** (r12): the fast task runs on and adds to a meaningless value; the flag hides it, the word stays 2048, the page shows the flag.
- **Fix lost** (r13, three times; fed): the flag comes at the third invalid calculation, 2.0 to 2.8 s after the loss, and goes at the first valid one. Until then the unit flies on by dead reckoning and the cross track runs on at both rates.
  One more flag to the calculation, by its use probably "approach active", makes it come at the first (READ, 0x41FD17, medium).

## 6. Other rates, the 870, delays after a key

- **The 870** (0x448D3A): called only by an interrupt handler (0x453F43) that also stamps the receiver's time. Nothing calls that handler in the PC program. It is not a reaction to a key. After it the slow task runs 154 ticks = 0.15 s later. FLOWN by setting its byte: 0.16 to 0.26 s in 23 marks, with up to 0.1 s
  of the trainer's own delay. **Interpretation: the receiver's time mark, once a second; the unit calculates 0.15 s after it, when the packets are in.** High for the code, medium for the meaning.
- **Ground speed** follows a jump by a third per second (r2: 251, 288, 312, 328 kt on the way to 360). With a real receiver there is a second, slower average used while the aircraft does not maneuver (0x41E561, 0x41E7E5; READ, not flown).
- **Bank command:** changes by at most 1 degree a second, 2 when the bank is above 2 degrees and more than 2 are missing, with a limit on the change of that rate too (READ). For our roll steering of the KLN 90B this is only a hint.
- The clock runs on the 1/256 s counter; NAV 3 is redrawn at the full redraw.

## 7. Order

READ: the slow run starts, takes the newest fix, copies it, calculates (0x41C8AC), publishes the pages' buffer (0x409CFD), **clears event 0x35 and waits for the next fast run**, then messages, discretes and annunciators (0x45102D), then event 0x1E (pages) and 0x2B (map).
So the pages never draw a new leg with the old cross track. The fast task has the higher priority and may interrupt the calculation.
FLOWN: slow run, published cross track at the next fast run (up to 0.1 s), text buffer (0.08 to 0.56 s, median 0.2), display (up to 0.2 s after the text). **These delays are the trainer's:** a waiting task looks for its event only every 102 ms (0x4561B0). The unit's
operating system would start it at once. How long the unit's own processor needs for a slow run is not known.

## What contradicts the existing record or the issue

- The issue and `TickController` say the fast task carries the position forward and writes the cross track. They are two separate things: the cross track is not computed from the carried position.
- `SignalOutputFilter`: "the software computes the deviation once a second" is wrong for the KLN 89 with the aircraft moving, and right for a change of course or leg.
- The record's open question on 0x448D3A is answered above. Its rates (1024 ticks, 102 or 103 ticks) are confirmed.
- New trap: the pages' buffer can freeze in the trainer (a thread race, counter at -1). Distance, DTK and ground speed then stand still although the unit goes on. It happened in r8a without any interference, so in that run only the guidance state is used here.
  Earlier checks that found a frozen page may have met it.

## What the trainer cannot tell

- The receiver's real fix rate, latency and time mark. The fixes here were written by me, straight and without noise.
- The output hardware: how the word becomes a voltage, and its time constant. From the video: a smooth 0.30 to 0.38 s.
- The processor time of a slow run, so the real delay from a fix to the needle.
- Whether the display of the real unit refreshes at 4.9 Hz. The period is in the unit's time units and in its own conversion routine, but the same task also repaints the PC window (medium-high).
- **The KLN 90B.** Nothing here is evidence of its rates. It has no program to read.

## Not checked

VNAV and nearest pages were not timed, the RS-232 content not decoded, the approach modes (scale, 1 NM limit, immediate flag) only read, and track smoothing with a real receiver not flown. One run each unless a count is given.

## Runs

| Run | What |
|---|---|
| r1 | 360 kt, 45 degrees off, 5 NM scale, needle |
| r2 | the same at 0.3 NM: needle |
| r3 | the same: `Fly L/R` (its NAV 4 part had the wrong field and is not used) |
| r3 (first try) | NAV 2, NAV 3 |
| r4 | turn of 90 degrees with anticipation, 239 kt, 110 s |
| r5 | sequencing without anticipation; 8 Direct Tos |
| r6 | OBS course turned, 0 and 360 kt |
| r7 | installed branch, fixes stop; fixes invalid |
| r8a, r8b | arc; straight-on waypoint, time marks, RS-232 buffer |
| r9 | time marks (its page and flag parts are void: the page buffer had frozen) |
| r10 | scale ramp with the counter driven by hand (the page buffer froze; the scale and the word do not depend on it) |
| r11 | NAV 4's cross track field; D-bar with the flag |
| r12 | nothing active |
| r13 | three losses of the fix; time marks at 1 Hz |
| r14 | the frozen page buffer, 2 instances |

