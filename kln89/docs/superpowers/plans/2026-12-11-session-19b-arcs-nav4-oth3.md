# Session 19b of the KLN 89: DME arcs, NAV 4 with an approach, OTH 3. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an approach with a DME arc can be flown and seen on the KLN 89: `MOVE?` and `No` / `Intcpt` on FPL 0 and NAV
4, NAV 4's drawing of an approach with `ARC` and the forced DTK, and OTH 3's RAIM prediction, with the shared parts in
the core and the KLN 90B's STA 5 on the same prediction series (#589).

**Architecture:** the core gets `moveArcEntry` (cut out of the KLN 90B's `FlightplanUtils.ts`, then moved) and a new
calculation tickable that runs a RAIM prediction's seven samples one per tick. The KLN 89 builds its pages on them;
everything it shows is its own code.

**Tech Stack:** TypeScript, MSFS Avionics Framework (`@microsoft/msfs-sdk`, FSComponent), Vitest (unit, render,
flight).

**Spec:** [kln89/docs/superpowers/specs/2026-12-11-session-19b-arcs-nav4-oth3-design.md](../specs/2026-12-11-session-19b-arcs-nav4-oth3-design.md).
Read it, the three CLAUDE.md files (root, `kln89/`, `klncore/`) and the roadmap's block 19b before any task. Every
section number below (§) is the design's.

## Global Constraints

- Work on the branch `kln89-session-19b`. Never `git push`. Commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The KLN 90B's behavior is unchanged: the cut and the move change no behavior, its tests pass unchanged but for their
  imports; STA 5 shows the same pages at the same times (#589).
- A core comment names the guide of every page number (`KLN 90B 6-17`, `KLN 89 5-25`); a KLN 89 comment cites the
  KLN 89 guide, the trainer (`the trainer, 2026-12-11`) or the program (`0x634DC of Kln89.exe`).
- Every KLN 89 text is the program's, exactly: `MOVE? ` (FPL 0), ` MOVE?` (NAV 4), `No` / `Intcpt`, `RAIM @Dest:`,
  `ETA:`, `   RAIM Calc    ` / `  In Progress   `, ` Not Available  `, `     Available  `, `   RAIM Info  ` /
  ` Not Available` (§11).
- DOM changes only in display ticks; state that survives a page change in the volatile memory (OTH 3 keeps none, §8.2);
  special glyphs as `\u` escapes, checked with a Node scan for non-ASCII after each edit (`kln89/CLAUDE.md`).
- `target: es2017`; no `!await`; run `npm run typecheck` and the builds before a task ends.
- After a core change run the tests of all three projects (`npm test`).
- Copyrighted manuals: page numbers only, never their text.

## Review Focus

1. **`MOVE?` open while FPL 0 changes** (the approach deleted, a load, a power-off): ENT must not move another leg's
   entry. Tests in Tasks 6 and 7.
2. **OTH 3's ETA across midnight**, an entered ETA earlier than now, equal to now: the next day, at most 24 h ahead.
   Test in Task 9.
3. **OTH 3 left while a series runs and shown again:** a fresh series, never the old one's result. Test in Task 9.
4. **An arc whose entry is its published start** (the aircraft outside the arc's radials, 5-23 note): no dashed part.
   Test in Task 8.
5. **The ARC radial at north:** the radial is formatted as the entry's name formats it (`roundBearing`, three digits),
   so `360`, never `000` or `-01`. Test in Task 8.

---

### Task 0: The trainer check into the repository, the follow-up into the design

**Files:**
- Create: `docs/kln89-trainer-data/2026-12-11/report-session-19b.md` (from the session's scratchpad report, with the
  follow-up section)
- Modify: `docs/kln89-trainer-record.md` (a block `**2026-12-11**` in the style of the 2026-12-10 block), the design's
  §6.1 and §7.1 by the follow-up's readings

- [ ] **Step 1:** copy the report; check it quotes no guide text and names screenshots by file name only.
- [ ] **Step 2:** write the record block: what was checked, the findings with confidence, what was left behind.
- [ ] **Step 3:** replace §6.1's working assumption by the follow-up's cells and look, and settle §7.1's Direct To lines.
- [ ] **Step 4:** commit `The trainer check of session 19b of the KLN 89`.

### Task 1: Cut the status line text out of `moveArcEntry` (KLN 90B)

**Files:**
- Modify: `kln90b/src/services/FlightplanUtils.ts`, `kln90b/src/controls/FlightplanList.tsx:378`,
  `kln90b/src/controls/selects/SuperNav5DirectToSelector.tsx:109`, `kln90b/test/flight/flights/dmeArc.test.ts:255`

**Interfaces:**
- Produces: `export type ArcEntryMoveResult = 'moved' | 'noIntercept' | 'gone';`
  `export function moveArcEntry(fpl: Flightplan, idx: number, activeWpt: ActiveWaypoint, gps: NavGps): ArcEntryMoveResult`
  (`gone`: the leg at `idx` is missing or has no `arcData`).

- [ ] **Step 1:** change the function; both callers publish `"NO INTRCEPT"` on `noIntercept` exactly as before
  (same publisher, same topic `statusLineMessage`); the test's call drops `bus` and passes `sensors.in.gps`.
- [ ] **Step 2:** `npm test -w kln90b` and `npm run typecheck -w kln90b`: all green, no assertion changed.
- [ ] **Step 3:** commit `Cut the status line text out of the KLN 90B's moveArcEntry` (a cut: no behavior change).

### Task 2: Move `moveArcEntry` to the core

**Files:**
- Create: `klncore/src/data/flightplan/ArcEntryMove.ts` (the function and its type, comments naming KLN 90B 6-17, 6-18
  and KLN 89 5-24, 5-25)
- Modify: `kln90b/src/services/FlightplanUtils.ts` (keeps only its other export), the two callers and
  `dmeArc.test.ts` import from `@klncore/data/flightplan/ArcEntryMove`
- Test: `klncore/test/unit/data/flightplan/ArcEntryMove.test.ts` (new, in a separate commit after the move)

- [ ] **Step 1:** move the function unchanged (`git mv` is not possible for part of a file: move the text, keep the
  body identical so the commit reads as a move).
- [ ] **Step 2:** `npm test` (all projects), `npm run typecheck`; KLN 90B tests unchanged but for imports.
- [ ] **Step 3:** commit `Move moveArcEntry to the core`.
- [ ] **Step 4: the core's test of the three outcomes**, over the core's `ActiveWaypoint.test.ts` arc fixture (the
  leg with `arcData` that `SidStar.recalculateArcEntryData` is fed there) and a fake `NavGps`:
  - `it('moves the entry to the intercept of the track and tells the active waypoint')`: result `'moved'`,
    `fpl.getLegs()[idx].arcData.entryFacility` at the intercept computed independently (circle radius from the VOR along
    the track), `onArcEntryMoved` called with `idx`.
  - `it('answers noIntercept and changes nothing for a track that misses the arc')`: result `'noIntercept'`, the leg the
    same object with the same entry.
  - `it('answers noIntercept without a track')`: `getTrackTrueRespectingGroundspeed()` null.
  - `it('answers gone for an index without an arc entry')`: a plain leg and an index past the end.
- [ ] **Step 5:** run `npx vitest run test/unit/data/flightplan/ArcEntryMove.test.ts` in `klncore`: PASS; mutate the
  intercept (return the old entry) and see the first test fail, then restore (`git diff` clean).
- [ ] **Step 6:** commit `The core's tests of moveArcEntry`.

### Task 3: The RAIM prediction series in the core

**Files:**
- Create: `klncore/src/gps/RaimPredictionSeries.ts`
- Test: `klncore/test/unit/gps/RaimPredictionSeries.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const RAIM_SERIES_OFFSETS_MIN: readonly number[] = [-15, -10, -5, 0, 5, 10, 15];
  export class RaimPredictionSeries implements CalcTickable {
      constructor(prediction: GPSPredictionContext);
      start(lat: number, lon: number, etaMs: number, altitudeAided: boolean, halNm: number): void;
      cancel(): void;
      tick(): void;               // computes at most one sample, once awaitInit has resolved
      results(): readonly (boolean | null)[];   // seven, null until computed; all null after cancel or before start
      isRunning(): boolean;       // started and not done
      isDone(): boolean;          // all seven computed
      sampleTime(i: number): number; // etaMs + offset i, ms
  }
  ```
  Comments: KLN 90B 6-19, 6-20; KLN 89 5-27, 5-28 (figures 5-29, 5-30). It calls `predictRaim` of `GpsSolution.ts`.

- [ ] **Step 1: write the failing tests** over `stubSatellites(RAIM_ENROUTE_NOT_APPROACH)` in a stub context whose
  `predict()` is counted (pattern of `klncore/testing/gps/predictionStub.ts`; extend the stub with a context whose sky
  depends on the time if needed):
  - `it('computes one sample per tick, in time order')`: after `start`, each `tick()` adds exactly one non-null result,
    from index 0 up; the stub saw `setPosition(lat, lon, 0, etaMs - 15 * 60000)` first and `+15 * 60000` last.
  - `it('is done after seven ticks and computes nothing more')`: `isDone()` after the 7th; an 8th tick predicts nothing.
  - `it('waits for awaitInit before the first sample')`: a context whose `awaitInit` has not resolved: ticks compute
    nothing.
  - `it('drops a running series on start')`: start, two ticks, start again: results all null, the next tick computes
    the new series' first sample.
  - `it('gives the answers of predictRaim for the limit')`: with `halNm` 2 all true, with 0.3 all false (the stub's sky,
    `altitudeAided` false).
- [ ] **Step 2:** `npx vitest run test/unit/gps/RaimPredictionSeries.test.ts` in `klncore`: FAIL (no module).
- [ ] **Step 3:** implement; `awaitInit()` is called once in the constructor and sets a flag when it resolves.
- [ ] **Step 4:** the tests PASS; `npm run typecheck -w klncore`.
- [ ] **Step 5:** commit `A RAIM prediction series in the core, one prediction per calculation tick`.

### Task 4: STA 5 on the series (`fixes #589`)

**Files:**
- Modify: `kln90b/src/pages/left/Sta5Page.tsx`, `kln90b/src/KLN90BCore.ts` (build one series over
  `sensors.in.gps.raimPrediction`, add it to the calculation tickables right after `sensors`, and to the KLN 90B's
  `PageProps` as `raimSeries`), `kln90b/src/pages/Page.tsx` (the prop)
- Test: `kln90b/test/render/pages/left/Sta5Page.test.ts`

**Interfaces:**
- Consumes: `RaimPredictionSeries` (Task 3).

- [ ] **Step 1: tests**, beside the existing ones (which must pass unchanged):
  - `it('computes the seven predictions in seven calculation ticks, not in one (#589)')`: spy on the prediction
    context's `predict`; after the page starts, one calculation tick predicts once.
  - `it('shows the bars after its 10 s as before (#589)')`: `COMPUTING` at 9 s, the bars at 10 s (the existing
    expectation of the result, moved behind the series).
- [ ] **Step 2:** run them: the first FAILS.
- [ ] **Step 3:** `calculateRaim` starts the series where it scheduled the timer; the timer of 10 s stays; the tick
  shows the bars once the 10 s are up and `isDone()`; the bars from `results()` as before (`è` / `é`). Leaving the page
  cancels nothing (a new page starts a new series).
- [ ] **Step 4:** `npm test -w kln90b`, `npm run typecheck`, `npm run build -w kln90b`.
- [ ] **Step 5:** commit `fixes #589 STA 5 runs its RAIM prediction one prediction per calculation tick`.

### Task 5: The engine's TO/FROM on a long arc (check, maybe a pin)

**Files:**
- Test: `klncore/test/unit/data/navdata/NavCalculatorArc.test.ts` (or beside the core's navigation tests)

- [ ] **Step 1:** a core test over a left or right arc of 220 degrees, turn anticipation off, the aircraft on the arc
  at its first 20 degrees: `it('keeps the arc end fix active while more than 180 degrees of the arc lie ahead')` —
  after a calculation the active waypoint is still the end fix.
- [ ] **Step 2:** run it.
  - **Green:** keep it as a test; note in the roadmap's block that the check found nothing.
  - **Red:** search the issues (open and closed), file one with the labels `bug`, `KLN 90B` and `KLN 89` (§9:
    which units, reproduction, `NavCalculator.tickWithoutTurn`, impact, suggested fix), turn the test into
    `it.fails('… (#NN)')`, and do not fix it.
- [ ] **Step 3:** commit `references #NN …` with the pin, or `A test of the engine's TO/FROM on a long DME arc`.

### Task 6: `MOVE?` on FPL 0 (KLN 89)

**Files:**
- Modify: `kln89/src/controls/FlightplanList.tsx` (`clear`, `enter`, the knobs, the question's end),
  `kln89/src/controls/FlightplanRow.tsx` (the row's part `move` as Task 0's reading has it)
- Test: `kln89/test/render/pages/FplApproach.test.ts`

**Interfaces:**
- Consumes: `moveArcEntry(fpl, idx, activeWpt, gps)` (Task 2); `props.gps`, `props.memory.nav.activeWaypoint`,
  `showScratchpad(bus, ['No', 'Intcpt'])` (the scratchpad pattern of `INVALID_DEL`).
- Produces: `NO_INTERCEPT: ScratchpadMessage = ['No', 'Intcpt']` exported from `FlightplanList.tsx` for Task 7.

- [ ] **Step 1: tests** over `approachWorld()`'s KAUW `VOR/D 12` via D104U loaded by `setApproach`, the aircraft
  moving north-east of AUW (`moveAircraft` with a groundspeed and track):
  - `it('asks MOVE? on CLR on the arc entry while the aircraft moves')`: the row's cells as Task 0's reading, `Ent` in
    the status column.
  - `it('moves the entry on ENT and shows its new ident')`: the row shows `D0xxUi` for the radial computed by
    `geo.ts` from the new intercept; the cursor stays on it.
  - `it('answers No / Intcpt on ENT for a track that misses the arc')`: scratchpad rows `No`, `Intcpt`; the entry kept.
  - `it('answers No / Intcpt at once on CLR without a track')`: groundspeed 0; no question.
  - `it('withdraws MOVE? on a second CLR and on either knob')`.
  - `it('ends MOVE? when the approach is deleted while it is open')` (Review Focus 1): ENT afterwards moves nothing.
  - `it('keeps Invald / Del on the other approach rows')`.
- [ ] **Step 2:** run: FAIL.
- [ ] **Step 3:** implement: the question is a state of the list beside `question` (`moveQuestion`), opened by CLR on
  an approach row whose leg has `arcData`, cleared by everything that clears the delete question; ENT calls the core's
  function on the leg's index in FPL 0 and posts `NO_INTERCEPT` on `noIntercept`; a `gone` ends the question silently.
- [ ] **Step 4:** PASS; `npm test -w kln89`; the non-ASCII scan.
- [ ] **Step 5:** commit with Task 7 or alone: `MOVE? on the DME arc entry of the KLN 89's FPL 0`.

### Task 7: `MOVE?` on NAV 4's scan field

**Files:**
- Modify: `kln89/src/pages/Nav4Page.tsx` (`clear`, `enter`, the scan's text in `fieldText`, the knobs end it, the `Ent`
  prompt)
- Test: `kln89/test/render/pages/Nav4Page.test.ts`

- [ ] **Step 1: tests** (same setup as Task 6, the inner knob pulled to the arc entry):
  - `it('shows the arc entry with its suffix in the scan field')`: cells 17 to 22 `D0xxUi`.
  - `it('asks  MOVE? on CLR while moving')`: cells 17 to 22 ` MOVE?`, the text dark on the dark tick, the underline
    lit; `Ent` in the status column.
  - `it('moves the entry on ENT')`, `it('answers No / Intcpt on ENT when the track misses')`,
    `it('answers No / Intcpt at once without a track')`, `it('withdraws it on a second CLR, a click and the knob pushed')`,
    `it('ends it when the scanned waypoint goes')` (Review Focus 1), `it('does what it did before on CLR on CF12')`.
- [ ] **Step 2:** FAIL; **Step 3:** implement (the question is the page's state while the scan shows; `scanned`'s
  index names the leg); **Step 4:** PASS, `npm test -w kln89`.
- [ ] **Step 5:** commit `MOVE? on the arc entry in NAV 4's scan field`.

### Task 8: NAV 4 with an approach: the lines, AUTO, `ARC` and the forced DTK

**Files:**
- Create: `kln89/src/data/ArcRadial.ts` with
  `export function shownArc(props: PageProps): ArcData | null` (the arc whose radial shows, by §7.4's condition) and
  `export function arcRadialText(props: PageProps, arc: ArcData): string` (three digits as the entry's name rounds,
  `roundBearing`, magnetic by `props.magvar.referenceMagvar(arc.vor)`)
- Modify: `kln89/src/controls/map/Nav4Map.tsx` (`drawLines`: the arc, the dashed part, the end at the MAP; `ARC` into
  the grid at map columns 70 to 82, rows 33 to 37, label font), `kln89/src/pages/Nav4Page.tsx` (the radial text in
  cells 19 to 22 of shifted row 3 and its clear box, hidden while the scan shows; `autoPoints` without the leg after the
  MAP), `kln89/src/controls/Nav4Row3Field.tsx` (`followMode` forces DTK while `shownArc` is not null; CLR and the inner
  knob change nothing then)
- Test: `kln89/test/render/pages/Nav4Map.test.ts`, `kln89/test/render/pages/Nav4Page.test.ts`

- [ ] **Step 1: tests** (KAUW `VOR/D 12` via D104U, `mapRows`, the aircraft placed as needed):
  - Lines: `it('draws the arc solid from the entry to CF12')` (lit pixels on the circle's projection, computed in the
    test from the VOR and the radius; no straight chord), `it('dashes the arc from the entry back to D104U')` (lit and
    dark runs along the dashed part, nothing beyond radial 104), `it('draws no dashed part when the entry is the
    published start')` (Review Focus 4), `it('draws no line from the MAP on, before and after it is passed')`, `it('draws
    the MAHP square and its bare label')`, `it('labels the approach waypoints with their bare idents')`, the Direct To
    case by Task 0's reading.
  - AUTO: `it('picks 1 NM near the MAP and keeps it past the MAP')`.
  - `ARC`: `it('shows ARC and the live radial while the arc leg is active')` (the radial computed by `geo.ts`, by the
    VOR's variation of the test world), `it('shows it on the leg after the arc and not after the FAF')`, `it('shows
    360 at north')` (Review Focus 5), `it('gives way to the scan field')`, `it('shows nothing in OBS mode')`.
  - Row 3: `it('forces DTK while ARC shows, CLR and the knob doing nothing')`, `it('stays on DTK afterwards')`.
- [ ] **Step 2:** FAIL; **Step 3:** implement; **Step 4:** PASS, `npm test -w kln89`, non-ASCII scan.
- [ ] **Step 5:** commit `NAV 4 draws an approach as the KLN 89 does, with ARC and the forced DTK`.

### Task 9: OTH 3

**Files:**
- Create: `kln89/src/pages/Oth3Page.tsx` (§8), possibly `kln89/src/data/RaimIntervals.ts` with
  `export interface RaimInterval {available: boolean; fromMs: number; toMs: number}` and
  `export function raimIntervals(series: RaimPredictionSeries): RaimInterval[]` (§8.4's merge)
- Modify: `kln89/src/pages/PageTrees.ts` (`Oth3Page` in place of `[3, 19]`), `kln89/src/KLN89BCore.ts` (one
  `RaimPredictionSeries` over `gps.raimPrediction`, ticked right after `InputsTick`, `raimSeries` in `PageProps`),
  `kln89/src/pages/Page.tsx`, `kln89/src/controls/editors/TimeEditor.tsx` (the colon variant, §8.2) if that is the way
- Test: `kln89/test/render/Oth3Page.test.ts`, `kln89/test/unit/data/RaimIntervals.test.ts`, and the page tree test
  (`PageTrees.test.ts`) for the slot

- [ ] **Step 1: unit tests of the merge:** `[t,t,t,t,f,f,f]` at ETA 14:15 gives `Available 14:00-14:20`,
  `Not Available 14:20-14:30` (figure 5-29); all true gives one interval 14:00-14:30; `[t,f,t,f,t,f,t]` gives seven.
- [ ] **Step 2: render tests** (the series' samples given by a spy on `predictRaim`'s context or a stubbed series):
  - Screen: rows 0 and 1 by §8.1 with `MA12m` for the KAUW approach loaded, `BAE` for a plan without one, a Direct To
    target off the plan; `RAIM Calc` / `In Progress` while running; the intervals when done, the screens, `OTH+3` and the
    inner knob; `RAIM Info` / `Not Available` without an ETA (GS 0).
  - Fields: CRSR on the destination; the walk and the stop at the zone; counter-clockwise to `Leg`; CLR and ENT doing
    nothing on the defaults; a typed `AUW` through the approval, the ETA direct, the cursor on the ETA; the ETA entry
    (`00:__`, ENT to the zone, ` 0:19`); the zone being SET 2's.
  - The ETA rules: the 2-minute refresh of the default; an entered ETA earlier than now and one across midnight for the
    next day (Review Focus 2).
  - The series: started at the build, at each ENT and at each refresh, not at a zone change; the page left and shown
    again starts afresh and never shows the old series (Review Focus 3); a new series returns to the first screen.
  - Only the ident flashes, the suffix lit.
- [ ] **Step 3:** FAIL; **Step 4:** implement; **Step 5:** PASS, `npm test -w kln89`, typecheck, non-ASCII scan.
- [ ] **Step 6: tick cost:** a throwaway benchmark in Node (not committed): 1000 calls of `predictRaim` on the unit's
  real prediction context at a few places and times, cold calls included, and of NAV 4's redraw with the KAUW arc on
  the map (§13); write the worst and the p99, and the 10-times bar, into the roadmap's block in Task 11.
- [ ] **Step 7:** commit `OTH 3 with its RAIM prediction`.

### Task 10: Flight tests of the arc

**Files:**
- Create: `kln89/test/flight/DmeArc.test.ts` (KAUW `VOR/D 12` via D104U over `approachWorld()` in the flight's `World`;
  the model is `test/flight/Approach.test.ts`)

- [ ] **Step 1: the flights:**
  - `it('flies the arc approach from the north-east to the MAP')`: the intercept at the load; the turn onto the arc; on
    the arc NAV 4's `ARC` and DTK; `L:KLN90B_HSI_TF_FLAGS` 1 all along (§9); the turn off at CF12; ARM; ACTV before
    HENNIf; no sequencing at the MAP.
  - `it('moves the intercept by MOVE? on a heading toward the arc and flies the new one')`.
  - `it('posts the course message after the load and at the leg changes, never along the arc')` (§10).
- [ ] **Step 2:** run `npx vitest run --project flight test/flight/DmeArc.test.ts` in `kln89`: PASS; mutate one rule
  (e.g. the forced DTK's condition) and see a flight fail, then restore.
- [ ] **Step 3:** commit `Flight tests of the KLN 89's DME arc approach`.

### Task 11: The documents

**Files:**
- Modify: `kln89/CLAUDE.md` (what is built: `MOVE?`, NAV 4 with an approach, OTH 3; the architecture paragraphs of the
  list, NAV 4 and the OTH pages), `kln89/docs/architecture.md` (UI 9 NAV 4, the FPL list, OTH 3, Part 3 tests),
  `kln90b/docs/architecture.md` (STA 5 on the series, `moveArcEntry` in the core), `klncore/CLAUDE.md` if it lists core
  files, `kln89/docs/roadmap.md` (block 19b done with its record in the style of 19a's; the table row; the audit row
  `No` / `Intcpt` built (19b); "Left for later" under 19b emptied; the corrected line on the labels; the tick cost;
  "Where each page is built"), the root `CLAUDE.md` table row of `kln89/`
- [ ] **Step 1:** write them; counts only where the writing rule allows.
- [ ] **Step 2:** `npm run typecheck`, `npm test`, `npm run build` all green.
- [ ] **Step 3:** commit `The documents of the KLN 89 after session 19b`.
