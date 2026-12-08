# Sessions 10 and 11 of the KLN 89: the flight plan pages, and flying the flight plan — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89 gets its 26 flight plans with the operation of chapter 4 of its guide, keeps them over a power
cycle, flies FPL 0 with sequencing, turn anticipation and alerts, and shows its waypoints on the ACT pages; the KLN 90B
drops its V1 storage (#575) so that both units share one flight plan store in the core.

**Architecture:** First the KLN 90B change #575, then cuts in `kln90b` and moves to `klncore` (room logic, fly-over
trailer, store, fly-over rule, usage lookup, column values), each a commit of its own with no behavior change. Then the
KLN 89's storage, boot, flight plan pages (one list control for FPL 0 and the numbered plans), the make-room and
waypoint type questions, the ACT pages, OTH 4 and NAV 3 (the stop point), then session 11's SET 4, NAV 1's leg line, the
course message at a turn, the Direct To with a plan and the flight tests, and last the tick-cost measurement and the
documents.

**Tech Stack:** TypeScript (es2017), MSFS Avionics Framework (`@microsoft/msfs-sdk`, FSComponent JSX), Vitest (stages
unit, render, flight), the core's fakes (`klncore/testing/nav/fakeNav.ts`, `klncore/testing/navdata/*`), the KLN 89's
harness (`kln89/test/harness/`).

**Spec:** `kln89/docs/superpowers/specs/2026-12-07-session-10-flight-plans-design.md` (called "the design" below,
sections as `D5.3`). Read it with this plan; the plan argues from it and does not reopen its decisions. The trainer
evidence is `docs/kln89-trainer-record.md` (block "2026-12-07 (session 10, flight plan pages)") and
`docs/kln89-trainer-data/2026-12-07/report-session-10-fpl.md` (called "the report", sections as `Q1` to `Q9`).

## Points for the designer

Places where the design is contradicted by the code or leaves a gap that changes behavior. The plan follows the design
meanwhile; each point names the task that would change if the designer rules otherwise.

1. **Settled (the maintainer's "the same as the KLN 90B"): a plan slot that cannot be parsed wipes only the plans.**
   The KLN 90B's failed restore keeps the user waypoints when only `restoreAllFlightplan()` rejects
   (`persistAllWaypoints()` writes them back), and the KLN 89 does the same (Task 12); a user waypoint slot that fails
   wipes both. The design's D5.1 and D6.2 were corrected.
2. **`Used` / `In Fpl` "for about 6 s"** (D10). The KLN 89's scratchpad shows every message for 5 s
   (`SCRATCHPAD_TICKS` in `kln89/src/controls/StatusColumn.tsx`, 3-11), and the refusal `Active` / `Wpt` uses it. The
   plan shows the refusal through the scratchpad, 5 s (Task 21), and reads the trainer's "about 6 s" as the coarse
   timing it is. A refusal of its own length would need a second scratchpad duration.
3. **The numbered plans cannot use the moved `roomSteps`** (D7.7). `roomSteps` protects the legs before FPL 0's active
   leg (`firstLegThatMustStay` in `kln90b/src/services/FlightplanUtils.ts`): for legs that do not hold the active leg it
   answers "none may go" whenever anything is active, so a numbered plan would be refused with `Fpl Is Full` during any
   navigation. D7.7 says a numbered plan never refuses. The plan makes room in a numbered plan without `roomSteps`
   (always one waypoint, Task 17, a ruling of the plan); only FPL 0 asks `roomSteps`.

## Global Constraints

- Work on the checked-out branch `kln89-session10-flightplans`. Commit at the end of every task; **never push**. Commit
  messages are plain sentences, or `fixes #575 …` for Task 1; every message ends with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **One commit per cut and per move, in the task order below**; a cut or a move changes no KLN 90B behavior, and the
  KLN 90B's tests pass with only import paths and the arguments a cut adds changed. A test of a moved function moves with
  it. Only Task 1 changes the KLN 90B's behavior.
- **The core knows no unit:** no import from `kln90b` or `kln89` in `klncore`; no unit name in a condition or an option.
  Every page number in core code names its guide (`KLN 90B 4-4`, `KLN 89 4-5`); cite both guides where both describe the
  behavior. Unit limits are parameters.
- Code is ES2017: no `flatMap`, `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally`. `npm run typecheck` checks
  the shipped sources against the es2017 lib.
- **Special glyphs as `\u` escapes** in source and tests: `leg-from` `\u250C`, `leg-to` `\u2514`, `leg-bar` `\u2502`,
  the active arrow `\u25B6` (`ACTIVE_ARROW` of `kln89/src/data/Format.ts`), the degree sign `\u00B0` (`DEGREE`). After
  every edit search `src/` and `test/` for characters above U+007F with a few lines of Node (kln89/CLAUDE.md).
- **KLN 89:** DOM changes only in display ticks; every new field implements `keyboard(key)`; the unit's own mixed-case
  texts; values with a unit through `props.unitFormat` (SET 8); every storage key starts with `KLN89.`; the KLN 90B's
  keys of the same aircraft are never read or written.
- Cells are counted 0 to 22, the page area is cells 7 to 22; a page row in a test is `pageRows(unit)[r]`, 16
  characters, cell 7 first.
- Behavior gets its test at the cheapest stage that sees it. Reviewers choose their own mutations.
- A bug found in the KLN 90B or in core code the KLN 90B runs goes to a GitHub issue (labels `bug`, `KLN 90B`, and
  `KLN 89` for core code), never fixed on the side. A KLN 89 bug is fixed on the side when cheap, else entered in the
  roadmap's "Known bugs of the KLN 89".
- American English; no counts of growing collections in prose (D-sizes such as 20, 26 and 25 are fixed by the design
  and may stay).
- The trainer record files (`docs/kln89-trainer-record.md`, `docs/kln89-trainer-data/2026-12-07/`) are uncommitted on
  purpose and go into the documents commit of Task 30; no earlier task stages them.
- Commands: `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`, `npm run typecheck` (all from the
  repository root); one render file from `kln89/`: `npx vitest run --project render test/render/<file>`. After a task
  that touches `klncore`, run all three test suites.

## Review Focus

1. **A V1 flight plan whose length is a multiple of 19** (a V1 plan of 19 waypoints, 228 characters, no trailer) must
   fail the strict parse and be wiped, never read as 12 nonsense V2 cells. Test: Task 1.
2. **A hung restore, then an edit of one plan, then a normal boot:** only the edited plan's slot changed; every other
   plan comes back. Test: Task 11.
3. **An edit of FPL 0 that changes the active leg (#551) while a cursor-scrolled view is shown:** the view returns to
   the auto-scroll once the cursor goes off. Test: Task 16.
4. **Deleting the waypoint that is the Direct To target from FPL 0:** the Direct To leaves the plan; the arrow leaves
   the list, no leg symbol shows, and the column shows `----` in every row (Leg mode). Test: Task 17.
5. **`Delete FPL?` on FPL 0 during a Direct To to a plan waypoint:** the Direct To stays, now off the plan; NAV 1 still
   shows it. Test: Task 18.

---

## Part A: the KLN 90B and the core

### Task 1: `fixes #575` drop the V1 format, read V2 strictly

**Files:**
- Create: `klncore/src/data/StoredIcao.ts`, `klncore/test/unit/data/StoredIcao.test.ts`
- Modify: `kln90b/src/settings/FlyOverTrailer.ts` (decode strict), `kln90b/src/settings/UserWaypointLoaderV2.ts`,
  `kln90b/src/settings/UserFlightplanLoaderV2.ts`, `kln90b/src/settings/UserWaypointPersistor.ts`,
  `kln90b/src/settings/UserFlightplanPersistor.ts`, `kln90b/src/settings/KLN90BUserSettings.ts` (`userDataFormat`
  default 2, its comment), `kln90b/src/KLN90BCore.ts` (comments of the conversion block)
- Delete: `kln90b/src/settings/UserWaypointLoaderV1.ts`, `kln90b/src/settings/UserFlightplanLoaderV1.ts`,
  `kln90b/test/unit/settings/UserWaypointV1.test.ts`, `kln90b/test/unit/settings/UserFlightplanLoaderV1.test.ts`
- Test: `kln90b/test/render/KLN90BCore.userDataConversion.test.ts` (rewritten as the wipe tests),
  `kln90b/test/unit/settings/FlyOverTrailer.test.ts`, `kln90b/test/unit/settings/UserFlightplanLoaderV2.test.ts`,
  `kln90b/test/unit/settings/UserWaypointV2.test.ts`, `kln90b/test/unit/settings/UserWaypointPersistor.test.ts`
- Docs (same commit, root CLAUDE.md "One commit per issue"): `kln90b/CLAUDE.md` (the line "never repurpose a key or
  break the V1 loaders" becomes V2 only, with #575), `kln90b/docs/architecture.md` ("Versioned user data formats": V1
  dropped, default 2, unparsable data wiped with `USER DATA LOST`; the trailer read strictly), `kln90b/test/README.md`
  (where it names the V1/V2 formats)

**Interfaces:**
- Produces (core): `export function parseIcaoStringV2(cell: string): IcaoValue | null` in `klncore/src/data/StoredIcao.ts`:
  the value when `cell` is a stored V2 ICAO string, else null. A ruling of the plan for "the form of a V2 ICAO string"
  (D2 anti-goals): length 19; the type letter one of `A`, `W`, `V`, `N`, `U`; the ident (cells 11 to 18) not blank; and
  `ICAO.valueToStringV2(ICAO.stringV2ToValue(cell)) === cell` (every field left-aligned and blank-padded as the SDK
  writes it). Shared with the KLN 89 (Task 12) and the store (Task 5).
- Produces (kln90b): `decodeFlyOverTrailer(trailer: string, legCount: number): boolean[] | null`, null when a non-empty
  trailer does not decode (wrong length, wrong count, a character outside base64); an empty trailer gives `legCount`
  falses.
- The strict user waypoint parse (a ruling of the plan, from the writer's widths in `UserWaypointPersistor`): the ICAO
  cell by `parseIcaoStringV2`, then, with `LL = [+-]\d{4}\.\d{2}[+-]\d{5}\.\d{2}`, the whole slot matches per type:
  `A`: `LL[+-]\d{5}[+-]\d{5}[-HS]([+-]\d{5})?`; `V`: `LL[+-]\d{3}\.\d{2}[+-]\d{2,3}`; `N`: `LL[+-]\d{4}\.\d`; `W`, `U`:
  `LL`. Anything else throws, so `restoreWaypoints()` throws before it adds a waypoint (the loader builds its list
  first, as now).
- The strict plan parse: `length % 19` is 0 or `2 + ceil(n / 6)` with `n = floor(length / 19)`; every cell passes
  `parseIcaoStringV2`; the trailer decodes. Anything else rejects `restoreAllFlightplan()`.

- [ ] **Step 1: Core tests** `describe('parseIcaoStringV2')`: `'A          KAAA    '` gives type A, ident KAAA;
  `'WK1        ABC     '` ident ABC region K1; `'UXX        A B     '` (a blank inside the ident, #343) gives `A B`;
  null for: `'A      KAAA VK1    '` (a V1 airport cut at 19), `'QK1        ABC     '`, `'W          '` (short), a
  blank ident `'WK1                '`, a leading blank in the ident `'WK1         ABC    '`.
- [ ] **Step 2: Trailer tests:** `decodeFlyOverTrailer('', 3)` is `[false, false, false]`; `'03E'` for 3 legs
  decodes as today; `'04E'` for 3 legs, `'03E!'` and `'03'` are null.
- [ ] **Step 3: Wipe tests** in `KLN90BCore.userDataConversion.test.ts`, replacing the conversion tests, with the real V1
  strings already in that file:
  - `it('wipes a V1 file of user waypoints and plans and posts USER DATA LOST (#575)')`: storage `{wpt0: 'WXX    USRA
    +4730.00-00815.50', fpl0: 'A      KAAA VK1    ABC  '}` (no `userDataFormat`): `messages(unit)` contains
    `'USER DATA LOST'`; `userWaypoints(unit)` is empty; `storedSetting(unit, 'wpt0')` and every `fpl0` to `fpl25` is
    `''`; `storedSetting(unit, 'userDataFormat')` is 2.
  - `it('wipes the V1 file of every waypoint kind (#575)')`: the storage of the existing "every kind" test (`wpt0` to
    `wpt4`, `fpl24`): the same assertions.
  - `it('wipes a V1 plan of 19 waypoints, whose length is a multiple of 19 (#575)')`: `fpl3` = 19 V1 cells of
    `'A      KAAA '` and `'VK1    ABC  '` alternating (228 characters): `USER DATA LOST`, `fplIdents` of FPL 3 empty,
    the slot `''`.
  - `it('keeps the user waypoints when only a plan slot is V1: the existing path of a failed plan restore')`: `wpt0` a V2
    slot (`savedUserWaypoints`), `fpl1` the V1 string: `USER DATA LOST`, the waypoint in the repository and in `wpt0`,
    every plan empty (pins Point 1's KLN 90B behavior).
  - `it('reads a V2 store with format 2 and posts nothing')`: `savedFlightplan(2, [kaaa, abc])` and a V2 user waypoint:
    both restored, no `USER DATA LOST`.
  - `it('posts nothing on a fresh install, and the format is 2 by default')`: no storage: no `USER DATA LOST`, no slot
    written.
  - `it('drops a waypoint the database lacks with WAYPOINT x DELETED, no parse failure')`: a V2 plan with a VOR not in
    `facilities`.
  - `it('wipes a V2 plan whose trailer does not decode')`: `fpl2` = one V2 cell + `'01!'`. Replace the
    characterization `'loads the legs en route when the trailer does not fit'` in `UserFlightplanLoaderV2.test.ts` by
    a rejection test.
  - `it('migrates a format-0 remark of a database airport after a wiped V1 file (#562)')`: the V1 storage plus a
    format-0 remark slot of `KAAA` (the slot format `RemarksManager`'s constructor reads): the remark is keyed by the
    V2 ICAO of the database `KAAA`. This holds D5.1's check: `migrate` searches by ident through the loader, needs no
    V1 waypoint, and stays unchanged.
- [ ] **Step 4:** `npm test -w klncore` and `npm test -w kln90b` — the new tests fail.
- [ ] **Step 5: Implement.** `parseIcaoStringV2`; strict `decodeFlyOverTrailer`; the strict parses above (the loaders
  throw an `Error` naming the slot); delete the V1 loaders and the format branches of both persistors (`restoreWaypoints`
  and `restoreAllFlightplan` read V2 only); `userDataFormat` default 2. `KLN90BCore`'s failed-restore path stays as it
  is: it already wipes, writes the empty state, sets the format 2 and posts `USER DATA LOST`. Update the docs listed.
- [ ] **Step 6:** `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`, `npm run typecheck` — pass.
- [ ] **Step 7: Commit** `fixes #575 The KLN 90B drops the V1 format of its user waypoints and flight plans and wipes stored data that does not parse as V2, posting USER DATA LOST`
  (with the trailer's strict read named in the body). For the close (Task 30): the release notes ask pilots to start
  2.3 once before the upgrade, and the wiki's FAQ on stored data needs the same note; neither is in the repository.

### Task 2: Cut the room logic

**Files:**
- Modify: `kln90b/src/services/FlightplanUtils.ts`, `kln90b/src/controls/FlightplanList.tsx`,
  `kln90b/src/pages/right/Apt7Page.tsx`, `kln90b/src/pages/right/Apt8Page.tsx`, `kln90b/src/pages/right/Ctr1Page.tsx`
- Test: `kln90b/test/unit/services/FlightplanUtils.test.ts` (arguments only)

**Interfaces:**
- Produces (still in `FlightplanUtils.ts`):
  `roomSteps(legs: KLNFlightplanLeg[], activeWaypoint: ActiveWaypoint, enRoute: number, procedure: number, keep: Facility | null = null): number[] | null`,
  `insertLegIntoFpl(fpl: Flightplan, activeWaypoint: ActiveWaypoint, idx: number, leg: KLNFlightplanLeg): void`,
  `deleteFrontLegs`, `mayAddWaypointBefore`, `isArcEnd` unchanged. `legsFit` takes `activeWaypoint.fpl0.sizes` in
  place of `KLN90B_FLIGHTPLAN_SIZES` (`roomSteps` is always about FPL 0's limits: its callers pass FPL 0's legs or FPL 0
  less a procedure). After the cut the five functions import nothing of `kln90b`.

- [ ] **Step 1:** Change the signatures; callers pass `this.props.memory.navPage.activeWaypoint`; the test's
  `navState(aw, …)` helper gives way to `aw`.
- [ ] **Step 2:** `npm test -w kln90b`, `npm run typecheck` — pass unchanged otherwise.
- [ ] **Step 3: Commit** `Cut the room logic of the KLN 90B's flight plans: the core's ActiveWaypoint and FPL 0's own sizes`

### Task 3: Move the room logic to the core

**Files:**
- Create: `klncore/src/data/flightplan/FlightplanEdit.ts`, `klncore/test/unit/data/flightplan/FlightplanEdit.test.ts`
- Modify: `kln90b/src/services/FlightplanUtils.ts` (keeps `moveArcEntry`, `procedureAirportIndex` and the re-export of
  `calcDistToDestination`), the five callers' imports, `klncore/testing/nav/fakeNav.ts`
- Test: `kln90b/test/unit/services/FlightplanUtils.test.ts` (the moved describes leave it)

**Interfaces:**
- Produces: `roomSteps`, `insertLegIntoFpl`, `deleteFrontLegs`, `mayAddWaypointBefore`, `isArcEnd` in
  `@klncore/data/flightplan/FlightplanEdit` with the signatures of Task 2, comments naming the KLN 90B's guide pages and
  KLN 89 C-1 and 4-5 beside them.
- Produces: `FakeNavOptions.sizes?: FlightplanSizes` (default the fake's `{enRouteLegs: 20, fpl0Legs: 35}`), so a core
  test builds FPL 0 at either unit's sizes.

- [ ] **Step 1:** Move the describes `insertLegIntoFpl`, `roomSteps …`, `mayAddWaypointBefore …` and the ones of
  `ActiveWaypoint after a leg is inserted …` that call `insertLegIntoFpl` to the core file, over `fakeNav` (its
  `state.activeWaypoint`, FPL 0 filled with `loadLegs`) and the core's builders. The KLN 90B's cases keep their
  values at sizes `{enRouteLegs: 30, fpl0Legs: 45}`. Add the KLN 89's:
  - `it('inserts the 20th waypoint into FPL 0 of the KLN 89 and refuses the 21st without room (KLN 89 4-5)')`;
  - `it('gives one step for a full FPL 0 of 20 with leg 19 to 20 active (the KLN 89 trainer, 2026-12-07)')`:
    `roomSteps(legs, aw, 1, 0)` equals `[1]`;
  - `it('is null for a full FPL 0 of 20 while waypoint 1 is the from waypoint of leg 1 to 2 (KLN 89 C-1, trainer 2026-12-07)')`;
  - `it('is null for a full FPL 0 of 20 during a Direct To to waypoint 1 (trainer 2026-12-07)')`;
  - `it('gives one step during a Direct To off the plan (trainer 2026-12-07)')`.
  The describes of `ActiveWaypoint.getDestination` stay in kln90b.
- [ ] **Step 2:** `npm test -w klncore` — the KLN 89 cases fail until the file exists; then move the code (git keeps
  the history only when the file moves whole: create `FlightplanEdit.ts` from the five functions, nothing else).
- [ ] **Step 3:** `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`, `npm run typecheck` — pass.
- [ ] **Step 4: Commit** `Move the room logic of the flight plans to the core`

### Task 4: Move the fly-over trailer to the core

Before the store (design order 3 then 4, changed by a ruling of the plan): the store of Task 5 imports the trailer, and
the core cannot import from `kln90b`, so the trailer moves first.

**Files:**
- Move: `kln90b/src/settings/FlyOverTrailer.ts` → `klncore/src/data/flightplan/FlyOverTrailer.ts`;
  `kln90b/test/unit/settings/FlyOverTrailer.test.ts` → `klncore/test/unit/data/flightplan/FlyOverTrailer.test.ts`
- Modify: the imports in `UserFlightplanLoaderV2.ts`, `UserFlightplanPersistor.ts`

**Interfaces:**
- Produces: `encodeFlyOverTrailer(flags: boolean[]): string` and `decodeFlyOverTrailer(trailer: string, legCount: number): boolean[] | null`
  in `@klncore/data/flightplan/FlyOverTrailer`.

- [ ] **Step 1:** `git mv` both files, fix the imports.
- [ ] **Step 2:** all three suites and the type check — pass.
- [ ] **Step 3: Commit** `Move the fly-over trailer of the stored flight plans to the core`

### Task 5: Cut the flight plan store

**Files:**
- Create: `kln90b/src/settings/FlightplanStore.ts` (from `Flightplanloader.ts`, `UserFlightplanPersistor.ts`,
  `UserFlightplanLoaderV2.ts`, which go), `kln90b/test/unit/settings/FlightplanStore.test.ts` (from
  `Flightplanloader.test.ts`, `UserFlightplanLoaderV2.test.ts`, `UserFlightplanPersistor.test.ts`, which go)
- Modify: `kln90b/src/KLN90BCore.ts`, `kln90b/src/services/KlnEfbLoader.ts` (no longer extends `Flightplanloader`),
  `kln90b/src/settings/KLN90BUserFlightplans.ts` (exports `KLN90B_DELETED_MESSAGES`)

**Interfaces** (exactly the API that moves in Task 6; the file imports only the SDK and the core):
```ts
export type FlightplanSlotSettingsTypes = { [slot: `fpl${number}`]: string };
export interface DeletedWaypointMessages {
    deleted(ident: string): Message;   //KLN 90B: new OneTimeMessage([`WAYPOINT ${ident} DELETED`])
    others(): Message;                 //KLN 90B: new OneTimeMessage(['OTHER WAYPOINTS DELETED'])
}
export interface FlightplanStoreOptions { count: number; sizes: FlightplanSizes; messages: DeletedWaypointMessages; }
export interface StoredFlightplans {
    legs: KLNFlightplanLeg[][];   //per plan, FPL 0 first; USER legs with their flyOver flag
    deleted: string[][];          //per plan: the idents cut past sizes.enRouteLegs first, then the missing ones, plan order
}
export function postDeletedMessages(handler: MessageHandler, idents: readonly string[], messages: DeletedWaypointMessages): void; //B-3: ten, then others()
export class FlightplanStore {
    constructor(bus: EventBus, facilityLoader: FacilityClient, handler: MessageHandler,
                settings: UserSettingManager<FlightplanSlotSettingsTypes>, options: FlightplanStoreOptions);
    read(): Promise<StoredFlightplans>;            //rejects when a slot does not parse (Task 1's rules); posts nothing
    createPlans(stored: StoredFlightplans | null): Flightplan[];  //options.count plans, empty for null; publishes nothing
    postDeleted(stored: StoredFlightplans): void;  //postDeletedMessages per plan
    persist(fpl: Flightplan): void;                //the USER legs as V2 cells + encodeFlyOverTrailer; also on every flightplanChanged
}
```
- The literal 30 becomes `sizes.enRouteLegs`, the literal 26 `count`. No `console.log` of every write (D5.3).
- `KLN90BCore`: `store.read()` replaces `restoreAllFlightplan()`; on success `store.postDeleted(stored)` right after it,
  then `createPlans(stored)`; on a rejection `createPlans(null)` and the existing failed path; `persist` replaces
  `persistFlightplan`. Count 26, `KLN90B_FLIGHTPLAN_SIZES`, `KLN90B_DELETED_MESSAGES`.
- `KlnEfbLoader` posts its deleted idents through `postDeletedMessages(this.messageHandler, fit.deleted, KLN90B_DELETED_MESSAGES)`.

- [ ] **Step 1:** Move the three test files' cases into `FlightplanStore.test.ts` over the new API, their assertions
  unchanged (messages, idents, flags, slots). The order of the messages of several plans is the plans' order now;
  where a KLN 90B test pinned another order, report it in the commit body.
- [ ] **Step 2:** `npm test -w kln90b` — fails (no module). Implement; delete the three source and three test files.
- [ ] **Step 3:** `npm test -w kln90b`, `npm run typecheck` — pass; the render tests of the boot, the EFB loader and the
  battery wipe unchanged.
- [ ] **Step 4: Commit** `Cut the KLN 90B's flight plan storage into one store with the sizes, the count and the messages passed in`

### Task 6: Move the flight plan store to the core

**Files:**
- Move: `kln90b/src/settings/FlightplanStore.ts` → `klncore/src/data/flightplan/FlightplanStore.ts`;
  its test → `klncore/test/unit/data/flightplan/FlightplanStore.test.ts`, rewritten over the core's
  `MemoryFacilityClient`, builders and a `DefaultUserSettingManager` of `fpl0` to `fpl25`
- Modify: imports in `KLN90BCore.ts`, `KlnEfbLoader.ts`, `KLN90BUserFlightplans.ts`

**Interfaces:** Task 5's API in `@klncore/data/flightplan/FlightplanStore`.

- [ ] **Step 1:** `git mv`, then add the KLN 89's cases with sizes `{enRouteLegs: 20, fpl0Legs: 35}` and messages
  `WPT ${ident} Deleted` / `Other WPTs Deleted`:
  - `it('keeps 20 legs of a longer stored plan and names the rest with the unit's message (KLN 89 B-3)')`: 22 cells →
    20 legs, `deleted` of that plan `['K20', 'K21']`;
  - `it('posts ten WPT x Deleted and then Other WPTs Deleted for eleven missing waypoints of one plan')`;
  - `it('reads 26 plans from fpl0 to fpl25 and creates 26 empty plans for null')`;
  - `it('posts nothing from read: a late answer the caller drops posts nothing')`: `read()` resolves with missing
    waypoints, the handler stays empty until `postDeleted`.
- [ ] **Step 2:** all three suites and the type check — pass.
- [ ] **Step 3: Commit** `Move the flight plan store to the core`

### Task 7: Move the fly-over rule and the procedures harness

**Files:**
- Move: `kln90b/src/services/FlyOverWaypoints.ts` → `klncore/src/data/navdata/FlyOverWaypoints.ts`;
  `kln90b/test/unit/services/FlyOverWaypoints.test.ts` → `klncore/test/unit/data/navdata/FlyOverWaypoints.test.ts`;
  `kln90b/test/harness/navdata/procedures.ts` → `klncore/testing/navdata/procedures.ts`
- Modify: `kln90b/src/controls/FlightplanListItem.tsx` and every kln90b test that imports `harness/navdata/procedures`
  (`@klncore/testing/navdata/procedures`); the core test drops its `MAX_USER_WAYPOINTS` import of kln90b for a literal
  limit

**Interfaces:** `isSidStarFlyOver(fix: Facility, facilityLoader: FacilityClient): Promise<boolean>` in
`@klncore/data/navdata/FlyOverWaypoints`; the comment cites KLN 90B 4-2..4-3 and KLN 89 4-3.

- [ ] **Step 1:** `git mv` the three files, fix imports.
- [ ] **Step 2:** all three suites and the type check — pass.
- [ ] **Step 3: Commit** `Move the fly-over rule of SID and STAR waypoints and the procedures test harness to the core`

### Task 8: Move the usage lookup

**Files:**
- Modify: `klncore/src/data/flightplan/FlightplanEdit.ts` (gains the function), `kln90b/src/services/TemporaryWaypointDeleter.ts`
  (the static method goes), `kln90b/src/pages/left/Oth3Page.tsx`, `kln90b/src/services/KlnEfbLoader.ts`
- Test: `klncore/test/unit/data/flightplan/FlightplanEdit.test.ts`

**Interfaces:** `findUsageInFlightplans(icao: IcaoValue, flightplans: readonly Flightplan[]): number | null` — the index
of the first plan in the array's order that holds the waypoint, null for none.

- [ ] **Step 1: Test** `describe('findUsageInFlightplans')`: a waypoint in FPL 3 and FPL 7 gives 3; in FPL 0 only gives
  0; in none gives null; another type of the same ident is no match.
- [ ] **Step 2:** move the method, change the three callers; all three suites and the type check — pass.
- [ ] **Step 3: Commit** `Move the lookup of the flight plan that holds a waypoint to the core`

### Task 9: Cut the column values of the D/T pages

**Files:**
- Create: `kln90b/src/data/flightplan/FlightplanColumn.ts`
- Modify: `kln90b/src/pages/right/Dt1FplPage.tsx`, `Dt2FplPage.tsx`, `Dt3FplPage.tsx` (each `calculateDisEte` goes)
- Test: `kln90b/test/render/pages/right/Dt1Page.test.ts`, `Dt2Page.test.ts`, `Dt3Page.test.ts` unchanged

**Interfaces** (the file imports only the SDK and the core):
```ts
export interface FlightplanColumnValue { dis: NauticalMiles | null; ete: Seconds | null; dtkMag: Degrees | null; }
export interface FlightplanColumnSources { nav: NavState; modeController: ModeController; magvar: KLNMagvar; groundspeed: Knots; }
/** Fills out[0..lastLeg] (objects reused; out grows once to the plan's length) */
export function flightplanColumn(fpl: Flightplan, sources: FlightplanColumnSources, lastLeg: number, out: FlightplanColumnValue[]): void;
```
The values are the three pages' calculation merged, each null where the KLN 90B shows nothing or dashes (D5.7); which
of the two is the page's own rule and stays in each page (`isAhead`, `should…BeVisible`), because the units differ
there (the KLN 89 dashes an off-plan Direct To in Leg mode, the KLN 90B blanks it; a ruling of the plan). FPL 0: null
before the active leg and with no active leg, null at and after the active leg while `nav.distToActive` is null; the
active leg `distToActive`, `eteToActive` and `modeController.getDtkOrObsMagnetic()`; later legs cumulative distance,
ETE `dis / groundspeed * 3600` only when `groundspeed > 2`, the leg's DTK magnetic at the previous waypoint's variation,
a leg to the same point copying the row before. A numbered plan: index 0 null, then cumulative distance and DTK, ETE
null. `lastLeg` is the highest index the caller shows: nothing past it is computed (D5.7, the cost rule).

- [ ] **Step 1:** Implement; each page calls it once per redraw with `lastLeg` = the largest visible index.
- [ ] **Step 2:** `npm test -w kln90b`, `npm run typecheck` — pass with the D/T tests unchanged.
- [ ] **Step 3: Commit** `Cut the values beside a flight plan's waypoints out of the KLN 90B's three D/T pages into one function`

### Task 10: Move the column values to the core

**Files:**
- Move: `kln90b/src/data/flightplan/FlightplanColumn.ts` → `klncore/src/data/flightplan/FlightplanColumn.ts`
- Create: `klncore/test/unit/data/flightplan/FlightplanColumn.test.ts`
- Modify: the three D/T pages' imports

**Interfaces:** Task 9's, in `@klncore/data/flightplan/FlightplanColumn`.

- [ ] **Step 1: Tests over `fakeNav`** (FPL 0 loaded, `tick()` until the engine has a leg; positions from
  `klncore/testing/flight/geo.ts`, expectations computed there, not by the function):
  - `it('gives the distance to go beside the active waypoint and cumulative distances after it')`;
  - `it('gives null before the active leg, the from waypoint included')`;
  - `it('gives null at and after the active leg while the navigation is flagged')`;
  - `it('gives the ETE only above 2 kt')` (2 kt null, 3 kt a value);
  - `it('gives the active leg's DTK beside the active waypoint and each later leg's own DTK')`;
  - `it('gives a numbered plan cumulative distances from its waypoint 1 and no ETE')`;
  - `it('copies the row before for a leg to the same point')`;
  - `it('computes nothing past lastLeg and reuses the objects of out')`: `out[5]` is the same object after a second
    call; with `lastLeg` 2 `out[3]` keeps what it held;
  - `it('handles FPL 0 of 20 legs at the KLN 89's sizes')`.
- [ ] **Step 2:** `git mv`, fix imports; all three suites and the type check — pass.
- [ ] **Step 3: Commit** `Move the values beside a flight plan's waypoints to the core`

---

## Part B: the KLN 89, session 10

### Task 11: The plans' storage and their restore at the boot

**Files:**
- Create: `kln89/src/settings/KLN89BUserFlightplans.ts`, `kln89/test/harness/flightplan.ts`,
  `kln89/test/render/Flightplans.test.ts`
- Modify: `kln89/src/settings/KLN89BUserSettingsSaverManager.ts`, `kln89/src/KLN89BCore.ts`,
  `kln89/src/data/VolatileMemory.ts`, `kln89/test/render/Storage.test.ts`

**Interfaces:**
- Produces in `KLN89BUserFlightplans.ts`: `export const KLN89B_FLIGHTPLAN_COUNT = 26;` (FPL 0 to FPL 25),
  `export type KLN89BUserFlightplanSettingsTypes = { [slot: `fpl${number}`]: string; flightplanFormat: number }`,
  `KLN89BUserFlightplanSettings.getManager(bus): DefaultUserSettingManager<KLN89BUserFlightplanSettingsTypes>` (slots
  default `''`, `flightplanFormat` 1), `export const KLN89B_DELETED_MESSAGES: DeletedWaypointMessages` (`WPT ${ident}
  Deleted`, `Other WPTs Deleted`, B-3).
- Produces: `KLN89BSettingSaveManager(bus, userSettings, remarkSettings, waypointSettings, flightplanSettings)`.
- Produces: `VolatileMemory` constructor `(nav: NavState, flightplans: readonly Flightplan[])`,
  `public readonly flightplans: readonly Flightplan[]` (created once, never replaced; `flightplans[0] ===
  nav.activeWaypoint.fpl0`).
- Produces in `KLN89BCore`: `private async restoreStoredData(settings, loader: KLNFacilityLoader, store: FlightplanStore | null): Promise<RestoredData>`
  replacing `restoreLastActiveWaypoint`, with
  `interface RestoredData { waypoint: Facility | null; plans: StoredFlightplans | null; plansUnparsable: boolean; hung: boolean }`:
  the last active waypoint and `store.read()` raced together against `HANG_TIME_MS`. Hung: `plans` null, the plans
  created empty and **nothing written** (D6.2; the store writes a slot only on a plan's `flightplanChanged`); the
  late answer and its messages are dropped. In time: `store.postDeleted(plans)` then `createPlans(plans)`. The boot
  order: user waypoints, then this, then `NavState` over `plans[0]`, then the remarks' `dropMissing`.
- Produces in the harness: `savedFlightplan(idx: number, legs: Facility[]): Record<string, string>` (the key
  `KLN89.TEST.profile_1.fpl${idx}`, V2 cells), `setFlightplan(props: PageProps, idx: number, legs: Facility[]): void`
  (`loadLegs` on `memory.flightplans[idx]`), `fplRow(cell7: string, number: number, ident: string, value: string): string`
  (16 cells: cell 7, the number right-aligned in 8 and 9, `:`, the ident in 11 to 15, two blanks, the value
  right-aligned in 18 to 22) and `blankEndRow(number: number): string` (`fplRow(' ', n, '_____', '')`).

- [ ] **Step 1: Render tests** in `Flightplans.test.ts`:
  - `it('saves FPL 0 and the numbered plans as V2 cells under KLN89. and restores them after a power cycle')`:
    `setFlightplan` FPL 0 and FPL 3, `powerCycleToFrame`: `unit.storage()['KLN89.TEST.profile_1.fpl3']` equals the
    joined `ICAO.valueToStringV2` cells; after a new `bootUnit` over that storage the idents of both plans are back.
  - `it('drops a waypoint the database no longer has with WPT xxxxx Deleted, the others kept')`.
  - `it('names ten missing waypoints of one plan and then Other WPTs Deleted')`.
  - `it('a fresh install has 26 empty plans, posts nothing and writes no slot')`.
  - `it('FPL 0 is the plan the engine flies')`: `props.memory.nav.activeWaypoint.fpl0 === props.memory.flightplans[0]`.
  - `it('a hung restore fails the self test and keeps the stored plans; a late answer changes nothing')`:
    `GatedFacilityClient` closed over a storage with FPL 2 and FPL 5, `waitForBoot: false`, advance `HANG_TIME_MS`:
    the Self Test page shows `Fail`, every plan empty; `open()`: still empty, no `WPT` message; `setFlightplan(props, 2, [x])`:
    only `fpl2` changed in `unit.storage()`, `fpl5` as stored; a new `bootUnit` over that storage restores FPL 5 and the
    edited FPL 2.
  - `it('keeps the plans over every power cycle, short and long')`: `powerCycleToFrame(unit, 6 * 60_000)`.
- [ ] **Step 2:** `Storage.test.ts`: `it('neither reads nor writes the KLN 90B's fpl keys of the same aircraft')`: storage
  with `TEST.profile_1.fpl1` (a KLN 90B V2 string): FPL 1 empty, the key unchanged, no `KLN89.` key holds it.
- [ ] **Step 3:** `npx vitest run --project render test/render/Flightplans.test.ts` — fails.
- [ ] **Step 4:** Implement. The store: `new FlightplanStore(bus, facilityLoader, messageHandler, flightplanSettings,
  {count: KLN89B_FLIGHTPLAN_COUNT, sizes: KLN89B_FLIGHTPLAN_SIZES, messages: KLN89B_DELETED_MESSAGES})`. FPL 0 is
  stored as the numbered plans are (D6.1).
- [ ] **Step 5:** `npm test -w kln89`, `npm run typecheck` — pass.
- [ ] **Step 6: Commit** `The KLN 89 keeps its 26 flight plans in its own storage and restores them at the boot under the hang limit`

### Task 12: Stored data that cannot be parsed: User Data Base Lost

**Files:**
- Modify: `kln89/src/settings/UserWaypointPersistor.ts`, `kln89/src/KLN89BCore.ts`
- Test: `kln89/test/render/Flightplans.test.ts`, `kln89/test/unit/settings/UserWaypointPersistor.test.ts` (if present;
  else the render file)

**Interfaces:**
- Produces: `UserWaypointPersistor.restore(): boolean` — parses every slot first (the ICAO by `parseIcaoStringV2`,
  region `XX`; latitude and longitude `-?\d{1,3}\.\d{7}` in range); on any slot that does not parse it adds nothing and
  returns false. A duplicate slot is still emptied with a warning, not a failure.
  `UserWaypointPersistor.wipe(): void` — removes every user waypoint from the repository and empties every slot (no
  sync write while it runs).
- The boot (D6.2, Point 1, settled: the KLN 89 does what the KLN 90B does): when `restore()` is false the plans are not
  read, and the boot runs `wipe()`, `createPlans(null)` and a `persist` of every plan; when only `plansUnparsable`, the
  user waypoints stay and the boot runs `createPlans(null)` and a `persist` of every plan. Both post
  `messageHandler.addMessage(new OneTimeMessage(['User Data Base Lost']))` (B-2). The remarks' `dropMissing` then runs
  as always, which drops the remarks of the wiped user waypoints and keeps the airports' (the KLN 90B's rule as it
  stands, D6.2).

- [ ] **Step 1: Tests:**
  - `it('a user waypoint slot that does not parse wipes the user waypoints and the plans and posts User Data Base Lost')`:
    storage `usr0` a good slot, `usr1` `'garbage'`, `fpl1` a good plan: the message list holds exactly
    `User Data Base Lost`; no user waypoint in the repository; every `usr` and `fpl` slot `''`.
  - `it('a plan slot that does not parse wipes the plans and keeps the user waypoints, as the KLN 90B does')`: `usr0` a
    good slot, `fpl4` the KLN 90B's V1 string `'A      KAAA VK1    ABC  '`, `fpl1` a good plan: `User Data Base Lost`
    once; the user waypoint in the repository and in `usr0`; every plan empty and every `fpl` slot `''`.
  - `it('keeps the remark of an airport and drops the remark of a wiped user waypoint')`.
  - `it('posts no User Data Base Lost for a fresh install and for good slots')`.
  - The existing test that a bad user waypoint slot is skipped with a warning changes to the wipe.
- [ ] **Step 2:** run — fails. **Step 3:** implement. **Step 4:** `npm test -w kln89`, `npm run typecheck` — pass.
- [ ] **Step 5: Commit** `The KLN 89 wipes stored user data that does not parse and posts User Data Base Lost`

### Task 13: The list's views and the column's texts, as pure functions

**Files:**
- Create: `kln89/src/controls/FlightplanView.ts`, `kln89/src/data/flightplan/FplColumn.ts`,
  `kln89/test/unit/controls/FlightplanView.test.ts`, `kln89/test/unit/data/FplColumn.test.ts`

**Interfaces:**
- `FlightplanView.ts` (the algorithm the trainer showed, Q3, Q4; a ruling of the plan):
  ```ts
  export const BLANK_END = -1;   //the blank end position n:_____
  export const EMPTY_ROW = -2;   //a row with nothing
  /** The sequence S the rows window over: [EMPTY_ROW if leadingEmpty], 0..n-1, [BLANK_END if room] */
  export function viewRows(n: number, rows: number, top: number, room: boolean, leadingEmpty: boolean): number[];
  export function autoTop(n: number, activeIdx: number, isDirectTo: boolean): {top: number, leadingEmpty: boolean};
  export function scrollTop(top: number, target: number, rows: number, direction: 1 | -1, n: number, room: boolean, leadingEmpty: boolean): number;
  ```
  `viewRows`: with `m = S.length`: `m <= rows` → S padded with `EMPTY_ROW`; else `top` clamped to `0..m-rows`; if
  `top + rows - 1 >= m - 1` the rows are `S[top..top+rows-1]`, else `S[top..top+rows-2]` and then the last waypoint
  (`n - 1`) pinned in the bottom row. `autoTop`: a plan leg active → `top = activeIdx - 1` (the from waypoint at the
  top); a Direct To to plan index k ≥ 1 → `k - 1`; to index 0 → `leadingEmpty` with top 0; nothing active or a Direct
  To off the plan → 0. `scrollTop` (the cursor moved to the position `target` of S): clockwise the cursor goes down to
  row `rows - 2`, then the window scrolls; counter-clockwise the cursor stays on row 0 and the window scrolls.
- `FplColumn.ts`:
  ```ts
  export type FplColumnChoice = 'dis' | 'ete' | 'eta' | 'dtk';
  export const FPL0_COLUMN: readonly FplColumnChoice[];      //['dis', 'ete', 'eta', 'dtk'] (KLN 89 4-13)
  export const NUMBERED_COLUMN: readonly FplColumnChoice[];  //['dis', 'dtk'] (4-4)
  export function nextChoice(choices: readonly FplColumnChoice[], current: FplColumnChoice): FplColumnChoice; //wraps
  export function columnLabel(choice: FplColumnChoice, obsMode: boolean, zoneCode: string): string; //'Dis','ETE',zone,'Dtk','OBS'
  export type CellKind = 'blank' | 'dashes' | 'value';
  export function fpl0CellKind(legIdx: number, activeIdx: number, isDirectTo: boolean, obsMode: boolean, flagged: boolean, entryFrom: number | null, choice: FplColumnChoice): CellKind;
  export function columnCells(choice: FplColumnChoice, kind: CellKind, value: FlightplanColumnValue | null, obsMag: number | null, unitFormat: UnitFormat, zoneNow: TimeStamp): string; //5 cells, 18 to 22
  ```
  `fpl0CellKind` (D7.8, Q5, Q7): a Direct To off the plan: `dashes` in Leg mode, `blank` in OBS mode; nothing active:
  `dashes`; `legIdx < activeIdx`: `blank`; `entryFrom !== null && legIdx >= entryFrom`: `dashes`; flagged and
  `legIdx >= activeIdx`: `dashes`; the `dtk` choice in OBS mode (shown `OBS`): `value` (the OBS course) at
  `activeIdx`, `dashes` elsewhere; else `value`. `columnCells`: `dis` whole units of SET 8 rounded
  (`unitFormat.distance`), right-aligned; `ete` NAV 1's `formatEte`; `eta` `hhmm` of `zoneNow` plus the ETE, `----`
  where the ETE is dashed; `dtk` `formatBearing3` + `\u00B0`; dashes `----` in cells 19 to 22 for every choice but ETE,
  whose dashes are `--:--` in 18 to 22 (Q5; a ruling of the plan for Dtk's dashes); blank five blanks.

- [ ] **Step 1: Tests** `viewRows` with the trainer's views (Q4) as cases: `(0,3,0,true,false)` → `[-1,-2,-2]`;
  `(2,3,0,true,false)` → `[0,1,-1]`; `(3,3,0,true,false)` → `[0,1,2]`; `(20,3,0,false,false)` → `[0,1,19]`;
  `(1,4,0,true,false)` → `[0,-1,-2,-2]`; `(2,4,0,true,false)` → `[0,1,-1,-2]`; `(3,4,0,true,false)` → `[0,1,2,-1]`;
  `(3,4,0,true,true)` → `[-2,0,1,2]`; `(20,4,0,false,false)` → `[0,1,2,19]`; `(20,4,16,false,false)` → `[16,17,18,19]`;
  `(20,4,2,false,false)` → `[2,3,4,19]` (q3-f0-or4); `(20,4,18,false,false)` → `[16,17,18,19]` (clamped, leg 19 to
  20); `(5,3,3,true,false)` → `[3,4,-1]`. `autoTop`: `(20,1,false)` → top 0; `(20,19,false)` → 18; `(3,0,true)` →
  leading empty; `(3,-1,true)` → 0. `scrollTop`: clockwise from top 0 with 20 waypoints and 4 rows to S position 3 →
  top 1; counter-clockwise from top 5 to S position 4 → 4.
- [ ] **Step 2: Tests** `FplColumn`: `nextChoice(FPL0_COLUMN, 'dtk')` → `'dis'`; `columnLabel('eta', false, 'GST')` →
  `'GST'`; `columnLabel('dtk', true, 'UTC')` → `'OBS'`; `fpl0CellKind` for every rule above (each with an input where
  the neighboring rule would answer differently); `columnCells('dis', 'value', {dis: 17.9,…})` → `'   18'`; km on SET 8
  (`17.9` nm → `'   33'`); `1006` → `' 1006'`; `ete` at 3780 s → `' 1:03'`, null → `'--:--'`; `eta` with zoneNow
  18:35 and ETE 240 s → `' 1839'`; `dtk` 93.4 → `'  93\u00B0'`; dashes → `' ----'`.
- [ ] **Step 3:** run — fails. **Step 4:** implement. **Step 5:** `npm test -w kln89`, `npm run typecheck` — pass.
- [ ] **Step 6: Commit** `The rules of the KLN 89's flight plan views and of its column, as pure functions`

### Task 14: The flight plan pages with the cursor off

**Files:**
- Create: `kln89/src/controls/FlightplanList.tsx`, `kln89/src/controls/FlightplanRow.tsx`, `kln89/src/pages/FplPage.tsx`,
  `kln89/test/render/pages/FplPage.test.ts`
- Modify: `kln89/src/pages/PageTrees.ts` (`FPL: [Fpl0Page, ...NUMBERED_FPL_PAGES]`), `kln89/src/data/VolatileMemory.ts`
  (`fplColumn`), the render tests that assert the FPL placeholders (`PageSelection.test.ts` and others the type check
  or the run names)

**Interfaces:**
- `VolatileMemory.fplColumn: { fpl0: FplColumnChoice; numbered: FplColumnChoice }`, both `'dis'` at every power-on
  (4-13; D7.9: the numbered plans share one).
- `FlightplanList` (a `Field` with stops inside it, D7): constructor
  `(props: PageProps, options: FlightplanListOptions)` with
  ```ts
  export interface FlightplanListOptions {
      fpl: Flightplan;
      rows: 3 | 4;                                   //list rows: 3 under a numbered plan's header, 4 on FPL 0
      choices: readonly FplColumnChoice[];
      choice: { get(): FplColumnChoice; set(choice: FplColumnChoice): void };
      autoView: 'activeLeg' | 'firstWaypoints';      //D7.2
      live: boolean;                                 //leg symbols, the arrow and the live values (FPL 0)
  }
  ```
  Public for the pages: `tick(blink)`, `render()`, `topRowIdx(): number` (the S position of the top visible row),
  `cursorLeg(): number | null` (the plan index under the cursor), and the stop API Tasks 15 to 17 add.
- `FplPage` (abstract, `pageType = 'FPL'`), `Fpl0Page` (`pageNumber = 0`), `NumberedFplPage` (`pageNumber` 1 to 25),
  `NUMBERED_FPL_PAGES: readonly (new (props: PageProps) => NumberedFplPage)[]` — one subclass per slot, so the default
  `slotClass()` tells them apart (D7).
- `FlightplanRow` renders one list row in cells 7 to 22: cell 7 symbol, number, `:`, ident, value (D7.1); dark/lit by
  classes only.

- [ ] **Step 1: Render tests** (`FplPage.test.ts`, test database waypoints, expected distances from `harness/geo.ts`):
  - `it('an empty numbered plan shows Copy FPL 0? and the blank row 1 with the label')`: rows `'Copy FPL 0?     '`,
    `'  1:_____   >Dis'`, blanks.
  - `it('a numbered plan of two shows both and the blank end')`: `'Use? Inverted?  '`, `fplRow(' ',1,'BAE','')` with
    `>Dis` over the value (`'  1:BAE     >Dis'`), `fplRow(' ',2,'C29',' 55')` style with the computed distance,
    `blankEndRow(3)`.
  - `it('a numbered plan of three shows all three, no blank end')`; `it('a numbered plan of 20 shows 1, 2 and 20')`
    (Q4).
  - `it('FPL 0 with one, two and three waypoints shows the blank end under them')` (`2:_____`, `3:_____` in row 2,
    `4:_____` in row 3; Q4).
  - `it('FPL 0 follows the active leg: the from waypoint on top with leg-from, the to waypoint under it with leg-to')`:
    20 waypoints, leg 1 to 2 active: rows `fplRow('\u250C',1,…)` with `>Dis`, `fplRow('\u2514',2,…,dis)`, row 3, row 20.
  - `it('FPL 0 with leg 19 to 20 shows 17 to 20')`; `it('FPL 0 scrolls with the sequencing')`: sequence by
    `activeWaypoint.sequenceToNextWaypoint()`, one display tick: the new from waypoint on top.
  - `it('FPL 0 during a Direct To to waypoint 1: row 0 empty but the label, the arrow on waypoint 1, no leg symbols')`:
    `'            >Dis'`, `fplRow('\u25B6',1,…)` (Q4 `q8-b4`).
  - `it('FPL 0 during a Direct To off the plan shows from waypoint 1, no symbol, and ---- in every row')`.
  - `it('no leg symbol while the navigation is flagged')` (`loseFix`; flagged = `nav.distToActive === null`, a ruling).
  - `it('the column of FPL 0: nothing before the active waypoint, the distance to go beside it, cumulative after it')`;
    `it('in km on SET 8')`.
  - `it('the inner knob with the cursor off pages FPL 0 to FPL 25 and back to FPL 0')`.
- [ ] **Step 2:** run — fails. **Step 3:** implement (the list computes the column with the core's `flightplanColumn`
  once per display tick, `lastLeg` the largest visible index; the auto view by `autoTop` in every display tick while the
  cursor is off and no cursor scroll is kept, Task 16). **Step 4:** `npm test -w kln89`, `npm run typecheck` — pass.
- [ ] **Step 5: Commit** `The KLN 89's flight plan pages with the cursor off: the rows, the leg symbols, the column and the auto-scroll of FPL 0`

### Task 15: The column with the cursor on the label

**Files:**
- Modify: `kln89/src/controls/FlightplanList.tsx`
- Test: `kln89/test/render/pages/FplPage.test.ts`

**Interfaces:** the label is a stop of the list; CLR there steps `options.choice` by `nextChoice`; the inner knob on
the `eta` choice steps `props.timezones` by one, wrapping as SET 2's zone field does; on the other choices it does
nothing; the look is a data field's (`showFieldLook(…, CursorLook.UnderlineStaysLit)`), the `>` steady (D7.3, Q2).
`keyboard('Delete')` is CLR there (Delete reaches the field as CLR through `KLN89BCore`; the field's `keyboard` returns
false for letters).

- [ ] **Step 1: Tests:** `it('CLR on the label cycles Dis, ETE, UTC, Dtk and back on FPL 0')`; `it('in OBS mode the
  fourth choice reads OBS')` (`props.modeController.switchToEnrObsMode()` after a Direct To; the engine's state only,
  D2); `it('a numbered plan cycles Dis and Dtk, and all numbered plans share the choice')`; `it('the choice survives a
  page change and is Dis after a power cycle')`; `it('the inner knob on the ETA label steps the zone to GST and back,
  the cursor on the label')` (SET 2's zone is `GST` after one click right); `it('the inner knob does nothing on Dis')`;
  `it('the label under the cursor: > steady, the name dark on the dark tick, the underline lit')` (`flashLooks`);
  `it('values of every choice at a groundspeed')`: ETE and ETA beside the active and a later waypoint, `--:--` and
  `----` at 0 kt (Q5); `it('Dtk beside the active waypoint is the active leg's DTK (#297)')`; `it('OBS beside the
  active waypoint, ---- beside the others')`; `it('an off-plan Direct To in OBS mode: every value blank')` (Q7).
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The column of the KLN 89's flight plans: its choices by CLR, the zone of the ETA by the inner knob`

### Task 16: The cursor and the outer knob on the flight plan pages

**Files:**
- Modify: `kln89/src/controls/FlightplanList.tsx`, `kln89/src/pages/FplPage.tsx`
- Test: `kln89/test/render/pages/FplPage.test.ts`

**Interfaces:**
- `FplPage.cursorPressed()`: on (D7.3): a numbered plan with waypoints on `Use?`; an empty numbered plan on the blank
  row 1 (also right after `Delete FPL?`); FPL 0 with waypoints on the label (also scrolled, also during an off-plan
  Direct To); an empty FPL 0 on the blank row 1. Again: off.
- The outer knob walks the stops, never wraps (#218): numbered `Use?`, the whole header, then the list; FPL 0 the list
  only (the mode field `Leg` before it is session 13's). Inside the list: the top visible row, the label, then the
  further rows, the last waypoint, the blank end position (when shown). The window follows `scrollTop`.
- A view the cursor scrolled stays when the cursor goes off and on (Q2) until the active leg changes: the list keeps
  the `getActiveLeg()` instance and `isDctNavigation()` it saw when the cursor scrolled, and a difference in a display
  tick returns it to the auto view (D7.2; a ruling of the plan for "the builder's call").

- [ ] **Step 1: Tests:** `it('CRSR on FPL 0 with waypoints goes to the label, on an empty FPL 0 to the blank row 1')`
  (Q2 rows with the mask); `it('CRSR on a numbered plan goes to Use?, on an empty one to the blank row 1')`;
  `it('the outer knob on FPL 0: row 1, the label, row 2 … row 20, and no wrap at either end')`;
  `it('clockwise the cursor goes down to screen row 2, then rows 0 to 2 scroll and row 3 keeps waypoint 20')`
  (`q3-f0-or4`: rows 3, 4, 5, 20, the cursor on 5); `it('counter-clockwise from 6 with 5 on top: the label, then 5,
  then 4')`; `it('the numbered plan: Use?, the whole header, row 1, the label, row 2 … the last')` (q3-n-or5 rows);
  `it('a scrolled view stays when the cursor goes off and on')`; `it('a scrolled view returns to the auto-scroll when
  the active leg changes')` — by a sequencing, and (Review Focus 3) by an edit of FPL 0 that makes #551 activate
  another leg; `it('the page shows afresh, unscrolled, after a page change')` (D7.9); `it('keyboard: Home and End walk
  the stops')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The cursor and the outer knob on the KLN 89's flight plan pages, with the scroll the trainer showed`

### Task 17: Entering and deleting waypoints, and a full plan

**Files:**
- Create: `kln89/src/pages/FplMakeRoomPage.tsx`
- Modify: `kln89/src/controls/FlightplanRow.tsx`, `kln89/src/controls/FlightplanList.tsx`,
  `kln89/src/controls/editors/WaypointEditor.tsx`
- Test: `kln89/test/render/pages/FplPage.test.ts`, `kln89/test/render/pages/FplMakeRoomPage.test.ts`,
  `kln89/test/render/controls/editors/WaypointEditor.test.ts` (or where the editor's tests are)

**Interfaces:**
- `WaypointEditorOptions.closed?: () => void` — told when an entry or its approval or creation ends without a
  waypoint (CLR, CRSR, the approval's CLR, the creation's CLR); not after `entered` (a ruling of the plan: the row
  must drop its entry row, #310).
- The row's ident field is a `WaypointEditor` with `approval: true`, `unknown: 'creation'`, `duplicates` by
  `MainPage.selectDuplicateWaypoint` (D7.4). Append and insert go through `insertLegIntoFpl(fpl, activeWaypoint, idx,
  leg)` (FPL 0) or `fpl.insertLeg(idx, leg)` (a numbered plan); delete through `fpl.deleteLeg(idx)`.
- `class FplMakeRoomPage extends FourLinePage` — `constructor(props: PageProps, mainPage: MainPage, onContinue: () => void, onCancel: () => void)`;
  rows `' Delete 1 Wpt   '`, `' to Make Room   '`, `'in Flight Plan  '`, `'  Continue?     '` (`Continue?` a `Button` in
  cells 9 to 17, the cursor on it); ENT runs `onContinue`, CLR and CRSR `onCancel`, the knobs do nothing and keep it
  (`innerLeft`…`outerRight` return true); no timeout (Q1, #385). Pushed on the page stack; popped by itself
  (`popPage(this)`).
- The full plan (D7.7, a ruling for Point 3): the first inner-knob click on a row of a plan that has no room, before any
  character. FPL 0: `roomSteps(fpl.getLegs(), activeWaypoint, 1, 0)`; null → `showScratchpad(bus, ['Fpl Is', 'Full'])`
  and nothing else; otherwise the question, whose ENT runs `deleteFrontLegs(fpl, steps[0])` and opens the entry row on
  the same waypoint (one row up) **with the click that asked applied** (the SET 5 character and its fill-in; the
  trainer's "last ident used" was that fill-in). A numbered plan: always the question, and ENT deletes waypoint 1.
- The delete question `Del XXXXX ?` (D7.5): `Del` 7 to 9, the ident 11 to 15, `?` in cell 17 (#318; the value stays
  in 18 to 22), a prompt (`Button` look); ENT deletes and the cursor goes to the waypoint that moved up (#242); CLR
  drops it; the outer knob drops it and moves on (#317); the inner knob drops it and opens an entry in front (#317 b).

- [ ] **Step 1: Tests:** `it('append: the inner knob on the blank end opens the entry with the SET 5 character and its
  fill-in, ENT ENT adds the waypoint, the cursor on the new blank end (4-2, #374)')`; `it('CLR during the approval
  returns to the blank end with the cursor on it (#310)')`; `it('insert: the inner knob on a row opens an entry row in
  front of it and moves the rest down; ENT ENT inserts, the cursor on the waypoint after it; the view does not jump
  (#319)')`; `it('the entry row and the rows after it show ---- while it is open')`; `it('an unknown ident creates a
  user waypoint through the creation page; CLR there drops the entry row')`; `it('keyboard mode types an ident into the
  blank end and ENT ENT appends')`; `it('every change reaches the engine: an insert into FPL 0 behind the aircraft
  activates the nearest leg (#551) and is stored')`; `it('delete: CLR shows Del XXXXX ? with the value kept, ENT deletes,
  the cursor on the waypoint that moved up')`; `it('the outer knob drops the delete question and moves on (#317)')`;
  `it('the inner knob on the question opens an entry in front of the waypoint (#317 b)')`; `it('a full FPL 0 has no blank
  end (#241)')`; `it('a full FPL 0 with waypoint 1 the from waypoint refuses with Fpl Is / Full in reverse over status
  rows 2 and 3, plan, cursor and page unchanged')` and the same `during a Direct To to waypoint 1`; `it('a full FPL 0
  with leg 19 to 20 asks the make-room question; ENT deletes waypoint 1 and opens the entry row')`; `it('a full numbered
  plan always asks')` (also during a Direct To: Point 3); `it('CLR and CRSR cancel the question with the plan unchanged
  and the cursor kept; the knobs do nothing')`; (Review Focus 4) `it('deleting the Direct To target from FPL 0 leaves an
  off-plan Direct To: no arrow, no leg symbol, ---- in every row')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `Entering and deleting the waypoints of the KLN 89's flight plans, and a full plan`

### Task 18: The plan commands and the look of the prompts

**Files:**
- Modify: `kln89/src/pages/FplPage.tsx` (a header field of its own), `kln89/src/controls/Button.tsx` (its comment: the
  page-area prompt's look is now checked, the trainer 2026-12-07)
- Test: `kln89/test/render/pages/FplPage.test.ts`

**Interfaces:**
- `NumberedFplHeader` (a `Field`, in `FplPage.tsx`): one field with two stops on a plan with waypoints, `Use?` and the
  whole `Use? Inverted?`, drawn as two elements (`Use?` in 7 to 10, ` Inverted?` in 11 to 20) so no two elements share
  a cell; `Copy FPL 0?` (7 to 17) on an empty plan; `Delete FPL?` (7 to 17) during the question. Each a prompt: dark as
  a whole on the dark tick, its underline too; while only `Use?` flashes, `Inverted?` stays lit without underline
  (D7.10, the report's Follow-up 1). Enter accepted, so the Ent prompt flashes.
- `Delete FPL?` (D7.6): CLR with the cursor off turns the cursor on onto `Delete FPL?` in row 0; the rows move down one
  (FPL 0: the label to row 1). ENT `fpl.delete()` and the cursor off; CLR, CRSR or a knob drop the question and are
  consumed (a ruling of the plan for "any other key").
- `Copy FPL 0?`: ENT `fpl.load(flightplans[0])`, the cursor off (Q9). `Use?`: `flightplans[0].load(fpl)`; `Use?
  Inverted?`: `flightplans[0].loadInverted(fpl)`; then `props.modeController.onFpl0Replaced()` and
  `mainPage.showFirstPage('FPL')` with the cursor off (D7.11).

- [ ] **Step 1: Tests:** `it('Copy FPL 0? copies FPL 0's waypoints, the header becomes Use? Inverted? and the cursor goes
  off')`; `it('Use? makes FPL 0 the plan and shows FPL 0 with the cursor off; a later edit of FPL 0 leaves the numbered
  plan unchanged (4-5)')`; `it('Use? Inverted? loads the plan reversed, drops a Direct To and activates the nearest leg
  (#503, #538)')`; `it('in OBS mode Use? keeps the active waypoint')`; `it('Delete FPL? on a numbered plan: the rows move
  down, ENT empties the plan')`; `it('Delete FPL? on FPL 0 with a plan leg active leaves nothing active')` (Q8: status
  `--.-nm`); (Review Focus 5) `it('Delete FPL? on FPL 0 during a Direct To to a plan waypoint keeps the Direct To, off
  the plan')`; `it('CLR on Delete FPL? drops it, and so does a knob, which does nothing else')`; `it('the prompts go dark
  as a whole on the dark tick, underline too; Inverted? stays lit while Use? flashes')` (`flashLooks`, the mask);
  `it('keyboard: Enter on Use? and Delete on the cursor-off page')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The commands of the KLN 89's flight plans: copy, use, use inverted, delete`

### Task 19: The waypoint type page

**Files:**
- Create: `kln89/src/pages/WaypointTypePage.tsx`, `kln89/test/render/pages/WaypointTypePage.test.ts`
- Modify: `kln89/src/controls/FlightplanRow.tsx`

**Interfaces:**
- `class WaypointTypePage extends FourLinePage` with
  `static ask(props: PageProps, mainPage: MainPage, fix: Facility, number: number): Promise<boolean | null>` — true for
  `SID/STAR?`, false for `En Route?`, null for CLR (a call, D15). Rows from figure 4-6 (the builder reads the figure in
  the reference library and writes the cells into the page's comment): row 0 `XXXXX used as`, row 1 the number and
  `1 En Route?`, row 2 `2 SID/STAR?`; the cursor on the first choice; the outer knob picks; ENT confirms.
- The row asks after the approval's ENT when `isSidStarFlyOver(fix, props.facilityLoader)` (the core's, Task 7) and
  stores the leg with `flyOver: true` for `SID/STAR?`.

- [ ] **Step 1: Tests** (a terminal fix `ZNAMD` of `LSZH` and an airport `LSZH` with a STAR that flies over it, built
  with `@klncore/testing/navdata/procedures`): `it('asks for a SID/STAR fly-over fix after the second ENT, the cursor on
  1 En Route?')` (row texts as the figure gives them); `it('SID/STAR? stores the leg as a fly-over, kept in the slot's
  trailer')` (the slot ends with `encodeFlyOverTrailer`); `it('En Route? stores a plain leg')`; `it('CLR drops the
  entry')`; `it('a fix no procedure flies over is not asked about')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The KLN 89 asks how a SID or STAR fly-over waypoint entered into a plan is flown`

### Task 20: The ACT pages

**Files:**
- Create: `kln89/src/pages/ActPage.tsx`, `kln89/test/render/pages/ActPage.test.ts`
- Modify: `kln89/src/pages/WaypointPage.tsx`, `AptPage.tsx`, `VorPage.tsx`, `NdbPage.tsx`, `IntPage.tsx`, `UsrPage.tsx`
  (constructors and row 0), `kln89/src/pages/PageTrees.ts` (`ACT: [ActPage]`), `kln89/src/pages/PageTreeController.ts`,
  `kln89/src/pages/FourLinePage.tsx`

**Interfaces:**
- `export interface ActContext { own: WaypointPageState; number: number | null }` (in `WaypointPage.tsx`). Every
  waypoint page class takes it as a last optional constructor parameter `act: ActContext | null = null`; with it the
  page reads `own` (the `ownState` path), its ident cells and rank field are read-only (no cursor stop), and row 0 is
  the ACT row, drawn by `protected rowZero(plain: VNode): VNode` in the base, which every page's render uses for its row
  0 in place of `{this.arrowCell()}{ident…}`. The ACT row (a ruling of the plan from the report's Q6 and the guide's
  4-11 summary): cell 7 the arrow while the waypoint is the active one, the number right-aligned in 8 and 9, cell 10
  blank, the ident in 11 to 15, cells 16 to 22 `protected abstract actValue(facility): string` of the type base (APT
  the elevation as APT 1 formats it, VOR and NDB the frequency right-aligned to 22, INT `I` and USR `U` in cell 18).
- `class ActPage extends FourLinePage` (`pageType = 'ACT'`, `get pageNumber(): number | null` = `currentPage + 1`, null
  with nothing active): builds the active waypoint's page for `currentPage` over an `ActContext` of its own;
  `numPages` = the type's pages; `scanLeft()`/`scanRight()` step through FPL 0 in plan order, all waypoints, wrapping both
  ways, an off-plan Direct To target between the last waypoint and waypoint 1 (Q6); `shownWaypoint()` and
  `shownFplIdx(): number | null` (the copy shown, #493); `showsActiveWaypoint()`. Nothing active: no message; the text
  of the guide's 4-11 figure if it has one, else `No Active` / `Waypoint` centered in rows 1 and 2 (a call of the plan,
  goes to the calls of the session).
- `FourLinePage.shownFplIdx(): number | null` — default null.
- `PageTreeController.moveSubpage`: in a type with one slot (ACT) the screens wrap (a ruling of the plan: the pushed
  inner knob walks the scanned waypoint's pages and wraps, D9).

- [ ] **Step 1: Tests:** `it('ACT shows ACT 1 of the active waypoint with its number and the arrow')` (an airport of
  FPL 0: row 0 `'\u25B6 2 KHEL …'` style with the elevation; a VOR, an NDB, an INT `I`, a user waypoint `U`);
  `it('the inner knob walks the type's pages and wraps')`; `it('the pulled inner knob scans FPL 0 from 20 to 1 and
  back, the waypoints before the active one included')`; `it('an off-plan Direct To target has no number and stands
  between the last waypoint and waypoint 1')`; `it('selecting ACT again after a scan shows ACT 1 of the active waypoint
  (#552)')`; `it('a shown ACT page does not follow a sequencing (#491)')`; `it('no ident cell takes the cursor; the
  remark of ACT 6 can be edited (#546)')`; `it('the ACT pages change no type's state')` (APT's `memory.aptPage`
  unchanged); `it('nothing active: the placeholder text and no message (#293)')`; `it('the page id reads ACT+1 for an
  airport')` (pageId with more screens).
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The KLN 89's ACT pages over FPL 0`

### Task 21: OTH 4: the plan number and the refusal

**Files:**
- Modify: `kln89/src/pages/Oth4Page.tsx`, `kln89/src/pages/WaypointListPage.tsx` (its comment "Not built yet")
- Test: `kln89/test/render/pages/Oth4Page.test.ts`

**Interfaces:** `rowText` puts `findUsageInFlightplans(icao, memory.flightplans)` (Task 8) in cell 19 (`0` for FPL 0,
the lowest plan, #253), the active arrow winning the cell; `refusal` gives `['Active', 'Wpt']` first, then
`['Used', 'In Fpl']` for a waypoint a plan holds (3-65, C-1; the scratchpad, 5 s, Point 2); `subscribe` also hears
`flightplanChanged`.

- [ ] **Step 1: Tests:** `it('shows the number of the lowest plan that holds the user waypoint in cell 19')` (FPL 3
  and FPL 7 → `3`; FPL 0 → `0`); `it('the arrow wins cell 19 for the active waypoint')`; `it('CLR on a waypoint a plan
  holds shows Used / In Fpl and asks nothing; the row and the cursor stay')`; `it('Active / Wpt comes first for the
  active waypoint in a plan')`; `it('the number follows a plan edit while OTH 4 shows')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `OTH 4 shows the flight plan that holds a user waypoint and refuses to delete it`

### Task 22: NAV 3's ETA names the destination

**Files:** Modify `kln89/src/pages/Nav3Page.tsx`; test `kln89/test/render/pages/Nav3Page.test.ts`.

**Interfaces:** the ident is `activeWaypoint.getDestination()` (D12); the ETA is the clock in SET 2's zone plus
`nav.eteToDest` (the engine's ETE to that destination; a ruling of the plan, so that the time belongs to the name),
dashed as now.

- [ ] **Step 1: Tests:** `it('names the last waypoint of FPL 0 while a plan leg is active')`; `it('also during a Direct
  To to a waypoint of the plan')`; `it('names the target of a Direct To off the plan')`; `it('the ETA is the time at the
  destination')` (from `fromTo` along the legs and the groundspeed).
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `NAV 3's ETA names the destination of FPL 0`

### Task 23: STOP POINT — session 10 complete

- [ ] **Step 1:** `npm run typecheck`, `npm test` (all projects), `npm run build` — all pass. Search `kln89/src`,
  `kln89/test`, `klncore/src` for characters above U+007F (Node script) — none outside comments of the font.
- [ ] **Step 2:** Check D2's goals of session 10's part against the commits: every goal has its task.
- [ ] **Step 3:** **The session may end here.** If it does, run Task 29 and Task 30 for session 10 alone: the roadmap
  marks block 10 done and keeps block 11 as it is (D1), and "Left for later" keeps session 11's entries. Otherwise go
  on with Part C.

---

## Part C: the KLN 89, session 11

### Task 24: SET 4, turn anticipation

**Files:** Create `kln89/src/pages/Set4Page.tsx`, `kln89/test/render/Set4Page.test.ts`; modify `PageTrees.ts` (`SET`
slot 4).

**Interfaces:** `Set4Page` (slot SET 4): `Turn` / `Anticipation` / a `KnobSelect` of `Enabled` and `Disabled` writing
the core setting `turnAnticipation` (true by default); the cells and the case from the guide's figure on 4-10 (the
builder reads it and writes them into the page's comment and the test), as `Set8Page` builds its selects.

- [ ] **Step 1: Tests:** `it('shows Enabled by default')`; `it('the inner knob on the select sets Disabled and the
  engine stops anticipating')` (`userSettings.getSetting('turnAnticipation').get()` false); `it('kept over a power
  cycle')`; `it('keyboard mode')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `SET 4 of the KLN 89: turn anticipation`

### Task 25: NAV 1's line for a plan leg

**Files:** Modify `kln89/src/pages/Nav1Page.tsx`; test `kln89/test/render/pages/Nav1Page.test.ts`.

**Interfaces:** row 0 for a plan leg: the from ident, the leg symbol, the to ident (`KBGR  KAUG`, 3-36; the cells from
the guide's figures and the trainer record, in the page's cell comment); a Direct To as now; the arrow before the to
ident flashes during the alert as now.

- [ ] **Step 1: Tests:** `it('shows the from ident, the leg symbol and the to ident for a plan leg')`; `it('shows the
  Direct To symbol for a Direct To to a plan waypoint')`; `it('the arrow flashes during the alert before a turn')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `NAV 1 of the KLN 89 shows the active leg of the flight plan`

### Task 26: The course message at a turn

**Files:** Modify `kln89/src/data/CourseMessage.ts`; test `kln89/test/render/CourseMessage.test.ts`.

**Interfaces:** in `tick()`, after the engine: in Leg mode, when `nav.legChangeDtkDelta !== null` and
`Math.abs(nav.legChangeDtkDelta) > 5` (`COURSE_CHANGE_DEG`), post `GPS Course is nnn\u00B0` with the new DTK (B-3, D11.3);
the posted message replaces an unread one as now. Not in OBS mode.

- [ ] **Step 1: Tests:** `it('posts GPS Course is at a sequencing that turns the DTK by more than 5 degrees')`; `it('posts
  nothing for a turn of 4 degrees')`; `it('posts nothing in OBS mode')`; `it('a second turn before the first message is
  read replaces it')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The KLN 89's course message at a turn of the flight plan`

### Task 27: Direct To with a plan

**Files:** Modify `kln89/src/pages/DirectToPage.tsx`, `kln89/src/pages/FplPage.tsx`, `kln89/src/controls/FlightplanList.tsx`;
tests `kln89/test/render/pages/DirectToPage.test.ts`, `FplPage.test.ts`, `ActPage.test.ts`.

**Interfaces:**
- `Fpl0Page.shownWaypoint()`: the waypoint under the cursor on a waypoint row, else null; `shownFplIdx()`: its index.
- `DirectToPage`: the default is `beneath.shownWaypoint()` with `beneath.shownFplIdx()` kept beside it; flying the
  default unchanged with an index calls `activeWaypoint.directToFlightplanIndex(from, idx)` (3-33, #493; ACT's copy,
  D9), anything else `directTo(from, facility)` as now.
- The arrow on FPL 0 flashes during the waypoint alert (4-10), dark on the dark tick by class.

- [ ] **Step 1: Tests:** `it('D-> on FPL 0 with the cursor on waypoint 3 defaults to it and flies that copy; the plan
  continues after it')` (`getActiveFplIdx()` 2, then sequencing goes to 3); `it('the plan holds the waypoint twice:
  the copy under the cursor is flown')`; `it('D-> on an ACT page flies the copy with the number shown (#493)')`; `it('ENT
  on a blank Direct To field returns to the plan's nearest leg by 3-35')` (FPL 0 with legs: `getActiveFplIdx()` the
  nearest leg, not nothing — the entry of "Left for later"); `it('the arrow on FPL 0 flashes during the alert')`.
- [ ] **Step 2–4:** run, implement, `npm test -w kln89` and the type check — pass.
- [ ] **Step 5: Commit** `The KLN 89's Direct To to a waypoint of FPL 0 and its return to the plan`

### Task 28: The flight tests of the flight plan

**Files:** Create `kln89/test/flight/Flightplan.test.ts`.

**Interfaces:** over `Flight` (`kln89/test/harness/flight/Flight.ts`), a `World` of three or four waypoints with turns
of about 60 and 90 degrees, 120 kt, `navModeAutopilot`; every expectation from `klncore/testing/flight/geo.ts`
(turn lead `r · tan(turn / 2)`, `r` the standard-rate radius with the bank limited to 25 degrees, capped at 60 s of
groundspeed and half the inbound leg; the trainer record, 2026-10-20).

- [ ] **Step 1: Tests:** `it('sequences every waypoint of the plan')`; `it('starts the turn at the lead distance with
  anticipation on')` (within 0.2 NM); `it('sequences at the abeam line with anticipation off')` (SET 4 disabled);
  `it('the alert flashes about 20 s before the turn start with anticipation on')` (start within 17 to 25 s, the WPT
  lamp and the status column's ident); `it('the alert comes about 36 s before the waypoint with anticipation off')`
  (33 to 40 s); `it('posts the course message at each turn')`; `it('a Direct To to a later waypoint of the plan
  continues the plan after it')`.
- [ ] **Step 2:** `npx vitest run --project flight test/flight/Flightplan.test.ts` — pass (the engine is the KLN 90B's;
  a failure is either a KLN 89 wiring bug, fixed here, or an engine bug, which goes to a GitHub issue).
- [ ] **Step 3: Commit** `Flight tests of the KLN 89 flying its flight plan`

---

## Part D: the close

### Task 29: The tick cost

- [ ] **Step 1:** A throwaway benchmark in Node (not committed), on the maintainer's PC: (a) the display tick of FPL 0
  with 20 waypoints, every choice of the column, the cursor off and scrolled; (b) the calculation tick of the engine
  flying a plan of 20 legs, at a turn. Median and worst of 1000 runs.
- [ ] **Step 2:** Judge by the root CLAUDE.md: the worst case times 10 stays well under 33 ms. Note the numbers for
  the roadmap block (Task 30). A result over the bar is a finding: reduce the work (the column already stops at the
  last row shown) before the close.

### Task 30: The documents

**Files:** `CLAUDE.md` (the KLN 89's line of the table), `kln89/CLAUDE.md` (the description, the boot, Settings, UI,
Conventions' prompt-look line), `klncore/CLAUDE.md` (the new files: `StoredIcao.ts`, `FlightplanEdit.ts`,
`FlightplanStore.ts`, `FlyOverTrailer.ts`, `FlightplanColumn.ts`, `FlyOverWaypoints.ts`, `testing/navdata/procedures.ts`,
the `sizes` option of `fakeNav`), `kln90b/CLAUDE.md` and `kln90b/docs/architecture.md` (the moved files' new homes),
`kln89/docs/architecture.md` (Core 1 the boot and the restore, Core 4 the slots and the wipe, Core 6 the memory, UI 9
and UI 10 the FPL and ACT pages, SET 4, OTH 4, NAV 1, NAV 3, UI 13 the messages), `kln89/README.md`,
`kln89/docs/roadmap.md`, and the uncommitted `docs/kln89-trainer-record.md` and
`docs/kln89-trainer-data/2026-12-07/report-session-10-fpl.md`.

- [ ] **Step 1: The roadmap:** the table gets one row `10 and 11 | Flight plan pages, and flying the flight plan |
  done, <date>` in place of rows 10 and 11 (D1); the blocks 10 and 11 become one block marked done with the design, the
  plan, "Against the plan" (every ruling of the plan, the Points for the designer and how they were settled, what
  changed during the build), the tick-cost numbers of Task 29; "Where each page is built" names `10 and 11`.
- [ ] **Step 2: "Left for later":** remove the entries under session 10 that are done (the prompt's look, OTH 4's
  number and refusal, NAV 3's ETA, the Direct To's cancel); move the region filter of OTH 4 and `UsrPage.takeEmptyIdent`
  to the session that brings temporary waypoints (18 or 20, D13); under "After the first release, with the failure
  system" **correct** the entry of the lost memory: `User Data Base Lost` for unparsable stored data is error handling,
  built in this session, not the failure system (D1); `User Data Lost` and a memory lost by a failed battery stay
  there. Add the calls of the session (D15, and the calls of this plan: ACT's placeholder text if no source had it,
  CLR on the waypoint type page, the dashes of Dtk) under the sessions that may revisit them, and the trainer's limits
  (a Direct To to a later plan waypoint and OBS mode with a full plan not tried). Add session 13's entries the build
  left (the mode field `Leg` before row 1 of FPL 0 and before `Use?`).
- [ ] **Step 3: "Changes to this roadmap":** a dated entry for the close of sessions 10 and 11 with the maintainer's
  decisions (D1) and what was learned.
- [ ] **Step 4:** For the maintainer, in the close's report (not committed): the release-notes line of #575 (start 2.3
  once before the upgrade) and the wiki's note on stored data.
- [ ] **Step 5:** `npm run typecheck`, `npm test`, `npm run build` — pass.
- [ ] **Step 6: Commit** `The documents of sessions 10 and 11 of the KLN 89: the roadmap's block 10 and 11, the CLAUDE.md files, the architecture, the README and the trainer record of the session`

---

## Self-review

- **Coverage:** D5 items 1 to 7 → Tasks 1 to 10 (order changed for the trailer, Task 4, with its reason); D6.1 → 11;
  D6.2 hang → 11, unparsable → 12; D6.3 → 11 (power cycles), 15 (`Dis` at power-on); D7.1–7.2 → 13, 14; D7.3 → 15, 16;
  D7.4–7.5, D7.7 → 17; D7.6, D7.10, D7.11 → 18; D7.8 → 13, 14, 15; D7.9 → 14, 16; D7.12 → 15–18; D8 → 19; D9 → 20, 27;
  D10 → 21; D11.1 → 24; D11.2 → 25; D11.3 → 26; D11.4 → 27; D11.5 → 28; D12 → 22; D13 → 18, 21, 22, 27, 30; D14 tick
  cost → 29. The leg glyphs (D7.10) match the trainer's dot pictures of the report's Follow-up 2 row for row
  (`font/matrix.glyphs`: `leg-from`, `leg-to`, `active-arrow`), so no glyph changes.
- **Rulings of the plan** (marked where they are made): the strict V2 forms (Task 1); FPL 0's sizes from
  `activeWaypoint.fpl0` (Task 2); the trailer before the store (Task 4); the store's API (Task 5); the column's
  blank-or-dash rule per unit (Task 9); the view algorithm and the dashes of Dtk (Task 13); flagged =
  `distToActive === null` (Task 14); the scroll kept until the active leg or the Direct To changes (Task 16); the
  editor's `closed`, the make-room click applied, the numbered plan's room without `roomSteps` (Task 17); the dropping
  key consumed (Task 18); ACT's row 0, page id and wrap (Task 20); NAV 3's ETA by `eteToDest` (Task 22).
