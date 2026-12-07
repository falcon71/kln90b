# Session 8b of the KLN 89: the messages, NAV 2, NAV 3, OTH 4 and the active waypoint over a power cycle

Written on 2026-12-07 on the branch `kln89-session8b-messages`, from the brainstorming with the maintainer on 2026-12-06
and 2026-12-07 and the three trainer checks of 2026-12-06 for this session
(`docs/kln89-trainer-data/2026-12-06/report-session-8b.md`, `report-session-8b-remarks.md`, `report-session-8b-nav.md`;
their screenshots are in the maintainer's library, `2026-12-06/session-8b*/`). Page numbers are pages of the *KLN 89/89B
Pilot's Guide*; a file named without a project (`MessageHandler.ts`) is a file of the KLN 90B.

## 1. Intent

The rest of the roadmap's block 8. The unit tells the pilot what happened through its messages: the `M` prompt, the
message page, and the first messages, of which `GPS Course is` after a Direct To is the one a pilot meets on every
flight. NAV 2 shows the present position and saves it as a user waypoint, NAV 3 the times of the flight. OTH 4 marks
the active user waypoint and refuses to delete it. A power cycle keeps the Direct To over a short power-off, as the
KLN 90B does, and the first page after the start-up follows the last active waypoint.

The message engine is the same in both units, so it moves to the core, and session 17's audit builds on it.

## 2. Goals, non-goals, anti-goals

**Goals**

- The KLN 90B's message model in the core (`Message`, `OneTimeMessage`, `MessageHandler`), cut loose from the KLN
  90B's airspace and status line classes; the KLN 90B unchanged in behavior.
- The `M` prompt pulled from the handler by the status column, in place of the cached bus event of session 1.
- The message page (3-17, 3-18) with its keys, and MSG over the pushed pages.
- The messages of this session: `GPS Course is nnn°` (B-3), `All Wpt Remarks Used` / `Delete on OTH 5 Page` (B-1)
  with the scratchpad `Remrks` / `Full` it already has, and `WPT xxxxx Deleted` (B-6) for a last active waypoint that
  is gone.
- The 5-minute rule of a power-off (`RESET_TIME`) in the core: the Direct To survives a shorter power-off.
- The last active waypoint restored at the boot, and the first page after the start-up chosen from it (3-7).
- NAV 2 (3-39) with its two formats and its reference, and the Save page (4-31) that stores the present position as a
  user waypoint `USR##`, or overwrites an existing one.
- NAV 3 (3-40) with the time and its zone, the departure time, the ETA and the flight time.
- OTH 4 (3-65): the active arrow on the row of the active user waypoint, and the refusal `Active` / `Wpt` (C-1).
- CLR on NAV 1 with the cursor off does nothing (the trainer, 2026-12-06); session 8a stepped line 2 there.

**Non-goals** (each names who builds it)

- **Session 9:** the MSG annunciator (3-66) and every other output.
- **Session 10:** the refusal `Used` / `In Fpl` on OTH 4 and the plan number in cell 19; the ETA of NAV 3 to the
  last waypoint of FPL 0 (the trainer: `ETA C29` with a plan active).
- **Session 11:** the course message at a leg change.
- **Session 13:** `Adj Nav Crs to` with a readable course, the messages of the OBS mode and the magnetic variation,
  the mapping of the engine's `NavMessage`.
- **Session 17:** every other message of appendices B and C (the audit), among them `Data Base Outdated`.
- **The failure system** (after the first release): `User Data Base Lost`, `User Data Lost` and the receiver's
  messages.

**Anti-goals**

- A KLN 90B behavior changed by a cut or a move. In particular its status line messages (`ScratchpadMessage`), its
  airspace messages and its persistent messages stay where they are.
- A message text of the KLN 90B on the KLN 89's screen: every text is the KLN 89's own, from the guide, the trainer or
  the trainer's program file.
- A message prompt kept as bus state that a publisher must remember to clear.

## 3. Evidence

- **The guide:** 3-7 and 3-8 (the first page after the start-up), 3-10 and 3-17 to 3-18 (the prompt and the message
  page), 3-39 (NAV 2), 3-40 (NAV 3), 3-65 (OTH 4), 4-31 (saving the present position), appendix B (B-1 the remarks,
  B-3 the course, B-6 a deleted waypoint), appendix C (C-1 `Active` / `Wpt`, C-2 `Remrks` / `Full`, `USR DB` /
  `Full`). The guide says nothing of the Direct To over a power-off; its other rules of a power-off use 5 minutes (4-47
  the pilot's variation, 5-7 an approach, 5-32 a SID or STAR).
- **The trainer, 2026-12-06** (cells 0 to 22, the status column 0 to 5, the page area 7 to 22):
    - **The course message:** after a Direct To the `M` (reverse, two cells, status row 2, cells 0 and 1) flashes. MSG
      shows `*GPS Course is 174°` in row 0 (`*` in cell 0, the degree sign in cell 18), rows 1 to 3 blank, no status
      column, the page bar of the page beneath kept. The second MSG returns to NAV 1 and the `M` is gone. Two Direct
      Tos before reading give one entry with the newer course. A recentering raised nothing at 0° and 4° (336 to 332)
      of change, and the message at 10° (332 to 322).
    - **The `M` wins over the Ent prompt** on the Direct To page with a default ident (12 shots).
    - **CLR on NAV 1 with the cursor off** changes neither line 2 nor line 4.
    - **The first page after a relaunch** was NAV 1 with nothing active, for a Direct To to an intersection, a VOR and
      a user waypoint. With the record of 2026-10-25: APT 5 of an airport target, NAV 1 for any other. The trainer
      always drops the Direct To; it does not model the time off.
    - **The remarks:** the trainer stored 130 remarks without a refusal. Its program file `Kln89.exe` holds the message
      `All Wpt Remarks Used` / `Delete on OTH 5 Page` (two lines of 20 characters, in its message table beside
      `Airspace Alert` and `Altitude Fail`) and the scratchpad text `Remrks Full ` (beside `NoSuch Wpt`, ` Used In Fpl`,
      `USR DB Full `). `OTH 4` occurs nowhere in the program. The remark pages of one and three character idents do not
      redraw after a remark is stored, a display defect; the maintainer takes it and the missing limit for faults of
      the Windows port, like its VNAV, and not as evidence against the guide.
    - **NAV 2:** row 0 `>PRESENT POSN` (`>` in cell 8, the title in cells 9 to 20); the Ref format: row 2 `Ref:` in
      cells 8 to 11 and the ident from cell 15, row 3 `168°Fr  6.8nm` (the radial in cells 8 to 10, the degree in 11,
      `Fr` in 12 and 13, the distance right-aligned with its unit); the lat/lon format in rows 2 and 3 (`N 43°00.00'`,
      the hemisphere letter in cell 10). CRSR lands on the title (cells 9 to 20 underlined), CLR there switches the
      format, the outer knob reaches `Ref` (cells 15 to 19) in the Ref format only. The format stayed after NAV 2 was
      left and shown again. A Ref entered (`OBK`) is approved on its waypoint page (VOR 1, ident reverse, Ent), the
      second ENT returns to NAV 2 with the cursor on Ref and the new radial and distance; after leaving NAV 2 the Ref
      was the nearest VOR again. Without a position (N 0 E 0) the Ref showed `_____` and row 3 `---°Fr ----nm`.
    - **The Save page:** ENT on NAV 2 with the cursor off pushes it; ENT with the cursor on does nothing. Row 0
      `Save WPT at` in cells 9 to 19, rows 1 and 2 the position (the aircraft stood still in the check; that the
      position is frozen at the press is 4-31 and section 8.2, not the trainer), row 3 `WPT Id:` in cells 7 to 13
      and the ident in 14 to 18, all five underlined; the Ent prompt in status cells 0 and 1, `*CRSR*`, no page bar.
      The default is the lowest free `USR##` (USR02 with USR01 and USR03 stored; USR01 again after it was deleted). The
      inner knob edits the ident (`A` on the first click) with no fill-in; the outer knob walks its characters and,
      counter-clockwise from the first, goes to `Leg`. CLR on the untouched default leaves to NAV 2 with the cursor
      off; after an edit CLR restores the default first. CRSR turns the cursor off and the page id becomes `SAV`: then
      ENT, CLR and the inner knob do nothing and the outer knob returns to NAV 2. An existing user waypoint's ident
      asks `Overwrite:A    ?` in row 3 (`Overwrite:` in cells 7 to 16, the ident in 17 to 21, `?` in 22, all underlined);
      ENT moves that waypoint to the position, CLR returns to the ident. A VOR's ident (`BAE`) made a user
      waypoint of that name without a question. After a save USR 1 of the waypoint shows, cursor off, the page bar at
      USR.
    - **NAV 3:** `Time  UTC  2222` (`Time` 7 to 10, the zone 13 to 15, HHMM 18 to 21), `Depart     ----` (18 to 21),
      `ETA ------ ----` (the ident 11 to 16, the time 18 to 21), `Flight    --:--` (17 to 21, H:MM). CRSR lands on the
      zone, the only field; the inner knob changes it at once, with no ENT, and SET 2 shows the new zone. At a
      groundspeed of 60 kt `Depart` and `Flight 0:00` appeared at once; at 0 kt the flight time stood still for three
      minutes; at 60 kt again `Depart` kept its time and the flight time went on. The ETA names the Direct To waypoint
      with FPL 0 empty, and shows `----` at a groundspeed of 0.
    - **OTH 4:** the active arrow in cell 19 of the row of the active user waypoint, the ident in 13 to 17. CLR on that
      row asks nothing: the status rows 2 and 3 show `Active` / ` Wpt  ` in reverse, steady, for about 4.4 s, and the
      row stays.
- **Earlier trainer checks:** MSG with no message shows `No Message` in row 1, cells 5 to 14, with no page bar
  (2026-12-04, 2026-12-06); on the message page the knobs close it and act on the page beneath, CLR is ignored, CRSR
  closes it and turns the cursor on beneath, D-> shows the Direct To page in its place (2026-10-09, T1 to T4); NRST and
  MSG on the Direct To page drop it (2026-12-06); an unseen message on the second page keeps the prompt flashing
  (2026-10-08, T29); messages pack newest first and are not split across pages (the videos: `*GPS Course is 289°`
  alone, then the four lines of `Inside SUA`; two `WPT … Deleted` on one page); `Inside SUA` keeps a steady `M` after
  it is read (the videos).

## 4. The decisions of the maintainer

- **The short power-off follows the KLN 90B** (2026-12-06): the Direct To survives a power-off shorter than 5 minutes
  and is dropped by a longer one. Nothing else is known, and the guide's other power-off rules use 5 minutes.
- **The remark limit is enforced, and its refusal shows both texts** (2026-12-07): the scratchpad `Remrks` / `Full`
  and the message `All Wpt Remarks Used` / `Delete on OTH 5 Page` with the `M` prompt. The guide's `OTH 4` is a
  leftover of the KLN 90B's guide; the trainer's program says `OTH 5`.
- **The message model moves to the core** (approach A of section 5, 2026-12-07).
- **The boot waits for the last active waypoint, as the KLN 90B's does** (2026-12-07, after the builder check): the
  restore is awaited before the power supply is built, so that the first page is right also for a flight loaded with
  the engine running. This ends the KLN 89's rule that the boot does not wait for the facility database. The
  maintainer: a hung database is extremely rare (it may come from a navdata update, and the sim's developers know of
  it), and the time of the start-up pages is there to initialize the unit. He saw waypoint pages with dashes in the sim
  and does not think a real unit shows them; whether waiting for the database also clears those is checked in the sim
  after the build (section 7.6).
- **The playback of 2026-12-06 was accepted:** the course message rule, the message page and its keys, NAV 2 with the
  reference of INT 2 and USR 2, the Save page through the USR pages' creation, NAV 3 with the unit's own timer, OTH 4's
  arrow and refusal. The trainer's answers of the same day refine it (section 3).

## 5. Approaches considered

1. **The message model in the core.** `Message`, `OneTimeMessage` and `MessageHandler` move to the core after a cut
   that takes the KLN 90B's other classes out of `MessageHandler.ts`; each unit keeps its page, its texts and its
   messages. **Chosen:** the model is the same in both units, and the root rule puts such code in the core.
2. *A copy in the KLN 89.* No change to the KLN 90B now, but two copies of code both units keep needing. Rejected.

The rest has one sensible way each and is decided in the sections below: the status column pulls the prompt; the
course message is a calculation tickable of the KLN 89; the overwrite of the Save page is shared with the USR pages'
creation; the 5-minute rule and the restore of the last active waypoint move to the core with the message model.

## 6. The cuts and moves

Each is a commit of its own without a change of the KLN 90B's behavior, in this order, before the KLN 89's code:

1. **Cut `MessageHandler.ts`.** `ScratchpadMessage`, `AirspaceAlertMessage` and `InsideAirspaceMessage` go to a file
   of their own in `kln90b/src/data/`: the two airspace messages read the KLN 90B's `Sensors` and `NavPageState`, and
   `ScratchpadMessage` has the semantics of the KLN 90B's status line, which the KLN 89 does not share (its
   scratchpad messages are not listed on the message page, the trainer record of 2026-10-24). `MessageHandler.ts` keeps `Message`, `OneTimeMessage` and `MessageHandler`, which import only the core.
2. **Move `MessageHandler.ts`** to `klncore/src/data/MessageHandler.ts`, with its tests if it has any (else a core
   unit test of the handler is added in the core's test commit). The KLN 89 already has a type `ScratchpadMessage` in
   `StatusColumn.tsx`; the core has none, so nothing clashes.
3. **Move the 5-minute rule.** `RESET_TIME` and a function that tells a long interruption from a power event
   (`timeSincePowerChange > RESET_TIME || memoryLost`) go to the core beside `PowerEvent`; the KLN 90B's
   `VolatileMemory.reset` calls it.
4. **Move `startPageWaypoint`** from the KLN 90B's `NavPageState` to the core's `NavState`: both units read it now
   (session 8a left it in the KLN 90B because only it read the field).
5. **Move the restore of the last active waypoint.** The block of `KLN90BCore.asyncInit` that reads the setting
   `activeWaypoint` (V1 or V2), loads the facility, and reports a missing one becomes a core function that takes the
   settings, the facility loader and a callback for the missing waypoint's ident (the KLN 90B posts `WAYPOINT x
   DELETED` from it, with its conditions: not after a memory loss (#461), not for a coded terminal intersection
   (#542)). Whether the extraction and the move are one commit or two is the builder's call.

## 7. The messages

### 7.1 The handler

`KLN89BCore` builds one `MessageHandler`, ticks it in the calculation tick after the engine (the KLN 90B ticks it near
the end of its list), clears it at every power-off, and puts it into `PageProps` as `messageHandler`. No persistent
message exists in this session; the list stays empty until a session needs one.

### 7.2 The prompt

The status column takes a function for the prompt state, as it takes the page shown, and drops
`MessagePromptEvents`: flashing while the handler has an unread message, steady while it has only read ones, off when
it has none. While the message page shows, the status column is not drawn. The `M` keeps its place, its glyphs and its
precedence over the Ent prompt (confirmed by the trainer). The start-up pages show no prompt (the trainer, T8) because
`MainPage` hides the status column under every overlay, not because the handler is empty: a `WPT xxxxx Deleted` posted
at the boot is listed while they show, and the prompt appears with the frame.

### 7.3 The message page

A full-screen page on `MainPage`'s overlay stack (`MessagePage`), 23 by 4:

- **Layout.** Each message starts with `*` in cell 0 and its first line from cell 1; its further lines start in cell 1.
  The messages are packed newest first, as many whole messages as fit in four rows; a message is never split. With no
  message, `No Message` in row 1, cells 5 to 14.
- **The page bar.** Kept, the bar of the page beneath, while the page shows a message; none with `No Message`. That is
  what the trainer drew in two cases each; the builder keeps it as a call that the record names.
- **Read.** The messages of a page count as read once that page has been shown, as the KLN 90B's `markSeen` does; a
  one-time message then leaves at the handler's next tick.
- **MSG** pushes the page over the frame (`MainPage`'s pushed pages included, see 7.4); on the page, MSG shows its next
  page, and after the last it pops the page, back to the page beneath.
- **The other keys** (the trainer, 2026-10-09): the outer and the inner knob close the page and act on the page
  beneath; CLR does nothing; CRSR closes it and turns the cursor on beneath (where the page beneath has one); D->
  closes it and presses D-> on the page beneath. Calls without a check: NRST closes it and shows the NRST menu over the
  page beneath; ENT does nothing.
- **The start-up pages** ignore MSG, as now (`PowerOn.test.ts`).
- **`MainPage` needs new rules for it.** Today it hides the page bar under every overlay (`MainPage.tsx`, the frame's
  visibility) and its `onOverlayEvent` takes no MSG, NRST or D-> and never passes a knob on to the page beneath. The
  message page needs the bar of the page beneath kept while it lists a message, and the keys above. Whether that is a
  path of its own for the message page or a change of the overlay rules (a page that says whether it keeps the bar,
  and which keys close it and go on to the page beneath) is the builder's choice; the start-up pages keep their
  behavior.

### 7.4 MSG over a pushed page

MSG drops a pushed page that NRST drops (`closesForNearestMenu`: the Direct To page, the SUA, FSS and CTR pages), so
that the second MSG returns to the page beneath it (the trainer, for the Direct To page). The NRST menu is dropped the
same way (a call). An approval, a creation or a Duplicate Waypoint page stays beneath the message page and comes back
after it (a call). The hook may be renamed to say that it serves both keys.

### 7.5 The messages of this session

All texts are the KLN 89's own, mixed case, each line at most 22 cells after the `*` or the indent.

| Message | Raised when | Kind |
|---|---|---|
| `GPS Course is nnn°` | a Direct To (new or recentered), when nothing was active before it or its desired track differs from the one before by more than 5° | one-time; a newer one replaces an unread one |
| `All Wpt Remarks Used` / `Delete on OTH 5 Page` | a new remark is refused because 100 are stored (APT 6, USR 3), together with the scratchpad `Remrks` / `Full` | one-time; not added again while an unread one is listed |
| `WPT xxxxx Deleted` | the boot cannot load the last active waypoint (7.6) | one-time |
| `Data base Error:Publ` / `Data Not Usable` / `Service Required` | the boot hangs and the self test fails (7.6) | one-time |

**The course message.** A calculation tickable of the KLN 89 (`data/CourseMessage.ts` or similar), ticked after the
engine:

- **It keeps the last valid desired track** (magnetic), updated on every tick where the engine has one, and forgets it
  when nothing is active (a cancel, the drop at a power-on).
- **A Direct To arms it.** The core's `activeWaypointChanged` is also published by a cancel, a sequencing, a plan's
  activation and the flag, with `fplIdx` -1 for both an off-plan Direct To and a flag, so the tickable tells a Direct
  To by the active waypoint's `isDirectTo` (or a narrower event, if the builder adds one to the core). At arming it
  takes the last valid track as the former one; none when nothing was active.
- **Armed, it waits for a valid new track.** The engine has none without a fix, and none for a leg without a path (a
  Direct To made at the waypoint itself). On the first tick with one, it compares: no former track, or a difference of
  more than 5° (B-3; the trainer: 4° no, 10° yes), posts the message with the new track rounded to whole degrees as the
  guide and NAV 1 show it; then it disarms. A cancel disarms it; a new Direct To while it waits re-arms it with the same
  former track.
- **A cancel posts nothing.** The guide's "Leg mode" condition holds by itself: the KLN 89 has no OBS mode
yet. Session 11 adds the leg change and session 13 the readable course (`Adj Nav Crs to`).

### 7.6 The last active waypoint over a power cycle

- **The boot** awaits the restore of the last active waypoint from the setting `activeWaypoint` by the core's function
  of 6.5, as `KLN90BCore.asyncInit` does (the maintainer's decision, section 4). It runs after the user waypoints are
  restored (a user waypoint must be found) and before `NavState` is built, which takes it as `lastActiveWaypoint`;
  no frame shows before it is done (the Power-On page covers the wait, below). That moves the block that builds `NavState`, `VolatileMemory`, `KLNMagvar` and the
  `ModeController` (today before the facility loader, `KLN89BCore.asyncInit`) after the loader and the restore of the
  user waypoints. A waypoint that cannot be loaded posts `WPT xxxxx Deleted` with its ident. The hang watcher of the
  pending facility calls stays and logs such a call as before; `docs/architecture.md` and `kln89/CLAUDE.md`, which say
  the boot does not wait, are corrected. The scan lists, the nearest lists and the SUA list keep starting in the
  background at every power-on; with the database up before the first power-on they should answer soon after it. Whether
  that clears the dashes the maintainer saw on the waypoint pages in the sim is an entry for the maintainer's next look
  in the sim, not a build of this session.
- **The Power-On page covers the initialization, as the KLN 90B's Turn-On page does** (the maintainer, 2026-12-07,
  with the approval of this design). The power supply is built early in the boot, before the awaited work (the restore
  of the last active waypoint and whatever else the boot awaits), as `KLN90BCore.asyncInit` builds it before its
  restore. Then:
    - **With the engine running,** the forced power-on shows the Power-On page at once, `KLN 89B   GPS    ORS 02` with
      its flashing `Self-Test in Progress` (`POWER_ON_ROWS`), without the dark screen, the animation and the logo, and
      only for as long as the boot is not done; then the frame shows at its first page (below), with no Self Test,
      Initialization or Data Base page, as now. A boot that is already done when the power-on comes shows the frame at
      once.
    - **A power-on by the knob** runs the start-up as now. If its Power-On page has run its time before the boot is
      done (a pilot who turns the knob right after the sim loads), the Power-On page stays until the boot is done, and
      the Self Test page follows then.
    - **A boot that hangs** (a facility call of the awaited work, or the facility initialization, pending for
      `HANG_TIME_MS`, 60 s) fails the self test, as the KLN 90B's Turn-On page does (#416; the maintainer, 2026-12-07:
      error handling, not the failure simulation, built in this session because this session's wait makes the hang
      able to block the start). The boot stops waiting for the hung call (a race of the await with the hang time) and
      goes on without the last active waypoint; the error page shows the KLN 90B's text of the hang (`Start-up
      self-test failed: …`); the message `Data base Error:Publ` / `Data Not Usable` / `Service Required` is listed
      (the KLN 89's counterpart of the KLN 90B's `DATA BASE CHECKSUM ERR`, B-2; the text as the trainer's program file
      has it, which differs from the guide's typesetting); and the Self Test page shows `Fail` where it shows `Pass`
      (the program's own word, beside `Pass` in its table). With the engine running, the failed start shows the Self
      Test page instead of the frame, as the KLN 90B does, and the start-up pages follow it as after a power-on by the
      knob (a call). A call that answers later changes nothing.
    - The pages and the services that need the full `PageProps` are built only when the boot is done, as the KLN 90B's
      Turn-On page waits for `propsReady`; the PowerOn page needs only what it has now.
- **A power-on** (`VolatileMemory.reset`) first sets `startPageWaypoint` from the last active waypoint, before any leg
  can activate (#422), then drops the Direct To only after a long interruption (the core's rule of 6.3). The KLN 89 has
  no procedures yet; the procedure parts of the KLN 90B's rule come with sessions 18 and 20.
- **The first page after the start-up** (`PageManager.startMainPage`, also with the engine running at the boot): APT 5
  of `startPageWaypoint` when it is an airport, with the APT type's state set to that airport (not a nearest one);
  NAV 1 for any other type and for none. That is the trainer's narrower reading of 3-7, whose figure shows APT 5 of an
  airport (the record of 2026-10-25 and 2026-12-06).
- **A sim restart never has a Direct To to keep:** `ActiveWaypoint` is built with none and holds only
  `lastactiveWaypoint`, so only the first page remembers the waypoint. (The first power-on is not always a long
  interruption: the start with the engine running sets the power supply's clock to now in `forceReadyToUse`, so its
  power-on counts as short. No test may rest on the hour the power supply's clock starts back.)

## 8. NAV 2 and the Save page

### 8.1 NAV 2

The slot NAV 2 of the page tree, with the layout of section 3:

- **The title** `>PRESENT POSN` is a cyclic field of two choices, the Ref format and the lat/lon format, switched by
  CLR with the cursor on it; the choice lives in the volatile memory and goes back to the Ref format at a power-on
  (a call: the trainer was not power cycled with the lat/lon format).
- **The Ref format.** `Ref:` with a `WaypointEditor` over all types, as `Ref` of INT 2 and USR 2: an ident entered is
  approved on its waypoint page, an unknown one offers the creation of a user waypoint as those fields do. Unentered,
  the reference is the nearest VOR (`props.nearestVor`), looked up when the page shows and again every 10 s while it
  shows (the KLN 90B's period, #204; the trainer switched within 1 to 7 s of the aircraft's move, which the builder may
  match more closely if cheap). An entered reference holds while the page shows; leaving the page drops it. Row 3 is
  the radial from the reference, magnetic by the reference's own variation as INT 2 and USR 2 measure it, `Fr`, and
  the distance in the unit of SET 8. Without a fix: dashes in row 3 and the ident field blank (the trainer's `_____`
  under the cursor).
- **The lat/lon format** shows the present position as SET 1 writes it; dashes without a fix.
- **The status column** shows the active ident in row 1 (NAV 2 does not show the active waypoint, the trainer).
- **ENT with the cursor off** pushes the Save page; ENT with the cursor on does what the field under it does (the
  title: nothing).

### 8.2 The Save page

A page pushed on the page stack over NAV 2 (`SaveWaypointPage`), with the layout and the keys of section 3:

- **The position** is frozen at the ENT that pushed the page. Without a fix the page is not pushed (a call; the guide
  saves a present position only with one).
- **The default ident** is the lowest free `USR01` to `USR99` among the stored user waypoints. With all 99 taken, the
  ident field starts blank (a call: the guide and the trainer are silent).
- **The ident** is an ident entry of five cells without the fill-in: the inner knob changes the character under the
  cursor (`A` on the first click of a blank or default ident), the outer knob walks the characters and stops at the
  first and the last. The trainer's outer knob leaves to the mode field `Leg` counter-clockwise from the first
  character, but no page of the KLN 89 has a cursor stop on the mode field yet, and the roadmap gives all of them to
  session 13; the stop goes into "Left for later" under session 13. The Ent prompt shows while the ident is not blank.
- **ENT** on an ident no user waypoint has creates the user waypoint at the frozen position through the USR pages'
  creation (another type's ident is no obstacle, the trainer's `BAE`), and on an ident a user waypoint has shows
  `Overwrite:IDENT?` in row 3; ENT there moves that waypoint to the frozen position (the repository's `update`, which
  the USR 1 edit uses), CLR returns to the ident. A full store refuses at ENT with `USR DB` / `Full` and the page stays.
  After a save or an overwrite the page closes and USR 1 of the waypoint shows, cursor off, by `showFirstPage`.
- **CLR** on the untouched default (or a blank ident) pops the page to NAV 2, cursor off; after an edit CLR restores
  the default.
- **CRSR** turns the cursor off and the page id becomes `SAV`; then only the outer knob acts and pops the page.
- **The creation is shared.** The part of `UsrPage.createWaypoint` that adds a user waypoint at a position and reports
  a full store moves where both the USR pages and the Save page call it, with the overwrite beside it. How it is cut
  is the builder's choice.
- **The overwrite of the active waypoint** behaves as USR 1's position edit of the active waypoint does since session 8a
  (a call: not checked in the trainer).

## 9. NAV 3

The slot NAV 3, with the layout of section 3:

- **Line 1** `Time` with the zone as a field (`ZoneSelect`, the same setting as SET 2: the inner knob changes it at once,
  no ENT) and the time HHMM in that zone from `props.clock`. The cursor lands on the zone, the only field.
- **Line 2** `Depart` and line 4 `Flight` from a calculation tickable of the KLN 89 (`data/FlightTimer.ts` or similar):
  the departure is the time of the first calculation tick with a valid groundspeed above 30 kt (3-40), kept until the
  next power-on; the flight time counts the ticks with a valid groundspeed above 30 kt (the trainer: it stood still at
  0 kt and went on later). Its state lives in the volatile memory and is reset at every power-on. `Depart` shows HHMM in
  the zone of line 1, `Flight` H:MM; dashes before the departure. The KLN 90B's `Timers` is not moved: it carries SET 4's
  timer choice and STA 4's total time, which the KLN 89 does not have.
- **Line 3** `ETA` with the active waypoint's ident in cells 11 to 16 (`------` with none) and its time of arrival,
  HHMM in the zone of line 1, from the distance and the groundspeed as NAV 1's ETE takes them; `----` when NAV 1's ETE
  shows dashes. The last waypoint of FPL 0 comes with session 10.

## 10. OTH 4

- **The arrow** of the active waypoint stands in cell 19 of the row of the user waypoint that is the active waypoint,
  in every display tick (the cells after the ident, which `identCells` leaves blank so far).
- **CLR on that row** opens no question: it shows the scratchpad `Active` / `Wpt` and the row stays. Any other row
  opens the delete question as now. The case of session 8a's calls, an OTH 4 deletion of the active user waypoint while
  the Direct To flies on, is gone.

## 11. Storage

Nothing new is saved: `activeWaypoint` is saved since session 8a, and the user waypoints, the remarks and the zone have
their settings. The test of `Storage.test.ts` for the active waypoint gains the read side: the KLN 89 restores from
`KLN89B.<model>.profile_1.activeWaypoint` and never from a KLN 90B key.

## 12. Tests

At the cheapest stage that sees each behavior, with the rule of the roadmap that a rounding, a threshold or a sign needs
an input on which the wrong version differs:

- **Core unit:** the handler (add, read, one-time removal, persistent messages, clear) if the KLN 90B has no test that
  moves with it; the long-interruption rule at 5 minutes on both sides and with `memoryLost`; the restore function
  (V1 and V2 strings, a missing waypoint with its callback, the two exceptions).
- **KLN 89 unit:** the course message's rule (no former track, 5° and 6° of change on both sides of north, a cancel,
  a Direct To without a fix that posts once the fix gives a track, a second Direct To while armed, a flag and a
  sequencing that post nothing);
  the flight timer (the 30 kt threshold from both sides, a stop and a restart, a power-on); the lowest free `USR##`.
- **Render:** the prompt (flashing, steady, off, over the Ent prompt); the message page (one message, several packed
  newest first, a message that does not fit moving whole to the next page, `No Message`, the page bar, every key of
  7.3, MSG over the Direct To page and the others of 7.4, a message read on page 1 but not on page 2); the course
  message after a typed Direct To, a default one and a recentering; the remark refusal's message and scratchpad;
  NAV 2 in both formats, its reference entered and dropped, the 10 s lookup, no fix; the Save page in every key and
  path (create, the lowest number, a VOR's ident, overwrite, full store, CLR, CRSR and `SAV`); NAV 3 with its zone,
  times and dashes; OTH 4's arrow and refusal; NAV 1's CLR with the cursor off; the power cycle with an off of less
  and more than 5 minutes, the restored waypoint and `WPT xxxxx Deleted`, and the first page for an airport, a VOR and
  none, after a power-on by the knob and after a boot with the engine running whose restore answers late (the
  harness's `GatedFacilityClient`: the frame must not show before the answer).
- **Flight:** a Direct To flown past 30 kt fills `Depart` and `Flight`, and the course message comes with the Direct To.

The harness's `powerCycleToFrame` says the frame shows at NAV 1; it learns the first page of 7.6, and a test of a power
cycle needs the power supply's clock to set the time off (its `Date.now()`).

## 13. The entries of "Left for later" under session 8b

Done by this session: the message of a refused remark; the first page by the last active waypoint; OTH 4's arrow and
refusal; `Save WPT at`; the pull of the prompt; the trainer checks of the prompt over the Ent prompt and of NAV 1's CLR.
Left as they are, for the builder to carry forward unless cheap: the region filter of the user waypoints
(`USER_WAYPOINT` against temporary waypoints), the V1 string in the user waypoints' `icao` field, and the one-line
scratchpad message centered on row 3 (no KLN 89 text of one line was found; it stays a working assumption).

## 14. Left to the builder

- The file and class names, the order of the KLN 89's commits after the moves, and how the creation of 8.2 is shared.
- The cells this design does not fix (the trainer did not read them): the exact cells of `Fr` and the distance on NAV 2
  for longer distances, of the NAV 3 values in other zones, and of a message page with several messages.
- The calls marked "a call" above stay as built until a source says otherwise; the close lists them in "Left for
  later", as for every session.
