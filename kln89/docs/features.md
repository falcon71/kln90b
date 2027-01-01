# What the KLN 89 does

What is built, feature by feature, as one dense pass: the behavior of every page and function, with the guide's pages.
It was the section "What this is" of `CLAUDE.md` until session 22 (2026-12-12), which moved it here so that it is
read on demand. Keep it up to date when a behavior changes. [architecture-brief.md](architecture-brief.md) says how
the same things are wired, and [decisions.md](decisions.md) why the unit departs from a source where it does.

A simulation of the Bendix/King **KLN 89B with ORS 02** for Microsoft Flight Simulator 2024, in development.
The unit starts as the real one does: a power-on by the knob runs the dark screen, the animation that uncovers the
logo, the Power-On page, and then the Self Test, Initialization, VFR and Data Base pages, each closed with ENT, and with
a fuel computer that does not send the fuel on board the Fuel on Board page (3-7), before the frame of its screen shows;
a flight that starts with the engine running shows the Power-On page, without the animation, until the boot is done, and
then the frame (after a hung boot the Self Test page). The boot waits for the last active waypoint and the flight plans,
with the engine running also for the saved last waypoint of each waypoint page, and the Power-On page covers the wait; a
boot whose restore hangs fails the self test and goes on with empty plans, their stored slots kept. The first page of
the frame is APT 5 of the airport that was active at the power-off, or of the approach's airport when a waypoint of the
approach was, if that airport has comm frequencies, else NAV 1 (#641). The frame has the status
column, the page bar and the page id. The knobs walk the page types and their pages. NAV 1 (the navigation
to the active waypoint, with the deviation indicator, which moves on between the calculations, #643), NAV 2 (the present position from a reference or as coordinates,
and the Save page that stores it as a user waypoint), NAV 3 (the time, the departure, the ETA at the destination
of FPL 0 and the flight time), NAV 4 (the moving map: FPL 0's route and waypoints with their labels, the aircraft,
north, desired track, track or, with a heading input, heading up (the aircraft then stands low on the map, but in OBS mode in the middle), the range with AUTO, the menu with the nearest VORs,
airports and special use airspaces, the declutter, its status row 3 of groundspeed, ETE, cross-track or DTK, and the
scan through FPL 0 that sets the Direct To default; an approach below), OTH 1 (receiver state, GPS altitude, position
error), OTH 2 (the satellites, with the pilot's deselection), OTH 3 (the RAIM prediction, below), SET 1 (the
position by coordinates or by a waypoint's ident), SET 2 (date, time, zone, the magnetic variation), SET 3 (the data
base update, as far as `Data Loader Not Ready`), SET 5 (the first character of an ident entry), SET 7 (the airspace
alert and its vertical buffer), SET 8 (units), SET 10
(the bus voltage monitor), SET 11 (the display's minimum brightness), SET 12 (the page of fictitious settings, with
fast GPS acquisition, on by default), APT 1
to 6 (the airport, its runways, frequencies and remarks), APT 7 (its SIDs and STARs, below), APT 8 (its approaches,
below), VOR, NDB and INT 1 and 2, USR 0
to 3 (the user waypoints: their creation, position, reference and remarks), OTH 4 (the user waypoints, with deletion,
the arrow of the active one, the number of a plan that holds one and the refusal to delete either), OTH 5 (the waypoints
with remarks, with deletion), OTH 6 (the software status), the fuel pages (OTH 7 to 10, with a fuel computer) and the
air data pages (the two after them, with an air data computer), SET 4 (turn anticipation), SET 6 (the criteria of the
nearest airports), SET 9 (the altitude alert), CAL 1 to 8 (the calculator, below), the FPL pages, the ACT pages (which,
after NRST, D-> or ALT, show ACT 1 of the active waypoint again, #719) and the
NRST menu with every choice are built: the nearest airports, VORs, NDBs, intersections and user waypoints, SUA 1 and SUA
2 (the five nearest special use
airspaces), the FSS page (the two nearest points of contact with a flight service station) and the CTR page (the
Center's frequencies at the present position); every page of the page tree is built, the last placeholder having gone
with APT 7 in session 20. A waypoint is called up by its ident, with the fill-in of the first matching ident, or
by scanning with the pulled inner knob, with the cursor on a later cell within the cells before it (those of the last
match for an ident without one). A typed ident without a match gives way to the last waypoint matched, with its rank, when the page is left
or another page is put over it (MSG, NRST, D->, ALT); on a USR page with a user waypoint stored MSG leaves the ident and
a creation begun there, and with none stored the ident becomes `0` (or a temporary waypoint of an EFB route shown last comes back)
and a form begun stays. An ident entered in an untyped
field (SET 1, `WPT:` of the Initialization page, `Ref` of INT 2 and USR 2) is approved on the waypoint's page, and
several waypoints of one ident are told apart on the Duplicate Waypoint page. A user waypoint is created on USR 0 by
coordinates, by a radial and a distance from a
reference, or at the present position, and also from an ident no waypoint has, entered in SET 1 or a `Ref` field,
through a creation page pushed over the field; a key that covers that page (MSG, NRST, D->, ALT) ends the entry of the field,
and the page is a USR page as any other from then on. NRST pushes the menu over any page of the frame (the page beneath keeps
its cursor on its field, as under MSG, an open entry closed), and ENT on a waypoint type shows page 1 of the type at
rank 1 of its nearest list, the nine nearest within 200 NM, searched about every 16 s; each list lies in front of its type's scan list, a waypoint reached through it shows its rank on every
page of the type, APT 1, APT 2, VOR 1 and NDB 1 have their nearest layouts, and the cursor parked on the rank of APT 1
or APT 2 follows the nearest airport. ENT on `SUA?`, `FSS?` or `CTR?` pushes that page in the menu's place: SUA 1
shows an area's name, type, rank, limits and the bearing line to its nearest border point or whether the aircraft is
inside, above or below it, from the five nearest areas within 200 NM, kept in the background. A Class B, Class C, TMA or
CTA is listed at once, and its sectors beyond the searched circle come in over the next seconds, for a large
TMA or CTA over a minute or more: SUA 1's ceiling follows them, and the outline on NAV 4 grows until it is the whole area's
(#699). The FSS page takes its
contacts from the nearest airports, and the CTR page shows the Center, searched in the background every 16 s. A choice
with nothing to show answers `No` / `Nrst`. NRST on the Direct To page also drops the menu, a SUA, FSS or CTR page, the
Save page or an ALT page it was opened over, and shows one new menu (#718). A SUA, FSS or CTR page whose entry leaves its list closes by itself. In
keyboard mode
the PC keyboard types into every field. The unit runs the GPS receiver of the core: after an acquisition time it has
a fix, its clock follows the satellites, and SET 2 and the Initialization page lock the date and the time while it has
one. Bearings are magnetic by the unit's own model, or by the pilot's variation of SET 2.
The unit navigates: D-> pushes the Direct To page over any page of the frame, with the waypoint the page shows, else
the active waypoint, as its default; ENT flies a Direct To from the present position by the KLN 90B's navigation
engine, which is in the core, cancels it from a blank field, or recenters it. NAV 1 shows after it, or NAV 4 again when D->
was pressed there (#728). NAV 1's CDI scale is a choice of 5.0,
1.0 and 0.3 NM in the unit of SET 8, and shows the scale in use while the unit changes it. The status column shows the distance to
the active waypoint and its ident, or the groundspeed on a page that shows the active waypoint (NAV 1, and a waypoint
page of it, which marks it with the active arrow); before the waypoint the ident or the arrow flashes as the waypoint
alert. The unit writes the sim's GPS SimVars, by which an autopilot can fly the Direct To. A Direct To survives a
power-off shorter than 5 minutes.
**The flight plans:** FPL 0, the plan the unit flies, and FPL 1 to FPL 25, each of 20 waypoints, on the FPL pages. A
plan is built and edited by the knobs and by keyboard: a waypoint appended at the blank end position or inserted in
front of a row with the fill-in, its approval, the Duplicate Waypoint page or the creation of a user waypoint, deleted
by CLR and its question; a full plan asks to delete its first en route waypoint, never one of a SID, STAR or approach, or
refuses with `Fpl Is Full`; a fix a SID or STAR flies over
asks how it is flown (the waypoint type page). A numbered plan is copied from FPL 0, activated into FPL 0 (`Use?`),
also inverted, or deleted; FPL 0 is deleted by `Delete FPL?`. The column beside the waypoints shows the distance, the
ETE, the ETA or the DTK on FPL 0, live, and the distance or the DTK on a numbered plan; FPL 0 marks the active leg
and follows it. The ACT pages show the pages of the active waypoint's type and scan through FPL 0. **The unit flies
FPL 0:** it activates the nearest leg after an edit, sequences, anticipates the turns unless SET 4 disables it,
raises the waypoint alert before each turn (it pauses for a second where a new leg begins, #623) and the course message at a turn, and NAV 1 shows the active leg from
waypoint to waypoint. A Direct To to a waypoint of the plan flies the copy the page shows and continues the plan
after it, and its cancel returns to the plan. While that waypoint is the only one of FPL 0, the FPL 0 page does not mark it
(#633).
**Approaches** (5-1, 5-5 to 5-10): on a unit approved for approaches APT 8 lists an airport's non-precision approaches
and ACT 8 those of an airport the ACT pages show; CRSR there shows `D Base` / `Expire` with an expired data base. ENT on an approach runs the steps of its selection, the IAF list and the preview
with `ADD TO FPL 0?`, then the question that replaces the approach FPL 0 holds and the one that deletes its first en
route waypoints to make room, and loads the approach into FPL 0 in front of the last occurrence of its airport, without adding
the airport, deleting an en route waypoint right before it that is its first waypoint (`XXXXX Deleted` / `From FPL 0`)
and telling of any other duplicate (`Redundant WPTs In FPL`). FPL 0 shows the approach under a header, whose
`CHANGE APPR?` opens APT 8 on it and whose `DELETE APPR?` deletes it, its waypoints numbered on with a blank separator,
their suffixes `i`, `f`, `m` and `h`, and the fence `*NO WPT SEQ` after the missed approach point; nothing is added in
it or deleted from it (`Invald` / `Add`, `Invald` / `Del`), but CLR on the start of a DME arc that begins the
approach asks `MOVE?` while the aircraft is faster than 30 kt, and ENT moves the intercept onto the present track by the
core's `moveArcEntry` (5-22 to 5-27), or gives `No` / `Intcpt` when the track meets no arc, as CLR does at once at 30 kt
or below; NAV 4's scan field asks the same. Such an arc starts at the intercept of the present radial, or, when the
approach is loaded outside the arc's radials, at its published start fix; an arc behind another waypoint starts at its
published start fix, or at a computed waypoint when that other waypoint is off the arc's circle, and its start cannot be
moved (#603; the trainer, 2026-12-15). The intercept is the one of the ENT that loads the procedure, a STAR too; the preview
keeps the one it was opened with (#666; the trainer, 2027-01-01). The status column, NAV 1 and the ACT pages
show the active waypoint's suffix while its leg is in FPL 0, and a Direct To kept off the plan after its approach went
shows the bare ident. **The approach is flown** (5-2 to 5-4, 5-10 to 5-21, 5-27 to 5-29) by the core's approach modes:
an approach in FPL 0 arms within 30 NM of its airport and activates 2 NM before the FAF, with the scale changes of the
trainer: a ramp of 30 s into and out of ARM, and in ACTV a scale that follows the distance to the FAF. The
unit does not sequence past the missed approach point. The external GPS APR switch arms the approach of FPL 0 at any
distance, disarms it in ARM and returns ACTV to ARM, and shows `No Apr` / `In Fpl` without an approach; D->, OBS and the
approach's deletion cancel the modes as the guide says. The aircraft sees ARM and ACTV on the approach lamps and the
0.3 NM scale, chosen by ACTV or by the pilot, on the FCS LOC ENG output. The unit lists the approach's reminders and the messages of its integrity
(below), judges OTH 1's `DEGRD` by the alert limit of the mode, and NAV 1's CDI scale follows the mode, which allows no
less sensitive scale in ARM and ACTV (4-41); the knob can set a more sensitive one during a change, and goes back to the
change (#660). While an approach's waypoint is active the navigation takes the
approach's own variation (below). **NAV 4 draws the approach** as the trainer does (5-13 to 5-25): the arc solid from
its entry to its end fix and, where the entry is not the published start, dashed back to that, no line from the missed
approach point on, a Direct To's line and the target's legs up to the MAP, the labels with bare idents; AUTO comes down
to 1 NM, chooses no more than 30 NM in the approach modes, and leaves the leg after the MAP out while the MAP is active; and while the arc is flown, from the entry within
30 NM of the arc to its end fix and the leg after it, `ARC` and the aircraft's live radial from the arc's VOR show in
the map's lower right corner, where the pulled scan field takes their place, and row 3 is forced to the DTK. The turns onto and off an arc start at a fixed place whatever the ground speed, as in the real unit, while
the aircraft can fly their circle with 25 degrees of bank (#605); an autopilot in NAV mode cuts inside them at low speed
(5-26). An arc with more than 180 degrees still to fly is dropped at once for the leg after it, as the real unit cannot
fly one (#590). **OTH 3** (5-27, 5-28) predicts RAIM at the destination, by default NAV 3's with its ETA (the MAP
of an approach, with its suffix), or at an entered waypoint and ETA in the system zone: `RAIM Calc` / `In Progress`
while the core's prediction series runs, one prediction per calculation tick, then the intervals of `Available` and `Not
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
type FPL 0 holds, the question that adds the airport and the one that deletes FPL 0's first en route waypoints to
make room, the airport among them, which is then added again. The load puts a STAR in front of the last occurrence of its airport, in front of an approach to that airport
standing there, or, when FPL 0 lacks the airport but holds an approach to it, in front of the approach, which then
stands for the airport (the trainer: no question, no airport added; the KLN 90B differs here); a SID right after the
first occurrence of its airport; otherwise, after the airport question, a STAR and its airport at the end and the
airport and a SID at the start. It deletes an en route waypoint right in front of that place that is the procedure's
first waypoint and tells of any other duplicate, with the approach's messages. FPL 0 shows each procedure under a
header of its own, up to three, a SID's and a STAR's ` TRUDO1-STAR`, its rows numbered on with the separator `.` and
bare idents; `CHANGE SID?` / `CHANGE STAR?` opens APT 7 on it, `DELETE SID?` / `DELETE STAR?` deletes it with the
waypoints inserted into it. A waypoint inserted in front of a SID's or STAR's row becomes a leg of that procedure,
counting toward the 35 only; one in front of a header or of the row after a procedure's last row is en route. CLR
deletes a SID's or STAR's waypoint as an en route one, and the last row takes its header with it (as on the
KLN 90B; the trainer's program, 2026-12-27, #592); on a DME arc CLR deletes nothing: the start of an arc that begins a STAR
asks `MOVE?` as on an approach, every other start fix, a SID's too, and every end fix answers `Invald` / `Del`, and the
rows of the two fixes have a blank in place of the `.` (#603; the trainer, 2026-12-15). The procedures
are flown as plan legs, a fly-over fix without turn anticipation, and a power-off of more than 5 minutes drops them
with the approach.
**Leg and OBS mode:** OBS switches between the two modes, on both sides of a waypoint, by the engine's rules (4-35 to
4-39). The mode field in status row 2 shows `Leg` or the OBS course and, while the unit cannot read the course from the
indicator, is a cursor stop in front of the own fields of nearly every page (not of the Direct To page, the Duplicate Waypoint page, the approval and the questions of a full plan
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
and a third ALT returns to the page before as it was. On a Direct To page over an ALT page it starts at ALT 1 again
(#718). ALT 1 sets the barometer in the unit of SET 8 and shows the MSA of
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
of a SimVar the aircraft names, 0 V while the unit's circuit is off, and, while its alert is on, raises `Low Bus Voltage` below
the configured voltage for longer than the configured delay; SET 11 sets the display's minimum brightness, which follows the sim's
`AMBIENT LIGHT SENSOR` as the real display follows its photocell (3-9); OTH 6 shows the numbers of the software, the
unit's version and the navdata's AIRAC cycle among them.
**In an aircraft with an emergency battery** (an aftermarket part and uncommon, IM 2-63; #711) the unit goes on without an
interruption when its circuit is lost or the bus falls below the configured voltage, and lists `Using Emergency Battery`. With the bus at
3.0 V or less it asks `Turning Power Off` / `in 30 Seconds` / `Press Any Button to` / `Remain On`, so also after every shutdown of the avionics;
without an answer it switches itself off to save the battery, and starts again when the bus is back or the knob is turned off and
on. SET 10 shows the configured voltage on a second screen.
The unit drives the outputs to the aircraft that the real one has, each through the port of its interface: the
deviation, the flag and the TO/FROM output, which is the triangle of NAV 1 (FROM only behind a waypoint without a next leg and in OBS mode, #705), the RMI bearing, the WPT and MSG annunciators,
the approach annunciators ARM and ACTV, FCS LOC ENG, the altitude alert annunciator and the volume of its tones, and the
fixed values of the self test while the Self Test page shows. It follows the aircraft's power with the
ride-through, can be taken out for hot swapping, and takes the runtime overrides of its course source and of the GPS
SimVars. [docs/aircraft-interface.md](aircraft-interface.md) lists every H event, LVar, SimVar and `panel.xml`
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

For the wiring that takes several files to see, read **[docs/architecture.md](architecture.md)**.

**[docs/roadmap.md](roadmap.md) is the plan from here to the first release:** the sessions, their order, what
each one builds, and what the first release holds. Read the block of your session before you start, and bring the
roadmap up to date when you close. It is a living document until its last session, the final review, is done; then
it is filed as a dated plan and no longer updated. What must be known beyond that belongs in this file or in a
document of `docs/`, not only in the roadmap.
