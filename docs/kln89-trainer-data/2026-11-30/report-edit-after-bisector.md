<!-- The trainer agent's report of the second #553 check (2026-11-30, an FPL 0 edit right after the bisector sequencing), kept as written; summarized in docs/kln89-trainer-record.md -->

# KLN 89 trainer check: an FPL 0 edit right after the bisector sequencing at OSH (tie region), 2026-11-30

KLN 89 trainer (take-home mode, OSHKOSH DEMO database) in the VM "Windows 98", about 13:36-14:24 host time (~48 min of
trainer time). The VM was not started, stopped, reset, paused or snapshotted. The AVsoftech trainer was not used. Only
the trainer program was driven (COM mouse, COM screenshots); it was found running (NAV 1, Leg, knob pushed, FPL 0
OSH GRB OSH, SET 4 DISABLED). Nothing in the repository was touched; no GitHub activity.

## Answer in one paragraph

An FPL 0 edit committed 5.75, 10.75 and 40.5 s after OSH was sequenced at the bisector, with the aircraft still in the
tie region (BAE -> OSH and OSH -> FAH both nearest at OSH), **left FAH active with no visible interruption**: the
status column showed FAH in every 4 Hz frame through the commit (never OSH), the first NAV 1 frame 3.5-4 s later
showed `OSH -> FAH`, DTK 119 (unchanged), the arrow still flashing, and **line 2 continued the turn's run-out**:
`Fly R` was still the distance to OSH (1.8 / 1.7 / 1.3 NM against 1.6-1.7 / 1.6 / 1.2-1.3 in the no-edit control at
the same time after the sequencing; the +0.1 is the take-home heading snap below). It did not drop to the plain
cross-track to OSH -> FAH, which was about 0.8-1.0 NM at E1 and E2. So the 89 shows **no jump in line 2 and no
change of DTK** at such an edit (3 of 3 runs). One indirect hint about what happens inside: every edit snaps the
take-home heading to the DTK of a leg, and in the tie region that heading was about 352-355, the inbound BAE -> OSH
DTK, although FAH stayed active and the aircraft was tracking 89-123 before the edit (3 of 3); an edit past the
perpendicular (no tie) snapped it to 119, the OSH -> FAH DTK (1 clean run, 1 consistent). That fits "the edit picks
the earlier leg BAE -> OSH on the tie (as #553), then sequences OSH again at once, **keeping the turn state**", but
it rests on a take-home artifact, so it is medium confidence.

## Setup

- SET 4 turn anticipation: found DISABLED, **ENABLED** for all passes, **DISABLED** again at the end.
- Plan FPL 6 = BAE OSH FAH (from 2026-11-29); `Use?` of FPL 6 before every pass whose FPL 0 had been edited (E2, E3,
  E4). Inbound BAE -> OSH true 347.4 (trainer DTK 352), outbound OSH -> FAH true 113.26, 33.37 NM (DTK 119): a 126 deg
  right turn; the aircraft passes OSH on the outside (west).
- Each pass as on 2026-11-29: SET 1 INIT POS ident `C29` (far point), `Ok?`; then ident `9B` (N43 56.97 W88 38.99),
  HDG 353, GS 120 (shows 119 kt), `Ok?` (= the jump). GS 120 stayed set in SET 1 between passes; HDG was set to 353
  for every jump.
- Pass timing was very repeatable: zero-size turn (DTK 352 -> 119, line 2 = distance to OSH) 55.7-56.3 s after the
  jump, OSH sequenced at the bisector (bearing 144-145 To OSH, d 1.8) **170.0-171.0 s after the jump** (c1 171.0,
  c2 170.2, E1 170.3, E3 170.0; E2, E4 not timed from the jump).
- Recording: background 4 Hz COM screenshot recorder of the unit's screen for every pass (`rec\c1, c2, e1-e4`, file
  names = host time; 45 MB). Event times below are frame times (+-0.25 s). "Seq" = first frame with the status column
  at ~35 NM / FAH.
- Edit passes: the edit was staged on FPL 0 right after the jump (cursor on the empty row after FAH or on row 1, IR,
  ident `C29`, ENT = the APT 1 confirmation page shown with the final ENT pending). A trigger script watched the status
  column ident (OSH -> FAH) in COM screenshots, waited a set delay, clicked ENT (commit), then CRSR off and outer knob
  to NAV 1 (first NAV 1 frame 3.5-4 s after the commit). The NAV 1 line 2 `Fly L/R` format persisted across page
  changes, so no extra clicks were needed.
- Positions: in the tie region `Fly R` is the distance r to OSH (see control), and the status column gives D to FAH,
  so the position follows from two circles (along-track on OSH -> FAH = (L^2 + r^2 - D^2) / 2L, L = 33.37). Checked
  against the bearing To FAH (1 deg resolution): consistent with r = distance to OSH, not with the cross-track.
  Rounding (0.1 NM) gives about +-0.05 NM along-track and +-5 deg bearing from OSH.

## Control curves (no edit), NAV 1

Seq: c1 13:45:50.88 (jump 13:42:59.89, turn 13:43:55.64), c2 13:52:21.99 (jump 13:49:31.75, turn 13:50:28.0).
Before the sequencing the status column distance is to OSH, after it to FAH. DTK 119 in every frame from the turn on.
Arrow flashing (present/absent alternating) all along; an old `M` prompt flashing all session.

| t after seq | c1 d / Fly R / TK / brg To | c2 d / Fly R / TK / brg To |
|---|---|---|
| -7 | OSH 1.9 / 1.9 / 80 / 140 To OSH | - |
| -2 | OSH 1.8 / 1.8 / 84 / 144 | OSH 1.8 / 1.8 / 83 / 144 (-4) |
| 0 | FAH 35.1 / 1.8 / 85 / 120 To FAH | FAH 35.0 / 1.8 / 85 / 120 |
| +5 | 34.9 / 1.7 / 89 / 120 | 34.9 / 1.7 / 89-90 / 120 |
| +10 | 34.8 / 1.7 (1.6 at +11) / 93 / 120 | 34.8 / 1.6 / 93 / 120 |
| +15 | 34.7 / 1.6 / 97 / 120 | 34.7 / 1.6 / 96 / 120 (+14) |
| +20 | 34.5 / 1.5 / 102 / 120 | 34.5 / 1.5 / 101 / 120 |
| +25 | 34.4 / 1.5 / 105 / 120 | 34.4 / 1.4 / 104 / 120 (+24) |
| +30 | 34.2 / 1.4 / 111 / 121 | 34.2 / 1.4 / 110 / 121 |
| +35 | 34.1 / 1.3 / 114 / 121 | 34.0 / 1.3 / 113 / 121 (+34) |
| +40 | 33.9 / 1.3 / 119 / 121 | 33.9 / 1.3 / 118 / 121 |
| +45 | 33.7 / 1.2 / 123 / 121 | 33.7 / 1.2 / 123 / 121 (+46) |
| +50 | 33.6 / 1.2 / 128 / 121 | 33.6 / 1.2 / 127 / 121 |
| +56 | 33.4 / 1.1 / 133 / 121 | 33.4 / 1.1 / 133 / 121 |
| +60 | 33.3 / 1.1 / 136 / 121 | 33.3 / 1.1 / 137 / 121 |
| +66 | 33.1 / 1.0 / 140 / 120 | 33.1 / 1.0 / 139 / 120 |
| +70 | 33.0 / 0.99 / 142 / 120 | - |
| +80 | 32.7 / 0.86 / 143 / 120 | - |
| +90 | 32.4 / 0.74 / 143 / 120 | - |
| +100 | 32.1 / 0.62 / 142 / 120 | - |
| +110 | 31.9 / 0.51 / 140 / 120 | - |

- **Line 2 after the sequencing is the distance to OSH, not the cross-track of OSH -> FAH**: at the sequencing
  (d 1.8, brg 145 To OSH mag = 320 from OSH true) the computed cross-track to OSH -> FAH is 0.7-0.8 L and the distance
  to FAH 35.0-35.15 (shown 35.1), while `Fly R` stays 1.8. So the zero-size turn's run-out continues past the
  sequencing, with no step in line 2 or DTK at the sequencing itself (1.8 -> 1.8, DTK 119 -> 119; only the leg header
  and the status column change).
- **Perpendicular to OSH -> FAH through OSH (end of the tie region): crossed about 55 s after the sequencing**
  (+-3 s; along-track -0.21 at +50, -0.01 at +56, +0.09 at +60, from r and D). There r = |XTK| (~1.1), so line 2
  passes smoothly from "distance to OSH" to the plain cross-track; no kink is visible in either curve.
- The take-home keeps turning right through the leg's course (TK 85 -> 143) and then converges on the leg.

## Edit runs

All edits were committed on FPL 0 (`C29` appended after FAH, or inserted before BAE). Position at the commit from the
control (identical path up to the commit): r / D -> along-track on OSH -> FAH, bearing from OSH (true), segment
distances.

| run | edit | seq | commit frame (t after seq) | position at commit | tie? | status column through the commit | first NAV 1 after (t) | line 2 / DTK / TK vs control at the same t |
|---|---|---|---|---|---|---|---|---|
| E1 | append C29 after FAH | 13:58:06.86 | 13:58:12.61 (+5.75) | r 1.7, D 34.95: along -1.57, xtk 0.65 L, ~316 (+-5) from OSH (bisector 320.4; already sequenced) | yes: BAE->OSH seg 1.70 = OSH->FAH seg 1.70 | FAH 34.9 in every frame 13:58:08-16.4 (8 s, 4 Hz), never OSH; rows `2:OSH 3:FAH 4:C29 5:___`, leg bracket on OSH-FAH | 13:58:16.60 (+9.75): `OSH -> FAH` | Fly R **1.8** / DTK **119** / TK **355** vs control 1.6-1.7 / 119 / 93. Arrow flashing. Fly then 1.9, 2.0, 2.2 as the aircraft flies north, then holds 2.2 while it turns back right (TK 355 -> 105 by +50 s) |
| E2 | insert C29 before BAE | 14:04:05.09 | 14:04:15.84 (+10.75) | r 1.65, D 34.8: along -1.42, xtk 0.84 L, ~324 from OSH | yes: 1.65 = 1.65 | FAH 34.8/34.7 in every frame 14:04:06-19.1, never OSH. Rows `1:C29 2:BAE 3:OSH 4:FAH`; the leg bracket and the Dis column stayed drawn at the pre-insert rows (bracket on rows 2-3, `35` beside row 3) for the 3.3 s on the page: stale drawing (see surprises) | 14:04:19.34 (+14.25): `OSH -> FAH` | Fly R **1.7** / DTK **119** / TK **355** vs control 1.6 / 119 / 96. Arrow flashing. Fly then rises 1.8, 1.9 (heading north) |
| E3 | append C29 after FAH | 14:10:55.06 | 14:11:35.56 (+40.5) | r 1.3, D 33.9: along -0.51, xtk 1.20 L, ~000 from OSH | yes: 1.30 = 1.30 | FAH 34.0/33.9 in every frame 14:10:56-14:11:39.1, never OSH; bracket on OSH-FAH | 14:11:39.54 (+44.5): `OSH -> FAH` | Fly R **1.3** / DTK **119** / TK **355** vs control 1.2-1.3 / 119 / 123. Arrow flashing. Fly then 1.4, 1.5, 1.6 (heading north) |
| E4 (no-tie control) | append C29 after FAH | 14:17:09.96 | 14:18:22.96 (+73.0) | Fly ~0.95 (= xtk past the perpendicular), D 32.9-33.0: along **+0.49**, xtk 0.95 L | **no**: BAE->OSH seg (end OSH) 1.07 vs OSH->FAH 0.95 | FAH 33.2-32.9 in every frame, never OSH | 14:18:26.47 (+76.5): `OSH -> FAH` | Fly R **0.95** / DTK **119** / TK **119** vs control ~0.90 / 119 / 143. Fly then 0.95 -> 0.92 over 10 s, TK 119 -> 128 |
| E2b (no-tie, same pass as E2) | delete C29 (row 1) | (E2) | 14:05:47.09 (+102, 91 s after E2's commit) | D 33.0, Fly 1.5 (first NAV 1): along about +0.41, xtk ~1.55 L | no, but close: BAE->OSH ~1.60 vs OSH->FAH ~1.55 | FAH 33.0 in every frame | 14:05:52.09: `OSH -> FAH` | Fly R 1.5 / DTK 119 / TK 122 (TK 118 at 14:05:06 before the edit; 122 -> 127 after). No path control (E2's first edit had changed the path) |

Tie-region check: in E1-E3 the computed along-track on OSH -> FAH was -1.57, -1.42, -0.51 NM (before OSH), so both
segment distances were the distance to OSH; the perpendicular is crossed ~55 s after the sequencing without an edit,
and each edit run was on the control path up to its commit. All three were **in the tie region at the commit**. E4
and E2b were past the perpendicular (no tie).

Status column, checked by machine over all frames around each commit (lit-pixel signature of the ident cell): only two
states occurred, `FAH` (on FPL 0 / APT 1) and the NAV 1 ground speed, in E1-E4 and E2b. No frame showed OSH.

Line 2 against the plain cross-track: had line 2 switched to the cross-track of OSH -> FAH at the edit, E1 would show
about 0.9 (0.65-0.8 L at the commit plus ~0.12 for 4 s of northbound flight) and E2 about 0.95, against the 1.8 and
1.7 seen. The bearing To FAH in those frames (120-121 mag, 1 deg resolution) puts the aircraft 0.3-1.3 NM left of the
leg line and 1.6-2.1 NM from OSH, consistent with line 2 = distance to OSH. E3 cannot separate the two (r 1.3 vs
xtk 1.2 there).

The +0.1 NM against the control in E1/E2 is explained by the heading snap: 3.5-4 s on heading ~355 from a point
316-324 deg from OSH adds about 0.10-0.13 NM to the distance to OSH, where the control (TK 89-96) loses ~0.03.

## Findings and confidence

1. **The active waypoint stays FAH through an FPL 0 edit in the post-sequencing tie region**; OSH never appears in the
   status column at 4 Hz, and NAV 1 3.5-4 s later shows `OSH -> FAH`. 3 runs (commit +5.75, +10.75, +40.5 s; append at
   the end twice, insert at the start once). **High** for "no visible change at 4 Hz". A re-activation of BAE -> OSH
   followed by a re-sequencing within the same calculation cycle (<0.25 s, before the display updates) is **not**
   ruled out; see finding 4.
2. **Line 2 continues the zero-size turn's run-out across the edit**: it stays the distance to OSH (1.8 / 1.7 / 1.3)
   and does not drop to the plain cross-track (~0.9 in E1/E2). Difference to the no-edit control at the same time
   +0.1 / +0.1 / 0-0.1 NM, explained by the take-home heading snap. **High** for E1/E2 (2 runs that separate the two
   readings; E3 agrees but does not separate them).
3. **DTK stays 119 and the arrow keeps flashing** across the edit; no new flag, no new message seen (an old `M` prompt
   was flashing all session, so a new message could not have been told apart). 3 of 3. **High** for DTK and arrow.
4. **Indirect: the edit seems to choose BAE -> OSH on the tie and sequence OSH at once.** Every FPL 0 edit snaps the
   take-home heading. In the tie region it snapped to about 352-355 (TK 355 in the first frame 3.5-4 s later, then
   turning right at 1-2 deg/s), the inbound DTK 352, although FAH was active and TK was 89-123 before the edit
   (3 of 3). Past the perpendicular it snapped to 119, the OSH -> FAH DTK (E4, TK 143 -> 119; E2b TK 122 after, no
   snap to 352). The SET 1 heading (353) is ruled out as the snap target by E4. On 2026-11-29 all 8 edits snapped to
   ~355 with BAE -> OSH active. So the snap follows the DTK of the leg the re-orientation picked, which says the 89
   picked the **earlier** leg BAE -> OSH on the tie (as in #553) and then advanced to FAH before the next display
   update, **keeping the turn state** (finding 2). **Medium**: 3 + 2 runs consistent, but it rests on how the
   trainer's take-home steering reacts, which is an artifact of the trainer, not of the unit.
5. **Past the perpendicular (no tie) an edit keeps OSH -> FAH, and line 2 continues as the cross-track** (E4: 0.95 vs
   control ~0.90; the control would read ~0.95 at the commit itself). 1 clean run + E2b. **Medium-high**.
6. The control: after the sequencing at the bisector, line 2 stays the distance to OSH (no step at the sequencing) and
   becomes the cross-track only when the aircraft crosses the perpendicular through OSH, ~55 s later, without a kink.
   2 runs, identical within 0.1 NM. **High.**

## What the data does not rule out

- Whether the 89 internally re-activates BAE -> OSH for a sub-second moment at a tie-region edit (finding 4 suggests
  yes) or keeps the active leg; the display cannot show it at 4 Hz, only the take-home heading hints at it.
- Whether the turn state survives because the 89 keeps it across the re-orientation or because the re-orientation is
  skipped for the active turn: indistinguishable on the display.
- No edit was made between the abeam line and the bisector in this session (done on 2026-11-29), and none on the
  inside of the turn.
- No edit by delete was made in the tie region (only E2b, past the perpendicular).
- An edit with NAV 1 on screen at the commit is not possible on the 89 (single page; edits need the FPL page), so
  line 2 at the very edit frame was not seen; the first NAV 1 frame was 3.5-4 s after each commit.

## Surprises and side observations

- **The heading snap target differs with the geometry** (finding 4): 352-355 in the tie region, 119 past the
  perpendicular. On 2026-11-29 it was read as "every edit snaps to ~355"; that was always the active leg's DTK there.
- **Line 2 is the distance to the turn point after the sequencing** for the whole run-out (until the perpendicular),
  so in the trainer there is no line 2 step at a bisector sequencing at all.
- **Stale FPL 0 drawing after an insert at the top (E2)**: for 3.3 s (until I left the page) the idents had shifted
  down (`1:C29 2:BAE 3:OSH 4:FAH`) but the leg bracket and the distance column were still drawn at the old rows
  (bracket on rows 2-3, i.e. looking like BAE-OSH, `35` beside OSH, `----` beside FAH), while the status column said
  FAH 34.7. When I came back 90 s later (to delete C29) the bracket was on OSH-FAH (rows 3-4). A display lag, like the
  `Use?` lag noted this morning; do not read the leg bracket in the first seconds after an insert.
- The status column ident flashed (blank phases) on non-NAV pages before the sequencing (from the jump on, together
  with the `M` prompt) but not after the sequencing. The trigger script used the brightest of 9 polls as its baseline.
- Repeatability of the pass: sequencing 170.0-171.0 s after the 9B jump in 4 timed passes.
- SET 1 INIT POS ident entry: from the empty field, IR gives `A`; IL twice gives `8` (inverse cell, autofill `82C`);
  IR then `9` (`91C`); OR, then IR 11 times from `1` gives `B` = `9B`. IR 3 from empty = `C29`.

## Left behind

- Trainer: **running**, NAV 1 shown (line 2 `Fly R`), Leg mode, knob pushed, the old message prompt still pending.
- **FPL 0: BAE OSH FAH C29**, leg OSH -> FAH active (found: OSH GRB OSH with OSH -> GRB active).
- Numbered plans: none created or changed (FPL 6 used with `Use?` only).
- User waypoints: none created or changed (9A, 9B, AA still there).
- **SET 1: GS 0** (set at the end with `Ok?`), position about N43 58.47 W88 29.24, HDG 133 (found: N44 31.26
  W88 12.53, GS 0, HDG 223).
- **SET 4: DISABLED** (as found; ENABLED during the passes).
- Scratchpad (`...\scratchpad\trainer-edit-after-bisector\`): kln.ps1, steps.ps1, shot.ps1, rec.ps1, geo.py (+
  vors.json, extra.json) copied from this morning; new: trig.ps1 (status-column change trigger + delayed ENT),
  chg.py (region change finder), mont.py (frame montage). Recordings `rec\c1, c2, e1-e4` (45 MB, delete when no longer
  needed).
