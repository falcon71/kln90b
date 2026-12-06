# Session 6: user waypoints, implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KLN 89 creates, shows, edits, keeps and deletes user waypoints (USR 0 to 3, OTH 4, OTH 5), and both units
drop the remark of a waypoint that no longer exists (#563).

**Architecture:** The USR pages are a fourth family on `WaypointPage` (as `IntPage`), with `Usr0Page` swapped in for the
page shown when the ident has no match. A creation in progress lives in `memory.usrPage.creation`. The user waypoints
live in the core's `KLNFacilityRepository`, which a persistor of the KLN 89's own mirrors into 500 setting slots.
#563 is a change of the core's `RemarksManager`.

**Tech Stack:** TypeScript, MSFS Avionics Framework (FSComponent), Vitest (stages `unit` and `render`), the harness of
`kln89/test/harness/`.

**Spec:** [docs/superpowers/specs/2026-12-05-session-6-user-waypoints-design.md](../specs/2026-12-05-session-6-user-waypoints-design.md)
("the design" below; section numbers are its sections). Read it, and `kln89/CLAUDE.md`, `klncore/CLAUDE.md`, the
root `CLAUDE.md`, and `kln89/docs/architecture.md` (UI 10, Core 11) before the first task.

## Global Constraints

- Work on the branch `kln89-session6-user-waypoints`. Never push.
- Every key the KLN 89 writes starts with `KLN89B.`; the KLN 90B's keys are never read or written.
- `target: es2017`: no `flatMap`, `trimEnd`, `Object.fromEntries`, `Promise.prototype.finally` in shipped sources.
- DOM changes only in display ticks (`tick`, `redraw`); input handlers change state.
- Special glyphs as `\u` escapes in sources and tests (`°` for the degree sign); check for non-ASCII after
  every edit with a Node walk over `src/` and `test/` (kln89/CLAUDE.md, "Conventions").
- Page numbers in comments are KLN 89 guide pages; in `klncore` every page number names its guide (`KLN 89 3-65`,
  `KLN 90B 3-47`). Cite the trainer record by date. Never copy guide text.
- Values with a unit take it from SET 8 through `props.unitFormat`.
- Cells in tests and comments are cells 0 to 22 of the whole screen, the page area 7 to 22, rows 1 to 4.
- `fixes #563` is one commit: the core's change, its core tests, and the unit tests that hold it (Task 1).
- Run `npm run typecheck` and `npm test` in the root after every task (the core changes reach both units).

## Review Focus

1. **A power-off in the middle of a creation** (a latitude entered, the R/D form half filled, the pushed page from
   SET 1 open): nothing is stored, and after the power-on USR shows the saved last waypoint. Test in Task 5.
2. **The store full** on every creation path (Present Pos?, L/L, R/D, the pushed page): `USR DB` / `Full`, nothing
   stored, the page and the cursor stay where they were. Test in Task 5 (USR type) and Task 7 (pushed page).
3. **A late answer of the nearest VOR search on USR 2** after the waypoint moved or the page was left: it changes
   nothing. Test in Task 4.
4. **A slot that does not parse** in the storage (a hand-edited or truncated value): skipped with a console warning,
   every other slot restored, the boot goes on, and the bad slot is free for the next waypoint. Test in Task 2.
5. **The remark check overtaken** by a save of the same remark, or by a lost user memory, while its search runs: the
   newer remark stays. Test in Task 1.

---

### Task 1: #563, remarks whose waypoint no longer exists (core, both units)

**Files:**
- Modify: `klncore/src/settings/RemarksManager.ts`
- Modify: `klncore/src/data/navdata/IcaoBuilder.ts` (an ICAO-based user waypoint test)
- Modify: `kln90b/src/KLN90BCore.ts:441-443` (run the check after `migrate`)
- Modify: `kln89/src/KLN89BCore.ts:315-317` (run the check after the user waypoints are restored; until Task 2 the
  repository is empty)
- Modify: `klncore/CLAUDE.md` (the rule, one line)
- Test: `klncore/test/unit/settings/RemarksManager.test.ts`
- Test: `kln90b/test/render/pages/left/Oth4Page.test.ts` (or the OTH 3 test that deletes a user waypoint)
- Test: `kln89/test/render/pages/Apt6Page.test.ts` (a remark of a missing airport is gone after the boot)

**Interfaces:**
- Produces: `isUserWaypointIcao(icao: IcaoValue): boolean` in `IcaoBuilder.ts` (region `XX` or `XY`;
  `isUserWaypoint(fac)` delegates to it).
- Produces: `RemarksManager` subscribes in its constructor to `KLNFacilityRepository.SYNC_TOPIC`; a `Remove` deletes the
  remarks of every ICAO it names that has one (save and `changed` as `deleteRemarks`).
- Produces: `RemarksManager.dropMissing(loader: KLNFacilityLoader, repository: KLNFacilityRepository): Promise<void>`.

- [ ] **Step 1: Write the failing core tests** in `RemarksManager.test.ts`, over the test's existing bus, settings and
  a `KLNFacilityRepository` with a `MemoryFacilityClient` loader:
  - `deletes the remark of a user waypoint the repository removes` — save remarks for user waypoint `U XX ZQA` and
    airport `KAAA`; `repository.add(zqa)`, `repository.remove(zqa)`; expect `hasRemarks(zqa)` false,
    `hasRemarks(kaaa)` true, the slot of ZQA emptied (`rmk1` is `""` after the save), one `changed` with ZQA's V2.
  - `keeps the remark of a waypoint replaced by one of the same ICAO` — `add(zqa)` twice; remark kept.
  - `dropMissing drops a database airport the data base no longer has` — remarks for `KAAA` (in the client) and
    `KZZZ` (not in it); after `await dropMissing(...)`: `KAAA` kept, `KZZZ` gone, its slot emptied.
  - `dropMissing drops a user waypoint's remark when the repository lacks it, keeps a stored one`.
  - `dropMissing keeps a remark whose search rejects` — a client whose `searchByIdentWithIcaoStructs` rejects for
    `KZZZ`; kept.
  - `dropMissing keeps a remark saved again while its search runs` (Review Focus 5) — gate the search (the core's
    gated client or a deferred promise), `saveRemarks(KZZZ, new lines)` meanwhile, release with an empty answer;
    kept with the new lines.
  - `dropMissing changes nothing after the user memory was lost meanwhile` — publish `userMemoryLost` while gated;
    nothing is written back.
- [ ] **Step 2: Run them, expect FAIL** — `npm test -w klncore -- RemarksManager` (unknown method `dropMissing`,
  removal not followed).
- [ ] **Step 3: Implement** in `RemarksManager.ts`. `dropMissing` takes the keys at its start; for each key a user
  waypoint ICAO is looked up in `repository.get(icao)`; any other ICAO by
  `loader.searchByIdentWithIcaoStructs(<search type of icao.type: 'A' Airport, 'V' Vor, 'N' Ndb, 'W' Intersection>,
  icao.ident)`, missing when the answer holds no `ICAO.valueEquals` match; a rejected search keeps the key. A key is
  deleted only when the lines object it had at the start is still `this.remarks[key]` (a newer save or a loss replaces
  it). One `saveAllRemarks` and one `changed` per deleted key at the end. Comments cite `KLN 89 3-57, 3-66`,
  `KLN 90B 3-47`, the trainer check of 2026-12-05 and #563.
- [ ] **Step 4: Run them, expect PASS.**
- [ ] **Step 5: Wire both units.** `KLN90BCore`: `reportErrors(remarksManager.migrate(facilityLoader).then(() =>
  remarksManager.dropMissing(facilityLoader, facilityRepository)), this.bus)`. `KLN89BCore`: `reportErrors(
  remarks.dropMissing(facilityLoader, facilityRepository), this.bus)` after the remark store is built (Task 2 puts the
  restore of the user waypoints before it).
- [ ] **Step 6: Unit tests.** KLN 90B: a user airport with a remark, deleted the way its OTH 3 test deletes a user
  waypoint, is no longer on OTH 4 (`APTS W/RMKS`). KLN 89: boot with storage holding a remark slot for an airport not in
  `testDatabase()` and one for an airport in it; after the boot settles, APT 6 of the present airport shows its remark,
  and `props.remarks.getWaypointsWithRemarks()` holds only it.
- [ ] **Step 7: Run** `npm run typecheck` and `npm test` in the root; all green, the KLN 90B's other tests unchanged.
- [ ] **Step 8: Commit** `fixes #563 A remark goes with its user waypoint, and one whose waypoint no longer exists is
  dropped at the boot` (core, tests of all three projects, `klncore/CLAUDE.md`).

### Task 2: The storage of the user waypoints

**Files:**
- Modify: `kln89/src/settings/KLN89BUserWaypoints.ts` (the slot settings, beside `MAX_USER_WAYPOINTS`)
- Create: `kln89/src/settings/UserWaypointPersistor.ts`
- Modify: `kln89/src/settings/KLN89BUserSettingsSaverManager.ts` (save the slots under the save key)
- Modify: `kln89/src/settings/KLN89BUserSettings.ts` (`lastUsr`, default `""`)
- Modify: `kln89/src/KLN89BCore.ts` (build the persistor, restore before `Scanlists` and before `dropMissing`)
- Test: `kln89/test/unit/settings/UserWaypointPersistor.test.ts`, `kln89/test/render/Storage.test.ts`

**Interfaces:**
- Produces: `type KLN89BUserWaypointSettingsTypes = { [slot: \`usr${number}\`]: string; userWaypointFormat: number }`
  and `KLN89BUserWaypointSettings.getManager(bus)` (the slots `usr0` to `usr${MAX_USER_WAYPOINTS - 1}`, default `""`;
  `userWaypointFormat` default `1`).
- Produces: `class UserWaypointPersistor { constructor(bus: EventBus, repository: KLNFacilityRepository,
  manager: UserSettingManager<KLN89BUserWaypointSettingsTypes>); restore(): void }`.
- Slot format 1: `ICAO.valueToStringV2(icao) + ';' + lat.toFixed(7) + ';' + lon.toFixed(7)` (degrees, north and east
  positive). A restored facility is a `UserFacility` (`userFacilityType: LAT_LONG`, `name: ""`, `city: ""`,
  `isTemporary: false`, region `USER_WAYPOINT`), as the KLN 90B's loader builds one.

- [ ] **Step 1: Write the failing unit tests** in `UserWaypointPersistor.test.ts`:
  - `restores every slot into the repository` — slots `usr0` and `usr3` set; after `restore()` the repository holds
    both with lat/lon equal to 7 decimals; no slot rewritten (the restore's adds are not written back).
  - `writes a new waypoint to the first free slot and only that slot` — slots 0 and 2 used; `repository.add(new)`;
    `usr1` holds it, `usr0`/`usr2` unchanged (spy on the settings' `set`: exactly one call).
  - `rewrites the slot of a moved waypoint` — `repository.update(fac, w => w.lat = 44)`; its slot only.
  - `empties the slot of a removed waypoint`.
  - `skips a slot that does not parse` (Review Focus 4) — `usr1 = "garbage"`; `restore()` does not throw, `usr0`
    and `usr2` restored, `console.warn` called once; the next `add` takes slot 1.
- [ ] **Step 2: Run, expect FAIL** (no module).
- [ ] **Step 3: Implement** the settings and `UserWaypointPersistor`: an ICAO-V2-to-slot map built at the restore; Add
  of a known ICAO rewrites its slot, of a new one takes the first free slot; Update rewrites; Remove empties;
  `DumpRequest`/`DumpResponse` ignored; a flag around the restore's adds.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Wire** the persistor in `KLN89BCore.asyncInit` right after `getRepository` and the facility loader,
  `restore()` before `new Scanlists` and before Task 1's `dropMissing`; add the slots to `KLN89BSettingSaveManager`;
  add `lastUsr` to `KLN89BUserSettingsTypes` and the class.
- [ ] **Step 6: Storage test** in `Storage.test.ts`: `user waypoints and lastUsr are saved under KLN89B keys and come
  back in a new boot` — boot over KLN 90B data that has `<model>.wpt0` slots, add a user waypoint through
  `props.facilityLoader`'s repository (or the harness helper of Task 5 once it exists), power cycle; every written key
  starts with `KLN89B.`, the KLN 90B's `wpt0` is unchanged; `bootUnit({storage: unit.storage()})` has the waypoint in
  its repository (the sim restart).
- [ ] **Step 7: Run** root typecheck and tests; green.
- [ ] **Step 8: Commit** `The KLN 89 keeps its user waypoints in slots of its own`.

### Task 3: The USR base, USR 1 and USR 3 of a stored waypoint, the scan list

**Files:**
- Create: `kln89/src/pages/UsrPage.tsx` (`UsrPage`, `Usr1Page`, `Usr3Page`; `Usr2Page` in Task 4, `Usr0Page` in Task 5)
- Create: `kln89/src/controls/selects/UserSelector.tsx`
- Create: `kln89/src/pages/RemarkRows.ts` (the remark lines of APT 6, now shared; `REMARKS_FULL_MESSAGE` moves here)
- Modify: `kln89/src/pages/AptPage.tsx` (Apt6Page uses `RemarkRows`, behavior unchanged)
- Modify: `kln89/src/data/VolatileMemory.ts` (`usrPage`, `bearingTo.usr`)
- Modify: `kln89/src/pages/WaypointPage.tsx` (`lastSetting()` gains `'lastUsr'`; an optional state of the page's own,
  for Task 7)
- Modify: `kln89/src/controls/editors/LatitudeEditor.tsx`, `LongitudeEditor.tsx` (a null value shows the template)
- Modify: `kln89/src/pages/PageTrees.ts` (USR slots `[Usr1Page, [2, 6], Usr3Page]` for now)
- Modify: `kln89/src/KLN89BCore.ts` (`SCANLIST_TYPES` gains `'sup'`)
- Test: `kln89/test/render/pages/UsrPage.test.ts`, `kln89/test/render/pages/Apt6Page.test.ts` (unchanged, must pass),
  `kln89/test/unit/data/VolatileMemory.test.ts`, `kln89/test/render/controls/editors/` (the null template)
- Modify: `kln89/test/harness/navdata.ts` or a new `kln89/test/harness/userWaypoints.ts`:
  `addUserWaypoint(props: PageProps, ident: string, lat: number, lon: number): UserFacility` (adds to the repository).

**Interfaces:**
- Produces: `interface UserWaypointCreation { latitude: number | null; longitude: number | null; reference: Facility |
  null; radial: number | null; distance: number | null }` and `interface UsrPageState extends WaypointPageState {
  creation: UserWaypointCreation | null }` in `VolatileMemory.ts`; `memory.usrPage: UsrPageState`.
- Produces: `abstract class UsrPage extends WaypointPage<UserFacility>` with `pageType = 'USR'`, `scanlist()` the
  `supScanlist`, `typeState()` `memory.usrPage`, `lastSetting()` `'lastUsr'`, `newSelector()`; every page class has the
  constructor `(props: PageProps, approval: UserFacility | null = null, own: UsrPageState | null = null)`.
- Produces: `class UserSelector extends WaypointSelector<UserFacility>` (5 cells, `FacilitySearchType.User`).
- Produces: `class RemarkRows { constructor(props: PageProps, facility: () => Facility | null); lines(): [RemarkEditor,
  RemarkEditor, RemarkEditor]; dropOpenLines(): void; setReadonly(readonly: boolean): void }` (names are the
  builder's; Apt6Page and Usr3Page are its only users).
- Produces: `LatitudeEditor(value: () => number | null, onEnter)`, `LongitudeEditor(value: () => number | null,
  onEnter)`; null shows `_ __°__.__'` and `____°__.__'`.

- [ ] **Step 1: Write the failing render tests** in `UsrPage.test.ts` (a powered unit with fix at `HOME`, two user
  waypoints added by the helper, `ZQA` at N 47 10.00 E 8 20.00 and `9A` elsewhere):
  - `USR 1 shows the waypoint` — `pageRows(unit)` equals `[' ZQA           ', '   N 47°10.00\'  ', '   E  8°20.00\'  ',
    <bearing line by BEARING_LINE>]` (cells per design 6.3).
  - `the cursor stops on the ident cells, the latitude, the longitude and the bearing line` — CRSR, outer knob
    clockwise eight times: the focused field after each.
  - `a changed latitude moves the waypoint and the cursor to the longitude` — enter `N 44` + ENT: the repository's
    ZQA has lat 44, the slot was rewritten, the cursor on the longitude; a changed longitude + ENT moves the cursor to
    the bearing line with the cursor on.
  - `CLR during the latitude entry brings the old value back`.
  - `USR 3 shows [Remarks] in row 2 cells 9 to 17` and `a remark entered on USR 3 is listed under the waypoint's ICAO`
    (`props.remarks.hasRemarks(zqa.icaoStruct)`), with 16-cell lines (cells 7-22).
  - `the scan steps the user waypoints in alphanumeric order, digits first, and stops at both ends` — pulled knob
    on `9A`: `ZQA`, then nothing more clockwise; back to `9A` and nothing further counter-clockwise.
  - `the last waypoint comes back after a power cycle` — `lastUsr` holds ZQA's V2 ICAO; after
    `powerCycleToFrame` the USR type shows ZQA on USR 1.
  - `a waypoint created while the list was built is in the scan list` (the list follows the repository's sync).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the memory, the selector, the editors' null template, `RemarkRows` (moved from Apt6Page:
  the line texts, `storeLine`, the full message, the drop of open lines on a new waypoint), `UsrPage`, `Usr1Page`
  (lat/lon editors whose `onEnter` call `props.facilityLoader`'s repository `update`, then focus the next field;
  `BearingField` with `memory.bearingTo.usr`), `Usr3Page`, the tree slots, `'sup'` in `SCANLIST_TYPES`.
- [ ] **Step 4: Run, expect PASS**, and `Apt6Page.test.ts` unchanged and green.
- [ ] **Step 5: Run** root typecheck and tests; green.
- [ ] **Step 6: Commit** `USR 1 and USR 3 of the KLN 89 show and change a stored user waypoint`.

### Task 4: USR 2 of a stored waypoint, the radial and distance editors

**Files:**
- Modify: `kln89/src/pages/UsrPage.tsx` (`Usr2Page`)
- Create: `kln89/src/controls/editors/RadialEditor.tsx`, `kln89/src/controls/editors/DistanceEditor.tsx`
- Modify: `kln89/src/pages/PageTrees.ts` (USR slots `[Usr1Page, Usr2Page, Usr3Page]`)
- Test: `kln89/test/render/pages/UsrPage.test.ts`, `kln89/test/render/controls/editors/RadialEditor.test.ts`,
  `DistanceEditor.test.ts`

**Interfaces:**
- Produces: `RadialEditor(value: () => number | null, onEnter: (degrees: number) => void)`: `___._°` closed when
  null, five cells plus the degree sign, 0.0 to 359.9 (hundreds 0-3, tens 0-9, ones 0-9, tenths; 360.0 and above
  invalid).
- Produces: `DistanceEditor(props: PageProps, value: () => number | null, onEnter: (nm: number) => void)`: `___._`
  plus the SET 8 unit, 0.0 to 999.9 of the SET 8 unit (#288); `onEnter` gets NM.
- Consumes: `props.nearestVor.find(lat, lon)`, `KLNMagvar.getReferenceMagvar`, `WaypointEditor` (as INT 2's Ref).

- [ ] **Step 1: Write the failing tests:**
  - Editors: `RadialEditor takes 313.3` (`onEnter` with 313.3), `refuses 360.0` (invalid, old value back),
    `DistanceEditor in km hands NM to onEnter` (SET 8 `km`, enter `10.0`, expect `10 / 1.852`).
  - USR 2: `shows the nearest VOR with the magnetic radial and the distance` — ZQA near KLO; rows equal
    `expectedRows(KLO, 'KLO', ZQA)` of IntPage.test.ts's helper (move the helper to the harness for both tests).
  - `dashes the three values and keeps all three cursor stops without a VOR within 1000 NM` (a waypoint far from
    every VOR of `testDatabase()`).
  - `a new radial moves the waypoint along it at the shown distance; the cursor goes to Dis` — compare the stored
    position with a destination computed by the test's own formula (not the SDK's).
  - `a new distance moves the waypoint along the shown radial; the cursor stays on Dis`.
  - `a new Ref keeps the position, recomputes Rad and Dis, and puts the cursor on Rad; while Ref is typed Rad and Dis
    keep their numbers`.
  - `without a VOR a typed Rad or Dis is accepted and the waypoint does not move` (#286).
  - `CLR and ENT on a closed field do nothing`.
  - `the entered values stay while the page stays; USR 1 and back shows the nearest VOR again`.
  - `a late answer of the nearest VOR search changes nothing after the waypoint moved or the page was left`
    (Review Focus 3) — `GatedFacilityClient` holds the nearest search; move the waypoint on USR 1 / leave the page;
    release; the shown reference is the newer search's or none.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the two editors on `Editor` and `Usr2Page` (the search counter of `Int2Page`; the shown
  reference is the entered one, else the nearest; a move of the waypoint searches again; the radial entered is
  magnetic by the reference's variation and turned true before the waypoint is placed, `GeoPoint.offset` on the
  great circle).
- [ ] **Step 4: Run, expect PASS.** Run root typecheck and tests.
- [ ] **Step 5: Commit** `USR 2 of the KLN 89 shows and changes a stored user waypoint by its reference`.

### Task 5: USR 0 and the creation on the USR pages

**Files:**
- Modify: `kln89/src/pages/UsrPage.tsx` (`Usr0Page`, the creation forms on USR 1 to 3, the swap, the empty state)
- Modify: `kln89/src/pages/FourLinePage.tsx` (`slotClass()`), `kln89/src/pages/PageTreeController.ts`
  (`getPageIndices` by `slotClass()`)
- Test: `kln89/test/render/pages/Usr0Page.test.ts`, `kln89/test/unit/pages/PageTreeController.test.ts`

**Interfaces:**
- Produces: `FourLinePage.slotClass(): new (props: PageProps) => FourLinePage`, default `this.constructor`; `Usr0Page`
  returns the class of the page it replaced. `PageTreeController.getPageIndices` matches a slot when `slotClass()` is
  the slot or a subclass of it.
- Produces: `class Usr0Page extends UsrPage` with `pageNumber = 0`, `constructor(props: PageProps, replaced: new
  (props: PageProps) => FourLinePage = Usr1Page, own: UsrPageState | null = null)`; its children: the ident cells, three
  `Button`s `User Pos L/L?`, `User Pos R/D?`, `Present Pos?`.
- Produces: `UsrPage.createWaypoint(lat: number, lon: number): UserFacility | null` (builds the `UserFacility`, adds it
  to the repository; on the repository's full error shows `['USR DB', 'Full']` by `showScratchpad` and returns null;
  any other error rethrows).
- Consumes: `UserWaypointCreation` (Task 3), `RadialEditor`, `DistanceEditor` (Task 4).

- [ ] **Step 1: Write the failing tests** in `Usr0Page.test.ts` (rows per design 6.2 to 6.5):
  - `the click that leaves the ident without a match shows USR 0` — from USR 1, USR 2 and USR 3 (`it.each`): type
    `9C` over `9B`: rows `[' 9C    USR at:  ', ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   ']`;
    CRSR off: the page id `USR 0`; a click back to `9B` shows 9B on the page number USR 0 replaced.
  - `a database ident is no user waypoint` — typing `K` (an airport ident start in `testDatabase()`) gives USR 0.
  - `the inner knob does nothing on USR 0`, cursor off, both ways.
  - `the cursor stops on the ident cells and the three prompts; Present Pos? is the end`, and the `Ent` prompt shows
    in the status column while a prompt is under the cursor.
  - `Present Pos? creates the waypoint at the present position and shows USR 1 with the cursor off`.
  - `Present Pos? without a fix creates it at the receiver's last position` (the maintainer) — `loseFix`.
  - `User Pos L/L? shows the template; nothing is created after the latitude alone; the longitude's ENT creates it`
    — rows `['   _ __°__.__\'  ', '   ____°__.__\'  ', '>---°To ----nm  ']` below the ident; ENT after
    `N 44` shows `N 44°00.00'` and the cursor on the longitude; repository size unchanged; after the longitude:
    USR 1 of the waypoint, cursor off.
  - `the longitude first, then the latitude, creates it too` (design 11).
  - `during a creation USR 2 shows the R/D form and USR 3 No Matching Waypoint, and the form of either page creates`.
  - `the R/D form: a Ref approval blanks Rad and Dis and puts the cursor on Rad; the ENT that fills the last of the
    three creates the waypoint` — the orders Ref-Rad-Dis, Rad-Dis-Ref (Rad and Dis entered again after the Ref),
    Dis-Ref-Rad; afterwards USR 2 shows the entered Ref, Rad and Dis, the cursor off; USR 1 and back shows the
    nearest VOR.
  - `a click on the ident cancels the creation; going back to the ident brings nothing back` (the maintainer).
  - `leaving the type forgets the typed ident and the creation; the type comes back on the last waypoint shown, on
    the page number USR 0 replaced`.
  - `without any user waypoint the type shows USR 0 for the ident 0` — rows `[' 0     USR at:  ', ...]`.
  - `the store full refuses every creation with USR DB Full` (Review Focus 2) — 500 waypoints by the helper; Present
    Pos?, L/L and R/D each: the scratchpad shows `USR DB` / `Full`, the repository size stays 500, the page and the
    cursor stay.
  - `a power-off during a creation stores nothing` (Review Focus 1) — latitude entered, power off and on: no new slot,
    USR shows the saved last waypoint.
  - In `PageTreeController.test.ts`: `a page that names another slot is found in that slot`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** `slotClass`, the swap (`MainPage.setPage` from the selector's callback when the state
  changes between match and no match; ENT of a choice sets `creation` and swaps to `Usr1Page` or `Usr2Page`), the
  creation forms (USR 1 to 3 read `state().creation`), `createWaypoint`, and the empty state (a fresh state whose
  user list `isEmpty()` takes the ident `'0'`).
- [ ] **Step 4: Run, expect PASS.** Root typecheck and tests.
- [ ] **Step 5: Commit** `USR 0 of the KLN 89 creates a user waypoint by its position, a reference or the present
  position`.

### Task 6: The approval of a user waypoint and the Duplicate Waypoint page

**Files:**
- Modify: `kln89/src/pages/WaypointConfirmPage.tsx` (`viewsOf` USR: `Usr1Page`, `Usr2Page`, `Usr3Page` with the
  approval; drop `USER_IDENT_CELLS`)
- Modify: `kln89/src/pages/PageTrees.ts` (drop `placeholderClass` when it has no caller; its test with it)
- Test: `kln89/test/render/pages/WaypointConfirmPage.test.ts`, `kln89/test/render/pages/DuplicateWaypointPage.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `a user waypoint is approved on USR 1 to 3` — on INT 2, Ref `ZQA` + ENT: USR 1 with the ident inverted and
    flashing, page id `USR 1`; the inner knob walks USR 2, USR 3, USR 1 and never USR 0; ENT on USR 3 approves (INT 2
    shows Ref ZQA).
  - `the approval's USR 2 shows the nearest VOR`.
  - `CRSR on the approval leaves the unit on the USR page of the waypoint with the cursor on its ident`.
  - `a user waypoint's area on the Duplicate Waypoint page is blank` — a user waypoint `KAAA` beside the airport
    `KAAA`; SET 1 ident `KAAA` + ENT: the user waypoint's row has no area text.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.** Root typecheck and tests.
- [ ] **Step 5: Commit** `A user waypoint of the KLN 89 is approved on its own pages`.

### Task 7: The creation from SET 1 and `Ref` of INT 2

**Files:**
- Create: `kln89/src/pages/UserWaypointCreationPage.tsx`
- Modify: `kln89/src/controls/editors/WaypointEditor.tsx` (`unknown: 'creation'` starts the creation)
- Modify: `kln89/src/pages/MainPage.tsx` (`startUserWaypointCreation`)
- Test: `kln89/test/render/pages/UserWaypointCreationPage.test.ts`

**Interfaces:**
- Produces: `interface CreationResult { created(facility: UserFacility): void; cleared(): void }`.
- Produces: `MainPage.startUserWaypointCreation(ident: string, editor: ApprovalEntry, result: CreationResult): void`
  (pushes the page).
- Produces: `class UserWaypointCreationPage extends FourLinePage`: page type `USR`, `slotClass()` `Usr1Page`; it holds a
  `UsrPageState` of its own (never `memory.usrPage`) and shows `Usr0Page`, then `Usr1Page`/`Usr2Page`/`Usr3Page`, built
  with that state (the `own` constructor parameter), as `WaypointConfirmPage` shows its views; the cursor starts on
  `User Pos L/L?`.
- Consumes: `WaypointEditor.goOn(facility)` (the approval) for `created`, `WaypointEditor.close()` for `cleared`.

- [ ] **Step 1: Write the failing tests** (SET 1 and INT 2, `it.each` where both hold):
  - `ENT on an ident no waypoint has shows the creation choices with the cursor on User Pos L/L?` — the page bar
    stands under USR, the page id with the cursor off is `USR 0`.
  - `Present Pos? creates the waypoint and shows its approval; ENT gives the field the waypoint` — SET 1: the ident
    and the position filled, the cursor on `Ok?`; INT 2: Ref `ZQE`, the cursor on Ref.
  - `an L/L creation ends on the approval`.
  - `CLR on the creation choices returns to the field with its old value and creates nothing` (SET 1 blank, INT 2
    the former Ref).
  - `CLR on the approval keeps the created waypoint and the field's old value`.
  - `CRSR turns the cursor off and keeps the page; then the outer knob shows INT counter-clockwise and ACT clockwise,
    creates nothing, and USR shows its old waypoint` (the maintainer).
  - `a typed ident a user waypoint already has goes to that waypoint's approval` (design 11).
  - `the store full refuses the pushed creation with USR DB Full` (Review Focus 2).
  - `the USR type's own state is untouched by a pushed creation`.
  - `WPT: of the Initialization page still answers NoSuch Wpt` (unchanged).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** The outer knob ends the creation and the entry (`editor.cancel()`) and calls
  `mainPage.movePageTypeFrom(this, direction)`.
- [ ] **Step 4: Run, expect PASS.** Root typecheck and tests.
- [ ] **Step 5: Commit** `SET 1 and INT 2 of the KLN 89 create a user waypoint for an ident no waypoint has`.

### Task 8: OTH 4 and OTH 5

**Files:**
- Create: `kln89/src/pages/WaypointListPage.tsx` (the list base), `kln89/src/pages/Oth4Page.tsx`,
  `kln89/src/pages/Oth5Page.tsx`
- Modify: `kln89/src/pages/PageTrees.ts` (OTH slots 4 and 5)
- Test: `kln89/test/render/pages/Oth4Page.test.ts`, `Oth5Page.test.ts`

**Interfaces:**
- Produces: `abstract class WaypointListPage extends FourLinePage`: a header, three row fields that are always cursor
  stops, the scroll offset; `protected abstract entries(): IcaoValue[]`; `protected abstract rowText(icao): string`;
  `protected abstract delete(icao): void`; `protected abstract questionText(icao): string`. The plan number of session
  10 and the arrow of session 8 are not built.
- OTH 4 rows: the ident in cells 13-17; question `Del  ZQD    ?` (cells 8-20). OTH 5 rows: ident 13-17, `A`/`U` in 19;
  question `Del  ZQC   U?`.

- [ ] **Step 1: Write the failing tests:**
  - `OTH 4 lists the user waypoints by ident, digits first` — rows `['User Waypoints  ', '      9A        ', ...]`
    with the ident at cell 13.
  - `an empty OTH 4 shows its header alone; CRSR puts the cursor on row 2; ENT, CLR and the inner knob do nothing;
    the outer knob reaches rows 3 and 4` (the maintainer).
  - `CRSR lands on the top visible row; the outer knob moves to row 4, then scrolls and stops at the last entry; up it
    scrolls back and stops at the top`.
  - `a scrolled list stays scrolled with the cursor off and the cursor comes back on the top visible row` (T23).
  - `CLR shows the delete question in cells 8 to 20, flashing as a prompt, with Ent`.
  - `ENT deletes: the entries below move up and the cursor stays in the row; deleting the last leaves a blank row
    that keeps the cursor` — the repository and the slot follow.
  - `a second CLR drops the question; the outer knob drops it and moves the cursor to the entry above; the inner knob
    is ignored` (T22).
  - `deleting a user waypoint deletes its remark` (#563) — OTH 5 no longer lists it.
  - `deleting the waypoint USR shows takes the USR type to USR 0 for the ident 0` (#487).
  - `OTH 5 lists the airports and user waypoints with remarks, A and U in cell 19`; `its empty list shows the header
    alone`; `deleting a remark keeps the waypoint, and USR 3 shows [Remarks] again`; `APT 6 after deleting an
    airport's remark shows [Remarks]`.
  - `a list follows its store while it shows` (a waypoint created by a test call appears without a page change).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** OTH 4 deletes by `repository.remove`; when `memory.usrPage.facility` is the deleted one,
  the state becomes `{facility: null, ident: '0', lastMatch: null, creation: null}`. OTH 5 deletes by
  `props.remarks.deleteRemarks`.
- [ ] **Step 4: Run, expect PASS.** Root typecheck and tests.
- [ ] **Step 5: Commit** `OTH 4 and OTH 5 of the KLN 89 list and delete user waypoints and remarks`.

### Task 9: The limit, the tick cost, the documents

**Files:**
- Test: `kln89/test/unit/settings/KLN89BUserWaypoints.test.ts` or the persistor test (the limit by behavior)
- Modify: `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/docs/roadmap.md`, `kln89/README.md` if it lists
  pages, the root `CLAUDE.md`'s table row of `kln89/`
- Modify: `kln90b/CLAUDE.md` or its docs only if #563 changes something they describe

- [ ] **Step 1: The limit's test:** `the repository refuses the 501st user waypoint and stores nothing for it` — 500
  adds through the unit's creation path or `createWaypoint`, the 501st returns null with `USR DB` / `Full`, 500 slots
  used. Run, expect PASS (the behavior exists from Task 5; this pins the repository's limit, "Left for later").
  Verify by mutation: set `MAX_USER_WAYPOINTS` to 501, the test fails; restore, `git diff` clean.
- [ ] **Step 2: Tick cost.** A throwaway benchmark (not committed): boot with 500 stored slots, time the restore and
  the user scan list's build; the longest synchronous stretch times ten against 33 ms. Write the numbers into the
  roadmap's block.
- [ ] **Step 3: Documents.** CLAUDE.md: what is built (USR 0 to 3, OTH 4, OTH 5, the creation, the storage), the
  settings (`lastUsr`, the slots `usr0` to `usr499` and `userWaypointFormat`), the PageProps unchanged, the #563 rule.
  architecture.md: Core 4 settings table, Core 6 memory, Core 11 (the persistor, the user list, the remark check), UI 9
  and UI 10 (the USR pages, the swap and `slotClass`, the pushed creation), Part 3 (the helper). The roadmap: block 6
  done with "Against the plan" (#563 taken in; the calls of design section 11 into "No source: the calls of session
  6"; the tick numbers), "Left for later" entries of session 6 removed, new ones under sessions 7, 8, 10, 13 (the
  nearest list in front of the user scan; the arrow and `Active` / `Wpt`; the plan number and `Used` / `In Fpl`;
  the `Leg` field as the stop above OTH 4 and OTH 5), the roadmap's change log.
- [ ] **Step 4: Run** root `npm run typecheck`, `npm test`, `npm run build -w kln89` and `npm run build -w kln90b`;
  all green.
- [ ] **Step 5: Commit** `The documents of session 6 of the KLN 89`.
