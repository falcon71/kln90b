# Session 5: the Airport Pages: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89B shows any airport by ident or by scanning on APT 1 to APT 6, keeps remarks, and approves an
airport on its real pages; the KLN 90B keys its remarks by ICAO (#562).

**Architecture:** The KLN 90B's remark store (after #562 and a cut), its airspace search, time zone call, name
formatter, frequency format and runway texts move to `klncore`, one commit each. The KLN 89 gets `Apt1Page` to
`Apt6Page` over an abstract `AptPage` on its existing `WaypointPage`, an `AirportSelector`, a remark line editor, and
the airport scan list.

**Tech Stack:** TypeScript (target es2017), `@microsoft/msfs-sdk` FSComponent JSX, Vitest (stages `unit` and
`render`), the harnesses in `kln89/test/harness/`, `kln90b/test/harness/` and `klncore/testing/`.

**Spec:** [docs/superpowers/specs/2026-12-05-session-5-airports-design.md](../specs/2026-12-05-session-5-airports-design.md).
Read it whole before a task; a task names the section it implements and does not repeat it.

## Global Constraints

- Read the root `CLAUDE.md`, `kln89/CLAUDE.md`, `kln90b/CLAUDE.md` (tasks 1 to 8) and `klncore/CLAUDE.md` first. Work
  on the branch `kln89-session5-airports`.
- A cut or a move is a commit of its own that changes no behavior: tests move with the code, the KLN 90B's tests pass
  unchanged but for import paths (any other change of a KLN 90B test is listed in the task's report, for the
  maintainer). Use `git mv`. After a change in the core or in `kln90b` run `npm test` and `npm run typecheck` in the
  root (all three projects).
- The one behavior change of the KLN 90B is task 1, committed as `fixes #562 <description>`. Persisted data is the
  KLN 90B's public contract (`kln90b/CLAUDE.md`): no key changes meaning, old slots stay readable.
- The core imports from no unit and never takes the unit type. A page number in a core comment names its guide
  (`KLN 89 3-50`, `KLN 90B 3-47`).
- DOM changes only in display ticks. Every text element carries `data-row` and `data-column`; hiding is by `d-none`;
  nothing covers; at most one font class per element.
- Special glyphs are `\u` escapes in source and tests. After every edit run the Node search for characters above
  U+007F over `src/` and `test/` of the touched projects (`kln89/CLAUDE.md`, "Conventions").
- Every value with a unit (elevation, runway length, distance) goes through `props.unitFormat`.
- Storage keys of the KLN 89 start with `KLN89B.`; every new setting gets its case in
  `kln89/test/render/Storage.test.ts`.
- The KLN 89's texts are the spec's, by the cell. No KLN 90B text is carried over.
- A KLN 89 bug found on the way is fixed if cheap, else entered in the roadmap. A KLN 90B bug goes to a GitHub issue
  (ask the session lead; do not fix it).
- Every behavior gets a test with an input other than the default (meters by SET 8, a second airport, west and south).
- Commits: plain sentences, American English, ending with the `Co-Authored-By` line the session gives. Never push.
- Columns are cells of the whole screen, 0 to 22; rows 0 to 3. The cells of each field come from task 9's trainer
  check; until it is done, use the spec's sketches.

## Review Focus

Conditions the spec implies and that bite a pilot; each has its test in the task named.

1. **Late answers on APT 3.** The pilot turns to another airport before the time zone or the airspace search of the
   first one has answered: APT 3 never shows the first airport's zone or environment for the second (task 12).
2. **A sub-page that no longer exists.** On the third sub-page of APT 4 or APT 5 the airport changes (a click, a scan
   step) to one with fewer runways or frequencies: the page shows the new airport's first sub-page and the page id
   follows (`APT 4` without the `+` for one sub-page) (task 13).
3. **An open remark edit when the airport changes or the power goes.** The old line stays stored, nothing half-typed
   is saved, and no exception comes (task 14).
4. **The 101st remark.** A remark for a new airport when 100 are stored: refused with the scratchpad message, the line
   back to blank, the other 100 untouched (task 14).
5. **Old KLN 90B remarks.** A storage written by a released KLN 90B (format 0, slots by ident, a three-character
   ident among them, #140): after the first boot each remark is on its airport's APT 5, the slots are V2 and the
   format is 2; a second boot does not migrate again (task 1).

---

## File Structure

```
kln90b/src/settings/RemarksManager.ts                 #562 (task 1), cut (task 2), moved (task 3)
kln90b/src/settings/KLN90BUserRemarkSettings.ts       + remarkFormat (task 1)
kln90b/src/settings/UserMemory.ts                     the wipe keeps remarkFormat (task 1)
kln90b/src/pages/right/Apt5Page.tsx, left/Oth4Page.tsx  pass the ICAO (task 1)
klncore/src/settings/RemarksManager.ts                moved (task 3)
klncore/src/data/navdata/NearestUtils.ts              moved with AirspaceAreas.ts, BoundaryUtils.ts (task 4)
klncore/src/services/TimezoneService.ts               moved (task 5)
klncore/src/data/AirportNameFormatter.ts              cut, moved (task 6)
klncore/src/data/navdata/Frequencies.ts               moved (task 7)
klncore/src/data/navdata/RunwayTexts.ts               cut out of Apt3ListPage, moved (task 8)
klncore/testing/navdata/airspaces.ts                  moved from kln90b/test/harness/navdata (task 4)
klncore/testing/sim/timezone.ts                       answerTimezone, moved (task 5)
klncore/testing/navdata/builders.ts                   + frequencies, approaches, private type (task 10)

kln89/src/settings/KLN89BUserSettings.ts              + lastApt
kln89/src/settings/KLN89BUserRemarkSettings.ts        100 slots + remarkFormat
kln89/src/settings/KLN89BUserSettingsSaverManager.ts  + the remark slots
kln89/src/data/VolatileMemory.ts                      + aptPage, bearingTo.apt
kln89/src/KLN89BCore.ts                               + 'apt' scan list, remarks, nearestUtils, the space key
kln89/src/pages/Page.tsx                              PageProps + remarks, nearestUtils
kln89/src/controls/selects/AirportSelector.tsx
kln89/src/controls/editors/RemarkEditor.tsx
kln89/src/pages/AptPage.tsx                           AptPage, Apt1Page .. Apt6Page
kln89/src/pages/AirportRows.ts                        the formats of the rows (environment, zone, approaches, runways, frequencies)
kln89/src/pages/PageTrees.ts                          APT 1 to 6 built
kln89/src/pages/WaypointConfirmPage.tsx               the airport's views
kln89/test/harness/boot.ts                            + airspaces option
kln89/test/harness/navdata.ts                         + test airports
kln89/test/render/pages/AptPage.test.ts               (split per page if it grows past ~600 lines)
kln89/test/render/controls/editors/RemarkEditor.test.ts
```

---

### Task 1: The KLN 90B keys its remarks by ICAO (`fixes #562`)

Spec section 8, step 1. KLN 90B only.

**Files:**
- Modify: `kln90b/src/settings/KLN90BUserRemarkSettings.ts`, `kln90b/src/settings/RemarksManager.ts`,
  `kln90b/src/settings/UserMemory.ts`, `kln90b/src/pages/right/Apt5Page.tsx`, `kln90b/src/pages/left/Oth4Page.tsx`,
  `kln90b/src/KLN90BCore.ts`
- Test: `kln90b/test/unit/settings/RemarksManager.test.ts`, `kln90b/test/unit/settings/UserMemory.test.ts`,
  `kln90b/test/render/pages/right/Apt5Page.test.ts`, `kln90b/test/render/pages/left/Oth4Page.test.ts`

**Interfaces:**
- Produces: setting `remarkFormat: number` (default 0) in `KLN90BUserRemarkSettings`; `RemarksManager`:
  `saveRemarks(icao: IcaoValue, remarks: [string, string, string]): void`, `deleteRemarks(icao: IcaoValue): void`,
  `getRemarks(icao: IcaoValue): [string, string, string]`, `getWaypointsWithRemarks(): IcaoValue[]` (sorted by ident,
  then by the V2 string), `migrate(loader: KLNFacilityLoader): Promise<void>`; the event `RemarksChangedEvent.changed`
  carries the V2 string. The constructor reads format-2 slots synchronously; format-0 slots wait for `migrate`.

- [ ] **Step 1: Write the failing tests** in `RemarksManager.test.ts` (keep the existing tests; rewrite their keys
  from idents to ICAOs where they call the API, keep their stored-format expectations only where they test format 0):
  - `stores the V2 ICAO and three lines of 11 characters in rmk0` → `rmk0` equals
    `ICAO.valueToStringV2(kaaa.icaoStruct) + 'LINE1      LINE2      LINE3      '`, `remarkFormat` is 2 after a save.
  - `migrates format-0 slots by ident to the airport the facility loader finds first` → storage
    `{rmk0: 'KAAALINE1      LINE2      LINE3      ', rmk1: 'ABC LINE1      ...'}` (ABC three characters, #140),
    `remarkFormat` unset; after `await migrate(loader)` over a memory client with KAAA and ABC: `getRemarks(kaaa)`
    equals the lines, the slots start with the V2 strings, `remarkFormat` is 2.
  - `migrates a user airport's remark to the user airport` → the loader's repository has user airport `UAPT`
    (region `XX`), no database `UAPT`: the remark is on the user airport's ICAO.
  - `keeps a remark whose ident finds no airport, under the database airport's ICAO` →
    `getRemarks(ICAO.value('A', '', '', 'GONE'))` equals the lines.
  - `does not migrate again once the format is 2` → a format-2 storage with a slot whose ident part looks like
    format 0 is left as it is after `migrate`.
  - In `UserMemory.test.ts`: `keeps remarkFormat over a wipe` → set it to 2, wipe, still 2; every `rmk` slot is `''`.
  - In `Apt5Page.test.ts`: `a user airport and the database airport of one ident keep their own remarks`.
  - In `Oth4Page.test.ts`: the list still shows idents sorted, and delete removes the remark of that row's ICAO.

- [ ] **Step 2: Run them and see them fail** — `npx vitest run test/unit/settings test/render/pages` in `kln90b`.

- [ ] **Step 3: Implement.** The slot is `valueToStringV2(icao)` (19 characters) + the joined lines; parse a format-2
  slot by `substring(0, 19)`. `migrate` searches each format-0 ident with the loader's ident search for airports
  (`FacilitySearchType.Airport`, exact ident) and takes the first answer; none → `ICAO.value('A', '', '', ident)`.
  Then `saveAllRemarks()` and `remarkFormat` 2. `KLN90BCore` calls `migrate` after the facility loader exists, through
  `reportErrors`. `wipeStorage` resets every `rmk` slot but not `remarkFormat` (as `KEPT_USER_SETTINGS` keeps
  `userDataFormat`). Apt5Page and Oth4Page pass `facility.icaoStruct`.

- [ ] **Step 4: Run the KLN 90B's whole suite and the type check**: `npm test -w kln90b`, `npm run typecheck`. All
  pass.

- [ ] **Step 5: Commit** — `fixes #562 Remarks are stored by the waypoint's ICAO; the slots of earlier versions are
  read by ident and converted`.

### Task 2: Cut `RemarksManager` from the KLN 90B's settings

Spec section 8, step 2. No behavior change.

**Interfaces:**
- Produces: `new RemarksManager(bus: EventBus, slots: UserSettingManager<RemarkSettingsTypes>, options: {slotCount: number, lineLength: number})`,
  with `RemarkSettingsTypes` (declared in `RemarksManager.ts`): `{remarkFormat: number; [slot: \`rmk${number}\`]: string}`
  or the closest form the SDK's `UserSettingManager` types accept. `KLN90BCore` passes
  `KLN90BUserRemarkSettings.getManager(bus)`, `{slotCount: NUM_REMARKS, lineLength: 11}`. The blank of an empty line
  is `' '.repeat(lineLength)`.

- [ ] **Step 1:** Change the constructor; drop the unused `KLN90BUserSettings` parameter. Update the callers and
  `RemarksManager.test.ts`'s construction.
- [ ] **Step 2:** `npm test` and `npm run typecheck` in the root: all pass, no test changed but the construction.
- [ ] **Step 3: Commit** — `RemarksManager takes its slots, their number and the line length from the unit`.

### Task 3: Move `RemarksManager` to the core

**Files:** `git mv kln90b/src/settings/RemarksManager.ts klncore/src/settings/RemarksManager.ts`,
`git mv kln90b/test/unit/settings/RemarksManager.test.ts klncore/test/unit/settings/RemarksManager.test.ts`.

- [ ] **Step 1:** Move; fix imports (`@klncore/…`). The test builds its slots from a small settings manager of its
  own instead of `KLN90BUserRemarkSettings` if that class is in its way; page numbers in comments name their guide.
- [ ] **Step 2:** `npm test`, `npm run typecheck` in the root; `git diff -M --name-status HEAD` shows renames.
- [ ] **Step 3: Commit** — `Move RemarksManager to the core`.

### Task 4: Move the airspace search to the core

Spec section 5, move 1.

**Files:** `git mv` `kln90b/src/data/navdata/{BoundaryUtils,AirspaceAreas,NearestUtils}.ts` to
`klncore/src/data/navdata/`, their tests from `kln90b/test/unit/data/navdata/` to `klncore/test/unit/data/navdata/`,
and `kln90b/test/harness/navdata/airspaces.ts` to `klncore/testing/navdata/airspaces.ts` (with what it imports from
the KLN 90B's harness, e.g. `distanceToBoxNm`, if that is unit-free; otherwise the part the moved tests need).

- [ ] **Step 1:** Move in that order (one commit for the three sources and their tests is fine: they form one import
  chain). `NearestUtils.test.ts` imports `MAX_USER_WAYPOINTS` and `clearStatic` from the KLN 90B: give it a limit
  constant of its own and the core's static reset (`klncore/testing/sim/staticCaches.ts`), and report the change.
- [ ] **Step 2:** `npm test`, `npm run typecheck` in the root; renames in `git diff -M --name-status`.
- [ ] **Step 3: Commit** — `Move NearestUtils, AirspaceAreas and BoundaryUtils to the core`.

### Task 5: Move `TimezoneService` to the core

**Files:** `kln90b/src/services/TimezoneService.ts` → `klncore/src/services/TimezoneService.ts`; its test
`kln90b/test/unit/services/TimezoneService.test.ts` → `klncore/test/unit/services/`; `answerTimezone` of
`kln90b/test/harness/timezone.ts` → `klncore/testing/sim/timezone.ts` on the core's sim environment
(`coreSimEnv()`), the KLN 90B's harness re-exporting or importing it.

- [ ] **Step 1:** Move; `npm test`, `npm run typecheck` in the root.
- [ ] **Step 2: Commit** — `Move TimezoneService and its test fake to the core`.

### Task 6: `AirportNameFormatter`: the length as a parameter, then the move

**Interfaces:** `AirportNameFormatter.format(rawName: string, length: number): string`. The KLN 90B passes 22.

- [ ] **Step 1 (cut, commit of its own):** the parameter; callers and `AirportNameFormatter.test.ts` pass 22.
  `npm test -w kln90b`. Commit — `AirportNameFormatter takes the length of the name`.
- [ ] **Step 2 (move):** `kln90b/src/data/AirportNameFormatter.ts` → `klncore/src/data/`, its test with it; one new
  core test `shortens a name to 16 cells by the same rules (KLN 89 3-26)` with a literal name and result. Commit —
  `Move AirportNameFormatter to the core`.

### Task 7: Move `Frequencies.ts` to the core

**Files:** `kln90b/src/data/navdata/Frequencies.ts` → `klncore/src/data/navdata/`; its test. It imports `padFixed`
from `kln90b/src/data/NumberFormat.ts`: move `NumberFormat.ts` whole first as a commit of its own if it is unit-free
(it is the same format code in both units), else move `padFixed` alone into a core file and let `NumberFormat.ts`
re-export it.

- [ ] **Step 1:** Move(s); `npm test`, `npm run typecheck` in the root. Commit(s) — `Move Frequencies to the core`.

### Task 8: The runway texts, cut out and moved

**Interfaces:** `klncore/src/data/navdata/RunwayTexts.ts`: `getKLNSurfaceString(runway: AirportRunway): string`,
`getKLNLightingString(runway: AirportRunway): string` (the bodies of `Apt3ListPage.tsx`, unchanged).

- [ ] **Step 1 (cut):** move the two functions into `kln90b/src/data/navdata/RunwayTexts.ts`; `Apt3ListPage` and
  `AirportCoordOrNearestView` import them there. Commit — `The runway surface and lighting texts in a file of their own`.
- [ ] **Step 2 (move):** to `klncore/src/data/navdata/RunwayTexts.ts`, with a core test
  `names a hard, a turf and a water runway and each lighting` (literal results, the water one `''`). Commit —
  `Move the runway texts to the core`.

### Task 9: The trainer check of the airport pages

Spec section 10. An agent run on the KLN 89 trainer (the VM is running; never start or stop it; the trainer may be
started and stopped; record in `docs/kln89-trainer-record.md`; the helper and the screen reader are in
`D:/from7/x-plane/KLN90/claude-index/tools/kln89-trainer`, the memory `kln89-trainer-vm.md` says how).

- [ ] **Step 1:** Read by the dot, with cell numbers: APT 1 to 6 of KMSN (several runways and frequencies) and of a
  small field of the demo database; each sub-page of APT 4 and 5; APT 1 to 6 for an ident without a match (the
  dashes); `*No Runway Data` if an airport without runways exists; the first clockwise and counter-clockwise click on
  an empty remark line and on one with text; ENT on a line (where the cursor goes after line 3); whether the ident is
  a cursor stop while a remark line is being edited. Store nothing (no remark left behind).
- [ ] **Step 2:** Add a dated block to the trainer record; correct the cells in the spec's section 6 sketches and its
  section 8 where the trainer differs. Commit — `The trainer's airport pages, 2026-12-05`.

### Task 10: The KLN 89's wiring for airports

Spec sections 7, 8 (the KLN 89's store), 9.

**Files:** see the file structure (`KLN89BUserSettings.ts`, `KLN89BUserRemarkSettings.ts`, the saver,
`VolatileMemory.ts`, `KLN89BCore.ts`, `Page.tsx`, `boot.ts`, `navdata.ts`, `builders.ts`), test
`kln89/test/render/Storage.test.ts`, `kln89/test/unit/data/VolatileMemory.test.ts`,
`kln89/test/render/Services.test.ts`.

**Interfaces:**
- Produces: `KLN89BUserSettingsTypes.lastApt: string` (V2 ICAO, default `''`); `KLN89BUserRemarkSettings` with
  `rmk0` .. `rmk99` (default `''`) and `remarkFormat` (default 2), saved by `KLN89BSettingSaveManager` under the same
  `KLN89B.<ATC MODEL>.profile_1` key prefix; `PageProps.remarks: RemarksManager` (`{slotCount: 100, lineLength: REMARK_LINE_LENGTH}`, 16 by the maintainer's decision of 2026-12-05);
  `PageProps.nearestUtils: NearestUtils` (its `init()` at the boot; only `getAirspacesAt` is used); `memory.aptPage:
  WaypointPageState`; `memory.bearingTo.apt: boolean` (true at a power-on); `SCANLIST_TYPES` with `'apt'`;
  `BootOptions.airspaces?: BoundaryFacility[]` passed to `MemoryFacilityClient`; `AirportOptions` of the core's
  builder gains `frequencies?: FacilityFrequency[]`, `approaches?: ApproachProcedure[]` (name and `approachType`
  enough), `privateType?: AirportPrivateType`, `city?` exists; `testDatabase()` gains the airports of task 11 onwards.
- [ ] **Step 1: Write the failing tests:** Storage: `keeps lastApt and the remark slots under KLN89B keys and leaves
  the KLN 90B's rmk slots alone`; VolatileMemory: `resets aptPage and bearingTo.apt at a power-on`; Services: the
  props carry `remarks` and `nearestUtils`, and `scanlists.aptScanlist` gets entries from the test database.
- [ ] **Step 2:** Run (`npx vitest run` in `kln89`): FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** `npm test` in the root, `npm run typecheck`: PASS.
- [ ] **Step 5: Commit** — `The KLN 89's airport scan list, remark store and airspace search`.

### Task 11: `AirportSelector`, `AptPage`, APT 1 and APT 2

Spec section 6 (APT 1, APT 2, the common part), 6a.

**Interfaces:**
- Consumes: task 10's props and memory; `WaypointPage<T>` and `WaypointSelector<T>` of session 4;
  `AirportNameFormatter.format(name, 16)`; `getRegionOrCountry` and the KLN 89's `Countries.ts` (extend it with a
  `regionOrCountryOf(facility)` that applies `KLN89_COUNTRIES` the same way `countryOf` does).
- Produces: `class AirportSelector extends WaypointSelector<AirportFacility>` (4 cells, `FacilitySearchType.Airport`,
  database airports); `abstract class AptPage extends WaypointPage<AirportFacility>` (`pageType = 'APT'`,
  `scanlist()` the airport list, `typeState()` `memory.aptPage`, `lastSetting()` `'lastApt'`, `newSelector()`);
  `Apt1Page`, `Apt2Page` with the constructor `(props: PageProps, approval: AirportFacility | null = null)`;
  `WaypointPage.lastSetting()`'s return type gains `'lastApt'`. `PageTrees.ts` puts the classes into APT 1 and 2.
- [ ] **Step 1: Write the failing tests** (`AptPage.test.ts`, airports added to `testDatabase()`: `KAAA` named
  `ADAMS FIELD`, city `LITTLE ROCK, AR`, region `K7`, elevation 263 ft; a military `KMIL`; a private `KPRV`; a
  heliport `KHEL` with no runway; one airport whose name needs the 3-26 rules):
  - `APT 1 shows ident, elevation in 10 ft steps, name, city and state` → rows equal the trainer's cells, e.g.
    row 0 `' KAAA     260ft'` placed from cell 7.
  - `APT 1 shows the elevation in meters with SET 8 on meters` → `80m` for 263 ft.
  - `APT 1 shows MILITARY, PRIVATE and HELIPORT on row 3`; `HELIPORT wins over PRIVATE` (a private heliport).
  - `APT 1 shortens a long name by the rules of 3-26`.
  - `APT 2 shows the position and the bearing line, and CLR toggles To and Fr`.
  - `the inner knob walks APT 1 to APT 6 for the same airport and wraps to APT 1`.
  - `the ident is entered and scanned as on VOR 1` (one fill-in, one scan step each way, the prefix scan).
  - `the last airport is shown after a power cycle` (`powerCycleToFrame`).
  - `an ident without a match shows the typed cells and the dashes of each page`.
  - `a heliport is in the scan list and found by its ident`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS, `npm test -w kln89`, typecheck.
- [ ] **Step 5: Commit** — `APT 1 and APT 2`.

### Task 12: APT 3

Spec section 6, APT 3.

**Interfaces:**
- Consumes: `props.nearestUtils.getAirspacesAt(lat, lon, maxItems, filter)`, `TimezoneService.getTimezoneInfo`,
  `answerTimezone` (core testing), the airspace builders (core testing), `props.clock`.
- Produces (in `kln89/src/pages/AirportRows.ts`, pure functions, unit-tested):
  `environmentText(airspaces: LodBoundary[]): string` (`'CL B'`, `'CL C'`, `'TMA'`, `'CTA'`, `'TRSA'` if the SDK
  has the type, `''`), `zoneText(now: TimeZoneInfo, longestDay: TimeZoneInfo): string` (`'UTC-06(-05DT)'`,
  `'UTC+01'`), `approachTexts(approaches: readonly ApproachProcedure[]): {left: string, gps: boolean}`.
- [ ] **Step 1: Write the failing tests.** Unit (`AirportRows.test.ts`): each environment and its precedence; zones
  `-6` with daylight, `+1` without, `+5.5` → `UTC+05`, `-3.5` → `UTC-03`; approaches: ILS + RNAV → `ILS`, gps true;
  VOR only → `NP APR`, false; LOC only → `NP APR`; none → `NO APR`. Render: `APT 3 shows CL C, the zone, a blank fuel
  row and ILS with GPS`; `APT 3 shows the zone only after the sim answered` (blank before); **review focus 1:**
  `APT 3 never shows the zone or environment of the airport before` → airport A with a delayed airspace search
  (`MemoryFacilityClient`'s delay) and a zone answer, turn to B before A's answers arrive, advance: row 0 and row 1
  are B's.
- [ ] **Step 2:** FAIL. **Step 3:** implement; a counter per airport change drops stale answers, as `WaypointPage`
  does. **Step 4:** PASS. **Step 5: Commit** — `APT 3`.

### Task 13: APT 4 and APT 5

Spec section 6, APT 4, APT 5.

**Interfaces:**
- Consumes: `getKLNSurfaceString`, `getKLNLightingString`, `formatFrequency`, `isAfis` (core); `props.unitFormat`.
- Produces (in `AirportRows.ts`): `runwayRows(airport: AirportFacility, unitFormat: UnitFormat): string[][]` (at most
  every runway, longest first, two per sub-page; the maintainer, 2026-12-05), `frequencyRows(airport: AirportFacility): string[]` (type 0 left
  out, the sim's order). The pages set `numPages` in the display tick and reset `currentPage` to 0 on an airport
  change.
- [ ] **Step 1: Write the failing tests.** `APT 4 shows two runways per sub-page, longest first, as APT+4`;
  `APT 4 pads a one-digit runway number (14 /32)`; `APT 4 shows the length in meters`; `APT 4 shows *No Runway Data
  for a heliport`; `APT 4 lists all seven runways of an airport on four sub-pages`; `APT 5 shows three frequencies per sub-page as APT+5`;
  `APT 5 shows HF in kHz, AFIS by name (#481), RDO for FSS and leaves out ILS frequencies`; `APT 5 without comm
  frequencies shows blank rows`; **review focus 2:** `a new airport starts APT 4 and APT 5 at the first sub-page and
  the page id follows` (on sub-page 3 of APT 4, scan to an airport with one runway: `APT 4`, its runway shown).
- [ ] **Step 2–4** as above. **Step 5: Commit** — `APT 4 and APT 5`.

### Task 14: The remark editor and APT 6

Spec section 6 (APT 6), section 8 (the editing).

**Interfaces:**
- Produces: `class RemarkEditor extends Editor<string>` in `kln89/src/controls/editors/RemarkEditor.tsx` with 14
  cells, the character set `A`–`Z`, `0`–`9`, `-`, blank (wrapping), the first clockwise click clearing to `A` and
  blanks, `keyboard(key)` for letters, digits, `-` and `' '`, and `enterCallback(line: string)`; or, if `Editor`'s
  part model does not fit a 14-cell free text, a field of its own implementing the same `Field` interface (decide by
  reading `Editor.tsx`; say which in the report). `KLN89BCore` maps the space bar to `${EVT_KEY}: ` . `Apt6Page` uses
  three `RemarkEditor`s; ENT on a line stores it (`props.remarks.saveRemarks(icao, lines)`) and focuses the next line.
  A full store throws (`RemarksManager`); the page shows the scratchpad `Remrks`/`Full` (appendix C) and the line goes
  back to blank.
- [ ] **Step 1: Write the failing tests.** Unit or render for the editor: the order of the set both ways; the first
  click; ENT; CLR restores the old line; a key types and moves on. Render: `APT 6 shows [Remarks] without a remark`;
  `a remark entered by knob is shown and kept over a power cycle`; `a remark typed with the keyboard, with a blank
  from the space bar`; `ENT moves the cursor to the next line`; `a remark cleared to three blank lines stays, shows blank lines and no [Remarks]` (#567, task 13b); **review focus
  3:** `an open edit is dropped when the airport changes or the power goes` (old line stored, no exception);
  **review focus 4:** `the 101st remark is refused with Remrks Full` (storage pre-filled with 100 slots).
- [ ] **Step 2–4** as above. **Step 5: Commit** — `APT 6 with the remark editor`.

### Task 13a: The KLN 90B lists all runways on APT 3 (`fixes #566`)

KLN 90B only. `kln90b/src/pages/right/Apt3ListPage.tsx` `buildRunwayList` drops its `.slice(0, 5)`; the list pages follow
from the count (`numPages`). Test in `kln90b/test/render/pages/right/` (the APT 3 tests): an airport with seven runways
shows all seven, longest first, over the pages it needs; it fails before the change. Commit `fixes #566 APT 3 lists every
runway of an airport`.

### Task 13b: A remark cleared to blank lines is kept (`fixes #567`)

Core (`klncore/src/settings/RemarksManager.ts`): `saveRemarks` stores three blank lines instead of deleting the remark;
only `deleteRemarks` removes it. The RMKS FULL rule counts such a remark. Tests: the core's RemarksManager tests (a blank
remark stays, keeps its slot over a reload, is listed); the KLN 90B's APT 5 and OTH 4 tests that relied on the deletion
change to the list's delete (list each). Commit `fixes #567 A remark cleared to blank lines stays until it is deleted on
the remarks list`. The KLN 89's REMARK_LINE_LENGTH becomes 16 in task 14 (its own decision, no issue).

### Task 13c: Pin #565

`kln90b`: an `it.fails` test in the APT 2 tests: a database airport of 815 ft shows `820` on APT 2 (#565). Confirm it fails as
a plain `it`. Commit `references #565 Pin: an airport elevation that ends in 5 ft rounds by float noise on APT 2`.

### Task 13d: Runways numbered by true heading (core only; the KLN 90B part dropped, #568 not planned)

Spec section 6, APT 4 (the designation). Core: in `klncore/src/data/navdata/RunwayTexts.ts`, a function that tells a
runway numbered by true heading, `isTrueHeadingRunway(runway: AirportRunway, magvarEast: number): boolean` (the
variation at the runway, east positive, from the unit's variation model; the caller supplies it), by the spec's rule
(the number fits the true direction within 10 degrees and not the magnetic one), and the designation text
`runwayDesignation(runway: AirportRunway, separator: string): string` (each end padded to three cells, joined by the
separator) if both units can share it. Core unit tests with literals: a BGTL-like 8-26 at 84.9 degrees true with 37
degrees W is true; a CYRB-like 17-35 at 166.7 with 22 W is true; a KORD-like 4-22 at 39.5 with 3.5 W is not; a runway
that fits neither is not; the wrap at north (a 36-18 runway at 2 degrees true). The KLN 90B's APT 3
(`Apt3ListPage.tsx`) uses it with the variation of its `KLNMagvar` at the runway and shows its font's small `t` (check
the KLN 90B's TTF for a small t among its small letters; if it has none, report NEEDS_CONTEXT); a render test there.
Commit `fixes #568 APT 3 marks a runway numbered by true heading`. The KLN 89's APT 4 uses the same function in task 13
with its `small-t` glyph (a \u escape, docs/font.md).

### Task 15: The approval of an airport

Spec section 7.

**Files:** `kln89/src/pages/WaypointConfirmPage.tsx` (`viewsOf` for `'APT'`: the six classes with the airport),
`kln89/test/render/pages/WaypointConfirmPage.test.ts`, `Set1Page.test.ts`.

- [ ] **Step 1: Write the failing tests.** `an airport typed on SET 1 is approved on APT 1 with its ident in reverse
  video`; `the inner knob walks the six airport pages in the approval`; `APT 4 shows its first sub-page in the
  approval`; `CRSR leaves the unit on the APT page shown with the airport current`; `ENT approves, CLR drops`; the
  existing USR placeholder test stays green.
- [ ] **Step 2–4** as above; drop the `AIRPORT_IDENT_CELLS` placeholder path. **Step 5: Commit** — `The approval of an
  airport shows its APT pages`.

### Task 16: The cost of the airport scan list, and the full check

Spec section 7, tick cost.

- [ ] **Step 1:** A throwaway benchmark (not committed) as in session 4: a memory database with 40 000 airports
  besides the session 4 sizes; the longest synchronous stretch of the scan lists' build and of a jump to the middle
  of the airport list. Report the numbers ×10 against 33 ms.
- [ ] **Step 2:** `npm run typecheck`, `npm test`, `npm run build` in the root; the Node search for characters above
  U+007F. All clean.

### Task 17: The documents

- [ ] **Step 1:** `kln89/CLAUDE.md` (APT pages built, the remark store, heliports as a difference from the KLN 90B,
  the props `remarks` and `nearestUtils`, `lastApt` and the remark keys); `kln89/docs/architecture.md`;
  `klncore/CLAUDE.md` if it lists the core's files; `kln90b/docs/architecture.md` for #562 and the moves; the README
  of the root if it lists the KLN 89's pages; the root `CLAUDE.md`'s project table.
- [ ] **Step 2:** The roadmap: block 5 done with "Against the plan"; "Left for later": remove session 5's entries,
  add for session 7 the heliports in the nearest airports (spec 6a) and that `NearestUtils` is in the core with its
  VOR searches unused by the KLN 89 (which has `NearestVor`); for session 8 the message `All Wpt Remarks Used`; the
  calls of spec section 11 under "No source". The trainer record has task 9's block.
- [ ] **Step 3: Commit** — `The documents of session 5`.
