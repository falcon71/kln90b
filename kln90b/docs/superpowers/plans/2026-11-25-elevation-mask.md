# The 5° Elevation Mask Implementation Plan (#477)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No satellite below 5° elevation gets a channel, is acquired, is used in the solution, or counts in the RAIM
prediction.

**Architecture:** The unit's SDK computer (`KLNGPSSatComputer` in `kln90b/Gps.ts`) wraps each satellite's
`calculateSignalStrength`, so a satellite at a zenith angle of `MASK_ZENITH_RAD` (85°) or more has a strength of 0. To
the SDK that looks like a satellite out of line of sight, which takes care of the channel assignment, the state update
and the forced acquisition. `predictRaim` (`kln90b/GpsSolution.ts`) filters its predicted satellites by the same
constant.

**Tech Stack:** TypeScript, `@microsoft/msfs-sdk` (readable source in `E:\msfs\msfs-avionics-mirror\src\sdk\instruments\GPSSat.ts`), Vitest (render and unit stages).

**Spec:** `docs/superpowers/specs/2026-11-25-elevation-mask-design.md`

## Global Constraints

- `target: es2017`; no newer runtime features.
- The wrapper allocates nothing per call; it is in the SDK's update of every satellite (CLAUDE.md "Tick cost").
- Throw `Error("GPSSatellite data moved: recheck Gps.ts after the SDK upgrade")` if the private `data.signalStrength`
  is not a number, as `wrapReachability` does.
- Safe to call again: wrap the SDK's own `GPSSatellite.prototype.calculateSignalStrength`, never an earlier wrapper.
- The mask constant is `MASK_ZENITH_RAD` from `kln90b/GpsSignal.ts`; add no second constant.
- Manual references: 5-30 (elevations 5 to 90) in the comments that state the mask.
- One commit per issue: the tasks commit as `references #477 …` work in progress, and the last task squashes them into
  one `fixes #477 …` commit on top of the plan commit (`references #477 implementation plan`, which follows the design
  commit `174db3da`).
- American English; no counts of growing collections in prose.

## Review Focus

1. **The engine-running start** (forced acquisition, `acquireAndUseSatellites`): the wrapper must already be installed
   when the forced update runs, or that boot tracks satellites below the mask. Test in Task 1.
2. **A satellite with a NaN zenith angle** (#456): the wrapper must neither throw nor make it reachable. Test in Task 1.
3. **Ground level** (altitude 0, where the SDK's own limit is 4.5°): the mask still acts between 4.5° and 5°. Covered by
   the unit-level wrapper test in Task 1, which does not depend on altitude.
4. **The #470 endless search** must not hold a setting satellite below the mask in its channel: it times out and frees
   the channel. Test in Task 1 (setting satellite).
5. **STA 1's ACQ state** must not flip to ACQ for a setting satellite searched under the mask. It already filters by
   `MASK_ZENITH_RAD` (`Sta1Page.searchesLostSatellite`); the setting test in Task 1 asserts the state line.

---

### Task 1: The mask in the SDK's line of sight

**Files:**
- Modify: `kln90b/Gps.ts`. Add `wrapElevationMask()` to `KLNGPSSatComputer` next to `wrapReachability` (around line
  183). Call it right before each of the two `wrapReachability(isLost)` calls (around lines 490 and 520).
- Modify: `kln90b/GpsSignal.ts:51`. Change the doc comment of `MASK_ZENITH_RAD` to say where it acts: the SDK's line of
  sight through `wrapElevationMask`, the RAIM prediction, STA 1's ACQ state, the faulty-satellite pick and the fake
  receiver.
- Modify: `docs/architecture.md`, the "Reachability, not inhibits" bullet (around line 382). Add a bullet after it on the
  mask: where it acts, and the setting satellite's timeout.
- Create: `test/render/ElevationMask.test.ts`.

**Interfaces:**
- Produces: `KLNGPSSatComputer.wrapElevationMask(): void`. It installs a per-instance `calculateSignalStrength` on every
  satellite of the computer. The wrapper calls the SDK's original. If the satellite's zenith angle
  (`position.get()[0]`) is `>= MASK_ZENITH_RAD` and the strength is not already 0, it sets `data.signalStrength = 0`
  and `signalStrength.set(0)`. A NaN zenith fails the comparison and keeps the SDK's value.
- Consumes: `MASK_ZENITH_RAD` from `kln90b/GpsSignal.ts`.

Test helpers: reuse the shapes from `test/render/SatelliteReachability.test.ts`: `satellite(unit, prn)`,
`channelPrns(unit)`, `solutionPrns(unit)` (reads `gps['solutionPrns']`) and `satelliteRows(unit)` for both STA 1 pages.
Copy them into the new file; don't move them. Boot with `bootUnit({storage: HOME, altitudeFt: 35000, start})`. Choose
`start` (a `Date`) so that each scenario below happens within its window, and assert that it happens, as written. The
SDK's line-of-sight limit at FL350 is `0.95 × (acos(6378100 / (6378100 + 10668)) + π/2)` rad of zenith, about 88.6°.

- [ ] **Step 1: Write the failing tests** in `test/render/ElevationMask.test.ts`, in a
  `describe('the 5° elevation mask acts on the receiver (#477, 5-30)')`:

  1. `it('at FL350 no satellite below 5° is tracked, and one below 5° is in a channel only while it sets')`: settle,
     then sample every 5 s for 20 minutes. At each sample, every satellite at zenith `>= MASK_ZENITH_RAD`:
     - has a state outside `Acquired`, `DataCollected`, `InUse` and `InUseDiffApplied`, and is not in
       `solutionPrns(unit)`;
     - if it is in `channelPrns(unit)`: its state is `None` and its zenith grew since the last sample (it is setting).

     Precondition, asserted after the loop: some satellite was seen at a zenith in `[MASK_ZENITH_RAD, FL350 limit)`.
     Also assert `solutionPrns(unit).length >= 4` at every sample, so a broken solution can't pass the test vacuously.
     End with `expect(unit.errors).toEqual([])`.
  2. `it('STA 1 at FL350 lists no satellite in use below elevation 05')`: same boot, on `STA 1`, at the samples of
     test 1 (every 30 s is enough). For each row of `satelliteRows(unit)` without a leading `*`, the elevation field is
     `>= 5`. Precondition: a satellite in the FL350 band existed during the window, as in test 1.
  3. `it('a satellite that sets through 5° leaves the solution at once and frees its channel after the acquisition timeout')`:
     pick a PRN that is in `solutionPrns` and sets through `MASK_ZENITH_RAD` in the window, and assert that it does.
     - Within 10 s of the first sample with its zenith `>= MASK_ZENITH_RAD`: not in `solutionPrns`, state `None`, still
       in `channelPrns`.
     - STA 1's state line is not `  ACQ` while it is searched there. Read the left top row; the state field is its
       first 5 characters.
     - No more than `4 * 60 + 30` s after the crossing: not in `channelPrns`.
  4. `it('a satellite that rises through 5° has no channel below it and gets one above it')`: pick a PRN whose zenith
     falls through `MASK_ZENITH_RAD` in the window while a channel is open (a `null` channel, or one whose satellite is
     `Unreachable`), and assert both. While its zenith is `>= MASK_ZENITH_RAD`, it is never in `channelPrns`. Within
     3 minutes of the crossing it is in `channelPrns` with state `InUse`.
  5. `it('the engine-running start tracks no satellite below 5° at FL350')`: record the states at the forced
     acquisition with the `GPS.prototype.acceptForcedSolution` spy pattern of `SatelliteReachability.test.ts`. No
     satellite at zenith `>= MASK_ZENITH_RAD` is tracked there.
     Precondition: one of them is below the FL350 limit.
  6. `it('a satellite with a NaN zenith angle stays unreachable and does not throw (#456)')`: after the boot, set one
     satellite's `position.get()[0]` to `NaN` (the `Float64Array` is writable), call its `calculateSignalStrength(1 / Math.PI)`,
     and assert `signalStrength.get()` is not `> 0.05` and no error was thrown.
  7. `it('at sea level a satellite between 4.5° and 5° has a strength of 0')`: on a booted unit, take any satellite, write
     its zenith to `85.2°` in radians, call `calculateSignalStrength(1 / (Math.PI / 2))` (the sea-level argument), and
     expect `signalStrength.get()` to be `0` and `(sat as any).data.signalStrength` to be `0`. Write it to `84.8°`, call
     again, and expect `signalStrength.get()` to be `> 0.05` (the control).

  One boot may serve tests 1 and 2. Give the long tests a timeout to match, as the existing render tests do
  (`, 120_000`). If a 20-minute window runs longer than about 30 s, shorten it, as long as the preconditions still hold.

- [ ] **Step 2: Run them and see them fail**

  Run: `npx vitest run test/render/ElevationMask.test.ts`
  Expected: tests 1, 2, 4, 5 and 7 fail: a satellite below the mask is tracked or reachable. Tests 3 and 6 may fail or
  pass; note which.

- [ ] **Step 3: Implement `wrapElevationMask(): void`** in `KLNGPSSatComputer` and call it before each
  `wrapReachability(isLost)`. Its doc comment says why: the SDK's line of sight lets satellites in from about 4.5° at sea
  level and 1.4° at FL350. With the mask as a strength of 0, the channel assignment, `updateStateTracked` and the forced
  acquisition all see such a satellite as out of sight. A setting satellite is searched in its channel until the SDK's
  acquisition timeout, because the #470 clock clear in `wrapReachability` reads the masked strength. Also state the
  allocation, re-call and throw rules from Global Constraints. Extend `wrapReachability`'s #470 paragraph by one
  sentence: "up by the SDK's own geometry" now means above the mask.

- [ ] **Step 4: Run the new tests, then the whole suite**

  Run: `npx vitest run test/render/ElevationMask.test.ts`, then `npm test`, then `npx tsc --noEmit`
  Expected: all green, tsc clean. If an existing test fails, read it before changing it. A test that relied on a
  satellite below 5° being tracked has its expectation updated, with a comment that cites #477. Any other failure is
  a defect in this task.

- [ ] **Step 5: Update the `MASK_ZENITH_RAD` comment and `docs/architecture.md`** as listed under Files.

- [ ] **Step 6: Commit**

```bash
git add kln90b/Gps.ts kln90b/GpsSignal.ts docs/architecture.md test/render/ElevationMask.test.ts
git commit -m "references #477 the elevation mask in the SDK's line of sight"
```

### Task 2: The mask in the RAIM prediction

**Files:**
- Modify: `kln90b/GpsSolution.ts:398-418` (`predictRaim` and its doc comment)
- Test: `test/unit/GpsSolution.test.ts`, in `describe('predictRaim')`

**Interfaces:**
- Consumes: `MASK_ZENITH_RAD` from `kln90b/GpsSignal.ts`. Check that importing it into `GpsSolution.ts` creates no new
  circular dependency: the build prints the cycles, so compare with `master`.
- Produces: nothing new; `predictRaim`'s signature is unchanged.

- [ ] **Step 1: Write the failing test**

```ts
// #477, 5-30: the prediction runs at sea level, where the SDK's line of sight reaches 4.5°; the 5° mask leaves out the
// satellites between. Four satellites have no RAIM without the altitude; a fifth at elevation 6° gives it, one at 4° does not
it('leaves out a satellite in use under the 5° mask (#477)', () => {
    const four: [number, number][] = [[30, 0], [30, 120], [30, 240], [80, 60]];
    expect(predict(stubContext(stubSatellites([...four, [84, 300]])), 2)).toBe(true); // The control
    expect(predict(stubContext(stubSatellites([...four, [86, 300]])), 2)).toBe(false);
});
```

If the control is not `true` with these angles, choose another azimuth for the fifth satellite where it is. Keep the
zenith angles 84 and 86.

- [ ] **Step 2: Run it and see it fail**

  Run: `npx vitest run test/unit/GpsSolution.test.ts -t "under the 5° mask"`
  Expected: FAIL on the second expectation (the satellite at 4° is counted).

- [ ] **Step 3: In `predictRaim`, count a satellite only if `position[0] < MASK_ZENITH_RAD`** (as well as in use with
  finite angles). Add the mask to the doc comment.

- [ ] **Step 4: Run the unit file, then the whole suite and tsc**

  Run: `npx vitest run test/unit/GpsSolution.test.ts`, then `npm test`, then `npx tsc --noEmit`
  Expected: all green, tsc clean.

- [ ] **Step 5: Commit**

```bash
git add kln90b/GpsSolution.ts test/unit/GpsSolution.test.ts
git commit -m "references #477 the elevation mask in the RAIM prediction"
```

### Task 3: One commit for the issue

- [ ] **Step 1: Build:** `npm run build`. Expected: it succeeds, and the circular-dependency warnings are the same as on
  `master` (no new cycle).
- [ ] **Step 2: Squash the task commits into one** on top of the plan commit. Find its hash with
  `git log --oneline -4` (the commit `references #477 implementation plan`), then:

```bash
git reset --soft <plan commit>
git commit -m "fixes #477 satellites below the 5 degree elevation mask get no channel and are not used; the RAIM prediction uses the same mask

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
- [ ] **Step 3: Verify** that `git status` is clean, then run `npm test` on the committed tree. Expected: green.
