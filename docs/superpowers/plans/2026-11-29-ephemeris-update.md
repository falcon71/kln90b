# Ephemeris Update (#550) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the 2026-11-29 ephemeris, fly every behavior test on frozen 2022 data, and catch unusual data in every
future update.

**Architecture:** The 2022 sources move into a test fixture that `FakeXhr` serves by default; a boot option serves the
shipped data instead. `tools/ephemeris/ephemeris.mts` gains a pure check over the RINEX text that returns warning
lines; the build prints them and a unit test fails on any.

**Tech Stack:** TypeScript, Node type stripping (`.mts`, erasable syntax only), Vitest (unit, render), rollup.

**Spec:** `docs/superpowers/specs/2026-11-29-ephemeris-update-design.md`

## Global Constraints

- Branch `ephemeris-update-550`. **One commit for the whole issue**, `fixes #550 …`, made in Task 3 with the spec and this
  plan in it; Tasks 1 and 2 do not commit. Never `git push`.
- `tools/ephemeris/*.mts`: erasable syntax only, no project imports (loaded by `rollup.config.mjs` through Node type
  stripping). `target: es2017` does not apply there, but does to `kln90b/`, which this plan does not touch.
- `ephemeris/brdc3330.26n` and `ephemeris/igs_satellite_metadata.snx` (release 2446) are the maintainer's files: never
  edit them. The fixture's files are byte-for-byte copies; `.gitattributes` turns line-ending conversion off for them.
- American English; no counts in prose for things that grow; never copy manual text.
- Check thresholds (spec): health ≠ 0; a PRN of 1–32 without a record; eccentricity > 0.03; inclination outside
  55 ± 4°; |√A − 5153.7| > 5 m½; URA ≥ 8 m. Every record of the day is checked, not only the first.

## Review Focus

1. A test that boots with the shipped data leaks it into the next test of the same file → the teardown restores the
   2022 default (Task 1, harness test).
2. A satellite that turns unhealthy later in the day, after a healthy first record → warns (Task 2, test).
3. Two RINEX files in `ephemeris/` during a swap → the check throws "exactly one" like the generator, never checks the
   wrong file silently (Task 2, test).
4. Values exactly at a threshold → the boundary side stated in Global Constraints (Task 2, tests on both sides).
5. The build on data with warnings → a banner the maintainer cannot miss; not testable through rollup, so verified by
   hand in Task 2 Step 7.

---

### Task 1: Frozen 2022 fixture and the harness switch

**Files:**
- Move: `ephemeris/brdc1820.22n` → `test/fixtures/ephemeris-2022/brdc1820.22n` (`git mv`)
- Create: `test/fixtures/ephemeris-2022/igs_satellite_metadata.snx` (release 2441, from `HEAD`)
- Create: `test/fixtures/ephemeris-2022/.gitattributes` (same two lines as `ephemeris/.gitattributes`)
- Create: `test/fixtures/ephemeris-2022/README.md`
- Modify: `test/harness/sim/FakeXhr.ts`, `test/harness/boot.ts` (BootOptions, prepareBoot, teardown)
- Modify: `test/unit/tools/ephemeris.test.ts` (read the fixture)
- Test: `test/render/harness/ephemerisSource.test.ts`

**Interfaces:**
- Produces (`test/harness/sim/FakeXhr.ts`):
  - `export const TEST_EPHEMERIS_DIR = 'test/fixtures/ephemeris-2022'` (relative to the repo root, as
    `EPHEMERIS_SOURCE_DIR` is)
  - `export type EphemerisSource = 'test' | 'shipped'`
  - `FakeXhr.ephemerisSource: EphemerisSource`, default `'test'`; the JSON is generated once per process per source.
- Produces (`test/harness/boot.ts`): `BootOptions.ephemeris?: EphemerisSource`, default `'test'`, documented as "the
  frozen 2022 data of the fixture; `'shipped'` serves `ephemeris/`". `prepareBoot` sets `env.xhr.ephemerisSource`;
  `teardown` sets it back to `'test'` in its own `runAll` step.

- [ ] **Step 1: Create the fixture**

```bash
mkdir -p test/fixtures/ephemeris-2022
git mv ephemeris/brdc1820.22n test/fixtures/ephemeris-2022/brdc1820.22n
cp ephemeris/.gitattributes test/fixtures/ephemeris-2022/.gitattributes
git show HEAD:ephemeris/igs_satellite_metadata.snx > test/fixtures/ephemeris-2022/igs_satellite_metadata.snx
```

Verify: `git hash-object test/fixtures/ephemeris-2022/igs_satellite_metadata.snx` equals
`git rev-parse HEAD:ephemeris/igs_satellite_metadata.snx`, and `grep "release 2441"` finds it.

README content (own words): these are the ephemeris sources the tests fly on; they are the shipped sources of 2022
(RINEX `brdc1820.22n` of 2022-07-01 from CDDIS, IGS satellite metadata release 2441 by DLR under the IGS terms of use,
same acknowledgments as `ephemeris/README.md`); behavior tests were built around this sky, so these files never change;
an update of the shipped data goes to `ephemeris/` only. PRN 28 is unhealthy in this file; the SDK ignores health, so
the tests fly it as a healthy satellite.

- [ ] **Step 2: Write the failing harness test** `test/render/harness/ephemerisSource.test.ts`

Helper in the test: the epoch year the unit loaded, read as `GpsSignal.ts` reads the block:
`(unit.props.sensors.in.gps.gpsSatComputer.getSatellites()[0] as any).data.ephemeris.epoch.year`. The expected
shipped year is derived from the file name, not written as a literal: the single `*.??n` in `ephemeris/`, characters
`YY` of `brdcDDD0.YYn` as a number.

```ts
it('a boot serves the frozen 2022 ephemeris by default', async () => {
    const unit = await bootUnit();
    await vi.advanceTimersByTimeAsync(1000);
    expect(loadedEpochYear(unit)).toBe(22);
});
it('ephemeris: shipped serves the data of ephemeris/', async () => {
    const unit = await bootUnit({ephemeris: 'shipped'});
    await vi.advanceTimersByTimeAsync(1000);
    expect(loadedEpochYear(unit)).toBe(shippedYear());
    expect(shippedYear()).not.toBe(22); // Precondition: the two sources differ
});
it('the next test is back on the 2022 data', async () => {
    const unit = await bootUnit();
    await vi.advanceTimersByTimeAsync(1000);
    expect(loadedEpochYear(unit)).toBe(22);
});
```

(The third test relies on file order after the second; Vitest runs a file's tests in order.)

- [ ] **Step 3: Run it to verify it fails**

Run: `npx vitest run test/render/harness/ephemerisSource.test.ts`
Expected: FAIL (the default boot serves `ephemeris/`, year 26; `ephemeris` is no BootOptions key → tsc error is fine,
the run fails on the year).

- [ ] **Step 4: Implement** `TEST_EPHEMERIS_DIR`, `EphemerisSource`, `FakeXhr.ephemerisSource`, the boot option and the
  teardown reset as in Interfaces. Update the `FakeXhr` doc comment: tests fly the fixture by default.

- [ ] **Step 5: Point the generator tests at the fixture.** In `test/unit/tools/ephemeris.test.ts`, `SOURCES` becomes
  the fixture folder (import `TEST_EPHEMERIS_DIR` from the harness); rename the describe `buildEphemeris on the committed
  sources` → `buildEphemeris on the 2022 test sources` and `reads the committed sources` → `reads the 2022 test
  sources`. All values stay. `EPHEMERIS_SOURCE_DIR` is no longer imported there.

- [ ] **Step 6: Run everything**

Run: `npm test` and `npx tsc --noEmit`
Expected: all green (the 27 sky-dependent tests pass again because they fly 2022; `GpsSignalBlocks.test.ts` reads the
new shipped data and passes, as the analysis found every block known). `GpsAcquisition.test.ts`'s held-file test
(it wraps `XMLHttpRequest.prototype.send`) passes too, so it still gets the 2022 data through the original `send`.

---

### Task 2: The unusual-data check, its build banner and its enforcement

**Files:**
- Modify: `tools/ephemeris/ephemeris.mts`
- Modify: `rollup.config.mjs`
- Modify: `test/unit/tools/ephemeris.test.ts`
- Create: `test/unit/ShippedEphemeris.test.ts`

**Interfaces:**
- Consumes: `TEST_EPHEMERIS_DIR` (Task 1).
- Produces (`tools/ephemeris/ephemeris.mts`):
  - `export function findUnusualRecords(rinexText: string): string[]` — pure; one line per PRN and kind of problem,
    in PRN order, missing PRNs included; `[]` for nominal data.
  - `export function checkEphemerisSources(sourceDir: string): string[]` — reads the single RINEX of `sourceDir`
    through the same helper as `generateEphemerisJson` (so it throws `exactly one` under the same condition) and
    returns `findUnusualRecords` of it.
  - Threshold constants, exported for the tests: `MAX_ECCENTRICITY = 0.03`, `NOMINAL_INCLINATION_DEG = 55`,
    `MAX_INCLINATION_OFFSET_DEG = 4`, `NOMINAL_SQRT_A = 5153.7`, `MAX_SQRT_A_OFFSET = 5`, `MAX_URA_M = 8`; a comment on
    each says what nominal is.
- Line format: `PRN <n>: <what> in <k> of <m> records, first at <ISO epoch>` for record problems (for example
  `PRN 28: health 63 in 8 of 8 records, first at 2022-07-01T00:00:00.000Z`; the value shown is the first offending
  record's), and `PRN <n>: no record` for a missing PRN. `<what>` is one of `health <v>`, `eccentricity <v>`,
  `inclination <deg, 2 decimals>°`, `sqrtA <v>`, `URA <v> m`.

- [ ] **Step 1: Write the failing unit tests** in `test/unit/tools/ephemeris.test.ts`, `describe('findUnusualRecords')`

Test helpers: `recordFor(prn, overrides)` renumbers `RECORD_PRN_1` (columns 0–1 of its first line) and replaces orbit
fields, each a 19-character field from column 3 + 19·index on its line (eccentricity line 2 field 1, √A line 2 field 3,
i0 line 4 field 0 in radians, URA line 6 field 0, health line 6 field 1); `fileOf(records)` joins them under
`RINEX_HEADER`. A nominal constellation is PRNs 1–32 of `RECORD_PRN_1` (e 0.012, i 56.6°, √A 5153.66, URA 2, health 0).

```ts
it('finds nothing in a nominal constellation', () => expect(findUnusualRecords(nominal())).toEqual([]));
it('names a missing PRN', () => expect(findUnusualRecords(nominalWithout(7))).toEqual(['PRN 7: no record']));
it('flags a health flag in a later record of the day, after a healthy first one', () => {
    // PRN 5 gets a second record at 02:00 with health 63
    expect(findUnusualRecords(...)).toEqual(['PRN 5: health 63 in 1 of 2 records, first at 2022-07-01T02:00:00.000Z']);
});
it.each([
    ['eccentricity', 0.031, 'PRN 3: eccentricity 0.031'], ['inclination', deg(59.5), 'PRN 3: inclination 59.50°'],
    ['inclination', deg(50.5), 'PRN 3: inclination 50.50°'], ['sqrtA', 5159, 'PRN 3: sqrtA 5159'],
    ['sqrtA', 5148, 'PRN 3: sqrtA 5148'], ['URA', 8, 'PRN 3: URA 8 m'],
])('flags %s %s', (field, value, start) => { /* exactly one line, starting with `start`, ending in "in 1 of 1 records, first at …" */ });
it.each([['eccentricity', 0.029], ['inclination', deg(58.5)], ['inclination', deg(51.5)], ['sqrtA', 5158],
    ['sqrtA', 5149], ['URA', 5.7]])('lets %s %s pass', (field, value) => { /* [] */ });
it('reports several problems of one PRN on separate lines', ...); // health and URA on PRN 9 → two lines
```

And in `describe('checkEphemerisSources')`:

```ts
it('flags exactly PRN 28 of the 2022 test data', () => {
    expect(checkEphemerisSources(SOURCES)).toEqual(['PRN 28: health 63 in 8 of 8 records, first at 2022-07-01T00:00:00.000Z']);
});
it('throws unless there is exactly one RINEX file', ...); // same temp-folder setup as the generateEphemerisJson test
```

- [ ] **Step 2: Write the failing enforcement test** `test/unit/ShippedEphemeris.test.ts`

```ts
// #550: whatever the shipped file holds stays in the unit until the next update. Unusual data fails here, so that an
// update takes the file of another, normal day (ephemeris/README.md)
describe('the shipped ephemeris (#550)', () => {
    it('has nothing unusual', () => expect(checkEphemerisSources(EPHEMERIS_SOURCE_DIR)).toEqual([]));
    it('is generated from the shipped RINEX', () => {
        // every entry's epoch year is the YY of the file name brdcDDD0.YYn, derived from the folder, not a literal
    });
});
```

- [ ] **Step 3: Run them to verify they fail**

Run: `npx vitest run --project unit test/unit/tools/ephemeris.test.ts test/unit/ShippedEphemeris.test.ts`
Expected: FAIL (`findUnusualRecords` / `checkEphemerisSources` not exported).

- [ ] **Step 4: Implement** `findUnusualRecords`, `checkEphemerisSources` and the constants in `ephemeris.mts`. Factor the
  RINEX-file lookup of `generateEphemerisJson` into one private helper both use. Inclination is `i0` in radians,
  compared in degrees. Comment the file header: the check is #550.

- [ ] **Step 5: Run them to verify they pass**

Run: same command as Step 3. Expected: PASS.

- [ ] **Step 6: Print the warnings in the build.** In `rollup.config.mjs`'s `generateBundle`, after writing the
  ephemeris: if `checkEphemerisSources(EPHEMERIS_SOURCE_DIR)` returns lines, `console.warn` a banner: a line of `=`, then
  `EPHEMERIS WARNING: the RINEX file in ephemeris/ has unusual data. It would stay in the unit until the next update;
  take the file of another day (ephemeris/README.md).`, each warning indented, and a closing line of `=`. The build
  does not fail. Update the function's doc comment.

- [ ] **Step 7: Verify the banner by hand**

Run: `npm run build` → no banner. Then
`node -e "import('./tools/ephemeris/ephemeris.mts').then(m => console.log(m.checkEphemerisSources('test/fixtures/ephemeris-2022')))"`
→ the PRN 28 line. To see the banner itself, temporarily point the build's call at the fixture folder, run
`npm run build`, see the banner, revert, and confirm with `git diff rollup.config.mjs` that only Step 6's change is
left.

---

### Task 3: A boot on the shipped data, docs, and the commit

**Files:**
- Create: `test/render/ShippedEphemeris.test.ts`
- Modify: `ephemeris/README.md`, `docs/architecture.md` (the ephemeris bullets near "The ephemeris is generated"),
  `test/README.md` (the `FakeXhr` bullet), `CLAUDE.md` (the ephemeris sentence under Commands)

**Interfaces:**
- Consumes: `BootOptions.ephemeris` (Task 1), `bootUnit`, `settle` (`test/harness/boot.ts`).

- [ ] **Step 1: Write the boot test** `test/render/ShippedEphemeris.test.ts`

```ts
// #550: the behavior tests fly the frozen 2022 sky; this one boots on the data the package ships
it('the shipped ephemeris gives a fix with a sane geometry', async () => {
    const unit = await bootUnit({ephemeris: 'shipped', panelXml: panelXml(NO_ALTIMETER)});
    await settle(unit);
    const gps = unit.props.sensors.in.gps;
    expect(gps.solution.satellites).toBeGreaterThanOrEqual(5);
    expect(gps.solution.hdop).toBeGreaterThan(0);
    expect(gps.solution.hdop).toBeLessThan(2.5);
});
```

- [ ] **Step 2: Run it**

Run: `npx vitest run test/render/ShippedEphemeris.test.ts`
Expected: PASS. Then prove it reads the shipped data: temporarily make `FakeXhr` serve `{}` for `'shipped'`, see the
test fail (`settle: no GPS solution`), revert, and confirm with `git diff` that the harness is as Task 1 left it.

- [ ] **Step 3: Docs**
  - `ephemeris/README.md`: the RINEX is `brdc3330.26n`, the daily GPS broadcast ephemeris of 2026-11-29 (day 333),
    downloaded from the CDDIS archive on 2026-11-29; the Avionics Framework sentence goes; CDDIS acknowledgment and
    archive link stay. SINEX: release 2446, downloaded on 2026-11-29. Updating: the build prints and
    `test/unit/ShippedEphemeris.test.ts` fails when the check (`checkEphemerisSources` in
    `tools/ephemeris/ephemeris.mts`) finds something unusual; then take the file of another day, because whatever
    the file holds stays in the unit until the next update. Tests fly the frozen 2022 data in
    `test/fixtures/ephemeris-2022/`, so an update touches no behavior test; only the tests of the shipped data
    read this folder.
  - `docs/architecture.md`: "`FakeXhr` serves the same generated JSON to the tests" becomes: the tests fly JSON generated
    from the frozen 2022 fixture; `ephemeris: 'shipped'` boots on the shipped data; the check and its tests guard the
    shipped data (#550).
  - `test/README.md`: the `FakeXhr` bullet says the same, naming `TEST_EPHEMERIS_DIR` and the boot option.
  - `CLAUDE.md`: after "`ephemeris/README.md` says how to update them", add that the tests fly the frozen 2022 data in
    `test/fixtures/ephemeris-2022/`, so an update touches no behavior test.

- [ ] **Step 4: Full verification**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`
Expected: tsc clean; all tests pass; the build prints only its known warnings (circular dependencies, Sass) and no
ephemeris banner.

- [ ] **Step 5: Commit** (only after the maintainer has seen the result; one commit)

```bash
git add -A ephemeris test tools rollup.config.mjs docs CLAUDE.md
git status --short   # check: nothing unrelated, the fixture snx is new, brdc1820.22n shows as renamed
git commit -m "fixes #550 the ephemeris is the CDDIS file of 2026-11-29; tests fly the frozen 2022 data, and unusual data in a new file fails a test"
```
(with the Co-Authored-By trailer)
