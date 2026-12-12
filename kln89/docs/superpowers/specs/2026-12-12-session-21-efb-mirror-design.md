# Session 21: the flight plan mirror and the EFB route: design

Date: 2026-12-12. Branch: `kln89-session-21`. Roadmap block 21 ([docs/roadmap.md](../../roadmap.md)).

## 1. Intent

The KLN 89 gets the two sim features the KLN 90B has beyond its guide (CLAUDE.md, "From the KLN 90B, beyond the
guide"):

- **The mirror:** FPL 0 is copied into a flight planner of the SDK under the KLN 89's own id, so that an aircraft's
  moving map or other avionics can read the route the unit flies.
- **The EFB route sync, both ways:** a route the EFB sends loads into FPL 0 with its SID, STAR and approach where the
  unit can take them, and the EFB's route request is answered from FPL 0.

The why: an aircraft built for the KLN 90B should be able to switch to the KLN 89 and keep its moving map and its EFB
working, with reader code that differs only in the planner's id.

## 2. Goals, non-goals, anti-goals

**Goals**

- The mirror under the id `kln89`, in the KLN 90B's layout (plan 0 and plan 1 for a Direct To), with the content the
  KLN 89's RS-232 flight plan output carries (section 5).
- The import of an EFB route into FPL 0 by the KLN 90B's rules at the KLN 89's sizes (section 6).
- The answer to the EFB's route request from FPL 0, as on the KLN 90B (section 7).
- Temporary waypoints for the lat/lon and point-bearing-distance legs of a route, as on the KLN 90B (section 8).
- The shared code moved to the core, so that a later fix lands in one place (section 4).

**Non-goals**

- **No change of the KLN 90B's behavior.** Its cuts and moves change no behavior, and its tests pass unchanged but for
  their imports. In particular its mirror keeps sending the whole of FPL 0 without a limit of 32 (the maintainer,
  2026-12-12: the relaxed number of procedure waypoints may itself be revisited, so the KLN 90B is not changed now).
- No limit or window of the KLN 90B's install manual (A-8, A-9) is built for the KLN 90B.
- No storage of temporary waypoints over a sim restart (section 8).

**Anti-goals** (a failure even if it works)

- Any change to the KLN 90B's public contract: the planner `kln90b`, its layout, the EFB route sync.
- A temporary waypoint in the pilot's list of user waypoints (OTH 4) or in the user waypoint store.
- A procedure in FPL 0 that APT 7 or APT 8 of this installation would not have let the pilot load.
- A core class with a branch per unit, or a unit's text in the core.

## 3. The maintainer's decisions (brainstorming of 2026-12-12)

- **The mirror:** the KLN 90B's layout with the KLN 89's content (option A of three). Plan 0 holds the 25-waypoint
  window of A-13, plan 1 holds the Direct To and becomes the active plan, and both are empty in OBS mode. The
  alternatives were A-13 as one list in plan 0 (a contract of its own) and the KLN 90B's mirror unchanged under the
  new id (not what the KLN 89 sends).
- **Lat/lon and point-bearing-distance legs:** temporary waypoints as on the KLN 90B (option A of three). A departure
  from the real unit, whose guide knows only user waypoints, taken because pilots use many lat/lon waypoints with
  external flight planners and cleaning them up by hand after every import would make that impractical. The
  alternatives were real user waypoints (stored, on OTH 4, piling up with each import) and dropping such legs.
- **The assumptions of the brainstorming, confirmed:** the fit is the KLN 90B's at the KLN 89's sizes; the gates are
  the KLN 90B's (section 9); during a Direct To plan 0 keeps the window around the target's leg; an import shows FPL
  0 with every pushed page closed, and does nothing to the pages during the start-up; the texts are the KLN 89's.
- **A temporary waypoint is changed as a user waypoint** on the USR pages, as on the KLN 90B (option A of two; the
  alternative was read-only, which needs a refusal neither the guide nor the trainer's program has). Section 8.
- **How it is built:** approach A of section 4, the shared code moved to the core with each unit's difference passed
  in.

## 4. Approaches

1. **Chosen: everything both units do alike moves to the core,** each unit's difference passed in as an option, a
   function or a strategy: the fit with the sizes, the resolver with its ident generator and a callback for a full
   store, the import with its gate, its page and its messages, the route answer with its gate, the deletion of unused
   temporary waypoints, and the writer of the planner with the unit's id, gates and selection of what is sent. The
   KLN 90B passes its current behavior; the KLN 89 passes its own. Several cuts in the released unit that change no
   behavior, held by its tests; one place for later fixes.
2. *Only the engine parts move* (the fit, the resolver, the ident generator, the deletion), and the import, the answer
   and the mirror are copied into the KLN 89. Fewer cuts, but about 350 lines of wiring twice, and a fix of the import
   made twice.
3. *Copy all five files.* The KLN 90B untouched, about 1000 lines twice, the resolver's 440 among them; the roadmap
   expects the import and the resolver to move in this session.

Approach 1 follows the root CLAUDE.md: what is the same or nearly the same goes to the core, and a difference is a
strategy or option the unit passes, never a branch on the unit.

## 5. The mirror

### 5.1 The source: the KLN 89's RS-232 flight plan output

The KLN 89 install manual (006-10522-0003 Rev 3, A-11 to A-13) describes the flight plan item of the general RS-232
output and its special handling. In our words:

- **Leg mode:** at most 25 waypoints. With more, waypoints at the front are left out, unless that would leave out a
  waypoint of the active leg; then the active leg's first waypoint and the 24 after it are sent, and the end is left
  out. Nothing is sent beyond a fence while the active waypoint is before it. With a DME arc in FPL 0 only the
  straight stretch around the active waypoint is sent: from the end point of the arc before the active waypoint (or
  the start of FPL 0), to the beginning of the next arc, the end of FPL 0 or the MAP fence, whichever comes first.
- **Direct To, and the transition from OBS back to Leg:** the from point with a blank ident, the Direct To waypoint,
  and, when that waypoint is in FPL 0, the waypoints after it; numbered from 1.
- **OBS mode:** no flight plan data.

The KLN 90B's install manual (006-10521-0005 Rev 5, A-8, A-9) has the same fence and arc rules, up to 32 waypoints
without a word on which, the whole plan every 2 s, and nothing on a Direct To or OBS mode. The KLN 90B's mirror
follows its fence and arc rules, keeps the whole of FPL 0 in plan 0 and puts the from point and the target in plan 1.

### 5.2 The planner `kln89`

The same SDK objects as the KLN 90B's (`WTFlightplanSync`): `FlightPlanner.getPlanner("kln89", bus, {calculator})`
with a `FlightPathCalculator` of the KLN 90B's options under the id `kln89`, `initSyncRole: 'primary'`. The id is the
unit's own from the start (CLAUDE.md, "Temporary": every id the unit registers in the sim is its own) and is not
borrowed.

- **Plan 0, Leg mode** (no Direct To, not OBS): the window of 5.1, built from FPL 0 by the cut of fences and arcs that
  the KLN 90B's mirror makes (a leg holding `arcData` is an arc's entry; the arc's end fix is the leg after it), then
  limited to 25 by the window rule. Its lateral leg is the active waypoint's index within the window, and its Direct
  To data -1.
- **During a Direct To** (`isDctNavigation()`, outside OBS mode; the engine flies the transition from OBS back to Leg
  as a Direct To as well): plan 0 keeps the Leg-mode window around the target's leg when the target is in FPL 0, and
  holds nothing otherwise (a call of the design: the real unit sends only the Direct To list, and plan 0 stays what a
  reader of the KLN 90B's layout expects of it). Plan 0's Direct To data is the target's index within the window while
  the target is in it, as the KLN 90B's plan 0 carries it (`setDirectToData`), and -1 otherwise. Plan 1 holds an IF at the from point without an ident, a DF to the
  target and, when the target is a leg of FPL 0, the legs after it in FPL 0 up to the next fence or arc entry and up to
  25 in all, cut at the end (a call: the manual's rule 2 states neither limit, and the fence and arc rules of rule 1
  are taken to hold). Plan 1 is the active plan, its lateral leg the target's, as on the KLN 90B.
- **OBS mode:** both plans empty, plan 1 deleted, plan 0 the active plan.
- **Leg type and contents:** each waypoint is a DF leg with the fix's ICAO and position, as on the KLN 90B: the
  real output carries no leg type, only the number, the active flag, the ident, the position and the variation.
  `FlightPlan.createLeg` is given only `fixIcaoStruct`; the SDK then derives the deprecated `fixIcao` string as a V1
  string itself (`reconcileFlightPlanLegIcaoPropPair`). This closes the "Left for later" entry of session 21 on the
  `icao` field of the KLN 89's user waypoints, which holds a V2 string: the planner never takes that field, and the
  saver and the resolver read `icaoStruct` only. The KLN 90B's writer may keep passing `fixIcao` as it does, or the
  shared writer may drop it; either gives the KLN 90B's planner the same legs, which its tests hold.
- **When it is written:** at every `flightplanChanged` of FPL 0, every `activeWaypointChanged`, every power event, and
  at the calls of `sync()`: when `L:KLN90B_WriteGpsSimvars` switches the output on, and when the unit is put back after
  hot swapping (the KLN 89's `SimVarSync`, as the KLN 90B's). A change of the mode between Leg and OBS changes what is
  sent, so the writer is also told of it (the builder finds the event; the KLN 90B's mirror needs none, because its
  content does not depend on the mode). A change of the window that comes only from sequencing is an
  `activeWaypointChanged`. *As built (2026-12-12):* no watch of the mode was built. The engine sets the mode first and
  then changes the active waypoint (the course laid at OBS, the Direct To or the plan's leg back at Leg), so every
  change between Leg and OBS publishes `activeWaypointChanged` after the mode is set, and the writer reads the new mode
  at that event. Without an active waypoint, while FPL 0 has fewer than two legs or two of the same waypoint,
  `NavCalculator` publishes the event at every calculation, and the planner is written again each time (#593); with
  two or more distinct legs it activates one. A watch that synced at a change of the mode (`PlannerModeWatch`, built in Task 11) left every test green when removed, so it was
  removed by the ruling of Task 11, and the OBS test of `test/render/FlightplanMirror.test.ts` reads the planner right
  after each press, with no calculation in between.

## 6. The import of an EFB route

The KLN 90B's import (`KlnEfbLoader`, `EfbRouteResolver`, `EfbRouteFit`; its design
`kln90b/docs/superpowers/specs/2026-10-24-efb-route-import-design.md`) with the KLN 89's sizes, texts and pages:

- **Order and fit:** departure airport, SID, en route fixes with airways expanded, STAR, approach, destination. The
  destination's place is reserved; a SID, STAR or approach goes in whole or not at all; at the first part that does not
  fit it and everything after it are left out, except the destination; an invalid procedure is skipped and loading goes
  on. The sizes are the KLN 89's (`KLN89B_FLIGHTPLAN_SIZES`: 20 en route waypoints, 35 in FPL 0 in all). The KLN 89's
  own load of a procedure gives the same order (a STAR in front of the approach to its airport, the approach in front of
  the airport), so a route needs no rule of its own.
- **Procedures:** as APT 7 and APT 8 would load them (the KLN 90B's resolver, through the core's `SidStar` with the
  KLN 89's names). The approach only on a unit approved for approaches (`Approval` `Approach`), which alone has APT 8:
  the KLN 89's counterpart of the KLN 90B's "approach arm switch installed". APT 7 is on every approval, so a SID and a
  STAR load on every approval. Duplicates stay, no `Redundant WPTs In FPL`.
- **FPL 0:** replaced by the legs (`Flightplan.loadLegs`), then `modeController.onFpl0Replaced()`, as `Use?` does. A
  cleared route (null) empties FPL 0 and keeps a Direct To, as on the KLN 90B.
- **Messages:** `WPT xxxxx Deleted` per waypoint left out and `Other WPTs Deleted` past ten, by the core's
  `postDeletedMessages` with `KLN89B_DELETED_MESSAGES`. A temporary waypoint the store cannot take shows `USR DB` /
  `Full` in the scratchpad, the KLN 89's text of a full user data base (appendix C, `data/UserWaypointCreation.ts`),
  where the KLN 90B shows `USR DB FULL` on its status line.
- **The page:** after the load, FPL 0 shows with every pushed page closed and the cursor off
  (`MainPage.showFirstPage('FPL')`, as after an approach's load). During the start-up pages and while the unit is off
  the pages are left alone; FPL 0 is loaded all the same.
- **Overlap:** the newest route wins; an overtaken import loads nothing and posts nothing.
- **Hot swapping:** a route that arrives while the unit is disabled is dropped, not loaded later (#188, #353 of the
  KLN 90B).
- **A route before the boot is done is not loaded,** as on the KLN 90B: the import subscribes to the route manager's
  `syncedAvionicsRoute` at the end of the boot without an initial call (the SDK's `sub` defaults `initialNotify` to
  false), so a route synced earlier is not seen, and the FPL 0 restored from storage is never overwritten by a stale
  route or emptied by the subject's initial `null` at a boot. The builder check found this; the first draft of this
  design wrongly said the value is replayed.

## 7. The answer to the EFB's route request

The KLN 90B's `KlnEfbSaver` unchanged in what it sends: the departure airport when FPL 0 starts with an airport, the
destination when it ends with one, the en route waypoints, a user or temporary waypoint as a lat/lon leg whose
`fixIcao` names it with the type `U` (#187), and the SID, STAR and approach with their runways and transitions. The
KLN 89's approach names come from its own `SidStar` names, but the route carries the SDK's approach type
(`ApproachUtils.typeToName`) and the procedure's own names, so nothing of the KLN 89's texts reaches the EFB.

## 8. Temporary waypoints

As on the KLN 90B: a lat/lon or point-bearing-distance leg becomes a user facility of region `XY`
(`TEMPORARY_WAYPOINT`) in the core's repository, named from the first four characters of the leg's name or `CUST`, made
unique with the first free letter (`getUniqueIdent`). A held user or temporary waypoint of the same region and ident is
taken instead (#187). The import removes those the fit cut.

On the KLN 89:

- **Shown as a user waypoint** on the USR pages, by its ident, as any facility of type `USR` the repository holds; the
  ACT pages, the Direct To page and the plan pages take it as they take a user waypoint.
- **Not listed on OTH 4, and not counted** where the USR pages decide that no user waypoint is stored (the ident `0`
  of `UsrPage.takeEmptyIdent`): both count only the region `USER_WAYPOINT` (the "Left for later" entry of session 21).
  The nearest USR list counts only that region already (`NearestLists.ts`), and the user waypoint store saves only that
  region (`UserWaypointPersistor.ts`). The builder checks every other place that counts or lists the repository's `USR`
  facilities (the USR scan list among them) and decides by this rule: a temporary waypoint is reachable as a waypoint,
  but never presented as one of the pilot's stored user waypoints. The repository's limit of 500 counts both, as on the
  KLN 90B.
- **Changed as a user waypoint** (the maintainer, 2026-12-12, as on the KLN 90B, where a temporary waypoint is a
  user waypoint in every respect): the pilot may move it on USR 1 and USR 2, and FPL 0 follows, and give it a remark
  on USR 3, which goes with it. NAV 2's Save page is left as it is: it looks up only the region `USER_WAYPOINT`, so a
  waypoint saved under a temporary waypoint's ident is a second waypoint of that ident, which the Duplicate Waypoint
  page tells apart. No refusal and no new text.
- **Deleted at every power event** when no flight plan uses it and it is not the active waypoint (the KLN 90B's
  `TemporaryWaypointDeleter`, moved to the core). A remark on one goes with it (the core's `RemarksManager`).
- **Not stored.** A sim restart loses them; FPL 0's stored slot names them by ICAO, and the next boot reports each as
  `WPT xxxxx Deleted`, as on the KLN 90B. The wiki's FAQ already advises loading a route with the unit on.

## 9. Gates

As on the KLN 90B, with the KLN 89's ports, none of which can fail:

- **The mirror** is written only with `Output.WriteGPSSimVars` set (read at each call, `interconnect.writesGpsSimVars`):
  without it the planner is left alone entirely. With it, a unit that is off empties the planner, and a disabled unit
  (hot swapping) writes nothing; `SimVarSync` syncs once when it is put back or the option comes on.
- **The answer** to a route request needs, as the KLN 90B's, `Output.WriteGPSSimVars`
  (`interconnect.writesGpsSimVars`) and a unit that is not disabled, and not the power (below).
- **The import** loads whatever `Output.WriteGPSSimVars` says, and drops a route while the unit is disabled. The KLN
  89's data output cannot fail, so the KLN 90B's check of a failed port has no counterpart: the KLN 89 passes a gate
  that only asks `hardware.isDisabled`. The KLN 90B's `navData.isTransmitting` follows only its failures, not the
  power, so both units answer a route request and load a route while switched off (the builder check).
- **Ports:** the mirror and the answer stand for the general RS-232 output (P891-2, IM 2-4; A-8 to A-13), the KLN 89's
  only data output; their `//Real unit:` comments name it.

## 10. What moves to the core, and the cuts

Each cut is a commit in `kln90b` that changes no behavior, each move a commit of its own that moves the file with its
tests where a core test can reach it (root CLAUDE.md, "What belongs in which project"; roadmap, "The commits of a
session"). The KLN 90B's render tests of these classes stay in `kln90b` and pass unchanged but for their imports.
The order and the file names in the core are the plan's; the expected content:

| KLN 90B file | Cut | In the core |
|---|---|---|
| `data/navdata/UniqueIdentGenerator.ts` | none (it imports only the core) | moves with its unit test |
| `services/EfbRouteFit.ts` | takes the `FlightplanSizes` | moves with its unit test, run at both units' sizes |
| `services/EfbRouteResolver.ts` | the status line message becomes a callback the unit passes (a full store); the approaches flag stays an option | moves |
| `services/TemporaryWaypointDeleter.ts` | none | moves |
| `services/KlnEfbSaver.ts` | `Interconnect` and `Hardware` become one gate function | moves |
| `services/KlnEfbLoader.ts` | the gate, the sizes, the messages and the page it shows become options | moves |
| `services/WTFlightplanSync.ts` | the id, the gates (writes the GPS SimVars, sending, disabled) and the selection of what plan 0 and plan 1 hold become options; the KLN 90B's selection is its current `setPlanLegs` and Direct To plan | the writer moves; the KLN 90B's selection may stay in `kln90b` or go to the core as its own function (the plan decides) |

Every class keeps its name where that serves the reader of both units; the KLN 90B's `"kln90b"` id and its wiki stay
as they are. The KLN 90B's `FakeRouteManager` (`kln90b/test/harness/platform.ts`) moves to `klncore/testing/` for the
core's and the KLN 89's tests.

## 11. The KLN 89's part

- `KLN89BPlatform` gets the route manager (`getRouteManager()`, the SDK's `FlightPlanRouteManager.getManager()` in the
  sim, the fake in the tests), as `KLN90BPlatform` has it.
- `KLN89BCore` builds the mirror, the import, the answer and the deletion at the end of the boot with the KLN 89's id,
  sizes, texts, gates and page, and passes the mirror to `SimVarSync`.
- The KLN 89's selection of plan 0 and plan 1 (section 5.2), a pure function over FPL 0, the active waypoint and the
  mode, tested in the unit stage.
- OTH 4 and `UsrPage.takeEmptyIdent` count only `USER_WAYPOINT` (section 8).
- `docs/aircraft-interface.md` gets the planner `kln89` and the EFB route sync; CLAUDE.md, `docs/architecture.md` and
  the roadmap are brought up to date at the close.

## 12. Tests

At the cheapest stage that sees the behavior:

- **Core, unit:** the fit at the KLN 89's sizes and the KLN 90B's (moved test plus cases); the ident generator; the
  resolver over `MemoryFacilityClient` and the procedures harness (a temporary waypoint, a held one, a full store
  calling the callback, an approach refused without approaches); the deletion; the writer of the planner with a stub
  selection (the gates, the empty plan at a power-off, plan 1 active while a Direct To list is given); the saver and the
  import over the fake route manager.
- **KLN 89, unit:** the selection: the window of 25 at a plan of 35 legs with the active leg at the front, in the
  middle and at the end; the fence; an arc ahead and behind; a Direct To to a plan waypoint and to one off the plan;
  OBS mode empty.
- **KLN 89, render:** a route from the EFB loads into FPL 0 with a SID, a STAR and an approach on an approach approval
  and without the approach on an en route approval, a route longer than 20 en route waypoints keeps its destination
  and reports the rest, a lat/lon leg becomes a temporary waypoint that the USR pages show and OTH 4 does not, and that a
  power-on deletes once FPL 0 no longer uses it; FPL 0 shows after an import; a route during hot swapping is dropped;
  the route request is answered from FPL 0 and not without `Output.WriteGPSSimVars`; **a route sent and read back**
  gives the same route (the roadmap's "done when"); the planner `kln89` follows FPL 0, a Direct To, OBS mode and a
  power-off; storage: no key of the KLN 90B is read or written (`Storage.test.ts`, as each session that saves something).
- **KLN 90B:** its suites pass unchanged but for imports after every cut and move.

## 13. Constraints

- `target: es2017`, and Coherent GT's parser (root CLAUDE.md).
- The import is a one-off async load, not a tick; the mirror is written on events, not per tick. No tick cost.
- Copyright: the install manuals are cited by page and paraphrased.
- The KLN 89's texts are the trainer program's (CLAUDE.md, "The target"); `WPT xxxxx Deleted`, `Other WPTs Deleted`
  and `USR DB` / `Full` are built already.

## 14. Left to the builder

- The names and places of the moved files in the core, and the shapes of the options and strategies.
- How the writer learns of a change between Leg and OBS mode.
- Which other readers of the repository's `USR` facilities need the region filter (section 8).
- The test worlds: the SID/STAR world of session 20 and the approach world are expected to serve the render tests.
