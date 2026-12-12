# KLN 89B

A simulation of the Bendix/King KLN 89B GPS (software ORS 02) for Microsoft Flight Simulator 2024.

**It is in early development and not usable yet.** At the moment it starts as the real unit does: after the power knob,
the dark screen, the animation that uncovers the logo, the Power-On page, then the Self Test, Initialization, VFR (for a
unit approved for VFR only) and Data Base pages, each approved with ENT. A flight that starts with the engine running
skips the start-up. The Initialization page and SET 2 set the date, the time and the time zone, the Initialization page
the position with the nearest airport as its reference, and SET 8 the units; the unit keeps them over a power cycle. The
unit runs a simulated GPS receiver: it searches from the power-on, reaches a fix after a believable time, and its clock
then follows the satellites. OTH 1 shows the receiver's state, GPS altitude and error, OTH 2 the satellites, which the
pilot can deselect, SET 1 takes a position by coordinates or by a waypoint's ident, and SET 12 holds the fictitious
setting of fast GPS acquisition. VOR, NDB and INT 1 and 2 show any VOR, NDB or intersection of the sim's database,
called up by its ident or by scanning, and APT 1 to 6 any airport: its elevation, name, city and position, its airspace,
time zone and approaches, its runways, its frequencies and the pilot's own remarks, which the unit keeps. The pilot
creates user waypoints on USR 0 to 3, by coordinates, by a radial and a distance from a reference or at the present
position, also from an ident no waypoint has, entered on SET 1 or as a reference; gives them remarks; and deletes them
on OTH 4 and the remarks on OTH 5. The unit keeps them. SET 5 sets the first character of an ident entry, and an entered
ident is approved on the waypoint's page or chosen among duplicates. The NRST button shows the nearest airports, VORs,
NDBs, intersections and user waypoints, nine of each within 200 NM, with the nearest airport in two key presses; the
cursor parked on its rank follows the nearest airport, and SET 6 sets the shortest runway and the surface of the nearest
airports. The NRST menu also leads to the nearest special use airspaces, flight service stations and Center frequencies.
The unit navigates: D-> and ENT fly a Direct To to the waypoint shown or to any waypoint typed in, NAV 1 shows the
deviation indicator, the cross track, the desired track and the track, the bearing and the time en route, and the status
column the distance and the waypoint, with the waypoint alert before it. The pilot builds and edits FPL 0 and the 25
stored flight plans on the FPL pages, copies, activates (also inverted) and deletes them, and the unit keeps them; FPL 0
shows the distance, the time, the ETA or the desired track beside its waypoints, and the ACT pages show the active
waypoint and scan through the plan. The unit flies FPL 0: it sequences, anticipates the turns (SET 4 switches that off),
alerts before each turn and tells the new course, and a Direct To to a waypoint of the plan continues the plan after it.
On a unit approved for approaches APT 8 lists an airport's non-precision approaches: the pilot picks one and its initial
approach fix, and the unit loads it into FPL 0, where it can be changed and deleted, with its fixes marked as the real
unit marks them. The unit flies the approach: it arms within 30 NM of the airport and activates before the final
approach fix with the CDI scale narrowing, does not sequence past the missed approach point, and offers the missed
approach at the next D->; the aircraft's GPS APR switch arms, disarms and cancels it, the approach annunciators and the
FCS LOC ENG output follow the mode, the unit reminds the pilot of what the approach needs and tells of lost integrity,
an approach waypoint uses the approach's own magnetic variation, and a Direct To to a fix the approach uses more than
once asks which use is meant. On a DME arc the pilot can move the arc's intercept onto the present track from FPL 0
or NAV 4, NAV 4 draws the approach with its arc and shows the arc's radial while it is flown, and OTH 3 predicts RAIM
at the destination for its ETA. APT 7 lists an airport's SIDs and STARs: the pilot picks one with its runway and
transition, and the unit loads it into FPL 0, asking to add the airport where the plan lacks it, and the pilot can
change it, add waypoints to it and delete them. ALT shows ALT 1, with the barometer setting and the minimum safe altitudes, and ALT 2,
which plans a descent or a climb (VNAV) by vertical speed and groundspeed to a waypoint of FPL 0 with an offset, counts
down to its start, warns
about 90 s before it and gives the advisory altitude, also on NAV 1. With altitude alerting enabled in the aircraft's
`panel.xml` (it needs the aircraft's `kln_short_beep` sound), SET 9 switches the alert, and the unit sounds its tones
around the selected altitude and lights the alert lamp output. The calculator pages CAL 1 to 8 plan a trip between two
waypoints, from the present position or along a flight plan, with its time and the fuel it needs, set an alarm, count
the time since the power-on, and work out the pressure and density altitude, the true airspeed, the wind and the sunrise
and sunset at a waypoint. SET 3 runs the data base update as far as a unit without a data loader gets, SET 10 watches
the aircraft's bus voltage, SET 11 sets the minimum brightness of a display that follows the light in the cockpit, and
OTH 6 shows the numbers of the software. With a fuel computer configured in the aircraft's `panel.xml`, the fuel pages
show the fuel on board, the fuel required to the destination, the reserve, the endurance, the range, the flows and the
fuel used, and the start-up asks for the fuel on board when the computer does not send it; with an air data computer the
air data pages show the TAS, Mach, the temperatures and the pressure and density altitude, and its heading input gives
the wind, NAV 4's heading up and CAL 7's heading. The unit writes the sim's GPS SimVars, so an autopilot in GPS mode
follows the Direct To and the plan, and the outputs of the real unit: the TO/FROM flag, the RMI bearing, the WPT, MSG,
approach and altitude alert annunciators, FCS LOC ENG and the self test's values. It follows the aircraft's power, can
be hot-swapped, and takes runtime overrides; [docs/aircraft-interface.md](docs/aircraft-interface.md) lists its H
events, LVars, SimVars and `panel.xml` keys for aircraft developers. As the KLN 90B does, it mirrors FPL 0 into the
sim's flight planner (under the id `kln89`) for the aircraft's moving map, loads a route sent from the EFB into FPL 0
with its SID, STAR and approach, and answers the EFB's request for its route. In keyboard mode the PC keyboard types
into the unit, as on the KLN 90B. Unlike the real unit, it has no search by name. After the start-up it shows the frame
of its screen: the status column, the page bar and the page id. The knobs walk through the page types and their pages.
[docs/architecture.md](docs/architecture.md) describes the code, [docs/font.md](docs/font.md) the display and its font,
and [docs/roadmap.md](docs/roadmap.md) is the plan from here to the first release.

## Building and testing

From the repository root, after `npm install`:

```bash
npm run build -w kln89       # → build/falcon71-kln89, or <communityDir>/falcon71-kln89
npm test -w kln89
npm run typecheck -w kln89
```

## Trying it in the sim

There is no aircraft with a KLN 89 yet, so the unit borrows the file names and the events of the KLN 90B and loads
in any aircraft that has the [KLN 90B](../kln90b/README.md). Its LVars have the KLN 90B's names too (`L:KLN90B_*`), so such an aircraft sees
its power, animates its knobs, lights its annunciators and can take it out for hot swapping. Its `panel.xml`
instrument name is its own: the unit takes its `panel.xml` keys only from an instrument named `KLN89`
([docs/aircraft-interface.md](docs/aircraft-interface.md)):

1. Remove `falcon71-kln90b` from your Community folder. The two units cannot be installed together for now.
2. Build with `communityDir` set to your Community folder.
3. Load an aircraft with the KLN 90B. The KLN 89B's display is wider and lower than the KLN 90B's screen, so it
   shows in the middle of that screen with black above and below.

The OBS button is on the KLN 90B's left outer knob turned left, and the NRST button on the same knob turned right.
The KLN 90B's right knobs and right cursor button are the KLN 89B's knobs and CRSR button.
[HEvents.ts](src/HEvents.ts) has the full list.

Code shared with the KLN 90B is in [klncore](../klncore/README.md).
