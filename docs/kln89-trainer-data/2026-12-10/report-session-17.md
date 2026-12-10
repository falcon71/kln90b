# KLN 89 trainer: the course message after a Direct To, the magnetic variation coverage and the sky search (2026-12-10, session 17)

The report of the agent that checked the KLN 89 trainer (`Kln89.exe`, `KLN 89B`, ORS 02) in the VM "Windows 98" for
Task 11 of session 17. Every screen was read dot by dot from lossless COM screenshots with `screen.py`
(`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer/`). Screenshots are in the maintainer's local library,
`D:/from7/x-plane/KLN90/89 trainer pics/2026-12-10/session-17/`, outside the repository (`q2-n76-msg.png`,
`q2-s62-msg.png`, `q2-s62-fresh-msg.png`, `q1-turn-msg.png`, `q1-run2-msg.png`, `q3-init-far.png`,
`q3-userdata-lost-msg.png`). The VM was not started, stopped, reset or paused. The trainer was closed with its
title-bar X and started again twice. About 90 minutes, mouse only.

## Found state

Running maximized on OTH 6 (`SW REVISION`, `Host t07`, `Rcvr --`, `DB 014`), nothing active, FPL 0 empty. SET 1
N 0°00.09' W 0°00.10', `0kt`, heading `5°`; SET 2 `Mag Var: >Auto`. The knob was pushed in. The Explorer windows
`kln89sim` and `Kln90b` were open behind it, and `C:\kln89sim` held `user.dat`, `userBak`, `user.dat.bak...`.

## 1. `GPS Course is` at the turn after a Direct To (high that it comes; medium on the rule behind it)

Plan FPL 0 `BAE OSH GRB` (BAE is the VOR BADGER, OSH the VOR OSHKOSH, GRB the VOR GREEN BAY), take-home aircraft at
GS 999 (SET 1: one IL click on the GS field gives 999) flying the Direct To, status column watched with
a cropped screenshot every ~0.5 s. The Direct To itself posted `GPS Course is nnn°` each time, read once and gone.

- **Run 1, Direct To `OSH` (the plan's second waypoint, BAE first):** DTK 148 (flown 151), at OSH the leg switched to
  OSH -> GRB, DTK 30: a turn of about 120°. **The message came with the leg switch**: in the frame where the status
  column changed from `OSH` to `GRB` the next frame showed the `M` prompt, and the message page read
  **`*GPS Course is 30°`** (`q1-turn-msg.png`). The `M` flashed from then on until read.
- **Run 2, Direct To `BAE` (the plan's first waypoint):** DTK 288, at BAE the leg switched to BAE -> OSH, DTK 352:
  a turn of 64°. Again `M` and **`*GPS Course is 352°`** (`q1-run2-msg.png`). The log showed the active waypoint
  already changed when the prompt was first seen (the monitor lagged the switch by a few seconds in this run, so
  the exact moment is not read for run 2).
- So **both a 64° and a 120° turn out of a Direct To posted the message.** The record of 2026-10-26 (117°, nothing,
  "unexplained") is not reproduced here. A difference that could explain it was not found: here GS 999, both runs
  with the aircraft well inside its roll-in. Not tried: the same at a slow GS.
- Side reading (low): a SET 1 position jump (to N 0 E 0, with the plan still in FPL 0 and the Direct To to BAE
  active) re-oriented the unit onto a plan leg and posted `GPS Course is 318°` as well.

## 2. Outside the magnetic variation coverage (high)

SET 2 `Mag Var: >Auto` throughout (SET 2 shows no value in Auto in this trainer, also at covered positions).
Positions set on SET 1 at GS 0, `Ok?` ENT, `M` read from NAV or SET pages.

- **N 76°00 W 0°00, then S 62°00 W 0°00 (from N 0 and from N 44 W 88):** within about 2 s (not in the first
  screenshot after ENT, in the second) the **`M` prompt came with the page `*Magnetic Var Invalid` / ` Nav Data
  Referenced` / ` To True North`** (rows 0 to 2, `*` in cell 0) (`q2-n76-msg.png`, `q2-s62-fresh-msg.png`).
- **`Outside Auto Magvar` / `Coverage Area` never came**, not at N 76, not at S 62, with the message page opened
  directly and after waiting (high; the page holds only the one three-row message).
- **It stays once read:** after MSG back the `M` prompt came back at once and stayed (a condition message, as a
  lasting one: the same on S 62). Reading it did not remove it.
- **It goes with the cause:** a SET 1 re-initialization to a covered position (N 44 W 88, N 42°30 W 88) removed the
  prompt at once, no message page needed (two times). Re-entering an uncovered position brought the message again.
- The boundary (74° N, 60° S) was not walked; only 76 N and 62 S read.

## 3. `Search-the-Sky` / `Acquisition Started` (high that these runs did not raise it)

The trainer simulates no satellites (OTH 1 `State -----`, OTH 2 dashed).

- **Relaunch with the stored position far away:** SET 1 N 0 -> S 34°00 E 151°00 (Sydney, 8000 NM from the plan; also
  with FPL 0 `BAE OSH GRB` and the Direct To active), trainer closed, started again. The start-up pages: self test
  `Pass`, **Initialization with the kept position `S 34°00.00' E 151°00.00'`, `Ref ----`**, `OSHKOSH DEMO` / `Expired`
  (Acknowledge?), FOB (`0008` kept), then NAV 1. **No message, no `M`**; the message page read `No Message`
  (`q3-init-far.png`). Watched for the whole start-up and 20 s afterwards.
- **Relaunch with the user data gone** (the stand-in for a lost almanac, since the trainer has none): `user.dat` sent
  to the recycle bin (a copy was kept, deleted again at the end), trainer started. Start-up: position **N 0°00 E 0°00**,
  FOB `0000`, then NAV 1 with the CDI flag and `M`: **`*User Data Lost` and `*User Data Base Lost`**, nothing
  about the sky (`q3-userdata-lost-msg.png`). Both read, the `M` went; 50 s more of watching raised nothing.
- Side reading (medium): **the FOB page refused ENT on `Ok?` while the value was `0000`** (the trainer did not leave
  the page, also after waiting 8 s and with a different click spot); with `0008` the first ENT left it. Not tried:
  `Full?` first (the earlier record says it loads `0000`).
- So the trainer does not raise the sky search in a normal start-up, at a far stored position, or after losing the user
  data. It may simply not model the receiver (consistent with no satellites). A carried-over text of the older
  software that ORS 02 never raises is the likely reading, but this is the absence of a message in three tries
  (medium).

## Not found out

- Whether a slow GS (or no turn anticipation, SET 4) changes the course message at the turn.
- The magvar coverage edges, and the message with a manual variation outside coverage.
- Any state of the trainer that shows `Acquisition Started`.

## Left different from the found state

Nothing in the program: running maximized on OTH 6, FPL 0 empty, nothing active, FOB 8, `Auto`. SET 1 is
N 0°00.00' E 0°00.00' (found N 0°00.09' W 0°00.10'), GS 0, heading 5. The user data are those the trainer wrote:
the second relaunch had started on fresh data (user waypoints, remarks and settings of the earlier sessions are
gone, as with the `user.dat` loss of 2026-11-29). A backup file `Copy of user.dat` was made and deleted again; the old
`userBak` and `user.dat.bak...` were not touched.
