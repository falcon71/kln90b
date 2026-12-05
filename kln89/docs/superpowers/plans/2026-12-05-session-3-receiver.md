# Session 3: the GPS receiver and the present position. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the KLN 90B's GPS receiver moves to `klncore` without a change of behavior, and the KLN 89B runs it and
shows it on OTH 1, OTH 2, SET 1 and a page of fictitious settings, with its clock taken from the receiver.

**Architecture:** behavior-neutral cuts in `kln90b` replace the receiver's four imports of unit code by types the
unit passes in; the receiver and its failure partners then move to `klncore/src/gps/` as renames, with their pure
tests and harness; the core gets a receiver boot and tests of its own. The KLN 89B then builds the same `GPS` with a
failure source in which nothing fails and puts its pages on it.

**Tech stack:** TypeScript (target es2017), `@microsoft/msfs-sdk` (FSComponent, `GPSSatComputer`), Vitest (Node and
happy-dom), rollup.

**Spec:** [../specs/2026-12-05-session-3-receiver-design.md](../specs/2026-12-05-session-3-receiver-design.md). Read
it with this plan, and the three `CLAUDE.md` files and the root one before any task.

## Global constraints

- Work on the branch `kln89-session3-receiver`. Never push. Commit messages are plain sentences in American
  English and end with the attribution line of the session.
- **A cut is one commit in `kln90b` that changes no behavior. A move is one commit that only renames files and
  fixes import paths;** the tests move with the code. Code a cut or a move needs to stay green is part of that
  commit.
- **After every task:** `npm run typecheck` and `npm test` in the repository root are green (all three projects),
  and from task 8 on `npm run build` too.
- **KLN 90B tests change only in:** import paths; the setup of `GpsFailures.test.ts`, `ReceiverErrors.test.ts` and
  `Transmitters.test.ts` (task 5); the constructor calls of `GPS` in `test/render/ElevationMask.test.ts:288` and
  `test/render/SatelliteReachability.test.ts:287, 343` (tasks 1 to 4). Any other change of a KLN 90B test or
  expectation: stop and report it.
- **No new random draw and no new `SimVar` read in the KLN 90B's tick.** The receiver's draws keep their order.
- No condition on a unit type in `klncore`. No import from a unit in `klncore`.
- The receiver is exempt from the core's rules "Input ports" and "Engine state" (the maintainer, 2026-12-05).
- A bug found in the KLN 90B or in core code it runs goes to a GitHub issue and is not fixed on the side; a KLN 89
  bug is fixed on the side when cheap, else entered in the roadmap.
- Page numbers in comments: in `klncore` every page number names its guide (`KLN 89 3-64`, `KLN 90B 5-29`); in
  `kln89` a bare number is the KLN 89 guide. Never copy manual text.
- Special glyph characters are `\u` escapes in source and tests; check for non-ASCII after edits with Node, not
  `grep -P`.
- KLN 89 screen rules (`kln89/CLAUDE.md`, "Conventions"): DOM changes only in display ticks, every text element has
  `data-row` and `data-column`, hiding by `d-none`, values with a unit through `props.unitFormat`.
- Reviewers verify new tests by mutation and choose their own mutations.

## Review focus

Conditions the spec implies and no task's main test exercises; each has its test in the task named.

1. **A unit on default settings** (position 0/0, no almanac, first power-on): OTH 1 reads `INIT` with dashed
   values, OTH 2 shows three dashed rows and the id `OTH 2`, nothing throws (tasks 15, 16).
2. **The ephemeris has not loaded when the engine-running start forces the fix:** no exception, and the fix is
   there after the load (task 14).
3. **A satellite leaves the rows while the cursor is on its number on OTH 2,** or its sub-page empties: the cursor
   ends on a field that exists or turns off, the page falls back to a sub-page that has rows (task 16).
4. **Values that do not fit their field on OTH 1:** an altitude below sea level, an altitude of five digits in
   feet, an error of 10 nm or more, and both in metric units stay inside their five cells (task 15).
5. **A power-off during the acquisition and a second power-on:** the search starts again, a deselection is
   forgotten, the clock has run on over the off time (tasks 11, 12, 14).

---

## File structure

```
klncore/
  src/gps/                    Gps.ts GpsSearch.ts GpsSolution.ts GpsMeasurement.ts GpsErrorModel.ts
                              GpsPositionFilter.ts GpsSignal.ts GpsTransmitter.ts AntennaAttitude.ts
                              ReceiverStatus.ts (new in task 7)
  src/gps/failures/           GpsFailures.ts ReceiverErrors.ts Transmitters.ts FakeReceiver.ts RangeErrors.ts
                              FailingMeasurement.ts ReceiverFailureSource.ts (new in task 4)
  ephemeris/                  the RINEX and SINEX sources, README.md, .gitattributes (from kln90b/ephemeris/)
  tools/ephemeris.mts         the generator (from kln90b/tools/ephemeris/)
  testing/sim/FakeXhr.ts      serves a unit's resources and the generated ephemeris
  testing/fixtures/ephemeris-2022/
  testing/gps/                MemoryReceiverFailures.ts receiverBoot.ts helpers.ts predictionStub.ts
                              transmitterGain.ts allocation.ts
  test/unit/gps/              the moved unit tests, and Receiver*.test.ts (new)
kln89/
  src/data/ReceiverClock.ts   replaces BatteryClock.ts
  src/data/SignalDigit.ts
  src/pages/Oth1Page.tsx Oth2Page.tsx Set1Page.tsx Set12Page.tsx
```

---

## Stage 1: the receiver to the core

### Task 0: the spike

**Files:** Create (throwaway, not committed): `klncore/test/unit/spike.test.ts`.

- [ ] **Step 1:** Write a test that installs the core's sim fakes, serves the JSON that
  `kln90b/tools/ephemeris/ephemeris.mts` generates from `kln90b/test/fixtures/ephemeris-2022/` through a minimal fake
  `XMLHttpRequest`, builds the SDK's `GPSSatComputer` (8 channels, sync role `'none'`, a bus that syncs nothing),
  calls `init()`, awaits `awaitInit()`, sets the sim position and time as `kln90b/test/harness` does, and calls
  `onUpdate()` on fake timers until `systemState` is `SolutionAcquired`.
- [ ] **Step 2:** Run `npx vitest run test/unit/spike.test.ts` in `klncore`. Expected: PASS in the Node project.
- [ ] **Step 3:** Delete the file. If it cannot pass in Node, stop and report: the core then needs a second test
  stage, which is the maintainer's decision.

### Task 1: cut, the settings

**Files:** Modify `klncore/src/settings/CoreUserSettings.ts`, `kln90b/src/Gps.ts:454`, `kln90b/src/Sensors.ts`, the
three direct constructions in the tests.

**Interfaces. Produces:** `CoreUserSettingsTypes` gains `lastLatitude: number`, `lastLongitude: number`,
`lastAlmanacDownload: number`, `lastEphemeris: string`, `clockOffset: number`, `fastGpsAcquisition: boolean`, each
with a doc comment naming `GPS`. `GPS` takes `UserSettingManager<CoreUserSettingsTypes>` as its second parameter.

- [ ] **Step 1:** Change the type and the parameter. `Sensors` passes the manager through a variable typed as the
  SDK's `UserSettingManager<KLN90BUserSettingsTypes>` (the widening note of `klncore/CLAUDE.md`).
- [ ] **Step 2:** `npm run typecheck && npm test` in the root. Expected: green, no test expectation changed.
- [ ] **Step 3:** Commit: "The KLN 90B's receiver reads its settings through the core's settings type".

### Task 2: cut, the options

**Files:** Modify `kln90b/src/Gps.ts`, `kln90b/src/Sensors.ts`, the three test constructions.

**Interfaces. Produces,** exported from `Gps.ts`:

```ts
export interface GpsOptions {
    /** The URL of gps_ephemeris.json in the unit's package */
    readonly ephemerisUrl: string;
    /** The URL of the emptied gps_sbas.json in the unit's package */
    readonly sbasUrl: string;
    /** The unit acts as if it had a fix and tracks no satellites (KLN 90B install manual 1-6) */
    readonly takeHomeMode: boolean;
}
```

`GPS`'s third parameter is `options: GpsOptions`. `Sensors` builds it: the two URLs exactly as `Gps.ts:505-506`
builds them today from `basePath`.

- [ ] **Step 1:** Make the change. **Step 2:** root type check and tests green. **Step 3:** Commit: "The KLN 90B's
  receiver takes its options instead of the plane settings".

### Task 3: cut, the listener

**Files:** Modify `kln90b/src/Gps.ts:20, 454, 1197, 1222`, `kln90b/src/Sensors.ts`, the three test constructions.

**Interfaces. Produces,** exported from `Gps.ts`:

```ts
export interface GpsListener {
    /** The satellites moved the unit's clock by more than 10 minutes (KLN 90B B-4) */
    onSystemTimeUpdated(): void;
    /** The first fix after a power-on is more than 2 NM from the stored position (KLN 90B B-3) */
    onPositionDiffers(): void;
}
```

`GPS`'s fourth parameter is `listener: GpsListener`, in place of the message handler. `Sensors` passes an object
whose two methods add the same two `OneTimeMessage`s with the same texts. The calls stand at the same places, so the
message is added before `saveClock` as today.

- [ ] **Step 1:** Make the change. **Step 2:** root type check and tests green (the boot tests of both messages
  hold it). **Step 3:** Commit: "The KLN 90B's receiver reports its two events to a listener".

### Task 4: cut, the failure source

**Files:** Create `kln90b/src/failures/ReceiverFailureSource.ts`. Modify `failures/GpsFailures.ts`,
`ReceiverErrors.ts`, `Transmitters.ts`, `FailureCatalog.ts`, `FailureTrigger.ts`, `Gps.ts:49`,
`test/unit/SatelliteSignals.test.ts:7`.

**Interfaces. Produces:**

```ts
export type ReceiverFailureKey = 'gpsAntenna' | 'gpsReceiver' | 'gpsJamming' | 'gpsSpoofing' | 'faultySatellite'
    | 'rcvrMemory' | 'rcvrHardware' | 'rcvrInit' | 'rcvrEeprom' | 'antennaGain';

/** What the receiver asks of a unit's failure system. The four methods are those of the KLN 90B's Failures */
export interface ReceiverFailureSource {
    isEffective(key: ReceiverFailureKey): boolean;
    /** The stored values of an active failure; an empty object for one that is not active or not readable */
    values(key: ReceiverFailureKey): Record<string, number>;
    /** Stores values of an active failure; does nothing for one that is not active, and publishes nothing */
    setValues(key: ReceiverFailureKey, values: Record<string, number>): void;
    repair(key: ReceiverFailureKey): void;
}

/** The bus event a failure system publishes when a failure starts or ends */
export interface ReceiverFailureChangedEvents { failureChanged: {key: string; active: boolean} }

/** A unit without a failure system: nothing fails, nothing is stored */
export const NO_RECEIVER_FAILURES: ReceiverFailureSource;

export const MAX_TRIGGER_STEP_S: number; // moved from FailureTrigger.ts, value and comment unchanged
```

`FailureKey` of `FailureCatalog.ts` becomes `ReceiverFailureKey | <its other keys>`. The three partners and `GPS`
take `ReceiverFailureSource`; `Failures` is passed as it is. If the event type of `Failures.ts` does not fit
`ReceiverFailureChangedEvents` structurally, keep the partners on a type that both satisfy and say so in the report.

- [ ] **Step 1:** Write `kln90b/test/unit/failures/ReceiverFailureSource.test.ts`: `NO_RECEIVER_FAILURES.isEffective`
  is false for every key, `values` returns `{}`, `setValues` and `repair` return without effect.
- [ ] **Step 2:** Run it, expected FAIL (no such file). **Step 3:** Make the change. **Step 4:** root type check and
  tests green. **Step 5:** Commit: "The KLN 90B's receiver asks a failure source instead of the failure service".

### Task 5: cut, the three failure tests onto a double

**Files:** Create `kln90b/test/harness/MemoryReceiverFailures.ts` and
`kln90b/test/unit/failures/MemoryReceiverFailures.test.ts`. Modify the setup of
`test/unit/failures/GpsFailures.test.ts`, `ReceiverErrors.test.ts`, `Transmitters.test.ts`.

**Interfaces. Produces:**

```ts
/** A failure source for tests: the stored text per key, as the KLN 90B's failure settings hold it */
export class MemoryReceiverFailures implements ReceiverFailureSource {
    constructor(bus: EventBus);
    /** Starts a failure with the given stored values and publishes failureChanged, unsynced */
    fail(key: ReceiverFailureKey, values?: Record<string, number>): void;
    repair(key: ReceiverFailureKey): void;          // publishes failureChanged
    /** The raw stored text, "" for a failure that is not active; for tests that store hand-written text */
    text(key: ReceiverFailureKey): string;
    setText(key: ReceiverFailureKey, text: string): void;
    isEffective(key): boolean; values(key): Record<string, number>; setValues(key, values): void;
}
```

It must behave as `Failures` does for these keys: `values` parses the stored JSON and returns `{}` for `""`, for
text that does not parse and for a non-object; `setValues` does nothing while the failure is not active and
publishes nothing.

- [ ] **Step 1:** Write `MemoryReceiverFailures.test.ts`: for each of the ten keys, the same sequence run against
  the double and against the real `Failures` (built as the three tests build it today) gives the same
  `isEffective`, the same `values` and the same published `failureChanged` events, for: fail with values, setValues
  while active, setValues while inactive, repair, stored text `"{}"`, stored text that is not JSON.
- [ ] **Step 2:** Run it, expected FAIL. **Step 3:** Write the double. **Step 4:** PASS.
- [ ] **Step 5:** Replace the setup of the three tests by the double. **No `expect` line changes.** Where a test
  reads or writes a failure setting directly, it uses `text`/`setText`.
- [ ] **Step 6:** The three tests and the whole suite are green. Check the edit by mutation yourself before the
  commit: break `ReceiverErrors.latchPowerOn`, `GpsFailures`'s faulty satellite ramp and `Transmitters`' site
  persistence one at a time, see each test file fail, restore, `git diff` clean.
- [ ] **Step 7:** Commit: "The tests of the receiver's failure partners run on a test double of the failure source".

### Task 6: cut, the entry points

**Files:** Modify `kln90b/src/Gps.ts`, `pages/left/Set2Page.tsx:131-132, 149-150`,
`pages/right/SelfTestRightPage.tsx:129-130, 141-142`, `pages/left/Set1Page.tsx:154-167`.

**Interfaces. Produces** on `GPS`:

```ts
/** The pilot set the date or the time: the clock takes it and a search without a fix starts again from it */
public setClock(utc: TimeStamp): void;          // this.timeZulu = utc; this.reinitializeSearch();
/** The pilot gave the position: the same lines as Set1Page.confirmPosition has today, in their order */
public initializePosition(lat: number, lon: number): void;
```

`initializePosition` is `coords.set`, then `syncLastKnownPosition(coords)` unless
`failures.receiverErrors.hostBlocked`, then `reinitializeSearch()`: read `Set1Page.tsx:154-167` and keep exactly
what it does. What `Set1Page` does besides (its memory of the take-home fields, the cursor) stays in the page.

- [ ] **Step 1:** Make the change; the pages call the two methods. **Step 2:** root green (the page tests hold it).
- [ ] **Step 3:** Commit: "The KLN 90B's pages set the clock and the position through two methods of the receiver".

### Task 7: cut, the receiver's status for the pages

**Files:** Create `kln90b/src/ReceiverStatus.ts`. Modify `kln90b/src/pages/left/Sta1Page.tsx:126-226`.

**Interfaces. Produces:**

```ts
export enum ReceiverState { Failed, Degraded, NavData, NavAltitude, Nav, Transition, Acquisition, Init }

/** The state of the receiver as STA 1 (KLN 90B 5-29) and OTH 1 (KLN 89 3-62) name it */
export function receiverState(gps: GPS, halNm: number): ReceiverState;

export interface SatelliteRow {
    prn: number;
    /** The SDK's state of the satellite, or what Sta1Page's row holds for a fake satellite today */
    state: GPSSatelliteState;
    /** The receiver's SNR of the satellite */
    snr: number;
    /** Null while the receiver does not know it: no fix and no current orbit data, or below the horizon */
    elevationDeg: number | null;
    /** True north. Null with the elevation */
    azimuthDeg: number | null;
    /** The receiver has had the satellite in an acquired state since the power-on */
    trackedSincePowerOn: boolean;
}

/** The satellites the receiver knows of: the predicted ones during an acquisition without a fix, else its channels */
export function receiverRows(gps: GPS): readonly SatelliteRow[];
```

Move `stateText`'s decision (with "searches a lost satellite") and `getRows` with `hasOrbitData` and `toElevation`
into the two functions, line for line; `Sta1Page` maps the enum to its texts and keeps the sort, the cap of eight,
the paging and `drawSat`. `halNm` is `halForMode(navmode)` at the call. The row keeps every field `Sta1Page` reads
today under its present name if it differs from the sketch above; the three new fields (`azimuthDeg`,
`trackedSincePowerOn`, and in task 12 `deselected`) are additions. `trackedSincePowerOn` needs a set of PRNs in
`GPS` filled in the tick from the acquired states and cleared in `powerChanged`; it draws nothing.

- [ ] **Step 1:** Write `kln90b/test/render/ReceiverStatus.test.ts` on a booted unit: after a warm start,
  `receiverRows` has an `azimuthDeg` between 0 and 360 for every row with an elevation; `trackedSincePowerOn` is
  false for every row before the first satellite is acquired and true for the rows in use after the fix; a power
  cycle makes it false again.
- [ ] **Step 2:** FAIL. **Step 3:** Make the change. **Step 4:** the new test and `Sta1Page.test.ts`,
  `Sta1Spoofing.test.ts`, `NoiseRiseSta1.test.ts` green, unchanged. **Step 5:** Commit: "The receiver's state and
  rows of STA 1 as functions beside the receiver".

### Task 8: move, the ephemeris tooling and the harness

**Files:**
- `kln90b/tools/ephemeris/ephemeris.mts` → `klncore/tools/ephemeris.mts`; `kln90b/tools/ephemeris/layout.mts` stays
  or goes with it, as its one function allows.
- `kln90b/ephemeris/` → `klncore/ephemeris/` (with README and `.gitattributes`).
- `kln90b/test/fixtures/ephemeris-2022/` → `klncore/testing/fixtures/ephemeris-2022/`.
- `kln90b/test/harness/sim/FakeXhr.ts` → `klncore/testing/sim/FakeXhr.ts`.
- `kln90b/test/harness/predictionStub.ts`, `transmitterGain.ts`, `allocation.ts`, `MemoryReceiverFailures.ts` →
  `klncore/testing/gps/`.
- `kln90b/test/unit/tools/ephemeris.test.ts`, `test/unit/ShippedEphemeris.test.ts`, `test/unit/GpsSignalBlocks.test.ts`
  → `klncore/test/unit/` (the last may have to wait for task 9 if it imports `GpsSignal`).
- Modify `kln90b/rollup.config.mjs`, `kln90b/test/harness/sim/install.ts`, every import of the moved files.

**Interfaces. Produces:**

```ts
// klncore/tools/ephemeris.mts
export const EPHEMERIS_SOURCE_DIR: string;       // absolute, klncore/ephemeris, from import.meta.url
export function generateEphemerisJson(sourceDir: string): string;      // unchanged
export function checkEphemerisSources(sourceDir: string): string[];    // unchanged
/** Writes the generated file into a package: <outputPath>/<assetsDir>/gps_ephemeris.json */
export function writePackagedEphemeris(outputPath: string, assetsDir: string, json: string): void;

// klncore/testing/sim/FakeXhr.ts
export const TEST_EPHEMERIS_DIR: string;         // absolute, klncore/testing/fixtures/ephemeris-2022
/** @param resourcesDir the unit's resources folder, which the fake serves coui:// URLs from */
export function installFakeXhr(options: {resourcesDir: string; ephemeris?: 'frozen' | 'shipped'}): void;
```

Keep the present exported names where they exist and only add the parameters; the signatures above say what must
be parameters. The KLN 90B passes its own `resources` folder and its assets path.

- [ ] **Step 1:** Before the move, build the KLN 90B (`npm run build -w kln90b`) and copy
  `build/falcon71-kln90b/**/gps_ephemeris.json` and `layout.json` to the scratchpad.
- [ ] **Step 2:** Move with `git mv`, fix paths and imports. **Step 3:** root type check, tests and build green.
- [ ] **Step 4:** Build again and compare the two files with the copies: identical bytes.
- [ ] **Step 5:** `git diff -M --name-status HEAD` shows every moved file as a rename. Commit: "The ephemeris
  tooling, its sources and the receiver's test support move to the core".

### Task 9: move, the receiver

**Files:** every file of "File structure" under `klncore/src/gps/` and `klncore/src/gps/failures/` from
`kln90b/src/` and `kln90b/src/failures/`; their pure tests, those that boot no unit (design 5.3: `GpsSignal`, `SatelliteSignals`, `GpsPositionFilter`, `GpsErrorModel`, `GpsSolution`,
`GpsTransmitter`, `GpsMeasurement`, `GpsSearch`, and `failures/` `FakeReceiver`, `RangeErrors`, `FailingMeasurement`,
`GpsFailures`, `ReceiverErrors`, `Transmitters`, `ReceiverFailureSource`, `MemoryReceiverFailures`) to
`klncore/test/unit/gps/`; the helpers of `kln90b/test/harness/gps.ts` that take a `GPS` and no booted unit
(`inhibitAllBut`, `liftInhibits`, `holdInhibits`, `secondsToFix`, `forceNoiseRise`) to
`klncore/testing/gps/helpers.ts`. `ReceiverStatus.test.ts` and `MemoryReceiverFailures.test.ts` boot or build KLN
90B classes and stay in `kln90b`.

One commit per layer that is green on its own, in the order of the imports, `Gps.ts` last; one commit for all is
allowed where the layers import each other (`Gps.ts`, `GpsSearch.ts`, `FakeReceiver.ts`). `KLNGPSSatComputer` may
get a file of its own in a cut commit before, if that separates the layers.

- [ ] **Step 1:** Per layer: `git mv`, fix import paths (`@klncore/gps/…` in the units, relative in the core), no
  other edit. A moved test that needed `kln90b/test/harness/sim/install` uses the core's `coreSimEnv()`.
- [ ] **Step 2:** After each layer: root type check, tests, build green; `npm test -w klncore` alone green.
- [ ] **Step 3:** `git diff -M --name-status <before>..HEAD` shows every moved file as `R`. If a file shows as
  delete and add, the commit changed too much: reduce it.
- [ ] **Step 4:** Commit per layer, for example "The receiver's signal model and position filter move to the core".

### Task 10: the amended rules

**Files:** Modify `klncore/CLAUDE.md` ("Input ports", "Engine state", "What is in `src/` now", `testing/`,
`tools/`).

- [ ] **Step 1:** Add to "Input ports": the GPS receiver (`src/gps/`) is exempt; it reads the sim's time, position,
  velocity, altitude and attitude directly, as the truth its simulated measurement starts from, not as an input of
  the unit's connector. Add to "Engine state": the receiver is exempt; it keeps and resets the state of the
  receiver module itself, on the power event. Both name the maintainer's decision of 2026-12-05. List the new
  folders. **Step 2:** Commit with the documents of stage 1.

### Task 11: the core's receiver boot and tests

**Files:** Create `klncore/testing/gps/receiverBoot.ts`, `klncore/test/unit/gps/Receiver.test.ts`.

**Interfaces. Produces:**

```ts
export interface ReceiverBootOptions {
    /** Stored position; with `almanac` true a warm start. Default: none (0/0) */
    position?: {lat: number; lon: number};
    /** The sim's position; default: the stored one */
    truePosition?: {lat: number; lon: number};
    /** A current almanac is stored. Default true */
    almanac?: boolean;
    fastGpsAcquisition?: boolean;
    takeHomeMode?: boolean;
    failures?: ReceiverFailureSource;             // default NO_RECEIVER_FAILURES
    indicatedAltitude?: () => number | null;      // default () => null
    seed?: number;
}
export interface BootedReceiver {
    readonly gps: GPS;
    readonly bus: EventBus;
    readonly settings: UserSettingManager<CoreUserSettingsTypes>;
    /** The calls of the listener, in order */
    readonly events: ('timeUpdated' | 'positionDiffers')[];
    powerOn(): void;                              // publishes the power event as PowerSupply does
    powerOff(): void;
    /** Advances the sim's time by a second and ticks the receiver, n times */
    tick(seconds?: number): void;
    moveTo(lat: number, lon: number): void;
}
export async function bootReceiver(options?: ReceiverBootOptions): Promise<BootedReceiver>;
```

The measurement is `ExactMeasurement`, the antenna level, the signal random seeded, as the KLN 90B's fake platform
has them. `bootReceiver` resolves when the ephemeris is loaded.

- [ ] **Step 1:** Write the tests, each on its own boot:
  - *a warm start gets a fix:* stored and true position N52 E13, almanac; `powerOn`, tick until `gps.isValid()`;
    it takes more than 10 s and less than 300 s, `receiverState` passes `Acquisition` and `Transition` on the way and
    ends in one of the three navigation states, and `gps.coords` is within 0.01 NM of the truth.
  - *fast acquisition is a hot start:* the same with `fastGpsAcquisition`, stored position 0/0: a fix in less than
    30 s, and `events` is empty.
  - *the forced acquisition:* `powerOn`, `gps.gpsSatComputer.acquireAndUseSatellites()`: `isValid()` is true
    before any tick and `isTransition()` false.
  - *the first fix far from the stored position:* stored 100 NM away with an almanac: `events` has
    `'positionDiffers'` once.
  - *the clock:* `setClock` to a time 2 hours off, no fix: `gps.timeZulu` is that time, and `clockOffset` in the
    settings is about 7,200,000; after the fix `events` has `'timeUpdated'` and the clock is the sim's time.
  - *the clock over a power cycle:* `powerOff`, the sim's time advances 600 s without ticks, `powerOn`: the clock
    is 600 s later (within 1 s).
  - *a power-off during the acquisition:* `powerOn`, 20 ticks, `powerOff`, `powerOn`: no fix, state `Acquisition`
    or `Init`, and a fix follows.
  - *`initializePosition`:* without a fix `gps.coords` is the given position and `lastLatitude`/`lastLongitude`
    are saved at the next `savePosition`; with a fix the next tick puts the measured position back.
  - *nothing fails:* with `NO_RECEIVER_FAILURES`, 600 ticks with a fix: `gps.failures.receiverFailed` false, no
    fake satellite in `receiverRows`, `rangeErrorDetected(2)` false.
- [ ] **Step 2:** FAIL (no boot). **Step 3:** Write `receiverBoot.ts`. **Step 4:** PASS, and the root suite green.
- [ ] **Step 5:** Commit: "The core's receiver boot and its tests of the receiver".

**End of stage 1.** Report to the maintainer: the commits, the KLN 90B test changes beyond import paths, anything
found. If stage 1 took far more than expected, propose the split into 3a and 3b here.

---

## Stage 2: the KLN 89B

### Task 12: the pilot's deselection (core)

**Files:** Modify `klncore/src/gps/Gps.ts`, `klncore/src/gps/ReceiverStatus.ts`. Test:
`klncore/test/unit/gps/Deselection.test.ts`.

**Interfaces. Produces** on `GPS`: `deselect(prn: number): void`, `reselect(prn: number): void`,
`isDeselected(prn: number): boolean`; on `SatelliteRow`: `deselected: boolean`.

A deselected satellite is skipped in `updateSolution` beside the lost ones (the same `continue`); no SDK inhibit,
no change of its channel. `powerChanged` clears the set at a power-on and a power-off. Typed storage, no allocation
in the tick. The comment cites KLN 89 3-64.

- [ ] **Step 1:** Tests on `bootReceiver` with a fix: deselecting a satellite in use lowers
  `gps.solution.satellites` by one at the next tick while its row stays with `deselected` true and its SNR and
  elevation unchanged; reselecting brings it back; deselecting down to three satellites without an altitude loses
  the fix; a power cycle forgets the deselection; deselecting a PRN that is in no channel throws nothing.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS; the KLN 90B's suite unchanged and green.
- [ ] **Step 5:** Commit: "The receiver takes the pilot's deselection of a satellite".

### Task 13: the GPS altitude (core)

**Files:** Modify `klncore/src/gps/GpsSolution.ts`, `GpsErrorModel.ts`, `GpsMeasurement.ts`, `Gps.ts`. Test:
`klncore/test/unit/gps/GpsAltitude.test.ts`.

**Interfaces. Produces:** `GpsOptions.gpsAltitude?: boolean` (default false); `GpsMeasurement.altitudeFt: number`;
`GPS.gpsAltitudeFt: number` (the last value, held without a fix as the position is; pages ask `isValid()`).

With the option off nothing new is computed or read. With it on: `computeGeometry` writes one vertical coefficient
per row beside the north and east ones (the same matrix, the up row); the error model sums its present row errors
through them into a vertical error in meters, with no new draw; `SimulatedMeasurement` adds it to `PLANE ALTITUDE`,
which it reads once per update (it reads it already with an altitude input: one read in all).
`ExactMeasurement` gives `PLANE ALTITUDE`. The comment cites KLN 89 3-63.

- [ ] **Step 1:** Tests: with the exact measurement `gpsAltitudeFt` equals the sim's altitude; with the simulated
  one and eight satellites over 600 seeded ticks the error has a standard deviation between 3 m and 30 m and is not
  constant; with the option off the sequence of `Math.random` calls of a seeded run is the same as before the task
  (count the calls through a wrapper) and `PLANE ALTITUDE` is not read without an altitude input.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS; the KLN 90B's suite unchanged and green.
- [ ] **Step 5:** Commit: "The receiver's measurement gives a GPS altitude".

### Task 14: the KLN 89B runs the receiver

**Files:**
- Modify `kln89/src/settings/KLN89BUserSettings.ts`, `KLN89BPlatform.ts`, `KLN89BCore.ts`, `InputsTick.ts`,
  `BorrowedIdentity.ts`, `pages/Page.tsx`, `pages/startup/InitializationPage.tsx`, `pages/Set2Page.tsx`,
  `rollup.config.mjs`, `test/harness/boot.ts`, `test/setup.ts`.
- Create `kln89/src/data/ReceiverClock.ts`, `kln89/resources/…/Assets/gps_sbas.json` (the KLN 90B's emptied file).
- Delete `kln89/src/data/BatteryClock.ts`, `kln89/test/unit/data/Clock.test.ts`,
  `kln89/resources/…/Assets/gps_ephemeris.json`.
- Tests: `kln89/test/render/Receiver.test.ts`, `kln89/test/unit/data/ReceiverClock.test.ts`, additions to
  `Storage.test.ts`, `Set2Page.test.ts`, `InitializationPage.test.ts`, `KLN89BUserSettings.test.ts`, and a unit test
  that `BorrowedIdentity.INSTRUMENT_PATH` equals the path of `tools/packageFiles.mts`.

**Interfaces. Produces:**

```ts
// PageProps
readonly gps: GPS;
// KLN89BPlatform, as the KLN 90B's
createGpsMeasurement(): GpsMeasurement;      // sim: SimulatedMeasurement
createAntennaAttitude(): AntennaAttitudeSource;
createSignalRandom(): () => number;
// BorrowedIdentity.ts
export const INSTRUMENT_PATH: string;        // the folder of the instrument in the package, for the coui:// URLs
// data/ReceiverClock.ts
export class ReceiverClock implements Clock { constructor(gps: GPS); now(): TimeStamp; set(utc: TimeStamp): void; }
// InputsTick
constructor(indicator: IndicatorInputs, gps: GPS, airdata: Airdata);   // tick: indicator, heading, gps, airdata
onTicksStopped(): void;                                                // passes on to gps
// test/harness/boot.ts: options as the KLN 90B's boot has them
simulatedGps?: boolean; position?: {lat: number; lon: number}; almanac?: boolean; fastGps?: boolean;
```

- Settings: add `lastAlmanacDownload` (0), `lastEphemeris` (""), `fastGpsAcquisition` (false); the comment of
  `clockOffset` names the receiver.
- `KLN89BCore` builds `GPS` with `{ephemerisUrl, sbasUrl, takeHomeMode: false, gpsAltitude: true}`,
  `NO_RECEIVER_FAILURES`, a listener of two empty methods whose comment says that the KLN 89 has neither message
  (appendix B), and `() => airdata.getIndicatedAlt()` guarded as the KLN 90B's `SensorsIn` guards it (null without a
  pressure altitude). A power event subscriber built after the `GPS` calls `gps.reset()`, as `Sensors` does.
- With `ENG COMBUSTION:1`: after `powerSupply.forceReadyToUse()` returns, `gps.gpsSatComputer.acquireAndUseSatellites()`.
- `poweredUnit()` of the harness boots with the engine running at a seeded position and so has a fix;
  `startedUnit()` has a stored position and almanac and no fix yet.
- The build: `kln89/rollup.config.mjs` calls `generateEphemerisJson(EPHEMERIS_SOURCE_DIR)` and
  `writePackagedEphemeris` with its assets folder and prints `checkEphemerisSources`, as the KLN 90B's does.
- The Initialization page: an accepted latitude or longitude calls `props.gps.initializePosition` with the pair
  shown; the page shows `props.gps.coords`.
- The lock: on SET 2 and the Initialization page the date and the time editors are read-only while
  `props.gps.isValid()`, set in the display tick, but not for a field the cursor is on (design section 8).

- [ ] **Step 1:** Write the tests:
  - `Receiver.test.ts`: `poweredUnit()` has `props.gps.isValid()` true before any tick; **review focus 2:** a boot
    with the engine running whose ephemeris answers late throws nothing and has the fix after the answer;
    `startedUnit()` reaches a fix within 300 s of ticks while the start-up pages are still shown (the calculation
    ticks run there); a power-off, 600 s, a power-on: `props.clock.now()` is 600 s later; **review focus 5:** a
    power-off during the acquisition and a power-on gives a fix again.
  - `ReceiverClock.test.ts`: `now()` is `gps.timeZulu`; `set()` calls `setClock` once with the value.
  - `Set2Page.test.ts`: with a fix the cursor's first field is the zone and CRSR never lands on the date or the
    time; without a fix it lands on the date as before; with the cursor on the date when the fix comes, the entry
    can still be finished.
  - `InitializationPage.test.ts`: the same lock; an entered latitude reaches `gps.coords`.
  - `Storage.test.ts`: the three new keys are written under `KLN89B.` and no KLN 90B key is read or written.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Existing tests that read the time may need the seeded clock of the
  receiver (its small random offset at construction, its step per calculation tick): fix their setup, not their
  meaning, and list each in the report.
- [ ] **Step 4:** PASS; root type check, tests and build green; the built KLN 89 package holds a
  `gps_ephemeris.json` of more than 1 kB and a `gps_sbas.json`, and both are in its `layout.json`.
- [ ] **Step 5:** Commit: "The KLN 89B runs the core's receiver and takes its clock from it".

### Task 15: OTH 1

**Files:** Create `kln89/src/pages/Oth1Page.tsx`. Modify `kln89/src/pages/PageTrees.ts`, `data/UnitFormat.ts` if a
format is missing. Test: `kln89/test/render/Oth1Page.test.ts`.

The page area, rows 1 to 4, columns 1 to 16 (design section 8):

```
State     NAV D        State      INIT
GPS Alt  1450ft        GPS Alt -----ft
Estimated Posn         Estimated Posn
 Error  0.02nm          Error -----nm
```

- State: `receiverState(props.gps, 2)` (2 NM, the en route limit) mapped to `FAILR`, `DEGRD`, `NAV D`, `NAV A`,
  `NAV`, `TRAN`, `ACQ`, `INIT`, right-aligned in columns 11 to 15.
- GPS Alt: `props.gps.gpsAltitudeFt` through `unitFormat` in columns 9 to 13 right-aligned, the unit from column
  14 (`ft` or `m`); `-----` without a fix. A value that needs more than five cells shows its five rightmost
  characters' worth clamped to `99999` or `-9999` (a call of this plan).
- Error: `props.gps.solution.epeNm` in the distance unit of SET 8, two decimals, columns 8 to 12 right-aligned,
  then `nm` or `km`; `-----` without a fix; clamped to `99.99`.
- Redrawn in the display tick; no fields.

- [ ] **Step 1:** Tests reading the screen by position: the valid form with the exact cells of the sketch for an
  altitude of 1450 ft and an error of 0.02 nm (set through the harness); the form without a fix; each state text in
  its cells; SET 8 in meters and kilometers; **review focus 1:** a unit on default settings reads `INIT` and
  dashes; **review focus 4:** -150 ft, 12500 ft, 123456 ft, an error of 12.3 nm and of 250 nm stay in their cells.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit: "The KLN 89B's OTH 1".

### Task 16: OTH 2

**Files:** Create `kln89/src/pages/Oth2Page.tsx`, `kln89/src/data/SignalDigit.ts`. Modify `PageTrees.ts`,
`PageTreeController.ts` and `MainPage.tsx` as far as a changing number of sub-pages needs. Tests:
`kln89/test/render/Oth2Page.test.ts`, `kln89/test/unit/data/SignalDigit.test.ts`.

**Interfaces. Produces:** `signalDigit(snr: number): number`: `0` to `9`, `4` at an SNR of 30; start from
`clamp(floor((snr - 30) / 3) + 4, 0, 9)`, check it against the SNRs the signal model gives the satellites of a
clear sky on a booted unit (most must read 7 to 9, KLN 89 install manual table 2-2), change the step if they do
not, and report the values.

Layout, per row (design section 8): SV number two digits with a leading zero in columns 1 and 2; `*` in 3 when the
satellite is not tracked; health in 5 and 6 (`Gd`, or `Ds` when `deselected`; `--` when not `trackedSincePowerOn`);
the signal digit in 9 (`-` when not `trackedSincePowerOn`); elevation in 11 and 12, blank-padded, `--` when null;
azimuth in 14 to 16 right-aligned, `---` when null. Header `SV Hlt Sg El  Az` on row 1. An empty row of the first
sub-page is `  * --  - -- ---`; an empty row of a later sub-page is blank.

Rows: `receiverRows(props.gps)` sorted by PRN, at most eight; sub-pages of three; the id `OTH+2` only with more than
one sub-page; when the rows shrink below the sub-page shown, the page shows the last sub-page that has rows. While
the cursor is on, the page keeps showing its sub-page and its rows keep their order.

Deselection: with the cursor on, the SV number of every row with a satellite on the sub-page shown is a field with
the look of a data field; the outer knob moves between them; an inner knob step in either direction calls
`deselect` or `reselect`. No ENT prompt.

- [ ] **Step 1:** Tests: seven satellites give three sub-pages with the id `OTH+2`, the rows in SV order with the
  exact cells, the last sub-page with two blank rows; three satellites give one sub-page and `OTH 2`; **review
  focus 1:** no satellite gives three dashed rows; a predicted satellite during the acquisition reads
  `nn* --  - el  az`; a lost one after tracking keeps `Gd` and its digit with the `*`; the cursor on the second SV
  number and one inner step gives `Ds` in that row and one satellite less in `gps.solution`, a second step brings
  it back; the inner knob with the cursor off still turns the sub-pages; **review focus 3:** with the cursor on
  the third row, that satellite leaves the rows: no exception, the cursor is on an existing field or off, and when
  the sub-page empties the page shows the one before. `SignalDigit.test.ts` pins 30 → 4, the bounds, and the
  clear-sky values found.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit: "The KLN 89B's OTH 2 with the
  pilot's deselection".

### Task 17: SET 1

**Files:** Create `kln89/src/pages/Set1Page.tsx`. Modify `PageTrees.ts`. Test: `kln89/test/render/Set1Page.test.ts`.

```
INIT POS:
   N 51°12.00'
   W115°51.11'
           Ok?
```

- Row 1 `INIT POS:` in columns 1 to 9; the ident cells 10 to 14 blank and no field (session 4; the comment says so).
- Rows 2 and 3: the `LatitudeEditor` and `LongitudeEditor` of session 2 at the columns of the sketch, showing
  `props.gps.coords` until one is entered, then the entered pair.
- Row 4: the `Button` `Ok?` in columns 12 to 14, hidden while the cursor is off. ENT on it calls
  `props.gps.initializePosition(lat, lon)` with the pair shown and turns the cursor off (3-20).
- With the cursor turned on, it lands on the latitude.

- [ ] **Step 1:** Tests: the cells with the cursor off (no `Ok?`); CRSR shows `Ok?` and the cursor on the
  latitude; an entered latitude and longitude, the outer knob to `Ok?`, ENT: `gps.coords` is the pair, the cursor
  is off, `Ok?` hidden; without a fix the search restarts (the receiver's state is `Acquisition` or `Init` and a
  fix follows at the entered position's sky); with a fix the next calculation tick shows the measured position
  again; longitude degrees below 100 are blank-padded.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit: "The KLN 89B's SET 1".

### Task 18: SET 12, the fictitious settings

**Files:** Create `kln89/src/pages/Set12Page.tsx`. Modify `PageTrees.ts` (the twelfth slot of SET) and whatever
pins the number of SET pages. Test: `kln89/test/render/Set12Page.test.ts`.

```
SIM SETTINGS
GPS Acq: Real
```

`GPS Acq:` in columns 1 to 8, a select in columns 10 to 13 with `Real` and `Fast` (a `CyclicField` or a select of
session 2, whichever the page model gives the inner knob to; the look of a data field), saved in
`fastGpsAcquisition`. A change to `Fast` calls `props.gps.startFast()`. The header comment says that the real unit
has no such page and that the KLN 90B has it as SET 10.

- [ ] **Step 1:** Tests: the inner knob from SET 11 reaches `SET 12` and wraps to SET 1; the cells; switching to
  `Fast` without a fix gives a fix in less than 30 s of ticks; the setting survives a power cycle and a unit that
  powers on with it has its fix in less than 30 s; switching back to `Real` only saves.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit: "The KLN 89B's page of
  fictitious settings with fast GPS acquisition".

### Task 19: the documents

**Files:** `kln89/docs/roadmap.md`, `kln89/CLAUDE.md`, `kln89/docs/architecture.md`, `kln89/README.md` if it names
pages, `klncore/CLAUDE.md`, `kln90b/CLAUDE.md`, `kln90b/docs/architecture.md`, `kln90b/ephemeris` mentions
(`klncore/ephemeris/README.md` after the move), `kln90b/test/README.md`, the root `CLAUDE.md` (the table row of
`kln89`).

- [ ] **Step 1:** Roadmap: block 3 done with the date, the branch, the links and "against the plan"; the table;
  "Left for later" (remove the two entries of session 3; add what was left: the ident of SET 1 to session 4, the
  health codes `Wk`/`Bd`/`Fd` and `FAILR` to the failure system, RAIM's alert limit by the flight phase for `DEGRD`
  to session 19, the hot swap's `onTicksStopped` check to session 9, and what the session found); "Where each page
  is built" with SET 12; the rule exemptions under "What holds in every session"; the correction that `clockOffset`
  stays; "Changes to this roadmap".
- [ ] **Step 2:** The other documents: new paths of the receiver and the ephemeris, the KLN 89's boot, tick, clock
  and pages, the borrowed section (the ephemeris file is generated now and stays after the identity change), the
  harness (`poweredUnit()` has a fix).
- [ ] **Step 3:** No counts of things that grow; American spelling. Commit: "The documents of the KLN 89B's
  session 3".

### Task 20: the final review and the close

- [ ] **Step 1:** A fresh reviewer reviews the whole branch against the design, runs its own mutations on the new
  tests of tasks 5, 7, 11 to 18, and checks the review focus list. Fixes go in.
- [ ] **Step 2:** Root `npm run typecheck`, `npm test`, `npm run build` green on the tip.
- [ ] **Step 3:** With the maintainer's approval: rewrite the branch as the roadmap's "The commits of a session"
  says (every cut and move stays its own commit; the tree of the new tip equals the old one), merge into `kln89`
  with a merge commit, delete the branch.
