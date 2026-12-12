# Session 21: the flight plan mirror and the EFB route: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89 mirrors FPL 0 into the SDK flight planner `kln89` with the content of its RS-232 flight plan
output, loads an EFB route into FPL 0 and answers the EFB's route request, through code moved from the KLN 90B to the
core.

**Architecture:** The KLN 90B's five classes and its ident generator are cut so that each unit passes its difference
(sizes, texts, gates, the page shown, what the planner holds), then moved to `klncore/src/` with their unit tests. The
KLN 89 builds its own planner content (the A-13 window), wires the moved classes in `KLN89BCore`, and hides temporary
waypoints from OTH 4 and the empty USR check.

**Tech Stack:** TypeScript (target es2017), MSFS Avionics Framework (`FlightPlanner`, `FlightPlanRouteManager`),
Vitest (unit in Node, render in happy-dom).

**Spec:** [kln89/docs/superpowers/specs/2026-12-12-session-21-efb-mirror-design.md](../specs/2026-12-12-session-21-efb-mirror-design.md)
(read it first; section numbers below are its sections).

## Global Constraints

- A cut is a commit in `kln90b` that changes no behavior; a move is a commit of its own that moves the file with its
  unit test and changes nothing else but import lines. The KLN 90B's suites pass after each (`npm test -w kln90b`), with
  no test changed but for imports. New core tests come in a commit after the move.
- The KLN 90B's planner id stays `"kln90b"`, its layout and its content unchanged (design 2, non-goals).
- The KLN 89's planner id is `"kln89"`.
- The KLN 89's sizes are `KLN89B_FLIGHTPLAN_SIZES` (20 en route, 35 in FPL 0), its messages `KLN89B_DELETED_MESSAGES`,
  its full store text `USR DB` / `Full`.
- The core knows no unit: no unit name in a condition, option or parameter; a page number in the core names its
  guide (`KLN 90B 6-22`, `KLN 89 3-33`), and the install manuals are cited by page and paraphrased, never quoted.
- Special glyphs as `\u` escapes; after editing, search `src/` and `test/` for characters above U+007F with Node
  (kln89/CLAUDE.md, Conventions).
- Commit messages are plain sentences (no issue), ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
- Run after every task: `npm run typecheck` (root) and the tests of every project the task touched; after a core
  change, all three (`npm test`).

## Review Focus

1. **A route that arrives while the unit is off or shows its start-up pages:** FPL 0 is loaded, no page changes, and
   the frame shows the new FPL 0 later. Pinned in Task 10.
2. **An approach in the route on a unit approved for en route or VFR only:** the approach is not loaded and its
   waypoints are reported deleted, while the SID and STAR load. Pinned in Task 10.
3. **A mirror window at exactly 25 and at 26 waypoints,** and the active leg at the window's first row. Pinned in Task 9.
4. **A temporary waypoint that is the target of a Direct To at a power-on** is not deleted, though no plan uses it.
   Pinned in Task 12.
5. **A temporary waypoint sent to the EFB and synced back** is the same waypoint, not a second `CUSTA`. Pinned in
   Task 10.

---

### Task 1: The EFB test support moves to the core

**Files:**
- Create: `klncore/testing/efb.ts`
- Modify: `kln90b/test/harness/platform.ts` (import and re-export from the core)

**Interfaces:**
- Produces: `FakeRouteManager`, `EfbEnrouteSpec`, `EfbRouteSpec`, `efbRoute(spec): FlightPlanRoute` in
  `@klncore/testing/efb`, unchanged from `kln90b/test/harness/platform.ts`.

- [ ] **Step 1:** Move the three declarations and `runwayIdentifier` to `klncore/testing/efb.ts`; in
  `platform.ts` replace them by `export {FakeRouteManager, efbRoute} from '@klncore/testing/efb'` and the type
  re-exports, so that no KLN 90B test changes.
- [ ] **Step 2:** Run `npm test -w kln90b` and `npm run typecheck`. Expected: all pass.
- [ ] **Step 3:** Commit: `The EFB test support of the KLN 90B moves to the core's testing`.

### Task 2: The unique ident generator moves to the core

**Files:**
- Move: `kln90b/src/data/navdata/UniqueIdentGenerator.ts` → `klncore/src/data/navdata/UniqueIdentGenerator.ts`
- Move: `kln90b/test/unit/data/navdata/UniqueIdentGenerator.test.ts` → `klncore/test/unit/data/navdata/UniqueIdentGenerator.test.ts`
- Modify: every KLN 90B importer (`grep -rn UniqueIdentGenerator kln90b/src`)

**Interfaces:**
- Produces: `getUniqueIdent(ident, facilityLoader, allowBareIdent = true): Promise<string | null>` and
  `getUniqueIdentWithNumbers` at `@klncore/data/navdata/UniqueIdentGenerator`.

- [ ] **Step 1:** `git mv` both files, fix the imports (the test's relative import becomes the alias).
- [ ] **Step 2:** Run `npm test -w klncore`, `npm test -w kln90b`, `npm run typecheck`. Expected: all pass.
- [ ] **Step 3:** Commit: `The unique ident generator moves to the core`.

### Task 3: The fit of an EFB route takes the unit's sizes, and moves to the core

**Files:**
- Modify then move: `kln90b/src/services/EfbRouteFit.ts` → `klncore/src/services/EfbRouteFit.ts`
- Move: `kln90b/test/unit/services/EfbRouteFit.test.ts` → `klncore/test/unit/services/EfbRouteFit.test.ts`
- Modify: `kln90b/src/services/KlnEfbLoader.ts` (the call)

**Interfaces:**
- Produces: `fitEfbRoute(route: ResolvedEfbRoute, sizes: FlightplanSizes): EfbFitResult`; `EfbSegment`,
  `ResolvedEfbRoute`, `EfbFitResult` unchanged.

- [ ] **Step 1 (cut):** Add the parameter `sizes`, use `sizes.enRouteLegs` and `sizes.fpl0Legs`, drop the import of
  `KLN90B_FLIGHTPLAN_SIZES`; the loader passes `KLN90B_FLIGHTPLAN_SIZES`; the test passes it too. Run
  `npm test -w kln90b`. Commit: `The fit of an EFB route takes the plan's sizes from the unit`.
- [ ] **Step 2 (move):** `git mv` the file and its test; the test imports `identsOf` from
  `@klncore/testing/navdata/idents` and the KLN 90B's sizes as literals `{enRouteLegs: 30, fpl0Legs: 45}` (the core
  imports no unit). Run `npm test` (all projects). Commit: `The fit of an EFB route moves to the core`.
- [ ] **Step 3 (core tests):** In the moved test add, at `{enRouteLegs: 20, fpl0Legs: 35}`:
  - `keeps 19 of 21 en route fixes and the destination at the KLN 89's sizes`: 21 user legs and a destination give 19
    user legs plus the destination, `deleted` the 20th and 21st idents.
  - `takes a procedure that fills FPL 0 to 34 legs with the destination`: 10 user legs, a procedure of 24 legs and a
    destination give 35 legs.
  - `cuts a procedure that would make 36 legs`: 10 user legs, a procedure of 25 and a destination give 11 legs,
    `deleted` the procedure's idents.
  Run `npm test -w klncore`. Commit: `Tests of the fit of an EFB route at the KLN 89's sizes`.

### Task 4: The EFB route resolver reports a full store through the unit, and moves to the core

**Files:**
- Modify then move: `kln90b/src/services/EfbRouteResolver.ts` → `klncore/src/services/EfbRouteResolver.ts`
- Modify: `kln90b/src/services/KlnEfbLoader.ts` (the construction)
- Create: `klncore/test/unit/services/EfbRouteResolver.test.ts`

**Interfaces:**
- Consumes: `getUniqueIdent` (Task 2), `EfbSegment`, `ResolvedEfbRoute` (Task 3).
- Produces: `new EfbRouteResolver(facilityLoader: FacilityClient, facilityRepository: KLNFacilityRepository,
  sidstar: SidStar, approachesInstalled: boolean, onUserDatabaseFull: () => void)`; `resolve(route):
  Promise<EfbRouteResolution>` unchanged.

- [ ] **Step 1 (cut):** Replace the bus and the `statusLineMessage` publish with the callback; the KLN 90B's loader
  passes `() => bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL")`. Run
  `npm test -w kln90b`. Commit: `The EFB route resolver reports a full user data base through a callback`.
- [ ] **Step 2 (move):** `git mv` it; fix imports. Run `npm test`. Commit: `The EFB route resolver moves to the core`.
- [ ] **Step 3 (core tests):** over `MemoryFacilityClient`, `KLNFacilityRepository.getRepository(bus, 500)` (cleared
  between tests with `clearStatic(KLNFacilityRepository, 'INSTANCE', false)`) and the procedures harness:
  - `a lat/lon leg becomes a temporary waypoint of region XY`: `createdWaypoints` holds one facility, region `XY`, ident
    from the leg's name's first four characters.
  - `a lat/lon leg names a held waypoint`: a repository waypoint `U XY CUST` at another position; the leg `fixIcao`
    `U XY CUST` resolves to it, `createdWaypoints` empty.
  - `a full store calls the callback and reports the leg missing`: a repository of limit 1, already full; the callback
    runs once and the segment is `{kind: 'missing', ident: 'CUST'}`.
  - `an approach is invalid without approaches installed`: the same route gives `procedure` with `true` and `invalid`
    with the approach's idents with `false`.
  Commit: `Core tests of the EFB route resolver`.

### Task 5: The deletion of unused temporary waypoints moves to the core

**Files:**
- Move: `kln90b/src/services/TemporaryWaypointDeleter.ts` → `klncore/src/services/TemporaryWaypointDeleter.ts`
- Create: `klncore/test/unit/services/TemporaryWaypointDeleter.test.ts`

**Interfaces:**
- Produces: `new TemporaryWaypointDeleter(repo, bus, flightplans: Flightplan[], activeWaypoint: ActiveWaypoint)`,
  unchanged.

- [ ] **Step 1 (move):** `git mv`; fix the KLN 90B import; add `KLN 90B 5-22, 5-26` to its page references. Run
  `npm test`. Commit: `The deletion of unused temporary waypoints moves to the core`.
- [ ] **Step 2 (core tests):** with a repository, FPL 0 of `fakeNav.ts` (`@klncore/testing/nav/fakeNav`) and a
  published power event:
  - `deletes a temporary waypoint no plan uses`; `keeps one FPL 0 uses`; `keeps the active waypoint of a Direct To`;
    `never deletes a user waypoint of region XX`.
  Commit: `Core tests of the deletion of unused temporary waypoints`.

### Task 6: The answer to the EFB's route request takes its gate from the unit, and moves to the core

**Files:**
- Modify then move: `kln90b/src/services/KlnEfbSaver.ts` → `klncore/src/services/KlnEfbSaver.ts`
- Create: `klncore/test/unit/services/KlnEfbSaver.test.ts`

**Interfaces:**
- Produces: `new KlnEfbSaver(routeManager: FlightPlanRouteManager, fpl0: Flightplan, answers: () => boolean)`.
  `answers()` false: no reply.

- [ ] **Step 1 (cut):** The KLN 90B passes `() => interconnect.gps(interconnect.navData).isTransmitting &&
  !hardware.isDisabled`, keeping its two comments (#353, the nav data port) at the call. Run `npm test -w kln90b`.
  Commit: `The EFB route answer takes its gate from the unit`.
- [ ] **Step 2 (move):** `git mv`; its comment "Real unit:" names both units' outputs (the KLN 90B's nav data port, the
  KLN 89's general RS-232 output, IM A-8 to A-13). Run `npm test`. Commit: `The EFB route answer moves to the core`.
- [ ] **Step 3 (core tests)** over `FakeRouteManager` (Task 1): `answers with the airports, the en route fixes and a
  temporary waypoint as a lat/lon leg of region XY`; `does not answer while answers() is false`. Commit:
  `Core tests of the EFB route answer`.

### Task 7: The import of an EFB route takes the unit's options, and moves to the core

**Files:**
- Modify then move: `kln90b/src/services/KlnEfbLoader.ts` → `klncore/src/services/KlnEfbLoader.ts`
- Modify: `kln90b/src/KLN90BCore.ts`
- Create: `klncore/test/unit/services/KlnEfbLoader.test.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4.
- Produces:

```ts
export interface EfbLoaderOptions {
    readonly bus: EventBus;
    readonly facilityLoader: FacilityClient;
    readonly messageHandler: MessageHandler;
    readonly routeManager: FlightPlanRouteManager;
    readonly flightplans: Flightplan[];
    readonly facilityRepository: KLNFacilityRepository;
    readonly sidstar: SidStar;
    readonly modeController: ModeController;
    readonly sizes: FlightplanSizes;
    readonly deletedMessages: DeletedWaypointMessages;
    /** Whether the installation has the page that loads an approach (KLN 90B 3-49 APT 8 with the arm switch, #479; KLN 89 APT 8 on an approach approval) */
    readonly approachesInstalled: boolean;
    /** False drops the route; the unit logs why */
    accepts(): boolean;
    /** Shows FPL 0 after a load, where the unit's pages allow it */
    showFpl0(): void;
    onUserDatabaseFull(): void;
}
export class KlnEfbLoader { constructor(options: EfbLoaderOptions) }
```

- [ ] **Step 1 (cut):** The KLN 90B passes `accepts` with its two checks and logs (#188/#353, #458), `showFpl0` with
  its `MainPage` / `Fpl0Page` replacement, `KLN90B_FLIGHTPLAN_SIZES`, `KLN90B_DELETED_MESSAGES` and the status line
  callback of Task 4. Run `npm test -w kln90b`. Commit: `The EFB route import takes its gate, sizes, texts and page from
  the unit`.
- [ ] **Step 2 (move):** `git mv`. Run `npm test`. Commit: `The EFB route import moves to the core`.
- [ ] **Step 3 (core tests)** over `FakeRouteManager`, a `MemoryFacilityClient`, the fake nav's FPL 0 at the KLN 89's
  sizes and a `MessageHandler`:
  - `loads the route into FPL 0 and calls showFpl0 once`;
  - `drops a route while accepts() is false`;
  - `an overtaken route loads nothing and posts nothing` (two syncs before the first resolve settles; FPL 0 holds the
    second route's idents);
  - `removes the temporary waypoint of a cut leg` (a lat/lon leg past the 20 en route waypoints);
  - `a cleared route empties FPL 0 and keeps a Direct To`.
  Commit: `Core tests of the EFB route import`.

### Task 8: The planner writer takes the unit's id, gates and content, and moves to the core

**Files:**
- Modify then move: `kln90b/src/services/WTFlightplanSync.ts` → `klncore/src/services/WTFlightplanSync.ts`
- Create: `kln90b/src/services/KLN90BPlannerContent.ts`
- Modify: `kln90b/src/KLN90BCore.ts`, `kln90b/src/SimVarSync.ts`, `kln90b/src/failures/FailureOutputs.ts` (imports)
- Create: `klncore/test/unit/services/WTFlightplanSync.test.ts`

**Interfaces:**
- Produces, in `klncore/src/services/WTFlightplanSync.ts`:

```ts
export interface PlannerDirectTo {
    /** Written as an IF at this point, without an ident */
    readonly from: LatLonInterface;
    /** The target first, then the waypoints after it, each a DF leg; plan 1's lateral leg and Direct To data are 1 */
    readonly legs: readonly Facility[];
}
export interface PlannerPlans {
    /** Plan 0's waypoints in order, each a DF leg */
    readonly plan0: readonly Facility[];
    readonly plan0Lateral: number;     // setLateralLeg
    readonly plan0DirectTo: number;    // setDirectToData, -1 for none
    /** Null deletes plan 1 and makes plan 0 the active plan */
    readonly directTo: PlannerDirectTo | null;
}
/** @param activeIdx the active index of FPL 0 the writer was told of */
export type PlannerContent = (activeIdx: number) => PlannerPlans;
export interface PlannerGates {
    writesGpsSimVars(): boolean;   // #142: false leaves the planner alone
    isSending(): boolean;          // #458: on, and the data output works; false empties the planner
    isDisabled(): boolean;         // #398: a disabled unit writes nothing
}
export class WTFlightplanSync {
    constructor(bus: EventBus, facilityLoader: FacilityClient, id: string, activeWaypoint: ActiveWaypoint, gates: PlannerGates, content: PlannerContent);
    sync(): void;
}
```

- In `kln90b/src/services/KLN90BPlannerContent.ts`: `kln90bPlannerContent(activeWaypoint: ActiveWaypoint):
  PlannerContent`, today's `setPlanLegs` walk (the fence, the arcs, `idxForWt`) and today's plan 1 (from and target
  only, while `isDctNavigation()`), with all its `Real unit:` comments.

- [ ] **Step 1 (cut):** Split the class: the writer keeps the subscriptions, the gates, the batches and the SDK calls
  and writes legs with `fixIcaoStruct` only (the SDK derives `fixIcao`, design 5.2); the KLN 90B passes `"kln90b"`, its
  gates (`interconnect.writesGpsSimVars`, power and `navData.isTransmitting`, `hardware.isDisabled`) and
  `kln90bPlannerContent`. The skip of an empty write becomes `plans.plan0.length === 0 && wtPlan.length === 0`. Run
  `npm test -w kln90b`: the `WTFlightplanSync.test.ts` suite unchanged (it counts `getFlightPlan` calls and the seeded
  draws, so it holds the batching). Commit: `The flight planner sync takes its id, gates and content from the unit`.
- [ ] **Step 2 (move):** `git mv` the writer. Run `npm test`. Commit: `The flight planner sync moves to the core`.
- [ ] **Step 3 (core tests)** with a stub content and the SDK's `FlightPlanner` (cleared between tests with
  `clearStaticCaches`; if the planner cannot run in the core's Node stage, say so in the commit and leave these cases to
  Task 11's render tests): `writes plan 0 from the content`; `a Direct To makes plan 1 active with an IF without an
  ident`; `a power-off empties plan 0 and deletes plan 1`; `writes nothing without writesGpsSimVars`. Commit: `Core
  tests of the flight planner sync`.

### Task 9: The KLN 89's planner content: the A-13 window

**Files:**
- Create: `kln89/src/data/PlannerContent.ts`
- Test: `kln89/test/unit/data/PlannerContent.test.ts`

**Interfaces:**
- Consumes: `PlannerPlans`, `PlannerContent` (Task 8).
- Produces:

```ts
/** A-13 rule 1: the window of FPL 0 around the active index, at most MAX_SENT (25) */
export function legWindow(legs: readonly KLNFlightplanLeg[], activeIdx: number): {first: number, last: number};
export function kln89PlannerContent(activeWaypoint: ActiveWaypoint, isObsMode: () => boolean): PlannerContent;
export const MAX_SENT = 25;
```

`legWindow` (design 5.1, 5.2):

```
start = 0; for i < activeIdx: if legs[i].arcData: start = i + 1          // after the last arc before the active leg
end = legs.length - 1
for i from start: if (legs[i].fixType === MAP || legs[i].arcData) && i >= activeIdx: end = i; break
count = end - start + 1
a = activeIdx - start                                                     // -1 without an active waypoint
skip = count - MAX_SENT; if skip > 0: skip = a >= 1 ? min(skip, a - 1) : a === 0 ? 0 : skip
first = start + max(skip, 0); last = min(end, first + MAX_SENT - 1)
```

`kln89PlannerContent`: OBS mode → `plan0` empty, laterals -1, `directTo` null. Leg mode, no Direct To → the window,
`plan0Lateral` the active index within it, `plan0DirectTo` -1. Direct To (`isDctNavigation()`): with the target in
FPL 0 (`activeIdx >= 0`) plan 0 is its window with `plan0DirectTo = plan0Lateral`, and `directTo.legs` the target and
the legs after it up to the next MAP or arc entry, at most 24; off the plan `plan0` empty and `directTo.legs` the
target alone. Its comments cite IM A-11 to A-13 of the KLN 89 by page, paraphrased.

- [ ] **Step 1: Write the failing tests** (legs from `intersection()` at 1 NM steps; `arcData` and `fixType` set by
  hand), each asserting the idents of `plan0` and the two indices as literals:
  - `sends the whole plan of 25 waypoints` (25 legs, active 3: idents 0 to 24, lateral 3).
  - `drops the front of 26 waypoints` (26 legs, active 5: idents 1 to 25, lateral 4).
  - `keeps the active leg's first waypoint` (35 legs, active 2: idents 1 to 25, lateral 1).
  - `keeps the active waypoint at the window's first row` (35 legs, active 0: idents 0 to 24, lateral 0).
  - `cuts the end at the MAP while the MAP is ahead` (10 legs, MAP at 6, active 2: idents 0 to 6).
  - `starts after an arc behind the active waypoint` (entry at 3, active 5: idents 4 to 9).
  - `stops at the entry of an arc ahead` (entry at 6, active 2: idents 0 to 6).
  - `a Direct To to a plan waypoint sends the target and the rest in plan 1` (active 4 by Direct To: plan 1 idents
    4 to 9, plan0DirectTo equals plan0Lateral).
  - `a Direct To off the plan sends the target alone and an empty plan 0`.
  - `OBS mode sends nothing`.
- [ ] **Step 2:** `cd kln89 && npx vitest run test/unit/data/PlannerContent.test.ts`. Expected: FAIL, module missing.
- [ ] **Step 3:** Implement as above.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit: `The KLN 89's planner content: the window of its RS-232 flight plan output`.

### Task 10: The KLN 89 imports the EFB route and answers the route request

**Files:**
- Modify: `kln89/src/KLN89BPlatform.ts` (`getRouteManager(): Promise<FlightPlanRouteManager>`, the SDK's
  `FlightPlanRouteManager.getManager()` in `SIM_PLATFORM`)
- Modify: `kln89/test/harness/boot.ts` (`BootOptions.routeManager?: FakeRouteManager`; without it the promise never
  resolves, as the KLN 90B's fake)
- Modify: `kln89/src/KLN89BCore.ts`, `kln89/src/pages/MainPage.tsx`, `kln89/src/data/UserWaypointCreation.ts`
  (export `USR_DB_FULL`)
- Test: `kln89/test/render/EfbRoute.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 4 to 7.
- Produces: `MainPage.showFplAfterImport(): void`: nothing while a full-screen page other than the message page
  shows (the start-up pages; the rule of `approachArmPressed`), else `showFirstPage('FPL')`.

At the end of the boot, beside `SimVarSync`: `platform.getRouteManager().then(...)` builds `KlnEfbSaver` with
`() => interconnect.writesGpsSimVars && !hardware.isDisabled` and `KlnEfbLoader` with `accepts: () =>
!hardware.isDisabled` (logging the hot swap), `showFpl0: () => pageManager.getMainPage()?.showFplAfterImport()`,
`KLN89B_FLIGHTPLAN_SIZES`, `KLN89B_DELETED_MESSAGES`, `approachesInstalled: planeSettings.approval ===
Approval.Approach`, `onUserDatabaseFull: () => showScratchpad(bus, USR_DB_FULL)`, the props' `sidstar`. Comments name
the general RS-232 output (P891-2, IM 2-4, A-8 to A-13) as what the route stands for.

- [ ] **Step 1: Write the failing tests** on `sidStarWorld()` (`test/harness/sidStars.ts`) with `efbRoute` and a
  `FakeRouteManager` (`poweredUnit` with the route manager):
  - `a route loads into FPL 0 with its SID, STAR and approach` (FPL 0's idents in order, the three headers shown).
  - `the approach is not loaded on an en route approval and its waypoints are reported` (`Approval` `EnRoute`; the
    message page lists `WPT xxxxx Deleted` per approach waypoint).
  - `a route of 22 en route waypoints keeps 19 and the destination` (no departure airport, a destination: FPL 0 holds
    the first 19 fixes and the destination, and the messages name the 20th to 22nd).
  - `FPL 0 shows after an import, with a pushed page closed` (the Direct To page pushed first).
  - `a route during the start-up pages loads FPL 0 and leaves the page` (`startedUnit`, Self Test page stays).
  - `a route while the unit is disabled is dropped` (`L:KLN90B_Disabled` true, then false: FPL 0 unchanged).
  - `a full store shows USR DB / Full` (500 user waypoints stored, one lat/lon leg).
  - `the route request is answered from FPL 0` and `is not answered without Output.WriteGPSSimVars`.
  - `a route sent and read back is the same route`, with a lat/lon leg: the reply's legs equal the sync's, and the
    repository holds one temporary waypoint after a second sync of the reply (Review Focus 5).
- [ ] **Step 2:** `cd kln89 && npx vitest run test/render/EfbRoute.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the platform, the harness option, the wiring and `showFplAfterImport`.
- [ ] **Step 4:** Run the file, then `npm test -w kln89`. Expected: PASS.
- [ ] **Step 5:** Commit: `The KLN 89 imports the EFB route into FPL 0 and answers the EFB's route request`.

### Task 11: The KLN 89 mirrors FPL 0 into the planner kln89

**Files:**
- Modify: `kln89/src/KLN89BCore.ts`, `kln89/src/SimVarSync.ts`
- Create: `kln89/src/data/PlannerModeWatch.ts`
- Test: `kln89/test/render/FlightplanMirror.test.ts`

**Interfaces:**
- Consumes: Tasks 8 and 9.
- Produces: `class PlannerModeWatch implements CalcTickable { constructor(sync: WTFlightplanSync, isObsMode: () =>
  boolean) }`: calls `sync.sync()` when the mode changed since its last tick (design 5.2, "When it is written").

`KLN89BCore` builds `new WTFlightplanSync(bus, facilityLoader, "kln89", memory.nav.activeWaypoint, gates,
kln89PlannerContent(memory.nav.activeWaypoint, () => modeController.isObsModeActive()))` right after the mode
controller, with gates `interconnect.writesGpsSimVars`, `powerSupply.isPoweredOn()`, `hardware.isDisabled`; the
watch ticks right after `NavCalculator`. `SimVarSync` takes the sync and calls `sync()` when `Output.WriteGPSSimVars`
comes on (not while disabled) and when the unit is put back, as the KLN 90B's.

- [ ] **Step 1: Write the failing tests** (the planner read as `FlightPlanner.getPlanner('kln89', bus)`, legs read as
  idents of `fixIcaoStruct`):
  - `plan 0 holds FPL 0 with the active leg` (a plan of 5, lateral leg the active index).
  - `FPL 0 of more than 25 legs sends a window of 25` (a route with SID, en route fixes, STAR and approach that gives
    FPL 0 more than 25 legs, a leg past the 12th active: plan 0 has 25 legs, and its lateral leg names FPL 0's active
    ident, with the active leg's first waypoint right before it).
  - `a Direct To makes plan 1 active with the target and the waypoints after it`.
  - `OBS mode empties the planner and Leg mode fills it again` (OBS pressed, then a calculation tick).
  - `a power-off empties the planner, a power-on fills it`.
  - `without Output.WriteGPSSimVars the planner is never written`, and `the override switched on writes it`.
  - `a unit put back after hot swapping writes it`.
  - `the planner kln90b is not created` (`FlightPlanner.getPlanner` is not called with `kln90b`: spy, or the SDK's
    planner map holds only `kln89`).
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3:** Implement the wiring, the watch and the `SimVarSync` calls.
- [ ] **Step 4:** Run the file, then `npm test -w kln89`. Expected: PASS.
- [ ] **Step 5:** Commit: `The KLN 89 mirrors FPL 0 into the flight planner kln89`.

### Task 12: Temporary waypoints on the KLN 89

**Files:**
- Modify: `kln89/src/pages/Oth4Page.tsx` (`entries`), `kln89/src/pages/UsrPage.tsx` (`takeEmptyIdent`),
  `kln89/src/KLN89BCore.ts` (the deletion)
- Test: `kln89/test/render/TemporaryWaypoints.test.ts`, `kln89/test/render/Storage.test.ts` (one case)

**Interfaces:**
- Consumes: Task 5's `TemporaryWaypointDeleter`, Task 10's import.

`entries` lists and `takeEmptyIdent` counts only facilities of region `USER_WAYPOINT`; for the count use
`forEach` with a region check, since `size` takes types only. `KLN89BCore` builds the deleter after the volatile
memory (whose power-on reset drops the procedures first, as the KLN 90B's order, #94, #422). The USR scan list, the
USR pages, the ACT pages and the Direct To page take temporary waypoints as user waypoints, unchanged (design 8).

- [ ] **Step 1: Write the failing tests** (a temporary waypoint made by an import of a lat/lon leg):
  - `OTH 4 does not list a temporary waypoint` (one stored user waypoint and one temporary: one row).
  - `USR shows the ident 0 with only a temporary waypoint stored`.
  - `the USR pages show a temporary waypoint by its ident`.
  - `a temporary waypoint moved on USR 1 moves FPL 0's leg` (the plan's leg position follows).
  - `a power-on deletes a temporary waypoint no plan uses` (FPL 0 replaced by a route without it, then a power cycle).
  - `a power-on keeps the target of a Direct To` (Direct To to it, FPL 0 emptied, power cycle; Review Focus 4).
  - In `Storage.test.ts`: `a temporary waypoint writes no user waypoint slot`.
- [ ] **Step 2:** Run the two files. Expected: FAIL on the OTH 4, ident 0, deletion and storage cases.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the files, then `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit: `The KLN 89's temporary waypoints of an EFB route: hidden from OTH 4, deleted when unused`.

### Task 13: Documents and the close of the session

**Files:**
- Modify: `kln89/docs/aircraft-interface.md` (the planner `kln89` with plan 0, plan 1 and OBS mode, the EFB route
  sync, both gated as in design 9), `kln89/CLAUDE.md` (the "What this is" paragraph, Architecture in brief: boot, the
  sync and the import; "Left for later" references), `kln89/docs/architecture.md`, `kln90b/CLAUDE.md` (the public
  contract names the classes now in the core), `kln90b/docs/architecture.md` where it names the moved files,
  `klncore/CLAUDE.md` ("What is in `src/`" and `testing/efb.ts`), the root `CLAUDE.md` table row of `kln89/`,
  `kln89/docs/roadmap.md` (block 21 marked done with the session's record, the two "Left for later" entries of session
  21 removed: the region filter done, the V2 `icao` field closed by design 5.2; the table row).
- Draft for the maintainer (not committed to the wiki): the wiki's FAQ line that the KLN 89 loads routes as the KLN
  90B does, and a KLN 89 note on "Accessing the Flight Plan" with the id and the window.

- [ ] **Step 1:** Write the documents.
- [ ] **Step 2:** `npm run typecheck`, `npm test`, `npm run build`. Expected: all pass, both builds done.
- [ ] **Step 3:** Commit: `The documents of the KLN 89 after session 21`.
