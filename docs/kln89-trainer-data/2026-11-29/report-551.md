<!-- The trainer agent's report of the #551 check (2026-11-29), kept as written; summarized in docs/kln89-trainer-record.md -->

# KLN 89 trainer check for #551: which FPL 0 edits re-orient the active leg (2026-11-29)

KLN 89 trainer (take-home mode, OSHKOSH DEMO database) in the VM "Windows 98". The VM was not started, stopped,
reset, paused or snapshotted by the agent. The AVsoftech 90B trainer was NOT used (time; it is unreliable anyway).
All runs at GS 0 except the four fly-pasts (GS 120, frozen with SET 1 GS 0 + Ok? where noted). SET 4 turn
anticipation: DISABLED throughout.

## Method

- Waypoints are VORs. Their coordinates were read on the trainer's VOR pages and match current navdata to 0.01'
  (OSH N43 59.43 W88 33.36, BAE N43 07.01 W88 17.06, GRB N44 33.31 W88 11.69, BUU N42 41.36 W88 18.11,
  MSN N43 08.69 W89 20.38, ENW N42 35.94 W87 55.90, BJB N43 25.32 W88 07.52, DLL N43 33.05 W89 45.82,
  RHI N45 38.03 W89 27.47, ESC N45 43.36 W87 05.38, FAH N43 46.13 W87 50.92; OBK N42 13.43 W87 57.10 differs from
  current data by 0.15' in latitude, irrelevant here). KMSN taken from current data (N43 08.39 W89 20.25).
- Leg distance = great-circle distance from the aircraft to the leg SEGMENT (cross track when the along-track position
  lies inside the leg, otherwise the distance to the nearer end). Spherical earth, R = 3440.065 NM. In every run the
  unit's own Fly L/R value for the newly active leg matched my computed value to 0.1 NM, so the geometry is confirmed
  by the unit itself.
- Each edit was read on FPL 0 (arrow/bracket, distances) and NAV 1 (`X -> Y`, Fly L/R, distance, To bearing) right
  after the confirming ENT. "Re-oriented" = the active leg changed at once, in the same screen update as the edit.
  No message (M prompt) and no status text appeared at any of the plan edits; the only messages seen were the
  ordinary `GPS Course is ...` messages after a Direct To.
- Resetting FPL 0: `Use?` of a numbered plan (FPL 1 BAE OSH GRB, used normal and `Inverted?` = GRB OSH BAE;
  FPL 2 BAE OSH; FPL 3 GRB KMSN BAE OSH; FPL 4 BUU MSN OSH BAE). `Use?` itself always activated the nearest leg.

## Positions

- P1a N43 12.62 W88 14.15 (6 NM from BAE on the line BAE-BJB). Plan GRB OSH BAE: OSH->BAE active, TO, Fly R 3.3,
  6.0 NM, To 206. Computed: OSH-BAE 3.30 (along 48.75 of 53.76), GRB-OSH 48.9; candidate legs: BAE-BJB 0.00,
  BAE-ENW 6.00 (end), BAE-BUU 6.00 (end), BUU-ENW 31.4, BUU-GRB 1.61, GRB-ENW 9.74, ENW-BJB 6.94, BAE-GRB 1.87,
  RHI-ENW 0.41.
- P1b N44 26.73 W88 22.23 (10 NM from GRB on GRB-DLL). Plan BAE OSH GRB: OSH->GRB active, TO, Fly R 4.1, 10.0 NM.
  Computed: OSH-GRB 4.09, BAE-OSH 28.5, GRB-DLL 0.00, GRB-ESC 10.00 (end), ESC-DLL 10.49.
- P6 N43 12.59 W88 24.13 (on the line BUU-OSH). Plan BUU MSN OSH BAE: OSH->BAE active, TO, Fly L 3.8, 7.6 NM.
  Computed: OSH-BAE 3.81, BUU-MSN 24.4, MSN-OSH 31.9, BUU-OSH 0.00, MSN-BUU 24.4.
- Fly-pasts north of OSH on the extension of BAE-OSH (track 347 true): BAE-OSH stays active with the FROM flag
  (NAV 1 `BAE -> OSH`, To bearing 172 = behind, Fly R 0.01). At d NM past OSH: BAE-OSH = d (end point);
  GRB-KMSN 0.4 / 0.06 / 0.6 / 1.0 / 1.3 at d = 5 / 5.5 / 6.5 / 7 / 7.5; GRB-MSN about the same (0.32 at d=5.2);
  OSH-RHI 0.73 at d=5.2; RHI-GRB about 32; OSH-FAH = d (it starts at OSH and points away).
- Fly-past south of BAE on the extension of OSH-BAE: frozen at N43 01.63 W88 15.42, 5.5 NM past BAE, OSH->BAE FROM
  (To bearing 353 = behind). Computed: OSH-BAE 5.52 (end), BAE-OBK 0.27.

## Results per case

### 1. Append at the end, TO flag: re-oriented to the new leg (high, 2/2)
- R1a P1a, GRB OSH BAE + append BJB: OSH->BAE (3.30) became BAE->BJB at once, Fly L 0.00, 13.6 NM, To 026.
- R1b P1b, BAE OSH GRB + append DLL: OSH->GRB (4.09) became GRB->DLL at once, Fly L 0.00, 80.8 NM.

### 2. Append at the end, FROM flag: re-oriented to the new leg (high, 2/2)
- R2a frozen 5.2 NM past OSH (N44 04.52 W88 34.98), plan BAE OSH, BAE->OSH FROM (5.23): append RHI ->
  OSH->RHI at once, Fly L 0.74 (computed 0.73), 101 NM.
- R2a' frozen 5.5 NM past BAE, plan GRB OSH BAE, OSH->BAE FROM (5.52): append OBK -> BAE->OBK at once,
  Fly L 0.28 (computed 0.27), 50.0 NM.
- Variant "appended leg not nearest, another existing leg is" (= R7b below): appending FAH (OSH-FAH 6.9, a tie with
  the active leg) at 6.9 NM past OSH made the existing leg GRB->MSN (about 0.9) active, not the appended leg.

### 3. Append at the end, new leg farther than the active one: no change (high, 6 runs)
- P1a: append ENW (BAE-ENW 6.00 vs active 3.30), twice; then append BJB after ENW (ENW-BJB 6.94); FPL 0 and NAV 1
  unchanged (OSH->BAE, Fly R 3.3).
- P1b: append ESC (GRB-ESC 10.00 vs 4.09), twice; append DLL after ESC (ESC-DLL 10.49): unchanged (OSH->GRB, Fly R 4.1).

### 4. Edits behind the active waypoint that create a nearer leg: re-oriented to the nearest leg (high, 5/5)
- R4b insert between two later waypoints: P1a, GRB OSH BAE BUU ENW, insert GRB between BUU and ENW -> BUU->GRB
  active, Fly L 1.6 (computed BUU-GRB 1.61 vs active 3.30), 80.7 NM.
- R4a insert right after the active waypoint: P1a, GRB OSH BAE ENW, insert BJB between BAE and ENW -> BAE->BJB,
  Fly L 0.00. P1b, BAE OSH GRB ESC, insert DLL between GRB and ESC -> GRB->DLL, Fly L 0.00.
- R4d delete behind the active waypoint: P1a, GRB OSH BAE ENW BJB, delete ENW (joining leg BAE-BJB 0.00) ->
  BAE->BJB. P1b, BAE OSH GRB ESC DLL, delete ESC (joining GRB-DLL 0.00) -> GRB->DLL.

### 5. Insert behind the active waypoint, new legs farther: no change (high for the reading, 1 run)
- P1a, GRB OSH BAE ENW, insert BUU between BAE and ENW (BAE-BUU 6.00, BUU-ENW 31.4 vs 3.30): unchanged.

### 6. Edit in front of the FROM waypoint that creates a nearer leg: re-oriented (high, 3/3)
- R6a P6 TO flag, BUU MSN OSH BAE, delete MSN (joining BUU-OSH 0.00 vs active 3.81) -> BUU->OSH, Fly L 0.00, 47.3 NM.
- R6b P6 TO flag, same plan: first delete BUU (MSN OSH BAE, no nearer leg) -> unchanged; then insert BUU between
  MSN and OSH (BUU-OSH 0.00) -> BUU->OSH, Fly L 0.00.
- R6F FROM flag, frozen 5.2 NM past OSH, BAE OSH: insert GRB in front (GRB-BAE 15.4) -> unchanged; then insert MSN
  between GRB and BAE (GRB-MSN 0.32 vs active 5.23) -> GRB->MSN, Fly R 0.31, 64.8 NM.
- So the #440 "insert in front of the FROM changes nothing" holds only because the active leg was the nearest.

### 7. "Any change" test: an existing, unedited leg is nearer and the edit creates no nearer leg: re-oriented to that existing leg (high, 2/2)
- R7a plan GRB KMSN BAE OSH, flying at 119 kt past OSH (stale BAE->OSH FROM): at 6.9-7.0 NM past OSH insert RHI
  before GRB (new leg RHI-GRB about 32 NM away) -> GRB->KMSN active at once, Fly L 1.0 (computed about 1.0),
  66.3 NM, and the take-home aircraft turned onto it.
- R7b plan GRB MSN BAE OSH, same fly-past: at about 6.9 NM past OSH append FAH (OSH-FAH 6.9 = tie with the active
  leg, nothing nearer) -> GRB->MSN active at once, Fly L 0.87 (computed about 0.9), 66.0 NM.
- With a plan leg active, the edit itself is the trigger, not a new nearer leg.

### 8. Direct To active: kept (high, 4 edits in 2 setups)
- P1a, GRB OSH BAE, D-> BAE (target in FPL 0; NAV 1 `D-> BAE`, Fly R 0.00, DTK 206): append BJB (BAE-BJB through
  the aircraft) -> D-> BAE kept; insert GRB between BAE and BJB (BAE-GRB 1.87) -> kept.
- P1a, GRB OSH BAE, D-> MSN (outside FPL 0; 48.6 NM, DTK 271; FPL 0 distances dashed): append BJB -> kept;
  insert GRB between BAE and BJB -> kept.

### 9. OBS mode: kept; back to Leg depends on the side (medium-high, 1 run per side)
- P1a, GRB OSH BAE, OSH->BAE, OBS key: `-> BAE`, course 165, Fly R 3.3, To 199. (Side note: OBS mode showed the
  course and bearing about 7 degrees lower than Leg mode's DTK 173 / To 206 for the same geometry, as if a different
  magnetic variation were applied.)
- TO side (course 165): append BJB -> BAE, course and Fly R 3.3 kept. OBS -> Leg: stays `-> BAE` with no FROM
  waypoint, DTK 173, Fly R 3.3, a single arrow on BAE in FPL 0; NOT re-oriented although BAE-BJB was at 0.00 NM.
  In that state two more edits changed nothing: append ENW (BJB-ENW 6.94) and insert RHI between BJB and ENW
  (new leg RHI-ENW 0.41, nearer than the active 3.3). So the leg-less `-> BAE` state behaves like a Direct To,
  not like a plan leg (1 setup, 2 edits).
- FROM side (course turned to 345, CDI FROM flag, Fly L 3.3): append BJB -> kept. OBS -> Leg: BAE->BJB (the nearest
  leg, 0.00) became active as a plan leg, TO, 13.6 NM.
- This matches 2026-11-25/27 (TO side keeps the waypoint without a FROM, FROM side takes the nearest leg).

## Rule the data supports

In Leg mode, whenever FPL 0 is edited (append, insert or delete, anywhere in the plan: behind the active waypoint,
in front of the FROM waypoint, or at the far start of the plan) while a plan leg (FROM -> TO) is active, the unit
activates the leg of the new FPL 0 nearest the aircraft (distance to the leg segment), with the TO or the FROM flag
alike. When the active leg is still the nearest, nothing visibly changes (cases 3, 5 and the earlier #440 and a7
runs). This is the same re-orientation as `Use?`, a SET 1 re-initialization and a cancelled Direct To.

Exceptions seen: a Direct To (target in FPL 0 or not) is kept through any edit; in OBS mode the OBS waypoint and
course are kept; and the leg-less `-> WPT` state after OBS -> Leg on the TO side is kept even when an edit creates a
nearer leg.

Not ruled out:
- "Any FPL 0 edit re-orients" vs "an edit re-orients unless a Direct To / leg-less state is active" are the same
  thing on this data. The two decisive "any change" runs (R7a/R7b) both used a flown-past last leg with the FROM flag
  as the stale leg, the only way found to hold a stale leg; a stale leg in the middle of the plan with the TO flag
  could not be produced, because every edit and every re-initialization re-orients.
- Ties: in R7b the appended leg tied the active leg; the nearest (GRB-MSN) won clearly, so tie-breaking is unknown.
- The distance measure: all decisive runs had at least a factor of 2 between the nearest leg and the next. It is not
  the distance to the infinite great-circle line (R2a/R2a': the active leg's line passed through the aircraft, yet
  the appended leg at 0.3-0.7 NM won; consistent with #538), but segment-distance details (e.g. end-point handling,
  ties) are not pinned.
- Edits of a numbered plan, of a waypoint's coordinates, or of procedures/approaches in FPL 0 were not tested.

## Surprising / side notes

- The #440 and a7 "nothing changes" observations were artifacts of the geometry: the aircraft was on the active leg.
- The take-home aircraft turned onto the newly active leg immediately after R7a/R7b (TK 211-212 vs DTK 216).
- OBS mode course/bearing about 7 degrees off the Leg-mode DTK/bearing (case 9); not investigated, possibly a
  trainer quirk.
- No message, status text or page change accompanied any re-orientation.

## Left behind

- Trainer: KLN 89 running (it was at the take-home warning at the start; the startup pages were acknowledged), NAV 1,
  Leg mode, knob pushed. A `GPS Course is 271` message was viewed earlier; no message known to be pending.
- FPL 0: GRB OSH BAE OBK, BAE->OBK active (Fly L 0.28, 50.0 NM).
- Numbered plans: FPL 1 BAE OSH GRB (unchanged), FPL 2 changed from GRB KMSN BAE OSH to BAE OSH, FPL 3 GRB KMSN
  BAE OSH (unchanged), FPL 4 BUU MSN OSH BAE (new), FPL 5 GRB OSH (new, unused). Others not touched.
- User waypoints: none created, none deleted.
- SET 1: N43 01.63 W88 15.42, GS 0, HDG 172. SET 4: turn anticipation DISABLED (not changed).
- The previous FPL 0 (GRB KMSN BAE ... KMKE with a Direct To KMSN, left by the #546 check) was overwritten.
- AVsoftech 90B trainer: not started.
