# CAL 7 NEVER (#543) and deleted user waypoints (#487) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** CAL 7 shows `NEVER` where it has no time (#543); a user waypoint removed from the repository leaves every page state that held it, which then shows its empty state (#487).

**Architecture:** #543 gives `TimeDisplay` a configurable empty text that CAL 7 sets to `NEVER`. #487 adds a `facility_removed` subscription in `VolatileMemory` that clears the five waypoint page states, the TRI state and CAL 7; a memory-backed `WaypointPage` follows a cleared memory in its display tick through its own `changeFacility`.

**Tech Stack:** TypeScript, MSFS Avionics Framework (`@microsoft/msfs-sdk`), Vitest render stage (happy-dom, headless unit).

**Spec:** `docs/superpowers/specs/2026-11-26-deleted-user-waypoint-design.md`

## Global Constraints

- Branch `fix-543-487-deleted-user-waypoint`; one commit per issue: `fixes #543 …` (Task 1), `fixes #487 …` (Tasks 2 and 3 together), each with its tests and docs. Messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Upper-case `NEVER` (the font has no small `v`).
- DOM changes only in display ticks; the bus handler only changes state.
- `target: es2017`; no new circular imports (`VolatileMemory` must not import `WaypointPage`).
- Cite the KLN 89 trainer 2026-11-26 in comments; never copy manual text.
- `npx tsc --noEmit` and `npm test` clean before each commit.

## Review Focus

1. A removal that does not come from OTH 3 (temporary-waypoint cleanup at power-on, EFB loader, sync from a second unit): the same clearing, since all publish `facility_removed`. Test: Task 2, removal through `facilityRepository.remove` directly.
2. Other user waypoints left: the SUP page still goes to `0`, not to a neighbor (trainer). Test: Task 3, `AAA` remains.
3. A waypoint page whose `lastMatch` is the deleted waypoint (typed ident matching nothing): the next scan must not start from a removed ICAO. Test: Task 2.
4. CAL 7 revisited after the deletion while FPL 0 gets a new destination: stays empty. Test: Task 2.
5. A removal of a waypoint that no state holds changes nothing (no saved setting rewritten, no page cleared). Test: Task 2.

---

### Task 1: CAL 7 shows NEVER without a time (#543)

**Files:**
- Modify: `kln90b/controls/displays/TimeDisplay.tsx`
- Modify: `kln90b/pages/left/Cal7Page.tsx` (the `rise` and `set` children)
- Modify: `docs/kln89-trainer-record.md` (new dated block, 2026-11-26: CAL 8 after the waypoint was deleted on OTH: field empty, date kept, both times `Never`; the USR page part is added by Task 3)
- Test: `test/render/pages/left/Cal7Page.test.ts`

**Interfaces:**
- Produces: `new TimeDisplay(time: TimeStamp | null = null, emptyText: string = "--:--")`; CAL 7 constructs both with `"NEVER"`.

- [ ] **Step 1: Write the failing tests** in a new `describe('CAL 7 page without a time (#543)')`:
  - `shows NEVER for rise and set when the waypoint field is empty (KLN 89 trainer 2026-11-26, #543)`: boot without a flight plan (no destination, so the field stays empty), select `CAL 7`; `rows('L')[1].trim()` is `''`, `rows('L').slice(4)` equals `['RISE  NEVER', 'SET   NEVER']`.
  - `shows NEVER where the sun does not rise on that date (#543)`: FPL 0 to an airport at 80 N 15 E, start `2026-12-21T12:00Z`; rows 4 and 5 as above.
  - Keep the existing tests unchanged; they hold the times where there is a result.
- [ ] **Step 2: Run** `npx vitest run --project render test/render/pages/left/Cal7Page.test.ts`; expected: the two new tests FAIL with `--:--`.
- [ ] **Step 3: Implement** the `emptyText` parameter and pass `"NEVER"` from `Cal7Page`, with a comment citing the trainer check and #543.
- [ ] **Step 4: Run** the file again: PASS. Then `npx tsc --noEmit` and `npm test`: clean.
- [ ] **Step 5: Commit** `fixes #543 CAL 7 shows NEVER for sunrise and sunset where it has no time, as the KLN 89 trainer does` (code, test, trainer record).

### Task 2: the memory clears a removed waypoint (#487)

**Files:**
- Modify: `kln90b/data/VolatileMemory.ts` (`WaypointPageState`, `TriPageState`, `CalPageState`, constructor, `reset`)
- Modify: `kln90b/pages/left/Cal7Page.tsx` (shows the destination until an entry, the entry after; `saveWpt` sets the flag)
- Modify: `docs/kln89-trainer-record.md` (add to the 2026-11-26 block: CAL 8 followed a changed destination until a manual entry, kept the entry over a destination change, kept the field empty after the entered USR waypoint was deleted and a new destination set, and showed the destination again after a restart)
- Test: `test/render/data/DeletedUserWaypoint.test.ts` (new)

**Interfaces:**
- Produces:
  - `WaypointPageState.emptyIdent: string` (readonly, the `ident` passed to the constructor).
  - `WaypointPageState.clear(icao: IcaoValue): void`: the shown waypoint (unpacked from a nearest rank) equal to `icao` → `facility = null` (which saves null) and `ident = emptyIdent`; `lastMatch` equal to `icao` → `null`. Nothing written when neither matches.
  - `TriPageState.clear(icao: IcaoValue): void`: each of `tri1To`, `tri3From`, `tri3To` equal to `icao` set to null through its setter.
  - CAL 7 rule (KLN 89 trainer 2026-11-26, spec "CAL 7 waypoint rule"): `CalPageState.cal7Wpt` now holds only the pilot's entry, and a new `CalPageState.cal7WptEntered: boolean` says whether there is one (initial `false`; the power-on reset sets `cal7Wpt = null` and `cal7WptEntered = false`). `Cal7Page` shows `cal7WptEntered ? cal7Wpt : activeWaypoint.getDestination()`, resolved each time the page is built and never written to memory; `Cal7Page.saveWpt` writes `cal7Wpt` and sets `cal7WptEntered = true`. The page's `redraw` computes the times from the waypoint the page shows, not from `memory.calPage.cal7Wpt`.
  - `VolatileMemory` subscribes in its constructor to `facility_removed` on the shared bus (the repository publishes it, `KLNFacilityRepository.ts:407`) and calls the clears for `aptPage`, `vorPage`, `ndbPage`, `intPage`, `supPage`, `triPage`, and sets `calPage.cal7Wpt` to null when it is the removed waypoint (`cal7WptEntered` stays true, so the field stays empty). Compare with `ICAO.valueEquals`.

- [ ] **Step 1: Write the failing tests** (boot with `savedUserWaypoints` holding a sup `HOME` and a sup `AAA`, plus the settings named below with the `savedIcao` V2 string; move the `savedIcao` helper from `VolatileMemory.test.ts` to `test/harness/storage.ts` and import it in both). Delete `HOME` on OTH 3 with cursor, outer knob to its row, CLR, ENT, as in `Oth3Page.test.ts`:
  - `clears the SUP page state holding a deleted waypoint, also with another user waypoint left (KLN 89 trainer 2026-11-26, #487)`: `supPageWpt` = HOME, right on NAV 1; after the deletion `memory.supPage.facility` is null, `memory.supPage.ident` is `'0    '`; after `vi.advanceTimersByTimeAsync(1000)` `storedSetting(unit, 'supPageWpt')` is not HOME's string.
  - `clears the APT page state holding a deleted user airport (#487)`: user apt `UAPT`, `aptPageWpt` = UAPT; `memory.aptPage.facility` null, ident `'0   '`.
  - `empties TRI 1 and TRI 3 from when their waypoint is deleted (#487)`: settings `tri1To` and `tri3From` = HOME; both null after; select `TRI 1`: the waypoint field after `P.POS-` is blank.
  - `empties CAL 7 when its entered waypoint is deleted and keeps it empty with a new destination (KLN 89 trainer 2026-11-26, #487)`: FPL 0 KAAA→KBBB→KCCC; on `CAL 7` enter `HOME` in the waypoint field with the cursor and ENT (as the existing CAL 7 tests edit fields); note the date row; delete HOME on OTH 3; select `CAL 7`: row 1 blank, rows 4 and 5 `NEVER`, the date row unchanged; delete KCCC from FPL 0 on the FPL 0 page (the destination becomes KBBB) and select `CAL 7` again: row 1 still blank.
  - `follows a changed destination until a waypoint is entered (KLN 89 trainer 2026-11-26, #487)`: FPL 0 KAAA→KBBB→KCCC; `CAL 7` row 1 is `KCCC`; delete KCCC from FPL 0, select `CAL 7`: row 1 is `KBBB`.
  - `keeps an entered waypoint when the destination changes (KLN 89 trainer 2026-11-26, #487)`: same plan; enter `KAAA` on CAL 7; delete KCCC from FPL 0; `CAL 7` row 1 is `KAAA`.
  - `shows the destination again after a power cycle (KLN 89 trainer 2026-11-26, #487)`: enter `KAAA`; power cycle with the harness's power-off/on helper (as `VolatileMemory.test.ts` does, longer than the 5-minute reset); `CAL 7` row 1 is `KCCC`.
  - `forgets a deleted waypoint as the last ident match (#487)`: set `memory.supPage.lastMatch` to HOME; delete; it is null.
  - `clears the states also for a removal outside OTH 3 (#487)`: `supPageWpt` = HOME, call `unit.props.facilityRepository.remove(home)`; `memory.supPage.facility` null.
  - `leaves the states alone when another waypoint is removed (#487)`: `supPageWpt` = HOME, `tri1To` = HOME; delete `AAA`; both still HOME, and `vi.spyOn` on the `supPageWpt` setting's `set` shows no call.
- [ ] **Step 2: Run** `npx vitest run --project render test/render/data/DeletedUserWaypoint.test.ts`; expected: FAIL except the last test.
- [ ] **Step 3: Implement** the interfaces above. Comments cite the trainer check and #487; mark APT/VOR/NDB/INT/TRI as by analogy.
- [ ] **Step 4: Run** the file: PASS. Also `test/render/data/VolatileMemory.test.ts` (its power-on guard must see `cal7WptCleared` reset) and `Cal7Page.test.ts`: PASS.
- [ ] **Step 5:** no commit yet; Task 3 completes #487.

### Task 3: the shown waypoint page follows the cleared memory, and D-> loses the prefill (#487)

**Files:**
- Modify: `kln90b/pages/right/WaypointPage.tsx`
- Modify: `docs/kln89-trainer-record.md` (add to the 2026-11-26 block: the USR page went to `0` when its waypoint was deleted on OTH 4, also with waypoint `1` left)
- Test: `test/render/data/DeletedUserWaypoint.test.ts`

**Interfaces:**
- Consumes: `WaypointPageState.clear` from Task 2.
- Produces: `WaypointPage` gets `private readonly followsMemory: boolean`, true for the branches of the constructor that read or write memory (no props facility, and the nearest props branch), false for confirmation and ACT pages. In `tick`, before `super.tick`: if `followsMemory`, `this.facility !== null` and `this.getMemory().facility === null`, call `this.changeFacility(this.getMemory().ident)`; each subclass's override then updates its fields, and `requiresRedraw` is set.

- [ ] **Step 1: Write the failing tests:**
  - `shows the empty SUP page on the right once its waypoint is deleted on OTH 3 (KLN 89 trainer 2026-11-26, #487)`: `supPageWpt` = HOME, `AAA` also stored, right on SUP showing HOME; read the expected empty row 0 from a second unit booted without user waypoints and its right page on SUP; delete HOME on OTH 3; `Screen.read().rows('R')[0]` equals that row; the right page status is `SUP`.
  - `does not prefill a deleted waypoint on the DIRECT TO page (#487)`: same setup, after the deletion press `dct()`; `rows('L')[2]` is `'           '` (no active waypoint, so rule 5 of 3-27).
  - `keeps a confirmation page's waypoint (#487)`: the right-side waypoint confirmation page that OTH 3 pushes during the deletion still shows `HOME` after CLR and before ENT.
- [ ] **Step 2: Run** the file: the first two new tests FAIL (the screen shows HOME, D-> prefills HOME).
- [ ] **Step 3: Implement** the interface above with a comment citing #487 and the trainer check.
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm test`, `npm run build`: clean, no new circular-dependency warning.
- [ ] **Step 5: Commit** `fixes #487 a deleted user waypoint leaves the waypoint, TRI and CAL 7 pages that held it, which show their empty state` (Tasks 2 and 3, the test file, the moved `savedIcao` helper).
