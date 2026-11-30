<!-- The trainer agent's report of the #551 abeam check (2026-11-29), kept as written; summarized in docs/kln89-trainer-record.md -->

# KLN 89 trainer check: FPL 0 edits in the abeam window (#551 follow-up), 2026-11-29

KLN 89 trainer (take-home mode, OSHKOSH DEMO database) in the VM "Windows 98", 22:00-23:10 host time. The VM was not
started, stopped, reset, paused or snapshotted. The AVsoftech trainer was not used. Only the trainer program was
driven (COM mouse, COM screenshots). Nothing in the repository was touched; no GitHub activity.

## Answer in one paragraph

On the abeam plan, after the zero-size turn at the active waypoint's abeam line and before the waypoint is sequenced
at the turn's bisector, **no FPL 0 edit changed the active waypoint**. A far edit (append at the end, insert at the
start) left everything as it was: OSH stayed active, DTK stayed on the next leg (119), line 2 stayed `Fly R` = distance
to OSH, the arrow kept flashing, and OSH was sequenced 70-102 s later at the unchanged bisector (bearing 145 To).
An insert right after the active waypoint (a new next leg) also kept OSH active, but the turn was recomputed at once:
DTK jumped to the new next leg's course (83), line 2 stayed = d (zero-size turn), the arrow kept flashing, and OSH was
sequenced later at the **new** turn's bisector (bearing 127 To), 10 s and 75 s after the edit. In this window the
segment distances to the inbound leg and to the next leg are equal (both nearest points are OSH), while the next
leg's infinite line was nearer than the inbound's in all six runs; the unit kept the active leg every time. Controls
before the abeam line kept OSH as well.

## Setup

- SET 4 turn anticipation was **DISABLED at the start**, ENABLED for the runs, DISABLED again at the end.
- Plan (stored as a new FPL 6 and activated with `Use?` before every pass): BAE OSH FAH. Inbound BAE -> OSH (true
  347.4, trainer DTK 352/353), next leg OSH -> FAH (true 113.3, DTK 119): a 126 deg right turn. Outside of the turn =
  left (west) of the inbound leg.
- Edit waypoints: C29 (airport, N43 06.85 W89 31.85, read on the trainer) for the far edits; a new user waypoint
  **AA** (N44 02.00 W88 17.00, 12 NM from OSH at true 077) for the next-leg insert: OSH -> AA is DTK 083 (a 90 deg
  right turn, the aircraft still on the outside), then AA -> FAH.
- Start: new user waypoint **9B** (N43 56.97 W88 38.99) = 1.5 NM along-track before OSH, 4.5 NM left of the inbound.
  Each pass: SET 1 jump to C29 (a far point, so the next jump is not ignored as a small move), then SET 1 INIT POS
  ident `9B`, HDG 353, GS 120 (119 kt shown), `Ok?`. The 9B jump gives XTK 4.5 at the activation, above the plan gate
  (~2.74 NM at 119 kt) = abeam plan. (A first start point 9A, 2.5 NM before / 3.3 left, converged too fast: XTK fell
  below 1.0 and the normal turn started at d 0.8, DTK 119, line 2 1.3; not usable, recording c1.)
- With no edit the pass is repeatable (P1, P2, P3 until their edits): the take-home converges on OSH at TK ~030, XTK
  at the abeam line 3.7-3.8 (below the 4.0 regime-B limit), zero-size turn (DTK 352 -> 119, line 2 = d)
  **57.0 / 58.0 / 58.5 s** after the jump, at bearing 82-83 To (abeam = DTK + 90 = 082), then the arrow flashes, d
  shrinks slowly from 3.8 to 2.3, and OSH is sequenced at bearing 145 To (inside bisector (172+119)/2 = 145.5 mag)
  about 118-120 s after the turn. So the window was about 2 minutes long.
- Recording: a background 4 Hz COM screenshot recorder of the unit's screen for every pass (frames in
  `scratchpad\t551b\rec\<pass>\`, file names = host time; 134 MB, delete when no longer needed). Event times below are
  frame times (+-0.25 s). Edits were made on FPL 0 (insert row, ENT shows the waypoint page, the final ENT commits);
  the commit frame is the first FPL 0 frame showing the new row; then CRSR off + outer knob back to NAV 1 (first NAV 1
  frame 3.3-4.3 s after the commit). The status column (distance to the active waypoint; ident on non-NAV pages) is
  visible in every frame, so an active-waypoint change at the edit would show in the commit frame (the distance jumps
  from 2-4 NM to 13-37 NM).
- Magnetic to true: the trainer's DTKs differ from true by 4.6 (inbound) to 5.7 deg (outbound); I used 5.2 for
  bearings near OSH (+-0.6 deg). Positions at the edit are computed from the status-column distance at the commit
  frame and the bearing To in the first NAV 1 frame after it, extrapolated back by the observed bearing rate
  (+-2 deg, +-0.05 NM). Distances: spherical, to the leg segment (perpendicular foot on the segment, else the nearer
  end) and to the infinite great circle ("line").

## Runs: edits in the window (aircraft past the abeam line, OSH still active)

All six: status column OSH in the commit frame and in every frame after it until the sequencing; NAV 1 first frame
after the edit `BAE -> OSH`, `Fly R` = d, arrow flashing (present/absent alternating), DTK as listed.

| run | edit | jump | turn (DTK -> next leg) | commit frame | d / brg To at edit | first NAV 1 after edit | sequencing |
|---|---|---|---|---|---|---|---|
| P1 | append C29 after FAH (far) | 22:22:55.1 | 22:23:53.08 (+58.0) | 22:24:43.07-43.58 (window +50 s) | 2.8 / ~104 | 22:24:47.58 BAE->OSH, d 2.8, Fly R 2.8, DTK 119, brg 106 | 22:25:53.33-53.58, d 2.4 (on FPL 0, bearing not visible), 70 s after the edit |
| P2 | insert C29 before BAE (far, at the start) | 22:29:36.7 | 22:30:35.19 (+58.5) | 22:31:17.70-18.20 (+43 s) | 2.9 / ~101 | 22:31:21.69 d 2.9, Fly R 2.9, DTK 119, brg 103 | 22:32:32.70-32.94 at brg 145, 75 s after the edit |
| P7 | append C29 after FAH (far) | 22:54:50.7 | not watched (edit staged on FPL 0), expected ~+58 | 22:56:10.57-11.08 (~+22 s) | 3.3 / ~91 | 22:56:14.07 d 3.3, Fly R 3.2, DTK 119, brg 93 | 22:57:47.07-47.34 at brg 145, 97 s after |
| P8 | insert C29 before BAE (far, at the start) | 22:59:27.7 | not watched, expected ~+58 | 23:00:47.73-48.23 (~+22 s) | 3.4 / ~91 | 23:00:51.23 d 3.4, Fly R 3.4, DTK 119, brg 93 | 23:02:29.48-29.72 at brg 145, 102 s after |
| P3 | insert AA after OSH (new next leg) | 22:37:18.3 | 22:38:15.29 (+57.0) | 22:39:36.04-37.04 (+81 s) | 2.35 / ~122 | 22:39:41.03 d 2.4, Fly R 2.4, **DTK 83**, brg 124 | 22:39:46.79-47.04 at brg 127 (new bisector 127.5), 10 s after |
| P5 | insert AA after OSH (new next leg) | 22:47:17.9 | not watched, expected ~+58 | 22:48:32.71-33.22 (~+17 s) | 3.5 / ~89 | 22:48:36.71 d 3.5, Fly R 3.5, **DTK 83**, brg 91 | 22:49:48.46-48.72 at brg 127, 75.5 s after |

For P7, P8 and P5 the turn itself was not on screen (I stayed on FPL 0 with the edit staged); that they were in the
window follows from the bearing 89-93 To right after the edit (past 082), DTK already on the next leg with line 2 = d,
and the repeatable +57..58.5 s timing. FPL 0 after each edit read as intended (P1/P7: BAE OSH FAH C29; P2/P8: C29 BAE
OSH FAH; P3/P5: BAE OSH AA FAH), with the leg bracket on BAE - OSH.

Computed at the edit (segment distance / line distance; "past" = along-track past OSH on the inbound):

| run | past | XTK inbound | BAE-OSH seg | next leg seg | next leg line | other legs (seg) | dist to FROM (BAE) |
|---|---|---|---|---|---|---|---|
| P1 | +1.03 | 2.60 L | 2.80 (end OSH) | OSH-FAH 2.80 (end OSH) | 0.70 | FAH-C29 27.8 | 54.9 |
| P2 | +0.92 | 2.75 L | 2.90 | OSH-FAH 2.90 | 0.87 | C29-BAE 52.7 | 54.8 |
| P7 | +0.49 | 3.26 L | 3.30 | OSH-FAH 3.30 | 1.52 | FAH-C29 27.4 | 54.4 |
| P8 | +0.51 | 3.36 L | 3.40 | OSH-FAH 3.40 | 1.57 | C29-BAE 52.2 | 54.4 |
| P3 | +1.50 | 1.81 L | 2.35 | OSH-AA 2.35 | 1.49 | AA-FAH 14.0 | 55.3 |
| P5 | +0.40 | 3.48 L | 3.50 | OSH-AA 3.50 | **0.38** | AA-FAH 15.5 | 54.3 |

In every run the two segment distances are equal (a tie: both nearest points are OSH; this holds anywhere on the
outside between the abeam line and the bisector), the next leg's line is nearer than the inbound's line (by 0.3 to
3.1 NM), and the FROM waypoint is 54-55 NM away. No new message was visible at the edits, but an old message prompt
was flashing the whole session, so a new one could not have been told apart.

## Controls: edits before the abeam line

| run | edit | commit | position | result |
|---|---|---|---|---|
| P6 | append C29 (far) | 22:52:11.07-11.58 (jump +35.6 s) | d 4.25, brg ~76 (first NAV 1 22:52:14.58: brg 77, Fly R 4.2, DTK 352): 0.47 before abeam, XTK 4.22 L; BAE-OSH seg 4.22 vs OSH-FAH seg 4.25 (line 2.87) | OSH kept, DTK 352, arrow flashing. Sequenced 17 s later at 22:52:28.32-28.57 **exactly at the abeam line** (brg 82, XTK 4.1) with no zero-size-turn phase: regime B (XTK > 4.0, record 2026-10-20), see finding 5 |
| P4 | insert AA after OSH (new next leg) | 22:42:28.6-29.1 (jump +30.8 s; this ENT came earlier than planned, so P4 became the control) | d 4.3, brg ~74 (taken from P1 at the same time after the jump; no NAV 1 frame): ~0.6 before abeam, XTK ~4.25; BAE-OSH 4.25 vs OSH-AA seg 4.30 (line 0.65) | OSH kept through 22:42:45.2 (status column). Sequenced to AA between 22:42:45.23 and 22:42:52.57 (the recorder stalled there), 16-24 s after the edit, about when the abeam line was due; consistent with P6's regime-B abeam sequencing, not pinned |

Both controls agree with 2026-10-27 a8: an edit before the abeam line keeps the active waypoint.

## Findings and confidence

1. **Far edit in the window (append at the end, insert at the start): the active waypoint stays**, and with it the
   zero-size turn (DTK of the next leg, line 2 = d), the flashing arrow and the sequencing point (bisector, brg 145).
   4 runs (2 append, 2 insert at the start), edits 22-50 s into a ~120 s window, sequencing 70-102 s after the edit.
   **High.**
2. **Insert right after the active waypoint in the window: the active waypoint stays**; the turn is recomputed for the
   new next leg at once (DTK 119 -> 83 in the first NAV 1 frame, 3.5-4 s after the commit), still a zero-size turn
   (line 2 = d, no new turn circle), arrow flashing, and the waypoint is sequenced at the new bisector (brg 127).
   2 runs (edit 17 s and 81 s into the window; sequencing 75.5 s and 10 s after the edit, both at the new bisector,
   so P3's 10 s is the normal sequencing, not the edit). **High** for "stays at the edit" (the commit frame and
   10-75 s of frames after it show OSH), **medium-high** for the sequencing at the new bisector (2 runs).
3. **Controls before the abeam line: the active waypoint stays** (1 far, 1 next-leg). **Medium-high** (one run each;
   agrees with a8 of 2026-10-27).
4. What distance rule the data supports: whatever the edit does, it **did not activate a leg whose segment distance
   ties with the active leg's**, and it **did not use infinite-line distances** (the next leg's line was 0.38-1.57 NM
   away against 1.81-3.48 NM for the active leg's line, in all six runs). An along-track test ("past the active
   waypoint, so sequence at the edit") is ruled out too. The distance to the FROM waypoint (54-55 NM) plays no
   visible part. This fits the #551 rule as the 90B fix states it ("the leg nearest the aircraft, unless the active
   leg is still the nearest"), with a tie counting as "still the nearest". **High** for the ties (6 of 6 in window).
5. Contrast with sequencing in regime B (XTK > 4.0): P6 (and very likely P4) sequenced at the abeam line, where the
   same two segment distances tie, so the regime-B sequencing test takes the next leg on a tie ("at least as close",
   as recorded on 2026-10-20), whereas the edit kept the active leg on a tie. The edit's re-orientation therefore does
   not behave like that sequencing test re-run with the same tie handling. **Medium-high** (P6 clean, P4 bounded by a
   recorder gap, plus the five abeam sequencings of 2026-10-20).

What the data does not rule out:
- Whether a tie keeps the **active** leg or the **earlier** leg in plan order: here they are the same leg. (Side
  observation: `Use?` of FPL 6 with the aircraft in the same tie geometry, before the bisector, activated BAE -> OSH,
  the earlier leg, 2 times (positions N44 01.23 W88 35.45, which was right on the bisector and sequenced to FAH a
  second or two later, and N43 59.82 W88 36.48); with the aircraft past the bisector (N44 01.22 W88 33.94,
  N44 01.58 W88 34.31) the first frame after `Use?` already showed FAH active, 2 times, which may be `Use?` choosing
  OSH -> FAH or choosing BAE -> OSH and sequencing within a second. Positions read on SET 1 1-3 s after `Use?`.)
- Whether the edit re-orients by nearest segment at all in this window, or skips re-orientation because the active leg
  is (one of) the nearest: indistinguishable in a tie.
- A geometry where the next leg is strictly nearer but the aircraft has not yet crossed the bisector does not exist on
  the outside: inside the window the segment distances always tie, and a new next leg that passes nearer the aircraft
  puts the aircraft past the new bisector (then a8/a11-type sequencing would mix in). The **inside** of the turn has
  no window at all: there the unit sequences at the inside bisector before the abeam line (record 2026-10-29,
  "inside"), so the inside variant could not be flown and was not attempted.
- No edit was made with the aircraft past the bisector but not yet sequenced (the 1 Hz sequencing leaves no time).
- Edits by delete were not tried in the window.

## Surprises and side observations

- **Every FPL 0 edit snapped the take-home heading** to about 355 (close to the inbound DTK 352) within 1-2 s, with GS
  dipping to 111-117 kt for a few seconds (all 8 edits, before and after the abeam line). In the controls this kept
  the aircraft heading north with XTK above 4.0, so the pass ran in regime B and sequenced at the abeam line instead of
  making the zero-size turn. A take-home artifact (take-home is unsupported); it does not touch the active-waypoint
  answer, but it changes the path after an edit, so the post-edit sequencing times are not comparable with the
  no-edit passes.
- An aside outside the window (P1 pass): an insert of LAIKE (N42 02.27 W87 47.80) between OSH and FAH a few seconds
  after OSH had already been sequenced made OSH -> LAIKE active (Fly L 0.65), the nearest leg: consistent with #551.
- The SET 1 INIT POS field takes any waypoint ident: ENT shows the waypoint page, ENT again fills lat/lon and puts the
  cursor on `Ok?`. With user waypoints at the start points a jump is about 8 clicks instead of ~60.
- Ident stepping order in the SET 1 INIT POS and USR ident fields: ... Z, 0-9, blank, A ... The FPL insert row opened
  with the last ident used as autofill (ADAME, later AA).
- The inverse (cursor) cell renders 3 like 8; several "wrong digit" scares were this.
- The COM recorder stalled 6-15 s several times between 22:42:30 and 22:43:20 (two recorders running at once then);
  no other gaps.

## Left behind

- Trainer: **running**, NAV 1 shown (line 2 switched from the CDI bar to `Fly R/L`), Leg mode, knob pushed.
- **FPL 0: C29 BAE OSH FAH**, leg OSH -> FAH active (found: GRB OSH BAE OBK with BAE -> OBK active).
- **FPL 6 new: BAE OSH FAH.** No other numbered plan touched.
- **User waypoints created: 9A (N43 56.26 W88 37.05), 9B (N43 56.97 W88 38.99), AA (N44 02.00 W88 17.00).** No
  user waypoint deleted or otherwise changed.
- **SET 1:** GS 0 (set at the end), position about N43 56.90 W88 25.17, HDG 119 (found: N43 01.63 W88 15.42, GS 0,
  HDG 170).
- **SET 4: DISABLED** (as found).
- CAL 1: one field was briefly mis-stepped and restored to `>Wpt`.
- An old message prompt is still pending.
- Scratchpad: tools in `scratchpad\t551b\` (kln.ps1, steps.ps1, shot.ps1, rec.ps1, chg.py, ev.py, seq.py, mont.py,
  runs.py, geo.py) and the recordings in `scratchpad\t551b\rec\` (c1, r1, p2-p8; 134 MB).
