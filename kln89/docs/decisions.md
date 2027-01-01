# The target of the KLN 89 and the decisions about it

What the unit emulates, which source wins where they disagree, and every deliberate departure from the real unit with
its reason and its date. It was the section "The target" of `CLAUDE.md` until session 22 (2026-12-12). **Read it
before you change what the unit does in an area it names,** and add a decision here when the maintainer makes one.

- **The KLN 89B, ORS 02.** Not the VFR-only KLN 89, and not ORS 01. Where the Pilot's Guide describes ORS 01 and
  ORS 02 differently, ORS 02 holds; where it describes the KLN 89 and the KLN 89B differently, the KLN 89B holds.
- The spec is the *KLN 89/89B Pilot's Guide* (006-08786-0000) and the KLN 89 trainer, whose dated checks are in
  [docs/kln89-trainer-record.md](../../docs/kln89-trainer-record.md). Page numbers in comments (`3-12`) refer to this
  guide; in `klncore` every page number names its guide and both guides may be cited (`klncore/CLAUDE.md`).
  The trainer has known limits, recorded with the checks; its VNAV is not reliable.
- The goal is faithful emulation, as for the KLN 90B. **The KLN 90B is not the spec for the KLN 89:** the units share
  much, but an assumption carried over from the KLN 90B needs its own evidence in the KLN 89 guide or the trainer.
- **Where the two revisions of the guide differ, find out which software each figure shows.** Rev 3 (1996) and
  Rev 4 (1998) have the same page numbers, but some of Rev 4's new figures show ORS 01 (its SET 2 and SET 8 figures,
  by its own notes on 3-58, 3-61 and 4-47), while the trainer and the videos of real units show ORS 02 and agree with
  Rev 3 there. Decide from the guide's notes on ORS 01 and ORS 02, the trainer and the videos, and build ORS 02. Where
  a real unit or the trainer differs from both revisions, the figure is inexact and the unit wins. The design of
  session 2 (`docs/superpowers/specs/2026-12-05-session-2-turn-on-design.md`, section 3) has the cases found so far.
- **A deliberate departure from the real unit:** the Data Base page names the data base `INTERNATIONAL`, as the
  KLN 90B does, where the real unit names the region of its card (2-2, 3-6). The sim's navdata covers the world, and
  the unit does not claim a region it is not limited to (the maintainer, 2026-12-05; `DataBasePage.tsx` says so).
- **A second deliberate departure: no search by name** (3-24 to 3-26), neither of a VOR or an NDB by its name nor of
  an airport by its name or city. The sim has no search by name, a cache of every facility is impractical, and the
  KLN 90B has the same limit (the maintainer, 2026-12-05). The names on VOR 1 and NDB 1 are text the cursor skips,
  although the real cursor stops on every character of a name.
- **What the sim's navdata lacks stays blank, never filled with a text of our own:** the fuel row of APT 3 and its
  `(R)` of radar coverage (the sim has neither), the sectors, limits and part-time `*` of APT 5's frequencies, and the
  `TRSA` environment, which the SDK has no type for (the maintainer, 2026-12-05; design of session 5, section 4).
- **A runway numbered by true heading is derived** (3-48, the small `t` between its ends on APT 4): the sim has no
  flag, so a runway counts as true when the number of its first end fits its true direction within 10 degrees and
  not its magnetic one (the core's `isTrueHeadingRunway`; the maintainer, 2026-12-05). The KLN 90B does not use the
  rule, because its guide says nothing of it (#568).
- **Where the trainer and the guide disagree, the trainer wins** (the maintainer, 2026-12-05, session 5): a remark
  line has 16 cells, not the 14 of 3-50 (`REMARK_LINE_LENGTH`); APT 4 lists every runway, not up to five (3-48); a
  remark cleared to blank lines is kept until the list of OTH 5 deletes it. The KLN 90B followed the last two
  (#566, #567); its remark lines stay 11 characters, its screen's.
- **The trainer's window can show an old picture; its memory is the evidence** (2026-12-27, #626): the Windows part of the
  trainer does not repaint its window while the right part of the display is empty, so it keeps the page before. A check
  of 2026-12-08 took that for NAV 4 leaving the page cycle in TK up without a track. The trainer's program selects
  NAV 4 with an empty map, and so does a real KLN 89B, which the unit follows (the trainer record, 2026-12-27).
- **What the trainer keeps over a relaunch is the unit's non-volatile memory** (the maintainer, 2026-12-09, session
  15): a value the trainer keeps between launches of the program is a user setting of the unit, one it resets is
  volatile and starts afresh at the power-on. The trainer does not model the time the unit is off, so a rule that
  depends on it (the manual variation of 4-47, the Direct To over a power-off of 5 minutes or less) comes from the
  guide.
- **A remark goes with its waypoint** (3-57, 3-66; the trainer, 2026-12-05): deleting a user waypoint on OTH 4
  deletes its remark, and once after each boot a remark whose waypoint no longer exists is dropped (a user waypoint
  the repository lacks, a waypoint of the data base its ident search no longer finds; a search that fails keeps the
  remark). The maintainer first chose to keep such remarks and took #563 in, for both units, once the trainer showed
  it deletes them. The boot restores the user waypoints before that check (`KLN89BCore`), or their remarks would go.
- **A user waypoint is a position only** (2-3, 2-8), on the page type USR of its own, up to 500
  (`MAX_USER_WAYPOINTS`). The KLN 90B's user airports, VORs and NDBs have no counterpart here.
- **Heliports are airports, but never nearest airports:** the KLN 89's data base holds them and APT 1 names them
  `HELIPORT` (3-45), so they are in the airport scan list and on the APT pages (design of session 5, section 6a).
  The nearest airports leave them out, as the KLN 90B's do, by the class mask of the core's airport filter (a heliport
  among the nearest airports would confuse a fixed-wing pilot; the maintainer, 2026-12-06, design of session 7a,
  section 6): the sim's extended filter passes an airport without runways, so the runway criteria alone would not drop
  it. The APT scan list keeps them (the maintainer, 2026-12-06).
- **The nearest special use airspaces leave out what the sim files as airspace but no 1990s card held** (the
  maintainer, 2026-12-06; design of session 7b, section 6.1): the list holds the restrictive types, Class B and C, and
  TMAs and CTAs found by the word in their name, and drops a Class B, C, TMA or CTA with an unlimited ceiling or one
  stored MSL above FL195 (the core's `hasTerminalCeiling`), so that Europe's en-route blocks (Germany's Class C above
  FL100, the free-route areas, the upper CTAs) never make SUA 1 say inside. `CAUT` and `TRSA` never show: the sim has
  neither type. An air refueling track filed as a Warning Area shows as `WARN`.
- **The outline of a special use airspace grows until the area is whole** (the maintainer, 2027-01-01, #699): the list
  first holds only the sectors its search circle found, and the others of a Class B, C, TMA or CTA come in step by step,
  about 9 s at the Seattle Class B and about a minute for the large areas west of London. NAV 4 and SUA 1 show what is known meanwhile: hiding
  the outline until the area is whole would show the pilot less. A wider circle would load every class around at once and stall the sim.
- **SUA 2 stays blank, and CLR does not jump from it to an airport's frequencies** (3-30; the maintainer, 2026-12-06):
  the sim names no controlling agency and no primary airport, and the research of #210 found no rule good enough; a
  wrong airport or agency is worse than none. If #210 is reopened, SUA 2's lines and the jump come with it.
- **`Leg` is a cursor stop only while the unit cannot read the course from the indicator** (the maintainer,
  2026-12-13): the trainer, which reads no indicator, is the only source of the stop, and the guide (4-35 to 4-39)
  names none. The stop is taken to belong to the course field, editable only while the indicator cannot be read, so
  `Leg` follows the course's rule: with the GPS as the indicator's source and its course received, `Leg` is read-only,
  and a page without own fields (OTH 1, ACT 2, FSS, CTR, OTH 6, the air data and fuel pages, ALT 1 with the
  barometer from an air data computer) then has no cursor. A cursor already on the field when the course becomes readable
  stays there (the trainer, 2026-12-28, for the course; `Leg` and the pages without own fields by the same rule; #661).
- **Sunrise and sunset come from one sun per date** (the maintainer, 2026-12-13, #581): far from the zone's meridian
  the trainer computes the sun once per date, whatever the longitude, which the core's Almanac algorithm (`Sun.ts`)
  reproduces at 03:15 UTC of the date, and not the waypoint's own local day the algorithm had. Both units follow it,
  since the core serves both. At the places of the guides' figures the two rules differ by up to about a minute: the
  KLN 90B's figure 5-49 (KORD) now fits, and the set of 10 MAR at KATL (5-15) comes out 7 s before its minute, the
  algorithm's precision against the unit's own. Where nothing shows it, the time stamp lies on the date asked for, in
  the zone the date is given in, as the page shows it.
- **An arc with more than 180 degrees ahead is dropped** (the maintainer, 2026-12-15, #590, for both units): its end fix
  is sequenced at once, because the real unit cannot fly such an arc (the trainer dropped the end fix within seconds). It
  is a limit of the unit and no bug. How the failure looks in detail in the trainer, a desired track that points the wrong
  way round on the whole arc, is not copied.
- **`MOVE?` needs more than 30 kt** (2026-12-15, #603, for both units): the trainer's state "in motion" starts above 30
  kt and ends below 30 kt, so at exactly 30 kt it keeps what it had. Both units have the one limit, which no pilot can
  tell from it.
- **A waypoint more than 0.3 NM off a DME arc's circle is not its start fix** (2026-12-15, #603, for both units): the
  sim's navdata often connects the last fix to the arc by a leg without a fix, which the unit drops. Such a waypoint
  stays a row of its own, and the arc starts at a computed waypoint at its published beginning, which `MOVE?` does not
  move.
- **The TO/FROM output is the triangle of NAV 1, without a band in which it shows neither** (the maintainer, 2027-01-01, #705): in the
  trainer's program the output is one bit, which changed together with the triangle at 90 degrees, in OBS mode too, and never showed a third state. The 85 degrees of IM 1-4 and 2-8 are
  taken for what the output promises. This replaces the rulings of 2026-12-07 and 2026-12-15, which kept the band off a DME arc; in a turn it would
  have shown neither or FROM.
- **FROM only behind a waypoint without a next leg** (2027-01-01, #705, for both units): the trainer's rule, read in its program and flown.
- **`GPS OBS ACTIVE` always shows the unit's mode** (the maintainer, 2026-12-31, #632), although the real unit has no
  annunciator output for LEG/OBS: with `Output.WriteGPSSimVars` it follows the mode while the unit is on and is 0 while
  it is off. Only a unit that is disabled for hot swapping leaves it to the unit that replaced it.
- **No contact through a VOR on the FSS page** (`Tx` / `Rec`, figure 3-97): the sim has no remote outlets. The
  contacts are the FSS and AFIS frequencies of the nearest airports, as on the KLN 90B's OTH 1 (#534).
- **The GPS altitude of OTH 1 overflows as the real unit's does** (the maintainer, 2026-12-29, #683): the number shown
  is a signed one of 16 bits, so that from 32768 the altitude shows dashes, later a negative number and then a small one
  again (55540 ft show `-9996ft`, 65540 ft `4ft`), in meters on the number of meters (the KLN 89 trainer, 2026-12-29).
  It is the unit's and no bug.
- **No take-home mode** (4-48), neither its warning page nor the speed and heading fields of SET 1. The KLN 90B
  needed it only while there was no aircraft to fly it in.
- **What a sim has no counterpart for is the maintainer's** (2026-12-09, design of session 16, section 3): SET 3
  follows the guide's pages of a data base update with the guide's own key and ends at `Data Loader Not Ready`, since
  nothing can be loaded, and nothing is erased; SET 10's voltage is a SimVar the aircraft names
  (`Input.BusVoltageSimVar`), whose 0 V is a reading and shows `0.0V` (the trainer and the maintainer, 2026-12-31, #711, in
  place of the ruling of 2026-12-09 that it is none); the photocell of SET 11 is `AMBIENT LIGHT SENSOR` with the
  curve the maintainer tuned in the sim; OTH 6 has the long format of Rev 4's figure 3-196, its host number the
  package's version and its data base number a fictional worldwide class with the navdata's AIRAC cycle
  (`Oth6Page.tsx`). A start with the engine running enters the aircraft's fuel as the pilot's fuel on board, because it
  stands for a unit the pilot has set up, and the KLN 89 has no message that asks for it.
- **From the KLN 90B, beyond the guide:** keyboard input, the EFB import and export of the route, the mirror of FPL 0
  in the sim's flight planner, hot swapping, and fast GPS acquisition on a page of fictitious settings. Fast is its default, as on the KLN 90B (the
  maintainer, #640): a unit on Real without an almanac searches for many minutes, and a pilot takes it for broken.
- **The temporary waypoints of an EFB route** (the maintainer, 2026-12-12; design of session 21, sections 3 and 8): a
  lat/lon or point-bearing-distance leg of a route becomes a temporary waypoint (region `XY`), as on the KLN 90B,
  although the guide knows only user waypoints: pilots import many lat/lon waypoints from external planners, and
  deleting them by hand after every import would be impractical. A temporary waypoint is a user waypoint on the USR
  pages, which may move it and give it a remark, but OTH 4 does not list it, it does not count as a stored user
  waypoint (the ident `0` of the USR type), it is not stored, and every power event deletes it once no flight plan
  uses it and it is not the active waypoint.
- **The trainer's program is the source of every message and scratchpad text** (design of session 17, section 8):
  `Kln89.exe`, read as a file (`docs/kln89-trainer-data/2026-12-06/report-session-8b-remarks.md` says how it was first
  read, from the virtual machine's disk image), holds every message with its format and every scratchpad text in two
  rows of six cells. It is the unit's software, so it beats the guide's figures and texts: a format such as `%5.5s` or
  `%u` settles a padding and an alignment no figure shows. The audit of session 17 checked every built text against it
  (the roadmap's block 17 has the table). Its fourth line of the airspace messages, the controlling facility, is left
  out (#210).
- **The messages that wait for the failure system:** a message of appendix B that only a failure raises is not built
  before the failure system: the failed lamp drivers and outputs (`APR Annunciator Fail`, the guide's `APR ACTV`, and
  `APR ARM`, `MSG` and `WPT Annunciator Fail`, the `Check ... Annunciator` messages, `NAV Super Flag Failure`),
  `Check Real Time Clock`, `GEN RS-232 Data In Error` and `No GEN RS-232 In Data` (the sim's data always arrives whole),
  `No GPS Receiver Data`, `RCVR HW Error` and `RAIM Position Error` (the receiver and a faulty satellite),
  `Internal Battery Low` and `User Data Lost` (the internal battery), and `Altitude Fail` of a failed encoder. Nothing in the unit can raise them until something can fail.
- **The two messages of a moved waypoint are not possible:** `Position of _____ has Changed` and `Positions of Other
  WPTs Have Changed` (B-4) need the position a stored plan or the last active waypoint had, and the unit stores a
  waypoint by its ICAO only, the KLN 90B's format, and loads it from the data base, so a waypoint the data base moved
  cannot be told from one that stayed (design of sessions 10 and 11). The KLN 90B has neither message either.
- **The failure system of the KLN 90B comes after the first release.** Engine code in the core keeps its failure
  hooks; until then the KLN 89 passes in a source in which nothing fails.
- **The `panel.xml` keys of the failure system came ahead of it** (the maintainer, 2026-12-30; #710), so that an aircraft can
  be ready for it: the four remote lamps. **An output whose failure the unit does not notice needs
  no key and may fail at any time:** the RMI bearing, the RS-232 output, the altitude alert output and FCS LOC ENG have no
  message in appendix B or in the unit's program, so a failure nobody can see is no nuisance, and the same is true for the
  real unit. The KLN 90B's `Output.RmiInstalled` was dropped for the same reason.
- **The emergency battery is the aircraft's, and no part of the failure system** (the maintainer, 2026-12-30 and 2026-12-31; #710,
  #711): the aircraft names the SimVar that says whether it can supply, and an empty name is no battery. It is used in normal operation,
  whenever the unit's circuit has no power or too little voltage, so it did not wait for the failure system. The design is
  `docs/superpowers/specs/2026-12-31-711-emergency-battery-design.md`.
    - **Built with inferred triggers** (the maintainer, 2026-12-31), an exception to the rule that a text of the program without a
      known trigger is not built: the program has the message and the prompt without a caller, but it has none for the documented
      `Low Bus Voltage` either, the maintenance page's setting works in it, and the KLN 94's maintenance manual (4-24) documents
      the shutdown of the successor. Neither pilot's guide mentions any of it.
    - **`L:KLN90B_EmergencyBatteryInUse` is fictional:** after the shutdown the knob is still on, so the aircraft could not know that its
      battery has no load any more.
    - **Not copied:** in the trainer an open waypoint entry on FPL 0, FPL 1 and the Direct To page stands blank after the prompt until the
      next click. It looks like a missed redraw, and nothing shows that the real unit has it.
- **The CDI scale follows the trainer's rules, the same in both units** (the maintainer, 2026-12-29; the core's `CdiScale`;
  `docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md`, section 5): the guide does not say how the scale
  goes back to 1.0 or 5.0. Left out is the trainer's quirk that a ramp turned around jumps, because the new ramp keeps
  the counter of the old one. Approach active still ends when no missed approach point lies ahead, a rule the trainer
  does not have; the scale then ramps to 1.0 (#671). **So a tighter click in approach active still jumps to 0.30** (#660):
  that is what the unit does, and the next click brings the scale of the distance back. Beyond 30 NM in approach arm 5.0
  can be chosen again after the pilot left it (before, #160 ruled it out): the trainer's program allows it there (read,
  2026-12-29, not flown). The guides' notes (KLN 89 4-41, KLN 90B 5-38) forbid only a scale less sensitive than the one the
  unit has chosen, and that is 5 NM there. A state of the trainer in which no click does
  anything, after approach active came back without its 5 s, is taken for a leftover and left out.
- **The cross track is carried forward ten times a second between the calculations** (the trainer, 2026-12-29; #643; section 4 of the same
  design): NAV 1's bar and `Fly` and the D-bar follow it, NAV 4's row 3 and the engine's decisions keep the calculated value, as in the trainer.
  Calls of the design: a new leg shows in every place with its calculation, without the 0.1 s its needle takes in the trainer, and nothing is
  carried while the position stands still, so that the needle does not creep on in a paused sim. **The filter of the D-bar stays:** that the
  unit has the circuit is an inference from the KLN 94's, and the trainer's software smooths nothing.
- **A scan from an ident without a match on USR 0 always ends on the waypoint's page** (#642; the maintainer, 2026-12-31). The
  trainer keeps USR 0 on the screen under the ident of the waypoint reached when a counter-clockwise step finds no neighbor or goes into the
  nearest list, and `Present Pos?` there creates a waypoint of the ident typed before. It shows USR 1 after any visit elsewhere, so this
  looks like a missed redraw. The trainer's port to Windows has other redraw faults, so the real unit may not have this one, and it is
  left out ([trainer record](../../docs/kln89-trainer-record.md), 2026-12-31).
- **NRST and ALT drop the Direct To page with its cursor off too** (#718): in the trainer they do nothing there and only MSG
  drops the page (2026-12-31, two readings, [the report](../../docs/kln89-trainer-data/2026-12-31/report-overlay-pages.md), 1.4),
  while with the cursor on NRST and ALT drop it as well. That looks like a defect of the trainer, so it is left out. CLR does
  nothing there, and D-> only toggles the title in OBS mode, as in the trainer.
- **A latitude entered for a new user waypoint stays under another page, also with no user waypoint stored** (#715). There
  the trainer erases it under each of the four keys, while it keeps an entered `Ref`, and the waypoint could then not be completed
  with the longitude alone (2026-12-31, the same report, 1.2). With a user waypoint stored it keeps the latitude under MSG. That looks like a
  defect of the trainer, so it is left out.
- **OBS into OBS mode drops `Delete FPL?` where it puts the cursor on the course** (#744). The trainer leaves the question in the first row
  then, although the cursor is on the course, until the next click takes both away (2027-01-01, 2 runs each on FPL 0). That looks like a
  defect of the trainer, so it is left out. Back to Leg the question stays, with the cursor on it, as in the trainer.
- **No cursor stop on a rank that does not show** (#714, a call for now; #717 is open to decide it). With an ident without a match typed over
  the nearest airport the trainer's cursor still stops for one click on the blank cell of the rank, mostly without a visible cursor and without
  following the nearest airport. Ours goes from the ident to the bearing field: the stop has no effect, looks like a leftover of the rank's
  stop, and would only make the cursor disappear for a click.
