# KLN 89 trainer record

A dated record of the checks made on the KLN 89 trainer, the evidence that decides where the KLN 90B Pilot's Guide is
silent ([test/README.md](../kln90b/test/README.md), section 5). Each block is true on its date: a new check adds a
block, and an old block is not edited. Until 2026-12-18 the trainer ran in a virtual machine that the maintainer
started; since then it runs on the maintainer's PC itself. Each check is paraphrased, with its confidence where it was
not high and the issue it led to. The 89 has one knob pair, a four-line screen and its own layout, so section 5 of the
testing guide decides how far a check counts for the 90B.

A test cites a check as "checked in the KLN 89 trainer, *date*", and the checks of 2026-10-08 and 2026-10-09 by id as
well (`T4`). The two days have separate series that both start at T1, so a `T<n>` is read together with the date on
its line, in the comment above it or in the title of its `describe`.

**2026-10-06**
- With turn anticipation on, a waypoint passed about 3.5 NM abeam at 240 kt was sequenced (#157).
- After a Direct To a waypoint of FPL 0, inserting a waypoint in front of the target kept the Direct To on the target
  at its new index (#149).
- Right after power-up, D-> prefilled the active waypoint from a waypoint page and from NAV 1 (#119).
- OBS to LEG on the FROM side re-activated the plan leg with its DTK and kept the deviation, TO (#155); LEG to OBS on a
  short leg took the DTK and kept the deviation.
- The approach modes cannot be observed: ARM and ACTV are external annunciators the trainer does not draw, and its demo
  approach never armed (#162 and #163 stay open).
- VNAV (medium; the trainer recomputes VNAV only when a knob changes a value): with VNAV active, moving the cursor onto
  the vertical speed field changed nothing, while from Inactive the same move starts VNAV; 400 to 500 ft above the path
  VNAV stayed active. At the end of the descent the 89 goes Inactive and resets its inputs, and a new selected altitude
  starts a second VNAV at once, while the 90B code keeps the angle and the waypoint (#194, the comment on #73).
- The third-party AVsoftech KLN 90B trainer, which is unreliable: in APR before the FAF the GPS APR switch gave ARM, and
  APR was back within about 2 s, as in the code (#162).

**2026-10-07**
- The outer knob stops at the first and the last cursor field on FPL 0 and SET 2 and never wraps (#218).
- Scanning from an ident without a match offers no CREATE NEW WPT and scans from the last waypoint the entry matched
  (#202). Approach waypoints do not count against the 89's twenty, and an approach loaded whole without a message
  (#221). Returning to ACT always shows ACT 1, while APT and SET remember their page. NRST APT lists airports within
  200 NM only (#207).
- Durations never show `:60`, the hour rolls over; NAV 1 truncates the ETE to whole minutes (medium-high).
  Coordinates never show `60.00'`; from `59.99'` the next value is the next whole degree. Degrees below 10 are padded
  with blanks, with zeros only inside an open edit field (#230).
- SET 1: after the ident and two ENT the cursor goes straight to `Ok?` (#248); CLR then ENT on the ident has no visible
  effect (medium, #244).
- FPL pages: the waypoint before the active one goes to the top row (medium-high); a full plan has no blank position
  after its last waypoint (#241); approach waypoints are not stored when FPL 0 is copied; the `?` of the delete prompt
  stands in a fixed column after a five-cell ident field.
- OTH: the user waypoint list shows the lowest plan number, `0` for FPL 0, and an arrow at the active waypoint (#253);
  the remarks list is sorted by ident.
- OBS: one degree per click; north shows `000`, never `360`, and the course wraps (#263).
- DUPLICATE WAYPOINT: a header row with the ident and the column titles, then one row per waypoint (#258). A Direct To
  an unknown ident offers the creation of a user waypoint, not `NO SUCH WPT` (#262).
- Radials on the intersection and user waypoint pages are magnetic with the reference VOR's own variation, on display
  and on entry; four published intersections fit within 0.05° (#280, #281). A changed REF recomputes RAD and DIS at
  once (#279); after REF, ENT, ENT the cursor is on RAD (#284); distances are padded with blanks and carry the small
  `nm` (#282, #283); DIS accepts 400.0 and 999.9 (#288).
- The user waypoint page without user waypoints shows `0` and the creation choices without a message; the first click
  on a blank selector cell gives `A` (medium, #290).
- Nearest pages: with the cursor parked on the rank, the page follows the new nearest at rank 1 (#268); distances below
  10 NM show without a leading zero (#266, the 90B figures decide).
- Procedures: CLR on the question that adds a STAR and its airport returns to the waypoint list, and steps back one list
  at a time (#271); the cursor stays on the chosen procedure after CLR (medium, #273); a second approach asks before it
  replaces the first (#274); the cursor starts on the first procedure; an airport whose remark is blanked stays in the
  remarks list.
- NDB frequencies on a whole kHz show without `.0` (medium, #287). On FPL 0 the DTK beside the active waypoint is the
  leg's DTK (#297), a repeated active waypoint has no arrow at its second copy (#294), and the type letter sits in a
  fixed column (medium); ACT with nothing active shows its text and no message (#293).
- Not answerable on the 89: the map page, the fuel efficiency format, the alert values over a power cycle, names with
  words inside words and the APT 7 page order.

**2026-10-08** (the series T1 to T35)
- **T1:** the outer knob stops at the first and the last cell of an open edit, and the edit stays open (#306).
- **T2:** CLR during an open edit brings the old value back, the cursor stays on the field, and a following ENT does
  nothing (#307).
- **T3:** the cursor button during an open edit turns the cursor off with the old value back.
- **T4:** every cell and block wraps in both directions; calculator values change without ENT.
- **T5:** ENT on a partly filled field counts the dashed cells as 0.
- **T6:** the first inner click of an ident entry gives `A` and the first matching ident (#311).
- **T7:** after the cursor is turned off and on, the 89 comes back on the first field; a note, because 4-3 implies that
  the 90B remembers the field.
- **T8:** the open longitude edit shows the hundreds digit (`E008°`), and the entered value is padded with blanks
  (#304).
- **T9:** the latitude tens offer 0 to 8 only, so 90° cannot be entered (#303).
- **T10:** a radial of 360.0 cannot be entered; the largest is 359.9.
- **T11:** SET 1 gives back the offered and the entered heading unchanged after the confirmation (#309); the ground
  speed is `005` while open and `  5kt` entered (#245).
- **T12:** the remark charset has a hyphen between 9 and the blank (#305), and the first click on an empty remark line
  gives `A` (#311).
- **T13:** the variation tens offer 0 to 9; a manual variation of 0 shows a blank tens place.
- **T14:** the CAL 7 heading is one three-digit block that wraps between 359 and 000 (the layout is the 89's).
- **T15:** the CAL 3 hour wraps from 23 to 00; its minutes are one block (the layout is the 89's).
- **T16:** 993 mB shows with a blank in front (#315).
- **T17:** the seconds restart at 00 after a time entry.
- **T18:** CLR during the FPL 0 confirmation returns to the blank position with the cursor on it, and the next ENT adds
  nothing (#310).
- **T19:** CLR during the Direct To confirmation of a typed ident, then ENT, cancels the Direct To.
- **T20:** duplicate idents on a waypoint page: not done.
- **T21:** on an FPL delete question (a) the outer knob drops the question and moves the cursor on (#317), (b) the
  inner knob opens an entry in front of the waypoint, and (c) after ENT the cursor is on the waypoint that moved up
  (#242).
- **T22:** on the delete question of the user waypoint list (a) a second CLR drops it, (b) the outer knob drops it and
  moves the cursor to the entry above (#317), and (c) the inner knob is ignored (medium).
- **T23:** a scrolled list stays scrolled when the cursor is turned off; the cursor comes back on the top visible entry.
- **T24:** the 89 shows no waypoint page during a deletion (#316 rests on the 90B guide, medium).
- **T25:** the delete question's `?` stands in a fixed column (#318).
- **T26:** CLR twice on the approach header brings CHANGE APR? back and keeps the approach.
- **T27:** the inner knob on the approach header opens an en route entry in front of it.
- **T28:** an insertion in a scrolled FPL 0 leaves the page where it was (medium-high, #319).
- **T29:** with an unseen message on the second MSG page, leaving after the first page keeps the prompt flashing (#191).
- **T30:** MSG without messages shows a page with a one-line text of the 89's own (#325).
- **T31:** the prompt while the MSG page shows cannot be asked; the 89's MSG page covers the whole screen.
- **T32:** the trip calculator shows an ETE below an hour as `0:31` (#324).
- **T33:** an airport below sea level cannot be asked; the trainer's database has none.
- **T34:** a bearing goes from 359 to 0 and never shows 360 (medium-high), padded `  0°` (#263).
- **T35:** a position of exactly zero shows `N` and `E` (#308).

**2026-10-09** (the series T1 to T12)
- **T1:** D-> on the message page shows the Direct page at once and the message page is gone; the field holds the
  active waypoint, or is blank with none. ENT returns to the page before; no nearest airport is involved (#335).
- **T2:** ALT on the message page shows the first altitude page at once; leaving the altitude pages returns to the
  page shown before MSG (#335).
- **T3:** the knobs on the message page close it and act on the page beneath: the outer knob the page group, the inner
  knob the page (medium-high for the inner knob) (#333).
- **T4:** CLR on the message page is ignored; the cursor button closes it and brings back the page beneath with its
  cursor on (#333).
- **T5:** with the cursor on a prompt, the inner knob does nothing in either direction (medium, #336).
- **T6:** ALT, then D->, then CLR on the empty field returns to the altitude page; the 89's stacking of its two altitude
  pages differs.
- **T7:** the 89's power-on page shows for about 5 s; it says nothing about the 90B's Turn-On time.
- **T8:** no message prompt appeared while the 89's self-test page showed; it has no readable course and no status line
  there (#330).
- **T9:** not observable: the 89's self-test page has no baro or altitude field.
- **T10:** the 89's data base page is a full screen without mode or prompt; figure 3-24 shows a status line, and the
  90B guide decides.
- **T11:** opening the time entry clears it; after ENT the clock starts from the entered hour and minute with the
  seconds at zero (medium-high, #331).
- **T12:** everything changed was restored by a relaunch.

**2026-10-11**
- ENT that accepts a pending entry (the value in inverse with the `Ent` prompt) moves the cursor to the next field:
  SET 1 latitude, ground speed and heading, SET 2 date and time, the CAL 1 To ident, the user waypoint latitude.
- ENT on a field whose value changes as the knob turns does nothing, and the cursor stays: CAL 4 Ind, CAL 1 GS, the
  ALT 2 selected altitude, the APT 1 ident (#354). The maintainer saw the same on CAL 4.
- ENT that accepts the last field of SET 2 (Mag Var) leaves no cursor on the page: the next outer click changes the page
  group and the next inner click the page, as with the cursor off, while the status column still shows `*CRSR*`.
  Finishing a user waypoint turns the cursor off. The 90B guide decides for the last field of a page: the pilot turns
  the cursor off with CRSR after ENT (5-17, 3-47), so the cursor stays on (#218).
- Not observable: the 89's self-test page has no baro, so its ENT over the baro digits (3-6, 3-7) cannot be checked.
- The third-party AVsoftech KLN 90B trainer, which is unreliable: ENT on each self-test baro digit moved the cursor on
  to the next one and from the last to APPROVE?, whether the digit was changed or not.
- The maintainer: neither trainer remembers the cursor field. Turned off and on, the cursor starts on the page's first
  field; the AVsoftech trainer starts its self-test page on the baro and on the date after the cursor is turned off and
  on, and its Super NAV 5 always on the map scale (#355).
- Numbered flight plans (#356): CRSR puts the cursor on the first field on the page. That is the blank first waypoint
  of an empty plan, also right after `Delete FPL?` (CRSR skips `Copy FPL 0?`), and `Use?` on a plan with waypoints,
  whether the page was left or not, and also after a plan was built on the page from empty. Copying FPL 0 into a
  plan turns the cursor off. The 89 keeps its header on the top line while the rows below scroll, so it cannot show the
  case 4-3 describes. The unreliable AVsoftech trainer, whose header scrolls off as on the 90B, put the cursor on the
  top visible waypoint of a long plan built on the page.

**2026-10-12**
- SET 1 ident: with no edit open, CLR changes nothing (no blank field, no `Ent` prompt, no waypoint page) and the ENT
  after it changes nothing either; during an open ident edit CLR brings the old ident back (#244, like #307). After the
  ident, ENT, ENT the cursor goes straight to `Ok?` (#248).
- USR 2 of a user waypoint about 2000 NM from any VOR of the demo database: Ref, Rad and Dis are dashes and the cursor
  reaches all three. A typed radial or distance is accepted (the value shows, the `Ent` prompt goes, the cursor moves
  on, no message; the message is medium confidence) but the waypoint does not move, and after leaving the page Rad and
  Dis are dashes again (#286).
- ALT and the message page, run by the maintainer: ALT showed the first altitude page, MSG the message page, ALT the
  second altitude page, MSG again, ALT closed the altitude pages, MSG again, ALT showed the first altitude page once
  more. So ALT on the message page acts on the altitude page cycle beneath it, which the 90B, with its single ALT
  page, has as a toggle (#335).
- ETE minutes (#223): CAL 1 rounds to the nearest minute (every reading where rounding and truncation differ came out
  rounded, among them about 59.9 minutes shown as `1:00`); NAV 1 truncates (`0:03` for 3.7 to 3.5 NM at 59 kt, and the
  minute drops as the distance passes 3.0) and shows seconds below one minute (`:ss`). The 90B's figures round (5-7),
  so the unit keeps rounding everywhere; the 89's NAV 1 is recorded, not followed.
- Distances of 1000 NM and more (#341): a waypoint 1000 NM or more from its entered reference is accepted with no
  message; its distance shows as whole NM (`1323nm`, `8768nm`, `10011nm`). The four-digit distance places of the
  waypoint pages and the NAV 2 reference line show 1000 to 9999 NM as digits and dashes from 10000 NM on. Side finding
  (medium-high): the distances match the WGS-84 ellipsoid and the long-range bearings a sphere (#364).
- The variation of a reference that is not a VOR (#280): the radial is the true initial bearing at the reference minus
  the unit's own variation model at the reference's position (about 15.4 E for a user waypoint at 45 N 120 W; 4.2, 5.4
  and 3.8 W for an airport, an NDB and an intersection near Chicago; a user waypoint at the NDB's position gave the
  NDB's value). Any waypoint type is accepted as the reference.
- NAV 2 with the Ref set to a VOR far away (#339): the radial is the true initial bearing at the VOR minus the VOR's own
  published variation, rounded to whole degrees (309 NM from ORD: 86 shown, the final bearing at the aircraft would
  give 90; 427 NM from RHI: 116 shown, the final bearing 122).

**2026-10-14**
- VNAV programmed to a waypoint after the active one (FPL 0 KORD, KUGN, KENW, KMKE, KENW, KUGN active, VNAV to KMKE),
  then OBS: at the next VNAV recompute the state went inactive and the VNAV waypoint showed the active waypoint; no
  message. Back in LEG the programmed waypoint did not return. The same with the descent already active; VNAV to the
  active waypoint stayed active through OBS. The 89 recomputes VNAV only when an ALT 2 value is turned, so the cancel
  was seen at a recompute: a LEG, OBS, LEG round trip without one kept VNAV to KMKE (#338).
- ACTIVATE in OBS mode (D-> twice from FPL 0, then ENT) made the waypoint active, kept the course 045 and measured the
  deviation through the new waypoint (Fly L 37.5 NM); a plain Direct To in OBS centered the needle and changed the
  course (#154).
- A waypoint twice in FPL 0 (KENW at rows 3 and 5): with the second copy active, both by a Direct To from FPL 0 and by
  sequencing onto the leg KMKE - KENW, OBS and back to LEG kept the second copy active (#152).
- LEG to OBS 100 NM before the end of a 136 NM leg (KMSN to a user waypoint), centered (0.02 NM): the deviation stayed
  0.02 NM. The course shown was 097 against a DTK of 094 at the aircraft; setting 096, 097 and 098 by hand showed that
  the unit held a fraction, about 097.5 (#151).
- After a Direct To in OBS mode NAV 1 showed only the arrow before the waypoint, where a Direct To in LEG showed `D->`.
  Not used for the 90B.
- A Direct To in OBS mode to the same user waypoint about 100 NM away, from 5 NM north and 5 NM south of the old leg:
  the needle was centered at once (`Fly 0.00nm`). The course set was the bearing from the aircraft to the waypoint
  shown on NAV 1; setting the course by hand put the internal value at about 100.4 and 94.6, where the course of the
  direct path at the waypoint would be about 1.6° more. No CRS message was seen (no external indicator; frames 0.9 s
  apart) (#370).
- In OBS mode the bearings to that user waypoint ran 3 to 4° above those shown in LEG mode at the same position,
  consistent with the variation at the waypoint instead of at the aircraft (medium: the 89 shows no variation value).
  This also accounts for the 097 against a DTK of 094 in the #151 check above (#371).
- SET 1 ignored position changes of 1 to 5 NM (the entry showed for about a second, then reverted); changes of 28 NM
  and more applied.

**2026-10-14** (evening; SET 1 take-home, the screen sampled about every 0.22 s; FPL 0 KMSN, BAE, BUU: DTK 097 into
BAE, then 187, a 90° right turn; about 20 NM out at 239 kt unless noted)
- Plan leg with turn anticipation on: the arrow started flashing 3.3 NM before BAE, the DTK switched to 187 at 1.8 NM,
  BAE was sequenced at 0.7 NM, and the flashing went on about 25 s into the turn, then steady.
- Direct To BAE from its FPL 0 row, turn anticipation on (a 97° turn from the Direct To course): onset 3.6 NM, DTK switch
  2.0 NM, sequenced to BAE - BUU at 0.8 to 0.9 NM, the plan resumed. In both runs the onset came 22 to 23 s before the
  DTK switch (#146).
- Direct To C29, outside FPL 0, turn anticipation on: onset 1.0 NM (ETE :14), no DTK switch, the flashing stopped at
  0.0 NM, FROM, no sequencing; at 121 kt onset 0.5 NM (:14, medium-high). With turn anticipation off: 2.4 NM (:36). A
  plan leg with turn anticipation off: onset 2.4 NM, the DTK held to the waypoint, sequenced at it (#372).
- OBS mode, BAE active, OBS 090: onset 1.0 NM (:14 to :15) with turn anticipation on, nothing at 2.8 NM; 2.4 NM
  (:35 to :37) with it off. The flashing stopped at 0.0 NM, FROM, and BAE stayed active: no sequencing in OBS (#147).
- FPL 0 KMSN, BAE, BUU, BUU, accepted without a message; on BAE - BUU at 119 kt, turn anticipation on (medium-high):
  onset 0.5 NM (:14), stopped at 0.0 NM, then sequenced onto BUU - BUU with the DTK 187 kept. Past BUU the distance and
  the ETE counted up, the bearing pointed back at BUU, and the CDI stayed valid and centered (Fly R 0.03 NM 3.3 NM past),
  no flag and no new message. TO/FROM showed FROM up to 1.8 NM past, then TO, for no reason seen (#120, #372).
- The third-party AVsoftech KLN 90B trainer, which is unreliable: the plan leg and a Direct To a plan waypoint alike
  (onset about 2.1 NM at about 160 kt, sequenced at about 0.9 NM, the plan resumed); a Direct To off the plan alerted
  about 2.0 NM out and still flashed 2.2 NM past. Its CDI scale jumped to 1.00 on arming at 37 NM and let 5.00 be selected
  again while armed, which 5-38 and 6-1 rule out; not used (#160).

**2026-10-15** (an agent check; FPL 0 and FPL 25, the idents 80, 81, 8V to 8Z made unknown on purpose, all deleted
afterwards)
- An unknown ident entered with D->, on FPL 0 and on a numbered plan leads the same way: ENT replaces the right page with
  the creation choices `USR at:` / `User Pos L/L?` / `User Pos R/D?` / `Present Pos?`, and the left keeps the ident.
  `Present Pos?` and ENT, or a latitude and a longitude each closed with ENT, shows the new waypoint's page with `Ent`
  flashing; nothing is inserted yet. The next ENT inserts it, with the cursor on the next blank position at the end of
  the plan or on the following waypoint after an insert, or executes the Direct To. CLR on the creation choices creates
  nothing: D-> shows a blank ident field, a blank end position keeps the cursor, and an insert row is dropped with the
  cursor on the waypoint that followed it. CLR on the approval inserts nothing, but the user waypoint stays (#262).
- The outer knob moves the cursor past a blank cell of a short ident, on the USR page and in the D-> field. A character
  entered there stays in its cell with the blank before it (`8V A`, `80 A`), with no autofill; the unit searches that
  ident and offers to create it, and a user waypoint `80 A` was created from D-> (#343).
- FPL 0 with the leg from an en-route waypoint to the IAF of an approach loaded behind it (80, then RNAV 05 KUGN), the
  cursor off: the approach header takes the top row and the from waypoint is not shown; the cursor scrolls it back
  above the header. The 90B guide's figure 6-43 shows the from waypoint above the header, and the 90B follows the
  figure (#239).
- A numbered plan with the 89's twenty waypoints: the inner knob on a waypoint opens no insert row but asks to delete
  waypoint 1 to make room; ENT deletes it and opens the row, and the insert gives no message. The 90B answers a full
  plan with FPL FULL (C-1), so this is not used (#240, #241).
- The third-party AVsoftech KLN 90B trainer, which is unreliable: an unknown ident entered on FPL 0, a numbered plan or
  D-> brings up the SUP page's `CREATE NEW` / `WPT AT:` / `USER POS?` / `PRES POS?` on the right, for idents of two to
  five characters; its CLR and its D-> path misbehave there (#262). D/T 4 shows the Direct To symbol before the
  destination after a Direct To to the last waypoint of FPL 0 (medium-high, #298). The maintainer saw it also draw the
  arrow at the last copy of a destination that is twice in the plan while the first copy was active, which is taken
  for a fault of that trainer (#298). Its REF page refused both references tried, so it says nothing about #291.

**2026-10-15** (evening; the maintainer's observation, then an agent check; nothing stored)
- The first character of an identifier offers no blank: on the USR and APT 1 pages, in the D-> field, in an FPL 0
  insert and at the blank end position of FPL 0 the inner knob runs A to Z, 0 to 9 and back to A (Z to 0, 9 to A;
  counterclockwise A to 9, 0 to Z). Each step autofills the first identifier that starts with that character, or leaves
  the rest blank when there is none. From the second character on the blank sits between 9 and A, with no autofill
  while that character is blank (#374).
- On a fresh D-> field and at the blank end position of FPL 0 the first clockwise click gives A with the autofill of the
  first identifier starting with A; from an empty D-> field or FPL 0 position the first counterclockwise click gives 9
  (seen in the morning check of the same day) (#311).
- The first character of a remark line does offer a blank, after the hyphen: Z, 0 to 9, -, blank, A. The first
  clockwise click on a remark line clears it to A followed by blanks.

**2026-10-15** (night; agent checks of milestone 5 on both trainers; the 89's FPL 0 was restored afterwards)
- Every approach of the demo database (KMSN, KUGN, KMDZ, KMKE) lists four waypoints with the suffixes of the IAF, FAF,
  MAP and MAHP, the MAHP last; the APT 8 preview and FPL 0 agree. The holding point is listed once. Where the MAP is the
  navaid itself, that fix is listed twice, as the MAP and again as the MAHP (`MSNm`, then `MSNh`); where the MAP is a
  runway fix, the holding point follows it once. FPL 0 shows a `*NO WPT SEQ` row between the MAP and the MAHP (#220).
- With an approach in FPL 0, loading another approach, the same approach again, or an approach to an airport that is not
  in FPL 0 asks first whether to replace the existing approach, with APPROVE? flashing; for the other airport this is
  the only question. CLR goes back to the waypoint preview with the cursor on its add choice and leaves the approach in
  place; ENT replaces it and shows FPL 0 with the cursor off. Loading the first approach asks nothing (#274).
- APT 7 asks the same before replacing a STAR, also for the same STAR with another runway, with APPROVE? flashing; CLR
  goes back to the preview, ENT replaces the STAR and drops the waypoints that had been inserted into the old one. A STAR
  loaded while FPL 0 holds an approach asks nothing. The demo database has no SID (#274).
- FPL 0 holds 20 en-route waypoints and 35 in total with procedures, both limits applying on their own. An approach and
  a STAR loaded onto 20 en-route waypoints come on top, without a question and without deleting anything. A waypoint
  inserted in front of a STAR row opens at once with the `.` separator and counts only toward the 35; in front of an
  approach row the unit answers that the add is invalid. When an addition would pass either limit (an en-route insert
  at 20, a STAR insert at 35), the first inner-knob click, before any ident, asks to delete one waypoint to make room;
  ENT deletes waypoint 1 and opens the insert row, CLR cancels with the plan unchanged; one question per waypoint. No
  single procedure load in the database passes 35, so a load that needs room was not seen (#221, #222, #380).
- The third-party AVsoftech KLN 90B trainer, which is unreliable:
  - CTR 1 and CTR 2 go back to PRESS ENT TO COMPUTE CTR WPTS when the left page turns to another plan and back, and at
    once when a waypoint is deleted from the plan while CTR 1 offers the insertion; turning only the right page away and
    back keeps the computation. It never inserted a Center waypoint computed for an older plan (#301, #348).
  - Its approach replace question reads `PRESS ENT / TO REPLACE / EXISTING / APPROACH / APPROVE?` under the approach
    name, and the STAR one the same with `STAR`; both are asked for the same procedure too. CLR on the approach question
    returns to the preview with the cursor on LOAD IN FPL; ENT replaces it, FPL 0 stays on the left and the approach
    list comes back on the right with the cursor off. With FPL 0 holding an approach to another airport, the replace
    question was the only one. Its STAR question's CLR went to an empty transition page, and the replaced STAR's
    inserted waypoint stayed as an en-route waypoint; neither is used (#274).
  - An approach whose airport is not in a full FPL 0 of 30 asks, after the add or replace question, on the left page
    to delete waypoint 1 to make room, with CONTINUE?; the approach then comes on top (rows up to 35). It offered
    waypoint 1 even while it was the from waypoint of the active leg, and once moved a Direct To to another waypoint;
    both are taken for faults of that trainer. A STAR counted toward 30 there and was refused with FPL FULL; an insert
    into a full FPL 0 asked the same delete question on the first inner-knob click and then deleted two waypoints for
    one insert. These are not used either; the 89's two limits are (#221, #380).
  - The APT 8 previews end with one waypoint marked as the MAHP (#220).

**2026-10-16**
- On the USR page the reference VOR of a user waypoint moved north away from IMT stayed IMT, with radial and distance,
  up to 999.7 NM; at about 1000.7 NM and beyond Ref, Rad and Dis all showed dashes, as they did for a waypoint near the
  South Pole. The edge is also where the three-digit distance field runs out, so a search radius and a display limit
  cannot be told apart. The values were there within about 2 s of turning to the page. Tested in one direction only
  (#207).
- The third-party AVsoftech KLN 90B trainer, which is unreliable:
  - Its nearest airport list reached an isolated airport (Bermuda) from 186.8 NM east but not from 189.3 NM east, and
    from 217.1 NM north but not from about 218 NM north. Both edges fell on whole-degree lines, as if the search covered
    the aircraft's one-degree cell and three cells each way. Its VOR and NDB lists reached as far (#207).
  - With nothing in range it kept the old list with growing distances and no message, and it filled unused slots by
    repeating an entry; neither is used.
  - Its SUP page named the reference VOR at 136, 190 and about 1245 NM, with the distance dashed from 1000 NM on; its
    NAV 2 showed a VOR at 136.5 NM (#207).
  - APT 1 showed `WESTCHESTER` / `CO` for KHPN: a short form inside a longer word was not applied (#265).
- NAV 2 (present position from the nearest VOR) picks its VOR again by itself while the page stays shown: after another
  VOR became the nearer one, the page switched 1.4, 3.6 and 7 s later in three trials, which fits a choice made about
  every 8 to 10 s; radial and distance follow every second. It found a VOR 190 NM away and none at about 196 or 200 NM,
  where it shows dashes; after a position jump of about 1100 NM it kept the old VOR with its new distance for up to
  about 25 s. Medium-high confidence (#204).
- A VOR that is terminal in today's data (BJB; its class in the 1997 database is not known) was taken both by NAV 2 and
  as the Ref of a user waypoint, with a high altitude VOR about 20 NM away. Medium confidence; the 90B guide gives NAV 2
  a low or high altitude VOR, so this does not decide the 90B's NAV 2 (#204).

**2026-10-17**
- Special use airspace cannot be checked on this trainer: its self test reports no altitude input, the only altitude is
  the one typed on ALT 2, and NRST SUA found nothing at KORD (whose APT 3 lists `CL B`) or at Volk Field, with the SUA
  alert enabled or not; the demo database holds no special use airspace (#352).
- NRST CTR changed by itself from the Chicago Center (`127.00`/`132.10`) to the Minneapolis Center (`125.55`) while it
  stayed on screen, flown at about 940 kt across the boundary near W88°07' between N44°00' and N44°04'; the change came
  0 to about 15 s after the crossing. Its frequencies also changed by themselves at a sector change inside the Chicago
  Center. Whether it rechecks continuously or every few seconds could not be told. Medium-high confidence (#251).
- Values too large for their field show dashes; none was capped, cut or blanked (#257):
  - CAL 1's ETE has one hour digit: GS 17 gave `9:38`; GS 16 (10:15 h), GS 1 and GS 0 gave ` -:--`.
  - CAL 2's fuel required has four digits: 9627 and 9628 were shown; 10236, 10626 and GS 0 gave `----`. An ETE above
    9:59 did not blank the fuel.
  - CAL 6's TAS (CAS 999, 0 °C) showed `999` at Prs 29500 and `---kt` from 29600.
  - The exact edges (9:59, 9999) were not checked.
- CAL 1 from 92C (MSA 3200 in its cell) to 3D1 (3400 in the next cell north), 35 NM, gave `ESA 3400'`: the higher cell
  where the trip ends counts. The reverse direction was not tried. Medium-high confidence (#181).
- CAL 8: changing only the time zone left the date row as it was and shifted sunrise and sunset by exactly the zone
  offset (KIMT, 17 OCT: `1212`/`2303` UTC, `0612`/`1703` CST, `0112`/`1203` SST), also in SST, where the moment of the
  check was already the day before; no other day's times appeared (#166, #390). The first zone change turned the year
  `26` into `00`, which stayed; not used.
- The third-party AVsoftech KLN 90B trainer, which is unreliable:
  - CAL 5: 40 °C showed `104°F`, the sign cell carrying the hundreds digit; -80 °C showed `-11°F` (true -112, cut, not
    dashed); 868 kt showed `998MPH`, 869 kt `999MPH`, and from 899 kt the row was `---MPH`. Neither field takes more
    than three digits (#257).
  - CAL 4: the angle knob stops at 9.9; an angle of 10.0 or more (GS 60, FPM 1100) and GS 0 showed `-.-°`, while FPM
    1060 at GS 60 still showed 9.9; GS 600 at 9.3° showed `9950` and at 9.4° `FPM: ----`; FPM takes no entry above
    9999. A GS change recomputed the angle from the last FPM typed, not the one shown (#314, #346).
  - TRI 1 and TRI 3 at GS 0 showed `000KT --:--` and `F REQ -----` (#257).
  - Its TRI ground speed does not depend on the course (TAS 150 with 30 kt from 090 gave 171 kt on a southbound leg,
    and TRI 5 used that one speed for the whole plan), so it settles neither #167 nor #254.

**2026-10-17, second session**
- NAV 4 draws a VOR that is a waypoint of FPL 0 (BAE) once, as the route symbol with one label; with the VOR layer on
  or off no pixel differs there, and the layer adds only the VORs that are not on the route (#233).
- With the cursor on the CAL 1 ground speed, the pulled knob changed the field like the pushed-in knob (`001kt` to
  `002kt`), with no scan. Only this field was tried (#394).
- The maintainer's own check: with the map page's menu open, pulling the knob closed the menu and showed the scan window
  with the waypoints (#394).
- MSG with no message shows a page with only `No Message` on it until MSG is pressed again (#325).
- The third-party AVsoftech KLN 90B trainer, which is unreliable:
  - NAV 3 shows the cross track below 1 NM in hundredths with a leading zero and no blank after L or R (`FLY L0.31NM`,
    `FLY L0.04NM`, `FLY L0.86NM`, on the course `FLY L0.00NM`), from 1 NM in tenths after a blank (`FLY L 3.1NM`), and
    from 10 NM in tenths without the blank (`FLY L11.8NM`) (#231).
  - MSG with no message shows six blank rows and the status line only; CLR does nothing and MSG returns (#325).
  - Super NAV 5 shows the enroute OBS mode as `ENR300`, without a colon or a space, while the status line reads
    `ENR 300` (#321). The armed OBS mode was not tried.
  - Super NAV 5 draws a VOR of FPL 0 (ATY) once, as the route symbol with one label; the VOR layer changes nothing there
    (#233). An NDB of FPL 0 was not tried.
  - SET 0 shows no update prompt in the air, so #336 could not be checked there; on FPL 1 with the cursor on `USE?`, one
    click of the inner knob either way changed nothing (#336).
  - The map scales step 1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 60, 80, 120, 160, 240, 320, 480, 640 and 1000 NM, then AUTO
    (#236). AUTO showed 320 NM in every case tried, which is taken for a fault.
  - With the Super NAV 5 menu open, the right inner knob changed the VOR choice; pulling the knob closed the menu
    and showed the scan window on the active waypoint; a turn of the pulled knob stepped to the next waypoint of FPL 0;
    pushing it in closed the window and left the cursor off (#394).
  - The maintainer's own check: with the lasting message `OBS WPT > 200NM`, the Super NAV 5 prompt stayed in inverse
    video without flashing once the message was read, as the status line does (#326).

**2026-10-18**
- With the date inside the data base period at power-up, a SET 2 date after its end made the message prompt flash
  within about 1 s, and the message page listed the data base message once; after it was read the prompt was gone and
  the page showed no message. With the date already after the end at power-up, and after moving the SET 2 date back
  into the period, no message appeared (#175).
- A SET 2 time entry started the clock at the entered hour and minute with the seconds at `00` (#397).
- The date on the initialization page and the SET 2 date and time stay editable while the unit navigates (#125).
- Not observable on the 89: a lasting message over its relaunch (the condition does not survive the relaunch, #351),
  the altitude alert values (the 89 has no altitude alert, #259), an indicator course (no course input, #330).
- The third-party AVsoftech KLN 90B trainer, which is unreliable:
  - Its power button, off for about 10 s, twice: the read `OBS WPT > 200NM` stayed listed, and the prompt stayed steady
    in inverse video on the self-test page and after approval (#351).
  - ALT: `WARN:±500FT` with ALERT ON, and `ALERT: OFF` with `WARN:±700FT` behind it, both kept over a power cycle (#259).
  - The self-test page with no message and the HSI course well away from 315° showed no message prompt; messages that
    existed already did show there (#330).
  - After a time entry on the self-test page or on SET 2 the seconds kept running; its clock and hours were erratic
    (#331, #397).
  - It never showed a data base message, and its data base page ignored the entered date (#175).
  - The self-test date and time are editable; that page shows no GPS state (#125).
  - With a readable course off the desired track, `ADJ NAV IND CRS TO 224°` appeared about 6 s after the aircraft
    started moving and came back as new 2 to 3 s after it was read.

**2026-10-19** (an agent check; how the trainer's own moving aircraft intercepts and tracks the route; SET 1 take-home
with GS and HDG making the aircraft fly; FPL 0 BAE, C29, DLL, KMSN, BAE)
- Method: the unit's screen was recorded once a second and read into series of distance, GS, XTK, DTK or OBS course, TK
  and bearing. TK and DTK read to 1°, XTK to 0.1 NM from 1 NM and to 0.01 NM below. An offset was made with the OBS
  geometry: turning the OBS course by n° at distance D gives an XTK of D sin n. Big course changes were made with GS 0,
  because an OBS change at GS 0 does not move the aircraft. Medium-high confidence in the numbers (#100).
- Caveat for all of it: the moving aircraft is the trainer's own model, not necessarily what the roll steering output
  would make a real autopilot do. What the aircraft flew is recorded here apart from what it may mean.
- OBS-mode steering looked the same as Leg-mode steering: a Leg run (DTK 276, 6.0 NM right of the course) and an OBS run
  (5.4 NM left of it) were mirror images.
- From far off, starting parallel to the course, the intercept angle builds up to about 45° and does not exceed it:
  44° to 45° from 5 to 6 NM at 119 kt, held for the whole approach; 41° from 3.8 NM at 239 kt, held, never 45°. This is
  for the parallel starts only; the converging start below began steeper than 45°.
- The build-up from a parallel start is slow: a fast turn to about 25° (about 1.5° to 2° per second, ending abruptly),
  then 60 to 80 s more at about 0.5° per second to the 45°.
- The join: the roll-in began at about 50 s of closure before the course, at 1.1 NM at 119 kt and at 2.2 NM at 239 kt. It
  then closed without overshoot, the XTK keeping its sign down to 0.01 NM. In the join the track error fit
  atan(XTK / (GS × 30 s)): at 119 kt 0.99 NM gave 42° (formula 45°), 0.6 NM 31° (31°), 0.3 NM 17° (17°), 0.1 NM 6° (6°);
  at 239 kt 1.0 NM gave 27° (27°), 0.6 NM 17° (17°), 0.2 NM 6° (6°). The XTK halved about every 27 s at both speeds, so
  the join scales with time, not with distance.
- Small offsets gave shallow intercepts that depend on the history, not on the XTK alone: 0.51 NM at 121 kt peaked at 10°
  (built at about 0.3° per second, held while the XTK fell from 0.36 to 0.22 NM, no overshoot, 0.05 NM about 130 s after
  the offset); 0.31 NM at 239 kt reached only 2° to 3°. The 0.5 NM point of the far-off join run had 26°, and the 0.3 NM
  point of the 239 kt run 9°.
- Turn rates followed the speed: about 3° per second at 119 kt, about 2° per second at 239 kt, 4° to 5° per second in the
  reversal at 120 kt. That fits a rate limited near 25° of bank, with standard rate below it (standard rate at 239 kt
  would need about 33°).
- The course behind the aircraft (GS 0, OBS turned to the reciprocal, the aircraft 0.29 NM left of the new course, then
  GS 120): one continuous turn of about 200° toward the course line, with no change of direction. It crossed the line
  during the turn, overshot to 0.74 NM on the far side, and came back at about 15°, converging slowly (0.40 NM at 123 s and
  0.23 NM at 150 s after the start).
- Converging at 60° from 1.6 NM at 120 kt (the heading changed at once to 67° of convergence): it then turned right,
  shallowing the intercept at about 1° per second (51° at 0.95 NM, 33° at 0.6 NM, 17° at 0.3 NM, 8° at 0.1 NM), and did
  not cross; the XTK stayed one-signed. The track was steeper than 45° for a while, so no 45° cap was seen here.
- Turn anticipation (SET 4 on), DTK switch distance, then the delay before the aircraft turned:
  - C29, 70° right, 119 kt: the DTK switched at 0.5 NM; the turn began about 6 s later at 2.5° to 3° per second; the
    track overshot by 4°, decaying over about 60 s; XTK at most 0.15 NM; sequenced at 0.0 NM.
  - DLL, 164° right, 239 kt: the DTK switched at 4.0 NM; the turn began 4 to 7 s later at a steady 2° per second for
    76 s; it kept turning to 26° past the new course, 2.5 NM outside it, and took about 4.5 min to join; sequenced 2.9 NM
    before DLL.
  - KMSN, 51° left, 239 kt: the DTK switched at 0.9 to 1.0 NM; the turn began 4 to 6 s later at about 2° per second;
    sequenced at 0.2 NM; XTK at most 0.08 NM outside.
  - The turn began 4 to 7 s after the DTK switch in all three.
- Direct To snaps the heading: with 117° to turn at 239 kt, TK went from 093 to 335 within about 3 s, and with the
  waypoint 180° behind it flipped between two 1 s samples, the GS dipping briefly; no turn is modeled. Leg to OBS also
  snapped the track. The trainer therefore says nothing about the direction or rate of a Direct To turn.
- Probably the trainer's aircraft model and not the unit's steering: the slow build-up of the intercept and the 4 to 7 s
  delay before a turn (the history dependence points to a lagged aircraft, not to a fixed law of the XTK). Not settled.
  Artifacts: a one-sample jump of 8° to 12° in the TK 5 to 20 s into most turns, a 1° to 2° wrong-way drift at the start
  of the OBS run, and a few degrees of heading jump when SET 1 was restarted. No turn angle was flown at both speeds.
  The third-party AVsoftech trainer was not used.
- Left behind in the trainer: it is still running and flying GS 120 in OBS mode, OBS 151 to BAE, NAV 1 shown, one
  message pending unread. FPL 0 holds BAE, C29, DLL, KMSN, BAE, and SET 4 turn anticipation is now on (it was off). No
  user waypoints and no numbered flight plan were changed.

**2026-10-20** (three agent checks; waypoint sequencing and turn anticipation for #375, #157 and #76; SET 1 take-home
flying, SET 4 turn anticipation on unless noted; raw data and the reports in
[kln89-trainer-data/2026-10-20](kln89-trainer-data/2026-10-20/README.md))
- The turn starts (DTK switches to the next leg, the message prompt appears the same second) at a straight distance of
  r × tan(turn/2), r being the standard-rate radius with the bank limited to 25° (0.63 NM at 119 kt, 1.79 NM at 239 kt).
  No margin for the roll-in is added. Twelve on-course turns of 31° to 171° at both speeds.
- That distance is capped at 60 s of ground speed (4.0 NM at 239 kt, 2.0 NM at 119 kt, for 150° and 171°) and, after a
  short inbound leg, at half that leg (171° after 2.0 and 3.0 NM legs; medium). The turn is then flown; the waypoint is
  not skipped. This replaces the "uncapped" observation behind #76.
- The active waypoint changes when the aircraft crosses the bisector of the turn: for big turns well before the waypoint
  (3.2 NM before it for 171° at 239 kt). This is the "early skip" seen on large turns.
- The waypoint alert starts about 20 s (21 to 24 trainer s) before the turn start and keeps flashing until the turn is
  nearly complete.
- Off course (#157), all passes converging at 40° to 70°: the trainer always sequenced, up to 11 NM from the waypoint.
  What it does depends on the cross track to the active leg, against a fixed 4.0 NM at both speeds, evaluated every
  second (two direct transitions at 4.0 NM). Up to 4.0 NM the unit decides once, about 20 s before the turn point (the
  point at the lead distance before the waypoint on the inbound course), and keeps the decision. With the cross track
  at most about 2.8 NM then (medium: 2.69 and 2.83 NM turned there, 2.80 and 2.93 NM did not, at both speeds), the
  turn starts when the along-track distance to the waypoint equals the lead, whatever the cross track is by then, on
  either side of the turn; the on-course start above is the case without cross track. Otherwise, also when the
  aircraft was beyond 4.0 NM then, the turn starts when the waypoint is abeam, even after the cross track has fallen
  to 0.7 NM (third check, 12 runs). In the abeam case line 2 shows the distance to the waypoint as the cross track until the
  aircraft crosses the bisector, where the waypoint is sequenced 35 to 115 s later. The alert comes about 15 s before
  that abeam turn start. Beyond 4.0 NM there is no anticipation: the unit sequences once the next leg's segment is at
  least as close as the active one's, which is the abeam line on the outside of the turn and the bisector on the inside
  (medium-high), with the 36 s alert before an abeam sequencing and none before an inside one.
- Turn anticipation off: sequenced at the abeam line (1.2 NM off course).
- #375 (low to medium; the take-home aircraft cannot be flown past a waypoint toward the one after the next): after big
  turns the new waypoint stayed active while its distance grew during the flashing, as expected.
- Not settled: a parallel pass (the take-home aircraft always intercepts), the exact 2.8 NM gate and the moment of the
  decision, an inside pass that takes the abeam plan, whether the 4.0 NM depends on the CDI scale. The AVsoftech trainer was not used.
- Left behind in the trainer: it is still running, flying GS 120 on 8T to 8P, NAV 1 shown, several messages pending,
  SET 4 turn anticipation on.
  FPL 0 is now 8Z 8Y 8X 8V 8U 8T 8P 8S 8R (the old BAE, C29, DLL, KMSN, BAE was deleted), and the user waypoints 8P to
  8Z exist (8W skipped; 8Q is in no plan).

**2026-10-23** (agent checks; the KLN 89 trainer for #385, the third-party AVsoftech KLN 90B trainer for #383 and #386)
- AVsoftech KLN 90B trainer (unreliable), KAPA (its approaches have one IAF each, so no IAF list): with the right cursor
  on an APT 8 or APT 7 selection step (the approach waypoints, the approach and STAR replace questions, the STAR and SID
  transition lists, the STAR waypoints, the SID add question), CLR stepped the right page back, both with the left
  cursor off on FPL 0 and with it on a waypoint of FPL 0; neither DELETE FPL? nor DEL came. Right CRSR on a step turned
  the cursor off and went back to the procedure list. On the bare approach list CLR turned the right cursor off; on
  the STAR list it did nothing; neither is used (#383).
- KLN 89, full FPL 0 (20 en-route), the room question after an inner-knob click on waypoint 20: CRSR cancels it as CLR
  does, with FPL 0 unchanged and no insert row; the cursor stays on, on that waypoint (an outer knob then moved it).
  CLR gives the same. The outer and inner knobs do nothing while the question shows, and it has no timeout. Seen twice.
  The STAR insert at 35 was not checked (#385).
- AVsoftech KLN 90B trainer (unreliable): FPL 0 = KAPA, the SID PIKES2, en-route waypoints up to its limit of 29
  numbered waypoints plus the SID header. The inner knob on the first SID waypoint asked the room question (no FPL
  FULL); ENT deleted only KAPA and left the SID without its airport; the insert row opened one waypoint later, and the
  new waypoint became an en-route waypoint between two SID waypoints. Taken for a fault of that trainer; #148's rule
  stays (maintainer), recorded on #148. A repeat on the resulting plan deleted the SID header instead (#386).

**2026-10-24** (agent checks for #192, what a power cycle keeps; the KLN 89 trainer and the third-party AVsoftech KLN 90B
trainer, in two rounds; the VM was not started, stopped or reset)
- How the power was cycled. The KLN 89 trainer has no power switch: its only power cycle is closing the program and
  starting it again (10 to 20 s off, and once about 27 min). Every start runs the whole start-up. Whatever it keeps
  may come from its own data files (its take-home persistence) and not from the unit, so a "kept" is weaker evidence
  than a "reset", which the trainer must have done on purpose. Cycles of 20 s, 15 s and 27 min gave the same
  result: it does not model the time off. The AVsoftech trainer (unreliable, contradicts the Pilot's Guide in several
  places below) has a GPS PUSH ON button with a "turn off?" dialog; cycles of 15 s and 6 min 50 s gave the same result.
  Its simulation ran during both.
- KLN 89, reset at every power cycle (high): the VNAV selected altitude (ALT 2, entered twice, back to 0), the VNAV
  waypoint (back to the active waypoint), the VNAV offset (0), the departure and flight time on NAV 3 (high only with a
  caveat: the take-home ground speed came back 0 as well, so no new departure could start), the CAL 3 alarm time
  (cleared), the CAL 3 elapsed timer (restarted from power-on; the 89 guide says it counts since power-on), the mode
  (Leg; after OBS course 088 the OBS key offered the current DTK) and the manually entered magnetic variation (back to
  auto after 20 s). The last one is against the 89 guide (4-47: lost only after more than 5 minutes), so the trainer most
  likely does not model the time off. Medium: the page within the CAL group (back on CAL 1) and the CAL 7 TAS, which came
  back 0, possibly derived from the CAL 6 TAS, which was 0.
- KLN 89, kept: the CAL 1 trip waypoints (From and To), the CAL 1 and CAL 2 ground speed, the fuel flow, the reserve (once
  004 became 003, probably an entry slip; medium), the CAL 7 heading, the manually entered indicated altitude and the
  VNAV ground speed (all possibly its file).
- AVsoftech, kept (medium): the NAV 4 selected altitude, offset and angle, TRI 0 TAS and wind, the fuel flow, the
  reserve, the TRI 1 waypoint, the TRI 5 plan number, the departure time (its timer did not restart; low) and the OBS
  mode (low; the switch is latched in the trainer, it contradicts 3-3, and no OBS warning page appeared). It reset the
  CTR computation (agrees with 5-22 and 5-26) and showed the page of the active waypoint on the right (agrees with 3-8).
  Its TRI 3 waypoints came back inconsistent (the old first ident with the distance of the new one), a trainer defect.
  The KLN 90B magnetic variation line is outside its coverage logic (5-44), so it could not be checked there.
- Both trainers kept the fuel flow, the reserve and the trip waypoints. They disagree on the VNAV selected altitude,
  offset and the departure time; the AVsoftech trainer is the unreliable one. The simulation resets the selected
  altitude as the KLN 89 trainer did, twice with the same result; the AVsoftech trainer kept it.
- Round 2, the waypoint pages and the nearest rank. KLN 89: the last viewed waypoint of the APT, VOR, NDB and INT pages
  and the USR page came back, however it had been reached (scan, ident entry, creation, nearest rank). A page parked on a
  nearest rank (APT KCLI at rank 2, VOR GRB at rank 3) came back as the same waypoint, shown plain, without the nearest
  marker, and also when the ranking had changed before the power-off (KAUW entered at rank 2, rank 1 at the power-off,
  back as plain KAUW; high). The page number within the group was reset to 1 (APT 3 came back as APT 1). A deleted user
  waypoint left the USR page on the first or the preceding user waypoint (the deleted one was entry 0, so which is not
  known), also after a power-on (medium). While flying, a nearest page
  stayed on its airport and only the rank number changed (3-23, 3-24), so the unit does not follow the ranking; the mode
  with the cursor parked on the rank could not be reached in this trainer. A position re-initialization on SET 1 dropped
  the nearest mode and left the airport as a plain airport. The AVsoftech trainer brought the waypoint pages back on
  fixed idents at every start (an airport, an NDB, an intersection, a supplementary waypoint), neither the last viewed
  nor the last typed, and showed a nearest page as that fixed airport with its rank flag, 789 NM away. Trainer defect, no
  evidence. It did show the active waypoint on the page type of the right side at power-on again (3-8). It keeps the
  page number; the KLN 89 resets it, and the simulation follows the KLN 89 (no counterpart check on the 90B).
- No simulation bug came out of these checks, so nothing was filed.

**2026-10-24** (agent checks for #73 and #418, VNAV; the KLN 89 trainer and the third-party AVsoftech KLN 90B trainer;
the VM was not started, stopped or reset)
- KLN 89, the vertical speed turned on ALT 2 while VNAV was active (high): a steeper VS gave a countdown that matched
  the geometry (`Vnv in 02:41`), a VS shallower than required, so that the start lay behind, gave a new advisory
  altitude at once (`Vnv Alt 03000'`), and going steeper again from there went back to a countdown. VNAV never went
  Inactive and never kept the old path. The 89 recomputes only when a knob turns a value, as before.
- KLN 89, the VNAV waypoint (high): on ALT 2 it is a selector over the active waypoint and the FPL 0 waypoints after
  it, with no ident entry; ENT on the unchanged field changed nothing. The first step to another waypoint made VNAV
  Inactive at once, and stepping back did not bring it back; the cursor onto VS then started it again.
- KLN 89, the inputs after VNAV ends (high). An active VNAV and an armed one (countdown) whose waypoint was
  sequenced, and an active one whose path reached the selected altitude with an offset of -3 NM, all showed at the
  next recompute: Inactive, the indicated (from) altitude replaced by the selected one and editable again, the
  selected altitude kept, the waypoint field on the active waypoint, offset +00, VS 0, the ground speed kept. This
  confirms the end-of-path reset of 2026-10-06 and adds the sequence. With offset 0 the 89 may treat the passed
  waypoint as the end of the path; the screen does not tell the two apart. VNAV to a waypoint after the active one
  stayed active with all its inputs when the active waypoint was sequenced.
- The AVsoftech KLN 90B trainer, which is unreliable: an angle turned while VNAV was active gave `VNV ARMED` at once;
  ENT on the unchanged VNAV waypoint and the same ident typed again kept VNAV active (medium). Its VNAV is otherwise
  broken (the altitude only climbs, an entered angle never leaves ARMED, a SEL or offset change starts VNAV, the
  advisory runs below SEL and never ends), so it says nothing about the end of a descent. The maintainer saw on the
  same trainer that entries on NAV 4 show on both NAV 4 pages at once.
- Outcome: #418 filed and fixed (a new angle re-arms VNAV); #73 fixed (SEL shown on both NAV 4 pages, the same
  waypoint keeps VNAV, the inputs reset when the path ends or a programmed VNAV waypoint becomes invalid).

**2026-10-24** (AVsoftech KLN 90B trainer, which is unreliable, scratchpad messages, #237; the maintainer and an agent
checking screenshots, timings about 0.1 s; the VM was not involved)
- On Super NAV 5, GPS/APR posts `NO APPROACH`, invisible there, and the MSG light flashes indefinitely. MSG shows the
  message on the MSG page and on the status line; the MSG page keeps listing it after the status line clears, and the
  light goes off when the status line clears. Leaving Super NAV 5 for another page shows it on the status line for 5 s.
  Reading it does not stop the flashing. The message stays after its cause is gone.
- The 5 s run on a wall clock from the first time the status line shows the message, also while it is hidden again, and
  the expiry takes effect only while the status line is visible: closed at 2.3 s and reopened at 3.5 s, it cleared at
  5.1 s; reopened after 8.5 s, it cleared at once, still listed on the MSG page, light off.
- A message posted while the MSG page is open shows on the status line but is not added to the open page; reopening
  within the 5 s lists it.
- On the MSG page the entry is a single line at column 0, in normal video; the status line shows it inverse. With only
  read messages left after it clears, the light is steady.
- A second, different message within the 5 s replaces the text but clears 5 s after the first one's first display, and in
  the one usable sample only the first was listed (low). The same message twice gives one entry and no restart. The
  maintainer ruled the case too rare to trust the trainer on, so the simulation gives the second message its own 5 s and
  lists only it (pinned as a characterization test). The same message twice also replaces the entry and restarts its
  5 s there, as the status line always did; the trainer's no-restart is not copied.
- `D-> CRS 308` was listed as `D-> CRS`; in one sample the entry was listed below an older message. The simulation lists
  the text as the status line shows it and keeps the newest first, as for every message (the builder's call).
- The trainer has a DME arc (KFLD VORD 36) but answers CLR on it with `INVALID DEL` on FPL 0 and offers no MOVE ? on
  Super NAV 5 either, so it never implemented the function and says nothing about #134.
- The KLN 89 trainer does not list scratchpad messages on its message page; its scratchpad is always visible, so it
  never needs to (the maintainer).
- Outcome: #237 implemented for every status line message, as the 90B trainer shows it.

**2026-10-25** (agent checks for #193, the active Direct To target over a power cycle and when it leaves FPL 0; the KLN 89
trainer, power cycled by relaunching it as on 2026-10-24, 11 relaunches; the VM was not started, stopped or reset)
- Set-up: FPL 0 held user waypoints only, with the active leg to the last en route waypoint; the aircraft stood still
  near KCLI and SET 1 was not changed.
- A Direct To never survived a relaunch (6 of 6). The target made no difference: an airport outside FPL 0, a user
  waypoint in no plan, an approach waypoint of FPL 0, or an en route waypoint of FPL 0 nearer than the leg's waypoint.
  Every time the unit came back in Leg on the same FPL 0 leg, never with no active waypoint and never on a leg to the old
  target. Which rule picks that leg (the closest one, the last en route one, a stored one) is not known (low): every
  relaunch was at the same position.
- The first page after start-up followed the old target all the same: APT 5 of an airport target, APT 5 of the approach's
  airport for an approach waypoint, NAV 1 otherwise. So the trainer remembers the last active waypoint but does not
  restore the Direct To to it.
- In flight, with a Direct To to an approach waypoint: deleting the approach (only the usual delete prompt, no message)
  or replacing it with another approach (the replace prompt, no message) kept the Direct To as one to a waypoint outside
  the plan; the FPL 0 distances went to dashes, and the new approach's waypoints did not become active. Loading the same
  approach again put the active arrow back on that waypoint (medium, seen once).
- Whether a relaunch drops a loaded approach could not be judged: it dropped it 4 times and kept it twice, once under the
  name of an earlier approach over the waypoints of another (a trainer defect). This follows the trainer's file writing,
  not a rule; the 89 rule of procedures deleted after more than 5 minutes off cannot be tested, as the trainer does not
  model the time off. En route deletions always persisted.
- Outcome: #422 (the simulation keeps a Direct To over a power cycle within one sim session; a sim restart already
  comes back on the closest FPL 0 leg). With the Direct To dropped at the power-on, question 2 of #193 has no case left.

**2026-10-25** (the maintainer's checks in the third-party AVsoftech KLN 90B trainer, which is unreliable, for #422)
- Turning the unit off and on again quickly kept the Direct To. Closing the program and starting it again dropped it and
  activated FPL 0. With fewer than two waypoints in the flight plan, the unit came up flagged after a restart of the
  program.
- The maintainer took this as the 5-minute rule of the procedures (6-5): a power-off of more than 5 minutes drops the
  Direct To, a shorter one keeps it.
- Outcome: #422.

**2026-10-25** (an agent check of the OBS model for #370, #371 and #151; the KLN 89 trainer, SET 1 take-home with
position jumps at GS 0; SET 2 set by hand to a variation of 0° for the geometry checks, so that courses and bearings
read true, and back on automatic for the variation checks; every reading compared with independently computed
spherical predictions of four models: the great circle through the waypoint with the course at the waypoint, the
deviation measured from the bearing at the aircraft, a line laid once through the aircraft's position at the moment the
course was set, and a rhumb line; the VM was not started, stopped or reset)
- In LEG mode the leg is a great circle, the NAV 1 bearing is the great-circle initial bearing at the aircraft, and the
  DTK is the leg's course at the aircraft's abeam point (a 176 NM east-west leg: 1.1 NM off at the rhumb-line midpoint,
  1.09 predicted).
- The OBS course line is the great circle through the active waypoint whose course at the waypoint is the OBS course.
  It depends only on the waypoint, the course and the present position: jumps along and off the line read 0.00, L 0.54
  and R 15.0 NM where that model predicts 0.00, 0.54 and 15.00 and the others miss by 0.5 to 1.2 NM, and turning the
  course away and back changed nothing. Past the waypoint (40 NM, FROM) it is the same line.
- A Direct To in OBS mode 130 NM from the waypoint sets the course of the direct path at the waypoint, fraction kept:
  91.04 bracketed against 91.042 predicted (the initial bearing 88.96 and the rhumb course 90.00 are excluded). The NAV 1
  bearing in OBS mode is the same quantity, measured at the waypoint (091 where LEG mode shows 089) (#370).
- LEG to OBS keeps the deviation at offsets of 0 to 8 NM on either side: the course is the leg's course at the
  waypoint (#151). In 4 of 12 presses the unit seemed to keep an earlier course of a whole degree that shows the same
  as the new one; the same setup did not repeat it (low, probably a trainer defect). OBS to LEG on the TO
  side makes the OBS line the leg; on the FROM side the unit went back to the FPL 0 leg.
- With the variation on automatic, OBS mode uses the variation at the active waypoint: 7.60° W for a user waypoint,
  the same to 0.01° from aircraft longitudes 4.7° apart; 3.87° W with an NDB 4° farther west active from the same
  position; the LEG-mode variation read at each waypoint's position agrees within its whole-degree resolution. A VOR
  uses its published variation (1° E, where the model gives 4 to 6° W). The course stays stored true: switching SET 2
  back to automatic changed the course shown from 091 to 099 (medium) (#371).
- In OBS mode the OBS course, the NAV 1 bearing and the NAV 1 track use the waypoint's variation; the track is the true
  track at the aircraft plus that variation (TK 266 against 270 in LEG at the same place). The waypoint pages, the
  active waypoint's included, do not change (#371).
- This corrects the reading of the 2026-10-14 block: the bearing shown in OBS mode there was the course at the waypoint,
  so its 3 to 4° above LEG mode are the meridian convergence plus the variation difference between waypoint and
  aircraft, and the variation at that waypoint was about 7.1° W, not 8.7°.

**2026-10-25** (a second agent check of the OBS model, for #425: is the OBS course held true or magnetic; the KLN 89
trainer at GS 0, waypoints a user waypoint at 7.60° W, an NDB at 3.87° W and a VOR with a published 1° E; every
reading compared with spherical predictions of both hypotheses; the VM was not started, stopped or reset)
- ACTIVATE in OBS mode to a waypoint with another variation kept the true course: 8 of 8 at three positions, both
  directions for both pairs (8.6° and 3.7° apart), with SET 2 on automatic and once on a manual value. The deviation was
  measured from the great circle through the new waypoint with the unchanged true course at it, and the course shown
  changed by the variation difference (for example 273 to 282, Fly R 3.9 against 3.93 predicted; keeping the magnetic
  course would have given Fly L 5.8). Neither a recentered needle nor a kept magnetic number (#425).
- Changing the SET 2 variation with a course held (automatic, 0° E, 10° E, automatic) changed the course shown from 282
  to 274, 264 and back to 282, while the deviation stayed at Fly L 27.2. The course shown changed as soon as the field
  changed, before ENT (#425).
- With the VOR active, a manual 10° E on SET 2 changed nothing: in OBS mode the VOR's published variation took
  precedence over the manual value; for the user waypoint the manual value was used.
- One click of the knob on the OBS course sets the course shown (rounded) plus or minus one as a whole magnetic degree,
  so a held fraction is lost: 281.6 (shown 282) went to 283.0 on a click up and back to 282.0 on a click down, 273.4
  (shown 273) to 272.0 on a click down (#425).

**2026-10-26** (the maintainer's checks in both trainers for #409, the runway list of a SID or STAR; the AVsoftech KLN
90B trainer is third-party and unreliable)
- AVsoftech KLN 90B trainer: the STAR CHINS2 at KBFI asks for no runway. Its runway transitions differ only in vector
  legs, which the unit drops, so the waypoint list is the same for every runway. Adopted by the maintainer, together with
  figure 6-35 (PORTE9 at KSFO lists `RW01B`, `RW10B`, `RW19B`, `RW28B`).
- KLN 89 trainer: KMKE is the only airport of the demo database with a STAR, and the database has no SID.
- Outcome: #409.

**2026-10-26** (an agent check for #392, the ESA of a leg that lies exactly on a whole-degree meridian; the KLN 89
trainer, MSA read on ALT 1 at SET 1 positions and ESA on CAL 1 between two user waypoints moved by editing their
coordinates; the VM was not started, stopped or reset)
- The trainer's MSA is not a grid of 1° cells, unlike the Grid MORA of 3-33: at N44°30' inside the one cell
  44-45° N / 86-87° W, ALT 1 read 4100 ft at W86°05', 2600 ft at W86°20' and 3200 ft at W86°55'. The 4100/2600
  boundary at that latitude lies between W86°06.99' and W86°07.00', and farther north the 4100 area reaches west of it,
  so it is neither on a whole degree nor a meridian. The question of #392 cannot be asked of this trainer.
- The two whole-degree meridians tried, 88° W (N44°40' to N45°20') and 87° W (N44°20' to N44°40'), had equal values on
  both sides, 3400 and 3200 ft; a leg exactly on 87° W read 3200.
- What the trainer does show, weakly relevant to the 90B: a leg's ESA reads like the highest point value along the
  leg. A leg ending exactly on a boundary took one side's value, and a 4 NM leg 0.1' beside a boundary read only its
  own side: no margin and no rule that adds the neighbor across a line.
- A point on the whole-degree corner N44°00' W86°00' read 4100 ft, the value north of the parallel (2900 south of it).
- CAL 1 with the same waypoint as From and To shows the ESA dashed.
- Outcome: the maintainer keeps the one-sided reading as it is (#392, not planned).

**2026-10-26** (the maintainer's check and an agent check for #401 and #434, the course message `ADJ NAV IND CRS TO`;
the AVsoftech KLN 90B trainer reads its HSI course and is third-party and unreliable, the KLN 89 trainer has no course
input; times from screenshots every 0.5-0.7 s, because the MSG prompt blinks at about 1 Hz; the VM was not started,
stopped or reset)
- AVsoftech, Leg mode, readable HSI: a Direct To with the course left off the new DTK posted the message 12.2-12.9 s
  after ENT (the maintainer, then 5 agent runs). With the course already on the new DTK, or set within about 6 s, no
  message (medium, one clean run each). A swing of about 5 s off and back posted nothing; about 12 s off posted it.
- AVsoftech: at a flight-plan leg change with the course left on the old leg, the message came with the leg switch,
  within 0.7 s, not 12 s later (medium, one clean run).
- AVsoftech: setting the course onto the DTK removed an unread message within about a second. A message read with the
  course still off came back as new about 12 s after the MSG page was left (not adopted: 3-16 keeps a read condition
  message with a steady prompt).
- AVsoftech: the unit's window looked narrower than 5° (low; the pointer can be read only to a few degrees).
- AVsoftech: a Direct To to KFLD, a waypoint of FPL 0, posted nothing three times and the aircraft did not turn; cause
  unknown, a trainer oddity.
- KLN 89, Direct To in Leg mode: `GPS Course is nnn°` within a second for course changes of 23° and 87°, none for 0°.
  Once read it did not return, and a newer one replaced an unread older one.
- Outcome: #434 (12 s for a readable course).

**2026-10-26** (a second agent check for #434 and #436: is the course message at a leg change tied to the waypoint
alert or to the course; the same two trainers; the VM was not started, stopped or reset)
- AVsoftech, readable HSI left on the old course through a leg change (5 runs, turns of 26-160°): the message came in
  the frame of the leg switch and stayed unread for 2-4 minutes, long after the arrow had gone steady. It went only
  when the course was set onto the new DTK, or when it was read.
- AVsoftech, the course set onto the new DTK before the switch (medium, one clean run): no message at the switch, and a
  pending message of the old leg went at the switch. With the course 3-10° off the new DTK the switch posted it.
- AVsoftech, the course set 15-40 s after the switch: the message went within about 1.5 s of the course coming within
  the window (2 runs).
- AVsoftech: no setting makes the HSI course unreadable; the NAV/GPS switch on NAV still feeds it to the unit.
- AVsoftech: its arrow is unlike the real unit. It flashes from about 2.1 NM before the waypoint and goes steady at the
  leg switch, which comes earlier the larger the turn (0.3 NM at 26°, about 4 NM at 150-160°, where the arrow never
  flashes). So it cannot show whether a message ends with the arrow.
- KLN 89, flight-plan leg change of 34° with turn anticipation: the arrow flashed from 18 s before the turn until 7 s
  after the sequencing. `M` came with the DTK switch (`GPS Course is 242°`) and was still on, unread, 2 minutes after
  the arrow went steady. A turn of 117° out of a Direct To leg posted nothing and the arrow did not flash before it
  (medium, 2 runs over two checks; unexplained).
- Outcome: #434 (a leg change posts at once with a readable course; no forced window). The trainers do not settle the
  case without a course input, which the two real-unit videos of #436 decide.

**2026-10-27** (two agent checks for #406, #407 and #408, waypoint alert, edits next to the active waypoint and
same-second updates; the KLN 89 trainer, SET 1 take-home flying at 119 kt, SET 4 turn anticipation on; raw data and the
reports in [kln89-trainer-data/2026-10-27](kln89-trainer-data/2026-10-27/README.md); the VM display was unchanged)
- The alert ends where the turn in use ends: L past the waypoint on the next leg for a turn circle (L being the lead of
  that arc), and the abeam line of the waypoint on the new leg for the zero-size abeam turn. It is not a track angle,
  a cross track or a time: with the aircraft held at 10 kt it stayed on for about 3 min and ended only once the exit
  point was passed. Every on-course pass and every lead turn ended within about 0.2 NM of L (high); the one exception
  is a16, a late normal-arc turn on the abeam plan, which ended at 1.32 NM for L 1.98 (#439).
- An edit of the next leg while the turn plan is active: the turn is computed again from the new next leg, the old lead
  does nothing, and a turn already started is dropped (DTK goes back to the inbound leg within the first display
  frame). When the new turn point is more than about 20 s away, the alert pauses at the edit and starts again about 20 s
  before it; when the aircraft is already inside the new lead, the turn starts at once (a2 to a6, a9, a11; high for the
  new lead, medium-high for the pause). A delete that leaves the active waypoint as the last one cancels the turn and
  gives the alert of an end-of-plan waypoint (a9; medium, one run).
- An edit on the abeam plan keeps the abeam plan: no turn at the edit although the aircraft was already inside the new
  lead, the turn came at or just before the abeam line (a8, a16; medium-high, two runs). Whether the plan is decided
  again at the edit with a tighter gate could not be separated from keeping it.
- An edit further down the plan changes nothing: DTK, the sequencing point and the alert end stay as they were (a7; one
  clean run).
- No lag: at every sequencing and turn start the new ident, distance, bearing, ETE, DTK and the message prompt appear in
  the same display update; the XTK line changes in that frame or up to 0.5 s earlier, never later. Also with turn
  anticipation off (a12; high).
- Findings filed: #438, the lead-plan gate looks lower than 2.8 NM at 119 kt in flight (decisions at a cross track of
  about 2.0 NM gave the abeam plan, a14 and a15), and #439, the abeam plan sometimes flies the normal turn circle late
  instead of the zero-size turn at the abeam line (a14 to a16).
- Left behind in the trainer: it is still running and flying GS 120 on 8T to 8S, NAV 1 shown, a message pending. SET 4
  turn anticipation is off again and FPL 0 holds 8Z 8Y 8X 8V 8U 8T 8S 8R. No user waypoint and no numbered flight plan
  was changed. The AVsoftech trainer was not used.

**2026-10-28** (three agent checks with an agent analysis after each, for #438, #439 and #440: the turn-plan decision,
the abeam plan's late normal turn, edits in front of the active waypoint; the KLN 89 trainer, SET 1 take-home flying at
60, 119 and 239 kt, SET 4 turn anticipation on; raw data, reports and analyses in
[kln89-trainer-data/2026-10-28](kln89-trainer-data/2026-10-28/README.md); the last check ran past midnight)
- The cross track at the decision point of today's model (20 s before the turn point) does not decide the plan: lead
  with 2.34 NM, abeam with 1.66 to 1.82 at 119 kt. Neither does a decision 1.5 NM or 2.1 NM before the turn point, nor
  45 s of ground speed before it with a gate capped at 4.0 NM: each was refuted by a later pass (239 kt: lead with 4.2
  and 4.5 NM 45 s before the turn point, Y1, Y2; lead at 8V with 3.5 and 3.2 NM 1.5 NM before it, where T7 of
  2026-10-20 was abeam with 3.14).
- The gate depends on the speed: lead with 1.30 NM and abeam with 1.48 NM at 60 kt (the 60-kt passes, all decided at
  the landing), lead with 2.7 and abeam with 2.8 at 119 kt.
- The abeam plan becomes the turn plan once the cross track to the inbound leg is below 1.0 NM: the normal turn circle
  then starts at once past the turn point, or at the turn point before it, with the alert and line 2 the distance to
  the arc (#439; 20 starts at 60 and 119 kt, high for the 1.0 NM). It is a periodic check, not a filter: three passes
  with identical cross-track profiles started 4.0, 10.5 and 10.0 s after the first 0.99 reading; the delays seen run
  from 2 to 12 wall s (medium for the period). Without a reading below 1.0 NM the zero-size abeam turn comes at the
  abeam line as before.
- Edits of a flown waypoint that leave the FROM and TO in place (#440): the active waypoint's plan and its started turn
  are kept (3c, 3a''; the turn kept at 239 kt is one pass, medium); a normal turn circle of the waypoint just
  sequenced is dropped, the alert stopping at once (two passes at 8S and two at 8U, high); the alert after a zero-size
  abeam turn kept flashing, but ended later than without the edit (one pass, medium). Deleting the FROM picks the
  closest leg again, before and during a turn; an insert between FROM and TO makes the new waypoint active; an insert
  in front of the FROM changes nothing outside a turn. An insert into a full FPL 0 was not flown.
- Left behind in the trainer: running, GS 120, on 8S to 8R, SET 4 off, FPL 0 8Z 8Y 8X 8V 8U 8T 8S 8R; the deleted
  waypoints were inserted again with the same idents. No user waypoint was changed.

**2026-10-29** (an agent check and the closing analysis of the 2026-10-28 series, #438 and #439; the KLN 89 trainer as
the day before, 239 and 119 kt; raw data, report and analysis in
[kln89-trainer-data/2026-10-29](kln89-trainer-data/2026-10-29/README.md))
- The plan is decided at the first calculation of a leg: its activation, a SET 1 re-initialization (also onto the same
  leg), and an edit of the active waypoint's coordinates (two passes: 8T moved 6 to 7 NM off after a sequencing on
  course gave the abeam plan, although the cross track was below the gate 45 s and 2.1 NM before the turn point). Lead
  when the cross track is at most the smaller of about 83 s of ground speed and about 4.9 NM: at 239 kt lead with 4.8
  and abeam with 5.0 NM at a leg change (medium-high for the form; it fits 54 of the 55 decided passes of the series,
  the miss being a jump out of a turn in progress). A cap of 5.0 NM with a strict comparison fits as well.
- A T7 repeat (8V, 239 kt, 6.0 NM at the leg change, 4.8 NM 45 s before the turn point) was abeam again; a leg change
  with 4.5 NM at 8U was lead, so a cross track above 4.0 NM at the activation does not latch the abeam plan.
- The 1.0 NM switch from the abeam plan to the normal turn holds at 239 kt too (9.0 and 12.0 s after the first 0.99
  reading).
- Not settled: an aircraft that leaves the leg in flight, with no edit and no re-initialization, after the leg became
  active on course (the take-home intercepts from any offset, so it cannot be flown): the plan may stay, or change once
  the cross track passes the gate. Also the form of the gate between its two parts (a curved form fits too; a pass at
  300 kt would separate them).
- Left behind in the trainer: as on 2026-10-28; 8T was moved for the two drift passes and restored to its coordinates
  each time, read back on its USR page.

**2026-10-29** (a second agent check, sequencing on the inside of a turn within 4.0 NM; the KLN 89 trainer at 119 kt,
SET 4 on, restarted by the maintainer before the check; raw data and report in
[kln89-trainer-data/2026-10-29/inside](kln89-trainer-data/2026-10-29/inside/report.md))
- An aircraft on the inside of a turn within 4.0 NM of the leg is sequenced when it crosses the bisector of the turn,
  far before the waypoint, with no turn and no alert, the next leg active at once: on the abeam plan (3.2 to 3.3 NM
  inside, 12.6 NM out) and on the turn plan (2.3 NM inside, 9 NM out, 7 NM before the turn point). Three passes at 8T
  (150°), each crossing the line 4 to 9 s after the landing, the delay growing with the distance to the line
  (medium-high). Filed as #443 for the turn plan.
- A SET 1 jump that lands past the bisector activates the next leg at once, on either plan (the closest leg).
- Left behind in the trainer: as before; no edits were made.

**2026-10-29** (two agent checks, near-reversal turns and the anticipation cutoff, #443 and #444; the KLN 89 trainer at
119 kt, SET 4 on, single SET 1 jumps onto the inbound leg and take-home flying; raw data and reports in
[kln89-trainer-data/2026-10-29/near-reversal](kln89-trainer-data/2026-10-29/near-reversal/README.md))
- Turn angle here means the course leaving the waypoint minus the course arriving at it. Up to 175.00° the turn is
  anticipated as usual: lead turns at 171.2° (capped at half a 2.5 NM leg), 173.48° and 175.00° (the DTK switch at the
  60 s lead, the alert about 24.5 s before it). At 171° on the inside the waypoint is sequenced at the bisector crossing
  with no turn and no alert, as at 150° (#443), also after the short leg before the capped turn point.
- Above it there is no anticipation at all: at 175.26°, 175.52°, 176.1° and 180° no turn at the lead, no sequencing at
  the inside bisector (176.1° flown up to 0.72 NM inside, far past the line), the DTK on the inbound course, and the
  waypoint sequenced on reaching it (distance 0.0); the take-home then flew a teardrop. On course and with offsets alike
  (high). Filed as #444.
- The cutoff lies between 175.00° and 175.26°, which fits a round 175° compared with "above"; the trainer's whole-degree
  DTKs (304 -> 119 on both sides) cannot tell a finer comparison (medium for the exact form).
- The fly-over's alert started 36 to 39 s before the waypoint (1.2 NM) although turn anticipation was on: the alert
  without turn anticipation, not the 15 s of a waypoint without a turn. It ended about 1 s after the sequencing, and the
  new leg had no alert of its own (four passes).
- Left behind in the trainer: SET 4 off, GS 120, flying 8S to 8R; FPL 0 8Z 8Y 8X 8V 8U 8T 8S 8R, checked row by row. The
  temporary user waypoints 8N of each check were deleted again; no existing user waypoint or numbered flight plan was
  changed.

**2026-11-01** (the waypoint type question of 4-2..4-3, #77)
- The 89's demo database has one STAR (TRUDO1 at KMKE) and no SIDs. None of the 21 entries tried raised the 89's
  equivalent of the waypoint type question: the STAR's fixes appended to and inserted into flight plans, and VORs. The
  check cannot show the page, so the page and its answers follow the Pilot's Guide and the design of #77.
- The third-party AVsoftech KLN 90B trainer, which is unreliable, does not model the question either: SWR and the
  fixes of the KAPA procedures PIKES2 and DANDD1 entered into flight plans brought up no page.

**2026-11-25** (the ETA of the RAIM prediction, OTH 3 on the 89 and STA 5 on the 90B, #473; take-home flying, FPL 0
ending at GRB, GS 120 kt and later 60 kt, the screen recorded every 10 to 12 s)
- On entering the page the destination and the ETA show the current values: the ETA matched the FPL 0 UTC column, and
  a Direct To a waypoint outside FPL 0 made that waypoint the destination. At GS 0 both show dashes and no
  prediction starts. The prediction starts by itself on entering the page, without ENT.
- While the page is shown, the default ETA is refreshed in jumps. Flying away from the destination (the ETA growing
  about 2 minutes a minute), it went 17:23, 17:26, 17:29, 17:31, 17:34, 17:36, a jump about every 80 s. With a slow
  drift (about 0.4 minutes a minute) it kept 18:00 for five minutes and then jumped to 18:03, while NAV 3 moved on in
  steps of one minute and showed the same values. The data fit a refresh once the ETA is more than about 2 minutes off
  (medium for the exact threshold).
- An ETA entered by the pilot (19:00) was never overwritten while the page was shown: it held for 3.5 minutes while the
  current ETA drifted about 2 minutes a minute.
- A destination entered by the pilot gets the ETA direct from the present position (7.0 NM at 60 kt), and the cursor
  moves on to the ETA. That ETA was not refreshed while the page was shown, although the distance grew from about 7 to
  10 NM.
- Leaving the page and coming back shows the default destination and ETA again, after either entry.
- Not observable: take-home flying tracks no satellites, so the prediction never finished, and whether a refreshed ETA
  starts a new prediction could not be seen. Nor whether a dashed ETA fills in while the page is shown, since the
  groundspeed is set on another page.
- The third-party AVsoftech KLN 90B trainer, which is unreliable, showed a blank DEST and a fixed ETA on STA 5 that did
  not change over a page change, with its receiver still in INIT.
- Left behind in the trainer: OBS mode on course 193, a Direct To 91C, GS 60, GRB added as the last waypoint of FPL 0,
  its data column set to UTC.

**2026-11-25** (where APT 7 and APT 8 put a STAR or an approach when the airport is in FPL 0 twice, #480; the 89 had
the KUGN NDB 23 approach and the KMKE STAR TRUDO1 with runway 01L, the active waypoint set by a Direct To on an FPL 0
row, the aircraft not moving)
- A STAR or an approach goes in front of the last time the airport is in FPL 0, never the first: `KUGN BAE C29 KUGN`
  became `KUGN BAE C29`, the approach, `KUGN`; the STAR did the same on `KMKE BAE C29 KMKE` (high).
- It is the last occurrence of the airport, not the end of the plan: on `KUGN BAE KUGN C29` the approach went in front
  of the second KUGN, and C29 stayed last.
- The active leg makes no difference: active before both occurrences, on the first, or between them gave the last
  occurrence each time, which also rules out "the first occurrence after the active leg". With the active waypoint
  past both KMKE, the STAR still went in front of the last KMKE, behind the active waypoint, and the active waypoint
  stayed. An approach was not tried with the active leg past the airport.
- An airport that is not in FPL 0: the approach was appended at the end without the airport and without a question; the
  STAR asked to add the STAR and the airport, then appended both (one run each).
- SIDs cannot be checked: the demo database has none. The third-party AVsoftech KLN 90B trainer, which is unreliable,
  put the SID PIKES2 behind the first KAPA of `KAPA ALS DEN KAPA`, and the NDB 35R approach and the STAR DANDD1 in front
  of the last KAPA (the STAR behind the approach there, likely a fault of that trainer).
- Left behind: the 89 closed, its FPL 0 `KMKE BAE`, TRUDO1, `KMKE C29` with a Direct To C29 and the data column on
  distance; no user waypoints or settings changed. The AVsoftech trainer running and never started, its FPL 0 the test
  plan around KAPA (its own plan `ORD KMDW KCGX KFLD` was deleted).

**2026-11-25** (OBS mode for #495, #496 and #537, and the active waypoint when FPL 0 is cut down or replaced, #503; the
KLN 89 trainer in take-home mode at GS 0 near 45C, FPL 0 DLL OSH GRB and variants; every deviation compared with
spherical predictions for the OBS line through the active waypoint, the FPL 0 legs and a fresh direct course; the VM was
restarted by the maintainer between the two runs, not by the agent)
- NAV 1 in OBS mode shows only the arrow and the active waypoint, both after OBS on an FPL 0 leg (`DLL → OSH` became
  `→ OSH`) and after a Direct To in OBS mode (`→ MSN`, where Leg mode shows the Direct To symbol before the arrow).
  After OBS back to Leg on the TO side the line stays without a from waypoint and without the Direct To symbol
  (`→ GRB`, 3 times); only a real plan leg shows one (#495).
- D->, CLR, ENT in OBS mode changes nothing: the active waypoint, the OBS course and the deviation from the OBS line
  through that waypoint stay, with no message. Fly L 53.8 and Fly R 46.3 to GRB in FPL 0 (OBS 110 and 350, two fresh
  setups), Fly L 33.2 to MSN outside FPL 0, Fly L 20.2 on a plain plan leg without a Direct To; the nearest leg would
  have given Fly R 3.0, a fresh direct course 0.00 (high, #496).
- The same in Leg mode re-orients on the FPL 0 leg nearest the aircraft, not on the leg into the cancelled target; with
  FPL 0 empty it leaves no active waypoint.
- In OBS mode the active waypoint, the course and the deviation also stay when the waypoint is deleted from FPL 0, when
  FPL 0 is emptied, and when a numbered plan is activated, normal or inverted (medium-high, one run each).
- OBS with no active waypoint shows `No Act Wpt` for about 3 s and the mode field keeps `Leg`, but the key switches a
  hidden OBS mode: a following Direct To comes up in OBS mode, and the next press switches back without a message
  (medium-high).
- In that hidden OBS mode, as soon as FPL 0 has a leg (a second waypoint inserted, or a numbered plan activated), the
  TO waypoint of the leg nearest the aircraft becomes active, in OBS mode, with the course set to the leg's course at
  that waypoint and the cursor on it, so the deviation is the leg's: Fly R 3.2 on DLL-OSH twice, and Fly L 3.2 to DLL
  on the inverted plan, where the first leg would have made OSH active. The old course is dropped (high, three runs,
  #537).
- Leg mode on a plain plan leg: deleting FPL 0 waypoints until only the active TO waypoint is left drops the active
  waypoint at the deletion that leaves no leg (dashes, NAV flag, no message, nothing re-oriented); it does not matter
  whether the plan holds a waypoint twice (KMKE BAE KMKE C29 and DLL OSH GRB, twice each). As soon as FPL 0 has a leg
  again, that leg becomes active by itself as a plain plan leg.
- A Direct To is never dropped that way: with the target last, not last, or outside FPL 0, cutting FPL 0 down to one
  waypoint or emptying it kept the Direct To (one run each, medium-high).
- `Use?` in Leg mode during a Direct To drops the Direct To and activates the leg of the new FPL 0 nearest the aircraft,
  with the target in the new plan or not (three runs, #503). In OBS mode the same activation keeps the active waypoint
  (above).
- The third-party AVsoftech KLN 90B trainer, which is unreliable, models the OBS/LEG switch: with it on OBS at power-on
  the self test showed `OBS IN 300°`, and the unit came up in OBS mode (`ENR 300`) on its saved active waypoint, NAV 1
  `→ALS` without a from waypoint, with `OBS WPT > 200NM`.
- Left behind: the 89 running in Leg mode, FPL 0 OSH GRB with GRB active, FPL 1 DLL OSH GRB and FPL 2 KMKE BAE KMKE C29
  (both new; the FPL 0 it came up with, KMKE BAE KMKE C29 with a Direct To C29, was replaced), SET 1 unchanged, no user
  waypoints. The AVsoftech trainer closed, its switch back on LEG, its FPL 0 unchanged.

**2026-11-26** (Ref, Rad and Dis of a user waypoint against its stored position, #490; an agent check of about an hour
on USR 1 and USR 2, the 89's pages of the user waypoint's position and of its reference, with the aircraft standing near
GRB; test waypoints ZQA and ZQB made with `User Pos R/D?`, ZQC with `User Pos L/L?`)
- A user waypoint stores only its position. USR 2 shows the nearest VOR with its radial and distance whenever it is
  shown again, even after only USR 1 and back with the inner knob; a Ref, Rad and Dis entered there last only while the
  page stays on screen (high: two R/D creations, two Rad/Dis edits, two Ref changes).
- R/D creation: Ref starts blank, not with the nearest VOR. After Ref, Rad and Dis the cursor turns off and the unit
  shows USR 2 with the entered values (`BAE 345.0° 50.0nm`); back from USR 1 it showed `OSH 170.6° 3.8nm`, the nearest.
  The entered values stayed for 31 s while USR 2 was shown, so the VOR is not picked again while the page is up. An L/L
  creation ends on USR 1 instead, and its USR 2 shows the nearest VOR.
- A latitude or longitude changed on USR 1 shows on USR 2 at once, from the nearest VOR: `GRB 256.7° 15.4nm` after a
  latitude change (GRB was neither the creation Ref nor the Ref shown before), `MTW 291.2° 7.0nm` after a longitude
  change (it was OSH). Never the old Ref with new numbers, never stale numbers (three times).
- USR 2 of a stored waypoint can be edited. A new Rad moves the waypoint along it at the shown distance and the cursor
  goes to Dis; a new Dis moves it along the shown radial and the cursor stays on Dis. A new Ref keeps the position and
  recomputes Rad and Dis from it, the cursor going to Rad (twice); while the Ref is typed, Rad and Dis keep the old
  numbers. The Ref field takes any waypoint type (the autofill passed intersections).
- CLR on Ref, Rad or Dis without an open entry does nothing: no dashes, no message, and the position stays (Ref twice,
  Rad and Dis once each). During an open entry CLR brings the old value back (Ref and Dis once each). ENT on the closed
  Ref, Rad or Dis field afterwards did nothing either.
- Ref is blank only on the R/D creation page. There a Rad and a Dis were each taken with ENT but created no waypoint
  (no message seen, medium: a message was already pending), and a Ref entered afterwards blanked them again.
- INT 2 of a database intersection showed a VOR that may be the nearest one (inconclusive: the demo database lacks the
  defining VORs). A Ref typed there shows Rad and Dis from it, with the cursor staying on Ref (Rad and Dis cannot be
  edited); on return the page shows its VOR again.
- Left behind: the 89 running on OTH 4, the knob pushed in (it had been left pulled out), FPL 0 unchanged with GRB
  active, the earlier message still pending; ZQA, ZQB and ZQC deleted.

**2026-11-26** (a second agent check after the review of the #490 fix: the order of Ref, Rad and Dis on the R/D creation
page, against the #488 fix; a DME arc; the approval page of a user waypoint. The only message pending was the lasting
`Inside SUA`, read before and after, so no step raised a message)
- On the R/D creation page the approval of a Ref (ENT on it, ENT on its waypoint page) blanks Rad and Dis and puts the
  cursor on Rad, whatever was entered before. Rad and Dis never blank each other. The waypoint is created by the ENT
  that fills the last of the three, in any order; the cursor then turns off and USR 2 shows the entered values. Seen
  for Rad, Dis, Ref (three times over both checks: after the Ref, Rad and Dis had to be entered again, which then
  created the waypoint), for Rad, Ref, Dis (the Dis after the Ref was kept, and the Rad entered again created it), for
  Dis, Ref, Rad, and for Ref, Rad, a second Ref (which blanked Rad); Ref, Rad, Dis created the waypoint every time
  (high). This contradicts the #488 fix, where a Ref entered last creates the waypoint.
- The demo database's VOR/D 12 at KAUW has a DME arc from D104U to CF12, a single leg with no arc waypoints of its own.
  On ACT 2 its terminal fixes showed AUW with the arc radial and the DME distance (`AUW 104.0° 21.0nm` at D104U), and
  the database intersection D271G on INT 2 `AUW 271.0° 7.0nm`. AUW is also the nearest VOR at every one of these fixes
  (STE is about 21.6 NM from D104U by hand), so the check cannot tell the arc VOR from the nearest VOR (inconclusive).
  The FPL 0 distance over the arc leg was about the chord, not the arc (inferred).
- The approval page of a user waypoint made by R/D (Ref BAE), reached by typing its ident on D->, is USR 1 with the
  flashing ident; the inner knob turns to USR 2 during the approval, which showed the nearest VOR (`OSH 167.3° 8.7nm`),
  not BAE. After a latitude change the approval showed the new position and the new nearest VOR (twice,
  medium-high). D-> from the waypoint's own USR 2 page right after the creation made the Direct To at once, without
  an approval page.
- Left behind: the 89 running on OTH 4, knob pushed in, FPL 0 OSH GRB in Leg mode with GRB active, no approach, no
  Direct To; test waypoints ZA to ZE deleted.

**2026-11-26** (a third agent check: whether the pilot can edit a DME arc intercept waypoint, #510, and the CTR pages
of the third-party AVsoftech KLN 90B trainer, #541. The demo database's VOR/D 12 at KAUW, IAFs D104U, D271U and HENNI;
the aircraft placed with SET 1 north-east of AUW)
- The D104U arc runs counterclockwise over north from radial 104 to CF12 (NAV 1 desired track 298° at radial 028). From
  about AUW 028° 34 NM, choosing D104U put the intercept `D029Ui` on the present radial as the first approach waypoint
  (6-16), and the load activated the arc leg D029Ui to CF12.
- The intercept is an approach terminal waypoint, not a user waypoint. The user waypoint list held nothing starting
  with D, and typing `D` on USR went to the creation page. INT found neither `D029U` nor `D104U` (dashes, ENT did
  nothing). D-> from its FPL 0 row offers it as `D029Ui` (high).
- ACT 1 (`3 D029Ui T`, its position, bearing and distance) and ACT 2 (`Ref AUW`, `Rad 29.2°`, `Dis 21.0nm`) show it,
  but no position field takes the cursor. On ACT 1 only `Leg` and the To/Fr bearing do; on ACT 2 only `Leg` (three
  times, also with it active, high). On its FPL 0 row the inner knob gives `Invald Add`.
- The only change is the move of 6-17. CLR on the row shows `MOVE?`; ENT recomputes from the ground track and renames
  the waypoint after the new radial (`D029Ui` became `D036Ui`, ACT 2 `AUW 36.2° 21.0nm`). An outbound track gave
  `No Intcpt` and kept it. At 0 kt, CLR showed `No Intcpt` at once without `MOVE?` (twice; the reason is inferred). A
  second CLR cancels `MOVE?`.
- The arc start from the database behaves the same. Through IAF D271U from outside that arc, the waypoint was `D271Ui`
  (ACT 2 `AUW 271.0° 21.0nm`), read-only on ACT 1 and ACT 2, with `MOVE?` on CLR.
- The third-party AVsoftech KLN 90B trainer, which is unreliable, has CTR 1 and CTR 2. Its two center waypoints for
  KAPA ALS DEN KAPA lay far off the route. After one was moved on its SUP page (Dis 57.7 to 30.0), CTR 2 kept all of
  its old values: VOR, radial, distance, latitude and longitude (low). Any change to FPL 0 reset CTR 2 to the compute
  prompt.
- Left behind: the 89 closed, FPL 0 OSH GRB with GRB active, no approach, SET 1 back at N43°50.82' W89°07.14' at 0 kt
  (heading 67°), knob pushed in. The AVsoftech trainer closed, its FPL 0 KAPA ALS DEN KAPA (the leg to ALS active, no
  Direct To); its center waypoints ANW00 and PHP01 may remain as SUP waypoints.

**2026-11-26** (a check by the maintainer: what the pages show once the waypoint they hold is deleted, #487, #543)
- CAL 8, the 89's sunrise/sunset page, held a user waypoint that was then deleted on OTH. The waypoint field became
  empty, the date stayed, and both SUNRISE and SUNSET showed `Never` (screenshot). Taken as the 90B's CAL 7 behavior
  for a page without a time (#543).
- USR: with user waypoint `1` shown on USR, it was deleted on OTH 4; back on USR the page showed `0`. The same with `2`
  deleted: `0` again, although `1` was still there. The page goes to its empty state, not to a neighbor (#487).
- CAL 8 waypoint over a power-on: the first view showed the destination. After the destination was changed in FPL 0,
  CAL 8 showed the new one. A waypoint entered on CAL 8 was kept when the destination changed again. A USR waypoint
  entered there, then deleted, left the field empty, also after a new destination was set. A restart of the unit
  forgot the entry, and CAL 8 showed the destination again (#487). Pilot's Guide 5-15 names only the first view.

**2026-11-27** (the ACT page over a sequence for #491, the D-> copy for #493, OBS to Leg off the plan for #497 and the
deleted Direct To target for #544; the KLN 89 trainer at 150 kt, the aircraft placed with SET 1, FPL 0 MSN BAE FAH GRB
and, for the copies, MSN BAE FAH GRB BAE)
- The ACT page left on screen does not follow a sequence: it keeps the waypoint it shows with its plan number, and only
  the arrow goes (2 runs). A page scanned to another waypoint stays there over a sequence (2 runs). Selecting the ACT
  pages again shows the new active waypoint. Every completed D-> ended on NAV 1, so the 89 cannot show an ACT page over a
  Direct To; this is not used for the 90B (#491, not a bug).
- D-> to a waypoint twice in FPL 0: the plain D->, ENT on the active waypoint keeps the active copy, the second as well as
  the first (4 runs; with the second copy active it went FROM and did not sequence back into the plan). A D-> from an ACT
  page activates the copy with the number that page shows, also when the other copy is active (4 runs). The default at
  the MAP could not be tested (#493).
- OBS to Leg on the FROM side after a Direct To outside FPL 0 (BJB beside the leg BAE - FAH) made the FPL 0 leg nearest
  the aircraft active, with its DTK, TO and the deviation kept, no Direct To symbol (3 runs). In one run a Direct To
  GRB before the Direct To BJB was not restored. With FPL 0 empty no waypoint was active afterwards (3 runs). On the TO
  side the waypoint outside the plan stays, without the Direct To symbol (2 runs) (#497).
- Deleting the Direct To target from FPL 0 in Leg mode: where it was the only copy, the Direct To went on outside the plan,
  with the FPL 0 distances dashed and the DTK unchanged, near the plan, far from it and on the FROM side (4 runs). Where
  another copy remained, earlier or later in the plan, the Direct To moved to that copy with the DTK unchanged and the
  arrow on it, wherever the aircraft was (4 runs). With the aircraft already past the remaining copy, the leg after it
  became active (1 run) (#544).
- A SET 1 initialization during a Direct To made the leg after the target active. SET 1 moves the trainer's simulated
  aircraft, which acts like a relaunch; the 90B's SET 1 does not move the aircraft, so this is not used.
- Left behind: the 89 running on NAV 1 in Leg mode, FPL 0 MSN BAE FAH GRB with the leg FAH - GRB active, the new plans
  FPL 3 MSN BAE FAH GRB and FPL 4 MSN BAE FAH GRB BAE; the old FPL 0 was overwritten; no user waypoints.

**2026-11-27** (agent checks for #516, #514, #517 and #501, VNAV; the KLN 89 trainer; the VM was not started,
stopped or reset)
- VNAV to a waypoint the unit does not sequence, offset 0 (high): in OBS mode after a Direct To, and in Leg mode with
  the last waypoint of FPL 0, VNAV stayed active after the waypoint and the advisory altitude rose again with the
  distance past it (0.3 NM past 700 ft, 5.0 NM past 3700 ft, selected 500); NAV 1 showed FROM and the same value.
  With an offset of +2 NM the advisory kept descending after the waypoint and VNAV ended with the usual reset between
  1.7 and 2.2 NM past it, so a non-zero offset is measured along the track; why offset 0 is not is unknown (#516).
- The trainer's VNAV state follows the position and the stored path: after a jump back before the waypoint an active
  VNAV showed a countdown to the original start point again. VNAV survived a position jump, a Direct To and OBS.
- Navigation flags (#514) cannot be observed: the trainer simulates no satellites (OTH 1 state and OTH 2 dashed, the
  knob does nothing there) and never loses its position.
- The VNAV alert prompt (#517, medium): it appeared only at a recompute, at once, when the countdown was first found
  under about 90 s, also while ALT 2 was up. Without a recompute it never came; one per arming. MSG cleared the prompt
  without showing a message page, so its text could not be read.
- Required vertical speed for steep geometry (#501): no limit by angle (10, 15, 30 and 39 degrees showed their
  values truncated to 100 fpm, and the cursor on the field started VNAV at 30 degrees); above about 9900 fpm the field
  showed dashes, the cursor on it gave +0000 that the knob could not change, and VNAV did not start.
- The maintainer then checked the trainer's VNAV himself and found it broken (it recomputes only when an ALT 2 value is
  turned; resetting its user data did not help). Outcome: #516 kept as not planned, since its behavior is plausible;
  #517 decided on the guides and the maintainer's reading, not on the trainer; #501 fixed (dashes, no start).

**2026-11-27** (agent check for #517 on the third-party AVsoftech KLN 90B trainer, which is unreliable; the VM was not
started, stopped or reset)
- The VNAV alert cannot be observed there: an angle entered on NAV 4 gave VNV ARMED and stayed so through the 90 s
  point and past the start point (level at 19000 ft, 200 kt, 6.1 degrees to an airport 18 NM ahead); the computed angle
  read -0.1 degrees where about 3 was due, and moving the cursor onto it started VNAV at once. No countdown and no VNV
  ALERT appeared. No evidence for #517.

**2026-11-28** (agent check for #509 and #511, CLR and inserts on the rows of a DME arc in FPL 0; the KLN 89 trainer,
then the third-party AVsoftech KLN 90B trainer, which is unreliable; the VM was not started, stopped or reset)
- The 89 demo database has no SID, and its only STAR (TRUDO1 at KMKE) has no arc, so CLR on the arc rows of a SID or STAR
  could not be observed on the 89.
- Approach arc, KAUW VOR/D 12 via D104U, 0 kt: CLR on the entry showed No Intcpt and kept it (the moving case, MOVE ?,
  is the 2026-11-26 record). CLR on the end fix CF12 showed Invald Del, as on the next approach waypoint HENNI, so it is
  the rule of every approach row and not one of the arc. The inner knob on CF12 showed Invald Add and opened no insert.
  CLR on a STAR row (CAPPY) asked Del CAPPY ? as usual.
- AVsoftech, KYKM WENAS5 with the transition ELN (also GROMO2 to BRYAN): the arc starts at the named fix and the computed
  fix is its end, the reverse of the 90B's naming. The entry and the end fix were each deleted on their own after a plain
  DEL question, and a waypoint could be inserted between them. That trainer draws even an intact arc as a straight
  chord, so it shows nothing about what happens to the arc; weighted low.
- Outcome: no reliable evidence either way. The maintainer ruled that the arc entry and its end fix stay together: the
  entry of any arc asks MOVE ? (#509), deleting the end fix deletes the entry with it, and nothing is inserted between
  them (#511).

**2026-11-28** (an agent check: terminal waypoints as a category, #542; the KLN 89 trainer, then the third-party
AVsoftech KLN 90B trainer, which is unreliable; the VM was not started, stopped or reset)
- KAUW VOR/D 12 via D104U gives FPL 0 `D028Ui`, `CF12`, `HENNIf`, `MA12m`, `AUWh`. The fixes that exist only inside a
  procedure (CF12, MA12, D271U, D104U and the computed intercept D028U) are found by no lookup: INT shows dashes, a typed
  D-> or FPL 1 entry opens the user waypoint creation page, the autofill never offers them, and NRST INT skips them
  (high; NRST INT was checked without the approach loaded and read only to rank 5). They exist only as rows of the approach, where ACT shows them with `T`.
- HENNI, the FAF and an IAF of the same approach, is an ordinary INT everywhere: found on INT, D-> and FPL 1, listed by
  NRST INT, shown with `I` on ACT even as an approach row, and found with or without the approach loaded (high).
- A user waypoint named CF12 could be created, and it lived beside the terminal CF12 with no duplicate-ident page; a typed
  `CF12` then went to the user waypoint. The terminal fix takes no part in the ident lookup, not even as a duplicate
  (high).
- On ACT, CF12, MA12 and also HENNI take only `Leg` and the To/Fr bearing on ACT 1 and only `Leg` on ACT 2: the fields
  cannot tell a terminal fix, an INT and the intercept apart, only the letter does (high).
- The power cycle is inconclusive: a relaunch drops every approach, also one with no intercept (HENNI), so it says nothing
  about whether an intercept survives a short interruption. User waypoints and FPL 1 survived it.
- AVsoftech (all low): a center waypoint is listed on OTH 3 as `S` and its ACT fields take the cursor, while the 89 makes
  no ACT position editable. It shows a named IAF (DOCKY) as `T`, where the 89 shows HENNI as `I`; the FF28 of the KAPA
  RNAV 28 was not reachable through INT, which finds another FF28. No approach with a DME arc was known there.
- Left behind: the 89 closed, FPL 0 `OSH GRB` active, no approach, FPL 1 empty, no user waypoints; its next launch may
  restore KMKE instead (not checked). AVsoftech closed, its center waypoints ANW00 and PHP00 remain on OTH 3.

**2026-11-28** (an agent check: SID/STAR fixes and ident lookup; the KLN 89 trainer, then AVsoftech, which is
unreliable; the VM was not started, stopped or reset)
- The 89 holds one STAR, TRUDO1 at KMKE, and no SID. All five fixes (TRUDO, VEENA, MATRU, BUKKI, CAPPY) are ordinary INTs:
  INT, the autofill and a typed D-> find them, FPL 1 takes BUKKI as an INT, and ACT shows every row with `I` (high).
- No type question appeared when BUKKI was typed into FPL 1 (21 entries on 2026-11-01 gave none either), but with no
  fly-over SID/STAR waypoint in the database the 90B's page of 4-2 to 4-3 cannot be raised there (high for "not seen").
- Neither trainer has a SID or STAR fix that exists only in the procedure, so whether the real unit finds such a fix by its
  ident is open. Approach fixes (CF12, MA12) are not findable, but 4-2 to 4-3 describes typing a SID/STAR waypoint by
  ident (inferred). AVsoftech previews at KAPA (DEN83, DEN50 are INTs there) gave no answer either (low).
- Left behind: the 89 closed with FPL 0 `OSH GRB`, the STAR and the added KMKE deleted, FPL 1 empty. AVsoftech closed, only
  previews, its FPL 0 unchanged.

**2026-11-28** (an agent check: named terminal fixes and locators; the KLN 89 trainer; the VM was not started,
stopped or reset)
- In 11 approach loads at 7 airports no all-letter fix shows `T`. The named fixes that today's navdata lists only as
  terminal waypoints (PEENA, PRIMO, GRATE, WAUKE, POBER, HAMTN) show `I` on ACT, except POBER, which is a locator NDB row
  with no letter. INT and D-> lookups were done only for PEENA, PRIMO, WAUKE and POBER (found each time), and HAMTN was
  seen only in NRST INT (high). The hidden points all have coded idents (CF12, MA36, MA03, FF05, RW05, RW27, RW01L, D104U,
  D271U, D159G), but a digit alone does not hide a fix: D104G and D271G are INTs (`D104Gi I`, INT finds D104G) while D159G
  is not found (high). The rule is the database category; for this data it acts like "terminal and coded ident", and a
  rule for all-letter fixes cannot be tested here.
- A locator is an NDB and an INT under its fix name: KOSH `OS` (POBER) and KMKE `MK` (CAPPY) have an NDB page under the
  two-letter ident and an INT page under the name at the same position; INT `OS` finds nothing (medium). In an approach the row is
  the NDB without a letter, and NRST NDB and NRST INT each list it once (high).
- The arc entry takes the letter of the IAF it replaces: KAUW VOR-A via the INT D271G gave `D159Gi I` in two loads, while
  VOR/D 12 via the terminal D104U gave `D028Ui T`. The `I` intercept is not findable either (observed: dashes for D159G). The letter inheritance
  itself is an inference from one case of each kind.
- Replacing an approach made an approach row active in two cases (KOSH NDB 36, KMSN VOR 31) instead of keeping GRB; not
  followed up.
- Left behind: the 89 closed with FPL 0 `OSH GRB`, GRB active, no approach, FPL 1 empty, no test waypoints; the trainer had
  been found running although it was reported closed.

**2026-11-28 — D/T and TRI (#506, #523, #525, #526, #528, #547)** (an agent check: the AVsoftech KLN 90B trainer, which
is unreliable by standing ruling, and the KLN 89 trainer; they never ran together; the VM was already running and was not
started, stopped or reset; no screenshots are kept in the repo)
- **COMPUTING while the airspace search runs** (AVsoftech, high for what was seen, trainer unreliable): the header stays,
  line 2 shows the ESA as five dashes, line 3 shows `COMPUTING` with one leading space. On TRI 2 the lines below are blank.
  On TRI 4 the word is drawn over the old list without clearing it (the old lines 4-6 stay). Durations differ per page:
  TRI 2 about 5 s, TRI 4 about 15 s (BAJ-KLAX), TRI 6 about 4-5 s. On TRI 6 the ESA is not dashed during the search: a
  number shows. It appears again on every waypoint or flight plan number change, but not when the page is re-entered with
  the knob and not while flying. After the search TRI 4 and TRI 6 showed header and ESA only, and the list appeared after
  leaving and re-entering the page.
- **Layout from page 2 on** (AVsoftech, TRI 2 and TRI 4, high): page 1 holds the header, the ESA line and two areas; every
  later page holds three areas over all six lines, with no header and no ESA. A short last page leaves the bottom lines
  blank (TRI 4 ended with one area and four blank lines). CRSR does nothing on page 2 and later (checked on TRI 2) and works
  on page 1, where it lands on the waypoint. TRI 6 never had more than one page, so its multi-page layout is unchecked.
- **Turning back** (AVsoftech, TRI 2 and TRI 4, high): turning the inner knob counterclockwise from the next page lands on
  the last page of a multi-page page, then walks back through the pages. TRI 0 to TRI 6 could not tell first from last.
- **TRI 1 while flying** (AVsoftech TRI 1, KLN 89 CAL 1 with From set to present position, high): distance, ETE and the fuel
  figures update live while the page is shown, about once a second. A hand-entered groundspeed stays, and ETE follows the
  new distance at that speed; that it stays after leaving and re-entering the page was seen on AVsoftech only (the KLN 89
  CAL 1 kept it while flying, on the page). On AVsoftech it needs no ENT; on the 89 the groundspeed is a manual field
  with no TAS or wind input.
- **TRI 2 does not refresh** (AVsoftech, high within the run): in 2.3 min of flight (about 6 NM) the ESA and the list never
  changed and COMPUTING never appeared. A refresh on a longer interval or a distance threshold is not excluded.
- **Class B/C once** (AVsoftech, medium): each Class B and Class C area was listed once per list (Chicago B on TRI 2 and
  TRI 6, New York B, Los Angeles B, Cincinnati C, Ontario C, Chicago C). This suggests one area per class, but the trainer's
  database files were not inspected, and a route crossing one Class B through several sectors with both ends outside was
  not checked.
- **D/T 1, 2 and 3 beside FPL 0** (AVsoftech, high): in the normal case the from-waypoint row is blank and the later rows
  show values (ETE and CDT dashed only because the groundspeed was 0). After a Direct To to a waypoint that is not in the
  plan, all three pages are blank in every row, with only the headers left: blank, not dashes. After a Direct To to a
  waypoint in the plan the values return for the active and the later rows, and the rows before the active one stay blank.
  On the KLN 89, the FPL 0 data column shows dashes in the same off-plan case (`----`, `--:--`, `----`, `---°`), not blank;
  into-the-plan Direct To brought the values back there too. The two trainers disagree, and the 89 uses another page layout.
- **Before NAV is ready**: not producible on either trainer. AVsoftech showed values within seconds of power-on and about
  1 s after a reset; the 89 simulates no satellites and showed values at once.
- **The maintainer's three AVsoftech screenshots** (described in words): (1) TRI 4, KJFK-KLAX: the rows `KJFK -KLAX`,
  `ESA -----FT` and ` COMPUTING`, the rest blank, status line CRSR. (2) TRI+2 page 2: `JUNIPER B`, `MOA`, `HART B`, `MOA`,
  `HART A`, `MOA` over all six rows, status line TRI+2. (3) D/T 3 beside FPL 0 (`KAPA ALS DEN KAPA`) after a Direct To to a
  waypoint not in the plan: only the header `DIS DTK`, every row blank.

**2026-11-29 — NAV 4 angle sign (#515)** (the maintainer's check in the third-party AVsoftech KLN 90B trainer, which is
unreliable; the KLN 89 trainer has no angle field, its VNAV is a vertical speed)
- **The sign of an entered angle** follows from the altitude difference: `+` for a climb (SEL above IND) and `-` for a
  descent, whatever the field showed before.
- **0.0**: an angle that rounds to 0.0 always shows `+0.0`.
- **Crossing SEL**: with the start of the path still far away, so that VNAV never became active, an aircraft that crossed
  SEL kept the programmed angle and its sign, although they no longer matched the altitudes.
- The Pilot's Guide shows CAL 4 with a blank sign for a positive angle (5-12, figures 5-39 and 5-40) and has no NAV 4
  figure with a positive angle, so the simulation shows `+` on NAV 4 only.

**2026-11-29 — APT 8 approach without its airport in FPL 0 (#536)** (an agent check: what APT 8 does with an approach to an airport that is not in FPL 0, #536; the KLN 89 trainer with the
demo approaches KUGN NDB 23, KMKE NDB 01L and KMDZ NDB 33 and the KMKE STAR TRUDO1 with runway 01L, the aircraft not
moving and about 5300 NM from the plan, an active leg set by a Direct To on an FPL 0 row; the 90B guide covers only
the case in 6-4 step 7 and figure 6-7, and the 89 guide (5-5..5-7) is silent)
- The 89 never adds the approach's airport and never asks about it. APT 8 shows the approach's waypoints with
  `ADD TO FPL 0?`, and ENT appends the approach after the last FPL 0 waypoint with no further question: `KMKE BAE C29`
  plus KUGN NDB 23 became `KMKE BAE C29`, header `NDB 23 KUGN`, `UGi UGf RW23m *NO WPT SEQ UGh`, and nothing after;
  `KMKE BAE C29 KUGN` plus KMDZ NDB 33 did the same at the end without KMDZ. This repeats the #480 observation with
  two more plans and two airports (high, 3 runs in all).
- An empty FPL 0 takes an approach the same way: only the header and the approach rows, no airport, no question, and
  the leg to the approach's second waypoint became active at once (high for the airport, 1 run).
- Replacing an approach to an airport in the plan with one to an airport not in the plan asks only
  `Replace Existing Approach APPROVE?`. After ENT the old approach is gone, its airport stays in the plan, the new
  approach goes to the end, and its airport is not added: `KMKE BAE C29 KUGN` with KUGN NDB 23 in front of KUGN became
  `KMKE BAE C29 KUGN`, header `NDB 33 KMDZ`, the KMDZ approach, and no KMDZ. The same with the KMKE approach in front of
  the first-row KMKE (high, 2 runs).
- With the airport only as the first waypoint the approach goes in front of it at the start, before the active leg:
  `KMKE BAE C29 KUGN` plus KMKE NDB 01L became header, `MKi MKf RW01Lm *NO WPT SEQ BAEh`, `KMKE BAE C29 KUGN`, with
  BAE still active and no question. Seen without anything else loaded, after a replace of the KUGN approach, and with
  the STAR loaded, so "in front of the last occurrence" holds for a single occurrence at the start too (high, 3 runs).
- The airport counts, not the STAR: with `KMKE BAE C29 KUGN` and TRUDO1 at the end (STAR for KMKE, no KMKE after it),
  the KMKE approach went in front of the first-row KMKE, ahead of the STAR, which stayed at the end (medium, 1 run).
- STAR without its airport: loading TRUDO1 into `BAE C29 KUGN` asked `Add STAR And Airport to Fpl 0 APPROVE?` and
  appended the STAR and KMKE (as in #480). The unit then let the airport row be deleted with the STAR kept (`Del KMKE ?`,
  ENT). Loading KMKE NDB 01L then appended the approach after the STAR with no question and without KMKE:
  `BAE C29 KUGN`, `TRUDO1-STAR` 4-8, header `NDB 01L KMKE` 9-12, nothing after (medium, 1 run).
- A full plan: with 20 en route waypoints (the next insert showed `Fpl Is Full` in the status column), KMDZ NDB 33
  loaded with no question and no make-room prompt as rows 21-24, without KMDZ and without dropping waypoint 1
  (medium, 1 run). The 89's 20-waypoint limit counts only the en route waypoints, so the approach never needs a free
  en route row.
- Outside the list: after an approach the 89 offers an empty en route row (`8:`) and accepted a waypoint there, which
  then followed the approach as `8:BAE` (deleted again). The STAR waypoints are numbered with a dot (`4.TRUDO`), the
  approach waypoints with a space, the en route waypoints with a colon. Deleting the approach of an otherwise empty
  FPL 0 left its waypoint UGf as the active waypoint (1 run each).
- The third-party AVsoftech KLN 90B trainer, which is unreliable, behaves as the 90B guide says (6-4 step 7, figure
  6-7), one run each: with `KAPA ... KLAX GCN00 ALS` (no KCOS) the KCOS GPS 17L approach asked
  `PRESS ENT TO ADD KCOS AND APPR TO FPL 0 APPROVE?` and appended the approach followed by `KCOS`; then the KPAE GPS
  16R approach (KPAE not in the plan) asked only `PRESS ENT TO REPLACE EXISTING APPROACH APPROVE?` and gave
  `... ALS KCOS`, the KPAE approach, `KPAE`: the old approach gone, KCOS kept as an en route waypoint, KPAE added
  after the new approach.
- The maintainer ruled that the 90B keeps adding the airport as its guide describes; the 89 is a different unit here.
- Left behind: the 89 closed; its FPL 0 was the 20 en route waypoints `BAE C29 KUGN` followed by alternating
  BAE/C29 and one ADAME (a stray insert), plus KMDZ NDB 33 (the relaunch may restore something else); no user waypoints
  or settings changed. The AVsoftech trainer closed (VM back at 1920x1200); it saves FPL 0 on exit, so its FPL 0 is now
  `KAPA ANW01 ALS DEN PHP01 KAPA PHP02 OAB00 BCE00 KLAX GCN00 ALS KCOS`, the KPAE GPS 16R approach and `KPAE` (before:
  the same plan without KCOS, the approach and KPAE). The Kln90b Explorer window was left restored at a small size.

**2026-11-29 — USE? with a plan leg active (#538)** (an agent check: which leg `Use?` activates in Leg mode with a plan
leg active and no Direct To; the KLN 89 trainer in take-home mode, OSHKOSH DEMO database; the VM was not started by the
agent; the AVsoftech trainer was not used)
- Answer: the leg of the new FPL 0 nearest the aircraft, every time. A numbered plan with exactly the same waypoints as
  FPL 0 did not keep the active leg, whether it was made with `Copy FPL 0?` or entered by hand (high, 3 runs: copied
  twice, by hand once; NAV 1 and FPL 0 read before and after each). No message and no status line text appeared; the
  page went to FPL 0, and the take-home aircraft turned onto the new leg at once.
- Setup: the 89 re-orients onto the nearest leg after almost every change, so the active leg was made to differ from
  the nearest one by flying past the last waypoint, where the unit does not sequence and keeps the last leg active with
  the FROM flag. FPL 0 = GRB KMSN BAE OSH; GRB-KMSN crosses the extension of BAE-OSH about 5.5 NM north of OSH. A SET 1
  jump to 14 NM before OSH on BAE-OSH at GS 150, track 351; at about 5 NM past OSH NAV 1 still showed `BAE → OSH` with
  the FROM flag, while GRB-KMSN was within about 0.5 NM. `Use?` on FPL 3 (copied) or FPL 2 (by hand), each
  GRB KMSN BAE OSH, gave `GRB → KMSN` in all three runs.
- Caveat: the stale active leg was a last leg flown past, not one in the middle of the plan; no other way to hold a stale
  leg was found on the 89. Not checked: `Use? Inverted?`, and a plan with other waypoints that contains the active
  waypoint.
- Also seen while setting up (1 run each): appending a waypoint to FPL 0 re-oriented the active leg to the nearest leg
  (FPL 0 BAE OSH GRB, BAE-OSH active, the aircraft near KMSN: adding KMSN as waypoint 4 made GRB-KMSN active at once);
  canceling a Direct To (DTO, CLR, ENT) ended on the nearest leg; in OBS mode a SET 1 jump kept the active waypoint,
  and going back to Leg mode re-oriented to the nearest leg. `Use?` of a plan without the active leg also took the
  nearest leg.
- At the start `*User Data Lost` was on the MSG page: the trainer's user data had been reset (numbered plans empty,
  SET 1 at N0° E0°).
- Left behind: the 89 running, NAV 1, Leg mode, knob pushed; FPL 0 GRB KMSN BAE OSH with GRB-KMSN active; FPL 1 BAE OSH
  GRB and FPL 2 GRB KMSN BAE OSH (by hand), FPL 3 GRB KMSN BAE OSH (copied), the others empty; SET 1 about
  N44°03.55' W88°35.85', GS 0, HDG 219. A lost click once started a user waypoint `AILAL`, backed out with CLR at
  `User Pos L/L?`; the USR pages were not checked.

**2026-11-29 — ACT page fields per waypoint type (#546)** (an agent check: which fields take the cursor on the ACT
pages compared with each waypoint's own pages; the KLN 89 trainer at 0 kt near OSH, then the third-party AVsoftech
KLN 90B trainer, which is unreliable; the VM was not started, stopped or reset by the agent)
- On the 89 no field of the waypoint takes the cursor on ACT, for any type and state: an INT outside FPL 0 by Direct
  To (020BK), an INT in FPL 0 inactive and active (ADAME), a runway fix (RW36m `T`), a VOR (BAE), a locator NDB (MSi),
  airports (KMSN, KMKE) and a user waypoint by Direct To, in FPL 0 active and inactive (high). What remains is `Leg`,
  the To/Fr bearing where the page has one (CRSR then lands on it, and CLR toggles To and Fr), and the pilot's own
  data: remark lines (airport ACT 6, user waypoint ACT 3), the SID/STAR list on ACT 7 and the approach list on ACT 8.
- ACT 2 of an INT, a terminal fix or a user waypoint shows Ref, Rad and Dis, but only `Leg` takes the cursor (high, all
  waypoints checked). On INT 2 itself Ref takes the cursor: a typed VOR is approved on its VOR page and Rad and Dis are
  recomputed, the position unchanged (twice, also for the active waypoint); ACT 2 afterwards still showed its own VOR.
- From the ACT pages the pilot can still change the plan and the remarks: a remark was stored from KMSN ACT 6 (OTH 5
  then listed KMSN), the KMKE STAR was loaded from ACT 7 (with `Add STAR And Airport to Fpl 0`), and two approaches
  were loaded from ACT 8, one replacing the other (high).
- The waypoint's own pages keep their fields: APT 1 ident, name and city, APT 2 ident and bearing, VOR and NDB pages
  ident, name and bearing, never frequency, position or mag var; USR 1 ident, latitude, longitude and bearing; USR 2
  ident, Ref, Rad and Dis. A user waypoint can be moved on its own pages while it is the active Direct To target (Dis
  changed twice, the distance followed) and while it is in FPL 0 (latitude), with no refusal and no new message seen.
- The 89 offered no creation page for an unknown airport ident (dashes, ENT did nothing), so its only user waypoint
  type is USR (medium, inferred).
- AVsoftech (low): on ACT of an INT reached by Direct To, REF took the cursor and a VOR reference was accepted (an NDB
  gave `NO SUCH WPT`); on ACT of a VOR and an NDB, CRSR did not come on at all. The run ended when Windows reported a
  fatal exception while the ACT pages of an airport were being stepped, and again at the relaunch, so its airport and
  SUP ACT pages were not seen.
- Left behind: the 89 closed with FPL 0 GRB KMSN BAE ADAME OSH, the TRUDO1 STAR, the KMKE NDB 01L approach and KMKE,
  a Direct To KMSN active; the test user waypoint and the test remark deleted. AVsoftech terminated by Windows; the VM
  left at the Win98 desktop, possibly unstable.

**2026-11-29 — FPL 0 edits and the active leg (#551)** (an agent check of about two hours: which FPL 0 edits re-orient
the active leg; the KLN 89 trainer in take-home mode, OSHKOSH DEMO database, VOR waypoints whose trainer coordinates match
current navdata, GS 0 except four fly-pasts at 119 kt, SET 4 turn anticipation off; every leg distance computed to the
leg segment and confirmed by the unit's own Fly L/R to 0.1 NM; the VM was not started, stopped or reset by the agent; the
AVsoftech trainer was not used; raw readings in [kln89-trainer-data/2026-11-29/report-551.md](kln89-trainer-data/2026-11-29/report-551.md))
- Answer: in Leg mode with a plan leg active, every edit of FPL 0 (append, insert or delete, anywhere in the plan) makes
  the leg of the new FPL 0 nearest the aircraft active, with the TO or the FROM flag alike, in the same screen update as
  the edit, with no message or status text. Where the active leg is still the nearest, nothing changes.
- Append at the end, the new leg nearer: re-oriented onto it, with the TO flag (2 runs) and with the FROM flag after
  flying past the last waypoint (2 runs) (high). The new leg farther: no change (6 runs, high).
- Insert behind the active waypoint (right after it, or between two later waypoints) and delete behind it, the new or
  joining leg nearer: re-oriented (5 of 5, high). New legs farther: no change (1 run).
- Edit in front of the FROM waypoint that makes a nearer leg (a delete and an insert with the TO flag, an insert with the
  FROM flag): re-oriented (3 of 3, high). A front edit that made no nearer leg changed nothing (2 runs).
- The edit is the trigger: with a flown-past last leg active (FROM flag) and an existing, unedited leg nearer, an edit far
  from the aircraft (an insert at the start of the plan; an append whose leg tied the active one) made that existing leg
  active (2 of 2, high).
- A Direct To, to a waypoint of FPL 0 or outside it, was kept through an append through the aircraft and an insert
  behind the target (4 edits in 2 setups, high). In OBS mode the waypoint and course were kept through an append near
  the aircraft. OBS back to Leg: on the TO side `→ BAE` stayed without a FROM waypoint, although a leg 0.00 NM away
  existed, and that state was kept through two more edits, one of which made a nearer leg, as a Direct To is; on the FROM
  side the nearest leg became active (1 run per side). This repeats 2026-11-25 and 2026-11-27 (#497).
- How the earlier records read now: the "nothing changes" of 2026-10-27 (a7, an edit further down the plan) and of
  2026-10-28 (#440, an insert in front of the FROM) had the aircraft on the active leg, so the nearest leg was the active
  one. In 2026-10-28 3f the inserted waypoint became active because its leg 8T - 8Q was the nearest (about 1.5 NM from the
  aircraft, against about 26 NM for 8Q - 8S), not by a rule of its own. Deleting the FROM (3e) is the same rule.
- Not ruled out: a stale leg could only be held as a flown-past last leg with the FROM flag (every edit and every
  re-initialization re-orients, so a stale leg in the middle of the plan with the TO flag could not be set up). The
  distance is not to the infinite great circle (an appended leg 0.3 to 0.7 NM away beat an active leg whose extended line
  passed through the aircraft), but the end-point handling and ties are not pinned. Not tried: edits of a numbered plan,
  of a waypoint's coordinates, or of procedures in FPL 0.
- Side note, not investigated: in OBS mode the 89 showed the course and bearing about 7° lower than Leg mode's DTK and
  bearing for the same geometry, as if another magnetic variation applied; possibly a trainer quirk.
- Left behind: the 89 running, NAV 1, Leg mode, knob pushed; FPL 0 GRB OSH BAE OBK with BAE - OBK active; FPL 2 changed
  to BAE OSH, FPL 4 BUU MSN OSH BAE and FPL 5 GRB OSH new, FPL 1 and FPL 3 unchanged; no user waypoints created or
  deleted; SET 1 N43°01.63' W88°15.42', GS 0, HDG 172; SET 4 off.

**2026-11-29 — FPL 0 edits in the abeam window (#551)** (an agent check of about 70 minutes, after the maintainer
restarted the trainer: what an FPL 0 edit does between the active waypoint's abeam line and its sequencing on the abeam
plan; the KLN 89 trainer, SET 4 turn anticipation on for the passes, FPL 0 BAE OSH FAH (BAE - OSH on 352, OSH - FAH on
119, a right turn of about 126°), each pass a SET 1 jump to a user waypoint 1.5 NM before OSH and 4.5 NM left of the
inbound leg at 119 kt, a 4 Hz screenshot recorder time-stamping the edit and every NAV 1 change; the VM was not started,
stopped or reset by the agent; raw readings in
[kln89-trainer-data/2026-11-29/report-551-abeam.md](kln89-trainer-data/2026-11-29/report-551-abeam.md))
- The window: the zero-size turn (DTK to 119, line 2 the distance to OSH) came at the abeam line, and OSH was sequenced
  about 2 minutes later at the bisector (bearing 145 to OSH).
- A far edit in the window (C29 appended at the end twice, inserted at the start twice, 22 to 50 s into the window):
  OSH stayed active in the frame of the edit and after it, DTK 119, line 2 the distance, the arrow flashing; the
  sequencing came at the same bisector, 70 to 102 s after the edit (high, 4 runs).
- An insert right after OSH in the window (new next leg OSH - AA on 083): OSH stayed active; the turn was recomputed at
  once (DTK 119 to 083 in the first NAV 1 frame), stayed a turn of no size with the arrow flashing, and OSH was sequenced
  at the new turn's bisector (bearing 127), 75.5 s and 10 s after the edit (high for keeping OSH, medium-high for the
  sequencing, 2 runs). This is what the unit models for #408 (an abeam turn that had started starts again onto the new
  next leg).
- Controls before the abeam line (a far edit and an insert after OSH): OSH stayed (medium-high, 1 run each), as in a8 of
  2026-10-27.
- At every in-window edit the distance to the inbound leg segment and to the next leg segment were equal (2.35 to 3.5
  NM): both nearest points are OSH, on the outside of the turn everywhere inside the window. The next leg's infinite
  line was always nearer than the inbound's (0.38 to 1.57 against 1.81 to 3.48 NM), and the FROM waypoint BAE was 54 to
  55 NM away. So the edit does not measure to the infinite line, nor to a leg's FROM end past its TO end, and it does not
  sequence a waypoint already passed along track; it fits "the nearest leg, unless the active leg is still the nearest",
  with a tie at the waypoint keeping the active leg.
- In the controls the cross track stayed above 4.0 NM, and the unit sequenced exactly at the abeam line, where the same
  two segment distances tie: that sequencing takes the next leg on a tie, while the edit kept the active one (medium-high;
  one pass clean, one bounded by a recorder gap).
- Side observation (2 runs, medium): `Use?` of a plan with the same waypoints, with the aircraft in the same tie before
  the bisector, activated BAE - OSH, the leg into the waypoint (#554). Past the bisector the first frame after `Use?`
  already showed FAH active (either rule followed by a sequencing).
- Not settled: whether a tie keeps the active leg or the earlier leg in plan order (here the same leg); a delete in the
  window was not tried; the inside of the turn has no window (it sequences at the inside bisector before the abeam line,
  2026-10-29).
- Every edit, in the window or not, snapped the take-home heading to about 355 and dipped the ground speed briefly (a
  take-home artifact; it kept the controls' cross track above 4.0 NM).
- Left behind: the 89 running, NAV 1, Leg mode, line 2 on `Fly`; FPL 0 C29 BAE OSH FAH with OSH - FAH active; new FPL 6
  BAE OSH FAH; new user waypoints 9A, 9B and AA; SET 1 GS 0 near N43°56.90' W88°25.17', HDG 119; SET 4 off as found; an
  old message pending.

**2026-11-30 — the nearest leg: nearer end and ties (#553, #554)** (an agent check of about 85 minutes: how the leg
nearest the aircraft is measured and which leg wins a tie, when `Use?`, a SET 1 jump in Leg mode or an FPL 0 edit
activates it; the KLN 89 trainer in take-home mode, mostly at GS 0, every position read back on SET 1; the VM was not
started, stopped or reset by the agent; the AVsoftech trainer was not used; raw readings in
[kln89-trainer-data/2026-11-30/report-553-554.md](kln89-trainer-data/2026-11-30/report-553-554.md))
- Out-and-back OSH GRB OSH (the return leg lies on the outbound one): the earlier leg OSH - GRB became active at all 12
  positions on and beside the common track (4 to 36 NM along, up to 1.5 NM either side), by `Use?` (10 runs), a SET 1
  jump (8) and an FPL 0 append and delete (2). It never flipped, so the tie is broken on purpose, not by float noise
  (high, #553).
- The active leg does not win that tie: with the return leg GRB - OSH active, `Use?` (1, in flight), a jump (1) and the
  two edits all went to OSH - GRB (high for jump and edits together, medium for `Use?` alone). The heading plays no part:
  HDG 119 and 204 at GS 0, and once while flying inbound (medium-high).
- At an FPL 0 edit too, a tie goes to the earlier leg, not to the active one (medium, the two edits above). The
  2026-11-29 window edits that kept BAE - OSH fit this as well: there the active leg was also the earlier one, so the
  reading "a tie keeps the active leg" of that check is not what the data separates.
- A leg is measured to its nearer end where the foot of the perpendicular lies outside it, not to its FROM waypoint:
  with the aircraft 5 NM past the last waypoint on the last leg's extension, the unit activated the last leg with the
  FROM flag, where measuring to the FROM waypoint picks a middle leg 8.4 to 9.8 NM away (C29 DLL HRK BAE past BAE, DLL
  GRB HRK BJB past BJB), and in a third geometry one 31 NM away (high, #554; `Use?` 4 runs, jump 3, one jump with an
  unrelated leg active before).
- "`Use?` starts on the first leg" is ruled out: in the abeam window at OSH, `Use?` of C29 BAE OSH FAH activated
  BAE - OSH, the second leg (high).
- After choosing the leg the unit sequences at once where the aircraft is already past the sequencing point, even at
  GS 0: with turn anticipation off the window position at OSH ended on OSH - FAH (3 runs), switching SET 4 to off with
  BAE - OSH active advanced to OSH - FAH at once, and 3 NM past GRB the unit ended on GRB - OSH (4 observations)
  (medium-high, inferred, not seen as two steps). The unit's own sequencing needs more than 2 kt, so on the ground it
  stays on the chosen leg; not modeled.
- With turn anticipation on, the window result at OSH depended on the leg active before: OSH - FAH before gave BAE - OSH
  (2 runs), DLL - GRB of another plan before gave OSH - FAH (2 runs). What decides it was not found (low); not modeled.
- Not settled: an out-and-back in the middle of a longer plan, cancelling a Direct To as the trigger, `Use?` on a
  mid-leg tie with turn anticipation on, and whether a near-tie of about 0.001 NM also goes to the earlier leg. A SET 1
  `Ok?` with a 0.2 NM move kept the return leg (small moves may not re-orient at all).
- Left behind: the 89 running, NAV 1, Leg mode, knob pushed, a message pending; FPL 0 OSH GRB OSH with OSH - GRB active;
  new FPL 7 C29 BAE OSH FAH, FPL 8 OSH GRB OSH, FPL 9 C29 DLL HRK BAE, FPL 10 DLL GRB HRK BJB; no user waypoints changed;
  SET 1 GS 0 near N44°31.26' W88°12.53', HDG 223; SET 4 off as found.

**2026-11-30 — an FPL 0 edit right after the bisector sequencing (#553)** (an agent check of about 48 minutes: what an
edit does right after the waypoint of an abeam turn was sequenced at the bisector, while the inbound and the active leg
are both nearest at that waypoint; the KLN 89 trainer, FPL 6 BAE OSH FAH, SET 4 turn anticipation on for the passes,
each pass the 2026-11-29 jump to 9B at GS 120, a 4 Hz screenshot recorder and a script that committed a staged edit a
set time after the sequencing; the VM was not started, stopped or reset by the agent; raw readings in
[kln89-trainer-data/2026-11-30/report-edit-after-bisector.md](kln89-trainer-data/2026-11-30/report-edit-after-bisector.md))
- No edit (2 passes): OSH was sequenced at the bisector (bearing 144-145 to OSH) about 170 s after the jump. Line 2
  stayed the distance to OSH through the sequencing, with no step in line 2 or the DTK, and became the plain cross track
  only when the aircraft crossed the perpendicular to OSH - FAH through OSH, about 55 s later, without a kink (high).
- Edits in that tie region (C29 appended twice, inserted at the start once, 5.75, 10.75 and 40.5 s after the
  sequencing): FAH stayed active in every 4 Hz frame, OSH never appeared; DTK stayed 119, the arrow kept flashing, and
  line 2 went on with the run-out (1.8 and 1.7 NM against 1.6 to 1.7 without the edit), not the plain cross track of
  about 0.9 NM (high, 3 runs; the third cannot separate the two readings).
- Past the perpendicular (no tie) an edit kept OSH - FAH, and line 2 went on as the cross track (medium-high, 1 clean run
  and a delete).
- Indirect (medium): every edit snaps the take-home heading to the DTK of a leg. In the tie region it snapped to the
  inbound DTK 352 although FAH stayed active; past the perpendicular to 119. That fits an edit that picks the earlier leg
  on the tie and sequences again at once while keeping the turn state, but it rests on a take-home artifact. The
  "about 355" of 2026-11-29 was that same snap to the active leg's DTK.
- Not settled: a re-activation shorter than a quarter second; a delete inside the tie region; line 2 in the frame of the
  edit itself (the 89 shows one page, so the first NAV 1 frame came 3.5 to 4 s after the commit).
- After an insert at the start the FPL 0 leg bracket and distance column stayed drawn at the old rows for more than 3 s
  (a display lag; the status column was right).
- Left behind: the 89 running, NAV 1, Leg mode, knob pushed, a message pending; FPL 0 BAE OSH FAH C29 with OSH - FAH
  active; no plans or user waypoints changed; SET 1 GS 0 near N43°58.47' W88°29.24', HDG 133; SET 4 off as found.

**2026-11-30 — a kept ACT page over an FPL 0 edit (#552)** (an agent check of about 30 minutes: whether an ACT page left
on screen renumbers when its Direct To target enters or leaves FPL 0; the KLN 89 trainer at GS 0, FPL 0 BAE OSH FAH C29
and a Direct To KMKE, then the third-party AVsoftech KLN 90B trainer, which is unreliable; the VM was not started, stopped
or reset by the agent; raw readings in
[kln89-trainer-data/2026-11-30/report-552.md](kln89-trainer-data/2026-11-30/report-552.md))
- The 89 never keeps an ACT page on screen over an FPL 0 edit: every STAR load from ACT 7 and every approach load from
  ACT 8 ended on the FPL 0 page (8 loads, two with `Add STAR And Airport to Fpl 0`), a Direct To ends on NAV 1
  (2026-11-27), every other edit is made on FPL 0, and the ACT group always reopens at ACT 1 of the active waypoint, also
  when it was left on ACT 8 with no edit. So the 89 cannot show the kept page of #552 (high).
- A freshly selected ACT page shows the active waypoint's current number, or none outside the plan: `10 KMKE` after the
  STAR load added KMKE as waypoint 10, `14 KMKE` after an approach load put four waypoints in front of it, and no number
  after the plan copy was deleted and the Direct To went on outside the plan (#544) (high).
- The STAR load that added KMKE to FPL 0 moved the Direct To KMKE, made outside the plan, onto the new plan copy: NAV 1
  kept the Direct To symbol, and FPL 0 showed the arrow at waypoint 10 (2 runs).
- An approach load never added its airport to FPL 0 (#536, not planned: the 89 and the 90B may differ here).
- AVsoftech (low): with FPL 0 on the left and ACT on the right, no stale number was seen, but its navigation state was
  inconsistent (an insert dropped a Direct To outside the plan to `D->FARM`; a delete of the Direct To target left the
  arrow on an empty FPL 0 row, and the right side jumped to the waypoint at the deleted index or to waypoint 1, without
  the arrow).
- Left behind: the 89 closed, last FPL 0 BAE OSH FAH C29, the TRUDO1 STAR and KMKE as waypoint 10, with a Direct To KMKE
  to the plan copy; AVsoftech exited and saved FPL 0 KABR FARM KORD (its earlier 33-waypoint FPL 0 is gone); no user
  waypoints created; the VM at the desktop at 1920x1200.

**2026-11-30 — the Direct To target added to FPL 0 by hand (#555)** (an agent check of about 27 minutes: whether a
Direct To outside FPL 0 is linked to its target when an edit adds the target to the plan; the KLN 89 trainer only, at
GS 0 near KOSH, FPL 0 BAE OSH FAH C29, the targets the intersection GAMIE and the user waypoint AA, the control D104G;
the VM was not started, stopped or reset by the agent; raw readings in
[kln89-trainer-data/2026-11-30/report-555.md](kln89-trainer-data/2026-11-30/report-555.md))
- Leg mode: a hand insert of the target, in the middle of the plan ahead of or behind the aircraft's leg, and an append
  at the end, linked the Direct To to the new plan copy: the row got the arrow and its distance, NAV 1 kept the Direct
  To symbol with the same DTK, and a fresh ACT page showed the number (5 of 5 runs, a 6th in a later run agrees, high).
  The link showed about 3 to 9 s after the final ENT, mostly 3.8 to 4.4 s; until then the new row had no arrow and
  dashed distances. At GS 0 this cannot show whether the original from point is kept.
- OBS mode: the same insert or append linked the active waypoint to the new copy, the OBS course unchanged (2 of 2,
  high; within 0.8 s once, after about 5 s once). OBS to Leg afterwards went on to the plan copy with its number on
  FPL 0 and ACT, NAV 1 `→ GAMIE` with no Direct To symbol and no from waypoint, the DTK the old OBS course (2 runs,
  medium), as for any active plan waypoint on the TO side (#495).
- A second copy of the target inserted in front of the linked copy renumbered it, and the arrow followed; one inserted
  after it left the arrow on the first copy (2 runs, high). Which copy is linked when the target is already in the plan
  twice was not checked: a hand edit cannot make that state.
- Deleting the linked copy while another remained moved the Direct To to the other copy, earlier or later, within about
  1.5 to 2.2 s; deleting the only copy kept the Direct To outside the plan (2 runs, medium; as #544).
- Control: inserting a different waypoint kept the Direct To outside the plan (1 run, as 2026-11-29).
- After an edit that moved the active row, the 89 drew the arrow and its distance at the old row index for 0.8 to 4 s
  before correcting it.
- Not checked: a moving aircraft, VOR and airport targets, other edits that add the target (USE?, an approach or SID
  load), the AVsoftech trainer (report-552 Case A already showed it dropping the Direct To).
- Left behind: the 89 running on NAV 1, Leg mode, GS 0, FPL 0 BAE OSH FAH C29 with OSH - FAH active, the Direct To
  cancelled; no user waypoints created; AVsoftech not started; the VM at 1920x1200.

**2026-12-04** (the dot matrix display, its glyphs and the page bar, for the KLN 89B's font; the KLN 89 trainer only,
read dot by dot from lossless screenshots, because the trainer draws every dot of the display as a block of about 3 by
3.5 pixels; about 110 minutes; the VM was not started, stopped or reset by the agent, the trainer was relaunched once;
all readings in [kln89-trainer-data/2026-12-04/report-display-font.md](kln89-trainer-data/2026-12-04/report-display-font.md))
- The display is one matrix of 161 by 40 dots: 23 cells by 4 text rows, a cell 7 dot columns by 9 dot rows, a normal
  glyph on columns 1 to 5 and rows 1 to 7 of its cell. The text rows are dot rows 0 to 35; row 36 stays dark. The
  same grid was measured in a photo of a real unit the same day (high).
- The page bar is 7 dots wide on dot rows 37 and 38 and starts at dot column 1 + 15 n for the page types in the order
  of the bezel (APT 1 ... SET 136, OTH 151), the same for every page of a type and with the cursor on. The photo has
  the bar of SET at dot column 136 too (high). No bar: the start-up pages, the Direct-To page, ALT 1 and ALT 2, the
  NRST menu, the nearest FSS and Center pages, the NAV 4 map, and the MSG page without a message. A MSG page with a
  message kept the bar of the page below it (2 cases; it may be the trainer not erasing the bar rows).
- Glyphs: every letter but `j`, every digit and the punctuation of the pages were seen. They are the glyphs of the
  figure fonts in the Pilot's Guide except `A`, `L`, `W`, `w`, `2`, `5`, `6`, `7`, `9`, the brackets, the large `3`
  and `4` and the arrow before the active waypoint; `A` and `L` are in the photo and agree with the trainer. The zero
  has a slash. The large distance digits are 6 by 8 dots from the top left of the cell; the distance is `30.3nm` with
  a normal point and normal `nm`, and has a blank first cell below 10 NM.
- The ENT prompt is two cells wide, on dot rows 2 to 6 of the third text row. The message prompt is a large `M` in
  reverse video over the same two cells. Both, and the arrow of the waypoint alert, flash on one clock.
- The Direct-To symbol is a `D` with a bar through it and, as its right cell, the arrow that also stands before the
  active waypoint.
- The cursor is the bottom dot row of the cell, lit over all seven columns of every cell of the field. It flashes with
  a period of about 1.1 s, about 0.85 s on and 0.25 s off: on a page only the characters go dark and the underline
  stays, on the full-screen start-up pages the underline goes dark too. `*CRSR*` replaces the page id.
- Reverse video (the whole cell lit, the glyph dark) marks a pending entry and the character under the cursor of an
  ident entry; the other cells of that field are underlined. A scratchpad message (`No Nrst`) is a reverse block over
  the six cells of the third and fourth text row of the status column.
- The course deviation indicator of NAV 1 is drawn on the dot grid, not in cells: five scale dots on each side, each
  a plus of 3 by 3 dots, 7 dot columns apart, the center of the scale between two dot columns; the triangle 2 to 10
  dots wide on five dot rows, upside down for FROM; the bar 2 dots wide and 9 dot rows high, offset by
  round(35 x deviation / scale) dots and pegged at 38. The triangle hides the bar and keeps one dark dot beside its
  slope. The self test page draws the same indicator 7 dot columns further right.
- The NAV 4 map uses all 40 dot rows, has no page bar and no page id, and its own text is on text rows that lie 4 dot
  rows lower. A plan waypoint is a filled square of 3 by 3 dots, the aircraft with north up a diamond of 5 by 5, an
  airport a plus of 3 by 3, a VOR a hollow square of 3 by 3; the labels are a small font 5 dots high. The up arrow of
  the menu's north-up item is the up arrow of the guide's font.
- The power-on page reads `KLN 89B   GPS    ORS 02`, a flashing `Self-Test in Progress` and a copyright line of 1996,
  after an animation of two curtains; it was still up 10.5 s after the launch.
- Not seen: lowercase `j`, the arrows of the nearest SUA page (the demo data base has no special use airspace), the
  separator of a true-heading runway, the middle piece of the leg bracket, the `FLAG` of the deviation indicator, a
  distance of three digits, the bar deflected to the left in a still frame.
- Left behind: the 89 running maximized on NAV 1, Leg mode, cursor off, knob pushed; FPL 0 unchanged (BAE OSH FAH
  C29, FAH - C29 active); the position moved to N 42 56.92 W 89 55.09 at GS 0, heading 249; SET 4, SET 7, SET 9, the
  CDI scale and the map menu changed and restored; no user waypoint, plan or remark touched.

**2026-12-04** (the start-up animation of the KLN 89 trainer, recorded at about 40 frames a second from the VM's screen
and decoded dot by dot; five launches, nothing pressed; the VM was not started, stopped or reset by the agent, the
trainer was relaunched five times; all readings in
[kln89-trainer-data/2026-12-05/report-startup-animation.md](kln89-trainer-data/2026-12-05/report-startup-animation.md),
the frames in [kln89-trainer-data/2026-12-05/startup/](kln89-trainer-data/2026-12-05/startup/))
- The sequence of 20 distinct frames was the same in all five launches, dot for dot (certain for the trainer): a dark
  display, the curtains, the logo alone, the text power-on page, the take-home WARNING page.
- The curtains move in whole cells of 7 dot columns. Two bars of 3 cells start on top of each other on the middle cell
  (the block grows 1, 3, 5 cells wide), split at step 4 and travel outward one cell per step; at the edges they shrink to
  2 cells and 1 cell and are gone at step 15. What they leave behind is the logo page. The rule fits all 15 states
  (high). Column 160 cannot be seen in the trainer; that the right bar covers it is inferred by symmetry (likely).
- The bars light all 36 dot rows of the text area, the spaces between the text rows included, and never the zone below
  (dot rows 36 to 39 stay dark through the whole start-up). Outside the bars the display is dark: no other dot is lit
  except the logo. Two colors only, no brightness levels.
- The logo page is on the normal cell lattice with the normal glyphs: `BENDIX/KING` in cells 8 to 18 of row 1, `KLN 89B`
  in cells 10 to 16 of row 2, `GPS` in cells 12 to 14 of row 3 (the trainer says `KLN 89B`). The airplane is free
  graphics of 112 dots on dot rows 16 to 26 and dot columns 22 to 54, that is cells 3 to 7 of text row 2 and the two
  lowest dot rows of cells 3 and 4 of text row 1 (rows counted from 0).
- The text power-on page is `KLN 89B   GPS    ORS 02`, the flashing `Self-Test in Progress`, a copyright line of 1996
  and `Avionics, Inc.`; every cell matches a glyph, the copyright sign included. No underline, reverse video or page
  bar. Line 2 flashes about 0.80 s shown and 0.25 s blank, the same rhythm as the `Ok?` of the WARNING page after it.
- The trainer's own timing, which is not the unit's: the step times are multiples of a tick of about 205 ms (nominally
  two ticks, about 0.41 s; some steps one or three ticks, at the same places every launch), the whole animation takes
  5.34 s from the first lit dot to the logo alone, the logo alone shows only 0.2 s (the 12 s of the real unit are not in
  the trainer), and the text page shows 5.14 s before the WARNING page. Certain as trainer behavior, low as unit
  behavior: it is a PC program that may simplify, and its clock is said to run slow.
- The window with its bezel and a completely dark display shows for about 0.2 s before the first lit dot.
- No blank frame anywhere between the bars, the logo, the text page and the WARNING page.
- Left behind: the trainer running maximized, started up, on APT 5 of C29, Leg mode, cursor off, knob pushed in.

**2026-12-05** (the start-up pages after the WARNING page, SET 2 and SET 8 of the KLN 89 trainer; read dot by dot,
driven by the mouse only, with 40 frames a second recordings around the ENT clicks; two relaunches; the VM was not
started, stopped, reset or paused; all readings in
[kln89-trainer-data/2026-12-05/report-startup-pages.md](kln89-trainer-data/2026-12-05/report-startup-pages.md))
- Self Test page: complete in one frame 0.31 s after ENT. Row 0 is the distance, in the unit of SET 8 (`34.5 nm` or
  `63.9 km`), and a CDI graphic on the dot grid (five plus signs on each side, a triangle, a bar of 2 by 9 dots at
  half scale); row 1 `No Altitude Input`, row 2 the RMI and OBS readouts, row 3 `ANNUN ON`, `Pass` and `Ok?` (certain).
  Only `Ok?` flashes, with its underline. The cursor starts on `Ok?`; CRSR turns it off, and with it off ENT does
  nothing; the knobs, CLR and MSG do nothing.
- Initialization page: date, UTC time without seconds, the zone, the WPT field, the reference with radial and distance
  (the reference fills at once, not late as on the installed unit), latitude, longitude and `Ok?`. The cursor starts on
  `Ok?`; with CRSR off and on again it lands on the date. The outer knob walks date, time, zone, WPT, latitude,
  longitude, `Ok?` and stops at both ends; ENT with the cursor off does nothing. No name line and no offset field (all
  measured, certain). `Ok?` and ENT lead to the Data Base page.
- Editing, the same on this page and on SET 2 (measured, 1 to 3 runs each): the first inner click opens a field at its
  lowest value (clockwise) or its highest (counter-clockwise), not at the old value. Date: the day is one value
  01 to 31 whatever the month, the month JAN to DEC, the year two single digits; only the active sub-field is in reverse
  video, the rest of the field is underlined; the outer knob stops at the day and at the last digit while the entry is
  open; ENT accepts and moves the cursor on, untouched parts become the lowest value; an invalid date (`30 FEB`,
  `31 APR`, `29 FEB 01`) is refused at ENT, the old date returns, and SET 2 shows `Invald` over ` Ent  ` in the status
  column for about 4 s (not tried on the Initialization page); CLR gives the old value back. Time: hours one value
  00 to 23, then tens of minutes, then minutes. Latitude: hemisphere, degree tens 0 to 8, degree ones, minutes
  digits; longitude: degrees as a value 00 to 17 plus a digit; blanks count as 0; each ENT recomputes the reference,
  radial and distance at once.
- The Data Base page is a full screen with `Expired` (past tense) and the flashing prompt `Acknowledge?`; CRSR does
  nothing there. The Fuel on Board page has `Enter Total FOB`, the number, `Full?` and `Ok?` alone on the last row;
  CRSR turns the cursor off, then lands on the number. `Ok?` and ENT lead to APT 5 of C29 both times, the airport the
  APT pages already held and not the nearest one (inferred; which rule picks it is not settled).
- SET 2 is `DATE`, `TIME`, the zone name line and `Mag Var:` in cells 7 to 22 (the page id `SET 2`, the date as
  `04 DEC 26`, the time with seconds and the zone). CRSR lands on the date; clockwise the cursor goes to time, zone,
  the LCL offset (only with LCL) and Mag Var, counter-clockwise from the date to the mode field. Zones from UTC to
  SDT and LCL are set at once without ENT, the name line follows, and the date shown is the zone's date. The LCL offset
  starts at `+`, hours 00 to 12, minutes only 00 and 30. With the cursor on the date the time display is frozen (certain
  for the trainer; the real unit froze on date and time). During a time entry the seconds read `:00`.
- SET 8 is `SET UNITS:` with `Baro`, `Alt-APT` and `Dist-Vel`, set at once without ENT: inches / `mB` / `hP`,
  `ft` / `m`, `nm-kt` / `km-k/h`. The unit shows on the other pages at once. `k/h` is a two-cell ligature that is not in
  the font table; its dots are in the report.
- The cursor's look by kind of field: the underline goes dark with the text only on prompts (`Ok?`, `Acknowledge?`);
  a data field keeps its underline and only its characters flash, and a reverse video cell goes dark as a whole. The
  underline covers every cell of the field, the blanks between the parts of the date included, and two cells for
  Baro and Alt-APT even for a one-character value.
- Not checked: the Initialization page with an invalid date, its cursor order with LCL selected, the first hemisphere
  click from S or E, ident entry in the WPT field, Mag Var beyond its text, the Fuel page beyond its text, ALT 2
  beyond one reading. After the first relaunch Dist-Vel came up in km although it had been set back to nm; the cause is
  unknown.
- Left behind: the trainer running maximized on APT 5 of C29, Leg mode, cursor off, knob pushed in; zone UTC, LCL
  offset +00:00, units inches / ft / nm-kt and the position as found; FPL 0, user waypoints and Mag Var not changed.

**2026-12-05, the maintainer's own look** (the trainer beside the unit in the sim):

- An open ident entry of the Initialization page (`WPT:`) and of SET 1 flashes as one: the reverse video cell under
  the cursor goes dark together with the characters of the other four cells. The cursor cell does not stay lit.
- The `Acknowledge?` prompt stands where the Self Test video of a real unit has it: cells 6 to 17.

**2026-12-05, session 4 of the KLN 89: ident entry, scanning, the Duplicate Waypoint page, SET 5 and the VOR, NDB and
INT pages** (an agent check of about two and a quarter hours on the KLN 89 trainer; every screen read dot by dot, each
state from two or three screenshots because the cursor flashes; the trainer was relaunched once; the VM was not
started, stopped or reset. Cells are counted 0 to 22 across the screen; the divider is cell 6 and the page area is
cells 7 to 22. The rightmost dot column of cell 22 is hidden by the window frame; no page below uses cell 22. All
results are observed unless marked.)
- **Layouts.** The position was the VOR BAE, or PACKR for the nearest pages. The lines are the page area, cells 7 to
  22.

  ```
  VOR 1   | BAE     116.40 |      ident 8-10, frequency 16-21 (re-read 2026-12-05)
          |BADGER          |      name from 7
          |   N 43°07.01'  |      latitude 10-20
          |   W 88°17.06'  |      longitude 10-20
  VOR 2   | BAE            |
          |Mag Var  E  2°  |      E or W 16, value right aligned to 19, degree sign 20
          |                |
          |>315°To 25.0nm  |      > 7, bearing 8-10, degree sign 11, To 12-13, distance 15-18, nm 19-20
  NDB 1   | AIG        347 |      frequency right aligned to 21, whole kHz (re-read 2026-12-05)
          |ANTIGO          |
          |   N 45°09.52'  |
          |   W 89°06.83'  |
  NDB 2   | AIG            |
          |                |
          |                |
          |>344°To  149nm  |
  INT 1   | ADAME          |      ident 8-12
          |   N 41°58.15'  |
          |   W 87°39.62'  |
          |>177°To 53.7nm  |
  INT 2   | ADAME          |
          | Ref:    ORD    |      label 8-11, ident field 16-20
          | Rad:    93.7°  |      radial right aligned to 19, degree sign 20
          | Dis:   11.0nm  |      distance right aligned to 18, nm 19-20
  ```

  The bearing and distance line is the last row of VOR 2, NDB 2 and INT 1; VOR 1 and NDB 1 have none. The bearing is
  three cells, right aligned and padded with blanks, never with zeros; the distance is four cells, right aligned, with
  one decimal below 100 and none from 100 on; `nm` always ends in cell 20:

  ```
  >315°To 25.0nm      >  8°To 86.4nm      >172°To  5.7nm
  > 26°To 19.6nm      > 23°To  165nm      >  0°To  0.0nm
  ```

  INT 2 pads the same way: `Rad:   156.0°`, `Rad:    93.7°`, `Rad:     2.4°`, `Dis:   74.2nm`, `Dis:    9.6nm`,
  `Dis:    0.9nm`; a radial of 100 or more and a distance of 10 or more both start in cell 15. The active waypoint
  has the arrow in cell 7, before its ident.
- **An ident that is not in the database** (typed on the page; the dashes stay after CRSR turns the cursor off):

  ```
  VOR 1   | B9      ---.-- |      3 dashes, point, 2 dashes in 15-20
          |--------------  |      14 dashes, 7-20
          |   - --°--.--'  |      10-20
          |   ----°--.--'  |      10-20
  VOR 2   | B9A            |
          |Mag Var  ----°  |      4 dashes 16-19
          |                |
          |>---°To ----nm  |      3 dashes 8-10, 4 dashes 15-18
  INT 2   | BV             |
          | Ref:    _____  |      five underscore glyphs 16-20, not dashes
          | Rad:   ---.-°  |      15-19
          | Dis:  -----nm  |      five dashes 14-18, no point
  ```

  NDB 1, NDB 2 and INT 1 with an unknown ident were not read.
- **Cursor fields.** CRSR lands on the first character of the ident on every one of the six pages, page 2 included.
  On a waypoint page the cursor on an ident is the underline of one cell, with no reverse video and no `Ent` prompt;
  only that character flashes. The outer knob walks, clockwise: VOR 1 and NDB 1: the ident characters (cells 8, 9, 10;
  three stops for a VOR and an NDB), then every character of the name, cells 7 to 20 (fourteen stops), and stops at
  cell 20. VOR 2 and NDB 2: the ident characters, then the bearing field (cells 8 to 13, the number, the degree sign
  and `To`, one field), and stops. INT 1: the five ident characters (8 to 12), then the bearing field, and stops. INT 2:
  the five ident characters, then `Ref` (cells 16 to 20, one field), and stops; Rad and Dis take no cursor.
  Counter-clockwise from the first ident character the cursor goes to the mode field `Leg` in the status column and
  stops there. So the name is a stop on VOR 1 and NDB 1 (name entry was not explored).
- **Ident entry on a waypoint page** stays inside the page's type and steps from the character that is there: on VOR
  `BAE` one click clockwise gave `C` with the rest blank and the page dashed (no VOR starts with C), one click back
  gave `BAE` again, the next `AUW`. SET 5 has no effect here. Every character is offered, not only those that lead to
  a waypoint. With no match the page shows the typed characters and the dashes above; CRSR off leaves exactly that on
  the page under the normal page id. A turn of the inner knob to the other page of the type, or leaving to another
  page type and coming back, shows the last waypoint the page really held (`BAE`), and the typed ident is gone. An
  unknown ident on the USR page shows the creation choices at once.
- **`Dup Ident` could not be produced.** The whole VOR, NDB and INT lists of the demo database were scanned with the
  knob pulled, and no ident occurs twice within a type or across these types. A user waypoint can take the ident of a
  VOR (`BAE` was created with no message), which gives a duplicate across types only.
- **Scanning, knob pulled, cursor off.** The lists are sorted by ident with digits before letters: the INT list starts
  `02OBK`, `ADAME`, and inside the D group `D104G`, `D271G`, `DAANE`; the user waypoint list of OTH 4 has `9A`, `9B`
  before `AA`. Clockwise at the last waypoint (`STE`, `UNU`, `YOUNT`) nothing happens: no wrap. Counter-clockwise at
  the first waypoint of the list goes on into the nearest list, at its far end: rank 9, then 8, down to 1, where it
  stops; clockwise from rank 9 comes the first waypoint of the list again. A nearest page has the rank in cell 14,
  flashing. The VOR pages were on page 1 and showed the bearing line in place of the position; the INT pages were on
  page 2 and stayed there:

  ```
  | HRK   1 117.70 |        | BAYZE 8        |
  |HORLICK         |        | Ref:    LJT    |
  |                |        | Rad:   138.1°  |
  |>172°To  5.7nm  |        | Dis:    9.6nm  |
  ```

  Whether a short ident sorts before a longer one with the same start could not be seen inside one type: these lists
  hold no such pair.
- **Scanning with a prefix, cursor on.** With the cursor on a character after the first and the knob pulled, the
  underline grows to cover every cell from the cursor to the end of the ident field (INT, cursor on cell 9: cells 9 to
  12), these cells flash together and the prefix stands still. The scan starts on the waypoint shown and runs only
  through the waypoints that start with the prefix: with `B` from `BADAN` to `BURNT`. It stops at both ends of the
  group, with no wrap and no step into the next group. Pushing the knob in leaves the scanned waypoint on the page and
  the cursor on its old cell as a one-cell cursor; the next click of the pushed knob edits that character (`BURNN` to
  `BV`, no match). CRSR then turns the cursor off and the page keeps the waypoint. With the knob pulled and the cursor
  on the first character the whole ident field is underlined and the scan runs over the whole list, as with the cursor
  off; turning the cursor off with the knob pulled changes nothing else.
- **SET 5** reads `Default First` / ` Character of` / `Wpt Identifier` / `   Entry: A`, the character in cell 17
  under a one-cell cursor (CRSR lands on it; its only other stop is `Leg`). The inner knob runs A to Z, 0 to 9 and
  wraps both ways, with no blank. The value is set at once: ENT does nothing, and it was still `K` after the page was
  left and after the trainer was closed and started again. With `K` set, the first clockwise click on the empty SET 1
  ident and on the empty `WPT:` field gave `K` with its autofill (`KAIG`), and the first counter-clockwise click on
  the empty SET 1 ident gave `J` (`JAMBO`), one before the default. A SET 1 ident that already shows an ident does
  the same: the first click drops it and starts at `K` or `J`. With `A` set, the first click on the `WPT:` field,
  empty or filled, gave `A` clockwise and `9` counter-clockwise.
- **SET 1 ident.** The field is cells 16 to 20 after `INIT POS:`; during entry the character under the cursor is in
  reverse video, the other four cells are underlined, and the `Ent` prompt flashes in cells 0 and 1 of the third row.
  All waypoint types are taken. ENT on a known ident shows page 1 of its type for approval, also when the type's pages
  were last on page 2: `VOR 1`, `NDB 1`, `INT 1`, `APT 1`, `USR 1`. On the approval page the page id is the page's own
  (not `*CRSR*`), the page bar is under the type of the page shown, the ident is in reverse video over the whole
  ident field of the type (three cells for a VOR or an NDB, four for an airport, five for an INT or a user waypoint)
  and flashes as a block, and the `Ent` prompt flashes. The inner knob turns to the other pages of the waypoint and
  the approval stays. ENT approves: SET 1 comes back with the ident shown, the waypoint's position and the cursor on
  `Ok?`. CLR drops the approval: SET 1 comes back with the ident it had before and the cursor on the ident field. The
  outer knob ends the approval and the entry and shows the next page type counted from the approval page (from the
  VOR approval the NDB page), with the cursor off. CRSR ends the approval too and leaves the unit on the approval page
  as a normal page, with a normal cursor on its ident. After `Ok?` and ENT the ident field is blank again. (The
  approval, CLR and CRSR were run with the VOR; the NDB, INT and airport approvals were only looked at and cleared.)
- **SET 1, unknown ident.** ENT opens the user waypoint creation page for it (`BAC   USR at:` / `User Pos L/L?` /
  `User Pos R/D?` / `Present Pos?`, the cursor on the first choice); CLR there returns to SET 1 with the old ident. An
  unknown ident in the Ref field of INT 2 does the same.
- **The Duplicate Waypoint page** (SET 1, `BAE` as a VOR and a user waypoint; the page area, cells 7 to 22):

  ```
  |BAE   Typ Area  |      ident from 7, Typ 13-15, Area 17-20
  | 2  1 USR    ?  |      count in cell 8, row number 11, type 13-15, area 17-19, ? 20
  |    2 VOR USA?  |
  |                |
  ```

  The status column keeps its content, with `*CRSR*` as the page id. The count stands only on the first row (one
  digit in cell 8; where a second digit goes was not seen). The cursor covers cells 10 to 20 of a row and flashes like
  a prompt, the underline going dark with the text; the `Ent` prompt flashes; there is no page bar. The rows are
  ordered by distance from the present position, nearest first: with the aircraft on the user waypoint the user
  waypoint was row 1, and after the position was moved onto the VOR the VOR was row 1. The outer knob moves the cursor
  from row to row and stops at the first and the last row; the inner knob and CRSR do nothing. CLR returns to SET 1
  with the old ident. ENT on a row shows that waypoint's page 1 for approval exactly as above; ENT there completes
  the entry, and CLR there returns to SET 1, not to the Duplicate Waypoint page. More than two rows, and with them the
  scrolling, could not be produced: the demo database has no natural duplicate.
- **The Initialization page's `WPT:` field** (cells 6 to 10). One ENT takes the waypoint, with no approval page: the
  reference, the position and the radial and distance change at once, the field keeps the ident, and the cursor goes
  to `Ok?`. A VOR, an NDB, an INT and a user waypoint were taken. The field is blank at every start. An unknown ident
  is refused with the scratchpad message `NoSuch` / ` Wpt` in reverse video over cells 0 to 5 of the third and fourth
  row, on top of the latitude and longitude lines; the cursor stays on the field with the typed ident, and no
  creation page is offered. The message was still there after 20 s and went when the cursor moved, and the field then
  showed the last ident it had taken; the cells beside the message were blanked too, which looks like the trainer's
  drawing. A duplicated ident opens the Duplicate Waypoint page inside the normal frame (divider, `*CRSR*`, an
  otherwise empty status column, no `Ent` prompt); ENT on a row takes the waypoint at once, again with no approval
  page, and CLR returns to the Initialization page. On this page the user waypoint was row 1 both times although the
  position shown was the VOR's: the order before `Ok?` is not by the position shown (cause unknown; the trainer may
  have no position of its own yet).
- **INT 2.** `Ref` was the nearest VOR of the database for all four intersections worked out by hand from the page
  coordinates (ADAME ORD 11.0, BUKKI HRK 5.3, JAMBO IMT 22.3 with ESC at 22.7, DUPRE ORD 60.2 with OBK at 61.8). The
  first click on `Ref` starts at the default character with the cross-type autofill, in reverse video with the `Ent`
  prompt, and Rad and Dis turn to `---.-` and `-----` while the entry is open. ENT shows the VOR's page 1 for
  approval; ENT there returns to INT 2 with the new Ref, Rad and Dis and the cursor still on `Ref`; CLR there returns
  with the old Ref. The outer knob and CRSR act on the approval as on SET 1 (the outer knob left for the NDB page,
  CRSR left the unit on the VOR page). The edited Ref lasts only while the page stays: CRSR off keeps it, one turn to
  INT 1 and back shows the nearest VOR again.
- **The autofill of an entry that is not tied to a type** (SET 1, `WPT:`, `Ref`) is not plain alphabetical. `B` gave
  `BAE` (VOR) although `BADAN` (INT) and a user waypoint `BABBB` existed; `K` gave `KAIG` (airport) although `KABBE`
  (INT) and a user waypoint `KAB` existed; but `L` gave `LAIKE` (INT) with the VORs `LJT` and `LNR` present, `A` gave
  the user waypoint `AA` with the VOR `AUW` present, `F` gave `FAH` (VOR) before `FAHEY`, `R` gave `RA` (NDB) before
  `RABEE`, `C` gave `C29`, `W` gave `W19`. Every case fits "the lowest first two characters, digits first, and among
  idents that share them the airport or the VOR or NDB before the intersection and the user waypoint" (inferred; it
  may be how the trainer's own lookup is indexed).
- **Not possible in the trainer:** a state without a position. It simulates no satellites and always has the SET 1
  position, so the bearing line without a fix cannot be seen.
- Left behind: the trainer running maximized on NAV 1, Leg mode, cursor off, knob pushed in; SET 5 back at `A`; the
  test user waypoints `BAE`, `BABBB` and `KAB` deleted (`9A`, `9B` and `AA` were there before); FPL 0 not touched; the
  position moved to the VOR BAE (N 43 07.01 W 88 17.06, it was N 42 56.92 W 89 55.09), GS 0.

**2026-12-05, session 5 of the KLN 89: the airport pages APT 1 to 6** (an agent check of about 75 minutes on the KLN 89
trainer; every screen read dot by dot from two screenshots; the VM was not started, stopped or reset, the trainer was
not relaunched. Cells are counted 0 to 22 across the screen; the page area is cells 7 to 22. Airports: KMSN, KORD,
KVOK, C29, KIMT, KISW and a few small fields. All results are observed unless marked.)
- **Layouts** (the page area, cells 7 to 22):

  ```
  APT 1   | KMSN      860ft|      ident 8-11, elevation right aligned to 22 (1180ft at KIMT: 17-22)
          |DANE CO-TRUAX   |      name 7-20, 14 cells
          |MADISON         |      city 7-20, 14 cells
          |WI    MILITARY  |      state 7-8 (dashes 7-9), use word 13-20 (KVOK)
  APT 2   | KMSN           |
          |   N 43°08.37'  |      as VOR 1, 10-20
          |   W 89°20.23'  |
          |>277°To 46.3nm  |      as VOR 2
  APT 3   | KMSN       CL C|      environment 19-22
          |UTC-06(-05DT)   |      7-19
          |JET 100L        |      fuel from 7
          |ILS      GPS (R)|      approaches 7-13 (dashes 7 cells), GPS 16-18, (R) 20-22
  APT 4   | KORD    14R/32L|      designation 16-22, each end three cells (18 /36)
          |13000ft  HRD L  |      length right aligned to 11, ft 12-13; surface 16-18; lighting 20-22
          |         09R/27L|
          |10141ft  HRD L  |      ( 9005ft at KMSN: blank in 7)
  APT 5   | KMSN           |
          |ATIS*  124.65   |      type 7-10, part-time * in 11, frequency 14-19
          |PTAX*  121.62   |
          |GRND*  121.90   |
  APT 6   | KMSN           |
          |  [Remarks]     |      [Remarks] 9-17
          |                |
          |                |
  ```

  The name and the city are cut to 14 cells: `CHICAGO-O HARE`, `IRON MT-KINGSF`, `WISCONSIN RAPD`, `MENOMONEE FALL`,
  `MAUSTON-N LISB`. The apostrophe of O'Hare shows as a blank.
- **APT 4.** Two runways per sub-page, longest first; `APT+4` with more than one sub-page, `APT 4` with one (KVOK,
  one runway: rows 2 and 3 blank). KORD lists all seven runways on four sub-pages (the last with one runway and blank
  rows 2 and 3), although the guide (3-48) says up to five. The lighting cell is blank without lighting (`HRD    `).
  The inner knob walks the sub-pages, then goes on to APT 5.
- **APT 5.** Three rows per sub-page. A frequency with a sector or a use text takes two rows: the frequency row, then
  the text on the next row (` EAST`, ` INBOUND`, from cell 8; a sector `360°-179°` at 14-22; or `Text of Freq Use` /
  `Not Displayed` over rows 2 and 3, 7-22). Such a pair never splits over two sub-pages: a sub-page then has a blank
  third row. KMSN has seven sub-pages, KORD thirteen. `*` in cell 11 marks part-time; UNIC at KMSN and every
  frequency of C29's first sub-page have none. `APT 5` without `+` when the frequencies fit one sub-page (Y78).
- **APT 3 without GPS:** KVOK shows `NP APR       (R)`: the GPS cells 16-18 stay blank and `(R)` keeps 20-22.
- **An ident without a match** (`CZ`, typed on each page; the page id loses its `+`):

  ```
  APT 1   | CZ      -----ft|      dashes 16-20
          |--------------  |      7-20
          |--------------  |      7-20
          |---   --------  |      7-9, 13-20
  APT 2   | CZ             |
          |   - --°--.--'  |      cell 10 dash, 11 blank, 12-13, degree 14, 15-16, point 17, 18-19, minute 20
          |   ----°--.--'  |      10-13, degree 14, ...
          |>---°To ----nm  |      bearing 8-10, distance 15-18
  APT 3   | CZ         ----|      19-22
          |UTC---(---DT)   |
          |----------------|      7-22
          |-------  --- ---|      7-13, 16-18, 20-22
  APT 4-6 | CZ             |
          |  No Matching   |      9-19
          |   Waypoint     |      10-17
          |                |
  ```

  With such an ident, a turn of the inner knob to another page shows the airport the page had before (C29).
- **No airport without runways, no heliport and no private airport was found:** a scan with the pulled knob from
  60C to the end of the list (Y78), `WI01` to `WI47` included, showed `MILITARY` only at KVOK and nothing on row 3
  elsewhere (idents before 60C were not scanned). So `*No Runway Data`, `HELIPORT`, `PRIVATE` and an airport
  without frequencies could not be seen.
- **Cursor stops.** APT 1: the ident cells, then each character of the name and the city (the search by name). APT 2:
  the ident cells, then the bearing field 8-13. APT 6: CRSR lands on ident cell 8, also with a remark stored; the
  outer knob goes from cell 11 to remark line 1, 2, 3 and stops at line 3; the three lines are stops also while
  `[Remarks]` shows. A line under the cursor is underlined over 7-22 and its text flashes dark while the underline
  stays.
- **The remark editor** (KMSN; the remark was deleted again):
  - A line is 16 cells, 7 to 22: the open edit's outer knob stops at cell 7 and at cell 22, and cell 22 takes a
    character (`A`). The guide (3-50) says 14 characters.
  - The first clockwise click on an empty line and on a line with text (`CA`) clears the line to `A` in cell 7 and
    blanks; the first counterclockwise click clears it to `-` and blanks (empty line and line `A`). The cell under the
    cursor is in reverse, the other cells underlined, and the `Ent` prompt shows.
  - While a line is open, the outer knob at cell 7 stays in the line: the ident cannot be reached.
  - ENT on line 1 moves the cursor to line 2; ENT on line 3 leaves it on line 3. CLR restores the old line, cursor on
    the whole line.
  - Text starts in cell 7. Entering three blank lines does NOT delete the remark: APT 6 then shows three blank lines
    without `[Remarks]`, also after the page was left, and OTH 5 still listed `KMSN  A`. Deleting it on OTH 5 (CRSR,
    CLR gives `Del  KMSN  A?`, ENT) brought `[Remarks]` back.
- Left behind: the trainer running maximized on NAV 1, Leg, cursor off, knob pushed in; the start-up had been left at
  the Initialization page with `NoSuch` / ` Wpt` over `WPT: BBA` by an earlier check, closed here with the position
  N 43°07.01' W 88°17.06' (BAE) unchanged and ENT on the following pages; no remark stored (OTH 5 empty); the APT
  page group now shows WI01 on APT 5 (it showed KMWC on APT 1); FPL 0 and user waypoints not touched.

**2026-12-05** (session 6 of the KLN 89: the user waypoint pages, an agent check of about two hours; cells 0 to 22 of
the whole screen, the page area 7 to 22; user waypoints 9A, 9B and AA existed and were left alone; test waypoints ZQA
to ZQF and their remarks were deleted afterwards)
- **USR 0** appears on the very click that leaves the typed ident without a user waypoint match, from USR 1, 2 or 3,
  at the first character as at the second (high). Only user waypoints are searched: `O` and `OSH` give USR 0. With the
  cursor off the page id is `USR 0` at once. Rows: ` 9C    USR at:  ` (ident 8-12, `USR at:` 14-20),
  ` User Pos L/L?  `, ` User Pos R/D?  `, ` Present Pos?   ` (8-20, 8-20, 8-19). A click there blanks the cells after
  it, with no fill-in; a click that matches shows the waypoint on the page number USR 0 replaced. The inner knob does
  nothing on USR 0. The outer knob away and back shows USR 1 of the last stored waypoint shown, a fill-in while typing
  included (the rule medium).
- **The cursor on USR 0** (high): the ident cells 8-12, then the three prompts; `Present Pos?` is the end. A prompt
  under the cursor is underlined over 8-20 and flashes as a whole, with the `Ent` prompt flashing in the status column.
- **L/L creation** (high unless noted): ENT on `User Pos L/L?` shows the template `   _ __°__.__'  `,
  `   ____°__.__'  `, `>---°To ----nm  ` with the cursor on the latitude (10-20); the page id is `USR 1` (medium).
  The cursor stops on the ident cells, the latitude and the longitude (medium). ENT after the degrees alone takes
  `N 44°00.00'` and moves the cursor to the longitude. Nothing is created after the latitude alone (twice). CLR without
  an open entry does nothing; during one it brings back the template (medium). After the longitude's ENT: USR 1 of the
  new waypoint, cursor off. During the template USR 2 shows the blank R/D form and USR 3 `  No Matching   ` /
  `   Waypoint     `; a latitude and a longitude entered on USR 1 after `User Pos R/D?` also create the waypoint.
- **Present Pos?** (high): USR 1 of the new waypoint at the present position, cursor off, `>  0°To  0.0nm`.
- **The R/D form:** page id `USR 2` (medium). With the cursor on Ref the inner knob opens the Ref entry; with it off
  it walks USR 3 and USR 1 (medium).
- **USR 1 of a stored waypoint:** CRSR lands on ident cell 8; the stops are the ident cells, the latitude (10-20), the
  longitude and the bearing (8-13), the last (high). Opening the latitude clears it; ENT on a changed latitude moves the
  cursor to the longitude, on a changed longitude to the bearing, the cursor staying on (medium).
- **USR 3:** `[Remarks]` in row 2, 9-17 (high); a remark line is 16 cells, 7-22, as on APT 6; the stops are the ident
  cells and lines 1 to 3 (medium). **Trainer defect (high, twice):** after ENT on a remark line the display freezes, and
  USR 3 of a waypoint with a remark never shows, also after a relaunch; the remark is stored (OTH 5 lists it).
- **OTH 4** (high): header `User Waypoints` 7-20; each row only the ident, 13-17 (no waypoint was in a plan). CRSR
  lands on the top visible entry; the outer knob moves down to row 4, then scrolls one entry per click and stops at
  the last; up, it scrolls up and then goes to the `Leg` field of the status column (medium). CLR shows
  ` Del  ZQD    ?  ` (`Del` 8-10, ident 13-17, `?` 20), underlined 8-20 and flashing, with `Ent`. ENT: the entries
  below move up into the row and the cursor stays; deleting the last entry leaves a blank row with the cursor, still a
  stop. Deleting a waypoint with a remark also removed the remark from OTH 5 (medium). After a relaunch the USR type
  showed the first waypoint, its saved waypoint deleted (medium). The maintainer: OTH 4 without user waypoints shows
  its header alone, and the USR type then shows USR 0 for the ident `0` with the creation choices.
- **OTH 5:** header `Wpts w/Remarks` 7-20; the ident 13-17, `U` in 19 (high). Without a remark the header alone (high).
  The delete question ` Del  ZQC   U?  ` (`U` 19, `?` 20); after ENT the waypoint stayed on OTH 4 and its USR 3
  showed `[Remarks]` again (medium).
- **The creation from SET 1 and INT 2 `Ref`** (medium): ENT on an ident no waypoint has shows the creation choices
  with the cursor on `User Pos L/L?`; the outer knob back reaches the ident cells. `Present Pos?` or an L/L creation
  shows the approval: USR 1 of the new waypoint, the ident reversed and flashing, `Ent` flashing, page id `USR 1`. Its
  ENT gives SET 1 the waypoint with its position and the cursor on `Ok?`, and INT 2 the waypoint as Ref with the cursor
  on Ref. CLR on the creation choices returns to the field with its old value and creates nothing. The first inner
  click in these ident fields gave `B` (`BAE`): the trainer's SET 5 character.
- **The approval of a user waypoint** (high): the inner knob walks USR 1, 2, 3 and around, never USR 0, the ident
  flashing on each; ENT on USR 3 approves too. Its USR 2 showed the nearest VOR (`BJB 287.2° 17.0nm`); for a waypoint
  at the BAE VOR's own position `Rad: ---.-°` and `Dis:  0.0nm`.
- **The scan** with the pulled knob (high): alphabetical with digits first, stopping at the last waypoint; past the
  first it goes on into the nearest user waypoints from the farthest (the rank flashing in 14) and stops at rank 1.
- Left behind: the trainer running maximized on OTH 5, cursor off, knob pushed in; relaunched once because of the
  freeze (FPL 0 BAE OSH FAH C29 with OSH active came back unchanged); SET 1 unchanged; 9A, 9B and AA untouched.

**2026-12-05** (the maintainer's checks for session 6 of the KLN 89, after the agent check above)
- OTH 4 without user waypoints shows its header `User Waypoints` alone (screenshot); the USR type then shows USR 0
  for the ident `0` with the creation choices. On an empty OTH 4 or OTH 5 CRSR puts the cursor on row 2; ENT, CLR and
  the inner knob do nothing there, and the outer knob moves the cursor to rows 3 and 4.
- The creation choices opened from SET 1 move the page bar to USR. With the cursor turned off, the outer knob goes to
  INT counterclockwise and to ACT clockwise, the normal page order. A creation left half finished that way is lost:
  back on USR the page shows the type's old waypoint, not the ident entered on SET 1.
- A change of the ident on the USR page cancels a creation in progress; changing the ident back brings nothing of the
  entered data back.

**2026-12-06, session 7a of the KLN 89: the NRST menu, the nearest waypoint lists and SET 6** (an agent check of
about two hours on the KLN 89 trainer; every screen read dot by dot from two or three screenshots; the VM was not
started, stopped or reset and the trainer was not relaunched. Cells are counted 0 to 22, the page area is cells 7 to
22. All readings, with the cell maps, are in
[kln89-trainer-data/2026-12-06/report-nearest.md](kln89-trainer-data/2026-12-06/report-nearest.md); the screenshots
are in the maintainer's local library of trainer screenshots, `2026-12-06/nearest/`, outside the repository. Observed
unless marked.)
- At the start there were no user waypoints (OTH 4 empty): the 9A, 9B and AA of earlier checks were gone.
- **The NRST menu** stands in the page area: `NEAREST` in cells 10 to 16, then `APT?` `VOR?` `NDB?`, `INT?` `USR?`
  `SUA?` and `FSS?` `CTR?` in cells 7 to 10, 12 to 15 and 17 to 20. The page id is `*CRSR*`, there is no page bar, and
  the `Ent` prompt flashes. The cursor covers the four cells of a choice and has the look of a data field (the text
  goes dark, the underline stays). The outer knob walks the choices in reading order and stops at `CTR?`; back from
  `APT?` it goes to the mode field `Leg` and stops. The inner knob and CRSR do nothing; CLR or NRST again return to the
  page before with the cursor off. ENT shows page 1 of the type at rank 1 with the cursor off, also when the type was
  left on another page (high). The menu always starts on `APT?` (4 cases).
- **`No Nrst`** (NRST USR with no user waypoint, and with all of them about 210 NM away): a steady reverse block over
  cells 0 to 5 of the third and fourth row, for about 5.5 s (two timed runs), on a timer and not ended by a key; the
  menu stays with the cursor on `USR?`, and the outer knob still moves it.
- **The nearest pages** have the rank in cell 14, flashing, on every page of every type, APT 7 and APT 8 included.
  APT 1 shows the longest runway in row 3 and the bearing line in row 4; APT 2 the city, the state and the bearing line;
  VOR 1 and NDB 1 a blank row 3 and the bearing line in row 4. INT 1 and USR 1 keep their latitude and longitude: they
  are the plain pages with the rank. Every other page is the plain page with the rank. The inner knob walks the pages
  of the type and stays in the nearest list.
- **The rank is a cursor stop only on APT 1 and APT 2, and only at rank 1** (high): APT 1 ident, rank, the name
  characters; APT 2 ident, rank, the city characters, the bearing field. At rank 2 and on every other page there is no
  rank stop. On the rank the cursor is a one-cell underline that stays lit while the digit flashes; the inner knob,
  CLR and ENT do nothing there. A click on an ident cell edits the ident and leaves the nearest list; a prefix scan
  runs through the database list, not the nearest list; CLR on the bearing field toggles To and Fr and the page stays
  in the list.
- **Flying** (GS 997): with the cursor elsewhere the page keeps its waypoint and only the rank changes (1, 3, 5, 7);
  when the waypoint leaves the nine the rank goes and the page becomes the plain page (KOSH at about 25 NM). With the
  cursor parked on rank 1 of APT 1 the page follows the new nearest airport (02C, 76C, KHXF; WI08, KFLD, KOSH), about 11
  to 14 s after the distances crossed; intervals of 16.0 s and 64.7 s between switches suggest a new list about every
  16 s (medium). This confirms the result of 2026-10-07; the check of 2026-12-05 likely missed the rank-1-only stop.
- **SET 6:** ` NEAREST APT` (8 to 18), `   CRITERIA` (10 to 17), `Length:  1000ft` (value 16 to 19, `ft` 20 to 21),
  `Surface: ANY` (16 to 18), found at 1000 ft and ANY (whether these are the factory values is not known). CRSR lands
  on the length, then the surface, and stops. The length steps 100 ft from 1000 to 5000 ft, or 100 m from 300 to 1500
  m shown as `0300m`, and wraps both ways; a unit change converts and rounds (5000 ft to 1500 m, 600 m to 2000 ft). The
  surface toggles `HRD` and `ANY`. A change takes effect at once without ENT and changes the nearest list at once (HRD
  dropped the turf fields; 5000 ft kept KUNU with 5069 ft).
- **No heliport** exists in the demo database (the APT list scanned from end to end with the check of 2026-12-05;
  high), so whether the nearest list or the scan list holds heliports cannot be seen.
- **The user waypoint list:** with ten user waypoints on one spot NRST USR showed nine ranks; ties roughly in the order
  of creation (medium). A waypoint left the list between 203 and 204 NM as the page showed it, which with the new list
  every 16 s fits 200 NM (medium).
- Not seen: the `SUA?`, `FSS?` and `CTR?` choices, the inner knob on the menu's `Leg`, the cursor walks of NDB 2, USR 1
  to 3 and APT 5 to 8, the factory values of SET 6, the exact period of the list.
- Left behind: user waypoints Z0 to Z9 created and deleted again, OTH 4 and OTH 5 empty; position BAE, GS 0, HDG 353,
  Leg mode, NAV 1 on BAE - OSH; SET 6 1000 ft / ANY and SET 8 in feet again; the trainer maximized on NAV 1, cursor off.

**2026-12-06, session 7b of the KLN 89: the nearest FSS and Center pages** (an agent check of about 35 minutes on the
KLN 89 trainer; every screen read dot by dot from two or three screenshots; the VM was not started, stopped or reset
and the trainer was not relaunched by the check. Cells are counted 0 to 22, the page area is cells 7 to 22. All
readings, with the cell maps, are in
[kln89-trainer-data/2026-12-06/report-fss-ctr.md](kln89-trainer-data/2026-12-06/report-fss-ctr.md); the screenshots
are in the maintainer's local library of trainer screenshots, `2026-12-06/fss-ctr/`, outside the repository. Observed
unless marked.)
- At the start the trainer stood on the initialization page at N 0° E 0° after `*User Data Lost` (FPL 0 empty, no
  active waypoint), and a second trainer instance was on the taskbar. The status column therefore read `--.-nm` /
  `------` throughout.
- **`FSS?`** shows exactly two pages, one per point of contact, both with the page id `FSS+1` (cells 0 to 4) and no
  page bar. Row 0 is the FSS name and ` FSS` from cell 7. Through a VOR: row 1 the VOR ident and ` VOR` from cell 7,
  row 2 `Tx` in cells 9 to 10, row 3 `Rec` in cells 9 to 11, both frequencies in cells 13 to 18 (Green Bay through LJT
  and BJB at BAE). Direct: one to three frequencies in rows 1 to 3, cells 13 to 18 (Green Bay 118.70 122.20 122.55 at
  GRB; Princeton 122.00 alone in row 1). The two contacts may belong to one FSS or to two. Every frequency has six
  characters, so the alignment cannot be told. No `INF` or `RDO`.
- **Controls on FSS:** the inner knob pushed toggles the two pages and wraps; pulled it does nothing. CLR and ENT do
  nothing. CRSR puts the cursor on the mode field `Leg` (cells 3 to 5) with `*CRSR*`, and the outer knob keeps it
  there. NRST opens the menu again (cursor on `APT?`); CLR on that menu returns to the page before the first NRST.
  FSS always opens on page 1.
- **`CTR?`** shows one page, page id `CTR` (cells 0 to 2), no page bar: the name and ` CTR` from cell 7 in row 0, one
  frequency in row 1, cells 13 to 18 (Chicago 135.55 at BAE, Minneapolis 125.55 at GRB); a second frequency would
  presumably go into row 2 (inferred from the guide's figure). The inner knob pushed or pulled, CLR and ENT do nothing;
  CRSR and NRST as on FSS. At rest at GRB it did not change in 60 s.
- **The outer knob either way leaves FSS or CTR to the page that was shown when NRST was pressed, with its page
  number** (NAV 1; CAL 2), cursor off; six cases.
- **`SUA?`** without special use airspace gives the same steady `No Nrst` block over cells 0 to 5 of rows 2 and 3 as an
  empty user waypoint list; the menu stays, the cursor stays on `SUA?` and keeps flashing.
- **Flying** (GS 999 west from GRB): **the FSS page shown updates by itself** on page 1 and on page 2, and stays on
  the page number it shows (page 2 then shows contact 2 of the new list). Two changes 16.1 s apart fit the ~16 s list
  of session 7a (low to medium).
- Not seen: the status column with an active waypoint, a contact with two frequencies or with one frequency and a
  VOR, a Center with two frequencies, the CTR page changing while shown, the duration of `No Nrst` after `SUA?`.
- Left behind: the start-up finished (init at BAE), position BAE, GS 0, HDG 319 (278 before the flight), Leg, FPL 0
  empty, the CAL group on CAL 2, the trainer maximized on NAV 1 with the cursor off and the knob pushed in; the second
  trainer instance untouched on the taskbar.

**2026-12-06, session 8a of the KLN 89: Direct To, the status column, NAV 1 and the waypoint alert** (an agent check of
about 40 minutes on the KLN 89 trainer; every screen read dot by dot from two or more screenshots, the three alert
flights from COM screenshots every 0.4 to 0.5 s; the VM was not started, stopped or reset and the trainer was not
relaunched. Cells are counted 0 to 22, the page area is cells 7 to 22. All readings, with the cell maps, are in
[kln89-trainer-data/2026-12-06/report-direct-to.md](kln89-trainer-data/2026-12-06/report-direct-to.md), the alert
frames in [direct-to-alert-frames.txt](kln89-trainer-data/2026-12-06/direct-to-alert-frames.txt); the screenshots are
in the maintainer's local library of trainer screenshots, `2026-12-06/direct-to/`, outside the repository. Observed
unless marked.)
- **The Direct To page:** `DIRECT TO:` in cells 9 to 18 of row 0, the ident field in cells 11 to 15 of row 2,
  `*CRSR*` as page id, the cursor on the field. A default ident shows in reverse video with the Ent prompt in status
  cells 0 and 1; a blank field shows underlines and no Ent prompt. The default was the page's ident on VOR 1 (cursor
  on its ident or off) and on a nearest APT 1, the active waypoint on CAL 2 and NAV 1, blank on NAV 1 and on SET 2 with
  nothing active.
- **Leaving without a Direct To** restores the page beneath as it was: VOR 1 came back with its cursor on the ident,
  SET 2 with its cursor on the time zone, a page with the cursor off with the cursor off. CLR on a default blanks the
  field, a second CLR leaves; a blank field leaves on one CLR.
- **Knobs:** the first inner click gives `A` to the right and `9` to the left, with autofill. The outer knob moves only
  between the five characters of an open entry and stops at both ends; on an untouched default or a blank field it does
  nothing. It never left the page, never reached `Leg` and never changed the page type.
- **NRST and MSG on the Direct To page** drop the Direct To page: CLR on the NEAREST menu, or the second MSG (after
  `No Message` or a message), returned to the page beneath it.
- **Executing:** D->, ENT from a waypoint page or with the active waypoint as default goes straight to NAV 1, with no
  approval page; from NAV 1 it recenters (DTK 165 became 183 after a 26 NM sideways jump). A typed ident first shows its
  waypoint page as the approval (INT 1, ident reverse, page id `INT 1`), the second ENT goes to NAV 1. Every executed
  Direct To ended on NAV 1, from VOR 1, APT 1, CAL 2 and NAV 1, and raised the message `*GPS Course is` with the new
  DTK.
- **Cancel** (D->, CLR, ENT, FPL 0 empty) returns to the page it was pressed on (NAV 1; CAL 2) with nothing active:
  `--.-nm`, `------` (groundspeed on NAV 1), `Leg`; no message.
- **Status column:** distance `| 118nm|` at 100 NM or more (cells 1 to 3, no decimal), `|14.7nm|` from 10 to 99.9 NM,
  `| 9.9nm|` below 10 NM, `--.-nm` with nothing active. Row 1 holds the ident left aligned from cell 0 on every page
  but these, which show the groundspeed right aligned (`| 177kt|`): NAV 1 (also with nothing active), and VOR 1, VOR 2
  and a nearest APT 1 of the active waypoint (which also mark the ident with the active arrow in cell 7). NAV 2 and
  NAV 3 show the ident; NAV 4 the ident and `>  0kt` in row 3.
- **NAV 1:** line 1 is the Direct To symbol in cell 14, the active arrow in cell 15, the ident from cell 17. Line 2
  cycles CDI graphic, `Fly L/R`, `CDI Scale:5.0nm` with CLR and keeps the choice; `FLAG` over the dots and
  `Fly -  --.-nm` with nothing active; `Fly L  0.00nm` and `0.01` with two decimals, `26.2` with one; the letter stays at
  zero. Line 3 `DTK 347° TK 331°`, TK dashed at GS 0 and also in flight with nothing active. Line 4 cycles `To`
  bearing, `Fr` radial, `Vnv Off`; the ETE is h:mm with the minutes truncated, then `:59` to `:00` below a minute,
  `--:--` at GS 0. CRSR lands on line 2; the outer knob visits `Leg`, line 2 and line 4 only, without a wrap.
- **Waypoint alert** (179 kt, off-plan Direct Tos with nothing after them): on NAV 1 the active arrow flashes, on CAL 2
  the ident in status row 1; nothing else in the status column flashes. Onset about 36 s before with turn
  anticipation disabled (37 s by the host clock, ETE `:34`) and about 15 s with it enabled (two runs), as on 2026-10-14
  (#372). The flashing stops at 0.0 NM. Past the waypoint the Direct To stays, the distance and ETE count up, the
  bearing turns to the reciprocal (still labeled `To`), the CDI shows FROM, no message.
- Not seen: a fix loss (no satellites simulated), `Fly` values between 0.01 and 10 NM, the alert on the active
  waypoint's own page, ACTIVATE, D-> from FPL 0 or NAV 4.
- Left behind: the trainer maximized on NAV 1, Leg, cursor off, knob pushed in, no active waypoint, FPL 0 empty,
  SET 1 near KETB (about N 43°32.8' W 88°24.3'), GS 0, HDG 331, SET 4 disabled as found.
- **The FLAG look on NAV 1, read during the build** (2026-12-06, session 8a; a dot-by-dot reading of three
  screenshots of this check in the maintainer's library, `q5-noact-clr2-2.png`, `q2-nav1-noact-clr-1.png` and
  `q3-cancel-1.png`, made while the deviation indicator was built, not a new trainer run): with nothing active the
  letters F, L, A and G stand plain, not reversed, in cells 2, 4, 6 and 8 of the indicator's eleven cells (NAV 1
  cells 12, 14, 16 and 18), the scale dots stay in the other cells but the middle one, cell 5, which is blank, and
  neither the triangle nor the bar shows.

**2026-12-06, session 8b of the KLN 89: the course message, the first page after a relaunch and CLR on NAV 1** (an
agent check of about 100 minutes on the KLN 89 trainer; every screen read dot by dot, the flashing from bursts of
shots 0.4 s apart; the VM was not started, stopped or reset. Cells are counted 0 to 22, the status column is cells 0
to 5, the page area cells 7 to 22. All readings, with the cell maps, are in
[kln89-trainer-data/2026-12-06/report-session-8b.md](kln89-trainer-data/2026-12-06/report-session-8b.md); the
screenshots are in the maintainer's local library of trainer screenshots, `2026-12-06/session-8b/`, outside the
repository. Observed unless marked.)
- **The message prompt after a Direct To:** a reverse `M` of two cells in status row 2, cells 0 and 1, left of `Leg`;
  it flashes.
- **The message page:** MSG shows `*GPS Course is 174°` in row 0 over the whole width (`*` in cell 0, the degree sign
  in cell 18), rows 1 to 3 blank, no status column and no divider; the page bar of the page beneath stays drawn. The
  `*` does not flash. The second MSG returns to NAV 1, and the `M` is gone.
- **Two Direct Tos before reading** list one entry, the newer course (`*GPS Course is 336°`); the message of the first
  was replaced.
- **The recentering:** no message at 0° of change, none at 4° (336 to 332), the message at 10° (332 to 322). The
  threshold lies between 4° and 10° and was not narrowed further. D-> on NAV 1 offers the active waypoint as the
  default in reverse video with the Ent prompt, and one ENT executes the recentering, without a waypoint page between.
  The jumps of SET 1 did not drop the Direct To.
- **The `M` wins over the Ent prompt:** with a course message unread, the Direct To page with a default ident showed
  the `M` in cells 0 and 1 in 8 of 12 shots and blanks in the other 4, never the Ent prompt.
- **The first page after a relaunch** of the trainer program (the window closed, the program started again, the
  start-up pages closed with ENT): with a Direct To to an intersection (D104G) and with one to a VOR (BAE) active,
  the unit came up on NAV 1 with nothing active both times; the Direct To was dropped. Medium that NAV 1 is the fixed
  first page for a VOR, because that case started from NAV 1.
- **CLR on NAV 1 with the cursor off does nothing,** with nothing active (three presses) and with a Direct To active
  (two presses): neither line 2 nor line 4 changed.
- **The remark store** could not be filled: after 11 remarks the APT 6 page of an airport that had just received one
  stopped redrawing, and the keys seemed to do nothing. The follow-up check below explains it. OTH 5 lists a stored
  remark with a letter in cell 19 (read here as the first line of the remark, and corrected below).
- Not done: NAV 2 and the save of the present position, NAV 3, OTH 4 with an active user waypoint, the first page
  after a relaunch with a user waypoint active (all in the NAV check below).
- Left behind: the trainer maximized on NAV 1, Leg, nothing active, FPL 0 empty, the knob pushed in; SET 1 at about
  N 44°11.9' W 88°36.8', GS 0; 11 remarks on OTH 5; a second trainer instance found at the start was closed unused.

**2026-12-06, session 8b of the KLN 89: the full remark store** (an agent check of about 105 minutes on the KLN 89
trainer, a follow-up of the check above; a script entered one remark per airport on APT 6 and read the screen after
every step, and the count was read on OTH 5 by walking the cursor through the list; the VM was not started, stopped
or reset. All readings are in
[kln89-trainer-data/2026-12-06/report-session-8b-remarks.md](kln89-trainer-data/2026-12-06/report-session-8b-remarks.md);
the screenshots are in the maintainer's local library of trainer screenshots, `2026-12-06/session-8b-remarks/`,
outside the repository.)
- The user data of the check before was renamed in the VM (`user.dat.bak-2026-12-06` in `C:\kln89sim`), so the trainer
  started with fresh user data: `*User Data Lost` and `*User Data Base Lost` on the message page, and the fuel page of
  the start-up took `Ok?` only after a value was entered.
- **The trainer has no remark limit:** it stored 130 remarks (115 airports, all of the demo database but one, and 15
  user waypoints created on USR 0 for the purpose) and refused none. After the 100th and the 101st ENT no scratchpad,
  no `M` and no message appeared (a burst of 30 shots over 7.4 s after the 101st), and none in the entries after
  them.
- **A display defect of the trainer, tied to the length of the ident:** after the ENT that stores a remark of an
  airport with a three-character ident (more than 50 cases) or a user waypoint with a one-character ident (15 cases),
  that waypoint's APT 6 or USR 3 is never drawn again; entering it leaves the picture of the page before. The remark is
  stored (OTH 5 lists it) and the keys keep acting, so the "frozen unit" of the check before was the cursor state out of
  step with a stale picture; one CRSR freed it. Airports with a four-character ident (60 in a row) drew correctly. A
  five-character ident was not tried. The blank ident the check before saw on OTH 5 was most likely the dark phase of
  the cursor.
- **OTH 5's cell 19 holds the waypoint type, not the remark:** `A` for every airport, `U` for every user waypoint,
  although every remark was `A`. The list is sorted by ident over both types.
- **The trainer's program file `Kln89.exe` holds the texts** (read from the VM's disk image on the host, opened read
  only, not from the screen; no disassembly). Its message table, in alphabetical order beside `Airspace Alert` and
  `Altitude Fail`, holds `All Wpt Remarks Used` / `Delete on OTH 5 Page`, two lines of 20 characters, and its
  scratchpad table, two rows of six cells per entry, holds `Remrks` / ` Full ` beside `NoSuch` / ` Wpt  `, ` Used ` /
  `In Fpl` and `USR DB` / ` Full `. The string `OTH 4` occurs nowhere in the program, and `OTH 5` only in this message,
  so the guide's `OTH 4` in that message of appendix B is a leftover; the list of remarks is OTH 5 (3-66). The file
  does not tell whether the unit raises the scratchpad, the message or both at a full store, nor whether the trainer
  build can raise them at all. Every entry of the scratchpad table has two rows.
- **The maintainer's reading** (the design of session 8b, sections 3 and 4): the display defect and the missing limit
  are likely faults of the Windows port of the trainer, as its VNAV is, and no evidence against the guide, whose limit
  of 100 remarks holds. The unit shows both texts at a full store (his decision of 2026-12-07).
- Left behind: the trainer maximized on NAV 1, nothing active, no message; the trainer's user data with the 130
  remarks and the 15 user waypoints at N 0 E 0, and the user data of before kept as the backup named above.

**2026-12-06, session 8b of the KLN 89: NAV 2, the Save page, NAV 3, OTH 4 and the first page after a relaunch** (an
agent check of about 50 minutes of trainer time on the KLN 89 trainer; every screen read dot by dot; the VM was not
started, stopped or reset, and the trainer program was relaunched twice by the check. Cells are counted 0 to 22, the
status column is cells 0 to 5, the page area cells 7 to 22. All readings, with the cell maps, are in
[kln89-trainer-data/2026-12-06/report-session-8b-nav.md](kln89-trainer-data/2026-12-06/report-session-8b-nav.md); the
screenshots are in the maintainer's local library of trainer screenshots, `2026-12-06/session-8b-nav/`, outside the
repository. Observed unless marked.)
- **NAV 2, the Ref format:** row 0 `>PRESENT POSN` (`>` in cell 8, the title in cells 9 to 20), row 2 `Ref:` in cells 8
  to 11 and the nearest VOR's ident from cell 15, row 3 the radial in cells 8 to 10, the degree sign in 11, `Fr` in 12
  and 13 and the distance right-aligned with its unit (`168°Fr  6.8nm`). Without a position (N 0 E 0) the Ref read
  `_____` and row 3 `---°Fr ----nm`.
- **NAV 2's keys:** CRSR lands on the title (cells 9 to 20 underlined); CLR there toggles the Ref format and the lat/lon
  format (`N 43°00.00'` / `W 88°00.00'` in rows 2 and 3, the hemisphere letter in cell 10, the degrees in 12 and 13, the
  degree sign in 14, the minutes in 15 to 19, `'` in 20). The outer knob reaches `Ref` (cells 15 to 19) in the Ref
  format only. The format stayed after NAV 1 and back, after FPL 0 and back, and after the Save page.
- **NAV 2's Ref entered:** the first inner click gives `A` in cell 15 and the Ent prompt, and row 3 shows dashes while
  the entry is open; `OBK` was approved on VOR 1 (the ident reverse and flashing, the page id `VOR 1`, the page bar at
  VOR, the Ent prompt), and the second ENT returned to NAV 2 with `Ref:   OBK`, its radial and distance, and the
  cursor on Ref. The Ref held for 15 s with the cursor off; after NAV 1 and back it was the nearest VOR again. An
  airport as the Ref was not tried.
- **The status column** shows `------` in row 1 on every page but NAV 1 while nothing is active, and the active ident
  when one is (NAV 2, NAV 3, the Save page); NAV 1 shows the groundspeed there.
- **The Save page:** ENT on NAV 2 with the cursor off opens it, from both formats; ENT with the cursor on the title does
  nothing. Row 0 `Save WPT at` in cells 9 to 19, rows 1 and 2 the position, row 3 `WPT Id:` in cells 7 to 13 and the
  ident in 14 to 18, all five underlined, the cursor on and no cell reverse; the Ent prompt in status cells 0 and 1,
  flashing with the field; `*CRSR*`; no page bar. The program file holds `Save WPT at`, `WPT Id:`, `Overwrite:%5.5s?`
  and `SAV` (in its table of page group names).
- **The default ident** is the lowest free `USR##`: USR01 with none, USR02 after USR01 was saved, USR02 with USR01 and
  USR03 stored, USR04 with USR01 to USR03, USR01 again after it was deleted on OTH 4.
- **Editing the ident:** the first inner click puts `A` in cell 14 in reverse video with the rest blank; no fill-in on
  this page at any point. The outer knob walks the characters, and counter-clockwise from the first it goes to the mode
  field `Leg` (cells 3 to 5 underlined, the Ent prompt gone); clockwise from there it returns to the ident.
- **CLR** on the untouched default leaves to NAV 2 with the cursor off (after about 1 s); after an edit CLR restores the
  default, and a second CLR leaves. **CRSR** turns the cursor off and the page id becomes `SAV` (status row 3, cells 0
  to 2) on the same page; then ENT, CLR and the inner knob do nothing, the outer knob either way returns to NAV 2, and
  CRSR turns the cursor on again on the ident.
- **An ident a user waypoint has** (`A`) asks `Overwrite:A    ?` in row 3 (`Overwrite:` in cells 7 to 16, the ident in
  17 to 21, `?` in 22, cells 7 to 22 underlined; the text flashes and the underline stays) with the Ent prompt; CLR
  returns to `WPT Id:A`, ENT moves `A` to the position and shows its USR 1. Whether `A`'s remark survived was not
  checked. **A VOR's ident** (`BAE`) made a user waypoint of that name at once, without a question, a refusal or a
  Duplicate list.
- **After a save** USR 1 of the new waypoint shows with the cursor off, the page id `USR 1` and the page bar at USR; the
  knobs then walk the USR pages and the page types as usual.
- **NAV 3:** `Time  UTC  2222` (`Time` in cells 7 to 10, the zone 13 to 15, HHMM 18 to 21), `Depart     ----` (18 to
  21), `ETA ------ ----` (the ident from cell 11, dashes with none, the time 18 to 21), `Flight    --:--` (17 to 21). At
  a groundspeed of 60 kt `Depart` (HHMM) and `Flight     0:00` (H:MM) appeared at once; at 0 kt the flight time held
  0:01 for three minutes; at 60 kt again `Depart` kept its time and the flight time went on. The ETA shows `----` at
  0 kt. The trainer's clock ran slow (about 3.5 min in 4.5 min of host time); the threshold speed was not measured.
- **NAV 3's zone:** CRSR lands on the zone (cells 13 to 15 underlined), the only field; the inner knob changes it at
  once, without ENT and without the Ent prompt, every time of the page follows (UTC 2230 to GST 1930), and SET 2 shows
  the new zone.
- **NAV 3's ETA ident:** the Direct To waypoint with FPL 0 empty (`ETA OBK`), and the last waypoint of FPL 0 with a plan
  active, also during a Direct To to a waypoint of the plan (`ETA C29`); a Direct To off the plan shows its waypoint
  (`ETA LAIKE`).
- **OTH 4 with a user waypoint active** (a Direct To to USR02): the active arrow in cell 19 of its row, the ident in
  cells 13 to 17; a user waypoint in FPL 0 shows the plan number there (`0`). CLR on the active waypoint's row asks
  nothing: status rows 2 and 3 show `Active` / ` Wpt  ` in reverse video, steady, for about 4.4 s, and the row and the
  cursor stay. On the waypoint in FPL 0 CLR shows ` Used ` / `In Fpl` the same way, for about 5.5 to 6 s.
- **The first page after a relaunch** with a Direct To to a user waypoint active: NAV 1 with nothing active, never
  USR 1. With FPL 0 filled and the same Direct To: NAV 1 with the plan's first leg active (the Direct To dropped, the
  plan restored). The Initialization page's `WPT:` was blank both times. The NDB case was not run.
- Left behind: the trainer maximized on NAV 1, nothing active, FPL 0 empty, SET 2 at UTC; the user waypoints made by
  the check deleted again, but `A` moved to N 43°00.00' W 88°00.00' by the overwrite.

**2026-12-07, after session 8b of the KLN 89: the Direct To page's cursor and its blank field** (the maintainer's sim
check of the Direct To page, then an agent check of about 45 minutes on the KLN 89 trainer; every screen read dot by
dot, bursts of shots where a flash matters; the VM was not started, stopped or reset, and the trainer was not
relaunched. Cells are counted 0 to 22, the status column is cells 0 to 5; dot rows 0 to 8 of a text row, 8 the cursor's
underline. All readings are in
[kln89-trainer-data/2026-12-07/report-direct-to-cursor.md](kln89-trainer-data/2026-12-07/report-direct-to-cursor.md);
the screenshots are in the maintainer's local library of trainer screenshots, `2026-12-07/direct-to-cursor/`, outside
the repository. Observed unless marked.)
- **The maintainer's observation in the sim:** the unit's Direct To page could not turn its cursor off, and its blank
  field did not flash, where the trainer does both.
- **A blank field** (D-> on NAV 1 with nothing active, on SET 2, and after CLR on a VOR 1 default, all alike): the page
  id `*CRSR*`; each of the field's cells 11 to 15 shows the dash glyph on dot row 7 and the lit underline on dot row 8.
  In the dark phase of the flash the five dashes go dark together and the underline stays lit. No reverse video, no
  Ent prompt in either phase.
- **A default shown** (VOR 1, D->): as in session 8a, the ident in reverse video with the Ent prompt, both dark
  together in the dark phase.
- **CRSR on the Direct To page** turns the cursor off from a default, a blank field and a typed entry alike: the field
  shows five steady dashes (dot row 7 only, no underline, no reverse, nothing flashes), the default or the typed letter
  is dropped, status row 3 shows `DIR` in cells 0 to 2 with cells 3 to 5 blank, and there is no Ent prompt.
- **With the cursor off:** CLR and ENT do nothing (ENT starts no Direct To); D-> showed no visible change in three
  presses. CRSR turns the cursor on again, always on a blank flashing field. The knobs close the page and act on the
  page beneath: over NAV 1 inner right NAV 2, inner left NAV 4, outer right FPL 0, outer left ACT; over VOR 1 the inner
  knob either way VOR 2, outer right NDB 1, outer left APT 1; over SET 2 inner right SET 3. Turning back shows the page
  beneath, not the Direct To page.
- **The pulled inner knob** with the cursor off also acts on the page beneath (one click each way over VOR 1: the next
  VOR, and the other way the nearest VOR list). Medium confidence.
- **A side finding, not looked into:** the first inner click on a blank field and on a default gave `A` with no
  fill-in in this run, where the check of 2026-12-06 saw the fill-in after the first click on a default.
- Left behind: the trainer maximized on NAV 1, nothing active, the cursor off, the knob pushed, no message pending; a
  Direct To to Y78 found active was cancelled, the VOR pages left in the nearest VOR list. No user data changed.

**2026-12-07 (session 10, flight plan pages)** (an agent check of about 45 minutes on the KLN 89 trainer; every screen
read dot by dot, most from two shots in the flash; the VM was not started, stopped or reset, and the trainer was not
relaunched. Cells are counted 0 to 22, the status column is cells 0 to 5, the page area cells 7 to 22. Test plans of
`A`, `BAE` and `C29`, the aircraft standing 5.4 NM south of the user waypoint `A`, so `A` first or last chose the
nearest leg. All readings, with the cell maps, are in
[kln89-trainer-data/2026-12-07/report-session-10-fpl.md](kln89-trainer-data/2026-12-07/report-session-10-fpl.md); the
screenshots are in the maintainer's local library of trainer screenshots, `2026-12-07/session-10-fpl/`, outside the
repository. Observed unless marked.)
- **A full FPL 0 (20 en route) and the inner knob on a waypoint:** with waypoint 1 in use, as the Direct To target or
  as the FROM of the active leg 1->2, the unit refuses with `Fpl Is` / ` Full ` in reverse video over status rows 2 and
  3 for about 5 s; plan, cursor and page stay. With waypoint 1 not in use (leg 19->20 active, or an off-plan Direct To)
  it asks the make-room question over the whole page area: ` Delete 1 Wpt`, ` to Make Room`, `in Flight Plan`,
  `  Continue?` (`Continue?` in cells 9 to 17, underlined, flashing with the Ent prompt); ENT deleted waypoint 1 and
  opened the insert row with the last used ident pending. A numbered plan with 20 asked the same question. The rule
  "refused when the waypoint to delete is in use" is a reading of five runs, not seen stated anywhere (medium). Not
  tried: a Direct To to a later plan waypoint, OBS mode.
- **CRSR on FPL 0:** an empty plan puts the cursor on the blank row 1 (`1:_____`, cells 11 to 15); a plan with
  waypoints on the column label (`>` in cell 19, the label in cells 20 to 22, the label text flashing, the `>` steady),
  also with the list scrolled (it stays scrolled with the cursor off and on) and with an off-plan Direct To; in OBS mode
  on the OBS course in the status column.
- **The outer knob:** on FPL 0 `Leg`, row 1, the label, row 2, ... the last row, no wrap; the label is the stop after
  the top visible row (scrolled to 5 at the top, counter-clockwise from 6 gave the label, then 5). On a numbered plan
  `Use?`, the whole header, row 1, the label, row 2, ... the last row. Clockwise the cursor goes down to screen row 2 and
  then the rows above scroll; screen row 3 keeps the last waypoint until the cursor reaches it, on both pages.
- **Cursor off:** a numbered plan shows the header, rows 1 and 2 and its last waypoint (20 waypoints); with three only
  rows 1 to 3; with two a blank `3:_____` row under them. FPL 0 shows three rows and the last waypoint (20 waypoints),
  and with three or fewer the blank end row under them (`4:_____` with three, down to `2:_____` with one); with a Direct
  To to waypoint 1 row 0 is empty but for the label. The inner knob pages through FPL 0 to FPL 25 and back to FPL 0.
- **Cells:** cell 7 the leg symbols (FROM and TO) or the Direct To's active arrow, the number right-aligned in cells 8
  and 9, `:` in 10, the ident in 11 to 15, the value right-aligned to cell 22; the label sits on the top waypoint row
  (row 0 on FPL 0, row 1 under a numbered plan's header) and hides that row's value. `Use? Inverted?` cells 7 to 20,
  `Copy FPL 0?` and `Delete FPL?` 7 to 17. CLR on the label (not the inner knob) cycles `Dis`, `ETE`, `UTC` (the ETA
  under the zone's name), `Dtk`, in OBS mode `OBS` in place of `Dtk`; the choice stays. Beside the active TO the
  distance to go, the ETE (`0:04`), the ETA (`1839`) and the leg's DTK (`282°`), later rows cumulative; four-digit
  distances fit (`1006`); at 0 kt `--:--` and `----`. Rows before the active TO, the FROM included, show nothing. An
  off-plan Direct To in Leg mode gives `----` in every row; a numbered plan's `Dis` runs from its waypoint 1.
- **ACT scan with the pulled knob:** it runs over the whole plan, waypoints before the active one included, and wraps
  both ways (20 to 1, 1 to 20); an off-plan Direct To target sits between the last waypoint and waypoint 1.
- **OBS mode with an off-plan Direct To:** the FPL 0 column is blank in every choice, not dashed.
- **`Delete FPL?` on FPL 0** (cursor off, CLR; the rows move down one and the label goes to row 1): with a plan leg
  active, ENT leaves nothing active (`--.-nm`, `------`, NAV 1 `FLAG`, `DTK ---°`); with a Direct To to a plan waypoint
  active, the Direct To stays (NAV 1 the Direct To to `BAE`).
- **`Copy FPL 0?` then `Use? Inverted?`:** the copy turns the cursor off on the numbered plan; ENT on the inverted
  header shows FPL 0 with the cursor off, the inverted plan in it, the nearest leg active and the Direct To dropped.
- **Follow-up, the same session: the underline of the flashing prompts.** On `Use?`, on the whole `Use? Inverted?`,
  on `Copy FPL 0?`, on `Del A     ?`, on `Delete FPL?` and on the room question's `Continue?` the underline goes dark
  together with the characters in the dark phase: every dot of the field, the underline row included, is off, and both
  come back together (bursts of 10 to 12 frames about 0.17 s apart, 2 to 4 dark frames each; `Continue?` and
  `Delete FPL?` from the frames of the main check). The other header cells stay lit while only `Use?` flashes. This
  differs from the column label, whose underline stays lit while its text goes dark, and from a blank ident field
  (2026-12-07, Direct To page), whose underline stays too.
- **Follow-up: the inner knob on the ETA choice of the column** (cursor on `>UTC`): one click right changed the label
  to `GST` and the system time zone with it (SET 2 `TIME 1552:10 GST`, `Greenland Std`); one click left brought `UTC`
  back (SET 2 `1852:30 UTC`). On `Dis`, `ETE` and `Dtk` the inner knob does nothing.
- **Follow-up: the cell 7 symbols on FPL 0**, dot rows 0 to 8 of the text row (8 the underline row), dot columns 1 to
  7: the FROM mark is a corner opening down, `.......` x4, `.#####.`, then `.#.....` x4 (its stem runs to the bottom
  of the row); the TO mark continues the stem from the top and ends in an arrowhead pointing right: `.#.....`,
  `.#.....`, `.#.#...`, `.#.##..`, `.#####.`, `...##..`, `...#...`, `.......`, `.......`. The active arrow of a Direct To
  to a plan waypoint: `.......`, `.......`, `...#...`, `...##..`, `######.`, `...##..`, `...#...`, `.......`,
  `.......`; the rows around it have nothing in cell 7.
- Left behind: the trainer maximized on NAV 1, Leg, cursor off, knob pushed, the Direct To to `A` active again as
  found, a message pending; FPL 0 and FPL 1 to FPL 25 empty as found, SET 4 disabled as found, no user waypoint added.
  Changed: the position, moved by a short 999 kt run to N 42°57.91' W 88°17.84', heading 295° (found at
  N 42°54.58' W 87°59.47', 282°).

**2026-12-08 — NAV 4 map (session 12)** (an agent check of about three hours on the KLN 89 trainer; every screen read
dot by dot on the 161 x 40 grid; the VM was not started, stopped or reset, the trainer was restarted once on purpose.
Test plan `BAE A KENW BAE` around the user waypoint `A` (N 43°00' W 88°00'), positions typed on SET 1, flights at about
1000 kt. Dot columns 0-160, dot rows 0-39. All readings, the AUTO table and the dot dumps are in
[kln89-trainer-data/2026-12-08/report-session-12-nav4.md](kln89-trainer-data/2026-12-08/report-session-12-nav4.md); the
screenshots are in the maintainer's local library of trainer screenshots, `2026-12-08/nav4/`, outside the repository.
Observed unless marked.)
- **Geometry:** the map is dot columns 49-160, all 40 rows. North up the aircraft diamond is centered on column 105,
  row 20, also in flight, and R NM = 20 dots both ways (range = aircraft to the top edge; no correction for the taller
  dot rows). DTK up and TK up put the aircraft at row 29 with R = 29 dots, turned by the true course. Measured with
  known coordinates at ten ranges.
- **Ranges:** `AUTO` 1 2 3 5 7 10 12 15 17 20 25 30 40 60 80 100 120 160 240 320 500, wrapping through `AUTO` both
  ways; in km `AUTO` 2 4 6 9 13 18 22 28 32 37 46 55 75 110 150 185 220 300 440 600 925, labels of the same NM scales.
  With the cursor on, the value is right-aligned in cells 7-10 (underline dot row 39, columns 49-76); otherwise
  left-aligned from cell 7, AUTO not marked. AUTO picks neither the distance's next range nor a fixed ratio; the
  readings fit the smallest range showing the active and the next FPL 0 waypoint a few dots inside the edges
  (inferred), and it did not follow plan edits at GS 0.
- **Lines:** Bresenham, center to center, cut one dot short by a dark ring around every symbol. With a plan leg active
  all FPL 0 legs are drawn, flown ones too, the active one from its FROM waypoint. A Direct To draws its line from where
  it was made (also in flight) plus the legs after its target; off the plan no plan leg is drawn.
- **Labels:** small font, diagonal to the symbol (up-right, up-left or down-left seen; one dark row and column between);
  each erases a one-dot box, so the later label cuts the earlier; clipped at the map's edges. Above the aircraft always
  an upper corner, below a lower one; left or right not resolved. `C` is 3 dots wide on the trainer, unlike
  `map.glyphs`; the other letters and digits seen match.
- **Status column:** distance, active ident, mode, and row 3 cycling with CLR through `kt`, ETE (`0:01`, `:58`),
  cross-track (`0.00` and a filled right arrow) and a narrow `DTK` with three digits; no page id, no `*CRSR*`.
- **Cursor:** lands on the range; stops `Leg`, row 3, `Menu?`, range, no wrap. CLR on the range, on `Menu?` or with the
  cursor off toggles a declutter (VOR and airport symbols and labels off, no indicator, lost on leaving NAV 4 and by
  opening the menu).
- **Menu:** `SUA`, `VOR`, `APT` (`off` by default) and N up / DTK up / TK up (no HDG); with the cursor elsewhere the
  orientation line shows `095°` or `---°`. CRSR closes it, CLR closes it to `Menu?` and toggles the declutter, a pulled
  knob closes it. TK up at GS 0 shows no map at all.
- **Scan:** the pulled knob shows the ident in cells 17-21 of the bottom text row (it erases cells 17-22 there), starting
  on the active waypoint and wrapping through FPL 0 with an off-plan target after the last; the map does not change; D->
  takes the scanned waypoint.
- **Kept over a restart:** range, orientation, VOR and APT, row 3's choice; SUA went back to off (the demo data base has
  no SUA), the declutter was lost.
- Left behind: NAV 1, NAV 4 back to AUTO, north up, all off; SET 8 `nm-kt`, SET 4 disabled, FPL 0 empty and the Direct
  To `A` as found; the position moved to N 43°00.00' W 88°10.00', heading 257°.
- **Follow-up, the same day** (about two hours more; readings in the report's section "Follow-up"):
  - **Label corner:** for a single waypoint the label faces away from the aircraft: up when the symbol is at least one
    dot row above the aircraft's row, down when level or below; right when on the aircraft's column or right of it,
    left otherwise. A label whose corner would overlap an earlier label flips left/right (`KMWC` and `LJT` side by
    side); labels and symbols are drawn in plan order, the aircraft last. `KENW` at (+8, -11) going down-left stays
    unexplained.
  - **VOR and APT on draw the nine nearest** of each type, the NRST lists (`MSN`, 64 NM away and inside the map, was
    not drawn); for airports consistent but not proven.
  - **`Menu?`, the range field and the open menu erase the map under their cells** (cells 7-11, 7-10 and 7-13; the
    cursor-off range only under its text).
  - **Cross-track:** `0.60` (two decimals) under 1 NM, ` 2.1` and `14.4` (one decimal) above; the arrow points to the
    course (left arrow when right of it). ETE ` 2:12` (hours:minutes) at 60 kt; `--:--` at 20 kt and below.
  - **Ent prompt** for `Menu?` in status row 2, cells 0-1, once the message was read. In OBS mode CRSR on NAV 4 lands
    on the OBS course.
  - **TK up below a valid track** (1 and 2 kt: the unit shows `0kt`, `TK ---`): blank map, and NAV 4 drops out of the
    page cycle (NAV 3 -> NAV 1, the NAV group skipped by the outer knob) until the track is valid (10 kt).
  - **AUTO** steps down to a range once the waypoint lies within 43 dots right of the aircraft (2.15 R, column 148;
    measured at 10.7 NM -> 5 and 6.4 NM -> 3 flying toward `A`) and keeps a range to a wider limit; the map follows a
    range change a frame or more late.
  - Left behind as found: NAV 1, Direct To `A`, FPL 0 empty, position N 42°57.97' W 88°18.09', heading 295°, GS 0;
    NAV 4 AUTO, north up, all menu items off, row 3 on groundspeed; knob pushed, a message pending.

**2026-12-08, session 13 of the KLN 89: Leg and OBS mode, the CDI scale and the magnetic variation** (an agent check
of about 2 h 15 min on the KLN 89 trainer; every screen read dot by dot, each state from two to eight shots because
the cursor flashes, the deviation bar sampled on the dot grid; the VM was not started, stopped or reset, the trainer
was relaunched once on purpose. Cells are counted 0 to 22, the status column is cells 0 to 5, the page area cells 7 to
22. The active waypoints were the NDB `CLI`, the VOR `BAE`, `KMWC`, `C29` and the user waypoints `A` and `B` (`B` at
N 0° E 0°, 5331 NM away). All readings, with the screen dumps, are in
[kln89-trainer-data/2026-12-08/report-session-13-obs.md](kln89-trainer-data/2026-12-08/report-session-13-obs.md); the
screenshots are in the maintainer's local library of trainer screenshots, `2026-12-08/session-13-obs/`, outside the
repository. Observed unless marked.)
- **OBS pressed in Leg mode** puts the cursor on the OBS course in status cells 3-5, with `*CRSR*` as page id, from
  every ordinary page, with the cursor off or on a page field: NAV 1, NAV 3, VOR 1, SET 2, FPL 0 (high). Exceptions:
  on the Direct To page and on the NEAREST menu the mode changes but the cursor stays on the page's field (the course
  not underlined); on the message page OBS closes it and the page beneath comes back with the cursor on the course; on
  the Duplicate Waypoint page the course and the list row are both drawn underlined (a drawing mix-up, probably a
  trainer defect). An open ident entry stays drawn: on VOR 1 the typed `C` stayed as an unknown ident; on FPL 0 the
  pending `A` stayed, but the outer knob and ENT were dead until CRSR or OBS dropped the entry (twice; inferred a
  trainer defect).
- **OBS pressed in OBS mode** (back to Leg): with the cursor on the course the cursor goes off; with the cursor off it
  stays off; with the cursor on a page field it stays there (NAV 1 line 4, NAV 3 zone, VOR 1 ident, NEAREST, NAV 4
  row 3) except on FPL 0, where it went off from row 1 and from the `>Dis` label (4 of 4) (high).
- **CRSR in OBS mode** lands on the course on every page tried: NAV 1, NAV 2, NAV 3, VOR 1, APT 1, SET 2 (in Leg the
  date), OTH 1, OTH 2, OTH 4, CAL 1, ACT 1, FPL 0, NAV 4. The outer knob clockwise from the course goes to the field
  that follows `Leg` in Leg mode (NAV 1 line 2, NAV 2 `>PRESENT POSN`, NAV 3 zone, VOR 1 and APT 1 ident cell 8, SET 2
  date, OTH 2 SV field, OTH 4 first row, CAL 1 `Wpt`, FPL 0 row 1 (read on a page at its top; the top row, see 2026-12-28)); on OTH 1 and ACT 1 of an airport it stays.
  Counter-clockwise from the course the cursor stops (high).
- **The course field:** three digits, zero padded (`009`), no degree sign; the digits flash and the underline stays.
  The inner knob pushed and pulled steps 1° per click; CLR and ENT do nothing. On `Leg` (Leg mode) the inner knob,
  pulled or pushed, CLR and ENT do nothing; `Leg` flashes the same way (high). NAV 1's Leg-mode `DTK` is blank padded
  (`DTK  66°`), unlike the course.
- **NAV 1 in OBS mode:** line 1 the active arrow (cell 15) and the ident, the Direct To symbol (cell 14) gone; line 3
  blank in cells 7-15, `TK` 16-17 (figure 4-120 confirmed); line 4 cycles `To`, `Fr` (the reciprocal), `Vnv Off` as in
  Leg (high).
- **NAV 4 in OBS mode:** the map draws the OBS course line through the active waypoint across the whole map and no
  plan leg (turning the course turned the line; high). Status row 3 cycles groundspeed, ETE, cross-track and back:
  the `DTK` choice is skipped (two full cycles, high), and a row 3 left on `DTK` shows the groundspeed after OBS (one
  run).
- **D-> twice:** in Leg mode the title stays `DIRECT TO:` (three presses). In OBS mode every D-> toggles `DIRECT TO:`
  and `ACTIVATE:` (cells 9-17), also with the cursor off. ENT on a blank `ACTIVATE:` field returns to the page beneath
  with nothing changed. CRSR turns the cursor off as on the Direct To page (dashes, status row 3 `DIR`). ACTIVATE works
  for a waypoint not in FPL 0 (KMWC with FPL 0 empty): one ENT, straight to NAV 1, the true course kept (high).
- **SET 2 `Mag Var`:** `>Auto` with `>` in cell 16 and `Auto` 17-20; manual `> 0°E`, `>12°W`: the value right aligned to
  cell 18 and blank padded, the degree sign 19, `E`/`W` 20. CLR toggles Auto and manual and acts at once; manual comes
  back with the last manual value. An entry opens on the first inner click as `0_°_` (tens in reverse, 0 to 9, 9 wraps
  to 0), the outer knob goes on to the ones (first click 0) and to `E`/`W` (first click `E`); the value applies only at
  ENT (the course did not move during the entry), and ENT drops the cursor focus (the known defect of 2026-10-11).
  Messages, lasting (steady `M` after reading, flashing before): a nonzero manual value `*Nav Data Referenced To` /
  ` User-Defined Mag Var`; manual 0 replaces it with `*Nav Data Referenced` / ` To True North`; back to Auto removes the
  message at once. With a manual value and a VOR active in OBS mode the course used the VOR's published variation and
  the page listed `*Mag Var for Published` / ` VOR Being Used` alone (high, one run each).
- **`*OBS Waypoint > 200nm`** came at once with OBS mode on a waypoint 5331 NM away (ACTIVATE in OBS, and OBS pressed
  with a Direct To active), as a lasting message (steady `M` after reading), and went at OBS back to Leg. The 200 NM
  threshold itself was not approached.
- **CDI scale:** the inner knob on `>CDI Scale:5.0nm` steps 5.0, 1.0, `.30` clockwise and wraps both ways; in km `9.3`,
  `1.9`, `.56`. The choice is kept over OBS on and off, a Direct To and page changes; a relaunch came back at 5.0, but
  the same relaunch also brought back km units set earlier and dropped the Direct To, so "not kept" is low-medium.
  `Fly R 0.14nm` stayed the same at every scale; the bar stood +0.5, +4.5 and +15.5 dot columns right of the center at
  5.0, 1.0 and 0.3, against +1.0, +4.9 and +16.3 for full scale at the fifth dot (five dots 7 columns apart each side).
- **A full FPL 0 in OBS mode:** with waypoint 2 active the inner knob on a row asked the make-room question; with
  waypoint 1 active it showed `Fpl Is` / ` Full ` (one run each; the in-use rule of session 10 holds, with the active
  waypoint the only one in use in OBS mode, inferred).
- **`No Act Wpt`:** `No Act` / ` Wpt  ` in reverse video over status cells 0-5 of rows 2 and 3, steady, about 3.6 s or
  more; the second OBS press silent (as 2026-11-25).
- **`Leg` as a cursor stop (Leg mode):** reached by the outer knob counter-clockwise on NAV 3, OTH 2, CAL 1, ACT 2 of an
  airport, USR 1 and USR 0; OTH 1's only stop. Not reachable on the Duplicate Waypoint page (the knob stops at row 1)
  nor on the approval page after ENT on an ident, where the outer knob left the page and dropped the Direct To (Leg and
  OBS mode). The SID/STAR waypoint type question was not tried (the demo database raises none, 2026-11-01).
- Side readings: `CLI` is an NDB; a pending `*GPS Course is` message was recomputed when the variation changed (2° to
  355°); in OBS mode the FPL 0 `Dis` column shows only the active waypoint; autofill after the first character again
  failed in several entries (2026-12-07).
- Not seen: the ones digit's wrap and the outer knob counter-clockwise in the Mag Var entry, the 200 NM threshold, a
  clean relaunch check of the CDI scale.
- Left behind: the trainer maximized on NAV 1, Leg, cursor off, knob pushed, the Direct To `CLI` active, FPL 0 empty,
  Mag Var Auto, CDI scale 5.0, SET 8 `nm-kt`, NAV 4 at 160, north up, row 3 on groundspeed, as found. Changed: no
  message pending (the found one was read), SET 1 heading 005 (found 355); FPL 0 was filled and emptied again, and the
  user waypoint `BAE`, created for the Duplicate Waypoint page, was deleted again.
- **Follow-up, the same day** (about 75 minutes more after the relaunch; readings in the report's section "Follow-up";
  screenshots in `2026-12-08/session-13-obs-followup/`; GS 0, `Auto` against a manual 20° E, the local `Auto` value
  about 5° W):
  - **A manual variation moves every bearing, course and radial by the difference** (NAV 1 `DTK`, `To` and `Fr`, the
    `To` and `Fr` of NDB 2 and USR 1, the `To` of VOR 2, FPL 0's active `Dtk`, the SET 1 heading, and the radial of
    INT 2 and USR 2 from an airport Ref, by the difference to the `Auto` value at the Ref). **Anything that belongs to
    a VOR stays:** VOR 2's `Fr` radial and `Mag Var` line, NAV 2's radial from a VOR, the INT 2 and USR 2 radial from a
    VOR Ref. APT 4's runway numbers stay (high). `TK` was not read (GS 0).
  - **FPL 0's `Dtk` of the later legs was not recomputed at a variation change**, only the active row; the later rows
    changed at the next plan edit and then stayed through a change back to `Auto`, 30 s and a page change (inferred:
    computed at a plan change; whether that is the unit or a trainer defect is open).
  - **No `GPS Course is` message from OBS mode:** a Direct To in OBS mode (course 279 -> 017), ACTIVATE, a quick 25°
    turn of the OBS course, and OBS -> Leg on the TO side (DTK 281 -> 301) and on the FROM side (re-oriented onto an
    FPL 0 leg) raised none; a Leg-mode Direct To right after did (high).
  - **FPL 0's column in OBS mode:** only the active waypoint's row has a value in `Dis`, `ETE`, `UTC` and `OBS` (the
    OBS course); the later rows are blank, not dashed; Leg mode fills them (high, at GS 0). In OBS mode the FROM mark
    is gone and the active row has the Direct To's arrow.
  - Left behind as found: NAV 1, Leg, Direct To `CLI` with its message pending, FPL 0 empty, Auto, CDI 5.0, nm, SET 1
    GS 0 heading 355.

**2026-12-09, session 14 of the KLN 89: the ALT button, ALT 1, ALT 2, NAV 1's VNAV line and SET 9** (agent check for session 14, the ALT button, ALT 1, ALT 2, NAV 1's VNAV line and SET 9; the KLN 89
trainer, read dot by dot; about 110 minutes; the VM was not started, stopped or reset, the trainer was relaunched
once; all readings in [kln89-trainer-data/2026-12-09/report-session-14-alt.md](kln89-trainer-data/2026-12-09/report-session-14-alt.md),
screenshots in the maintainer's library, `2026-12-09/session-14-alt/`)
- **The ALT button** (high): from any page ALT, ALT, ALT gives ALT 1, ALT 2 and the page you came from, with its
  cursor state as it was. ALT 1 always opens with the cursor on the baro, ALT 2 on the selected altitude, wherever the
  cursor was before. ALT on the Direct To page or the NEAREST menu drops them (the third ALT returns to the page
  beneath); NRST from an ALT page and CLR return to the page beneath; D-> and MSG return to the ALT page; OBS stays on
  it (session 13's rule). With the cursor off the inner knob toggles ALT 1 / ALT 2 and the outer knob leaves through
  the page underneath (OR to FPL 0, OL to ACT 1 from NAV 1); CLR and ENT do nothing; CRSR lands on the first field
  (ALT 2: the indicated altitude while Inactive). `Leg` is a stop on both pages. The status column shows the active
  waypoint ident in row 1 (`------` with none).
- **ALT 1** (high): the baro is one value, 0.01" (1 mB / hP) per click, at once, no ENT; 22.00" to 32.99" (745 to
  1117 mB), wrapping both ways. ESA `-----ft` with nothing active (after a short lag), a value with a Direct To.
- **ALT 2 fields** (high): indicated and selected altitude 100 ft per click, whole values, floor 0, no ENT; the
  indicated altitude loses its colon and is no stop while VNAV runs. The waypoint is a selector from the active
  waypoint over the later FPL 0 waypoints, stopping at both ends; blank but a stop with nothing active. Offset 1 NM,
  -99 to +99 without wrap, the positive end capped by the next leg (+91 with a 92.2 NM leg; medium, one leg). GS 1 kt,
  floor 0. VS 100 fpm, 0 to -9900, no positive values; turning it to 0 ends VNAV. ENT and CLR do nothing anywhere.
- **Required VS rounds to the nearest 100 fpm** (high: the step from -0100 to -0200 fell between 149 and 151 fpm),
  not truncated as read on 2026-11-27. A GS change rescaled the VS and kept the start point (the trainer holds the
  angle; whether the unit does is open).
- **Status texts** (high): `Vnv Inactive`, `Vnv Armed` (start more than 60 minutes away: 59:55 was still a countdown),
  `Vnv in 09:17` (zero padded), `Vnv Alt 04500'`. NAV 1 line 4: `Vnv Off`, `Vnv Armed`, `Vnv  9:17` (blank padded, no
  `in`), `Vnv  4500` / `Vnv 10500` (no apostrophe).
- **SET 9** (high): `Altitude` / `Alert: OFF`; with ON, `Warn: ±200ft` (200 to 900 by 100, wrapping) and `Volume: 00`
  (00 to 99, wrapping); with OFF only `Alert`; all at once, ENT does nothing.
- Not seen: the tops of the altitude and GS ranges, the alert itself (the trainer has no altitude input), the VNAV
  alert text.
- Left behind: as found (NAV 1, Leg, Direct To `CLI`, FPL 0 empty, baro 29.92", units inches / ft / nm-kt, SET 9
  OFF, ALT 2 all 0), except that the found message was read.

**2026-12-09 — NAV 4's scan field flashes** (the maintainer's own check on the trainer, during a sim check of the
KLN 89; no screenshots in the library)
- While the inner knob is pulled on NAV 4, the waypoint ident of the scan field flashes, and its underline stays lit,
  as on a data field with the cursor (checked a second time for the underline). The check of 2026-12-08 had recorded
  no flash.

**2026-12-09, session 15 of the KLN 89: the calculator pages CAL 1 to CAL 8** (an agent check of about two hours on
the KLN 89 trainer, by mouse, every screen read dot by dot; the VM was not started, stopped, reset or paused, the
trainer was relaunched three times; all readings with the cell maps in
[kln89-trainer-data/2026-12-09/report-session-15-cal.md](kln89-trainer-data/2026-12-09/report-session-15-cal.md),
screenshots in the maintainer's library, `2026-12-09/session-15-cal/`)
- **CAL 1** (high): Wpt mode `>Wpt  Fr>OBK` / `  1° To>GRB` / ` 140nm ESA 3500'` / ` 021kt ETE 6:41`; an empty ident is
  `_____`. Fpl mode `>Fpl:  1 OBK` / `      To GRB`, no bearing. The bearing is magnetic; the distance whole NM in four
  cells (`5328nm`); the ETE rounded to the minute, one hour digit, `-:--` above 9:59 and at GS 0. Cursor: `Leg`,
  `Wpt`/`Fpl`, then Fr, To, GS (Wpt) or the plan number, GS (Fpl). CLR toggles `Wpt`/`Fpl`, the inner knob does nothing
  there. Plan 0 to 25 and GS 000 to 999 wrap, at once. Fr and To are ident entries with the approval page; CLR puts
  `P.Pos` in, CLR again brings the ident back; P.Pos follows the aircraft. FPL 0 counts the whole plan from its first
  waypoint, also with a leg active or a Direct To to its waypoint. A plan of none or one waypoint dashes everything;
  P.Pos to P.Pos or one ident twice gives `---°`, `   0nm` and the ESA dashed.
- **CAL 1 and CAL 2 share** the `Wpt`/`Fpl` choice, the plan number, Fr, To and the GS, both ways (high).
- **CAL 2** (high): `021kt To>GRB` / `FF:999 Res:000` / `Fuel Req  6672`; cursor Fr, GS, To, FF, Res. FF and Res 000 to
  999 wrapping. Fuel Req is the ETE in exact hours times FF plus Res, to the nearest unit, `----` above 9999, at GS 0
  and without a trip.
- **CAL 3** (high): `Time  UTC  1520` / `Alarm at:  1522` / `      in:  0:02` / `Elapsed    0:39`. The zone is the
  system zone (SET 2 follows). No alarm shows `----` / `-:--`; the first click on the hours sets now plus one hour, on
  `in` `1:00`; `at` and `in` are one value, at once; `in` 0:00 to 9:59, its minutes wrap without carry, and it counts
  down. At the time the message `*Timer Expired` comes with the flashing `M`; afterwards `in` reads `-:--` and the
  alarm time stays. CLR clears no alarm; an alarm at the current minute raised nothing (medium). `Elapsed` is a stop,
  h:mm, and CLR resets it to `0:00` (it then steps with the clock minute, medium).
- **CAL 4** (high): `Ind:` five cells, 100 ft a click, -9900 to 99900, wrapping, sign `-0100`; `Baro:` 0.01" a click,
  its own, not ALT 1's (range not walked); `Prs` is Ind plus the ISA pressure altitude of the baro, to the nearest
  100 ft (medium-high).
- **CAL 5 and CAL 6** (high): one `Prs` of their own, 100 ft a click with CAL 4's range, overwritten by CAL 4's result
  whenever CAL 4 is shown; one `Temp`, a sign cell `0`/`-` and a two-digit block 00 to 99 wrapping; `Den` the ISA
  density altitude to the nearest 100 ft (-11300 shown cut to `-1130`, medium). `CAS:` 000 to 999 wrapping; `TAS`
  truncated to the knot in the normal range; extremes follow no standard formula.
- **CAL 7** (high unless noted): its own `TAS:`, overwritten by CAL 6's TAS whenever CAL 6 is shown; `Hdg:` magnetic;
  `Headwind` / `Tailwind` is the GPS groundspeed minus the TAS, not the component along the heading (medium-high); the
  wind line `277°True 046kt` from the triangle against the GPS track and groundspeed, live while flying; GS 0 gives the
  TAS on the nose.
- **CAL 8** (high): ident `GRB`, `21 JUN 00  GDT`, `SUNRISE   0807`, `SUNSET    2341`; cursor waypoint, date, zone. With
  nothing entered the destination or the active waypoint; the date is an entry that applies at ENT; the zone is CAL 8's
  own (SET 2 unchanged). The year 26 became `00`, the trainer's year 2000 defect.
- **Units** (medium-high): metric shows `260km`, `ESA 1070m`, the GS in whole kph, and the page computes from the
  rounded kph (ETE `6:40` for `6:41`); CAL 4's Ind steps 10 m and the baro 1 mB.
- **A relaunch keeps** (high): the CAL 1 and CAL 2 set (choice, plan number, Fr with the ident behind `P.Pos`, To, GS),
  FF and Res, CAL 4's Ind and baro, the CAL 5/6 Prs and Temp as their own values, CAS, CAL 7's own TAS and its Hdg. It
  **resets** the CAL page (back to CAL 1), the alarm, the elapsed time and CAL 8's waypoint, date and zone. A metric
  excursion before a relaunch spoiled CAL 4 and SET 8 (a trainer defect); a second run without it was clean.
- On the way: **SET 9's `Alert` came back OFF at every start**, set ON before; a `*User Data Lost` was pending after one
  relaunch with all data kept (which start raised it is unknown).
- Not seen: the CAL 4 baro range, a plan of three or more waypoints, an off-plan Direct To in Fpl mode, the edges 9:59
  and 9999, ENT on the alarm, `Elapsed` above 9:59, `Never`, anything without a fix, `Leg` as a stop on CAL 2, 5, 6
  and 7 (it is one on CAL 1, 3, 4 and 8).
- Left behind: as found (NAV 4, Direct To `02OBK`, the plans empty, SET 8 inches / ft / nm-kt, SET 9 ON), except the
  knob pushed in (found pulled), CAL 1 Fr and To on `OBK` (an ident field cannot be emptied), the SET 1 heading 5°
  (318 before, reset by a relaunch) and a `user` data file in the trainer's folder.

**2026-12-09, session 15 of the KLN 89: SET 9 and the other settings over a relaunch** (an agent check of about 60
minutes and a follow-up on the KLN 89 trainer, by mouse, read dot by dot; the VM was not started, stopped, reset or
paused, the trainer was relaunched eight times; the readings in
[kln89-trainer-data/2026-12-09/report-session-15-set9.md](kln89-trainer-data/2026-12-09/report-session-15-set9.md),
screenshots in the maintainer's library, `2026-12-09/session-15-set9/`)
- **SET 9 keeps everything** (high): `Alert` ON and OFF, `Warn` and `Volume` came back as set over three relaunches
  (once `Warn` came back a step higher than shown at the close, low). The OFF of the check before was not reproduced;
  that check had spoiled the trainer's saved data with a metric excursion.
- **Kept over a relaunch** (high): SET 2's zone and its manual variation, SET 4, SET 5, SET 6, SET 7's SUA alert and
  buffer, SET 10's alert voltage, SET 11's minimum brightness, and NAV 4's range, orientation, layers and row 3. The
  trainer has no SET 12. SET 11 labels its value 4 `4 Default`.
- **The variation's message after a relaunch** (high): with the manual variation kept (`7°E` on SET 2), the start shows
  no `M` and MSG shows ` No Message`, also when the message was still unread at the close. Switching to a manual value in
  a running session raises `*Nav Data Referenced To User-Defined Mag Var` at once.
- **A value set by a knob just before the close is not always the value kept** (twice: the zone and `Warn` came back
  one click back or ahead): read a kept value after a relaunch, not before the close.
- Trainer defect: NAV 4 in DTK up with nothing active stops redrawing while the cursor is off.
- Left behind: every value as found (SET 2 UTC and Auto, SET 9 ON ±200 00, NAV 4 AUTO, N up), the trainer at the
  take-home WARNING page as found.

**2026-12-09, session 16 of the KLN 89: the fuel, air data and software pages, the Fuel on Board page and SET 3** (an
agent check of about 50 minutes on the KLN 89 trainer, by mouse, read dot by dot; the VM was not started, stopped, reset
or paused, the trainer was relaunched three times; the readings in
[kln89-trainer-data/2026-12-09/report-session-16-oth.md](kln89-trainer-data/2026-12-09/report-session-16-oth.md),
screenshots in the maintainer's library, `2026-12-09/session-16-oth/`)
- **The trainer has the fuel and the air data pages** (high): OTH 1 to OTH 12, the inner knob wrapping OTH 12 ↔ OTH 1.
  OTH 7 has two screens, both `OTH+7`; backward the knob enters it on screen 2. The fuel pages are OTH 7 to 10, the air
  data pages OTH 11 (`TAS`, `Mach`) and OTH 12 (`SAT`, `TAT`, `Prs`, `Den`). After a relaunch the OTH group opened on
  OTH 1 (medium).
- **The trainer feeds no fuel flow and no air data** (high): every computed value stays dashed, also flying with a
  Direct To. The formats of the values, GS 0, negative and large values could not be read. Dash layouts: `Fuel Req`,
  `Ldg Fuel OB`, `Extra Fuel` `-----` in cells 18-22, `Endurance  --:--`, `Range     ----nm`, `NM/` and `----`, OTH 9
  and 10 one total `-----` in row 3 (the single layout, medium), `TAS ---kt`, `Mach ----`, `SAT ---°C`, `Prs -----ft`.
- **The fuel unit is blank everywhere** in this trainer (no `GAL` on OTH 7, after `NM/`, before `/HR`, on the start-up
  page) (high; an unconfigured unit, inferred).
- **OTH 6** (high): `   SW REVISION` / `  Host  t07` / `  Rcvr   --` / `  DB    014`.
- **OTH 7 row 0** (high): the destination in cells 8-12, the last waypoint of FPL 0 or the off-plan Direct To waypoint,
  with the active arrow in cell 7 only when it is the active waypoint (` D104G` behind an active `C29`, `→C29`,
  `→ADAME`); ` -----` with nothing active and FPL 0 empty. Screen 2 shows the same row 0. The labels are `Fuel OB:`
  (with the colon), `Fuel Req`, `Ldg Fuel OB`, `Fuel Reserv:`, `Extra Fuel`.
- **`Fuel OB:`** (high): CRSR lands on the value (not on `Leg`); stops `Leg` and the value. The inner knob turns the
  whole value by 1 from the value shown, 0 to 9999, wrapping both ways; right-aligned without leading zeros in cells
  19-22. It applies at once: no ENT (ENT and CLR do nothing).
- **`Fuel Reserv:`** (high): the same entry, four digits with leading zeros (`0003`), 0000 to 9999 wrapping, at once,
  CLR nothing; one value on OTH 7 screen 2 and OTH 8, both ways.
- **The Fuel on Board start-up page** (high): `    Enter Total FOB` / `        0008` / `    Full?` / `Ok?` in cells 16-18.
  It shows the fuel on board kept from before (the OTH 7 value, over two relaunches); the cursor starts on `Ok?`, OL
  goes `Full?`, then the value (no wrap); the value turns as a whole by 1, 0000 to 9999 wrapping; ENT on the value moves
  to `Ok?`; `Full?` ENT loaded `0000` (this trainer's full value) and moved to `Ok?`. The value entered shows on OTH 7.
  **The fuel on board and the reserve are kept over a relaunch.**
- **SET 11** (high): the inner knob stops at 0 and 9 (no wrap, two clicks each end); applies at once.
- **SET 3** (high, one run): `Key   463A0B2F`; CRSR shows `*CRSR*` but marks no field (OL reaches `Leg`). ENT gives **no
  `Approve?` screen**: row 3 at once flashes `In progress...` and keeps flashing (4 to 60 s); CLR, both knobs and CRSR
  do nothing. The trainer's title-bar X closed it normally; the relaunch was clean, the data base loads, and every
  saved value came back.
- Left behind: as found (running maximized on OTH 6, FOB 8, reserve 0000, SET 11 0, FPL 0 empty, nothing active),
  except the SET 1 position N 0°00.09' W 0°00.10' (found N 0°00.00' E 0°00.00'; ten seconds at 10 kt, too small for
  SET 1 to set back).
**2026-12-10, session 17 of the KLN 89: the course message after a Direct To, the variation coverage and the sky
search** (an agent check of about 90 minutes on the KLN 89 trainer, by mouse, read dot by dot; the VM was not started,
stopped, reset or paused, the trainer was relaunched twice; the readings in
[kln89-trainer-data/2026-12-10/report-session-17.md](kln89-trainer-data/2026-12-10/report-session-17.md), screenshots in
the maintainer's library, `2026-12-10/session-17/`)
- **`GPS Course is` at the turn after a Direct To** (high that it comes, medium on the rule): FPL 0 `BAE OSH GRB`, a
  Direct To to `OSH` (turn of about 120° onto the next leg) and to `BAE`, the plan's first waypoint (turn of 64°),
  flown at GS 999: both posted **`GPS Course is nnn°` with the leg switch** (`*GPS Course is 30°`, `*GPS Course is
  352°`; the first caught in the frame of the switch). This does not reproduce the 2026-10-26 reading (117°, nothing);
  no cause found.
- **Outside the variation coverage** (high): SET 2 `Auto`, SET 1 at N 76 and at S 62: within about 2 s the `M` prompt
  and the page **`Magnetic Var Invalid` / `Nav Data Referenced` / `To True North`**. **`Outside Auto Magvar` /
  `Coverage Area` never came.** The message stays once read (the prompt comes back at once) and goes when a SET 1
  position inside the coverage is entered. The 74°/60° edges were not walked.
- **`Search-the-Sky` / `Acquisition Started`** (high that it did not come in these runs; medium on the reading): a
  relaunch with the stored position at S 34 E 151 (Initialization shows the kept position, no message, `No Message`),
  and a relaunch with the user data deleted (`*User Data Lost`, `*User Data Base Lost`, position N 0 E 0) raised
  nothing about a sky search. The trainer has no satellites; the text is probably not raised by ORS 02.
- Side readings: a SET 1 jump with a plan and a Direct To active posted `GPS Course is 318°` (low); the FOB start-up
  page did not accept ENT on `Ok?` with `0000` (medium).
- Left behind: as found (running maximized on OTH 6, FPL 0 empty, nothing active, FOB 8), SET 1 N 0°00.00' E 0°00.00'
  heading 5; fresh user data (earlier user waypoints and remarks gone).

**2026-12-10, session 18: loading approaches** (an agent check of about 80 minutes on the KLN 89 trainer, by mouse,
read dot by dot; the VM was not started, stopped, reset or paused, the trainer was relaunched twice after a system
error; the readings with their cells in
[kln89-trainer-data/2026-12-10/report-session-18-approaches.md](kln89-trainer-data/2026-12-10/report-session-18-approaches.md),
screenshots in the maintainer's library, `2026-12-10/session-18-approaches/`; the aircraft at N 0 E 0 throughout)
- **`D Base Expire` with the expired demo data base** (high): the scratchpad comes when the cursor is turned on on APT 8,
  APT 7 and ACT 8, about 0.3 s after CRSR, for about 5 s, in reverse video over the status column's rows 2-3. It does
  not come at the later steps (ENT on an approach, the IAF list, ENT on an IAF, `ADD TO FPL 0?`) nor when `CHANGE APPR?`
  opens APT 8. It blocks nothing: an ENT while it shows opens the preview at once, and the scratchpad runs out over it.
- **Overflow past 35** (high on what was seen, medium on the rule): 20 en route waypoints, the STAR TRUDO1 with inserted
  rows and the KMKE NDB 01L approach. When the load would pass 35, the unit asks on the right page how many waypoints
  it will delete to make room (`Delete 1 Wpt`, `Delete 2 Wpts`) with `CONTINUE?`; ENT deletes that many from the start
  of FPL 0 and loads, with no message naming them; CLR goes back to FPL 0 with the plan unchanged and no approach. With
  a Direct To to waypoint 2 and two to delete, there was no question: `Fpl Is Full` for about 4 s and nothing loaded.
  So the deletion stops short of the active waypoint.
- **A duplicate at a load** (high): the approach's IAF as the en route waypoint right before the airport is removed from
  the en route part, the approach row stays, and the message reads the ident with `Deleted` and, on its second line,
  `From FPL 0`. A non-adjacent copy (the IAF earlier, or the MAHP's fix as an en route waypoint before the approach or
  after the airport) stays and posts `Redundant WPTs In FPL` with `Edit Enroute WPTs` and `As Necessary`; once it was
  posted though the duplicate was among the waypoints deleted for room (medium). An IAF and a FAF on the same fix raise
  nothing.
- **CAL 1 and CAL 2 in Fpl mode** (high): the trip runs from the plan's first waypoint to its last through the approach,
  the missed approach leg past `*NO WPT SEQ` and the en route waypoints after it (155 NM with the approach, 143 without,
  equal to FPL 0's `Dis` differences; CAL 2's fuel the same). CLR, not the inner knob, toggles `Wpt` and `Fpl`. The ESA
  on CAL 1 and ALT 1 did not change with the approach on this plan.
- **Screens** (high): on APT 8 the approach type starts in one fixed column and the runway or circling letter in
  another (`NDB- B`, `VOR- A`, `VOR/D 12`, `RNAV 05`, `NDB 01L`); ACT 8 shows `A` where APT 8 shows `IAP`. The IAF list
  shows `IAF` before the first entry. The preview keeps the last waypoint (the MAHP) on its second row while the first
  row scrolls. The replace question, `CHANGE APPR?`, `DELETE APPR?`, `*NO WPT SEQ` and the row numbering (en route with
  a colon, STAR rows with a dot, approach rows with a blank) are read with their cells in the report. `CHANGE APPR?` ENT
  opens APT 8 with the cursor on the loaded approach, which is otherwise not marked. The suffixes `i f m h` are the
  ordinary lowercase glyphs, also in the status column.
- **Program texts** (high, from the binary): the message `%-5.5s Deleted` / `From FPL 0` follows the message table's
  last assumed entry; the program also holds `WPT %5.5s Deleted` and `Other WPTs Deleted`, not raised here, and an
  airport question for procedures (`Add Approach And` / `Airport to Fpl 0`) that the unit never asks (the #536 record).
- Trainer defect: twice `KLN 89B System Error`, `Error Code 016`, right after a Direct To to waypoint 1 of a plan holding
  a STAR with inserted rows, when the outer knob turned from NAV 1 toward FPL; a relaunch drops the STAR.
- **Follow-up, the adjacent IAF while it is active** (high, one run each): FPL 0 with the en route IAF `UG` right before
  KUGN, then KUGN NDB 23. With a Direct To to the plan's `UG` (made from its FPL 0 row, and again typed on the Direct To
  page), the load was not refused: the en route `UG` was removed with the `Deleted` / `From FPL 0` message, and the
  Direct To went over to the approach's `UGi` (NAV 1 the Direct To symbol and `UGi`, the status column `UGi`, one arrow
  on the `UGi` row), with a `GPS Course is` message for the new course. With the plan leg `ADAME` to `UG` active (the
  aircraft placed on it by SET 1), the leg became `ADAME` to `UGi` (NAV 1 `ADAME`, arrow, `UGi`; the leg bracket in FPL 0
  from `ADAME` across the approach header to `UGi`), the same message, no question and no scratchpad.
- **Follow-up, APT 8's cursor stops** (high): on APT 8 (KUGN) the outer knob counter-clockwise from the first approach
  goes to the airport ident, one stop per character from the last to the first, then to the mode field `Leg`, where it
  stops. Clockwise it stops at the last approach. On ACT 8 the outer knob from the first approach goes straight to `Leg`
  (the ident is not a stop there) and also stops at the last approach. The ACT scan lists the approach waypoints with
  their suffixes as plan waypoints (`RW23m` with `T`).
- Left behind: FPL 0 empty, nothing active, FPL 1 to FPL 3 and the user waypoint `Q` (all made in this check) deleted,
  CAL 1/2 back to `Wpt`, GS and FF 000, SET 1 back at N 0 E 0; running maximized on NAV 1.

**2026-12-10, session 19a: flying approaches** (an agent check of about 75 minutes on the KLN 89 trainer, by mouse,
read dot by dot; the VM was not started, stopped, reset or paused, the trainer not relaunched; the readings with their
cells in
[kln89-trainer-data/2026-12-10/report-session-19a-approaches.md](kln89-trainer-data/2026-12-10/report-session-19a-approaches.md),
screenshots in the maintainer's library, `2026-12-10/session-19a/`; KUGN NDB 23 and KMKE NDB 01L loaded)
- **The use page exists** (high): with an approach in FPL 0, an ident that names more than one copy (`UG`: IAF, FAF and
  MAHP of NDB 23) entered on the Direct To page brings, on ENT and before the waypoint page's approval, a page with the
  bare ident, `Used as:`, the number of entries and one row per use (`1 IAF ?`, `2 FAF ?`, `3 MAHP ?`). The cursor
  starts on entry 1 (also when another copy is active), the whole entry flashes, the outer knob moves it and stops at
  the last, the inner knob does nothing, CLR returns to a blank Direct To page. ENT picks the copy, the waypoint page
  follows for approval, and the Direct To goes to the chosen copy (`UGi`, `UGf`, `UGh`, shown with the suffix). A row
  `En Route` is added only when the ident is also an en route waypoint of FPL 0; otherwise the plain waypoint cannot be
  picked. A Direct To prefilled from a waypoint page with the bare ident brings the page too, and then executes without
  the approval; a prefilled copy (from FPL 0's cursor, or the default past the MAP) executes on one ENT with no page.
  An approach fix used once (`BAE`, the MAHP of KMKE NDB 01L) brings no page, and the Direct To goes to the approach's
  copy `BAEh` (medium). An FPL 0 insert, CAL 1 and the waypoint pages' own ident fields never brought the page. The
  program holds the labels `IAF`, `FAF`, `MAP`, `MAHP`, `SID/STAR`, `SID`, `STAR`, `En Route` and the row format.
- **The approach's variation** (high on the readings, low on the cause): in Auto, a Direct To to an approach copy reads
  a constant amount below the en route copy at the same spot, 7-8° for the IAF copy and 3-5° for the FAF and MAHP
  copies (UG, MK; at 5300 NM and at 10 NM alike). With a manual variation the approach copies keep their values while
  the en route copy and the waypoint pages follow the manual one; the message page then lists `Mag Var for Published`
  / `Approach Being Used` while an approach copy is active and `Nav Data Referenced To` / `User-Defined Mag Var` while
  an en route waypoint is, never both. In Auto the approach message was never listed.
- **Arming** (high): the trainer draws no GPS APR switch or annunciator and never arms; NAV 1's CDI scale stayed 5.0
  near KUGN with an approach waypoint active, and the inner knob still cycled 5.0, 1.0, .30. `Press ALT To Set Baro`
  came once when a SET 1 jump put the aircraft within reach of KUGN with the approach loaded, and not again at later
  Direct Tos or in flight (medium).
- **`If Required Select OBS`** (medium, one flight): with a Direct To to the IAF `UGi`, posted between 4.0 and 3.8 NM
  from it. At the IAF the unit went straight to the leg from `UGf` to `RW23m`, skipping the zero-length IAF-FAF leg.
  `Arm GPS Approach` never came (no arming).
- **Direct To default around the MAP** (medium): before the MAP the Direct To page offered the active `RW23m`; past it
  (no sequencing, the distance counting up) it offered `UGh`, the first missed approach waypoint.
- Left behind: FPL 0 empty, nothing active, SET 1 N 0 E 0 at 0 kt, SET 2 Auto, running maximized on NAV 1; changed:
  SET 1 heading 050 (was 316), CAL 1 `Fr` `UG` (was blank).

**2026-12-11, session 19b: DME arcs, NAV 4 with an approach, OTH 3** (an agent check of about 80 minutes and a
follow-up of about 20 on the KLN 89 trainer, by mouse; screenshots and recordings in the maintainer's library,
`2026-12-11/session-19b/`; the report `docs/kln89-trainer-data/2026-12-11/report-session-19b.md` has every screen with
its cells and pixels. KAUW VOR/D 12 via D104U, the aircraft placed with SET 1 about AUW 027° 34 NM and flown by
take-home at 120 kt through the arc, the FAF and the MAP)
- **NAV 4's labels are bare idents** (high): `D025U`, `HENNI`, `MA12`, `AUW`; only the scan field shows the suffix.
- **The arc** (high): a solid curve from the intercept to CF12, dashed from the intercept back to the published start
  D104U, which has no square and no label. The dashes ran 6 to 14 dots with gaps of 4 to 7, by range and place (no rule
  found, low). After `MOVE?` the dashed part followed the new intercept.
- **No line from the MAP on** (high), before and after it is passed; the MAHP's square and label are drawn.
- **A Direct To to an approach waypoint before the MAP** (high, the follow-up): the Direct To line from where it was
  made, then the plan's legs from the target up to the MAP; the legs before the target are not drawn, their squares
  and labels are. A Direct To to the MAP draws no line.
- **`ARC` and the forced DTK** (high): `ARC` in the map's label font at map columns 70 to 82, rows 33 to 37, the radial
  in three digits with leading zeros in cells 19 to 21 of the shifted row 3 and the degree sign in cell 22, the
  aircraft's live radial from AUW; row 3 forced to `DTK`, CLR and the inner knob doing nothing. Both from the load (the
  arc leg active 12 to 13 NM outside the arc) until HENNIf (the FAF) was sequenced, and also with a Direct To to CF12
  or HENNIf; not with a Direct To to MA12m. The scan field replaces the radial. Afterwards row 3 stayed on `DTK`
  (medium, one run).
- **AUTO** (high): 12, 10, 7 before the FAF, then 5, 3, 2 and 1 NM at 0.9 NM before the MAP, staying at 1 past it.
- **`MOVE?` on NAV 4's scan field** (high): CLR on the arc entry (`D025Ui`) while moving gives ` MOVE?` in cells 17 to
  22, the text flashing with the underline lit, `Ent` in the status column; a second CLR cancels; ENT moved the
  intercept (`D347Ui`). At 0 kt CLR gives `No` / `Intcpt` at once. CLR on CF12 and HENNIf did nothing visible.
- **`MOVE?` on FPL 0** (high, the follow-up): CLR on the arc entry's row puts `MOVE?` in cells 11 to 15 with cell 16
  blank (the suffix gone), the bracket, the number and the column unchanged; the whole field flashes, its six-cell
  underline included; `Ent` in status row 2. A second CLR cancels with the cursor kept; an inner click cancels without
  `Invald Add`; an outer click cancels and moves on. ENT moved the intercept about 3 NM outside the arc (`D348Ui`, the
  cursor kept), and twice at 7 to 9 NM gave `No` / `Intcpt` with the entry kept (why, unknown).
- **NAV 1 on the arc** showed `To` every time it was read (medium on "all along").
- **OTH 3** (high): `RAIM @Dest:` with the ident from cell 18 (`MA12m`, only `MA12` flashing), `ETA:` with the time in
  cells 13 to 17 and the zone in 19 to 21, then `RAIM Calc` / `In Progress`, which never changed (no satellites). The
  cursor walks the destination, the ETA (one field) and the zone and stops there; counter-clockwise to `Leg`. The default
  destination is the MAP of a loaded approach, else the last waypoint of FPL 0, or a Direct To target off the plan; the
  ETA is NAV 3's. A typed `AUW` went through VOR 1's approval, not the use page, the ETA became the direct one and the
  cursor went to the ETA. The ETA's first click opens `00:__`, ENT accepts (` 0:19`) and goes to the zone; the zone is
  the system zone. An ETA earlier than now was taken without a word. Leaving and returning brings the defaults back. At
  0 kt the page kept a stale destination and ETA (medium; the 2026-11-25 block saw dashes).
- Left behind: FPL 0 `ADAME BAE` with a Direct To ADAME, NAV 1, Leg mode, NAV 4 north up at range 20 with row 3 on the
  groundspeed, the zone UTC; changed: SET 1 about N 45°08.1' W 89°36.7' at 0 kt, heading 273.

**2026-12-11** (session 20 of the KLN 89: the STAR TRUDO1, APT 7, ACT 7 and the STAR in FPL 0; the KLN 89 trainer; the VM
was not started, stopped or reset; about 35 minutes, cut short by a trainer crash, then about 30 more minutes after the
maintainer restarted the VM, ended by a second crash, then about 25 minutes after another restart, ended
normally; the readings with their cells in
[kln89-trainer-data/2026-12-11/report-session-20-star.md](kln89-trainer-data/2026-12-11/report-session-20-star.md),
screenshots in the maintainer's library, `2026-12-11/session-20/`)
- **APT 7 with a STAR** (high): `STAR` in row 0 cells 18-21 beside the ident (col 8), then one row per procedure with
  its number in col 8 and the name from col 10. CRSR lands on the name (only the name underlined, flashing), with
  `D Base` / `Expire` for about 5 s and then the `Ent` prompt. The outer knob counter-clockwise goes to the ident's
  characters, last to first, then to `Leg`; the inner knob and CLR do nothing on the list. The page id is `APT 7`, and
  `*CRSR*` with the cursor on.
- **APT 7 without one** (high): `No SID/STAR` / `In Data Base` / `For This Airport` on rows 1-3 (KAUW, KMDZ); the cursor
  stops only on the ident.
- **The runway step has four runways** (high): RW01L, RW07R, RW19R, RW25L; the last one is held on the bottom row, so
  RW19R shows only when the list scrolls. RW07R's route has four fixes, ending at TEELS.
- **CLR steps back** (high): from the waypoints to the runway step with the cursor still on the chosen runway, then to the
  list with the cursor on the STAR. Opening the STAR again starts at the first runway.
- **The airport not in FPL 0** (high, one load): `Add STAR And` / `Airport to Fpl 0` / `APPROVE?` on rows 1-3 under the
  selection header; CLR returns to `ADD TO FPL 0?`, ENT appends the STAR and the airport after the last waypoint and
  shows FPL 0 with the cursor off. The unit at once re-oriented onto the leg into the STAR's first fix.
- **Editing in FPL 0** (high, one pass): CRSR landed on the header as `CHANGE STAR?`. The inner knob on the header opens
  an en route `:` insert in front of it; on the first STAR row a `.` insert; on the airport row right after the last
  STAR row a `:` insert. `Del CAPPY ?` on a `.` row reads as on an en route row. The STAR's rows were deleted one by one
  (the active one too, without a question), and the header stayed while one inserted row was left.
- **Trainer defect:** ENT on the delete question of the STAR's last remaining row crashes the trainer (2 of 2 runs): once
  an inserted waypoint that was the active leg's from waypoint, once the original fix TRUDO that was the active
  waypoint. Windows then shows fault dialogs that Close does not clear. So it is open whether the header goes with the
  last row.
- **ACT 7** (high, one pass): row 0 as on the other ACT pages (arrow cell 7, the plan's number col 9, the ident col 11)
  with `STAR` in cells 18-21 where ACT 4 and ACT 5 show `A`; the list as on APT 7, CRSR on the name with `D Base` /
  `Expire`. No cursor stop on the ident: the outer knob goes from the name straight to `Leg`. A load from ACT 7 runs
  the same steps and ends on FPL 0 with the cursor off.
- **Empty FPL 0** (high, one run): the airport question is asked here too; ENT gives the STAR, then KMKE. The unit
  oriented onto the last leg, CAPPY to KMKE.
- **Duplicates at the load** (high on each case, one run each; medium on the rule): with `BAE TRUDO KMKE` and with
  `BAE TRUDO` (airport question) the en route TRUDO was deleted with `TRUDO Deleted` / `From FPL 0`; with
  `BAE CAPPY KMKE` and `TRUDO BAE KMKE` the copy stayed and `Redundant WPTs In FPL` / `Edit Enroute WPTs` /
  `As Necessary` came. So far: only the STAR's first fix right in front of the place where the STAR goes is removed.
  The STAR always went right in front of KMKE.
- **STAR and approach** (high, one run per order): with KMKE in the plan neither load asks a question. In either order
  the STAR ends up in front of the approach header and the approach in front of KMKE:
  `BAE [STAR] [approach] KMKE`. An approach loaded onto `BAE KMKE` also goes in front of KMKE.
- **The replace question** (high, two runs): `Replace Existing` / `STAR` / `APPROVE?` on rows 1-3 under the selection
  header, asked for the same runway too. CLR returns to `ADD TO FPL 0?`; ENT replaces the STAR, drops inserted
  waypoints (C29) and shows FPL 0 with the cursor off.
- **`CHANGE STAR?` ENT** (high, two runs) opens APT 7 of the airport (page id `APT 7`) with the cursor on the STAR and
  the `Ent` prompt at once, without `D Base` / `Expire`.
- **`DELETE STAR?`** (high, four runs): CLR on `CHANGE STAR?` toggles between the two. ENT removes the header and all
  STAR rows, inserted ones too; the en route waypoints and KMKE stay, the cursor goes to the row after the STAR, no
  message.
- **Direct To and NAV 1** (high): the Direct To page shows a STAR fix as the bare ident, no marker, and one ENT executes
  it. NAV 1's leg line and the status column show bare idents on every kind of leg (`BAE → TRUDO`, `BONOT → TEELS`,
  `CAPPY → KMKE`). A Direct To to a STAR fix stayed through `DELETE STAR?` (off the plan then) and a later load put the
  arrow on the new STAR's copy.
- **A STAR beside an approach without its airport** (high, one run per order; third run, no crash): an approach load
  onto `ADAME BAE` appends the approach with no question and no airport (`Redundant WPTs In FPL` for BAE and BAEh). A
  TRUDO1 load then asks **no question** and goes in front of the approach header:
  `ADAME BAE [TRUDO1-STAR 3.TRUDO .. 7.CAPPY] [NDB 01L KMKE 8 MKi .. 11 BAEh]`, and **KMKE is never added**. No new
  message came; the BAE/BAEh redundancy, already viewed, was not reported again.
- **The STAR first, then the approach** (high, one run): the STAR load on `ADAME BAE` asks the airport question and
  appends the STAR and KMKE; the approach then goes after the STAR and in front of KMKE, as in the run with KMKE in the
  plan: `ADAME BAE [STAR] [approach] KMKE`.
- **En route TRUDO right in front of the approach** (high, one run): `ADAME BAE TRUDO [approach]`, then TRUDO1: no
  question, the en route TRUDO deleted with `TRUDO Deleted` / `From FPL 0`, the STAR in its place before the approach
  header, no KMKE.
- So far (medium on the rule): the STAR goes in front of an approach, else in front of the airport, else at the end; the
  airport question and the appended airport come only when the plan has neither the airport nor an approach to it.
  Open: whether an approach to another airport suppresses the question too (the demo data base has one STAR).
- Found at the third run's start: FPL 0 held a STAR without TRUDO (`ADAME BAE [TRUDO1-STAR VEENA MATRU ..] KMKE`,
  VEENA active) of unknown origin, and the knob was pulled (the inner knob on APT 7 changed the airport); both were
  cleared before the checks.
- Left behind: after the two crashes, a third run ended normally: FPL 0 `ADAME BAE` with no procedures, knob pushed,
  cursor off, the trainer closed with the title-bar X (so `user.dat` was written); the `C:\kln89sim` Explorer window in
  front. No user waypoints created, no settings changed.

**2026-12-13, CAL 8: which day's sunrise and sunset far from the zone's meridian (#581)** (an agent check of about
90 minutes on the KLN 89 trainer, by mouse, every screen read dot by dot; the VM was not started, stopped, reset or
paused, the trainer was not relaunched; all readings in
[kln89-trainer-data/2026-12-13/report-581-sun.md](kln89-trainer-data/2026-12-13/report-581-sun.md), screenshots in
the maintainer's library, `2026-12-13/581-sun/`)
- Two user waypoints made by latitude and longitude, accepted at once: `W64` at N 64°00.00' W165°00.00' and `E64` at
  N 64°00.00' E165°00.00'. Each was entered on CAL 8, then the dates 17 to 24 MAR with the year `26`, which every
  entry shows as `00` after ENT (the years `00` and `99` gave the same times as `26`).
- **UTC, 17 to 24 MAR** (SUNRISE / SUNSET as shown): `W64` `1709`/`0506`, `1706`/`0509`, `1702`/`0512`,
  `1659`/`0515`, `1655`/`0518`, `1652`/`0521`, `1648`/`0524`, `1645`/`0527`; `E64` `1909`/`0706`, `1906`/`0709`,
  `1902`/`0712`, `1859`/`0715`, `1855`/`0718`, `1852`/`0721`, `1848`/`0724`, `1845`/`0727`. On every date the `E64`
  times are the `W64` times plus 2 h 00 min. Repeated readings of a date gave the same values.
- **The zone list**, in knob order, wrapping: `UTC GST GDT ATS ATD EST EDT CST CDT MST MDT PST PDT AKS AKD HAS HAD SST
  SDT LCL`; no zone east of UTC. On 20 and 21 MAR every zone was read at both waypoints: each showed the UTC pair
  shifted by a whole number of hours with the minutes unchanged (`GST` -3, `GDT` -2, `ATS` -4, `ATD` -3, `EST` -5,
  `EDT` -4, `CST` -6, `CDT` -5, `MST` -7, `MDT` -6, `PST` -8, `PDT` -7, `AKS` -9, `AKD` -8, `HAS` -10, `HAD` -9,
  `SST` -11, `SDT` -10, `LCL` 0), and the date row never changed. For example `W64` 20 MAR: `UTC` `1659`/`0515`,
  `CST` `1059`/`2315`, `AKS` `0759`/`2015`, `SST` `0559`/`1815`; `E64` 21 MAR: `UTC` `1855`/`0718`, `PST`
  `1055`/`2318`, `SST` `0755`/`2018`. The full tables are in the report.
- No `Never`, no dashes, no blank times.
- Left behind: running maximized on CAL 8, cursor off, `BAE` / `13 DEC 00  UTC` / `1316` / `2218` (found:
  `13 DEC 26` as the default date, same times; the year `26` cannot be entered back, and `BAE` is now an entered
  waypoint); `W64` and `E64` deleted on OTH 4, which is empty; the USR page group no longer on the found USR 0 page
  with the ident `0`.

**2026-12-13, how the MSA of ALT 1 is laid out (#196)** (an agent check of about 70 minutes on the KLN 89 trainer by
mouse, every screen read dot by dot; the VM was not started, stopped, reset or paused, the trainer was not relaunched;
the trainer's data base was read from the VM's disk image, read-only; screenshots and the frame readings in the
maintainer's library, `2026-12-13/msa-grid/`)
- **The data base holds a plain Grid MORA of 1° cells on whole degrees.** The trainer's `C_NAVDB.DAT` is encrypted with
  the data-card cipher of the KLN 89B; decrypted, it holds one table of 1° cells keyed by whole-degree latitude rows and
  30° longitude blocks, 30 cells per record, as in an ARINC 424 Grid MORA record. No offset, no finer cells, and in
  its rows (40° to 47° N) the cells do not widen with latitude. Over 40° to 48° N and 83° to 95° W half of its cells
  equal the FAA's Grid MORA of today (CIFP cycle 2613) and most of the rest lie a few hundred feet below it (N44: W89-90 3700, W88-89 3200, W87-88 3200, W86-87 2600,
  W85-86 4100). The decoded data stays outside the repository.
- **ALT 1's MSA is the highest cell within 5 NM north, south, east and west of the present position: a box, not a
  circle.** At GS 0 near the cell N44-45 W85-86 (4100 ft; 2900 ft south, 3400 ft east):
  - 4.90 NM south of it (N 43°55.10' W 85°30.00') `4100ft`; 5.10 NM south (N 43°54.90') `2900ft`.
  - 3.4 NM south and 3.4 NM east of its corner N44 W85 (4.8 NM away) `4100ft`; 4.0 and 4.0 NM (5.66 NM away)
    `4100ft`; 4.9 and 4.9 NM (6.9 NM away) `4100ft`. A circle of 5 NM would have given 3400 ft for the last two.
  - Each jump was 22 NM or more, and the distance to BAE confirmed that it applied.
- **The flight confirms it.** Flown at GS 999 along the great circle from N45°08' W89°37' to BAE, with ALT 1 recorded
  about twice a second: the MSA changed at 119.0, 63.0 to 62.7 and 53.0 to 52.7 NM from BAE, where "highest cell
  within 5 NM" predicts 119.2, 62.7 and 52.9 NM, and the cell under the aircraft alone 124.7, 74.6 and 58.4 NM.
- This explains the check of 2026-10-26 (#392): the 4100/2600 edge at W 86°07.00' at N 44°30' lies 5 NM west of the
  85-86 W cell, and the area reaches farther west at higher latitudes because 5 NM span more minutes of longitude there.
  The east-west reach at that edge was between 6.99' and 7.00' of longitude, a little less than 5 NM computed with a
  spherical earth (7.01'); the exact earth model was not found.
- Open: CAL 1's `ESA 3500'` from OBK to GRB (2026-12-09) is not explained by this rule: the cells within 5 NM of that
  leg reach 3200 ft, and 3500 ft is the cell N41-42 W87-88, 13 NM south of OBK.
- Left behind: running maximized on ALT 1 with the cursor on the barometer, Direct To BAE active, SET 1 at
  N 43°55.10' W 84°53.20', GS 0, HDG 161.

**2026-12-13, APT 5 of an airport without comm frequencies (#598)** (a check of about 3 hours on the KLN 89 trainer,
with modified copies of its data base; the VM was not started, stopped, reset or paused, the trainer was relaunched for
each data base; screenshots in the maintainer's library, `2026-12-13/apt5-no-freq/`)
- **The trainer's data base can be modified.** Its `C_NAVDB.DAT` holds a block checksum, as the KLN 89B data card does;
  a file edited without updating it is refused after the initialization page with `Data Base Error` / `Not Usable` /
  `Change or Reload DB`. With the checksum updated the trainer starts normally (`OSHKOSH DEMO` / `Data Base` /
  `Expired 03 MAR 1997`) and uses the edit: with every Grid MORA cell of N43 to N45 between W60 and W90 set to 9900 ft,
  ALT 1 at N 43°55.10' W 84°53.20' showed `MSA 9900ft` (4100 ft with the original). How to build such files and the
  rules for using them are in Claude's local notes (root CLAUDE.md, "Modified trainer data bases"); the decoded data
  stays outside the repository.
- **No frequencies:** with the frequency list of Y72 (BLOYER) removed, APT 5 of Y72 showed, from the page area's first
  cell: ` Y72` / `  COMM Freq` / `  Data Not` / `  Available`, page id `APT 5` without `+`. With the original data base
  the same page shows `MCOM 122.90` / `CTAF 122.90` / `PCL 122.90`. The trainer's program draws the three texts in rows
  1 to 3 whenever the airport's frequency list is empty. Our APT 5 draws blank rows there (#598).
- One frequency of the data base can fill up to three rows: its type with the frequency, then `CTAF` and `PCL` with the
  same frequency when the entry is marked as the CTAF or as carrying pilot-controlled lighting (Y72 above; also Y78
  `UNIC` / `CTAF` / `PCL 122.80`).
- An airport's list ends at an entry marked as its last, not at the next airport's list: emptying Y72's list by
  pointing it at the next airport's entries made Y72 show the next airport's frequency. An airport without
  frequencies has no list at all.
- Left behind: the original data base restored and checked byte for byte; running maximized on APT 5 of Y72, which
  shows its original frequency; the modified files and their index in `C:\kln89sim\Modified DBs\`; the VM's second
  DVD drive empty again.

**2026-12-15, a DME arc in a SID or STAR (#509, #511)** (a check of about 40 minutes on the KLN 89 trainer with a
modified copy of its data base, `ARCSID.DAT`, and a reading of the trainer's program; the VM was not started, stopped,
reset or paused; screenshots in the maintainer's library, `2026-12-15/sidstar-arc/`). The demo data has no such arc, so
KAUW got a SID and three STARs around AUW: `SIDAR1` and `ARCNA1` (D104G, 7 NM arc clockwise to D271G, HENNI), `ARCTW1`
(STE, D104G, arc to D159G, arc to D271G, HENNI) and `ARCUP1` (STE, D104U, 21 NM arc counterclockwise to CF12, HENNI; the
arc of the airport's VOR/D 12).
- **The unit supports arcs in a SID and in a STAR** (high). The data format has an arc record for a SID's or STAR's leg
  of its own, with the same content as an approach's, and the program has a decoder for it. All four load from APT 7.
  NAV 4 draws the arc as a curve, forces row 4 to `DTK` and shows the radial (`ARC 125°`); NAV 1's desired track is the
  arc's tangent (`DTK 222°` there). After a `MOVE?` the published part in front of the entry is dashed.
- **CLR on the arc's start fix** depends on where the arc is (high; observed, and the program's condition):
  - `ARCNA1`, a STAR that begins with the arc: the entry is computed. At 0 kt and at 30 kt `No` / `Intcpt` at once
    (three times, at 30 kt on a track of 358° toward the arc); at 60 kt `MOVE?`, and ENT moved `D104G` to `D184G`. A
    load on the 181 radial listed `D181G` on APT 7 and put `D182G` into FPL 0. From outside the arc's radials the load
    kept `D104G`.
  - `ARCTW1` and `ARCUP1`, STARs with a fix in front of the arc, and `SIDAR1`, a SID that begins with it: the start fix
    stays the published one and answers `Invald` / ` Del `. No `MOVE?`, and the load on the 184 radial kept `D104G`.
  - The program: a load replaces the first waypoint by the computed entry only when the second one ends an arc, for an
    approach and for a STAR, never for a SID. `MOVE?` is for this computed entry only. It needs the state "in motion",
    which starts above 30 kt.
- **CLR on the arc's end fix: always `Invald` / ` Del `** (high; `ARCNA1`, `ARCTW1`, `ARCUP1`, `SIDAR1`). Only
  `DELETE STAR?` was seen to remove an arc. Control: `HENNI`, a row of the same STAR, asked `Del HENNI ?`.
- **The inner knob on the end fix: `Invald` / ` Add `** (high; the same four), so nothing goes between the two. In front
  of the start fix and on `HENNI` an entry opens.
  - One exception: `D159G` of `ARCTW1`, the end of one arc and the start of the next, refused CLR but took an insert:
    `ADAME` went between `D104G` and `D159G`, inside the first arc. Both fixes of that arc still drew as arc rows. What
    is then flown was not looked at.
    The maintainer doubts that a KLN data base ever codes two arcs in a row, which would explain the oversight. Our units
    do not follow this exception (2026-12-15).
- **The rows of an arc have a blank in cell 10** (`1 D104G`, `2 D271G`) where a SID's or STAR's other rows have `.`
  (`3.HENNI`) (high). The computed entry has no suffix (`D184G`, where an approach's has `i`).
- Two arcs in a row are three rows: the fix between them is one row.
- Compared with the assumptions of 2026-11-28: nothing between the two holds (but for the fix between two arcs); `MOVE?`
  holds only for a STAR that begins with the arc; deleting the end fix with the entry does not, since neither can be deleted.
- Outcome: filed as #603 for both units (the maintainer, 2026-12-15).
- Left behind: the original data base restored and checked byte for byte, the trainer started with it once and closed;
  its user data put back as found; the modified file and its index entry in `C:\kln89sim\Modified DBs\`; the VM's second
  DVD drive empty again.

**2026-12-15, long DME arcs, and the rows of an arc (#590, #591, #603)** (an agent check of about 2.5 hours on the KLN 89
trainer with a modified copy of its data base, `ARCLONG.DAT`, and a reading of the trainer's program; the VM was not
started, stopped, reset or paused; screenshots in the maintainer's library, `2026-12-15/long-arcs/`). KAUW got STARs with
10 NM arcs clockwise around AUW to `D300J` (radial 300), 130, 170 and 220 degrees long, followed by AUW (a 90-degree turn
inbound) or by a fix along the tangent, STARs with the published arc `D104U` to `CF12`, and a fix in front of the arc of
VOR-A's transition STE.
- **An arc of up to 170 degrees keeps its end fix active** (high): flown with 155 to 139 degrees ahead and over the last
  34 degrees; NAV 1 with the tangent as desired track, the direct distance (19.5 NM at 155 degrees) and TO.
- **The turn off an arc starts at a fixed place, whatever the ground speed** (high): with turn anticipation the desired
  track changed 1.6 NM before `D300J` at 119 kt and at 239 kt. The program builds this turn with the path: it takes the
  point of the arc next to the point on the turn's bisector 0.2 times the arc's length, at most 2.0 NM, from the end fix.
  The end fix is sequenced on the bisector, as on straight legs. With the next leg along the tangent there is no
  anticipation; the fix is sequenced at the fix.
- **Turn anticipation off: sequenced at the end radial** (high; `D300J` 0.1 NM, then AUW on the bearing of the radial).
- **Off the arc:** 2.1 NM outside it was sequenced about 1 degree before the end radial; 2.1 NM inside about 17 degrees
  before it, and 0.8 NM inside, with anticipation, 4 degrees before it, where the program has the bisector of the turn.
- **The program's rule for an arc leg** (high): the end fix is passed at the perpendicular to the arc's inbound tangent
  (the end radial), or past the bisector. On an arc the bisector counts only while the aircraft also crosses it forward by
  more than 5 degrees, so that the far part of the circle does not count. Without "on course" (reached within 1 NM and
  60 degrees, kept up to 5 NM) the nearest leg is searched again every 10 calculations.
- **TO/FROM is not a comparison of bearing and desired track** (high): NAV 1 showed TO with the two 165 degrees apart. In
  the program it is FROM only past the last waypoint. The analog output was not seen.
- **The unit cannot fly an arc of more than 180 degrees** (high): on the 220-degree arc the desired track pointed the wrong
  way round (188 instead of about 8 degrees), and with 205 degrees ahead the end fix was dropped within seconds. Only
  NAV 4 drew it right.
- **`MOVE?` belongs to the fix that the load put at the start of the arc** (high):
  - An approach with a fix in front of the arc keeps the published start `D104G`, also loaded from inside the arc's
    radials (the IAF `D104G` gave `D127Gi` at the same place), with `Invald` / ` Del ` on CLR.
  - A STAR that begins with the arc, loaded from outside its radials, kept `D104U`; at 119 kt `MOVE?`, and ENT moved it to
    `D079U`.
  - Later edits change nothing: `D104U` behind a deleted STE stays `Invald` / ` Del `, and an entry with a waypoint
    inserted in front of it still asks `MOVE?`.
  - NAV 4's scan field offers ` MOVE?` for the same fix only; on the start of a later STAR arc, of a SID arc and of a later
    approach arc, and on the end fix, CLR does nothing.
- **"In motion" starts above 30 kt and ends below 30 kt** (high): 31 kt `MOVE?`, then 30 kt `MOVE?`, 29 kt `No` / `Intcpt`,
  then 30 kt `No` / `Intcpt`.
- **Cell 10 is blank on every row of an approach**, arc or not (high). On ACT 1 the entry has the type of the
  published start fix (program; seen: `D098U` and `D104U` `T`, the kept `D104G` `I`); ACT 2 gives AUW, 98.3 and 104.0 degrees, 21.0 NM.
- **Outside the arc's radials the published start fix keeps its own name** (high, read from the program): the load names the
  entry after the radial only inside them. In the data every start fix had the name of its radial anyway. The previews of
  APT 7 and APT 8 use the same code.
- Outcome (the maintainer, 2026-12-15): both units take the unit's rule for the end fix (#591), drop an arc with more than
  180 degrees ahead as the unit does (#590), and follow the rest for #603. The fixed start of the turn is filed as #605.
- Open: an arc as the last leg, a turn outbound off an arc, the turn onto an arc (both turns: 2026-12-26), the HSI's TO/FROM output.
- Left behind: the original data base restored and checked byte for byte, the trainer started with it once and closed, its
  user data put back as found; the modified file and its index entry in `C:\kln89sim\Modified DBs\`; the VM's second DVD
  drive empty again.

**2026-12-16, CLR on the Direct To page** (the maintainer's own check on the KLN 89 trainer, reported in #607)
- **With a default:** D-> fills the default waypoint, the first CLR clears it, and the second CLR closes the page.
- **Without a default** a single CLR closes the page.
- **With the cursor off** CLR has no effect.
- Outcome: the KLN 90B follows it (#607); the KLN 89 did so already.

**2026-12-17, how far the ESA reaches (#597)** (ten trips between airports and VORs on CAL 1, read dot by dot, and a reading
of the trainer's program; the original data base, the VM was not started, stopped, reset or paused; screenshots in the
maintainer's library, `2026-12-17/esa-reach/`)
- **The MSA in the program** (high): the highest Grid MORA cell that reaches into ±0.083183° of latitude (4.99 NM) and that
  divided by the cosine of the latitude in longitude. It explains the edge of 2026-10-26 between 6.99' and 7.00'.
- **The ESA of a leg is the highest of that boxed MSA at sample points** (high): both ends, each crossing of a
  whole-degree parallel and meridian, and after each crossing the point of the line closest to the next cell corner. A leg
  of 5 degrees or more (latitude plus longitude) is first cut into pieces along its great circle.
- **A slip in the program** (high): where latitude or longitude falls along the walk, the corner is taken one degree too
  far. The sample can lie beyond the end of the leg, or miss a cell within reach.
- A model of the routine, run on the trainer's own grid before the trips were entered, gave the screen's value ten times
  out of ten. In feet, with "reach" for the highest boxed MSA anywhere along the leg and "crossed" for the crossed cells
  alone:

  | Trip | CAL 1 | Model | Reach | Crossed |
  |---|---|---|---|---|
  | KVOK to Y72 | 4200 | 4200 | 4200 | 3300 |
  | KIMT to Y55 | 4500 | 4500 | 4500 | 3400 |
  | 45C to KOSH | 3700 | 3700 | 3700 | 2800 |
  | KMWC to KENW, and KENW to KMWC | 3500 | 3500 | 2900 | 2800 |
  | KPWK to C81 | 3500 | 3500 | 2700 | 2700 |
  | OBK to GRB | 3500 | 3500 | 3200 | 3200 |
  | KRAC to KUES | 2800 | 2800 | 2900 | 2800 |
  | KMNM to 92C | 3200 | 3200 | 3400 | 3200 |
  | 58C to 61C | 2800 | 2800 | 3400 | 2800 |

- This settles the open point of 2026-12-13: `ESA 3500'` from OBK to GRB is the slip, which reads near 41° N, south of OBK.
- Not checked on screen: a leg over the date line. In the program the MSA there would take a whole row around the earth.
- Outcome (the maintainer, 2026-12-17): both units copy the routine, the slip included; the date line is not copied.
- Left behind: running on CAL 1 with OBK to GRB, the position and the plans untouched.

**2026-12-26, turns onto and off a DME arc (#605, #606)** (an agent check on the local KLN 89 trainer with hidden instances and
modified copies of the data base, and a reading of the trainer's program; the data base in use was not touched, the VM not
used; report: [kln89-trainer-data/2026-12-26/report-arc-turns.md](kln89-trainer-data/2026-12-26/report-arc-turns.md)). KAUW got STARs
with left and right arcs of 7 and 10 NM around AUW, 8 to 130 degrees long, with turns of 30 to 170 degrees at both ends, flown at 45
to 239 kt.
- **The turn onto an arc is as fixed as the one off it, whatever the ground speed** (high). Both are the circle that touches the
  arc and the straight leg. It touches the arc at the point 0.2 times the arc's length, at most 2.0 NM, from the fix on the
  turn's bisector, moved radially onto the arc. No leg's length caps it. For 10 NM, 60 degrees and a turn of 90 degrees the
  radius is 1.40 NM, and the turn starts 1.23 to 1.63 NM from the fix.
- **The waypoint changes at the bisector through the point where the arc's tangent and the straight leg meet,** up to a few tenths
  of a mile from the fix (high).
- **The screen** shows the course at the end of the turn from its start on, onto an arc the arc's tangent where the turn ends, and the
  distance to the real fix until the waypoint changes. The cross track is the distance to the circle (high).
- **No anticipation** above 175 degrees, checked for the turn at the fix and again for the one of the circle, at 50 kt and below, and off
  course (high; the next block).
- **A computed entry** reached by a Direct To has the same turn (high). With nothing in front of the start fix there is none (read).
- **The program marks a waypoint as "no anticipation"** by a bit of the data, also at an arc (high; the next block).
- Open: two arcs in a row (read only).
- Outcome (the maintainer, 2026-12-26): both units take the circle while it can be flown with 25 degrees of bank, and today's turn above that. One
  desired track for the screen and the SimVars, and no roll-in on the circle. A test flight of it is in
  `kln90b/docs/sim-flight-record.md`.

**2026-12-26, turns between straight legs (#611 to #616)** (a second agent check of the same day and kind, with repeats of 42
passes of October 2026; report:
[kln89-trainer-data/2026-12-26/report-straight-turns.md](kln89-trainer-data/2026-12-26/report-straight-turns.md))
- **One "on course" state decides whether a turn has a lead** (#614; high): gained with a cross track below 1 NM, kept below 5 NM, both
  only with the track within 60 degrees of the desired track, and carried over from leg to leg. It is worked out in every
  calculation; the lead follows it at a leg change and at every tenth calculation, never during a turn.
- **It replaces the rules of 2026-10-20 to 2026-10-29 for the turn plan.** The gate of 83 s of ground speed came from the take-home
  autopilot, which turns past 60 degrees when it starts far enough out; 4.9 NM is the 5 NM limit; the return below 1.0 NM with its
  delay is the gain of the state. Beyond 4.0 NM there is no rule of its own: a turn with a larger cross track ends in the next
  calculation. Not explained: the alert's end in pass a16, a Direct To turn of 117 degrees without a flashing arrow, and the
  bursts of the alert after a SET 1 position or a delete.
- **No lead at 50 kt and below** (#611; high; exactly 50 kt not flown).
- **The lead is capped at half of the shorter of the inbound and the outbound leg** (#612; high), and at 60 s as known. So two turns
  between straight legs cannot overlap.
- **A small turn has a wider circle:** its bank is at most the turn angle (#615; high).
- **The alert starts 15 s plus a third of the bank angle before the turn,** along the leg (#613; high). 15 s without a turn, 36 s with
  anticipation off, at a fly-over and above 175 degrees.
- **With anticipation off the bisector sequences too** on the inside of a turn, not at a fly-over (#616; high).
- **The fly-over mark is a bit of the data base** (high): every approach of the demo data has it at the FAF, the MAP and the holding point.
- Outcome: filed as #611 to #616 for both units.

**2026-12-26, the open points of the on-course rule (#614, #616, #621, #622, #624)** (a third agent check of the same day and kind; report:
[kln89-trainer-data/2026-12-26/report-on-course.md](kln89-trainer-data/2026-12-26/report-on-course.md))
- **A long arc is flown after a sharp turn onto it** (#621; high): in a turn the unit does not look at the next waypoint.
- **On an arc the bisector counts without turn anticipation too** (#616; high), with the forward crossing of 5 degrees (#591). Not on a
  Direct To, where the abeam line alone counts (high).
- **Without turn anticipation the unit loses a long arc after a sharp turn onto it, exactly on course** (high): an arc of 170 degrees was dropped a second
  after it became active, with turns of 90 and 120 degrees; one of 120 degrees was flown. With anticipation on it is lost where the
  aircraft passes well on the inside of the turn.
- **The alert of a waypoint without a turn counts along the leg, in OBS mode along the course** (#622; high): 15 s, or 36 s with anticipation off.
- **A turn ends at once above 4.0 NM of cross track, 1.0 NM in an approach** (armed: high; active: read, medium), and when turn anticipation is
  switched off (high). Above the limit no turn starts, and the alert takes 36 s in place of 15 s.
- **The cross track of a turn of no size stays the distance to the waypoint until the turn ends,** also after the waypoint changed (#624; high). It
  corrects the reading of 2026-10-20 in #406 and agrees with 2026-11-30.
- Outcome: the design `docs/superpowers/specs/2026-12-26-614-on-course-design.md`.

**2026-12-27, NAV 4 without a direction, and the window that is not repainted (#626)** (an agent check on the local KLN 89
trainer with hidden instances: the page variables and the text buffer in the program's memory beside the picture of the window, the
program read with the disassembler, and a temporary copy of the program with one condition of its painter disabled.) **It corrects
"NAV 4 drops out of the page cycle" of 2026-12-08 (session 12, F7) and the "trainer defect" of NAV 4 in DTK up of 2026-12-09.**
- **NAV 4 is selected in TK up without a track** (high): with both knobs, both ways, the program is on NAV 4 with the distance, the
  ident, the mode, `>  0kt` and the range in its text buffer, and an empty map. The code that steps the pages has rules for pages of
  APT and OTH that can be missing, and none for NAV 4 (read).
- **Only the window keeps the page before** (high): the painter of the trainer's Windows part returns without painting while the
  text columns 11 to 22 of the display's upper 32 dot rows are empty. The page that seemed to be skipped took a click of the knob each
  time. With this condition disabled the window shows NAV 4 with its empty map. CRSR shows the page in the unchanged trainer too,
  because `Menu?` reaches column 11.
- **A real KLN 89B, ORS 02, at rest does the same:** the video "KLN-89B Approach programming" goes with the inner knob from NAV 3 to
  NAV 4 at 05:22 and at 10:01, with `0kt`, the range `5` and an empty map, without the aircraft. The orientation is not shown.
- **The map is empty while the orientation has no direction** (high for DTK and TK): TK up without a track, also with a Direct To or in OBS
  mode; DTK up with nothing active, in Leg mode and in the hidden OBS mode that OBS switches without an active waypoint, while a
  Direct To or its OBS course gives a map. The menu's orientation value is `---°` in both. HDG up without a
  heading is empty as well (medium: the trainer has no heading input and does not offer HDG, so the setting was written into its memory).
- **Back on NAV 4 after a Direct To** (high): ENT on the Direct To made from an empty NAV 4 returns to NAV 4, as in the video at 06:14.
- Outcome: #626, fixed for the KLN 89. The KLN 90B passes over no page, and its maps were already empty in TK up without a track and in
  HDG up without a heading; in DTK up without an active waypoint they were north up, and now follow this check (the maintainer,
  2026-12-27, #627: the units are close enough, and the trainer is the only evidence for such details). Readings of the window before
  2026-12-18 that found a page or a click ignored may have the same cause.

**2026-12-27, the last waypoint of a SID or STAR deleted (#592)** (an agent check on the local KLN 89 trainer with hidden instances: the
program read with the disassembler, then run with one wrong length corrected in memory, because the unchanged program crashes there.) **It
settles what the check of 2026-12-11 (session 20, F8) left open.** The demo data has no SID: for that case TRUDO1 was marked as one in memory.
- **The header goes with the last waypoint** (high for what the program is written to do; the unchanged trainer cannot show it): the program removes the
  waypoint, finds the procedure empty and clears its record. The cursor goes to the row that followed. With KMKE alone left, the
  screen and the stored plan are those after `DELETE STAR?`. One run each: the STAR's waypoint as the from waypoint, as the active waypoint, as the target
  of a Direct To, during a Direct To to KMKE behind it (with and without a waypoint in front of the STAR), as an inserted one, without the airport behind it, and the SID.
- **The crash is a defect of the program** (read; the wrong length was seen in every run): it looks up the procedure's first row after the waypoint
  is gone, finds none, and gets a negative length for a copy. So it comes with every last waypoint of a SID or STAR. Whether a real KLN 89 has
  the same defect is not known.
- **The active leg** (one run each): the active waypoint deleted made the leg from the waypoint in front of the STAR to KMKE active; with KMKE alone
  left nothing was active; a Direct To to the deleted waypoint went on outside the plan, and one to KMKE stayed on it, one number lower.
- **A scrolled list goes back to the plan's start when the target of a Direct To was deleted** (high): the target deleted with the cursor
  on, the list scrolled down or up, the cursor off: the page showed the header and the first rows at once (2 runs, 6 waypoints before). Without
  the deletion the scrolled rows stayed (1 run), as in T23.
- **A Direct To to the only waypoint of FPL 0 is not marked on the FPL 0 page** (high; no procedure needed for it; #633). The page draws
  it as a Direct To outside the plan: no arrow, no empty row above waypoint 1, dashes in all four columns, blank in OBS mode. The value was
  read at a STAR's last waypoint, whose header keeps the label off its row.
    - **Only that page:** the Direct To belongs to the plan. The ACT pages show the arrow and the number 1 (without a number once the waypoint is
      deleted too), and all NAV, CAL and OTH pages and the Direct To page were compared with a plan of two: only the destination differs.
    - It is the same with one waypoint from the start, with the others deleted and after `DELETE STAR?`. A second waypoint entered in front or
      behind brought the arrow and the distance back, after 2 to 3 s at the most.
    - With the cursor on while the second waypoint is deleted, the empty row stays, the arrow goes and the value turns to dashes within 5 s;
      with the cursor off the waypoint moves to the top row (1 run).
- **A plan that is one procedure waypoint alone starts at the header** with the cursor off, also with nothing active: `TRUDO1-STAR`, `1.TRUDO`,
  `2:_____` (2 runs, high). The empty row with the label comes only when the cursor goes back to the label.
- Method: runs at 7 to 11 times the normal speed with many instances side by side at times lost the position and showed dashes everywhere;
  the readings above are from runs at 4 to 5 times, or agree with them.
- Outcome: both units already take the header with the last waypoint, and their plans agreed with the trainer's (the KLN 89 in every case,
  the KLN 90B with a STAR between two en route waypoints); tests hold it now. The Direct To to a plan's only waypoint was filed as #633 for both
  units and fixed. The start at the header is #634.

**2026-12-27, an ident no waypoint has in `Ref` of USR 2 (#635)** (an agent check on the local KLN 89 trainer with hidden instances)
- **It is refused with `NoSuch` / ` Wpt`** (high) in reverse over cells 0 to 5 of the third and fourth row, gone within 5 s, and no
  creation is offered. The field goes back to what it held, with the cursor on it: blank on the R/D form of a creation (3 runs, 2 with the
  form's own ident and 1 with another), the reference before (`AUW`) on USR 2 of a stored waypoint (1 run); Rad and Dis stay.
- So `Ref` of USR 2 differs from `Ref` of INT 2 and from SET 1, which start a creation (2026-12-05), and from the guide's general note on 4-30.
- Outcome: #635. Our USR 2 offers the creation there; it is to follow the trainer, the guide's note being an error (the maintainer,
  2026-12-27).

**2026-12-27, `Ref` of USR 2 inside a creation started elsewhere (#635)** (a second short check of the day)
- **It refuses an unknown ident there too** (1 run, high): the unknown `QZ` typed on SET 1, `User Pos R/D?`, the unknown `QX` in `Ref`: `NoSuch` /
  ` Wpt`, `Ref` blank with the cursor on it, the form still on screen. An outer click moved the cursor to `Rad` and left the message.
- Outcome: #635, fixed: `Ref` of USR 2 refuses the ident wherever the page shows.

**2026-12-28, the alert between waypoints on short legs (#623)** (an agent check on the local KLN 89 trainer with hidden instances at speed 4: STARs
of a data base of our own with legs of 1 NM, the guidance state in memory and the arrow of NAV 1 sampled every 0.06 s. 8 runs: at 239 kt turns
of 0 and 5 and 30 degrees with turn anticipation on and off, and of 0 degrees with every waypoint marked as a fly-over in memory; at 119 kt 0 degrees with it off.)
- **In the first calculation of every leg the alert is off, also where the one of its waypoint is already due** (high, in every run at every waypoint):
  about 1.0 s in the state, and the arrow stands steady for 0.6 to 0.8 s of it. Then the alert, or the next turn, starts.
- With turn anticipation it comes after the turn, whose own calculations have the alert; a next leg straight ahead has one calculation of turn. Without turn
  anticipation it is the calculation that changes the waypoint.
- **It corrects "The alert goes on through both" of 2026-12-26** (report-straight-turns.md, section 3): between two turns on a short leg there is this gap.
- Outcome: #623 had expected the alert to stay on. Both units now have the gap where a leg begins after a sequencing or a turn, except where our
  roll-in, which the trainer lacks, starts the next turn before the last one has ended; before, they had it only where a waypoint was
  sequenced without a turn, and not always there (the maintainer, 2026-12-28).

**2026-12-28, how often the unit calculates (#643)** (the trainer's program read with the disassembler, and the guidance state of the flights of the
block before, sampled every 0.06 s)
- **The navigation is calculated once a second** (read and observed, high). The timer thread starts the task that computes the distance, the DTK, the
  sequencing and the waypoint alert every 1024 ticks (0x448C1A; the task: 0x40870F, the calculation: 0x41C8AC). A clock on the same timer
  advances every 4 ticks and starts again at 22,118,400, which is 86,400 times 256: so a tick is 1/1024 s.
    - The task counts 60 of its runs and then starts another task, and logs `NAV Slow overrun!` when a run comes more than about 1.15 s after the
      last one.
    - Flown, the period was 0.975 s of the trainer's time: the PC program makes 21 ticks in 20 ms, 1050 a second, and 1024 of them take 0.975 s.
- **A second task is started about 10 times a second** (every 102 or 103 ticks, 0x408674) and writes the cross track in the guidance state: it
  changed about every 0.1 s, the distance once a second (read and observed, high).
- Open: where the fast cross track goes (the CDI, the pages, the outputs, or only the take-home autopilot), and which event sets the
  counter of the slow task to 870 of its 1024 ticks (0x448D3A).
- It is the PC program, not the memory of a real unit. Its texts name the unit's own tasks (`RTI 1 KHZ task started`). For the KLN 90B the
  rate rests on the Tu-154 video (`klncore/src/TickController.ts`).
- Outcome: the units calculate once a second already. The cross track was filed as #643 for both units.

**2026-12-28, the window of FPL 0 over one procedure waypoint alone (#634)** (an agent check on the local KLN 89 trainer with a hidden
instance at speed 4: TRUDO1 loaded into an empty FPL 0, KMKE and then the STAR's waypoints deleted down to TRUDO, nothing active. 1 run,
every step read from the text buffer.) It adds the cursor to the check of 2026-12-27.
- **Two views of the same three rows** (high): `TRUDO1-STAR`, `1.TRUDO`, `2:_____` from the top row, or an empty row with the label above them.
- **Only the cursor coming to the label brings the empty row** (high): counter-clockwise from `2:_____` over `1.TRUDO` to `CHANGE STAR?` the header
  stays on the top row, and the next click shows the label above it.
- **From the label clockwise nothing scrolls** (high): the empty row stays while the cursor goes down to `2:_____` in the bottom row, and when
  the cursor goes off. It is gone when the page is left and shown again, and after `Delete FPL?` is asked and dropped.
- **An entry changes neither view** (high): in front of `1.TRUDO` and at `2:_____` the top row stays, and in front of the header the entry takes the top
  row, or the row under the label. CLR brings the rows back.
- Outcome: #634, fixed.

**2026-12-28, the window of FPL 0 at the end of a plan** (the same instance as the block before; a plain plan `ADAME BAE OSH C29 FAH` with nothing active,
and the STAR with KMKE. 1 run each.)
- **CRSR with a header on the top row lands on the header** (high, 3 times): `CHANGE STAR?`, nothing scrolls, as on 2026-12-11. With the empty row in view
  it lands on the label.
- **The cursor goes onto the last waypoint in the bottom row without a scroll** (high): rows 2, 3, 4, 5 with the cursor on 4 and on 5; the next click, onto
  `6:_____`, scrolls to 3, 4, 5, 6.
- **An append shows the next blank row under the entry** (high): `3:ADAME` and `4:_____` below it. In the bottom row the entry stands alone and
  nothing scrolls.
- **A deletion keeps the top row** (high): rows 3, 4, 5, `6:_____`, waypoint 5 deleted: 3, 4, `5:_____` and an empty row, also after the cursor went off and on.
- **`Delete FPL?` gives up a scrolled view** (high): rows 1, 2 and 5 under the question, and 1, 2, 3, 5 after CLR.
- Outcome: filed as #644 to #648 for the KLN 89. The numbered plans were not looked at then; the next block has them.

**2026-12-28, the window of the flight plan pages (#644 to #648)** (an agent check on the local KLN 89 trainer with hidden instances at speed 5,
text and cursor marks read from the text buffer; the data bases differ from the original only in the STARs and the SID of KAUW. Numbered plans
included. The rows and the run counts are in [the report](kln89-trainer-data/2026-12-28/report-fpl-window.md).)
- **A deletion keeps the index of the top row** (high), also by `DELETE STAR?` and on a numbered plan. The cursor stays on the deleted place,
  after `DELETE STAR?` on the waypoint behind the STAR. A gap of one waypoint before the last one closes by itself with the deletion; a larger
  one stays (`3 / 4 / [5:STE] / 8:DLL`). Deleting on from the end can leave the blank row alone on the top row.
- **An append shows the next blank row under the entry** (high), on a numbered plan too, and the row goes as soon as the entry makes the 20th en
  route waypoint. This was seen only with a STAR in the plan; on a plain plan that row is out of view. In the bottom row the entry stands alone. After the second ENT the cursor is on the row behind the entry, with a scroll of one
  row where that takes it.
- **The cursor goes onto the last waypoint in the bottom row without a scroll** (high), on a plan of 5 and of 20 waypoints; the inner knob there
  draws the entry in the bottom row, also without a scroll.
- **Past `*NO WPT SEQ` in a long plan the cursor scrolls as anywhere** (1 run): with en route waypoints behind the approach, the click from the
  waypoint in front of the fence onto the one behind it puts that one in the third row, two rows on, and the last waypoint is reached in the
  bottom row without a scroll.
- **Under `Delete FPL?` the rows start at waypoint 1 and the last waypoint is in the bottom row** (high), with an active leg too. Dropped by CLR,
  CRSR or a knob, the page is drawn as if newly shown; leaving the page instead ends in that view too. The leg 11-12 of 20 is 1 run.
- **During a Direct To to waypoint 1 there is no empty row under the question** (high, 2 runs each): the label stands beside waypoint 1, the
  arrow shows, and the empty row is back after it. A plan that starts with a STAR has its header on the top row during a Direct To to the
  STAR's first waypoint, without an empty row.
- **CRSR with a header on the top row lands on the header and nothing scrolls** (high): STAR, approach and SID. Counter-clockwise the waypoint
  above scrolls in and takes the cursor; only a STAR with nothing in front brings the empty row and the label. With `*NO WPT SEQ` on the top row
  CRSR lands on the label beside it.
- **The cursor going off leaves the view, or the view goes to the active leg** (high on the readings): the row in front of the active waypoint
  on top, but no further down than what puts the last waypoint in the bottom row. It left the view where nothing had changed and went to the
  leg after the plan was built under the cursor. What decides between the two, the active waypoint, the kind of guidance, the alert and the
  mode, is in the block on cell 7 below.
- **A later reading of that view** (high; the report's "Cursor off, addition"): the limit holds with a procedure's header in front of the active
  waypoint too, by a leg and by a Direct To. The row in front of the active waypoint can be the fence `*NO WPT SEQ`, which then takes the top
  row. A header between the from and the to waypoint has the middle piece of the leg symbol in cell 7. No approach of the trainer's data ends
  at its MAP, so that plan was not seen.
- The report proposes a rule for the top row. It is an interpretation of these readings, not a reading.
- Not settled: `DELETE APPR?` and `DELETE SID?` were not run; how the active leg anchors the view in a plan with more than one procedure.
  Whether the cursor going off reacts to a changed leg or to any recalculation is answered by the next block, on cell 7.
- Outcome: #644 to #648 confirmed. #650 (the view on the active leg) and #651 (the view when the cursor goes off) filed for the KLN 89,
  as were #655 (the middle piece of the leg symbol) and #656 (the fence as the row in front).

**2026-12-28, the symbols in cell 7 of FPL 0 and the view during the alert (#655 to #659)** (an agent check on the local KLN 89 trainer;
cell 7 read as character codes of the text buffer and the flashing from its attribute, repeatedly in each state; the alert runs flown at
150 kt, speed 5. The rows and the run counts are in [the report](kln89-trainer-data/2026-12-28/report-fpl-window.md), "Cell 7 of a header",
"Entry and alert on FPL 0", "Kept view, two more cases" and "OBS mode and the kept view".)
- **A header between the from and the to waypoint has the middle piece of the leg symbol** (high), an approach's also while it reads
  `CHANGE APPR?`; behind a STAR, the STAR's own header has nothing. **The cursor changes no symbol.**
- **An open entry removes every symbol, the arrow of a Direct To too** (high, 1 run of the entries in front of waypoints and at the blank
  row); CLR brings them back.
- **In the alert the to symbol and the arrow flash; the from symbol and the middle piece do not** (high), wherever the cursor is.
- **The fence `*NO WPT SEQ` really is the row in front** (high on the anchor; the deciding reading, four waypoints behind the fence, is 1 run):
  a Direct To the missed approach's holding point puts the fence on the top row, also where the limit would allow a lower one.
- **The start of the alert sets the view anew** (high), and so does a turn that starts without an alert before it: with the cursor off at
  once. With the cursor on the rows do not move; cursor off during the alert goes to the active waypoint.
- **The end of the alert sets it too** (high; the report's "Kept view, two more cases", as for the next two bullets): a view scrolled during an
  alert that was on the page with the cursor off goes to the leg when the alert ends, with no sequencing (5 runs), or with the cursor on at
  that moment, at the next cursor off (2 runs).
- **An alert that starts and ends while the cursor is on leaves no trace** (high, 5 runs): the scrolled rows stay at cursor off.
- **An edit that gives the active waypoint another number counts** (high): after an entry in front of waypoint 1 during a Direct To to it, the
  empty row stays while the cursor is on (4 runs) and is gone with the cursor off (2 runs).
- **The mode, Leg or OBS, sets it too** (high; the report's "OBS mode and the kept view", as for the next three bullets). Into OBS mode the key puts
  the cursor on the course, from off or from a row, and a scrolled view stays as long as the cursor is there; with the cursor off it is set
  anew. Back to Leg it is set anew at once. The same with a Direct To to a waypoint of the plan active (2 runs each way). That the mode counts by itself was
  read in the state that OBS mode leaves behind (6 runs; the report's "OBS OBS, and `Delete FPL?` under the Direct To page", as for the next two bullets).
- **The kind of guidance counts by itself** (high): OBS mode leaves behind a third kind, to the waypoint only, with the Direct To's arrow on FPL 0 and an
  own picture on NAV 1. A plan leg against it (6 runs) and a Direct To against it (6 runs) set the view anew, with the same waypoint and mode and no
  alert. A plan leg against a Direct To was not read directly.
- **The OBS key back to Leg that turns the cursor off sets the view anew in any case** (high, 11 of 11 runs), also when nothing differs afterwards. With a
  readable course, where the cursor stays on its row, the view is only compared when the cursor goes off (6 runs).
- **In OBS mode a scrolled view stays with the cursor off** when nothing has changed since the page last showed with it off (high, 4 runs).
- **With the cursor on the course or on `Leg` no row moves** (high, 2 runs each): not at the start of an alert, and not at a sequencing, where only the
  leg symbols go on. The view is set anew when the cursor goes off.
- In OBS mode an alert that starts and ends with the cursor on the course leaves the scrolled rows (medium-high, 4 of 5 runs; in the fifth the page
  still flashed the arrow). With the cursor off its start and its end set the view (high, 4 and 3 runs).
- Interpretation of the readings above: the page compares the active waypoint with its number, the kind of guidance, the alert, and the mode with
  what they were when it last showed with the cursor off, and sets the view anew only where they differ, at once with the cursor off, else when it
  goes off. While the cursor is on, wherever it is on the page, it compares nothing. Without a comparison the view is set anew when the page shows or is uncovered with the cursor
  off, when `Delete FPL?` goes, and by the OBS key that turns the cursor off, for a reason that is not known.
- Not read: going from the alert into the turn, a leg that changes and changes back while the cursor is on, and an open entry during an alert.
  The leg from the missed approach point to the holding point could not be made active.
- Caveat: some runs showed no reaction to the alert at all, no flashing either, while the guidance state went on. The report takes these for
  the trainer no longer updating its page, not for the unit's behavior (medium).
- Outcome: #655 and #656 confirmed. #657 to #659 filed for the KLN 89.

**2026-12-28, covering pages and the course field (#661, #665, #667)** (an agent check on the local KLN 89 trainer with hidden instances; text
and cursor read from the text buffer and the unit's memory. The trainer never has a readable course: the two routines that answer for it were
led to a flag and a course of our own in memory, so that the real unit answers them that way is an inference. The rows and the run counts are
in [the report](kln89-trainer-data/2026-12-28/report-fpl-window.md), "Covering pages, and the course field" and "The cursor under covering
pages".)
- **A covered flight plan page is drawn anew when its cursor was off, and loses nothing when it was on** (high), FPL 0 and a numbered plan:
  off, FPL 0 comes back on the active leg and a numbered plan on its first rows; on, the same rows with the cursor on the same field.
- **The course keeps the cursor when it becomes readable** (high): nothing moves, the inner knob does nothing (2 runs), and the outer knob goes to
  the field of the top row without a scroll (4 runs). The same click goes to the top row when the course is not readable (high).
- **The course is reached again only from waypoint 1 at the top of the list, and not at all when it is readable** (2 runs each).
- **CRSR in OBS mode with a readable course lands where it does in Leg mode, on the label** (high).
- With `*NO WPT SEQ` on the top row that click puts the cursor on the fence's row (2 identical runs); no other way onto it was seen, so this is
  taken for a trainer defect. CLR, ENT and the inner knob there were not tried. No way was found to have the cursor on `Leg` over a scrolled page.
- By-catch: right after the OBS key put the cursor on the course over FPL 0, the first outer click does nothing (5 of 5 runs); after CRSR it
  works. Taken for a trainer defect.
- **MSG and NRST leave the cursor on its field, on every page tried** (high), not only on the flight plan pages. On FPL 0 an open entry and
  `Del XXXXX ?` are closed, the cursor on their row, under D-> too; `DELETE STAR?` stays and is live.
- **`Delete FPL?` goes under D->, NRST and MSG, and the cursor goes off with it** (high, 2 runs each): FPL 0 comes back on the active waypoint, without a
  cursor. The Direct To page offers the active waypoint. By-catch: one click right on that page with its cursor off showed FPL 0 and did not turn on
  to CAL 1 (4 of 4), as if the click had dropped the question.
- **CRSR on the message page closes it and turns the cursor beneath off or on, and FPL 0 goes by the state after the key** (high, 3 runs): off, it is
  drawn anew; on, the scrolled rows stay with the cursor on the label. The outer and the inner knob close the message page and act on
  the plan's cursor with the same click; CLR and ENT do nothing there (high).
- **The OBS key back to Leg mode with a readable course leaves the cursor on its row of FPL 0** and the rows as they are, where it goes off with a
  course that is not readable (high).
- Outcome: #661 and #665 confirmed. #667 to #669 filed.

**2026-12-29, how the unit rounds the altitudes it shows (#683 to #690)**

The trainer simulates no receiver, no altitude input and no air data, but its program has the unit's display code for them. The values were
written into the memory of a hidden instance, or the function that supplies them was made to answer them, and the program's own code drew the
page (high, read from the screen, unless noted).
- **OTH 1, GPS altitude:** in feet to the single foot, the fraction cut off (1457.9 ft: `1457ft`; -1234.7 ft: `-1234ft`); in meters to the nearest 10 m of
  the whole feet (1450 ft: `440m`; 1499.4 ft: `460m`; 9999.2 ft: `3050m`; -1234.7 ft: `-380m`).
- **OTH 1 overflows in feet:** the number shown is a signed one of 16 bits, and one that does not fit the five cells is dashed. 32767.9 ft:
  `32767ft`; 32768.5 to 55530 ft: `-----ft`; 55540 ft: `-9996ft`; 60000 ft: `-5536ft`; 65535.5 ft: `-1ft`; 65540 ft: `4ft`; 70000 ft: `4464ft`; -9999.5 ft: `-9999ft`;
  -10001 ft: `-----ft`. In meters the same altitudes show rightly (41000 ft: `12500m`; 70000 ft: `21340m`).
- **OTH 1, position error:** above 99.99 the value stays `99.99` with a `>` in the cell before it (150 NM: `Error>99.99nm`; 99.5 NM: `Error 99.50nm`).
- **Self test, altitude:** to the nearest 100 ft, or the unrounded feet converted to the nearest 10 m (1783 ft: `1800`, `540`; 1749 ft: `1700`, `530`; 1750 ft:
  `1800`, `530`; -120 ft: `-100`, `-40`; 12345 ft: `12300`, `3760`).
- **ALT 1, MSA and ESA in meters:** to the nearest 10 m, also downward (2800 ft: `850m`; 3200 ft: `980m`; 3500 ft: `1070m`; 4200 ft: `1280m`; 4300 ft: `1310m`).
  CAL 1's ESA has the same rule (from the program, not read on the screen).
- **APT 1, elevation:** stored in tens of feet; in meters that figure converted and rounded to the single meter (800 ft: `244m`; 910 ft: `277m`; 880 ft: `268m`;
  730 ft: `223m`; 770 ft: `235m`).
- **OTH 12, Prs and Den:** to the nearest 100 ft, or the unrounded feet converted to the nearest 10 m (4940 ft: `4900ft`, `1510m`; 4960 ft: `5000ft`,
  `1510m`; 8749 ft: `8700ft`, `2670m`).
- **SUA 1, limits** (from the program, not read on the screen, because the demo data has no airspace): stored in hundreds of feet; in meters those
  converted to the nearest 10 m.
- Outcome: #683 to #689 filed for the KLN 89. #690 for the KLN 90B's airspace messages, which follow the KLN 89 where no source of their own
  contradicts it (the maintainer, 2026-12-29). The overflow of the GPS altitude is copied (the maintainer, 2026-12-29).

**2026-12-29, the inner knob on the approval of an airport (#638)**

KMSN typed on the Direct To page of a hidden instance and ENT, then the knobs and keys on its approval, one run each (high, read from the text
buffer).
- **The inner knob walks every sub-page of the approval, as on the pages of the tree:** clockwise APT 1, 2, 3, both of `APT+4`, all seven of
  `APT+5`, APT 6, 7, 8 and APT 1 again; counter-clockwise the same way back, so that APT 5 and APT 4 are entered on their last sub-page.
- **The approval has APT 7 and APT 8 too** (`No SID/STAR` / `In Data Base` / `For This Airport`, and the list of approaches).
- **CRSR on the second sub-page of APT 4 stays on it:** the same runways with the cursor on the ident; after a second CRSR the inner knob goes on to APT 5.
- CLR there returns to the Direct To page with an empty field, ENT flies the Direct To, both as from APT 1.
- Not read: the outer knob from a later sub-page; an airport with SIDs and STARs; the keys on the lists of APT 7 and APT 8 in the approval.
- Outcome: #638 confirmed. #691 filed for APT 7 and APT 8.

**2026-12-29, APT 7 and APT 8 on the approval of an airport, and the page a type comes back on (#691, #692)**

Hidden instances, one run each (high, read from the text buffer): KAUW of the modified data base ARCSID with one SID and three STARs, KORD without
either, BAE for the VOR pages. The waypoint was typed on the Direct To page; the data base was expired.
- **APT 7 has its two sub-pages in the approval too:** clockwise APT 6, `SID` and `STAR` of `APT+7`, APT 8, APT 1; counter-clockwise the same way back,
  so that APT 7 is entered on the STARs. The ident is in reverse video and no cursor shows. An airport without either shows `APT 7` with
  `No SID/STAR` / `In Data Base` / `For This Airport`.
- **ENT on APT 7 and APT 8 approves the airport** (the Direct To is flown) and selects no procedure; CLR drops the approval.
- **CRSR there ends the approval on the same sub-page with the cursor on the first procedure, and `D Base` / `Expire` shows** in the scratchpad; without a
  procedure the cursor is on the first cell of the ident, with the same message. A second CRSR turns the cursor off, and the inner knob goes on
  from that sub-page.
- **The page type comes back on the page number the approval was on, however the approval ended** (the outer knob, CLR, ENT): VOR 1 after an approval on
  VOR 1 although the type was left on VOR 2, and the other way round; without an approval it came back on VOR 2 (2 controls). After CLR and ENT it
  shows the type's own waypoint, after the outer knob the approval's. APT 8, APT 7 and APT 5 came back likewise after the outer knob, APT 7 and APT 5 on
  their first sub-page.
- Not read: the outer knob from a USR page; ENT and CLR for the page number of another type than VOR.
- Outcome: #691 confirmed. #692 filed for the page number.

**2026-12-29, the page a type comes back on: the page viewed last (#692)**

Hidden instances, one run each (high, read from the text buffer). It goes on from the block above; the types were called up again with the outer knob.
- **An airport after ENT and after CLR:** the approval of KMSN turned to `APT+5`, second sub-page; the APT type came back on `APT+5`, first sub-page,
  with its own airport.
- **The page beneath counts again once it shows again:** a Direct To over APT 4 of KAUW, the approval of KMSN on APT 1, CLR twice: APT 4 showed, the
  inner knob went on to APT 5, and in another run the outer knob and back came to APT 4. INT 2 with an intersection approved for its `Ref`: INT 2
  again, also after the outer knob and back.
- **It counts as soon as the page over it is dropped:** the same Direct To, CLR, and NRST from the Direct To page, ENT on `VOR?`: the APT type came back on
  APT 4 of KAUW, although APT 4 had not shown again.
- **A page beneath that a Direct To replaces does not count:** the same Direct To with ENT went to NAV 1, and the APT type came back on APT 1.
- **The creation of a user waypoint,** USR left on USR 3: with only the choices (`USR 0`) shown, USR 3 again, after CLR and after the outer knob; after
  the L/L form USR 1 (CLR), after the R/D form USR 2 (CLR, and the outer knob). An approval on USR 1 and the outer knob: USR 1.
- By-catch: CLR on the L/L and the R/D form without an open entry ends the creation and goes back to the Direct To page (6 of 6 runs); with one it drops
  the entry first. On the USR type's own form for the ident `0` it does nothing (2 of 2).
- By-catch: NRST and MSG over an approval end it and the entry. After NRST and CLR, NRST twice, or MSG twice, APT 1 of the airport shows as a normal page
  with the cursor off, where ENT and CLR do nothing, and it is the APT type's airport.
- Not read: the third form, USR 3; the bearing line of the L/L form at CLR.
- Outcome: #692 confirmed. #693 filed for CLR on the forms, #694 for NRST and MSG over the approval.

**2026-12-29, the keys that cover a page of an entry (#694)**

Hidden instances near Wausau, one run each (high, read from the text buffer), the message page without a message.
- **NRST, MSG, ALT and D-> end the approval of a waypoint and the entry.** After NRST and CLR, MSG twice, ALT three times, or D-> and leaving the Direct To
  page, the waypoint page shows as a normal page: the page number and the sub-page of the approval (VOR 2; `APT+4`, second sub-page), no reverse video, no
  `Ent`, no cursor. ENT does nothing there, the inner knob goes on from it, and the outer knob and back shows the same waypoint. So for entries on the
  Direct To page, on SET 1 and on FPL 1, whose pages do not come back.
- **On the message page** the inner knob, the outer knob and CRSR act on the waypoint page as on any page; CRSR puts the cursor on its ident. D-> offers the
  waypoint (`BAE`), as from any waypoint page.
- **OBS does not end the approval:** with nothing active it shows `No Act` / `Wpt`, and ENT then flies the Direct To, in OBS mode.
- **The Duplicate Waypoint page goes with its entry at the same four keys** (`BAE` as a VOR and a user waypoint, made for the check): from the Direct To
  page NAV 1 shows again, from SET 1 that page with its old value and the cursor on the field. With `AUW` active, D-> on it showed a new Direct To page that
  offered `AUW`, in OBS mode too, with the title `DIRECT TO:`, and ENT kept `AUW` active. With APT 1 of KMSN beneath, the new page
  offered `KMSN`.
- **So does the `Used as:` page of the Direct To** (`UG` with KUGN NDB 23 in FPL 0): after NRST and CLR, MSG twice, or ALT three times NAV 1 showed, and D-> showed a
  new Direct To page. OBS switched the mode and left the page, whose ENT then picked entry 1. CRSR did nothing there. The fly-over question of a flight
  plan could not be raised (`TRUDO` and `CAPPY` were inserted without it).
- **The approval of a `Ref` in the R/D form of a new user waypoint** (`BAE` for `ZZB`): the four keys left VOR 1 of `BAE` as a normal page, and the creation was gone.
- **The creation of a user waypoint gives no clear picture:** its choices came back with the ident `0` while the USR type had no waypoint; with one, NRST and CLR gave
  the type's waypoint on USR 3 with the cursor on, MSG twice kept the creation of `ZZB`, and the L/L form came back as USR 1 of the type's waypoint after NRST.
  The runs disagree, so nothing is copied from them.
- Outcome: #694 confirmed, with ALT and D-> and the `Used as:` page added, and fixed for both units. #696 filed for CRSR on the `Used as:` page.

**2026-12-29, the rates, the CDI scale and the roll steering (#643, #660, #670, #671, #702)** (the trainer's program read
with the disassembler and hidden instances flown; most runs single; reports:
[rates](kln89-trainer-data/2026-12-29/report-643-rates.md), [CDI scale](kln89-trainer-data/2026-12-29/report-643-scale.md)
and [roll steering](kln89-trainer-data/2026-12-29/report-roll-steering.md)). The trainer never arms an approach by
itself; with two configuration bits set and the ramp's counter run by the timer, the program's own code made the changes
of mode and scale that count as flown here. READ = read in the program, FLOWN = seen in a run.
It corrects the block of 2026-10-19: the slow build-up of the intercept and the delay before a turn, not settled there,
are the roll steering's law and its limiter in the program, not a lagged aircraft (the take-home aircraft flies the
commanded bank exactly). It corrects the block of 2026-10-20: that no margin for the roll-in is added is true for the
DTK switch only, the roll steering commands the bank of a turn earlier. And it corrects the block of 2026-12-28 on #643
and answers its open questions: the fast task does not measure the cross track, neither from the position nor from the
position it carries forward; its value goes to the needles and the digital outputs; and the counter of the slow task is
by its use set by the receiver's time mark (high for the code, medium for the meaning).

Rates:
- **A slow task runs once a second** and works out the leg, the course, the DTK, the distance, the turns, the sequencing,
  the alert and the cross track from the position (READ and FLOWN, high).
- **A fast task runs every 0.1 s and does not measure the cross track.** It adds the speed of the cross track times 0.1 s
  to the last value; the speed comes from the slow task (READ and FLOWN, high). The end-of-turn limit, inside the slow
  calculation, reads this fast value too (READ).
- **The fast value goes to the external needle, to NAV 1 (needle and `Fly L/R`) and to the serial output.** NAV 4's cross
  track field, like every other text, changes once a second (high; the serial output's content was not decoded).
- **A new leg or course reaches the needle only at the next slow run,** also after a Direct To (8 runs) and from OBS back
  to Leg (16 runs): a key starts no calculation (high). The external needle of a real KLN 89B in a video steps once a
  second while the course is turned, which agrees.
- **It is the unit's own code** (high): it also ran with the take-home flag cleared and fixes fed by hand.
- **The software smooths nothing** between the value and the output word (READ). That the KLN 89 has an analog filter
  behind it is an inference from the KLN 94 (same processor family), whose main time constant works out to about 0.23 s
  (maintenance manual 006-15599-0001, pages 4-41 and 6-123); the KLN 90B's filter has 0.24 s (its maintenance manual).
  The KLN 89B of the video answers a step in 0.30 to 0.38 s with the indicator included, which only bounds the unit's
  filter.
- **For the KLN 90B there is no direct evidence of a fast task, and none against it.** A review of the same day found
  three hints for it, none of them proof: the faster filter of its needle compared with the KLN 90A's, the age of the
  KLN 89's code, and a bank command in the KLN 89's fast task that no output of the KLN 89 uses (the trainer's own
  aircraft would explain that one too). In a video of a KLN 90B (CV580, 15:22) the cross track text of Super NAV 5
  changes once per screen cycle of about 1.2 s, together with all other fields: that is the cycle of the screen, not of
  the calculation. No video shows its NAV 1 needle or an external needle while the cross track changes.

CDI scale:
- **The unit's step** is the widest scale the mode allows: 5 en route; in approach arm 1.0 within 30 NM of the airport
  and 5 beyond; 0.3 in approach active. Beside it there is the step the pilot has chosen and the scale in use.
- **When the unit's step changes, the scale goes in a straight line from the scale in use to the new step in 30 s,** in
  either direction (FLOWN, high). No ramp when the chosen step already is the new one, or is tighter than both the old
  and the new step: 1.0 chosen en route stays at arming (FLOWN), and 0.3 chosen in arm stays en route after GPS APR
  (FLOWN).
- **The distance in approach arm:** armed by itself and moved beyond 31 NM, the unit goes back to en route with the ramp
  to 5 (FLOWN once, moved through memory; the evidence of #700). Armed by the button, it stays armed beyond 30 NM and
  ramps to 5 (READ, medium). Armed by the button beyond 30 NM, the scale stays 5 and the ramp to 1.0 starts at 30 NM
  (FLOWN).
- **Approach active has a law instead:** 0.30 + 0.35 x the direct distance to the FAF in NM, and 0.30 without an active
  FAF (FLOWN, high); its limit of 5 is READ only. At the activation a scale wider than the law goes in a straight line
  in 5 s to the value the law will have then at the present ground speed; a tighter one takes the law at once. Flying
  back out, the scale grows with the law, also above 1.0 (FLOWN, high).
- **The knob:** the wheel is always 5, 1.0, 0.3 and wraps. A click moves one position from the chosen step, or from one
  position wider than it while a change is running, not held, and the scale in use is wider than the chosen step (the
  target of a change counts as chosen when the change begins). The chosen step itself or a tighter position is set at
  once and held. A wider position goes back to the running change, at the value it has by then, whichever position it
  is; without a change it sets that position, but nothing wider than the unit's step (READ; it reproduces every click
  sequence flown, high). So before the FAF, the 5 s line included, one click clockwise in approach active jumps to 0.30
  and the next click, either way, brings the running change back, while a first click counter-clockwise changes nothing.
  Settled after the FAF no click changes anything.
- **A leftover, taken for no rule:** when 0.3 had been chosen and GPS APR then brought active back without the 5 s, no
  click changed anything (FLOWN).
- **The field shows the scale in use,** once a second, also in a ramp; in approach active with a settled or held 0.30 the
  colon is gone (FLOWN). **The 0.3 NM discrete** is on while the chosen step is 0.3, so from the first moment of active,
  and off when a ramp out begins (FLOWN; installation manual 2-7).
- **There is no rule that ends active because the MAP is not ahead** (READ, high). GPS APR, OBS or a Direct To end it
  past the MAP, with the ramp to 1.0 (FLOWN).
- **Another approach loaded over the active one:** en route, and arm a second later within 30 NM (FLOWN).
- **A flagged navigation:** the output word is centered and the scale goes on changing (FLOWN). In take-home mode,
  flagged without the approach's integrity flag, active goes to en route with the ramp to 5 (FLOWN); with that flag,
  set by hand, active stays and the law goes on (FLOWN and READ).
- **Power on:** 5 NM (FLOWN, one relaunch).
- **A quirk:** a new ramp keeps the counter of one still running, so a ramp that is turned around jumps (FLOWN). Whether
  a real unit shows it is not known.

Roll steering (no output of the KLN 89 uses it):
- **The program holds a complete roll steering with a valid mark** (READ; FLOWN at 119 and 239 kt). The wanted bank was
  worked out again from the flights: median difference 0.000 degrees, at most 0.05 while valid.
- **Once a second the wanted bank:** a critically damped loop of 200 s natural period in the cross track and its speed,
  plus the bank of a turn or arc while on course, at most 25 degrees; off course at most a 45 degree intercept, and with
  the track more than 90 degrees off the course 25 degrees the shorter way to the course. 0 up to 30 kt of an averaged
  ground speed.
- **Every 0.1 s a limiter follows it:** at most 1 degree a second, 2 for large errors, the rate changing by at most
  1.5 degrees a second squared.
- **The turn's bank is commanded bank/3 seconds before the turn and the change of the DTK,** and ends bank/3 seconds
  before the turn's end.
- **The heading only bridges the last second:** the cross track's speed is that of the velocity of the calculation
  before, plus the ground speed times the sine of the change of heading since (READ; FLOWN with a heading fed to it: the
  formula gives the program's cross track speed to 0.001 kt and the wanted bank to 0.05 degrees). In the intercept and
  turn flights, with the heading equal to the track, offset or drifting slowly, it differed from the track alone by 0.56
  degrees at most; a 10 degree jump of the heading moved it by about 4 degrees for one calculation (FLOWN). That it is
  meant for a receiver whose velocity lags is an inference.
- **Whose code:** the unit's own, not the take-home aircraft's (high). It fits the KLN 90's description in the KA 90
  installation manual (006-00691-0003, page 3-73), so it is taken to be the KLN 90 line's (inference, medium-high);
  that a KLN 90B had the same numbers is of medium confidence. That manual has the bank commanded at the turn
  anticipation point, the program earlier. The KLN 90A probably had the output (medium-high); at which rate is
  not known.
- **Against it:** a third-party converter's manual (Icarus SAM, 0025-0107 rev. C, pages 8-9) says that a KLN 90B needs
  service bulletin SW4 for proper roll steering, so its law may have changed; what SW4 changed is not known. Also: the
  take-home aircraft flies the law, which alone would be a reason to have it; no self-test pattern writes to it and no
  text in the program names it; it works without a heading, which the KLN 90B's does not; and nothing dates it, so it
  may have been written for a later unit.
- **No video shows a flight director that a real KLN 90 drives.**

- Outcome: #643, #660, #670, #671 and #702 are being fixed with
  [the design of 2026-12-29](superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md), in both units from one set
  of rules, the roll steering in the KLN 90B only. Filed for what stays out of it: #698 (dead reckoning at a lost fix),
  #700 (approach arm ends with the distance) and #701 (the leg after a canceled Direct To past the MAP).

**2026-12-30, TO/FROM in anticipated turns (#705)** (the maintainer saw FROM on a KLN 90B for a moment in the first turn of a sim flight; the trainer's program read
with the disassembler and hidden instances flown at 160 kt, right turns, sampled every half second, one run each). READ = read in the program, FLOWN = seen in a run.
- **The rule** (READ and FLOWN, high): FROM only if the leg flown has no next leg and the distance along the course to the active waypoint is below 0. In every other
  case TO. The program compares no bearing with the DTK. It works this out once a calculation.
- **No next leg** means the last waypoint of the plan, the missed approach point, a Direct To without a plan behind it, or OBS mode (READ; FLOWN for the
  last waypoint and OBS mode).
- **So TO/FROM stays on TO from before an anticipated turn until after it.** FLOWN in turns of 60, 90 and 120 degrees and of 90 degrees onto a DME arc of 10 NM: the state, the
  triangle on NAV 1 and the external output were TO throughout, while the bearing to the waypoint was up to 107, 92, 90 and 102 degrees off the course of the turn before the bisector.
  The run of the turn off the arc ended early in the turn, TO as far as it was flown.
- **Where FROM is possible, it begins abeam the waypoint,** at 90 degrees, with no band and no hysteresis (READ). FLOWN past the last waypoint: FROM in the first calculation with the
  distance below 0, on the triangle and the output within a second. FLOWN in OBS mode at rest, 3 NM from the waypoint, the course turned in steps of 10 degrees: TO at 90 degrees, FROM
  at 100.
- **The program knows no third state.** The band of 85 degrees in the installation manual (1-4) is not in the software; it may describe what the output pair promises (inference).
- It agrees with the block of 2026-12-15, FROM only past the last waypoint. For the KLN 90B there is no evidence of its own.
- Outcome: #705 filed for both units. Our rule compares the bearing to the active waypoint with the DTK, which is the next leg's from the start of the turn, so a turn of 90 degrees or more shows
  FROM up to the bisector.

**2026-12-30, the Initialization page and the receiver's position (#639)** (the trainer's program read with the disassembler, and hidden instances whose memory was
written while the page showed; one run each). READ = read in the program, SEEN = seen in a run.
- **The page has a working position of its own,** from which it draws the coordinates and searches the reference airport (READ and SEEN, high). It starts as the
  stored position of the unit. An accepted `WPT:`, latitude or longitude changes it at once, and the reference with it (SEEN for the latitude).
- **The receiver's position does not reach the page** (high). The page runs a loop of its own; the step that copies the receiver's position to the unit's belongs
  to the loop of normal operation, which starts after the start-up pages (READ). SEEN: with the receiver's position moved from Michigan to Green Bay for 10 s the
  coordinates, the radial, the distance and `Ref` stayed, also after a forced redraw and after CRSR off and on. The trainer simulates no satellites, so no
  real first fix was seen; that a fix takes the same way is read, not seen.
- **The coordinates skip the periodic redraw on this page,** and SET 1, drawn by the same code, does not (READ).
- **`Ok?` hands the working position to the unit and to the receiver,** also without an entry (READ). SEEN with an entered latitude: the unit's and the receiver's
  position kept the old value for 20 s after the entry and took the new one at `Ok?`.
- Outcome: #639 fixed this way: the page keeps its position when a fix comes, instead of a new search for the reference as the issue suggested. The
  KLN 90B has no such page.

**2026-12-31, the aircraft's emergency battery (#711)** (the trainer's program, `KLN 89B GPS ORS 02`, read with the disassembler, and hidden instances). READ = read in the
program, SEEN = seen in a run. The trainer is fixed to take-home mode and never enters the maintenance mode, so the runs used patched private copies or values written into memory.
- **The battery is a working setting of the maintenance page** (SEEN, high). `Emerg Bat` (default N) and `Use Bat` (default 10.2 V, 0 to 33.0 V in steps of 0.1 V) were set with
  the knobs, and after a relaunch as an installed unit SET 10 had a second screen. In take-home mode the program hides it.
- **SET 10, second screen** (SEEN): ` EMERGENCY BAT` in row 0, ` Use At 10.2 V` in row 2, the value right-aligned in page-area cells 8 to 11, `SET+10` on both screens. No field: CRSR goes to
  `Leg`. The inner knob walks SET 9, both screens, SET 11 and back; the outer knob comes back to the first screen.
- **A message `Using Emergency Battery`** (READ) is in the message table without a caller. The documented `Low Bus Voltage` has none either, and neither have most hardware messages,
  so the port seems to have no power monitoring (inference). With the battery on and the voltage held at 22, 21, 9, 2, 0 and 28 V for 60 s each nothing was posted (SEEN).
- **A power-off prompt** without a caller, its start forced in memory: `Turning Power Off` / `in 30 Seconds` / `Press Any Button to` / `Remain On` in a frame of asterisks. SEEN: 30 to 00, one
  step per calculation; at 00 the program calls a power output that is empty in the port (READ). A bus voltage above 3.0 V ends it (3.0 kept it, 3.1 ended it), and so does every button and knob. The
  input is swallowed, except OBS, which acts as well. It shows over every page, the message page and the start-up pages, not over the logo and the Power-On page, where it waits.
- **The page beneath comes back as it was** (SEEN). One flaw: an open waypoint entry on FPL 0, FPL 1 and the Direct To page is kept but stands blank until the next knob click.
- **SET 10 at 0 V** (SEEN, the voltage forced, the drawing code unmodified; high): `Bus Volt    0.0V`, no dashes, the same with the alert on or off. One decimal, rounded (9.96 as `10.0V`); 100 V is
  `100V`, -1 V `-1.0V`, -10 V `-10V`, -0.04 V `0.0V`. The program has no branch for a missing or invalid voltage (READ). The delay row is `Alert Delay  15S`, two blanks, the `S` in the last cell.
- **Not known from the program:** what starts the message and the prompt, and any delay.
- Outcome: the design `kln89/docs/superpowers/specs/2026-12-31-711-emergency-battery-design.md`, with inferred triggers (the maintainer).

**2026-12-31, the first page after the start-up (#641)** (the trainer's program read with the disassembler, and hidden instances: a waypoint made active near KAUW, the program closed,
and started again at least four times from the same `user.dat` unless noted). READ = read in the program, SEEN = seen in a run.
- **Only two pages come first** (READ, high): APT 5 or NAV 1. The page shown at the power-off plays no part (SEEN: left on SET 4 with an airport active, APT 5).
- **NAV 1 after a VOR, an NDB and an intersection,** never their waypoint page (SEEN, a Direct To to each). A user waypoint
  was not run again: the block of 2026-12-06 has it, NAV 1 as well. It is also NAV 1 without an active waypoint.
- **APT 5 of an airport,** as the target of a Direct To and as the active waypoint of FPL 0 (SEEN).
- **An active approach waypoint counts as the airport of the approach** (READ and SEEN, high): with `MA12m` of an approach to KAUW active, and with a Direct To to `AUWh` or `HENNIf` (the latter one start), APT 5 of KAUW.
  This confirms the block of 2026-10-25. The airport is the one of the approach in FPL 0 (READ): with the approach deleted under a Direct To to `AUWh` the Direct To went on, nothing was
  remembered any more, and 4 of 4 starts came up on NAV 1 (SEEN). A waypoint of a SID or a STAR counts as none (READ; SEEN for a STAR: NAV 1).
- **A waypoint that was active before the approach was loaded stays itself** (SEEN): D-> `HENNI` or `AUW`, then the approach that holds it loaded. More than 40 s later the active waypoint was
  still the plain one, its ident without a suffix, and it was the one remembered: NAV 1. So the approach load does not link a Direct To to the approach's copy, unlike an edit by hand (2026-11-30).
- **Nothing active, nothing remembered** (READ and SEEN, high): the unit rewrites what it remembers whenever the active waypoint changes. After a Direct To to KAUW was canceled with an empty
  FPL 0 the start came up on NAV 1. The start-up that drops the Direct To clears it too, within a second of the first page, so a second start comes up on NAV 1 (the clearing SEEN, the second start inferred).
- **An airport without comm frequencies gives NAV 1** (READ and SEEN, high): Y72 with its frequency pointer emptied, whose APT 5 shows `COMM Freq` / `Data Not` / `Available`, came up on NAV 1
  in 4 of 4 starts; the original Y72, with one frequency, on APT 5.
- **A trap:** some closes write a `user.dat` whose block with this waypoint is marked as not valid (0x49FDBA is 0 at the start). The unit then ignores the block and starts on NAV 1, every time from
  that file. This is the trainer's file writing, not a rule; read the mark before a NAV 1 counts.
- Outcome: #641. NAV 1 was right for the types the issue asks about. Fixed in both units, the KLN 90B by the maintainer's ruling (2026-12-31): an active approach waypoint counts as the
  approach's airport while FPL 0 holds the approach, and nothing is remembered once nothing is active, where the KLN 90B shows its SUP page. Fixed in the KLN 89 alone: NAV 1 for an airport without frequencies. The KLN 90B
  keeps APT 4 there, and the page of any other waypoint, because its guide says so (KLN 90B 3-8).

**2026-12-31, the scan from an ident without a match (#642)** (hidden instances with one user waypoint, `FARR`, or three, `B`, `FARR` and `T`, each case in an instance
of its own; the screens read from the text buffer. Every line SEEN, nothing read in the program. The scan starts at the last match, as found on 2026-10-07.
The last match was a plain waypoint in all of these runs; for one reached through the nearest list see the end.)
- **A step without a neighbor shows the last match itself** (high). APT 1, VOR 1 and NDB 1: with the first entry of the list as the last match counter-clockwise, and on VOR 1 with the last
  entry (`STE`) clockwise. USR with one waypoint, 409 NM away or 43 NM away: a clockwise step from `H` shows USR 1 of `FARR`. The next step goes on from there.
- **With a neighbor the step goes to the neighbor** and passes over the last match, in both directions (`FARR` typed over with `H`: `T` clockwise, `B` counter-clockwise).
- **Counter-clockwise from the first entry the nearest list comes first** when it is not empty (VOR `AV` after `AUW`: `MTW` at rank 9).
- **With the cursor on a later ident cell the prefix is the last match's, not the typed one** (high): `C` typed over `BAE`, the cursor on the second cell: `BJB` clockwise, `BAE` counter-clockwise.
  `BB` over `BAE` with the cursor on the third cell: `BAE` both ways. `Q` after `PACKR`, the cursor on the third cell: `PAKKR`, `PAPPI`. A step without a neighbor in that
  group shows the last match, here on INT 1 too (`B` over `BADAN`, the cursor on the fourth cell).
- **USR 0 stays on the screen after some of these steps** (high): when a counter-clockwise step from the first entry finds no neighbor, when it goes into the nearest list, and when a step within the
  prefix finds no neighbor, either way. The ident cells then show the waypoint reached (`FARR`), with `USR at:` and the three prompts beneath, and further steps change the ident
  alone until one goes to a neighbor, or clockwise past the end. CRSR and the pushed knob do not change it; the message page, the NRST menu or another page type and back show USR 1 of `FARR`.
- **That screen contradicts itself:** `Present Pos?` on it, under the ident `FARR`, created the waypoint `H`, the ident typed before. So the scan did reach the waypoint, and the page is only not exchanged:
  a missed redraw (inference), perhaps only of the port to Windows, which has other redraw faults (the maintainer).
- **After a nearest waypoint the scan goes on in the nearest list** (high; two independent rounds, N 44.9 W 89.6, the waypoint reached by the NRST menu, the second character then changed to no match).
  VOR `RHI` rank 3: `GRB` 4 and `OSH` 5 clockwise, `STE` 2 and `AUW` 1 counter-clockwise. `AUW` rank 1, also the first entry of the scan list: it stays at rank 1 counter-clockwise, `STE` 2 clockwise.
  `MTW` rank 9: `AUW` plain clockwise, then `BAE`. APT `KRRL` rank 3: `KSTE` 4 clockwise. Another page type and back instead of a step shows `RHI` with its rank 3. With the cursor on a later cell
  the scan runs in the scan list. See #714 below.
- Outcome: #642, fixed in both units, the KLN 90B by the trainer because its guide does not describe the case. The KLN 89 shows USR 1 in every case (`kln89/docs/decisions.md`).

**2026-12-31, the nearest state under an ident without a match (#714)** (hidden instances, N 44.9 W 89.6, a nearest waypoint reached by the NRST menu and the pulled knob, then an ident
character changed until nothing matches; every line SEEN, nothing read in the program. The scan's steps are in the block above.)
- **The nearest state outlives an ident without a match** (high). The page keeps its nearest layout, dashed, and the rank goes. This refines the block of 2026-12-06, where a click on the ident leaves
  the nearest list: that holds once the ident matches.

  ```
  VOR 1 | RI      ---.-- |    APT 1 | K9      -----ft|    APT 2 | K9             |
        |--------------  |          |--------------  |          |--------------  |
        |                |          |-----ft  --- ---|          |---   --------  |
        |>---°To ----nm  |          |>---°To ----nm  |          |>---°To ----nm  |
  ```

  With SET 8 on meters the runway row is `-----m   --- ---`.
- **Leaving brings the waypoint back with its rank:** the other page of the type (VOR 2 of `RHI` 3) and another type and back (`GRB` 4, `RHI` 3; `KAUW` 1 on APT 2).
- **The rank is the present one:** `RHI` rank 3 typed over, the aircraft moved to N 45.6 W 89.4, where it is rank 1: a clockwise step shows `AUW` 2.
- **When the waypoint leaves the list the page turns to its plain dashed layout,** and the scan runs in the scan list (the aircraft moved to N 41.5 W 96: `STE` clockwise, back to `RHI`, both plain).
- **Any match ends it,** the same waypoint too: `RI` turned back to `RH` shows `RHI` plain, and `STE` came after it.
- **The cursor** keeps the stops of the nearest layout, the bearing field included. At rank 1 of APT 1 and APT 2 it also stops for one click where the rank was, mostly without a visible cursor; parked there
  while another airport became the nearest, the page did not follow, where with `KAUW` 1 shown it went to `KRRL` 1.
- Outcome: #714, fixed in both units, the KLN 90B for its scan, by the trainer, because its guide does not describe the case. Left out in the KLN 89: the invisible cursor stop (`kln89/docs/decisions.md`).

**2026-12-31, two readings beside #714** (hidden instances, the screens read from the text buffer; every line SEEN)
- **A page over a waypoint page ends an ident without a match:** `C` typed over `BAE` on VOR 1, the cursor off, then MSG and MSG, NRST and CLR, or D-> and CLR twice: VOR 1 shows `BAE` again. Over
  `RHI` 3 of the nearest list MSG and MSG show it with its rank. OBS opens no page there and leaves the ident. Ours keeps the ident: #715.
- **APT 1's elevation in meters:** `259m` of `02C` and the dashes `-----m` stand in cells 18 to 21 and 16 to 21, cell 22 blank, so the digits keep their cells of feet. ACT 1
  shows `259m` in the same cells. Outcome: #716, fixed.

**2026-12-31, the NRST menu and its pages with nothing to show (#654)** (hidden instances with the original data base, the aircraft moved by memory; the screens read from
the text buffer; every line SEEN, nothing read in the program. "Far away" is N 47 W 142, over the ocean. The pages were opened from CAL 2 or NAV 2.)
- **Every choice of the menu answers `No Nrst` far away** (high): `APT?`, `VOR?`, `NDB?`, `INT?`, `USR?`, `SUA?`, `FSS?` and `CTR?`, for about 4.5 s, the menu kept with the cursor on the choice.
- **CTR, FSS, SUA 1 and SUA 2 close by themselves** (high) when the aircraft is moved far away: the page shown before NRST comes back with its page number and its cursor off. The same from the second
  FSS page, and from CTR and SUA 1 with the cursor on `Leg`. Under the message page CTR waited: it showed for 0.6 s after the second MSG and then closed.
- **A SUA page closes when its area leaves the five,** with other areas still in the list (high; three cases: `MINNOW` from Green Bay to Volk Field, `VOLK SOUTH` from there to Green Bay and to Duluth).
  While the area is in the list the page keeps it and the rank changes (`MINNOW` 1, 3, 2; `VOLK SOUTH` 1, 4).
- **APT, VOR, NDB and INT do not close** (high): the page keeps the waypoint, loses the rank and turns to its plain layout.
- **The Center is searched in the background,** as the lists are (high): `CTR?` right after a move to far away still opened `MINNEAPOLIS CTR`, and right after the move back it gave `No Nrst`. So did `FSS?` and
  `SUA?`. With the aircraft moved between Green Bay and N 43.12 W 88.28 right after each change, CTR and FSS changed 13.9 to 15.3 s after the move, which with the time of the move fits a search every 16 s.
- **The demo data base has special use airspaces,** other than the blocks of 2026-12-05, 2026-12-06 and 2026-12-29 say; why `SUA?` found none then is not known. At N 43.12 W 88.28, where 2026-12-06 read
  `No Nrst`, it lists five. SUA 1 on the screen, and SUA 2, whose row 2 names the controlling agency:

  ```
  MILWAUKEE       |    MINNOW          |    VOLK SOUTH      |    MINNOW          |
  CL C  1         |    MOA   1         |    MOA   1         |    MOA   1         |
   Below  4700ft  |     10000ft-18000ft|     Below 18000ft  |     CHI Center     |
   121°      9.8nm|     132°     35.9nm|    *A/C INSIDE SUA*|                    |
  ```

- **The pulled inner knob on SUA 1** walks the ranks up to 5 and stops there (high, five places).
- **MSG over the menu or one of its pages leaves it there** (high): after the second MSG the menu, SUA 1, SUA 2, either FSS page and CTR show again. So do SUA 1 and CTR after D-> and CLR. Ours drops them on MSG: #718.
- Outcome: #654, fixed. The KLN 90B has neither the menu nor these pages; its OTH 1 and OTH 2 have texts of their own.

**2026-12-31, what a covered page looks like once it shows again (#668, #715, #718, #719)** (hidden instances with the original data base, read from the text buffer; every line SEEN, nothing read in
the program; one run per case and key unless a number stands there. The keys: MSG and MSG; NRST and CLR; D-> and CLR until it is gone; ALT three times. The cases with their keys are in
[the report](kln89-trainer-data/2026-12-31/report-overlay-pages.md).)
- **The cursor stays on its field under all four keys** (high), on every page kind tried but the ACT pages. An open entry and `Del XXX ?` close, the cursor on the field; `Delete FPL?` closes with the cursor off. The
  steps of APT 7 and APT 8 with `APPROVE?`, `CHANGE APPR?`, `DELETE APPR?`, NAV 4's open menu and the cursor on the OBS course stay and are live.
- **An ident without a match gives way to the last waypoint matched while typing** (high), on APT, VOR, NDB and INT, by all four keys: `AUW`, `B` (`BAE`), `B8`: `BAE`. The page number, the cursor and its cell stay. Over a
  nearest waypoint its rank comes back; another waypoint matched on the way comes back plain. This refines the block "two readings beside #714".
- **On the USR pages it depends on the key and on the store.** Without a user waypoint every key gives the ident `0` on the choices; a form stays with its ident and an accepted Ref, but loses an accepted latitude. With one or two
  stored, MSG keeps the ident, the choices and the forms with what was entered, and the creation can be completed (22 of 22 more runs for the ident with the cursor on it, half of them at real time). NRST, D-> and ALT
  end the creation and show the last user waypoint matched, from the choices with the cursor on the first character, from a form on the same field.
- **A creation started on SET 1, FPL 1 or the Direct To page loses its entry by every key** and is a normal USR page then: it can be completed after MSG, without an approval and without an effect on the field; CLR does nothing.
- **MSG and D-> keep the NRST menu with its cursor on the choice, and SUA 1, SUA 2, FSS and CTR with the screen, the rank and a cursor on `Leg`** (high). ALT drops them; NRST closes the menu, and puts it in the place of a result page.
- **The Save page of NAV 2 behaves like the menu:** MSG and D-> keep it, NRST and ALT drop it. A typed ident stays, closed, the only entry that keeps its text. `Overwrite:ZZA ?` stays live.
- **The ACT pages stay under MSG, and come back to ACT 1 of the active waypoint with the cursor off after NRST, D-> and ALT** (high; 2 runs each for a scanned waypoint). The Direct To page still offered the scanned one.
- **The Direct To page** goes by MSG, NRST and ALT, as recorded on 2026-12-06. With its cursor off only MSG takes it away; NRST, ALT, D-> and CLR do nothing (2 cases), taken for a trainer defect.
- **NRST or ALT on the Direct To page over the NRST menu, SUA 1, ALT 1 or the Save page drops both** (high; Follow-up 3 of the report, two runs per case, from CAL 2 and NAV 2, the Save page from NAV 2). NRST opens one new menu with the cursor on `APT?`,
  and CLR then shows CAL 2 or NAV 2 with the cursor off; ALT starts at ALT 1, over ALT 1 too, then ALT 2, then the page.
- **A key on the message page acts on the page as restored:** on `B8` over `BAE` the inner knob gives `BB`, CRSR shows `BAE`, D-> offers `BAE`. On the menu the outer knob goes on from the kept choice.
- The message page's contents make no difference: none, one or three messages. A list of more than one screen was not tried.
- **The third-party AVsoftech KLN 90B trainer, which is unreliable,** with an empty message page: MSG and MSG leave everything as it was, on both sides: an ident without a match with the creation page and the cursor on
  APT, VOR, NDB, INT and SUP, half typed entries, `DEL KORD ?`, `DELETE FPL?`, the approval of a waypoint (against #694), the ALT page, the Direct To page and Super NAV 5. Leaving the page is mixed: after the outer knob VOR and
  NDB show the last waypoint matched, SUP keeps the typed ident and the creation page, and APT shows the typed ident over the data of another airport. MSG and ENT over VOR left the typed ident there (one run).
- Outcome: #668 and #718 confirmed, #718 and #715 widened, #719 and #720 filed. #720, for the KLN 90B, follows the KLN 89 trainer on every page.

**2026-12-31, the Direct To default past the MAP, by page (#653)** (hidden instances with the original data base, read from the text buffer; every line SEEN, nothing read in the program. KUGN NDB 23,
`UGi UGf RW23m UGh`, and KAUW VOR/D 12, whose MAP is `MA12m` and whose holding point is `AUWh`: a Direct To to the MAP, flown over it at 120 kt and stopped 1.0 to 1.6 NM past it. The lines hold for both
approaches. The first runs on NAV 4 were discarded, because the trainer's pages were frozen before the MAP; the runs used showed NAV 1's bearing back to the MAP right before.)
- **NAV 4 with the inner knob pushed in offers the holding point** (high), as NAV 1, CAL 2 and FPL 0 without a cursor do, and one ENT flies it.
- **NAV 4 with the knob pulled out offers the waypoint of the scan field** (high): the MAP itself before the first click, and again after a click right and one left; ENT flies the Direct To back to the MAP. One
  click right offers the holding point. After a click to another waypoint, pushing the knob in brings the holding point back.
- **The knob pulled or pushed on the message page closes that page** (high; both approaches, each way, #721), and D-> then offers the default of the knob's new position: the MAP after a pull, the holding
  point after a push.
- **ACT 1 on the MAP and FPL 0 with the cursor on the MAP offer the MAP** (high).
- **Before the MAP** (KUGN) NAV 4 with the knob pushed in offers the active `RW23m`.
- **After ENT the unit is on NAV 4 again when D-> was pressed there** (high): past the MAP with the knob in or out, and with it in on a plain Direct To to BAE and MSN. From NAV 2, NAV 3 and VOR 1 it is on NAV 1. Until
  now this was known only from an empty NAV 4 (2026-12-27). The next block has the rest.
- Outcome: #653, fixed. The KLN 90B's Super NAV 5 already offers the missed approach while its scan window is hidden (pinned).

**2026-12-31, the page after a Direct To made on NAV 4 (#728)** (hidden instances with the original data base, a Direct To to BAE active, read from the text buffer; every line SEEN, one run per case)
- **NAV 4 comes back as it was** (high): after a typed `MSN` with its approval on VOR 1, with the cursor on the range (`Menu?` shown), with the menu open and its cursor on `SUA:off`, in OBS mode with the cursor on the
  course, and with the message page closed by D->. With the inner knob pulled the scan field shows the new active waypoint.
- **The declutter ends with D-> on NAV 4** (high; the map read from pictures of the window): the VOR layer hidden with CLR is back after ENT (2 runs) and after D->, CLR, CLR (2 runs), and after NRST, CLR (3 runs). After ALT three
  times (1 run) and MSG twice (1 run) it stays hidden.
- **The knob pulled on a page over NAV 4 closes NAV 4's menu and turns its cursor off** (high; one run a case, the Direct To page two): on the Direct To page left with ENT or with CLR twice, the NRST menu left with CLR, ALT 1 left
  with ALT twice, and the message page, which the pull closes at once. NAV 4 then shows the scan field on the active waypoint, and the next click scans (#721).
  Pulled and pushed in again there, the menu is still open with its cursor (2027-01-01, 4 runs: the Direct To page twice, the NRST menu, ALT 1): only the position of the knob when NAV 4 shows again counts.
- **The scan field keeps another waypoint scanned** under the message page, also when D-> was pressed before MSG (one run each), and goes back to the active one after NRST and CLR and after ALT three times (one run each). Ours does the same.
- **The scan field with the active waypoint outside the plan** (2027-01-01, high, 3 runs; FPL 0 with KUGN NDB 23, a Direct To to BAE): the pull shows `BAE`; counterclockwise come `UGh`, `RW23m`, clockwise back over `UGh`, `BAE` to `UGi`. So `BAE`
  is a step between the last and the first waypoint in both directions, as ours has it, and D-> offers it. Outcome: #733, fixed for the KLN 90B, whose scan window started on the first waypoint of FPL 0, and #736, by which its scan wraps too. Both guides
  say in the same words that the scan ends at the ends of the plan (KLN 90B 3-38, KLN 89 3-44); the KLN 89 trainer does not do so.
- **CRSR does nothing on NAV 4 while the knob is pulled** (high, 2 runs): no cursor, and the next click scans. With the knob pushed in CRSR turns the cursor on again. A
  pending `MOVE?` of the scan field stays and CLR withdraws it (2 runs), and OBS lays the course but puts no cursor on it (1 run). Outcome: #731, fixed in both units; on the KLN 90B by the maintainer's ruling of this
  day, which replaces the one of #394 (CRSR opened the menu of Super NAV 5 with the knob pulled).
- **A page over NAV 4 leads to NAV 1** (high): D-> on ALT 1 and on the NRST menu, both opened from NAV 4, and on the nearest airport's page.
- **The third-party AVsoftech KLN 90B trainer** (the maintainer's own checks): after a Direct To made on Super NAV 5 it stays on Super NAV 5, and a menu that was open
  is open again. Pulling the inner knob closes the menu there, as on the KLN 89 (#394).
- **More of the AVsoftech KLN 90B trainer on Super NAV 5** (an agent check of about 35 minutes in the virtual machine, with the maintainer's permission; every reading with its runs in
  [the report](kln89-trainer-data/2026-12-31/report-avsoftech-super-nav5.md), the pictures in the maintainer's library, `2026-12-31/avsoftech-super-nav5/`):
  - After a Direct To in OBS mode the course to set shows over the map (about 10 runs; first seen by the maintainer): inverse and steady, 11 columns wide at the right edge, in the row of the map scale, over the scan window, for 5 s
    from the ENT, also across a change to NAV 1 and back. `NO APPROACH` (3 runs) and `INVALID ADD` (2 runs) are not shown there. Outcome: #732, fixed for the course and `NO INTRCEPT` (below); the other messages wait for the status line as before.
  - `NO INTRCEPT` could not be read: that trainer models no DME arcs. KOTH VOR-B via `D164J` gets no computed intercept and is drawn as a straight line, and CLR on its entry never asks `MOVE ?`, neither on FPL 0 nor in the scan window (5 tries).
    Ours shows it on Super NAV 5 in the place of the course, by the Pilot's Guide (KLN 90B 6-17, which describes both pages) and the maintainer's decision of this day.
  - The left cursor, the menu and the declutter stay under MSG, ALT and a flown Direct To. The KLN 89 trainer ends the declutter with D->, and the KLN 90B follows it.
  - The pull and the push of the right inner knob leave the message page open (8 pulls, 3 pushes), against the KLN 89 trainer, which the KLN 90B follows (#721). A knob pulled there had no effect afterwards, which looks like a defect.
- Outcome: #728, fixed in both units, and #730, by which the KLN 90B's Super NAV 5 also keeps its cursors under the ALT page and the Direct To page, and its declutter under the ALT page. On the KLN 90B only Super NAV 5 stays; every other pair of pages follows 3-28 of its guide.

**2027-01-01, the column title of a numbered flight plan in OBS mode (#663)** (one hidden instance with the original data base, read from the text buffer; FPL 1 with BAE, OSH and MSN, activated with `Use?`, so that BAE - OSH was active; every line SEEN, one run)
- **The title stays `Dtk` on a numbered plan in OBS mode** (high), over the courses of its own legs, 345° and 212°, with the cursor on the course and with it off. With the course turned to 010 the rows and the title
  stayed as they were. CLR on the title steps `Dis`, `Dtk`, `Dis` in OBS mode as in Leg mode.
- **FPL 0 in the same state reads `OBS`** over the selected course (10°) beside the active waypoint, and nothing beside the later one, as on 2026-12-07 and 2026-12-08.
- An empty numbered plan (FPL 17) reads `Dtk` in OBS mode too, also with a Direct To to GRB, outside FPL 0. So does FPL 1 in the hidden OBS mode without an active waypoint (`No Act Wpt`).
- Outcome: #663, fixed. The KLN 90B has no such title: the heading of its D/T 3 page is fixed.

**2027-01-01, the range AUTO of NAV 4 (#662)** (hidden instances with the original data base; the rule READ in the program, 0x44C5A3, 0x44E789 and 0x44CA20, then compared with the range SEEN on the screen while the aircraft
was put at random places 0.5 to 400 NM from the active waypoint on random tracks: 401 places in the first round, in north up, DTK up, TK up and OBS mode; all agreed, and so did every change of the range)
- **What counts:** the active waypoint and the next other waypoint of FPL 0, while the active one is the MAP the active one alone. In OBS mode with a plan the next one counts too (high: the active one alone is wrong at 42 of 55 places,
  both together at none). A target off the plan counts alone.
- **How far away a waypoint is** (high): ahead its offset, to a side its offset times 1.15 x 20/56 in north up and 1.15 x 29/56 in DTK up and TK up, and **behind in DTK up and TK up four times its offset**, where the map reaches
  only 10 of its 40 rows. The largest of these is the range needed, in OBS mode times 1.3. The range is the smallest of the list greater than it. So a waypoint 50 NM behind takes 240 in TK up and 60 in north up.
- **The range is kept** (high) until 1.1 times it is needed, and left downward when less than 0.87 times the next smaller one is needed. The offsets are whole pixels of the range that shows, which puts the steps of 2026-12-08 exactly
  where they were read: 7 to 5 at 10.7 NM abeam, 5 to 3 at 6.4 NM.
- **Too far away:** a waypoint beyond 500 NM, which is 125 NM behind in DTK up and TK up, does not count, and with none that counts the range is 500 (high for the range shown with a waypoint so far behind).
- **A waypoint can stand off the map for a while:** ahead, up to a tenth of the range beyond the top edge, until the next range comes (READ, by the 1.1). The KLN 90B followed the distance before and now does the same.
- **Nothing active shows 500** (high, one run): 10 with a Direct To to BAE, 500 once it was canceled.
- **In the approach modes at most 30 NM** (high for approach arm, one run on KAUW VOR/D 12 with the program's own approach logic switched on, 6 places; READ for approach active): 25 NM behind showed 30, where the rule gives 100. It limits what is chosen: a range of 40 from before is held
  like any other while between 26.1 and 30 NM are needed (READ).
- **The range is not held when the map shows anew** (high): with 30 held and 24.2 NM needed, 25 showed after NAV 1 and back (at rest and at 15 kt, one run each), after the orientation was changed to DTK up (at rest, one run) and after a
  manual range and AUTO again (at rest and at 15 kt, one run each). On a page left alone 30 stayed (one run). The program leaves out the 0.87 at the first drawing (READ); a larger range comes no sooner.
- Discarded or not explained: in a round of 64 places in OBS mode with three instances side by side two readings were a step behind, one by far (3 where 10 was needed), and in a later one of 61 one was at the edge of a step;
  slower, with four instances, all 107 agreed. Taken for the drawing of the map lagging behind, which was seen before at high speed.
- **In OBS mode the aircraft stands in the middle of the map** (high; the lit dots of the display in TK up, the memory in DTK up): on row 20 instead of 29, with 20 pixels a range, still turned by the track or the course.
  Outcome: #738, filed for both units.
- Outcome: #662, fixed in both units with this rule. The KLN 90B's guide says the same as the KLN 89's about AUTO (KLN 90B 3-36), and nothing about how it is measured.

**2027-01-01, the aircraft on the map in OBS mode (#738)** (hidden instances with the original data base, a Direct To to BAE, 15.6 NM away, every row SEEN in the lit dots of the display; the block above has the first readings)
- **In OBS mode the aircraft stands on row 20, the middle, and in Leg mode on row 29** (high): DTK up at rest, 3 instances, OBS pressed four times in each, back and forth; TK up in flight, one instance. The range is the distance to the
  top edge in both, 20 pixels and 29. The map stays turned, in DTK up by the OBS course.
- **AUTO follows at rest** (high, 3 instances): 17 in Leg mode, 20 after OBS was pressed, and still 20 back in Leg mode, which the rule keeps.
- **With nothing active OBS changes nothing** (high for the program's state, which stays that of Leg mode with row 29; one instance, OBS pressed four times in TK up at 30 kt; the airplane itself was not read there).
- **The KLN 90B's Pilot's Guide shows the same on Super NAV 5:** figures 6-20 (6-12) and 6-22 (6-14), both track up in an OBS mode, have the aircraft in the middle of the map (0.53 of its height from the top), and the figures in Leg mode
  (6-26 and 6-27 on 6-17: 0.77, and the one on 6-10: 0.69) low on it. For the scale of the map in OBS mode they disagree: a range is 0.55 of the map's height in
  6-22, measured up and down, and 0.76 in 6-20, measured to the side, which is the scale of the Leg figures. The trainer and 6-22 were followed.
- **The third-party AVsoftech KLN 90B trainer, which is unreliable, does not do so** (an agent check in the virtual machine, with the maintainer's permission; every reading with its runs in
  [the report](kln89-trainer-data/2027-01-01/report-avsoftech-obs-map.md), the pictures in the maintainer's library, `2027-01-01/avsoftech-obs-map/`): the aircraft stands in the same row in Leg and OBS mode, at 0.50 north up and 0.70 in
  DTK up and TK up, on NAV 5 and Super NAV 5 (2 to 4 runs each). Not followed: the figures of the guide say otherwise. Its map contradicts the guide elsewhere too: the top edge is not at the map scale (3-35), and DTK up in OBS mode is not
  turned by the course. Its AUTO depends on the direction of the waypoint: in TK up 40 for one 40.4 NM ahead and 60 for the same one behind, where its center is just off the map (#662).
- Outcome: #738, fixed in both units, on the KLN 90B for NAV 5 too, which no figure shows in OBS mode.

**2027-01-01, which waypoint makes room in a full FPL 0 (#664)** (hidden instances, read from the text buffer; the original data base with the STAR TRUDO1 of KMKE first in the plan, and `ARCSID.DAT` of 2026-12-15 with the SID `SIDAR1` of KAUW; the rule
READ in the program, 0x410AC4, 0x410903 and 0x413B77, then SEEN)
- **The question deletes the first waypoint outside every procedure** (high): `TRUDO1` in rows 1 to 5, KMKE and 19 more en route waypoints, the inner knob on row 25. ENT on `Continue?` deleted KMKE, the STAR's airport, and the STAR stayed
  whole (6 runs, and one more in OBS mode). The approval of the new waypoint deleted nothing more (2 runs), so one question always makes the room.
- **An airport in front of its SID goes alone** (high, one run): `KAUW [SIDAR1 2 to 4]` and 19 more; KAUW went and the SID stayed, now rows 1 to 3. Filled up again, the next question deleted the first en route waypoint behind the SID.
- **On a STAR's row with 35 waypoints in all the same** (high, one run): the question on row 7 of a STAR of 15 deleted KMKE in row 16, and the entry stood on row 7.
- **`Fpl Is Full` only while that waypoint is in use** (high): with KMKE in row 6, refused in a Direct To to KMKE and on the leg from KMKE to row 7 (one run each); asked in a Direct To to row 7 (3 runs) and to row 4 inside the STAR (one run), so **behind the
  active waypoint** too. On a leg the from and the active waypoint are in use, in a Direct To and in OBS mode the active one only (READ). Also refused where the first en route waypoint would be past number 35 (READ).
- **A load follows the same rule** (high, 2 runs): 14 STAR waypoints, KMKE and 19 more, NDB 01L and NDB 07R of KMKE. `Delete 3 Wpts` took KMKE and the two en route waypoints after it, the STAR stayed, and the approach went to the end.
- **An approach in front stays whole too** (high, one run): `NDB 01L` of KMKE in rows 1 to 4, a Direct To to row 1, 20 en route waypoints behind it. The question deleted row 5.
- Outcome: #664, fixed for the KLN 89's entries; #739 for its loads. The KLN 90B asks once per waypoint and takes an airport together with its SID, by the maintainer's ruling of 2026-10-23 on #148, which was made without this evidence.

**2027-01-01, how a load makes room in FPL 0 (#739)** (hidden instances, read from the text buffer; the original data base with 14 waypoints of the STAR TRUDO1, KMKE and more en route waypoints, 34 in all, and the NDB 01L of KMKE, which
needs three to go; `ARCSID.DAT` with 15 waypoints of the STAR ARCTW1, KAUW and 19 more, 35 in all, and the SID SIDAR1 of KAUW; the rule READ in the program, 0x413606 and 0x41339D, then SEEN, one run each unless it says otherwise)
- **The first en route waypoints go, the airport of the procedure as any other** (high; the block above has the approach). **A SID whose only airport goes:** the unit asked `Add SID  And` / `Airport to Fpl 0`, then `Delete 4 Wpts`, one more than
  the SID needs, for the airport it adds again. KAUW and the SID then stood at the start, in front of the STAR. This is also the first reading of where a SID and an added airport go.
- **An entry in front of the waypoint that goes** (high, one run each with the SID of KAUW behind KAUW and with NDB 01L behind ADAME): the entry stood in row 1 with `:`, in front of the procedure's header, and the approved waypoint was an en route one there.
- **With a second KAUW at the end** the same load asked nothing about the airport, then `Delete 3 Wpts`, and the SID went behind the KAUW that was left.
- **`Fpl Is Full` at `ADD TO FPL 0?` only while one that must go is in use** (high): refused in a Direct To to the second of the three, loaded in a Direct To to the one right after them. So a Direct To anywhere further on does not matter.
- **The adjacent duplicate frees no room** (high, 2 runs): with MK, the first waypoint of NDB 01L, right in front of KMKE the unit still asked for three, and after the load FPL 0 held 34. With the Direct To on that MK it asked and loaded
  in the same way, and the Direct To went to `MKi`.
- **Redundant is judged on what is left** (high, 2 runs and a control): BAE, a waypoint of the approach, among those that went posted nothing; further back in the plan it posted `Redundant WPTs In FPL`. This corrects the medium reading of 2026-12-10
  (run 3), which could not be repeated: its plan rebuilt, with BAE in row 2, posted nothing, nor with a second BAE among the STAR's rows (one run each). Where that message came from is not known.
- Outcome: #739, fixed for the KLN 89. The KLN 90B follows the rule of both blocks too (#740), by the maintainer's decision of this day, which replaces the ruling of 2026-10-23 on #148: its guide describes no deletion, and the AVsoftech trainer, too,
  deleted an airport without its SID. It keeps its own question, one per waypoint, and the airport of the procedure being loaded.

**2027-01-01, TO/FROM in the cases left open on 2026-12-30 (#705)** (hidden instances, a built data base with STARs of our own, and the original one for the approach; the state, the output bit and the triangle on NAV 1 read
twice a second, one run a case; every line FLOWN or SEEN at rest)
- **TO from the approach to a waypoint until after its sequencing, also without an anticipated turn** (high): a turn of 120 degrees passed 1.5 and 2.5 NM outside, where it starts at the abeam line (the bearing stayed about
  90 degrees off the course of the turn for 55 and 70 s, up to 92.6); turn anticipation off, on course and 1.5 NM outside; a turn of 178 degrees, which is flown over (TO also in the calculation with the distance at -0.06 NM).
- **FROM in the first calculation past the missed approach point** (high), with its holding point behind it in the plan, and the same in OBS mode there. A Direct To outside a plan that has waypoints: the same.
- **The last waypoint after an anticipated turn of 120 degrees onto its leg:** TO through the turn and up to the waypoint, FROM in the first calculation past it (high).
- **OBS mode counts although the plan goes on behind the waypoint** (high): 3 NM from it at rest, the course turned by single degrees: TO from 84.3 to 89.3 degrees off the bearing, FROM from 90.3 to 97.3.
- **The output has no band** (high): it is one bit, and it changed together with the triangle, at 90 degrees. The 85 degrees of the installation manual (1-4) were not seen in any case.
- **A DME arc as the last leg:** TO up to the end radial and FROM there, on the arc and 2 NM inside and outside it (high, steered along the circle at 200 kt). Inside it the next calculation showed TO again, up to 12 degrees past the end
  radial, because the unit then goes on along a straight line of its own (medium, one run; not followed).
- **A waypoint is sequenced at 0 kt too** (SEEN, one run with and one without turn anticipation): placed at rest 0.1, 0.3 and 0.6 NM behind a waypoint with a turn of 120 degrees, the unit was on the
  next leg at the first look 6 s later, TO throughout. Ours sequences nothing below 2 kt.
- Two arc runs were discarded: the position was written into memory in every sample, or the aircraft stood still, and the unit's phase did not follow.
- Outcome: #705, fixed in both units. The KLN 89's output lost its band of 85 degrees (the maintainer, 2027-01-01).

**2027-01-01, when the entry of a DME arc is computed (#666)** (hidden instances, read from the text buffer; `ARCSID.DAT` of 2026-12-15 with the STAR `ARCNA1` of KAUW, an arc of 7 NM from the radial 104 clockwise to 271, and the
airport's VOR-A by `D104G`, the same arc to 159; the aircraft at rest 12 NM from AUW and placed on another radial between the steps, one run each, and one flown; the rule READ in the program too)
- **The list of the waypoints keeps the entry of the moment it appeared** (high, 11 runs): still `D150G` with the aircraft on the radial 190, also after the cursor went over the list.
- **The load computes the entry again, at its last ENT** (high): STAR, list on 150, `ADD TO FPL 0?` on 190, `APPROVE?` of the airport question on 220: `D220G` in FPL 0. Approach without a question, 115 then 145: `D145G`. With the replace
  question, the list, `ADD TO FPL 0?` and `APPROVE?` each on a radial of its own: the one of `APPROVE?` for the approach (112, 130, 150) and for the STAR (130, 160, 190). Flown at 200 kt 5 NM from AUW: list `D120G`, loaded on 165 as `D165G`.
- **Into and out of the arc's radials in between** (high, one run each for the STAR and the approach): the list with the published start `D104G` and the load inside gave `D200G` and `D130G`; the list with `D150G` and `D115G` and the load outside gave `D104G`.
- **The program** (READ): the functions that load an approach (0x41568B) and a STAR (0x415EC0) call the computation themselves (0x416A4A, 0x416B4F), before they look for the duplicate right in front of the procedure. The list calls the same two.
- CLR on the list and ENT again opens it with the entry of that moment (2 runs). CLR on the question went back to the list as it was for the STAR (one run), but for the approach to the radial of `ADD TO FPL 0?` (one run: 112, then 130, CLR on 150 showed
  `D130G`). Not looked into and not followed: nothing is loaded from it. The question for room was not staged with an arc; the program makes the room in the same function.
- Outcome: #666, fixed in both units. This settles the single reading of 2026-12-15 (`D181G` on APT 7, `D182G` in FPL 0).

**2027-01-01, the OBS key over a flight plan page (#669, #744, #745)** (hidden instances, the original data base, the aircraft at rest; text, cursor and cursor field read from the text buffer and the unit's memory after every key; FPL 0
`1:BAE 2:OSH 3:C29 4:FAH 5:STE 6:AUW 7:GRB` with the leg 2-3 active, FPL 1 a copy of it, and the STAR TRUDO1 of KMKE behind it. 2 identical runs a case unless it says otherwise. A course read from the indicator was
brought about as on 2026-12-28, by leading the two routines that answer for it to a flag and a course in memory; that the real unit answers them that way is an inference)
- **Back to Leg with the course read, the cursor stays on a numbered plan too** (high): on `Use?`, `Use? Inverted?`, waypoint 1 and the blank end of the scrolled page, and the rows stay. FPL 0 was read on 2026-12-28.
- **Back to Leg with the course set on the unit, it goes off on a numbered plan** (high), from the same four places; the scrolled rows stay.
- **A cursor on the course goes off in any case** (high): put there by OBS, then the course became readable, then OBS: over FPL 0, FPL 1 and CAL 1. Over a scrolled page (1 run each) FPL 0 was then set anew and FPL 1 kept its rows.
- **Where the key leaves the cursor in place, a delete question of its row goes and a half-typed waypoint stays open** (high): `Del STE   ?` reads `5:STE` again and `DELETE STAR?` reads `CHANGE STAR?`, the cursor on the row; the half-typed entry still takes the knob.
  With the course read, into OBS mode and back, on FPL 0 and FPL 1, and on a waypoint of the STAR; with nothing active (`No Act` / `Wpt`) on FPL 1, both ways, also with the course not read.
  `DELETE SID?` and `DELETE APPR?` (the SID SIDAR1 of KAUW, the NDB 01L of KMKE) read `CHANGE ...?` again too, both ways.
- **`MOVE?` stays open and live** (high; the STAR ARCNA1 of KAUW in `ARCSID.DAT`, at 120 kt, the course read): into OBS mode 5 of 5 runs, back to Leg 4 of 4. ENT then answered `No` / `Intcpt` and CLR withdrew it. With the course set on the unit OBS puts the
  cursor on the course, and the question is gone (1 run).
- **Under the NRST menu or the Direct To page OBS leaves `DELETE STAR?` beneath as it is** (1 run with the course read, 1 with it set).
- **`Delete FPL?` stays at OBS back to Leg, with the course read or set on the unit** (high), on FPL 0 and FPL 1, with the cursor on it. ENT then empties the plan (FPL 0; one run with the course read). CLR or a knob drops it, and FPL 0, scrolled before the
  question, is on its active leg. It stays into OBS mode too where the cursor is not put on the course.
- By-catch: into OBS mode with the course set on the unit, the cursor goes to the course while `Delete FPL?` still stands in the first row, and the next outer click takes both away. Taken for a defect of the trainer; ours drops the question at once.
  After OBS over a half-typed waypoint the row read `5:STE` in one run and still the typed `5:C29` in the other, with the cursor on the course in both.
- Outcome: #669 confirmed, and the numbered plans no longer a call. #744 (`Delete FPL?`) and #745 (the delete question of the row, into OBS mode) filed. The KLN 90B has no such key, and its mode switch does not touch a flight plan page.

**2027-01-01, `MOVE?` on FPL 0 under another page (#746)** (hidden instances, read from the text buffer; `ARCSID.DAT` with the STAR ARCNA1 of KAUW, which begins with an arc, at 120 kt in Leg mode, CLR on the arc's first waypoint)
- **The question stays under MSG, NRST and D->, with the cursor on it, and is live** (high, 8 of 8 runs: MSG MSG, NRST NRST, NRST CLR and D-> CLR CLR, each once with ENT and once with CLR afterwards). ENT moved the entry onto the track (`D120G` to `D147G` or
  `D148G`; the control without a page gave `D149G`), and CLR withdrew it. The Direct To page offered the entry, `D120G`. `Del XXXXX ?` goes under the same keys (2026-12-28).
- **Under ALT ALT ALT (ALT 1, ALT 2 and back) it stays too, and is live** (high, 2 runs: ENT gave `D148G`, CLR withdrew it). Left with the outer knob from ALT 1, whose click also moves the cursor of FPL 0, the question is gone (2 runs).
- Outcome: #746, fixed in both units. The KLN 90B's guide (6-17) does not describe the case; there only D-> had closed the question.
- For the KLN 90B the maintainer then took the readings of 2026-12-28 and 2026-12-31, an open entry and `Del XXXXX ?` closed by all four keys, over the third-party AVsoftech trainer, which keeps both under MSG (2026-12-31): this trainer is based
  on the real unit. #747, fixed for MSG and ALT. It replaces the ruling of 2026-12-31 that a half-typed entry stays open there.
  `DELETE FPL?` follows the same way, gone with the cursor off under MSG, ALT and D-> (#748). So does the Direct To page, which MSG and ALT
  now drop there too (the maintainer, 2027-01-01, in place of the design of 2026-12-31; #751), and the `DEL` question of OTH 3 (in place of that part of #694; #752).
