# Session 17 of the KLN 89: the airspace alert, SET 7 and the message audit, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One airspace alert in `klncore` that both units run, with the KLN 90B's #583, #582, #573 and #574 fixed; the
KLN 89's alert and inside message, SET 7, the four missing messages of appendix B and the two the trainer program
adds; and the audit of every message.

**Architecture:** The KLN 90B's alert is cut free of its unit (settings, sensors, texts, state, filter) in behavior-
neutral commits and moved to `klncore`, together with the KLN 89's SUA rules. The fixes follow as `fixes #NN`
commits. The KLN 89 then wires the core's alert with its own texts and adds SET 7 and the messages. Messages answer
`isConditionValid()` from a flag computed in a calculation tick, in both units.

**Tech Stack:** TypeScript, MSFS Avionics Framework (`@microsoft/msfs-sdk`), FSComponent JSX, Vitest (unit, render,
flight), rollup.

**Spec:** [kln89/docs/superpowers/specs/2026-12-10-session-17-airspace-messages-design.md](../specs/2026-12-10-session-17-airspace-messages-design.md).
Read it, the root `CLAUDE.md`, `kln89/CLAUDE.md`, `kln90b/CLAUDE.md` and `klncore/CLAUDE.md` before any task.

## Global Constraints

- Work on the branch `kln89-session-17`, in a worktree forked from it when a subagent works (memory: rmdir the
  `node_modules` junction before `git worktree remove`).
- **A cut or a move changes no behavior:** `npm test -w kln90b` passes with no assertion changed; only import lines of
  tests may change in a move. The KLN 90B's render tests stay in `kln90b`.
- **One commit per issue,** message `fixes #NN <sentence>`, with its test and doc changes. Other commits are plain
  sentences. Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never `git push`. Never close an issue by hand.
- `target: es2017`; no `!await`, no named groups, lookbehind or Unicode property escapes in regular expressions
  (the builds fail on them).
- Special glyphs as `\u` escapes in source and tests (`\u00B1` for ±); after an edit, search `src/` and `test/` for
  characters above U+007F with a few lines of Node.
- KLN 89 texts are the trainer program's (design, section 8 and 9): `Airspace Alert`, `Inside SUA`,
  `Data base Outdated` / `All Data Must Be` / `Confirmed Before Use`, `Recycle Power to Use` / `Valid Data Base Data`,
  `RAIM Not Available` / `Cross Check Position`, `Bad Satellite Geometry` / `See EPE on OTH 1 page`.
- Manual references in comments: KLN 89 page numbers plain (`3-70`), in the core with the guide named (`KLN 89 3-70`,
  `KLN 90B 3-40`). Never copy manual text.
- A KLN 90B bug found on the way gets a GitHub issue (labels `bug`, `KLN 90B`), not a side fix; a KLN 89 bug is fixed
  on the side when cheap, else entered in the roadmap's "Known bugs of the KLN 89".
- Verification of every task: `npm run typecheck` clean, and the named test projects green. Before the last task:
  `npm test`, `npm run build -w kln90b`, `npm run build -w kln89`.

## Review Focus

- **A power-on in flight inside an area:** the first step of #583 (5 NM) must still post `Inside SUA` at the first
  search; held in Task 5 (`posts the inside message at the first, smallest step`).
- **The alert switched off, or an approach mode entered, while its messages are listed:** they go at the next
  calculation tick in both units; held in Task 1 (`ends the open messages in the tick the alert is switched off`).
- **SET 8 switched between feet and meters while a message is listed:** its limits follow at the next search; held in
  Task 12 (`shows the limits of a listed message in meters after SET 8 changes`).
- **A jump of the aircraft (slew) of more than 10 NM:** the steps restart and the messages of areas left behind end;
  held in Task 5 (`restarts the steps after a jump of more than 10 NM`).
- **No altitude input (`Input.AltimeterInterfaced` false):** every altitude is inside; held in Task 12 (`alerts at any
  altitude without an altitude input`).

---

### Task 1: The KLN 90B's airspace messages answer from flags

**Files:**
- Modify: `kln90b/src/data/StatusMessages.ts` (`AirspaceAlertMessage`, `InsideAirspaceMessage`)
- Modify: `kln90b/src/data/navdata/AirspaceAlert.ts`
- Test: `kln90b/test/unit/data/navdata/AirspaceAlert.test.ts` (new cases), the render tests unchanged

**Interfaces:**
- Produces: both message classes with `constructor(message: string[], area: AirspaceArea, key: string)`,
  `public message: string[]` (mutable, for Task 12's unit change), `setArea(area: AirspaceArea): void`,
  `end(): void`, `readonly ended: boolean`, `isConditionValid(): boolean` returning `!ended` and computing nothing.
- The alert ends a message whenever it removes or replaces its key in `airspaceWarned` / `airspaceEntered`
  (including the clears while disabled or in an approach mode), and in **every** `tick()` (not only after a search)
  ends a warned message whose area the aircraft is laterally inside and an entered message whose area it is laterally
  outside (`isInsideArea` at `gps.coords`). The alert ticks before the handler in `KLN90BCore` (already so).

- [ ] **Step 1:** Write unit tests with a stub GPS and a real `MessageHandler`: `ends an alert message in the tick
  the aircraft is laterally inside` (`isConditionValid()` true before, false after one `tick()` with the position
  moved inside, and still false after moving out); `ends the open messages in the tick the alert is switched off`;
  `isConditionValid does not read the position` (a spy on `isInsideArea` or a GPS getter counts 0 calls).
- [ ] **Step 2:** Run `npx vitest run test/unit/data/navdata/AirspaceAlert.test.ts` in `kln90b`: FAIL.
- [ ] **Step 3:** Implement the flags as in Interfaces; the messages drop their `Sensors` and `NavPageState`
  parameters.
- [ ] **Step 4:** Run `npm test -w kln90b`: PASS, with `test/render/data/navdata/AirspaceAlert.test.ts` unchanged.
- [ ] **Step 5:** Commit `The KLN 90B's airspace messages answer from flags the alert computes in its tick`.

### Task 2: Cut the KLN 90B's alert free of its unit

**Files:**
- Modify: `kln90b/src/data/navdata/AirspaceAlert.ts`, `kln90b/src/KLN90BCore.ts`,
  `kln90b/src/services/AirspacesAlongRoute.ts`, `kln90b/src/pages/left/AirspaceListPage.tsx`
- Create: `kln90b/src/data/navdata/AirspaceAlertTexts.ts`
- Modify: `klncore/src/settings/CoreUserSettings.ts` (add `airspaceAlertEnabled: boolean`, `airspaceAlertBuffer: number`
  in feet, with comments naming `AirspaceAlert`)

**Interfaces:**
- Produces in `kln90b/src/data/navdata/AirspaceAlert.ts` (moved verbatim in Task 3):
  - `export interface AirspaceAlertTexts { alert(area: AirspaceArea): string[]; inside(area: AirspaceArea): string[]; }`
  - `export interface AirspaceAlertOptions { filter: number; accepts(facility: BoundaryFacility): boolean;
    sectorKey: SectorKey; isCylinder(area: AirspaceArea): boolean; }`
  - `export class AirspaceAlert implements CalcTickable` with
    `constructor(settings: UserSettingManager<CoreUserSettingsTypes>, gps: GPS, airdata: Airdata, navState: AirspaceAlertNavState,
    messageHandler: MessageHandler, facilityLoader: FacilityClient, texts: AirspaceAlertTexts, options: AirspaceAlertOptions)`,
    `init(): Promise<void>`, `tick(): void`
  - `export interface AirspaceAlertNavState { navmode: NavMode; airspaceWarned: Map<string, AirspaceAlertMessage>;
    airspaceEntered: Map<string, InsideAirspaceMessage>; }` (the KLN 90B's `NavPageState` satisfies it)
  - `alertSearchCircle`, `ALERT_SEARCH_CAP` unchanged.
- Produces in `AirspaceAlertTexts.ts`: `KLN90B_AIRSPACE_TEXTS: AirspaceAlertTexts` (today's `AIRSPACE ALERT:` and
  `INSIDE SPC USE AIRSPACE` lines), `formatAirspaceTypeName`, `KLN90B_ALERT_OPTIONS: AirspaceAlertOptions`
  (`SPECIAL_USE_AIRSPACE_FILTER`, `accepts: f => !isEnRouteBlock(f)`, `DEFAULT_SECTOR_KEY`, `isCylinder` by Class B
  or C), and `SPECIAL_USE_AIRSPACE_FILTER` (moved here, re-imported by `AirspacesAlongRoute.ts`).
- The alert reads `airdata.getIndicatedAlt()` and the receiver as today; `KLN90BCore` passes `sensors.in.gps`,
  `sensors.in.airdata`, `coreSettingsOf(this.userSettings)`, `memory.navPage`.

- [ ] **Step 1:** Make the cut; the alert keeps every rule as it is.
- [ ] **Step 2:** Run `npm run typecheck` and `npm test -w kln90b`: clean and PASS, no assertion changed (an import
  line of a test may change).
- [ ] **Step 3:** Commit `Cut the KLN 90B's airspace alert free of its unit: settings, receiver, texts and filter
  passed in`.

### Task 3: Move the alert to the core

**Files:**
- Move: `kln90b/src/data/navdata/AirspaceAlert.ts` → `klncore/src/data/navdata/AirspaceAlert.ts`, with the two
  message classes from `kln90b/src/data/StatusMessages.ts`
- Move: `kln90b/test/unit/data/navdata/AirspaceAlert.test.ts` → `klncore/test/unit/data/navdata/AirspaceAlert.test.ts`
  (only its `alertSearchCircle` cases; the type-name cases stay with `AirspaceAlertTexts.ts` in `kln90b`)
- Modify: `klncore/src/data/NavState.ts`: `airspaceWarned` and `airspaceEntered` move up from the KLN 90B's
  `NavPageState` (typed with `import type` from the core's `AirspaceAlert.ts`), cleared in `resetForPowerOn()`;
  `AirspaceAlertNavState` becomes `NavState` itself.

**Interfaces:**
- Produces: `@klncore/data/navdata/AirspaceAlert` with everything Task 2 named. Comments cite `KLN 90B 3-39` etc.

- [ ] **Step 1:** Move with `git mv` where a file moves whole, so the history follows; fix imports.
- [ ] **Step 2:** Add a core unit test `the alert's state is cleared by NavState.resetForPowerOn`.
- [ ] **Step 3:** Run `npm run typecheck`, `npm test -w klncore`, `npm test -w kln90b`, `npm test -w kln89`: PASS,
  the KLN 90B's assertions unchanged; `npm run build -w kln90b` succeeds (no import cycle).
- [ ] **Step 4:** Commit `Move the airspace alert to the core`.

### Task 4: Move the SUA rules to the core

**Files:**
- Move part of `kln89/src/data/navdata/SuaRules.ts` → `klncore/src/data/navdata/SuaRules.ts`: `SuaType`,
  `VerticalPosition`, `SUA_SEARCH_FILTER`, `suaTypeOf`, `SUA_SECTOR_KEY`, `suaTypeOfArea`, `isCylinder` (exported),
  the floor, ceiling and highest-ceiling helpers, `verticalPosition`.
- Keep in `kln89`: `suaName`, `suaLimits`, `NAME_CELLS`, `TYPE_WORDS`, the word helpers `suaName` needs (export them
  from the core if both need them).
- Move the matching cases of `kln89/test/unit/data/SuaRules.test.ts` → `klncore/test/unit/data/navdata/SuaRules.test.ts`.

**Interfaces:**
- Produces: `verticalPosition(area: AirspaceArea, altitudeFt: number | null, bufferFt = 0): VerticalPosition` (the
  floor lowered and the ceiling raised by the buffer), `suaLimitsFt(area: AirspaceArea): {floorFt: number | null;
  ceilingFt: number | null}` (a cylinder: floor null, the highest ceiling; else the sector's floor, null for the
  surface or a floor at or below 0 ft MSL, and its ceiling, null for unlimited), `isCylinderType(type: SuaType): boolean`.
- `kln89`'s `suaLimits` calls `suaLimitsFt`.

- [ ] **Step 1:** Move; the KLN 89's `NearestSuaList.ts`, `NearestSuaPage.tsx` and NAV 4's SUA layer import from the
  core.
- [ ] **Step 2:** Add core tests for the buffer: `verticalPosition stretches the limits by the buffer both ways`
  (MOA 5000 to 12000 ft, buffer 1000: 4000 and 13000 `inside`, 3999 `below`, 13001 `above`; the example of 3-70).
- [ ] **Step 3:** Run `npm test -w klncore`, `npm test -w kln89`: PASS, the KLN 89's assertions unchanged.
- [ ] **Step 4:** Commit `Move the SUA rules of the KLN 89 to the core`.

### Task 5: fixes #583, the circle of a fresh session grows in steps

**Files:**
- Modify: `klncore/src/data/navdata/AirspaceAlert.ts`
- Test: `klncore/test/unit/data/navdata/AirspaceAlert.test.ts`; adapt the timing of
  `kln90b/test/render/data/navdata/AirspaceAlert.test.ts` where the first search must now grow (this is the fix's
  behavior change)

**Interfaces:**
- Produces: `export const STEP_RADIUS_NM = 5; export const STEP_PERIOD_MS = 2000; export const JUMP_NM = 10;` and
  `export function stepSearchCircle(lat, lon, trackTrue, groundspeedKt, step: number, out: GeoPoint): {radiusNm: number; full: boolean}`:
  the circle of step `step` (1, 2, ...), radius `STEP_RADIUS_NM * step` capped at the full circle's, its center moved
  from the aircraft toward the full circle's center by the same fraction; `full` once it equals the full circle.
- A fresh session's steps start at a power-on (the first tick after it), when the alert is switched on or leaves an
  approach mode, and when the position moved more than `JUMP_NM` since the last search. While growing, a search every
  `STEP_PERIOD_MS`; once full, every 10 s as today.

- [ ] **Step 1:** Tests with the core's `MemoryFacilityClient` and its record of boundary searches
  (`boundarySearches`): `grows the circle by 5 NM every 2 s from a power-on to the full circle` (radii 5, 10, 15 at
  t = first tick, +2 s, +4 s for 480 kt, then the full radius and a 10 s period); `restarts the steps after a jump of
  more than 10 NM`; `posts the inside message at the first, smallest step` (aircraft inside a MOA at the power-on);
  `does not restart after a move of 9 NM`.
- [ ] **Step 2:** Run them: FAIL. **Step 3:** Implement. **Step 4:** `npm test -w klncore`, `npm test -w kln90b`
  (render timing adapted, every assertion's expectation kept): PASS.
- [ ] **Step 5:** Commit `fixes #583 The airspace alert grows a fresh session's search circle in steps, so that no
  answer of the sim stalls the frame`.

### Task 6: fixes #582, TMAs and CTAs on the KLN 90B

**Files:**
- Modify: `kln90b/src/data/navdata/AirspaceAlertTexts.ts` (`KLN90B_ALERT_OPTIONS`: the core's `SUA_SEARCH_FILTER`,
  `accepts: f => suaTypeOf(f) !== null`, `SUA_SECTOR_KEY`, `isCylinder` by `suaTypeOfArea`; the type name from
  `suaTypeOfArea`; a TMA or CTA's name its stem as the core's rule gives it), `kln90b/src/services/AirspacesAlongRoute.ts`,
  `kln90b/src/pages/left/AirspaceListPage.tsx`, `klncore/src/data/navdata/AirspaceAlert.ts` (the vertical rule by the
  core's `verticalPosition` with the buffer)
- Test: `kln90b/test/render/data/navdata/AirspaceAlert.test.ts`, `kln90b/test/render/services/AirspacesAlongRoute.test.ts`,
  `kln90b/test/unit/data/navdata/AirspaceAlert.test.ts` (the type-name cases)

**Interfaces:**
- Consumes: Task 4's core SUA rules.

- [ ] **Step 1:** Tests: `alerts for a TMA ahead as one cylinder below its highest ceiling (KLN 90B 3-39, 3-40, #582)`
  (two Class A sectors `LONDON TMA 1` 2500 to 6000 ft and `LONDON TMA 8` 3500 to 24500 ft, aircraft at 2000 ft:
  `AIRSPACE ALERT:` with `TMA`, limits `BELOW 24500ft`); `shows INSIDE SPC USE AIRSPACE in a CTA (#582)`; `does not
  alert for a Class E without TMA or CTA in its name (#582)`; `lists a TMA on TRI 2 (KLN 90B 5-1, #582)`; type names
  `CTA` and `TMA`; `still leaves out a Class C above FL195 (#571)`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Settle design section 5's rounding and floor difference here: pick the
  rule under which both suites' earlier assertions pass, and state it in the comment.
- [ ] **Step 4:** `npm test -w klncore`, `-w kln90b`, `-w kln89`: PASS. Count what a trip-list circle returns in the
  regions of the design's section 13 from the test data's shape, and write the answer for #572 into the commit body.
- [ ] **Step 5:** Commit `fixes #582 The KLN 90B alerts and lists TMAs and CTAs by the core's SUA rules`.

### Task 7: fixes #573, a cylinder's ceiling from its whole area

**Files:** `klncore/src/data/navdata/AirspaceAlert.ts`; test: the `it.fails` pin in
`kln90b/test/render/data/navdata/AirspaceAlert.test.ts` (about line 970) becomes `it`, plus a core unit test.

- [ ] **Step 1:** Choose the way among #573's suggestions (a second search around a cylinder area first found, or
  keeping its sectors); write the choice and its cost in the class comment. Constraint: an area's ceiling and its
  inside/above result do not depend on where in the area the aircraft is.
- [ ] **Step 2:** Turn the pin into `it`; add `judges a Class B by its highest sector's ceiling when only a lower
  sector is in the circle (#573)` in the core. FAIL first, then implement, then PASS in all three projects.
- [ ] **Step 3:** Commit `fixes #573 A Class B, C, TMA or CTA cylinder takes the ceiling of all its sectors`.

### Task 8: fixes #574, decisions against the search's snapshot

**Files:** `klncore/src/data/navdata/AirspaceAlert.ts`; tests in the core.

- [ ] **Step 1:** Tests: `alerts an area that the snapshot's projection meets although the track turned during the
  search (#574)` (the `MemoryFacilityClient`'s `airspaceSearchDelayMs` holds the answer while the test turns the
  track); `posts no alert for an area the live position is already inside (#574)` (inside message only, no alert
  posted and ended).
- [ ] **Step 2:** FAIL, implement (keep lat, lon, track and groundspeed of the circle; the alert's 10-minute and 2 NM
  test against them; the inside test and the flags on the live position), PASS in all three projects.
- [ ] **Step 3:** Commit `fixes #574 The airspace alert decides on the position its search circle was built for`.

### Task 9: Cut the KLN 90B's data base and RAIM messages

**Files:** `kln90b/src/data/PersistentMessages.ts`, `kln90b/src/KLN90BCore.ts`

**Interfaces:**
- Produces in `kln90b/src/data/PersistentMessages.ts` (moved in Task 10): `RaimNotAvailableMessage`,
  `BadGeometryMessage`, `DatabaseOutOfDateMessage`, each `implements Message, CalcTickable` with
  `constructor(message: string[], ...)` (`gps: GPS, navState: NavState` for the RAIM two, `database: Database` for the
  third), `tick(): void` computing the condition, `isConditionValid(): boolean` returning the computed flag,
  `onPowerOff(): void` as today.
- `KLN90BCore` builds the three with their KLN 90B texts, ticks them right before `this.messageHandler`, and passes
  them to `buildPersistentMessages(props, integrity)` at their positions of today, so the list's order is unchanged.

- [ ] **Step 1:** Cut. **Step 2:** `npm test -w kln90b`: PASS, no assertion changed (the render tests of
  `PersistentMessages.test.ts` included). **Step 3:** Commit `Cut the KLN 90B's data base and RAIM messages free of
  their texts; their conditions computed in a calculation tick`.

### Task 10: Move them to the core, and the data base's effective date

**Files:**
- Create by move: `klncore/src/data/ReceiverIntegrityMessages.ts` (`RAIM_MESSAGE_DELAY`, `RaimNotAvailableMessage`,
  `BadGeometryMessage`, the `raimLost` helper), `klncore/src/data/navdata/DatabaseOutOfDateMessage.ts`
- Modify: `klncore/src/data/navdata/Database.ts`: `public readonly effective: TimeStamp` from the current cycle's
  `effectiveTimestamp`, `isEffective(time: TimeStamp = this.now()): boolean` (time at or after it)
- Tests: unit tests of these classes in `kln90b/test/unit` move to `klncore/test/unit`; new core cases
  `computes the RAIM condition in tick and only answers in isConditionValid` and `Database.isEffective is false before
  the cycle's effective date and true from it`

- [ ] **Step 1:** Move, tests, `npm test` in all three projects: PASS, the KLN 90B's assertions unchanged.
- [ ] **Step 2:** Commit `Move the data base and RAIM messages to the core; the data base knows its effective date`.

### Task 11: The trainer check (independent; can run in parallel with Tasks 1 to 10)

An agent on the KLN 89 trainer in the running VM (memory `kln89-trainer-vm.md`: the screen reader, `kln.ps1`, the key
map, never keyboard Enter; never start or stop the VM; the agent may start and stop the trainer).

- [ ] **Step 1:** The course message: a plan of three waypoints with a turn of more than 5 degrees at the second, a
  Direct To to the first plan waypoint, flown (take-home) through the turn: does `GPS Course is` appear at the turn?
  (roadmap "Left for later", session 17; trainer record 2026-10-26.)
- [ ] **Step 2:** `Outside Auto Magvar` / `Coverage Area`: SET 2 Mag Var Auto, SET 1 position N 76 and S 62: which
  message appears, when, whether it stays once read, and whether `Magnetic Var Invalid` appears beside it.
- [ ] **Step 3:** `Search-the-Sky` / `Acquisition Started`. Its trigger, by the KLN 90's guide of ORS 01 (B-2): the
  receiver cannot find satellites in its normal start-up and falls back to a search of the sky. Provoke that: a
  power-on (a relaunch) after SET 1 moved the stored position far (another continent), and if the trainer allows, one
  with the almanac gone (a backup of `user.dat` restored after): whether it appears at all, when, whether it stays once
  read, and when it goes. Not raising it is a valid result (a carried-over text the newer software never raises).
- [ ] **Step 4:** Report to `docs/kln89-trainer-data/2026-12-10/report-session-17.md`, a dated block in
  `docs/kln89-trainer-record.md`, screenshots only to `D:/from7/x-plane/KLN90/89 trainer pics/2026-12-10/session-17/`;
  leave the trainer as found. Commit `The trainer check of session 17: the course message after a Direct To, and the
  program's magvar and sky search messages`.

### Task 12: The KLN 89's alert

**Files:**
- Create: `kln89/src/data/navdata/AirspaceAlertTexts.ts`
- Modify: `kln89/src/KLN89BCore.ts`, `kln89/src/settings/KLN89BUserSettings.ts` (`airspaceAlertEnabled` true,
  `airspaceAlertBuffer` 500)
- Test: `kln89/test/unit/data/AirspaceAlertTexts.test.ts`, `kln89/test/render/AirspaceAlert.test.ts`,
  `kln89/test/render/Storage.test.ts` (a case for the two keys)

**Interfaces:**
- Produces: `kln89AirspaceTexts(unitFormat: UnitFormat): AirspaceAlertTexts`, `kln89AlertOptions(): AirspaceAlertOptions`
  (the core's SUA rules), `messageLimits(area: AirspaceArea, unitFormat: UnitFormat): string` (design section 8).
- `KLN89BCore` builds the core's `AirspaceAlert` with `userSettingManager`, `gps`, `airdata`, `memory.nav`, the
  handler, the facility loader, the texts and the options; `reportErrors(alert.init(), this.bus)`; ticks it after
  `NavCalculator` and before `vnav`'s block's message handler (at the latest right before `this.messageHandler`).
- The alert refreshes an open message's `message` lines from the texts at each search (for SET 8's unit).

- [ ] **Step 1:** Unit tests of the texts, with literals: `Airspace Alert`; line 2 `'OMAHA'.padEnd(16) + ' CL C'`;
  `  500ft to 18000ft` (MSL 500 to 17999 ft); `Below  5000ft` (Class C 4999 ft); `Above  7000ft` (floor 7000,
  unlimited); `Unlimited`; in meters `  300m  to  5490m ` (1000 to 18000 ft) and `Below  1520m ` (5000 ft); a 20-letter
  name cut to 16; `Inside SUA` as line 1 inside.
- [ ] **Step 2:** Render tests (boot with `airspaces`): `posts Airspace Alert before a MOA ahead and Inside SUA in it`
  (message page rows, `*Airspace Alert`); `stretches the alert by the buffer of SET 7 but not SUA 1` (aircraft 400 ft
  above a ceiling, buffer 500: alert listed, SUA 1 shows above); `posts nothing while SET 7 is disabled`; `alerts at any
  altitude without an altitude input` (`Input.AltimeterInterfaced` false); `shows the limits of a listed message in
  meters after SET 8 changes`; `posts nothing in an approach mode` (the engine's `navmode` set to an arm mode in the
  memory).
- [ ] **Step 3:** FAIL, implement, `npm test -w kln89`: PASS. **Step 4:** Commit `The KLN 89's airspace alert over
  the core's`.

### Task 13: SET 7

**Files:**
- Create: `kln89/src/pages/Set7Page.tsx`; modify `kln89/src/pages/PageTrees.ts` (`[7, 17]` → `Set7Page`)
- Modify the tests that used SET 7 as their placeholder (`Cursor.test.ts`, `PageSelection.test.ts`,
  `PageStacks.test.ts`, `PageTrees.test.ts`): use OTH 3 (session 19)
- Test: `kln89/test/render/Set7Page.test.ts`

**Interfaces:**
- `Set7Page extends FourLinePage`, `pageType = 'SET'`, `pageNumber = 7`; children `alert: KnobSelect`
  (`DISABLED`/`ENABLED`), `buffer: StepField` (5 cells, after `Buffer:\u00B1`, unit after); SET 9's pattern for the
  feet/meters steps. Range 0 to 99900 ft by 100, 0 to 30440 m by 10, wrapping; stored in feet. Cells from figures 3-204
  to 3-206 and `docs/kln89-trainer-data/2026-12-09/report-session-15-set9.md` (`Buffer:\u00B100300ft`).

- [ ] **Step 1:** Render tests: both states' cells; `steps the buffer by 100 ft` (500 → 600, 0 counter-clockwise →
  99900); `steps the buffer by 10 m in meters and stores feet`; `hides the buffer while disabled` (no stop);
  `keeps the alert and the buffer over a power cycle`; the mode field's stop first.
- [ ] **Step 2:** FAIL, implement, `npm test -w kln89`: PASS. **Step 3:** Commit `SET 7 of the KLN 89`.

### Task 14: The four messages of appendix B

**Files:**
- Modify: `kln89/src/KLN89BCore.ts` (build `DatabaseOutOfDateMessage`, `RaimNotAvailableMessage`, `BadGeometryMessage`
  with the program's texts, ticked before the handler, pushed to `persistentMessages`; set
  `memory.dbEffectiveAtPowerOn = database.isEffective()` in `bootPowerOn` after `memory.reset`)
- Modify: `kln89/src/data/VolatileMemory.ts` (`dbEffectiveAtPowerOn: boolean`), `kln89/src/pages/startup/InitializationPage.tsx`
  (`Ok?` sets it again), `kln89/src/pages/Set2Page.tsx` (after a date or time entry)
- Create: `kln89/src/data/RecycleMessage.ts`: `recycleMessageNeeded(atPowerOn: boolean, before: boolean, after: boolean): boolean`
  (`before === atPowerOn && after !== atPowerOn`) and `RECYCLE_POWER_TEXT`
- Test: `kln89/test/unit/data/RecycleMessage.test.ts`, `kln89/test/render/DatabaseMessages.test.ts`,
  `kln89/test/render/RaimMessages.test.ts`

- [ ] **Step 1:** Tests: the four cases of `recycleMessageNeeded`; render: `posts Recycle Power to Use when SET 2's date
  crosses the effective date`, in both directions, `not when it crosses back`, `not by the receiver's date`;
  `posts Data base Outdated when SET 2's date passes the expiration`, `not at a power-on already expired`, `gone once
  read`; `posts RAIM Not Available after 10 s without RAIM`, `Bad Satellite Geometry for a geometry that fails the
  limit only` (the core's GPS test support for satellites; follow the KLN 90B's `PersistentMessages.test.ts`).
- [ ] **Step 2:** FAIL, implement, PASS. **Step 3:** Commit `The KLN 89's data base and RAIM messages`.

### Task 15: The program-only messages, by the trainer check

**Depends on:** Task 11.

- [ ] **Step 1:** For each of `Search-the-Sky` / `Acquisition Started` and `Outside Auto Magvar` / `Coverage Area`
  that the trainer raised: tests of what it showed, then the message (a `FlagMessage` of `ModeMessages.ts` or a
  `OneTimeMessage`, as the trainer's behavior says), then PASS. `Search-the-Sky` is raised when the core's receiver
  falls back to `SearchMode.SkySearch` in a start-up (`klncore/src/gps/Gps.ts`, `GpsSearch.ts`), not after a lost fix,
  unless the trainer shows otherwise. A message the trainer did not raise: no code, its
  attempt in the audit.
- [ ] **Step 2:** If the trainer shows `Outside Auto Magvar` where session 13 posts `Magnetic Var Invalid`, **stop and
  ask the maintainer** before changing session 13's message.
- [ ] **Step 3:** Commit `The KLN 89's sky search and magnetic variation coverage messages, as the trainer shows them`.

### Task 16: The flight test

**Files:** `kln89/test/flight/AirspaceAlert.test.ts` (extend the flight harness to take `airspaces` if it does not).

- [ ] **Step 1:** A flight at 120 kt toward a restricted area 3000 to 8000 ft, at 5000 ft: `Airspace Alert` listed
  before the boundary (10 minutes or 2 NM), `Inside SUA` after it and the alert gone; a second leg at 9000 ft over it:
  neither. PASS. **Step 2:** Commit `A flight of the KLN 89 into a special use airspace`.

### Task 17: Tick cost

- [ ] **Step 1:** A throwaway Node benchmark in the scratchpad (not committed): boundaries shaped like the largest
  ring of #583's steps at Frankfurt (about a quarter of 507 boundaries and 95 000 vectors, design section 13) through
  the SDK's `NearestLodBoundarySearchSession` and `DefaultLodBoundaryCache` as the alert uses them, then the grouping
  and the checks of every area; and the flags' per-second work with 20 open messages. Report the worst tick in ms and
  ×10 against 33 ms.
- [ ] **Step 2:** If it fails the bar, stop and report before changing anything.

### Task 18: The audit and the documents

- [ ] **Step 1:** Check every "built" row of the design's section 11 in the code, complete the "Where" column, and
  compare every built KLN 89 text with the trainer program's table (design section 8; read it again from the VM's disk
  image, read-only, as `report-session-8b-remarks.md` describes). Fix a differing text with its test (a KLN 89 bug,
  fixed on the side).
- [ ] **Step 2:** Documents: the roadmap (block 17 done with the audit table, the tick cost, the trainer check, the
  calls; "Left for later" under session 17 removed or moved; the program-only `Turn Anticipation is disabled for`
  under session 20; "Where each page is built"; "Changes to this roadmap"), `kln89/CLAUDE.md` (the alert, SET 7, the
  messages, the settings, the waiting messages and why), `kln89/docs/architecture.md`, `klncore/CLAUDE.md` if its rules
  changed, `kln90b/docs/architecture.md` (the alert in the core), and the KLN 90B's `test/README.md` if needed.
- [ ] **Step 3:** `npm run typecheck`, `npm test`, `npm run build -w kln90b`, `npm run build -w kln89`: all green.
- [ ] **Step 4:** Commit `The documents of the KLN 89 after session 17`.
