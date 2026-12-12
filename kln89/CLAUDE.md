# CLAUDE.md of kln89

Read the root [CLAUDE.md](../CLAUDE.md) first: the monorepo rules, the commands and what goes into the shared core.

## What this is

A simulation of the Bendix/King **KLN 89B with ORS 02** for Microsoft Flight Simulator 2024, in development.
The unit starts as the real one does: a power-on by the knob runs the dark screen, the animation that uncovers the
logo, the Power-On page, and then the Self Test, Initialization, VFR and Data Base pages, each closed with ENT, and with
a fuel computer that does not send the fuel on board the Fuel on Board page (3-7), before the frame of its screen shows;
a flight that starts with the engine running shows the Power-On page, without the animation, until the boot is done, and
then the frame (after a hung boot the Self Test page). The boot waits for the last active waypoint and the flight plans,
with the engine running also for the saved last waypoint of each waypoint page, and the Power-On page covers the wait; a
boot whose restore hangs fails the self test and goes on with empty plans, their stored slots kept. The first page of
the frame is APT 5 of the last active waypoint when that is an airport, else NAV 1. The frame has the status
column, the page bar and the page id. The knobs walk the page types and their pages. NAV 1 (the navigation
to the active waypoint, with the deviation indicator), NAV 2 (the present position from a reference or as coordinates,
and the Save page that stores it as a user waypoint), NAV 3 (the time, the departure, the ETA at the destination
of FPL 0 and the flight time), NAV 4 (the moving map: FPL 0's route and waypoints with their labels, the aircraft,
north, desired track, track or, with a heading input, heading up, the range with AUTO, the menu with the nearest VORs,
airports and special use airspaces, the declutter, its status row 3 of groundspeed, ETE, cross-track or DTK, and the
scan through FPL 0 that sets the Direct To default; an approach below), OTH 1 (receiver state, GPS altitude, position
error), OTH 2 (the satellites, with the pilot's deselection), OTH 3 (the RAIM prediction, below), SET 1 (the
position by coordinates or by a waypoint's ident), SET 2 (date, time, zone, the magnetic variation), SET 3 (the data
base update, as far as `Data Loader Not Ready`), SET 5 (the first character of an ident entry), SET 7 (the airspace
alert and its vertical buffer), SET 8 (units), SET 10
(the bus voltage monitor), SET 11 (the display's minimum brightness), SET 12 (the page of fictitious settings, with
fast GPS acquisition), APT 1
to 6 (the airport, its runways, frequencies and remarks), APT 7 (its SIDs and STARs, below), APT 8 (its approaches,
below), VOR, NDB and INT 1 and 2, USR 0
to 3 (the user waypoints: their creation, position, reference and remarks), OTH 4 (the user waypoints, with deletion,
the arrow of the active one, the number of a plan that holds one and the refusal to delete either), OTH 5 (the waypoints
with remarks, with deletion), OTH 6 (the software status), the fuel pages (OTH 7 to 10, with a fuel computer) and the
air data pages (the two after them, with an air data computer), SET 4 (turn anticipation), SET 6 (the criteria of the
nearest airports), SET 9 (the altitude alert), CAL 1 to 8 (the calculator, below), the FPL pages, the ACT pages and the
NRST menu with every choice are built: the nearest airports, VORs, NDBs, intersections and user waypoints, SUA 1 and SUA
2 (the five nearest special use
airspaces), the FSS page (the two nearest points of contact with a flight service station) and the CTR page (the
Center's frequencies at the present position); every page of the page tree is built, the last placeholder having gone
with APT 7 in session 20. A waypoint is called up by its ident, with the fill-in of the first matching ident, or
by scanning with the pulled inner knob, within a typed prefix with the cursor on; an ident entered in an untyped
field (SET 1, `WPT:` of the Initialization page, `Ref` of INT 2 and USR 2) is approved on the waypoint's page, and
several waypoints of one ident are told apart on the Duplicate Waypoint page. A user waypoint is created on USR 0 by
coordinates, by a radial and a distance from a
reference, or at the present position, and also from an ident no waypoint has, entered in SET 1 or a `Ref` field,
through a creation page pushed over the field. NRST pushes the menu over any page of the frame, and ENT on a
waypoint type shows page 1 of the type at rank 1 of its nearest list, the nine nearest within 200 NM, searched about
every 16 s; each list lies in front of its type's scan list, a waypoint reached through it shows its rank on every
page of the type, APT 1, APT 2, VOR 1 and NDB 1 have their nearest layouts, and the cursor parked on the rank of APT 1
or APT 2 follows the nearest airport. ENT on `SUA?`, `FSS?` or `CTR?` pushes that page in the menu's place: SUA 1
shows an area's name, type, rank, limits and the bearing line to its nearest border point or whether the aircraft is
inside, above or below it, from the five nearest areas within 200 NM, kept in the background; the FSS page takes its
contacts from the nearest airports, and the CTR page looks up the Center every 10 s while it shows. In keyboard mode
the PC keyboard types into every field. The unit runs the GPS receiver of the core: after an acquisition time it has
a fix, its clock follows the satellites, and SET 2 and the Initialization page lock the date and the time while it has
one. Bearings are magnetic by the unit's own model, or by the pilot's variation of SET 2.
The unit navigates: D-> pushes the Direct To page over any page of the frame, with the waypoint the page shows, else
the active waypoint, as its default; ENT flies a Direct To from the present position by the KLN 90B's navigation
engine, which is in the core, cancels it from a blank field, or recenters it. NAV 1's CDI scale is a choice of 5.0,
1.0 and 0.3 NM in the unit of SET 8. The status column shows the distance to
the active waypoint and its ident, or the groundspeed on a page that shows the active waypoint (NAV 1, and a waypoint
page of it, which marks it with the active arrow); before the waypoint the ident or the arrow flashes as the waypoint
alert. The unit writes the sim's GPS SimVars, by which an autopilot can fly the Direct To. A Direct To survives a
power-off shorter than 5 minutes.
**The flight plans:** FPL 0, the plan the unit flies, and FPL 1 to FPL 25, each of 20 waypoints, on the FPL pages. A
plan is built and edited by the knobs and by keyboard: a waypoint appended at the blank end position or inserted in
front of a row with the fill-in, its approval, the Duplicate Waypoint page or the creation of a user waypoint, deleted
by CLR and its question; a full plan asks to make room or refuses with `Fpl Is Full`; a fix a SID or STAR flies over
asks how it is flown (the waypoint type page). A numbered plan is copied from FPL 0, activated into FPL 0 (`Use?`),
also inverted, or deleted; FPL 0 is deleted by `Delete FPL?`. The column beside the waypoints shows the distance, the
ETE, the ETA or the DTK on FPL 0, live, and the distance or the DTK on a numbered plan; FPL 0 marks the active leg
and follows it. The ACT pages show the pages of the active waypoint's type and scan through FPL 0. **The unit flies
FPL 0:** it activates the nearest leg after an edit, sequences, anticipates the turns unless SET 4 disables it,
raises the waypoint alert before each turn and the course message at a turn, and NAV 1 shows the active leg from
waypoint to waypoint. A Direct To to a waypoint of the plan flies the copy the page shows and continues the plan
after it, and its cancel returns to the plan.
**Approaches** (5-1, 5-5 to 5-10): on a unit approved for approaches APT 8 lists an airport's non-precision approaches
and ACT 8 those of an airport the ACT pages show; CRSR there shows `D Base` / `Expire` with an expired data base. ENT on an approach runs the steps of its selection, the IAF list and the preview
with `ADD TO FPL 0?`, then the question that replaces the approach FPL 0 holds and the one that deletes waypoints from
its start to make room, and loads the approach into FPL 0 in front of the last occurrence of its airport, without adding
the airport, deleting an en route waypoint right before it that is its first waypoint (`XXXXX Deleted` / `From FPL 0`)
and telling of any other duplicate (`Redundant WPTs In FPL`). FPL 0 shows the approach under a header, whose
`CHANGE APPR?` opens APT 8 on it and whose `DELETE APPR?` deletes it, its waypoints numbered on with a blank separator,
their suffixes `i`, `f`, `m` and `h`, and the fence `*NO WPT SEQ` after the missed approach point; nothing is added in
it or deleted from it (`Invald` / `Add`, `Invald` / `Del`), but CLR on a DME arc's entry asks `MOVE?` while the
aircraft moves, and ENT moves the intercept onto the present track by the core's `moveArcEntry` (5-22 to 5-27), or
gives `No` / `Intcpt` when the track meets no arc, as CLR does at once without a track; NAV 4's scan field asks the
same. The status column, NAV 1 and the ACT pages show the active
waypoint's suffix while its leg is in FPL 0, and a Direct To kept off the plan after its approach went shows the bare
ident. **The approach is flown** (5-2 to 5-4, 5-10 to 5-21, 5-27 to 5-29) by the core's approach modes: an approach in
FPL 0 arms within 30 NM of its airport and activates 2 NM before the FAF, with the scale changes, and the unit does
not sequence past the missed approach point. The external GPS APR switch arms the approach of FPL 0 at any distance,
disarms it in ARM and returns ACTV to ARM, and shows `No Apr` / `In Fpl` without an approach; D->, OBS and the
approach's deletion cancel the modes as the guide says. The aircraft sees ARM and ACTV on the approach lamps and the
final approach on the FCS LOC ENG output. The unit lists the approach's reminders and the messages of its integrity
(below), judges OTH 1's `DEGRD` by the alert limit of the mode, and NAV 1's CDI scale follows the mode, which allows no
less sensitive scale in ARM and ACTV (4-41). While an approach's waypoint is active the navigation takes the
approach's own variation (below). **NAV 4 draws the approach** as the trainer does (5-13 to 5-25): the arc solid from
its entry to its end fix and dashed back to its published start, no line from the missed approach point on, a Direct
To's line and the target's legs up to the MAP, the labels with bare idents; AUTO comes down to 1 NM and leaves the leg
after the MAP out while the MAP is active; and while the arc is flown, from the entry within 30 NM of the arc to its
end fix and the leg after it, `ARC` and the aircraft's live radial from the arc's VOR show in the map's lower right
corner, where the pulled scan field takes their place, and row 3 is forced to the DTK. The TO/FROM output on an arc
takes the bearing to its end fix (the maintainer, A-1).
**OTH 3** (5-27, 5-28) predicts RAIM at the destination, by default NAV 3's with its ETA (the MAP of an approach,
with its suffix), or at an entered waypoint and ETA in the system zone: `RAIM Calc` / `In Progress` while the
core's prediction series runs, one prediction per calculation tick, then the intervals of `Available` and `Not
Available` from 15 minutes before the ETA to 15 after, over as many screens as they need.
Past the missed approach point the Direct To default is the next waypoint of FPL 0,
the first of the missed approach (3-33 rule 4), and a default that names an approach copy shows its suffix; an ident
entered on the Direct To page that the approach in FPL 0 uses more than once, counting a SID's, a STAR's and an en
route copy, asks on a page of its own which use is meant (`Used as:`, 3-33).
**SIDs and STARs** (3-51, 5-1, 5-29 to 5-38): APT 7 lists an airport's SIDs and STARs on every approval, one screen
per type (`APT+7` with both, the SID screen first), and ACT 7 those of an airport the ACT pages show; `No SID/STAR`
without one, and CRSR shows `D Base` / `Expire` as on APT 8. ENT on a procedure runs the steps of its selection in its
type's order, a SID's runway list and then its transitions, a STAR's transitions and then its runways, a step with one
choice or none skipped, then the preview with `ADD TO FPL 0?`, then the question that replaces the procedure of the
type FPL 0 holds, the question that adds the airport and the one that deletes waypoints from FPL 0's start to make
room. The load puts a STAR in front of the last occurrence of its airport, in front of an approach to that airport
standing there, or, when FPL 0 lacks the airport but holds an approach to it, in front of the approach, which then
stands for the airport (the trainer: no question, no airport added; the KLN 90B differs here); a SID right after the
first occurrence of its airport; otherwise, after the airport question, a STAR and its airport at the end and the
airport and a SID at the start. It deletes an en route waypoint right in front of that place that is the procedure's
first waypoint and tells of any other duplicate, with the approach's messages. FPL 0 shows each procedure under a
header of its own, up to three, a SID's and a STAR's ` TRUDO1-STAR`, its rows numbered on with the separator `.` and
bare idents; `CHANGE SID?` / `CHANGE STAR?` opens APT 7 on it, `DELETE SID?` / `DELETE STAR?` deletes it with the
waypoints inserted into it. A waypoint inserted in front of a SID's or STAR's row becomes a leg of that procedure,
counting toward the 35 only; one in front of a header or of the row after a procedure's last row is en route. CLR
deletes a SID's or STAR's waypoint as an en route one, and the last row takes its header with it (the KLN 90B's
behavior, #592: the real unit is not known); CLR on the entry of any procedure's DME arc asks `MOVE?`. The procedures
are flown as plan legs, a fly-over fix without turn anticipation, and a power-off of more than 5 minutes drops them
with the approach.
**Leg and OBS mode:** OBS switches between the two modes, on both sides of a waypoint, by the engine's rules (4-35 to
4-39). The mode field in status row 2 shows `Leg` or the OBS course and is a cursor stop in front of the own fields of
nearly every page (not of the Direct To page, the Duplicate Waypoint page, the approval and the questions of a full plan
and of a waypoint's type, as the trainer shows them). The OBS course is laid through the active waypoint and held true;
it is read from the indicator while the unit can read it, and is then display only, and otherwise it is set on the unit
with the inner knob, the cursor going to it at OBS and at CRSR (ORS 02, 4-37). Without an active waypoint OBS shows
`No Act` / `Wpt` and switches to the hidden OBS mode (#537). A Direct To in OBS mode lays the course to the waypoint,
or, with the course read, shows `D>CRS` and the course to set; D-> on the Direct To page toggles `ACTIVATE:`, whose ENT
makes a waypoint active with the course kept. NAV 1, FPL 0 and NAV 4 show OBS mode as the trainer does. **The magnetic
variation** (4-46, 4-47, ORS 02) is Auto or a manual value of SET 2, used anywhere, inside the model's coverage too; a
VOR keeps its published variation, and a power-off of more than 5 minutes drops the manual value. While an approach's
waypoint is active, the navigation to it (its DTK, the bearing and track beside them, the OBS course, the outputs) takes
the approach's variation instead, in Auto and over a manual value, and so do FPL 0's rows of the approach: the SDK's
`MagVar` at the approach's airport (the maintainer, 2026-12-10), with `Mag Var for Published` / `Approach Being Used`
over a manual value (4-46, 4-47); every other magnetic number keeps the variation at the aircraft or the manual value.
**The altitude pages** (3-58 to 3-60, 4-14 to 4-21): ALT pushes ALT 1 over any page of the frame, ALT again gives ALT 2,
and a third ALT returns to the page before as it was. ALT 1 sets the barometer in the unit of SET 8 and shows the MSA of
the present position and the ESA to the active waypoint and on along FPL 0, to an approach's missed approach point at
the most, from the core's grid.
ALT 2 has VNAV by vertical speed and groundspeed: the indicated altitude (entered by hand without an altitude input),
the selected altitude, a waypoint of FPL 0 with an offset, the groundspeed and the vertical speed, which shows the
required rate while VNAV is inactive and starts it when the cursor reaches it or a rate is turned; the path is laid
once through the target point, `Vnv Armed` or the countdown run on the GPS groundspeed, `Vnv Alert` comes about 90 s
before the start unless ALT 2 shows, the advisory altitude follows the path, and the end resets the inputs. NAV 1's
line 4 shows the same. SET 9 switches the altitude alert, its warn band and its volume, or shows `Feature Disabled`
without `Output.AltitudeAlertEnabled`. With it and an altitude input the unit sounds three tones 1000 ft before the
selected altitude, two on reaching it and four on leaving the warn band, through the aircraft's `kln_short_beep`, and
five at the approval of the Self Test page, whose barometer is a field with an altitude input.
**The calculator pages** CAL 1 to CAL 8 (4-21 to 4-30) never change navigation. CAL 1 and CAL 2 share one trip: in Wpt
mode between two waypoints entered with the approval, either of which CLR turns into `P.Pos` and back, in Fpl mode
along the whole of a plan; they show the magnetic bearing, the distance, the ESA and the ETE at an entered groundspeed,
and CAL 2 the fuel required from a fuel flow and a reserve. CAL 3 has the time in the system zone, an alarm set by the
time of day or by an interval, which posts `Timer Expired`, and the time elapsed since the power-on, which CLR resets.
CAL 4 gives the pressure altitude from an indicated altitude and a barometer of its own, CAL 5 the density altitude
of the standard atmosphere, CAL 6 the TAS; CAL 4's pressure altitude goes to CAL 5 and 6 and CAL 6's TAS to CAL 7
whenever that page shows. CAL 7 gives the wind from the TAS and an entered heading, or the heading input's while one
arrives, against the GPS track and groundspeed, and the head- or tailwind as the groundspeed less the TAS (the trainer).
CAL 8 gives the sunrise and sunset at the destination or an entered waypoint, on a date and in a zone of its own. Every
value with a unit takes it from SET 8 and is computed from the value shown.
**The aircraft's computers and the last SET and OTH pages.** With a fuel computer
(`Input.FuelComputer.IsInterfaced`) the unit reads it through the core's `FuelComputer` and shows the fuel pages: OTH 7
(the fuel on board, the fuel required to the destination of FPL 0 and the landing fuel; on a second screen the reserve
and the extra fuel), OTH 8 (the endurance, the range and the fuel efficiency), OTH 9 (the fuel flow) and OTH 10 (the
fuel used), a computed value dashed while a fuel flow, a destination or a groundspeed it needs is missing. A fuel
computer that does not send the fuel on board takes the pilot's entry, on OTH 7 and on the Fuel on Board page of the
start-up, and counts it down by the fuel used; a start with the engine running enters the aircraft's fuel in the pilot's
place. With an air data computer the two air data pages follow the fuel pages, OTH 11 and 12, or OTH 7 and 8 without
them (4-42, 4-45): the TAS and Mach with, while a heading arrives, the head- or tailwind and the wind, and the SAT, the
TAT and the pressure and density altitude. **The heading input comes only with the air data computer,** inside its
RS-232 data (IM 2-68): it gives NAV 4 its heading up, CAL 7 its heading and the air data page its wind. SET 3 runs the
guide's pages of a data base update to `Data Loader Not Ready`, which a sim cannot go past; SET 10 shows the bus voltage
of a SimVar the aircraft names and, while its alert is on, raises `Low Bus Voltage` below the configured voltage for
longer than the configured delay; SET 11 sets the display's minimum brightness, which follows the sim's
`AMBIENT LIGHT SENSOR` as the real display follows its photocell (3-9); OTH 6 shows the numbers of the software, the
unit's version and the navdata's AIRAC cycle among them.
The unit drives the outputs to the aircraft that the real one has, each through the port of its interface: the
deviation, the flag and the TO/FROM output with the real unit's band, the RMI bearing, the WPT and MSG annunciators,
the approach annunciators ARM and ACTV, FCS LOC ENG, the altitude alert annunciator and the volume of its tones, and the
fixed values of the self test while the Self Test page shows. It follows the aircraft's power with the
ride-through, can be taken out for hot swapping, and takes the runtime overrides of its course source and of the GPS
SimVars. [docs/aircraft-interface.md](docs/aircraft-interface.md) lists every H event, LVar, SimVar and `panel.xml`
key for aircraft developers.
**The flight plan mirror and the EFB route** (the KLN 90B's features beyond the guide; design of session 21): with
`Output.WriteGPSSimVars` FPL 0 is mirrored into the sim's flight planner `kln89` with what the flight plan of the
general RS-232 output carries (IM A-11 to A-13): plan 0 the window of FPL 0 of at most 25 waypoints around the active
leg, cut at a DME arc and after the missed approach point, plan 1 the Direct To, the active plan while one is flown,
both empty in OBS mode and while the unit is off. A route the EFB sends loads into FPL 0 with its SID, STAR and
approach where APT 7 and APT 8 would load them, fitted to the KLN 89's sizes, its lat/lon and point-bearing-distance
legs as temporary waypoints, and FPL 0 shows; the EFB's route request is answered from FPL 0.
The unit tells its messages: the `M` prompt of the status column flashes while a message is unread, MSG shows the
message page, and the messages so far are the course after a Direct To and at a turn of the plan (in Leg mode, while
the course is not read), `Adj Nav Crs to` (while the read course is off the desired track), `OBS Waypoint > 200nm`,
the messages of the magnetic variation (those of a manual value only once one was set since the power-on),
`Vnv Alert`, `Altitude Fail` (approved for IFR without an altitude input), `Timer Expired`, `Low Bus Voltage`,
`Airspace Alert` and `Inside SUA` (the core's airspace alert: about 10 minutes before the track enters a special use
airspace or within 2 NM of one, and while inside it, stretched up and down by SET 7's buffer), the two of a
procedure's load, `XXXXX Deleted` / `From FPL 0` and `Redundant WPTs In FPL`, `Data base Outdated`
(the data base expiring while the unit is on), `Recycle Power to Use` (a date entered on SET 2 across the data base's
effective date), `RAIM Not Available` and `Bad Satellite Geometry` en route, the approach's reminders `Arm GPS
Approach` (the FAF 3 NM ahead with the approach not armed), `If Required Select OBS` (a course reversal 4 NM ahead in
Leg mode) and `Press ALT To Set Baro` (at the arming, until the ALT page shows, never with the barometer of an air
data computer), the approach's integrity messages `Bad Satellite Geometry` / `And RAIM Not Available`, `RAIM Not
Available` / `APR Mode Inhibited` and `Press GPS APR for NAV`, `Mag Var for Published` / `Approach Being Used`, the
full remark store, a last active waypoint or a plan's waypoint that is gone, the stored user data that did not parse
(`User Data Base Lost`) and the failed self test of a hung boot. Every built message and scratchpad text is the
trainer program's ("The target").
The date, the time offset, the zone, the last position, the units, the SET 5 character, the last waypoint of each
waypoint page, the user waypoints, the remarks, the criteria of SET 6, the last active waypoint, the flight plans,
the choice of SET 4, NAV 4's range, orientation, VOR and airport layers and row 3 choice, SET 9's alert, warn band and
volume, ALT 2's groundspeed and entered indicated altitude, and the inputs of CAL 1, 2 and 4 to 7 (the trip with its
waypoints, groundspeed, fuel flow and reserve, CAL 4's altitude and barometer, the pressure altitude, temperature and
CAS of CAL 5 and 6, CAL 7's TAS and heading), SET 7's alert switch and buffer, SET 10's alert switch, SET 11's minimum
brightness, and the fuel on
board the pilot entered with the fuel reserve are kept over a power cycle; the mode, the OBS course
and the CDI scale start afresh at every power-on (Leg, 5.0 NM), and so do VNAV and ALT 2's other inputs, CAL 3's alarm
and elapsed time, CAL 8 and the page shown within CAL, and the manual variation survives a power-off of 5 minutes or
less, without its message, as an approach in FPL 0 does, which is never stored. The unit reads
the aircraft's barometer setting, altitude, selected course, heading, air data, fuel data, bus voltage and ambient
light as values, and the navdata through the core.

For the wiring that takes several files to see, read **[docs/architecture.md](docs/architecture.md)**.

**[docs/roadmap.md](docs/roadmap.md) is the plan from here to the first release:** the sessions, their order, what
each one builds, and what the first release holds. Read the block of your session before you start, and bring the
roadmap up to date when you close. It is a living document until its last session, the final review, is done; then
it is filed as a dated plan and no longer updated. What must be known beyond that belongs in this file or in a
document of `docs/`, not only in the roadmap.

## The target

- **The KLN 89B, ORS 02.** Not the VFR-only KLN 89, and not ORS 01. Where the Pilot's Guide describes ORS 01 and
  ORS 02 differently, ORS 02 holds; where it describes the KLN 89 and the KLN 89B differently, the KLN 89B holds.
- The spec is the *KLN 89/89B Pilot's Guide* (006-08786-0000) and the KLN 89 trainer, whose dated checks are in
  [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md). Page numbers in comments (`3-12`) refer to this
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
- **SUA 2 stays blank, and CLR does not jump from it to an airport's frequencies** (3-30; the maintainer, 2026-12-06):
  the sim names no controlling agency and no primary airport, and the research of #210 found no rule good enough; a
  wrong airport or agency is worse than none. If #210 is reopened, SUA 2's lines and the jump come with it.
- **No contact through a VOR on the FSS page** (`Tx` / `Rec`, figure 3-97): the sim has no remote outlets. The
  contacts are the FSS and AFIS frequencies of the nearest airports, as on the KLN 90B's OTH 1 (#534).
- **No take-home mode** (4-48), neither its warning page nor the speed and heading fields of SET 1. The KLN 90B
  needed it only while there was no aircraft to fly it in.
- **What a sim has no counterpart for is the maintainer's** (2026-12-09, design of session 16, section 3): SET 3
  follows the guide's pages of a data base update with the guide's own key and ends at `Data Loader Not Ready`, since
  nothing can be loaded, and nothing is erased; SET 10's voltage is a SimVar the aircraft names
  (`Input.BusVoltageSimVar`), its 0 V counting as no reading; the photocell of SET 11 is `AMBIENT LIGHT SENSOR` with the
  curve the maintainer tuned in the sim; OTH 6 has the long format of Rev 4's figure 3-196, its host number the
  package's version and its data base number a fictional worldwide class with the navdata's AIRAC cycle
  (`Oth6Page.tsx`). A start with the engine running enters the aircraft's fuel as the pilot's fuel on board, because it
  stands for a unit the pilot has set up, and the KLN 89 has no message that asks for it.
- **From the KLN 90B, beyond the guide:** keyboard input, the EFB import and export of the route, the mirror of FPL 0
  in the sim's flight planner, hot swapping, and fast GPS acquisition on a page of fictitious settings.
- **The temporary waypoints of an EFB route** (the maintainer, 2026-12-12; design of session 21, sections 3 and 8): a
  lat/lon or point-bearing-distance leg of a route becomes a temporary waypoint (region `XY`), as on the KLN 90B,
  although the guide knows only user waypoints: pilots import many lat/lon waypoints from external planners, and
  deleting them by hand after every import would be impractical. A temporary waypoint is a user waypoint on the USR
  pages, which may move it and give it a remark, but OTH 4 does not list it, it does not count as a stored user
  waypoint (the ident `0` of the USR type), it is not stored, and every power event deletes it once no flight plan
  uses it and it is not the active waypoint.
- **The trainer's program is the source of every message and scratchpad text** (design of session 17, section 8):
  `Kln89.exe`, read from the VM's disk image (`docs/kln89-trainer-data/2026-12-06/report-session-8b-remarks.md` says
  how), holds every message with its format and every scratchpad text in two rows of six cells. It is the unit's
  software, so it beats the guide's figures and texts: a format such as `%5.5s` or `%u` settles a padding and an
  alignment no figure shows. The audit of session 17 checked every built text against it (the roadmap's block 17 has
  the table). Its fourth line of the airspace messages, the controlling facility, is left out (#210).
- **The messages that wait for the failure system:** a message of appendix B that only a failure raises is not built
  before the failure system: the failed lamp drivers and outputs (`APR Annunciator Fail`, the guide's `APR ACTV`, and
  `APR ARM`, `MSG` and `WPT Annunciator Fail`, the `Check ... Annunciator` messages, `NAV Super Flag Failure`),
  `Check Real Time Clock`, `GEN RS-232 Data In Error` and `No GEN RS-232 In Data` (the sim's data always arrives whole),
  `No GPS Receiver Data`, `RCVR HW Error` and `RAIM Position Error` (the receiver and a faulty satellite),
  `Internal Battery Low` and `User Data Lost` (the battery), the program's `Using Emergency Battery`, and
  `Altitude Fail` of a failed encoder. Nothing in the unit can raise them until something can fail.
- **The two messages of a moved waypoint are not possible:** `Position of _____ has Changed` and `Positions of Other
  WPTs Have Changed` (B-4) need the position a stored plan or the last active waypoint had, and the unit stores a
  waypoint by its ICAO only, the KLN 90B's format, and loads it from the data base, so a waypoint the data base moved
  cannot be told from one that stayed (design of sessions 10 and 11). The KLN 90B has neither message either.
- **The failure system of the KLN 90B comes after the first release.** Engine code in the core keeps its failure
  hooks; until then the KLN 89 passes in a source in which nothing fails.

## How it is developed

- Work forks from the branch `kln89` and merges back into it.
- **The work follows [docs/roadmap.md](docs/roadmap.md),** one session per block. Its section "How a session runs"
  has the steps of a session, from the reading to the close.
- **The KLN 89's code roughly follows the code structure of the KLN 90B:** the same folders, the same kinds of
  classes with matching names (`KLN89BCore`, `MainPage`, `PageTreeController`, `CursorController`, `Nav1Page`), and
  the same wiring between them. This is for development speed and for maintenance: whoever knows one unit finds
  their way in the other, and a fix in one is easy to carry to the other. Leave the KLN 90B's structure only where
  the units are truly different in an area, so that its structure would not fit (one page area instead of two half
  pages, for example), and say in the design why.
- Take from the KLN 90B what the KLN 89 needs, when it needs it, by the rules of the root file: move it to `klncore`
  when it is the same or nearly the same in both units, otherwise subclass, pass a strategy, or copy the class here
  and change it.
- **A session brainstorms its design with the maintainer first,** and may check the KLN 89 trainer at its start.
  **Check the trainer only when there is a need:** when the Pilot's Guide and the trainer record leave open what the
  unit does, not to confirm what they already say. The roadmap lists what the trainer cannot show.
- **The trainer during a session.** The maintainer keeps the virtual machine and the trainer open while a session
  works, so an agent can be sent for a quick check at any time. Agents have the maintainer's standing permission to
  start, use and stop the KLN 89 trainer at will. They never start or stop the virtual machine. A check adds a dated
  block to [docs/kln89-trainer-record.md](../docs/kln89-trainer-record.md), and keeps its screenshots out of the
  repository (the root CLAUDE.md).
- **Tests** run with Vitest in the stages `unit` (Node, `test/unit/`), `render` (happy-dom, `test/render/`, reads the 23
  by 4 screen) and `flight` (happy-dom, `test/flight/`: an aircraft flown by a pilot over minutes of simulated time,
  `test/harness/flight/Flight.ts` after the KLN 90B's, over the core's `klncore/testing/flight/`; a flight boots with
`UNREAD_COURSE_PANEL`, `Input.ObsSource` 0, so that the unit does not read the course of the aircraft, which drives
NAV 1 by the GPS, unless it names a panel such as `READ_COURSE_PANEL`). The harness in
  `test/harness/` boots the unit headless (`boot.ts`, over the core's navdata fakes, `MemoryFacilityClient` with the
  facilities a test gives, and the core's fake XHR that serves the receiver's files), reads the screen by position as
  text and as a mask of the cell looks (`render/screen.ts`), operates the front panel (`FrontPanel.ts`) and has test
  pages outside the page tree (`pages.ts`). `poweredUnit()` boots a unit with the engine running, so that it shows the
  frame at NAV 1 without the start-up, **with the receiver's fix** (position `HOME`, an almanac stored);
  `poweredUnitWithoutFix()` is the same without a fix, and `loseFix(props)` takes the fix away; `startedUnit()` powers
  one on by the knob, with a position and an almanac stored, and runs the start-up to the Self Test page, where the
  receiver searches; `powerCycleToFrame(unit, offMs)` turns a unit off for a time and on and closes the start-up pages
  with ENT, so that the frame shows at its first page. A boot waits until it is done unless the test opts out
  (`waitForBoot: false`, with `HeadlessUnit.booted`), for a restore a `GatedFacilityClient` holds back. A boot given
  `routeManager`, the core's `FakeRouteManager` (`klncore/testing/efb.ts`, with `efbRoute`, which builds a route),
  has the EFB; without it the platform's route manager never answers, as in a sim without an EFB. A test of
  a page that sets the clock or the position uses the unit without a fix: a fix replaces both at the next tick. The
  tests of waypoints use the test database of `navdata.ts` (`testDatabase()`, and `duplicateWaypoints()` for the longer
  lists of the Duplicate Waypoint page) and add to it rather than build facilities of their own; `GatedFacilityClient`
  holds a facility call back until the test releases it, for the late answers. `userWaypoints.ts` (`addUserWaypoint`)
  stores a user waypoint as a creation does, `flightplan.ts` stores a plan (`savedFlightplan`) or sets one in the
  memory (`setFlightplan`), and `geo.ts` computes the expected radials, distances and positions of
  INT 2 and USR 2 independently of the unit's code. `nearest.ts` shows a waypoint of any rank of a type's nearest list
  (`showNearest`) and moves the aircraft (`moveAircraft`), for the nearest tests. `approaches.ts` has the approach
  world on the trainer's Chicago geography (`approachWorld()`, apart from `testDatabase()`), the converted legs of an
  approach (`approachLegs`), an approach set into FPL 0 (`setApproach`), APT 8 of an airport (`showApt8`) and a load
  by the front panel (`loadApproachByPanel`), and its deletion by the header (`deleteApproachByPanel`); the world also
  has KRAC `RNAV 04`, a test airport of its own with a hold at its IAF. `sidStars.ts` has the SID/STAR world, the
  approach world with SIDs and STARs at its airports (`sidStarWorld()`: the trainer's STAR TRUDO1, SIDs with runway and
  transition lists, a STAR with a DME arc, a SID with a fly-over fix), the converted legs of a procedure
  (`sidStarLegs`), APT 7 of an airport on a screen (`showApt7`) and a load by the front panel (`loadSidStarByPanel`);
  `pages.ts` keeps the placeholder page as `PlaceholderTestPage` for the generic cursor tests. `render/map.ts` reads
  NAV 4's map from its grid as rows of `#` and `.` (`mapRows`), and the screen reader reads the map's shifted text
  rows apart (`mapText`, `mapMask`). docs/architecture.md, part 3, has the details. Test support both units need moves
  from `kln90b/test/harness/` to `klncore/testing/` piece by piece; the sim
  fakes, the navdata fakes and the receiver's boot are there already. A behavior gets its test at the cheapest stage
  that can see it.

## Architecture in brief

- **Boot:** `KLN89B.tsx` (a thin `BaseInstrument`) creates `KLN89BCore`, whose `init()` parses the aircraft
  configuration, builds the page manager, the inputs, the receiver, the core's `PowerSupply` and `TickController`
  (with the display tick only, so that the Power-On page flashes while the boot waits), then the navdata access,
  restores the user waypoints, **awaits the last active waypoint and the flight plans together** (the core's
  `restoreLastActiveWaypoint` and `FlightplanStore.read()`, as the KLN 90B's boot does; `KLN89BCore.restoreStoredData`),
  and only then builds the volatile memory over the engine's state, the clock, the services and
  the calculations, and publishes `propsReady` with **`PageProps`**
  (`src/pages/Page.tsx`), the one services bag every page and control receives. Beside the bus, the settings, the page
  manager, the hardware and the memory, the bag holds `gps` (the core's receiver), `unitFormat`, `clock`, `timezones`,
  `airdata`, `indicator`, `database`, `facilityLoader`, `sidstar` (the core's `SidStar`, which converts the sim's
  procedures into legs and filters those the unit cannot fly, built with the KLN 89's names `KLN89B_PROCEDURE_NAMES`
  of `data/navdata/ApproachTexts.ts`), `facilityRepository` (the core's repository of the user
  waypoints, which the loader reads them from and the USR pages and OTH 4 change), `referenceAirport`, `scanlists`
  (the core's `Scanlists`, of which the unit builds the APT, VOR, NDB, INT and user waypoint lists), `magvar`
  (`data/navdata/KLN89BMagvar.ts`, the KLN 89's subclass of the core's `KLNMagvar` over `memory.magvar`, a
  `KLN89BMagvarState` with the manual mode: in Auto the model inside N 74 / S 60 and true north outside it, in manual
  the pilot's value everywhere and kept inside the coverage, a VOR's published variation for its radials and for the
  OBS course to it (`referenceMagvar`, `getMagvarForObs`, `usesPublishedVorVariation`), and the manual value for FPL 0's
  DTK column; while the active waypoint is one of an approach in FPL 0 (`activeApproachAirport`, which `KLN89BCore`
  passes in; `usesApproachVariation`) the approach's variation, the SDK's `MagVar` at its airport, cached for one
  airport (`approachMagvar`), through the core's two hooks `getNavigationMagvar` (the engine's DTK, bearing and track in
  Leg mode and its outputs) and `getMagvarForLeg` (FPL 0's rows of an approach's legs, loaded or active), and through
  `getMagvarForObs`, while `getCurrentMagvar` keeps the variation at the aircraft or the manual value for every other
  caller (design of session 19a, section 8); APT 4's runway numbers ask the model itself; the pages that measure from a
  reference ask `props.magvar.referenceMagvar`, never the core's static method), `nearestVor` (the nearest VOR of the
  database, for `Ref` of INT 2 and USR 2), `remarks` (the core's `RemarksManager` over 100 slots of
  `KLN89BUserRemarkSettings`, whose
  `REMARK_LINE_LENGTH` is the one place that names the line length), `nearestUtils` (the core's, built with
  `{vorSearches: false}`, so it opens no VOR session; the boot opens its airspace session in the background, the airport
  pages use only `getAirspacesAt`, and a call before its init has answered fails) and `nearestLists`
  (`data/navdata/NearestLists.ts`: the five nearest lists over the core's `NearestList`, APT, VOR, NDB, INT and USR,
  around `gps.coords`, every 16 s, the order set only by a search; the APT list with the criteria of SET 6, the INT list
  asking for 30 and dropping the coded terminal points, the USR list over the repository alone, which follows the
  repository's changes: a search at the next calculation tick, and no waypoint the repository no longer holds in the
  meantime; the APT list filters again when the altitude unit of SET 8 changes) and `nearestSua`
  (`data/navdata/NearestSuaList.ts`: the five nearest special use airspaces around `gps.coords`, through a boundary
  session of its own, every 16 s, the order set only by a search; the types by the core's `SuaRules.ts` and the names by
  `data/navdata/SuaTexts.ts`, the sim's copies and sectors grouped into areas by the core's `AirspaceAreas` with the
  unit's `SUA_SECTOR_KEY`). **Its
  radius adapts,** because the sim hands an answer over in one piece and stalls the frame in proportion to its size (a
  first answer at 100 NM around London stalled about half a second): 25 NM at every power-on and after a jump of more
  than 10 NM, doubled at once while fewer than five areas lie within it, up to 200 NM, and halved when the fifth lies
  within half of it. `modeController` is the core's `ModeController` of the navigation engine, which arms an approach in
  FPL 0 by itself within 30 NM of its airport and activates it 2 NM before the FAF (5-2, 5-3; design of session 18,
  section 9a), which the GPS APR switch (`EVT_APPR_ARM`) arms, disarms and returns from ACTV to ARM through
  `armApproachPressed` (`MainPage.approachArmPressed`: no page is asked, it acts over any page of the frame and over the
  message page, which stays open, and does nothing during the start-up pages; design of session 19a, section 5), and
  which the OBS button switches through `setExternalObsMode` (the KLN 90B's GPS CRS switch, which also enters the hidden
  OBS mode; `KLN89BCore` shows its `navMessage` `noActiveWaypoint` as `No Act` / `Wpt`, and `noApproach` as `No Apr` /
  `In Fpl`), whose state is `memory.nav`, the core's `NavState` over FPL 0 of `memory.flightplans` (20 en route legs, 35
  in all:
  `data/flightplan/KLN89BFlightplanSizes.ts`), created once with the restored last active waypoint and
  reset in place at every power-on, which first takes that waypoint as `startPageWaypoint` for the first page (#422)
  and drops the Direct To only after a power-off of more than 5 minutes or a memory loss (the core's
  `isLongInterruption`, the KLN 90B's rule), after it has dropped the active procedure leg and removed the approach
  from FPL 0 (`dropProcedureLeg`, `removeProcedures`, the KLN 90B's order, #423; 5-7). `messageHandler` is the core's
  `MessageHandler`, which `KLN89BCore` ticks last in the calculation tick and clears at every power-off. `raimSeries`
  is the core's `RaimPredictionSeries` over the receiver's `raimPrediction`, the seven predictions of a RAIM prediction
  one per calculation tick, which OTH 3 starts when it is built and cancels when it goes (design of session 19b,
  section 5.2). `audio` is the
  core's `AudioGenerator`, built right after the outputs with `Output.AltitudeAlertEnabled`, the volume sink and the
  alert sink of the outputs; the sim's report of a tone's end reaches it through `KLN89B.onSoundEnd` and
  `KLN89BCore.onSoundEnd`, and every power event silences it. `vnav` is ALT 2's VNAV (`data/Vnav.ts`, the KLN 89's own
  class: a copy of the KLN 90B's changed from an angle to the vertical speed and the groundspeed) over `memory.vnav`,
  the engine's state and FPL 0, with the kept settings `vnavGroundspeed` and `vnavFromAltitude`. `msa` is the core's
  grid of the minimum safe altitudes, loaded in the background through the pending calls (`msa.json`, which the build
  copies from `klncore/assets/`), and `altitudeMinimums` (`data/AltitudeMinimums.ts`) computes ALT 1's MSA and ESA from
  it. `trip` is the trip of CAL 1 and CAL 2 (`data/Trip.ts`): over the kept settings `calTrip*` and the facilities of
  its two ends in `memory.cal`, which every power-on loads again in the background (`Trip.restore`, `_____` until
  loaded), it computes the bearing, the distance by the waypoint pages' `greatCircleNm` and the ESA from the same grid,
  or the whole of a plan in Fpl mode, while a page asked within 2 s; a user waypoint deleted under it empties its end,
  one moved is followed. `calTimers` (`data/CalTimers.ts`) is CAL 3's alarm and elapsed time over `memory.cal` and the
  clock, which posts `Timer Expired` when the clock reaches the armed alarm's minute and counts one elapsed minute per
  change of the clock's minute, so that a jump of the clock fires no alarm and counts one. `fuelComputer` is the core's
  `FuelComputer` (`klncore/src/inputs/FuelComputer.ts`, moved from the KLN 90B in session 16), built with the inputs
  over `input.fuelComputer` of the plane settings, the `rs232In` port, the core's settings `fuelOnBoard` and
  `fuelUsedSample` and `maxFob` 9999 (the trainer; the KLN 90B passes 99999). The boot takes the aircraft's capacity
  for a `FullFuel` the configuration leaves out (`KLN89BCore.resolveFullFuel`), resets the computer on every power
  event as the KLN 90B's `Sensors` does (an entered fuel on board stored at a power-off and read back at a power-on),
  and at a start with the engine running, after `forceReadyToUse()` has returned, enters the aircraft's fuel as the
  pilot's when the computer does not send the fuel on board (`enterFob`). `busMonitor` (`data/BusMonitor.ts`) is SET
  10's monitor: it reads the SimVar of `Input.BusVoltageSimVar` through the `power` port once per calculation, keeps
  the reading, none for 0 V or less or above 99.9 V, and keeps the delay on the receiver's time by the core's
  `SustainedCondition`; its `Low Bus Voltage` / `Check Charging System` (3-67, B-3) is a lasting `FlagMessage` in the
  handler's `persistentMessages`, listed while `busAlertEnabled` holds and the voltage has stayed below
  `Input.BusVoltageAlert` for longer than `Input.BusVoltageAlertDelay`, and gone when it recovers, the alert is switched
  off or a power-off comes. Before it builds the scan lists,
  the boot restores the
  user waypoints from their slots into the repository (`UserWaypointPersistor`, which then saves every change), then
  the plans and the last active waypoint, and then lets the remark store drop the remarks of missing waypoints (#563).
  **The flight plans** are the core's `FlightplanStore` over the slots of `settings/KLN89BUserFlightplans.ts`, with the
  KLN 89's count (26), sizes and messages (`WPT xxxxx Deleted`, `Other WPTs Deleted`, B-3): the 26 `Flightplan`
  objects are created once by the boot and never replaced (`memory.flightplans`, which a power-on leaves alone), and
  every change is saved to its own slot through `flightplanChanged`. **Stored data that does not parse** (a user
  waypoint slot or a plan slot, #575's strict V2 read) is wiped as the KLN 90B wipes it: a user waypoint slot that
  fails wipes the user waypoints and the plans, a plan slot that fails only the plans; the empty state is written and
  `User Data Base Lost` (B-2) posted.
  Every power-on asks each nearest list for a search at the next calculation tick (`requestSearch()`), so that NRST
  right after it finds the nearest, and the SUA list to start again at 25 NM (`onPowerOn()`). `KLN89BPlatform` supplies
  what comes
  from outside the sim's globals: the facility client, which tests replace with the memory client, and the receiver's
  measurement strategy, antenna attitude and signal random. The boot waits for the facility database through the
  restore of the last active waypoint and the plans, raced together against `HANG_TIME_MS` (60 s): a restore that has
  not answered by then fails the self test, as the KLN 90B's Turn-On page does (#416). The error page shows the hung
  call, the Self Test page shows `Fail`, the message `Data base Error:Publ` / `Data Not Usable` / `Service Required` is
  listed, and the boot goes on without the waypoint and with empty plans; the plans' slots are not written over (the
  maintainer, 2026-12-07), so a plan edited in that session overwrites only its own slot and the next boot brings the
  others back. An answer that comes later changes nothing and posts nothing. Apart from that wait a timer of its own
  logs every
  facility call that has not answered after 60 s; the scan lists, the nearest lists and the SUA list start in the
  background and are not awaited. A start with the engine running also waits for the saved last waypoints of the
  waypoint pages (below), at most `LAST_WAYPOINTS_WAIT_MS` (10 s), which fails nothing; not after a hang.
  **The mirror and the EFB route** (design of session 21; docs/architecture.md, Core 19), the KLN 90B's classes, in
  the core since session 21: the core's `TemporaryWaypointDeleter` is built right after the memory, so that at a
  power-on it runs after the memory's reset has dropped the procedures and, after a long power-off, the Direct To; the
  core's `WTFlightplanSync` of the planner `kln89` right after the mode controller, with the gates
  `interconnect.writesGpsSimVars`, the power supply's `isPoweredOn()` (the KLN 89's data output cannot fail) and
  `Hardware.isDisabled`, and the content `kln89PlannerContent` (`data/PlannerContent.ts`, the window `legWindow` of
  `MAX_SENT` 25); it is written at every change of FPL 0, of the active waypoint (a change between Leg and OBS mode
  among them, since the engine sets the mode before it changes the active waypoint) and at every power event, and
  `SimVarSync` gets it for the syncs of the override and the put-back. `buildEfbRoute`, after `SimVarSync` at the end of the boot, builds the core's
  `KlnEfbSaver` and `KlnEfbLoader` once `KLN89BPlatform.getRouteManager()` has answered: the answer gated on
  `Output.WriteGPSSimVars` and a unit not disabled, the import on a unit not disabled only, with the KLN 89's sizes
  and messages, the approach on `Approval` `Approach` only, `USR DB` / `Full` for a full store and
  `MainPage.showFplAfterImport`, which shows FPL 0 unless the start-up pages or another full-screen page but the
  message page show. The import subscribes without an initial call, so a route synced before the boot was done is not
  loaded.
- **Power and start-up:** the power supply calls back before its power event: at a power-on the memory is reset first
  and then the page manager starts the `PowerOnPage`, which runs the dark screen, the animation, the logo and the
  Power-On page by its own timer (`pages/StartupTiming.ts` has the times) and then starts `MainPage` with the Self
  Test page as its first overlay. **A power-on before the boot is done** is recorded, shows the Power-On page, and the
  boot's end runs what the power-on runs and goes on (`PageManager.bootDone`; `continueStartup` is the one place that
  leaves the Power-On page): by the knob, the Power-On page holds after its time until the boot is done. The start-up
  pages (`pages/startup/`) are full-screen pages on the overlay stack;
  each replaces itself with the next on ENT, and the Data Base page pops itself, so the frame shows, or, with a fuel
  computer that does not send the fuel on board, replaces itself with the Fuel on Board page
  (`pages/startup/FuelOnBoardPage.tsx`, 3-7; `MainPage.replaceOverlayPage`), whose `Ok?` pops it. When
  `ENG COMBUSTION:1` is true at the init, the unit is powered on at once and shows the Power-On page without the
  animation while the boot waits, then `MainPage` without any start-up page, or with the Self Test page and the
  start-up pages after it when the self test failed; the receiver is then forced to a fix (`acquireAndUseSatellites()`,
  called after `forceReadyToUse()` has returned, because that power-on's power event resets the receiver). The first
  page of the frame is APT 5 of the last active waypoint when it is an airport, else NAV 1
  (`PageManager.startMainPage`). Every power-on also builds the scan lists in
  the background, and loads the last waypoint of each waypoint page into the type's state (`data/LastWaypoints.ts`:
  the saved one, else the list's first entry once the list has answered), so that a page shows its waypoint when it
  is first shown, starting one microtask after the power event's other handlers, so that the deleter of the temporary
  waypoints runs first (the KLN 90B's `VolatileMemory.afterPowerEvent`); a start with the engine running holds the
  Power-On page for the saved ones, at most
  `LAST_WAYPOINTS_WAIT_MS`, unless the restore of the last active waypoint and the plans hung. A waypoint page shown
  before its
  type's load has answered shows a blank ident and dashes and loads the waypoint itself by the same rule once its list
  has answered. At a power-off the page manager shows the `NullPage`. **The aircraft's power:** `SimVarSync`
  (`src/SimVarSync.ts`, a cut-down copy of the KLN 90B's), built at the end of the boot, polls every 100 ms the SimVar
  that `Input.ElectricitySimVar` names (through the `power` port, P892-19; IM 1-1, 2-7) into the power supply, whose
  first reading applies at once and whose later losses ride through; without the key the unit follows only its knob.
  Before the boot is done nothing reads it.
- **Hot swap and the overrides:** the same poll reads `L:KLN90B_Disabled` into `Hardware.isDisabled`, the one flag
  every gate reads (the KLN 90B's #138). Disabled, the ticks stop (and with them the receiver's tracking, through
  `InputsTick.onTicksStopped`), keyboard mode ends, `KLN89BCore.onInteractionEvent` drops every event, the power events
  included, and `GPS OVERRIDDEN` is released; a power change then writes the null state of the `L:KLN90B_*` outputs but
  neither claims nor writes the GPS SimVars (#350). Put back, the ticks resume and the outputs claim the GPS again with
  the null state once (`KLN89BNavOutputs.claimGps`). The poll also reads `L:KLN90B_ObsSource` into
  `settings.input.obsSource`, `L:KLN90B_HeadingInput` into `settings.input.headingInput` (only where
  `headingConfigured` holds) and `L:KLN90B_WriteGpsSimvars` into `settings.output.writeGPSSimVars`, mutating the
  settings object parsed at the boot, which `IndicatorInputs` and `Interconnect.gps()` read at each access; a change of
  the latter claims or releases the GPS (not while disabled) and, to on, writes the null state once and syncs the
  planner `kln89`, which the put-back syncs too. The parser seeds
  these LVars from `panel.xml`, and `L:KLN90B_ElectricitySimVarIndex` for a name that ends in `:<index>`.
- **Ticks:** the core's `TickController` runs the display at 250 ms; every fourth tick is the dark phase of every
  flash. Its display tickables are the page manager and `BrightnessManager` (below, "The display and its font"), so
  that the brightness follows the photocell whatever page shows. The calculation tick of 1 s runs `InputsTick`, in the
  KLN 90B's order: the core's `IndicatorInputs` (the indicator, then the heading), the receiver, and then
  `KLN89BMagvar` at the receiver's new position, with the air data and the fuel computer in between in the KLN 89's own
  order (`InputsTick.ts`: `Airdata`, then the core's `FuelComputer`; the KLN 90B ticks the fuel computer first); after
  it the core's `RaimPredictionSeries`, which computes at most one sample of a running series, then `forcedFixSide`,
  which takes the side of the data base's effective date of a start with the engine running once
  its forced fix has come, then `BusMonitor`, then
  `CalTimers`, which sees this second's clock, and `Trip`, which follows `P.Pos` to the receiver's new position, then
  the core's `AltAlert` (the altitude alert, over `memory.altAlert` and ALT 2's selected altitude), the five nearest
  lists, each a calculation tickable that refreshes bearing and distance and searches when its period is up or a search
  was requested, then the SUA list, and last `NearestStateTick` (`data/navdata/NearestStates.ts`), which clears the
  nearest state of a type whose waypoint left its list, whatever page shows; then the core's `ModeController` and
  `NavCalculator`, then the core's `AirspaceAlert` (3-69, 3-70; its state on `memory.nav`, its texts
  `data/navdata/AirspaceAlertTexts.ts`, which take SET 8's altitude unit and which the alert gives an open message
  again at each check), then `Vnav`, which reads this second's distances, `VnavAlert` and `AltitudeMinimums`, NAV 3's flight
  timer (`data/FlightTimer.ts`), the course message (`data/CourseMessage.ts`), the lasting messages of the modes and the
  variation (`data/ModeMessages.ts`), the core's data base and RAIM messages, the core's approach messages
  (`klncore/src/data/ApproachMessages.ts` and `ReceiverIntegrityMessages.ts`), and last the message handler. The signal
  tick of 16 Hz writes
  `GPS WP CROSS TRK`
  through the core's `SignalOutputFilter`. The inputs read through the unit's `Interconnect` (`src/Interconnect.ts`, the
  ports of the KLN 89's connector, none of which fails). The loops run only while the unit is powered, and so also while the
  start-up pages show: the receiver searches from the power-on.
- **Outputs:** `KLN89BNavOutputs(bus, interconnect, hardware)` (`data/NavOutputs.ts`) is the KLN 89's counterpart of
  the KLN 90B's `SensorsOut`, in `PageProps` as `outputs`. `Interconnect` has one port per real interface of the
  KLN 89 (IM 1-2 to 1-4, 2-4 to 2-8): `analogNav` (the lateral deviation), `superflag` (the lateral flag, the superflag
  and the TO/FROM pair), `obiBus` (the RMI bearing), `wptAnnunciator`, `msgAnnunciator`, `approachLamps`, `fcsLocEng`
  (P892-17), `altitudeAlertAnnunciator` (P891-19), `altitudeAlertAudio` (P892-15 and -16), `rs232Out` (the navigation
  data of the GPS SimVars, each by its RS-232 item) and the fictional `sim`. The KLN 89 has no ARINC
  429, so no roll steering, none of the KLN 90B's ARINC 429 LVars and no `navData` choice. **Every write names its pin,
  its signal and its IM page, or says that it is fictional,** in a `//Real unit:` comment. A GPS SimVar goes through
  `interconnect.gps(port)`, which reads `Output.WriteGPSSimVars` at every call and gives the null port without it; an
  `L:KLN90B_*` output never does, so it is written whatever that key says. The outputs claim the GPS (`GPS OVERRIDDEN`)
  and write its null state at the boot and at every power change, and write the null state of the LVars at every
  power change. `L:KLN90B_HSI_TF_FLAGS` is 0 flagged, 1 TO, 2 FROM and -1 valid with neither, by the real unit's band
  of 85 degrees (`data/ToFromOutput.ts`, written in `setWpBearing`, the last of the engine's calls in a calculation);
  `L:KLN90B_GPS_WP_BEARING` is the RMI's magnetic bearing; `GPS OBS VALUE` and the mode are written as the KLN 90B
  writes them, `GPS APPROACH MODE` 1 in ARM, 2 in ACTV and 3 during the self test; `L:KLN90B_FcsLocEng` is true in
  ACTV only, false during the self test (a call) and at every power change. In OBS mode `GPS OBS VALUE` and `GPS WP
  DESIRED TRACK` carry the OBS course, written at the press and at
  each click of the course, and the TO/FROM band is taken from it (`test/flight/ObsMode.test.ts`). Not written: `GPS WP
  ETE`, `GPS WP ETA`, `GPS ETE`, `GPS ETA`, an `AnnunTest` and a brightness LVar. The WPT and MSG lamps are written by
  the status column's display tick (UI, below). **The altitude alert lamp** `L:KLN90B_AltAlert` (#579) has one writer,
  which lights it while either of two parts holds: the pattern part, which the tone generator's alert sink sets
  (`setAltitudeAlert`) from a pattern's first tone to the end of its last, or until the bound of 3 s after a tone
  whose end never comes; and the self-test part, which the status column's display tick sets
  (`setAltitudeAlertSelfTest`) while the Self Test page shows with alerting installed. A power change clears both.
  `L:KLN90B_AlertVolume` is the volume of SET 9, which the generator writes at its construction and at each change,
  because the instrument cannot set the loudness of a sound. `L:KLN90B_Rs232OutputTransmitted` is false at every power
  change and
  true from `PageManager.startMainPage`, the end of the boot.
- **Receiver:** the core's `GPS` (`klncore/src/gps/`), built by `KLN89BCore` with the platform's measurement strategy,
  antenna attitude and signal random, the option `gpsAltitude`, no take-home mode and `NO_RECEIVER_FAILURES` until the
  failure system comes. The receiver resets itself on the power event, from a subscriber built after it. The
  assets it loads (`gps_ephemeris.json`, `gps_sbas.json`) come from the instrument's `Assets` folder.
- **Clock:** pages read and set the time through the interface `Clock` (`data/Clock.ts`), which is `ReceiverClock`:
  `now()` is the receiver's time, a copy, and `set()` calls `GPS.setClock`. Without a fix it steps once per
  calculation tick from the offset in the setting `clockOffset`, which the receiver keeps; with a fix it is the
  satellites' time. `pages/ClockLock.ts` makes the date and the time read-only while the unit has a fix.
  `Timezones` has the unit's own zone list with LCL, and `UnitFormat` formats a value in the units of SET 8.
- **Input:** H event → `KLN89B.onInteractionEvent` → `KLN89BCore` (the scan rewrite while the inner knob is pulled,
  the log of every event, the bus) → `PageManager` → `MainPage`. Exceptions go to the error page; ENT runs async and
  hands its promise to `reportErrors`.
- **Keyboard mode** (one mode, as the KLN 90B's): `EVT_KEYBOARD` or a left click on the `*CRSR*` cells turns the cursor
  on and the mode on, where the page has a cursor; `*KYBD*` then replaces `*CRSR*`. `PageContainer` owns a hidden
  input over the panel and publishes its keys; `KLN89BCore` turns them into the unit's events (Enter ENT, Delete CLR,
  Page Up and Page Down the inner knob, Home, End and Backspace the outer knob, a letter, a digit, plus, minus or
  the space bar `EVT_KEY:<key>`), and `services/KeyboardService.ts`
  gives a key to the field under the cursor, whose `keyboard(key)` decides and moves the cursor itself. Every field
  implements `keyboard(key)`. Not on the start-up pages; it continues over the approval of a waypoint.
- **UI:**
    - `MainPage.tsx` shows the status column, the divider, the page area, the page's map layer
      (`FourLinePage.renderMapLayer`, NAV 4's canvas and text) and the page bar. It keeps a page stack for
      the page area, whose base page is the page of the tree, and an overlay stack for full-screen pages. A pushed page
      that does not handle a knob is popped and the knob dispatched again (the KLN 89 trainer). The approval of a
      waypoint (`WaypointConfirmPage`), the Duplicate Waypoint page and the creation of a user waypoint from an
      untyped field (`UserWaypointCreationPage`) are pushed on the page stack, and so are the steps of a procedure's
      selection and its questions (below, "Approaches" and "SIDs and STARs"); during the start-up the Duplicate list
      is a full-screen page on the overlay stack (`StartupDuplicateWaypointPage`). NRST pushes the NRST menu
      (`NearestMenuPage`) over any page of the frame, the pushed pages included, and pops it when it shows; ENT on a
      waypoint type closes every pushed page and shows page 1 of the type through `MainPage.showFirstPage`. A pushed
      page that closes itself names itself (`MainPage.popPage(page)`), so that a page pushed over it in the meantime
      (the menu) stays. ENT on `SUA?`, `FSS?` or `CTR?` pushes `NearestSuaPage`, `NearestFssPage` or `NearestCtrPage`
      in the menu's place, pages on the base `NearestResultPage`: no field of their own, so CRSR puts the cursor on
      the mode field `Leg`, no page bar, the page id in the status column's row 3 while the cursor is off; with the
      cursor off the outer knob closes them without acting on the page beneath and the pushed inner knob walks their
      screens, and NRST over one of them pops it before it pushes the menu (`closesForNearestMenu`), so that CLR on the
      menu returns to the page before the first NRST.
    - **The mode field and the OBS button** (4-35 to 4-37; design of session 13, sections 7 and 8). The status column
      owns the one `ModeField` (`controls/ModeField.tsx`, cells 3 to 5 of row 2: `Leg`, or the OBS course as three
      zero-padded digits; the hidden OBS mode shows `Leg`) and ticks it in every display tick; the shown page's cursor
      gives only its look. `MainPage` hands it to every page that enters the page area (`FourLinePage.setModeField`: the
      first page, `pushPage`, `showPage`; `ActPage` and `UserWaypointCreationPage` pass it to the pages they build
      inside), and the page's `CursorController` holds it as a **leading field** (`setLeadingField`, the index
      `LEADING`) outside the page's own fields, so that a page's start field and its indices count its own fields only.
      The outer knob counter-clockwise from the first own field goes to it and stops there; CRSR lands on it on a page
      without own fields, and in OBS mode on every page that takes it. A page opts out by `hasModeStop()` false (the
      Direct To, Duplicate Waypoint, approval, make-room and waypoint type pages), and `modeStopNow()` false takes the
      stop away for a while (NAV 4's open menu); a page that takes the stop needs a controller of its own, since
      `NO_CURSOR_CONTROLLER` refuses a leading field. On `Leg` the knobs, CLR, ENT and the keys do nothing; on a course
      set on the unit the inner knob, pushed or pulled, steps it one magnetic degree a click (`stepObs`); a course read
      from the indicator is read-only, so no stop. **`MainPage.obsPressed`** takes OBS over any page of the frame and
      over the message page, which it closes first; during the start-up pages it does nothing. Into OBS mode it calls
      `cursorToCourse`: an open entry closed, the cursor on and on the course, unless the course is read or the page
      keeps its cursor (`obsMovesCursor()` false: the NRST menu and the pages without the stop). Back to Leg it tells
      the page (`obsToLeg`: a cursor on the course goes off; the FPL pages turn it off from anywhere).
      `followHiddenObsMode` in the display tick moves the cursor to the course when the hidden OBS mode gets an active
      waypoint.
    - The waypoint pages (`WaypointPage` and its APT, VOR, NDB, INT and USR classes, one per slot) keep what they show
      in the volatile memory, per type, with the flag `nearest` of a waypoint reached through the type's nearest list
      (`showNearest`: the menu, the scan into the list, the continuous nearest). The rank is never stored: each display
      tick looks it up in the list (`RankField`, cell 14 of row 0 on every page of the type). The USR pages
      (`UsrPage.tsx`) swap USR 0, the creation choices, in for the page shown while the ident has no match, and back
      once it matches; USR 0 has no slot of its own. A creation in
      progress, by the L/L template of USR 1 or the R/D form of USR 2, is the type's state, so both forms belong to
      one creation. OTH 4 and OTH 5 share the list base `WaypointListPage`: three rows, the delete question on CLR,
      ENT to delete. Two ident controls share the rules of a cell (`controls/IdentCells.ts`): the page
      ident `WaypointSelector`, one cursor stop per cell, which searches its type and gives every click's result to
      the page at once, and the untyped field `WaypointEditor`, one stop of five cells, which fills in over all types
      and waits for ENT and, as its owner chooses, the approval.
    - `PageTrees.ts` has the one tree of the page types in the order of the bezel, which `PageTreeController.ts`
      walks: the outer knob the types, the inner knob the pages. A slot is found by the page's `slotClass()`, its own
      class by default, so every slot is a class of its own; a page that stands in for a slot names the slot's class
      (USR 0). A new page's `standIn()` may name another page to show at once (USR 1 to 3 give USR 0 while the type's
      ident has no match, the ident `0` of an empty store included), and `innerKnobWalksPages()` false stops the inner
      knob there (USR 0). A page class's static `isAvailable(props)` takes its slot out of the knobs' walk while it is
      false (NAV 4 in TK up without a track); a page shown stays. The APT type's slots depend on the approval, APT 8
      only on a unit approved for approaches (`aptSlots`), and the OTH type's on the configuration (`buildPageTree`,
      below); `PAGE_TREE` is the tree of a unit approved for approaches without a fuel or an air data computer. Every
      slot holds a built page: the placeholder pages went with the last one, APT 7's, in session 20.
    - `FourLinePage` (the page area, 16 by 4) and `FullScreenPage` (23 by 4) are the page base classes.
      `CursorController` finds the fields; the fields so far are the frame's `ModeField`, `CyclicField`, `Button`, the
      editors of `controls/editors/` (date, time, latitude, longitude, the local time offset, the remark line of APT 6,
      the radial and the distance, the magnetic variation of SET 2, on `Editor`; and `WaypointEditor`), the selects
      `ZoneSelect` (over a `ZoneSetting`: the system zone of `Timezones`, or CAL 8's own) and `KnobSelect`, `StepField`
      (a whole value the inner knob steps at once, whose page owns the rule: ALT 1, ALT 2, SET 9, SET 11, the fuel
      pages, the Self Test page's barometer, the Fuel on Board page's value and the CAL pages), `ClrField` (a field on
      which only CLR acts: CAL 3's `Elapsed`) and its subclass `ClrToggleField` (CAL 1's and CAL 2's `Wpt`/`Fpl`), the
      cells of `WaypointSelector`, `BearingField` (the bearing line, `To` and `Fr` by
      CLR), `DuplicateList`, the satellite number of OTH 2, a field of that page, the rows of the lists of OTH 4 and OTH
      5, fields of `WaypointListPage`, `RankField` (the rank, a cursor stop only at rank 1 of APT 1 and APT 2) and
      `LengthSelect` (the length of SET 6). A page can name the field the cursor goes to when the field under it
      vanishes (`CursorController.setVanishedFieldTarget`; the waypoint pages name their first ident cell).
      The prompts of USR 0 are `Button`s. `TextDisplay` is readonly text, not a field. A page may
      change its number of sub-pages while it shows (OTH 2 does) by setting `numPages` in its display tick.
    - `StatusColumn.tsx` holds the status column: the distance to the active waypoint, its ident (an approach
      waypoint's with its suffix, `UGf`; flashing during the waypoint alert) or the groundspeed on a page whose
      `showsActiveWaypoint()` is true, the prompts, the mode field, the page id, `*CRSR*` or `*KYBD*`, a page's own row
      3 or a field the page lends it (`statusRowField`, NAV 4's row 3), and the scratchpad, which takes the degree sign,
      the Direct To symbol and the arrow besides text (`SCRATCHPAD_GLYPHS`). The message prompt `M` is pulled from the
      handler in every display tick (`messagePrompt`): flashing while a message is unread, steady while only read ones
      are listed, and it wins over the Ent prompt. Its display tick also writes the lamps under every page, the
      full-screen ones included, where the column is only hidden: MSG lit in the phases the prompt is lit and steady
      during the self test, WPT by the core's `isWptLightOn`, and the self-test part of the altitude alert lamp while
      the self test runs with `Output.AltitudeAlertEnabled`.
    - **The self test:** `SelfTestPage` sets `memory.nav.isSelfTestActive` when it is built and clears it at the
      approval of `Ok?` (a power-on's reset clears it too), so that the engine puts its fixed values on the outputs
      (3-3) while the page shows; `CourseMessage` records no track while it is set. With an altitude input the
      barometer of row 1 is a `StepField` before `Ok?`, stepped by `stepBaro` of `data/UnitFormat.ts` as ALT 1's, and
      the cursor starts on `Ok?`; the approval of `Ok?` plays five short tones (`props.audio.shortBeeps(5)`, IM 2-68),
      which the generator plays only with alerting installed, whatever SET 9 says.
    - **Messages.** MSG pushes `MessagePage` on the overlay stack (`MainPage.messagePressed`), dropping first a pushed
      page that MSG drops (`FourLinePage.closesForMessagePage`, by default `closesForNearestMenu`: the Direct To page,
      the NRST menu and its pages; not the ALT pages, which stay beneath it). It turns the cursor of the page beneath
      off first, unless the page keeps it (`keepsCursorUnderMessagePage`: the ALT pages, whose CRSR on the message page
      then turns it off). It lists the
      messages of the moment, newest first and whole, four rows a page, marks a page's messages read in the display
      tick that first shows it, keeps the page bar of the page beneath while it lists one (`keepsPageBar`), and has
      key rules of its own (`MainPage.onMessagePageEvent`; OBS, D-> and NRST close it and act on the page beneath). A
      message is the core's `Message`, mostly a `OneTimeMessage`, which the handler drops at its next tick once read.
      The course message `GPS Course is` after a pilot's Direct To (`isPilotDirectTo` of `data/PilotDirectTo.ts`, not
      the engine's own Direct Tos of the mode changes) is a calculation tickable (`data/CourseMessage.ts`), which also
      posts it when a sequencing changes the desired track by more than 5 degrees; in Leg mode only and while the course
      is not read (B-3), and an unread one keeps the true track and shows it by the variation of the navigation
      (`getNavigationMagvar`); a load of a procedure arms it while a pilot's Direct To is active (the bus event
      `procedureLoaded` of `data/ProcedureLoad.ts`, which an approach's and a SID's or STAR's load publish), since the
      load may move that Direct To to the procedure's copy without a change of the active waypoint (design of session
      19a, section 8). The lasting
      messages of the modes and the variation are `data/ModeMessages.ts`, a calculation tickable after it that computes
      a flag per message, which `isConditionValid()` returns: `Adj Nav Crs to` (the KLN 90B's rule of a read course,
      #434), `OBS Waypoint > 200nm` (`OBS Waypoint > 370km` in km), `Magnetic Var Invalid`, the two of a manual variation
      (only once a manual value was set since the power-on), `Mag Var for Published` / `VOR Being Used`, `Mag Var for
      Published` / `Approach Being Used` (a manual value set since the power-on with an approach's waypoint active,
      in place of the others), and
      `Altitude Fail` (B-1, IM 2-71), a constant of the configuration (approved for IFR without
      `Input.AltimeterInterfaced`) listed from the approval of `Ok?` on; `Vnv Alert` is a one-time message of
      `data/VnavAlert.ts`, a calculation tickable after `Vnav` (below), and `Timer Expired` one of `CalTimers`;
      `Low Bus Voltage` / `Check Charging System` is the lasting message of `BusMonitor` (above); `Airspace Alert` and
      `Inside SUA` are the messages of the core's airspace alert, which answer from flags the alert sets in its tick;
      `Data base Outdated`, `RAIM Not Available` and `Bad Satellite Geometry` are the core's lasting messages with the
      program's texts (`KLN89BCore`), whose conditions they compute in their own tick, and so are the six messages of
      an approach, the core's reminders `Arm GPS Approach`, `If Required Select OBS` and `Press ALT To Set Baro`
      (`klncore/src/data/ApproachMessages.ts`; the last told by two functions of `KLN89BCore` whether ALT 1 or ALT 2
      shows in the page area with no full-screen page over it and whether an air data computer sends the barometer,
      `isBaroTransmitted` of `settings/KLN89BPlaneSettings.ts`) and the receiver's `Bad Satellite Geometry` / `And
      RAIM Not Available`, `RAIM Not Available` / `APR Mode Inhibited` / `Predict RAIM on OTH 3` and `Press GPS APR for
      NAV` (`ReceiverIntegrityMessages.ts`); `Recycle Power to Use` is a
      one-time message SET 2 posts (`data/RecycleMessage.ts`) when an entered date crosses the data base's effective
      date away from the side of the power-on's date (`memory.dbEffectiveAtPowerOn`, taken at every power-on, at the
      Initialization page's `Ok?` and after the forced fix of a start with the engine running); APT 6
      and USR 3 list the message of a full remark store beside the scratchpad (`RemarkRows.ts`); the boot posts
      `WPT xxxxx Deleted` (the last active waypoint, a plan's waypoint), `Other WPTs Deleted`, `User Data Base Lost`
      and the message of a failed self test.
    - **Navigation pages.** D-> pushes `DirectToPage` on the page stack over any page of the frame
      (`MainPage.directToPressed`; it closes an open entry of the page beneath first and does nothing on the Direct To
      page or during the start-up). Its field is a `WaypointEditor` over all types; the default is the page beneath's
      `shownWaypoint()` with its `shownFplIdx()` (FPL 0 with the cursor on a waypoint row, an ACT page, NAV 4's scan
      field while the inner knob is pulled: that copy of the waypoint in FPL 0, #493), else the active waypoint with its
      index; with the missed approach point active and passed (FROM), the next waypoint of FPL 0 with its index, blank
      when none follows (3-33 rule 4, 5-4 step 6). The default shows in reverse video with the Ent prompt, an approach
      copy with its suffix while it fits the five cells (the editor's option `suffix`; `UGf`, `RW23m`, `UGh`, the
      trainer, 2026-12-10); a blank field shows five flashing dashes over its underline. With the cursor on it consumes
      both knobs; CRSR turns the cursor off (`DIR`,
      five steady dashes, the default dropped), and then CLR and ENT do nothing and the knobs, pushed or pulled,
      close the page and act on the page beneath. D-> on the page does nothing in Leg mode; in OBS mode it toggles the
      title between `DIRECT TO:` and `ACTIVATE:` (`toggleActivate`, 4-40), with the cursor on or off, and the title goes
      back when the mode leaves OBS. ENT on the default flies the copy of FPL 0 it names
      (`directToFlightplanIndex`), so the plan continues after it; a typed ident or a stale index flies the waypoint
      by facility, and ENT on a blank field cancels the Direct To back onto the plan's nearest leg (3-35, 4-12), in OBS
      mode only pops the page (#496). **An ident the approach in FPL 0 uses more than once** (3-33; the trainer,
      2026-12-10; design of session 19a, section 9.2), counting a SID's, a STAR's and an en route copy of FPL 0 as a
      use (`data/ApproachWaypointUses.ts`: `IAF`, `FAF`, `MAP`, `MAHP`, then `SID`, `STAR` and `En Route` for the first
      copy of each, below), pushes
      `ApproachWaypointUsePage` (`Used as:`, the count and one `Button` per use, over the base `pages/UsedAsPage.tsx`
      that the fly-over question `WaypointTypePage` shares, a page of its own by the maintainer's rule of distinct
      pages per context): for a typed ident through the editor's hook `chooseUse`, after the Duplicate Waypoint page and
      before the approval, whose ENT then flies the chosen copy by its index; for a default from a waypoint page, which
      names no copy, at ENT, flying at once. A fix used once flies the approach's copy without the page; a default that
      names its copy never asks. CLR on the page returns to the Direct To page with a blank field; CRSR, NRST and MSG
      answer nothing and pop it; D->, OBS and ALT act as over the Duplicate Waypoint page (ruling R5 of session 19a).
      Every Direct To flown calls `modeController.deactivateApproach()`, which takes
      APR ACTV back to ARM (5-4 step 5, as the KLN 90B's page; ruling R9 of session 18). In OBS mode (`layObsCourse`,
      the KLN 90B's branches) a Direct To lays the course of the direct path at the waypoint (#370, #426), and ACTIVATE
      keeps the true course through the new waypoint (#154, #425); with the course read from the indicator it is laid as
      read, and a Direct To shows `D>CRS` / `XXX°`, the course to set (4-39, figure 4-123), drawn as the Direct To
      symbol and the arrow before `CRS`. A Direct To flown or a waypoint activated closes every pushed page and shows
      NAV 1. `Nav1Page` (slot NAV 1) has the Direct To symbol, the arrow and the ident during a pilot's Direct To
      (`isPilotDirectTo`; in OBS mode and after OBS back to Leg on the TO side only the arrow and the ident, #495), the
      from ident, the arrow and the to ident on a plan leg, the to ident of an approach waypoint with its suffix (`UGi`;
      the trainer, 2026-12-10), two `CyclicField`s whose texts are functions (the deviation indicator, `Fly` and the CDI
      scale; `To`, `Fr` and the VNAV line: `Vnv Off`, `Vnv Armed`, the countdown `Vnv  9:17` and the advisory altitude
      `Vnv  4500`, from `props.vnav`), DTK and TK and the ETE; the choices live in the volatile memory. The CDI scale
      shows in the unit of SET 8 (`5.0nm`, `1.0nm`, `.30nm`, `9.3km`, `1.9km`, `.56km`), and the inner knob, pushed or
      pulled, steps it through the core's `selectableScales` (`klncore/src/data/navdata/CdiScale.ts`) into
      `memory.nav.xtkScale` (4-40, 4-41), a list the core shortens in ARM and ACTV, where the unit sets the scale and
      no less sensitive one can be chosen, and shows the scale of a ramp by `shownScale`. Line 3 shows only `TK` in OBS
      mode (figure 4-120); the DTK flashes while the
      course read from the indicator is more than 10 degrees off it (5-12; `data/DesiredTrack.ts`, which NAV 4's row 3
      shares). `controls/displays/DeviationIndicator.tsx` draws the indicator in eleven cells from glyphs the font tool
      composes (`deviationText`). The waypoint pages put the active arrow in cell 7 of row 0 (`WaypointPage.arrowCell`)
      while they show the active waypoint. During the waypoint alert the arrow of NAV 1, of the waypoint page or of FPL
      0, or else the ident of the status column, goes dark on the dark tick. `Nav2Page` (slot NAV 2) has
      a `CyclicField` title that switches the Ref format and the lat/lon format (`memory.nav2Format`); its `Ref` is a
      `WaypointEditor` over the nearest VOR, looked up every 10 s while the page shows, and its radial and distance come
      from `data/ReferenceMeasure.ts`, which INT 2 and USR 2 share. ENT with the cursor off and a fix pushes
      `SaveWaypointPage` with the position frozen at the press: the ident (`controls/editors/IdentEditor.tsx`, no
      fill-in) defaults to the lowest free `USR##`, an ident a user waypoint has asks `Overwrite:`, and the save goes
      through the creation the USR pages share (`data/UserWaypointCreation.ts`) and shows USR 1 of the waypoint.
      `Nav3Page` (slot NAV 3) has the zone as its only field (the setting of SET 2), the departure and the flight time
      from `data/FlightTimer.ts` (state `memory.flightTimer`, counted while a valid groundspeed is above 30 kt), and
      the ETA at the destination (`getDestination()`: the last waypoint of FPL 0, or a Direct To target off the
      plan; `eteToDest`). OTH 4 marks
      the active user waypoint with the arrow in cell 19, else shows there the number of the lowest plan that holds
      the waypoint (`findUsageInFlightplans`, `0` for FPL 0), and refuses to delete either with `Active` / `Wpt` or
      `Used` / `In Fpl` (`WaypointListPage.refusal`).
    - **NAV 4** (`Nav4Page`, slot NAV 4; docs/architecture.md, UI 9): no page bar and no page id, the page area
      empty; its map (`controls/map/Nav4Map.tsx`, 112 by 40 pixels over the page area and all 40 dot rows) is
      computed once per calculation tick and at once after an input, and painted when it changed; its text (the range,
      `Menu?`, the menu, the scan field) is on the shifted grid of its map layer, and status row 3 is its field
      (`Nav4Row3Field`). AUTO (`data/Nav4Geometry.ts`, `chooseAutoRange`) covers the active waypoint and the next one
      of FPL 0, but not the leg after the missed approach point while the MAP is active (`autoPoints`), so that it
      stays at 1 NM near and past the MAP. **An approach** (5-13 to 5-25; design of session 19b, section 7; the
      trainer, 2026-12-11): `drawLines` stops at the first leg from the MAP, before and after it is passed; a Direct To
      draws its line and, for a target in FPL 0, the legs from the target up to the MAP; an arc leg is drawn as the arc
      by the core's `drawArc`, solid from the entry to the end fix and dashed from the published start to the entry
      when they differ; the labels are bare idents. The drawing context (`CoordinateMapDrawContext`) is built again
      whenever the projection's range changes, since it takes its resample distance of arcs from the range. While
      `shownArc` (`data/ArcRadial.ts`) names an arc (Leg mode, the active waypoint the arc's end fix or the FPL 0
      waypoint right after it, by the plan or a Direct To to that copy, or the entry within 30 NM of the arc's circle)
      and the map draws (`isMapDrawn`), the map draws `ARC` in its label font (map columns 70 to 81, rows 33 to 37) and
      the page the live radial (`arcRadialText`: from the arc's VOR by its published variation, three digits and the
      degree sign in cells 19 to 22 of the shifted row 3, hidden while the scan field shows), and row 3
      (`Nav4Row3Field.followMode`) is forced to the DTK while `shownArc` names one, the setting with it, CLR and the
      inner knob doing nothing; it stays on the DTK afterwards. **`MOVE?` in the scan field:** CLR on an arc's entry of
      FPL 0 while the inner knob is pulled shows ` MOVE?` with the Ent prompt (or `No` / `Intcpt` at once without a
      track), held as the leg; ENT calls the core's `moveArcEntry` and the field follows the new entry, which it shows
      with its suffix, as every approach waypoint; a second CLR, CRSR, an inner click, the knob pushed in and the leg's
      going end it. The SUA layer, the declutter, the open menu and AUTO's state are `memory.nav4`. In OBS mode the map
      draws the OBS line through the active waypoint, the engine's laid leg extended across the map, and no leg of
      FPL 0; row 3 skips the DTK, and a row 3 on the DTK turns to the groundspeed, the setting with it, when NAV 4 sees
      OBS mode (the trainer, 2026-12-08). **Heading up** (`HDG`, 3-43; IM 2-68) is offered by the menu after `TK` only
      while `indicator.isHeadingAvailable()`: the map turns by the input's heading made true and draws the airplane, as
      in TK up. HDG kept while the heading is lost draws exactly as north up (`drawnOrientation`), the setting kept, the
      menu showing `---°`; the knob steps from it to N clockwise and to TK counter-clockwise (calls of the session).
    - **Flight plan pages.** `FplPage.tsx` has `Fpl0Page` and `NumberedFplPage` (one class per slot,
      `NUMBERED_FPL_PAGES`), which share the list control `controls/FlightplanList.tsx` (rows by
      `controls/FlightplanRow.tsx`, the window by the pure `controls/FlightplanView.ts`, the column's texts by
      `data/flightplan/FplColumn.ts`, the values by the core's `flightplanColumn`); what differs is passed in as
      options, never branched on the plan's index. The header (`FplHeader`: `Use?`, `Use? Inverted?`, `Copy FPL 0?`,
      `Delete FPL?`) and the list are multi-stop fields (`MultiStopField`) that the page's `FplCursorController` walks
      stop by stop. FPL 0 follows the active leg with the cursor off; a view the cursor scrolled stays until the active
      leg or the Direct To changes. The list owns one `WaypointEditor` and draws its entry in the row; a full plan
      pushes `FplMakeRoomPage` or refuses with `Fpl Is` / ` Full `, and a SID or STAR fly-over fix pushes
      `WaypointTypePage` before the waypoint goes in. Every change goes through the core's `Flightplan`, so the engine
      (#551) and the store follow it. The column choices are `memory.fplColumn`, `Dis` at every power-on. In OBS mode
      only the active row has a value, in every choice, and cell 7 has the Direct To arrow beside it and no FROM mark
      (`fpl0CellKind`; the trainer, 2026-12-08); OBS back to Leg turns the cursor off on every FPL page. **An approach
      in FPL 0** (5-7 to 5-9; design of session 18, section 8): the window's items are the waypoints with the header in
      front of the approach's first waypoint and the fence `*NO WPT SEQ` after its missed approach point (`HEADER_APP`,
      `FENCE` of `FlightplanView.ts`, whose functions take the items), and a plan that starts with the header has an
      empty row above it for the label. The numbers run on; an approach row has a blank separator in cell 10 and the
      suffix right after its ident (`approachSuffix`; cell 16 after an ident of five letters). The header is a stop,
      the fence none: the header reads `CHANGE APPR?` with the cursor, a prompt whose ENT calls the list's
      `onChangeProcedure` (FPL 0's shows APT 8 on the loaded approach, `Apt8Page.showForChange`) and whose CLR toggles
      `DELETE APPR?`, whose ENT removes the approach (`removeProcedure`, an edit); the inner knob on it opens an en
      route entry in front of it. On an approach row the inner knob and a key refuse with `Invald` / ` Add ` and CLR
      with `Invald` / ` Del `, but on a DME arc's entry CLR asks `MOVE? ` in cells 11 to 16 of the row while the
      aircraft has a track (`FlightplanRow`'s field `move`, the whole field flashing as a prompt, the Ent prompt), held
      as the leg (`moveLeg`), and gives `No` / `Intcpt` (`NO_INTERCEPT`) at once without one; ENT calls the core's
      `moveArcEntry` (`klncore/src/data/flightplan/ArcEntryMove.ts`: `moved`, the row showing the new entry, or
      `noIntercept`, `No` / `Intcpt` with the entry kept); a second CLR ends it with the cursor kept, an inner click
      silently, an outer click moving on, and so does the leg's going (design of session 19b, section 6.1). With the
      cursor off and the approach's first leg active, the header takes the top row and draws the leg-from mark while the
      from waypoint's row is scrolled away (#239; a call). **A SID and a STAR in FPL 0** (5-32, 5-33; design of
      session 20, section 8; the trainer, 2026-12-11): each procedure has a header item of its type in front of its
      first leg (`HEADER_APP`, `HEADER_SID`, `HEADER_STAR`, `headerItem`, `isHeader`), so FPL 0 may show three, every
      rule of the approach's header holding for each; a SID's or STAR's header shows its name (` TRUDO1-STAR`, the
      core's `displayName` by `procedureDisplayName`), reads `CHANGE SID?` / `CHANGE STAR?` with the cursor, whose ENT
      calls `onChangeProcedure` (FPL 0's shows APT 7 on the screen of the type, `Apt7Page.showForChange`), and toggles
      `DELETE SID?` / `DELETE STAR?` by CLR, whose ENT removes the procedure (`removeProcedure(type)`) with the cursor
      on the row that followed it. Its rows have the separator `.` and bare idents. An entry takes a template from the
      row under the cursor (`LegTemplate`): in front of a SID's or STAR's row a leg of that procedure (its type,
      `procedure` and `parentFacility`), drawn after its header with `.`, its room judged toward the 35 only; anywhere
      else an en route leg with `:`. Nothing goes in front of a DME arc's end fix (`mayAddWaypointBefore`, #511). CLR
      on a SID's or STAR's row asks `Del XXXXX ?`, ENT on an arc's end fix deleting the arc's entry too (`deleteArc`),
      and CLR on the entry of any procedure's arc asks `MOVE? `. The last row of a procedure takes its header with it
      (#592).
    - **ACT pages.** `ActPage` (the one slot of ACT) holds a waypoint page of the active waypoint's type over a state
      of its own (`ActContext`), so that it changes no type's state; the waypoint pages draw the ACT row 0 themselves
      (`WaypointPage.rowZero`, `actValue`) and make their ident fields read-only there (#546). The pushed inner knob
      walks the type's pages and their screens (a one-slot type wraps its screens, `PageTreeController.moveSubpage`),
      the pulled one scans FPL 0, and the page id has the `+` by the shown page's screens (`ACT 1`, `ACT+5`). An
      airport's pages are APT 1 to 6, APT 7 as ACT 7 (`SID` or `STAR` in cells 18 to 21, an element of its own updated
      each tick, ruling R4 of session 20) and, by the approval, APT 8 as ACT 8 (`pagesOf`); the inner page is a
      `FourLinePage`, and CRSR goes to the page shown, for the `D Base` of ACT 7 and ACT 8. ACT row 0 has an approach
      waypoint's suffix after the ident (`ActContext.suffix`; `2 UGi`, the trainer, 2026-12-10), and an intersection
      that exists only inside a procedure, a runway fix or a coded terminal fix, shows `T` where a named one shows `I`
      (`IntPage.actValue`; the trainer, 2026-11-28 and 2026-12-10).
    - **Approaches** (5-1, 5-5 to 5-10; design of session 18; the trainer, 2026-12-10, whose report has every screen
      with its cells). `Apt8Page` (slot APT 8, over `AptPage`; only with `Approval` `Approach`, `Apt8Page.isBuilt`)
      lists the approaches the core's `SidStar` recognizes, those to a runway first, then the circling ones, each part
      alphabetical by the name as shown (`approachListName` of `data/navdata/ApproachTexts.ts`: the type in six cells,
      then the runway or the circling letter). Its list is a `controls/PinnedList.tsx`, one stop per entry over the
      rows of the page area, the last entry pinned on the last row and the others scrolling above it, which the IAF
      list and the preview share. CRSR puts the cursor on the first approach and shows `D Base` / `Expire` while
      `database.isAiracCurrent()` is false. ENT starts the steps (`pages/ApproachSteps.tsx`), pages pushed over APT 8
      or ACT 8 under its page id, which hold the selection, over the abstract `pages/ProcedureStepPage.tsx` that the
      SID's and STAR's steps share: `ApproachIafPage` for an approach of two transitions or
      more, `ApproachPreviewPage` with the converted legs (`props.sidstar.getKLNApproachLegList`, once per ENT, its
      answer dropped when the page it started on no longer shows) and `ADD TO FPL 0?`, and `ApproachReplacePage` when
      FPL 0 holds an approach. **The load** is `data/ApproachLoad.ts`: `planApproachLoad` decides, changing nothing,
      where the approach goes (in front of the last occurrence of its airport by the core's `procedureAirportIndex`,
      else at the end, the airport never added, #536), the adjacent duplicate it deletes, the redundancy and the room by
      the core's `roomSteps` (null: `Fpl Is` / ` Full `); `loadApproach` makes it one batch of FPL 0, finished in a
      `finally`, and posts the messages (`postLoadMessages` of `data/ProcedureLoad.ts`, which the SID's and STAR's load
      shares, with `adjacentDuplicate` and the bus event `procedureLoaded`). A load that needs room pushes
      `ApproachMakeRoomPage` (`Delete n Wpts` / `to Make Room` / `in Flight Plan` / `CONTINUE?`) through
      `loadOrAskRoom`, whose ENT plans again and asks again when the count changed; its rows are those of the abstract
      `ProcedureMakeRoomPage`, which `SidStarMakeRoomPage` shares, and it and the en route `FplMakeRoomPage` share the
      keys of the base `MakeRoomQuestionPage`. A load closes every pushed page and shows FPL 0 with the cursor off
      (`MainPage.showFirstPage('FPL')`), also from ACT 8. `KLN89B_PROCEDURE_NAMES` gives `SidStar` the header's name
      (`approachHeaderName`) and the name of a SID or STAR (`procedureDisplayName`: the name right-aligned in six cells,
      then `-SID` or `-STAR`).
    - **SIDs and STARs** (3-51, 5-29 to 5-34; design of session 20; the trainer, 2026-12-11, whose report
      `docs/kln89-trainer-data/2026-12-11/report-session-20-star.md` has every screen with its cells; the trainer's data
      base has no SID, so a SID's screens follow the STAR's layout, calls of the design). `Apt7Page` (slot APT 7, over
      `AptPage`, on every approval) has one screen per type the airport has, the SID screen first, `APT+7` with both,
      each a `PinnedList` of the procedures the core's `SidStar.isProcedureRecognized` keeps, alphabetical, `No
      SID/STAR` / `In Data Base` / `For This Airport` without one; CRSR and `D Base` / `Expire` as on APT 8. ENT starts
      the steps (`pages/SidStarSteps.tsx`, over `SidStarStepPage` of `pages/SidStarStepPage.ts`, row 0 the selection
      header `TRUDO1-STAR KMKE` by `sidStarSelectionHeader`): a SID's `SidStarRunwayPage` (the core's
      `getRunwayChoices`, `RW01B` for parallels), then `SidStarTransitionPage`; a STAR's the other way round; a step
      with one choice or none skipped; then `SidStarPreviewPage` with the legs of `getKLNProcedureLegList`, once per
      ENT, and `ADD TO FPL 0?`, whose ENT calls `addSidStar` (`pages/SidStarQuestions.tsx`): `SidStarReplacePage` while
      FPL 0 holds a procedure of the type, then `Fpl Is` / ` Full ` if no room can be made (ruling R6), then
      `SidStarAirportPage` while FPL 0 holds neither the airport nor, for a STAR, an approach to it, then
      `SidStarMakeRoomPage` through `loadOrAskRoom`. **The load** is `data/ProcedureLoad.ts`: `planSidStarLoad`
      decides, changing nothing, and `loadSidStar` makes one batch of FPL 0 in a `finally`, removing the old procedure
      of the type with its inserted waypoints first, then posts the approach's messages and publishes
      `procedureLoaded`. A STAR goes in front of the last occurrence of its airport, stepped back over an approach to
      that airport there, else in front of an approach to its airport, which stands for the airport (the trainer, G1;
      the KLN 90B asks and adds it), else with its airport at the end; a SID right after the first occurrence of its
      airport, else with its airport at the start (a call). The adjacent duplicate is the en route waypoint right in
      front of the place that is the procedure's first waypoint, so a SID never has one.
    - **The use page** of a Direct To (`data/ApproachWaypointUses.ts`) lists a SID's and a STAR's copy of an approach
      fix as the uses `SID` and `STAR`, the first of each type, after the approach's and before `En Route` (the
      program's labels; their place a call of the design of session 20, section 9.1).
    - `Set4Page` (slot SET 4) switches the core's `turnAnticipation` with a `KnobSelect` of `ENABLED` and `DISABLED`.
    - `Set7Page` (slot SET 7, 3-70): `SUA ALERT`, a `KnobSelect` of `DISABLED` and `ENABLED` over the core's
      `airspaceAlertEnabled`, and with `ENABLED` `Buffer:` with the plus-minus sign and a `StepField` of five digits
      (`airspaceAlertBuffer`, 0 to 99900 ft by 100, or 0 to 30440 m by 10, stored in feet), both wrapping. The cells
      are measured from figures 3-204 to 3-206.
    - `Set9Page` (slot SET 9, 4-14 to 4-16): `Alert` (a `KnobSelect` of `OFF` and `ON`), and with ON `Warn` (200 to
      900 ft by 100, or 60 to 270 m by 10, stored in feet) and `Volume` (00 to 99), both `StepField`s that wrap; the
      core's settings `altAlertEnabled`, `altAlertWarn` and `altAlertVolume`. Without `Output.AltitudeAlertEnabled` it
      shows `Feature Disabled` and has no field but `Leg`.
    - **The ALT pages** (`pages/AltPage.tsx`, 3-58 to 3-60 and 4-15 to 4-20; design of session 14, sections 7 to 9):
      `Alt1Page` and `Alt2Page` over the base `AltPage`, pushed on the page stack as the Direct To page is, no slot of
      the tree and no page bar, the page id `ALT 1` / `ALT 2` in status row 3, the mode field's stop kept.
      **`MainPage.altPressed`** (over any page of the frame, and over the message page, which it closes first; nothing
      during the start-up pages): on ALT 1 ALT 2 replaces it, on ALT 2 it pops and the page beneath shows as it was,
      a pushed page that NRST drops is dropped first, and otherwise an open entry beneath is closed and ALT 1 is pushed.
      Each opens with the cursor on (ALT 1 on the barometer, ALT 2 on the selected altitude, `openWithCursor`); with
      the cursor off the pushed inner knob swaps them, the outer knob pops the page and acts beneath, CLR and ENT do
      nothing; NRST drops them; MSG keeps them beneath the message page with their cursor on. ALT 1's barometer is the
      core's `Airdata.barometer`, stepped by `stepBaro` (0.01" or 1 mB or hP a click, wrapping at 22.00" and 32.99"),
      read-only when an air data computer sends it (`Input.Airdata.IsInterfaced` with a `BaroSource` other than 0;
      the Self Test page's barometer likewise), so that ALT 1 has `Leg` as its one stop; its MSA and ESA come from
      `AltitudeMinimums`, which computes them in the calculation tick for two ticks after ALT 1's display tick last
      asked, so that ALT 1 shown again after more than 2 s shows dashes until the next calculation. The ESA is the
      KLN 90B's rule of its NAV 3 (#502): to the active waypoint in OBS mode and off the plan, else on along FPL 0 to
      its last leg, or to an approach's missed approach point and no further (design of session 18, section 10). ALT 2's
      six fields are `StepField`s that call `Vnav`, which owns every rule; the cursor moved onto the vertical speed
      while VNAV is inactive starts it in the display tick (`Vnav.startByCursor`, the KLN 90B's NAV 4 pattern).
      `splitCountdown` and `shownAdvisory` there are shared with NAV 1's line 4.
    - **VNAV** (`data/Vnav.ts`; 4-17 to 4-21; design of session 14, section 9): `memory.vnav` (`VnavMemory`) holds the
      state (Inactive, Armed, Active), the selected altitude, which the altitude alert reads too, the waypoint (a leg
      of FPL 0, or null for the active waypoint), the offset, the vertical speed, the slope and the alert's flag, and a
      power-on resets it in place; the groundspeed and the entered indicated altitude are kept settings. The slope is
      set once when the path is laid, from the vertical speed and the entered groundspeed, and the path runs through the
      target point at the selected altitude (the maintainer's option A); the time to the start runs on the GPS
      groundspeed, and a time of 0 or less makes VNAV active. The target distance is the distance along FPL 0 to the
      VNAV waypoint plus the offset, with the KLN 90B's rules for a sequenced waypoint and for one the unit does not
      sequence (#516). A waypoint no longer valid (#338) or the selected altitude reached ends VNAV and resets its
      inputs; a changed input of ALT 2 other than the groundspeed and the vertical speed makes it inactive with the
      inputs kept. The offset's positive end is the next leg's whole NM less 1 (`offsetCap`, from one trainer reading).
      `VnavAlert` posts `Vnv Alert` once per arming when the time to the start first falls to 90 s, unless ALT 2 is
      the page in the page area and no full-screen page covers it (B-6, #418, #517).
    - `Set2Page`'s last field is `Mag Var` (`controls/editors/MagvarEditor.tsx`, 4-47 ORS 02): `Auto`, or the manual
      value right-aligned in two cells with the degree sign and `E` or `W`. CLR toggles Auto and the last manual value
      at once; the first inner click opens a digit entry (the tens, the ones, `E`/`W`), whose value applies only at
      ENT (`KLN89BMagvar.setManualMagvar`). Either way sets `KLN89BMagvarState.setSincePowerOn`, which the power-on's
      reset clears: the two messages of a manual value hold only while it is set, so that a manual value kept over a
      short power-off lights no `M` (the trainer, 2026-12-09; design of session 15, section 16a).
    - **The CAL pages** (4-21 to 4-30; design of session 15): `pages/CalTripPage.tsx` (`Cal1Page`, `Cal2Page` over the
      base `TripPage`), `pages/Cal3Page.tsx`, `pages/CalAirPages.tsx` (`Cal4Page`, `Cal5Page`, `Cal6Page`),
      `pages/Cal7Page.tsx` and `pages/Cal8Page.tsx`, one class per slot, each with the mode field's stop and CRSR on its
      first own field. Their numbers are `StepField`s that act at once, without ENT. CAL 1 and CAL 2 show
      `props.trip`, whose ends are `WaypointEditor`s with the approval and `'creation'`; the editor's option
      `clearClosed` hands CLR on the closed field to the page (`P.Pos` and back), and its `empty` is read each tick
      (`P.Pos` or `_____`); the approval's ENT moves the cursor to the page's next field. CAL 3 shows `props.calTimers`
      with the system zone of SET 2. CAL 4 to 8 compute in their display ticks: CAL 4's display tick writes its pressure
      altitude into `calPrs` and CAL 6's its TAS into `cal7Tas`, which is how the values carry; CAL 6 passes the core's
      `mach2Tas` a recovery factor of 0, the temperature taken as static (figures 4-89, 4-90). A value in another unit
      of SET 8 is stepped as shown and stored in the base unit (the speed helpers and `safeAltitude` of
      `data/UnitFormat.ts`), and every result is computed from the value shown (the trainer's ETE `6:40` in kph for
      `6:41` in knots). CAL 7's wind is the core's `Wind.ts` with the true heading by `props.magvar` at the present
      position; while a heading input arrives its `Hdg:` line is blank and no stop, and the wind takes the input's
      heading, following the input as it comes and goes (4-29, #458). CAL 8's waypoint, date and zone are `memory.cal`,
      the date a `DateEditor` applied at ENT, the zone a `ZoneSelect` over `Cal8Zone`, and the times the core's
      `Sun.ts`, truncated to the minute. The formats they share are `data/CalFormat.ts`.
    - **The SET and OTH pages of session 16** (design of session 16; the trainer, 2026-12-09,
      `docs/kln89-trainer-data/2026-12-09/report-session-16-oth.md`), one class per slot, each with the mode field's
      stop; the class comments have the cells. `Set3Page` (2-5 to 2-8) steps through three screens on one page:
      `Update pub DB?` with the guide's key, ENT to `Approve?`, ENT to `Data Loader` / `Not Ready`, CLR one screen back;
      nothing is erased and navigation goes on. `Set10Page` (3-67, 3-68) shows `props.busMonitor`'s last reading
      (`--.-V` without one) and toggles `busAlertEnabled` between `OFF` and the configured voltage with a `KnobSelect`;
      the delay's row shows only while the alert is on. `Set11Page` (3-9) steps `minBrightness` 0 to 9 without
      wrapping, `4 Default` at the factory step. `Oth6Page` (figure 3-196 of Rev 4) has no field: the host's number from
      `VERSION` (`hostVersion`), the receiver's a constant, the data base's `23-088` and the core's
      `Database.cycleIdent`. **The fuel pages** (`pages/FuelPages.tsx`, `FUEL_PAGES`: `Oth7Page` to `Oth10Page`; 4-41
      to 4-44) show `props.fuelComputer` in its unit, with the arithmetic of `data/FuelPlanning.ts`: the destination is
      NAV 3's (`getDestination()`, its ETE `eteToDest`), a groundspeed counts above the engine's 2 kt of an ETE with a
      fix, and a flow of 0 or less is none. OTH 7 has two screens (`OTH+7` on both); its one field is the fuel on board
      (only with `FOBTransmitted` false, through `enterFob`) on screen 1 and the reserve on screen 2, the setting
      `fuelReserve`, which OTH 8 shares; each steps 0 to 9999 at once and wraps, CLR and ENT doing nothing. OTH 9 and
      OTH 10 list both engines of a twin (`numberOfEngines` 2) and the total alone otherwise; OTH 10 is dashed without
      `FuelUsedTransmitted`. **The air data pages** (`pages/AirdataPages.tsx`, `Airdata1Page` and `Airdata2Page`; 4-45,
      4-46) show `props.airdata` and know their numbers from the configuration (OTH 11 and 12, or 7 and 8). The first
      has the TAS and Mach and, while a heading arrives, the head- or tailwind and the wind by CAL 7's rules, its layout
      following the heading from tick to tick; the second the SAT, the TAT and the pressure and density altitude by CAL
      5's rounding (`resultValue` of `CalAirPages.tsx`). `buildPageTree(props)` builds the OTH slots by the
      configuration (`othSlots`, design 10): OTH 1 to 6, then the fuel pages with a fuel computer, then the air data
      pages with an air data computer, the inner knob wrapping from the last to OTH 1.
    - **OTH 3** (`pages/Oth3Page.tsx`, 5-27, 5-28; design of session 19b, section 8; the trainer, 2026-12-11), in the
      tree whatever the approval, with the mode field's stop; it keeps nothing, so a visit shows its defaults again.
      `RAIM @Dest:` with a `WaypointEditor` over all types with the approval and no creation (an ident nothing has gives
      `INVALID_ENTRY_MESSAGE`, `Invald` / `Ent`), whose option `steadySuffix` keeps the default's suffix lit while the
      ident flashes; `ETA:` with a `TimeEditor` given the option `colon` (` 0:19`, open `00:__`); and the system zone in
      a `ZoneSelect`. The defaults are `getDestination()` with its suffix and now plus `eteToDest`, dashed without one,
      followed while both are defaults and the ETA is more than 2 minutes off (#473's rule), and kept while the ETE is
      gone; an entered destination sets the direct ETA, and an entered ETA earlier than now is the next day's. The page
      starts `props.raimSeries` at its build, at ENT on either field and at each refresh, for the destination at the
      ETA with the approach's alert limit and the altitude aiding of the gate of ACTV, and cancels it when it goes.
      Rows 2 and 3 show `RAIM Info` / `Not Available` without a destination or an ETA, `RAIM Calc` / `In Progress`
      while the series runs, then the first interval of `data/RaimIntervals.ts` (`raimIntervals`: the samples merged
      into intervals of one answer, each with its times in the zone shown); further intervals go two to a screen, the
      page id `OTH+3`, the fields on the first screen only.
- **Settings:** the user settings are saved per aircraft model under `KLN89.<ATC MODEL>.profile_1`: so far the
  power cycles, the barometer setting, the receiver's clock offset, the zone and the offset of LCL, the last position,
  the receiver's almanac and ephemeris records, fast GPS acquisition, the three units of SET 8, the character of SET 5
  (`defaultFirstCharacter`) and the last waypoint of each waypoint page (`lastApt`, `lastVor`, `lastNdb`, `lastInt`,
  `lastUsr`, a V2 ICAO saved by the core's `SavedWaypoint`) and the criteria of SET 6, `nearestAptMinRunwayLength`
  (feet, default 1000) and `nearestAptSurface` (`SURFACE_HRD_SFT`, ANY, by default), the active waypoint
  (`activeWaypoint`, saved from session 8a on) and `turnAnticipation` (true, SET 4), names of the core's type, and
  NAV 4's `nav4Range` (0 for AUTO), `nav4Orientation` (`N`), `nav4Vor`, `nav4Apt` (both off) and `nav4Row3` (the
  groundspeed), SET 9's `altAlertEnabled` (false), `altAlertWarn` (300 ft) and `altAlertVolume` (99), names of the
  core's type, and ALT 2's `vnavGroundspeed` and `vnavFromAltitude` (0 each), which the trainer kept over a relaunch,
  and the inputs of the CAL pages, kept for the same reason: the trip of CAL 1 and CAL 2, `calTripFpl` (false),
  `calTripPlan` (0), `calTripFrom` and `calTripTo` (a V2 ICAO, empty for none) with `calTripFromPPos` and
  `calTripToPPos` (false), and `calTripGs`, `calFuelFlow` and `calReserve` (0); CAL 4's `cal4Ind` (0, feet) and
  `cal4Baro` (29.92 inHg); `calPrs` (0, feet), `calTempNegative` (false), `calTempMagnitude` and `calCas` (0, knots),
  which CAL 5 and CAL 6 share; CAL 7's `cal7Tas` (knots) and `cal7Heading` (magnetic), 0 each; SET 7's
  `airspaceAlertEnabled` (true) and `airspaceAlertBuffer` (500 ft), names of the core's type, SET 10's
  `busAlertEnabled` (false) and SET 11's `minBrightness` (4), the fuel on board the pilot entered with its countdown's
  sample, `fuelOnBoard` (0, in the fuel computer's unit) and `fuelUsedSample` (-1 for none), names of the core's type,
  and the reserve of OTH 7 and OTH 8, `fuelReserve` (0), all kept because the trainer kept them over a relaunch
  (`settings/KLN89BUserSettings.ts`). The remarks of airports
  and user waypoints are settings of their own under the same key prefix (`settings/KLN89BUserRemarkSettings.ts`): the
  slots `rmk0` to `rmk99`, each the waypoint's V2 ICAO followed by three lines, and `remarkFormat`, 2 from the start,
  so the core's conversion of the KLN 90B's old slots never runs here. `REMARK_LINE_LENGTH` there is the only place
  that names the line length. The user waypoints are settings of their own too (`settings/KLN89BUserWaypoints.ts`):
  the slots `usr0` to `usr499`, each empty or `<V2 ICAO>;<latitude>;<longitude>` in degrees with seven decimals, and
  `userWaypointFormat`, 1, for a later change of the format; `MAX_USER_WAYPOINTS` there is the only place that names
  the limit. `settings/UserWaypointPersistor.ts` restores them at the boot (nothing, when one slot does not parse:
  the boot then wipes them) and writes only the slot of a waypoint added, moved or removed; a waypoint keeps its slot.
  The flight plans are settings of their own too (`settings/KLN89BUserFlightplans.ts`): the slots `fpl0` to `fpl25`,
  each empty or the plan's en route waypoints as V2 ICAO strings followed by the trailer of their fly-over flags (the
  core's `FlightplanStore`, the KLN 90B's format), and `flightplanFormat`, 1, for a later change of the format;
  `KLN89B_FLIGHTPLAN_COUNT` there names the number of plans.
  The aircraft configuration is read from the `panel.xml` instrument named `KLN89` through the core's `PanelXmlReader`.
  Its keys so far are `Approval` (`VFR`, `EnRoute`, `Approach`; default `Approach`), `Input.AltimeterInterfaced`
  (default true), `Input.ObsSource` (0, 1, 2; default 1), `Input.ElectricitySimVar` (empty by default: the knob alone),
  `Output.WriteGPSSimVars` (default true) and `Output.AltitudeAlertEnabled` (default false, the real unit's factory
  setting, IM 2-62: whether altitude alerting is installed; the aircraft must ship `kln_short_beep`), the fuel
  computer's `Input.FuelComputer.IsInterfaced`, `Unit`, `Type`, `FOBTransmitted`, `FuelUsedTransmitted` (the KLN 90B's
  keys and defaults) and `FullFuel` (0 to 9999; without it the aircraft's `FUEL TOTAL CAPACITY` in the unit, taken at
  the boot), the air data computer's `Input.Airdata.IsInterfaced` and `BaroSource`, `Input.HeadingInput` (`true` for
  `PLANE HEADING DEGREES GYRO`, or a SimVar's name, as the KLN 90B's #405), and the bus monitor's
  `Input.BusVoltageSimVar` (`ELECTRICAL MAIN BUS VOLTAGE`), `Input.BusVoltageAlert` (0 to 33 V, 10) and
  `Input.BusVoltageAlertDelay` (0 to 99 s, 15; MNT 4, IM 2-64). **Rules of the KLN 89's own** (the KLN 90B ignores
  such keys without a word, #360): a key of the fuel computer without `Input.FuelComputer.IsInterfaced`, and
  `BaroSource` without `Input.Airdata.IsInterfaced`, is reported as a problem; and **the heading needs the air data
  computer**, because the KLN 89 has no ARINC 429 and takes its heading only inside the air data formats C and D of its
  RS-232 input (IM 2-68, A-1 to A-7), so `Input.HeadingInput` without it is a problem and the heading stays off. The
  parser keeps the configured heading as `input.headingConfigured` and seeds `L:KLN90B_HeadingInput`, the runtime
  override, from it; `SimVarSync` sets the live `input.headingInput` that the core's `IndicatorInputs` reads to both
  together, so that `isHeadingAvailable()` alone answers for NAV 4, CAL 7 and the wind, and no page asks for the air
  data computer. `docs/aircraft-interface.md` has every key. The engine's `obsTarget` is 0 and its LEG/OBS
  switch absent for good, without a key: the KLN 89's connector has no course output and no LEG/OBS input (IM 2-7,
  2-8), and OBS is its button (design of session 13, section 2).

## Conventions

These hold beyond the roadmap.

- **DOM changes happen only inside display ticks** (`tick(blink)`, `redraw()`); input handlers only change state, and
  the next tick draws it. The three exceptions: `PageContainer` swaps the full page (`NullPage`, `PowerOnPage`,
  `MainPage`) at once, because a power-off stops the ticks; the two error pages show at once; and the start-up: the
  Power-On page draws its steps from a timer of its own, because its times of 410 ms do not fit the display tick, and
  `MainPage` renders its first overlay, the Self Test page, at once with the frame hidden, so that no frame shows
  before it.
- **State that survives a page change lives in the volatile memory** (`props.memory`, `data/VolatileMemory.ts`), which
  a power-on resets in place. State the unit keeps over a power cycle is a user setting. Engine state that moves to
  the core follows the pattern in docs/architecture.md (Core 6) and `klncore/CLAUDE.md`.
- **A message's `isConditionValid()` is pure and cheap.** The status column calls it for every listed message in every
  display tick, so that the `M` goes off at once after the message page was read (the trainer, 2026-12-06; a ruling of
  session 8b). A condition that computes, searches or changes state there runs at 4 Hz: a lasting message whose
  condition is costly, as the KLN 90B's messages over a `SustainedCondition`, computes it in a calculation tick and
  answers from a flag.
- **Storage:** every key the unit reads or writes starts with `KLN89.`, and the saved formats are its own.
  `test/render/Storage.test.ts` holds that the KLN 90B's data of the same aircraft stays untouched; each session that
  saves something adds its case.
- **Settings:** code in the core reads the settings of the core's type, `CoreUserSettingsTypes`
  (`klncore/src/settings/CoreUserSettings.ts`). `KLN89BUserSettingsTypes` includes it, and `KLN89BUserSettings`
  defines the settings with their defaults. The unit passes its settings to a core class through a variable typed as
  the SDK's `UserSettingManager<KLN89BUserSettingsTypes>`, because a direct assignment of the class fails on
  `tryGetSetting`.
- **Failure hooks:** a core class takes what can fail from the unit; the KLN 89 passes a source in which nothing
  fails (`batteryFailed: () => false`, `NO_RECEIVER_FAILURES` for the receiver) until its failure system comes after
  the first release.
- **The screen:** every piece of text stands in an element with `data-row` and `data-column` of its first cell.
  Nothing covers: two visible elements never share a cell, and whoever shows something else in a cell hides what is
  there. Hiding is by `d-none` only. An element carries at most one font class (`inverted`, `underlined`,
  `underline-only`), and flashing changes classes on the dark tick, never the text. The screen reader of the
  tests throws on a break of these rules.
- **Special glyph characters are written as `\u` escapes** in source and tests. An edit or write tool may turn an escape
  into the character itself (an edit helper in Python does, unless the backslash is doubled, and the Write tool did
  in session 15); do not trust it, and check after an edit with a search for non-ASCII characters. `grep -P` fails
  in Git Bash's locale on this machine and finds nothing, so search with Node: a few lines that walk `src/` and
  `test/` and print every line of a `.ts` or `.tsx` file with a character above U+007F.
- **The cursor's look depends on the kind of field, not on the page** (`controls/FieldLook.ts`, the trainer): a prompt
  (`Button`) goes dark as a whole on the dark tick, its underline too; a data field (an editor, a select, a cyclic
  field) keeps its underline lit while its characters go dark, on a page of the page area as on a full-screen page.
  A prompt in the page area does the same (the trainer, 2026-12-07: `Use?`, `Delete FPL?`, `Del XXXXX ?`,
  `Continue?`).
- **Text and units:** the unit's text is its own: mixed case, its own abbreviations, prompts and number formats. A
  text carried over from the KLN 90B needs its evidence in the KLN 89 guide or the trainer. Every display and editor
  of a value with a unit takes the unit from SET 8 (3-58, ORS 02) from the day it is written, through
  `props.unitFormat` (`data/UnitFormat.ts`), never from a setting read on its own.

## Bugs while the roadmap is open

Much of the KLN 89 is new at any time during its development, so its bugs are not handled as the root file says.
**No GitHub issue is created for a KLN 89 bug while [docs/roadmap.md](docs/roadmap.md) is open:**

- **A bug that is cheap to fix is fixed on the side,** in the session that finds it.
- **Any other real bug is entered in the roadmap,** in "Left for later" under "Known bugs of the KLN 89".
- **A minor correction of a document or a nitpick is not a bug.** Fix it on the side, and do not list it.

These rules hold only for the KLN 89, and only until the roadmap is done. From then on its bugs go to GitHub issues,
as the root file says, and this section is removed. **The rules for the KLN 90B are unchanged:** a bug found in the
KLN 90B, also one in core code that the KLN 90B runs, goes to a GitHub issue and is not fixed on the side.

**Every GitHub issue names its unit** by the label `KLN 89` or `KLN 90B`, or both for core code both units run (the
root file, "Bugs go to GitHub issues"). That holds already now for any issue that concerns the KLN 89, whatever its
kind, so that the issues are in order when the KLN 89's bugs go there.

## The display and its font

Read **[docs/font.md](docs/font.md)** before you touch the screen, a glyph or the stylesheet. In brief:

- The display is a dot matrix: 23 cells by 4 text rows, a cell is 7 dot columns by 9 dot rows, and the page bar lies
  below the text rows. The screen is DOM text in `<pre>` rows, built by the components (`src/Screen.ts` has the
  grid); **a lit dot is an ellipse of its own in the font**, and `KLN89B.scss` makes the dots glow and cast a halo.
- **The display has no backdrop: it draws only what is lit.** The sim takes every pixel of the instrument as emitted
  light, so anything drawn where no dot is lit glows at night, also with the unit off. What the unlit display shows,
  it shows in the light of its lit dots: the halo (a wide shadow in the filter of the lit layer `.glow`, which has the
  panel's size) and the unlit cells (`.cells`, a dark pattern over the dot matrix). A test holds the list of
  everything the display's rules paint, and the whole of the rules of its layers. The sim's cost of drawing the lit
  layer again grows with the width of every shadow in its filter; docs/font.md has the numbers.
- **The brightness dims the lit layer `.glow` only,** by its opacity, never the instrument or the root `.kln89b`, which
  stays opaque black: the pop-out window shows what lies behind a translucent instrument (the maintainer's check in
  the sim, 2026-12-09). `services/BrightnessManager.ts`, a display tickable, reads `AMBIENT LIGHT SENSOR` for the
  photocell (3-9; fictional, inside the bezel, so no port), takes it on a log scale smoothed over 2 s, and runs the
  opacity from SET 11's step minimum at a value of 1 or less to 1 at 2000 or more; the step minimum is
  `0.35 * (1 / 0.35) ^ ((n - 1) / 8)`, so step 1 is the night look of 0.35 and step 9 full brightness. The curve and its
  ends are the maintainer's tuning in the Black Square Turbine Duke (design of session 16, section 8), not the guide's.
  The style is written only when the opacity changed. An aircraft of MSFS 2020 reads a large value there and shows full
  brightness.
- **`font/matrix.glyphs` and `font/map.glyphs` are the only source of the glyphs.** The build writes the font files
  of the cells from the first (`tools/font/`); no font file is committed. The second has no font: NAV 4's map plots
  its pictures.
- **NAV 4's map is a grid of lit pixels, not text** (docs/font.md, "The NAV 4 map"): the core's drawing
  (`klncore/src/map/`) computes it, symbols and labels with a one-dot dark outline, and its canvas in the lit layer is
  painted from it, one copy of the font's dot per lit pixel, only when it changed. No `fillText`. Its text stands on
  four text rows shifted 4 dot rows down (`data-grid="map"`), which the screen reader reads apart.
- **A glyph's picture changes only on evidence, and the evidence is written in its header:** a photo of a real unit
  beats the KLN 89 trainer, which beats the figures of the Pilot's Guide. The guide's figures are not exact.
- After a change of a glyph, run `npm run font:sheet`: it draws `docs/font-glyphs.svg` again, and a test fails until
  it is run.
- One character is one cell. A glyph of two cells has two characters, and special glyphs have named code points
  (docs/font.md lists them).
- **The deviation indicator's cell pictures are composed by the build** (`tools/font/deviation.mts`) from its base
  glyphs, with the bar at every dot offset, in a block of the Private Use Area; they are never drawn by hand, and only
  they invert the cursor's underline under the bar. docs/font.md has the block and its rules.
- The size of a dot in pixels is in three places, `KLN89B.scss`, `src/Screen.ts` and `tools/font/font.mts`, and a
  test holds them together. Keep the dots on whole pixels: a dot that falls between pixels blurs.
- **The look can only be judged in the sim.** Coherent GT draws the dots of the font and the glow (the maintainer's
  check of 2026-12-04), but softer than Chromium: a blur in the filter ran the dots together there, so the glow has
  none. It also draws a canvas at its own pixel size, whatever size the stylesheet gives it. After a change of the
  stylesheet or the dot outline, ask the maintainer for a screenshot of the popped-out panel.

## Temporary: borrowed from the KLN 90B

There is no aircraft with a KLN 89 yet. So that the maintainer can load and operate the unit in an aircraft built
for the KLN 90B, the unit borrows what such an aircraft refers to:

- **The package content.** The community folder is `falcon71-kln89`, but inside it the instrument has the KLN 90B's
  path and file names (`…/NavSystems/GPS/KLN90B/KLN90B.html`, `KLN90B.js`). Only one of the two packages can be in
  the Community folder at a time.
- **The H events.** `src/HEvents.ts` has one constant per control of the KLN 89B, named for the KLN 89B, and each
  holds a KLN 90B event string. The single knob pair and the CRSR button are the KLN 90B's right ones. OBS is on
  `KLN90B_LeftLargeKnob_Left` and NRST on `KLN90B_LeftLargeKnob_Right`. `EVT_KEYBOARD`, the toggle of keyboard
  mode, is the KLN 90B's right one, `KLN90B_RightKeyboard_Toggle`. The two internal scan events of the pulled inner
  knob and the key event of keyboard mode are the unit's own strings (`KLN89_Internal_*`), because no aircraft sends
  them.
- **The names in the sim** (`src/BorrowedIdentity.ts`): the custom element `kln-90b` and the template id `KLN90B`.
  Many aircraft do not load the unit's template file but bring a bridge page of their own (the KLN 90B wiki, "Hot
  Swapping and Package Detection"). It holds the template itself, loads only `KLN90B.js` and expects that script to
  register `kln-90b`.
- **The LVars.** `src/LVars.ts` has one constant per LVar of the unit, and each holds the KLN 90B's name of it
  (`L:KLN90B_*`). An aircraft built for the KLN 90B takes them as the unit's state, so the maintainer had them
  borrowed again on 2026-12-08: the Black Square Duke's startup code sends the power toggle while `L:KLN90B_Power`
  is false, which switches a unit off that has started with the engine running, and its hot swap writes
  `L:KLN90B_Disabled` and `L:KLN90B_WriteGpsSimvars`. That was read in the aircraft's files and is held by tests
  (`test/render/Power.test.ts`); it was not seen in the sim, where the unit did not load that day for another
  reason, a script the sim could not parse (the root CLAUDE.md, Commands). From session 9 until then the LVars were
  named `L:KLN89_*`. `L:KLN90B_HSI_TF_FLAGS` has a value the KLN 90B's lacks, -1 (docs/aircraft-interface.md).
- **For that bridge page:** `Assets/gps_ephemeris.json`, because the bridge page takes this file as the sign that the
  package is installed and shows "package not found" without it. It is the receiver's real ephemeris now, generated by
  the build from `klncore/ephemeris/` (no file of the resources); it keeps its name and its place in the instrument's
  `Assets` folder for the bridge page. The unit also ships the emptied `gps_sbas.json` of the KLN 90B, so that the
  receiver adds no WAAS satellite. The unit's stylesheet is built as `KLN90B.css`, the name the bridge page links
  (`tools/packageFiles.mts` has the borrowed folder and file names of the build).
- **The panel.** The aircraft's panel has the size of the KLN 90B's screen, 860 by 388 pixels. The KLN 89B's display
  has another shape, so it sits in the middle of the panel at 5 by 6 pixels per dot and is not stretched: a
  stretched dot is an oval. The panel size and the dot size are variables of `KLN89B.scss`.

**Not borrowed: the identity `KLN89`** (the maintainer, 2026-12-07; spec of session 9, section 8.1), without the B,
because the unit is usually called the KLN 89 and a true KLN 89 may become an option one day: the instrument name in
the aircraft's `panel.xml` (`INSTRUMENT_NAME` of `src/settings/KLN89BPlaneSettings.ts`), the storage prefix
`KLN89.<ATC MODEL>.profile_1` and the internal events `KLN89_Internal_*`. The LVars had it too, for a day; they are
borrowed again (above). File and class names keep `KLN89B` (`KLN89BCore`, `KLN89B.scss`, `kln89b.ttf`): they are
code, not identity. The GPS SimVars and `K:` events are the sim's own names, written where they are used.
`panel.xml` is a text file the maintainer edits for the aircraft that carries the unit: an aircraft built for the
KLN 90B has an instrument named `KLN90B` there, whose keys the unit does not read.

Once there is a KLN 89 aircraft, the event strings in `HEvents.ts`, the LVar names in `LVars.ts`, the names in
`BorrowedIdentity.ts` and `tools/packageFiles.mts`, the folder and file names in `resources/`, and the panel size and
the dot size change, and nothing else should have to. The ephemeris file does not go: it is the receiver's data, and
the build writes it below `INSTRUMENT_DIR`, so it moves with the folder. So:

- **Code uses the constants of `HEvents.ts`, never an event string.**
- **Code uses the constants of `BorrowedIdentity.ts` and `LVars.ts`, never the names.** Every LVar name lives in
  `LVars.ts`. The unit reads or writes no setting of the KLN 90B.
- **Everything the aircraft does not refer to is the KLN 89's own from the start:** class names, console output, and
  every id the unit will register in the sim (a flight planner id).
- **Its own storage.** The KLN 89 never reads or writes a storage key, a setting or a saved flight plan of the
  KLN 90B. Every key the KLN 89 saves starts with `KLN89.`; the KLN 90B's keys start with the aircraft's ATC model.
  A pilot can swap one unit for the other in the same aircraft model, and the KLN 90B data must survive that.

## No public contract yet

Nothing here is stable until an aircraft uses it: H events, LVars, panel.xml keys and saved data may all still
change. That ends with the first release; from then on the rules of the KLN 90B's public contract apply here too.
