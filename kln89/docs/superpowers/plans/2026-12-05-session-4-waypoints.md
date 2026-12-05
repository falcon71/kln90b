# Session 4: Data Entry, VOR/NDB/INT Pages, Keyboard Input: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89B shows any VOR, NDB or intersection by ident or by scanning on VOR, NDB and INT 1 and 2, takes
its position by an ident, has SET 5, the approval and the Duplicate Waypoint page, and takes PC keyboard input.

**Architecture:** The KLN 90B's engine files for scanning, the VOR filter, the nearest VOR and the magnetic model move
to `klncore` (one commit per move, `KLNMagvar` after a cut). The KLN 89 gets its own pages and controls under the
KLN 90B's class names, on its existing page model (`FourLinePage`, `CursorController`, the page and overlay stacks).

**Tech Stack:** TypeScript (target es2017), `@microsoft/msfs-sdk` FSComponent JSX, Vitest (stages `unit` and
`render`), the harness in `kln89/test/harness/` and `klncore/testing/`.

**Spec:** [docs/superpowers/specs/2026-12-05-session-4-waypoints-design.md](../specs/2026-12-05-session-4-waypoints-design.md).
Read it whole before a task; a task names the section it implements and does not repeat it.

## Global Constraints

- Read the root `CLAUDE.md`, `kln89/CLAUDE.md` and `klncore/CLAUDE.md` first. Work on the branch
  `kln89-session4-waypoints`.
- A cut or a move is a commit of its own that changes no behavior: tests move with the code, the KLN 90B's tests pass
  unchanged but for import paths. Use `git mv`. After a change in the core run `npm test` in the root (all three
  projects) and `npm run typecheck`.
- The core imports from no unit, and never takes the unit type. A page number in a core comment names its guide
  (`KLN 89 3-23`, `KLN 90B 3-29`).
- DOM changes only in display ticks. Every text element carries `data-row` and `data-column`; hiding is by `d-none`
  only; nothing covers; at most one font class per element.
- Special glyphs (the degree sign, the underscore glyph, the arrow) are `\u` escapes in source and tests. After every
  edit run the Node search for characters above U+007F over `src/` and `test/` (`kln89/CLAUDE.md`, "Conventions").
- Every value with a unit goes through `props.unitFormat`.
- Storage keys start with `KLN89B.`; every new setting gets its case in `kln89/test/render/Storage.test.ts`.
- The KLN 89's texts are the ones of the spec, by the cell. No KLN 90B text is carried over.
- A KLN 89 bug found on the way is fixed if cheap, else entered in the roadmap. A KLN 90B bug, also in core code the
  KLN 90B runs, goes to a GitHub issue (ask the session lead; do not fix it).
- Every behavior gets a test with an input other than the default (another unit, another SET 5 character, west and
  south, a second waypoint type).
- Commits: plain sentences, American English, ending with the `Co-Authored-By` line the session gives. Never push.
- Columns in this plan are cells of the whole screen, 0 to 22; rows are 0 to 3. `screen.text()[row]` is the 23-cell
  row.

## Review Focus

Conditions the spec implies and that bite a pilot; each has its test in the task named.

1. **Late answers.** The knob is turned faster than a facility search answers: the page shows the result of the last
   click, never an older one that arrived later (task 9; also `Ref` in task 15 and the scan in task 11).
2. **Power-off with a search pending.** A fill-in, a scan step or a `Ref` search is in flight at the power-off: after
   the next power-on no stale result shows and no error page comes (task 9).
3. **An empty or unfinished list.** A database without any NDB, or a scan before the list answered: dashes, no
   exception, and the scan does nothing (task 9).
4. **No valid position or variation.** No fix, and a position north of N 74: the bearing line shows its dashes
   without a fix, and true bearings (variation 0) outside the coverage (task 8).
5. **Keys nobody takes.** A letter typed while the cursor is on `Ok?`, on the approval page or on the Duplicate
   page: nothing happens, keyboard mode stays on, no exception (task 18).

---

## File Structure

```
klncore/src/data/Text.ts                              moved
klncore/src/data/navdata/DatabaseVor.ts               moved
klncore/src/data/navdata/Scanlist.ts                  moved, then the list choice and the prefix step
klncore/src/data/navdata/NearestVorSearch.ts          moved
klncore/src/data/navdata/KLNMagvar.ts                 cut in kln90b, then moved
klncore/src/data/navdata/MagvarCoverage.ts            moved with it
klncore/src/data/CountryMap.ts                        moved or copied (task 14 decides)

kln89/src/HEvents.ts                                  + EVT_KEYBOARD, EVT_KEY
kln89/src/KLN89BCore.ts                               new services, the key events
kln89/src/data/VolatileMemory.ts                      + waypoint page states, bearing choices
kln89/src/data/Format.ts                              latitude, longitude, distance, bearing as cells
kln89/src/data/navdata/NearestVor.ts                  lazy VOR session over NearestVorSearch
kln89/src/data/navdata/ReferenceAirport.ts            radial by KLNMagvar
kln89/src/data/navdata/WaypointTypes.ts               type of a facility: page type, text, last-waypoint setting
kln89/src/settings/KLN89BUserSettings.ts              + defaultFirstCharacter, lastVor, lastNdb, lastInt
kln89/src/services/KeyboardService.ts
kln89/src/controls/PageContainer.tsx                  the hidden input, the click
kln89/src/controls/StatusColumn.tsx                   *KYBD*
kln89/src/controls/IdentCells.ts                      the cell rules both ident controls use
kln89/src/controls/selects/WaypointSelector.tsx       + VorSelector, NdbSelector, IntersectionSelector (one file each)
kln89/src/controls/editors/WaypointEditor.tsx
kln89/src/controls/BearingField.tsx
kln89/src/controls/DuplicateList.tsx                  the list both Duplicate pages show
kln89/src/pages/WaypointPage.tsx                      base, with the scan handler
kln89/src/pages/VorPage.tsx  NdbPage.tsx  IntPage.tsx
kln89/src/pages/WaypointConfirmPage.tsx
kln89/src/pages/DuplicateWaypointPage.tsx
kln89/src/pages/startup/StartupDuplicateWaypointPage.tsx
kln89/src/pages/Set5Page.tsx
kln89/src/pages/Set1Page.tsx, startup/InitializationPage.tsx, PageTrees.ts, MainPage.tsx   modified
kln89/test/harness/FrontPanel.ts                      + type(text), keyboard()
kln89/test/harness/navdata.ts                         the test database of this session
```

Tests mirror the source path under `kln89/test/render/` (pages, controls) and `kln89/test/unit/` (`IdentCells`,
`Format`), and under `klncore/test/unit/` for the core.

**The test database** (`kln89/test/harness/navdata.ts`, task 7), built with the core's builders. `HOME` is N 47 E 8.
Every later task uses these names; add to it rather than building facilities in a test:

| Kind | Idents |
|---|---|
| VOR | `BAE` (N 43°07.01' W 88°17.06', 116.40, variation 2° E, name `BADGER`), `BAL`, `BZ`, `KLO` (N 47°27.42' E 8°32.73', 114.85, 3° E, `KLOTEN`), `TRA` (N 47°41.37' E 8°26.22', 114.30, 2° W, `TRASADINGEN`), `ZUE` |
| VOR, not in the database | a localizer `ILS` and a TACAN `TAC` (dropped by `isInDatabase`) |
| NDB | `AIG` (347 kHz, `ANTIGO`), `BZ` twice (regions `LS` and `ED`, the nearer to `HOME` in `LS`), `9A` |
| Intersection | `ADAME`, `BADAN`, `BURNT`, `BV1`, `CANNE`, `02OBK` |
| Airport | `KAIG` |

---

### Task 1: Move `Text.ts` to the core

**Files:** `kln90b/src/data/Text.ts` → `klncore/src/data/Text.ts`; `kln90b/test/unit/data/Text.test.ts` →
`klncore/test/unit/data/Text.test.ts`; import lines in `kln90b`.

- [ ] `git mv` both files; change the imports in `kln90b` to `@klncore/data/Text`.
- [ ] Run `npm run typecheck` and `npm test` in the root. Expected: all green, no test count lost (compare the
      totals of `klncore` and `kln90b` before and after: the sum is the same).
- [ ] Commit: `Move Text.ts to the core`.

### Task 2: Move `DatabaseVor.ts`

As task 1, for `kln90b/src/data/navdata/DatabaseVor.ts` and `test/unit/data/navdata/DatabaseVor.test.ts` →
`klncore/src/data/navdata/` and `klncore/test/unit/data/navdata/`. A core comment that cites a page names its guide.
Commit: `Move DatabaseVor.ts to the core`.

### Task 3: Move `Scanlist.ts`

As task 1, for `Scanlist.ts` with `Scanlist.test.ts` and `ScanlistStress.test.ts`. If a test needs the KLN 90B's
harness, it stays in `kln90b` with a first-line comment that says why. Commit: `Move Scanlist.ts to the core`.

### Task 4: Move `NearestVorSearch.ts`

As task 1, with `NearestVorSearch.test.ts`. `NearestUtils.ts` and its test stay. Commit:
`Move NearestVorSearch.ts to the core`.

### Task 5: Cut `KLNMagvar` from `Sensors` and the volatile memory

**Files:** `kln90b/src/data/navdata/KLNMagvar.ts`, `kln90b/src/KLN90BCore.ts:450`, every `new KLNMagvar` in
`kln90b/test`.

**Interfaces, produces:**

```ts
export interface MagvarState {
    userMagvar: number;                      // read by getCurrentMagvar, set to 0 by tick() while the variation is valid
    obsWaypoint(): LatLonInterface | null;   // the active waypoint while the unit is in an OBS mode, else null
}
export class KLNMagvar implements CalcTickable {
    constructor(position: () => LatLonInterface, state: MagvarState)
    // every public method unchanged
}
```

- [ ] In `KLN90BCore` pass `() => sensors.in.gps.coords` and an adapter object over `memory.navPage`: `userMagvar`
      as a getter and setter on `navPage.userMagvar`; `obsWaypoint()` returns `navPage.activeWaypoint.getActiveWpt()`
      when `navPage.navmode` is `ENR_OBS` or `ARM_OBS`, else null. `isMagvarValid` becomes: inside the coverage, and
      `obsWaypoint()` null or inside the coverage.
- [ ] `npm test -w kln90b` and `npm run typecheck`. Expected: green without a changed assertion; only constructor
      calls in tests change.
- [ ] Commit: `Cut KLNMagvar from the sensors and the volatile memory`.

### Task 6: Move `KLNMagvar.ts` and `MagvarCoverage.ts`

As task 1, with `test/unit/data/navdata/KLNMagvar.test.ts`. The render test of `KLNMagvar` boots a KLN 90B and
stays. Name the guide of every page number in the two files' comments (`KLN 90B 5-44`). Commit:
`Move KLNMagvar.ts and MagvarCoverage.ts to the core`.

### Task 7: The core's additions and the KLN 89's wiring

**Spec:** sections 5 (additions) and 6.

**Files:** `klncore/src/data/navdata/Scanlist.ts`, `klncore/test/unit/data/navdata/Scanlist.test.ts`;
`kln89/src/KLN89BCore.ts`, `pages/Page.tsx`, `data/VolatileMemory.ts`, `settings/KLN89BUserSettings.ts`,
`data/navdata/NearestVor.ts`, `data/navdata/ReferenceAirport.ts`, `data/navdata/WaypointTypes.ts`,
`test/harness/navdata.ts`, `test/render/Storage.test.ts`.

**Interfaces, produces:**

```ts
// klncore Scanlist.ts
export type ScanlistType = 'apt' | 'vor' | 'ndb' | 'int' | 'sup';
class Scanlists { constructor(facilityLoader, bus, types?: readonly ScanlistType[]) }  // default: all, as today
// a list not built is a Scanlist that isEmpty() and whose init() resolves null
interface Scanlist {
    /** The next ident in the direction that starts with the prefix, or null at the end of the prefix's group. */
    getNextWithPrefix(icao: IcaoValue, direction: -1 | 1, prefix: string): Promise<IcaoValue | null>;
}

// kln89 PageProps additions
scanlists: Scanlists;  magvar: KLNMagvar;  nearestVor: NearestVor;

// kln89/src/data/navdata/NearestVor.ts
export class NearestVor { constructor(loader: KLNFacilityLoader); find(lat: number, lon: number): Promise<VorFacility | null> }

// kln89/src/data/navdata/WaypointTypes.ts
export type WaypointType = 'APT' | 'VOR' | 'NDB' | 'INT' | 'USR';
export function waypointType(facility: Facility): WaypointType;   // a user waypoint (isUserWaypoint) is 'USR'

// kln89/src/data/VolatileMemory.ts
export interface WaypointPageState {
    facility: Facility | null;      // null: no match, or nothing loaded yet
    ident: string;                  // what the ident cells show
    lastMatch: IcaoValue | null;    // the scan's start when facility is null (#202)
}
memory.vorPage, memory.ndbPage, memory.intPage: WaypointPageState
memory.bearingTo: {vor: boolean, ndb: boolean, int: boolean}   // true: 'To'; reset to true at a power-on

// settings
defaultFirstCharacter: string ('A');  lastVor: string ('');  lastNdb: string ('');  lastInt: string ('')
```

- [ ] **Core test first** (`Scanlist.test.ts`): `getNextWithPrefix` over idents `BADAN, BURNT, BV1, CANNE` with
      prefix `B`: from `BADAN` forward gives `BURNT`, from `BV1` forward gives null, from `BADAN` backward gives
      null; with prefix `BU` from `BURNT` both directions give null; with prefix `` it equals `getNext`. And:
      `new Scanlists(loader, bus, ['vor'])` has an NDB list with `isEmpty()` true whose `init()` resolves null,
      and issues no NDB search (count the client's calls). Run, see them fail, implement, run. `getNextWithPrefix`
      never uses the index jump of the top scroll speed past the group: at the group's border it returns the last
      or first entry of the group if that is not `icao`, else null.
- [ ] Commit the core change with its tests: `The scan lists build a choice of types and step within a prefix`.
- [ ] **KLN 89 tests** (`test/render/Wiring.test.ts`, new):
    - `NearestVor.find` returns `KLO` from `HOME`, never the localizer or the TACAN, and null over a database
      without VORs. Two `find` calls open one session (count on the client).
    - `ReferenceAirportSearch`: with an airport whose position has an SDK variation different from 0, the radial
      equals `magvar.trueToMag(radialTrue, KLNMagvar.getReferenceMagvar(airport))`; build the expectation from
      literals of the test, not by calling the search's own code path.
    - After a power cycle `memory.vorPage` is a fresh state and `memory.bearingTo.vor` is true.
    - `Storage.test.ts`: the four new settings are saved under `KLN89B.` and no KLN 90B key is read or written.
- [ ] Implement. `KLN89BCore.init()` builds `Scanlists` with `['vor', 'ndb', 'int']` and `KLNMagvar` with the
      receiver's position and `{userMagvar: 0, obsWaypoint: () => null}`; `KLNMagvar` joins `InputsTick` after the
      receiver. At every power-on each built list's `init()` runs through `reportErrors`, not awaited.
      `NearestVor` uses the radius 1000 NM and the VOR filter of `kln90b/src/data/navdata/NearestUtils.ts:46-62`
      (VOR, VOR-DME, VORTAC).
- [ ] `npm test` in the root, `npm run typecheck`. Commit: `The KLN 89B's scan lists, magnetic model and nearest VOR`.

### Task 8: The formats and the bearing field

**Spec:** section 7, "`BearingField` and the displays".

**Files:** `kln89/src/data/Format.ts`, `kln89/src/controls/BearingField.tsx`; tests
`test/unit/data/Format.test.ts`, `test/render/controls/BearingField.test.ts`.

**Interfaces, produces:**

```ts
export function formatLatitude(lat: number | null): string;    // 11 cells: 'N 43\u00B007.01\'' / '- --\u00B0--.--\''
export function formatLongitude(lon: number | null): string;   // 11 cells: 'W 88\u00B017.06\'' / '----\u00B0--.--\''
export function formatDistance4(value: number | null): string; // 4 cells: '25.0', ' 5.7', ' 149', '9999', '----'
export function formatBearing3(deg: number | null): string;    // 3 cells: '315', ' 26', '  8', '  0', '---'

export class BearingField implements Field {
    /** bearing(): the true bearing to the waypoint and the distance in NM from the present position, or null. */
    constructor(props: PageProps, row: number, toChoice: {get(): boolean, set(to: boolean): void},
                target: () => Facility | null)
    // draws 14 cells from column 7: '>315\u00B0To 25.0nm'
}
```

- [ ] **Tests, `Format`:** the literals above; `formatLongitude(-133.5)` is `'W133\u00B030.00\''`;
      `formatLatitude(-0.5)` is `'S  0\u00B030.00\''`; `formatDistance4(99.96)` is `' 100'`; `formatDistance4(12345)`
      is `'9999'`; `formatBearing3(359.6)` is `'  0'`; minutes never round to `60.00`.
- [ ] **Tests, `BearingField`** on a test page, unit with a fix at `HOME`, target `KLO`:
    - the row reads `>` + bearing + `\u00B0To ` + distance + `nm` with `nm` in cells 19-20; the expected magnetic
      bearing is computed in the test from the true bearing and the SDK variation at `HOME` as literals.
    - CLR with the cursor on it shows `Fr` and the radial by the VOR's own variation (3° E for `KLO`, 2° W for
      `TRA`: the two radials differ from the reciprocal `To` by different amounts); CLR again shows `To`; the
      choice lands in `toChoice`.
    - the cursor's mask covers cells 8-13, look `UnderlineStaysLit`.
    - with `distanceUnit` km the unit reads `km` and the value is the kilometers.
    - **Review focus 4:** `poweredUnitWithoutFix()` shows `>---\u00B0To ----nm`; with the position at N 80 the `To`
      bearing equals the true bearing.
    - target null: `>---\u00B0To ----nm`.
- [ ] Implement; `isClearAccepted()` true, `isEnterAccepted()` false, `keyboard()` false. Run both stages.
- [ ] Commit: `The KLN 89B's coordinate, distance and bearing displays`.

### Task 9: The ident cells, the selectors, `WaypointPage`, VOR 1 and VOR 2

**Spec:** section 7 ("The ident cells", the selectors, without the pulled knob and `Dup Ident`), section 8 (VOR,
`WaypointPage`), section 5 (what a page shows before its list answered).

**Files:** `controls/IdentCells.ts`, `controls/selects/WaypointSelector.tsx`, `VorSelector.tsx`,
`pages/WaypointPage.tsx`, `pages/VorPage.tsx`, `pages/PageTrees.ts`; tests `test/unit/controls/IdentCells.test.ts`,
`test/render/pages/VorPage.test.ts`, `test/render/controls/selects/WaypointSelector.test.ts`.

**Interfaces, produces:**

```ts
// IdentCells.ts: pure functions, no DOM
export const FIRST_CELL_CHARS: readonly string[];   // A-Z then 0-9
export const LATER_CELL_CHARS: readonly string[];   // A-Z, 0-9, then ' ' (the blank between 9 and A)
export function stepChar(cell: number, current: string, direction: -1 | 1): string;
export function openingChar(defaultChar: string, direction: -1 | 1): string;   // 'K',1 -> 'K'; 'K',-1 -> 'J'; 'A',-1 -> '9'
export function withChar(ident: string, cell: number, char: string): string;   // the prefix a click searches: cells 0..cell

export abstract class WaypointSelector<T extends Facility> implements UiElement {
    protected constructor(props: PageProps, length: 3 | 5, searchType: FacilitySearchType,
                          state: WaypointPageState, changed: () => void)
    readonly children: UIElementChildren<...>;   // one Field per cell, each a cursor stop
    protected isValidResult(facility: Facility): boolean;   // true; VorSelector: isInDatabase
}
export class VorSelector extends WaypointSelector<VorFacility>   // length 3

export abstract class WaypointPage<T extends Facility> extends FourLinePage {
    protected abstract scanlist(): Scanlist;
    protected abstract state(): WaypointPageState;
    protected abstract lastSetting(): 'lastVor' | 'lastNdb' | 'lastInt';
    protected get facility(): T | null;
    protected changeFacility(facility: T | null, ident: string): void;   // writes the state, saves the last waypoint
    scanLeft(): boolean; scanRight(): boolean;
}
export class VorPage extends WaypointPage<VorFacility>   // pageType VOR
```

The page tree: read `PageTrees.ts` and `PageTreeController.ts` first. If a slot can hold one class for the numbers
1 and 2 (as OTH 2 holds sub-pages with `numPages`), do that only if the page id then reads `VOR 1` and `VOR 2`
without the `+`. Otherwise `Vor1Page` and `Vor2Page` extend an abstract `VorPage`. Say in the commit which, and use
the same form in task 10.

- [ ] **Tests, `IdentCells`:** `stepChar(0,'Z',1)` is `'0'`; `stepChar(0,'9',1)` is `'A'`; `stepChar(1,'9',1)` is
      `' '`; `stepChar(1,' ',1)` is `'A'`; `stepChar(1,'A',-1)` is `' '`; the three `openingChar` literals.
- [ ] **Tests, `VorPage`** (`poweredUnit({facilities: testDatabase()})`, outer knob to VOR):
    - with empty settings VOR 1 shows the list's first entry `BAE`:
      rows `' BAE     116.40 '`, `'BADGER          '`, `'   N 43\u00B007.01\'  '`, `'   W 88\u00B017.06\'  '` in cells 7-22.
    - VOR 2 for `BAE`: `'Mag Var  E  2\u00B0  '` on row 1, row 2 blank, the bearing line on row 3; for `TRA`
      `'Mag Var  W  2\u00B0  '`.
    - `KLO` shows `114.85`.
    - CRSR lands on cell 8 with a one-cell underline; the outer knob stops at cells 8, 9, 10 and on VOR 2 then at the
      bearing field; on VOR 1 it stops at cell 10 (the name is no stop). ENT does nothing and no `Ent` prompt shows.
    - on cell 8 of `BAE` one click clockwise shows the first VOR with `C`... (none in the test database): the cells
      read `C  `, the frequency `---.--`, the name 14 dashes in cells 7-20, `- --\u00B0--.--'` and
      `----\u00B0--.--'`; one click back shows `BAE` again.
    - on cell 9 of `BAE`, clicks from `A`: the next character with a match fills cell 10 (`BZ` shows as `BZ ` with
      its data); the blank between `9` and `A` shows `B  ` with dashes and searches nothing.
    - the localizer and the TACAN are never filled in.
    - CRSR off on a no-match ident leaves it; the inner knob to VOR 2 and back shows `BAE` again.
    - scan, knob pulled, cursor off: clockwise from `BAE` gives `BAL`, `BZ`, `KLO`, `TRA`, `ZUE` and then stops;
      counter-clockwise from `BAE` stops. From a no-match ident typed after `KLO` the scan starts at `KLO` (#202).
    - **last waypoint:** show `KLO`, `powerCycleToFrame`, VOR shows `KLO`; `lastVor` holds its ICAO in the V2
      format; a `lastVor` that names no facility shows `BAE`.
    - **Review focus 1:** with a facility client whose answers the test releases by hand, two clicks, the second
      answer released first: the page shows the second click's waypoint after both are released.
    - **Review focus 2:** a click, power off before the answer, power on, release: no error page, the page shows the
      state of the new power-on.
    - **Review focus 3:** a database without VORs: VOR 1 shows a blank ident with the dashes, the scan and the knob
      on the ident throw nothing.
    - before the list's `init()` answered: blank ident and dashes.
- [ ] Implement. Stale answers: a counter per selector and per scan handler, as `InitializationPage.searchCount`
      does. The scan handler carries the KLN 90B's speed-up (`kln90b/src/pages/right/WaypointPage.tsx:21-72`,
      ×1.5 per event within 350 ms). The first click on an **empty** ident uses
      `openingChar(defaultFirstCharacter, direction)`; with an ident shown it steps from the character.
- [ ] Run `npm test -w kln89`, `npm run typecheck`, the non-ASCII search. Commit: `VOR 1 and VOR 2 of the KLN 89B`.

### Task 10: NDB 1 and 2, INT 1 and 2 with the automatic `Ref`

**Spec:** section 8.

**Files:** `controls/selects/NdbSelector.tsx`, `IntersectionSelector.tsx` (length 5), `pages/NdbPage.tsx`,
`pages/IntPage.tsx`, `PageTrees.ts`; tests `test/render/pages/NdbPage.test.ts`, `IntPage.test.ts`.

- [ ] **Tests, NDB:** `AIG` reads `' AIG        347 '` with the frequency ending in cell 21; NDB 2 has rows 1 and 2
      blank and the bearing line on row 3; an unknown ident dashes the frequency as `----.-` in cells 16-21, the name
      and the position as on VOR 1. `9A` sorts before `AIG` in the scan.
- [ ] **Tests, INT:** INT 1 for `ADAME`: ident in cells 8-12, the position on rows 1 and 2, the bearing line on
      row 3; cursor stops: cells 8-12, then the bearing field. `02OBK` is the list's first entry. INT 2 for an
      intersection near `KLO` (add its position to the test database so that `KLO` is nearest and `TRA` second):
      `' Ref:    KLO    '`, `Rad:` right aligned to cell 19 with one decimal and `\u00B0` in cell 20, `Dis:` right
      aligned to cell 18 with `nm` in 19-20; the radial is the true radial from `KLO` minus 3° (its own variation),
      computed in the test from literals. A second intersection nearer to `TRA` shows `TRA` and a radial by 2° W.
      With `distanceUnit` km: `km` and kilometers. Before the search answered and over a database without VORs:
      `Rad:   ---.-\u00B0`, `Dis:  -----nm`, `Ref:    ` followed by five underscore glyphs. Scanning to another
      intersection searches the reference again; a late answer for the former intersection is dropped.
- [ ] Implement. `Ref` is a `TextDisplay` in this task; task 15 makes it a field.
- [ ] Run, check, commit: `NDB 1, NDB 2, INT 1 and INT 2 of the KLN 89B`.

### Task 11: The scan within a prefix, and `Dup Ident`

**Spec:** section 7, the last two bullets of the selectors.

**Files:** `WaypointSelector.tsx`, `WaypointPage.tsx`, `MainPage.tsx` (the scan events with the cursor on reach the
selector's cell instead of falling through to the inner knob); tests in `WaypointSelector.test.ts`.

- [ ] **Tests:**
    - INT, cursor on cell 9 of `BADAN`, knob pulled: the mask underlines cells 9-12 as one flashing block and cell 8
      stands still; clockwise gives `BURNT`, `BV1`, then stops (never `CANNE`); counter-clockwise back to `BADAN`
      and stops. Knob pushed in: the waypoint stays, the cursor is one cell on cell 9, and a click edits that cell.
    - cursor on cell 8, knob pulled: cells 8-12 underlined, the scan walks the whole list.
    - CRSR after a prefix scan: cursor off, the waypoint stays.
    - NDB: typing to `BZ` shows the `BZ` of region `LS` (nearer to `HOME`) and the scratchpad `Dup` over `Ident`
      (`screen.text()` rows 2 and 3, cells 0-5, reverse in the mask); one scan step clockwise shows the other `BZ`;
      the message shows once per change to such an ident and not on a tick. With the position moved next to the
      `ED` one, that one comes first.
    - **Review focus 1:** two scan events, answers released in the reverse order: the page shows the second step.
- [ ] Implement with `getNextWithPrefix`. The duplicates of the ident shown come from
      `facilityLoader.findNearestFacilitiesByIdent(type, ident, lat, lon, …)`.
- [ ] Run, check, commit: `The scan within a prefix and Dup Ident on the waypoint pages`.

### Task 12: SET 5

**Spec:** section 8, `Set5Page`.

**Files:** `pages/Set5Page.tsx`, `PageTrees.ts`; test `test/render/pages/Set5Page.test.ts`.

- [ ] **Tests:** the four rows by the cell (`'Default First   '`, `' Character of   '`, `'Wpt Identifier  '`,
      `'   Entry: A     '`); the cursor is one cell on cell 17; clockwise from `Z` gives `0`, from `9` gives `A`,
      counter-clockwise from `A` gives `9`, no blank; the setting changes at once without ENT and survives
      `powerCycleToFrame`; with `K` set, the first click on an empty VOR ident (a database without VORs gives the
      empty ident) is `K` clockwise and `J` counter-clockwise; on an ident shown it steps from the character.
- [ ] Implement, run, commit: `SET 5 of the KLN 89B`.

### Task 13: `WaypointEditor`, the approval, the ident of SET 1

**Spec:** section 7 (`WaypointEditor`, `WaypointConfirmPage`), section 8 (SET 1).

**Files:** `controls/editors/WaypointEditor.tsx`, `pages/WaypointConfirmPage.tsx`, `pages/MainPage.tsx`,
`pages/Set1Page.tsx`; tests `test/render/controls/editors/WaypointEditor.test.ts`,
`test/render/pages/WaypointConfirmPage.test.ts`, additions to `Set1Page.test.ts`.

**Interfaces, produces:**

```ts
export interface WaypointEditorOptions {
    row: number; column: number;
    value: () => Facility | null;                    // what the closed field shows; null: five blanks
    entered: (facility: Facility) => void;           // the approved or accepted waypoint
    approval: boolean;                               // true: WaypointConfirmPage before entered()
    unknown: 'creation' | (() => void);              // 'creation' does nothing until session 6
    duplicates: (ident: string, facilities: Facility[]) => Promise<Facility | null>;   // task 14 supplies the pages
}
export class WaypointEditor implements Field { constructor(props: PageProps, options: WaypointEditorOptions)
    cancel(): void;   // closes an open entry or a pending approval with the old value
}

// MainPage
showWaypointConfirmation(facility: Facility, editor: WaypointEditor,
                         result: {approved(): void, cleared(): void}): void;
export class WaypointConfirmPage extends FourLinePage   // pushed; builds page 1 of the facility's type
```

`WaypointEditor` does not extend the KLN 89's `Editor` (its part model has no fill-in); it implements `Field` and
uses `IdentCells`. For an airport or a user waypoint the confirmation shows the tree's placeholder page of APT 1 or
USR 1 with the ident in the ident position; sessions 5 and 6 replace that.

- [ ] **Tests, editor** (on SET 1, `poweredUnitWithoutFix`, SET 5 at `A` and at `K`):
    - CRSR lands on the ident (cells 16-20, blank). The first click clockwise gives the SET 5 character with the
      fill-in over all types in alphanumeric order: `A` gives `ADAME`, `B` gives `BADAN` (before the VOR `BAE`),
      `K` gives `KAIG`, `0` gives `02OBK`. The cursor cell is inverted, the other four underlined; on the dark tick
      all but the cursor cell go dark. `Ent` flashes.
    - on a field that shows an approved ident, the first click starts again at the SET 5 character.
    - the outer knob moves within the five cells and stops at both; a blank later cell searches nothing.
    - CLR closes the entry with the old value, cursor stays; CRSR closes it and turns the cursor off.
    - an ident without a match, ENT: nothing happens, the entry stays open, no scratchpad, no exception.
- [ ] **Tests, approval** (ident `BAE`, ENT):
    - the screen is VOR 1 of `BAE` with the page id `VOR 1`, the page bar under VOR, cells 8-10 inverted and
      flashing as a block, `Ent` flashing; it is VOR 1 even when the VOR page was last on VOR 2 and showed `KLO`.
    - ENT: SET 1 with `INIT POS:  BAE`, the latitude and the longitude of `BAE`, the cursor on `Ok?`; ENT on `Ok?`
      sets the receiver's position and the ident is blank again. The VOR page still shows `KLO`.
    - CLR: SET 1 with the old (blank) ident and the cursor on the ident.
    - inner knob: VOR 2 of `BAE`, the approval stays (`Ent` flashes, ENT approves).
    - outer knob clockwise: the NDB page, cursor off, and VOR now shows `BAE`.
    - CRSR: VOR 1 of `BAE` as the tree's page, a one-cell cursor on cell 8.
    - an NDB (`AIG`) and an intersection (`ADAME`) approve on NDB 1 and INT 1; `KAIG` on the APT placeholder.
- [ ] Implement. ENT of the approval reaches `WaypointConfirmPage.enter()`; the ENT lookup is
      `findNearestFacilitiesByIdent(All, ident, lat, lon, 99)` filtered by `isInDatabase` for VORs; in this task a
      result of several takes the nearest (task 14 puts the Duplicate page there). Turning the cursor off on SET 1
      clears the ident as it clears the entered coordinates.
- [ ] Run, check, commit: `The untyped ident field, the approval and the ident of SET 1`.

### Task 14: The Duplicate Waypoint page

**Spec:** section 7, `DuplicateWaypointPage`.

**Files:** `controls/DuplicateList.tsx`, `pages/DuplicateWaypointPage.tsx`, `MainPage.tsx`, `Set1Page.tsx`,
`CountryMap` (see below); test `test/render/pages/DuplicateWaypointPage.test.ts`.

**Interfaces, produces:**

```ts
export class DuplicateList implements UiElement {   // rows 1-3 of the page, drawn from a first column
    constructor(props: PageProps, column: number, facilities: readonly Facility[], chosen: (f: Facility) => void)
}
// MainPage
selectDuplicateWaypoint(ident: string, facilities: Facility[]): Promise<Facility | null>;   // pushes DuplicateWaypointPage
```

`CountryMap`: compare appendix D of the KLN 89 guide with `kln90b/src/data/CountryMap.ts` (the maintainer's index
`D:/from7/x-plane/KLN90/claude-index/kln89-guide-index.md` has the page offsets). The same list: move it to
`klncore/src/data/CountryMap.ts` with its test in a commit of its own before this task's commit. A different list:
copy it to `kln89/src/data/CountryMap.ts`, change it, and say in the file's header what differs. Never copy guide
text; the abbreviations themselves are data the unit shows.

- [ ] **Tests** (add to the test database an NDB `KLO` far from `HOME`, which shares its ident with the VOR, and for scrolling
      five waypoints `DUP` of different types and distances; SET 1, ident `KLO`, ENT):
    - rows by the cell: row 0 `'KLO   Typ Area  '`; row 1 ` 2  1 VOR ` + the area + `?` with the count ending in
      cell 8, the row number in cell 11, the type in 13-15, the area in 17-19 and `?` in cell 20; the nearer one is
      row 1, and with the position moved next to the NDB the order flips. A user waypoint row has blanks for the
      area.
    - status column `*CRSR*`, no page bar, `Ent` flashing; the cursor covers cells 10-20 of row 1 and goes dark as
      a whole on the dark tick.
    - outer knob: row 2, stops there; back, stops at row 1. Inner knob and CRSR change nothing.
    - five `DUP`: the count reads ` 5`, rows 1-3 show the numbers 1-3; the outer knob past row 3 scrolls to 2-4 and
      3-5 with the cursor on the last row, then stops; back scrolls up.
    - ENT on row 2: the approval of that waypoint; ENT there completes SET 1 with it; CLR there returns to SET 1
      with the old ident, not to the Duplicate page.
    - CLR on the Duplicate page: SET 1, old ident, cursor on the ident.
- [ ] Implement; SET 1 passes `mainPage.selectDuplicateWaypoint` as `duplicates`.
- [ ] Run, check, commit: `The Duplicate Waypoint page`.

### Task 15: `Ref` of INT 2 as a field

**Spec:** section 8, INT 2.

**Files:** `pages/IntPage.tsx`; additions to `IntPage.test.ts`.

- [ ] **Tests:** the cursor stops on INT 2: cells 8-12, then `Ref` (cells 16-20 as one field), stop. The first click
      on `Ref` starts at the SET 5 character although `KLO` shows, and `Rad` and `Dis` show their dashes while the
      entry is open. `TRA`, ENT, ENT: `Ref:    TRA`, the radial by `TRA`'s variation, the cursor still on `Ref`.
      `AIG` (an NDB) as the reference: the radial by `MagVar.get` at the NDB. CLR on the approval: the old `Ref`.
      An unknown ident, ENT: nothing. CRSR off keeps the entered `Ref`; the inner knob to INT 1 and back shows
      `KLO` again; so do another intersection and another page type and back. **Review focus 1:** an entered `Ref`
      is not overwritten by a nearest-VOR answer that arrives after it.
- [ ] Implement with `WaypointEditor` (`approval: true`, `unknown: 'creation'`). Run, check, commit:
      `The reference of INT 2 takes any waypoint`.

### Task 16: `WPT:` of the Initialization page

**Spec:** section 8, the Initialization page.

**Files:** `pages/startup/InitializationPage.tsx`, `pages/startup/StartupDuplicateWaypointPage.tsx`; additions to
the Initialization page's test.

- [ ] **Tests** (`startedUnit`, ENT to the Initialization page):
    - cursor order: date, time, zone, `WPT:` (cells 6-10), latitude, longitude, `Ok?`; the page still opens with
      the cursor on `Ok?`.
    - `KLO`, one ENT: no approval page; the latitude and the longitude are `KLO`'s, `WPT: KLO` stays, the reference
      is searched again, the cursor is on `Ok?`. `AIG` and `ADAME` are taken too.
    - unknown ident, ENT: `NoSuch` in cells 0-5 of row 2 and ` Wpt  ` in cells 0-5 of row 3, reverse in the mask;
      the latitude and the longitude are hidden; cells 12-22 of both rows are as before; still there after 30 s of
      ticks; the next knob click removes it, shows the coordinates and the last accepted ident in the field.
    - duplicate ident: a full-screen page with the Duplicate layout in cells 7-22 and cells 0-6 blank, no `Ent`;
      ENT on a row takes the waypoint without approval and returns with the cursor on `Ok?`; CLR returns with the
      old ident.
    - the lock of the date and the time by a fix is unchanged (the existing tests pass).
- [ ] Implement; `OK_FIELD` moves to 6. Run, check, commit: `The WPT field of the Initialization page`.

### Task 17: `keyboard(key)` on every field

**Spec:** section 7 ("The ident cells", last bullet; "Keyboard on the fields of sessions 2 and 3").

**Files:** `controls/editors/Editor.tsx`, `selects/KnobSelect.tsx`, `ZoneSelect.tsx`, `CyclicField.tsx`,
`WaypointSelector.tsx`, `WaypointEditor.tsx`, `Set5Page.tsx`, `Oth2Page.tsx`; a test per control beside its
existing test. The tests call `page.cursorController.keyboard(key)`; keyboard mode comes in task 18.

Read `kln90b/src/controls/editors/Editor.tsx:260` and `EditorField.tsx` first and carry their rule to the part
model: a key is taken by the active part when exactly one of its values equals the key (a digit part), or for a
part of longer values when a value starts with the key (the first such value after the current one, wrapping); a
closed editor opens on part 0 with the key; a taken key moves the active part one to the right, not past the last.

- [ ] **Tests:**
    - `TimeEditor`: `1`, `4`, `3`, `0` then ENT sets 14:30; a letter returns false and changes nothing.
    - `DateEditor`: the month part takes `M` (`MAR`), `M` again (`MAY`).
    - `LatitudeEditor`: `S` then digits enter a southern latitude.
    - `KnobSelect` (SET 8): the first character of a text chooses it, a key no text starts with returns false.
    - `ZoneSelect`: `C` chooses the first zone with `C` after the current one.
    - `CyclicField` and `Button`: every key returns false.
    - `VorSelector`: `K` on cell 8 shows `KLO` and the cursor is on cell 9; `L`, `O` end with the cursor on cell
      10 (not past it); a space on cell 8 returns false; a space on cell 9 blanks from there.
    - `WaypointEditor` on SET 1: `B`, `A`, `E` then ENT opens the approval of `BAE`; the first key on a field that
      shows an ident starts a new entry with that key (not with the SET 5 character).
    - SET 5: `K` sets `K`; a space returns false.
    - OTH 2's satellite number takes digits.
- [ ] Implement. The advance of the cursor after a taken key lives in the field (the ident cells are stops of their
      own on a waypoint page, so the selector focuses the next cell through the page's cursor controller).
- [ ] Run, check, commit: `Keyboard input on every field of the KLN 89B`.

### Task 18: Keyboard mode

**Spec:** section 9.

**Files:** `HEvents.ts`, `KLN89BCore.ts`, `controls/PageContainer.tsx`, `controls/StatusColumn.tsx`,
`services/KeyboardService.ts`, `pages/MainPage.tsx`, `pages/PageManager.ts`, `test/harness/FrontPanel.ts`; tests
`test/render/services/KeyboardService.test.ts`, `test/render/controls/PageContainer.test.ts` (new or added to).

Read the KLN 90B's `controls/PageContainer.tsx` (`setupKeyboard`, `toggleKeyboard`, the blur handling),
`KLN90BCore.ts:556-625` and `test/render/controls/PageContainer.test.ts` first: the mechanism is carried over with
one mode.

**Interfaces, produces:**

```ts
// HEvents.ts
export const EVT_KEYBOARD = "KLN90B_RightKeyboard_Toggle";   // borrowed
export const EVT_KEY = "KLN89B_Internal_Key";                // the unit's own: `${EVT_KEY}:${key}`
// KeyboardService.ts
export function routeKeyboardEvent(evt: string, cursorController: CursorController): boolean;  // true: it was a key event
// FrontPanel
keyboard(): void;            // sends EVT_KEYBOARD
type(text: string): void;    // key events through the hidden input, as a pilot's key presses
key(name: 'Enter'|'Delete'|'PageUp'|'PageDown'|'Home'|'End'|'Backspace'|'Escape'): void;
```

- [ ] **Tests:**
    - `EVT_KEYBOARD` on VOR 1 with the cursor off: the cursor is on and row 3 of the status column reads `*KYBD*`;
      the event again: `*CRSR*`.
    - a left click on cells 0-5 of row 3 does the same; a click elsewhere does nothing.
    - off by Escape, by a right click, by a blur of the input, by CRSR (cursor off), by a power-off; after the next
      power-on the mode is off.
    - `type('KLO')` on VOR 1 shows `KLO`; Enter is ENT, Delete is CLR, PageUp and PageDown the inner knob right and
      left, Home the outer knob right, End and Backspace the outer knob left (each seen on the screen); a numpad
      digit types the digit.
    - the whole flow by keys: SET 1, `type('BAE')`, Enter, Enter, Enter sets the position to `BAE`.
    - on the Initialization page (`startedUnit`): `EVT_KEYBOARD` does nothing and no `*KYBD*` shows.
    - **Review focus 5:** a letter with the cursor on `Ok?`, on the approval page and on the Duplicate page: the
      screen is unchanged, `*KYBD*` stays, `unit.errors` is empty.
- [ ] Implement. Run, check, commit: `Keyboard mode of the KLN 89B`.

### Task 19: The cost of the scan lists, and the full check

- [ ] A throwaway script (not committed) that builds the three scan lists over a `MemoryFacilityClient` with 5 000
      VORs, 10 000 NDBs and 250 000 intersections of random idents, and times `init()` per list, one scan step, one
      fill-in search and one `getNextWithPrefix`. Report the longest synchronous stretch (not the awaited total).
      The bar of the root `CLAUDE.md`: ten times the measured time stays well under 33 ms. If it does not, stop and
      report; do not tune without the session lead.
- [ ] In the root: `npm run typecheck`, `npm test`, `npm run build`. All green. The non-ASCII search over
      `kln89/src`, `kln89/test`, `klncore/src`, `klncore/test`.
- [ ] `git status` clean but for this task's notes; put the measured numbers into the roadmap's block in task 20.

### Task 20: The documents

**Spec:** section 12.

- [ ] `kln89/docs/roadmap.md`: block 4 done with the date, the branch, the links and "Against the plan"; the table;
      block 5 without the search by name and city; "Left for later": session 4's entries removed, new entries under
      their sessions (5: the approval's airport page; 6: the creation from an unknown ident on SET 1 and `Ref`, the
      USR page of the approval, the area of a user waypoint; 7: the nearest lists in front of the scan lists; 8: the
      active waypoint's arrow in cell 7; 13: the manual variation in `MagvarState`); the calls of the spec's section
      11 that no source settled under "No session: the maintainer's look"; "Where each page is built"; "Changes to
      this roadmap".
- [ ] `kln89/CLAUDE.md`: "What this is", the search by name as a deliberate departure in "The target", the new props,
      controls, settings and keyboard mode in "Architecture in brief", `EVT_KEYBOARD` among the borrowed events.
- [ ] `kln89/docs/architecture.md`: the waypoint pages, the two ident controls, the approval, the Duplicate pages,
      keyboard mode, the scan lists' build; remove the "until session 4" notes.
- [ ] `klncore/CLAUDE.md` and the root `CLAUDE.md` table for the moved files; `kln90b/docs/architecture.md` where a
      path changed. `kln89/README.md` if it lists what the unit can do.
- [ ] No counts of growing things in the prose. Commit: `The documents of the KLN 89B's session 4`.
